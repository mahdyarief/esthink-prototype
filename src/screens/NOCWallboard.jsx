import { useState, useEffect } from 'react'
import { X, AlertTriangle, CheckCircle, Clock } from 'lucide-react'
import { Assets, Vehicles, DeviceAlerts } from '../lib/api'
import { loadAgents } from '../lib/telegraf'
import { loadCompartments, loadExcursions, statusOf, sensorIssue, STALE_MIN } from '../lib/coldchain'
import { loadMachines, machineStateBucket } from '../lib/machines'
import { readinessBucket } from '../lib/hcAssets'
import { loadReadiness } from '../lib/hcOps'
import { loadBldSystems } from '../lib/bldSystems'
import { wallboardStats } from '../lib/bldMonitor'
import { loadDomainNodes } from '../lib/locationHierarchy'
import { plantOee } from '../lib/mfgOee'
import OpsWallboard from './OpsWallboard'

// Light-theme status palette (teal / amber / red) — matches :root tokens.
const statusColor = { ok:'#14B8A6', warn:'#F59E0B', down:'#DC2626' }

const assetBucket = s => s === 'down' ? 'down' : (s === 'saturated' || s === 'underutil') ? 'warn' : 'up'
const fleetBucket = s => s === 'moving' ? 'up' : s === 'idle' ? 'warn' : 'down'

// ── Modul Industri — entitas wallboard dibaca dari registry masing-masing ──
// Sebelumnya daftar ini tetapan sendiri (8 mesin, padahal registry 6), sehingga
// Wallboard, Registry, dan Overview memberi jumlah & status berbeda untuk aset
// yang sama. Sekarang satu sumber: Machine Registry, HC Asset Registry, BLD
// System Registry.
const bldBucket = s => s === 'ok' ? 'up' : s === 'crit' ? 'down' : 'warn'

function industryEntities(module, tenantId) {
  if (module === 'mfg')        return loadMachines(tenantId).map(m => ({ code:m.code, site:m.site || m.name, st:machineStateBucket(m.state) }))
  if (module === 'healthcare') return loadReadiness(tenantId).map(a => ({ code:a.code, site:a.ward || '—', st:readinessBucket(a.calc.state) }))
  if (module === 'building')   return loadBldSystems(tenantId).map(s => ({ code:s.code, site:s.loc || '—', st:bldBucket(s.st) }))
  return []
}
const DRAFT_CFG = {
  mfg:        { labels:['RUNNING','MINOR','BREAKDOWN'], downL:'BREAKDOWN',    warnL:'MINOR STOP',     gaugeL:'OEE' },
  healthcare: { labels:['READY','PERHATIAN','NOT READY'], downL:'NOT READY', warnL:'PERLU PERHATIAN', gaugeL:'READINESS' },
  // HEALTH = rata-rata Health Score yang sama dengan Building Overview (dihitung).
  building:   { labels:['NORMAL','DEVIASI','FAULT'], downL:'FAULT',           warnL:'DEVIASI',        gaugeL:'HEALTH' },
}

/**
 * '43m' · '2j 14m' · '90s' -> menit. Dipakai mencari alert TERTUA yang belum
 * ditangani: jumlah alert tidak memberi tahu urgensi — satu alert berumur tiga
 * jam jauh lebih berbahaya daripada lima alert yang baru muncul.
 */
function durationToMinutes(txt) {
  const t = String(txt || '')
  const j = t.match(/(\d+)\s*j/)      // jam
  const m = t.match(/(\d+)\s*m(?!s)/) // menit
  const d = t.match(/(\d+)\s*h(?:ari)?\b/)
  const sec = t.match(/(\d+)\s*s\b/)
  if (!j && !m && !d && !sec) return null
  return (d ? Number(d[1]) * 1440 : 0) + (j ? Number(j[1]) * 60 : 0)
       + (m ? Number(m[1]) : 0) + (sec ? Number(sec[1]) / 60 : 0)
}
const humanAge = (min) => {
  if (min == null) return '—'
  if (min < 60) return `${Math.round(min)}m`
  const h = Math.floor(min / 60), r = Math.round(min % 60)
  return h >= 24 ? `${Math.floor(h / 24)}h ${h % 24}j` : `${h}j ${String(r).padStart(2, '0')}m`
}
/** '8 mnt lalu' · '15s lalu' -> menit. */
function lastSeenToMinutes(txt) {
  const t = String(txt || '')
  const mn = t.match(/(\d+)\s*mnt/)
  const jm = t.match(/(\d+)\s*j(?:am)?\b/)
  const sc = t.match(/(\d+)\s*s\b/)
  if (jm) return Number(jm[1]) * 60 + (mn ? Number(mn[1]) : 0)
  if (mn) return Number(mn[1])
  if (sc) return Number(sc[1]) / 60
  return null
}

// Bangun grid per-site {name, up, warn, down, status} dari daftar item.
function buildSiteGrid(items, bucketFn) {
  const bySite = new Map()
  for (const it of items) {
    const site = it.site || 'Tanpa Site'
    if (!bySite.has(site)) bySite.set(site, { name: site, up:0, warn:0, down:0 })
    bySite.get(site)[bucketFn(it)]++
  }
  return [...bySite.values()]
    .map(s => ({ ...s, status: s.down > 0 ? 'down' : s.warn > 0 ? 'warn' : 'ok' }))
    .sort((a,b) => (b.up + b.warn + b.down) - (a.up + a.warn + a.down))
}

// NOC (lintas domain), IT Infrastructure, dan Fleet & Vehicle memakai
// OpsWallboard (PRD Wallboard v1.0). Modul industri tetap di sini. Wallboard ESTHINK dihapus 1 Des 2026.
export default function NOCWallboard(props) {
  const m = props.module || 'all'
  if (m === 'all' || m === 'it' || m === 'fleet') return <OpsWallboard key="ops" {...props} module={m} />
  return <LegacyWallboard key={m} {...props} />
}

// module: 'mfg' | 'healthcare' | 'building'
function LegacyWallboard({ tenantId, onExit, module = 'all', moduleName = '' }) {
  const [ts, setTs] = useState(new Date())
  useEffect(() => { const t = setInterval(()=>setTs(new Date()),1000); return ()=>clearInterval(t) }, [])

  const [assets, setAssets] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [deviceAlerts, setDeviceAlerts] = useState([])
  // Kesehatan sumber data & rantai dingin dibaca dari lapisan lokal.
  const [agents, setAgents] = useState([])
  const [compartments, setCompartments] = useState([])
  const [excursions, setExcursions] = useState([])
  useEffect(() => {
    if (!tenantId) return
    setAgents(loadAgents(tenantId))
    setCompartments(loadCompartments(tenantId))
    setExcursions(loadExcursions(tenantId))
  }, [tenantId])

  useEffect(() => {
    if (!tenantId) return
    let live = true
    Assets.list(tenantId).then(d => { if (live) setAssets(d || []) }).catch(()=>{})
    Vehicles.list(tenantId).then(d => { if (live) setVehicles(d || []) }).catch(()=>{})
    DeviceAlerts.list(tenantId).then(d => { if (live) setDeviceAlerts(d || []) }).catch(()=>{})
    return () => { live = false }
  }, [tenantId])

  const isIT = module === 'it', isFleet = module === 'fleet'
  const isAll = module === 'all'
  const draftCfg = DRAFT_CFG[module] || null
  const bldStats = module === 'building' ? wallboardStats(tenantId) : null
  const isDraft = Boolean(draftCfg)
  const [draftItems, setDraftItems] = useState([])
  const [mfgOee, setMfgOee] = useState(null)
  useEffect(() => {
    if (!tenantId || !isDraft) return
    setDraftItems(industryEntities(module, tenantId))
    if (module === 'mfg') setMfgOee(plantOee(loadDomainNodes(tenantId, 'MFG')))
  }, [tenantId, module, isDraft])

  // ── IT (assets / device alerts) ────────────────────────────────────────────
  const itGrid   = buildSiteGrid(assets, a => assetBucket(a.status))
  const totalDown = assets.filter(a => a.status === 'down').length
  const totalUp   = assets.filter(a => assetBucket(a.status) === 'up').length
  const totalSites= new Set(assets.map(a => a.site || 'Tanpa Site')).size
  const downDevices = assets.filter(a => a.status === 'down').map(a => ({ name: a.code, site: a.site || '—' }))
  const sevRank = { critical:0, warning:1, info:2 }
  const firingAlerts = deviceAlerts.filter(a => a.status === 'firing').sort((a,b)=>(sevRank[a.severity]??9)-(sevRank[b.severity]??9))
  const criticalCount = firingAlerts.filter(a => a.severity === 'critical').length
  // ── TEMUAN 1 · Alert tertua yang belum ditangani ────────────────────────
  // Yang ditampilkan umur alert TERLAMA yang belum diakui siapa pun. Alert yang
  // sudah di-ack berarti ada yang memegang, jadi tidak lagi menganggur.
  const unacked = firingAlerts.filter(a => !a.acked_by)
  const agedAlerts = unacked
    .map(a => ({ ...a, ageMin: durationToMinutes(a.duration) }))
    .filter(a => a.ageMin != null)
    .sort((x, y) => y.ageMin - x.ageMin)
  const oldestAlert = agedAlerts[0] || null
  // Ambang warna: 60 menit menguning, 120 menit memerah.
  const oldestTone = !oldestAlert ? 'var(--up)'
    : oldestAlert.ageMin >= 120 ? 'var(--down)'
    : oldestAlert.ageMin >= 60 ? 'var(--warn)' : 'var(--up)'

  // ── TEMUAN 2 · Kesehatan sumber data ────────────────────────────────────
  // Wallboard yang hijau karena tidak ada data masuk adalah kegagalan paling
  // berbahaya — ruangan merasa aman padahal buta. Ubin ini mengukur wallboard
  // itu sendiri, bukan objek yang dipantaunya.
  const agentsDown = agents.filter(a => a.status !== 'online')
  const agentsStale = agents.filter(a => {
    const m = lastSeenToMinutes(a.last_seen)
    return a.status === 'online' && m != null && m > 5
  })
  const sensorsStale = compartments.filter(c => c.active && (c.last_seen ?? 0) > STALE_MIN)
  const sourceIssues = agentsDown.length + agentsStale.length + sensorsStale.length
  const sourceTotal = agents.length + compartments.filter(c => c.active).length
  const sourceTone = sourceIssues === 0 ? 'var(--up)'
    : agentsDown.length > 0 ? 'var(--down)' : 'var(--warn)'

  // ── TEMUAN 3 · Rantai dingin (Fleet) ────────────────────────────────────
  const ccActive = compartments.filter(c => c.active)
  const ccExcursion = ccActive.filter(c => statusOf(c) === 'excursion')
  const ccDoorOpen = ccActive.filter(c => c.door === 'open')
  const ccSensorBad = ccActive.filter(c => sensorIssue(c))
  const ccOpenExc = excursions.filter(e => e.status === 'open')

  const overallSLA = '99.3' // ilustratif

  // ── Fleet (vehicles) ───────────────────────────────────────────────────────
  const fleetGrid   = buildSiteGrid(vehicles, v => fleetBucket(v.status))
  const fleetMoving = vehicles.filter(v => v.status === 'moving').length
  const fleetIdle   = vehicles.filter(v => v.status === 'idle').length
  const fleetOffline= vehicles.filter(v => v.status === 'offline').length
  const offlineVehicles = vehicles.filter(v => v.status === 'offline' || v.engine_status && v.engine_status !== 'OK')
    .map(v => ({ name: v.plate || v.code, site: v.site || '—' }))

  // ── Draft modules (mfg / healthcare / building) — simulated ────────────────
  const draftGrid  = draftCfg ? buildSiteGrid(draftItems, e => e.st) : []
  const draftDown  = draftItems.filter(e => e.st === 'down')
  const draftWarn  = draftItems.filter(e => e.st === 'warn')
  const draftUp    = draftItems.filter(e => e.st === 'up')
  const draftGauge = draftCfg ? (module === 'mfg' && mfgOee != null ? mfgOee : bldStats?.health != null ? bldStats.health : draftCfg.gauge != null ? draftCfg.gauge : (draftItems.length ? Math.round(draftUp.length / draftItems.length * 100) : 100)) : 100

  // ── Per-module derived: incident, metrics, ticker, grid config ─────────────
  const incident =
    isFleet   ? fleetOffline > 0 :
    isDraft   ? draftDown.length > 0 :
                totalDown > 0

  const incidentText =
    isFleet   ? `${fleetOffline} KENDARAAN OFFLINE` :
    isDraft   ? `${draftDown.length} ${draftCfg.downL}` :
                `${totalDown} PERANGKAT DOWN`

  const metrics =
    isDraft ? [
      { label:draftCfg.labels[0], val:`${draftUp.length}`,   color:'var(--up)' },
      { label:draftCfg.labels[1], val:`${draftWarn.length}`, color:'var(--warn)' },
      { label:draftCfg.labels[2], val:`${draftDown.length}`, color: draftDown.length>0?'var(--down)':'var(--up)' },
    ] :
    isFleet ? [
      { label:'Bergerak', val:`${fleetMoving}`, color:'var(--up)' },
      { label:'Idle',     val:`${fleetIdle}`,   color:'var(--warn)' },
      { label:'Offline',  val:`${fleetOffline}`,color: fleetOffline>0?'var(--down)':'var(--up)' },
    ] :
    [
      { label:'Alert Kritis',   val:`${criticalCount}`, color:'var(--down)' },
      { label:'Perangkat Down', val:`${totalDown}`, color: totalDown>0?'var(--down)':'var(--up)' },
      { label:'SLA Avg',        val:`${overallSLA}%`, color: parseFloat(overallSLA)>=99.5?'var(--up)':'var(--warn)' },
    ]

  const tickerItems = (
    isDraft ? [
      ...draftDown.map(e => ({ sev:'down', msg:[e.code, draftCfg.downL, e.site].join(' — ') })),
      ...draftWarn.map(e => ({ sev:'warn', msg:[e.code, draftCfg.warnL, e.site].join(' — ') })),
    ] :
    isFleet ? (vehicles.filter(v=>v.status==='offline' || (v.engine_status&&v.engine_status!=='OK')).map(v => ({
        sev: v.status==='offline' ? 'down' : 'warn',
        msg: [v.plate||v.code, v.status==='offline'?'OFFLINE':'CEK MESIN', v.site].filter(Boolean).join(' — '),
      }))) :
    firingAlerts.map(a => ({
        sev: a.severity==='critical' ? 'down' : a.severity==='warning' ? 'warn' : 'ok',
        msg: [a.device, a.metric, a.site].filter(Boolean).join(' — '),
      }))
  )
  const TICKER = tickerItems.length ? tickerItems : [{ sev:'ok', msg:'Tidak ada alert aktif' }]

  // Site grid + label config per module (Fleet dan IT punya makna berbeda).
  const showFleetGrid = isFleet
  const grid = showFleetGrid ? fleetGrid : isDraft ? draftGrid : itGrid
  const gridLabels = showFleetGrid ? ['GERAK','IDLE','OFF'] : isDraft ? draftCfg.labels : ['UP','WARN','DOWN']

  const title = `NOC Wallboard${moduleName ? ` — ${moduleName}` : ''}`

  // ── NMS-style: severity/availability strip + top utilization/fuel ───────────
  const firingWarn = firingAlerts.filter(a => a.severity === 'warning').length
  const firingInfo = firingAlerts.filter(a => a.severity === 'info').length
  const itAvail    = (totalUp + totalDown) > 0 ? Math.round(totalUp / (totalUp + totalDown) * 100) : 100
  const fleetTotal = vehicles.length
  const fleetAvail = fleetTotal > 0 ? Math.round((fleetMoving + fleetIdle) / fleetTotal * 100) : 100
  const topUtil = [...assets].filter(a => a.util != null).sort((a, b) => Number(b.util) - Number(a.util)).slice(0, 5)
  const lowFuel = [...vehicles].filter(v => v.fuel != null).sort((a, b) => Number(a.fuel) - Number(b.fuel)).slice(0, 5)
  const severityTiles = isDraft ? [
    { label:draftCfg.labels[2], val:draftDown.length, color:'var(--down)' },
    { label:draftCfg.labels[1], val:draftWarn.length, color:'var(--warn)' },
    { label:draftCfg.labels[0], val:draftUp.length,   color:'var(--up)' },
    // Building: okupansi, alert life-safety, dan status sertifikasi ikut tampil.
    ...(bldStats ? [
      { label:'RUANG TERPAKAI', val: bldStats.occPct == null ? 'N/A' : `${bldStats.occPct}%`, color:'var(--text-100)' },
      { label:'ALERT LIFE-SAFETY', val:bldStats.lifeSafety, color: bldStats.lifeSafety ? 'var(--down)' : 'var(--up)' },
      { label:'SERTIFIKAT EXPIRED', val:bldStats.certBad, color: bldStats.certBad ? 'var(--down)' : 'var(--up)' },
      { label:'EXPIRING SOON', val:bldStats.certSoon, color: bldStats.certSoon ? 'var(--warn)' : 'var(--up)' },
    ] : []),
    { label:draftCfg.gaugeL,    val: bldStats ? `${draftGauge}` : `${draftGauge}%`, color:'var(--up)', gauge:draftGauge },
  ] :
  isFleet ? [
    { label:'OFFLINE',    val:fleetOffline, color:'var(--down)' },
    { label:'IDLE',       val:fleetIdle,    color:'var(--warn)' },
    { label:'BERGERAK',   val:fleetMoving,  color:'var(--up)' },
    // Rantai dingin diangkat ke wallboard: excursion adalah kejadian termahal
    // di Fleet — kargo bisa gagal total — tetapi sebelumnya tidak muncul sama
    // sekali di layar NOC.
    { label:'EXCURSION',  val:ccExcursion.length,
      color: ccExcursion.length>0?'var(--down)':'var(--up)' },
    { label:'PINTU TERBUKA', val:ccDoorOpen.length,
      color: ccDoorOpen.length>0?'var(--warn)':'var(--up)' },
    { label:'FLEET AVAILABILITY', val:`${fleetAvail}%`, color:'var(--up)', gauge:fleetAvail },
  ] : [
    { label:'CRITICAL',     val:criticalCount, color:'var(--down)' },
    { label:'WARNING',      val:firingWarn,    color:'var(--warn)' },
    { label:'INFO',         val:firingInfo,    color:'var(--cyan)' },
    { label:'AVAILABILITY', val:`${itAvail}%`, color:'var(--up)', gauge:itAvail },
  ]

  // Dua ubin di bawah berlaku untuk SEMUA varian, ditambahkan di belakang.
  // Keduanya menjawab pertanyaan yang tidak terjawab oleh cacahan status:
  // berapa lama sesuatu dibiarkan, dan apakah datanya sendiri masih masuk.
  const commonTiles = [
    { label:'ALERT TERTUA',
      val: oldestAlert ? humanAge(oldestAlert.ageMin) : '—',
      color: oldestTone,
      note: oldestAlert ? `${oldestAlert.device || oldestAlert.code} belum ditangani` : 'semua sudah ditangani' },
    { label:'SUMBER DATA',
      val: sourceTotal ? `${sourceTotal - sourceIssues}/${sourceTotal}` : '—',
      color: sourceTone,
      note: sourceIssues === 0 ? 'semua mengirim'
        : [agentsDown.length && `${agentsDown.length} agen mati`,
           agentsStale.length && `${agentsStale.length} agen telat`,
           sensorsStale.length && `${sensorsStale.length} sensor diam`].filter(Boolean).join(' · ') },
  ]

  const allTiles = [...severityTiles, ...commonTiles]

  return (
    <div className="noc-layout">
      {/* Top bar */}
      <div style={{display:'flex', alignItems:'center', padding:'0 28px', height:60, borderBottom:'1px solid var(--border-base)', background:'var(--bg-surface)', flexShrink:0, gap:24}}>
        <div style={{display:'flex', alignItems:'center', gap:10}}>
          <div style={{width:26,height:26,background:'var(--cyan)',borderRadius:5,display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-mono)',fontSize:11,fontWeight:700,color:'#fff'}}>E</div>
          <h1 style={{fontFamily:'var(--font-display)',fontSize:14,fontWeight:700,color:'var(--text-100)'}}>{title}</h1>
        </div>

        <div style={{display:'flex', alignItems:'center', gap:10, padding:'5px 14px', borderRadius:20,
          background: incident ? 'var(--down-dim)' : 'var(--up-dim)',
          border:`1px solid ${incident?'rgba(220,38,38,.3)':'rgba(20,184,166,.3)'}`,
          animation: incident?'blink 2s infinite':undefined}}>
          {incident ? <AlertTriangle size={13} style={{color:'var(--down)'}}/> : <CheckCircle size={13} style={{color:'var(--up)'}}/>}
          <span style={{fontFamily:'var(--font-mono)', fontSize:11, fontWeight:600, color: incident ? 'var(--down)' : 'var(--up)', letterSpacing:'.08em'}}>
            {incident ? `INSIDEN AKTIF · ${incidentText}` : 'NORMAL'}
          </span>
        </div>

        <div style={{display:'flex', gap:24, marginLeft:'auto'}}>
          {metrics.map(m=>(
            <div key={m.label} style={{textAlign:'center'}}>
              <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.1em', marginBottom:2}}>{m.label}</div>
              <div style={{fontFamily:'var(--font-display)', fontSize:17, fontWeight:700, color:m.color}}>{m.val}</div>
            </div>
          ))}
        </div>

        <div style={{textAlign:'right', minWidth:90}}>
          <div style={{fontFamily:'var(--font-mono)', fontSize:20, fontWeight:600, color:'var(--text-100)', lineHeight:1}}>{ts.toLocaleTimeString('id-ID')}</div>
          <div style={{fontFamily:'var(--font-mono)', fontSize:9, color:'var(--text-300)', marginTop:2}}>WIB · {ts.toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'})}</div>
        </div>

        <button onClick={onExit} style={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:5,padding:'5px 10px',color:'var(--text-300)',cursor:'pointer',fontSize:12,display:'flex',alignItems:'center',gap:5,transition:'all var(--t-fast)'}}
          onMouseEnter={e=>e.currentTarget.style.background='var(--bg-hover)'}
          onMouseLeave={e=>e.currentTarget.style.background='var(--bg-overlay)'}>
          <X size={12}/> Exit
        </button>
      </div>

      {/* Alert ticker */}
      <div style={{height:32, background:'var(--down-dim)', borderBottom:'1px solid rgba(220,38,38,0.18)', display:'flex', alignItems:'center', overflow:'hidden', flexShrink:0}}>
        <div style={{padding:'0 16px', fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--down)', textTransform:'uppercase', letterSpacing:'.1em', display:'flex', alignItems:'center', gap:6, whiteSpace:'nowrap', borderRight:'1px solid rgba(220,38,38,0.2)', height:'100%', animation:'blink 1.5s infinite'}}>
          <span className="dot down" style={{width:6,height:6}}/>LIVE ALERTS
        </div>
        <div style={{overflow:'hidden', flex:1}}>
          <div style={{display:'flex', gap:48, animation:'ticker 22s linear infinite', whiteSpace:'nowrap'}}>
            {[...TICKER,...TICKER].map((t,i)=>(
              <span key={i} style={{display:'inline-flex', alignItems:'center', gap:7, fontFamily:'var(--font-mono)', fontSize:11, color: t.sev==='ok'?'var(--text-300)':'var(--text-200)'}}>
                <span className={`dot ${t.sev}`} style={{width:5,height:5,flexShrink:0}}/>
                {t.msg}
                <span style={{color:'var(--border-bright)'}}>·</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* NMS-style severity / availability strip */}
      <div style={{display:'grid', gridTemplateColumns:`repeat(${allTiles.length},1fr)`, gap:12, padding:'12px 20px', background:'var(--bg-surface)', borderBottom:'1px solid var(--border-base)', flexShrink:0}}>
        {allTiles.map(t=>(
          <div key={t.label} style={{background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderLeft:`3px solid ${t.color}`, borderRadius:8, padding:'10px 16px', display:'flex', flexDirection:'column', gap:4, minWidth:0}}>
            <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', letterSpacing:'.1em', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis'}}>{t.label}</div>
            <div style={{fontFamily:'var(--font-display)', fontSize:28, fontWeight:800, color:t.color, lineHeight:1}}>{t.val}</div>
            {t.note && (
              <div style={{fontSize:9.5, color:'var(--text-300)', lineHeight:1.35, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}} title={t.note}>{t.note}</div>
            )}
            {t.gauge != null && (
              <div style={{height:4, background:'var(--bg-elevated)', borderRadius:2, overflow:'hidden', marginTop:2}}>
                <div style={{width:`${t.gauge}%`, height:'100%', background:t.color, borderRadius:2}}/>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Main content */}
      <div style={{flex:1, display:'grid', gridTemplateColumns:'1fr 320px', gap:0, overflow:'hidden', minHeight:0}}>
        {/* Left: site grid + map */}
        <div style={{padding:20, display:'flex', flexDirection:'column', gap:16, overflow:'hidden'}}>
          {(
            <div style={{display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12}}>
              {grid.map(s=>(
                <div key={s.name} style={{background:'var(--bg-surface)', border:`1px solid ${statusColor[s.status]}55`, borderRadius:8, padding:'14px 16px', position:'relative', overflow:'hidden', boxShadow:'var(--shadow-md)'}}>
                  <div style={{position:'absolute', top:0, left:0, right:0, height:2, background:statusColor[s.status]}}/>
                  <div style={{fontFamily:'var(--font-display)', fontSize:14, fontWeight:700, marginBottom:10, color:'var(--text-100)'}}>{s.name}</div>
                  <div style={{display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:8}}>
                    {[{v:s.up,c:'var(--up)',l:gridLabels[0]},{v:s.warn,c:'var(--warn)',l:gridLabels[1]},{v:s.down,c:'var(--down)',l:gridLabels[2]}].map(m=>(
                      <div key={m.l} style={{textAlign:'center', padding:'6px 4px', background:'var(--bg-overlay)', borderRadius:5}}>
                        <div style={{fontFamily:'var(--font-display)', fontSize:20, fontWeight:800, color:m.c}}>{m.v}</div>
                        <div style={{fontFamily:'var(--font-mono)', fontSize:8.5, color:'var(--text-300)', letterSpacing:'.08em'}}>{m.l}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Map — same generic Indonesia map for all modules */}
          <div style={{flex:1, background:'#EAF1F8', borderRadius:8, border:'1px solid var(--border-base)', position:'relative', overflow:'hidden', minHeight:200}}>
            <svg style={{position:'absolute', inset:0, width:'100%', height:'100%'}} viewBox="0 0 800 340" preserveAspectRatio="xMidYMid meet">
              <rect width="800" height="340" fill="#EAF1F8"/>
              {Array.from({length:9},(_,i)=><line key={`h${i}`} x1={0} y1={i*40} x2={800} y2={i*40} stroke="rgba(100,116,139,0.08)"/>)}
              {Array.from({length:21},(_,i)=><line key={`v${i}`} x1={i*40} y1={0} x2={i*40} y2={340} stroke="rgba(100,116,139,0.08)"/>)}
              <path d="M 75,65 L 190,55 L 225,90 L 250,130 L 230,162 L 190,175 L 150,165 L 115,138 L 82,108 Z" fill="#D2DCEA" stroke="rgba(100,116,139,0.30)" strokeWidth={1}/>
              <path d="M 290,215 L 400,210 L 500,220 L 545,235 L 550,255 L 530,268 L 450,272 L 360,262 L 288,248 Z" fill="#D2DCEA" stroke="rgba(100,116,139,0.30)" strokeWidth={1}/>
              <path d="M 365,100 L 510,90 L 548,112 L 565,148 L 556,198 L 515,215 L 448,220 L 390,206 L 362,166 Z" fill="#D2DCEA" stroke="rgba(100,116,139,0.30)" strokeWidth={1}/>
              <path d="M 598,138 L 640,128 L 672,142 L 688,168 L 678,198 L 658,218 L 642,208 L 618,182 L 600,158 Z" fill="#D2DCEA" stroke="rgba(100,116,139,0.30)" strokeWidth={1}/>
              <path d="M 700,148 L 800,140 L 800,215 L 790,235 L 750,228 L 724,198 L 716,170 Z" fill="#D2DCEA" stroke="rgba(100,116,139,0.30)" strokeWidth={1}/>
              {[
                {name:'Jakarta',  x:342,y:235, status:'warn'},
                {name:'Surabaya', x:490,y:230, status:'warn'},
                {name:'Bandung',  x:378,y:255, status:'ok'},
                {name:'Makassar', x:636,y:245, status:'warn'},
                {name:'Medan',    x:132,y:88,  status:'warn'},
                {name:'Pontianak',x:428,y:160, status:'ok'},
              ].map(c=>(
                <g key={c.name}>
                  <circle cx={c.x} cy={c.y} r={12} fill={`${statusColor[c.status]}22`} stroke={statusColor[c.status]} strokeWidth={1.5}/>
                  <circle cx={c.x} cy={c.y} r={4.5} fill={statusColor[c.status]} style={c.status!=='ok'?{filter:'drop-shadow(0 0 6px '+statusColor[c.status]+')'}:{}}/>
                  <text x={c.x} y={c.y+22} textAnchor="middle" style={{fontSize:9, fill:'#475569', fontFamily:'IBM Plex Mono'}}>{c.name}</text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Right panel */}
        <div style={{borderLeft:'1px solid var(--border-base)', padding:20, display:'flex', flexDirection:'column', gap:16, overflow:'auto'}}>
          {/* IT: Down devices */}
          {(isAll || isIT) && (
            <div>
              <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.12em', marginBottom:12}}>Perangkat Down</div>
              {downDevices.length === 0 && <div style={{fontSize:11, color:'var(--text-300)', padding:'10px 0'}}>Tidak ada perangkat down</div>}
              {downDevices.map((d,i)=>(
                <div key={i} style={{padding:'10px 12px', marginBottom:8, background:'var(--down-dim)', border:'1px solid rgba(220,38,38,0.2)', borderRadius:6}}>
                  <div style={{fontFamily:'var(--font-mono)', fontSize:12, fontWeight:700, color:'var(--down)', marginBottom:4}}>{d.name}</div>
                  <div style={{fontSize:11, color:'var(--text-300)'}}>{d.site}</div>
                </div>
              ))}
            </div>
          )}

          {/* IT: Global metrics */}
          {(isAll || isIT) && (
            <>
              <div style={{height:'1px', background:'var(--border-dim)'}}/>
              <div>
                <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.12em', marginBottom:12}}>Metrik Global</div>
                {[
                  { label:'Total Perangkat UP',   val:`${totalUp}`, color:'var(--up)' },
                  { label:'Total Perangkat DOWN', val:`${totalDown}`, color:'var(--down)' },
                  { label:'Total Site',            val:`${totalSites}`, color:'var(--text-100)' },
                  { label:'Antrian Alert',         val:`${firingAlerts.length}`, color:'var(--warn)' },
                ].map(m=>(
                  <div key={m.label} style={{display:'flex', justifyContent:'space-between', padding:'8px 0', borderBottom:'1px solid var(--border-dim)'}}>
                    <span style={{fontSize:12, color:'var(--text-300)'}}>{m.label}</span>
                    <span style={{fontFamily:'var(--font-mono)', fontSize:13, fontWeight:700, color:m.color}}>{m.val}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* IT: Top utilization (NMS "top talkers") */}
          {(isAll || isIT) && topUtil.length > 0 && (
            <>
              <div style={{height:'1px', background:'var(--border-dim)'}}/>
              <div>
                <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.12em', marginBottom:12}}>Top Utilisasi (Load)</div>
                {topUtil.map(a=>(
                  <div key={a.code} style={{marginBottom:9}}>
                    <div style={{display:'flex', justifyContent:'space-between', fontSize:11, marginBottom:3}}>
                      <span style={{color:'var(--text-200)', fontFamily:'var(--font-mono)'}}>{a.code}</span>
                      <span style={{fontFamily:'var(--font-mono)', color: a.util>90?'var(--down)':a.util>75?'var(--warn)':'var(--text-200)'}}>{a.util}%</span>
                    </div>
                    <div style={{height:5, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden'}}>
                      <div style={{width:`${Math.min(100,a.util)}%`, height:'100%', background:a.util>90?'var(--down)':a.util>75?'var(--warn)':'var(--cyan)', borderRadius:3}}/>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Fleet: summary + offline list */}
          {(isAll || isFleet) && (
            <>
              {(isAll || isIT) && <div style={{height:'1px', background:'var(--border-dim)'}}/>}
              <div>
                <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.12em', marginBottom:12}}>Armada</div>
                {[
                  { label:'Bergerak', val:`${fleetMoving}`,  color:'var(--up)'   },
                  { label:'Idle',     val:`${fleetIdle}`,    color:'var(--warn)' },
                  { label:'Offline',  val:`${fleetOffline}`, color:'var(--down)' },
                ].map(m=>(
                  <div key={m.label} style={{display:'flex', justifyContent:'space-between', padding:'7px 0', borderBottom:'1px solid var(--border-dim)'}}>
                    <span style={{fontSize:12, color:'var(--text-300)'}}>{m.label}</span>
                    <span style={{fontFamily:'var(--font-mono)', fontSize:14, fontWeight:700, color:m.color}}>{m.val}</span>
                  </div>
                ))}
              </div>
              {isFleet && offlineVehicles.length > 0 && (
                <div>
                  <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.12em', margin:'12px 0'}}>Perlu Perhatian</div>
                  {offlineVehicles.map((v,i)=>(
                    <div key={i} style={{padding:'8px 12px', marginBottom:8, background:'var(--warn-dim)', border:'1px solid rgba(245,158,11,0.25)', borderRadius:6}}>
                      <div style={{fontFamily:'var(--font-mono)', fontSize:12, fontWeight:700, color:'var(--warn)'}}>{v.name}</div>
                      <div style={{fontSize:11, color:'var(--text-300)'}}>{v.site}</div>
                    </div>
                  ))}
                </div>
              )}
              {(isAll || isFleet) && lowFuel.length > 0 && (
                <div>
                  <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.12em', margin:'12px 0'}}>BBM Terendah</div>
                  {lowFuel.map(v=>(
                    <div key={v.code} style={{marginBottom:9}}>
                      <div style={{display:'flex', justifyContent:'space-between', fontSize:11, marginBottom:3}}>
                        <span style={{color:'var(--text-200)', fontFamily:'var(--font-mono)'}}>{v.plate||v.code}</span>
                        <span style={{fontFamily:'var(--font-mono)', color: v.fuel<20?'var(--down)':v.fuel<40?'var(--warn)':'var(--text-200)'}}>{v.fuel}%</span>
                      </div>
                      <div style={{height:5, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden'}}>
                        <div style={{width:`${Math.min(100,v.fuel)}%`, height:'100%', background:v.fuel<20?'var(--down)':v.fuel<40?'var(--warn)':'var(--up)', borderRadius:3}}/>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Draft modules: attention list + ringkasan */}
          {isDraft && (
            <>
              <div>
                <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.12em', marginBottom:12}}>Perlu Perhatian</div>
                {draftDown.length + draftWarn.length === 0 && <div style={{fontSize:11, color:'var(--text-300)', padding:'10px 0'}}>Semua sistem normal</div>}
                {[...draftDown.map(e=>({...e,sev:'down',L:draftCfg.downL})), ...draftWarn.map(e=>({...e,sev:'warn',L:draftCfg.warnL}))].map((e,i)=>(
                  <div key={i} style={{padding:'9px 12px', marginBottom:8, background: e.sev==='down'?'var(--down-dim)':'var(--warn-dim)', border:`1px solid ${e.sev==='down'?'rgba(220,38,38,0.2)':'rgba(245,158,11,0.25)'}`, borderRadius:6}}>
                    <div style={{fontFamily:'var(--font-mono)', fontSize:12, fontWeight:700, color: e.sev==='down'?'var(--down)':'var(--warn)', marginBottom:3}}>{e.code} · {e.L}</div>
                    <div style={{fontSize:11, color:'var(--text-300)'}}>{e.site}</div>
                  </div>
                ))}
              </div>
              <div style={{height:'1px', background:'var(--border-dim)'}}/>
              <div>
                <div style={{fontFamily:'var(--font-mono)', fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.12em', marginBottom:12}}>Ringkasan</div>
                {[
                  { label:draftCfg.labels[0], val:`${draftUp.length}`,   color:'var(--up)' },
                  { label:draftCfg.labels[1], val:`${draftWarn.length}`, color:'var(--warn)' },
                  { label:draftCfg.labels[2], val:`${draftDown.length}`, color:'var(--down)' },
                  { label:draftCfg.gaugeL,    val:`${draftGauge}%`,      color:'var(--cyan)' },
                ].map(m=>(
                  <div key={m.label} style={{display:'flex', justifyContent:'space-between', padding:'8px 0', borderBottom:'1px solid var(--border-dim)'}}>
                    <span style={{fontSize:12, color:'var(--text-300)'}}>{m.label}</span>
                    <span style={{fontFamily:'var(--font-mono)', fontSize:13, fontWeight:700, color:m.color}}>{m.val}</span>
                  </div>
                ))}
                <div style={{fontSize:10, color:'var(--text-300)', fontStyle:'italic', marginTop:10, lineHeight:1.4}}>Wallboard mengecualikan data financial.</div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
