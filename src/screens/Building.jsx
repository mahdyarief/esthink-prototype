import { useState, useEffect } from 'react'
import { Building2, HeartPulse, Gauge, Zap, CalendarClock, Layers } from 'lucide-react'
import { loadBldSystems } from '../lib/bldSystems'
import { bldEnergyTotal } from './BldEnergy'
import { ELEVATORS } from './BldBms'
import { healthOf, BAND_C, PMs, pmStatus, Spaces, spaceStatus, WorkOrders } from '../lib/bldOps'

// ── Building · Overview (system health & score) ──────────────────
// Health Score DIHITUNG per sistem dari System Registry (kondisi, kegagalan,
// usia, jam operasi — lib/bldOps healthOf), sama dengan tab Health & Replacement
// Priority. Elevator fault dari BMS Monitoring; energi dari Energy & Environment;
// PM dari Maintenance & Work Order; zona vacant dari Gedung & Ruang.
export default function Building({ tenantId, onNavigate }) {
  const [systems, setSystems] = useState([])
  useEffect(() => { setSystems(loadBldSystems(tenantId)) }, [tenantId])
  const liftFault = ELEVATORS.filter(e => e.status === 'Fault').length
  const wos = WorkOrders.load(tenantId)
  const scored = systems.map(s => ({ s, h: healthOf(s, wos) }))
  const withScore = scored.filter(x => x.h.score != null)
  const avg = withScore.length ? Math.round(withScore.reduce((a, x) => a + x.h.score, 0) / withScore.length) : null
  const pmLate = PMs.load(tenantId).filter(p => pmStatus(p, tenantId) === 'overdue').length
  const vacant = Spaces.load(tenantId).filter(s => spaceStatus(s, tenantId) === 'vacant').length

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Building · Overview</h1>
          <div className="page-sub">Kesehatan sistem gedung & skor</div>
        </div>
      </div>

      <div className="g4 mb-4" style={{ gridTemplateColumns:'repeat(auto-fit, minmax(160px, 1fr))' }}>
        {[
          { l:'Sistem Gedung', v:String(systems.length), c:'var(--text-100)', ic:Building2, nav:'bld-bms' },
          { l:'Health Rata-rata', v: avg == null ? 'N/A' : String(avg), c: avg == null ? 'var(--text-300)' : avg >= 70 ? 'var(--up)' : 'var(--warn)', ic:HeartPulse, nav:'bld-finance' },
          { l:'Elevator Fault', v:String(liftFault), c:liftFault ? 'var(--down)' : 'var(--up)', ic:Gauge, nav:'bld-bms' },
          { l:'PM Terlambat', v:String(pmLate), c:pmLate ? 'var(--down)' : 'var(--up)', ic:CalendarClock, nav:'bld-maintenance' },
          { l:'Zona Vacant', v:String(vacant), c:vacant ? 'var(--warn)' : 'var(--up)', ic:Layers, nav:'bld-spaces' },
          { l:'Energi Hari Ini', v:`${bldEnergyTotal().toLocaleString('id-ID')} kWh`, c:'var(--warn)', ic:Zap, nav:'bld-energy' },
        ].map(k => (
          <div key={k.l} className="kpi" role={onNavigate ? 'button' : undefined} tabIndex={onNavigate ? 0 : undefined} style={onNavigate ? { cursor:'pointer' } : undefined} onClick={() => onNavigate?.(k.nav)}>
            <div className="kpi-label">{k.l}</div>
            <div className="kpi-value" style={{ color:k.c, fontSize:k.v.length > 6 ? 17 : undefined }}>{k.v}</div>
            <k.ic size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div className="card p-[15px] gap-0">
        <div className="sect-lbl mb-3">Kesehatan & Skor Sistem Gedung</div>
        {scored.length === 0 && <div style={{ fontSize:12, color:'var(--text-300)' }}>Belum ada sistem di System Registry.</div>}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 24px' }}>
          {scored.sort((a, b) => (a.h.score ?? 101) - (b.h.score ?? 101)).map(({ s, h }) => (
            <div key={s.id} style={{ marginBottom:12 }}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                <span style={{ color:'var(--text-200)' }}><span style={{ fontFamily:'var(--font-mono)', color:'var(--cyan)' }}>{s.code}</span> · {s.type} <span style={{ color:'var(--text-300)', fontSize:10.5 }}>{h.worst ? `— terlemah: ${h.worst}` : ''}</span></span>
                <span style={{ fontFamily:'var(--font-mono)', color:BAND_C[h.band], fontWeight:600 }}>{h.score ?? 'N/A'} · {h.band}</span>
              </div>
              <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}>
                <div style={{ width:`${h.score ?? 0}%`, height:'100%', background:BAND_C[h.band], borderRadius:3 }}/>
              </div>
            </div>
          ))}
        </div>
        <div style={{ fontSize:10.5, color:'var(--text-300)', fontStyle:'italic', marginTop:4 }}>Sumber: System Registry — kondisi inspeksi (35%), kegagalan 12 bln dari Work Order (25%), usia vs umur desain (20%), jam operasi vs rated (20%). Rincian faktor di Finansial & Rekomendasi → Health & Replacement Priority.</div>
      </div>
    </div>
  )
}
