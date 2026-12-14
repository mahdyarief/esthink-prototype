import { useState, useEffect, useMemo } from 'react'
import {
  Server, Truck, Factory, HeartPulse, Building2,
  FileText, Download, PiggyBank, Lock, Unlock, ExternalLink, Info,
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, Cell,
  ResponsiveContainer, CartesianGrid,
} from 'recharts'
import { idr, QUALITY } from '../lib/finance'
import { AuditLogs } from '../lib/api'
import { buildWorkbook } from '../lib/xlsx'
import { getPeriode, setPeriode, onPeriodeChange, periodeOptions, asOfPeriod } from '../lib/periode'
import { loadExecInputs, computeExecutive, loadExecSla, qualityOf } from '../lib/cfoSummary'

// ============================================================================
// CFO Dashboard — Financial Dashboard Utama (ESOPT PRD v2.3 FR-SPF-035, bab
// 11.11). Mengikuti PRD CFO Dashboard v1.0.
//
// Layar ini tidak punya input dan tidak punya rumus. Setiap angka domain
// dibaca dari engine yang sama dengan Dashboard Finansial domain itu untuk
// periode yang sama (lib/cfoSummary), lalu hanya dijumlahkan. Periode yang
// sudah ditutup dibaca dari snapshot Tutup Periode.
// ============================================================================

const Q_BADGE = { [QUALITY.FULL]: 'badge-up', [QUALITY.PARTIAL]: 'badge-warn', [QUALITY.NONE]: 'badge-unknown' }
// Label kualitas disimpan dalam bahasa Indonesia (dipakai sebagai kunci di
// mesin hitung); hanya TAMPILANNYA yang diterjemahkan.
const Q_EN = { [QUALITY.FULL]: 'Complete', [QUALITY.PARTIAL]: 'Partial', [QUALITY.NONE]: 'Insufficient' }
const qLabel = (q, en) => (en ? Q_EN[q] || q : q)
const QBadge = ({ q, why, en }) => (
  <span className={`badge ${Q_BADGE[q] || 'badge-unknown'}`} title={why || qLabel(q, en)}
    style={{ fontSize:9, padding:'1px 6px', marginLeft:6, verticalAlign:'middle', cursor: why ? 'help' : 'default' }}>{qLabel(q, en)}</span>
)

// Tampilan per domain. `menu` = kunci lisensi tenant.
const DOMAIN_UI = {
  it:    { label:'IT Infrastructure', short:'IT',    icon:Server, color:'var(--cyan)', fill:'#06B6D4', hubTab:'IT Infrastructure' },
  fleet: { label:'Fleet & Vehicle',   short:'Fleet', icon:Truck,  color:'var(--warn)', fill:'#F59E0B', hubTab:'Fleet & Vehicle' },
}
// Domain yang Financial Engine-nya belum ada: tampil tanpa angka bila dilisensikan.
const PENDING = [
  { menu:'manufacturing', label:'Manufacturing', icon:Factory },
  { menu:'healthcare',    label:'Healthcare',    icon:HeartPulse },
  { menu:'building',      label:'Building',      icon:Building2 },
]

const BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']
const MONTHS_EN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
function lastMonths(ym, n = 6, en = false) {
  const [y, m] = ym.split('-').map(Number)
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(y, m - 1 - (n - 1 - i), 1)
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: (en ? MONTHS_EN : BULAN)[d.getMonth()] }
  })
}

// Bahasa Inggris: pemisah ribuan koma dan "M" (million) sebagai ganti "jt".
const moneyOf = (en) => (n) => (en ? 'Rp ' + Math.round(Number(n) || 0).toLocaleString('en-US') : idr(n))
const jtOf = (en) => (n) => (en
  ? 'Rp ' + (n / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'M'
  : 'Rp ' + (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt')
const toJt = (n) => +(n / 1e6).toFixed(2)
const tglOf = (en) => (d) => new Date(d).toLocaleDateString(en ? 'en-GB' : 'id-ID', { day:'numeric', month:'short', year:'numeric' })
const lbl = { fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.1em', marginBottom:4 }

const TrendTip = ({ active, payload, label, en }) => {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  const money = moneyOf(en)
  return (
    <div style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:6, padding:'8px 12px', fontSize:11 }}>
      <div style={{ color:'var(--text-300)', marginBottom:3 }}>{label} · {row.locked ? (en ? 'locked' : 'terkunci') : (en ? 'not closed yet' : 'belum ditutup')}</div>
      {payload.map(p => <div key={p.dataKey} style={{ fontFamily:'var(--font-mono)' }}>{p.dataKey} {money(p.value * 1e6)}</div>)}
      <div style={{ fontFamily:'var(--font-mono)', fontWeight:700, marginTop:2 }}>Total {money(row.total)}</div>
    </div>
  )
}

export default function CFOExecutive({ tenantId, tenantName, onNavigate, entitled, user, lang }) {
  // Tombol bahasa di header aplikasi mengirim 'ID' atau 'EN'.
  const en = lang === 'EN'
  const t = (id, enText) => (en ? enText : id)
  const money = moneyOf(en), jt = jtOf(en), tgl = tglOf(en)
  const locale = en ? 'en-GB' : 'id-ID'
  const perLabel = (ym) => asOfPeriod(ym).toLocaleDateString(locale, { month:'long', year:'numeric' })
  const [periode, setPeriodeLocal] = useState(getPeriode)
  useEffect(() => onPeriodeChange(setPeriodeLocal), [])
  const gantiPeriode = (v) => { setPeriodeLocal(v); setPeriode(v) }   // ikut Dashboard Finansial & Pengaturan Keuangan

  const [inp, setInp] = useState(null)
  const [loadedAt, setLoadedAt] = useState(null)
  const [sla, setSla] = useState(null)
  useEffect(() => {
    if (!tenantId) return
    let ok = true
    loadExecInputs(tenantId).then(d => { if (ok) { setInp(d); setLoadedAt(new Date()) } })
    return () => { ok = false }
  }, [tenantId])
  useEffect(() => {
    if (!tenantId) return
    let ok = true
    setSla(null)
    loadExecSla(tenantId, periode).then(d => { if (ok) setSla(d) }).catch(() => { if (ok) setSla({ events: [], windows: null }) })
    return () => { ok = false }
  }, [tenantId, periode])

  // Lisensi: domain tidak berlisensi tidak tampil sama sekali (CFO-07).
  const licensed = (menu) => !entitled || entitled.has(menu)
  const ex = useMemo(() => inp && computeExecutive(inp, periode, sla, lang), [inp, periode, sla, lang])
  const domains = useMemo(() => (ex?.domains || []).filter(d => licensed(d.menu)).map(d => ({ ...d, ...DOMAIN_UI[d.key] })), [ex, entitled])
  const pending = PENDING.filter(p => entitled && entitled.has(p.menu))

  const months = useMemo(() => lastMonths(periode, 6, en), [periode, en])
  const trend = useMemo(() => inp ? months.map(m => {
    const e = m.key === periode ? ex : computeExecutive(inp, m.key)
    const row = { m: m.label, locked: e.locked, total: 0 }
    for (const d of e.domains.filter(x => licensed(x.menu))) {
      const v = d.sunk + d.opp
      row[DOMAIN_UI[d.key].short] = toJt(v); row.total += v
    }
    return row
  }) : [], [inp, months, ex, entitled])

  if (!ex) return <div style={{ padding:32, color:'var(--text-300)', fontSize:12 }}>{t('Memuat ringkasan eksekutif…', 'Loading executive summary…')}</div>

  const sum = (k) => domains.reduce((t, d) => t + d[k], 0)
  const sunk = sum('sunk'), opp = sum('opp'), tfe = sunk + opp
  const tco = sum('tco'), hidden = sum('hidden')
  const q = qualityOf(domains.map(d => d.q))
  const qWhy = domains.map(d => d.why).filter(Boolean).join(' · ')
  const sources = ex.sources.filter(s => licensed(s.domain === 'IT' ? 'it' : 'fleet'))
  const top = sources.slice(0, 5)
  const topSum = top.reduce((n, t) => n + t.amt, 0)
  const rest = sources.slice(5)
  const restSum = rest.reduce((n, t) => n + t.amt, 0)
  const tanpaAset = tfe - topSum - restSum   // mis. biaya pemulihan tanpa kode aset
  const comp = domains.map(d => ({ name: d.short, Sunk: toJt(d.sunk), Opportunity: toJt(d.opp) }))
  const asOfTxt = asOfPeriod(periode).toLocaleDateString(locale, { day:'numeric', month:'long', year:'numeric' })
  const buka = (d) => onNavigate && onNavigate('dashboard-cfo', { module: DOMAIN_UI[d]?.hubTab })

  // Ekspor tercatat di Audit Log (FR-SPF-022, CFO-12).
  const audit = (action) => AuditLogs.create(tenantId, {
    action, object_id: 'CFO Dashboard', detail: `${t('Periode', 'Period')} ${perLabel(periode)}${ex.locked ? t(' (terkunci)', ' (locked)') : t(' (terbuka)', ' (open)')}`,
    ts: new Date().toISOString(), actor_user: user?.name || '—',
  }).catch(() => {})
  const exportPdf = () => { audit('Export PDF CFO Dashboard'); setTimeout(() => window.print(), 50) }
  const exportExcel = () => {
    const bytes = buildWorkbook([
      { sheetName:t('Ringkasan', 'Summary'), labelCol:true, filter:false,
        columns:[{ key:'k', label:t('Angka', 'Figure'), width:30 }, { key:'v', label:t('Nilai (Rp)', 'Value (Rp)'), width:20, type:'number' }],
        rows:[
          { k:'Total Financial Exposure', v:tfe }, { k:'Sunk Cost', v:sunk }, { k:'Opportunity Cost', v:opp },
          { k:'Total TCO', v:tco }, { k:t('Hidden Cost (tidak dijumlahkan ke headline)', 'Hidden Cost (not added to headline)'), v:hidden },
        ] },
      { sheetName:t('Per Domain', 'By Domain'),
        columns:[{ key:'d', label:'Domain', width:20 }, { key:'s', label:'Sunk', width:16, type:'number' }, { key:'o', label:'Opportunity', width:16, type:'number' },
          { key:'e', label:'Exposure', width:16, type:'number' }, { key:'t', label:'TCO', width:16, type:'number' }, { key:'h', label:'Hidden Cost', width:16, type:'number' },
          { key:'r', label:t('Risiko lain', 'Other risks'), width:40 }, { key:'q', label:t('Kualitas', 'Data quality'), width:14 }],
        rows: domains.map(d => ({ d:d.label, s:d.sunk, o:d.opp, e:d.sunk + d.opp, t:d.tco, h:d.hidden, r:d.risk, q:qLabel(d.q, en) })) },
      { sheetName:t('Sumber Exposure', 'Exposure Sources'),
        columns:[{ key:'n', label:t('Aset / Kendaraan', 'Asset / Vehicle'), width:22 }, { key:'d', label:'Domain', width:8 }, { key:'k', label:t('Penyebab', 'Cause'), width:34 },
          { key:'a', label:'Exposure', width:16, type:'number' }, { key:'r', label:t('Rincian', 'Breakdown'), width:50 }],
        rows: sources.map(s => ({ n:s.name, d:s.domain, k:s.kind, a:s.amt, r:s.rinci })) },
    ])
    const url = URL.createObjectURL(new Blob([bytes], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    const a = document.createElement('a'); a.href = url; a.download = `cfo-dashboard-${periode}.xlsx`
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url)
    audit('Export Excel CFO Dashboard')
  }

  return (
    <div>
      {/* Header */}
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', gap:12, flexWrap:'wrap' }}>
        <div>
          <h1 className="page-title">CFO Dashboard <span style={{ fontSize:14, fontWeight:500, color:'var(--text-300)' }}>{t('per', 'as of')} {asOfTxt}</span></h1>
          <div className="page-sub">
            {t('Financial Dashboard Utama · konsolidasi domain berlisensi', 'Main Financial Dashboard · consolidation of licensed domains')} · {tenantName ?? 'PT Lintas Tol Tbk'}
            {' · '}{ex.locked
              ? <>{t('angka snapshot Tutup Periode', 'figures from Period Close snapshot')} {ex.closedAt ? tgl(ex.closedAt) : ''}</>
              : <>{t('diperbarui', 'updated')} {loadedAt?.toLocaleTimeString(locale, { hour:'2-digit', minute:'2-digit' })} WIB</>}
          </div>
        </div>
        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
          <select className="select w-full" aria-label={t('Periode acuan', 'Reference period')} value={periode} onChange={e => gantiPeriode(e.target.value)} style={{ width:160 }}>
            {periodeOptions(12).map(o => <option key={o.value} value={o.value}>{perLabel(o.value)}</option>)}
          </select>
          {ex.locked
            ? <span className="badge badge-unknown" title={t('Ditutup di Pengaturan Keuangan · angka dibaca dari snapshot dan tidak berubah', 'Closed in Finance Settings · figures are read from the snapshot and do not change')}>
                <Lock size={10} style={{ verticalAlign:-1 }}/> {t('Terkunci per', 'Locked as of')} {ex.closedAt ? tgl(ex.closedAt) : '—'}</span>
            : <span className="badge badge-warn" title={t('Periode belum ditutup · angka dihitung langsung dengan tarif tersimpan', 'Period not closed yet · figures are calculated live with the saved rates')}>
                <Unlock size={10} style={{ verticalAlign:-1 }}/> {t('Terbuka', 'Open')}</span>}
          <button className="btn btn-sm-outline" onClick={exportPdf}><FileText size={13}/> Export PDF</button>
          <button className="btn btn-sm-outline" onClick={exportExcel}><Download size={13}/> Excel</button>
        </div>
      </div>

      {/* Headline: Total Financial Exposure = Sunk + Opportunity (FR-SPF-035, 11.11) */}
      <div style={{
        background:'linear-gradient(135deg, rgba(88,33,182,.08) 0%, rgba(6,182,212,.06) 55%, var(--bg-surface) 100%)',
        border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'22px 28px', marginBottom:16,
        display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:20,
      }}>
        <div style={{ minWidth:320 }}>
          <div style={{ ...lbl, fontSize:10, marginBottom:8 }}>Total Financial Exposure · Sunk Cost (MTD) + Opportunity Cost · {t('semua domain', 'all domains')}
            <QBadge q={q} why={qWhy} en={en}/></div>
          <div style={{ fontFamily:'var(--font-display)', fontSize:38, fontWeight:800, color:'var(--text-100)', lineHeight:1 }}>{money(tfe)}</div>
          <div style={{ fontSize:12.5, color:'var(--text-300)', marginTop:8, lineHeight:1.6 }}>
            {domains.map(d => (
              <div key={d.key} title={`Sunk: ${d.sunkNote} · Opportunity: ${d.oppNote}`}>
                <b style={{ color:d.color }}>{d.label}</b> {money(d.sunk + d.opp)} — Sunk {money(d.sunk)} + Opportunity {money(d.opp)}
              </div>
            ))}
          </div>
          <div style={{ fontSize:11, color:'var(--text-300)', marginTop:6 }}>
            <PiggyBank size={11} style={{ verticalAlign:-1 }}/> {t('Saving: belum ada aksi terverifikasi', 'Saving: no verified action yet')}<QBadge q={QUALITY.NONE} en={en}/>
          </div>
        </div>
        <div style={{ display:'flex', gap:28 }}>
          <div style={{ textAlign:'center' }}>
            <div style={lbl}>Sunk Cost</div>
            <div style={{ fontFamily:'var(--font-display)', fontSize:22, fontWeight:700, color:'var(--down)' }}>{money(sunk)}</div>
            <div style={{ fontSize:10, color:'var(--text-300)', marginTop:2 }}>{t('beban idle + dampak downtime', 'idle burden + downtime impact')}</div>
          </div>
          <div style={{ width:1, background:'var(--border-dim)' }}/>
          <div style={{ textAlign:'center' }}>
            <div style={lbl}>Opportunity Cost</div>
            <div style={{ fontFamily:'var(--font-display)', fontSize:22, fontWeight:700, color:'var(--warn)' }}>{money(opp)}</div>
            <div style={{ fontSize:10, color:'var(--text-300)', marginTop:2 }}>{t('nilai buku idle × WACC ÷ 12', 'idle book value × WACC ÷ 12')}</div>
          </div>
        </div>
      </div>

      {/* Kartu Layer 3–5 */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4, minmax(0,1fr))', gap:12, marginBottom:16 }}>
        <div className="kpi">
          <div className="kpi-label">{t('Total TCO (bulan ini)', 'Total TCO (this month)')}<QBadge q={q} why={qWhy} en={en}/></div>
          <div className="kpi-value" style={{ fontSize:20 }}>{money(tco)}</div>
          <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4 }}>{domains.map(d => `${d.short} ${jt(d.tco)}`).join(' · ')}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Hidden Cost<QBadge q={q} why={qWhy} en={en}/></div>
          <div className="kpi-value" style={{ fontSize:20 }}>{money(hidden)}</div>
          <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4 }} title={domains.map(d => `${d.short}: ${d.hiddenNote}`).join(' · ') + t(' · Hidden Cost IT memuat beban aset idle yang sudah ada di Sunk Cost', ' · IT Hidden Cost includes the idle asset burden already counted in Sunk Cost')}>
            {domains.map(d => `${d.short} ${jt(d.hidden)}`).join(' · ')} · <i>{t('tidak dijumlahkan ke headline', 'not added to headline')}</i></div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Saving (Layer 4)<QBadge q={QUALITY.NONE} en={en}/></div>
          <div style={{ fontSize:13, color:'var(--text-300)', marginTop:6 }}>{t('Belum ada aksi terverifikasi', 'No verified action yet')}</div>
          <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4 }}>{t('termasuk Predictive Maintenance Saving saat tersedia', 'includes Predictive Maintenance Saving once available')}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">{t('ROI / Payback portofolio', 'Portfolio ROI / Payback')}<QBadge q={QUALITY.NONE} en={en}/></div>
          <div style={{ fontSize:13, color:'var(--text-300)', marginTop:6 }}>{t('Belum ada aksi dengan investasi', 'No action with investment yet')}</div>
          <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4 }}>{t('dari Action tracking (FIN-L5-GEN-01/02)', 'from Action tracking (FIN-L5-GEN-01/02)')}</div>
        </div>
      </div>

      {/* Grafik */}
      <div className="g2 mb-4">
        <div className="card p-[15px] gap-0">
          <div className="sect-hdr"><span className="sect-lbl">{t('Komposisi Exposure per Domain (Rp jt)', 'Exposure Composition by Domain (Rp million)')}</span></div>
          <div className="chart-wrap" style={{ height:200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comp} layout="vertical" margin={{ top:0, right:12, bottom:0, left:8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-dim)" horizontal={false}/>
                <XAxis type="number" tick={{ fill:'var(--text-300)', fontSize:9.5 }} tickLine={false} axisLine={false}/>
                <YAxis type="category" dataKey="name" tick={{ fill:'var(--text-200)', fontSize:10 }} tickLine={false} axisLine={false} width={40}/>
                <Tooltip formatter={(v) => money(v * 1e6)}/>
                <Legend wrapperStyle={{ fontSize:10 }}/>
                <Bar dataKey="Sunk" stackId="a" fill="#DC2626" isAnimationActive={false} maxBarSize={22}/>
                <Bar dataKey="Opportunity" stackId="a" fill="#F59E0B" isAnimationActive={false} maxBarSize={22}/>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card p-[15px] gap-0">
          <div className="sect-hdr">
            <span className="sect-lbl">{t('Tren Total Financial Exposure — 6 bulan (Rp jt)', 'Total Financial Exposure Trend — 6 months (Rp million)')}</span>
            <span style={{ fontSize:10, color:'var(--text-300)' }}>{t('batang pudar = belum ditutup', 'faded bar = not closed yet')}</span>
          </div>
          <div className="chart-wrap" style={{ height:200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend} margin={{ top:4, right:8, bottom:0, left:-12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-dim)" vertical={false}/>
                <XAxis dataKey="m" tick={{ fill:'var(--text-300)', fontSize:9.5 }} tickLine={false} axisLine={false}/>
                <YAxis tick={{ fill:'var(--text-300)', fontSize:9.5 }} tickLine={false} axisLine={false}/>
                <Tooltip content={<TrendTip en={en}/>}/>
                <Legend wrapperStyle={{ fontSize:10 }}/>
                {domains.map(d => (
                  <Bar key={d.key} dataKey={d.short} stackId="t" fill={d.fill} isAnimationActive={false}>
                    {trend.map((r, i) => <Cell key={i} fillOpacity={r.locked ? 1 : 0.45}/>)}
                  </Bar>
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Ringkasan per domain */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}>
          <span className="sect-lbl">{t('Ringkasan Finansial per Domain', 'Financial Summary by Domain')} — {perLabel(periode)}</span>
        </div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Domain</th><th>Exposure (Sunk + Opp.)</th><th>TCO</th><th>Hidden Cost</th>
              <th>{t('Risiko lain (di luar headline)', 'Other risks (outside headline)')}</th><th>{t('Kualitas', 'Data quality')}</th><th></th>
            </tr></thead>
            <tbody>
              {domains.map(d => (
                <tr key={d.key}>
                  <td style={{ color:'var(--text-100)', fontWeight:500 }}>
                    <span style={{ display:'inline-flex', alignItems:'center', gap:8 }}><d.icon size={13} style={{ color:d.color }}/> {d.label}</span>
                  </td>
                  <td className="mono" style={{ fontSize:12 }} title={`Sunk: ${d.sunkNote} · Opportunity: ${d.oppNote}`}>
                    {money(d.sunk + d.opp)}
                    <div style={{ fontSize:10, color:'var(--text-300)' }}>Sunk {jt(d.sunk)} · Opp. {jt(d.opp)}</div>
                  </td>
                  <td className="mono" style={{ fontSize:12 }}>{money(d.tco)}</td>
                  <td className="mono" style={{ fontSize:12 }} title={d.hiddenNote}>{money(d.hidden)}</td>
                  <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{d.risk}</td>
                  <td><QBadge q={d.q} why={d.why} en={en}/></td>
                  <td><button className="btn btn-sm-ghost" style={{ fontSize:11 }} onClick={() => buka(d.key)}
                    title={`${t('Buka Dashboard Finansial', 'Open Financial Dashboard')} ${d.label} · ${perLabel(periode)}`}>
                    {t('Buka', 'Open')} <ExternalLink size={11}/></button></td>
                </tr>
              ))}
              {pending.map(p => (
                <tr key={p.label} style={{ color:'var(--text-300)' }}>
                  <td><span style={{ display:'inline-flex', alignItems:'center', gap:8 }}><p.icon size={13}/> {p.label}</span></td>
                  <td colSpan={6} style={{ fontSize:11.5 }}>
                    <Info size={11} style={{ verticalAlign:-1 }}/> {t('Belum masuk konsolidasi — Financial Engine domain ini belum tersedia di rilis ini', 'Not consolidated yet — the Financial Engine for this domain is not available in this release')}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ background:'var(--bg-overlay)' }}>
                <td style={{ fontWeight:700, color:'var(--text-100)', padding:'10px 16px' }}>TOTAL</td>
                <td className="mono" style={{ fontSize:12.5, fontWeight:700, padding:'10px 16px' }}>{money(tfe)}</td>
                <td className="mono" style={{ fontSize:12.5, fontWeight:700, padding:'10px 16px' }}>{money(tco)}</td>
                <td className="mono" style={{ fontSize:12.5, fontWeight:700, padding:'10px 16px' }}>{money(hidden)}</td>
                <td colSpan={3} style={{ padding:'10px 16px', fontSize:11, color:'var(--text-300)' }}>{t('Risiko lain tidak dijumlahkan', 'Other risks are not summed')}</td>
              </tr>
            </tfoot>
          </table></div>
        </div>
      </div>

      {/* Sumber exposure terbesar (sementara, sebelum Priority Score Layer 6) */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <span className="sect-lbl">{t('5 Sumber Exposure Terbesar', 'Top 5 Exposure Sources')}</span>
          <span style={{ fontSize:10.5, color:'var(--text-300)' }}>{t('urut rupiah · Priority Score (Layer 6) menyusul bersama Recommendation Engine', 'sorted by amount · Priority Score (Layer 6) will follow with the Recommendation Engine')}</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>#</th><th>{t('Aset / Kendaraan', 'Asset / Vehicle')}</th><th>Domain</th><th>{t('Penyebab', 'Cause')}</th><th>Exposure</th><th>{t('Rincian', 'Breakdown')}</th><th></th></tr></thead>
          <tbody>
            {!top.length && (
              <tr><td colSpan={7} style={{ textAlign:'center', padding:20, fontSize:12, color:'var(--text-300)' }}>
                {t('Tidak ada aset atau kendaraan dengan exposure pada periode ini.', 'No asset or vehicle has exposure in this period.')}</td></tr>
            )}
            {top.map((t, i) => (
              <tr key={`${t.domain}-${t.code}-${t.name}`}>
                <td className="mono" style={{ fontSize:11, color:'var(--text-300)' }}>{i + 1}</td>
                <td style={{ color:'var(--text-100)', fontWeight:500 }}>{t.name}<div style={{ fontSize:10, color:'var(--text-300)' }}>{t.code}</div></td>
                <td style={{ fontSize:11.5 }}>{t.domain}</td>
                <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{t.kind}</td>
                <td className="mono" style={{ fontSize:12, color:'var(--down)' }}>{money(t.amt)}</td>
                <td style={{ fontSize:11, color:'var(--text-300)' }}>{t.rinci}</td>
                <td><button className="btn btn-sm-ghost" style={{ fontSize:11 }} onClick={() => buka(t.domain === 'IT' ? 'it' : 'fleet')}>{en ? 'Open' : 'Buka'} <ExternalLink size={11}/></button></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background:'var(--bg-overlay)' }}>
              <td colSpan={4} style={{ padding:'10px 16px', fontSize:11.5, color:'var(--text-300)' }}>{t(`Jumlah ${top.length} sumber`, `Total of ${top.length} source(s)`)}</td>
              <td className="mono" style={{ fontSize:12.5, fontWeight:700, padding:'10px 16px' }}>{money(topSum)}</td>
              <td colSpan={2}/>
            </tr>
            {rest.length > 0 && (
              <tr><td colSpan={4} style={{ padding:'6px 16px', fontSize:11.5, color:'var(--text-300)' }}>{t(`${rest.length} sumber lain`, `${rest.length} other source(s)`)}</td>
                <td className="mono" style={{ fontSize:12, padding:'6px 16px' }}>{money(restSum)}</td><td colSpan={2}/></tr>
            )}
            {Math.abs(tanpaAset) >= 1 && (
              <tr><td colSpan={4} style={{ padding:'6px 16px', fontSize:11.5, color:'var(--text-300)' }}
                title={t('Komponen headline yang tidak menempel ke satu aset, mis. biaya pemulihan insiden atau downtime tanpa kode aset', 'Headline components not tied to a single asset, e.g. incident recovery cost or downtime without an asset code')}>{t('Tidak terikat ke aset', 'Not tied to an asset')}</td>
                <td className="mono" style={{ fontSize:12, padding:'6px 16px' }}>{money(tanpaAset)}</td><td colSpan={2}/></tr>
            )}
            <tr>
              <td colSpan={4} style={{ padding:'6px 16px 10px', fontSize:11.5, color:'var(--text-300)' }}>{t('Rekonsiliasi = Total Financial Exposure', 'Reconciliation = Total Financial Exposure')}</td>
              <td className="mono" style={{ fontSize:12, fontWeight:700, padding:'6px 16px 10px' }}>{money(tfe)}</td><td colSpan={2}/>
            </tr>
          </tfoot>
        </table></div>
      </div>
    </div>
  )
}
