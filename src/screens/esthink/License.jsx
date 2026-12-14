import { useState, useMemo } from 'react'
import { Package, Building2, RefreshCw, CreditCard, CheckCircle2, Lock, Upload, Mail, Copy, X } from 'lucide-react'
import { EsthinkPage, SectionCard, InlineNotice, StatCell, Modal } from './_shared'
import { DOMAIN_PACK } from '../../lib/esthinkData'
import { companyByName, LIC_STATE, licenseState, daysToExpiry, outletUsed, outletQuota, licenseOf } from '../../lib/licenseMaster'
import { companySub } from '../../lib/licensing'
import { loadAddons, FREE_OUTLETS, deploymentLabel, isOnPrem } from '../../lib/licenses'
import { buildDraft, mailtoUrl, draftAsText, SALES_EMAIL } from '../../lib/subscriptionRequests'
import LicenseUpload from '../../components/LicenseUpload'

// ESTHINK ▸ Data & Administration ▸ Lisensi & Kuota.
//
// Bentuknya tetap seperti semula — Module License · Kuota Outlet · daftar
// Outlet Add-on — tetapi seluruh angkanya kini datang dari lisensi tenant yang
// sungguhan, bukan data contoh.
//
// Yang dibuang: kartu "Simulasi Siklus Module License" dan toggle auto-renew.
// Keduanya kontrol palsu — siklus Active → Grace → Locked (FR-A09/A12) sekarang
// dihitung dari tanggal lisensi, jadi menekannya tidak mengubah apa pun.
// Untuk memperagakan transisinya, ubah jatuh tempo di Admin ▸ Lisensi & Aktivasi;
// seluruh aplikasi ikut berubah, bukan cuma satu kartu.
export default function License({ tenantName, role }) {
  const [draft, setDraft] = useState(null)
  const [copied, setCopied] = useState(false)

  const co     = useMemo(() => companyByName(tenantName), [tenantName])
  const lic    = useMemo(() => licenseOf(co), [co])
  const pkg    = useMemo(() => companySub(co), [co])
  const quota  = useMemo(() => outletQuota(co), [co])
  const addons = useMemo(() => (co ? loadAddons(co.id) : []), [co])
  const st     = licenseState(co)
  const meta   = LIC_STATE[st]
  const d      = daysToExpiry(co)
  const used   = outletUsed()
  const pct    = quota.total ? Math.min(100, Math.round(used / quota.total * 100)) : 0
  const penuh  = quota.licensed && used >= quota.total
  const isAdmin = role === 'super_admin'

  const ajukan = (jenis) => { setCopied(false); setDraft(buildDraft(jenis, { company: co, pkg, lic, quota, used, sisaHari: d })) }
  const salin  = async () => { try { await navigator.clipboard.writeText(draftAsText(draft)); setCopied(true) } catch { setCopied(false) } }

  // Unggah file .lic hanya untuk instalasi on-premise, dan hanya saat memang ada
  // yang perlu diaktifkan (belum ada lisensi / grace / locked / H-30).
  const perluAktivasi = isOnPrem() && (!lic || st !== 'active' || d <= 30)

  return (
    <EsthinkPage title="Lisensi & Kuota Outlet"
      subtitle="Module License (yearly) + Outlet Add-on License (perpetual) — status, kuota, dan pengajuan">

      {!isAdmin && (
        <div style={{ marginBottom:14 }}>
          <InlineNotice tone="info">
            Anda dapat <b>melihat</b> status lisensi &amp; kuota. Penerbitan dan perpanjangan dikerjakan Estrada;
            dari sini Anda mengajukan permintaannya.
          </InlineNotice>
        </div>
      )}

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
        {/* ── Module License ─────────────────────────────────────────────── */}
        <SectionCard title="Module License" actions={<Package size={15} style={{ color:'#5821B6' }}/>}>
          <div style={{ display:'flex', alignItems:'baseline', gap:8, marginBottom:12 }}>
            <span style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{DOMAIN_PACK.name}</span>
            <span className={`badge ${meta.badge}`}>{meta.label}</span>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:14 }}>
            <StatCell label="Model" value="Yearly Subscription" mono={false}/>
            <StatCell label="Nomor lisensi" value={lic?.licenseNo ?? '—'}/>
            <StatCell label="Deployment" value={lic ? deploymentLabel(lic.deployment) : '—'} mono={false}/>
            <StatCell label="Grace period" value={`${lic?.graceDays ?? 14} hari`}/>
            <StatCell label="Mulai" value={lic?.start ?? '—'}/>
            <StatCell label="Jatuh tempo" value={lic?.expiry ?? '—'} color={st !== 'active' ? 'var(--down)' : (d <= 30 ? 'var(--warn)' : undefined)}/>
          </div>

          {st === 'active' && d <= 30 && (
            <InlineNotice tone="warn">
              Jatuh tempo dalam <b>{d} hari</b> ({lic.expiry}). Ajukan perpanjangan sebelum masa tenggang berjalan.
            </InlineNotice>
          )}
          {st === 'grace' && (
            <InlineNotice tone="warn">
              <b>Masa tenggang berjalan.</b> Outlet masih dapat diakses selama {lic?.graceDays ?? 14} hari sejak {lic?.expiry},
              setelah itu seluruh outlet dikunci.
            </InlineNotice>
          )}
          {st === 'locked' && (
            <InlineNotice tone="down">
              <b>Seluruh outlet terkunci.</b> User tidak dapat melihat maupun mengedit data. Data tidak dihapus dan
              pulih otomatis saat lisensi diperpanjang.
            </InlineNotice>
          )}

          <div style={{ display:'flex', justifyContent:'flex-end', marginTop:14 }}>
            <button className="btn-sm" onClick={() => ajukan('perpanjangan')}>
              <RefreshCw size={13}/> Ajukan Perpanjangan
            </button>
          </div>
        </SectionCard>

        {/* ── Kuota outlet ───────────────────────────────────────────────── */}
        <SectionCard title="Kuota Outlet" actions={<Building2 size={15} style={{ color:'#5821B6' }}/>}>
          {!quota.licensed && (
            <div style={{ fontSize:12.5, color:'var(--text-300)' }}>
              Perusahaan Anda belum memiliki Module License Retail &amp; F&amp;B yang aktif.
            </div>
          )}
          {quota.licensed && <>
            <div style={{ display:'flex', alignItems:'baseline', gap:6, marginBottom:6 }}>
              <span style={{ fontSize:28, fontFamily:'var(--font-display)', fontWeight:700, color: penuh ? 'var(--down)' : 'var(--cyan)' }}>{used}</span>
              <span style={{ fontSize:14, color:'var(--text-300)' }}>/ {quota.total} outlet aktif</span>
            </div>
            <div style={{ height:10, background:'var(--bg-overlay)', borderRadius:5, overflow:'hidden', marginBottom:6 }}>
              <div style={{ width:`${pct}%`, height:'100%', background: penuh ? 'var(--down)' : 'var(--cyan)', borderRadius:5 }}/>
            </div>
            <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, color:'var(--text-300)', marginBottom:12 }}>
              <span>{quota.free} gratis Module License</span><span>{quota.addon} Outlet Add-on</span>
            </div>
            <div style={{ fontSize:11.5, color:'var(--text-200)', lineHeight:1.65, marginBottom:12 }}>
              {FREE_OUTLETS} outlet gratis dari Module License + {quota.addon} Outlet Add-on.
              <div style={{ fontSize:10.5, color:'var(--text-300)' }}>
                Outlet ke-{FREE_OUTLETS + 1} dan seterusnya memerlukan Outlet Add-on License (perpetual, satu per outlet).
              </div>
            </div>
            {penuh && (
              <InlineNotice tone="down">
                Kuota penuh. Outlet baru tidak dapat dibuat tanpa <b>Outlet Add-on License</b> valid.
              </InlineNotice>
            )}
            <button className="btn-sm-outline" style={{ marginTop:12 }} onClick={() => ajukan('outlet')}>
              <CreditCard size={13}/> Ajukan Outlet Add-on License
            </button>
            <div style={{ marginTop:10, fontSize:10.5, color:'var(--text-300)', lineHeight:1.6 }}>
              Sumber kuota: Module License + Outlet Add-on di <b>Lisensi &amp; Aktivasi</b> (Estrada).
              Terpakai dihitung dari outlet aktif, bukan counter tersimpan.
            </div>
          </>}
        </SectionCard>
      </div>

      {/* ── Daftar Outlet Add-on ─────────────────────────────────────────── */}
      <SectionCard title="Outlet Add-on License"
        sub="Perpetual · tetap milik organization · dapat dipakai ulang saat outlet dinonaktifkan" pad={false}>
        <table className="table dtable">
          <thead><tr><th>ID</th><th>Outlet</th><th>Tipe</th><th>Model</th><th>Dibeli</th><th>Status</th></tr></thead>
          <tbody>
            {addons.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>
                Belum ada add-on — perusahaan Anda memakai {FREE_OUTLETS} outlet gratis dari Module License.
              </td></tr>
            )}
            {addons.map(a => (
              <tr key={a.id}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{a.id}</td>
                <td style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>{a.note || '—'}</td>
                <td style={{ fontSize:12 }}>Outlet Add-on</td>
                <td style={{ fontSize:12, color:'var(--text-300)' }}>{a.model || 'Perpetual'}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11 }}>{a.purchased}</td>
                <td>{st === 'locked'
                  ? <span className="badge badge-warn"><Lock size={10}/> Locked</span>
                  : <span className="badge badge-up"><CheckCircle2 size={10}/> Active</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ padding:'12px 16px' }}>
          <InlineNotice tone="info">
            Saat Module License nonaktif, Outlet Add-on License menjadi <b>locked</b> namun tidak hangus. Saat reaktivasi,
            seluruh add-on otomatis berlaku kembali tanpa pembelian ulang (ADR-17).
          </InlineNotice>
        </div>
      </SectionCard>

      {/* ── Aktivasi file lisensi (on-premise, saat diperlukan) ──────────── */}
      {perluAktivasi && (
        <div style={{ marginTop:16 }}>
          <SectionCard title="Aktivasi Lisensi" sub="On-Premise · file .lic dari Estrada, diverifikasi di instalasi ini"
            actions={<Upload size={15} style={{ color:'#5821B6' }}/>}>
            <LicenseUpload tenantName={tenantName} />
          </SectionCard>
        </div>
      )}

      {/* ── Draft pengajuan ──────────────────────────────────────────────── */}
      <Modal open={!!draft} onClose={() => setDraft(null)} width={560}
        title={`Draft ${draft?.jenis || ''}`}
        sub={`Kepada ${SALES_EMAIL}`}
        footer={<>
          <button className="btn-sm-outline" onClick={salin}><Copy size={12}/> Salin</button>
          <button className="btn-sm" onClick={() => { window.location.href = mailtoUrl(draft) }}>
            <Mail size={13}/> Buka Email
          </button>
        </>}>
        {draft && <>
          <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:8 }}>{draft.subject}</div>
          <textarea value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} rows={12}
            style={{ width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:6,
              padding:'9px 10px', fontSize:11.5, fontFamily:'var(--font-mono)', color:'var(--text-100)',
              lineHeight:1.6, resize:'vertical', boxSizing:'border-box' }} className="textarea" />
          <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:8, lineHeight:1.6 }}>
            Permintaan dikirim sebagai <b>email ke Internal Sales</b> — belum ada alur tiket di dalam sistem.
            Tagihan dan pembayaran berjalan di luar aplikasi.
          </div>
          {copied && (
            <div style={{ display:'flex', gap:6, alignItems:'center', fontSize:11, color:'var(--up)', marginTop:8 }}>
              <CheckCircle2 size={12}/> Disalin — tinggal tempel di email Anda.
            </div>
          )}
        </>}
      </Modal>
    </EsthinkPage>
  )
}
