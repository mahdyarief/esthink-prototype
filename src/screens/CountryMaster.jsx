import { useState, useEffect, useId, cloneElement } from 'react'
import { Globe, Plus, X, Edit2, Power, Trash2, Search } from 'lucide-react'
import { loadCountries, addCountry, updateCountry, removeCountry } from '../lib/countries'

const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const EMPTY = { name:'', iso:'', dial:'', active:true }

const Field = ({ label, children }) => {
  const id = useId()
  return (
    <label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {cloneElement(children, { id })}
    </label>
  )
}

export default function CountryMaster({ tenantId }) {
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)

  useEffect(() => { setRows(loadCountries(tenantId)) }, [tenantId])
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const openAdd = () => { setEditing(null); setForm(EMPTY); setShowForm(true) }
  const openEdit = (c) => { setEditing(c); setForm({ name:c.name, iso:c.iso || '', dial:c.dial || '', active:c.active }); setShowForm(true) }
  const save = () => {
    if (!form.name.trim()) return
    setRows(editing ? updateCountry(tenantId, editing.id, form) : addCountry(tenantId, form))
    setShowForm(false)
  }
  const toggle = (c) => setRows(updateCountry(tenantId, c.id, { active: !c.active }))
  const del = (c) => setRows(removeCountry(tenantId, c.id))

  const filtered = rows.filter(c => !search || c.name.toLowerCase().includes(search.toLowerCase()) || (c.iso || '').toLowerCase().includes(search.toLowerCase()))
  const aktif = rows.filter(c => c.active).length

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Country Master</h1>
          <div className="page-sub">Master negara — dipakai untuk field “Negara” di Location Master &amp; hierarki lokasi</div>
        </div>
        <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Tambah Negara</button>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, marginBottom:16 }}>
        {[
          { label:'Total Negara', val:rows.length, color:'var(--text-100)' },
          { label:'Aktif', val:aktif, color:'var(--up)' },
          { label:'Nonaktif', val:rows.length - aktif, color:'var(--text-300)' },
        ].map(k => (
          <div key={k.label} className="card p-[15px] gap-0" style={{ padding:'12px 16px' }}>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:4, textTransform:'uppercase', letterSpacing:'.04em' }}>{k.label}</div>
            <div style={{ fontSize:22, fontWeight:700, color:k.color, fontFamily:'var(--font-mono)' }}>{k.val}</div>
          </div>
        ))}
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center' }}>
          <Search size={13} style={{ color:'var(--text-300)' }}/>
          <input className="input" aria-label="Cari negara" placeholder="Cari negara / ISO..." value={search} onChange={e => setSearch(e.target.value)} style={{ width:240, padding:'5px 10px', fontSize:12 }}/>
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{filtered.length} negara</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Kode</th><th>Negara</th><th>ISO</th><th>Kode Telepon</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={6} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Tidak ada negara</td></tr>}
            {filtered.map(c => (
              <tr key={c.id}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{c.code}</td>
                <td>
                  <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                    <Globe size={11} style={{ color:c.active ? 'var(--cyan)' : 'var(--text-300)', flexShrink:0 }}/>
                    <span style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>{c.name}</span>
                  </div>
                </td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)' }}>{c.iso || '—'}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-300)' }}>{c.dial || '—'}</td>
                <td>{c.active ? <span className="badge badge-up">Aktif</span> : <span className="badge">Nonaktif</span>}</td>
                <td>
                  <div style={{ display:'flex', gap:6 }}>
                    <button className="btn btn-sm-ghost" title="Edit" aria-label="Edit" onClick={() => openEdit(c)} style={{ padding:'3px 8px' }}><Edit2 size={12}/></button>
                    <button className="btn btn-sm-ghost" title={c.active ? 'Nonaktifkan' : 'Aktifkan'} aria-label={c.active ? 'Nonaktifkan' : 'Aktifkan'} onClick={() => toggle(c)} style={{ padding:'3px 8px', color:c.active ? 'var(--down)' : 'var(--up)' }}><Power size={12}/></button>
                    <button className="btn btn-sm-ghost" title="Hapus" aria-label="Hapus" onClick={() => del(c)} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {showForm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setShowForm(false) }}>
          <div role="dialog" aria-modal="true" aria-label={editing ? 'Edit Negara' : 'Tambah Negara'} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:420, boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editing ? 'Edit Negara' : 'Tambah Negara'}</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setShowForm(false)}><X size={14}/></button>
            </div>
            <div style={{ padding:'20px', display:'flex', flexDirection:'column', gap:14 }}>
              <Field label="Nama Negara"><input className="input" placeholder="cth. Indonesia" value={form.name} onChange={e => setF('name', e.target.value)}/></Field>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                <Field label="Kode ISO"><input className="input" placeholder="cth. ID" value={form.iso} onChange={e => setF('iso', e.target.value.toUpperCase())}/></Field>
                <Field label="Kode Telepon"><input className="input" placeholder="cth. +62" value={form.dial} onChange={e => setF('dial', e.target.value)}/></Field>
              </div>
              <Field label="Status"><select className="select w-full" style={{ cursor:'pointer' }} value={form.active ? 'aktif' : 'nonaktif'} onChange={e => setF('active', e.target.value === 'aktif')}><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select></Field>
            </div>
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" onClick={() => setShowForm(false)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={save} disabled={!form.name.trim()}>{editing ? 'Simpan' : 'Tambah'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
