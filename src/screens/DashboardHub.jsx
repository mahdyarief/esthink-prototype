import { useState, useEffect, useMemo } from 'react'
import { Server, Truck, Factory, HeartPulse, Building2 } from 'lucide-react'
import { Vehicles, Drivers } from '../lib/api'
import { loadTrips } from '../lib/trips'
import { loadCompartments, loadExcursions, statusOf } from '../lib/coldchain'
import { hcFinance } from '../lib/hcOps'
import { readinessLabel } from '../lib/hcAssets'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts'
import Dashboard from './Dashboard'
import CFODashboard from './CFODashboard'
import FleetFinance from './FleetFinance'
import Manufacturing from './Manufacturing'
import Healthcare from './Healthcare'
import Building from './Building'
const OPS_EMBED = { Manufacturing, Healthcare, Building }

// ── Dashboard hub — dipakai untuk Operasional (view='ops') & CFO (view='cfo'),
// ── tab per modul. Data disesuaikan kebutuhan brief/PRD ( + domain).
// `menu` = id menu lisensi; tab hanya tampil bila tenant membeli modulnya.
const MODULES = [
  { key:'IT Infrastructure', icon:Server, menu:'it' }, { key:'Fleet & Vehicle', icon:Truck, menu:'fleet' },
  { key:'Manufacturing', icon:Factory, menu:'manufacturing' }, { key:'Healthcare', icon:HeartPulse, menu:'healthcare' }, { key:'Building', icon:Building2, menu:'building' },
]
const M = ['Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul']
const trend = (vals) => M.map((m, i) => ({ m, v: vals[i] }))
const U = 'var(--up)', W = 'var(--warn)', D = 'var(--down)', C = 'var(--cyan)', T2 = 'var(--text-200)'

// ── Operasional ( +/FL/MFG/HC/BLD) ────────────────────────────
const OPS = {
  // 'IT Infrastructure' sengaja TIDAK ada di sini — tab IT merender Dashboard
  // (SLA keseluruhan dihitung dari kontrak SLA, FIN-L1-IT-01). Tetapan lama
  // ("SLA Avg 99,3%") tidak pernah tampil, tetapi bertentangan dengan hasil hitung.
  // 'Fleet & Vehicle' sengaja TIDAK ada di sini — tab itu dihitung oleh
  // komponen FleetOps dari data sungguhan. Menyimpan tetapannya di sini hanya
  // akan menciptakan versi kedua yang suatu saat dipakai tanpa sengaja.
  // Manufacturing / Healthcare / Building juga TIDAK ada di sini: tab
  // operasionalnya menampilkan layar Overview modul (OPS_EMBED), yang membaca
  // registry. Tetapan lama di sini (mis. "12 / 14" mesin, "35 / 38" sistem)
  // tidak pernah tampil, tetapi bertentangan dengan registry.
}
// ── CFO / Finansial per modul (rich) — MFG-039/032 · HC-030/031 · BLD-021
const CFO_RICH = {
  'Fleet & Vehicle': {
    hero:{ title:'BIAYA FLEET (MTD) + COLD-CHAIN LOSS EXPOSURE', total:'Rp 102,0 jt', sub:'Biaya operasional armada + eksposur kerugian cold-chain bulan ini', r1:['BIAYA OPERASIONAL','Rp 88,0 jt'], r2:['COLD-CHAIN EXPOSURE','Rp 14,0 jt'] },
    kpis:[['Cost / km','Rp 2.150',W,'12 kendaraan'],['Cost / trip','Rp 185.000','var(--text-100)','48 trip'],['BBM (MTD)','Rp 57 jt',D,'↑ 8% vs bln lalu'],['Maintenance','Rp 21 jt',W,'3 servis']],
    top:['Top Biaya per Kendaraan (jt/bln)', [['B 9012 JMT',9.2],['L 7788 JMT',8.4],['BK 6677 JMT',7.1],['D 5566 JMT',6.8],['B 3344 JMT',6.2],['DD 3300 JMT',5.5]]],
    tl:['Biaya Fleet — 6 bulan (Rp jt)', trend([78,83,79,85,92,88]), W, 'bar'],
    table:{ label:'Rincian Biaya per Komponen (dengan sumber & data quality)',
      cols:['Komponen','Nilai (Rp)','Porsi','Sumber','Data Quality'],
      rows:[['BBM','57,0 jt','56%','Telematics / fuel import','Baik'],['Maintenance','21,0 jt','21%','Work order','Baik'],['Tol & Retribusi','8,0 jt','8%','Manual','Sedang'],['Cold-chain loss (paparan)','14,0 jt','14%','Excursion + profil produk','Estimasi'],['Lainnya','2,0 jt','1%','—','Sedang']] } },
  'Manufacturing': {
    hero:{ title:'MANUFACTURING COST (MTD) + SAVING', total:'Rp 96,0 jt', sub:'Biaya produksi bulan ini · saving dari optimasi', r1:['MANUFACTURING COST','Rp 96,0 jt'], r2:['SAVING (OPT.)','Rp 8,2 jt'] },
    kpis:[['Cost / Good Unit','Rp 1.240','var(--text-100)','12.480 unit'],['Downtime Loss','Rp 12,8 jt',D,'8,4 jam'],['Quality Loss Cost','Rp 4,6 jt',W,'214 reject'],['Energy Cost','Rp 58,4 jt',W,'40.276 kWh MTD']],
    top:['Top Biaya per Line (jt/bln)', [['Injection B',28.4],['Extrusion A',24.1],['Machining C',18.7],['Packaging D',12.2],['Welding E',8.9],['Assembly F',3.6]]],
    tl:['Cost / Good Unit — 6 bulan (Rp)', trend([1310,1280,1300,1240,1265,1240]), C, 'line'],
    table:{ label:'Rincian Loss & Biaya',
      cols:['Jenis','Nilai (Rp)','Penyebab utama','Sumber'],
      rows:[['Downtime loss','12,8 jt','MC-WELD-05 breakdown','OEE engine'],['Quality loss','4,6 jt','Reject dimensi Machining C','Quality counts'],['Energy waste','6,1 jt','Beban heater Injection B','Meter energi'],['Maintenance','21,3 jt','PM + spare parts','Work order']] } },
  'Healthcare': {
    hero:{ title:'OPEX ALAT (MTD) + CAPITAL PLAN (12 BLN)', total:'Rp 62,0 jt', sub:'Biaya operasional alat bulan ini · rencana capital 12 bulan', r1:['OPEX ALAT','Rp 62,0 jt'], r2:['CAPITAL PLAN','Rp 340,0 jt'] },
    kpis:[['Cost / Ready-Hour','Rp 18.500','var(--text-100)','—'],['Maintenance','Rp 18 jt',W,'—'],['Kalibrasi','Rp 8 jt',C,'11 due'],['Downtime Cost','Rp 6,2 jt',D,'—']],
    top:['Top Biaya per Alat (jt/bln)', [['Portable X-Ray',12.4],['USG Mobile',9.1],['Patient Monitor',7.8],['Ventilator',6.5],['Infusion Pump',4.2],['Defibrillator',3.0]]],
    tl:['Opex Alat — 6 bulan (Rp jt)', trend([58,60,59,62,61,62]), W, 'bar'],
    table:{ label:'Replacement Priority — multi-tahun',
      cols:['Alat','Umur','NBV (Rp)','Downtime','Utilisasi','Criticality','Rank'],
      rows:[['HC-XRAY-01 Portable X-Ray','8 th','45 jt','tinggi','61%','Tinggi','#1'],['HC-USG-03 USG Mobile','7 th','60 jt','sedang','38%','Sedang','#2'],['HC-INF-11 Infusion Pump','6 th','12 jt','rendah','54%','Sedang','#3']] } },
  'Building': {
    hero:{ title:'OPEX GEDUNG (MTD) + ENERGY WASTE', total:'Rp 210,0 jt', sub:'Biaya operasional gedung · estimasi energy waste bulan ini', r1:['OPEX GEDUNG','Rp 210,0 jt'], r2:['ENERGY WASTE','Rp 12,0 jt'] },
    kpis:[['Energy Cost','Rp 92 jt',D,'—'],['Cost / m²','Rp 45 rb','var(--text-100)','—'],['Vacant Space Cost','Rp 28 jt',W,'—'],['Compliance Cost','Rp 15 jt',C,'—']],
    top:['Top Biaya per Sistem (jt/bln)', [['HVAC / Chiller',68],['Lighting',22],['Elevator',18],['Water / Plumbing',9],['Fire / Safety',7],['CCTV / Access',5]]],
    tl:['Energy Cost — 6 bulan (Rp jt)', trend([84,88,90,92,89,95]), W, 'bar'],
    table:{ label:'Replacement Priority & Compliance',
      cols:['Item','Kategori','Nilai (Rp)','Status'],
      rows:[['AHU-DC-01 (Data Center)','Replacement','120 jt','Prioritas #1'],['Sertifikat Lift (Disnaker)','Compliance','15 jt','Expired: LIFT-03, ESC-01'],['Izin Lingkungan (IPAL)','Compliance','8 jt','Segera'],['Vacant Space Lt.6','Vacant Cost','28 jt','Utilisasi rendah']] } },
}
const sevColor = { crit:'var(--down)', warn:'var(--warn)', ok:'var(--up)' }

function View({ data, onNavigate }) {
  const [tl, tlData, tlColor, tlOpt] = data.tl
  const isBar = tlOpt === 'bar'
  const domain = Array.isArray(tlOpt) ? tlOpt : ['auto', 'auto']
  const [brLabel, brItems, brMax] = data.br
  return (
    <div>
      <div className="g4 mb-4">
        {data.kpis.map(([l, v, c, nav]) => {
          // Angka yang tidak bisa ditelusuri tidak berguna: kartu yang punya
          // layar sumber dibuat dapat ditekan.
          const klik = nav && onNavigate ? () => onNavigate(nav) : undefined
          return (
            <div key={l} className="kpi" onClick={klik} role={klik ? 'button' : undefined}
              tabIndex={klik ? 0 : undefined}
              onKeyDown={klik ? (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); klik() } }) : undefined}
              style={klik ? { cursor:'pointer' } : undefined}
              title={klik ? 'Buka layar sumbernya' : undefined}>
              <div className="kpi-label">{l}</div>
              <div className="kpi-value" style={{ color:c, fontSize:String(v).length > 8 ? 17 : undefined }}>{v}</div>
            </div>
          )
        })}
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'1.35fr 1fr', gap:16, marginBottom:16 }}>
        <div className="card p-[15px] gap-0">
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:10, marginBottom:12 }}>
            <div className="sect-lbl">{tl}</div>
            {data.tlRight || null}
          </div>
          <ResponsiveContainer width="100%" height={180}>
            {isBar ? (
              <BarChart data={tlData}>
                <XAxis dataKey="m" tick={{ fontSize:10, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false}/>
                <YAxis tick={{ fontSize:9, fill:'var(--text-300)' }} width={40} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11, fontFamily:'var(--font-mono)' }}/>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" vertical={false}/>
                <Bar dataKey="v" fill={tlColor} radius={[3,3,0,0]} isAnimationActive={false}/>
              </BarChart>
            ) : (
              <LineChart data={tlData} margin={{ top: 4, right: 18, left: 0, bottom: 0 }}>
                {/* Yang dijarangkan hanya LABEL sumbunya. Datanya tetap harian,
                    supaya nilai sumbu tegak tidak melonjak saat rentang diganti. */}
                <XAxis dataKey="m" interval={data.tlInterval ?? 'preserveStartEnd'} ticks={data.tlTicks}
                  tick={{ fontSize:10, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false}/>
                <YAxis domain={domain} tick={{ fontSize:9, fill:'var(--text-300)' }} width={40} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11, fontFamily:'var(--font-mono)' }}/>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                <Line dataKey="v" stroke={tlColor} strokeWidth={2} dot={false} isAnimationActive={false}/>
              </LineChart>
            )}
          </ResponsiveContainer>
          {data.tlNote && (
            <div style={{ fontSize:11, color:'var(--text-300)', marginTop:6, lineHeight:1.55 }}>{data.tlNote}</div>
          )}
        </div>
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">Perhatian</div>
          {data.hi.map(([t, sev, nav], i) => {
            const klik = nav && onNavigate ? () => onNavigate(nav) : undefined
            return (
              <div key={i} onClick={klik} role={klik ? 'button' : undefined} tabIndex={klik ? 0 : undefined}
                onKeyDown={klik ? (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); klik() } }) : undefined}
                style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 0',
                  borderBottom:i < data.hi.length - 1 ? '1px solid var(--border-dim)' : 'none',
                  cursor: klik ? 'pointer' : undefined }}>
                <span style={{ width:8, height:8, borderRadius:'50%', background:sevColor[sev], flexShrink:0 }}/>
                <span style={{ fontSize:12, color:'var(--text-200)' }}>{t}</span>
              </div>
            )
          })}
        </div>
      </div>
      <div className="card p-[15px] gap-0">
        <div className="sect-lbl mb-3">{brLabel}</div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'6px 24px' }}>
          {brItems.map(([name, val, color]) => (
            <div key={name} style={{ marginBottom:8 }}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                <span style={{ color:'var(--text-200)' }}>{name}</span>
                <span style={{ fontFamily:'var(--font-mono)', color:'var(--text-300)' }}>{val.toLocaleString('id-ID')}</span>
              </div>
              <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}>
                <div style={{ width:`${Math.min(100, val / brMax * 100)}%`, height:'100%', background:color, borderRadius:3 }}/>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// Rich CFO view per modul (hero + KPI + top-cost bar + tren + tabel).
// Tab finansial Healthcare dihitung dari catatan biaya & kalibrasi (FR-HC-030, 038),
// bukan tetapan. Periode 30 hari; Ready Hours sementara = alat siap × 24 jam × 30 hari.
const jt = (n) => 'Rp ' + (n / 1e6).toFixed(1).replace('.', ',') + ' jt'
function hcCfoData(tenantId) {
  const f = hcFinance(tenantId)
  return {
    hero:{ title:'BIAYA ALAT (30 HARI) + BIAYA SEWA', total:jt(f.total), sub:'Dari catatan biaya, kalibrasi, dan PM · sumber: Kalibrasi, PM & Biaya', r1:['MAINTENANCE & PERBAIKAN', jt(f.maintenance)], r2:['SEWA', jt(f.rental)] },
    kpis:[
      ['Cost / Ready-Hour', f.hoursReady ? 'Rp ' + Math.round(f.total / f.hoursReady).toLocaleString('id-ID') : 'Tidak Memadai', 'var(--text-100)', `${f.hoursReady.toLocaleString('id-ID')} jam siap`],
      ['Cost / Use', f.uses ? 'Rp ' + Math.round(f.total / f.uses).toLocaleString('id-ID') : 'Tidak Memadai', 'var(--text-100)', `${f.uses} peminjaman`],
      ['Kalibrasi', jt(f.calibration), C, '30 hari'],
      ['Downtime Impact', jt(f.downtime), D, 'sewa darurat, transfer, perbaikan'],
    ],
    top:['Top Biaya per Alat (Rp jt, 30 hari)', f.top.length ? f.top.map(([c, v]) => [c, +(v / 1e6).toFixed(1)]) : [['Belum ada data', 0]]],
    tl:['Biaya Alat', [{ m:'30 hari', v:+(f.total / 1e6).toFixed(1) }], W, 'bar'],
    table:{ label:'Replacement Priority (bobot sementara, menunggu keputusan Estrada)',
      cols:['Alat','Umur','Biaya 30 Hari','Readiness','Skor'],
      rows:f.ranked.map(r => [`${r.code} ${r.name}`, r.age == null ? 'Not Available' : `${r.age} th`, jt(r.cost), readinessLabel(r.readiness), String(r.score)]) },
  }
}

function CfoView({ data }) {
  const { hero, kpis, top, tl, table } = data
  const [topLabel, topItems] = top
  const [tlLabel, tlData, tlColor, tlOpt] = tl
  const isBar = tlOpt === 'bar'
  const barData = topItems.map(([name, v]) => ({ name, v }))
  const maxTop = Math.max(...topItems.map(i => i[1]))
  return (
    <div>
      {/* Hero */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16, borderLeft:'3px solid var(--warn)', background:'var(--warn-dim)', display:'flex', alignItems:'center', flexWrap:'wrap', gap:16 }}>
        <div style={{ flex:1, minWidth:300 }}>
          <div style={{ fontSize:10, color:'var(--text-300)', letterSpacing:'.1em', marginBottom:6 }}>{hero.title}</div>
          <div style={{ fontFamily:'var(--font-display)', fontSize:36, fontWeight:800, color:'var(--text-100)', lineHeight:1 }}>{hero.total}</div>
          <div style={{ fontSize:11, color:'var(--text-300)', marginTop:8 }}>{hero.sub}</div>
        </div>
        <div style={{ display:'flex', gap:28 }}>
          {[hero.r1, hero.r2].map(([l, v], i) => (
            <div key={i} style={{ textAlign:'right' }}>
              <div style={{ fontSize:9.5, color:'var(--text-300)', letterSpacing:'.08em' }}>{l}</div>
              <div style={{ fontFamily:'var(--font-display)', fontSize:22, fontWeight:700, color: i === 0 ? 'var(--down)' : 'var(--warn)' }}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {kpis.map(([l, v, c, sub]) => (
          <div key={l} className="kpi">
            <div className="kpi-label">{l}</div>
            <div className="kpi-value" style={{ color:c, fontSize:String(v).length > 9 ? 16 : undefined }}>{v}</div>
            {sub && <div style={{ fontSize:10, color:'var(--text-300)', marginTop:2 }}>{sub}</div>}
          </div>
        ))}
      </div>

      {/* Top cost bar + trend */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">{topLabel}</div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart layout="vertical" data={barData} margin={{ left:8, right:14 }}>
              <XAxis type="number" tick={{ fontSize:9, fill:'var(--text-300)' }} axisLine={false} tickLine={false}/>
              <YAxis type="category" dataKey="name" width={98} tick={{ fontSize:9.5, fill:'var(--text-200)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false}/>
              <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11, fontFamily:'var(--font-mono)' }}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" horizontal={false}/>
              <Bar dataKey="v" radius={[0,3,3,0]} isAnimationActive={false}>
                {barData.map((e, i) => { const r = e.v / maxTop; return <Cell key={i} fill={r > 0.8 ? 'var(--down)' : r > 0.5 ? 'var(--warn)' : 'var(--cyan)'}/> })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">{tlLabel}</div>
          <ResponsiveContainer width="100%" height={200}>
            {isBar ? (
              <BarChart data={tlData}>
                <XAxis dataKey="m" tick={{ fontSize:10, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false}/>
                <YAxis tick={{ fontSize:9, fill:'var(--text-300)' }} width={40} axisLine={false} tickLine={false}/>
                <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11, fontFamily:'var(--font-mono)' }}/>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" vertical={false}/>
                <Bar dataKey="v" fill={tlColor} radius={[3,3,0,0]} isAnimationActive={false}/>
              </BarChart>
            ) : (
              <LineChart data={tlData}>
                <XAxis dataKey="m" tick={{ fontSize:10, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false}/>
                <YAxis tick={{ fontSize:9, fill:'var(--text-300)' }} width={40} axisLine={false} tickLine={false} domain={['auto','auto']}/>
                <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11, fontFamily:'var(--font-mono)' }}/>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                <Line dataKey="v" stroke={tlColor} strokeWidth={2} dot={false} isAnimationActive={false}/>
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Table */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">{table.label}</span></div>
        <div className="table-container"><table className="table dtable">
          <thead><tr>{table.cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {table.rows.map((row, i) => (
              <tr key={i}>{row.map((cell, j) => (
                <td key={j} style={{ fontSize:11.5, color: j === 0 ? 'var(--text-100)' : 'var(--text-200)', fontFamily: j === 1 ? 'var(--font-mono)' : undefined, fontWeight: j === 0 ? 500 : undefined }}>{cell}</td>
              ))}</tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  )
}


// ════════════════════════════════════════════════════════════════════════════
// Dashboard Operasional — tab Fleet & Vehicle
//
// Sebelumnya seluruh angka tab ini TETAPAN di OPS['Fleet & Vehicle'], dan sudah
// berbeda dari layar sumbernya: kartu menyebut 5 kendaraan bergerak sementara
// data armada berisi 4, dan 6/8 reefer aktif sementara Cold-Chain berisi 4/5.
//
// Dashboard yang angkanya berbeda dari layar sumbernya lebih merugikan daripada
// tidak ada dashboard sama sekali — satu selisih yang ketahuan membuat seluruh
// laporan ikut diragukan. Jadi semuanya dihitung di sini, dari sumber yang sama
// dengan layar yang menampilkannya.
// ════════════════════════════════════════════════════════════════════════════
// Pemilih rentang grafik trip. Tiga pilihan tetap, bukan pemilih tanggal bebas:
// pemilih bebas memunculkan pertanyaan yang tidak ada jawabannya di dashboard —
// boleh mundur sejauh apa, boleh maju tidak. Lebih dari 90 hari pertanyaannya
// sudah bukan "apa yang sedang terjadi", melainkan tren tahunan, dan itu laporan.
const RANGES = [7, 30, 90]
const RANGE_KEY = 'atlasone_fleetops_range'
// Label sumbu dijarangkan mengikuti rentang; datanya TETAP harian.
const LABEL_INTERVAL = { 7: 0, 30: 6, 90: 13 }
const pad2 = (n) => String(n).padStart(2, '0')
const tglKunci = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

const ADMIN_AKTIF = (v) => (v.admin_status || 'Aktif') === 'Aktif'
const TRIP_AKTIF = new Set(['scheduled', 'in_transit'])
const BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']

function FleetOps({ tenantId, onNavigate }) {
  const [veh, setVeh] = useState(null)
  const [drivers, setDrivers] = useState([])
  const [tick, setTick] = useState(0)
  const [range, setRange] = useState(() => {
    const n = Number(localStorage.getItem(RANGE_KEY))
    return RANGES.includes(n) ? n : 30
  })
  const pilihRange = (n) => { setRange(n); try { localStorage.setItem(RANGE_KEY, String(n)) } catch {} }

  useEffect(() => {
    if (!tenantId) return
    Vehicles.list(tenantId).then(d => setVeh(d || [])).catch(() => setVeh([]))
    Drivers.list(tenantId).then(d => setDrivers(d || [])).catch(() => {})
    setTick(n => n + 1)
  }, [tenantId])

  const data = useMemo(() => {
    const rows = veh || []
    const trips = loadTrips(tenantId)
    const cmps = loadCompartments(tenantId)
    const excs = loadExcursions(tenantId)
    const now = new Date()

    // ── Armada. Kendaraan yang belum punya tracker TIDAK dihitung Offline:
    // offline berarti terpasang tetapi berhenti mengirim.
    const terpasang = rows.filter(v => v.imei)
    const belum = rows.length - terpasang.length
    const n = (st) => terpasang.filter(v => v.status === st && ADMIN_AKTIF(v)).length
    const bergerak = n('moving'), idle = n('idle'), offline = n('offline')
    const maintenance = rows.filter(v => (v.admin_status || '') === 'Maintenance').length

    // ── Cold-chain
    const berpendingin = new Set(cmps.map(c => c.vehicle))
    const aktif = new Set(cmps.filter(c => c.active).map(c => c.vehicle))
    const excOpen = excs.filter(e => e.status === 'open')

    // ── Tren trip per HARI, dihitung dari tanggal berangkat.
    // Rentang selalu berakhir hari ini dan TERMASUK hari ini, jadi trip yang
    // dijadwalkan ke depan tidak muncul meski tanggalnya sudah ada di data.
    // Batasnya tanggal kalender, bukan mundur 24 jam dari jam sekarang —
    // kalau pakai jam, hari pertama dan terakhir jadi potongan dan grafiknya
    // bergeser setiap kali di-refresh.
    const berangkat = trips.filter(t => t.status !== 'cancelled' && t.depart)
    const perHari = {}
    berangkat.forEach(t => {
      const k = String(t.depart).slice(0, 10)
      perHari[k] = (perHari[k] || 0) + 1
    })
    const tl = []
    for (let i = range - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
      const k = tglKunci(d)
      tl.push({ m: `${d.getDate()} ${BULAN[d.getMonth()]}`, v: perHari[k] || 0 })
    }
    const totalTrip = tl.reduce((a, b) => a + b.v, 0)

    // ── Perhatian. Urutannya disengaja: excursion lebih dulu karena menyangkut
    // bukti ke pelanggan, lalu kehilangan pantauan, lalu yang terjadwal.
    const hi = []
    const plat = (code) => rows.find(v => v.code === code)?.plate || code
    excOpen.slice(0, 2).forEach(e => {
      const c = cmps.find(x => x.code === e.compartment)
      hi.push([`Excursion belum ditindak — ${plat(e.vehicle)} · ${c?.name || e.compartment}`, 'crit', 'fleet-coldchain'])
    })
    terpasang.filter(v => v.status === 'offline' && ADMIN_AKTIF(v)).slice(0, 2).forEach(v => {
      hi.push([`${v.plate} offline — tracker tidak mengirim`, 'crit', 'fleet'])
    })
    const platAktif = new Set(trips.filter(t => TRIP_AKTIF.has(t.status)).map(t => t.plate))
    const anomali = terpasang.filter(v => v.status === 'moving' && !platAktif.has(v.plate))
    if (anomali.length) hi.push([`${anomali.length} kendaraan bergerak di luar jadwal`, 'warn', 'fleet'])
    const svc = rows.filter(v => v.next_service && new Date(v.next_service) <= new Date(now.getTime() + 14 * 864e5))
    if (svc.length) hi.push([`Servis berkala ${svc.length} unit jatuh tempo`, 'warn', 'fleet-registry'])
    const sim = drivers.filter(d => d.master_status !== 'Nonaktif' && d.sim_expiry &&
      new Date(d.sim_expiry) <= new Date(now.getTime() + 30 * 864e5))
    if (sim.length) hi.push([`SIM ${sim.length} pengemudi habis dalam 30 hari`, 'warn', 'driver-master'])
    const cmpTanpaSensor = cmps.filter(c => c.active && !c.sensor_mac).length
    if (cmpTanpaSensor) hi.push([`${cmpTanpaSensor} kompartemen aktif belum terpasang sensor`, 'warn', 'fleet-coldchain'])
    if (belum) hi.push([`${belum} kendaraan belum terpasang tracker`, 'warn', 'fleet-registry'])
    if (!hi.length) hi.push(['Tidak ada yang perlu ditindaklanjuti hari ini', 'ok'])

    const brItems = [
      ['Bergerak', bergerak, U], ['Idle', idle, W],
      ['Offline', offline, D], ['Maintenance', maintenance, C],
    ]
    return {
      kpis: [
        ['Kendaraan Bergerak', String(bergerak), 'var(--up)', 'fleet'],
        ['Idle / Offline', `${idle} / ${offline}`, 'var(--warn)', 'fleet'],
        ['Reefer Aktif', `${aktif.size} / ${berpendingin.size}`, 'var(--up)', 'fleet-coldchain'],
        ['Cold-chain Excursion', String(excOpen.length), 'var(--down)', 'fleet-coldchain'],
      ],
      tl: [`Trip per Hari — ${range} hari terakhir`, tl, C, [0, 'auto']],
      tlInterval: 0,
      // Label dipilih eksplisit supaya titik TERAKHIR selalu berlabel. Dengan
      // interval angka, ujung kanan sering tidak kebagian label, lalu dibaca
      // seolah datanya berhenti di situ.
      tlTicks: (() => {
        const step = LABEL_INTERVAL[range] + 1
        const akhir = tl.length - 1
        const idx = []
        for (let i = 0; i <= akhir; i += step) idx.push(i)
        // Label sebelum ujung dibuang bila terlalu rapat, supaya dua label
        // tidak bertumpuk di pojok kanan.
        if (idx.length && akhir - idx[idx.length - 1] < step / 2) idx.pop()
        if (idx[idx.length - 1] !== akhir) idx.push(akhir)
        return idx.map(i => tl[i].m)
      })(),
      tlNote: totalTrip === 0
        ? 'Belum ada trip pada rentang ini.'
        : `${totalTrip} trip berangkat pada rentang ini. Titik hari ini masih berjalan, angkanya bertambah sampai hari berakhir.`,
      tlRight: (
        <div style={{ display:'flex', gap:4 }}>
          {RANGES.map(n => (
            <button key={n} type="button" onClick={() => pilihRange(n)}
              className={`btn ${n === range ? 'btn-sm-outline' : 'btn-sm-ghost'}`}
              style={{ padding:'2px 9px', fontSize:11 }}>{n} hari</button>
          ))}
        </div>
      ),
      br: ['Status Armada (unit)', brItems, Math.max(1, ...brItems.map(b => b[1]))],
      hi: hi.slice(0, 6),
    }
  }, [veh, drivers, tenantId, tick, range])

  if (veh === null) {
    return <div className="card p-[15px] gap-0" style={{ padding:24, fontSize:12.5, color:'var(--text-300)' }}>Memuat data armada…</div>
  }
  return (
    <>
      <View data={data} onNavigate={onNavigate}/>
      <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:10, lineHeight:1.6 }}>
        Status Bergerak, Idle, dan Offline dibaca dari telematika; Maintenance dibaca dari status
        administratif kendaraan. Kendaraan yang belum terpasang tracker tidak dihitung sebagai Offline.
        Kendaraan berstatus Out of Service dan Retired tidak termasuk dalam hitungan ini.
      </div>
    </>
  )
}

export default function DashboardHub(props) {
  const view = props.view || 'ops'
  const isCfo = view === 'cfo'
  // entitled = null untuk Estrada tanpa tenant → semua tab tampil.
  const tabs = props.entitled ? MODULES.filter(m => props.entitled.has(m.menu)) : MODULES
  // Tab awal bisa dipilih pemanggil (mis. tombol Buka di CFO Dashboard →
  // Dashboard Finansial tab Fleet), selama tab itu dilisensikan.
  const pick = (k) => (k && tabs.some(t => t.key === k) ? k : null)
  const [mod, setMod] = useState(() => pick(props.navParams?.module) || tabs[0]?.key || 'IT Infrastructure')
  useEffect(() => { const k = pick(props.navParams?.module); if (k) setMod(k) }, [props.navParams])
  const isIT = mod === 'IT Infrastructure'   // tab IT pakai dashboard asli (kaya data)
  const isFleetFin = isCfo && mod === 'Fleet & Vehicle'  // tab Fleet finansial = layar Fleet Finance penuh
  const isFleetOps = !isCfo && mod === 'Fleet & Vehicle'  // tab Fleet operasional = angka dihitung, bukan tetapan
  const Embed = (!isCfo && OPS_EMBED[mod]) || null   // tab OPS MFG/HC/BLD = Overview modul
  const showHeader = !isIT && !Embed && !isFleetFin  // CFODashboard/Embed/FleetFinance bawa header sendiri
  return (
    <div>
      {/* Module tabs */}
      <div style={{ display:'flex', alignItems:'center', gap:0, borderBottom:'1px solid var(--border-base)', marginBottom:16, overflowX:'auto' }}>
        {tabs.map(m => {
          const on = mod === m.key
          return (
            <button key={m.key} onClick={() => setMod(m.key)} style={{
              display:'flex', alignItems:'center', gap:7, padding:'10px 16px', background:'transparent', border:'none',
              borderBottom: on ? '2px solid var(--cyan)' : '2px solid transparent', marginBottom:-1,
              color: on ? 'var(--cyan)' : 'var(--text-300)', cursor:'pointer', fontSize:12.5, whiteSpace:'nowrap',
            }}><m.icon size={14}/> {m.key}</button>
          )
        })}
      </div>

      {showHeader && (
        <div className="page-hdr" style={{ marginBottom:14 }}>
          <h1 className="page-title">{isCfo ? 'Dashboard Finansial' : 'Dashboard Operasional'} · {mod}</h1>
          <div className="page-sub">{isCfo ? 'Ringkasan finansial per modul' : 'Ringkasan operasional per modul'}</div>
        </div>
      )}

      {isIT
        ? (isCfo ? <CFODashboard {...props}/> : <Dashboard {...props}/>)
        : isFleetOps
          ? <FleetOps {...props} key="ops-fleet"/>
        : isFleetFin
          ? <FleetFinance {...props} key="cfo-fleet"/>
          : Embed
            ? <Embed {...props} key={mod}/>
            : isCfo
              ? <CfoView data={mod === 'Healthcare' ? hcCfoData(props.tenantId) : CFO_RICH[mod]} key={'cfo' + mod}/>
              : <View data={OPS[mod]} key={'ops' + mod}/>}
    </div>
  )
}
