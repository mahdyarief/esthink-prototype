import { useState, useMemo, useEffect, useRef } from 'react'
import { Plus, Pencil, Trash2, Bell, Eye, Info, RotateCcw, Send, X, ChevronDown } from 'lucide-react'
import {
  EsthinkPage, SectionCard, Modal, ConfirmDialog, Field, Toggle, SearchInput,
  SeverityBadge, useToast, useMockLoad, TableSkeleton, EmptyState, ErrorState, InlineNotice,
} from './_shared'
import { useEsthinkRules, addRule, updateRule, removeRule, esthinkAccess, logEsthinkAudit } from '../../lib/esthinkAlerts'
import {
  DOMAINS, OPS_NUM, OPS_STATUS, INTERVALS, DAYS, DEFAULT_COOLDOWN, METRICS, metricByLabel, metricsForDomain,
  attrOf, metricName, outletsForDomain, placeOptions, targetLabel, conditionLabel, durationLabel, cooldownLabel,
  scheduleLabel, sameLevelConflict, supersededPlaces, previewRule, outsideSchedule, thresholdError,
  DEFAULT_NOTIF, unknownVars, renderTemplate,
} from '../../lib/esthinkMetrics'
import { Users } from '../../lib/api'

// PRD ESTHINK Alert & Actions v1.4 · bagian 10.
// Urutan field form: Domain → Metric → Atribut → Outlet → Zona / Service Point
// (disepakati 18 Nov 2026). Metric dipilih lebih dulu karena menentukan tempat
// mana yang punya data: pilihan Zona / Service Point hanya berisi tempat yang
// punya data metrik terpilih.
const SEVERITIES = [['critical', 'Critical'], ['warning', 'Warning'], ['info', 'Info']]
const SEV_COLOR = { critical: 'var(--down)', warning: 'var(--warn)', info: 'var(--info)' }
const CHANNEL_META = [
  ['in_app', 'In-app', true], ['email', 'Email', true],
  ['whatsapp', 'WhatsApp', false], ['sms', 'SMS', false], ['webhook', 'Webhook', false],
]
const PER_PAGE = 10
const TEST_LIMIT = 5
// Batas uji kirim: 5 kali per aturan per pengguna per jam (10.7).
const testLog = new Map()

const blankForm = () => ({
  name: '', domain: 'Both', metric: '', attr: null, outlets: [], place: '',
  operator: '', threshold: '', duration: '', schedMode: 'always', days: [1, 2, 3, 4, 5], from: '08:00', to: '20:00',
  interval: 1, severity: 'warning', cooldown: String(DEFAULT_COOLDOWN), channels: { in_app: true, email: false },
  notif: { ...DEFAULT_NOTIF }, template: '', confirm: false,
})
const formFromRule = (r) => ({
  name: r.name, domain: r.domain, metric: r.metric, attr: r.attr || null, outlets: r.outlets === 'all' ? 'all' : [...r.outlets],
  place: r.place?.zoneId ? (r.place.spId ? `${r.place.zoneId}|${r.place.spId}` : r.place.zoneId) : '',
  operator: r.operator, threshold: String(r.threshold), duration: r.duration ? String(r.duration) : '',
  schedMode: r.schedule?.mode || 'always', days: r.schedule?.days || [1, 2, 3, 4, 5], from: r.schedule?.from || '08:00', to: r.schedule?.to || '20:00',
  interval: r.interval || 1, severity: r.severity, cooldown: String(r.cooldown ?? DEFAULT_COOLDOWN),
  channels: { in_app: r.channels.includes('in_app'), email: r.channels.includes('email') },
  notif: r.notif || { ...DEFAULT_NOTIF }, template: r.template || '', confirm: false,
})
// Min Durasi kelipatan Interval cek; dibulatkan ke atas.
const roundedDuration = (f) => {
  const d = Number(f.duration) || 0, i = Number(f.interval) || 1
  return d > 0 && d % i ? Math.ceil(d / i) * i : d
}
const ruleFromForm = (f, base = {}) => {
  const [zoneId, spId] = (f.place || '').split('|')
  return {
    ...base, name: f.name.trim(), domain: f.domain, metric: f.metric, attr: f.attr || null,
    outlets: f.outlets, place: f.outlets !== 'all' && f.outlets.length === 1 && zoneId ? { zoneId, ...(spId ? { spId } : {}) } : null,
    operator: f.operator, threshold: String(f.threshold).trim().replace(',', '.'), duration: roundedDuration(f),
    schedule: f.schedMode === 'custom' ? { mode: 'custom', days: [...f.days].sort(), from: f.from, to: f.to } : { mode: 'always' },
    interval: Number(f.interval) || 1, severity: f.severity, cooldown: f.cooldown === '' ? DEFAULT_COOLDOWN : Number(f.cooldown),
    channels: Object.entries(f.channels).filter(([, v]) => v).map(([k]) => k),
    notif: f.notif, template: f.template, enabled: base.enabled ?? true,
  }
}

export default function AlertRules({ user, tenantId }) {
  const { loading, error, ready, reload } = useMockLoad('ok')
  const rules = useEsthinkRules()
  const access = esthinkAccess(user)
  const canManage = access.rules === 'manage'
  const scope = access.outlets
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [modal, setModal] = useState(null)     // { mode:'create'|'edit'|'view', id, version, enabled, form }
  const [errors, setErrors] = useState({})
  const [domainMsg, setDomainMsg] = useState('')
  const [showUnsup, setShowUnsup] = useState(false)
  const [delId, setDelId] = useState(null)
  const [test, setTest] = useState(null)        // dialog Test Alert
  const { show, node } = useToast()

  const filtered = useMemo(() => {
    const k = q.trim().toLowerCase()
    return rules.filter(r => !k || [r.id, r.name, r.metric].some(x => String(x).toLowerCase().includes(k)))
  }, [rules, q])
  useEffect(() => { setPage(1) }, [q])
  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const pageRows = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  const openCreate = () => { setErrors({}); setDomainMsg(''); setShowUnsup(false); setModal({ mode: 'create', id: null, form: blankForm() }) }
  const openExisting = (r) => {
    setErrors({}); setDomainMsg(''); setShowUnsup(false)
    setModal({ mode: canManage ? 'edit' : 'view', id: r.id, version: r.version, enabled: r.enabled, form: formFromRule(r) })
  }
  const closeModal = () => setModal(null)
  // Setiap perubahan isian menghapus centang Konfirmasi dampak (10.6).
  const setForm = (patch) => setModal(m => ({ ...m, form: { ...m.form, ...patch, confirm: patch.confirm ?? false } }))

  // ── Ketergantungan antar-field ────────────────────────────────────────────
  const f = modal?.form
  const metricDef = f ? metricByLabel(f.metric) : null
  const attrDef = attrOf(metricDef, f?.attr)
  const outletChoices = f ? outletsForDomain(f.domain, scope) : []
  const singleOutlet = f && f.outlets !== 'all' && f.outlets.length === 1 ? f.outlets[0] : null
  const placeOpts = singleOutlet && f.metric ? placeOptions(singleOutlet, f.metric) : []

  const changeDomain = (d) => {
    const okMetric = metricsForDomain(d).some(m => m.label === f.metric)
    const allowed = outletsForDomain(d, scope).map(o => o.id)
    const outlets = f.outlets === 'all' ? 'all' : f.outlets.filter(id => allowed.includes(id))
    const cleared = (!okMetric && f.metric) || (f.outlets !== 'all' && outlets.length !== f.outlets.length)
    setDomainMsg(cleared ? `Metric dan Outlet yang tidak sesuai Domain ${d} dikosongkan.` : '')
    setForm({ domain: d, ...(okMetric ? {} : { metric: '', attr: null, operator: '', threshold: '' }), outlets,
      ...(outlets === 'all' || outlets.length !== 1 ? { place: '' } : {}) })
  }
  const changeMetric = (label) => {
    const m = metricByLabel(label)
    const a = m?.attrs?.[0]
    setForm({ metric: label, attr: a?.key ?? null, operator: '', threshold: '', place: '' })
  }
  const changeAttr = (key) => {
    const prev = attrDef?.type, next = attrOf(metricDef, key)?.type
    setForm({ attr: key, ...(prev !== next ? { operator: '', threshold: '' } : {}) })
  }
  const toggleOutlet = (id) => {
    const cur = f.outlets === 'all' ? [] : f.outlets
    const outlets = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]
    setForm({ outlets, ...(outlets.length !== 1 ? { place: '' } : {}) })
  }

  const draft = f ? ruleFromForm(f, { id: modal.id }) : null
  const preview = useMemo(() => draft ? previewRule(draft, rules, scope) : null, [JSON.stringify(draft), rules])
  const durRounded = f && Number(f.duration) > 0 && Number(f.duration) % (Number(f.interval) || 1) !== 0

  // ── Simpan ────────────────────────────────────────────────────────────────
  const validate = () => {
    const name = f.name.trim(); const errs = {}
    if (!name) errs.name = 'Nama rule wajib diisi'
    else if (name.length < 3 || name.length > 80) errs.name = 'Nama rule 3–80 karakter'
    else if (rules.some(r => r.id !== modal.id && r.name.toLowerCase() === name.toLowerCase())) errs.name = 'Nama rule sudah dipakai'
    if (!f.metric) errs.metric = 'Pilih metric'
    if (!f.operator) errs.operator = 'Pilih operator'
    if (String(f.threshold).trim() === '') errs.threshold = 'Threshold wajib diisi'
    else { const te = thresholdError(f.metric, f.attr, f.threshold); if (te) errs.threshold = te }
    if (f.outlets !== 'all' && !f.outlets.length) errs.outlets = 'Pilih minimal satu outlet'
    if (f.schedMode === 'custom' && (!f.days.length || !f.from || !f.to)) errs.schedule = 'Pilih minimal satu hari dan rentang jam'
    if (!f.channels.in_app && !f.channels.email) errs.channels = 'Pilih minimal satu channel notifikasi'
    const bad = unknownVars(f.notif.title, f.notif.subject, f.notif.body)
    if (bad.length) errs.notif = `Variabel {${bad[0]}} tidak dikenal`
    if (!Object.keys(errs).length) {
      const c = sameLevelConflict({ ...draft, enabled: true }, rules)
      if (c) errs.conflict = `Sudah ada aturan ${SEVERITIES.find(s => s[0] === c.severity)[1]} untuk ${metricName(c.metric, c.attr)} di tingkat yang sama yang mencakup ${targetLabel(draft)} (${c.id}). Ubah aturan itu, atau pilih target yang lebih spesifik.`
    }
    return errs
  }
  const save = () => {
    const errs = validate()
    setErrors(errs)
    if (Object.keys(errs).length) return
    if (modal.mode === 'create') {
      const n = Math.max(0, ...rules.map(r => Number(r.id.split('-')[1]) || 0)) + 1
      const id = `RULE-${String(n).padStart(2, '0')}`
      addRule({ ...ruleFromForm(f), id, enabled: true, version: 1 })
      logEsthinkAudit(user, 'Alert rule created', id, `Rule "${f.name.trim()}" dibuat`)
      show('Rule baru dibuat')
    } else {
      const v = (modal.version || 1) + 1
      updateRule(modal.id, { ...ruleFromForm(f, { enabled: modal.enabled }), version: v })
      logEsthinkAudit(user, 'Alert rule updated', modal.id, `Rule "${f.name.trim()}" diperbarui ke versi ${v}`)
      show('Rule diperbarui')
    }
    closeModal()
  }

  const toggleEnabled = (r) => {
    updateRule(r.id, { enabled: !r.enabled })
    logEsthinkAudit(user, r.enabled ? 'Alert rule disabled' : 'Alert rule enabled', r.id, `Rule "${r.name}"`)
    show(r.enabled ? `Rule "${r.name}" dinonaktifkan` : `Rule "${r.name}" diaktifkan`)
  }
  const doDelete = () => {
    const r = rules.find(x => x.id === delId)
    removeRule(delId)
    logEsthinkAudit(user, 'Alert rule deleted', delId, `Rule "${r?.name}" dihapus`)
    setDelId(null)
    show(`Rule "${r?.name}" dihapus`)
  }

  // ── Contoh notifikasi (Preview & Test Alert) ──────────────────────────────
  const sampleVars = (outletName, opts = {}) => {
    const sevL = SEVERITIES.find(s => s[0] === f.severity)?.[1]
    const val = attrDef?.type === 'status' ? f.threshold : (Number(String(f.threshold).replace(',', '.')) || 0) + (opts.plusOne ? 1 : 0)
    return {
      kode_alert: opts.test ? 'ALT-TEST' : 'ALT-1042', nama_alert: f.name || '…', severity: sevL, metrik: f.metric, atribut: f.attr,
      nilai: String(val).replace('.', ','), satuan: attrDef?.unit === '%' ? '%' : attrDef?.unit, kondisi: conditionLabel(draft),
      durasi: durationLabel(roundedDuration(f)), outlet: outletName, zona_service_point: '—',
      waktu_mulai: new Date().toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short', year: 'numeric' }) + ' WIB',
      versi_aturan: `v${modal?.version || 1}`, rekomendasi: f.template, pengirim_uji: user?.name || 'Pengguna',
      kode_tiket: f.severity === 'critical' && !opts.test ? 'INC-019' : null, status_tiket: f.severity === 'critical' && !opts.test ? 'Baru' : null,
      petugas: f.severity === 'critical' && !opts.test ? 'Belum ditugaskan' : null,
    }
  }

  const ro = modal?.mode === 'view'
  const canTest = f && f.name.trim() && f.metric && f.operator && String(f.threshold).trim() !== '' && f.severity && (f.channels.in_app || f.channels.email)

  return (
    <EsthinkPage title="Alert Rules" subtitle="Rule per metric/outlet/zona/service point — threshold, jadwal, dan channel"
      actions={canManage && <button className="btn-sm" onClick={openCreate}><Plus size={13} /> Buat Rule</button>}>

      <div style={{ marginBottom: 14 }}>
        <InlineNotice tone="warn">
          <b>Suppression & cooldown mencegah alert flood.</b> Kanal WhatsApp/SMS belum tersedia — in-app & email adalah kanal utama.
        </InlineNotice>
      </div>

      <div className="fbar" style={{ gap: 10 }}>
        <SearchInput value={q} onChange={setQ} placeholder="Cari id, nama rule & metrik…" width={280} />
        <button className="btn-sm" onClick={() => setQ('')} disabled={!q}><RotateCcw size={12} /> Reset</button>
      </div>

      <SectionCard title="Daftar Rule" pad={false}
        actions={<span style={{ fontSize: 11.5, color: 'var(--text-300)' }}>{filtered.length} dari {rules.length} rule</span>}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 34 }}>#</th><th>Nama</th><th>Metric</th><th>Target</th><th>Kondisi</th><th>Min Durasi</th>
                <th>Jadwal</th><th>Severity</th><th>Cooldown</th><th>Channels</th><th>Domain</th><th>Aktif</th><th>Aksi</th>
              </tr>
            </thead>
            {loading && <TableSkeleton cols={13} rows={5} />}
            {error && <tbody><tr><td colSpan={13}><ErrorState onRetry={reload} /></td></tr></tbody>}
            {ready && (
              <tbody>
                {filtered.length === 0 && (
                  <tr><td colSpan={13}>
                    <EmptyState icon={Bell} title="Rule tidak ditemukan" hint={canManage ? 'Coba kata kunci lain, atau buat rule baru.' : 'Coba kata kunci lain.'}
                      action={canManage && <button className="btn-sm" onClick={openCreate}>+ Buat Rule</button>} />
                  </td></tr>
                )}
                {pageRows.map((r, i) => {
                  const sup = r.enabled ? supersededPlaces(r, rules, scope) : { places: [] }
                  const sch = scheduleLabel(r)
                  return (
                    <tr key={r.id}>
                      <td style={{ color: 'var(--text-300)' }}>{(page - 1) * PER_PAGE + i + 1}</td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-100)', fontSize: 12.5 }}>{r.name}</div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-300)' }}>{r.id}</div>
                        {sup.places.length > 0 && (
                          <div style={{ fontSize: 10, color: 'var(--text-300)', marginTop: 2 }}
                            title={sup.by.map(o => `${o.id} · ${o.name}`).join('\n')}>
                            Digantikan di {sup.places.length} tempat oleh aturan yang lebih spesifik
                          </div>
                        )}
                      </td>
                      <td style={{ fontSize: 12 }}>{metricName(r.metric, r.attr)}</td>
                      <td style={{ fontSize: 12 }}>{targetLabel(r)}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, whiteSpace: 'nowrap' }}>{conditionLabel(r)}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{durationLabel(r.duration)}</td>
                      <td style={{ fontSize: 11.5 }}>
                        <div>{sch.txt}</div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-300)' }}>{sch.interval}</div>
                      </td>
                      <td><SeverityBadge sev={r.severity} /></td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{cooldownLabel(r.cooldown)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: 130 }}>
                          {r.channels.map(c => (
                            <span key={c} style={{ fontSize: 9.5, padding: '2px 6px', borderRadius: 8, background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)', color: 'var(--text-300)' }}>
                              {CHANNEL_META.find(([k]) => k === c)?.[1] || c}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td style={{ fontSize: 12 }}>{r.domain}</td>
                      <td>
                        <div style={canManage ? undefined : { opacity: .55, pointerEvents: 'none' }} aria-disabled={!canManage}>
                          <Toggle checked={r.enabled} onChange={() => toggleEnabled(r)} />
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <button className="btn-sm-outline" onClick={() => openExisting(r)}>
                            {canManage ? <><Pencil size={12} /> Edit</> : <><Eye size={12} /> Lihat</>}
                          </button>
                          {canManage && (
                            <button className="btn-sm-ghost" aria-label={`Hapus ${r.name}`} onClick={() => setDelId(r.id)}><Trash2 size={13} style={{ color: 'var(--down)' }} /></button>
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
        {ready && filtered.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, padding: 12 }}>
            <button className="btn-sm-ghost" disabled={page === 1} onClick={() => setPage(p => p - 1)}>PREV</button>
            {Array.from({ length: pages }, (_, i) => i + 1).map(n => (
              <button key={n} className={`btn-sm${n === page ? '' : '-outline'}`} onClick={() => setPage(n)}>{n}</button>
            ))}
            <button className="btn-sm-ghost" disabled={page === pages} onClick={() => setPage(p => p + 1)}>NEXT</button>
          </div>
        )}
      </SectionCard>

      {/* ── Form Buat / Edit / Lihat Rule ─────────────────────────────────── */}
      <Modal open={!!modal} onClose={closeModal} width={720}
        title={modal?.mode === 'create' ? 'Buat Rule' : f?.name || 'Rule'}
        sub={modal?.id ? `${modal.id} · versi ${modal.version || 1}${ro ? ' · hanya baca' : ''}` : 'Target, kondisi, jadwal, dan channel notifikasi'}
        footer={ro
          ? <button className="btn-sm-outline" onClick={closeModal}>Tutup</button>
          : <>
              <button className="btn-sm-outline" onClick={closeModal}>Batal</button>
              <button className="btn-sm" onClick={save} disabled={!f?.confirm}
                title={!f?.confirm ? 'Centang Konfirmasi dampak di Preview Aturan' : undefined}><Plus size={13} /> Simpan Rule</button>
            </>}>
        {modal && (
          <fieldset disabled={ro} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
              <Field label="Nama Rule" required span={2} error={errors.name}>
                <input className="input" maxLength={80} value={f.name} onChange={e => setForm({ name: e.target.value })} placeholder="cth. Queue Overload" />
              </Field>

              {/* Domain → Metric → Atribut → Outlet → Zona / Service Point */}
              <Field label="Domain" required span={1} hint="Menentukan metric dan outlet yang bisa dipilih">
                <select className="select" value={f.domain} onChange={e => changeDomain(e.target.value)}>
                  {DOMAINS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </Field>
              <Field label="Metric" required span={1} error={errors.metric} hint={metricDef?.arti}>
                <select className="select" value={f.metric} onChange={e => changeMetric(e.target.value)}>
                  <option value="">Pilih metric…</option>
                  {metricsForDomain(f.domain).map(m => <option key={m.key} value={m.label}>{m.label}</option>)}
                </select>
              </Field>
              {domainMsg && <div style={{ gridColumn: 'span 2', marginTop: -6, marginBottom: 12 }}><InlineNotice tone="info" icon={Info}>{domainMsg}</InlineNotice></div>}
              {metricDef?.attrs?.length > 1 && (
                <Field label="Atribut" required span={2} hint="Operator dan satuan threshold mengikuti atribut">
                  <div style={{ display: 'flex', gap: 6 }}>
                    {metricDef.attrs.map(a => (
                      <button key={a.key} type="button" onClick={() => changeAttr(a.key)}
                        className={`btn-sm${f.attr === a.key ? '' : '-outline'}`}>{a.key}</button>
                    ))}
                  </div>
                </Field>
              )}

              <Field label="Outlet" required span={1} error={errors.outlets} hint={`Outlet ${f.domain === 'Both' || f.domain === 'Core' ? 'Retail & F&B' : `ber-Domain ${f.domain}`} dalam cakupan Anda`}>
                <OutletDropdown value={f.outlets} options={outletChoices} disabled={ro}
                  onAll={on => setForm({ outlets: on ? 'all' : [], place: '' })} onToggle={toggleOutlet} />
              </Field>
              <Field label="Zona / Service Point" span={1}
                hint={!singleOutlet ? 'Untuk aturan per zona / service point, pilih satu outlet.'
                  : !f.metric ? 'Pilih Metric dulu — hanya tempat yang punya data metric tampil.'
                  : metricDef?.guard === 'outlet' ? 'Metric ini dihitung per outlet.' : 'Kosong = seluruh outlet'}>
                <select className="select" value={f.place} disabled={!singleOutlet || !f.metric || metricDef?.guard === 'outlet'}
                  onChange={e => setForm({ place: e.target.value })}>
                  <option value="">{singleOutlet ? 'Seluruh outlet' : 'Terkunci — berlaku untuk semua zona & service point'}</option>
                  {placeOpts.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </Field>

              <Field label="Operator" required span={1} error={errors.operator}>
                <select className="select" value={f.operator} onChange={e => setForm({ operator: e.target.value })} disabled={!attrDef}>
                  <option value="">Pilih…</option>
                  {(attrDef?.type === 'status' ? OPS_STATUS : OPS_NUM).map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </Field>
              <Field label={`Threshold${attrDef?.unit ? ` (${attrDef.unit})` : ''}`} required span={1} error={errors.threshold}
                hint={attrDef?.type === 'num' ? `Rentang: ${attrDef.min}${attrDef.max != null ? `–${attrDef.max}` : ' ke atas'}${attrDef.int ? ', bilangan bulat' : ''}` : undefined}>
                {attrDef?.type === 'status' ? (
                  <select className="select" value={f.threshold} onChange={e => setForm({ threshold: e.target.value })}>
                    <option value="">Pilih…</option>
                    {attrDef.options.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input className="input" inputMode="decimal" value={f.threshold} disabled={!attrDef}
                    onChange={e => setForm({ threshold: e.target.value })} placeholder={attrDef ? 'cth. 8' : 'Pilih metric dulu'} />
                )}
              </Field>

              <Field label="Min Durasi (menit)" span={1}
                hint={durRounded ? `Min Durasi dibulatkan menjadi ${roundedDuration(f)} menit mengikuti Interval cek` : 'Lama kondisi terpenuhi sebelum alert terpicu'}>
                <input className="input" type="number" min="0" value={f.duration} onChange={e => setForm({ duration: e.target.value })} placeholder="0" />
              </Field>
              <Field label="Interval cek" required span={1} hint="Seberapa sering kondisi dicek">
                <select className="select" value={f.interval} onChange={e => setForm({ interval: Number(e.target.value) })}>
                  {INTERVALS.map(n => <option key={n} value={n}>{n} menit</option>)}
                </select>
              </Field>

              <Field label="Schedule" required span={2} error={errors.schedule}>
                <div>
                <div style={{ display: 'flex', gap: 6, marginBottom: f.schedMode === 'custom' ? 8 : 0 }}>
                  {[['always', 'Selalu aktif'], ['custom', 'Kustom']].map(([k, l]) => (
                    <button key={k} type="button" className={`btn-sm${f.schedMode === k ? '' : '-outline'}`}
                      onClick={() => setForm({ schedMode: k })}>{l}</button>
                  ))}
                </div>
                {f.schedMode === 'custom' && (
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {DAYS.map(([n, l]) => (
                        <button key={n} type="button" aria-pressed={f.days.includes(n)}
                          className={`btn-sm${f.days.includes(n) ? '' : '-outline'}`} style={{ padding: '3px 8px' }}
                          onClick={() => setForm({ days: f.days.includes(n) ? f.days.filter(x => x !== n) : [...f.days, n] })}>{l}</button>
                      ))}
                    </div>
                    <input type="time" className="input" style={{ width: 110 }} value={f.from} onChange={e => setForm({ from: e.target.value })} aria-label="Jam mulai" />
                    <span style={{ color: 'var(--text-300)' }}>–</span>
                    <input type="time" className="input" style={{ width: 110 }} value={f.to} onChange={e => setForm({ to: e.target.value })} aria-label="Jam selesai" />
                    {f.from > f.to && <span style={{ fontSize: 11, color: 'var(--text-300)' }}>melewati tengah malam</span>}
                  </div>
                )}
                </div>
              </Field>

              <Field label="Severity" required span={1} hint={f.severity === 'critical' ? 'Alert Critical otomatis membuat tiket P0 di Ticketing.' : undefined}>
                <select className="select" value={f.severity} onChange={e => setForm({ severity: e.target.value })}>
                  {SEVERITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
              <Field label="Cooldown (menit)" span={1} hint="Jeda sebelum re-alert">
                <input className="input" type="number" min="0" value={f.cooldown} onChange={e => setForm({ cooldown: e.target.value })} />
              </Field>

              <Field label="Channel Notifikasi" required span={2} error={errors.channels} hint="Penerima ditentukan otomatis dari hak akses Inbox dan cakupan outlet">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', alignItems: 'center' }}>
                  {CHANNEL_META.map(([k, l, on]) => on ? (
                    <Toggle key={k} checked={!!f.channels[k]} label={l} onChange={v => setForm({ channels: { ...f.channels, [k]: v } })} />
                  ) : (
                    <span key={k} title="Belum tersedia" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, opacity: .5 }}>
                      <span style={{ pointerEvents: 'none' }} aria-disabled="true"><Toggle checked={false} label={l} onChange={() => {}} /></span>
                      <Info size={12} aria-label="Belum tersedia" />
                    </span>
                  ))}
                </div>
              </Field>

              <Field label="Template Notifikasi" span={2} error={errors.notif}
                hint={<>Variabel dalam kurung kurawal, mis. {'{outlet}'}, {'{nilai}'}, {'{kode_tiket}'}.{' '}
                  {!ro && <button type="button" className="btn-sm-ghost" style={{ padding: 0, fontSize: 11, textDecoration: 'underline' }}
                    onClick={() => setForm({ notif: { ...DEFAULT_NOTIF } })}>Kembalikan ke bawaan</button>}</>}>
                <div style={{ display: 'grid', gap: 6 }}>
                  <input className="input" value={f.notif.title} onChange={e => setForm({ notif: { ...f.notif, title: e.target.value } })} aria-label="Judul in-app" placeholder="Judul in-app" />
                  <input className="input" value={f.notif.subject} onChange={e => setForm({ notif: { ...f.notif, subject: e.target.value } })} aria-label="Subjek email" placeholder="Subjek email" />
                  <textarea rows={4} className="textarea" style={{ resize: 'vertical', fontFamily: 'var(--font-mono)', fontSize: 11.5 }} value={f.notif.body}
                    onChange={e => setForm({ notif: { ...f.notif, body: e.target.value } })} aria-label="Isi email" />
                </div>
              </Field>
              <Field label="Template Rekomendasi" span={2} hint="Ditampilkan di Detail alert dan disalin ke deskripsi tiket">
                <textarea rows={2} maxLength={500} className="textarea" style={{ resize: 'vertical' }} value={f.template}
                  onChange={e => setForm({ template: e.target.value })} placeholder="cth. Buka/tambah kapasitas layanan; konfirmasi staffing…" />
              </Field>
            </div>

            {/* ── Preview Aturan (10.6) ───────────────────────────────────── */}
            <div style={{ border: '1px solid var(--border-base)', borderRadius: 'var(--radius)', padding: '12px 14px', background: 'var(--bg-overlay)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span className="sect-lbl">Preview Aturan</span>
                {!ro && canManage && (
                  <button type="button" className="btn-sm-outline" style={{ marginLeft: 'auto' }} disabled={!canTest}
                    title={canTest ? undefined : 'Lengkapi Nama, Metric, Operator, Threshold, Severity, dan channel'}
                    onClick={() => setTest({ to: [user?.name || 'Pengguna'], add: '', channels: { ...f.channels }, outlet: (outletChoices[0] || {}).id, err: '' })}>
                    <Send size={12} /> Kirim Test Alert
                  </button>
                )}
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: 1.6, padding: '8px 10px', background: 'var(--bg-surface)', borderRadius: 6, border: '1px solid var(--border-dim)' }}>
                <span style={{ color: SEV_COLOR[f.severity] }}>● </span>
                IF <span style={{ color: 'var(--info)' }}>{f.metric ? metricName(f.metric, f.attr) : '…'}</span>{' '}
                <span style={{ color: '#EA580C' }}>{f.operator && f.threshold !== '' ? conditionLabel(draft) : '…'}</span>
                {' '}FOR {roundedDuration(f) ? `${roundedDuration(f)}m` : '0m'} ON {f.outlets === 'all' || f.outlets.length ? targetLabel(draft) : '…'}
                {' '}→ <b style={{ color: SEV_COLOR[f.severity] }}>{SEVERITIES.find(s => s[0] === f.severity)[1]} ALERT</b>
              </div>

              {!preview?.ready ? (
                <div style={{ fontSize: 12, color: 'var(--text-300)', marginTop: 8 }}>Lengkapi Metric, Operator, Threshold, dan Outlet untuk melihat preview.</div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--text-200)', marginTop: 8, display: 'grid', gap: 6 }}>
                  <div>
                    Terjangkau: <b>{preview.reach}</b> · Didukung: <b>{preview.supported}</b> · Tidak didukung:{' '}
                    <button type="button" className="btn-sm-ghost" style={{ padding: 0, fontWeight: 700, textDecoration: preview.unsupported.length ? 'underline' : 'none' }}
                      disabled={!preview.unsupported.length} onClick={() => setShowUnsup(v => !v)}>{preview.unsupported.length}</button>
                  </div>
                  {showUnsup && preview.unsupported.length > 0 && (
                    <div style={{ fontSize: 11.5, color: 'var(--text-300)', paddingLeft: 10 }}>
                      {preview.unsupported.map(p => <div key={p.key}>· {p.label}</div>)}
                    </div>
                  )}
                  {preview.replacedHere > 0 && <div style={{ color: 'var(--text-300)' }}>{preview.replacedHere} tempat memakai aturan yang lebih spesifik</div>}
                  {preview.replacing.map(x => <div key={x.rule.id} style={{ color: 'var(--text-300)' }}>Menggantikan {x.rule.id} · {x.rule.name} di {x.n} tempat</div>)}
                  {preview.supported === 0 ? (
                    <InlineNotice tone="down">Tidak ada tempat dalam target yang punya data {f.metric}. Aturan ini tidak akan pernah memicu alert.</InlineNotice>
                  ) : (
                    <div>Estimasi pemicu: <b>{preview.triggers.length} {preview.level} ({preview.pct}%)</b></div>
                  )}
                  <div style={{ fontSize: 11, color: 'var(--text-300)' }}>
                    Estimasi memakai observasi 15 menit terakhir dan mengabaikan durasi rule.
                    {outsideSchedule(draft) && ' Saat ini di luar jadwal aturan.'}
                    {preview.slow && ' Estimasi memakai nilai terakhir yang tersedia.'}
                  </div>
                  {preview.triggers.length > 0 && (
                    <div style={{ fontSize: 11.5 }}>
                      <div style={{ color: 'var(--text-300)', marginBottom: 2 }}>Contoh pemicu</div>
                      {preview.triggers.slice(0, 5).map(p => (
                        <div key={p.key} style={{ display: 'flex', gap: 8 }}>
                          <span style={{ flex: 1 }}>{p.label}</span>
                          <span style={{ fontFamily: 'var(--font-mono)' }}>{typeof p.value === 'number' ? String(p.value).replace('.', ',') : p.value}{preview.unit && typeof p.value === 'number' ? ` ${preview.unit}` : ''}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {preview.triggers.length > 20 && (
                    <InlineNotice tone="warn">Aturan ini akan langsung memicu lebih dari 20 alert dan masuk kondisi banjir. Pertimbangkan menaikkan threshold atau mempersempit target.</InlineNotice>
                  )}
                  {(() => {
                    const o = outletChoices[0]?.name || 'Outlet'
                    const v = sampleVars(o)
                    return (
                      <div style={{ fontSize: 11.5, border: '1px dashed var(--border-base)', borderRadius: 6, padding: '6px 9px', background: 'var(--bg-surface)' }}>
                        <div style={{ color: 'var(--text-300)', marginBottom: 2 }}>Contoh notifikasi</div>
                        <div><b>{renderTemplate(f.notif.title, v)}</b></div>
                        <div style={{ color: 'var(--text-300)' }}>Email: {renderTemplate(f.notif.subject, v, { upperSeverity: true })}</div>
                      </div>
                    )
                  })()}
                </div>
              )}

              {!ro && (
                <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 6, background: 'var(--warn-dim)', border: '1px solid rgba(245,158,11,.3)' }}>
                  <div style={{ fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>Konfirmasi dampak aturan sebelum menyimpan</div>
                  <label style={{ display: 'flex', gap: 7, alignItems: 'flex-start', fontSize: 12, cursor: 'pointer' }}>
                    <input type="checkbox" className="input" checked={f.confirm} disabled={!preview?.ready}
                      onChange={e => setModal(m => ({ ...m, form: { ...m.form, confirm: e.target.checked } }))} />
                    Saya mengonfirmasi penyimpanan rule dengan dampak yang ditampilkan di atas.
                  </label>
                </div>
              )}
              {errors.conflict && <div style={{ marginTop: 10 }}><InlineNotice tone="down">{errors.conflict}</InlineNotice></div>}
            </div>
          </fieldset>
        )}
      </Modal>

      {/* ── Test Alert (10.7) ───────────────────────────────────────────── */}
      <Modal open={!!test} onClose={() => setTest(null)} width={480} title="Kirim Test Alert"
        sub="Tidak muncul di Inbox, tidak membuat tiket, tidak dihitung cooldown maupun banjir"
        footer={<>
          <button className="btn-sm-outline" onClick={() => setTest(null)}>Batal</button>
          <button className="btn-sm" onClick={() => {
            if (!test.to.length) { setTest(t => ({ ...t, err: 'Tambahkan minimal satu penerima' })); return }
            const key = `${modal?.id || 'baru'}:${user?.name}`
            const now = Date.now()
            const recent = (testLog.get(key) || []).filter(t => now - t < 3600000)
            if (recent.length >= TEST_LIMIT) {
              const jam = new Date(recent[0] + 3600000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
              setTest(t => ({ ...t, err: `Batas uji kirim tercapai. Coba lagi pukul ${jam}.` })); return
            }
            testLog.set(key, [...recent, now])
            const ch = Object.entries(test.channels).filter(([, v]) => v).map(([k]) => k === 'in_app' ? 'In-app' : 'Email')
            logEsthinkAudit(user, 'Test alert sent', modal?.id || f.name, `Penerima: ${test.to.join(', ')} · ${ch.join(', ')}`)
            show(`Test alert dikirim ke ${test.to.length} penerima`)
            setTest(null)
          }}><Send size={12} /> Kirim</button>
        </>}>
        {test && <TestAlertBody test={test} setTest={setTest} tenantId={tenantId} outlets={outletChoices}
          preview={(() => {
            const o = outletChoices.find(x => x.id === test.outlet)?.name || 'Outlet'
            const v = sampleVars(o, { test: true, plusOne: true })
            return { title: `[TEST] ${renderTemplate(f.notif.title, v)}`, subject: `[TEST] ${f.name || '…'} — uji kirim notifikasi`, sender: user?.name || 'Pengguna' }
          })()} />}
      </Modal>

      <ConfirmDialog open={!!delId} danger title="Hapus Alert rule ?"
        body={<>Rule akan dihapus dan tidak lagi memicu alert baru. <b>Alert yang sudah tercatat sebelumnya tidak terpengaruh.</b> Apakah Anda yakin ingin menghapus ?</>}
        confirmLabel="Hapus" onCancel={() => setDelId(null)} onConfirm={doDelete} />
      {node}
    </EsthinkPage>
  )
}

/**
 * Dropdown Outlet (pilih banyak). Tertutup menampilkan ringkasan pilihan:
 * "Semua outlet", nama outlet bila satu, atau "{n} outlet". Terbuka berisi
 * opsi Semua outlet lalu daftar outlet sesuai Domain, masing-masing bercentang.
 */
function OutletDropdown({ value, options, onAll, onToggle, disabled }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const k = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k, true)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k, true) }
  }, [open])
  const all = value === 'all'
  const ringkas = all ? 'Semua outlet' : !value.length ? 'Pilih outlet…'
    : value.length === 1 ? (options.find(o => o.id === value[0])?.name || value[0]) : `${value.length} outlet`
  const item = { display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-start', textAlign: 'left', fontSize: 12.5, padding: '7px 10px', cursor: 'pointer' }
  // Kotak centang tidak boleh ikut lebar 100% dari gaya input global.
  const cb = { width: 15, height: 15, flex: '0 0 auto', margin: 0, padding: 0 }
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="btn-outline" style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', textAlign: 'left', cursor: 'pointer',
          color: !all && !value.length ? 'var(--text-300)' : 'var(--text-100)' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ringkas}</span>
        <ChevronDown size={14} style={{ flexShrink: 0, color: 'var(--text-300)' }} />
      </button>
      {open && (
        <div role="listbox" aria-multiselectable="true" style={{ position: 'absolute', zIndex: 50, top: 'calc(100% + 4px)', left: 0, right: 0,
          maxHeight: 240, overflowY: 'auto', background: 'var(--bg-surface)', border: '1px solid var(--border-base)',
          borderRadius: 'var(--radius)', boxShadow: 'var(--shadow-md)' }}>
          <label style={{ ...item, fontWeight: 600, borderBottom: '1px solid var(--border-dim)' }}>
            <input type="checkbox" className="input" style={cb} checked={all} onChange={e => onAll(e.target.checked)} /> Semua outlet
          </label>
          {options.map(o => (
            <label key={o.id} style={{ ...item, opacity: all ? .5 : 1 }}>
              <input type="checkbox" className="input" style={cb} disabled={all} checked={all || value.includes(o.id)} onChange={() => onToggle(o.id)} /> {o.name}
            </label>
          ))}
          {!options.length && <div style={{ ...item, color: 'var(--text-300)', cursor: 'default' }}>Tidak ada outlet untuk Domain ini</div>}
        </div>
      )}
    </div>
  )
}

function TestAlertBody({ test, setTest, tenantId, outlets, preview }) {
  const [users, setUsers] = useState([])
  useEffect(() => {
    if (!tenantId) return
    Users.list(tenantId).then(d => setUsers((d || []).filter(u => u.status !== 'inactive').map(u => u.name || u.email).filter(Boolean))).catch(() => {})
  }, [tenantId])
  const cand = users.filter(n => !test.to.includes(n) && test.add && n.toLowerCase().includes(test.add.toLowerCase())).slice(0, 6)
  return (
    <div>
      <Field label="Penerima · Tambahkan user" required error={test.err} hint="Maks. 10 penerima. Boleh di luar cakupan outlet karena memakai nilai contoh.">
        <div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
          {test.to.map(n => (
            <span key={n} className="badge badge-info" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {n}<button type="button" aria-label={`Hapus ${n}`} className="btn-sm-ghost" style={{ padding: 0, minHeight: 0 }}
                onClick={() => setTest(t => ({ ...t, to: t.to.filter(x => x !== n), err: '' }))}><X size={11} /></button>
            </span>
          ))}
        </div>
        <input className="input" value={test.add} disabled={test.to.length >= 10} placeholder="Cari nama atau email…"
          onChange={e => setTest(t => ({ ...t, add: e.target.value }))} />
        {cand.length > 0 && (
          <div style={{ border: '1px solid var(--border-dim)', borderRadius: 6, marginTop: 4 }}>
            {cand.map(n => (
              <button key={n} type="button" className="btn-sm-ghost" style={{ display: 'block', width: '100%', textAlign: 'left' }}
                onClick={() => setTest(t => ({ ...t, to: [...t.to, n], add: '', err: '' }))}>{n}</button>
            ))}
          </div>
        )}
        </div>
      </Field>
      <Field label="Channel">
        <div style={{ display: 'flex', gap: 18 }}>
          {['in_app', 'email'].map(k => (
            <Toggle key={k} checked={!!test.channels[k]} label={k === 'in_app' ? 'In-app' : 'Email'}
              onChange={v => setTest(t => ({ ...t, channels: { ...t.channels, [k]: v } }))} />
          ))}
        </div>
      </Field>
      <Field label="Outlet contoh" hint="Nilai contoh = threshold + 1 satuan">
        <select className="select" value={test.outlet || ''} onChange={e => setTest(t => ({ ...t, outlet: e.target.value }))}>
          {outlets.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </Field>
      <div style={{ fontSize: 11.5, border: '1px dashed var(--border-base)', borderRadius: 6, padding: '8px 10px', background: 'var(--bg-overlay)' }}>
        <div><b>{preview.title}</b></div>
        <div style={{ color: 'var(--text-300)' }}>Email: {preview.subject}</div>
        <div style={{ color: 'var(--text-300)', marginTop: 2 }}>Ini uji kirim dari {preview.sender}. Bukan alert sungguhan.</div>
      </div>
    </div>
  )
}
