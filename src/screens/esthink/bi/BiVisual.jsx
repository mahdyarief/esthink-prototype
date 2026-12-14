import { useMemo } from 'react'
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area, ComposedChart, PieChart, Pie, Cell, ScatterChart, Scatter, ZAxis,
  XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid, ReferenceLine, LabelList,
} from 'recharts'
import { runQuery, fmtValue, dimLabel, dimSort, BI_DIMS, NO_AXIS_NEEDED } from '../../../lib/biStudio'

export const BI_COLORS = ['#6366F1', '#0EA5E9', '#F59E0B', '#10B981', '#EF4444', '#8B5CF6', '#14B8A6', '#64748B']
const AX = { fontSize: 10, fill: 'var(--text-300)' }
const TIP = { background: 'var(--bg-elevated)', border: '1px solid var(--border-base)', borderRadius: 8, fontSize: 11.5 }
export const H = { 1: 96, 2: 250, 3: 380, 4: 520 }
const flat = v => ['kpi', 'gauge', 'text'].includes(v.type) || (v.type === 'funnel' && !v.axis.length)

// Menjalankan query untuk satu visual dan menggambar bentuknya.
export function useVisualData(visual, ctx) {
  const { measureDefs, calcDefs, filters, from, to } = ctx
  return useMemo(() => {
    const dims = flat(visual) ? [] : [...visual.axis, ...visual.legend]
    const merged = { ...filters }
    Object.entries(visual.filters || {}).forEach(([k, v]) => { if (v?.length) merged[k] = merged[k]?.length ? merged[k].filter(x => v.includes(x)) : v })
    if (!visual.values.length) return { rows: [], notes: [] }
    const res = runQuery({ dims, measures: visual.values, filters: merged, from, to, measureDefs, calcDefs })
    let rows = res.rows
    if (visual.sort !== 'none' && visual.axis[0] && !visual.legend.length && visual.values[0]) {
      const m = visual.values[0]
      rows = [...rows].sort((a, b) => visual.sort === 'desc' ? (b[m] ?? -Infinity) - (a[m] ?? -Infinity) : (a[m] ?? Infinity) - (b[m] ?? Infinity))
    }
    if (visual.topN > 0 && !visual.legend.length) rows = rows.slice(0, visual.topN)
    return { rows, notes: res.notes }
  }, [visual, measureDefs, calcDefs, filters, from, to])
}

export function measureOf(id, measureDefs, calcDefs) {
  return measureDefs.find(m => m.id === id) || calcDefs.find(c => c.id === id) || { id, label: id, fmt: 'int' }
}

// Pivot: baris per nilai sumbu, kolom per nilai legenda (untuk ukuran pertama).
function pivot(rows, axis, legend, m) {
  const seriesSet = []; const map = new Map()
  rows.forEach(r => {
    const x = r[axis]; const s = String(r[legend])
    if (!seriesSet.includes(s)) seriesSet.push(s)
    if (!map.has(x)) map.set(x, { [axis]: x })
    map.get(x)[s] = r[m]
  })
  return { data: [...map.values()], series: seriesSet }
}

export default function BiVisual({ visual, ctx, onPick, highlight, compact }) {
  const { rows, notes } = useVisualData(visual, ctx)
  const M = id => measureOf(id, ctx.measureDefs, ctx.calcDefs)
  const h = compact ? Math.min(H[visual.h] || 250, 200) : (H[visual.h] || 250)
  const axis = visual.axis[0]; const legend = visual.legend[0]
  const m0 = visual.values[0] && M(visual.values[0])
  const lbl = v => dimLabel(axis, v)
  const pick = (dim, v) => onPick && dim && onPick(dim, v)
  const dimName = id => BI_DIMS.find(d => d.id === id)?.label || id

  if (visual.type === 'text') return <div style={{ minHeight: Math.min(h, 60), fontSize: 12.5, lineHeight: 1.65, color: 'var(--text-200)', whiteSpace: 'pre-wrap' }}>{visual.text || <span style={{ color: 'var(--text-300)' }}>Tulis isi catatan di panel kanan.</span>}</div>
  if (!visual.values.length) return <Hint>Seret ukuran ke <b>Nilai</b> untuk mulai.</Hint>
  if (!NO_AXIS_NEEDED.includes(visual.type) && !axis) return <Hint>Seret dimensi ke <b>Sumbu</b>.</Hint>
  if (!rows.length) return <Hint>Tidak ada data untuk filter ini.</Hint>

  const dim = (v, i) => highlight && highlight.dim === axis && highlight.value !== v ? .35 : 1
  let body = null

  if (visual.type === 'kpi') {
    const v = rows[0]?.[m0.id]
    body = (
      <div style={{ height: h, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ fontSize: 26, fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--text-100)' }}>{fmtValue(v, m0.fmt)}</div>
        {visual.alert && v != null && (
          <div style={{ fontSize: 11, marginTop: 4, color: cmp(v, visual.alert) ? 'var(--down)' : 'var(--up)' }}>
            {cmp(v, visual.alert) ? 'Melewati' : 'Di dalam'} batas alert {visual.alert.op} {fmtValue(visual.alert.value, m0.fmt)}
          </div>
        )}
        {!visual.alert && m0.desc && <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginTop: 4 }}>{m0.desc}</div>}
      </div>
    )
  } else if (visual.type === 'gauge') {
    body = <Gauge value={rows[0]?.[m0.id]} m={m0} max={Number(visual.gaugeMax) || (m0.fmt === 'pct' ? 100 : null)} alert={visual.alert} h={h}/>
  } else if (visual.type === 'funnel') {
    const stages = axis ? rows.map(r => ({ key: r[axis], label: lbl(r[axis]), value: r[m0.id] })) : visual.values.map(M).map(m => ({ key: m.id, label: m.label, value: rows[0]?.[m.id], fmt: m.fmt }))
    body = <Funnel stages={stages} fmt={m0.fmt} h={h} onPick={axis ? k => pick(axis, k) : null} dimOf={k => (axis ? dim(k) : 1)}/>
  } else if (visual.type === 'denah') {
    body = <Denah rows={rows} axis={axis} m={m0} alert={visual.alert} h={h} pick={pick} dimOf={dim}/>
  } else if (visual.type === 'table' || visual.type === 'matrix') {
    body = visual.type === 'table' ? <DataTable rows={rows} dims={visual.axis} ms={visual.values.map(M)} pick={pick} dimName={dimName}/>
      : <Matrix rows={rows} axis={axis} legend={legend} m={m0} pick={pick} dimName={dimName}/>
  } else if (visual.type === 'heatmap') {
    body = <Heatmap rows={rows} axis={axis} legend={legend} m={m0} h={h}/>
  } else if (visual.type === 'donut') {
    body = (
      <ResponsiveContainer width="100%" height={h}>
        <PieChart>
          <Pie data={rows} dataKey={m0.id} nameKey={axis} innerRadius="52%" outerRadius="80%" paddingAngle={1.5} isAnimationActive={false}
            onClick={d => pick(axis, d?.payload?.[axis])} label={visual.labels ? (e => lbl(e[axis])) : false}>
            {rows.map((r, i) => <Cell key={i} fill={BI_COLORS[i % BI_COLORS.length]} opacity={dim(r[axis])} cursor="pointer"/>)}
          </Pie>
          <Tooltip contentStyle={TIP} formatter={v => fmtValue(v, m0.fmt)} labelFormatter={lbl}/>
          <Legend formatter={lbl} wrapperStyle={{ fontSize: 11 }}/>
        </PieChart>
      </ResponsiveContainer>
    )
  } else if (visual.type === 'scatter') {
    const m1 = visual.values[1] ? M(visual.values[1]) : null
    if (!m1) return <Hint>Scatter butuh dua ukuran di <b>Nilai</b> (sumbu X dan Y).</Hint>
    body = (
      <ResponsiveContainer width="100%" height={h}>
        <ScatterChart margin={{ top: 10, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
          <XAxis type="number" dataKey={m0.id} name={m0.label} tick={AX} tickFormatter={v => fmtValue(v, m0.fmt)}/>
          <YAxis type="number" dataKey={m1.id} name={m1.label} tick={AX} tickFormatter={v => fmtValue(v, m1.fmt)} width={70}/>
          <ZAxis range={[80, 80]}/>
          <Tooltip contentStyle={TIP} formatter={(v, n) => [fmtValue(v, n === m0.label ? m0.fmt : m1.fmt), n]}
            labelFormatter={() => ''} content={({ payload }) => payload?.length ? (
              <div style={{ ...TIP, padding: 8 }}><b>{lbl(payload[0].payload[axis])}</b><br/>{m0.label}: {fmtValue(payload[0].payload[m0.id], m0.fmt)}<br/>{m1.label}: {fmtValue(payload[0].payload[m1.id], m1.fmt)}</div>) : null}/>
          <Scatter data={rows} fill={BI_COLORS[0]} isAnimationActive={false} onClick={d => pick(axis, d?.[axis])}>
            {rows.map((r, i) => <Cell key={i} fill={BI_COLORS[i % BI_COLORS.length]} opacity={dim(r[axis])} cursor="pointer"/>)}
            {<LabelList dataKey={axis} position="top" formatter={lbl} style={{ fontSize: 9.5, fill: 'var(--text-300)' }}/>}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    )
  } else {
    // bar / hbar / stacked / line / area / combo
    const hasLegend = legend && ['bar', 'stacked', 'line', 'area'].includes(visual.type)
    let data = rows; let series = visual.values.map(M).map(m => ({ key: m.id, name: m.label, fmt: m.fmt }))
    if (hasLegend) {
      const p = pivot(rows, axis, legend, m0.id)
      data = p.data; series = p.series.map(s => ({ key: s, name: dimLabel(legend, s), fmt: m0.fmt }))
    }
    const fmtOf = key => series.find(s => s.key === key)?.fmt || 'int'
    const tip = <Tooltip contentStyle={TIP} labelFormatter={lbl} formatter={(v, n, p) => [fmtValue(v, fmtOf(p.dataKey)), n]}/>
    const grid = <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" vertical={false}/>
    const legendEl = series.length > 1 ? <Legend wrapperStyle={{ fontSize: 11 }}/> : null
    const alertLine = visual.alert ? <ReferenceLine y={visual.alert.value} stroke="var(--down)" strokeDasharray="4 3"
      label={{ value: `Alert ${visual.alert.op} ${fmtValue(visual.alert.value, m0.fmt)}`, fill: 'var(--down)', fontSize: 10, position: 'insideTopRight' }}/> : null
    const click = e => e?.activeLabel != null && pick(axis, e.activeLabel)
    const yTick = v => fmtValue(v, series[0]?.fmt)
    if (visual.type === 'hbar') {
      body = (
        <ResponsiveContainer width="100%" height={Math.max(h, data.length * 26 + 30)}>
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 30 }} onClick={click}>
            <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" horizontal={false}/>
            <XAxis type="number" tick={AX} tickFormatter={yTick}/>
            <YAxis type="category" dataKey={axis} tick={AX} tickFormatter={lbl} width={130}/>
            {tip}{legendEl}
            {series.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} name={s.name} fill={BI_COLORS[i]} radius={[0, 3, 3, 0]} isAnimationActive={false} cursor="pointer">
                {series.length === 1 && data.map((r, k) => <Cell key={k} fill={BI_COLORS[i]} opacity={dim(r[axis])}/>)}
                {visual.labels && <LabelList dataKey={s.key} position="right" formatter={v => fmtValue(v, s.fmt)} style={{ fontSize: 10, fill: 'var(--text-200)' }}/>}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      )
    } else if (visual.type === 'combo') {
      const [a, b] = series
      body = (
        <ResponsiveContainer width="100%" height={h}>
          <ComposedChart data={data} onClick={click} margin={{ right: 8 }}>
            {grid}
            <XAxis dataKey={axis} tick={AX} tickFormatter={lbl} minTickGap={12}/>
            <YAxis yAxisId="l" tick={AX} tickFormatter={v => fmtValue(v, a.fmt)} width={62}/>
            {b && <YAxis yAxisId="r" orientation="right" tick={AX} tickFormatter={v => fmtValue(v, b.fmt)} width={52}/>}
            {tip}{legendEl}
            <Bar yAxisId="l" dataKey={a.key} name={a.name} fill={BI_COLORS[0]} radius={[3, 3, 0, 0]} isAnimationActive={false} cursor="pointer">
              {data.map((r, k) => <Cell key={k} fill={BI_COLORS[0]} opacity={dim(r[axis])}/>)}
            </Bar>
            {b && <Line yAxisId="r" dataKey={b.key} name={b.name} stroke={BI_COLORS[2]} strokeWidth={2} dot={false} isAnimationActive={false}/>}
          </ComposedChart>
        </ResponsiveContainer>
      )
    } else if (visual.type === 'line' || visual.type === 'area') {
      const C = visual.type === 'line' ? LineChart : AreaChart
      body = (
        <ResponsiveContainer width="100%" height={h}>
          <C data={data} onClick={click}>
            {grid}
            <XAxis dataKey={axis} tick={AX} tickFormatter={lbl} minTickGap={12}/>
            <YAxis tick={AX} tickFormatter={yTick} width={62}/>
            {tip}{legendEl}{alertLine}
            {series.map((s, i) => visual.type === 'line'
              ? <Line key={s.key} dataKey={s.key} name={s.name} stroke={BI_COLORS[i % 8]} strokeWidth={2} dot={false} isAnimationActive={false}/>
              : <Area key={s.key} dataKey={s.key} name={s.name} stroke={BI_COLORS[i % 8]} fill={BI_COLORS[i % 8]} fillOpacity={.18} stackId={hasLegend ? 'a' : undefined} isAnimationActive={false}/>)}
          </C>
        </ResponsiveContainer>
      )
    } else {
      const stacked = visual.type === 'stacked'
      body = (
        <ResponsiveContainer width="100%" height={h}>
          <BarChart data={data} onClick={click}>
            {grid}
            <XAxis dataKey={axis} tick={AX} tickFormatter={lbl} minTickGap={6}/>
            <YAxis tick={AX} tickFormatter={yTick} width={62}/>
            {tip}{legendEl}{alertLine}
            {series.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} name={s.name} stackId={stacked ? 'a' : undefined} fill={BI_COLORS[i % 8]}
                radius={stacked ? 0 : [3, 3, 0, 0]} isAnimationActive={false} cursor="pointer">
                {series.length === 1 && data.map((r, k) => (
                  <Cell key={k} opacity={dim(r[axis])} fill={visual.alert && cmp(r[s.key], visual.alert) ? 'var(--down)' : BI_COLORS[i % 8]}/>
                ))}
                {visual.labels && <LabelList dataKey={s.key} position="top" formatter={v => fmtValue(v, s.fmt)} style={{ fontSize: 9.5, fill: 'var(--text-200)' }}/>}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      )
    }
  }
  return (
    <div>
      {body}
      {notes.length > 0 && <div style={{ fontSize: 10.5, color: 'var(--warn)', marginTop: 4 }}>⚠ {notes.join('; ')} — nilainya tidak bisa dipecah menurut dimensi itu.</div>}
    </div>
  )
}

export const cmp = (v, a) => v != null && (a.op === '>' ? v > a.value : a.op === '>=' ? v >= a.value : a.op === '<' ? v < a.value : v <= a.value)

function Hint({ children }) {
  return <div style={{ height: 120, display: 'grid', placeItems: 'center', fontSize: 12, color: 'var(--text-300)', textAlign: 'center' }}><div>{children}</div></div>
}

function DataTable({ rows, dims, ms, pick, dimName }) {
  const totals = ms.map(m => m.fmt === 'pct' ? null : rows.reduce((s, r) => s + (r[m.id] || 0), 0))
  return (
    <div style={{ maxHeight: 320, overflow: 'auto' }}>
      <table className="table dtable">
        <thead><tr>{dims.map(d => <th key={d}>{dimName(d)}</th>)}{ms.map(m => <th key={m.id} style={{ textAlign: 'right' }}>{m.label}</th>)}</tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r._k} onClick={() => dims[0] && pick(dims[0], r[dims[0]])} style={{ cursor: 'pointer' }}>
              {dims.map(d => <td key={d} style={{ fontWeight: 500 }}>{dimLabel(d, r[d])}</td>)}
              {ms.map(m => <td key={m.id} style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 12 }}>{fmtValue(r[m.id], m.fmt)}</td>)}
            </tr>
          ))}
          {dims.length > 0 && (
            <tr style={{ fontWeight: 700, background: 'var(--bg-overlay)' }}>
              <td colSpan={dims.length}>Total</td>
              {ms.map((m, i) => <td key={m.id} style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 12 }}>{totals[i] == null ? '' : fmtValue(totals[i], m.fmt)}</td>)}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function Matrix({ rows, axis, legend, m, pick, dimName }) {
  if (!legend) return <Hint>Matriks butuh dimensi di <b>Legenda / Kolom</b>.</Hint>
  const cols = [...new Set(rows.map(r => r[legend]))].sort(dimSort(legend))
  const { data } = pivot(rows, axis, legend, m.id)
  const vals = rows.map(r => r[m.id]).filter(v => v != null); const lo = Math.min(...vals), hi = Math.max(...vals)
  const bg = v => v == null ? 'transparent' : `rgba(99,102,241,${.08 + .5 * (hi === lo ? 0 : (v - lo) / (hi - lo))})`
  return (
    <div style={{ overflow: 'auto', maxHeight: 340 }}>
      <table className="table dtable">
        <thead><tr><th>{dimName(axis)} \ {dimName(legend)}</th>{cols.map(c => <th key={c} style={{ textAlign: 'right' }}>{dimLabel(legend, c)}</th>)}</tr></thead>
        <tbody>{data.map(r => (
          <tr key={r[axis]} onClick={() => pick(axis, r[axis])} style={{ cursor: 'pointer' }}>
            <td style={{ fontWeight: 500 }}>{dimLabel(axis, r[axis])}</td>
            {cols.map(c => <td key={c} style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 12, background: bg(r[String(c)]) }}>{fmtValue(r[String(c)], m.fmt)}</td>)}
          </tr>))}
        </tbody>
      </table>
    </div>
  )
}

function Heatmap({ rows, axis, legend, m, h }) {
  if (!legend) return <Hint>Peta panas butuh dimensi di <b>Legenda / Kolom</b>.</Hint>
  const xs = [...new Set(rows.map(r => r[legend]))].sort(dimSort(legend))
  const ys = [...new Set(rows.map(r => r[axis]))]
  const get = (y, x) => rows.find(r => r[axis] === y && r[legend] === x)?.[m.id]
  const vals = rows.map(r => r[m.id]).filter(v => v != null); const lo = Math.min(...vals), hi = Math.max(...vals)
  const col = v => v == null ? 'var(--bg-overlay)' : `rgba(239,68,68,${.1 + .8 * (hi === lo ? 0 : (v - lo) / (hi - lo))})`
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `150px repeat(${xs.length}, 1fr)`, gap: 3, fontSize: 10.5, minHeight: h - 40 }}>
      <div/>{xs.map(x => <div key={x} style={{ textAlign: 'center', color: 'var(--text-300)' }}>{dimLabel(legend, x)}</div>)}
      {ys.map(y => [
        <div key={y} style={{ color: 'var(--text-200)', alignSelf: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{dimLabel(axis, y)}</div>,
        ...xs.map(x => <div key={`${y}-${x}`} title={`${dimLabel(axis, y)} · ${dimLabel(legend, x)}: ${fmtValue(get(y, x), m.fmt)}`}
          style={{ background: col(get(y, x)), borderRadius: 3, padding: '7px 4px', textAlign: 'center', fontFamily: 'var(--font-mono)', color: 'var(--text-100)' }}>{fmtValue(get(y, x), m.fmt)}</div>),
      ])}
    </div>
  )
}

// Gauge: satu nilai terhadap batas maksimum, dengan penanda batas alert.
function Gauge({ value, m, max, alert, h }) {
  if (value == null) return <Hint>Tidak ada data untuk filter ini.</Hint>
  const top = max || Math.max(value * 1.25, alert?.value || 0) || 1
  const t = Math.max(0, Math.min(1, value / top)), L = Math.PI * 80
  const bad = alert && cmp(value, alert)
  const mark = alert && alert.value <= top ? Math.PI * (1 - alert.value / top) : null
  return (
    <div style={{ height: Math.max(h, 120), display: 'grid', placeItems: 'center' }}>
      <svg viewBox="0 0 200 122" style={{ width: '100%', maxWidth: 300, maxHeight: Math.max(h, 120) }} role="img" aria-label={`${m.label} ${fmtValue(value, m.fmt)} dari ${fmtValue(top, m.fmt)}`}>
        <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="var(--bg-overlay)" strokeWidth="16" strokeLinecap="round"/>
        <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke={bad ? '#EF4444' : BI_COLORS[0]} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${t * L} ${L}`}/>
        {mark != null && <line x1={100 + 68 * Math.cos(mark)} y1={100 - 68 * Math.sin(mark)} x2={100 + 92 * Math.cos(mark)} y2={100 - 92 * Math.sin(mark)} stroke="#EF4444" strokeWidth="2.5"/>}
        <text x="100" y="92" textAnchor="middle" style={{ fontSize: 24, fontWeight: 700, fontFamily: 'var(--font-mono)', fill: bad ? '#EF4444' : 'var(--text-100)' }}>{fmtValue(value, m.fmt)}</text>
        <text x="20" y="118" textAnchor="middle" style={{ fontSize: 9, fill: 'var(--text-300)' }}>0</text>
        <text x="180" y="118" textAnchor="middle" style={{ fontSize: 9, fill: 'var(--text-300)' }}>{fmtValue(top, m.fmt)}</text>
        {alert && <text x="100" y="114" textAnchor="middle" style={{ fontSize: 9, fill: bad ? '#EF4444' : 'var(--text-300)' }}>{bad ? 'Melewati' : 'Di dalam'} batas {alert.op} {fmtValue(alert.value, m.fmt)}</text>}
      </svg>
    </div>
  )
}

// Funnel: tahap berurutan (nilai sumbu, atau beberapa ukuran) dengan persentase terhadap tahap pertama.
function Funnel({ stages, fmt, h, onPick, dimOf }) {
  const list = stages.filter(s => s.value != null)
  if (!list.length) return <Hint>Tidak ada data untuk filter ini.</Hint>
  const top = Math.max(...list.map(s => s.value)) || 1
  return (
    <div style={{ minHeight: h, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 5 }}>
      {list.map((s, i) => { const share = i && list[0].value ? 100 * s.value / list[0].value : null; return (
        <div key={s.key} onClick={() => onPick?.(s.key)} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 30%) 1fr 64px', gap: 8, alignItems: 'center', fontSize: 11.5, cursor: onPick ? 'pointer' : 'default', opacity: dimOf(s.key) }}>
          <span style={{ color: 'var(--text-200)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.label}>{s.label}</span>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: `${Math.max(6, 100 * s.value / top)}%`, background: BI_COLORS[i % BI_COLORS.length], borderRadius: 4, padding: '6px 4px', textAlign: 'center', color: '#fff', fontFamily: 'var(--font-mono)', fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtValue(s.value, s.fmt || fmt)}</div>
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--text-300)', textAlign: 'right' }} title="Persentase terhadap tahap pertama">{share == null ? 'awal' : `${share.toFixed(0)}%`}</span>
        </div>) })}
    </div>
  )
}

// Denah zona skematis: lantai ditumpuk seperti potongan gedung (lantai atas di atas),
// dimensi lain sebagai petak. Warna makin pekat = nilai makin tinggi. Bukan denah berskala.
function Denah({ rows, axis, m, alert, h, pick, dimOf }) {
  const list = rows.filter(r => r[m.id] != null)
  if (!list.length) return <Hint>Tidak ada data untuk filter ini.</Hint>
  const vals = list.map(r => r[m.id]); const lo = Math.min(...vals), hi = Math.max(...vals)
  const tone = v => .16 + .7 * (hi === lo ? .5 : (v - lo) / (hi - lo))
  const stacked = axis === 'lantai'
  const items = stacked ? [...list].reverse() : list
  return (
    <div style={{ minHeight: h, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={stacked ? { display: 'flex', flexDirection: 'column', gap: 3, width: '100%', maxWidth: 460, margin: '0 auto' } : { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))', gap: 5 }}>
        {items.map(r => { const bad = alert && cmp(r[m.id], alert); return (
          <div key={r._k} onClick={() => pick(axis, r[axis])} title={`${dimLabel(axis, r[axis])}: ${fmtValue(r[m.id], m.fmt)}`}
            style={{ background: `rgba(14,165,233,${tone(r[m.id])})`, border: bad ? '2px solid #EF4444' : '1px solid var(--border-dim)', borderRadius: 5, padding: stacked ? '7px 12px' : '10px 8px', cursor: 'pointer', opacity: dimOf(r[axis]),
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexDirection: stacked ? 'row' : 'column', minHeight: stacked ? 0 : 58 }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-100)', textAlign: 'center' }}>{dimLabel(axis, r[axis])}</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, fontWeight: 700, color: 'var(--text-100)' }}>{fmtValue(r[m.id], m.fmt)}</span>
          </div>) })}
      </div>
      <div style={{ fontSize: 10, color: 'var(--text-300)', marginTop: 6, textAlign: 'center' }}>Skematis · warna makin pekat = {m.label.toLowerCase()} makin tinggi</div>
    </div>
  )
}
