import { useState, useEffect } from 'react'
import { Factory, Gauge, Cog, AlertTriangle, ChevronRight, CornerDownRight } from 'lucide-react'
import { loadDomainNodes, flatten, childrenOf, pathOf, levelLabel } from '../lib/locationHierarchy'
import { hash, apqOf, oeeOf, leavesOf, apqForNode, defaultNodeId } from '../lib/mfgOee'

// ── Manufacturing · Overview (OEE)..014, drill-down hierarki ─────
const Bar = ({ v, max = 100, color }) => (
  <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}>
    <div style={{ width:`${Math.min(100, v / max * 100)}%`, height:'100%', background:color, borderRadius:3 }}/>
  </div>
)
const LOSSES = [
  ['Breakdown', 3.1, 'var(--down)'], ['Setup/Changeover', 1.8, 'var(--warn)'], ['Minor Stop', 1.2, 'var(--warn)'],
  ['Reduced Speed', 1.0, 'var(--cyan)'], ['Defect/Rework', 0.8, 'var(--down)'], ['Startup Yield', 0.5, 'var(--cyan)'],
]
export default function Manufacturing({ tenantId }) {
  const [nodes, setNodes] = useState([])
  const [sel, setSel] = useState('')
  useEffect(() => { const n = loadDomainNodes(tenantId, 'MFG'); setNodes(n); setSel(defaultNodeId(n)) }, [tenantId])

  const rows = flatten(nodes)
  const selNode = nodes.find(n => n.id === sel)
  // Agregasi OEE: rata-rata A/P/Q dari unit produksi terdalam (leaf: Line/Work Center) di
  // bawah node terpilih; kalau node sudah leaf, pakai dirinya. Agregasi = level + turunannya.
  // Rumusnya dipakai bersama Wallboard (lib/mfgOee) supaya OEE plant sama di kedua layar.
  const leaves = leavesOf(nodes, sel)
  const APQ = apqForNode(nodes, sel)
  const OEE = oeeOf(APQ)
  const kids = selNode ? childrenOf(nodes, sel) : []
  const oeeCol = v => v >= 80 ? 'var(--up)' : v >= 65 ? 'var(--warn)' : 'var(--down)'
  const path = selNode ? pathOf(nodes, sel) : []
  const oeeColor = oeeCol(OEE)
  // Semua KPI & losses ikut node terpilih (agregasi dari leaf di bawahnya).
  const shortName = selNode?.name || '—'
  const dt = leaves.reduce((s, l) => s + 0.3 + (hash(l.name) % 22) / 10, 0)          // downtime jam
  const micro = leaves.reduce((s, l) => s + 3 + hash('m' + l.name) % 10, 0)          // micro-stop
  const activeUnits = leaves.filter(l => hash('a' + l.name) % 5 !== 0).length         // unit aktif
  const lossMul = leaves.length ? dt / 8.4 : 1                                        // skala Six Big Losses

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Manufacturing · Overview (OEE)</h1>
          <div className="page-sub">Ringkasan OEE, downtime & kondisi plant</div>
        </div>
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { l:`OEE — ${shortName}`, v:`${OEE}%`, c:oeeColor, ic:Gauge },
          { l:'Unit Aktif', v:`${activeUnits} / ${leaves.length}`, c:'var(--up)', ic:Cog },
          { l:'Downtime (hari ini)', v:`${dt.toFixed(1).replace('.', ',')} jam`, c:'var(--down)', ic:AlertTriangle },
          { l:'Micro-stop', v:String(micro), c:'var(--warn)', ic:Factory },
        ].map(k => (
          <div key={k.l} className="kpi">
            <div className="kpi-label">{k.l}</div>
            <div className="kpi-value" style={{ color:k.c }}>{k.v}</div>
            <k.ic size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16 }}>
        {/* OEE dashboard — drill-down hierarki */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
            OEE per Lokasi (Location Hierarchy)
            <select className="select w-full" value={sel} onChange={e => setSel(e.target.value)} style={{ marginLeft:'auto', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'4px 8px', fontSize:11.5, color:'var(--text-100)', cursor:'pointer', maxWidth:220 }}>
              {rows.map(g => <option key={g.id} value={g.id}>{`${'  '.repeat(g.depth)}${g.name}`}</option>)}
            </select>
          </div>
          {/* Breadcrumb path */}
          <div style={{ display:'flex', alignItems:'center', gap:4, flexWrap:'wrap', marginBottom:12, fontSize:10.5, color:'var(--text-300)' }}>
            {path.map((p, i) => (
              <span key={i} style={{ display:'inline-flex', alignItems:'center', gap:4 }}>
                {i > 0 && <ChevronRight size={10}/>}<span style={{ color: i === path.length - 1 ? 'var(--cyan)' : 'var(--text-300)' }}>{p.name}</span>
              </span>
            ))}
            {leaves.length > 0 && childrenOf(nodes, sel).length > 0 && <span style={{ marginLeft:6 }}>· agregasi {leaves.length} unit</span>}
          </div>
          <div style={{ display:'flex', alignItems:'baseline', gap:10, marginBottom:14 }}>
            <span style={{ fontFamily:'var(--font-display)', fontSize:40, fontWeight:800, color:oeeColor }}>{OEE}%</span>
            <span style={{ fontSize:11.5, color:'var(--text-300)' }}>OEE = Availability × Performance × Quality</span>
          </div>
          {[['Availability', APQ.a, 'var(--up)'], ['Performance', APQ.p, 'var(--cyan)'], ['Quality', APQ.q, 'var(--up)']].map(([l, v, c]) => (
            <div key={l} style={{ marginBottom:11 }}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                <span style={{ color:'var(--text-200)' }}>{l}</span>
                <span style={{ fontFamily:'var(--font-mono)', color:c, fontWeight:600 }}>{v}%</span>
              </div>
              <Bar v={v} color={c}/>
            </div>
          ))}
          {/* Breakdown OEE per child — cek level per line / per mesin */}
          {kids.length > 0 && (
            <div style={{ borderTop:'1px solid var(--border-dim)', marginTop:12, paddingTop:10 }}>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:8 }}>OEE per {levelLabel(kids[0].levelCode)} — klik untuk drill-down:</div>
              {kids.map(c => {
                const v = oeeOf(apqForNode(nodes, c.id))
                return (
                  <div key={c.id} onClick={() => setSel(c.id)} style={{ marginBottom:9, cursor:'pointer' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                      <span style={{ color:'var(--text-200)', display:'flex', alignItems:'center', gap:6 }}><CornerDownRight size={11} style={{ color:'var(--text-300)' }}/>{c.name}</span>
                      <span style={{ fontFamily:'var(--font-mono)', color:oeeCol(v), fontWeight:600 }}>{v}%</span>
                    </div>
                    <Bar v={v} color={oeeCol(v)}/>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Six big losses */}
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3">Six Big Losses (jam · {shortName})</div>
          {LOSSES.map(([l, v, c]) => { const vv = v * lossMul; return (
            <div key={l} style={{ marginBottom:10 }}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                <span style={{ color:'var(--text-200)' }}>{l}</span>
                <span style={{ fontFamily:'var(--font-mono)', color:c }}>{vv.toFixed(1)}j</span>
              </div>
              <Bar v={vv} max={3.5} color={c}/>
            </div>
          )})}
        </div>
      </div>
    </div>
  )
}
