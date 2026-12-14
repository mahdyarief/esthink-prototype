import { Brain } from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'

// AI & Analytics — Manufacturing: anomaly, insight,
// prediction, correlation dengan metrik domain manufaktur. Data = SIMULASI.
const VIB_SERIES = [
  { t:'07:00', v:2.1 }, { t:'08:00', v:2.3 }, { t:'09:00', v:2.6 }, { t:'10:00', v:3.0 },
  { t:'11:00', v:3.6 }, { t:'12:00', v:4.1 }, { t:'13:00', v:4.9 }, { t:'14:00', v:5.8 },
  { t:'15:00', v:6.7 }, { t:'16:00', v:7.4 },
]
const ANOMALIES = [
  { id:'MAN-001', asset:'MC-WELD-05', metric:'vibration.rms', baseline:'2,2 mm/s', current:'7,4 mm/s', delta:'+236%', confidence:94, action:'Ganti bearing (CBM)' },
  { id:'MAN-002', asset:'MC-INJ-02',  metric:'cycle.time',    baseline:'12,4 s',   current:'15,1 s',   delta:'+22%',  confidence:81, action:'Cek hidrolik' },
  { id:'MAN-003', asset:'MC-PACK-04', metric:'microstop.rate',baseline:'4/jam',    current:'18/jam',   delta:'+14',   confidence:86, action:'Audit feeder' },
  { id:'MAN-004', asset:'Line Machining C', metric:'defect.rate', baseline:'1,1%',  current:'2,4%',     delta:'+1,3%', confidence:78, action:'Tinjau parameter' },
  { id:'MAN-005', asset:'MC-EXTR-01', metric:'energy.intensity',baseline:'0,52 kWh/u',current:'0,71 kWh/u',delta:'+37%',confidence:80, action:'Cek beban/heater' },
]
const INSIGHTS = [
  { icon:'🔮', type:'prediction',   title:'Prediksi kegagalan bearing', body:'MC-WELD-05 diprediksi breakdown dalam ~5 hari dari tren getaran (confidence 84%).', severity:'critical' },
  { icon:'⚡', type:'optimization', title:'Setup/changeover terlalu lama', body:'Rata-rata changeover Injection B 22 mnt di atas target 12 mnt — potensi +6% OEE (SMED).', severity:'warning' },
  { icon:'🔗', type:'correlation',  title:'Korelasi kecepatan & defect', body:'Defect naik saat performance > 95% pada Machining C — indikasi over-speed.', severity:'warning' },
  { icon:'📊', type:'pattern',      title:'Pola micro-stop per shift',  body:'Micro-stop konsisten memuncak di shift-2 pada Packaging D.', severity:'info' },
]

export default function MfgAnalytics() {
  const predCount = INSIGHTS.filter(i => i.type === 'prediction').length
  const corrCount = INSIGHTS.filter(i => i.type === 'correlation').length
  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">AI &amp; Analytics — Manufacturing</h1>
          <div className="page-sub">Anomali sensor OT, prediksi maintenance & analisis pola produksi</div>
        </div>
        <span style={{ fontSize:11.5, color:'var(--text-300)', display:'flex', alignItems:'center', gap:6 }}>
          Modul: <span className="badge badge-warn">Manufacturing</span>
        </span>
      </div>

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
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-1">Getaran RMS — MC-WELD-05 (Hari Ini)</div>
          <div style={{ fontSize:11, color:'var(--text-300)', marginBottom:12 }}>Baseline ~2,2 mm/s · threshold 5,0 mm/s terlampaui 13:00 WIB</div>
          <ResponsiveContainer width="100%" height={150}>
            <LineChart data={VIB_SERIES}>
              <XAxis dataKey="t" tick={{ fontSize:9, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false}/>
              <YAxis domain={[0,8]} tick={{ fontSize:9, fill:'var(--text-300)' }} axisLine={false} tickLine={false} width={24}/>
              <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11, fontFamily:'var(--font-mono)' }} formatter={v => [`${v} mm/s`, 'Getaran']}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
              <ReferenceLine y={5} stroke="var(--down)" strokeDasharray="4 3" label={{ value:'Threshold', fill:'var(--down)', fontSize:9 }}/>
              <Line dataKey="v" stroke="var(--warn)" strokeWidth={2} dot={false} isAnimationActive={false}/>
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
          <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">AI Insights</span></div>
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

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Anomali Mesin Terdeteksi</span></div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>ID</th><th>Aset</th><th>Metrik</th><th>Baseline</th><th>Saat Ini</th><th>Delta</th><th>Confidence</th><th>Tindakan</th></tr></thead>
          <tbody>
            {ANOMALIES.map(a => (
              <tr key={a.id}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{a.id}</td>
                <td style={{ fontWeight:500, color:'var(--text-100)' }}>{a.asset}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5 }}>{a.metric}</td>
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
