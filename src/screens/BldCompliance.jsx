import SearchSelect from '../components/SearchSelect'
import DocUpload from '../components/DocUpload'
import { useState, useEffect, useId, cloneElement } from 'react'
import { ShieldCheck, Plus, X, Edit2, Trash2, Search, AlertTriangle } from 'lucide-react'
import {
  loadCompliance, addCompliance, updateCompliance, removeCompliance, nextComplianceCode,
  complianceStatus, complianceSeverity, daysLeft, isLifeSafety, COMPLIANCE_CATEGORIES, STATUS_META, EXPIRING_DAYS,
} from '../lib/bldCompliance'
import { loadBldSystems, assetName } from '../lib/bldSystems'
import { ELEVATORS } from './BldBms'

// ── Building · Compliance & Certification (FR-BLD-017, FR-BLD-007) ───────────
// Register sertifikat & inspeksi wajib. Status dihitung dari tanggal kedaluwarsa.
const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const Field = ({ label, children, wide }) => {
  const id = useId()
  return (
    <label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6, gridColumn: wide ? '1 / -1' : undefined }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {cloneElement(children, { id })}
    </label>
  )
}
const EMPTY = { item:'', category:'Elevator/Escalator', system:'', issuer:'', number:'', issued:'', expiry:'', revoked:false, files:[] }
const sevColor = { Kritis:'var(--down)', Tinggi:'var(--warn)', Sedang:'var(--text-200)' }
const FILTERS = [['all', 'Semua'], ['expired', 'Expired'], ['expiring', 'Expiring Soon'], ['revoked', 'Revoked'], ['valid', 'Valid']]

export default function BldCompliance({ tenantId }) {
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [confirmDel, setConfirmDel] = useState(null)

  useEffect(() => { setRows(loadCompliance(tenantId)) }, [tenantId])
  // Pilihan aset: semua aset Building + lift/eskalator. Kode lama yang tidak ada di daftar tetap ditampilkan.
  const systemOptions = (() => {
    const map = new Map()
    loadBldSystems(tenantId).forEach(a => map.set(a.code, `${a.code} · ${assetName(a)}`))
    ELEVATORS.forEach(e => { if (!map.has(e.code)) map.set(e.code, `${e.code} · ${e.kind === 'lift' ? 'Lift' : 'Escalator'}`) })
    return [...map.entries()].map(([value, label]) => ({ value, label }))
  })()
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const openAdd = () => { setEditing(null); setForm(EMPTY); setShowForm(true) }
  const openEdit = (c) => { setEditing(c); setForm({ ...EMPTY, ...c }); setShowForm(true) }
  const canSave = form.item.trim() && form.expiry
  const save = () => {
    if (!canSave) return
    const { id, code, ...fields } = form
    setRows(editing ? updateCompliance(tenantId, editing.id, fields) : addCompliance(tenantId, { ...fields, code: nextComplianceCode(tenantId) }))
    setShowForm(false)
  }

  const withSt = rows.map(c => ({ ...c, st: complianceStatus(c), sev: complianceSeverity(c), left: daysLeft(c.expiry) }))
  const count = k => withSt.filter(c => c.st === k).length
  // Urutan: yang paling mendesak di atas (Expired/Revoked, lalu sisa hari paling sedikit).
  const rank = { expired:0, revoked:0, expiring:1, valid:2, unknown:3 }
  const shown = withSt
    .filter(c => filter === 'all' || c.st === filter)
    .filter(c => !search || `${c.code} ${c.item} ${c.category} ${c.system} ${c.issuer}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => rank[a.st] - rank[b.st] || (a.left ?? 0) - (b.left ?? 0))
  const lifeSafetyIssues = withSt.filter(c => (c.st === 'expired' || c.st === 'revoked') && isLifeSafety(c.category))

  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Building · Compliance & Sertifikasi</h1>
        <div className="page-sub">Sertifikat & inspeksi wajib gedung — status dihitung dari tanggal (Expiring Soon ≤ {EXPIRING_DAYS} hari)</div>
      </div>

      <div className="g4 mb-4">
        {[['valid', 'var(--up)'], ['expiring', 'var(--warn)'], ['expired', 'var(--down)'], ['revoked', 'var(--down)']].map(([k, c]) => (
          <div key={k} className="kpi" style={{ cursor:'pointer' }} onClick={() => setFilter(k)}>
            <div className="kpi-label">{STATUS_META[k].l}</div>
            <div className="kpi-value" style={{ color:c }}>{count(k)}</div>
            <ShieldCheck size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {lifeSafetyIssues.length > 0 && (
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:16, padding:'10px 14px', background:'var(--down-dim)', borderRadius:8 }}>
          <AlertTriangle size={14} style={{ color:'var(--down)' }}/>
          <span style={{ fontSize:12, color:'var(--text-100)' }}>
            <b>{lifeSafetyIssues.length} sertifikat life-safety tidak berlaku</b> ({lifeSafetyIssues.map(c => c.system || c.code).join(', ')}) — severity Kritis, tidak dapat di-suppress (FR-BLD-007).
          </span>
        </div>
      )}

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <span className="sect-lbl">Register Sertifikat & Inspeksi</span>
          <div style={{ display:'flex', gap:4 }}>
            {FILTERS.map(([k, l]) => (
              <button key={k} className={`btn ${filter === k ? 'btn-sm-primary' : 'btn-sm-ghost'}`} onClick={() => setFilter(k)} style={{ padding:'3px 9px', fontSize:11 }}>{l}</button>
            ))}
          </div>
          <Search size={13} style={{ color:'var(--text-300)' }}/>
          <input className="input" aria-label="Cari sertifikat" placeholder="Cari item / sistem / penerbit..." value={search} onChange={e => setSearch(e.target.value)} style={{ width:200, padding:'5px 10px', fontSize:12 }}/>
          <button className="btn btn-sm-primary" style={{ marginLeft:'auto' }} onClick={openAdd}><Plus size={13}/> Tambah Sertifikat</button>
        </div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Kode</th><th>Item</th><th>Kategori</th><th>Sistem</th><th>Penerbit / No.</th><th>Berlaku s.d.</th><th>Sisa Hari</th><th>Status</th><th>Severity</th><th>Aksi</th></tr></thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={10} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Tidak ada sertifikat</td></tr>}
              {shown.map(c => (
                <tr key={c.id}>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)' }}>{c.code}</td>
                  <td style={{ fontSize:12, color:'var(--text-100)' }}>{c.item}{isLifeSafety(c.category) && <span className="badge badge-critical" style={{ fontSize:8.5, marginLeft:6 }}>life-safety</span>}</td>
                  <td style={{ fontSize:11.5, color:'var(--text-300)' }}>{c.category}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-200)' }}>{c.system || '—'}</td>
                  <td style={{ fontSize:11 }}><div style={{ color:'var(--text-200)' }}>{c.issuer || '—'}</div><div style={{ fontFamily:'var(--font-mono)', fontSize:10, color:'var(--text-300)' }}>{c.number}</div></td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{c.expiry}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, fontWeight:600, color: c.left == null ? 'var(--text-300)' : c.left < 0 ? 'var(--down)' : c.left <= EXPIRING_DAYS ? 'var(--warn)' : 'var(--up)' }}>{c.left == null ? '—' : `${c.left} hari`}</td>
                  <td><span className={`badge ${STATUS_META[c.st].c}`} style={{ fontSize:9 }}>{STATUS_META[c.st].l}</span></td>
                  <td style={{ fontSize:11, fontWeight:600, color: sevColor[c.sev] || 'var(--text-300)' }}>{c.sev}</td>
                  <td>
                    <div style={{ display:'flex', gap:4 }}>
                      <button className="btn btn-sm-ghost" title="Edit / perpanjang" aria-label={`Edit ${c.code}`} onClick={() => openEdit(c)} style={{ padding:'3px 7px' }}><Edit2 size={12}/></button>
                      <button className="btn btn-sm-ghost" title="Hapus" aria-label={`Hapus ${c.code}`} onClick={() => setConfirmDel(c)} style={{ padding:'3px 7px', color:'var(--down)' }}><Trash2 size={12}/></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
        <div style={{ padding:'8px 16px', fontSize:10.5, color:'var(--text-300)', fontStyle:'italic', borderTop:'1px solid var(--border-dim)' }}>
          Perpanjangan dicatat dengan mengedit tanggal berlaku. Dokumen sertifikat dilampirkan lewat Document repository (FR-SPF-007) — belum ada di prototype.
        </div>
      </div>

      {showForm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setShowForm(false) }}>
          <div role="dialog" aria-modal="true" aria-label={editing ? 'Edit Sertifikat' : 'Tambah Sertifikat'} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:560, maxWidth:'94vw', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editing ? `Edit ${editing.code}` : 'Tambah Sertifikat'}</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setShowForm(false)}><X size={14}/></button>
            </div>
            <div style={{ padding:20, display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <Field label="Item Sertifikat / Inspeksi" wide><input className="input" placeholder="cth. Sertifikat Laik Operasi Lift 2" value={form.item} onChange={e => setF('item', e.target.value)}/></Field>
              <Field label="Kategori"><SearchSelect ariaLabel="Kategori sertifikasi" value={form.category} onChange={v => setF('category', v)} options={COMPLIANCE_CATEGORIES.map(([c, ls]) => ({ value:c, label: c + (ls ? ' (life-safety)' : '') }))}/></Field>
              <Field label="Sistem Terkait">
                <SearchSelect ariaLabel="Aset terkait" value={form.system} onChange={v => setF('system', v)} placeholder="— pilih aset —" options={systemOptions}/>
              </Field>
              <Field label="Penerbit"><input className="input" placeholder="cth. Disnaker" value={form.issuer} onChange={e => setF('issuer', e.target.value)}/></Field>
              <Field label="Nomor Sertifikat"><input className="input" value={form.number} onChange={e => setF('number', e.target.value)}/></Field>
              <Field label="Tanggal Terbit"><input className="input" type="date" value={form.issued} onChange={e => setF('issued', e.target.value)}/></Field>
              <Field label="Berlaku s.d."><input className="input" type="date" value={form.expiry} onChange={e => setF('expiry', e.target.value)}/></Field>
              <Field label="Dokumen sertifikat (riwayat versi)" wide><DocUpload value={form.files || []} onChange={v => setF('files', v)} ariaLabel="Unggah sertifikat"/></Field>
              {editing && (
                <label style={{ gridColumn:'1 / -1', display:'flex', alignItems:'center', gap:8, fontSize:12, color:'var(--text-200)', cursor:'pointer' }}>
                  <input className="input" type="checkbox" checked={!!form.revoked} onChange={e => setF('revoked', e.target.checked)}/> Dicabut (Revoked) oleh penerbit
                </label>
              )}
            </div>
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" onClick={() => setShowForm(false)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={save} disabled={!canSave}>{editing ? 'Simpan' : 'Tambah'}</button>
            </div>
          </div>
        </div>
      )}

      {confirmDel && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:95, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setConfirmDel(null) }}>
          <div role="alertdialog" aria-modal="true" aria-label="Hapus sertifikat" style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:400, maxWidth:'92vw', padding:20 }}>
            <div style={{ fontSize:14, fontWeight:700, color:'var(--text-100)', marginBottom:8 }}>Hapus {confirmDel.code}?</div>
            <div style={{ fontSize:12, color:'var(--text-300)', marginBottom:16 }}>Riwayat kepatuhan sertifikat ini ikut hilang. Untuk sertifikat yang dicabut, tandai Revoked saja.</div>
            <div style={{ display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" onClick={() => setConfirmDel(null)}>Batal</button>
              <button className="btn btn-sm-destructive" onClick={() => { setRows(removeCompliance(tenantId, confirmDel.id)); setConfirmDel(null) }}>Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
