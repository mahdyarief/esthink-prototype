import { useState } from 'react'
import { OpenInStudio } from '../bi/_ui'
import { Clock, Users, Pill, Siren, BedDouble, Wallet, HeartPulse } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine, Cell } from 'recharts'
import { EsthinkPage, SectionCard, KpiCard, InlineNotice } from '../_shared'
import { HC_SITES, HC_POLI, HC_PHARMACY, HC_IGD, HC_FLOW, HC_LOV, HC_WARD, HC_STAFF, HC_CLAIMS, METH, pct, rp } from '../../../lib/esthinkExpansion'

// ESTHINK v3.0 · Healthcare Domain Pack (Epic M) — 3 screen sesuai Appendix B.
// Data agregat & ter-de-identifikasi (PII Scrubber di connector SIMRS, ADR-30).
const mono = { fontFamily:'var(--font-mono)' }
const SiteFilter = ({ value, onChange }) => (
  <select aria-label="Pilih site" value={value} onChange={e => onChange(e.target.value)} className="select" style={{ width:'auto', minWidth:200 }}>
    <option value="">Semua site</option>
    {HC_SITES.map(s => <option key={s}>{s}</option>)}
  </select>
)
const PrivacyNote = () => (
  <InlineNotice tone="info">Data agregat dan ter-de-identifikasi. Identitas pasien dibuang di connector (PII Scrubber); ESTHINK tidak menilai kinerja dokter atau staf individual.</InlineNotice>
)

export function HcQueue({ onNavigate }) {
  const [site, setSite] = useState('')
  const rows = HC_POLI.filter(p => !site || p.site === site)
  const over = rows.filter(p => p.median > 60).length
  return (
    <EsthinkPage title="Antrean & Okupansi Unit" domain="Healthcare" subtitle="Waktu tunggu per poli dibandingkan SPM RS, antrean live, dan okupansi ruang tunggu"
      actions={<><SiteFilter value={site} onChange={setSite}/><OpenInStudio onNavigate={onNavigate} tpl="tpl-hc-antrean"/></>}>
      <PrivacyNote/>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(190px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="Poli melewati target" value={`${over} / ${rows.length}`} sub="median tunggu > 60 menit" tone={over ? 'warn' : 'up'} icon={Clock} methodology={METH.waitOpd}/>
        <KpiCard label="Tunggu obat jadi" value={`${HC_PHARMACY.jadi.median} mnt`} sub={`target ≤ ${HC_PHARMACY.jadi.target} mnt`} tone="up" icon={Pill} methodology={METH.pharmacy}/>
        <KpiCard label="Tunggu obat racikan" value={`${HC_PHARMACY.racikan.median} mnt`} sub={`target ≤ ${HC_PHARMACY.racikan.target} mnt`} tone="warn" icon={Pill} methodology={METH.pharmacy}/>
        <KpiCard label="Waktu tanggap IGD" value={`${String(HC_IGD.median).replace('.', ',')} mnt`} sub={`target ≤ ${HC_IGD.target} mnt · ${HC_IGD.visitsToday} kunjungan hari ini`} tone="up" icon={Siren} methodology={METH.igd}/>
      </div>
      <SectionCard title="Waktu tunggu rawat jalan per poli" sub="Median dan P90 (menit). Garis = target SPM 60 menit [PROPOSED].">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={rows} margin={{ top:8, right:8, left:0, bottom:0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb"/>
            <XAxis dataKey="poli" tick={{ fontSize:11 }}/><YAxis tick={{ fontSize:11 }}/><Tooltip/>
            <ReferenceLine y={60} stroke="#ef4444" strokeDasharray="4 4"/>
            <Bar dataKey="median" name="Median" isAnimationActive={false}>{rows.map(r => <Cell key={r.poli} fill={r.median > 60 ? '#f59e0b' : '#0ea5e9'}/>)}</Bar>
            <Bar dataKey="p90" name="P90" fill="#c4b5fd" isAnimationActive={false}/>
          </BarChart>
        </ResponsiveContainer>
      </SectionCard>
      <SectionCard title="Antrean live & okupansi ruang tunggu" sub="Hitungan antrean dari SIMRS atau metadata Vision per service point" style={{ marginTop:14 }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:10 }}>
          {rows.map(p => (
            <div key={p.site + p.poli} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${p.median > 60 ? 'var(--warn)' : 'var(--up)'}` }}>
              <div style={{ fontSize:12.5, fontWeight:600, color:'var(--text-100)' }}>{p.poli}</div>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:8 }}>{p.site}</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                <div><div style={{ fontSize:10, color:'var(--text-300)' }}>Antrean</div><div style={{ ...mono, fontSize:18, fontWeight:700 }}>{p.queue}</div></div>
                <div><div style={{ fontSize:10, color:'var(--text-300)' }}>Ruang tunggu</div><div style={{ ...mono, fontSize:18, fontWeight:700, color: p.waitRoom > 85 ? 'var(--down)' : 'var(--text-100)' }}>{p.waitRoom}%</div></div>
              </div>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:8 }}>Sumber: {p.source} · {p.measured ? 'terukur' : 'proxy'}</div>
            </div>
          ))}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

export function HcFlow({ onNavigate }) {
  const late = HC_FLOW.filter(s => s.median > s.target)
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-hc-antrean"/>} title="Alur Pasien" domain="Healthcare" subtitle="Waktu per tahap, length of visit, dan tahap yang terlambat (rawat jalan)">
      <PrivacyNote/>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(190px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="Length of visit (median)" value={`${HC_LOV.median} mnt`} sub={`P90 ${HC_LOV.p90} mnt`} icon={Clock} methodology={{ formula:'Keluar − registrasi per encounter key', coverage:'Encounter dengan timestamp lengkap', freshness:'Agregat 15 menit', caveat:'Tahap tanpa timestamp ditandai incomplete.' }}/>
        <KpiCard label="Tahap terlambat" value={late.length} sub="median di atas target tahap" tone={late.length ? 'warn' : 'up'}/>
        <KpiCard label="Encounter incomplete" value={`${HC_LOV.incomplete}%`} sub="tahap tanpa timestamp" tone="warn" quality="partial"/>
      </div>
      <SectionCard title="Waktu per tahap alur" sub="Median menit per tahap dibandingkan target tahap">
        <div style={{ display:'grid', gap:10 }}>
          {HC_FLOW.map((s, i) => {
            const isLate = s.median > s.target, w = Math.min(100, s.median / 45 * 100)
            return (
              <div key={s.stage} style={{ display:'grid', gridTemplateColumns:'28px 1fr 90px', gap:10, alignItems:'center' }}>
                <span style={{ ...mono, fontSize:12, color:'var(--text-300)' }}>{i + 1}</span>
                <div>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                    <span style={{ color:'var(--text-100)' }}>{s.stage}</span>
                    <span style={{ color:'var(--text-300)' }}>target {s.target} mnt</span>
                  </div>
                  <div style={{ height:8, background:'var(--bg-overlay)', borderRadius:4, overflow:'hidden' }}><div style={{ width:`${w}%`, height:'100%', background: isLate ? 'var(--warn)' : 'var(--cyan)', borderRadius:4 }}/></div>
                </div>
                <span style={{ ...mono, fontSize:14, fontWeight:700, textAlign:'right', color: isLate ? 'var(--warn)' : 'var(--text-100)' }}>{s.median} mnt</span>
              </div>
            )
          })}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

export function HcEfficiency({ onNavigate }) {
  const claimTotal = HC_CLAIMS.reduce((a, c) => a + c.diajukan, 0)
  const pendDisp = HC_CLAIMS.reduce((a, c) => a + c.pending + c.dispute, 0)
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-hc-efisiensi"/>} title="Efisiensi SDM & Tempat Tidur" domain="Healthcare" subtitle="Biaya SDM per pasien, rasio tenaga, BOR/ALOS, pendapatan per TT, dan discharge delay">
      <PrivacyNote/>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(180px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="BOR" value={pct(HC_WARD.bor)} sub={`${HC_WARD.beds} TT · ideal 60–85%`} tone="up" icon={BedDouble} methodology={METH.bor}/>
        <KpiCard label="ALOS" value={`${String(HC_WARD.alos).replace('.', ',')} hari`} sub={`n = ${HC_WARD.alosSample} pasien keluar`} icon={BedDouble} methodology={METH.alos}/>
        <KpiCard label="Discharge-to-bed-ready" value={`${String(HC_WARD.dischargeDelayH).replace('.', ',')} jam`} sub="median TT siap − instruksi pulang" tone="warn" quality="partial"/>
        <KpiCard label="Pendapatan per TT" value={rp(HC_WARD.revPerBed)} sub="bulan berjalan" icon={Wallet} methodology={METH.revPerBed}/>
        <KpiCard label="Biaya SDM per pasien" value={rp(HC_WARD.sdmPerPx)} sub="agregat unit (HRIS)" icon={Users} methodology={METH.sdmPerPx}/>
        <KpiCard label="Klaim pending + dispute" value={pct(pendDisp / claimTotal * 100)} sub={`${rp(pendDisp)} dari ${rp(claimTotal)}`} tone="warn" icon={HeartPulse}/>
      </div>
      <SectionCard title="Rasio tenaga per pasien per shift" sub="Roster HRIS ÷ pasien per shift. Sinyal pendukung, bukan dasar penjadwalan otomatis.">
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(200px, 1fr))', gap:10 }}>
          {HC_STAFF.map(s => { const ratio = s.patients / s.staff; return (
            <div key={s.unit + s.shift} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${ratio > 6 ? 'var(--warn)' : 'var(--up)'}` }}>
              <div style={{ fontSize:12.5, fontWeight:600 }}>{s.unit}</div>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:6 }}>Shift {s.shift}</div>
              <div style={{ ...mono, fontSize:20, fontWeight:700 }}>1 : {ratio.toFixed(1).replace('.', ',')}</div>
              <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{s.staff} staf · {s.patients} pasien</div>
            </div>) })}
        </div>
      </SectionCard>
      <SectionCard title="Piutang klaim per penjamin" sub="Agregat tanpa identitas pasien" style={{ marginTop:14 }}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={HC_CLAIMS.map(c => ({ payer:c.payer, Dibayar:c.dibayar / 1e6, Pending:c.pending / 1e6, Dispute:c.dispute / 1e6 }))} margin={{ top:8, right:8, left:0, bottom:0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb"/>
            <XAxis dataKey="payer" tick={{ fontSize:11 }}/><YAxis tick={{ fontSize:11 }} unit=" jt"/><Tooltip/>
            <Bar dataKey="Dibayar" stackId="a" fill="#10b981" isAnimationActive={false}/>
            <Bar dataKey="Pending" stackId="a" fill="#f59e0b" isAnimationActive={false}/>
            <Bar dataKey="Dispute" stackId="a" fill="#ef4444" isAnimationActive={false}/>
          </BarChart>
        </ResponsiveContainer>
      </SectionCard>
    </EsthinkPage>
  )
}
