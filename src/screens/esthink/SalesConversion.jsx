import { useState } from 'react'
import { TrendingUp, ShoppingBag, Megaphone, ArrowRight } from 'lucide-react'
import {
  ComposedChart, Area, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts'
import {
  EsthinkPage, KpiCard, SectionCard, MethodologyTip, InlineNotice, AiNarrative,
  QualityBadge, useMockLoad, ErrorState,
} from './_shared'
import { ORDER_MODES, ZONE_REVENUE, METHODOLOGY, OUTLETS } from '../../lib/esthinkData'
import { IntelFilterBar, useIntelFilter, DeltaText } from './IntelFilterBar'
import { buildSeries, ringkas, delta, intervalById } from '../../lib/intelFilter'

export default function SalesConversion({ onNavigate }) {
  const { loading, error, ready, reload } = useMockLoad('ok')
  const [domain, setDomain] = useState('retail')   // retail | fnb
  // Interval berlaku untuk grafik kedua domain; pembanding hanya didukung BE
  // pada summary Retail (Conversion Rate), jadi selectornya disembunyikan di F&B.
  const f = useIntelFilter({ interval:true, comparison:'full', seed:3 })
  const kini = ringkas(f.from, f.to, 3)
  const lalu = f.cmpRange ? ringkas(f.cmpRange.from, f.cmpRange.to, 3) : null
  const dConv = lalu && kini.conv != null && lalu.conv != null ? kini.conv - lalu.conv : null
  const labelCmp = f.compare === 'week' ? 'minggu sebelumnya' : 'periode sebelumnya'
  const seri = buildSeries(f.from, f.to, f.interval, 3)

  const onsiteOrders = ORDER_MODES.filter(m => m.onsite).reduce((s, m) => s + m.orders, 0)

  return (
    <EsthinkPage title="Sales & Conversion" subtitle="Traffic ke transaksi & revenue — metrik metodologi-aware Retail vs F&B"
      actions={
        <>
          <div style={{ display:'flex', background:'var(--bg-overlay)', borderRadius:'var(--radius)', padding:2 }}>
            {[['retail','Retail'],['fnb','F&B']].map(([v, l]) => (
              <button key={v} onClick={() => setDomain(v)} className="btn-sm"
                style={{ background: domain === v ? 'var(--cyan)' : 'transparent', color: domain === v ? '#fff' : 'var(--text-300)' }}>{l}</button>
            ))}
          </div>
        </>
      }>

      <IntelFilterBar f={{ ...f, comparison: domain === 'retail' && 'full' }} outlets={OUTLETS}/>

      {/* Mandatory methodology rule banner (12.3) */}
      <div style={{ marginBottom:16 }}>
        {domain === 'retail' ? (
          <InlineNotice tone="warn">
            <b>Conversion Rate = Transaksi ÷ Visitor.</b> Denominator visitor masih dapat mencakup staff hingga staff filtering aktif untuk outlet terkait <QualityBadge level="partial" small/>. Zero traffic → N/A.
          </InlineNotice>
        ) : (
          <InlineNotice tone="warn">
            <b>F&B memakai Bill-to-Visitor Ratio, bukan Conversion Rate.</b> Satu bill dapat mewakili beberapa orang (party counting). Delivery dikeluarkan dari metrik onsite. Order mode wajib dipisah.
          </InlineNotice>
        )}
      </div>

      {/* KPI — swap by domain */}
      {domain === 'retail' ? (
        <div className="g4 mb-4">
          <KpiCard label="Conversion Rate" value={`${kini.conv.toFixed(1).replace('.', ',')}%`} tone="up" icon={TrendingUp}
            sub={<><DeltaText value={dConv} pp/>{dConv != null && <> vs {labelCmp}</>}</>}
            methodology={METHODOLOGY.conversion} quality="partial"/>
          <KpiCard label="Revenue / Visitor" value="Rp 47rb" tone="cyan" icon={ShoppingBag} sub="net completed tx" methodology={METHODOLOGY.rpv} quality="good"/>
          <KpiCard label="Avg Transaction Value" value="Rp 302rb" tone="cyan" sub="net · tax/discount konsisten"/>
          <KpiCard label="Transaction / Visitor" value="0,16" tone="text" sub="dapat > conversion bila repeat tx"/>
        </div>
      ) : (
        <div className="g4 mb-4">
          <KpiCard label="Bill-to-Visitor Ratio" value="0,71" tone="up" icon={TrendingUp} sub="dine-in · BUKAN conversion" methodology={METHODOLOGY.billRatio} quality="good"/>
          <KpiCard label="Revenue / Onsite Visitor" value="Rp 38rb" tone="cyan" icon={ShoppingBag} sub="delivery dikecualikan"/>
          <KpiCard label="Onsite Orders" value={String(onsiteOrders)} tone="text" sub="dine-in + takeaway + drive-thru"/>
          <KpiCard label="Party Size (est.)" value="2,3 org/bill" tone="warn" sub="pelengkap — hingga tervalidasi"/>
        </div>
      )}

      {/* Traffic–sales overlay (FR-F01) */}
      <SectionCard title="Overlay Traffic · Transaksi · Revenue"
        sub={`${intervalById(f.interval).label.toLowerCase()} · ${f.days} hari · ${seri.length} titik · semua series pada outlet & time window yang sama`}
        actions={<MethodologyTip meta={METHODOLOGY.conversion}/>} style={{ marginBottom:16 }}>
        {error && <ErrorState onRetry={reload}/>}
        {!error && (
          <ResponsiveContainer width="100%" height={230}>
            <ComposedChart data={seri}>
              <defs>
                <linearGradient id="scVis" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#5821B6" stopOpacity={0.25}/><stop offset="95%" stopColor="#5821B6" stopOpacity={0}/></linearGradient>
              </defs>
              <XAxis dataKey="t" tick={{ fontSize:9, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={28}/>
              <YAxis yAxisId="l" tick={{ fontSize:9, fill:'var(--text-300)' }} axisLine={false} tickLine={false} width={30}/>
              <YAxis yAxisId="r" orientation="right" tick={{ fontSize:9, fill:'var(--text-300)' }} axisLine={false} tickLine={false} width={30}/>
              <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11 }}/>
              <Legend wrapperStyle={{ fontSize:10.5 }}/>
              <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
              <Area yAxisId="l" type="monotone" dataKey="v" name="Pengunjung" stroke="#5821B6" fill="url(#scVis)" strokeWidth={2} dot={false} isAnimationActive={false}/>
              <Bar yAxisId="r" dataKey="tx" name="Transaksi" fill="#2DD4BF" radius={[2,2,0,0]} barSize={10} isAnimationActive={false}/>
            </ComposedChart>
          </ResponsiveContainer>
        )}
        <AiNarrative cites="Traffic +12% · Transaksi +2% · ALT-1036">
          Traffic naik ~12% pukul 16:00–18:00 namun transaksi hanya +2% — indikasi <b>traffic–sales gap</b> (respons konversi lemah). Kemungkinan penyebab: antrean checkout & friction pada peak sore.
        </AiNarrative>
      </SectionCard>

      {domain === 'fnb' && (
        <SectionCard title="Order Mode — Pemisahan Wajib (FR-F04)" sub="delivery bukan onsite; unknown dilaporkan terpisah" style={{ marginBottom:16 }} pad={false}>
          <table className="table">
            <thead><tr><th>Order Mode</th><th>Orders</th><th>Revenue</th><th>Share</th><th>Onsite?</th></tr></thead>
            <tbody>
              {ORDER_MODES.map(m => (
                <tr key={m.mode}>
                  <td style={{ fontWeight:500, color:'var(--text-100)' }}>{m.mode}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:12 }}>{m.orders}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:12, color:'var(--cyan)' }}>{m.revenue}</td>
                  <td>
                    <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                      <div style={{ width:60, height:5, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}>
                        <div style={{ width:`${m.share}%`, height:'100%', background: m.onsite ? '#5821B6' : 'var(--text-300)', borderRadius:3 }}/>
                      </div>
                      <span style={{ fontFamily:'var(--font-mono)', fontSize:11 }}>{m.share}%</span>
                    </div>
                  </td>
                  <td>{m.onsite ? <span className="badge badge-up">Onsite</span> : <span className="badge badge-unknown">Excluded</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      )}

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
        {/* Revenue opportunity (FR-F07) */}
        <SectionCard title="Revenue Opportunity — Estimasi" sub="(Target conversion − aktual) × visitor × ATV">
          <div style={{ display:'flex', alignItems:'baseline', gap:10, marginBottom:6 }}>
            <span style={{ fontSize:30, fontFamily:'var(--font-display)', fontWeight:700, color:'var(--warn)' }}>Rp 18,4jt</span>
            <span style={{ fontSize:12, color:'var(--text-300)' }}>/ minggu (estimasi)</span>
          </div>
          <div style={{ fontSize:12, color:'var(--text-200)', lineHeight:1.6, marginBottom:12 }}>
            Target conversion <b>18%</b> vs aktual <b>15,6%</b> pada 6.842 visitor · ATV Rp 302rb.
          </div>
          <InlineNotice tone="info">
            Nilai adalah <b>estimasi berbasis target/baseline</b>, hanya ditampilkan bila target &gt; aktual dan data quality pass — bukan jaminan revenue.
          </InlineNotice>
        </SectionCard>

        {/* Revenue per zone (FR-F09) */}
        <SectionCard title="Revenue per Zona (Retail)" sub="hanya bila zone-transaction link tersedia" pad={false}>
          <table className="table">
            <thead><tr><th>Zona</th><th>Revenue (jt)</th><th>Conversion</th></tr></thead>
            <tbody>
              {ZONE_REVENUE.map(z => (
                <tr key={z.zone}>
                  <td style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>{z.zone}</td>
                  <td>
                    <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                      <div style={{ width:70, height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}>
                        <div style={{ width:`${z.revenue / 24.1 * 100}%`, height:'100%', background:'#5821B6', borderRadius:3 }}/>
                      </div>
                      <span style={{ fontFamily:'var(--font-mono)', fontSize:12, color:'var(--cyan)' }}>{z.revenue}</span>
                    </div>
                  </td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:12, color: z.conv == null ? 'var(--text-300)' : parseFloat(z.conv) > 25 ? 'var(--up)' : 'var(--text-100)' }}>{z.conv != null ? `${z.conv}%` : 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      </div>

      {/* Campaign Intelligence (FR-F10) */}
      <SectionCard title="Campaign Intelligence — Baseline/Control (FR-F10)" sub="uplift sebagai estimasi dengan metodologi, bukan atribusi kausal"
        actions={<Megaphone size={14} style={{ color:'#5821B6' }}/>} style={{ marginTop:16 }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12 }}>
          {[
            ['Kampanye', 'Promo Beauty 8.8', 'text'],
            ['Uplift conversion (est.)', '+2,1pp', 'up'],
            ['Metodologi', 'vs control cohort', 'text'],
          ].map(([l, v, t]) => (
            <div key={l} style={{ background:'var(--bg-overlay)', borderRadius:8, padding:'10px 12px' }}>
              <div style={{ fontSize:10, color:'var(--text-300)', marginBottom:3 }}>{l}</div>
              <div style={{ fontSize:14, fontWeight:600, color: t === 'up' ? 'var(--up)' : 'var(--text-100)' }}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop:12 }}>
          <InlineNotice tone="info">Uplift dihitung terhadap <b>control group</b> dengan minimum sample terlihat. Tanpa control/attribution data, sistem tidak mengklaim atribusi kausal.</InlineNotice>
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}
