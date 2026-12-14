import { useState, useEffect } from 'react'
import { Boxes, Plus, Edit2, Trash2, Search, QrCode, Eye, Printer, MapPin, Upload, Download, ListTree } from 'lucide-react'
import { INPUT, SELECT, Field, Modal, SourceNote, fmtWhen, rp } from '../components/HcUi'
import SearchSelect from '../components/SearchSelect'
import { DETAIL_FIELDS, DOC_STATUS, DOC_KINDS } from '../lib/bldTypeDetails'
import { QrImage, QrLabel, assetUrl } from '../components/AssetQr'
import { loadBldSystems, addBldSystem, updateBldSystem, removeBldSystem, assetName } from '../lib/bldSystems'
import { loadAssetTypes, saveAssetTypes, BLD_CATEGORIES, typeInfo, catOfType, normCat, isLifeSafetyCat, isBuiltinType, parseTypeImport, importTemplate } from '../lib/bldAssetTypes'
import { ensureSampleLinks } from '../lib/bldCompleteness'
import { profilesForDomain } from '../lib/deviceProfiles'
import { loadCompliance, complianceStatus, STATUS_META as CERT_META } from '../lib/bldCompliance'
import { assetPlaces, WorkOrders, PMs, Contracts, healthOf, sysProfile, woOpen, pmStatus, PM_STATUS_META, WO_STATUS_C, contractStatus, BAND_C, HEALTH_WEIGHTS } from '../lib/bldOps'

// ── Building · Asset Registry ────────────────────────────────────────────────
// SATU daftar aset gedung. Kategori = asset type di Device Profile Type; jenis aset
// adalah daftar di bawah tiap kategori (bisa ditambah lewat import berkas).
// BMS Monitoring, Maintenance, Compliance, Health Score,
// dan Wallboard membaca daftar ini. Di sini aset didaftarkan, ditempatkan di lokasi
// (dari Hierarki Lokasi), dan kode QR-nya dicetak untuk dipindai teknisi.
const CRITS = ['Tinggi', 'Sedang', 'Rendah']
// Jenis hubungan antar aset (closed-loop HVAC, VRF, daya, zona). Dipakai untuk analisis dampak dan alert.
const RELATION_TYPES = [
  { key:'chilled', label:'Menyuplai air dingin ke' },
  { key:'condenser', label:'Menyuplai air kondensor ke' },
  { key:'vrf', label:'Unit outdoor VRF untuk unit indoor' },
  { key:'power', label:'Menyuplai daya ke' },
  { key:'zone', label:'Melayani zona' },
]
const ST = { ok:['Normal', 'badge-up'], warn:['Perhatian', 'badge-warn'], crit:['Kritis', 'badge-critical'] }
const DOCS = [['manual', 'Manual'], ['garansi', 'Garansi'], ['asbuilt', 'As-built']]
const critC = { Tinggi:'var(--down)', Sedang:'var(--warn)', Rendah:'var(--text-300)' }
const mono = { fontFamily:'var(--font-mono)', fontSize:11.5 }
const EMPTY = { code:'', name:'', cat:'', type:'', locId:'', locIds:[], relasi:[], detail:{}, serial:'', inService:'', pic:'', vendorServis:'', docSt:{ manual:'N/A', garansi:'N/A', asbuilt:'N/A' }, crit:'Sedang', critTouched:false, vendor:'', installed:'', designLife:'', ratedHours:'', opHours:'', condition:'', docs:{ manual:false, garansi:false, asbuilt:false }, st:'ok', conn:'—', profileId:'' }

// Bacaan historis contoh, tetap sama untuk kode yang sama.
function history(code, n = 14) {
  let h = 7; for (const ch of String(code)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return Array.from({ length:n }, (_, i) => { h = (h * 1103515245 + 12345) >>> 0; return 40 + ((h >>> 16) % 45) + i })
}
const METRIC = { 'HVAC System':'Suhu supply', 'Electrical Power':'Beban', 'Energy/Utility Meter':'Daya aktif', 'Elevator/Escalator':'Jumlah trip', 'Lighting System':'Konsumsi', 'Water/Plumbing':'Tekanan', 'IAQ Sensor':'CO₂' }

export default function BldRegistry({ tenantId, onNavigate }) {
  const [rows, setRows] = useState([])
  const [types, setTypes] = useState([])
  const [places, setPlaces] = useState([])
  const [search, setSearch] = useState('')
  const [relDraft, setRelDraft] = useState({ jenis:'', ke:'' })
  const [form, setForm] = useState(null)
  const [editing, setEditing] = useState(null)
  const [err, setErr] = useState('')
  const [detail, setDetail] = useState(null)
  const [qr, setQr] = useState(null)          // daftar aset yang labelnya ditampilkan
  const [picked, setPicked] = useState(new Set())
  const [confirm, setConfirm] = useState(null)
  const [jenis, setJenis] = useState(false)   // modal daftar & import jenis aset

  useEffect(() => {
    ensureSampleLinks(tenantId)   // aset contoh ditautkan ke lokasinya (sekali)
    setRows(loadBldSystems(tenantId)); setTypes(loadAssetTypes(tenantId)); setPlaces(assetPlaces(tenantId))
  }, [tenantId])
  const wos = WorkOrders.load(tenantId)
  const profiles = profilesForDomain(tenantId, 'bld')
  const placeOf = (s) => places.find(p => p.id === s.locId)
  const locLabel = (s) => { const ids = s.locIds?.length ? s.locIds : [s.locId]; const names = ids.map(id => places.find(p => p.id === id)?.label).filter(Boolean); return names.length ? names.join(' · ') : (s.loc || '') }
  const catOf = (s) => (s.cat && BLD_CATEGORIES.includes(normCat(s.cat)) ? normCat(s.cat) : catOfType(s.type, types))
  const cats = BLD_CATEGORIES
  const profilesFor = (cat) => profiles.filter(p => p.assetType === cat && (p.status || 'Aktif') === 'Aktif')

  const setF = (k, v) => { setErr(''); setForm(f => ({ ...f, [k]: v })) }
  // Kategori berganti → jenis dan device profile dikosongkan, karena keduanya milik kategori lama.
  const pickCat = (cat) => { setErr(''); setForm(f => ({ ...f, cat, type:'', profileId:'', conn:'—' })) }
  // Sumber data mengikuti device profile; tidak dipilih terpisah.
  const pickProfile = (id) => { setErr(''); setForm(f => ({ ...f, profileId:id, conn: profiles.find(p => p.id === id)?.protocol || '—' })) }
  const pickType = (name) => { const t = typeInfo(types, name); setErr(''); setForm(f => ({ ...f, type:name, designLife: t?.life ?? f.designLife, ratedHours: t?.hours ?? '' })) }
  // Usulan awal criticality aset = criticality zonanya, selama belum diubah sendiri.
  // Lokasi bisa lebih dari satu (aset dipakai bersama). Lokasi pertama = lokasi utama untuk criticality.
  // Induk dan turunannya ikut terpilih: pilih Gedung → semua lantai dan ruangnya ikut; lepas Gedung → ikut terlepas.
  const setDetailField = (k, v) => setForm(f => ({ ...f, detail: { ...(f.detail || {}), [k]: v } }))
  const relLabel = (k) => RELATION_TYPES.find(t => t.key === k)?.label || k
  const addRel = () => {
    if (!relDraft.jenis || !relDraft.ke) return
    setForm(f => ({ ...f, relasi: [...(f.relasi || []).filter(r => !(r.jenis === relDraft.jenis && r.ke === relDraft.ke)), { ...relDraft }] }))
    setRelDraft({ jenis:'', ke:'' })
  }
  const subtreeOf = (id) => { const out = [id], q = [id]; while (q.length) { const pid = q.shift(); places.filter(p => p.parentId === pid).forEach(c => { out.push(c.id); q.push(c.id) }) } return out }
  const pickLocs = (ids) => {
    const added = ids.filter(id => !form.locIds.includes(id)), removed = form.locIds.filter(id => !ids.includes(id))
    const next = new Set(ids)
    added.forEach(id => subtreeOf(id).forEach(x => next.add(x)))
    removed.forEach(id => subtreeOf(id).forEach(x => next.delete(x)))
    const list = places.map(p => p.id).filter(id => next.has(id))
    const first = places.find(x => x.id === list[0])
    setErr(''); setForm(f => ({ ...f, locIds:list, locId: list[0] || '', crit: !f.critTouched && first ? first.crit : f.crit }))
  }
  const openAdd = () => { setEditing(null); setErr(''); setForm({ ...EMPTY, docs:{ ...EMPTY.docs } }) }
  const openEdit = (s) => { const p = sysProfile(s); setEditing(s); setErr(''); setForm({ ...EMPTY, code:s.code, name:assetName(s), cat:catOf(s), type:s.type, locId:s.locId || '', locIds: s.locIds || (s.locId ? [s.locId] : []), relasi: s.relasi || [], crit:s.crit || 'Sedang', critTouched:true, vendor:s.vendor || '', installed:p.installed, designLife:p.designLife, ratedHours:s.ratedHours ?? typeInfo(types, s.type)?.hours ?? '', opHours:p.opHours ?? '', condition:p.condition, docs:{ ...p.docs }, st:s.st || 'ok', conn:s.conn || '—', profileId:s.profileId || '' }) }
  const save = () => {
    const code = form.code.trim()
    if (!code || !form.name.trim()) { setErr('Kode dan nama aset wajib diisi'); return }
    if (rows.some(r => r.code.toLowerCase() === code.toLowerCase() && r.id !== editing?.id)) { setErr(`Kode ${code} sudah dipakai aset lain`); return }
    if (!form.type) { setErr('Pilih kategori dan jenis aset'); return }
    const miss = (DETAIL_FIELDS[form.type] || []).filter(d => d.req === 'Wajib' && !String(form.detail?.[d.key] ?? '').trim())
    if (miss.length) { setErr(`Isi dulu: ${miss.map(d => d.label).join(', ')}`); return }
    if (!form.locIds?.length) { setErr('Pilih minimal satu lokasi aset dari Hierarki Lokasi'); return }
    const { critTouched, ...f } = form
    const rec = { ...f, code, name:form.name.trim(), loc: form.locIds.map(id => places.find(p => p.id === id)?.label).filter(Boolean).join(' · '), lifeSafety: isLifeSafetyCat(form.cat),
      opHours: form.opHours === '' ? null : Number(form.opHours), designLife: Number(form.designLife) || '', ratedHours: form.ratedHours === '' || form.ratedHours == null ? '' : Number(form.ratedHours) }
    setRows(editing ? updateBldSystem(tenantId, editing.id, rec) : addBldSystem(tenantId, rec)); setForm(null)
  }
  const askDelete = (s) => {
    const open = wos.filter(w => w.system === s.code && woOpen(w))
    setConfirm({ s, blocked: open.length ? `Masih ada Work Order yang belum selesai: ${open.map(w => w.code).join(', ')}.` : '' })
  }
  const togglePick = (id) => setPicked(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n })

  const filtered = rows.filter(s => !search || `${s.code} ${assetName(s)} ${s.type} ${catOf(s)} ${locLabel(s)} ${s.vendor || ''}`.toLowerCase().includes(search.toLowerCase()))
  const unlinked = rows.filter(s => !placeOf(s))
  const allPicked = filtered.length > 0 && filtered.every(s => picked.has(s.id))

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Building · Asset Registry</h1>
          <div className="page-sub">Satu daftar aset gedung: jenis, lokasi, dokumentasi, dan kode QR untuk teknisi</div>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <button className="btn btn-sm-outline" onClick={() => setJenis(true)}><ListTree size={13}/> Jenis Aset</button>
          <button className="btn btn-sm-outline" disabled={!picked.size} onClick={() => setQr(rows.filter(s => picked.has(s.id)))}><Printer size={13}/> Cetak QR{picked.size ? ` (${picked.size})` : ''}</button>
          <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Tambah Aset</button>
        </div>
      </div>

      <div className="g4 mb-4">
        {[
          { l:'Total Aset', v:rows.length, c:'var(--cyan)', s:`${new Set(rows.map(catOf)).size} kategori` },
          { l:'Perlu Perhatian', v:rows.filter(s => s.st !== 'ok').length, c:'var(--warn)', s:`${rows.filter(s => s.st === 'crit').length} kritis` },
          { l:'Lokasi Belum Ditautkan', v:unlinked.length, c: unlinked.length ? 'var(--warn)' : 'var(--up)', s: unlinked.length ? unlinked.slice(0, 4).map(s => s.code).join(', ') + (unlinked.length > 4 ? ', …' : '') : 'Semua aset punya lokasi' },
          { l:'Life-safety', v:rows.filter(s => isLifeSafetyCat(catOf(s))).length, c:'var(--down)', s:'Work Order wajib pengujian dan approval' },
        ].map(k => (
          <div key={k.l} className="kpi">
            <div className="kpi-label">{k.l}</div>
            <div className="kpi-value" style={{ color:k.c }}>{k.v}</div>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }} title={k.s}>{k.s}</div>
            <Boxes size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center' }}>
          <Search size={13} style={{ color:'var(--text-300)' }}/>
          <input className="input" aria-label="Cari aset" placeholder="Cari kode / nama / jenis / lokasi / vendor..." value={search} onChange={e => setSearch(e.target.value)} style={{ width:320, padding:'5px 10px', fontSize:12 }}/>
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{filtered.length} aset</span>
        </div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th style={{ width:28 }}><input className="input" type="checkbox" aria-label="Pilih semua" checked={allPicked} onChange={e => setPicked(e.target.checked ? new Set(filtered.map(s => s.id)) : new Set())}/></th>
              <th>Kode</th><th>Aset</th><th>Kategori · Jenis</th><th>Lokasi</th><th>Criticality</th><th>Vendor</th><th>Pasang</th><th>Dokumentasi</th><th>Health</th><th>Status</th><th>Aksi</th>
            </tr></thead>
            <tbody>
              {filtered.length === 0 && <tr><td colSpan={12} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Tidak ada aset</td></tr>}
              {filtered.map(s => { const p = sysProfile(s), h = healthOf(s, wos), loc = placeOf(s); return (
                <tr key={s.id}>
                  <td><input className="input" type="checkbox" aria-label={`Pilih ${s.code}`} checked={picked.has(s.id)} onChange={() => togglePick(s.id)}/></td>
                  <td style={{ ...mono, fontSize:11, color:'var(--cyan)', whiteSpace:'nowrap' }}>{s.code}</td>
                  <td style={{ fontSize:12, color:'var(--text-100)', fontWeight:500 }}>{assetName(s)}</td>
                  <td style={{ fontSize:11.5 }}><span style={{ color:'var(--text-300)' }}>{catOf(s)} · </span>{s.type}</td>
                  <td style={{ fontSize:11.5, color: loc ? 'var(--text-200)' : 'var(--warn)' }}>{loc ? <>{loc.label} <span style={{ fontSize:9.5, color:'var(--text-300)' }}>· {loc.level}</span></> : <span title="Lokasi masih teks; pilih lokasi dari Hierarki Lokasi">{s.loc || '—'} · belum ditautkan</span>}</td>
                  <td><span style={{ fontSize:11, color:critC[s.crit] || 'var(--text-300)', fontWeight:600 }}>{s.crit}</span></td>
                  <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{s.vendor || '—'}</td>
                  <td style={{ ...mono, fontSize:10.5, color:'var(--text-300)' }}>{p.installed ? p.installed.slice(0, 7) : '—'}</td>
                  <td style={{ fontSize:10, whiteSpace:'nowrap' }}>{DOCS.map(([k, l]) => <span key={k} style={{ marginRight:4, color: p.docs?.[k] ? 'var(--up)' : 'var(--text-300)' }}>{p.docs?.[k] ? '✓' : '✗'}{l}</span>)}</td>
                  <td title={h.worst ? `Faktor terlemah: ${h.worst}` : 'Lengkapi kondisi inspeksi atau tanggal pasang'}><span style={{ ...mono, fontSize:12, fontWeight:700, color:BAND_C[h.band] }}>{h.score ?? 'N/A'}</span>{h.score != null && <span style={{ fontSize:9.5, color:BAND_C[h.band] }}> {h.band}</span>}</td>
                  <td><span className={`badge ${ST[s.st]?.[1] || ''}`} style={{ fontSize:9 }}>{ST[s.st]?.[0] || s.st}</span></td>
                  <td><div style={{ display:'flex', gap:4 }}>
                    <button className="btn btn-sm-ghost" title="Detail & data historis" aria-label={`Detail ${s.code}`} onClick={() => setDetail(s)} style={{ padding:'3px 7px' }}><Eye size={12}/></button>
                    <button className="btn btn-sm-ghost" title="Kode QR" aria-label={`QR ${s.code}`} onClick={() => setQr([s])} style={{ padding:'3px 7px' }}><QrCode size={12}/></button>
                    <button className="btn btn-sm-ghost" title="Edit" aria-label={`Edit ${s.code}`} onClick={() => openEdit(s)} style={{ padding:'3px 7px' }}><Edit2 size={12}/></button>
                    <button className="btn btn-sm-ghost" title="Hapus" aria-label={`Hapus ${s.code}`} onClick={() => askDelete(s)} style={{ padding:'3px 7px', color:'var(--down)' }}><Trash2 size={12}/></button>
                  </div></td>
                </tr>) })}
            </tbody>
          </table></div>
        </div>
        <div style={{ padding:'0 16px 10px' }}><SourceNote>diisi admin gedung. Kategori mengikuti asset type di Device Profile Type, jenis dari daftar Jenis Aset, lokasi dari Hierarki Lokasi (boleh di tingkat gedung, lantai, zona, atau ruang). Kode QR terbentuk otomatis untuk setiap aset. Health dihitung dari kondisi inspeksi, kegagalan di Work Order, usia, dan jam operasi; tampil N/A bila kondisi inspeksi dan tanggal pasang belum ada.</SourceNote></div>
      </div>

      {form && (
        <Modal title={editing ? `Edit aset — ${editing.code}` : 'Tambah Aset'} onClose={() => setForm(null)} onSave={save} saveLabel={editing ? 'Simpan' : 'Tambah'} width={660}>
          <Field label="Kode aset"><input className="input" placeholder="cth. AHU-L7-01" value={form.code} onChange={e => setF('code', e.target.value)}/></Field>
          <Field label="Nama aset"><input className="input" placeholder="cth. AHU Lantai 7" value={form.name} onChange={e => setF('name', e.target.value)}/></Field>
          <Field label="1 · Kategori (asset type di Device Profile Type)"><SearchSelect ariaLabel="Kategori" value={form.cat} onChange={pickCat} options={cats.map(c => ({ value:c, label:c }))} placeholder="— pilih kategori —"/></Field>
          <Field label="2 · Jenis aset"><SearchSelect ariaLabel="Jenis aset" value={form.type} disabled={!form.cat} onChange={pickType} options={[...new Set([...types.filter(t => t.cat === form.cat).map(t => t.name), form.type].filter(Boolean))].map(t => ({ value:t, label:t }))} placeholder={form.cat ? '— pilih jenis —' : 'Pilih kategori dulu'}/></Field>
          <Field label="3 · Device Profile Type"><SearchSelect ariaLabel="Device profile" value={form.profileId} disabled={!form.cat} onChange={pickProfile} options={profilesFor(form.cat).map(p => ({ value:p.id, label:`${p.name} (${p.protocol})` }))} placeholder={!form.cat ? 'Pilih kategori dulu' : profilesFor(form.cat).length ? '— pilih device profile —' : `Belum ada device profile untuk ${form.cat}`}/></Field>
          <Field label="Sumber data — mengikuti device profile"><input className="input" style={{ color:'var(--text-300)' }} readOnly value={form.profileId ? form.conn : form.conn && form.conn !== '—' ? `${form.conn} · belum ditautkan ke device profile` : 'Terisi setelah device profile dipilih'}/></Field>
          <div style={{ gridColumn:'1 / -1' }}>
            <div style={{ fontSize:12, color:'var(--text-300)', marginBottom:6 }}>Lokasi (dari Hierarki Lokasi)</div>
            <SearchSelect ariaLabel="Lokasi aset" multi value={form.locIds} onChange={pickLocs} placeholder="— pilih satu atau lebih lokasi —" emptyText="Tidak ada lokasi yang cocok" options={places.map(p => ({ value:p.id, label:p.name, sub:p.level, depth:p.depth }))}/>
          </div>
          <div style={{ gridColumn:'1 / -1' }}>
            <div style={{ fontSize:12, color:'var(--text-300)', marginBottom:6 }}>Hubungan dengan aset lain (untuk analisis dampak dan alert)</div>
            {(form.relasi || []).length === 0 && <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:8 }}>Belum ada hubungan. Contoh: Chiller menyuplai air dingin ke AHU Data Center.</div>}
            {(form.relasi || []).map((r, i) => (
              <div key={i} style={{ display:'flex', gap:8, alignItems:'center', marginBottom:6, fontSize:12 }}>
                <span style={{ color:'var(--text-200)' }}>{relLabel(r.jenis)}</span>
                <span className="tag" style={{ fontSize:10 }}>{r.ke}</span>
                <button type="button" className="btn btn-sm-ghost" onClick={() => setForm(f => ({ ...f, relasi: f.relasi.filter((_, j) => j !== i) }))} style={{ color:'var(--down)', padding:'2px 6px' }}>Hapus</button>
              </div>
            ))}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr auto', gap:8, alignItems:'center' }}>
              <SearchSelect ariaLabel="Jenis hubungan" value={relDraft.jenis} onChange={v => setRelDraft(d => ({ ...d, jenis:v }))} options={RELATION_TYPES.map(t => ({ value:t.key, label:t.label }))} placeholder="— jenis hubungan —"/>
              <SearchSelect ariaLabel="Aset tujuan" value={relDraft.ke} onChange={v => setRelDraft(d => ({ ...d, ke:v }))} options={rows.filter(r => r.code !== form.code).map(r => ({ value:r.code, label:`${r.code} · ${assetName(r)}` }))} placeholder="— pilih aset tujuan —"/>
              <button type="button" className="btn btn-sm-outline" disabled={!relDraft.jenis || !relDraft.ke} onClick={addRel}>Tambah</button>
            </div>
          </div>
          <div style={{ gridColumn:'1 / -1' }}>
            <div style={{ fontSize:12, color:'var(--text-300)', marginBottom:6 }}>Detail aset sesuai jenis (dari Daftar Kategori & Jenis Aset)</div>
            {!form.type && <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Pilih jenis aset dulu.</div>}
            {form.type && (DETAIL_FIELDS[form.type] || []).length === 0 && <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Jenis ini tidak punya detail tambahan.</div>}
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:10 }}>
              {(DETAIL_FIELDS[form.type] || []).map(d => (
                <Field key={d.key} label={`${d.label}${d.unit ? ` (${d.unit})` : ''}${d.req === 'Wajib' ? ' *' : ''}`}>
                  {d.options
                    ? <SearchSelect ariaLabel={d.label} value={form.detail?.[d.key] ?? ''} onChange={v => setDetailField(d.key, v)} options={d.options.map(o => ({ value:o, label:o }))} placeholder="— pilih —"/>
                    : <input className="input" type={d.unit ? 'number' : 'text'} value={form.detail?.[d.key] ?? ''} onChange={e => setDetailField(d.key, e.target.value)}/>}
                </Field>
              ))}
            </div>
          </div>
          <Field label="Serial number"><input className="input" value={form.serial} onChange={e => setF('serial', e.target.value)}/></Field>
          <Field label="Tanggal pertama in-service / commissioning"><input className="input" type="date" value={form.inService} onChange={e => setF('inService', e.target.value)}/></Field>
          <Field label="Penanggung jawab"><input className="input" placeholder="cth. Tim fasilitas" value={form.pic} onChange={e => setF('pic', e.target.value)}/></Field>
          <Field label="Vendor servis"><input className="input" placeholder="cth. PT Vendor A" value={form.vendorServis} onChange={e => setF('vendorServis', e.target.value)}/></Field>
          {DOC_KINDS.map(([k, l]) => (
            <Field key={k} label={l}><SearchSelect ariaLabel={l} value={form.docSt?.[k] || 'N/A'} onChange={v => setForm(f => ({ ...f, docSt:{ ...(f.docSt || {}), [k]:v } }))} options={DOC_STATUS.map(o => ({ value:o, label:o }))}/></Field>
          ))}
          <Field label="Criticality — usulan awal dari zonanya"><SearchSelect ariaLabel="Criticality" value={form.crit} onChange={v => setForm(f => ({ ...f, crit:v, critTouched:true }))} options={CRITS.map(c => ({ value:c, label:c }))}/></Field>
          <Field label="Vendor"><input className="input" placeholder="cth. Daikin" value={form.vendor} onChange={e => setF('vendor', e.target.value)}/></Field>
          <Field label="Tanggal pemasangan"><input className="input" type="date" value={form.installed} onChange={e => setF('installed', e.target.value)}/></Field>
          <Field label="Umur desain (tahun) — dari jenis"><input className="input" type="number" min="1" value={form.designLife} onChange={e => setF('designLife', e.target.value)}/></Field>
          <Field label="Jam operasi kumulatif (dari BMS)"><input className="input" type="number" min="0" placeholder="kosong = Not Available" value={form.opHours} onChange={e => setF('opHours', e.target.value)}/></Field>
          <Field label="Kondisi inspeksi terakhir"><SearchSelect ariaLabel="Kondisi inspeksi" value={form.condition} onChange={v => setF('condition', v)} options={['Baik', 'Cukup', 'Buruk'].map(c => ({ value:c, label:c }))} placeholder="Belum diinspeksi"/></Field>
          <Field label="Status"><SearchSelect ariaLabel="Status aset" value={form.st} onChange={v => setF('st', v)} options={Object.entries(ST).map(([k, v]) => ({ value:k, label:v[0] }))}/></Field>
          <div style={{ gridColumn:'1 / -1', display:'flex', gap:14, alignItems:'center', fontSize:12, color:'var(--text-200)' }}>
            <span style={{ color:'var(--text-300)' }}>Dokumen yang tersedia:</span>
            {DOCS.map(([k, l]) => <label key={k} style={{ display:'flex', alignItems:'center', gap:4 }}><input className="input" type="checkbox" checked={!!form.docs?.[k]} onChange={e => setForm(f => ({ ...f, docs:{ ...f.docs, [k]: e.target.checked } }))}/>{l}</label>)}
          </div>
          {isLifeSafetyCat(form.cat) && <div style={{ gridColumn:'1 / -1', fontSize:11, color:'var(--down)' }}>Kategori life-safety: Work Order aset ini wajib lewat pengujian dan approval.</div>}
          {err && <div style={{ gridColumn:'1 / -1', fontSize:11.5, color:'var(--down)' }}>{err}</div>}
        </Modal>
      )}

      {qr && (
        <Modal title={qr.length === 1 ? `Kode QR — ${qr[0].code}` : `Lembar label QR — ${qr.length} aset`} saveLabel="Cetak" onClose={() => setQr(null)} onSave={() => window.print()} width={qr.length === 1 ? 420 : 660}>
          <div style={{ gridColumn:'1 / -1', display:'flex', gap:10, flexWrap:'wrap', justifyContent:'center' }}>
            {qr.map(s => <QrLabel key={s.id} code={s.code} name={assetName(s)} loc={locLabel(s)}/>)}
          </div>
          <div style={{ gridColumn:'1 / -1', fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>
            Kode QR berisi tautan ke halaman aset, bukan data asetnya, jadi label tetap berlaku walau nama atau lokasi berubah. Di prototype ini polanya hanya contoh tampilan dan belum bisa dipindai.
          </div>
        </Modal>
      )}

      {jenis && <JenisModal tenantId={tenantId} types={types} rows={rows} onChange={setTypes} onClose={() => setJenis(false)} onNavigate={onNavigate}/>}

      {detail && <AssetDetail tenantId={tenantId} s={rows.find(r => r.id === detail.id) || detail} cat={catOf(detail)} loc={locLabel(detail)} wos={wos} onClose={() => setDetail(null)} onNavigate={onNavigate}/>}

      {confirm && (
        <Modal title={`Hapus aset ${confirm.s.code}?`} saveLabel="Hapus" canSave={!confirm.blocked} onClose={() => setConfirm(null)} onSave={() => { setRows(removeBldSystem(tenantId, confirm.s.id)); setPicked(p => { const n = new Set(p); n.delete(confirm.s.id); return n }); setConfirm(null) }} width={440}>
          <div style={{ gridColumn:'1 / -1', fontSize:12, color: confirm.blocked ? 'var(--down)' : 'var(--text-200)', lineHeight:1.6 }}>
            {confirm.blocked ? `${confirm.blocked} Selesaikan atau batalkan dulu sebelum aset dihapus.` : `${assetName(confirm.s)} dihapus dari daftar aset. Riwayat Work Order tetap tersimpan, tetapi kode QR-nya tidak lagi berlaku.`}
          </div>
        </Modal>
      )}
    </div>
  )
}

// Lokasi: tampil sebagai dropdown; saat dibuka isinya pohon Gedung › Lantai › Zona › Ruang.
function LocTree({ places, value, onChange }) {
  const [open, setOpen] = useState(false)
  const LV = { Gedung:'var(--text-100)', Lantai:'var(--cyan)' }
  const cur = places.find(p => p.id === value)
  return (
    <div style={{ position:'relative' }}>
      <button type="button" aria-haspopup="tree" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="input" style={{ cursor:'pointer', textAlign:'left', display:'flex', alignItems:'center', gap:8, color: cur ? 'var(--text-100)' : 'var(--text-300)' }}>
        <MapPin size={13} style={{ color:'var(--cyan)', flexShrink:0 }}/>
        <span style={{ flex:1, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{cur ? cur.label : '— pilih lokasi —'}</span>
        {cur && <span style={{ fontSize:10, color:'var(--text-300)' }}>{cur.level}</span>}
        <span style={{ fontSize:10, color:'var(--text-300)' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div role="tree" aria-label="Pilih lokasi" style={{ position:'absolute', zIndex:5, left:0, right:0, top:'calc(100% + 4px)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', background:'var(--bg-elevated)', boxShadow:'0 12px 32px rgba(0,0,0,.35)', maxHeight:230, overflowY:'auto', padding:'4px 0' }}>
          {places.length === 0 && <div style={{ padding:'10px 12px', fontSize:12, color:'var(--text-300)' }}>Belum ada gedung di Hierarki Lokasi.</div>}
          {places.map(p => (
            <div key={p.id} role="treeitem" aria-selected={value === p.id} tabIndex={0} onClick={() => { onChange(p.id); setOpen(false) }} onKeyDown={e => { if (e.key === 'Enter') { onChange(p.id); setOpen(false) } }}
              style={{ display:'flex', alignItems:'center', gap:8, padding:`5px 12px 5px ${12 + p.depth * 18}px`, cursor:'pointer', fontSize:12, background: value === p.id ? 'var(--cyan-dim)' : undefined, color: LV[p.level] || 'var(--text-200)', fontWeight: p.depth === 0 ? 700 : p.depth === 1 ? 600 : 400 }}>
              <span style={{ color:'var(--text-300)', fontSize:10 }}>{p.depth === 0 ? '▣' : '└'}</span>{p.name}
              <span style={{ fontSize:9.5, color:'var(--text-300)', fontWeight:400 }}>{p.level}{p.isSpace && !p.complete ? ' · data ruang belum dilengkapi' : ''}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Daftar jenis aset per kategori + import berkas. Kategori tidak diatur di sini.
function JenisModal({ tenantId, types, rows, onChange, onClose, onNavigate }) {
  const [preview, setPreview] = useState(null)   // hasil baca berkas, per baris
  const [fileName, setFileName] = useState('')
  const [done, setDone] = useState('')
  const used = {}; rows.forEach(a => { used[a.type] = (used[a.type] || 0) + 1 })
  const readFile = (file) => { if (!file) return; setFileName(file.name); setDone(''); const r = new FileReader(); r.onload = () => setPreview(parseTypeImport(String(r.result), types)); r.readAsText(file) }
  const template = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([importTemplate()], { type:'text/csv' })); a.download = 'template_jenis_aset_building.csv'; a.click(); URL.revokeObjectURL(a.href) }
  const okRows = (preview || []).filter(r => r.ok)
  const doImport = () => { onChange(saveAssetTypes(tenantId, [...types, ...okRows.map(({ cat, name, life, hours }) => ({ cat, name, life, hours }))])); setDone(`${okRows.length} jenis aset ditambahkan${preview.length - okRows.length ? `, ${preview.length - okRows.length} baris dilewati` : ''}.`); setPreview(null); setFileName('') }
  const remove = (name) => onChange(saveAssetTypes(tenantId, types.filter(t => t.name !== name)))
  return (
    <Modal title="Jenis Aset per Kategori" saveLabel="Tutup" onClose={onClose} onSave={onClose} width={760}>
      <div style={{ gridColumn:'1 / -1', display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
        <label className="btn btn-sm-primary" style={{ cursor:'pointer' }}><Upload size={13}/> Import berkas CSV<input className="input" type="file" accept=".csv,text/csv,.txt" style={{ display:'none' }} onChange={e => { readFile(e.target.files?.[0]); e.target.value = '' }}/></label>
        <button className="btn btn-sm-outline" onClick={template}><Download size={13}/> Unduh template</button>
        <button className="btn btn-sm-ghost" onClick={() => { onClose(); onNavigate?.('device-profiles') }}>Kelola kategori di Device Profile Type</button>
        {done && <span style={{ fontSize:11.5, color:'var(--up)' }}>{done}</span>}
      </div>
      {preview && (
        <div style={{ gridColumn:'1 / -1', border:'1px solid var(--border-base)', borderRadius:8, overflow:'hidden' }}>
          <div style={{ padding:'8px 12px', fontSize:12, color:'var(--text-200)', display:'flex', alignItems:'center', gap:10 }}>
            <span>Pratinjau <b>{fileName}</b>: {okRows.length} siap diimpor, {preview.length - okRows.length} bermasalah</span>
            <span style={{ marginLeft:'auto', display:'flex', gap:6 }}>
              <button className="btn btn-sm-ghost" onClick={() => { setPreview(null); setFileName('') }}>Batal</button>
              <button className="btn btn-sm-primary" disabled={!okRows.length} onClick={doImport}>Impor {okRows.length} baris</button>
            </span>
          </div>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Baris</th><th>Kategori</th><th>Jenis aset</th><th style={{ textAlign:'right' }}>Umur desain</th><th style={{ textAlign:'right' }}>Jam operasi rated</th><th>Hasil</th></tr></thead>
            <tbody>
              {preview.length === 0 && <tr><td colSpan={6} style={{ textAlign:'center', padding:16, color:'var(--text-300)', fontSize:12 }}>Berkas kosong.</td></tr>}
              {preview.map(r => (
                <tr key={r.line}>
                  <td style={{ ...mono, fontSize:11, color:'var(--text-300)' }}>{r.line}</td>
                  <td style={{ fontSize:11.5 }}>{r.cat || '—'}</td>
                  <td style={{ fontSize:12, color:'var(--text-100)' }}>{r.name || '—'}</td>
                  <td style={{ ...mono, textAlign:'right', fontSize:11 }}>{r.life} thn</td>
                  <td style={{ ...mono, textAlign:'right', fontSize:11 }}>{r.hours ? Number(r.hours).toLocaleString('id-ID') : '—'}</td>
                  <td style={{ fontSize:11, color: r.ok ? 'var(--up)' : 'var(--down)' }}>{r.msg}</td>
                </tr>))}
            </tbody>
          </table></div>
        </div>
      )}
      <div style={{ gridColumn:'1 / -1' }}>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Jenis aset</th><th style={{ textAlign:'right' }}>Umur desain</th><th style={{ textAlign:'right' }}>Jam operasi rated</th><th style={{ textAlign:'right' }}>Dipakai</th><th>Asal</th><th></th></tr></thead>
          <tbody>
            {BLD_CATEGORIES.flatMap(cat => [
              <tr key={`cat:${cat}`} style={{ background:'var(--bg-overlay)' }}><td colSpan={6} style={{ fontSize:12, fontWeight:700, color:'var(--text-100)' }}>{cat} <span style={{ fontWeight:400, fontSize:11, color:'var(--text-300)' }}>· {types.filter(t => t.cat === cat).length} jenis{isLifeSafetyCat(cat) ? ' · life-safety' : ''}</span></td></tr>,
              ...types.filter(t => t.cat === cat).map(t => { const n = used[t.name] || 0, bi = isBuiltinType(t.name); return (
                <tr key={`t:${t.name}`}>
                  <td style={{ fontSize:12, color:'var(--text-100)', paddingLeft:28 }}>{t.name}</td>
                  <td style={{ ...mono, textAlign:'right', fontSize:11 }}>{t.life} thn</td>
                  <td style={{ ...mono, textAlign:'right', fontSize:11, color: t.hours ? undefined : 'var(--text-300)' }}>{t.hours ? `${Number(t.hours).toLocaleString('id-ID')} jam` : 'Tidak berlaku'}</td>
                  <td style={{ ...mono, textAlign:'right', fontSize:11, color: n ? 'var(--text-100)' : 'var(--text-300)' }}>{n ? `${n} aset` : '—'}</td>
                  <td><span className={`badge ${bi ? 'badge-unknown' : 'badge-info'}`} style={{ fontSize:9 }}>{bi ? 'Bawaan' : 'Import'}</span></td>
                  <td>{!bi && <button className="btn btn-sm-ghost" aria-label={`Hapus jenis ${t.name}`} title={n ? `Masih dipakai ${n} aset` : 'Hapus'} disabled={n > 0} onClick={() => remove(t.name)} style={{ padding:'2px 7px', color: n ? 'var(--text-300)' : 'var(--down)' }}><Trash2 size={12}/></button>}</td>
                </tr>) }),
            ])}
          </tbody>
        </table></div>
      </div>
      <div style={{ gridColumn:'1 / -1', fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>
        Kategori mengikuti asset type di Device Profile Type dan tidak diatur di sini. Berkas import berisi kolom kategori, jenis_aset, umur_desain_tahun, jam_operasi_rated. Baris yang bermasalah dilewati tanpa membatalkan baris lain. Umur desain dan jam operasi rated menjadi nilai awal saat aset didaftarkan.
      </div>
    </Modal>
  )
}

const Sect = ({ title, children }) => (
  <div style={{ gridColumn:'1 / -1' }}>
    <div style={{ fontSize:11, color:'var(--text-300)', fontWeight:600, letterSpacing:'.04em', margin:'6px 0 6px' }}>{title}</div>
    {children}
  </div>
)
const Empty = ({ children }) => <div style={{ fontSize:11.5, color:'var(--text-300)' }}>{children}</div>

// Detail aset — data historis per aset: bacaan, Work Order, jadwal, sertifikat, kontrak.
function AssetDetail({ tenantId, s, cat, loc, wos, onClose, onNavigate }) {
  const h = healthOf(s, wos), p = sysProfile(s)
  const myWo = wos.filter(w => w.system === s.code).sort((a, b) => String(b.opened).localeCompare(String(a.opened)))
  const myPm = PMs.load(tenantId).filter(x => x.system === s.code)
  const myCert = loadCompliance(tenantId).filter(c => c.system === s.code)
  const myCon = Contracts.load(tenantId).filter(c => String(c.systems || '').split(',').map(x => x.trim()).includes(s.code))
  const pts = history(s.code), max = Math.max(...pts), min = Math.min(...pts)
  const path = pts.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * 300 / (pts.length - 1)).toFixed(1)} ${(46 - (v - min) / (max - min || 1) * 40).toFixed(1)}`).join(' ')
  const go = (nav) => { onClose(); onNavigate?.(nav) }
  return (
    <Modal title={`${s.code} — ${assetName(s)}`} saveLabel="Tutup" onClose={onClose} onSave={onClose} width={780}>
      <div style={{ gridColumn:'1 / -1', display:'flex', gap:16, alignItems:'flex-start', flexWrap:'wrap' }}>
        <QrImage code={s.code} size={104}/>
        <div style={{ flex:'1 1 320px', display:'grid', gridTemplateColumns:'130px 1fr', gap:'4px 10px', fontSize:12 }}>
          {[['Kategori · Jenis', `${cat} · ${s.type}`], ['Lokasi', loc || 'Belum ditautkan'], ['Criticality', s.crit], ['Vendor', s.vendor || '—'], ['Tanggal pasang', p.installed || '—'], ['Umur desain', `${p.designLife} tahun`], ['Jam operasi', p.opHours == null ? 'Not Available' : `${Number(p.opHours).toLocaleString('id-ID')} jam`], ['Tautan QR', assetUrl(s.code)]].map(([k, v]) => [
            <span key={k} style={{ color:'var(--text-300)' }}>{k}</span>, <span key={k + 'v'} style={{ color:'var(--text-100)' }}>{v}</span>])}
        </div>
      </div>

      <Sect title="HEALTH SCORE">
        <div style={{ fontSize:12, color:'var(--text-200)', marginBottom:6 }}>Skor <b style={{ ...mono, color:BAND_C[h.band] }}>{h.score ?? 'N/A'}</b>{h.score != null && <> · <b style={{ color:BAND_C[h.band] }}>{h.band}</b></>}</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(170px, 1fr))', gap:8 }}>
          {Object.entries(h.factors).map(([k, v]) => (
            <div key={k} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'8px 10px' }}>
              <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{v.label} · {HEALTH_WEIGHTS[k]}%</div>
              <div style={{ fontSize:11.5, color:'var(--text-100)' }}>{v.raw}</div>
              <div style={{ ...mono, fontSize:10.5, color:'var(--text-300)' }}>{v.score == null ? 'tidak dihitung' : `skor ${Math.round(v.score)}`}</div>
            </div>
          ))}
        </div>
      </Sect>

      <Sect title={`BACAAN HISTORIS — ${(METRIC[cat] || 'Status online').toUpperCase()} · 14 HARI (SIMULASI)`}>
        <svg viewBox="0 0 300 52" width="100%" height="64" preserveAspectRatio="none" role="img" aria-label="Grafik bacaan historis"><path d={path} fill="none" stroke="var(--cyan)" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/></svg>
        <Empty>Menunggu sambungan sumber data ({s.conn && s.conn !== '—' ? s.conn : 'belum ditentukan'}); grafik ini contoh tampilan.</Empty>
      </Sect>

      <Sect title={`RIWAYAT WORK ORDER (${myWo.length})`}>
        {myWo.length === 0 ? <Empty>Belum ada Work Order untuk aset ini.</Empty> : (
          <div className="table-container"><table className="table dtable"><tbody>
            {myWo.slice(0, 8).map(w => (
              <tr key={w.id}>
                <td style={{ ...mono, fontSize:11, color:'var(--cyan)', whiteSpace:'nowrap' }}>{w.code}</td>
                <td style={{ fontSize:10.5, color:'var(--text-300)', whiteSpace:'nowrap' }}>{fmtWhen(w.opened)}</td>
                <td style={{ fontSize:11 }}>{w.type}</td>
                <td style={{ fontSize:11.5, color:'var(--text-100)' }}>{w.title}</td>
                <td style={{ ...mono, fontSize:11, textAlign:'right' }}>{w.cost ? rp(w.cost) : '—'}</td>
                <td><span className={`badge ${WO_STATUS_C[w.status] || ''}`} style={{ fontSize:9 }}>{w.status}</span></td>
              </tr>))}
          </tbody></table></div>)}
      </Sect>

      <Sect title={`JADWAL PM (${myPm.length})`}>
        {myPm.length === 0 ? <Empty>Belum dijadwalkan. <button className="btn btn-sm-ghost" style={{ padding:'1px 6px', fontSize:11 }} onClick={() => go('bld-maintenance')}>Buat jadwal</button></Empty>
          : myPm.map(x => { const st = pmStatus(x, tenantId); return <div key={x.id} style={{ fontSize:11.5, padding:'3px 0' }}><span className={`badge ${PM_STATUS_META[st].c}`} style={{ fontSize:9, marginRight:6 }}>{PM_STATUS_META[st].l}</span>{x.task} <span style={{ ...mono, fontSize:10.5, color:'var(--text-300)' }}>· berikutnya {x.next}</span></div> })}
      </Sect>

      <Sect title={`SERTIFIKAT & INSPEKSI (${myCert.length})`}>
        {myCert.length === 0 ? <Empty>Belum ada sertifikat yang dicatat. <button className="btn btn-sm-ghost" style={{ padding:'1px 6px', fontSize:11 }} onClick={() => go('bld-compliance')}>Catat</button></Empty>
          : myCert.map(c => { const st = complianceStatus(c); return <div key={c.id} style={{ fontSize:11.5, padding:'3px 0' }}><span className={`badge ${CERT_META[st].c}`} style={{ fontSize:9, marginRight:6 }}>{CERT_META[st].l}</span>{c.item} <span style={{ ...mono, fontSize:10.5, color:'var(--text-300)' }}>· s.d. {c.expiry}</span></div> })}
      </Sect>

      <Sect title={`KONTRAK VENDOR (${myCon.length})`}>
        {myCon.length === 0 ? <Empty>Tidak tercakup kontrak mana pun. <button className="btn btn-sm-ghost" style={{ padding:'1px 6px', fontSize:11 }} onClick={() => go('bld-contracts')}>Buka Kontrak & Vendor</button></Empty>
          : myCon.map(c => { const [l, cls] = contractStatus(c, tenantId); return <div key={c.id} style={{ fontSize:11.5, padding:'3px 0' }}><span className={`badge ${cls}`} style={{ fontSize:9, marginRight:6 }}>{l}</span>{c.vendor} · SLA respons {c.slaRespHrs} jam <span style={{ ...mono, fontSize:10.5, color:'var(--text-300)' }}>· s.d. {c.end}</span></div> })}
      </Sect>
      <div style={{ gridColumn:'1 / -1', fontSize:10.5, color:'var(--text-300)' }}><MapPin size={10} style={{ verticalAlign:-1 }}/> Halaman yang sama (tanpa biaya) terbuka di ponsel teknisi saat kode QR dipindai.</div>
    </Modal>
  )
}
