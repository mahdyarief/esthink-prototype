import { useState, useEffect } from 'react'
import { Brain, TrendingDown, AlertTriangle, Zap, Send, RefreshCw } from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'
import { getSeries, AiAnomalies, AiInsights } from '../lib/api'
import { fmtHM } from '../lib/format'
import { ANALYSIS_BY_KEY, classifyPkg, classifyInsight, loadTier, activeAnalyses, NO_TIER } from '../lib/aiPackages'
import { AiPackageBadge, AiInactive } from '../components/AiPackageBadge'

const ICON = { prediction:'🔮', pattern:'📊', optimization:'⚡', correlation:'🔗' }
const INSIGHT_ANCHOR = new Date('2026-05-24T10:00:00+07:00').getTime()
const relTs = (iso) => {
  if (!iso) return ''
  const h = Math.round((INSIGHT_ANCHOR - new Date(iso).getTime()) / 3600000)
  return h < 24 ? `${Math.max(0,h)} jam lalu` : `${Math.round(h/24)} hari lalu`
}
const anomFromDB = a => ({
  id:a.code, device:a.device, metric:a.metric, baseline:a.baseline,
  current:a.current_val, delta:a.delta, confidence:a.confidence, action:a.action,
  detected: a.detected_at ? `${fmtHM(a.detected_at)} WIB` : '—',
  pkg: classifyPkg(a.metric),
})
const insFromDB = i => ({ icon:ICON[i.type] || '📊', type:i.type, title:i.title, body:i.body, severity:i.severity, ts:relTs(i.ts) })

const QUERIES = [
  'Device mana yang paling sering down minggu ini?',
  'Apa root cause packet loss di Makassar?',
  'Prediksi kapan SRV-JKT-APP-04 akan habis disk?',
  'Tunjukkan anomali terbaru 24 jam terakhir',
]

const RESPONSES = {
  'Device mana yang paling sering down minggu ini?': `Dalam 7 hari terakhir, 5 device teratas berdasarkan frekuensi downtime:
1. RTR-MDN-01 — 3 insiden, total 6j 18m
2. ASW-MKS-02 — 2 insiden, total 3j 45m
3. FW-JKT-02 — 1 insiden, total 0j 22m (sedang berlangsung)
4. DSW-SBY-03 — 1 insiden, total 1j 12m
5. AP-PTK-F2-01 — 1 insiden, total 0j 8m

Total downtime agregat: 11j 45m. Disarankan prioritas investigasi RTR-MDN-01 di Medan.`,
}

export default function ITAnalytics({ tenantId }) {
  const [ANOMALIES, setAnomalies] = useState([])
  const [allInsights, setInsights] = useState([])
  const [anomalyData, setAnomalyData] = useState([])
  const [pkgFilter, setPkgFilter] = useState('all')
  const [tier, setTier] = useState('standard')

  useEffect(() => {
    let active = true
    Promise.all([
      AiAnomalies.list(tenantId),
      AiInsights.list(tenantId),
      getSeries(tenantId, 'anomaly.series'),
    ]).then(([anomalies, insights, series]) => {
      if (!active) return
      setAnomalies((anomalies ?? []).map(anomFromDB))
      setInsights((insights ?? []).map(insFromDB))
      setAnomalyData(series)
    }).catch(()=>{})
    return () => { active = false }
  }, [tenantId])

  // Paket aktif (Admin Console ▸ Package AI Analytics) menentukan jenis
  // analisa yang ditampilkan.
  useEffect(() => { setTier(loadTier(tenantId)); setPkgFilter('all') }, [tenantId])

  const itAnalyses = activeAnalyses(tier, 'it')
  const tierAnalyses = new Set(itAnalyses)
  // Hanya anomali dari jenis analisa yang termasuk paket aktif.
  const scopedAnomalies = ANOMALIES.filter(a => tierAnalyses.has(a.pkg))
  const visibleAnomalies = scopedAnomalies.filter(a => pkgFilter === 'all' || a.pkg === pkgFilter)
  // Insight/prediksi/korelasi juga hanya dari analisa di paket (PRD G2).
  const INSIGHTS = allInsights.filter(i => tierAnalyses.has(classifyInsight(i)))

  // Panel chat "Tanya AI Analytics" dihapus (digantikan menu AI Chat utama yang nyata).

  if (tier === NO_TIER.key) return <AiInactive />

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">AI & Analytics</h1>
          <div className="page-sub">Deteksi anomali, prediksi kapasitas, & analisis akar masalah otomatis berbasis AI</div>
        </div>
        <AiPackageBadge tier={tier} module="it" />
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { label:'Anomali Terdeteksi',  val:String(scopedAnomalies.length), c:'c-down', color:'var(--down)' },
          { label:'Insight Aktif',         val:String(INSIGHTS.length), c:'c-up',  color:'var(--up)' },
          { label:'Prediksi Aktif',       val:String(INSIGHTS.filter(i=>i.type==='prediction').length),  c:'c-warn',color:'var(--warn)' },
          { label:'Korelasi Ditemukan',   val:String(INSIGHTS.filter(i=>i.type==='correlation').length),   c:'c-cyan',color:'var(--cyan)' },
        ].map(k=>(
          <div key={k.label} className={`kpi ${k.c}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <Brain size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
        {/* Anomaly chart */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-1">Anomali CPU — FW-JKT-02 (Hari Ini)</div>
          <div style={{fontSize:11,color:'var(--text-300)',marginBottom:12}}>Baseline: ~45% · Anomali terdeteksi 08:34 WIB</div>
          <ResponsiveContainer width="100%" height={150}>
            <LineChart data={anomalyData}>
              <XAxis dataKey="t" tick={{fontSize:9,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false}/>
              <YAxis domain={[0,110]} tick={{fontSize:9,fill:'var(--text-300)'}} axisLine={false} tickLine={false} width={24}/>
              <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11,fontFamily:'var(--font-mono)'}} formatter={v=>[`${v}%`,'CPU']}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
              <ReferenceLine y={90} stroke="var(--down)" strokeDasharray="4 3" label={{value:'Threshold',fill:'var(--down)',fontSize:9}}/>
              <Line dataKey="v" stroke="var(--warn)" strokeWidth={2} dot={false} isAnimationActive={false}/>
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* AI Insights */}
        <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
          <div style={{padding:'12px 16px 10px',borderBottom:'1px solid var(--border-dim)'}}>
            <span className="sect-lbl">AI Insights</span>
          </div>
          <div style={{overflowY:'auto',maxHeight:220}}>
            {INSIGHTS.map((ins,i)=>(
              <div key={i} style={{padding:'12px 16px',borderBottom:'1px solid var(--border-dim)',display:'flex',gap:10}}>
                <span style={{fontSize:16}}>{ins.icon}</span>
                <div style={{flex:1}}>
                  <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}>
                    <span style={{fontSize:12.5,fontWeight:600,color:'var(--text-100)'}}>{ins.title}</span>
                    <span className={`badge badge-${ins.severity==='critical'?'critical':ins.severity==='warning'?'warn':'info'}`}>{ins.severity}</span>
                  </div>
                  <div style={{fontSize:11.5,color:'var(--text-300)',lineHeight:1.5}}>{ins.body}</div>
                  <div style={{fontSize:10,color:'var(--text-300)',marginTop:4,fontFamily:'var(--font-mono)'}}>{ins.ts}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Anomaly table */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden',marginBottom:16}}>
        <div style={{padding:'12px 16px 10px',borderBottom:'1px solid var(--border-dim)',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
          <span className="sect-lbl">Anomali Terdeteksi Hari Ini</span>
          <select className="select w-full" aria-label="Filter jenis analisa" value={pkgFilter} onChange={e=>setPkgFilter(e.target.value)}
            style={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'5px 9px',fontSize:11.5,color:'var(--text-100)',cursor:'pointer'}}>
            <option value="all">Semua jenis analisa</option>
            {itAnalyses.map(k=><option key={k} value={k}>{ANALYSIS_BY_KEY[k]?.name}</option>)}
          </select>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr>
            <th>ID</th><th>Device</th><th>Metrik</th><th>Jenis Analisa</th><th>Deteksi</th>
            <th>Baseline</th><th>Saat Ini</th><th>Delta</th><th>Confidence</th><th>Tindakan</th>
          </tr></thead>
          <tbody>
            {visibleAnomalies.length === 0 && (
              <tr><td colSpan={10} style={{textAlign:'center',padding:24,color:'var(--text-300)',fontSize:12}}>Tidak ada anomali untuk jenis analisa ini.</td></tr>
            )}
            {visibleAnomalies.map(a=>(
              <tr key={a.id}>
                <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{a.id}</td>
                <td style={{fontWeight:500,color:'var(--text-100)'}}>{a.device}</td>
                <td style={{fontFamily:'var(--font-mono)',fontSize:11.5}}>{a.metric}</td>
                <td><span className="badge badge-cyan" style={{fontSize:9.5}}>{ANALYSIS_BY_KEY[a.pkg]?.name || '—'}</span></td>
                <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{a.detected}</td>
                <td style={{fontFamily:'var(--font-mono)',fontSize:12}}>{a.baseline}</td>
                <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--down)',fontWeight:700}}>{a.current}</td>
                <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--down)'}}>{a.delta}</td>
                <td>
                  <div style={{display:'flex',alignItems:'center',gap:6}}>
                    <div style={{width:40,height:4,background:'var(--bg-overlay)',borderRadius:2,overflow:'hidden'}}>
                      <div style={{width:`${a.confidence}%`,height:'100%',background:a.confidence>95?'var(--down)':'var(--warn)',borderRadius:2}}/>
                    </div>
                    <span style={{fontFamily:'var(--font-mono)',fontSize:11}}>{a.confidence}%</span>
                  </div>
                </td>
                <td style={{fontSize:11.5,color:'var(--text-200)'}}>{a.action}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {/* Panel "Tanya AI Analytics" dihapus — fungsi tanya-jawab sudah disediakan menu AI Chat utama (hindari chatbot ganda/palsu) */}
    </div>
  )
}
