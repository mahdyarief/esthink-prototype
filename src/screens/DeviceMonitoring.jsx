// ============================================================================
// Monitoring Perangkat — halaman NMS per perangkat (CR-30) + report (CR-29).
//
// Dipisah dari Detail Asset (keputusan 17 Nov 2026): Detail Asset adalah data
// inventaris, sedangkan pertanyaan di sini adalah "perangkat ini sedang kenapa
// dan sejak kapan". Detail Asset, Capacity, Alert Center, dan dashboard cukup
// menautkan ke halaman ini dengan { assetCode }.
//
// Isi disusun sebagai section bertumpuk ke bawah (bukan sub-tab): metrik,
// interface, bandwidth, SLA. Satu rentang waktu berlaku untuk semuanya supaya
// beban CPU dan trafik port selalu dibaca pada rentang yang sama.
// ============================================================================
import { useState, useEffect, useMemo } from 'react'
import { FileSpreadsheet, Printer, Info, CalendarDays, RefreshCw, FileText } from 'lucide-react'
import {
  LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, ReferenceLine,
} from 'recharts'
import { Assets, AuditLogs, SlaContracts } from '../lib/api'
import { canExportNms } from '../lib/permissions'
import {
  rangeOf, defaultRange, ymd, isMonitored, metricsOf, metricSeries, summarize, interfacesOf,
  interfaceSeries, bandwidthSeries, capacityOf, metricColor, MIN_PORTS, BANDWIDTH_RULE,
  diskVolumeOf, POLL, MAX_MONTHS,
} from '../lib/deviceTelemetry'
import { buildNmsData, downloadNmsExcel, printNmsPdf, downloadNmsSummaryExcel, slaForAsset, slaRows, RISK_LABEL, DATA_PER_JAM } from '../lib/nmsReport'
import { loadSlaInputs } from '../lib/downtime'

const AXIS = { fontSize: 10, fill: 'var(--text-300)' }
const TIP = { fontSize: 11.5, borderRadius: 6, border: '1px solid var(--border-base)' }
const mbps = (n) => n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',')} Gbps` : `${Math.round(n)} Mbps`
const fmtPct = (v) => v == null ? '—' : `${Number(v).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}%`
const RISK_COLOR = { ok: 'var(--up)', med: 'var(--warn)', high: 'var(--down)' }
const FIELD = { display: 'flex', flexDirection: 'column', gap: 4 }
const FIELD_LBL = { fontSize: 10.5, color: 'var(--text-300)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.04em' }

/**
 * Rentang tanggal (inklusif). Tanggal masa depan tidak bisa dipilih karena
 * belum ada data; "Sampai" yang lebih awal dari "Dari" ditukar otomatis.
 */
const geserBulan = (s, n) => { const d = new Date(s + 'T00:00'); d.setMonth(d.getMonth() + n); return ymd(d) }

function DateRange({ value, onChange }) {
  const today = ymd(new Date())
  const min = geserBulan(today, -MAX_MONTHS)      // ringkasan per jam disimpan 13 bulan
  // Rentang lebih dari 13 bulan dipotong dari sisi yang tidak sedang diubah.
  const set = (k) => (e) => {
    let v = e.target.value
    if (!v) return
    let kena = false
    // Tanggal yang diketik manual tetap dijaga di dalam batas 13 bulan.
    if (v < min) { v = min; kena = true }
    let next = { ...value, [k]: v }
    const [a, b] = next.from <= next.to ? [next.from, next.to] : [next.to, next.from]
    if (geserBulan(b, -MAX_MONTHS) > a) {
      next = k === 'from' ? { from: v, to: [geserBulan(v, MAX_MONTHS), today].sort()[0] }
                          : { from: geserBulan(v, -MAX_MONTHS), to: v }
      kena = true
    }
    onChange(next, kena)
  }
  const inp = { fontSize: 12, padding: '4px 6px', height: 30 }
  return (
    <div role="group" aria-label="Rentang tanggal" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <CalendarDays size={14} style={{ color: 'var(--text-300)' }} />
      <input className="input" type="date" aria-label="Dari tanggal" value={value.from} min={min} max={today} onChange={set('from')} style={inp} />
      <span style={{ color: 'var(--text-300)', fontSize: 12 }}>s.d.</span>
      <input className="input" type="date" aria-label="Sampai tanggal" value={value.to} min={min} max={today} onChange={set('to')} style={inp} />
    </div>
  )
}

function Section({ title, sub, children, right }) {
  return (
    <div className="card p-[15px] gap-0" style={{ padding: '12px 14px', marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
        <span className="sect-lbl">{title}</span>
        {sub && <span style={{ fontSize: 11, color: 'var(--text-300)' }}>{sub}</span>}
        {right && <div style={{ marginLeft: 'auto' }}>{right}</div>}
      </div>
      {children}
    </div>
  )
}

function Kpi({ label, value, color, hint, wide }) {
  return (
    <div style={{ flex: wide ? '2 1 200px' : '1 1 110px', background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)',
      borderRadius: 'var(--radius)', padding: '8px 10px', minWidth: 0 }}>
      <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginBottom: 3 }}>{label}</div>
      <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: color || 'var(--text-100)', whiteSpace: 'nowrap' }}>{value}</div>
      {hint && <div style={{ fontSize: 10, color: 'var(--text-300)', marginTop: 2 }}>{hint}</div>}
    </div>
  )
}

/** Kartu satu metrik: nilai terkini + Min/Max/Rata-rata + grafik garis. */
function MetricCard({ asset, metric, range }) {
  const data = useMemo(() => metricSeries(asset, metric.key, range), [asset, metric.key, range])
  const s = summarize(data)
  if (!s) return null
  const warna = metricColor(metric, s.last)
  const angka = (v) => `${v}${metric.unit}`
  return (
    <div style={{ border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', padding: '10px 12px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 2, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 11.5, fontWeight: 700 }}>
          {metric.key === 'mem' ? 'RAM' : metric.key === 'disk' && diskVolumeOf(asset) ? `Disk (${diskVolumeOf(asset)})` : metric.label}
        </span>
        <span style={{ fontSize: 18, fontWeight: 700, color: warna, fontFamily: 'var(--font-mono)' }}>{angka(s.last)}</span>
        <span style={{ marginLeft: 'auto', fontSize: 10.5, color: 'var(--text-300)', fontFamily: 'var(--font-mono)' }}>
          min {angka(s.min)} · max {angka(s.max)} · avg {angka(s.avg)}
        </span>
      </div>
      <div style={{ height: 110, margin: '0 -6px' }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="t" tick={AXIS} interval="preserveStartEnd" minTickGap={44} axisLine={false} tickLine={false} />
            <YAxis tick={AXIS} axisLine={false} tickLine={false} width={44} />
            <Tooltip contentStyle={TIP} formatter={(v) => [angka(v), metric.label]} labelStyle={{ color: 'var(--text-300)' }} />
            {metric.unit === '%' && <ReferenceLine y={metric.warn} stroke="var(--warn)" strokeDasharray="4 4" />}
            <Line type="monotone" dataKey="v" stroke={warna} strokeWidth={1.8} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

/** Grafik in & out satu port. */
function PortChart({ asset, port, range }) {
  const data = useMemo(() => interfaceSeries(asset, port.name, range), [asset, port.name, range])
  const sIn = summarize(data.map(p => ({ v: p.in })))
  const sOut = summarize(data.map(p => ({ v: p.out })))
  return (
    <div style={{ border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', padding: '10px 12px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
        <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{port.name}</span>
        <span className={`badge ${port.status === 'up' ? 'badge-up' : 'badge-critical'}`} style={{ fontSize: 9.5 }}>
          {port.status === 'up' ? 'UP' : 'DOWN'}
        </span>
        <span style={{ fontSize: 10.5, color: 'var(--text-300)' }}>{mbps(port.speed)}</span>
        {port.status === 'up' && (
          <span style={{ marginLeft: 'auto', fontSize: 10.5, color: 'var(--text-300)', fontFamily: 'var(--font-mono)' }}>
            in avg {sIn?.avg} / max {sIn?.max} · out avg {sOut?.avg} / max {sOut?.max} Mbps
          </span>
        )}
      </div>
      {port.status === 'down' ? (
        <div style={{ fontSize: 12, color: 'var(--down)', padding: '34px 0', textAlign: 'center' }}>
          Link down — tidak ada trafik yang tercatat.
        </div>
      ) : (
        <div style={{ height: 120, margin: '0 -6px' }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="t" tick={AXIS} interval="preserveStartEnd" minTickGap={44} axisLine={false} tickLine={false} />
              <YAxis tick={AXIS} axisLine={false} tickLine={false} width={50} />
              <Tooltip contentStyle={TIP} formatter={(v, k) => [`${v} Mbps`, k === 'in' ? 'In' : 'Out']} />
              <Legend wrapperStyle={{ fontSize: 10.5 }} formatter={(k) => k === 'in' ? 'In' : 'Out'} />
              <Line type="monotone" dataKey="in" stroke="var(--cyan)" strokeWidth={1.6} dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="out" stroke="var(--up)" strokeWidth={1.6} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

export default function DeviceMonitoring({ tenantId, navParams, role, user, onNavigate }) {
  const [assets, setAssets] = useState(null)
  const [sla, setSla] = useState({ events: [], windows: null })
  const [contracts, setContracts] = useState([])
  const [range, setRange] = useState(defaultRange)
  const [tipe, setTipe] = useState('')
  const [pick, setPick] = useState(navParams?.assetCode || null)
  const [limitMsg, setLimitMsg] = useState(false)
  // Pembaruan otomatis (PRD §6.3): selama rentang mencakup hari ini, data
  // dibaca ulang tiap 30 detik. `tick` ikut di objek rentang supaya semua
  // grafik menghitung ulang tanpa memuat ulang halaman.
  const [tick, setTick] = useState(0)
  const [updatedAt, setUpdatedAt] = useState(() => new Date())
  const view = useMemo(() => ({ ...range, _t: tick }), [range, tick])
  const r = rangeOf(view)
  useEffect(() => {
    if (!r.isLive) return
    const id = setInterval(() => { setTick(t => t + 1); setUpdatedAt(new Date()) }, POLL.refreshSec * 1000)
    return () => clearInterval(id)
  }, [r.isLive])
  useEffect(() => { setUpdatedAt(new Date()) }, [range])
  const bolehEkspor = canExportNms(tenantId, role)
  const audit = (action, detail) => AuditLogs.create(tenantId, {
    action, object_id: detail.obj, detail: `${detail.text} · rentang ${r.label}`,
    ts: new Date().toISOString(), actor_user: user?.name || '—',
  }).catch(() => {})

  useEffect(() => {
    if (!tenantId) return
    let alive = true
    Assets.list(tenantId)
      .then(d => { if (alive) setAssets((d ?? []).filter(isMonitored)) })
      .catch(() => alive && setAssets([]))
    loadSlaInputs(tenantId).then(r => alive && setSla(r)).catch(() => {})
    SlaContracts.list(tenantId).then(d => alive && setContracts(d ?? [])).catch(() => {})
    return () => { alive = false }
  }, [tenantId])
  useEffect(() => { if (navParams?.assetCode) setPick(navParams.assetCode) }, [navParams])
  // Datang dari tautan { assetCode }: dropdown tipe ikut menyesuaikan aset itu.
  useEffect(() => {
    const a = (assets || []).find(x => x.code === navParams?.assetCode)
    if (a) setTipe(a.type)
  }, [assets, navParams])

  const types = useMemo(() => [...new Set((assets || []).map(a => a.type))].sort(), [assets])
  // Dropdown Aset mengikuti Tipe Aset.
  const list = useMemo(() => (assets || []).filter(a => !tipe || a.type === tipe), [assets, tipe])
  const asset = list.find(a => a.code === pick) || list[0] || null
  const pilihTipe = (t) => { setTipe(t); setPick(null) }
  const metrics = asset ? metricsOf(asset) : []
  const ports = useMemo(() => asset ? interfacesOf(asset) : [], [asset])
  const bw = useMemo(() => asset ? bandwidthSeries(asset, view) : [], [asset, view])
  const bwIn = summarize(bw.map(p => ({ v: p.in })))
  const bwOut = summarize(bw.map(p => ({ v: p.out })))
  const kapasitas = asset ? capacityOf(asset) : 0
  // SLA dari Kontrak SLA (mesin hitung lib/finance.js); lihat slaForAsset.
  const slaCtx = useMemo(() => ({ events: sla.events, windows: sla.windows, contracts }), [sla, contracts])
  const slaNow = asset ? slaForAsset(asset, slaCtx, view) : null
  const lastOf = (key) => { const s = summarize(metricSeries(asset, key, view)); return s?.last }
  const vol = asset ? diskVolumeOf(asset) : null

  const exportData = () => buildNmsData(asset, view, slaCtx)

  if (assets === null) return <div style={{ padding: 40, color: 'var(--text-300)' }}>Memuat perangkat…</div>

  return (
    <div>
      <div className="page-hdr" style={{ marginBottom: 12, display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 className="page-title">Monitoring Perangkat</h1>
          <div className="page-sub">
            {assets.length} perangkat dipantau SNMP · grafik per perangkat, bukan agregat cluster
          </div>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {bolehEkspor && (
          <button className="btn btn-sm-outline" disabled={!list.length}
            onClick={() => { downloadNmsSummaryExcel(list, view, slaCtx)
              audit('Ekspor report monitoring', { obj: tipe || 'Semua tipe', text: `Report ${list.length} perangkat (Excel)` }) }}
            title={`Min/Max/Rata-rata CPU, RAM, Disk, latensi, trafik, dan SLA untuk ${list.length} perangkat${tipe ? ` tipe ${tipe}` : ''}`}>
            <FileSpreadsheet size={12} /> Report {tipe ? `semua ${tipe}` : 'semua perangkat'}
          </button>
          )}
        </div>
      </div>

      {/* Filter: Tipe Aset → Aset (mengikuti tipe) → Rentang tanggal */}
      {assets.length > 0 && (
        <div className="card p-[15px] gap-0" style={{ padding: '10px 14px', marginBottom: 12, display: 'flex', gap: 14, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label style={FIELD}>
            <span style={FIELD_LBL}>Tipe Aset</span>
            <select className="select w-full" value={tipe} onChange={e => pilihTipe(e.target.value)} style={{ fontSize: 12, minWidth: 150, height: 30 }}>
              <option value="">Semua tipe</option>
              {types.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label style={FIELD}>
            <span style={FIELD_LBL}>Aset</span>
            <select className="select w-full" value={asset?.code || ''} onChange={e => setPick(e.target.value)} style={{ fontSize: 12, minWidth: 260, height: 30 }}>
              {list.map(a => <option key={a.code} value={a.code}>{a.name} · {a.code}{a.status === 'down' || a.status === 'offline' ? ' · DOWN' : ''}</option>)}
            </select>
          </label>
          <div style={FIELD}>
            <span style={FIELD_LBL}>Rentang tanggal</span>
            <DateRange value={range} onChange={(v, kena) => { setRange(v); setLimitMsg(kena) }} />
          </div>
          <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-300)', display: 'flex', alignItems: 'center', gap: 5, alignSelf: 'center' }}>
            {r.isLive && <><RefreshCw size={11} /> Diperbarui {updatedAt.toLocaleTimeString('id-ID')}</>}
          </div>
          {(r.hourly || limitMsg) && (
            <div style={{ flexBasis: '100%', fontSize: 11.5, color: 'var(--text-200)', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {limitMsg && <span style={{ color: 'var(--warn)' }}>Rentang tanggal paling panjang {MAX_MONTHS} bulan.</span>}
              {r.hourly && <span><Info size={11} style={{ verticalAlign: '-1px', marginRight: 4, color: 'var(--cyan)' }} />{DATA_PER_JAM}</span>}
            </div>
          )}
        </div>
      )}

      {assets.length === 0 ? (
        <div className="card p-[15px] gap-0" style={{ padding: 40, textAlign: 'center', color: 'var(--text-300)' }}>
          Belum ada perangkat yang dipantau SNMP di Asset Registry.
        </div>
      ) : (
      <div>
        {/* Detail perangkat — section bertumpuk */}
        {asset && (
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="card p-[15px] gap-0" style={{ padding: '12px 14px', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{asset.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-300)', marginTop: 2 }}>
                  <span className="mono">{asset.code}</span> · {[asset.type, asset.vendor, asset.model].filter(Boolean).join(' · ')}
                  {' · '}<span className="mono">{asset.ip || '—'}</span> · {asset.site || '—'}
                </div>
              </div>
              {bolehEkspor && (
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className="btn btn-sm-outline" onClick={() => { downloadNmsExcel(exportData())
                  audit('Ekspor report monitoring', { obj: asset.code, text: `${asset.name} (Excel)` }) }}
                  title="Min, Max, dan Rata-rata tiap metrik, port, total trafik, dan SLA">
                  <FileSpreadsheet size={12} /> Excel
                </button>
                <button className="btn btn-sm-outline" onClick={() => { printNmsPdf(exportData())
                  audit('Ekspor report monitoring', { obj: asset.code, text: `${asset.name} (PDF)` }) }}
                  title="Grafik sepanjang rentang terpilih — simpan sebagai PDF dari dialog cetak">
                  <Printer size={12} /> PDF
                </button>
              </div>
              )}
            </div>
            {(asset.status === 'down' || asset.status === 'offline') && (
              <div role="status" style={{ marginBottom: 10, padding: '8px 10px', fontSize: 12, borderRadius: 'var(--radius)',
                background: 'var(--down-dim, #FEECEC)', border: '1px solid var(--down)', color: 'var(--down)', fontWeight: 600 }}>
                Perangkat tidak terjangkau{asset.seen ? ` — data terakhir ${asset.seen}` : ''}. Semua port tercatat down.
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {metrics.filter(m => m.key !== 'loss').map(m => {
                const v = lastOf(m.key)
                const label = m.key === 'mem' ? 'RAM' : m.key === 'disk' && vol ? `Disk (${vol})` : m.label
                return <Kpi key={m.key} label={label} value={`${v}${m.unit}`} color={metricColor(m, v)} />
              })}
              <Kpi wide label="Trafik in / out" value={`${mbps(bw.at(-1)?.in || 0)} / ${mbps(bw.at(-1)?.out || 0)}`}
                hint={`kapasitas ${mbps(kapasitas)}`} />
              <Kpi label="Port" value={`${ports.filter(p => p.status === 'up').length}/${ports.length} UP`}
                color={ports.some(p => p.status === 'down') ? 'var(--warn)' : 'var(--up)'} />
              <Kpi label="SLA" value={fmtPct(slaNow?.availability)}
                color={slaNow?.kontrak ? (slaNow.availability >= slaNow.target ? 'var(--up)' : 'var(--down)') : undefined}
                hint={slaNow?.kontrak ? `target ${fmtPct(slaNow.target)} · ${RISK_LABEL[slaNow.risk]}` : 'tanpa kontrak'} />
            </div>
          </div>

          <Section title="Metrik perangkat" sub={r.label}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 10 }}>
              {metrics.map(m => <MetricCard key={m.key} asset={asset} metric={m} range={view} />)}
            </div>
          </Section>

          <Section title="Interface" sub={`${ports.length} port · in & out per port`}>
            <div style={{ border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', overflow: 'auto', marginBottom: 10 }}>
              <div className="table-container"><table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr style={{ background: 'var(--bg-overlay)' }}>
                  {['Port', 'Status', 'Speed', 'In (Mbps)', 'Out (Mbps)', 'Util', 'Error'].map(h =>
                    <th key={h} style={{ padding: '7px 8px', textAlign: 'left', fontSize: 10, textTransform: 'uppercase',
                      letterSpacing: '.05em', color: 'var(--text-300)', borderBottom: '1px solid var(--border-dim)' }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {ports.map(p => {
                    const td = { padding: '7px 8px', fontSize: 11.5, borderBottom: '1px solid var(--border-dim)', fontFamily: 'var(--font-mono)' }
                    return (
                      <tr key={p.name}>
                        <td style={td}>{p.name}</td>
                        <td style={td}><span className={`badge ${p.status === 'up' ? 'badge-up' : 'badge-critical'}`} style={{ fontSize: 9.5 }}>{p.status === 'up' ? 'UP' : 'DOWN'}</span></td>
                        <td style={{ ...td, color: 'var(--text-300)' }}>{mbps(p.speed)}</td>
                        <td style={td}>{p.in_mbps}</td>
                        <td style={td}>{p.out_mbps}</td>
                        <td style={{ ...td, color: p.util > 85 ? 'var(--down)' : p.util > 70 ? 'var(--warn)' : undefined }}>{p.util}%</td>
                        <td style={{ ...td, color: p.errors ? 'var(--warn)' : 'var(--text-300)' }}>{p.errors}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table></div>
            </div>
            {ports.length < MIN_PORTS && (
              <div style={{ fontSize: 11, color: 'var(--warn)', marginBottom: 8 }}>
                Perangkat ini melaporkan kurang dari {MIN_PORTS} port.
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 10 }}>
              {ports.map(p => <PortChart key={p.name} asset={asset} port={p} range={view} />)}
            </div>
          </Section>

          <Section title="Total trafik perangkat" sub="jumlah semua port yang UP">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <Kpi wide label="In rata-rata / max" value={`${mbps(bwIn?.avg || 0)} / ${mbps(bwIn?.max || 0)}`} />
              <Kpi wide label="Out rata-rata / max" value={`${mbps(bwOut?.avg || 0)} / ${mbps(bwOut?.max || 0)}`} />
              <Kpi label="Kapasitas port UP" value={mbps(kapasitas)} />
            </div>
            <div style={{ height: 180, margin: '0 -6px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={bw} margin={{ top: 6, right: 8, bottom: 0, left: -6 }}>
                  <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="t" tick={AXIS} interval="preserveStartEnd" minTickGap={44} axisLine={false} tickLine={false} />
                  <YAxis tick={AXIS} axisLine={false} tickLine={false} width={56} />
                  <Tooltip contentStyle={TIP} formatter={(v, k) => [mbps(v), k === 'in' ? 'In' : 'Out']} />
                  <Legend wrapperStyle={{ fontSize: 10.5 }} formatter={(k) => k === 'in' ? 'In' : 'Out'} />
                  <Area type="monotone" dataKey="in" stroke="var(--cyan)" fill="var(--cyan)" fillOpacity={0.12} strokeWidth={1.6} isAnimationActive={false} />
                  <Area type="monotone" dataKey="out" stroke="var(--up)" fill="var(--up)" fillOpacity={0.1} strokeWidth={1.6} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 8, lineHeight: 1.5 }}>
              {BANDWIDTH_RULE.catatan}
            </div>
          </Section>

          <Section title="SLA — Availability"
            sub={slaNow?.kontrak ? `Kontrak SLA · ${slaNow.periodeLabel}` : `Tanpa kontrak · ${slaNow?.periodeLabel}`}
            right={onNavigate && (
              <button className="btn btn-sm-ghost" onClick={() => onNavigate('sla-contracts')}>
                <FileText size={12} /> Kontrak SLA
              </button>
            )}>
            {slaNow?.kontrak && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <Kpi label="Target" value={fmtPct(slaNow.target)} />
                <Kpi label="Availability berjalan" value={fmtPct(slaNow.availability)}
                  color={slaNow.availability >= slaNow.target ? 'var(--up)' : 'var(--down)'} />
                <Kpi label="Proyeksi akhir periode" value={fmtPct(slaNow.projected)}
                  color={slaNow.projected >= slaNow.target ? 'var(--up)' : 'var(--down)'} />
                <Kpi label="Tingkat risiko" value={RISK_LABEL[slaNow.risk]} color={RISK_COLOR[slaNow.risk]} />
              </div>
            )}
            {!slaNow?.kontrak && (
              <div style={{ marginBottom: 10, padding: '8px 10px', fontSize: 12, borderRadius: 'var(--radius)',
                background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)', color: 'var(--text-200)' }}>
                Aset ini tidak punya Kontrak SLA pada rentang tanggal terpilih
                {slaNow?.kontrakTerakhir ? <> (kontrak terakhir: {slaNow.kontrakTerakhir})</> : null}.
                Availability dihitung untuk bulan tanggal "Sampai", 24 jam × hari, dikurangi Maintenance Window — tanpa target dan risiko.
              </div>
            )}
            {slaNow?.indikatif && (
              <div style={{ marginBottom: 10, fontSize: 11.5, color: 'var(--warn)', fontWeight: 600 }}>
                Kelengkapan data di bawah 95% — angka bersifat indikatif.
              </div>
            )}
            <div className="table-container"><table className="table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <tbody>
                {/* Angka yang sudah tampil sebagai kotak di atas tidak diulang di tabel. */}
                {(slaNow ? slaRows(slaNow) : [])
                  .filter(([k]) => !(slaNow.kontrak && ['Target', 'Availability berjalan', 'Proyeksi akhir periode', 'Tingkat risiko'].includes(k)))
                  .map(([k, v]) => (
                  <tr key={k}>
                    <td style={{ padding: '6px 8px', width: 230, color: 'var(--text-300)', borderBottom: '1px solid var(--border-dim)', verticalAlign: 'top' }}>{k}</td>
                    <td style={{ padding: '6px 8px', borderBottom: '1px solid var(--border-dim)',
                      fontWeight: k === 'Availability berjalan' ? 700 : 400 }}>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginTop: 8, lineHeight: 1.5 }}>
              {slaNow?.kontrak && <>Metode proyeksi: {slaNow.metode}.<br /></>}
              Dihitung dengan mesin yang sama dengan halaman Kontrak SLA, Dashboard Finansial IT, dan Wallboard.
              Eksposur penalti (rupiah) ada di Kontrak SLA dan Dashboard Finansial IT.
            </div>
          </Section>
        </div>
        )}
      </div>
      )}
    </div>
  )
}
