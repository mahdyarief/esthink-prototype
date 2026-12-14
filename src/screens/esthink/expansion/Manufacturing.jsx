import { Factory, ShieldAlert, HardHat, Timer, Coins, Gauge } from 'lucide-react'
import { OpenInStudio } from '../bi/_ui'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { EsthinkPage, SectionCard, KpiCard, InlineNotice } from '../_shared'
import { MFG_LINES, MFG_PARETO, MFG_RELIABILITY, MFG_PPE_ZONES, oeeOf, METH, pct, rp, num } from '../../../lib/esthinkExpansion'

// ESTHINK v3.0 · Manufacturing Domain Pack (Epic N) — 2 screen sesuai Appendix B.
// Integrasi OT read-only lewat Edge Protocol Gateway (ADR-31): tidak ada write-back ke PLC/MES.
const mono = { fontFamily:'var(--font-mono)' }
const STATE = { RUN:['Berjalan', 'var(--up)'], IDLE:['Idle', 'var(--warn)'], DOWN:['Down', 'var(--down)'] }
const ReadOnly = () => <InlineNotice tone="info">Data mesin dibaca dari PLC/MES lewat gateway read-only. ESTHINK tidak mengirim perintah ke mesin.</InlineNotice>

export function MfgLineLive({ onNavigate }) {
  const down = MFG_LINES.filter(l => l.state === 'DOWN').length
  const intrusions = MFG_LINES.reduce((a, l) => a + l.intrusion, 0)
  const outTotal = MFG_LINES.reduce((a, l) => a + l.output, 0), tgtTotal = MFG_LINES.reduce((a, l) => a + l.target, 0)
  const ppeValid = MFG_PPE_ZONES.reduce((a, z) => a + z.valid, 0), ppeOk = MFG_PPE_ZONES.reduce((a, z) => a + z.ok, 0)
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-mfg-mutu"/>} title="Status Lini & K3 Live" domain="Manufacturing" subtitle="State mesin, output vs target, kepatuhan APD per zona, dan intrusi zona bahaya · Pabrik Cikarang">
      <ReadOnly/>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(190px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="Lini down" value={`${down} / ${MFG_LINES.length}`} tone={down ? 'down' : 'up'} icon={Factory} freshnessSec={20}/>
        <KpiCard label="Output vs target (shift)" value={pct(outTotal / tgtTotal * 100)} sub={`${num(outTotal)} dari ${num(tgtTotal)} unit`} tone="warn" icon={Gauge}/>
        <KpiCard label="Kepatuhan APD" value={pct(ppeOk / ppeValid * 100)} sub={`${num(ppeValid)} observasi valid`} icon={HardHat} methodology={METH.ppe}/>
        <KpiCard label="Intrusi zona bahaya" value={intrusions} sub="saat mesin aktif · tanpa identitas" tone={intrusions ? 'down' : 'up'} icon={ShieldAlert}/>
      </div>
      <SectionCard title="Status lini" sub="State mesin dari PLC/MES, output terhadap target shift, dan cakupan operator">
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(230px, 1fr))', gap:10 }}>
          {MFG_LINES.map(l => { const [lab, col] = STATE[l.state]; const p = l.output / l.target * 100; return (
            <div key={l.line} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${col}` }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <span style={{ fontSize:12.5, fontWeight:600 }}>{l.line}</span>
                <span style={{ fontSize:10, fontWeight:700, color:col, textTransform:'uppercase' }}>{lab}</span>
              </div>
              <div style={{ ...mono, fontSize:20, fontWeight:700, marginTop:8 }}>{num(l.output)}<span style={{ fontSize:12, color:'var(--text-300)' }}> / {num(l.target)}</span></div>
              <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden', margin:'6px 0' }}><div style={{ width:`${Math.min(100, p)}%`, height:'100%', background:col }}/></div>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, color:'var(--text-300)' }}>
                <span>Operator {l.operators}</span><span>APD {l.ppe}%</span><span style={{ color: l.intrusion ? 'var(--down)' : undefined }}>Intrusi {l.intrusion}</span>
              </div>
            </div>) })}
        </div>
      </SectionCard>
      <SectionCard title="Kepatuhan APD per zona" sub="Observasi patuh ÷ observasi valid. Agregat zona, tanpa identitas pekerja." style={{ marginTop:14 }}>
        <div style={{ display:'grid', gap:8 }}>
          {MFG_PPE_ZONES.map(z => { const v = z.ok / z.valid * 100; return (
            <div key={z.zone} style={{ display:'grid', gridTemplateColumns:'160px 1fr 70px', gap:10, alignItems:'center', fontSize:12 }}>
              <span>{z.zone}</span>
              <div style={{ height:8, background:'var(--bg-overlay)', borderRadius:4, overflow:'hidden' }}><div style={{ width:`${v}%`, height:'100%', background: v < 90 ? 'var(--warn)' : 'var(--up)' }}/></div>
              <span style={{ ...mono, textAlign:'right', fontWeight:700 }}>{pct(v)}</span>
            </div>) })}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

export function MfgOee({ onNavigate }) {
  const rows = MFG_LINES.map(l => ({ l, o: oeeOf(l) }))
  const plantOee = rows.reduce((a, r) => a + r.o.oee, 0) / rows.length
  const lostCost = MFG_LINES.reduce((a, l) => a + Math.max(0, l.target - l.output) * l.margin, 0)
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-mfg-oee"/>} title="OEE & Biaya Downtime" domain="Manufacturing" subtitle="OEE per komponen (ISO 22400-2), pareto downtime, MTBF/MTTR, dan estimasi biaya downtime">
      <ReadOnly/>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(190px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="OEE plant (rata-rata lini)" value={pct(plantOee * 100)} icon={Gauge} methodology={METH.oee}/>
        <KpiCard label="Unplanned downtime" value={`${MFG_PARETO.reduce((a, p) => a + p.min, 0)} mnt`} sub="hari ini, semua lini" tone="warn" icon={Timer}/>
        <KpiCard label="Estimasi biaya downtime" value={rp(lostCost)} sub="output hilang × kontribusi margin" tone="down" icon={Coins} methodology={METH.dtCost}/>
      </div>
      <SectionCard title="OEE per lini" sub="Availability × Performance × Quality">
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(230px, 1fr))', gap:10 }}>
          {rows.map(({ l, o }) => (
            <div key={l.line} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${o.oee < 0.6 ? 'var(--down)' : o.oee < 0.75 ? 'var(--warn)' : 'var(--up)'}` }}>
              <div style={{ fontSize:12.5, fontWeight:600 }}>{l.line}</div>
              <div style={{ ...mono, fontSize:22, fontWeight:700, margin:'6px 0' }}>{pct(o.oee * 100)}</div>
              {[['Availability', o.A], ['Performance', o.P], ['Quality', o.Q]].map(([k, v]) => (
                <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize:11.5, color:'var(--text-300)' }}><span>{k}</span><span style={{ ...mono, color:'var(--text-100)' }}>{pct(v * 100)}</span></div>
              ))}
            </div>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="Pareto penyebab downtime" sub="Kode alasan dari MES atau catatan tindakan (menit, hari ini)" style={{ marginTop:14 }}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={MFG_PARETO} layout="vertical" margin={{ top:4, right:12, left:40, bottom:0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb"/>
            <XAxis type="number" tick={{ fontSize:11 }}/><YAxis type="category" dataKey="reason" width={190} tick={{ fontSize:11 }}/><Tooltip/>
            <Bar dataKey="min" name="Menit" fill="#f59e0b" isAnimationActive={false}/>
          </BarChart>
        </ResponsiveContainer>
      </SectionCard>
      <SectionCard title="Keandalan lini (30 hari)" sub="MTBF dan MTTR; minimal 3 kegagalan, kurang dari itu N/A" style={{ marginTop:14 }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:10 }}>
          {MFG_RELIABILITY.map(r => { const ok = r.failures >= 3; return (
            <div key={r.line} className="card px-[14px] py-[12px]">
              <div style={{ fontSize:12.5, fontWeight:600, marginBottom:6 }}>{r.line}</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                <div><div style={{ fontSize:10, color:'var(--text-300)' }}>MTBF</div><div style={{ ...mono, fontSize:16, fontWeight:700 }}>{ok ? `${(r.runH / r.failures).toFixed(1).replace('.', ',')} j` : 'N/A'}</div></div>
                <div><div style={{ fontSize:10, color:'var(--text-300)' }}>MTTR</div><div style={{ ...mono, fontSize:16, fontWeight:700 }}>{ok ? `${(r.repairH / r.failures).toFixed(1).replace('.', ',')} j` : 'N/A'}</div></div>
              </div>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:6 }}>{r.failures} kegagalan{ok ? '' : ' · di bawah minimum 3 event'}</div>
            </div>) })}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}
