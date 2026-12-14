import { useState } from 'react'
import { UploadCloud, Droplet } from 'lucide-react'
import {
  EsthinkPage, SectionCard, InlineNotice, Field, Toggle, ConfirmDialog, useToast, useMockLoad,
} from './_shared'
import { ORG } from '../../lib/esthinkData'

const DEFAULT_BRANDING = {
  logoName: null,
  color: '#5821B6',
  header: 'PT Ritel Nusantara Prima',
  footer: 'Laporan ini dihasilkan otomatis oleh ESTHINK — data bersifat rahasia internal.',
  watermark: true,
}
const COLORS = ['#5821B6', '#0F172A', '#0EA5E9', '#DC2626', '#16A34A', '#F59E0B']

export default function WhiteLabel({ onNavigate }) {
  const { loading, ready } = useMockLoad('ok')
  const [branding, setBranding] = useState(DEFAULT_BRANDING)
  const [confirmReset, setConfirmReset] = useState(false)
  const [headerError, setHeaderError] = useState(null)
  const { show, node } = useToast()

  const set = patch => setBranding(b => ({ ...b, ...patch }))
  const save = () => {
    if (!branding.header.trim()) { setHeaderError('Nama header wajib diisi.'); return }
    show('Branding laporan tersimpan. Berlaku untuk PDF/Excel yang dihasilkan berikutnya.')
  }
  const reset = () => { setBranding(DEFAULT_BRANDING); setHeaderError(null); setConfirmReset(false); show('Branding dikembalikan ke default.') }

  return (
    <EsthinkPage title="White-label & Report Branding" subtitle="Logo, warna, header, dan footer untuk laporan PDF/Excel">
      <div style={{ marginBottom:16 }}>
        <InlineNotice tone="info">
          Fitur di luar brief awal (FR-K05) — ditampilkan untuk kelengkapan. Tidak mencakup custom domain (ADR-13).
        </InlineNotice>
      </div>

      {loading && <div style={{ height:340 }}/>}

      {ready && (
        <div className="g21">
          {/* LEFT — form */}
          <SectionCard title="Pengaturan Branding" sub="Diterapkan pada seluruh template laporan (Daily/Weekly/Monthly)">
            <Field label="Logo organisasi" hint="Format PNG/SVG, rasio 1:1 atau 4:1 disarankan. Preview lokal saja pada prototipe ini." span={2}>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <label className="btn-sm-outline" style={{ cursor:'pointer' }}>
                  <UploadCloud size={13}/> Pilih file
                  <input type="file" accept="image/png,image/svg+xml" style={{ display:'none' }}
                    onChange={e => set({ logoName: e.target.files?.[0]?.name || null })}/>
                </label>
                <span style={{ fontSize:11.5, color:'var(--text-300)' }}>{branding.logoName || 'Belum ada file dipilih — memakai placeholder logo.'}</span>
              </div>
            </Field>

            <Field label="Warna primer" hint="Digunakan pada header bar & aksen laporan." span={2}>
              <div>
                <div style={{ display:'flex', gap:9, marginTop:2 }}>
                  {COLORS.map(c => (
                    <button key={c} type="button" aria-label={`Pilih warna ${c}`} aria-pressed={branding.color === c}
                      onClick={() => set({ color: c })}
                      style={{
                        width:28, height:28, borderRadius:'50%', background:c, cursor:'pointer',
                        border: branding.color === c ? '2px solid var(--text-100)' : '2px solid transparent',
                        boxShadow: branding.color === c ? '0 0 0 2px var(--bg-surface), 0 0 0 3px ' + c : 'none',
                        position:'relative',
                      }}>
                      {c === '#5821B6' && branding.color !== c && (
                        <span style={{ position:'absolute', inset:-1, borderRadius:'50%', border:'1px dashed rgba(255,255,255,.5)' }}/>
                      )}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:6, display:'flex', alignItems:'center', gap:5 }}>
                  <Droplet size={11}/> Default ESTHINK: <span style={{ fontFamily:'var(--font-mono)' }}>#5821B6</span>
                </div>
              </div>
            </Field>

            <Field label="Nama header" required hint="Ditampilkan pada bagian atas cover & setiap halaman." error={headerError} span={2}>
              <input value={branding.header} onChange={e => { set({ header:e.target.value }); setHeaderError(null) }} className="input" />
            </Field>

            <Field label="Teks footer" hint="Ditampilkan pada bagian bawah setiap halaman laporan." span={2}>
              <textarea rows={2} value={branding.footer} onChange={e => set({ footer:e.target.value })} className="textarea" style={{ resize:'vertical' }} />
            </Field>

            <div style={{ marginBottom:16 }}>
              <Toggle checked={branding.watermark} onChange={v => set({ watermark:v })} label="Tampilkan watermark data-quality pada laporan"/>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:5, marginLeft:44 }}>
                Menandai halaman bila laporan mengandung metric dengan status PARTIAL/INSUFFICIENT.
              </div>
            </div>

            <div style={{ display:'flex', gap:9 }}>
              <button className="btn-sm" onClick={save}>Simpan Branding</button>
              <button className="btn-sm-outline" onClick={() => setConfirmReset(true)}>Reset ke default</button>
            </div>
          </SectionCard>

          {/* RIGHT — live preview */}
          <SectionCard title="Preview — Cover Laporan" sub="Contoh: Weekly Performance Report">
            <div style={{ border:'1px solid var(--border-base)', borderRadius:8, overflow:'hidden', background:'#fff' }}>
              <div style={{ background:branding.color, padding:'14px 16px', display:'flex', alignItems:'center', gap:10 }}>
                <div style={{
                  width:34, height:34, borderRadius:6, background:'rgba(255,255,255,.18)', border:'1px dashed rgba(255,255,255,.5)',
                  display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0,
                }}>
                  <span style={{ fontSize:9, color:'#fff', fontWeight:700 }}>{branding.logoName ? 'LOGO' : ORG.name.slice(0, 2).toUpperCase()}</span>
                </div>
                <span style={{ fontSize:12, color:'#fff', fontWeight:600 }}>{branding.header || ORG.name}</span>
              </div>
              <div style={{ padding:'26px 20px 20px', position:'relative', minHeight:150 }}>
                <div style={{ fontSize:9.5, letterSpacing:'.1em', color:'#94A3B8', textTransform:'uppercase', marginBottom:6 }}>ESTHINK · Retail &amp; F&amp;B</div>
                <div style={{ fontSize:19, fontWeight:700, color:'#0F172A', lineHeight:1.3, marginBottom:6 }}>Weekly Performance Report</div>
                <div style={{ fontSize:11.5, color:'#475569' }}>{ORG.name} · Periode W-1 Agu 2026</div>
                {branding.watermark && (
                  <div style={{
                    position:'absolute', top:'50%', left:'50%', transform:'translate(-50%,-50%) rotate(-22deg)',
                    fontSize:13, fontWeight:700, letterSpacing:'.08em', color:'rgba(220,38,38,.18)', whiteSpace:'nowrap', pointerEvents:'none',
                  }}>DATA QUALITY: PARTIAL PADA 1 OUTLET</div>
                )}
              </div>
              <div style={{ borderTop:'1px solid #E2E8F0', padding:'10px 16px', fontSize:9.5, color:'#94A3B8', lineHeight:1.5 }}>
                {branding.footer}
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      <ConfirmDialog open={confirmReset} title="Reset branding ke default?"
        body="Logo, warna, header, dan footer akan dikembalikan ke pengaturan default ESTHINK. Tindakan ini tidak memengaruhi laporan yang sudah pernah dihasilkan."
        confirmLabel="Reset" onCancel={() => setConfirmReset(false)} onConfirm={reset}/>
      {node}
    </EsthinkPage>
  )
}
