import { useState, useEffect } from 'react'
import { CalendarClock, AlertTriangle, ShieldCheck, Wallet, Plus, Trash2 } from 'lucide-react'
import { Maintenance, Costs, COST_CATS, nextDueOf, daysUntil, calibrationCompliance, loadReadiness, hcThreshold, today } from '../lib/hcOps'
import { loadHcAssets, isFacility, readinessLabel, readinessBadge } from '../lib/hcAssets'
import { Field, Modal, SourceNote, INPUT, SELECT, rp } from '../components/HcUi'

// ── Healthcare · Kalibrasi, PM & Biaya (FR-HC-012..014, 030) ─────────────────
// Sumber input readiness dan finansial: hasil pekerjaan dicatat di sini, lalu
// status alat dihitung darinya. Pengingat tanggal saja bukan bukti pekerjaan.
const TYPES = ['Kalibrasi', 'PM', 'Uji Keselamatan Listrik', 'Korektif']
const RESULTS = ['Lulus', 'Gagal', 'Dalam Proses']
const EMPTY = { assetCode:'', type:'Kalibrasi', date:today(), intervalMo:'12', provider:'', result:'Lulus', certNo:'', cost:'', source:'Input manual' }
const EMPTY_COST = { assetCode:'', cat:'Sewa', amount:'', date:today(), note:'', source:'Input manual' }

export default function HcMaintenance({ tenantId }) {
  const [rows, setRows] = useState([])
  const [costs, setCosts] = useState([])
  const [form, setForm] = useState(null)
  const [costForm, setCostForm] = useState(null)
  useEffect(() => { setRows(Maintenance.load(tenantId)); setCosts(Costs.load(tenantId)) }, [tenantId])

  const assets = loadHcAssets(tenantId)
  const medical = assets.filter(a => !isFacility(a))
  const nameOf = (c) => assets.find(a => a.code === c)?.name || c
  const list = loadReadiness(tenantId)
  const calDue = hcThreshold(tenantId, 'calDueDays')
  const compliance = calibrationCompliance(tenantId, list)
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const setC = (k, v) => setCostForm(f => ({ ...f, [k]: v }))

  // Baris terbaru per alat + jenis: inilah yang menentukan status saat ini.
  const latest = Object.values(rows.reduce((m, r) => {
    const k = `${r.assetCode}|${r.type}`
    if (!m[k] || String(r.date) > String(m[k].date)) m[k] = r
    return m
  }, {})).sort((a, b) => (daysUntil(nextDueOf(a)) ?? 9999) - (daysUntil(nextDueOf(b)) ?? 9999))
  const stateOf = (r) => {
    if (r.result === 'Gagal') return ['Gagal, karantina', 'badge-critical']
    if (r.result === 'Dalam Proses') return ['Dalam proses', 'badge-info']
    const d = daysUntil(nextDueOf(r))
    if (d == null) return ['Selesai', 'badge-up']
    if (d < 0) return [`Terlambat ${-d} hari`, 'badge-critical']
    if (d <= calDue) return [`${d} hari lagi`, 'badge-warn']
    return [`${d} hari lagi`, 'badge-up']
  }
  const late = latest.filter(r => r.intervalMo && daysUntil(nextDueOf(r)) < 0).length
  const soon = latest.filter(r => { const d = daysUntil(nextDueOf(r)); return r.intervalMo && d >= 0 && d <= calDue }).length
  const failed = latest.filter(r => r.result === 'Gagal').length

  const save = () => {
    if (!form.assetCode || !form.date) return
    setRows(Maintenance.add(tenantId, { ...form, cost: Number(form.cost) || 0, by:'Biomedis' }))
    setForm(null)
  }
  const saveCost = () => {
    if (!costForm.assetCode || !Number(costForm.amount)) return
    setCosts(Costs.add(tenantId, { ...costForm, amount: Number(costForm.amount), by:'Keuangan RS' }))
    setCostForm(null)
  }

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Healthcare · Kalibrasi, PM & Biaya</h1>
          <div className="page-sub">Hasil pekerjaan yang menentukan readiness alat dan biaya operasional</div>
        </div>
        <button className="btn btn-sm-primary" onClick={() => setForm({ ...EMPTY, assetCode: medical[0]?.code || '', intervalMo:String(hcThreshold(tenantId, 'calIntervalMo')) })}><Plus size={13}/> Catat Hasil</button>
      </div>

      <div className="g4 mb-4">
        {[
          { l:'Calibration Compliance', v: compliance == null ? 'N/A' : `${compliance}%`, c: compliance >= 100 ? 'var(--up)' : 'var(--warn)', ic:ShieldCheck },
          { l:'Terlambat', v:late, c: late ? 'var(--down)' : 'var(--up)', ic:AlertTriangle },
          { l:`Jatuh tempo ≤ ${calDue} hari`, v:soon, c: soon ? 'var(--warn)' : 'var(--up)', ic:CalendarClock },
          { l:'Gagal / Karantina', v:failed, c: failed ? 'var(--down)' : 'var(--up)', ic:AlertTriangle },
        ].map(k => (
          <div key={k.l} className="kpi"><div className="kpi-label">{k.l}</div><div className="kpi-value" style={{ color:k.c }}>{k.v}</div><k.ic size={40} className="kpi-icon"/></div>
        ))}
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Status Kalibrasi & PM per Alat</span></div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Alat</th><th>Jenis</th><th>Terakhir</th><th>Berikutnya</th><th>Penyedia</th><th>Hasil</th><th>Sertifikat</th><th>Status</th><th>Readiness Alat</th><th>Sumber</th></tr></thead>
            <tbody>
              {latest.length === 0 && <tr><td colSpan={10} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Belum ada catatan</td></tr>}
              {latest.map(r => {
                const [st, badge] = stateOf(r); const calc = list.find(a => a.code === r.assetCode)?.calc
                return (
                  <tr key={r.id}>
                    <td><div style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)' }}>{r.assetCode}</div><div style={{ fontSize:11, color:'var(--text-300)' }}>{nameOf(r.assetCode)}</div></td>
                    <td style={{ fontSize:12 }}>{r.type}</td>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{r.date}</td>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{nextDueOf(r) || '—'}</td>
                    <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{r.provider || '—'}</td>
                    <td style={{ fontSize:11.5, color: r.result === 'Gagal' ? 'var(--down)' : 'var(--text-200)' }}>{r.result}</td>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--text-300)' }}>{r.certNo || '—'}</td>
                    <td><span className={`badge ${badge}`} style={{ fontSize:9 }}>{st}</span></td>
                    <td>{calc ? <span className={`badge ${readinessBadge(calc.state)}`} style={{ fontSize:9 }} title={calc.reasons.join('; ')}>{readinessLabel(calc.state)}</span> : '—'}</td>
                    <td style={{ fontSize:10.5, color:'var(--text-300)' }}>{r.source}</td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
        <div style={{ padding:'0 16px 12px' }}><SourceNote>input Biomedis atau vendor kalibrasi. Hasil Gagal otomatis mengarantina alat sampai ada hasil Lulus yang baru.</SourceNote></div>
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:8 }}>
          <Wallet size={13} style={{ color:'var(--cyan)' }}/><span className="sect-lbl">Catatan Biaya Alat</span>
          <button className="btn btn-sm-primary" style={{ marginLeft:'auto' }} onClick={() => setCostForm({ ...EMPTY_COST, assetCode: medical[0]?.code || '' })}><Plus size={13}/> Tambah Biaya</button>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Tanggal</th><th>Alat</th><th>Kategori</th><th>Nilai</th><th>Catatan</th><th>Sumber</th><th>Aksi</th></tr></thead>
          <tbody>
            {costs.length === 0 && <tr><td colSpan={7} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Belum ada biaya</td></tr>}
            {[...costs].sort((a, b) => String(b.date).localeCompare(String(a.date))).map(c => (
              <tr key={c.id}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{c.date}</td>
                <td style={{ fontSize:12 }}>{c.assetCode} · {nameOf(c.assetCode)}</td>
                <td style={{ fontSize:12 }}>{c.cat}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5 }}>{rp(c.amount)}</td>
                <td style={{ fontSize:11.5, color:'var(--text-300)' }}>{c.note || '—'}</td>
                <td style={{ fontSize:10.5, color:'var(--text-300)' }}>{c.source}</td>
                <td><button className="btn btn-sm-ghost" aria-label={`Hapus biaya ${c.assetCode}`} onClick={() => setCosts(Costs.remove(tenantId, c.id))} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <div style={{ padding:'0 16px 12px' }}><SourceNote>input Keuangan RS atau impor ERP. Dipakai Dashboard Finansial Healthcare. Biaya kalibrasi dan PM di tabel atas ikut dihitung.</SourceNote></div>
      </div>

      {form && (
        <Modal title="Catat Hasil Kalibrasi / PM" onClose={() => setForm(null)} onSave={save} canSave={!!form.assetCode && !!form.date}>
          <Field label="Alat"><select className="select w-full" value={form.assetCode} onChange={e => setF('assetCode', e.target.value)}>{medical.map(a => <option key={a.id} value={a.code}>{a.code} · {a.name}</option>)}</select></Field>
          <Field label="Jenis"><select className="select w-full" value={form.type} onChange={e => setF('type', e.target.value)}>{TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Tanggal Pelaksanaan"><input className="input" type="date" value={form.date} onChange={e => setF('date', e.target.value)}/></Field>
          <Field label="Interval (bulan)"><input className="input" type="number" min="0" value={form.intervalMo} onChange={e => setF('intervalMo', e.target.value)}/></Field>
          <Field label="Penyedia"><input className="input" placeholder="cth. BPAFK / vendor / internal" value={form.provider} onChange={e => setF('provider', e.target.value)}/></Field>
          <Field label="Hasil"><select className="select w-full" value={form.result} onChange={e => setF('result', e.target.value)}>{RESULTS.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="No. Sertifikat"><input className="input" value={form.certNo} onChange={e => setF('certNo', e.target.value)}/></Field>
          <Field label="Biaya (Rp)"><input className="input" type="number" min="0" value={form.cost} onChange={e => setF('cost', e.target.value)}/></Field>
          <Field label="Sumber" wide><select className="select w-full" value={form.source} onChange={e => setF('source', e.target.value)}><option>Input manual</option><option>Impor file</option></select></Field>
        </Modal>
      )}
      {costForm && (
        <Modal title="Tambah Biaya Alat" onClose={() => setCostForm(null)} onSave={saveCost} canSave={!!costForm.assetCode && Number(costForm.amount) > 0}>
          <Field label="Alat"><select className="select w-full" value={costForm.assetCode} onChange={e => setC('assetCode', e.target.value)}>{medical.map(a => <option key={a.id} value={a.code}>{a.code} · {a.name}</option>)}</select></Field>
          <Field label="Kategori"><select className="select w-full" value={costForm.cat} onChange={e => setC('cat', e.target.value)}>{COST_CATS.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Nilai (Rp)"><input className="input" type="number" min="0" value={costForm.amount} onChange={e => setC('amount', e.target.value)}/></Field>
          <Field label="Tanggal"><input className="input" type="date" value={costForm.date} onChange={e => setC('date', e.target.value)}/></Field>
          <Field label="Catatan"><input className="input" value={costForm.note} onChange={e => setC('note', e.target.value)}/></Field>
          <Field label="Sumber"><select className="select w-full" value={costForm.source} onChange={e => setC('source', e.target.value)}><option>Input manual</option><option>Impor file</option></select></Field>
        </Modal>
      )}
    </div>
  )
}
