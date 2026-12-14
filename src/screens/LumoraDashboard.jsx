import { useState, useEffect } from 'react'
import { Users, TrendingUp, Clock, AlertTriangle, ShoppingBag, Zap } from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, FunnelChart, Funnel, LabelList } from 'recharts'
import { getSeries, RetailAlerts } from '../lib/api'

const alertFromDB = a => ({ id:a.code, zone:a.zone, type:a.type, detail:a.detail, ts:a.ts, sev:a.severity })

const SITES = ['Mall Kelapa Gading — Toko Utama', 'Plaza Senayan — Outlet B2', 'Lippo Mall Puri — Gerai F&B']

export default function LumoraDashboard({ tenantId }) {
  const [site, setSite] = useState(SITES[0])
  const [siteOpen, setSiteOpen] = useState(false)

  const [hourlyVisitors, setHourlyVisitors] = useState([])
  const [funnelData, setFunnelData] = useState([])
  const [TOP_ZONES, setTopZones] = useState([])
  const [ACTIVE_ALERTS, setActiveAlerts] = useState([])

  useEffect(() => {
    if (!tenantId) return
    Promise.all([
      getSeries(tenantId, 'lumora.hourly'),
      getSeries(tenantId, 'lumora.funnel'),
      getSeries(tenantId, 'lumora.topzones'),
      RetailAlerts.list(tenantId),
    ]).then(([hourly, funnel, zones, alerts]) => {
      setHourlyVisitors(hourly)
      setFunnelData(funnel)
      setTopZones(zones)
      setActiveAlerts((alerts ?? []).map(alertFromDB))
    }).catch(()=>{})
  }, [tenantId])

  const totalVisitors = 1842
  const conversion    = '15.6%'
  const avgDwell      = '5m 48s'

  return (
    <div className="esthink-theme">
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}>
            <span style={{
              fontSize:10,fontWeight:700,letterSpacing:'0.08em',
              background:'linear-gradient(90deg,#5821B6,#818CF8)',
              color:'#fff',padding:'2px 8px',borderRadius:4,
            }}>ESTHINK</span>
            <span style={{fontSize:10,color:'var(--text-300)'}}>Retail & F&B</span>
          </div>
          <h1 className="page-title">BI Management Dashboard</h1>
          <div className="page-sub">Analitik jumlah pengunjung & tingkat konversi toko secara real-time</div>
        </div>
        {/* Site selector */}
        <div style={{position:'relative'}} onClick={e=>e.stopPropagation()}>
          <button className="btn btn-sm-outline" onClick={()=>setSiteOpen(o=>!o)} style={{minWidth:260,justifyContent:'space-between'}}>
            <span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',maxWidth:220}}>{site}</span>
            <span style={{marginLeft:4}}>▾</span>
          </button>
          {siteOpen && (
            <div style={{position:'absolute',top:'calc(100% + 6px)',right:0,background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',minWidth:280,zIndex:50,boxShadow:'var(--shadow-md)'}}>
              {SITES.map(s=>(
                <div key={s} onClick={()=>{setSite(s);setSiteOpen(false)}} style={{padding:'9px 14px',fontSize:12,cursor:'pointer',color:s===site?'var(--cyan)':'var(--text-200)',background:s===site?'var(--cyan-dim)':'transparent'}}>
                  {s}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { label:'Pengunjung Hari Ini', val:totalVisitors.toLocaleString('id-ID'), sub:'+12% vs kemarin', c:'c-cyan',  color:'var(--cyan)' },
          { label:'Conversion Rate',     val:conversion,    sub:'vs baseline 14.2%',   c:'c-up',   color:'var(--up)' },
          { label:'Avg Dwell Time',      val:avgDwell,      sub:'vs target 5m 00s',    c:'c-warn', color:'var(--warn)' },
          { label:'Status Antrian',      val:'1 SPIKE',     sub:'Checkout 1 kritis',   c:'c-down', color:'var(--down)' },
        ].map(k=>(
          <div key={k.label} className={`kpi ${k.c}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color,fontSize:k.val.length>6?18:24}}>{k.val}</div>
            <div style={{fontSize:10,color:'var(--text-300)',marginTop:2}}>{k.sub}</div>
            <Users size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {/* Active alerts */}
      {ACTIVE_ALERTS.length > 0 && (
        <div style={{marginBottom:16,display:'flex',flexDirection:'column',gap:6}}>
          {ACTIVE_ALERTS.map(a=>(
            <div key={a.id} style={{
              display:'flex',alignItems:'center',gap:12,padding:'10px 16px',
              background:a.sev==='critical'?'var(--down-dim)':'var(--warn-dim)',
              border:`1px solid ${a.sev==='critical'?'rgba(220,38,38,.2)':'rgba(245,158,11,.2)'}`,
              borderRadius:'var(--radius)',
            }}>
              <AlertTriangle size={14} style={{color:a.sev==='critical'?'var(--down)':'var(--warn)',flexShrink:0}}/>
              <div style={{flex:1}}>
                <span style={{fontSize:12.5,fontWeight:600,color:'var(--text-100)'}}>{a.zone}</span>
                <span style={{fontSize:11,fontFamily:'var(--font-mono)',color:a.sev==='critical'?'var(--down)':'var(--warn)',marginLeft:8}}>{a.type}</span>
                <span style={{fontSize:11.5,color:'var(--text-200)',marginLeft:12}}>{a.detail}</span>
              </div>
              <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{a.ts}</span>
              <button className="btn btn-sm-outline" disabled title="Belum aktif — fase implementasi" style={{fontSize:11, opacity:.5, cursor:'not-allowed'}}>Acknowledge</button>
            </div>
          ))}
        </div>
      )}

      <div style={{display:'grid',gridTemplateColumns:'1.4fr 1fr',gap:16,marginBottom:16}}>
        {/* Hourly trend */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">Tren Pengunjung — Hari Ini per Jam</div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={hourlyVisitors}>
              <defs>
                <linearGradient id="visG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#5821B6" stopOpacity={0.35}/>
                  <stop offset="95%" stopColor="#5821B6" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <XAxis dataKey="t" tick={{fontSize:9,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false}/>
              <YAxis tick={{fontSize:9,fill:'var(--text-300)'}} axisLine={false} tickLine={false} width={28}/>
              <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11}} formatter={v=>[`${v} orang`,'Pengunjung']}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
              <Area type="monotone" dataKey="v" stroke="#5821B6" fill="url(#visG)" strokeWidth={2} dot={false} isAnimationActive={false}/>
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Conversion Funnel */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">Conversion Funnel — Hari Ini</div>
          <div style={{display:'flex',flexDirection:'column',gap:8,marginTop:8}}>
            {funnelData.map((f,i)=>{
              const pct = funnelData[0]?.value ? Math.round(f.value / funnelData[0].value * 100) : 0
              const dropPct = i > 0 ? Math.round((1 - f.value/funnelData[i-1].value)*100) : null
              return (
                <div key={f.name}>
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:11.5,marginBottom:4}}>
                    <span style={{color:'var(--text-200)',fontWeight:500}}>{f.name}</span>
                    <div style={{display:'flex',gap:10,alignItems:'center'}}>
                      {dropPct && <span style={{fontSize:10,color:'var(--down)'}}>▼ {dropPct}% drop</span>}
                      <span style={{fontFamily:'var(--font-mono)',color:'var(--text-100)',fontWeight:600}}>{f.value.toLocaleString('id-ID')}</span>
                    </div>
                  </div>
                  <div style={{height:8,background:'var(--bg-overlay)',borderRadius:4,overflow:'hidden'}}>
                    <div style={{width:`${pct}%`,height:'100%',background:f.fill,borderRadius:4,transition:'width .4s'}}/>
                  </div>
                </div>
              )
            })}
          </div>
          <div style={{marginTop:12,padding:'8px 12px',background:'var(--bg-overlay)',borderRadius:6,fontSize:11.5}}>
            <span style={{color:'var(--text-300)'}}>Conversion rate: </span>
            <span style={{color:'var(--up)',fontWeight:700,fontFamily:'var(--font-mono)'}}>{conversion}</span>
            <span style={{color:'var(--text-300)',marginLeft:16}}>Revenue: </span>
            <span style={{color:'var(--cyan)',fontWeight:700}}>Rp 69.2jt</span>
          </div>
        </div>
      </div>

      {/* Top Zones table */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{padding:'12px 16px 10px',borderBottom:'1px solid var(--border-dim)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <span className="sect-lbl">Performa per Zona — Hari Ini</span>
          <span style={{fontSize:11,color:'var(--text-300)'}}>Update terakhir: 14:24 WIB</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr>
            <th>Zona</th><th>Pengunjung</th><th>Avg Dwell</th>
            <th>Conversion</th><th>Revenue</th><th>Status</th>
          </tr></thead>
          <tbody>
            {TOP_ZONES.map(z=>(
              <tr key={z.zone}>
                <td style={{fontWeight:500,color:'var(--text-100)'}}>{z.zone}</td>
                <td style={{fontFamily:'var(--font-mono)',fontSize:12}}>{z.visitors}</td>
                <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--warn)'}}>{z.dwell}</td>
                <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:parseFloat(z.conv)>30?'var(--up)':'var(--text-100)'}}>{z.conv}</td>
                <td style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--cyan)'}}>{z.revenue}</td>
                <td>
                  {z.status==='queue'  && <span className="badge badge-critical">Antrian</span>}
                  {z.status==='normal' && <span className="badge badge-up">Normal</span>}
                  {z.status==='low'    && <span className="badge badge-warn">Traffic Rendah</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  )
}
