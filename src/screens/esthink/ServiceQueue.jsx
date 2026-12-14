// ============================================================================
// Service & Queue — PRD Service & Queue Fase 1 (FSD v1.3 §6, SQ-01..SQ-11).
// Prinsip:
//  - Status SP dari alert rule; batas & target dari konfigurasi service point.
//  - Measured (Vision) dan Proxy (KDS) tidak pernah digabung (BR-SQ-04).
//  - POS/KDS hanya lewat import → mode live hanya Vision (BR-SQ-07).
//  - Kolom yang bergantung kemampuan vendor disembunyikan bila tidak didukung.
//  - Staffing ditahan sampai PoC staff count lulus (Fase 3).
// ============================================================================
import { useMemo, useState } from 'react'
import { Clock, AlertTriangle, Layers, ShieldCheck, Users, Settings2, ExternalLink, Table2, Car } from 'lucide-react'
import { BarChart, Bar, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'
import {
  EsthinkPage, KpiCard, SectionCard, MethodologyTip, Tabs,
  InlineNotice, useMockLoad, TableSkeleton, EmptyState, ErrorState, StatCell,
} from './_shared'
import { IntelFilterBar, useIntelFilter, DeltaText } from './IntelFilterBar'
import { OUTLETS, QUEUES, METHODOLOGY, SERVICE_POINTS, ZONES, formatDomain } from '../../lib/esthinkData'
import { useSpConfigs, useSpTemplates, spConfigStatus, fmtSla } from '../../lib/spConfig'
import {
  capsOf, KDS_PROXY, domainOfSp, HOURS, hourlySeries, dailySeries, nowHour, nowHHMM, SPIKES, spById, diningOf, driveThruOf,
} from '../../lib/esthinkQueue'
import { todayISO, addDays, rangeDays, fmtTanggal } from '../../lib/intelFilter'

// Urutan warna mengikuti desain: merah, biru, kuning, lalu ungu & hijau.
const SERIES_COLORS = ['#EF4444', '#3B82F6', '#F59E0B', '#A78BFA', '#22C55E']
const scoreColor = s => s > 70 ? 'var(--down)' : s > 40 ? 'var(--warn)' : 'var(--up)'
const STATUS_RANK = { critical: 0, warn: 1, ok: 2, na: 3 }
const QUEUE_STATUS = {
  critical: <span className="badge badge-critical">KRITIS</span>,
  warn: <span className="badge badge-warn">PERINGATAN</span>,
  ok: <span className="badge badge-up">NORMAL</span>,
  na: <span className="badge badge-unknown" title="Batas antrean belum dikonfigurasi">N/A</span>,
}
const parseWait = s => { const m = /(\d+)m(?:\s*(\d+)s)?/.exec(s || ''); return m ? (+m[1]) * 60 + (+(m[2] || 0)) : null }
const fmtWait = sec => sec == null ? 'N/A' : `${Math.floor(sec / 60)}m ${String(Math.round(sec % 60)).padStart(2, '0')}s`
const MONO = { fontFamily: 'var(--font-mono)', fontSize: 12 }

// Bottleneck score (FSD §6.4) dengan fallback A-04: bila waktu tunggu N/A,
// skor hanya dari komponen antrean (bobot 100%).
function bottleneck(len, thr, waitSec, slaSec) {
  if (!(thr > 0)) return null
  const q = Math.min(len / thr, 2) / 2
  if (waitSec == null || !(slaSec > 0)) return Math.round(100 * q)
  const w = Math.min(waitSec / slaSec, 2) / 2
  return Math.round(100 * (0.5 * q + 0.5 * w))
}

// Simulasi rule Queue Overload (keputusan PO 18 Nov 2026, BR-SQ-02):
// Peringatan = antrean > batas; Kritis = antrean > 1,5× batas, atau waktu
// tunggu > target bila kamera mengirimnya. Di produksi status datang dari
// rule engine dan sudah memperhitungkan durasi minimum; snapshot dummy di sini
// dianggap sudah bertahan ≥ durasi minimum.
const CRITICAL_MULTIPLIER = 1.5
function queueStatus(len, cfg, waitSec) {
  if (len > CRITICAL_MULTIPLIER * cfg.queueThreshold) return 'critical'
  if (waitSec != null && cfg.slaSec > 0 && waitSec > cfg.slaSec) return 'critical'
  if (len > cfg.queueThreshold) return 'warn'
  return 'ok'
}

// Tooltip tren: per SP tampil nilai, jam puncak (mode harian) & pembanding batas.
function TrendTooltip({ active, payload, daily, cfgOf, colors, chosen }) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-base)', borderRadius: 8, fontSize: 12, padding: '8px 10px', minWidth: 210 }}>
      <div style={{ fontWeight: 600, color: 'var(--text-100)', marginBottom: 6 }}>
        {row.label}{row.partial && <span style={{ color: 'var(--text-300)', fontWeight: 400 }}> · s.d. {nowHHMM()} (berjalan)</span>}
      </div>
      {chosen.map((id, i) => {
        const v = row[id]
        const thr = cfgOf(spById(id))?.queueThreshold
        const over = v != null && thr > 0 && v > thr
        return (
          <div key={id} style={{ display: 'flex', alignItems: 'baseline', gap: 6, padding: '2px 0' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: colors[i % colors.length], display: 'inline-block', flexShrink: 0 }}/>
            <span style={{ color: 'var(--text-200)', flex: 1 }}>{spById(id)?.name}</span>
            {v == null
              ? <span style={{ color: 'var(--text-300)' }}>Tidak ada data</span>
              : <span style={{ fontFamily: 'var(--font-mono)', color: over ? 'var(--down)' : 'var(--text-100)' }}>
                  {daily ? 'Puncak ' : ''}{v} org{daily && row[`${id}__at`] ? ` · ${row[`${id}__at`]}` : ''}
                  <span style={{ color: 'var(--text-300)' }}>{thr > 0 ? ` · batas ${thr}${over ? ` (+${v - thr})` : ''}` : ''}</span>
                </span>}
          </div>
        )
      })}
    </div>
  )
}

export default function EsthinkServiceQueue({ onNavigate }) {
  const f = useIntelFilter({ comparison: 'weekOnly' })
  const { loading, error, ready, reload } = useMockLoad('ok')
  const spConfigs = useSpConfigs()
  const go = (id, p) => onNavigate?.(id, p)

  const today = todayISO()
  const isLive = f.to === today
  const days = rangeDays(f.from, f.to)

  // ── Tab domain (SQ-01): tab tanpa outlet dalam scope di-disable ──────────
  const outletsInScope = f.outlet === 'all' ? OUTLETS.filter(o => o.status === 'active') : OUTLETS.filter(o => o.id === f.outlet)
  const domainsAvail = new Set(outletsInScope.map(o => formatDomain(o.format)))
  const [domainPick, setDomain] = useState('retail')
  const domain = domainsAvail.has(domainPick) ? domainPick : (domainsAvail.has('retail') ? 'retail' : 'fnb')

  const inScope = sp => (f.outlet === 'all' || sp.outletId === f.outlet) && domainOfSp(sp) === domain
  const sps = SERVICE_POINTS.filter(inScope)
  const cfgOf = sp => spConfigs[sp.id]
  const configured = sps.filter(sp => spConfigStatus(cfgOf(sp)) !== 'missing')
  const unconfigured = sps.filter(sp => spConfigStatus(cfgOf(sp)) === 'missing')

  // Baris live: QUEUES dummy dipetakan ke master SP. Status mengikuti aturan
  // Peringatan/Kritis di atas, N/A bila batas belum dikonfigurasi.
  const rows = sps.map(sp => {
    const q = QUEUES.find(x => x.outletId === sp.outletId && x.sp === sp.name)
    const cfg = cfgOf(sp)
    const caps = capsOf(sp.outletId)
    const waitSec = caps.waitMeasured ? parseWait(q?.avgWait) : null
    const missing = spConfigStatus(cfg) === 'missing'
    return {
      sp, q, cfg, caps, waitSec,
      length: q?.length ?? 0,
      status: missing ? 'na' : queueStatus(q?.length ?? 0, cfg, waitSec),
      score: missing ? null : bottleneck(q?.length ?? 0, cfg.queueThreshold, waitSec, cfg.slaSec),
    }
  }).sort((a, b) => (STATUS_RANK[a.status] - STATUS_RANK[b.status]) || ((b.score ?? -1) - (a.score ?? -1)))

  const anyMaxWait = rows.some(r => r.caps.maxWait)
  const anyAbandoned = rows.some(r => r.caps.abandoned)
  const anyMeasured = rows.some(r => r.caps.waitMeasured)

  // ── Seri tren & kepatuhan batas antrean ─────────────────────────────────
  const dates = useMemo(() => Array.from({ length: days }, (_, i) => addDays(f.from, i)), [f.from, days])
  // null = jam/hari tanpa data (bukan 0); mode hari ini dipotong di jam berjalan.
  const liveHour = isLive ? nowHour() : undefined
  const dailyOf = sp => dailySeries(sp.id, dates, today)
  const seriesOf = sp => (days === 1 ? hourlySeries(sp.id, liveHour) : dailyOf(sp).map(d => d.max))
  const known = arr => arr.filter(v => v != null)
  const peakOf = sp => Math.max(0, ...known(seriesOf(sp)))
  const spikesInRange = SPIKES.filter(s => {
    const sp = spById(s.spId)
    return sp && inScope(sp) && s.date >= f.from && s.date <= f.to
  })

  // Kepatuhan batas antrean (A-03): % bucket dengan antrean ≤ batas, hanya SP
  // yang sudah dikonfigurasi. Basis antrean, bukan waktu tunggu.
  const compliance = useMemo(() => {
    let ok = 0, n = 0
    configured.forEach(sp => {
      const thr = cfgOf(sp).queueThreshold
      known(seriesOf(sp)).forEach(v => { n += 1; if (v <= thr) ok += 1 })
    })
    return n ? Math.round((ok / n) * 1000) / 10 : null
  }, [configured.map(s => s.id).join(), spConfigs, days, f.from]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Pemilih service point untuk tren (SQ-08): default top 3, maks 5 ─────
  const ranked = [...configured].sort((a, b) => peakOf(b) - peakOf(a))
  const [picked, setPicked] = useState(null)
  const chosen = (picked || ranked.slice(0, 3).map(s => s.id)).filter(id => sps.some(s => s.id === id))
  const togglePick = id => {
    const cur = chosen
    const next = cur.includes(id) ? cur.filter(x => x !== id) : (cur.length >= 5 ? cur : [...cur, id])
    setPicked(next)
  }
  // Mode 1 hari: titik per jam (hari ini hanya sampai jam berjalan).
  // Mode >1 hari: titik = puncak harian + jam terjadinya; hari ini = partial.
  const hourAxis = isLive ? HOURS.filter(h => h <= liveHour) : HOURS
  const chartData = days === 1
    ? hourAxis.map((h, i) => {
        const row = { x: `${h}:00`, label: `${fmtTanggal(f.from)} · ${h}:00–${h}:59`, partial: false }
        chosen.forEach(id => { row[id] = seriesOf(spById(id))[i] })
        return row
      })
    : dates.map((d, i) => {
        const row = { x: fmtTanggal(d), label: fmtTanggal(d), partial: d === today }
        chosen.forEach(id => {
          const p = dailyOf(spById(id))[i]
          row[id] = p.max
          row[`${id}__at`] = p.at
        })
        return row
      })
  const hasGap = chartData.some(r => chosen.some(id => r[id] == null))
  // Garis batas: satu garis per nilai batas; SP dengan batas sama digabung.
  const thrGroups = []
  chosen.forEach((id, i) => {
    const v = cfgOf(spById(id))?.queueThreshold
    if (!(v > 0)) return
    const g = thrGroups.find(t => t.v === v)
    if (g) g.ids.push(id)
    else thrGroups.push({ v, ids: [id], color: SERIES_COLORS[i % SERIES_COLORS.length] })
  })
  const shortName = id => spById(id)?.name || id
  const thrLabel = g => {
    const names = g.ids.map(shortName)
    const joined = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
    return `Batas ${joined} · ${g.v}`
  }

  // ── KPI ─────────────────────────────────────────────────────────────────
  const activeNow = rows.filter(r => r.status !== 'na' && r.length > 0).length
  const criticalNow = rows.filter(r => r.status === 'critical').length
  const spikeSpCount = new Set(spikesInRange.map(s => s.spId)).size
  const criticalEpisodes = spikesInRange.filter(s => s.severity === 'critical').length
  const measuredRows = rows.filter(r => r.waitSec != null)
  const measuredAvg = measuredRows.length ? measuredRows.reduce((s, r) => s + r.waitSec, 0) / measuredRows.length : null
  const kdsOutlets = outletsInScope.filter(o => KDS_PROXY[o.id])
  const kds = domain === 'fnb' && kdsOutlets.length ? KDS_PROXY[kdsOutlets[0].id] : null
  const [tab, setTab] = useState('live')

  return (
    <EsthinkPage title="Service & Queue" subtitle="Panjang antrean, waktu tunggu, dan kepatuhan target layanan per service point">
      <IntelFilterBar f={f} outlets={OUTLETS} modeLabel={days === 1 ? '1 hari · per jam' : `${days} hari · puncak harian`}/>

      {/* SQ-01 Tab domain */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }} role="tablist" aria-label="Domain">
        {[['retail', 'Retail'], ['fnb', 'F&B']].map(([id, label]) => {
          const disabled = !domainsAvail.has(id)
          return (
            <button key={id} role="tab" aria-selected={domain === id} disabled={disabled}
              title={disabled ? `Tidak ada outlet ${label} dalam pilihan outlet` : undefined}
              className={`btn-sm${domain === id ? '' : '-outline'}`}
              onClick={() => { setDomain(id); setPicked(null) }}>{label}</button>
          )
        })}
      </div>

      {/* SQ-03 Banner metodologi antrean */}
      <div style={{ marginBottom: 14 }}>
        <InlineNotice tone="info" icon={Clock}>
          Waktu tunggu <b>Measured</b> berasal dari kamera (Vision); <b>Proxy</b> berasal dari import KDS (H-1) dan tidak digabung dengan Measured.
          {isLive ? ' Mode hari ini hanya memakai data kamera.' : ` Rentang ${fmtTanggal(f.from)} – ${fmtTanggal(f.to)}.`}
        </InlineNotice>
      </div>

      {unconfigured.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <InlineNotice tone="warn">
            {unconfigured.map(s => s.name).join(', ')} belum punya batas antrean — status, spike, dan kepatuhannya tidak dihitung.{' '}
            <a href="#" onClick={e => { e.preventDefault(); go('esthink-zones') }} style={{ color: 'inherit', fontWeight: 600 }}>Lengkapi konfigurasi</a>
          </InlineNotice>
        </div>
      )}

      {/* SQ-04..SQ-07 KPI */}
      <div className="g4 mb-4">
        {isLive ? (
          <KpiCard label="Service Point Antre" value={`${activeNow}/${configured.length}`} tone="cyan" icon={Layers}
            sub={`antrean > 0 saat ini · ${sps.length} SP ${domain === 'fnb' ? 'F&B' : 'Retail'}`}/>
        ) : (
          <KpiCard label="SP Pernah Melewati Batas" value={`${spikeSpCount}/${configured.length}`} tone="cyan" icon={Layers}
            sub={`punya ≥ 1 spike dalam ${days} hari`}/>
        )}
        {isLive ? (
          <KpiCard label="SP Kritis Sekarang" value={String(criticalNow)} tone={criticalNow ? 'down' : 'up'} icon={AlertTriangle}
            sub={criticalNow ? 'alert critical aktif' : 'tidak ada alert critical'}/>
        ) : (
          <KpiCard label="Episode Kritis" value={String(criticalEpisodes)} tone={criticalEpisodes ? 'down' : 'up'} icon={AlertTriangle}
            sub={`dari ${spikesInRange.length} spike tercatat`}/>
        )}
        <KpiCard label="Avg Wait — Measured" value={fmtWait(measuredAvg)} na={measuredAvg == null} tone="warn" icon={Clock}
          methodology={METHODOLOGY.waitTime} quality={measuredAvg == null ? undefined : 'good'}
          sub={
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span>{measuredAvg == null ? 'kamera outlet ini tidak mengirim durasi tunggu' : `kamera · ${measuredRows.length} SP`}</span>
              <span>
                Proxy KDS:{' '}
                {domain === 'retail'
                  ? 'N/A — tidak ada KDS untuk Retail'
                  : kds
                    ? <b style={{ color: 'var(--text-100)' }}>{fmtWait(kds.avgSec)}</b>
                    : 'belum ada import'}
                {kds && domain === 'fnb' && <> · s.d. {fmtTanggal(kds.lastDate)} · KDS {kds.daysImported}/{kds.daysTotal} hari</>}
              </span>
            </span>
          }/>
        <KpiCard label="Kepatuhan Batas Antrean" value={compliance == null ? 'N/A' : `${String(compliance).replace('.', ',')}%`}
          na={compliance == null} tone="up" icon={ShieldCheck}
          methodology={{
            formula: 'Bucket dengan antrean ≤ batas ÷ bucket valid',
            coverage: `${configured.length} dari ${sps.length} SP terkonfigurasi`,
            freshness: isLive ? 'Vision, live' : 'Vision, historis',
            caveat: 'Basis antrean, bukan waktu tunggu (FR-E03). Usulan PRD — menunggu persetujuan PO.',
          }}
          sub={<><span>basis antrean ·</span><DeltaText value={f.compare === 'week' ? 3 : null} pp/>{f.compare === 'week' && <> vs minggu lalu</>}</>}/>
      </div>

      {/* SQ-08 Tren panjang antrean */}
      <SectionCard
        title="Tren Panjang Antrean"
        sub={days === 1
          ? `1 hari · per jam · ${isLive ? `hari ini s.d. ${nowHHMM()}` : fmtTanggal(f.from)} · nilai = puncak antrean di jam itu`
          : `${days} hari · puncak harian · nilai = antrean tertinggi di hari itu${dates.includes(today) ? ' · hari ini masih berjalan' : ''}`}
        actions={<MethodologyTip meta={METHODOLOGY.waitTime}/>} style={{ marginBottom: 16 }}>
        {loading && <div style={{ height: 260 }}/>}
        {error && <ErrorState onRetry={reload}/>}
        {ready && chosen.length === 0 && <EmptyState icon={Layers} title="Belum ada service point terkonfigurasi" hint="Atur batas antrean di Zona & Service Point untuk menampilkan tren."/>}
        {ready && chosen.length > 0 && (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData} barGap={4} barCategoryGap="30%" margin={{ top: 16, right: 16 }}>
              <XAxis dataKey="x" tick={{ fontSize: 10, fill: 'var(--text-300)' }} axisLine={false} tickLine={false}/>
              <YAxis tick={{ fontSize: 10, fill: 'var(--text-300)' }} axisLine={false} tickLine={false} width={28} allowDecimals={false}/>
              <Tooltip cursor={{ fill: 'rgba(124,77,214,.12)' }}
                content={<TrendTooltip daily={days > 1} cfgOf={cfgOf} colors={SERIES_COLORS} chosen={chosen}/>}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="4 4" vertical={false}/>
              {thrGroups.map(g => (
                <ReferenceLine key={`thr-${g.v}`} y={g.v} stroke={g.ids.length === 1 ? g.color : 'var(--text-200)'} strokeDasharray="5 4"
                  label={{ value: thrLabel(g), fill: g.ids.length === 1 ? g.color : 'var(--text-200)', fontSize: 10, fontWeight: 600, position: 'insideTopRight' }}/>
              ))}
              {chosen.map((id, i) => (
                <Bar key={id} dataKey={id} name={spById(id)?.name} fill={SERIES_COLORS[i % SERIES_COLORS.length]}
                  barSize={days === 1 ? 4 : 6} radius={[2, 2, 0, 0]} isAnimationActive={false}>
                  {chartData.map(r => <Cell key={r.x} fillOpacity={r.partial ? 0.4 : 1}/>)}
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        )}
        {ready && chosen.length > 0 && (hasGap || chartData.some(r => r.partial)) && (
          <div style={{ fontSize: 11, color: 'var(--text-300)', textAlign: 'center', marginTop: 4 }}>
            {hasGap && 'Celah = tidak ada data (mis. kamera offline), bukan 0 orang.'}
            {hasGap && chartData.some(r => r.partial) && ' · '}
            {chartData.some(r => r.partial) && `Batang pudar = hari ini, data s.d. ${nowHHMM()}.`}
          </div>
        )}
        {/* Legenda = pemilih service point (default top 3, maks. 5). */}
        {ready && configured.length > 0 && (
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }} aria-label="Pilih service point (maks. 5)">
            {configured.map(sp => {
              const on = chosen.includes(sp.id)
              const color = on ? SERIES_COLORS[chosen.indexOf(sp.id) % SERIES_COLORS.length] : 'var(--border-strong, #94a3b8)'
              return (
                <button key={sp.id} type="button" aria-pressed={on} onClick={() => togglePick(sp.id)}
                  disabled={!on && chosen.length >= 5}
                  title={on ? 'Klik untuk sembunyikan' : chosen.length >= 5 ? 'Maksimal 5 service point' : 'Klik untuk tampilkan'}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                    fontSize: 12, color: on ? 'var(--text-100)' : 'var(--text-300)', fontFamily: 'var(--font-body)' }}>
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: color, display: 'inline-block' }}/>
                  {sp.name}{f.outlet === 'all' && <span style={{ color: 'var(--text-300)' }}> · {OUTLETS.find(o => o.id === sp.outletId)?.code}</span>}
                </button>
              )
            })}
          </div>
        )}
      </SectionCard>

      {/* SQ-10 / SQ-11 */}
      <SectionCard pad={false} style={{ marginBottom: 16 }}
        title="Status per Service Point"
        sub="Peringatan: antrean > batas · Kritis: antrean > 1,5× batas atau tunggu > target · bertahan ≥ durasi minimum"
        actions={<button className="btn-sm-outline" onClick={() => go('esthink-zones')}><Settings2 size={12}/> Atur batas &amp; target</button>}>
        <Tabs
          tabs={[
            { id: 'live', label: isLive ? 'Status Live' : 'Ringkasan Periode', count: rows.length },
            { id: 'history', label: 'Riwayat Spike', count: spikesInRange.length },
          ]}
          value={tab} onChange={setTab}/>

        {tab === 'live' && (loading ? (
          <table className="table"><TableSkeleton cols={8} rows={4}/></table>
        ) : rows.length === 0 ? (
          <EmptyState icon={Layers} title={`Belum ada service point ${domain === 'fnb' ? 'F&B' : 'Retail'}`} hint="Tambahkan service point di Data & Administration › Zona & Service Point."/>
        ) : isLive ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr>
                <th>Service Point</th><th>Zona</th><th>Antrean</th><th>Avg Tunggu</th>
                {anyMaxWait && <th>Max Tunggu</th>}
                <th>Batas · Target</th><th>Bottleneck</th><th>Served</th>
                {anyAbandoned && <th>Abandoned (est.)</th>}
                <th>Status</th>
              </tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.sp.id}>
                    <td style={{ fontWeight: 500, color: 'var(--text-100)' }}>
                      {r.sp.name}
                      {f.outlet === 'all' && <div style={{ fontSize: 10.5, color: 'var(--text-300)' }}>{OUTLETS.find(o => o.id === r.sp.outletId)?.name}</div>}
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-300)' }}>{ZONES.find(z => z.id === r.sp.zoneId)?.name || r.q?.zone || '—'}</td>
                    <td>
                      <span style={{ ...MONO, fontSize: 13, fontWeight: 700, color: r.cfg?.queueThreshold && r.length > r.cfg.queueThreshold ? 'var(--down)' : 'var(--text-100)' }}>{r.length}</span>
                      <span style={{ fontSize: 10, color: 'var(--text-300)', marginLeft: 3 }}>org</span>
                    </td>
                    <td style={MONO} title={r.waitSec == null ? 'Kamera tidak mengirim durasi tunggu; proxy KDS tidak dipakai di mode live' : 'Measured (kamera)'}>
                      {r.waitSec == null ? <span style={{ color: 'var(--text-300)' }}>N/A</span>
                        : <span style={{ color: r.cfg?.slaSec && r.waitSec > r.cfg.slaSec ? 'var(--down)' : 'var(--up)' }}>{fmtWait(r.waitSec)}</span>}
                    </td>
                    {anyMaxWait && <td style={MONO}>{r.caps.maxWait ? r.q?.maxWait : <span style={{ color: 'var(--text-300)' }}>N/A</span>}</td>}
                    <td style={{ ...MONO, fontSize: 11.5, color: 'var(--text-300)', whiteSpace: 'nowrap' }}>
                      {r.cfg?.queueThreshold > 0 ? <>&gt; {r.cfg.queueThreshold} org · {fmtSla(r.cfg.slaSec)}</> : <span style={{ color: 'var(--warn)' }}>Belum diatur</span>}
                    </td>
                    <td>
                      {r.score == null ? <span style={{ color: 'var(--text-300)', fontSize: 12 }}>—</span> : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }} title={r.waitSec == null ? 'Dihitung dari antrean saja (waktu tunggu N/A)' : 'Antrean 50% + waktu tunggu 50%'}>
                          <div style={{ width: 44, height: 4, background: 'var(--bg-overlay)', borderRadius: 2, overflow: 'hidden' }}>
                            <div style={{ width: `${r.score}%`, height: '100%', background: scoreColor(r.score) }}/>
                          </div>
                          <span style={{ ...MONO, fontSize: 11, color: scoreColor(r.score) }}>{r.score}</span>
                        </div>
                      )}
                    </td>
                    <td style={{ ...MONO, color: 'var(--text-200)' }}>{r.q?.served ?? '—'}</td>
                    {anyAbandoned && <td style={MONO}>{r.caps.abandoned ? r.q?.abandoned : <span style={{ color: 'var(--text-300)' }}>N/A</span>}</td>}
                    <td>{QUEUE_STATUS[r.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!anyMeasured && (
              <div style={{ padding: '10px 16px', borderTop: '1px solid var(--border-dim)', fontSize: 11, color: 'var(--text-300)' }}>
                Avg Tunggu N/A karena kamera outlet ini belum mengirim durasi tunggu. Bottleneck dihitung dari antrean saja. Kolom Max Tunggu &amp; Abandoned disembunyikan karena tidak didukung vendor.
              </div>
            )}
          </div>
        ) : (
          <table className="table">
            <thead><tr><th>Service Point</th><th>Rata-rata Antrean</th><th>Puncak</th><th>Batas</th><th>Kepatuhan Batas</th><th>Spike</th></tr></thead>
            <tbody>
              {rows.map(r => {
                const s = known(seriesOf(r.sp))
                const thr = r.cfg?.queueThreshold
                const avgs = days === 1 ? s : known(dailyOf(r.sp).map(d => d.avg))
                const avg = avgs.length ? avgs.reduce((a, v) => a + v, 0) / avgs.length : null
                const comp = thr > 0 && s.length ? Math.round((s.filter(v => v <= thr).length / s.length) * 100) : null
                return (
                  <tr key={r.sp.id}>
                    <td style={{ fontWeight: 500, color: 'var(--text-100)' }}>{r.sp.name}</td>
                    <td style={MONO}>{avg == null ? '—' : `${avg.toFixed(1).replace('.', ',')} org`}</td>
                    <td style={MONO}>{s.length ? `${Math.max(...s)} org` : '—'}</td>
                    <td style={{ ...MONO, color: 'var(--text-300)' }}>{thr > 0 ? `> ${thr} org` : <span style={{ color: 'var(--warn)' }}>Belum diatur</span>}</td>
                    <td style={{ ...MONO, color: comp == null ? 'var(--text-300)' : comp >= 85 ? 'var(--up)' : 'var(--warn)' }}>{comp == null ? 'N/A' : `${comp}%`}</td>
                    <td style={MONO}>{spikesInRange.filter(x => x.spId === r.sp.id).length}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ))}

        {tab === 'history' && (loading ? (
          <table className="table"><TableSkeleton cols={8} rows={4}/></table>
        ) : spikesInRange.length === 0 ? (
          <EmptyState icon={Clock} title="Tidak ada spike pada rentang ini" hint="Spike tercatat bila antrean melewati batas selama durasi minimum."/>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>ID</th><th>Service Point</th><th>Tanggal</th><th>Mulai</th><th>Selesai</th><th>Durasi</th><th>Puncak</th><th>Batas</th><th>Status</th><th>Alert</th></tr></thead>
              <tbody>
                {[...spikesInRange].sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start)).map(s => {
                  const sp = spById(s.spId)
                  const thr = cfgOf(sp)?.queueThreshold
                  const mins = s.end ? (+s.end.slice(0, 2) * 60 + +s.end.slice(3)) - (+s.start.slice(0, 2) * 60 + +s.start.slice(3)) : null
                  return (
                    <tr key={s.id}>
                      <td style={{ ...MONO, fontSize: 11, color: 'var(--text-300)' }}>{s.id}</td>
                      <td style={{ fontWeight: 500, color: 'var(--text-100)' }}>{sp?.name}</td>
                      <td style={{ ...MONO, color: 'var(--text-300)' }}>{fmtTanggal(s.date)}</td>
                      <td style={MONO}>{s.start}</td>
                      <td style={MONO}>{s.end || '—'}</td>
                      <td style={MONO}>{mins == null ? 'berlangsung' : `${mins} mnt`}</td>
                      <td><span style={{ ...MONO, fontWeight: 700, color: 'var(--down)' }}>{s.peak} org</span></td>
                      <td style={{ ...MONO, color: 'var(--text-300)' }}>{thr > 0 ? `> ${thr}` : '—'}</td>
                      <td>{s.end ? <span className="badge badge-up">Selesai</span> : <span className="badge badge-critical">Aktif</span>}</td>
                      <td>
                        <button className="btn-sm-ghost" onClick={() => go('esthink-alerts')} aria-label={`Buka alert ${s.alertId}`}>
                          {s.alertId} <ExternalLink size={11}/>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ))}
      </SectionCard>

      {/* SQ-12 / SQ-13 — F&B, Fase 2 */}
      {domain === 'fnb' && (
        <div className="g2" style={{ marginBottom: 16 }}>
          <TableUtilizationCard outlets={outletsInScope}/>
          <DriveThruCard outlets={outletsInScope}/>
        </div>
      )}

      {/* SQ-09 — staffing ditahan sampai PoC (Fase 3) */}
      <SectionCard title="Staff Coverage & Understaffing Signal" sub="belum aktif · Fase 3">
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <Users size={18} style={{ color: 'var(--text-300)', flexShrink: 0, marginTop: 2 }}/>
          <div style={{ fontSize: 12, color: 'var(--text-200)', lineHeight: 1.6 }}>
            Sinyal staffing aktif setelah PoC membuktikan kamera dapat menghitung staf secara agregat tanpa mengidentifikasi individu.
            Sampai saat itu sinyal tidak ditampilkan, agar keputusan penempatan staf tidak didasarkan pada angka perkiraan yang belum tervalidasi.
          </div>
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

// ── SQ-12 Table Utilization ─────────────────────────────────────────────────
const TIP = { background: 'var(--bg-elevated)', border: '1px solid var(--border-base)', borderRadius: 8, fontSize: 12 }
const AXIS = { fontSize: 10, fill: 'var(--text-300)' }
const utilColor = p => p >= 85 ? 'var(--down)' : p >= 60 ? 'var(--warn)' : 'var(--up)'
const fmtMin = sec => `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s`

function OutletPicker({ list, value, onChange }) {
  if (list.length < 2) return null
  return (
    <select className="select" aria-label="Pilih outlet" value={value} onChange={e => onChange(e.target.value)}
      style={{ fontSize: 11.5, height: 28, padding: '2px 8px', width: 'auto' }}>
      {list.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  )
}
function ImportNote({ d }) {
  return (
    <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 10 }}>
      Proxy dari import KDS · s.d. {fmtTanggal(d.lastDate)} · {d.daysImported}/{d.daysTotal} hari terimport · angka per jam = rata-rata hari terimport
    </div>
  )
}

function TableUtilizationCard({ outlets }) {
  const list = outlets.filter(o => diningOf(o.id))
  const [pick, setPick] = useState(null)
  const outletId = list.some(o => o.id === pick) ? pick : list[0]?.id
  const d = outletId ? diningOf(outletId) : null
  return (
    <SectionCard title="Table Utilization" sub="dari import KDS + master meja · Fase 2"
      actions={<OutletPicker list={list} value={outletId} onChange={setPick}/>}>
      {!d ? (
        <EmptyState icon={Table2} title="Data meja belum tersedia" hint="Butuh master meja outlet dan kolom table_id, occupied_start_ts, occupied_end_ts di import KDS."/>
      ) : (<>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 12 }}>
          <StatCell label="Utilisasi meja" value={`${d.tableUtil}%`} color={utilColor(d.tableUtil)}/>
          <StatCell label="Utilisasi kursi" value={`${d.seatUtil}%`} color={utilColor(d.seatUtil)}/>
          <StatCell label="Jam puncak" value={`${d.peak.h} · ${d.peak.table}%`} color={utilColor(d.peak.table)}/>
          <StatCell label="Meja / kursi aktif" value={`${d.tables} / ${d.seats}`}/>
        </div>
        <div style={{ height: 170 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.hourly} barGap={2} barCategoryGap="22%" margin={{ top: 6, right: 8, left: -8 }}>
              <XAxis dataKey="h" tick={AXIS} axisLine={false} tickLine={false} interval={1}/>
              <YAxis tick={AXIS} axisLine={false} tickLine={false} width={34} domain={[0, 100]} tickFormatter={v => `${v}%`}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="4 4" vertical={false}/>
              <Tooltip cursor={{ fill: 'rgba(124,77,214,.12)' }} contentStyle={TIP}
                formatter={(v, k) => [`${v}%`, k === 'table' ? 'Utilisasi meja' : 'Utilisasi kursi']}/>
              <Bar dataKey="table" fill="#3B82F6" radius={[3, 3, 0, 0]}/>
              <Bar dataKey="seat" fill="#A78BFA" radius={[3, 3, 0, 0]}/>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div style={{ display: 'flex', gap: 14, fontSize: 11, color: 'var(--text-300)', margin: '4px 0 10px' }}>
          <span><span style={{ color: '#3B82F6' }}>■</span> Utilisasi meja</span>
          <span><span style={{ color: '#A78BFA' }}>■</span> Utilisasi kursi</span>
        </div>
        <table className="table">
          <thead><tr><th>Zona</th><th>Meja</th><th>Kursi</th><th>Util. meja</th><th>Util. kursi</th><th>Puncak</th></tr></thead>
          <tbody>
            {d.zones.map(z => (
              <tr key={z.name}>
                <td style={{ fontWeight: 500, color: 'var(--text-100)' }}>{z.name}</td>
                <td style={MONO}>{z.tables}</td>
                <td style={MONO}>{z.seats}</td>
                <td style={{ ...MONO, color: utilColor(z.tableUtil) }}>{z.tableUtil}%</td>
                <td style={{ ...MONO, color: utilColor(z.seatUtil) }}>{z.seatUtil}%</td>
                <td style={MONO}>{String(z.peakHour).padStart(2, '0')}:00 · {z.peak}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ImportNote d={d}/>
      </>)}
    </SectionCard>
  )
}

// ── SQ-13 Drive-thru Cycle Time ─────────────────────────────────────────────
function DriveThruCard({ outlets }) {
  const templates = useSpTemplates()
  const target = templates.values.drive_thru?.slaSec ?? 240
  const list = outlets.filter(o => o.format === 'drive_thru' && driveThruOf(o.id, target))
  const [pick, setPick] = useState(null)
  const outletId = list.some(o => o.id === pick) ? pick : list[0]?.id
  const d = outletId ? driveThruOf(outletId, target) : null
  return (
    <SectionCard title="Drive-thru Cycle Time" sub="dari import KDS · Fase 2"
      actions={<OutletPicker list={list} value={outletId} onChange={setPick}/>}>
      {!d ? (
        <EmptyState icon={Car} title="Tidak ada outlet drive-thru" hint="Tampil untuk outlet berformat drive-thru dengan kolom lane_enter_ts & service_complete_ts terisi."/>
      ) : (<>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 12 }}>
          <StatCell label="Rata-rata" value={fmtMin(d.avg)} color={d.avg > target ? 'var(--down)' : 'var(--up)'}/>
          <StatCell label="P90" value={fmtMin(d.p90)} color={d.p90 > target ? 'var(--warn)' : 'var(--up)'}/>
          <StatCell label={`Kepatuhan ${fmtSla(target)}`} value={`${d.compliance}%`} color={d.compliance >= 85 ? 'var(--up)' : 'var(--warn)'}/>
          <StatCell label="Kendaraan / hari" value={d.cars.toLocaleString('id-ID')}/>
        </div>
        <div style={{ height: 170 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.hourly} barGap={2} barCategoryGap="22%" margin={{ top: 14, right: 8, left: -8 }}>
              <XAxis dataKey="h" tick={AXIS} axisLine={false} tickLine={false} interval={2}/>
              <YAxis tick={AXIS} axisLine={false} tickLine={false} width={34} tickFormatter={v => `${Math.round(v / 60)}m`}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="4 4" vertical={false}/>
              <Tooltip cursor={{ fill: 'rgba(124,77,214,.12)' }} contentStyle={TIP}
                formatter={(v, k) => [fmtMin(v), k === 'avg' ? 'Rata-rata' : 'P90']}
                labelFormatter={(h, p) => `${h} · ${p?.[0]?.payload?.cars ?? 0} kendaraan`}/>
              <ReferenceLine y={target} stroke="var(--down)" strokeDasharray="5 4"/>
              <Bar dataKey="avg" fill="#3B82F6" radius={[3, 3, 0, 0]}/>
              <Bar dataKey="p90" fill="#F59E0B" radius={[3, 3, 0, 0]}/>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div style={{ display: 'flex', gap: 14, fontSize: 11, color: 'var(--text-300)', margin: '4px 0 10px' }}>
          <span><span style={{ color: '#3B82F6' }}>■</span> Rata-rata</span>
          <span><span style={{ color: '#F59E0B' }}>■</span> P90</span>
          <span><span style={{ color: 'var(--down)' }}>┄</span> Target {fmtSla(target)}</span>
        </div>
        {d.overTarget.length > 0 && (
          <InlineNotice tone="warn" icon={AlertTriangle}>
            Rata-rata melewati target pada jam {d.overTarget.join(', ')} (puncak {d.peak.h}, {fmtMin(d.peak.avg)} · {d.peak.cars} kendaraan).
          </InlineNotice>
        )}
        <ImportNote d={d}/>
      </>)}
    </SectionCard>
  )
}
