import { useState, useEffect } from 'react'
import { ArrowRight, TrendingUp, Users, Navigation, Lightbulb, ChevronDown, ChevronUp } from 'lucide-react'
import { getSeries, ZoneFlows, JourneyPatterns, RetailRecos } from '../lib/api'
import { onActivateKey } from '../lib/a11y'

const flowFromDB = f => ({ from:f.from_zone, to:f.to_zone, vol:f.volume })
const patternFromDB = p => ({
  id:p.code, tag:p.tag, pct:p.pct, color:p.color, path:p.path, visitors:p.visitors,
  avgDwell:p.avg_dwell, convRate:p.conv_rate, insight:p.insight,
})
const flowRecoFromDB = r => ({ urgency:r.urgency, title:r.title, body:r.body })

// ── SVG Sankey renderer ───────────────────────────────────────────────────────
const COL_X   = { 0: 8,  1: 30, 2: 58, 3: 78 }
const NODE_W  = 14
const NODE_H  = 7
const ROW_GAP = 12
const COL_ROW_START = { 0: 1, 1: 0, 2: 0.5, 3: 0 }

function nodeY(col, row) {
  return COL_ROW_START[col] * ROW_GAP + row * ROW_GAP + 2
}

function SankeyDiagram({ highlight, NODES, FLOWS }) {
  const maxVol = FLOWS.length ? Math.max(...FLOWS.map(f => f.vol)) : 0

  return (
    <svg viewBox="0 0 100 55" style={{ width:'100%', height:'100%' }} preserveAspectRatio="xMidYMid meet">
      {/* Flow paths */}
      {FLOWS.map((f, i) => {
        const from = NODES.find(n => n.id === f.from)
        const to   = NODES.find(n => n.id === f.to)
        if (!from || !to) return null

        const x1 = COL_X[from.col] + NODE_W
        const y1 = nodeY(from.col, from.row) + NODE_H / 2
        const x2 = COL_X[to.col]
        const y2 = nodeY(to.col, to.row) + NODE_H / 2
        const mx = (x1 + x2) / 2

        const strokeW = Math.max(0.3, (f.vol / maxVol) * 2.8)
        const isHl = highlight === f.from || highlight === f.to
        const opacity = highlight ? (isHl ? 0.75 : 0.08) : 0.28

        return (
          <path
            key={i}
            d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
            fill="none"
            stroke={isHl ? from.color : '#818CF8'}
            strokeWidth={strokeW}
            strokeOpacity={opacity}
            style={{ transition: 'stroke-opacity 0.25s' }}
          />
        )
      })}

      {/* Nodes */}
      {NODES.map(n => {
        const x = COL_X[n.col]
        const y = nodeY(n.col, n.row)
        const isHl = highlight === n.id
        const connected = highlight && FLOWS.some(f => f.from === highlight || f.to === highlight
          ? (f.from === n.id || f.to === n.id) : false)
        const dimmed = highlight && !isHl && !connected

        return (
          <g key={n.id} style={{ opacity: dimmed ? 0.3 : 1, transition: 'opacity 0.25s' }}>
            <rect
              x={x} y={y} width={NODE_W} height={NODE_H}
              rx="0.8"
              fill={isHl ? n.color : 'var(--bg-overlay)'}
              stroke={n.color}
              strokeWidth={isHl ? 0 : 0.4}
              strokeOpacity={0.7}
            />
            <text
              x={x + NODE_W / 2} y={y + NODE_H / 2 + 0.5}
              textAnchor="middle" dominantBaseline="middle"
              fontSize="1.6" fill={isHl ? '#fff' : 'var(--text-200)'}
              fontFamily="monospace"
              style={{ fontSize: '1.5px' }}
            >
              {n.label.length > 10 ? n.label.slice(0, 10) + '…' : n.label}
            </text>
            <text
              x={x + NODE_W / 2} y={y + NODE_H - 1.2}
              textAnchor="middle" dominantBaseline="middle"
              fontSize="1.3" fill={isHl ? 'rgba(255,255,255,.8)' : n.color}
              fontFamily="monospace"
            >
              {n.visitors}
            </text>
          </g>
        )
      })}

      {/* Column labels */}
      {[['Entry', 0], ['Browse', 1], ['Action', 2], ['Exit / Checkout', 3]].map(([lbl, col]) => (
        <text
          key={col}
          x={COL_X[col] + NODE_W / 2} y="0.8"
          textAnchor="middle" fontSize="1.8"
          fill="var(--text-300)" fontFamily="monospace" fontWeight="600"
          letterSpacing="0.05em"
        >
          {lbl}
        </text>
      ))}
    </svg>
  )
}

export default function LumoraFlow({ tenantId }) {
  const [NODES, setNODES] = useState([])
  const [FLOWS, setFLOWS] = useState([])
  const [PATTERNS, setPATTERNS] = useState([])
  const [RECOMMENDATIONS, setRECOMMENDATIONS] = useState([])
  const [hlNode, setHlNode] = useState(null)
  const [openPattern, setOpenPattern] = useState(null)

  useEffect(() => {
    if (!tenantId) return
    getSeries(tenantId, 'flow.nodes').then(setNODES).catch(() => {})
    ZoneFlows.list(tenantId).then(d => setFLOWS((d ?? []).map(flowFromDB))).catch(() => {})
    JourneyPatterns.list(tenantId).then(d => setPATTERNS((d ?? []).map(patternFromDB))).catch(() => {})
    RetailRecos.list(tenantId).then(d => setRECOMMENDATIONS((d ?? []).filter(r => r.screen === 'flow').map(flowRecoFromDB))).catch(() => {})
  }, [tenantId])

  // Derived from real data (was hardcoded): total = entry-column visitors;
  // conversion = visitor-weighted average of journey-pattern conversion rates.
  const totalVisitors = NODES.filter(n => n.col === 0).reduce((s,n)=>s+(n.visitors||0),0)
    || NODES.reduce((s,n)=>s+(n.visitors||0),0)
  const pctConverted = (() => {
    const tot = PATTERNS.reduce((s,p)=>s+(p.visitors||0),0)
    if (!tot) return 0
    const conv = PATTERNS.reduce((s,p)=>s+(p.visitors||0)*(parseFloat(p.convRate)||0),0)
    return +(conv/tot).toFixed(1)
  })()

  return (
    <div className="esthink-theme">
      {/* Header */}
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
            <span style={{ fontSize:10, fontWeight:700, letterSpacing:'0.08em', background:'linear-gradient(90deg,#5821B6,#818CF8)', color:'#fff', padding:'2px 8px', borderRadius:4 }}>ESTHINK</span>
            <span style={{ fontSize:10, color:'var(--text-300)' }}>Retail & F&B</span>
          </div>
          <h1 className="page-title">People Flow & Journey</h1>
          <div className="page-sub">Visualisasi pergerakan pengunjung antar zona — pola perilaku & rekomendasi AI</div>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ textAlign:'right' }}>
            <div style={{ fontSize:10, color:'var(--text-300)', marginBottom:2 }}>Total pengunjung hari ini</div>
            <div style={{ fontSize:20, fontWeight:700, fontFamily:'var(--font-mono)', color:'#818CF8' }}>{totalVisitors.toLocaleString('id-ID')}</div>
          </div>
          <div style={{ width:1, height:36, background:'var(--border-dim)' }}/>
          <div style={{ textAlign:'right' }}>
            <div style={{ fontSize:10, color:'var(--text-300)', marginBottom:2 }}>Converted to purchase</div>
            <div style={{ fontSize:20, fontWeight:700, fontFamily:'var(--font-mono)', color:'var(--up)' }}>{pctConverted}%</div>
          </div>
        </div>
      </div>

      {/* KPI strip */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:16 }}>
        {[
          { label:'Avg Journey Duration', val:'11m 24s', color:'var(--warn)' },
          { label:'Zona Paling Sering Dilalui', val:'Display Utama', color:'#818CF8', small:true },
          { label:'Exit Tanpa Beli', val:'55.9%', color:'var(--down)' },
          { label:'Pola Teridentifikasi', val:PATTERNS.length, color:'var(--cyan)' },
        ].map(k => (
          <div key={k.label} className="card p-[15px] gap-0" style={{ padding:'12px 16px' }}>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:4, textTransform:'uppercase', letterSpacing:'.04em' }}>{k.label}</div>
            <div style={{ fontSize:k.small?14:20, fontWeight:700, color:k.color, fontFamily:'var(--font-mono)' }}>{k.val}</div>
          </div>
        ))}
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1.6fr 1fr', gap:16, marginBottom:16 }}>
        {/* Sankey diagram */}
        <div className="card p-[15px] gap-0" style={{ padding:16 }}>
          <div className="sect-lbl mb-3" style={{ display:'flex', justifyContent:'space-between' }}>
            <span>Aliran Pergerakan Zona — Hari Ini</span>
            <span style={{ fontSize:10.5, color:'var(--text-300)' }}>
              {hlNode ? `Filter: ${NODES.find(n=>n.id===hlNode)?.label}` : 'Klik node untuk filter'}
            </span>
          </div>

          {/* Zone selector pills */}
          <div style={{ display:'flex', flexWrap:'wrap', gap:5, marginBottom:12 }}>
            {NODES.map(n => (
              <button
                key={n.id}
                onClick={() => setHlNode(hlNode === n.id ? null : n.id)}
                style={{
                  padding:'3px 9px', borderRadius:20, fontSize:10.5, cursor:'pointer', border:'none',
                  background: hlNode === n.id ? n.color : 'var(--bg-overlay)',
                  color: hlNode === n.id ? '#fff' : 'var(--text-300)',
                  transition:'all .18s',
                  fontFamily:'var(--font-mono)',
                }}
              >
                {n.label}
              </button>
            ))}
          </div>

          {/* Sankey */}
          <div style={{ width:'100%', height:260 }}>
            <SankeyDiagram highlight={hlNode} NODES={NODES} FLOWS={FLOWS} />
          </div>

          {/* Legend */}
          <div style={{ display:'flex', gap:16, marginTop:8, justifyContent:'center' }}>
            {[['Entry / Transit', '#06B6D4'], ['Browse Zone', '#5821B6'], ['Action Zone', '#818CF8'], ['Checkout / Exit', 'var(--up)']].map(([l, c]) => (
              <div key={l} style={{ display:'flex', alignItems:'center', gap:5 }}>
                <div style={{ width:10, height:10, background:c, borderRadius:2, opacity:.8 }}/>
                <span style={{ fontSize:9.5, color:'var(--text-300)' }}>{l}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Zone transition matrix (top flows) */}
        <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
          <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}>
            <span className="sect-lbl">Top Transisi Zona</span>
          </div>
          <div style={{ overflowY:'auto', maxHeight:360 }}>
            {[...FLOWS]
              .sort((a, b) => b.vol - a.vol)
              .slice(0, 12)
              .map((f, i) => {
                const from = NODES.find(n => n.id === f.from)
                const to   = NODES.find(n => n.id === f.to)
                const pct  = from?.visitors ? Math.round(f.vol / from.visitors * 100) : 0
                return (
                  <div
                    key={i}
                    onClick={() => setHlNode(hlNode === f.from ? null : f.from)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={onActivateKey(() => setHlNode(hlNode === f.from ? null : f.from))}
                    aria-label={`Filter transisi ${from?.label} ke ${to?.label}`}
                    style={{
                      padding:'9px 16px', borderBottom:'1px solid var(--border-dim)',
                      cursor:'pointer', display:'flex', alignItems:'center', gap:10,
                      background: (hlNode === f.from || hlNode === f.to) ? 'var(--bg-overlay)' : 'transparent',
                    }}
                  >
                    <span style={{ width:18, fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)', textAlign:'right' }}>#{i+1}</span>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:4, fontSize:11.5 }}>
                        <span style={{ color:'var(--text-100)', fontWeight:500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{from?.label}</span>
                        <ArrowRight size={10} style={{ color:'var(--text-300)', flexShrink:0 }}/>
                        <span style={{ color:'var(--text-100)', fontWeight:500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{to?.label}</span>
                      </div>
                      <div style={{ marginTop:4, height:3, background:'var(--bg-overlay)', borderRadius:2, overflow:'hidden' }}>
                        <div style={{ width:`${pct}%`, height:'100%', background:'#5821B6', borderRadius:2 }}/>
                      </div>
                    </div>
                    <div style={{ textAlign:'right', flexShrink:0 }}>
                      <div style={{ fontFamily:'var(--font-mono)', fontSize:13, fontWeight:700, color:'#818CF8' }}>{f.vol}</div>
                      <div style={{ fontSize:9.5, color:'var(--text-300)' }}>{pct}% dari {from?.label}</div>
                    </div>
                  </div>
                )
              })}
          </div>
        </div>
      </div>

      {/* Behavior Patterns */}
      <div style={{ marginBottom:16 }}>
        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:10 }}>
          <Navigation size={13} style={{ color:'#5821B6' }}/>
          <span className="sect-lbl">Pola Perilaku Teridentifikasi</span>
          <span style={{ fontSize:10.5, color:'var(--text-300)', marginLeft:4 }}>AI-detected dari {totalVisitors} perjalanan hari ini</span>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:10 }}>
          {PATTERNS.map(p => (
            <div
              key={p.id}
              onClick={() => setOpenPattern(openPattern === p.id ? null : p.id)}
              role="button"
              tabIndex={0}
              onKeyDown={onActivateKey(() => setOpenPattern(openPattern === p.id ? null : p.id))}
              aria-label={`Pola ${p.tag}`}
              className="card p-[15px] gap-0"
              style={{
                padding:12, cursor:'pointer',
                border: openPattern === p.id ? `1px solid ${p.color}` : '1px solid var(--border-dim)',
                transition:'all .2s',
                gridColumn: openPattern === p.id ? 'span 2' : 'span 1',
              }}
            >
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:6 }}>
                <span style={{
                  display:'inline-block', padding:'2px 7px', borderRadius:3,
                  fontSize:9.5, fontWeight:700, background:`${p.color}22`, color:p.color,
                  letterSpacing:'.03em',
                }}>
                  {p.tag}
                </span>
                {openPattern === p.id
                  ? <ChevronUp size={12} style={{ color:'var(--text-300)' }}/>
                  : <ChevronDown size={12} style={{ color:'var(--text-300)' }}/>
                }
              </div>

              <div style={{ display:'flex', alignItems:'baseline', gap:4, marginBottom:2 }}>
                <span style={{ fontSize:22, fontWeight:700, color:p.color, fontFamily:'var(--font-mono)' }}>{p.pct}%</span>
                <span style={{ fontSize:10, color:'var(--text-300)' }}>dari pengunjung</span>
              </div>
              <div style={{ fontSize:10.5, color:'var(--text-200)', marginBottom: openPattern === p.id ? 10 : 0, lineHeight:1.4 }}>
                {p.path}
              </div>

              {openPattern === p.id && (
                <div style={{ borderTop:'1px solid var(--border-dim)', paddingTop:10, marginTop:4 }}>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:8, marginBottom:10 }}>
                    {[['Pengunjung', p.visitors], ['Avg Dwell', p.avgDwell], ['Conv Rate', p.convRate]].map(([l,v]) => (
                      <div key={l} style={{ background:'var(--bg-overlay)', borderRadius:5, padding:'6px 8px' }}>
                        <div style={{ fontSize:9.5, color:'var(--text-300)', marginBottom:2 }}>{l}</div>
                        <div style={{ fontSize:12, fontFamily:'var(--font-mono)', color:'var(--text-100)', fontWeight:600 }}>{v}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ display:'flex', gap:6, alignItems:'flex-start' }}>
                    <Lightbulb size={11} style={{ color:p.color, flexShrink:0, marginTop:1 }}/>
                    <span style={{ fontSize:11, color:'var(--text-300)', lineHeight:1.55 }}>{p.insight}</span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* AI Recommendations */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:6 }}>
          <Lightbulb size={13} style={{ color:'#818CF8' }}/>
          <span className="sect-lbl">Rekomendasi Operasional AI</span>
          <span style={{ fontSize:10.5, color:'var(--text-300)', marginLeft:4 }}>Berdasarkan pola pergerakan hari ini</span>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)' }}>
          {RECOMMENDATIONS.map((r, i) => (
            <div
              key={i}
              style={{
                padding:'12px 16px',
                borderBottom: i < 2 ? '1px solid var(--border-dim)' : 'none',
                borderRight: i % 2 === 0 ? '1px solid var(--border-dim)' : 'none',
              }}
            >
              <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:5 }}>
                <div style={{ width:6, height:6, borderRadius:'50%', background: r.urgency==='critical'?'var(--down)':r.urgency==='warn'?'var(--warn)':'var(--cyan)', flexShrink:0 }}/>
                <span style={{ fontSize:12.5, fontWeight:600, color:'var(--text-100)' }}>{r.title}</span>
                {r.urgency === 'critical' && <span className="badge badge-critical">Prioritas</span>}
              </div>
              <div style={{ fontSize:11.5, color:'var(--text-300)', lineHeight:1.55, marginLeft:12 }}>{r.body}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
