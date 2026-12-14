import { useState } from 'react'
import { Users, Clock, Flame, Layers, Info, ArrowRight, Activity } from 'lucide-react'
import {
  EsthinkPage, KpiCard, OutletFilter, MethodologyTip, InlineNotice,
  EmptyState, ErrorState, StatCell, useMockLoad,
} from './_shared'
import {
  OUTLETS, activeOutlets, zonesForOutlet, ZONE_TYPES, outletById, METHODOLOGY,
} from '../../lib/esthinkData'
import { onActivateKey } from '../../lib/a11y'

// ── Deterministic per-zone metric synthesis (stable per zone id) ────────────
const hashId = id => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return h }
const median = arr => {
  const s = [...arr].sort((a, b) => a - b); const n = s.length
  if (!n) return 0
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2
}

// Period selector: factor visibly rescales the count metrics (FR-D04 filtering).
const PERIODS = [
  { id: 'today', label: 'Hari Ini',   factor: 1,   pIdx: 0, prev: 0.92 },
  { id: 'yest',  label: 'Kemarin',    factor: 0.9, pIdx: 1, prev: 0.84 },
  { id: 'week',  label: 'Minggu Ini', factor: 6.8, pIdx: 2, prev: 6.1  },
  { id: 'm30',   label: '30 Hari',    factor: 27,  pIdx: 3, prev: 24.4 },
]
const METRICS = ['Pengunjung', 'Dwell Time', 'Engagement', 'Kepadatan']
const METRIC_RGB = {
  'Pengunjung': [88, 33, 182], 'Dwell Time': [245, 158, 11],
  'Engagement': [45, 212, 191], 'Kepadatan': [220, 38, 38],
}

const zoneMetrics = (zone, factor, pIdx) => {
  const h = hashId(zone.id)
  return {
    visitors:   Math.round((120 + h % 300) * factor),
    dwellSec:   Math.round((180 + h % 420) * (1 + pIdx * 0.02)),
    engagement: Math.min(98, (30 + h % 55) + pIdx * 2),
    density:    Math.min(99, Math.round((20 + h % 70) * (0.9 + pIdx * 0.05))),
  }
}
const mVal = (m, metric) =>
  metric === 'Pengunjung' ? m.visitors :
  metric === 'Dwell Time' ? m.dwellSec :
  metric === 'Engagement' ? m.engagement : m.density
const fmtDwell = s => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
const fmtMetric = (m, metric) =>
  metric === 'Pengunjung' ? `${m.visitors} org` :
  metric === 'Dwell Time' ? fmtDwell(m.dwellSec) :
  `${metric === 'Engagement' ? m.engagement : m.density}%`

export default function CustomerFlow({ onNavigate, role, navParams }) {
  const [outlet, setOutlet] = useState(navParams?.outletId || 'OUT-01')
  const [periodId, setPeriodId] = useState('today')
  const [metric, setMetric] = useState('Pengunjung')
  const [selId, setSelId] = useState(null)
  const { loading, error, ready, reload } = useMockLoad('ok')

  const period = PERIODS.find(p => p.id === periodId)
  const o = outletById(outlet)
  const rawZones = zonesForOutlet(outlet)
  const zones = rawZones.map(z => ({ ...z, m: zoneMetrics(z, period.factor, period.pIdx) }))
  const sel = zones.find(z => z.id === selId) || null

  // Normalisasi intensitas untuk pewarnaan floor-plan sesuai metrik terpilih.
  const vals = zones.map(z => mVal(z.m, metric))
  const min = zones.length ? Math.min(...vals) : 0
  const max = zones.length ? Math.max(...vals) : 1
  const intensity = v => (max === min ? 0.5 : (v - min) / (max - min))
  const cellBg = v => { const [r, g, b] = METRIC_RGB[metric]; return `rgba(${r},${g},${b},${(0.12 + intensity(v) * 0.55).toFixed(3)})` }

  const totalVisitors = zones.reduce((s, z) => s + z.m.visitors, 0)
  const prevVisitors = rawZones.reduce((s, z) => s + Math.round((120 + hashId(z.id) % 300) * period.prev), 0)
  const visitorDelta = prevVisitors ? ((totalVisitors - prevVisitors) / prevVisitors * 100) : 0
  const avgDwell = zones.length ? Math.round(zones.reduce((s, z) => s + z.m.dwellSec, 0) / zones.length) : 0
  const hot = zones.length ? [...zones].sort((a, b) => b.m.density - a.m.density)[0] : null

  // Sinyal (FR-D05) — dihitung dari metrik tersintesis.
  const medVis = median(zones.map(z => z.m.visitors))
  const medDwe = median(zones.map(z => z.m.dwellSec))
  const hiTrafLoDwell = zones.filter(z => z.m.visitors >= medVis && z.m.dwellSec < medDwe)
  const lowEng = zones.filter(z => z.m.engagement < 45)

  const ranked = [...zones].sort((a, b) => mVal(b.m, metric) - mVal(a.m, metric))

  const selectOutlet = v => { setOutlet(v); setSelId(null) }

  return (
    <EsthinkPage
      title="Customer Flow"
      subtitle="Traffic per zona, dwell time, engagement, dan heatmap kepadatan"
      actions={
        <>
          <OutletFilter outlets={OUTLETS} value={outlet} onChange={selectOutlet} allowAll={false}/>
          <div style={{ display: 'flex', gap: 6 }}>
            {PERIODS.map(p => (
              <button key={p.id} onClick={() => setPeriodId(p.id)}
                className={`btn-sm${periodId === p.id ? '' : '-outline'}`}>{p.label}</button>
            ))}
          </div>
        </>
      }
    >
      {loading && <div className="card" style={{ height: 470 }}/>}
      {error && <ErrorState onRetry={reload}/>}

      {ready && zones.length === 0 && (
        <div className="card" style={{ padding: 0 }}>
          <EmptyState
            icon={Layers}
            title="Belum ada zona untuk outlet ini"
            hint={`${o?.name || 'Outlet'} belum memiliki denah zona. Buat zona di Zone Editor untuk mengaktifkan heatmap & footfall.`}
            action={<button className="btn-sm" onClick={() => onNavigate?.('esthink-zones')}>Buka Zone Editor <ArrowRight size={12}/></button>}
          />
        </div>
      )}

      {ready && zones.length > 0 && (
        <>
          {/* KPI ringkas — methodology & quality aware */}
          <div className="g4 mb-4">
            <KpiCard label="Total Pengunjung" value={totalVisitors.toLocaleString('id-ID')} tone="cyan" icon={Users}
              methodology={METHODOLOGY.visitors} quality={o?.quality}
              sub={<><span style={{ color: visitorDelta >= 0 ? 'var(--up)' : 'var(--down)' }}>{visitorDelta >= 0 ? '▲' : '▼'} {Math.abs(visitorDelta).toFixed(1)}%</span> vs periode sebelumnya</>}/>
            <KpiCard label="Zona Terpanas" value={hot?.name || '—'} tone="down" icon={Flame}
              sub={<>kepadatan {hot?.m.density}% · {ZONE_TYPES[hot?.type] || hot?.type}</>}/>
            <KpiCard label="Rata-rata Dwell" value={fmtDwell(avgDwell)} tone="warn" icon={Clock}
              methodology={METHODOLOGY.waitTime} sub={`${zones.length} zona · ${period.label.toLowerCase()}`}/>
            <KpiCard label="Zona Aktif" value={zones.length} tone="up" icon={Layers}
              sub={`${o?.sources || 0} sumber data terhubung`}/>
          </div>

          {/* Metric overlay toggle */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
            <Activity size={13} style={{ color: 'var(--text-300)' }}/>
            <span style={{ fontSize: 11.5, color: 'var(--text-300)' }}>Metrik overlay:</span>
            {METRICS.map(m => (
              <button key={m} onClick={() => setMetric(m)}
                className={`btn-sm${metric === m ? '' : '-outline'}`}>{m}</button>
            ))}
          </div>

          <div className="g21" style={{ marginBottom: 16, alignItems: 'start' }}>
            {/* ── Floor plan heatmap ─────────────────────────────────────── */}
            <div className="card" style={{ padding: 16 }}>
              <div className="sect-lbl mb-3" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span>Floor Plan — {o?.name}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 10.5, color: 'var(--text-300)', fontFamily: 'var(--font-mono)' }}>{o?.code}</span>
                  <MethodologyTip meta={METHODOLOGY.visitors}/>
                </div>
              </div>
              <div style={{ position: 'relative', width: '100%', paddingBottom: '68%', background: '#1E1B4B', borderRadius: 8, border: '1px solid #2A2660', overflow: 'hidden' }}>
                {/* Dinding & pembatas denah (background SVG) */}
                <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} viewBox="0 0 100 100" preserveAspectRatio="none">
                  <rect x="6" y="4" width="88" height="92" rx="1" fill="none" stroke="var(--border-base)" strokeWidth="0.5"/>
                  <line x1="6" y1="52" x2="94" y2="52" stroke="var(--border-dim)" strokeWidth="0.3"/>
                  <line x1="38" y1="4" x2="38" y2="52" stroke="var(--border-dim)" strokeWidth="0.3"/>
                  <line x1="66" y1="4" x2="66" y2="52" stroke="var(--border-dim)" strokeWidth="0.3"/>
                  <line x1="54" y1="52" x2="54" y2="96" stroke="var(--border-dim)" strokeWidth="0.3"/>
                  <text x="50" y="2.6" textAnchor="middle" fontSize="2.6" fill="rgba(255,255,255,.4)" fontFamily="monospace">DENAH ZONA — LANTAI 1</text>
                </svg>

                {/* Overlay zona diposisikan dengan x/y/w/h % */}
                {zones.map(z => {
                  const active = sel?.id === z.id
                  return (
                    <div key={z.id} role="button" tabIndex={0}
                      onClick={() => setSelId(active ? null : z.id)}
                      onKeyDown={onActivateKey(() => setSelId(active ? null : z.id))}
                      aria-label={`Pilih zona ${z.name}`}
                      style={{
                        position: 'absolute', left: `${z.x}%`, top: `${z.y}%`, width: `${z.w}%`, height: `${z.h}%`,
                        background: cellBg(mVal(z.m, metric)),
                        border: `1px solid ${active ? '#818CF8' : 'rgba(255,255,255,.15)'}`,
                        borderRadius: 3, cursor: 'pointer', transition: 'all .2s',
                        boxShadow: active ? '0 0 0 2px #5821B6' : 'none',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, padding: '0 2px',
                      }}>
                      <span style={{ fontSize: `${Math.min(z.w, z.h) * 0.16}px`, color: 'rgba(255,255,255,.92)', fontWeight: 600, textAlign: 'center', lineHeight: 1.2, wordBreak: 'break-word' }}>{z.name}</span>
                      <span style={{ fontSize: `${Math.min(z.w, z.h) * 0.14}px`, color: 'rgba(255,255,255,.72)', fontFamily: 'monospace' }}>{fmtMetric(z.m, metric)}</span>
                    </div>
                  )
                })}

                {/* Legend intensitas */}
                <div style={{ position: 'absolute', bottom: 8, left: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
                  {[['Rendah', 0.12], ['Sedang', 0.35], ['Tinggi', 0.65]].map(([l, a]) => {
                    const [r, g, b] = METRIC_RGB[metric]
                    return (
                      <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <div style={{ width: 12, height: 8, background: `rgba(${r},${g},${b},${a})`, border: '1px solid rgba(255,255,255,.2)', borderRadius: 2 }}/>
                        <span style={{ fontSize: 8, color: 'rgba(255,255,255,.6)' }}>{l}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
              {/* Catatan sumber (FR-D02) */}
              <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginTop: 10, fontSize: 10.5, color: 'var(--text-300)', lineHeight: 1.5 }}>
                <Info size={12} style={{ flexShrink: 0, marginTop: 1 }}/>
                <span>Heatmap berasal dari metadata vision eksternal — ESTHINK tidak mengolah raw video. Overlay diwarnai berdasarkan metrik <b style={{ color: 'var(--text-200)' }}>{metric}</b>, periode {period.label.toLowerCase()}.</span>
              </div>
            </div>

            {/* ── Ranking / detail zona ──────────────────────────────────── */}
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              {!sel ? (
                <>
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-dim)' }}>
                    <span className="sect-lbl">Ranking Zona — {metric}</span>
                    <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 3 }}>Klik zona pada denah atau baris untuk detail</div>
                  </div>
                  <div style={{ maxHeight: 430, overflowY: 'auto' }}>
                    {ranked.map((z, i) => (
                      <div key={z.id} role="button" tabIndex={0}
                        onClick={() => setSelId(z.id)} onKeyDown={onActivateKey(() => setSelId(z.id))}
                        aria-label={`Detail zona ${z.name}`}
                        style={{ padding: '10px 16px', borderBottom: '1px solid var(--border-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 20, height: 20, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700,
                          background: i === 0 ? '#5821B6' : i === 1 ? 'rgba(88,33,182,.5)' : 'var(--bg-overlay)',
                          color: i < 2 ? '#fff' : 'var(--text-100)' }}>{i + 1}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, color: 'var(--text-100)', fontWeight: 500 }}>{z.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-300)' }}>{ZONE_TYPES[z.type] || z.type} · {z.id}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, color: '#818CF8' }}>{fmtMetric(z.m, metric)}</div>
                          <div style={{ fontSize: 10, color: 'var(--text-300)' }}>kepadatan {z.m.density}%</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-dim)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="sect-lbl">{sel.name}</span>
                    <button className="btn-sm-ghost" aria-label="Tutup detail zona" onClick={() => setSelId(null)}>✕</button>
                  </div>
                  <div style={{ padding: 16 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
                      <StatCell label="Tipe" value={ZONE_TYPES[sel.type] || sel.type} mono={false}/>
                      <StatCell label="Zone ID" value={sel.id}/>
                      <StatCell label="Pengunjung" value={`${sel.m.visitors} org`} color="#818CF8"/>
                      <StatCell label="Avg Dwell" value={fmtDwell(sel.m.dwellSec)} color="var(--warn)"/>
                      <StatCell label="Engagement" value={`${sel.m.engagement}%`} color="#2DD4BF"/>
                      <StatCell label="Kapasitas" value={`${sel.capacity} org`}/>
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-300)', marginBottom: 6 }}>
                        <span>Tingkat Kepadatan</span><span style={{ color: '#818CF8', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{sel.m.density}%</span>
                      </div>
                      <div style={{ height: 10, background: 'var(--bg-overlay)', borderRadius: 5, overflow: 'hidden' }}>
                        <div style={{ width: `${sel.m.density}%`, height: '100%', borderRadius: 5, background: sel.m.density > 70 ? 'var(--down)' : sel.m.density > 40 ? '#5821B6' : 'var(--up)' }}/>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-300)', marginTop: 3 }}>
                        <span>0%</span><span>estimasi puncak</span><span>100%</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Sinyal otomatis (FR-D05) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {hiTrafLoDwell.length > 0 && (
              <InlineNotice tone="warn">
                <b>High-traffic / low-dwell:</b> {hiTrafLoDwell.map(z => z.name).join(', ')} — traffic tinggi namun dwell time di bawah median. Indikasi zona hanya dilewati (pass-through); tinjau penempatan display & signage.
              </InlineNotice>
            )}
            {lowEng.length > 0 && (
              <InlineNotice tone="info">
                <b>Low-engagement:</b> {lowEng.map(z => z.name).join(', ')} — engagement di bawah 45%. Pengunjung kurang berinteraksi dengan area ini.
              </InlineNotice>
            )}
            {hiTrafLoDwell.length === 0 && lowEng.length === 0 && (
              <InlineNotice tone="up">Tidak ada anomali dwell/engagement terdeteksi pada periode ini.</InlineNotice>
            )}
          </div>
        </>
      )}
    </EsthinkPage>
  )
}
