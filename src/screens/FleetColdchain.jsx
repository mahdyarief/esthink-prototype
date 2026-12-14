import { useState, useEffect, useMemo } from 'react'
import {
  Thermometer, AlertTriangle, DoorOpen, DoorClosed, BatteryLow, Snowflake,
  X, CheckCircle, Truck, Wifi, ChevronRight,
} from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine,
} from 'recharts'
import { Vehicles } from '../lib/api'
import { loadTrips } from '../lib/trips'
import {
  loadCompartments, loadExcursions, closeExcursion, statusOf, deviationOf,
  sensorIssue, tempSeries, summary, CMP_STATUS, ZONE_PRESETS,
  precoolingCheck, precoolingLabel, PRECOOL_STATUS,
  PRECOOL_SESSION, PRECOOL_ENDED, activePrecoolOf, lastPrecoolOf,
  startPrecool, stopPrecool, advancePrecool, precoolProgress,
} from '../lib/coldchain'

// Fleet & Vehicle ▸ Cold-Chain Monitoring
//
// MVP: satu kendaraan satu kompartemen, jadi baris tabel ini sekaligus mewakili
// kendaraannya. Ambang batas tetap melekat pada zona muatan, bukan pada
// kendaraan — itu sebabnya zona, setpoint, dan rentang tetap ditampilkan.
export default function FleetColdchain({ tenantId, onNavigate }) {
  const [cmps, setCmps] = useState([])
  const [excs, setExcs] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [sel, setSel] = useState(null)          // kompartemen yang dibuka
  const [filter, setFilter] = useState('all')
  const [closing, setClosing] = useState(null)  // excursion yang sedang ditutup
  const [note, setNote] = useState('')

  const [trips, setTrips] = useState([])
  const [preTick, setPreTick] = useState(0)     // memicu sesi berjalan satu langkah
  const [stopping, setStopping] = useState(null)
  const [stopNote, setStopNote] = useState('')
  const [preErr, setPreErr] = useState(null)
  const reload = () => {
    setCmps(loadCompartments(tenantId)); setExcs(loadExcursions(tenantId))
    setTrips(loadTrips(tenantId))
  }
  useEffect(() => { reload() }, [tenantId])
  useEffect(() => {
    if (!tenantId) return
    Vehicles.list(tenantId).then(d => setVehicles(d || [])).catch(() => {})
  }, [tenantId])

  // Sesi pre-cooling berjalan terhadap waktu nyata, jadi layar perlu berdetak.
  // 15 detik cukup: yang dihitung satuannya menit.
  useEffect(() => {
    const t = setInterval(() => setPreTick(n => n + 1), 15000)
    return () => clearInterval(t)
  }, [])

  const plateOf = (code) => vehicles.find(v => v.code === code)?.plate || code

  // Pre-cooling dinilai PER TRIP, bukan per kompartemen. Yang ditampilkan di
  // detail adalah trip terdekat kendaraan ini yang belum selesai; kalau tidak
  // ada, tidak ada yang bisa dinilai.
  const tripOf = (cmp) => {
    const plate = plateOf(cmp.vehicle)
    return trips
      .filter(t => t.plate === plate && t.status !== 'delivered' && t.status !== 'cancelled' && t.depart)
      .sort((a, b) => String(a.depart).localeCompare(String(b.depart)))[0] || null
  }
  const s = useMemo(() => summary(tenantId), [cmps, tenantId])

  const shown = cmps.filter(c => {
    if (filter === 'all') return true
    if (filter === 'issue') return ['excursion', 'warn', 'stale', 'unlinked'].includes(statusOf(c))
    return statusOf(c) === filter
  })

  const openExcs = excs.filter(e => e.status === 'open')

  const submitClose = () => {
    if (!note.trim()) return
    setExcs(closeExcursion(tenantId, closing.id, note.trim(), 'Rudi Hartono'))
    setClosing(null); setNote('')
  }

  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Cold-Chain Monitoring</h1>
        <div className="page-sub">
          {s.aktif} kendaraan berpendingin aktif dari {s.total} terdaftar ·{' '}
          {s.excursion > 0 ? `${s.excursion} excursion` : 'semua dalam batas'}
        </div>
      </div>

      <div style={{display:'flex',alignItems:'flex-start',gap:10,background:'var(--cyan-dim)',
        border:'1px solid var(--border-dim)',borderRadius:'var(--radius)',padding:'10px 14px',
        marginBottom:16,fontSize:12,color:'var(--text-200)',lineHeight:1.55}}>
        <Snowflake size={15} style={{color:'var(--cyan)',flexShrink:0,marginTop:1}}/>
        <span>
          Tahap ini <b>satu kendaraan satu zona suhu</b>, jadi satu baris di bawah mewakili satu
          kendaraan. Ambang batasnya tetap mengikuti <b>zona muatan</b>, bukan kendaraannya.
          <b> Excursion</b> dihitung saat suhu keluar rentang <b>lebih lama dari toleransi</b> zona,
          supaya bongkar-muat yang wajar tidak tercatat sebagai pelanggaran.
        </span>
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { label:'Dalam Batas',      val:s.ok,            c:'c-up',   color:'var(--up)' },
          { label:'Excursion Aktif',  val:s.openExcursions,c:'c-down', color:'var(--down)' },
          { label:'Pintu Terbuka',    val:s.doorOpen,      c:'c-warn', color:'var(--warn)' },
          { label:'Sensor Bermasalah',val:s.sensorIssues,  c:'c-cyan', color:'var(--cyan)' },
        ].map(k => (
          <div key={k.label} className={`kpi ${k.c}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <Thermometer size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {/* Excursion terbuka — didahulukan karena ini yang menuntut tindakan */}
      {openExcs.length > 0 && (
        <div className="card p-[15px] gap-0 mb-4" style={{padding:0,overflow:'hidden',borderColor:'rgba(255,45,85,.3)'}}>
          <div style={{padding:'10px 16px',borderBottom:'1px solid var(--border-dim)',
            background:'var(--down-dim)',display:'flex',alignItems:'center',gap:8}}>
            <AlertTriangle size={14} style={{color:'var(--down)'}}/>
            <span style={{fontSize:12.5,fontWeight:600,color:'var(--down)'}}>
              {openExcs.length} excursion belum ditindak
            </span>
          </div>
          {openExcs.map(e => {
            const c = cmps.find(x => x.code === e.compartment)
            return (
              <div key={e.id} style={{padding:'11px 16px',borderBottom:'1px solid var(--border-dim)',
                display:'flex',alignItems:'center',gap:12}}>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:12.5,color:'var(--text-100)'}}>
                    {plateOf(e.vehicle)} · {c?.name || e.compartment}
                  </div>
                  <div style={{fontSize:11,color:'var(--text-300)',marginTop:2}}>
                    Sejak <span className="mono">{e.start}</span> · {e.duration_min} menit ·
                    puncak <span className="mono">{e.peak}°C</span> (batas {e.limit}°C) · {e.cause}
                  </div>
                </div>
                <button className="btn btn-sm-outline" style={{flexShrink:0}}
                  onClick={() => { setClosing(e); setNote('') }}>
                  <CheckCircle size={12}/> Tindak
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* Filter */}
      <div style={{display:'flex',gap:8,marginBottom:12,flexWrap:'wrap'}}>
        {[['all','Semua'],['issue','Perlu perhatian'],['ok','Dalam batas'],
          ['excursion','Excursion'],['stale','Sensor diam'],['unlinked','Belum ada data'],
          ['off','Nonaktif']].map(([v,l]) => (
          <button key={v} className={`btn ${filter===v?'btn-sm-outline':'btn-sm-ghost'}`}
            onClick={() => setFilter(v)}>{l}</button>
        ))}
      </div>

      {/* Tabel kompartemen */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Status</th><th>Kendaraan</th><th>Zona</th>
              <th>Setpoint</th><th>Suhu</th><th>Rentang</th><th>Pintu</th><th>Sensor</th><th>Aksi</th>
            </tr></thead>
            <tbody>
              {shown.length === 0 && (
                <tr><td colSpan={9} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                  Tidak ada kompartemen pada filter ini
                </td></tr>
              )}
              {shown.map(c => {
                const st = statusOf(c)
                const meta = CMP_STATUS[st]
                const dev = deviationOf(c)
                const issue = sensorIssue(c)
                return (
                  <tr key={c.id} onClick={() => setSel(c)} style={{cursor:'pointer'}}>
                    <td>{meta.badge
                      ? <span className={`badge ${meta.badge}`}>{meta.label}</span>
                      : <span style={{fontSize:11,color:'var(--text-300)'}}>{meta.label}</span>}</td>
                    <td>
                      <div style={{display:'flex',alignItems:'center',gap:5}} onClick={e => e.stopPropagation()}>
                        <Truck size={11} style={{color:'var(--text-300)',flexShrink:0}}/>
                        {onNavigate ? (
                          <button className="btn btn-sm-ghost"
                            style={{padding:0,fontSize:12,color:'var(--cyan)'}}
                            title={`Buka ${plateOf(c.vehicle)} di Fleet Registry`}
                            onClick={() => onNavigate('fleet-registry', { vehicleCode: c.vehicle })}>
                            {plateOf(c.vehicle)}
                          </button>
                        ) : <span style={{fontSize:12}}>{plateOf(c.vehicle)}</span>}
                      </div>
                      {/* Satu kendaraan satu kompartemen — kodenya tetap ditampilkan
                          karena riwayat excursion merujuk ke sana. */}
                      <div style={{fontSize:10,color:'var(--text-300)',fontFamily:'var(--font-mono)',marginTop:2}}>
                        {c.code} · {c.name}
                      </div>
                    </td>
                    <td><span className="badge badge-cyan">{ZONE_PRESETS[c.zone]?.label || c.zone}</span></td>
                    <td style={{fontFamily:'var(--font-mono)',fontSize:11.5,color:'var(--text-300)'}}>{c.setpoint}°C</td>
                    <td>
                      <div style={{fontFamily:'var(--font-mono)',fontSize:13,fontWeight:600,
                        color: st==='excursion' ? 'var(--down)' : st==='warn' ? 'var(--warn)'
                             : st==='stale' || st==='unlinked' ? 'var(--text-300)' : 'var(--up)'}}>
                        {c.temp == null ? 'N/A' : `${c.temp}°C`}
                      </div>
                      {dev > 0 && (
                        <div style={{fontSize:10,color:'var(--down)'}}>+{dev}°C dari batas</div>
                      )}
                    </td>
                    <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>
                      {c.min}…{c.max}°C
                    </td>
                    <td>
                      {c.door == null
                        ? <span style={{fontSize:11.5,color:'var(--text-300)'}} title="Tidak ada sensor pintu">N/A</span>
                        : c.door === 'open'
                        ? <span style={{display:'flex',alignItems:'center',gap:4,fontSize:11.5,color:'var(--warn)'}}>
                            <DoorOpen size={12}/> Terbuka</span>
                        : <span style={{display:'flex',alignItems:'center',gap:4,fontSize:11.5,color:'var(--text-300)'}}>
                            <DoorClosed size={12}/> Tertutup</span>}
                    </td>
                    <td>
                      {issue
                        ? <span style={{display:'flex',alignItems:'center',gap:4,fontSize:11,color:'var(--warn)'}}>
                            <BatteryLow size={12}/> {issue}</span>
                        : c.battery == null || c.rssi == null
                        ? <span style={{fontSize:11,color:'var(--text-300)'}} title="Belum ada perangkat yang mengukur">N/A</span>
                        : <span style={{display:'flex',alignItems:'center',gap:4,fontSize:11,color:'var(--text-300)'}}>
                            <Wifi size={12}/> {c.battery}% · {c.rssi} dBm</span>}
                    </td>
                    <td onClick={e => e.stopPropagation()}>
                      <button className="btn btn-sm-outline" onClick={() => setSel(c)}>
                        Detail <ChevronRight size={11}/>
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
      </div>

      {/* ── Detail kompartemen: grafik suhu + riwayat excursion ─────────── */}
      {sel && (() => {
        const st = statusOf(sel)
        const data = tempSeries(sel)
        const riwayat = excs.filter(e => e.compartment === sel.code)
        return (<>
          <div className="so-back" onClick={() => setSel(null)}/>
          <div className="slide-over" role="dialog" aria-modal="true" aria-label="Detail kompartemen">
            <div className="so-hdr">
              <div style={{minWidth:0}}>
                <h2 className="so-title">{sel.name}</h2>
                <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:2}}>
                  {sel.code} · {plateOf(sel.vehicle)} · {ZONE_PRESETS[sel.zone]?.label}
                </div>
              </div>
              <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={() => setSel(null)}>
                <X size={15}/>
              </button>
            </div>

            <div className="so-body">
              <div style={{display:'flex',gap:10,marginBottom:16}}>
                {[
                  { l:'Suhu kini', v: sel.temp == null ? 'N/A' : `${sel.temp}°C` },
                  { l:'Setpoint',  v:`${sel.setpoint}°C` },
                  { l:'Rentang',   v:`${sel.min}…${sel.max}°C` },
                  { l:'Toleransi', v:`${sel.tolerance_min} mnt` },
                ].map(k => (
                  <div key={k.l} style={{flex:1,padding:'9px 11px',background:'var(--bg-overlay)',
                    border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                    <div style={{fontSize:10,color:'var(--text-300)',textTransform:'uppercase',letterSpacing:'.05em'}}>{k.l}</div>
                    <div style={{fontSize:12.5,color:'var(--text-100)',fontFamily:'var(--font-mono)',marginTop:3}}>{k.v}</div>
                  </div>
                ))}
              </div>

              <div style={{marginBottom:8,fontSize:11,fontFamily:'var(--font-mono)',letterSpacing:'.06em',
                textTransform:'uppercase',color:'var(--text-300)'}}>Suhu 24 Jam Terakhir</div>
              <div className="card p-[15px] gap-0" style={{padding:'12px 8px 4px',marginBottom:18}}>
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-dim)"/>
                    <XAxis dataKey="jam" tick={{fontSize:9,fill:'var(--text-300)'}} interval={7}/>
                    <YAxis tick={{fontSize:10,fill:'var(--text-300)'}} width={38} unit="°"/>
                    <Tooltip contentStyle={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',fontSize:11}}/>
                    <ReferenceLine y={sel.max} stroke="var(--down)" strokeDasharray="4 4"
                      label={{value:`max ${sel.max}°`, fontSize:9, fill:'var(--down)', position:'insideTopRight'}}/>
                    <ReferenceLine y={sel.min} stroke="var(--down)" strokeDasharray="4 4"
                      label={{value:`min ${sel.min}°`, fontSize:9, fill:'var(--down)', position:'insideBottomRight'}}/>
                    <ReferenceLine y={sel.setpoint} stroke="var(--cyan)" strokeDasharray="2 3"/>
                    <Area dataKey="suhu" stroke="var(--cyan)" fill="var(--cyan)" fillOpacity={0.16} strokeWidth={2}/>
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div style={{marginBottom:10,fontSize:11,fontFamily:'var(--font-mono)',letterSpacing:'.06em',
                textTransform:'uppercase',color:'var(--text-300)'}}>Riwayat Excursion ({riwayat.length})</div>
              {riwayat.length === 0 ? (
                <div style={{fontSize:12,color:'var(--text-300)',padding:'6px 0'}}>
                  Belum pernah keluar batas.
                </div>
              ) : riwayat.map(e => (
                <div key={e.id} style={{padding:'10px 12px',marginBottom:8,background:'var(--bg-overlay)',
                  border:`1px solid ${e.status==='open'?'rgba(255,45,85,.3)':'var(--border-dim)'}`,
                  borderRadius:'var(--radius)'}}>
                  <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}>
                    <span className={`badge ${e.status==='open'?'badge-critical':'badge-up'}`} style={{fontSize:9.5}}>
                      {e.status==='open'?'Belum ditindak':'Selesai'}
                    </span>
                    <span style={{fontFamily:'var(--font-mono)',fontSize:11.5,color:'var(--text-100)'}}>{e.start}</span>
                    <span style={{flex:1}}/>
                    <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>
                      {e.duration_min} mnt · puncak {e.peak}°C
                    </span>
                  </div>
                  <div style={{fontSize:11.5,color:'var(--text-200)'}}>{e.cause}</div>
                  {e.action && (
                    <div style={{fontSize:11,color:'var(--text-300)',marginTop:5,lineHeight:1.55,
                      paddingTop:5,borderTop:'1px solid var(--border-dim)'}}>
                      <b>Tindakan:</b> {e.action} — <i>{e.actor}</i>
                    </div>
                  )}
                  {e.status === 'open' && (
                    <button className="btn btn-sm-outline" style={{marginTop:8}}
                      onClick={() => { setClosing(e); setNote('') }}>
                      <CheckCircle size={12}/> Tindak
                    </button>
                  )}
                </div>
              ))}

              <div style={{marginTop:18,paddingTop:14,borderTop:'1px solid var(--border-dim)',
                display:'flex',flexDirection:'column',gap:0}}>
                {[
                  // MAC sensor tidak ditampilkan di sini: identitas perangkat diatur
                  // saat kompartemen dibuat, bukan informasi yang dibaca saat memantau.
                  ['Baterai', `${sel.battery}%`],
                  ['Sinyal', `${sel.rssi} dBm`],
                  ['Data terakhir', sel.last_seen ? `${sel.last_seen} menit lalu` : 'baru saja'],
                  ['Kelembapan', `${sel.humidity}%RH`],
                ].map(([l, v]) => (
                  <div key={l} style={{display:'flex',justifyContent:'space-between',gap:16,
                    padding:'8px 0',borderBottom:'1px solid var(--border-dim)'}}>
                    <span style={{fontSize:12,color:'var(--text-300)'}}>{l}</span>
                    <span style={{fontSize:12,color:'var(--text-100)',fontFamily:'var(--font-mono)'}}>{v}</span>
                  </div>
                ))}

                {/* ── Pre-cooling (FR-FL-027) ────────────────────────────
                    Sebuah SESI, bukan nilai: punya waktu mulai, waktu mencapai
                    target, stabilisasi, dan penyelesaian. Tombolnya hanya
                    menetapkan waktu mulai — sisanya dihitung dari suhu. */}
                {(() => {
                  const raw = activePrecoolOf(tenantId, sel.code)
                  const sesi = raw ? advancePrecool(tenantId, raw, sel) : lastPrecoolOf(tenantId, sel.code)
                  const berjalan = sesi && !PRECOOL_ENDED.includes(sesi.status)
                  const pr = sesi ? precoolProgress(sesi, sel) : null
                  const meta = sesi ? PRECOOL_SESSION[sesi.status] : null
                  const trip = tripOf(sel)

                  const alasanMati = !sel.active ? 'kompartemen sedang nonaktif'
                    : !sel.sensor_mac ? 'sensor belum terpasang — sesi tidak akan bisa dinilai'
                    : null

                  const mulai = () => {
                    setPreErr(null)
                    try { startPrecool(tenantId, sel, { source:'manual', tripId: trip?.id || null }); setPreTick(n=>n+1) }
                    catch (e) { setPreErr(e.message) }
                  }

                  return (
                    <div style={{padding:'12px 0 2px'}}>
                      <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}>
                        <span style={{fontSize:12,color:'var(--text-300)',flex:1}}>Pre-cooling</span>
                        {meta && (meta.badge
                          ? <span className={`badge ${meta.badge}`}>{meta.label}</span>
                          : <span style={{fontSize:11,color:'var(--text-300)'}}>{meta.label}</span>)}
                      </div>

                      {sesi ? (
                        <>
                          <div style={{fontSize:11.5,color:'var(--text-100)',fontFamily:'var(--font-mono)',lineHeight:1.6}}>
                            {sesi.status === 'cooling' && (
                              <>Berjalan {pr.elapsed} mnt · {sel.temp}°C menuju {sesi.setpoint}°C
                                {pr.eta != null && <> · perkiraan capai target {pr.eta} mnt lagi</>}</>
                            )}
                            {sesi.status === 'reached' && (
                              <>Target tercapai {String(sesi.reached_at).slice(11,16)} · stabil {pr.stable} dari {pr.required} mnt
                                {pr.sisa > 0 && <> · sisa {pr.sisa} mnt</>}</>
                            )}
                            {sesi.status === 'done' && (
                              <>Selesai {String(sesi.done_at).slice(11,16)} · total {pr.elapsed} mnt · stabil {pr.required} mnt</>
                            )}
                            {(sesi.status === 'failed' || sesi.status === 'stopped') && (
                              <>{sesi.end_reason} · berjalan {pr.elapsed} mnt</>
                            )}
                          </div>
                          <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:4,lineHeight:1.55}}>
                            Mulai {String(sesi.started_at).slice(0,16).replace('T',' ')} · {sesi.start_source}
                            {sesi.start_temp != null && <> · suhu saat mulai {sesi.start_temp}°C</>}
                            <br/>Ambang stabilisasi {sesi.required_min} mnt · rentang {sesi.min}…{sesi.max}°C
                            {trip && <><br/>Trip {trip.route_from} → {trip.route_to} · berangkat {String(trip.depart).replace('T',' ')}</>}
                          </div>
                        </>
                      ) : (
                        <div style={{fontSize:11.5,color:'var(--text-300)',lineHeight:1.6}}>
                          Belum ada sesi pre-cooling. Suhu kini {sel.temp == null ? 'N/A' : `${sel.temp}°C`},
                          target {sel.setpoint}°C, ambang stabilisasi {sel.precool_min ?? 0} mnt.
                        </div>
                      )}

                      {preErr && <div style={{fontSize:11,color:'var(--down)',marginTop:6}}>{preErr}</div>}

                      <div style={{marginTop:9}}>
                        {berjalan ? (
                          <button className="btn btn-sm-outline"
                            onClick={() => { setStopping(sesi); setStopNote(''); setPreErr(null) }}>
                            Hentikan
                          </button>
                        ) : (
                          <button className="btn btn-sm-primary" disabled={!!alasanMati}
                            title={alasanMati || undefined} onClick={mulai}>
                            {sesi ? 'Mulai Ulang' : 'Mulai Pre-cooling'}
                          </button>
                        )}
                        {alasanMati && (
                          <span style={{fontSize:10.5,color:'var(--text-300)',marginLeft:8}}>{alasanMati}</span>
                        )}
                      </div>
                    </div>
                  )
                })()}
              </div>
            </div>
          </div>
        </>)
      })()}

      {/* Menghentikan sesi sebelum selesai — alasan wajib, sama seperti
          penimpaan lain di modul ini. Tanpa alasan, sesi yang dihentikan dan
          sesi yang gagal terlihat sama padahal artinya jauh berbeda. */}
      {stopping && (
        <div className="modal-back" onClick={() => setStopping(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Hentikan pre-cooling"
            onClick={e => e.stopPropagation()} style={{maxWidth:440}}>
            <div className="modal-hdr">
              <h2 className="modal-title">Hentikan pre-cooling</h2>
              <div style={{fontSize:12,color:'var(--text-300)',marginTop:3}}>
                {stopping.compartment} · berjalan {precoolProgress(stopping, sel)?.elapsed ?? 0} mnt
              </div>
            </div>
            <div className="modal-body">
              <div style={{fontSize:11,color:'var(--text-300)',marginBottom:6}}>Alasan *</div>
              <textarea className="textarea" rows={3} value={stopNote} onChange={e => setStopNote(e.target.value)}
                placeholder="mis. muatan dibatalkan, unit pendingin bermasalah"
                style={{width:'100%',background:'var(--bg-overlay)',border:'1px solid var(--border-base)',
                  borderRadius:'var(--radius)',padding:'8px 10px',fontSize:12.5,color:'var(--text-100)',
                  outline:'none',boxSizing:'border-box',resize:'vertical'}}/>
              {preErr && <div style={{fontSize:11,color:'var(--down)',marginTop:6}}>{preErr}</div>}
            </div>
            <div className="modal-ftr" style={{display:'flex',justifyContent:'flex-end',gap:8}}>
              <button className="btn btn-sm-outline" onClick={() => setStopping(null)}>Batal</button>
              <button className="btn btn-sm-destructive" disabled={!stopNote.trim()}
                onClick={() => {
                  try { stopPrecool(tenantId, stopping.id, stopNote); setStopping(null); setPreTick(n=>n+1) }
                  catch (e) { setPreErr(e.message) }
                }}>Hentikan</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Tindak excursion ─────────────────────────────────────────────
          Excursion tidak bisa ditutup tanpa catatan: catatan inilah yang jadi
          bukti kepatuhan saat pelanggan atau auditor menanyakan kejadiannya. */}
      {closing && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.6)',zIndex:90,display:'flex',
          alignItems:'center',justifyContent:'center',padding:20}}
          onClick={e => { if (e.target === e.currentTarget) setClosing(null) }}>
          <div role="dialog" aria-modal="true" aria-label="Tindak excursion"
            style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:10,
              width:520,maxWidth:'94vw',boxShadow:'0 24px 64px rgba(0,0,0,.5)'}}>
            <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border-dim)'}}>
              <h2 style={{fontSize:15,fontWeight:700,color:'var(--text-100)'}}>Tindak Excursion</h2>
              <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:3}}>
                {plateOf(closing.vehicle)} · {closing.compartment} · sejak <span className="mono">{closing.start}</span>
              </div>
            </div>
            <div style={{padding:'18px 20px'}}>
              <div style={{padding:'10px 12px',background:'var(--down-dim)',borderRadius:'var(--radius)',
                fontSize:11.5,color:'var(--text-200)',marginBottom:14,lineHeight:1.55}}>
                Suhu mencapai <b>{closing.peak}°C</b> (batas {closing.limit}°C) selama{' '}
                <b>{closing.duration_min} menit</b>. Penyebab tercatat: {closing.cause}.
              </div>
              <label style={{display:'flex',flexDirection:'column',gap:6}}>
                <span style={{fontSize:12,color:'var(--text-300)'}}>
                  Tindakan yang diambil <span style={{color:'var(--down)'}}>*</span>
                </span>
                <textarea className="textarea" rows={4} value={note} onChange={e => setNote(e.target.value)}
                  placeholder="cth. Kargo diperiksa, mutu masih layak. Pintu ditutup dan reefer di-restart."
                  style={{width:'100%',background:'var(--bg-overlay)',border:'1px solid var(--border-base)',
                    borderRadius:'var(--radius)',padding:'9px 11px',fontSize:12.5,color:'var(--text-100)',
                    outline:'none',boxSizing:'border-box',resize:'vertical',fontFamily:'inherit'}}/>
              </label>
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:6,lineHeight:1.55}}>
                Catatan ini menjadi bukti kepatuhan yang dilampirkan ke pelanggan bila kejadian
                ini ditanyakan. Excursion tidak dapat ditutup tanpa catatan.
              </div>
            </div>
            <div style={{padding:'14px 20px',borderTop:'1px solid var(--border-dim)',
              display:'flex',justifyContent:'flex-end',gap:8}}>
              <button className="btn btn-sm-outline" onClick={() => setClosing(null)}>Batal</button>
              <button className="btn btn-sm-primary" disabled={!note.trim()} onClick={submitClose}>
                <CheckCircle size={13}/> Simpan &amp; Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
