import SearchSelect from '../components/SearchSelect'
import { useState, useEffect } from 'react'
import { Smartphone, AlertTriangle, Ticket, Plus, Trash2, RotateCcw, ScanLine, Wrench, History, CheckCircle, Camera, ArrowLeft, ClipboardList, FileUp } from 'lucide-react'
import { INPUT, SELECT, SourceNote, fmtWhen } from '../components/HcUi'
import { QrImage } from '../components/AssetQr'
import { loadBldSystems, updateBldSystem, assetName } from '../lib/bldSystems'
import { loadAssetTypes, catOfType, isLifeSafetyCat } from '../lib/bldAssetTypes'
import { loadForm, saveForm, resetForm, newItem, addInspection, loadInspections, FORM_KINDS, ITEM_KINDS, REQUIRED_FIELDS } from '../lib/bldForms'
import { assetPlaces, WorkOrders, PMs, pmStatus, woOpen, nextCode, today, WO_STATUS_C, INCIDENT_CATS } from '../lib/bldOps'
import { addCompliance, nextComplianceCode } from '../lib/bldCompliance'
import { ensureSampleLinks } from '../lib/bldCompleteness'
import { syncWorkOrdersToTickets } from '../lib/bldTickets'
import { Tickets, nextCode as nextDbCode } from '../lib/api'

// ── Building · Mobile Technician ─────────────────────────────────────────────
// Bukan aplikasi yang diinstal. Tiga bagian:
//   1. Kode QR aset — dibuat dan dicetak di Asset Registry.
//   2. Halaman ini — admin gedung menyusun form per jenis aset.
//   3. Halaman aset di ponsel — terbuka saat QR dipindai; disimulasikan di bawah.
// Kiriman dari ponsel benar-benar menulis ke Work Order / catatan inspeksi, jadi
// hasilnya bisa dilihat di Maintenance & Work Order dan di detail aset.
const KONDISI = ['Baik', 'Cukup', 'Buruk']
const EMPTY_FILL = { condition:'', action:'', parts:'', note:'', photos:0, hours:'', certNo:'', certExpiry:'', certFiles:0, shareLoc:false, incCat:'Lainnya', urgent:false }
// Kategori aset → kategori sertifikat di Compliance & Sertifikasi.
const CERT_CAT = { 'Elevator/Escalator':'Elevator/Escalator', 'Fire & Life Safety':'APAR / Fire System', 'Electrical Power':'Genset' }
const card = { background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'10px 12px' }
const lbl = { fontSize:10, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.06em', marginBottom:4 }

export default function BldMobile({ tenantId, user, onNavigate }) {
  const [assets, setAssets] = useState([])
  const [types, setTypes] = useState([])
  // ── Pengaturan form ──
  const [type, setType] = useState('')
  const [kind, setKind] = useState('maintenance')
  const [form, setForm] = useState(null)
  const [dirty, setDirty] = useState(false)
  // ── Simulasi ponsel ──
  const [tab, setTab] = useState('form')
  const [step, setStep] = useState('scan')     // scan | asset | pick | form | done | history
  const [assetId, setAssetId] = useState('')
  const [job, setJob] = useState(null)         // { kind:'wo'|'pm'|'inspeksi'|'lapor', wo?, pm? }
  const [ans, setAns] = useState({})
  const [fill, setFill] = useState(EMPTY_FILL)
  const [result, setResult] = useState('')
  const [tick, setTick] = useState(0)          // muat ulang WO/aset setelah kiriman
  const [rf, setRf] = useState({ asset:'', from:'', to:'' })   // filter hasil isian
  const [escMsg, setEscMsg] = useState({})

  useEffect(() => {
    ensureSampleLinks(tenantId)
    const a = loadBldSystems(tenantId), t = loadAssetTypes(tenantId)
    setAssets(a); setTypes(t)
    setType(prev => prev || a[0]?.type || t[0]?.name || '')
    setAssetId(prev => prev || a[0]?.id || '')
  }, [tenantId, tick])
  const catOf = (name) => catOfType(name, types)
  useEffect(() => { if (type) { setForm(loadForm(tenantId, kind, type, catOf(type))); setDirty(false) } }, [tenantId, type, kind, types])

  const places = assetPlaces(tenantId)
  const locOf = (s) => places.find(p => p.id === s.locId)?.label || s.loc || 'Lokasi belum ditautkan'
  const who = user?.name || user?.full_name || user?.email || 'Teknisi'

  // ── Pengaturan form ──
  const edit = (fn) => { setForm(f => fn(f)); setDirty(true) }
  const setItem = (id, k, v) => edit(f => ({ ...f, items: f.items.map(i => i.id === id ? { ...i, [k]: v } : i) }))
  const validForm = form && form.items.length > 0 && form.items.every(i => i.label.trim() && (i.kind !== 'choice' || i.options.split(',').filter(x => x.trim()).length >= 2))
  const usedTypes = [...new Set(assets.map(a => a.type))]

  // ── Simulasi ponsel ──
  const asset = assets.find(a => a.id === assetId)
  const wos = WorkOrders.load(tenantId)
  const myWos = asset ? wos.filter(w => w.system === asset.code).sort((a, b) => String(b.opened).localeCompare(String(a.opened))) : []
  const openWos = myWos.filter(w => woOpen(w) && ['Open', 'Dispatched', 'In Progress'].includes(w.status))
  const duePm = asset ? PMs.load(tenantId).filter(p => p.system === asset.code && pmStatus(p, tenantId) !== 'scheduled' && !wos.some(w => w.source === p.code && woOpen(w))) : []
  const myInsp = asset ? loadInspections(tenantId).filter(i => i.asset === asset.code) : []
  const lifeSafety = asset ? (asset.lifeSafety ?? isLifeSafetyCat(catOf(asset.type))) : false
  const jobKind = job?.kind === 'inspeksi' ? 'inspeksi' : 'maintenance'
  const jobForm = asset && job && job.kind !== 'lapor' ? loadForm(tenantId, jobKind, asset.type, catOf(asset.type)) : null

  const start = (j) => { setJob(j); setAns({}); setFill(EMPTY_FILL); setStep('form') }
  const missing = (() => {
    if (!job) return []
    const m = []
    if (job.kind === 'lapor') { if (!fill.note.trim()) m.push('Uraian gangguan') ; return m }
    jobForm.items.forEach(i => { const v = ans[i.id]; if (i.kind !== 'note' && (v === undefined || v === '' || v === false)) m.push(i.label) })
    const r = jobForm.required
    if (r.condition && !fill.condition) m.push('Kondisi aset')
    if (r.photo && !fill.photos) m.push('Foto')
    if (r.parts && !fill.parts.trim()) m.push('Suku cadang')
    if (r.note && !fill.note.trim()) m.push('Catatan')
    if (job.kind !== 'inspeksi' && !fill.action.trim()) m.push('Tindakan yang dilakukan')
    if (job.kind !== 'inspeksi' && !(Number(fill.hours) > 0)) m.push('Lama pengerjaan')
    if (job.kind === 'inspeksi' && (fill.certNo.trim() || fill.certExpiry) && !(fill.certNo.trim() && fill.certExpiry)) m.push('Nomor dan masa berlaku sertifikat harus diisi berdua')
    return m
  })()

  const submit = () => {
    const now = new Date().toISOString()
    // Jejak pelaku, waktu, dan lokasi (lokasi hanya bila teknisi mengizinkan).
    const stamp = { by:who, at:now, place: fill.shareLoc ? `Dekat ${locOf(asset)} (dari ponsel)` : 'Tidak dibagikan' }
    const answers = jobForm ? jobForm.items.map(i => ({ label:i.label, value: i.kind === 'check' ? (ans[i.id] ? 'Ya' : 'Tidak') : (ans[i.id] ?? '') })) : []
    if (job.kind === 'lapor') {
      const list = WorkOrders.load(tenantId), code = nextCode(list, 'WO-B')
      WorkOrders.add(tenantId, { code, type: fill.urgent ? 'Darurat' : 'Korektif', system:asset.code, title:`${fill.incCat}: ${fill.note.trim()}`, source:'Teknisi (ponsel)', vendor:who, priority: fill.urgent ? 'P1' : 'P2', status:'Open', lifeSafety, opened:now, closed:null, respondHrs:null, repairHrs:null, cost:0, photos:fill.photos, mobile:stamp })
      setResult(`Gangguan tercatat sebagai ${code} (${fill.urgent ? 'Darurat' : 'Korektif'}, Open). Admin gedung akan menugaskannya.`)
    } else if (job.kind === 'inspeksi') {
      addInspection(tenantId, { asset:asset.code, answers, condition:fill.condition, note:fill.note, photos:fill.photos, certNo:fill.certNo.trim(), certExpiry:fill.certExpiry, certFiles:fill.certFiles, ...stamp })
      if (fill.condition) updateBldSystem(tenantId, asset.id, { condition:fill.condition })
      // Sertifikat yang diunggah teknisi langsung masuk register Compliance & Sertifikasi.
      const cert = fill.certNo.trim() && fill.certExpiry
      if (cert) addCompliance(tenantId, { code: nextComplianceCode(tenantId), item:`Sertifikat inspeksi ${assetName(asset)}`, category: CERT_CAT[catOf(asset.type)] || 'Lainnya', system:asset.code, issuer:`Diunggah ${who} (ponsel)`, number:fill.certNo.trim(), issued:today(), expiry:fill.certExpiry, revoked:false })
      setResult(cert ? 'Hasil inspeksi tersimpan dan sertifikat tercatat di Compliance & Sertifikasi.' : 'Hasil inspeksi tersimpan sebagai bukti pada catatan inspeksi aset.')
    } else {
      let wo = job.wo
      if (job.kind === 'pm') {
        const list = WorkOrders.load(tenantId), code = nextCode(list, 'WO-B')
        wo = WorkOrders.add(tenantId, { code, type:'Preventif', system:asset.code, title:job.pm.task, source:job.pm.code, vendor:who, priority:'P3', status:'In Progress', lifeSafety, opened:now, closed:null, respondHrs:0.1, repairHrs:null, cost:0 }).find(w => w.code === code)
      }
      const status = lifeSafety ? 'Testing' : 'Selesai'
      WorkOrders.update(tenantId, wo.id, { status, repairHrs:Number(fill.hours), respondHrs: wo.respondHrs ?? 0.1, closed: status === 'Selesai' ? now : null, checklist:answers, condition:fill.condition, action:fill.action.trim(), parts:fill.parts, note:fill.note, photos:fill.photos, mobile:stamp })
      if (fill.condition) updateBldSystem(tenantId, asset.id, { condition:fill.condition })
      // PM selesai → jadwal berikutnya digeser dari hari ini.
      if (status === 'Selesai' && wo.type === 'Preventif') {
        const pm = PMs.load(tenantId).find(p => p.code === wo.source)
        if (pm) { const days = parseInt(String(pm.interval).replace(/\D/g, ''), 10) || 30; PMs.update(tenantId, pm.id, { last: today(), next: new Date(Date.now() + days * 86400000).toISOString().slice(0, 10) }) }
      }
      setResult(lifeSafety ? `${wo.code} masuk tahap Testing. Aset life-safety: perlu hasil uji dan approval Manager sebelum kembali beroperasi.` : `${wo.code} selesai. Riwayat aset dan Health Score diperbarui.`)
    }
    setStep('done'); setTick(t => t + 1)
    syncWorkOrdersToTickets(tenantId, WorkOrders.load(tenantId))
  }

  const PhoneBtn = ({ icon:Ic, children, onClick, tone = 'btn-outline', disabled }) => (
    <button className={`btn ${tone === 'btn-primary' ? 'btn-sm-primary' : 'btn-sm-outline'}`} disabled={disabled} onClick={onClick} style={{ width:'100%', justifyContent:'center', padding:'9px 10px', fontSize:12.5, marginBottom:8, display:'flex', alignItems:'center', gap:6 }}>{Ic && <Ic size={14}/>}{children}</button>
  )

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Building · Mobile Technician</h1>
          <div className="page-sub">Form yang diisi teknisi saat memindai kode QR aset, dan simulasi tampilannya di ponsel</div>
        </div>
        <button className="btn btn-sm-outline" onClick={() => onNavigate?.('bld-registry')}>Cetak kode QR di Asset Registry</button>
      </div>
      <div role="tablist" style={{ display:'flex', gap:2, borderBottom:'1px solid var(--border-dim)', marginBottom:16 }}>
        {[['form', 'Form & Simulasi'], ['hasil', 'Hasil Isian Teknisi']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            style={{ padding:'9px 14px', background:'none', border:'none', borderBottom: tab === k ? '2px solid var(--cyan)' : '2px solid transparent', marginBottom:-1, color: tab === k ? 'var(--text-100)' : 'var(--text-300)', fontSize:12.5, fontWeight:600, cursor:'pointer' }}>{l}</button>
        ))}
      </div>

      {tab === 'form' && (<>
      {/* 1. Pengaturan form */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom:12 }}>
          <ClipboardList size={14} style={{ color:'var(--cyan)' }}/><span className="sect-lbl">Form per Jenis Aset</span>
          <div style={{ display:'inline-block', width:230, marginLeft:8, verticalAlign:'middle' }}><SearchSelect ariaLabel="Jenis aset" value={type} onChange={setType} options={types.map(t => ({ value:t.name, label:`${t.cat} · ${t.name}${usedTypes.includes(t.name) ? '' : ' (belum ada aset)'}` }))}/></div>
          {FORM_KINDS.map(([k, l]) => <button key={k} className={`btn ${kind === k ? 'btn-sm-primary' : 'btn-sm-outline'}`} onClick={() => setKind(k)}>{l}</button>)}
          {form && <span className={`badge ${form.custom ? 'badge-info' : 'badge-unknown'}`} style={{ fontSize:9 }}>{form.custom ? 'Disusun sendiri' : `Bawaan kategori ${catOf(type)}`}</span>}
          <span style={{ marginLeft:'auto', display:'flex', gap:8 }}>
            {form?.custom && <button className="btn btn-sm-ghost" onClick={() => { setForm(resetForm(tenantId, kind, type, catOf(type))); setDirty(false) }}><RotateCcw size={12}/> Kembalikan ke bawaan</button>}
            <button className="btn btn-sm-primary" disabled={!dirty || !validForm} onClick={() => { setForm(saveForm(tenantId, kind, type, form)); setDirty(false) }}>Simpan form</button>
          </span>
        </div>
        {form && (<>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th style={{ width:36 }}>No</th><th>Butir pemeriksaan</th><th style={{ width:150 }}>Jenis isian</th><th>Pilihan (pisahkan koma)</th><th style={{ width:50 }}></th></tr></thead>
            <tbody>
              {form.items.map((i, n) => (
                <tr key={i.id}>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{n + 1}</td>
                  <td><input className="input" aria-label={`Butir ${n + 1}`} style={{ padding:'5px 9px', fontSize:12 }} placeholder="cth. Filter bersih" value={i.label} onChange={e => setItem(i.id, 'label', e.target.value)}/></td>
                  <td><div style={{ minWidth:150 }}><SearchSelect ariaLabel={`Jenis isian butir ${n + 1}`} value={i.kind} onChange={v => setItem(i.id, 'kind', v)} options={ITEM_KINDS.map(([k, l]) => ({ value:k, label:l }))}/></div></td>
                  <td>{i.kind === 'choice' ? <input className="input" aria-label={`Pilihan butir ${n + 1}`} style={{ padding:'5px 9px', fontSize:12 }} placeholder="cth. Baik, Aus, Perlu ganti" value={i.options} onChange={e => setItem(i.id, 'options', e.target.value)}/> : <span style={{ fontSize:11, color:'var(--text-300)' }}>—</span>}</td>
                  <td><button className="btn btn-sm-ghost" aria-label={`Hapus butir ${n + 1}`} onClick={() => edit(f => ({ ...f, items: f.items.filter(x => x.id !== i.id) }))} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div style={{ display:'flex', alignItems:'center', gap:16, flexWrap:'wrap', marginTop:10 }}>
            <button className="btn btn-sm-outline" onClick={() => edit(f => ({ ...f, items:[...f.items, newItem()] }))}><Plus size={13}/> Tambah butir</button>
            <span style={{ fontSize:12, color:'var(--text-300)' }}>Wajib diisi sebelum kirim:</span>
            {REQUIRED_FIELDS.filter(([k]) => kind === 'maintenance' || k !== 'parts').map(([k, l]) => (
              <label key={k} style={{ display:'flex', alignItems:'center', gap:5, fontSize:12, color:'var(--text-200)' }}><input className="input" type="checkbox" checked={!!form.required[k]} onChange={e => edit(f => ({ ...f, required:{ ...f.required, [k]: e.target.checked } }))}/>{l}</label>
            ))}
            {dirty && !validForm && <span style={{ fontSize:11.5, color:'var(--down)' }}>Setiap butir perlu nama; butir Pilihan perlu minimal dua pilihan.</span>}
          </div>
        </>)}
        <SourceNote>form berlaku untuk semua aset berjenis {type || '—'}. Form maintenance dipakai saat teknisi mengerjakan Work Order; form inspeksi dipakai untuk inspeksi wajib. Perubahan berlaku untuk pengisian berikutnya; hasil yang sudah dikirim tidak berubah. Siapa yang boleh mengisi diatur lewat peran Technician di Users & Roles.</SourceNote>
      </div>

      </>)}

      {tab === 'hasil' && <ResultList tenantId={tenantId} assets={assets} rf={rf} setRf={setRf} tick={tick} escMsg={escMsg} setEscMsg={setEscMsg} setTick={setTick} />}

      {tab === 'form' && (<>
      {/* 2. Simulasi ponsel */}
      <div className="card p-[15px] gap-0">
        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:12 }}><Smartphone size={14} style={{ color:'var(--cyan)' }}/><span className="sect-lbl">Simulasi Ponsel Teknisi</span></div>
        <div style={{ display:'flex', gap:24, alignItems:'flex-start', flexWrap:'wrap' }}>
          <div style={{ width:330, border:'8px solid var(--bg-elevated)', borderRadius:28, background:'var(--bg-surface)', boxShadow:'var(--shadow-md)', overflow:'hidden', flexShrink:0 }}>
            <div style={{ background:'var(--cyan)', color:'#fff', padding:'10px 14px', display:'flex', alignItems:'center', gap:8 }}>
              {step !== 'scan' && <button aria-label="Kembali" onClick={() => setStep(step === 'asset' || step === 'done' ? 'scan' : 'asset')} style={{ background:'none', border:'none', color:'#fff', cursor:'pointer', padding:0, display:'flex' }}><ArrowLeft size={15}/></button>}
              <span style={{ fontSize:12, fontWeight:700 }}>ESOPT · Aset Gedung</span>
              <span style={{ marginLeft:'auto', fontSize:10, opacity:.9 }}>{who}</span>
            </div>
            <div style={{ padding:14, minHeight:420 }}>
              {step === 'scan' && (<>
                <div style={{ ...lbl }}>Pindai kode QR aset</div>
                <div style={{ display:'flex', justifyContent:'center', padding:'14px 0' }}>{asset ? <QrImage code={asset.code} size={150}/> : null}</div>
                <div style={{ marginBottom:10 }}><SearchSelect ariaLabel="Aset yang dipindai" value={assetId} onChange={setAssetId} options={assets.map(a => ({ value:a.id, label:`${a.code} — ${assetName(a)}` }))}/></div>
                <PhoneBtn icon={ScanLine} tone="btn-primary" disabled={!asset} onClick={() => setStep('asset')}>Pindai</PhoneBtn>
                <div style={{ fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>Di lapangan teknisi memindai label di aset dengan kamera ponsel. Di simulasi ini aset dipilih dari daftar. Teknisi masuk sekali dengan akunnya; nama di kanan atas ikut tercatat.</div>
              </>)}

              {step === 'asset' && asset && (<>
                <div style={{ ...card, marginBottom:12 }}>
                  <div style={{ fontFamily:'var(--font-mono)', fontSize:12, fontWeight:700, color:'var(--cyan)' }}>{asset.code}</div>
                  <div style={{ fontSize:13, color:'var(--text-100)', fontWeight:600 }}>{assetName(asset)}</div>
                  <div style={{ fontSize:11, color:'var(--text-300)' }}>{catOf(asset.type)} · {asset.type}</div>
                  <div style={{ fontSize:11, color:'var(--text-300)' }}>{locOf(asset)}</div>
                  {lifeSafety && <div style={{ fontSize:10.5, color:'var(--down)', marginTop:4 }}>Aset life-safety</div>}
                </div>
                <div style={lbl}>Pekerjaan menunggu</div>
                <div style={{ fontSize:12, color:'var(--text-200)', marginBottom:12 }}>{openWos.length} Work Order terbuka · {duePm.length} PM jatuh tempo</div>
                <PhoneBtn icon={Wrench} tone="btn-primary" onClick={() => setStep('pick')}>Input maintenance</PhoneBtn>
                <PhoneBtn icon={History} onClick={() => setStep('history')}>Cek riwayat maintenance</PhoneBtn>
              </>)}

              {step === 'pick' && asset && (<>
                <div style={lbl}>Pilih pekerjaan</div>
                {openWos.map(w => <PhoneBtn key={w.id} onClick={() => start({ kind:'wo', wo:w })}><span style={{ textAlign:'left' }}><b style={{ fontFamily:'var(--font-mono)' }}>{w.code}</b> · {w.type}<br/><span style={{ fontSize:11, opacity:.85 }}>{w.title}</span></span></PhoneBtn>)}
                {duePm.map(p => <PhoneBtn key={p.id} onClick={() => start({ kind:'pm', pm:p })}><span style={{ textAlign:'left' }}><b style={{ fontFamily:'var(--font-mono)' }}>{p.code}</b> · PM jatuh tempo<br/><span style={{ fontSize:11, opacity:.85 }}>{p.task}</span></span></PhoneBtn>)}
                {openWos.length + duePm.length === 0 && <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:10 }}>Tidak ada Work Order terbuka atau PM jatuh tempo untuk aset ini.</div>}
                <PhoneBtn onClick={() => start({ kind:'inspeksi' })}>Inspeksi</PhoneBtn>
                <PhoneBtn onClick={() => start({ kind:'lapor' })}>Lapor gangguan baru</PhoneBtn>
              </>)}

              {step === 'form' && asset && job && (<>
                <div style={lbl}>{job.kind === 'wo' ? `${job.wo.code} · ${job.wo.type}` : job.kind === 'pm' ? `${job.pm.code} · PM` : job.kind === 'inspeksi' ? 'Inspeksi' : 'Lapor gangguan baru'}</div>
                <div style={{ fontSize:12, color:'var(--text-100)', marginBottom:10 }}>{asset.code} — {job.wo?.title || job.pm?.task || assetName(asset)}</div>
                {jobForm && jobForm.items.map(i => (
                  <div key={i.id} style={{ marginBottom:9 }}>
                    {i.kind === 'check' ? (
                      <label style={{ display:'flex', alignItems:'center', gap:8, fontSize:12.5, color:'var(--text-100)' }}><input className="input" type="checkbox" checked={!!ans[i.id]} onChange={e => setAns(a => ({ ...a, [i.id]: e.target.checked }))}/>{i.label}</label>
                    ) : (<>
                      <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:3 }}>{i.label}</div>
                      {i.kind === 'choice' && <div style={{ display:'inline-block', minWidth:200 }}><SearchSelect ariaLabel={i.label} value={ans[i.id] ?? ''} onChange={v => setAns(a => ({ ...a, [i.id]: v }))} options={i.options.split(',').map(o => o.trim()).filter(Boolean).map(o => ({ value:o, label:o }))} placeholder="— pilih —"/></div>}
                      {i.kind === 'number' && <input className="input" aria-label={i.label} type="number" style={{ padding:'6px 9px', fontSize:12 }} value={ans[i.id] ?? ''} onChange={e => setAns(a => ({ ...a, [i.id]: e.target.value }))}/>}
                      {i.kind === 'note' && <textarea className="textarea" aria-label={i.label} style={{ padding:'6px 9px', fontSize:12, minHeight:44 }} value={ans[i.id] ?? ''} onChange={e => setAns(a => ({ ...a, [i.id]: e.target.value }))}/>}
                    </>)}
                  </div>
                ))}
                {job.kind !== 'lapor' && (<>
                  <div style={{ fontSize:11.5, color:'var(--text-300)', margin:'10px 0 3px' }}>Kondisi aset{jobForm.required.condition ? ' *' : ''}</div>
                  <div style={{ display:'flex', gap:6, marginBottom:9 }}>{KONDISI.map(k => <button key={k} className={`btn ${fill.condition === k ? 'btn-sm-primary' : 'btn-sm-outline'}`} style={{ flex:1, justifyContent:'center' }} onClick={() => setFill(f => ({ ...f, condition:k }))}>{k}</button>)}</div>
                </>)}
                {job.kind === 'lapor' && (<>
                  <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:3 }}>Kategori gangguan</div>
                  <div style={{ marginBottom:9 }}><SearchSelect ariaLabel="Kategori gangguan" value={fill.incCat} onChange={v => setFill(f => ({ ...f, incCat:v }))} options={INCIDENT_CATS.map(c => ({ value:c, label:c }))}/></div>
                  <label style={{ display:'flex', alignItems:'center', gap:8, fontSize:12.5, color:'var(--text-100)', marginBottom:9 }}><input className="input" type="checkbox" checked={fill.urgent} onChange={e => setFill(f => ({ ...f, urgent:e.target.checked }))}/>Darurat — aset tidak bisa dipakai</label>
                </>)}
                {job.kind !== 'inspeksi' && job.kind !== 'lapor' && (<>
                  <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:3 }}>Tindakan yang dilakukan *</div>
                  <textarea className="textarea" aria-label="Tindakan yang dilakukan" style={{ padding:'6px 9px', fontSize:12, minHeight:44, marginBottom:9 }} placeholder="cth. Ganti filter, kencangkan belt" value={fill.action} onChange={e => setFill(f => ({ ...f, action:e.target.value }))}/>
                  <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:3 }}>Lama pengerjaan (jam) *</div>
                  <input className="input" aria-label="Lama pengerjaan" type="number" min="0" step="0.5" style={{ padding:'6px 9px', fontSize:12, marginBottom:9 }} value={fill.hours} onChange={e => setFill(f => ({ ...f, hours:e.target.value }))}/>
                  <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:3 }}>Suku cadang{jobForm.required.parts ? ' *' : ''}</div>
                  <input className="input" aria-label="Suku cadang" style={{ padding:'6px 9px', fontSize:12, marginBottom:9 }} placeholder="cth. Filter G4 × 2" value={fill.parts} onChange={e => setFill(f => ({ ...f, parts:e.target.value }))}/>
                </>)}
                <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:3 }}>{job.kind === 'lapor' ? 'Uraian gangguan *' : `Catatan${jobForm.required.note ? ' *' : ''}`}</div>
                <textarea className="textarea" aria-label="Catatan" style={{ padding:'6px 9px', fontSize:12, minHeight:48, marginBottom:9 }} value={fill.note} onChange={e => setFill(f => ({ ...f, note:e.target.value }))}/>
                <PhoneBtn icon={Camera} onClick={() => setFill(f => ({ ...f, photos:f.photos + 1 }))}>Tambah foto kondisi{jobForm?.required.photo ? ' *' : ''} ({fill.photos})</PhoneBtn>
                {job.kind === 'inspeksi' && (<>
                  <div style={{ fontSize:11.5, color:'var(--text-300)', margin:'4px 0 3px' }}>Sertifikat hasil inspeksi (opsional)</div>
                  <input className="input" aria-label="Nomor sertifikat" style={{ padding:'6px 9px', fontSize:12, marginBottom:6 }} placeholder="Nomor sertifikat" value={fill.certNo} onChange={e => setFill(f => ({ ...f, certNo:e.target.value }))}/>
                  <input className="input" aria-label="Berlaku sampai" type="date" style={{ padding:'6px 9px', fontSize:12, marginBottom:6 }} value={fill.certExpiry} onChange={e => setFill(f => ({ ...f, certExpiry:e.target.value }))}/>
                  <PhoneBtn icon={FileUp} onClick={() => setFill(f => ({ ...f, certFiles:f.certFiles + 1 }))}>Unggah sertifikat ({fill.certFiles})</PhoneBtn>
                </>)}
                <label style={{ display:'flex', alignItems:'center', gap:8, fontSize:12, color:'var(--text-200)', marginBottom:8 }}><input className="input" type="checkbox" checked={fill.shareLoc} onChange={e => setFill(f => ({ ...f, shareLoc:e.target.checked }))}/>Sertakan lokasi ponsel</label>
                <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:8 }}>Dicatat atas nama {who} beserta waktu kirim.</div>
                {missing.length > 0 && <div style={{ fontSize:11, color:'var(--warn)', marginBottom:8, lineHeight:1.45 }}>Belum diisi: {missing.join(', ')}</div>}
                <PhoneBtn icon={CheckCircle} tone="btn-primary" disabled={missing.length > 0} onClick={submit}>Kirim</PhoneBtn>
              </>)}

              {step === 'done' && (
                <div style={{ textAlign:'center', padding:'40px 6px' }}>
                  <CheckCircle size={40} style={{ color:'var(--up)' }}/>
                  <div style={{ fontSize:13, color:'var(--text-100)', fontWeight:600, margin:'12px 0 6px' }}>Terkirim</div>
                  <div style={{ fontSize:12, color:'var(--text-200)', lineHeight:1.55, marginBottom:8 }}>{result}</div>
                  <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:16 }}>Dicatat atas nama {who} · {fmtWhen(new Date().toISOString())}</div>
                  <PhoneBtn icon={ScanLine} onClick={() => setStep('scan')}>Pindai aset lain</PhoneBtn>
                </div>
              )}

              {step === 'history' && asset && (<>
                <div style={lbl}>Riwayat maintenance · {asset.code}</div>
                {myWos.length + myInsp.length === 0 && <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Belum ada riwayat untuk aset ini.</div>}
                {myWos.map(w => (
                  <div key={w.id} style={{ ...card, marginBottom:8 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:6 }}><span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)' }}>{w.code}</span><span className={`badge ${WO_STATUS_C[w.status] || ''}`} style={{ fontSize:8.5 }}>{w.status}</span><span style={{ marginLeft:'auto', fontSize:10, color:'var(--text-300)' }}>{fmtWhen(w.opened)}</span></div>
                    <div style={{ fontSize:12, color:'var(--text-100)' }}>{w.title}</div>
                    {w.action && <div style={{ fontSize:11, color:'var(--text-200)' }}>Tindakan: {w.action}</div>}
                    <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{w.type} · {w.mobile?.by || w.vendor}{w.condition ? ` · kondisi ${w.condition}` : ''}{w.photos ? ` · ${w.photos} foto` : ''}</div>
                  </div>
                ))}
                {myInsp.map(i => (
                  <div key={i.id} style={{ ...card, marginBottom:8 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:6 }}><span className="badge badge-info" style={{ fontSize:8.5 }}>Inspeksi</span><span style={{ marginLeft:'auto', fontSize:10, color:'var(--text-300)' }}>{fmtWhen(i.at)}</span></div>
                    <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{i.by} · kondisi {i.condition || '—'} · {i.photos} foto{i.certNo ? ` · sertifikat ${i.certNo}` : ''}</div>
                  </div>
                ))}
              </>)}
            </div>
          </div>

          <div style={{ flex:'1 1 320px', fontSize:12, color:'var(--text-200)', lineHeight:1.65 }}>
            <div className="sect-lbl mb-3">Yang terjadi setelah Kirim</div>
            <div>• <b>Work Order terbuka</b> — hasil form, kondisi, dan lama pengerjaan tersimpan di Work Order itu. Aset biasa langsung Selesai; aset life-safety masuk Testing dan menunggu approval Manager.</div>
            <div>• <b>PM jatuh tempo</b> — sistem membuat Work Order preventif, lalu jadwal berikutnya bergeser setelah selesai.</div>
            <div>• <b>Inspeksi</b> — hasil form inspeksi tersimpan sebagai bukti. Bila nomor dan masa berlaku sertifikat diisi, sertifikatnya langsung tercatat di Compliance & Sertifikasi.</div>
            <div>• <b>Lapor gangguan baru</b> — menjadi Work Order korektif (atau darurat) berstatus Open untuk ditugaskan admin gedung.</div>
            <div style={{ marginTop:8 }}>Kondisi aset yang diisi teknisi memperbarui Health Score. Riwayat di ponsel tidak menampilkan biaya.</div>
            <div style={{ display:'flex', gap:8, marginTop:14, flexWrap:'wrap' }}>
              <button className="btn btn-sm-outline" onClick={() => onNavigate?.('ticket-all', { module: 'Building' })}>Lihat di Ticketing</button>
              <button className="btn btn-sm-outline" onClick={() => onNavigate?.('bld-registry')}>Lihat detail aset</button>
            </div>
            <SourceNote>kiriman dari simulasi ini benar-benar menulis ke data prototype. Foto, berkas sertifikat, dan lokasi ponsel belum diambil sungguhan: foto dan berkas hanya dihitung jumlahnya, lokasi diisi dari lokasi aset.</SourceNote>
          </div>
        </div>
      </div>
      </>)}
    </div>
  )
}

// Hasil isian teknisi (inspeksi dan Work Order dari ponsel). Temuan bermasalah
// (kondisi Buruk, atau checklist bernilai Tidak) bisa dieskalasi ke Ticketing.
// Satu aset bisa menghasilkan lebih dari satu tiket bila penanganannya berbeda.
function ResultList({ tenantId, assets, rf, setRf, tick, escMsg, setEscMsg, setTick }) {
  const insp = loadInspections(tenantId).map(i => ({ id: i.id, kind: 'Inspeksi', asset: i.asset, at: i.at, by: i.by, condition: i.condition, summary: (i.answers || []).map(a => `${a.label}: ${a.value}`).join(' · '), problem: i.condition === 'Buruk' || (i.answers || []).some(a => a.value === 'Tidak'), photos: i.photos, cert: i.certNo }))
  const wo = WorkOrders.load(tenantId).filter(w => w.mobile).map(w => ({ id: w.id, kind: 'Work Order', asset: w.system, at: w.closed || w.opened, by: w.mobile.by, condition: w.condition, summary: `${w.title}${w.action ? ` · tindakan: ${w.action}` : ''}`, problem: w.condition === 'Buruk', photos: w.photos || 0, cert: '' }))
  const rows = [...insp, ...wo]
    .filter(r => !rf.asset || r.asset === rf.asset)
    .filter(r => !rf.from || String(r.at).slice(0, 10) >= rf.from)
    .filter(r => !rf.to || String(r.at).slice(0, 10) <= rf.to)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
  const escalate = async (r) => {
    try {
      const code = await nextDbCode(tenantId, 'tickets', 'INC')
      await Tickets.create(tenantId, { code, priority: r.condition === 'Buruk' ? 'P1' : 'P2', status: 'Open', title: `[${r.asset}] Temuan ${r.kind.toLowerCase()}: ${r.summary.slice(0, 90)}`, assignee: null, team: null, asset: r.asset, site: null, created_by: r.by || 'system', module: 'Building', wo_type: 'Corrective', description: `Dari hasil isian ${r.kind} oleh ${r.by}, ${fmtWhen(r.at)}. ${r.summary}` })
      setEscMsg(m => ({ ...m, [r.id]: `Tiket ${code} dibuat` }))
    } catch (e) { setEscMsg(m => ({ ...m, [r.id]: `Gagal membuat tiket: ${e.message}` })) }
  }
  return (
    <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
      <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom:10 }}>
        <ClipboardList size={14} style={{ color:'var(--cyan)' }}/><span className="sect-lbl">Hasil Isian Teknisi</span>
        <div style={{ width:240 }}><SearchSelect ariaLabel="Filter aset hasil isian" value={rf.asset} onChange={v => setRf(f => ({ ...f, asset:v }))} options={[{ value:'', label:'Semua aset' }, ...assets.map(a => ({ value:a.code, label:`${a.code} — ${assetName(a)}` }))]}/></div>
        <input className="input" aria-label="Dari tanggal" type="date" style={{ width:150, padding:'5px 8px', fontSize:12 }} value={rf.from} onChange={e => setRf(f => ({ ...f, from:e.target.value }))}/>
        <input className="input" aria-label="Sampai tanggal" type="date" style={{ width:150, padding:'5px 8px', fontSize:12 }} value={rf.to} onChange={e => setRf(f => ({ ...f, to:e.target.value }))}/>
        <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{rows.length} hasil</span>
      </div>
      <div className="table-container"><table className="table dtable">
        <thead><tr><th>Waktu</th><th>Aset</th><th>Jenis</th><th>Pelaku</th><th>Kondisi</th><th>Ringkasan isian</th><th>Foto</th><th>Eskalasi</th></tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={8} style={{ textAlign:'center', padding:22, color:'var(--text-300)', fontSize:12 }}>Belum ada hasil isian. Kirim satu dari simulasi ponsel di bawah.</td></tr>}
          {rows.map(r => (
            <tr key={`${r.kind}:${r.id}`}>
              <td style={{ fontSize:10.5, color:'var(--text-300)', whiteSpace:'nowrap' }}>{fmtWhen(r.at)}</td>
              <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)' }}>{r.asset}</td>
              <td style={{ fontSize:11.5 }}>{r.kind}{r.cert && <span className="badge badge-info" style={{ fontSize:8.5, marginLeft:5 }}>sertifikat</span>}</td>
              <td style={{ fontSize:11.5 }}>{r.by}</td>
              <td>{r.condition ? <span className={`badge ${r.condition === 'Buruk' ? 'badge-critical' : r.condition === 'Cukup' ? 'badge-warn' : 'badge-up'}`} style={{ fontSize:9 }}>{r.condition}</span> : <span style={{ color:'var(--text-300)' }}>—</span>}</td>
              <td style={{ fontSize:11, color:'var(--text-200)', maxWidth:340 }}>{r.summary}</td>
              <td style={{ ...mono(), fontSize:11 }}>{r.photos}</td>
              <td>{r.problem ? (escMsg[r.id] ? <span style={{ fontSize:11, color:'var(--up)' }}>{escMsg[r.id]}</span> : <button className="btn btn-sm-outline" onClick={() => escalate(r)} style={{ padding:'3px 8px', fontSize:11 }}><Ticket size={11}/> Buat tiket</button>) : <span style={{ fontSize:11, color:'var(--text-300)' }}>—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <SourceNote>hasil isian dari inspeksi dan Work Order yang dikirim dari ponsel. Nama pelaku diambil dari user yang sedang login. Temuan dengan kondisi Buruk atau checklist bernilai Tidak bisa dibuatkan tiket di Ticketing; satu temuan bisa menghasilkan lebih dari satu tiket bila ditangani berbeda.</SourceNote>
    </div>
  )
}
const mono = () => ({ fontFamily:'var(--font-mono)' })
