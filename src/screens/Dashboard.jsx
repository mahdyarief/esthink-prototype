import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from 'recharts'
import {
  Cpu, AlertTriangle, CheckCircle, TrendingDown, MapPin, Sparkles, RefreshCw
} from 'lucide-react'
import {
  Assets, Tickets, AssetFinancials, DowntimeEvents, SlaContracts, DeviceAlerts, Maintenance,
  AiInsights, getFinanceSettings,
} from '../lib/api'
import { computeCfo, idr, DEFAULT_SETTINGS, withSlaFacts, slaOverall, isInactive } from '../lib/finance'
import { getPeriode, asOfPeriod } from '../lib/periode'
import { loadSlaInputs, DOWNTIME_METRICS } from '../lib/downtime'

// ============================================================================
// Dashboard Operasional — tab IT Infrastructure.
// Mengikuti PRD Dashboard Operasional (IT) v1.0 / FR-SPF-020:
//   • kartu aset (aktif · down · tidak aktif), alert per severity, SLA keseluruhan
//   • tren ketersediaan 7 hari (dihitung dari alert, bukan data tetap)
//   • panel beban finansial (angka Financial Engine, sama dengan Dashboard Finansial)
//   • tabel alert kritis dari Alert Center, insight AI read-only, data freshness
// Tidak ada angka yang diketik di halaman ini.
// ============================================================================

const CURRENT_MONTH = getPeriode()
const AS_OF = asOfPeriod(getPeriode())   // tanggal acuan finansial (akhir bulan periode terpilih)
const REFRESH_MS = 30000                 // ≤ 30 detik (selaras FR-IT-029)
const STALE_MIN = 5                      // sumber terlambat > 5 menit → penanda tertunda
const HOUR = 3600000, DAY = 86400000
const BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']

const METRIC_LABEL = {
  device_unreachable: 'Perangkat tidak merespons',
  cpu_utilization: 'CPU', memory_usage_percent: 'Memori', disk_usage_percent: 'Disk',
  interface_status: 'Interface', bgp_peer_state: 'BGP peer',
}
const metricText = (a) => `${METRIC_LABEL[a.metric] || a.metric}${a.metric_row ? ` ${a.metric_row}` : ''} · ${a.value ?? ''}`.trim()
const SEV_ORDER = { critical: 0, warning: 1, info: 2 }
const INSIGHT_TYPE = { prediction: 'Prediction', pattern: 'Insight', optimization: 'Insight', correlation: 'Correlation', anomaly: 'Anomaly' }

const ageText = (fromMs, toMs) => {
  const mins = Math.max(0, Math.floor((toMs - fromMs) / 60000))
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  if (h < 24) return `${h}j ${mins % 60}m`
  return `${Math.floor(h / 24)} hari ${h % 24}j`
}
const overlapMs = (s, e, a, b) => Math.max(0, Math.min(e, b) - Math.max(s, a))

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) return (
    <div style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:6, padding:'8px 12px', fontFamily:'var(--font-mono)', fontSize:11 }}>
      <div style={{ color:'var(--text-300)', marginBottom:3 }}>{label}</div>
      <div style={{ color:'var(--cyan)' }}>{payload[0].value}% tersedia</div>
      <div style={{ color:'var(--text-300)' }}>{payload[0].payload.downH} jam down · {payload[0].payload.n} aset</div>
    </div>
  )
  return null
}

export default function Dashboard({ tenantId, tenantName, onNavigate }) {
  const [ts, setTs] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setTs(new Date()), 1000); return () => clearInterval(t) }, [])

  // ── Data operasional (diperbarui berkala) ──
  const [assets, setAssets]   = useState([])
  const [alerts, setAlerts]   = useState([])
  const [tickets, setTickets] = useState([])
  const [mws, setMws]         = useState([])
  const [insights, setInsights] = useState(null)   // null = belum dimuat / tidak tersedia
  const [loadedAt, setLoadedAt] = useState(null)
  const [failed, setFailed]   = useState([])
  // ── Data finansial (Financial Engine) ──
  const [finAssets, setFinAssets] = useState([])
  const [finEvents, setFinEvents] = useState([])
  const [finSlas, setFinSlas]     = useState([])
  const [slaEvents, setSlaEvents] = useState({ events: [], windows: null })
  const [finSettings, setFinSettings] = useState(DEFAULT_SETTINGS)

  const load = useCallback(() => {
    if (!tenantId) return
    const bad = []
    const safe = (name, p, set, fallback = []) => p.then(d => set(d ?? fallback)).catch(() => { bad.push(name) })
    Promise.all([
      safe('Asset Registry', Assets.list(tenantId), setAssets),
      safe('Alert Center', DeviceAlerts.list(tenantId), setAlerts),
      safe('Ticketing', Tickets.list(tenantId), setTickets),
      safe('Maintenance Window', Maintenance.list(tenantId), setMws),
      AiInsights.list(tenantId).then(d => setInsights(d ?? [])).catch(() => setInsights(null)),
    ]).then(() => { setFailed(bad); setLoadedAt(Date.now()) })
  }, [tenantId])

  useEffect(() => {
    load()
    const t = setInterval(load, REFRESH_MS)
    return () => clearInterval(t)
  }, [load])

  useEffect(() => {
    if (!tenantId) return
    AssetFinancials.list(tenantId).then(setFinAssets).catch(()=>{})
    DowntimeEvents.list(tenantId).then(setFinEvents).catch(()=>{})
    SlaContracts.list(tenantId).then(setFinSlas).catch(()=>{})
    loadSlaInputs(tenantId, AS_OF).then(setSlaEvents).catch(()=>{})
    getFinanceSettings(tenantId).then(fs => setFinSettings(fs ?? DEFAULT_SETTINGS)).catch(()=>{})
  }, [tenantId])

  // ── Panel finansial: angka Financial Engine, sama dengan Dashboard Finansial IT ──
  const slasCalc = useMemo(
    () => finSlas.map(c => withSlaFacts(c, slaEvents.events, AS_OF, slaEvents.windows)), [finSlas, slaEvents])
  // Status kesehatan dari Asset Registry dilekatkan ke baris biaya, supaya aset
  // Down tidak masuk beban idle (FIN-IT-09 AC4) — sama dengan kartu Total Aset.
  const finAssetsH = useMemo(() => {
    const st = Object.fromEntries(assets.map(a => [a.code, a.status]))
    return finAssets.map(r => ({ ...r, health_status: st[r.asset_code] ?? r.health_status }))
  }, [finAssets, assets])
  const cfo = computeCfo({
    assets: finAssetsH,
    events: finEvents.filter(e => e.month === CURRENT_MONTH),
    slas: slasCalc, settings: finSettings, asOf: AS_OF,
  })
  const overall = slaOverall(slasCalc)
  const slaOverallPct = overall?.availability ?? null
  const slaTarget  = overall?.target ?? null

  const now = ts.getTime()
  const isOpen = (a) => (a.status === 'firing' || a.status === 'ack') && !a.planned
  const openAlerts = alerts.filter(isOpen)

  // ── 5.1 Kartu Total Aset IT ──
  // Down = status kesehatan Down atau masih ada alert "tidak merespons" yang terbuka.
  // Tidak aktif = masuk beban idle (Ambang Tidak Aktif) — definisi sama dengan
  // Pengaturan Keuangan (FIN-IT-09). Perangkat Down tidak dihitung tidak aktif.
  const assetStats = useMemo(() => {
    const downSet = new Set(assets.filter(a => a.status === 'down').map(a => a.code))
    for (const al of openAlerts) if (al.asset_code && DOWNTIME_METRICS.includes(al.metric)) downSet.add(al.asset_code)
    const codes = new Set(assets.map(a => a.code))
    const idleSet = new Set(finAssetsH.filter(r => codes.has(r.asset_code) && isInactive(finSettings, r, AS_OF)).map(r => r.asset_code))
    for (const c of downSet) idleSet.delete(c)
    const down = [...downSet].filter(c => codes.has(c)).length
    const idle = idleSet.size
    return { total: assets.length, down, idle, active: Math.max(0, assets.length - down - idle) }
  }, [assets, openAlerts, finAssetsH, finSettings])

  // ── 5.2 Alert aktif per severity (Alert Center, tanpa planned) ──
  const sevCount = (s) => openAlerts.filter(a => a.severity === s).length

  const ticketByAlert = useMemo(() => {
    const m = {}
    for (const t of tickets) {
      const mt = /^\[ALERT (.+?)\]/.exec(t.title || '')
      if (mt) m[mt[1]] = t.code
    }
    return m
  }, [tickets])

  const critRows = openAlerts
    .filter(a => a.severity === 'critical')
    .sort((x, y) => new Date(x.started_at) - new Date(y.started_at))
    .slice(0, 6)

  const tickerItems = [...openAlerts]
    .sort((x, y) => (SEV_ORDER[x.severity] ?? 9) - (SEV_ORDER[y.severity] ?? 9) || new Date(y.started_at) - new Date(x.started_at))
    .slice(0, 8)
    .map(a => ({ sev: a.severity === 'critical' ? 'down' : 'warn', msg: `${a.device} — ${metricText(a)} — ${a.site || ''}` }))

  const ackAlert = async (a) => {
    if (a.status === 'ack') return
    try { await DeviceAlerts.update(a.id, { status: 'ack' }); load() } catch { /* biarkan; muat ulang berikutnya */ }
  }

  // ── 5.4 Tren ketersediaan 7 hari (dihitung dari alert) ──
  const trend = useMemo(() => {
    const counted = assets.filter(a => !['unknown', 'discovered'].includes(a.status))
    const codes = new Set(counted.map(a => a.code))
    const downAlerts = alerts.filter(a => a.asset_code && codes.has(a.asset_code) && DOWNTIME_METRICS.includes(a.metric) && !a.planned && a.started_at)
    const itWins = mws.filter(m => (m.module || (m.scope === 'Armada' ? 'FLEET' : 'IT')) === 'IT')
    const today0 = new Date(new Date(now).setHours(0, 0, 0, 0)).getTime()
    const out = []
    for (let i = 6; i >= 0; i--) {
      const s = today0 - i * DAY
      const e = Math.min(s + DAY, now)
      let sched = 0, down = 0
      for (const asset of counted) {
        const wins = itWins.filter(m => !m.target_code || m.target_code === asset.code)
          .map(m => [new Date(m.from_ts).getTime(), new Date(m.to_ts).getTime()])
        const mwMs = wins.reduce((t, [a, b]) => t + overlapMs(s, e, a, b), 0)
        sched += (e - s) - mwMs
        for (const al of downAlerts.filter(x => x.asset_code === asset.code)) {
          const a0 = new Date(al.started_at).getTime()
          const a1 = al.resolved_at ? new Date(al.resolved_at).getTime() : now
          const o = overlapMs(s, e, a0, a1)
          if (!o) continue
          const inWin = wins.reduce((t, [a, b]) => t + overlapMs(Math.max(s, a0), Math.min(e, a1), a, b), 0)
          down += o - inWin
        }
      }
      const d = new Date(s)
      out.push({
        d: `${d.getDate()} ${BULAN[d.getMonth()]}`,
        avail: sched > 0 ? Number(((sched - down) / sched * 100).toFixed(2)) : null,
        downH: Number((down / HOUR).toFixed(1)), n: counted.length, sched, down,
      })
    }
    const S = out.reduce((t, p) => t + p.sched, 0), D = out.reduce((t, p) => t + p.down, 0)
    return { points: out, avg: S > 0 ? (S - D) / S * 100 : null }
  }, [assets, alerts, mws, now])
  const yMin = Math.max(0, Math.floor(Math.min(...trend.points.map(p => p.avail ?? 100)) - 1))

  // ── 5.6 Insight AI (read-only, bersumber, berlabel) ──
  const topInsights = (insights ?? []).slice().sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 3)

  // ── 5.7 Data freshness ──
  const ageSec = loadedAt ? Math.floor((now - loadedAt) / 1000) : null
  const stale = failed.length > 0 || (ageSec != null && ageSec > STALE_MIN * 60)

  const go = (target, params) => onNavigate?.(target, params)

  return (
    <div>
      {/* Header */}
      <div className="page-hdr" style={{display:'flex', alignItems:'flex-end', justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Dashboard Operasional</h1>
          <div className="page-sub">Kondisi infrastruktur IT hari ini — {tenantName ?? 'PT Lintas Tol Tbk'}</div>
        </div>
        <div style={{ fontFamily:'var(--font-mono)', fontSize:12, color:'var(--text-300)', textAlign:'right' }}>
          <div style={{ fontSize:19, color:'var(--text-100)', fontWeight:600 }}>{ts.toLocaleTimeString('id-ID')}</div>
          <div>WIB · {ts.toLocaleDateString('id-ID', { weekday:'long', day:'numeric', month:'long' })}</div>
          <div style={{ marginTop:4, display:'flex', alignItems:'center', gap:5, justifyContent:'flex-end', color: stale ? 'var(--warn)' : 'var(--text-300)' }}>
            <RefreshCw size={11}/>
            {ageSec == null ? 'Memuat data…' : `Diperbarui ${ageSec} dtk lalu`}
            {stale && <span title={failed.join(', ')}> · Sebagian data tertunda{failed.length ? `: ${failed.join(', ')}` : ''}</span>}
          </div>
        </div>
      </div>

      {/* Ticker alert langsung — dari Alert Center */}
      <div className="ticker-wrap">
        <div className="ticker-label">
          <span className="dot down"/>
          LIVE ALERTS
        </div>
        <div className="ticker-inner">
          {tickerItems.length ? (
            <div className="ticker-track">
              {[...tickerItems, ...tickerItems].map((t, i) => (
                <span key={i} className="ticker-item">
                  <span className={`dot ${t.sev}`}/>
                  {t.msg}
                  <span style={{color:'var(--border-bright)'}}>·</span>
                </span>
              ))}
            </div>
          ) : (
            <span className="ticker-item" style={{ color:'var(--text-300)' }}>Tidak ada alert aktif</span>
          )}
        </div>
      </div>

      {/* ══ Modul: IT Infrastructure ══════════════════════════════ */}
      <ModuleGroup label="IT Infrastructure" color="var(--cyan)" style={{marginBottom:16}}>
        {/* KPI */}
        <div className="g3">
          <div className="kpi c-cyan" style={{boxShadow:'none', cursor:'pointer'}} onClick={() => go('registry')}>
            <div className="kpi-label">Total Aset IT</div>
            <div className="kpi-value">{assetStats.total}</div>
            <div className="kpi-sub">
              <span style={{color:'var(--up)'}}>{assetStats.active} aktif</span> ·{' '}
              <span style={{color:'var(--down)'}}>{assetStats.down} down</span> ·{' '}
              <span style={{color:'var(--warn)'}}>{assetStats.idle} tidak aktif</span>
            </div>
            <Cpu size={40} className="kpi-icon"/>
          </div>
          <div className="kpi c-down" style={{boxShadow:'none', cursor:'pointer'}} onClick={() => go('alert-center')}>
            <div className="kpi-label">Alert Aktif</div>
            <div className="kpi-value" style={{color:'var(--down)'}}>{openAlerts.length}</div>
            <div className="kpi-sub">
              <span style={{color:'var(--down)'}}>{sevCount('critical')} Critical</span>&nbsp;·&nbsp;
              <span style={{color:'var(--warn)'}}>{sevCount('warning')} Warning</span>&nbsp;·&nbsp;
              <span>{sevCount('info')} Info</span>
            </div>
            <AlertTriangle size={40} className="kpi-icon"/>
          </div>
          <div className="kpi c-up" style={{boxShadow:'none', cursor:'pointer'}} onClick={() => go('sla-contracts')}>
            <div className="kpi-label">SLA Keseluruhan</div>
            <div className="kpi-value">{slaOverallPct != null ? `${slaOverallPct.toFixed(2)}%` : '—'}</div>
            <div className="kpi-sub">
              {slaOverallPct == null
                ? 'Belum ada kontrak siap dihitung · buka Kontrak SLA'
                : <>Target: {slaTarget.toFixed(2)}% {cfo.slaAtRiskCount > 0 && <>&nbsp;<span style={{color:'var(--warn)'}}>⚠ {cfo.slaAtRiskCount} kontrak berisiko</span></>}</>}
            </div>
            <CheckCircle size={40} className="kpi-icon"/>
          </div>
        </div>

        {/* Ketersediaan Jaringan + Beban Finansial */}
        <div className="g21" style={{marginTop:14}}>
          <div className="card p-[15px] gap-0">
            <div className="sect-hdr">
              <span className="sect-lbl">Ketersediaan Jaringan — 7 Hari Terakhir</span>
              <span style={{fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--text-300)'}}>
                avg {trend.avg == null ? '—' : `${trend.avg.toFixed(2)}%`}
              </span>
            </div>
            <div className="chart-wrap" style={{height:180}}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend.points} margin={{top:4,right:4,bottom:0,left:-20}}>
                  <defs>
                    <linearGradient id="gCyan" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#1E3ABA" stopOpacity={0.22}/>
                      <stop offset="95%" stopColor="#1E3ABA" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-dim)" vertical={false}/>
                  <XAxis dataKey="d" tick={{fill:'var(--text-300)', fontSize:9.5, fontFamily:'var(--font-mono)'}} tickLine={false} axisLine={false}/>
                  <YAxis domain={[yMin, 100]} tick={{fill:'var(--text-300)', fontSize:9.5, fontFamily:'var(--font-mono)'}} tickLine={false} axisLine={false} tickFormatter={v=>`${v}%`}/>
                  <Tooltip content={<CustomTooltip/>}/>
                  <Area type="monotone" dataKey="avail" stroke="#1E3ABA" strokeWidth={2} fill="url(#gCyan)" dot={{fill:'#1E3ABA',r:3,strokeWidth:0}} isAnimationActive={false}/>
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:6 }}>
              Dari alert "perangkat tidak merespons" per hari · {trend.points[0]?.n ?? 0} aset · Maintenance Window tidak dihitung
            </div>
          </div>

          <div className="card p-[15px] gap-0" style={{
            background:'linear-gradient(135deg, rgba(220,38,38,0.08) 0%, var(--bg-surface) 100%)',
            borderColor:'rgba(220,38,38,0.2)',
          }}>
            <div style={{display:'flex', alignItems:'center', gap:6, marginBottom:10}}>
              <TrendingDown size={14} style={{color:'var(--down)'}}/>
              <span className="sect-lbl" style={{color:'var(--down)'}}>Beban Aset Tidak Aktif</span>
            </div>
            <div style={{
              fontFamily:'var(--font-display)', fontSize:26, fontWeight:800,
              color:'var(--text-100)', lineHeight:1, marginBottom:6
            }}>{idr(cfo.inactiveBurden)}</div>
            <div style={{fontSize:12, color:'var(--text-300)', marginBottom:14}}>{cfo.inactiveCount} aset idle · ≥ {Number(finSettings.idle_threshold_days)} hari</div>
            <div className="divider" style={{margin:'10px 0'}}/>
            <div style={{display:'flex', justifyContent:'space-between', fontSize:12}}>
              <span style={{color:'var(--text-300)'}}>Dampak Downtime (MTD)</span>
              <span className="mono" style={{color:'var(--warn)'}}>{idr(cfo.downtimeImpact)}</span>
            </div>
            <div style={{display:'flex', justifyContent:'space-between', fontSize:12, marginTop:7}}>
              <span style={{color:'var(--text-300)'}}>Eksposur Penalti SLA</span>
              <span className="mono" style={{color:'var(--down)'}}>{finSlas.length ? idr(cfo.slaExposure) : 'Kontrak SLA belum diatur'}</span>
            </div>
            <button className="btn btn-outline w-full mt-3" style={{justifyContent:'center', fontSize:12}} onClick={() => go('dashboard-cfo')}>
              Lihat Dashboard Finansial →
            </button>
          </div>
        </div>

        {/* Alert kritis + Insight AI */}
        <div className="g21" style={{marginTop:14}}>
          <div className="card p-[15px] gap-0" style={{padding:0, overflow:'hidden'}}>
            <div style={{padding:'14px 18px 10px', display:'flex', alignItems:'center', justifyContent:'space-between'}}>
              <span className="sect-lbl">Alert Kritis Aktif · {sevCount('critical')}</span>
              <button className="btn btn-sm-ghost" style={{fontSize:11}} onClick={() => go('alert-center')}>Lihat Semua →</button>
            </div>
            <div style={{overflowX:'auto'}}>
              <div className="table-container"><table className="table dtable">
                <thead>
                  <tr>
                    <th>ID</th><th>Perangkat</th><th>Lokasi</th><th>Metrik</th><th>Durasi</th><th>Status</th><th>Tiket</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {critRows.length === 0 && (
                    <tr><td colSpan={8} style={{ textAlign:'center', padding:20, color:'var(--text-300)', fontSize:12 }}>Tidak ada alert kritis aktif</td></tr>
                  )}
                  {critRows.map(a => (
                    <tr key={a.id}>
                      <td><span className="mono" style={{color:'var(--text-300)', fontSize:11}}>{a.code}</span></td>
                      <td><span style={{color:'var(--text-100)', fontWeight:500}}>{a.device}</span></td>
                      <td><span style={{display:'flex', alignItems:'center', gap:4}}><MapPin size={11}/>{a.site || '—'}</span></td>
                      <td><span className="mono" style={{fontSize:11.5}}>{metricText(a)}</span></td>
                      <td><span className="mono" style={{color:'var(--warn)', fontSize:11}}>{a.started_at ? ageText(new Date(a.started_at).getTime(), now) : '—'}</span></td>
                      <td>
                        {a.status === 'firing'
                          ? <span className="badge badge-critical"><span className="dot down" style={{width:5,height:5}}/>FIRING</span>
                          : <span className="badge badge-warn">ACK</span>}
                      </td>
                      <td><span className="mono" style={{fontSize:11, color: ticketByAlert[a.code] ? 'var(--cyan)' : 'var(--text-300)'}}>{ticketByAlert[a.code] || '—'}</span></td>
                      <td>
                        <button className="btn btn-sm-ghost" style={{fontSize:11, padding:'3px 8px'}}
                          onClick={() => ackAlert(a)} disabled={a.status === 'ack'}>
                          {a.status === 'ack' ? 'Diakui' : 'Ack'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          </div>

          <div className="card p-[15px] gap-0">
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10 }}>
              <span className="sect-lbl">Insight AI (preview)</span>
              <span className="badge" style={{ fontSize:9.5 }}><Sparkles size={10}/> AI-generated</span>
            </div>
            {insights === null ? (
              <div style={{ fontSize:12, color:'var(--text-300)', lineHeight:1.6 }}>
                Insight AI tidak tersedia (Static Mode). Data operasional di halaman ini tetap berjalan.
              </div>
            ) : topInsights.length === 0 ? (
              <div style={{ fontSize:12, color:'var(--text-300)' }}>Belum ada insight untuk periode ini.</div>
            ) : topInsights.map((ins, i) => (
              <div key={ins.id || i} onClick={() => go('it-analytics')} style={{
                padding:'9px 0', borderTop: i ? '1px solid var(--border-dim)' : 'none', cursor:'pointer',
              }}>
                <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <span className={`dot ${ins.severity === 'critical' ? 'down' : ins.severity === 'warning' ? 'warn' : 'up'}`}/>
                  <span style={{ fontSize:12.5, fontWeight:600, color:'var(--text-100)' }}>{ins.title}</span>
                </div>
                <div style={{ fontSize:11.5, color:'var(--text-200)', lineHeight:1.5, marginTop:3 }}>{ins.body}</div>
                <div style={{ fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:3 }}>
                  {INSIGHT_TYPE[ins.type] || ins.type} · sumber: AI & Analytics IT · {String(ins.ts || '').slice(0, 10)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </ModuleGroup>

    </div>
  )
}

// Kontainer ber-border + label untuk mengelompokkan section dashboard per modul.
function ModuleGroup({ label, color, children, style }) {
  return (
    <div style={{
      border:'1px solid var(--border-base)', borderTop:`3px solid ${color}`,
      borderRadius:'var(--radius)', background:'var(--bg-surface)',
      boxShadow:'var(--shadow-md)', padding:14, ...style,
    }}>
      <div style={{
        fontFamily:'var(--font-mono)', fontSize:10.5, fontWeight:700,
        letterSpacing:'.1em', textTransform:'uppercase', color, marginBottom:12,
      }}>{label}</div>
      {children}
    </div>
  )
}
