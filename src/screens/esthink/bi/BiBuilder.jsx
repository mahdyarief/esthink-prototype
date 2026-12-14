import { useMemo, useState, useEffect } from 'react'
import {
  Hash, BarChart3, BarChartHorizontal, BarChartBig, LineChart, AreaChart, Combine, PieChart, ScatterChart, Table2, Grid3x3, Grid2x2,
  Gauge, Filter, Map as MapIcon, Type, GripVertical, ArrowDownToLine, CornerLeftUp,
  Plus, Search, Copy, Trash2, BellPlus, Sparkles, Save, Eye, X, MousePointerClick, Sigma,
} from 'lucide-react'
import { EsthinkPage, InlineNotice, useToast, Modal, Field } from '../_shared'
import { StepBar, FieldChip, Pill } from './_ui'
import { useStudio, DEFAULT_RANGE } from './biStore'
import BiVisual, { useVisualData, measureOf, H } from './BiVisual'
import { CalcModal } from './BiModel'
import { BI_DIMS, BI_VISUALS, BI_DRILL, distinctValues, dimLabel, uid, insightFor, fieldsOf, tablesOfMeasure, dashDomain } from '../../../lib/biStudio'

export const VIS_ICON = { kpi: Hash, bar: BarChart3, hbar: BarChartHorizontal, stacked: BarChartBig, line: LineChart, area: AreaChart, combo: Combine,
  donut: PieChart, scatter: ScatterChart, table: Table2, matrix: Grid3x3, heatmap: Grid2x2, gauge: Gauge, funnel: Filter, denah: MapIcon, text: Type }
const WELL_LABEL = { axis: 'Sumbu / Baris', legend: 'Legenda / Kolom', values: 'Nilai' }
const SMALL = ['kpi', 'text']
const dimName = id => BI_DIMS.find(d => d.id === id)?.label || id
const newVisual = (type = 'bar') => ({ id: uid('v'), type, title: '', axis: [], legend: [], values: [], w: type === 'kpi' ? 3 : type === 'text' ? 12 : type === 'gauge' ? 4 : 6, h: SMALL.includes(type) ? 1 : 2, filters: {}, sort: 'none', topN: 0, labels: false })
const blankReport = ds => ({ id: uid('dash'), name: 'Report baru', kind: 'custom', domain: ds?.domain || 'Retail & F&B', dataset: ds?.id || 'ds-kinerja', owner: 'Citra Lestari',
  updated: '25 Nov 2026', share: { roles: ['Organization Admin'] }, schedule: null, slicers: [ds?.siteDim || 'outlet', 'tanggal'], range: ds?.range, visuals: [] })
const clone = x => JSON.parse(JSON.stringify(x))

// Langkah 3: Report Builder — kanvas seret-lepas seperti Power BI / Tableau.
export default function BiBuilder({ onNavigate, navParams }) {
  const [st, update] = useStudio()
  const [draft, setDraft] = useState(() => {
    const src = navParams?.open && st.dashboards.find(d => d.id === navParams.open)
    return src ? clone(src) : (navParams?.newReport ? blankReport(st.datasets[0]) : clone(st.dashboards.find(d => d.kind === 'custom') || blankReport(st.datasets[0])))
  })
  const ds = st.datasets.find(d => d.id === draft.dataset) || st.datasets[0]
  const [sel, setSel] = useState(draft.visuals[0]?.id || null)
  const [q, setQ] = useState('')
  const [range, setRange] = useState(draft.range || ds.range || DEFAULT_RANGE)
  const [site, setSite] = useState('all')
  const [slicerVals, setSlicerVals] = useState({})
  const [cross, setCross] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [calcOpen, setCalcOpen] = useState(false)
  const [alertFor, setAlertFor] = useState(null)
  const [pub, setPub] = useState(null)   // dialog Publikasikan: { pin }
  const { show, node } = useToast()
  useEffect(() => { if (navParams?.newReport) { const b = blankReport(st.datasets[0]); setDraft(b); setSel(null); setRange(b.range || DEFAULT_RANGE); setSite('all'); setSlicerVals({}); setCross(null) } }, [navParams])   // eslint-disable-line react-hooks/exhaustive-deps

  const measureDefs = st.measures, calcDefs = st.calcs
  const F = useMemo(() => fieldsOf(ds, measureDefs, calcDefs), [ds, measureDefs, calcDefs])
  const filters = useMemo(() => {
    const f = { ...slicerVals }
    if (site !== 'all') f[ds.siteDim] = [site]
    if (cross) f[cross.dim] = [cross.value]
    return f
  }, [slicerVals, site, cross, ds.siteDim])
  const ctx = { measureDefs, calcDefs, filters, from: range.from, to: range.to }
  const selV = draft.visuals.find(v => v.id === sel)
  const setDraftX = fn => { setDraft(fn); setDirty(true) }
  const patchV = (id, p) => setDraftX(d => ({ ...d, visuals: d.visuals.map(v => v.id === id ? { ...v, ...(typeof p === 'function' ? p(v) : p) } : v) }))
  const typeDef = t => BI_VISUALS.find(x => x.id === t)
  const isDim = id => BI_DIMS.some(d => d.id === id)

  const changeDataset = id => {
    const next = st.datasets.find(d => d.id === id); if (!next) return
    setDraftX(d => ({ ...d, dataset: next.id, domain: next.domain || d.domain, slicers: [next.siteDim, 'tanggal'], range: next.range }))
    setRange(next.range || DEFAULT_RANGE); setSite('all'); setSlicerVals({}); setCross(null)
  }
  const addField = (vid, field, roleHint) => {
    const v = draft.visuals.find(x => x.id === vid); if (!v) return
    const role = roleHint || (isDim(field) ? 'dim' : 'measure')
    const td = typeDef(v.type)
    if (v.type === 'text') return show('Visual teks tidak memakai field. Pilih atau buat visual lain.')
    if (role === 'measure') {
      if (v.values.includes(field)) return
      patchV(vid, { values: [...v.values, field].slice(-Math.max(1, td.wells.values)) })
    } else {
      if (td.wells.axis && v.axis.length < td.wells.axis && !v.axis.includes(field)) patchV(vid, { axis: [...v.axis, field] })
      else if (td.wells.legend && !v.legend.length && !v.axis.includes(field)) patchV(vid, { legend: [field] })
      else if (td.wells.axis) patchV(vid, { axis: [...v.axis.slice(0, td.wells.axis - 1), field] })
    }
  }
  const dropToWell = (vid, well, field) => {
    const v = draft.visuals.find(x => x.id === vid); const max = typeDef(v.type).wells[well]
    if (!max) return
    if ((well === 'values') === isDim(field)) return show(well === 'values' ? 'Nilai hanya menerima ukuran' : 'Sumbu dan Legenda hanya menerima dimensi')
    patchV(vid, x => ({ [well]: [...x[well].filter(f => f !== field), field].slice(-max) }))
  }
  const addVisual = (type, field) => {
    const v = newVisual(type)
    if (field) { if (isDim(field)) { v.axis = [field] } else { v.values = [field]; if (type !== 'kpi') { v.type = 'kpi'; v.w = 3; v.h = 1 } } }
    setDraftX(d => ({ ...d, visuals: [...d.visuals, v] })); setSel(v.id)
  }
  const changeType = t => patchV(sel, v => {
    const w = typeDef(t).wells
    return { type: t, axis: v.axis.slice(0, w.axis), legend: v.legend.slice(0, w.legend), values: w.values ? v.values.slice(0, w.values) : [],
      w: t === 'kpi' ? 3 : SMALL.includes(v.type) ? 6 : v.w, h: SMALL.includes(t) ? 1 : SMALL.includes(v.type) ? 2 : v.h }
  })
  // Pindah visual: taruh `dragId` tepat sebelum `targetId` (atau ke akhir bila target kosong).
  const moveVisual = (dragId, targetId) => {
    if (dragId === targetId) return
    setDraftX(d => {
      const moving = d.visuals.find(v => v.id === dragId); if (!moving) return d
      const rest = d.visuals.filter(v => v.id !== dragId)
      const at = targetId ? rest.findIndex(v => v.id === targetId) : -1
      return { ...d, visuals: at < 0 ? [...rest, moving] : [...rest.slice(0, at), moving, ...rest.slice(at)] }
    })
  }
  // publish=true menerbitkan; `pin` menentukan apakah dashboard ikut tampil di menu Intelligence.
  const save = (publish, pin) => {
    const rec = { ...draft, range, updated: '25 Nov 2026', status: publish ? 'Terbit' : 'Draf', ...(publish ? { pinned: !!pin } : {}) }
    update(s => ({ ...s, dashboards: s.dashboards.some(d => d.id === rec.id) ? s.dashboards.map(d => d.id === rec.id ? rec : d) : [...s.dashboards, rec] }))
    setDraft(rec); setDirty(false); setPub(null)
    if (!publish) return show('Draf tersimpan')
    show(pin ? `"${rec.name}" dipublikasikan · tampil di menu Intelligence › ${dashDomain(rec)}` : `"${rec.name}" dipublikasikan · bisa dibuka di Analytics Studio › Dashboard`)
    onNavigate?.(pin ? 'esthink-pinned' : 'esthink-bi-dash', { open: rec.id })
  }

  const allFields = [...F.dims.map(d => ({ ...d, kind: d.kind })), ...F.measures.map(m => ({ ...m, kind: 'number' })), ...F.calcs.map(c => ({ ...c, kind: 'calc' }))]
  const shown = allFields.filter(f => f.label.toLowerCase().includes(q.toLowerCase()))
  const group = (title, list) => list.length > 0 && (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 10, letterSpacing: '.05em', color: 'var(--text-300)', fontWeight: 700, margin: '6px 4px' }}>{title} · {list.length}</div>
      {list.map(f => <FieldChip key={f.id} field={f} kind={f.kind} active={selV && [...selV.axis, ...selV.legend, ...selV.values].includes(f.id)}
        onAdd={() => sel && selV?.type !== 'text' ? addField(sel, f.id) : addVisual('bar', f.id)}/>)}
    </div>
  )

  return (
    <EsthinkPage title="Report Builder" domain="Analytics Studio · Langkah 3"
      subtitle="Seret field ke kanvas atau ke kotak Sumbu, Legenda, dan Nilai. Geser judul visual untuk memindahkannya, tarik sudut kanan bawah untuk mengubah ukurannya."
      actions={<>
        {dirty && <Pill tone="warn">Belum disimpan</Pill>}
        <button className="btn-sm-outline" onClick={() => save(false)}><Save size={13}/> Simpan draf</button>
        <button className="btn-sm" disabled={!draft.visuals.length} onClick={() => setPub({ pin: draft.pinned ?? true })}><Eye size={13}/> Publikasikan</button>
      </>}>
      <StepBar current={3} onNavigate={onNavigate}/>

      <div style={{ display: 'grid', gridTemplateColumns: '230px minmax(0,1fr) 290px', gap: 12, alignItems: 'start' }}>
        {/* ── Panel Data ── */}
        <aside className="card px-[10px] py-[10px]" style={{ position: 'sticky', top: 8, maxHeight: 'calc(100vh - 120px)', overflow: 'auto' }}>
          <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 4 }}>Data</div>
          <select aria-label="Model data" value={ds.id} disabled={draft.visuals.length > 0} onChange={e => changeDataset(e.target.value)}
            title={draft.visuals.length ? 'Kosongkan kanvas dulu untuk mengganti model data' : 'Model data yang dipakai report ini'} className="select" style={{ padding: '5px 8px', marginBottom: 4 }}>
            {st.datasets.map(d => <option key={d.id} value={d.id}>{d.domain ? `${d.domain} · ` : ''}{d.name}</option>)}
          </select>
          <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginBottom: 8 }}>v{ds.version} · {ds.tables.length} tabel{draft.visuals.length > 0 ? ' · model terkunci selama kanvas terisi' : ''}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-overlay)', borderRadius: 6, padding: '0 8px', marginBottom: 6 }}>
            <Search size={12} style={{ color: 'var(--text-300)' }}/><input aria-label="Cari field" value={q} onChange={e => setQ(e.target.value)} placeholder="Cari field…" style={{ border: 'none', background: 'transparent', padding: '6px 0', fontSize: 12, width: '100%', boxShadow: 'none' }} className="input" />
          </div>
          {group('DIMENSI', shown.filter(f => f.kind === 'text' || f.kind === 'date'))}
          {group('UKURAN', shown.filter(f => f.kind === 'number'))}
          {group('UKURAN HITUNG', shown.filter(f => f.kind === 'calc'))}
          <button className="btn-sm-ghost" style={{ width: '100%', justifyContent: 'center' }} onClick={() => setCalcOpen(true)}><Sigma size={12}/> Ukuran hitung baru</button>
        </aside>

        {/* ── Kanvas ── */}
        <main style={{ minWidth: 0 }}>
          <div className="card px-[10px] py-[10px]" style={{ marginBottom: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input aria-label="Nama report" value={draft.name} onChange={e => setDraftX(d => ({ ...d, name: e.target.value }))} className="input" style={{ width: 260, fontWeight: 700 }} />
            <Slicers draft={draft} setDraftX={setDraftX} range={range} setRange={r => { setRange(r); setDirty(true) }} site={site} setSite={setSite} siteDim={ds.siteDim} dims={F.dims} slicerVals={slicerVals} setSlicerVals={setSlicerVals}/>
          </div>
          {cross && (
            <div style={{ marginBottom: 10 }}><span className="tag" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              <MousePointerClick size={12}/> Difilter dari visual: {dimName(cross.dim)} = {dimLabel(cross.dim, cross.value)}
              <button className="btn-sm-ghost" style={{ padding: 2 }} aria-label="Hapus filter" onClick={() => setCross(null)}><X size={11}/></button></span></div>
          )}
          <div onDragOver={e => e.preventDefault()}
            onDrop={e => {
              if (e.target !== e.currentTarget) return
              const mv = e.dataTransfer.getData('text/bi-visual'); if (mv) return moveVisual(mv, null)
              const d = e.dataTransfer.getData('text/bi-field'); if (d) { const f = JSON.parse(d); addVisual(f.role === 'dim' ? 'bar' : 'kpi', f.id) }
            }}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0,1fr))', gap: 10, minHeight: 300, padding: 6, borderRadius: 10, border: '1px dashed var(--border-base)' }}>
            {draft.visuals.map(v => (
              <VisualCard key={v.id} v={v} ctx={ctx} selected={sel === v.id} onSelect={() => setSel(v.id)}
                onDropField={f => addField(v.id, f.id, f.role)} onPick={(dim, value) => setCross(c => c && c.value === value ? null : { dim, value })} cross={cross}
                onMove={moveVisual} onResize={p => patchV(v.id, p)}
                onDup={() => { const c = { ...clone(v), id: uid('v') }; setDraftX(d => ({ ...d, visuals: [...d.visuals, c] })); setSel(c.id) }}
                onDel={() => { setDraftX(d => ({ ...d, visuals: d.visuals.filter(x => x.id !== v.id) })); if (sel === v.id) setSel(null) }}
                onAlert={() => setAlertFor(v.id)} measureDefs={measureDefs} calcDefs={calcDefs}/>
            ))}
            <button onClick={() => { setSel(null); addVisual('bar') }} className="card px-[15px] py-[15px]" style={{ gridColumn: 'span 3', minHeight: 120, display: 'grid', placeItems: 'center', cursor: 'pointer', color: 'var(--text-300)', border: '1px dashed var(--border-base)' }}>
              <div style={{ textAlign: 'center', fontSize: 12 }}><Plus size={18}/><br/>Visual baru<br/><span style={{ fontSize: 10.5 }}>atau seret field ke area kosong</span></div>
            </button>
          </div>
        </main>

        {/* ── Panel Visualisasi ── */}
        <aside className="card px-[12px] py-[12px]" style={{ position: 'sticky', top: 8, maxHeight: 'calc(100vh - 120px)', overflow: 'auto' }}>
          {!selV ? (
            <div style={{ fontSize: 12, color: 'var(--text-300)', lineHeight: 1.6 }}>
              <div style={{ fontWeight: 700, color: 'var(--text-100)', marginBottom: 6 }}>Visualisasi</div>
              Pilih visual di kanvas untuk mengatur jenis, field, filter, format, dan alert-nya. Atau tambah visual baru:
              <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6 }}>
                {BI_VISUALS.map(t => { const I = VIS_ICON[t.id]; return <button key={t.id} className="btn-sm-ghost" title={`Tambah ${t.label}`} aria-label={`Tambah ${t.label}`} onClick={() => addVisual(t.id)} style={{ justifyContent: 'center', padding: 8 }}><I size={16}/></button> })}
              </div>
            </div>
          ) : (
            <VisualPanel v={selV} patch={p => patchV(selV.id, p)} changeType={changeType} dropToWell={(w, f) => dropToWell(selV.id, w, f)}
              measureDefs={measureDefs} calcDefs={calcDefs} dims={F.dims} onAlert={() => setAlertFor(selV.id)} onDone={() => setSel(null)}/>
          )}
        </aside>
      </div>

      {pub && (
        <Modal open title="Publikasikan dashboard" sub={draft.name} onClose={() => setPub(null)} width={520}
          footer={<>
            <button className="btn-sm-outline" onClick={() => setPub(null)}>Batal</button>
            <button className="btn-sm" onClick={() => save(true, pub.pin)}><Eye size={13}/> Publikasikan</button>
          </>}>
          <div style={{ fontSize: 12.5, color: 'var(--text-200)', lineHeight: 1.6, marginBottom: 12 }}>
            Dashboard yang dipublikasikan selalu tersimpan di <b>Analytics Studio › Dashboard</b>. Pilih apakah dashboard ini juga tampil sebagai menu di Intelligence.
          </div>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', border: '1px solid var(--border-base)', borderRadius: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={!!pub.pin} onChange={e => setPub({ pin: e.target.checked })} className="input" style={{ width: 'auto', flex: 'none', marginTop: 3 }} />
            <span style={{ fontSize: 12.5 }}>
              <b>Tampilkan di menu Intelligence › {dashDomain(draft)}</b>
              <div style={{ fontSize: 11.5, color: 'var(--text-300)', marginTop: 2 }}>Domain mengikuti model data yang dipakai ({ds.name}). Bisa dilepas kapan saja dari halaman dashboard di Studio.</div>
            </span>
          </label>
          <div style={{ marginTop: 12 }}><InlineNotice tone="info">Yang melihatnya tetap mengikuti pengaturan Bagikan (per role) dan akses site tiap user.</InlineNotice></div>
        </Modal>
      )}

      <CalcModal open={calcOpen} onClose={() => setCalcOpen(false)} options={[...F.measures, ...F.calcs]}
        onSave={c => { update(s => ({ ...s, calcs: [...s.calcs, c] })); setCalcOpen(false); show(`Ukuran "${c.label}" ditambahkan ke model`) }}/>
      <AlertModal v={draft.visuals.find(v => v.id === alertFor)} onClose={() => setAlertFor(null)} measureDefs={measureDefs} calcDefs={calcDefs} siteLabel={dimName(ds.siteDim)}
        onSave={a => { patchV(alertFor, { alert: a }); setAlertFor(null); show('Alert dibuat · tercatat di Alert Rules; Critical membuat tiket otomatis') }}
        onRemove={() => { patchV(alertFor, { alert: null }); setAlertFor(null) }}/>
      {node}
    </EsthinkPage>
  )
}

// Slicer halaman: lokasi utama model (outlet / RS / plant / gedung / unit bisnis), rentang tanggal, lalu slicer tambahan.
export function Slicers({ draft, setDraftX, range, setRange, site, setSite, siteDim, dims, slicerVals, setSlicerVals, readOnly }) {
  const extra = draft.slicers.filter(s => !['outlet', 'tanggal', siteDim].includes(s))
  const siteLabel = dimName(siteDim).toLowerCase()
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
      <Filter size={13} style={{ color: 'var(--text-300)' }}/>
      <select aria-label={dimName(siteDim)} value={site} onChange={e => setSite(e.target.value)} className="select" style={{ width: 200, padding: '5px 8px' }}>
        <option value="all">Semua {siteLabel}</option>{distinctValues(siteDim).map(v => <option key={v} value={v}>{dimLabel(siteDim, v)}</option>)}
      </select>
      <input type="date" aria-label="Dari" value={range.from} max={range.to} onChange={e => setRange({ ...range, from: e.target.value })} className="input" style={{ width: 138, padding: '5px 8px' }} />
      <span style={{ color: 'var(--text-300)' }}>–</span>
      <input type="date" aria-label="Sampai" value={range.to} min={range.from} max="2026-11-25" onChange={e => setRange({ ...range, to: e.target.value })} className="input" style={{ width: 138, padding: '5px 8px' }} />
      {extra.map(dim => (
        <select key={dim} aria-label={dimName(dim)} value={slicerVals[dim]?.[0] || ''}
          onChange={e => setSlicerVals(s => ({ ...s, [dim]: e.target.value ? [e.target.value] : [] }))} className="select" style={{ width: 160, padding: '5px 8px' }}>
          <option value="">Semua {dimName(dim).toLowerCase()}</option>
          {distinctValues(dim).map(v => <option key={v} value={v}>{dimLabel(dim, v)}</option>)}
        </select>
      ))}
      {!readOnly && (
        <select aria-label="Tambah slicer" value=""
          onChange={e => e.target.value && setDraftX(d => ({ ...d, slicers: [...d.slicers, e.target.value] }))} className="select" style={{ width: 130, padding: '5px 8px' }}>
          <option value="">+ Slicer</option>
          {(dims || BI_DIMS).filter(d => !draft.slicers.includes(d.id) && d.id !== siteDim && !['tanggal', 'bulan'].includes(d.id)).map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
      )}
    </div>
  )
}

// Tingkat drill berikutnya untuk `dim`, hanya bila semua ukuran visual bisa dipecah menurut tingkat itu.
function drillTarget(dim, v, measureDefs, calcDefs) {
  const next = BI_DRILL[dim]; if (!next) return null
  const tables = BI_DIMS.find(d => d.id === next)?.tables || []
  return v.values.length && v.values.every(id => tablesOfMeasure(id, measureDefs, calcDefs).every(t => tables.includes(t))) ? next : null
}

export function VisualCard({ v, ctx, selected, onSelect, onDropField, onPick, cross, onDup, onDel, onAlert, onMove, onResize, measureDefs, calcDefs, readOnly }) {
  const [over, setOver] = useState(false)
  const [ins, setIns] = useState(false)
  const [drillOn, setDrillOn] = useState(false)
  const [path, setPath] = useState([])   // [{ dim, value }] jejak drill-down, lokal per visual
  const baseAxis = v.axis[0]
  useEffect(() => { setPath([]) }, [baseAxis, v.type])
  const flatType = ['kpi', 'gauge', 'text'].includes(v.type)
  const curDim = path.length ? BI_DRILL[path[path.length - 1].dim] : baseAxis
  const next = !flatType && curDim ? drillTarget(curDim, v, measureDefs, calcDefs) : null
  // Visual efektif: sumbu diganti tingkat drill, nilai induk menjadi filter.
  const ev = useMemo(() => path.length ? { ...v, axis: [curDim, ...v.axis.slice(1)], filters: { ...v.filters, ...Object.fromEntries(path.map(p => [p.dim, [p.value]])) } } : v, [v, path, curDim])
  const { rows } = useVisualData(ev, ctx)
  const title = v.title || autoTitle(v, measureDefs, calcDefs)
  const I = VIS_ICON[v.type] || Hash
  const tools = readOnly || selected   // di Builder, tombol aksi hanya muncul pada visual terpilih supaya judul tetap terbaca
  const pick = (dim, value) => { if (drillOn && next && dim === curDim) setPath(p => [...p, { dim, value }]); else onPick?.(dim, value) }
  const startResize = e => {
    e.preventDefault(); e.stopPropagation()
    const grid = e.currentTarget.parentElement.parentElement; const colW = (grid.clientWidth + 10) / 12
    const sx = e.clientX, sy = e.clientY, sw = v.w, sh = H[v.h] || 250
    const move = m => {
      const w = Math.max(2, Math.min(12, Math.round(sw + (m.clientX - sx) / colW)))
      const px = sh + (m.clientY - sy); const h = [1, 2, 3, 4].reduce((b, k) => Math.abs(H[k] - px) < Math.abs(H[b] - px) ? k : b, 1)
      onResize({ w, h })
    }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.style.userSelect = '' }
    document.body.style.userSelect = 'none'
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  return (
    <div className="card px-[15px] py-[15px]" onClick={onSelect}
      onDragOver={e => { if (!readOnly) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)}
      onDrop={e => {
        setOver(false)
        const mv = e.dataTransfer.getData('text/bi-visual'); if (mv) { e.stopPropagation(); return onMove?.(mv, v.id) }
        const d = e.dataTransfer.getData('text/bi-field'); if (d) { e.stopPropagation(); onDropField(JSON.parse(d)) }
      }} style={{ gridColumn: `span ${v.w}`, minWidth: 0, position: 'relative', cursor: readOnly ? 'default' : 'pointer', outline: selected ? '2px solid var(--cyan)' : over ? '2px dashed var(--cyan)' : 'none', outlineOffset: 1 }}>
      <div draggable={!readOnly} onDragStart={e => { e.dataTransfer.setData('text/bi-visual', v.id); e.dataTransfer.effectAllowed = 'move' }}
        style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, cursor: readOnly ? 'default' : 'grab' }} title={readOnly ? undefined : 'Geser untuk memindahkan visual'}>
        {!readOnly && <GripVertical size={12} style={{ color: 'var(--text-300)', flexShrink: 0, marginLeft: -4 }}/>}
        <I size={13} style={{ color: 'var(--text-300)', flexShrink: 0 }}/>
        <div style={{ fontWeight: 700, fontSize: 12.5, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</div>
        {v.alert && <Pill tone="bad">Alert {v.alert.op} {v.alert.value}</Pill>}
        {(next || path.length > 0) && <button className="btn-sm-ghost" style={{ padding: 3, color: drillOn ? 'var(--cyan)' : undefined, background: drillOn ? 'rgba(14,165,233,.12)' : undefined }} aria-pressed={drillOn}
          title={drillOn ? 'Mode drill aktif: klik nilai untuk masuk ke tingkat berikutnya' : `Drill-down: ${dimName(curDim)} → ${dimName(next || curDim)}`} aria-label="Mode drill-down" onClick={e => { e.stopPropagation(); setDrillOn(x => !x) }}><ArrowDownToLine size={12}/></button>}
        {tools && v.type !== 'text' && <button className="btn-sm-ghost" style={{ padding: 3 }} title="AI Insight" aria-label="AI Insight" onClick={e => { e.stopPropagation(); setIns(x => !x) }}><Sparkles size={12}/></button>}
        {tools && onAlert && v.type !== 'text' && <button className="btn-sm-ghost" style={{ padding: 3 }} title="Buat alert dari visual ini" aria-label="Buat alert" onClick={e => { e.stopPropagation(); onAlert() }}><BellPlus size={12}/></button>}
        {tools && !readOnly && <>
          <button className="btn-sm-ghost" style={{ padding: 3 }} title="Duplikat" aria-label="Duplikat" onClick={e => { e.stopPropagation(); onDup() }}><Copy size={12}/></button>
          <button className="btn-sm-ghost" style={{ padding: 3 }} title="Hapus" aria-label="Hapus visual" onClick={e => { e.stopPropagation(); onDel() }}><Trash2 size={12}/></button>
        </>}
      </div>
      {path.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', fontSize: 11, marginBottom: 6, color: 'var(--text-200)' }}>
          <button className="btn-sm-ghost" style={{ padding: '1px 6px', fontSize: 11 }} aria-label="Naik satu tingkat" onClick={e => { e.stopPropagation(); setPath(p => p.slice(0, -1)) }}><CornerLeftUp size={11}/> Naik</button>
          {path.map((p, i) => <span key={i}>{dimName(p.dim)}: <b>{dimLabel(p.dim, p.value)}</b> ›</span>)}
          <span style={{ color: 'var(--cyan)', fontWeight: 600 }}>{dimName(curDim)}</span>
        </div>
      )}
      {ins && <div style={{ fontSize: 11.5, background: 'rgba(139,92,246,.08)', borderRadius: 6, padding: '6px 8px', marginBottom: 6, color: 'var(--text-200)' }}>
        <Sparkles size={11} style={{ color: '#8B5CF6' }}/> {insightFor(ev, rows, measureDefs, calcDefs) || 'Belum cukup data untuk insight.'}</div>}
      <BiVisual visual={ev} ctx={ctx} onPick={pick} highlight={cross}/>
      {!readOnly && onResize && (
        <div onPointerDown={startResize} onClick={e => e.stopPropagation()} role="separator" aria-label="Ubah ukuran visual" title="Tarik untuk mengubah ukuran"
          style={{ position: 'absolute', right: 2, bottom: 2, width: 16, height: 16, cursor: 'nwse-resize', touchAction: 'none',
            background: 'linear-gradient(135deg, transparent 0 50%, var(--text-300) 50% 60%, transparent 60% 72%, var(--text-300) 72% 82%, transparent 82%)', borderRadius: 3, opacity: selected ? .9 : .45 }}/>
      )}
    </div>
  )
}

export function autoTitle(v, measureDefs, calcDefs) {
  if (v.type === 'text') return 'Catatan'
  const ms = v.values.map(id => measureOf(id, measureDefs, calcDefs).label)
  const ds = [...v.axis, ...v.legend].map(dimName)
  if (!ms.length) return 'Visual baru'
  return ds.length ? `${ms.join(' & ')} per ${ds.join(' & ')}` : ms.join(' & ')
}

function Well({ label, items, max, onDrop, onRemove, nameOf }) {
  const [over, setOver] = useState(false)
  if (!max) return null
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 10.5, color: 'var(--text-300)', fontWeight: 700, marginBottom: 4 }}>{label} <span style={{ fontWeight: 400 }}>· maks {max}</span></div>
      <div onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={e => { setOver(false); const d = e.dataTransfer.getData('text/bi-field'); if (d) onDrop(JSON.parse(d).id) }}
        style={{ minHeight: 34, border: `1px dashed ${over ? 'var(--cyan)' : 'var(--border-base)'}`, borderRadius: 6, padding: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
        {items.length === 0 && <div style={{ fontSize: 11, color: 'var(--text-300)', padding: '5px 4px' }}>Seret field ke sini</div>}
        {items.map(id => (
          <div key={id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, background: 'var(--bg-overlay)', borderRadius: 4, padding: '4px 6px' }}>
            <span>{nameOf(id)}</span>
            <button className="btn-sm-ghost" style={{ padding: 2 }} aria-label={`Lepas ${nameOf(id)}`} onClick={() => onRemove(id)}><X size={11}/></button>
          </div>
        ))}
      </div>
    </div>
  )
}

function VisualPanel({ v, patch, changeType, dropToWell, measureDefs, calcDefs, dims, onAlert, onDone }) {
  const td = BI_VISUALS.find(x => x.id === v.type)
  const nameOf = id => BI_DIMS.find(d => d.id === id)?.label || measureOf(id, measureDefs, calcDefs).label
  const [fdim, setFdim] = useState(Object.keys(v.filters || {})[0] || '')
  useEffect(() => { setFdim(Object.keys(v.filters || {})[0] || '') }, [v.id])   // eslint-disable-line react-hooks/exhaustive-deps
  const vals = fdim ? distinctValues(fdim) : []
  const cur = v.filters?.[fdim] || []
  const isText = v.type === 'text'
  return (
    <div style={{ fontSize: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
        <span style={{ fontWeight: 700, flex: 1 }}>Jenis visual</span>
        <button className="btn-sm-ghost" style={{ padding: '2px 6px', fontSize: 11 }} onClick={onDone} title="Lepas pilihan untuk menambah visual baru">Selesai</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 4, marginBottom: 12 }}>
        {BI_VISUALS.map(t => { const I = VIS_ICON[t.id]; const on = t.id === v.type; return (
          <button key={t.id} title={t.label} aria-label={t.label} aria-pressed={on} onClick={() => changeType(t.id)} className="btn-sm-ghost"
            style={{ padding: 6, justifyContent: 'center', background: on ? 'rgba(99,102,241,.14)' : undefined, color: on ? '#4F46E5' : undefined }}><I size={15}/></button>) })}
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: -6, marginBottom: 10 }}>{td.label}</div>

      {isText && <Field label="Isi catatan"><textarea value={v.text || ''} placeholder="Konteks, definisi, atau cara membaca dashboard ini." onChange={e => patch({ text: e.target.value })} className="textarea" style={{ minHeight: 120, lineHeight: 1.5 }} /></Field>}
      {['axis', 'legend', 'values'].map(w => (
        <Well key={w} label={v.type === 'scatter' && w === 'values' ? 'Nilai (X lalu Y)' : v.type === 'funnel' && w === 'values' ? 'Nilai (beberapa ukuran = tahap, bila tanpa Sumbu)' : WELL_LABEL[w]} items={v[w]} max={td.wells[w]} nameOf={nameOf}
          onDrop={f => dropToWell(w, f)} onRemove={f => patch(x => ({ [w]: x[w].filter(y => y !== f) }))}/>
      ))}

      {!isText && <>
        <div style={{ fontWeight: 700, margin: '14px 0 6px' }}>Filter visual ini</div>
        <select aria-label="Dimensi filter" value={fdim} onChange={e => setFdim(e.target.value)} className="select" style={{ padding: '5px 8px', marginBottom: 6 }}>
          <option value="">Pilih dimensi…</option>{(dims || BI_DIMS).filter(d => d.id !== 'tanggal').map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
        {fdim && <div style={{ maxHeight: 130, overflow: 'auto', border: '1px solid var(--border-dim)', borderRadius: 6, padding: 4 }}>
          {vals.map(x => (
            <label key={x} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '2px 4px' }}>
              <input type="checkbox" checked={cur.includes(x)} onChange={e => patch(p => ({ filters: { ...p.filters, [fdim]: e.target.checked ? [...cur, x] : cur.filter(y => y !== x) } }))} className="input" style={{ width: 'auto', flex: 'none' }} />
              {dimLabel(fdim, x)}
            </label>))}
        </div>}
        {Object.entries(v.filters || {}).filter(([, a]) => a.length).map(([k, a]) => <div key={k} style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 4 }}>{dimName(k)}: {a.map(x => dimLabel(k, x)).join(', ')}</div>)}
      </>}

      <div style={{ fontWeight: 700, margin: '14px 0 6px' }}>Format</div>
      <Field label="Judul"><input value={v.title} placeholder={autoTitle(v, measureDefs, calcDefs)} onChange={e => patch({ title: e.target.value })} className="input" /></Field>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 8px' }}>
        <Field label="Lebar" span={1}><select value={v.w} onChange={e => patch({ w: +e.target.value })} className="select">{[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => <option key={n} value={n}>{n === 12 ? 'Penuh' : `${n} dari 12 kolom`}</option>)}</select></Field>
        <Field label="Tinggi" span={1}><select value={v.h} onChange={e => patch({ h: +e.target.value })} className="select">{[[1, 'Pendek'], [2, 'Sedang'], [3, 'Tinggi'], [4, 'Sangat tinggi']].map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select></Field>
        {!isText && v.type !== 'gauge' && <>
          <Field label="Urutan" span={1}><select value={v.sort} onChange={e => patch({ sort: e.target.value })} className="select"><option value="none">Bawaan</option><option value="desc">Terbesar dulu</option><option value="asc">Terkecil dulu</option></select></Field>
          <Field label="Top N" span={1}><select value={v.topN} onChange={e => patch({ topN: +e.target.value })} className="select">{[0, 3, 5, 10].map(n => <option key={n} value={n}>{n ? `Top ${n}` : 'Semua'}</option>)}</select></Field>
        </>}
        {v.type === 'gauge' && <Field label="Batas maksimum gauge" span={2} hint="Kosong = 100 untuk persen, atau otomatis dari nilainya."><input type="number" value={v.gaugeMax ?? ''} onChange={e => patch({ gaugeMax: e.target.value === '' ? null : +e.target.value })} className="input" /></Field>}
      </div>
      {!isText && v.type !== 'gauge' && <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 12 }}><input type="checkbox" checked={!!v.labels} onChange={e => patch({ labels: e.target.checked })} className="input" style={{ width: 'auto', flex: 'none' }} /> Tampilkan label data</label>}

      {!isText && <>
        <div style={{ fontWeight: 700, margin: '6px 0 6px' }}>Alert</div>
        {v.alert ? <div style={{ fontSize: 11.5 }}>Aktif: {measureOf(v.values[0], measureDefs, calcDefs).label} {v.alert.op} {v.alert.value} · {v.alert.sev}</div>
          : <div style={{ fontSize: 11.5, color: 'var(--text-300)' }}>Belum ada alert untuk visual ini.</div>}
        <button className="btn-sm-outline" style={{ marginTop: 6 }} disabled={!v.values.length} onClick={onAlert}><BellPlus size={12}/> {v.alert ? 'Ubah alert' : 'Buat alert'}</button>
      </>}
    </div>
  )
}

function AlertModal({ v, onClose, onSave, onRemove, measureDefs, calcDefs, siteLabel = 'Outlet' }) {
  const [a, setA] = useState({ op: '>', value: '', sev: 'Warning', per: siteLabel })
  useEffect(() => { if (v) setA(v.alert || { op: '>', value: '', sev: 'Warning', per: v.axis[0] ? dimName(v.axis[0]) : 'Total' }) }, [v])
  if (!v) return null
  const m = measureOf(v.values[0], measureDefs, calcDefs)
  const perOptions = [...new Set([siteLabel, ...(v.axis[0] ? [dimName(v.axis[0])] : []), 'Total'])]
  return (
    <Modal open title="Alert dari visual" sub={autoTitle(v, measureDefs, calcDefs)} onClose={onClose} width={520}
      footer={<>{v.alert && <button className="btn-sm-ghost" onClick={onRemove}>Hapus alert</button>}
        <button className="btn-sm" disabled={a.value === ''} onClick={() => onSave({ ...a, value: +a.value })}>Simpan alert</button></>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 1fr', gap: '0 10px' }}>
        <Field label="Ukuran" span={1}><input value={m.label} readOnly className="input" /></Field>
        <Field label="Operator" span={1}><select value={a.op} onChange={e => setA({ ...a, op: e.target.value })} className="select">{['>', '>=', '<', '<='].map(o => <option key={o}>{o}</option>)}</select></Field>
        <Field label={`Threshold (${m.fmt === 'pct' ? '%' : m.fmt === 'idr' ? 'Rp' : m.fmt === 'min' ? 'menit' : m.fmt === 'hari' ? 'hari' : 'angka'})`} span={1}><input type="number" value={a.value} onChange={e => setA({ ...a, value: e.target.value })} className="input" /></Field>
        <Field label="Dicek per" span={1}><select value={a.per} onChange={e => setA({ ...a, per: e.target.value })} className="select">{[...new Set([...perOptions, a.per])].map(o => <option key={o}>{o}</option>)}</select></Field>
        <Field label="Severity" span={2}><select value={a.sev} onChange={e => setA({ ...a, sev: e.target.value })} className="select">{['Critical', 'Warning', 'Info'].map(o => <option key={o}>{o}</option>)}</select></Field>
      </div>
      <InlineNotice tone="info">Alert ini tersimpan sebagai aturan di Alert Rules dengan target sesuai filter visual. Alert Critical membuat tiket otomatis; Warning dan Info masuk Inbox. Kondisi dicek ulang setiap kali data tersinkron.</InlineNotice>
    </Modal>
  )
}
