import { useState, useEffect } from 'react'
import { MapPin, Layers, Clock, Users } from 'lucide-react'
import { Zones, ZoneMetrics } from '../lib/api'
import { onActivateKey } from '../lib/a11y'

// Heatmap zone = geometry (zones) joined with its metrics (zone_metrics) by code.
const zoneFromDB = (z, m) => ({
  id:z.code, name:z.name, type:z.type,
  x:Number(z.x), y:Number(z.y), w:Number(z.w), h:Number(z.h),
  visitors: m?.visitors ?? 0, dwell: m?.dwell_sec ?? 0, density: m?.density_pct ?? 0,
})

const PERIODS = ['Hari Ini', 'Kemarin', 'Minggu Ini', '30 Hari Terakhir']
const METRICS = ['Pengunjung', 'Dwell Time', 'Kepadatan']

const ZONE_TYPE_LABEL = { entrance:'Entrance', display:'Display', fnb:'F&B', service:'Layanan', checkout:'Checkout' }

const densityColor = (d, metric) => {
  if (metric === 'Dwell Time') {
    return d > 600 ? 'rgba(245,158,11,0.65)' : d > 300 ? 'rgba(245,158,11,0.35)' : 'rgba(245,158,11,0.12)'
  }
  if (metric === 'Pengunjung') {
    const pct = Math.min(d, 100)
    return pct > 70 ? 'rgba(88,33,182,0.65)' : pct > 40 ? 'rgba(88,33,182,0.35)' : 'rgba(88,33,182,0.12)'
  }
  // Kepadatan
  return d > 70 ? 'rgba(220,38,38,0.65)' : d > 40 ? 'rgba(220,38,38,0.35)' : 'rgba(220,38,38,0.12)'
}

const fmtMetric = (z, metric) => {
  if (metric === 'Pengunjung') return `${z.visitors} org`
  if (metric === 'Dwell Time') return `${Math.floor(z.dwell/60)}m ${z.dwell%60}s`
  return `${z.density}%`
}

export default function LumoraHeatmap({ tenantId }) {
  const [period, setPeriod] = useState('Hari Ini')
  const [metric, setMetric] = useState('Pengunjung')
  const [sel, setSel] = useState(null)
  const [ZONES, setZones] = useState([])

  useEffect(() => {
    if (!tenantId) return
    Promise.all([Zones.list(tenantId), ZoneMetrics.list(tenantId)]).then(([zones, metrics]) => {
      const m = Object.fromEntries((metrics ?? []).map(x => [x.zone_code, x]))
      setZones((zones ?? []).map(z => zoneFromDB(z, m[z.code])))
    }).catch(()=>{})
  }, [tenantId])

  const totalVisitors = ZONES.reduce((s,z)=>s+z.visitors,0)
  const avgDwell = ZONES.length ? Math.round(ZONES.reduce((s,z)=>s+z.dwell,0)/ZONES.length) : 0
  const hotZone = ZONES.length ? [...ZONES].sort((a,b)=>b.density-a.density)[0] : null

  return (
    <div className="esthink-theme">
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}>
            <span style={{fontSize:10,fontWeight:700,letterSpacing:'0.08em',background:'linear-gradient(90deg,#5821B6,#818CF8)',color:'#fff',padding:'2px 8px',borderRadius:4}}>ESTHINK</span>
            <span style={{fontSize:10,color:'var(--text-300)'}}>Retail & F&B</span>
          </div>
          <h1 className="page-title">Heatmap & Footfall</h1>
          <div className="page-sub">Visualisasi kepadatan pengunjung per zona — {period}</div>
        </div>
        <div style={{display:'flex',gap:8}}>
          {PERIODS.map(p=>(
            <button key={p} onClick={()=>setPeriod(p)} className={`btn ${period===p?'btn-sm-primary':'btn-sm-outline'}`}>{p}</button>
          ))}
        </div>
      </div>

      {/* KPI */}
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:16}}>
        {[
          { label:'Total Pengunjung', val:totalVisitors.toLocaleString('id-ID'), color:'#818CF8' },
          { label:'Zona Terpanas',    val:hotZone?.name ?? '—',  color:'var(--down)', small:true },
          { label:'Rata-rata Dwell',  val:`${Math.floor(avgDwell/60)}m ${avgDwell%60}s`, color:'var(--warn)' },
          { label:'Zona Aktif',       val:ZONES.length,  color:'var(--cyan)' },
        ].map(k=>(
          <div key={k.label} className="card p-[15px] gap-0" style={{padding:'12px 16px'}}>
            <div style={{fontSize:10.5,color:'var(--text-300)',marginBottom:4,textTransform:'uppercase',letterSpacing:'.04em'}}>{k.label}</div>
            <div style={{fontSize:k.small?14:20,fontWeight:700,color:k.color,fontFamily:'var(--font-mono)'}}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Metric selector */}
      <div style={{display:'flex',gap:8,marginBottom:14,alignItems:'center'}}>
        <Layers size={13} style={{color:'var(--text-300)'}}/>
        <span style={{fontSize:11.5,color:'var(--text-300)'}}>Metrik overlay:</span>
        {METRICS.map(m=>(
          <button key={m} onClick={()=>setMetric(m)} className={`btn ${metric===m?'btn-sm-primary':'btn-sm-outline'}`}>{m}</button>
        ))}
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1.5fr 1fr',gap:16}}>
        {/* Floor plan heatmap */}
        <div className="card p-[15px] gap-0" style={{padding:16}}>
          <div className="sect-lbl mb-3" style={{display:'flex',justifyContent:'space-between'}}>
            <span>Floor Plan — Mall Kelapa Gading</span>
            <span style={{fontSize:10.5,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>Skala 1:200</span>
          </div>
          <div style={{
            position:'relative',width:'100%',paddingBottom:'70%',
            background:'#1E1B4B',borderRadius:8,border:'1px solid #2A2660',overflow:'hidden',
          }}>
            {/* Floor plan background lines */}
            <svg style={{position:'absolute',inset:0,width:'100%',height:'100%'}} viewBox="0 0 100 100" preserveAspectRatio="none">
              {/* Outer walls */}
              <rect x="8" y="8" width="86" height="88" rx="1" fill="none" stroke="var(--border-base)" strokeWidth="0.5"/>
              {/* Internal dividers */}
              <line x1="52" y1="8" x2="52" y2="65" stroke="var(--border-dim)" strokeWidth="0.3"/>
              <line x1="8" y1="65" x2="94" y2="65" stroke="var(--border-dim)" strokeWidth="0.3"/>
              <line x1="80" y1="30" x2="80" y2="65" stroke="var(--border-dim)" strokeWidth="0.3"/>
              <line x1="8" y1="30" x2="94" y2="30" stroke="var(--border-dim)" strokeWidth="0.3"/>
              {/* Label: floor */}
              <text x="44" y="5.5" textAnchor="middle" fontSize="3" fill="rgba(255,255,255,.45)" fontFamily="monospace">LANTAI 1 — DENAH ZONA</text>
            </svg>

            {/* Zone overlays */}
            {ZONES.map(z=>(
              <div
                key={z.id}
                onClick={()=>setSel(sel?.id===z.id?null:z)}
                role="button"
                tabIndex={0}
                onKeyDown={onActivateKey(()=>setSel(sel?.id===z.id?null:z))}
                aria-label={`Pilih zona ${z.name}`}
                style={{
                  position:'absolute',
                  left:`${z.x}%`, top:`${z.y}%`,
                  width:`${z.w}%`, height:`${z.h}%`,
                  background:densityColor(metric==='Pengunjung'?z.visitors/10:metric==='Dwell Time'?z.dwell:z.density, metric),
                  border:`1px solid ${sel?.id===z.id?'#818CF8':'rgba(255,255,255,.15)'}`,
                  borderRadius:3,cursor:'pointer',
                  transition:'all .2s',
                  boxShadow:sel?.id===z.id?'0 0 0 2px #5821B6':'none',
                  display:'flex',alignItems:'center',justifyContent:'center',flexDirection:'column',gap:1,
                }}
              >
                <span style={{fontSize:`${Math.min(z.w, z.h)*0.18}px`,color:'rgba(255,255,255,.9)',fontWeight:600,textAlign:'center',lineHeight:1.2,padding:'0 2px',wordBreak:'break-word'}}>{z.name}</span>
                <span style={{fontSize:`${Math.min(z.w, z.h)*0.15}px`,color:'rgba(255,255,255,.7)',fontFamily:'monospace'}}>{fmtMetric(z,metric)}</span>
              </div>
            ))}

            {/* Legend */}
            <div style={{position:'absolute',bottom:8,left:8,display:'flex',gap:8,alignItems:'center'}}>
              {[['Rendah','rgba(88,33,182,0.12)'],['Sedang','rgba(88,33,182,0.35)'],['Tinggi','rgba(88,33,182,0.65)']].map(([l,c])=>(
                <div key={l} style={{display:'flex',alignItems:'center',gap:4}}>
                  <div style={{width:12,height:8,background:c,border:'1px solid rgba(255,255,255,.2)',borderRadius:2}}/>
                  <span style={{fontSize:8,color:'rgba(255,255,255,.6)'}}>{l}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Zone list or detail */}
        <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
          {!sel ? (
            <>
              <div style={{padding:'12px 16px',borderBottom:'1px solid var(--border-dim)'}}>
                <span className="sect-lbl">Ranking Zona — {metric}</span>
              </div>
              <div style={{overflowY:'auto',maxHeight:400}}>
                {[...ZONES].sort((a,b)=>{
                  if(metric==='Pengunjung') return b.visitors-a.visitors
                  if(metric==='Dwell Time') return b.dwell-a.dwell
                  return b.density-a.density
                }).map((z,i)=>(
                  <div key={z.id} onClick={()=>setSel(z)} role="button" tabIndex={0} onKeyDown={onActivateKey(()=>setSel(z))} aria-label={`Pilih zona ${z.name}`} style={{
                    padding:'10px 16px',borderBottom:'1px solid var(--border-dim)',
                    cursor:'pointer',display:'flex',alignItems:'center',gap:10,
                  }}>
                    <div style={{
                      width:20,height:20,borderRadius:'50%',flexShrink:0,
                      background:i===0?'#5821B6':i===1?'rgba(88,33,182,.5)':'var(--bg-overlay)',
                      display:'flex',alignItems:'center',justifyContent:'center',
                      fontSize:10,fontWeight:700,color:i<2?'#fff':'var(--text-100)',
                    }}>{i+1}</div>
                    <div style={{flex:1}}>
                      <div style={{fontSize:12.5,color:'var(--text-100)',fontWeight:500}}>{z.name}</div>
                      <div style={{fontSize:11,color:'var(--text-300)'}}>
                        {ZONE_TYPE_LABEL[z.type]} · {z.id}
                      </div>
                    </div>
                    <div style={{textAlign:'right'}}>
                      <div style={{fontFamily:'var(--font-mono)',fontSize:13,fontWeight:700,color:'#818CF8'}}>{fmtMetric(z,metric)}</div>
                      <div style={{fontSize:10,color:'var(--text-300)'}}>kepadatan {z.density}%</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div style={{padding:'12px 16px',borderBottom:'1px solid var(--border-dim)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                <span className="sect-lbl">{sel.name}</span>
                <button className="btn btn-sm-ghost" onClick={()=>setSel(null)}>✕</button>
              </div>
              <div style={{padding:16}}>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:16}}>
                  {[
                    ['Tipe', ZONE_TYPE_LABEL[sel.type]],
                    ['Zone ID', sel.id],
                    ['Pengunjung', `${sel.visitors} orang`],
                    ['Avg Dwell', `${Math.floor(sel.dwell/60)}m ${sel.dwell%60}s`],
                    ['Kepadatan', `${sel.density}%`],
                    ['Kapasitas', `${Math.round(sel.density*50/100)}/50 org`],
                  ].map(([l,v])=>(
                    <div key={l} style={{background:'var(--bg-overlay)',borderRadius:6,padding:'8px 10px'}}>
                      <div style={{fontSize:10,color:'var(--text-300)',marginBottom:2}}>{l}</div>
                      <div style={{fontSize:12.5,fontFamily:'var(--font-mono)',color:'var(--text-100)',fontWeight:500}}>{v}</div>
                    </div>
                  ))}
                </div>
                {/* Density bar */}
                <div style={{marginTop:4}}>
                  <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:6}}>Tingkat Kepadatan</div>
                  <div style={{height:10,background:'var(--bg-overlay)',borderRadius:5,overflow:'hidden'}}>
                    <div style={{
                      width:`${sel.density}%`,height:'100%',borderRadius:5,
                      background:sel.density>70?'var(--down)':sel.density>40?'#5821B6':'var(--up)',
                    }}/>
                  </div>
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:10,color:'var(--text-300)',marginTop:3}}>
                    <span>0%</span><span style={{color:'#818CF8',fontWeight:700}}>{sel.density}%</span><span>100%</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
