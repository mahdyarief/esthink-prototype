import { useState, useEffect, useRef, useId, useMemo, cloneElement, Children, isValidElement } from 'react'
import { Filter, Plus, X, Camera, Check, RotateCcw, ShieldCheck, Users as UsersIcon, Pencil } from 'lucide-react'
import { Tickets, Sites, Users, getTicketTimeline, addTimelineEvent, nextCode } from '../lib/api'
import { useEsthinkAlerts, logEsthinkAudit } from '../lib/esthinkAlerts'
import {
  ownerOf, isUnclaimed, groupOptions, myGroupScope, waitingLabel, waitingIsStale,
  diffTicket, slaDueFor,
} from '../lib/ticketing'
import { fmtHM } from '../lib/format'
import { useFocusTrap, onActivateKey } from '../lib/a11y'

const MODULES  = ['IT','Fleet','ESTHINK','Building']

// Tiket = Ticket. Jenis kegiatan (WO type) .
const WO_TYPES = ['Corrective','Preventive','Inspection','Calibration']
const WO_TYPE_LABEL = { Corrective:'Korektif', Preventive:'Preventif', Inspection:'Inspeksi', Calibration:'Kalibrasi' }

// Lifecycle WO: Baru → Diterima → Dikerjakan → Menunggu Approval → Selesai.
const STAGES = ['New','Acknowledged','In Progress','Pending Approval','Closed']
const STAGE_LABEL = {
  'New':'Baru', 'Acknowledged':'Diterima', 'In Progress':'Dikerjakan',
  'Pending Approval':'Menunggu Approval', 'Closed':'Selesai',
}

const FIELD = ({ label, children, required }) => {
  const id = useId()
  // Sebagian field menyertakan elemen tambahan di bawah input — penghitung
  // karakter, pesan validasi. Hanya elemen PERTAMA yang menerima id agar tetap
  // terhubung ke label; sisanya dirender apa adanya. (cloneElement langsung
  // meledak begitu children-nya lebih dari satu.)
  const kids = Children.toArray(children)
  return (
  <div style={{ marginBottom:14 }}>
    <label htmlFor={id} style={{ display:'block', fontSize:11, color:'var(--text-300)', marginBottom:5, letterSpacing:'.03em' }}>
      {label}{required && <span style={{ color:'var(--down)', marginLeft:2 }}>*</span>}
    </label>
    {kids.map((c, i) => (i === 0 && isValidElement(c) ? cloneElement(c, { id }) : c))}
  </div>
  )
}

const INPUT_STYLE = {
  width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)',
  borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5,
  color:'var(--text-100)', outline:'none', boxSizing:'border-box',
}
const SELECT_STYLE = { cursor:'pointer' }

const PRIORITY_MAP = {
  P0: { color:'var(--down)',      bg:'var(--down-dim)',    label:'P0' },
  P1: { color:'var(--warn)',      bg:'var(--warn-dim)',    label:'P1' },
  P2: { color:'var(--cyan)',      bg:'var(--cyan-dim)',    label:'P2' },
  P3: { color:'var(--text-300)',  bg:'var(--bg-overlay)',      label:'P3' },
}

const STATUS_MAP = {
  'New':             { badge:'badge-warn' },
  'Acknowledged':    { badge:'badge-warn' },
  'In Progress':     { badge:'badge-cyan' },
  'Pending Approval':{ badge:'badge-info' },
  'Resolved':        { badge:'badge-up' },   // legacy — dipetakan ke Menunggu Approval
  'Closed':          { badge:'' },
}
// Petakan status lama (seed/DB lama) → status kanonik WO.
const normStatus = (s) => ({ Open:'Acknowledged', Progress:'In Progress', Investigating:'In Progress', Resolved:'Pending Approval' }[s] || s)

// Aktor & grup diambil dari sesi login (lihat lib/auth). Tidak lagi hardcode.

// Map a DB ticket row to the shape this screen renders.
const fromDB = t => ({
  ...t,
  _uuid: t.id,
  id: t.code,
  status: normStatus(t.status),
  wo_type: t.wo_type || 'Corrective',
  created: fmtHM(t.created_at),
  sladue: fmtHM(t.sla_due),
  slabreach: t.sla_breach,
  desc: t.description,
  timeline: [],
})

const mapEv = ev => ({ ts: fmtHM(ev.ts), actor: ev.actor, action: ev.action, type: ev.type, img: ev.img })

const VIEW_LABELS = {
  all:      'Semua Tiket',
  progress: 'Sedang Dikerjakan',
  mine:     'Tugas Saya',
  reported: 'Laporan Saya',
  group:    'Antrian Group',
}
const VIEW_SUBS = {
  all:      'Seluruh tiket tenant',
  progress: 'Tiket yang sedang berjalan',
  mine:     'Ditugaskan ke saya',
  reported: 'Tiket yang saya laporkan — termasuk yang ditangani tim lain',
  group:    'Tiket yang ditugaskan ke grup dan belum diambil siapa pun',
}

// ── Status stepper (lifecycle WO) ───────────────────────────────────────────
function Stepper({ status }) {
  let cur = STAGES.indexOf(status)
  if (cur < 0) cur = 0
  return (
    <div style={{ display:'flex', alignItems:'center', gap:0 }}>
      {STAGES.map((s, i) => {
        const done = i < cur, active = i === cur
        const color = done ? 'var(--up)' : active ? 'var(--cyan)' : 'var(--text-300)'
        return (
          <div key={s} style={{ display:'flex', alignItems:'center', flex: i < STAGES.length - 1 ? 1 : '0 0 auto' }}>
            <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:4 }}>
              <div style={{
                width:20, height:20, borderRadius:'50%', flexShrink:0,
                display:'flex', alignItems:'center', justifyContent:'center',
                background: done ? 'var(--up)' : active ? 'var(--cyan)' : 'var(--bg-overlay)',
                border: `2px solid ${done ? 'var(--up)' : active ? 'var(--cyan)' : 'var(--border-base)'}`,
                color:'#fff', fontSize:10, fontWeight:700,
              }}>{done ? <Check size={11}/> : i + 1}</div>
              <span style={{ fontSize:9, color, fontWeight: active ? 700 : 500, whiteSpace:'nowrap' }}>{STAGE_LABEL[s]}</span>
            </div>
            {i < STAGES.length - 1 && (
              <div style={{ flex:1, height:2, margin:'0 4px', marginBottom:16, background: i < cur ? 'var(--up)' : 'var(--border-base)' }}/>
            )}
          </div>
        )
      })}
    </div>
  )
}

// Kode alert asal tiket: kolom Sumber, atau awalan judul "[ALERT ALT-xxxx]".
// Tiket dari jadwal PM juga memakai source_ref (KODE-JADWAL@TANGGAL), tetapi itu bukan kode alert.
const fromPmSchedule = t => String(t?.source || '').startsWith('maintenance') && !!t?.source_ref
const alertCodeOf = t => (fromPmSchedule(t) ? null : t?.source_ref) || /^\[ALERT (.+?)\]/.exec(t?.title || '')?.[1] || null
const isAutoAlertTicket = t => /sistem|system/i.test(t?.created_by || '')
const sourceLabel = t => {
  // Dibuat otomatis H-7 dari Maintenance Schedule.
  if (fromPmSchedule(t)) return String(t.source_ref).startsWith('MW:') ? `Maintenance Window · ${String(t.source_ref).slice(3)}` : `Jadwal PM · ${String(t.source_ref).split('@')[0]}`
  const code = alertCodeOf(t)
  // Tiket manual dari alert ESTHINK: "Alert · ALT-xxxx" (PRD ESTHINK Alert & Actions 8.9).
  if (t?.source === 'alert' || code) return isAutoAlertTicket(t) ? `Alert Kritis · ${code}`
    : t?.module === 'ESTHINK' ? `Alert · ${code}` : `Alert · ${code} (eskalasi)`
  if (t?.source === 'maintenance-plan') return 'Maintenance Plan'
  if (t?.source === 'maintenance') return 'Maintenance'
  return 'Manual'
}

export default function Ticketing({ view = 'all', tenantId, navParams, role, user, onNavigate }) {
  const isSupervisor = role === 'super_admin'
  // Identitas aktor — dari sesi login, bukan konstanta.
  const myUser  = user?.name || 'Pengguna'
  const myGroup = user?.group || null
  const ACTOR   = myUser
  // Grup saya + seluruh turunannya. null = tanpa batas grup (Estrada/supervisor
  // tanpa grup melihat antrian semua tim).
  const myScope = useMemo(() => myGroupScope(tenantId, myGroup), [tenantId, myGroup])
  // Dua jalur pembuatan tiket, ditentukan oleh menu asal:
  //   'group' (dari Antrian Group) → tiket ditugaskan ke GRUP, masuk antrian.
  //   'user'  (dari Tiket)    → tiket ditugaskan langsung ke ORANG.
  const createMode = view === 'group' ? 'group' : 'user'
  const [tickets, setTickets]               = useState(null)   // null = loading
  const [err, setErr]                       = useState(null)
  const [busy, setBusy]                     = useState(false)
  const [sel, setSel]                       = useState(null)
  const [timeline, setTimeline]             = useState([])
  const [search, setSearch]                 = useState('')
  const [statusFilter, setStatusFilter]     = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [moduleFilter, setModuleFilter]     = useState(navParams?.module || 'all')
  useEffect(() => { if (navParams?.module) setModuleFilter(navParams.module) }, [navParams])
  const esthinkAlerts = useEsthinkAlerts()
  const esthinkAlertOf = t => t?.module === 'ESTHINK' ? esthinkAlerts.find(a => a.id === alertCodeOf(t)) || null : null
  const [showCreate, setShowCreate]         = useState(false)
  const [fromAlert, setFromAlert]           = useState(null)   // alert asal saat form dibuka dari Eskalasi
  const [form, setForm] = useState({ title:'', priority:'P2', wo_type:'Corrective', module:'IT', asset:'', site:'', team:'', assignee:'— Unassigned —', desc:'', scheduled_date:'' })
  const [submitted, setSubmitted]           = useState(false)   // sukses ("✓ Tiket Dibuat")
  const [triedSubmit, setTriedSubmit]       = useState(false)   // untuk menyorot field wajib
  const [reassignOpen, setReassignOpen]     = useState(false)
  const [reassignTo, setReassignTo]         = useState('')
  // Edit tiket — hanya saat status Baru. editInit menyimpan nilai awal untuk
  // deteksi perubahan (dirty check saat menutup + diff saat menyimpan).
  const [editOpen, setEditOpen]             = useState(false)
  const [editForm, setEditForm]             = useState(null)
  const [editInit, setEditInit]             = useState(null)
  const [editErr, setEditErr]               = useState('')
  const [page, setPage]                     = useState(1)
  const [perPage, setPerPage]               = useState(10)
  const [comment, setComment]               = useState('')
  // Opsi Grup/Tim untuk routing tiket — dari master Group/Departemen (Settings).
  // Boleh memilih grup mana pun, termasuk grup lain (pelapor ≠ pelaksana).
  const [teamOptions, setTeamOptions]       = useState([])
  useEffect(() => { setTeamOptions(groupOptions(tenantId)) }, [tenantId])

  const [dbSites, setDbSites]       = useState([])
  const [dbAssignees, setDbAssignees] = useState([])

  const createRef = useFocusTrap(showCreate)
  const detailRef = useFocusTrap(Boolean(sel))
  const openedForRef = useRef(null)   // navParams yang sudah dibuka otomatis (agar sekali saja)
  const fileRef = useRef(null)

  const load = () => {
    if (!tenantId) return
    Tickets.list(tenantId)
      .then(d => {
        setTickets(d.map(fromDB))
        // Beri tahu shell agar badge antrian tim ikut dihitung ulang.
        window.dispatchEvent(new Event('atlasone:tickets-changed'))
      })
      .catch(e => setErr(e.message))
    Sites.list(tenantId).then(d => setDbSites(d.map(s => s.name).filter(Boolean))).catch(()=>{})
    Users.list(tenantId).then(d => setDbAssignees(d.map(u => u.name).filter(Boolean))).catch(()=>{})
  }
  useEffect(() => { setTickets(null); setErr(null); load() }, [tenantId])

  // Buka otomatis tiket yang dituju dari menu lain (mis. klik nomor tiket di Alert Center).
  useEffect(() => {
    const code = navParams?.ticketCode
    if (!code) { if (!navParams?.createFromAlert && !navParams?.createFromSignal) openedForRef.current = null; return }
    if (openedForRef.current === navParams) return
    if (!tickets) return
    const t = tickets.find(x => x.id === code)
    if (t) { setSel(t); openedForRef.current = navParams }
  }, [navParams, tickets])

  // Eskalasi dari Alert Center untuk alert yang belum bertiket (PRD Alert Center 6.8):
  // buka form Buat Tiket yang judul & isinya diambil dari alert. Bila ternyata
  // alert itu sudah punya tiket (mis. dibuat orang lain barusan), buka tiket itu.
  useEffect(() => {
    const a = navParams?.createFromAlert
    if (!a || openedForRef.current === navParams || !tickets) return
    openedForRef.current = navParams
    const ada = tickets.find(t => (t.title || '').startsWith(`[ALERT ${a.code}]`))
    if (ada) { setSel(ada); return }
    const awal = `[ALERT ${a.code}] `, akhir = ` — ${a.metricLabel}`
    const ruang = 120 - awal.length - akhir.length
    const perangkat = a.device.length > ruang ? a.device.slice(0, Math.max(0, ruang - 1)) + '…' : a.device
    const sevLabel = a.sev.charAt(0).toUpperCase() + a.sev.slice(1)
    setFromAlert(a)
    // Alert ESTHINK: modul ESTHINK, lokasinya outlet + zona (bukan perangkat).
    const esthink = a.module === 'ESTHINK'
    setForm({
      title: awal + perangkat + akhir,
      priority: { critical:'P0', warning:'P1', info:'P2' }[a.sev] || 'P2',
      wo_type:'Corrective', module: a.module || 'IT', asset: a.asset || '', site: a.site || '', team:'',
      assignee:'— Unassigned —', scheduled_date:'',
      desc: esthink ? [
        `Tiket dibuat dari alert ${a.code} (${sevLabel}).`,
        `Aturan      : ${a.rule}`,
        `Metrik      : ${a.metric} = ${a.value} (threshold ${a.threshold})`,
        `Outlet      : ${a.device}`,
        `Zona        : ${a.zone || '—'}`,
        `Mulai       : ${a.started || '—'}`,
        ...(a.recommendation ? [`Rekomendasi : ${a.recommendation}`] : []),
        'Alasan dibuat tiket: ',
      ].join('\n') : [
        `Tiket dibuat dari eskalasi alert ${a.code} (${sevLabel}).`,
        `Aturan    : ${a.rule}`,
        `Metrik    : ${a.metricLabel} = ${a.value} (threshold ${a.threshold})`,
        `Perangkat : ${[a.device, a.vendor, a.assetType].filter(Boolean).join(' · ')}`,
        `Site      : ${a.site || '—'}`,
        `Mulai     : ${String(a.started || '').slice(0, 16).replace('T', ' ')}`,
        'Alasan eskalasi: ',
      ].join('\n'),
    })
    setTriedSubmit(false)
    setShowCreate(true)
  }, [navParams, tickets])
  // Sinyal dari layar ESTHINK (mis. understaffing di Service & Queue) → form Buat Tiket terisi.
  useEffect(() => {
    const s = navParams?.createFromSignal
    if (!s || openedForRef.current === navParams) return
    openedForRef.current = navParams
    setForm({ title: s.title.slice(0, 120), priority:'P2', wo_type:'Corrective', module:'ESTHINK', asset:'', site: s.site || '',
      team:'', assignee:'— Unassigned —', scheduled_date:'', desc: s.desc || '' })
    setTriedSubmit(false)
    setShowCreate(true)
  }, [navParams])
  // Menutup form (Batal / × / Esc / selesai) melepas ikatan ke alert.
  useEffect(() => { if (!showCreate) setFromAlert(null) }, [showCreate])

  const siteOptions = [...new Set([...dbSites, ...(tickets ?? []).map(t => t.site).filter(Boolean), form.site].filter(Boolean))].sort()
  // Urut alfabet agar mudah dicari; "— Unassigned —" selalu di posisi pertama.
  const assigneeOptions = ['— Unassigned —',
    ...[...new Set([...dbAssignees, ...(tickets ?? []).map(t => t.assignee).filter(Boolean)])]
      .sort((a, b) => a.localeCompare(b, 'id'))]

  useEffect(() => {
    if (!showCreate) return
    const h = e => { if (e.key === 'Escape') setShowCreate(false) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [showCreate])

  useEffect(() => {
    if (!sel) return
    const h = e => { if (e.key === 'Escape') setSel(null) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [sel])

  // Fetch timeline for the selected ticket; clear when the panel closes.
  useEffect(() => {
    setComment('')
    if (!sel?._uuid) { setTimeline([]); return }
    let alive = true
    getTicketTimeline(sel._uuid)
      .then(evs => { if (alive) setTimeline(evs.map(mapEv)) })
      .catch(e => setErr(e.message))
    return () => { alive = false }
  }, [sel?._uuid])

  const setField = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const refreshTimeline = async () => setTimeline((await getTicketTimeline(sel._uuid)).map(mapEv))
  const evidence = timeline.filter(ev => ev.type === 'evidence')
  const hasEvidence = evidence.length > 0

  const handleCreate = async () => {
    setTriedSubmit(true)
    if (!titleValid || busy) return
    if (createMode === 'group' && !form.team) return
    if (createMode === 'user' && form.assignee === '— Unassigned —') return
    setBusy(true)
    try {
      const code = await nextCode(tenantId, 'tickets', 'INC')
      const isMaint = form.wo_type !== 'Corrective'
      const created_at = new Date().toISOString()
      const created = await Tickets.create(tenantId, {
        code, priority: form.priority, status: 'New', wo_type: form.wo_type, created_at, sla_due: slaDueFor(created_at, form.priority),
        source: fromAlert ? 'alert' : isMaint ? 'maintenance' : 'manual', source_ref: fromAlert?.code || null, title: form.title,
        assignee: createMode === 'group' ? null : (form.assignee === '— Unassigned —' ? null : form.assignee),
        team: form.team || null, asset: form.asset || null, site: form.site || null,
        created_by: myUser,
        sla_breach: false, module: form.module, description: form.desc,
        scheduled_date: (isMaint && form.scheduled_date) ? form.scheduled_date : null,
      })
      await addTimelineEvent(created.id, fromAlert
        ? { actor: ACTOR, action: `Tiket dibuat dari ${fromAlert.module === 'ESTHINK' ? '' : 'eskalasi '}alert ${fromAlert.code} oleh ${myUser}`, type: 'alert' }
        : { actor: ACTOR, action: `Tiket dibuat manual — ${WO_TYPE_LABEL[form.wo_type]}${isMaint && form.scheduled_date ? ` · jadwal ${form.scheduled_date}` : ''}`, type: 'create' })
      if (fromAlert?.module === 'ESTHINK') logEsthinkAudit(user, 'Ticket created from alert', fromAlert.code, `Buat Tiket · ${code}`)
      load()
      setSubmitted(true)
      setTimeout(() => { setShowCreate(false); setSubmitted(false); setTriedSubmit(false); setForm({ title:'', priority:'P2', wo_type:'Corrective', module:'IT', asset:'', site:'', team:'', assignee:'— Unassigned —', desc:'', scheduled_date:'' }) }, 1200)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  // Persist a status change + log a timeline event, then refresh.
  const changeStatus = async (newStatus, note) => {
    if (!sel || busy) return
    setBusy(true)
    try {
      await Tickets.update(sel._uuid, { status: newStatus })
      await addTimelineEvent(sel._uuid, { actor: ACTOR, action: note || `Status → ${STAGE_LABEL[newStatus] || newStatus}`, type: 'state' })
      load()
      await refreshTimeline()
      setSel(s => s ? { ...s, status: newStatus } : s)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  // Supervisor approval → close; reject → back to In Progress.
  const approve = async () => {
    if (!sel || busy) return
    setBusy(true)
    try {
      await addTimelineEvent(sel._uuid, { actor: ACTOR, action: '✓ Disetujui supervisor — Tiket ditutup', type: 'approval' })
      await Tickets.update(sel._uuid, { status: 'Closed' })
      load(); await refreshTimeline()
      setSel(s => s ? { ...s, status: 'Closed' } : s)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const reject = async () => {
    if (!sel || busy) return
    setBusy(true)
    try {
      await addTimelineEvent(sel._uuid, { actor: ACTOR, action: '✗ Ditolak supervisor — dikembalikan untuk perbaikan', type: 'approval' })
      await Tickets.update(sel._uuid, { status: 'In Progress' })
      load(); await refreshTimeline()
      setSel(s => s ? { ...s, status: 'In Progress' } : s)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  // Evidence foto — prototype: simpan nama file + preview object URL di timeline.
  const handleEvidencePick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file || !sel || busy) return
    setBusy(true)
    try {
      const img = URL.createObjectURL(file)
      await addTimelineEvent(sel._uuid, { actor: ACTOR, action: `📎 ${file.name}`, type: 'evidence', img })
      await refreshTimeline()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const handleComment = async () => {
    if (!sel || busy || !comment.trim()) return
    setBusy(true)
    try {
      await addTimelineEvent(sel._uuid, { actor: ACTOR, action: comment.trim(), type: 'comment' })
      await refreshTimeline(); setComment('')
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  // Terima tiket = perubahan STATUS saja. Penugasan tidak ikut berubah di sini —
  // satu-satunya cara mengubah pemilik adalah Reassign (lihat handleReassign).
  const handleAcknowledge = async (t) => {
    if (busy || !t) return
    setBusy(true)
    try {
      await Tickets.update(t._uuid, { status: 'Acknowledged' })
      await addTimelineEvent(t._uuid, {
        actor: ACTOR, type: 'state', action: 'Tiket diterima — Status → Diterima',
      })
      load()
      if (sel?._uuid === t._uuid) {
        await refreshTimeline()
        setSel(x => x ? { ...x, status: 'Acknowledged' } : x)
      }
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  // Satu-satunya kontrol penugasan. Memilih "— Unassigned —" mengembalikan tiket
  // ke antrian timnya, jadi tidak perlu tombol ambil/kembalikan/pindah terpisah.
  const handleReassign = async (choice) => {
    if (!sel || busy) return
    const newAssignee = choice === '— Unassigned —' ? null : choice
    if (newAssignee === (sel.assignee || null)) return
    setBusy(true)
    try {
      await Tickets.update(sel._uuid, { assignee: newAssignee })
      await addTimelineEvent(sel._uuid, {
        actor: ACTOR, type: 'assign',
        action: newAssignee
          ? `Ditugaskan ke ${newAssignee}`
          : `Dikembalikan ke antrian ${sel.team || 'tim'}`,
      })
      load(); await refreshTimeline()
      setSel(s => s ? { ...s, assignee: newAssignee } : s)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  // ── Edit tiket ────────────────────────────────────────────────────────────
  // Aturan (freeze flow ticketing): hanya status Baru, dan penugasan sama sekali
  // tidak disentuh. Jenis penugasan (grup/perorangan) terkunci setelah tiket
  // dibuat; perpindahannya hanya lewat Reassign.
  const openEditTicket = () => {
    if (!sel) return
    const f = {
      title: sel.title || '', description: sel.desc || '', priority: sel.priority,
      module: sel.module || MODULES[0], wo_type: sel.wo_type || 'Corrective',
      asset: sel.asset || '', site: sel.site || '',
    }
    setEditForm(f); setEditInit(f); setEditErr(''); setEditOpen(true)
  }
  const editDirty = editForm && editInit && diffTicket(editInit, editForm).length > 0
  const closeEdit = () => {
    if (editDirty && !window.confirm('Perubahan belum disimpan. Tutup dan buang perubahan?')) return
    setEditOpen(false); setEditForm(null); setEditInit(null); setEditErr('')
  }

  const handleEditSave = async () => {
    if (!sel || !editForm || busy) return
    const title = editForm.title.trim()
    if (title.length < 5 || title.length > 120) { setEditErr('Judul minimal 5 dan maksimal 120 karakter.'); return }
    if ((editForm.description || '').length > 2000) { setEditErr('Deskripsi maksimal 2.000 karakter.'); return }

    const changes = diffTicket(sel, { ...editForm, title })
    if (!changes.length) { setEditOpen(false); setEditForm(null); setEditInit(null); return }  // tidak ada perubahan → tidak ada entry

    setBusy(true)
    try {
      // Guard konkurensi: setara HTTP 409 di produksi. Tiket yang sudah diterima
      // orang lain saat form terbuka tidak boleh ikut tertimpa.
      const fresh = (await Tickets.list(tenantId)).find(x => x.id === sel._uuid)
      if (!fresh) { setEditErr('Tiket tidak ditemukan — mungkin sudah dihapus.'); return }
      if (normStatus(fresh.status) !== 'New') {
        setEditErr(`Tiket sudah ${STAGE_LABEL[normStatus(fresh.status)] || fresh.status}. Perubahan tidak tersimpan.`)
        load(); setSel(s => s ? { ...s, status: normStatus(fresh.status) } : s)
        return
      }

      const patch = Object.fromEntries(changes.map(c => [c.field, c.new || null]))
      // Prioritas berubah → SLA due dihitung ulang; waktu mulai tetap created_at.
      if (patch.priority) patch.sla_due = slaDueFor(sel.created_at, patch.priority)
      await Tickets.update(sel._uuid, patch)

      // Satu entry timeline per field — nilai lama dan baru harus terbaca.
      for (const c of changes) {
        await addTimelineEvent(sel._uuid, {
          actor: ACTOR, type: 'field',
          action: `${c.label}: ${c.old || '—'} → ${c.new || '—'}`,
        })
      }
      if (patch.sla_due !== undefined) {
        await addTimelineEvent(sel._uuid, {
          actor: ACTOR, type: 'field',
          action: `SLA due dihitung ulang mengikuti prioritas ${patch.priority}`,
        })
      }
      load(); await refreshTimeline()
      setSel(s => s ? { ...s, ...patch, desc: patch.description ?? s.desc, sladue: patch.sla_due ? fmtHM(patch.sla_due) : s.sladue } : s)
      setEditOpen(false); setEditForm(null); setEditInit(null)
    } catch (e) { setEditErr(e.message) } finally { setBusy(false) }
  }

  const inMyScope = (t) => !!t.team && (myScope === null || myScope.includes(t.team))

  const filtered = (tickets ?? []).filter(t => {
    if (view === 'progress') return ['Acknowledged','In Progress'].includes(t.status)
    if (view === 'mine')     return t.assignee === myUser
    if (view === 'reported') return t.created_by === myUser
    // Antrian Group = hanya tiket yang pemiliknya masih grup saya/turunannya.
    // Begitu diambil anggota, tiket pindah ke "Tugas Saya" orang itu.
    if (view === 'group')    return isUnclaimed(t) && inMyScope(t) && t.status !== 'Closed'
    return true
  }).filter(t => {
    if (statusFilter   !== 'all' && t.status   !== statusFilter)   return false
    if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false
    if (moduleFilter   !== 'all' && t.module   !== moduleFilter)   return false
    if (search && !t.title.toLowerCase().includes(search.toLowerCase()) && !t.id.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })
  // Urutan default: tiket paling baru di atas (API mengurut menaik).
  .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  // Judul: minimal 5 karakter setelah di-trim, maksimal 120 (dibatasi maxLength).
  const titleValid = form.title.trim().length >= 5 && form.title.trim().length <= 120

  const resetFilters = () => { setStatusFilter('all'); setPriorityFilter('all'); setModuleFilter('all'); setSearch(''); setPage(1) }

  // Pagination — halaman dikembalikan ke 1 setiap filter/tab berubah.
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage))
  const pageSafe   = Math.min(page, totalPages)
  const paged      = filtered.slice((pageSafe - 1) * perPage, pageSafe * perPage)
  useEffect(() => { setPage(1) }, [view, statusFilter, priorityFilter, moduleFilter, search])

  const all          = tickets ?? []
  const openCount    = all.filter(t => t.status !== 'Closed').length
  const critCount    = all.filter(t => t.priority === 'P0' && t.status !== 'Closed').length
  const approvalCount= all.filter(t => t.status === 'Pending Approval').length
  const closedCount  = all.filter(t => t.status === 'Closed').length

  return (
    <div>
      {/* Header */}
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Ticketing</h1>
          <div className="page-sub">
            {VIEW_LABELS[view]} · {VIEW_SUBS[view] || 'Insiden & maintenance dari dibuat sampai selesai'}
            {view === 'group' && myGroup && <> · grup <b style={{ color:'var(--text-200)' }}>{myGroup}</b>{myScope?.length > 1 ? ` + ${myScope.length - 1} sub-grup` : ''}</>}
            {view === 'group' && !myGroup && <> · <b style={{ color:'var(--text-200)' }}>semua tim</b> (akun tanpa grup)</>}
          </div>
        </div>
        <button className="btn btn-sm-primary" style={{ display:'flex', alignItems:'center', gap:6 }} onClick={() => setShowCreate(true)}>
          <Plus size={13}/> Buat Tiket
        </button>
      </div>

      {/* KPI */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:16 }}>
        {[
          { label:'Tiket Terbuka',     val:openCount,      color:'var(--text-100)' },
          { label:'P0 Aktif',          val:critCount,      color:'var(--down)' },
          { label:'Menunggu Approval', val:approvalCount,  color:'var(--cyan)' },
          { label:'Selesai',           val:closedCount,    color:'var(--up)' },
        ].map(k => (
          <div key={k.label} className="card p-[15px] gap-0" style={{ padding:'12px 16px' }}>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:4, textTransform:'uppercase', letterSpacing:'.04em' }}>{k.label}</div>
            <div style={{ fontSize:22, fontWeight:700, color:k.color, fontFamily:'var(--font-mono)' }}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Table card */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <Filter size={12} style={{ color:'var(--text-300)' }}/>
          <input className="input"
            aria-label="Cari tiket"
            placeholder="Cari tiket atau ID..."
            value={search} onChange={e => setSearch(e.target.value)}
            style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:'var(--radius)', padding:'5px 10px', fontSize:12, color:'var(--text-100)', outline:'none', width:200 }}
          />
          <select className="select w-full" aria-label="Filter status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:'var(--radius)', padding:'5px 10px', fontSize:12, color:'var(--text-200)', outline:'none', cursor:'pointer', width:'auto' }}>
            <option value="all">Semua Status</option>
            {STAGES.map(s => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </select>
          <select className="select w-full" aria-label="Filter prioritas" value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:'var(--radius)', padding:'5px 10px', fontSize:12, color:'var(--text-200)', outline:'none', cursor:'pointer', width:'auto' }}>
            <option value="all">Semua Prioritas</option>
            {['P0','P1','P2','P3'].map(p => <option key={p} value={p}>{p}</option>)}
          </select>
          <select className="select w-full" aria-label="Filter modul" value={moduleFilter} onChange={e => setModuleFilter(e.target.value)} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:'var(--radius)', padding:'5px 10px', fontSize:12, color:'var(--text-200)', outline:'none', cursor:'pointer', width:'auto' }}>
            <option value="all">Semua Modul</option>
            {MODULES.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <button className="btn btn-sm-ghost" onClick={resetFilters}
            disabled={statusFilter === 'all' && priorityFilter === 'all' && moduleFilter === 'all' && !search}
            style={{ display:'flex', alignItems:'center', gap:5, fontSize:11.5 }}>
            <RotateCcw size={12}/> Reset
          </button>
          <span style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:8, fontSize:11, color:'var(--text-300)' }}>
            <span>{filtered.length} tiket</span>
            <label style={{ display:'flex', alignItems:'center', gap:5 }}>
              Baris
              <select className="select w-full" aria-label="Baris per halaman" value={perPage}
                onChange={e => { setPerPage(Number(e.target.value)); setPage(1) }}
                style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:'var(--radius)', padding:'3px 6px', fontSize:11, color:'var(--text-200)', outline:'none', cursor:'pointer' }}>
                {[10, 25, 50].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </span>
        </div>

        <div className="table-container"><table className="table dtable">
          <thead>
            <tr>
              <th>ID</th><th>Judul</th><th>Jenis</th><th>Sumber</th><th>Prioritas</th><th>Status</th>
              <th>Assignee</th>
              <th>Site/Lokasi</th>
              {view === 'group' && <th>Dibuat</th>}
              <th>SLA Due</th>
              {view === 'group' && <th>Aksi</th>}
            </tr>
          </thead>
          <tbody>
            {tickets === null && (
              <tr><td colSpan={view === 'group' ? 11 : 9} style={{ textAlign:'center', padding:32, color:'var(--text-300)', fontSize:12 }}>
                {err ? `Gagal memuat: ${err}` : 'Memuat data…'}
              </td></tr>
            )}
            {tickets !== null && paged.map(t => (
              <tr
                key={t._uuid}
                onClick={() => setSel(sel?._uuid === t._uuid ? null : t)}
                tabIndex={0}
                onKeyDown={onActivateKey(() => setSel(sel?._uuid === t._uuid ? null : t))}
                aria-label={`Buka tiket ${t.id}`}
                style={{ cursor:'pointer', background: sel?._uuid === t._uuid ? 'var(--bg-overlay)' : '' }}
              >
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{t.id}</td>
                <td style={{ maxWidth:260 }}>
                  <div style={{ fontSize:12.5, fontWeight:500, color:'var(--text-100)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{t.title}</div>
                  <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:1 }}>
                    {t.module}{t.asset ? ` · ${t.asset}` : ''}{t.source === 'maintenance-plan' ? ' · dari Maintenance Plan' : ''}
                  </div>
                </td>
                <td><span className="badge" style={{ background:'var(--bg-overlay)', color:'var(--text-200)', fontSize:10 }}>{WO_TYPE_LABEL[t.wo_type] || t.wo_type}</span></td>
                <td style={{ fontSize:11, color:'var(--text-200)', maxWidth:150 }}>
                  {esthinkAlertOf(t)
                    ? <button onClick={e => { e.stopPropagation(); onNavigate?.('esthink-alerts', { alertId: alertCodeOf(t) }) }} style={{ background:'none', border:'none', padding:0, cursor:'pointer', fontSize:11, textAlign:'left', color:'var(--cyan)', textDecoration:'underline' }}>{sourceLabel(t)}</button>
                    : sourceLabel(t)}
                </td>
                <td>
                  <span style={{ padding:'2px 7px', borderRadius:3, fontSize:10.5, fontWeight:700, background:PRIORITY_MAP[t.priority].bg, color:PRIORITY_MAP[t.priority].color, fontFamily:'var(--font-mono)' }}>{t.priority}</span>
                </td>
                <td><span className={`badge ${STATUS_MAP[t.status]?.badge || ''}`}>{STAGE_LABEL[t.status] || t.status}</span></td>
                <td style={{ fontSize:11.5, color:'var(--text-200)' }}>
                  {(() => {
                    const o = ownerOf(t)
                    if (!o) return <span style={{ color:'var(--text-300)', fontStyle:'italic' }}>Belum ditugaskan</span>
                    return o.kind === 'group'
                      ? <span style={{ display:'inline-flex', alignItems:'center', gap:5 }}><UsersIcon size={11} style={{ color:'var(--cyan)' }}/>{o.name}</span>
                      : o.name
                  })()}
                </td>
                <td style={{ fontSize:11.5, color:'var(--text-300)' }}>{t.site}</td>
                {view === 'group' && (
                  <td style={{ fontSize:11, fontFamily:'var(--font-mono)', color:'var(--text-300)' }}>
                    {t.created}
                    <div style={{ fontSize:10 }}>{waitingLabel(t.created_at)} lalu</div>
                  </td>
                )}
                <td>
                  {(() => {
                    // Merah bila SLA sudah breach, atau bila tiket melewati ambang
                    // waktu tunggu per prioritas (Konfigurasi SLA Ticketing).
                    const open = t.status !== 'Closed'
                    const late = open && (t.slabreach || waitingIsStale(t.created_at, t.priority))
                    return <>
                      <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color: late ? 'var(--down)' : 'var(--text-300)' }}>
                        {t.sladue ? `${t.sladue} WIB` : '—'}
                      </span>
                      {/* Badge hanya bila target SLA-nya diketahui; tanpa sla_due kita
                          tidak bisa mengklaim "melewati target", cukup warnai merah. */}
                      {late && t.sladue && <span className="badge badge-critical" style={{ marginLeft:4, fontSize:9 }}>BREACH</span>}
                      {open && !t.sladue && <span className="badge badge-warn" style={{ marginLeft:4, fontSize:9 }} title="Target SLA belum diterapkan pada tiket ini">SLA N/A</span>}
                    </>
                  })()}
                </td>
                {view === 'group' && (
                  <td onClick={e => e.stopPropagation()}>
                    <button className="btn btn-sm-ghost" aria-label={`Buka detail ${t.id}`} title="Buka detail & tugaskan"
                      onClick={() => setSel(sel?._uuid === t._uuid ? null : t)} style={{ padding:'3px 8px' }}>
                      <Pencil size={12}/>
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {tickets !== null && filtered.length === 0 && (
              <tr><td colSpan={view === 'group' ? 11 : 9} style={{ textAlign:'center', padding:32, color:'var(--text-300)', fontSize:12 }}>
                {view === 'group' ? 'Antrian group kosong — semua tiket sudah ditugaskan.' : 'Tidak ada tiket ditemukan'}
              </td></tr>
            )}
          </tbody>
        </table></div>

        {/* Pagination */}
        {tickets !== null && filtered.length > 0 && (
          <div style={{ padding:'9px 16px', borderTop:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:10, fontSize:11.5, color:'var(--text-300)' }}>
            <span>
              Menampilkan {(pageSafe - 1) * perPage + 1}–{Math.min(pageSafe * perPage, filtered.length)} dari {filtered.length} tiket
              {' · '}{perPage} baris per halaman
            </span>
            <span style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:6 }}>
              <button className="btn btn-sm-ghost" disabled={pageSafe <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}
                aria-label="Halaman sebelumnya" style={{ padding:'3px 8px' }}>‹</button>
              <span style={{ fontFamily:'var(--font-mono)' }}>{pageSafe} / {totalPages}</span>
              <button className="btn btn-sm-ghost" disabled={pageSafe >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                aria-label="Halaman berikutnya" style={{ padding:'3px 8px' }}>›</button>
            </span>
          </div>
        )}
      </div>

      {/* ── Create WO Modal ─────────────────────────── */}
      {showCreate && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }}
          onClick={e => { if (e.target === e.currentTarget) setShowCreate(false) }}>
          <div role="dialog" aria-modal="true" aria-label="Buat Tiket" ref={createRef} tabIndex={-1} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:520, maxHeight:'90vh', display:'flex', flexDirection:'column', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div>
                <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>Buat Tiket Baru</h2>
                <div style={{ fontSize:11, color:'var(--text-300)', marginTop:2 }}>Otomatis masuk ke queue teknisi yang ditunjuk</div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setShowCreate(false)}><X size={14}/></button>
            </div>

            <div style={{ padding:'20px', overflowY:'auto', flex:1 }}>
              {fromAlert && (
                <div style={{ marginBottom:14, padding:'9px 12px', borderRadius:6, background:'var(--warn-dim)', border:'1px solid var(--warn)', fontSize:11.5, color:'var(--text-200)', lineHeight:1.5 }}>
                  Dibuat dari {fromAlert.module === 'ESTHINK' ? 'alert' : 'eskalasi alert'} <b>{fromAlert.code}</b> ({fromAlert.sev.charAt(0).toUpperCase() + fromAlert.sev.slice(1)} · {fromAlert.device}).
                  Isian di bawah diambil dari alert dan masih bisa diubah, kecuali Sumber.
                </div>
              )}
              <FIELD label="Judul Tiket" required>
                <input className="input" maxLength={120}
                  style={{ borderColor: triedSubmit && !titleValid ? 'var(--down)' : 'var(--border-base)' }}
                  placeholder="Deskripsikan pekerjaan secara singkat..." value={form.title} onChange={e => setField('title', e.target.value)} />
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:10.5, marginTop:4 }}>
                  <span style={{ color: triedSubmit && !titleValid ? 'var(--down)' : 'var(--text-300)' }}>
                    {triedSubmit && !titleValid ? 'Judul minimal 5 karakter.' : 'Minimal 5, maksimal 120 karakter.'}
                  </span>
                  <span style={{ color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{form.title.trim().length}/120</span>
                </div>
              </FIELD>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                <FIELD label="Jenis Kegiatan" required>
                  <select className="select w-full" style={SELECT_STYLE} value={form.wo_type} onChange={e => setField('wo_type', e.target.value)}>
                    {WO_TYPES.map(w => <option key={w} value={w}>{WO_TYPE_LABEL[w]}</option>)}
                  </select>
                </FIELD>
                <FIELD label="Prioritas" required>
                  <select className="select w-full" style={SELECT_STYLE} value={form.priority} onChange={e => setField('priority', e.target.value)}>
                    <option value="P0">P0 — Critical</option>
                    <option value="P1">P1 — High</option>
                    <option value="P2">P2 — Medium</option>
                    <option value="P3">P3 — Low</option>
                  </select>
                </FIELD>
              </div>

              {fromAlert && (
                <FIELD label="Sumber (terkunci)">
                  <div className="input" style={{ background:'var(--bg-overlay)', color:'var(--text-300)', cursor:'default' }}>Alert · {fromAlert.code}</div>
                </FIELD>
              )}

              {form.wo_type !== 'Corrective' && (
                <FIELD label="Jadwal Pelaksanaan (maintenance)">
                  <input className="input" type="date" value={form.scheduled_date} onChange={e => setField('scheduled_date', e.target.value)} />
                </FIELD>
              )}

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                <FIELD label="Modul" required>
                  <select className="select w-full" style={SELECT_STYLE} value={form.module} onChange={e => setField('module', e.target.value)}>
                    {MODULES.map(m => <option key={m}>{m}</option>)}
                  </select>
                </FIELD>
                <FIELD label="Aset Target">
                  <input className="input" placeholder="cth. FW-JKT-02, VH-005" value={form.asset} onChange={e => setField('asset', e.target.value)} />
                </FIELD>
              </div>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                <FIELD label="Site / Lokasi">
                  <select className="select w-full" style={SELECT_STYLE} value={form.site} onChange={e => setField('site', e.target.value)}>
                    <option value="">— Pilih lokasi —</option>
                    {siteOptions.map(s => <option key={s}>{s}</option>)}
                  </select>
                </FIELD>
                <FIELD label={createMode === 'group' ? 'Grup / Tim (pemilik tiket)' : 'Grup / Tim (opsional)'} required={createMode === 'group'}>
                  <select className="select w-full" style={{ ...SELECT_STYLE, borderColor: triedSubmit && createMode === 'group' && !form.team ? 'var(--down)' : 'var(--border-base)' }}
                    value={form.team} onChange={e => setField('team', e.target.value)}>
                    <option value="">{createMode === 'group' ? '— Pilih tim —' : '— Tanpa tim —'}</option>
                    {teamOptions.map(g => (
                      <option key={g.name} value={g.name}>{'  '.repeat(g.depth)}{g.depth ? '└ ' : ''}{g.name}</option>
                    ))}
                  </select>
                </FIELD>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14, alignItems:'end' }}>
                {createMode === 'user' ? (
                  <FIELD label="Assignee (Teknisi)" required>
                    <select className="select w-full" style={{ ...SELECT_STYLE, borderColor: triedSubmit && form.assignee === '— Unassigned —' ? 'var(--down)' : 'var(--border-base)' }}
                      value={form.assignee} onChange={e => setField('assignee', e.target.value)}>
                      {assigneeOptions.map(a => <option key={a}>{a}</option>)}
                    </select>
                  </FIELD>
                ) : (
                  <FIELD label="Assignee">
                    <div className="input" style={{ display:'flex', alignItems:'center', gap:7, color:'var(--text-300)', cursor:'default' }}>
                      <UsersIcon size={13} style={{ color:'var(--cyan)' }}/>
                      Masuk antrian tim — diisi saat ada yang menerima
                    </div>
                  </FIELD>
                )}
                <div style={{ fontSize:11, color:'var(--text-300)', paddingBottom:9, lineHeight:1.5 }}>
                  {createMode === 'group'
                    ? <>Tiket ditugaskan ke <b>grup</b> dan masuk <b>Antrian Tim</b>. Nama pengambil tercatat saat tiket diterima (acknowledge), lalu lead dapat me-reassign ke anggota timnya.</>
                    : <>Tiket ditugaskan langsung ke <b>orang</b>. Isi Grup/Tim bila ingin tiket tetap punya tim pemilik saat assignee dikembalikan.</>}
                </div>
              </div>

              <FIELD label="Deskripsi / Checklist">
                <textarea className="textarea" maxLength={2000} style={{ minHeight:80, resize:'vertical', fontFamily:'inherit', lineHeight:1.6 }} placeholder="Detail pekerjaan, langkah, dampak..." value={form.desc} onChange={e => setField('desc', e.target.value)} />
                <div style={{ textAlign:'right', fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:4 }}>{form.desc.length}/2.000</div>
              </FIELD>

              <div style={{ padding:'10px 14px', borderRadius:6, marginTop:4, background: PRIORITY_MAP[form.priority].bg, border:`1px solid ${PRIORITY_MAP[form.priority].color}44`, display:'flex', alignItems:'center', gap:10 }}>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:11, fontWeight:700, color:PRIORITY_MAP[form.priority].color }}>{form.priority}</span>
                <span style={{ fontSize:11.5, color:'var(--text-300)' }}>
                  {form.priority === 'P0' && 'Eskalasi langsung ke on-call, notifikasi Telegram + email. SLA: 5 menit.'}
                  {form.priority === 'P1' && 'Notifikasi tim terkait. SLA acknowledge: 15 menit.'}
                  {form.priority === 'P2' && 'Masuk antrian normal tim. SLA: 60 menit.'}
                  {form.priority === 'P3' && 'Low priority, diproses sesuai kapasitas tim.'}
                </span>
              </div>
            </div>

            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" onClick={() => setShowCreate(false)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={handleCreate} disabled={busy && !submitted} style={{ minWidth:120, justifyContent:'center' }}>
                {submitted ? '✓ Tiket Dibuat' : 'Buat Tiket'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail slide-over */}
      {sel && (
        <div role="dialog" aria-modal="true" aria-label="Detail tiket" ref={detailRef} tabIndex={-1} style={{ position:'fixed', top:0, right:0, height:'100vh', width:500, background:'var(--bg-elevated)', borderLeft:'1px solid var(--border-base)', zIndex:80, display:'flex', flexDirection:'column', animation:'slideRight .25s ease' }}>
          {/* Header */}
          <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
            <div>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6, flexWrap:'wrap' }}>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{sel.id}</span>
                <span style={{ padding:'2px 7px', borderRadius:3, fontSize:10.5, fontWeight:700, background:PRIORITY_MAP[sel.priority].bg, color:PRIORITY_MAP[sel.priority].color, fontFamily:'var(--font-mono)' }}>{sel.priority}</span>
                <span className={`badge ${STATUS_MAP[sel.status]?.badge || ''}`}>{STAGE_LABEL[sel.status] || sel.status}</span>
                {sel.slabreach && sel.status !== 'Closed' && <span className="badge badge-critical">SLA BREACH</span>}
              </div>
              <h2 style={{ fontSize:13.5, fontWeight:600, color:'var(--text-100)', lineHeight:1.4, maxWidth:380 }}>{sel.title}</h2>
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:6 }}>
              {/* Edit hanya pada status Baru. Setelah tiket diterima tombolnya
                  HILANG, bukan dinonaktifkan. Di produksi juga tunduk permission
                  ticketing.edit + scope grup. */}
              {sel.status === 'New' && (
                <button className="btn btn-sm-outline" disabled={busy} onClick={openEditTicket}
                  title="Ubah data tiket" style={{ display:'flex', alignItems:'center', gap:5 }}>
                  <Pencil size={12}/> Edit
                </button>
              )}
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setSel(null)}>✕</button>
            </div>
          </div>

          {/* Stepper */}
          <div style={{ padding:'16px 20px 12px', borderBottom:'1px solid var(--border-dim)' }}>
            <Stepper status={sel.status} />
          </div>

          {/* Meta grid */}
          <div style={{ padding:'14px 20px', borderBottom:'1px solid var(--border-dim)', display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
            {[
              ['Jenis', WO_TYPE_LABEL[sel.wo_type] || sel.wo_type],
              ['Assignee', sel.assignee || 'Unassigned'],
              ['Aset', sel.asset || '—'],
              ['Modul', sel.module],
              ['Site', sel.site || '—'],
              ['Sumber', sourceLabel(sel)],
              ...(sel.scheduled_date ? [['Jadwal', sel.scheduled_date]] : []),
            ].map(([l,v]) => (
              <div key={l} style={{ background:'var(--bg-overlay)', borderRadius:5, padding:'7px 10px' }}>
                <div style={{ fontSize:10, color:'var(--text-300)', marginBottom:2 }}>{l}</div>
                <div style={{ fontSize:12, fontFamily:'var(--font-mono)', color:'var(--text-100)', fontWeight:500 }}>{v}</div>
              </div>
            ))}
          </div>

          {/* Alert sumber (ESTHINK): kondisi alert terbaca tanpa membuka Inbox */}
          {esthinkAlertOf(sel) && (() => {
            const a = esthinkAlertOf(sel)
            return (
              <div style={{ padding:'14px 20px', borderBottom:'1px solid var(--border-dim)' }}>
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:8 }}>
                  <div style={{ fontSize:10.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.04em' }}>Alert sumber</div>
                  <button className="btn btn-sm-outline" onClick={() => onNavigate?.('esthink-alerts', { alertId: a.id })}>{a.id}</button>
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                  {[['Status alert', { open:'Open', acknowledged:'Acknowledged', resolved:'Resolved' }[a.status] || a.status],
                    ['Severity', a.severity.charAt(0).toUpperCase() + a.severity.slice(1)],
                    ['Nilai terakhir', a.current], ['Outlet · Zona', `${a.outlet} · ${a.zone}`]].map(([l, v]) => (
                    <div key={l} style={{ background:'var(--bg-overlay)', borderRadius:5, padding:'7px 10px' }}>
                      <div style={{ fontSize:10, color:'var(--text-300)', marginBottom:2 }}>{l}</div>
                      <div style={{ fontSize:12, color:'var(--text-100)', fontWeight:500 }}>{v}</div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })()}

          {/* Description */}
          <div style={{ padding:'14px 20px', borderBottom:'1px solid var(--border-dim)' }}>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:6, textTransform:'uppercase', letterSpacing:'.04em' }}>Deskripsi</div>
            <div style={{ fontSize:12.5, color:'var(--text-200)', lineHeight:1.6, whiteSpace:'pre-line' }}>{sel.desc}</div>
          </div>

          {/* Evidence */}
          <div style={{ padding:'14px 20px', borderBottom:'1px solid var(--border-dim)' }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:8 }}>
              <div style={{ fontSize:10.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.04em' }}>Evidence ({evidence.length})</div>
              {sel.status !== 'Closed' && (
                <>
                  <input className="input" ref={fileRef} type="file" accept="image/*" onChange={handleEvidencePick} style={{ display:'none' }}/>
                  <button className="btn btn-sm-outline" disabled={busy} onClick={() => fileRef.current?.click()} style={{ display:'flex', alignItems:'center', gap:5 }}>
                    <Camera size={12}/> Unggah Foto
                  </button>
                </>
              )}
            </div>
            {evidence.length === 0
              ? <div style={{ fontSize:11.5, color:'var(--text-300)', fontStyle:'italic' }}>Belum ada evidence. Wajib diunggah sebelum tiket diselesaikan.</div>
              : <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                  {evidence.map((ev, i) => (
                    <div key={i} title={ev.action} style={{ width:66, height:66, borderRadius:6, overflow:'hidden', border:'1px solid var(--border-base)', background:'var(--bg-overlay)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                      {ev.img
                        ? <img src={ev.img} alt={ev.action} style={{ width:'100%', height:'100%', objectFit:'cover' }}/>
                        : <Camera size={20} style={{ color:'var(--text-300)' }}/>}
                    </div>
                  ))}
                </div>}
          </div>

          {/* Timeline */}
          <div style={{ flex:1, overflowY:'auto', padding:'14px 20px' }}>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:12, textTransform:'uppercase', letterSpacing:'.04em' }}>Timeline</div>
            {timeline.map((ev, i) => (
              <div key={i} style={{ display:'flex', gap:12, marginBottom:14, position:'relative' }}>
                {i < timeline.length - 1 && <div style={{ position:'absolute', left:5, top:14, width:1, height:'calc(100% + 4px)', background:'var(--border-dim)' }}/>}
                {/* Warna dot per jenis event. 'field' = perubahan data yang
                    dicatat sistem → biru, sekelompok dengan reassign & evidence. */}
                <div style={{ width:11, height:11, borderRadius:'50%', flexShrink:0, marginTop:3, background: ev.type==='alert' ? 'var(--down)' : ev.type==='approval' ? 'var(--up)' : ev.type==='evidence' ? 'var(--warn)' : ev.type==='comment' ? '#7C3AED' : ev.type==='field' ? 'var(--info)' : 'var(--cyan)', border:'2px solid var(--bg-elevated)' }}/>
                <div>
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:2 }}>
                    <span style={{ fontFamily:'var(--font-mono)', fontSize:10, color:'var(--text-300)' }}>{ev.ts} WIB</span>
                    <span style={{ fontSize:11, fontWeight:600, color:'var(--text-200)' }}>{ev.actor}</span>
                  </div>
                  <div style={{ fontSize:12, color:'var(--text-200)', lineHeight:1.5 }}>{ev.action}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div style={{ padding:'12px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', flexDirection:'column', gap:10 }}>
            {/* Kepemilikan: satu tiket = satu pemilik (orang ATAU grup). */}
            <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap', fontSize:11.5 }}>
              <span style={{ color:'var(--text-300)' }}>Pemilik:</span>
              {(() => {
                const o = ownerOf(sel)
                if (!o) return <span style={{ color:'var(--text-300)', fontStyle:'italic' }}>belum ditugaskan</span>
                return o.kind === 'group'
                  ? <span className="badge badge-cyan" style={{ display:'inline-flex', alignItems:'center', gap:4 }}><UsersIcon size={10}/> antrian {o.name}</span>
                  : <span style={{ color:'var(--text-100)', fontWeight:500 }}>{o.name}</span>
              })()}
              {sel.assignee && sel.team && (
                <span style={{ color:'var(--text-300)' }}>· dari tim {sel.team}</span>
              )}
            </div>

            {['New','Acknowledged','In Progress'].includes(sel.status) && (
              <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                <button className="btn btn-sm-outline" disabled={busy}
                  onClick={() => { setReassignTo(''); setReassignOpen(true) }}
                  style={{ display:'flex', alignItems:'center', gap:5 }}>
                  <RotateCcw size={13}/> Reassign
                </button>
              </div>
            )}
            {['New','Acknowledged','In Progress'].includes(sel.status) && (
              <div style={{ fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>
                Penugasan hanya melalui <b>Reassign</b>, dan selalu ke perorangan. Pilih
                <b> — Unassigned —</b> sebagai petugas pengganti untuk mengembalikan tiket ke antrian {sel.team || 'timnya'}.
              </div>
            )}

            {sel.status !== 'Closed' && (
              <div style={{ display:'flex', gap:8 }}>
                <input className="input" aria-label="Tambah komentar" style={{ flex:1 }} placeholder="Tambah komentar..." value={comment} disabled={busy} onChange={e => setComment(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleComment() }}/>
                <button className="btn btn-sm-outline" disabled={busy || !comment.trim()} onClick={handleComment}>Kirim</button>
              </div>
            )}

            {sel.status === 'Pending Approval' && esthinkAlertOf(sel) && esthinkAlertOf(sel).status !== 'resolved' && (
              <div style={{ background:'var(--warn-dim)', border:'1px solid var(--warn)', borderRadius:6, padding:'8px 11px', fontSize:12, color:'var(--text-100)' }}>
                Alert {esthinkAlertOf(sel).id} masih terbuka
              </div>
            )}

            {/* Lifecycle actions */}
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              {sel.status === 'New' && (
                <button className="btn btn-sm-primary" disabled={busy} onClick={() => handleAcknowledge(sel)}>Terima Tiket</button>
              )}
              {sel.status === 'Acknowledged' && <>
                <button className="btn btn-sm-primary" disabled={busy} onClick={() => changeStatus('In Progress')}>Mulai Kerjakan</button>
              </>}
              {sel.status === 'In Progress' && <>
                <button className="btn btn-sm-primary" disabled={busy || !hasEvidence} title={hasEvidence ? '' : 'Unggah evidence dulu'} onClick={() => changeStatus('Pending Approval', 'Pekerjaan selesai — menunggu persetujuan supervisor')}>
                  Selesai → Approval
                </button>
                {!hasEvidence && <span style={{ fontSize:10.5, color:'var(--warn)', alignSelf:'center' }}>Unggah evidence untuk melanjutkan</span>}
              </>}
              {sel.status === 'Pending Approval' && (
                isSupervisor ? <>
                  <button className="btn btn-sm-primary" disabled={busy} onClick={approve} style={{ display:'flex', alignItems:'center', gap:5 }}><ShieldCheck size={13}/> Setujui & Tutup</button>
                  <button className="btn btn-sm-outline" disabled={busy} onClick={reject} style={{ display:'flex', alignItems:'center', gap:5 }}><RotateCcw size={12}/> Tolak</button>
                </> : <span style={{ fontSize:11.5, color:'var(--text-300)', display:'flex', alignItems:'center', gap:6 }}><ShieldCheck size={13}/> Menunggu persetujuan supervisor</span>
              )}
              {sel.status === 'Closed' && (
                <span style={{ fontSize:11.5, color:'var(--up)', display:'flex', alignItems:'center', gap:6 }}><Check size={14}/> Tiket selesai & disetujui</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Edit Tiket ────────────────────────────────────────────────
          Hanya muncul pada status Baru. Penugasan (assignee) TIDAK ada di sini
          — itu urusan Reassign. Tim ikut editable hanya bila tiket masih milik
          grup, supaya tiket yang salah tim punya jalan koreksi. */}
      {editOpen && sel && editForm && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:95, display:'flex', alignItems:'center', justifyContent:'center' }}
          onClick={e => { if (e.target === e.currentTarget) closeEdit() }}>
          <div role="dialog" aria-modal="true" aria-label="Edit tiket"
            style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:520, maxWidth:'96vw', maxHeight:'92vh', display:'flex', flexDirection:'column', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div>
                <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>Edit Tiket</h2>
                <div style={{ fontSize:11, color:'var(--text-300)', marginTop:2, fontFamily:'var(--font-mono)' }}>{sel.id}</div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={closeEdit}><X size={14}/></button>
            </div>

            <div style={{ padding:20, overflowY:'auto', flex:1 }}>
              <FIELD label="Judul Tiket" required>
                <input className="input" maxLength={120} value={editForm.title}
                  onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))}/>
              </FIELD>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                <FIELD label="Jenis Kegiatan" required>
                  <select className="select w-full" style={SELECT_STYLE} value={editForm.wo_type} onChange={e => setEditForm(f => ({ ...f, wo_type: e.target.value }))}>
                    {WO_TYPES.map(w => <option key={w} value={w}>{WO_TYPE_LABEL[w]}</option>)}
                  </select>
                </FIELD>
                <FIELD label="Prioritas" required>
                  <select className="select w-full" style={SELECT_STYLE} value={editForm.priority} onChange={e => setEditForm(f => ({ ...f, priority: e.target.value }))}>
                    {['P0','P1','P2','P3'].map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </FIELD>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                <FIELD label="Modul" required>
                  <select className="select w-full" style={SELECT_STYLE} value={editForm.module} onChange={e => setEditForm(f => ({ ...f, module: e.target.value }))}>
                    {MODULES.map(m => <option key={m}>{m}</option>)}
                  </select>
                </FIELD>
                <FIELD label="Aset Target">
                  <input className="input" value={editForm.asset} onChange={e => setEditForm(f => ({ ...f, asset: e.target.value }))}/>
                </FIELD>
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                <FIELD label="Site / Lokasi">
                  <select className="select w-full" style={SELECT_STYLE} value={editForm.site} onChange={e => setEditForm(f => ({ ...f, site: e.target.value }))}>
                    <option value="">— Pilih lokasi —</option>
                    {siteOptions.map(s => <option key={s}>{s}</option>)}
                  </select>
                </FIELD>
                {/* Penugasan read-only. Jenis penugasan terkunci sejak tiket
                    dibuat — perpindahannya hanya lewat Reassign. */}
                <FIELD label="Penugasan">
                  <div className="input" style={{ color:'var(--text-300)', cursor:'default', display:'flex', alignItems:'center', gap:6, overflow:'hidden', whiteSpace:'nowrap', textOverflow:'ellipsis' }}>
                    {sel.assignee
                      ? sel.assignee
                      : <><UsersIcon size={12} style={{ color:'var(--cyan)', flexShrink:0 }}/>{sel.team || 'Belum ditugaskan'}</>}
                  </div>
                </FIELD>
              </div>
              <FIELD label="Deskripsi / Checklist">
                <textarea className="textarea" maxLength={2000} style={{ minHeight:80, resize:'vertical', fontFamily:'inherit', lineHeight:1.6 }}
                  value={editForm.description} onChange={e => setEditForm(f => ({ ...f, description: e.target.value }))}/>
                <div style={{ textAlign:'right', fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:4 }}>{(editForm.description || '').length}/2.000</div>
              </FIELD>

              <div style={{ fontSize:10.5, color:'var(--text-300)', lineHeight:1.6, background:'var(--bg-overlay)', padding:'9px 12px', borderRadius:6 }}>
                Penugasan tidak diubah dari sini. Jenis penugasan terkunci setelah tiket dibuat —
                perpindahan dari tim ke perorangan hanya lewat <b>Reassign</b>.
                Mengubah <b>Prioritas</b> menghitung ulang SLA due; waktu mulai tetap dari tiket dibuat.
                Setiap perubahan tercatat di timeline beserta nilai lama dan barunya.
              </div>
              {editErr && (
                <div style={{ marginTop:10, fontSize:11.5, color:'var(--down)', background:'var(--down-dim)', border:'1px solid var(--down)', borderRadius:6, padding:'8px 11px' }}>{editErr}</div>
              )}
            </div>

            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8 }}>
              <button className="btn btn-sm-outline" disabled={busy} onClick={closeEdit}>Batal</button>
              <button className="btn btn-sm-primary" disabled={busy || !editDirty} onClick={handleEditSave} style={{ minWidth:110, justifyContent:'center' }}>
                {busy ? 'Menyimpan…' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reassign — satu-satunya aksi penugasan, selalu ke perorangan. */}
      {reassignOpen && sel && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:95, display:'flex', alignItems:'center', justifyContent:'center' }}
          onClick={e => { if (e.target === e.currentTarget) setReassignOpen(false) }}>
          <div role="dialog" aria-modal="true" aria-label="Reassign tiket"
            style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:12, width:440, maxWidth:'94vw', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'18px 22px 6px', display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
              <div>
                <h2 style={{ fontSize:19, fontWeight:700, color:'var(--text-100)' }}>Reassign</h2>
                <div style={{ fontSize:12, color:'var(--text-300)', marginTop:2 }}>Pindahkan tiket ke petugas lain</div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setReassignOpen(false)}><X size={14}/></button>
            </div>

            <div style={{ padding:'12px 22px 18px' }}>
              <FIELD label="Petugas awal">
                <input className="input" readOnly value={sel.assignee || `— Unassigned — (antrian ${sel.team || 'tim'})`}
                  style={{ color:'var(--text-300)', cursor:'default' }}/>
              </FIELD>
              <FIELD label="Petugas pengganti" required>
                <select className="select w-full" style={SELECT_STYLE} value={reassignTo} onChange={e => setReassignTo(e.target.value)}>
                  <option value="">— Pilih petugas —</option>
                  {assigneeOptions
                    .filter(a => a !== sel.assignee && !(a === '— Unassigned —' && !sel.assignee))
                    .map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </FIELD>
              <div style={{ fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>
                Memilih <b>— Unassigned —</b> mengembalikan tiket ke antrian {sel.team || 'timnya'}.
                Perubahan dicatat di timeline.
              </div>
            </div>

            <div style={{ padding:'12px 22px 18px', display:'flex', gap:10, borderTop:'1px solid var(--border-dim)' }}>
              <button className="btn btn-sm-outline" style={{ flex:1, justifyContent:'center' }}
                disabled={busy} onClick={() => setReassignOpen(false)}>Batal</button>
              <button className="btn btn-sm-primary" style={{ flex:1, justifyContent:'center', display:'flex', alignItems:'center', gap:6 }}
                disabled={busy || !reassignTo}
                onClick={async () => { await handleReassign(reassignTo); setReassignOpen(false) }}>
                <Check size={14}/> Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
