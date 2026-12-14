import { useRef } from 'react'
import { Upload, FileText, Trash2 } from 'lucide-react'

// Unggah dokumen dengan riwayat versi. Prototype: yang disimpan adalah metadata (nama, ukuran, tanggal),
// isi berkas belum disimpan. Versi terbaru selalu di atas; unggah baru = versi berikutnya.
const fmtSize = (b) => b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

export default function DocUpload({ value = [], onChange, accept = '.pdf,.jpg,.jpeg,.png,.doc,.docx', ariaLabel = 'Unggah dokumen' }) {
  const ref = useRef(null)
  const list = [...value].sort((a, b) => b.version - a.version)
  const onPick = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const version = (value.reduce((m, d) => Math.max(m, d.version || 0), 0)) + 1
    onChange([...value, { name: f.name, size: f.size, type: f.type, uploadedAt: new Date().toISOString(), version }])
  }
  const remove = (version) => onChange(value.filter(d => d.version !== version))
  return (
    <div style={{ display:'grid', gap:8 }}>
      <div>
        <input ref={ref} type="file" accept={accept} onChange={onPick} aria-label={ariaLabel} style={{ display:'none' }}/>
        <button type="button" className="btn-sm-outline" onClick={() => ref.current?.click()}><Upload size={12}/> {value.length ? 'Unggah versi baru' : 'Unggah dokumen'}</button>
        <span style={{ fontSize:10.5, color:'var(--text-300)', marginLeft:8 }}>PDF, gambar, atau Word</span>
      </div>
      {list.length === 0 && <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Belum ada dokumen.</div>}
      {list.map((d, i) => (
        <div key={d.version} style={{ display:'flex', alignItems:'center', gap:8, padding:'6px 10px', border:'1px solid var(--border-dim)', borderRadius:8, background: i === 0 ? 'var(--bg-overlay)' : 'transparent', fontSize:11.5 }}>
          <FileText size={13} style={{ color:'var(--cyan)', flexShrink:0 }}/>
          <span style={{ flex:1, minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', color:'var(--text-100)' }}>{d.name}</span>
          <span style={{ color:'var(--text-300)', whiteSpace:'nowrap' }}>{fmtSize(d.size)} · {new Date(d.uploadedAt).toLocaleDateString('id-ID')}</span>
          <span className={`badge ${i === 0 ? 'badge-info' : 'badge-unknown'}`} style={{ fontSize:9 }}>{i === 0 ? `v${d.version} · terbaru` : `v${d.version}`}</span>
          <button type="button" className="btn-sm-ghost" aria-label={`Hapus versi ${d.version}`} onClick={() => remove(d.version)} style={{ padding:'2px 6px', color:'var(--down)' }}><Trash2 size={11}/></button>
        </div>
      ))}
    </div>
  )
}
