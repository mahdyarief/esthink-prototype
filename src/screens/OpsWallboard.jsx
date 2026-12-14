import { useState, useEffect, useCallback, useRef } from 'react'
import { X, AlertTriangle, CheckCircle, Monitor, Repeat, CloudOff } from 'lucide-react'
import { Assets, Vehicles, DeviceAlerts, Sites, SlaContracts, Maintenance, Integrations, Tickets, Drivers, DowntimeEvents } from '../lib/api'
import { withSlaFacts, slaProjected, slaRisk } from '../lib/finance'
import { downtimeFromAlerts, mergeDowntime } from '../lib/downtime'
import { getPeriode, asOfPeriod } from '../lib/periode'
import { loadAgents, agentForAsset } from '../lib/telegraf'
import { loadCompartments, loadExcursions, statusOf as cmpStatus } from '../lib/coldchain'
import { loadTrips } from '../lib/trips'
import { loadAll as loadDocs } from '../lib/documents'
import { statusOf as intStatus } from '../lib/integrationHealth'

// ============================================================================
// Wallboard NOC (lintas domain), IT Infrastructure, dan Fleet & Vehicle —
// PRD Wallboard v1.0. Tidak menampilkan data finansial apa pun (FR-SPF-034).
// Banner status dan ticker memakai daftar alert yang sama sehingga tidak
// pernah saling bertentangan.
// ============================================================================

const COL = { crit:'var(--down)', warn:'var(--warn)', ok:'var(--up)', maint:'#3B82F6', unk:'#94A3B8', purple:'#8B5CF6', neutral:'var(--text-100)' }
const REFRESH_MS = 30000
const NEW_MIN = 2, RESOLVED_SHOW_MIN = 5, UNRESPONDED_MIN = 15, LATE_RISK_MIN = 15, DOC_SOON_DAYS = 30

// ── util waktu ──────────────────────────────────────────────────────────────
const minsFrom = (iso) => (iso ? (Date.now() - new Date(String(iso).replace(' ', 'T')).getTime()) / 60000 : null)
function fmtDur(min) {
  if (min == null || isNaN(min)) return '—'
  if (min < 1) return '<1m'
  if (min < 60) return `${Math.round(min)}m`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h}j ${String(Math.round(min % 60)).padStart(2, '0')}m`
  return `${Math.floor(h / 24)} hari ${h % 24}j`
}
function fmtClock(iso) {
  if (!iso) return '—'
  const d = new Date(String(iso).replace(' ', 'T'))
  const hm = d.toLocaleTimeString('id-ID', { hour:'2-digit', minute:'2-digit' })
  return d.toDateString() === new Date().toDateString() ? hm : `${d.toLocaleDateString('id-ID', { day:'2-digit', month:'short' })} ${hm}`
}
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const isGateway = (d) => /router|firewall/i.test(d.type || '') || /WAN|CORE|VSAT|RTR|FW-/i.test(d.name || '')

// ── Status kendaraan ──────────────────────────────────────────
// Persis tiga status yang dipunyai produk, sama dengan filter di Fleet
// Registry. Sebelumnya wallboard memakai lima kelompok operasional sendiri
// (Dalam perjalanan / Siap / Perawatan / Tidak beroperasi) yang tidak ada
// datanya, jadi nilainya ditebak — dan tebakan itu menempatkan kendaraan
// OFFLINE ke kelompok "Siap", yang bisa membuat dispatcher menugaskan trip ke
// kendaraan yang posisinya sudah tidak diketahui.
const FL_GROUPS = [
  { key:'moving',  label:'Bergerak', color:COL.ok,   statuses:['moving'] },
  { key:'idle',    label:'Idle',     color:COL.warn, statuses:['idle'] },
  { key:'offline', label:'Offline',  color:COL.crit, statuses:['offline'] },
]
const groupOf = (st) => FL_GROUPS.find(g => g.statuses.includes(st)) || null

// Posisi peta (ilustratif) untuk kota yang dipakai data contoh.
const CITY_XY = {
  'Medan':[120,90], 'Pontianak':[400,140], 'Jakarta Pusat':[328,232], 'Cikarang':[350,236], 'Bandung':[362,252],
  'Surabaya':[482,240], 'Balikpapan':[540,150], 'Makassar':[624,205], 'Ambon':[690,190], 'Jayapura':[786,168],
}
const xyOf = (name, i = 0) => {
  const p = CITY_XY[name]
  if (p) return p
  return [200 + ((i * 97) % 500), 120 + ((i * 53) % 160)]
}

// ============================================================================
export default function OpsWallboard({ tenantId, module = 'all', onExit, go }) {
  const [clock, setClock] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setClock(new Date()), 1000); return () => clearInterval(t) }, [])

  const [view, setView] = useState(module)
  useEffect(() => setView(module), [module])
  const [tv, setTv] = useState(false)
  const [rotate, setRotate] = useState(false)
  useEffect(() => {
    if (!tv || !rotate) return
    const order = ['all', 'it', 'fleet']
    const t = setInterval(() => setView(v => order[(order.indexOf(v) + 1) % order.length]), 30000)
    return () => clearInterval(t)
  }, [tv, rotate])
  const toggleTv = () => {
    const next = !tv
    setTv(next)
    try { next ? document.documentElement.requestFullscreen?.() : (document.fullscreenElement && document.exitFullscreen?.()) } catch {}
    if (!next) setRotate(false)
  }
  // Keluar dari layar penuh lewat Esc juga mematikan mode TV.
  useEffect(() => {
    const h = () => { if (!document.fullscreenElement) { setTv(false); setRotate(false) } }
    document.addEventListener('fullscreenchange', h)
    return () => document.removeEventListener('fullscreenchange', h)
  }, [])

  // ── Data ──────────────────────────────────────────────────────────────────
  const [d, setD] = useState({ assets:[], vehicles:[], alerts:[], sites:[], sla:[], mws:[], ints:[], tickets:[], drivers:[], downtime:[] })
  const [local, setLocal] = useState({ agents:[], cmps:[], excs:[], trips:[], vdocs:{} })
  const [loadedAt, setLoadedAt] = useState(null)
  const [online, setOnline] = useState(true)
  const load = useCallback(() => {
    if (!tenantId) return
    const safe = (p) => p.then(x => x || []).catch(() => null)
    Promise.all([Assets, Vehicles, DeviceAlerts, Sites, SlaContracts, Maintenance, Integrations, Tickets, Drivers, DowntimeEvents].map(api => safe(api.list(tenantId))))
      .then(([assets, vehicles, alerts, sites, sla, mws, ints, tickets, drivers, downtime]) => {
        const ok = assets !== null
        setOnline(ok)
        if (!ok) return
        setD({ assets, vehicles: vehicles || [], alerts: alerts || [], sites: sites || [], sla: sla || [], mws: mws || [], ints: ints || [], tickets: tickets || [], drivers: drivers || [], downtime: downtime || [] })
        setLocal({ agents: loadAgents(tenantId), cmps: loadCompartments(tenantId), excs: loadExcursions(tenantId), trips: loadTrips(tenantId), vdocs: loadDocs(tenantId, 'vehicle') })
        setLoadedAt(Date.now())
      })
  }, [tenantId])
  useEffect(() => { load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t) }, [load])

  const now = clock.getTime()
  const drill = (navId) => (!tv && go ? () => go(navId) : undefined)

  // ════════════════════════════ IT ════════════════════════════════════════
  const inWindow = (m) => new Date(m.from_ts).getTime() <= now && now <= new Date(m.to_ts).getTime()
  const itMW = d.mws.filter(m => String(m.module).toUpperCase() === 'IT' && inWindow(m))
  const fleetMW = d.mws.filter(m => String(m.module).toUpperCase() === 'FLEET' && inWindow(m))
  const inItMW = (code) => code && itMW.some(m => m.target_code === code)

  const liveAlerts = d.alerts.filter(a => a.status === 'firing' || a.status === 'ack')
  const suppressed = liveAlerts.filter(a => inItMW(a.asset_code))
  const itAlerts = liveAlerts.filter(a => !inItMW(a.asset_code))
  const recentResolved = d.alerts.filter(a => a.status === 'resolved' && !a.planned && minsFrom(a.resolved_at) != null && minsFrom(a.resolved_at) <= RESOLVED_SHOW_MIN)
  const ticketFor = (name) => name && d.tickets.find(t => t.status !== 'Closed' && t.status !== 'Resolved' && (t.asset === name || String(t.title || '').includes(name)))

  // Daftar perangkat dipantau: registry + perangkat yang muncul di alert.
  const devices = (() => {
    const map = new Map()
    d.assets.filter(a => a.status !== 'discovered').forEach(a => map.set(a.name || a.code, {
      name: a.name || a.code, code: a.code, type: a.type, site: a.site || 'Tanpa site', crit: a.criticality || (isGateway(a) ? 'Tinggi' : 'Normal'), raw: a.status }))
    liveAlerts.forEach(al => { if (al.device && !map.has(al.device)) map.set(al.device, {
      name: al.device, code: al.asset_code, type: /WAN|VSAT/.test(al.device) ? 'Router' : '—', site: al.site || 'Tanpa site', crit: '—', raw: null }) })
    return [...map.values()].map(dv => {
      const mine = liveAlerts.filter(a => a.device === dv.name)
      const unreachable = mine.find(a => a.metric === 'device_unreachable')
      const ag = agentForAsset({ code: dv.code, site: dv.site }, local.agents)
      let st = 'up', since = null, note = null
      if (inItMW(dv.code)) { st = 'maint'; note = 'Jendela maintenance' }
      else if (ag && ag.status !== 'online') { st = 'unknown'; note = `Kolektor ${ag.name} tidak mengirim data` }
      else if (unreachable || dv.raw === 'down') { st = 'down'; since = unreachable?.started_at || null }
      else if (mine.length) st = 'warn'
      return { ...dv, st, since, note, ticket: ticketFor(dv.name) }
    })
  })()
  const links = itAlerts.filter(a => a.metric === 'interface_status').map(a => ({
    name: `${a.device} · ${a.metric_row || 'link'}`, type: 'Link', site: a.site, crit: '—', st: 'down', since: a.started_at, ticket: ticketFor(a.device) }))
  const downDevices = devices.filter(x => x.st === 'down')
  const unknownDevices = devices.filter(x => x.st === 'unknown')
  const monitored = devices.filter(x => x.st !== 'maint')

  const siteNames = [...new Set([...d.sites.filter(s => s.active !== false).map(s => s.name), ...devices.map(x => x.site)])]
  const sites = siteNames.map(name => {
    const ds = devices.filter(x => x.site === name)
    const cnt = { up:0, warn:0, down:0, maint:0, unknown:0 }
    ds.forEach(x => { cnt[x.st]++ })
    const alertsHere = itAlerts.filter(a => a.site === name).length
    let st = 'ok'
    if (ds.length && cnt.unknown === ds.length) st = 'unknown'
    else if (ds.some(x => x.st === 'down' && isGateway(x))) st = 'down'
    else if (cnt.down || alertsHere) st = 'warn'
    const elapsed = Math.max(1, (now - new Date(new Date(now).setHours(0, 0, 0, 0)).getTime()) / 60000)
    const counted = ds.filter(x => x.st !== 'maint' && x.st !== 'unknown')
    const downMin = counted.filter(x => x.st === 'down').reduce((n, x) => n + Math.min(elapsed, x.since ? minsFrom(x.since) : elapsed), 0)
    const avail = counted.length ? (1 - downMin / (counted.length * elapsed)) * 100 : null
    return { name, st, cnt, total: ds.length, alerts: alertsHere, avail }
  // Terburuk lebih dulu: status, lalu jumlah perangkat down, jumlah alert, availability terendah.
  }).sort((a, b) => (['down','warn','unknown','ok'].indexOf(a.st) - ['down','warn','unknown','ok'].indexOf(b.st))
    || (b.cnt.down - a.cnt.down) || (b.alerts - a.alerts) || ((a.avail ?? 101) - (b.avail ?? 101)))
  const sitesHit = sites.filter(s => s.st === 'down' || s.st === 'warn')

  // Availability hari ini (FR-IT-004): downtime terencana dan perangkat Unknown tidak dihitung.
  const dayStart = new Date(new Date(now).setHours(0, 0, 0, 0)).getTime()
  const elapsedToday = Math.max(1, (now - dayStart) / 60000)
  const counted = devices.filter(x => x.st !== 'maint' && x.st !== 'unknown')
  const downToday = counted.filter(x => x.st === 'down').reduce((n, x) => n + Math.min(elapsedToday, x.since ? minsFrom(x.since) : elapsedToday), 0)
    + d.alerts.filter(a => a.status === 'resolved' && !a.planned && a.metric === 'device_unreachable' && new Date(a.resolved_at).getTime() > dayStart)
      .reduce((n, a) => n + (new Date(a.resolved_at).getTime() - Math.max(dayStart, new Date(a.started_at).getTime())) / 60000, 0)
  const availToday = counted.length ? (1 - downToday / (counted.length * elapsedToday)) * 100 : null
  const availTarget = (d.sla.find(s => /availability/i.test(s.service)) || d.sla[0])?.target_pct ?? 99.5

  // Risiko SLA memakai proyeksi HASIL HITUNG (FIN-L1-IT-01 → proyeksi EOP) dan
  // tanggal acuan periode yang sama dengan Dashboard Finansial IT, sehingga
  // jumlah "kontrak berisiko" di sini sama dengan di sana. Wallboard tetap
  // tidak menampilkan nilai rupiah (FR-SPF-034).
  const slaAsOf = asOfPeriod(getPeriode())
  const slaDowntime = mergeDowntime(d.downtime, downtimeFromAlerts(d.alerts, slaAsOf))
  const slaCalc = d.sla.map(s => {
    const c = withSlaFacts(s, slaDowntime, slaAsOf, d.mws)
    return { ...c, projected: slaProjected(c, slaAsOf) }
  })
  const slaAtRisk = slaCalc.filter(c => slaRisk(c, slaAsOf) !== 'ok')
  const slaGap = slaAtRisk.reduce((m, c) => Math.max(m, Number(c.target_pct) - Number(c.projected)), 0)
  const discovered = d.assets.filter(a => a.status === 'discovered').length
  const ipCount = d.assets.reduce((m, a) => (a.ip ? m.set(a.ip, (m.get(a.ip) || 0) + 1) : m), new Map())
  const ipConflicts = [...ipCount.values()].filter(n => n > 1).length

  const sevCount = (sev) => itAlerts.filter(a => a.severity === sev).length
  const itCrit = sevCount('critical'), itWarn = sevCount('warning'), itInfo = sevCount('info')

  // Downtime teratas 7 hari (di luar maintenance).
  const weekStart = now - 7 * 86400000
  const topDowntime = (() => {
    const m = new Map()
    d.alerts.filter(a => !a.planned && (a.metric === 'device_unreachable' || a.metric === 'interface_status')).forEach(a => {
      const s = Math.max(weekStart, new Date(a.started_at).getTime())
      const e = a.resolved_at ? new Date(a.resolved_at).getTime() : now
      if (e <= s) return
      const key = a.metric === 'interface_status' ? `${a.device} · ${a.metric_row || 'link'}` : a.device
      const cur = m.get(key) || { name: key, site: a.site, min: 0, events: 0 }
      cur.min += (e - s) / 60000; cur.events++
      m.set(key, cur)
    })
    return [...m.values()].sort((a, b) => b.min - a.min).slice(0, 5)
  })()

  const itBanner = itCrit ? 'crit' : (itWarn || downDevices.length || links.length) ? 'warn' : 'ok'

  // ════════════════════════════ FLEET ═════════════════════════════════════
  const today = ymd(new Date(now))
  const trips = local.trips.filter(t => t.status !== 'cancelled')
  const activeTrips = trips.filter(t => t.status === 'in_transit')
  const tripOf = (v) => activeTrips.find(t => t.plate === v.plate)
  // Status dipakai apa adanya dari Fleet Registry. Kendaraan yang sedang
  // dirawat atau rusak tidak lagi disembunyikan di balik kelompok tersendiri:
  // keduanya tetap muncul sebagai exception (maintenance window, DTC), dan di
  // sanalah tempatnya — bukan di hitungan status.
  const vehicles = d.vehicles.map(v => {
    const st = v.status || 'offline'
    return { ...v, st, group: groupOf(st), noSignal: st === 'offline', trip: tripOf(v) }
  })
  const vByPlate = new Map(vehicles.map(v => [v.plate, v]))
  const vByCode = new Map(vehicles.map(v => [v.code, v]))
  const groupCount = Object.fromEntries(FL_GROUPS.map(g => [g.key, vehicles.filter(v => v.group?.key === g.key).length]))

  const tripRows = activeTrips.map(t => {
    const toArrive = -minsFrom(t.arrive)
    const state = toArrive < 0 ? 'late' : toArrive <= LATE_RISK_MIN ? 'risk' : 'ontime'
    return { ...t, state, lateMin: toArrive < 0 ? -toArrive : 0 }
  })
  const lateTrips = tripRows.filter(t => t.state === 'late')

  const dispatch = trips.filter(t => t.status === 'scheduled' && String(t.depart).slice(0, 10) <= today).map(t => {
    const v = vByPlate.get(t.plate)
    const missing = []
    if (!t.plate) missing.push('Kendaraan')
    // Perawatan dan kerusakan tidak lagi jadi status kendaraan, tapi tetap
    // alasan sah sebuah trip belum siap diberangkatkan — jadi diperiksa di sini.
    else if (v && fleetMW.some(m => m.target_code === v.code)) missing.push('Kendaraan sedang perawatan')
    else if (v && v.engine_status === 'DTC') missing.push('Kendaraan bermasalah (DTC)')
    else if (v && v.group?.key === 'offline') missing.push('Kendaraan offline')
    if (!t.driver) missing.push('Driver')
    return { ...t, missing, overdue: minsFrom(t.depart) > 0 }
  }).filter(t => t.missing.length)

  const cmps = local.cmps.filter(c => c.active)
  const cmpRows = cmps.map(c => {
    const v = vByCode.get(c.vehicle)
    const st = cmpStatus(c)
    const exc = local.excs.find(e => e.compartment === c.code && e.status === 'open')
    const door = st === 'stale' ? 'SENSOR_OFFLINE' : !c.door_mac ? 'UNKNOWN' : String(c.door || 'unknown').toUpperCase()
    return { ...c, v, st, door, excMin: exc ? (exc.duration_min ?? minsFrom(exc.start)) : null }
  })
  const ccOut = cmpRows.filter(c => c.st === 'excursion')
  const ccDoor = cmpRows.filter(c => c.door === 'OPEN')
  const ccStale = cmpRows.filter(c => c.st === 'stale')
  const ccIn = cmpRows.filter(c => c.st === 'ok' || c.st === 'warn')

  // Exception operasional (FR-FL-013) — diturunkan dari data armada.
  const fleetTicket = (plate) => plate && d.tickets.find(t => t.module === 'Fleet' && t.status !== 'Closed' && String(t.title || '').includes(plate))
  const exceptions = [
    ...vehicles.filter(v => v.engine_status === 'DTC').map(v => ({ sev:'critical', type:'Kerusakan', detail:'Kode gangguan mesin (DTC)', v, since:null })),
    ...ccDoor.filter(c => c.v?.group?.key === 'moving').map(c => ({ sev:'critical', type:'Pintu dibuka tanpa izin', detail:`${c.name} terbuka saat perjalanan`, v:c.v, since:null })),
    ...ccOut.map(c => ({ sev:'critical', type:'Suhu di luar rentang', detail:`${c.temp}°C (rentang ${c.min}–${c.max}°C)`, v:c.v, sinceMin:c.excMin })),
    ...lateTrips.map(t => ({ sev:'warning', type:'Keterlambatan', detail:`${t.code} ${t.route_from} → ${t.route_to}`, v:vByPlate.get(t.plate) || { plate:t.plate, driver:t.driver }, sinceMin:t.lateMin })),
    ...vehicles.filter(v => v.noSignal).map(v => ({ sev:'warning', type:'Tanpa sinyal', detail:'Posisi tidak diperbarui', v, since:null })),
    ...vehicles.filter(v => v.engine_status === 'WARN' && !v.noSignal).map(v => ({ sev:'warning', type:'Peringatan mesin', detail:'Indikator mesin perlu dicek', v, since:null })),
  ].map(e => ({ ...e, ticket: fleetTicket(e.v?.plate), durMin: e.sinceMin ?? (e.since ? minsFrom(e.since) : null) }))
   .sort((a, b) => (a.sev === b.sev ? (b.durMin ?? -1) - (a.durMin ?? -1) : a.sev === 'critical' ? -1 : 1))
  const exByType = exceptions.reduce((m, e) => ({ ...m, [e.type]: (m[e.type] || 0) + 1 }), {})

  const docRows = [
    ...Object.entries(local.vdocs).flatMap(([code, docs]) => (docs || []).filter(x => x.expiry).map(x => ({ who: vByCode.get(code)?.plate || code, type: x.type, expiry: x.expiry }))),
    ...d.drivers.filter(r => r.sim_expiry && r.master_status !== 'Nonaktif').map(r => ({ who: r.name, type: 'SIM', expiry: r.sim_expiry })),
  ].map(x => ({ ...x, days: Math.floor((new Date(x.expiry).getTime() - now) / 86400000) }))
  const docExpired = docRows.filter(x => x.days < 0)
  const docSoon = docRows.filter(x => x.days >= 0 && x.days <= DOC_SOON_DAYS)


  const fleetBanner = exceptions.some(e => e.sev === 'critical') ? 'crit' : exceptions.length ? 'warn' : 'ok'

  // ════════════════════════ Sumber data ════════════════════════════════════
  const intRows = d.ints.filter(i => i.enabled !== false).map(i => ({ ...i, hs: intStatus(i) }))
  const badInts = (dom) => intRows.filter(i => (i.domain === dom || i.domain === 'Lintas domain') && (i.hs === 'failed' || i.hs === 'alert'))
  const agentsDown = local.agents.filter(a => a.status !== 'online')
  const telemFailed = intRows.find(i => i.domain === 'Fleet' && i.category === 'Telematika' && i.hs === 'failed')
  const staleIT = [...badInts('IT').map(i => `${i.name} (${i.hs === 'failed' ? 'Gagal' : 'Alert'})`), ...agentsDown.map(a => `${a.name} offline`)]
  const staleFL = [...badInts('Fleet').map(i => `${i.name} (${i.hs === 'failed' ? 'Gagal' : 'Alert'})`), ...ccStale.map(c => `sensor ${c.v?.plate || c.vehicle} diam`)]

  // ════════════════════════ Banner & ticker per tampilan ═══════════════════
  const rank = { ok:0, warn:1, crit:2 }
  const bannerKey = view === 'it' ? itBanner : view === 'fleet' ? fleetBanner : (rank[itBanner] >= rank[fleetBanner] ? itBanner : fleetBanner)
  const allCrit = itCrit + exceptions.filter(e => e.sev === 'critical').length
  const cause = view === 'it'
    ? [itCrit && `${itCrit} alert Critical`, itWarn && `${itWarn} Warning`, downDevices.length && `${downDevices.length} perangkat down`].filter(Boolean)
    : view === 'fleet'
    ? [exceptions.filter(e => e.sev === 'critical').length && `${exceptions.filter(e => e.sev === 'critical').length} exception Critical`, exceptions.filter(e => e.sev === 'warning').length && `${exceptions.filter(e => e.sev === 'warning').length} Warning`, groupCount.offline && `${groupCount.offline} kendaraan offline`].filter(Boolean)
    : [allCrit && `${allCrit} Critical lintas domain`, downDevices.length && `${downDevices.length} perangkat down`, groupCount.offline && `${groupCount.offline} kendaraan offline`].filter(Boolean)
  const staleNow = view === 'it' ? staleIT : view === 'fleet' ? staleFL : [...staleIT, ...staleFL]

  const tickerIT = itAlerts.map(a => ({ sev: a.severity, msg: [a.device, a.metric_row, a.value, a.site].filter(Boolean).join(' — ') }))
  const tickerFL = exceptions.map(e => ({ sev: e.sev, msg: [e.v?.plate, e.type, e.detail].filter(Boolean).join(' — ') }))
  const ticker = view === 'it' ? tickerIT : view === 'fleet' ? tickerFL : [...tickerIT.filter(t => t.sev === 'critical'), ...tickerFL.filter(t => t.sev === 'critical'), ...tickerIT.filter(t => t.sev !== 'critical'), ...tickerFL.filter(t => t.sev !== 'critical')]

  const title = view === 'it' ? 'IT Infrastructure Wallboard' : view === 'fleet' ? 'Fleet & Vehicle Wallboard' : 'NOC Wallboard'
  const B = { crit: { label:'KRITIS', color:COL.crit, bg:'var(--down-dim)', Icon:AlertTriangle }, warn: { label:'GANGGUAN', color:COL.warn, bg:'var(--warn-dim)', Icon:AlertTriangle }, ok: { label:'NORMAL', color:COL.ok, bg:'var(--up-dim)', Icon:CheckCircle } }[bannerKey]
  const ageSec = loadedAt ? Math.max(0, Math.round((now - loadedAt) / 1000)) : null

  // ════════════════════════ Render ═════════════════════════════════════════
  return (
    <div className="noc-layout" style={{ display:'flex', flexDirection:'column', height:'100vh', overflow:'hidden', background:'var(--bg-base)' }}>
      {/* Bar atas: banner status keseluruhan (WB-03) + jam + kesegaran (WB-04) */}
      <div style={{ display:'flex', alignItems:'center', gap:18, padding:'0 22px', height:72, borderBottom:'1px solid var(--border-base)', background:'var(--bg-surface)', flexShrink:0 }}>
        <h1 style={{ fontFamily:'var(--font-display)', fontSize:19, fontWeight:700, color:'var(--text-100)', whiteSpace:'nowrap' }}>{title}</h1>
        <div style={{ display:'flex', alignItems:'center', gap:10, padding:'7px 16px', borderRadius:22, background:B.bg, border:`1px solid ${B.color}`, minWidth:150, flexShrink:1 }}>
          <B.Icon size={16} style={{ color:B.color, flexShrink:0 }} />
          <span style={{ fontFamily:'var(--font-mono)', fontSize:16, fontWeight:800, color:B.color, letterSpacing:'.08em' }}>{B.label}</span>
          {cause.length > 0 && <span style={{ fontSize:15, color:'var(--text-200)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>· {cause.join(' · ')}</span>}
        </div>
        {staleNow.length > 0 && (
          <div title={staleNow.join('\n')} style={{ display:'flex', alignItems:'center', gap:6, padding:'5px 10px', borderRadius:16, background:'var(--bg-overlay)', border:`1px dashed ${COL.unk}`, fontSize:11.5, color:'var(--text-200)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', maxWidth:340 }}>
            <CloudOff size={13} style={{ color:COL.unk, flexShrink:0 }} /> Sebagian data tertunda: {staleNow.slice(0, 2).join(', ')}{staleNow.length > 2 ? ` +${staleNow.length - 2}` : ''}
          </div>
        )}
        <div style={{ marginLeft:'auto', textAlign:'right' }}>
          <div style={{ fontFamily:'var(--font-mono)', fontSize:26, fontWeight:600, color:'var(--text-100)', lineHeight:1 }}>{clock.toLocaleTimeString('id-ID')}</div>
          <div style={{ fontFamily:'var(--font-mono)', fontSize:9.5, color: online ? 'var(--text-300)' : COL.crit, marginTop:3 }}>
            {online ? `Diperbarui ${ageSec == null ? '—' : ageSec < 60 ? `${ageSec} dtk` : fmtDur(ageSec / 60)} lalu` : `Koneksi terputus — data terakhir ${loadedAt ? new Date(loadedAt).toLocaleTimeString('id-ID', { hour:'2-digit', minute:'2-digit' }) : '—'}`}
          </div>
        </div>
        {tv && (
          <label style={{ display:'flex', alignItems:'center', gap:6, fontSize:11.5, color:'var(--text-200)', cursor:'pointer', whiteSpace:'nowrap' }}>
            <input className="input" type="checkbox" checked={rotate} onChange={e => setRotate(e.target.checked)} /> <Repeat size={12} /> Rotasi 30 dtk
          </label>
        )}
        <button className="btn btn-sm-ghost" onClick={toggleTv} style={{ display:'flex', alignItems:'center', gap:5 }}><Monitor size={13} />{tv ? 'Keluar Mode TV' : 'Mode TV'}</button>
        {!tv && <button className="btn btn-sm-ghost" onClick={onExit} style={{ display:'flex', alignItems:'center', gap:5 }}><X size={13} />Keluar</button>}
      </div>

      {/* Isi — satu layar penuh tanpa scroll. Daftar yang tidak muat diringkas "+n lainnya". */}
      <div style={{ flex:1, overflow:'hidden', padding:14, display:'flex', flexDirection:'column', gap:12, minHeight:0 }}>
        {view === 'all' && (
          <>
            {/* NOC-01 Strip status per domain */}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, flexShrink:0 }}>
              <DomainStrip name="IT Infrastructure" status={itBanner} crit={itCrit} warn={itWarn}
                main={`${downDevices.length} / ${monitored.length}`} mainLabel="perangkat down" onClick={tv ? undefined : () => setView('it')} />
              <DomainStrip name="Fleet & Vehicle" status={fleetBanner} crit={exceptions.filter(e => e.sev === 'critical').length} warn={exceptions.filter(e => e.sev === 'warning').length}
                main={`${groupCount.offline} / ${vehicles.length}`} mainLabel="kendaraan offline" onClick={tv ? undefined : () => setView('fleet')} />
            </div>
            <Board cols="minmax(0,3fr) minmax(0,2fr)" rows="minmax(0,1fr)">
              {/* NOC-02 Perlu tindakan sekarang */}
              <Panel title="Perlu tindakan sekarang" sub="Alert Critical aktif · belum ditangani di atas" ageSec={ageSec}>
                <Table cols={['Domain', 'Objek', 'Pesan', 'Durasi', 'Penanganan', 'Tiket']} widths={[8, 26, 24, 12, 19, 11]} empty="Tidak ada alert Critical aktif" more="lihat Alert Center"
                  rows={[
                    ...itAlerts.filter(a => a.severity === 'critical').map(a => ({ k:a.code, onClick: drill('alert-center'), isNew: minsFrom(a.started_at) <= NEW_MIN, handled: a.acked_by ? 1 : 0,
                      cells:['IT', `${a.device} · ${a.site}`, alertMsg(a), fmtDur(minsFrom(a.started_at)), <Handling key="h" a={a} />, ticketFor(a.device)?.code || '—'], sortMin: minsFrom(a.started_at) })),
                    ...exceptions.filter(e => e.sev === 'critical').map((e, i) => ({ k:'fx' + i, onClick: drill('fleet-registry'), handled: e.ticket?.assignee ? 1 : 0,
                      cells:['Fleet', `${e.v?.plate || '—'} · ${e.v?.driver || '—'}`, `${e.type} — ${e.detail}`, fmtDur(e.durMin), e.ticket?.assignee ? <span key="h">Ditangani {e.ticket.assignee}</span> : <span key="h" style={{ color:COL.crit, fontWeight:700 }}>Belum ditangani</span>, e.ticket?.code || '—'], sortMin: e.durMin ?? 0 })),
                  ].sort((a, b) => (a.handled - b.handled) || (b.sortMin ?? 0) - (a.sortMin ?? 0))} />
              </Panel>
              {/* NOC-03 Peta gabungan */}
              <Panel title="Peta gabungan" sub="Site IT dan kendaraan" ageSec={ageSec}>
                <MiniMap sites={sites} vehicles={vehicles} showSites showVehicles />
              </Panel>
            </Board>
          </>
        )}

        {view === 'it' && (
          <>
            {/* IT-01 Kartu ringkasan */}
            <div style={{ display:'grid', gridTemplateColumns:'repeat(6, minmax(0,1fr))', gap:12, flexShrink:0 }}>
              <Kpi label="Alert aktif" value={itCrit + itWarn + itInfo} tone={itCrit ? 'crit' : itWarn ? 'warn' : null}
                sub={<><b style={{ color:COL.crit }}>{itCrit} Critical</b> · <b style={{ color:COL.warn }}>{itWarn} Warning</b> · {itInfo} Info</>} onClick={drill('alert-center')} />
              <Kpi label="Perangkat down" value={`${downDevices.length}`} unit={`/ ${monitored.length}`} tone={downDevices.length ? 'crit' : null}
                sub={`${links.length} link down · ${unknownDevices.length} Unknown · ${devices.filter(x => x.st === 'maint').length} Maintenance`} onClick={drill('registry')} />
              <Kpi label="Site terdampak" value={`${sitesHit.length}`} unit={`/ ${sites.length}`} tone={sites.some(s => s.st === 'down') ? 'crit' : sitesHit.length ? 'warn' : null}
                sub={`${sites.filter(s => s.st === 'down').length} down · ${sites.filter(s => s.st === 'warn').length} gangguan · ${sites.filter(s => s.st === 'unknown').length} unknown`} onClick={drill('sites')} />
              <Kpi label="Availability hari ini" value={availToday == null ? '—' : `${availToday.toFixed(2)}%`} tone={availToday != null && availToday < availTarget ? 'warn' : null}
                sub={`Target ${availTarget}% · sejak 00:00`} />
              <Kpi label="Kontrak SLA berisiko" value={slaAtRisk.length} unit={`/ ${d.sla.length}`} tone={slaAtRisk.length ? 'warn' : null}
                sub={slaAtRisk.length ? `Selisih terbesar ${slaGap.toFixed(2)} poin` : 'Semua proyeksi ≥ target'} onClick={drill('sla-contracts')} />
              <Kpi label="Discovery & konflik IP" value={discovered} tone={ipConflicts ? 'warn' : null}
                sub={`kandidat menunggu review · ${ipConflicts} konflik IP`} onClick={drill('ip-management')} />
            </div>
            <Board cols="minmax(0,1.7fr) minmax(0,1fr)" rows="minmax(0,1.35fr) minmax(0,1fr)">
              {/* IT-02 Alert aktif — termasuk perangkat & link yang down */}
              <Panel title="Alert aktif" sub={suppressed.length ? `${suppressed.length} alert ditekan (maintenance)` : 'Severity tertinggi dan terlama di atas'} ageSec={ageSec} span={2}>
                <Table cols={['Sev', 'Perangkat', 'Site', 'Pesan', 'Durasi', 'Penanganan', 'Tiket']} widths={[8, 19, 15, 17, 13, 18, 10]} empty="Tidak ada alert aktif" more="lihat Alert Center"
                  rows={[
                    ...[...itAlerts].sort((a, b) => sevRank(a.severity) - sevRank(b.severity) || minsFrom(b.started_at) - minsFrom(a.started_at)).map(a => ({
                      k:a.code, onClick: drill('alert-center'), isNew: minsFrom(a.started_at) <= NEW_MIN,
                      cells:[<Sev key="s" s={a.severity} />, a.device, a.site, alertMsg(a), fmtDur(minsFrom(a.started_at)), <Handling key="h" a={a} />, ticketFor(a.device)?.code || '—'] })),
                    ...recentResolved.map(a => ({ k:a.code, resolved:true, cells:[<Sev key="s" s={a.severity} />, a.device, a.site, alertMsg(a), 'Selesai', '—', '—'] })),
                  ]} />
              </Panel>
              {/* IT-03 Status site */}
              <Panel title="Site bermasalah" sub="Terburuk di atas · site normal dihitung saja" ageSec={ageSec}>
                <SiteGrid sites={sites} onClick={drill('sites')} />
              </Panel>
              {/* IT-05 Downtime teratas */}
              <Panel title="Downtime teratas · 7 hari" sub="Di luar maintenance">
                <Table cols={['Perangkat / link', 'Site', 'Total', 'Kali']} widths={[42, 24, 22, 12]} empty="Tidak ada downtime 7 hari terakhir" noMore
                  rows={topDowntime.map(r => ({ k:r.name, cells:[r.name, r.site || '—', fmtDur(r.min), r.events] }))} />
              </Panel>
            </Board>
          </>
        )}

        {view === 'fleet' && (
          <>
            {/* FL-01 Kartu ringkasan */}
            <div style={{ display:'grid', gridTemplateColumns:'repeat(6, minmax(0,1fr))', gap:12, flexShrink:0 }}>
              <Kpi label="Status armada" value={groupCount.moving} unit={`/ ${vehicles.length} bergerak`} tone={groupCount.offline ? 'crit' : null}
                sub={<GroupBar counts={groupCount} total={vehicles.length} />} onClick={drill('fleet-registry')} />
              <Kpi label="Trip aktif" value={tripRows.length} tone={lateTrips.length ? 'warn' : null}
                sub={`${tripRows.filter(t => t.state === 'ontime').length} tepat · ${tripRows.filter(t => t.state === 'risk').length} berisiko · ${lateTrips.length} terlambat`} onClick={drill('fleet-trips')} />
              <Kpi label="Antrean dispatch" value={dispatch.length} tone={dispatch.some(t => t.overdue) ? 'crit' : dispatch.length ? 'warn' : null}
                sub={dispatch.length ? `${dispatch.filter(t => t.overdue).length} lewat jadwal · terlama ${fmtDur(Math.max(...dispatch.map(t => Math.max(0, minsFrom(t.depart)))))}` : 'Semua trip hari ini siap'}
                title={dispatch.map(t => `${t.code} · ${t.route_to} · kurang ${t.missing.join(', ')}`).join('\n')} onClick={drill('fleet-trips')} />
              <Kpi label="Exception aktif" value={exceptions.length} tone={exceptions.some(e => e.sev === 'critical') ? 'crit' : exceptions.length ? 'warn' : null}
                sub={`${exceptions.filter(e => e.sev === 'critical').length} Critical · ${exceptions.filter(e => e.sev === 'warning').length} Warning`} />
              <Kpi label="Cold chain" value={ccIn.length} unit={`/ ${cmpRows.length} dalam rentang`} tone={ccOut.length ? 'crit' : (ccDoor.length || ccStale.length) ? 'warn' : null}
                sub={`${ccOut.length} di luar rentang · ${ccDoor.length} pintu terbuka · ${ccStale.length} sensor diam`} onClick={drill('fleet-coldchain')} />
              <Kpi label="Compliance dokumen" value={docExpired.length} unit="kedaluwarsa" tone={docExpired.length ? 'crit' : docSoon.length ? 'warn' : null}
                sub={`${docSoon.length} habis ≤ ${DOC_SOON_DAYS} hari`} title={[...docExpired, ...docSoon].map(x => `${x.who} · ${x.type} · ${x.expiry}`).join('\n')} onClick={drill('fleet-registry')} />
            </div>
            <Board cols="minmax(0,1.25fr) minmax(0,1fr)" rows="minmax(0,1.6fr) minmax(0,1fr)">
              {/* FL-02 Peta armada langsung */}
              <Panel title="Peta armada" sub={telemFailed ? `Posisi tidak diperbarui sejak ${fmtClock(telemFailed.last_success_at)}` : 'Abu-abu = tanpa sinyal'} ageSec={ageSec} dim={!!telemFailed} span={2}>
                <MiniMap vehicles={vehicles} showVehicles />
              </Panel>
              {/* FL-03 Exception aktif — termasuk suhu, pintu, keterlambatan, tanpa sinyal.
                  Melebar dua kolom sejak panel dashcam (FL-06) ditiadakan: armada belum
                  memasang dashcam, jadi panelnya hanya bisa diisi data karangan. */}
              <Panel title="Exception aktif" sub="Critical dan terlama di atas" ageSec={ageSec} span={2}>
                <Table cols={['Jenis', 'Kendaraan', 'Keterangan', 'Durasi']} widths={[30, 18, 38, 14]} empty="Tidak ada exception aktif" more="lihat Fleet Registry"
                  rows={exceptions.map((e, i) => ({ k:'e' + i, onClick: drill('fleet-registry'), title: `${e.v?.driver || '—'}${e.ticket ? ` · ${e.ticket.code}` : ''}`,
                    cells:[<span key="t"><Sev s={e.sev} /> <b>{e.type}</b></span>, e.v?.plate || '—', e.detail, fmtDur(e.durMin)] }))} />
              </Panel>
            </Board>
          </>
        )}
      </div>

      {/* Ticker (NOC-04) — sumbernya sama dengan banner */}
      <div style={{ height:40, background:'var(--bg-surface)', borderTop:'1px solid var(--border-base)', display:'flex', alignItems:'center', overflow:'hidden', flexShrink:0 }}>
        <div style={{ padding:'0 14px', height:'100%', display:'flex', alignItems:'center', gap:6, fontFamily:'var(--font-mono)', fontSize:10, fontWeight:700, letterSpacing:'.1em', color: ticker.length ? COL.crit : COL.ok, borderRight:'1px solid var(--border-base)', whiteSpace:'nowrap' }}>
          <span className={`dot ${ticker.length ? 'down' : 'up'}`} style={{ width:6, height:6 }} />ALERT AKTIF
        </div>
        <div style={{ overflow:'hidden', flex:1 }}>
          {ticker.length === 0
            ? <div style={{ padding:'0 16px', fontSize:12, color:'var(--text-300)' }}>Tidak ada alert aktif</div>
            : <div style={{ display:'flex', gap:44, animation:`ticker ${Math.max(20, ticker.length * 5)}s linear infinite`, whiteSpace:'nowrap', width:'max-content' }}>
                {[...ticker, ...ticker].map((t, i) => (
                  <span key={i} style={{ display:'inline-flex', alignItems:'center', gap:7, fontFamily:'var(--font-mono)', fontSize:14, color:'var(--text-200)' }}>
                    <span className={`dot ${t.sev === 'critical' ? 'down' : t.sev === 'warning' ? 'warn' : 'up'}`} style={{ width:6, height:6 }} />{t.msg}
                  </span>
                ))}
              </div>}
        </div>
      </div>
    </div>
  )
}

// ── helper tampilan ─────────────────────────────────────────────────────────
const sevRank = (s) => ({ critical:0, warning:1, info:2 }[s] ?? 9)
const METRIC_LABEL = { device_unreachable:'Tidak merespons', cpu_utilization:'CPU', memory_usage_percent:'Memori', disk_usage_percent:'Disk', interface_status:'Interface', bgp_peer_state:'BGP peer' }
const alertMsg = (a) => [METRIC_LABEL[a.metric] || a.metric, a.metric_row, a.value && a.value !== 'DOWN' ? a.value : null].filter(Boolean).join(' ')

function Sev({ s }) {
  const c = s === 'critical' ? COL.crit : s === 'warning' ? COL.warn : 'var(--cyan)'
  return <span style={{ display:'inline-block', padding:'2px 7px', borderRadius:4, fontSize:11.5, fontWeight:800, letterSpacing:'.05em', color:'#fff', background:c }}>{s === 'critical' ? 'CRIT' : s === 'warning' ? 'WARN' : 'INFO'}</span>
}
function Handling({ a }) {
  if (a.acked_by) return <span style={{ color:'var(--text-200)' }}>Ditangani {a.acked_by}</span>
  const late = a.severity === 'critical' && minsFrom(a.started_at) > UNRESPONDED_MIN
  return <span style={{ color: late ? COL.crit : COL.warn, fontWeight:700 }}>{late ? 'Belum direspons' : 'Belum ditangani'}</span>
}

function Kpi({ label, value, unit, sub, tone, onClick, title }) {
  const c = tone ? COL[tone] : COL.neutral
  return (
    <div onClick={onClick} title={title} style={{ background:'var(--bg-surface)', border:'1px solid var(--border-base)', borderTop:`3px solid ${tone ? c : 'var(--border-base)'}`, borderRadius:8, padding:'12px 14px', cursor: onClick ? 'pointer' : 'default', minWidth:0 }}>
      <div style={{ fontFamily:'var(--font-mono)', fontSize:12.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.08em', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{label}</div>
      <div style={{ display:'flex', alignItems:'baseline', gap:6, margin:'6px 0 4px' }}>
        <span style={{ fontFamily:'var(--font-display)', fontSize:'clamp(26px, 2.1vw, 44px)', fontWeight:800, color:c, lineHeight:1, whiteSpace:'nowrap' }}>{value}</span>
        {unit && <span style={{ fontSize:14, color:'var(--text-300)', whiteSpace:'nowrap' }}>{unit}</span>}
      </div>
      <div style={{ fontSize:13.5, color:'var(--text-300)', lineHeight:1.35, display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>{sub}</div>
    </div>
  )
}

function DomainStrip({ name, status, crit, warn, main, mainLabel, onClick }) {
  const c = status === 'crit' ? COL.crit : status === 'warn' ? COL.warn : COL.ok
  return (
    <div onClick={onClick} style={{ display:'flex', alignItems:'center', gap:16, background:'var(--bg-surface)', border:'1px solid var(--border-base)', borderLeft:`6px solid ${c}`, borderRadius:8, padding:'14px 18px', cursor: onClick ? 'pointer' : 'default' }}>
      <div style={{ minWidth:0 }}>
        <div style={{ fontFamily:'var(--font-display)', fontSize:20, fontWeight:700, color:'var(--text-100)' }}>{name}</div>
        <div style={{ fontFamily:'var(--font-mono)', fontSize:11, fontWeight:800, color:c, letterSpacing:'.08em' }}>{status === 'crit' ? 'KRITIS' : status === 'warn' ? 'GANGGUAN' : 'NORMAL'}</div>
      </div>
      <div style={{ display:'flex', gap:18, marginLeft:'auto' }}>
        <Big n={crit} l="Critical" c={crit ? COL.crit : COL.neutral} />
        <Big n={warn} l="Warning" c={warn ? COL.warn : COL.neutral} />
        <Big n={main} l={mainLabel} c="var(--text-100)" />
      </div>
    </div>
  )
}
const Big = ({ n, l, c }) => (
  <div style={{ textAlign:'center' }}>
    <div style={{ fontFamily:'var(--font-display)', fontSize:34, fontWeight:800, color:c, lineHeight:1 }}>{n}</div>
    <div style={{ fontSize:13, color:'var(--text-300)', marginTop:4, whiteSpace:'nowrap' }}>{l}</div>
  </div>
)

// Ukuran kotak elemen — dipakai menghitung berapa baris/tile yang muat tanpa scroll.
// Callback ref: observer selalu menempel pada elemen yang sedang tampil,
// termasuk saat elemen dipasang ulang (ganti tampilan, data pertama masuk).
function useBox() {
  const [box, setBox] = useState({ w: 0, h: 0 })
  const ro = useRef(null)
  const ref = useCallback((el) => {
    ro.current?.disconnect()
    ro.current = null
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => { const r = el.getBoundingClientRect(); setBox(b => (b.w === r.width && b.h === r.height ? b : { w: r.width, h: r.height })) }
    ro.current = new ResizeObserver(measure)
    ro.current.observe(el)
    measure()
  }, [])
  return [ref, box]
}

function Board({ cols, rows, children }) {
  return <div style={{ flex:1, minHeight:0, display:'grid', gridTemplateColumns:cols, gridTemplateRows:rows, gridAutoFlow:'column dense', gap:12 }}>{children}</div>
}

function Panel({ title, sub, ageSec, dim, span, children }) {
  return (
    <div style={{ gridRow: span ? `span ${span}` : undefined, background:'var(--bg-surface)', border:'1px solid var(--border-base)', borderRadius:8, padding:'10px 14px', minWidth:0, minHeight:0, overflow:'hidden', display:'flex', flexDirection:'column', gap:8, opacity: dim ? 0.55 : 1, filter: dim ? 'grayscale(1)' : undefined }}>
      <div style={{ display:'flex', alignItems:'baseline', gap:8, flexShrink:0 }}>
        <div style={{ fontFamily:'var(--font-mono)', fontSize:14, fontWeight:700, color:'var(--text-100)', textTransform:'uppercase', letterSpacing:'.08em', whiteSpace:'nowrap' }}>{title}</div>
        {sub && <div style={{ fontSize:13, color: dim ? COL.crit : 'var(--text-300)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{sub}</div>}
        {ageSec != null && <div style={{ marginLeft:'auto', fontSize:10.5, color:'var(--text-300)', whiteSpace:'nowrap' }}>{ageSec < 60 ? `${ageSec} dtk lalu` : `${Math.round(ageSec / 60)} mnt lalu`}</div>}
      </div>
      <div style={{ flex:1, minHeight:0, display:'flex', flexDirection:'column' }}>{children}</div>
    </div>
  )
}

// Tabel satu baris per item, tanpa scroll: hanya baris yang muat ditampilkan,
// sisanya diringkas "+n lainnya". Urutan baris sudah prioritas, jadi yang
// terpotong selalu yang paling tidak mendesak.
const ROW_H = 42, HEAD_H = 32, FOOT_H = 28
// noMore: daftar peringkat (mis. Downtime teratas) — cukup baris yang muat,
// tanpa ringkasan "+n lainnya" karena sisa peringkat tidak perlu ditindaklanjuti.
function Table({ cols, rows, empty, widths, more, noMore }) {
  const [ref, box] = useBox()
  let fit = Math.floor((box.h - HEAD_H) / ROW_H)
  if (rows.length > fit && !noMore) fit = Math.floor((box.h - HEAD_H - FOOT_H) / ROW_H)
  const shown = box.h ? rows.slice(0, Math.max(0, fit)) : rows.slice(0, 4)
  const hidden = rows.length - shown.length
  return (
    <div ref={ref} style={{ flex:1, minHeight:0, overflow:'hidden' }}>
      {!rows.length
        ? <div style={{ padding:'10px 4px', fontSize:13, color:'var(--text-300)', display:'flex', alignItems:'center', gap:6 }}><CheckCircle size={15} style={{ color:COL.ok }} />{empty}</div>
        : <>
            <div className="table-container"><table className="table" style={{ width:'100%', borderCollapse:'collapse', tableLayout:'fixed', fontSize:15 }}>
              {widths && <colgroup>{widths.map((w, i) => <col key={i} style={{ width:`${w}%` }} />)}</colgroup>}
              <thead><tr style={{ height:HEAD_H }}>{cols.map(c => <th key={c} style={{ textAlign:'left', padding:'0 8px', fontSize:12, fontWeight:600, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.06em', borderBottom:'1px solid var(--border-base)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{c}</th>)}</tr></thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.k} onClick={r.onClick} title={r.title} style={{ height:ROW_H, cursor: r.onClick ? 'pointer' : 'default', opacity: r.resolved ? 0.5 : 1, textDecoration: r.resolved ? 'line-through' : 'none', animation: r.isNew ? 'blink 1.2s infinite' : undefined }}>
                    {r.cells.map((c, i) => <td key={i} style={{ padding:'0 8px', borderBottom:'1px solid var(--border-dim)', color:'var(--text-200)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{c}</td>)}
                  </tr>
                ))}
              </tbody>
            </table></div>
            {hidden > 0 && !noMore && <div style={{ height:FOOT_H, display:'flex', alignItems:'center', fontSize:13.5, fontWeight:600, color:'var(--text-300)', paddingLeft:8 }}>+{hidden} lainnya{more ? ` · ${more}` : ''}</div>}
          </>}
    </div>
  )
}

const SITE_C = { down:COL.crit, warn:COL.warn, ok:COL.ok, unknown:COL.unk }
const SITE_L = { down:'DOWN', warn:'GANGGUAN', ok:'NORMAL', unknown:'UNKNOWN' }

// Hanya site BERMASALAH (Down, Gangguan, Unknown) yang mendapat tile, terburuk
// lebih dulu. Site normal tidak perlu tindakan, jadi cukup dihitung di satu
// tile ringkasan — dengan ratusan site pun layar tetap berisi yang penting.
// Bila site bermasalah lebih banyak dari tempat yang ada, tile ringkasan juga
// menyebut berapa yang tidak tampil, per status.
const TILE_H = 84, TILE_MIN_W = 200, TILE_GAP = 10
function SiteGrid({ sites, onClick }) {
  const [ref, box] = useBox()
  const cols = Math.max(1, Math.floor((box.w + TILE_GAP) / (TILE_MIN_W + TILE_GAP)))
  const cap = Math.max(1, cols * Math.max(1, Math.floor((box.h + TILE_GAP) / (TILE_H + TILE_GAP))))
  const problem = sites.filter(s => s.st !== 'ok')
  const normal = sites.filter(s => s.st === 'ok')
  const needSummary = normal.length > 0 || problem.length > cap
  const room = box.h ? (needSummary ? cap - 1 : cap) : 6
  const shown = problem.slice(0, Math.max(0, room))
  const rest = problem.slice(shown.length)
  return (
    <div ref={ref} style={{ flex:1, minHeight:0, overflow:'hidden', display:'grid', gridTemplateColumns:`repeat(${cols}, minmax(0,1fr))`, gridAutoRows:TILE_H, gap:TILE_GAP, alignContent:'start' }}>
      {shown.map(s => <SiteTile key={s.name} s={s} onClick={onClick} />)}
      {needSummary && (
        <div onClick={onClick} style={{ border:'1px solid var(--border-base)', borderLeft:`5px solid ${rest.length ? COL.warn : COL.ok}`, borderRadius:7, padding:'7px 10px', background:'var(--bg-overlay)', display:'flex', flexDirection:'column', justifyContent:'space-between', minWidth:0 }}>
          <div style={{ display:'flex', alignItems:'baseline', gap:6, whiteSpace:'nowrap' }}>
            <b style={{ fontFamily:'var(--font-display)', fontSize:22, color:COL.ok }}>{normal.length}</b>
            <span style={{ fontSize:14, color:'var(--text-200)' }}>site normal</span>
          </div>
          <div style={{ fontSize:13, color:'var(--text-300)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
            {rest.length
              ? <>+{rest.length} bermasalah tidak tampil: {['down', 'warn', 'unknown'].map(k => { const n = rest.filter(s => s.st === k).length; return n ? `${n} ${SITE_L[k].toLowerCase()}` : null }).filter(Boolean).join(' · ')}</>
              : `dari ${sites.length} site`}
          </div>
        </div>
      )}
    </div>
  )
}
function SiteTile({ s, onClick }) {
  const c = SITE_C[s.st]
  const parts = [['down', s.cnt.down, COL.crit], ['warn', s.cnt.warn, COL.warn], ['unknown', s.cnt.unknown, COL.unk], ['maint', s.cnt.maint, COL.maint]].filter(p => p[1])
  return (
    <div onClick={onClick} title={`${s.name} · ${s.cnt.up} up · ${s.cnt.warn} warning · ${s.cnt.down} down · ${s.cnt.maint} maintenance · ${s.cnt.unknown} unknown`}
      style={{ border:'1px solid var(--border-base)', borderLeft:`5px solid ${c}`, borderRadius:7, padding:'7px 10px', background:'var(--bg-overlay)', cursor: onClick ? 'pointer' : 'default', minWidth:0, display:'flex', flexDirection:'column', justifyContent:'space-between' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', gap:6 }}>
        <b style={{ fontSize:17, color:'var(--text-100)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{s.name}</b>
        <span style={{ fontFamily:'var(--font-mono)', fontSize:11.5, fontWeight:800, color:c }}>{SITE_L[s.st]}</span>
      </div>
      <div style={{ display:'flex', alignItems:'baseline', gap:10, fontSize:14, color:'var(--text-300)', whiteSpace:'nowrap', overflow:'hidden' }}>
        <span><b style={{ color:'var(--text-200)' }}>{s.cnt.up}</b>/{s.total} up</span>
        {parts.map(([k, n, cc]) => <span key={k} style={{ color:cc, fontWeight:700 }}>{n} {k === 'unknown' ? 'unk' : k}</span>)}
        <span style={{ marginLeft:'auto' }}>{s.avail == null ? '—' : `${s.avail.toFixed(1)}%`}</span>
      </div>
    </div>
  )
}

function GroupBar({ counts, total }) {
  return (
    <div>
      <div style={{ display:'flex', height:6, borderRadius:3, overflow:'hidden', background:'var(--bg-overlay)', margin:'2px 0 5px' }}>
        {FL_GROUPS.map(g => counts[g.key] ? <div key={g.key} style={{ width:`${counts[g.key] / Math.max(1, total) * 100}%`, background:g.color }} /> : null)}
      </div>
      <div style={{ display:'flex', flexWrap:'wrap', gap:'2px 8px' }}>
        {FL_GROUPS.filter(g => counts[g.key]).map(g => <span key={g.key} style={{ whiteSpace:'nowrap' }}><span style={{ display:'inline-block', width:7, height:7, borderRadius:2, background:g.color, marginRight:3 }} />{counts[g.key]} {g.label.toLowerCase()}</span>)}
      </div>
    </div>
  )
}

function MiniMap({ sites = [], vehicles = [], showSites, showVehicles }) {
  return (
    <div style={{ flex:1, minHeight:0, display:'flex', flexDirection:'column', position:'relative', background:'#EAF1F8', borderRadius:7, border:'1px solid var(--border-base)', overflow:'hidden' }}>
      <svg viewBox="40 30 790 250" preserveAspectRatio="xMidYMid meet" style={{ flex:1, minHeight:0, width:'100%', height:'100%', display:'block' }}>
        <path d="M 60,60 L 180,50 L 215,85 L 240,125 L 220,157 L 180,170 L 140,160 L 105,133 L 72,103 Z" fill="#D2DCEA" />
        <path d="M 290,220 L 400,215 L 500,225 L 540,238 L 545,256 L 525,266 L 450,268 L 360,260 L 288,250 Z" fill="#D2DCEA" />
        <path d="M 365,95 L 510,85 L 548,107 L 565,143 L 556,190 L 515,205 L 448,210 L 390,196 L 362,160 Z" fill="#D2DCEA" />
        <path d="M 598,138 L 640,128 L 672,142 L 688,168 L 678,198 L 658,218 L 642,208 L 618,182 L 600,158 Z" fill="#D2DCEA" />
        <path d="M 720,140 L 820,132 L 820,210 L 800,230 L 760,222 L 735,192 L 726,165 Z" fill="#D2DCEA" />
        {showSites && sites.map((s, i) => {
          const [x, y] = xyOf(s.name, i); const c = SITE_C[s.st]
          return (
            <g key={s.name}>
              <circle cx={x} cy={y} r={11} fill={c} fillOpacity={0.18} stroke={c} strokeWidth={1.5} />
              <circle cx={x} cy={y} r={4.5} fill={c} />
              {s.alerts > 0 && <text x={x + 10} y={y - 9} style={{ fontSize:10, fontWeight:700, fill:c }}>{s.alerts}</text>}
              <text x={x} y={y + 22} textAnchor="middle" style={{ fontSize:9.5, fill:'#475569' }}>{s.name}</text>
            </g>
          )
        })}
        {showVehicles && vehicles.map((v, i) => {
          const [bx, by] = xyOf(v.site, i)
          const x = bx + ((i * 23) % 40) - 20, y = by - 14 - ((i * 11) % 18)
          const c = v.noSignal ? COL.unk : v.group?.color || COL.unk
          return (
            <g key={v.code}>
              <rect x={x - 5} y={y - 5} width={10} height={10} rx={2} fill={c} stroke="#fff" strokeWidth={1.2} transform={`rotate(45 ${x} ${y})`}>
                <title>{`${v.plate} · ${v.driver || '—'} · ${v.group?.label || v.st}${v.noSignal ? ' · tanpa sinyal' : ''}${v.trip ? ` · ${v.trip.code}` : ''}`}</title>
              </rect>
              {(v.engine_status === 'DTC' || v.noSignal) && <text x={x + 7} y={y - 6} style={{ fontSize:10, fontWeight:800, fill: v.noSignal ? COL.unk : COL.crit }}>{v.noSignal ? '?' : '!'}</text>}
            </g>
          )
        })}
      </svg>
      <div style={{ display:'flex', flexWrap:'wrap', gap:'3px 10px', padding:'6px 8px', fontSize:10, color:'#475569', background:'rgba(255,255,255,.75)' }}>
        {showSites && [['Normal', COL.ok], ['Gangguan', COL.warn], ['Down', COL.crit], ['Unknown', COL.unk]].map(([l, c]) => <span key={'s' + l}><span style={{ display:'inline-block', width:8, height:8, borderRadius:'50%', background:c, marginRight:3 }} />Site {l.toLowerCase()}</span>)}
        {showVehicles && FL_GROUPS.map(g => <span key={g.key}><span style={{ display:'inline-block', width:7, height:7, background:g.color, transform:'rotate(45deg)', marginRight:4 }} />{g.label}</span>)}
        {showVehicles && <span><b style={{ color:COL.unk }}>?</b> tanpa sinyal · <b style={{ color:COL.crit }}>!</b> exception</span>}
        <span style={{ marginLeft:'auto', fontStyle:'italic' }}>Posisi ilustratif</span>
      </div>
    </div>
  )
}
