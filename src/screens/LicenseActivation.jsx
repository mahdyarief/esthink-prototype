import { useState, useEffect, useMemo } from 'react'
import {
  KeyRound, Plus, X, Trash2, RefreshCw, Lock, Unlock, ChevronRight, ChevronDown,
  AlertTriangle, CheckCircle2, PackagePlus, ShieldCheck, Store, RotateCw, Download,
} from 'lucide-react'
import { loadCompanies, companySub, companyMenus, domainsIn, PRODUCT_TAGS, productOfMenus } from '../lib/licensing'
import {
  DEPLOYMENTS, USE_STATE, VALIDITY, FREE_OUTLETS, DEFAULT_GRACE,
  loadLicenses, addLicense, updateLicense, removeLicense,
  validityOf, daysToExpiry, activateLicense, markUsedElsewhere, renewLicense,
  newLicenseNo, signatureValid, deploymentLabel, licenseFileText, licenseFileName,
  loadAddons, addOutletAddons, removeAddon, outletQuotaOf,
} from '../lib/licenses'
import { outletUsed } from '../lib/licenseMaster'

const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const today = () => new Date().toISOString().slice(0, 10)
const plusYear = (d) => { const x = new Date(d); x.setFullYear(x.getFullYear() + 1); return x.toISOString().slice(0, 10) }
const EMPTY = () => ({
  companyId:'', licenseNo:newLicenseNo(), deployment:'cloud', useState:'belum_aktif',
  start:today(), expiry:plusYear(today()), graceDays:DEFAULT_GRACE, note:'',
})

const Field = ({ label, hint, children }) => (
  <label style={{ display:'flex', flexDirection:'column', gap:5 }}>
    <span style={{ fontSize:11.5, color:'var(--text-300)' }}>{label}</span>
    {children}
    {hint && <span style={{ fontSize:10, color:'var(--text-300)', lineHeight:1.5 }}>{hint}</span>}
  </label>
)
const Lbl = ({ children }) => (
  <div style={{ fontSize:10.5, fontWeight:600, color:'var(--text-300)', letterSpacing:'.05em', textTransform:'uppercase', marginBottom:5 }}>{children}</div>
)
const Kpi = ({ icon, label, value, tone }) => (
  <div className="card p-[15px] gap-0" style={{ padding:'12px 15px' }}>
    <div style={{ display:'flex', alignItems:'center', gap:7, color:'var(--text-300)', fontSize:10.5, textTransform:'uppercase', letterSpacing:'.05em' }}>
      <span style={{ color:tone }}>{icon}</span>{label}
    </div>
    <div style={{ fontSize:22, fontWeight:700, fontFamily:'var(--font-mono)', color:tone, marginTop:5 }}>{value}</div>
  </div>
)

// Lisensi ▸ Lisensi & Aktivasi — satu layar untuk ESOPT dan ESTHINK.
// Sengaja SEDERHANA untuk MVP: lisensi hanya menjawab "boleh dipakai atau tidak,
// sampai kapan, di instalasi mana, berapa outlet". Cakupan modul TIDAK diulang
// di sini — ia milik paket yang dilanggan company, dan hanya ditampilkan.
export default function LicenseActivation() {
  const [companies, setCompanies] = useState([])
  const [rows, setRows] = useState([])
  const [fCompany, setFCompany] = useState('')
  const [expanded, setExpanded] = useState(null)
  const [form, setForm] = useState(null)          // null = modal tertutup
  const [editingId, setEditingId] = useState(null)
  const [addonFor, setAddonFor] = useState(null)
  const [addonQty, setAddonQty] = useState(1)
  const [addonNote, setAddonNote] = useState('')

  useEffect(() => { setCompanies(loadCompanies()); setRows(loadLicenses()) }, [])
  const coById  = id => companies.find(c => c.id === id) || null
  const coName  = id => coById(id)?.name || '—'
  const pkgOf   = id => companySub(coById(id))
  const menusOf = id => [...companyMenus(coById(id))]
  const hasEsthink = id => menusOf(id).includes('retail')
  const quotaOf = id => outletQuotaOf(id, hasEsthink(id))
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const filtered = useMemo(() => rows.filter(l => !fCompany || l.companyId === fCompany), [rows, fCompany])
  const kpi = useMemo(() => {
    const v = rows.map(l => validityOf(l))
    return {
      active: v.filter(x => x === 'active').length,
      soon: rows.filter(l => validityOf(l) === 'active' && daysToExpiry(l) <= 30).length,
      bad: v.filter(x => x !== 'active').length,
      addons: companies.reduce((s, c) => s + loadAddons(c.id).length, 0),
    }
  }, [rows, companies])

  const openIssue = () => { setEditingId(null); setForm({ ...EMPTY(), companyId: companies[0]?.id || '' }) }
  const openEdit  = (l) => { setEditingId(l.id); setForm({ ...EMPTY(), ...l }) }

  const validForm = form?.companyId && form?.licenseNo && form?.start && form?.expiry
  const save = () => {
    if (!validForm) return
    const payload = { ...form, graceDays: Number(form.graceDays) || DEFAULT_GRACE }
    setRows(editingId ? updateLicense(editingId, payload) : addLicense(payload))
    setForm(null); setEditingId(null)
  }
  // Unduh file .lic untuk dikirim ke pelanggan — inilah yang nanti diunggah
  // Company Admin di instalasinya sendiri (jalur aktivasi mandiri).
  const downloadFile = (l) => {
    const blob = new Blob([licenseFileText(l, coName(l.companyId))], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = licenseFileName(l)
    document.body.appendChild(a); a.click(); a.remove()
    URL.revokeObjectURL(url)
  }

  const saveAddon = () => {
    addOutletAddons(addonFor.companyId, addonQty, addonNote.trim())
    setRows(loadLicenses()); setAddonFor(null); setAddonQty(1); setAddonNote('')
  }

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Lisensi · Lisensi &amp; Aktivasi</h1>
          <div className="page-sub">Izin pakai per tenant — aktivasi, masa berlaku, dan kuota outlet ESTHINK</div>
        </div>
        <button className="btn btn-sm-primary" onClick={openIssue}><Plus size={13}/> Terbitkan Lisensi</button>
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:'11px 14px', marginBottom:14, fontSize:11.5, color:'var(--text-300)', lineHeight:1.7 }}>
        <b>Apa yang didapat</b> tenant ditentukan <b>paket</b> di Company Master — tidak diulang di sini.
        Lisensi hanya menjawab: <b>boleh dipakai atau tidak</b>, sejak kapan sampai kapan, di instalasi mana,
        dan berapa outlet (khusus paket yang memuat ESTHINK). Saat lisensi <i>locked</i>, seluruh menu tertutup
        walau isi paketnya tidak berubah.
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:14 }}>
        <Kpi icon={<CheckCircle2 size={14}/>} label="Lisensi berlaku" value={kpi.active} tone="var(--up)"/>
        <Kpi icon={<AlertTriangle size={14}/>} label="Jatuh tempo ≤ 30 hari" value={kpi.soon} tone="var(--warn)"/>
        <Kpi icon={<Lock size={14}/>} label="Grace / Locked / belum aktif" value={kpi.bad} tone="var(--down)"/>
        <Kpi icon={<Store size={14}/>} label="Outlet Add-on terbit" value={kpi.addons} tone="#8B5CF6"/>
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <select className="select w-full" aria-label="Filter tenant" style={{ width:230, padding:'5px 10px', fontSize:12, cursor:'pointer' }} value={fCompany} onChange={e => setFCompany(e.target.value)}>
            <option value="">Semua tenant</option>
            {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{filtered.length} lisensi</span>
        </div>

        <div className="table-container"><table className="table dtable">
          <thead>
            <tr>
              <th style={{ width:28 }}></th>
              <th>Tenant / Nomor Lisensi</th><th>Paket (dari Company Master)</th><th>Periode</th>
              <th>Status Penggunaan</th><th>Masa Berlaku</th><th>Kuota Outlet</th><th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={8} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Belum ada lisensi diterbitkan</td></tr>
            )}
            {filtered.map(l => {
              const v = validityOf(l), vm = VALIDITY[v], um = USE_STATE[l.useState]
              const d = daysToExpiry(l)
              const open = expanded === l.id
              const pkg = pkgOf(l.companyId)
              const retail = hasEsthink(l.companyId)
              const q = quotaOf(l.companyId)
              const used = outletUsed()
              const t = pkg ? (PRODUCT_TAGS[pkg.product || productOfMenus(pkg.menus)] || PRODUCT_TAGS.platform) : null
              return [
                <tr key={l.id}>
                  <td>
                    <button className="btn btn-sm-ghost" aria-label={open ? 'Tutup detail' : 'Lihat detail lisensi'}
                      onClick={() => setExpanded(open ? null : l.id)} style={{ padding:'2px 4px' }}>
                      {open ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}
                    </button>
                  </td>
                  <td style={{ fontSize:12.5, color:'var(--text-100)', fontWeight:500 }}>
                    {coName(l.companyId)}
                    <div style={{ fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--text-300)' }}>
                      {l.licenseNo} · {deploymentLabel(l.deployment)}
                    </div>
                  </td>
                  <td style={{ fontSize:11.5, maxWidth:240 }}>
                    {pkg ? <>
                      <span style={{ color:'var(--text-100)' }}>{pkg.name}</span>
                      {t && <span className="tag" style={{ fontSize:9, marginLeft:6, borderColor:t.color, color:t.color }}>{t.label}</span>}
                      <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:2 }}>
                        {domainsIn(menusOf(l.companyId)).map(m => m.label.replace('ESTHINK — ', 'ESTHINK ')).join(' · ') || 'tanpa modul domain'}
                      </div>
                    </> : <span style={{ color:'var(--down)' }}>tenant belum punya paket</span>}
                  </td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11 }}>
                    {l.start} → {l.expiry}
                    <div style={{ fontSize:10, color: d <= 30 ? 'var(--warn)' : 'var(--text-300)' }}>
                      {d >= 0 ? `${d} hari lagi` : `lewat ${-d} hari · grace ${l.graceDays} hari`}
                    </div>
                  </td>
                  <td><span className={`badge ${um.badge}`}>{um.label}</span></td>
                  <td><span className={`badge ${vm.badge}`}>{vm.label}</span></td>
                  <td style={{ fontSize:11.5 }}>
                    {!retail && <span style={{ color:'var(--text-300)' }}>—</span>}
                    {retail && (
                      <div>
                        <div style={{ fontFamily:'var(--font-mono)', color: used >= q.total ? 'var(--down)' : '#8B5CF6', fontWeight:600 }}>{used}/{q.total}</div>
                        <div style={{ fontSize:10, color:'var(--text-300)' }}>{q.free} gratis + {q.addon} add-on</div>
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ display:'flex', gap:5, flexWrap:'wrap' }}>
                      {l.useState !== 'aktif'
                        ? <button className="btn btn-sm-ghost" title="Aktivasi lisensi" onClick={() => setRows(activateLicense(l.id, l.deployment))} style={{ padding:'3px 8px', color:'var(--up)' }}><Unlock size={12}/></button>
                        : <button className="btn btn-sm-ghost" title="Tandai sudah dipakai di instalasi lain" onClick={() => setRows(markUsedElsewhere(l.id))} style={{ padding:'3px 8px', color:'var(--warn)' }}><Lock size={12}/></button>}
                      {l.deployment === 'onprem' && (
                        <button className="btn btn-sm-ghost" title="Unduh file lisensi (.lic) untuk dikirim ke pelanggan" onClick={() => downloadFile(l)} style={{ padding:'3px 8px' }}><Download size={12}/></button>
                      )}
                      <button className="btn btn-sm-ghost" title="Perpanjang 1 tahun" onClick={() => setRows(renewLicense(l.id))} style={{ padding:'3px 8px' }}><RefreshCw size={12}/></button>
                      {retail && <button className="btn btn-sm-ghost" title="Terbitkan Outlet Add-on" onClick={() => setAddonFor(l)} style={{ padding:'3px 8px', color:'#8B5CF6' }}><PackagePlus size={12}/></button>}
                      <button className="btn btn-sm-ghost" title="Ubah lisensi" onClick={() => openEdit(l)} style={{ padding:'3px 8px' }}><KeyRound size={12}/></button>
                      <button className="btn btn-sm-ghost" title="Hapus lisensi" onClick={() => setRows(removeLicense(l.id))} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button>
                    </div>
                  </td>
                </tr>,
                open && (
                  <tr key={`${l.id}-d`}>
                    <td colSpan={8} style={{ background:'var(--bg-overlay)', padding:'14px 18px' }}>
                      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:18 }}>
                        <div>
                          <Lbl>Validasi offline</Lbl>
                          <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:11.5, marginBottom:12 }}>
                            <ShieldCheck size={13} style={{ color: signatureValid(l) ? 'var(--up)' : 'var(--down)' }}/>
                            <span style={{ fontFamily:'var(--font-mono)' }}>{l.signature}</span>
                            <span className={`badge ${signatureValid(l) ? 'badge-up' : 'badge-critical'}`}>
                              {signatureValid(l) ? 'signature valid' : 'signature tidak cocok'}
                            </span>
                          </div>
                          <Lbl>Isi paket</Lbl>
                          <div style={{ fontSize:11.5, color:'var(--text-200)', lineHeight:1.6 }}>
                            {pkg
                              ? <>{(pkg.menus || []).length} menu — diatur di <b>Subscription</b>, dan tertutup seluruhnya saat lisensi ini locked.</>
                              : 'Tenant belum memiliki paket.'}
                          </div>
                          {l.note && <div style={{ fontSize:11, color:'var(--text-300)', marginTop:10 }}>Catatan: {l.note}</div>}
                          {l.activatedAt && (
                            <div style={{ fontSize:11, color:'var(--text-300)', marginTop:4 }}>
                              Diaktifkan {new Date(l.activatedAt).toLocaleDateString('id-ID')} · {deploymentLabel(l.deployment)}
                            </div>
                          )}
                        </div>

                        <div>
                          <Lbl>Outlet Add-on (perpetual)</Lbl>
                          {!retail && <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Paket tenant ini tidak memuat ESTHINK.</div>}
                          {retail && (() => {
                            const addons = loadAddons(l.companyId)
                            return (
                              <>
                                <div style={{ fontSize:11.5, color:'var(--text-200)', marginBottom:8, lineHeight:1.6 }}>
                                  {FREE_OUTLETS} outlet gratis + {addons.length} add-on = <b>{q.total} outlet</b>. Terpakai {used}.
                                  {v === 'locked' && <span style={{ color:'var(--down)' }}> Lisensi tidak berlaku — outlet terkunci, add-on tidak hangus.</span>}
                                </div>
                                <div className="table-container"><table className="table dtable" style={{ background:'transparent' }}>
                                  <thead><tr><th>ID</th><th>Dibeli</th><th>Catatan</th><th></th></tr></thead>
                                  <tbody>
                                    {addons.length === 0 && <tr><td colSpan={4} style={{ fontSize:11.5, color:'var(--text-300)' }}>Belum ada add-on — tenant memakai {FREE_OUTLETS} outlet gratis.</td></tr>}
                                    {addons.map(a => (
                                      <tr key={a.id}>
                                        <td style={{ fontFamily:'var(--font-mono)', fontSize:10.5 }}>{a.id}</td>
                                        <td style={{ fontFamily:'var(--font-mono)', fontSize:10.5 }}>{a.purchased}</td>
                                        <td style={{ fontSize:11.5 }}>{a.note || '—'}</td>
                                        <td>
                                          <button className="btn btn-sm-ghost" title="Hapus add-on" style={{ padding:'2px 6px', color:'var(--down)' }}
                                            onClick={() => { removeAddon(l.companyId, a.id); setRows(loadLicenses()) }}><Trash2 size={11}/></button>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table></div>
                              </>
                            )
                          })()}
                        </div>
                      </div>
                    </td>
                  </tr>
                ),
              ]
            })}
          </tbody>
        </table></div>
      </div>

      <div style={{ marginTop:12, fontSize:11.5, color:'var(--text-300)', lineHeight:1.7 }}>
        <b>Aktivasi mengikuti mode deployment.</b> <b>Cloud</b> → Estrada menekan tombol aktivasi di daftar ini, selesai;
        pelanggan tidak pernah memegang file. <b>On-Premise</b> → unduh <b>file .lic</b> (ikon unduh, hanya muncul untuk
        lisensi on-prem) lalu kirim ke pelanggan; Company Admin mengunggahnya di instalasinya sendiri dan tanda tangannya
        diverifikasi tanpa koneksi ke Estrada.
        <br/><b>Outlet Add-on bersifat perpetual</b> dan tetap milik tenant: saat lisensi tidak diperpanjang, outlet dikunci
        (view &amp; edit) tetapi add-on tidak hangus dan otomatis berlaku lagi saat reaktivasi. Kuota terpakai dihitung
        dari outlet aktif, jadi outlet yang ditutup mengembalikan slotnya.
      </div>

      {/* ── Modal: terbitkan / ubah lisensi ─────────────────────────────── */}
      {form && (() => {
        const pkg = pkgOf(form.companyId)
        const retail = hasEsthink(form.companyId)
        const addons = form.companyId ? loadAddons(form.companyId).length : 0
        return (
          <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setForm(null) }}>
            <div role="dialog" aria-modal="true" aria-label={editingId ? 'Ubah Lisensi' : 'Terbitkan Lisensi'}
              style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:560, maxWidth:'94vw', maxHeight:'90vh', display:'flex', flexDirection:'column', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
              <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 }}>
                <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editingId ? 'Ubah Lisensi' : 'Terbitkan Lisensi'}</h2>
                <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setForm(null)}><X size={14}/></button>
              </div>

              <div style={{ padding:'18px 20px', overflowY:'auto', display:'grid', gap:14 }}>
                <Field label="Company / Tenant">
                  <select className="select w-full" style={{ cursor:'pointer' }} value={form.companyId} onChange={e => setF('companyId', e.target.value)}>
                    <option value="">— Pilih tenant —</option>
                    {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>

                {/* Cakupan hanya DITAMPILKAN — sumbernya paket di Company Master */}
                <div style={{ padding:'11px 13px', background:'var(--bg-overlay)', borderRadius:8, border:'1px solid var(--border-dim)' }}>
                  <Lbl>Paket tenant ini</Lbl>
                  {pkg ? (
                    <>
                      <div style={{ fontSize:12.5, color:'var(--text-100)', fontWeight:600 }}>{pkg.name}</div>
                      <div style={{ fontSize:11, color:'var(--text-300)', marginTop:3, lineHeight:1.6 }}>
                        {(pkg.menus || []).length} menu ·{' '}
                        {domainsIn(menusOf(form.companyId)).map(m => m.label.replace('ESTHINK — ', 'ESTHINK ')).join(' · ') || 'tanpa modul domain'}
                      </div>
                      <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:5 }}>
                        Ubah cakupan lewat paket di <b>Company Master</b> — lisensi tidak menyimpan daftar modul sendiri.
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize:11.5, color:'var(--down)' }}>Tenant ini belum punya paket. Tetapkan dulu di Company Master.</div>
                  )}
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <Field label="Nomor Lisensi / Kode Aktivasi" hint="Single-use — satu kode untuk satu instalasi.">
                    <div style={{ display:'flex', gap:6 }}>
                      <input className="input" style={{ fontFamily:'var(--font-mono)' }} value={form.licenseNo} onChange={e => setF('licenseNo', e.target.value.toUpperCase())}/>
                      <button className="btn btn-sm-outline" title="Buat nomor baru"
                        onClick={() => setF('licenseNo', newLicenseNo(retail && !domainsIn(menusOf(form.companyId)).some(m => m.product === 'esopt') ? 'EST' : 'ESO'))}><RotateCw size={12}/></button>
                    </div>
                  </Field>
                  <Field label="Mode Deployment" hint={form.deployment === 'onprem'
                    ? 'On-Premise: terbitkan lalu unduh file .lic dan kirim ke pelanggan untuk diunggah di instalasinya.'
                    : 'Cloud: cukup tekan aktivasi di daftar lisensi — pelanggan tidak perlu file apa pun.'}>
                    <select className="select w-full" style={{ cursor:'pointer' }} value={form.deployment} onChange={e => setF('deployment', e.target.value)}>
                      {DEPLOYMENTS.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Status Penggunaan">
                    <select className="select w-full" style={{ cursor:'pointer' }} value={form.useState} onChange={e => setF('useState', e.target.value)}>
                      {Object.entries(USE_STATE).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Grace period (hari)" hint="Tenggang setelah jatuh tempo sebelum akses dikunci.">
                    <input className="input" type="number" min="0" value={form.graceDays} onChange={e => setF('graceDays', e.target.value)}/>
                  </Field>
                  <Field label="Tanggal Mulai"><input className="input" type="date" value={form.start} onChange={e => setF('start', e.target.value)}/></Field>
                  <Field label="Tanggal Berakhir"><input className="input" type="date" value={form.expiry} onChange={e => setF('expiry', e.target.value)}/></Field>
                </div>

                {retail && (
                  <div style={{ padding:'11px 13px', border:'1px solid #8B5CF6', borderRadius:8, background:'rgba(139,92,246,.06)' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
                      <Store size={13} style={{ color:'#8B5CF6' }}/>
                      <span style={{ fontSize:11.5, fontWeight:700, color:'#8B5CF6', textTransform:'uppercase', letterSpacing:'.05em' }}>Kuota Outlet</span>
                    </div>
                    <div style={{ fontSize:11.5, color:'var(--text-200)', lineHeight:1.65 }}>
                      Paket tenant memuat ESTHINK → lisensi ini menyertakan <b>{FREE_OUTLETS} outlet gratis</b>,
                      ditambah <b>{addons} Outlet Add-on</b> yang sudah dimiliki = <b>{FREE_OUTLETS + addons} outlet</b>.
                      Add-on diterbitkan dari daftar lisensi dan tidak hangus saat lisensi berakhir.
                    </div>
                  </div>
                )}

                <Field label="Catatan"><input className="input" placeholder="mis. nomor kontrak / PO" value={form.note} onChange={e => setF('note', e.target.value)}/></Field>
              </div>

              <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, flexShrink:0 }}>
                <span style={{ fontSize:10.5, color:'var(--text-300)' }}>
                  {!validForm ? 'Tenant, nomor lisensi, dan periode wajib diisi' : `${form.start} → ${form.expiry}`}
                </span>
                <div style={{ display:'flex', gap:8 }}>
                  <button className="btn btn-sm-outline" onClick={() => setForm(null)}>Batal</button>
                  <button className="btn btn-sm-primary" onClick={save} disabled={!validForm}>{editingId ? 'Simpan' : 'Terbitkan'}</button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ── Modal: terbitkan Outlet Add-on ──────────────────────────────── */}
      {addonFor && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setAddonFor(null) }}>
          <div role="dialog" aria-modal="true" aria-label="Terbitkan Outlet Add-on"
            style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:440, maxWidth:'92vw', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>Terbitkan Outlet Add-on</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setAddonFor(null)}><X size={14}/></button>
            </div>
            <div style={{ padding:'18px 20px', display:'grid', gap:12 }}>
              <div style={{ fontSize:11.5, color:'var(--text-300)', lineHeight:1.65 }}>
                Tenant <b style={{ color:'var(--text-100)' }}>{coName(addonFor.companyId)}</b> — perpetual, satu license per outlet.
                Kuota sekarang {quotaOf(addonFor.companyId).total} outlet.
              </div>
              <Field label="Jumlah outlet"><input className="input" type="number" min="1" value={addonQty} onChange={e => setAddonQty(e.target.value)}/></Field>
              <Field label="Catatan / nama outlet"><input className="input" value={addonNote} onChange={e => setAddonNote(e.target.value)} placeholder="mis. Bistro Senopati"/></Field>
              <div style={{ fontSize:11.5, color:'var(--text-200)' }}>
                Kuota setelah penerbitan: <b>{quotaOf(addonFor.companyId).total + (Number(addonQty) || 0)}</b> outlet.
              </div>
            </div>
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" onClick={() => setAddonFor(null)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={saveAddon}>Terbitkan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
