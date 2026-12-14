import { useState, useEffect, useId, cloneElement } from 'react'
import { Search, Plus, X, CreditCard, Upload } from 'lucide-react'
import ImportMaster from '../components/ImportMaster'
import { Drivers, nextCode } from '../lib/api'
import { useFocusTrap, onActivateKey } from '../lib/a11y'
import { daysToExpiry } from '../lib/documents'

const SIM_TYPES = ['A', 'B1', 'B1 Umum', 'B2', 'B2 Umum']
const EMPLOYMENT = ['Tetap', 'Kontrak', 'Harian']
const MASTER_STATUS = ['Aktif', 'Cuti', 'Nonaktif']
const EMPTY = { name:'', sim_no:'', sim_type:'B1 Umum', sim_expiry:'', phone:'', join_date:'', employment:'Tetap', master_status:'Aktif' }

const statusBadge = (s) => s === 'Aktif' ? <span className="badge badge-up">Aktif</span>
  : s === 'Cuti' ? <span className="badge badge-warn">Cuti</span>
  : <span className="badge badge-unknown">Nonaktif</span>

const simBadge = (iso) => {
  const d = daysToExpiry(iso)
  if (d == null) return <span className="badge">—</span>
  if (d < 0)   return <span className="badge badge-critical">Kedaluwarsa</span>
  if (d <= 30) return <span className="badge badge-warn">{d} hari lagi</span>
  return <span className="badge badge-up">Valid</span>
}

function Field({ label, children }) {
  const id = useId()
  return (
    <label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {cloneElement(children, { id })}
    </label>
  )
}

export default function DriverMaster({ tenantId }) {
  const [rows, setRows] = useState(null)
  const [showImport, setShowImport] = useState(false)
  const [err, setErr] = useState(null)
  const [search, setSearch] = useState('')
  const [statusF, setStatusF] = useState('all')
  const [busy, setBusy] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const formRef = useFocusTrap(showForm)

  const load = () => { if (!tenantId) return; Drivers.list(tenantId).then(setRows).catch(e => setErr(e.message)) }
  useEffect(() => { setRows(null); setErr(null); load() }, [tenantId])

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const openAdd = () => { setEditing(null); setForm(EMPTY); setShowForm(true) }
  const openEdit = (d) => { setEditing(d); setForm({ name:d.name||'', sim_no:d.sim_no||'', sim_type:d.sim_type||'B1 Umum', sim_expiry:d.sim_expiry||'', phone:d.phone||'', join_date:d.join_date||'', employment:d.employment||'Tetap', master_status:d.master_status||'Aktif' }); setShowForm(true) }

  const save = async () => {
    if (!form.name.trim() || busy) return
    setBusy(true); setErr(null)
    try {
      if (editing) {
        await Drivers.update(editing.id, { ...form })
      } else {
        const code = await nextCode(tenantId, 'drivers', 'DRV')
        await Drivers.create(tenantId, { code, ...form, score:null, status:'good' })
      }
      setShowForm(false); load()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const all = rows ?? []
  const filtered = all.filter(d => {
    const q = search.toLowerCase()
    if (q && !d.name?.toLowerCase().includes(q) && !d.sim_no?.toLowerCase().includes(q) && !d.plate?.toLowerCase().includes(q)) return false
    if (statusF !== 'all' && (d.master_status || 'Aktif') !== statusF) return false
    return true
  })
  const kpi = {
    total: all.length,
    aktif: all.filter(d => (d.master_status || 'Aktif') === 'Aktif').length,
    off: all.filter(d => ['Cuti', 'Nonaktif'].includes(d.master_status)).length,
    simSoon: all.filter(d => { const x = daysToExpiry(d.sim_expiry); return x != null && x <= 30 }).length,
  }

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Driver Master</h1>
          <div className="page-sub">Data master pengemudi — identitas, SIM, kontak & status kepegawaian</div>
        </div>
        <button className="btn btn-sm-outline" onClick={() => setShowImport(true)} style={{ marginRight:8 }}><Upload size={13}/> Import</button>
        <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Tambah Driver</button>
      </div>

      <div className="g4 mb-4">
        {[
          { label:'Total Driver', val:kpi.total, color:'var(--text-100)' },
          { label:'Aktif',        val:kpi.aktif, color:'var(--up)' },
          { label:'Cuti / Nonaktif', val:kpi.off, color:'var(--warn)' },
          { label:'SIM ≤30 Hari', val:kpi.simSoon, color:'var(--down)' },
        ].map(k => (
          <div key={k.label} className="kpi c-cyan">
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{ color:k.color }}>{k.val}</div>
            <CreditCard size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div style={{ display:'flex', gap:10, marginBottom:12, alignItems:'center', flexWrap:'wrap' }}>
        <div style={{ position:'relative', flex:1, maxWidth:300 }}>
          <Search size={13} style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', color:'var(--text-300)' }}/>
          <input className="input" aria-label="Cari driver" style={{ paddingLeft:30 }} placeholder="Cari nama, SIM, plat..." value={search} onChange={e => setSearch(e.target.value)}/>
        </div>
        <div style={{ display:'flex', gap:6 }}>
          {[['all','Semua'], ...MASTER_STATUS.map(s => [s, s])].map(([v, l]) => (
            <button key={v} onClick={() => setStatusF(v)} className={`btn ${statusF === v ? 'btn-sm-primary' : 'btn-sm-outline'}`}>{l}</button>
          ))}
        </div>
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Kode</th><th>Nama</th><th>No. SIM</th><th>Jenis</th><th>SIM Berlaku</th>
              <th>Telepon</th><th>Kepegawaian</th><th>Status</th><th>Aksi</th>
            </tr></thead>
            <tbody>
              {rows === null && <tr><td colSpan={9} style={{ textAlign:'center', padding:24, color:'var(--text-300)' }}>{err ? `Gagal memuat: ${err}` : 'Memuat data…'}</td></tr>}
              {rows !== null && filtered.length === 0 && <tr><td colSpan={9} style={{ textAlign:'center', padding:24, color:'var(--text-300)' }}>Tidak ada driver</td></tr>}
              {filtered.map(d => (
                <tr key={d.id}>
                  <td><span className="mono" style={{ fontSize:11, color:'var(--text-300)' }}>{d.code}</span></td>
                  <td style={{ color:'var(--text-100)', fontWeight:500 }}>{d.name}</td>
                  <td><span className="mono" style={{ fontSize:11.5 }}>{d.sim_no || '—'}</span></td>
                  <td style={{ fontSize:12, color:'var(--text-300)' }}>{d.sim_type || '—'}</td>
                  <td><div style={{ display:'flex', flexDirection:'column', gap:2 }}>{simBadge(d.sim_expiry)}<span style={{ fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{d.sim_expiry || '—'}</span></div></td>
                  <td style={{ fontSize:12, color:'var(--text-200)', fontFamily:'var(--font-mono)' }}>{d.phone || '—'}</td>
                  <td style={{ fontSize:12, color:'var(--text-300)' }}>{d.employment || '—'}</td>
                  <td>{statusBadge(d.master_status || 'Aktif')}</td>
                  <td><button className="btn btn-sm-ghost" onClick={() => openEdit(d)}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>

      {showImport && (
        <ImportMaster defId="driver" onClose={() => setShowImport(false)}
          existingKeys={(rows ?? []).map(d => d.sim_no)}
          onApply={async (list) => {
            const bySim = Object.fromEntries((rows ?? []).map(d => [String(d.sim_no).toLowerCase(), d]))
            for (const r of list) {
              const payload = { name:r.name, sim_no:r.sim_no, sim_type:r.sim_type || 'B1 Umum',
                sim_expiry:r.sim_expiry || null, phone:r.phone || '', join_date:r.join_date || null,
                employment:r.employment || 'Tetap', master_status:r.master_status || 'Aktif' }
              const found = bySim[String(r.sim_no).toLowerCase()]
              if (found) await Drivers.update(found.id, payload)
              else {
                const code = await nextCode(tenantId, 'drivers', 'DRV')
                await Drivers.create(tenantId, { code, ...payload, score:null, status:'good' })
              }
            }
            load()
          }}/>
      )}

      {showForm && (
        <>
          <div className="so-back" onClick={() => !busy && setShowForm(false)}/>
          <div className="slide-over" role="dialog" aria-modal="true" aria-label={editing ? 'Edit Driver' : 'Tambah Driver'} ref={formRef} tabIndex={-1} style={{ width:400 }}>
            <div className="so-hdr">
              <div>
                <h2 className="so-title">{editing ? 'Edit Driver' : 'Tambah Driver'}</h2>
                <div style={{ fontSize:11.5, color:'var(--text-300)', marginTop:2 }}>{editing ? editing.code : 'Data master pengemudi baru'}</div>
              </div>
              <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={() => setShowForm(false)}><X size={15}/></button>
            </div>
            <div className="so-body">
              <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                <Field label="Nama *"><input className="input" value={form.name} onChange={e => setF('name', e.target.value)} placeholder="Nama lengkap"/></Field>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <Field label="No. SIM"><input className="input" value={form.sim_no} onChange={e => setF('sim_no', e.target.value)} placeholder="3201-xxxx"/></Field>
                  <Field label="Jenis SIM"><select className="select w-full" value={form.sim_type} onChange={e => setF('sim_type', e.target.value)}>{SIM_TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <Field label="SIM Berlaku s/d"><input className="input" type="date" value={form.sim_expiry} onChange={e => setF('sim_expiry', e.target.value)}/></Field>
                  <Field label="Telepon"><input className="input" value={form.phone} onChange={e => setF('phone', e.target.value)} placeholder="08xx"/></Field>
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <Field label="Kepegawaian"><select className="select w-full" value={form.employment} onChange={e => setF('employment', e.target.value)}>{EMPLOYMENT.map(t => <option key={t}>{t}</option>)}</select></Field>
                  <Field label="Status"><select className="select w-full" value={form.master_status} onChange={e => setF('master_status', e.target.value)}>{MASTER_STATUS.map(t => <option key={t}>{t}</option>)}</select></Field>
                </div>
                <Field label="Tanggal Bergabung"><input className="input" type="date" value={form.join_date} onChange={e => setF('join_date', e.target.value)}/></Field>
                {err && <div style={{ fontSize:12, color:'var(--down)' }}>{err}</div>}
                <div style={{ display:'flex', gap:10, marginTop:6 }}>
                  <button className="btn btn-primary" onClick={save} disabled={busy}><Plus size={14}/> {busy ? 'Menyimpan…' : 'Simpan'}</button>
                  <button className="btn btn-ghost" onClick={() => setShowForm(false)} disabled={busy}>Batal</button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
