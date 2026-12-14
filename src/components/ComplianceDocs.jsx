import { useState, useEffect, useRef } from 'react'
import { FileText, Upload, Trash2 } from 'lucide-react'
import { docsFor, addDoc, removeDoc, DOC_TYPES, daysToExpiry } from '../lib/documents'

const expiryBadge = (iso) => {
  const d = daysToExpiry(iso)
  if (d == null) return <span className="badge">tanpa kedaluwarsa</span>
  if (d < 0)   return <span className="badge badge-critical">Kedaluwarsa {Math.abs(d)}h</span>
  if (d <= 30) return <span className="badge badge-warn">{d === 0 ? 'Hari ini' : `${d} hari lagi`}</span>
  return <span className="badge badge-up">Valid</span>
}


// Repositori dokumen compliance per entitas (aset / kendaraan / driver):
// upload dokumen + pantau kedaluwarsa. Selaras Compliance / Document Repository.
export default function ComplianceDocs({ tenantId, kind, entityId }) {
  const [docs, setDocs] = useState([])
  const [type, setType] = useState(DOC_TYPES[kind]?.[0] || 'Lainnya')
  const [expiry, setExpiry] = useState('')
  const fileRef = useRef(null)

  useEffect(() => { setDocs(docsFor(tenantId, kind, entityId)) }, [tenantId, kind, entityId])

  const onPick = (e) => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setDocs(addDoc(tenantId, kind, entityId, { type, name: file.name, expiry: expiry || null }))
    setExpiry('')
  }
  const onRemove = (id) => setDocs(removeDoc(tenantId, kind, entityId, id))

  const soon = docs.filter(d => { const x = daysToExpiry(d.expiry); return x != null && x <= 30 }).length

  return (
    <div>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10 }}>
        <span className="sect-lbl">Dokumen Compliance ({docs.length})</span>
        {soon > 0 && <span className="badge badge-warn">{soon} perlu perhatian</span>}
      </div>

      {/* Upload row */}
      <div style={{ display:'flex', gap:6, marginBottom:12, flexWrap:'wrap', alignItems:'center' }}>
        <select className="select" aria-label="Jenis dokumen" value={type} onChange={e => setType(e.target.value)} style={{ flex:'1 1 120px' }}>
          {(DOC_TYPES[kind] || ['Lainnya']).map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <input className="input" aria-label="Tanggal kedaluwarsa" type="date" value={expiry} onChange={e => setExpiry(e.target.value)} style={{ flex:'1 1 130px' }} title="Kedaluwarsa (opsional)"/>
        <input ref={fileRef} type="file" onChange={onPick} style={{ display:'none' }}/>
        <button className="btn-sm-outline" onClick={() => fileRef.current?.click()} style={{ display:'flex', alignItems:'center', gap:5, whiteSpace:'nowrap' }}>
          <Upload size={12}/> Unggah File
        </button>
      </div>

      {/* Document list */}
      {docs.length === 0
        ? <div style={{ fontSize:11.5, color:'var(--text-300)', fontStyle:'italic', padding:'8px 0' }}>Belum ada dokumen. Unggah STNK/KIR/garansi/sertifikat/kalibrasi/sanitasi di sini.</div>
        : <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            {docs.map(d => (
              <div key={d.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'9px 11px', background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:'var(--radius)' }}>
                <FileText size={16} style={{ color:'var(--cyan)', flexShrink:0 }}/>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:2 }}>
                    <span style={{ fontSize:12, fontWeight:600, color:'var(--text-100)' }}>{d.type}</span>
                    {expiryBadge(d.expiry)}
                  </div>
                  <div style={{ fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                    {d.name}{d.expiry ? ` · exp ${d.expiry}` : ''} · diunggah {d.uploaded}
                  </div>
                </div>
                <button className="btn-sm-ghost" aria-label={`Hapus ${d.type}`} onClick={() => onRemove(d.id)} title="Hapus dokumen" style={{ flexShrink:0, color:'var(--down)' }}>
                  <Trash2 size={13}/>
                </button>
              </div>
            ))}
          </div>}
    </div>
  )
}
