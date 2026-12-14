import { useState } from 'react'
import { ClipboardList, Plus, Check, X, Send } from 'lucide-react'

// ── Manufacturing · Shift Report (input manual operator) ──
const SHIFTS = ['Shift 1 (07–15)', 'Shift 2 (15–23)', 'Shift 3 (23–07)']
const LINES = ['Extrusion A', 'Injection B', 'Machining C', 'Packaging D', 'Welding E']
const REASONS = ['—', 'Ganti material', 'Setup/changeover', 'Jam material', 'Menunggu QC', 'Breakdown']
const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const SEED = [
  { id:1, date:'2026-07-28', shift:'Shift 1 (07–15)', line:'Injection B', operator:'Rudi H.', good:38900, reject:214, rework:96, scrap:42, reason:'Jam material' },
  { id:2, date:'2026-07-28', shift:'Shift 1 (07–15)', line:'Extrusion A', operator:'Siti R.', good:16240, reject:180, rework:60, scrap:22, reason:'Setup/changeover' },
]
const Field = ({ label, children }) => (
  <label style={{ display:'flex', flexDirection:'column', gap:6 }}>
    <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>{children}
  </label>
)

export default function MfgShiftReport() {
  const [rows, setRows] = useState(SEED)
  const empty = { date:'2026-07-29', shift:SHIFTS[0], line:LINES[0], operator:'', good:'', reject:'', rework:'', scrap:'', reason:REASONS[0] }
  const [form, setForm] = useState(empty)
  const [saved, setSaved] = useState(false)
  const [confirm, setConfirm] = useState(false)   // popup konfirmasi kirim
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const num = v => Number(v) || 0
  const valid = form.operator.trim() && form.good !== ''
  const submit = () => {
    if (!valid) return
    setRows(r => [{ id: Date.now(), ...form, good:num(form.good), reject:num(form.reject), rework:num(form.rework), scrap:num(form.scrap) }, ...r])
    setForm(empty); setConfirm(false); setSaved(true); setTimeout(() => setSaved(false), 2500)
  }
  const fpy = (r) => { const tot = r.good + r.reject + r.rework + r.scrap; return tot ? (r.good / tot * 100).toFixed(1) : '—' }
  const formFpy = fpy({ good:num(form.good), reject:num(form.reject), rework:num(form.rework), scrap:num(form.scrap) })

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Manufacturing · Shift Report</h1>
          <div className="page-sub">Input manual operator — output produksi & jumlah cacat per shift</div>
        </div>
      </div>

      {/* Input form */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:6 }}><ClipboardList size={13} style={{ color:'var(--cyan)' }}/> Lapor Hasil Shift</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:14, marginBottom:14 }}>
          <Field label="Tanggal"><input className="input" type="date" value={form.date} onChange={e => setF('date', e.target.value)}/></Field>
          <Field label="Shift"><select className="select w-full" style={{ cursor:'pointer' }} value={form.shift} onChange={e => setF('shift', e.target.value)}>{SHIFTS.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Line"><select className="select w-full" style={{ cursor:'pointer' }} value={form.line} onChange={e => setF('line', e.target.value)}>{LINES.map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Operator"><input className="input" placeholder="Nama operator" value={form.operator} onChange={e => setF('operator', e.target.value)}/></Field>
          <Field label="Output Good (pcs)"><input className="input" type="number" placeholder="0" value={form.good} onChange={e => setF('good', e.target.value)}/></Field>
          <Field label="Reject (pcs)"><input className="input" type="number" placeholder="0" value={form.reject} onChange={e => setF('reject', e.target.value)}/></Field>
          <Field label="Rework (pcs)"><input className="input" type="number" placeholder="0" value={form.rework} onChange={e => setF('rework', e.target.value)}/></Field>
          <Field label="Scrap (pcs)"><input className="input" type="number" placeholder="0" value={form.scrap} onChange={e => setF('scrap', e.target.value)}/></Field>
          <div style={{ gridColumn:'span 2' }}><Field label="Alasan berhenti utama"><select className="select w-full" style={{ cursor:'pointer' }} value={form.reason} onChange={e => setF('reason', e.target.value)}>{REASONS.map(s => <option key={s}>{s}</option>)}</select></Field></div>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
          <button className="btn btn-sm-primary" onClick={() => setConfirm(true)} disabled={!valid}><Send size={13}/> Kirim Laporan Shift</button>
          {saved && <span style={{ fontSize:11.5, color:'var(--up)', display:'flex', alignItems:'center', gap:5 }}><Check size={13}/> Laporan terkirim</span>}
          <span style={{ marginLeft:'auto', fontSize:10.5, color:'var(--text-300)', fontStyle:'italic' }}>Quality counts = input manual (MVP); auto-detection = fase lanjut.</span>
        </div>
      </div>

      {/* Submitted reports */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Laporan Shift Masuk</span></div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Tanggal</th><th>Shift</th><th>Line</th><th>Operator</th><th>Good</th><th>Reject</th><th>Rework</th><th>Scrap</th><th>FPY</th><th>Alasan</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{r.date}</td>
                <td style={{ fontSize:11.5, color:'var(--text-200)' }}>{r.shift}</td>
                <td style={{ fontSize:12, color:'var(--text-100)' }}>{r.line}</td>
                <td style={{ fontSize:12, color:'var(--text-200)' }}>{r.operator}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--up)' }}>{r.good.toLocaleString('id-ID')}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--down)' }}>{r.reject}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--warn)' }}>{r.rework}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--down)' }}>{r.scrap}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)' }}>{fpy(r)}%</td>
                <td style={{ fontSize:11, color:'var(--text-300)' }}>{r.reason}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {/* Popup konfirmasi kirim */}
      {confirm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }} onClick={e => { if (e.target === e.currentTarget) setConfirm(false) }}>
          <div role="dialog" aria-modal="true" aria-label="Konfirmasi kirim laporan shift" style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:480, maxWidth:'94vw', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)', display:'flex', alignItems:'center', gap:8 }}><Send size={15} style={{ color:'var(--cyan)' }}/> Konfirmasi Laporan Shift</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setConfirm(false)}><X size={14}/></button>
            </div>
            <div style={{ padding:'18px 20px' }}>
              <div style={{ fontSize:11.5, color:'var(--text-300)', marginBottom:12 }}>Periksa ringkasan sebelum dikirim:</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'10px 18px' }}>
                {[['Tanggal', form.date], ['Shift', form.shift], ['Line', form.line], ['Operator', form.operator], ['Alasan berhenti', form.reason]].map(([l, v]) => (
                  <div key={l} style={{ display:'flex', justifyContent:'space-between', gap:8, borderBottom:'1px solid var(--border-dim)', paddingBottom:6 }}>
                    <span style={{ fontSize:11.5, color:'var(--text-300)' }}>{l}</span><span style={{ fontSize:12, color:'var(--text-100)', textAlign:'right' }}>{v || '—'}</span>
                  </div>
                ))}
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(5,1fr)', gap:8, marginTop:14 }}>
                {[['Good', num(form.good), 'var(--up)'], ['Reject', num(form.reject), 'var(--down)'], ['Rework', num(form.rework), 'var(--warn)'], ['Scrap', num(form.scrap), 'var(--down)'], ['FPY', formFpy + '%', 'var(--cyan)']].map(([l, v, c]) => (
                  <div key={l} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:7, padding:'8px 6px', textAlign:'center' }}>
                    <div style={{ fontSize:9.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.04em' }}>{l}</div>
                    <div style={{ fontFamily:'var(--font-mono)', fontSize:14, fontWeight:700, color:c }}>{typeof v === 'number' ? v.toLocaleString('id-ID') : v}</div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" onClick={() => setConfirm(false)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={submit}><Send size={13}/> Kirim</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
