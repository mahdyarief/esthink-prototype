import { useMemo, useState, useEffect } from 'react'
import { Brain, PauseCircle } from 'lucide-react'
import { computeBldFinance, Spaces, spaceStatus, utilText, recommendations } from '../lib/bldOps'
import { getFinanceSettings } from '../lib/api'
import { rp, SourceNote } from '../components/HcUi'

const jt = (n) => n == null ? 'N/A' : n >= 1e6 ? `Rp ${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits:1 })} jt` : rp(n)
const ACTION_C = { 'Ganti':'badge-critical', 'Perbaiki':'badge-warn', 'Inspeksi':'badge-warn', 'Retrofit hemat energi':'badge-info', 'Optimalkan ruang':'badge-info', 'Expand kapasitas':'badge-warn', 'Pertahankan':'badge-up' }
const SEV_C = { Kritis:'var(--down)', Tinggi:'var(--warn)', Sedang:'var(--text-200)', Info:'var(--text-300)' }
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'

// AI & Analytics — Building: anomaly, insight,
// prediction, correlation dengan metrik BMS/energi. Data = SIMULASI.
const ENERGY_SERIES = [
  { t:'07:00', v:98 }, { t:'08:00', v:132 }, { t:'09:00', v:171 }, { t:'10:00', v:188 },
  { t:'11:00', v:196 }, { t:'12:00', v:210 }, { t:'13:00', v:224 }, { t:'14:00', v:241 },
  { t:'15:00', v:238 }, { t:'16:00', v:229 },
]
const ANOMALIES = [
  { id:'BAN-001', asset:'AHU-DC-01', metric:'temp.c',      baseline:'22,0°C', current:'27,8°C', delta:'+5,8°C', confidence:95, action:'Cek cooling DC' },
  { id:'BAN-002', asset:'ESC-01',    metric:'drive.fault', baseline:'none',   current:'E-042',  delta:'fault',  confidence:97, action:'WO-B-001 dibuat otomatis' },
  { id:'BAN-003', asset:'Chiller Plant', metric:'kw.total',baseline:'190 kW', current:'241 kW', delta:'+27%',   confidence:82, action:'Audit beban puncak' },
  { id:'BAN-004', asset:'Lantai 5 · Meeting', metric:'co2.ppm', baseline:'650 ppm', current:'1.080 ppm', delta:'+66%', confidence:84, action:'Tambah fresh air' },
  { id:'BAN-005', asset:'Basement B2', metric:'leak.sensor', baseline:'kering', current:'genangan', delta:'alarm', confidence:90, action:'Kirim teknisi' },
]
// Setiap insight mengutip metric dan formula sumbernya.
const SIM_INSIGHTS = [
  { icon:'🔮', type:'prediction',  title:'Prediksi risiko gagal chiller', body:'CHLR-01 diproyeksikan perlu servis dalam ± 3 minggu dari tren arus & suhu supply; kamera CAM-B1-01 mendeteksi korosi flensa pipa chilled water.', severity:'warning', ref:'Predictive Maintenance Engine · Building system health' },
  { icon:'🔗', type:'correlation', title:'Suhu ruang panel naik bersamaan lonjakan beban', body:'Kenaikan suhu Ruang Panel LVMDP berulang bersamaan lonjakan beban listrik sekitar 14:00 WIB.', severity:'warning', ref:'Meter energi EM-A-MAIN · sensor suhu ruang panel' },
  { icon:'🔗', type:'correlation', title:'Okupansi & beban energi', body:'Beban energi berkorelasi kuat dengan okupansi Lantai 3 & 5 — dasar demand control.', severity:'info', ref:'Space Utilization (FIN-L1-BLD-02) · Building Energy Cost (FIN-L1-BLD-01)' },
]
const TYPE_L = { prediction:'Prediction', correlation:'Correlation', pattern:'Insight' }

export default function BldAnalytics({ tenantId }) {
  const [fin, setFin] = useState(null)
  useEffect(() => { getFinanceSettings(tenantId).then(d => setFin(d || {})).catch(() => setFin({})) }, [tenantId])
  // Insight pola (zona konsisten vacant, pemborosan energi) diturunkan dari data yang
  // sama dengan Finansial & Rekomendasi, bukan teks tetap.
  const INSIGHTS = useMemo(() => {
    const f = computeBldFinance(tenantId, fin)
    const vac = Spaces.load(tenantId).filter(z => spaceStatus(z, tenantId) === 'vacant')
    const derived = [
      ...vac.map(z => ({ icon:'📊', type:'pattern', title:`Zona konsisten vacant: ${z.zone}`, body:`${utilText(z)} selama ${z.lowDays} hari berturut-turut (${z.usableM2} m² usable) — ${rp(Number(z.usableM2) * f.vacantRate)}/bulan.`, severity:'warning', ref:'Vacant Space Cost (FIN-L2-BLD-01) · Space Utilization (FIN-L1-BLD-02)' })),
      ...f.per.filter(p => p.waste > 0).map(p => ({ icon:'⚡', type:'pattern', title:`Pemborosan energi: ${p.building}`, body:`Energy Cost ${Math.round(100 * p.waste / p.baseline)}% di atas baseline — ${rp(p.waste)} pada periode berjalan.`, severity:'warning', ref:'Energy Waste vs Baseline (FIN-L2-BLD-02)' })),
    ]
    return [...derived, ...SIM_INSIGHTS]
  }, [tenantId, fin])
  const recs = useMemo(() => recommendations(tenantId, fin), [tenantId, fin])
  const predCount = INSIGHTS.filter(i => i.type === 'prediction').length
  const corrCount = INSIGHTS.filter(i => i.type === 'correlation').length
  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">AI &amp; Analytics — Building</h1>
          <div className="page-sub">Anomali, pola, prediksi, korelasi, dan rekomendasi untuk gedung</div>
        </div>
        <span style={{ fontSize:11.5, color:'var(--text-300)', display:'flex', alignItems:'center', gap:6 }}>
          Modul: <span className="badge badge-warn">Building</span>
        </span>
      </div>

      <div className="g4 mb-4">
        {[
          { label:'Anomali Terdeteksi', val:String(ANOMALIES.length), c:'c-down', color:'var(--down)' },
          { label:'Insight Aktif',      val:String(INSIGHTS.filter(i => i.type === 'pattern').length),   c:'c-up',   color:'var(--up)' },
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
          <div className="sect-lbl mb-1">Beban Listrik — Gedung A (kW · hari ini, simulasi)</div>
          <div style={{ fontSize:11, color:'var(--text-300)', marginBottom:12 }}>Beban puncak 14:00 WIB · threshold demand 220 kW</div>
          <ResponsiveContainer width="100%" height={150}>
            <LineChart data={ENERGY_SERIES}>
              <XAxis dataKey="t" tick={{ fontSize:9, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false}/>
              <YAxis domain={[0,260]} tick={{ fontSize:9, fill:'var(--text-300)' }} axisLine={false} tickLine={false} width={30}/>
              <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11, fontFamily:'var(--font-mono)' }} formatter={v => [`${v} kW`, 'Beban']}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
              <ReferenceLine y={220} stroke="var(--down)" strokeDasharray="4 3" label={{ value:'Demand', fill:'var(--down)', fontSize:9 }}/>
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
                  <div style={{ fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:3 }}>{TYPE_L[ins.type]} · sumber: {ins.ref}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

        <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
          <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Rekomendasi — bagian AI Insight (berbasis aturan)</span></div>
          {recs.some(r => r.held) && (
            <div style={{ margin:'12px 16px 0', padding:'10px 12px', border:'1px solid var(--down)', borderRadius:8, fontSize:12, color:'var(--down)', display:'flex', gap:8, alignItems:'flex-start' }}>
              <PauseCircle size={15} style={{ flexShrink:0, marginTop:1 }}/> Rekomendasi pengurangan biaya ditahan sampai compliance minimum sistem life-safety terpenuhi.
            </div>
          )}
          <div className="table-container"><table className="table dtable" style={{ marginTop:8 }}>
            <thead><tr><th>Aksi</th><th>Target</th><th>Alasan</th><th>Metric / formula sumber</th><th style={{ textAlign:'right' }}>Dampak (Rp/bln)</th><th>Prioritas</th><th>Status</th></tr></thead>
            <tbody>
              {recs.map((r, i) => (
                <tr key={i} style={{ opacity: r.held ? 0.6 : 1 }}>
                  <td><span className={`badge ${ACTION_C[r.action] || 'badge-info'}`} style={{ fontSize:9 }}>{r.action}</span></td>
                  <td style={{ fontSize:12, color:'var(--text-100)', fontWeight:500 }}>{r.target}</td>
                  <td style={{ fontSize:11.5, color:'var(--text-200)', maxWidth:340 }}>{r.why}</td>
                  <td style={{ fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{r.metric}</td>
                  <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11 }}>{r.impact ? jt(r.impact) : '—'}</td>
                  <td style={{ fontSize:11, fontWeight:600, color:SEV_C[r.sev] }}>{r.sev}</td>
                  <td style={{ fontSize:10.5, color: r.held ? 'var(--down)' : 'var(--up)', maxWidth:200 }}>{r.held ? r.heldNote : 'Siap ditindaklanjuti'}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div style={{ padding:'0 16px 10px' }}><SourceNote>aturan: compliance/PM life-safety bermasalah → Inspeksi (Kritis); health Buruk & usia ≥ 80% umur desain → Ganti, selain itu Perbaiki; zona vacant → Optimalkan ruang; Energy Cost di atas baseline → Retrofit; health Baik → Pertahankan. Tidak ada aksi otomatis — rekomendasi mengikuti Recommendation Object (PRD 16.2). Rule usulan (B-09).</SourceNote></div>
        </div>
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Anomali Sistem Gedung Terdeteksi</span></div>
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
