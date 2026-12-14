import { useState, useEffect } from 'react'
import { CreditCard, Plus, X, Edit2, Trash2, Check, Search, Store } from 'lucide-react'
import {
  loadSubscriptions, addSubscription, updateSubscription, removeSubscription,
  MENU_CATALOG, ALL_MENU_IDS,
  hasEsthinkMenu, productOfMenus, PRODUCT_TAGS, domainsIn,
  menuScope, SCOPE_LABEL, MENU_LABEL, ESTHINK_INCLUDED,
} from '../lib/licensing'

const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const EMPTY = { name:'', menus:[] }

const ProductBadge = ({ product }) => {
  const t = PRODUCT_TAGS[product] || PRODUCT_TAGS.platform
  return <span className="tag" style={{ fontSize:9.5, borderColor:t.color, color:t.color }}>{t.label}</span>
}

export default function Subscriptions() {
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)

  useEffect(() => { setRows(loadSubscriptions()) }, [])

  const openAdd = () => { setEditing(null); setForm(EMPTY); setShowForm(true) }
  const openEdit = (s) => {
    setEditing(s)
    setForm({ name:s.name, menus:[...(s.menus || [])] })
    setShowForm(true)
  }

  const toggleMenu = (id) => setForm(f => ({
    ...f, menus: f.menus.includes(id) ? f.menus.filter(m => m !== id) : [...f.menus, id],
  }))
  const toggleGroup = (items) => setForm(f => {
    const ids = items.map(i => i[0])
    const allOn = ids.every(id => f.menus.includes(id))
    return { ...f, menus: allOn ? f.menus.filter(m => !ids.includes(m)) : [...new Set([...f.menus, ...ids])] }
  })

  const save = () => {
    if (!form.name.trim()) return
    const payload = { name: form.name.trim(), menus: form.menus }
    setRows(editing ? updateSubscription(editing.id, payload) : addSubscription(payload))
    setShowForm(false)
  }
  const del = (s) => setRows(removeSubscription(s.id))
  const filtered = rows.filter(s => !search || s.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Lisensi · Subscription</h1>
          <div className="page-sub">Katalog paket — tiap menu ditandai berlaku di produk mana; centang ESTHINK untuk melihat isinya dari sisi pelanggan</div>
        </div>
        <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Tambah Subscription</button>
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:'11px 14px', marginBottom:14, fontSize:11.5, color:'var(--text-300)', lineHeight:1.7 }}>
        <b>Subscription = daftar isi penawaran</b> — sama untuk semua pembeli paket yang sama, tidak menyebut tenant,
        tanggal, maupun angka kuota. Yang mengikat satu tenant adalah <b>Lisensi</b>: modul mana yang benar-benar hidup,
        sejak kapan sampai kapan, di instalasi mana, dan berapa outlet (3 bawaan Module License + Outlet Add-on).
        Satu company berlangganan <b>satu paket</b>; yang memakai dua produk memakai paket bundle. Label
        <span className="tag" style={{ fontSize:9 }}>Keduanya</span> pada sebuah menu berarti ia terlihat di ESOPT maupun ESTHINK.
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center' }}>
          <Search size={13} style={{ color:'var(--text-300)' }}/>
          <input className="input" aria-label="Cari subscription" placeholder="Cari paket..." value={search} onChange={e => setSearch(e.target.value)} style={{ width:240, padding:'5px 10px', fontSize:12 }}/>
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{filtered.length} paket</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Nama Paket</th><th>Produk</th><th>Isi Paket</th><th>Catatan</th><th>Aksi</th></tr></thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={5} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Belum ada paket</td></tr>}
            {filtered.map(s => {
              const menus = s.menus || []
              const perGroup = MENU_CATALOG.map(g => ({
                group: g.group, n: g.items.filter(i => menus.includes(i[0])).length, total: g.items.length,
              }))
              return (
                <tr key={s.id}>
                  <td style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>
                    <span style={{ display:'flex', alignItems:'center', gap:7 }}><CreditCard size={12} style={{ color:'var(--cyan)' }}/>{s.name}</span>
                    <span style={{ fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{menus.length} / {ALL_MENU_IDS.length} menu</span>
                  </td>
                  <td><ProductBadge product={s.product || productOfMenus(menus)}/></td>
                  <td style={{ fontSize:11.5, minWidth:230 }}>
                    {perGroup.map(g => (
                      <div key={g.group} style={{ color: g.n ? 'var(--text-200)' : 'var(--text-300)' }}>
                        <span style={{ fontFamily:'var(--font-mono)' }}>{g.n}/{g.total}</span> {g.group}
                      </div>
                    ))}
                    <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:3 }}>
                      {domainsIn(menus).map(m => m.label.replace('ESTHINK — ', 'ESTHINK ')).join(' · ') || 'tanpa modul domain'}
                    </div>
                  </td>
                  <td style={{ fontSize:11, color:'var(--text-300)', maxWidth:180, lineHeight:1.55 }}>
                    {hasEsthinkMenu(menus)
                      ? <>Kapasitas outlet mengikuti lisensi: {3} bawaan + Outlet Add-on</>
                      : <>Tanpa batas jumlah unit</>}
                  </td>
                  <td>
                    <div style={{ display:'flex', gap:6 }}>
                      <button className="btn btn-sm-ghost" title="Edit" aria-label={`Edit ${s.name}`} onClick={() => openEdit(s)} style={{ padding:'3px 8px' }}><Edit2 size={12}/></button>
                      <button className="btn btn-sm-ghost" title="Hapus" aria-label={`Hapus ${s.name}`} onClick={() => del(s)} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table></div>
      </div>

      {showForm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setShowForm(false) }}>
          <div role="dialog" aria-modal="true" aria-label={editing ? 'Edit Subscription' : 'Tambah Subscription'} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:660, maxWidth:'94vw', maxHeight:'88vh', display:'flex', flexDirection:'column', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editing ? 'Edit Subscription' : 'Tambah Subscription'}</h2>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <ProductBadge product={productOfMenus(form.menus)}/>
                <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setShowForm(false)}><X size={14}/></button>
              </div>
            </div>
            <div style={{ padding:'18px 20px', overflowY:'auto' }}>
              <label style={{ display:'flex', flexDirection:'column', gap:6, marginBottom:18 }}>
                <span style={{ fontSize:12, color:'var(--text-300)' }}>Nama Subscription <span style={{ color:'var(--down)' }}>*</span></span>
                <input className="input" placeholder="cth. ESTHINK Growth — 10 Outlet" value={form.name} onChange={e => setForm(f => ({ ...f, name:e.target.value }))}/>
              </label>

              {MENU_CATALOG.map(g => {
                const ids = g.items.map(i => i[0])
                const on  = ids.filter(id => form.menus.includes(id)).length
                const allOn = on === ids.length
                return (
                  <div key={g.group} style={{ marginBottom:18 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:3 }}>
                      <span style={{ fontSize:11, fontWeight:700, color:'var(--text-200)', textTransform:'uppercase', letterSpacing:'.05em' }}>{g.group}</span>
                      <span style={{ fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{on}/{ids.length}</span>
                      <button className="btn btn-sm-ghost" style={{ fontSize:10, padding:'2px 8px' }} onClick={() => toggleGroup(g.items)}>{allOn ? 'Hapus semua' : 'Pilih semua'}</button>
                    </div>
                    <div style={{ fontSize:11, color:'var(--text-300)', marginBottom:9, lineHeight:1.6 }}>{g.note}</div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                      {g.items.map(([id, label]) => {
                        const checked = form.menus.includes(id)
                        const isEsthink = id === 'retail'
                        const accent = isEsthink ? '#8B5CF6' : 'var(--cyan)'
                        return (
                          <button key={id} onClick={() => toggleMenu(id)} style={{ display:'flex', alignItems:'center', gap:9, padding:'8px 11px', textAlign:'left', background: checked ? (isEsthink ? 'rgba(139,92,246,.12)' : 'var(--cyan-dim, rgba(20,192,255,.1))') : 'var(--bg-overlay)', border:`1px solid ${checked ? accent : 'var(--border-base)'}`, borderRadius:7, cursor:'pointer' }}>
                            <span style={{ width:16, height:16, borderRadius:4, border:`1.5px solid ${checked ? accent : 'var(--border-base)'}`, background: checked ? accent : 'transparent', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                              {checked && <Check size={11} style={{ color:'#fff' }}/>}
                            </span>
                            <span style={{ fontSize:12, color: checked ? 'var(--text-100)' : 'var(--text-200)', flex:1, minWidth:0 }}>{label}</span>
                            {(() => {
                              const sc = menuScope(id)
                              if (sc === 'esthink') return null
                              const tone = sc === 'both' ? 'var(--up)' : 'var(--text-300)'
                              return <span className="tag" style={{ fontSize:8.5, borderColor:tone, color:tone, flexShrink:0 }}>{SCOPE_LABEL[sc]}</span>
                            })()}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}

              {/* Isi paket dari sisi tenant ESTHINK — menjawab "kalau pilih ESTHINK, dapatnya apa saja" */}
              {hasEsthinkMenu(form.menus) && (() => {
                const shared = form.menus.filter(id => menuScope(id) === 'both')
                const esoptOnly = form.menus.filter(id => menuScope(id) === 'esopt')
                const punyaEsopt = domainsIn(form.menus).some(m => m.product === 'esopt')
                return (
                  <div style={{ border:'1px solid #8B5CF6', borderRadius:9, padding:'14px 15px', background:'rgba(139,92,246,.06)', marginBottom:12 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                      <Store size={14} style={{ color:'#8B5CF6' }}/>
                      <span style={{ fontSize:11.5, fontWeight:700, color:'#8B5CF6', textTransform:'uppercase', letterSpacing:'.05em' }}>Yang didapat tenant ESTHINK</span>
                    </div>

                    <div style={{ fontSize:11, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.05em', marginBottom:5 }}>Otomatis ikut modul ESTHINK</div>
                    <div style={{ display:'flex', gap:5, flexWrap:'wrap', marginBottom:11 }}>
                      {ESTHINK_INCLUDED.map(x => <span key={x} className="tag" style={{ fontSize:9.5, maxWidth:'100%' }}>{x}</span>)}
                    </div>

                    <div style={{ fontSize:11, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.05em', marginBottom:5 }}>
                      Dari centang shared &amp; operasional ({shared.length})
                    </div>
                    <div style={{ display:'flex', gap:5, flexWrap:'wrap', marginBottom: esoptOnly.length ? 11 : 0 }}>
                      {shared.length === 0
                        ? <span style={{ fontSize:11.5, color:'var(--text-300)' }}>Belum ada — tenant hanya mendapat layar inti ESTHINK di atas.</span>
                        : shared.map(id => <span key={id} className="tag" style={{ fontSize:9.5, borderColor:'var(--up)', color:'var(--up)' }}>{MENU_LABEL[id]}</span>)}
                    </div>

                    {esoptOnly.length > 0 && !punyaEsopt && (
                      <div style={{ borderTop:'1px solid var(--border-dim)', paddingTop:10, fontSize:11.5, color:'var(--warn)', lineHeight:1.65 }}>
                        <b>{esoptOnly.length} menu tidak akan terlihat</b> oleh tenant ESTHINK-only —{' '}
                        {esoptOnly.map(id => MENU_LABEL[id]).join(' · ')}. Menu itu hanya ada di shell ESOPT.
                        <button className="btn btn-sm-ghost" style={{ marginLeft:6, padding:'2px 8px', fontSize:10.5, color:'var(--warn)', textDecoration:'underline' }}
                          onClick={() => setForm(f => ({ ...f, menus: f.menus.filter(id => menuScope(id) !== 'esopt') }))}>
                          hapus centangnya
                        </button>
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* Catatan kapasitas — muncul bila modul ESTHINK dicentang */}
              {hasEsthinkMenu(form.menus) && (
                <div style={{ border:'1px solid #8B5CF6', borderRadius:9, padding:'14px 15px', background:'rgba(139,92,246,.06)' }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
                    <Store size={14} style={{ color:'#8B5CF6' }}/>
                    <span style={{ fontSize:11.5, fontWeight:700, color:'#8B5CF6', textTransform:'uppercase', letterSpacing:'.05em' }}>Kuota Outlet ESTHINK</span>
                  </div>
                  <div style={{ fontSize:11, color:'var(--text-300)', marginBottom:12, lineHeight:1.65 }}>
                    ESTHINK dijual per <b>outlet</b> — satu outlet adalah satu titik ukur dengan zona, kamera, dan agregasinya sendiri.
                    Sesuai PRD, <b>outlet adalah satu-satunya yang dibatasi</b>: zona, kamera, retensi, dan user mengikuti outlet, tidak dijual terpisah.
                  </div>
                  <div style={{ fontSize:11.5, color:'var(--text-200)', lineHeight:1.7 }}>
                    Kuota outlet <b>tidak diisi di paket</b>. Setiap Module License Retail &amp; F&amp;B menyertakan{' '}
                    <b>3 outlet aktif gratis</b>; outlet ke-4 dan seterusnya memerlukan <b>Outlet Add-on License</b>{' '}
                    (perpetual, satu license per outlet) yang diterbitkan di <b>Lisensi &amp; Aktivasi</b>.
                  </div>
                </div>
              )}
            </div>
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, flexShrink:0 }}>
              <span style={{ fontSize:10.5, color:'var(--text-300)' }}>
                {hasEsthinkMenu(form.menus) ? 'Paket ESTHINK · kapasitas outlet dari lisensi' : 'Paket tanpa batas jumlah unit'}
              </span>
              <div style={{ display:'flex', gap:8 }}>
                <button className="btn btn-sm-outline" onClick={() => setShowForm(false)}>Batal</button>
                <button className="btn btn-sm-primary" onClick={save} disabled={!form.name.trim()}>{editing ? 'Simpan' : 'Tambah'}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
