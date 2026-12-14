import { useState, useEffect, useId, cloneElement } from 'react'
import { MapPin, Plus, X, Edit2, Power, Trash2, Search } from 'lucide-react'
import { loadLocations, addLocation, updateLocation, removeLocation } from '../lib/locations'
import { countryNames } from '../lib/countries'

const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const PROVINCES = ['DKI Jakarta','Jawa Barat','Jawa Tengah','Jawa Timur','Banten','DI Yogyakarta','Bali','Sumatera Utara','Sumatera Selatan','Sulawesi Selatan','Kalimantan Timur','Lainnya']
const EMPTY = { name:'', country:'Indonesia', province:'DKI Jakarta', active:true }

const Field = ({ label, children }) => {
  const id = useId()
  return (
    <label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {cloneElement(children, { id })}
    </label>
  )
}

export default function LocationMaster({ tenantId }) {
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [countryOpts, setCountryOpts] = useState([])   // dari Country Master

  useEffect(() => { setRows(loadLocations(tenantId)); setCountryOpts(countryNames(tenantId)) }, [tenantId])
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const openAdd = () => { setEditing(null); setForm(EMPTY); setShowForm(true) }
  const openEdit = (l) => { setEditing(l); setForm({ name:l.name, country:l.country || 'Indonesia', province:l.province, active:l.active }); setShowForm(true) }
  const save = () => {
    if (!form.name.trim()) return
    setRows(editing ? updateLocation(tenantId, editing.id, form) : addLocation(tenantId, form))
    setShowForm(false)
  }
  const toggle = (l) => setRows(updateLocation(tenantId, l.id, { active: !l.active }))
  const del = (l) => setRows(removeLocation(tenantId, l.id))

  const filtered = rows.filter(l => !search || l.name.toLowerCase().includes(search.toLowerCase()) || (l.province||'').toLowerCase().includes(search.toLowerCase()) || (l.country||'').toLowerCase().includes(search.toLowerCase()))
  const aktif = rows.filter(l => l.active).length

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Location Master</h1>
          <div className="page-sub">Master lokasi — Negara · Provinsi · Kota — dipakai di halaman Sites &amp; form lain</div>
        </div>
        <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Tambah Lokasi</button>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, marginBottom:16 }}>
        {[
          { label:'Total Lokasi', val:rows.length, color:'var(--text-100)' },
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
          <input className="input" aria-label="Cari lokasi" placeholder="Cari kota / provinsi..." value={search} onChange={e => setSearch(e.target.value)} style={{ width:240, padding:'5px 10px', fontSize:12 }}/>
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{filtered.length} lokasi</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Kode</th><th>Nama Lokasi</th><th>Negara</th><th>Provinsi</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={6} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Tidak ada lokasi</td></tr>}
            {filtered.map(l => (
              <tr key={l.id}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{l.code}</td>
                <td>
                  <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                    <MapPin size={11} style={{ color:l.active?'var(--cyan)':'var(--text-300)', flexShrink:0 }}/>
                    <span style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>{l.name}</span>
                  </div>
                </td>
                <td style={{ fontSize:12, color:'var(--text-200)' }}>{l.country || 'Indonesia'}</td>
                <td style={{ fontSize:12, color:'var(--text-200)' }}>{l.province || '—'}</td>
                <td>{l.active ? <span className="badge badge-up">Aktif</span> : <span className="badge">Nonaktif</span>}</td>
                <td>
                  <div style={{ display:'flex', gap:6 }}>
                    <button className="btn btn-sm-ghost" title="Edit" aria-label="Edit" onClick={() => openEdit(l)} style={{ padding:'3px 8px' }}><Edit2 size={12}/></button>
                    <button className="btn btn-sm-ghost" title={l.active?'Nonaktifkan':'Aktifkan'} aria-label={l.active?'Nonaktifkan':'Aktifkan'} onClick={() => toggle(l)} style={{ padding:'3px 8px', color:l.active?'var(--down)':'var(--up)' }}><Power size={12}/></button>
                    <button className="btn btn-sm-ghost" title="Hapus" aria-label="Hapus" onClick={() => del(l)} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {showForm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setShowForm(false) }}>
          <div role="dialog" aria-modal="true" aria-label={editing ? 'Edit Lokasi' : 'Tambah Lokasi'} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:420, boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editing ? 'Edit Lokasi' : 'Tambah Lokasi'}</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setShowForm(false)}><X size={14}/></button>
            </div>
            <div style={{ padding:'20px', display:'flex', flexDirection:'column', gap:14 }}>
              <Field label="Nama Lokasi / Kota"><input className="input" placeholder="cth. Cirebon" value={form.name} onChange={e => setF('name', e.target.value)}/></Field>
              <Field label="Negara"><input className="input" list="lm-countries" placeholder="cth. Indonesia" value={form.country} onChange={e => setF('country', e.target.value)}/></Field>
              <Field label="Provinsi"><input className="input" list="lm-provinces" placeholder="cth. Jawa Barat" value={form.province} onChange={e => setF('province', e.target.value)}/></Field>
              <datalist id="lm-countries">{countryOpts.map(c => <option key={c} value={c}/>)}</datalist>
              <datalist id="lm-provinces">{PROVINCES.map(p => <option key={p} value={p}/>)}</datalist>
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
