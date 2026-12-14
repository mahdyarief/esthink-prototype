import { useState, useEffect } from 'react'
import { Layers, Plus, Trash2, CornerDownRight, FolderTree } from 'lucide-react'
import {
  loadGroups, saveGroups, newGroupId, flattenTree, pathOf,
  descendantsOf, groupAndDescendantNames, childrenOf,
} from '../lib/groups'

// Contoh hierarki untuk membantu memvisualkan (dipakai tombol "Muat Contoh").
const EXAMPLE = () => {
  const it = newGroupId(), net = newGroupId(), srv = newGroupId(), fleet = newGroupId()
  return [
    { id: it,    name: 'IT Department',   parentId: null },
    { id: net,   name: 'Network Team',    parentId: it },
    { id: srv,   name: 'Server Team',     parentId: it },
    { id: newGroupId(), name: 'Core Network', parentId: net },
    { id: newGroupId(), name: 'Edge Network', parentId: net },
    { id: fleet, name: 'Fleet Department', parentId: null },
    { id: newGroupId(), name: 'Jakarta Fleet', parentId: fleet },
    { id: newGroupId(), name: 'Bandung Fleet', parentId: fleet },
  ]
}

// Settings ▸ Group / Departemen — dimensi organisasi (parent → child per departemen).
// Dimensi lokasi ada di menu terpisah "Hierarki Lokasi". Grup ini jadi
// basis kuota AI Chat & filter, dan muncul di semua menu berfilter grup.
export default function TopologyGroupSettings({ tenantId }) {
  const [groups, setGroups]   = useState([])
  const [name, setName]       = useState('')
  const [parentId, setParentId] = useState('')   // '' = root
  const [err, setErr]         = useState(null)
  const [scopeId, setScopeId] = useState('')      // grup untuk pratinjau cakupan

  useEffect(() => { setGroups(loadGroups(tenantId)) }, [tenantId])

  const persist = (next) => { setGroups(next); saveGroups(tenantId, next); setErr(null) }

  const addGroup = () => {
    const nm = name.trim()
    if (!nm) return
    if (groups.some(g => g.name.toLowerCase() === nm.toLowerCase())) { setErr('Nama grup sudah dipakai.'); return }
    persist([...groups, { id: newGroupId(), name: nm, parentId: parentId || null }])
    setName(''); // pertahankan parent supaya mudah menambah beberapa anak sekaligus
  }

  // Hapus grup → anak-anaknya dinaikkan ke parent grup yang dihapus (tak ada yatim).
  const removeGroup = (id) => {
    const g = groups.find(x => x.id === id)
    if (!g) return
    persist(groups.filter(x => x.id !== id).map(x => x.parentId === id ? { ...x, parentId: g.parentId } : x))
    if (scopeId === id) setScopeId('')
  }

  const rows = flattenTree(groups)
  const scopeNames = scopeId ? groupAndDescendantNames(groups, scopeId) : []
  const scopeDesc  = scopeId ? descendantsOf(groups, scopeId).length : 0

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Group / Departemen</h1>
          <div className="page-sub">Dimensi organisasi (per departemen/divisi) — terpisah dari lokasi. Memilih grup induk mencakup grup di bawahnya · basis kuota AI Chat &amp; filter</div>
        </div>
        {groups.length === 0 && (
          <button className="btn btn-sm-outline" onClick={()=>persist(EXAMPLE())}><FolderTree size={13}/> Muat Contoh</button>
        )}
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1.3fr 1fr',gap:16,alignItems:'start'}}>
        {/* ── Kelola grup ── */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">Struktur Grup</div>

          {/* Form tambah */}
          <div style={{display:'grid',gridTemplateColumns:'1fr auto',gap:8,marginBottom:6}}>
            <input className="input" value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter') addGroup() }}
              placeholder="Nama grup/departemen baru…"
              style={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'8px 10px',fontSize:12.5,color:'var(--text-100)'}}/>
            <button className="btn btn-sm-primary" onClick={addGroup}><Plus size={13}/> Tambah</button>
          </div>
          <label style={{display:'flex',alignItems:'center',gap:8,marginBottom:16}}>
            <span style={{fontSize:11,color:'var(--text-300)',whiteSpace:'nowrap'}}>Parent (induk):</span>
            <select className="select w-full" value={parentId} onChange={e=>setParentId(e.target.value)}
              style={{flex:1,background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'6px 9px',fontSize:12,color:'var(--text-100)',cursor:'pointer'}}>
              <option value="">— Root (tanpa induk) —</option>
              {rows.map(g => <option key={g.id} value={g.id}>{`${'  '.repeat(g.depth)}${g.name}`}</option>)}
            </select>
          </label>
          {err && <div style={{fontSize:12,color:'var(--down)',marginBottom:10}}>{err}</div>}

          {/* Pohon */}
          {rows.length === 0 ? (
            <div style={{color:'var(--text-300)',fontSize:12.5,textAlign:'center',padding:'24px 0'}}>Belum ada grup. Tambah grup atau klik “Muat Contoh”.</div>
          ) : (
            <div style={{display:'flex',flexDirection:'column',gap:4}}>
              {rows.map(g => {
                const kids = childrenOf(groups, g.id).length
                return (
                <div key={g.id} style={{
                  display:'flex',alignItems:'center',gap:8,
                  padding:'8px 10px',borderRadius:'var(--radius)',
                  background: g.depth === 0 ? 'var(--bg-overlay)' : 'transparent',
                  border:'1px solid var(--border-dim)',
                  marginLeft: g.depth * 18,
                }}>
                  {g.depth > 0 && <CornerDownRight size={13} style={{color:'var(--text-300)',flexShrink:0}}/>}
                  <span style={{fontSize:12.5,fontWeight: g.depth===0?600:500,color:'var(--text-100)'}}>{g.name}</span>
                  {kids > 0 && <span className="badge badge-cyan" style={{fontSize:9}}>{kids} sub</span>}
                  <button className="btn btn-sm-ghost" aria-label={`Hapus grup ${g.name}`} style={{marginLeft:'auto'}} onClick={()=>removeGroup(g.id)}>
                    <Trash2 size={13} style={{color:'var(--down)'}}/>
                  </button>
                </div>
              )})}
            </div>
          )}
        </div>

        {/* ── Pratinjau cakupan akses ── */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">Cakupan Akses Grup</div>
          <div style={{fontSize:12,color:'var(--text-300)',lineHeight:1.6,marginBottom:12}}>
            User pada sebuah grup dapat melihat data <strong style={{color:'var(--text-200)'}}>grup itu sendiri + semua grup di bawahnya</strong>. Pilih grup untuk melihat cakupannya.
          </div>
          <select className="select w-full" value={scopeId} onChange={e=>setScopeId(e.target.value)}
            style={{width:'100%',background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'8px 10px',fontSize:12.5,color:'var(--text-100)',cursor:'pointer',marginBottom:14}}>
            <option value="">— Pilih grup —</option>
            {rows.map(g => <option key={g.id} value={g.id}>{`${'  '.repeat(g.depth)}${g.name}`}</option>)}
          </select>

          {scopeId ? (
            <div>
              <div style={{fontSize:11,color:'var(--text-300)',marginBottom:6}}>
                Jalur: <span style={{fontFamily:'var(--font-mono)',color:'var(--text-200)'}}>{pathOf(groups, scopeId).join(' / ')}</span>
              </div>
              <div style={{fontSize:12.5,color:'var(--text-100)',marginBottom:8}}>
                Mencakup <strong style={{color:'var(--cyan)'}}>{scopeNames.length}</strong> grup ({scopeDesc} turunan):
              </div>
              <div style={{display:'flex',flexWrap:'wrap',gap:6}}>
                {scopeNames.map(n => <span key={n} className="badge badge-cyan" style={{fontSize:10}}>{n}</span>)}
              </div>
            </div>
          ) : (
            <div style={{color:'var(--text-300)',fontSize:12,textAlign:'center',padding:'16px 0'}}>Belum ada grup dipilih.</div>
          )}
        </div>
      </div>

      <div style={{display:'flex',alignItems:'center',gap:8,marginTop:14,fontSize:11.5,color:'var(--text-300)'}}>
        <Layers size={13} style={{color:'var(--cyan)'}}/>
        Grup muncul di dropdown filter Network Topology &amp; Asset Registry — memilih grup induk otomatis menyertakan data grup di bawahnya.
      </div>
    </div>
  )
}
