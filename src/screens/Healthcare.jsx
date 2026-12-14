import { useState, useEffect } from 'react'
import { HeartPulse, Thermometer, AlertTriangle, Boxes } from 'lucide-react'
import { READINESS_STATES } from '../lib/hcAssets'
import { loadReadiness, calibrationCompliance, coldSummary, DeviceHealth } from '../lib/hcOps'
import { SourceNote } from '../components/HcUi'

// ── Healthcare · Overview (readiness + health score) ──────────
// Jumlah & distribusi readiness dibaca dari Asset Registry — sumber yang sama
// dengan Wallboard, supaya ketiga layar memberi angka yang sama untuk alat yang
// sama. Excursion, health score, dan skor lainnya masih simulasi.
// Halaman lain: Asset Registry, Readiness & Device Health, Cold-Chain & Facility.

export default function Healthcare({ tenantId }) {
  const [assets, setAssets] = useState([])
  useEffect(() => { setAssets(loadReadiness(tenantId)) }, [tenantId])
  const countOf = k => assets.filter(a => a.calc.state === k).length
  const RDIST = READINESS_STATES.map(([k, l, , c]) => [l, countOf(k), c])
  const total = assets.length
  const readyPct = total ? Math.round(countOf('READY') / total * 100) : 0
  // Excursion dihitung dengan aturan yang sama dengan halaman Cold-Chain & Facility.
  const cold = coldSummary(tenantId)
  const excursionCount = cold.excursion
  const compliance = calibrationCompliance(tenantId, assets) ?? 0
  const devices = DeviceHealth.load(tenantId)
  const devicePct = devices.length ? Math.round(devices.filter(d => d.online).length / devices.length * 100) : 0
  const coldPct = cold.total ? Math.round(cold.ok / cold.total * 100) : 0
  const comps = [['Readiness', readyPct], ['Kalibrasi tepat waktu', compliance], ['Device online', devicePct], ['Cold-chain stabil', coldPct]]
  const portfolio = Math.round(comps.reduce((s, c) => s + c[1], 0) / comps.length)
  const tone = v => v >= 80 ? 'var(--up)' : v >= 60 ? 'var(--warn)' : 'var(--down)'
  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Healthcare · Overview</h1>
          <div className="page-sub">Readiness alat medis & health score</div>
        </div>
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { l:'Total Aset Medis', v:String(total), c:'var(--text-100)', ic:Boxes },
          { l:'Ready', v:String(countOf('READY')), c:'var(--up)', ic:HeartPulse },
          { l:'Tunggu Kalibrasi', v:String(countOf('WAITING_CALIBRATION')), c:'var(--warn)', ic:AlertTriangle },
          { l:'Cold-chain Excursion', v:String(excursionCount), c:excursionCount ? 'var(--down)' : 'var(--up)', ic:Thermometer },
        ].map(k => (
          <div key={k.l} className="kpi">
            <div className="kpi-label">{k.l}</div>
            <div className="kpi-value" style={{ color:k.c }}>{k.v}</div>
            <k.ic size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
        {/* Readiness distribution */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">Distribusi Readiness Alat</div>
          {RDIST.map(([l, v, c]) => {
            const pct = total ? Math.round(v / total * 100) : 0
            return (
              <div key={l} style={{ marginBottom:10 }}>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                  <span style={{ color:'var(--text-200)' }}>{l}</span>
                  <span style={{ fontFamily:'var(--font-mono)', color:c }}>{v} · {pct}%</span>
                </div>
                <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}>
                  <div style={{ width:`${pct}%`, height:'100%', background:c, borderRadius:3 }}/>
                </div>
              </div>
            )
          })}
        </div>

        {/* Health score */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">Health Score Portofolio</div>
          <div style={{ display:'flex', alignItems:'baseline', gap:10, marginBottom:14 }}>
            <span style={{ fontFamily:'var(--font-display)', fontSize:40, fontWeight:800, color:tone(portfolio) }}>{portfolio}</span>
            <span style={{ fontSize:11.5, color:'var(--text-300)' }}>rata-rata sementara; formula Health Score menunggu keputusan Estrada</span>
          </div>
          {comps.map(([l, v]) => { const c = tone(v); return (
            <div key={l} style={{ marginBottom:10 }}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                <span style={{ color:'var(--text-200)' }}>{l}</span>
                <span style={{ fontFamily:'var(--font-mono)', color:c, fontWeight:600 }}>{v}</span>
              </div>
              <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}>
                <div style={{ width:`${v}%`, height:'100%', background:c, borderRadius:3 }}/>
              </div>
            </div>
          ) })}
          <SourceNote>checklist, Kalibrasi & PM, device health dari connector, dan sensor cold chain.</SourceNote>
        </div>
      </div>
    </div>
  )
}
