import { useState, useEffect, useId, cloneElement } from 'react'
import { Cog, Plus, X, Edit2, Trash2, Search, Check } from 'lucide-react'
import { loadMachines, addMachine, updateMachine, removeMachine, MACHINE_STATE_KEYS, STATE_SOURCES, machineStateBadge } from '../lib/machines'
import ConnectorRegistry from '../components/ConnectorRegistry'
import { profilesForDomain } from '../lib/deviceProfiles'
import { agentSites } from '../lib/telegraf'
import LocHierarchyField from '../components/LocHierarchyField'

// ── Manufacturing · Machine Registry (CRUD) ──────────
const CRITS = ['Tinggi', 'Sedang', 'Rendah']
const MAINTS = ['PM', 'CBM', 'Corrective', 'Inspeksi']
const CONNS = ['OPC-UA', 'Modbus TCP', 'MQTT', 'File/SFTP', '—']
const critC = { Tinggi:'var(--down)', Sedang:'var(--warn)', Rendah:'var(--text-300)' }
const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const EMPTY = { code:'', name:'', cap:'', cycle:'', crit:'Sedang', age:'', maint:'PM', conn:'—', state:'RUNNING', stateSource:'Manual (operator)', site:'', hier_site:'', loc_node:'', profileId:'' }

const Field = ({ label, children }) => {
  const id = useId()
  return (
    <label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {cloneElement(children, { id })}
    </label>
  )
}

export default function MfgMachines({ tenantId }) {
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [siteOpts, setSiteOpts] = useState([])   // sites dari Agent Management

  useEffect(() => { setRows(loadMachines(tenantId)); setSiteOpts(agentSites(tenantId)) }, [tenantId])
  const profiles = profilesForDomain(tenantId, 'mfg')
  const profOf = (id) => profiles.find(p => p.id === id)
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  // Pilih profile → warisi protocol dari template (parameter koneksi tetap per-asset).
  const pickProfile = (id) => setForm(f => ({ ...f, profileId:id, conn: profOf(id)?.protocol || f.conn }))

  const openAdd = () => { setEditing(null); setForm(EMPTY); setSiteOpts(agentSites(tenantId)); setShowForm(true) }
  const openEdit = (m) => { setEditing(m); setSiteOpts(agentSites(tenantId)); setForm({ code:m.code, name:m.name, cap:m.cap, cycle:m.cycle, crit:m.crit, age:m.age, maint:m.maint, conn:m.conn, state:m.state, stateSource:m.stateSource || 'Manual (operator)', site:m.site || '', hier_site:m.hier_site || '', loc_node:m.loc_node || '', profileId:m.profileId || '' }); setShowForm(true) }
  const save = () => {
    if (!form.code.trim() || !form.name.trim()) return
    setRows(editing ? updateMachine(tenantId, editing.id, form) : addMachine(tenantId, form))
    setShowForm(false)
  }
  const del = (m) => setRows(removeMachine(tenantId, m.id))

  const filtered = rows.filter(m => !search || `${m.code} ${m.name}`.toLowerCase().includes(search.toLowerCase()))
  const kpi = [
    { label:'Total Mesin', val:rows.length, color:'var(--text-100)' },
    { label:'Running', val:rows.filter(m => m.state === 'RUNNING').length, color:'var(--up)' },
    { label:'Breakdown', val:rows.filter(m => m.state === 'BREAKDOWN').length, color:'var(--down)' },
    { label:'Maintenance', val:rows.filter(m => m.state === 'MAINTENANCE').length, color:'var(--info)' },
  ]

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Manufacturing · Machine Registry</h1>
          <div className="page-sub">Registry mesin — CRUD identitas · kapasitas · siklus · criticality · lifecycle · connector</div>
        </div>
        <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Tambah Mesin</button>
      </div>

      {/* KPI (derived) */}
      <div className="g4 mb-4">
        {kpi.map(k => (
          <div key={k.label} className="kpi">
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{ color:k.color }}>{k.val}</div>
            <Cog size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {/* Registry table (CRUD) */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center' }}>
          <Search size={13} style={{ color:'var(--text-300)' }}/>
          <input className="input" aria-label="Cari mesin" placeholder="Cari kode / nama mesin..." value={search} onChange={e => setSearch(e.target.value)} style={{ width:240, padding:'5px 10px', fontSize:12 }}/>
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{filtered.length} mesin</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Kode</th><th>Nama / Tipe</th><th>Site</th><th>Kapasitas</th><th>Std Cycle</th><th>Criticality</th><th>Umur</th><th>Strategi</th><th>Connector</th><th>Device Profile</th><th>State</th><th>Aksi</th></tr></thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={12} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Tidak ada mesin</td></tr>}
            {filtered.map(m => (
              <tr key={m.id}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)' }}>{m.code}</td>
                <td style={{ fontSize:12, color:'var(--text-100)' }}>{m.name}</td>
                <td style={{ fontSize:12, color:m.site ? 'var(--text-200)' : 'var(--text-300)' }}>{m.site || '—'}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-200)' }}>{m.cap || '—'}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-200)' }}>{m.cycle || '—'}</td>
                <td><span style={{ fontSize:11, color:critC[m.crit] || 'var(--text-300)', fontWeight:600 }}>{m.crit}</span></td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{m.age || '—'}</td>
                <td><span className="tag" style={{ fontSize:9.5 }}>{m.maint}</span></td>
                <td>{m.conn === '—' ? <span style={{ color:'var(--text-300)' }}>—</span> : <span className="tag" style={{ fontSize:9.5 }}>{m.conn}</span>}</td>
                <td>{profOf(m.profileId)
                  ? <span style={{ fontSize:11, color:'var(--text-200)' }}>{profOf(m.profileId).name} <span style={{ color:'var(--text-300)', fontFamily:'var(--font-mono)', fontSize:9.5 }}>v{profOf(m.profileId).version}</span></span>
                  : <span style={{ color:'var(--text-300)', fontSize:11 }}>— belum ditautkan —</span>}</td>
                <td><span className={`badge ${machineStateBadge(m.state)}`} style={{ fontSize:9 }} title={`Sumber: ${m.stateSource || 'Manual (operator)'}`}>{m.state}</span></td>
                <td>
                  <div style={{ display:'flex', gap:6 }}>
                    <button className="btn btn-sm-ghost" title="Edit" aria-label={`Edit ${m.code}`} onClick={() => openEdit(m)} style={{ padding:'3px 8px' }}><Edit2 size={12}/></button>
                    <button className="btn btn-sm-ghost" title="Hapus" aria-label={`Hapus ${m.code}`} onClick={() => del(m)} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {/* Connector Registry (FR-SPF-008, FR-MFG-003/040) */}
      <ConnectorRegistry tenantId={tenantId} domain="mfg"/>

      {/* Modal add/edit */}
      {showForm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setShowForm(false) }}>
          <div role="dialog" aria-modal="true" aria-label={editing ? 'Edit Mesin' : 'Tambah Mesin'} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:560, maxWidth:'92vw', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editing ? 'Edit Mesin' : 'Tambah Mesin'}</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setShowForm(false)}><X size={14}/></button>
            </div>
            <div style={{ padding:'20px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <Field label="Kode Mesin"><input className="input" placeholder="cth. MC-EXTR-07" value={form.code} onChange={e => setF('code', e.target.value)}/></Field>
              <Field label="Nama / Tipe"><input className="input" placeholder="cth. Extruder 90mm" value={form.name} onChange={e => setF('name', e.target.value)}/></Field>
              <Field label="Kapasitas"><input className="input" placeholder="cth. 420 kg/j" value={form.cap} onChange={e => setF('cap', e.target.value)}/></Field>
              <Field label="Std Cycle Time"><input className="input" placeholder="cth. 12,4 s" value={form.cycle} onChange={e => setF('cycle', e.target.value)}/></Field>
              <Field label="Site (dari Agent Management)">
                <select className="select w-full" style={{ cursor:'pointer' }} value={form.site} onChange={e => setF('site', e.target.value)}>
                  <option value="">{siteOpts.length ? '— pilih site —' : '— belum ada site (tambah agent di Agent Management) —'}</option>
                  {form.site && !siteOpts.includes(form.site) && <option value={form.site}>{form.site}</option>}
                  {siteOpts.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <LocHierarchyField tenantId={tenantId} siteId={form.hier_site} node={form.loc_node} onChange={(s,n)=>setForm(f=>({ ...f, hier_site:s, loc_node:n }))}/>
              <Field label="Criticality"><select className="select w-full" style={{ cursor:'pointer' }} value={form.crit} onChange={e => setF('crit', e.target.value)}>{CRITS.map(c => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Umur / Lifecycle"><input className="input" placeholder="cth. 4 th" value={form.age} onChange={e => setF('age', e.target.value)}/></Field>
              <Field label="Strategi Maintenance"><select className="select w-full" style={{ cursor:'pointer' }} value={form.maint} onChange={e => setF('maint', e.target.value)}>{MAINTS.map(c => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Machine State (FR-MFG-005)"><select className="select w-full" style={{ cursor:'pointer' }} value={form.state} onChange={e => setF('state', e.target.value)}>{MACHINE_STATE_KEYS.map(c => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Sumber Status"><select className="select w-full" style={{ cursor:'pointer' }} value={form.stateSource} onChange={e => setF('stateSource', e.target.value)}>{STATE_SOURCES.map(c => <option key={c}>{c}</option>)}</select></Field>
              <label style={{ gridColumn:'1 / -1', display:'flex', flexDirection:'column', gap:6 }}>
                <span style={{ fontSize:12, color:'var(--text-300)' }}>Device Profile Type <span style={{ color:'var(--text-300)' }}>— warisi template mapping</span></span>
                <select className="select w-full" style={{ cursor:'pointer' }} value={form.profileId} onChange={e => pickProfile(e.target.value)}>
                  <option value="">— pilih device profile type —</option>
                  {profiles.map(p => <option key={p.id} value={p.id}>{p.assetType} · {p.name} ({p.protocol})</option>)}
                </select>
                {profOf(form.profileId) && (
                  <span style={{ fontSize:10.5, color:'var(--up)', display:'inline-flex', alignItems:'center', gap:5, marginTop:2 }}>
                    <Check size={11}/> Mewarisi {profOf(form.profileId).channels.length} mapping dari template (v{profOf(form.profileId).version}) · protocol connector diset otomatis. Kelola di Settings → Device Profile Type.
                  </span>
                )}
              </label>
            </div>
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" onClick={() => setShowForm(false)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={save} disabled={!form.code.trim() || !form.name.trim()}>{editing ? 'Simpan' : 'Tambah'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
