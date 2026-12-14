import { useState, useEffect, useRef } from 'react'
import { Fuel, Zap, Navigation, AlertTriangle, Clock, Layers, User, CalendarClock, MapPin } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { getSeries, Sites } from '../lib/api'
import { loadTrips, TRIP_STATUS } from '../lib/trips'
import { geofencesOf, menyimpang, isCorridor, geofenceCheck, fmtMeter, meterToPx, CUKUP_BESAR_PX } from '../lib/geofence'

// Trip yang dianggap "aktif" (mengizinkan kendaraan bergerak sesuai jadwal).
const ACTIVE_TRIP = new Set(['scheduled', 'in_transit'])
// Koordinat kota sebenarnya (lat, lng) untuk peta OpenStreetMap.
const CITY_LL = {
  'Jakarta':[-6.2088,106.8456], 'Bandung':[-6.9175,107.6191], 'Surabaya':[-7.2575,112.7521],
  'Medan':[3.5952,98.6722], 'Makassar':[-5.1477,119.4327], 'Pontianak':[-0.0263,109.3425],
  'Denpasar':[-8.6705,115.2126], 'Manado':[1.4748,124.8421], 'Bogor':[-6.5971,106.8060],
  'Bekasi':[-6.2383,106.9756], 'Semarang':[-6.9667,110.4167], 'Yogyakarta':[-7.7956,110.3695],
}
// Offset kecil & stabil supaya kendaraan di kota sama tidak menumpuk.
const jitter = (i, seed) => (((i * 7 + seed * 13) % 11) - 5) * 0.05

const statusColor = { moving:'#0DCC85', idle:'#FFB800', offline:'#FF2D55' }   // palet marker
const panelColor  = { moving:'var(--up)', idle:'var(--warn)', offline:'var(--down)' }   // token light untuk panel/daftar putih
const statusBadge = { moving:'badge-up', idle:'badge-warn', offline:'badge-down' }      // kelas badge lolos-AA
const statusLabel = { moving:'Bergerak', idle:'Idle', offline:'Offline' }
// Non-color status cue (WCAG 1.4.1) — distinct shape glyph per status.
const statusSym   = { moving:'▸', idle:'■', offline:'✕' }

const fuelColor = f => f < 20 ? 'var(--down)' : f < 40 ? 'var(--warn)' : 'var(--up)'

// ── Filter tanggal ───────────────────────────────────────────────────────────
// Menyaring trip yang digambar di peta & panel Trip menurut tanggalnya. Posisi
// kendaraan, anomali, dan geofence tetap real-time — itu kondisi saat ini,
// bukan bagian dari jadwal yang sedang dilihat.
const pad2 = (n) => String(n).padStart(2, '0')
const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const geser = (hari) => { const d = new Date(); d.setDate(d.getDate() + hari); return ymd(d) }
const fmtTgl = (s) => new Date(s + 'T00:00').toLocaleDateString('id-ID', { day:'numeric', month:'short' })
// Trip masuk rentang bila masa perjalanannya (berangkat s.d. tiba) beririsan
// dengan rentang terpilih — trip lintas tengah malam tetap terhitung.
const tripDalamRentang = (t, dari, sampai) => {
  const mulai = String(t.depart || '').slice(0, 10)
  const akhir = String(t.arrive || t.depart || '').slice(0, 10)
  if (!mulai) return false
  return mulai <= sampai && akhir >= dari
}
const PRESET_TGL = [
  { key:'today',    label:'Hari ini', range: () => [geser(0),  geser(0)] },
  { key:'tomorrow', label:'Besok',    range: () => [geser(1),  geser(1)] },
  { key:'last7',    label:'7 hari',   range: () => [geser(-6), geser(0)] },
]
// Warna rute per status trip pada peta.
const routeColor = { in_transit:'#0DCC85', scheduled:'#1E3ABA', delivered:'#94A3B8' }

// Riwayat aktivitas kendaraan — dibangkitkan deterministik dari id (prototype telemetri).
const vhash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
const HIST_EV = [['Mulai bergerak','var(--up)'],['Berhenti sejenak','var(--warn)'],['Idle','var(--warn)'],['Masuk geofence','var(--cyan)'],['Isi BBM','var(--up)'],['Ganti pengemudi','var(--cyan)']]
const HIST_TIME = ['baru saja','8m lalu','21m lalu','43m lalu','1j 05m lalu']
const historyFor = (v) => {
  const h = vhash(v.id); const cities = Object.keys(CITY_LL)
  return HIST_TIME.map((t, i) => {
    const hh = (h >> (i * 4)) & 0x7fffffff
    const [ev, col] = HIST_EV[hh % HIST_EV.length]
    return { t, ev, col, loc: cities[hh % cities.length], speed: hh % 85 }
  })
}

export default function FleetMap({ tenantId }) {
  const [selected, setSelected] = useState(null)
  const [panel, setPanel] = useState(null)   // 'riwayat' | 'perjalanan' | null
  useEffect(() => { setPanel(null) }, [selected])   // reset saat ganti kendaraan
  const [geofence, setGeofence] = useState(false)
  // Kendaraan yang sedang di luar geofence trip-nya. Diisi saat peta digambar
  // karena posisi kendaraan dihitung di sana; dipakai header & legenda.
  const [luarArea, setLuarArea] = useState([])
  const [sites, setSites] = useState([])
  // Menggambar ulang saat zoom berubah: lingkaran geofence hanya muncul di
  // zoom dekat, jadi perubahan zoom harus memicu gambar ulang.
  const [zoomTick, setZoomTick] = useState(0)
  const [ts, setTs] = useState(new Date())
  const [VEHICLES, setVEHICLES] = useState([])
  const [FUEL_EVENTS, setFUEL_EVENTS] = useState([])
  const [trips, setTrips] = useState([])
  const [dateFrom, setDateFrom] = useState(() => geser(0))
  const [dateTo, setDateTo] = useState(() => geser(0))
  useEffect(() => { const t = setInterval(()=>setTs(new Date()),1000); return ()=>clearInterval(t) }, [])
  useEffect(() => {
    let alive = true
    Promise.all([
      getSeries(tenantId, 'fleet.telemetry'),
      getSeries(tenantId, 'fleet.alerts'),
      Sites.list(tenantId).catch(() => []),
    ]).then(([telemetry, alerts, siteRows]) => {
      if (!alive) return
      setSites((siteRows ?? []).filter(x => x.active !== false))
      setVEHICLES(telemetry)
      setFUEL_EVENTS(alerts)
    })
    return () => { alive = false }
  }, [tenantId])
  useEffect(() => { setTrips(loadTrips(tenantId)) }, [tenantId])

  // ── Validasi pergerakan vs jadwal trip ──────────────────────────────────
  // Trip aktif (terjadwal / dalam perjalanan) — dicocokkan ke kendaraan by plat.
  const activeTrips = trips.filter(t => ACTIVE_TRIP.has(t.status))
  const tripByPlate = Object.fromEntries(activeTrips.map(t => [t.plate, t]))
  const activePlates = new Set(activeTrips.map(t => t.plate))
  // Anomali: kendaraan bergerak tapi tidak punya trip aktif.
  const isAnomaly = (v) => v.status === 'moving' && !activePlates.has(v.id)
  const anomalies = VEHICLES.filter(isAnomaly)

  // Trip pada rentang tanggal terpilih (trip dibatalkan tidak ditampilkan).
  const [dari, sampai] = dateFrom <= dateTo ? [dateFrom, dateTo] : [dateTo, dateFrom]
  const rangeTrips = trips
    .filter(t => t.status !== 'cancelled' && tripDalamRentang(t, dari, sampai))
    .sort((a, b) => String(a.depart).localeCompare(String(b.depart)))
  const presetAktif = PRESET_TGL.find(p => { const [a, b] = p.range(); return a === dari && b === sampai })?.key
  const labelRentang = dari === sampai ? fmtTgl(dari) : `${fmtTgl(dari)} – ${fmtTgl(sampai)}`

  const sel = selected ? VEHICLES.find(v=>v.id===selected) : null

  // ── Peta Leaflet (OpenStreetMap) ────────────────────────────────────────
  const mapDivRef = useRef(null)
  const mapRef = useRef(null)
  const layerRef = useRef(null)
  const markersRef = useRef({})
  const coordsRef = useRef({})

  // Inisialisasi peta sekali.
  useEffect(() => {
    if (mapRef.current || !mapDivRef.current) return
    const map = L.map(mapDivRef.current, { center:[-2.4,118], zoom:5, zoomControl:false, preferCanvas:true })
    L.control.zoom({ position:'topright' }).addTo(map)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom:18, attribution:'© OpenStreetMap' }).addTo(map)
    layerRef.current = L.layerGroup().addTo(map)
    map.on('zoomend', () => setZoomTick(t => t + 1))
    mapRef.current = map
    setTimeout(() => map.invalidateSize(), 150)
    return () => { map.remove(); mapRef.current = null; layerRef.current = null; markersRef.current = {} }
  }, [])

  // Gambar ulang rute trip + marker kendaraan saat data berubah.
  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    layer.clearLayers(); markersRef.current = {}
    const coords = {}

    // Rute trip pada rentang tanggal terpilih
    rangeTrips.forEach(t => {
      const a = CITY_LL[t.route_from], b = CITY_LL[t.route_to]
      if (!a || !b) return
      const c = routeColor[t.status] || '#1E3ABA'
      const selesai = t.status === 'delivered'
      L.polyline([a, b], { color:c, weight:2.5, opacity: selesai ? 0.45 : 0.6, dashArray:'6,7' }).addTo(layer)
        .bindTooltip(`${t.code} · ${t.plate} · ${t.route_from} → ${t.route_to} · ${TRIP_STATUS[t.status]?.label || t.status} · ${String(t.depart).replace('T',' ')}`)
      L.circleMarker(b, { radius:4, color:c, weight:2, fill:false }).addTo(layer)
    })

    // ── Geofence site ──────────────────────────────────────────────────────
    // Radius dibaca dari Site Master: tiap site menyalakan geofence sendiri dan
    // mengisi radiusnya, karena pool kendaraan dan kantor cabang tidak layak
    // memakai ukuran yang sama. Site yang belum menyalakannya tidak digambar —
    // lingkaran bawaan di tempat yang belum diputuskan hanya menyesatkan.
    //
    // Angka lama 35 km bukan geofence melainkan wilayah: kendaraan dianggap
    // sampai padahal masih 30 km di tol.
    //
    // Pada zoom provinsi, lingkaran 500 m lebarnya kurang dari satu piksel.
    // Karena itu site selalu digambar sebagai penanda, dan lingkarannya baru
    // muncul saat peta diperbesar. Menggambar lingkaran yang tak terlihat sama
    // saja dengan tidak menggambarnya, tetapi membuat orang mengira tidak ada.
    if (geofence) {
      const zoom = mapRef.current?.getZoom() ?? 5
      sites.forEach(st => {
        if (st.lat == null || st.lon == null) return
        if (!st.geofence || !st.geofence_radius_m) return
        const ll = [Number(st.lat), Number(st.lon)]
        const r = Number(st.geofence_radius_m)
        L.circleMarker(ll, { radius:5, color:'#1E3ABA', weight:2, fillColor:'#1E3ABA', fillOpacity:0.9 })
          .addTo(layer).bindTooltip(`${st.name} · geofence ${r} m`, { direction:'top', offset:[0,-6] })
        if (meterToPx(ll[0], r, zoom) >= CUKUP_BESAR_PX) {
          L.circle(ll, { radius:r, color:'#1E3ABA', weight:1.5, opacity:0.7,
            fillColor:'#1E3ABA', fillOpacity:0.08, dashArray:'5,5' }).addTo(layer)
        }
      })
    }

    // Marker kendaraan
    VEHICLES.forEach((v, i) => {
      const base = CITY_LL[v.city] || [-2.4,118]
      const ll = [base[0] + jitter(i,1), base[1] + jitter(i,4)]
      coords[v.id] = ll
      const color = statusColor[v.status], anom = isAnomaly(v)
      const html =
        `<div style="position:relative;width:16px;height:16px;">` +
          (anom ? `<div style="position:absolute;left:-6px;top:-6px;width:28px;height:28px;border:2px dashed #F59E0B;border-radius:50%;box-sizing:border-box;"></div>` : ``) +
          `<div style="position:absolute;inset:0;border-radius:50%;background:${color};box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,.5);${v.status==='offline'?'opacity:.6;':''}"></div>` +
          `<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#fff;font-size:8px;font-weight:800;line-height:1;">${statusSym[v.status]}</div>` +
          (anom ? `<div style="position:absolute;left:13px;top:-13px;color:#B45309;font-weight:800;font-size:12px;">⚠</div>`
                : (v.dtc ? `<div style="position:absolute;left:12px;top:-11px;color:#B45309;font-weight:800;font-size:11px;">⚠</div>` : ``)) +
        `</div>`
      const m = L.marker(ll, { icon: L.divIcon({ html, className:'veh-div', iconSize:[16,16], iconAnchor:[8,8] }), riseOnHover:true }).addTo(layer)
      m.on('click', () => setSelected(v.id))
      m.bindTooltip(`${v.id} · ${statusLabel[v.status]}${anom ? ' · ⚠ tanpa jadwal' : ''}`, { direction:'top', offset:[0,-8] })
      markersRef.current[v.id] = m
    })

    // ── Geofence trip ─────────────────────────────────────────
    // Digambar SESUDAH marker kendaraan karena perlu posisi kendaraannya: warna
    // lingkaran menyatakan kendaraan itu sedang di dalam areanya atau tidak.
    // Itulah yang dicari dispatcher saat melirik layar — bukan sekadar "ada
    // geofence", melainkan "ada yang keluar dari areanya".
    //
    // Warna dibedakan dari geofence site (biru) supaya dua hal yang berbeda
    // tidak terbaca sama: site itu tempat tetap, geofence trip hanya berlaku
    // selama perjalanan itu berjalan.
    const keluar = []
    if (geofence) {
      const zoom = mapRef.current?.getZoom() ?? 5
      activeTrips.forEach(t => geofencesOf(t).forEach(g => {
        const pos = coords[t.plate]
        const cek = geofenceCheck(pos, g)
        // Merah hanya untuk koridor yang ditinggalkan (menyimpang). Di luar area
        // lingkaran (muat/bongkar) itu wajar selama kendaraan masih di jalan.
        const diLuar = cek ? menyimpang(pos, g) : null
        const belumDiArea = cek ? !cek.inside && !diLuar : false
        const warna = diLuar ? '#DC2626' : belumDiArea ? '#64748B' : '#0D9488'
        const ket = cek == null ? 'posisi kendaraan tidak diketahui'
          : diLuar ? 'kendaraan MENYIMPANG dari koridor'
          : belumDiArea ? 'kendaraan belum / tidak di area' : 'kendaraan di dalam area'

        if (isCorridor(g)) {
          const path = (g.path || []).map(p => [Number(p[0]), Number(p[1])])
          if (path.length < 2) return
          const tip = `${t.code} · ${t.plate} · ${g.label || 'koridor rute'} · lebar ${fmtMeter(g.width_m)} · ${ket}`
          // Pita digambar seukuran lebar aslinya: tebal garis dalam piksel
          // diturunkan dari lebar meter menurut zoom, jadi yang terlihat benar
          // benar area toleransinya — bukan garis tebal yang artinya ditebak.
          const px = meterToPx(path[0][0], Number(g.width_m), zoom)
          if (px >= 3) {
            L.polyline(path, { color:warna, weight:px, opacity: diLuar ? 0.2 : 0.16,
              lineCap:'round', lineJoin:'round' }).addTo(layer).bindTooltip(tip)
          }
          L.polyline(path, { color:warna, weight:2, opacity:0.85 }).addTo(layer).bindTooltip(tip)
          if (diLuar && pos) {
            keluar.push({ code: t.code, plate: t.plate, label: g.label })
            L.polyline([pos, path[0]], { color:'#DC2626', weight:1.2, opacity:0.5, dashArray:'3,5' }).addTo(layer)
          }
          return
        }

        if (g.lat == null || !g.radius_m) return
        const c = [Number(g.lat), Number(g.lon)]
        const r = Number(g.radius_m)
        const tip = `${t.code} · ${t.plate} · ${g.label || 'geofence trip'} · ${fmtMeter(r)} · ${ket}`
        L.circleMarker(c, { radius:4, color:warna, weight:2, fillColor:'#fff', fillOpacity:1 })
          .addTo(layer).bindTooltip(tip, { direction:'top', offset:[0,-6] })
        if (meterToPx(c[0], r, zoom) >= CUKUP_BESAR_PX) {
          L.circle(c, { radius:r, color:warna, weight:1.5, opacity:0.85,
            fillColor:warna, fillOpacity: diLuar ? 0.1 : 0.07 }).addTo(layer).bindTooltip(tip)
        }
        // Garis tipis kendaraan → pusat area saat ia keluar, supaya yang
        // bermasalah bisa ditemukan tanpa mencari-cari di peta.
        if (diLuar && pos) {
          keluar.push({ code: t.code, plate: t.plate, label: g.label })
          L.polyline([pos, c], { color:'#DC2626', weight:1.2, opacity:0.5, dashArray:'3,5' }).addTo(layer)
        }
      }))
    }
    setLuarArea(keluar)
    coordsRef.current = coords
  }, [VEHICLES, trips, geofence, sites, zoomTick, dari, sampai])

  // Fokus ke kendaraan terpilih.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selected) return
    const ll = coordsRef.current[selected]
    if (ll) { map.flyTo(ll, Math.max(map.getZoom(), 8), { duration:0.6 }); markersRef.current[selected]?.openTooltip() }
  }, [selected])

  return (
    <div style={{display:'flex', flexDirection:'column', height:'calc(100vh - var(--topbar-h) - 44px)', gap:0}}>
      <div className="page-hdr" style={{marginBottom:12, display:'flex', alignItems:'flex-end', justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Fleet Live Map</h1>
          <div className="page-sub">
            Pelacakan posisi armada · {VEHICLES.filter(v=>v.status!=='offline').length}/{VEHICLES.length} online · {activeTrips.length} trip aktif · {rangeTrips.length} trip {labelRentang}
            {anomalies.length > 0 && <span style={{color:'var(--warn)', fontWeight:600}}> · ⚠ {anomalies.length} bergerak di luar jadwal</span>}
          </div>
        </div>
        <div style={{display:'flex', gap:12, alignItems:'center', flexWrap:'wrap', justifyContent:'flex-end'}}>
          {/* Filter tanggal — menyaring trip di peta & panel Trip */}
          <div role="group" aria-label="Filter tanggal trip" style={{display:'flex', alignItems:'center', gap:6, fontSize:12}}>
            <CalendarClock size={13} style={{color:'var(--text-300)'}}/>
            {PRESET_TGL.map(p => (
              <button key={p.key} type="button" className="btn btn-sm-outline" aria-pressed={presetAktif===p.key}
                onClick={() => { const [a, b] = p.range(); setDateFrom(a); setDateTo(b) }}
                style={{fontSize:11, padding:'3px 9px', ...(presetAktif===p.key ? {background:'var(--cyan-dim)', borderColor:'var(--cyan)', color:'var(--cyan)'} : {})}}>
                {p.label}
              </button>
            ))}
            <input className="input" type="date" aria-label="Dari tanggal" value={dateFrom}
              onChange={e => e.target.value && setDateFrom(e.target.value)}
              style={{fontSize:11.5, padding:'3px 6px', height:28}}/>
            <span style={{color:'var(--text-300)'}}>–</span>
            <input className="input" type="date" aria-label="Sampai tanggal" value={dateTo}
              onChange={e => e.target.value && setDateTo(e.target.value)}
              style={{fontSize:11.5, padding:'3px 6px', height:28}}/>
          </div>
          {/* Legenda hanya muncul saat geofence menyala: dua warna yang berbeda
              arti tidak boleh dibiarkan ditebak sendiri oleh operator. */}
          {geofence && (
            <div style={{display:'flex', gap:10, alignItems:'center', fontSize:11, color:'var(--text-300)'}}>
              <span><span style={{display:'inline-block',width:8,height:8,borderRadius:'50%',background:'#1E3ABA',marginRight:4}}/>Area site</span>
              <span><span style={{display:'inline-block',width:8,height:8,borderRadius:'50%',background:'#0D9488',marginRight:4}}/>Area trip · kendaraan di dalam</span>
              <span><span style={{display:'inline-block',width:8,height:8,borderRadius:'50%',background:'#64748B',marginRight:4}}/>Area tujuan · belum di area</span>
              <span><span style={{display:'inline-block',width:8,height:8,borderRadius:'50%',background:'#DC2626',marginRight:4}}/>Menyimpang dari koridor</span>
            </div>
          )}
          {geofence && luarArea.length > 0 && (
            <span style={{fontSize:12, color:'var(--down)', fontWeight:600}}
              title={luarArea.map(x => `${x.code} · ${x.plate} · ${x.label || 'geofence trip'}`).join('\n')}>
              ⚠ {luarArea.length} menyimpang dari koridor
            </span>
          )}
          <label style={{display:'flex', alignItems:'center', gap:7, cursor:'pointer', fontSize:12.5, color:'var(--text-200)'}}>
            <input type="checkbox" checked={geofence} onChange={e=>setGeofence(e.target.checked)} role="switch" className="input" />
            <Layers size={12}/> Geofence
          </label>
        </div>
      </div>

      <div style={{display:'flex', gap:12, flex:1, overflow:'hidden', minHeight:0}}>
        {/* Map */}
        <div style={{flex:1, position:'relative', overflow:'hidden'}}>
          <div className="card p-[15px] gap-0" style={{height:'100%', padding:0, overflow:'hidden', position:'relative'}}>
            {/* Peta OpenStreetMap (Leaflet) */}
            <div ref={mapDivRef} style={{position:'absolute', inset:0, zIndex:0}}/>

            {/* Map overlay: status counts */}
            <div style={{
              position:'absolute', top:12, left:12, zIndex:1000, pointerEvents:'none',
              background:'rgba(255,255,255,0.92)', border:'1px solid var(--border-base)',
              borderRadius:'var(--radius)', padding:'10px 14px', boxShadow:'var(--shadow-md)',
              display:'flex', gap:16
            }}>
              {Object.entries(statusLabel).map(([k,v])=>(
                <div key={k} style={{display:'flex', alignItems:'center', gap:6, fontSize:11.5}}>
                  <div style={{width:13,height:13,borderRadius:'50%',background:statusColor[k],display:'flex',alignItems:'center',justifyContent:'center',fontSize:8,fontWeight:800,color:'#EEF3FA'}}>{statusSym[k]}</div>
                  <span style={{color:'var(--text-200)'}}>{v}</span>
                  <span className="mono" style={{color:'var(--text-100)', fontWeight:600}}>
                    {VEHICLES.filter(v=>v.status===k).length}
                  </span>
                </div>
              ))}
            </div>

            {/* Banner peringatan anomali — pergerakan di luar jadwal */}
            {anomalies.length > 0 && (
              <div style={{
                position:'absolute', top:12, left:'50%', transform:'translateX(-50%)', maxWidth:'62%',
                background:'#FFF7E6', border:'1.5px solid var(--warn)', borderRadius:'var(--radius)',
                padding:'8px 14px', display:'flex', alignItems:'center', gap:9, boxShadow:'var(--shadow-md)',
                zIndex:1000, pointerEvents:'none'
              }}>
                <AlertTriangle size={16} style={{color:'#B45309', flexShrink:0}}/>
                <span style={{fontSize:12, color:'#7A4E00', fontWeight:600, lineHeight:1.35}}>
                  {anomalies.length} kendaraan bergerak di luar jadwal:{' '}
                  <span style={{fontFamily:'var(--font-mono)'}}>{anomalies.map(a=>a.id).join(', ')}</span>
                </span>
              </div>
            )}

            {/* Clock */}
            <div style={{position:'absolute', bottom:10, left:10, zIndex:1000, pointerEvents:'none',
              fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-200)',
              background:'rgba(255,255,255,0.9)', border:'1px solid var(--border-base)', borderRadius:6, padding:'3px 8px'}}>
              {ts.toLocaleTimeString('id-ID')} WIB
            </div>
          </div>
        </div>

        {/* Right panel: vehicle list + selected detail */}
        <div style={{width:270, display:'flex', flexDirection:'column', gap:10, overflow:'hidden'}}>
          {/* Selected vehicle detail */}
          {sel && (
            <div className="card p-[15px] gap-0" style={{flexShrink:0, padding:14}}>
              <div style={{display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12}}>
                <div>
                  <div style={{fontFamily:'var(--font-mono)', fontSize:13, fontWeight:700, color:'var(--cyan)'}}>{sel.id}</div>
                  <div style={{fontSize:11.5, color:'var(--text-300)', marginTop:2}}>{sel.driver}</div>
                </div>
                <span className={`badge ${statusBadge[sel.status]}`}>
                  {statusLabel[sel.status]}
                </span>
              </div>

              <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12}}>
                <MiniStat icon={<Navigation size={11}/>} label="Kecepatan" val={`${sel.speed} km/j`}/>
                <MiniStat icon={<Fuel size={11}/>} label="BBM" val={`${sel.fuel}%`} valColor={fuelColor(sel.fuel)}/>
                <MiniStat icon={<Zap size={11}/>} label="Mesin" val={sel.engine==='on'?'Hidup':'Mati'} valColor={sel.engine==='on'?'var(--up)':'var(--text-300)'}/>
                <MiniStat icon={<Clock size={11}/>} label="Update" val={sel.last}/>
              </div>

              <div style={{fontSize:11.5, color:'var(--text-300)', marginBottom:6}}>Lokasi</div>
              <div style={{display:'flex', alignItems:'center', gap:5, fontSize:12.5, color:'var(--text-100)', marginBottom:10}}>
                <MapPin size={12} style={{color:'var(--cyan)'}}/>
                {sel.city}
              </div>

              {/* Status jadwal trip */}
              {isAnomaly(sel) ? (
                <div style={{background:'var(--warn-dim)', border:'1px solid rgba(255,184,0,.25)', borderRadius:5, padding:'8px 10px', display:'flex', alignItems:'flex-start', gap:7, fontSize:11.5, marginBottom:10}}>
                  <AlertTriangle size={12} style={{color:'var(--warn)', flexShrink:0, marginTop:1}}/>
                  <span style={{color:'var(--warn)'}}>Anomali — bergerak tanpa jadwal trip aktif. Perlu verifikasi operator.</span>
                </div>
              ) : tripByPlate[sel.id] ? (
                <div style={{background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:5, padding:'8px 10px', marginBottom:10}}>
                  <div style={{display:'flex', alignItems:'center', gap:6, marginBottom:4}}>
                    <CalendarClock size={12} style={{color:'var(--up)'}}/>
                    <span style={{fontSize:11, color:'var(--text-300)'}}>Trip aktif</span>
                    <span className={`badge ${TRIP_STATUS[tripByPlate[sel.id].status]?.cls||''}`} style={{marginLeft:'auto', fontSize:9}}>{TRIP_STATUS[tripByPlate[sel.id].status]?.label}</span>
                  </div>
                  <div style={{fontSize:12, color:'var(--text-100)'}}>{tripByPlate[sel.id].route_from} → {tripByPlate[sel.id].route_to}</div>
                </div>
              ) : null}

              {sel.dtc && (
                <div style={{background:'var(--warn-dim)', border:'1px solid rgba(255,184,0,.2)', borderRadius:5, padding:'8px 10px', display:'flex', alignItems:'center', gap:7, fontSize:11.5}}>
                  <AlertTriangle size={12} style={{color:'var(--warn)', flexShrink:0}}/>
                  <span style={{color:'var(--warn)'}}>DTC: {sel.dtc} — Cek mesin</span>
                </div>
              )}

              <div style={{marginTop:10, display:'flex', gap:7}}>
                <button className="btn btn-sm-outline" onClick={()=>setPanel(p=>p==='riwayat'?null:'riwayat')} aria-pressed={panel==='riwayat'}
                  style={{flex:1,justifyContent:'center',fontSize:11, ...(panel==='riwayat'?{background:'var(--cyan-dim)', borderColor:'var(--cyan)', color:'var(--cyan)'}:{})}}>Riwayat</button>
                <button className="btn btn-sm-outline" onClick={()=>setPanel(p=>p==='perjalanan'?null:'perjalanan')} aria-pressed={panel==='perjalanan'}
                  style={{flex:1,justifyContent:'center',fontSize:11, ...(panel==='perjalanan'?{background:'var(--cyan-dim)', borderColor:'var(--cyan)', color:'var(--cyan)'}:{})}}>Perjalanan</button>
              </div>

              {/* Panel Riwayat — log aktivitas telemetri terkini */}
              {panel==='riwayat' && (
                <div style={{marginTop:10, borderTop:'1px solid var(--border-dim)', paddingTop:10}}>
                  <div style={{fontSize:10.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.06em', marginBottom:8}}>Riwayat Aktivitas</div>
                  {historyFor(sel).map((e,i)=>(
                    <div key={i} style={{display:'flex', alignItems:'flex-start', gap:8, padding:'5px 0', borderBottom:'1px solid var(--border-dim)'}}>
                      <span style={{width:7, height:7, borderRadius:'50%', background:e.col, flexShrink:0, marginTop:4}}/>
                      <div style={{flex:1}}>
                        <div style={{fontSize:12, color:'var(--text-100)'}}>{e.ev} <span style={{color:'var(--text-300)'}}>· {e.loc}</span></div>
                        <div style={{fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)'}}>{e.t} · {e.speed} km/j</div>
                      </div>
                    </div>
                  ))}
                  <div style={{fontSize:10, color:'var(--text-300)', fontStyle:'italic', paddingTop:8}}>Ringkasan aktivitas terkini dari telemetri GPS/telematics.</div>
                </div>
              )}

              {/* Panel Perjalanan — detail trip aktif kendaraan */}
              {panel==='perjalanan' && (
                <div style={{marginTop:10, borderTop:'1px solid var(--border-dim)', paddingTop:10}}>
                  <div style={{fontSize:10.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.06em', marginBottom:8}}>Perjalanan</div>
                  {tripByPlate[sel.id] ? (() => {
                    const trip = tripByPlate[sel.id]
                    const route = [trip.route_from, ...(trip.waypoints||[]), trip.route_to].filter(Boolean).join(' → ')
                    const rows = [
                      ['Berangkat', trip.depart ? String(trip.depart).replace('T',' ') : '—'],
                      ['Tiba (est)', trip.arrive ? String(trip.arrive).replace('T',' ') : '—'],
                      ['Driver', trip.driver || sel.driver || '—'],
                      ...(trip.budget!=null ? [['Budget', 'Rp '+Number(trip.budget).toLocaleString('id-ID')]] : []),
                    ]
                    return (
                      <div>
                        <div style={{display:'flex', alignItems:'center', gap:6, marginBottom:6}}>
                          <span className={`badge ${TRIP_STATUS[trip.status]?.cls||''}`} style={{fontSize:9}}>{TRIP_STATUS[trip.status]?.label}</span>
                          {trip.dist_km!=null && <span style={{marginLeft:'auto', fontSize:11, fontFamily:'var(--font-mono)', color:'var(--text-300)'}}>{trip.dist_km} km{trip.waypoints?.length?` · ${trip.waypoints.length} singgah`:''}</span>}
                        </div>
                        <div style={{fontSize:12, color:'var(--text-100)', marginBottom:8, lineHeight:1.5}}><MapPin size={11} style={{color:'var(--cyan)', verticalAlign:'middle', marginRight:3}}/>{route}</div>
                        {rows.map(([l,v])=>(
                          <div key={l} style={{display:'flex', justifyContent:'space-between', padding:'3px 0', fontSize:11.5}}>
                            <span style={{color:'var(--text-300)'}}>{l}</span>
                            <span style={{color:'var(--text-200)', fontFamily:'var(--font-mono)'}}>{v}</span>
                          </div>
                        ))}
                      </div>
                    )
                  })() : (
                    <div style={{fontSize:12, color:'var(--text-300)', padding:'6px 0'}}>
                      {isAnomaly(sel) ? '⚠ Bergerak tanpa trip terjadwal — perlu verifikasi operator.' : 'Tidak ada trip aktif untuk kendaraan ini.'}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Vehicle list */}
          <div className="card p-[15px] gap-0" style={{flex:1, padding:0, overflow:'hidden', display:'flex', flexDirection:'column'}}>
            <div style={{padding:'10px 14px 8px', borderBottom:'1px solid var(--border-dim)', flexShrink:0}}>
              <span className="sect-lbl">Daftar Kendaraan</span>
            </div>
            <div style={{overflowY:'auto', flex:1}}>
              {VEHICLES.map(v=>(
                <div key={v.id}
                  onClick={()=>setSelected(v.id===selected?null:v.id)}
                  style={{
                    padding:'9px 14px', borderBottom:'1px solid var(--border-dim)',
                    borderLeft: isAnomaly(v) ? '3px solid var(--warn)' : '3px solid transparent',
                    cursor:'pointer', transition:'background var(--t-fast)',
                    background: selected===v.id ? 'var(--cyan-dim)' : isAnomaly(v) ? 'var(--warn-dim)' : 'transparent'
                  }}
                  onMouseEnter={e=>{ if(selected!==v.id) e.currentTarget.style.background='var(--bg-elevated)' }}
                  onMouseLeave={e=>{ if(selected!==v.id) e.currentTarget.style.background = isAnomaly(v) ? 'var(--warn-dim)' : 'transparent' }}
                >
                  <div style={{display:'flex', alignItems:'center', gap:8}}>
                    <div style={{width:7, height:7, borderRadius:'50%', background:panelColor[v.status], flexShrink:0}}/>
                    <span className="mono" style={{fontSize:11.5, color: selected===v.id?'var(--cyan)':'var(--text-100)', fontWeight:600}}>{v.id}</span>
                    <span style={{marginLeft:'auto', fontSize:10.5, color:'var(--text-300)'}}>{v.last}</span>
                  </div>
                  <div style={{display:'flex', alignItems:'center', gap:8, marginTop:4, paddingLeft:15}}>
                    <span style={{fontSize:11, color:'var(--text-300)'}}>{v.city}</span>
                    <span style={{marginLeft:'auto', fontFamily:'var(--font-mono)', fontSize:11,
                      color: v.speed>0 ? 'var(--text-200)' : 'var(--text-300)'}}>
                      {v.speed>0 ? `${v.speed} km/j` : statusLabel[v.status]}
                    </span>
                    {v.dtc && <AlertTriangle size={10} style={{color:'var(--warn)'}}/>}
                  </div>
                  {/* Driver yang bertugas — ditonjolkan saat kendaraan sedang dipakai */}
                  <div style={{display:'flex', alignItems:'center', gap:5, marginTop:3, paddingLeft:15}}>
                    <User size={10} style={{color: v.status==='moving' ? 'var(--up)' : 'var(--text-300)', flexShrink:0}}/>
                    <span style={{fontSize:11, color: v.status==='moving' ? 'var(--text-100)' : 'var(--text-300)', fontWeight: v.status==='moving'?500:400}}>
                      {v.driver || '—'}
                    </span>
                    {v.status==='moving' && <span style={{fontSize:9, color:'var(--up)', fontWeight:700, letterSpacing:'.04em'}}>• BERTUGAS</span>}
                  </div>
                  {/* Status jadwal: anomali (tanpa jadwal) atau rute trip aktif */}
                  {isAnomaly(v) ? (
                    <div style={{marginTop:4, paddingLeft:15}}>
                      <span className="badge badge-warn" style={{fontSize:9}}>
                        <AlertTriangle size={9} style={{marginRight:3, verticalAlign:'middle'}}/>Bergerak tanpa jadwal
                      </span>
                    </div>
                  ) : tripByPlate[v.id] ? (
                    <div style={{display:'flex', alignItems:'center', gap:5, marginTop:4, paddingLeft:15, fontSize:10, color:'var(--text-300)'}}>
                      <CalendarClock size={10} style={{color:'var(--up)', flexShrink:0}}/>
                      <span>{tripByPlate[v.id].route_from}→{tripByPlate[v.id].route_to}</span>
                      <span className={`badge ${TRIP_STATUS[tripByPlate[v.id].status]?.cls||''}`} style={{fontSize:8}}>{TRIP_STATUS[tripByPlate[v.id].status]?.label}</span>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom: Trip terjadwal + Fuel/DTC alerts */}
      <div style={{marginTop:10, display:'flex', gap:10, flexWrap:'wrap'}}>
        {/* Trip pada rentang tanggal terpilih */}
        <div className="card p-[15px] gap-0" style={{flex:'1 1 340px', padding:'10px 14px', maxHeight:120, overflowY:'auto'}}>
          <div style={{display:'flex', alignItems:'center', gap:10, flexWrap:'wrap'}}>
            <span className="sect-lbl" style={{flexShrink:0, display:'inline-flex', alignItems:'center', gap:5}}>
              <CalendarClock size={12}/> Trip {labelRentang} ({rangeTrips.length})
            </span>
            {rangeTrips.length===0 && <span style={{fontSize:11.5, color:'var(--text-300)'}}>Tidak ada trip pada tanggal ini.</span>}
            {rangeTrips.map((t,i)=>{
              const moving = ACTIVE_TRIP.has(t.status) && VEHICLES.find(v=>v.id===t.plate)?.status === 'moving'
              return (
                <div key={t.id||t.code||i} title={`${t.code} · berangkat ${String(t.depart).replace('T',' ')}${moving ? ' · kendaraan sedang bergerak' : ''}`}
                  style={{display:'flex', alignItems:'center', gap:6, fontSize:11, background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:5, padding:'4px 8px'}}>
                  <span style={{width:6,height:6,borderRadius:'50%',background: moving ? 'var(--up)' : 'var(--text-300)'}}/>
                  {dari !== sampai && <span className="mono" style={{color:'var(--text-300)', fontSize:10}}>{fmtTgl(String(t.depart).slice(0,10))}</span>}
                  <span className="mono" style={{color:'var(--cyan)'}}>{t.plate}</span>
                  <span style={{color:'var(--text-200)'}}>{t.route_from}→{t.route_to}</span>
                  <span className={`badge ${TRIP_STATUS[t.status]?.cls||''}`} style={{fontSize:8.5}}>{TRIP_STATUS[t.status]?.label}</span>
                </div>
              )
            })}
          </div>
        </div>
        <div className="card p-[15px] gap-0" style={{flex:'1 1 340px', padding:'10px 14px'}}>
          <div style={{display:'flex', alignItems:'center', gap:10, flexWrap:'wrap'}}>
            <span className="sect-lbl" style={{flexShrink:0}}>Alert Armada Terkini</span>
            {FUEL_EVENTS.map((e,i)=>(
              <div key={i} style={{display:'flex', alignItems:'center', gap:7, fontSize:11.5}}>
                <span className="mono" style={{color:'var(--text-300)', fontSize:10}}>{e.ts}</span>
                <span className={`dot ${e.sev}`}/>
                <span className="mono" style={{color:'var(--text-300)', fontSize:10}}>{e.id}</span>
                <span style={{color:'var(--text-200)'}}>{e.msg}</span>
                {i < FUEL_EVENTS.length-1 && <span style={{color:'var(--border-bright)'}}>·</span>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function MiniStat({ icon, label, val, valColor }) {
  return (
    <div style={{background:'var(--bg-overlay)', borderRadius:5, padding:'7px 10px', border:'1px solid var(--border-dim)'}}>
      <div style={{display:'flex', alignItems:'center', gap:4, fontSize:10, color:'var(--text-300)', marginBottom:4}}>
        {icon}{label}
      </div>
      <div className="mono" style={{fontSize:12.5, fontWeight:600, color: valColor || 'var(--text-100)'}}>
        {val}
      </div>
    </div>
  )
}
