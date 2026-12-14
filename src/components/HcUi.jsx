import { useId, cloneElement } from 'react'
import { X } from 'lucide-react'

// Komponen kecil yang dipakai bersama layar Healthcare.
export const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
export const SELECT = { ...INPUT, cursor:'pointer' }

export const Field = ({ label, children, wide }) => {
  const id = useId()
  return (
    <label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6, gridColumn: wide ? '1 / -1' : undefined }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {cloneElement(children, { id })}
    </label>
  )
}

/** Dari mana sebuah angka berasal, tampil di setiap kartu supaya tidak ada data tanpa asal. */
export const SourceNote = ({ children }) => (
  <div style={{ fontSize:10.5, color:'var(--text-300)', fontStyle:'italic', marginTop:8, lineHeight:1.45 }}>Sumber: {children}</div>
)

export const NotAvailable = () => <span style={{ color:'var(--text-300)', fontStyle:'italic' }}>Not Available</span>

export function Modal({ title, onClose, onSave, saveLabel = 'Simpan', canSave = true, width = 560, children }) {
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label={title} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width, maxWidth:'94vw', maxHeight:'92vh', overflowY:'auto', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
        <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{title}</h2>
          <button className="btn-sm-ghost" aria-label="Tutup" onClick={onClose}><X size={14}/></button>
        </div>
        <div style={{ padding:20, display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>{children}</div>
        <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8 }}>
          <button className="btn-sm-outline" onClick={onClose}>Batal</button>
          <button className="btn-sm" onClick={onSave} disabled={!canSave}>{saveLabel}</button>
        </div>
      </div>
    </div>
  )
}

export const fmtWhen = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('id-ID', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' })
}
export const rp = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID')
