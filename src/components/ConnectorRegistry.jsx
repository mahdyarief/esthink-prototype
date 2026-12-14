import { useState, useEffect, useId, cloneElement } from 'react'
import { Cpu, Plus, X, Edit2, Trash2, RefreshCw, Power, ShieldCheck } from 'lucide-react'
import {
  connectorsFor, addConnector, updateConnector, removeConnector, nextConnectorCode,
  testConnector, fmtRun, CONN_STATUS, PATTERNS, PRD_PROTOCOLS, isMvpProtocol, defaultPattern,
} from '../lib/connectors'
import { profilesForDomain } from '../lib/deviceProfiles'
import { loadAgents } from '../lib/telegraf'

// ── Connector Registry per domain (FR-SPF-008 · PRD §12) ─────────────────────
// Daftar connector sumber data + Tambah/Edit/Uji/Nonaktifkan/Hapus. Read-only
// inbound: ESOPT hanya membaca, tidak pernah menulis balik ke sistem sumber.
const Field = ({ label, hint, children, wide }) => {
  const id = useId()
  return (
    <label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6, gridColumn: wide ? '1 / -1' : undefined }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}{hint && <span style={{ fontSize:10.5 }}> — {hint}</span>}</span>
      {cloneElement(children, { id })}
    </label>
  )
}
const EMPTY = { name:'', protocol:'', pattern:'', endpoint:'', secretRef:'', schedule:'60', agent:'', profileId:'', allowList:'', minimizationReviewed:false }
const TITLE = { mfg:'OT Connectivity — Connector Registry', hc:'Connector Registry — Sensor, RTLS & HIS', bld:'Integrasi BMS — Connector Registry' }

export default function ConnectorRegistry({ tenantId, domain, onChange }) {
  const [rows, setRows] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [confirmDel, setConfirmDel] = useState(null)

  const refresh = () => setRows(connectorsFor(tenantId, domain))
  useEffect(refresh, [tenantId, domain])
  // Beri tahu halaman induk (mis. kartu cold-chain) bahwa status connector berubah.
  const changed = () => { refresh(); onChange?.() }
  const protocols = PRD_PROTOCOLS[domain] || []
  const profiles = profilesForDomain(tenantId, domain)
  const agents = loadAgents(tenantId) || []
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const isHc = domain === 'hc'

  const openAdd = () => { setEditing(null); setForm({ ...EMPTY, protocol: protocols[0], pattern: defaultPattern(protocols[0]) }); setShowForm(true) }
  const openEdit = (c) => { setEditing(c); setForm({ ...EMPTY, ...c }); setShowForm(true) }
  const pickProtocol = (p) => setForm(f => ({ ...f, protocol:p, pattern: defaultPattern(p) }))
  const canSave = form.name.trim() && form.protocol && form.endpoint.trim()
  const save = () => {
    if (!canSave) return
    const { id, code, status, lastRun, lastSuccess, lastError, records, rejected, ...fields } = form
    if (editing) updateConnector(tenantId, editing.id, fields)
    // Connector baru belum pernah dieksekusi: Dinonaktifkan sampai diuji.
    else addConnector(tenantId, { ...fields, domain, code: nextConnectorCode(tenantId, domain), status:'disabled' })
    changed(); setShowForm(false)
  }
  const runTest = (c) => { updateConnector(tenantId, c.id, testConnector(c)); changed() }
  const toggle = (c) => {
    if (c.status === 'disabled') runTest(c)          // aktifkan = uji dulu
    else { updateConnector(tenantId, c.id, { status:'disabled' }); changed() }
  }
  const del = (c) => { removeConnector(tenantId, c.id); setConfirmDel(null); changed() }

  const count = k => rows.filter(r => r.status === k).length

  return (
    <div className="card p-0" style={{ overflow:'hidden', marginBottom:16 }}>
      <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
        <span className="sect-lbl" style={{ display:'flex', alignItems:'center', gap:6 }}><Cpu size={13} style={{ color:'var(--cyan)' }}/> {TITLE[domain] || 'Connector Registry'}</span>
        <span style={{ fontSize:11, color:'var(--text-300)' }}>
          {Object.entries(CONN_STATUS).map(([k, s]) => `${count(k)} ${s.l}`).join(' · ')}
        </span>
        <button className="btn-sm" style={{ marginLeft:'auto' }} onClick={openAdd}><Plus size={13}/> Tambah Konektor</button>
      </div>
      <div style={{ overflowX:'auto' }}>
        <div className="table-container">
        <table className="table dtable">
          <thead><tr><th>Kode</th><th>Nama / Endpoint</th><th>Protokol</th><th>Pola</th><th>Status</th><th>Eksekusi Terakhir</th><th>Rekaman</th><th>Error Terakhir</th><th>Aksi</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={9} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Belum ada connector — klik Tambah Konektor</td></tr>}
            {rows.map(c => (
              <tr key={c.id}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)', whiteSpace:'nowrap' }}>{c.code}</td>
                <td>
                  <div style={{ fontSize:12, color:'var(--text-100)' }}>{c.name}</div>
                  <div style={{ fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{c.endpoint}</div>
                </td>
                <td style={{ whiteSpace:'nowrap' }}>
                  <span className="tag" style={{ fontSize:9.5 }}>{c.protocol}</span>
                  {!isMvpProtocol(domain, c.protocol) && <span className="badge badge-warn" style={{ fontSize:8.5, marginLeft:4 }} title="Ada di PRD, di luar daftar protokol MVP">post-MVP</span>}
                </td>
                <td style={{ fontSize:11, color:'var(--text-300)' }}>{c.pattern}</td>
                <td><span className={`badge ${CONN_STATUS[c.status]?.c || ''}`} style={{ fontSize:9 }}>{CONN_STATUS[c.status]?.l || c.status}</span></td>
                <td style={{ fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', whiteSpace:'nowrap' }}>{fmtRun(c.lastRun)}</td>
                <td style={{ fontSize:10.5, fontFamily:'var(--font-mono)', color:'var(--text-200)', whiteSpace:'nowrap' }}>
                  {Number(c.records || 0).toLocaleString('id-ID')}{c.rejected ? <span style={{ color:'var(--warn)' }}> · {c.rejected} ditolak</span> : null}
                </td>
                <td style={{ fontSize:10.5, color: c.lastError ? 'var(--down)' : 'var(--text-300)', maxWidth:220 }}>{c.lastError || '—'}</td>
                <td>
                  <div style={{ display:'flex', gap:4 }}>
                    <button className="btn-sm-ghost" title="Uji koneksi" aria-label={`Uji ${c.code}`} onClick={() => runTest(c)} disabled={c.status === 'disabled'} style={{ padding:'3px 7px' }}><RefreshCw size={12}/></button>
                    <button className="btn-sm-ghost" title={c.status === 'disabled' ? 'Aktifkan' : 'Nonaktifkan'} aria-label={`${c.status === 'disabled' ? 'Aktifkan' : 'Nonaktifkan'} ${c.code}`} onClick={() => toggle(c)} style={{ padding:'3px 7px', color: c.status === 'disabled' ? 'var(--up)' : 'var(--text-300)' }}><Power size={12}/></button>
                    <button className="btn-sm-ghost" title="Edit" aria-label={`Edit ${c.code}`} onClick={() => openEdit(c)} style={{ padding:'3px 7px' }}><Edit2 size={12}/></button>
                    <button className="btn-sm-ghost" title="Hapus" aria-label={`Hapus ${c.code}`} onClick={() => setConfirmDel(c)} style={{ padding:'3px 7px', color:'var(--down)' }}><Trash2 size={12}/></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
      <div style={{ padding:'8px 16px', fontSize:10.5, color:'var(--text-300)', fontStyle:'italic', borderTop:'1px solid var(--border-dim)' }}>
        Semua connector read-only/inbound — ESOPT tidak menulis balik ke {domain === 'bld' ? 'BMS/VMS/access control' : domain === 'hc' ? 'HIS/RTLS/peralatan medis' : 'PLC/SCADA/MES'}. Secret disimpan di secret store; di sini hanya referensinya. Uji koneksi = simulasi prototype.
      </div>

      {showForm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setShowForm(false) }}>
          <div role="dialog" aria-modal="true" aria-label={editing ? 'Edit Konektor' : 'Tambah Konektor'} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:620, maxWidth:'94vw', maxHeight:'90vh', overflowY:'auto', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editing ? `Edit Konektor ${editing.code}` : 'Tambah Konektor'}</h2>
              <button className="btn-sm-ghost" aria-label="Tutup" onClick={() => setShowForm(false)}><X size={14}/></button>
            </div>
            <div style={{ padding:20, display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
              <Field label="Nama Konektor" wide><input className="input" placeholder="cth. PLC Line Assembly" value={form.name} onChange={e => setF('name', e.target.value)}/></Field>
              <Field label="Protokol">
                <select className="select" value={form.protocol} onChange={e => pickProtocol(e.target.value)}>
                  {protocols.map(p => <option key={p} value={p}>{p}{isMvpProtocol(domain, p) ? '' : ' (post-MVP)'}</option>)}
                </select>
              </Field>
              <Field label="Pola Integrasi" hint="PRD §12.1">
                <select className="select" value={form.pattern} onChange={e => setF('pattern', e.target.value)}>{PATTERNS.map(p => <option key={p}>{p}</option>)}</select>
              </Field>
              <Field label="Endpoint / Alamat Sumber" wide><input className="input" placeholder="cth. opc.tcp://10.0.0.5:4840 · mqtts://broker:8883 · 10.0.0.9:502" value={form.endpoint} onChange={e => setF('endpoint', e.target.value)}/></Field>
              <Field label="Referensi Secret" hint="ID di secret store, bukan password"><input className="input" placeholder="cth. sec/mfg/opcua-cert" value={form.secretRef} onChange={e => setF('secretRef', e.target.value)} autoComplete="off"/></Field>
              <Field label="Jadwal / Interval (detik)"><input className="input" type="number" min="1" value={form.schedule} onChange={e => setF('schedule', e.target.value)}/></Field>
              <Field label="Site Collector (agent)" hint="untuk Modbus/OPC-UA/BACnet/KNX">
                <select className="select" value={form.agent} onChange={e => setF('agent', e.target.value)}>
                  <option value="">— tanpa agent (langsung) —</option>
                  {agents.map(a => <option key={a.name} value={a.name}>{a.name} · {a.site}</option>)}
                </select>
              </Field>
              <Field label="Mapping (Device Profile Type)">
                <select className="select" value={form.profileId} onChange={e => setF('profileId', e.target.value)}>
                  <option value="">— pilih template mapping —</option>
                  {profiles.map(p => <option key={p.id} value={p.id}>{p.assetType} · {p.name} ({p.protocol})</option>)}
                </select>
              </Field>
              {isHc && (
                <>
                  <Field label="Field Allow-list" hint="wajib — hanya field operasional, tanpa data klinis" wide>
                    <textarea className="textarea" style={{ minHeight:56 }} placeholder="cth. device_id, temp_c, rh, door_open, ts" value={form.allowList} onChange={e => setF('allowList', e.target.value)}/>
                  </Field>
                  <label style={{ gridColumn:'1 / -1', display:'flex', alignItems:'center', gap:8, fontSize:12, color:'var(--text-200)', cursor:'pointer' }}>
                    <input type="checkbox" checked={!!form.minimizationReviewed} onChange={e => setF('minimizationReviewed', e.target.checked)}/>
                    <ShieldCheck size={13} style={{ color:'var(--up)' }}/> Data minimization review sudah dilakukan (PRD §12.3)
                  </label>
                </>
              )}
              {form.protocol && !isMvpProtocol(domain, form.protocol) && (
                <div style={{ gridColumn:'1 / -1', fontSize:11, color:'var(--warn)', background:'var(--bg-overlay)', borderRadius:6, padding:'8px 10px' }}>
                  {form.protocol} ada di PRD, tetapi di luar daftar protokol MVP yang sudah diputuskan. Connector bisa didaftarkan, adapternya menyusul setelah MVP.
                </div>
              )}
            </div>
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center', gap:8 }}>
              <span style={{ fontSize:10.5, color:'var(--text-300)' }}>{editing ? '' : 'Connector baru berstatus Dinonaktifkan sampai diaktifkan & lolos uji.'}</span>
              <div style={{ display:'flex', gap:8 }}>
                <button className="btn-sm-outline" onClick={() => setShowForm(false)}>Batal</button>
                <button className="btn-sm" onClick={save} disabled={!canSave}>{editing ? 'Simpan' : 'Tambah'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmDel && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:95, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={e => { if (e.target === e.currentTarget) setConfirmDel(null) }}>
          <div role="alertdialog" aria-modal="true" aria-label="Hapus konektor" style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:400, maxWidth:'92vw', padding:20 }}>
            <div style={{ fontSize:14, fontWeight:700, color:'var(--text-100)', marginBottom:8 }}>Hapus {confirmDel.code}?</div>
            <div style={{ fontSize:12, color:'var(--text-300)', marginBottom:16 }}>Data yang sudah masuk tetap tersimpan; connector berhenti membaca dari {confirmDel.endpoint}. Untuk jeda sementara, gunakan Nonaktifkan.</div>
            <div style={{ display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn-sm-outline" onClick={() => setConfirmDel(null)}>Batal</button>
              <button className="btn-sm-destructive" onClick={() => del(confirmDel)}>Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
