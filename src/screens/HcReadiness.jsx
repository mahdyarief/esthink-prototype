import { useState, useEffect } from 'react'
import { Activity, Boxes, HeartPulse, ClipboardCheck, Plus, Edit2 } from 'lucide-react'
import {
  loadReadiness, DeviceHealth, CssdSets, CSSD_STATES, Rooms, ROOM_TEMPLATES, roomStatus, utilizationByWard,
  Checklists, Cleaning, CLEAN_STATES, CRITERIA, templateFor, facilityStatus, hcThreshold,
} from '../lib/hcOps'
import { loadHcAssets, isFacility, readinessLabel, readinessBadge } from '../lib/hcAssets'
import { connectorsFor } from '../lib/connectors'
import { Field, Modal, SourceNote, NotAvailable, INPUT, SELECT, fmtWhen } from '../components/HcUi'

// ── Healthcare · Readiness & Device Health (FR-HC-006..010, 016..018) ────────
// Semua angka dibaca dari catatan: checklist & kalibrasi untuk readiness,
// check-in/out untuk utilization, input petugas untuk CSSD & kebersihan ruang.
const cssdColor = { ok:'var(--up)', warn:'var(--warn)', crit:'var(--down)' }
const EMPTY_SET = { name:'', state:'Steril', qty:'', source:'Input manual' }
const EMPTY_ROOM = { name:'', type:'Ruang Operasi', assets:'', clean:true, source:'Input manual' }

export default function HcReadiness({ tenantId }) {
  const [tick, setTick] = useState(0)
  const [sets, setSets] = useState([])
  const [rooms, setRooms] = useState([])
  const [setForm, setSetForm] = useState(null)
  const [roomForm, setRoomForm] = useState(null)
  const [checkFor, setCheckFor] = useState(null)   // { asset, answers, by, clean }
  useEffect(() => { setSets(CssdSets.load(tenantId)); setRooms(Rooms.load(tenantId)) }, [tenantId, tick])

  const list = loadReadiness(tenantId)
  const connectors = connectorsFor(tenantId, 'hc')
  const devices = DeviceHealth.load(tenantId)
  const util = utilizationByWard(tenantId, list)
  const utilHigh = hcThreshold(tenantId, 'utilHighPct')
  const facilities = loadHcAssets(tenantId).filter(isFacility).map(f => ({ ...f, status: facilityStatus(f, connectors) }))
  const connOK = (d) => { const c = connectors.find(x => x.code === d.connectorCode); return c && c.status !== 'disabled' && c.status !== 'failed' }

  const openCheck = (a) => {
    const prev = a.calc.check?.answers || {}
    const crit = templateFor(tenantId, a).crit.filter(([k]) => !CRITERIA[k].auto)
    setCheckFor({ asset:a, crit, answers:Object.fromEntries(crit.map(([k]) => [k, prev[k] !== false])), by:'', clean:'Bersih' })
  }
  const saveCheck = () => {
    const { asset, answers, by, clean } = checkFor
    Checklists.add(tenantId, { assetCode:asset.code, at:new Date().toISOString(), by, answers, source:'Input manual' })
    Cleaning.add(tenantId, { assetCode:asset.code, state:clean, at:new Date().toISOString(), by, source:'Input manual' })
    setCheckFor(null); setTick(t => t + 1)
  }
  const saveSet = () => {
    const rec = { ...setForm, qty:Number(setForm.qty) || 0, at:new Date().toISOString(), by:'Petugas CSSD' }
    setSets(setForm.id ? CssdSets.update(tenantId, setForm.id, rec) : CssdSets.add(tenantId, rec)); setSetForm(null)
  }
  const saveRoom = () => {
    const rec = { ...roomForm, at:new Date().toISOString(), by:'Housekeeping' }
    setRooms(roomForm.id ? Rooms.update(tenantId, roomForm.id, rec) : Rooms.add(tenantId, rec)); setRoomForm(null)
  }

  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Healthcare · Readiness & Device Health</h1>
        <div className="page-sub">Readiness alat dan ruang dihitung dari checklist, kalibrasi, pembersihan, dan kondisi sistem</div>
      </div>

      {/* Readiness per alat */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:6 }}><ClipboardCheck size={13} style={{ color:'var(--cyan)' }}/><span className="sect-lbl">Readiness per Alat</span></div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Alat</th><th>Template</th><th>Status</th><th>Skor</th><th>Alasan</th><th>Checklist Terakhir</th><th>Aksi</th></tr></thead>
            <tbody>
              {list.map(a => (
                <tr key={a.id}>
                  <td><div style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)' }}>{a.code}</div><div style={{ fontSize:11, color:'var(--text-300)' }}>{a.name}</div></td>
                  <td style={{ fontSize:11.5, color:'var(--text-300)' }}>{a.calc.tpl}</td>
                  <td><span className={`badge ${readinessBadge(a.calc.state)}`} style={{ fontSize:9 }}>{readinessLabel(a.calc.state)}</span></td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5 }}>{a.calc.score}</td>
                  <td style={{ fontSize:11, color:'var(--text-200)', maxWidth:260 }}>{a.calc.reasons.join('; ')}</td>
                  <td style={{ fontSize:10.5, color:'var(--text-300)' }}>{a.calc.check ? `${fmtWhen(a.calc.check.at)} · ${a.calc.check.by}` : '—'}</td>
                  <td><button className="btn btn-sm-ghost" onClick={() => openCheck(a)} aria-label={`Isi checklist ${a.code}`} style={{ padding:'3px 8px', fontSize:11 }}>Isi Checklist</button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
        <div style={{ padding:'0 16px 12px' }}><SourceNote>checklist teknisi, catatan Kalibrasi & PM, dan status pembersihan. Bobot dan kriteria dari Konfigurasi.</SourceNote></div>
      </div>

      {/* Device Health */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><Activity size={13} style={{ color:'var(--cyan)' }}/> Device Health & Konektivitas</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(210px, 1fr))', gap:10 }}>
          {list.filter(a => !a.code.startsWith('HC-CC')).map(a => {
            const d = devices.find(x => x.assetCode === a.code)
            const live = d && connOK(d)
            return (
              <div key={a.id} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'10px 12px', fontSize:10.5 }}>
                <div style={{ display:'flex', alignItems:'center', gap:7, marginBottom:6 }}>
                  <span style={{ width:8, height:8, borderRadius:'50%', background: !live ? 'var(--text-300)' : d.online ? 'var(--up)' : 'var(--down)', flexShrink:0 }}/>
                  <span style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)' }}>{a.code}</span>
                  <span style={{ marginLeft:'auto', color: !live ? 'var(--text-300)' : d.online ? 'var(--up)' : 'var(--down)' }}>{!live ? 'Tanpa data' : d.online ? 'Online' : 'Offline'}</span>
                </div>
                <div style={{ color:'var(--text-300)' }}>Baterai: {live && d.batt != null ? <span style={{ fontFamily:'var(--font-mono)', color:'var(--text-200)' }}>{d.batt}%</span> : <NotAvailable/>}</div>
                <div style={{ color:'var(--text-300)' }}>Sinyal: {live && d.signal ? <span style={{ color:'var(--text-200)' }}>{d.signal}</span> : <NotAvailable/>}</div>
                <div style={{ color:'var(--text-300)' }}>Gateway: {live && d.gw ? <span style={{ color:'var(--text-200)' }}>{d.gw}</span> : <NotAvailable/>}</div>
                <div style={{ color:'var(--text-300)', marginTop:3 }}>{live ? `Terakhir: ${d.seenMin} mnt lalu · ${d.connectorCode}` : 'Alat tidak mengirim data lewat connector'}</div>
              </div>
            )
          })}
        </div>
        <SourceNote>gateway alat lewat connector (nilai contoh di prototype). Alat tanpa connector aktif tampil Not Available.</SourceNote>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><HeartPulse size={13} style={{ color:'var(--cyan)' }}/> Utilisasi Alat per Ward (7 hari)</div>
          {util.map(({ ward, pct, n }) => (
            <div key={ward} style={{ marginBottom:10 }}>
              <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:4 }}>
                <span style={{ color:'var(--text-200)' }}>{ward} <span style={{ color:'var(--text-300)', fontSize:10.5 }}>· {n} alat</span></span>
                <span style={{ fontFamily:'var(--font-mono)', color: pct > utilHigh ? 'var(--warn)' : 'var(--text-300)' }}>{pct}%</span>
              </div>
              <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}><div style={{ width:`${Math.min(100, pct)}%`, height:'100%', background: pct > utilHigh ? 'var(--warn)' : 'var(--cyan)', borderRadius:3 }}/></div>
            </div>
          ))}
          <SourceNote>dihitung dari check-in/out di Asset Registry. Berdasarkan peminjaman, belum tentu pemakaian sebenarnya.</SourceNote>
        </div>

        <div className="card p-[15px] gap-0">
          <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}>
            <Boxes size={13} style={{ color:'var(--cyan)' }}/> Sterilisasi & Set Instrumen (CSSD)
            <button className="btn btn-sm-ghost" style={{ marginLeft:'auto', padding:'2px 8px' }} onClick={() => setSetForm(EMPTY_SET)}><Plus size={12}/> Tambah Set</button>
          </div>
          {sets.map(s => {
            const st = CSSD_STATES.find(c => c[0] === s.state)?.[1] || 'warn'
            return (
              <div key={s.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 0', borderBottom:'1px solid var(--border-dim)' }}>
                <span style={{ width:8, height:8, borderRadius:'50%', background:cssdColor[st], flexShrink:0 }}/>
                <div style={{ flex:1 }}><div style={{ fontSize:12, color:'var(--text-100)' }}>{s.name}</div><div style={{ fontSize:10, color:'var(--text-300)' }}>{fmtWhen(s.at)} · {s.by} · {s.source}</div></div>
                <span style={{ fontSize:11, color:cssdColor[st] }}>{s.state}</span>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)', width:44, textAlign:'right' }}>{s.qty} set</span>
                <button className="btn btn-sm-ghost" aria-label={`Ubah status ${s.name}`} onClick={() => setSetForm(s)} style={{ padding:'3px 7px' }}><Edit2 size={12}/></button>
              </div>
            )
          })}
          <SourceNote>input petugas CSSD, impor file, atau sistem CSSD bila tersedia. ESOPT tidak menggantikan sistem CSSD.</SourceNote>
        </div>
      </div>

      {/* Kesiapan ruang */}
      <div className="card p-[15px] gap-0">
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}>
          Kesiapan Ruang (OK / Isolasi / Emergency)
          <button className="btn btn-sm-ghost" style={{ marginLeft:'auto', padding:'2px 8px' }} onClick={() => setRoomForm(EMPTY_ROOM)}><Plus size={12}/> Tambah Ruang</button>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px, 1fr))', gap:10 }}>
          {rooms.map(r => {
            const s = roomStatus(r, list, facilities)
            return (
              <div key={r.id} style={{ background:'var(--bg-overlay)', border:`1px solid ${s.c}44`, borderRadius:8, padding:'12px 14px' }}>
                <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <span style={{ fontSize:12, color:'var(--text-100)', flex:1 }}>{r.name}</span>
                  <button className="btn btn-sm-ghost" aria-label={`Ubah ${r.name}`} onClick={() => setRoomForm(r)} style={{ padding:'2px 6px' }}><Edit2 size={11}/></button>
                </div>
                <div style={{ fontSize:11.5, color:s.c, fontWeight:600, margin:'3px 0 5px' }}>{s.st}</div>
                {s.why.map(w => <div key={w} style={{ fontSize:10.5, color:'var(--text-300)' }}>{w}</div>)}
                <button className="btn btn-sm-ghost" style={{ marginTop:7, padding:'2px 8px', fontSize:10.5 }} onClick={() => setRooms(Rooms.update(tenantId, r.id, { clean:!r.clean, at:new Date().toISOString(), by:'Housekeeping' }))}>{r.clean ? 'Tandai perlu dibersihkan' : 'Tandai selesai dibersihkan'}</button>
              </div>
            )
          })}
        </div>
        <SourceNote>dihitung dari template ruang, readiness alat yang ditempatkan, status sistem, dan input kebersihan housekeeping. Tanpa data pasien.</SourceNote>
      </div>

      {checkFor && (
        <Modal title={`Checklist ${checkFor.asset.code} · ${checkFor.asset.name}`} onClose={() => setCheckFor(null)} onSave={saveCheck} canSave={!!checkFor.by.trim()}>
          {checkFor.crit.map(([k, , c]) => (
            <label key={k} style={{ gridColumn:'1 / -1', display:'flex', alignItems:'center', gap:8, fontSize:12.5, color:'var(--text-200)', cursor:'pointer' }}>
              <input className="input" type="checkbox" checked={checkFor.answers[k]} onChange={e => setCheckFor(f => ({ ...f, answers:{ ...f.answers, [k]:e.target.checked } }))}/>
              {CRITERIA[k].l}{c ? <span className="badge badge-critical" style={{ fontSize:8.5 }}>kritis</span> : null}
            </label>
          ))}
          <Field label="Status Pembersihan"><select className="select w-full" value={checkFor.clean} onChange={e => setCheckFor(f => ({ ...f, clean:e.target.value }))}>{CLEAN_STATES.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Diperiksa oleh"><input className="input" placeholder="Nama petugas" value={checkFor.by} onChange={e => setCheckFor(f => ({ ...f, by:e.target.value }))}/></Field>
        </Modal>
      )}
      {setForm && (
        <Modal title={setForm.id ? `Status ${setForm.name}` : 'Tambah Set Instrumen'} onClose={() => setSetForm(null)} onSave={saveSet} canSave={!!setForm.name.trim()}>
          <Field label="Nama Set" wide><input className="input" value={setForm.name} onChange={e => setSetForm(f => ({ ...f, name:e.target.value }))}/></Field>
          <Field label="Status"><select className="select w-full" value={setForm.state} onChange={e => setSetForm(f => ({ ...f, state:e.target.value }))}>{CSSD_STATES.map(([s]) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Jumlah Set"><input className="input" type="number" min="0" value={setForm.qty} onChange={e => setSetForm(f => ({ ...f, qty:e.target.value }))}/></Field>
          <Field label="Sumber" wide><select className="select w-full" value={setForm.source} onChange={e => setSetForm(f => ({ ...f, source:e.target.value }))}><option>Input manual</option><option>Impor file</option><option>Sistem CSSD</option></select></Field>
        </Modal>
      )}
      {roomForm && (
        <Modal title={roomForm.id ? `Ubah ${roomForm.name}` : 'Tambah Ruang'} onClose={() => setRoomForm(null)} onSave={saveRoom} canSave={!!roomForm.name.trim()}>
          <Field label="Nama Ruang"><input className="input" value={roomForm.name} onChange={e => setRoomForm(f => ({ ...f, name:e.target.value }))}/></Field>
          <Field label="Jenis (template)"><select className="select w-full" value={roomForm.type} onChange={e => setRoomForm(f => ({ ...f, type:e.target.value }))}>{Object.keys(ROOM_TEMPLATES).map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Kode alat yang ditempatkan (pisahkan koma)" wide><input className="input" placeholder="cth. HC-VENT-01, HC-DEF-02" value={roomForm.assets} onChange={e => setRoomForm(f => ({ ...f, assets:e.target.value }))}/></Field>
          <div style={{ gridColumn:'1 / -1', fontSize:11, color:'var(--text-300)' }}>Syarat template: {(ROOM_TEMPLATES[roomForm.type]?.req || []).join(', ')} · {(ROOM_TEMPLATES[roomForm.type]?.facility || []).join(', ')}</div>
        </Modal>
      )}
    </div>
  )
}
