import { useState, useEffect } from 'react'
import { Clock, AlertTriangle, Users, TrendingUp, UserCheck } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'
import { getSeries, Queues, QueueSpikes, RetailRecos } from '../lib/api'

const queueFromDB = q => ({
  id:q.code, zone:q.zone, camera:q.camera, length:q.length, avgWait:q.avg_wait,
  maxWait:q.max_wait, sla:q.sla_target, score:q.score, status:q.status, served:q.served, abandoned:q.abandoned,
})
const spikeFromDB = s => ({ id:s.code, zone:s.zone, ts:s.ts, length:s.length, resolved:s.resolved })
const qRecoFromDB = r => ({ zone:r.zone, action:r.body, urgency:r.urgency })

const scoreColor = (s) => s > 70 ? 'var(--down)' : s > 40 ? 'var(--warn)' : 'var(--up)'
const statusBadge = { critical:<span className="badge badge-critical">KRITIS</span>, warn:<span className="badge badge-warn">PERINGATAN</span>, ok:<span className="badge badge-up">NORMAL</span> }

export default function LumoraQueue({ tenantId }) {
  const [tab, setTab] = useState('live')
  const [QUEUES, setQUEUES] = useState([])
  const [queueTrend, setQueueTrend] = useState([])
  const [RECOMMENDATIONS, setRECOMMENDATIONS] = useState([])
  const [SPIKE_HISTORY, setSPIKE_HISTORY] = useState([])

  useEffect(() => {
    if (!tenantId) return
    let active = true
    Promise.all([
      Queues.list(tenantId),
      getSeries(tenantId, 'lumora.queue.trend'),
      RetailRecos.list(tenantId),
      QueueSpikes.list(tenantId),
    ]).then(([queues, trend, recos, spikes]) => {
      if (!active) return
      setQUEUES((queues ?? []).map(queueFromDB))
      setQueueTrend(trend)
      setRECOMMENDATIONS((recos ?? []).filter(r => r.screen === 'queue').map(qRecoFromDB))
      setSPIKE_HISTORY((spikes ?? []).map(spikeFromDB))
    }).catch(()=>{})
    return () => { active = false }
  }, [tenantId])

  const critical = QUEUES.filter(q=>q.status==='critical').length
  const totalServed = QUEUES.reduce((s,q)=>s+q.served,0)
  const totalAbandoned = QUEUES.reduce((s,q)=>s+q.abandoned,0)
  const abandonRate = (totalServed+totalAbandoned) ? (totalAbandoned/(totalServed+totalAbandoned)*100).toFixed(1) : '0.0'

  return (
    <div className="esthink-theme">
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}>
            <span style={{fontSize:10,fontWeight:700,letterSpacing:'0.08em',background:'linear-gradient(90deg,#5821B6,#818CF8)',color:'#fff',padding:'2px 8px',borderRadius:4}}>ESTHINK</span>
            <span style={{fontSize:10,color:'var(--text-300)'}}>Retail & F&B</span>
          </div>
          <h1 className="page-title">Queue Monitor</h1>
          <div className="page-sub">{critical} antrean kritis · pemantauan panjang antrean kasir & layanan secara real-time</div>
        </div>
        {critical > 0 && (
          <div style={{display:'flex',alignItems:'center',gap:8,background:'var(--down-dim)',border:'1px solid rgba(220,38,38,.2)',borderRadius:'var(--radius)',padding:'8px 14px'}}>
            <AlertTriangle size={14} style={{color:'var(--down)'}}/>
            <span style={{fontSize:12.5,color:'var(--down)',fontWeight:500}}>{critical} antrian perlu tindakan segera</span>
          </div>
        )}
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { label:'Zona Antrian Aktif',  val:QUEUES.length,       c:'c-cyan', color:'var(--cyan)' },
          { label:'Status Kritis',       val:critical,            c:'c-down', color:'var(--down)' },
          { label:'Total Served',        val:totalServed,         c:'c-up',   color:'var(--up)' },
          { label:'Abandonment Rate',    val:`${abandonRate}%`,   c:'c-warn', color:'var(--warn)' },
        ].map(k=>(
          <div key={k.label} className={`kpi ${k.c}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <Clock size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1.2fr 1fr',gap:16,marginBottom:16}}>
        {/* Queue trend chart */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">Tren Panjang Antrian — Hari Ini (Top 3 Zona)</div>
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={queueTrend}>
              <XAxis dataKey="t" tick={{fontSize:9,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false}/>
              <YAxis tick={{fontSize:9,fill:'var(--text-300)'}} axisLine={false} tickLine={false} width={20}/>
              <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11}} formatter={v=>[`${v} orang`]}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
              <ReferenceLine y={10} stroke="var(--down)" strokeDasharray="4 3" label={{value:'Threshold',fill:'var(--down)',fontSize:9}}/>
              <Bar dataKey="q1" name="Checkout 1" fill="var(--down)"  radius={[2,2,0,0]} isAnimationActive={false}/>
              <Bar dataKey="q5" name="F&B Counter" fill="var(--warn)" radius={[2,2,0,0]} isAnimationActive={false}/>
              <Bar dataKey="q2" name="Kasir 2"     fill="var(--cyan)" radius={[2,2,0,0]} isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer>
          <div style={{display:'flex',gap:14,marginTop:6,justifyContent:'center'}}>
            {[['Checkout 1','var(--down)'],['F&B Counter','var(--warn)'],['Kasir 2','var(--cyan)']].map(([l,c])=>(
              <div key={l} style={{display:'flex',alignItems:'center',gap:5,fontSize:10.5}}>
                <div style={{width:10,height:10,background:c,borderRadius:2}}/><span style={{color:'var(--text-300)'}}>{l}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Staff recommendations */}
        <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
          <div style={{padding:'12px 16px 10px',borderBottom:'1px solid var(--border-dim)',display:'flex',alignItems:'center',gap:6}}>
            <UserCheck size={13} style={{color:'#5821B6'}}/>
            <span className="sect-lbl">Rekomendasi Staf AI</span>
          </div>
          <div style={{padding:'8px 0'}}>
            {RECOMMENDATIONS.map((r,i)=>(
              <div key={i} style={{padding:'10px 16px',borderBottom:i<RECOMMENDATIONS.length-1?'1px solid var(--border-dim)':'none'}}>
                <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:4}}>
                  <span style={{fontSize:12,fontWeight:600,color:'var(--text-100)'}}>{r.zone}</span>
                  {r.urgency==='critical' && <span className="badge badge-critical">Segera</span>}
                  {r.urgency==='warn'     && <span className="badge badge-warn">Perhatian</span>}
                  {r.urgency==='info'     && <span className="badge badge-cyan">Monitor</span>}
                </div>
                <div style={{fontSize:11.5,color:'var(--text-300)',lineHeight:1.5}}>{r.action}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{display:'flex',borderBottom:'1px solid var(--border-dim)',padding:'0 16px'}}>
          {[['live','Status Live'],['history','Riwayat Spike']].map(([v,l])=>(
            <button key={v} onClick={()=>setTab(v)} style={{
              padding:'11px 16px',background:'transparent',border:'none',
              borderBottom:tab===v?'2px solid #5821B6':'2px solid transparent',
              color:tab===v?'#818CF8':'var(--text-300)',
              cursor:'pointer',fontSize:12.5,fontFamily:'var(--font-mono)',marginBottom:-1,
            }}>{l}</button>
          ))}
        </div>

        {tab==='live' ? (
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Zona</th><th>Camera</th><th>Antrian</th><th>Avg Tunggu</th>
              <th>Max Tunggu</th><th>SLA</th><th>Bottleneck Score</th><th>Served</th><th>Abandoned</th><th>Status</th>
            </tr></thead>
            <tbody>
              {QUEUES.sort((a,b)=>b.score-a.score).map(q=>(
                <tr key={q.id}>
                  <td style={{fontWeight:500,color:'var(--text-100)'}}>{q.zone}</td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{q.camera}</td>
                  <td>
                    <span style={{fontFamily:'var(--font-mono)',fontSize:13,fontWeight:700,color:q.length>10?'var(--down)':q.length>5?'var(--warn)':'var(--up)'}}>{q.length}</span>
                    <span style={{fontSize:10,color:'var(--text-300)',marginLeft:3}}>orang</span>
                  </td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:q.status!=='ok'?'var(--down)':'var(--up)'}}>{q.avgWait}</td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:12}}>{q.maxWait}</td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--text-300)'}}>{q.sla}</td>
                  <td>
                    <div style={{display:'flex',alignItems:'center',gap:6}}>
                      <div style={{width:44,height:4,background:'var(--bg-overlay)',borderRadius:2,overflow:'hidden'}}>
                        <div style={{width:`${q.score}%`,height:'100%',background:scoreColor(q.score),borderRadius:2}}/>
                      </div>
                      <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:scoreColor(q.score)}}>{q.score}</span>
                    </div>
                  </td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--up)'}}>{q.served}</td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:q.abandoned>10?'var(--down)':'var(--text-200)'}}>{q.abandoned}</td>
                  <td>{statusBadge[q.status]}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : (
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>ID</th><th>Zona</th><th>Waktu Spike</th><th>Panjang Antrian</th><th>Status</th></tr></thead>
            <tbody>
              {SPIKE_HISTORY.map(h=>(
                <tr key={h.id}>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{h.id}</td>
                  <td style={{fontWeight:500,color:'var(--text-100)'}}>{h.zone}</td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--text-300)'}}>{h.ts} WIB</td>
                  <td><span style={{fontFamily:'var(--font-mono)',fontSize:12,fontWeight:700,color:'var(--down)'}}>{h.length} orang</span></td>
                  <td>{h.resolved ? <span className="badge badge-up">Resolved</span> : <span className="badge badge-critical">Active</span>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </div>
  )
}
