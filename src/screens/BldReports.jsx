import { useState, useMemo } from 'react'
import { FileText, Download, Zap, Wind, Gauge, Wrench, Shield, Building2, BarChart3, Timer } from 'lucide-react'
import SearchSelect from '../components/SearchSelect'
import { Spaces, timeUsage, hourLabel, loadOpHours, opHoursLabel } from '../lib/bldOps'

// ── Building · Reports ───────────────────────────────────────────
const REPORTS = [
  { key:'energi',      title:'Laporan Energi',       desc:'Konsumsi & intensitas per sistem, beban puncak, tren.', ic:Zap,             last:'28 Jul 06:00' },
  { key:'kenyamanan',  title:'HVAC & Kenyamanan',    desc:'Suhu/RH per zona, deviasi setpoint, IAQ (CO₂/PM2.5).', ic:Wind,             last:'28 Jul 06:00' },
  { key:'elevator',    title:'Elevator & Escalator', desc:'Ketersediaan, trip, fault, sertifikasi.', ic:Gauge,                        last:'28 Jul 06:00' },
  { key:'maintenance', title:'Maintenance',          desc:'PM, work order, downtime sistem gedung.', ic:Wrench,                        last:'27 Jul 23:00' },
  { key:'compliance',  title:'Compliance & Sertifikasi', desc:'Sertifikat lift, riksa uji, proteksi kebakaran, izin.', ic:Shield,     last:'27 Jul 23:00' },
  { key:'occupancy',   title:'Occupancy & Space',    desc:'Utilisasi ruang, okupansi per zona/lantai.', ic:Building2,                 last:'28 Jul 06:00' },
  { key:'biaya',       title:'Laporan Biaya',        desc:'Biaya operasional gedung, energi, maintenance.', ic:BarChart3,             last:'27 Jul 23:00' },
  { key:'manajemen',   title:'Ringkasan Manajemen',  desc:'KPI gabungan untuk manajemen properti (eksekutif).', ic:FileText,          last:'28 Jul 06:00' },
]
const PERIODS = ['Hari Ini', 'Minggu Ini', 'Bulan Ini', 'Custom']

// ── Analisis utilisasi waktu 30 hari (MoM B.3.1) ─────────────────
// Hanya ruang bersensor okupansi (tahu ada/tidak ada orang). Pembagi tetap 24 jam
// per hari. Utilisasi kapasitas (people counting) tidak dianalisis di sini.
const PURPLE = '#a855f7'
const id1 = (n) => String(n).replace('.', ',')
function TimeUtilReport({ tenantId }) {
  const rows = useMemo(() => {
    const hours = loadOpHours(tenantId)
    return Spaces.load(tenantId).map(r => ({ r, t: timeUsage(r, tenantId, hours) })).filter(x => x.t)
      .sort((a, b) => b.t.hoursDay - a.t.hoursDay)
  }, [tenantId])
  const [sel, setSel] = useState('')
  const cur = rows.find(x => x.r.nodeId === sel) || rows[0]
  const card = { background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'10px 14px' }
  const lbl = { fontSize:10.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:0.4, fontWeight:600 }
  const val = { fontFamily:'var(--font-mono)', fontSize:18, fontWeight:700, color:'var(--text-100)', marginTop:2 }
  return (
    <div className="card p-[15px] gap-0" style={{ marginTop:16 }}>
      <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom:4 }}>
        <Timer size={15} style={{ color:PURPLE }}/>
        <span className="sect-lbl">Utilisasi Waktu Ruang · 30 hari terakhir</span>
        {rows.length > 0 && (
          <div style={{ marginLeft:'auto', minWidth:280 }}>
            <SearchSelect ariaLabel="Pilih ruang" value={cur.r.nodeId} onChange={setSel}
              options={rows.map(x => ({ value:x.r.nodeId, label:x.r.zone, sub:`${x.r.building} · ${x.r.floor} · ${x.r.sensor}` }))}/>
          </div>
        )}
      </div>
      <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:12, lineHeight:1.5 }}>
        Berapa jam ruang terpakai per hari dan jam berapa paling sering dipakai, dari sensor okupansi (ada/tidak ada orang). Pembagi tetap 24 jam per hari. Ruang dengan sensor people counting memakai utilisasi kapasitas dan tidak masuk analisis ini.
      </div>
      {!rows.length ? (
        <div style={{ padding:24, textAlign:'center', fontSize:12, color:'var(--text-300)' }}>Belum ada ruang dengan sensor okupansi. Atur sumber utilisasi ruang di Gedung & Ruang.</div>
      ) : (() => {
        const { r, t } = cur
        const maxD = Math.max(...t.days.map(d => d.hours), 1), maxH = Math.max(...t.hourly)
        const idle = t.days.filter(d => d.hours < 0.5).length
        const busiest = t.days.reduce((a, d) => d.hours > a.hours ? d : a, t.days[0])
        const fmt = (d) => d.toLocaleDateString('id-ID', { day:'numeric', month:'short' })
        return (<>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(170px, 1fr))', gap:10, marginBottom:14 }}>
            <div style={{ ...card, borderLeft:`3px solid ${PURPLE}` }}><div style={lbl}>Rata-rata terpakai</div><div style={val}>{id1(t.hoursDay)} jam / hari</div><div style={{ fontSize:10.5, color:'var(--text-300)' }}>÷ 24 jam = {id1(t.pct)}%</div></div>
            <div style={card}><div style={lbl}>Paling sering dipakai</div><div style={val}>{hourLabel(t.peakHour)}</div><div style={{ fontSize:10.5, color:'var(--text-300)' }}>jam dengan pemakaian terbanyak</div></div>
            <div style={card}><div style={lbl}>Hari tersibuk</div><div style={val}>{fmt(busiest.date)}</div><div style={{ fontSize:10.5, color:'var(--text-300)' }}>{id1(busiest.hours)} jam terpakai</div></div>
            <div style={card}><div style={lbl}>Hari nyaris tidak dipakai</div><div style={{ ...val, color: idle > 15 ? 'var(--warn)' : 'var(--text-100)' }}>{idle} dari 30</div><div style={{ fontSize:10.5, color:'var(--text-300)' }}>terpakai kurang dari 30 menit</div></div>
            <div style={card}><div style={lbl}>Di luar jam operasional</div><div style={val}>{id1(t.outsideOp)} jam / hari</div><div style={{ fontSize:10.5, color:'var(--text-300)' }}>jam operasional {opHoursLabel(t.op)}</div></div>
          </div>

          <div style={{ fontSize:12, fontWeight:600, color:'var(--text-100)', marginBottom:6 }}>Jam terpakai per hari — {r.zone}</div>
          <div style={{ display:'flex', alignItems:'flex-end', gap:3, height:120, borderBottom:'1px solid var(--border-base)' }} aria-label="Jam terpakai per hari selama 30 hari">
            {t.days.map((d, i) => (
              <div key={i} title={`${fmt(d.date)} · ${id1(d.hours)} jam dari 24 jam${d.open ? '' : ' · hari tutup'}`} style={{ flex:1, display:'flex', flexDirection:'column', justifyContent:'flex-end', height:'100%' }}>
                <div style={{ height:`${Math.max(2, 100 * d.hours / maxD)}%`, background: d.open ? PURPLE : 'var(--border-base)', borderRadius:'2px 2px 0 0' }}/>
              </div>
            ))}
          </div>
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:3 }}>
            <span>{fmt(t.days[0].date)}</span><span>{fmt(t.days[14].date)}</span><span>{fmt(t.days[29].date)}</span>
          </div>
          <div style={{ fontSize:10.5, color:'var(--text-300)', margin:'4px 0 16px' }}><span style={{ display:'inline-block', width:8, height:8, background:PURPLE, borderRadius:2, marginRight:4 }}/>hari buka <span style={{ display:'inline-block', width:8, height:8, background:'var(--border-base)', borderRadius:2, margin:'0 4px 0 12px' }}/>hari tutup · tertinggi {id1(maxD)} jam</div>

          <div style={{ fontSize:12, fontWeight:600, color:'var(--text-100)', marginBottom:6 }}>Jam yang paling sering dipakai</div>
          <div style={{ display:'flex', alignItems:'flex-end', gap:3, height:80, borderBottom:'1px solid var(--border-base)' }} aria-label="Pemakaian per jam">
            {t.hourly.map((v, h) => (
              <div key={h} title={`${hourLabel(h)} · rata-rata ${Math.round(v * 60)} menit per hari`} style={{ flex:1, display:'flex', flexDirection:'column', justifyContent:'flex-end', height:'100%' }}>
                <div style={{ height:`${Math.max(2, 100 * v / maxH)}%`, background: h === t.peakHour ? PURPLE : '#d8b4fe', borderRadius:'2px 2px 0 0' }}/>
              </div>
            ))}
          </div>
          <div style={{ display:'flex', fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:3 }}>
            {t.hourly.map((_, h) => <span key={h} style={{ flex:1, textAlign:'center' }}>{h % 3 === 0 ? String(h).padStart(2, '0') : ''}</span>)}
          </div>

          <div style={{ fontSize:12, fontWeight:600, color:'var(--text-100)', margin:'18px 0 6px' }}>Perbandingan ruang bersensor okupansi</div>
          <div style={{ display:'grid', gap:6 }}>
            {rows.map(x => (
              <div key={x.r.nodeId} onClick={() => setSel(x.r.nodeId)} style={{ display:'grid', gridTemplateColumns:'minmax(160px, 1.2fr) 2fr 150px 120px', gap:10, alignItems:'center', fontSize:12, cursor:'pointer', padding:'6px 10px', borderRadius:6, background: x.r.nodeId === cur.r.nodeId ? 'var(--bg-overlay)' : undefined }}>
                <span style={{ color:'var(--text-100)', fontWeight:500 }}>{x.r.zone}<span style={{ display:'block', fontSize:10, color:'var(--text-300)', fontWeight:400 }}>{x.r.building} · {x.r.floor}</span></span>
                <div style={{ height:8, background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:4, overflow:'hidden' }}><div style={{ width:`${Math.min(100, x.t.pct)}%`, height:'100%', background:PURPLE }}/></div>
                <span style={{ fontFamily:'var(--font-mono)', textAlign:'right' }}>{id1(x.t.hoursDay)} jam/hari · {id1(x.t.pct)}%</span>
                <span style={{ fontFamily:'var(--font-mono)', color:'var(--text-300)', textAlign:'right' }}>{hourLabel(x.t.peakHour)}</span>
              </div>
            ))}
          </div>
        </>)
      })()}
    </div>
  )
}

export default function BldReports({ tenantId }) {
  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Building · Reports</h1>
          <div className="page-sub">Katalog laporan energi, kenyamanan, elevator, maintenance, compliance & occupancy</div>
        </div>
      </div>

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

      <TimeUtilReport tenantId={tenantId}/>
    </div>
  )
}
