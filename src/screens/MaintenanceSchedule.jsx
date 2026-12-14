import { useState, useEffect, useMemo, useCallback } from 'react'
import { CalendarClock, Plus, Trash2, Edit2, Lock, Ticket, RefreshCw } from 'lucide-react'
import SearchSelect from '../components/SearchSelect'
import { INPUT, Field, Modal, SourceNote } from '../components/HcUi'
import AlertRules from './AlertRules'
import { Assets, Vehicles } from '../lib/api'
import { PM_BASIS, PM_STATUS_META, daysUntil, today, bldThreshold, WorkOrders } from '../lib/bldOps'
import { loadBldSystems } from '../lib/bldSystems'
import { syncWorkOrdersToTickets } from '../lib/bldTickets'
import {
  PM_MODULES, H_MINUS, moduleLabel, licensedModules, loadPlans, addPlan, updatePlan, removePlan, planStatus, ticketDate, syncPmTickets,
} from '../lib/maintSchedule'

// ── Maintenance Schedule ─────────────────────────────────────────────────────
// Satu pintu jadwal pemeliharaan untuk IT, Fleet, dan Building (MoM Building):
//   1. Jadwal Preventive Maintenance — berulang per aset; membuat tiket otomatis
//      H-7 sebelum jatuh tempo. Pekerjaannya dikerjakan dan ditutup di Ticketing.
//   2. Maintenance Window — periode blackout: alert tidak menjadi notifikasi dan
//      downtime tidak dihitung. Perilaku blackout-nya tidak diubah; yang baru hanya
//      tiket otomatis H-7 sebelum mulai.
// Work order dan insiden/keluhan tidak ada di halaman ini: ditangani di Ticketing.
// Prop `module` mengunci halaman ke satu modul (dipakai menu Building).
const MOD_C = { IT: 'var(--cyan)', Fleet: '#a855f7', Building: '#f59e0b' }
const TICKET_LABEL = { New: 'Baru', Acknowledged: 'Diterima', 'In Progress': 'Dikerjakan', 'Pending Approval': 'Menunggu approval', Closed: 'Selesai', Open: 'Baru' }
const fmtTgl = d => d ? new Date(d + 'T00:00:00+07:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const EMPTY = { module: 'IT', asset: '', assetName: '', task: '', basis: 'Tanggal', interval: '30 hari', last: '', next: '', vendor: '', blockIfOverdue: false }

export default function MaintenanceSchedule({ tenantId, allowed, user, onNavigate, module: lockedModule, product }) {
  const modKey = licensedModules(allowed).filter(m => !lockedModule || m === lockedModule).join(',')
  const modules = useMemo(() => (modKey ? modKey.split(',') : []), [modKey])
  const [filter, setFilter] = useState('all')
  const [plans, setPlans] = useState([])
  const [tickets, setTickets] = useState({})
  const [masters, setMasters] = useState({ IT: [], Fleet: [], Building: [] })
  const [form, setForm] = useState(null)       // { ...EMPTY, _edit?: plan }
  const [confirm, setConfirm] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const flash = t => { setMsg(t); setTimeout(() => setMsg(''), 6000) }

  // Sinkron dengan Ticketing: buat tiket H-7, geser jadwal yang tiketnya sudah ditutup.
  const sync = useCallback(async (announce = true) => {
    if (!tenantId || !modules.length) return
    setBusy(true)
    const res = await syncPmTickets(tenantId, modules)
    setPlans(loadPlans(tenantId, modules)); setTickets(res.tickets); setBusy(false)
    if (!announce) return
    const parts = []
    if (res.created.length) parts.push(`${res.created.length} tiket PM dibuat otomatis: ${res.created.join(', ')}`)
    if (res.rolled.length) parts.push(`${res.rolled.length} jadwal digeser ke siklus berikutnya karena tiketnya sudah selesai`)
    if (res.error && !parts.length) parts.push(`Ticketing tidak bisa dihubungi (${res.error}); tiket otomatis ditunda`)
    if (parts.length) flash(parts.join(' · '))
  }, [tenantId, modules])

  useEffect(() => {
    if (!tenantId) return
    let live = true
    setPlans(loadPlans(tenantId, modules))
    if (modules.includes('IT')) Assets.list(tenantId).then(r => live && setMasters(m => ({ ...m, IT: (r || []).map(a => ({ value: a.code, label: [a.code, a.name].filter(Boolean).join(' · '), sub: a.type || '', name: [a.name, a.type].filter(Boolean).join(' · ') })) }))).catch(() => {})
    if (modules.includes('Fleet')) Vehicles.list(tenantId).then(r => live && setMasters(m => ({ ...m, Fleet: (r || []).map(v => ({ value: v.code, label: [v.code, v.plate].filter(Boolean).join(' · '), sub: v.type || '', name: [v.plate, v.type].filter(Boolean).join(' · ') })) }))).catch(() => {})
    if (modules.includes('Building')) {
      setMasters(m => ({ ...m, Building: loadBldSystems(tenantId).map(s => ({ value: s.code, label: [s.code, s.name].filter(Boolean).join(' · '), sub: s.type || '', name: [s.name, s.type].filter(Boolean).join(' · ') })) }))
      // Work order Building lama tetap tercermin sebagai tiket, supaya riwayatnya tidak hilang.
      syncWorkOrdersToTickets(tenantId, WorkOrders.load(tenantId))
    }
    sync()
    return () => { live = false }
  }, [tenantId, modules, sync])

  const shown = plans.filter(p => filter === 'all' || p.module === filter)
  const st = p => planStatus(p, tenantId)
  const due = shown.filter(p => st(p) === 'due'), overdue = shown.filter(p => st(p) === 'overdue')
  const openTickets = shown.filter(p => tickets[p.key] && tickets[p.key].status !== 'Closed')
  const blocked = overdue.filter(p => p.blockIfOverdue)
  const subOf = p => masters[p.module]?.find(o => o.value === p.asset)?.name || p.assetName || ''

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const openAdd = () => setForm({ ...EMPTY, module: filter !== 'all' ? filter : modules[0], last: today() })
  const openEdit = p => setForm({ ...EMPTY, ...p, _edit: p })
  const canSave = form && form.asset && form.task.trim() && form.next && form.interval.trim()
  const save = () => {
    const { _edit, key, id, code, ...f } = form
    f.assetName = masters[f.module]?.find(o => o.value === f.asset)?.name || f.assetName || ''
    if (_edit) updatePlan(tenantId, _edit, f); else addPlan(tenantId, f)
    setForm(null); sync()
  }
  const remove = () => { removePlan(tenantId, confirm); setConfirm(null); setPlans(loadPlans(tenantId, modules)) }

  if (!modules.length) return (
    <div><div className="page-hdr"><h1 className="page-title">Maintenance Schedule</h1></div>
      <div className="card p-[15px] gap-0" style={{ fontSize: 12.5, color: 'var(--text-300)' }}>Paket langganan ini belum memuat modul IT, Fleet, atau Building.</div></div>
  )
  const showWindows = !lockedModule || lockedModule !== 'Building'
  const hasMwModule = modules.includes('IT') || modules.includes('Fleet')

  return (
    <div>
      <div className="page-hdr" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h1 className="page-title">{lockedModule ? `${moduleLabel(lockedModule)} · Maintenance Schedule` : 'Maintenance Schedule'}</h1>
          <div className="page-sub">{lockedModule
            ? `Jadwal preventive maintenance ${moduleLabel(lockedModule)}. Work order dan insiden/keluhan ditangani di Ticketing.`
            : 'Satu pintu jadwal pemeliharaan IT, Fleet, dan Building: jadwal preventive maintenance dan maintenance window.'}</div>
        </div>
        {lockedModule && <button className="btn btn-sm-outline" onClick={() => onNavigate?.('maint-schedule')}><CalendarClock size={13}/> Semua modul & maintenance window</button>}
      </div>

      <div className="g4 mb-4">
        {[
          { l: 'Jadwal PM', v: shown.length, c: 'var(--cyan)', s: modules.map(m => `${moduleLabel(m)} ${plans.filter(p => p.module === m).length}`).join(' · ') },
          { l: `Jatuh tempo ≤ ${bldThreshold(tenantId, 'pmDueDays')} hari`, v: due.length, c: due.length ? 'var(--warn)' : 'var(--up)', s: due.map(p => p.asset).join(', ') || 'Tidak ada' },
          { l: 'Terlambat', v: overdue.length, c: overdue.length ? 'var(--down)' : 'var(--up)', s: blocked.length ? `${blocked.length} sistem diblokir: ${blocked.map(p => p.asset).join(', ')}` : overdue.map(p => p.asset).join(', ') || 'Tidak ada' },
          { l: 'Tiket PM terbuka', v: openTickets.length, c: 'var(--text-100)', s: `Dibuat otomatis H-${H_MINUS} sebelum jatuh tempo` },
        ].map(k => (
          <div key={k.l} className="kpi">
            <div className="kpi-label">{k.l}</div>
            <div className="kpi-value" style={{ color: k.c }}>{k.v}</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={k.s}>{k.s}</div>
          </div>
        ))}
      </div>

      <div className="card p-[15px] gap-0" style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Ticket size={14} style={{ color: 'var(--cyan)', flexShrink: 0 }}/>
        <span style={{ fontSize: 12, color: 'var(--text-200)', flex: '1 1 380px', lineHeight: 1.5 }}>
          Pekerjaan pemeliharaan dikerjakan lewat <b>Ticketing</b>. Setiap jadwal membuat tiket otomatis {H_MINUS} hari sebelum jatuh tempo; setelah tiketnya selesai, jadwal bergeser ke siklus berikutnya. Work order dan insiden/keluhan juga ditangani di Ticketing.
        </span>
        {msg && <span role="status" style={{ fontSize: 11.5, color: 'var(--up)', flex: '1 1 100%' }}>{msg}</span>}
        <button className="btn btn-sm-outline" onClick={() => onNavigate?.('ticket-all', lockedModule || filter !== 'all' ? { module: lockedModule || filter } : undefined)}>Buka Ticketing</button>
      </div>

      {/* ── 1. Jadwal Preventive Maintenance ── */}
      <div className="card p-[15px] gap-0" style={{ padding: 0, overflow: 'hidden', marginBottom: 16 }}>
        <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border-dim)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <CalendarClock size={13} style={{ color: 'var(--cyan)' }}/>
          <span className="sect-lbl">Jadwal Preventive Maintenance</span>
          {modules.length > 1 && (
            <div role="group" aria-label="Filter modul" style={{ display: 'flex', gap: 4, marginLeft: 10 }}>
              {['all', ...modules].map(m => (
                <button key={m} className={`btn ${filter === m ? 'btn-sm-primary' : 'btn-sm-outline'}`} aria-pressed={filter === m} onClick={() => setFilter(m)} style={{ padding: '3px 10px', fontSize: 11 }}>
                  {m === 'all' ? 'Semua modul' : moduleLabel(m)}
                </button>))}
            </div>
          )}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button className="btn btn-sm-ghost" onClick={() => sync()} disabled={busy} title="Periksa ulang tiket: buat tiket H-7 yang belum ada, geser jadwal yang tiketnya sudah selesai"><RefreshCw size={12}/> Sinkron tiket</button>
            <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Tambah Jadwal</button>
          </span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Kode</th>{!lockedModule && <th>Modul</th>}<th>Aset</th><th>Pekerjaan</th><th>Interval</th><th>Jatuh tempo berikutnya</th><th>Status</th><th>Tiket</th><th>Aksi</th></tr></thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={9} style={{ textAlign: 'center', padding: 24, color: 'var(--text-300)', fontSize: 12 }}>Belum ada jadwal preventive maintenance{filter !== 'all' ? ` untuk ${moduleLabel(filter)}` : ''}.</td></tr>}
              {shown.map(p => {
                const s = st(p), d = daysUntil(p.next), t = tickets[p.key]
                const isBlocked = s === 'overdue' && p.blockIfOverdue
                return (
                  <tr key={p.key}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-300)', whiteSpace: 'nowrap' }}>{p.code}</td>
                    {!lockedModule && <td><span style={{ fontSize: 10.5, fontWeight: 600, color: MOD_C[p.module], whiteSpace: 'nowrap' }}>{moduleLabel(p.module)}</span></td>}
                    <td style={{ whiteSpace: 'nowrap' }}><span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--cyan)' }}>{p.asset}</span>
                      {subOf(p) && <div style={{ fontSize: 10.5, color: 'var(--text-300)', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis' }}>{subOf(p)}</div>}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-100)', minWidth: 220 }}>{p.task}<div style={{ fontSize: 10.5, color: 'var(--text-300)' }}>Basis: {p.basis}{p.vendor ? ` · Pelaksana: ${p.vendor}` : ''}</div></td>
                    <td style={{ fontSize: 11, fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>{p.interval}</td>
                    <td style={{ fontSize: 11, fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>{fmtTgl(p.next)} <span style={{ color: d < 0 ? 'var(--down)' : 'var(--text-300)' }}>({d == null ? '—' : d < 0 ? `${-d} hr lewat` : `${d} hr`})</span>
                      <div style={{ fontSize: 10.5, color: 'var(--text-300)' }}>terakhir {fmtTgl(p.last)}</div></td>
                    <td>
                      <span className={`badge ${(PM_STATUS_META[s] || PM_STATUS_META.scheduled).c}`} style={{ fontSize: 9 }}>{(PM_STATUS_META[s] || { l: '—' }).l}</span>
                      {isBlocked && <div style={{ fontSize: 10, color: 'var(--down)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 3 }}><Lock size={10}/> Penggunaan diblokir</div>}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{t
                      ? <button className="btn btn-sm-ghost" style={{ padding: '2px 6px', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--cyan)' }} title="Buka di Ticketing" onClick={() => onNavigate?.('ticket-all', { module: p.module })}>
                          <Ticket size={11}/> {t.code} <span style={{ color: 'var(--text-300)', fontFamily: 'inherit' }}>· {TICKET_LABEL[t.status] || t.status}</span></button>
                      : <span style={{ fontSize: 10.5, color: 'var(--text-300)' }}>otomatis {fmtTgl(ticketDate(p))}</span>}</td>
                    <td><div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm-ghost" title="Edit jadwal" aria-label={`Edit ${p.code}`} onClick={() => openEdit(p)} style={{ padding: '3px 8px' }}><Edit2 size={12}/></button>
                      <button className="btn btn-sm-ghost" title="Hapus jadwal" aria-label={`Hapus ${p.code}`} onClick={() => setConfirm(p)} style={{ padding: '3px 8px', color: 'var(--down)' }}><Trash2 size={12}/></button>
                    </div></td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
        <div style={{ padding: '0 16px 12px' }}><SourceNote>tiket dibuat otomatis {H_MINUS} hari sebelum jatuh tempo, dengan modul sesuai asetnya; grup dan assignee kosong sehingga masuk Semua Tiket. Satu siklus jadwal hanya punya satu tiket. Jadwal bergeser ke siklus berikutnya setelah tiketnya selesai. Sistem Building bertanda blokir (lift, fire) tidak boleh dipakai bila PM terlambat.</SourceNote></div>
      </div>

      {/* ── 2. Maintenance Window (blackout) ── */}
      {showWindows && hasMwModule && product !== 'esthink' && (
        <AlertRules tenantId={tenantId} allowed={allowed} user={user} view="maintenance" onNavigate={onNavigate}/>
      )}
      {showWindows && hasMwModule && (
        <div style={{ padding: '6px 2px 0' }}><SourceNote>selama maintenance window berlangsung, masalah pada asetnya tidak menjadi notifikasi dan downtime-nya tidak dihitung. Tiketnya dibuat otomatis 7 hari sebelum mulai dan ditutup otomatis saat window diselesaikan atau dibatalkan. Maintenance window tersedia untuk aset IT dan Fleet.</SourceNote></div>
      )}

      {form && (
        <Modal title={form._edit ? `Edit Jadwal PM — ${form._edit.code}` : 'Tambah Jadwal PM'} onClose={() => setForm(null)} onSave={save} canSave={!!canSave} width={620}>
          <Field label="Modul"><SearchSelect ariaLabel="Modul" value={form.module} disabled={!!form._edit || modules.length === 1} onChange={v => setForm(f => ({ ...f, module: v, asset: '', blockIfOverdue: false }))} options={modules.map(m => ({ value: m, label: moduleLabel(m) }))}/></Field>
          <Field label={PM_MODULES.find(m => m.key === form.module)?.satuan || 'Aset'}><SearchSelect ariaLabel="Aset" placeholder="— cari dan pilih —" emptyText="Tidak ada yang cocok" value={form.asset} onChange={v => setF('asset', v)} options={masters[form.module] || []}/></Field>
          <Field label="Pekerjaan" wide><input className="input" value={form.task} placeholder="cth. Servis berkala, pembaruan firmware" onChange={e => setF('task', e.target.value)}/></Field>
          <Field label="Basis jadwal"><SearchSelect ariaLabel="Basis jadwal" value={form.basis} onChange={v => setF('basis', v)} options={PM_BASIS.map(b => ({ value: b, label: b }))}/></Field>
          <Field label="Interval"><input className="input" placeholder="cth. 90 hari" value={form.interval} onChange={e => setF('interval', e.target.value)}/></Field>
          <Field label="Terakhir dilakukan"><input className="input" type="date" value={form.last} max={today()} onChange={e => setF('last', e.target.value)}/></Field>
          <Field label="Jatuh tempo berikutnya"><input className="input" type="date" value={form.next} onChange={e => setF('next', e.target.value)}/></Field>
          <Field label="Pelaksana / vendor" wide><input className="input" value={form.vendor} onChange={e => setF('vendor', e.target.value)}/></Field>
          {form.module === 'Building' && (
            <label style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-200)' }}>
              <input className="input" type="checkbox" style={{ width: 'auto', flex: 'none' }} checked={!!form.blockIfOverdue} onChange={e => setF('blockIfOverdue', e.target.checked)}/> Blokir penggunaan/reservasi bila terlambat (lift, proteksi kebakaran)
            </label>
          )}
          <div style={{ gridColumn: '1 / -1', fontSize: 10.5, color: 'var(--text-300)', lineHeight: 1.5 }}>
            {form.next ? `Tiket dibuat otomatis pada ${fmtTgl(ticketDate(form))} (${H_MINUS} hari sebelum jatuh tempo)${daysUntil(form.next) != null && daysUntil(form.next) <= H_MINUS ? ', yaitu langsung saat jadwal ini disimpan' : ''}.` : `Tiket dibuat otomatis ${H_MINUS} hari sebelum jatuh tempo.`}
          </div>
        </Modal>
      )}

      {confirm && (
        <Modal title={`Hapus jadwal ${confirm.code}?`} saveLabel="Hapus" onClose={() => setConfirm(null)} onSave={remove} width={440}>
          <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--text-200)', lineHeight: 1.6 }}>
            Jadwal <b>{confirm.task}</b> untuk {confirm.asset} dihapus dan tidak lagi membuat tiket otomatis.{tickets[confirm.key] ? ` Tiket ${tickets[confirm.key].code} yang sudah dibuat tetap ada di Ticketing.` : ''}
          </div>
        </Modal>
      )}
    </div>
  )
}
