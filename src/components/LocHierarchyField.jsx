import { useState, useEffect } from 'react'
import { loadNodes } from '../lib/locationHierarchy'


// Field Hirarki Lokasi untuk halaman register:
// pilih Site → dropdown berisi site itu + SEMUA turunannya (Gedung/Ruang/Area/…)
// dari menu Hierarki Lokasi. onChange(siteId, nodeName).
// byId: nilai yang disimpan = identitas lokasi (bukan nama), supaya dua "Lantai 1"
// di gedung berbeda tidak tertukar. Nilai lama berupa nama tetap dikenali.
export default function LocHierarchyField({ tenantId, siteId, node, onChange, byId = false }) {
  const [nodes, setNodes] = useState([])
  useEffect(() => { setNodes(loadNodes(tenantId)) }, [tenantId])

  const siteNodes = nodes.filter(n => n.levelCode === 'SITE')
  const subtree = (() => {
    if (!siteId) return []
    const root = siteNodes.find(n => n.id === siteId)
    if (!root) return []
    const out = [root]; const q = [root.id]
    while (q.length) { const pid = q.shift(); nodes.filter(n => n.parentId === pid).forEach(c => { out.push(c); q.push(c.id) }) }
    return out
  })()
  // Kedalaman relatif ke site (untuk indentasi opsi).
  const depthOf = (n) => { let d = 0, cur = n; while (cur && cur.id !== siteId) { cur = nodes.find(x => x.id === cur.parentId); d++ } return d }

  const cur = byId ? (subtree.find(n => n.id === node) || subtree.find(n => n.name === node)) : null

  return (
    <>
      <label style={{ display:'flex', flexDirection:'column', gap:5 }}>
        <span style={{ fontSize:11, color:'var(--text-300)' }}>Site (Hierarki Lokasi)</span>
        <select className="select" value={siteId || ''} onChange={e => onChange(e.target.value, '')}>
          <option value="">{siteNodes.length ? '— pilih site —' : '— belum ada site di Hierarki Lokasi —'}</option>
          {siteNodes.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      {siteId && (
        <label style={{ display:'flex', flexDirection:'column', gap:5 }}>
          <span style={{ fontSize:11, color:'var(--text-300)' }}>Hirarki Lokasi (site + turunan)</span>
          <select className="select" value={byId ? (cur?.id || '') : (node || '')} onChange={e => onChange(siteId, e.target.value)}>
            <option value="">{subtree.length ? '— pilih node —' : '— belum ada node di bawah site —'}</option>
            {subtree.map(n => <option key={n.id} value={byId ? n.id : n.name}>{'  '.repeat(depthOf(n))}{n.name}</option>)}
          </select>
        </label>
      )}
    </>
  )
}
