import { useState, useEffect, useMemo } from 'react'
import { TrendingUp, AlertTriangle } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, CartesianGrid, Legend } from 'recharts'
import { getSeries, CapacityRes, Assets, Sites } from '../lib/api'
import { onActivateKey } from '../lib/a11y'
import { loadNodes, levelLabel } from '../lib/locationHierarchy'
import {
  resourceNodeIds, subtreeIds, inScope, scopeOptions, scopePath, scopeLabel, resourceSiteNames,
} from '../lib/capacityScope'

const RISK_UI = { ok:'low', warn:'medium', crit:'high' }
const capFromDB = r => ({
  resource:r.resource, asset_code:r.asset_code ?? null, sites:r.sites ?? null,
  used:Number(r.used), total:Number(r.total),
  unit:r.unit, trend:r.trend, fill:r.time_to_fill, risk: RISK_UI[r.risk] || 'low',
})

// Kategorikan resource berdasarkan nama untuk KPI scaling.
const resType = (name) => {
  const n = String(name).toLowerCase()
  if (n.includes('cpu')) return 'CPU'
  if (n.includes('ram') || n.includes('mem')) return 'RAM'
  if (n.includes('disk') || n.includes('storage')) return 'Disk'
  if (n.includes('wan') || n.includes('bandwidth') || n.includes('link') || n.includes('uplink')) return 'WAN'
  return null
}
const utilPct = (r) => r.total ? Math.round(r.used / r.total * 100) : 0
const wanUtil = (w) => w.capacity ? Math.round(Math.max(w.in_mbps, w.out_mbps) / w.capacity * 100) : 0
const mbps = (n) => n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',')} Gbps` : `${n} Mbps`
// Parse "45 hari" / "2 bulan" → jumlah hari (atau null).
const parseDays = (fill) => {
  const s = String(fill).toLowerCase()
  const m = /(\d+)/.exec(s)
  if (!m) return null
  let d = parseInt(m[1], 10)
  if (s.includes('bulan') || s.includes('bln')) d *= 30
  if (s.includes('tahun') || s.includes('thn')) d *= 365
  return d
}

function CapBar({ val, warn=75, crit=90 }) {
  // Skema seragam: < 75 hijau · 75–90 kuning · > 90 merah
  const color = val>crit?'var(--down)':val>=warn?'var(--warn)':'var(--up)'
  const pct = Math.min(val,100)
  return (
    <div style={{display:'flex',alignItems:'center',gap:8}}>
      <div style={{flex:1,height:8,background:'var(--bg-overlay)',borderRadius:4,overflow:'hidden'}}>
        <div style={{width:`${pct}%`,height:'100%',background:color,borderRadius:4,transition:'width .4s ease'}}/>
      </div>
      <span style={{fontFamily:'var(--font-mono)',fontSize:11,color,minWidth:36,textAlign:'right'}}>{val}%</span>
    </div>
  )
}

// Penanda untuk panel yang datanya masih seluruh tenant saat filter lokasi aktif.
const TenantWideTag = () => (
  <span title="Sumber datanya belum punya dimensi lokasi"
    style={{marginLeft:8,padding:'1px 6px',borderRadius:4,fontSize:9.5,fontWeight:600,
      letterSpacing:'.04em',color:'var(--warn)',background:'var(--bg-overlay)',
      border:'1px solid var(--border-dim)'}}>
    SELURUH TENANT
  </span>
)

// Sel lokasi — resource tanpa lokasi ditandai eksplisit, bukan dibiarkan kosong,
// supaya tidak terbaca sebagai data yang lupa diisi.
const LocCell = ({ v }) => v
  ? <span style={{fontSize:12,color:'var(--text-300)'}}>{v}</span>
  : <span style={{fontSize:11.5,color:'var(--text-300)',fontStyle:'italic'}}>Lintas lokasi</span>

const riskBadge = {
  low:    <span className="badge badge-up">Low</span>,
  medium: <span className="badge badge-warn">Medium</span>,
  high:   <span className="badge badge-critical">High</span>,
}

// Pemilih jenis chart (segmented control kecil) untuk tiap section.
function ChartTypeToggle({ value, onChange, options }) {
  return (
    <div style={{display:'inline-flex', gap:2, background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:6, padding:2}}>
      {options.map(o => {
        const active = value === o.key
        return (
          <button key={o.key} onClick={()=>onChange(o.key)} aria-pressed={active} title={o.label}
            style={{
              display:'flex', alignItems:'center', gap:4, padding:'3px 8px', fontSize:11, cursor:'pointer',
              border:'none', borderRadius:4, fontFamily:'var(--font-mono)',
              background: active ? 'var(--cyan-dim)' : 'transparent',
              color: active ? 'var(--cyan)' : 'var(--text-300)',
            }}>
            {o.icon}{o.label}
          </button>
        )
      })}
    </div>
  )
}
const SERIES_KEYS = [['cpu','CPU','var(--warn)'],['mem','RAM','var(--cyan)'],['disk','Disk','var(--down)']]
// Palet warna per-consumer untuk donut Top Consumer.
const PIE_COLORS = ['#1E3ABA','#0DCC85','#F59E0B','#DC2626','#7C3AED','#0EA5E9','#14B8A6','#EC4899']
const METRIC_LABEL = { cpu:'CPU', mem:'RAM', disk:'Disk' }

export default function Capacity({ tenantId }) {
  const [RESOURCES, setRESOURCES] = useState([])
  const [topConsumers, setTopConsumers] = useState([])
  const [trendData, setTrendData] = useState([])
  const [cardFilter, setCardFilter] = useState(null)
  const [locF, setLocF] = useState('all')             // lokasi aktif — 'all' = semua
  const [projType, setProjType] = useState('line')   // line | area | bar
  const [topType, setTopType]   = useState('bar')     // bar | line | pie
  const [pieMetric, setPieMetric] = useState('cpu')   // metrik untuk donut Top Consumer
  const [wanRows, setWanRows] = useState([])            // bandwidth WAN per aset (per interface)
  const [assets, setAssets] = useState([])              // untuk menurunkan lokasi dari aset
  const [sites, setSites]   = useState([])              // Site Master — jembatan ke hierarki
  const [nodes, setNodes]   = useState([])              // Hierarki Lokasi

  useEffect(() => {
    let alive = true
    Promise.all([
      CapacityRes.list(tenantId),
      getSeries(tenantId, 'cap.consumers'),
      getSeries(tenantId, 'cap.series'),
      getSeries(tenantId, 'cap.wan'),
      Assets.list(tenantId),
      Sites.list(tenantId),
    ]).then(([resources, consumers, series, wan, assetRows, siteRows]) => {
      if (!alive) return
      setWanRows(wan ?? [])
      setAssets(assetRows ?? [])
      setSites(siteRows ?? [])
      setNodes(loadNodes(tenantId))
      setRESOURCES((resources ?? []).map(capFromDB))
      setTopConsumers(consumers)
      setTrendData(series)
    }).catch(()=>{})
    return () => { alive = false }
  }, [tenantId])

  // Lokasi resource diturunkan: aset → site → node Hierarki Lokasi. Lihat
  // lib/capacityScope.js untuk aturan per jenis resource.
  const assetByCode = useMemo(
    () => Object.fromEntries(assets.map(a => [a.code, a])), [assets])

  // Satu daftar id node per resource, dipakai filter maupun penyusun pilihan.
  const resNodeIds = useMemo(
    () => RESOURCES.map(r => resourceNodeIds(r, assetByCode, nodes, sites)),
    [RESOURCES, assetByCode, nodes, sites])

  // Pilihan filter = node yang SUBTREE-nya punya resource. Memilih Kota Jakarta
  // mengumpulkan seluruh site di bawahnya — yang tidak mungkin dilakukan waktu
  // lokasinya masih teks bebas.
  const scopeOpts = useMemo(() => scopeOptions(nodes, resNodeIds), [nodes, resNodeIds])

  // Subtree node terpilih. null = semua lokasi.
  const scopeSet = useMemo(
    () => (locF === 'all' ? null : subtreeIds(nodes, locF)), [locF, nodes])
  const scopeTrail = useMemo(() => scopePath(nodes, locF), [nodes, locF])

  // Resource TANPA lokasi tetap ikut tampil pada pilihan mana pun — lihat
  // inScope(). WAN link menghubungkan dua site, IP pool bisa melintasi beberapa
  // lokasi, dan lisensi milik perusahaan.
  const scoped = RESOURCES.filter((r, i) => inScope(resNodeIds[i], scopeSet))

  // Top Consumer kini bisa ikut filter: perangkat → aset → site → node.
  const assetByName = useMemo(
    () => Object.fromEntries(assets.map(a => [a.name, a])), [assets])
  const consumers = useMemo(() => {
    if (!scopeSet) return topConsumers
    return topConsumers.filter(c => {
      const ids = resourceNodeIds({ asset_code: assetByName[c.name]?.code }, assetByCode, nodes, sites)
      return inScope(ids, scopeSet)
    })
  }, [topConsumers, assetByName, assetByCode, nodes, sites, scopeSet])

  const highRisk = scoped.filter(r=>r.risk==='high').length

  // Jumlah resource per kategori yang perlu di-scale (utilisasi > 80%).
  const needScale = (key) => scoped.filter(r => resType(r.resource) === key && utilPct(r) > 80).length
  // Card → filter: tampilkan hanya resource kategori terpilih yang > 80%.
  const shownResources = cardFilter
    ? scoped.filter(r => resType(r.resource) === cardFilter && utilPct(r) > 80)
    : scoped
  // Resource yang akan penuh dalam ≤ 60 hari.
  const fillSoon = scoped
    .map(r => ({ ...r, days: parseDays(r.fill) }))
    .filter(r => r.days != null && r.days <= 60)
    .sort((a,b) => a.days - b.days)

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Capacity Planning</h1>
          <div className="page-sub">Pantau sisa kapasitas jaringan, IP, & lisensi · {highRisk} sumber daya hampir penuh</div>
        </div>
        {highRisk > 0 && (
          <div style={{display:'flex',alignItems:'center',gap:8,background:'var(--down-dim)',border:'1px solid rgba(255,45,85,.2)',borderRadius:'var(--radius)',padding:'8px 14px'}}>
            <AlertTriangle size={14} style={{color:'var(--down)'}}/>
            <span style={{fontSize:12.5,color:'var(--down)',fontWeight:500}}>{highRisk} kapasitas kritis</span>
          </div>
        )}
      </div>

      {/* Filter lokasi — sengaja di ATAS kartu KPI supaya angka "perlu scale"
          ikut menyempit. Kalau filter ditaruh di bawahnya, KPI akan menghitung
          seluruh tenant sementara tabelnya hanya satu lokasi, dan selisih itu
          tidak terlihat oleh siapa pun.

          Pilihannya node Hierarki Lokasi, bukan teks: memilih node induk ikut
          membawa seluruh turunannya. Node yang subtree-nya tidak punya resource
          tidak ditampilkan. */}
      <div style={{display:'flex',gap:10,marginBottom:14,alignItems:'center',flexWrap:'wrap'}}>
        <span style={{fontSize:11.5,color:'var(--text-300)'}}>Lokasi</span>
        <select className="select w-full" aria-label="Filter lokasi" style={{width:'auto',minWidth:240}}
          value={locF} onChange={e=>setLocF(e.target.value)}>
          <option value="all">Semua lokasi ({RESOURCES.length})</option>
          {scopeOpts.map(o => (
            <option key={o.id} value={o.id}>
              {'  '.repeat(o.depth)}{o.depth ? '└ ' : ''}{o.name} · {levelLabel(o.levelCode)} ({o.count})
            </option>
          ))}
        </select>
        {locF !== 'all' && (
          <>
            <button className="btn btn-sm-ghost" style={{fontSize:11}} onClick={()=>setLocF('all')}>
              Reset ✕
            </button>
            <span style={{fontSize:10.5,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>
              {scopeTrail}
            </span>
          </>
        )}
        {locF !== 'all' && (
          <span style={{fontSize:10.5,color:'var(--text-300)'}}>
            Termasuk sub-lokasi · resource lintas lokasi tetap ditampilkan
          </span>
        )}
        {!scopeOpts.length && RESOURCES.length > 0 && (
          <span style={{fontSize:10.5,color:'var(--warn)'}}>
            Belum ada resource yang terpetakan ke Hierarki Lokasi.
          </span>
        )}
      </div>

      {/* KPI — jumlah resource yang perlu di-scale (utilisasi > 80%) */}
      <div className="g4 mb-4">
        {[
          { key:'CPU',  label:'CPU Perlu Scale',  c:'c-warn', color:'var(--warn)' },
          { key:'RAM',  label:'RAM Perlu Scale',  c:'c-warn', color:'var(--warn)' },
          { key:'Disk', label:'Disk Perlu Scale', c:'c-down', color:'var(--down)' },
          { key:'WAN',  label:'WAN Perlu Scale',  c:'c-down', color:'var(--down)' },
        ].map(k=>{
          const n = needScale(k.key)
          const active = cardFilter === k.key
          const onPick = () => setCardFilter(active ? null : k.key)
          return (
          <div key={k.label} className={`kpi ${k.c}`} onClick={onPick} role="button" tabIndex={0}
            onKeyDown={onActivateKey(onPick)} aria-label={`Filter resource: ${k.label}`}
            style={{cursor:'pointer', boxShadow: active ? `inset 0 0 0 2px ${k.color}` : 'none'}}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color: n>0 ? k.color : 'var(--up)'}}>{n}</div>
            <div className="kpi-sub">resource &gt; 80% utilisasi</div>
            <TrendingUp size={40} className="kpi-icon"/>
          </div>
        )})}
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
        {/* Trend projection */}
        <div className="card p-[15px] gap-0">
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10,gap:8}}>
            {/* Dua grafik di baris ini dibaca dari analytics_series, yang belum
                punya dimensi lokasi. Selama itu belum ada, filter lokasi TIDAK
                menyentuh keduanya — dan itu harus dikatakan, bukan didiamkan:
                grafik Top Consumer yang tetap menampilkan host Jakarta saat
                filter Surabaya aktif akan dibaca sebagai data Surabaya. */}
            <div className="sect-lbl">
              Proyeksi 60 Hari — CPU / RAM / Disk
              {locF !== 'all' && <TenantWideTag/>}
            </div>
            <ChartTypeToggle value={projType} onChange={setProjType} options={[
              { key:'line', label:'Garis' }, { key:'area', label:'Area' }, { key:'bar', label:'Batang' }, { key:'stacked', label:'Area Tumpuk' },
            ]}/>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            {projType === 'stacked' ? (
              <AreaChart data={trendData}>
                <XAxis dataKey="m" tick={{fontSize:9,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false}/>
                <YAxis domain={[0,'auto']} tick={{fontSize:9,fill:'var(--text-300)'}} axisLine={false} tickLine={false} width={28}/>
                <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11,fontFamily:'var(--font-mono)'}} formatter={v=>[`${v}%`]}/>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                {SERIES_KEYS.map(([k,,c])=>(
                  <Area key={k} dataKey={k} stackId="1" stroke={c} strokeWidth={1} fill={c} fillOpacity={0.5} isAnimationActive={false}/>
                ))}
              </AreaChart>
            ) : projType === 'area' ? (
              <AreaChart data={trendData}>
                <defs>
                  {SERIES_KEYS.map(([k,,c])=>(
                    <linearGradient key={k} id={`cap-${k}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={c} stopOpacity={0.35}/><stop offset="100%" stopColor={c} stopOpacity={0}/>
                    </linearGradient>
                  ))}
                </defs>
                <XAxis dataKey="m" tick={{fontSize:9,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false}/>
                <YAxis domain={[0,110]} tick={{fontSize:9,fill:'var(--text-300)'}} axisLine={false} tickLine={false} width={24}/>
                <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11,fontFamily:'var(--font-mono)'}} formatter={v=>[`${v}%`]}/>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                {SERIES_KEYS.map(([k,,c])=>(
                  <Area key={k} dataKey={k} stroke={c} strokeWidth={2} fill={`url(#cap-${k})`} isAnimationActive={false}/>
                ))}
              </AreaChart>
            ) : projType === 'bar' ? (
              <BarChart data={trendData}>
                <XAxis dataKey="m" tick={{fontSize:9,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false}/>
                <YAxis domain={[0,110]} tick={{fontSize:9,fill:'var(--text-300)'}} axisLine={false} tickLine={false} width={24}/>
                <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11,fontFamily:'var(--font-mono)'}} formatter={v=>[`${v}%`]}/>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                {SERIES_KEYS.map(([k,,c])=>(<Bar key={k} dataKey={k} fill={c} radius={2} isAnimationActive={false}/>))}
              </BarChart>
            ) : (
              <LineChart data={trendData}>
                <XAxis dataKey="m" tick={{fontSize:9,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false}/>
                <YAxis domain={[0,110]} tick={{fontSize:9,fill:'var(--text-300)'}} axisLine={false} tickLine={false} width={24}/>
                <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11,fontFamily:'var(--font-mono)'}} formatter={v=>[`${v}%`]}/>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                {SERIES_KEYS.map(([k,,c])=>(<Line key={k} dataKey={k} stroke={c} dot={false} strokeWidth={2} isAnimationActive={false}/>))}
              </LineChart>
            )}
          </ResponsiveContainer>
          <div style={{display:'flex',gap:16,marginTop:8,justifyContent:'center'}}>
            {SERIES_KEYS.map(([,l,c])=>(
              <div key={l} style={{display:'flex',alignItems:'center',gap:5,fontSize:11}}>
                <div style={{width:16,height:2,background:c,borderRadius:1}}/>
                <span style={{color:'var(--text-300)'}}>{l}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Top consumers */}
        <div className="card p-[15px] gap-0">
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10,gap:8,flexWrap:'wrap'}}>
            <div className="sect-lbl">
              Top Consumer — CPU/RAM/Disk
              {locF !== 'all' && consumers.length < topConsumers.length && (
                <span title="Perangkat di luar lingkup disembunyikan"
                  style={{marginLeft:8,fontSize:9.5,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>
                  {consumers.length} dari {topConsumers.length} perangkat
                </span>
              )}
            </div>
            <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
              {/* Donut menampilkan share 1 metrik antar consumer → pemilih metrik */}
              {topType === 'pie' && (
                <ChartTypeToggle value={pieMetric} onChange={setPieMetric} options={[
                  { key:'cpu', label:'CPU' }, { key:'mem', label:'RAM' }, { key:'disk', label:'Disk' },
                ]}/>
              )}
              <ChartTypeToggle value={topType} onChange={setTopType} options={[
                { key:'bar', label:'Batang' }, { key:'line', label:'Garis' }, { key:'pie', label:'Donut' }, { key:'radar', label:'Radar' },
              ]}/>
            </div>
          </div>
          {/* Lingkup yang tidak punya perangkat harus mengatakannya. Grafik
              kosong tanpa keterangan terbaca sebagai gagal memuat. */}
          {!consumers.length ? (
            <div style={{height:200,display:'flex',alignItems:'center',justifyContent:'center',
                         textAlign:'center',fontSize:11.5,color:'var(--text-300)',padding:'0 24px',lineHeight:1.6}}>
              Tidak ada perangkat ber-CPU/RAM/Disk di {scopeTrail || 'lingkup ini'}.
              Resource jaringan dan lisensi di lokasi ini tetap tampil di tabel bawah.
            </div>
          ) : (
          <ResponsiveContainer width="100%" height={200}>
            {topType === 'radar' ? (
              <RadarChart data={consumers} outerRadius={68}>
                <PolarGrid stroke="var(--border-dim)"/>
                <PolarAngleAxis dataKey="name" tick={{fontSize:8,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}}/>
                <PolarRadiusAxis domain={[0,100]} angle={90} tick={{fontSize:8,fill:'var(--text-300)'}}/>
                <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11}} formatter={v=>[`${v}%`]}/>
                {SERIES_KEYS.map(([k,l,c])=>(<Radar key={k} name={l} dataKey={k} stroke={c} fill={c} fillOpacity={0.14} isAnimationActive={false}/>))}
                <Legend wrapperStyle={{fontSize:10.5}}/>
              </RadarChart>
            ) : topType === 'pie' ? (
              <PieChart>
                <Pie data={consumers.map(c=>({ name:c.name, value:c[pieMetric] }))} dataKey="value" nameKey="name"
                  cx="42%" cy="50%" innerRadius={40} outerRadius={72} paddingAngle={2} strokeWidth={0} isAnimationActive={false}
                  label={({percent})=> percent > 0.06 ? `${Math.round(percent*100)}%` : ''} labelLine={false}
                  style={{fontSize:9, fontFamily:'var(--font-mono)'}}>
                  {consumers.map((c,i)=><Cell key={c.name} fill={PIE_COLORS[i % PIE_COLORS.length]}/>)}
                </Pie>
                <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11}} formatter={(v,n)=>[`${v}% ${METRIC_LABEL[pieMetric]}`, n]}/>
                <Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" wrapperStyle={{fontSize:10.5}}/>
              </PieChart>
            ) : topType === 'line' ? (
              <LineChart data={consumers}>
                <XAxis dataKey="name" tick={{fontSize:8,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false} interval={0} angle={-20} textAnchor="end" height={44}/>
                <YAxis domain={[0,100]} tick={{fontSize:9,fill:'var(--text-300)'}} axisLine={false} tickLine={false} width={24}/>
                <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11}} formatter={v=>[`${v}%`]}/>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                {SERIES_KEYS.map(([k,,c])=>(<Line key={k} dataKey={k} stroke={c} dot={{r:2}} strokeWidth={2} isAnimationActive={false}/>))}
              </LineChart>
            ) : (
              <BarChart data={consumers} layout="vertical">
                <XAxis type="number" domain={[0,100]} tick={{fontSize:9,fill:'var(--text-300)'}} axisLine={false} tickLine={false}/>
                <YAxis dataKey="name" type="category" tick={{fontSize:9,fill:'var(--text-300)',fontFamily:'var(--font-mono)'}} axisLine={false} tickLine={false} width={110}/>
                <Tooltip contentStyle={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',fontSize:11}} formatter={v=>[`${v}%`]}/>
                <Bar dataKey="cpu"  fill="var(--warn)"  barSize={4} radius={2} isAnimationActive={false}/>
                <Bar dataKey="mem"  fill="var(--cyan)"  barSize={4} radius={2} isAnimationActive={false}/>
                <Bar dataKey="disk" fill="var(--down)"  barSize={4} radius={2} isAnimationActive={false}/>
              </BarChart>
            )}
          </ResponsiveContainer>
          )}
          {topType === 'pie' ? (
            <div style={{textAlign:'center',marginTop:6,fontSize:11,color:'var(--text-300)'}}>
              Porsi <b style={{color:'var(--text-200)'}}>{METRIC_LABEL[pieMetric]}</b> antar consumer
            </div>
          ) : topType === 'radar' ? null : (
            <div style={{display:'flex',gap:16,marginTop:8,justifyContent:'center'}}>
              {SERIES_KEYS.map(([,l,c])=>(
                <div key={l} style={{display:'flex',alignItems:'center',gap:5,fontSize:11}}>
                  <div style={{width:16,height:2,background:c,borderRadius:1}}/>
                  <span style={{color:'var(--text-300)'}}>{l}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Aset penuh dalam 60 hari */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden',marginBottom:16}}>
        <div style={{padding:'12px 16px 10px',borderBottom:'1px solid var(--border-dim)',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
          <span className="sect-lbl">Aset Penuh dalam 60 Hari</span>
          <span style={{fontSize:11,color: fillSoon.length ? 'var(--down)' : 'var(--text-300)'}}>{fillSoon.length} resource</span>
        </div>
        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Resource</th><th>Lokasi</th><th>Utilisasi</th><th>Time-to-Fill</th><th>Risiko</th>
            </tr></thead>
            <tbody>
              {fillSoon.length === 0 ? (
                <tr><td colSpan={5} style={{textAlign:'center',padding:24,color:'var(--text-300)',fontSize:12}}>
                  {locF === 'all'
                    ? 'Tidak ada resource yang akan penuh dalam 60 hari.'
                    : `Tidak ada resource di ${scopeTrail} yang akan penuh dalam 60 hari.`}
                </td></tr>
              ) : fillSoon.map(r=>(
                <tr key={r.resource}>
                  <td><span style={{fontWeight:500,color:'var(--text-100)'}}>{r.resource}</span></td>
                  <td><LocCell v={scopeLabel(r, assetByCode)}/></td>
                  <td style={{minWidth:160}}><CapBar val={utilPct(r)}/></td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:11,color: r.days<=30 ? 'var(--down)' : 'var(--warn)'}}>{r.fill}</td>
                  <td>{riskBadge[r.risk]}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>

      {/* Resources table */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{padding:'12px 16px 10px',borderBottom:'1px solid var(--border-dim)',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
          <span className="sect-lbl">Kapasitas Semua Resource</span>
          {cardFilter && <button className="btn btn-sm-ghost" onClick={()=>setCardFilter(null)} style={{fontSize:11}}>Filter: {cardFilter} &gt; 80% · Reset ✕</button>}
        </div>
        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Resource</th><th>Lokasi</th><th>Penggunaan</th>
              <th style={{minWidth:180}}>Utilisasi</th><th>Tren</th><th>Time-to-Fill</th><th>Risiko</th>
            </tr></thead>
            <tbody>
              {shownResources.length===0 && (
                <tr><td colSpan={7} style={{textAlign:'center',padding:24,color:'var(--text-300)',fontSize:12}}>
                  {cardFilter
                    ? `Tidak ada resource ${cardFilter} di atas 80%${locF === 'all' ? '' : ` di ${scopeTrail}`}.`
                    : locF === 'all' ? 'Belum ada data resource.' : `Tidak ada resource di ${scopeTrail}.`}
                </td></tr>
              )}
              {shownResources.map(r=>(
                <tr key={r.resource}>
                  <td><span style={{fontWeight:500,color:'var(--text-100)'}}>{r.resource}</span></td>
                  <td><LocCell v={scopeLabel(r, assetByCode)}/></td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:12}}>{r.used}/{r.total} {r.unit}</td>
                  <td><CapBar val={Math.round(r.used/r.total*100)}/></td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:r.risk==='high'?'var(--down)':r.risk==='medium'?'var(--warn)':'var(--up)'}}>{r.trend}</td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:r.risk==='high'?'var(--down)':'var(--text-200)'}}>{r.fill}</td>
                  <td>{riskBadge[r.risk]}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>

      {/* WAN — bandwidth per aset. Satu baris per interface WAN di perangkat yang
          membawanya, supaya link yang jenuh langsung tertunjuk ke router-nya. */}
      {(() => {
        const rows = wanRows.filter(w => locF === 'all' || w.site === locF)
        const byAsset = [...new Set(rows.map(w => w.asset))].map(code => {
          const list = rows.filter(w => w.asset === code)
          return { code, device:list[0].device, site:list[0].site, list,
            cap: list.reduce((t, w) => t + w.capacity, 0),
            worst: Math.max(...list.map(wanUtil)) }
        }).sort((a, b) => b.worst - a.worst)
        return (
          <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden',marginTop:16}}>
            <div style={{padding:'12px 16px',borderBottom:'1px solid var(--border-dim)',display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}>
              <div>
                <div className="sect-lbl">WAN — Bandwidth per Aset</div>
                <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:2}}>
                  Utilisasi = arah tersibuk (in atau out) ÷ kapasitas link · rata-rata 5 menit · peak = tertinggi 7 hari
                </div>
              </div>
              <span style={{fontSize:11,color:'var(--text-300)'}}>{byAsset.length} aset · {rows.length} link</span>
            </div>
            <div style={{overflowX:'auto'}}>
              <div className="table-container"><table className="table dtable">
                <thead><tr>
                  <th>Aset</th><th>Interface · Link</th><th>Provider</th><th>Kapasitas</th>
                  <th>Inbound</th><th>Outbound</th><th>Peak 7 hari</th><th style={{minWidth:150}}>Utilisasi</th><th>Tren</th>
                </tr></thead>
                <tbody>
                  {byAsset.length === 0 && (
                    <tr><td colSpan={9} style={{textAlign:'center',padding:22,color:'var(--text-300)',fontSize:12}}>
                      {locF === 'all' ? 'Belum ada data WAN.' : `Tidak ada link WAN di ${locF}.`}
                    </td></tr>
                  )}
                  {byAsset.map(a => a.list.map((w, i) => (
                    <tr key={a.code + w.iface}>
                      {i === 0 && (
                        <td rowSpan={a.list.length} style={{verticalAlign:'top'}}>
                          <div style={{fontWeight:600,color:'var(--text-100)'}}>{a.device}</div>
                          <div className="mono" style={{fontSize:10.5,color:'var(--text-300)'}}>{a.code} · {a.site}</div>
                          <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:3}}>Total {mbps(a.cap)}</div>
                        </td>
                      )}
                      <td>
                        <span className="mono" style={{fontSize:11,color:'var(--cyan)'}}>{w.iface}</span>
                        <div style={{fontSize:11.5,color:'var(--text-200)'}}>{w.link}</div>
                      </td>
                      <td style={{fontSize:12,color:'var(--text-300)'}}>{w.provider}</td>
                      <td className="mono" style={{fontSize:12}}>{mbps(w.capacity)}</td>
                      <td className="mono" style={{fontSize:12}}>{mbps(w.in_mbps)}</td>
                      <td className="mono" style={{fontSize:12}}>{mbps(w.out_mbps)}</td>
                      <td className="mono" style={{fontSize:12,color: w.peak_mbps / w.capacity > .9 ? 'var(--down)' : 'var(--text-200)'}}>{mbps(w.peak_mbps)}</td>
                      <td><CapBar val={wanUtil(w)}/></td>
                      <td className="mono" style={{fontSize:11,color: String(w.trend).startsWith('+') ? 'var(--warn)' : 'var(--up)'}}>{w.trend}</td>
                    </tr>
                  )))}
                </tbody>
              </table></div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
