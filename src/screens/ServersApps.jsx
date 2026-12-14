import { useState, useEffect, Fragment } from 'react'
import { Server, RefreshCw, ChevronRight } from 'lucide-react'
import { ComposedChart, Area, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { Assets } from '../lib/api'

// ============================================================================
// Servers & Applications — tampilan MONITORING, bukan tempat mendaftar.
//
// Sumbernya Asset Registry: server = aset bertipe Server, aplikasi = aset
// bertipe Application. Dulu layar ini membaca tabel `servers` dan `apps`
// tersendiri, sehingga aset yang didaftarkan di Asset Registry tidak pernah
// muncul di sini. Identitas (nama, IP, site, OS) milik aset; yang ditambahkan
// layar ini hanya hasil pengukuran.
//
// Prototipe: angka pengukuran disimulasikan secara deterministik dari kode
// aset, supaya stabil antar-refresh. Di BE, nilainya dari polling SNMP
// (hrProcessorLoad, hrStorage) untuk server dan cek endpoint untuk aplikasi.
// ============================================================================

const HOURS = ['08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00']
const seedOf = (code) => [...String(code)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)
const rnd = (seed, i, lo, hi) => lo + ((Math.sin(seed + i * 12.9898) * 43758.5453) % 1 + 1) % 1 * (hi - lo)

// Pengukuran server. CPU mengikuti kolom util dari polling bila ada.
function measureServer(a) {
  const s = seedOf(a.id)
  const cpu = a.util != null ? Math.round(a.util) : Math.round(rnd(s, 1, 15, 80))
  const down = a.status === 'down'
  return {
    cpu: down ? 0 : cpu,
    mem: down ? 0 : Math.round(rnd(s, 2, 35, 90)),
    disk: Math.round(rnd(s, 3, 30, 88)),
    uptime: down ? '—' : `${Math.round(rnd(s, 4, 3, 180))} hari`,
    status: down ? 'down' : (cpu >= 90 ? 'warn' : 'up'),
    // CPU per jam hari ini — rata-rata hrProcessorLoad semua core dalam jam itu.
    hourly: HOURS.map((t, i) => down ? null : Math.max(2, Math.min(99, Math.round(cpu + rnd(s, 10 + i, -14, 14))))),
  }
}

// Pengukuran satu endpoint. RPS & error rate hanya ada bila aplikasi Web
// mengekspos metrics; cek TCP (Database) hanya memberi latency & ketersediaan.
function measureEndpoint(app, ep, i) {
  const s = seedOf(`${app.id}-${i}`)
  const latency = Math.round(rnd(s, 1, ep.kind === 'db' ? 2 : 40, ep.kind === 'db' ? 12 : 260))
  const hasMetrics = ep.kind === 'web' && app.app_metrics?.on
  const err = hasMetrics ? +rnd(s, 3, 0, 2.4).toFixed(2) : null
  return {
    target: ep.kind === 'db' ? `${ep.protocol || 'TCP'} ${ep.host}:${ep.port}` : `${ep.method || 'GET'} ${ep.url}`,
    latency,
    rps: hasMetrics ? Math.round(rnd(s, 2, 20, 900)) : null,
    err,
    status: latency > 200 || (err != null && err > 1) ? 'warn' : 'up',
  }
}

function Bar({ val, warn=75, crit=90 }) {
  const color = val>crit?'var(--down)':val>=warn?'var(--warn)':'var(--up)'
  return (
    <div style={{display:'flex',alignItems:'center',gap:8}}>
      <div style={{flex:1,height:5,background:'var(--bg-overlay)',borderRadius:3,overflow:'hidden'}}>
        <div style={{width:`${val}%`,height:'100%',background:color,borderRadius:3,transition:'width .4s ease'}}/>
      </div>
      <span style={{fontFamily:'var(--font-mono)',fontSize:11,color,minWidth:32,textAlign:'right'}}>{val}%</span>
    </div>
  )
}

const na = <span style={{color:'var(--text-300)',fontFamily:'var(--font-mono)',fontSize:11}} title="Metrics endpoint tidak dikonfigurasi">n/a</span>
const latColor = (ms) => ms > 200 ? 'var(--down)' : ms > 100 ? 'var(--warn)' : 'var(--up)'
const errColor = (e) => e > 1 ? 'var(--down)' : e > 0.1 ? 'var(--warn)' : 'var(--up)'

export default function ServersApps({ tenantId }) {
  const [tab, setTab]   = useState('servers')
  const [sel, setSel]   = useState(null)
  const [site, setSite] = useState('Semua')
  const [assets, setAssets] = useState(null)   // null = loading
  const [err, setErr]   = useState(null)
  const [openApp, setOpenApp] = useState(null)

  const load = () => {
    if (!tenantId) return
    setAssets(null); setErr(null)
    Assets.list(tenantId)
      .then(d => setAssets((d ?? []).map(a => ({ ...a, _uuid: a.id, id: a.code }))))
      .catch(e => setErr(e.message))
  }
  useEffect(() => { load() }, [tenantId])

  const all = assets ?? []
  const serverRows = all.filter(a => a.type === 'Server' && a.status !== 'decom').map(a => ({ ...a, ...measureServer(a) }))
  const appRows = all.filter(a => a.type === 'Application' && a.status !== 'decom').map(a => {
    const eps = (a.app_endpoints || []).map((ep, i) => measureEndpoint(a, ep, i))
    const rpsList = eps.map(e => e.rps).filter(v => v != null)
    const errEps = eps.filter(e => e.err != null)
    return {
      ...a, eps,
      latency: eps.length ? Math.max(...eps.map(e => e.latency)) : null,
      rps: rpsList.length ? rpsList.reduce((t, v) => t + v, 0) : null,
      // Error rate aplikasi = rata-rata tertimbang RPS, bukan rata-rata biasa:
      // endpoint sepi yang error tidak boleh menyamai endpoint utama yang error.
      err: errEps.length ? +(errEps.reduce((t, e) => t + e.err * e.rps, 0) / errEps.reduce((t, e) => t + e.rps, 0)).toFixed(2) : null,
      status: eps.some(e => e.status !== 'up') ? 'warn' : 'up',
    }
  })

  const sites = ['Semua', ...[...new Set(serverRows.map(s=>s.site).filter(Boolean))].sort()]
  const shownServers = serverRows.filter(s => site==='Semua' || s.site===site)
  const live = shownServers.filter(s => s.status !== 'down')

  // Grafik: per jam, rata-rata CPU seluruh server yang hidup pada filter site
  // aktif, ditambah CPU server tertinggi. Rata-rata saja menyembunyikan satu
  // server yang jenuh di tengah server lain yang santai.
  const cpuTrend = HOURS.map((t, i) => {
    const vals = live.map(s => s.hourly[i]).filter(v => v != null)
    return {
      t,
      avg: vals.length ? Math.round(vals.reduce((a, v) => a + v, 0) / vals.length) : null,
      max: vals.length ? Math.max(...vals) : null,
    }
  })

  const avgOf = (k) => live.length ? `${Math.round(live.reduce((n,s)=>n+(s[k]||0),0)/live.length)}%` : '—'

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Servers & Applications</h1>
          <div className="page-sub">
            {serverRows.filter(s=>s.status==='up').length}/{serverRows.length} server UP ·&nbsp;
            {appRows.filter(a=>a.status==='up').length}/{appRows.length} aplikasi sehat · sumber: Asset Registry
          </div>
        </div>
        <button className="btn btn-sm-outline" onClick={load}><RefreshCw size={13}/> Refresh</button>
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { label:'Server UP',  val:`${shownServers.filter(s=>s.status==='up').length}/${shownServers.length}`, c:'c-up', color:'var(--up)' },
          { label:'Warning',    val: shownServers.filter(s=>s.status==='warn').length, c:'c-warn', color:'var(--warn)' },
          { label:'CPU Avg',    val: avgOf('cpu'), c:'c-cyan', color:'var(--cyan)' },
          { label:'Memory Avg', val: avgOf('mem'), c:'c-warn', color:'var(--warn)' },
        ].map(k=>(
          <div key={k.label} className={`kpi ${k.c}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <Server size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {/* CPU hari ini */}
      <div className="card p-[15px] gap-0 mb-4">
        <div style={{display:'flex',alignItems:'baseline',justifyContent:'space-between',gap:10,flexWrap:'wrap',marginBottom:6}}>
          <div className="sect-lbl">CPU Server — Hari Ini{site !== 'Semua' ? ` · ${site}` : ''}</div>
          <span style={{fontSize:10.5,color:'var(--text-300)'}}>
            Rata-rata = jumlah CPU {live.length} server yang hidup ÷ {live.length} · per jam
          </span>
        </div>
        <ResponsiveContainer width="100%" height={140}>
          <ComposedChart data={cpuTrend}>
            <defs>
              <linearGradient id="cpuG" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#FFB800" stopOpacity={0.25}/>
                <stop offset="95%" stopColor="#FFB800" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <XAxis dataKey="t" tick={{fontSize:10,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false}/>
            <YAxis domain={[0,100]} tick={{fontSize:10,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false} width={28}/>
            <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11,fontFamily:'var(--font-mono)'}}
              formatter={(v, n) => [v == null ? '—' : `${v}%`, n === 'avg' ? 'Rata-rata' : 'Tertinggi']}/>
            <Legend formatter={n => n === 'avg' ? 'Rata-rata semua server' : 'Server tertinggi'} wrapperStyle={{fontSize:11}}/>
            <Area type="monotone" dataKey="avg" stroke="#FFB800" fill="url(#cpuG)" strokeWidth={2} dot={false} isAnimationActive={false}/>
            <Line type="monotone" dataKey="max" stroke="var(--down)" strokeDasharray="4 3" strokeWidth={1.5} dot={false} isAnimationActive={false}/>
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Tabs */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{display:'flex',alignItems:'center',gap:0,borderBottom:'1px solid var(--border-dim)',padding:'0 16px'}}>
          {[['servers',`Servers (${serverRows.length})`],['apps',`Applications (${appRows.length})`]].map(([v,l])=>(
            <button key={v} onClick={()=>setTab(v)} style={{
              padding:'11px 16px',background:'transparent',border:'none',
              borderBottom:tab===v?'2px solid var(--cyan)':'2px solid transparent',
              color:tab===v?'var(--cyan)':'var(--text-300)',
              cursor:'pointer',fontSize:12.5,fontFamily:'var(--font-mono)',transition:'all var(--t-fast)',marginBottom:-1,
            }}>{l}</button>
          ))}
          {tab==='servers' && (
            <div style={{marginLeft:'auto',display:'flex',gap:6,padding:'8px 0'}}>
              {sites.map(s=>(
                <button key={s} onClick={()=>setSite(s)} className={`btn ${site===s?'btn-sm-primary':'btn-sm-outline'}`}>{s==='Semua'?'All Sites':s}</button>
              ))}
            </div>
          )}
        </div>

        <div style={{overflowX:'auto'}}>
          {tab==='servers' ? (
            <div className="table-container"><table className="table dtable">
              <thead><tr>
                <th>Status</th><th>Server</th><th>Tipe Server</th><th>OS</th><th>Site</th>
                <th>CPU</th><th>Memory</th><th>Disk</th><th>Uptime</th>
              </tr></thead>
              <tbody>
                {assets === null && (
                  <tr><td colSpan={9} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>{err ? `Gagal memuat: ${err}` : 'Memuat data…'}</td></tr>
                )}
                {assets !== null && shownServers.length === 0 && (
                  <tr><td colSpan={9} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>Belum ada aset bertipe Server di Asset Registry.</td></tr>
                )}
                {shownServers.map(s=>(
                  <tr key={s._uuid} onClick={()=>setSel(sel?._uuid===s._uuid?null:s)} className={sel?._uuid===s._uuid?'selected':''} style={{cursor:'pointer'}}>
                    <td><span className={`dot ${s.status}`} style={{marginLeft:6}}/></td>
                    <td>
                      <div style={{fontWeight:500,color:'var(--text-100)'}}>{s.name}</div>
                      <div style={{fontSize:11,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>{s.id} · {s.ip}</div>
                    </td>
                    <td>{s.srv_role ? <span className="badge badge-cyan">{s.srv_role}</span> : <span style={{color:'var(--text-300)'}}>—</span>}</td>
                    <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{s.os || '—'}</td>
                    <td style={{color:'var(--text-200)'}}>{s.site}</td>
                    <td style={{minWidth:120}}><Bar val={s.cpu}/></td>
                    <td style={{minWidth:120}}><Bar val={s.mem}/></td>
                    <td style={{minWidth:120}}><Bar val={s.disk}/></td>
                    <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{s.uptime}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          ) : (
            <div className="table-container"><table className="table dtable">
              <thead><tr>
                <th style={{width:28}}></th><th>Status</th><th>Aplikasi</th><th>Tipe</th><th>Runtime</th><th>Endpoint</th>
                <th title="Latency endpoint terlambat">Latency</th><th title="Jumlah seluruh endpoint">RPS</th><th title="Rata-rata tertimbang RPS">Error Rate</th>
              </tr></thead>
              <tbody>
                {assets === null && (
                  <tr><td colSpan={9} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>{err ? `Gagal memuat: ${err}` : 'Memuat data…'}</td></tr>
                )}
                {assets !== null && appRows.length === 0 && (
                  <tr><td colSpan={9} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>Belum ada aset bertipe Application di Asset Registry.</td></tr>
                )}
                {appRows.map(a=>{
                  const open = openApp === a._uuid
                  return (
                    <Fragment key={a._uuid}>
                      <tr onClick={()=>setOpenApp(open ? null : a._uuid)} style={{cursor:'pointer'}} aria-expanded={open}>
                        <td><ChevronRight size={14} style={{color:'var(--text-300)',transform:open?'rotate(90deg)':'none',transition:'transform var(--t-fast)'}}/></td>
                        <td><span className={`dot ${a.status}`} style={{marginLeft:6}}/></td>
                        <td>
                          <div style={{fontWeight:500,color:'var(--text-100)'}}>{a.name}</div>
                          <div style={{fontSize:11,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>{a.id} · {a.site}</div>
                        </td>
                        <td><span className="badge badge-cyan">{a.app_subtype || '—'}</span></td>
                        <td><span style={{fontSize:11,background:'var(--bg-overlay)',padding:'2px 6px',borderRadius:4,fontFamily:'var(--font-mono)'}}>{a.app_runtime || '—'}</span></td>
                        <td className="mono" style={{fontSize:12}}>{a.eps.length}</td>
                        <td>{a.latency != null ? <span style={{fontFamily:'var(--font-mono)',fontSize:12,color:latColor(a.latency)}}>{a.latency} ms</span> : na}</td>
                        <td>{a.rps != null ? <span style={{fontFamily:'var(--font-mono)',fontSize:12}}>{a.rps.toLocaleString('id-ID')}</span> : na}</td>
                        <td>{a.err != null ? <span style={{fontFamily:'var(--font-mono)',fontSize:12,color:errColor(a.err)}}>{a.err}%</span> : na}</td>
                      </tr>
                      {open && (
                        <tr>
                          <td></td>
                          <td colSpan={8} style={{padding:'4px 12px 12px',background:'var(--bg-overlay)'}}>
                            <div className="table-container"><table className="table dtable" style={{background:'transparent'}}>
                              <thead><tr><th>Status</th><th>Endpoint</th><th>Latency</th><th>RPS</th><th>Error Rate</th></tr></thead>
                              <tbody>
                                {a.eps.map((e, i) => (
                                  <tr key={i}>
                                    <td><span className={`dot ${e.status}`} style={{marginLeft:6}}/></td>
                                    <td className="mono" style={{fontSize:11,color:'var(--cyan)',wordBreak:'break-all'}}>{e.target}</td>
                                    <td><span style={{fontFamily:'var(--font-mono)',fontSize:12,color:latColor(e.latency)}}>{e.latency} ms</span></td>
                                    <td>{e.rps != null ? <span style={{fontFamily:'var(--font-mono)',fontSize:12}}>{e.rps.toLocaleString('id-ID')}</span> : na}</td>
                                    <td>{e.err != null ? <span style={{fontFamily:'var(--font-mono)',fontSize:12,color:errColor(e.err)}}>{e.err}%</span> : na}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table></div>
                            {a.eps.some(e => e.rps == null) && (
                              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:6,lineHeight:1.5}}>
                                {a.app_subtype === 'Database'
                                  ? 'Cek TCP hanya mengukur latency dan ketersediaan port — RPS dan error rate tidak tersedia.'
                                  : 'RPS dan error rate muncul setelah metrics endpoint diisi di Asset Registry.'}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table></div>
          )}
        </div>
      </div>

      {/* Server detail slide-over */}
      {sel && (
        <div style={{position:'fixed',inset:0,zIndex:80}} onClick={()=>setSel(null)}>
          <div style={{
            position:'absolute',right:0,top:0,bottom:0,width:360,
            background:'var(--bg-elevated)',borderLeft:'1px solid var(--border-base)',
            animation:'slideRight .2s ease',padding:24,overflowY:'auto',
          }} onClick={e=>e.stopPropagation()}>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:16}}>
              <span className={`badge badge-${sel.status==='up'?'up':sel.status==='warn'?'warn':'critical'}`}>{sel.status.toUpperCase()}</span>
              <button className="btn btn-sm-ghost" onClick={()=>setSel(null)}>✕</button>
            </div>
            <div style={{fontSize:16,fontWeight:700,marginBottom:4}}>{sel.name}</div>
            <div style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--cyan)',marginBottom:20}}>{sel.id}</div>
            {[['IP Address',sel.ip],['OS',sel.os || '—'],['Site',sel.site],['Tipe Server',sel.srv_role || '—'],['Fisik / VM',sel.virt || '—'],['Uptime',sel.uptime]].map(([l,v])=>(
              <div key={l} style={{display:'flex',justifyContent:'space-between',padding:'9px 0',borderBottom:'1px solid var(--border-dim)'}}>
                <span style={{fontSize:12,color:'var(--text-300)'}}>{l}</span>
                <span style={{fontSize:12,color:'var(--text-100)',fontFamily:'var(--font-mono)'}}>{v}</span>
              </div>
            ))}
            <div style={{marginTop:16}}>
              <div className="sect-lbl mb-2">Resource Usage</div>
              {[['CPU',sel.cpu],['Memory',sel.mem],['Disk',sel.disk]].map(([l,v])=>(
                <div key={l} style={{marginBottom:12}}>
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:12,marginBottom:4}}>
                    <span style={{color:'var(--text-300)'}}>{l}</span>
                    <span style={{fontFamily:'var(--font-mono)',color:v>=90?'var(--down)':v>=80?'var(--warn)':'var(--up)'}}>{v}%</span>
                  </div>
                  <Bar val={v}/>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
