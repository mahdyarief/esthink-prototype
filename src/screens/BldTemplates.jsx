import SearchSelect from '../components/SearchSelect'
import { useState, useEffect } from 'react'
import { LayoutTemplate, Plus, Edit2, Trash2, RotateCcw, ShieldAlert, X, Search } from 'lucide-react'
import { INPUT, SELECT, Field, Modal, SourceNote } from '../components/HcUi'
import { loadAssetTypes, BLD_CATEGORIES } from '../lib/bldAssetTypes'
import { Spaces, loadSpaceTemplates, saveSpaceTemplates, resetSpaceTemplates, templateOrigin, builtinTemplate } from '../lib/bldOps'

// ── Building · Template Ruang & Aset ─────────────────────────────────────────
// SATU tabel: per klasifikasi ruang → criticality bawaan, penanda zona kritikal,
// dan aset yang diharapkan ada. Dua template yang disebut PRD (template ruang per
// klasifikasi, template aset per zona) digabung karena keduanya menempel ke
// klasifikasi yang sama. Template hanya mengisi nilai AWAL saat data ruang
// dilengkapi; ruang yang sudah punya data tidak ikut berubah.
const critC = { Tinggi:'var(--down)', Sedang:'var(--warn)', Rendah:'var(--text-300)' }
const ORIGIN = { builtin:['Bawaan', 'badge-unknown'], changed:['Bawaan, diubah', 'badge-warn'], custom:['Buatan sendiri', 'badge-info'] }
export default function BldTemplates({ tenantId, onNavigate }) {
  const [list, setList] = useState([])
  const [used, setUsed] = useState({})
  const [form, setForm] = useState(null)       // { mode:'add'|'edit', name, crit, critical, assets:[], draft:'' }
  const [confirm, setConfirm] = useState(null) // { kind:'reset-all'|'delete', name? }
  const [err, setErr] = useState('')
  const [types, setTypes] = useState([])   // pilihan aset = daftar jenis aset

  useEffect(() => {
    setList(loadSpaceTemplates(tenantId)); setTypes(loadAssetTypes(tenantId))
    const n = {}
    Spaces.all(tenantId).filter(r => r.complete).forEach(r => { n[r.cls] = (n[r.cls] || 0) + 1 })
    setUsed(n)
  }, [tenantId])
  const commit = (next) => setList(saveSpaceTemplates(tenantId, next))

  const toggleAsset = (name) => setForm(f => ({ ...f, assets: f.assets.includes(name) ? f.assets.filter(a => a !== name) : [...f.assets, name] }))
  const q = (form?.draft || '').trim().toLowerCase()
  const shownTypes = types.filter(t => !q || `${t.name} ${t.cat}`.toLowerCase().includes(q))
  const save = () => {
    const name = form.name.trim()
    const rec = { name, crit:form.crit, critical:!!form.critical, assets:form.assets }
    if (form.mode === 'add') {
      if (!name) { setErr('Nama klasifikasi wajib diisi'); return }
      if (list.some(t => t.name.toLowerCase() === name.toLowerCase())) { setErr(`Klasifikasi "${name}" sudah ada`); return }
      commit([...list, rec])
    } else commit(list.map(t => t.name === form.name ? rec : t))
    setForm(null); setErr('')
  }
  const restore = (name) => { const b = builtinTemplate(name); if (b) commit(list.map(t => t.name === name ? b : t)) }
  const doConfirm = () => {
    if (confirm.kind === 'reset-all') setList(resetSpaceTemplates(tenantId))
    if (confirm.kind === 'delete') commit(list.filter(t => t.name !== confirm.name))
    setConfirm(null)
  }
  const changed = list.filter(t => templateOrigin(t) !== 'builtin').length

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Building · Template Ruang & Aset</h1>
          <div className="page-sub">Nilai awal per klasifikasi ruang: criticality, zona kritikal, dan aset yang diharapkan ada</div>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <button className="btn btn-sm-outline" disabled={!changed} onClick={() => setConfirm({ kind:'reset-all' })}><RotateCcw size={13}/> Kembalikan semua ke bawaan</button>
          <button className="btn btn-sm-primary" onClick={() => { setErr(''); setForm({ mode:'add', name:'', crit:'Sedang', critical:false, assets:[], draft:'' }) }}><Plus size={13}/> Tambah Klasifikasi</button>
        </div>
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:8 }}>
          <LayoutTemplate size={13} style={{ color:'var(--cyan)' }}/>
          <span className="sect-lbl">Template per Klasifikasi Ruang · {list.length} klasifikasi</span>
          <button className="btn btn-sm-outline" style={{ marginLeft:'auto' }} onClick={() => onNavigate?.('bld-spaces')}>Buka Gedung & Ruang</button>
        </div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Klasifikasi ruang</th><th>Criticality bawaan</th><th>Zona kritikal</th><th>Aset yang diharapkan ada</th><th style={{ textAlign:'right' }}>Dipakai</th><th>Asal</th><th>Aksi</th></tr></thead>
            <tbody>
              {list.map(t => {
                const o = templateOrigin(t), n = used[t.name] || 0
                return (
                  <tr key={t.name}>
                    <td style={{ fontSize:12.5, fontWeight:600, color:'var(--text-100)', whiteSpace:'nowrap' }}>{t.name}</td>
                    <td><span style={{ fontSize:11.5, color:critC[t.crit], fontWeight:600 }}>{t.crit}</span></td>
                    <td style={{ fontSize:11.5, whiteSpace:'nowrap' }}>{t.critical ? <span style={{ color:'var(--down)' }}><ShieldAlert size={11} style={{ verticalAlign:-1 }}/> Ya</span> : <span style={{ color:'var(--text-300)' }}>Tidak</span>}</td>
                    <td>{t.assets.length ? <div style={{ display:'flex', gap:5, flexWrap:'wrap' }}>{t.assets.map(a => <span key={a} className="tag" style={{ fontSize:10 }}>{a}</span>)}</div> : <span style={{ fontSize:11.5, color:'var(--warn)' }}>Belum ditetapkan</span>}</td>
                    <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11.5, color: n ? 'var(--text-100)' : 'var(--text-300)', whiteSpace:'nowrap' }}>{n ? `${n} ruang` : '—'}</td>
                    <td><span className={`badge ${ORIGIN[o][1]}`} style={{ fontSize:9 }}>{ORIGIN[o][0]}</span></td>
                    <td>
                      <div style={{ display:'flex', gap:6 }}>
                        <button className="btn btn-sm-ghost" title="Edit template" aria-label={`Edit template ${t.name}`} onClick={() => { setErr(''); setForm({ mode:'edit', name:t.name, crit:t.crit, critical:!!t.critical, assets:[...t.assets], draft:'' }) }} style={{ padding:'3px 8px' }}><Edit2 size={12}/></button>
                        {o === 'changed' && <button className="btn btn-sm-ghost" title="Kembalikan ke bawaan" aria-label={`Kembalikan ${t.name} ke bawaan`} onClick={() => restore(t.name)} style={{ padding:'3px 8px' }}><RotateCcw size={12}/></button>}
                        <button className="btn btn-sm-ghost" title={n ? `Masih dipakai ${n} ruang` : 'Hapus klasifikasi'} aria-label={`Hapus klasifikasi ${t.name}`} disabled={n > 0} onClick={() => setConfirm({ kind:'delete', name:t.name })} style={{ padding:'3px 8px', color: n ? 'var(--text-300)' : 'var(--down)', opacity: n ? 0.45 : 1 }}><Trash2 size={12}/></button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
        <div style={{ padding:'0 16px 10px' }}><SourceNote>bawaan produk, bisa disesuaikan per pelanggan. Saat klasifikasi dipilih di Gedung & Ruang, criticality dan penanda zona kritikal terisi dari sini dan masih bisa diubah per ruang. Aset diharapkan dipilih dari daftar jenis aset, sehingga kelengkapan aset per zona (lihat BMS Monitoring dan Gedung & Ruang) dicocokkan persis menurut jenisnya. Mengubah template tidak mengubah ruang yang sudah punya data. Klasifikasi yang masih dipakai tidak bisa dihapus.</SourceNote></div>
      </div>

      {form && (
        <Modal title={form.mode === 'add' ? 'Tambah Klasifikasi' : `Edit template — ${form.name}`} onClose={() => setForm(null)} onSave={save} saveLabel={form.mode === 'add' ? 'Tambah' : 'Simpan'} width={540}>
          {form.mode === 'add' && <Field label="Nama klasifikasi" wide><input className="input" placeholder="cth. Laboratorium" value={form.name} onChange={e => { setErr(''); setForm(f => ({ ...f, name:e.target.value })) }}/></Field>}
          <Field label="Criticality bawaan"><SearchSelect ariaLabel="Criticality bawaan" value={form.crit} onChange={v => setForm(f => ({ ...f, crit:v }))} options={['Tinggi', 'Sedang', 'Rendah'].map(c => ({ value:c, label:c }))}/></Field>
          <label style={{ display:'flex', alignItems:'center', gap:8, fontSize:12, color:'var(--text-200)', paddingTop:22 }}>
            <input className="input" type="checkbox" checked={!!form.critical} onChange={e => setForm(f => ({ ...f, critical:e.target.checked }))}/> Ditandai zona kritikal
          </label>
          <div style={{ gridColumn:'1 / -1' }}>
            <div style={{ fontSize:12, color:'var(--text-300)', marginBottom:6 }}>Aset yang diharapkan ada · {form.assets.length} dipilih</div>
            <div style={{ display:'flex', gap:6, flexWrap:'wrap', minHeight:26, marginBottom:8 }}>
              {form.assets.length === 0 && <span style={{ fontSize:11.5, color:'var(--text-300)' }}>Belum ada yang dipilih.</span>}
              {form.assets.map(a => (
                <span key={a} className="tag" style={{ fontSize:11, display:'inline-flex', alignItems:'center', gap:4 }}>{a}
                  <button aria-label={`Hapus ${a}`} onClick={() => toggleAsset(a)} style={{ background:'none', border:'none', color:'var(--text-300)', cursor:'pointer', padding:0, display:'flex' }}><X size={11}/></button>
                </span>
              ))}
            </div>
            <div style={{ position:'relative', marginBottom:6 }}>
              <Search size={13} style={{ position:'absolute', left:10, top:10, color:'var(--text-300)' }}/>
              <input className="input" aria-label="Cari jenis aset" style={{ paddingLeft:30 }} placeholder="Cari jenis aset atau kategori..." value={form.draft} onChange={e => setForm(s => ({ ...s, draft:e.target.value }))}/>
            </div>
            <div role="listbox" aria-multiselectable="true" aria-label="Pilih jenis aset" style={{ border:'1px solid var(--border-base)', borderRadius:'var(--radius)', background:'var(--bg-overlay)', maxHeight:200, overflowY:'auto', padding:'4px 0' }}>
              {shownTypes.length === 0 && <div style={{ padding:'10px 12px', fontSize:12, color:'var(--text-300)' }}>Tidak ada jenis aset yang cocok.</div>}
              {BLD_CATEGORIES.filter(c => shownTypes.some(t => t.cat === c)).map(c => (
                <div key={c}>
                  <div style={{ padding:'5px 12px 2px', fontSize:10, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.05em' }}>{c}</div>
                  {shownTypes.filter(t => t.cat === c).map(t => (
                    <label key={t.name} role="option" aria-selected={form.assets.includes(t.name)} style={{ display:'flex', alignItems:'center', gap:8, padding:'4px 12px 4px 22px', fontSize:12, color:'var(--text-100)', cursor:'pointer' }}>
                      <input className="input" type="checkbox" checked={form.assets.includes(t.name)} onChange={() => toggleAsset(t.name)}/>{t.name}
                    </label>
                  ))}
                </div>
              ))}
            </div>
            {form.assets.some(a => !types.some(t => t.name === a)) && <div style={{ fontSize:10.5, color:'var(--warn)', marginTop:6 }}>Ada butir lama berupa teks bebas ({form.assets.filter(a => !types.some(t => t.name === a)).join(', ')}). Ganti dengan jenis aset dari daftar supaya kelengkapan dihitung tepat.</div>}
          </div>
          {err && <div style={{ gridColumn:'1 / -1', fontSize:11.5, color:'var(--down)' }}>{err}</div>}
        </Modal>
      )}

      {confirm && (
        <Modal title={confirm.kind === 'reset-all' ? 'Kembalikan semua template ke bawaan?' : `Hapus klasifikasi ${confirm.name}?`} saveLabel={confirm.kind === 'reset-all' ? 'Kembalikan' : 'Hapus'} onClose={() => setConfirm(null)} onSave={doConfirm} width={440}>
          <div style={{ gridColumn:'1 / -1', fontSize:12, color:'var(--text-200)', lineHeight:1.6 }}>
            {confirm.kind === 'reset-all'
              ? 'Semua perubahan pada template bawaan dibatalkan dan klasifikasi buatan sendiri dihapus. Ruang yang sudah punya data tidak berubah.'
              : 'Klasifikasi ini tidak lagi muncul sebagai pilihan di Gedung & Ruang.'}
          </div>
        </Modal>
      )}
    </div>
  )
}
