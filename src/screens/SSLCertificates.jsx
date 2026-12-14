import { useState, useEffect } from 'react'
import { ShieldCheck, RefreshCw, Plus, Upload, Download, X, RotateCw, Trash2 } from 'lucide-react'
import { getSeries } from '../lib/api'
import { onActivateKey, useFocusTrap } from '../lib/a11y'
import {
  loadCerts, seedCerts, addCert, addCerts, updateCert, removeCert, normCert,
  parseCertFile, CERT_CSV_TEMPLATE, CERT_XLS_TEMPLATE,
} from '../lib/sslCerts'
import { downloadXLSX } from '../lib/xlsx'

const NOW = new Date('2026-06-29T00:00:00+07:00')
const toISO = (d) => d.toISOString().slice(0, 10)
const plusDays = (base, days) => toISO(new Date(base.getTime() + days * 86400000))

const daysUntil = (iso) => {
  if (!iso) return null
  const d = new Date(String(iso).length <= 10 ? iso + 'T00:00:00+07:00' : iso)
  if (Number.isNaN(d.getTime())) return null
  return Math.round((d.getTime() - NOW.getTime()) / 86400000)
}
const leftColor = (d) => d == null ? 'var(--text-300)' : d <= 7 ? 'var(--down)' : d <= 30 ? 'var(--warn)' : 'var(--up)'
// Teks status untuk ekspor — sengaja sejajar dengan statusBadge() di bawah,
// supaya isi berkas Excel sama persis dengan yang terbaca di layar.
const statusText = (d) => {
  if (d == null) return '—'
  if (d < 0)   return 'Expired'
  if (d <= 7)  return 'Kritis'
  if (d <= 30) return 'Akan Expire'
  return 'Valid'
}
const statusBadge = (d) => {
  if (d == null) return <span className="badge badge-unknown">—</span>
  if (d < 0)   return <span className="badge badge-critical">Expired</span>
  if (d <= 7)  return <span className="badge badge-critical">Kritis</span>
  if (d <= 30) return <span className="badge badge-warn">Akan Expire</span>
  return <span className="badge badge-up">Valid</span>
}
const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', boxSizing:'border-box' }

export default function SSLCertificates({ tenantId }) {
  const [certs, setCerts] = useState(null)   // null = loading
  const [err, setErr] = useState(null)
  const [cardFilter, setCardFilter] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [renewC, setRenewC] = useState(null)

  const load = () => {
    if (!tenantId) return
    const stored = loadCerts(tenantId)
    if (stored !== null) { setCerts(stored); return }
    setCerts(null); setErr(null)
    getSeries(tenantId, 'ssl.certs')
      .then(d => setCerts(seedCerts(tenantId, (d ?? []).map(normCert))))
      .catch(e => { setErr(e.message); setCerts(seedCerts(tenantId, [])) })
  }
  useEffect(() => { load() }, [tenantId])
  const refresh = () => setCerts(loadCerts(tenantId) || [])

  // Lengkapi tiap cert dengan sisa hari (dihitung dari expiry).
  const rows = (certs ?? []).map(c => ({ ...c, daysLeft: daysUntil(c.expiry) }))
  const inBucket = (c, key) => {
    const d = c.daysLeft
    if (d == null) return false
    if (key === 'valid')   return d > 30
    if (key === 'exp30')   return d >= 0 && d <= 30
    if (key === 'exp7')    return d >= 0 && d <= 7
    if (key === 'expired') return d < 0
    return true
  }
  const shown = cardFilter ? rows.filter(c => inBucket(c, cardFilter)) : rows

  // Ekspor mengikuti APA YANG TERLIHAT: kalau kartu KPI sedang dipakai sebagai
  // filter, hanya baris itu yang ikut. Nama berkas menyebut filternya supaya
  // penerima tahu ini sebagian, bukan seluruh registry.
  const EXPORT_COLS = [
    { key:'domain',   label:'Domain',          width:34 },
    { key:'issuer',   label:'Issuer',          width:20 },
    { key:'type',     label:'Tipe',            width:10 },
    { key:'issued',   label:'Tanggal Terbit',  width:16 },
    { key:'expiry',   label:'Tanggal Expiry',  width:16 },
    { key:'daysLeft', label:'Sisa Hari',       width:11, type:'number' },
    { key:'status',   label:'Status',          width:14 },
    { key:'renewals', label:'Jumlah Perbaruan', width:16, type:'number' },
  ]
  const exportXlsx = () => {
    const suffix = cardFilter ? `_${cardFilter}` : ''
    // Tanggal lokal, bukan toISO() — toISO memakai UTC, sehingga tanggal WIB
    // dini hari akan tertulis mundur satu hari pada nama berkas.
    const stamp = [NOW.getFullYear(), NOW.getMonth() + 1, NOW.getDate()]
      .map((n, i) => (i ? String(n).padStart(2, '0') : n)).join('-')
    downloadXLSX(`ssl_certificates${suffix}_${stamp}.xlsx`, {
      sheetName: 'SSL Certificates',
      columns: EXPORT_COLS,
      rows: shown.map(c => ({
        domain: c.domain, issuer: c.issuer, type: c.type,
        issued: c.issued || '', expiry: c.expiry || '',
        daysLeft: c.daysLeft, status: statusText(c.daysLeft), renewals: c.renewals || 0,
      })),
    })
  }

  const KPI = [
    { key:'valid',   label:'Valid',            val: certs===null ? '—' : rows.filter(c=>inBucket(c,'valid')).length,   c:'c-up',   color:'var(--up)' },
    { key:'exp30',   label:'Expiring ≤30 Hari', val: certs===null ? '—' : rows.filter(c=>inBucket(c,'exp30')).length,  c:'c-warn', color:'var(--warn)' },
    { key:'exp7',    label:'Expiring ≤7 Hari',  val: certs===null ? '—' : rows.filter(c=>inBucket(c,'exp7')).length,   c:'c-down', color:'var(--down)' },
    { key:'expired', label:'Expired',          val: certs===null ? '—' : rows.filter(c=>inBucket(c,'expired')).length, c:'c-down', color:'var(--down)' },
  ]

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">SSL Certificates</h1>
          <div className="page-sub">Pantau masa berlaku sertifikat SSL/TLS domain & layanan</div>
        </div>
        <div style={{display:'flex',gap:8}}>
          <button className="btn btn-sm-outline" onClick={exportXlsx}
            disabled={certs===null || shown.length===0}
            title={shown.length===0 ? 'Tidak ada baris untuk diekspor' : `Ekspor ${shown.length} sertifikat ke Excel`}>
            <Download size={13}/> Export
          </button>
          <button className="btn btn-sm-outline" onClick={()=>setShowImport(true)}><Upload size={13}/> Import</button>
          <button className="btn btn-sm-primary" onClick={()=>setShowAdd(true)}><Plus size={13}/> Tambah Sertifikat</button>
          <button className="btn btn-sm-outline" onClick={()=>{ setErr(null); load() }}><RefreshCw size={13}/> Refresh</button>
        </div>
      </div>

      {/* KPI strip — klik untuk memfilter tabel (klik lagi untuk reset) */}
      <div className="g4 mb-4">
        {KPI.map(k=>{
          const active = cardFilter === k.key
          const onPick = () => setCardFilter(active ? null : k.key)
          return (
          <div key={k.label} className={`kpi ${k.c}`} onClick={onPick} role="button" tabIndex={0}
            onKeyDown={onActivateKey(onPick)} aria-label={`Filter sertifikat: ${k.label}`}
            style={{cursor:'pointer', boxShadow: active ? `inset 0 0 0 2px ${k.color}` : 'none'}}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <ShieldCheck size={40} className="kpi-icon"/>
          </div>
        )})}
      </div>

      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Domain</th><th>Issuer</th><th>Tipe</th><th>Tanggal Terbit</th>
              <th>Tanggal Expiry</th><th>Sisa Hari</th><th>Status</th><th>Aksi</th>
            </tr></thead>
            <tbody>
              {certs===null && (
                <tr><td colSpan={8} style={{textAlign:'center',padding:24,color:'var(--text-300)',fontSize:12}}>{err ? `Gagal memuat: ${err}` : 'Memuat…'}</td></tr>
              )}
              {certs!==null && shown.length===0 && (
                <tr><td colSpan={8} style={{textAlign:'center',padding:24,color:'var(--text-300)',fontSize:12}}>{cardFilter ? 'Tidak ada sertifikat untuk filter ini.' : 'Belum ada sertifikat. Klik "Tambah Sertifikat".'}</td></tr>
              )}
              {shown.map((c)=>(
                <tr key={c.id}>
                  <td><span style={{fontWeight:500,color:'var(--text-100)'}}>{c.domain}</span>
                    {c.renewals > 0 && <span className="tag" style={{marginLeft:6,fontSize:9}}>renewed ×{c.renewals}</span>}</td>
                  <td style={{fontSize:12,color:'var(--text-200)'}}>{c.issuer}</td>
                  <td><span className="tag">{c.type}</span></td>
                  <td><span className="mono" style={{fontSize:11,color:'var(--text-300)'}}>{c.issued || '—'}</span></td>
                  <td><span className="mono" style={{fontSize:11,color:'var(--text-300)'}}>{c.expiry || '—'}</span></td>
                  <td><span className="mono" style={{fontSize:12,fontWeight:700,color:leftColor(c.daysLeft)}}>
                    {c.daysLeft == null ? '—' : `${c.daysLeft} hari`}
                  </span></td>
                  <td>{statusBadge(c.daysLeft)}</td>
                  <td>
                    <div style={{display:'flex',gap:4}}>
                      <button className="btn btn-sm-outline" onClick={()=>setRenewC(c)}><RotateCw size={11}/> Perbarui</button>
                      <button className="btn btn-sm-ghost" aria-label={`Hapus ${c.domain}`} onClick={()=>{ removeCert(tenantId, c.id); refresh() }}><Trash2 size={12} style={{color:'var(--down)'}}/></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>

      {showAdd && <AddCertPanel tenantId={tenantId} onClose={()=>setShowAdd(false)} onDone={()=>{ refresh(); setShowAdd(false) }}/>}
      {showImport && <ImportCertPanel tenantId={tenantId} onClose={()=>setShowImport(false)} onDone={()=>{ refresh(); setShowImport(false) }}/>}
      {renewC && <RenewModal tenantId={tenantId} cert={renewC} onClose={()=>setRenewC(null)} onDone={()=>{ refresh(); setRenewC(null) }}/>}
    </div>
  )
}

function Fld({ label, children }) {
  return <label style={{display:'flex',flexDirection:'column',gap:5}}><span style={{fontSize:11,color:'var(--text-300)'}}>{label}</span>{children}</label>
}

// ── Tambah sertifikat (kolom sama dengan tabel) ─────────────────────────────
function AddCertPanel({ tenantId, onClose, onDone }) {
  const ref = useFocusTrap(true)
  const [f, setF] = useState({ domain:'', issuer:'', type:'DV', issued:'', expiry:'' })
  const set = (k,v) => setF(p=>({...p,[k]:v}))
  const save = () => { if (!f.domain.trim()) return; addCert(tenantId, f); onDone() }
  return (
    <>
      <div className="so-back" onClick={onClose}/>
      <div className="slide-over" role="dialog" aria-modal="true" aria-label="Tambah Sertifikat" ref={ref} tabIndex={-1}>
        <div className="so-hdr">
          <div><h2 className="so-title">Tambah Sertifikat SSL</h2></div>
          <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={15}/></button>
        </div>
        <div className="so-body" style={{display:'flex',flexDirection:'column',gap:12}}>
          <Fld label="Domain"><input className="input" value={f.domain} onChange={e=>set('domain',e.target.value)} placeholder="mis. portal.contoso.co.id"/></Fld>
          <Fld label="Issuer"><input className="input" value={f.issuer} onChange={e=>set('issuer',e.target.value)} placeholder="mis. DigiCert / Let's Encrypt"/></Fld>
          <Fld label="Tipe">
            <select className="select w-full" value={f.type} onChange={e=>set('type',e.target.value)}>
              {['DV','OV','EV','Wildcard'].map(o=><option key={o} value={o}>{o}</option>)}
            </select>
          </Fld>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
            <Fld label="Tanggal Terbit"><input className="input" type="date" value={f.issued} onChange={e=>set('issued',e.target.value)}/></Fld>
            <Fld label="Tanggal Expiry"><input className="input" type="date" value={f.expiry} min={f.issued||undefined} onChange={e=>set('expiry',e.target.value)}/></Fld>
          </div>
          <button className="btn btn-primary" onClick={save} disabled={!f.domain.trim()}><Plus size={14}/> Simpan Sertifikat</button>
        </div>
      </div>
    </>
  )
}

// ── Perbarui (Opsi B): update tanggal terbit & expiry → status dihitung ulang ─
function RenewModal({ tenantId, cert, onClose, onDone }) {
  const ref = useFocusTrap(true)
  const [issued, setIssued] = useState(toISO(NOW))
  const [expiry, setExpiry] = useState(plusDays(NOW, 365))
  const save = () => {
    updateCert(tenantId, cert.id, { issued, expiry, renewals: (cert.renewals || 0) + 1 })
    onDone()
  }
  return (
    <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.6)',zIndex:90,display:'flex',alignItems:'center',justifyContent:'center',padding:20}} onClick={e=>{ if(e.target===e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label="Perbarui Sertifikat" ref={ref} tabIndex={-1}
        style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:10,width:420,maxWidth:'100%',boxShadow:'var(--shadow-md)'}}>
        <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border-dim)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
          <div>
            <h2 style={{fontSize:15,fontWeight:700,color:'var(--text-100)',margin:0}}>Perbarui Sertifikat</h2>
            <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:2}}>{cert.domain}</div>
          </div>
          <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={15}/></button>
        </div>
        <div style={{padding:20,display:'flex',flexDirection:'column',gap:12}}>
          <div style={{fontSize:11.5,color:'var(--text-300)',lineHeight:1.5,background:'var(--bg-overlay)',border:'1px solid var(--border-dim)',borderRadius:'var(--radius)',padding:'9px 11px'}}>
            Masukkan tanggal sertifikat baru setelah diperpanjang di CA. Sisa hari & status dihitung ulang otomatis.
          </div>
          <Fld label="Tanggal Terbit Baru"><input className="input" type="date" value={issued} onChange={e=>setIssued(e.target.value)}/></Fld>
          <Fld label="Tanggal Expiry Baru"><input className="input" type="date" value={expiry} min={issued||undefined} onChange={e=>setExpiry(e.target.value)}/></Fld>
          <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:4}}>
            <button className="btn btn-sm-outline" onClick={onClose}>Batal</button>
            <button className="btn btn-sm-primary" onClick={save}><RotateCw size={13}/> Simpan Perbaruan</button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Import CSV / Excel ──────────────────────────────────────────────────────
function ImportCertPanel({ tenantId, onClose, onDone }) {
  const ref = useFocusTrap(true)
  const [text, setText] = useState('')
  const [preview, setPreview] = useState(null)
  const [err, setErr] = useState(null)

  const validate = (c) => !c.domain ? 'domain kosong' : null
  const onFile = (e) => {
    const f = e.target.files?.[0]; if (!f) return
    const r = new FileReader(); r.onload = () => { setText(String(r.result)); doParse(String(r.result)) }; r.readAsText(f)
  }
  const doParse = (t) => {
    const { certs, error } = parseCertFile(t ?? text)
    if (error) { setErr(error); setPreview(null); return }
    setErr(null); setPreview(certs.map(c => ({ ...c, _err: validate(c) })))
  }
  const confirm = () => {
    const valid = (preview || []).filter(c => !c._err)
    if (valid.length) { addCerts(tenantId, valid.map(({ _err, ...c }) => c)); onDone() }
  }
  const download = (content, name, mime) => { const b=new Blob([content],{type:mime}); const u=URL.createObjectURL(b); const a=document.createElement('a'); a.href=u; a.download=name; a.click(); URL.revokeObjectURL(u) }

  return (
    <>
      <div className="so-back" onClick={onClose}/>
      <div className="slide-over" role="dialog" aria-modal="true" aria-label="Import Sertifikat" ref={ref} tabIndex={-1}>
        <div className="so-hdr">
          <div><h2 className="so-title">Import Sertifikat</h2>
            <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:2}}>Unggah .csv / .xls atau tempel data. Pratinjau muncul sebelum impor.</div></div>
          <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={15}/></button>
        </div>
        <div className="so-body" style={{display:'flex',flexDirection:'column',gap:14}}>
          <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
            <label className="btn btn-sm-outline" style={{cursor:'pointer'}}>
              <Upload size={13}/> Pilih file (.csv / .xls)
              <input className="input" type="file" accept=".csv,.xls,.xlsx,text/csv,text/plain,application/vnd.ms-excel" onChange={onFile} style={{display:'none'}}/>
            </label>
            <button className="btn btn-sm-ghost" onClick={()=>download(CERT_XLS_TEMPLATE,'template_ssl.xls','application/vnd.ms-excel')}><Download size={13}/> Template Excel</button>
            <button className="btn btn-sm-ghost" onClick={()=>download(CERT_CSV_TEMPLATE,'template_ssl.csv','text/csv;charset=utf-8')}><Download size={13}/> Template CSV</button>
          </div>
          <div style={{fontSize:11,color:'var(--text-300)',lineHeight:1.6}}>Kolom: <span className="mono">domain, issuer, tipe, terbit, expiry</span>.</div>
          <label style={{display:'flex',flexDirection:'column',gap:6}}>
            <span style={{fontSize:11,color:'var(--text-300)'}}>Atau tempel data CSV</span>
            <textarea className="textarea" value={text} onChange={e=>setText(e.target.value)} onBlur={()=>text&&doParse()} rows={5}
              placeholder={CERT_CSV_TEMPLATE} style={{ resize:'vertical', fontFamily:'var(--font-mono)', fontSize:11 }}/>
          </label>
          <div><button className="btn btn-sm-outline" onClick={()=>doParse()} disabled={!text.trim()}>Pratinjau</button></div>
          {err && <div style={{fontSize:12,color:'var(--down)'}}>{err}</div>}
          {preview && (() => {
            const validN = preview.filter(c=>!c._err).length, errN = preview.length - validN
            return (
              <div>
                <div style={{fontSize:11,color:'var(--text-300)',marginBottom:6,fontWeight:600,textTransform:'uppercase',letterSpacing:'.05em'}}>Pratinjau ({preview.length} baris)</div>
                <div style={{display:'flex',gap:14,marginBottom:8,fontSize:12}}>
                  <span style={{color:'var(--up)'}}>✓ {validN} valid</span>
                  {errN>0 && <span style={{color:'var(--down)'}}>⚠ {errN} error</span>}
                </div>
                <div style={{maxHeight:220,overflowY:'auto',border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                  <div className="table-container"><table className="table dtable"><thead><tr><th>Domain</th><th>Issuer</th><th>Tipe</th><th>Expiry</th><th>Status</th></tr></thead>
                    <tbody>{preview.map((c,i)=>(
                      <tr key={i} style={{background:c._err?'var(--down-dim)':'transparent'}}>
                        <td style={{fontSize:11.5}}>{c.domain||'—'}</td>
                        <td style={{fontSize:11.5}}>{c.issuer||'—'}</td>
                        <td style={{fontSize:11}}>{c.type||'—'}</td>
                        <td className="mono" style={{fontSize:11}}>{c.expiry||'—'}</td>
                        <td>{c._err ? <span style={{fontSize:10.5,color:'var(--down)'}}>⚠ {c._err}</span> : <span style={{fontSize:11,color:'var(--up)'}}>✓ valid</span>}</td>
                      </tr>))}</tbody>
                  </table></div>
                </div>
                <button className="btn btn-primary" onClick={confirm} disabled={validN===0} style={{marginTop:12,opacity:validN===0?.5:1}}><Plus size={14}/> Impor {validN} Sertifikat</button>
              </div>
            )
          })()}
        </div>
      </div>
    </>
  )
}
