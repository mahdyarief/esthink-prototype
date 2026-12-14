import { useState, useEffect } from 'react'
import { Thermometer, Zap, Wind, AlertTriangle, ChevronRight, Building2, Gauge, Boxes, Activity } from 'lucide-react'
import ConnectorRegistry from '../components/ConnectorRegistry'
import { loadHcAssets, isColdUnit, isFacility, coldUnitStatus, unitReading, critOf } from '../lib/hcAssets'
import { ExcursionCases, CASE_STAGES, CASE_DECISIONS, openCaseOf, nextCaseCode, facilityStatus, hcThreshold } from '../lib/hcOps'
import { Field, Modal, SourceNote, NotAvailable, INPUT, SELECT, fmtWhen } from '../components/HcUi'
import { connectorsFor } from '../lib/connectors'
import { loadDomainNodes, flatten, descendantsOf, pathOf } from '../lib/locationHierarchy'

// ── Healthcare · Cold-Chain & Facility..026, berbasis hierarki ────
const sysColor = { 'HVAC & Utilities':'var(--cyan)', 'Medical Gas':'var(--up)', 'Critical Power':'var(--warn)', 'Environmental':'var(--cyan)', 'Facility Umum':'var(--text-200)' }
const ccColor = { ok:'var(--up)', warn:'var(--warn)', excursion:'var(--down)', nodata:'var(--text-300)' }
const ccLabel = { ok:'Normal', warn:'Mendekati batas', excursion:'Excursion', nodata:'Data tidak tersedia' }
const stLabel = { ok:'Normal', warn:'Perhatian', crit:'Kritikal', nodata:'Not Available' }
const stBadge = { ok:'badge-up', warn:'badge-warn', crit:'badge-critical', nodata:'badge-unknown' }


export default function HcColdchain({ tenantId }) {
  const [nodes, setNodes] = useState([])
  const [sel, setSel] = useState('')
  const [, setTick] = useState(0)   // dinaikkan saat connector berubah → kartu dihitung ulang
  const [caseForm, setCaseForm] = useState(null)
  useEffect(() => { const n = loadDomainNodes(tenantId, 'HC'); setNodes(n); setSel(n.find(x => x.levelCode === 'RUMAH_SAKIT')?.id || n[0]?.id || '') }, [tenantId])

  const rows = flatten(nodes)
  const selNode = nodes.find(n => n.id === sel)
  const path = selNode ? pathOf(nodes, sel) : []
  // Fasilitas dari Asset Registry (kelas Fasilitas & Utilitas, FR-HC-023..026). Aset yang
  // ditautkan ke lokasi tampil di scope lokasinya; yang belum ditautkan tampil di semua scope.
  // Cold-chain units dari HC Asset Registry (kelas Cold-chain Storage, FR-HC-019),
  // dinilai terhadap profil suhunya & status connector sensornya. Unit yang
  // ditautkan ke lokasi tampil di scope lokasinya; yang belum ditautkan tampil di semua scope.
  const scopeIds = new Set(selNode ? [sel, ...descendantsOf(nodes, sel).map(d => d.id)] : [])
  const connectors = connectorsFor(tenantId, 'hc')
  const inScope = (u) => !u.loc_node || !selNode || scopeIds.has(u.loc_node)
  const assets = loadHcAssets(tenantId).filter(isFacility).filter(inScope).map(f => ({ ...f, st: facilityStatus(f, connectors) }))
  const bySys = (sys) => assets.filter(a => a.sys === sys)
  const nWarn = assets.filter(a => a.st === 'warn').length
  const nCrit = assets.filter(a => a.st === 'crit').length
  const nNoData = assets.filter(a => a.st === 'nodata').length
  const coldUnits = loadHcAssets(tenantId).filter(isColdUnit)
    .filter(inScope)
    .map(u => ({ ...u, temp: unitReading(u), st: coldUnitStatus(u, connectors) }))
  const excursions = coldUnits.filter(c => c.st === 'excursion')
  const noData = coldUnits.filter(c => c.st === 'nodata')

  const kpis = [
    { l:'Facility Assets', v:assets.length, c:'var(--cyan)', ic:Boxes },
    { l:'Perlu Perhatian', v:nWarn, c:nWarn ? 'var(--warn)' : 'var(--up)', ic:AlertTriangle },
    { l:'Kritikal', v:nCrit, c:nCrit ? 'var(--down)' : 'var(--up)', ic:AlertTriangle },
    { l:'Not Available', v:nNoData, c:nNoData ? 'var(--warn)' : 'var(--up)', ic:Gauge },
  ]
  const cases = ExcursionCases.load(tenantId)
  const critMin = hcThreshold(tenantId, 'tempCritMin')
  const openCase = (u) => {
    ExcursionCases.add(tenantId, { code:nextCaseCode(tenantId), unitCode:u.code, unitName:u.name, storageCat:u.storageCat, peak:u.temp, limit:`${u.tMin}…${u.tMax}°C`, opened:new Date().toISOString(), stage:'Terbuka', ackBy:'', action:'', review:'', decision:'', source:'Sensor/Connector' })
    setTick(t => t + 1)
  }
  const saveCase = () => {
    const f = caseForm
    const stage = f.decision ? 'Selesai' : f.review ? 'Review Quality' : f.action ? 'Tindakan Korektif' : f.ackBy ? 'Diakui' : 'Terbuka'
    ExcursionCases.update(tenantId, f.id, { ackBy:f.ackBy, action:f.action, review:f.review, decision:f.decision, stage, closed: f.decision ? new Date().toISOString() : null })
    setCaseForm(null); setTick(t => t + 1)
  }
  const sysRows = (sys) => {
    const rows = bySys(sys)
    return rows.length ? rows.map(f => (
      <div key={f.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'9px 0', borderBottom:'1px solid var(--border-dim)' }}>
        <span style={{ flex:1, fontSize:12, color:'var(--text-100)' }}>{f.name}</span>
        <span style={{ fontSize:11, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{f.st === 'nodata' ? <NotAvailable/> : f.reading}</span>
        <span className={`badge ${stBadge[f.st]}`} style={{ fontSize:9 }}>{stLabel[f.st]}</span>
      </div>
    )) : <div style={{ fontSize:11.5, color:'var(--text-300)', fontStyle:'italic' }}>Belum ada aset. Daftarkan di Asset Registry.</div>
  }

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Healthcare · Cold-Chain & Facility</h1>
          <div className="page-sub">Facility assets, HVAC & utilities, medical gas, critical power & environmental — per hierarki lokasi</div>
        </div>
      </div>

      {/* Selector hierarki lokasi */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
          <Building2 size={13} style={{ color:'var(--cyan)' }}/> Lokasi (Hospital Hierarchy)
          <select className="select w-full" value={sel} onChange={e => setSel(e.target.value)} style={{ marginLeft:'auto', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'4px 8px', fontSize:11.5, color:'var(--text-100)', cursor:'pointer', maxWidth:260 }}>
            {rows.map(g => <option key={g.id} value={g.id}>{`${'  '.repeat(g.depth)}${g.name}`}</option>)}
          </select>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:4, flexWrap:'wrap', fontSize:10.5, color:'var(--text-300)' }}>
          {path.map((p, i) => <span key={i} style={{ display:'inline-flex', alignItems:'center', gap:4 }}>{i > 0 && <ChevronRight size={10}/>}<span style={{ color: i === path.length - 1 ? 'var(--cyan)' : 'var(--text-300)' }}>{p.name}</span></span>)}
          <span style={{ marginLeft:6 }}>· {assets.length} facility asset</span>
        </div>
      </div>

      {/* KPI strip */}
      <div className="g4 mb-4">
        {kpis.map(k => (
          <div key={k.l} className="kpi">
            <div className="kpi-label">{k.l}</div>
            <div className="kpi-value" style={{ color:k.c }}>{k.v}</div>
            <k.ic size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {/* 1) Facility Assets registry (per lokasi terpilih) */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><Boxes size={13} style={{ color:'var(--cyan)' }}/> Facility Assets — {selNode?.name}</div>
        {assets.length ? (
          <div style={{ overflowX:'auto' }}>
            <div className="table-container"><table className="table dtable" style={{ width:'100%' }}>
              <thead><tr><th>Kode</th><th>Aset</th><th>Sistem</th><th>Lokasi</th><th>Criticality</th><th>Bacaan Terakhir</th><th>Connector</th><th>Status</th></tr></thead>
              <tbody>
                {assets.map(a => (
                  <tr key={a.id}>
                    <td className="mono" style={{ color:'var(--cyan)' }}>{a.code}</td>
                    <td>{a.name}</td>
                    <td><span style={{ fontSize:11, color:sysColor[a.sys] }}>{a.sys}</span></td>
                    <td style={{ color:'var(--text-300)' }}>{a.ward || '—'}</td>
                    <td><span className={`badge ${critOf(a) === 'Tinggi' ? 'badge-warn' : 'badge-info'}`} style={{ fontSize:9 }}>{critOf(a)}</span></td>
                    <td className="mono" style={{ fontSize:11 }}>{a.st === 'nodata' ? <NotAvailable/> : a.reading}</td>
                    <td className="mono" style={{ fontSize:10.5, color:'var(--text-300)' }}>{a.connectorCode || 'belum ditautkan'}</td>
                    <td><span className={`badge ${stBadge[a.st]}`} style={{ fontSize:9 }}>{stLabel[a.st]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        ) : <div style={{ fontSize:11.5, color:'var(--text-300)', fontStyle:'italic' }}>Tidak ada facility asset pada node ini.</div>}
        <SourceNote>Asset Registry (kelas Fasilitas & Utilitas). Bacaan dari connector, nilai contoh di prototype.</SourceNote>
      </div>

      {/* Sistem kritis, dibaca dari aset fasilitas yang sama */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
        <div className="card p-[15px] gap-0"><div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><Wind size={13} style={{ color:'var(--cyan)' }}/> HVAC & Utilities Kritikal</div>{sysRows('HVAC & Utilities')}</div>
        <div className="card p-[15px] gap-0"><div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><Wind size={13} style={{ color:'var(--up)' }}/> Medical Gas</div>{sysRows('Medical Gas')}</div>
        <div className="card p-[15px] gap-0"><div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><Zap size={13} style={{ color:'var(--warn)' }}/> Critical Power</div>{sysRows('Critical Power')}</div>
        <div className="card p-[15px] gap-0"><div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><Activity size={13} style={{ color:'var(--cyan)' }}/> Environmental Monitoring</div>{sysRows('Environmental')}</div>
      </div>

      {/* Cold-Chain Monitoring (namesake page) */}
      <div className="card p-[15px] gap-0">
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><Thermometer size={13} style={{ color:'var(--cyan)' }}/> Cold-Chain Monitoring — {selNode?.name} (°C)</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12 }}>
          {coldUnits.length === 0 && <div style={{ gridColumn:'1 / -1', fontSize:12, color:'var(--text-300)', padding:'8px 0' }}>Belum ada unit cold-chain di lokasi ini. Daftarkan di Asset Registry dengan kelas Cold-chain Storage.</div>}
          {coldUnits.map(c => (
            <div key={c.id} style={{ background:'var(--bg-overlay)', border:`1px solid ${ccColor[c.st]}44`, borderRadius:8, padding:'12px 14px' }}>
              <div style={{ fontSize:11, color:'var(--text-300)', marginBottom:4 }}>{c.name} · {c.ward || '—'}</div>
              <div style={{ fontFamily:'var(--font-display)', fontSize:22, fontWeight:700, color:ccColor[c.st] }}>{c.st === 'nodata' ? '—' : `${c.temp}°C`}</div>
              <div style={{ fontSize:9.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:2 }}>rentang {c.tMin}…{c.tMax}°C · profil v{c.profileVer || 1}</div>
              <div style={{ fontSize:9.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:2 }}>{c.storageCat} · sensor {c.connectorCode || '—'}</div>
              <div style={{ fontSize:10, color:ccColor[c.st], fontFamily:'var(--font-mono)', marginTop:4, fontWeight:600 }}>{ccLabel[c.st]}</div>
            </div>
          ))}
        </div>
        {excursions.map(c => {
          const open = openCaseOf(cases, c.code)
          return (
            <div key={c.id} style={{ display:'flex', alignItems:'center', gap:10, marginTop:12, padding:'8px 12px', background:'var(--down-dim)', borderRadius:7 }}>
              <AlertTriangle size={13} style={{ color:'var(--down)' }}/>
              <span style={{ flex:1, fontSize:11.5, color:'var(--text-200)' }}>Excursion: <b>{c.name}</b> ({c.storageCat}), {c.temp}°C di luar {c.tMin}…{c.tMax}°C. Kritis setelah {critMin} menit.</span>
              {open ? <span className="badge badge-warn" style={{ fontSize:9 }}>{open.code} · {open.stage}</span>
                : <button className="btn btn-sm-primary" aria-label={`Buka kasus ${c.code}`} onClick={() => openCase(c)} style={{ padding:'3px 10px', fontSize:11 }}>Buka Kasus</button>}
            </div>
          )
        })}
        {noData.length > 0 && (
          <div style={{ display:'flex', alignItems:'center', gap:10, marginTop:8, padding:'8px 12px', background:'var(--bg-overlay)', border:'1px dashed var(--border-base)', borderRadius:7 }}>
            <AlertTriangle size={13} style={{ color:'var(--warn)' }}/>
            <span style={{ fontSize:11.5, color:'var(--text-200)' }}>{noData.length} unit tanpa data suhu ({noData.map(c => c.name).join(', ')}) — connector belum ditautkan, dinonaktifkan, atau gagal. Tidak dianggap patuh.</span>
          </div>
        )}
      </div>

      {/* Kasus excursion (FR-HC-022): status mengikuti bukti tindak lanjut */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginTop:16 }}>
        <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Kasus Excursion</span></div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Kasus</th><th>Unit</th><th>Dibuka</th><th>Puncak / Batas</th><th>Tahap</th><th>Tindakan</th><th>Keputusan Stok</th><th>Aksi</th></tr></thead>
          <tbody>
            {cases.length === 0 && <tr><td colSpan={8} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>Belum ada kasus. Buka dari peringatan excursion di atas.</td></tr>}
            {cases.map(c => (
              <tr key={c.id}>
                <td className="mono" style={{ color:'var(--cyan)' }}>{c.code}</td>
                <td style={{ fontSize:12 }}>{c.unitName}</td>
                <td style={{ fontSize:11, color:'var(--text-300)' }}>{fmtWhen(c.opened)}</td>
                <td className="mono" style={{ fontSize:11 }}>{c.peak}°C / {c.limit}</td>
                <td><span className={`badge ${c.stage === 'Selesai' ? 'badge-up' : 'badge-warn'}`} style={{ fontSize:9 }}>{c.stage}</span></td>
                <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{c.action || '—'}</td>
                <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{c.decision || '—'}</td>
                <td><button className="btn btn-sm-ghost" aria-label={`Tindak lanjut ${c.code}`} onClick={() => setCaseForm(c)} style={{ padding:'3px 8px', fontSize:11 }}>Tindak Lanjut</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <div style={{ padding:'0 16px 12px' }}><SourceNote>deteksi dari sensor; pengakuan, tindakan, review, dan keputusan stok diinput Farmasi/Lab/Bank Darah. ESOPT merekam keputusan, tidak mengambilnya.</SourceNote></div>
      </div>

      {caseForm && (
        <Modal title={`Tindak Lanjut ${caseForm.code} · ${caseForm.unitName}`} onClose={() => setCaseForm(null)} onSave={saveCase}>
          <Field label="Diakui oleh"><input className="input" value={caseForm.ackBy} onChange={e => setCaseForm(f => ({ ...f, ackBy:e.target.value }))}/></Field>
          <Field label="Tahapan alur"><input className="input" style={{ color:'var(--text-300)' }} readOnly value={CASE_STAGES.join(' → ')}/></Field>
          <Field label="Tindakan korektif" wide><input className="input" value={caseForm.action} onChange={e => setCaseForm(f => ({ ...f, action:e.target.value }))}/></Field>
          <Field label="Hasil review quality" wide><input className="input" value={caseForm.review} onChange={e => setCaseForm(f => ({ ...f, review:e.target.value }))}/></Field>
          <Field label="Keputusan stok (menutup kasus)" wide><select className="select w-full" value={caseForm.decision} onChange={e => setCaseForm(f => ({ ...f, decision:e.target.value }))}><option value="">— belum diputuskan —</option>{CASE_DECISIONS.map(d => <option key={d}>{d}</option>)}</select></Field>
        </Modal>
      )}

      {/* Connector Registry (FR-SPF-008, FR-HC-039) — wajib field allow-list */}
      <div style={{ marginTop:16 }}><ConnectorRegistry tenantId={tenantId} domain="hc" onChange={() => setTick(t => t + 1)}/></div>
    </div>
  )
}
