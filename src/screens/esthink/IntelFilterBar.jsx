import { useMemo, useState } from 'react'
import { CalendarDays, Info } from 'lucide-react'
import { OutletFilter } from './_shared'
import {
  MAX_RANGE_DAYS, comparisonRange, comparisonsFor, defaultInterval, fmtTanggal,
  intervalOptions, maxDaysFor, pointCount, rangeDays, todayISO, addDays,
} from '../../lib/intelFilter'

// Filter bersama halaman Intelligence: Outlet, Tanggal, Interval, Comparison.
// Interval hanya dipasang pada section grafik, dan Comparison hanya pada
// section yang metriknya memang didukung BE — keduanya diatur lewat props.

const LABEL = { fontSize:10, color:'var(--text-300)', letterSpacing:'.04em', marginBottom:4, display:'block' }

/**
 * State filter beserta aturannya.
 * @param {{interval?:boolean, comparison?:false|'full'|'weekOnly', seed?:number}} opsi
 */
export function useIntelFilter({ interval: pakaiInterval = false, comparison = false, seed = 1 } = {}) {
  const [outlet, setOutlet] = useState('all')
  const [from, setFrom] = useState(todayISO())
  const [to, setTo] = useState(todayISO())
  const [interval, setIntervalId] = useState(defaultInterval(1))
  const [compare, setCompare] = useState('none')
  const [catatan, setCatatan] = useState(null)   // alasan rentang/interval disesuaikan

  const days = rangeDays(from, to)
  const options = useMemo(() => intervalOptions(days), [days])
  const points = pointCount(interval, days)

  // Mengubah tanggal dapat membuat interval yang sedang dipakai tidak valid;
  // intervalnya diturunkan otomatis, bukan dibiarkan menghasilkan error.
  const terapkanRentang = (f, t) => {
    let awal = f, akhir = t
    if (new Date(awal) > new Date(akhir)) awal = akhir
    let pesan = null
    if (rangeDays(awal, akhir) > MAX_RANGE_DAYS) {
      awal = addDays(akhir, -(MAX_RANGE_DAYS - 1))
      pesan = `Rentang dibatasi ${MAX_RANGE_DAYS} hari — tanggal awal disesuaikan ke ${fmtTanggal(awal)}.`
    }
    const hari = rangeDays(awal, akhir)
    const opsi = intervalOptions(hari)
    const kini = opsi.find(o => o.id === interval)
    if (kini?.disabled) {
      const baru = defaultInterval(hari)
      setIntervalId(baru)
      pesan = `${pesan ? pesan + ' ' : ''}Interval ${kini.label} tidak muat untuk ${hari} hari — diturunkan ke ${opsi.find(o => o.id === baru).label}.`
    }
    setFrom(awal); setTo(akhir); setCatatan(pesan)
  }

  const cmpRange = comparison ? comparisonRange(from, to, compare) : null

  return {
    outlet, setOutlet, from, to, terapkanRentang, interval, setIntervalId,
    compare, setCompare, days, points, options, cmpRange, catatan, seed,
    pakaiInterval, comparison,
  }
}

export function IntelFilterBar({ f, outlets, modeLabel }) {
  const cmpOpsi = comparisonsFor(f.comparison)
  return (
    <div style={{ marginBottom:14 }}>
      <div style={{ display:'flex', gap:12, alignItems:'flex-end', flexWrap:'wrap',
        background:'var(--bg-elevated)', border:'1px solid var(--border-dim)',
        borderRadius:'var(--radius)', padding:'10px 13px' }}>

        <div>
          <span style={LABEL}>OUTLET</span>
          <OutletFilter outlets={outlets} value={f.outlet} onChange={f.setOutlet} width={210}/>
        </div>

        <div>
          <span style={LABEL}>TANGGAL</span>
          <div style={{ display:'flex', alignItems:'center', gap:6 }}>
            <CalendarDays size={13} style={{ color:'var(--text-300)' }}/>
            <input className="input" type="date" aria-label="Tanggal mulai" value={f.from} max={f.to}
              onChange={e => f.terapkanRentang(e.target.value, f.to)} style={{ colorScheme:'dark', width:'auto' }}/>
            <span style={{ color:'var(--text-300)', fontSize:12 }}>–</span>
            <input className="input" type="date" aria-label="Tanggal akhir" value={f.to} min={f.from} max={todayISO()}
              onChange={e => f.terapkanRentang(f.from, e.target.value)} style={{ colorScheme:'dark', width:'auto' }}/>
          </div>
        </div>

        {f.pakaiInterval && (
          <div style={{ minWidth:0, maxWidth:'100%' }}>
            <span style={LABEL}>INTERVAL GRAFIK</span>
            <select className="select" aria-label="Interval grafik" value={f.interval}
              onChange={e => f.setIntervalId(e.target.value)} style={{ width:'auto', maxWidth:'100%', minWidth:0, paddingRight:26 }}>
              {f.options.map(o => (
                <option key={o.id} value={o.id} disabled={o.disabled}>
                  {o.label}{o.disabled ? ` — ${o.reason}` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {f.comparison && (
          <div style={{ minWidth:0, maxWidth:'100%' }}>
            <span style={LABEL}>BANDINGKAN</span>
            <select className="select" aria-label="Bandingkan dengan" value={f.compare}
              onChange={e => f.setCompare(e.target.value)} style={{ width:'auto', maxWidth:'100%', minWidth:0, paddingRight:26 }}>
              {cmpOpsi.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
        )}

        <div style={{ marginLeft:'auto', fontSize:10.5, color:'var(--text-300)', textAlign:'right', lineHeight:1.6 }}>
          <div>{modeLabel || `${f.days} hari${f.pakaiInterval ? ` · ${f.points} titik per series` : ''}`}</div>
          {f.cmpRange && (
            <div>pembanding {fmtTanggal(f.cmpRange.from)} – {fmtTanggal(f.cmpRange.to)}</div>
          )}
        </div>
      </div>

      {f.catatan && (
        <div style={{ display:'flex', gap:7, alignItems:'flex-start', marginTop:7, padding:'7px 11px',
          background:'var(--warn-dim, rgba(234,179,8,.10))', border:'1px solid var(--border-dim)',
          borderRadius:'var(--radius)', fontSize:11.5, color:'var(--text-200)' }}>
          <Info size={13} style={{ color:'var(--warn)', flexShrink:0, marginTop:1 }}/>
          <span>{f.catatan}</span>
        </div>
      )}

      {f.pakaiInterval && (
        <div style={{ marginTop:6, fontSize:10.5, color:'var(--text-300)' }}>
          Interval yang melewati 200 titik per series dimatikan di daftar — mis. 15 menit maksimal{' '}
          {maxDaysFor('15m')} hari, per jam maksimal {maxDaysFor('1h')} hari. Titik hanya dibuat pada jam operasional.
        </div>
      )}
    </div>
  )
}

// Penanda arah perubahan terhadap pembanding, dipakai pada KPI card.
export function DeltaText({ value, unit = '%', pp = false }) {
  if (value == null) return <span style={{ color:'var(--text-300)' }}>tanpa pembanding</span>
  // Selisih yang membulat ke 0,0 ditulis "setara" — panah naik/turun untuk
  // angka nol terbaca seperti kesalahan.
  if (Math.abs(value) < 0.05) return <span style={{ color:'var(--text-300)' }}>setara</span>
  const naik = value > 0
  return (
    <span style={{ color: naik ? 'var(--up)' : 'var(--down)' }}>
      {naik ? '▲' : '▼'} {Math.abs(value).toFixed(1).replace('.', ',')}{pp ? 'pp' : unit}
    </span>
  )
}
