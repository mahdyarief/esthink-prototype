import { useState, useEffect, useMemo, useId, useRef, cloneElement } from 'react'
import {
  Download, RefreshCw, FileText, Calendar, X, CheckCircle2, Search,
  AlertTriangle, Play, MoreVertical, Pencil, Trash2, Loader2, RotateCcw,
} from 'lucide-react'
import {
  Reports as ReportsApi, ReportSchedules, Sites, Users as UsersApi, AuditLogs, nextCode,
} from '../lib/api'
import { fmtDateTime } from '../lib/format'
import { downloadCSV } from '../lib/csv'
import { useFocusTrap } from '../lib/a11y'
import {
  FREKUENSI, HARI, JAM, TANGGAL, RETENSI_HARI, VERSI_TEMPLATE,
  jadwalLabel, templateById, templatesUntuk, modulUntuk, bolehTemplate,
  iso, labelRentang, labelPosisi, periodeJadwalTeks, rentangJadwal, jalanBerikutnya,
  ambilBaris, tulisBerkas, namaBerkas, unduhBlob,
} from '../lib/reportTemplates'

// Acuan: docs/PRD_Reports.md v2.0.
//
// Halaman ini memegang tiga objek yang tidak boleh dicampur:
//   Laporan (template) — dipilih di dialog, nama & kolomnya baku
//   Berkas             — tab Riwayat: satu kali pembuatan, beserta parameternya
//   Jadwal             — tab Terjadwal: aturan yang membuat berkas berulang
//
// Pembuatan berkas di produk berjalan di worker server (PRD 10). Di prototype
// ia berjalan di browser dengan jeda singkat, tetapi alurnya sama: baris
// Diproses lebih dulu, lalu Siap/Gagal, dan berkasnya DISIMPAN — unduhan
// berikutnya memakai simpanan itu, bukan dihitung ulang dari data terbaru.

const STATUS_BADGE = {
  ready:      <span className="badge badge-up">Siap</span>,
  generating: <span className="badge badge-warn">Diproses</span>,
  failed:     <span className="badge badge-critical">Gagal</span>,
  expired:    <span className="badge badge-unknown">Kedaluwarsa</span>,
}

const INPUT_STYLE = {
  width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)',
  borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5,
  color:'var(--text-100)', outline:'none', boxSizing:'border-box',
}
const SELECT_STYLE = { cursor:'pointer' }
const FILTER_STYLE = { cursor:'pointer', width:'auto', padding:'6px 10px', fontSize:12 }
const MONO = { fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }

const Field = ({ label, hint, error, children }) => {
  const id = useId()
  return (
    <div style={{ marginBottom:14 }}>
      <label htmlFor={id} style={{ display:'block', fontSize:11, color:'var(--text-300)', marginBottom:5, letterSpacing:'.03em' }}>{label}</label>
      {cloneElement(children, { id })}
      {error
        ? <div style={{ fontSize:10.5, color:'var(--down)', marginTop:4 }}>{error}</div>
        : hint && <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4 }}>{hint}</div>}
    </div>
  )
}

const PER_HALAMAN = 10
// Maksimal berkas Diproses sekaligus per pengguna (PRD 7.7).
const MAKS_DIPROSES = 3
const MAKS_PENERIMA = 20
// Berkas yang macet Diproses lebih lama dari ini ditandai Gagal (PRD 10).
const MACET_MENIT = 15
const JEDA_PROSES_MS = 1200

const scopeLabel = s => (!s || s === 'all' ? 'Semua site' : s)
const hariIni = () => iso(new Date())
const tambahHari = (d, n) => new Date(new Date(d).getTime() + n * 86400000)
const ukuran = (b) => b == null ? '—' : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`

/** Status tampil: berkas Siap yang lewat masa simpan menjadi Kedaluwarsa. */
const statusOf = (r, now = new Date()) =>
  r.status === 'ready' && r.expires_at && new Date(r.expires_at) < now ? 'expired' : r.status

const PINTASAN = [
  { label: 'Hari ini', hitung: () => [hariIni(), hariIni()] },
  { label: '7 hari terakhir', hitung: () => [iso(tambahHari(new Date(), -6)), hariIni()] },
  { label: '30 hari terakhir', hitung: () => [iso(tambahHari(new Date(), -29)), hariIni()] },
  { label: 'Bulan ini', hitung: () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth(), 1)), hariIni()] } },
  { label: 'Bulan lalu', hitung: () => { const n = new Date()
      return [iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), iso(new Date(n.getFullYear(), n.getMonth(), 0))] } },
]

// Akses modul per peran pengguna — dipakai memeriksa penerima jadwal. Di
// produk ini dibaca dari permission pengguna; prototype belum menyimpan
// permission per pengguna, jadi diturunkan dari perannya. null = semua modul.
const MENU_PERAN = {
  'Super Admin': null,
  'NOC Operator': ['it', 'ticketing'],
  'Network Admin': ['it', 'ticketing', 'audit'],
  'Fleet Operator': ['fleet', 'ticketing'],
  'CFO Viewer': ['it', 'fleet'],
  'Viewer': ['it', 'fleet', 'ticketing'],
}
/** Alasan seorang pengguna tidak bisa menerima laporan ini; null = boleh. */
function alasanTolakPenerima(u, t) {
  if (!u) return 'tidak ditemukan'
  if (u.status && u.status !== 'active') return 'nonaktif'
  if (!u.email) return 'tanpa e-mail'
  const m = MENU_PERAN[u.role]
  if (m && t && !m.includes(t.menu)) return `tidak punya akses ${t.module}`
  return null
}

// Izin per aksi resource `reports` (PRD 3). Prototype belum menyimpan izin per
// aksi, jadi semua terbuka; tombol sudah dibungkus supaya tinggal disambung.
const izinReports = (user) => ({ export: true, create: true, edit: true, delete: true, ...(user?.permissions?.reports || {}) })

// Snapshot baris per berkas — pengganti object storage di prototype.
const ARSIP = new Map()

export default function Reports({ tenantId, tenantName, user, allowed }) {
  const izin = izinReports(user)
  const [tab, setTab]         = useState('history')
  const [reports, setReports] = useState(null)
  const [schedules, setSchedules] = useState([])
  const [sites, setSites]     = useState([])
  const [users, setUsers]     = useState([])
  const [err, setErr]         = useState(null)
  const [modul, setModul]     = useState('all')
  const [cari, setCari]       = useState('')
  const [cariAktif, setCariAktif] = useState('')
  const [sumber, setSumber]   = useState('all')
  const [statusF, setStatusF] = useState('all')
  const [halaman, setHalaman] = useState(1)
  const [busy, setBusy]       = useState(false)
  const [downloadingId, setDownloadingId] = useState(null)
  const [modal, setModal]     = useState(null)   // { mode:'generate'|'schedule'|'edit', schedule? }
  const [form, setForm]       = useState(null)
  const [formErr, setFormErr] = useState({})
  const [hapus, setHapus]     = useState(null)   // jadwal yang akan dihapus
  const [menuId, setMenuId]   = useState(null)   // menu titik tiga yang terbuka
  const [sorot, setSorot]     = useState(null)   // kode berkas yang disorot dari toast
  const [toasts, setToasts]   = useState([])
  const modalRef = useFocusTrap(Boolean(modal))
  const hapusRef = useFocusTrap(Boolean(hapus))
  const alive = useRef(true)
  // Dihidupkan lagi di badan effect: StrictMode me-mount ulang komponen, dan
  // tanpa ini penanda tetap false sehingga hasil muat tidak pernah dipakai.
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const tpls = useMemo(() => templatesUntuk(allowed), [allowed])
  const moduls = useMemo(() => modulUntuk(allowed), [allowed])
  const userAktifNama = user?.name || '—'

  const toast = (t) => {
    const id = Math.random().toString(36).slice(2)
    setToasts(x => [...x, { id, ...t }])
    setTimeout(() => setToasts(x => x.filter(y => y.id !== id)), 7000)
  }
  const audit = (action, object_id, detail) =>
    AuditLogs.create(tenantId, { action, object_id, detail, ts: new Date().toISOString(), actor_user: userAktifNama })
      .catch(() => {})

  const load = () => {
    if (!tenantId) return Promise.resolve()
    return Promise.all([ReportsApi.list(tenantId), ReportSchedules.list(tenantId),
                 Sites.list(tenantId), UsersApi.list(tenantId)])
      .then(async ([r, s, st, u]) => {
        // Pembersih berkala (PRD 10): Diproses terlalu lama = macet, bukan sibuk.
        const batas = Date.now() - MACET_MENIT * 60000
        const macet = r.filter(x => x.status === 'generating' && x.requested_at && new Date(x.requested_at).getTime() < batas)
        for (const x of macet) {
          await ReportsApi.update(x.id, { status: 'failed', error: 'Proses terhenti tanpa hasil' })
          Object.assign(x, { status: 'failed', error: 'Proses terhenti tanpa hasil' })
        }
        if (!alive.current) return
        setReports(r); setSchedules(s); setSites(st); setUsers(u)
      })
      .catch(e => setErr(e.message))
  }
  useEffect(() => { setReports(null); setErr(null); load() }, [tenantId])

  // Pencarian dijalankan setelah pengguna berhenti mengetik 300 ms.
  useEffect(() => { const h = setTimeout(() => setCariAktif(cari), 300); return () => clearTimeout(h) }, [cari])
  useEffect(() => { setHalaman(1) }, [cariAktif, modul, sumber, statusF])

  useEffect(() => {
    if (!modal && !hapus && !menuId) return
    const h = e => {
      if (e.key !== 'Escape' || busy) return
      if (menuId) setMenuId(null); else if (hapus) setHapus(null); else setModal(null)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [modal, hapus, menuId, busy])

  // ── Turunan ──────────────────────────────────────────────────────────────
  // Berkas dari modul yang tidak lagi bisa dibuka pengguna tidak tampil sama
  // sekali — termasuk di kartu.
  const rows = useMemo(() => (reports ?? []).filter(r => bolehTemplate(allowed, templateById(r.template))), [reports, allowed])
  const jadwalTerlihat = useMemo(() => schedules.filter(s => bolehTemplate(allowed, templateById(s.template))), [schedules, allowed])
  const diModul = (x) => modul === 'all' || x.module === modul

  const riwayat = useMemo(() => {
    const q = cariAktif.trim().toLowerCase()
    return rows
      .filter(diModul)
      .filter(r => sumber === 'all' || r.source === sumber)
      .filter(r => statusF === 'all' || statusOf(r) === statusF)
      .filter(r => !q || [r.code, r.name, r.template, r.period, r.created_by, r.schedule_code, scopeLabel(r.scope)]
        .some(v => String(v || '').toLowerCase().includes(q)))
      // Diproses selalu di atas — belum punya waktu selesai, jadi tidak bisa
      // diurut bersama yang lain. Sisanya terbaru dulu.
      .sort((a, b) => (b.status === 'generating') - (a.status === 'generating')
        || String(b.generated_at || b.requested_at).localeCompare(String(a.generated_at || a.requested_at)))
  }, [rows, modul, sumber, statusF, cariAktif])
  const jmlHalaman = Math.max(1, Math.ceil(riwayat.length / PER_HALAMAN))
  const tampil = riwayat.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN)
  const jadwal = useMemo(() => jadwalTerlihat.filter(diModul), [jadwalTerlihat, modul])

  // Kartu mengikuti filter Modul saja (PRD 7.1).
  const kartu = useMemo(() => {
    const r = rows.filter(diModul)
    const sebulan = Date.now() - 30 * 86400000
    return {
      siap: r.filter(x => statusOf(x) === 'ready').length,
      proses: r.filter(x => x.status === 'generating').length,
      gagal: r.filter(x => x.status === 'failed' && new Date(x.generated_at || x.requested_at).getTime() >= sebulan).length,
      jadwal: jadwalTerlihat.filter(diModul).filter(s => s.active).length,
    }
  }, [rows, jadwalTerlihat, modul])

  const filterAktif = cari || modul !== 'all' || sumber !== 'all' || statusF !== 'all'
  const resetFilter = () => { setCari(''); setCariAktif(''); setModul('all'); setSumber('all'); setStatusF('all') }

  // ── Dialog ───────────────────────────────────────────────────────────────
  const bawaanForm = (t) => {
    const n = new Date()
    return {
      templateId: t.id, scope: 'all',
      dari: iso(new Date(n.getFullYear(), n.getMonth(), 1)), sampai: hariIni(),
      format: t.formats[0],
      freq: t.periodeBawaan || 'Bulanan', jam: '04:00', hari: 'Senin', tanggal: '1',
      penerima: [],
    }
  }
  const openModal = (mode, preset = null) => {
    if (!tpls.length) return
    setFormErr({}); setMenuId(null)
    if (mode === 'edit' && preset) {
      setForm({
        templateId: preset.template, scope: preset.scope || 'all', format: preset.format,
        freq: preset.freq, jam: preset.jam, hari: preset.hari || 'Senin', tanggal: preset.tanggal || '1',
        penerima: [...(preset.recipient_codes || [])], dari: '', sampai: '',
      })
      setModal({ mode, schedule: preset })
      return
    }
    // Buat Ulang dari berkas kedaluwarsa: parameter yang sama.
    if (mode === 'generate' && preset) {
      const t = templateById(preset.template)
      setForm({ ...bawaanForm(t), scope: preset.scope || 'all', format: preset.format,
        dari: preset.period_from || bawaanForm(t).dari, sampai: preset.period_to || hariIni() })
      setModal({ mode })
      return
    }
    setForm(bawaanForm(tpls[0]))
    setModal({ mode })
  }

  // Ganti laporan: Format ikut laporan baru; lingkup, rentang, dan penerima
  // dipertahankan bila masih berlaku.
  const gantiTemplate = (id) => {
    const t = templateById(id)
    if (!t) return
    setForm(f => ({ ...f, templateId: t.id, format: t.formats.includes(f.format) ? f.format : t.formats[0],
      scope: t.lingkup === false ? 'all' : f.scope,
      penerima: f.penerima.filter(c => !alasanTolakPenerima(users.find(u => u.code === c), t)) }))
    setFormErr({})
  }
  const setField = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const tplSel = useMemo(() => (form ? templateById(form.templateId) : null), [form])

  const togglePenerima = (code) => setForm(f => ({
    ...f, penerima: f.penerima.includes(code) ? f.penerima.filter(x => x !== code) : [...f.penerima, code],
  }))
  const belumDipilih = useMemo(() => users.filter(u => !form?.penerima?.includes(u.code)), [users, form])
  const namaPengguna = (code) => users.find(u => u.code === code)?.name || code

  // ── Pembuatan berkas ─────────────────────────────────────────────────────
  // Sumber kebenaran "Diproses" adalah baris di basis data, sama seperti di
  // produk; snapshot baris disimpan di ARSIP begitu selesai.
  const buatBerkas = async ({ t, scope, dari, sampai, format, source = 'manual', schedule = null, retryOf = null }) => {
    const punyaSaya = (reports ?? []).filter(r => r.status === 'generating' && r.created_by === userAktifNama && r.source === 'manual')
    if (source === 'manual' && punyaSaya.length >= MAKS_DIPROSES) {
      toast({ jenis: 'gagal', teks: `Anda masih punya ${MAKS_DIPROSES} laporan yang sedang dibuat. Tunggu salah satunya selesai.` })
      return null
    }
    const code = await nextCode(tenantId, 'reports', 'RPT', 4)
    const posisi = t.jenis === 'posisi'
    const now = new Date()
    const base = {
      code, template: t.id, template_version: VERSI_TEMPLATE, name: t.name, module: t.module,
      period_kind: posisi ? 'position' : 'range',
      period_from: posisi ? null : dari, period_to: posisi ? null : sampai,
      period: posisi ? '—' : labelRentang(dari, sampai),
      scope: t.lingkup === false ? null : scope, format,
      status: 'generating', error: null, row_count: null, size_bytes: null,
      source, schedule_code: schedule?.code || null, retry_of: retryOf,
      created_by: source === 'schedule' ? 'system' : userAktifNama,
      requested_at: now.toISOString(), generated_at: null, expires_at: null, as_of: null,
    }
    const created = await ReportsApi.create(tenantId, base)
    const row = { ...base, ...(created || {}) }
    await load()
    audit(retryOf ? 'report.retry' : 'report.generate', code,
      `${t.id} · ${scopeLabel(scope)} · ${posisi ? 'posisi' : base.period}${schedule ? ` · jadwal ${schedule.code}` : ''}`)

    await new Promise(res => setTimeout(res, JEDA_PROSES_MS))
    const asOf = new Date()
    let patch
    try {
      const data = await ambilBaris(t, { tenantId, scope: t.lingkup === false ? 'all' : scope, dari, sampai, asOf, allowed })
      const selesai = new Date()
      const rec = { ...row, status: 'ready', row_count: data.length, as_of: asOf.toISOString(),
        period: posisi ? labelPosisi(asOf) : base.period, generated_at: selesai.toISOString() }
      const blob = tulisBerkas(t, rec, data, { tenantName, label: rec.period })
      ARSIP.set(`${tenantId}:${code}`, { rows: data, rec })
      patch = { status: 'ready', row_count: data.length, size_bytes: blob.size, as_of: rec.as_of, period: rec.period,
        generated_at: rec.generated_at, expires_at: tambahHari(selesai, RETENSI_HARI).toISOString() }
    } catch (e) {
      patch = { status: 'failed', error: e.message || 'Pembuatan gagal', generated_at: new Date().toISOString() }
    }
    if (row.id) await ReportsApi.update(row.id, patch)
    if (schedule) {
      const gagal = patch.status === 'failed'
      await ReportSchedules.update(schedule.id, {
        last_run: new Date().toISOString(), last_status: patch.status, last_report_code: code,
        consecutive_failures: gagal ? (schedule.consecutive_failures || 0) + 1 : 0,
      })
    }
    if (!alive.current) return null
    await load()
    const final = { ...row, ...patch }
    if (patch.status === 'ready') {
      toast({ jenis: 'ok', teks: `${code} ${t.name} siap${patch.row_count === 0 ? ' · 0 baris' : ''}.`,
        aksi: { label: 'Unduh', jalan: () => unduh(final) } })
    } else {
      toast({ jenis: 'gagal', teks: `${code} gagal dibuat.`,
        aksi: { label: 'Lihat', jalan: () => { setTab('history'); setStatusF('failed'); setSorot(code) } } })
    }
    return final
  }

  // Unduh SELALU dari simpanan. Berkas contoh (seed) belum punya simpanan:
  // simpanannya dibuat sekali dari parameternya, lalu dipakai seterusnya.
  const unduh = async (r) => {
    const t = templateById(r.template)
    if (!t || downloadingId) return
    setDownloadingId(r.code)
    try {
      const kunci = `${tenantId}:${r.code}`
      let arsip = ARSIP.get(kunci)
      if (!arsip) {
        const asOf = r.as_of ? new Date(r.as_of) : new Date()
        const data = await ambilBaris(t, { tenantId, scope: r.scope || 'all', dari: r.period_from, sampai: r.period_to, asOf, allowed })
        arsip = { rows: data, rec: r }
        ARSIP.set(kunci, arsip)
      }
      const rec = { ...arsip.rec, ...r, row_count: arsip.rows.length }
      unduhBlob(tulisBerkas(t, rec, arsip.rows, { tenantName, label: r.period }), namaBerkas(rec))
      audit('report.download', r.code, `${t.id} · ${r.format}`)
    } catch (e) { setErr(e.message) } finally { setDownloadingId(null) }
  }

  // Coba Lagi = berkas BARU dengan parameter sama; yang gagal tetap tercatat.
  const cobaLagi = async (r) => {
    const t = templateById(r.template)
    if (!t) return
    await buatBerkas({ t, scope: r.scope || 'all', dari: r.period_from, sampai: r.period_to, format: r.format, retryOf: r.code })
  }

  // ── Validasi & simpan dialog ─────────────────────────────────────────────
  const submit = async () => {
    if (busy || !modal || !form || !tplSel) return
    const t = tplSel
    const e = {}
    if (modal.mode === 'generate' && t.jenis === 'periode') {
      if (!form.dari || !form.sampai) e.tanggal = 'Tanggal mulai dan akhir wajib diisi'
      else if (form.dari > form.sampai) e.tanggal = 'Tanggal mulai melewati tanggal akhir'
      else if (form.sampai > hariIni()) e.tanggal = 'Tanggal akhir melewati hari ini. Datanya belum ada.'
      else if ((new Date(form.sampai) - new Date(form.dari)) / 86400000 + 1 > t.maxHari)
        e.tanggal = `Rentang maksimal ${t.maxHari} hari untuk laporan ini. Pecah menjadi beberapa laporan.`
    }
    if (modal.mode !== 'generate') {
      if (!form.penerima.length) e.penerima = 'Pilih minimal satu penerima. Jadwal tanpa penerima tidak mengirim apa pun.'
      else if (form.penerima.length > MAKS_PENERIMA) e.penerima = `Maksimal ${MAKS_PENERIMA} penerima per jadwal.`
      const kembar = schedules.find(s => s.id !== modal.schedule?.id && s.template === t.id
        && (s.scope || 'all') === form.scope && s.format === form.format && s.freq === form.freq && s.jam === form.jam
        && (form.freq !== 'Mingguan' || s.hari === form.hari) && (form.freq !== 'Bulanan' || s.tanggal === form.tanggal))
      if (kembar) e.umum = `Jadwal yang sama sudah ada: ${kembar.code}.`
    }
    setFormErr(e)
    if (Object.keys(e).length) return

    if (modal.mode === 'generate') {
      setModal(null)
      toast({ jenis: 'info', teks: 'Laporan sedang dibuat. Anda akan diberi tahu saat siap.' })
      setTab('history')
      try { await buatBerkas({ t, scope: form.scope, dari: form.dari, sampai: form.sampai, format: form.format }) }
      catch (ex) { setErr(ex.message) }
      return
    }

    setBusy(true)
    try {
      const isi = {
        scope: t.lingkup === false ? null : form.scope, format: form.format,
        freq: form.freq, jam: form.jam,
        hari: form.freq === 'Mingguan' ? form.hari : null,
        tanggal: form.freq === 'Bulanan' ? form.tanggal : null,
        frequency: jadwalLabel(form),
        // Periode TIDAK disimpan: dihitung saat jadwal jalan.
        recipient_codes: form.penerima,
        next_run: jalanBerikutnya(form).toISOString(),
      }
      if (modal.mode === 'edit') {
        await ReportSchedules.update(modal.schedule.id, isi)
        audit('schedule.update', modal.schedule.code, `${jadwalLabel(form)} · ${form.penerima.length} penerima`)
      } else {
        const code = await nextCode(tenantId, 'report_schedules', 'SCH')
        await ReportSchedules.create(tenantId, {
          code, template: t.id, name: t.name, module: t.module, ...isi,
          owner_code: users.find(u => u.name === userAktifNama)?.code || null, owner_name: userAktifNama,
          active: true, paused_reason: null, consecutive_failures: 0,
          last_run: null, last_status: null, last_report_code: null,
        })
        audit('schedule.create', code, `${t.id} · ${jadwalLabel(form)}`)
      }
      setModal(null)
      toast({ jenis: 'ok', teks: modal.mode === 'edit' ? 'Jadwal diperbarui.' : 'Jadwal tersimpan dan aktif.' })
      setTab('schedule')
      load()
    } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
  }

  // ── Aksi jadwal ──────────────────────────────────────────────────────────
  const ditunda = (s) => templateById(s.template)?.aktif === false
  const toggleSchedule = async (s) => {
    if (ditunda(s) || !izin.edit) return
    const aktif = !s.active
    try {
      await ReportSchedules.update(s.id, aktif
        ? { active: true, paused_reason: null, consecutive_failures: 0, next_run: jalanBerikutnya(s).toISOString() }
        : { active: false })
      audit('schedule.toggle', s.code, aktif ? 'diaktifkan' : 'dinonaktifkan')
      load()
    } catch (e) { setErr(e.message) }
  }
  // Jalankan Sekarang: periode yang akan dipakai bila jadwal jalan saat ini.
  // E-mail TIDAK dikirim — ini pemeriksaan, bukan pengiriman.
  const runSchedule = async (s) => {
    const t = templateById(s.template)
    setMenuId(null)
    if (!t || ditunda(s)) return
    const { dari, sampai } = rentangJadwal(s.freq)
    toast({ jenis: 'info', teks: `${s.code} dijalankan. Hasilnya masuk tab Riwayat; e-mail tidak dikirim.` })
    try { await buatBerkas({ t, scope: s.scope || 'all', dari, sampai, format: s.format, source: 'schedule', schedule: s }) }
    catch (e) { setErr(e.message) }
  }
  const hapusJadwal = async () => {
    if (!hapus) return
    setBusy(true)
    try {
      await ReportSchedules.remove(hapus.id)
      audit('schedule.delete', hapus.code, hapus.name)
      toast({ jenis: 'ok', teks: `Jadwal ${hapus.code} dihapus. Berkasnya tetap ada di Riwayat.` })
      setHapus(null); load()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const lihatRiwayatJadwal = (s) => { setTab('history'); resetFilter(); setCari(s.code); setCariAktif(s.code) }

  const exportList = () => downloadCSV('riwayat_laporan', riwayat.map(r => ({
    ...r, scope: scopeLabel(r.scope), status: { ready:'Siap', generating:'Diproses', failed:'Gagal', expired:'Kedaluwarsa' }[statusOf(r)],
    sumber: r.source === 'schedule' ? r.schedule_code : 'Manual', size: ukuran(r.size_bytes),
    dibuat: r.generated_at ? fmtDateTime(r.generated_at) : '',
  })), [
    { key:'code', label:'ID' }, { key:'name', label:'Laporan' }, { key:'template', label:'Kode' },
    { key:'module', label:'Modul' }, { key:'scope', label:'Lingkup' }, { key:'period', label:'Periode' },
    { key:'format', label:'Format' }, { key:'row_count', label:'Baris' }, { key:'size', label:'Ukuran' },
    { key:'sumber', label:'Sumber' }, { key:'created_by', label:'Oleh' }, { key:'dibuat', label:'Dibuat' },
    { key:'status', label:'Status' }, { key:'error', label:'Alasan Gagal' },
  ])

  const TABS = [
    { id:'history',  label:'Riwayat',   count: riwayat.length },
    { id:'schedule', label:'Terjadwal', count: jadwal.length },
  ]

  if (!tpls.length) {
    return (
      <div>
        <div className="page-hdr"><h1 className="page-title">Reports</h1></div>
        <div className="card p-[15px] gap-0" style={{fontSize:12.5,color:'var(--text-300)'}}>
          Tidak ada laporan yang tersedia untuk lisensi dan akses Anda.
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}>
        <div>
          <h1 className="page-title">Reports</h1>
          <div className="page-sub">
            {kartu.siap} laporan siap diunduh · {kartu.jadwal} jadwal aktif
            {kartu.gagal ? ` · ${kartu.gagal} gagal perlu ditinjau` : ''}
          </div>
        </div>
        <div style={{display:'flex',gap:8}}>
          {tab === 'history' && (
            <button className="btn btn-sm-outline" onClick={exportList} disabled={!riwayat.length}>
              <Download size={13}/> Export Daftar
            </button>
          )}
          {izin.create && (
            <button className="btn btn-sm-outline" onClick={() => openModal('schedule')}>
              <Calendar size={13}/> Jadwalkan Laporan
            </button>
          )}
          {izin.export && (
            <button className="btn btn-sm-primary" onClick={() => openModal('generate')}>
              <FileText size={13}/> Buat Laporan
            </button>
          )}
        </div>
      </div>

      {err && (
        <div className="card p-[15px] gap-0" style={{ borderColor:'var(--down)', color:'var(--down)', fontSize:12, marginBottom:14, display:'flex', justifyContent:'space-between' }}>
          {err}<button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setErr(null)}><X size={12}/></button>
        </div>
      )}

      {/* Kartu — mengikuti filter Modul saja */}
      <div className="g4 mb-4">
        {[
          { label:'Laporan Siap',    val: kartu.siap,   sub:'Siap diunduh', color:'var(--up)', cls:'c-up', icon:CheckCircle2 },
          { label:'Sedang Diproses', val: kartu.proses, sub:'Dalam antrean atau sedang dibuat', color:'var(--warn)', cls:'c-warn', icon:Loader2 },
          { label:'Gagal',           val: kartu.gagal,  sub:'30 hari terakhir · perlu ditinjau', color: kartu.gagal ? 'var(--down)' : 'var(--text-100)', cls:'c-down', icon:AlertTriangle,
            klik: () => { setTab('history'); setStatusF('failed') } },
          { label:'Jadwal Aktif',    val: kartu.jadwal, sub:'Akan dijalankan', color:'var(--cyan)', cls:'c-cyan', icon:Calendar },
        ].map(k => (
          <div key={k.label} className={`kpi ${k.cls}`} onClick={k.klik} role={k.klik ? 'button' : undefined}
            tabIndex={k.klik ? 0 : undefined} onKeyDown={k.klik ? (e => e.key === 'Enter' && k.klik()) : undefined}
            style={k.klik ? {cursor:'pointer'} : undefined}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:2}}>{k.sub}</div>
            <k.icon size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {/* Tab */}
      <div style={{display:'flex',gap:8,marginBottom:12,flexWrap:'wrap',alignItems:'center'}}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`btn ${tab===t.id?'btn-sm-primary':'btn-sm-outline'}`}>
            {t.label} <span style={{opacity:.7,fontFamily:'var(--font-mono)',fontSize:10.5,marginLeft:4}}>{t.count}</span>
          </button>
        ))}
      </div>

      {/* Filter: Cari · Modul · Sumber · Status · Reset (Modul juga berlaku di Terjadwal) */}
      <div style={{display:'flex',gap:8,marginBottom:10,alignItems:'center',flexWrap:'wrap'}}>
        {tab === 'history' && (
          <div style={{position:'relative'}}>
            <Search size={13} style={{position:'absolute',left:9,top:9,color:'var(--text-300)'}}/>
            <input className="input" aria-label="Cari laporan" placeholder="Cari ID, laporan, periode, pembuat, kode jadwal…"
              value={cari} onChange={e => setCari(e.target.value)}
              style={{ width:300, padding:'6px 10px 6px 28px', fontSize:12 }}/>
          </div>
        )}
        <select className="select w-full" aria-label="Saring modul" value={modul} onChange={e => setModul(e.target.value)} style={FILTER_STYLE}>
          <option value="all">Semua modul</option>
          {moduls.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        {tab === 'history' && (
          <>
            <select className="select w-full" aria-label="Saring sumber" value={sumber} onChange={e => setSumber(e.target.value)} style={FILTER_STYLE}>
              <option value="all">Semua sumber</option>
              <option value="manual">Manual</option>
              <option value="schedule">Terjadwal</option>
            </select>
            <select className="select w-full" aria-label="Saring status" value={statusF} onChange={e => setStatusF(e.target.value)} style={FILTER_STYLE}>
              <option value="all">Semua status</option>
              <option value="ready">Siap</option>
              <option value="generating">Diproses</option>
              <option value="failed">Gagal</option>
              <option value="expired">Kedaluwarsa</option>
            </select>
          </>
        )}
        {filterAktif && (
          <button className="btn btn-sm-ghost" style={{fontSize:11}} onClick={resetFilter}>
            <RotateCcw size={11}/> Reset
          </button>
        )}
        {tab === 'history' && (
          <span style={{marginLeft:'auto',fontSize:11,color:'var(--text-300)'}}>
            {riwayat.length} dari {rows.length} berkas
          </span>
        )}
      </div>

      {/* ── RIWAYAT ────────────────────────────────────────────────────── */}
      {tab === 'history' && (
        <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
          <div style={{overflowX:'auto'}}>
            <div className="table-container"><table className="table dtable">
              <thead>
                <tr>
                  <th>ID</th><th>Nama Laporan</th><th>Modul</th><th>Lingkup</th><th>Periode</th>
                  <th>Format</th><th>Baris</th><th>Ukuran</th><th>Sumber</th><th>Dibuat</th><th>Status</th><th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {reports === null && (
                  <tr><td colSpan={12} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                    {err ? `Gagal memuat: ${err}` : 'Memuat data…'}
                  </td></tr>
                )}
                {reports !== null && riwayat.length === 0 && (
                  <tr><td colSpan={12} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                    {rows.length
                      ? <>Tidak ada laporan yang cocok dengan filter ini. <button className="btn btn-sm-ghost" onClick={resetFilter}>Reset</button></>
                      : <>Belum ada laporan yang dibuat. Klik <b>Buat Laporan</b> untuk membuat yang pertama.</>}
                  </td></tr>
                )}
                {tampil.map(r => {
                  const st = statusOf(r)
                  const siap = st === 'ready'
                  return (
                    <tr key={r.id || r.code} style={sorot === r.code ? {background:'var(--cyan-dim)'} : undefined}>
                      <td style={{whiteSpace:'nowrap'}}><span style={MONO}>{r.code}</span></td>
                      <td style={{minWidth:210}}>
                        <span style={{fontWeight:500,color:'var(--text-100)'}}>{r.name}</span>
                        <span style={{...MONO,fontSize:9.5,marginLeft:6}}>{r.template}</span>
                        {r.retry_of && <div style={{...MONO,fontSize:9.5,marginTop:2}}>coba ulang {r.retry_of}</div>}
                        {st === 'failed' && r.error && (
                          <div style={{fontSize:10.5,color:'var(--down)',marginTop:2,lineHeight:1.45,maxWidth:300}}>{r.error}</div>
                        )}
                      </td>
                      <td><span className="badge badge-cyan">{r.module}</span></td>
                      <td style={{fontSize:12,color:'var(--text-200)'}}>{r.scope == null ? '—' : scopeLabel(r.scope)}</td>
                      <td style={{fontFamily:'var(--font-mono)',fontSize:11.5,whiteSpace:'nowrap'}}>
                        {r.status === 'generating' && r.period_kind === 'position' ? 'Posisi saat selesai' : r.period}
                      </td>
                      <td><span style={{fontFamily:'var(--font-mono)',fontSize:11,background:'var(--bg-overlay)',padding:'2px 6px',borderRadius:4}}>{r.format}</span></td>
                      <td style={MONO}>{siap || st === 'expired' ? (r.row_count ?? 0).toLocaleString('id-ID') : '—'}</td>
                      <td style={MONO}>{siap ? ukuran(r.size_bytes) : '—'}</td>
                      <td style={{fontSize:11.5}}>
                        {r.source === 'schedule'
                          ? <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--cyan)'}}>{r.schedule_code}</span>
                          : <span style={{color:'var(--text-200)'}}>Manual</span>}
                        <div style={{fontSize:10.5,color:'var(--text-300)'}}>{r.created_by}</div>
                      </td>
                      <td style={{...MONO,whiteSpace:'nowrap'}}>
                        {r.generated_at ? fmtDateTime(r.generated_at) : r.requested_at ? fmtDateTime(r.requested_at) : '—'}
                      </td>
                      <td>{STATUS_BADGE[st]}</td>
                      <td>
                        {siap && izin.export && (
                          <button className="btn btn-sm-outline" onClick={() => unduh(r)} disabled={downloadingId === r.code}>
                            <Download size={11}/> {downloadingId === r.code ? 'Menyiapkan…' : 'Unduh'}
                          </button>
                        )}
                        {st === 'failed' && izin.export && (
                          <button className="btn btn-sm-outline" onClick={() => cobaLagi(r)}>
                            <RefreshCw size={11}/> Coba Lagi
                          </button>
                        )}
                        {st === 'expired' && izin.export && (
                          <button className="btn btn-sm-outline" onClick={() => openModal('generate', r)}
                            title={`Berkas dihapus setelah ${RETENSI_HARI} hari. Buat ulang dengan parameter yang sama.`}>
                            <RotateCcw size={11}/> Buat Ulang
                          </button>
                        )}
                        {st === 'generating' && (
                          <span style={{fontSize:11,color:'var(--text-300)',whiteSpace:'nowrap'}}>
                            <RefreshCw size={11} style={{animation:'spin 1.2s linear infinite',verticalAlign:'middle',marginRight:4}}/> Memproses…
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table></div>
          </div>
          {jmlHalaman > 1 && (
            <div style={{display:'flex',justifyContent:'center',alignItems:'center',gap:6,padding:'10px 0',borderTop:'1px solid var(--border-dim)'}}>
              <button className="btn btn-sm-ghost" disabled={halaman === 1} onClick={() => setHalaman(h => h - 1)}>Prev</button>
              {Array.from({ length: jmlHalaman }, (_, i) => i + 1).map(n => (
                <button key={n} className={`btn ${n === halaman ? 'btn-sm-primary' : 'btn-sm-ghost'}`} onClick={() => setHalaman(n)}>{n}</button>
              ))}
              <button className="btn btn-sm-ghost" disabled={halaman === jmlHalaman} onClick={() => setHalaman(h => h + 1)}>Next</button>
            </div>
          )}
        </div>
      )}

      {/* ── TERJADWAL ──────────────────────────────────────────────────── */}
      {tab === 'schedule' && (
        <div className="card p-[15px] gap-0" style={{padding:0}}>
          <div style={{padding:'12px 16px',borderBottom:'1px solid var(--border-dim)'}}>
            <span className="sect-lbl">Jadwal Laporan</span>
            <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:2,lineHeight:1.55}}>
              Jadwal adalah definisi, bukan berkas. Setiap kali jalan, hasilnya masuk tab Riwayat dengan kode jadwalnya,
              dan penerima mendapat e-mail berisi tautan. Jadwal yang gagal 3 kali berturut-turut dihentikan otomatis.
            </div>
          </div>
          <div style={{overflowX:'auto'}}>
            <div className="table-container"><table className="table dtable">
              <thead>
                <tr>
                  <th>Kode</th><th>Laporan</th><th>Modul</th><th>Jadwal</th>
                  <th>Lingkup</th><th>Format</th><th>Penerima</th><th>Terakhir Jalan</th><th>Berikutnya</th>
                  <th>Aktif</th><th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {jadwal.length === 0 && (
                  <tr><td colSpan={11} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                    Belum ada jadwal. Klik <b>Jadwalkan Laporan</b> di kanan atas.
                  </td></tr>
                )}
                {jadwal.map(s => {
                  const t = templateById(s.template)
                  const tunda = ditunda(s)
                  const pen = (s.recipient_codes || []).map(c => users.find(u => u.code === c) || { code: c, name: c })
                  const dilewati = tunda ? [] : pen.filter(u => alasanTolakPenerima(u, t))
                  const nama = pen.map(u => u.name)
                  return (
                    <tr key={s.id} style={{opacity: s.active ? 1 : .6}}>
                      <td style={{whiteSpace:'nowrap'}}><span style={MONO}>{s.code}</span></td>
                      <td style={{minWidth:200}}>
                        <span style={{fontWeight:500,color:'var(--text-100)'}}>{s.name}</span>
                        <span style={{...MONO,fontSize:9.5,marginLeft:6}}>{s.template}</span>
                        {/* Penanda masalah di baris (PRD 7.4) */}
                        {(tunda || s.paused_reason || dilewati.length > 0) && (
                          <div style={{fontSize:10.5,color:'var(--warn)',marginTop:3,lineHeight:1.45,maxWidth:280,display:'flex',gap:4}}>
                            <AlertTriangle size={11} style={{flexShrink:0,marginTop:2}}/>
                            <span>
                              {tunda ? 'Laporan ini ditunda dan tidak dapat dijalankan'
                                : s.paused_reason ? s.paused_reason
                                : `${dilewati.length} penerima tidak lagi aktif atau tidak punya akses`}
                            </span>
                          </div>
                        )}
                      </td>
                      <td><span className="badge badge-cyan">{s.module}</span></td>
                      <td style={{fontSize:12,whiteSpace:'nowrap'}}>{jadwalLabel(s)}</td>
                      <td style={{fontSize:12,color:'var(--text-200)'}}>{t?.lingkup === false ? '—' : scopeLabel(s.scope)}</td>
                      <td><span style={{fontFamily:'var(--font-mono)',fontSize:11,background:'var(--bg-overlay)',padding:'2px 6px',borderRadius:4}}>{s.format}</span></td>
                      <td style={{fontSize:11.5,color:'var(--text-200)',maxWidth:200,lineHeight:1.45}}
                        title={pen.map(u => `${u.name}${u.email ? ` <${u.email}>` : ''}${alasanTolakPenerima(u, t) ? ` — ${alasanTolakPenerima(u, t)}` : ''}`).join('\n')}>
                        {nama.slice(0, 2).join(', ')}{nama.length > 2 ? ` +${nama.length - 2} lainnya` : ''}
                      </td>
                      <td style={{...MONO,whiteSpace:'nowrap'}}>
                        {s.last_run ? (
                          <button onClick={() => lihatRiwayatJadwal(s)} title="Lihat berkas jadwal ini di Riwayat"
                            style={{background:'none',border:'none',padding:0,cursor:'pointer',font:'inherit',color:'inherit',textAlign:'left'}}>
                            {fmtDateTime(s.last_run)}
                            <span style={{marginLeft:4,color: s.last_status === 'failed' ? 'var(--down)' : 'var(--up)'}}>
                              · {s.last_status === 'failed' ? 'Gagal' : 'Siap'}
                            </span>
                          </button>
                        ) : 'belum pernah'}
                      </td>
                      <td style={{...MONO,whiteSpace:'nowrap'}}>
                        {s.active && !tunda ? fmtDateTime(jalanBerikutnya(s).toISOString()) : 'nonaktif'}
                      </td>
                      <td>
                        <button className={`badge ${s.active ? 'badge-up' : 'badge-unknown'}`}
                          onClick={() => toggleSchedule(s)} disabled={tunda || !izin.edit}
                          style={{cursor: tunda || !izin.edit ? 'not-allowed' : 'pointer',border:'none',font:'inherit'}}
                          title={tunda ? 'Laporan ditunda — jadwal terkunci' : s.active ? 'Klik untuk menonaktifkan' : 'Klik untuk mengaktifkan'}>
                          {s.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td>
                        {/* Menu memakai posisi fixed dari letak tombol: wadah tabel
                            ber-overflow memotong menu yang diposisikan absolut. */}
                        <button className="btn btn-sm-ghost" aria-label={`Aksi ${s.code}`} aria-haspopup="menu"
                          aria-expanded={menuId?.id === s.id} onClick={e => {
                            const b = e.currentTarget.getBoundingClientRect()
                            // Dekat tepi bawah layar, menu membuka ke atas.
                            const keAtas = b.bottom + 130 > window.innerHeight
                            setMenuId(menuId?.id === s.id ? null : {
                              id: s.id, right: window.innerWidth - b.right,
                              ...(keAtas ? { bottom: window.innerHeight - b.top + 4 } : { top: b.bottom + 4 }),
                            })
                          }}>
                          <MoreVertical size={13}/>
                        </button>
                        {menuId?.id === s.id && (
                          <>
                            <div style={{position:'fixed',inset:0,zIndex:40}} onClick={() => setMenuId(null)}/>
                            <div role="menu" style={{position:'fixed',right:menuId.right,top:menuId.top,bottom:menuId.bottom,zIndex:41,minWidth:170,
                              background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:8,
                              boxShadow:'0 12px 32px rgba(0,0,0,.25)',padding:4}}>
                              {[
                                izin.create && { label:'Jalankan Sekarang', icon:Play, jalan: () => runSchedule(s), mati: tunda },
                                izin.edit && { label:'Ubah', icon:Pencil, jalan: () => openModal('edit', s), mati: tunda },
                                izin.delete && { label:'Hapus', icon:Trash2, jalan: () => { setMenuId(null); setHapus(s) }, bahaya: true },
                              ].filter(Boolean).map(m => (
                                <button key={m.label} role="menuitem" disabled={m.mati} onClick={m.jalan}
                                  style={{display:'flex',alignItems:'center',gap:8,width:'100%',padding:'7px 10px',background:'none',
                                    border:'none',borderRadius:6,cursor: m.mati ? 'not-allowed' : 'pointer',fontSize:12,textAlign:'left',
                                    color: m.mati ? 'var(--text-300)' : m.bahaya ? 'var(--down)' : 'var(--text-100)'}}>
                                  <m.icon size={12}/> {m.label}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table></div>
          </div>
        </div>
      )}

      {/* ── MODAL BUAT / JADWALKAN / UBAH ─────────────────────────────────── */}
      {modal && form && tplSel && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.6)',zIndex:90,display:'flex',alignItems:'center',justifyContent:'center'}}
          onClick={e => { if (e.target === e.currentTarget && !busy) setModal(null) }}>
          <div ref={modalRef} tabIndex={-1} role="dialog" aria-modal="true"
            aria-label={modal.mode === 'generate' ? 'Buat laporan' : modal.mode === 'edit' ? 'Ubah jadwal' : 'Jadwalkan laporan'}
            style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:10,width:540,maxWidth:'calc(100vw - 32px)',
                    maxHeight:'calc(100vh - 48px)',display:'flex',flexDirection:'column',boxShadow:'0 24px 64px rgba(0,0,0,.5)'}}>
            <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border-dim)',display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
              <div>
                <h2 style={{fontSize:15,fontWeight:700,color:'var(--text-100)'}}>
                  {modal.mode === 'generate' ? 'Buat Laporan' : modal.mode === 'edit' ? `Ubah Jadwal ${modal.schedule.code}` : 'Jadwalkan Laporan'}
                </h2>
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:3,lineHeight:1.5}}>
                  {modal.mode === 'generate'
                    ? 'Laporan dibuat di latar belakang. Anda akan diberi tahu saat siap diunduh.'
                    : 'Laporan dibuat otomatis sesuai jadwal, lalu penerima mendapat e-mail berisi tautan.'}
                  {` Sumber: ${tplSel.source}.`}
                </div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => !busy && setModal(null)}><X size={14}/></button>
            </div>

            <div style={{padding:20,overflowY:'auto'}}>
              <Field label="Laporan" hint={`${tplSel.audience} · ${tplSel.ringkas}`}>
                <select className="select w-full" style={{...SELECT_STYLE, opacity: modal.mode === 'edit' ? .6 : 1}} value={form.templateId}
                  disabled={modal.mode === 'edit'} onChange={e => gantiTemplate(e.target.value)}>
                  {moduls.map(mod => (
                    <optgroup key={mod} label={mod}>
                      {tpls.filter(t => t.module === mod).map(t => (
                        <option key={t.id} value={t.id}>{t.name} · {t.id}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
              {modal.mode === 'edit' && (
                <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:-8,marginBottom:12}}>
                  Laporan tidak bisa diganti. Untuk laporan lain, buat jadwal baru.
                </div>
              )}

              <div style={{display:'grid',gridTemplateColumns: tplSel.lingkup === false ? '1fr' : '1fr 1fr',gap:14}}>
                {tplSel.lingkup !== false && (
                  <Field label="Lingkup">
                    <select className="select w-full" style={SELECT_STYLE} value={form.scope} onChange={e => setField('scope', e.target.value)}>
                      <option value="all">Semua site</option>
                      {sites.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                    </select>
                  </Field>
                )}
                {modal.mode === 'generate' && tplSel.jenis === 'periode' ? (
                  <Field label="Rentang tanggal" error={formErr.tanggal}
                    hint={tplSel.maxHari < 366 ? `Maksimal ${tplSel.maxHari} hari.` : null}>
                    <div style={{display:'flex',alignItems:'center',gap:6}}>
                      <input className="input" type="date" aria-label="Tanggal mulai" style={{ padding:'7px 8px' }} max={hariIni()}
                        value={form.dari} onChange={e => setField('dari', e.target.value)}/>
                      <span style={{fontSize:11,color:'var(--text-300)'}}>s/d</span>
                      <input className="input" type="date" aria-label="Tanggal akhir" style={{ padding:'7px 8px' }} max={hariIni()}
                        value={form.sampai} onChange={e => setField('sampai', e.target.value)}/>
                    </div>
                  </Field>
                ) : (
                  <Field label="Periode laporan"
                    hint={tplSel.jenis === 'posisi'
                      ? 'Laporan ini memotret kondisi saat berkas dibuat, jadi tidak memakai rentang tanggal.'
                      : 'Ditentukan saat jadwal jalan — tiap kali jalan memakai periode lengkap terakhir.'}>
                    <input className="input" style={{ opacity:.6 }} readOnly
                      value={modal.mode === 'generate' ? 'Posisi data saat laporan dibuat' : periodeJadwalTeks(form.freq, tplSel.jenis)}/>
                  </Field>
                )}
              </div>

              {modal.mode === 'generate' && tplSel.jenis === 'periode' && (
                <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:-6,marginBottom:12}}>
                  {PINTASAN.map(p => (
                    <button key={p.label} className="btn btn-sm-ghost" style={{fontSize:10.5}}
                      onClick={() => { const [a, b] = p.hitung(); setForm(f => ({ ...f, dari: a, sampai: b })) }}>
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
                <Field label="Format">
                  <select className="select w-full" style={SELECT_STYLE} value={form.format} onChange={e => setField('format', e.target.value)}>
                    {tplSel.formats.map(f => <option key={f}>{f}</option>)}
                  </select>
                </Field>
                {modal.mode !== 'generate' && (
                  <Field label="Frekuensi">
                    <select className="select w-full" style={SELECT_STYLE} value={form.freq} onChange={e => setField('freq', e.target.value)}>
                      {FREKUENSI.map(f => <option key={f}>{f}</option>)}
                    </select>
                  </Field>
                )}
              </div>

              {/* Field lanjutan mengikuti frekuensi: harian cukup jam, mingguan
                  butuh hari, bulanan butuh tanggal. */}
              {modal.mode !== 'generate' && (
                <>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
                    {form.freq === 'Mingguan' && (
                      <Field label="Hari">
                        <select className="select w-full" style={SELECT_STYLE} value={form.hari} onChange={e => setField('hari', e.target.value)}>
                          {HARI.map(h => <option key={h}>{h}</option>)}
                        </select>
                      </Field>
                    )}
                    {form.freq === 'Bulanan' && (
                      <Field label="Tanggal" hint="1–28 atau hari terakhir — tanggal 29–31 tidak ada di semua bulan">
                        <select className="select w-full" style={SELECT_STYLE} value={form.tanggal} onChange={e => setField('tanggal', e.target.value)}>
                          {TANGGAL.map(x => <option key={x}>{x}</option>)}
                        </select>
                      </Field>
                    )}
                    <Field label="Jam (WIB)">
                      <select className="select w-full" style={SELECT_STYLE} value={form.jam} onChange={e => setField('jam', e.target.value)}>
                        {JAM.map(j => <option key={j}>{j}</option>)}
                      </select>
                    </Field>
                  </div>

                  <div style={{fontSize:10.5,color:'var(--cyan)',marginBottom:12,fontFamily:'var(--font-mono)'}}>
                    Jadwal: {jadwalLabel(form)} · berikutnya {fmtDateTime(jalanBerikutnya(form).toISOString())}
                  </div>

                  <div style={{marginBottom:14}}>
                    <label htmlFor="penerima-pick"
                      style={{display:'block',fontSize:11,color:'var(--text-300)',marginBottom:5,letterSpacing:'.03em'}}>
                      Penerima <span style={{opacity:.7}}>— pilih pengguna, e-mail ikut otomatis</span>
                    </label>
                    <select className="select w-full" id="penerima-pick" style={SELECT_STYLE} value=""
                      onChange={e => { if (e.target.value) togglePenerima(e.target.value) }}>
                      <option value="">
                        {belumDipilih.length ? '— tambah penerima —' : '— semua pengguna sudah dipilih —'}
                      </option>
                      {belumDipilih.map(u => {
                        const tolak = alasanTolakPenerima(u, tplSel)
                        return (
                          <option key={u.code} value={u.code} disabled={!!tolak || form.penerima.length >= MAKS_PENERIMA}>
                            {u.name} · {u.role} · {u.email}{tolak ? ` (${tolak})` : ''}
                          </option>
                        )
                      })}
                    </select>

                    {form.penerima.length > 0 && (
                      <div style={{display:'flex',flexWrap:'wrap',gap:6,marginTop:8}}>
                        {form.penerima.map(code => {
                          const u = users.find(x => x.code === code)
                          const tolak = alasanTolakPenerima(u, tplSel)
                          return (
                            <span key={code} title={tolak ? `Akan dilewati: ${tolak}` : (u ? u.email : code)}
                              style={{display:'inline-flex',alignItems:'center',gap:6,fontSize:11,
                                      padding:'3px 9px',borderRadius:12,
                                      background: tolak ? 'transparent' : 'var(--cyan-dim)',
                                      border:`1px ${tolak ? 'dashed var(--warn)' : 'solid rgba(30,58,186,.25)'}`,
                                      color: tolak ? 'var(--text-300)' : 'var(--text-100)'}}>
                              {namaPengguna(code)}{tolak ? ` · ${tolak}` : ''}
                              <button onClick={() => togglePenerima(code)} aria-label={`Lepas ${namaPengguna(code)}`}
                                style={{background:'none',border:'none',padding:0,cursor:'pointer',display:'flex',color:'var(--text-300)'}}>
                                <X size={10}/>
                              </button>
                            </span>
                          )
                        })}
                      </div>
                    )}

                    {formErr.penerima
                      ? <div style={{fontSize:10.5,color:'var(--down)',marginTop:6}}>{formErr.penerima}</div>
                      : <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:6}}>
                          E-mail diambil dari data pengguna. Pengguna nonaktif atau tanpa akses ke modul ini tidak bisa dipilih.
                        </div>}
                  </div>
                </>
              )}

              {formErr.umum && <div style={{fontSize:11,color:'var(--down)'}}>{formErr.umum}</div>}
            </div>

            <div style={{padding:'14px 20px',borderTop:'1px solid var(--border-dim)',display:'flex',justifyContent:'flex-end',gap:8}}>
              <button className="btn btn-sm-outline" onClick={() => !busy && setModal(null)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={submit} disabled={busy} style={{minWidth:120,justifyContent:'center'}}>
                {busy ? 'Menyimpan…' : modal.mode === 'generate' ? 'Buat Laporan' : 'Simpan Jadwal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── KONFIRMASI HAPUS JADWAL ─────────────────────────────────────── */}
      {hapus && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.6)',zIndex:95,display:'flex',alignItems:'center',justifyContent:'center'}}
          onClick={e => { if (e.target === e.currentTarget && !busy) setHapus(null) }}>
          <div ref={hapusRef} tabIndex={-1} role="alertdialog" aria-modal="true" aria-label="Hapus jadwal"
            style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:10,width:420,maxWidth:'calc(100vw - 32px)',padding:20}}>
            <h2 style={{fontSize:14.5,fontWeight:700,color:'var(--text-100)',marginBottom:8}}>
              Hapus jadwal {hapus.code} {hapus.name}?
            </h2>
            <div style={{fontSize:12,color:'var(--text-300)',lineHeight:1.55,marginBottom:16}}>
              Berkas yang sudah dibuat jadwal ini tetap ada di Riwayat. Penerima tidak akan menerima laporan ini lagi.
            </div>
            <div style={{display:'flex',justifyContent:'flex-end',gap:8}}>
              <button className="btn btn-sm-outline" onClick={() => setHapus(null)} disabled={busy}>Batal</button>
              <button className="btn btn-sm-destructive" onClick={hapusJadwal} disabled={busy}>
                <Trash2 size={12}/> Hapus Jadwal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── TOAST ───────────────────────────────────────────────────────── */}
      <div aria-live="polite" style={{position:'fixed',right:20,bottom:20,zIndex:100,display:'flex',flexDirection:'column',gap:8}}>
        {toasts.map(t => (
          <div key={t.id} role="status"
            style={{display:'flex',alignItems:'center',gap:10,background:'var(--bg-elevated)',minWidth:280,maxWidth:420,
              border:`1px solid ${t.jenis === 'gagal' ? 'var(--down)' : t.jenis === 'ok' ? 'var(--up)' : 'var(--border-base)'}`,
              borderRadius:8,padding:'10px 12px',boxShadow:'0 12px 32px rgba(0,0,0,.25)',fontSize:12,color:'var(--text-100)'}}>
            {t.jenis === 'gagal' ? <AlertTriangle size={14} color="var(--down)"/>
              : t.jenis === 'ok' ? <CheckCircle2 size={14} color="var(--up)"/>
              : <Loader2 size={14} color="var(--cyan)"/>}
            <span style={{flex:1,lineHeight:1.45}}>{t.teks}</span>
            {t.aksi && (
              <button className="btn btn-sm-outline" onClick={() => { t.aksi.jalan(); setToasts(x => x.filter(y => y.id !== t.id)) }}>
                {t.aksi.label}
              </button>
            )}
            <button className="btn btn-sm-ghost" aria-label="Tutup notifikasi" onClick={() => setToasts(x => x.filter(y => y.id !== t.id))}>
              <X size={11}/>
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
