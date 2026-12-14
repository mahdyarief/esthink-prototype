import { useState, useMemo, useRef, useEffect } from 'react'
import { Search, Loader2 } from 'lucide-react'
import { OBJECT_TYPES, searchObjects } from '../lib/globalSearch'

// Pencarian global di topbar (FR-SPF-026).
// Mencari OBJEK (aset, alert, work order, alamat IP, kendaraan, mesin, alat
// medis) sekaligus halaman. Tiap hasil menampilkan tipe, status, lokasi, dan
// membuka entitasnya langsung. Objek yang di luar scope izin tidak diindeks —
// penyaringan dilakukan di lib/globalSearch saat indeks dibangun.

// Warna badge status disamakan lintas modul supaya terbaca seragam.
const STATUS_TONE = (s = '') => {
  const v = String(s).toLowerCase()
  if (/(down|critical|breakdown|firing|not_ready|offline|decom)/.test(v)) return 'var(--down)'
  if (/(warn|minor|degraded|idle|setup|maintenance|waiting|unregistered|grace)/.test(v)) return 'var(--warn)'
  if (/(up|ok|active|running|ready|closed|resolved|moving|used)/.test(v)) return 'var(--up)'
  return 'var(--text-300)'
}

export default function GlobalSearch({ items, index = [], loading = false, onNavigate, placeholder }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const ref = useRef(null)

  useEffect(() => {
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  // Objek lebih dulu, halaman menyusul — orang mencari data, bukan menu.
  const results = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return []
    const objects = searchObjects(index, s, 10)
    const pages = items
      .filter(it => it.label.toLowerCase().includes(s) || (it.group || '').toLowerCase().includes(s))
      .slice(0, 5)
      .map(it => ({ kind: 'page', id: it.navId, title: it.label, subtitle: it.group, navId: it.navId }))
    return [...objects, ...pages]
  }, [q, index, items])

  const pick = (r) => { if (!r) return; onNavigate(r.navId, r.navParams || null); setQ(''); setOpen(false) }
  const onKey = (e) => {
    if (!open || !results.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); pick(results[hi]) }
    else if (e.key === 'Escape') { setOpen(false) }
  }

  return (
    <div ref={ref} style={{ position:'relative' }}>
      <div style={{ display:'flex', alignItems:'center', gap:6, background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'5px 10px', width:240 }}>
        {loading
          ? <Loader2 size={13} style={{ color:'var(--text-300)', flexShrink:0, animation:'spin 1s linear infinite' }}/>
          : <Search size={13} style={{ color:'var(--text-300)', flexShrink:0 }}/>}
        <input className="input" value={q} onChange={e => { setQ(e.target.value); setOpen(true); setHi(0) }} onFocus={() => setOpen(true)} onKeyDown={onKey}
          placeholder={placeholder || "Cari aset, tiket, IP, kendaraan…"} aria-label="Pencarian global"
          style={{ background:'none', border:'none', outline:'none', boxShadow:'none', height:'auto', padding:0, color:'var(--text-100)', fontSize:12, width:'100%' }}/>
      </div>

      {open && q.trim() && (
        <div role="listbox" aria-label="Hasil pencarian"
          style={{ position:'absolute', top:'calc(100% + 6px)', left:0, background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', minWidth:430, maxWidth:520, maxHeight:420, overflowY:'auto', zIndex:60, boxShadow:'var(--shadow-md)' }}>
          {results.length === 0 ? (
            <div style={{ padding:'10px 12px', fontSize:12, color:'var(--text-300)' }}>
              {loading ? 'Memuat indeks pencarian…' : `Tidak ada hasil untuk "${q}"`}
            </div>
          ) : results.map((r, i) => {
            const meta = OBJECT_TYPES[r.kind] || OBJECT_TYPES.page
            return (
              <div key={`${r.kind}-${r.id}-${i}`} role="option" aria-selected={i === hi} tabIndex={0}
                onClick={() => pick(r)} onKeyDown={e => { if (e.key === 'Enter') pick(r) }} onMouseEnter={() => setHi(i)}
                style={{ padding:'8px 12px', cursor:'pointer', display:'flex', alignItems:'center', gap:10,
                  background: i === hi ? 'var(--bg-overlay)' : 'transparent',
                  borderBottom:'1px solid var(--border-dim)' }}>

                {/* Tipe objek */}
                <span className="tag" style={{ fontSize:9, flexShrink:0, minWidth:64, textAlign:'center' }}>{meta.label}</span>

                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:12.5, color:'var(--text-100)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                    {r.title}
                    {r.kind !== 'page' && r.id !== r.title && (
                      <span style={{ fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--text-300)', marginLeft:6 }}>{r.id}</span>
                    )}
                  </div>
                  {r.subtitle && (
                    <div style={{ fontSize:10.5, color:'var(--text-300)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{r.subtitle}</div>
                  )}
                </div>

                {/* Status + lokasi */}
                <div style={{ flexShrink:0, textAlign:'right' }}>
                  {r.status && (
                    <div style={{ fontSize:10, fontWeight:700, color: STATUS_TONE(r.status), textTransform:'uppercase', letterSpacing:'.03em' }}>{r.status}</div>
                  )}
                  {r.location && <div style={{ fontSize:10, color:'var(--text-300)' }}>{r.location}</div>}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
