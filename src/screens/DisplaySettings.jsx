import { useState, useEffect, useRef } from 'react'
import { Monitor, Upload, Trash2, Image as ImageIcon } from 'lucide-react'
import { DEFAULT_DISPLAY, loadDisplay, saveDisplay } from '../lib/displaySettings'
import { DEVICE_TYPES, MAX_ICON_BYTES, loadIcons, setIcon } from '../lib/topoIcons'

// Settings ▸ Display — preferensi tampilan antar-screen + ikon perangkat
// Network Topology (per tenant).
export default function DisplaySettings({ tenantId, role }) {
  const isAdmin = role === 'super_admin'
  const [display, setDisplay] = useState(DEFAULT_DISPLAY)
  const [icons, setIcons] = useState({})
  const [iconErr, setIconErr] = useState(null)
  const inputs = useRef({})

  useEffect(() => {
    setDisplay(loadDisplay(tenantId))
    setIcons(loadIcons(tenantId))
    setIconErr(null)
  }, [tenantId])

  const toggle = (key) => {
    setDisplay(prev => {
      const next = { ...prev, [key]: !prev[key] }
      saveDisplay(tenantId, next)
      return next
    })
  }

  const onPickIcon = (type, file) => {
    if (!file) return
    setIconErr(null)
    if (!/^image\/(png|svg\+xml|jpeg|webp)$/.test(file.type)) { setIconErr('Format harus PNG/JPG/SVG/WebP.'); return }
    if (file.size > MAX_ICON_BYTES) { setIconErr(`Ukuran maksimal ${Math.round(MAX_ICON_BYTES/1024)} KB. File Anda ${Math.round(file.size/1024)} KB.`); return }
    const reader = new FileReader()
    reader.onload = () => {
      try { setIcons({ ...setIcon(tenantId, type, reader.result) }) }
      catch { setIconErr('Gagal menyimpan — kemungkinan kuota penyimpanan penuh. Coba ikon lebih kecil.') }
    }
    reader.readAsDataURL(file)
  }
  const removeIcon = (type) => setIcons({ ...setIcon(tenantId, type, null) })

  const ROWS = [
    { key:'showSlaSection', label:'Tampilkan section Kontrak SLA', sub:'Hide/show tabel & widget Kontrak SLA Berisiko di Dashboard Finansial' },
  ]

  return (
    <div>
      <div className="page-hdr">
        <h1 className="page-title">Display</h1>
        <div className="page-sub">{isAdmin ? 'Atur tampilan dashboard & ikon perangkat Network Topology (per tenant)' : 'Atur ikon perangkat Network Topology (per tenant)'}</div>
      </div>

      {/* Preferensi tampilan — hanya Super Admin (mis. toggle Kontrak SLA) */}
      {isAdmin && <>
      <div className="sect-lbl mb-3">Preferensi Tampilan</div>
      <div className="card p-[15px] gap-0" style={{maxWidth:620,padding:0,overflow:'hidden',marginBottom:20}}>
        {ROWS.map((r,i)=>(
          <div key={r.key} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:16,padding:'14px 18px',borderTop: i ? '1px solid var(--border-dim)' : 'none'}}>
            <div>
              <div style={{fontSize:13,color:'var(--text-100)',fontWeight:500}}>{r.label}</div>
              <div style={{fontSize:11,color:'var(--text-300)',marginTop:3}}>{r.sub}</div>
            </div>
            <button onClick={()=>toggle(r.key)} role="switch" aria-checked={display[r.key]}
              aria-label={`${display[r.key] ? 'Sembunyikan' : 'Tampilkan'} ${r.label}`}
              style={{
                width:42, height:23, borderRadius:12, border:'none', cursor:'pointer', flexShrink:0,
                background: display[r.key] ? 'var(--cyan)' : 'var(--bg-overlay)',
                position:'relative', transition:'background var(--t-fast)',
                boxShadow: display[r.key] ? 'none' : 'inset 0 0 0 1px var(--border-base)',
              }}>
              <span style={{position:'absolute', top:2, left: display[r.key] ? 21 : 2, width:19, height:19, borderRadius:'50%', background:'#fff', transition:'left var(--t-fast)'}}/>
            </button>
          </div>
        ))}
      </div>
      </>}

      {/* Ikon perangkat Network Topology — semua role */}
      <div className="sect-lbl mb-3">Ikon Perangkat — Network Topology</div>
      <div className="card p-[15px] gap-0" style={{maxWidth:720}}>
        <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:12}}>
          Unggah ikon PNG per tipe perangkat untuk menggantikan bentuk default di Network Topology.
        </div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(150px,1fr))',gap:12}}>
          {DEVICE_TYPES.map(t=>{
            const uri = icons[t.key]
            return (
            <div key={t.key} style={{border:'1px solid var(--border-dim)',borderRadius:'var(--radius)',padding:12,display:'flex',flexDirection:'column',alignItems:'center',gap:8,background:'var(--bg-overlay)'}}>
              <div style={{width:56,height:56,display:'flex',alignItems:'center',justifyContent:'center',background:'var(--bg-surface)',borderRadius:8,border:'1px solid var(--border-dim)',overflow:'hidden'}}>
                {uri
                  ? <img src={uri} alt={t.label} style={{maxWidth:'100%',maxHeight:'100%',objectFit:'contain'}}/>
                  : <ImageIcon size={22} style={{color:'var(--text-300)'}}/>}
              </div>
              <div style={{fontSize:12,fontWeight:600,color:'var(--text-100)'}}>{t.label}</div>
              <div style={{display:'flex',gap:6}}>
                <button className="btn btn-sm-outline" onClick={()=>inputs.current[t.key]?.click()}>
                  <Upload size={11}/> {uri ? 'Ganti' : 'Unggah'}
                </button>
                {uri && <button className="btn btn-sm-ghost" aria-label={`Hapus ikon ${t.label}`} onClick={()=>removeIcon(t.key)}><Trash2 size={12} style={{color:'var(--down)'}}/></button>}
              </div>
              <input className="input" ref={el=>{ inputs.current[t.key]=el }} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp"
                onChange={e=>{ onPickIcon(t.key, e.target.files?.[0]); e.target.value='' }} style={{display:'none'}}/>
            </div>
          )})}
        </div>
        {iconErr && <div style={{fontSize:12,color:'var(--down)',marginTop:12}}>{iconErr}</div>}
        <div style={{fontSize:11,color:'var(--text-300)',marginTop:12}}>
          Disarankan PNG transparan persegi (mis. 128×128), maks {Math.round(MAX_ICON_BYTES/1024)} KB. Node tanpa ikon kustom memakai bentuk default.
        </div>
      </div>

      <div style={{display:'flex',alignItems:'center',gap:8,marginTop:14,fontSize:11.5,color:'var(--text-300)'}}>
        <Monitor size={13} style={{color:'var(--cyan)'}}/>
        Perubahan tersimpan otomatis & berlaku saat membuka kembali screen terkait.
      </div>
    </div>
  )
}
