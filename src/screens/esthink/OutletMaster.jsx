import { useState } from 'react'
import { Plus, Copy, Ban, Pencil, Building2, Lock, CheckCircle2, CalendarCheck, XCircle } from 'lucide-react'
import {
  EsthinkPage, SectionCard, KpiCard, Modal, Field, ConfirmDialog, useToast,
  useMockLoad, TableSkeleton, EmptyState, ErrorState, InlineNotice, QualityBadge,
  SearchInput, INPUT,
} from './_shared'
import {
  ORG, DOMAIN_PACK, OUTLETS, OUTLET_FORMATS, formatLabel, formatDomain,
  cohortOf, LICENSE,
} from '../../lib/esthinkData'
import { companyByName, outletQuota } from '../../lib/licenseMaster'
import { SITE_PACKS, packOf, loadSites } from '../../lib/esthinkSites'
import DomainSites from './DomainSites'
import { licenseOf } from '../../lib/licenseMaster'
import {
  loadBaselines, activeBaseline, setBaseline, evaluatePeriod, endOf, yesterday,
  fmtRange, baselineFmt, BASELINE_DAYS, MIN_ELIGIBLE_DAYS, MIN_VISITORS,
} from '../../lib/esthinkBaseline'

const TIMEZONES = ['WIB', 'WITA', 'WIT']
const STATUS_META = { active: ['badge-up', 'Active'], locked: ['badge-warn', '🔒 Locked'], setup: ['badge-info', 'Setup'] }
const CONFIRM_META = {
  duplicate:  { title: 'Duplikat konfigurasi outlet?', label: 'Duplikat',    danger: false },
  deactivate: { title: 'Nonaktifkan outlet?',          label: 'Nonaktifkan', danger: true  },
  activate:   { title: 'Aktifkan outlet?',             label: 'Aktifkan',    danger: false },
}
// Cohort tidak ada di form: nilainya diturunkan dari Format (FR-H02).
const emptyForm = {
  name: '', code: '', format: 'retail_store', city: '', province: '', tz: 'WIB',
  hours: '', capacity: '', targetPrimary: '', targetSecondary: '',
}

// Target internal (FR-H05) melekat pada outlet dan boleh berbeda antar outlet
// dalam cohort yang sama. Labelnya mengikuti KPI utama tiap domain.
const TARGET_LABEL = {
  retail: { primary: 'Target Conversion (%)', secondary: 'Target RPV (Rp rb)', step: '0.1',  ph1: 'cth. 15', ph2: 'cth. 45' },
  fnb:    { primary: 'Target Bill-Ratio',     secondary: 'Target RPOV (Rp rb)', step: '0.01', ph1: 'cth. 0,75', ph2: 'cth. 38' },
}
const numOrNull = v => (v === '' || v == null ? null : Number(v))

export default function OutletMaster({ onNavigate, tenantName }) {
  const { loading, error, ready, reload } = useMockLoad('ok')
  const [outlets, setOutlets] = useState(OUTLETS)
  // Domain Pack yang sedang dikelola. Retail & F&B memakai daftar outlet di bawah;
  // pack lain (Healthcare, Manufacturing, Building) memakai DomainSites.
  const [pack, setPack] = useState('retail')
  const [, bumpSites] = useState(0)
  const [q, setQ] = useState('')
  const [modal, setModal] = useState(null) // { mode:'create'|'edit', id? }
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [confirm, setConfirm] = useState(null) // { kind:'duplicate'|'deactivate', outlet }
  const { show, node } = useToast()
  // Baseline historis (PRD Benchmarking §6.9) — ditetapkan dari sini, hanya
  // dibaca di Benchmarking.
  const [baselines, setBaselines] = useState(loadBaselines)
  const [picked, setPicked] = useState([])          // id outlet tercentang
  const [blTargets, setBlTargets] = useState(null)  // outlet yang sedang ditetapkan baseline-nya
  // Outlet terkunci lisensi tidak bisa ditetapkan baseline-nya.
  const canBaseline = o => o.status !== 'locked'
  const togglePick = id => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))

  // Kuota outlet = bawaan paket ESTHINK + Outlet Add-on tenant (Company Master).
  // Terpakai DIHITUNG dari outlet aktif — outlet yang dinonaktifkan
  // mengembalikan slotnya. Tanpa langganan ESTHINK terdaftar, layar jatuh ke
  // angka contoh agar demo tetap utuh.
  const company = companyByName(tenantName)
  const oq      = outletQuota(company)
  const licNo   = licenseOf(company)?.licenseNo || null
  const quota = oq.licensed
    ? { used: outlets.filter(o => o.status === 'active').length, total: oq.total, free: oq.free, addon: oq.addon }
    : { ...LICENSE.quota }
  const quotaFull = quota.used >= quota.total
  const filtered = outlets.filter(o => !q.trim() || o.name.toLowerCase().includes(q.toLowerCase()) || o.code.toLowerCase().includes(q.toLowerCase()))

  const openCreate = () => { setForm(emptyForm); setErrors({}); setModal({ mode: 'create' }) }
  const openEdit = o => {
    setForm({
      ...o,
      capacity: String(o.capacity),
      targetPrimary: o.targetPrimary ?? '',
      targetSecondary: o.targetSecondary ?? '',
    })
    setErrors({}); setModal({ mode: 'edit', id: o.id })
  }

  const save = () => {
    const e = {}
    if (!form.name.trim()) e.name = 'Nama outlet wajib diisi'
    if (!form.code.trim()) e.code = 'Kode outlet wajib diisi'
    setErrors(e)
    if (Object.keys(e).length) return
    if (modal.mode === 'create') {
      if (quotaFull) return
      const id = `OUT-${String(outlets.length + 1).padStart(2, '0')}`
      const created = { ...form, id, code: form.code.toUpperCase(), capacity: Number(form.capacity) || 0,
        targetPrimary: numOrNull(form.targetPrimary), targetSecondary: numOrNull(form.targetSecondary),
        status: 'setup', quotaSource: 'addon', zones: 0, sources: 0, quality: 'insufficient', openedAt: new Date().toISOString().slice(0, 10) }
      setOutlets(list => [created, ...list])
      show('Outlet baru dibuat (status: Setup)')
    } else {
      setOutlets(list => list.map(o => (o.id === modal.id ? { ...o, ...form,
        code: form.code.toUpperCase(), capacity: Number(form.capacity) || 0,
        targetPrimary: numOrNull(form.targetPrimary), targetSecondary: numOrNull(form.targetSecondary) } : o)))
      show('Perubahan outlet tersimpan')
    }
    setModal(null)
  }

  // Kode Outlet dan Format dikunci setelah outlet keluar dari status Setup.
  // Kode dipakai sebagai kunci pencocokan import & pemetaan channel; Format
  // menentukan metodologi KPI, sehingga mengubahnya menghitung ulang seluruh
  // riwayat dengan rumus yang salah (Bill-Ratio jadi Conversion Rate).
  const editing = modal?.mode === 'edit' ? outlets.find(o => o.id === modal.id) : null
  const identityLocked = !!editing && editing.status !== 'setup'

  const runConfirm = () => {
    const { kind, outlet } = confirm
    if (kind === 'duplicate') {
      const id = `OUT-${String(outlets.length + 1).padStart(2, '0')}`
      const dup = { ...outlet, id, code: `${outlet.code}-CPY`, name: `${outlet.name} (Copy)`, status: 'setup', zones: 0, sources: 0, quality: 'insufficient' }
      setOutlets(list => [dup, ...list])
      show('Konfigurasi disalin — review sebelum publish')
    } else if (kind === 'activate') {
      // Gate yang sama dengan Tambah Outlet. Tanpa ini kuota bisa dilewati
      // lewat pintu belakang: nonaktifkan satu outlet, buat outlet baru dengan
      // slot yang bebas, lalu aktifkan lagi outlet yang tadi.
      if (quotaFull) { show('Aktivasi ditolak — kuota outlet penuh'); setConfirm(null); return }
      setOutlets(list => list.map(o => (o.id === outlet.id ? { ...o, status: 'active' } : o)))
      show(`${outlet.name} aktif — menempati 1 slot kuota`)
    } else {
      setOutlets(list => list.map(o => (o.id === outlet.id ? { ...o, status: 'locked' } : o)))
      show('Outlet dinonaktifkan (locked)')
    }
    setConfirm(null)
  }

  return (
    <EsthinkPage title="Site & Domain Pack" subtitle="Domain Pack yang aktif dan site di tiap domain: outlet, rumah sakit/klinik, plant, dan gedung"
      actions={pack === 'retail' ? <button className="btn-sm" onClick={openCreate}><Plus size={13}/> Tambah Outlet</button> : null}>

      <div className="card px-[15px] py-[15px]" style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 10.5, color: 'var(--text-300)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Organisasi</div>
            <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--text-100)' }}>{ORG.name}</div>
          </div>
          <div>
            <div style={{ fontSize: 10.5, color: 'var(--text-300)', textTransform: 'uppercase', letterSpacing: '.06em' }}>Domain Pack aktif</div>
            <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--text-100)' }}>{SITE_PACKS.filter(p => p.status === 'active').length} dari {SITE_PACKS.length}</div>
          </div>
        </div>
        <button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-license')}><Lock size={13}/> Kelola Lisensi</button>
      </div>

      {/* Pilih Domain Pack: menentukan jenis site yang dikelola di bawahnya. */}
      <div role="group" aria-label="Domain Pack" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, marginBottom: 16 }}>
        {SITE_PACKS.map(p => {
          const on = pack === p.key
          const n = p.key === 'retail' ? outlets.length : loadSites().filter(x => x.pack === p.key).length
          return (
            <button key={p.key} type="button" aria-pressed={on} onClick={() => setPack(p.key)} className="card px-[14px] py-[12px]" style={{ textAlign: 'left', cursor: 'pointer', border: on ? '2px solid var(--cyan)' : '1px solid var(--border-base)', background: on ? 'rgba(99,102,241,.06)' : undefined }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-100)' }}>{p.name}</span>
                <span className={`badge ${p.status === 'active' ? 'badge-up' : 'badge-warn'}`}>{p.status === 'active' ? 'Active' : 'Locked'}</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-300)', margin: '3px 0 6px' }}>{p.desc}</div>
              <div style={{ fontSize: 12, color: 'var(--text-200)' }}><b style={{ fontFamily: 'var(--font-mono)' }}>{n}</b> {p.plural} <span style={{ color: 'var(--text-300)', fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>· {p.version}</span></div>
            </button>
          )
        })}
      </div>

      {pack !== 'retail' ? <DomainSites key={pack} pack={packOf(pack)} onNavigate={onNavigate} onChanged={() => bumpSites(n => n + 1)}/> : (<>

      <div className="g4 mb-4">
        <KpiCard label="Total Outlet" value={String(outlets.length)} tone="cyan" icon={Building2}/>
        <KpiCard label="Aktif" value={String(outlets.filter(o => o.status === 'active').length)} tone="up"/>
        <KpiCard label="Locked" value={String(outlets.filter(o => o.status === 'locked').length)} tone="down"/>
        <KpiCard label="Kuota Terpakai" value={`${quota.used}/${quota.total}`} tone={quotaFull ? 'down' : 'cyan'}
          sub={quotaFull
            ? <span style={{ color: 'var(--down)' }}>Penuh — perlu Add-on License</span>
            : <span style={{ color: 'var(--text-300)' }}>{quota.free} gratis Module License + {quota.addon} add-on</span>}/>
      </div>

      <SectionCard title="Daftar Outlet" sub={`${filtered.length} dari ${outlets.length} outlet`}
        actions={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button className="btn-sm-outline" disabled={!picked.length}
              title={picked.length ? undefined : 'Centang outlet untuk menetapkan baseline sekaligus'}
              onClick={() => setBlTargets(outlets.filter(o => picked.includes(o.id)))}>
              <CalendarCheck size={13}/> Tetapkan Baseline{picked.length ? ` (${picked.length})` : ''}
            </button>
            <SearchInput value={q} onChange={setQ} placeholder="Cari nama/kode outlet…"/>
          </div>
        } pad={false}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table dtable">
            <thead>
              <tr>
                <th style={{ width: 28 }}>
                  <input type="checkbox" aria-label="Pilih semua outlet"
                    checked={filtered.filter(canBaseline).length > 0 && filtered.filter(canBaseline).every(o => picked.includes(o.id))}
                    onChange={e => setPicked(e.target.checked ? filtered.filter(canBaseline).map(o => o.id) : [])} className="input" />
                </th>
                <th>Kode</th><th>Nama</th><th>Format</th><th>Domain</th><th>Kota</th><th>Cohort</th>
                <th>Jam</th><th>Kapasitas</th><th>Target</th><th>Baseline</th><th>Sumber Kuota</th><th>Quality</th><th>Status</th><th>Aksi</th>
              </tr>
            </thead>
            {loading && <TableSkeleton cols={15} rows={5}/>}
            {error && <tbody><tr><td colSpan={15}><ErrorState onRetry={reload}/></td></tr></tbody>}
            {ready && (
              <tbody>
                {filtered.length === 0 && <tr><td colSpan={15}><EmptyState title="Outlet tidak ditemukan" hint="Coba kata kunci lain, atau tambah outlet baru."/></td></tr>}
                {filtered.map(o => {
                  const domain = formatDomain(o.format)
                  const [scls, slabel] = STATUS_META[o.status] || ['badge-unknown', o.status]
                  const bl = activeBaseline(o.id, baselines)
                  return (
                    <tr key={o.id}>
                      <td>
                        <input type="checkbox" aria-label={`Pilih ${o.name}`} disabled={!canBaseline(o)}
                          title={canBaseline(o) ? undefined : 'Outlet terkunci lisensi'}
                          checked={picked.includes(o.id)} onChange={() => togglePick(o.id)} className="input" />
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-300)' }}>{o.code}</td>
                      <td style={{ fontWeight: 500, color: 'var(--text-100)', fontSize: 12.5 }}>{o.name}</td>
                      <td style={{ fontSize: 12 }}>{formatLabel(o.format)}</td>
                      <td><span className={`badge ${domain === 'retail' ? 'badge-cyan' : 'badge-info'}`}>{domain === 'retail' ? 'Retail' : 'F&B'}</span></td>
                      <td style={{ fontSize: 12, color: 'var(--text-200)' }}>{o.city}</td>
                      <td style={{ fontSize: 11.5, color: 'var(--text-300)' }}>{cohortOf(o.format)}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{o.hours}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{o.capacity}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: o.targetPrimary == null ? 'var(--text-300)' : 'var(--text-200)' }}>
                        {o.targetPrimary == null ? '—' : (formatDomain(o.format) === 'retail' ? `${o.targetPrimary}%` : o.targetPrimary)}
                      </td>
                      <td style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
                        {bl ? (
                          <span title={`Versi ${bl.v} · ${fmtRange(bl.start, bl.end)} · ${bl.eligible}/${BASELINE_DAYS} hari layak`}>
                            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-200)' }}>{baselineFmt(o, bl.value)}</span>
                            <span style={{ color: 'var(--text-300)' }}> · v{bl.v}</span>
                          </span>
                        ) : <span style={{ color: 'var(--text-300)' }}>Belum ditetapkan</span>}
                      </td>
                      <td style={{ fontSize: 11 }}>{o.quotaSource === 'free' ? 'Gratis' : 'Add-on'}</td>
                      <td><QualityBadge level={o.quality} small/></td>
                      <td><span className={`badge ${scls}`}>{slabel}</span></td>
                      <td onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button className="btn-sm-ghost" aria-label={`Edit ${o.name}`} onClick={() => openEdit(o)}><Pencil size={12}/></button>
                          <button className="btn-sm-ghost" aria-label={`Duplikat ${o.name}`} onClick={() => setConfirm({ kind: 'duplicate', outlet: o })}><Copy size={12}/></button>
                          <button className="btn-sm-ghost" aria-label={`Tetapkan baseline ${o.name}`} disabled={!canBaseline(o)}
                            title={canBaseline(o) ? (bl ? 'Ganti baseline' : 'Tetapkan baseline') : 'Outlet terkunci lisensi'}
                            onClick={() => setBlTargets([o])}><CalendarCheck size={12}/></button>
                          {o.status === 'active' ? (
                            <button className="btn-sm-ghost" style={{ color: 'var(--down)' }}
                              aria-label={`Nonaktifkan ${o.name}`} title="Nonaktifkan — slot kuota dikembalikan"
                              onClick={() => setConfirm({ kind: 'deactivate', outlet: o })}><Ban size={12}/></button>
                          ) : (
                            <button className="btn-sm-ghost" style={{ color: 'var(--up)' }}
                              aria-label={`Aktifkan ${o.name}`} title="Aktifkan — menempati 1 slot kuota"
                              onClick={() => setConfirm({ kind: 'activate', outlet: o })}><CheckCircle2 size={12}/></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            )}
          </table>
        </div>
      </SectionCard>
      </>)}

      <Modal open={!!modal} onClose={() => setModal(null)} width={640}
        title={modal?.mode === 'create' ? 'Tambah Outlet' : 'Edit Outlet'}
        sub={modal?.mode === 'create' ? 'Outlet baru dimulai dengan status Setup' : form.code}
        footer={<>
          <button className="btn-sm-outline" onClick={() => setModal(null)}>Batal</button>
          <button className="btn-sm" disabled={modal?.mode === 'create' && quotaFull} onClick={save}>Simpan</button>
        </>}>
        {modal?.mode === 'create' && quotaFull && (
          <div style={{ marginBottom: 16 }}>
            <InlineNotice tone="down">
              Kuota outlet penuh ({quota.used}/{quota.total}){licNo ? ` — lisensi ${licNo}` : ''}. Tambah Outlet Add-on License untuk membuat outlet baru.{' '}
              <button className="btn-sm-ghost" style={{ padding: '2px 6px', color: 'var(--down)', textDecoration: 'underline' }}
                onClick={() => { setModal(null); onNavigate?.('esthink-license') }}>Kelola Lisensi</button>
            </InlineNotice>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
          <Field label="Nama Outlet" required error={errors.name} span={1}>
            <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="input" />
          </Field>
          <Field label="Kode Outlet" required={!identityLocked} error={errors.code} span={1}
            hint={identityLocked ? 'terkunci — dipakai integrasi & import' : 'otomatis huruf kapital'}>
            {identityLocked ? (
              <div style={{ ...INPUT, display: 'flex', alignItems: 'center', color: 'var(--text-300)', fontFamily: 'var(--font-mono)' }}>
                {form.code}
              </div>
            ) : (
              <input value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} className="input" />
            )}
          </Field>
          <Field label="Format" span={1}
            hint={identityLocked ? 'terkunci — menentukan metodologi KPI' : undefined}>
            {identityLocked ? (
              <div style={{ ...INPUT, display: 'flex', alignItems: 'center', color: 'var(--text-300)' }}>
                {formatLabel(form.format)}
              </div>
            ) : (
            <select value={form.format} onChange={e => setForm(f => {
              // Pindah domain membuat target lama tak bermakna — Bill-Ratio 0,75
              // tidak boleh tertinggal di field yang kini berlabel Conversion %.
              const next = e.target.value
              const sameDomain = formatDomain(next) === formatDomain(f.format)
              return sameDomain
                ? { ...f, format: next }
                : { ...f, format: next, targetPrimary: '', targetSecondary: '' }
            })} className="select">
              {OUTLET_FORMATS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
            )}
          </Field>
          <Field label="Domain (otomatis)" span={1}>
            <div style={{ ...INPUT, display: 'flex', alignItems: 'center', color: 'var(--text-300)' }}>
              {formatDomain(form.format) === 'retail' ? 'Retail' : 'F&B'}
            </div>
          </Field>
          <Field label="Kota" span={1}><input value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} className="input" /></Field>
          <Field label="Provinsi" span={1}><input value={form.province} onChange={e => setForm({ ...form, province: e.target.value })} className="input" /></Field>
          <Field label="Timezone" span={1}>
            <select value={form.tz} onChange={e => setForm({ ...form, tz: e.target.value })} className="select">
              {TIMEZONES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Jam Operasional" span={1}><input placeholder="cth. 10:00–22:00" value={form.hours} onChange={e => setForm({ ...form, hours: e.target.value })} className="input" /></Field>
          <Field label="Kapasitas" span={1}><input type="number" value={form.capacity} onChange={e => setForm({ ...form, capacity: e.target.value })} className="input" /></Field>
          <Field label="Cohort (otomatis)" span={1} hint="FR-H02 — mengikuti Domain & Format">
            <div style={{ ...INPUT, display: 'flex', alignItems: 'center', color: 'var(--text-300)' }}>
              {cohortOf(form.format)}
            </div>
          </Field>
          {(() => {
            const L = TARGET_LABEL[formatDomain(form.format)]
            return (
              <>
                <Field label={L.primary} span={1} hint="FR-H05 — target internal outlet ini; boleh beda dari outlet sekohort">
                  <input type="number" step={L.step} placeholder={L.ph1}
                    value={form.targetPrimary} onChange={e => setForm({ ...form, targetPrimary: e.target.value })} className="input" />
                </Field>
                <Field label={L.secondary} span={1} hint="kosongkan bila belum ditetapkan">
                  <input type="number" placeholder={L.ph2}
                    value={form.targetSecondary} onChange={e => setForm({ ...form, targetSecondary: e.target.value })} className="input" />
                </Field>
              </>
            )
          })()}
        </div>
        {modal?.mode === 'edit' && editing && (() => {
          const hist = baselines[editing.id] || []
          const bl = hist[hist.length - 1]
          return (
            <div style={{ marginTop: 4, marginBottom: 14, padding: '12px 14px', border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <CalendarCheck size={13} style={{ color: 'var(--cyan)' }}/>
                <span style={{ flex: 1, fontSize: 12.5, fontWeight: 600, color: 'var(--text-100)' }}>Baseline Historis</span>
                <button className="btn-sm-outline" disabled={!canBaseline(editing)}
                  onClick={() => setBlTargets([editing])}>{bl ? 'Ganti Baseline' : 'Tetapkan Baseline'}</button>
              </div>
              {bl ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-200)', lineHeight: 1.7 }}>
                  <b style={{ fontFamily: 'var(--font-mono)' }}>{baselineFmt(editing, bl.value)}</b> · versi {bl.v} · {fmtRange(bl.start, bl.end)} ·{' '}
                  {bl.eligible}/{BASELINE_DAYS} hari layak · ditetapkan {bl.by}, {bl.at}
                  {hist.length > 1 && (
                    <div style={{ marginTop: 6, color: 'var(--text-300)' }}>
                      Riwayat: {hist.slice(0, -1).reverse().map(x => `v${x.v} ${fmtRange(x.start, x.end)} (${x.reason})`).join(' · ')}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ fontSize: 11.5, color: 'var(--text-300)', lineHeight: 1.6 }}>
                  Belum ditetapkan. Selama kosong, pembanding <b>Baseline historis</b> di Benchmarking tidak dapat dipilih untuk outlet ini.
                </div>
              )}
            </div>
          )
        })()}
        {modal?.mode === 'edit' && (
          <div style={{ marginTop: 6 }}>
            <InlineNotice tone="warn">
              Perubahan berlaku langsung dan <b>berlaku surut</b>. Tanggal berlaku (FR-A08) belum tersedia,
              sehingga mengubah Kapasitas, Jam Operasional, Timezone, atau Target internal ikut menghitung ulang
              metric periode sebelumnya.
            </InlineNotice>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!confirm}
        danger={CONFIRM_META[confirm?.kind]?.danger}
        title={CONFIRM_META[confirm?.kind]?.title}
        confirmLabel={CONFIRM_META[confirm?.kind]?.label}
        confirmDisabled={confirm?.kind === 'activate' && quotaFull}
        body={
          confirm?.kind === 'duplicate' ? 'Salin konfigurasi dari outlet seformat? Hasil dapat direview sebelum publish dan tercatat di audit log.'
          : confirm?.kind === 'deactivate' ? `Outlet "${confirm?.outlet?.name}" akan dikunci dan tidak lagi menerima data baru. Slot kuotanya dikembalikan. Tindakan ini tercatat di audit log.`
          : (
            <>
              <p style={{ margin: '0 0 10px' }}>
                Outlet "{confirm?.outlet?.name}" {confirm?.outlet?.status === 'setup' ? 'akan diaktifkan pertama kali' : 'akan kembali aktif'} dan
                mulai menerima data. Tindakan ini tercatat di audit log.
              </p>
              {quotaFull ? (
                <InlineNotice tone="down">
                  Kuota outlet penuh ({quota.used}/{quota.total}){licNo ? ` — lisensi ${licNo}` : ''}. Aktivasi menempati satu slot,
                  jadi harus menambah Outlet Add-on License dulu.{' '}
                  <button className="btn-sm-ghost" style={{ padding: '2px 6px', color: 'var(--down)', textDecoration: 'underline' }}
                    onClick={() => { setConfirm(null); onNavigate?.('esthink-license') }}>Kelola Lisensi</button>
                </InlineNotice>
              ) : (
                <InlineNotice tone="info">
                  Kuota terpakai menjadi <b>{quota.used + 1}/{quota.total}</b>.
                </InlineNotice>
              )}
              {confirm?.outlet?.status === 'setup' && !quotaFull && (
                <div style={{ marginTop: 10 }}>
                  <InlineNotice tone="warn">
                    Outlet ini belum melewati checklist <b>Implementation Readiness</b> (FR-L06). Mengaktifkan lebih awal berarti
                    KPI-nya berjalan sebelum sumber data tervalidasi.
                  </InlineNotice>
                </div>
              )}
            </>
          )
        }
        onCancel={() => setConfirm(null)} onConfirm={runConfirm}/>
      {blTargets && (
        <BaselineModal targets={blTargets} baselines={baselines}
          onClose={() => setBlTargets(null)}
          onApply={(passed, failed, start, reason) => {
            let all = baselines
            passed.forEach(o => { all = setBaseline(o, start, { reason }) })
            setBaselines(all)
            setBlTargets(null); setPicked([])
            show(`Baseline ditetapkan untuk ${passed.length} outlet${failed.length ? ` · ${failed.length} tidak memenuhi syarat` : ''}`,
              failed.length ? 'warn' : undefined)
          }}/>
      )}
      {node}
    </EsthinkPage>
  )
}

// ── Tetapkan Baseline ──────────────────────────────────────────────────────
// Admin memilih tanggal mulai; sistem menunjukkan hasil cek kelayakan tiap
// outlet SEBELUM tombol ditekan, lengkap dengan hari yang tidak layak dan
// sebabnya. Outlet yang lolos ditetapkan; yang gagal dilaporkan, tidak
// membatalkan outlet lain.
function BaselineModal({ targets, baselines, onClose, onApply }) {
  const [start, setStart] = useState(() => {
    const d = new Date(`${yesterday()}T00:00:00`); d.setDate(d.getDate() - (BASELINE_DAYS - 1))
    return d.toISOString().slice(0, 10)
  })
  const [reason, setReason] = useState('')
  const [open, setOpen] = useState(null)
  const results = targets.map(o => ({ outlet: o, ev: evaluatePeriod(o, start), had: !!activeBaseline(o.id, baselines) }))
  const passed = results.filter(r => r.ev.ok)
  const failed = results.filter(r => !r.ev.ok)
  const replacing = passed.some(r => r.had)
  const reasonMissing = replacing && !reason.trim()

  return (
    <Modal open onClose={onClose} width={640}
      title={targets.length === 1 ? `Tetapkan Baseline — ${targets[0].name}` : `Tetapkan Baseline — ${targets.length} outlet`}
      sub={`Periode ${BASELINE_DAYS} hari yang sudah selesai · minimal ${MIN_ELIGIBLE_DAYS} hari layak · total pengunjung ≥ ${MIN_VISITORS.toLocaleString('id-ID')}`}
      footer={<>
        <button className="btn-sm-outline" onClick={onClose}>Batal</button>
        <button className="btn-sm" disabled={!passed.length || reasonMissing}
          onClick={() => onApply(passed.map(r => r.outlet), failed.map(r => r.outlet), start, reason.trim())}>
          <CalendarCheck size={13}/> Tetapkan untuk {passed.length} outlet
        </button>
      </>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
        <Field label="Tanggal mulai" required span={1}>
          <input type="date" value={start} max={yesterday()} onChange={e => setStart(e.target.value)} className="input" />
        </Field>
        <Field label="Tanggal selesai (otomatis)" span={1}>
          <div style={{ ...INPUT, display: 'flex', alignItems: 'center', color: 'var(--text-300)' }}>{endOf(start)}</div>
        </Field>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
        {results.map(({ outlet, ev, had }) => {
          const bad = ev.days.filter(d => !d.ok)
          return (
            <div key={outlet.id} style={{ padding: '9px 12px', border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {ev.ok ? <CheckCircle2 size={14} style={{ color: 'var(--up)' }}/> : <XCircle size={14} style={{ color: 'var(--down)' }}/>}
                <span style={{ flex: 1, fontSize: 12.5, color: 'var(--text-100)', fontWeight: 500 }}>
                  {outlet.name}{had && <span style={{ fontSize: 10.5, color: 'var(--warn)', marginLeft: 6 }}>menggantikan baseline lama</span>}
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: ev.ok ? 'var(--up)' : 'var(--down)' }}>
                  {ev.eligible}/{BASELINE_DAYS} hari layak
                </span>
                {bad.length > 0 && (
                  <button className="btn-sm-ghost" style={{ padding: '2px 6px', fontSize: 11 }}
                    onClick={() => setOpen(open === outlet.id ? null : outlet.id)}>
                    {open === outlet.id ? 'Tutup' : `${bad.length} hari tidak layak`}
                  </button>
                )}
              </div>
              {!ev.ok && (
                <div style={{ fontSize: 11, color: 'var(--down)', marginTop: 4, marginLeft: 22 }}>{ev.problems.join(' · ')}</div>
              )}
              {open === outlet.id && (
                <div style={{ marginTop: 6, marginLeft: 22, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 14px', fontSize: 11, color: 'var(--text-300)' }}>
                  {bad.map(d => <div key={d.date}><span style={{ fontFamily: 'var(--font-mono)' }}>{d.date}</span> — {d.reason}</div>)}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {replacing && (
        <Field label="Alasan penggantian" required error={reasonMissing ? 'Wajib diisi saat mengganti baseline' : undefined}>
          <input value={reason} onChange={e => setReason(e.target.value)}
            placeholder="cth. periode awal bertepatan dengan promo besar" className="input" />
        </Field>
      )}
      <InlineNotice tone="info">
        Hari layak = data kamera pintu masuk dengan cakupan ≥ 95% <b>dan</b> batch POS hari itu sudah diterapkan.
        Baseline yang ditetapkan <b>tidak berubah</b> walau berkas POS lama diunggah ulang; baseline lama tetap
        tersimpan sebagai riwayat. Penetapan hanya oleh Org Admin dan tercatat di Audit Log.
      </InlineNotice>
    </Modal>
  )
}
