import { useState, useMemo, useEffect, useRef } from 'react'
import { AlertTriangle, CheckCircle2, Info, ShieldCheck, Eye, ArrowRight, Clock, TrendingUp, Bell, RotateCcw } from 'lucide-react'
import {
  EsthinkPage, SectionCard, SeverityBadge, AlertStatusBadge, Modal, Field,
  useToast, OutletFilter, Tabs, InlineNotice, StatCell, EmptyState, ErrorState, SearchInput,
  TableSkeleton, useMockLoad, KpiCard,
} from './_shared'
import { OUTLETS } from '../../lib/esthinkData'
import { useEsthinkAlerts, useDeletedRules, patchAlert, esthinkAccess, canSeeAlert, logEsthinkAudit } from '../../lib/esthinkAlerts'
import { Tickets, addTimelineEvent, nextCode } from '../../lib/api'
import { slaDueFor } from '../../lib/ticketing'
import { onActivateKey } from '../../lib/a11y'

// PRD ESTHINK Alert & Actions v1.4 (docs/PRD_ESTHINK_Alert_dan_Action_v1.4.docx).
// Action Board dihapus: penanganan alert seluruhnya di Ticketing. Alert hanya
// Open → Acknowledged → Resolved; petugas & SLA diambil dari tiketnya.
// Critical otomatis bertiket (P0, Baru, modul ESTHINK, tanpa grup & petugas).

// Permintaan tiket otomatis yang sedang berjalan, lintas kunjungan halaman.
const creating = new Set()
const OPEN = ['open', 'acknowledged']
const SEV_GROUPS = [['critical', 'CRITICAL', 'var(--down)'], ['warning', 'WARNING', 'var(--warn)'], ['info', 'INFO', 'var(--info)']]
const STATUS_ORDER = { open: 0, acknowledged: 1, resolved: 2 }
const PER_PAGE = 25
const TICKET_STAGE = {
  New:'Baru', Open:'Diterima', Acknowledged:'Diterima', Investigating:'Dikerjakan', 'In Progress':'Dikerjakan',
  Resolved:'Menunggu Approval', 'Pending Approval':'Menunggu Approval', Closed:'Selesai',
}
const STATUS_OPTS = [['terbuka', 'Terbuka'], ['open', 'Open'], ['acknowledged', 'Acknowledged'], ['resolved', 'Resolved'], ['all', 'Semua']]
// Masa pengamatan Before/After per metrik (PRD 6.9).
const OBS_WINDOW = m => /CSAT|Conversion/i.test(m) ? '7 hari' : '30 menit'
const BA_NA = m => /Freshness/i.test(m)

const jamWIB = iso => {
  if (!iso) return null
  const d = new Date(iso)
  const hm = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':') + ' WIB'
  return d.toDateString() === new Date().toDateString() ? hm : `${d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })} ${hm}`
}
// Zona + service point, tanpa pengulangan bila namanya sama.
const zonaLabel = a => [...new Set([a.zone, a.sp])].filter(x => x && x !== '—').join(' · ')
// Tiket manual (lewat Buat Tiket) — bukan buatan sistem. Diberi tag "dari alert".
const isManual = t => !!t && !/sistem|system/i.test(t.created_by || '')
const nowWIB = () => new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':') + ' WIB'

export default function EsthinkAlerts({ tenantId, onNavigate, user, navParams, allowed }) {
  const { loading, ready } = useMockLoad('ok')
  const allAlerts = useEsthinkAlerts()
  const deletedRules = useDeletedRules()
  const access = esthinkAccess(user)
  const alerts = useMemo(() => allAlerts.filter(a => canSeeAlert(a, access)), [allAlerts, user])
  const outletOptions = useMemo(() => access.outlets ? OUTLETS.filter(o => access.outlets.includes(o.id)) : OUTLETS, [user])
  const hasTicketing = !allowed || allowed.has('ticketing')
  const [tickets, setTickets] = useState(null)
  const [ticketErr, setTicketErr] = useState(null)
  const [outlet, setOutlet] = useState(() => access.outlets?.length === 1 ? access.outlets[0] : 'all')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('terbuka')
  const [sevTab, setSevTab] = useState('all')
  const [card, setCard] = useState(null)
  const [page, setPage] = useState(1)
  const [selId, setSelId] = useState(navParams?.alertId ?? null)
  const [resolveFor, setResolveFor] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(null)
  // Alert baru tidak langsung disisipkan ke tabel (PRD 6.10): muncul bilah
  // "{n} alert baru · Tampilkan" supaya baris tidak bergeser saat akan diklik.
  const [seen, setSeen] = useState(() => new Set(alerts.map(a => a.id)))
  const unseen = alerts.filter(a => !seen.has(a.id))
  const showNew = () => setSeen(new Set(alerts.map(a => a.id)))
  const { show, node } = useToast()
  const me = user?.name || 'Pengguna'
  const canEdit = access.inbox === 'edit'

  // Dibuka dari halaman lain: langsung ke modal Detail alert yang dituju.
  useEffect(() => {
    const id = navParams?.alertId
    if (!id) return
    if (alerts.some(a => a.id === id)) setSelId(id)
    else { setSelId(null); show('Alert tidak ditemukan atau di luar akses Anda', 'error') }
  }, [navParams])

  // ── Tiket ──────────────────────────────────────────────────────────────────
  const loadTickets = () => {
    if (!tenantId) { setTickets([]); return }
    Tickets.list(tenantId).then(d => { setTickets(d || []); setTicketErr(null) }).catch(e => { setTickets([]); setTicketErr(e.message) })
  }
  useEffect(() => {
    setTickets(null); loadTickets()
    const t = setInterval(loadTickets, 30000)   // petugas & status tiket ikut diperbarui
    return () => clearInterval(t)
  }, [tenantId])

  // Tiket per alert, dari awalan judul "[ALERT ALT-xxxx]".
  const ticketByAlert = useMemo(() => {
    const m = {}
    for (const t of tickets ?? []) {
      const mt = /^\[ALERT (.+?)\]/.exec(t.title || '')
      if (mt && !m[mt[1]]) m[mt[1]] = t
    }
    return m
  }, [tickets])

  // Critical yang masih terbuka dan belum bertiket → tiket P0 otomatis (PRD 7.1–7.2).
  // Di produk dibuat sistem saat alert terbit; di prototype saat halaman memuat.
  useEffect(() => {
    if (!tenantId || tickets === null || ticketErr || !hasTicketing) return
    const key = a => `${tenantId}:${a.id}`
    const missing = allAlerts.filter(a => a.severity === 'critical' && a.status !== 'resolved'
      && !ticketByAlert[a.id] && !creating.has(key(a)))
    if (!missing.length) return
    missing.forEach(a => creating.add(key(a)))
    ;(async () => {
      try {
        for (const a of missing) {
          const code = await nextCode(tenantId, 'tickets', 'INC')
          const awal = `[ALERT ${a.id}] `, akhir = ` — ${a.rule}`
          const ruang = 120 - awal.length - akhir.length
          const nama = a.outlet.length > ruang ? a.outlet.slice(0, ruang - 1) + '…' : a.outlet
          const created_at = new Date().toISOString()
          const t = await Tickets.create(tenantId, {
            code, priority: 'P0', status: 'New', wo_type: 'Corrective', created_at,
            source: 'alert', source_ref: a.id, title: awal + nama + akhir,
            assignee: null, team: null, asset: null, site: a.outlet,
            created_by: 'Sistem · ESTHINK Alert', sla_breach: false, sla_due: slaDueFor(created_at, 'P0'),
            module: 'ESTHINK',
            description: [
              `Tiket dibuat otomatis dari alert ${a.id} (Critical).`,
              `Aturan      : ${a.rule} · ${a.ruleVersion}`,
              `Metrik      : ${a.metric} = ${a.current} (threshold ${a.threshold}${a.duration && a.duration !== '—' ? ` selama ${a.duration}` : ''})`,
              `Outlet      : ${a.outlet}`,
              `Zona        : ${zonaLabel(a) || '—'}`,
              `Mulai       : ${a.createdAt}`,
              `Rekomendasi : ${a.recommendation}`,
            ].join('\n'),
          })
          await addTimelineEvent(t.id, { actor: 'Sistem', type: 'alert', action: `Alert ${a.id} terbit: ${a.metric} ${a.current} (${a.threshold}) · Critical` }).catch(() => {})
          await addTimelineEvent(t.id, { actor: 'Sistem', type: 'system', action: 'Prioritas P0 dari severity Critical · modul ESTHINK · belum ditugaskan' }).catch(() => {})
        }
        loadTickets()
      } catch (e) {
        missing.forEach(a => creating.delete(key(a)))
        setTicketErr(e.message)
      }
    })()
  }, [allAlerts, tickets, ticketByAlert, tenantId])

  const timelineToTicket = (alertId, action) => {
    const t = ticketByAlert[alertId]
    if (t) addTimelineEvent(t.id, { actor: me, type: 'system', action }).catch(() => {})
  }

  // ── Filter ─────────────────────────────────────────────────────────────────
  const inOutlet = useMemo(() => alerts.filter(a => (outlet === 'all' || a.outletId === outlet) && seen.has(a.id)), [alerts, outlet, seen])
  const counts = {
    critical: inOutlet.filter(a => a.severity === 'critical' && a.status === 'open').length,
    warning: inOutlet.filter(a => a.severity === 'warning' && a.status === 'open').length,
    info: inOutlet.filter(a => a.severity === 'info' && a.status === 'open').length,
    resolved: inOutlet.filter(a => a.status === 'resolved' && (a.resolvedAt || a.ageMin <= 1440)).length,
  }

  const base = useMemo(() => {
    const k = q.trim().toLowerCase()
    return inOutlet.filter(a => {
      if (status === 'terbuka' && !OPEN.includes(a.status)) return false
      if (['open', 'acknowledged', 'resolved'].includes(status) && a.status !== status) return false
      if (!k) return true
      const tCode = ticketByAlert[a.id]?.code || ''
      return [a.id, a.rule, a.metric, a.outlet, a.zone, a.sp, tCode].some(x => String(x || '').toLowerCase().includes(k))
    })
  }, [inOutlet, q, status, ticketByAlert])
  const sevCount = s => base.filter(a => a.severity === s).length
  const rows = useMemo(() => base
    .filter(a => sevTab === 'all' || a.severity === sevTab)
    .sort((a, b) => SEV_GROUPS.findIndex(g => g[0] === a.severity) - SEV_GROUPS.findIndex(g => g[0] === b.severity)
      || STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.ageMin - b.ageMin), [base, sevTab])
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE))
  const pageRows = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  useEffect(() => { setPage(1) }, [q, status, sevTab, outlet])

  const isDefault = !q && status === 'terbuka' && sevTab === 'all' && !card
  const reset = () => { setQ(''); setStatus('terbuka'); setSevTab('all'); setCard(null) }
  const clickCard = (k) => {
    if (card === k) { reset(); return }
    setCard(k); setQ('')
    if (k === 'resolved') { setSevTab('all'); setStatus('resolved') } else { setSevTab(k); setStatus('open') }
  }

  // ── Aksi ───────────────────────────────────────────────────────────────────
  const patch = patchAlert
  const acknowledge = (a) => {
    setBusy(a.id)
    const at = nowWIB()
    patch(a.id, { status: 'acknowledged', ackAt: at, ackBy: me, history: [...a.history, [at, `Dikonfirmasi oleh ${me}`]] })
    timelineToTicket(a.id, `Alert ${a.id} dikonfirmasi oleh ${me}`)
    logEsthinkAudit(user, 'Alert acknowledged', a.id, 'Status Open → Acknowledged')
    show(`${a.id} di-acknowledge`)
    setBusy(null)
  }
  const doResolve = () => {
    const a = alerts.find(x => x.id === resolveFor)
    if (!a) return
    const at = nowWIB()
    patch(a.id, { status: 'resolved', resolvedAt: at, resolvedBy: me, resolveNote: note.trim(),
      history: [...a.history, [at, `Resolved oleh ${me}${note.trim() ? ` — ${note.trim()}` : ''}`]] })
    timelineToTicket(a.id, `Alert ${a.id} resolved ${at} oleh ${me}`)
    logEsthinkAudit(user, 'Alert resolved', a.id, `Status Acknowledged → Resolved${note.trim() ? ` · ${note.trim()}` : ''}`)
    show(`${a.id} ditandai selesai`)
    setResolveFor(null); setNote('')
  }
  const cekTiket = (a) => {
    const t = ticketByAlert[a.id]
    setSelId(null)
    if (t) { onNavigate?.('ticket-all', { ticketCode: t.code }); return }
    onNavigate?.('ticket-all', { createFromAlert: {
      module: 'ESTHINK', code: a.id, sev: a.severity, device: a.outlet, site: a.outlet,
      metricLabel: a.rule, metric: a.metric, value: a.current, threshold: a.threshold,
      rule: `${a.rule} · ${a.ruleVersion}`, zone: zonaLabel(a),
      started: a.createdAt, recommendation: a.recommendation,
    } })
  }

  const sel = alerts.find(a => a.id === selId) || null

  return (
    <EsthinkPage title="Alert & Actions" subtitle="Inbox exception — acknowledge, resolve, dan tindak lanjut lewat tiket"
      actions={<OutletFilter outlets={outletOptions} value={outlet} onChange={setOutlet} allowAll={!access.outlets || access.outlets.length > 1} />}>

      {/* Kartu ringkasan */}
      <div className="g4 mb-4">
        {[
          ['critical', 'Critical', counts.critical, 'down', AlertTriangle, 'Perlu penanganan segera'],
          ['warning', 'Warning', counts.warning, 'warn', AlertTriangle, 'Perlu diperhatikan'],
          ['info', 'Info', counts.info, 'cyan', Info, 'Informasi seputar outlet'],
          ['resolved', 'Resolved', counts.resolved, 'up', ShieldCheck, 'Sudah ditangani · 24 jam terakhir'],
        ].map(([k, l, v, tone, icon, sub]) => (
          <div key={k} role="button" tabIndex={0} onClick={() => clickCard(k)} onKeyDown={onActivateKey(() => clickCard(k))}
            style={{ cursor: 'pointer', borderRadius: 12, outline: card === k ? `2px solid var(--${tone === 'cyan' ? 'info' : tone})` : 'none' }}>
            <KpiCard label={l} value={loading ? '—' : String(v)} tone={tone} icon={icon} sub={sub} />
          </div>
        ))}
      </div>

      {/* Cari & filter */}
      <div className="fbar" style={{ gap: 10 }}>
        <SearchInput value={q} onChange={setQ} placeholder="Cari nama alert, outlet, zona…" width={260} />
        <select aria-label="Filter status" value={status} onChange={e => { setStatus(e.target.value); setCard(null) }} className="select" style={{ width: 170 }}>
          {STATUS_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button className="btn-sm" onClick={reset} disabled={isDefault}><RotateCcw size={12} /> Reset</button>
      </div>

      {ticketErr && <div style={{ marginBottom: 12 }}><InlineNotice tone="warn">Tiket belum bisa dimuat ({ticketErr}). Alert tetap tampil; kolom Tiket berisi "—".</InlineNotice></div>}

      {unseen.length > 0 && (
        <button className="btn-sm-outline" onClick={showNew}
          style={{ width: '100%', justifyContent: 'center', marginBottom: 10, borderStyle: 'dashed' }}>
          {unseen.length} alert baru · Tampilkan
        </button>
      )}
      <SectionCard pad={false} style={{ marginBottom: 0 }}>
        <Tabs value={sevTab} onChange={v => { setSevTab(v); setCard(null) }} tabs={[
          { id: 'all', label: 'Semua Alert' },
          { id: 'critical', label: 'Critical', count: sevCount('critical') },
          { id: 'warning', label: 'Warning', count: sevCount('warning') },
          { id: 'info', label: 'Info', count: sevCount('info') },
        ]} />
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 34 }}>#</th><th>ID</th><th>Nama Alert</th><th>Outlet</th><th>Zona / Service Point</th>
                <th>Severity</th><th>Status</th><th>Tiket</th><th>Petugas</th><th>SLA / Due</th><th>Aksi</th>
              </tr>
            </thead>
            {loading && <TableSkeleton cols={11} rows={5} />}
            {ready && (
              <tbody>
                {rows.length === 0 && (
                  <tr><td colSpan={11}>
                    {alerts.length === 0
                      ? <EmptyState icon={Bell} title="Belum ada alert" hint="Alert muncul di sini setelah kondisi di Alert Rules terpenuhi."
                          action={access.rules && <button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-alerts', { _tab: 'rules' })}>Buka Alert Rules</button>} />
                      : status === 'terbuka' && !q
                        ? <EmptyState icon={CheckCircle2} title="Tidak ada alert terbuka" hint="Semua sudah ditangani." />
                        : <EmptyState icon={Bell} title="Tidak ada alert yang cocok dengan filter." action={<button className="btn-sm" onClick={reset}>Reset</button>} />}
                  </td></tr>
                )}
                {SEV_GROUPS.map(([sev, label, color]) => {
                  const grp = pageRows.filter(a => a.severity === sev)
                  if (!grp.length) return null
                  const offset = rows.filter(a => a.severity === sev).indexOf(grp[0])
                  return [
                    <tr key={`g-${sev}`} style={{ background: 'var(--bg-overlay)' }}>
                      <td colSpan={11} style={{ fontSize: 11.5, fontWeight: 700, color }}>
                        ● {label} <span style={{ color: 'var(--text-300)', fontWeight: 500 }}>· {rows.filter(a => a.severity === sev).length} Pemberitahuan</span>
                      </td>
                    </tr>,
                    ...grp.map((a, i) => {
                      const t = ticketByAlert[a.id]
                      const due = t ? (t.sla_due || slaDueFor(t.created_at, t.priority)) : null
                      const lewat = due && new Date(due) < new Date() && t.status !== 'Closed'
                      const open = () => setSelId(a.id)
                      return (
                        <tr key={a.id} tabIndex={0} onKeyDown={onActivateKey(open)} className={selId === a.id ? 'selected' : ''} style={{ cursor: 'pointer' }}>
                          <td onClick={open} style={{ color: 'var(--text-300)' }}>{offset + i + 1}</td>
                          <td onClick={open}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, fontWeight: 600, color, border: `1px solid ${color}`, borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap' }}>{a.id}</span>
                          </td>
                          <td onClick={open}>
                            <div style={{ fontWeight: 600, color: 'var(--text-100)', fontSize: 12.5 }}>{a.rule}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-300)' }}>{a.attr ? `${a.metric} · ${a.attr}` : a.metric}</div>
                          </td>
                          <td onClick={open} style={{ fontSize: 12 }}>{a.outlet}</td>
                          <td onClick={open} style={{ fontSize: 12, color: 'var(--text-200)' }}>{zonaLabel(a) || '—'}</td>
                          <td onClick={open}><SeverityBadge sev={a.severity} /></td>
                          <td onClick={open}><AlertStatusBadge status={a.status} /></td>
                          <td style={{ fontSize: 12 }}>
                            {t ? (
                              <>
                                <button className="btn-sm-ghost" style={{ padding: 0, fontWeight: 700, color: 'var(--cyan)', textDecoration: 'underline' }}
                                  onClick={() => onNavigate?.('ticket-all', { ticketCode: t.code })}>{t.code}</button>
                                <div style={{ fontSize: 10.5, color: 'var(--text-300)', display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
                                  {TICKET_STAGE[t.status] || t.status}
                                  {isManual(t) && <span className="badge badge-unknown" style={{ fontSize: 9 }}>dari alert</span>}
                                </div>
                              </>
                            ) : <span style={{ color: 'var(--text-300)' }}>—</span>}
                          </td>
                          <td onClick={open} style={{ fontSize: 12, color: t?.assignee ? 'var(--text-200)' : 'var(--text-300)' }}>
                            {t ? (t.assignee || 'Belum ditugaskan') : '—'}
                          </td>
                          <td onClick={open} style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: lewat ? 'var(--down)' : due ? 'var(--warn)' : 'var(--text-300)', fontWeight: due ? 600 : 400 }}>
                            {due ? jamWIB(due) : '—'}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              {canEdit && a.status === 'open' && <button className="btn-sm-outline" disabled={busy === a.id} onClick={() => acknowledge(a)}>ACK</button>}
                              {canEdit && a.status === 'acknowledged' && <button className="btn-sm-outline" onClick={() => { setNote(''); setResolveFor(a.id) }}>RESOLVE</button>}
                              <button className="btn-sm-outline" onClick={open}><Eye size={12} /> Detail</button>
                            </div>
                          </td>
                        </tr>
                      )
                    }),
                  ]
                })}
              </tbody>
            )}
          </table>
        </div>
        {ready && rows.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, padding: 12 }}>
            <button className="btn-sm-ghost" disabled={page === 1} onClick={() => setPage(p => p - 1)}>PREV</button>
            {Array.from({ length: pages }, (_, i) => i + 1).map(n => (
              <button key={n} className={`btn-sm${n === page ? '' : '-outline'}`} onClick={() => setPage(n)}>{n}</button>
            ))}
            <button className="btn-sm-ghost" disabled={page === pages} onClick={() => setPage(p => p + 1)}>NEXT</button>
          </div>
        )}
      </SectionCard>

      {/* Modal Detail — section bertumpuk (tanpa sub-tab): Detail & Evidence, Tiket, Before / After */}
      {sel && (() => {
        const t = ticketByAlert[sel.id]
        const tiketDibuat = hasTicketing && sel.severity === 'critical' && sel.status !== 'resolved' && !t
        const due = t ? (t.sla_due || slaDueFor(t.created_at, t.priority)) : null
        const riwayat = [
          [sel.createdAt, `Alert terbit · ${sel.severity.charAt(0).toUpperCase() + sel.severity.slice(1)}`],
          ...(t ? [[jamWIB(t.created_at), isManual(t) ? `Tiket dibuat · ${t.code} oleh ${t.created_by || '—'}` : `Tiket ${t.code} dibuat otomatis`]] : []),
          ...(sel.ackAt && !sel.history.some(h => h[1].startsWith('Dikonfirmasi')) ? [[sel.ackAt, `Dikonfirmasi${sel.ackBy ? ` oleh ${sel.ackBy}` : ''}`]] : []),
          ...sel.history,
        ]
        const lbl = (txt) => <div className="sect-lbl" style={{ margin: '18px 0 8px' }}>{txt}</div>
        return (
          <Modal open onClose={() => setSelId(null)} width={600}
            title={`Detail alert ${sel.id}`}
            footer={<>
              {hasTicketing && <button className="btn-outline" style={{ flex: 1, borderRadius: 999, justifyContent: 'center' }} disabled={tiketDibuat}
                title={tiketDibuat ? 'Tiket sedang dibuat. Coba lagi sebentar.' : t ? `Buka tiket ${t.code} di Ticketing` : 'Buat tiket di Ticketing dari alert ini'}
                onClick={() => cekTiket(sel)}>{t || sel.severity === 'critical' ? 'Cek Tiket' : 'Buat Tiket'}</button>}
              {canEdit && sel.status === 'open' && <button className="btn" style={{ flex: 1, borderRadius: 999, justifyContent: 'center' }} onClick={() => acknowledge(sel)}>Acknowledge</button>}
              {canEdit && sel.status === 'acknowledged' && <button className="btn" style={{ flex: 1, borderRadius: 999, justifyContent: 'center' }} onClick={() => { setNote(''); setResolveFor(sel.id) }}>Resolve</button>}
            </>}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
              <SeverityBadge sev={sel.severity} /><AlertStatusBadge status={sel.status} />
              <span className="badge badge-unknown">{sel.ruleVersion}</span>
            </div>
            <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-100)', margin: '0 0 2px' }}>{sel.rule}</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-300)' }}>{sel.outlet}{zonaLabel(sel) ? ` · ${zonaLabel(sel)}` : ''}{deletedRules.includes(sel.rule) ? ' · (aturan dihapus)' : ''}</div>

            {lbl('Detail & Evidence')}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 12 }}>
              <StatCell label="Metric" value={sel.attr ? `${sel.metric} · ${sel.attr}` : sel.metric} mono={false} />
              <StatCell label="Aktual" value={sel.current} color="var(--down)" />
              <StatCell label="Threshold" value={sel.threshold} />
              <StatCell label="Durasi di atas threshold" value={sel.duration} />
              <StatCell label="Dibuat" value={sel.createdAt} />
              <StatCell label="Acknowledged" value={sel.ackAt ? `${sel.ackBy || ''} ${sel.ackAt}`.trim() : '—'} />
            </div>
            <div style={{ background: 'var(--bg-overlay)', borderRadius: 8, padding: '4px 0', marginBottom: 12 }}>
              {sel.evidence.map(([k, v], i) => (
                <div key={i} className="stat-row" style={{ padding: '8px 13px' }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-300)' }}>{k}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-100)', fontWeight: 600, textAlign: 'right' }}>{v}</span>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-300)', marginBottom: 6 }}>Rekomendasi · dari rule library</div>
            <div style={{ display: 'flex', gap: 9, padding: '11px 13px', background: 'rgba(88,33,182,.06)', border: '1px solid rgba(88,33,182,.2)', borderRadius: 8 }}>
              <TrendingUp size={15} style={{ color: '#5821B6', flexShrink: 0, marginTop: 1 }} />
              <div style={{ fontSize: 12.5, color: 'var(--text-200)', lineHeight: 1.6 }}>{sel.recommendation}</div>
            </div>

            {hasTicketing && lbl('Tiket')}
            {!hasTicketing ? null : t ? (
              <div style={{ border: '1px solid var(--cyan-glow)', background: 'var(--cyan-dim)', borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <button className="btn-sm-ghost" style={{ padding: 0, fontSize: 14, fontWeight: 700, color: 'var(--cyan)', textDecoration: 'underline' }}
                    onClick={() => { setSelId(null); onNavigate?.('ticket-all', { ticketCode: t.code }) }}>{t.code}</button>
                  <span className="badge badge-info">{TICKET_STAGE[t.status] || t.status}</span>
                  <span className="badge badge-unknown">{t.priority}</span>
                  {isManual(t) && <span className="badge badge-unknown">dari alert</span>}
                </div>
                <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-200)', marginTop: 8 }}>
                  <span>Petugas: <b>{t.assignee || 'Belum ditugaskan'}</b></span>
                  <span>Batas SLA: <b>{due ? jamWIB(due) : '—'}</b></span>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: 'var(--text-300)', background: 'var(--bg-overlay)', borderRadius: 8, padding: '10px 12px' }}>
                {tiketDibuat ? 'Tiket sedang dibuat…' : 'Alert ini belum punya tiket. Gunakan Buat Tiket bila perlu ditindaklanjuti orang lain.'}
              </div>
            )}
            <div style={{ fontSize: 11, color: 'var(--text-300)', margin: '12px 0 4px' }}>Riwayat alert</div>
            {riwayat.map(([ts, x], i) => (
              <div key={i} style={{ display: 'flex', gap: 10, fontSize: 12, color: 'var(--text-200)', padding: '2px 0' }}>
                <span style={{ width: 92, flexShrink: 0, color: 'var(--text-300)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>{ts || '—'}</span>
                <span>{x}</span>
              </div>
            ))}

            {lbl('Before / After')}
            {BA_NA(sel.metric) ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-300)' }}>Tidak berlaku untuk alert ini.</div>
            ) : sel.status === 'resolved' && sel.beforeAfter ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 10 }}>
                  <div style={{ flex: 1, textAlign: 'center', background: 'var(--bg-overlay)', borderRadius: 8, padding: '14px 10px' }}>
                    <div style={{ fontSize: 10, color: 'var(--text-300)' }}>SEBELUM · {sel.beforeAfter.metric}</div>
                    <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-200)' }}>{sel.beforeAfter.before}</div>
                  </div>
                  <ArrowRight size={18} style={{ color: sel.beforeAfter.improved ? 'var(--up)' : 'var(--down)' }} />
                  <div style={{ flex: 1, textAlign: 'center', background: sel.beforeAfter.improved ? 'var(--up-dim)' : 'var(--down-dim)', borderRadius: 8, padding: '14px 10px' }}>
                    <div style={{ fontSize: 10, color: 'var(--text-300)' }}>SESUDAH</div>
                    <div style={{ fontSize: 22, fontWeight: 700, color: sel.beforeAfter.improved ? '#0F766E' : 'var(--down)' }}>{sel.beforeAfter.after}</div>
                  </div>
                </div>
                <InlineNotice tone={sel.beforeAfter.improved ? 'up' : 'warn'}>
                  Masa pengamatan: <b>{sel.beforeAfter.window}</b>. {sel.beforeAfter.improved ? 'KPI membaik setelah tindakan.' : 'KPI belum membaik.'}
                </InlineNotice>
              </>
            ) : (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5, color: 'var(--text-300)' }}>
                <Clock size={14} /> Before/After belum tersedia — ditampilkan otomatis setelah alert Resolved dan masa pengamatan ({OBS_WINDOW(sel.metric)}) terlewati.
              </div>
            )}
          </Modal>
        )
      })()}

      {/* Dialog Resolve */}
      <Modal open={!!resolveFor} onClose={() => setResolveFor(null)} width={460} title="Tandai alert selesai?"
        footer={<>
          <button className="btn-sm-outline" onClick={() => setResolveFor(null)}>Batal</button>
          <button className="btn-sm" onClick={doResolve}>Resolve</button>
        </>}>
        <Field label="Catatan penyelesaian" hint="opsional, maks. 500 karakter">
          <textarea rows={3} maxLength={500} className="textarea" style={{ resize: 'vertical' }} value={note} onChange={e => setNote(e.target.value)} placeholder="cth. tambah 1 kasir di Checkout" />
        </Field>
        <div style={{ fontSize: 12, color: 'var(--text-300)' }}>Bila kondisinya masih terjadi, alert baru akan terbit setelah masa cooldown aturan.</div>
      </Modal>
      {node}
    </EsthinkPage>
  )
}
