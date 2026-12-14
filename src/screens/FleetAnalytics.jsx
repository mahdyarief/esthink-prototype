import { Brain } from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'
import { ANALYSIS_BY_KEY, loadTier, activeAnalyses, NO_TIER } from '../lib/aiPackages'
import { AiPackageBadge, AiInactive } from '../components/AiPackageBadge'

// AI & Analytics untuk modul Fleet & Vehicle — pola yang sama dengan IT: anomaly
// detection, prediksi, insight, korelasi. Setiap modul punya menu AI & Analytics
// sendiri dengan metrik domainnya.
const IDLE_SERIES = [
  { t:'07:00', v:6 }, { t:'08:00', v:10 }, { t:'09:00', v:14 }, { t:'10:00', v:22 },
  { t:'11:00', v:30 }, { t:'12:00', v:41 }, { t:'13:00', v:48 }, { t:'14:00', v:55 },
  { t:'15:00', v:52 }, { t:'16:00', v:58 },
]

// `pkg` = jenis analisa yang menghasilkan baris ini (lib/aiPackages ANALYSES).
// Di BE kolom ini diisi mesin analisa (`analysis_key`), bukan ditebak.
const ALL_ANOMALIES = [
  { id:'FAN-001', vehicle:'B 1122 JMT', metric:'engine.dtc',     baseline:'none',   current:'P0301', delta:'misfire', confidence:94, action:'Buat WO korektif',       pkg:'fleet-health' },
  { id:'FAN-002', vehicle:'L 7788 JMT', metric:'idle.pct',       baseline:'12%',    current:'55%',   delta:'+43%',    confidence:88, action:'Tinjau perilaku idle',   pkg:'fleet-efficiency' },
  { id:'FAN-003', vehicle:'BK 6677 JMT',metric:'fuel.level',     baseline:'—',      current:'5%',    delta:'kritis',  confidence:97, action:'Isi BBM segera',         pkg:'fleet-efficiency' },
  { id:'FAN-004', vehicle:'D 5566 JMT', metric:'harsh.braking',  baseline:'5/hari', current:'17/hari',delta:'+12',    confidence:82, action:'Coaching driver',        pkg:'fleet-driver' },
  { id:'FAN-005', vehicle:'B 3344 JMT', metric:'fuel.eff',       baseline:'9.2 km/l',current:'7.1 km/l',delta:'-23%', confidence:79, action:'Cek tekanan ban/muatan', pkg:'fleet-efficiency' },
]

const ALL_INSIGHTS = [
  { icon:'🔮', type:'prediction',   title:'Prediksi servis rem',   body:'L 7788 JMT diprediksi perlu servis rem dalam ~9 hari berdasarkan pola harsh braking.', severity:'warning',  pkg:'fleet-health' },
  { icon:'⚡', type:'optimization', title:'Idle berlebih Surabaya', body:'Idle armada Surabaya naik 18% minggu ini — potensi boros BBM ± Rp 2,4 jt/bulan.',       severity:'warning',  pkg:'fleet-efficiency' },
  { icon:'🔗', type:'correlation',  title:'Korelasi DTC & odometer',body:'DTC mesin lebih sering muncul pada kendaraan dengan odometer > 150.000 km.',            severity:'critical', pkg:'fleet-health' },
  { icon:'📊', type:'pattern',      title:'Pola konsumsi BBM',      body:'Konsumsi BBM konsisten memuncak pada rute Jakarta–Surabaya sore hari.',                  severity:'info',     pkg:'fleet-efficiency' },
]

export default function FleetAnalytics({ tenantId }) {
  const tier = loadTier(tenantId)
  const on = new Set(activeAnalyses(tier, 'fleet'))
  const ANOMALIES = ALL_ANOMALIES.filter(a => on.has(a.pkg))
  const INSIGHTS = ALL_INSIGHTS.filter(i => on.has(i.pkg))
  const predCount = INSIGHTS.filter(i => i.type === 'prediction').length
  const corrCount = INSIGHTS.filter(i => i.type === 'correlation').length

  if (tier === NO_TIER.key) return <AiInactive />

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">AI &amp; Analytics — Fleet</h1>
          <div className="page-sub">Deteksi anomali telematik, prediksi maintenance, & analisis pola armada berbasis AI</div>
        </div>
        <AiPackageBadge tier={tier} module="fleet" />
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { label:'Anomali Terdeteksi', val:String(ANOMALIES.length), c:'c-down', color:'var(--down)' },
          { label:'Insight Aktif',      val:String(INSIGHTS.length),   c:'c-up',   color:'var(--up)' },
          { label:'Prediksi Aktif',     val:String(predCount),         c:'c-warn', color:'var(--warn)' },
          { label:'Korelasi Ditemukan', val:String(corrCount),         c:'c-cyan', color:'var(--cyan)' },
        ].map(k => (
          <div key={k.label} className={`kpi ${k.c}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{ color:k.color }}>{k.val}</div>
            <Brain size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
        {/* Anomaly chart */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-1">Idle Time — Armada Surabaya (Hari Ini)</div>
          <div style={{ fontSize:11, color:'var(--text-300)', marginBottom:12 }}>Baseline idle: ~12% · Anomali idle terdeteksi 14:00 WIB</div>
          <ResponsiveContainer width="100%" height={150}>
            <LineChart data={IDLE_SERIES}>
              <XAxis dataKey="t" tick={{ fontSize:9, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false}/>
              <YAxis domain={[0,70]} tick={{ fontSize:9, fill:'var(--text-300)' }} axisLine={false} tickLine={false} width={24}/>
              <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11, fontFamily:'var(--font-mono)' }} formatter={v => [`${v}%`, 'Idle']}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
              <ReferenceLine y={40} stroke="var(--down)" strokeDasharray="4 3" label={{ value:'Threshold', fill:'var(--down)', fontSize:9 }}/>
              <Line dataKey="v" stroke="var(--warn)" strokeWidth={2} dot={false} isAnimationActive={false}/>
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* AI Insights */}
        <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
          <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}>
            <span className="sect-lbl">AI Insights</span>
          </div>
          <div style={{ overflowY:'auto', maxHeight:220 }}>
            {INSIGHTS.map((ins, i) => (
              <div key={i} style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10 }}>
                <span style={{ fontSize:16 }}>{ins.icon}</span>
                <div style={{ flex:1 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
                    <span style={{ fontSize:12.5, fontWeight:600, color:'var(--text-100)' }}>{ins.title}</span>
                    <span className={`badge badge-${ins.severity === 'critical' ? 'critical' : ins.severity === 'warning' ? 'warn' : 'info'}`}>{ins.severity}</span>
                  </div>
                  <div style={{ fontSize:11.5, color:'var(--text-300)', lineHeight:1.5 }}>{ins.body}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Anomaly table */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}>
          <span className="sect-lbl">Anomali Armada Terdeteksi</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr>
            <th>ID</th><th>Kendaraan</th><th>Metrik</th><th>Jenis Analisa</th><th>Baseline</th><th>Saat Ini</th><th>Delta</th><th>Confidence</th><th>Tindakan</th>
          </tr></thead>
          <tbody>
            {ANOMALIES.length === 0 && (
              <tr><td colSpan={9} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>Tidak ada anomali untuk jenis analisa di paket Anda.</td></tr>
            )}
            {ANOMALIES.map(a => (
              <tr key={a.id}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{a.id}</td>
                <td style={{ fontWeight:500, color:'var(--text-100)' }}>{a.vehicle}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5 }}>{a.metric}</td>
                <td><span className="badge badge-cyan" style={{ fontSize:9.5 }}>{ANALYSIS_BY_KEY[a.pkg]?.name || '—'}</span></td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:12 }}>{a.baseline}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:12, color:'var(--down)', fontWeight:700 }}>{a.current}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:12, color:'var(--down)' }}>{a.delta}</td>
                <td>
                  <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                    <div style={{ width:40, height:4, background:'var(--bg-overlay)', borderRadius:2, overflow:'hidden' }}>
                      <div style={{ width:`${a.confidence}%`, height:'100%', background:a.confidence>95?'var(--down)':'var(--warn)', borderRadius:2 }}/>
                    </div>
                    <span style={{ fontFamily:'var(--font-mono)', fontSize:11 }}>{a.confidence}%</span>
                  </div>
                </td>
                <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{a.action}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  )
}
