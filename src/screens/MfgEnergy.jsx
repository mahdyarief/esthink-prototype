import { useState, useEffect } from 'react'
import { Zap, DollarSign, Activity, ChevronRight } from 'lucide-react'
import { loadDomainNodes, flatten, childrenOf, descendantsOf, pathOf, levelLabel } from '../lib/locationHierarchy'
import { getFinanceSettings } from '../lib/api'

// ── Manufacturing · Energy & Cost..033, agregasi per Location Hierarchy ──
const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const kwhOf = name => 60 + (hash(name) % 380)              // energi per unit produksi (dummy)
const unitsOf = name => 300 + ((hash(name) >> 5) % 700)   // output unit (untuk intensitas)
const DEFAULT_TARIFF = 1450                                // Rp / kWh — cadangan bila Pengaturan Keuangan belum diisi
const COST = [
  ['Energi', 58_400_000, 61], ['Maintenance & spare', 21_300_000, 22], ['Downtime loss', 12_800_000, 13], ['Lainnya', 3_500_000, 4],
]
const rupiah = n => n >= 1_000_000 ? 'Rp ' + (n / 1_000_000).toFixed(1) + ' jt' : 'Rp ' + Math.round(n / 1_000).toLocaleString('id-ID') + ' rb'
const LIFECYCLE = [
  ['MC-WELD-05', 'Welding E', 9, 'Kandidat replacement'], ['MC-EXTR-01', 'Extrusion A', 4, 'Sehat'], ['MC-ASSY-06', 'Assembly F', 6, 'Overhaul disarankan'],
]

export default function MfgEnergy({ tenantId }) {
  const [nodes, setNodes] = useState([])
  const [sel, setSel] = useState('')
  useEffect(() => { const n = loadDomainNodes(tenantId, 'MFG'); setNodes(n); setSel(n.find(x => x.levelCode === 'PLANT')?.id || n[0]?.id || '') }, [tenantId])
  // Tarif dari Pengaturan Keuangan (mfg_energy_tariff_idr_kwh), bukan tetapan di kode (PRD 11.1).
  const [TARIFF, setTariff] = useState(DEFAULT_TARIFF)
  useEffect(() => {
    if (!tenantId) return
    getFinanceSettings(tenantId).then(d => { const t = Number(d?.mfg_energy_tariff_idr_kwh); if (t > 0) setTariff(t) }).catch(() => {})
  }, [tenantId])

  const rows = flatten(nodes)
  const selNode = nodes.find(n => n.id === sel)
  const isLeaf = id => childrenOf(nodes, id).length === 0
  const leavesOf = id => { const nn = nodes.find(x => x.id === id); if (!nn) return []; if (isLeaf(id)) return [nn]; return descendantsOf(nodes, id).filter(d => isLeaf(d.id)) }
  const nodeKwh = (id) => leavesOf(id).reduce((s, m) => s + kwhOf(m.name), 0)
  const nodeUnits = (id) => leavesOf(id).reduce((s, m) => s + unitsOf(m.name), 0)
  const intensity = (id) => { const u = nodeUnits(id); return u ? (nodeKwh(id) / u).toFixed(2) : '—' }
  const total = selNode ? nodeKwh(sel) : 0
  const kids = selNode ? childrenOf(nodes, sel) : []
  const path = selNode ? pathOf(nodes, sel) : []
  // Semua card ikut node terpilih: biaya diskala rasio energi node/plant; lifecycle dari line di bawahnya.
  const rootId = nodes.find(x => x.levelCode === 'PLANT')?.id
  const plantKwh = rootId ? nodeKwh(rootId) : total
  const ratio = plantKwh ? total / plantKwh : 1
  const costRows = COST.map(([l, v, pct]) => [l, Math.round(v * ratio), pct])
  const totalCost = costRows.reduce((s, [, v]) => s + v, 0)
  const lifeUnits = leavesOf(sel)
  const lifecycle = (lifeUnits.length ? lifeUnits : (selNode ? [selNode] : [])).slice(0, 5).map(l => {
    const age = 3 + hash('age' + l.name) % 9
    return { code: l.name, age, note: age >= 8 ? 'Kandidat replacement' : age >= 6 ? 'Overhaul disarankan' : 'Sehat' }
  })

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Manufacturing · Energy & Cost</h1>
          <div className="page-sub">Energi per line/lokasi &amp; intensitas — agregasi dari Location Hierarchy · biaya &amp; lifecycle</div>
        </div>
      </div>

      {/* Energy monitoring per lokasi (Location Hierarchy) */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
          <Zap size={13} style={{ color:'var(--warn)' }}/> Energy Monitoring per Lokasi (kWh · intensitas kWh/unit)
          <select className="select w-full" value={sel} onChange={e => setSel(e.target.value)} style={{ marginLeft:'auto', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'4px 8px', fontSize:11.5, color:'var(--text-100)', cursor:'pointer', maxWidth:240 }}>
            {rows.map(g => <option key={g.id} value={g.id}>{`${'  '.repeat(g.depth)}${g.name}`}</option>)}
          </select>
        </div>
        {/* breadcrumb */}
        <div style={{ display:'flex', alignItems:'center', gap:4, flexWrap:'wrap', marginBottom:12, fontSize:10.5, color:'var(--text-300)' }}>
          {path.map((p, i) => <span key={i} style={{ display:'inline-flex', alignItems:'center', gap:4 }}>{i > 0 && <ChevronRight size={10}/>}<span style={{ color: i === path.length - 1 ? 'var(--cyan)' : 'var(--text-300)' }}>{p.name}</span></span>)}
        </div>
        {/* aggregate */}
        <div style={{ display:'flex', alignItems:'baseline', gap:14, marginBottom:14, flexWrap:'wrap' }}>
          <span style={{ display:'flex', alignItems:'baseline', gap:8 }}>
            <span style={{ fontFamily:'var(--font-display)', fontSize:34, fontWeight:800, color:'var(--warn)' }}>{total.toLocaleString('id-ID')}</span>
            <span style={{ fontSize:11.5, color:'var(--text-300)' }}>kWh</span>
          </span>
          <span style={{ display:'flex', alignItems:'baseline', gap:8 }}>
            <span style={{ fontFamily:'var(--font-display)', fontSize:24, fontWeight:800, color:'var(--cyan)' }}>{intensity(sel)}</span>
            <span style={{ fontSize:11.5, color:'var(--text-300)' }}>kWh/unit</span>
          </span>
          <span style={{ display:'flex', alignItems:'baseline', gap:8 }}>
            <span style={{ fontFamily:'var(--font-display)', fontSize:24, fontWeight:800, color:'var(--up)' }}>{rupiah(total * TARIFF)}</span>
            <span style={{ fontSize:11.5, color:'var(--text-300)' }}>≈ biaya energi ({selNode?.name} · {isLeaf(sel) ? 'unit' : 'agregat'})</span>
          </span>
        </div>
        {/* per-child CARDS (gambar 2 style) — kWh + intensitas, klik drill-down */}
        {kids.length > 0 ? (
          <div>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:8 }}>Per {levelLabel(kids[0].levelCode)} — klik untuk drill-down:</div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(180px,1fr))', gap:12 }}>
              {kids.map(c => {
                const v = nodeKwh(c.id)
                return (
                  <div key={c.id} onClick={() => setSel(c.id)} style={{ cursor:'pointer', background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'12px 14px' }}>
                    <div style={{ fontSize:11, color:'var(--text-300)', marginBottom:5 }}>{c.name}</div>
                    <div style={{ display:'flex', alignItems:'baseline', gap:5 }}><span style={{ fontFamily:'var(--font-display)', fontSize:22, fontWeight:800, color:'var(--warn)' }}>{v.toLocaleString('id-ID')}</span><span style={{ fontSize:10, color:'var(--text-300)' }}>kWh</span></div>
                    <div style={{ fontSize:9.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:3 }}>{intensity(c.id)} kWh/unit · <span style={{ color:'var(--up)' }}>{rupiah(v * TARIFF)}</span></div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div style={{ fontSize:11.5, color:'var(--text-300)', fontStyle:'italic' }}>Node terdalam — tidak ada rincian di bawahnya.</div>
        )}
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
        {/* Manufacturing cost */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><DollarSign size={13} style={{ color:'var(--up)' }}/> Manufacturing Cost — {selNode?.name} (bulan berjalan)</div>
          {costRows.map(([l, v, pct]) => (
            <div key={l} style={{ marginBottom:11 }}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                <span style={{ color:'var(--text-200)' }}>{l}</span>
                <span style={{ fontFamily:'var(--font-mono)', color:'var(--text-300)' }}>{rupiah(v)} · {pct}%</span>
              </div>
              <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}>
                <div style={{ width:`${pct}%`, height:'100%', background:'var(--cyan)', borderRadius:3 }}/>
              </div>
            </div>
          ))}
          <div style={{ display:'flex', justifyContent:'space-between', borderTop:'1px solid var(--border-dim)', paddingTop:8, marginTop:4, fontSize:12 }}>
            <span style={{ color:'var(--text-200)', fontWeight:600 }}>Total</span>
            <span style={{ fontFamily:'var(--font-mono)', color:'var(--up)', fontWeight:600 }}>{rupiah(totalCost)}</span>
          </div>
        </div>

        {/* Lifecycle */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><Activity size={13} style={{ color:'var(--cyan)' }}/> Asset Lifecycle & Replacement</div>
          {lifecycle.map(({ code, age, note }) => (
            <div key={code} style={{ display:'flex', alignItems:'center', gap:10, padding:'9px 0', borderBottom:'1px solid var(--border-dim)' }}>
              <div style={{ flex:1 }}>
                <div style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)' }}>{code}</div>
                <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{age} thn</div>
              </div>
              <span className={`badge ${note.includes('replacement') ? 'badge-critical' : note.includes('Overhaul') ? 'badge-warn' : 'badge-up'}`} style={{ fontSize:9.5 }}>{note}</span>
            </div>
          ))}
          <div style={{ fontSize:10, color:'var(--text-300)', fontStyle:'italic', paddingTop:8, lineHeight:1.4 }}>
            Rekomendasi replacement/overhaul memakai Financial Engine + Predictive (shared base).
          </div>
        </div>
      </div>
    </div>
  )
}
