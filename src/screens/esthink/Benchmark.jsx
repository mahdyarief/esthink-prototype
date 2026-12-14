import { useState } from 'react'
import { Star, Trophy, Users, Database, Ban } from 'lucide-react'
import {
  ScatterChart, Scatter, XAxis, YAxis, ZAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, ReferenceLine, LabelList,
} from 'recharts'
import {
  EsthinkPage, KpiCard, SectionCard, QualityBadge, InlineNotice, AiNarrative,
  MethodologyTip, useMockLoad, TableSkeleton, ErrorState, EmptyState,
} from './_shared'
import { BENCHMARK, BENCHMARK_FNB, METHODOLOGY, cohortOf, outletById } from '../../lib/esthinkData'
import { loadBaselines, activeBaseline } from '../../lib/esthinkBaseline'

const median = arr => {
  const s = [...arr].sort((a, b) => a - b); const n = s.length
  if (!n) return 0
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2
}
const idn = (n, d = 2) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: d })
// Inisial outlet untuk label titik pada quadrant (mis. "Kelapa Gading Flagship" → "KGF").
const initials = name => name.replace(/[—–-]/g, ' ').split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 3).toUpperCase()

// Konfigurasi per-domain — memaksa cohort tidak lintas domain (FR-H02).
const DOMAINS = {
  retail: {
    label: 'Retail', data: BENCHMARK,
    primaryKey: 'conv', primaryLabel: 'Conversion', primaryUnit: '%', primaryFmt: v => `${idn(v, 1)}%`,
    secondaryKey: 'rpv', secondaryLabel: 'RPV', secondaryFmt: v => `Rp ${idn(v, 0)}rb`,
    yLabel: 'Conversion Rate (%)', methodology: METHODOLOGY.conversion,
    gapFmt: v => `${v >= 0 ? '+' : ''}${idn(v, 1)}pp`, yPad: 3, yDigits: 1,
  },
  fnb: {
    label: 'F&B', data: BENCHMARK_FNB,
    primaryKey: 'billRatio', primaryLabel: 'Bill-Ratio', primaryUnit: '', primaryFmt: v => idn(v, 2),
    secondaryKey: 'rpov', secondaryLabel: 'RPOV', secondaryFmt: v => `Rp ${idn(v, 0)}rb`,
    yLabel: 'Bill-to-Visitor Ratio', methodology: METHODOLOGY.billRatio,
    gapFmt: v => `${v >= 0 ? '+' : ''}${idn(v, 2)}`, yPad: 0.08, yDigits: 2,
  },
}
// Nama & tindakan tiap kuadran (sumbu X = traffic, sumbu Y = performa; garis
// pembagi = median cohort). Nama wajib berbeda per kuadran dan memakai kata
// "performa" agar netral domain — F&B tidak boleh menyebut conversion.
const QUADRANTS = [
  { id: 'tl', pos: { top: 6, left: 64 },     align: 'left',  color: 'var(--warn)', name: 'Performa baik, traffic rendah',     hint: 'Tinjau lokasi, jam buka, dan promosi' },
  { id: 'tr', pos: { top: 6, right: 14 },    align: 'right', color: 'var(--up)',   name: 'Kandidat replikasi',                hint: 'Pelajari dan tiru di outlet lain' },
  { id: 'bl', pos: { bottom: 40, left: 64 }, align: 'left',  color: 'var(--down)', name: 'Perlu perhatian',                   hint: 'Tinjau menyeluruh' },
  { id: 'br', pos: { bottom: 40, right: 14 },align: 'right', color: 'var(--info)', name: 'Traffic tinggi, performa tertinggal', hint: 'Periksa antrean, staf, dan tata letak' },
]

const SOURCES = ['Cohort median', 'Target internal', 'Historical']
const SOURCE_SHORT = { 'Cohort median': 'median', 'Target internal': 'target', 'Historical': 'historis' }

const Trend = ({ t }) =>
  t === 'up' ? <span title="naik" style={{ color: 'var(--up)' }}>▲</span> :
  t === 'down' ? <span title="turun" style={{ color: 'var(--down)' }}>▼</span> :
  <span title="stabil" style={{ color: 'var(--text-300)' }}>▬</span>

export default function Benchmark({ onNavigate, role, navParams }) {
  const [domainId, setDomainId] = useState('retail')
  const [cohort, setCohort] = useState('all')
  const [source, setSource] = useState('Cohort median')
  const { loading, error, ready, reload } = useMockLoad('ok')

  const D = DOMAINS[domainId]
  const cohortOptions = [...new Set(D.data.map(r => cohortOf(r.format)))]
  const rows = cohort === 'all' ? D.data : D.data.filter(r => cohortOf(r.format) === cohort)
  const included = rows.filter(r => !r.excluded)
  const excluded = rows.filter(r => r.excluded)

  const primVals = included.map(r => r[D.primaryKey]).filter(v => v != null)
  const trafVals = included.map(r => r.traffic).filter(v => v != null)
  const medPrimary = median(primVals)
  const medTraffic = median(trafVals)

  // Tiga sumber benchmark (FR-H05). Dua dihitung dari data, satu diisi admin
  // di Outlets & Domain Pack. Nilai null berarti sumber itu tidak tersedia —
  // opsinya dinonaktifkan, bukan diganti angka patokan yang bukan milik tenant.
  // Baseline historis melekat pada OUTLET dan ditetapkan Org Admin di
  // Outlets & Domain Pack (PRD §6.9). Outlet tanpa baseline → gap N/A.
  const baselines = loadBaselines()
  const baselineOf = r => activeBaseline(r.id, baselines)?.value ?? null
  const prevVals = included.map(baselineOf).filter(v => v != null)
  const noBaseline = included.filter(r => baselineOf(r) == null)
  // Target internal melekat pada OUTLET, bukan cohort — dua outlet sekohort
  // boleh punya target berbeda. Gap tiap baris karena itu dihitung terhadap
  // targetnya sendiri; nilai median di bawah hanya untuk garis acuan grafik.
  const targetOf = r => outletById(r.id)?.targetPrimary ?? null
  const targetVals = included.map(targetOf).filter(v => v != null)
  const REFS = {
    'Cohort median': primVals.length ? medPrimary : null,
    'Target internal': targetVals.length ? median(targetVals) : null,
    'Historical': prevVals.length ? median(prevVals) : null,
  }
  const perOutletRef = s => s === 'Target internal' || s === 'Historical'
  const activeSource = REFS[source] == null ? 'Cohort median' : source
  const reference = REFS[activeSource] ?? 0

  // Ranking dihitung ulang berdasarkan primary KPI (desc); excluded tidak diranking.
  const ranked = [...included].sort((a, b) => b[D.primaryKey] - a[D.primaryKey])
  const top = ranked[0]

  // Titik quadrant (lewati excluded / data tidak valid).
  const points = included
    .filter(r => r.traffic != null && r[D.primaryKey] != null)
    .map(r => ({ x: r.traffic, y: r[D.primaryKey], label: initials(r.name), name: r.name }))
  const xMax = Math.max(...trafVals, 1)
  const yMin = Math.min(...primVals, reference)
  const yMax = Math.max(...primVals, reference)
  // Batas sumbu Y DIBULATKAN dulu. Tanpa ini, 0.66 - 0.08 menghasilkan
  // 0.5800000000000001 dan Recharts mencetaknya apa adanya — angka panjang yang
  // terpotong lebar sumbu, sehingga yang terlihat hanya ekornya ("00001").
  const yRound = v => Number(v.toFixed(D.yDigits))
  const yDomain = [Math.max(0, yRound(yMin - D.yPad)), yRound(yMax + D.yPad)]

  const enoughCohort = included.length >= 2

  const switchDomain = id => { setDomainId(id); setCohort('all'); setSource('Cohort median') }

  return (
    <EsthinkPage
      title="Benchmarking"
      subtitle="Perbandingan outlet dalam cohort sebanding — ranking, quadrant, gap"
      actions={
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select className="select" aria-label="Cohort" value={cohort} onChange={e => setCohort(e.target.value)}
            style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }}>
            <option value="all">Semua cohort {D.label}</option>
            {cohortOptions.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          {Object.entries(DOMAINS).map(([id, d]) => (
            <button key={id} onClick={() => switchDomain(id)}
              className={`btn-sm${domainId === id ? '' : '-outline'}`}>{d.label}</button>
          ))}
        </div>
      }
    >
      <div style={{ marginBottom: 16 }}>
        <InlineNotice tone="info">
          Cohort mengikuti domain & format outlet. Retail tidak dibandingkan dengan F&B; QSR tidak default dibanding full-service.
        </InlineNotice>
      </div>

      {/* KPI cohort */}
      <div className="g4 mb-4">
        <KpiCard label="Outlet dalam Cohort" value={included.length} tone="cyan" icon={Users}
          sub={`domain ${D.label} · dari ${rows.length} terdaftar`}/>
        <KpiCard label={`Median ${D.primaryLabel}`} value={D.primaryFmt(medPrimary)} tone="up"
          methodology={D.methodology} quality="partial" sub="acuan cohort"/>
        <KpiCard label="Sumber Benchmark" value={activeSource} tone="text" icon={Database}
          sub="dasar perhitungan gap"/>
        <KpiCard label="Outlet Dikecualikan" value={excluded.length} tone={excluded.length ? 'warn' : 'up'} icon={Ban}
          sub={excluded.length ? 'quality gate / lisensi' : 'semua outlet valid'}/>
      </div>

      {!enoughCohort ? (
        <div className="card">
          <EmptyState icon={Users} title="Cohort belum cukup untuk dibandingkan"
            hint={`${cohort === 'all' ? `Domain ${D.label}` : `Cohort ${cohort}`} hanya memiliki ${included.length} outlet valid. Benchmarking membutuhkan minimal 2 outlet non-excluded dalam cohort sebanding.`}
            action={<button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-outlets')}>Kelola Outlet</button>}/>
        </div>
      ) : (
        <>
          <div className="g21" style={{ marginBottom: 16, alignItems: 'start' }}>
            {/* ── Ranking table ──────────────────────────────────────────── */}
            <SectionCard
              title={`Ranking Outlet — ${cohort === 'all' ? `Semua cohort ${D.label}` : cohort}`}
              sub="diurutkan berdasarkan primary KPI; excluded tidak diranking"
              pad={false}
              actions={
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-300)' }}>Benchmark:</span>
                  <select className="select" aria-label="Sumber benchmark" value={activeSource} onChange={e => setSource(e.target.value)}
                    style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }}>
                    {SOURCES.map(s => (
                      <option key={s} value={s} disabled={REFS[s] == null}>
                        {s}{REFS[s] == null ? (s === 'Historical' ? ' — baseline belum ditetapkan' : ' — belum diatur')
                          : perOutletRef(s) ? ' (per outlet)'
                          : ` (${D.primaryFmt(REFS[s])})`}
                      </option>
                    ))}
                  </select>
                  <MethodologyTip meta={D.methodology}/>
                </div>
              }>
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th><th>Outlet</th><th>Cohort</th><th>{D.primaryLabel}</th>
                    <th>{D.secondaryLabel}</th><th>CSAT</th><th>Tren</th><th>Quality</th>
                    <th>Gap vs {SOURCE_SHORT[activeSource]}</th>
                  </tr>
                </thead>
                {loading ? <TableSkeleton cols={9} rows={4}/> : (
                  <tbody>
                    {ranked.map((r, i) => {
                      const base = activeSource === 'Historical' ? baselineOf(r)
                        : perOutletRef(activeSource) ? targetOf(r) : reference
                      const gap = base == null ? null : r[D.primaryKey] - base
                      return (
                        <tr key={r.id}>
                          <td style={{ fontFamily: 'var(--font-mono)', color: i === 0 ? 'var(--cyan)' : 'var(--text-300)', fontWeight: i === 0 ? 700 : 400 }}>{i + 1}</td>
                          <td style={{ fontWeight: 500, color: 'var(--text-100)', fontSize: 12.5 }}>
                            {i === 0 && <Trophy size={11} style={{ color: 'var(--warn)', marginRight: 5, verticalAlign: '-1px' }}/>}{r.name}
                          </td>
                          <td style={{ fontSize: 11, color: 'var(--text-300)' }}>{cohortOf(r.format)}</td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--cyan)', fontWeight: 600 }}>{D.primaryFmt(r[D.primaryKey])}</td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{D.secondaryFmt(r[D.secondaryKey])}</td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><Star size={10} style={{ color: 'var(--warn)' }}/>{idn(r.csat, 1)}</span>
                          </td>
                          <td style={{ fontSize: 13 }}><Trend t={r.trend}/></td>
                          <td><QualityBadge level={r.quality} small/></td>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: gap == null ? 'var(--text-300)' : gap >= 0 ? 'var(--up)' : 'var(--down)' }}
                            title={base == null ? (activeSource === 'Historical' ? 'Baseline outlet ini belum ditetapkan' : 'Target internal outlet ini belum diisi') : `Acuan: ${D.primaryFmt(base)}`}>
                            {gap == null ? 'N/A' : D.gapFmt(gap)}
                          </td>
                        </tr>
                      )
                    })}
                    {excluded.map(r => (
                      <tr key={r.id} style={{ opacity: 0.55 }}>
                        <td style={{ color: 'var(--text-300)' }}>—</td>
                        <td style={{ fontSize: 12.5, color: 'var(--text-200)' }}>{r.name}</td>
                        <td style={{ fontSize: 11, color: 'var(--text-300)' }}>{cohortOf(r.format)}</td>
                        <td colSpan={4} style={{ fontSize: 11, color: 'var(--text-300)', fontStyle: 'italic' }}>{r.excludeReason}</td>
                        <td><QualityBadge level={r.quality} small/></td>
                        <td><span className="badge badge-unknown">Dikecualikan</span></td>
                      </tr>
                    ))}
                  </tbody>
                )}
              </table>
              {/* Benchmarking hanya membaca baseline. Tempat menetapkannya di
                  Outlets & Domain Pack — tautannya disediakan di sini. */}
              {noBaseline.length > 0 && (activeSource === 'Historical' || REFS.Historical == null) && (
                <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border-dim)', fontSize: 11.5, color: 'var(--text-300)',
                  display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ flex: 1 }}>
                    Baseline historis belum ditetapkan untuk <b>{noBaseline.length} outlet</b>
                    {' '}({noBaseline.map(r => r.name).join(', ')}) — gap-nya tampil N/A.
                  </span>
                  {onNavigate && (
                    <button className="btn-sm-ghost" style={{ padding: '2px 8px', textDecoration: 'underline' }}
                      onClick={() => onNavigate('esthink-outlets')}>Atur di Outlets</button>
                  )}
                </div>
              )}
              {error && <div style={{ padding: 8 }}><ErrorState onRetry={reload}/></div>}
            </SectionCard>

            {/* ── Quadrant scatter ───────────────────────────────────────── */}
            <SectionCard title="Kuadran — Traffic vs Performa"
              sub={`Garis median cohort membentuk 4 kuadran${excluded.length ? ` (${excluded.length} outlet dikecualikan disembunyikan)` : ''}`}>
              <div style={{ position: 'relative' }}>
                <ResponsiveContainer width="100%" height={280}>
                  <ScatterChart margin={{ top: 16, right: 16, bottom: 12, left: 8 }}>
                    <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                    <XAxis type="number" dataKey="x" name="Traffic" domain={[0, Math.ceil(xMax * 1.12)]}
                      tick={{ fontSize: 9, fill: 'var(--text-300)' }} axisLine={false} tickLine={false}
                      tickFormatter={v => idn(v, 0)}
                      label={{ value: 'Traffic (pengunjung)', position: 'insideBottom', offset: -4, fontSize: 9, fill: 'var(--text-300)' }}/>
                    <YAxis type="number" dataKey="y" name={D.yLabel} domain={yDomain}
                      tick={{ fontSize: 9, fill: 'var(--text-300)' }} axisLine={false} tickLine={false}
                      tickFormatter={v => idn(v, D.yDigits)} width={56}
                      label={{ value: D.yLabel, angle: -90, position: 'insideLeft', offset: 4, style: { textAnchor: 'middle' }, fontSize: 9, fill: 'var(--text-300)' }}/>
                    <ZAxis range={[90, 90]}/>
                    <Tooltip cursor={{ strokeDasharray: '3 3' }}
                      contentStyle={{ background: 'var(--bg-overlay)', border: '1px solid var(--border-base)', fontSize: 11 }}
                      formatter={(v, n) => [n === 'Traffic' ? `${idn(v, 0)} org` : D.primaryFmt(v), n]}
                      labelFormatter={() => ''}/>
                    <ReferenceLine x={medTraffic} stroke="var(--border-bright)" strokeDasharray="4 3"/>
                    <ReferenceLine y={medPrimary} stroke="var(--border-bright)" strokeDasharray="4 3"/>
                    <Scatter data={points} fill="#5821B6">
                      <LabelList dataKey="label" position="top" style={{ fontSize: 9, fill: 'var(--text-200)', fontFamily: 'var(--font-mono)' }}/>
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
                {/* Label empat kuadran. Ditaruh cukup jauh dari sumbu supaya tidak
                    menimpa angka tick maupun judul sumbu. */}
                {QUADRANTS.map(q => (
                  <div key={q.id} style={{ position: 'absolute', ...q.pos, textAlign: q.align, maxWidth: '40%', pointerEvents: 'none' }}>
                    <div style={{ fontSize: 9.5, fontWeight: 700, color: q.color, lineHeight: 1.3 }}>{q.name}</div>
                    <div style={{ fontSize: 8.5, color: 'var(--text-300)', lineHeight: 1.3 }}>{q.hint}</div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginTop: 8, lineHeight: 1.5 }}>
                Kanan atas = <b style={{ color: 'var(--up)' }}>Kandidat replikasi</b>. Kiri bawah = <b style={{ color: 'var(--down)' }}>Perlu perhatian</b>.
              </div>
            </SectionCard>
          </div>

          {/* Positive outlier (FR-H06) */}
          <AiNarrative cites={`${top.name} · ${D.primaryLabel} ${D.primaryFmt(top[D.primaryKey])} · traffic ${idn(top.traffic, 0)}`}>
            <b>{top.name}</b> memimpin cohort {D.label} dengan {D.primaryLabel} <b>{D.primaryFmt(top[D.primaryKey])}</b>
            {top.traffic >= medTraffic ? ' pada traffic di atas median cohort' : ''} —
            {top[D.primaryKey] - reference >= 0 ? ` unggul ${D.gapFmt(top[D.primaryKey] - reference)} vs ${SOURCE_SHORT[activeSource]}.` : '.'} Positive outlier ini menjadi <b>kandidat replikasi</b>: tinjau layout, staffing, dan bauran promo-nya untuk diterapkan ke outlet cohort yang tertinggal.
          </AiNarrative>
        </>
      )}
    </EsthinkPage>
  )
}
