import { useState, useEffect, useMemo, useRef } from 'react'
import { AlertTriangle, XCircle, Bell, RefreshCw, Eye } from 'lucide-react'
import { DeviceAlerts, Tickets, Assets, AlertRules, nextCode } from '../lib/api'
import { useFocusTrap, onActivateKey } from '../lib/a11y'
import { defaultTeamFor } from '../lib/ticketing'
import { getPeriode, asOfPeriod } from '../lib/periode'
import { metricDef } from '../lib/alertMetrics'

// Tanggal acuan mengikuti layar finansial lain di prototipe ini.
const AS_OF = asOfPeriod(getPeriode())   // tanggal acuan bersama (akhir bulan periode terpilih)

// Durasi DIHITUNG dari waktu mulai dan selesai, bukan disimpan sebagai teks.
// Alert yang masih menyala dihitung sampai tanggal acuan; yang sudah selesai
// dihitung sampai waktu selesainya — karena itulah yang dibutuhkan untuk
// menghitung availability periode yang sudah lewat.
export const alertHours = (a) => {
  if (!a?.started_at) return null
  const t0 = new Date(a.started_at).getTime()
  const t1 = a.resolved_at ? new Date(a.resolved_at).getTime() : AS_OF.getTime()
  if (Number.isNaN(t0) || Number.isNaN(t1) || t1 < t0) return null
  return (t1 - t0) / 3600000
}
const fmtDur = (h) => {
  if (h == null) return '—'
  // Bulatkan ke menit dulu, supaya 25j 59,7m tampil "26j 00m", bukan "25j 60m".
  const total = Math.round(h * 60), j = Math.floor(total / 60), m = total % 60
  return j ? `${j}j ${String(m).padStart(2, '0')}m` : `${m}m`
}
const BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']
// "02 Nov 08:56" — format ringkas di modal detail (PRD Alert Center 6.7).
const fmtSingkat = (iso) => {
  const s = String(iso || '')
  if (s.length < 16) return '—'
  return `${s.slice(8, 10)} ${BULAN[Number(s.slice(5, 7)) - 1] ?? ''} ${s.slice(11, 16)}`
}
const jam = (iso) => (iso ? String(iso).slice(11, 16) : '—')

// Pil bergaris untuk severity/status di kepala modal detail.
const PILL = {
  critical:['CRITICAL','var(--down)','var(--down-dim)'], warning:['WARNING','var(--warn)','var(--warn-dim)'],
  info:['INFO','var(--info)','var(--info-dim)'],
  firing:['FIRING','var(--down)','var(--down-dim)'], ack:['ACKNOWLEDGED','var(--warn)','var(--warn-dim)'],
  resolved:['RESOLVED','var(--up)','var(--up-dim)'], planned:['DALAM MAINTENANCE','var(--text-300)','var(--bg-overlay)'],
}
// Tombol pil di kolom Aksi (ACK / RESOLVE / Detail), mengikuti mockup.
const PIL_AKSI = { borderRadius:999, fontSize:10.5, fontWeight:700, padding:'4px 12px', letterSpacing:'.02em', display:'inline-flex', alignItems:'center' }
const Pill = ({ k }) => {
  const [t, c, bg] = PILL[k]
  return <span style={{fontSize:10,fontWeight:700,letterSpacing:'.04em',color:c,background:bg,
    border:`1px solid ${c}`,borderRadius:999,padding:'3px 10px',whiteSpace:'nowrap'}}>{t}</span>
}

const fromDB = a => {
  const hours = alertHours(a)
  return { _uuid:a.id, id:a.code, asset:a.asset_code, device:a.device, vendor:a.vendor, site:a.site,
    metric:a.metric, metricLabel:metricDef(a.metric)?.label || a.metric, row:a.metric_row || null, rule:a.rule_code || null, value:a.value, threshold:a.threshold, sev:a.severity, status:a.status,
    started:a.started_at, resolved:a.resolved_at, planned:!!a.planned,
    hours, dur: fmtDur(hours), ack:a.acked_by || '—' }
}

const sevColor = { critical:'var(--down)', warning:'var(--warn)', info:'var(--info)' }
// Severity groups rendered top→bottom with a separator between them.
const SEV_GROUPS = [['critical','Critical'], ['warning','Warning'], ['info','Info']]
const statusBadge = {
  firing:   <span className="badge badge-critical">Firing</span>,
  ack:      <span className="badge badge-warn">Acknowledged</span>,
  resolved: <span className="badge badge-up">Resolved</span>,
}
// Status lama (Open/Investigating/Resolved) ikut dipetakan seperti di Ticketing.
const TICKET_STAGE = {
  New:'Baru', Open:'Diterima', Acknowledged:'Diterima', Progress:'Dikerjakan', Investigating:'Dikerjakan',
  'In Progress':'Dikerjakan', Resolved:'Menunggu Approval', 'Pending Approval':'Menunggu Approval', Closed:'Selesai',
}

export default function AlertCenter({ tenantId, onNavigate, navParams }) {
  const [tab, setTab]     = useState('all')
  // Filter perangkat saat dibuka dari halaman lain (mis. Device Map →
  // Perangkat Bermasalah). Dapat dilepas tanpa meninggalkan halaman.
  const [deviceFilter, setDeviceFilter] = useState(null)
  const [sev, setSev]     = useState('all')
  const [alerts, setAlerts] = useState(null)
  const [tickets, setTickets] = useState(null)
  const [assets, setAssets] = useState([])
  const [rules, setRules] = useState([])
  const [err, setErr]     = useState(null)
  const [sel, setSel]     = useState(null)
  const [busy, setBusy]   = useState(false)
  const autoRef = useRef(false)

  const detailRef = useFocusTrap(Boolean(sel))

  useEffect(() => {
    if (navParams?.device) { setDeviceFilter(navParams.device); setTab('all'); setSev('all') }
  }, [navParams])

  const load = () => {
    if (!tenantId) return
    DeviceAlerts.list(tenantId).then(d=>setAlerts(d.map(fromDB))).catch(e=>setErr(e.message))
  }
  const loadTickets = () => {
    if (!tenantId) return
    Tickets.list(tenantId).then(setTickets).catch(()=>setTickets([]))
  }
  useEffect(()=>{ setAlerts(null); setTickets(null); setErr(null); autoRef.current=false; load(); loadTickets()
    if (tenantId) Assets.list(tenantId).then(setAssets).catch(()=>{})
    if (tenantId) AlertRules.list(tenantId).then(setRules).catch(()=>{}) }, [tenantId])

  // Lookup aset per nama perangkat → tipe/model/IP untuk detail di kolom Perangkat.
  const assetByName = useMemo(() => Object.fromEntries((assets ?? []).map(a => [a.name, a])), [assets])
  // Nama aturan per kode — alert menunjuk aturan Alert Rules yang menerbitkannya.
  const ruleName = useMemo(() => Object.fromEntries((rules ?? []).map(r => [r.code, r.name])), [rules])
  const ruleLabel = (code) => code ? (ruleName[code] ? `${code} · ${ruleName[code]}` : code) : '—'

  // Ticket nomor terasosiasi per alert, dipetakan dari prefix judul "[ALERT <id>]".
  const ticketByAlert = useMemo(() => {
    const m = {}
    for (const t of tickets ?? []) {
      const mt = /^\[ALERT (.+?)\]/.exec(t.title || '')
      if (mt) m[mt[1]] = t.code
    }
    return m
  }, [tickets])
  // Tiket per kode — dipakai strip Tiket & Riwayat di modal detail.
  const ticketByCode = useMemo(() => Object.fromEntries((tickets ?? []).map(t => [t.code, t])), [tickets])

  // Setiap critical alert yang masih terbuka (bukan saat pemeliharaan) → otomatis buat tiket P0 (sekali).
  useEffect(() => {
    if (!tenantId || alerts === null || tickets === null || autoRef.current) return
    const missing = alerts.filter(a => a.sev==='critical' && a.status!=='resolved' && !a.planned && !ticketByAlert[a.id])
    if (missing.length === 0) return
    autoRef.current = true
    ;(async () => {
      try {
        for (const a of missing) {
          const code = await nextCode(tenantId, 'tickets', 'INC')
          await Tickets.create(tenantId, {
            code, priority:'P0', status:'Open',
            title:`[ALERT ${a.id}] ${a.device} — ${a.metricLabel}`,
            // Mesin tidak tahu orangnya — tiket masuk ANTRIAN tim, bukan yatim.
            assignee:null, team:defaultTeamFor(tenantId, 'IT'), asset:a.device, site:a.site,
            created_by:'system',
            sla_breach:true, module:'IT',
            description:`Auto-generated dari alert ${a.id} (aturan ${ruleLabel(a.rule)}). ${a.metricLabel}${a.row ? ` ${a.row}` : ""} = ${a.value} (threshold ${a.threshold}).`,
          })
        }
        loadTickets()
      } catch (e) { setErr(e.message) }
      finally { autoRef.current = false }
    })()
  }, [alerts, tickets, ticketByAlert, tenantId])

  useEffect(()=>{
    if(!sel) return
    const h = e => { if(e.key === 'Escape') setSel(null) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [sel])

  const list = alerts ?? []

  const filtered = list.filter(a => {
    if (deviceFilter && a.device !== deviceFilter) return false
    if (tab !== 'all' && a.status !== tab) return false
    if (sev !== 'all' && a.sev !== sev) return false
    return true
  })

  const ack = async (a) => {
    if (busy) return
    setBusy(true)
    try {
      await DeviceAlerts.update(a._uuid, { status:'ack', acked_by:'Super Admin' })
      if (sel?._uuid === a._uuid) setSel({ ...sel, status:'ack', ack:'Super Admin' })
      load()
    } catch(e) { setErr(e.message) } finally { setBusy(false) }
  }
  const res = async (a) => {
    if (busy) return
    setBusy(true)
    try {
      await DeviceAlerts.update(a._uuid, { status:'resolved' })
      if (sel?._uuid === a._uuid) setSel({ ...sel, status:'resolved' })
      load()
    } catch(e) { setErr(e.message) } finally { setBusy(false) }
  }

  const counts = {
    firing: list.filter(a=>a.status==='firing').length,
    ack:    list.filter(a=>a.status==='ack').length,
    resolved: list.filter(a=>a.status==='resolved').length,
  }

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Alert Center</h1>
          <div className="page-sub">{counts.firing} aktif · {counts.ack} dikonfirmasi · {counts.resolved} selesai</div>
        </div>
        <div style={{display:'flex',gap:8}}>
          <button className="btn btn-sm-outline" onClick={()=>load()}><RefreshCw size={13}/> Refresh</button>
        </div>
      </div>

      {/* KPI strip — klik untuk memfilter tabel (klik lagi untuk reset) */}
      <div className="g4 mb-4">
        {[
          { label:'Critical Firing', val: list.filter(a=>a.sev==='critical'&&a.status==='firing').length, c:'c-down', color:'var(--down)', t:'firing', s:'critical' },
          { label:'Warning Firing',  val: list.filter(a=>a.sev==='warning'&&a.status==='firing').length,  c:'c-warn', color:'var(--warn)', t:'firing', s:'warning' },
          { label:'Info Firing',     val: list.filter(a=>a.sev==='info'&&a.status==='firing').length,     c:'c-cyan', color:'var(--info)', t:'firing', s:'info' },
          { label:'Acknowledged',    val: counts.ack, c:'c-up',   color:'var(--up)', t:'ack', s:'all' },
        ].map(k=>{
          const active = tab===k.t && sev===k.s
          const onPick = () => { if (active) { setTab('all'); setSev('all') } else { setTab(k.t); setSev(k.s) } }
          return (
          <div key={k.label} className={`kpi ${k.c}`} onClick={onPick} role="button" tabIndex={0}
            onKeyDown={onActivateKey(onPick)} aria-label={`Filter alert: ${k.label}`}
            style={{cursor:'pointer', boxShadow: active ? `inset 0 0 0 2px ${k.color}` : 'none'}}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <Bell size={40} className="kpi-icon"/>
          </div>
        )})}
      </div>

      {/* Penanda bahwa halaman dibuka dari perangkat tertentu. Ditampilkan
          eksplisit supaya tidak ada yang mengira daftarnya kosong karena bug. */}
      {deviceFilter && (
        <div className="card p-[15px] gap-0" style={{padding:'9px 14px',marginBottom:10,display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
          <span style={{fontSize:12,color:'var(--text-300)'}}>Menampilkan alert untuk perangkat</span>
          <span className="mono" style={{fontSize:12,fontWeight:700,color:'var(--cyan)'}}>{deviceFilter}</span>
          <span style={{fontSize:12,color:'var(--text-300)'}}>· {filtered.length} alert</span>
          <button className="btn btn-sm-ghost" onClick={()=>setDeviceFilter(null)}
            style={{fontSize:11,color:'var(--cyan)',marginLeft:'auto'}}>Tampilkan semua perangkat</button>
        </div>
      )}
      {deviceFilter && filtered.length === 0 && (
        <div className="card p-[15px] gap-0" style={{padding:'12px 14px',marginBottom:10,fontSize:12,color:'var(--text-300)',lineHeight:1.6}}>
          Tidak ada alert untuk <span className="mono" style={{color:'var(--text-100)'}}>{deviceFilter}</span>.
          Perangkat bisa berstatus bermasalah tanpa alert bila belum ada rule yang cocok di Alert Rules —
          status berasal dari pemeriksaan sistem, alert berasal dari rule.
        </div>
      )}

      {/* Tabs + filters */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{display:'flex',alignItems:'center',gap:0,borderBottom:'1px solid var(--border-dim)',padding:'0 16px'}}>
          {[['all','Semua'],['firing','Firing'],['ack','Acknowledged'],['resolved','Resolved']].map(([v,l])=>(
            <button key={v} onClick={()=>setTab(v)} style={{
              padding:'11px 16px', background:'transparent', border:'none',
              borderBottom: tab===v ? '2px solid var(--cyan)':'2px solid transparent',
              color: tab===v ? 'var(--cyan)':'var(--text-300)',
              cursor:'pointer', fontSize:12.5, fontFamily:'var(--font-mono)',
              transition:'all var(--t-fast)', marginBottom:-1,
            }}>{l} {v!=='all'&&<span style={{marginLeft:4,opacity:.7}}>({counts[v]??filtered.length})</span>}</button>
          ))}
          <div style={{marginLeft:'auto',display:'flex',gap:8,padding:'8px 0'}}>
            {['all','critical','warning','info'].map(s=>(
              <button key={s} onClick={()=>setSev(s)} className={`btn ${sev===s?'btn-sm-primary':'btn-sm-outline'}`}>
                {s==='all'?'Semua':s.charAt(0).toUpperCase()+s.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead>
              <tr>
                <th>ID</th><th>Perangkat</th><th>Site</th><th>Metrik</th>
                <th>Nilai</th><th>Threshold</th><th>Severity</th><th>Status</th>
                <th>Durasi</th><th>Tiket</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {alerts===null && (
                <tr><td colSpan={11} style={{textAlign:'center',padding:'24px',color:'var(--text-300)',fontSize:12}}>{err ? `Gagal memuat: ${err}` : 'Memuat…'}</td></tr>
              )}
              {alerts!==null && filtered.length===0 && (
                <tr><td colSpan={11} style={{textAlign:'center',padding:'24px',color:'var(--text-300)',fontSize:12}}>Tidak ada alert.</td></tr>
              )}
              {alerts!==null && SEV_GROUPS.map(([sevKey,sevLbl])=>{
                const group = filtered.filter(a=>a.sev===sevKey)
                if (group.length===0) return null
                return [
                  <tr key={`sep-${sevKey}`} aria-hidden="true">
                    <td colSpan={11} style={{background:'var(--bg-overlay)',padding:'6px 12px',borderTop:'1px solid var(--border-base)'}}>
                      <span style={{fontFamily:'var(--font-mono)',fontSize:10.5,textTransform:'uppercase',letterSpacing:'.1em',color:sevColor[sevKey],fontWeight:700}}>
                        {sevLbl} <span style={{color:'var(--text-300)',fontWeight:400}}>· {group.length}</span>
                      </span>
                    </td>
                  </tr>,
                  ...group.map(a=>(
                    <tr key={a._uuid} onClick={()=>setSel(a===sel?null:a)} className={sel?._uuid===a._uuid?'selected':''} tabIndex={0} onKeyDown={onActivateKey(()=>setSel(a===sel?null:a))} aria-label={`Buka detail alert ${a.device}`}>
                      <td><span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{a.id}</span></td>
                      <td>
                        <div style={{fontWeight:500,color:'var(--text-100)'}}>{a.device}</div>
                        <div style={{fontSize:11,color:'var(--text-300)'}}>{a.vendor}</div>
                        {assetByName[a.device]?.type && (
                          <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:1}}>{assetByName[a.device].type}</div>
                        )}
                      </td>
                      <td style={{color:'var(--text-200)'}}>{a.site}</td>
                      <td>
                        {/* Label katalog + aturan penerbitnya (PRD Alert Center 6.4). */}
                        <div style={{fontWeight:500,color:'var(--text-100)'}}>{a.metricLabel}{a.row && <span style={{color:'var(--text-300)',fontWeight:400}}> · {a.row}</span>}</div>
                        <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:1}}>{ruleLabel(a.rule)}</div>
                      </td>
                      <td><span style={{fontFamily:'var(--font-mono)',fontSize:12,color:sevColor[a.sev],fontWeight:700}}>{a.value}</span></td>
                      <td><span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{a.threshold}</span></td>
                      <td>
                        <span className={`badge badge-${a.sev==='critical'?'critical':a.sev==='warning'?'warn':'info'}`}>
                          {a.sev}
                        </span>
                      </td>
                      <td>{statusBadge[a.status]}</td>
                      <td style={{fontFamily:'var(--font-mono)',fontSize:11}}>{a.dur}</td>
                      <td onClick={e=>e.stopPropagation()}>
                        {/* Critical: tiket otomatis. Warning/Info: kosong sampai dieskalasi (PRD 6.4). */}
                        {ticketByAlert[a.id]
                          ? <>
                              <button
                                onClick={()=>onNavigate?.('ticket-all', { ticketCode: ticketByAlert[a.id] })}
                                title={`Buka detail tiket ${ticketByAlert[a.id]}`}
                                style={{background:'none',border:'none',padding:0,cursor:'pointer',fontFamily:'var(--font-mono)',fontSize:11,color:'var(--cyan)',textDecoration:'underline',textUnderlineOffset:2}}>
                                {ticketByAlert[a.id]}
                              </button>
                              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:1,whiteSpace:'nowrap'}}>
                                {TICKET_STAGE[ticketByCode[ticketByAlert[a.id]]?.status] || ticketByCode[ticketByAlert[a.id]]?.status}
                                {a.sev !== 'critical' && ' · dari eskalasi'}
                              </div>
                            </>
                          : <span style={{color:'var(--text-300)'}}>—</span>}
                      </td>
                      <td onClick={e=>e.stopPropagation()}>
                        <div style={{display:'flex',gap:6,alignItems:'center'}}>
                          {a.status==='firing' && (
                            <button className="btn btn-sm-primary" disabled={busy} onClick={()=>ack(a)} style={{...PIL_AKSI,
                              background:'var(--bg-overlay)',color:'var(--text-200)',border:'1px solid var(--border-bright)'}}>ACK</button>
                          )}
                          {a.status==='ack' && (
                            <button className="btn btn-sm-primary" disabled={busy} onClick={()=>res(a)} style={{...PIL_AKSI,
                              background:'var(--up-dim)',color:'var(--up)',border:'1px solid var(--up)'}}>RESOLVE</button>
                          )}
                          <button className="btn btn-sm-primary" onClick={()=>setSel(a)} aria-label={`Detail alert ${a.id}`}
                            style={{...PIL_AKSI,background:'var(--bg-elevated)',color:'var(--text-100)',border:'1px solid var(--border-bright)',gap:4}}>
                            <Eye size={12}/> Detail
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ]
              })}
            </tbody>
          </table></div>
        </div>
      </div>

      {/* Modal detail — PRD Alert Center 6.6–6.8. Tombol kiri selalu
          "Cek Tiket" (di mockup: Eskalasi ke Tim Senior) yang membuka Ticketing: ke tiketnya bila
          sudah ada (Critical: tiket otomatis), atau ke form Buat Tiket yang
          terisi dari alert (Warning/Info). Tombol kanan mengikuti status. */}
      {sel && (() => {
        const tCode = ticketByAlert[sel.id]
        const tik = tCode ? ticketByCode[tCode] : null
        // Critical yang terbit saat pemeliharaan memang tidak dibuatkan tiket otomatis (PRD 7.2.1).
        const tiketOtomatis = sel.sev === 'critical' && !sel.planned
        const tiketMenunggu = tiketOtomatis && !tCode
        const pakaiTiket = Boolean(tCode) || tiketOtomatis
        const eskalasi = () => {
          setSel(null)
          if (tCode) { onNavigate?.('ticket-all', { ticketCode: tCode }); return }
          onNavigate?.('ticket-all', { createFromAlert: {
            code: sel.id, sev: sel.sev, device: sel.device, vendor: sel.vendor, site: sel.site,
            asset: sel.asset || sel.device, assetType: assetByName[sel.device]?.type || null,
            metricLabel: sel.row ? `${sel.metricLabel} · ${sel.row}` : sel.metricLabel,
            value: sel.value, threshold: sel.threshold, rule: ruleLabel(sel.rule), started: sel.started,
          } })
        }
        const riwayat = [
          [sel.started, `Alert terbit · ${sel.sev.charAt(0).toUpperCase() + sel.sev.slice(1)}`],
          ...(tik ? [[tik.created_at, tiketOtomatis ? `Tiket ${tCode} dibuat otomatis` : `Dieskalasi ke Ticketing · ${tCode}`]] : []),
          ...(sel.ack !== '—' ? [[null, `Dikonfirmasi oleh ${sel.ack}`]] : []),
          ...(sel.resolved ? [[sel.resolved, 'Resolved']] : []),
        ]
        const box = (l, v) => (
          <div key={l} style={{background:'var(--bg-overlay)',borderRadius:8,padding:'10px 12px',minWidth:0}}>
            <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:3}}>{l}</div>
            <div style={{fontSize:13.5,fontWeight:700,color:'var(--text-100)',overflowWrap:'anywhere'}}>{v}</div>
          </div>
        )
        const bulat = { flex:1, height:44, borderRadius:999, fontSize:14, fontWeight:600, justifyContent:'center' }
        return (
        <div style={{position:'fixed',inset:0,zIndex:80,background:'rgba(15,23,42,.45)',display:'flex',alignItems:'center',justifyContent:'center',padding:16}} onClick={()=>setSel(null)}>
          <div role="dialog" aria-modal="true" aria-label="Detail alert" ref={detailRef} tabIndex={-1} style={{
            width:'100%',maxWidth:600,maxHeight:'calc(100vh - 32px)',display:'flex',flexDirection:'column',
            background:'var(--bg-elevated)',borderRadius:16,overflow:'hidden',boxShadow:'var(--shadow-lg)',
            animation:'fadeIn .18s ease',
          }} onClick={e=>e.stopPropagation()}>
            <div style={{overflowY:'auto',padding:'20px 24px 16px'}}>
              <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
                <span style={{fontSize:13,fontWeight:600,color:'var(--text-200)',marginRight:2}}>{sel.id}</span>
                <Pill k={sel.sev}/><Pill k={sel.status}/>{sel.planned && <Pill k="planned"/>}
                <button className="btn btn-sm-ghost" aria-label="Tutup detail" onClick={()=>setSel(null)} style={{marginLeft:'auto'}}>✕</button>
              </div>
              <h2 style={{fontSize:21,fontWeight:700,color:'var(--text-100)',margin:'4px 0 2px'}}>{sel.device}</h2>
              <div style={{fontSize:12.5,color:'var(--text-300)',marginBottom:16}}>{sel.vendor} · {sel.site}</div>

              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:10}}>
                {box('Metrik', sel.row ? `${sel.metricLabel} · ${sel.row}` : sel.metricLabel)}
                {box('Nilai Saat Ini', sel.value)}
                {box('Threshold', sel.threshold)}
                {box('Mulai', fmtSingkat(sel.started))}
                {box('Selesai', sel.resolved ? fmtSingkat(sel.resolved) : 'masih berlangsung')}
                {box('Durasi', sel.dur)}
                {box('Dikonfirmasi oleh', sel.ack)}
                {box('Aturan', ruleLabel(sel.rule))}
                {box('Aset', sel.asset || '—')}
              </div>

              {/* Strip Tiket — Critical selalu; Warning/Info setelah dieskalasi. */}
              {pakaiTiket && (
                <div style={{marginTop:12,border:'1px solid var(--cyan-glow)',background:'var(--cyan-dim)',borderRadius:8,
                  padding:'10px 12px',display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
                  <span style={{fontSize:12,color:'var(--text-300)'}}>Tiket</span>
                  {tCode ? <>
                    <button onClick={()=>{ setSel(null); onNavigate?.('ticket-all', { ticketCode: tCode }) }}
                      title={`Buka detail tiket ${tCode}`}
                      style={{background:'none',border:'none',padding:0,cursor:'pointer',fontSize:14,fontWeight:700,color:'var(--cyan)',textDecoration:'underline',textUnderlineOffset:2}}>
                      {tCode}
                    </button>
                    {tik && <span style={{fontSize:11,fontWeight:600,color:'var(--cyan)',background:'var(--bg-elevated)',borderRadius:999,padding:'2px 9px'}}>
                      {TICKET_STAGE[tik.status] || tik.status}</span>}
                    <span style={{marginLeft:'auto',fontSize:12,color:'var(--text-300)'}}>
                      Petugas: {tik?.assignee || 'Belum ditugaskan'}</span>
                  </> : <span style={{fontSize:12,color:'var(--text-300)'}}>{tickets === null ? 'memuat…' : 'Tiket sedang dibuat…'}</span>}
                </div>
              )}

              <div style={{marginTop:14}}>
                <div style={{fontSize:12,fontWeight:700,color:'var(--text-200)',marginBottom:4}}>Riwayat</div>
                {riwayat.map(([t, x], i) => (
                  <div key={i} style={{display:'flex',gap:10,fontSize:12,color:'var(--text-200)',padding:'2px 0'}}>
                    <span style={{width:38,color:'var(--text-300)',fontFamily:'var(--font-mono)',fontSize:11}}>{jam(t)}</span>
                    <span>{x}</span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{background:'var(--bg-overlay)',padding:'14px 24px',display:'flex',gap:12}}>
              <button className="btn btn-outline" style={bulat} disabled={tiketMenunggu} onClick={eskalasi}
                title={tiketMenunggu ? 'Tiket sedang dibuat. Coba lagi sebentar.'
                  : tCode ? `Buka tiket ${tCode} di Ticketing` : 'Buat tiket di Ticketing dari alert ini'}>
                Cek Tiket</button>
              {sel.status==='firing' && <button className="btn btn-primary" style={bulat} disabled={busy} onClick={()=>ack(sel)}>Acknowledge Alert</button>}
              {sel.status==='ack' && <button className="btn btn-primary" style={bulat} disabled={busy} onClick={()=>res(sel)}>Mark Resolved</button>}
            </div>
          </div>
        </div>
        )
      })()}
    </div>
  )
}
