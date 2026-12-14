import { useEffect, useMemo, useRef, useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { baseKmPerL, fuelSeries } from './FuelConsumptionTab'

// Section realtime di tab Konsumsi BBM (di atas grafik harian).
//
// Satu titik = laju pemakaian BBM (L/jam) pada saat bacaan diterima.
// Prototype: bacaan disimulasikan tiap TICK_MS dari status kendaraan.
//   - Bergerak : laju = kecepatan ÷ efisiensi + beban mesin
//   - Idle     : mesin hidup diam, laju idle kecil
//   - Offline  : tidak ada bacaan baru, grafik membeku di bacaan terakhir
// Di produksi sumbernya bacaan sensor BBM / CAN bus yang dikirim perangkat.

const TICK_MS = 3000
const WINDOW = 40                                   // ±2 menit terakhir
const TANK_L = { Truk: 200, Pickup: 75, Van: 65, Mobil: 45, Motor: 12 }
const IDLE_LPH = { Truk: 2.2, Pickup: 0.9, Van: 0.9, Mobil: 0.7, Motor: 0.15 }

const fmt = (n, d = 1) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d })
const clock = d => d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

function makeReading(vehicle, prevSpeed, at) {
  const body = vehicle.body_type
  const idleLph = IDLE_LPH[body] ?? 0.9
  if (vehicle.status === 'moving') {
    // Kecepatan berjalan acak (random walk) supaya grafik terlihat hidup tapi tidak loncat.
    const speed = Math.max(8, Math.min(90, prevSpeed + (Math.random() - 0.5) * 14))
    const lph = speed / baseKmPerL(vehicle) + idleLph * 0.4
    return { t: at.getTime(), label: clock(at), speed: Math.round(speed), lph: Math.round(lph * 10) / 10 }
  }
  // Offline: bacaan terakhir sebelum putus = mesin mati, tidak ada aliran BBM.
  const lph = vehicle.status === 'offline' ? 0 : idleLph * (0.85 + Math.random() * 0.3)
  return { t: at.getTime(), label: clock(at), speed: 0, lph: Math.round(lph * 10) / 10 }
}

function seedSeries(vehicle) {
  // Kendaraan offline: deret berhenti beberapa menit lalu, saat perangkat terakhir terhubung.
  const now = Date.now() - (vehicle.status === 'offline' ? 47 * 60000 : 0)
  const out = []
  let speed = vehicle.speed ?? 45
  for (let i = WINDOW - 1; i >= 0; i--) {
    const r = makeReading(vehicle, speed, new Date(now - i * TICK_MS))
    speed = r.speed || speed
    out.push(r)
  }
  return out
}

export default function FuelRealtimeSection({ vehicle }) {
  const live = vehicle.status !== 'offline'
  const tankL = TANK_L[vehicle.body_type] ?? 60

  // Pemakaian hari ini sebelum section dibuka: porsi jam operasi (06–18) dari titik hari ini di grafik harian.
  const usedBefore = useMemo(() => {
    const today = fuelSeries(vehicle, 1)[0]?.liter ?? 0
    const h = new Date().getHours() + new Date().getMinutes() / 60
    return today * Math.min(1, Math.max(0, (h - 6) / 12))
  }, [vehicle.id])

  const [series, setSeries] = useState(() => seedSeries(vehicle))
  const [usedLive, setUsedLive] = useState(0)
  const speedRef = useRef(series[series.length - 1]?.speed || 45)

  useEffect(() => {
    const s = seedSeries(vehicle)
    speedRef.current = s[s.length - 1]?.speed || 45
    setSeries(s)
    setUsedLive(0)
  }, [vehicle.id])

  useEffect(() => {
    if (!live) return
    const id = setInterval(() => {
      const r = makeReading(vehicle, speedRef.current, new Date())
      if (r.speed) speedRef.current = r.speed
      setSeries(s => [...s.slice(-(WINDOW - 1)), r])
      setUsedLive(u => u + r.lph * (TICK_MS / 3600000))
    }, TICK_MS)
    return () => clearInterval(id)
  }, [vehicle.id, live])

  const last = series[series.length - 1]
  const usedToday = usedBefore + usedLive
  const levelL = Math.max(0, (vehicle.fuel / 100) * tankL - usedLive)
  const levelPct = (levelL / tankL) * 100
  const rangeKm = levelL * baseKmPerL(vehicle)

  return (
    <div style={{ marginBottom: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--text-300)' }}>
          Konsumsi BBM realtime
        </div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 10.5, fontWeight: 700,
          color: live ? 'var(--up)' : 'var(--text-300)', fontFamily: 'var(--font-mono)' }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: live ? 'var(--up)' : 'var(--text-300)',
            animation: live ? 'pulse-up 1.6s infinite' : 'none' }}/>
          {live ? 'LIVE' : `TERAKHIR ${last?.label ?? '—'}`}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 14 }}>
        {[
          [live ? `${fmt(last?.lph ?? 0)} L/jam` : '—', vehicle.status === 'moving' ? `Laju sekarang · ${last?.speed ?? 0} km/j` : live ? 'Laju sekarang · idle' : 'Laju sekarang', 'var(--warn)'],
          [`${fmt(usedToday)} L`, 'Terpakai hari ini', 'var(--cyan)'],
          [`${fmt(levelL)} L`, `Sisa tangki · ${fmt(levelPct, 0)}% · ±${fmt(rangeKm, 0)} km`, levelPct < 15 ? 'var(--down)' : 'var(--up)'],
        ].map(([v, l, c]) => (
          <div key={l} style={{ padding: '9px 10px', background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: c, fontFamily: 'var(--font-mono)' }}>{v}</div>
            <div style={{ fontSize: 10, color: 'var(--text-300)', marginTop: 2 }}>{l}</div>
          </div>
        ))}
      </div>

      <div style={{ height: 170, opacity: live ? 1 : 0.55 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <defs>
              <linearGradient id="fuelRtFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--warn)" stopOpacity={0.35}/>
                <stop offset="100%" stopColor="var(--warn)" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" vertical={false}/>
            <XAxis dataKey="label" tick={{ fontSize: 9, fill: 'var(--text-300)' }} axisLine={false} tickLine={false}
              interval={9} minTickGap={8}/>
            <YAxis tick={{ fontSize: 9, fill: 'var(--text-300)' }} axisLine={false} tickLine={false} width={44}
              domain={[0, dataMax => Math.max(4, Math.ceil((dataMax + 1) / 4) * 4)]} tickCount={5} allowDecimals={false} tickFormatter={v => `${v} L/j`}/>
            <Tooltip
              contentStyle={{ background: 'var(--bg-overlay)', border: '1px solid var(--border-base)', fontSize: 11 }}
              formatter={(v, _n, p) => [`${fmt(v)} L/jam${p.payload.speed ? ` · ${p.payload.speed} km/j` : ' · idle'}`, 'Laju BBM']}/>
            <Area type="monotone" dataKey="lph" stroke="var(--warn)" strokeWidth={2} fill="url(#fuelRtFill)"
              isAnimationActive={false} dot={false} activeDot={{ r: 4 }}/>
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginTop: 8, lineHeight: 1.6 }}>
        {live
          ? <>Satu titik = laju pemakaian BBM saat bacaan diterima dari sensor BBM/CAN bus, diperbarui tiap {TICK_MS / 1000} detik. Saat mesin hidup tanpa bergerak, laju yang tercatat adalah pemakaian idle.</>
          : <>Kendaraan offline. Grafik menampilkan bacaan terakhir yang diterima dan akan berlanjut saat perangkat terhubung kembali.</>}
      </div>
    </div>
  )
}
