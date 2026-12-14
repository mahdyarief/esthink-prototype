// ============================================================================
// Ringkasan Platform — layar pembuka Admin Console.
// Isinya HANYA angka lintas pelanggan: berapa company, lisensi mana yang
// mendekati jatuh tempo, kuota mana yang hampir penuh, sesi dukungan yang
// sedang berjalan. Tidak ada satu pun data operasional tenant di sini.
// ============================================================================
import { useEffect, useMemo, useState } from 'react'
import { Building2, Lock, AlertTriangle, KeyRound, ExternalLink, Activity } from 'lucide-react'
import { loadCompanies, companySub, companyMenus, domainsIn } from '../../lib/licensing'
import { licenseState, LIC_STATE, daysToExpiry, outletUsed, outletQuota, licenseOf } from '../../lib/licenseMaster'
import { getSupportSession, startedAtLabel, elapsedLabel, MODE_LABEL, PRODUCTS } from '../../lib/shell'
import OpenTenantDialog from './OpenTenantDialog'

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0)

export default function PlatformOverview({ tenants = [], onNavigate }) {
  const [open, setOpen] = useState(null)     // tenant yang akan dibuka sesinya
  const companies = loadCompanies()
  const session   = getSupportSession()

  // Sesi tidak berakhir sendiri — penghitung dibuat hidup supaya lamanya terlihat.
  const [, tick] = useState(0)
  useEffect(() => {
    if (!session) return
    const t = setInterval(() => tick(n => n + 1), 1000)
    return () => clearInterval(t)
  }, [session?.id])

  // Satu siklus lisensi per tenant, dan satu-satunya kuota di platform ini
  // adalah kuota outlet ESTHINK — keduanya dihitung per company.
  const stats = useMemo(() => {
    const expiring = companies
      .map(c => ({ c, d: daysToExpiry(c), st: licenseState(c) }))
      .filter(x => x.st !== 'locked' && x.d <= 30)
      .sort((a, b) => a.d - b.d)
    const locked = companies.filter(c => licenseState(c) === 'locked')
    const nearQuota = companies
      .filter(c => outletQuota(c).licensed)
      .map(c => ({ c, used: outletUsed(), total: outletQuota(c).total }))
      .filter(x => x.total > 0 && pct(x.used, x.total) >= 80)
      .sort((a, b) => pct(b.used, b.total) - pct(a.used, a.total))
    return { expiring, locked, nearQuota }
  }, [companies])

  const KPI = ({ icon: Icon, label, value, sub, tone }) => (
    <div className="card" style={{ padding: '15px 17px', display: 'grid', gap: 7 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-300)' }}>
        <Icon size={14} aria-hidden="true" />
        <span style={{ fontSize: 11, letterSpacing: '.06em', textTransform: 'uppercase' }}>{label}</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 700, fontFamily: 'var(--font-mono)', color: tone || 'var(--text-100)', lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 11.5, color: 'var(--text-300)' }}>{sub}</div>
    </div>
  )

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 14 }}>
        <KPI icon={Building2} label="Company aktif" value={companies.length} sub="terdaftar di platform" />
        <KPI icon={AlertTriangle} label="Langganan ≤ 30 hari" value={stats.expiring.length}
          sub="perlu perpanjangan" tone={stats.expiring.length ? 'var(--warn)' : undefined} />
        <KPI icon={Lock} label="Tenant terkunci" value={stats.locked.length}
          sub="kehilangan akses" tone={stats.locked.length ? 'var(--down)' : undefined} />
        <KPI icon={Activity} label="Kuota outlet ≥ 80%" value={stats.nearQuota.length}
          sub="kandidat Outlet Add-on" tone={stats.nearQuota.length ? 'var(--warn)' : undefined} />
      </div>

      {/* Sesi dukungan yang sedang berjalan */}
      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '13px 17px', borderBottom: '1px solid var(--border-dim)', display: 'flex', alignItems: 'center', gap: 9 }}>
          <KeyRound size={14} style={{ color: 'var(--text-300)' }} aria-hidden="true" />
          <span className="sect-lbl">Sesi Dukungan</span>
          <button className="btn-sm-ghost" style={{ marginLeft: 'auto' }}
            onClick={() => onNavigate?.('support-sessions')}>Riwayat lengkap</button>
        </div>
        {session ? (
          <div style={{ padding: '14px 17px', display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="badge badge-warn">berjalan</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-100)' }}>
                {session.tenantName} · {PRODUCTS[session.product]?.label}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-300)', marginTop: 2 }}>
                {MODE_LABEL[session.mode]} · alasan: {session.reason} · mulai {startedAtLabel(session)} · berjalan {elapsedLabel(session)}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ padding: '18px 17px', fontSize: 12.5, color: 'var(--text-300)' }}>
            Tidak ada sesi dukungan yang berjalan. Estrada tidak memiliki tenant — data pelanggan
            hanya bisa dibuka lewat sesi dukungan dari Company Master.
          </div>
        )}
      </div>

      {/* Company + pintu masuk sesi dukungan */}
      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '13px 17px', borderBottom: '1px solid var(--border-dim)' }}>
          <span className="sect-lbl">Company</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <div className="table-container">
          <table className="table dtable">
            <thead><tr><th>Company</th><th>Paket</th><th>Modul domain</th><th>Kuota outlet</th><th>Status</th><th style={{ textAlign: 'right' }}>Aksi</th></tr></thead>
            <tbody>
              {companies.map(c => {
                const st   = licenseState(c)
                const mods = domainsIn([...companyMenus(c)])
                const q    = outletQuota(c)
                const t = tenants.find(x => x.name === c.name) || { id: null, name: c.name }
                return (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600, color: 'var(--text-100)' }}>{c.name}</td>
                    <td style={{ fontSize: 12 }}>{companySub(c)?.name ?? '—'}</td>
                    <td style={{ fontSize: 12 }}>
                      {mods.length ? mods.map(m => m.label.replace('ESTHINK — ', '')).join(' · ') : '—'}
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {q.licensed ? `${outletUsed()}/${q.total}` : <span style={{ color: 'var(--text-300)' }}>—</span>}
                    </td>
                    <td><span className={`badge ${LIC_STATE[st].badge}`}>{LIC_STATE[st].label}</span></td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn-sm-ghost" style={{ gap: 5 }} onClick={() => setOpen(t)}>
                        <ExternalLink size={12} aria-hidden="true" /> Buka data tenant
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      {/* Yang perlu ditindaklanjuti */}
      {(stats.expiring.length > 0 || stats.nearQuota.length > 0) && (
        <div className="card p-0" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '13px 17px', borderBottom: '1px solid var(--border-dim)' }}>
            <span className="sect-lbl">Perlu ditindaklanjuti</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <div className="table-container">
            <table className="table dtable">
              <thead><tr><th>Company</th><th>Hal</th><th>Temuan</th><th>Angka</th></tr></thead>
              <tbody>
                {stats.expiring.map(({ c, d }) => (
                  <tr key={`e-${c.id}`}>
                    <td>{c.name}</td>
                    <td style={{ fontSize: 12 }}>Masa berlaku langganan</td>
                    <td><span className="badge badge-warn">jatuh tempo</span></td>
                    <td className="mono" style={{ fontSize: 12 }}>{d < 0 ? `lewat ${-d} hari` : `${d} hari lagi`}</td>
                  </tr>
                ))}
                {stats.nearQuota.map(({ c, used, total }) => (
                  <tr key={`q-${c.id}`}>
                    <td>{c.name}</td>
                    <td style={{ fontSize: 12 }}>Kuota outlet ESTHINK</td>
                    <td><span className="badge badge-warn">hampir penuh</span></td>
                    <td className="mono" style={{ fontSize: 12 }}>{used}/{total} · {pct(used, total)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {open && <OpenTenantDialog tenant={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
