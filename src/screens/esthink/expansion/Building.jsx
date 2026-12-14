import { Users, Wind, Car, Zap, Snowflake, Coins, Receipt } from 'lucide-react'
import { OpenInStudio } from '../bi/_ui'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts'
import { EsthinkPage, SectionCard, KpiCard, InlineNotice } from '../_shared'
import { BLD_FLOORS, BLD_PARKING, BLD_CHILLERS, BLD_FIN, BLD_AGING, METH, pct, rp, num } from '../../../lib/esthinkExpansion'

// ESTHINK v3.0 · Building / Commercial Property Domain Pack (Epic O) — 2 screen sesuai Appendix B.
// BMS dibaca read-only (ADR-31). Plat nomor parkir tidak disimpan.
const mono = { fontFamily:'var(--font-mono)' }
const IEQ = { co2:1000, tmin:20, tmax:26, rhmin:40, rhmax:60 }
const ieqBad = (f) => f.co2 > IEQ.co2 || f.temp < IEQ.tmin || f.temp > IEQ.tmax || f.rh < IEQ.rhmin || f.rh > IEQ.rhmax

export function BldOccupancyLive({ onNavigate }) {
  const occ = BLD_FLOORS.reduce((a, f) => a + f.occ, 0), cap = BLD_FLOORS.reduce((a, f) => a + f.cap, 0)
  const pUsed = BLD_PARKING.filter(p => !p.area.includes('Motor')).reduce((a, p) => a + p.used, 0), pCap = BLD_PARKING.filter(p => !p.area.includes('Motor')).reduce((a, p) => a + p.cap, 0)
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-bld-okupansi"/>} title="Okupansi & Utilitas Live" domain="Building" subtitle="Okupansi per lantai, status HVAC, IEQ, dan parkir · Mall Kelapa Gading">
      <InlineNotice tone="info">Status HVAC dibaca dari BMS secara read-only. ESTHINK tidak mengubah setpoint atau jadwal. Plat nomor kendaraan tidak disimpan.</InlineNotice>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(190px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="Okupansi gedung" value={num(occ)} sub={`${pct(occ / cap * 100)} dari kapasitas`} icon={Users} freshnessSec={30}/>
        <KpiCard label="Lantai IEQ di luar ambang" value={BLD_FLOORS.filter(ieqBad).length} sub={`CO₂ ≤ ${IEQ.co2} ppm · suhu ${IEQ.tmin}–${IEQ.tmax}°C`} tone="warn" icon={Wind}/>
        <KpiCard label="Utilisasi parkir mobil" value={pct(pUsed / pCap * 100)} sub={`${num(pUsed)} / ${num(pCap)} slot`} icon={Car}/>
      </div>
      <SectionCard title="Kondisi per lantai" sub="Okupansi dari turnstile/Vision, HVAC dan IEQ dari BMS">
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(230px, 1fr))', gap:10 }}>
          {BLD_FLOORS.map(f => { const bad = ieqBad(f), p = f.occ / f.cap * 100; return (
            <div key={f.floor} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${bad ? 'var(--warn)' : 'var(--up)'}` }}>
              <div style={{ display:'flex', justifyContent:'space-between' }}>
                <span style={{ fontSize:12.5, fontWeight:600 }}>{f.floor}</span>
                <span style={{ fontSize:10, fontWeight:700, color: f.hvac === 'ON' ? 'var(--up)' : 'var(--text-300)' }}>HVAC {f.hvac}</span>
              </div>
              <div style={{ ...mono, fontSize:20, fontWeight:700, marginTop:6 }}>{num(f.occ)}<span style={{ fontSize:12, color:'var(--text-300)' }}> / {num(f.cap)}</span></div>
              <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden', margin:'6px 0' }}><div style={{ width:`${Math.min(100, p)}%`, height:'100%', background:'var(--cyan)' }}/></div>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, color:'var(--text-300)' }}>
                <span style={{ color: f.co2 > IEQ.co2 ? 'var(--down)' : undefined }}>CO₂ {f.co2}</span>
                <span style={{ color: f.temp > IEQ.tmax || f.temp < IEQ.tmin ? 'var(--down)' : undefined }}>{String(f.temp).replace('.', ',')}°C</span>
                <span style={{ color: f.rh > IEQ.rhmax || f.rh < IEQ.rhmin ? 'var(--down)' : undefined }}>RH {f.rh}%</span>
              </div>
            </div>) })}
        </div>
      </SectionCard>
      <SectionCard title="Parkir" sub="Kendaraan terparkir ÷ kapasitas slot" style={{ marginTop:14 }}>
        <div style={{ display:'grid', gap:8 }}>
          {BLD_PARKING.map(p => { const v = p.used / p.cap * 100; return (
            <div key={p.area} style={{ display:'grid', gridTemplateColumns:'150px 1fr 120px', gap:10, alignItems:'center', fontSize:12 }}>
              <span>{p.area}</span>
              <div style={{ height:8, background:'var(--bg-overlay)', borderRadius:4, overflow:'hidden' }}><div style={{ width:`${v}%`, height:'100%', background: v > 85 ? 'var(--warn)' : 'var(--cyan)' }}/></div>
              <span style={{ ...mono, textAlign:'right' }}>{num(p.used)} / {num(p.cap)}</span>
            </div>) })}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

export function BldEnergyRevenue({ onNavigate }) {
  const kwh = BLD_FLOORS.reduce((a, f) => a + f.kwh, 0), m2 = BLD_FLOORS.reduce((a, f) => a + f.m2, 0)
  const waste = BLD_FLOORS.reduce((a, f) => a + f.lowOccWasteKwh, 0)
  const F = BLD_FIN, noi = F.opRevenue - F.opex
  return (
    <EsthinkPage actions={<OpenInStudio onNavigate={onNavigate} tpl="tpl-bld-energi"/>} title="Energi & Pendapatan Sewa" domain="Building" subtitle="EUI, pemborosan zona, efisiensi chiller, sewa per m², OPEX per pengunjung, collection, dan NOI · bulan berjalan">
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(180px, 1fr))', gap:12, marginBottom:14 }}>
        <KpiCard label="EUI (hari ini)" value={`${(kwh / m2).toFixed(2).replace('.', ',')} kWh/m²`} sub={`${num(kwh)} kWh · ${num(m2)} m² terkondisi`} icon={Zap} methodology={METH.eui}/>
        <KpiCard label="Pemborosan zona sepi" value={`${num(waste)} kWh`} sub="HVAC/lighting aktif saat okupansi rendah" tone="warn" icon={Zap}/>
        <KpiCard label="Sewa per m²" value={rp(F.rentRevenue / F.nlaLeased)} sub={`NLA tersewa ${num(F.nlaLeased)} m²`} icon={Coins} methodology={METH.rentM2}/>
        <KpiCard label="Leased occupancy" value={pct(F.nlaLeased / F.nlaTotal * 100)} sub="NLA tersewa ÷ total NLA" icon={Receipt}/>
        <KpiCard label="OPEX per pengunjung" value={rp(F.opex / F.visitors)} sub={`${num(F.visitors)} pengunjung`}/>
        <KpiCard label="Collection rate" value={pct(F.collected / F.billed * 100)} sub="tagihan diterima ÷ jatuh tempo" tone="warn"/>
        <KpiCard label="NOI" value={rp(noi)} sub={`${rp(noi / F.nlaTotal)} per m² · tanpa bunga & penyusutan`} tone="up" methodology={METH.noi}/>
      </div>
      <SectionCard title="Pemborosan energi per lantai" sub="kWh saat okupansi di bawah ambang sementara HVAC/lighting aktif (pre-cooling terjadwal dikecualikan)">
        <ResponsiveContainer width="100%" height={210}>
          <BarChart data={BLD_FLOORS} margin={{ top:8, right:8, left:0, bottom:0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb"/>
            <XAxis dataKey="floor" tick={{ fontSize:10 }}/><YAxis tick={{ fontSize:11 }}/><Tooltip/>
            <Bar dataKey="lowOccWasteKwh" name="kWh terbuang" isAnimationActive={false}>{BLD_FLOORS.map(f => <Cell key={f.floor} fill={f.lowOccWasteKwh > 100 ? '#ef4444' : '#0ea5e9'}/>)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </SectionCard>
      <SectionCard title="Efisiensi chiller" sub="kW listrik ÷ refrigeration ton (kW/RT); lebih rendah lebih efisien" style={{ marginTop:14 }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(200px, 1fr))', gap:10 }}>
          {BLD_CHILLERS.map(c => { const v = c.rt ? c.kw / c.rt : null; return (
            <div key={c.id} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${v == null ? 'var(--border-base)' : v > 0.75 ? 'var(--warn)' : 'var(--up)'}` }}>
              <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ fontSize:12.5, fontWeight:600 }}>{c.id}</span><Snowflake size={14} style={{ color:'var(--cyan)' }}/></div>
              <div style={{ ...mono, fontSize:20, fontWeight:700, marginTop:6 }}>{v == null ? 'N/A' : `${v.toFixed(2).replace('.', ',')} kW/RT`}</div>
              <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{v == null ? 'Chiller tidak beroperasi' : `${num(c.kw)} kW · ${num(c.rt)} RT`}</div>
            </div>) })}
        </div>
      </SectionCard>
      <SectionCard title="Aging tunggakan tenant" sub="Nilai tunggakan per bucket umur. Entitas komersial saja." style={{ marginTop:14 }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px, 1fr))', gap:10 }}>
          {BLD_AGING.map(t => { const tot = t.b0 + t.b30 + t.b60 + t.b90; return (
            <div key={t.tenant} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${t.b90 ? 'var(--down)' : t.b60 ? 'var(--warn)' : 'var(--up)'}` }}>
              <div style={{ fontSize:12.5, fontWeight:600 }}>{t.tenant}</div>
              <div style={{ ...mono, fontSize:18, fontWeight:700, margin:'4px 0 6px' }}>{rp(tot)}</div>
              {[['0–30', t.b0], ['31–60', t.b30], ['61–90', t.b60], ['> 90', t.b90]].map(([k, v]) => (
                <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize:11.5, color:'var(--text-300)' }}><span>{k} hari</span><span style={{ ...mono, color: v && k === '> 90' ? 'var(--down)' : 'var(--text-100)' }}>{v ? rp(v) : '—'}</span></div>
              ))}
            </div>) })}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}
