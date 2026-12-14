import { useState, useEffect, useRef, Fragment } from 'react'
import { Truck, Plus, Upload, Download, X, FileText, Image as ImageIcon, Paperclip, Trash2, MapPin } from 'lucide-react'
import {
  loadTrips, addTrips, updateTrip, removeTrip, parseTripFile, TRIP_STATUS, TRIP_CSV_TEMPLATE, TRIP_XLS_TEMPLATE,
  POS_BIAYA, FAKTOR_JARAK_JALAN, realisasiTotal,
} from '../lib/trips'
import GeofenceDraw from '../components/GeofenceDraw'
import TripGeofenceTab from '../components/TripGeofenceTab'
import { geofenceLabel, geofencesOf } from '../lib/geofence'
import { useFocusTrap, onActivateKey } from '../lib/a11y'
import { Vehicles, Drivers, Sites, getFinanceSettings } from '../lib/api'
import { DEFAULT_SETTINGS } from '../lib/finance'
import { cityNames } from '../lib/locations'
import {
  compartmentsOf, precoolingCheck, precoolingLabel, PRECOOL_STATUS,
  PRECOOL_SESSION, PRECOOL_ENDED, activePrecoolOf, lastPrecoolOf,
  startPrecool, advancePrecool, precoolProgress,
} from '../lib/coldchain'
import { AlertTriangle } from 'lucide-react'
import TripMapPicker from '../components/TripMapPicker'

const idr = n => (n == null || n === '') ? '—' : 'Rp ' + Number(n).toLocaleString('id-ID')
const dt = s => s ? String(s).replace('T', ' ') : '—'
const MAX_POD_BYTES = 1024 * 1024 // 1 MB / lampiran (localStorage prototype)

const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', boxSizing:'border-box' }

/**
 * Daftar bukti pengiriman dalam popover kecil. Menutup sendiri saat diklik di
 * luar atau Esc ditekan — popover yang hanya bisa ditutup lewat tombolnya
 * sendiri gampang tertinggal terbuka saat pengguna pindah baris.
 */
function PodPopover({ pods, onClose }) {
  useEffect(() => {
    const tutup = (e) => { if (e.key === 'Escape') onClose() }
    const klik = () => onClose()
    window.addEventListener('keydown', tutup)
    window.addEventListener('click', klik)
    return () => { window.removeEventListener('keydown', tutup); window.removeEventListener('click', klik) }
  }, [onClose])
  return (
    <div role="dialog" aria-label="Bukti pengiriman" onClick={e=>e.stopPropagation()}
      style={{position:'absolute',top:'100%',left:0,zIndex:40,minWidth:190,marginTop:4,
        background:'var(--bg-elevated)',border:'1px solid var(--border-base)',
        borderRadius:'var(--radius)',boxShadow:'0 6px 20px rgba(0,0,0,.18)',padding:'9px 11px'}}>
      <div style={{fontSize:10,letterSpacing:'.06em',textTransform:'uppercase',
        color:'var(--text-300)',marginBottom:6}}>Bukti</div>
      <div style={{display:'flex',flexDirection:'column',gap:5}}>
        {pods.map((p, i) => (
          <a key={i} href={p.dataUrl} target="_blank" rel="noreferrer"
            style={{fontSize:11.5,color:'var(--cyan)',textDecoration:'underline',wordBreak:'break-all'}}>
            {p.name}
          </a>
        ))}
      </div>
    </div>
  )
}

export default function FleetTrips({ tenantId }) {
  const [trips, setTrips] = useState([])
  const [filter, setFilter] = useState('all')
  const [showImport, setShowImport] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [detail, setDetail] = useState(null)
  const [podOpen, setPodOpen] = useState(null)   // id trip yang popover buktinya terbuka

  useEffect(() => { setTrips(loadTrips(tenantId)) }, [tenantId])
  const refresh = () => setTrips(loadTrips(tenantId))

  const belumRekap = trips.filter(realisasiBelumDiisi)
  const shown = trips.filter(t =>
    filter === 'all' ? true
    : filter === 'need_actual' ? realisasiBelumDiisi(t)
    : t.status === filter)
  const counts = trips.reduce((a,t)=>{ a[t.status]=(a[t.status]||0)+1; return a }, {})

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Trip Management</h1>
          <div className="page-sub">Jadwalkan perjalanan armada, import dari Excel, & simpan bukti pengiriman</div>
        </div>
        <div style={{display:'flex',gap:8}}>
          <button className="btn btn-sm-outline" onClick={()=>setShowImport(true)}><Upload size={13}/> Import Excel/CSV</button>
          <button className="btn btn-sm-primary" onClick={()=>setShowAdd(true)}><Plus size={13}/> Tambah Trip</button>
        </div>
      </div>

      {/* Trip yang sudah selesai tetapi biayanya belum direkap. Tanpa penanda
          ini, trip menumpuk tanpa biaya dan laporan bulanan terlihat lebih
          murah daripada kenyataan. */}
      {belumRekap.length > 0 && (
        <div style={{display:'flex',alignItems:'center',gap:10,background:'var(--warn-dim)',
          border:'1px solid rgba(255,184,0,.3)',borderRadius:'var(--radius)',
          padding:'9px 14px',marginBottom:12,fontSize:12.5,color:'var(--text-200)'}}>
          <AlertTriangle size={15} style={{color:'var(--warn)',flexShrink:0}}/>
          <span style={{flex:1}}>
            {belumRekap.length} trip sudah selesai tetapi realisasi biayanya belum diisi.
          </span>
          <button className="btn btn-sm-outline"
            onClick={() => setFilter(filter === 'need_actual' ? 'all' : 'need_actual')}>
            {filter === 'need_actual' ? 'Tampilkan semua' : 'Lihat'}
          </button>
        </div>
      )}

      {/* KPI status */}
      <div className="g4 mb-4">
        {[['scheduled','Terjadwal','var(--info)'],['in_transit','Dalam Perjalanan','var(--warn)'],['delivered','Terkirim','var(--up)'],['all','Total Trip','var(--cyan)']].map(([k,l,c])=>(
          <div key={k} className="kpi" onClick={()=>setFilter(k)} role="button" tabIndex={0} onKeyDown={onActivateKey(()=>setFilter(k))}
            style={{cursor:'pointer',boxShadow: filter===k ? `inset 0 0 0 2px ${c}`:'none'}}>
            <div className="kpi-label">{l}</div>
            <div className="kpi-value" style={{color:c}}>{k==='all' ? trips.length : (counts[k]||0)}</div>
            <Truck size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Kendaraan</th><th>Plat</th><th>Driver</th><th>Rute</th>
              <th>Berangkat</th><th>Tiba</th><th>Budget</th><th>Status</th><th>Bukti</th>
            </tr></thead>
            <tbody>
              {shown.length===0 && <tr><td colSpan={9} style={{textAlign:'center',padding:24,color:'var(--text-300)',fontSize:12}}>Belum ada trip. Tambah manual atau import Excel/CSV.</td></tr>}
              {shown.map(t=>{
                const st = TRIP_STATUS[t.status] || TRIP_STATUS.scheduled
                return (
                  <tr key={t.id} onClick={()=>setDetail(t)} tabIndex={0} onKeyDown={onActivateKey(()=>setDetail(t))} style={{cursor:'pointer'}} aria-label={`Detail trip ${t.plate}`}>
                    <td style={{fontSize:12,color:'var(--text-100)',fontWeight:500}}>{t.vehicle}</td>
                    <td><span className="mono" style={{fontSize:11.5,color:'var(--cyan)'}}>{t.plate}</span></td>
                    <td style={{fontSize:12,color:'var(--text-200)'}}>{t.driver}</td>
                    <td style={{fontSize:12,color:'var(--text-200)'}}>
                      <div><MapPin size={11} style={{verticalAlign:'middle',color:'var(--text-300)',marginRight:3}}/>{t.route_from} → {t.route_to}</div>
                      {(t.dist_km != null || t.waypoints?.length || geofencesOf(t).length > 0) && (
                        <div style={{fontSize:10,color:'var(--text-300)',fontFamily:'var(--font-mono)',marginTop:2,marginLeft:17}}>
                          {[t.dist_km != null && `${t.dist_km} km`, t.waypoints?.length && `${t.waypoints.length} singgah`].filter(Boolean).join(' · ')}
                          {geofencesOf(t).length > 0 && (
                            <span title={geofencesOf(t).map(geofenceLabel).filter(Boolean).join('\n')}
                              style={{marginLeft:(t.dist_km != null || t.waypoints?.length) ? 6 : 0,padding:'0 5px',borderRadius:4,
                                border:'1px solid var(--border-base)',color:'var(--cyan)',fontFamily:'var(--font-sans, inherit)'}}>
                              {geofencesOf(t).length} geofence
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td><span className="mono" style={{fontSize:11,color:'var(--text-300)'}}>{dt(t.depart)}</span></td>
                    <td><span className="mono" style={{fontSize:11,color:'var(--text-300)'}}>{dt(t.arrive)}</span></td>
                    <td>
                      <span className="mono" style={{fontSize:11.5}} title={t.budget_items ? `BBM ${idr(t.budget_items.bbm)} · Tol ${idr(t.budget_items.tol)} · Parkir ${idr(t.budget_items.parkir)} · Uang Makan ${idr(t.budget_items.makan)} · Lainnya ${idr(t.budget_items.lain)}` : ''}>{idr(t.budget)}</span>
                      {realisasiTotal(t) > 0 ? (
                        <div className="mono" style={{fontSize:10.5,color: realisasiTotal(t) > (t.budget||0) ? 'var(--down)' : 'var(--up)'}}>
                          real {idr(realisasiTotal(t))}
                        </div>
                      ) : realisasiBelumDiisi(t) ? (
                        <div style={{fontSize:10,color:'var(--warn)'}}>realisasi belum diisi</div>
                      ) : null}
                    </td>
                    <td><span className={`badge ${st.cls}`}>{st.label}</span></td>
                    {/* Bukti tampil sebagai tautan biasa: warna primary dan
                        bergaris bawah. Sebelumnya hijau tanpa garis bawah —
                        kontrasnya tipis dan tidak terbaca sebagai sesuatu yang
                        bisa diklik. */}
                    <td onClick={e=>e.stopPropagation()} style={{position:'relative'}}>
                      {t.pods?.length ? (
                        <>
                          <button type="button" onClick={()=>setPodOpen(podOpen===t.id?null:t.id)}
                            aria-expanded={podOpen===t.id} aria-label={`Lihat ${t.pods.length} bukti pengiriman`}
                            style={{background:'none',border:'none',padding:0,cursor:'pointer',
                              font:'inherit',fontSize:11.5,color:'var(--cyan)',textDecoration:'underline'}}>
                            {t.pods.length} POD
                          </button>
                          {podOpen===t.id && <PodPopover pods={t.pods} onClose={()=>setPodOpen(null)}/>}
                        </>
                      ) : <span style={{fontSize:11,color:'var(--text-300)'}}>—</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
      </div>

      {showImport && <ImportPanel tenantId={tenantId} onClose={()=>setShowImport(false)} onDone={()=>{ refresh(); setShowImport(false) }}/>}
      {showAdd && <AddPanel tenantId={tenantId} onClose={()=>setShowAdd(false)} onDone={()=>{ refresh(); setShowAdd(false) }}/>}
      {detail && <DetailPanel tenantId={tenantId} trip={trips.find(t=>t.id===detail.id) || detail} onClose={()=>setDetail(null)} onChange={refresh}/>}
    </div>
  )
}

// ── Import CSV/Excel ─────────────────────────────────────────────────────────
function ImportPanel({ tenantId, onClose, onDone }) {
  const ref = useFocusTrap(true)
  const [text, setText] = useState('')
  const [preview, setPreview] = useState(null)
  const [err, setErr] = useState(null)

  const onFile = (e) => {
    const f = e.target.files?.[0]; if (!f) return
    const r = new FileReader()
    r.onload = () => { setText(String(r.result)); doParse(String(r.result)) }
    r.readAsText(f)
  }
  // Validasi per baris — baris tanpa identitas kendaraan / rute dianggap error.
  const validateRow = (t) => {
    if (!t.plate && !t.vehicle) return 'kendaraan & plat kosong'
    if (!t.route_from && !t.route_to) return 'rute kosong'
    return null
  }
  const doParse = (t) => {
    const { trips, error } = parseTripFile(t ?? text)
    if (error) { setErr(error); setPreview(null); return }
    setErr(null)
    setPreview(trips.map(row => ({ ...row, _err: validateRow(row) })))
  }
  const confirm = () => {
    const valid = (preview || []).filter(r => !r._err)
    if (valid.length) { addTrips(tenantId, valid.map(({ _err, ...r }) => r)); onDone() }
  }
  const download = (content, filename, mime) => {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob); const a = document.createElement('a')
    a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url)
  }
  const downloadCsv = () => download(TRIP_CSV_TEMPLATE, 'template_trip.csv', 'text/csv;charset=utf-8')
  const downloadXls = () => download(TRIP_XLS_TEMPLATE, 'template_trip.xls', 'application/vnd.ms-excel')

  return (
    <>
      <div className="so-back" onClick={onClose}/>
      <div className="slide-over" role="dialog" aria-modal="true" aria-label="Import Trip" ref={ref} tabIndex={-1}>
        <div className="so-hdr">
          <div><h2 className="so-title">Import Trip dari Excel/CSV</h2>
            <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:2}}>Unggah file .xls / .csv, atau tempel isinya di bawah.</div></div>
          <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={15}/></button>
        </div>
        <div className="so-body" style={{display:'flex',flexDirection:'column',gap:14}}>
          <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
            <label className="btn btn-sm-outline" style={{cursor:'pointer'}}>
              <Upload size={13}/> Pilih file (.csv / .xls)
              <input className="input" type="file" accept=".csv,.xls,.xlsx,text/csv,text/plain,application/vnd.ms-excel" onChange={onFile} style={{display:'none'}}/>
            </label>
            <button className="btn btn-sm-ghost" onClick={downloadXls}><Download size={13}/> Template Excel (.xls)</button>
            <button className="btn btn-sm-ghost" onClick={downloadCsv}><Download size={13}/> Template CSV</button>
          </div>
          <div style={{fontSize:11,color:'var(--text-300)',lineHeight:1.6}}>
            Kolom: <span className="mono">kode, kendaraan, plat, driver, origin_label, stopover_1-4_label,
            destination_label, scheduled_at, arrived_at, distance_km, status, budget_fuel, budget_toll,
            budget_parking, budget_meal, budget_other</span>. Budget diisi per pos; totalnya dihitung sendiri.
            Kolom "rute" boleh format <span className="mono">Jakarta - Bandung</span>.
            File <span className="mono">.xlsx</span> asli: simpan dulu sebagai <span className="mono">.xls</span> atau <span className="mono">.csv</span>.
          </div>
          <label style={{display:'flex',flexDirection:'column',gap:6}}>
            <span style={{fontSize:11,color:'var(--text-300)'}}>Atau tempel data CSV</span>
            <textarea className="textarea" value={text} onChange={e=>setText(e.target.value)} onBlur={()=>text&&doParse()} rows={6}
              placeholder={TRIP_CSV_TEMPLATE} style={{ resize:'vertical', fontFamily:'var(--font-mono)', fontSize:11 }}/>
          </label>
          <div style={{display:'flex',gap:8}}>
            <button className="btn btn-sm-outline" onClick={()=>doParse()} disabled={!text.trim()}>Pratinjau</button>
          </div>
          {err && <div style={{fontSize:12,color:'var(--down)'}}>{err}</div>}
          {preview && (() => {
            const validN = preview.filter(r => !r._err).length
            const errN = preview.length - validN
            return (
              <div>
                <div style={{fontSize:11,color:'var(--text-300)',marginBottom:6,fontWeight:600,textTransform:'uppercase',letterSpacing:'.05em'}}>Pratinjau ({preview.length} baris)</div>
                <div style={{display:'flex',gap:14,marginBottom:8,fontSize:12}}>
                  <span style={{color:'var(--up)'}}>✓ {validN} valid</span>
                  {errN>0 && <span style={{color:'var(--down)'}}>⚠ {errN} error</span>}
                </div>
                <div style={{maxHeight:230,overflowY:'auto',border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                  <div className="table-container"><table className="table dtable"><thead><tr><th>#</th><th>Kendaraan</th><th>Plat</th><th>Rute</th><th>Budget</th><th>Status</th></tr></thead>
                    <tbody>{preview.map((t,i)=>(
                      <tr key={i} style={{background: t._err ? 'var(--down-dim)' : 'transparent'}}>
                        <td style={{fontSize:11,color:'var(--text-300)'}}>{i+1}</td>
                        <td style={{fontSize:11.5}}>{t.vehicle||'—'}</td>
                        <td className="mono" style={{fontSize:11}}>{t.plate||'—'}</td>
                        <td style={{fontSize:11.5}}>{t.route_from||'—'} → {t.route_to||'—'}</td>
                        <td className="mono" style={{fontSize:11}}>{idr(t.budget)}</td>
                        <td>{t._err
                          ? <span style={{fontSize:10.5,color:'var(--down)'}}>⚠ {t._err}</span>
                          : <span style={{fontSize:11,color:'var(--up)'}}>✓ valid</span>}</td>
                      </tr>))}</tbody>
                  </table></div>
                </div>
                {errN>0 && <div style={{fontSize:11,color:'var(--text-300)',marginTop:6,lineHeight:1.5}}>
                  {errN} baris error akan dilewati. Perbaiki file lalu pratinjau ulang, atau lanjut impor {validN} baris valid.
                </div>}
                <button className="btn btn-primary" onClick={confirm} disabled={validN===0}
                  style={{marginTop:12, opacity: validN===0 ? .5 : 1, cursor: validN===0 ? 'not-allowed' : 'pointer'}}>
                  <Plus size={14}/> Impor {validN} Trip Valid
                </button>
              </div>
            )
          })()}
        </div>
      </div>
    </>
  )
}

// ── Tambah trip manual (availability + driver master + budget rincian + route) ─
const BUDGET_FIELDS = [['b_bbm','BBM'],['b_tol','Tol'],['b_parkir','Parkir'],['b_makan','Uang Makan'],['b_lain','Lainnya']]

// ── Realisasi biaya trip ────────────────────────────────────────────────────
// Biaya melekat pada TRIPNYA, bukan pada halaman pengeluaran tersendiri: begitu
// dipisah, angkanya kehilangan kaitan ke kendaraan, pengemudi, dan rutenya —
// padahal justru itu yang dicari saat ada biaya yang janggal. Pos biaya, faktor
// jarak jalan, dan total realisasi tinggal di lib/trips.js karena laporan FL-TRIP
// memakai definisi yang sama.
const POS = POS_BIAYA
// Konsumsi dalam km/L (CR-12). Dipakai sebagai lapis terakhir bila kendaraan
// belum punya riwayat dan belum punya konsumsi standar.
const KONSUMSI_ARMADA_KM_PER_L = 7.7

/**
 * Konsumsi yang dipakai untuk satu kendaraan, dicari berurutan (CR-19):
 *   1. rata-rata NYATA dari 10 trip terakhir kendaraan itu yang sudah ada
 *      realisasi BBM-nya — membuat budget mengoreksi dirinya sendiri;
 *   2. konsumsi standar armada.
 * Lapis "konsumsi standar kendaraan" menyusul bila fieldnya sudah ada di
 * Fleet Registry.
 */
export function konsumsiKendaraan(trips, plate, hargaBBM) {
  // Hanya trip yang liternya betul-betul tercatat dari nota. Liter hasil
  // perkiraan tidak ikut: ia lahir dari konsumsi yang sedang dihitung, jadi
  // memasukkannya membuat angka ini membenarkan dirinya sendiri.
  const riwayat = (trips || [])
    .filter(t => t.plate === plate && t.dist_km > 0
      && Number(t.realisasi_liter) > 0 && t.liter_sumber !== 'perkiraan')
    .sort((a, b) => String(b.depart).localeCompare(String(a.depart)))
    .slice(0, 10)
  if (riwayat.length) {
    // Jarak riwayat ikut dikalikan faktor jalan. Kalau tidak, km/L dihitung
    // dari jarak lurus tetapi dipakai pada jarak jalan — budgetnya langsung
    // kelebihan 25%, persis sebesar faktor yang tidak ikut dipakai di sini.
    const km = riwayat.reduce((n, t) => n + Number(t.dist_km) * FAKTOR_JARAK_JALAN, 0)
    const liter = riwayat.reduce((n, t) => n + Number(t.realisasi_liter), 0)
    if (liter > 0) return { nilai: km / liter, sumber: `rata-rata ${riwayat.length} trip terakhir` }
  }
  return { nilai: KONSUMSI_ARMADA_KM_PER_L, sumber: 'standar armada' }
}

/** Trip selesai tetapi biayanya belum direkap. */
export const realisasiBelumDiisi = (t) =>
  t.status === 'delivered' && realisasiTotal(t) === 0
function AddPanel({ tenantId, onClose, onDone }) {
  const ref = useFocusTrap(true)
  const [vehicles, setVehicles] = useState([])
  const [drivers, setDrivers]   = useState([])
  const [cities, setCities]     = useState([])
  const [existing, setExisting] = useState([])
  const [sites, setSites] = useState([])
  // null = tertutup, 'new' = menambah geofence baru, angka = mengubah geofence ke-n.
  const [drawGeo, setDrawGeo] = useState(null)
  const [f, setF] = useState({
    type:'', plate:'', vehicle:'', driver:'',
    route_from:'', route_to:'', waypoints:[], stops:[], dist_km:null,
    depart:'', arrive:'', status:'scheduled', description:'',
    // Geofence trip: area yang dipantau selama perjalanan. Satu trip boleh
    // punya beberapa (mis. area muat, koridor rute, area bongkar). Digambar
    // di peta, bukan diketik koordinatnya. `geofence` lama dikosongkan supaya
    // data contoh tidak mengisinya ulang.
    geofence:null, geofences:[],
    b_bbm:'', b_tol:'', b_parkir:'', b_makan:'', b_lain:'',
    b_bbm_auto:false,
  })
  const set = (k,v) => setF(p=>({ ...p, [k]:v }))

  useEffect(() => {
    Vehicles.list(tenantId).then(d=>setVehicles(d||[])).catch(()=>{})
    Sites.list(tenantId).then(d=>setSites(d||[])).catch(()=>{})
    Drivers.list(tenantId).then(d=>setDrivers((d||[]).filter(x=>x.master_status!=='Nonaktif'))).catch(()=>{})
    setExisting(loadTrips(tenantId)); setCities(cityNames(tenantId))
  }, [tenantId])

  // Ketiga tipe di Fleet Registry tetap kendaraan berplat, jadi semuanya bisa
  // dijadwalkan. Jenis bodi (Truk, Van…) dibaca dari body_type.
  const trucks = vehicles
  const bodyOf = (v) => v.body_type || v.type || 'Vehicle'
  const types = [...new Set(trucks.map(bodyOf).filter(Boolean))]
  const departDate = (f.depart || '').slice(0,10)
  // #6 Availability: kendaraan yang sudah ada trip (belum selesai) pada tanggal berangkat dianggap tidak tersedia.
  const bookedPlates = new Set(existing.filter(t => t.depart && String(t.depart).slice(0,10) === departDate && t.status !== 'delivered').map(t=>t.plate))
  const availPlates = trucks.filter(v => (!f.type || bodyOf(v) === f.type) && !bookedPlates.has(v.plate))

  const pickPlate = (plate) => { const v = trucks.find(x=>x.plate===plate); setF(p=>({ ...p, plate, vehicle: v ? bodyOf(v) : p.vehicle })) }
  // #4/#5 Rute: daftar pemberhentian (Asal → Singgah… → Tujuan) dari city select + pin peta.
  const onRoute = (stops, dist) => setF(p => ({
    ...p, stops, dist_km: Math.round(dist),
    route_from: stops[0]?.name || '', route_to: stops[stops.length-1]?.name || '',
    waypoints: stops.slice(1, -1).map(s => s.name).filter(Boolean),
  }))

  // ── Pre-cooling sebelum berangkat ─────────────────────────────────────────
  // Gunanya justru DI SINI, selagi masih bisa diperbaiki. Dicatat setelah trip
  // selesai, pre-cooling cuma jadi catatan kegagalan.
  const selVeh = trucks.find(v => v.plate === f.plate)
  const cmp = selVeh ? compartmentsOf(tenantId, selVeh.code).find(c => c.active) : null
  // Sesi yang sudah ada selalu lebih dipercaya daripada penilaian dari riwayat:
  // sesi punya waktu mulai yang tercatat, penilaian riwayat hanya menduga.
  const rawSesi = cmp ? (activePrecoolOf(tenantId, cmp.code) || lastPrecoolOf(tenantId, cmp.code)) : null
  const sesi = rawSesi && !PRECOOL_ENDED.includes(rawSesi.status)
    ? advancePrecool(tenantId, rawSesi, cmp) : rawSesi
  const prog = sesi ? precoolProgress(sesi, cmp) : null
  const pre = cmp && !sesi ? precoolingCheck(cmp, f.depart) : null
  const [preErr, setPreErr] = useState(null)
  const mulaiPrecool = () => {
    setPreErr(null)
    try { startPrecool(tenantId, cmp, { source:'manual' }); setF(p=>({ ...p })) }
    catch (e) { setPreErr(e.message) }
  }

  // ── CR-19 Budget BBM dihitung dari rute, konsumsi, dan harga yang berlaku.
  const [setting, setSetting] = useState(DEFAULT_SETTINGS)
  useEffect(() => { getFinanceSettings(tenantId).then(d => setSetting(d || DEFAULT_SETTINGS)).catch(() => {}) }, [tenantId])
  const hargaBBM = Number(setting.fuel_price_idr) || DEFAULT_SETTINGS.fuel_price_idr
  const kons = konsumsiKendaraan(existing, f.plate, hargaBBM)
  // Tidak menunggu plat: begitu seluruh titik rute terisi, jaraknya sudah
  // diketahui dan budget bisa dihitung dengan konsumsi standar armada. Memilih
  // plat sesudahnya hanya memperhalus angkanya — effect di bawah menghitung
  // ulang sendiri.
  const jarakJalan = f.dist_km > 0 ? Math.round(f.dist_km * FAKTOR_JARAK_JALAN) : null
  const budgetBBMHitung = jarakJalan
    ? Math.round((jarakJalan / kons.nilai) * hargaBBM) : null

  // Terisi sendiri saat rute atau kendaraan berubah, SELAMA pengguna belum
  // mengetik sendiri angkanya. Begitu diketik, hitungan berhenti menimpanya.
  useEffect(() => {
    if (budgetBBMHitung == null) return
    setF(p => (p.b_bbm === '' || p.b_bbm_auto)
      ? { ...p, b_bbm: String(budgetBBMHitung), b_bbm_auto: true } : p)
  }, [budgetBBMHitung])

  const budgetTotal = BUDGET_FIELDS.reduce((s,[k]) => s + (Number(f[k]) || 0), 0)

  const save = () => {
    if (!f.plate && !f.type) return
    addTrips(tenantId, [{
      ...f, vehicle: f.vehicle || f.type, budget: budgetTotal,
      budget_items: { bbm:Number(f.b_bbm)||0, tol:Number(f.b_tol)||0, parkir:Number(f.b_parkir)||0, makan:Number(f.b_makan)||0, lain:Number(f.b_lain)||0 },
      // Harga dan konsumsi DISALIN, bukan dibaca ulang dari pengaturan.
      // Tanpa ini, mengubah tarif bulan depan akan menulis ulang budget
      // seluruh trip yang sudah dibuat.
      harga_bbm_budget: hargaBBM,
      konsumsi_km_per_l: kons.nilai,
      konsumsi_sumber: kons.sumber,
      b_bbm_sumber: f.b_bbm_auto ? 'dihitung' : 'manual',
    }])
    onDone()
  }

  return (
    <>
      <div className="so-back" onClick={onClose}/>
      {drawGeo != null && (
        <GeofenceDraw value={drawGeo === 'new' ? null : f.geofences[drawGeo]} sites={sites} route={f.stops}
          title={drawGeo === 'new' ? 'Tambah Geofence Trip' : 'Ubah Geofence Trip'}
          hint="Lingkaran untuk area muat/bongkar, atau koridor selebar X meter mengikuti rute trip."
          onSave={g => set('geofences', drawGeo === 'new'
            ? [...f.geofences, g]
            : f.geofences.map((x, i) => i === drawGeo ? g : x))}
          onClose={() => setDrawGeo(null)}/>
      )}
      <div className="slide-over" role="dialog" aria-modal="true" aria-label="Tambah Trip" ref={ref} tabIndex={-1} style={{ width:480 }}>
        <div className="so-hdr">
          <div><h2 className="so-title">Tambah Trip</h2>
            <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:2}}>Pilih kendaraan tersedia & driver, susun rute + rincian budget.</div></div>
          <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={15}/></button>
        </div>
        <div className="so-body" style={{display:'flex',flexDirection:'column',gap:12}}>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
            <F label="Berangkat"><input className="input" type="datetime-local" value={f.depart} onChange={e=>set('depart',e.target.value)}/></F>
            <F label="Tiba"><input className="input" type="datetime-local" value={f.arrive} onChange={e=>set('arrive',e.target.value)}/></F>
          </div>
          <F label="Jenis Kendaraan">
            <select className="select w-full" value={f.type} onChange={e=>{ set('type', e.target.value); set('plate','') }}>
              <option value="">— Semua tipe —</option>
              {types.map(t=><option key={t} value={t}>{t}</option>)}
            </select>
          </F>
          <F label={`Plat Nomor — tersedia${departDate ? ` pd ${departDate}` : ''}`}>
            <select className="select w-full" value={f.plate} onChange={e=>pickPlate(e.target.value)}>
              <option value="">{availPlates.length ? `— Pilih dari ${availPlates.length} tersedia —` : '— Tidak ada kendaraan tersedia —'}</option>
              {availPlates.map(v=><option key={v.plate} value={v.plate}>{v.plate} · {bodyOf(v)}</option>)}
            </select>
          </F>
          {departDate && bookedPlates.size>0 && <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:-6}}>{bookedPlates.size} kendaraan sudah terpakai pada tanggal ini (disembunyikan).</div>}
          {/* CR-11 — satu kolom bebas untuk keperluan trip. Dibiarkan bebas
              karena penandanya berbeda tiap pelanggan: ada yang memakai nomor
              delivery order, ada yang hanya menyebut muatannya. */}
          <F label="Deskripsi">
            <input className="input" value={f.description} onChange={e=>set('description',e.target.value)}
              placeholder="opsional — mis. Antar frozen food ke Cold Storage Bekasi / DO-2026-0481"/>
          </F>
          <F label="Driver (dari Driver Master)">
            <select className="select w-full" value={f.driver} onChange={e=>set('driver',e.target.value)}>
              <option value="">— Pilih driver —</option>
              {drivers.map(d=><option key={d.id||d.code} value={d.name}>{d.name}{d.sim_type?` · SIM ${d.sim_type}`:''}</option>)}
            </select>
          </F>

          {cmp && (
            <div style={{border:'1px solid var(--border-base)',borderRadius:'var(--radius)',
              padding:'10px 12px',background:'var(--bg-overlay)'}}>
              <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}>
                <span style={{fontSize:11,color:'var(--text-300)',flex:1}}>
                  Pre-cooling — {cmp.name}
                </span>
                {sesi
                  ? (PRECOOL_SESSION[sesi.status].badge
                      ? <span className={`badge ${PRECOOL_SESSION[sesi.status].badge}`}>{PRECOOL_SESSION[sesi.status].label}</span>
                      : <span style={{fontSize:11,color:'var(--text-300)'}}>{PRECOOL_SESSION[sesi.status].label}</span>)
                  : pre && (PRECOOL_STATUS[pre.status].badge
                      ? <span className={`badge ${PRECOOL_STATUS[pre.status].badge}`}>{PRECOOL_STATUS[pre.status].label}</span>
                      : <span style={{fontSize:11,color:'var(--text-300)'}}>{PRECOOL_STATUS[pre.status].label}</span>)}
              </div>

              {sesi ? (
                <>
                  <div style={{fontSize:11.5,color:'var(--text-100)',fontFamily:'var(--font-mono)',lineHeight:1.6}}>
                    {sesi.status === 'cooling' && <>Berjalan {prog.elapsed} mnt · {cmp.temp}°C menuju {sesi.setpoint}°C{prog.eta != null && <> · perkiraan capai target {prog.eta} mnt lagi</>}</>}
                    {sesi.status === 'reached' && <>Stabil {prog.stable} dari {prog.required} mnt · sisa {prog.sisa} mnt</>}
                    {sesi.status === 'done' && <>Selesai {String(sesi.done_at).slice(11,16)} · stabil {prog.required} mnt</>}
                    {(sesi.status === 'failed' || sesi.status === 'stopped') && <>{sesi.end_reason}</>}
                  </div>
                  <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:4,lineHeight:1.55}}>
                    Mulai {String(sesi.started_at).slice(0,16).replace('T',' ')} · {sesi.start_source}
                  </div>
                  {sesi.status !== 'done' && (
                    <div style={{fontSize:11,color:'var(--warn)',marginTop:6,lineHeight:1.55}}>
                      Suhu boks belum dinyatakan siap. Tunda membuka pintu untuk muat sampai sesinya selesai.
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div style={{fontSize:11.5,color:'var(--text-100)',fontFamily:'var(--font-mono)'}}>
                    {precoolingLabel(pre)}
                  </div>
                  {pre?.refLabel && (
                    <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:4,lineHeight:1.55}}>
                      Dinilai pada {pre.refLabel} · acuan {pre.basis}
                    </div>
                  )}
                  {pre?.status === 'kurang' && (
                    <div style={{fontSize:11,color:'var(--warn)',marginTop:6,lineHeight:1.55}}>
                      Boks belum cukup dingin. Tunggu {Math.max(0, pre.required - pre.minutes)} menit lagi
                      sebelum pintu dibuka untuk muat, atau majukan penyalaan pendingin.
                    </div>
                  )}
                  {/* Di layar inilah dispatcher menyadari boksnya belum disiapkan.
                      Memaksanya pindah halaman dulu adalah cara paling mudah
                      membuat fitur ini tidak dipakai. */}
                  <button type="button" className="btn btn-sm-outline" style={{marginTop:8}}
                    onClick={mulaiPrecool}>Mulai pre-cooling sekarang</button>
                  {preErr && <div style={{fontSize:11,color:'var(--down)',marginTop:6}}>{preErr}</div>}
                </>
              )}
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:8,lineHeight:1.55}}>
                Trip biasanya dibuat jauh sebelum muat, jadi boks wajar belum dingin di tahap ini.
                Pemeriksaannya dilakukan saat status diubah menjadi Dalam Perjalanan.
              </div>
            </div>
          )}

          <div>
            <span style={{fontSize:11,color:'var(--text-300)',display:'block',marginBottom:6}}>Rute — Asal → Pemberhentian → Tujuan</span>
            <TripMapPicker cities={cities} onChange={onRoute}/>
          </div>

          {/* Geofence trip — opsional. Tidak semua trip perlu dipantau areanya;
              yang perlu biasanya pengiriman bernilai tinggi atau muatan dingin. */}
          <div>
            <span style={{fontSize:11,color:'var(--text-300)',display:'block',marginBottom:6}}>Geofence (opsional)</span>
            <div style={{display:'flex',flexDirection:'column',gap:6}}>
              {f.geofences.map((g, i) => (
                <div key={i} style={{display:'flex',alignItems:'center',gap:10,padding:'8px 12px',
                  border:'1px solid var(--border-base)',borderRadius:'var(--radius)',background:'var(--bg-surface)'}}>
                  <span className="mono" style={{fontSize:10.5,color:'var(--text-300)',width:14}}>{i + 1}</span>
                  <MapPin size={14} style={{color:'var(--cyan)',flexShrink:0}}/>
                  <span style={{flex:1,fontSize:12.5}}>{geofenceLabel(g)}</span>
                  <button type="button" className="btn btn-sm-ghost" onClick={()=>setDrawGeo(i)}>Ubah</button>
                  <button type="button" className="btn btn-sm-ghost"
                    onClick={()=>set('geofences', f.geofences.filter((_, j) => j !== i))}>Hapus</button>
                </div>
              ))}
              <div>
                <button type="button" className="btn btn-sm-outline" onClick={()=>setDrawGeo('new')}>
                  <MapPin size={13}/> {f.geofences.length ? 'Tambah geofence' : 'Gambar di peta'}
                </button>
              </div>
            </div>
            <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:6,lineHeight:1.55}}>
              Area yang dipantau selama trip berjalan. Satu trip boleh punya beberapa area, mis. area muat,
              koridor rute, dan area bongkar. Kendaraan masuk atau keluar area dicatat sebagai kejadian di
              Live Map. Kosongkan bila trip ini tidak perlu dipantau areanya.
            </div>
          </div>

          <div>
            <span style={{fontSize:11,color:'var(--text-300)',display:'block',marginBottom:6}}>Rincian Budget (Rp)</span>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
              {BUDGET_FIELDS.map(([k,l])=>(
                <F key={k} label={l + (k === 'b_bbm' && f.b_bbm_auto ? ' · dihitung' : '')}>
                  {/* Mengetik sendiri pada BBM mematikan hitungan otomatis.
                      Tanpa ini, angka yang sudah diketik dispatcher akan
                      ketimpa lagi begitu rutenya diubah. */}
                  <input className="input" type="number" min={0} value={f[k]} placeholder="0"
                    onChange={e => (k === 'b_bbm'
                      ? setF(p => ({ ...p, b_bbm: e.target.value, b_bbm_auto: false }))
                      : set(k, e.target.value))}/>
                </F>
              ))}
            </div>
            <div style={{display:'flex',justifyContent:'space-between',marginTop:8,padding:'8px 12px',background:'var(--bg-overlay)',borderRadius:6}}>
              <span style={{fontSize:12,color:'var(--text-200)'}}>Total Budget</span>
              <span style={{fontFamily:'var(--font-mono)',fontWeight:700,color:'var(--cyan)'}}>{idr(budgetTotal)}</span>
            </div>
            {budgetBBMHitung != null && (
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:6,lineHeight:1.55}}>
                Budget BBM {f.b_bbm_auto ? 'dihitung otomatis dari rute' : 'diisi manual'} — {jarakJalan} km ÷ {kons.nilai.toFixed(1)} km/L × {idr(hargaBBM)}/L = {idr(budgetBBMHitung)}.
                <br/>Jarak jalan {jarakJalan} km = {f.dist_km} km garis lurus di peta × {FAKTOR_JARAK_JALAN}. Konsumsi dari {kons.sumber}
                {!f.plate && ' (plat belum dipilih)'}. Pos lain diketik manual karena tidak ada tarif yang bisa dijadikan dasar.
              </div>
            )}
          </div>

          <F label="Status">
            <select className="select w-full" value={f.status} onChange={e=>set('status',e.target.value)}>
              {Object.entries(TRIP_STATUS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
            </select>
          </F>
          <button className="btn btn-primary" onClick={save}><Plus size={14}/> Simpan Trip</button>
        </div>
      </div>
    </>
  )
}

// ── Detail + proof of delivery ───────────────────────────────────────────────
function DetailPanel({ tenantId, trip, onClose, onChange }) {
  const ref = useFocusTrap(true)
  const fileRef = useRef(null)
  const [err, setErr] = useState(null)
  const [tab, setTab] = useState('detail')
  useEffect(() => { setTab('detail') }, [trip.id])
  const st = TRIP_STATUS[trip.status] || TRIP_STATUS.scheduled

  // ── Penjagaan pre-cooling ────────────────────────────────────────────────
  // Tempatnya di sini, bukan saat trip dibuat: di titik inilah muat sudah
  // terjadi dan pertanyaannya jadi punya arti.
  //
  // Bentuknya PERINGATAN BERALASAN, bukan larangan. Menahan truk yang sudah
  // bermuatan tidak menyelamatkan apa pun — muatannya sudah naik. Yang terjadi
  // kalau dilarang keras bukan orang memperbaiki keadaan, melainkan orang
  // melompati status. Peringatan yang tercatat lebih jujur dan bisa ditelusuri.
  //
  // Larangan yang sesungguhnya nanti pindah ke kejadian pintu pertama, begitu
  // sensor pintu terpasang — di situ masih bisa dicegah.
  const [vehicles, setVehicles] = useState([])
  useEffect(() => { Vehicles.list(tenantId).then(d => setVehicles(d || [])).catch(() => {}) }, [tenantId])

  // ── Realisasi biaya ──────────────────────────────────────────────────────
  const [setting, setSetting] = useState(DEFAULT_SETTINGS)
  useEffect(() => {
    getFinanceSettings(tenantId).then(d => setSetting(d || DEFAULT_SETTINGS)).catch(() => {})
  }, [tenantId])

  const isiAwal = () => Object.fromEntries(POS.map(([k]) =>
    [k, trip.realisasi?.[k] == null ? '' : String(trip.realisasi[k])]))
  const [rea, setRea] = useState(isiAwal)
  const [reaSrc, setReaSrc] = useState(() => ({ ...(trip.realisasi_src || {}) }))
  const [reaNote, setReaNote] = useState(trip.realisasi_note || '')
  const [reaMsg, setReaMsg] = useState(null)
  // BBM aktual TIDAK diketik dalam rupiah:
  //     BBM aktual = liter terisi × harga per liter
  // Liter terisi datang dari sensor level BBM — kenaikan mendadak level tangki
  // adalah peristiwa pengisian, dan selisihnya volume yang masuk. Sensornya
  // belum ada di prototipe, jadi liternya diketik dari nota dan ditandai
  // sumbernya. Rupiah tidak pernah jadi isian: begitu diketik langsung, liter
  // hilang, padahal liter itu yang dipakai menghitung konsumsi kendaraan.
  const [liter, setLiter] = useState(() => trip.realisasi_liter == null ? '' : String(trip.realisasi_liter))
  const [hargaLiter, setHargaLiter] = useState(() => trip.harga_bbm_realisasi == null ? '' : String(trip.harga_bbm_realisasi))
  const [literSrc, setLiterSrc] = useState(trip.liter_sumber || null)
  useEffect(() => {
    setRea(isiAwal()); setReaSrc({ ...(trip.realisasi_src || {}) })
    setReaNote(trip.realisasi_note || ''); setReaMsg(null)
    setLiter(trip.realisasi_liter == null ? '' : String(trip.realisasi_liter))
    setHargaLiter(trip.harga_bbm_realisasi == null ? '' : String(trip.harga_bbm_realisasi))
    setLiterSrc(trip.liter_sumber || null)
  }, [trip.id])

  const hargaBBM = Number(setting.fuel_price_idr) || DEFAULT_SETTINGS.fuel_price_idr
  // CR-03: yang diminta liter dari SENSOR level BBM. Prototipe belum punya
  // sensornya, jadi dipakai cadangan dari jarak dan hasilnya ditandai perkiraan.
  const konsDetail = konsumsiKendaraan(loadTrips(tenantId), trip.plate, hargaBBM)
  // Basis jaraknya sama dengan basis budget: jarak jalan, bukan jarak lurus.
  const jarakJalanDetail = trip.dist_km != null ? Math.round(trip.dist_km * FAKTOR_JARAK_JALAN) : null
  const literPerkiraan = jarakJalanDetail != null ? jarakJalanDetail / konsDetail.nilai : null
  const bbmHitung = literPerkiraan != null ? Math.round(literPerkiraan * hargaBBM) : null

  // Harga per liter mengikuti Pengaturan Keuangan selama belum diisi sendiri.
  // Tetap bisa diubah: harga di SPBU berbeda antar daerah dan antar tanggal,
  // dan yang dipakai harus harga yang benar-benar dibayar.
  const hargaLiterNum = Number(hargaLiter) > 0 ? Number(hargaLiter) : hargaBBM
  const literNum = Number(liter) > 0 ? Number(liter) : 0
  const bbmAktual = Math.round(literNum * hargaLiterNum)

  const setPos = (k, v) => {
    setRea(p => ({ ...p, [k]: v }))
    // Nilai hasil hitung yang diubah tangan berubah statusnya jadi manual, dan
    // alasannya diminta. Tanpa itu, angka hitung dan angka ketik terlihat sama.
    setReaSrc(p => (p[k] === 'auto' ? { ...p, [k]: 'manual' } : p))
  }
  // Cadangan ketika notanya tidak ada: liter diperkirakan dari jarak, dan
  // ditandai perkiraan supaya tidak ikut dipakai menghitung konsumsi kendaraan.
  const hitungBBM = () => {
    if (literPerkiraan == null) return
    setLiter(literPerkiraan.toFixed(1))
    setLiterSrc('perkiraan'); setReaSrc(p => ({ ...p, bbm: 'auto' }))
  }
  const reaAngka = { ...Object.fromEntries(POS.map(([k]) => [k, Number(rea[k]) || 0])), bbm: bbmAktual }
  const reaJumlah = POS.reduce((n, [k]) => n + reaAngka[k], 0)
  const budJumlah = Number(trip.budget) || 0
  const adaManualSetelahAuto = POS.some(([k]) =>
    reaSrc[k] === 'manual' && trip.realisasi_src?.[k] === 'auto')
  const perluAlasan = adaManualSetelahAuto && !reaNote.trim()

  const simpanRealisasi = () => {
    if (perluAlasan) { setReaMsg('Alasan wajib diisi karena nilai hasil hitung diubah.'); return }
    updateTrip(tenantId, trip.id, {
      realisasi: reaAngka,
      realisasi_src: reaSrc,
      realisasi_note: reaNote.trim() || null,
      realisasi_at: new Date().toISOString(),
      // Liter disimpan tersendiri, bukan hanya rupiahnya. Dari sinilah
      // konsumsi nyata kendaraan dihitung; kalau yang tersimpan cuma rupiah,
      // liter harus ditebak balik dari harga dan hasilnya meleset tiap kali
      // harga berubah di tengah bulan.
      realisasi_liter: literNum || null,
      harga_bbm_realisasi: hargaLiterNum,
      liter_sumber: literNum ? (literSrc || 'nota') : null,
    })
    setReaMsg('Realisasi tersimpan.'); onChange()
  }
  const [gate, setGate] = useState(null)      // { status, cmp, sesi }
  const [gateNote, setGateNote] = useState('')
  const [gateAck, setGateAck] = useState(false)

  const cmpOf = () => {
    const v = vehicles.find(x => x.plate === trip.plate)
    return v ? compartmentsOf(tenantId, v.code).find(c => c.active) || null : null
  }
  const sesiOf = (cmp) => {
    if (!cmp) return null
    const raw = activePrecoolOf(tenantId, cmp.code) || lastPrecoolOf(tenantId, cmp.code)
    return raw && !PRECOOL_ENDED.includes(raw.status) ? advancePrecool(tenantId, raw, cmp) : raw
  }

  const simpanStatus = (status, extra = {}) => {
    updateTrip(tenantId, trip.id, { status, ...extra }); onChange()
  }

  const setStatus = (status) => {
    if (status !== 'in_transit') { simpanStatus(status); return }
    const cmp = cmpOf()
    if (!cmp) { simpanStatus(status); return }          // bukan kendaraan berpendingin
    const sesi = sesiOf(cmp)
    if (sesi && sesi.status === 'done') {
      // Hasilnya DIBEKUKAN bersama trip: memperbaiki master besok tidak boleh
      // mengubah bukti pengiriman hari ini.
      simpanStatus(status, { precool_result: { sesi: sesi.id, status: sesi.status,
        done_at: sesi.done_at, required_min: sesi.required_min, compartment: cmp.code } })
      return
    }
    setGate({ status, cmp, sesi }); setGateNote(''); setGateAck(false)
  }
  const onUpload = (e) => {
    const files = [...(e.target.files || [])]
    if (!files.length) return
    setErr(null)
    let done = 0; const added = []
    files.forEach(file => {
      if (file.size > MAX_POD_BYTES) { setErr(`"${file.name}" > 1 MB — kompres dulu (prototype).`); done++; return }
      const r = new FileReader()
      r.onload = () => {
        added.push({ name:file.name, type:file.type, dataUrl:String(r.result) })
        if (++done === files.length && added.length) {
          updateTrip(tenantId, trip.id, { pods:[...(trip.pods||[]), ...added] }); onChange()
        }
      }
      r.readAsDataURL(file)
    })
    e.target.value = ''
  }
  const removePod = (idx) => { updateTrip(tenantId, trip.id, { pods: trip.pods.filter((_,i)=>i!==idx) }); onChange() }

  return (
    <>
      <div className="so-back" onClick={onClose}/>
      <div className="slide-over" role="dialog" aria-modal="true" aria-label="Detail Trip" ref={ref} tabIndex={-1}>
        <div className="so-hdr">
          <div><h2 className="so-title">{trip.vehicle} · {trip.plate}</h2>
            <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:2}}>{[trip.route_from, ...(trip.waypoints||[]), trip.route_to].filter(Boolean).join(' → ')}</div></div>
          <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={15}/></button>
        </div>
        <div className="so-body" style={{display:'flex',flexDirection:'column',gap:0}}>
          <div role="tablist" aria-label="Bagian detail trip" style={{display:'flex',gap:6,marginBottom:14}}>
            {[['detail','Detail',FileText],['geofence',`Geofence (${geofencesOf(trip).length})`,MapPin]].map(([k,l,Ic])=>(
              <button key={k} role="tab" aria-selected={tab===k}
                className={`btn ${tab===k?'btn-sm-primary':'btn-sm-outline'}`}
                onClick={()=>setTab(k)}><Ic size={13}/> {l}</button>
            ))}
          </div>
          {tab === 'geofence' ? <TripGeofenceTab trip={trip}/> : <>
          {trip.description && <Row label="Deskripsi" val={trip.description}/>}
          <Row label="Driver" val={trip.driver || '—'}/>
          <Row label="Berangkat" val={dt(trip.depart)} mono/>
          <Row label="Tiba" val={dt(trip.arrive)} mono/>
          {trip.dist_km != null && <Row label="Jarak" val={`${trip.dist_km} km`} mono/>}
          <Row label="Total Budget" val={idr(trip.budget)} mono/>
          {trip.budget_items && (
            <div style={{padding:'8px 0 4px'}}>
              <div style={{fontSize:10.5,color:'var(--text-300)',textTransform:'uppercase',letterSpacing:'.06em',marginBottom:6}}>Rincian Budget</div>
              {[['BBM',trip.budget_items.bbm],['Tol',trip.budget_items.tol],['Parkir',trip.budget_items.parkir],['Uang Makan',trip.budget_items.makan],['Lainnya',trip.budget_items.lain]].map(([l,v])=>(
                <div key={l} style={{display:'flex',justifyContent:'space-between',padding:'4px 0',fontSize:11.5}}>
                  <span style={{color:'var(--text-300)'}}>{l}</span>
                  <span style={{fontFamily:'var(--font-mono)',color:'var(--text-200)'}}>{idr(v||0)}</span>
                </div>
              ))}
            </div>
          )}
          {/* ── Realisasi Biaya ─────────────────────────────────────────── */}
          <div style={{marginTop:14,paddingTop:12,borderTop:'1px solid var(--border-dim)'}}>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:8}}>
              <span className="sect-lbl" style={{flex:1}}>Realisasi Biaya</span>
              {realisasiBelumDiisi(trip) && (
                <span className="badge badge-warn" style={{fontSize:9.5}}>belum diisi</span>
              )}
            </div>

            <div style={{display:'grid',gridTemplateColumns:'1fr 84px 96px 84px',gap:'6px 8px',alignItems:'center'}}>
              <span style={{fontSize:10.5,color:'var(--text-300)'}}>Pos</span>
              <span style={{fontSize:10.5,color:'var(--text-300)',textAlign:'right'}}>Budget</span>
              <span style={{fontSize:10.5,color:'var(--text-300)',textAlign:'right'}}>Realisasi</span>
              <span style={{fontSize:10.5,color:'var(--text-300)',textAlign:'right'}}>Selisih</span>

              {POS.map(([k,l]) => {
                const bud = Number(trip.budget_items?.[k]) || 0
                const sel = bud - reaAngka[k]
                return (
                  <Fragment key={k}>
                    <span style={{fontSize:11.5,color:'var(--text-200)'}}>
                      {l}
                      {k === 'bbm' && (
                        <span style={{fontSize:9,color:'var(--text-300)',marginLeft:5}}>
                          {literSrc === 'perkiraan' ? 'perkiraan' : 'hasil hitung'}
                        </span>
                      )}
                      {k !== 'bbm' && reaSrc[k] === 'auto' && (
                        <span style={{fontSize:9,color:'var(--cyan)',marginLeft:5}}>perkiraan</span>
                      )}
                    </span>
                    <span className="mono" style={{fontSize:11,color:'var(--text-300)',textAlign:'right'}}>{idr(bud)}</span>
                    {k === 'bbm'
                      ? <span className="mono" title="Hasil liter × harga per liter — diisi lewat dua kolom di bawah"
                          style={{fontSize:11,textAlign:'right',padding:'4px 6px',borderRadius:5,
                            background:'var(--bg-overlay)',border:'1px dashed var(--border-base)',
                            color: bbmAktual ? 'var(--text-100)' : 'var(--text-300)'}}>
                          {bbmAktual ? idr(bbmAktual) : '—'}
                        </span>
                      : <input className="input" type="number" min={0} value={rea[k]} onChange={e=>setPos(k, e.target.value)}
                          placeholder="0"
                          style={{ padding:'4px 6px',fontSize:11,textAlign:'right',fontFamily:'var(--font-mono)' }}/>}
                    <span className="mono" style={{fontSize:11,textAlign:'right',
                      color: reaAngka[k] === 0 ? 'var(--text-300)' : sel < 0 ? 'var(--down)' : 'var(--up)'}}>
                      {reaAngka[k] === 0 ? '—' : idr(sel)}
                    </span>
                  </Fragment>
                )
              })}

              <span style={{fontSize:11.5,fontWeight:600,color:'var(--text-100)'}}>Total</span>
              <span className="mono" style={{fontSize:11,fontWeight:600,textAlign:'right'}}>{idr(budJumlah)}</span>
              <span className="mono" style={{fontSize:11,fontWeight:600,textAlign:'right',color:'var(--cyan)'}}>{idr(reaJumlah)}</span>
              <span className="mono" style={{fontSize:11,fontWeight:600,textAlign:'right',
                color: reaJumlah === 0 ? 'var(--text-300)' : budJumlah - reaJumlah < 0 ? 'var(--down)' : 'var(--up)'}}>
                {reaJumlah === 0 ? '—' : idr(budJumlah - reaJumlah)}
              </span>
            </div>

            {/* Dua angka yang benar-benar tercetak di nota SPBU. Rupiahnya
                hasil perkalian keduanya, bukan isian tersendiri. */}
            <div style={{marginTop:10,padding:'9px 10px',borderRadius:'var(--radius)',
                         background:'var(--bg-overlay)',border:'1px solid var(--border-dim)'}}>
              <div style={{fontSize:10.5,color:'var(--text-300)',textTransform:'uppercase',
                           letterSpacing:'.06em',marginBottom:7}}>Perhitungan BBM Aktual</div>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'6px 10px',alignItems:'center'}}>
                <label style={{fontSize:11,color:'var(--text-200)'}}>
                  Liter terisi
                  <span style={{fontSize:9,marginLeft:5,color: literSrc === 'sensor' ? 'var(--up)' : 'var(--text-300)'}}>
                    {literSrc === 'sensor' ? 'dari sensor' : literSrc === 'perkiraan' ? 'perkiraan' : literSrc === 'nota' ? 'dari nota' : 'sensor belum terpasang'}
                  </span>
                </label>
                <label style={{fontSize:11,color:'var(--text-200)'}}>Harga / Liter (Rp)</label>
                <input className="input" type="number" min={0} step="0.1" value={liter}
                  onChange={e=>{ setLiter(e.target.value); setLiterSrc('nota') }}
                  placeholder="mis. 19.4"
                  style={{ padding:'5px 7px',fontSize:11.5,fontFamily:'var(--font-mono)' }}/>
                <input className="input" type="number" min={0} value={hargaLiter}
                  onChange={e=>setHargaLiter(e.target.value)}
                  placeholder={String(hargaBBM)}
                  style={{ padding:'5px 7px',fontSize:11.5,fontFamily:'var(--font-mono)' }}/>
              </div>
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:7,lineHeight:1.55}}>
                {literNum > 0
                  ? <>BBM aktual = {literNum} L × {idr(hargaLiterNum)}/L = <b style={{color:'var(--cyan)'}}>{idr(bbmAktual)}</b>
                      {literSrc === 'perkiraan' && ' · liter masih perkiraan, ganti dengan angka nota bila ada'}</>
                  : <>Liter diisi sendiri oleh sensor level BBM begitu terpasang. Sementara itu diketik dari nota SPBU —
                      rupiahnya tetap hasil hitung. Harga mengikuti Pengaturan Keuangan ({idr(hargaBBM)}/L) selama tidak diisi.</>}
              </div>
              {bbmHitung != null && (
                <div style={{display:'flex',alignItems:'center',gap:8,marginTop:8,flexWrap:'wrap'}}>
                  <button className="btn btn-sm-outline" onClick={hitungBBM}>Perkirakan liter dari jarak</button>
                  <span style={{fontSize:10.5,color:'var(--text-300)',lineHeight:1.5}}>
                    {jarakJalanDetail} km ÷ {konsDetail.nilai.toFixed(1)} km/L = {literPerkiraan.toFixed(1)} L · perkiraan
                  </span>
                </div>
              )}
            </div>
            <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:6,lineHeight:1.55}}>
              Sumber yang dituju: <b>sensor level BBM</b> mendeteksi pengisian (kenaikan mendadak level tangki),
              volumenya dikali harga per liter. Channel <span className="mono">level_bbm</span> sudah ada di Device
              Profile kendaraan, tetapi butuh kapasitas tangki per kendaraan dan kalibrasi sensor sebelum angkanya
              bisa dipercaya. Liter yang tersimpan juga dipakai menghitung konsumsi nyata kendaraan ini — liter
              hasil perkiraan tidak ikut.
            </div>

            {adaManualSetelahAuto && (
              <div style={{marginTop:9}}>
                <div style={{fontSize:10.5,color:'var(--text-300)',marginBottom:4}}>Alasan mengubah nilai hasil hitung *</div>
                <input className="input" value={reaNote} onChange={e=>setReaNote(e.target.value)}
                  placeholder="mis. isi penuh di SPBU, nota Rp 265.000" style={{ fontSize:11.5 }}/>
              </div>
            )}

            <div style={{display:'flex',alignItems:'center',gap:10,marginTop:10}}>
              <button className="btn btn-sm-primary" onClick={simpanRealisasi}>Simpan Realisasi</button>
              {trip.realisasi_at && (
                <span style={{fontSize:10.5,color:'var(--text-300)'}}>
                  Terakhir disimpan {String(trip.realisasi_at).slice(0,16).replace('T',' ')}
                </span>
              )}
            </div>
            {reaMsg && (
              <div style={{fontSize:11,marginTop:6,color: reaMsg.startsWith('Alasan') ? 'var(--down)' : 'var(--up)'}}>{reaMsg}</div>
            )}
            <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:8,lineHeight:1.55}}>
              Nota dan bukti pengeluaran diunggah pada bagian Bukti Pengiriman di bawah.
              Servis &amp; Sparepart tidak ada di sini — biaya pemeliharaan datang dari Work Order.
            </div>
          </div>

          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 0',borderBottom:'1px solid var(--border-dim)'}}>
            <span style={{fontSize:12,color:'var(--text-300)'}}>Status</span>
            <select className="select w-full" value={trip.status} onChange={e=>setStatus(e.target.value)} style={{ width:'auto' }}>
              {Object.entries(TRIP_STATUS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>

          {/* Proof of delivery */}
          <div style={{marginTop:16}}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}}>
              <span className="sect-lbl">Bukti Pengiriman (Proof of Delivery)</span>
              <label className="btn btn-sm-outline" style={{cursor:'pointer'}}>
                <Upload size={12}/> Unggah
                <input className="input" ref={fileRef} type="file" accept="image/*,.pdf,.doc,.docx" multiple onChange={onUpload} style={{display:'none'}}/>
              </label>
            </div>
            {err && <div style={{fontSize:11.5,color:'var(--down)',marginBottom:8}}>{err}</div>}
            {(!trip.pods || trip.pods.length===0) ? (
              <div style={{fontSize:12,color:'var(--text-300)',textAlign:'center',padding:'20px 0',border:'1px dashed var(--border-base)',borderRadius:'var(--radius)'}}>
                Belum ada bukti — unggah foto barang diterima atau dokumen tanda terima.
              </div>
            ) : (
              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(90px,1fr))',gap:10}}>
                {trip.pods.map((p,i)=>{
                  const isImg = p.type?.startsWith('image/')
                  return (
                    <div key={i} style={{position:'relative',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',overflow:'hidden',background:'var(--bg-overlay)'}}>
                      <a href={p.dataUrl} target="_blank" rel="noreferrer" title={p.name} style={{display:'block',textDecoration:'none'}}>
                        {isImg
                          ? <img src={p.dataUrl} alt={p.name} style={{width:'100%',height:70,objectFit:'cover',display:'block'}}/>
                          : <div style={{height:70,display:'flex',alignItems:'center',justifyContent:'center'}}><FileText size={26} style={{color:'var(--cyan)'}}/></div>}
                        <div style={{fontSize:9.5,color:'var(--text-300)',padding:'4px 5px',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{p.name}</div>
                      </a>
                      <button aria-label="Hapus bukti" onClick={()=>removePod(i)}
                        style={{position:'absolute',top:3,right:3,background:'rgba(0,0,0,.55)',border:'none',borderRadius:4,padding:2,cursor:'pointer',display:'flex'}}>
                        <Trash2 size={12} style={{color:'#fff'}}/>
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <button className="btn btn-sm-ghost" onClick={()=>{ removeTrip(tenantId, trip.id); onChange(); onClose() }} style={{marginTop:20,color:'var(--down)',alignSelf:'flex-start'}}>
            <Trash2 size={12}/> Hapus Trip
          </button>
          </>}
        </div>
      </div>

      {/* Peringatan pre-cooling saat trip dinyatakan berjalan. Boleh dilanjutkan,
          tetapi alasannya tercatat — itulah yang membedakannya dari sekadar
          tombol OK yang ditekan orang tanpa membaca. */}
      {gate && (() => {
        const pr = gate.sesi ? precoolProgress(gate.sesi, gate.cmp) : null
        const keterangan = !gate.sesi
          ? 'Belum ada sesi pre-cooling sama sekali untuk kompartemen ini.'
          : gate.sesi.status === 'cooling' ? `Masih menurunkan suhu — ${gate.cmp.temp}°C menuju ${gate.sesi.setpoint}°C.`
          : gate.sesi.status === 'reached' ? `Baru stabil ${pr.stable} dari ${pr.required} menit — kurang ${pr.sisa} menit.`
          : gate.sesi.status === 'failed' ? `Sesi terakhir gagal: ${gate.sesi.end_reason}.`
          : `Sesi terakhir dihentikan: ${gate.sesi.end_reason}.`
        return (
          <div className="modal-back" onClick={() => setGate(null)}>
            <div className="modal" role="dialog" aria-modal="true" aria-label="Suhu boks belum dinyatakan siap"
              onClick={e => e.stopPropagation()} style={{maxWidth:470}}>
              <div className="modal-hdr">
                <h2 className="modal-title" style={{display:'flex',alignItems:'center',gap:8}}>
                  <AlertTriangle size={16} style={{color:'var(--warn)'}}/> Suhu boks belum dinyatakan siap
                </h2>
                <div style={{fontSize:12,color:'var(--text-300)',marginTop:4,lineHeight:1.55}}>
                  {gate.cmp.name} · {keterangan}
                </div>
              </div>
              <div className="modal-body">
                <div style={{fontSize:12,color:'var(--text-200)',lineHeight:1.6,marginBottom:12}}>
                  Trip tetap bisa dijalankan, tetapi alasannya akan tercatat pada trip ini dan
                  ikut terbawa ke laporan rantai dingin.
                </div>
                <div style={{fontSize:11,color:'var(--text-300)',marginBottom:6}}>Alasan melanjutkan *</div>
                <textarea className="textarea" rows={3} value={gateNote} onChange={e => setGateNote(e.target.value)}
                  placeholder="mis. muatan kering, tidak memerlukan rantai dingin"
                  style={{width:'100%',background:'var(--bg-overlay)',border:'1px solid var(--border-base)',
                    borderRadius:'var(--radius)',padding:'8px 10px',fontSize:12.5,color:'var(--text-100)',
                    outline:'none',boxSizing:'border-box',resize:'vertical'}}/>
                <label style={{display:'flex',alignItems:'flex-start',gap:8,marginTop:12,cursor:'pointer'}}>
                  <input className="input" type="checkbox" checked={gateAck} onChange={e => setGateAck(e.target.checked)} style={{marginTop:2}}/>
                  <span style={{fontSize:11.5,color:'var(--text-200)',lineHeight:1.5}}>
                    Saya nyatakan suhu boks sudah siap saat muat.
                    <span style={{color:'var(--text-300)'}}> Pernyataan ini dicatat terpisah dan tidak
                    mengubah hasil hitung sesi.</span>
                  </span>
                </label>
              </div>
              <div className="modal-ftr" style={{display:'flex',justifyContent:'flex-end',gap:8}}>
                <button className="btn btn-sm-outline" onClick={() => setGate(null)}>Batal</button>
                <button className="btn btn-sm-primary" disabled={!gateNote.trim()}
                  onClick={() => {
                    simpanStatus(gate.status, {
                      precool_result: gate.sesi
                        ? { sesi: gate.sesi.id, status: gate.sesi.status, compartment: gate.cmp.code,
                            required_min: gate.sesi.required_min }
                        : { sesi: null, status: 'tidak ada sesi', compartment: gate.cmp.code },
                      precool_override_reason: gateNote.trim(),
                      precool_override_at: new Date().toISOString(),
                      precool_ack: gateAck,
                    })
                    setGate(null)
                  }}>Lanjutkan</button>
              </div>
            </div>
          </div>
        )
      })()}
    </>
  )
}

function F({ label, children }) {
  return <label style={{display:'flex',flexDirection:'column',gap:5}}><span style={{fontSize:11,color:'var(--text-300)'}}>{label}</span>{children}</label>
}
function Row({ label, val, mono }) {
  return (
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 0',borderBottom:'1px solid var(--border-dim)'}}>
      <span style={{fontSize:12,color:'var(--text-300)'}}>{label}</span>
      <span style={{fontFamily:mono?'var(--font-mono)':'var(--font-body)',fontSize:12.5,color:'var(--text-100)'}}>{val}</span>
    </div>
  )
}
