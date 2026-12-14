// ============================================================================
// Panel Admin Console lainnya:
//   • SupportSessions — sesi berjalan + riwayat (jejak akses Estrada ke data pelanggan)
//   • TenantHealth    — kesehatan connector per company: JUMLAH & STATUS, bukan isi data
//   • PlatformAudit   — jejak tindakan Estrada TERHADAP company (bukan audit di
//                       dalam data satu tenant — itu tetap milik aplikasi produk)
// (Pengguna Estrada pindah ke file sendiri karena sudah CRUD penuh.)
// ============================================================================
import { useEffect, useState } from 'react'
import { KeyRound, Radio, Archive } from 'lucide-react'
import { supportLog, getSupportSession, endSupportSession, elapsedLabel, startedAtLabel, durationLabel, MODE_LABEL, PRODUCTS } from '../../lib/shell'
import { loadCompanies, companyMenus, domainsIn } from '../../lib/licensing'
import { adminAuditLog } from '../../lib/adminAudit'

const dt = ts => (ts ? new Date(ts).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')

const EVENT = {
  started: { label: 'dibuka', cls: 'badge-warn' },
  ended:   { label: 'ditutup manual', cls: 'badge-up' },
  logout:  { label: 'ditutup saat logout', cls: 'badge-up' },
}

// ── Sesi Dukungan ───────────────────────────────────────────────────────────
export function SupportSessions() {
  const [, setN] = useState(0)
  const active = getSupportSession()
  const log = supportLog()

  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setN(n => n + 1), 1000)
    return () => clearInterval(t)
  }, [active?.id])

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="card" style={{ padding: '15px 17px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
          <KeyRound size={14} style={{ color: 'var(--text-300)' }} aria-hidden="true" />
          <span className="sect-lbl">Sesi berjalan</span>
        </div>
        {active ? (
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="badge badge-warn">berjalan</span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-100)' }}>
                {active.tenantName} · {PRODUCTS[active.product]?.label}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-300)', marginTop: 2 }}>
                {active.actor} · {MODE_LABEL[active.mode]} · alasan: {active.reason} · mulai {startedAtLabel(active)} · berjalan {elapsedLabel(active)}
              </div>
            </div>
            <button className="btn-sm-ghost" style={{ marginLeft: 'auto' }}
              onClick={() => { endSupportSession('ended'); setN(n => n + 1) }}>
              Hentikan paksa
            </button>
          </div>
        ) : (
          <div style={{ fontSize: 12.5, color: 'var(--text-300)' }}>
            Tidak ada sesi yang berjalan.
          </div>
        )}
      </div>

      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '13px 17px', borderBottom: '1px solid var(--border-dim)' }}>
          <span className="sect-lbl">Riwayat akses</span>
          <div style={{ fontSize: 11.5, color: 'var(--text-300)', marginTop: 4 }}>
            Sesi tidak berakhir sendiri — setiap pembukaan dan penutupan tercatat beserta lamanya. Inilah jejak yang ditanyakan pada review keamanan.
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <div className="table-container">
          <table className="table dtable">
            <thead><tr><th>Waktu</th><th>Aktor</th><th>Tenant</th><th>Produk</th><th>Mode</th><th>Alasan</th><th>Lama</th><th>Peristiwa</th></tr></thead>
            <tbody>
              {log.length === 0 && (
                <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-300)', padding: 22 }}>
                  Belum ada sesi dukungan yang pernah dibuka.
                </td></tr>
              )}
              {log.map((s, i) => (
                <tr key={`${s.id}-${i}`}>
                  <td className="mono" style={{ fontSize: 11.5 }}>{dt(s.endedAt || s.startedAt)}</td>
                  <td style={{ fontSize: 12 }}>{s.actor}</td>
                  <td style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-100)' }}>{s.tenantName}</td>
                  <td style={{ fontSize: 12 }}>{PRODUCTS[s.product]?.label ?? s.product}</td>
                  <td style={{ fontSize: 12 }}>{MODE_LABEL[s.mode] ?? s.mode}</td>
                  <td style={{ fontSize: 12, color: 'var(--text-200)' }}>{s.reason || '—'}</td>
                  <td className="mono" style={{ fontSize: 11.5 }}>{s.endedAt ? durationLabel(s) : '—'}</td>
                  <td><span className={`badge ${EVENT[s.event]?.cls || 'badge-up'}`}>{EVENT[s.event]?.label || s.event}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Kesehatan Tenant ────────────────────────────────────────────────────────
// Sengaja hanya menampilkan JUMLAH dan STATUS. Isi datanya milik tenant, dan
// hanya bisa dilihat lewat sesi dukungan.
const HEALTH = {
  'PT Lintas Tol Tbk':      [{ k: 'SNMP Poller', ok: 142, bad: 3 }, { k: 'GPS / Telematics', ok: 48, bad: 2 }, { k: 'VMS (HikCentral)', ok: 11, bad: 1 }],
  'PT Andalan Solusi':    [{ k: 'SNMP Poller', ok: 86, bad: 0 }, { k: 'GPS / Telematics', ok: 31, bad: 0 }],
  'PJR Polda Metro Jaya':   [{ k: 'SNMP Poller', ok: 54, bad: 5 }],
  'Mandiri Taspen Finance': [{ k: 'SNMP Poller', ok: 72, bad: 1 }],
}

export function TenantHealth() {
  const companies = loadCompanies()
  return (
    <div className="card p-0" style={{ overflow: 'hidden' }}>
      <div style={{ padding: '13px 17px', borderBottom: '1px solid var(--border-dim)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <Radio size={14} style={{ color: 'var(--text-300)' }} aria-hidden="true" />
          <span className="sect-lbl">Kesehatan Tenant</span>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-300)', marginTop: 5, lineHeight: 1.5 }}>
          Yang ditampilkan hanya jumlah dan status connector. Isi datanya milik tenant dan
          hanya terlihat lewat sesi dukungan.
        </div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <div className="table-container">
        <table className="table dtable">
          <thead><tr><th>Company</th><th>Modul domain</th><th>Connector</th><th>Sehat</th><th>Bermasalah</th></tr></thead>
          <tbody>
            {companies.map(c => {
              const rows = HEALTH[c.name] || [{ k: 'Belum ada connector', ok: 0, bad: 0 }]
              const mods = domainsIn([...companyMenus(c)]).length
              return rows.map((r, i) => (
                <tr key={`${c.id}-${i}`}>
                  {i === 0 && <td rowSpan={rows.length} style={{ fontWeight: 600, color: 'var(--text-100)', verticalAlign: 'top' }}>{c.name}</td>}
                  {i === 0 && <td rowSpan={rows.length} className="mono" style={{ fontSize: 12, verticalAlign: 'top' }}>{mods}</td>}
                  <td style={{ fontSize: 12 }}>{r.k}</td>
                  <td className="mono" style={{ fontSize: 12, color: 'var(--up)' }}>{r.ok}</td>
                  <td>{r.bad > 0
                    ? <span className="badge badge-critical">{r.bad}</span>
                    : <span style={{ fontSize: 12, color: 'var(--text-300)' }}>0</span>}</td>
                </tr>
              ))
            })}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  )
}

// ── Audit Platform ──────────────────────────────────────────────────────────
// Menggabungkan dua jejak yang sama-sama lintas company: tindakan Estrada
// terhadap company, dan setiap sesi dukungan yang pernah dibuka.
export function PlatformAudit() {
  const admin = adminAuditLog().map(r => ({
    at: r.at, actor: r.actor, company: r.company, action: r.action,
    target: r.target, detail: r.detail, kind: 'platform',
  }))
  const sessions = supportLog().map(s => ({
    at: s.endedAt || s.startedAt, actor: s.actor, company: s.tenantName,
    action: EVENT[s.event]?.label ? `Sesi dukungan ${EVENT[s.event].label}` : 'Sesi dukungan',
    target: PRODUCTS[s.product]?.label ?? s.product,
    detail: `${MODE_LABEL[s.mode] ?? s.mode}${s.reason ? ` · alasan: ${s.reason}` : ''}`,
    kind: 'session',
  }))
  const rows = [...admin, ...sessions].sort((a, b) => b.at - a.at)

  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Audit Platform</h1>
        <div className="page-sub">
          Apa yang Estrada lakukan <b>terhadap</b> company — lisensi, kuota, pengguna, dan sesi
          dukungan. Audit di dalam data satu tenant tetap berada di aplikasi produk.
        </div>
      </div>

      <div className="card p-0" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '13px 17px', borderBottom: '1px solid var(--border-dim)', display: 'flex', alignItems: 'center', gap: 9 }}>
          <Archive size={14} style={{ color: 'var(--text-300)' }} aria-hidden="true" />
          <span className="sect-lbl">Jejak lintas company</span>
          <span style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--text-300)' }}>{rows.length} peristiwa</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <div className="table-container">
          <table className="table dtable">
            <thead><tr><th>Waktu</th><th>Aktor</th><th>Company</th><th>Tindakan</th><th>Objek</th><th>Rincian</th></tr></thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-300)', padding: 24 }}>
                  Belum ada tindakan platform yang tercatat.
                </td></tr>
              )}
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="mono" style={{ fontSize: 11.5 }}>{dt(r.at)}</td>
                  <td style={{ fontSize: 12 }}>{r.actor}</td>
                  <td style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-100)' }}>{r.company || '—'}</td>
                  <td>
                    <span className={r.kind === 'session' ? 'badge badge-warn' : 'badge badge-up'}>{r.action}</span>
                  </td>
                  <td style={{ fontSize: 12 }}>{r.target || '—'}</td>
                  <td style={{ fontSize: 12, color: 'var(--text-200)' }}>{r.detail || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      </div>
    </div>
  )
}
