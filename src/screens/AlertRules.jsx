import { useState, useEffect, useMemo } from 'react'
import { Plus, X, Edit2, Trash2, Calendar, Bell, ChevronDown, Search, RotateCcw, Info } from 'lucide-react'
import { AlertRules as AlertRulesApi, Maintenance, Assets, Vehicles, Sites, DeviceAlerts, nextCode } from '../lib/api'
import { windowStatus, windowTicketDate, syncPmTickets, licensedModules, H_MINUS } from '../lib/maintSchedule'
import { idr } from '../lib/finance'
import { fmtDateTime } from '../lib/format'
import { useFocusTrap } from '../lib/a11y'
import { ALERT_METRICS, canonMetric, metricDef, COMPARATORS_BY_TYPE, comparatorLabel,
         ASSET_TYPES_IT, ASSET_TYPES_FLEET, metricsForTypes, metricAppliesTo } from '../lib/alertMetrics'

const SEVERITIES = ['critical','warning','info']
const sevLabel = (s) => s.charAt(0).toUpperCase() + s.slice(1)

// Ambang pratinjau dampak. Melewati salah satunya membuat Simpan jadi dua
// langkah — satu salah ketik threshold bisa menerbitkan ratusan alert sekaligus,
// dan membersihkannya jauh lebih mahal daripada satu klik konfirmasi.
const AMBANG_PERSEN = 20
const AMBANG_ALERT = 50
const tipeAsetDomain = (dom) => (dom === 'FLEET' ? ASSET_TYPES_FLEET : ASSET_TYPES_IT)

// Domain dipilih lebih dulu; metrik & scope mengikuti domainnya supaya aturan
// IT tidak bisa memakai metrik kendaraan, dan sebaliknya. Metriknya diambil dari
// katalog yang key-nya sama dengan Device Profile Type (lib/alertMetrics.js).
const DOMAINS = [
  { key:'IT',    label:'IT Infrastructure', semua:'Semua Site' },
  { key:'FLEET', label:'Fleet & Vehicle',   semua:'Semua Armada' },
]
const domainOf = (key) => DOMAINS.find(d => d.key === key) || DOMAINS[0]
const metricsOf = (dom) => ALERT_METRICS[dom] || []
// Aturan lama belum punya domain: tebak dari metriknya, selain itu IT.
const domainRule = (r) => r?.domain
  || (ALERT_METRICS.FLEET.some(m => m.key === canonMetric(r?.metric)) || r?.scope === 'Armada' ? 'FLEET' : 'IT')
// Komparator/threshold/durasi bawaan mengikuti tipe metrik, kecuali metrik yang
// punya bawaannya sendiri di katalog (mis. Status Interface ≠ Up).
const defaultsFor = (def) => ({
  comparator: def?.default?.comparator ?? COMPARATORS_BY_TYPE[def?.type]?.[0] ?? '',
  threshold: def?.type === 'status' ? (def.default?.value ?? def.values[0].v) : '',
  duration: def?.type === 'event' ? '' : '5',
})

// ── Irisan aturan (PRD v1.2 bagian 6.7) ────────────────────────────────────
// Dua aturan dengan metrik dan severity yang sama tidak boleh menjangkau aset
// yang sama: untuk setiap aset harus jelas threshold mana yang berlaku. Dulu
// hanya scope dan tipe aset yang sama PERSIS yang dianggap kembar, sehingga
// "Router" dan "Router + Server" lolos bersamaan dan router dijaga dua aturan.
// Pengecualian aset sengaja tidak ikut dihitung supaya aturannya tetap mudah
// dibaca.
const SCOPE_SEMUA_LAMA = ['All Sites', 'Semua', 'Armada']
const scopeSemua = (r) => r.scope === domainOf(domainRule(r)).semua || SCOPE_SEMUA_LAMA.includes(r.scope)

/** Wilayah yang dijangkau dua aturan bersama — { scope, tipe } — atau null bila tidak beririsan. */
function irisanAturan(a, b) {
  if (domainRule(a) !== domainRule(b) || canonMetric(a.metric) !== canonMetric(b.metric)
      || a.severity !== b.severity) return null
  const sa = scopeSemua(a), sb = scopeSemua(b)
  if (!sa && !sb && a.scope !== b.scope) return null
  // Tipe aset kosong = semua tipe, jadi beririsan dengan pilihan apa pun.
  const ta = a.asset_types || [], tb = b.asset_types || []
  const tipe = !ta.length ? tb : !tb.length ? ta : ta.filter(t => tb.includes(t))
  if (ta.length && tb.length && !tipe.length) return null
  return { scope: sa ? b.scope : a.scope, tipe }
}
const irisanTeks = (x) => `${x.tipe.length ? x.tipe.join(', ') : 'semua tipe aset'} di ${x.scope}`
const EMPTY_RULE = (domain='IT') => {
  const m = metricsOf(domain)[0]
  return { name:'', domain, scope: domainOf(domain).semua, asset_types: [], exclude: [],
           metric: m.key, ...defaultsFor(m), severity:'warning', ch_email:true }
}
const satuan = (d) => (d?.unit === '%' ? '%' : d?.unit ? ` ${d.unit}` : '')
// Kondisi yang terbaca manusia: "CPU Utilization > 90%", bukan "cpu_util > 90".
const kondisiTeks = (metric, comparator, threshold) => {
  const d = metricDef(metric)
  if (!d) return `${metric} ${comparator ?? ''} ${threshold ?? ''}`.trim()
  if (d.type === 'event') return `${d.label} terjadi`
  if (d.type === 'status') return `${d.label} ${comparatorLabel(comparator)} ${d.values.find(v => v.v === threshold)?.l ?? threshold}`
  return `${d.label} ${comparator} ${threshold}${satuan(d)}`
}
const KATA_KOMPARATOR = { '>':'lebih dari', '>=':'minimal', '<':'kurang dari', '<=':'maksimal', '==':'=', '!=':'≠' }

// Maintenance window dipilih berlapis: modul dulu, baru asetnya. Daftar aset
// datang dari master masing-masing modul — Asset Registry untuk IT, Fleet
// Registry untuk kendaraan — bukan diketik, supaya kodenya tidak pernah meleset
// dari aset yang sungguhan ada.
const MODUL_MW = [
  { key:'IT',    label:'IT Infrastructure', semua:'Semua Aset IT',   satuan:'Aset' },
  { key:'FLEET', label:'Fleet & Vehicle',   semua:'Semua Armada',    satuan:'Kendaraan' },
]
// Baris lama belum punya penanda modul. Yang ber-scope "Armada" jelas kendaraan;
// sisanya (scope lokasi) adalah pekerjaan IT di site tersebut.
// "Rp -750.000" terbaca seperti nilai negatif, padahal artinya hemat. Tandanya
// dipisah dari angkanya supaya lebih cepat terbaca.
const selisihTeks = (nyata, rencana) => {
  const d = Number(nyata) - Number(rencana)
  if (d === 0) return 'tepat anggaran'
  return `${d > 0 ? '+' : '−'}${idr(Math.abs(d))}`
}

/**
 * Status window dihitung dari waktu — kecuali SELESAI, yang hanya bisa dicapai
 * lewat penutupan. Tanggal berakhir yang terlewat BUKAN bukti pekerjaan sudah
 * selesai dan biayanya sudah tercatat; itu justru keadaan yang harus ditagih.
 * Sejalan dengan status Maintenance kendaraan di Fleet Registry.
 */
const statusWindow = windowStatus   // definisinya di lib/maintSchedule (dipakai juga untuk tiket otomatis)

const modulDari = (m) => m?.module || (m?.scope === 'Armada' ? 'FLEET' : 'IT')

// PRD v1.3: jadwal yang sudah berjalan tidak boleh dihapus (historinya tetap
// ada). Satu tombol Edit, isinya mengikuti status:
//   Terjadwal                  → Edit (semua field), Hapus
//   Berlangsung, Perlu Ditutup → Selesaikan, Edit (hanya Selesai, dimundurkan)
//   Selesai                    → tidak ada aksi (histori dikunci)
const AKSI_MW = {
  upcoming:  ['edit', 'hapus'],
  ongoing:   ['selesaikan', 'edit', 'batalkan'],
  overdue:   ['selesaikan', 'edit', 'batalkan'],
  completed: [],
  cancelled: [],
}
const bolehMw = (m, aksi) => (AKSI_MW[statusWindow(m)] ?? []).includes(aksi)

const LABEL_TIKET = { New:'Baru', Acknowledged:'Diterima', 'In Progress':'Dikerjakan', 'Pending Approval':'Menunggu approval', Closed:'Selesai', Open:'Baru' }
const STATUS_MW = {
  upcoming:  { label:'Terjadwal',     cls:'badge-info' },
  ongoing:   { label:'Berlangsung',   cls:'badge-warn' },
  overdue:   { label:'Perlu Ditutup', cls:'badge-critical' },
  completed: { label:'Selesai',       cls:'' },
  cancelled: { label:'Dibatalkan',    cls:'' },
}

// Riwayat jadwal untuk panel Detail. Di BE sumbernya tabel
// maintenance_window_extensions + kolom pembatalan/penutupan + audit log;
// di prototype disimpan sebagai array `history` pada baris jadwal.
// Baris lama tanpa history tetap punya entri "Dibuat".
const riwayatMw = (m) => {
  const h = Array.isArray(m.history) && m.history.length ? m.history
    : [{ type:'created', ts: m.created_at || m.from_ts, actor: m.created_by || '—' }]
  return [...h].sort((a, b) => new Date(b.ts) - new Date(a.ts))
}

// Tanggal lokal (WIB di perangkat pengguna) dalam bentuk YYYY-MM-DD.
// toISOString() memakai UTC, jadi sebelum jam 07:00 WIB hasilnya masih kemarin.
const tglLokal = (d) => {
  const x = d instanceof Date ? d : new Date(d)
  if (Number.isNaN(x.getTime())) return ''
  const p = n => String(n).padStart(2, '0')
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`
}
const jamLokal = (d) => {
  const x = d instanceof Date ? d : new Date(d)
  const p = n => String(n).padStart(2, '0')
  return `${tglLokal(x)}T${p(x.getHours())}:${p(x.getMinutes())}`
}
const selisihHari = (a, b) => Math.round((Date.parse(a + 'T00:00:00') - Date.parse(b + 'T00:00:00')) / 864e5)

const sevColor = { critical:'var(--down)', warning:'var(--warn)', info:'var(--info)' }
const sevBadge = {
  critical: <span className="badge badge-critical">Critical</span>,
  warning:  <span className="badge badge-warn">Warning</span>,
  info:     <span className="badge badge-info">Info</span>,
}

const ruleFromDB = r => ({ ...r, _uuid: r.id, id: r.code, duration: r.duration_min,
  threshold: r.threshold_value ?? (r.threshold == null || r.threshold === '' ? '' : Number(r.threshold)) })
const mwFromDB = m => ({ ...m, _uuid: m.id, id: m.code, from: fmtDateTime(m.from_ts), to: fmtDateTime(m.to_ts) })

const PER_HALAMAN = 10
const SEV_KARTU = [
  { key:'critical', label:'Critical', sub:'Aturan dengan status kritis',     cls:'c-down', color:'var(--down)' },
  { key:'warning',  label:'Warning',  sub:'Aturan dengan status peringatan', cls:'c-warn', color:'var(--warn)' },
  { key:'info',     label:'Info',     sub:'Aturan dengan status informasi',  cls:'c-cyan', color:'var(--info)' },
]
const ALERT_TERBUKA = ['firing', 'ack']
const FILTER_STYLE = { background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)',
  padding:'6px 10px', fontSize:12, color:'var(--text-100)', outline:'none', cursor:'pointer', width:'auto' }

// view: 'rules' (bawaan) = halaman Alert Rules tanpa Maintenance Window;
//       'maintenance' = hanya bagian Maintenance Window, ditanam di halaman
//       Maintenance Schedule (satu pintu jadwal pemeliharaan sejak Des 2026).
export default function AlertRules({ tenantId, allowed, user, view = 'rules', onNavigate, product }) {
  const aktor = user?.name || user?.email || 'Pengguna'
  // Tiket otomatis H-7 per maintenance window: { [kode window]: { code, status } }.
  const [mwTickets, setMwTickets] = useState({})
  // Domain yang tampil di filter dan modal hanya yang dilisensikan tenant.
  // allowed null = tanpa penyaring (mis. sesi Estrada).
  const domainBoleh = DOMAINS.filter(d => !allowed || allowed.has(d.key === 'FLEET' ? 'fleet' : 'it'))
  const [rules, setRules] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [cari, setCari] = useState('')
  const [cariAktif, setCariAktif] = useState('')
  const [fDomain, setFDomain] = useState('all')
  const [fStatus, setFStatus] = useState('all')
  const [fSev, setFSev] = useState('all')
  const [halaman, setHalaman] = useState(1)
  const [toast, setToast] = useState(null)   // { teks, jenis, aksi? }
  const [tutupAlert, setTutupAlert] = useState(false)
  const [alasanTutup, setAlasanTutup] = useState('')
  const [mw, setMw] = useState(null)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [editId, setEditId] = useState(null)
  const [form, setForm] = useState(EMPTY_RULE())
  const [ruleErr, setRuleErr] = useState(null)
  const [showMwModal, setShowMwModal] = useState(false)
  const [mwEditId, setMwEditId] = useState(null)
  const [mwErr, setMwErr] = useState(null)
  const [mwForm, setMwForm] = useState({ name:'', module:'IT', target:'', from:'', to:'', budget:'' })
  // Master aset per modul, dimuat sekali. target:'' berarti seluruh modul.
  const [masterIT, setMasterIT] = useState([])
  const [masterFleet, setMasterFleet] = useState([])
  // Scope diambil dari Settings ▸ Sites, bukan daftar yang ditulis di kode.
  const [siteOpts, setSiteOpts] = useState([])
  useEffect(() => {
    if (!tenantId) return
    Sites.list(tenantId).then(rows => setSiteOpts((rows ?? []).filter(x => x.active !== false).map(x => x.name))).catch(()=>{})
    Vehicles.list(tenantId).then(d => setMasterFleet((d ?? []).map(v =>
      ({ code:v.code, name:[v.plate, v.brand, v.model].filter(Boolean).join(' · ') })))).catch(()=>{})
  }, [tenantId])
  const modulAktif = MODUL_MW.find(m => m.key === mwForm.module) || MODUL_MW[0]
  const daftarTarget = mwForm.module === 'FLEET' ? masterFleet : masterIT
  // Konfirmasi tahap dua saat dampak aturan melewati ambang kewajaran.
  // Setiap perubahan form membatalkan konfirmasi: yang disetujui orang adalah
  // angka yang dia lihat, bukan threshold yang diubah setelahnya.
  const [konfirmasiLuas, setKonfirmasiLuas] = useState(false)
  useEffect(() => { setKonfirmasiLuas(false) }, [form])
  // Setiap kali daftar window berubah (dibuat, diubah, diselesaikan, dibatalkan),
  // tiketnya disinkronkan: dibuat H-7 sebelum mulai, ditutup saat window berakhir.
  useEffect(() => {
    if (view !== 'maintenance' || !tenantId || !mw) return
    let live = true
    syncPmTickets(tenantId, licensedModules(allowed)).then(r => { if (live) setMwTickets(r.windows || {}) }).catch(() => {})
    return () => { live = false }
  }, [mw, view, tenantId, allowed])
  const modalRef = useFocusTrap(showModal)
  const mwModalRef = useFocusTrap(showMwModal)

  // Satu kali ambil aset lengkap; daftar ringkas untuk Maintenance Window
  // diturunkan dari situ, supaya tidak ada dua pemuatan tabel yang sama.
  const [assets, setAssets] = useState([])
  useEffect(() => {
    if (!tenantId) return
    Assets.list(tenantId).then(r => setAssets(r ?? [])).catch(() => {})
  }, [tenantId])
  useEffect(() => {
    setMasterIT(assets.map(a => ({ code:a.code, name:[a.name, a.type].filter(Boolean).join(' · ') })))
  }, [assets])

  const load = () => {
    if (!tenantId) return
    AlertRulesApi.list(tenantId).then(d=>setRules(d.map(ruleFromDB))).catch(e=>setErr(e.message))
    Maintenance.list(tenantId).then(d=>setMw(d.map(mwFromDB))).catch(e=>setErr(e.message))
    DeviceAlerts.list(tenantId).then(d=>setAlerts(d ?? [])).catch(()=>{})
  }
  useEffect(()=>{ setRules(null); setMw(null); setErr(null); load() }, [tenantId])

  // ── Kartu, cari, filter, paginasi (PRD baris Kerangka & Tabel) ──────────
  useEffect(() => { const h = setTimeout(() => setCariAktif(cari), 300); return () => clearTimeout(h) }, [cari])
  useEffect(() => { setHalaman(1) }, [cariAktif, fDomain, fStatus, fSev])
  const semuaAturan = rules ?? []
  // Kartu menghitung aturan AKTIF per severity dari seluruh tenant, tidak ikut filter.
  const kartu = SEV_KARTU.map(k => ({
    ...k,
    aktif: semuaAturan.filter(r => r.severity === k.key && r.enabled).length,
    nonaktif: semuaAturan.filter(r => r.severity === k.key && !r.enabled).length,
  }))
  const tersaring = useMemo(() => {
    const q = cariAktif.trim().toLowerCase()
    return semuaAturan
      .filter(r => !q || String(r.name || '').toLowerCase().includes(q) || String(r.id || '').toLowerCase().includes(q))
      .filter(r => fDomain === 'all' || domainRule(r) === fDomain)
      .filter(r => fStatus === 'all' || (fStatus === 'on' ? r.enabled : !r.enabled))
      .filter(r => fSev === 'all' || r.severity === fSev)
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
  }, [rules, cariAktif, fDomain, fStatus, fSev])
  const jmlHalaman = Math.max(1, Math.ceil(tersaring.length / PER_HALAMAN))
  const tampil = tersaring.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN)
  const filterAktif = cari || fDomain !== 'all' || fStatus !== 'all' || fSev !== 'all'
  const resetFilter = () => { setCari(''); setCariAktif(''); setFDomain('all'); setFStatus('all'); setFSev('all') }

  /** Alert yang masih terbuka dan diterbitkan aturan ini. */
  const alertTerbukaDari = (r) => alerts.filter(a => a.rule_code === r.id && ALERT_TERBUKA.includes(a.status))
  // Tutup massal (PRD baris Pratinjau Dampak poin 6). Di produk ini aksi Alert
  // Center; di prototype ditawarkan dari halaman ini saja.
  const tutupMassal = async (r, alasan) => {
    const daftar = alertTerbukaDari(r)
    await Promise.all(daftar.map(a => DeviceAlerts.update(a.id, {
      status:'resolved', resolved_at: new Date().toISOString(), close_reason: alasan,
    })))
    return daftar.length
  }
  const tampilkanToast = (t) => {
    setToast({ ...t, id: Date.now() })
  }
  useEffect(() => {
    if (!toast) return
    const h = setTimeout(() => setToast(null), toast.aksi ? 8000 : 4000)
    return () => clearTimeout(h)
  }, [toast])

  // Per aturan: aturan lain yang beririsan dengannya — { id, x } (PRD 6.7).
  const beririsan = useMemo(() => {
    const out = {}
    const list = rules ?? []
    list.forEach(a => {
      out[a._uuid] = list.filter(b => b._uuid !== a._uuid)
        .map(b => ({ id: b.id, x: irisanAturan(a, b) })).filter(o => o.x)
    })
    return out
  }, [rules])

  useEffect(()=>{
    if(!showModal) return
    const h = e => { if(e.key === 'Escape') setShowModal(false) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [showModal])

  useEffect(()=>{
    if(!showMwModal) return
    const h = e => { if(e.key === 'Escape') setShowMwModal(false) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [showMwModal])

  // Satu klik = satu perubahan, langsung tersimpan. Tampilan diubah lebih dulu;
  // bila gagal tersimpan, toggle kembali ke posisi semula dan muncul pesan.
  const toggleRule = async (rule) => {
    const nyala = !rule.enabled
    setRules(rs => rs.map(x => x._uuid === rule._uuid ? { ...x, enabled: nyala } : x))
    try {
      await AlertRulesApi.update(rule._uuid, { enabled: nyala })
      const terbuka = nyala ? 0 : alertTerbukaDari(rule).length
      tampilkanToast({
        teks: `Aturan ${rule.name || rule.id} ${nyala ? 'diaktifkan' : 'dinonaktifkan'}.`,
        // Saat dinonaktifkan, tawarkan menutup alert yang masih terbuka.
        aksi: terbuka ? { label: `Tutup ${terbuka} alert terbuka`, jalan: async () => {
          const n = await tutupMassal(rule, `Aturan ${rule.id} dinonaktifkan`)
          load(); tampilkanToast({ teks: `${n} alert dari ${rule.id} ditutup.` })
        } } : null,
      })
    } catch(e) {
      setRules(rs => rs.map(x => x._uuid === rule._uuid ? { ...x, enabled: rule.enabled } : x))
      tampilkanToast({ jenis:'gagal', teks: `Gagal menyimpan status ${rule.name || rule.id}: ${e.message}` })
    }
  }

  const openCreate = () => {
    setEditId(null)
    setForm(EMPTY_RULE())
    setRuleErr(null)
    setShowModal(true)
  }

  const openEdit = (r) => {
    setEditId(r._uuid)
    setForm({
      name: r.name, domain: domainRule(r), scope: r.scope,
      asset_types: r.asset_types || [], exclude: r.exclude || [],
      metric: canonMetric(r.metric),
      comparator: r.comparator ?? '', threshold: r.threshold === '' ? '' : String(r.threshold),
      duration: r.duration == null ? '' : String(r.duration), severity: r.severity,
      ch_email: (r.channels ?? []).includes('email'),
    })
    setRuleErr(null)
    setShowModal(true)
  }

  const submitRule = async () => {
    if (busy) return
    const def = metricDef(form.metric)
    const gagal = (m) => { setRuleErr(m); return true }
    const nama = form.name.trim()
    if (!nama && gagal('Nama aturan wajib diisi.')) return
    if (nama.length < 3 && gagal('Nama aturan minimal 3 karakter.')) return
    if (def?.type === 'num') {
      const t = Number(form.threshold)
      if (String(form.threshold).trim() === '' && gagal('Threshold wajib diisi.')) return
      if (!Number.isFinite(t) && gagal('Threshold harus berupa angka.')) return
      if (def.pct && (t < 0 || t > 100) && gagal('Untuk metrik persen, isi angka 0 sampai 100.')) return
    }
    if (def?.type !== 'event') {
      const d = Number(form.duration)
      if ((!Number.isInteger(d) || d < 1 || d > 1440) && gagal('Durasi diisi angka 1 sampai 1440 menit.')) return
    }
    // Tidak boleh beririsan dengan aturan lain yang metrik dan severity-nya
    // sama (irisanAturan). "CPU>80 Jakarta Router" dan "CPU>80 Jakarta Server"
    // tetap dua aturan sah; "Router" dan "Router + Server" tidak.
    const dup = (rules ?? []).filter(r => r._uuid !== editId)
      .map(r => ({ r, x: irisanAturan(r, form) })).find(o => o.x)
    if (dup) {
      gagal(`Severity ${sevLabel(form.severity)} untuk ${def?.label ?? form.metric} sudah dipakai aturan "${dup.r.name || '(tanpa nama)'}" (${dup.r.id}) yang juga menjangkau ${irisanTeks(dup.x)}. Pilih severity lain, persempit scope/tipe aset, atau edit aturan tersebut.`)
      return
    }
    setRuleErr(null)
    setBusy(true)
    try {
      const channels = []
      if (form.ch_email) channels.push('email')
      const tipe = def?.type ?? 'num'
      const payload = {
        name: nama,
        domain: form.domain,
        scope: form.scope,
        asset_types: form.asset_types,
        exclude: form.exclude,
        metric: form.metric,
        comparator: tipe === 'event' ? null : form.comparator,
        threshold: tipe === 'num' ? Number(form.threshold) : null,
        threshold_value: tipe === 'status' ? form.threshold : null,
        duration_min: tipe === 'event' ? null : Number(form.duration),
        severity: form.severity,
        channels,
      }
      if (editId) {
        await AlertRulesApi.update(editId, payload)
      } else {
        const code = await nextCode(tenantId, 'alert_rules', 'AR')
        await AlertRulesApi.create(tenantId, { code, ...payload, enabled: true })
      }
      load()
      setShowModal(false)
    } catch(e){ setRuleErr(e.message) }
    finally { setBusy(false) }
  }

  // Menghapus tidak bisa dibatalkan, jadi tidak boleh terjadi hanya karena satu
  // klik meleset. Dialognya menyebut NAMA yang akan dihapus — tanpa itu orang
  // menyetujui tanpa tahu persis baris mana yang sedang dipegang.
  const [hapus, setHapus] = useState(null)   // { jenis:'rule'|'window', item }
  useEffect(() => { setTutupAlert(false); setAlasanTutup('') }, [hapus])
  const jalankanHapus = async () => {
    if (busy || !hapus) return
    setBusy(true)
    try {
      if (hapus.jenis === 'rule') {
        // Alert lama tetap ada; hanya ditutup bila pengguna memilihnya.
        const n = tutupAlert && alertTerbukaDari(hapus.item).length
          ? await tutupMassal(hapus.item, alasanTutup.trim() || `Aturan ${hapus.item.id} dihapus`) : 0
        await AlertRulesApi.remove(hapus.item._uuid); load()
        tampilkanToast({ teks: `Aturan ${hapus.item.name || hapus.item.id} dihapus${n ? ` · ${n} alert ditutup` : ''}.` })
      }
      else {
        // Berlaku juga bila tombolnya dipanggil dari luar tabel: hanya
        // Terjadwal yang boleh dihapus.
        if (!bolehMw(hapus.item, 'hapus')) {
          setErr('Jadwal yang sudah berjalan atau selesai tidak bisa dihapus.'); setHapus(null); return
        }
        await Maintenance.remove(hapus.item._uuid)
        setDetail(null)
        Maintenance.list(tenantId).then(d=>setMw(d.map(mwFromDB))).catch(e=>setErr(e.message))
      }
      setHapus(null)
    } catch(e){ setErr(e.message) }
    finally { setBusy(false) }
  }

  // Jadwal yang sedang berjalan hanya boleh diperpanjang: field lain dikunci.
  const [mwAsal, setMwAsal] = useState(null)
  const mwKunci = !!mwAsal && statusWindow(mwAsal) !== 'upcoming'
  const openMwCreate = () => {
    setMwAsal(null)
    setMwEditId(null)
    setMwForm({ name:'', module:'IT', target:'', from:'', to:'', budget:'' })
    setMwErr(null); setShowMwModal(true)
  }
  const openMwEdit = (m) => {
    setMwAsal(m)
    setMwEditId(m._uuid)
    setMwForm({
      name:m.name, module: modulDari(m), target: m.target_code || '__SEMUA__',
      from: m.from_ts ? jamLokal(m.from_ts) : '', to: m.to_ts ? jamLokal(m.to_ts) : '',
      budget: m.budget_idr ?? '', reason: '',
    })
    setMwErr(null); setShowMwModal(true)
  }

  const submitMw = async () => {
    if (busy) return
    const toIso = (v) => (v && v.length === 16 ? `${v}:00+07:00` : v)
    // Berlangsung / Perlu Ditutup: hanya waktu Selesai yang dikirim, dan hanya
    // boleh mundur. Perlu Ditutup yang diperpanjang kembali menjadi Berlangsung
    // karena statusnya dihitung ulang dari waktu.
    if (mwKunci) {
      if (!mwForm.to) { setMwErr('Waktu selesai wajib diisi'); return }
      const baru = new Date(toIso(mwForm.to)).getTime()
      if (baru <= Date.now()) { setMwErr('Selesai tidak boleh lebih awal dari waktu sekarang'); return }
      if (baru <= new Date(mwAsal.to_ts).getTime()) { setMwErr('Selesai baru harus lebih lambat dari jadwal sebelumnya'); return }
      if (!mwForm.reason?.trim()) { setMwErr('Alasan perpanjangan wajib diisi'); return }
      setMwErr(null); setBusy(true)
      try {
        const entri = { type:'extended', ts: new Date().toISOString(), actor: aktor,
          old_to: mwAsal.to_ts, new_to: toIso(mwForm.to), reason: mwForm.reason.trim() }
        await Maintenance.update(mwEditId, { to_ts: toIso(mwForm.to), history: [...riwayatMw(mwAsal), entri] })
        Maintenance.list(tenantId).then(d=>{
          const all = d.map(mwFromDB); setMw(all)
          setDetail(cur => cur && cur._uuid === mwEditId ? all.find(x => x._uuid === mwEditId) : cur)
        }).catch(e=>setErr(e.message))
        setShowMwModal(false)
      } catch(e){ setErr(e.message) }
      finally { setBusy(false) }
      return
    }
    // Tidak ada nilai bawaan pada sasaran. Lupa memilih tidak boleh diam-diam
    // berarti membungkam alert SELURUH modul — itu kesalahan yang tidak
    // bersuara, baru ketahuan saat ada alert penting yang tidak berbunyi.
    if (!mwForm.name.trim()) { setMwErr('Nama jadwal wajib diisi'); return }
    if (!mwForm.target) {
      setMwErr(`Pilih ${modulAktif.satuan.toLowerCase()} lebih dulu — atau pilih "${modulAktif.semua}" bila pekerjaannya memang mencakup seluruh modul`)
      return
    }
    if (!mwForm.from || !mwForm.to) { setMwErr('Tanggal mulai dan selesai wajib diisi'); return }
    if (mwForm.to < mwForm.from) { setMwErr('Selesai tidak boleh lebih awal dari Mulai'); return }
    setMwErr(null)
    setBusy(true)
    try {
      // '' = belum dipilih (sudah ditolak di atas) · '__SEMUA__' = sadar
      // memilih seluruh modul.
      const semua = mwForm.target === '__SEMUA__'
      const t = semua ? null : daftarTarget.find(x => x.code === mwForm.target)
      const payload = {
        name: mwForm.name,
        module: mwForm.module,
        // Kode aset disimpan terpisah dari namanya: kode kuncinya, nama hanya
        // supaya baris tetap terbaca bila asetnya kelak dihapus dari master.
        target_code: semua ? null : (mwForm.target || null),
        target_name: t ? t.name : null,
        // scope tetap diisi agar baris lama dan penyaringan yang sudah ada
        // tidak kehilangan pegangan.
        scope: semua ? modulAktif.semua : (t ? t.code : mwForm.target),
        budget_idr: mwForm.budget === '' ? null : Number(mwForm.budget),
        from_ts: toIso(mwForm.from),
        to_ts: toIso(mwForm.to),
      }
      if (mwEditId) {
        await Maintenance.update(mwEditId, payload)
      } else {
        const code = await nextCode(tenantId, 'maintenance_windows', 'MW')
        const kini = new Date().toISOString()
        await Maintenance.create(tenantId, { code, ...payload, status: 'upcoming', created_at: kini, created_by: aktor,
          history: [{ type:'created', ts: kini, actor: aktor }] })
      }
      Maintenance.list(tenantId).then(d=>setMw(d.map(mwFromDB))).catch(e=>setErr(e.message))
      setShowMwModal(false)
    } catch(e){ setErr(e.message) }
    finally { setBusy(false) }
  }

  // ── Penutupan maintenance ────────────────────────────────────────────────
  // Perkiraan biaya diisi saat menjadwalkan; biaya NYATA baru diketahui setelah
  // pekerjaan selesai dan notanya keluar. Window adalah satu-satunya objek yang
  // ada untuk kedua modul, jadi di sinilah angka nyatanya dicatat — aset IT pun
  // akhirnya punya tempat, bukan hanya kendaraan.
  const [tutup, setTutup] = useState(null)
  const [tutupF, setTutupF] = useState({ cost:'', done:'', note:'', free:false })
  const [tutupErr, setTutupErr] = useState(null)
  const bukaTutup = (m) => {
    // Tanggal sengaja kosong (PRD v1.3): default hari ini membuat pekerjaan
    // yang dicatat terlambat masuk rekap bulan yang salah.
    setTutupF({ cost: m.budget_idr ?? '', done: '', note:'', free:false })
    setTutupErr(null); setTutup(m)
  }
  // Batas tanggal selesai sebenarnya: tidak sebelum Mulai, tidak setelah hari ini.
  const tutupMin = tutup?.from_ts ? tglLokal(tutup.from_ts) : ''
  const tutupMax = tglLokal(new Date())
  const tutupLewat = tutup?.to_ts && tutupF.done ? selisihHari(tutupF.done, tglLokal(tutup.to_ts)) : 0
  const simpanTutup = async () => {
    if (busy) return
    if (!tutupF.done) { setTutupErr('Tanggal selesai sebenarnya wajib diisi'); return }
    if (tutupF.done > tutupMax) { setTutupErr('Tanggal selesai tidak boleh setelah hari ini'); return }
    if (tutupMin && tutupF.done < tutupMin) { setTutupErr('Tanggal selesai tidak boleh sebelum tanggal Mulai'); return }
    // v1.3: 0 hanya boleh lewat centang "Tanpa biaya" (pekerjaan internal).
    if (!tutupF.free && !(Number(tutupF.cost) > 0)) { setTutupErr('Biaya yang sebenarnya wajib diisi'); return }
    setBusy(true)
    try {
      await Maintenance.update(tutup._uuid, {
        status: 'completed',
        // Perkiraan TIDAK ditimpa — selisih rencana vs nyata itu informasinya.
        actual_cost_idr: tutupF.free ? 0 : Number(tutupF.cost),
        done_at: tutupF.done,
        close_note: tutupF.note.trim() || null,
        done_by: aktor,
        history: [...riwayatMw(tutup), { type:'completed', ts: new Date().toISOString(), actor: aktor,
          done_at: tutupF.done, cost: tutupF.free ? 0 : Number(tutupF.cost), reason: tutupF.note.trim() || null }],
      })
      // Window kendaraan ikut mengembalikan status armadanya. Tanpa ini,
      // kendaraan tetap tertahan di Maintenance walau pekerjaannya sudah tutup.
      if (modulDari(tutup) === 'FLEET' && tutup.target_code) {
        const daftar = await Vehicles.list(tenantId)
        const v = (daftar ?? []).find(x => x.code === tutup.target_code)
        if (v && v.admin_status === 'Maintenance') {
          await Vehicles.update(v.id, {
            admin_status:'Aktif', admin_reason:null,
            maintenance_actual_cost_idr: Number(tutupF.cost),
            maintenance_done_at: tutupF.done,
            maintenance_close_note: tutupF.note.trim() || null,
          })
        }
      }
      muatUlangMw(tutup._uuid)
      setTutup(null)
    } catch(e){ setTutupErr(e.message) }
    finally { setBusy(false) }
  }

  // Panel detail ikut menyegarkan isinya setelah aksi dari dalam panel.
  const muatUlangMw = (id) => Maintenance.list(tenantId).then(d=>{
    const all = d.map(mwFromDB); setMw(all)
    setDetail(cur => cur && cur._uuid === id ? all.find(x => x._uuid === id) : cur)
  }).catch(e=>setErr(e.message))

  // ── Batalkan (v1.3) ─────────────────────────────────────────────────────
  // Untuk jadwal yang sudah berjalan tetapi ternyata salah / tidak jadi.
  // Riwayat tetap ada; tidak ada biaya; alert aset kembali dikirim.
  const [batal, setBatal] = useState(null)
  const [batalAlasan, setBatalAlasan] = useState('')
  const [batalErr, setBatalErr] = useState(null)
  const bukaBatal = (m) => { setBatal(m); setBatalAlasan(''); setBatalErr(null) }
  const simpanBatal = async () => {
    if (busy || !batal) return
    if (!bolehMw(batal, 'batalkan')) { setBatalErr('Jadwal ini tidak bisa dibatalkan.'); return }
    if (!batalAlasan.trim()) { setBatalErr('Alasan pembatalan wajib diisi'); return }
    setBusy(true)
    try {
      const kini = new Date().toISOString()
      await Maintenance.update(batal._uuid, {
        status:'cancelled', cancelled_at: kini, cancelled_by: aktor, cancel_reason: batalAlasan.trim(),
        history: [...riwayatMw(batal), { type:'cancelled', ts: kini, actor: aktor, reason: batalAlasan.trim() }],
      })
      muatUlangMw(batal._uuid)
      setBatal(null)
    } catch(e){ setBatalErr(e.message) }
    finally { setBusy(false) }
  }

  // ── Panel Detail ────────────────────────────────────────────────────────
  // Tempat alasan perpanjangan & pembatalan dibaca; tabel tidak menambah kolom.
  const [detail, setDetail] = useState(null)



  const set = (k,v) => { setRuleErr(null); setForm(f=>({...f,[k]:v})) }
  const setMw2 = (k,v) => setMwForm(f=>({...f,[k]:v}))

  return (
    <div>
      {view !== 'maintenance' && (<>
      <div className="page-hdr" style={{display:'flex', alignItems:'flex-end', justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Alert Rules</h1>
          {/* Dihitung dari SELURUH aturan tenant, tidak ikut filter. */}
          <div className="page-sub">{semuaAturan.filter(r=>r.enabled).length} aturan aktif dari {semuaAturan.length} total</div>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={14}/> Buat Aturan Baru
        </button>
      </div>

      {/* Kartu ringkasan — aturan AKTIF per severity. Klik = isi filter Severity. */}
      <div style={{display:'grid', gridTemplateColumns:'repeat(3, minmax(0, 1fr))', gap:12, marginBottom:14}}>
        {kartu.map(k => (
          <div key={k.key} className={`kpi ${k.cls}`} role="button" tabIndex={0}
            aria-pressed={fSev === k.key}
            onClick={() => setFSev(fSev === k.key ? 'all' : k.key)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFSev(fSev === k.key ? 'all' : k.key) } }}
            style={{cursor:'pointer', outline: fSev === k.key ? `2px solid ${k.color}` : 'none', outlineOffset:-2}}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.aktif}</div>
            <div style={{fontSize:10.5, color:'var(--text-300)', marginTop:2}}>
              {k.sub}{k.nonaktif ? ` · ${k.nonaktif} nonaktif` : ''}
            </div>
          </div>
        ))}
      </div>

      {/* Rules table */}
      <div className="card p-[15px] gap-0" style={{padding:0, overflow:'hidden', marginBottom:16}}>
        <div style={{padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:8, flexWrap:'wrap'}}>
          <span className="sect-lbl" style={{marginRight:6}}>Aturan Alert</span>
          <div style={{position:'relative'}}>
            <Search size={13} style={{position:'absolute', left:9, top:8, color:'var(--text-300)'}}/>
            <input className="input" aria-label="Cari nama aturan" placeholder="Cari nama aturan…" value={cari}
              onChange={e => setCari(e.target.value)}
              style={{...FILTER_STYLE, cursor:'text', width:220, paddingLeft:28}}/>
          </div>
          <select className="select w-full" aria-label="Saring domain" value={fDomain} onChange={e => setFDomain(e.target.value)} style={FILTER_STYLE}>
            <option value="all">Semua domain</option>
            {domainBoleh.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
          <select className="select w-full" aria-label="Saring status" value={fStatus} onChange={e => setFStatus(e.target.value)} style={FILTER_STYLE}>
            <option value="all">Semua status</option>
            <option value="on">Aktif</option>
            <option value="off">Nonaktif</option>
          </select>
          <select className="select w-full" aria-label="Saring severity" value={fSev} onChange={e => setFSev(e.target.value)} style={FILTER_STYLE}>
            <option value="all">Semua severity</option>
            {SEV_KARTU.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
          {filterAktif && (
            <button className="btn btn-sm-ghost" style={{fontSize:11}} onClick={resetFilter}>
              <RotateCcw size={11}/> Reset
            </button>
          )}
          <span style={{marginLeft:'auto', fontSize:11, color:'var(--text-300)'}}>{tersaring.length} dari {semuaAturan.length} aturan</span>
        </div>
        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead>
              <tr>
                <th style={{width:36}}>#</th>
                <th>Nama Aturan</th><th>Domain</th><th>Scope</th><th>Kondisi</th>
                <th>Durasi</th><th>Severity</th><th>Channel</th><th>Status</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rules===null && <tr><td colSpan={10} style={{textAlign:'center', color:'var(--text-300)'}}>{err ? `Gagal memuat: ${err}` : 'Memuat data…'}</td></tr>}
              {rules!==null && rules.length===0 && <tr><td colSpan={10} style={{textAlign:'center', color:'var(--text-300)'}}>Belum ada aturan alert. Klik <b>Buat Aturan Baru</b> untuk mulai.</td></tr>}
              {rules!==null && rules.length>0 && tersaring.length===0 && (
                <tr><td colSpan={10} style={{textAlign:'center', color:'var(--text-300)'}}>
                  Tidak ada aturan yang cocok dengan filter. <button className="btn btn-sm-ghost" onClick={resetFilter}>Reset</button>
                </td></tr>
              )}
              {tampil.map((r, i)=>(
                <tr key={r._uuid}>
                  <td><span className="mono" style={{color:'var(--text-300)', fontSize:11}}>{(halaman - 1) * PER_HALAMAN + i + 1}</span></td>
                  <td>
                    <div style={{color:'var(--text-100)', fontWeight:500}}>{r.name}</div>
                    <div style={{fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)'}}>{r.id}</div>
                    {/* Aturan yang tersimpan sebelum cek irisan v1.2 bisa saja
                        sudah beririsan. Tetap berjalan (engine memakai threshold
                        paling ketat), tetapi ditandai supaya dirapikan. */}
                    {(beririsan[r._uuid] ?? []).length > 0 && (
                      <div style={{fontSize:10.5, color:'var(--warn)', marginTop:3, maxWidth:240, lineHeight:1.45}}
                        title={beririsan[r._uuid].map(o => `${o.id}: ${irisanTeks(o.x)}`).join('\n')}>
                        Beririsan dengan {beririsan[r._uuid].map(o => o.id).join(', ')} — rapikan supaya threshold-nya jelas
                      </div>
                    )}
                  </td>
                  <td><span className="tag">{domainOf(domainRule(r)).label}</span></td>
                  <td>
                    <span className="tag">{r.scope}</span>
                    {((r.asset_types ?? []).length > 0 || (r.exclude ?? []).length > 0) && (
                      <div style={{fontSize:10.5, color:'var(--text-300)', marginTop:3}}>
                        {(r.asset_types ?? []).join(', ')}
                        {(r.asset_types ?? []).length > 0 && (r.exclude ?? []).length > 0 ? ' · ' : ''}
                        {(r.exclude ?? []).length > 0 ? `${r.exclude.length} aset dikecualikan` : ''}
                      </div>
                    )}
                  </td>
                  <td>
                    <span style={{fontSize:12, color:'var(--text-100)'}}>{kondisiTeks(r.metric, r.comparator, r.threshold)}</span>
                  </td>
                  <td><span className="mono" style={{color:'var(--text-300)'}}>{r.duration ? `${r.duration}m` : '—'}</span></td>
                  <td>{sevBadge[r.severity]}</td>
                  <td>
                    <div style={{display:'flex', gap:4, flexWrap:'wrap'}}>
                      {(r.channels ?? []).length === 0 && <span style={{color:'var(--text-300)'}}>—</span>}
                      {(r.channels ?? []).map(c=>(
                        <span key={c} className="tag" style={{fontSize:9.5, textTransform:'capitalize'}}>{c}</span>
                      ))}
                    </div>
                  </td>
                  <td style={{whiteSpace:'nowrap'}}>
                    <input type="checkbox" aria-label={`Aktifkan aturan ${r.id}`} checked={r.enabled} onChange={()=>toggleRule(r)} role="switch" className="input" style={{verticalAlign:'middle'}} />
                    <span style={{fontSize:11, marginLeft:6, color: r.enabled ? 'var(--up)' : 'var(--text-300)', verticalAlign:'middle'}}>
                      {r.enabled ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td>
                    <div style={{display:'flex', gap:4}}>
                      <button className="btn btn-sm-icon-ghost" aria-label="Edit" onClick={()=>openEdit(r)} disabled={busy}><Edit2 size={12}/></button>
                      <button className="btn btn-sm-icon-ghost" aria-label="Hapus" style={{color:'var(--down)'}} onClick={()=>setHapus({ jenis:'rule', item:r })} disabled={busy}><Trash2 size={12}/></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
        {jmlHalaman > 1 && (
          <div style={{display:'flex', justifyContent:'center', alignItems:'center', gap:6, padding:'10px 0', borderTop:'1px solid var(--border-dim)'}}>
            <button className="btn btn-sm-ghost" disabled={halaman === 1} onClick={() => setHalaman(h => h - 1)}>PREV</button>
            {Array.from({ length: jmlHalaman }, (_, i) => i + 1).map(n => (
              <button key={n} className={`btn ${n === halaman ? 'btn-sm-primary' : 'btn-sm-ghost'}`} onClick={() => setHalaman(n)}>{n}</button>
            ))}
            <button className="btn btn-sm-ghost" disabled={halaman === jmlHalaman} onClick={() => setHalaman(h => h + 1)}>NEXT</button>
          </div>
        )}
      </div>

      {onNavigate && product !== 'esthink' && (
        <div className="card p-[15px] gap-0" style={{display:'flex', alignItems:'center', gap:12, flexWrap:'wrap'}}>
          <Calendar size={14} style={{color:'var(--cyan)', flexShrink:0}}/>
          <span style={{fontSize:12, color:'var(--text-200)', flex:'1 1 360px'}}>
            Maintenance Window sekarang ada di halaman <b>Maintenance Schedule</b>, bersama jadwal preventive maintenance IT, Fleet, dan Building. Perilakunya tidak berubah: selama window berlangsung, notifikasi alert asetnya dibungkam dan downtime-nya tidak dihitung.
          </span>
          <button className="btn btn-sm-outline" onClick={() => onNavigate('maint-schedule')}>Buka Maintenance Schedule</button>
        </div>
      )}
      </>)}

      {/* Maintenance windows */}
      {view === 'maintenance' && (
      <div className="card p-[15px] gap-0" style={{padding:0, overflow:'hidden'}}>
        <div style={{padding:'12px 16px 10px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', justifyContent:'space-between'}}>
          <div style={{display:'flex', alignItems:'center', gap:7}}>
            <Calendar size={13} style={{color:'var(--cyan)'}}/>
            <span className="sect-lbl">Maintenance Window</span>
            <span style={{fontSize:11, color:'var(--text-300)', marginLeft:6}}>
              Periode blackout: selama berlangsung, notifikasi alert asetnya dibungkam dan downtime-nya tidak dihitung. Tiket dibuat otomatis 7 hari sebelum mulai.
            </span>
          </div>
          <button className="btn btn-sm-outline" onClick={openMwCreate}><Plus size={12}/> Buat Jadwal Baru</button>
        </div>
        <div className="table-container"><table className="table dtable">
          <thead>
            <tr><th>#</th><th>Nama</th><th>Modul</th><th>Aset / Armada</th><th>Mulai</th><th>Selesai</th><th>Perkiraan Biaya</th><th>Biaya Aktual</th><th>Status</th><th>Tiket</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {mw===null && <tr><td colSpan={11} style={{textAlign:'center', color:'var(--text-300)'}}>{err ? `Gagal memuat: ${err}` : 'Memuat data…'}</td></tr>}
            {mw!==null && mw.length===0 && <tr><td colSpan={11} style={{textAlign:'center', color:'var(--text-300)'}}>Belum ada maintenance window.</td></tr>}
            {(mw ?? []).map((m, i)=>(
              <tr key={m._uuid} onClick={()=>setDetail(m)} style={{cursor:'pointer'}} title="Klik untuk melihat detail">
                <td className="mono" style={{fontSize:11, color:'var(--text-300)'}}>{i + 1}</td>
                <td style={{color:'var(--text-100)', fontWeight:500}}>{m.name}</td>
                <td><span className="tag">{MODUL_MW.find(x=>x.key===modulDari(m))?.label || '—'}</span></td>
                <td style={{fontSize:11.5,color:'var(--text-200)'}}>
                  {m.target_code
                    ? <span className="mono" style={{fontSize:11}} title={m.target_name || ''}>{m.target_code}</span>
                    : <span style={{color:'var(--text-300)'}}>{m.scope}</span>}
                </td>
                <td><span className="mono" style={{fontSize:11.5}}>{m.from}</span></td>
                <td><span className="mono" style={{fontSize:11.5}}>{m.to}</span></td>
                <td className="mono" style={{fontSize:11, color: m.budget_idr ? 'var(--text-200)' : 'var(--text-300)'}}>
                  {m.budget_idr ? idr(Number(m.budget_idr)) : '—'}
                </td>
                <td className="mono" style={{fontSize:11}}>
                  {Number(m.actual_cost_idr) === 0 && statusWindow(m) === 'completed' ? (
                    <span title={m.done_at ? `Selesai ${m.done_at}` : ''}>Rp 0 <span style={{fontSize:9.5, color:'var(--text-300)'}}>tanpa biaya</span></span>
                  ) : m.actual_cost_idr ? (
                    <span title={m.done_at ? `Selesai ${m.done_at}` : ''}>
                      {idr(Number(m.actual_cost_idr))}
                      {m.budget_idr ? (
                        <span style={{fontSize:9.5, marginLeft:5,
                          color: Number(m.actual_cost_idr) > Number(m.budget_idr) ? 'var(--down)' : 'var(--up)'}}>
                          {selisihTeks(m.actual_cost_idr, m.budget_idr)}
                        </span>
                      ) : null}
                    </span>
                  ) : <span style={{color:'var(--text-300)'}}>—</span>}
                </td>
                <td>{(() => {
                  const st = statusWindow(m)
                  const s = STATUS_MW[st]
                  const nPanjang = riwayatMw(m).filter(h => h.type === 'extended').length
                  return (
                    <span style={{display:'inline-flex', alignItems:'center', gap:5}}>
                      <span className={`badge ${s.cls}`}
                        title={st === 'overdue' ? `Rencana selesai ${m.to} sudah lewat — biaya nyatanya belum dicatat` : undefined}>
                        {s.label}
                      </span>
                      {/* Penanda: ada alasan yang bisa dibaca di panel Detail */}
                      {(st === 'cancelled' || nPanjang > 0) && (
                        <Info size={12} style={{color:'var(--text-300)'}}
                          aria-label={st === 'cancelled' ? 'Ada alasan pembatalan' : `Diperpanjang ${nPanjang}×`}/>
                      )}
                    </span>
                  )
                })()}</td>
                {/* Tiket otomatis H-7 sebelum mulai; ditutup saat window selesai/dibatalkan. */}
                <td onClick={e=>e.stopPropagation()} style={{cursor:'default', whiteSpace:'nowrap'}}>{(() => {
                  const t = mwTickets[m.code]
                  if (t) return (
                    <button className="btn btn-sm-ghost" style={{fontSize:11, fontFamily:'var(--font-mono)', color:'var(--cyan)', padding:'2px 6px'}}
                      title="Buka di Ticketing" onClick={()=>onNavigate?.('ticket-all', { module: modulDari(m) === 'FLEET' ? 'Fleet' : 'IT' })}>
                      {t.code} <span style={{color:'var(--text-300)'}}>· {LABEL_TIKET[t.status] || t.status}</span>
                    </button>
                  )
                  const st = statusWindow(m)
                  if (st === 'completed' || st === 'cancelled' || !m.from_ts) return <span style={{color:'var(--text-300)'}}>—</span>
                  return <span style={{fontSize:10.5, color:'var(--text-300)'}} title={`Tiket dibuat otomatis ${H_MINUS} hari sebelum mulai`}>otomatis {new Date(windowTicketDate(m) + 'T00:00:00+07:00').toLocaleDateString('id-ID', { day:'numeric', month:'short', year:'numeric' })}</span>
                })()}</td>
                <td onClick={e=>e.stopPropagation()} style={{cursor:'default'}}>
                  {bolehMw(m, 'selesaikan') && (
                    <button className="btn btn-sm-ghost" style={{fontSize:11, color:'var(--up)'}}
                      onClick={()=>bukaTutup(m)} disabled={busy}>Selesaikan</button>
                  )}
                  {bolehMw(m, 'edit') && (
                    <button className="btn btn-sm-ghost" style={{fontSize:11}} onClick={()=>openMwEdit(m)} disabled={busy}
                      title={statusWindow(m) === 'upcoming' ? undefined : 'Perpanjang waktu selesai'}>Edit</button>
                  )}
                  {bolehMw(m, 'batalkan') && (
                    <button className="btn btn-sm-ghost" style={{fontSize:11, color:'var(--down)'}} onClick={()=>bukaBatal(m)} disabled={busy}>Batalkan</button>
                  )}
                  {bolehMw(m, 'hapus') && (
                    <button className="btn btn-sm-ghost" style={{fontSize:11, color:'var(--down)'}} onClick={()=>setHapus({ jenis:'window', item:m })} disabled={busy}>Hapus</button>
                  )}
                  <button className="btn btn-sm-ghost" style={{fontSize:11}} onClick={()=>setDetail(m)}>Detail</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
      )}

      {/* Create / Edit Rule Modal */}
      {showModal && (() => {
        const def = metricDef(form.metric)
        const tipe = def?.type ?? 'num'
        const dom = domainOf(form.domain)
        // Metrik disaring menurut tipe aset terpilih: Disk Usage tidak muncul
        // bila yang dipilih hanya Switch, karena switch memang tidak
        // mengeluarkan nilainya (B1).
        const metrikList = metricsForTypes(form.domain, form.asset_types)
        const scopeList = [...new Set([dom.semua, ...siteOpts, form.scope].filter(Boolean))]
        const tipeOpts = tipeAsetDomain(form.domain)

        // ── Pratinjau dampak (A3a) ──────────────────────────────────────
        // Aset yang disasar aturan ini: site + tipe aset − pengecualian.
        const semuaSite = form.scope === dom.semua
        const sasaran = form.domain !== 'IT' ? [] : assets.filter(a =>
          (semuaSite || a.site === form.scope)
          && (!form.asset_types.length || form.asset_types.includes(a.type))
          && !form.exclude.includes(a.code))
        // Aset yang tipenya tidak didukung metrik ini DILEWATI engine. Dihitung
        // terpisah supaya tidak terlihat seolah aturannya menjangkau semuanya.
        const didukung = sasaran.filter(a => metricAppliesTo(def, a.type))
        const takDidukung = sasaran.length - didukung.length
        // Perkiraan pemicu hanya untuk metrik yang nilainya memang ada di
        // prototype. Metrik lain sengaja TIDAK ditebak.
        const bisaPerkirakan = form.metric === 'cpu_utilization' && tipe === 'num'
          && String(form.threshold).trim() !== ''
        const memicu = bisaPerkirakan
          ? didukung.filter(a => {
              const v = Number(a.util)
              if (!Number.isFinite(v)) return false
              const t = Number(form.threshold)
              return form.comparator === '>' ? v > t : form.comparator === '>=' ? v >= t
                : form.comparator === '<' ? v < t : form.comparator === '<=' ? v <= t : false
            }).length
          : null
        const persenMemicu = memicu != null && didukung.length
          ? Math.round((memicu / didukung.length) * 100) : null
        const terlaluLuas = memicu != null
          && (memicu > AMBANG_ALERT || (persenMemicu != null && persenMemicu > AMBANG_PERSEN))
        const lengkap = form.name.trim() && (tipe !== 'num' || String(form.threshold).trim() !== '')
          && (tipe === 'event' || String(form.duration).trim() !== '')
        const nilaiTeks = tipe === 'status'
          ? (def.values.find(v => v.v === form.threshold)?.l ?? form.threshold)
          : `${form.threshold}${satuan(def)}`
        return (
        <div className="modal-back" onClick={()=>setShowModal(false)}>
          <div ref={modalRef} tabIndex={-1} className="modal" role="dialog" aria-modal="true" aria-label={editId ? 'Edit Aturan Alert' : 'Buat Aturan Alert'} onClick={e=>e.stopPropagation()}>
            <div className="modal-hdr">
              <div>
                {editId && <div className="mono" style={{fontSize:10.5, color:'var(--text-300)'}}>{(rules ?? []).find(r => r._uuid === editId)?.id}</div>}
                <h2 className="modal-title">{editId ? (form.name || 'Edit Aturan Alert') : 'Buat Aturan Alert Baru'}</h2>
                {!editId && <div style={{fontSize:11.5, color:'var(--text-300)', marginTop:2}}>Tambahkan aturan peringatan baru untuk ditampilkan di sisi pengguna.</div>}
              </div>
              <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={()=>setShowModal(false)}><X size={15}/></button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Nama Aturan</label>
                <input className="input" aria-label="Nama Aturan" value={form.name} onChange={e=>set('name',e.target.value)} placeholder="Ex. CPU Kritis Router Core"/>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Domain</label>
                  <select className="select w-full" aria-label="Domain" value={form.domain} disabled={!!editId}
                    onChange={e=>{ const d = domainOf(e.target.value); const m = metricsOf(d.key)[0]
                      setRuleErr(null)
                      setForm(f=>({ ...f, domain:d.key, scope:d.semua, metric:m.key, ...defaultsFor(m) })) }}>
                    {domainBoleh.map(d=><option key={d.key} value={d.key}>{d.label}</option>)}
                  </select>
                  {editId && <div style={{fontSize:10.5, color:'var(--text-300)', marginTop:4}}>Untuk domain lain, buat aturan baru.</div>}
                </div>
                <div className="form-group">
                  <label className="form-label">Scope</label>
                  <select className="select w-full" aria-label="Scope" value={form.scope} onChange={e=>set('scope',e.target.value)}>
                    {scopeList.map(x=><option key={x}>{x}</option>)}
                  </select>
                </div>
              </div>

              {/* Tipe aset (A2) — threshold CPU router tidak sama dengan server,
                  jadi satu aturan untuk semua jenis aset jarang benar. */}
              <div className="form-group">
                <label className="form-label">Tipe Aset <span style={{color:'var(--text-300)',fontWeight:400}}>— kosong berarti semua tipe</span></label>
                <div style={{display:'flex',flexWrap:'wrap',gap:6}}>
                  {tipeOpts.map(t => {
                    const dipilih = form.asset_types.includes(t)
                    const cocok = metricAppliesTo(def, t)
                    return (
                      <button key={t} type="button"
                        title={cocok ? '' : `${def?.label ?? form.metric} tidak tersedia untuk ${t}`}
                        onClick={() => { setRuleErr(null); setForm(f => ({ ...f,
                          asset_types: f.asset_types.includes(t)
                            ? f.asset_types.filter(x => x !== t) : [...f.asset_types, t] })) }}
                        style={{fontSize:11,padding:'3px 10px',borderRadius:12,cursor:'pointer',
                          background: dipilih ? 'var(--cyan-dim)' : 'var(--bg-overlay)',
                          border:`1px solid ${dipilih ? 'var(--cyan)' : 'var(--border-base)'}`,
                          color: dipilih ? 'var(--cyan)' : cocok ? 'var(--text-200)' : 'var(--text-300)',
                          opacity: cocok ? 1 : .55, fontFamily:'var(--font-body)'}}>
                        {t}{!cocok ? ' ✕' : ''}
                      </button>
                    )
                  })}
                </div>
                {form.asset_types.some(t => !metricAppliesTo(def, t)) && (
                  <div style={{fontSize:10.5,color:'var(--warn)',marginTop:5,lineHeight:1.5}}>
                    {def?.label} tidak tersedia untuk {form.asset_types.filter(t => !metricAppliesTo(def, t)).join(', ')} —
                    aset bertipe itu akan dilewati engine, bukan menghasilkan alert.
                  </div>
                )}
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Metrik</label>
                  <select className="select w-full" aria-label="Metrik" value={form.metric}
                    onChange={e=>{ const m = metricDef(e.target.value); setRuleErr(null)
                      setForm(f=>({ ...f, metric:e.target.value, ...defaultsFor(m) })) }}>
                    {metrikList.map(m=><option key={m.key} value={m.key}>{m.label}{m.src !== 'raw' ? ' (dihitung)' : ''}</option>)}
                    {!def && <option value={form.metric}>{form.metric} (tidak ada di katalog metrik)</option>}
                  </select>
                  {def && (
                    <div style={{fontSize:10.5, color:'var(--text-300)', marginTop:4, lineHeight:1.5}}>
                      <span className="mono">{def.key}</span>
                      {def.src === 'formula' && ' · calculated metric'}
                      {def.src === 'turunan' && <> · dari <span className="mono">{def.from.join(', ')}</span></>}
                      {def.note ? ` · ${def.note}` : ''}
                    </div>
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label">Severity</label>
                  <select className="select w-full" aria-label="Severity" value={form.severity} onChange={e=>set('severity',e.target.value)}>
                    {SEVERITIES.map(x=><option key={x} value={x}>{sevLabel(x)}</option>)}
                  </select>
                </div>
              </div>
              {tipe !== 'event' && (
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Komparator</label>
                    <select className="select w-full" aria-label="Komparator" value={form.comparator} onChange={e=>set('comparator',e.target.value)}>
                      {COMPARATORS_BY_TYPE[tipe].map(c=><option key={c} value={c}>{comparatorLabel(c)}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">{tipe === 'status' ? 'Nilai' : `Threshold${def?.unit ? ` (${def.unit})` : ''}`}</label>
                    {tipe === 'status'
                      ? <select className="select w-full" aria-label="Nilai" value={form.threshold} onChange={e=>set('threshold',e.target.value)}>
                          {def.values.map(v=><option key={v.v} value={v.v}>{v.l}</option>)}
                        </select>
                      : <input className="input" aria-label="Threshold" inputMode="decimal" value={form.threshold} onChange={e=>set('threshold',e.target.value)} placeholder="Ex. 90"/>}
                  </div>
                </div>
              )}
              {tipe !== 'event' && (
                <div className="form-group">
                  <label className="form-label">Durasi ("for" clause) — menit</label>
                  <input className="input" aria-label="Durasi (menit)" inputMode="numeric" value={form.duration} onChange={e=>set('duration',e.target.value)} placeholder="Ex. 5"/>
                </div>
              )}
              {tipe === 'event' && (
                <div style={{fontSize:11, color:'var(--text-300)', marginBottom:12, lineHeight:1.5}}>
                  Metrik ini berupa kejadian — alert langsung dibuat begitu terjadi, tanpa threshold dan durasi.
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Channel Notifikasi</label>
                <div style={{display:'flex', gap:16, marginTop:6}}>
                  {/* MVP: baru Email yang bisa dikirim. Telegram & Webhook menyusul. */}
                  {[['ch_email','Email']].map(([k,l])=>(
                    <label key={k} style={{display:'flex', alignItems:'center', gap:7, cursor:'pointer', fontSize:13, color:'var(--text-200)'}}>
                      <input type="checkbox" checked={form[k]} onChange={e=>set(k,e.target.checked)} role="switch" className="input" />
                      {l}
                    </label>
                  ))}
                </div>
              </div>
              <div style={{
                padding:'10px 12px', background:'var(--bg-overlay)', border:'1px solid var(--border-base)',
                borderRadius:5, fontSize:12, color:'var(--text-200)', lineHeight:1.6
              }}>
                <div style={{color:'var(--text-300)', fontSize:10, marginBottom:4, textTransform:'uppercase', letterSpacing:'.08em'}}>Preview Aturan</div>
                {!lengkap ? (
                  <span style={{color:'var(--text-300)'}}>Lengkapi semua field terlebih dahulu</span>
                ) : (
                  <>
                    Kirim alert <b style={{color:sevColor[form.severity]}}>{sevLabel(form.severity)}</b>
                    {form.ch_email ? <> lewat <b>Email</b></> : <> di Alert Center</>}
                    {' '}kalau <b>{def?.label ?? form.metric}</b>{' '}
                    {tipe === 'event'
                      ? <><b>terjadi</b> di <b>{form.scope}</b></>
                      : <>di <b>{form.scope}</b> <b>{KATA_KOMPARATOR[form.comparator] ?? form.comparator} {nilaiTeks}</b> selama <b>{form.duration} menit</b></>}.
                  </>
                )}
              </div>

              {/* ── Pratinjau dampak (A3a) ──────────────────────────────────
                  Satu salah ketik threshold pada scope "Semua Site" bisa
                  menerbitkan ratusan alert sekaligus. Jauh lebih murah
                  memperlihatkan dampaknya sebelum disimpan daripada
                  membersihkannya setelah terbit. */}
              {form.domain === 'IT' && (
                <div style={{marginTop:12, padding:'10px 12px', borderRadius:5, fontSize:11.5, lineHeight:1.65,
                  background: terlaluLuas ? 'var(--warn-dim)' : 'var(--bg-overlay)',
                  border:`1px solid ${terlaluLuas ? 'rgba(245,158,11,.45)' : 'var(--border-base)'}`}}>
                  <div style={{color:'var(--text-300)', fontSize:10, marginBottom:4, textTransform:'uppercase', letterSpacing:'.08em'}}>
                    Dampak Aturan
                  </div>
                  Menyasar <b>{sasaran.length} aset</b>
                  {form.exclude.length ? <> (setelah {form.exclude.length} pengecualian)</> : null}.
                  {takDidukung > 0 && (
                    <> <b style={{color:'var(--warn)'}}>{takDidukung}</b> tidak mendukung metrik ini dan akan dilewati.</>
                  )}
                  {memicu != null ? (
                    <> Dari {didukung.length} sisanya, <b style={{color: terlaluLuas ? 'var(--down)' : 'var(--text-100)'}}>
                      {memicu} memicu alert sekarang</b>{persenMemicu != null ? ` (${persenMemicu}%)` : ''}.</>
                  ) : (
                    <> Perkiraan jumlah pemicu belum tersedia untuk metrik ini di prototype.</>
                  )}
                  {terlaluLuas && (
                    <div style={{marginTop:6, color:'var(--warn)'}}>
                      Melewati ambang kewajaran ({AMBANG_PERSEN}% aset atau {AMBANG_ALERT} alert).
                      Periksa lagi threshold dan scope-nya sebelum menyimpan.
                    </div>
                  )}
                  {sasaran.length === 0 && (
                    <div style={{marginTop:6, color:'var(--warn)'}}>
                      Tidak ada aset yang disasar — aturan ini tidak akan pernah berbunyi.
                    </div>
                  )}
                </div>
              )}

              {/* ── Pengecualian aset (A1) ──────────────────────────────────
                  Menggantikan rule per perangkat: "semua router KECUALI
                  RTR-LAB-01" diselesaikan di sini, bukan dengan aturan baru
                  yang nanti jadi yatim begitu perangkatnya di-decom. */}
              {form.domain === 'IT' && sasaran.length + form.exclude.length > 0 && (
                <div className="form-group" style={{marginTop:12}}>
                  <label className="form-label" htmlFor="pengecualian">
                    Pengecualian Aset <span style={{color:'var(--text-300)',fontWeight:400}}>— opsional</span>
                  </label>
                  <select className="select w-full" id="pengecualian" value=""
                    onChange={e => { if (e.target.value) {
                      setForm(f => ({ ...f, exclude: [...f.exclude, e.target.value] })) } }}>
                    <option value="">— tambah aset yang dikecualikan —</option>
                    {sasaran.map(a => <option key={a.code} value={a.code}>{a.code} · {a.name} ({a.type})</option>)}
                  </select>
                  {form.exclude.length > 0 && (
                    <div style={{display:'flex',flexWrap:'wrap',gap:6,marginTop:7}}>
                      {form.exclude.map(code => {
                        const a = assets.find(x => x.code === code)
                        return (
                          <span key={code} style={{display:'inline-flex',alignItems:'center',gap:6,fontSize:10.5,
                            padding:'3px 9px',borderRadius:12,background:'var(--bg-overlay)',
                            border:'1px solid var(--border-base)',color:'var(--text-200)',fontFamily:'var(--font-mono)'}}>
                            {a ? a.name : code}
                            <button onClick={() => setForm(f => ({ ...f, exclude: f.exclude.filter(x => x !== code) }))}
                              aria-label={`Batalkan pengecualian ${code}`}
                              style={{background:'none',border:'none',padding:0,cursor:'pointer',display:'flex',color:'var(--text-300)'}}>
                              <X size={10}/>
                            </button>
                          </span>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
            {ruleErr && (
              <div role="alert" style={{padding:'0 16px 4px', fontSize:11.5, color:'var(--down)', lineHeight:1.5}}>{ruleErr}</div>
            )}
            <div className="modal-ftr">
              <button className="btn btn-outline" onClick={()=>{ setShowModal(false); setKonfirmasiLuas(false) }}>Batal</button>
              {/* Konfirmasi dua langkah bila sasarannya terlalu luas. */}
              {terlaluLuas && !konfirmasiLuas ? (
                <button className="btn btn-primary" onClick={()=>setKonfirmasiLuas(true)} disabled={busy}
                  style={{background:'var(--warn)', borderColor:'var(--warn)'}}>
                  <Bell size={13}/> Tetap simpan — {memicu} alert akan terbit
                </button>
              ) : (
                <button className="btn btn-primary" onClick={submitRule} disabled={busy}>
                  <Bell size={13}/> {terlaluLuas ? 'Saya mengerti, simpan' : editId ? 'Simpan' : 'Simpan Aturan'}
                </button>
              )}
            </div>
          </div>
        </div>
        )
      })()}

      {/* Konfirmasi hapus — satu dialog untuk aturan maupun jadwal */}
      {hapus && (() => {
        const w = hapus.jenis === 'window'
        const it = hapus.item
        return (
          <div className="modal-back" onClick={()=>!busy && setHapus(null)}>
            <div className="modal" role="alertdialog" aria-modal="true" aria-label="Konfirmasi hapus"
              style={{maxWidth:430}} onClick={e=>e.stopPropagation()}>
              <div className="modal-hdr">
                <h2 className="modal-title">Konfirmasi Hapus</h2>
                <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={()=>setHapus(null)}><X size={15}/></button>
              </div>
              <div className="modal-body">
                {/* Pertanyaannya menyebut ASET yang bersangkutan, bukan sekadar
                    "jadwal ini" — supaya yang menyetujui tahu persis apa yang
                    hilang tanpa harus menoleh ke baris di belakang dialog. */}
                <div style={{fontSize:12.5, color:'var(--text-100)', lineHeight:1.6, marginBottom:7}}>
                  {w
                    ? <>Apakah Anda yakin akan menghapus jadwal maintenance{' '}
                        <b>{it.target_name || it.target_code || it.scope}</b> ini?</>
                    : <>Apakah Anda yakin akan menghapus aturan alert <b>{it.name || '(tanpa nama)'}</b> ini?</>}
                </div>
                <div style={{fontSize:11.5, color:'var(--text-300)', lineHeight:1.6}}>
                  {w ? (
                    <>
                      <b style={{color:'var(--text-200)'}}>{it.name || '(tanpa nama)'}</b>
                      <br/>{it.target_code ? <>{it.target_code} · </> : null}{it.from} → {it.to}
                      <br/>
                      Alert aset ini tidak akan dibungkam pada rentang tersebut, dan jadwalnya hilang dari kolom Servis Berikutnya.
                    </>
                  ) : (
                    <>
                      {it.id} · {kondisiTeks(it.metric, it.comparator, it.threshold)} · {it.scope}
                      <br/>
                      Aturan ini berhenti memantau. Alert yang sudah terbit di Alert Center tidak ikut terhapus.
                    </>
                  )}
                  {/* Tawaran tutup massal (PRD v1.2): alert lama tetap ada kecuali
                      pengguna memilih menutupnya, dengan alasan yang tercatat. */}
                  {!w && alertTerbukaDari(it).length > 0 && (
                    <div style={{marginTop:10, padding:'8px 10px', borderRadius:6, background:'var(--bg-overlay)', border:'1px solid var(--border-base)'}}>
                      <label style={{display:'flex', gap:7, alignItems:'flex-start', fontSize:12, color:'var(--text-100)', cursor:'pointer'}}>
                        <input className="input" type="checkbox" checked={tutupAlert} onChange={e => setTutupAlert(e.target.checked)} style={{marginTop:2}}/>
                        Tutup juga {alertTerbukaDari(it).length} alert yang masih terbuka dari aturan ini?
                      </label>
                      {tutupAlert && (
                        <input className="input" aria-label="Alasan penutupan" value={alasanTutup} onChange={e => setAlasanTutup(e.target.value)}
                          placeholder={`Alasan, mis. "Aturan ${it.id} dihapus"`}
                          style={{...FILTER_STYLE, cursor:'text', width:'100%', marginTop:7, boxSizing:'border-box'}}/>
                      )}
                    </div>
                  )}
                  <br/><br/>Tindakan ini tidak bisa dibatalkan.
                </div>
              </div>
              <div className="modal-ftr">
                <button className="btn btn-outline" onClick={()=>setHapus(null)} disabled={busy}>Batal</button>
                <button className="btn btn-destructive" onClick={jalankanHapus} disabled={busy}>
                  <Trash2 size={13}/> {busy ? 'Menghapus…' : 'Hapus'}
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Modal penutupan maintenance — tempat biaya NYATA dicatat */}
      {tutup && (
        <div className="modal-back" onClick={()=>!busy && setTutup(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Selesaikan Maintenance" onClick={e=>e.stopPropagation()}>
            <div className="modal-hdr">
              <h2 className="modal-title">Selesaikan Maintenance</h2>
              <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={()=>setTutup(null)}><X size={15}/></button>
            </div>
            <div className="modal-body">
              <div style={{fontSize:11.5, color:'var(--text-300)', lineHeight:1.6, marginBottom:12}}>
                <b style={{color:'var(--text-100)'}}>{tutup.name}</b>
                {tutup.target_code ? <> · {tutup.target_code}</> : <> · {tutup.scope}</>}
                {modulDari(tutup) === 'FLEET' && tutup.target_code &&
                  ' — kendaraan ini akan kembali berstatus Aktif dan bisa dijadwalkan trip lagi.'}
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Tanggal Selesai Sebenarnya</label>
                  <input className="input" type="date" aria-label="Tanggal Selesai Sebenarnya" value={tutupF.done}
                    min={tutupMin || undefined} max={tutupMax}
                    onChange={e=>setTutupF(f=>({...f, done:e.target.value}))}/>
                  {tutupLewat > 0 && (
                    <div style={{fontSize:10.5, color:'var(--text-300)', marginTop:5}}>Melewati jadwal {tutupLewat} hari</div>
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label">Biaya Sebenarnya (Rp)</label>
                  <input className="input" type="number" min={0} aria-label="Biaya Sebenarnya" value={tutupF.free ? 0 : tutupF.cost}
                    disabled={tutupF.free}
                    onChange={e=>setTutupF(f=>({...f, cost:e.target.value}))} placeholder="mis. 5200000"/>
                  <label style={{display:'flex', alignItems:'center', gap:6, fontSize:11, color:'var(--text-200)', marginTop:6, cursor:'pointer'}}>
                    <input className="input" type="checkbox" checked={tutupF.free} style={{width:'auto', margin:0, flex:'none'}}
                      onChange={e=>setTutupF(f=>({...f, free:e.target.checked}))}/>
                    Tanpa biaya (dikerjakan internal)
                  </label>
                </div>
              </div>
              {tutupF.done && (
                <div style={{fontSize:11, color:'var(--text-300)', marginTop:-4, marginBottom:8, lineHeight:1.5}}>
                  Masuk ke {modulDari(tutup) === 'FLEET' ? 'Pemeliharaan kendaraan' : (tutup.target_code ? 'TCO aset & Total Biaya Pemeliharaan IT' : 'Total Biaya Pemeliharaan IT')}{' '}
                  bulan {new Date(tutupF.done + 'T00:00:00').toLocaleDateString('id-ID', { month:'long', year:'numeric' })}.
                </div>
              )}
              {!tutupF.free && Number(tutupF.cost) > 0 && Number(tutup.budget_idr) > 0 && (
                <div style={{fontSize:11, color:'var(--text-300)', marginTop:-6, marginBottom:10, lineHeight:1.5}}>
                  Perkiraan {idr(Number(tutup.budget_idr))} → selisih{' '}
                  <b style={{color: Number(tutupF.cost) > Number(tutup.budget_idr) ? 'var(--down)' : 'var(--up)'}}>
                    {selisihTeks(tutupF.cost, tutup.budget_idr)}
                  </b>
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Catatan Pekerjaan</label>
                <input className="input" aria-label="Catatan Pekerjaan" value={tutupF.note}
                  onChange={e=>setTutupF(f=>({...f, note:e.target.value}))}
                  placeholder="opsional — mis. ganti kampas rem & servis AC"/>
              </div>
              {tutupErr && <div style={{fontSize:11.5, color:'var(--down)'}}>{tutupErr}</div>}
            </div>
            <div className="modal-ftr">
              <button className="btn btn-outline" onClick={()=>setTutup(null)} disabled={busy}>Batal</button>
              <button className="btn btn-primary" onClick={simpanTutup} disabled={busy}>
                {busy ? 'Menyimpan…' : 'Tutup & Catat Biaya'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Maintenance Window Modal */}
      {showMwModal && (
        <div className="modal-back" onClick={()=>setShowMwModal(false)}>
          <div ref={mwModalRef} tabIndex={-1} className="modal" role="dialog" aria-modal="true" aria-label={mwEditId ? 'Edit Maintenance Window' : 'Jadwalkan Maintenance Window'} onClick={e=>e.stopPropagation()}>
            <div className="modal-hdr">
              <h2 className="modal-title">{mwEditId ? 'Edit Maintenance Window' : 'Jadwalkan Maintenance Window'}</h2>
              <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={()=>setShowMwModal(false)}><X size={15}/></button>
            </div>
            <div className="modal-body">
              {mwKunci && (
                <div style={{fontSize:11.5, color:'var(--text-200)', lineHeight:1.55, marginBottom:12, padding:'8px 10px',
                  borderRadius:6, background:'var(--bg-overlay)', border:'1px solid var(--border-base)'}}>
                  Jadwal ini {statusWindow(mwAsal) === 'overdue' ? 'sudah lewat dari waktu selesai' : 'sedang berlangsung'} — hanya waktu
                  {' '}<b>Selesai</b> yang bisa dimundurkan untuk memperpanjang maintenance. Alert aset tetap dibungkam sampai waktu baru.
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Nama</label>
                <input className="input" aria-label="Nama" value={mwForm.name} disabled={mwKunci} onChange={e=>setMw2('name',e.target.value)} placeholder="Contoh: Upgrade Firmware Core Switch"/>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Modul</label>
                  <select className="select w-full" aria-label="Modul" value={mwForm.module} disabled={mwKunci}
                    onChange={e=>setMwForm(f=>({ ...f, module:e.target.value, target:'' }))}>
                    {MODUL_MW.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">{modulAktif.satuan}</label>
                  <select className="select w-full" aria-label={modulAktif.satuan} value={mwForm.target} disabled={mwKunci} onChange={e=>setMw2('target',e.target.value)}>
                    <option value="">— pilih {modulAktif.satuan.toLowerCase()} —</option>
                    <option value="__SEMUA__">{modulAktif.semua}</option>
                    {daftarTarget.map(t=><option key={t.code} value={t.code}>{t.code === t.name ? t.name : `${t.code} · ${t.name}`}</option>)}
                  </select>
                </div>
              </div>
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:-6,marginBottom:10,lineHeight:1.55}}>
                Daftar diambil dari {mwForm.module === 'FLEET' ? 'Fleet Registry' : 'Asset Registry'}.
                Biarkan pada <b>{modulAktif.semua}</b> untuk pekerjaan yang tidak menempel pada satu aset.
              </div>
              <div className="form-group">
                <label className="form-label">Perkiraan Biaya (Rp) — opsional</label>
                <input className="input" type="number" min={0} aria-label="Perkiraan Biaya" value={mwForm.budget} disabled={mwKunci}
                  onChange={e=>setMw2('budget',e.target.value)} placeholder="mis. 4500000"/>
                <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:5,lineHeight:1.55}}>
                  Info pembanding saja, tidak dijumlahkan. Biaya yang masuk Dashboard Finansial dicatat saat Selesaikan.
                  {mwForm.module === 'FLEET' && mwForm.target &&
                    ' Untuk satu kendaraan, angkanya harus sama dengan perkiraan biaya di Fleet Registry — keduanya merujuk pekerjaan yang sama.'}
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Mulai (WIB)</label>
                  <input className="input" type="datetime-local" aria-label="Mulai" value={mwForm.from} disabled={mwKunci} onChange={e=>setMw2('from',e.target.value)}/>
                </div>
                <div className="form-group">
                  <label className="form-label">Selesai (WIB)</label>
                  <input className="input" type="datetime-local" aria-label="Selesai" value={mwForm.to}
                    min={mwKunci ? jamLokal(new Date(Math.max(Date.now(), new Date(mwAsal.to_ts).getTime()))) : undefined} onChange={e=>setMw2('to',e.target.value)}/>
                </div>
              </div>
              {mwKunci && (
                <div className="form-group">
                  <label className="form-label">Alasan Perpanjangan</label>
                  <input className="input" aria-label="Alasan Perpanjangan" value={mwForm.reason || ''} onChange={e=>setMw2('reason',e.target.value)}
                    placeholder="mis. Menunggu sparepart dari vendor"/>
                  <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:5}}>Tampil di panel Detail jadwal (Riwayat).</div>
                </div>
              )}
            </div>
            {mwErr && (
              <div style={{padding:'0 16px 4px', fontSize:11.5, color:'var(--down)', lineHeight:1.5}}>{mwErr}</div>
            )}
            <div className="modal-ftr">
              <button className="btn btn-outline" onClick={()=>setShowMwModal(false)}>Batal</button>
              <button className="btn btn-primary" onClick={submitMw} disabled={busy}>
                <Calendar size={13}/> {mwKunci ? 'Perpanjang' : (mwEditId ? 'Simpan Perubahan' : 'Jadwalkan')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Batalkan Maintenance (v1.3) */}
      {batal && (
        <div className="modal-back" onClick={()=>!busy && setBatal(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Batalkan Maintenance" style={{maxWidth:440}} onClick={e=>e.stopPropagation()}>
            <div className="modal-hdr">
              <h2 className="modal-title">Batalkan Maintenance</h2>
              <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={()=>setBatal(null)}><X size={15}/></button>
            </div>
            <div className="modal-body">
              <div style={{fontSize:11.5, color:'var(--text-300)', lineHeight:1.6, marginBottom:12}}>
                <b style={{color:'var(--text-100)'}}>{batal.name}</b> · {batal.target_code || batal.scope}
                <br/>{batal.from} → {batal.to}
                <br/>Status menjadi <b>Dibatalkan</b>, alert aset kembali dikirim saat ini juga, dan tidak ada biaya yang dicatat. Riwayat jadwal tetap tersimpan.
              </div>
              <div className="form-group">
                <label className="form-label">Alasan Pembatalan</label>
                <input className="input" aria-label="Alasan Pembatalan" value={batalAlasan} onChange={e=>setBatalAlasan(e.target.value)}
                  placeholder="mis. Aset yang dipilih keliru"/>
                <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:5}}>Tampil di panel Detail jadwal.</div>
              </div>
              {batalErr && <div style={{fontSize:11.5, color:'var(--down)'}}>{batalErr}</div>}
            </div>
            <div className="modal-ftr">
              <button className="btn btn-outline" onClick={()=>setBatal(null)} disabled={busy}>Kembali</button>
              <button className="btn btn-destructive" onClick={simpanBatal} disabled={busy}>{busy ? 'Menyimpan…' : 'Batalkan Maintenance'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Panel Detail Maintenance Window — section bertumpuk, tanpa tab */}
      {detail && (() => {
        const m = detail
        const st = statusWindow(m)
        const s = STATUS_MW[st]
        const riwayat = riwayatMw(m)
        const perpanjang = riwayat.filter(h => h.type === 'extended')
        const toAwal = perpanjang.length ? perpanjang[perpanjang.length - 1].old_to : null
        const Baris = ({ k, v, mono }) => (
          <div>
            <div style={{fontSize:10.5, color:'var(--text-300)', marginBottom:3}}>{k}</div>
            <div className={mono ? 'mono' : undefined} style={{fontSize:12.5, color:'var(--text-100)', lineHeight:1.45}}>{v}</div>
          </div>
        )
        const Sect = ({ judul, children }) => (
          <div style={{padding:'14px 20px', borderBottom:'1px solid var(--border-dim)'}}>
            <div className="sect-lbl" style={{marginBottom:10}}>{judul}</div>
            {children}
          </div>
        )
        const LABEL_H = { created:'Dibuat', extended:'Diperpanjang', completed:'Diselesaikan', cancelled:'Dibatalkan' }
        const WARNA_H = { created:'var(--info)', extended:'var(--warn)', completed:'var(--up)', cancelled:'var(--down)' }
        return (
          <>
            <div onClick={()=>setDetail(null)} style={{position:'fixed', inset:0, background:'rgba(0,0,0,.35)', zIndex:79}}/>
            <div role="dialog" aria-modal="true" aria-label="Detail Maintenance Window"
              style={{position:'fixed', top:0, right:0, height:'100vh', width:480, maxWidth:'100vw', background:'var(--bg-elevated)',
                borderLeft:'1px solid var(--border-base)', zIndex:80, display:'flex', flexDirection:'column', animation:'slideRight .25s ease'}}>
              {/* Header */}
              <div style={{padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:10}}>
                <div>
                  <div style={{display:'flex', alignItems:'center', gap:8, marginBottom:6, flexWrap:'wrap'}}>
                    <span className="mono" style={{fontSize:11, color:'var(--text-300)'}}>{m.id}</span>
                    <span className={`badge ${s.cls}`}>{s.label}</span>
                    <span className="tag">{MODUL_MW.find(x=>x.key===modulDari(m))?.label || '—'}</span>
                  </div>
                  <h2 style={{fontSize:14, fontWeight:600, color:'var(--text-100)', lineHeight:1.4}}>{m.name}</h2>
                </div>
                <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={()=>setDetail(null)}><X size={15}/></button>
              </div>

              <div style={{flex:1, overflowY:'auto'}}>
                <Sect judul="Info Jadwal">
                  <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:12}}>
                    <Baris k="Aset / Armada" v={m.target_code ? <>{m.target_code}{m.target_name ? <span style={{color:'var(--text-300)'}}> · {m.target_name}</span> : null}</> : m.scope}/>
                    <Baris k="Dibuat oleh" v={m.created_by || riwayat.find(h=>h.type==='created')?.actor || '—'}/>
                    <Baris k="Mulai" v={m.from} mono/>
                    <Baris k="Selesai" mono v={<>
                      {m.to}
                      {toAwal && <div style={{fontSize:10.5, color:'var(--text-300)', fontFamily:'inherit'}}>awalnya {fmtDateTime(toAwal)} · diperpanjang {perpanjang.length}×</div>}
                    </>}/>
                  </div>
                </Sect>

                <Sect judul="Biaya">
                  <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:12}}>
                    <Baris k="Perkiraan Biaya" mono v={m.budget_idr ? idr(Number(m.budget_idr)) : '—'}/>
                    <Baris k="Biaya Sebenarnya" mono v={
                      st === 'completed'
                        ? (Number(m.actual_cost_idr) === 0 ? 'Rp 0 · tanpa biaya' : <>
                            {idr(Number(m.actual_cost_idr))}
                            {m.budget_idr ? <span style={{fontSize:10.5, marginLeft:6, color: Number(m.actual_cost_idr) > Number(m.budget_idr) ? 'var(--down)' : 'var(--up)'}}>{selisihTeks(m.actual_cost_idr, m.budget_idr)}</span> : null}
                          </>)
                        : st === 'cancelled' ? 'Tidak dicatat (dibatalkan)' : 'Belum dicatat'}/>
                  </div>
                </Sect>

                {st === 'completed' && (
                  <Sect judul="Penutupan">
                    <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:12}}>
                      <Baris k="Tanggal Selesai Sebenarnya" mono v={m.done_at ? new Date(m.done_at + 'T00:00:00').toLocaleDateString('id-ID', {day:'2-digit', month:'short', year:'numeric'}) : '—'}/>
                      <Baris k="Ditutup oleh" v={m.done_by || '—'}/>
                    </div>
                    {m.close_note && <div style={{marginTop:12}}><Baris k="Catatan Pekerjaan" v={m.close_note}/></div>}
                  </Sect>
                )}
                {st === 'cancelled' && (
                  <Sect judul="Pembatalan">
                    <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:12}}>
                      <Baris k="Dibatalkan pada" mono v={m.cancelled_at ? fmtDateTime(m.cancelled_at) : '—'}/>
                      <Baris k="Dibatalkan oleh" v={m.cancelled_by || '—'}/>
                    </div>
                    <div style={{marginTop:12, padding:'8px 10px', borderRadius:6, background:'var(--bg-overlay)', border:'1px solid var(--border-base)'}}>
                      <Baris k="Alasan Pembatalan" v={m.cancel_reason || '—'}/>
                    </div>
                  </Sect>
                )}

                <Sect judul="Riwayat">
                  <div style={{display:'flex', flexDirection:'column', gap:0}}>
                    {riwayat.map((h, i) => (
                      <div key={i} style={{display:'flex', gap:10}}>
                        <div style={{display:'flex', flexDirection:'column', alignItems:'center'}}>
                          <span style={{width:8, height:8, borderRadius:'50%', background:WARNA_H[h.type] || 'var(--text-300)', marginTop:5, flex:'none'}}/>
                          {i < riwayat.length - 1 && <span style={{width:1, flex:1, background:'var(--border-base)', margin:'3px 0'}}/>}
                        </div>
                        <div style={{paddingBottom:14, fontSize:12, lineHeight:1.5}}>
                          <div style={{color:'var(--text-100)'}}>
                            <b>{LABEL_H[h.type] || h.type}</b>
                            {h.type === 'extended' && <span className="mono" style={{fontSize:11, color:'var(--text-200)'}}> · {fmtDateTime(h.old_to)} → {fmtDateTime(h.new_to)}</span>}
                            {h.type === 'completed' && <span style={{color:'var(--text-200)'}}> · biaya {Number(h.cost) === 0 ? 'Rp 0' : idr(Number(h.cost))}</span>}
                          </div>
                          <div style={{fontSize:10.5, color:'var(--text-300)'}}>{h.ts ? fmtDateTime(h.ts) : '—'} · {h.actor || '—'}</div>
                          {h.reason && (
                            <div style={{marginTop:4, fontSize:11.5, color:'var(--text-200)'}}>
                              {h.type === 'extended' ? 'Alasan: ' : h.type === 'cancelled' ? 'Alasan: ' : 'Catatan: '}“{h.reason}”
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{fontSize:10.5, color:'var(--text-300)'}}>Riwayat lengkap juga tercatat di Audit Log.</div>
                </Sect>
              </div>

              {/* Footer: aksi sesuai status. Selesai/Dibatalkan tanpa tombol. */}
              {(AKSI_MW[st] ?? []).length > 0 && (
                <div style={{padding:'12px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', gap:8, justifyContent:'flex-end', flexWrap:'wrap'}}>
                  {bolehMw(m, 'hapus') && <button className="btn btn-sm-outline" style={{color:'var(--down)'}} onClick={()=>setHapus({ jenis:'window', item:m })} disabled={busy}>Hapus</button>}
                  {bolehMw(m, 'batalkan') && <button className="btn btn-sm-outline" style={{color:'var(--down)'}} onClick={()=>bukaBatal(m)} disabled={busy}>Batalkan</button>}
                  {bolehMw(m, 'edit') && <button className="btn btn-sm-outline" onClick={()=>openMwEdit(m)} disabled={busy}>{st === 'upcoming' ? 'Edit' : 'Perpanjang'}</button>}
                  {bolehMw(m, 'selesaikan') && <button className="btn btn-sm-primary" onClick={()=>bukaTutup(m)} disabled={busy}>Selesaikan</button>}
                </div>
              )}
            </div>
          </>
        )
      })()}

      {/* Toast — hasil toggle/hapus, dengan aksi opsional (tutup alert terbuka). */}
      {toast && (
        <div role="status" aria-live="polite" style={{position:'fixed', right:20, bottom:20, zIndex:100,
          display:'flex', alignItems:'center', gap:10, maxWidth:440, background:'var(--bg-elevated)',
          border:`1px solid ${toast.jenis === 'gagal' ? 'var(--down)' : 'var(--border-base)'}`, borderRadius:8,
          padding:'10px 12px', boxShadow:'0 12px 32px rgba(0,0,0,.25)', fontSize:12, color:'var(--text-100)'}}>
          <span style={{flex:1, lineHeight:1.45}}>{toast.teks}</span>
          {toast.aksi && (
            <button className="btn btn-sm-outline" onClick={() => { const a = toast.aksi; setToast(null); a.jalan() }}>
              {toast.aksi.label}
            </button>
          )}
          <button className="btn btn-sm-icon-ghost" aria-label="Tutup notifikasi" onClick={() => setToast(null)}><X size={11}/></button>
        </div>
      )}
    </div>
  )
}
