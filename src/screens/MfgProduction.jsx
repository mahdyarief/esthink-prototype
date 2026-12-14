import { useState, useEffect } from 'react'
import { Boxes, AlertTriangle, Gauge, ClipboardList, ChevronRight, MapPin } from 'lucide-react'
import { loadDomainNodes, flatten, childrenOf, descendantsOf, pathOf } from '../lib/locationHierarchy'

// ── Manufacturing · Production & Quality..018/028/029 ─────────
// Semua data di-agregasi dari Location Hierarchy: pilih Plant/Area/Line → data =
// gabungan line (leaf) di bawahnya; pilih satu line → hanya line itu.
const Bar = ({ v, max = 100, color }) => (
  <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}>
    <div style={{ width:`${Math.min(100, v / max * 100)}%`, height:'100%', background:color, borderRadius:3 }}/>
  </div>
)
const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const PRODUCTS = ['Botol PET 500ml', 'Tutup Ulir 28mm', 'Komponen CNC A1', 'Case Karton B', 'Preform 30mm', 'Label Roll 12"']
const SHIFTS = ['Shift 1', 'Shift 2', 'Shift 3']
const REASONS = ['Breakdown — alarm getaran', 'Minor stop — jam material', 'Changeover produk', 'Setup/adjust die', 'Menunggu QC']
const sevC = { crit:'var(--down)', warn:'var(--warn)', info:'var(--cyan)' }
const MM = ['00', '05', '10', '22', '42', '15']

// Baris produksi deterministik per line (leaf node).
function lineRow(l) {
  const h = hash(l.name)
  const planned = 2000 + (hash('pl' + l.name) % 48) * 1000
  const good = Math.round(planned * (0.72 + (hash('g' + l.name) % 22) / 100))
  const reject = 40 + hash('r' + l.name) % 220
  const rework = 20 + hash('rw' + l.name) % 90
  const scrap = 10 + hash('s' + l.name) % 40
  return {
    id:l.id, line:l.name.replace(/^Line /, ''),
    po:'PO-' + (2400 + hash('po' + l.name) % 99),
    product:PRODUCTS[hash('p' + l.name) % PRODUCTS.length],
    batch:'B-' + (hash('b' + l.name) % 9000 + 1000),
    shift:SHIFTS[hash('sh' + l.name) % SHIFTS.length],
    planned, cycle:(2 + hash('cy' + l.name) % 320) + ' s',
    good, reject, rework, scrap,
    target:planned, actual:good, due:['14:00', '16:00', '18:00', '20:00'][h % 4],
    micro:2 + hash('ms' + l.name) % 18,
  }
}

export default function MfgProduction({ tenantId }) {
  const [nodes, setNodes] = useState([])
  const [sel, setSel] = useState('')
  useEffect(() => { const n = loadDomainNodes(tenantId, 'MFG'); setNodes(n); setSel(n.find(x => x.levelCode === 'PLANT')?.id || n[0]?.id || '') }, [tenantId])

  const rows = flatten(nodes)
  const selNode = nodes.find(n => n.id === sel)
  const path = selNode ? pathOf(nodes, sel) : []
  const isLeaf = id => childrenOf(nodes, id).length === 0
  const leaves = selNode ? (isLeaf(sel) ? [selNode] : descendantsOf(nodes, sel).filter(d => isLeaf(d.id))) : []
  const lineRows = leaves.map(lineRow)

  const q = lineRows.reduce((a, r) => ({ good:a.good + r.good, reject:a.reject + r.reject, rework:a.rework + r.rework, scrap:a.scrap + r.scrap }), { good:0, reject:0, rework:0, scrap:0 })
  const totQ = q.good + q.reject + q.rework + q.scrap
  const fpy = totQ ? (q.good / totQ * 100).toFixed(1) : '—'
  const totalMicro = lineRows.reduce((s, r) => s + r.micro, 0)
  const defects = [['Dimensi', 0.41], ['Permukaan', 0.28], ['Kontaminasi', 0.18], ['Lainnya', 0.13]].map(([l, p]) => [l, Math.round(q.reject * p)])
  const defMax = Math.max(1, ...defects.map(d => d[1]))
  const downtime = lineRows.filter(r => hash('dt' + r.line) % 2 === 0).map(r => {
    const h = hash('dt' + r.line); const sev = h % 3 === 0 ? 'crit' : h % 3 === 1 ? 'warn' : 'info'
    return { time:`${9 + h % 9}:${MM[h % MM.length]}`, machine:r.line, reason:REASONS[h % REASONS.length], dur:(5 + h % 50) + ' mnt', sev, ack:h % 2 === 0 }
  })

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Manufacturing · Production & Quality</h1>
          <div className="page-sub">Order tracking, downtime/andon &amp; quality counts — agregasi per Location Hierarchy</div>
        </div>
      </div>

      {/* Selector lokasi (memfilter seluruh halaman) */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
        <div className="sect-lbl mb-2" style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
          <MapPin size={13} style={{ color:'var(--cyan)' }}/> Lokasi (Location Hierarchy) — data = level ini + turunannya
          <select className="select w-full" value={sel} onChange={e => setSel(e.target.value)} style={{ marginLeft:'auto', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'4px 8px', fontSize:11.5, color:'var(--text-100)', cursor:'pointer', maxWidth:240 }}>
            {rows.map(g => <option key={g.id} value={g.id}>{`${'  '.repeat(g.depth)}${g.name}`}</option>)}
          </select>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:4, flexWrap:'wrap', fontSize:10.5, color:'var(--text-300)' }}>
          {path.map((p, i) => <span key={i} style={{ display:'inline-flex', alignItems:'center', gap:4 }}>{i > 0 && <ChevronRight size={10}/>}<span style={{ color: i === path.length - 1 ? 'var(--cyan)' : 'var(--text-300)' }}>{p.name}</span></span>)}
          <span style={{ marginLeft:6 }}>· {lineRows.length} line</span>
        </div>
      </div>

      {/* Production Context */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl" style={{ display:'flex', alignItems:'center', gap:6 }}><ClipboardList size={13} style={{ color:'var(--cyan)' }}/> Production Context — produk · perintah produksi · batch · shift · qty</span></div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable" style={{ minWidth:760 }}>
            <thead><tr><th>PO</th><th>Line</th><th>Produk</th><th>Batch</th><th>Shift</th><th>Planned</th><th>Std Cycle</th><th>Good</th><th>Reject</th><th>Rework</th></tr></thead>
            <tbody>
              {lineRows.length === 0 && <tr><td colSpan={10} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>Tidak ada line pada node ini</td></tr>}
              {lineRows.map(p => (
                <tr key={p.id}>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)' }}>{p.po}</td>
                  <td style={{ fontSize:12, color:'var(--text-200)' }}>{p.line}</td>
                  <td style={{ fontSize:12, color:'var(--text-100)' }}>{p.product}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{p.batch}</td>
                  <td style={{ fontSize:11, color:'var(--text-200)' }}>{p.shift}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-200)' }}>{p.planned.toLocaleString('id-ID')}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{p.cycle}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--up)' }}>{p.good.toLocaleString('id-ID')}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--down)' }}>{p.reject}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--warn)' }}>{p.rework}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>

      {/* Production & Order Tracking */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><Boxes size={13} style={{ color:'var(--cyan)' }}/> Production &amp; Order Tracking (shift berjalan)</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))', gap:12 }}>
          {lineRows.map(o => {
            const pct = Math.round(o.actual / o.target * 100)
            const c = pct >= 95 ? 'var(--up)' : pct >= 80 ? 'var(--warn)' : 'var(--down)'
            return (
              <div key={o.id} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'12px 14px' }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', marginBottom:2 }}>
                  <span style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)' }}>{o.po}</span>
                  <span style={{ fontSize:10, color:'var(--text-300)' }}>due {o.due}</span>
                </div>
                <div style={{ fontSize:12, color:'var(--text-100)', fontWeight:500 }}>{o.product}</div>
                <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:8 }}>{o.line}</div>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, marginBottom:4 }}>
                  <span style={{ fontFamily:'var(--font-mono)', color:'var(--text-200)' }}>{o.actual.toLocaleString('id-ID')} / {o.target.toLocaleString('id-ID')}</span>
                  <span style={{ fontFamily:'var(--font-mono)', color:c, fontWeight:600 }}>{pct}%</span>
                </div>
                <Bar v={pct} color={c}/>
              </div>
            )
          })}
        </div>
      </div>

      {/* Downtime & Andon */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><AlertTriangle size={13} style={{ color:'var(--warn)' }}/> Downtime &amp; Andon (event · {selNode?.name})</div>
        {downtime.length === 0 && <div style={{ fontSize:11.5, color:'var(--text-300)', fontStyle:'italic' }}>Tidak ada downtime pada scope ini.</div>}
        {downtime.map((d, i) => (
          <div key={i} style={{ display:'flex', alignItems:'center', gap:10, padding:'9px 0', borderBottom:i < downtime.length - 1 ? '1px solid var(--border-dim)' : 'none' }}>
            <span style={{ width:8, height:8, borderRadius:'50%', background:sevC[d.sev], flexShrink:0 }}/>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)', width:44 }}>{d.time}</span>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)', width:120 }}>{d.machine}</span>
            <span style={{ flex:1, fontSize:11.5, color:'var(--text-200)' }}>{d.reason}</span>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:sevC[d.sev], width:56, textAlign:'right' }}>{d.dur}</span>
            {d.ack
              ? <span className="badge badge-up" style={{ fontSize:9, minWidth:64, textAlign:'center' }}>Acked</span>
              : <button className="btn btn-ghost" style={{ fontSize:10, minWidth:64 }}>Ack</button>}
          </div>
        ))}
      </div>

      {/* Quality Counts & Micro-stop */}
      <div className="card p-[15px] gap-0">
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}>
          <Gauge size={13} style={{ color:'var(--cyan)' }}/> Quality Counts &amp; Micro-stop — {selNode?.name}

        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:8, marginBottom:12 }}>
          {[['Good', q.good, 'var(--up)'], ['Reject', q.reject, 'var(--down)'], ['Rework', q.rework, 'var(--warn)'], ['Scrap', q.scrap, 'var(--down)']].map(([l, v, c]) => (
            <div key={l} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:7, padding:'8px 6px', textAlign:'center' }}>
              <div style={{ fontFamily:'var(--font-display)', fontSize:17, fontWeight:700, color:c }}>{v.toLocaleString('id-ID')}</div>
              <div style={{ fontSize:9.5, color:'var(--text-300)' }}>{l}</div>
            </div>
          ))}
        </div>
        <div style={{ display:'flex', justifyContent:'space-between', fontSize:11.5, marginBottom:10 }}>
          <span style={{ color:'var(--text-200)' }}>First Pass Yield</span>
          <span style={{ fontFamily:'var(--font-mono)', color:'var(--up)', fontWeight:600 }}>{fpy}%</span>
        </div>
        <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:5 }}>Defect Pareto</div>
        {defects.map(([l, v]) => (
          <div key={l} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:5 }}>
            <span style={{ fontSize:11, color:'var(--text-200)', width:78, flexShrink:0 }}>{l}</span>
            <div style={{ flex:1 }}><Bar v={v} max={defMax} color="var(--warn)"/></div>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--text-300)', width:24, textAlign:'right' }}>{v}</span>
          </div>
        ))}
        <div style={{ borderTop:'1px solid var(--border-dim)', paddingTop:8, marginTop:8 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
            <span style={{ fontSize:11, color:'var(--text-200)' }}>Micro-stop per line (berhenti singkat, hari ini)</span>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--warn)' }}>Σ {totalMicro}</span>
          </div>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
            {lineRows.map(r => (<span key={r.id} className="tag" style={{ fontSize:10 }}>{r.line} · {r.micro}</span>))}
          </div>
          <div style={{ fontSize:10, color:'var(--text-300)', fontStyle:'italic', marginTop:8, lineHeight:1.4 }}>
            Quality counts = <b>input MANUAL (MVP)</b>; auto quality detection = fase lanjut. Micro-stop = metode &amp; <b>sumber data perlu klarifikasi ke Estrada</b>.
          </div>
        </div>
      </div>
    </div>
  )
}
