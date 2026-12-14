import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { geofencesOf, isCircle, isCorridor, geofenceCheck, menyimpang, fmtMeter } from '../lib/geofence'

// ============================================================================
// Tab Geofence di panel Detail Trip.
//
// Satu trip boleh punya beberapa geofence (mis. area muat, koridor rute, area
// bongkar). Tab ini menampilkan semuanya: satu peta berisi rute, setiap area,
// dan posisi kendaraan, lalu daftar area dengan status masing-masing. Klik
// baris daftar untuk memusatkan peta ke area itu.
//
// Status hanya dinilai selama trip Dalam Perjalanan. Sebelum berangkat area
// belum berlaku, sesudah tiba area tidak lagi dipantau.
//
// Prototype: posisi kendaraan disimulasikan dari kode trip terhadap geofence
// pertama (sebagian besar di dalam, sebagian di luar) supaya kedua keadaan
// bisa dilihat. Di produksi posisi diambil dari bacaan GPS terakhir.
// ============================================================================

const M_PER_DEG = 111320
const geser = ([lat, lon], dUtara, dTimur) =>
  [lat + dUtara / M_PER_DEG, lon + dTimur / (M_PER_DEG * Math.cos(lat * Math.PI / 180))]

function hash(s) {
  let n = 0
  for (const ch of String(s)) n = (n * 31 + ch.charCodeAt(0)) >>> 0
  return n
}

/** Arah tegak lurus sebuah ruas, dalam satuan [utara, timur] yang sudah dinormalkan. */
function normal(a, b) {
  const dy = b[0] - a[0], dx = (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180)
  const len = Math.hypot(dx, dy) || 1
  return [dx / len, -dy / len]
}

/** Posisi kendaraan simulasi, deterministik per trip, terhadap satu geofence acuan. */
function posisiSimulasi(trip, g) {
  const n = hash(trip.code || trip.id || trip.plate)
  const keluar = n % 4 === 0                      // ±1 dari 4 trip berjalan sedang di luar area
  if (isCircle(g)) {
    const c = [Number(g.lat), Number(g.lon)]
    const r = Number(g.radius_m)
    const sudut = (n % 360) * Math.PI / 180
    const jarak = keluar ? r + Math.max(300, r * 0.8) : r * 0.45
    return geser(c, Math.cos(sudut) * jarak, Math.sin(sudut) * jarak)
  }
  if (isCorridor(g) && g.path?.length >= 2) {
    const path = g.path.map(p => [Number(p[0]), Number(p[1])])
    const i = n % (path.length - 1)
    const t = 0.25 + ((n >>> 3) % 50) / 100         // 25–75% sepanjang ruas
    const a = path[i], b = path[i + 1]
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    const [nu, nt] = normal(a, b)
    const setengah = Number(g.width_m) / 2
    const off = keluar ? setengah + 1500 : setengah * 0.35
    return geser(p, nu * off, nt * off)
  }
  return null
}

const KET_TIDAK_DIPANTAU = {
  scheduled: 'Belum berlaku — area mulai dipantau saat trip Dalam Perjalanan.',
  delivered: 'Trip sudah selesai — area tidak lagi dipantau.',
  cancelled: 'Trip dibatalkan — area tidak dipantau.',
}

const bentukLabel = g => isCorridor(g)
  ? `Koridor rute · lebar ${fmtMeter(g.width_m)} · ${g.path?.length || 0} titik`
  : `Lingkaran · radius ${fmtMeter(g.radius_m)}`

const namaArea = (g, i) => g.label || (isCorridor(g) ? `Koridor ${i + 1}` : `Area ${i + 1}`)

export default function TripGeofenceTab({ trip }) {
  const daftar = geofencesOf(trip)
  const mapDiv = useRef(null)
  const mapRef = useRef(null)
  const bentukRef = useRef([])                      // layer per geofence, untuk fokus & sorot
  const [pilih, setPilih] = useState(null)

  const dipantau = trip.status === 'in_transit'
  const pos = dipantau && daftar.length ? posisiSimulasi(trip, daftar[0]) : null
  const cek = daftar.map(g => (pos ? geofenceCheck(pos, g) : null))
  // Merah hanya untuk koridor yang ditinggalkan. Di luar area lingkaran
  // (muat/bongkar) wajar selama kendaraan masih di jalan — aturan sama dengan Live Map.
  const salah = daftar.map(g => (pos ? menyimpang(pos, g) : false))
  const jmlMenyimpang = salah.filter(Boolean).length
  const didalam = daftar.filter((_, i) => cek[i]?.inside)
  const warnaOf = i => !dipantau ? '#64748B' : salah[i] ? '#DC2626' : cek[i]?.inside ? '#0D9488' : '#64748B'

  useEffect(() => { setPilih(null) }, [trip.id])

  // ── Peta ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!daftar.length || !mapDiv.current) return
    const g0 = daftar[0]
    // Pandangan awal wajib ada sebelum batas lingkaran bisa dihitung.
    const awal = isCircle(g0) ? [Number(g0.lat), Number(g0.lon)] : g0.path?.[0]?.map(Number) || [-6.2, 106.85]
    const map = L.map(mapDiv.current, { zoomControl: false, attributionControl: false, scrollWheelZoom: false })
      .setView(awal, 12)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(map)
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    mapRef.current = map

    const semua = []
    const stops = (trip.stops || []).filter(s => s.lat != null && s.lng != null).map(s => [s.lat, s.lng])
    if (stops.length >= 2) {
      semua.push(L.polyline(stops, { color: '#1E3ABA', weight: 2, opacity: 0.6, dashArray: '6,6' }).addTo(map))
    }

    bentukRef.current = daftar.map((g, i) => {
      const warna = warnaOf(i)
      const grup = L.featureGroup().addTo(map)
      const tip = `${i + 1}. ${namaArea(g, i)}`
      if (isCircle(g)) {
        const c = [Number(g.lat), Number(g.lon)]
        L.circle(c, { radius: Number(g.radius_m), color: warna, weight: 2, fillColor: warna, fillOpacity: 0.12 })
          .addTo(grup).bindTooltip(tip)
        L.marker(c, { icon: L.divIcon({ className: '', iconSize: [18, 18], iconAnchor: [9, 9],
          html: `<div style="width:18px;height:18px;border-radius:50%;background:#fff;border:2px solid ${warna};color:${warna};font:700 10px/14px sans-serif;text-align:center">${i + 1}</div>` }) })
          .addTo(grup).bindTooltip(tip)
      } else if (isCorridor(g) && g.path?.length >= 2) {
        const path = g.path.map(p => [Number(p[0]), Number(p[1])])
        // Pita koridor: tiap ruas digambar sebagai persegi selebar koridor
        // ditambah lingkaran di sambungan, jadi lebarnya nyata dalam meter.
        const half = Number(g.width_m) / 2
        for (let k = 0; k < path.length - 1; k++) {
          const a = path[k], b = path[k + 1]
          const [nu, nt] = normal(a, b)
          L.polygon([geser(a, nu * half, nt * half), geser(b, nu * half, nt * half),
            geser(b, -nu * half, -nt * half), geser(a, -nu * half, -nt * half)],
          { stroke: false, fillColor: warna, fillOpacity: 0.16 }).addTo(grup)
        }
        path.forEach(p => L.circle(p, { radius: half, stroke: false, fillColor: warna, fillOpacity: 0.16 }).addTo(grup))
        L.polyline(path, { color: warna, weight: 2, opacity: 0.9 }).addTo(grup).bindTooltip(tip)
        const mid = path[Math.floor((path.length - 1) / 2)]
        L.marker(mid, { icon: L.divIcon({ className: '', iconSize: [18, 18], iconAnchor: [9, 9],
          html: `<div style="width:18px;height:18px;border-radius:50%;background:#fff;border:2px solid ${warna};color:${warna};font:700 10px/14px sans-serif;text-align:center">${i + 1}</div>` }) })
          .addTo(grup).bindTooltip(tip)
      }
      semua.push(grup)
      return grup
    })

    if (pos) {
      const w = jmlMenyimpang ? '#DC2626' : '#0D9488'
      const icon = L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8],
        html: `<div style="width:16px;height:16px;border-radius:50%;background:${w};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>` })
      semua.push(L.marker(pos, { icon, zIndexOffset: 1000 }).addTo(map).bindTooltip(`${trip.plate} · posisi terakhir`))
    }

    const fitSemua = () => {
      map.invalidateSize()
      const b = L.featureGroup(semua).getBounds()
      if (b.isValid()) map.fitBounds(b, { padding: [20, 20], maxZoom: 15 })
    }
    fitSemua()
    // Panel detail masuk dengan animasi geser; ukuran peta baru benar sesudahnya.
    const t = setTimeout(fitSemua, 260)
    return () => { clearTimeout(t); map.remove(); mapRef.current = null; bentukRef.current = [] }
  }, [trip.id, trip.status, JSON.stringify(daftar)])

  // Fokus ke area terpilih; klik lagi baris yang sama untuk kembali ke semua area.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    bentukRef.current.forEach((grup, i) => grup.eachLayer(l => l.setStyle?.({
      opacity: pilih == null || pilih === i ? 0.9 : 0.25,
      fillOpacity: pilih == null || pilih === i ? 0.16 : 0.05,
    })))
    const target = pilih == null ? L.featureGroup(bentukRef.current) : bentukRef.current[pilih]
    const b = target?.getBounds?.()
    if (b?.isValid()) map.fitBounds(b, { padding: [20, 20], maxZoom: 15 })
  }, [pilih])

  if (!daftar.length) {
    return (
      <div style={{ padding: '28px 8px', textAlign: 'center', fontSize: 12, color: 'var(--text-300)', lineHeight: 1.6 }}>
        Trip ini tidak memakai geofence.
      </div>
    )
  }

  return (
    <div>
      {/* Ringkasan satu kalimat — yang dicari saat membuka tab ini. */}
      <div style={{ padding: '9px 11px', borderRadius: 'var(--radius)', marginBottom: 10, fontSize: 11.5, lineHeight: 1.55,
        background: 'var(--bg-overlay)', border: `1px solid ${dipantau && jmlMenyimpang ? 'var(--down)' : 'var(--border-dim)'}`,
        color: dipantau && jmlMenyimpang ? 'var(--down)' : 'var(--text-200)' }}>
        {!dipantau
          ? (KET_TIDAK_DIPANTAU[trip.status] || 'Area tidak dipantau pada status ini.')
          : jmlMenyimpang
            ? <>Kendaraan <b>menyimpang dari {jmlMenyimpang > 1 ? `${jmlMenyimpang} koridor` : 'koridor'}</b> trip ini.</>
            : <>Tidak ada penyimpangan.{didalam.length
                ? <> Kendaraan sedang di: {didalam.map((g) => namaArea(g, daftar.indexOf(g))).join(', ')}.</>
                : ' Kendaraan belum berada di area mana pun.'}</>}
      </div>

      <div ref={mapDiv} style={{ height: 240, borderRadius: 'var(--radius)', overflow: 'hidden',
        border: '1px solid var(--border-dim)', background: 'var(--bg-overlay)', position: 'relative', zIndex: 0 }}/>
      {dipantau && (
        <div style={{ fontSize: 10, color: 'var(--text-300)', marginTop: 5 }}>
          Titik bulat penuh = posisi kendaraan. Di prototype posisinya masih simulasi.
        </div>
      )}

      <div className="sect-lbl" style={{ marginTop: 14, marginBottom: 6 }}>Daftar geofence</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {daftar.map((g, i) => {
          const c = cek[i]
          const luar = c && !c.inside
          const merah = salah[i]
          const aktif = pilih === i
          return (
            <button key={i} type="button" onClick={() => setPilih(aktif ? null : i)} aria-pressed={aktif}
              style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '9px 11px', textAlign: 'left',
                font: 'inherit', cursor: 'pointer', borderRadius: 'var(--radius)',
                background: aktif ? 'var(--bg-overlay)' : 'var(--bg-surface)',
                border: `1px solid ${aktif ? 'var(--cyan)' : 'var(--border-base)'}` }}>
              <span style={{ width: 20, height: 20, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center',
                fontSize: 10.5, fontWeight: 700, border: `2px solid ${warnaOf(i)}`, color: warnaOf(i) }}>{i + 1}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 12.5, color: 'var(--text-100)', fontWeight: 600 }}>{namaArea(g, i)}</span>
                <span style={{ display: 'block', fontSize: 11, color: 'var(--text-300)', marginTop: 1 }}>{bentukLabel(g)}</span>
                {dipantau && c && (
                  <span style={{ display: 'block', fontSize: 11, marginTop: 3, color: merah ? 'var(--down)' : 'var(--text-200)' }}>
                    {merah
                      ? `Menyimpang · ${fmtMeter(c.jarak - c.batas)} di luar koridor`
                      : luar
                        ? `Belum di area · ${fmtMeter(c.jarak - c.batas)} dari batas`
                        : `Di dalam area · ${fmtMeter(c.batas - c.jarak)} dari batas`}
                  </span>
                )}
              </span>
              {dipantau
                ? <span className={`badge ${merah ? 'badge-critical' : luar ? '' : 'badge-up'}`} style={{ fontSize: 9.5 }}>
                    {merah ? 'menyimpang' : luar ? 'di luar' : 'di dalam'}
                  </span>
                : <span className="badge" style={{ fontSize: 9.5 }}>tidak dipantau</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
