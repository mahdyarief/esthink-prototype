import { useState, useRef } from 'react'
import { ChevronDown, X } from 'lucide-react'

// Dropdown yang bisa diketik untuk mencari. multi=true → pilih banyak (chip bisa dihapus).
// options: [{ value, label, sub?, depth? }]. value: string (single) atau array (multi).
const BOX = { width:'100%', boxSizing:'border-box', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'6px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none' }

export default function SearchSelect({ options, value, onChange, multi = false, placeholder = '— pilih —', disabled = false, ariaLabel, emptyText = 'Tidak ada hasil' }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const vals = multi ? (Array.isArray(value) ? value : []) : (value ? [value] : [])
  const labelOf = (v) => options.find(o => o.value === v)?.label ?? String(v)
  const filtered = options.filter(o => !q || String(o.label).toLowerCase().includes(q.toLowerCase()))
  const pick = (v) => {
    if (multi) onChange(vals.includes(v) ? vals.filter(x => x !== v) : [...vals, v])
    else { onChange(v); setOpen(false); setQ('') }
  }
  const shown = open ? q : (!multi && vals[0] ? labelOf(vals[0]) : '')
  return (
    <div style={{ position:'relative' }}>
      <div onClick={() => { if (!disabled) ref.current?.focus() }}
        style={{ ...BOX, display:'flex', flexWrap:'wrap', gap:6, alignItems:'center', minHeight:34, cursor: disabled ? 'not-allowed' : 'text', opacity: disabled ? .5 : 1 }}>
        {multi && vals.map(v => (
          <span key={v} style={{ display:'inline-flex', alignItems:'center', gap:4, background:'var(--cyan-dim)', color:'var(--text-100)', borderRadius:6, padding:'2px 6px', fontSize:11.5 }}>
            {labelOf(v)}
            <button type="button" aria-label={`Hapus ${labelOf(v)}`} onMouseDown={e => e.preventDefault()} onClick={() => onChange(vals.filter(x => x !== v))}
              style={{ background:'none', border:'none', padding:0, cursor:'pointer', color:'var(--text-300)', display:'flex' }}><X size={11}/></button>
          </span>
        ))}
        <input ref={ref} aria-label={ariaLabel} disabled={disabled} value={shown}
          placeholder={multi && vals.length ? 'Ketik untuk cari…' : placeholder}
          onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
          onChange={e => { setQ(e.target.value); setOpen(true) }}
          onKeyDown={e => { if (e.key === 'Enter' && filtered.length) { e.preventDefault(); pick(filtered[0].value) } if (e.key === 'Escape') setOpen(false) }}
          style={{ flex:1, minWidth:90, border:'none', outline:'none', background:'transparent', color:'var(--text-100)', fontSize:12.5, padding:'2px 0' }}/>
        <ChevronDown size={13} style={{ color:'var(--text-300)', flexShrink:0 }}/>
      </div>
      {open && !disabled && (
        <div role="listbox" aria-multiselectable={multi} style={{ position:'absolute', zIndex:20, left:0, right:0, top:'calc(100% + 4px)', maxHeight:260, overflowY:'auto', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', background:'var(--bg-elevated)', boxShadow:'0 12px 32px rgba(0,0,0,.35)' }}>
          {filtered.length === 0 && <div style={{ padding:'10px 12px', fontSize:12, color:'var(--text-300)' }}>{emptyText}</div>}
          {filtered.map(o => { const on = vals.includes(o.value); return (
            <div key={o.value} role="option" aria-selected={on} onMouseDown={e => { e.preventDefault(); pick(o.value) }}
              style={{ display:'flex', alignItems:'center', gap:8, padding:`6px 12px 6px ${12 + (o.depth || 0) * 14}px`, cursor:'pointer', fontSize:12, background: on ? 'var(--cyan-dim)' : undefined, color:'var(--text-100)' }}>
              {multi && <span style={{ width:14, height:14, borderRadius:3, border:'1px solid var(--border-base)', background: on ? 'var(--cyan)' : 'transparent', flexShrink:0 }}/>}
              <span style={{ flex:1 }}>{o.label}</span>
              {o.sub && <span style={{ fontSize:10, color:'var(--text-300)' }}>{o.sub}</span>}
            </div>) })}
        </div>
      )}
    </div>
  )
}
