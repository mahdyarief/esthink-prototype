import SearchSelect from '../components/SearchSelect'
import { useState, useEffect, useMemo } from 'react'
import { Wallet, HeartPulse, Lightbulb, TrendingUp, PauseCircle, Plus, Trash2 } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts'
import { SourceNote, rp, INPUT, SELECT, Field, Modal } from '../components/HcUi'
import {
  computeBldFinance, replacementPriority, PRIORITY_WEIGHTS, HEALTH_WEIGHTS, HEALTH_BAND_MIN, BAND_C, QUALITY_C,
  recommendations, capacityRows, BAND_BADGE, Costs, COST_CATS, COST_SOURCES, nextCode, Spaces,
  baselineVersions, PRIORITY_WEIGHTS_VERSION,
} from '../lib/bldOps'
import { getFinanceSettings } from '../lib/api'

// ── Building · Finansial ───────────────────────────────────────
// Semua angka dihitung dari Gedung & Ruang, meter energi, Work Order, cost
// record, dan System Registry — bukan konstanta layar. Tarif/baseline dibaca dari
// Pengaturan Keuangan → Building. Wallboard Building TIDAK memuat angka ini.
const TABS = [
  ['fin', 'Dashboard Finansial', Wallet],
  ['health', 'Health & Replacement Priority', HeartPulse],
  ['cap', 'Capacity Planning', TrendingUp],
]
const jt = (n) => n == null ? 'N/A' : n >= 1e6 ? `Rp ${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits:1 })} jt` : rp(n)
const ACTION_C = { 'Ganti':'badge-critical', 'Perbaiki':'badge-warn', 'Inspeksi':'badge-warn', 'Retrofit hemat energi':'badge-info', 'Optimalkan ruang':'badge-info', 'Expand kapasitas':'badge-warn', 'Pertahankan':'badge-up' }
const SEV_C = { Kritis:'var(--down)', Tinggi:'var(--warn)', Sedang:'var(--text-200)', Info:'var(--text-300)' }

export default function BldFinance({ tenantId }) {
  const [tab, setTab] = useState('fin')
  const [fin, setFin] = useState(null)
  const [sel, setSel] = useState(null)
  useEffect(() => { getFinanceSettings(tenantId).then(d => setFin(d || {})).catch(() => setFin({})) }, [tenantId])

  const [costs, setCosts] = useState([])
  const [costForm, setCostForm] = useState(null)
  useEffect(() => { setCosts(Costs.load(tenantId)) }, [tenantId])
  const buildings = [...new Set(Spaces.load(tenantId).map(z => z.building))]
  const saveCost = () => { setCosts(Costs.add(tenantId, { ...costForm, amount:Number(costForm.amount) || 0, code: nextCode(costs, 'CR-B') })); setCostForm(null) }

  // `costs` ikut jadi dependensi: menambah/menghapus cost record langsung menghitung ulang.
  const f = useMemo(() => computeBldFinance(tenantId, fin), [tenantId, fin, costs])
  const prio = useMemo(() => replacementPriority(tenantId), [tenantId])
  const recs = useMemo(() => recommendations(tenantId, fin), [tenantId, fin, costs])
  const caps = useMemo(() => capacityRows(tenantId), [tenantId])
  const t = f.total
  const bVers = useMemo(() => baselineVersions(tenantId, f.intensity), [tenantId, f.intensity])
  const bVer = bVers[bVers.length - 1]
  const tgl = (iso) => new Date(iso + 'T00:00:00+07:00').toLocaleDateString('id-ID', { day:'numeric', month:'short', year:'numeric' })

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Building · Finansial</h1>
          <div className="page-sub">Biaya operasional gedung, health aset & prioritas penggantian, dan capacity planning — periode berjalan</div>
        </div>
        <span style={{ fontSize:11, color:'var(--text-300)' }}>Tarif {rp(f.tariff)}/kWh · baseline v{bVer.v} {f.intensity} kWh/m²/thn · vacant {rp(f.vacantRate)}/m²/bln</span>
      </div>

      <div style={{ display:'flex', gap:6, marginBottom:14, flexWrap:'wrap' }} role="tablist">
        {TABS.map(([k, l, Ic]) => <button key={k} role="tab" aria-selected={tab === k} className={`btn ${tab === k ? 'btn-sm-primary' : 'btn-sm-outline'}`} onClick={() => setTab(k)}><Ic size={13}/> {l}</button>)}
      </div>

      {tab === 'fin' && (<>
        <div className="card p-[15px] gap-0 mb-4" style={{ display:'flex', gap:24, alignItems:'center', flexWrap:'wrap' }}>
          <div style={{ flex:'1 1 260px' }}>
            <div style={{ fontSize:10.5, letterSpacing:'.06em', color:'var(--text-300)', fontWeight:600 }}>BUILDING OPERATING COST (BULAN BERJALAN)</div>
            <div style={{ fontSize:28, fontWeight:700, color:'var(--text-100)', fontFamily:'var(--font-mono)' }}>{jt(t.opCost)}</div>
            <div style={{ fontSize:11, color:'var(--text-300)' }}>Depresiasi + energi + compliance + maintenance + cleaning + keamanan + downtime · {t.m2.toLocaleString('id-ID')} m² usable</div>
          </div>
          {[['Cost per m²', t.perM2 == null ? 'N/A' : rp(t.perM2), 'FIN-L4-BLD-01'], ['Cost per Occupant', t.perOcc == null ? 'N/A' : rp(t.perOcc), 'FIN-L4-BLD-02']].map(([l, v, id]) => (
            <div key={l} style={{ minWidth:150 }}>
              <div style={{ fontSize:11, color:'var(--text-300)' }}>{l}</div>
              <div style={{ fontSize:18, fontWeight:700, fontFamily:'var(--font-mono)', color:'var(--cyan)' }}>{v}</div>
              <div style={{ fontSize:9.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{id}</div>
            </div>
          ))}
        </div>

        <div className="g4 mb-4">
          {[
            { l:'Energy Cost', v:jt(t.energyCost), c:'var(--warn)', s:`${Math.round(t.kwh).toLocaleString('id-ID')} kWh × tarif`, id:'FIN-L1-BLD-01' },
            { l:'Energy Waste vs Baseline', v:jt(t.waste), c: t.waste > 0 ? 'var(--down)' : 'var(--up)', s:`baseline ${jt(t.baseline)} · tidak pernah negatif`, id:'FIN-L2-BLD-02' },
            { l:'Vacant Space Cost', v:jt(t.vacantCost), c: t.vacantCost ? 'var(--warn)' : 'var(--up)', s:`${t.vacantM2} m² vacant × tarif/m²`, id:'FIN-L2-BLD-01' },
            { l:'Compliance & Certification', v:jt(t.compliance), c:'var(--cyan)', s:'inspeksi, sertifikasi ulang, pengujian', id:'FIN-L1-BLD-04' },
          ].map(k => (
            <div key={k.l} className="kpi">
              <div className="kpi-label">{k.l}</div>
              <div className="kpi-value" style={{ color:k.c, fontSize:17 }}>{k.v}</div>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4 }}>{k.s}</div>
              <div style={{ fontSize:9.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:2 }}>{k.id}</div>
            </div>
          ))}
        </div>

        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
          <div className="card p-[15px] gap-0">
            <div className="sect-lbl mb-3">Komponen Operating Cost per Gedung (Rp jt)</div>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={f.per.map(p => ({ name:p.building, ...Object.fromEntries(Object.entries(p.parts).map(([k, v]) => [k, +(v / 1e6).toFixed(1)])) }))}>
                <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                <XAxis dataKey="name" tick={{ fontSize:10, fill:'var(--text-300)' }} axisLine={false} tickLine={false}/>
                <YAxis tick={{ fontSize:10, fill:'var(--text-300)' }} axisLine={false} tickLine={false} width={34}/>
                <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11 }} formatter={v => [`Rp ${v} jt`]}/>
                <Legend wrapperStyle={{ fontSize:10 }}/>
                {Object.keys(f.per[0]?.parts || {}).map((k, i) => <Bar key={k} dataKey={k} stackId="a" fill={['#64748b', '#f59e0b', '#1e3aba', '#0ea5e9', '#10b981', '#8b5cf6', '#ef4444'][i]}/>)}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
            <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Energi per Lantai vs Baseline</span></div>
            <div className="table-container"><table className="table dtable">
              <thead><tr><th>Gedung · Lantai</th><th style={{ textAlign:'right' }}>m²</th><th style={{ textAlign:'right' }}>kWh</th><th style={{ textAlign:'right' }}>kWh/m²</th><th>Metode</th><th>Kualitas</th></tr></thead>
              <tbody>
                {f.floors.map(r => (
                  <tr key={r.building + r.floor}>
                    <td style={{ fontSize:12 }}>{r.building} · {r.floor}</td>
                    <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11 }}>{r.m2.toLocaleString('id-ID')}</td>
                    <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11 }}>{Math.round(r.kwh).toLocaleString('id-ID')}</td>
                    <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11, color: r.m2 && r.kwh / r.m2 > f.intensity / 12 ? 'var(--down)' : 'var(--text-200)' }}>{r.m2 ? (r.kwh / r.m2).toFixed(1) : '—'}</td>
                    <td style={{ fontSize:10.5, color:'var(--text-300)' }}>{r.method}</td>
                    <td><span className={`badge ${QUALITY_C[r.quality]}`} style={{ fontSize:9 }}>{r.quality}</span></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <div style={{ padding:'0 16px 10px' }}><SourceNote>meter energi (Energy & Environment). Baseline bulanan per lantai = {f.intensity}/12 = {(f.intensity / 12).toFixed(1)} kWh/m²; merah = di atas baseline. Baseline berversi: {bVers.map(b => `v${b.v} ${b.intensity} kWh/m²/thn sejak ${tgl(b.since)}`).join(' · ')}; versi baru terbentuk saat target di Pengaturan Keuangan diubah.</SourceNote></div>
          </div>
        </div>

        <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
          <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Ringkasan per Gedung</span></div>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Gedung</th><th style={{ textAlign:'right' }}>Usable m²</th><th style={{ textAlign:'right' }}>Energy Cost</th><th style={{ textAlign:'right' }}>Energy Waste</th><th style={{ textAlign:'right' }}>Vacant Cost</th><th style={{ textAlign:'right' }}>Compliance</th><th style={{ textAlign:'right' }}>Operating Cost</th><th style={{ textAlign:'right' }}>Cost/m²</th><th style={{ textAlign:'right' }}>Cost/Occupant</th></tr></thead>
            <tbody>
              {f.per.map(p => (
                <tr key={p.building}>
                  <td style={{ fontWeight:600, color:'var(--text-100)' }}>{p.building}</td>
                  {[p.m2.toLocaleString('id-ID'), jt(p.energyCost), jt(p.waste), jt(p.vacantCost), jt(p.compliance), jt(p.opCost), p.perM2 == null ? 'N/A' : rp(p.perM2), p.perOcc == null ? 'N/A' : rp(p.perOcc)].map((v, i) => (
                    <td key={i} style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11.5, color: i === 2 && p.waste > 0 ? 'var(--down)' : undefined }}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table></div>
          <div style={{ padding:'0 16px 10px' }}><SourceNote>Gedung & Ruang (luas usable, okupansi), meter energi, Work Order (biaya maintenance bulan berjalan), dan cost record (compliance, cleaning, keamanan, depresiasi, downtime). Tarif dari Pengaturan Keuangan → Building.</SourceNote></div>
        </div>

        <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginTop:16 }}>
          <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center' }}>
            <span className="sect-lbl">Cost Record Periode Berjalan</span>
            <button className="btn btn-sm-primary" style={{ marginLeft:'auto' }} onClick={() => setCostForm({ category:'Compliance', item:'', amount:'', building: buildings[0] || '', source:'Input manual' })}><Plus size={13}/> Tambah Cost Record</button>
          </div>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Kode</th><th>Kategori</th><th>Uraian</th><th>Gedung</th><th style={{ textAlign:'right' }}>Jumlah</th><th>Sumber</th><th></th></tr></thead>
            <tbody>
              {costs.length === 0 && <tr><td colSpan={7} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>Belum ada cost record</td></tr>}
              {costs.map(c => (
                <tr key={c.id}>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{c.code}</td>
                  <td><span className="tag" style={{ fontSize:9.5 }}>{c.category}</span></td>
                  <td style={{ fontSize:12, color:'var(--text-100)' }}>{c.item}</td>
                  <td style={{ fontSize:11.5 }}>{c.building}</td>
                  <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11.5 }}>{rp(c.amount)}</td>
                  <td style={{ fontSize:10.5, color:'var(--text-300)' }}>{c.source}</td>
                  <td><button className="btn btn-sm-ghost" aria-label={`Hapus ${c.code}`} onClick={() => setCosts(Costs.remove(tenantId, c.id))} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div style={{ padding:'0 16px 10px' }}><SourceNote>vendor inspeksi, kontrak vendor, ERP, atau input manual Facility Manager. Kategori Compliance dijumlahkan menjadi Compliance & Certification Cost; cleaning, keamanan, depresiasi, dan downtime masuk ke Building Operating Cost.</SourceNote></div>
        </div>
      </>)}

      {costForm && (
        <Modal title="Tambah Cost Record" onClose={() => setCostForm(null)} onSave={saveCost} canSave={!!costForm.item.trim() && Number(costForm.amount) > 0 && !!costForm.building}>
          <Field label="Kategori"><SearchSelect ariaLabel="Kategori biaya" value={costForm.category} onChange={v => setCostForm(c => ({ ...c, category:v }))} options={COST_CATS.map(x => ({ value:x, label:x }))}/></Field>
          <Field label="Gedung"><SearchSelect ariaLabel="Gedung biaya" value={costForm.building} onChange={v => setCostForm(c => ({ ...c, building:v }))} options={buildings.map(b => ({ value:b, label:b }))}/></Field>
          <Field label="Uraian" wide><input className="input" placeholder="cth. Riksa uji genset 500 kVA" value={costForm.item} onChange={e => setCostForm(c => ({ ...c, item:e.target.value }))}/></Field>
          <Field label="Jumlah periode berjalan (Rp)"><input className="input" type="number" min="0" value={costForm.amount} onChange={e => setCostForm(c => ({ ...c, amount:e.target.value }))}/></Field>
          <Field label="Sumber"><SearchSelect ariaLabel="Sumber biaya" value={costForm.source} onChange={v => setCostForm(c => ({ ...c, source:v }))} options={COST_SOURCES.map(x => ({ value:x, label:x }))}/></Field>
        </Modal>
      )}

      {tab === 'health' && (<>
        <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
          <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Building System Replacement Priority (FIN-L6-BLD-01)</span><span style={{ fontSize:11, color:'var(--text-300)', marginLeft:10 }}>klik baris untuk melihat faktor health</span></div>
          <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Rank</th><th>Sistem</th><th>Criticality</th><th>Health</th><th>Faktor terlemah</th>
              {Object.entries(PRIORITY_WEIGHTS).map(([k, w]) => <th key={k} style={{ textAlign:'right' }}>{({ health:'Health', failure:'Failure', cost:'Cost', downtime:'Downtime', criticality:'Critic.', compliance:'Compl.' })[k]} <span style={{ color:'var(--text-300)', fontWeight:400 }}>×{w}%</span></th>)}
              <th style={{ textAlign:'right' }}>Skor</th></tr></thead>
            <tbody>
              {prio.map(r => (
                <tr key={r.system.id} onClick={() => setSel(sel === r.system.id ? null : r.system.id)} style={{ cursor:'pointer', background: sel === r.system.id ? 'var(--bg-overlay)' : undefined }}>
                  <td style={{ fontFamily:'var(--font-mono)', fontWeight:700, color: r.rank === 1 ? 'var(--down)' : 'var(--text-200)' }}>#{r.rank}</td>
                  <td><span style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)' }}>{r.system.code}</span> <span style={{ fontSize:11, color:'var(--text-300)' }}>{r.system.type}</span></td>
                  <td style={{ fontSize:11 }}>{r.system.crit}</td>
                  <td><span style={{ fontFamily:'var(--font-mono)', fontWeight:700, color:BAND_C[r.health.band] }}>{r.health.score ?? 'N/A'}</span> <span style={{ fontSize:10, color:BAND_C[r.health.band] }}>{r.health.band}</span></td>
                  <td style={{ fontSize:11, color:'var(--text-300)' }}>{r.health.worst || '—'}</td>
                  {Object.keys(PRIORITY_WEIGHTS).map(k => <td key={k} style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{r.scores[k]}</td>)}
                  <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontWeight:700, color:'var(--text-100)' }}>{r.total}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          </div>
          <div style={{ padding:'0 16px 10px' }}><SourceNote>setiap skor dinormalisasi 0–100 sebelum dikali bobot. Health = 100 − health score; Failure = kegagalan 12 bln × 25; Cost & Downtime = relatif terhadap sistem termahal/terlama; sistem life-safety (fire, lift, escalator) selalu Criticality 100; Compliance = 100 bila sertifikat terkait Expired/Revoked, 60 bila Expiring Soon. Bobot usulan (B-08) versi {PRIORITY_WEIGHTS_VERSION.v}, berlaku sejak {tgl(PRIORITY_WEIGHTS_VERSION.since)}.</SourceNote></div>
        </div>

        {(() => {
          const r = prio.find(x => x.system.id === sel) || prio[0]
          if (!r) return null
          const h = r.health
          return (
            <div className="card p-[15px] gap-0">
              <div className="sect-lbl mb-3">Faktor Health Score — {r.system.code} ({r.system.type})</div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(200px, 1fr))', gap:12, marginBottom:10 }}>
                {Object.entries(h.factors).map(([k, v]) => (
                  <div key={k} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'10px 12px' }}>
                    <div style={{ fontSize:11, color:'var(--text-300)' }}>{v.label} <span style={{ fontFamily:'var(--font-mono)' }}>· bobot {HEALTH_WEIGHTS[k]}%</span></div>
                    <div style={{ fontSize:12, color:'var(--text-100)', margin:'4px 0' }}>{v.raw}</div>
                    <div style={{ height:5, background:'var(--bg-base, #0002)', borderRadius:3, overflow:'hidden' }}><div style={{ width:`${v.score ?? 0}%`, height:'100%', background: v.score == null ? 'transparent' : v.score >= 70 ? 'var(--up)' : v.score >= 45 ? 'var(--warn)' : 'var(--down)' }}/></div>
                    <div style={{ fontSize:11, fontFamily:'var(--font-mono)', marginTop:4, color: v.score == null ? 'var(--text-300)' : 'var(--text-200)' }}>{v.score == null ? 'Not Available — bobot dibagi ke faktor lain' : `skor ${Math.round(v.score)}`}</div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize:12, color:'var(--text-200)' }}>
                Health Score <b style={{ color:BAND_C[h.band], fontFamily:'var(--font-mono)' }}>{h.score ?? 'N/A'}</b> → <b style={{ color:BAND_C[h.band] }}>{h.band}</b>. Ambang "Baik" untuk criticality {r.system.crit}: ≥ {HEALTH_BAND_MIN[r.system.crit] ?? 70}; "Buruk" bila di bawah ambang − 25.
                Dokumentasi: {['manual', 'garansi', 'asbuilt'].map(d => `${d === 'asbuilt' ? 'as-built' : d} ${h.profile.docs?.[d] ? '✓' : '✗'}`).join(' · ')}
              </div>
              {(() => { const mine = recs.filter(x => String(x.target).split(', ').includes(r.system.code)); return (
                <div style={{ fontSize:12, color:'var(--text-200)', marginTop:6 }}>Rekomendasi: {mine.length ? mine.map((x, i) => <span key={i}><span className={`badge ${ACTION_C[x.action] || 'badge-info'}`} style={{ fontSize:9, marginRight:5 }}>{x.action}</span>{x.why}{i < mine.length - 1 ? ' · ' : ''}</span>) : <span style={{ color:'var(--text-300)' }}>belum ada rekomendasi untuk sistem ini</span>}</div>
              ) })()}
              <SourceNote>System Registry (tanggal pasang, jam operasi dari BMS, kondisi inspeksi terakhir, kegagalan dari Work Order 12 bulan). Criticality tidak mengubah skor kondisi, tetapi menaikkan ambang aman — usulan menjawab catatan GAP "kurang clear cara menghitung health score" (B-07).</SourceNote>
            </div>
          )
        })()}
      </>)}

      {tab === 'cap' && (
        <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
          <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Capacity Planning — Ruang, Listrik & Utilitas</span></div>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Gedung</th><th>Resource</th><th style={{ textAlign:'right' }}>Terpakai</th><th style={{ textAlign:'right' }}>Kapasitas</th><th>Utilisasi</th><th style={{ textAlign:'right' }}>Tren/bln</th><th style={{ textAlign:'right' }}>Time-to-Fill</th><th>Risk Band</th><th>Rekomendasi</th></tr></thead>
            <tbody>
              {caps.map(c => (
                <tr key={c.code}>
                  <td style={{ fontSize:12 }}>{c.building}</td>
                  <td style={{ fontSize:12, color:'var(--text-100)' }}>{c.resource}{c.derived && <span style={{ fontSize:9.5, color:'var(--text-300)' }}> · dari Gedung & Ruang</span>}</td>
                  <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11 }}>{c.used.toLocaleString('id-ID')} {c.unit}</td>
                  <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11 }}>{c.capacity.toLocaleString('id-ID')} {c.unit}</td>
                  <td>
                    <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                      <div style={{ width:70, height:5, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}><div style={{ width:`${Math.min(100, c.util)}%`, height:'100%', background: c.band === 'High' ? 'var(--down)' : c.band === 'Medium' ? 'var(--warn)' : 'var(--up)' }}/></div>
                      <span style={{ fontFamily:'var(--font-mono)', fontSize:11 }}>{c.util.toFixed(0)}%</span>
                    </div>
                  </td>
                  <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>+{c.growthPerMo} poin</td>
                  <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11 }}>{c.ttf == null ? '—' : `${c.ttf.toFixed(0)} bln`}</td>
                  <td><span className={`badge ${BAND_BADGE[c.band]}`} style={{ fontSize:9 }}>{c.band}</span></td>
                  <td style={{ fontSize:11, color:'var(--text-200)' }}>{c.rec}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div style={{ padding:'0 16px 10px' }}><SourceNote>Time-to-Fill = (100% − utilisasi) / tren poin per bulan (6 bulan terakhir), selaras Capacity Planning IT. Risk Band High bila Time-to-Fill &lt; 6 bln atau utilisasi ≥ 90%; Medium &lt; 12 bln atau ≥ 75%. Rekomendasi Expand/Retrofit tampil di AI & Analytics.</SourceNote></div>
        </div>
      )}
    </div>
  )
}
