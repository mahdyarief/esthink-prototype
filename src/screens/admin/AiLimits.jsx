// ============================================================================
// Kuota & Pemakaian AI — Admin Console (PRD AI Chat v2.0, PRD A).
//
// Estrada menetapkan PLAFON BULANAN per company dalam dua satuan — pertanyaan
// dan dokumen yang di-generate — plus Mode AI dan perilaku saat kuota habis.
// Token hanya metrik internal, bukan batas.
//
// Default per user serta override grup/user BUKAN urusan layar ini: itu diatur
// Company Admin di ESOPT ▸ Settings ▸ Setting AI Limit.
// ============================================================================
import { useMemo, useState } from 'react'
import { Brain, AlertTriangle, Search, X, Info, Eye, Pencil } from 'lucide-react'
import { loadCompanies } from '../../lib/licensing'
import { loadTier, TIER_BY_KEY, TIER_OPTIONS } from '../../lib/aiPackages'
import { logAdmin } from '../../lib/adminAudit'
import {
  loadQuotaHistory, saveQuota, quotaFor, monthUsage, topUsage, quotaStatus, pct,
  ymOf, lastMonths, monthLabel, nextReset,
} from '../../lib/aiQuota'

const n = v => Number(v).toLocaleString('id-ID')
const tone = p => (p >= 100 ? 'var(--down)' : p >= 80 ? 'var(--warn)' : 'var(--up)')
const STATUS_BADGE = { 'Normal': 'badge-up', 'Mendekati batas': 'badge-warn', 'Habis': 'badge-down' }
const modeName = m => (m === 'static' ? 'Statis' : 'Cloud')
const resetLabel = () => `${nextReset().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} 00.00 (zona waktu tenant)`

const LBL = { display: 'block', fontSize: 11, color: 'var(--text-300)', marginBottom: 6, letterSpacing: '.02em' }
const NOTE = { display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 11.5, lineHeight: 1.5, borderRadius: 'var(--radius)', padding: '9px 11px' }

/** "terpakai / plafon" + progress + persen. */
function Usage({ used, cap, min = 170 }) {
  const p = pct(used, cap)
  return (
    <div style={{ minWidth: min }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12 }} className="mono">
        <span>{n(used)}<span style={{ color: 'var(--text-300)' }}> / {n(cap)}</span></span>
        <span style={{ color: tone(p) }}>{p}%</span>
      </div>
      <div style={{ height: 6, borderRadius: 4, background: 'var(--bg-overlay)', overflow: 'hidden', marginTop: 4 }}>
        <div style={{ width: `${Math.min(100, p)}%`, height: '100%', background: tone(p) }} />
      </div>
    </div>
  )
}

export default function AiLimits({ tenants = [] }) {
  const companies = loadCompanies()
  const [period, setPeriod] = useState(ymOf())
  const [f, setF] = useState({ q: '', status: '', mode: '', tier: '' })
  const [edit, setEdit] = useState(null)
  const [detail, setDetail] = useState(null)
  const [ver, setVer] = useState(0)          // naik setiap plafon disimpan
  const isCurrent = period === ymOf()

  // Kuota disimpan per tenant id; cocokkan company ke tenant by name.
  const tenantIdOf = c => tenants.find(t => t.name === c?.name)?.id ?? c?.id ?? null

  const rows = useMemo(() => companies.map(c => {
    const tid = tenantIdOf(c)
    const quota = quotaFor(tid, period)
    const usage = monthUsage(c.name, period)
    return { c, tid, quota, usage, tier: loadTier(tid), status: quotaStatus(usage, quota) }
  }), [companies, tenants, period, ver])

  // Ringkasan selalu seluruh company pada bulan terpilih (tidak ikut filter tabel).
  const sum = {
    q: rows.reduce((a, r) => a + r.usage.q, 0),
    d: rows.reduce((a, r) => a + r.usage.d, 0),
    tokens: rows.reduce((a, r) => a + r.usage.tokens, 0),
    active: rows.filter(r => r.usage.q + r.usage.d > 0).length,
    near: rows.filter(r => r.status === 'Mendekati batas').length,
    out: rows.filter(r => r.status === 'Habis').length,
  }

  const kw = f.q.trim().toLowerCase()
  const shown = rows.filter(r =>
    (!kw || r.c.name.toLowerCase().includes(kw) || String(r.c.id).toLowerCase().includes(kw)) &&
    (!f.status || r.status === f.status) && (!f.mode || r.quota.aiMode === f.mode) && (!f.tier || r.tier === f.tier))
  const live = id => rows.find(r => r.c.id === id)

  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Kuota &amp; Pemakaian AI</h1>
        <div className="page-sub">
          Plafon bulanan AI Chat per company — pertanyaan dan dokumen yang di-generate — plus pemakaian nyatanya.
          {isCurrent ? ` Reset berikutnya ${resetLabel()}.` : ` Menampilkan riwayat ${monthLabel(period)} (baca saja).`}
        </div>
      </div>

      {/* Ringkasan platform */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
        <Kpi cls="c-cyan" label="Pertanyaan terpakai" value={n(sum.q)} sub={`${sum.active} company aktif memakai AI`} />
        <Kpi cls="c-cyan" label="Dokumen generated" value={n(sum.d)} sub="seluruh company" />
        <Kpi cls="c-warn" label="Mendekati batas" value={sum.near} sub="≥ 80% salah satu satuan" />
        <Kpi cls="c-down" label="Kuota habis" value={sum.out} sub="100% salah satu satuan" />
        <Kpi cls="c-up" label="Estimasi token" value={n(sum.tokens)} sub="info biaya internal, bukan batas" />
      </div>

      {/* Filter */}
      <div className="fbar">
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-300)' }} aria-hidden="true" />
          <input className="input" aria-label="Cari company" placeholder="Cari nama / kode company" value={f.q}
            onChange={e => setF({ ...f, q: e.target.value })} style={{ width: '100%', paddingLeft: 30 }} />
        </div>
        <select className="select" aria-label="Periode" value={period} onChange={e => setPeriod(e.target.value)}>
          {lastMonths(6).map(ym => <option key={ym} value={ym}>{monthLabel(ym)}{ym === ymOf() ? ' (berjalan)' : ''}</option>)}
        </select>
        <select className="select" aria-label="Status kuota" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>
          <option value="">Semua status</option><option>Normal</option><option>Mendekati batas</option><option>Habis</option>
        </select>
        <select className="select" aria-label="Mode AI" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}>
          <option value="">Semua mode</option><option value="cloud">Cloud</option><option value="static">Statis</option>
        </select>
        <select className="select" aria-label="Paket AI" value={f.tier} onChange={e => setF({ ...f, tier: e.target.value })}>
          <option value="">Semua paket AI</option>
          {TIER_OPTIONS.map(t => <option key={t.key} value={t.key}>{t.name}</option>)}
        </select>
        <button className="btn-sm-outline" onClick={() => { setF({ q: '', status: '', mode: '', tier: '' }); setPeriod(ymOf()) }}>Reset</button>
      </div>

      {/* Tabel company */}
      <div className="card p-0" style={{ overflow: 'hidden', marginBottom: 16 }}>
        <div style={{ padding: '13px 17px', borderBottom: '1px solid var(--border-dim)', display: 'flex', alignItems: 'center', gap: 9 }}>
          <Brain size={14} style={{ color: 'var(--text-300)' }} aria-hidden="true" />
          <span className="sect-lbl">Pemakaian {monthLabel(period)} — seluruh company</span>
          {sum.near + sum.out > 0 && (
            <span className="badge badge-warn" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <AlertTriangle size={11} aria-hidden="true" /> {sum.near} mendekati batas · {sum.out} habis
            </span>
          )}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <div className="table-container">
          <table className="table dtable">
            <thead>
              <tr>
                <th>Company</th><th>Paket AI</th><th>Pertanyaan (terpakai / plafon)</th><th>Dokumen (terpakai / plafon)</th>
                <th>Status kuota</th><th>Mode AI</th><th>Statis saat habis</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && (
                <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-300)', padding: 24 }}>Tidak ada company yang cocok dengan filter.</td></tr>
              )}
              {shown.map(r => (
                <tr key={r.c.id} style={{ cursor: 'default' }}>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--text-100)', whiteSpace: 'nowrap' }}>{r.c.name}</div>
                    <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-300)' }}>{r.c.id}</div>
                  </td>
                  <td><span className="badge badge-up" style={{ whiteSpace: 'nowrap' }}>{TIER_BY_KEY[r.tier]?.name}</span></td>
                  <td><Usage used={r.usage.q} cap={r.quota.maxQuestions} /></td>
                  <td><Usage used={r.usage.d} cap={r.quota.maxDocs} /></td>
                  <td><span className={`badge ${STATUS_BADGE[r.status]}`} style={{ whiteSpace: 'nowrap' }}>{r.status}</span></td>
                  <td><span className={r.quota.aiMode === 'static' ? 'badge badge-unknown' : 'badge badge-info'}>{modeName(r.quota.aiMode)}</span></td>
                  <td style={{ fontSize: 12 }}>{r.quota.staticOnExhaust ? 'Ya' : 'Tidak'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn-sm-ghost" onClick={() => setDetail(r.c.id)}><Eye size={12} aria-hidden="true" /> Detail</button>
                    <button className="btn-sm-outline" disabled={!isCurrent} style={{ marginLeft: 6 }}
                      title={isCurrent ? undefined : 'Plafon hanya bisa diubah pada bulan berjalan'}
                      onClick={() => setEdit(r.c.id)}><Pencil size={12} aria-hidden="true" /> Ubah plafon</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      <div style={{ ...NOTE, background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)', color: 'var(--text-300)' }}>
        <Info size={13} style={{ flex: 'none', marginTop: 1 }} aria-hidden="true" />
        <span>
          Plafon adalah batas atas total pemakaian semua user company dalam satu bulan. Default per user serta override
          grup dan user diatur Company Admin di ESOPT ▸ Settings ▸ Setting AI Limit. Setiap perubahan plafon dan mode
          tercatat di Audit Platform.
        </span>
      </div>

      {edit && live(edit) && (
        <EditModal row={live(edit)} onClose={() => setEdit(null)} onSaved={() => { setVer(v => v + 1); setEdit(null) }} />
      )}
      {detail && live(detail) && (
        <DetailModal row={live(detail)} period={period} canEdit={isCurrent} onClose={() => setDetail(null)}
          onEdit={() => { setEdit(detail); setDetail(null) }} />
      )}
    </div>
  )
}

function Kpi({ cls, label, value, sub }) {
  return (
    <div className={`kpi ${cls}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value" style={{ fontSize: 24 }}>{value}</div>
      <div className="kpi-sub">{sub}</div>
    </div>
  )
}

// ── Ubah Plafon Company ─────────────────────────────────────────────────────
function EditModal({ row, onClose, onSaved }) {
  const { c, tid, quota, usage } = row
  const [maxQ, setMaxQ] = useState(String(quota.maxQuestions))
  const [maxD, setMaxD] = useState(String(quota.maxDocs))
  const [aiMode, setAiMode] = useState(quota.aiMode)
  const [stat, setStat] = useState(!!quota.staticOnExhaust)
  const [reason, setReason] = useState('')
  const [err, setErr] = useState({})

  const int = v => (/^\d+$/.test(String(v).trim()) ? parseInt(v, 10) : null)
  const q = int(maxQ), d = int(maxD)

  // Dua satuan independen: peringatan hanya menyebut satuan yang terlampaui.
  const impact = []
  if (q !== null && q < usage.q) impact.push(`Pertanyaan sudah terpakai ${n(usage.q)} (plafon baru ${n(q)}): pertanyaan berikutnya ${stat ? 'dialihkan ke Mode Statis' : 'ditolak'} sampai reset.`)
  if (d !== null && d < usage.d) impact.push(`Dokumen sudah terpakai ${n(usage.d)} (plafon baru ${n(d)}): pembuatan dokumen berikutnya ditolak sampai reset.`)
  if (impact.length === 1) impact.push(q !== null && q < usage.q ? 'Kuota dokumen tidak terpengaruh.' : 'Kuota pertanyaan tidak terpengaruh.')

  const submit = e => {
    e.preventDefault()
    const why = reason.trim()
    const er = {}
    if (q === null) er.q = 'Isi bilangan bulat ≥ 0'
    if (d === null) er.d = 'Isi bilangan bulat ≥ 0'
    if (why.length < 10 || why.length > 300) er.reason = 'Alasan wajib 10–300 karakter'
    setErr(er)
    if (Object.keys(er).length) return
    const changes = saveQuota(tid, { maxQuestions: q, maxDocs: d, aiMode, staticOnExhaust: stat }, { reason: why })
    if (changes.length) {
      logAdmin({
        action: 'Ubah plafon AI', company: c.name, target: 'AI Chat',
        detail: `${changes.map(x => `${x.label}: ${x.from} → ${x.to}`).join(' · ')} · alasan: ${why}`,
      })
    }
    onSaved()
  }
  const Err = ({ k }) => (err[k] ? <div style={{ fontSize: 11.5, color: 'var(--down)', marginTop: 5 }}>{err[k]}</div> : null)

  return (
    <div className="modal-back" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true" aria-label="Ubah Plafon Company"
        onClick={e => e.stopPropagation()} onSubmit={submit}>
        <div className="modal-hdr">
          <div>
            <h2 className="modal-title">Ubah Plafon Company</h2>
            <div style={{ fontSize: 12, color: 'var(--text-300)', marginTop: 3 }}>{c.name}</div>
          </div>
          <button type="button" className="btn-icon-ghost" onClick={onClose} aria-label="Tutup"><X size={15} /></button>
        </div>

        <div className="modal-body" style={{ display: 'grid', gap: 16 }}>
          <div style={{ ...NOTE, background: 'var(--info-dim)', color: 'var(--text-200)' }}>
            <Info size={13} style={{ flex: 'none', marginTop: 1 }} aria-hidden="true" />
            <span>
              Pemakaian bulan ini: <b>{n(usage.q)} / {n(quota.maxQuestions)}</b> pertanyaan ({pct(usage.q, quota.maxQuestions)}%) ·{' '}
              <b>{n(usage.d)} / {n(quota.maxDocs)}</b> dokumen ({pct(usage.d, quota.maxDocs)}%). Reset {resetLabel()}.
            </span>
          </div>

          <div className="form-row">
            <div>
              <label style={LBL} htmlFor="q-max">Plafon pertanyaan / bulan <span style={{ color: 'var(--down)' }}>*</span></label>
              <input id="q-max" type="number" min={0} className="input" value={maxQ} onChange={e => setMaxQ(e.target.value)} />
              <Err k="q" />
            </div>
            <div>
              <label style={LBL} htmlFor="d-max">Plafon generate dokumen / bulan <span style={{ color: 'var(--down)' }}>*</span></label>
              <input id="d-max" type="number" min={0} className="input" value={maxD} onChange={e => setMaxD(e.target.value)} />
              <Err k="d" />
            </div>
          </div>

          <div>
            <span style={LBL}>Mode AI</span>
            <div style={{ display: 'flex', gap: 6 }}>
              {['cloud', 'static'].map(m => (
                <button key={m} type="button" onClick={() => setAiMode(m)} aria-pressed={aiMode === m}
                  className={`${aiMode === m ? 'btn-sm' : 'btn-sm-ghost'}`} style={{ flex: 1 }}>{modeName(m)}</button>
              ))}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, cursor: aiMode === 'static' ? 'not-allowed' : 'pointer', opacity: aiMode === 'static' ? 0.55 : 1 }}>
              <input type="checkbox" checked={stat} disabled={aiMode === 'static'} onChange={e => setStat(e.target.checked)} style={{ width: 15, height: 15 }} />
              <span style={{ fontSize: 12.5, color: 'var(--text-100)' }}>Aktifkan Mode Statis saat kuota habis</span>
            </label>
            <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 5, lineHeight: 1.45 }}>
              {aiMode === 'static'
                ? 'Tidak berlaku: company ini sepenuhnya Mode Statis, tidak ada panggilan ke model cloud.'
                : 'Bila tidak aktif, input AI Chat dikunci dengan pesan kuota habis sampai reset.'}
            </div>
          </div>

          <div>
            <label style={LBL} htmlFor="q-reason">Alasan perubahan <span style={{ color: 'var(--down)' }}>*</span></label>
            <textarea className="textarea" id="q-reason" rows={2} maxLength={300}  value={reason}
              onChange={e => setReason(e.target.value)} placeholder="mis. Adendum kontrak ADD-2026-014, naik plafon untuk tim operasional" />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-300)', marginTop: 5 }}>
              <span>10–300 karakter. Tercatat di Audit Platform.</span><span className="mono">{reason.trim().length}/300</span>
            </div>
            <Err k="reason" />
          </div>

          {impact.length > 0 && (
            <div style={{ ...NOTE, background: 'var(--warn-dim)', color: '#B45309' }}>
              <AlertTriangle size={13} style={{ flex: 'none', marginTop: 1 }} aria-hidden="true" />
              <span>{impact.join(' ')}</span>
            </div>
          )}
          <div style={{ fontSize: 11, color: 'var(--text-300)' }}>
            Berlaku langsung untuk permintaan berikutnya. Tidak perlu cetak ulang lisensi.
          </div>
        </div>

        <div className="modal-ftr">
          <button type="button" className="btn-ghost" onClick={onClose}>Batal</button>
          <button type="submit" className="btn">Simpan</button>
        </div>
      </form>
    </div>
  )
}

// ── Detail company ──────────────────────────────────────────────────────────
function DetailModal({ row, period, canEdit, onClose, onEdit }) {
  const { c, tid, quota, usage, tier, status } = row
  const top = topUsage(c.name, usage)
  const months = lastMonths(6).map(ym => ({ ym, u: monthUsage(c.name, ym), qt: quotaFor(tid, ym) }))
  const history = loadQuotaHistory(tid)
  const H3 = ({ children }) => <div className="sect-lbl" style={{ marginBottom: 8 }}>{children}</div>
  const empty = usage.q + usage.d === 0

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={`Detail kuota AI ${c.name}`}
        onClick={e => e.stopPropagation()} style={{ width: 900 }}>
        <div className="modal-hdr">
          <div>
            <h2 className="modal-title">{c.name}</h2>
            <div style={{ fontSize: 12, color: 'var(--text-300)', marginTop: 4, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className={`badge ${STATUS_BADGE[status]}`}>{status}</span>
              <span>Paket AI {TIER_BY_KEY[tier]?.name} · Mode AI {modeName(quota.aiMode)} · Statis saat habis: {quota.staticOnExhaust ? 'Ya' : 'Tidak'}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {canEdit && <button className="btn-sm-outline" onClick={onEdit}><Pencil size={12} aria-hidden="true" /> Ubah plafon</button>}
            <button className="btn-icon-ghost" onClick={onClose} aria-label="Tutup"><X size={15} /></button>
          </div>
        </div>

        <div className="modal-body" style={{ display: 'grid', gap: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
            <ChartCard title="Pertanyaan" used={usage.q} cap={quota.maxQuestions} usage={usage} field="q" color="var(--cyan)" />
            <ChartCard title="Dokumen generated" used={usage.d} cap={quota.maxDocs} usage={usage} field="d" color="var(--orange)" />
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-300)', marginTop: -8 }}>
            {monthLabel(period)} · estimasi token {n(usage.tokens)} (info internal){usage.current ? ` · reset berikutnya ${resetLabel()}` : ''}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
            <div style={{ minWidth: 0, overflowX: 'auto' }}>
              <H3>Top 10 user</H3>
              <div className="table-container">
              <table className="table dtable">
                <thead><tr><th>User</th><th>Grup</th><th>Pertanyaan</th><th>Dokumen</th></tr></thead>
                <tbody>
                  {empty
                    ? <tr><td colSpan={4} style={{ color: 'var(--text-300)' }}>Belum ada pemakaian pada bulan ini.</td></tr>
                    : top.users.map(u => (
                      <tr key={u.name} style={{ cursor: 'default' }}>
                        <td>{u.name}</td><td style={{ fontSize: 12 }}>{u.group}</td>
                        <td className="mono">{n(u.q)}</td><td className="mono">{n(u.d)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
              </div>
            </div>
            <div style={{ display: 'grid', gap: 20, alignContent: 'start', minWidth: 0 }}>
              <div>
                <H3>Top grup</H3>
                <div className="table-container">
                <table className="table dtable">
                  <thead><tr><th>Grup</th><th>Pertanyaan</th><th>Dokumen</th></tr></thead>
                  <tbody>
                    {top.groups.map(g => (
                      <tr key={g.name} style={{ cursor: 'default' }}>
                        <td>{g.name}</td><td className="mono">{n(g.q)}</td><td className="mono">{n(g.d)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
              <div>
                <H3>Riwayat 6 bulan — terpakai vs plafon</H3>
                <div className="table-container">
                <table className="table dtable">
                  <thead><tr><th>Bulan</th><th>Pertanyaan</th><th>Dokumen</th></tr></thead>
                  <tbody>
                    {months.map(m => (
                      <tr key={m.ym} style={{ cursor: 'default' }}>
                        <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{monthLabel(m.ym)}</td>
                        <td><Usage used={m.u.q} cap={m.qt.maxQuestions} min={110} /></td>
                        <td><Usage used={m.u.d} cap={m.qt.maxDocs} min={90} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          </div>

          <div>
            <H3>Riwayat perubahan plafon &amp; mode</H3>
            {history.length === 0
              ? <div style={{ fontSize: 12, color: 'var(--text-300)' }}>Belum ada perubahan. Plafon masih nilai awal.</div>
              : (
                <div className="table-container">
                <table className="table dtable">
                  <thead><tr><th>Waktu</th><th>Pelaku</th><th>Perubahan (lama → baru)</th><th>Alasan</th></tr></thead>
                  <tbody>
                    {history.map(h => (
                      <tr key={h.at} style={{ cursor: 'default' }}>
                        <td className="mono" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
                          {new Date(h.at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                        </td>
                        <td style={{ fontSize: 12 }}>{h.actor}</td>
                        <td style={{ fontSize: 12 }}>{h.changes.map(x => <div key={x.label}>{x.label}: {x.from} → <b>{x.to}</b></div>)}</td>
                        <td style={{ fontSize: 12 }}>{h.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Pemakaian kumulatif harian dibanding plafon bulanan. */
function ChartCard({ title, used, cap, usage, field, color }) {
  const W = 400, H = 150, L = 40, R = 8, T = 10, B = 20
  let run = 0
  const pts = usage.daily.map(x => (run += x[field]))
  const max = Math.max(cap, run, 1) * 1.12
  const x = day => L + ((day - 1) / Math.max(1, usage.daysInMonth - 1)) * (W - L - R)
  const y = v => T + (1 - v / max) * (H - T - B)
  const path = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join('')
  const ticks = [1, 10, 20, usage.daysInMonth]
  return (
    <div style={{ border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', padding: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
        <span className="sect-lbl">{title}</span>
        <span className="mono" style={{ fontSize: 12, color: tone(pct(used, cap)) }}>{n(used)} / {n(cap)} · {pct(used, cap)}%</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${title} kumulatif harian dibanding plafon ${n(cap)}`}>
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="var(--border-base)" />
        <line x1={L} y1={y(cap)} x2={W - R} y2={y(cap)} stroke="var(--down)" strokeDasharray="4 3" />
        <text x={L - 5} y={y(cap) + 3} fontSize="9" textAnchor="end" fill="var(--down)">{n(cap)}</text>
        <text x={L - 5} y={H - B + 3} fontSize="9" textAnchor="end" fill="var(--text-300)">0</text>
        {ticks.map(t => <text key={t} x={x(t)} y={H - 6} fontSize="9" textAnchor="middle" fill="var(--text-300)">{t}</text>)}
        {pts.length > 0 && <path d={path} fill="none" stroke={color} strokeWidth="2" />}
        {pts.length > 0 && <circle cx={x(pts.length)} cy={y(run)} r="3" fill={color} />}
      </svg>
      <div style={{ fontSize: 10.5, color: 'var(--text-300)', display: 'flex', gap: 14 }}>
        <span><span style={{ color }}>━</span> kumulatif s.d. tgl {pts.length}</span>
        <span><span style={{ color: 'var(--down)' }}>┄</span> plafon bulanan</span>
      </div>
    </div>
  )
}
