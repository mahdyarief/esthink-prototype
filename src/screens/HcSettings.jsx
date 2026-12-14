import { useState, useEffect } from 'react'
import { RotateCcw, Sliders, ClipboardCheck } from 'lucide-react'
import {
  HC_THRESHOLDS, PRODUCT_DEFAULT_VERSION, READINESS_TEMPLATES, ROOM_TEMPLATES, CRITERIA,
  loadHcOverrides, saveHcOverrides, loadTemplateOverrides, saveTemplateOverrides,
} from '../lib/hcOps'
import { INPUT } from '../components/HcUi'

// ── Healthcare · Konfigurasi (default produk vs nilai per RS) ────────────────
// ESOPT dijual Estrada ke banyak RS. Default produk milik Estrada dan berlaku
// untuk semua pelanggan; RS hanya mengisi nilai sendiri bila berbeda.
export default function HcSettings({ tenantId }) {
  const [ov, setOv] = useState({})
  const [tplOv, setTplOv] = useState({})
  useEffect(() => { setOv(loadHcOverrides(tenantId)); setTplOv(loadTemplateOverrides(tenantId)) }, [tenantId])

  const setThreshold = (k, v) => { const next = { ...ov }; if (v === '') delete next[k]; else next[k] = v; setOv(next); saveHcOverrides(tenantId, next) }
  const tplOf = (t) => tplOv[t.type] || t.crit
  const sumOf = (t) => tplOf(t).reduce((s, c) => s + Number(c[1]), 0)
  const setTpl = (t, i, patch) => {
    const crit = tplOf(t).map((c, j) => j === i ? [c[0], patch.w ?? c[1], patch.c ?? c[2]] : c)
    const next = { ...tplOv, [t.type]: crit }; setTplOv(next); saveTemplateOverrides(tenantId, next)
  }
  const resetTpl = (t) => { const next = { ...tplOv }; delete next[t.type]; setTplOv(next); saveTemplateOverrides(tenantId, next) }

  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Healthcare · Konfigurasi</h1>
        <div className="page-sub">{PRODUCT_DEFAULT_VERSION}. Kosongkan nilai RS untuk kembali memakai default produk.</div>
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:8 }}>
          <Sliders size={13} style={{ color:'var(--cyan)' }}/><span className="sect-lbl">Threshold Operasional</span>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Ref</th><th>Threshold</th><th>Default Produk</th><th>Nilai RS Ini</th><th>Berlaku</th></tr></thead>
          <tbody>
            {HC_THRESHOLDS.map(t => {
              const custom = ov[t.k] !== undefined
              return (
                <tr key={t.k}>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{t.ref}</td>
                  <td style={{ fontSize:12 }}>{t.label}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-200)' }}>{t.def} {t.unit}</td>
                  <td style={{ width:130 }}><input className="input" aria-label={`Nilai RS: ${t.label}`} style={{ padding:'5px 8px', fontSize:12 }} type="number" min="0" placeholder={String(t.def)} value={ov[t.k] ?? ''} onChange={e => setThreshold(t.k, e.target.value)}/></td>
                  <td><span className={`badge ${custom ? 'badge-warn' : 'badge-info'}`} style={{ fontSize:9 }}>{custom ? 'Nilai RS' : 'Default produk'}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table></div>
      </div>

      <div className="card p-[15px] gap-0" style={{ marginBottom:16 }}>
        <div className="sect-lbl mb-3" style={{ display:'flex', alignItems:'center', gap:8 }}><ClipboardCheck size={13} style={{ color:'var(--cyan)' }}/> Template Readiness per Tipe Alat (bobot total harus 100)</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(320px, 1fr))', gap:12 }}>
          {READINESS_TEMPLATES.map(t => {
            const sum = sumOf(t), custom = !!tplOv[t.type]
            return (
              <div key={t.type} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'10px 12px' }}>
                <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                  <span style={{ fontSize:12.5, fontWeight:600, color:'var(--text-100)' }}>{t.type}</span>
                  <span className={`badge ${custom ? 'badge-warn' : 'badge-info'}`} style={{ fontSize:9 }}>{custom ? 'Nilai RS' : 'Default produk'}</span>
                  <span style={{ marginLeft:'auto', fontFamily:'var(--font-mono)', fontSize:11, color: sum === 100 ? 'var(--up)' : 'var(--down)' }}>Σ {sum}</span>
                  {custom && <button className="btn btn-sm-ghost" title="Kembali ke default produk" aria-label={`Reset ${t.type}`} onClick={() => resetTpl(t)} style={{ padding:'2px 6px' }}><RotateCcw size={11}/></button>}
                </div>
                {tplOf(t).map(([k, w, c], i) => (
                  <div key={k} style={{ display:'flex', alignItems:'center', gap:8, padding:'3px 0', fontSize:11.5 }}>
                    <span style={{ flex:1, color:'var(--text-200)' }}>{CRITERIA[k]?.l || k}{CRITERIA[k]?.auto && <span style={{ color:'var(--text-300)', fontSize:10 }}> (otomatis)</span>}</span>
                    <input className="input" aria-label={`Bobot ${CRITERIA[k]?.l} ${t.type}`} style={{ width:54, padding:'3px 6px', fontSize:11 }} type="number" min="0" max="100" value={w} onChange={e => setTpl(t, i, { w:Number(e.target.value) })}/>
                    <label style={{ display:'flex', alignItems:'center', gap:4, fontSize:10.5, color:'var(--text-300)', cursor:'pointer' }}>
                      <input className="input" type="checkbox" checked={!!c} onChange={e => setTpl(t, i, { c:e.target.checked ? 1 : 0 })}/> kritis
                    </label>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)' }}><span className="sect-lbl">Template Syarat Ruang (Default Produk)</span></div>
        <div className="table-container"><table className="table dtable">
          <thead><tr><th>Jenis Ruang</th><th>Alat Wajib</th><th>Sistem Wajib</th></tr></thead>
          <tbody>
            {Object.entries(ROOM_TEMPLATES).map(([k, v]) => (
              <tr key={k}><td style={{ fontSize:12, fontWeight:500 }}>{k}</td><td style={{ fontSize:11.5, color:'var(--text-200)' }}>{v.req.join(', ')}</td><td style={{ fontSize:11.5, color:'var(--text-200)' }}>{v.facility.join(', ')}</td></tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  )
}
