import { Smartphone, CheckCircle, AlertTriangle, ClipboardList } from 'lucide-react'

// ── Manufacturing · Shop-Floor Mobile ────────────────────────────
// Mockup UI mobile: operator input alasan/output/quality/checklist + minta
// maintenance; teknisi menjalankan work order.
const CHECKLIST = [
  ['Area kerja bersih', true], ['APD lengkap', true], ['Material tersedia', true], ['Guard/safety terpasang', false],
]
const REASONS = ['Ganti material', 'Setup/changeover', 'Jam material', 'Menunggu QC', 'Breakdown']

const Phone = ({ title, accent, children }) => (
  <div style={{ maxWidth:320, margin:'0 auto', border:'8px solid var(--bg-elevated)', borderRadius:28, background:'var(--bg-surface)', boxShadow:'var(--shadow-md)', overflow:'hidden' }}>
    <div style={{ background:accent, color:'#fff', padding:'10px 16px', display:'flex', alignItems:'center', gap:8 }}>
      <Smartphone size={14}/><span style={{ fontSize:12, fontWeight:700 }}>{title}</span>
      <span style={{ marginLeft:'auto', fontFamily:'var(--font-mono)', fontSize:10, opacity:.85 }}>09:42</span>
    </div>
    <div style={{ padding:14 }}>{children}</div>
  </div>
)
const Field = ({ label, children }) => (
  <div style={{ marginBottom:11 }}>
    <div style={{ fontSize:10, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.06em', marginBottom:4 }}>{label}</div>
    {children}
  </div>
)
const inp = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:7, padding:'8px 10px', fontSize:12, color:'var(--text-100)', fontFamily:'var(--font-mono)' }

export default function MfgMobile() {
  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Manufacturing · Shop-Floor Mobile</h1>
          <div className="page-sub">Mockup app operator & teknisi di lantai produksi</div>
        </div>
      </div>

      <div className="card p-[15px] gap-0" style={{ marginBottom:16, borderLeft:'3px solid var(--cyan)' }}>
        <div style={{ fontSize:11.5, color:'var(--text-200)', lineHeight:1.6, display:'flex', alignItems:'center', gap:8 }}>
          <ClipboardList size={14} style={{ color:'var(--cyan)', flexShrink:0 }}/>
          <span>Operator: input <b>alasan berhenti · output · quality · checklist</b> dan <b>minta maintenance</b>. Teknisi: menjalankan <b>work order</b> (terima → kerjakan → evidence → selesai). Terhubung ke Ticketing & Production Context.</span>
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:24, alignItems:'start' }}>
        {/* Operator */}
        <Phone title="Operator — MC-INJ-02" accent="var(--cyan)">
          <Field label="Perintah produksi">
            <div style={inp}>PO-2482 · Tutup Ulir 28mm</div>
          </Field>
          <Field label="Output (good / reject / rework)">
            <div style={{ display:'flex', gap:6 }}>
              <div style={{ ...inp, textAlign:'center', color:'var(--up)' }}>38.900</div>
              <div style={{ ...inp, textAlign:'center', color:'var(--down)' }}>214</div>
              <div style={{ ...inp, textAlign:'center', color:'var(--warn)' }}>96</div>
            </div>
          </Field>
          <Field label="Alasan berhenti">
            <div style={{ ...inp, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <span>{REASONS[2]}</span><span style={{ color:'var(--text-300)' }}>▾</span>
            </div>
          </Field>
          <Field label="Checklist mulai kerja">
            {CHECKLIST.map(([l, ok]) => (
              <div key={l} style={{ display:'flex', alignItems:'center', gap:8, padding:'4px 0' }}>
                <span style={{ width:16, height:16, borderRadius:4, border:`1.5px solid ${ok ? 'var(--up)' : 'var(--border-base)'}`, background: ok ? 'var(--up)' : 'transparent', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                  {ok && <CheckCircle size={11} style={{ color:'#fff' }}/>}
                </span>
                <span style={{ fontSize:11.5, color: ok ? 'var(--text-200)' : 'var(--text-300)' }}>{l}</span>
              </div>
            ))}
          </Field>
          <button className="btn btn-primary" style={{ width:'100%', marginTop:4, fontSize:12 }}>Kirim Laporan Shift</button>
          <button className="btn btn-ghost" style={{ width:'100%', marginTop:8, fontSize:12, display:'flex', alignItems:'center', justifyContent:'center', gap:6, color:'var(--warn)' }}>
            <AlertTriangle size={13}/> Buat Tiket Maintenance
          </button>
        </Phone>

        {/* Technician */}
        <Phone title="Teknisi — Work Order" accent="var(--warn)">
          <div style={{ background:'var(--warn-dim)', border:'1px solid rgba(245,158,11,0.25)', borderRadius:8, padding:'10px 12px', marginBottom:12 }}>
            <div style={{ fontFamily:'var(--font-mono)', fontSize:12, fontWeight:700, color:'var(--warn)' }}>WO-MFG-118 · Prioritas Tinggi</div>
            <div style={{ fontSize:11.5, color:'var(--text-200)', marginTop:3 }}>MC-WELD-05 — Breakdown alarm getaran</div>
          </div>
          <Field label="Tahapan">
            <div style={{ display:'flex', gap:5, flexWrap:'wrap' }}>
              {['Diterima','Dikerjakan','Evidence','Selesai'].map((s, i) => (
                <span key={s} className={`badge ${i === 1 ? 'badge-cyan' : 'badge-info'}`} style={{ fontSize:9 }}>{s}</span>
              ))}
            </div>
          </Field>
          <Field label="Tindakan">
            <div style={inp}>Ganti bearing + cek alignment</div>
          </Field>
          <Field label="Spare dipakai">
            <div style={inp}>Bearing 6204-ZZ × 2</div>
          </Field>
          <Field label="Evidence (foto)">
            <div style={{ display:'flex', gap:6 }}>
              {['📷','📷','＋'].map((e, i) => (
                <div key={i} style={{ width:52, height:52, borderRadius:7, border:'1px dashed var(--border-base)', background:'var(--bg-overlay)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, color:'var(--text-300)' }}>{e}</div>
              ))}
            </div>
          </Field>
          <button className="btn btn-primary" style={{ width:'100%', marginTop:4, fontSize:12 }}>Selesaikan & Minta Verifikasi</button>
        </Phone>
      </div>
    </div>
  )
}
