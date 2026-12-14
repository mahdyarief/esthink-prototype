import { useEffect, useMemo, useState } from 'react'
import { Pencil, Copy, Share2, CalendarClock, FileDown, Printer, Sparkles, ArrowLeft, LayoutDashboard, Users, MousePointerClick, X, Plus, MonitorPlay, RefreshCw, Pin, PinOff } from 'lucide-react'
import { EsthinkPage, Modal, Field, InlineNotice, useToast, EmptyState } from '../_shared'
import { StepBar, Pill } from './_ui'
import { useStudio, DEFAULT_RANGE } from './biStore'
import { VisualCard, Slicers, autoTitle } from './BiBuilder'
import { BI_DIMS, BI_DOMAINS, runQuery, dimLabel, insightFor, uid, fieldsOf, dashDomain } from '../../../lib/biStudio'
import { measureOf, cmp } from './BiVisual'

const ROLES = ['Organization Admin', 'Outlet Manager', 'Operations', 'Commercial', 'CX Manager', 'Executive Viewer']
const dimName = id => BI_DIMS.find(d => d.id === id)?.label || id
const baseDomain = dashDomain

// Langkah 4: Dashboard — galeri, tampilan baca, bagikan, jadwal, ekspor, mode layar.
export default function BiDashboards({ onNavigate, navParams }) {
  const [st, update] = useStudio()
  const [openId, setOpenId] = useState(navParams?.open || null)
  const [domain, setDomain] = useState('Semua')
  useEffect(() => { if (navParams?.open) setOpenId(navParams.open) }, [navParams])
  const { show, node } = useToast()
  const dash = st.dashboards.find(d => d.id === openId)
  const dup = d => {
    const c = { ...JSON.parse(JSON.stringify(d)), id: uid('dash'), name: `${d.name} (salinan)`, kind: 'custom', owner: 'Citra Lestari', updated: '25 Nov 2026' }
    update(s => ({ ...s, dashboards: [...s.dashboards, c] })); show('Salinan dibuat · bisa diubah bebas tanpa mengganggu template'); return c
  }
  if (dash) return <Viewer key={dash.id} dash={dash} st={st} update={update} onBack={() => setOpenId(null)} onNavigate={onNavigate} show={show} node={node} dup={dup}/>

  const count = x => st.dashboards.filter(d => x === 'Semua' || baseDomain(d) === x).length
  const list = st.dashboards.filter(d => domain === 'Semua' || baseDomain(d) === domain)
  return (
    <EsthinkPage title="Dashboard" domain="Analytics Studio · Langkah 4"
      subtitle="Template domain dari Estrada dan dashboard buatan tim. Template bisa disalin lalu diubah sendiri; isinya tetap dibatasi site yang ditugaskan ke tiap user."
      actions={<button className="btn-sm" onClick={() => onNavigate?.('esthink-bi-builder', { newReport: true })}><Plus size={13}/> Report baru</button>}>
      <StepBar current={4} onNavigate={onNavigate}/>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }} role="group" aria-label="Filter domain">
        {['Semua', ...BI_DOMAINS].map(x => (
          <button key={x} className="btn-sm-ghost" aria-pressed={domain === x} onClick={() => setDomain(x)}
            style={{ border: '1px solid var(--border-base)', background: domain === x ? 'rgba(99,102,241,.12)' : undefined, color: domain === x ? '#4F46E5' : 'var(--text-200)', fontWeight: domain === x ? 700 : 500 }}>
            {x} <span style={{ color: 'var(--text-300)', fontWeight: 400 }}>{count(x)}</span>
          </button>))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12, marginBottom: 16 }}>
        {list.map(d => (
          <div key={d.id} className="card px-[14px] py-[14px]" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0 }}><LayoutDashboard size={16} style={{ color: 'var(--cyan)', flexShrink: 0 }}/><b style={{ fontSize: 13 }}>{d.name}</b></div>
              <Pill tone={d.kind === 'template' ? 'info' : 'neutral'}>{d.kind === 'template' ? 'Template' : d.status === 'Draf' ? 'Draf' : 'Buatan sendiri'}</Pill>
            </div>
            {d.pinned && d.status !== 'Draf' && <div><Pill tone="ok"><Pin size={10} style={{ verticalAlign: -1 }}/> Tampil di Intelligence › {baseDomain(d)}</Pill></div>}
            <Thumb d={d}/>
            <div style={{ fontSize: 11, color: 'var(--text-300)' }}>{d.domain} · {d.visuals.length} visual · {d.owner} · {d.updated}</div>
            <div style={{ fontSize: 11, color: 'var(--text-300)' }}><Users size={11}/> {d.share.roles.join(', ')}{d.schedule ? ` · Terjadwal ${d.schedule.freq.toLowerCase()}` : ''}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
              <button className="btn-sm" onClick={() => setOpenId(d.id)}>Buka</button>
              {d.kind === 'template'
                ? <button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-bi-builder', { open: dup(d).id })}><Copy size={12}/> Salin & ubah</button>
                : <button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-bi-builder', { open: d.id })}><Pencil size={12}/> Edit</button>}
            </div>
          </div>
        ))}
        {!list.length && <div style={{ fontSize: 12, color: 'var(--text-300)', padding: 16 }}>Belum ada dashboard untuk domain ini.</div>}
      </div>
      {node}
    </EsthinkPage>
  )
}

function Thumb({ d }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12,1fr)', gap: 3, background: 'var(--bg-overlay)', borderRadius: 6, padding: 6, height: 74, overflow: 'hidden' }}>
      {d.visuals.slice(0, 8).map(v => <div key={v.id} style={{ gridColumn: `span ${v.w}`, background: v.type === 'kpi' ? 'rgba(99,102,241,.25)' : v.type === 'text' ? 'rgba(100,116,139,.18)' : 'rgba(14,165,233,.2)', borderRadius: 3, height: v.h === 1 ? 14 : 26 }}/>)}
    </div>
  )
}

const INTERVALS = [[30, '30 detik'], [60, '1 menit'], [300, '5 menit']]

// Dashboard yang ditandai "Tampilkan di Intelligence" dibuka dari menu Intelligence
// (grup domainnya) lewat layar ini. Isinya sama dengan tampilan di Studio; yang
// berbeda hanya tombolnya, karena di sini orang datang untuk membaca, bukan menyusun.
export function PinnedDashboard({ onNavigate, navParams }) {
  const [st, update] = useStudio()
  const { show, node } = useToast()
  const dash = st.dashboards.find(d => d.id === navParams?.open && d.pinned && d.status !== 'Draf')
  if (!dash) return (
    <EsthinkPage title="Dashboard" domain="Intelligence" subtitle="Dashboard ini sudah tidak ditampilkan di Intelligence.">
      <EmptyState icon={LayoutDashboard} title="Dashboard tidak ditemukan" hint="Mungkin sudah dilepas dari Intelligence atau dikembalikan menjadi draf."
        action={<button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-bi-dash')}>Buka daftar dashboard di Studio</button>}/>
    </EsthinkPage>
  )
  return <Viewer key={dash.id} intel dash={dash} st={st} update={update} onBack={() => onNavigate?.('esthink-bi-dash', { open: dash.id })} onNavigate={onNavigate} show={show} node={node} dup={() => dash}/>
}

function Viewer({ dash, st, update, onBack, onNavigate, show, node, dup, intel }) {
  const ds = st.datasets.find(d => d.id === dash.dataset) || st.datasets[0]
  const F = useMemo(() => fieldsOf(ds, st.measures, st.calcs), [ds, st.measures, st.calcs])
  const [range, setRange] = useState(dash.range || ds.range || DEFAULT_RANGE)
  const [site, setSite] = useState('all')
  const [slicerVals, setSlicerVals] = useState({})
  const [cross, setCross] = useState(null)
  const [modal, setModal] = useState(null)
  const [tv, setTv] = useState(false)            // mode layar (display mode) untuk ruang kontrol
  const [every, setEvery] = useState(60)
  const [tick, setTick] = useState(() => new Date())
  useEffect(() => {
    if (!tv) return
    const t = setInterval(() => setTick(new Date()), every * 1000)
    const esc = e => { if (e.key === 'Escape') setTv(false) }
    window.addEventListener('keydown', esc)
    return () => { clearInterval(t); window.removeEventListener('keydown', esc) }
  }, [tv, every])
  const filters = useMemo(() => {
    const f = { ...slicerVals }
    if (site !== 'all') f[ds.siteDim] = [site]
    if (cross) f[cross.dim] = [cross.value]
    return f
  }, [slicerVals, site, cross, ds.siteDim])
  const ctx = { measureDefs: st.measures, calcDefs: st.calcs, filters, from: range.from, to: range.to }
  const save = p => update(s => ({ ...s, dashboards: s.dashboards.map(d => d.id === dash.id ? { ...d, ...p } : d) }))
  const dom = dashDomain(dash)
  const togglePin = () => {
    const next = !dash.pinned
    save({ pinned: next })
    show(next ? `Dashboard tampil di menu Intelligence › ${dom}` : 'Dashboard dilepas dari menu Intelligence')
    if (!next && intel) onNavigate?.('esthink-bi-dash', { open: dash.id })
  }
  const q = (dims, measures) => runQuery({ dims, measures, filters, from: range.from, to: range.to, measureDefs: st.measures, calcDefs: st.calcs })
  const flat = v => ['kpi', 'gauge'].includes(v.type)

  const summary = useMemo(() => dash.visuals.filter(v => !['table', 'text'].includes(v.type) && v.values.length).slice(0, 4).map(v => {
    const { rows } = q(flat(v) ? [] : [...v.axis], v.values)
    return insightFor({ ...v, legend: [] }, rows, st.measures, st.calcs)
  }).filter(Boolean), [dash, filters, range, st])   // eslint-disable-line react-hooks/exhaustive-deps
  const breached = dash.visuals.filter(v => v.alert && v.values.length).map(v => {
    const { rows } = q(flat(v) ? [] : v.axis.slice(0, 1), [v.values[0]])
    return { v, hit: rows.filter(r => cmp(r[v.values[0]], v.alert)) }
  }).filter(x => x.hit.length)

  const exportCsv = () => {
    const lines = []
    dash.visuals.filter(v => v.type !== 'text').forEach(v => {
      const dims = flat(v) ? [] : [...v.axis, ...v.legend]
      const { rows } = q(dims, v.values)
      lines.push(`"${v.title || autoTitle(v, st.measures, st.calcs)}"`)
      lines.push([...dims.map(dimName), ...v.values.map(id => measureOf(id, st.measures, st.calcs).label)].join(';'))
      rows.forEach(r => lines.push([...dims.map(d => dimLabel(d, r[d])), ...v.values.map(id => r[id] == null ? '' : String(Math.round(r[id] * 100) / 100).replace('.', ','))].join(';')))
      lines.push('')
    })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }))
    a.download = `${dash.name.replace(/[^\w]+/g, '-').toLowerCase()}-${range.from}_${range.to}.csv`; a.click()
    show('Data semua visual diekspor (CSV, bisa dibuka di Excel)')
  }
  const grid = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0,1fr))', gap: 10 }}>
      {dash.visuals.map(v => (
        <VisualCard key={v.id} v={v} ctx={ctx} readOnly onSelect={() => {}} onDropField={() => {}} cross={cross}
          onPick={(dim, value) => setCross(c => c && c.value === value ? null : { dim, value })} measureDefs={st.measures} calcDefs={st.calcs}/>
      ))}
    </div>
  )
  const crossTag = cross && <div style={{ marginBottom: 10 }}><span className="tag" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
    <MousePointerClick size={12}/> {dimName(cross.dim)} = {dimLabel(cross.dim, cross.value)}
    <button className="btn-sm-ghost" style={{ padding: 2 }} aria-label="Hapus filter" onClick={() => setCross(null)}><X size={11}/></button></span></div>

  // Mode layar: dashboard memenuhi layar tanpa menu, diperbarui otomatis. Untuk TV ruang kontrol / lobi.
  if (tv) return (
    <div role="dialog" aria-label={`Mode layar ${dash.name}`} style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'var(--bg-base, #f4f6fa)', overflow: 'auto', padding: '14px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        <MonitorPlay size={18} style={{ color: 'var(--cyan)' }}/>
        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-100)' }}>{dash.name}</div>
        <span style={{ fontSize: 12, color: 'var(--text-300)' }}>{site === 'all' ? `Semua ${dimName(ds.siteDim).toLowerCase()}` : site} · {range.from} – {range.to}</span>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-200)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <RefreshCw size={12}/> Diperbarui {tick.toLocaleTimeString('id-ID')} · tiap
          <select aria-label="Interval pembaruan" value={every} onChange={e => setEvery(+e.target.value)} className="select" style={{ width: 'auto', padding: '3px 6px' }}>{INTERVALS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select>
        </span>
        <button className="btn-sm-outline" onClick={() => setTv(false)}><X size={12}/> Keluar (Esc)</button>
      </div>
      {crossTag}
      {breached.length > 0 && <div className="card px-[12px] py-[8px]" style={{ marginBottom: 10, borderLeft: '3px solid var(--down)', fontSize: 12.5 }}>
        <b>Alert aktif:</b> {breached.map(({ v, hit }) => `${v.title || autoTitle(v, st.measures, st.calcs)} (${hit.length})`).join(' · ')}</div>}
      <div key={tick.getTime()}>{grid}</div>
    </div>
  )

  return (
    <EsthinkPage title={dash.name} domain={intel ? `Intelligence · ${dom}` : `Dashboard · ${dash.domain}`}
      subtitle={`${dash.owner} · diperbarui ${dash.updated} · dibagikan ke ${dash.share.roles.join(', ')}`}
      actions={intel ? <>
        <button className="btn-sm-outline" onClick={() => { setTick(new Date()); setTv(true) }} title="Tampilkan memenuhi layar dengan pembaruan otomatis"><MonitorPlay size={12}/> Mode layar</button>
        <button className="btn-sm-outline" onClick={exportCsv}><FileDown size={12}/> Excel</button>
        <button className="btn-sm-outline" onClick={() => window.print()}><Printer size={12}/> PDF</button>
        <button className="btn-sm-ghost" onClick={onBack} title="Edit, bagikan, atau jadwalkan di Analytics Studio"><Pencil size={12}/> Kelola di Studio</button>
        <button className="btn-sm-ghost" style={{ color: 'var(--down)' }} onClick={() => setModal('unpin')} title="Hilangkan dari menu Intelligence. Dashboard tetap ada di Analytics Studio."><PinOff size={12}/> Lepas dari Intelligence</button>
      </> : <>
        <button className="btn-sm-ghost" onClick={onBack}><ArrowLeft size={13}/> Semua dashboard</button>
        {dash.kind === 'template'
          ? <button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-bi-builder', { open: dup(dash).id })}><Copy size={12}/> Salin & ubah</button>
          : <button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-bi-builder', { open: dash.id })}><Pencil size={12}/> Edit</button>}
        <button className={`${dash.pinned ? 'btn-sm' : 'btn-sm-outline'}`} aria-pressed={!!dash.pinned} disabled={dash.status === 'Draf'} onClick={togglePin}
          title={dash.status === 'Draf' ? 'Publikasikan dulu supaya bisa ditampilkan di Intelligence' : dash.pinned ? `Sedang tampil di menu Intelligence › ${dom}. Klik untuk melepas.` : `Tampilkan sebagai menu di Intelligence › ${dom}`}>
          {dash.pinned ? <><PinOff size={12}/> Lepas dari Intelligence</> : <><Pin size={12}/> Tampilkan di Intelligence</>}</button>
        <button className="btn-sm-outline" onClick={() => { setTick(new Date()); setTv(true) }} title="Tampilkan memenuhi layar dengan pembaruan otomatis"><MonitorPlay size={12}/> Mode layar</button>
        <button className="btn-sm-outline" onClick={() => setModal('share')}><Share2 size={12}/> Bagikan</button>
        <button className="btn-sm-outline" onClick={() => setModal('schedule')}><CalendarClock size={12}/> Jadwalkan</button>
        <button className="btn-sm-outline" onClick={exportCsv}><FileDown size={12}/> Excel</button>
        <button className="btn-sm-outline" onClick={() => window.print()}><Printer size={12}/> PDF</button>
      </>}>
      <div className="card px-[10px] py-[10px]" style={{ marginBottom: 10, display: 'flex', gap: 10, alignItems: 'center' }}>
        <Slicers draft={dash} range={range} setRange={setRange} site={site} setSite={setSite} siteDim={ds.siteDim} dims={F.dims} slicerVals={slicerVals} setSlicerVals={setSlicerVals} readOnly/>
      </div>
      {crossTag}

      <div style={{ display: 'grid', gridTemplateColumns: breached.length ? '2fr 1fr' : '1fr', gap: 10, marginBottom: 10 }}>
        <div className="card px-[12px] py-[12px]" style={{ background: 'rgba(139,92,246,.06)' }}>
          <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 4 }}><Sparkles size={13} style={{ color: '#8B5CF6' }}/> AI Insight · ringkasan halaman</div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, lineHeight: 1.7, color: 'var(--text-200)' }}>{summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </div>
        {breached.length > 0 && (
          <div className="card px-[12px] py-[12px]" style={{ borderLeft: '3px solid var(--down)' }}>
            <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 4 }}>Alert aktif dari visual</div>
            {breached.map(({ v, hit }) => (
              <div key={v.id} style={{ fontSize: 11.5, marginBottom: 6 }}>
                <b>{v.title || autoTitle(v, st.measures, st.calcs)}</b>: {!flat(v) && v.axis[0] ? `${hit.length} ${dimName(v.axis[0]).toLowerCase()}` : 'nilai'} melewati {v.alert.op} {v.alert.value}
                {!flat(v) && v.axis[0] && <> ({hit.slice(0, 3).map(r => dimLabel(v.axis[0], r[v.axis[0]])).join(', ')}{hit.length > 3 ? '…' : ''})</>}
              </div>))}
            <button className="btn-sm-ghost" onClick={() => onNavigate?.('esthink-alerts')}>Buka Alert & Actions</button>
          </div>
        )}
      </div>

      {grid}

      <Modal open={modal === 'unpin'} title="Lepas dari menu Intelligence?" sub={dash.name} onClose={() => setModal(null)} width={460}
        footer={<>
          <button className="btn-sm-outline" onClick={() => setModal(null)}>Batal</button>
          <button className="btn-sm" onClick={() => { setModal(null); togglePin() }}><PinOff size={12}/> Lepas</button>
        </>}>
        <div style={{ fontSize: 12.5, color: 'var(--text-200)', lineHeight: 1.6 }}>
          Menu <b>{dash.name}</b> hilang dari Intelligence › {dom} untuk semua pengguna. Dashboard-nya tidak dihapus: tetap ada di Analytics Studio › Dashboard dan bisa ditampilkan lagi kapan saja.
        </div>
      </Modal>
      <ShareModal open={modal === 'share'} dash={dash} onClose={() => setModal(null)} onSave={roles => { save({ share: { roles } }); setModal(null); show('Akses dashboard diperbarui') }}/>
      <ScheduleModal open={modal === 'schedule'} dash={dash} onClose={() => setModal(null)}
        onSave={sc => { save({ schedule: sc }); setModal(null); show(sc ? `Dijadwalkan ${sc.freq.toLowerCase()} ${sc.time} ke ${sc.to.length} penerima` : 'Jadwal dihapus') }}/>
      {node}
    </EsthinkPage>
  )
}

function ShareModal({ open, dash, onClose, onSave }) {
  const [roles, setRoles] = useState(dash.share.roles)
  return (
    <Modal open={open} title="Bagikan dashboard" sub={dash.name} onClose={onClose} width={500}
      footer={<button className="btn-sm" disabled={!roles.length} onClick={() => onSave(roles)}>Simpan</button>}>
      <div style={{ fontSize: 12, color: 'var(--text-300)', marginBottom: 8 }}>Pilih role yang boleh melihat. Isi tetap dibatasi site yang ditugaskan ke tiap user.</div>
      {ROLES.map(r => (
        <label key={r} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 2px', borderBottom: '1px solid var(--border-dim)', fontSize: 12.5 }}>
          <input type="checkbox" checked={roles.includes(r)} disabled={r === 'Organization Admin'} onChange={e => setRoles(e.target.checked ? [...roles, r] : roles.filter(x => x !== r))} className="input" style={{ width: 'auto', flex: 'none' }} />{r}
        </label>))}
    </Modal>
  )
}

function ScheduleModal({ open, dash, onClose, onSave }) {
  const [sc, setSc] = useState(dash.schedule || { freq: 'Mingguan', day: 'Senin', time: '07:00', to: [] })
  const [email, setEmail] = useState('')
  return (
    <Modal open={open} title="Jadwalkan kiriman email" sub={dash.name} onClose={onClose} width={520}
      footer={<>{dash.schedule && <button className="btn-sm-ghost" onClick={() => onSave(null)}>Hapus jadwal</button>}
        <button className="btn-sm" disabled={!sc.to.length} onClick={() => onSave(sc)}>Simpan jadwal</button></>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 10px' }}>
        <Field label="Frekuensi" span={1}><select value={sc.freq} onChange={e => setSc({ ...sc, freq: e.target.value })} className="select">{['Harian', 'Mingguan', 'Bulanan'].map(x => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Hari" span={1}><select value={sc.day} disabled={sc.freq === 'Harian'} onChange={e => setSc({ ...sc, day: e.target.value })} className="select">{['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Tanggal 1'].map(x => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Jam" span={1}><input type="time" value={sc.time} onChange={e => setSc({ ...sc, time: e.target.value })} className="input" /></Field>
        <Field label="Penerima" span={3} hint="Hanya user tenant. Isi email mengikuti akses site tiap penerima.">
          <div style={{ display: 'flex', gap: 6 }}>
            <input value={email} placeholder="nama@perusahaan.co.id" onChange={e => setEmail(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && email.includes('@')) { setSc({ ...sc, to: [...sc.to, email] }); setEmail('') } }} className="input" />
            <button className="btn-sm-outline" disabled={!email.includes('@')} onClick={() => { setSc({ ...sc, to: [...sc.to, email] }); setEmail('') }}>Tambah</button>
          </div>
        </Field>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{sc.to.map(t => <span key={t} className="tag">{t} <button className="btn-sm-ghost" style={{ padding: 1 }} aria-label={`Hapus ${t}`} onClick={() => setSc({ ...sc, to: sc.to.filter(x => x !== t) })}><X size={10}/></button></span>)}</div>
      <InlineNotice tone="info">Email berisi PDF dashboard dan ringkasan AI Insight, dengan filter bawaan dashboard (rentang bawaan, semua site sesuai akses).</InlineNotice>
    </Modal>
  )
}
