import { useState, useEffect, useId, cloneElement } from 'react'
import { Boxes, ArrowLeftRight, Plus, X, Edit2, Trash2, Search, Check, LogIn } from 'lucide-react'
import { loadHcAssets, addHcAsset, updateHcAsset, removeHcAsset, readinessLabel, readinessBadge,
  HC_CLASSES, COLD_UNIT_TYPES, COLD_STORAGE_CATS, BACKUP_POWER, isColdUnit, isFacility, FACILITY_SYSTEMS, CRITICALITY, critOf } from '../lib/hcAssets'
import { loadReadiness, Loans, Requests, Cleaning, REQUEST_STATES, lastLocation, templateFor } from '../lib/hcOps'
import { Modal, SourceNote, SELECT as SEL, fmtWhen } from '../components/HcUi'
import { connectorsFor } from '../lib/connectors'
import { profilesForDomain } from '../lib/deviceProfiles'
import { agentSites } from '../lib/telegraf'
import LocHierarchyField from '../components/LocHierarchyField'

// ── Healthcare · Asset Registry & Allocation (CRUD) ─
const PROTOS = ['MQTT', 'HL7/FHIR', 'BLE', 'RTLS', 'REST', '—']
const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const EMPTY = { code:'', name:'', cls:'Diagnostik', ward:'', site:'', hier_site:'', loc_node:'', vendor:'', acq:'', model:'', serial:'', crit:'Sedang', adminStatus:'Aktif', proto:'—', profileId:'', sys:'Medical Gas',
  // Atribut cold-chain storage (FR-HC-019/021) — dipakai bila kelas = Cold-chain Storage.
  unitType:'Lemari Pendingin', storageCat:'Vaksin', tMin:'2', tMax:'8', alertMin:'15', doorSec:'60', backupPower:'UPS + Genset', connectorCode:'' }

const Field = ({ label, children }) => {
  const id = useId()
  return (
    <label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {cloneElement(children, { id })}
    </label>
  )
}

export default function HcRegistry({ tenantId }) {
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [siteOpts, setSiteOpts] = useState([])   // sites dari Agent Management
  const [loans, setLoans] = useState([])
  const [requests, setRequests] = useState([])
  const [loanForm, setLoanForm] = useState(null)
  const [reqForm, setReqForm] = useState(null)
  const [reqError, setReqError] = useState('')

  useEffect(() => { setRows(loadHcAssets(tenantId)); setSiteOpts(agentSites(tenantId)); setLoans(Loans.load(tenantId)); setRequests(Requests.load(tenantId)) }, [tenantId])
  const profiles = profilesForDomain(tenantId, 'hc')
  const hcConnectors = connectorsFor(tenantId, 'hc')
  const profOf = (id) => profiles.find(p => p.id === id)
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const pickProfile = (id) => setForm(f => ({ ...f, profileId:id, proto: profOf(id)?.protocol || f.proto }))

  const openAdd = () => { setEditing(null); setForm(EMPTY); setSiteOpts(agentSites(tenantId)); setShowForm(true) }
  const openEdit = (d) => { setEditing(d); setSiteOpts(agentSites(tenantId)); setForm({ ...EMPTY, ...d, site:d.site || '', hier_site:d.hier_site || '', loc_node:d.loc_node || '', profileId:d.profileId || '' }); setShowForm(true) }
  const save = () => {
    if (!form.code.trim() || !form.name.trim()) return
    let rec = form
    if (isFacility(form)) {
      const { unitType, storageCat, tMin, tMax, alertMin, doorSec, backupPower, profileVer, ...rest } = form
      rec = rest
    } else if (!isColdUnit(form)) {
      // Atribut cold-chain hanya milik unit cold-chain — jangan ikut tersimpan di alat lain.
      const { unitType, storageCat, tMin, tMax, alertMin, doorSec, backupPower, connectorCode, profileVer, reading, ...rest } = form
      rec = rest
    } else {
      if (Number(form.tMin) >= Number(form.tMax)) return
      // Profil suhu berversi (FR-HC-021): perubahan batas/durasi menaikkan versi.
      const PROFILE_KEYS = ['tMin', 'tMax', 'alertMin', 'doorSec']
      const changed = editing && PROFILE_KEYS.some(k => String(editing[k] ?? '') !== String(form[k] ?? ''))
      rec = { ...form, profileVer: editing ? (Number(editing.profileVer) || 1) + (changed ? 1 : 0) : 1 }
    }
    setRows(editing ? updateHcAsset(tenantId, editing.id, rec) : addHcAsset(tenantId, rec))
    setShowForm(false)
  }
  const del = (d) => setRows(removeHcAsset(tenantId, d.id))

  // Readiness dihitung dari catatan, bukan dipilih di form.
  const calcs = Object.fromEntries(loadReadiness(tenantId).map(a => [a.code, a.calc]))
  const medical = rows.filter(a => !isFacility(a) && !isColdUnit(a))
  const hasOpenLoan = (code) => loans.some(l => l.assetCode === code && !l.in)
  const available = (name) => medical.filter(a => a.name === name && !hasOpenLoan(a.code) && ['READY', 'READY_WITH_WARNING'].includes(calcs[a.code]?.state))
  const checkOut = () => {
    if (!loanForm.assetCode || !loanForm.to.trim() || !loanForm.by.trim()) return
    const a = rows.find(x => x.code === loanForm.assetCode)
    setLoans(Loans.add(tenantId, { ...loanForm, from: lastLocation(tenantId, a, loans).place, out: new Date().toISOString(), in: null }))
    setLoanForm(null)
  }
  const checkIn = (l) => {
    const a = rows.find(x => x.code === l.assetCode)
    setLoans(Loans.update(tenantId, l.id, { in: new Date().toISOString(), returnTo: l.from }))
    // Alat kembali dari ward wajib dibersihkan dulu, bila tipe alatnya mensyaratkan.
    if (a && templateFor(tenantId, a).crit.some(c => c[0] === 'pembersihan')) Cleaning.add(tenantId, { assetCode:l.assetCode, state:'Perlu dibersihkan', at:new Date().toISOString(), by:l.by, source:l.source })
    setRows(loadHcAssets(tenantId))
  }
  const saveRequest = () => {
    const code = 'REQ-' + String(120 + requests.length)
    setRequests(Requests.add(tenantId, { ...reqForm, code, at:new Date().toISOString(), st:'Menunggu', assetCode:'', source:'Input manual' }))
    setReqForm(null)
  }
  const allocate = (r) => {
    setReqError('')
    const cand = available(r.item)
    // Emergency override boleh memakai alat berstatus apa pun yang tidak sedang dipinjam, wajib beralasan (FR-HC-005).
    const pick = cand[0] || (r.emergency ? medical.find(a => a.name === r.item && !hasOpenLoan(a.code)) : null)
    if (!pick) { setReqError(`${r.code}: tidak ada ${r.item} yang siap dan tersedia.`); return }
    setLoans(Loans.add(tenantId, { assetCode:pick.code, from:lastLocation(tenantId, pick, loans).place, to:r.ward, by:r.by, out:new Date().toISOString(), in:null, source:r.emergency ? 'Emergency override' : 'Input manual' }))
    setRequests(Requests.update(tenantId, r.id, { st:'Dialokasikan', assetCode:pick.code }))
  }

  const filtered = rows.filter(d => !search || `${d.code} ${d.name} ${d.ward}`.toLowerCase().includes(search.toLowerCase()))

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Healthcare · Asset Registry & Allocation</h1>
          <div className="page-sub">Registry alat medis, cold chain, fasilitas & utilitas · pergerakan & alokasi</div>
        </div>
        <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Tambah Alat</button>
      </div>

      {/* Registry table (CRUD) */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center' }}>
          <Search size={13} style={{ color:'var(--text-300)' }}/>
          <input className="input" aria-label="Cari alat" placeholder="Cari kode / alat / ward..." value={search} onChange={e => setSearch(e.target.value)} style={{ width:240, padding:'5px 10px', fontSize:12 }}/>
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{filtered.length} aset</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Kode</th><th>Alat</th><th>Kelas</th><th>Criticality</th><th>Lokasi Terakhir</th><th>Vendor</th><th>Readiness</th><th>Skor</th><th>Protokol</th><th>Device Profile</th><th>Aksi</th></tr></thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={11} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Tidak ada alat</td></tr>}
            {filtered.map(d => (
              <tr key={d.id}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)' }}>{d.code}</td>
                <td style={{ fontSize:12, color:'var(--text-100)', fontWeight:500 }}>{d.name}</td>
                <td><span className="tag" style={{ fontSize:9.5 }}>{d.cls}</span></td>
                <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{critOf(d)}</td>
                <td style={{ fontSize:12 }}>{(() => { const l = lastLocation(tenantId, d, loans); return <><div style={{ color:'var(--text-200)' }}>{l.place}</div><div style={{ fontSize:10, color: l.lost ? 'var(--down)' : 'var(--text-300)' }}>{l.source} · confidence {l.confidence}{l.lost ? ' · perlu dicari' : ''}{l.open ? ' · dipinjam' : ''}</div></> })()}</td>
                <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{d.vendor || '—'}</td>
                <td>{calcs[d.code] ? <span className={`badge ${readinessBadge(calcs[d.code].state)}`} title={calcs[d.code].reasons.join('; ')}>{readinessLabel(calcs[d.code].state)}</span> : <span style={{ fontSize:11, color:'var(--text-300)' }}>Lihat Cold-Chain & Facility</span>}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-300)' }}>{calcs[d.code]?.score ?? '—'}</td>
                <td>{d.proto === '—' ? <span style={{ color:'var(--text-300)' }}>?</span> : <span className="tag">{d.proto}</span>}</td>
                <td>{profOf(d.profileId)
                  ? <span style={{ fontSize:11, color:'var(--text-200)' }}>{profOf(d.profileId).name} <span style={{ color:'var(--text-300)', fontFamily:'var(--font-mono)', fontSize:9.5 }}>v{profOf(d.profileId).version}</span></span>
                  : <span style={{ color:'var(--text-300)', fontSize:11 }}>— belum ditautkan —</span>}</td>
                <td>
                  <div style={{ display:'flex', gap:6 }}>
                    <button className="btn btn-sm-ghost" title="Edit" aria-label={`Edit ${d.code}`} onClick={() => openEdit(d)} style={{ padding:'3px 8px' }}><Edit2 size={12}/></button>
                    <button className="btn btn-sm-ghost" title="Hapus" aria-label={`Hapus ${d.code}`} onClick={() => del(d)} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
        {/* Movement / check-in-out (FR-HC-003/004) */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}>
            <ArrowLeftRight size={13} style={{ color:'var(--cyan)' }}/> Pergerakan & Check-in/out
            <button className="btn btn-sm-ghost" style={{ marginLeft:'auto', padding:'2px 8px' }} onClick={() => setLoanForm({ assetCode:medical[0]?.code || '', to:'', by:'', source:'Scan QR' })}><Plus size={12}/> Check-out</button>
          </div>
          {[...loans].sort((a, b) => String(b.out).localeCompare(String(a.out))).slice(0, 6).map(l => (
            <div key={l.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 0', borderBottom:'1px solid var(--border-dim)' }}>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)', width:84 }}>{l.assetCode}</span>
              <div style={{ flex:1 }}><div style={{ fontSize:11.5, color:'var(--text-200)' }}>{l.from} → {l.to}</div><div style={{ fontSize:10, color:'var(--text-300)' }}>{l.by} · {fmtWhen(l.in || l.out)} · {l.source}</div></div>
              {l.in ? <span className="badge badge-up" style={{ fontSize:9 }}>Kembali</span>
                : <button className="btn btn-sm-ghost" aria-label={`Check-in ${l.assetCode}`} onClick={() => checkIn(l)} style={{ padding:'3px 8px', fontSize:11 }}><LogIn size={11}/> Check-in</button>}
            </div>
          ))}
          <SourceNote>scan QR atau input manual perawat/teknisi. Menjadi dasar lokasi terakhir dan utilization.</SourceNote>
        </div>

        {/* Requests / allocation (FR-HC-005) */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}>
            <Boxes size={13} style={{ color:'var(--cyan)' }}/> Permintaan & Alokasi Alat
            <button className="btn btn-sm-ghost" style={{ marginLeft:'auto', padding:'2px 8px' }} onClick={() => setReqForm({ item:medical[0]?.name || '', ward:'', by:'', emergency:false, reason:'' })}><Plus size={12}/> Permintaan</button>
          </div>
          {requests.map(r => (
            <div key={r.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 0', borderBottom:'1px solid var(--border-dim)' }}>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)', width:62 }}>{r.code}</span>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:11.5, color:'var(--text-200)' }}>{r.item} untuk {r.ward}{r.emergency && <span className="badge badge-critical" style={{ fontSize:8.5, marginLeft:6 }}>Emergency</span>}</div>
                <div style={{ fontSize:10, color:'var(--text-300)' }}>{r.by} · siap: {available(r.item).length} unit{r.assetCode ? ` · dialokasikan ${r.assetCode}` : ''}{r.reason ? ` · ${r.reason}` : ''}</div>
              </div>
              {r.st === 'Menunggu'
                ? <><button className="btn btn-sm-primary" aria-label={`Alokasikan ${r.code}`} onClick={() => allocate(r)} style={{ padding:'3px 8px', fontSize:11 }}>Alokasikan</button><button className="btn btn-sm-ghost" aria-label={`Tolak ${r.code}`} onClick={() => setRequests(Requests.update(tenantId, r.id, { st:'Ditolak' }))} style={{ padding:'3px 8px', fontSize:11 }}>Tolak</button></>
                : <span className={`badge ${REQUEST_STATES[r.st]}`} style={{ fontSize:9 }}>{r.st}</span>}
            </div>
          ))}
          {reqError && <div role="alert" style={{ fontSize:11, color:'var(--down)', marginTop:8 }}>{reqError}</div>}
          <SourceNote>permintaan kepala ruang/perawat. Sistem hanya memilih alat yang readiness-nya siap; emergency override wajib beralasan.</SourceNote>
        </div>
      </div>

      {loanForm && (
        <Modal title="Check-out Alat" onClose={() => setLoanForm(null)} onSave={checkOut} canSave={!!loanForm.assetCode && !!loanForm.to.trim() && !!loanForm.by.trim()}>
          <Field label="Alat"><select className="select w-full" style={SEL} value={loanForm.assetCode} onChange={e => setLoanForm(f => ({ ...f, assetCode:e.target.value }))}>{medical.filter(a => !hasOpenLoan(a.code)).map(a => <option key={a.id} value={a.code}>{a.code} · {a.name}</option>)}</select></Field>
          <Field label="Tujuan (ward/ruang)"><input className="input" value={loanForm.to} onChange={e => setLoanForm(f => ({ ...f, to:e.target.value }))}/></Field>
          <Field label="Peminjam"><input className="input" value={loanForm.by} onChange={e => setLoanForm(f => ({ ...f, by:e.target.value }))}/></Field>
          <Field label="Sumber"><select className="select w-full" style={SEL} value={loanForm.source} onChange={e => setLoanForm(f => ({ ...f, source:e.target.value }))}><option>Scan QR</option><option>Input manual</option></select></Field>
        </Modal>
      )}
      {reqForm && (
        <Modal title="Permintaan Alat" onClose={() => setReqForm(null)} onSave={saveRequest} canSave={!!reqForm.item && !!reqForm.ward.trim() && !!reqForm.by.trim() && (!reqForm.emergency || !!reqForm.reason.trim())}>
          <Field label="Jenis Alat"><select className="select w-full" style={SEL} value={reqForm.item} onChange={e => setReqForm(f => ({ ...f, item:e.target.value }))}>{[...new Set(medical.map(a => a.name))].map(n => <option key={n}>{n}</option>)}</select></Field>
          <Field label="Ward Tujuan"><input className="input" value={reqForm.ward} onChange={e => setReqForm(f => ({ ...f, ward:e.target.value }))}/></Field>
          <Field label="Peminta"><input className="input" value={reqForm.by} onChange={e => setReqForm(f => ({ ...f, by:e.target.value }))}/></Field>
          <label style={{ display:'flex', alignItems:'center', gap:8, fontSize:12, color:'var(--text-200)', cursor:'pointer' }}><input className="input" type="checkbox" checked={reqForm.emergency} onChange={e => setReqForm(f => ({ ...f, emergency:e.target.checked }))}/> Emergency override</label>
          {reqForm.emergency && <Field label="Alasan (wajib)" wide><input className="input" value={reqForm.reason} onChange={e => setReqForm(f => ({ ...f, reason:e.target.value }))}/></Field>}
        </Modal>
      )}

      {/* Modal add/edit */}
      {showForm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setShowForm(false) }}>
          <div role="dialog" aria-modal="true" aria-label={editing ? 'Edit Alat' : 'Tambah Alat'} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:620, maxWidth:'94vw', maxHeight:'92vh', overflowY:'auto', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editing ? 'Edit Alat' : 'Tambah Alat'}</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setShowForm(false)}><X size={14}/></button>
            </div>
            <div style={{ padding:'20px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <Field label="Kode Alat"><input className="input" placeholder="cth. HC-VENT-02" value={form.code} onChange={e => setF('code', e.target.value)}/></Field>
              <Field label="Nama Alat"><input className="input" placeholder="cth. Ventilator" value={form.name} onChange={e => setF('name', e.target.value)}/></Field>
              <Field label="Kelas"><select className="select w-full" style={{ cursor:'pointer' }} value={form.cls} onChange={e => setF('cls', e.target.value)}>{HC_CLASSES.map(c => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Ward / Lokasi (teks)"><input className="input" placeholder="cth. ICU" value={form.ward} onChange={e => setF('ward', e.target.value)}/></Field>
              <Field label="Site (dari Agent Management)">
                <select className="select w-full" style={{ cursor:'pointer' }} value={form.site} onChange={e => setF('site', e.target.value)}>
                  <option value="">{siteOpts.length ? '— pilih site —' : '— belum ada site (tambah agent di Agent Management) —'}</option>
                  {form.site && !siteOpts.includes(form.site) && <option value={form.site}>{form.site}</option>}
                  {siteOpts.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <LocHierarchyField tenantId={tenantId} siteId={form.hier_site} node={form.loc_node} onChange={(s,n)=>setForm(f=>({ ...f, hier_site:s, loc_node:n }))}/>
              <Field label="Vendor"><input className="input" placeholder="cth. Dräger" value={form.vendor} onChange={e => setF('vendor', e.target.value)}/></Field>
              <Field label="Tahun Akuisisi"><input className="input" placeholder="cth. 2022" value={form.acq} onChange={e => setF('acq', e.target.value)}/></Field>
              <Field label="Criticality"><select className="select w-full" style={{ cursor:'pointer' }} value={form.crit} onChange={e => setF('crit', e.target.value)}>{CRITICALITY.map(c => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Model"><input className="input" value={form.model} onChange={e => setF('model', e.target.value)}/></Field>
              <Field label="Nomor Seri"><input className="input" value={form.serial} onChange={e => setF('serial', e.target.value)}/></Field>
              <Field label="Status Administratif"><select className="select w-full" style={{ cursor:'pointer' }} value={form.adminStatus} onChange={e => setF('adminStatus', e.target.value)}><option>Aktif</option><option>Dinonaktifkan</option></select></Field>
              {!isFacility(form) && <div style={{ gridColumn:'1 / -1', fontSize:11, color:'var(--text-300)' }}>Readiness tidak dipilih di sini. Status dihitung dari checklist, kalibrasi, PM, dan pembersihan.</div>}
              {isFacility(form) && (
                <div style={{ gridColumn:'1 / -1', display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, padding:12, background:'var(--bg-overlay)', borderRadius:8, border:'1px solid var(--border-dim)' }}>
                  <Field label="Sistem"><select className="select w-full" style={{ cursor:'pointer' }} value={form.sys} onChange={e => setF('sys', e.target.value)}>{FACILITY_SYSTEMS.map(c => <option key={c}>{c}</option>)}</select></Field>
                  <Field label="Connector Sumber Data"><select className="select w-full" style={{ cursor:'pointer' }} value={form.connectorCode} onChange={e => setF('connectorCode', e.target.value)}><option value="">— belum ditautkan (Not Available) —</option>{hcConnectors.map(c => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</select></Field>
                </div>
              )}
              {isColdUnit(form) && (
                <div style={{ gridColumn:'1 / -1', display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:12, padding:12, background:'var(--bg-overlay)', borderRadius:8, border:'1px solid var(--border-dim)' }}>
                  <div style={{ gridColumn:'1 / -1', fontSize:11.5, fontWeight:600, color:'var(--text-100)' }}>
                    Cold-chain Storage <span style={{ fontWeight:400, color:'var(--text-300)' }}>— registry & profil suhu (FR-HC-019/021){editing ? ` · profil v${editing.profileVer || 1}` : ''}</span>
                  </div>
                  <Field label="Jenis Unit"><select className="select w-full" style={{ cursor:'pointer' }} value={form.unitType} onChange={e => setF('unitType', e.target.value)}>{COLD_UNIT_TYPES.map(c => <option key={c}>{c}</option>)}</select></Field>
                  <Field label="Kategori Penyimpanan"><select className="select w-full" style={{ cursor:'pointer' }} value={form.storageCat} onChange={e => setF('storageCat', e.target.value)}>{COLD_STORAGE_CATS.map(c => <option key={c}>{c}</option>)}</select></Field>
                  <Field label="Daya Cadangan"><select className="select w-full" style={{ cursor:'pointer' }} value={form.backupPower} onChange={e => setF('backupPower', e.target.value)}>{BACKUP_POWER.map(c => <option key={c}>{c}</option>)}</select></Field>
                  <Field label="Suhu Min (°C)"><input className="input" type="number" step="0.1" value={form.tMin} onChange={e => setF('tMin', e.target.value)}/></Field>
                  <Field label="Suhu Max (°C)"><input className="input" type="number" step="0.1" value={form.tMax} onChange={e => setF('tMax', e.target.value)}/></Field>
                  <Field label="Alert setelah (menit)"><input className="input" type="number" min="1" value={form.alertMin} onChange={e => setF('alertMin', e.target.value)}/></Field>
                  <Field label="Toleransi pintu (detik)"><input className="input" type="number" min="0" value={form.doorSec} onChange={e => setF('doorSec', e.target.value)}/></Field>
                  <label style={{ gridColumn:'2 / -1', display:'flex', flexDirection:'column', gap:6 }}>
                    <span style={{ fontSize:12, color:'var(--text-300)' }}>Connector Sensor Suhu</span>
                    <select className="select w-full" style={{ cursor:'pointer' }} value={form.connectorCode} onChange={e => setF('connectorCode', e.target.value)}>
                      <option value="">— belum ditautkan (data tidak tersedia) —</option>
                      {hcConnectors.map(c => <option key={c.code} value={c.code}>{c.code} · {c.name} ({c.protocol})</option>)}
                    </select>
                  </label>
                  {Number(form.tMin) >= Number(form.tMax) && <div style={{ gridColumn:'1 / -1', fontSize:11, color:'var(--down)' }}>Suhu min harus lebih kecil dari suhu max.</div>}
                </div>
              )}
              <label style={{ gridColumn:'1 / -1', display:'flex', flexDirection:'column', gap:6 }}>
                <span style={{ fontSize:12, color:'var(--text-300)' }}>Device Profile Type <span style={{ color:'var(--text-300)' }}>— warisi template mapping</span></span>
                <select className="select w-full" style={{ cursor:'pointer' }} value={form.profileId} onChange={e => pickProfile(e.target.value)}>
                  <option value="">— pilih device profile type —</option>
                  {profiles.map(p => <option key={p.id} value={p.id}>{p.assetType} · {p.name} ({p.protocol})</option>)}
                </select>
                {profOf(form.profileId) && (
                  <span style={{ fontSize:10.5, color:'var(--up)', display:'inline-flex', alignItems:'center', gap:5, marginTop:2 }}>
                    <Check size={11}/> Mewarisi {profOf(form.profileId).channels.length} mapping dari template (v{profOf(form.profileId).version}) · protokol diset otomatis. Kelola di Settings → Device Profile Type.
                  </span>
                )}
              </label>
            </div>
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" onClick={() => setShowForm(false)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={save} disabled={!form.code.trim() || !form.name.trim() || (isColdUnit(form) && Number(form.tMin) >= Number(form.tMax))}>{editing ? 'Simpan' : 'Tambah'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
