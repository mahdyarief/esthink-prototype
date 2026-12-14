import { useState, useEffect } from 'react'
import { Activity, TrendingDown, AlertTriangle, Award, Fuel, SlidersHorizontal, X, RotateCcw } from 'lucide-react'
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts'
import { Drivers, getFinanceSettings } from '../lib/api'
import { idr } from '../lib/finance'
import { onActivateKey } from '../lib/a11y'
import FleetSafetySettings from './FleetSafetySettings'
import {
  DEFAULT_SCORING, loadScoring, saveScoring, resetScoring,
  rate, scoreOf, statusOf, fmtRate, BOBOT, BOBOT_VERSI, UNIT_PAPARAN_KM,
} from '../lib/driverScoring'

// Map a DB row to the shape this screen renders.
const fromDB = d => ({ ...d, _uuid: d.id, id: d.code, fuel: d.fuel_consumption })

const radarData = (d) => [
  { metric:'Kecepatan', val: Math.max(0, 100 - d.speeding * 3) },
  { metric:'Pengereman', val: Math.max(0, 100 - d.braking * 2) },
  { metric:'Idle', val: Math.max(0, 100 - d.idle * 0.8) },
  { metric:'Konsumsi BBM', val: Math.max(0, 120 - parseFloat(d.fuel) * 6) },
  { metric:'Jarak', val: Math.min(100, d.distance / 25) },
]

// fuel tersimpan sebagai rate "9.2L/100km". Liter total = rate × jarak / 100;
// total konsumsi = km per liter = jarak / liter.
const litersUsed = d => parseFloat(d.fuel) * d.distance / 100
const kmPerLiter = d => { const l = litersUsed(d); return l > 0 ? d.distance / l : 0 }

const weeklyScore = [
  { day:'Sen', val:76 }, { day:'Sel', val:74 }, { day:'Rab', val:80 },
  { day:'Kam', val:78 }, { day:'Jum', val:72 }, { day:'Sab', val:68 }, { day:'Min', val:71 },
]

const statusColor = { good:'var(--up)', warn:'var(--warn)', poor:'var(--down)', na:'var(--text-300)' }
const statusLabel = { good:'Baik', warn:'Perlu Perhatian', poor:'Kritis', na:'N/A' }
const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)',
  borderRadius:'var(--radius)', padding:'7px 9px', fontSize:12.5, color:'var(--text-100)', boxSizing:'border-box' }

export default function DriverBehaviour({ tenantId, onNavigate }) {
  const [sel, setSel] = useState(null)
  const [filter, setFilter] = useState('all')
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState(null)
  const [settings, setSettings] = useState(null)
  const [cfg, setCfg] = useState(DEFAULT_SCORING)
  const [tab, setTab] = useState('analisis')

  const load = () => { if(!tenantId) return; Drivers.list(tenantId).then(d=>setRows(d.map(fromDB))).catch(e=>setErr(e.message)) }
  useEffect(()=>{ setRows(null); setErr(null); load(); setCfg(loadScoring(tenantId)); if(tenantId) getFinanceSettings(tenantId).then(setSettings).catch(()=>{}) }, [tenantId])

  // Skor DIHITUNG dari event dibagi unit paparan (FIN-L1-FL-07), bukan dibaca
  // dari kolom score. Ambang & bobot berasal dari Pengaturan Fleet & Driver Safety.
  const drivers = (rows ?? []).map(d => {
    const score = scoreOf(d, cfg)
    return {
      ...d,
      _score: score,
      _status: statusOf(score, cfg),
      _rSpeed: rate(d.speeding ?? 0, d),
      _rBrake: rate(d.braking ?? 0, d),
      _rIdle:  rate(d.idle ?? 0, d),
    }
  })
  const filtered = filter === 'all' ? drivers : drivers.filter(d => d._status === filter)
  const scored = drivers.filter(d => d._score !== null)
  const avgScore = scored.length ? Math.round(scored.reduce((s, d) => s + d._score, 0) / scored.length) : null
  const poor = drivers.filter(d => d._status === 'poor').length
  const naCount = drivers.filter(d => d._status === 'na').length

  // Konsumsi BBM armada — fallback 12500/liter jika finance settings tidak tersedia.
  const fuelPrice  = settings?.fuel_price_idr ?? 12500
  const totalLiters = drivers.reduce((s, d) => s + litersUsed(d), 0)
  const totalFuelCost = totalLiters * fuelPrice

  const TABS = [['analisis', 'Analisis'], ['konfigurasi', 'Konfigurasi']]

  return (
    <div>
      <div style={{display:'flex',gap:2,borderBottom:'1px solid var(--border-dim)',marginBottom:14,overflowX:'auto'}}
        role="tablist" aria-label="Bagian halaman">
        {TABS.map(([id, label]) => {
          const on = tab === id
          return (
            <button key={id} onClick={()=>setTab(id)} role="tab" aria-selected={on}
              style={{padding:'9px 15px',background:'transparent',border:'none',whiteSpace:'nowrap',
                borderBottom: on ? '2px solid var(--cyan)' : '2px solid transparent',
                color: on ? 'var(--cyan)' : 'var(--text-300)',cursor:'pointer',fontSize:12.5,
                fontWeight: on ? 600 : 500,marginBottom:-1}}>{label}</button>
          )
        })}
      </div>

      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Driver Behaviour</h1>
          <div className="page-sub">Analisis perilaku berkendara dan skor keselamatan pengemudi</div>
        </div>
        <div style={{display:'flex',alignItems:'center',gap:10}}>
        {tab === 'analisis' && poor > 0 && (
          <div style={{display:'flex',alignItems:'center',gap:8,background:'var(--down-dim)',border:'1px solid rgba(255,45,85,.2)',borderRadius:'var(--radius)',padding:'8px 14px'}}>
            <AlertTriangle size={14} style={{color:'var(--down)'}}/>
            <span style={{fontSize:12.5,color:'var(--down)',fontWeight:500}}>{poor} pengemudi perlu tindakan segera</span>
          </div>
        )}
        <button className="btn btn-sm-outline" onClick={()=>setTab('konfigurasi')}>
          <SlidersHorizontal size={13}/> Pengaturan Skor
        </button>
        </div>
      </div>

      {tab === 'konfigurasi' && (
        <FleetSafetySettings tenantId={tenantId} embedded onSaved={(c)=>setCfg(c)}/>
      )}

      {tab === 'analisis' && (<>
      {/* Definisi umum — dijelaskan sekali di sini, bukan ditempel di tiap baris */}
      <div className="card p-[15px] gap-0 mb-4" style={{padding:'11px 14px'}}>
        <div style={{display:'flex',alignItems:'flex-start',gap:10}}>
          <Activity size={15} style={{color:'var(--cyan)',flexShrink:0,marginTop:1}}/>
          <div style={{fontSize:12,color:'var(--text-200)',lineHeight:1.7}}>
            Skor = 100 − (Total Skor Pelanggaran Berbobot ÷ jarak per {UNIT_PAPARAN_KM} km), mengikuti FIN-L1-FL-07.
            Bobot standar ({BOBOT_VERSI}): ngebut {BOBOT.speeding} · pengereman keras {BOBOT.braking} · idle {BOBOT.idle10}/10 menit.
            Band: Baik ≥ {cfg.bandGood} · Perlu Perhatian ≥ {cfg.bandWarn}.
            {naCount > 0 && ` ${naCount} pengemudi berstatus N/A karena jarak tempuhnya di bawah ${cfg.minKm.toLocaleString('id-ID')} km.`}
          </div>
        </div>

        <details style={{marginTop:10}}>
          <summary style={{fontSize:12,color:'var(--cyan)',cursor:'pointer',userSelect:'none'}}>
            Cara membaca angka pada tabel
          </summary>
          <div style={{marginTop:10,display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))',gap:14}}>
            <Def judul="Apa yang dihitung sebagai satu kejadian">
              <b>Ngebut</b> — kecepatan melebihi batas yang berlaku ditambah toleransi {cfg.speedTolKmh} km/jam dan bertahan minimal {cfg.speedMinSec} detik.
              Satu pelanggaran menerus dihitung satu kali, bukan per titik GPS.<br/>
              <b>Pengereman keras</b> — perlambatan ≥ {cfg.brakeG} g, setara turun ±12 km/jam dalam satu detik.<br/>
              <b>Idle</b> — mesin menyala dengan kecepatan di bawah {cfg.idleMaxKmh} km/jam selama ≥ {cfg.idleMinMin} menit berturut-turut. Satuannya menit, bukan kejadian.
            </Def>
            <Def judul="Kenapa jumlah kejadian tidak langsung dibandingkan">
              Jumlah mentah bergantung pada jarak tempuh. Ngebut 3× dalam 1.000 km berarti 0,3 per 100 km,
              sedangkan 3× dalam 300 km berarti 1,0 per 100 km — tiga kali lebih sering walau angkanya sama.
              Karena itu perbandingan antar pengemudi dilakukan lewat kolom Skor, bukan dengan membandingkan
              angka pada kolom kejadian. Arahkan kursor ke sebuah angka untuk melihat lajunya.
            </Def>
            <Def judul="Bagaimana skor terbentuk">
              Tiap kejadian dikalikan bobotnya, dijumlahkan, lalu dibagi jarak tempuh per {UNIT_PAPARAN_KM} km.
              Contoh: 4 ngebut, 6 pengereman keras, dan 18 menit idle pada 1.240 km menghasilkan
              (4×{BOBOT.speeding}) + (6×{BOBOT.braking}) + (1,8×{BOBOT.idle10}) = 65,8 poin ÷ 12,4 = 5,3 →
              skor 94,7. Skor dibatasi 0–100.
            </Def>
            <Def judul="Status dan N/A">
              Baik ≥ {cfg.bandGood} · Perlu Perhatian ≥ {cfg.bandWarn} · di bawahnya Kritis.
              Pengemudi dengan jarak tempuh di bawah {cfg.minKm.toLocaleString('id-ID')} km tidak dinilai dan tampil
              N/A — sampelnya terlalu kecil, satu kejadian saja sudah menjungkirkan angkanya. N/A tidak sama
              dengan skor 0 dan tidak ikut menghitung rata-rata armada.
            </Def>
          </div>
        </details>
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { label:'Rata-rata Skor',    val:avgScore === null ? 'N/A' : `${avgScore}/100`, c:'c-up',   color:'var(--up)',   filterVal:'all'  },
          { label:'Pengemudi Baik',    val:drivers.filter(d=>d._status==='good').length, c:'c-up',   color:'var(--up)',   filterVal:'good' },
          { label:'Perlu Perhatian',   val:drivers.filter(d=>d._status==='warn').length, c:'c-warn', color:'var(--warn)', filterVal:'warn' },
          { label:'Kinerja Kritis',    val:poor, c:'c-down', color:'var(--down)', filterVal:'poor' },
        ].map(k=>(
          <div key={k.label} className={`kpi ${k.c}`}
            onClick={()=>setFilter(filter===k.filterVal ? 'all' : k.filterVal)} role="button" tabIndex={0}
            onKeyDown={onActivateKey(()=>setFilter(filter===k.filterVal ? 'all' : k.filterVal))}
            aria-label={`Filter pengemudi: ${k.label}`}
            style={{cursor:'pointer', boxShadow: filter===k.filterVal ? `inset 0 0 0 2px ${k.color}` : 'none'}}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <Activity size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {/* Total Konsumsi BBM */}
      <div className="card p-[15px] gap-0 mb-4" style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
        <div>
          <div className="kpi-label">Total Konsumsi BBM</div>
          <div style={{fontFamily:'var(--font-display)',fontSize:26,fontWeight:800,color:'var(--warn)',lineHeight:1.1}}>
            {Math.round(totalLiters).toLocaleString('id-ID')} L
          </div>
          <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:4}}>
            Estimasi {idr(totalFuelCost)} · @ {idr(fuelPrice)}/liter{settings ? '' : ' (default)'}
          </div>
        </div>
        <Fuel size={44} style={{color:'var(--warn)',opacity:.3}}/>
      </div>

      {/* Bagian "Skor Armada — 7 Hari Terakhir" + "Profil — Pilih Pengemudi" disembunyikan sesuai permintaan */}

      {/* Info agregat BBM armada */}
      <div style={{display:'flex',gap:18,flexWrap:'wrap',marginBottom:12,fontSize:12,color:'var(--text-300)'}}>
        <span>Total BBM armada: <strong style={{color:'var(--warn)'}}>{Math.round(totalLiters).toLocaleString('id-ID')} L</strong></span>
        <span>·</span>
        <span>Estimasi biaya total: <strong style={{color:'var(--down)'}}>{idr(totalFuelCost)}</strong></span>
      </div>

      {/* Filter */}
      <div style={{display:'flex',gap:8,marginBottom:12,alignItems:'center',flexWrap:'wrap'}}>
        {[['all','Semua'],['good','Baik'],['warn','Perlu Perhatian'],['poor','Kritis']].map(([v,l])=>(
          <button key={v} onClick={()=>setFilter(v)} className={`btn ${filter===v?'btn-sm-primary':'btn-sm-outline'}`}>{l}</button>
        ))}
      </div>

      {/* Driver table */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Pengemudi</th><th>Plat</th><th>Rute</th>
              <th>Skor</th><th>Ngebut</th><th>Hard Brake</th><th>Idle (mnt)</th>
              <th>Konsumsi BBM (L)</th><th>Jarak (km)</th><th>Total Konsumsi (km/L)</th><th>Status</th>
            </tr></thead>
            <tbody>
              {rows === null && (
                <tr><td colSpan={11} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                  {err ? `Gagal memuat: ${err}` : 'Memuat data…'}
                </td></tr>
              )}
              {rows !== null && filtered.length === 0 && (
                <tr><td colSpan={11} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                  Tidak ada driver
                </td></tr>
              )}
              {filtered.map(d=>(
                <tr key={d._uuid} onClick={()=>setSel(sel?._uuid===d._uuid?null:d)} tabIndex={0} onKeyDown={onActivateKey(()=>setSel(sel?._uuid===d._uuid?null:d))} aria-label={`Pilih pengemudi ${d.name}`} className={sel?._uuid===d._uuid?'selected':''} style={{cursor:'pointer'}}>
                  <td>
                    <div style={{fontWeight:500,color:'var(--text-100)'}}>{d.name}</div>
                    <div style={{fontSize:11,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>{d.id}</div>
                  </td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:11.5,color:'var(--cyan)'}}>{d.plate}</td>
                  <td style={{fontSize:12,color:'var(--text-200)'}}>{d.route}</td>
                  <td>
                    {d._score === null ? (
                      <span style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--text-300)'}} title={`Jarak di bawah ${cfg.minKm} km — sampel terlalu kecil untuk dinilai`}>N/A</span>
                    ) : (
                      <div style={{display:'flex',alignItems:'center',gap:6}}>
                        <div style={{width:36,height:4,background:'var(--bg-overlay)',borderRadius:2,overflow:'hidden'}}>
                          <div style={{width:`${d._score}%`,height:'100%',background:statusColor[d._status],borderRadius:2}}/>
                        </div>
                        <span style={{fontFamily:'var(--font-mono)',fontSize:12,fontWeight:700,color:statusColor[d._status]}}>{d._score}</span>
                      </div>
                    )}
                  </td>
                  <td><Rate n={`${d.speeding}×`} r={d._rSpeed} unit={UNIT_PAPARAN_KM}/></td>
                  <td><Rate n={`${d.braking}×`} r={d._rBrake} unit={UNIT_PAPARAN_KM}/></td>
                  <td><Rate n={d.idle} r={d._rIdle} unit={UNIT_PAPARAN_KM}/></td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:12}}>{Math.round(litersUsed(d)).toLocaleString('id-ID')} L</td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:12}}>{d.distance.toLocaleString('id-ID')}</td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--cyan)'}}>{kmPerLiter(d).toFixed(1)} km/L</td>
                  <td><span style={{fontSize:11.5,fontWeight:600,color:statusColor[d._status]}}>{statusLabel[d._status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>
      </>)}
    </div>
  )
}

// Jumlah kejadian dengan satu warna netral. Penilaian baik/buruk sengaja hanya
// ada di kolom Skor dan Status — mewarnai jumlah mentah mengundang perbandingan
// antar pengemudi yang jarak tempuhnya berbeda. Lajunya tetap tersedia sebagai
// tooltip agar angkanya dapat ditelusuri.
function Rate({ n, r, unit }) {
  return (
    <span style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--text-200)'}}
      title={r === null ? 'jarak belum terukur' : `${fmtRate(r)} per ${unit} km`}>{n}</span>
  )
}

function Def({ judul, children }) {
  return (
    <div>
      <div style={{fontSize:11,color:'var(--text-300)',letterSpacing:'.03em',marginBottom:5}}>{judul}</div>
      <div style={{fontSize:12,color:'var(--text-200)',lineHeight:1.75}}>{children}</div>
    </div>
  )
}
