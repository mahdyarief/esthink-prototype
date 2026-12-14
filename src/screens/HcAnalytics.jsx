import { Brain } from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'

// AI & Analytics — Healthcare: anomaly, insight,
// prediction, correlation dengan metrik alat medis & cold-chain. Data = SIMULASI.
const TEMP_SERIES = [
  { t:'07:00', v:-79.8 }, { t:'08:00', v:-79.5 }, { t:'09:00', v:-79.1 }, { t:'10:00', v:-78.2 },
  { t:'11:00', v:-77.4 }, { t:'12:00', v:-76.5 }, { t:'13:00', v:-75.6 }, { t:'14:00', v:-74.9 },
  { t:'15:00', v:-74.5 }, { t:'16:00', v:-74.2 },
]
const ANOMALIES = [
  { id:'HAN-001', asset:'Lab Freezer -80°', metric:'temp.c',       baseline:'-79,5°C', current:'-74,2°C', delta:'excursion', confidence:96, action:'Cek pintu/kompresor' },
  { id:'HAN-002', asset:'HC-MON-04',         metric:'battery.pct',  baseline:'90%',     current:'34%',     delta:'-56%',      confidence:88, action:'Ganti/charge baterai' },
  { id:'HAN-003', asset:'HC-INF-11',         metric:'calib.drift',  baseline:'±1%',     current:'±3,4%',   delta:'drift',     confidence:83, action:'Rekalibrasi' },
  { id:'HAN-004', asset:'Ward ICU',          metric:'utilization',  baseline:'70%',     current:'86%',     delta:'+16%',      confidence:80, action:'Realokasi alat' },
  { id:'HAN-005', asset:'HC-USG-03',         metric:'uptime',       baseline:'99%',     current:'71%',     delta:'-28%',      confidence:77, action:'Tinjau konektivitas' },
]
const INSIGHTS = [
  { icon:'🔮', type:'prediction',   title:'Prediksi kalibrasi jatuh tempo', body:'3 alat diprediksi keluar toleransi kalibrasi dalam 14 hari — jadwalkan lebih awal.', severity:'warning' },
  { icon:'⚡', type:'optimization', title:'Alokasi ventilator', body:'Ventilator idle di Bangsal B bisa dialihkan ke ICU (utilisasi 86%) via saran alokasi.', severity:'info' },
  { icon:'🔗', type:'correlation',  title:'Korelasi excursion & pintu', body:'Excursion cold-chain berkorelasi kuat dengan durasi pintu terbuka > 3 menit.', severity:'critical' },
  { icon:'📊', type:'pattern',      title:'Pola utilisasi poli', body:'Utilisasi USG memuncak Senin & Kamis pagi — pertimbangkan penjadwalan.', severity:'info' },
]

export default function HcAnalytics() {
  const predCount = INSIGHTS.filter(i => i.type === 'prediction').length
  const corrCount = INSIGHTS.filter(i => i.type === 'correlation').length
  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">AI &amp; Analytics — Healthcare</h1>
          <div className="page-sub">Anomali alat medis & cold-chain, prediksi kalibrasi & pola utilisasi</div>
        </div>
        <span style={{ fontSize:11.5, color:'var(--text-300)', display:'flex', alignItems:'center', gap:6 }}>
          Modul: <span className="badge badge-warn">Healthcare</span>
        </span>
      </div>

      <div className="card p-[15px] gap-0" style={{ marginBottom:16, borderLeft:'3px solid var(--warn)', fontSize:11.5, color:'var(--text-200)' }}>Data contoh. Analitik baru bermakna setelah ada riwayat data beberapa bulan (rilis R3).</div>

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
          <div className="sect-lbl mb-1">Suhu — Lab Freezer -80° (Hari Ini)</div>
          <div style={{ fontSize:11, color:'var(--text-300)', marginBottom:12 }}>Rentang aman -85…-75°C · excursion terdeteksi 15:00 WIB</div>
          <ResponsiveContainer width="100%" height={150}>
            <LineChart data={TEMP_SERIES}>
              <XAxis dataKey="t" tick={{ fontSize:9, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false}/>
              <YAxis domain={[-85,-72]} tick={{ fontSize:9, fill:'var(--text-300)' }} axisLine={false} tickLine={false} width={30}/>
              <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11, fontFamily:'var(--font-mono)' }} formatter={v => [`${v}°C`, 'Suhu']}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
              <ReferenceLine y={-75} stroke="var(--down)" strokeDasharray="4 3" label={{ value:'Batas atas', fill:'var(--down)', fontSize:9 }}/>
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
        <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Anomali Alat Medis Terdeteksi</span></div>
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
