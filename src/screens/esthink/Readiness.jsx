import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { RadialBarChart, RadialBar, PolarAngleAxis, ResponsiveContainer } from 'recharts'
import {
  EsthinkPage, SectionCard, OutletFilter, InlineNotice, EmptyState, ErrorState,
  useMockLoad, useToast,
} from './_shared'
import { READINESS, OUTLETS, activeOutlets } from '../../lib/esthinkData'

// Simplified Release Gate (acceptance) checklist — mostly pending/in_progress
// at this stage of the pilot; G1/G6 already carried over from Stage 0 sign-off.
const GATES = [
  { id:'G1',  label:'MVP scope',            status:'done' },
  { id:'G2',  label:'Data end-to-end',      status:'in_progress' },
  { id:'G3',  label:'Methodology',          status:'pending' },
  { id:'G4',  label:'Intelligence',         status:'pending' },
  { id:'G5',  label:'Actionability',        status:'pending' },
  { id:'G6',  label:'Security/privacy',     status:'done' },
  { id:'G7',  label:'Reliability',          status:'pending' },
  { id:'G8',  label:'Reporting',            status:'pending' },
  { id:'G9',  label:'Operability',          status:'pending' },
  { id:'G10', label:'Pilot',                status:'pending' },
]
function statusBadge(status, style) {
  const [cls, label] = status === 'done' ? ['badge-up', 'Selesai']
    : status === 'in_progress' ? ['badge-info', 'Berjalan']
    : ['badge-unknown', 'Pending']
  return <span className={`badge ${cls}`} style={style}>{label}</span>
}

function ReadinessRow({ item, onMarkDone }) {
  return (
    <div style={{ display:'flex', alignItems:'center', gap:12, padding:'10px 2px', borderBottom:'1px solid var(--border-dim)' }}>
      {statusBadge(item.status, { flexShrink:0 })}
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontSize:12.5, color:'var(--text-100)', fontWeight:500 }}>{item.label}</div>
        <div style={{ fontSize:11, color:'var(--text-300)' }}>Owner: {item.owner}</div>
      </div>
      <div style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)', flexShrink:0, maxWidth:170, textAlign:'right', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }} title={item.evidence}>
        {item.evidence}
      </div>
      <button className="btn-sm-ghost" disabled={item.status === 'done'} onClick={onMarkDone} style={{ flexShrink:0 }}>Tandai selesai</button>
    </div>
  )
}

export default function EsthinkReadiness({ role }) {
  const { loading, error, ready, reload } = useMockLoad('ok')
  const [outlet, setOutlet] = useState('OUT-01')
  const [stages, setStages] = useState(() => READINESS.map(s => ({ ...s, items: s.items.map(it => ({ ...it })) })))
  const { show, node } = useToast()

  // ASSUMPTION: mock READINESS data isn't keyed per outlet — only the default
  // outlet (OUT-01) has a seeded checklist, so switching outlets demonstrates
  // the empty state per the build spec.
  const hasData = outlet === 'OUT-01'
  const outletName = OUTLETS.find(o => o.id === outlet)?.name || outlet

  const allItems = stages.flatMap(s => s.items)
  const doneCount = allItems.filter(it => it.status === 'done').length
  const pct = allItems.length ? Math.round((doneCount / allItems.length) * 100) : 0
  const activeStageIdx = (() => {
    const i = stages.findIndex(s => s.items.some(it => it.status !== 'done'))
    return i === -1 ? stages.length - 1 : i
  })()

  const markDone = (stageIdx, itemIdx) => {
    setStages(st => st.map((s, si) => si !== stageIdx ? s : {
      ...s, items: s.items.map((it, ii) => ii !== itemIdx ? it : { ...it, status:'done' }),
    }))
    show('Item ditandai selesai')
  }

  return (
    <EsthinkPage title="Implementation Readiness" subtitle="Checklist kesiapan & acceptance per outlet — evidence dan owner"
      actions={<OutletFilter outlets={activeOutlets()} value={outlet} onChange={setOutlet} allowAll={false}/>}>

      {loading && <div style={{ height:220 }}/>}
      {error && <ErrorState onRetry={reload}/>}

      {ready && !hasData && (
        <SectionCard>
          <EmptyState title="Belum ada readiness checklist untuk outlet ini"
            hint={`${outletName} belum memiliki data assessment/checklist tercatat. Pilih Kelapa Gading Flagship untuk melihat contoh checklist yang sudah berjalan.`}/>
        </SectionCard>
      )}

      {ready && hasData && (
        <>
          {/* Stage-flow strip — mirrors Overview's north-star pattern for a consistent module feel */}
          <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap', marginBottom:14, fontSize:11, color:'var(--text-300)' }}>
            <span style={{ fontFamily:'var(--font-mono)', letterSpacing:'.06em' }}>TAHAP IMPLEMENTASI</span>
            {stages.map((s, i) => (
              <span key={s.stage} style={{ display:'flex', alignItems:'center', gap:8 }}>
                {i > 0 && <ChevronRight size={12} style={{ color:'var(--border-bright)' }}/>}
                <span style={{ color: i === activeStageIdx ? '#5821B6' : 'var(--text-200)', fontWeight: i === activeStageIdx ? 700 : 500 }}>{s.stage}</span>
              </span>
            ))}
          </div>

          <div className="g21 mb-4">
            <SectionCard title="Ringkasan Kesiapan" sub={outletName}>
              <div style={{ display:'flex', alignItems:'center', gap:20, flexWrap:'wrap' }}>
                <div style={{ position:'relative', width:150, height:150, flexShrink:0 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <RadialBarChart cx="50%" cy="50%" innerRadius="72%" outerRadius="100%" barSize={13}
                      data={[{ value: pct, fill:'#5821B6' }]} startAngle={90} endAngle={-270}>
                      <PolarAngleAxis type="number" domain={[0, 100]} tick={false}/>
                      <RadialBar dataKey="value" cornerRadius={8} background={{ fill:'var(--bg-overlay)' }} isAnimationActive={false}/>
                    </RadialBarChart>
                  </ResponsiveContainer>
                  <div style={{ position:'absolute', inset:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', pointerEvents:'none' }}>
                    <div style={{ fontSize:24, fontFamily:'var(--font-display)', fontWeight:700, color:'#5821B6' }}>{pct}%</div>
                    <div style={{ fontSize:9.5, color:'var(--text-300)' }}>Kesiapan</div>
                  </div>
                </div>
                <div style={{ flex:1, minWidth:180 }}>
                  <div style={{ fontSize:13, color:'var(--text-100)', fontWeight:600, marginBottom:6 }}>Kesiapan {pct}%</div>
                  <div style={{ fontSize:12, color:'var(--text-300)', lineHeight:1.6, marginBottom:10 }}>
                    {doneCount} dari {allItems.length} item checklist selesai lintas {stages.length} tahap implementasi.
                  </div>
                  <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                    {stages.map(s => {
                      const d = s.items.filter(it => it.status === 'done').length
                      return <span key={s.stage} className="badge badge-unknown" style={{ fontSize:10 }}>{s.stage}: {d}/{s.items.length}</span>
                    })}
                  </div>
                </div>
              </div>
            </SectionCard>

            <SectionCard title="Release Gates" sub="G1–G10 acceptance checklist" pad={false}>
              <table className="table dtable">
                <thead><tr><th>Gate</th><th>Status</th></tr></thead>
                <tbody>
                  {GATES.map(g => (
                    <tr key={g.id}>
                      <td style={{ fontSize:12, color:'var(--text-200)' }}><b style={{ color:'var(--text-100)' }}>{g.id}</b> · {g.label}</td>
                      <td>{statusBadge(g.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </SectionCard>
          </div>

          {stages.map((s, si) => (
            <SectionCard key={s.stage} title={s.stage} style={{ marginBottom:16 }}>
              {s.items.map((it, ii) => (
                <ReadinessRow key={it.label} item={it} onMarkDone={() => markDone(si, ii)}/>
              ))}
              {s.stage.startsWith('2.') && (
                <div style={{ marginTop:12 }}>
                  <InlineNotice tone="info">Baseline 2–4 minggu diperlukan sebelum threshold & target numerik ditetapkan.</InlineNotice>
                </div>
              )}
            </SectionCard>
          ))}
        </>
      )}
      {node}
    </EsthinkPage>
  )
}
