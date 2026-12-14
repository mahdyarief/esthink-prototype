import { useState, useEffect, useMemo } from 'react'
import { FileText, Plus, Pencil, Trash2, X, RefreshCw, Info } from 'lucide-react'
import { SlaContracts as SlaApi, Assets } from '../lib/api'
import { loadSlaInputs } from '../lib/downtime'
import {
  slaPenalty, slaRisk, slaAvailability, slaProjected, slaSufficient, withSlaFacts, slaFacts,
  SLA_PROJECTION_METHOD, SLA_COMPLETENESS_MIN, idr, idrShort,
} from '../lib/finance'
import { useFocusTrap, onActivateKey } from '../lib/a11y'
import { getPeriode, asOfPeriod } from '../lib/periode'

// ============================================================================
// Kontrak SLA — IT Infrastructure.
//
// Mengikuti PRD v2.3:
//   FR-IT-014     availability dihitung per perangkat, tautan, lokasi, atau service,
//                 dan laporannya menyebut periode serta kelengkapan data.
//   FIN-L1-IT-01  Availability = (Scheduled Time − Qualified Downtime) / Scheduled Time
//   FIN-L2-IT-04  Eksposur = (Target SLA − Proyeksi EOP) × Faktor Penalti Kontrak
//
// Pembagian perannya tegas. Yang DIKONFIGURASI di sini hanya cakupan, periode,
// target, dan faktor penalti. Capaian dan proyeksi TIDAK diketik — keduanya
// diturunkan dari jam terjadwal dan qualified downtime yang datang dari layanan
// monitoring. Di prototipe kedua angka mentah itu masih bisa diisi tangan,
// dan blok isiannya diberi label supaya tidak disalahartikan sebagai desain akhir.
//
// Cakupan sengaja dibatasi domain IT. PRD hanya menempatkan SLA Penalty Exposure
// di FIN-L2-IT-04; domain lain belum punya rumusnya.
// ============================================================================

// Tanggal acuan mengikuti layar finansial lain di prototipe ini.
const AS_OF = asOfPeriod(getPeriode())   // tanggal acuan bersama (akhir bulan periode terpilih)

// FR-IT-014 menyebut availability dapat diukur per perangkat, tautan, lokasi,
// atau service. Tahap ini dibatasi PERANGKAT saja, dan objeknya dipilih dari
// Asset Registry — bukan diketik. Alasannya sama dengan tabel biaya aset di
// Pengaturan Keuangan: kode aset adalah kunci penghubung, dan satu huruf yang
// meleset membuat kontrak menunjuk aset yang tidak ada tanpa peringatan apa pun.
const SCOPE = {
  device:   'Perangkat',
  link:     'Tautan',
  location: 'Lokasi',
  service:  'Service',
}

const RISK = {
  ok:   <span className="badge badge-up">Aman</span>,
  med:  <span className="badge badge-warn">Sedang</span>,
  high: <span className="badge badge-critical">Tinggi</span>,
}

const INPUT = {
  width: '100%', background: 'var(--bg-overlay)', border: '1px solid var(--border-base)',
  borderRadius: 'var(--radius)', padding: '8px 10px', fontSize: 12.5,
  color: 'var(--text-100)', outline: 'none', boxSizing: 'border-box',
}

const EMPTY = {
  service: '', scope_type: 'device', scope_ref: '',
  period_start: '2026-05-01', period_end: '2026-05-31',
  target_pct: '', penalty_factor_idr: '',
}

// Tanggal-jam singkat untuk daftar periode dikecualikan.
const dt = (iso) => new Date(iso).toLocaleString('id-ID', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' })
const jamTxt = (h) => `${Number(Number(h).toFixed(2)).toLocaleString('id-ID')} jam`

const num = (v) => (v === '' || v == null ? null : Number(v))
const pct = (v) => (v == null ? '—' : `${Number(v).toFixed(2)}%`)
const shortDate = (d) => (d ? String(d).slice(0, 10) : '—')

export default function SlaContracts({ tenantId, tenantName, onNavigate }) {
  const [rows, setRows]   = useState(null)
  const [err, setErr]     = useState(null)
  const [busy, setBusy]   = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [riskOnly, setRiskOnly] = useState(false)
  const [assets, setAssets] = useState([])
  const [events, setEvents] = useState([])
  const [windows, setWindows] = useState(null)   // Maintenance Window = sumber periode dikecualikan

  const load = () => {
    if (!tenantId) return
    setRows(null); setErr(null)
    SlaApi.list(tenantId)
      .then(d => setRows(d ?? []))
      .catch(e => { setErr(e.message); setRows([]) })
  }
  useEffect(load, [tenantId])
  useEffect(() => {
    if (!tenantId) return
    Assets.list(tenantId).then(d => setAssets(d ?? [])).catch(() => setAssets([]))
    // Qualified downtime = alert device_unreachable + downtime_events manual.
    // Periode dikecualikan = Maintenance Window (Settings ▸ Alert Rules).
    loadSlaInputs(tenantId, AS_OF)
      .then(d => { setEvents(d.events ?? []); setWindows(d.windows) })
      .catch(() => { setEvents([]); setWindows(null) })
  }, [tenantId])
  const assetByCode = useMemo(() => Object.fromEntries(assets.map(a => [a.code, a])), [assets])

  // Fakta mentah TIDAK dibaca dari kolom isian — dihitung dari kejadian downtime.
  const all = useMemo(() => (rows ?? []).map(raw => {
    const c = withSlaFacts(raw, events, AS_OF, windows)
    return {
    ...c,
    availability: slaAvailability(c),
    projected:    slaProjected(c, AS_OF),
    penalty:      slaPenalty(c, AS_OF),
    risk:         slaRisk(c, AS_OF),
    sufficient:   slaSufficient(c),
  }}), [rows, events, windows])

  const shown = riskOnly ? all.filter(c => !(c.scope_ref && c.period_start && c.period_end)) : all
  // Eksposur dan tingkat risiko sengaja TIDAK dihitung di halaman ini — keduanya
  // milik Dashboard Finansial IT. Di sini yang diukur hanya kesiapan datanya.
  const incomplete = all.filter(c => !c.sufficient).length

  const save = async (form) => {
    if (!form.service.trim()) { setErr('Nama layanan wajib diisi'); return }
    if (num(form.target_pct) == null) { setErr('Target SLA wajib diisi'); return }
    if (!form.scope_ref.trim()) { setErr('Aset yang diukur wajib dipilih dari Asset Registry'); return }
    setBusy(true); setErr(null)
    const patch = {
      service: form.service.trim(), module: 'it',
      scope_type: form.scope_type, scope_ref: form.scope_ref.trim(),
      period_start: form.period_start || null, period_end: form.period_end || null,
      target_pct: num(form.target_pct),
      penalty_factor_idr: num(form.penalty_factor_idr) || 0,
      // maintenance_hours sengaja tidak dikirim lagi: periode dikecualikan kini
      // berasal dari Maintenance Window. Nilai lama di kontrak lama dibiarkan
      // dan hanya dipakai bila tidak ada window yang mengenai kontrak itu.
    }
    try {
      if (editing === 'new') await SlaApi.create(tenantId, patch)
      else await SlaApi.update(editing.id, patch)
      setEditing(null); load()
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  const remove = async (c) => {
    setBusy(true); setErr(null)
    try { await SlaApi.remove(c.id); setConfirm(null); load() }
    catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Kontrak SLA — IT Infrastructure</h1>
          <div className="page-sub">
            Janji availability yang kita berikan per aset IT — sumber Eksposur Penalti SLA
            di Dashboard Finansial IT · {tenantName ?? ''}
          </div>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <button className="btn btn-sm-outline" onClick={load}><RefreshCw size={13}/> Refresh</button>
          <button className="btn btn-sm-primary" onClick={() => { setErr(null); setEditing('new') }}>
            <Plus size={13}/> Tambah Kontrak
          </button>
        </div>
      </div>

      {err && (
        <div className="card p-[15px] gap-0" style={{ borderColor:'var(--down)', color:'var(--down)', fontSize:12, marginBottom:14 }}>{err}</div>
      )}

      <div className="g4 mb-4">
        {[
          { key:'siap', label:'Siap Dihitung', val: rows === null ? '—' : all.filter(c => c.scope_ref && c.period_start && c.period_end).length,
            sub:'Aset dan periode sudah diisi', color:'var(--up)', c:'c-up' },
          { key:'belum', label:'Belum Siap', val: rows === null ? '—' : all.filter(c => !(c.scope_ref && c.period_start && c.period_end)).length,
            sub:'Aset atau periode masih kosong', color:'var(--warn)', c:'c-warn' },
          { key:'data', label:'Data Belum Lengkap', val: rows === null ? '—' : incomplete,
            sub:`Kelengkapan di bawah ${SLA_COMPLETENESS_MIN}%`, color:'var(--cyan)', c:'c-cyan' },
          { key:'tot',  label:'Total Kontrak', val: rows === null ? '—' : all.length,
            sub:'Kontrak IT terdaftar', color:'var(--text-100)', c:'' },
        ].map(k => {
          const pick = k.key === 'belum' ? () => setRiskOnly(v => !v) : undefined
          return (
            <div key={k.key} className={`kpi ${k.c}`} role={pick ? 'button' : undefined} tabIndex={pick ? 0 : undefined}
              onClick={pick} onKeyDown={pick ? onActivateKey(pick) : undefined}
              aria-label={pick ? 'Saring kontrak yang belum siap dihitung' : undefined}
              style={{ cursor: pick ? 'pointer' : 'default', boxShadow: (pick && riskOnly) ? 'inset 0 0 0 2px var(--warn)' : 'none' }}>
              <div className="kpi-label">{k.label}</div>
              <div className="kpi-value" style={{ color:k.color }}>{k.val}</div>
              <div className="kpi-sub">{k.sub}</div>
              <FileText size={40} className="kpi-icon"/>
            </div>
          )
        })}
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', justifyContent:'space-between', gap:10, flexWrap:'wrap' }}>
          <div>
            <span className="sect-lbl">Daftar Kontrak</span>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:2, lineHeight:1.55 }}>
              Availability = (jam terjadwal − qualified downtime) ÷ jam terjadwal. Jam terjadwal
              sudah dikurangi periode dikecualikan (Maintenance Window). Metode proyeksi: {SLA_PROJECTION_METHOD.toLowerCase()}.
            </div>
          </div>
          {riskOnly && (
            <button className="btn btn-sm-ghost" style={{ fontSize:11 }} onClick={() => setRiskOnly(false)}>
              Filter: belum siap · Reset ✕
            </button>
          )}
        </div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Layanan</th><th>Aset</th><th>Periode</th><th>Target</th>
              <th>Faktor Penalti</th><th>Dikecualikan</th><th>Kelengkapan Data</th>
              <th>Kesiapan Hitung</th><th></th>
            </tr></thead>
            <tbody>
              {rows === null && (
                <tr><td colSpan={9} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>Memuat data…</td></tr>
              )}
              {rows !== null && shown.length === 0 && (
                <tr><td colSpan={9} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>
                  {all.length === 0 ? 'Belum ada kontrak — klik "Tambah Kontrak"' : 'Semua kontrak sudah siap dihitung.'}
                </td></tr>
              )}
              {shown.map(c => {
                const factor = c.penalty_factor_idr != null
                  ? Number(c.penalty_factor_idr)
                  : Number(c.penalty_per_tenth_idr || 0) * 10
                return (
                  <tr key={c.id}>
                    <td><span style={{ fontWeight:500, color:'var(--text-100)' }}>{c.service}</span></td>
                    <td style={{ fontSize:11.5, color:'var(--text-300)' }}>
                      {c.scope_ref ? (() => {
                        const reg = assetByCode[c.scope_ref]
                        return (
                          <>
                            <div style={{ color:'var(--text-200)' }}>{reg ? reg.name : c.scope_ref}</div>
                            <div style={{ fontFamily:'var(--font-mono)', fontSize:10,
                              color: reg ? 'var(--text-300)' : 'var(--warn)' }}>
                              {c.scope_ref}{reg ? '' : ' · tidak ada di registry'}
                            </div>
                          </>
                        )
                      })() : <span style={{ fontStyle:'italic', color:'var(--warn)' }}>belum ditentukan</span>}
                    </td>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--text-300)' }}>
                      {c.period_start ? <>{shortDate(c.period_start)}<div>s.d. {shortDate(c.period_end)}</div></> : '—'}
                    </td>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5 }}>{pct(c.target_pct)}</td>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:11 }}>
                      {idrShort(factor)}<div style={{ fontSize:9.5, color:'var(--text-300)' }}>per 1%</div>
                    </td>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>
                      {c.excluded_hours == null ? '—' : jamTxt(c.excluded_hours)}
                      <div style={{ fontSize:9.5, color: c.excluded_source === 'legacy' ? 'var(--warn)' : 'var(--text-300)' }}>
                        {c.excluded_source === 'window' ? `${c.excluded_periods.length} maintenance window`
                          : c.excluded_source === 'legacy' ? 'angka lama · tanpa rincian'
                          : c.excluded_source === 'none' ? 'tidak ada' : ''}
                      </div>
                    </td>
                    <td style={{ fontSize:11 }}>
                      {c.data_completeness_pct == null
                        ? <span style={{ color:'var(--text-300)', fontStyle:'italic' }}>belum diukur</span>
                        : <span className={`badge ${c.sufficient ? 'badge-up' : 'badge-warn'}`}>
                            {Number(c.data_completeness_pct).toFixed(0)}%
                          </span>}
                    </td>
                    <td style={{ fontSize:11 }}>
                      {(() => {
                        const kurang = []
                        if (!c.scope_ref) kurang.push('aset')
                        if (!c.period_start || !c.period_end) kurang.push('periode')
                        if (kurang.length) return (
                          <span className="badge badge-warn" title={`Lengkapi ${kurang.join(' & ')}`}>
                            belum siap · {kurang.join(' & ')}
                          </span>)
                        return <span className="badge badge-up">siap dihitung</span>
                      })()}
                    </td>
                    <td>
                      <div style={{ display:'flex', gap:4 }}>
                        <button className="btn btn-sm-outline" onClick={() => { setErr(null); setEditing(c) }}>
                          <Pencil size={11}/> Edit
                        </button>
                        <button className="btn btn-sm-ghost" aria-label={`Hapus ${c.service}`}
                          onClick={() => setConfirm(c)} style={{ padding:'3px 7px', color:'var(--down)' }}>
                          <Trash2 size={12}/>
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
      </div>

      <div style={{ display:'flex', gap:8, alignItems:'flex-start', marginTop:12, fontSize:10.5, color:'var(--text-300)', lineHeight:1.6 }}>
        <Info size={13} style={{ color:'var(--cyan)', flexShrink:0, marginTop:1 }}/>
        <span>
          Halaman ini hanya untuk mendaftarkan kontrak. Availability, proyeksi, eksposur penalti,
          dan tingkat risiko dihitung dari data monitoring dan ditampilkan di Dashboard Finansial IT —
          tidak ada satu pun yang boleh diketik di sini. Kontrak baru bisa dihitung setelah Aset dan
          Periode diisi; selama kelengkapan datanya di bawah {SLA_COMPLETENESS_MIN}%, angkanya
          bersifat indikatif dan belum layak dipakai menagih atau membayar denda.
        </span>
      </div>

      {editing && (
        <ContractModal
          initial={editing === 'new' ? EMPTY : { ...EMPTY, ...editing }}
          isNew={editing === 'new'} busy={busy} assets={assets} events={events} windows={windows}
          onClose={() => { setEditing(null); setErr(null) }} onSave={save}
          onManageWindows={onNavigate ? () => { setEditing(null); onNavigate('alerts') } : null}/>
      )}
      {confirm && (
        <ConfirmModal name={confirm.service} busy={busy}
          onClose={() => setConfirm(null)} onConfirm={() => remove(confirm)}/>
      )}
    </div>
  )
}

function Fld({ label, hint, children }) {
  return (
    <label style={{ display:'flex', flexDirection:'column', gap:5 }}>
      <span style={{ fontSize:11, color:'var(--text-300)' }}>{label}</span>
      {children}
      {hint && <span style={{ fontSize:10, color:'var(--text-300)', lineHeight:1.5 }}>{hint}</span>}
    </label>
  )
}

// Judul section + satu baris keterangan. Penjelasan lengkap ada di tooltip ikon (i)
// supaya form tetap ringkas; aturan rincinya didokumentasikan di PRD Kontrak SLA.
function SectHint({ label, short, tip, action }) {
  return (
    <div style={{ display:'flex', alignItems:'baseline', gap:8, marginBottom:10, flexWrap:'wrap' }}>
      <span className="sect-lbl">{label}</span>
      <span style={{ fontSize:10.5, color:'var(--text-300)' }}>{short}</span>
      <span title={tip} aria-label={tip} role="img" style={{ color:'var(--text-300)', cursor:'help', display:'inline-flex' }}>
        <Info size={12}/>
      </span>
      {action && (
        <button type="button" className="btn btn-sm-ghost" style={{ fontSize:10.5, padding:'1px 6px', marginLeft:'auto' }}
          onClick={action.onClick}>{action.label}</button>
      )}
    </div>
  )
}

function ContractModal({ initial, isNew, busy, assets, events, windows, onClose, onSave, onManageWindows }) {
  const ref = useFocusTrap(true)
  const [f, setF] = useState(initial)
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))

  // Pratinjau memakai mesin hitung yang sama dengan dashboard. Angka jam lama
  // (maintenance_hours) ikut dibawa supaya kontrak lama tanpa window tetap
  // terlihat sama seperti di tabel.
  const facts = useMemo(() => slaFacts({
    period_start: f.period_start, period_end: f.period_end,
    maintenance_hours: num(f.maintenance_hours) || 0,
    scope_ref: f.scope_ref,
  }, events, AS_OF, windows), [f, events, windows])
  const draft = useMemo(() => ({
    target_pct: num(f.target_pct),
    penalty_factor_idr: num(f.penalty_factor_idr) || 0,
    period_start: f.period_start, period_end: f.period_end,
    ...(facts || {}),
  }), [f, facts])
  const avail = slaAvailability(draft)
  const proj  = slaProjected(draft, AS_OF)
  const pen   = slaPenalty(draft, AS_OF)

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label={isNew ? 'Tambah Kontrak SLA' : 'Ubah Kontrak SLA'} ref={ref} tabIndex={-1}
        style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:600, maxWidth:'100%', maxHeight:'90vh', overflowY:'auto', boxShadow:'var(--shadow-md)' }}>
        <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div>
            <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)', margin:0 }}>
              {isNew ? 'Tambah Kontrak SLA' : 'Ubah Kontrak SLA'}
            </h2>
            <div style={{ fontSize:11, color:'var(--text-300)', marginTop:2 }}>IT Infrastructure</div>
          </div>
          <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={15}/></button>
        </div>

        <div style={{ padding:'16px 20px 0' }}>
          <div className="sect-lbl" style={{ marginBottom:10 }}>Klausa Kontrak</div>
        </div>
        <div style={{ padding:'0 20px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
          <div style={{ gridColumn:'1 / -1' }}>
            <Fld label="Nama Layanan">
              <input className="input" value={f.service} placeholder="mis. Konektivitas Tol Trans-Jawa"
                onChange={e => set('service', e.target.value)}/>
            </Fld>
          </div>

          <div style={{ gridColumn:'1 / -1' }}>
            <Fld label="Aset yang Diukur"
              hint={`Dipilih dari Asset Registry. Tahap ini cakupannya ${SCOPE.device.toLowerCase()}; tautan, lokasi, dan service menyusul.`}>
              <select className="select w-full" value={f.scope_ref || ''} onChange={e => set('scope_ref', e.target.value)}>
                <option value="">{assets.length ? '— pilih aset —' : '— belum ada aset di registry —'}</option>
                {assets.map(a => (
                  <option key={a.code} value={a.code}>{a.code} · {a.name}{a.type ? ` (${a.type})` : ''}</option>
                ))}
                {f.scope_ref && !assets.some(a => a.code === f.scope_ref) && (
                  <option value={f.scope_ref}>{f.scope_ref} · tidak ada di registry</option>
                )}
              </select>
            </Fld>
          </div>
          <Fld label="Periode Mulai">
            <input className="input" type="date" value={f.period_start || ''} onChange={e => set('period_start', e.target.value)}/>
          </Fld>
          <Fld label="Periode Selesai">
            <input className="input" type="date" value={f.period_end || ''} min={f.period_start || undefined}
              onChange={e => set('period_end', e.target.value)}/>
          </Fld>
          <Fld label="Target SLA (%)">
            <input className="input" type="number" step="0.01" value={f.target_pct ?? ''}
              onChange={e => set('target_pct', e.target.value)}/>
          </Fld>
          <Fld label="Faktor Penalti Kontrak (Rp per 1%)" hint="Denda yang kita tanggung tiap 1% di bawah target">
            <input className="input" type="number" value={f.penalty_factor_idr ?? ''}
              onChange={e => set('penalty_factor_idr', e.target.value)}/>
          </Fld>
        </div>

        <div style={{ padding:'18px 20px 0' }}>
          <SectHint label="Periode Dikecualikan"
            short="Dari Maintenance Window aset ini."
            tip="Window yang menargetkan aset ini atau semua aset IT, dipotong pada batas periode kontrak. Jamnya dikurangkan dari jam terjadwal, dan downtime di dalamnya tidak dihitung."
            action={onManageWindows ? { label: 'Kelola di Alert Rules →', onClick: onManageWindows } : null}/>
        </div>
        <div style={{ padding:'0 20px' }}>
          {!facts ? (
            <div style={{ fontSize:11.5, color:'var(--text-300)', fontStyle:'italic' }}>Isi periode terlebih dahulu.</div>
          ) : facts.excluded_source === 'window' ? (
            <div className="table-container"><table className="table dtable" style={{ fontSize:11.5 }}>
              <thead><tr><th>Window</th><th>Mulai</th><th>Selesai</th><th>Berlaku untuk</th><th>Jam</th></tr></thead>
              <tbody>
                {facts.excluded_periods.map(p => (
                  <tr key={p.code}>
                    <td><span className="mono" style={{ fontSize:10.5 }}>{p.code}</span> {p.name}</td>
                    <td className="mono" style={{ fontSize:10.5 }}>{dt(p.from)}</td>
                    <td className="mono" style={{ fontSize:10.5 }}>{dt(p.to)}</td>
                    <td style={{ color:'var(--text-300)' }}>{p.scope}</td>
                    <td className="mono">{jamTxt(p.hours)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          ) : facts.excluded_source === 'legacy' ? (
            <div style={{ fontSize:11.5, color:'var(--warn)', lineHeight:1.55 }}>
              Kontrak ini masih memakai angka lama {jamTxt(facts.excluded_hours)} tanpa rincian periode.
              Buat Maintenance Window untuk aset ini agar periode yang dikecualikan tercatat (FR-IT-014).
            </div>
          ) : (
            <div style={{ fontSize:11.5, color:'var(--text-300)' }}>
              Tidak ada maintenance window untuk aset ini dalam periode — seluruh periode dihitung.
            </div>
          )}
        </div>

        <div style={{ padding:'18px 20px 0' }}>
          <SectHint label="Dihitung dari Data Monitoring"
            short="Otomatis, tidak dapat diketik."
            tip="Jam terjadwal = panjang periode (tanggal selesai ikut dihitung) dikurangi periode dikecualikan. Qualified downtime = alert “perangkat tidak merespons” di Alert Center untuk aset ini + kejadian downtime yang dicatat manual. Kelengkapan data = cakupan data monitoring pada periode."/>
        </div>
        <div style={{ padding:'0 20px', display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:12 }}>
          {[
            ['Jam Terjadwal', facts ? `${facts.scheduled_hours.toLocaleString('id-ID')} jam` : '—',
             facts ? `${jamTxt(facts.excluded_hours)} dikecualikan dikurangkan` : 'Periode belum ditentukan'],
            ['Qualified Downtime', facts ? `${Number(facts.downtime_hours.toFixed(2)).toLocaleString('id-ID')} jam` : '—',
             facts
               ? `${facts.event_count - facts.planned_count} kejadian tak terencana · ${facts.alert_event_count} dari alert`
                 + (facts.ongoing_count ? ` · ${facts.ongoing_count} masih berlangsung` : '')
               : 'Belum ada data'],
            ['Kelengkapan Data', facts && facts.data_completeness_pct != null
              ? `${facts.data_completeness_pct.toFixed(0)}%` : '—',
             facts && facts.planned_count ? `${facts.planned_count} kejadian terencana dikecualikan` : 'Cakupan data pada periode'],
          ].map(([l, v, sub]) => (
            <div key={l} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)',
              borderRadius:'var(--radius)', padding:'9px 11px' }}>
              <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{l}</div>
              <div style={{ fontFamily:'var(--font-mono)', fontSize:13.5, fontWeight:700, color:'var(--text-100)', marginTop:2 }}>{v}</div>
              <div style={{ fontSize:9.5, color:'var(--text-300)', marginTop:3, lineHeight:1.45 }}>{sub}</div>
            </div>
          ))}
        </div>

        <div style={{ padding:'18px 20px 0' }}>
          <div style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:'var(--radius)', padding:'12px 14px' }}>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10 }}>
              {[
                ['Availability berjalan', pct(avail), 'var(--text-100)'],
                ['Proyeksi akhir periode', pct(proj), 'var(--text-100)'],
                ['Eksposur penalti', idr(pen), pen === 0 ? 'var(--up)' : 'var(--down)'],
              ].map(([l, v, col]) => (
                <div key={l}>
                  <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{l}</div>
                  <div style={{ fontFamily:'var(--font-mono)', fontSize:14, fontWeight:700, color:col, marginTop:2 }}>{v}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize:10, color:'var(--text-300)', marginTop:9, lineHeight:1.5 }}>
              Metode proyeksi: {SLA_PROJECTION_METHOD}. Periode {shortDate(f.period_start)} sampai {shortDate(f.period_end)}.
            </div>
          </div>
        </div>

        <div style={{ padding:'18px 20px 20px', display:'flex', gap:8, justifyContent:'flex-end' }}>
          <button className="btn btn-sm-outline" onClick={onClose} disabled={busy}>Batal</button>
          <button className="btn btn-sm-primary" onClick={() => onSave(f)} disabled={busy || !f.service.trim()}>
            {busy ? 'Menyimpan…' : isNew ? 'Simpan Kontrak' : 'Simpan Perubahan'}
          </button>
        </div>
      </div>
    </div>
  )
}

function ConfirmModal({ name, busy, onClose, onConfirm }) {
  const ref = useFocusTrap(true)
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label="Hapus kontrak" ref={ref} tabIndex={-1}
        style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:400, maxWidth:'100%', padding:20 }}>
        <h2 style={{ fontSize:14.5, fontWeight:700, color:'var(--text-100)', margin:'0 0 8px' }}>Hapus kontrak ini?</h2>
        <div style={{ fontSize:12, color:'var(--text-300)', lineHeight:1.6 }}>
          <b style={{ color:'var(--text-100)' }}>{name}</b> akan dihapus, dan eksposurnya hilang dari
          Dashboard Finansial IT. Riwayat periode sebelumnya tidak ikut terhapus.
        </div>
        <div style={{ display:'flex', gap:8, justifyContent:'flex-end', marginTop:16 }}>
          <button className="btn btn-sm-outline" onClick={onClose} disabled={busy}>Batal</button>
          <button className="btn btn-sm-primary" onClick={onConfirm} disabled={busy}
            style={{ background:'var(--down)', borderColor:'var(--down)' }}>
            {busy ? 'Menghapus…' : 'Hapus'}
          </button>
        </div>
      </div>
    </div>
  )
}
