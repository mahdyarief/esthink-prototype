import { useState } from 'react'
import { Activity, AlertTriangle } from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts'

// ── Manufacturing · Condition Monitoring (time-series sensor) ────
// Grafik time-series per sensor mesin (getaran, suhu, RPM, arus). Data = SIMULASI.
const MACHINES = ['MC-EXTR-01', 'MC-INJ-02', 'MC-CNC-03', 'MC-WELD-05']
// Deterministik (tanpa random) — pola per sensor.
const T = Array.from({ length: 24 }, (_, i) => `${String(Math.floor(i)).padStart(2, '0')}:00`)
const wave = (base, amp, period, slope = 0) => T.map((t, i) => +(base + Math.sin(i / period) * amp + i * slope).toFixed(2))
const SENSORS = {
  'MC-WELD-05': [
    { key:'vib',  label:'Getaran RMS', unit:'mm/s', color:'var(--down)', threshold:5,   series: wave(2.2, 0.5, 4, 0.22) },
    { key:'temp', label:'Suhu Bearing', unit:'°C',  color:'var(--warn)', threshold:75,  series: wave(58, 3, 6, 0.7) },
    { key:'rpm',  label:'Spindle RPM',  unit:'rpm',  color:'var(--cyan)', threshold:null, series: wave(1450, 40, 3) },
    { key:'cur',  label:'Arus Motor',   unit:'A',    color:'var(--up)',   threshold:32,  series: wave(24, 2, 5, 0.15) },
  ],
  default: [
    { key:'vib',  label:'Getaran RMS', unit:'mm/s', color:'var(--cyan)', threshold:5,   series: wave(2.4, 0.4, 4) },
    { key:'temp', label:'Suhu Bearing', unit:'°C',  color:'var(--warn)', threshold:75,  series: wave(56, 2.5, 6) },
    { key:'rpm',  label:'Spindle RPM',  unit:'rpm',  color:'var(--cyan)', threshold:null, series: wave(1500, 30, 3) },
    { key:'cur',  label:'Arus Motor',   unit:'A',    color:'var(--up)',   threshold:32,  series: wave(22, 1.5, 5) },
  ],
}

export default function MfgCondition() {
  const [machine, setMachine] = useState('MC-WELD-05')
  const sensors = SENSORS[machine] || SENSORS.default
  const alarm = machine === 'MC-WELD-05'

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Manufacturing · Condition Monitoring</h1>
          <div className="page-sub">Time-series sensor per mesin (getaran · suhu · RPM · arus)</div>
        </div>
      </div>

      {/* Machine picker + current values */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16, display:'flex', alignItems:'center', gap:16, flexWrap:'wrap' }}>
        <label style={{ display:'flex', alignItems:'center', gap:8 }}>
          <span style={{ fontSize:12, color:'var(--text-300)' }}>Mesin:</span>
          <select className="select w-full" value={machine} onChange={e => setMachine(e.target.value)} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'6px 10px', fontSize:12.5, color:'var(--text-100)', cursor:'pointer' }}>
            {MACHINES.map(m => <option key={m}>{m}</option>)}
          </select>
        </label>
        <div style={{ display:'flex', gap:18, marginLeft:'auto', flexWrap:'wrap' }}>
          {sensors.map(s => {
            const last = s.series[s.series.length - 1]
            const over = s.threshold != null && last > s.threshold
            return (
              <div key={s.key} style={{ textAlign:'right' }}>
                <div style={{ fontSize:10, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.06em' }}>{s.label}</div>
                <div style={{ fontFamily:'var(--font-mono)', fontSize:17, fontWeight:700, color: over ? 'var(--down)' : s.color }}>{last} <span style={{ fontSize:10, color:'var(--text-300)' }}>{s.unit}</span></div>
              </div>
            )
          })}
        </div>
      </div>

      {alarm && (
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:16, padding:'9px 14px', background:'var(--down-dim)', border:'1px solid rgba(220,38,38,.2)', borderRadius:8 }}>
          <AlertTriangle size={14} style={{ color:'var(--down)' }}/>
          <span style={{ fontSize:12, color:'var(--text-200)' }}><b style={{ color:'var(--down)' }}>{machine}</b> — getaran melewati threshold 5 mm/s sejak 13:00. Tren naik → indikasi kerusakan bearing.</span>
        </div>
      )}

      {/* Sensor charts grid */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
        {sensors.map(s => {
          const data = T.map((t, i) => ({ t, v: s.series[i] }))
          return (
            <div key={s.key} className="card p-[15px] gap-0">
              <div className="sect-lbl mb-1" style={{ display:'flex', alignItems:'center', gap:6 }}><Activity size={13} style={{ color:s.color }}/> {s.label} ({s.unit})</div>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:10 }}>{s.threshold != null ? `Threshold: ${s.threshold} ${s.unit}` : 'Tanpa threshold'}</div>
              <ResponsiveContainer width="100%" height={140}>
                <LineChart data={data}>
                  <XAxis dataKey="t" tick={{ fontSize:8.5, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} interval={3} axisLine={false} tickLine={false}/>
                  <YAxis tick={{ fontSize:8.5, fill:'var(--text-300)' }} width={34} axisLine={false} tickLine={false} domain={['auto', 'auto']}/>
                  <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11, fontFamily:'var(--font-mono)' }} formatter={v => [`${v} ${s.unit}`, s.label]}/>
                  <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                  {s.threshold != null && <ReferenceLine y={s.threshold} stroke="var(--down)" strokeDasharray="4 3" label={{ value:'thr', fill:'var(--down)', fontSize:8 }}/>}
                  <Line dataKey="v" stroke={s.color} strokeWidth={2} dot={false} isAnimationActive={false}/>
                </LineChart>
              </ResponsiveContainer>
            </div>
          )
        })}
      </div>
    </div>
  )
}
