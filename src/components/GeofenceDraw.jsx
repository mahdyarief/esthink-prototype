// ============================================================================
// Penggambar geofence di atas peta.
//
// Estrada meminta geofence trip digambar langsung di peta, bukan diketik
// koordinatnya — orang operasional tahu "gudang sebelah mana", bukan
// "-6.1751, 106.8272". Jadi yang dipakai adalah gerakan menggambar: klik
// menaruh titik pusat, geser menentukan radius, klik kedua mengunci.
//
// Bentuknya LINGKARAN, bukan poligon: geofence trip dievaluasi dengan satu
// perbandingan jarak ke titik pusat, sehingga ringan dijalankan tiap kali posisi
// kendaraan masuk dan tidak bergantung urutan titik. Poligon menyusul bila nanti
// ada area yang benar-benar tidak bulat (mis. kawasan pelabuhan).
//
// Angka radius tetap bisa diketik: hasil gambar tangan jarang bulat, sementara
// kesepakatan dengan pelanggan biasanya menyebut angka ("radius 500 m").
// ============================================================================
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { X, MapPin, Trash2, Check, Circle as CircleIcon, Route } from 'lucide-react'
import { useFocusTrap } from '../lib/a11y'
import {
  CIRCLE_MIN_M, CIRCLE_MAX_M, CIRCLE_DEFAULT_M,
  CORRIDOR_MIN_M, CORRIDOR_MAX_M, CORRIDOR_DEFAULT_M,
  isCorridor, fmtMeter, meterToPx, geofenceLabel,
} from '../lib/geofence'

const RADIUS_MIN_M = CIRCLE_MIN_M
const RADIUS_MAX_M = CIRCLE_MAX_M
const RADIUS_DEFAULT_M = CIRCLE_DEFAULT_M

export const fmtRadius = fmtMeter
export { geofenceLabel }

export default function GeofenceDraw({ value, title = 'Gambar Geofence', hint, sites = [], route = [], onSave, onClose }) {
  const ref = useFocusTrap(onClose)
  const mapDiv = useRef(null)
  const mapRef = useRef(null)
  const shapeRef = useRef(null)
  const [center, setCenter] = useState(value?.lat != null ? [Number(value.lat), Number(value.lon)] : null)
  const [radius, setRadius] = useState(Number(value?.radius_m) || RADIUS_DEFAULT_M)
  const [label, setLabel] = useState(value?.label || '')
  // 'pusat' = menunggu klik titik pusat · 'radius' = mengikuti gerak kursor · 'selesai'
  const [phase, setPhase] = useState(value?.lat != null ? 'selesai' : 'pusat')
  // Bentuk area. Koridor baru bisa dipilih kalau rutenya sudah ada — pita
  // tanpa jalur tidak punya bentuk apa pun.
  const jalur = (route || []).filter(r => r?.lat != null && r?.lng != null).map(r => [Number(r.lat), Number(r.lng)])
  const [bentuk, setBentuk] = useState(isCorridor(value) ? 'corridor' : 'circle')
  const [lebar, setLebar] = useState(Number(value?.width_m) || CORRIDOR_DEFAULT_M)
  const [zoomTick, setZoomTick] = useState(0)

  // Nilai terbaru dibaca lewat ref: handler Leaflet dipasang sekali, kalau
  // menutup state langsung ia akan memakai nilai lama.
  const st = useRef({ phase, center, radius, bentuk })
  st.current = { phase, center, radius, bentuk }

  useEffect(() => {
    if (!mapDiv.current || mapRef.current) return
    const map = L.map(mapDiv.current, { center: center || [-6.2, 106.85], zoom: center ? 14 : 11, zoomControl: true })
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap', maxZoom: 19,
    }).addTo(map)
    mapRef.current = map

    map.on('click', (e) => {
      const { phase: ph, bentuk: bt } = st.current
      if (bt !== 'circle') return          // koridor mengikuti rute, tidak diklik
      if (ph === 'pusat') { setCenter([e.latlng.lat, e.latlng.lng]); setPhase('radius') }
      else if (ph === 'radius') setPhase('selesai')
    })
    map.on('mousemove', (e) => {
      const { phase: ph, center: c, bentuk: bt } = st.current
      if (bt !== 'circle' || ph !== 'radius' || !c) return
      const m = map.distance(L.latLng(c[0], c[1]), e.latlng)
      setRadius(Math.round(Math.min(RADIUS_MAX_M, Math.max(RADIUS_MIN_M, m))))
    })
    // Lebar koridor digambar dalam piksel, jadi harus ikut berubah saat zoom.
    map.on('zoomend', () => setZoomTick(t => t + 1))
    // Leaflet mengukur peta saat dibuat; di dalam modal ukurannya belum final.
    setTimeout(() => map.invalidateSize(), 60)
    return () => { map.remove(); mapRef.current = null }
  }, [])

  // Gambar ulang bentuknya tiap kali isinya berubah.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (shapeRef.current) { shapeRef.current.remove(); shapeRef.current = null }
    const g = L.layerGroup().addTo(map)

    if (bentuk === 'corridor') {
      if (jalur.length < 2) { shapeRef.current = g; return }
      // Pita digambar sebagai garis tebal: lebar pita dalam meter diubah ke
      // piksel menurut zoom, sehingga yang terlihat benar-benar seukuran
      // toleransi yang disepakati — bukan garis tebal yang artinya ditebak.
      const px = Math.max(3, meterToPx(jalur[0][0], lebar, map.getZoom()))
      L.polyline(jalur, { color: '#0D9488', weight: px, opacity: 0.22, lineCap: 'round', lineJoin: 'round' }).addTo(g)
      L.polyline(jalur, { color: '#0D9488', weight: 2.5, opacity: 0.9 }).addTo(g)
      jalur.forEach((ll, i) => L.circleMarker(ll, {
        radius: i === 0 || i === jalur.length - 1 ? 5 : 3.5,
        color: '#0D9488', weight: 2, fillColor: '#fff', fillOpacity: 1,
      }).addTo(g))
      map.fitBounds(L.latLngBounds(jalur).pad(0.25), { animate: false })
      shapeRef.current = g
      return
    }

    if (!center) { shapeRef.current = g; return }
    L.circle(center, { radius, color: '#1E3ABA', weight: 2, fillColor: '#1E3ABA', fillOpacity: 0.12 }).addTo(g)
    L.circleMarker(center, { radius: 4, color: '#1E3ABA', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(g)
    shapeRef.current = g
  }, [center, radius, bentuk, lebar, zoomTick])

  const pakaiSite = (s) => {
    if (!s) return
    const c = [Number(s.lat), Number(s.lon)]
    setCenter(c); setLabel(s.name); setPhase('selesai')
    if (s.geofence && s.geofence_radius_m) setRadius(Number(s.geofence_radius_m))
    mapRef.current?.setView(c, 14)
  }

  const ulangi = () => { setCenter(null); setPhase('pusat'); setRadius(RADIUS_DEFAULT_M) }

  const petunjuk = bentuk === 'corridor'
    ? (jalur.length < 2
        ? 'Rute trip belum lengkap — tentukan Asal dan Tujuan dulu di bagian Rute.'
        : `Koridor mengikuti rute trip (${jalur.length} titik). Atur lebar pita di bawah.`)
    : phase === 'pusat' ? 'Klik di peta untuk menaruh titik pusat geofence.'
    : phase === 'radius' ? 'Geser kursor untuk mengatur radius, lalu klik sekali lagi untuk mengunci.'
    : 'Geofence siap. Ubah radius di bawah, atau Gambar Ulang untuk memindahkannya.'

  const bisaSimpan = bentuk === 'corridor' ? jalur.length >= 2 && lebar > 0 : !!center && !!radius
  const simpan = () => {
    onSave(bentuk === 'corridor'
      ? { type: 'corridor', path: jalur, width_m: Math.round(lebar), label: label.trim() || null }
      : { type: 'circle', lat: center[0], lon: center[1], radius_m: Math.round(radius), label: label.trim() || null })
    onClose()
  }

  // Dipasang langsung di <body>: pemanggilnya ada di dalam panel geser yang
  // memakai transform, dan elemen position:fixed di dalam ancestor ber-transform
  // dihitung relatif terhadap ancestor itu — modalnya jadi melenceng ke kiri.
  return createPortal((
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.55)', zIndex: 130, display: 'flex',
      alignItems: 'center', justifyContent: 'center', padding: 20 }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}
        style={{ background: 'var(--bg-elevated)', borderRadius: 12, width: 760, maxWidth: '96vw', maxHeight: '92vh',
          display: 'flex', flexDirection: 'column', boxShadow: '0 24px 64px rgba(15,23,42,.28)' }}>

        <div style={{ padding: '18px 22px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{title}</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-300)', marginTop: 3 }}>
              {hint || 'Area yang dipantau saat trip berjalan — kendaraan masuk atau keluar area ini dicatat sebagai kejadian.'}
            </div>
          </div>
          <button className="btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={16} /></button>
        </div>

        <div style={{ padding: '0 22px 14px', display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
          {/* Pemilih bentuk. Koridor dikunci bila rutenya belum ada, lengkap
              dengan alasannya — tombol mati tanpa keterangan hanya bikin bingung. */}
          <div style={{ display: 'flex', gap: 6 }}>
            {[['circle', 'Lingkaran', CircleIcon], ['corridor', 'Koridor rute', Route]].map(([k, l, Ikon]) => (
              <button key={k} type="button" onClick={() => setBentuk(k)}
                disabled={k === 'corridor' && jalur.length < 2}
                title={k === 'corridor' && jalur.length < 2 ? 'Tentukan rute trip dulu' : undefined}
                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  padding: '8px 10px', fontSize: 12.5, borderRadius: 'var(--radius)', cursor: 'pointer',
                  border: `1px solid ${bentuk === k ? 'var(--cyan)' : 'var(--border-base)'}`,
                  background: bentuk === k ? 'var(--cyan-dim)' : 'var(--bg-surface)',
                  color: k === 'corridor' && jalur.length < 2 ? 'var(--text-300)' : 'var(--text-100)',
                  fontWeight: bentuk === k ? 700 : 400 }}>
                <Ikon size={14} /> {l}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {bentuk === 'circle' && (<>
              <select className="inp" style={{ fontSize: 12, padding: '5px 8px', maxWidth: 230 }}
                value="" onChange={e => pakaiSite(sites.find(s => s.name === e.target.value))}>
                <option value="">— Mulai dari site terdaftar —</option>
                {sites.filter(s => s.lat != null && s.lon != null).map(s => <option key={s.name}>{s.name}</option>)}
              </select>
              <button className="btn-sm-ghost" onClick={ulangi}><Trash2 size={12} /> Gambar Ulang</button>
            </>)}
            <span style={{ fontSize: 11.5, color: phase === 'selesai' ? 'var(--text-300)' : 'var(--cyan)', fontWeight: phase === 'selesai' ? 400 : 600 }}>
              {petunjuk}
            </span>
          </div>

          <div ref={mapDiv} style={{ height: 330, borderRadius: 'var(--radius)', border: '1px solid var(--border-base)',
            cursor: bentuk === 'corridor' || phase === 'selesai' ? 'grab' : 'crosshair' }} />

          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 12 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <span style={{ fontSize: 11, color: 'var(--text-300)' }}>Nama area (opsional)</span>
              <input className="inp" value={label} onChange={e => setLabel(e.target.value)}
                placeholder="mis. Gudang Cikarang" style={{ fontSize: 13 }} />
            </label>
            {bentuk === 'corridor' ? (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--text-300)' }}>Lebar koridor (meter) *</span>
                <input className="inp" type="number" min={CORRIDOR_MIN_M} max={CORRIDOR_MAX_M} step={50} value={lebar}
                  onChange={e => setLebar(Math.min(CORRIDOR_MAX_M, Math.max(CORRIDOR_MIN_M, Number(e.target.value) || 0)))}
                  style={{ fontSize: 13, fontFamily: 'var(--font-mono)' }} />
              </label>
            ) : (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span style={{ fontSize: 11, color: 'var(--text-300)' }}>Radius (meter) *</span>
                <input className="inp" type="number" min={RADIUS_MIN_M} max={RADIUS_MAX_M} step={50} value={radius}
                  onChange={e => setRadius(Math.min(RADIUS_MAX_M, Math.max(RADIUS_MIN_M, Number(e.target.value) || 0)))}
                  disabled={!center} style={{ fontSize: 13, fontFamily: 'var(--font-mono)' }} />
              </label>
            )}
          </div>

          <div style={{ fontSize: 11.5, color: 'var(--text-300)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={13} />
            {bentuk === 'corridor'
              ? (jalur.length >= 2
                  ? <>Koridor <b>{fmtMeter(lebar)}</b> · {jalur.length} titik rute · toleransi <b>{fmtMeter(lebar / 2)}</b> ke tiap sisi jalur</>
                  : <>Rute trip belum lengkap.</>)
              : center
              ? <>Pusat <span style={{ fontFamily: 'var(--font-mono)' }}>{center[0].toFixed(5)}, {center[1].toFixed(5)}</span> · radius <b>{fmtRadius(radius)}</b></>
              : <>Belum ada titik pusat.</>}
          </div>
        </div>

        <div style={{ padding: '12px 22px 18px', display: 'flex', gap: 10, borderTop: '1px solid var(--border-dim)' }}>
          <button className="btn-outline" style={{ flex: 1 }} onClick={onClose}>Batal</button>
          <button className="btn" style={{ flex: 2 }} disabled={!bisaSimpan} onClick={simpan}>
            <Check size={14} /> Simpan Geofence
          </button>
        </div>
      </div>
    </div>
  ), document.body)
}
