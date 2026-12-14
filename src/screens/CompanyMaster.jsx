import { useState, useEffect, useId, cloneElement } from 'react'
import { Building2, Plus, X, Edit2, Trash2, Search } from 'lucide-react'
import {
  loadCompanies, addCompany, updateCompany, removeCompany, loadSubscriptions,
  companySub, STATUS_OPTIONS, PRODUCT_TAGS, productOfMenus, domainsIn,
} from '../lib/licensing'
import { LIC_STATE, licenseState, daysToExpiry, licenseOf, outletQuota } from '../lib/licenseMaster'

const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const EMPTY = { name:'', adminEmail:'', phone:'', address:'', subscriptionId:'', status:'Aktif' }

const Field = ({ label, req, hint, children }) => {
  const id = useId()
  return (
    <label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label} {req && <span style={{ color:'var(--down)' }}>*</span>}</span>
      {cloneElement(children, { id })}
      {hint && <span style={{ fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>{hint}</span>}
    </label>
  )
}

export default function CompanyMaster() {
  const [rows, setRows] = useState([])
  const [subs, setSubs] = useState([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)

  useEffect(() => { setRows(loadCompanies()); setSubs(loadSubscriptions()) }, [])
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const openAdd = () => { setEditing(null); setForm(EMPTY); setShowForm(true) }
  const openEdit = (c) => {
    setEditing(c)
    setForm({
      name:c.name, adminEmail:c.adminEmail, phone:c.phone, address:c.address,
      subscriptionId:c.subscriptionId || '', status:c.status,
    })
    setShowForm(true)
  }
  const valid = form.name.trim() && form.adminEmail.trim() && form.phone.trim() && form.address.trim() && form.subscriptionId && form.status
  const save = () => {
    if (!valid) return
    setRows(editing ? updateCompany(editing.id, form) : addCompany(form))
    setShowForm(false)
  }
  const del = (c) => setRows(removeCompany(c.id))
  const filtered = rows.filter(c => !search || `${c.name} ${c.adminEmail}`.toLowerCase().includes(search.toLowerCase()))
  const aktif = rows.filter(c => licenseState(c) === 'active').length
  const selPkg = subs.find(s => s.id === form.subscriptionId) || null

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Lisensi · Company Master</h1>
          <div className="page-sub">Identitas tenant &amp; paket yang dibeli (satu paket per company) — masa berlaku diatur di <b>Lisensi &amp; Aktivasi</b></div>
        </div>
        <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Tambah Company</button>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, marginBottom:16 }}>
        {[
          { label:'Total Company', val:rows.length, color:'var(--text-100)' },
          { label:'Langganan aktif', val:aktif, color:'var(--up)' },
          { label:'Grace / Locked', val:rows.length - aktif, color:'var(--warn)' },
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
          <input className="input" aria-label="Cari company" placeholder="Cari company / email..." value={search} onChange={e => setSearch(e.target.value)} style={{ width:240, padding:'5px 10px', fontSize:12 }}/>
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{filtered.length} company</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Company</th><th>Email Super Admin</th><th>Paket</th><th>Lisensi Aktif</th><th>Kuota Outlet</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={7} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Belum ada company</td></tr>}
            {filtered.map(c => {
              const pkg = companySub(c)
              const pt  = pkg ? (PRODUCT_TAGS[pkg.product || productOfMenus(pkg.menus)] || PRODUCT_TAGS.platform) : null
              const st = licenseState(c), meta = LIC_STATE[st], d = daysToExpiry(c)
              const lic = licenseOf(c), q = outletQuota(c)
              return (
                <tr key={c.id}>
                  <td style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>
                    <span style={{ display:'flex', alignItems:'center', gap:7 }}><Building2 size={12} style={{ color:'var(--cyan)' }}/>{c.name}</span>
                    <span style={{ fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{c.phone}</span>
                  </td>
                  <td style={{ fontSize:12, color:'var(--text-200)' }}>{c.adminEmail}</td>
                  <td style={{ minWidth:200 }}>
                    {!pkg && <span style={{ fontSize:11.5, color:'var(--down)' }}>Belum ada paket</span>}
                    {pkg && <>
                      <span style={{ fontSize:11.5, color:'var(--text-100)' }}>{pkg.name}</span>
                      <span className="tag" style={{ fontSize:9, marginLeft:6, borderColor:pt.color, color:pt.color }}>{pt.label}</span>
                      <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:2 }}>
                        {domainsIn(pkg.menus || []).map(m => m.label.replace('ESTHINK — ', 'ESTHINK ')).join(' · ') || 'tanpa modul domain'}
                      </div>
                    </>}
                  </td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)', minWidth:150 }}>
                    {lic ? <>
                      {lic.licenseNo}
                      <div>{lic.start} → {lic.expiry}</div>
                      <div style={{ fontSize:10, color: d <= 30 ? 'var(--warn)' : 'var(--text-300)' }}>
                        {d >= 0 ? `${d} hari lagi` : `lewat ${-d} hari · grace ${lic.graceDays} hari`}
                      </div>
                    </> : <span style={{ color:'var(--down)' }}>belum ada lisensi</span>}
                  </td>
                  <td style={{ fontSize:11.5, minWidth:120 }}>
                    {!q.licensed && <span style={{ color:'var(--text-300)' }}>— tanpa ESTHINK</span>}
                    {q.licensed && (
                      <div>
                        <div style={{ fontFamily:'var(--font-mono)', color:'#8B5CF6', fontWeight:600 }}>{q.total} outlet</div>
                        <div style={{ fontSize:10, color:'var(--text-300)' }}>{q.free} gratis + {q.addon} add-on</div>
                      </div>
                    )}
                  </td>
                  <td><span className={`badge ${meta.badge}`}>{meta.label}</span></td>
                  <td>
                    <div style={{ display:'flex', gap:6 }}>
                      <button className="btn btn-sm-ghost" title="Edit" aria-label={`Edit ${c.name}`} onClick={() => openEdit(c)} style={{ padding:'3px 8px' }}><Edit2 size={12}/></button>
                      <button className="btn btn-sm-ghost" title="Hapus" aria-label={`Hapus ${c.name}`} onClick={() => del(c)} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table></div>
      </div>

      <div style={{ marginTop:12, fontSize:11.5, color:'var(--text-300)', lineHeight:1.7 }}>
        Status di sini <b>diturunkan dari lisensi</b> (berlaku → grace → locked), bukan diketik manual. Menerbitkan,
        mengaktifkan, memperpanjang, dan menambah Outlet Add-on dilakukan di <b>Lisensi &amp; Aktivasi</b>. Field
        <i> Status</i> pada company hanya untuk penangguhan administratif — menonaktifkannya mengunci tenant apa pun isi lisensinya.
      </div>

      {showForm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setShowForm(false) }}>
          <div role="dialog" aria-modal="true" aria-label={editing ? 'Edit Company' : 'Tambah Company'} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:640, maxWidth:'94vw', maxHeight:'90vh', display:'flex', flexDirection:'column', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editing ? 'Edit Company' : 'Tambah Company'}</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setShowForm(false)}><X size={14}/></button>
            </div>
            <div style={{ padding:'20px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, overflowY:'auto' }}>
              <div style={{ gridColumn:'1 / -1' }}><Field label="Company Name" req><input className="input" placeholder="cth. PT Estrada Nusantara" value={form.name} onChange={e => setF('name', e.target.value)}/></Field></div>
              <Field label="Email Super Admin Company" req><input className="input" type="email" placeholder="admin@company.com" value={form.adminEmail} onChange={e => setF('adminEmail', e.target.value)}/></Field>
              <Field label="Phone Number" req><input className="input" placeholder="cth. 021-1234567" value={form.phone} onChange={e => setF('phone', e.target.value)}/></Field>
              <div style={{ gridColumn:'1 / -1' }}><Field label="Address" req><input className="input" placeholder="Alamat lengkap" value={form.address} onChange={e => setF('address', e.target.value)}/></Field></div>

              {/* Satu company = satu paket */}
              <div style={{ gridColumn:'1 / -1' }}>
                <Field label="Subscription Package" req
                  hint="Satu company berlangganan satu paket. Tenant yang memakai ESOPT dan ESTHINK sekaligus memakai paket bundle.">
                  <select className="select w-full" style={{ cursor:'pointer' }} value={form.subscriptionId} onChange={e => setF('subscriptionId', e.target.value)}>
                    <option value="">— Pilih paket —</option>
                    {subs.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </Field>
                {selPkg && (
                  <div style={{ marginTop:10, padding:'10px 12px', background:'var(--bg-overlay)', borderRadius:7, border:'1px solid var(--border-dim)', fontSize:11.5, color:'var(--text-200)', lineHeight:1.7 }}>
                    <b>{(selPkg.menus || []).length}</b> menu · produk:{' '}
                    {(PRODUCT_TAGS[selPkg.product || productOfMenus(selPkg.menus)] || PRODUCT_TAGS.platform).label}
                    <div style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>
                      {domainsIn(selPkg.menus || []).map(m => m.label.replace('ESTHINK — ', 'ESTHINK ')).join(' · ') || 'tanpa modul domain'}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ gridColumn:'1 / -1', padding:'10px 12px', background:'var(--bg-overlay)', borderRadius:7, fontSize:11, color:'var(--text-300)', lineHeight:1.65 }}>
                Masa berlaku, aktivasi, dan kuota outlet tidak diisi di sini — semuanya milik record lisensi.
                Setelah company tersimpan, terbitkan lisensinya di <b>Lisensi &amp; Aktivasi</b>.
              </div>

              <Field label="Status" req>
                <select className="select w-full" style={{ cursor:'pointer' }} value={form.status} onChange={e => setF('status', e.target.value)}>
                  {STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}
                </select>
              </Field>
            </div>
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, flexShrink:0 }}>
              <span style={{ fontSize:10.5, color:'var(--text-300)' }}>{!valid && 'Semua field wajib diisi, minimal satu paket dipilih'}</span>
              <div style={{ display:'flex', gap:8 }}>
                <button className="btn btn-sm-outline" onClick={() => setShowForm(false)}>Batal</button>
                <button className="btn btn-sm-primary" onClick={save} disabled={!valid}>{editing ? 'Simpan' : 'Tambah'}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
