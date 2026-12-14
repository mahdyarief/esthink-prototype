import { useState, useEffect, useMemo } from 'react'
import {
  Plus, PlugZap, Pencil, Trash2, Power, Eye, CheckCircle2, AlertTriangle, XCircle,
  CircleDashed, PauseCircle, X, Search, RotateCcw,
} from 'lucide-react'
import { Integrations as IntegrationsApi, nextCode } from '../lib/api'
import { useFocusTrap } from '../lib/a11y'
import { minsSince, statusOf } from '../lib/integrationHealth'

// ============================================================================
// Settings › Integrations
//
// Bentuk data mengikuti kontrak backend: IDENTITAS yang sama untuk semua
// integrasi (name, category, initials, color, description, enabled) + `kind`
// (jenis/provider) + `config` yang isinya berbeda per jenis.
//
// Saat ini hanya `email.smtp` yang tersedia. Sumber data tingkat platform
// (Traccar, SNMP, MQTT) TIDAK dikelola maupun ditampilkan di halaman ini.
// Menambah jenis baru = menambah satu entri di PROVIDERS; form dan kartu
// menggambar isian `config` dari daftar `fields`-nya.
// ============================================================================

const CATEGORY_LABEL = { notification: 'Notifikasi' }

const PROVIDERS = {
  'email.smtp': {
    label: 'Email (SMTP)',
    category: 'notification',
    description: 'Relay email untuk notifikasi',
    initials: 'SM',
    color: '#2563eb',
    fields: [
      { key:'host',         label:'Host server email', type:'text',   req:true, placeholder:'smtp.perusahaan.co.id' },
      { key:'port',         label:'Port',              type:'number', req:true, def:587, placeholder:'587' },
      { key:'security',     label:'Keamanan koneksi',  type:'select', req:true, def:'starttls',
        options:[['none', 'Tanpa enkripsi'], ['starttls', 'STARTTLS'], ['tls', 'SSL/TLS']] },
      { key:'from_address', label:'Alamat pengirim',   type:'email',  req:true, placeholder:'noreply@perusahaan.co.id' },
      { key:'from_name',    label:'Nama pengirim',     type:'text',   req:true, placeholder:'ESOPT Notifikasi' },
    ],
    // Ringkasan config untuk kartu & detail.
    summary: (c) => [
      ['Server', c.host ? `${c.host}:${c.port ?? ''}` : '—'],
      ['Keamanan', optLabel('email.smtp', 'security', c.security)],
      ['Pengirim', c.from_address ? `${c.from_name || ''} <${c.from_address}>`.trim() : '—'],
    ],
    testLabel: 'Kirim email uji',
  },
}
function optLabel(kind, key, v) {
  const f = PROVIDERS[kind]?.fields.find(x => x.key === key)
  return f?.options?.find(o => o[0] === v)?.[1] ?? (v || '—')
}
const defaultConfig = (kind) => Object.fromEntries(PROVIDERS[kind].fields.map(f => [f.key, f.def ?? '']))

const STATUS = {
  healthy:  { label:'Sehat',         color:'var(--up)',       Icon:CheckCircle2 },
  alert:    { label:'Alert',         color:'var(--warn)',     Icon:AlertTriangle },
  failed:   { label:'Gagal',         color:'var(--down)',     Icon:XCircle },
  untested: { label:'Belum Diuji',   color:'var(--text-300)', Icon:CircleDashed },
  disabled: { label:'Dinonaktifkan', color:'var(--text-300)', Icon:PauseCircle },
}
const rel = (iso) => {
  const m = minsSince(iso)
  if (m == null) return 'Belum pernah'
  if (m < 1) return 'baru saja'
  if (m < 60) return `${m} menit lalu`
  if (m < 1440) return `${Math.round(m / 60)} jam lalu`
  return `${Math.round(m / 1440)} hari lalu`
}
const fmtN = (n) => (n == null ? '—' : Number(n).toLocaleString('id-ID'))
const fromDB = (i) => ({ ...i, _uuid: i.id, id: i.code, config: i.config || {} })

const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:4,
  padding:'7px 9px', fontSize:12, color:'var(--text-100)', boxSizing:'border-box' }
const Field = ({ label, req, hint, err, children }) => (
  <div>
    <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:4 }}>{label}{req && <span style={{ color:'var(--down)' }}> *</span>}</div>
    {children}
    {err ? <div style={{ fontSize:10.5, color:'var(--down)', marginTop:3 }}>{err}</div>
         : hint ? <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:3 }}>{hint}</div> : null}
  </div>
)
const Section = ({ title, children }) => (
  <div style={{ borderTop:'1px solid var(--border-dim)', paddingTop:12, marginTop:12 }}>
    <div style={{ fontSize:11, fontWeight:700, color:'var(--text-200)', textTransform:'uppercase', letterSpacing:'.05em', marginBottom:10 }}>{title}</div>
    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>{children}</div>
  </div>
)

const KINDS = Object.keys(PROVIDERS)
const emptyForm = (kind = KINDS[0]) => {
  const p = PROVIDERS[kind]
  return { name:'', kind, category:p.category, initials:'', color:p.color, description:p.description, enabled:true, config:defaultConfig(kind) }
}

export default function Integrations({ tenantId, user }) {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState(null)
  const [q, setQ] = useState('')
  const [fStatus, setFStatus] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const [form, setForm] = useState(null)         // null = tertutup · { ...emptyForm(), _edit? }
  const [formErr, setFormErr] = useState({})
  const [saving, setSaving] = useState(false)
  const [detail, setDetail] = useState(null)
  const [confirm, setConfirm] = useState(null)   // { kind:'disable'|'enable'|'delete', intg }
  // Dialog Kirim Email Uji: penerima harus jelas sebelum dikirim.
  // Bawaan: email pengguna yang sedang login (admin yang sedang menyiapkan).
  const [testFor, setTestFor] = useState(null)   // { intg, to, err }
  const formRef = useFocusTrap(!!form)

  const load = () => { if (tenantId) IntegrationsApi.list(tenantId).then(d => setRows((d ?? []).map(fromDB))).catch(e => setErr(e.message)) }
  useEffect(() => { setRows(null); setErr(null); load() }, [tenantId])

  const all = useMemo(() => (rows ?? []).map(i => ({ ...i, st: statusOf(i) })), [rows])
  const count = (s) => all.filter(i => s.includes(i.st)).length
  const filtered = all.filter(i =>
    (fStatus === 'all' || (fStatus === 'attention' ? ['alert', 'failed'].includes(i.st) : i.st === fStatus))
    && (!q || `${i.name} ${CATEGORY_LABEL[i.category] || i.category} ${PROVIDERS[i.kind]?.label || ''} ${i.config.host || ''}`.toLowerCase().includes(q.toLowerCase())))
  const reset = () => { setQ(''); setFStatus('all') }

  const patch = async (intg, p, note) => {
    const changes = note ? [...(intg.changes || []), { at: new Date().toISOString(), by: 'Company Admin', what: note }] : intg.changes
    await IntegrationsApi.update(intg._uuid, { ...p, ...(note ? { changes } : {}) })
    load()
  }

  // Uji — simulasi prototype: host mengandung "fail" → gagal.
  const runTest = (intg, to) => {
    if (busyId) return
    setBusyId(intg.id)
    setTimeout(async () => {
      const ok = !/fail/i.test(intg.config.host || '')
      const now = new Date().toISOString()
      const msg = ok ? `Email uji terkirim ke ${to} dari ${intg.config.from_address}` : `Gagal mengirim ke ${to}: server email tidak dapat dijangkau (timeout 10 detik)`
      const run = { at: now, status: ok ? 'success' : 'failed', msg, to }
      try {
        await patch(intg, ok
          ? { last_run_at: now, last_success_at: now, last_run_status: 'success', last_error: null, runs: [run, ...(intg.runs || [])].slice(0, 50) }
          : { last_run_at: now, last_run_status: 'failed', last_error: msg, runs: [run, ...(intg.runs || [])].slice(0, 50) },
          `Uji ${ok ? 'berhasil' : 'gagal'}`)
      } catch (e) { setErr(e.message) } finally { setBusyId(null) }
    }, 1200)
  }

  // ── Form ────────────────────────────────────────────────────────────────
  const openNew = () => { setForm(emptyForm()); setFormErr({}) }
  const openEdit = (i) => { setForm({ ...emptyForm(i.kind), name:i.name, category:i.category, initials:i.initials || '', color:i.color || PROVIDERS[i.kind]?.color,
    description:i.description || '', enabled:i.enabled !== false, config:{ ...defaultConfig(i.kind), ...i.config }, _edit:i }); setFormErr({}) }
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const setC = (k, v) => setForm(f => ({ ...f, config: { ...f.config, [k]: v } }))
  // Ganti jenis = ganti isian config; identitas yang masih bawaan ikut jenis baru.
  const setKind = (kind) => setForm(f => {
    const prev = PROVIDERS[f.kind], next = PROVIDERS[kind]
    return { ...f, kind, category: next.category, config: defaultConfig(kind),
      description: (!f.description || f.description === prev.description) ? next.description : f.description,
      color: f.color === prev.color ? next.color : f.color }
  })
  const validate = () => {
    const e = {}
    const f = form
    if (!f.name.trim()) e.name = 'Nama wajib diisi'
    else if (all.some(i => i.name.toLowerCase() === f.name.trim().toLowerCase() && i._uuid !== f._edit?._uuid)) e.name = 'Nama sudah dipakai integrasi lain'
    for (const fd of PROVIDERS[f.kind].fields) {
      const v = String(f.config[fd.key] ?? '').trim()
      if (fd.req && !v) e[`c_${fd.key}`] = `${fd.label} wajib diisi`
      else if (fd.type === 'number' && v && !(Number(v) >= 1 && Number(v) <= 65535)) e[`c_${fd.key}`] = 'Isi angka 1–65535'
      else if (fd.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) e[`c_${fd.key}`] = 'Format email tidak valid'
    }
    setFormErr(e); return !Object.keys(e).length
  }
  const save = async () => {
    if (!validate() || saving) return
    setSaving(true)
    const f = form
    const p = PROVIDERS[f.kind]
    const config = Object.fromEntries(p.fields.map(fd => [fd.key, fd.type === 'number' ? Number(f.config[fd.key]) : String(f.config[fd.key]).trim()]))
    // Persis bentuk kontrak backend.
    const body = {
      name: f.name.trim(), kind: f.kind, category: f.category,
      initials: (f.initials || f.name.trim().slice(0, 2)).toUpperCase().slice(0, 2),
      color: f.color, description: f.description.trim() || p.description, enabled: f.enabled, config,
    }
    try {
      if (f._edit) {
        const idn = { name:'Nama', initials:'Inisial', color:'Warna', description:'Deskripsi' }
        const what = [
          ...Object.keys(idn).filter(k => String(body[k] ?? '') !== String(f._edit[k] ?? '')).map(k => `${idn[k]} diubah`),
          ...p.fields.filter(fd => String(config[fd.key] ?? '') !== String(f._edit.config?.[fd.key] ?? '')).map(fd => `${fd.label} diubah`),
          body.enabled !== (f._edit.enabled !== false) ? (body.enabled ? 'Diaktifkan kembali' : 'Dinonaktifkan') : null,
        ].filter(Boolean).join(', ') || 'Disimpan tanpa perubahan'
        await patch(f._edit, body, what)
      } else {
        const code = await nextCode(tenantId, 'integrations', 'INT')
        await IntegrationsApi.create(tenantId, { code, ...body, last_success_at: null, last_run_at: null, last_run_status: null,
          changes: [{ at: new Date().toISOString(), by: 'Company Admin', what: 'Integrasi dibuat' }] })
        load()
      }
      setForm(null)
    } catch (e) { setErr(e.message) } finally { setSaving(false) }
  }

  const doConfirm = async () => {
    const { kind, intg } = confirm
    try {
      if (kind === 'disable') await patch(intg, { enabled: false }, 'Dinonaktifkan')
      if (kind === 'enable') await patch(intg, { enabled: true }, 'Diaktifkan kembali')
      if (kind === 'delete') { await IntegrationsApi.remove(intg._uuid); load() }
    } catch (e) { setErr(e.message) }
    setConfirm(null)
  }

  const fp = form ? PROVIDERS[form.kind] : null

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Integrations</h1>
          <div className="page-sub">{all.length} integrasi · {count(['healthy'])} sehat · {count(['alert', 'failed'])} perlu perhatian</div>
        </div>
        <button className="btn btn-sm-primary" onClick={openNew}><Plus size={13}/> Buat Integrasi</button>
      </div>
      {err && <div className="card p-[15px] gap-0" style={{ borderColor:'var(--down)', color:'var(--down)', fontSize:12, marginBottom:12 }}>{err}</div>}

      {/* 4 kartu ringkasan; klik = filter */}
      <div className="g4 mb-4">
        {[
          { k:'healthy',   label:'Sehat',           v:count(['healthy']),          sub:'Uji terakhir berhasil',        c:'c-up',   Icon:CheckCircle2 },
          { k:'attention', label:'Perlu Perhatian', v:count(['alert', 'failed']), sub:'Uji atau pengiriman gagal',    c:'c-down', Icon:AlertTriangle },
          { k:'untested',  label:'Belum Diuji',     v:count(['untested']),         sub:'Belum pernah diuji',           c:'c-cyan', Icon:CircleDashed },
          { k:'disabled',  label:'Dinonaktifkan',   v:count(['disabled']),         sub:'Dihentikan oleh Admin',        c:'c-warn', Icon:PauseCircle },
        ].map(card => (
          <button key={card.k} className={`kpi ${card.c}`} onClick={() => setFStatus(fStatus === card.k ? 'all' : card.k)}
            style={{ textAlign:'left', cursor:'pointer', outline: fStatus === card.k ? '2px solid var(--cyan)' : 'none' }}>
            <div className="kpi-label">{card.label}</div>
            <div className="kpi-value">{card.v}</div>
            <div className="kpi-sub">{card.sub}</div>
            <card.Icon size={36} className="kpi-icon"/>
          </button>
        ))}
      </div>

      {/* Pencarian & filter */}
      <div style={{ display:'flex', gap:8, marginBottom:14, flexWrap:'wrap', alignItems:'center' }}>
        <div style={{ position:'relative', flex:'1 1 220px' }}>
          <Search size={13} style={{ position:'absolute', left:9, top:9, color:'var(--text-300)' }}/>
          <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Cari nama, kategori, host…" style={{ paddingLeft:28 }} aria-label="Cari integrasi"/>
        </div>
        <select className="select w-full" value={fStatus} onChange={e => setFStatus(e.target.value)} style={{ width:170 }} aria-label="Filter status">
          <option value="all">Semua status</option><option value="healthy">Sehat</option><option value="attention">Perlu Perhatian</option>
          <option value="untested">Belum Diuji</option><option value="disabled">Dinonaktifkan</option>
        </select>
        <button className="btn btn-sm-outline" onClick={reset}><RotateCcw size={12}/> Reset</button>
      </div>

      {/* Kartu integrasi */}
      {rows === null ? (
        <div style={{ textAlign:'center', padding:48, color:'var(--text-300)', fontSize:12 }}>{err ? `Gagal memuat: ${err}` : 'Memuat data…'}</div>
      ) : all.length === 0 ? (
        <div style={{ textAlign:'center', padding:48, color:'var(--text-300)', fontSize:12 }}>
          Belum ada integrasi. Saat ini yang tersedia: {KINDS.map(k => PROVIDERS[k].label).join(', ')}.
          <div style={{ marginTop:10 }}><button className="btn btn-sm-primary" onClick={openNew}><Plus size={13}/> Buat Integrasi</button></div>
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign:'center', padding:48, color:'var(--text-300)', fontSize:12 }}>
          Tidak ada integrasi yang cocok · <button className="btn btn-sm-ghost" onClick={reset}>Reset</button>
        </div>
      ) : (
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(340px,1fr))', gap:12 }}>
        {filtered.map(i => {
          const S = STATUS[i.st]
          const P = PROVIDERS[i.kind]
          const busy = busyId === i.id
          return (
          <div key={i._uuid} style={{ background:'var(--bg-surface)', borderRadius:'var(--radius)', padding:16,
            border:`1px solid ${i.st === 'failed' ? 'rgba(220,38,38,.3)' : 'var(--border-dim)'}`,
            opacity: i.st === 'disabled' ? .7 : 1 }}>
            <div style={{ display:'flex', gap:12, marginBottom:12 }}>
              <div style={{ width:40, height:40, borderRadius:8, background:i.color, color:'#fff', display:'flex', alignItems:'center', justifyContent:'center',
                fontSize:12, fontWeight:700, fontFamily:'var(--font-mono)', flexShrink:0 }}>{i.initials}</div>
              <div style={{ minWidth:0, flex:1 }}>
                <div style={{ display:'flex', gap:6, alignItems:'center', flexWrap:'wrap' }}>
                  <span style={{ fontSize:13.5, fontWeight:700, color:'var(--text-100)' }}>{i.name}</span>
                  <span className="badge badge-cyan" style={{ fontSize:9.5 }}>{CATEGORY_LABEL[i.category] || i.category}</span>
                  <span className="badge" style={{ fontSize:9.5, background:'var(--bg-overlay)', color:'var(--text-200)' }}>{P?.label || i.kind}</span>
                </div>
                <div style={{ fontSize:11.5, color:'var(--text-300)', lineHeight:1.4, marginTop:2 }}>{i.description}</div>
              </div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6, marginBottom:10 }}>
              {[...(P ? P.summary(i.config) : []), ['Uji berhasil terakhir', rel(i.last_success_at)]].map(([l, v]) => (
                <div key={l} style={{ background:'var(--bg-overlay)', borderRadius:4, padding:'6px 8px', minWidth:0 }}>
                  <div style={{ fontSize:10, color:'var(--text-300)', marginBottom:2 }}>{l}</div>
                  <div title={String(v)} style={{ fontSize:10.5, fontFamily:'var(--font-mono)', color:'var(--text-200)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{v}</div>
                </div>
              ))}
            </div>
            {i.st === 'failed' && i.last_error && (
              <div style={{ fontSize:11, color:'var(--down)', marginBottom:8, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }} title={i.last_error}>⚠ {i.last_error}</div>
            )}
            <div style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
              <span style={{ display:'flex', alignItems:'center', gap:5, flex:1, fontSize:11.5, color:S.color, fontWeight:600 }}><S.Icon size={14}/> {S.label}</span>
              {i.st !== 'disabled' && P && <button className="btn btn-sm-outline" disabled={busy} onClick={() => setTestFor({ intg: i, to: user?.email || '', err: '' })}><PlugZap size={11}/> {busy ? 'Menguji…' : P.testLabel}</button>}
              <button className="btn btn-sm-ghost" title="Lihat detail" aria-label="Lihat detail" onClick={() => setDetail(i)}><Eye size={11}/></button>
              <button className="btn btn-sm-ghost" title="Edit" aria-label="Edit" onClick={() => openEdit(i)}><Pencil size={11}/></button>
              <button className="btn btn-sm-ghost" title={i.st === 'disabled' ? 'Aktifkan' : 'Nonaktifkan'} aria-label={i.st === 'disabled' ? 'Aktifkan' : 'Nonaktifkan'}
                onClick={() => setConfirm({ kind: i.st === 'disabled' ? 'enable' : 'disable', intg: i })}><Power size={11}/></button>
              {i.st === 'disabled' && <button className="btn btn-sm-ghost" title="Hapus" aria-label="Hapus" style={{ color:'var(--down)' }} onClick={() => setConfirm({ kind:'delete', intg:i })}><Trash2 size={11}/></button>}
            </div>
          </div>)
        })}
      </div>
      )}

      {/* Form Buat/Edit — section ke bawah: Jenis → Identitas → Konfigurasi */}
      {form && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)', zIndex:50, display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}
          onClick={() => !saving && setForm(null)}>
          <div ref={formRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={form._edit ? 'Edit Integrasi' : 'Buat Integrasi Baru'} onClick={e => e.stopPropagation()}
            style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-dim)', borderRadius:'var(--radius)', padding:20, width:'100%', maxWidth:620, maxHeight:'90vh', overflowY:'auto' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
              <div>
                <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-100)' }}>{form._edit ? `Edit ${form._edit.name}` : 'Buat Integrasi Baru'}</h2>
                <div style={{ fontSize:11.5, color:'var(--text-300)', marginTop:2 }}>Isian konfigurasi menyesuaikan jenis integrasi yang dipilih.</div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setForm(null)}><X size={14}/></button>
            </div>

            <Section title="Jenis integrasi">
              <Field label="Jenis" req hint={form._edit ? 'Jenis tidak dapat diubah setelah dibuat' : KINDS.length === 1 ? 'Saat ini baru email yang tersedia' : null}>
                <select className="select w-full" value={form.kind} disabled={!!form._edit} onChange={e => setKind(e.target.value)} aria-label="Jenis integrasi">
                  {KINDS.map(k => <option key={k} value={k}>{PROVIDERS[k].label}</option>)}
                </select>
              </Field>
              <Field label="Kategori" hint="Mengikuti jenis integrasi">
                <input className="input" style={{ color:'var(--text-300)' }} value={CATEGORY_LABEL[form.category] || form.category} readOnly aria-label="Kategori"/>
              </Field>
            </Section>

            <Section title="Identitas">
              <Field label="Nama" req err={formErr.name}><input className="input" value={form.name} onChange={e => setF('name', e.target.value)} placeholder="SMTP Ops" maxLength={60}/></Field>
              <Field label="Inisial & warna" hint="Opsional · maks. 2 huruf">
                <div style={{ display:'flex', gap:6 }}>
                  <input className="input" style={{ width:70 }} maxLength={2} value={form.initials} onChange={e => setF('initials', e.target.value.toUpperCase())} placeholder={form.name.slice(0, 2).toUpperCase() || fp.initials} aria-label="Inisial"/>
                  <input className="input" type="color" value={form.color} onChange={e => setF('color', e.target.value)} aria-label="Warna" style={{ width:44, height:32, padding:2, border:'1px solid var(--border-dim)', borderRadius:4, background:'var(--bg-overlay)' }}/>
                </div>
              </Field>
              <div style={{ gridColumn:'1 / -1' }}>
                <Field label="Deskripsi"><input className="input" value={form.description} onChange={e => setF('description', e.target.value)} placeholder={fp.description}/></Field>
              </div>
            </Section>

            <Section title={`Konfigurasi ${fp.label}`}>
              {fp.fields.map(fd => (
                <Field key={fd.key} label={fd.label} req={fd.req} err={formErr[`c_${fd.key}`]}>
                  {fd.type === 'select' ? (
                    <select className="select w-full" value={form.config[fd.key]} onChange={e => setC(fd.key, e.target.value)}>
                      {fd.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  ) : (
                    <input className="input" value={form.config[fd.key]} placeholder={fd.placeholder} inputMode={fd.type === 'number' ? 'numeric' : undefined}
                      onChange={e => setC(fd.key, fd.type === 'number' ? e.target.value.replace(/\D/g, '') : e.target.value)}/>
                  )}
                </Field>
              ))}
            </Section>

            <label style={{ display:'inline-flex', alignItems:'center', gap:8, fontSize:12, color:'var(--text-200)', marginTop:14, cursor:'pointer' }}>
              <input className="input" type="checkbox" checked={form.enabled} onChange={e => setF('enabled', e.target.checked)} style={{ width:'auto', flex:'0 0 auto', margin:0 }}/>
              <span>Aktifkan integrasi ini</span>
            </label>

            <div style={{ display:'flex', justifyContent:'flex-end', gap:8, marginTop:16 }}>
              <button className="btn btn-sm-outline" onClick={() => setForm(null)} disabled={saving}>Batal</button>
              <button className="btn btn-sm-primary" onClick={save} disabled={saving}>{saving ? 'Menyimpan…' : form._edit ? 'Simpan perubahan' : 'Simpan integrasi'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Detail integrasi */}
      {detail && (() => {
        const i = all.find(x => x._uuid === detail._uuid) || detail
        const S = STATUS[i.st]
        const P = PROVIDERS[i.kind]
        const runs = i.runs || []
        return (
          <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)', zIndex:50, display:'flex', justifyContent:'flex-end' }} onClick={() => setDetail(null)}>
            <div role="dialog" aria-modal="true" aria-label={`Detail ${i.name}`} onClick={e => e.stopPropagation()}
              style={{ background:'var(--bg-elevated)', width:'100%', maxWidth:620, height:'100%', overflowY:'auto', padding:20, borderLeft:'1px solid var(--border-dim)' }}>
              <div style={{ display:'flex', justifyContent:'space-between' }}>
                <div>
                  <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-100)' }}>{i.name}</h2>
                  <div style={{ fontSize:11.5, color:'var(--text-300)' }}>{CATEGORY_LABEL[i.category] || i.category} · {P?.label || i.kind}</div>
                </div>
                <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setDetail(null)}><X size={14}/></button>
              </div>

              <div className="sect-lbl" style={{ margin:'16px 0 8px' }}>Kesehatan</div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(2, minmax(0,1fr))', gap:8 }}>
                {[['Status', <span style={{ color:S.color, fontWeight:700 }}>{S.label}</span>], ['Uji berhasil terakhir', rel(i.last_success_at)]].map(([l, v]) => (
                  <div key={l} style={{ background:'var(--bg-overlay)', borderRadius:4, padding:'8px 10px' }}>
                    <div style={{ fontSize:10, color:'var(--text-300)' }}>{l}</div><div style={{ fontSize:12, color:'var(--text-100)', marginTop:2 }}>{v}</div>
                  </div>
                ))}
              </div>
              {i.last_error && <div style={{ fontSize:11.5, color:'var(--down)', marginTop:8 }}>Error terakhir: {i.last_error}</div>}

              <div className="sect-lbl" style={{ margin:'18px 0 8px' }}>Konfigurasi</div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(2, minmax(0,1fr))', gap:8 }}>
                {(P?.fields || []).map(fd => (
                  <div key={fd.key} style={{ background:'var(--bg-overlay)', borderRadius:4, padding:'8px 10px', minWidth:0 }}>
                    <div style={{ fontSize:10, color:'var(--text-300)' }}>{fd.label}</div>
                    <div style={{ fontSize:12, color:'var(--text-100)', marginTop:2, overflow:'hidden', textOverflow:'ellipsis' }}>
                      {fd.type === 'select' ? optLabel(i.kind, fd.key, i.config[fd.key]) : (i.config[fd.key] ?? '—')}
                    </div>
                  </div>
                ))}
              </div>

              <div className="sect-lbl" style={{ margin:'18px 0 8px' }}>Riwayat uji</div>
              <div className="table-container"><table className="table dtable">
                <thead><tr><th>Waktu</th><th>Status</th><th>Penerima</th><th>Pesan</th></tr></thead>
                <tbody>
 {runs.length === 0 && <tr><td colSpan={4} style={{ textAlign:'center', padding:16, color:'var(--text-300)', fontSize:12 }}>Belum pernah diuji.</td></tr>}
                  {runs.slice(0, 10).map((r, k) => (
                    <tr key={k}>
                      <td style={{ fontSize:11, whiteSpace:'nowrap' }}>{new Date(r.at).toLocaleString('id-ID')}</td>
                      <td><span className={`badge ${r.status === 'success' ? 'badge-up' : 'badge-down'}`} style={{ fontSize:9.5 }}>{r.status === 'success' ? 'Berhasil' : 'Gagal'}</span></td>
                      <td style={{ fontSize:11, fontFamily:'var(--font-mono)' }}>{r.to || '—'}</td>
                      <td style={{ fontSize:11, color:'var(--text-300)' }}>{r.msg}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>

              <div className="sect-lbl" style={{ margin:'18px 0 8px' }}>Riwayat perubahan</div>
              {(i.changes && i.changes.length ? [...i.changes].reverse() : [{ at: null, by: 'Company Admin', what: 'Integrasi dibuat' }]).map((c, k) => (
                <div key={k} style={{ fontSize:11.5, color:'var(--text-200)', padding:'5px 0', borderBottom:'1px solid var(--border-dim)' }}>
                  <span style={{ color:'var(--text-300)' }}>{c.at ? new Date(c.at).toLocaleString('id-ID') : 'Data awal'} · {c.by}</span> — {c.what}
                </div>
              ))}
            </div>
          </div>
        )
      })()}

      {/* Kirim Email Uji — penerima wajib jelas */}
      {testFor && (() => {
        const i = testFor.intg, c = i.config
        const kirim = () => {
          const to = testFor.to.trim()
          if (!to) { setTestFor(t => ({ ...t, err: 'Alamat penerima wajib diisi' })); return }
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { setTestFor(t => ({ ...t, err: 'Format email tidak valid' })); return }
          setTestFor(null); runTest(i, to)
        }
        return (
          <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)', zIndex:60, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={() => setTestFor(null)}>
            <div role="dialog" aria-modal="true" aria-label="Kirim Email Uji" onClick={e => e.stopPropagation()}
              style={{ background:'var(--bg-elevated)', borderRadius:'var(--radius)', padding:20, width:460, maxWidth:'92vw' }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>Kirim Email Uji</h2>
              <div style={{ fontSize:12, color:'var(--text-300)', margin:'6px 0 14px', lineHeight:1.55 }}>
                Satu email uji dikirim lewat integrasi <b>{i.name}</b> untuk memastikan server email bisa dipakai mengirim notifikasi.
              </div>
              <Field label="Kirim ke" req err={testFor.err} hint="Bawaan: email Anda. Bisa diganti ke alamat lain untuk dicek.">
                <input className="input" autoFocus type="email" style={{ borderColor: testFor.err ? 'var(--down)' : 'var(--border-dim)' }} value={testFor.to}
                  placeholder="nama@perusahaan.co.id" onChange={e => setTestFor(t => ({ ...t, to: e.target.value, err: '' }))}
                  onKeyDown={e => { if (e.key === 'Enter') kirim() }} />
              </Field>
              <div style={{ marginTop:12, background:'var(--bg-overlay)', borderRadius:6, padding:'8px 10px', fontSize:11.5, color:'var(--text-200)', display:'grid', gridTemplateColumns:'90px 1fr', rowGap:4 }}>
                <span style={{ color:'var(--text-300)' }}>Dari</span><span>{c.from_name || '—'} &lt;{c.from_address || '—'}&gt;</span>
                <span style={{ color:'var(--text-300)' }}>Lewat</span><span style={{ fontFamily:'var(--font-mono)' }}>{c.host || '—'}:{c.port ?? ''} · {optLabel(i.kind, 'security', c.security)}</span>
                <span style={{ color:'var(--text-300)' }}>Subjek</span><span>[ESOPT] Email uji dari {i.name}</span>
              </div>
              <div style={{ fontSize:11, color:'var(--text-300)', marginTop:8 }}>
                Hasilnya tercatat di Riwayat uji. Email uji tidak dikirim ke penerima notifikasi lain.
              </div>
              <div style={{ display:'flex', justifyContent:'flex-end', gap:8, marginTop:16 }}>
                <button className="btn btn-sm-outline" onClick={() => setTestFor(null)}>Batal</button>
                <button className="btn btn-sm-primary" onClick={kirim}><PlugZap size={11}/> Kirim</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Konfirmasi nonaktifkan / aktifkan / hapus */}
      {confirm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)', zIndex:60, display:'flex', alignItems:'center', justifyContent:'center' }} onClick={() => setConfirm(null)}>
          <div role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} style={{ background:'var(--bg-elevated)', borderRadius:'var(--radius)', padding:20, width:420, maxWidth:'92vw' }}>
            <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>
              {confirm.kind === 'delete' ? `Hapus ${confirm.intg.name}?` : confirm.kind === 'disable' ? `Nonaktifkan ${confirm.intg.name}?` : `Aktifkan ${confirm.intg.name}?`}
            </h2>
            <div style={{ fontSize:12, color:'var(--text-300)', margin:'8px 0 16px', lineHeight:1.55 }}>
              {confirm.kind === 'delete' ? 'Konfigurasi integrasi dihapus dan tidak dapat dikembalikan.'
                : confirm.kind === 'disable' ? 'Notifikasi lewat integrasi ini berhenti dikirim. Konfigurasinya tetap tersimpan dan dapat diaktifkan kembali kapan saja.'
                : 'Notifikasi lewat integrasi ini kembali dikirim.'}
            </div>
            <div style={{ display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" onClick={() => setConfirm(null)}>Batal</button>
              <button className="btn btn-sm-primary" style={confirm.kind === 'delete' ? { background:'var(--down)', borderColor:'var(--down)' } : undefined} onClick={doConfirm}>
                {confirm.kind === 'delete' ? 'Hapus' : confirm.kind === 'disable' ? 'Nonaktifkan' : 'Aktifkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
