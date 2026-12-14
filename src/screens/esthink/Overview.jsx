import { useEsthinkAlerts } from '../../lib/esthinkAlerts'
import { Users, TrendingUp, ShoppingBag, AlertTriangle, ArrowRight, Star, ChevronRight, Clock } from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import {
  EsthinkPage, KpiCard, SectionCard, MethodologyTip, AiNarrative,
  InlineNotice, SeverityBadge, AlertStatusBadge, QualityBadge, useMockLoad,
  TableSkeleton, ErrorState, EmptyState,
} from './_shared'
import {
  OUTLETS, funnel, TOP_ZONES, BENCHMARK, METHODOLOGY, activeOutlets,
} from '../../lib/esthinkData'
import { IntelFilterBar, useIntelFilter, DeltaText } from './IntelFilterBar'
import { buildSeries, ringkas, delta, intervalById } from '../../lib/intelFilter'
import { onActivateKey } from '../../lib/a11y'

// Role → default focus (FR-J01: role/domain-specific default views)
const ROLE_VIEW = {
  super_admin: 'Executive Overview', executive:'Executive Overview',
  company_user:'Outlet Overview', outlet_mgr:'Outlet Overview',
  ops:'Operations', commercial:'Sales & Conversion', cx:'Experience',
}

export default function EsthinkOverview({ onNavigate, role, tenantId }) {
  // Grafik memakai interval; KPI ringkasan memakai pembanding (dukungan BE:
  // Overview-Summary = Visitor Count & Conversion Rate).
  const f = useIntelFilter({ interval:true, comparison:'full', seed:2 })
  const { loading, error, ready, reload } = useMockLoad('ok')
  const kini = ringkas(f.from, f.to, 2)
  const lalu = f.cmpRange ? ringkas(f.cmpRange.from, f.cmpRange.to, 2) : null
  const dVisitor = lalu ? delta(kini.visitor, lalu.visitor) : null
  const dConv = lalu && kini.conv != null && lalu.conv != null ? kini.conv - lalu.conv : null
  const labelCmp = f.compare === 'week' ? 'minggu sebelumnya' : 'periode sebelumnya'
  const seri = buildSeries(f.from, f.to, f.interval, 2)
  const roleView = ROLE_VIEW[role] || 'Executive Overview'

  const openAlerts = () => onNavigate?.('esthink-alerts')
  const alertStore = useEsthinkAlerts()
  const criticalAlerts = alertStore.filter(a => ['open','acknowledged'].includes(a.status))

  return (
    <EsthinkPage
      title="Overview"
      subtitle={`Ringkasan KPI, tren, dan prioritas lintas outlet · tampilan default: ${roleView}`}
    >
      <IntelFilterBar f={f} outlets={OUTLETS}/>


      {/* North-star flow strip */}
      <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap', marginBottom:14, fontSize:11, color:'var(--text-300)' }}>
        <span style={{ fontFamily:'var(--font-mono)', letterSpacing:'.06em' }}>NORTH-STAR</span>
        {['Traffic','Behavior','Service','Transaction','Experience','Action'].map((s, i) => (
          <span key={s} style={{ display:'flex', alignItems:'center', gap:8 }}>
            {i > 0 && <ChevronRight size={12} style={{ color:'var(--border-bright)' }}/>}
            <span style={{ color:'var(--text-200)', fontWeight:500 }}>{s}</span>
          </span>
        ))}
      </div>

      {/* KPI row — methodology-aware (FR-J05) */}
      <div className="g4 mb-4">
        <KpiCard label="Pengunjung" value={kini.visitor.toLocaleString('id-ID')} tone="cyan" icon={Users}
          sub={<><DeltaText value={dVisitor}/>{dVisitor != null && <> vs {labelCmp}</>}</>}
          methodology={METHODOLOGY.visitors} quality="good" freshnessSec={12}/>
        <KpiCard label="Conversion Rate" value={`${kini.conv.toFixed(1).replace('.', ',')}%`} tone="up" icon={TrendingUp}
          sub={<><DeltaText value={dConv} pp/>{dConv != null && <> vs {labelCmp}</>}</>}
          methodology={METHODOLOGY.conversion} quality="good"/>
        <KpiCard label="Revenue / Visitor" value="Rp 47rb" tone="cyan" icon={ShoppingBag}
          sub="Net · 6 outlet aktif" methodology={METHODOLOGY.rpv} quality="partial"/>
        <KpiCard label="Alert Kritis Aktif" value={String(criticalAlerts.filter(a=>a.severity==='critical').length)} tone="down" icon={AlertTriangle}
          sub="perlu tindakan · SLA berjalan"/>
      </div>

      {/* Staff caveat (FR-C06 / ADR-08) */}
      <div style={{ marginBottom:16 }}>
        <InlineNotice tone="warn">
          <b>Caveat metodologi:</b> denominator visitor pada KPI Retail masih dapat mencakup staff. Staff filtering aktif di 4 dari 6 outlet — KPI outlet lain diberi label <QualityBadge level="partial" small/> hingga tervalidasi.
        </InlineNotice>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1.5fr 1fr', gap:16, marginBottom:16 }}>
        {/* Trend */}
        <SectionCard title="Tren Pengunjung &amp; Transaksi"
          sub={`${intervalById(f.interval).label.toLowerCase()} · ${f.days} hari · ${seri.length} titik`}
          actions={<MethodologyTip meta={METHODOLOGY.visitors}/>}>
          {loading && <div style={{ height:200 }}/>}
          {error && <ErrorState onRetry={reload}/>}
          {ready && (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={seri}>
                <defs>
                  <linearGradient id="ovVis" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#5821B6" stopOpacity={0.32}/><stop offset="95%" stopColor="#5821B6" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="ovTx" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2DD4BF" stopOpacity={0.3}/><stop offset="95%" stopColor="#2DD4BF" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="t" tick={{ fontSize:9, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={28}/>
                <YAxis tick={{ fontSize:9, fill:'var(--text-300)' }} axisLine={false} tickLine={false} width={28}/>
                <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11 }}/>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                <Area type="monotone" dataKey="v" name="Pengunjung" stroke="#5821B6" fill="url(#ovVis)" strokeWidth={2} dot={false} isAnimationActive={false}/>
                <Area type="monotone" dataKey="tx" name="Transaksi" stroke="#2DD4BF" fill="url(#ovTx)" strokeWidth={2} dot={false} isAnimationActive={false}/>
              </AreaChart>
            </ResponsiveContainer>
          )}
          <div style={{ display:'flex', gap:16, justifyContent:'center', marginTop:6 }}>
            {[['Pengunjung','#5821B6'],['Transaksi','#2DD4BF']].map(([l,c]) => (
              <div key={l} style={{ display:'flex', alignItems:'center', gap:5, fontSize:10.5 }}>
                <div style={{ width:10, height:10, background:c, borderRadius:2 }}/><span style={{ color:'var(--text-300)' }}>{l}</span>
              </div>
            ))}
          </div>
        </SectionCard>

        {/* Conversion funnel */}
        <SectionCard title="Funnel — Traffic ke Transaksi" actions={<MethodologyTip meta={METHODOLOGY.conversion}/>}>
          <div style={{ display:'flex', flexDirection:'column', gap:9, marginTop:2 }}>
            {funnel.map((f, i) => {
              const pct = Math.round(f.value / funnel[0].value * 100)
              const drop = i > 0 ? Math.round((1 - f.value / funnel[i-1].value) * 100) : null
              return (
                <div key={f.name}>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:11.5, marginBottom:4 }}>
                    <span style={{ color:'var(--text-200)', fontWeight:500 }}>{f.name}</span>
                    <div style={{ display:'flex', gap:10, alignItems:'center' }}>
                      {drop != null && <span style={{ fontSize:10, color:'var(--down)' }}>▼ {drop}%</span>}
                      <span style={{ fontFamily:'var(--font-mono)', color:'var(--text-100)', fontWeight:600 }}>{f.value.toLocaleString('id-ID')}</span>
                    </div>
                  </div>
                  <div style={{ height:8, background:'var(--bg-overlay)', borderRadius:4, overflow:'hidden' }}>
                    <div style={{ width:`${pct}%`, height:'100%', background:f.fill, borderRadius:4, transition:'width .4s' }}/>
                  </div>
                </div>
              )
            })}
          </div>
          <div style={{ marginTop:14 }}>
            <AiNarrative cites="Funnel drop Queue→Transaction 53% · ALT-1042">
              Drop terbesar terjadi pada tahap <b>Queue/Service → Transaction (53%)</b>, terkonsentrasi di outlet Kelapa Gading (antrean Checkout melewati threshold). Menutup alert antrean berpotensi memulihkan sebagian transaksi.
            </AiNarrative>
          </div>
        </SectionCard>
      </div>

      {/* Exception-first: critical alerts + outlet ranking */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
        <SectionCard title="Prioritas — Exception Aktif" sub="diurutkan berdasarkan severity & impact"
          actions={<button className="btn-sm-outline" onClick={openAlerts}>Alert & Actions <ArrowRight size={12}/></button>} pad={false}>
          {loading && <table className="table"><TableSkeleton cols={3} rows={4}/></table>}
          {ready && criticalAlerts.length === 0 && <EmptyState title="Tidak ada exception aktif" hint="Semua KPI dalam batas normal."/>}
          {ready && criticalAlerts.length > 0 && (
            <div>
              {criticalAlerts.slice(0, 4).map((a, i) => (
                <div key={a.id} role="button" tabIndex={0} onClick={() => onNavigate?.('esthink-alerts', { alertId: a.id })} onKeyDown={onActivateKey(() => onNavigate?.('esthink-alerts', { alertId: a.id }))}
                  aria-label={`Buka alert ${a.id}`}
                  style={{ display:'flex', alignItems:'center', gap:12, padding:'11px 16px', cursor:'pointer',
                    borderBottom: i < 3 ? '1px solid var(--border-dim)' : 'none' }}>
                  <SeverityBadge sev={a.severity}/>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12.5, fontWeight:500, color:'var(--text-100)' }}>{a.rule} · {a.zone}</div>
                    <div style={{ fontSize:11, color:'var(--text-300)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                      {a.outlet} · {a.metric} {a.current} (thr {a.threshold})
                    </div>
                  </div>
                  <div style={{ textAlign:'right', flexShrink:0 }}>
                    <AlertStatusBadge status={a.status}/>
                    <div style={{ fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:3 }}>{a.createdAt}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Ranking Outlet — Conversion (cohort Retail)" sub="hanya cohort sebanding; outlet quality rendah di-flag"
          actions={<button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-benchmark')}>Benchmark <ArrowRight size={12}/></button>} pad={false}>
          <table className="table">
            <thead><tr><th>#</th><th>Outlet</th><th>Conversion</th><th>RPV</th><th>CSAT</th><th>Quality</th></tr></thead>
            <tbody>
              {BENCHMARK.map((b) => (
                <tr key={b.id} onClick={() => onNavigate?.('esthink-benchmark')}>
                  <td style={{ fontFamily:'var(--font-mono)', color:'var(--text-300)' }}>{b.rank ?? '—'}</td>
                  <td style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>{b.name}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:12, color: b.excluded ? 'var(--text-300)' : 'var(--cyan)' }}>{b.conv != null ? `${b.conv}%` : 'N/A'}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:12 }}>{b.rpv != null ? `Rp ${b.rpv}rb` : '—'}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:12 }}>{b.csat != null ? <span style={{ display:'inline-flex', alignItems:'center', gap:3 }}><Star size={10} style={{ color:'var(--warn)' }}/>{b.csat}</span> : '—'}</td>
                  <td><QualityBadge level={b.quality} small/></td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      </div>

    </EsthinkPage>
  )
}
