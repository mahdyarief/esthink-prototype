import { useState, useEffect, useId, cloneElement } from 'react'
import { MapPin, ChevronRight, ChevronDown, Plus, Edit2, Trash2, X, Info, Layers, Globe, Lock, ArrowRight } from 'lucide-react'
import {
  loadNodes, addNode, renameNode, removeNode, childrenOf,
  LEVEL_TYPES, LEVEL_RULES, DOMAINS, levelType, levelLabel, allowedChildren, allowedRoots, descendantLevels, levelsForDomain, domainsUsing,
  effectiveDomain, lineageDomain, lineageViolation,
} from '../lib/locationHierarchy'
import { Sites as SitesApi } from '../lib/api'
import { locationUsage } from '../lib/locationUsage'

// ── Settings · Hierarki Lokasi (2 dimensi) ───────────────────────
// SATU tree lintas seluruh modul (termasuk ESTHINK: Outlet & Zona adalah node
// di pohon yang sama). Bentuk dibatasi aturan induk-anak per domain.
const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const domBadge = { IT:'badge-cyan', FLEET:'badge-info', MFG:'badge-warn', HC:'badge-up', BLD:'badge-critical' }

const Field = ({ label, children }) => {
  const id = useId()
  return (
    <label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {cloneElement(children, { id })}
    </label>
  )
}

// Kartu pilihan titik-awal pada empty state (US-01): "Mulai dari Negara" / "Mulai dari Site".
const ChoiceCard = ({ icon, title, desc, hint, onClick }) => {
  const [hover, setHover] = useState(false)
  return (
    <button type="button" onClick={onClick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{ textAlign:'left', cursor:'pointer', background:'var(--bg-overlay)',
        border:`1px solid ${hover ? 'var(--cyan)' : 'var(--border-base)'}`, borderRadius:10, padding:'18px 16px',
        display:'flex', flexDirection:'column', gap:5, transition:'border-color .12s, transform .12s, box-shadow .12s',
        transform: hover ? 'translateY(-2px)' : 'none', boxShadow: hover ? '0 10px 28px rgba(0,0,0,.28)' : 'none' }}>
      <div style={{ width:40, height:40, borderRadius:9, background:'var(--cyan-dim)', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:4 }}>{icon}</div>
      <div style={{ fontSize:14, fontWeight:700, color:'var(--text-100)' }}>{title}</div>
      <div style={{ fontSize:11, color:'var(--text-300)', lineHeight:1.5 }}>{desc}</div>
      <div style={{ fontSize:10.5, color: hover ? 'var(--cyan)' : 'var(--text-300)', marginTop:6, fontWeight:600, display:'flex', alignItems:'center', gap:4, transition:'color .12s' }}>{hint} <ArrowRight size={11}/></div>
    </button>
  )
}

export default function LocationHierarchy({ tenantId, lang = 'id', product }) {
  const [nodes, setNodes] = useState([])
  // Shell ESTHINK membuka langsung pada cabang retail — bukan seluruh pohon.
  const [domain, setDomain] = useState(product === 'esthink' ? 'ESTHINK' : 'ALL')
  const [showGeo, setShowGeo] = useState(true)
  const [expanded, setExpanded] = useState(new Set())
  const [dialog, setDialog] = useState(null)   // {mode:'add'|'edit', parent?, node?}
  const [form, setForm] = useState({ levelCode:'', name:'' })
  const [err, setErr] = useState('')
  const [siteOpts, setSiteOpts] = useState([])   // nama site dari menu Sites (untuk level SITE)

  useEffect(() => {
    const n = loadNodes(tenantId); setNodes(n); setExpanded(new Set(n.map(x => x.id)))
    SitesApi.list(tenantId).then(rows => setSiteOpts((rows || []).filter(r => r.active !== false).map(r => r.name).filter(Boolean))).catch(() => setSiteOpts([]))
  }, [tenantId])
  const L = (code) => levelLabel(code, lang === 'en' ? 'en' : 'id')

  // Filter view: level yang muncul di domain + toggle geografis.
  const inView = (n) => (domain === 'ALL' || levelsForDomain(domain).includes(n.levelCode)) && (showGeo || !levelType(n.levelCode)?.geo)
  const visible = nodes.filter(inView)
  const vset = new Set(visible.map(n => n.id))
  const roots = visible.filter(n => !n.parentId || !vset.has(n.parentId))
  const kids = (id) => visible.filter(n => n.parentId === id)
  const toggle = (id) => setExpanded(s => { const x = new Set(s); x.has(id) ? x.delete(id) : x.add(id); return x })

  const openAdd = (parent) => { const opts = parent ? descendantLevels(parent.levelCode, effectiveDomain(nodes, parent.id, domain)) : allowedRoots(domain); setForm({ levelCode: opts[0] || '', name:'' }); setErr(''); setDialog({ mode:'add', parent }) }
  const openEdit = (node) => { setForm({ levelCode: node.levelCode, name: node.name }); setErr(''); setDialog({ mode:'edit', node }) }
  // Empty state (US-01): buka modal Tambah Root dengan level TERKUNCI (NEGARA/SITE).
  const startFrom = (levelCode) => { setForm({ levelCode, name:'' }); setErr(''); setDialog({ mode:'add', parent:null, lock:true }) }
  const save = () => {
    if (!form.name.trim()) { setErr('Nama wajib diisi'); return }
    if (dialog.mode === 'add') {
      if (!form.levelCode) { setErr('Pilih level type'); return }
      setNodes(addNode(tenantId, { parentId: dialog.parent ? dialog.parent.id : null, levelCode: form.levelCode, name: form.name.trim() }))
    } else {
      setNodes(renameNode(tenantId, dialog.node.id, form.name.trim()))
    }
    setDialog(null)
  }
  const del = (node) => {
    // Lokasi yang masih dipakai tidak boleh hilang: data ruang dan aset akan kehilangan tempatnya.
    const used = locationUsage(tenantId, node)
    if (used.length) { alert(`"${node.name}" tidak bisa dihapus karena masih punya ${used.join(' dan ')}. Kosongkan atau pindahkan dulu.`); return }
    const r = removeNode(tenantId, node.id); if (r.error) { alert(r.error); return } setNodes(r.list)
  }

  // Opsi level saat add (validasi aturan induk-anak per domain).
  const addOpts = dialog?.mode === 'add' ? (dialog.parent ? descendantLevels(dialog.parent.levelCode, effectiveDomain(nodes, dialog.parent.id, domain)) : allowedRoots(domain)) : []
  // Domain yang mengunci subtree induk (mis. apa pun di bawah Rumah Sakit → HC).
  const addLock = dialog?.mode === 'add' && dialog.parent ? lineageDomain(nodes, dialog.parent.id) : null

  const Row = ({ node }) => {
    const children = kids(node.id)
    const hasKids = children.length > 0
    const isOpen = expanded.has(node.id)
    const lt = levelType(node.levelCode)
    const childAllowed = descendantLevels(node.levelCode, effectiveDomain(nodes, node.id, domain))
    const own = lineageDomain(nodes, node.id)          // domain node ini (dari kunci jalur)
    const bad = lineageViolation(nodes, node)          // data lama yang melanggar kunci
    return (
      <div>
        <div style={{ display:'flex', alignItems:'center', gap:8, padding:'7px 8px', borderBottom:'1px solid var(--border-dim)', paddingLeft: 8 + node.depth * 20 }}>
          <button onClick={() => hasKids && toggle(node.id)} aria-label={hasKids ? (isOpen ? 'Tutup' : 'Buka') : ''} style={{ width:18, height:18, display:'flex', alignItems:'center', justifyContent:'center', background:'none', border:'none', cursor: hasKids ? 'pointer' : 'default', color:'var(--text-300)', flexShrink:0 }}>
            {hasKids ? (isOpen ? <ChevronDown size={13}/> : <ChevronRight size={13}/>) : <span style={{ width:6, height:6, borderRadius:'50%', background:'var(--border-base)' }}/>}
          </button>
          <span className={`badge ${lt?.geo ? 'badge-unknown' : 'badge-info'}`} style={{ fontSize:8.5, minWidth:64, textAlign:'center' }}>{lt?.geo && <Globe size={8} style={{ marginRight:3, verticalAlign:'-1px' }}/>}{L(node.levelCode)}</span>
          <span style={{ flex:1, fontSize:12.5, color:'var(--text-100)' }}>{node.name}</span>
          {/* domain node ini — dari kunci jalur induk, BUKAN katalog level */}
          {domain === 'ALL' && (bad
            ? <span className="badge badge-critical" style={{ fontSize:8 }} title={`Cabang ini terkunci di ${bad}; level ${L(node.levelCode)} milik ${domainsUsing(node.levelCode).join('/')}. Pindahkan ke cabang ${domainsUsing(node.levelCode)[0]}.`}>⚠ langgar {bad}</span>
            : own
              ? <span className={`badge ${domBadge[own] || 'badge-info'}`} style={{ fontSize:8 }}>{own}</span>
              : <span className="badge badge-unknown" style={{ fontSize:8, opacity:.55 }} title="Netral — jalurnya belum mengikat ke satu domain">—</span>)}
          <div style={{ display:'flex', gap:4 }}>
            {childAllowed.length > 0 && <button className="btn btn-sm-ghost" title="Tambah sub-lokasi" aria-label={`Tambah sub-lokasi di ${node.name}`} onClick={() => openAdd(node)} style={{ padding:'2px 6px' }}><Plus size={12}/></button>}
            <button className="btn btn-sm-ghost" title="Ganti nama" aria-label={`Ganti nama ${node.name}`} onClick={() => openEdit(node)} style={{ padding:'2px 6px' }}><Edit2 size={11}/></button>
            <button className="btn btn-sm-ghost" title="Hapus" aria-label={`Hapus ${node.name}`} onClick={() => del(node)} style={{ padding:'2px 6px', color:'var(--down)' }}><Trash2 size={11}/></button>
          </div>
        </div>
        {hasKids && isOpen && children.map(c => <Row key={c.id} node={{ ...c, depth: node.depth + 1 }}/>)}
      </div>
    )
  }

  const rootAdd = allowedRoots(domain)

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Hierarki Lokasi</h1>
          <div className="page-sub">Satu tree lokasi untuk <b>seluruh modul</b> · bentuk dibatasi aturan induk-anak per domain. Lokasi &amp; Group = dua dimensi terpisah.</div>
        </div>
        {rootAdd.length > 0 && <button className="btn btn-sm-primary" onClick={() => openAdd(null)}><Plus size={13}/> Tambah Root</button>}
      </div>

      {/* Info 2 dimensi */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16, display:'flex', alignItems:'center', gap:10, padding:'12px 16px' }}>
        <Info size={15} style={{ color:'var(--cyan)', flexShrink:0 }}/>
        <span style={{ fontSize:11.5, color:'var(--text-200)', lineHeight:1.5 }}>
          <b>Dimensi 1 = Lokasi</b> (halaman ini, lintas domain). <b>Dimensi 2 = Group/Departemen</b> (menu terpisah, basis kuota AI Chat). Mesin/Alat/Sistem = <b>aset</b> (bukan node); Sensor = <b>device profile</b>. Layar modul = view terfilter atas tabel ini.
        </span>
      </div>

      {nodes.length === 0 ? (
        /* Empty state (US-01) — tree kosong: dua pilihan titik awal. */
        <div className="card p-[15px] gap-0" style={{ padding:'48px 24px', display:'flex', flexDirection:'column', alignItems:'center', textAlign:'center' }}>
          <div style={{ width:62, height:62, borderRadius:'50%', background:'var(--cyan-dim)', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:16 }}>
            <Layers size={28} style={{ color:'var(--cyan)' }}/>
          </div>
          <h2 style={{ fontSize:17, fontWeight:700, color:'var(--text-100)', marginBottom:6 }}>Belum ada struktur lokasi</h2>
          <p style={{ fontSize:12.5, color:'var(--text-300)', maxWidth:440, lineHeight:1.6, marginBottom:24 }}>
            Susun hierarki lokasi agar aset, agent, dan tiket bisa dikelompokkan per tempat. Pilih titik awal — struktur bisa diubah &amp; ditambah kapan saja.
          </p>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, width:'100%', maxWidth:540 }}>
            <ChoiceCard
              icon={<Globe size={20} style={{ color:'var(--cyan)' }}/>}
              title="Mulai dari Negara"
              desc="Bangun dari atas: Negara → Provinsi → Kota → Site. Cocok untuk organisasi multi-wilayah / lintas negara."
              hint="Buat root Negara"
              onClick={() => startFrom('NEGARA')}
            />
            <ChoiceCard
              icon={<MapPin size={20} style={{ color:'var(--cyan)' }}/>}
              title="Mulai dari Site"
              desc="Langsung dari Site (diambil dari menu Sites). Cocok untuk struktur ringkas / operasi satu kota."
              hint="Buat root Site"
              onClick={() => startFrom('SITE')}
            />
          </div>
          <div style={{ marginTop:22, fontSize:10.5, color:'var(--text-300)', display:'flex', alignItems:'center', gap:6, maxWidth:460, lineHeight:1.5 }}>
            <Info size={13} style={{ flexShrink:0 }}/> Struktur mengikuti aturan induk–anak per domain; level boleh di-skip sesuai kebutuhan.
          </div>
        </div>
      ) : (
       <>
      {/* Filter domain + toggle geografis */}
      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:14, flexWrap:'wrap' }}>
        {DOMAINS.map(d => (
          <button key={d.key} className={`btn ${domain === d.key ? 'btn-sm-primary' : 'btn-sm-outline'}`} onClick={() => setDomain(d.key)}>{d.label}</button>
        ))}
        <button className={`btn ${showGeo ? 'btn-sm-outline' : 'btn-sm-ghost'}`} onClick={() => setShowGeo(g => !g)} title="Sembunyikan level geografis (tenant single-city)" style={{ marginLeft:'auto' }}>
          <Globe size={12}/> {showGeo ? 'Sembunyikan Geo' : 'Tampilkan Geo'}
        </button>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1.7fr 1fr', gap:16, alignItems:'start' }}>
        {/* Tree */}
        <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
          <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:8 }}>
            <MapPin size={13} style={{ color:'var(--cyan)' }}/>
            <span className="sect-lbl" style={{ margin:0 }}>Tree Lokasi — {DOMAINS.find(d => d.key === domain)?.label}</span>
            <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{visible.length} node</span>
          </div>
          <div style={{ maxHeight:'62vh', overflowY:'auto' }}>
            {roots.length === 0 ? <div style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Tidak ada node untuk view ini</div>
              : roots.map(r => <Row key={r.id} node={{ ...r, depth:0 }}/>)}
          </div>
        </div>

        {/* Legenda aturan induk-anak untuk domain terpilih */}
        <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
          <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:8 }}>
            <Layers size={13} style={{ color:'var(--cyan)' }}/>
            <span className="sect-lbl" style={{ margin:0 }}>Aturan Induk → Anak</span>
          </div>
          <div style={{ maxHeight:'62vh', overflowY:'auto' }}>
            <div className="table-container"><table className="table dtable" style={{ width:'100%' }}>
              <thead><tr><th>Domain</th><th>Induk</th><th>Anak</th><th>Wajib</th></tr></thead>
              <tbody>
                {LEVEL_RULES.filter(r => domain === 'ALL' || r.domain === domain || r.domain === 'SHARED').map((r, i) => (
                  <tr key={i}>
                    <td><span className={`badge ${r.domain === 'SHARED' ? 'badge-unknown' : (domBadge[r.domain] || 'badge-info')}`} style={{ fontSize:8.5 }}>{r.domain}</span></td>
                    <td style={{ fontSize:11, color:'var(--text-300)' }}>{r.parent ? L(r.parent) : <i>root</i>}</td>
                    <td style={{ fontSize:11, color:'var(--text-100)' }}>{L(r.child)}{r.max > 1 ? <span style={{ color:'var(--text-300)' }}> ×{r.max}</span> : ''}</td>
                    <td>{r.required ? <span className="badge badge-warn" style={{ fontSize:8.5 }}>wajib</span> : <span style={{ color:'var(--text-300)', fontSize:10 }}>—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <div style={{ fontSize:10, color:'var(--text-300)', fontStyle:'italic', padding:'10px 14px', lineHeight:1.5 }}>
              Contoh kunci: <b>ZONA</b> induknya <b>LANTAI</b> di Building tapi <b>WARD</b> di Healthcare — dua baris aturan berbeda. Ini alasan pakai tabel aturan, bukan urutan level tunggal.
            </div>
          </div>
        </div>
      </div>

       </>
      )}

      {/* Modal add/edit */}
      {dialog && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }} onClick={e => { if (e.target === e.currentTarget) setDialog(null) }}>
          <div role="dialog" aria-modal="true" aria-label={dialog.mode === 'add' ? 'Tambah lokasi' : 'Ganti nama'} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:460, maxWidth:'94vw', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{dialog.mode === 'add' ? (dialog.parent ? `Tambah sub-lokasi di "${dialog.parent.name}"` : 'Tambah lokasi root') : 'Ganti nama'}</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setDialog(null)}><X size={14}/></button>
            </div>
            <div style={{ padding:'20px', display:'flex', flexDirection:'column', gap:14 }}>
              {dialog.mode === 'add' && (
                dialog.lock ? (
                  <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                    <span style={{ fontSize:12, color:'var(--text-300)' }}>Level Type</span>
                    <div className="input" style={{ display:'flex', alignItems:'center', gap:8, cursor:'not-allowed' }}>
                      <Lock size={12} style={{ color:'var(--text-300)', flexShrink:0 }}/>
                      <span className="badge badge-info" style={{ fontSize:9 }}>{L(form.levelCode)}</span>
                      <span style={{ fontSize:11, color:'var(--text-300)', marginLeft:'auto' }}>level terkunci</span>
                    </div>
                  </div>
                ) : (
                  <Field label={dialog.parent ? (addLock ? `Level Type — terkunci di domain ${addLock}` : 'Level Type (level di bawahnya — boleh skip)') : 'Level Type (root — bebas pilih)'}>
                    <select className="select w-full" style={{ cursor:'pointer' }} value={form.levelCode} onChange={e => setForm(f => ({ ...f, levelCode: e.target.value, name: e.target.value === 'SITE' ? '' : f.name }))}>
                      {addOpts.length === 0 && <option value="">— tidak ada level yang diizinkan di sini —</option>}
                      {addOpts.map(c => <option key={c} value={c}>{L(c)} ({c})</option>)}
                    </select>
                  </Field>
                )
              )}
              {dialog.mode === 'edit' && <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Level: <span className="badge badge-info" style={{ fontSize:9 }}>{L(dialog.node.levelCode)}</span></div>}
              {/* Level SITE → pilih dari Location Master; level lain → nama bebas. */}
              {dialog.mode === 'add' && form.levelCode === 'SITE' ? (
                <Field label="Site (dari menu Sites)">
                  <select className="select w-full" style={{ cursor:'pointer' }} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}>
                    <option value="">{siteOpts.length ? '— pilih site —' : '— belum ada site di menu Sites —'}</option>
                    {siteOpts.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Field>
              ) : (
                <>
                  <Field label={form.levelCode === 'NEGARA' ? 'Nama Negara' : 'Nama'}>
                    <input className="input" list={form.levelCode === 'NEGARA' ? 'negara-suggest' : undefined}
                      placeholder={form.levelCode === 'NEGARA' ? 'cth. Indonesia' : 'cth. Gedung B / Lantai 4 / Line C'}
                      value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}/>
                  </Field>
                  {form.levelCode === 'NEGARA' && (
                    <datalist id="negara-suggest">
                      {['Indonesia','Malaysia','Singapura','Thailand','Vietnam','Filipina','Timor Leste','Brunei Darussalam'].map(c => <option key={c} value={c}/>)}
                    </datalist>
                  )}
                </>
              )}
              {err && <div style={{ fontSize:12, color:'var(--down)' }}>{err}</div>}
            </div>
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" onClick={() => setDialog(null)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={save} disabled={!form.name.trim() || (dialog.mode === 'add' && !form.levelCode)}>{dialog.mode === 'add' ? 'Tambah' : 'Simpan'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
