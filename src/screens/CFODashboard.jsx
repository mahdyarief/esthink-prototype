import { useState, useEffect, useMemo } from 'react'
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid, Cell
} from 'recharts'
import { Download, TrendingDown, TrendingUp, AlertTriangle, DollarSign, FileText, Layers, Activity, PiggyBank, EyeOff } from 'lucide-react'
import { AssetFinancials, DowntimeEvents, SlaContracts, Assets, getFinanceSettings, Tickets, Maintenance } from '../lib/api'
import { loadIncidentCosts, costMaps, isClosed, periodStatus } from '../lib/finCosts'
import { loadSlaInputs } from '../lib/downtime'
import {
  computeCfo, downtimeLoss, slaPenalty, slaRisk, idr, idrShort, DEFAULT_SETTINGS,
  withSlaFacts, slaAvailability, slaProjected, slaSufficient, SLA_COMPLETENESS_MIN, SLA_PROJECTION_METHOD, withBookValue,
  computeItFinance, QUALITY,
} from '../lib/finance'

// Label kualitas data (FR-SPF-010). Penyebabnya muncul saat kursor diarahkan.
const Q_BADGE = { [QUALITY.FULL]: 'badge-up', [QUALITY.PARTIAL]: 'badge-warn', [QUALITY.NONE]: 'badge-unknown' }
const QBadge = ({ q, why }) => (
  <span className={`badge ${Q_BADGE[q] || 'badge-unknown'}`} title={why || q}
    style={{ fontSize:9, padding:'1px 6px', marginLeft:6, verticalAlign:'middle', cursor: why ? 'help' : 'default' }}>{q}</span>
)

// Enam bulan s.d. periode terpilih — bukan daftar bulan yang ditanam di kode.
const BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']
function lastMonths(ym, n = 6) {
  const [y, m] = ym.split('-').map(Number)
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(y, m - 1 - (n - 1 - i), 1)
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: BULAN[d.getMonth()] }
  })
}
import { loadDisplay } from '../lib/displaySettings'
import { getPeriode, setPeriode, onPeriodeChange, asOfPeriod, periodeOptions, periodeLabel } from '../lib/periode'

const BarTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) return (
    <div style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:6, padding:'8px 12px', fontSize:11, fontFamily:'var(--font-mono)' }}>
      <div style={{ color:'var(--text-300)', marginBottom:3 }}>{label}</div>
      <div style={{ color:'var(--warn)' }}>{idr(payload[0].value * 1e6)}</div>
    </div>
  )
  return null
}

const LineTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) return (
    <div style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:6, padding:'8px 12px', fontSize:11, fontFamily:'var(--font-mono)' }}>
      <div style={{ color:'var(--text-300)', marginBottom:3 }}>{label}</div>
      <div style={{ color:'var(--down)' }}>{idr(payload[0].value * 1e6)}</div>
    </div>
  )
  return null
}

export default function CFODashboard({ tenantId, tenantName, role }) {
  // Periode acuan — satu nilai bersama Pengaturan Keuangan & Asset Registry.
  const [periode, setPeriodeLocal] = useState(getPeriode)
  useEffect(() => onPeriodeChange(setPeriodeLocal), [])
  const CURRENT_MONTH = periode
  const AS_OF = useMemo(() => asOfPeriod(periode), [periode])

  const [assets, setAssets] = useState([])
  const [events, setEvents] = useState([])
  const [slas, setSlas] = useState([])
  // Qualified downtime untuk SLA: alert device_unreachable + downtime_events.
  // Terpisah dari `events` (dasar Dampak Downtime) — lihat catatan di bawah.
  const [slaEvents, setSlaEvents] = useState({ events: [], windows: null })   // + Maintenance Window
  const [settings, setSettings] = useState(null)
  const [registry, setRegistry] = useState([])
  const [tickets, setTickets] = useState([])
  const [maintenance, setMaintenance] = useState([])
  const [selectedSla, setSelectedSla] = useState(null)
  const [disabledSlas, setDisabledSlas] = useState(() => new Set())
  // Preferensi tampilan (Settings ▸ Display) — bisa hide/show section SLA.
  const [showSlaSection, setShowSlaSection] = useState(true)
  useEffect(() => { setShowSlaSection(loadDisplay(tenantId).showSlaSection) }, [tenantId])
  // Kontrak SLA milik tenant itu sendiri, jadi company user boleh melihatnya —
  // ini uang mereka. Yang tetap mengatur tampil atau tidak hanya toggle di
  // Settings ▸ Display. (Sebelumnya dibatasi Super Admin, akibatnya section ini
  // praktis tidak pernah terlihat: Super Admin masuk ke Admin Console.)
  const showSla = showSlaSection

  useEffect(() => {
    if (!tenantId) return
    let active = true
    Promise.all([
      AssetFinancials.list(tenantId),
      DowntimeEvents.list(tenantId),
      SlaContracts.list(tenantId),
      getFinanceSettings(tenantId),
      Assets.list(tenantId),
      Tickets.list(tenantId),
      Maintenance.list(tenantId),
    ]).then(([a, e, s, fs, reg, tk, mw]) => {
      if (!active) return
      setTickets(tk ?? []); setMaintenance(mw ?? [])
      // Dashboard IT hanya memuat baris biaya modul IT. Baris kendaraan (module
      // FLEET) punya dashboard sendiri; kalau ikut, angka IT bercampur armada.
      setAssets((a ?? []).filter(r => (r.module || 'IT') === 'IT')); setEvents(e ?? []); setSlas(s ?? [])
      setSettings(fs ?? DEFAULT_SETTINGS); setRegistry(reg ?? [])
    })
    return () => { active = false }
  }, [tenantId])
  useEffect(() => {
    if (!tenantId) return
    let active = true
    loadSlaInputs(tenantId, AS_OF).then(d => { if (active) setSlaEvents(d) })
    return () => { active = false }
  }, [tenantId, AS_OF])

  const s = settings ?? DEFAULT_SETTINGS
  const mtdEvents = useMemo(() => events.filter(e => e.month === CURRENT_MONTH), [events, CURRENT_MONTH])
  // Kontrak yang di-off dikecualikan dari kalkulasi CFO.
  const slaKey = (c) => c.id ?? c.service
  // Kontrak diperkaya fakta hitung (jam terjadwal, qualified downtime, kelengkapan)
  // memakai fungsi yang sama dengan halaman Kontrak SLA. Sebelumnya halaman ini
  // membaca kolom actual_pct/projected_pct yang diketik, sehingga angkanya bisa
  // berbeda dari halaman Kontrak SLA untuk kontrak yang sama.
  // Catatan: Dampak Downtime (FIN-L1-GEN-02) masih memakai `events`
  // (downtime_events saja) karena alert belum membawa kritikalitas aset.
  const slasCalc = useMemo(
    () => slas.map(c => withSlaFacts(c, slaEvents.events, AS_OF, slaEvents.windows)), [slas, slaEvents, AS_OF])
  const enabledSlas = useMemo(() => slasCalc.filter(c => !disabledSlas.has(slaKey(c))), [slasCalc, disabledSlas])
  const toggleSla = (c) => setDisabledSlas(prev => {
    const n = new Set(prev); const k = slaKey(c)
    n.has(k) ? n.delete(k) : n.add(k)
    return n
  })
  // Nilai buku dilekatkan dari hasil hitung sebelum masuk computeCfo, supaya
  // Opportunity Cost memakai angka yang sama dengan yang tampil di layar.
  const registryByCode = useMemo(
    () => Object.fromEntries((registry ?? []).map(r => [r.code, r])), [registry])
  const assetsCalc = useMemo(
    () => withBookValue(assets, registryByCode, s, AS_OF), [assets, registryByCode, s, AS_OF])
  // Biaya insiden (Pengaturan Keuangan › Biaya insiden) & Maintenance Window selesai.
  const maps = useMemo(() => costMaps({
    tickets, maintenance, periode, costs: loadIncidentCosts(tenantId),
    assets: registry, vehicles: [],
  }), [tickets, maintenance, periode, registry, tenantId])
  const recovery = Object.values(maps.itRecovery).reduce((n, v) => n + v, 0)
  const per = periodStatus(tenantId, periode)
  const cfo = useMemo(
    () => computeCfo({ assets: assetsCalc, events: mtdEvents, slas: enabledSlas, settings: s, asOf: AS_OF, recovery }),
    [assetsCalc, mtdEvents, enabledSlas, s, recovery]
  )

  // Widget keuangan IT tambahan. Total Investasi memakai nilai buku HASIL HITUNG
  // (assetsCalc), bukan kolom book_value lama yang pernah diketik.
  const mwIT = Object.values(maps.itMaint).reduce((n, v) => n + v, 0)
  const totalMaintenanceMtd = useMemo(() => assets.reduce((t,a) => t + Number(a.monthly_cost || 0), 0) + mwIT, [assets, mwIT])
  const totalInvestasi      = useMemo(() => assetsCalc.reduce((t,a) => t + (a.book_computed ? Number(a.book_value || 0) : 0), 0), [assetsCalc])

  // TCO, Cost per Device/Site, Underutilized Link Leakage (FR-IT-039).
  const itf = useMemo(
    () => computeItFinance({ finRows: assetsCalc, registryByCode, events: mtdEvents, settings: s, asOf: AS_OF,
      recoveryByAsset: maps.itRecovery, maintByAsset: maps.itMaint }),
    [assetsCalc, registryByCode, mtdEvents, s, AS_OF, maps])
  const hiddenCost = cfo.inactiveBurden + itf.leakage
  const whyBook = itf.noBook ? `${itf.noBook} aset belum punya data pembelian (Harga/Tanggal Beli) di Asset Registry` : ''
  const whyUtil = itf.noUtil ? `${itf.noUtil} aset tanpa data utilisasi dari monitoring` : ''
  const worst = (...qs) => qs.includes(QUALITY.NONE) ? QUALITY.NONE : qs.includes(QUALITY.PARTIAL) ? QUALITY.PARTIAL : QUALITY.FULL

  // Top-10 Cost per Device = TCO per aset (juta IDR/bulan)
  const topAssets = useMemo(() => (
    [...itf.perAsset].sort((a, b) => b.tco - a.tco).slice(0, 10)
      .map(a => ({ name: a.name, cost: +(a.tco / 1e6).toFixed(1) }))
  ), [itf])

  // Tren dampak downtime 6 bulan s.d. periode terpilih (juta IDR)
  const months6 = useMemo(() => lastMonths(periode), [periode])
  const downtimeTrend = useMemo(() => {
    const byMonth = {}
    // Downtime terencana dikecualikan, sama seperti kartu Dampak Downtime.
    for (const e of events) {
      if (e.planned) continue
      byMonth[e.month] = (byMonth[e.month] || 0) + downtimeLoss(s, e) + Number(e.recovery_cost_idr || 0)
    }
    return months6.map(m => ({ bulan: m.label, val: +((byMonth[m.key] || 0) / 1e6).toFixed(1) }))
  }, [events, s, months6])

  // Perubahan vs bulan sebelumnya — dari dua titik terakhir grafik di atas.
  const prevLabel = months6[4]?.label
  const dtDelta = useMemo(() => {
    const prev = downtimeTrend[4]?.val || 0
    const cur  = downtimeTrend[5]?.val || 0
    return prev ? Math.round(((cur - prev) / prev) * 100) : 0
  }, [downtimeTrend])
  const noSla = slas.length === 0

  // "Bermasalah" = berisiko ATAU datanya belum cukup untuk dipakai menagih.
  // Kontrak yang aman dan datanya lengkap tidak perlu muncul di dashboard.
  const slaRows = useMemo(() => slasCalc.map(c => ({
    ...c,
    availability: slaAvailability(c),
    projected:    slaProjected(c, AS_OF),
    penalty:      slaPenalty(c, AS_OF),
    risk:         slaRisk(c, AS_OF),
    cukup:        slaSufficient(c),
    siap:         c.scope_ref != null && c.period_start != null && c.period_end != null,
    enabled:      !disabledSlas.has(slaKey(c)),
  })), [slasCalc, disabledSlas])
  const slaBermasalah = useMemo(
    () => slaRows.filter(r => r.risk !== 'ok' || !r.cukup || !r.siap), [slaRows])

  return (
    <div>
      <div className="page-hdr" style={{display:'flex', alignItems:'flex-end', justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Dashboard Finansial</h1>
          <div className="page-sub">Ringkasan biaya dari aset menganggur, downtime, & penalti SLA · periode {periodeLabel(periode)} · {tenantName ?? 'PT Lintas Tol Tbk'}
            {per.status === 'closed' && <span className="badge badge-unknown" style={{ marginLeft:8, fontSize:9.5 }}>Terkunci per {new Date(per.closed_at).toLocaleDateString('id-ID')}</span>}
          </div>
        </div>
        <div style={{display:'flex', gap:8, alignItems:'flex-end'}}>
          <div>
            <label htmlFor="cfo-periode" style={{display:'block', fontSize:10.5, color:'var(--text-300)', marginBottom:4, letterSpacing:'.03em'}}>Periode acuan</label>
            <select className="select w-full" id="cfo-periode" value={periode} onChange={e => { setPeriodeLocal(e.target.value); setPeriode(e.target.value) }}
              style={{background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)',
                      padding:'6px 10px', fontSize:12, color:'var(--text-100)', outline:'none'}}>
              {periodeOptions(12).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <button className="btn btn-sm-outline" disabled title="Belum aktif — fase implementasi" style={{opacity:.5, cursor:'not-allowed'}}><FileText size={13}/> Export PDF</button>
          <button className="btn btn-sm-outline" disabled title="Belum aktif — fase implementasi" style={{opacity:.5, cursor:'not-allowed'}}><Download size={13}/> Excel</button>
        </div>
      </div>

      {/* Headline: Sunk Cost vs Opportunity */}
      <div style={{
        background:'linear-gradient(135deg, rgba(220,38,38,.07) 0%, rgba(245,158,11,.06) 50%, var(--bg-surface) 100%)',
        border:'1px solid rgba(220,38,38,.18)', borderRadius:'var(--radius)',
        padding:'22px 28px', marginBottom:16,
        display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:16
      }}>
        <div>
          <div style={{fontFamily:'var(--font-mono)', fontSize:10, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.12em', marginBottom:8}}>
            Total Financial Exposure · Sunk Cost (MTD) + Opportunity Cost
            <QBadge q={worst(itf.qualityBook, itf.qualityUtil)} why={[whyBook, whyUtil].filter(Boolean).join(' · ')}/>
          </div>
          <div style={{fontFamily:'var(--font-display)', fontSize:38, fontWeight:800, color:'var(--text-100)', lineHeight:1}}>
            {idr(cfo.headline)}
          </div>
          <div style={{fontSize:13, color:'var(--text-300)', marginTop:6, display:'flex', gap:16, flexWrap:'wrap'}}>
            <span>Sunk = beban aset idle <b style={{color:'var(--text-200)'}}>{idrShort(cfo.inactiveBurden)}</b> ({cfo.inactiveCount} aset ≥{Number(s.idle_threshold_days)} hari) + dampak downtime <b style={{color:'var(--text-200)'}}>{idrShort(cfo.downtimeImpact)}</b></span>
            <span>·</span>
            <span>Opportunity = modal idle {idrShort(cfo.idleCapital)} × WACC {Number(s.idle_wacc_pct)}%/th ÷ 12</span>
          </div>
          <div style={{fontSize:11, color:'var(--text-300)', marginTop:6}} title="Belum ada aksi/tiket perbaikan yang selesai diverifikasi">
            <PiggyBank size={11} style={{verticalAlign:-1}}/> Saving: belum ada aksi terverifikasi<QBadge q={QUALITY.NONE}/>
          </div>
        </div>
        <div style={{display:'flex', gap:28}}>
          <div style={{textAlign:'center'}}>
            <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.1em', marginBottom:4}}>Sunk Cost</div>
            <div style={{fontFamily:'var(--font-display)', fontSize:22, fontWeight:700, color:'var(--down)'}}>{idrShort(cfo.sunkCost)}</div>
          </div>
          <div style={{width:1, background:'var(--border-dim)'}}/>
          <div style={{textAlign:'center'}}>
            <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.1em', marginBottom:4}}>Opportunity Cost</div>
            <div style={{fontFamily:'var(--font-display)', fontSize:22, fontWeight:700, color:'var(--warn)'}}>{idrShort(cfo.opportunityCost)}</div>
          </div>
        </div>
      </div>

      {/* Baris 1 — kerugian & risiko operasional (DASH-IT-01) */}
      <div className="g4 mb-4">
        <div className="kpi c-down">
          <div className="kpi-label">Dampak Downtime (MTD)<QBadge q={maps.pending.IT ? QUALITY.PARTIAL : QUALITY.FULL}
            why={maps.pending.IT ? `${maps.pending.IT} tiket korektif belum diisi biayanya di Pengaturan Keuangan › Biaya insiden` : ''}/></div>
          <div className="kpi-value" style={{fontSize:22}}>{idrShort(cfo.downtimeImpact)}</div>
          <div className="kpi-sub">
            {dtDelta !== 0 && <span style={{color: dtDelta>0?'var(--down)':'var(--up)'}}>{dtDelta>0?'↑':'↓'} {Math.abs(dtDelta)}% </span>}
            vs {prevLabel} · {cfo.incidents} insiden{recovery > 0 && ` · biaya pemulihan ${idrShort(recovery)}`}
          </div>
          <AlertTriangle size={36} className="kpi-icon"/>
        </div>
        {showSla && (
        <div className="kpi c-down">
          <div className="kpi-label">Eksposur Penalti SLA<QBadge q={noSla ? QUALITY.NONE : slasCalc.every(slaSufficient) ? QUALITY.FULL : QUALITY.PARTIAL}
            why={noSla ? 'Master Kontrak SLA belum diisi' : ''}/></div>
          {noSla
            ? <div className="kpi-value" style={{fontSize:15, color:'var(--text-300)'}}>Kontrak SLA belum diatur</div>
            : <div className="kpi-value" style={{fontSize:22}}>{idrShort(cfo.slaExposure)}</div>}
          <div className="kpi-sub">{noSla ? 'Isi master Kontrak SLA untuk menghitung eksposur' : `${cfo.slaAtRiskCount} kontrak berisiko`}</div>
          <DollarSign size={36} className="kpi-icon"/>
        </div>
        )}
        <div className="kpi c-orange">
          <div className="kpi-label">Gap Biaya MTTR<QBadge q={QUALITY.PARTIAL} why="MTTR Aktual & Jumlah Insiden masih diisi manual; target: diambil dari Ticketing (FIN-IT-12)"/></div>
          <div className="kpi-value" style={{fontSize:22}}>{idrShort(cfo.mttrCostGap)}</div>
          <div className="kpi-sub">MTTR aktual {cfo.actualMttr}j vs target {cfo.mttrTarget}j · {cfo.incidents} insiden</div>
          <TrendingUp size={36} className="kpi-icon"/>
        </div>
        <div className="kpi c-warn">
          <div className="kpi-label">Hidden Cost<QBadge q={itf.qualityUtil} why={whyUtil}/></div>
          <div className="kpi-value" style={{fontSize:22}}>{idrShort(hiddenCost)}</div>
          <div className="kpi-sub">Beban idle {idrShort(cfo.inactiveBurden)} · Leakage {idrShort(itf.leakage)} ({itf.leakageCount} aset di bawah target {itf.target}%, potensi)</div>
          <EyeOff size={36} className="kpi-icon"/>
        </div>
      </div>

      {/* Baris 2 — biaya & aset */}
      <div className="g2 mb-4">
        <div className="kpi c-cyan">
          <div className="kpi-label">Total TCO IT (bulan ini)<QBadge q={itf.qualityBook} why={whyBook}/></div>
          <div className="kpi-value" style={{fontSize:22}}>{idrShort(itf.tcoTotal)}</div>
          <div className="kpi-sub">
            {itf.perAsset.length} aset · Penyusutan {idrShort(itf.perAsset.reduce((n, a) => n + a.dep, 0))} · Biaya tetap {idrShort(totalMaintenanceMtd - mwIT)}
            {' '}· Downtime {idrShort(itf.perAsset.reduce((n, a) => n + a.downtime, 0))} · Maintenance window {idrShort(mwIT)}
          </div>
          <Layers size={36} className="kpi-icon"/>
        </div>
        <div className="kpi c-up">
          <div className="kpi-label">Total Investasi Aset IT<QBadge q={itf.qualityBook} why={whyBook}/></div>
          <div className="kpi-value" style={{fontSize:22}}>{idrShort(totalInvestasi)}</div>
          <div className="kpi-sub">Akumulasi nilai buku (dihitung){itf.noBook ? ` · ${itf.noBook} aset belum lengkap data pembelian` : ''}</div>
          <TrendingUp size={36} className="kpi-icon"/>
        </div>
      </div>

      {/* Charts row */}
      <div className="g2 mb-4">
        {/* Bar chart: top 10 cost assets */}
        <div className="card p-[15px] gap-0">
          <div className="sect-hdr">
            <span className="sect-lbl">Top 10 Cost per Device — TCO (juta IDR/bulan)</span>
          </div>
          <div className="chart-wrap" style={{height:230}}>
            {topAssets.length > 0 && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topAssets} layout="vertical" margin={{top:0,right:8,bottom:0,left:100}}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-dim)" horizontal={false}/>
                <XAxis type="number" tick={{fill:'var(--text-300)', fontSize:9.5, fontFamily:'var(--font-mono)'}} tickLine={false} axisLine={false}/>
                <YAxis type="category" dataKey="name" tick={{fill:'var(--text-200)', fontSize:9.5, fontFamily:'var(--font-mono)'}} tickLine={false} axisLine={false} width={96}/>
                <Tooltip content={<BarTooltip/>}/>
                <Bar dataKey="cost" radius={[0,3,3,0]} maxBarSize={16} isAnimationActive={false}>
                  {topAssets.map((e,i) => (
                    <Cell key={i} fill={i<3?'var(--down)':i<6?'var(--warn)':'var(--cyan)'}/>
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Line chart: downtime trend */}
        <div className="card p-[15px] gap-0">
          <div className="sect-hdr">
            <span className="sect-lbl">Tren Dampak Downtime — 6 Bulan (juta IDR)</span>
          </div>
          <div className="chart-wrap" style={{height:230}}>
            {downtimeTrend.length > 0 && (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={downtimeTrend} margin={{top:4,right:8,bottom:0,left:-10}}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-dim)" vertical={false}/>
                <XAxis dataKey="bulan" tick={{fill:'var(--text-300)', fontSize:9.5, fontFamily:'var(--font-mono)'}} tickLine={false} axisLine={false}/>
                <YAxis tick={{fill:'var(--text-300)', fontSize:9.5, fontFamily:'var(--font-mono)'}} tickLine={false} axisLine={false} tickFormatter={v=>`${v}`}/>
                <Tooltip content={<LineTooltip/>}/>
                <Line type="monotone" dataKey="val" stroke="var(--down)" strokeWidth={2.5}
                  dot={{fill:'var(--down)', r:4, strokeWidth:0}}
                  activeDot={{r:6, fill:'var(--down)'}} isAnimationActive={false}/>
              </LineChart>
            </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Cost per Site — TCO dikelompokkan menurut lokasi Asset Registry */}
      <div className="card p-[15px] gap-0 mb-4" style={{padding:0, overflow:'hidden'}}>
        <div style={{padding:'14px 18px 10px', display:'flex', alignItems:'center', justifyContent:'space-between'}}>
          <span className="sect-lbl">Cost per Site<QBadge q={itf.qualityBook} why={whyBook}/></span>
          <span style={{fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--text-300)'}}>TCO bulan ini · periode {periodeLabel(periode)}</span>
        </div>
        <div style={{overflowX:'auto'}}>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Lokasi</th><th>Jumlah aset</th><th>Penyusutan</th><th>Biaya/Bulan</th><th>Dampak Downtime</th><th>TCO</th><th>Porsi</th></tr></thead>
          <tbody>
            {itf.perSite.length === 0 && (
              <tr><td colSpan={7} style={{textAlign:'center', padding:'18px 0', fontSize:12.5, color:'var(--text-300)'}}>Belum ada data biaya aset.</td></tr>
            )}
            {itf.perSite.map(st => {
              const rows = itf.perAsset.filter(a => a.site === st.site)
              const sum = (k) => rows.reduce((t, a) => t + a[k], 0)
              return (
                <tr key={st.site}>
                  <td style={{color:'var(--text-100)', fontWeight:500}}>{st.site}</td>
                  <td className="mono">{st.count}</td>
                  <td className="mono">{idrShort(sum('dep'))}</td>
                  <td className="mono">{idrShort(sum('monthly'))}</td>
                  <td className="mono">{idrShort(sum('downtime'))}</td>
                  <td className="mono" style={{fontWeight:600, color:'var(--text-100)'}}>{idrShort(st.tco)}</td>
                  <td className="mono">{itf.tcoTotal ? Math.round(st.tco / itf.tcoTotal * 100) : 0}%</td>
                </tr>
              )
            })}
          </tbody>
        </table></div>
        </div>
      </div>

      {/* SLA at-risk table — role-gated + hide/show via Settings ▸ Display */}
      {showSla && noSla && (
        <div className="card p-[15px] gap-0" style={{fontSize:12.5, color:'var(--text-300)', textAlign:'center', padding:'18px 0'}}>
          Kontrak SLA belum diatur — tabel Kontrak SLA Berisiko akan tampil setelah master Kontrak SLA diisi.
        </div>
      )}
      {showSla && !noSla && (
      <div className="card p-[15px] gap-0" style={{padding:0, overflow:'hidden'}}>
        <div style={{padding:'14px 18px 10px', display:'flex', alignItems:'center', justifyContent:'space-between'}}>
          <div style={{display:'flex',alignItems:'center',gap:12}}>
            <span className="sect-lbl">Kontrak SLA Bermasalah</span>
            <span style={{fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--cyan)'}}>{slaBermasalah.length} dari {slas.length} kontrak</span>
          </div>
          <span style={{fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--text-300)'}}>Periode {periodeLabel(periode)}</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead>
            <tr>
              <th>Aktif</th><th>Layanan</th><th>Aset</th><th>Target SLA</th><th>Availability</th>
              <th>Proyeksi EOP</th><th>Eksposur Penalti</th><th>Risiko</th><th>Tindakan</th>
            </tr>
          </thead>
          <tbody>
            {slaBermasalah.length === 0 && (
              <tr><td colSpan={9} style={{textAlign:'center', padding:'18px 0', fontSize:12.5, color:'var(--text-300)'}}>
                Tidak ada kontrak bermasalah pada periode ini.
              </td></tr>
            )}
            {slaBermasalah.map(s => (
              <tr key={s.service} style={{opacity: s.enabled ? 1 : 0.45}}>
                <td>
                  <input className="input" type="checkbox" checked={s.enabled} onChange={()=>toggleSla(s)}
                    aria-label={`${s.enabled ? 'Nonaktifkan' : 'Aktifkan'} kontrak ${s.service}`}
                    style={{width:15,height:15,cursor:'pointer'}}/>
                </td>
                <td style={{color:'var(--text-100)', fontWeight:500}}>
                  {s.service}
                  {!s.siap && <div style={{fontSize:10, color:'var(--warn)', marginTop:2}}>aset / periode belum diisi</div>}
                  {s.siap && !s.cukup && <div style={{fontSize:10, color:'var(--warn)', marginTop:2}}>
                    data {Math.round(s.data_completeness_pct)}% — indikatif, belum layak menagih</div>}
                </td>
                <td className="mono" style={{fontSize:11, color: s.scope_ref ? 'var(--text-200)' : 'var(--warn)'}}>
                  {s.scope_ref || 'belum ditentukan'}
                </td>
                <td><span className="mono">{s.target_pct}%</span></td>
                <td>
                  <span className="mono" style={{color: s.availability == null ? 'var(--text-300)'
                    : s.availability < s.target_pct ? 'var(--down)' : 'var(--up)'}}>
                    {s.availability == null ? '—' : s.availability.toFixed(2) + '%'}
                  </span>
                </td>
                <td>
                  <span className="mono" style={{color: s.risk==='high'?'var(--down)': s.risk==='med'?'var(--warn)':'var(--up)'}}>
                    {s.projected == null ? '—' : s.projected.toFixed(2) + '%'}
                  </span>
                </td>
                <td>
                  <span className="mono" style={{color: s.penalty>0?'var(--down)':'var(--up)'}}>
                    {s.penalty > 0 ? idrShort(s.penalty) : '—'}
                  </span>
                </td>
                <td>
                  {s.risk==='high' && <span className="badge badge-critical">TINGGI</span>}
                  {s.risk==='med'  && <span className="badge badge-warn">SEDANG</span>}
                  {s.risk==='ok'   && <span className="badge badge-up">AMAN</span>}
                </td>
                <td>
                  {s.risk !== 'ok' && (
                    <button className="btn btn-sm-ghost" style={{fontSize:11, padding:'3px 9px'}} onClick={()=>setSelectedSla(s)}>Detail →</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <div style={{
          padding:'12px 18px',
          background:'var(--down-dim)',
          borderTop:'1px solid rgba(220,38,38,.15)',
          fontSize:12.5
        }}>
          <span style={{color:'var(--down)', fontWeight:500}}>⚠ Proyeksi:</span>
          <span style={{color:'var(--text-200)', marginLeft:8}}>
            Bila tren berlanjut, total eksposur penalti SLA periode {periodeLabel(periode)} mencapai <strong style={{color:'var(--warn)'}}>{idr(cfo.slaExposure)}</strong>
          </span>
        </div>
      </div>
      )}

      {/* SLA detail modal */}
      {selectedSla && (
        <div style={{position:'fixed',inset:0,zIndex:90,background:'rgba(0,0,0,.6)',display:'flex',alignItems:'center',justifyContent:'center'}}
          onClick={()=>setSelectedSla(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Rincian SLA ${selectedSla.service}`}
            style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',width:460,padding:24}}
            onClick={e=>e.stopPropagation()}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:16}}>
              <div>
                <h2 style={{fontSize:15,fontWeight:700,color:'var(--text-100)'}}>{selectedSla.service}</h2>
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:3}}>Rincian eksposur penalti SLA · {periodeLabel(periode)}</div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={()=>setSelectedSla(null)}>✕</button>
            </div>
            {/* Semua angka di sini sama dengan baris tabel: hasil hitung FIN-L1-IT-01
                dan FIN-L2-IT-04, bukan kolom actual_pct/projected_pct lama. */}
            {(() => {
              const pctTxt = (v) => (v == null ? '—' : `${Number(v).toFixed(2)}%`)
              const factor = selectedSla.penalty_factor_idr != null
                ? Number(selectedSla.penalty_factor_idr)
                : Number(selectedSla.penalty_per_tenth_idr || 0) * 10
              const gap = selectedSla.projected == null ? null
                : Math.max(0, Number(selectedSla.target_pct) - selectedSla.projected)
              const ex = selectedSla.excluded_source === 'window'
                ? `${Number(selectedSla.excluded_hours.toFixed(2))} jam · ${selectedSla.excluded_periods.map(p => p.code).join(', ')}`
                : selectedSla.excluded_source === 'legacy'
                  ? `${Number(selectedSla.excluded_hours)} jam · tanpa rincian periode`
                  : selectedSla.excluded_source === 'none' ? 'Tidak ada' : '—'
              return [
                ['Periode masuk', selectedSla.period_start ? `${selectedSla.period_start} s.d. ${selectedSla.period_end}` : '—'],
                ['Periode dikecualikan', ex],
                ['Target SLA', pctTxt(selectedSla.target_pct)],
                ['Availability berjalan', pctTxt(selectedSla.availability)],
                ['Proyeksi akhir periode', pctTxt(selectedSla.projected)],
                ['Selisih di bawah target', gap == null ? '—' : `${gap.toFixed(2)} poin`],
                ['Faktor penalti kontrak', `${idr(factor)} / 1% di bawah target`],
              ]
            })().map(([k,v]) => (
              <div key={k} style={{display:'flex',justifyContent:'space-between',padding:'8px 0',borderBottom:'1px solid var(--border-dim)',fontSize:12.5}}>
                <span style={{color:'var(--text-300)'}}>{k}</span>
                <span className="mono" style={{color:'var(--text-100)'}}>{v}</span>
              </div>
            ))}
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:16,padding:'12px 14px',background:'var(--down-dim)',borderRadius:'var(--radius)',border:'1px solid rgba(220,38,38,.15)'}}>
              <span style={{fontSize:12,color:'var(--text-200)'}}>Eksposur penalti</span>
              <span style={{fontFamily:'var(--font-display)',fontSize:20,fontWeight:800,color:selectedSla.penalty>0?'var(--down)':'var(--up)'}}>{selectedSla.penalty>0?idr(selectedSla.penalty):'—'}</span>
            </div>
            <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:10,lineHeight:1.55}}>
              Eksposur = selisih × faktor penalti per 1%. Metode proyeksi: {SLA_PROJECTION_METHOD.toLowerCase()}.
              {!selectedSla.cukup && <> Kelengkapan data di bawah {SLA_COMPLETENESS_MIN}% — angka indikatif.</>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
