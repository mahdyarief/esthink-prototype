import { useState } from 'react'
import { OpenInStudio } from '../bi/_ui'
import { Activity, TrendingUp, Scale, Wallet, Lock, Landmark, FileSpreadsheet } from 'lucide-react'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, Area, ComposedChart } from 'recharts'
import { EsthinkPage, SectionCard, KpiCard, InlineNotice } from '../_shared'
import { BH_COMPONENTS, healthScore, healthBand, BH_TREND, BH_PL, BH_BS, BH_CASH, BH_SITES, BH_BUDGET, BH_AGING, BH_PROJECTION, COA_MAP, METH, pct, rp } from '../../../lib/esthinkExpansion'

// ESTHINK v3.0 · Financial Intelligence & Business Health (Epic Q) — 5 screen + COA Mapping.
// Mengikuti IFRS/PSAK, tie-out ke trial balance; ESTHINK hanya membaca (ADR-36).
// Paket inti termasuk di setiap Module License; profit per site & proyeksi 3 bulan = add-on Advanced (ADR-38).
const mono = { fontFamily:'var(--font-mono)' }
const DOMAIN = 'Business Health'
const ReadOnly = () => <InlineNotice tone="info">Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing. Periode November 2026 masih terbuka.</InlineNotice>
const ADDON_KEY = 'atlasone_esthink_bh_advanced'
const useAdvanced = () => {
  const [on, setOn] = useState(() => { try { return localStorage.getItem(ADDON_KEY) === '1' } catch { return false } })
  const set = (v) => { setOn(v); try { localStorage.setItem(ADDON_KEY, v ? '1' : '0') } catch {} }
  return [on, set]
}
const AddonLock = ({ onEnable }) => (
  <div style={{ display:'flex', alignItems:'center', gap:10, padding:'14px 16px', border:'1px dashed var(--border-base)', borderRadius:8, background:'var(--bg-overlay)' }}>
    <Lock size={16} style={{ color:'var(--text-300)' }}/>
    <div style={{ flex:1, fontSize:12, color:'var(--text-200)' }}>Bagian ini termasuk add-on <b>Business Health Advanced</b>. Hubungi Estrada untuk mengaktifkannya.</div>
    <button className="btn-sm-outline" onClick={onEnable}>Simulasikan add-on aktif</button>
  </div>
)
const ratio = (v, dp = 2) => v.toFixed(dp).replace('.', ',')

export function BhOverview({ onNavigate }) {
  const s = healthScore(), [band, tone] = healthBand(s)
  const gpm = (BH_PL.revenue - BH_PL.cogs) / BH_PL.revenue * 100
  const revGrowth = (BH_PL.revenue / BH_PL.prevRevenue - 1) * 100
  const netGrowth = (BH_PL.netIncome / BH_PL.prevNet - 1) * 100
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-fin-health"/>} title="Business Health — Overview" domain={DOMAIN} subtitle="Skor kesehatan bisnis, KPI dibanding bulan lalu, tren pendapatan & biaya, dan kinerja per site">
      <ReadOnly/>
      <div style={{ display:'grid', gridTemplateColumns:'minmax(240px, 320px) 1fr', gap:14, margin:'14px 0' }}>
        <SectionCard title="Skor kesehatan bisnis" sub="Bobot disetujui CFO klien">
          <div style={{ textAlign:'center', padding:'6px 0 10px' }}>
            <div style={{ ...mono, fontSize:46, fontWeight:700, color:`var(--${tone})` }}>{s}</div>
            <div style={{ fontSize:12, fontWeight:700, color:`var(--${tone})`, textTransform:'uppercase' }}>{band}</div>
          </div>
          <div style={{ display:'grid', gap:6 }}>
            {BH_COMPONENTS.map(c => (
              <div key={c.key} style={{ display:'grid', gridTemplateColumns:'1fr 40px 36px', gap:8, alignItems:'center', fontSize:11.5 }}>
                <span>{c.label}</span><span style={{ color:'var(--text-300)', textAlign:'right' }}>{c.weight}%</span><span style={{ ...mono, fontWeight:700, textAlign:'right', color:`var(--${healthBand(c.score)[1]})` }}>{c.score}</span>
              </div>
            ))}
          </div>
          <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:8 }}>Sehat ≥ 70 · Waspada 50–69 · Kritis &lt; 50. Bukan rating kredit.</div>
        </SectionCard>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(170px, 1fr))', gap:12, alignContent:'start' }}>
          <KpiCard label="Pendapatan (MTD)" value={rp(BH_PL.revenue)} sub={`${revGrowth >= 0 ? '▲' : '▼'} ${pct(Math.abs(revGrowth))} vs Okt`} tone={revGrowth >= 0 ? 'up' : 'down'} icon={TrendingUp} methodology={METH.health}/>
          <KpiCard label="Laba bersih" value={rp(BH_PL.netIncome)} sub={`${netGrowth >= 0 ? '▲' : '▼'} ${pct(Math.abs(netGrowth))} vs Okt`} tone={netGrowth >= 0 ? 'up' : 'down'}/>
          <KpiCard label="Gross profit margin" value={pct(gpm)} sub="laba kotor ÷ pendapatan"/>
          <KpiCard label="Arus kas operasional" value={rp(BH_CASH.ocf)} sub="kas bersih aktivitas operasi" icon={Wallet}/>
          <div style={{ gridColumn:'1 / -1' }}>
            <SectionCard title="Tren pendapatan & biaya (Rp M)" sub="6 bulan terakhir">
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={BH_TREND} margin={{ top:6, right:8, left:0, bottom:0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb"/><XAxis dataKey="m" tick={{ fontSize:11 }}/><YAxis tick={{ fontSize:11 }}/><Tooltip/><Legend wrapperStyle={{ fontSize:11 }}/>
                  <Line dataKey="rev" name="Pendapatan" stroke="#0ea5e9" strokeWidth={2} isAnimationActive={false}/>
                  <Line dataKey="cost" name="Biaya" stroke="#f59e0b" strokeWidth={2} isAnimationActive={false}/>
                </LineChart>
              </ResponsiveContainer>
            </SectionCard>
          </div>
        </div>
      </div>
      <SectionCard title="Kinerja per site" sub="Pendapatan dan margin langsung per site (sebelum alokasi biaya bersama)">
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:10 }}>
          {BH_SITES.map(x => { const m = (x.revenue - x.direct) / x.revenue * 100; return (
            <div key={x.site} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${m < 10 ? 'var(--warn)' : 'var(--up)'}` }}>
              <div style={{ fontSize:12.5, fontWeight:600 }}>{x.site}</div>
              <div style={{ ...mono, fontSize:18, fontWeight:700, margin:'4px 0' }}>{rp(x.revenue)}</div>
              <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Margin langsung {pct(m)}</div>
            </div>) })}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

export function BhFinancialHealth({ onNavigate }) {
  const B = BH_BS, P = BH_PL
  const cards = [
    ['Gross profit margin', pct((P.revenue - P.cogs) / P.revenue * 100), 'laba kotor ÷ pendapatan'],
    ['Net profit margin', pct(P.netIncome / P.revenue * 100), 'laba bersih ÷ pendapatan'],
    ['EBITDA margin', pct(P.ebitda / P.revenue * 100), 'ukuran non-IFRS'],
    ['Current ratio', ratio(B.currentAssets / B.currentLiab), 'aset lancar ÷ liabilitas jangka pendek'],
    ['Quick ratio', ratio((B.currentAssets - B.inventory) / B.currentLiab), '(aset lancar − persediaan) ÷ liabilitas JP'],
    ['Debt to equity', ratio(B.totalLiab / B.equity), 'total liabilitas ÷ ekuitas'],
    ['ROA (annualized)', pct(P.netIncome * 12 / B.totalAssetsAvg * 100), 'laba bersih ÷ rata-rata total aset'],
    ['ROE (annualized)', pct(P.netIncome * 12 / B.equityAvg * 100), 'laba bersih ÷ rata-rata ekuitas'],
  ]
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-fin-health"/>} title="Business Health — Financial Health" domain={DOMAIN} subtitle="Rasio profitabilitas, likuiditas, dan solvabilitas">
      <ReadOnly/>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(190px, 1fr))', gap:12, marginTop:14 }}>
        {cards.map(([l, v, s]) => <KpiCard key={l} label={l} value={v} sub={s} icon={Scale}/>)}
      </div>
    </EsthinkPage>
  )
}

export function BhProfitability({ onNavigate }) {
  const [adv, setAdv] = useAdvanced()
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-fin-health"/>} title="Business Health — Profitability" domain={DOMAIN} subtitle="Margin, profit per site, dan metode alokasi biaya bersama">
      <ReadOnly/>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(190px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="Gross profit margin" value={pct((BH_PL.revenue - BH_PL.cogs) / BH_PL.revenue * 100)}/>
        <KpiCard label="EBITDA margin" value={pct(BH_PL.ebitda / BH_PL.revenue * 100)} sub="ukuran non-IFRS"/>
        <KpiCard label="Net profit margin" value={pct(BH_PL.netIncome / BH_PL.revenue * 100)}/>
      </div>
      <SectionCard title="Profit per site" sub="Pendapatan site − biaya langsung − alokasi biaya bersama · metode alokasi: proporsional pendapatan (v2)">
        {!adv ? <AddonLock onEnable={() => setAdv(true)}/> : (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(230px, 1fr))', gap:10 }}>
            {BH_SITES.map(x => { const profit = x.revenue - x.direct - x.shared; return (
              <div key={x.site} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${profit < 0 ? 'var(--down)' : 'var(--up)'}` }}>
                <div style={{ fontSize:12.5, fontWeight:600 }}>{x.site}</div>
                <div style={{ ...mono, fontSize:18, fontWeight:700, margin:'4px 0', color: profit < 0 ? 'var(--down)' : 'var(--text-100)' }}>{rp(Math.abs(profit))}{profit < 0 ? ' rugi' : ''}</div>
                {[['Pendapatan', x.revenue], ['Biaya langsung', x.direct], ['Alokasi bersama', x.shared]].map(([k, v]) => (
                  <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize:11.5, color:'var(--text-300)' }}><span>{k}</span><span style={mono}>{rp(v)}</span></div>
                ))}
              </div>) })}
          </div>
        )}
        {adv && <div style={{ marginTop:10 }}><button className="btn-sm-ghost" onClick={() => setAdv(false)}>Kembalikan ke tanpa add-on</button></div>}
      </SectionCard>
    </EsthinkPage>
  )
}

export function BhCash({ onNavigate }) {
  const B = BH_BS, d = BH_CASH.days
  const dso = B.arAvg / B.creditRevenue * d, dio = B.inventory / BH_PL.cogs * d, dpo = B.apAvg / BH_PL.cogs * d
  const ccr = BH_PL.netIncome > 0 ? BH_CASH.ocf / BH_PL.netIncome : null
  const Aging = ({ title, rows, color }) => (
    <SectionCard title={title} sub="Nilai per bucket umur">
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={rows.map(r => ({ b:r.b, v:r.v / 1e9 }))} margin={{ top:6, right:8, left:0, bottom:0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb"/><XAxis dataKey="b" tick={{ fontSize:11 }}/><YAxis tick={{ fontSize:11 }} unit=" M"/><Tooltip/>
          <Bar dataKey="v" name="Rp M" fill={color} isAnimationActive={false}/>
        </BarChart>
      </ResponsiveContainer>
    </SectionCard>
  )
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-fin-kas"/>} title="Business Health — Cash & Working Capital" domain={DOMAIN} subtitle="Arus kas, DSO/DIO/DPO/CCC, serta aging piutang dan utang">
      <ReadOnly/>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(170px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="Arus kas operasional" value={rp(BH_CASH.ocf)} icon={Wallet}/>
        <KpiCard label="Cash conversion ratio" value={ccr == null ? 'N/A' : ratio(ccr)} sub="arus kas operasional ÷ laba bersih" na={ccr == null}/>
        <KpiCard label="DSO" value={`${Math.round(dso)} hari`} sub="piutang ÷ pendapatan kredit × hari"/>
        <KpiCard label="DIO" value={`${Math.round(dio)} hari`} sub="persediaan ÷ HPP × hari"/>
        <KpiCard label="DPO" value={`${Math.round(dpo)} hari`} sub="utang usaha ÷ HPP × hari"/>
        <KpiCard label="Cash conversion cycle" value={`${Math.round(dso + dio - dpo)} hari`} sub="DSO + DIO − DPO" tone="warn"/>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(320px, 1fr))', gap:14 }}>
        <Aging title="Aging piutang (AR)" rows={BH_AGING.ar} color="#0ea5e9"/>
        <Aging title="Aging utang (AP)" rows={BH_AGING.ap} color="#8b5cf6"/>
      </div>
    </EsthinkPage>
  )
}

export function BhGrowth({ onNavigate }) {
  const [adv, setAdv] = useAdvanced()
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-fin-health"/>} title="Business Health — Growth & Efficiency" domain={DOMAIN} subtitle="Pertumbuhan pendapatan, budget vs actual, dan proyeksi 3 bulan">
      <ReadOnly/>
      <SectionCard title="Budget vs actual (bulan berjalan)" sub="(Aktual − anggaran) ÷ anggaran. Hijau = favorable, merah = unfavorable." style={{ marginTop:14 }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:10 }}>
          {BH_BUDGET.map(b => { const v = (b.actual - b.budget) / b.budget * 100; const fav = b.kind === 'rev' ? v >= 0 : v <= 0; return (
            <div key={b.account} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${fav ? 'var(--up)' : 'var(--down)'}` }}>
              <div style={{ fontSize:12.5, fontWeight:600 }}>{b.account}</div>
              <div style={{ ...mono, fontSize:18, fontWeight:700, margin:'4px 0', color: fav ? 'var(--up)' : 'var(--down)' }}>{v >= 0 ? '+' : ''}{pct(v)}</div>
              <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Aktual {rp(b.actual)} · anggaran {rp(b.budget)}</div>
            </div>) })}
        </div>
      </SectionCard>
      <SectionCard title="Proyeksi pendapatan 3 bulan (Rp M)" sub="Model statistik dengan rentang keyakinan 80% dan backtest; bukan output LLM (ADR-37)" style={{ marginTop:14 }}>
        {!adv ? <AddonLock onEnable={() => setAdv(true)}/> : (
          <>
            <ResponsiveContainer width="100%" height={220}>
              <ComposedChart data={[...BH_TREND.map(t => ({ m:t.m, actual:t.rev })), ...BH_PROJECTION.map(p => ({ m:p.m, p:p.p, band:[p.lo, p.hi] }))]} margin={{ top:6, right:8, left:0, bottom:0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb"/><XAxis dataKey="m" tick={{ fontSize:11 }}/><YAxis tick={{ fontSize:11 }} domain={[8, 14]}/><Tooltip/><Legend wrapperStyle={{ fontSize:11 }}/>
                <Area dataKey="band" name="Rentang 80%" fill="#c4b5fd" stroke="none" isAnimationActive={false}/>
                <Line dataKey="actual" name="Aktual" stroke="#0ea5e9" strokeWidth={2} isAnimationActive={false}/>
                <Line dataKey="p" name="Proyeksi" stroke="#8b5cf6" strokeDasharray="5 4" strokeWidth={2} isAnimationActive={false}/>
              </ComposedChart>
            </ResponsiveContainer>
            <div style={{ fontSize:11, color:'var(--text-300)' }}>Backtest 6 bulan: MAPE 4,1%. <button className="btn-sm-ghost" onClick={() => setAdv(false)}>Kembalikan ke tanpa add-on</button></div>
          </>
        )}
      </SectionCard>
    </EsthinkPage>
  )
}

export function BhCoaMapping() {
  const [rows, setRows] = useState(COA_MAP)
  const cats = ['Pendapatan', 'HPP', 'Beban SDM', 'Beban Utilitas', 'Beban Operasional Lain', 'Pendapatan Lain-lain', 'Aset Lancar', 'Liabilitas Jangka Pendek']
  const issues = rows.filter(r => r.status !== 'mapped').length
  return (
    <EsthinkPage title="COA Mapping" domain={DOMAIN} subtitle="Memetakan akun sumber ke kategori laporan Business Health · versi pemetaan v3">
      <InlineNotice tone={issues ? 'warn' : 'info'}>{issues ? `${issues} akun belum dipetakan atau berstatus exception. Angka Business Health ditandai "sebagian" sampai semua akun terpetakan.` : 'Semua akun sudah dipetakan.'}</InlineNotice>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(260px, 1fr))', gap:10, marginTop:14 }}>
        {rows.map((r, i) => (
          <div key={r.code} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${r.status === 'mapped' ? 'var(--up)' : r.status === 'exception' ? 'var(--warn)' : 'var(--down)'}` }}>
            <div style={{ display:'flex', justifyContent:'space-between' }}>
              <span style={{ ...mono, fontSize:11, color:'var(--cyan)' }}>{r.code}</span>
              <span style={{ fontSize:10, fontWeight:700, textTransform:'uppercase', color: r.status === 'mapped' ? 'var(--up)' : r.status === 'exception' ? 'var(--warn)' : 'var(--down)' }}>{r.status === 'mapped' ? 'Terpetakan' : r.status === 'exception' ? 'Exception' : 'Belum'}</span>
            </div>
            <div style={{ fontSize:12.5, fontWeight:600, margin:'4px 0 8px' }}>{r.name}</div>
            <select aria-label={`Kategori ${r.name}`} value={cats.includes(r.category) ? r.category : ''} onChange={e => setRows(rs => rs.map((x, j) => j === i ? { ...x, category:e.target.value, status: e.target.value ? 'mapped' : 'unmapped' } : x))}
              style={{ width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:6, padding:'6px 8px', fontSize:12, color:'var(--text-100)' }} className="select">
              <option value="">— pilih kategori laporan —</option>
              {cats.map(c => <option key={c}>{c}</option>)}
            </select>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:6 }}>Versi {r.version}</div>
          </div>
        ))}
      </div>
    </EsthinkPage>
  )
}

