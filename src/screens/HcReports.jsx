import { FileText, Download, HeartPulse, Activity, CalendarClock, Wrench, Thermometer, DollarSign, BarChart3 } from 'lucide-react'

// ── Healthcare · Reports ──────────────────────────────────────────
const REPORTS = [
  { key:'aset',        title:'Aset & Readiness',    desc:'Inventaris alat medis, status readiness, distribusi per ward.', ic:HeartPulse,   last:'28 Jul 06:00' },
  { key:'utilisasi',   title:'Utilisasi Alat',       desc:'Pemakaian alat per ward/periode, idle vs aktif.', ic:Activity,             last:'28 Jul 06:00' },
  { key:'kalibrasi',   title:'Kalibrasi & PM',       desc:'Jadwal & kepatuhan kalibrasi, preventive maintenance.', ic:CalendarClock,   last:'28 Jul 06:00' },
  { key:'maintenance', title:'Maintenance & Reliability', desc:'Work order, MTBF/MTTR, downtime alat.', ic:Wrench,                     last:'27 Jul 23:00' },
  { key:'coldchain',   title:'Cold-Chain & Excursion', desc:'Suhu cold-chain, excursion, kepatuhan rantai dingin.', ic:Thermometer,     last:'28 Jul 06:00' },
  { key:'biaya',       title:'Biaya & Lifecycle',    desc:'Biaya kepemilikan, capital plan, replacement.', ic:DollarSign,             last:'27 Jul 23:00' },
  { key:'manajemen',   title:'Ringkasan Manajemen',  desc:'KPI gabungan untuk manajemen RS (eksekutif).', ic:FileText,                last:'28 Jul 06:00' },
]
const PERIODS = ['Hari Ini', 'Minggu Ini', 'Bulan Ini', 'Custom']

export default function HcReports() {
  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Healthcare · Reports</h1>
          <div className="page-sub">Katalog laporan aset, utilisasi, kalibrasi, maintenance, cold-chain & biaya</div>
        </div>
      </div>

      <div className="card p-[15px] gap-0" style={{ marginBottom:16, borderLeft:'3px solid var(--warn)', fontSize:11.5, color:'var(--text-200)' }}>Katalog laporan. Pembuatan laporan belum berfungsi di prototype; sumbernya registry, Kalibrasi & PM, Biaya, dan cold chain.</div>

      <div className="card p-[15px] gap-0" style={{ marginBottom:16, display:'flex', alignItems:'center', gap:12, flexWrap:'wrap' }}>
        <span style={{ fontSize:12, color:'var(--text-300)' }}>Periode:</span>
        {PERIODS.map((p, i) => (
          <span key={p} className={`badge ${i === 2 ? 'badge-cyan' : ''}`} style={{ fontSize:11, padding:'4px 12px', cursor:'pointer', border: i === 2 ? undefined : '1px solid var(--border-base)', color: i === 2 ? undefined : 'var(--text-300)' }}>{p}</span>
        ))}
        <span style={{ marginLeft:'auto', fontSize:10.5, color:'var(--text-300)', fontStyle:'italic' }}>Laporan WAJIB mengecualikan data financial pada peran tanpa izin finansial.</span>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(300px, 1fr))', gap:14 }}>
        {REPORTS.map(r => (
          <div key={r.key} className="card p-[15px] gap-0" style={{ display:'flex', flexDirection:'column', gap:10 }}>
            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <div style={{ width:34, height:34, borderRadius:8, background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                <r.ic size={16} style={{ color:'var(--cyan)' }}/>
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13, fontWeight:600, color:'var(--text-100)' }}>{r.title}</div>
                <div style={{ fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>Terakhir: {r.last}</div>
              </div>
            </div>
            <div style={{ fontSize:11.5, color:'var(--text-300)', lineHeight:1.5, flex:1 }}>{r.desc}</div>
            <div style={{ display:'flex', gap:8, borderTop:'1px solid var(--border-dim)', paddingTop:10 }}>
              <button className="btn btn-ghost" style={{ fontSize:11, display:'flex', alignItems:'center', gap:5 }}><Download size={12}/> PDF</button>
              <button className="btn btn-ghost" style={{ fontSize:11, display:'flex', alignItems:'center', gap:5 }}><Download size={12}/> Excel</button>
              <button className="btn btn-primary" style={{ fontSize:11, marginLeft:'auto' }}>Generate</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
