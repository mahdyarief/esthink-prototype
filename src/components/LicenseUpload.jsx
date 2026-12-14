import { useState } from 'react'
import { Upload, ShieldCheck, XCircle, CheckCircle2 } from 'lucide-react'
import { companyByName } from '../lib/licenseMaster'
import { verifyLicenseFile, applyLicenseFile, deploymentLabel } from '../lib/licenses'

// ============================================================================
// Unggah file lisensi (.lic) — jalur aktivasi mandiri Company Admin.
//
// Dipakai di dua tempat, dan ini disengaja:
//   1. Langganan Saya   — untuk perpanjangan / penggantian file.
//   2. "Modul belum aktif" — saat lisensi belum ada atau sudah locked. Tanpa ini
//      tenant terjebak: seluruh menu tertutup, termasuk halaman untuk
//      mengunggah lisensinya sendiri.
//
// Verifikasi berjalan LOKAL: tanda tangan dihitung ulang dari isi file, jadi
// instalasi on-premise tanpa internet tetap bisa mengaktifkan lisensinya
// (PRD ESOPT §3.4 — validasi offline).
// ============================================================================
export default function LicenseUpload({ tenantName, onApplied, compact = false }) {
  const [check, setCheck] = useState(null)
  const company = companyByName(tenantName)

  const readFile = (file) => {
    if (!file) return
    const r = new FileReader()
    r.onload  = () => setCheck({ ...verifyLicenseFile(String(r.result), company), fileName: file.name })
    r.onerror = () => setCheck({ ok: false, code: 'read', message: 'File gagal dibaca.' })
    r.readAsText(file)
  }
  const applyFile = () => {
    if (!check?.ok) return
    applyLicenseFile(check.payload)
    setCheck({ ok: true, code: 'applied', message: 'Lisensi berhasil diaktifkan.', payload: check.payload })
    onApplied?.()
  }

  return (
    <div>
      {!compact && (
        <div style={{ fontSize:11.5, color:'var(--text-300)', lineHeight:1.7, marginBottom:12 }}>
          Estrada mengirimkan file lisensi <b>.lic</b> setelah kontrak atau perpanjangan. Unggah di sini untuk
          mengaktifkannya. Verifikasi dilakukan <b>di instalasi ini</b> — tanda tangan file dicek tanpa koneksi ke
          Estrada, sehingga deployment on-premise tanpa internet tetap bisa aktif.
        </div>
      )}

      <div style={{ display:'flex', gap:10, alignItems:'center', flexWrap:'wrap', justifyContent: compact ? 'center' : 'flex-start' }}>
        <label className="btn-sm-outline" style={{ cursor:'pointer' }}>
          <Upload size={13}/> Pilih file .lic
          <input type="file" accept=".lic,.json,application/json" style={{ display:'none' }}
            onChange={e => { readFile(e.target.files?.[0]); e.target.value = '' }}/>
        </label>
        {check?.fileName && <span style={{ fontSize:11.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{check.fileName}</span>}
        {check && <button className="btn-sm-ghost" onClick={() => setCheck(null)}>Bersihkan</button>}
      </div>

      {check && (
        <div style={{ marginTop:12, padding:'11px 13px', borderRadius:8, textAlign:'left',
          border:`1px solid ${check.ok ? 'var(--up)' : 'var(--down)'}`,
          background: check.ok ? 'rgba(46,204,113,.07)' : 'rgba(231,76,60,.07)' }}>
          <div style={{ display:'flex', alignItems:'flex-start', gap:9 }}>
            {check.ok ? <ShieldCheck size={15} style={{ color:'var(--up)', flexShrink:0, marginTop:1 }}/>
                      : <XCircle size={15} style={{ color:'var(--down)', flexShrink:0, marginTop:1 }}/>}
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:12.5, color:'var(--text-100)', fontWeight:600 }}>
                {check.code === 'applied' ? 'Lisensi aktif' : check.ok ? 'File lisensi valid' : 'File lisensi ditolak'}
              </div>
              <div style={{ fontSize:11.5, color:'var(--text-200)', marginTop:2, lineHeight:1.6 }}>{check.message}</div>
              {check.payload && (
                <div style={{ fontSize:11, color:'var(--text-300)', marginTop:6, fontFamily:'var(--font-mono)', lineHeight:1.7 }}>
                  {check.payload.licenseNo} · {check.payload.companyName || '—'}<br/>
                  {check.payload.start} → {check.payload.expiry} · grace {check.payload.graceDays} hari · {deploymentLabel(check.payload.deployment)}
                </div>
              )}
              {check.ok && check.code !== 'applied' && (
                <button className="btn-sm" style={{ marginTop:10 }} onClick={applyFile}>
                  <CheckCircle2 size={13}/> Aktifkan sekarang
                </button>
              )}
              {check.code === 'applied' && (
                <button className="btn-sm" style={{ marginTop:10 }} onClick={() => location.reload()}>
                  Muat ulang aplikasi
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {!compact && (
        <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:10, lineHeight:1.65 }}>
          Yang membuat file ditolak: tanda tangan tidak cocok (file diubah), diterbitkan untuk perusahaan lain,
          masa berlakunya sudah lewat grace, atau kodenya sudah dipakai di instalasi lain.
        </div>
      )}
    </div>
  )
}
