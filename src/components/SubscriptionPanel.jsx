import { useState, useEffect } from 'react'
import { AlertTriangle, Lock, CheckCircle2, Mail, Upload, RefreshCw, ChevronDown, ChevronRight, Copy, X } from 'lucide-react'
import { MENU_CATALOG, MENU_LABEL, PRODUCT_TAGS, companySub, productOfMenus, domainsIn, menuScope } from '../lib/licensing'
import { buildDraft, mailtoUrl, draftAsText, SALES_EMAIL } from '../lib/subscriptionRequests'
import { companyByName, LIC_STATE, licenseState, daysToExpiry, outletUsed, outletQuota, licenseOf } from '../lib/licenseMaster'
import { loadAddons, FREE_OUTLETS, deploymentLabel, isOnPrem } from '../lib/licenses'
import LicenseUpload from '../components/LicenseUpload'

// Panel langganan tenant — dipakai DUA layar dengan isi yang sama persis:
//   • ESOPT   ▸ Langganan Saya          (dengan judul halaman)
//   • ESTHINK ▸ Data & Administration ▸ Lisensi & Kuota   (hideHeader, judulnya
//     sudah dibawa tab hub)
// Sebelumnya keduanya berdiri sendiri dengan isi yang beda-beda tipis — dua
// tempat menjawab pertanyaan yang sama adalah dua tempat yang bisa berselisih.
//
// READ-ONLY dan sengaja padat: paket, periode, dan kuota adalah wewenang
// Estrada; tenant hanya melihat dan mengajukan. Yang TIDAK ada di sini — dan
// tidak akan pernah ada — adalah harga, tagihan, dan metode pembayaran:
// penagihan berjalan di luar sistem, jadi menampilkan nominal di layar hanya
// melahirkan angka kedua yang bisa berselisih dengan invoice sungguhan.

const Row = ({ label, children, tone }) => (
  <tr>
    <th style={{ textAlign:'left', width:170, padding:'9px 14px', fontSize:11.5, fontWeight:500,
      color:'var(--text-300)', background:'var(--bg-overlay)', borderBottom:'1px solid var(--border-dim)', verticalAlign:'top' }}>
      {label}
    </th>
    <td style={{ padding:'9px 14px', fontSize:12.5, color: tone || 'var(--text-100)', borderBottom:'1px solid var(--border-dim)' }}>
      {children}
    </td>
  </tr>
)

const Action = ({ icon: Icon, label, sub, onClick, disabled }) => (
  <button onClick={onClick} disabled={disabled}
    style={{ display:'flex', alignItems:'flex-start', gap:10, width:'100%', textAlign:'left', padding:'11px 13px',
      background:'none', border:'none', borderBottom:'1px solid var(--border-dim)', cursor: disabled ? 'default' : 'pointer',
      opacity: disabled ? .5 : 1 }}>
    <Icon size={14} style={{ color:'var(--cyan)', flexShrink:0, marginTop:1 }}/>
    <span style={{ minWidth:0 }}>
      <span style={{ display:'block', fontSize:12.5, color:'var(--text-100)', fontWeight:500 }}>{label}</span>
      {sub && <span style={{ display:'block', fontSize:10.5, color:'var(--text-300)', lineHeight:1.5, marginTop:1 }}>{sub}</span>}
    </span>
  </button>
)

export default function SubscriptionPanel({ tenantName, product, hideHeader = false }) {
  const [company, setCompany] = useState(null)
  const [draft, setDraft] = useState(null)   // { jenis, subject, body }
  const [copied, setCopied] = useState(false)
  const [openIsi, setOpenIsi] = useState(false)
  const [bukaUnggah, setBukaUnggah] = useState(false)

  useEffect(() => { setCompany(companyByName(tenantName)) }, [tenantName])

  if (!company) {
    return (
      <div>
        {!hideHeader && (
          <div className="page-hdr">
            <h1 className="page-title">Langganan Saya</h1>
            <div className="page-sub">Paket, masa berlaku, dan kuota outlet</div>
          </div>
        )}
        <div className="card" style={{ padding:28, textAlign:'center', color:'var(--text-300)', fontSize:12.5 }}>
          Tenant <b>{tenantName || '—'}</b> belum terdaftar di Company Master. Hubungi Estrada untuk pendaftaran.
        </div>
      </div>
    )
  }

  const pkg    = companySub(company)
  const st     = licenseState(company)
  const meta   = LIC_STATE[st]
  const d      = daysToExpiry(company)
  const lic    = licenseOf(company)
  const quota  = outletQuota(company)
  const used   = outletUsed()
  const pct    = quota.total ? Math.min(100, Math.round(used / quota.total * 100)) : 0
  const menus  = new Set(pkg?.menus || [])
  const addons = loadAddons(company.id)
  const tag    = pkg ? (PRODUCT_TAGS[pkg.product || productOfMenus(pkg.menus)] || PRODUCT_TAGS.platform) : null
  // Kotak unggah hanya relevan bila memang ada yang perlu diaktifkan: belum ada
  // lisensi, sedang grace/locked, atau file perpanjangan sudah bisa datang
  // (H-30). Saat lisensi berlaku dan masih lama, ia hanya jadi tombol yang
  // membingungkan — disembunyikan, tapi tetap bisa dibuka dari panel kanan.
  const perluAktivasi = isOnPrem() && (!lic || st !== 'active' || d <= 30)
  const tampilUnggah  = isOnPrem() && (perluAktivasi || bukaUnggah)
  // Pengajuan berbentuk email; draftnya disusun di lib supaya kalimat yang sama
  // dipakai layar ESOPT dan ESTHINK.
  const ctx = { company, pkg, lic, quota, used, sisaHari: d }
  const ajukan = (jenis) => { setCopied(false); setDraft(buildDraft(jenis, ctx)) }
  const mailto = () => { window.location.href = mailtoUrl(draft) }
  const salin = async () => {
    try { await navigator.clipboard.writeText(draftAsText(draft)); setCopied(true) } catch { setCopied(false) }
  }

  return (
    <div>
      {!hideHeader && (
        <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', gap:16, flexWrap:'wrap' }}>
          <div>
            <h1 className="page-title">Langganan Saya</h1>
            <div className="page-sub">{company.name}</div>
          </div>
          <div style={{ textAlign:'right' }}>
            <div style={{ fontSize:10.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.07em' }}>Nomor Lisensi</div>
            <div style={{ fontFamily:'var(--font-mono)', fontSize:14, color:'var(--text-100)' }}>{lic?.licenseNo || '—'}</div>
          </div>
        </div>
      )}

      <div style={{ display:'grid', gridTemplateColumns:'minmax(0,1fr) 260px', gap:16, alignItems:'start' }}>
        {/* ── Kiri: isi langganan & masa berlaku ─────────────────────────── */}
        <div style={{ display:'grid', gap:14, minWidth:0 }}>

          <div className="card p-0" style={{ overflow:'hidden' }}>
            <div style={{ padding:'10px 14px', borderBottom:'1px solid var(--border-dim)', fontSize:12, fontWeight:700, color:'var(--text-100)' }}>
              Detail Langganan
            </div>
            <div className="table-container">
            <table className="table" style={{ width:'100%', borderCollapse:'collapse' }}>
              <tbody>
                <Row label="Paket">
                  {pkg ? <>
                    {pkg.name}
                    {tag && <span className="tag" style={{ fontSize:9, marginLeft:7, borderColor:tag.color, color:tag.color }}>{tag.label}</span>}
                  </> : <span style={{ color:'var(--down)' }}>Belum ada paket</span>}
                </Row>
                <Row label="Modul">
                  {domainsIn([...menus]).map(m => m.label.replace('ESTHINK — ', 'ESTHINK ')).join(' · ') || '—'}
                </Row>
                {quota.licensed && (
                  <Row label="Kuota outlet">
                    <span style={{ fontFamily:'var(--font-mono)', color: pct >= 100 ? 'var(--down)' : '#8B5CF6', fontWeight:600 }}>
                      {used} / {quota.total}
                    </span>
                    <span style={{ color:'var(--text-300)' }}> outlet aktif</span>
                    <div style={{ height:5, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden', margin:'5px 0 3px', maxWidth:220 }}>
                      <div style={{ width:`${pct}%`, height:'100%', background: pct >= 100 ? 'var(--down)' : '#8B5CF6' }}/>
                    </div>
                    <span style={{ fontSize:10.5, color:'var(--text-300)' }}>
                      {quota.free} bawaan Module License + {quota.addon} Outlet Add-on{addons.length ? ` (${addons.map(a => a.id).join(' · ')})` : ''}
                    </span>
                  </Row>
                )}
                <Row label="Isi paket">
                  <button onClick={() => setOpenIsi(v => !v)}
                    style={{ display:'inline-flex', alignItems:'center', gap:5, background:'none', border:'none', padding:0,
                      cursor:'pointer', color:'var(--text-100)', fontSize:12.5, fontFamily:'inherit' }}>
                    {menus.size} menu {openIsi ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}
                  </button>
                  {openIsi && (
                    <div style={{ display:'grid', gap:8, marginTop:8 }}>
                      {MENU_CATALOG.map(g => {
                        const own = g.items.filter(([id]) => menus.has(id))
                        if (!own.length) return null
                        return (
                          <div key={g.group}>
                            <div style={{ fontSize:10, textTransform:'uppercase', letterSpacing:'.06em', color:'var(--text-300)', marginBottom:4 }}>{g.group}</div>
                            <div style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
                              {own.map(([id]) => {
                                const luar = product === 'esthink' && menuScope(id) === 'esopt'
                                return (
                                  <span key={id} className="tag" style={{ fontSize:9, opacity: luar ? .5 : 1 }}
                                    title={luar ? 'Hanya tampil di ESOPT' : undefined}>{MENU_LABEL[id]}</span>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </Row>
              </tbody>
            </table>
            </div>
          </div>

          <div className="card p-0" style={{ overflow:'hidden' }}>
            <div style={{ padding:'10px 14px', borderBottom:'1px solid var(--border-dim)', fontSize:12, fontWeight:700, color:'var(--text-100)' }}>
              Masa Berlaku
            </div>
            <div className="table-container">
            <table className="table" style={{ width:'100%', borderCollapse:'collapse' }}>
              <tbody>
                <Row label="Status"><span className={`badge ${meta.badge}`}>{meta.label}</span></Row>
                <Row label="Periode">
                  <span style={{ fontFamily:'var(--font-mono)' }}>{lic ? `${lic.start} → ${lic.expiry}` : '—'}</span>
                  {lic && <span style={{ color: d <= 30 ? 'var(--warn)' : 'var(--text-300)', marginLeft:8, fontSize:11.5 }}>
                    {d >= 0 ? `${d} hari lagi` : `lewat ${-d} hari`}
                  </span>}
                </Row>
                <Row label="Grace period">{lic?.graceDays ?? 14} hari setelah jatuh tempo</Row>
                <Row label="Deployment">{lic ? deploymentLabel(lic.deployment) : '—'}</Row>
              </tbody>
            </table>
            </div>
          </div>

          {/* Peringatan — satu baris, hanya saat relevan */}
          {st !== 'active' && (
            <div className="card" style={{ padding:'10px 14px', display:'flex', gap:9, alignItems:'flex-start',
              borderLeft:`3px solid ${st === 'grace' ? 'var(--warn)' : 'var(--down)'}` }}>
              <Lock size={14} style={{ color: st === 'grace' ? 'var(--warn)' : 'var(--down)', flexShrink:0, marginTop:1 }}/>
              <span style={{ fontSize:12, color:'var(--text-100)', lineHeight:1.6 }}>
                {st === 'grace'
                  ? <>Masa tenggang berjalan — menu masih terbuka sampai {lic?.graceDays ?? 14} hari sejak {lic?.expiry}, setelah itu dikunci.</>
                  : <>Langganan terkunci. Data Anda tidak dihapus dan pulih otomatis begitu diperpanjang.</>}
              </span>
            </div>
          )}
          {st === 'active' && d <= 30 && (
            <div className="card" style={{ padding:'10px 14px', display:'flex', gap:9, alignItems:'flex-start', borderLeft:'3px solid var(--warn)' }}>
              <AlertTriangle size={14} style={{ color:'var(--warn)', flexShrink:0, marginTop:1 }}/>
              <span style={{ fontSize:12, color:'var(--text-100)', lineHeight:1.6 }}>
                Jatuh tempo dalam <b>{d} hari</b> ({lic?.expiry}). Ajukan perpanjangan sebelum masa tenggang berjalan.
              </span>
            </div>
          )}
          {quota.licensed && pct >= 100 && (
            <div className="card" style={{ padding:'10px 14px', display:'flex', gap:9, alignItems:'flex-start', borderLeft:'3px solid var(--down)' }}>
              <AlertTriangle size={14} style={{ color:'var(--down)', flexShrink:0, marginTop:1 }}/>
              <span style={{ fontSize:12, color:'var(--text-100)', lineHeight:1.6 }}>
                Kuota outlet penuh ({used}/{quota.total}). Outlet baru tidak dapat dibuat sampai Outlet Add-on ditambahkan.
              </span>
            </div>
          )}

          {/* Aktivasi hanya untuk instalasi on-premise, dan hanya saat diperlukan */}
          {tampilUnggah && (
            <div className="card" style={{ padding:'12px 14px' }}>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                <Upload size={14} style={{ color:'var(--cyan)' }}/>
                <span style={{ fontSize:12, fontWeight:700, color:'var(--text-100)' }}>Aktivasi Lisensi</span>
                <span className="tag" style={{ fontSize:9 }}>On-Premise</span>
                {st !== 'active' && <span className="badge badge-warn">perlu tindakan</span>}
                {!perluAktivasi && (
                  <button onClick={() => setBukaUnggah(false)}
                    style={{ marginLeft:'auto', background:'none', border:'none', cursor:'pointer', fontSize:11, color:'var(--text-300)' }}>
                    Tutup
                  </button>
                )}
              </div>
              <LicenseUpload tenantName={tenantName} compact />
            </div>
          )}
        </div>

        {/* ── Kanan: pengajuan ───────────────────────────────────────────── */}
        <div className="card p-0" style={{ overflow:'hidden' }}>
          <div style={{ padding:'10px 13px', borderBottom:'1px solid var(--border-dim)', fontSize:12, fontWeight:700, color:'var(--text-100)' }}>
            Kelola Langganan
          </div>
          {quota.licensed && (
            <Action icon={Mail} label="Ajukan Tambah Outlet"
              sub={`Outlet Add-on, perpetual · kuota kini ${quota.total}`}
              onClick={() => ajukan('outlet')} />
          )}
          <Action icon={RefreshCw} label="Ajukan Perpanjangan"
            sub={lic ? `Berakhir ${lic.expiry}` : 'Belum ada lisensi aktif'}
            onClick={() => ajukan('perpanjangan')} />
          <Action icon={Mail} label="Ubah Paket"
            sub="Tambah atau kurangi modul"
            onClick={() => ajukan('paket')} />
          {isOnPrem() && !perluAktivasi && !bukaUnggah && (
            <Action icon={Upload} label="Unggah File Lisensi"
              sub="Bila Estrada mengirim file pengganti"
              onClick={() => setBukaUnggah(true)} />
          )}

          {draft && (
            <div style={{ padding:'11px 13px', borderBottom:'1px solid var(--border-dim)' }}>
              <div style={{ display:'flex', alignItems:'center', gap:7, marginBottom:7 }}>
                <span style={{ fontSize:11, fontWeight:700, color:'var(--text-100)' }}>Draft {draft.jenis}</span>
                <button onClick={() => setDraft(null)} aria-label="Tutup draft"
                  style={{ marginLeft:'auto', background:'none', border:'none', cursor:'pointer', color:'var(--text-300)', display:'flex' }}>
                  <X size={13}/>
                </button>
              </div>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:6, lineHeight:1.6 }}>
                Kepada <b style={{ color:'var(--text-100)' }}>{SALES_EMAIL}</b><br/>{draft.subject}
              </div>
              <textarea className="textarea" value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} rows={7}
                style={{ width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:6,
                  padding:'8px 9px', fontSize:11, fontFamily:'var(--font-mono)', color:'var(--text-100)', lineHeight:1.6,
                  resize:'vertical', boxSizing:'border-box' }}/>
              <div style={{ display:'flex', gap:6, marginTop:7 }}>
                <button className="btn-sm" style={{ flex:1, justifyContent:'center' }} onClick={mailto}>
                  <Mail size={12}/> Buka Email
                </button>
                <button className="btn-sm-outline" onClick={salin} title="Salin isi email">
                  <Copy size={12}/>
                </button>
              </div>
              {copied && (
                <div style={{ display:'flex', gap:6, alignItems:'center', fontSize:10.5, color:'var(--up)', marginTop:6 }}>
                  <CheckCircle2 size={11}/> Disalin — tinggal tempel di email Anda.
                </div>
              )}
            </div>
          )}

          <div style={{ padding:'11px 13px', fontSize:10.5, color:'var(--text-300)', lineHeight:1.65, background:'var(--bg-overlay)' }}>
            Pengajuan dikirim sebagai <b>email ke Internal Sales</b> — belum ada alur tiket di dalam sistem.
            Perubahannya dikerjakan Estrada setelah kontrak disepakati, dan <b>tagihan berjalan di luar sistem</b>,
            jadi halaman ini tidak memuat nominal maupun metode pembayaran.
          </div>
        </div>
      </div>
    </div>
  )
}
