import { useState, useEffect, useRef, useMemo } from 'react'
import { MapPin, Server, RotateCcw, Search, AlertTriangle, Activity, Wifi } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { onActivateKey } from '../lib/a11y'

// ============================================================================
// IT Device Map — pelacakan lokasi/geo aset IT Infrastructure lintas site
// (POP/cabang) se-Indonesia di atas peta OpenStreetMap (Leaflet). Marker per
// site, warna = status terburuk perangkat di site tsb. Lebih informatif dari
// panel "Device Location" NMS biasa: legend berhitung, filter status, daftar
// perangkat + detail. Pola peta selaras dengan Fleet Live Map.
// ============================================================================

const statusColor = { up:'#0DCC85', warn:'#FFB800', down:'#FF2D55' }   // marker
const panelColor  = { up:'var(--up)', warn:'var(--warn)', down:'var(--down)' }
const statusBadge = { up:'badge-up', warn:'badge-warn', down:'badge-down' }
const statusLabel = { up:'Up', warn:'Warning', down:'Down' }
const statusSym   = { up:'▲', warn:'!', down:'✕' }   // isyarat non-warna (WCAG 1.4.1)

// Site IT (POP / cabang / gerbang tol) + koordinat asli (lat,lng) untuk peta.
const SITES = [
  { site:'Jakarta HQ',         region:'Jawa',          ll:[-6.2088,106.8456], devices:[
    { id:'JKT-CORE-01', name:'Core Router',        type:'Router',   ip:'10.1.0.1',   status:'up',   uptime:'182h', last:'baru saja' },
    { id:'JKT-FW-01',   name:'Perimeter Firewall', type:'Firewall', ip:'10.1.0.2',   status:'up',   uptime:'182h', last:'baru saja' },
    { id:'JKT-SRV-01',  name:'App Server Node-1',  type:'Server',   ip:'10.1.10.11', status:'up',   uptime:'96h',  last:'1m lalu' } ] },
  { site:'Bandung',            region:'Jawa',          ll:[-6.9175,107.6191], devices:[
    { id:'BDG-DSW-01',  name:'Distribution Switch',type:'Switch',   ip:'10.2.0.4',   status:'up',   uptime:'120h', last:'2m lalu' },
    { id:'BDG-UPS-01',  name:'UPS Monitor',        type:'UPS',      ip:'10.2.0.9',   status:'warn', uptime:'—',    last:'3m lalu', reason:'telemetry_warning', since:'12 menit', reason_detail:'baterai 78% (ambang 80%)' } ] },
  { site:'Cirebon',            region:'Jawa',          ll:[-6.7320,108.5523], devices:[
    { id:'CRB-WAN-01',  name:'WAN Router',         type:'Router',   ip:'10.3.0.1',   status:'up',   uptime:'77h',  last:'1m lalu' } ] },
  { site:'Semarang',           region:'Jawa',          ll:[-6.9667,110.4167], devices:[
    { id:'SMG-CORE-01', name:'Core Router',        type:'Router',   ip:'10.4.0.1',   status:'up',   uptime:'201h', last:'baru saja' },
    { id:'SMG-NVR-01',  name:'CCTV NVR',           type:'NVR',      ip:'10.4.5.20',  status:'up',   uptime:'55h',  last:'2m lalu' } ] },
  { site:'Yogyakarta',         region:'Jawa',          ll:[-7.7956,110.3695], devices:[
    { id:'YOG-AP-03',   name:'Access Point Gerbang',type:'AP',      ip:'10.5.7.13',  status:'up',   uptime:'44h',  last:'4m lalu' } ] },
  { site:'Solo',               region:'Jawa',          ll:[-7.5755,110.8243], devices:[
    { id:'SOL-DSW-01',  name:'Distribution Switch',type:'Switch',   ip:'10.6.0.4',   status:'up',   uptime:'133h', last:'1m lalu' } ] },
  { site:'Surabaya',           region:'Jawa',          ll:[-7.2575,112.7521], devices:[
    { id:'SBY-CORE-01', name:'Core Router',        type:'Router',   ip:'10.7.0.1',   status:'up',   uptime:'190h', last:'baru saja' },
    { id:'SBY-NVR-01',  name:'CCTV NVR',           type:'NVR',      ip:'10.7.5.20',  status:'warn', uptime:'—',    last:'2m lalu', reason:'telemetry_critical', since:'6 menit', reason_detail:'disk 94% (ambang 90%)' } ] },
  { site:'Malang',             region:'Jawa',          ll:[-7.9666,112.6326], devices:[
    { id:'MLG-WAN-01',  name:'WAN Router',         type:'Router',   ip:'10.8.0.1',   status:'up',   uptime:'88h',  last:'3m lalu' } ] },
  { site:'Denpasar',           region:'Bali & Nusa',   ll:[-8.6705,115.2126], devices:[
    { id:'DPS-DSW-01',  name:'Distribution Switch',type:'Switch',   ip:'10.9.0.4',   status:'up',   uptime:'150h', last:'1m lalu' } ] },
  { site:'Mataram',            region:'Bali & Nusa',   ll:[-8.5833,116.1167], devices:[
    { id:'MTR-AP-01',   name:'Access Point',       type:'AP',       ip:'10.10.7.8',  status:'up',   uptime:'40h',  last:'5m lalu' } ] },
  { site:'Kupang',             region:'Bali & Nusa',   ll:[-10.1772,123.6070],devices:[
    { id:'KUP-VSAT-01', name:'VSAT Router',        type:'Router',   ip:'10.11.0.1',  status:'warn', uptime:'—',    last:'12m lalu', reason:'telemetry_warning', since:'21 menit', reason_detail:'latency 180 ms (ambang 150 ms)' } ] },
  { site:'Banda Aceh',         region:'Sumatera',      ll:[5.5483,95.3238],   devices:[
    { id:'ACE-WAN-01',  name:'WAN Router',         type:'Router',   ip:'10.20.0.1',  status:'up',   uptime:'62h',  last:'2m lalu' } ] },
  { site:'Medan',              region:'Sumatera',      ll:[3.5952,98.6722],   devices:[
    { id:'MDN-CORE-01', name:'Core Router',        type:'Router',   ip:'10.21.0.1',  status:'up',   uptime:'175h', last:'baru saja' },
    { id:'MDN-WAN-02',  name:'WAN Router Backup',  type:'Router',   ip:'10.21.0.2',  status:'down', uptime:'—',    last:'18m lalu', reason:'asset_down', since:'18 menit' } ] },
  { site:'Padang',             region:'Sumatera',      ll:[-0.9471,100.4172], devices:[
    { id:'PDG-DSW-01',  name:'Distribution Switch',type:'Switch',   ip:'10.22.0.4',  status:'up',   uptime:'99h',  last:'3m lalu' } ] },
  { site:'Pekanbaru',          region:'Sumatera',      ll:[0.5071,101.4478],  devices:[
    { id:'PKU-FW-01',   name:'Branch Firewall',    type:'Firewall', ip:'10.23.0.2',  status:'up',   uptime:'140h', last:'1m lalu' } ] },
  { site:'Jambi',              region:'Sumatera',      ll:[-1.6101,103.6131], devices:[
    { id:'JMB-AP-02',   name:'Access Point',       type:'AP',       ip:'10.24.7.9',  status:'up',   uptime:'33h',  last:'6m lalu' } ] },
  { site:'Palembang',          region:'Sumatera',      ll:[-2.9761,104.7754], devices:[
    { id:'PLM-WAN-01',  name:'WAN Router',         type:'Router',   ip:'10.25.0.1',  status:'warn', uptime:'—',    last:'8m lalu', reason:'heartbeat_stale', since:'8 menit' } ] },
  { site:'Bandar Lampung',     region:'Sumatera',      ll:[-5.3971,105.2668], devices:[
    { id:'LPG-DSW-01',  name:'Distribution Switch',type:'Switch',   ip:'10.26.0.4',  status:'up',   uptime:'110h', last:'2m lalu' } ] },
  { site:'Pontianak',          region:'Kalimantan',    ll:[-0.0263,109.3425], devices:[
    { id:'PNK-WAN-01',  name:'WAN Router',         type:'Router',   ip:'10.30.0.1',  status:'up',   uptime:'70h',  last:'3m lalu' } ] },
  { site:'Banjarmasin',        region:'Kalimantan',    ll:[-3.3194,114.5906], devices:[
    { id:'BJM-DSW-01',  name:'Distribution Switch',type:'Switch',   ip:'10.31.0.4',  status:'up',   uptime:'125h', last:'1m lalu' } ] },
  { site:'Balikpapan',         region:'Kalimantan',    ll:[-1.2379,116.8529], devices:[
    { id:'BPN-SRV-01',  name:'Edge Server',        type:'Server',   ip:'10.32.10.5', status:'warn', uptime:'201h', last:'2m lalu', reason:'telemetry_critical', since:'4 menit', reason_detail:'CPU 94% (ambang 90%)' } ] },
  { site:'Makassar',           region:'Sulawesi',      ll:[-5.1477,119.4327], devices:[
    { id:'MKS-CORE-01', name:'Core Router',        type:'Router',   ip:'10.40.0.1',  status:'up',   uptime:'160h', last:'baru saja' },
    { id:'MKS-DSW-02',  name:'Distribution Switch',type:'Switch',   ip:'10.40.0.4',  status:'down', uptime:'—',    last:'25m lalu', reason:'asset_down', since:'25 menit' } ] },
  { site:'Manado',             region:'Sulawesi',      ll:[1.4748,124.8421],  devices:[
    { id:'MDO-AP-01',   name:'Access Point',       type:'AP',       ip:'10.41.7.6',  status:'warn', uptime:'—',    last:'9m lalu', reason:'agent_offline', since:'9 menit' } ] },
  { site:'Ternate',            region:'Maluku & Papua',ll:[0.7900,127.3800],  devices:[
    { id:'TTE-WAN-01',  name:'VSAT Router',        type:'Router',   ip:'10.50.0.1',  status:'up',   uptime:'52h',  last:'5m lalu' } ] },
  { site:'Ambon',              region:'Maluku & Papua',ll:[-3.6954,128.1814], devices:[
    { id:'AMB-AP-01',   name:'Access Point',       type:'AP',       ip:'10.51.7.4',  status:'down', uptime:'—',    last:'31m lalu', reason:'asset_down', since:'31 menit' } ] },
  { site:'Sorong',             region:'Maluku & Papua',ll:[-0.8762,131.2558], devices:[
    { id:'SRG-WAN-01',  name:'WAN Router',         type:'Router',   ip:'10.52.0.1',  status:'up',   uptime:'48h',  last:'4m lalu' } ] },
  { site:'Manokwari',          region:'Maluku & Papua',ll:[-0.8615,134.0620], devices:[
    { id:'MKW-DSW-01',  name:'Distribution Switch',type:'Switch',   ip:'10.53.0.4',  status:'up',   uptime:'60h',  last:'6m lalu' } ] },
  { site:'Jayapura',           region:'Maluku & Papua',ll:[-2.5337,140.7181], devices:[
    { id:'JAP-VSAT-01', name:'VSAT Router',        type:'Router',   ip:'10.54.0.1',  status:'down', uptime:'—',    last:'40m lalu', reason:'asset_down', since:'40 menit' } ] },
]

const siteStatus = (s) => s.devices.some(d=>d.status==='down') ? 'down' : s.devices.some(d=>d.status==='warn') ? 'warn' : 'up'
const siteKey = (s) => s.site

// ── Kamus status_reason ─────────────────────────────────────────────────────
// Satu-satunya tempat kode backend diterjemahkan ke label. Dipakai tiga area:
// Live Alert, daftar Perangkat Bermasalah, dan panel detail perangkat.
export const REASON = {
  asset_down:           { id:'Perangkat tidak merespons',      en:'Device not responding',           sev:'critical' },
  agent_offline:        { id:'Probe agent terputus',           en:'Probe agent offline',             sev:'critical' },
  agent_error:          { id:'Probe agent bermasalah',         en:'Probe agent error',               sev:'critical' },
  telegraf_not_running: { id:'Layanan Telegraf berhenti',      en:'Telegraf service stopped',        sev:'critical' },
  telemetry_critical:   { id:'Metrik melewati ambang kritis',  en:'Metric above critical threshold', sev:'critical' },
  heartbeat_missing:    { id:'Tidak ada sinyal hidup',         en:'No heartbeat received',           sev:'warning' },
  heartbeat_stale:      { id:'Sinyal hidup tertunda',          en:'Heartbeat delayed',               sev:'warning' },
  telemetry_missing:    { id:'Data metrik tidak terkirim',     en:'Metric data not received',        sev:'warning' },
  telemetry_warning:    { id:'Metrik mendekati ambang',        en:'Metric approaching threshold',    sev:'warning' },
}
// Kode yang belum dikenal ditampilkan apa adanya, bukan disembunyikan — supaya
// kode baru dari backend langsung terlihat dan tidak hilang diam-diam.
const reasonLabel = (d, lang = 'id') => {
  if (!d?.reason) return null
  const base = REASON[d.reason]?.[lang] ?? d.reason
  return d.reason_detail ? `${base} — ${d.reason_detail}` : base
}
const reasonSev = (d) => REASON[d?.reason]?.sev ?? 'warning'
// Live Alert hanya memuat severity critical (keputusan 6 Okt). Perangkat yang
// di peta berwarna kuning tetap bisa muncul di sini bila penyebabnya critical —
// warna bicara kondisi perangkat, Live Alert bicara urgensi tindakan.
const isLiveAlert = (d) => reasonSev(d) === 'critical'
const severityRank = { down: 0, warn: 1, up: 2 }

export default function ITDeviceMap({ tenantName, onNavigate }) {
  const [selected, setSelected] = useState(null)   // site name
  const [filter, setFilter] = useState('all')      // 'all' | 'up' | 'warn' | 'down'
  const [search, setSearch] = useState('')
  const [showAllTroubled, setShowAllTroubled] = useState(false)
  const [ts, setTs] = useState(new Date('2026-05-31T09:14:00+07:00'))

  // Semua perangkat (flat) + hitungan status.
  const allDevices = useMemo(() => SITES.flatMap(s => s.devices.map(d => ({ ...d, site:s.site, region:s.region }))), [])
  const counts = useMemo(() => allDevices.reduce((a,d)=>{ a[d.status]=(a[d.status]||0)+1; return a }, {}), [allDevices])
  const totalDevices = allDevices.length

  // Site yang lolos filter status + pencarian.
  const q = search.trim().toLowerCase()
  const visibleSites = useMemo(() => SITES.filter(s => {
    const passStatus = filter === 'all' ? true : s.devices.some(d => d.status === filter)
    const passSearch = !q || s.site.toLowerCase().includes(q) || s.region.toLowerCase().includes(q)
      || s.devices.some(d => d.id.toLowerCase().includes(q) || d.name.toLowerCase().includes(q) || d.ip.includes(q))
    return passStatus && passSearch
  }), [filter, q])

  const sel = selected ? SITES.find(s => s.site === selected) : null

  // ── Peta Leaflet (OpenStreetMap) ────────────────────────────────────────
  const mapDivRef = useRef(null)
  const mapRef = useRef(null)
  const layerRef = useRef(null)
  const markersRef = useRef({})

  useEffect(() => {
    if (mapRef.current || !mapDivRef.current) return
    const map = L.map(mapDivRef.current, { center:[-2.4,118], zoom:5, zoomControl:false, preferCanvas:true })
    L.control.zoom({ position:'topright' }).addTo(map)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom:18, attribution:'© OpenStreetMap' }).addTo(map)
    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map
    setTimeout(() => map.invalidateSize(), 150)
    return () => { map.remove(); mapRef.current = null; layerRef.current = null; markersRef.current = {} }
  }, [])

  // Filter TIDAK menghapus marker. Seluruh site tetap digambar; yang tidak
  // lolos filter hanya diredupkan, lalu peta mendekat ke yang lolos. Peta yang
  // kehilangan separuh markernya menyesatkan — orang mengira site itu hilang.
  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    const lolos = new Set(visibleSites.map(x => x.site))
    layer.clearLayers(); markersRef.current = {}
    SITES.forEach(s => {
      const redup = !lolos.has(s.site)
      const st = siteStatus(s); const color = statusColor[st]; const n = s.devices.length
      const down = s.devices.filter(d=>d.status==='down').length
      const html =
        `<div style="position:relative;width:18px;height:18px;">` +
          `<div style="position:absolute;inset:0;border-radius:50%;background:${color};box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,.5);${st==='down'?'animation:none;':''}"></div>` +
          `<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#fff;font-size:9px;font-weight:800;line-height:1;">${statusSym[st]}</div>` +
          (n>1 ? `<div style="position:absolute;left:12px;top:-8px;min-width:14px;height:14px;padding:0 3px;border-radius:7px;background:#1E293B;color:#fff;font-size:8px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 1.5px #fff;">${n}</div>` : ``) +
        `</div>`
      const m = L.marker(s.ll, {
        icon: L.divIcon({ html, className:'dev-div', iconSize:[18,18], iconAnchor:[9,9] }),
        riseOnHover:true, opacity: redup ? 0.28 : 1, zIndexOffset: redup ? 0 : 500,
      }).addTo(layer)
      m.on('click', () => setSelected(s.site))
      m.bindTooltip(`${s.site} · ${n} perangkat${down?` · ${down} down`:''}`, { direction:'top', offset:[0,-10] })
      markersRef.current[s.site] = m
    })
  }, [visibleSites])

  // Filter & pencarian TIDAK menghapus marker; peta hanya menyesuaikan
  // pandangannya ke site yang lolos. Zoom dibatasi agar konteks sekitarnya
  // tetap terlihat, dan dikembalikan ke tampilan nasional saat filter dilepas.
  useEffect(() => {
    const map = mapRef.current
    if (!map || selected) return
    const aktif = filter !== 'all' || q.length > 0
    if (!aktif) { map.flyTo([-2.4, 118], 5, { duration: 0.5 }); return }
    if (!visibleSites.length) return
    const b = L.latLngBounds(visibleSites.map(s => s.ll))
    map.flyToBounds(b, { padding: [60, 60], maxZoom: 8, duration: 0.6 })
  }, [filter, q, visibleSites, selected])

  // Fokus ke site terpilih.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selected) return
    const s = SITES.find(x => x.site === selected)
    if (s) { map.flyTo(s.ll, Math.max(map.getZoom(), 7), { duration:0.6 }); markersRef.current[selected]?.openTooltip() }
  }, [selected])

  const centerMap = () => { mapRef.current?.flyTo([-2.4,118], 5, { duration:0.6 }); setSelected(null) }

  const online = counts.up || 0
  const downCount = counts.down || 0

  // Live Alert — GLOBAL: tidak ikut filter maupun pencarian, dan tidak terbatas
  // pada site yang sedang dipilih. Satu probe agent yang terputus diringkas
  // menjadi satu baris, bukan satu baris per perangkat di belakangnya.
  const liveAlerts = useMemo(() => {
    const out = []
    const agentSites = new Set()
    for (const d of allDevices) {
      if (!isLiveAlert(d)) continue
      const isAgent = d.reason === 'agent_offline' || d.reason === 'agent_error'
        || d.reason === 'telegraf_not_running'
      if (isAgent) {
        if (agentSites.has(d.site)) continue      // satu alert per agent/site
        agentSites.add(d.site)
        const n = allDevices.filter(x => x.site === d.site && isLiveAlert(x) && x.reason === d.reason).length
        out.push({ ...d, grouped: n })
      } else out.push({ ...d, grouped: 1 })
    }
    return out
  }, [allDevices])

  // Perangkat Bermasalah — juga tidak ikut filter; diurut yang terparah dulu
  // supaya perangkat Down tidak pernah tersembunyi di balik batas 6 baris.
  const troubled = useMemo(
    () => allDevices.filter(d => d.status !== 'up')
      .sort((a, b) => (severityRank[a.status] - severityRank[b.status]) || a.id.localeCompare(b.id)),
    [allDevices])

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'calc(100vh - var(--topbar-h) - 44px)', gap:0 }}>
      <div className="page-hdr" style={{ marginBottom:12, display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">IT Device Map</h1>
          <div className="page-sub">
            Lokasi & status perangkat IT lintas site · {online}/{totalDevices} up · {SITES.length} site
            {downCount > 0 && <span style={{ color:'var(--down)', fontWeight:600 }}> · ✕ {downCount} down</span>}
          </div>
        </div>
        {/* Filter dipindah ke header panel Site & Perangkat — cakupannya memang
            hanya panel itu, dan posisi di sini membuatnya terbaca memayungi
            seluruh halaman. */}
        <button className="btn btn-sm-outline" onClick={centerMap} style={{ fontSize:11 }}><RotateCcw size={12}/> Center Map</button>
      </div>

      {/* ── Live Alert — global, tidak ikut filter, hanya severity critical ── */}
      <div className="card p-[15px] gap-0" style={{ padding:'7px 12px', marginBottom:10, display:'flex', alignItems:'center', gap:10, overflowX:'auto' }}>
        <span className="sect-lbl" style={{ flexShrink:0, display:'inline-flex', alignItems:'center', gap:5, color:'var(--down)' }}>
          <span style={{ width:7, height:7, borderRadius:'50%', background:'var(--down)' }}/> Live Alert
        </span>
        {liveAlerts.length === 0
          ? <span style={{ fontSize:11.5, color:'var(--text-300)' }}>Tidak ada alert aktif</span>
          : liveAlerts.map(a => (
              /* Hanya informasi — sengaja TIDAK dapat diklik. Yang membuka Alert
                 Center adalah daftar Perangkat Bermasalah di bawah. Karena itu
                 kursornya dibiarkan default, tanpa efek hover. */
              <div key={a.id} title={`${a.id} · ${a.site} · sejak ${a.since} lalu`}
                style={{ display:'flex', alignItems:'center', gap:6, flexShrink:0, fontSize:11,
                         background:'var(--down-dim)', border:'1px solid rgba(220,38,38,.25)', borderRadius:5, padding:'3px 9px' }}>
                <span className="mono" style={{ color:'#B91C1C', fontWeight:700 }}>{a.id}</span>
                <span style={{ color:'var(--text-300)' }}>{a.site}</span>
                <span style={{ color:'#7F1D1D' }}>· {reasonLabel(a)}</span>
                {a.grouped > 1 && <span className="badge badge-down" style={{ fontSize:8.5 }}>{a.grouped} perangkat</span>}
                <span className="mono" style={{ color:'var(--text-300)', fontSize:10 }}>{a.since}</span>
              </div>
            ))}
      </div>

      <div style={{ display:'flex', gap:12, flex:1, overflow:'hidden', minHeight:0 }}>
        {/* Map */}
        <div style={{ flex:1, position:'relative', overflow:'hidden' }}>
          <div className="card p-[15px] gap-0" style={{ height:'100%', padding:0, overflow:'hidden', position:'relative' }}>
            <div ref={mapDivRef} style={{ position:'absolute', inset:0, zIndex:0 }}/>

            {/* Legend + counts */}
            <div style={{
              position:'absolute', top:12, left:12, zIndex:1000, pointerEvents:'none',
              background:'rgba(255,255,255,0.92)', border:'1px solid var(--border-base)',
              borderRadius:'var(--radius)', padding:'10px 14px', boxShadow:'var(--shadow-md)', display:'flex', gap:16
            }}>
              {['up','warn','down'].map(k => (
                <div key={k} style={{ display:'flex', alignItems:'center', gap:6, fontSize:11.5 }}>
                  <div style={{ width:13, height:13, borderRadius:'50%', background:statusColor[k], display:'flex', alignItems:'center', justifyContent:'center', fontSize:8, fontWeight:800, color:'#fff' }}>{statusSym[k]}</div>
                  <span style={{ color:'#334155' }}>{statusLabel[k]}</span>
                </div>
              ))}
            </div>

            {/* Clock */}
            <div style={{ position:'absolute', bottom:10, left:10, zIndex:1000, pointerEvents:'none',
              fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-200)',
              background:'rgba(255,255,255,0.9)', border:'1px solid var(--border-base)', borderRadius:6, padding:'3px 8px' }}>
              {ts.toLocaleTimeString('id-ID')} WIB
            </div>
          </div>
        </div>

        {/* Right panel */}
        <div style={{ width:290, display:'flex', flexDirection:'column', gap:10, overflow:'hidden' }}>
          {/* Selected site detail */}
          {sel && (
            <div className="card p-[15px] gap-0" style={{ flexShrink:0, padding:14 }}>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10 }}>
                <div>
                  <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                    <MapPin size={13} style={{ color:'var(--cyan)' }}/>
                    <span style={{ fontSize:13.5, fontWeight:700, color:'var(--text-100)' }}>{sel.site}</span>
                  </div>
                  <div style={{ fontSize:11, color:'var(--text-300)', marginTop:2, paddingLeft:19 }}>{sel.region} · {sel.devices.length} perangkat</div>
                </div>
                <span className={`badge ${statusBadge[siteStatus(sel)]}`}>{statusLabel[siteStatus(sel)]}</span>
              </div>
              <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                {sel.devices.map(d => (
                  <div key={d.id} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:6, padding:'8px 10px' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:7 }}>
                      <span style={{ width:8, height:8, borderRadius:'50%', background:panelColor[d.status], flexShrink:0 }}/>
                      <span className="mono" style={{ fontSize:11.5, color:'var(--cyan)', fontWeight:600 }}>{d.id}</span>
                      <span className={`badge ${statusBadge[d.status]}`} style={{ marginLeft:'auto', fontSize:9 }}>{statusLabel[d.status]}</span>
                    </div>
                    <div style={{ fontSize:12, color:'var(--text-100)', marginTop:4, paddingLeft:15 }}>{d.name} <span style={{ color:'var(--text-300)' }}>· {d.type}</span></div>
                    <div style={{ display:'flex', gap:12, marginTop:3, paddingLeft:15, fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>
                      <span>{d.ip}</span>
                      <span>{d.status==='down' ? '⋯ tak terjangkau' : `uptime ${d.uptime}`}</span>
                      <span style={{ marginLeft:'auto' }}>{d.last}</span>
                    </div>
                    {/* Penyebab pada baris tersendiri di bawah IP — terlalu panjang
                        untuk disandingkan, dan tidak ditampilkan bila status Up. */}
                    {d.reason && (
                      <div style={{ marginTop:4, paddingLeft:15, fontSize:10.5, lineHeight:1.45,
                                    color: d.status==='down' ? 'var(--down)' : 'var(--warn)' }}>
                        {reasonLabel(d)}
                        <span style={{ color:'var(--text-300)' }}> · {d.since}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Search + site list */}
          <div className="card p-[15px] gap-0" style={{ flex:1, padding:0, overflow:'hidden', display:'flex', flexDirection:'column' }}>
            <div style={{ padding:'10px 12px 8px', borderBottom:'1px solid var(--border-dim)', flexShrink:0 }}>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:8 }}>
                <span className="sect-lbl">Site & Perangkat</span>
                <span style={{ fontSize:10.5, color:'var(--text-300)' }}>{visibleSites.length} site</span>
              </div>
              {/* Filter hanya berlaku untuk panel ini — karena itu letaknya di sini. */}
              <div style={{ display:'flex', gap:5, marginBottom:8, flexWrap:'wrap' }}>
                {[['all','Semua'],['down','Down'],['warn','Warning'],['up','Up']].map(([k,l]) => (
                  <button key={k} onClick={()=>setFilter(k)} className="btn btn-sm-outline"
                    style={{ fontSize:10.5, padding:'2px 8px',
                      ...(filter===k ? { background:'var(--cyan-dim)', borderColor:'var(--cyan)', color:'var(--cyan)' } : {}) }}>
                    {k!=='all' && <span style={{ width:7, height:7, borderRadius:'50%', background:statusColor[k], display:'inline-block', marginRight:4 }}/>}{l}
                  </button>
                ))}
              </div>
              <div style={{ position:'relative' }}>
                <Search size={13} style={{ position:'absolute', left:8, top:'50%', transform:'translateY(-50%)', color:'var(--text-300)' }}/>
                <input className="input" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari site / perangkat / IP…"
                  style={{ width:'100%', padding:'6px 8px 6px 28px', fontSize:11.5, background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:6, color:'var(--text-100)' }}/>
              </div>
            </div>
            <div style={{ overflowY:'auto', flex:1 }}>
              {visibleSites.length === 0 && (
                <div style={{ padding:'20px 14px', textAlign:'center', fontSize:12, color:'var(--text-300)' }}>Tidak ada site sesuai filter.</div>
              )}
              {visibleSites.map(s => {
                const st = siteStatus(s); const down = s.devices.filter(d=>d.status==='down').length
                return (
                  <div key={s.site} onClick={()=>setSelected(s.site===selected ? null : s.site)}
                    style={{
                      padding:'9px 12px', borderBottom:'1px solid var(--border-dim)',
                      borderLeft: st==='down' ? '3px solid var(--down)' : st==='warn' ? '3px solid var(--warn)' : '3px solid transparent',
                      cursor:'pointer', transition:'background var(--t-fast)',
                      background: selected===s.site ? 'var(--cyan-dim)' : 'transparent'
                    }}
                    onMouseEnter={e=>{ if(selected!==s.site) e.currentTarget.style.background='var(--bg-elevated)' }}
                    onMouseLeave={e=>{ if(selected!==s.site) e.currentTarget.style.background='transparent' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                      <span style={{ width:8, height:8, borderRadius:'50%', background:panelColor[st], flexShrink:0 }}/>
                      <span style={{ fontSize:12.5, color: selected===s.site?'var(--cyan)':'var(--text-100)', fontWeight:600 }}>{s.site}</span>
                      <span style={{ marginLeft:'auto', fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{s.devices.length} dev</span>
                    </div>
                    <div style={{ display:'flex', alignItems:'center', gap:6, marginTop:3, paddingLeft:16, fontSize:10.5, color:'var(--text-300)' }}>
                      <span>{s.region}</span>
                      {down > 0 && <span className="badge badge-down" style={{ fontSize:8.5, marginLeft:'auto' }}>{down} down</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom: ringkasan status + alert perangkat */}
      <div style={{ marginTop:10, display:'flex', gap:10, flexWrap:'wrap' }}>
        <div className="card p-[15px] gap-0" style={{ flex:'1 1 300px', padding:'10px 14px' }}>
          <div style={{ display:'flex', alignItems:'center', gap:14, flexWrap:'wrap' }}>
            <span className="sect-lbl" style={{ flexShrink:0, display:'inline-flex', alignItems:'center', gap:5 }}><Activity size={12}/> Ringkasan Perangkat</span>
            {['up','warn','down'].map(k => (
              <div key={k} style={{ display:'flex', alignItems:'center', gap:6, fontSize:11.5 }}>
                <span style={{ width:9, height:9, borderRadius:'50%', background:panelColor[k] }}/>
                <span style={{ color:'var(--text-300)' }}>{statusLabel[k]}</span>
                <span className="mono" style={{ color:'var(--text-100)', fontWeight:700 }}>{counts[k] || 0}</span>
              </div>
            ))}
            <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>Total {totalDevices} perangkat · {SITES.length} site</span>
          </div>
        </div>
        {/* Perangkat Bermasalah — kartu tersendiri di bawah Ringkasan, berbentuk
            tabel. Sumbernya devices non-Up (BUKAN device_alerts); klik baris
            membuka Alert Center ter-filter perangkat tersebut. */}
        <div className="card p-[15px] gap-0" style={{ flex:'1 1 560px', padding:0, overflow:'hidden' }}>
          <div style={{ padding:'10px 14px', borderBottom:'1px solid var(--border-dim)',
                        display:'flex', alignItems:'center', gap:10 }}>
            <span className="sect-lbl" style={{ display:'inline-flex', alignItems:'center', gap:5 }}>
              <Wifi size={12}/> Perangkat Bermasalah
            </span>
            <span style={{ fontSize:10.5, color:'var(--text-300)' }}>{troubled.length} perangkat</span>
            {troubled.length > 10 && (
              <button className="btn btn-sm-ghost" onClick={()=>setShowAllTroubled(v=>!v)}
                style={{ fontSize:10.5, color:'var(--cyan)', marginLeft:'auto' }}>
                {showAllTroubled ? 'Tampilkan 10 teratas' : `Lihat semua (${troubled.length})`}
              </button>
            )}
          </div>
          {troubled.length === 0
            ? <div style={{ padding:'18px 14px', fontSize:12, color:'var(--text-300)', textAlign:'center' }}>
                Semua perangkat normal.
              </div>
            : <div className="table-container"><table className="table dtable">
                <thead><tr>
                  <th style={{width:34}}>#</th><th>ID</th><th>Lokasi</th>
                  <th>Penyebab</th><th style={{width:92}}>Last seen</th><th style={{width:92}}>Status</th>
                </tr></thead>
                <tbody>
                  {troubled.slice(0, showAllTroubled ? troubled.length : 10).map((d, i) => (
                    <tr key={d.id} onClick={()=>onNavigate?.('alert-center', { device: d.id })}
                      tabIndex={0} onKeyDown={onActivateKey(()=>onNavigate?.('alert-center', { device: d.id }))}
                      aria-label={`Buka alert ${d.id} di Alert Center`}
                      style={{ cursor:'pointer', background: d.status==='down' ? 'rgba(220,38,38,.045)' : undefined }}>
                      <td style={{ color:'var(--text-300)' }}>{i+1}</td>
                      <td className="mono" style={{ color:'var(--cyan)', fontWeight:600 }}>{d.id}</td>
                      <td>{d.site}</td>
                      <td style={{ color:'var(--text-200)' }}>{reasonLabel(d)}</td>
                      <td className="mono" style={{ color:'var(--text-300)', fontSize:11 }}>{d.last}</td>
                      <td><span className={`badge ${statusBadge[d.status]}`} style={{ fontSize:9 }}>{statusLabel[d.status]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>}
        </div>
      </div>
    </div>
  )
}
