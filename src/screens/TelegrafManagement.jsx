import { useState, useEffect, useMemo } from 'react'
import { Radio, Plus, X, Server, ChevronRight, RefreshCw, Trash2, Copy, Check, Terminal, ShieldCheck, Loader2 } from 'lucide-react'
import { Assets, Sites } from '../lib/api'
import { loadAgents, addAgent, updateAgent, removeAgent, agentForAsset, AGENT_STATUS, newAgentToken, installScript } from '../lib/telegraf'
import { loadAssignments } from '../lib/groups'
import { useFocusTrap, onActivateKey } from '../lib/a11y'

const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', boxSizing:'border-box' }

export default function TelegrafManagement({ tenantId }) {
  const [agents, setAgents] = useState([])
  const [assets, setAssets] = useState([])
  const [probeAssign, setProbeAssign] = useState({})
  const [detail, setDetail] = useState(null)
  const [showAdd, setShowAdd] = useState(false)

  const refresh = () => {
    setAgents(loadAgents(tenantId))
    setProbeAssign(loadAssignments(tenantId, 'probe'))
  }
  useEffect(() => {
    if (!tenantId) return
    refresh()
    Assets.list(tenantId).then(setAssets).catch(()=>{})
  }, [tenantId])

  // Kelompokkan aset per probe agent (assignment eksplisit > field aset > default site).
  const assetsByAgent = useMemo(() => {
    const m = {}
    for (const a of assets) {
      const ag = agentForAsset(a, agents, probeAssign)
      if (!ag) continue
      ;(m[ag.id] ||= []).push(a)
    }
    return m
  }, [assets, agents, probeAssign])

  const totalPolled = Object.values(assetsByAgent).reduce((n, l) => n + l.length, 0)
  const onlineCount = agents.filter(a => a.status === 'online').length

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Agent Management</h1>
          <div className="page-sub">Kelola probe agent (berbasis Telegraf) & lihat config SNMP yang ter-generate dari Asset Registry</div>
        </div>
        <div style={{display:'flex',gap:8}}>
          <button className="btn btn-sm-outline" onClick={refresh}><RefreshCw size={13}/> Refresh</button>
          <button className="btn btn-sm-primary" onClick={()=>setShowAdd(true)}><Plus size={13}/> Tambah Probe Agent</button>
        </div>
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { label:'Probe Agent', val:`${onlineCount}/${agents.length}`, sub:'online', color:'var(--up)' },
          { label:'Total Aset Dipoll', val:totalPolled, sub:'via SNMP', color:'var(--cyan)' },
          { label:'Site Tercakup', val:new Set(agents.map(a=>a.site)).size, sub:'lokasi', color:'var(--text-100)' },
          { label:'Config Drift', val:agents.filter(a=>a.status!=='online').length, sub:'perlu reload', color:'var(--warn)' },
        ].map(k=>(
          <div key={k.label} className="kpi">
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <div className="kpi-sub">{k.sub}</div>
            <Radio size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{padding:'12px 16px 10px',borderBottom:'1px solid var(--border-dim)'}}><span className="sect-lbl">Probe Agent</span></div>
        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Nama</th><th>Site</th><th>Host</th><th>Status</th><th>Versi</th><th>Interval</th><th>Aset</th><th></th>
            </tr></thead>
            <tbody>
              {agents.length===0 && <tr><td colSpan={8} style={{textAlign:'center',padding:24,color:'var(--text-300)',fontSize:12}}>Belum ada probe agent.</td></tr>}
              {agents.map(ag=>{
                const st = AGENT_STATUS[ag.status] || AGENT_STATUS.online
                const count = (assetsByAgent[ag.id]||[]).length
                const open = () => setDetail(ag)
                return (
                  <tr key={ag.id} onClick={open} tabIndex={0} onKeyDown={onActivateKey(open)} style={{cursor:'pointer'}} aria-label={`Detail ${ag.name}`}>
                    <td><span className="mono" style={{fontSize:12,color:'var(--cyan)',fontWeight:600}}>{ag.name}</span></td>
                    <td style={{fontSize:12,color:'var(--text-200)'}}>{ag.site}</td>
                    <td><span className="mono" style={{fontSize:11,color:'var(--text-300)'}}>{ag.host}</span></td>
                    <td><span style={{display:'inline-flex',alignItems:'center',gap:6,fontSize:12,color:st.color}}>
                      <span style={{width:7,height:7,borderRadius:'50%',background:st.color}}/>{st.label}</span></td>
                    <td><span className="mono" style={{fontSize:11,color:'var(--text-300)'}}>{ag.version}</span></td>
                    <td><span className="mono" style={{fontSize:11,color:'var(--text-300)'}}>{ag.interval}</span></td>
                    <td><span style={{fontWeight:600,color:count?'var(--text-100)':'var(--text-300)'}}>{count}</span></td>
                    <td><ChevronRight size={15} style={{color:'var(--text-300)'}}/></td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
      </div>

      {detail && <AgentDetail tenantId={tenantId} agent={agents.find(a=>a.id===detail.id)||detail}
        assets={assetsByAgent[detail.id]||[]} onClose={()=>setDetail(null)} onChange={refresh}/>}
      {showAdd && <AgentForm tenantId={tenantId} onClose={()=>setShowAdd(false)} onDone={()=>{ refresh(); setShowAdd(false) }}/>}
    </div>
  )
}

function AgentDetail({ tenantId, agent, assets, onClose, onChange }) {
  const ref = useFocusTrap(true)
  const st = AGENT_STATUS[agent.status] || AGENT_STATUS.online
  const [copied, setCopied] = useState(null)     // 'token' | 'script'
  const [verifying, setVerifying] = useState(false)

  const script = installScript(agent)
  const copy = (text, which) => {
    navigator.clipboard?.writeText(text).then(()=>{ setCopied(which); setTimeout(()=>setCopied(null), 1500) }).catch(()=>{})
  }
  // Simulasi verifikasi pemasangan (BE cek agent sudah check-in via token) → online.
  const verify = () => {
    setVerifying(true)
    setTimeout(() => {
      updateAgent(tenantId, agent.id, { status:'online', version: agent.version || '1.30.2', last_seen:'baru saja' })
      setVerifying(false); onChange()
    }, 1300)
  }

  return (
    <>
      <div className="so-back" onClick={onClose}/>
      <div className="slide-over" role="dialog" aria-modal="true" aria-label="Detail probe agent" ref={ref} tabIndex={-1} style={{width:560}}>
        <div className="so-hdr">
          <div><h2 className="so-title">{agent.name}</h2>
            <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:2,display:'inline-flex',alignItems:'center',gap:6}}>
              <span style={{width:7,height:7,borderRadius:'50%',background:st.color}}/>{st.label} · {agent.site} · {agent.host}
            </div></div>
          <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={15}/></button>
        </div>
        <div className="so-body" style={{display:'flex',flexDirection:'column',gap:14}}>
          {/* Pendaftaran manual — muncul saat agent masih pending */}
          {agent.status === 'pending' && (
            <div style={{border:'1px solid var(--warn)', borderRadius:'var(--radius)', background:'var(--warn-dim)', padding:14, display:'flex', flexDirection:'column', gap:12}}>
              <div style={{display:'flex', alignItems:'center', gap:8}}>
                <ShieldCheck size={15} style={{color:'var(--warn)'}}/>
                <span style={{fontSize:13, fontWeight:600, color:'var(--text-100)'}}>Agent belum terpasang</span>
                <span className="badge badge-warn" style={{marginLeft:'auto', fontSize:9}}>Pending</span>
              </div>
              <div style={{fontSize:11.5, color:'var(--text-300)', lineHeight:1.5}}>
                Jalankan script di host agent untuk mendaftar otomatis. Verifikasi setelah agent check-in ke controller.
              </div>

              {/* Token */}
              <div>
                <div style={{fontSize:10.5, color:'var(--text-300)', marginBottom:5}}>Token Pendaftaran</div>
                <div style={{display:'flex', gap:6, alignItems:'center'}}>
                  <code style={{flex:1, fontFamily:'var(--font-mono)', fontSize:11.5, background:'var(--bg-base)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', color:'var(--cyan)', overflowX:'auto', whiteSpace:'nowrap'}}>{agent.token}</code>
                  <button className="btn btn-sm-ghost" onClick={()=>copy(agent.token,'token')}>{copied==='token' ? <><Check size={12}/> Tersalin</> : <><Copy size={12}/> Salin</>}</button>
                </div>
              </div>

              {/* Install script */}
              <div>
                <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:5}}>
                  <span style={{fontSize:10.5, color:'var(--text-300)', display:'inline-flex', alignItems:'center', gap:5}}><Terminal size={12}/> Script Install Manual</span>
                  <button className="btn btn-sm-ghost" onClick={()=>copy(script,'script')}>{copied==='script' ? <><Check size={12}/> Tersalin</> : <><Copy size={12}/> Salin</>}</button>
                </div>
                <pre style={{margin:0, background:'var(--bg-base)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'12px 14px', fontSize:10.5, lineHeight:1.6, fontFamily:'var(--font-mono)', color:'var(--text-200)', overflowX:'auto'}}>{script}</pre>
              </div>

              <button className="btn btn-sm-primary" onClick={verify} disabled={verifying} style={{alignSelf:'flex-start'}}>
                {verifying ? <><Loader2 size={13} style={{animation:'spin .9s linear infinite'}}/> Memverifikasi…</> : <><ShieldCheck size={13}/> Verifikasi Pemasangan</>}
              </button>
            </div>
          )}

          {/* Aset yang di-poll */}
          <div>
            <div className="sect-lbl mb-1">Aset yang Dipoll ({assets.length})</div>
            {assets.length===0 ? (
              <div style={{fontSize:12,color:'var(--text-300)',padding:'8px 0'}}>Belum ada aset ter-assign ke agent ini.</div>
            ) : (
              <div style={{display:'flex',flexDirection:'column',gap:4,maxHeight:150,overflowY:'auto'}}>
                {assets.map(a=>(
                  <div key={a.code} style={{display:'flex',alignItems:'center',gap:8,padding:'6px 10px',background:'var(--bg-overlay)',border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                    <Server size={13} style={{color:'var(--cyan)',flexShrink:0}}/>
                    <span style={{fontSize:12,color:'var(--text-100)',fontWeight:500}}>{a.name}</span>
                    <span className="mono" style={{fontSize:10.5,color:'var(--text-300)'}}>{a.ip}</span>
                    <span className="tag" style={{marginLeft:'auto',fontSize:9.5}}>{a.type}</span>
                    <span style={{fontSize:10,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>{a.snmp_version || 'v2c'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button className="btn btn-sm-ghost" onClick={()=>{ removeAgent(tenantId, agent.id); onChange(); onClose() }} style={{color:'var(--down)',alignSelf:'flex-start'}}>
            <Trash2 size={12}/> Hapus Agent
          </button>
        </div>
      </div>
    </>
  )
}

function AgentForm({ tenantId, onClose, onDone }) {
  const ref = useFocusTrap(true)
  const [f, setF] = useState({ name:'', site:'', host:'', version:'1.30.2', interval:'30s' })
  const [siteOpts, setSiteOpts] = useState([])   // dari Site Master (Settings ▸ Sites)
  useEffect(() => { Sites.list(tenantId).then(rows => setSiteOpts((rows || []).filter(s => s.active !== false).map(s => s.name))).catch(() => {}) }, [tenantId])
  const set = (k,v) => setF(p=>({...p,[k]:v}))
  // Agent baru selalu berstatus "pending" + token pendaftaran, sampai diverifikasi terpasang.
  const save = () => {
    if (!f.name.trim()) return
    addAgent(tenantId, { ...f, status:'pending', token: newAgentToken(), last_seen:'—' })
    onDone()
  }
  return (
    <>
      <div className="so-back" onClick={onClose}/>
      <div className="slide-over" role="dialog" aria-modal="true" aria-label="Tambah probe agent" ref={ref} tabIndex={-1}>
        <div className="so-hdr">
          <div><h2 className="so-title">Tambah Probe Agent</h2>
            <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:2}}>Agent dibuat dengan status <b>Pending</b>; verifikasi setelah script install dijalankan.</div></div>
          <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={15}/></button>
        </div>
        <div className="so-body" style={{display:'flex',flexDirection:'column',gap:12}}>
          <Fld label="Nama Agent"><input className="input" value={f.name} onChange={e=>set('name',e.target.value)} placeholder="mis. telegraf-jkt-02"/></Fld>
          <Fld label="Site / Lokasi (dari Site Master)"><select className="select w-full" value={f.site} onChange={e=>set('site',e.target.value)} style={{ cursor:'pointer' }}>
            <option value="">— Pilih site —</option>
            {siteOpts.map(s=><option key={s}>{s}</option>)}
          </select></Fld>
          <Fld label="Host / IP Collector"><input className="input" value={f.host} onChange={e=>set('host',e.target.value)} placeholder="mis. 10.0.100.6"/></Fld>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
            <Fld label="Versi Telegraf"><input className="input" value={f.version} onChange={e=>set('version',e.target.value)}/></Fld>
            <Fld label="Interval Polling"><input className="input" value={f.interval} onChange={e=>set('interval',e.target.value)} placeholder="30s"/></Fld>
          </div>
          <button className="btn btn-primary" onClick={save}><Plus size={14}/> Simpan Agent</button>
        </div>
      </div>
    </>
  )
}

function Fld({ label, children }) {
  return <label style={{display:'flex',flexDirection:'column',gap:5}}><span style={{fontSize:11,color:'var(--text-300)'}}>{label}</span>{children}</label>
}
