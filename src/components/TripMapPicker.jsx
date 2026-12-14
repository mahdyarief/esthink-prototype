import { useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

// Koordinat kota (mengisi pin saat memilih kota). Pin tetap bisa digeser utk titik presisi.
const CITY_LL = {
  'Jakarta Pusat':[-6.18,106.83], 'Jakarta Selatan':[-6.26,106.81], 'Jakarta Barat':[-6.17,106.76], 'Jakarta Timur':[-6.23,106.90],
  'Bekasi':[-6.24,106.99], 'Bogor':[-6.60,106.79], 'Cikampek':[-6.42,107.46], 'Bandung':[-6.92,107.61], 'Cianjur':[-6.82,107.14],
  'Cirebon':[-6.71,108.56], 'Semarang':[-6.97,110.42], 'Yogyakarta':[-7.80,110.36], 'Surabaya':[-7.26,112.75], 'Malang':[-7.98,112.63],
  'Medan':[3.60,98.67], 'Palembang':[-2.98,104.76], 'Makassar':[-5.15,119.43], 'Balikpapan':[-1.24,116.85], 'Denpasar':[-8.67,115.22],
}
const R = 6371, toRad = d => d * Math.PI / 180
const haversine = (a, b) => {
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng)
  const s = Math.sin(dLat/2)**2 + Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*Math.sin(dLng/2)**2
  return 2 * R * Math.asin(Math.sqrt(s))
}
const pinIcon = (color) => L.divIcon({
  html:`<div style="width:20px;height:20px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,.5)"></div>`,
  className:'', iconSize:[20,20], iconAnchor:[10,18],
})
const stopColor = (i, n) => i === 0 ? '#0DCC85' : i === n - 1 ? '#EF4444' : '#1E88C7'
const stopLabel = (i, n) => i === 0 ? 'Asal' : i === n - 1 ? 'Tujuan' : `Singgah ${i}`

// Pemilih rute: daftar pemberhentian (Asal → Singgah… → Tujuan), tiap titik dipilih
// dari kota (Location Master) lalu pin dapat digeser untuk titik presisi di peta.
export default function TripMapPicker({ cities = [], onChange }) {
  const divRef = useRef(null), mapRef = useRef(null), layerRef = useRef(null)
  const [stops, setStops] = useState([
    { name:'Jakarta Pusat', lat:-6.18, lng:106.83 },
    { name:'Bandung',       lat:-6.92, lng:107.61 },
  ])
  const [active, setActive] = useState(0)
  const activeRef = useRef(0); activeRef.current = active
  const [dist, setDist] = useState(0)

  useEffect(() => {
    if (mapRef.current || !divRef.current) return
    const map = L.map(divRef.current, { center:[-6.9,107.2], zoom:8 })
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom:18, attribution:'© OpenStreetMap' }).addTo(map)
    layerRef.current = L.layerGroup().addTo(map)
    map.on('click', (e) => setStops(s => s.map((st, i) => i === activeRef.current ? { ...st, lat:e.latlng.lat, lng:e.latlng.lng } : st)))
    mapRef.current = map
    setTimeout(() => map.invalidateSize(), 220)
    return () => { map.remove(); mapRef.current = null }
  }, [])

  // Redraw markers + polyline tiap kali stops berubah; hitung jarak (jumlah segmen).
  useEffect(() => {
    const layer = layerRef.current; if (!layer) return
    layer.clearLayers()
    L.polyline(stops.map(s => [s.lat, s.lng]), { color:'#1E3ABA', weight:3, opacity:.75, dashArray:'8,6' }).addTo(layer)
    stops.forEach((s, i) => {
      const m = L.marker([s.lat, s.lng], { draggable:true, icon:pinIcon(stopColor(i, stops.length)) }).addTo(layer)
      m.bindTooltip(stopLabel(i, stops.length))
      m.on('dragend', () => { const ll = m.getLatLng(); setStops(prev => prev.map((st, j) => j === i ? { ...st, lat:ll.lat, lng:ll.lng } : st)) })
    })
    let d = 0
    for (let i = 1; i < stops.length; i++) d += haversine({ lat:stops[i-1].lat, lng:stops[i-1].lng }, { lat:stops[i].lat, lng:stops[i].lng })
    setDist(d); onChange?.(stops, d)
  }, [stops])

  const setCity = (i, name) => {
    setStops(s => s.map((st, j) => { if (j !== i) return st; const ll = CITY_LL[name]; return { name, lat: ll ? ll[0] : st.lat, lng: ll ? ll[1] : st.lng } }))
    if (CITY_LL[name] && mapRef.current) mapRef.current.panTo(CITY_LL[name])
  }
  const addStop = () => setStops(s => { const last = s[s.length-1], prev = s[s.length-2] || s[0]; return [...s.slice(0,-1), { name:'', lat:(prev.lat+last.lat)/2, lng:(prev.lng+last.lng)/2 }, last] })
  const removeStop = (i) => setStops(s => s.length > 2 ? s.filter((_, j) => j !== i) : s)

  const cityOpts = [...new Set([...(cities || []), ...Object.keys(CITY_LL)])]

  return (
    <div>
      {/* Daftar pemberhentian */}
      <div style={{ display:'flex', flexDirection:'column', gap:6, marginBottom:8 }}>
        {stops.map((s, i) => (
          <div key={i} onClick={() => setActive(i)} style={{ display:'flex', alignItems:'center', gap:8, padding:'6px 8px', borderRadius:6, cursor:'pointer',
            background: active===i ? 'var(--cyan-dim)' : 'var(--bg-overlay)', border:`1px solid ${active===i ? 'var(--cyan)' : 'var(--border-dim)'}` }}>
            <span style={{ width:9, height:9, borderRadius:'50%', background:stopColor(i, stops.length), flexShrink:0 }}/>
            <span style={{ fontSize:10.5, color:'var(--text-300)', width:60, flexShrink:0, fontFamily:'var(--font-mono)' }}>{stopLabel(i, stops.length)}</span>
            <select className="select" value={s.name} onChange={e => setCity(i, e.target.value)} onClick={e => e.stopPropagation()}
              style={{ flex:1, background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:5, padding:'5px 8px', fontSize:12, color:'var(--text-100)', cursor:'pointer' }}>
              <option value="">— pilih kota —</option>
              {s.name && !cityOpts.includes(s.name) && <option value={s.name}>{s.name}</option>}
              {cityOpts.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            {i !== 0 && i !== stops.length - 1
              ? <button type="button" aria-label="Hapus pemberhentian" onClick={e => { e.stopPropagation(); removeStop(i) }} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--down)', display:'flex' }}><X size={13}/></button>
              : <span style={{ width:13 }}/>}
          </div>
        ))}
      </div>
      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
        <button type="button" className="btn-sm-outline" onClick={addStop} style={{ display:'flex', alignItems:'center', gap:5 }}><Plus size={12}/> Tambah Pemberhentian</button>
        <span style={{ fontSize:10.5, color:'var(--text-300)' }}>klik baris untuk pilih titik aktif, lalu klik peta / geser pin</span>
      </div>
      <div ref={divRef} style={{ height:230, borderRadius:'var(--radius)', overflow:'hidden', border:'1px solid var(--border-base)' }}/>
      <div style={{ marginTop:6, fontSize:11.5, color:'var(--text-200)' }}>
        Rute: {stops.map(s => s.name || '?').join(' → ')} · Jarak total <b style={{ fontFamily:'var(--font-mono)', color:'var(--cyan)' }}>{dist.toFixed(1)} km</b>
      </div>
    </div>
  )
}
