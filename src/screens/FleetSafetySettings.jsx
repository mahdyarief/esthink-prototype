import { useState, useEffect, useMemo, useId, cloneElement } from 'react'
import { Save, RotateCcw, ShieldCheck } from 'lucide-react'
import {
  DEFAULT_SCORING, loadScoring, saveScoring, resetScoring,
} from '../lib/driverScoring'

// ============================================================================
// Settings → Pengaturan Fleet & Driver Safety
//
// Rumah bagi angka yang PRD ESOPT sebut "dapat dikonfigurasi" (FR-FL-042) tanpa
// menyebut nilainya: ambang deteksi event, bobot pelanggaran, unit paparan, dan
// band status. Layar Driver Behaviour membaca dari sini — tidak ada ambang yang
// ditanam di komponen. Pola penempatan mengikuti Pengaturan Keuangan, yang juga
// sudah dibaca layar Driver Behaviour untuk harga BBM.
// ============================================================================

const INPUT = {
  width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)',
  borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5,
  color:'var(--text-100)', outline:'none', boxSizing:'border-box',
}

const Field = ({ label, hint, children }) => {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} style={{ display:'block', fontSize:11, color:'var(--text-300)', marginBottom:5, letterSpacing:'.03em' }}>{label}</label>
      {cloneElement(children, { id })}
      {hint && <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4, lineHeight:1.5 }}>{hint}</div>}
    </div>
  )
}

function Section({ title, sub, children, cols = 3 }) {
  return (
    <div className="card p-[15px] gap-0 mb-4">
      <div style={{ marginBottom:14 }}>
        <div style={{ fontFamily:'var(--font-display)', fontSize:14, fontWeight:700, color:'var(--text-100)' }}>{title}</div>
        {sub && <div style={{ fontSize:11.5, color:'var(--text-300)', marginTop:3, lineHeight:1.6 }}>{sub}</div>}
      </div>
      <div style={{ display:'grid', gridTemplateColumns:`repeat(${cols}, 1fr)`, gap:14 }}>{children}</div>
    </div>
  )
}

export default function FleetSafetySettings({ tenantId, embedded = false, onSaved }) {
  const [cfg, setCfg] = useState(DEFAULT_SCORING)
  const [saved, setSaved] = useState(DEFAULT_SCORING)
  const [toast, setToast] = useState('')

  useEffect(() => {
    const c = loadScoring(tenantId)
    setCfg(c); setSaved(c)
  }, [tenantId])

  const set = (k, v) => setCfg(c => ({ ...c, [k]: v === '' ? '' : Number(v) }))
  const num = k => (cfg[k] === '' ? '' : cfg[k])

  // ── Validasi: band harus berurutan dan seluruh angka positif ─────────────
  const errors = useMemo(() => {
    const e = {}
    if (cfg.bandWarn >= cfg.bandGood) e.band = 'Batas "Perlu Perhatian" harus lebih kecil dari batas "Baik".'
    if ([cfg.bandGood, cfg.bandWarn].some(v => v < 0 || v > 100)) e.band = 'Band harus berada di rentang 0-100.'
    if (Object.keys(DEFAULT_SCORING).some(k => cfg[k] === '' || Number.isNaN(Number(cfg[k])))) e.empty = 'Masih ada isian kosong.'
    return e
  }, [cfg])
  const invalid = Object.keys(errors).length > 0
  const dirty = JSON.stringify(cfg) !== JSON.stringify(saved)

  const simpan = () => {
    if (invalid) return
    saveScoring(tenantId, cfg); setSaved(cfg); onSaved?.(cfg)
    setToast('Pengaturan tersimpan. Skor pada tab Analisis mengikuti nilai baru.')
    setTimeout(() => setToast(''), 3200)
  }
  const reset = () => {
    const c = resetScoring(tenantId)
    setCfg(c); setSaved(c); onSaved?.(c)
    setToast('Dikembalikan ke nilai default.')
    setTimeout(() => setToast(''), 2600)
  }

  return (
    <div>
      <div className={embedded ? '' : 'page-hdr'} style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', gap:16, flexWrap:'wrap', marginBottom: embedded ? 14 : undefined }}>
        <div>
          {!embedded && (
            <>
              <h1 className="page-title">Konfigurasi Skor dan Status</h1>
              <div className="page-sub">Band status dan jarak tempuh minimum — bagian yang menjadi kebijakan tenant. Bobot pelanggaran dan unit paparan bersifat standar produk.</div>
            </>
          )}
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <button className="btn btn-sm-outline" onClick={reset}><RotateCcw size={13}/> Kembalikan Default</button>
          <button className="btn btn-sm-primary" onClick={simpan} disabled={invalid || !dirty}>
            <Save size={13}/> Simpan Pengaturan
          </button>
        </div>
      </div>

      {toast && (
        <div className="card p-[15px] gap-0 mb-4" style={{ background:'var(--up-dim)', borderColor:'rgba(13,204,133,.28)', display:'flex', alignItems:'center', gap:9, padding:'11px 14px' }}>
          <ShieldCheck size={15} style={{ color:'var(--up)' }}/>
          <span style={{ fontSize:12.5, color:'var(--up)' }}>{toast}</span>
        </div>
      )}

      <Section title="Konfigurasi Skor dan Status"
        sub="Band menentukan label status pada tabel; jarak tempuh minimum menentukan siapa yang cukup datanya untuk dinilai.">
        <Field label="Batas bawah status Baik"><input className="input" type="number" value={num('bandGood')} onChange={e => set('bandGood', e.target.value)}/></Field>
        <Field label="Batas bawah Perlu Perhatian" hint="Di bawah nilai ini berstatus Kritis."><input className="input" type="number" value={num('bandWarn')} onChange={e => set('bandWarn', e.target.value)}/></Field>
        <Field label="Jarak tempuh minimum (km)" hint="Di bawah ini skor tampil N/A — bukan 0, bukan Kritis."><input className="input" type="number" value={num('minKm')} onChange={e => set('minKm', e.target.value)}/></Field>
      </Section>
      {errors.band && (
        <div style={{ marginTop:-8, marginBottom:16, fontSize:12, color:'var(--down)' }} role="alert">{errors.band}</div>
      )}

      <div style={{ fontSize:11.5, color:'var(--text-300)', lineHeight:1.7, marginBottom:20 }}>
        Acuan: FR-FL-042 (Driver safety) dan FIN-L1-FL-07 (Driver Safety Score), PRD ESOPT v2.3. Definisi event dan cara
        kalibrasi ada pada berkas ESOPT_Driver_Behaviour_Threshold_dan_Skor.xlsx. Pada prototipe nilai disimpan di peramban per
        tenant; pada implementasi nyata disimpan sebagai pengaturan tenant di basis data.
      </div>
    </div>
  )
}
