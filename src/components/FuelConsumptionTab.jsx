import { useState, useMemo } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'
import { Fuel } from 'lucide-react'
import FuelRealtimeSection from './FuelRealtimeSection'

// CR-40 — tab Konsumsi BBM di panel detail kendaraan (Fleet Registry).
//
// Satu titik = liter BBM yang terpakai dalam satu hari. Hari tanpa perjalanan
// bernilai 0 L, bukan kosong, supaya garisnya tidak melompati hari diam.
// Prototype: deret dibentuk deterministik dari kode kendaraan, sehingga angka
// yang sama muncul tiap kali panel dibuka. Di produksi sumbernya bacaan sensor
// BBM / CAN bus yang dijumlahkan per hari.

// Efisiensi dasar per tipe kendaraan (km/L).
const BASE_KM_PER_L = { Truk: 5.2, Pickup: 9.5, Van: 8.4, Mobil: 11.8, Motor: 35 }

// Pembangkit angka acak yang bisa diulang dari satu seed.
function rng(seed) {
  let s = 0
  for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

export const baseKmPerL = vehicle => BASE_KM_PER_L[vehicle.type] ?? 8

export function fuelSeries(vehicle, days = 30, today = new Date()) {
  const r = rng(vehicle.id || vehicle.plate)
  const kmPerL = baseKmPerL(vehicle)
  const baseKm = vehicle.type === 'Truk' ? 140 : vehicle.type === 'Mobil' ? 70 : 95
  const out = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i)
    const idle = r() < 0.14                     // kira-kira 1 dari 7 hari tidak jalan
    const km = idle ? 0 : Math.round(baseKm * (0.55 + r() * 0.9))
    const eff = kmPerL * (0.85 + r() * 0.3)       // variasi muatan, rute, gaya mengemudi
    const liter = km ? Math.round((km / eff) * 10) / 10 : 0
    out.push({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
      liter, km,
    })
  }
  return out
}

const PERIODS = [[7, '7 hari'], [30, '30 hari']]
const fmt = (n, d = 1) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: d })

export default function FuelConsumptionTab({ vehicle }) {
  const [days, setDays] = useState(30)
  // Kendaraan yang belum pernah mengirim data BBM (sensor belum terpasang /
  // kendaraan baru) tidak diberi grafik karangan.
  const noSensor = vehicle.fuel == null
  const data = useMemo(() => (noSensor ? [] : fuelSeries(vehicle, days)), [vehicle.id, days, noSensor])

  if (noSensor) {
    return (
      <div style={{ padding: '28px 8px', textAlign: 'center', color: 'var(--text-300)' }}>
        <Fuel size={22} style={{ marginBottom: 8, opacity: .6 }}/>
        <div style={{ fontSize: 12.5, color: 'var(--text-200)', fontWeight: 600 }}>Belum ada data BBM</div>
        <div style={{ fontSize: 11.5, marginTop: 4, lineHeight: 1.6 }}>
          Perangkat kendaraan ini belum mengirim bacaan BBM. Grafik muncul setelah data pertama diterima.
        </div>
      </div>
    )
  }

  const totalL = data.reduce((s, x) => s + x.liter, 0)
  const totalKm = data.reduce((s, x) => s + x.km, 0)
  const hariJalan = data.filter(x => x.km > 0).length
  const rataL = hariJalan ? totalL / hariJalan : 0
  const kmPerL = totalL ? totalKm / totalL : 0

  return (
    <div>
      <FuelRealtimeSection vehicle={vehicle}/>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--text-300)' }}>
          Konsumsi BBM harian
        </div>
        <div role="tablist" aria-label="Periode" style={{ display: 'flex', gap: 4 }}>
          {PERIODS.map(([n, l]) => (
            <button key={n} role="tab" aria-selected={days === n}
              className={`${days === n ? 'btn-sm' : 'btn-sm-outline'}`}
              style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => setDays(n)}>{l}</button>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 14 }}>
        {[
          [`${fmt(totalL)} L`, 'Total terpakai', 'var(--warn)'],
          [`${fmt(rataL)} L`, 'Rata-rata / hari jalan', 'var(--cyan)'],
          [`${fmt(kmPerL)} km/L`, 'Efisiensi', 'var(--up)'],
        ].map(([v, l, c]) => (
          <div key={l} style={{ padding: '9px 10px', background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: c, fontFamily: 'var(--font-mono)' }}>{v}</div>
            <div style={{ fontSize: 10, color: 'var(--text-300)', marginTop: 2 }}>{l}</div>
          </div>
        ))}
      </div>

      <div style={{ height: 210 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3" vertical={false}/>
            <XAxis dataKey="label" tick={{ fontSize: 9, fill: 'var(--text-300)' }} axisLine={false} tickLine={false}
              interval={days > 7 ? 6 : 0}/>
            <YAxis tick={{ fontSize: 9, fill: 'var(--text-300)' }} axisLine={false} tickLine={false} width={40}
              tickFormatter={v => `${v} L`}/>
            <Tooltip
              contentStyle={{ background: 'var(--bg-overlay)', border: '1px solid var(--border-base)', fontSize: 11 }}
              formatter={(v, _n, p) => [
                `${fmt(v)} L · ${p.payload.km} km${p.payload.km ? ` · ${fmt(p.payload.km / v)} km/L` : ''}`,
                'BBM',
              ]}
              labelFormatter={(_l, p) => p?.[0]?.payload.date ?? ''}/>
            <ReferenceLine y={rataL} stroke="var(--text-300)" strokeDasharray="4 3"
              label={{ value: 'rata-rata', position: 'insideTopRight', fontSize: 9, fill: 'var(--text-300)' }}/>
            <Line type="linear" dataKey="liter" name="BBM" stroke="var(--warn)" strokeWidth={2}
              dot={days <= 7 ? { r: 3 } : false} activeDot={{ r: 4 }}/>
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginTop: 8, lineHeight: 1.6 }}>
        Satu titik = liter BBM terpakai dalam satu hari dari sensor BBM/CAN bus. Hari tanpa perjalanan
        tercatat 0 L. Garis putus-putus = rata-rata pada hari kendaraan berjalan ({hariJalan} dari {days} hari).
      </div>
    </div>
  )
}
