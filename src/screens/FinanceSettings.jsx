import { loadBldSystems, assetName } from '../lib/bldSystems'
import { WorkOrders } from '../lib/bldOps'
import { syncWorkOrdersToTickets } from '../lib/bldTickets'
import { useState, useEffect, useMemo, useRef, useId, cloneElement } from 'react'
import { Save, SlidersHorizontal, Plus, Trash2, Calculator, Lock, History, Upload, Download, AlertTriangle, Check, Info } from 'lucide-react'
import {
  getFinanceSettings, saveFinanceSettings,
  AssetFinancials, DowntimeEvents, SlaContracts, FleetFinancials, Assets, Vehicles,
} from '../lib/api'
import {
  computeCfo, computeFleet, idr, idrShort, DEFAULT_SETTINGS,
  assetBookValue, withBookValue, assetLifePolicy, ASSET_TYPES_FINANCE,
  computeFleetFinance, FLEET_DEFAULTS, vehicleBookValue, withSlaFacts,
} from '../lib/finance'
import { loadSlaInputs } from '../lib/downtime'
import { computeExecutive, execSnapshot } from '../lib/cfoSummary'
import { loadTrips } from '../lib/trips'
import { loadExcursions, loadCompartments } from '../lib/coldchain'
import { getPeriode, setPeriode, onPeriodeChange, asOfPeriod, periodeOptions, asOfLabel, periodeLabel, currentPeriode } from '../lib/periode'
import { Tickets, Maintenance } from '../lib/api'
import ImportBiayaInsiden from '../components/ImportBiayaInsiden'
import {
  loadIncidentCosts, saveIncidentCost, incidentWorklist, costMaps, COST_CATEGORIES,
  loadPeriods, closePeriod, reopenPeriod,
} from '../lib/finCosts'

const INC_STATUS = {
  filled:  { label:'Diisi',        cls:'badge-up' },
  none:    { label:'Tanpa biaya',  cls:'badge-unknown' },
  pending: { label:'Belum diisi',  cls:'badge-warn' },
  noasset: { label:'Tanpa aset',   cls:'badge-unknown' },
}

// Kesehatan perangkat — hanya untuk ditampilkan. Halaman ini tidak pernah
// menulis kolom status milik Asset Registry.
const HEALTH_LABEL = { active:'Active', saturated:'Saturated', underutil:'Underutilized', down:'Down', decom:'Decom', discovered:'Discovered' }
const HEALTH_BADGE = { active:'badge-up', saturated:'badge-critical', underutil:'badge-warn', down:'badge-down', decom:'badge-unknown', discovered:'badge-cyan' }

const INPUT_STYLE = {
  width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)',
  borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5,
  color:'var(--text-100)', outline:'none', boxSizing:'border-box',
}

const FIELD = ({ label, hint, tag, children }) => {
  const id = useId()
  return (
    <div style={{ marginBottom:14 }}>
      <label htmlFor={id} style={{ display:'block', fontSize:11, color:'var(--text-300)', marginBottom:5, letterSpacing:'.03em' }}>{label}{tag}</label>
      {cloneElement(children, { id })}
      {hint && <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4 }}>{hint}</div>}
    </div>
  )
}

// Number input with id-ID thousand separators ("18.000.000") that still stores
// a raw number. decimal=true keeps a comma decimal (e.g. "4,2") without grouping.
function NumInput({ value, onChange, onCommit, decimal = false, id, style }) {
  const fmt = (v) => {
    if (v === '' || v == null || Number.isNaN(Number(v))) return ''
    return decimal ? String(v).replace('.', ',') : Number(v).toLocaleString('id-ID')
  }
  const [text, setText] = useState(fmt(value))
  const focused = useRef(false)
  useEffect(() => { if (!focused.current) setText(fmt(value)) }, [value]) // eslint-disable-line
  const handle = (raw) => {
    if (decimal) {
      const t = raw.replace(/[^\d.,]/g, '')
      setText(t)
      const num = t.replace(',', '.')
      onChange(num === '' || num === '.' ? '' : Number(num))
    } else {
      const digits = raw.replace(/[^\d]/g, '')
      setText(digits === '' ? '' : Number(digits).toLocaleString('id-ID'))
      onChange(digits === '' ? '' : Number(digits))
    }
  }
  return (
    <input className="input" type="text" inputMode={decimal ? 'decimal' : 'numeric'} id={id} style={style}
      value={text}
      onFocus={() => { focused.current = true }}
      onBlur={() => { focused.current = false; setText(fmt(value)); onCommit && onCommit(value) }}
      onChange={e => handle(e.target.value)} />
  )
}

// Tarif biaya per MODUL (tab). Field IT & Fleet menyuap Dashboard Finansial/Fleet;
// field MFG/HC/BLD = parameter modul (disimpan, dipakai financial engine domain).
// Dari halaman mana daftar aset satu modul berasal. Modul yang belum punya
// registry tidak menampilkan tabel biaya aset sama sekali — lebih jujur
// daripada dropdown kosong yang terlihat seperti data belum dimuat.
const SUMBER_ASET = {
  IT:    { label:'Asset Registry',  satuan:'aset' },
  BLD:   { label:'Asset Registry Building', satuan:'aset' },
  FLEET: { label:'Fleet Registry',  satuan:'kendaraan' },
}

const MODULE_TABS = [
  { key:'IT',    label:'IT Infrastructure' },
  { key:'FLEET', label:'Fleet & Vehicle' },
  { key:'MFG',   label:'Manufacturing' },
  { key:'HC',    label:'Healthcare' },
  { key:'BLD',   label:'Building' },
]
const MODULE_GROUPS = {
  IT: [
    { title:'Valuasi Downtime IT (Rp/jam)', fields:[
      { k:'downtime_rate_crit_idr', label:'Aset Kritis', hint:'Core/gantry tol — dampak tertinggi', def:5_000_000 },
      { k:'downtime_rate_high_idr', label:'Aset Penting', def:2_000_000 },
      { k:'downtime_rate_norm_idr', label:'Aset Normal', def:500_000 },
    ]},
    { title:'Ekonomi MTTR', fields:[
      { k:'mttr_target_hours', label:'Target MTTR (jam)', decimal:true, def:2 },
      { k:'mttr_actual_hours', label:'MTTR Aktual (jam)', decimal:true, def:3.4 },
      { k:'mttr_incidents_mtd', label:'Jumlah Insiden (MTD)', def:12 },
      { k:'mttr_cost_idr_per_hour', label:'Biaya per Jam Ekstra (Rp)', def:1_500_000 },
    ]},
    { title:'Biaya Modal & Ambang', fields:[
      { k:'idle_wacc_pct', label:'WACC Aset Idle (%/tahun)', hint:'Opportunity cost = nilai buku aset idle × WACC ÷ 12 (bulanan)', decimal:true, def:12 },
      { k:'idle_threshold_days', label:'Ambang "Tidak Aktif" (hari)', def:30 },
    ]},
  ],
  // PRD v1.3 bab 5. "Biaya Operasi per KM" dan "Kerugian Cold-Chain per
  // Excursion" sengaja tidak ada: keduanya HASIL HITUNG (Cost per KM, Cold-chain
  // Exposure), bukan tarif. WACC & Ambang Tidak Aktif diatur sekali di tab IT.
  FLEET: [
    { title:'BBM & Biaya Idle', fields:[
      { k:'fuel_price_idr', label:'Harga BBM (Rp/liter)', hint:'Biaya BBM = liter Traccar × harga', def:FLEET_DEFAULTS.fuel_price_idr },
      { k:'fleet_idle_fuel_lph', label:'Konsumsi BBM saat Idle (L/jam)', decimal:true, def:FLEET_DEFAULTS.fleet_idle_fuel_lph },
      { k:'fleet_driver_cost_idr_per_hour', label:'Biaya Idle Non-BBM (Rp/jam)', hint:'Upah driver dan beban lain selama mesin menyala tanpa bergerak', def:FLEET_DEFAULTS.fleet_driver_cost_idr_per_hour },
      { k:'fleet_reefer_idle_idr_per_hour', label:'Tambahan Idle Reefer (Rp/jam)', hint:'Ditambahkan di atas tarif non-BBM, hanya kendaraan reefer', def:FLEET_DEFAULTS.fleet_reefer_idle_idr_per_hour },
    ]},
    { title:'Cold-Chain · Faktor Keparahan (porsi nilai produk yang hilang)', fields:[
      { k:'coldchain_ref_value_idr_per_unit', label:'Nilai Referensi Produk (Rp/unit)', def:FLEET_DEFAULTS.coldchain_ref_value_idr_per_unit },
      { k:'sev_factor_low',  label:'Faktor Rendah (0–1)',  decimal:true, def:FLEET_DEFAULTS.sev_factor_low },
      { k:'sev_factor_med',  label:'Faktor Sedang (0–1)',  decimal:true, def:FLEET_DEFAULTS.sev_factor_med },
      { k:'sev_factor_high', label:'Faktor Tinggi (0–1)',  decimal:true, def:FLEET_DEFAULTS.sev_factor_high },
      { k:'sev_factor_crit', label:'Faktor Kritis (0–1)',  decimal:true, def:FLEET_DEFAULTS.sev_factor_crit },
    ]},
    { title:'Batas Tingkat Keparahan (diambil yang lebih berat)', fields:[
      { k:'sev_dur_low',  label:'Durasi Rendah ≤ (× toleransi)', decimal:true, hint:'≤ 1× toleransi = bukan excursion', def:FLEET_DEFAULTS.sev_dur_low },
      { k:'sev_dev_low',  label:'Deviasi Rendah ≤ (°C)', decimal:true, def:FLEET_DEFAULTS.sev_dev_low },
      { k:'sev_dur_med',  label:'Durasi Sedang ≤ (× toleransi)', decimal:true, def:FLEET_DEFAULTS.sev_dur_med },
      { k:'sev_dev_med',  label:'Deviasi Sedang ≤ (°C)', decimal:true, def:FLEET_DEFAULTS.sev_dev_med },
      { k:'sev_dur_high', label:'Durasi Tinggi ≤ (× toleransi)', decimal:true, hint:'di atasnya = Kritis', def:FLEET_DEFAULTS.sev_dur_high },
      { k:'sev_dev_high', label:'Deviasi Tinggi ≤ (°C)', decimal:true, hint:'di atasnya = Kritis', def:FLEET_DEFAULTS.sev_dev_high },
    ]},
  ],
  MFG: [
    { title:'Energi & Biaya Produksi', fields:[
      { k:'mfg_energy_tariff_idr_kwh', label:'Tarif Energi (Rp/kWh)', hint:'Dasar biaya energi & intensitas', def:1_450 },
      { k:'mfg_downtime_loss_idr_per_hour', label:'Downtime Loss (Rp/jam)', def:3_500_000 },
      { k:'mfg_quality_loss_idr_per_reject', label:'Quality Loss (Rp/unit reject)', def:25_000 },
      { k:'mfg_oee_target_pct', label:'Target OEE (%)', decimal:true, def:85 },
    ]},
  ],
  HC: [
    { title:'Biaya Alat Medis & Lifecycle', fields:[
      { k:'hc_cost_per_ready_hour_idr', label:'Biaya per Ready-Hour (Rp/jam)', def:120_000 },
      { k:'hc_calibration_cost_idr', label:'Biaya Kalibrasi (Rp/siklus)', def:1_500_000 },
      { k:'hc_downtime_idr_per_hour', label:'Downtime Alat (Rp/jam)', def:800_000 },
      { k:'hc_replacement_wacc_pct', label:'WACC Capital Plan (%/thn)', hint:'replacement ranking', decimal:true, def:10 },
    ]},
  ],
  BLD: [
    { title:'Energi & Okupansi Gedung', fields:[
      { k:'bld_energy_tariff_idr_kwh', label:'Tarif Energi (Rp/kWh)', def:1_650 },
      { k:'bld_vacant_space_idr_per_m2', label:'Vacant Space Cost (Rp/m²/bln)', def:180_000 },
      { k:'bld_energy_intensity_target', label:'Target Intensitas Energi (kWh/m²/thn)', def:220 },
    ]},
  ],
}
// ── Peta input → baris pratinjau ────────────────────────────────────────────
// Panel pratinjau berlaku untuk SELURUH halaman, bukan untuk tab yang sedang
// dibuka: satu baris tarif disimpan untuk semua modul dan tombol Simpan menulis
// semuanya sekaligus. Akibatnya, di tab IT akan muncul angka BBM armada yang
// tidak akan bergerak sedikit pun walau seluruh field IT diubah.
//
// Diam-diam menyembunyikan baris itu BUKAN jalan keluarnya: tabel biaya aset,
// downtime, dan kontrak SLA belum punya kolom modul, jadi menyaring per tab
// hanya akan menyembunyikan baris, bukan menghitung per modul — dan hasilnya
// terbaca sebagai angka IT padahal isinya campuran. Selama kolom itu belum ada,
// yang benar adalah menampilkan semuanya sambil menyatakan mana yang digerakkan
// tab ini dan mana yang tidak.
const PREVIEW_DRIVERS = {
  inactive:    ['idle_threshold_days'],
  downtime:    ['downtime_rate_crit_idr', 'downtime_rate_high_idr', 'downtime_rate_norm_idr'],
  sla:         [],                       // seluruh parameternya ada di tabel kontrak SLA
  mttr:        ['mttr_target_hours', 'mttr_actual_hours', 'mttr_incidents_mtd', 'mttr_cost_idr_per_hour'],
  // Ambang ikut di sini, bukan hanya WACC: ambang menentukan aset mana yang
  // dihitung idle, dan daftar aset idle itulah yang dipakai dua kali — sekali
  // sebagai beban bulanan, sekali sebagai modal yang menganggur.
  opportunity: ['idle_wacc_pct', 'idle_threshold_days'],
}
// Seluruh field yang benar-benar menggerakkan sesuatu di panel ini.
const DRIVING_FIELDS = new Set(Object.values(PREVIEW_DRIVERS).flat())
const FIELDS_OF_TAB = Object.fromEntries(
  MODULE_TABS.map(t => [t.key, new Set(MODULE_GROUPS[t.key].flatMap(g => g.fields).map(f => f.k))])
)
// Baris mana saja yang dijumlahkan menjadi Headline. Tiga dari enam — sisanya
// ikut tampil tetapi tidak ikut dijumlah, dan itu harus dikatakan di layar.
const HEADLINE_PARTS = new Set(['inactive', 'downtime', 'opportunity'])

const Tag = ({ text, title }) => (
  <span title={title} style={{ marginLeft:7, padding:'1px 5px', borderRadius:4, fontSize:9,
    fontWeight:600, letterSpacing:'.03em', color:'var(--text-300)', whiteSpace:'nowrap',
    background:'var(--bg-overlay)', border:'1px solid var(--border-dim)' }}>{text}</span>
)

const MODULE_DEFAULTS = Object.fromEntries(
  MODULE_TABS.flatMap(t => MODULE_GROUPS[t.key]).flatMap(g => g.fields).map(f => [f.k, f.def])
)

export default function FinanceSettings({ tenantId, tenantName }) {
  const [form, setForm]   = useState(null)   // null = loading
  const [assets, setAssets] = useState([])
  const [events, setEvents] = useState([])
  const [slas, setSlas]     = useState([])
  const [slaEvents, setSlaEvents] = useState({ events: [], windows: null })   // downtime + Maintenance Window
  const [fleet, setFleet]   = useState([])
  const [registry, setRegistry] = useState([])   // Asset Registry — sumber kode & nama aset
  const [vehicles, setVehicles] = useState([])   // Fleet Registry mentah — harga, tahun beli, umur ekonomis
  const [saved, setSaved]   = useState(false)
  const [busy, setBusy]     = useState(false)
  const [err, setErr]       = useState(null)
  const [tab, setTabRaw]    = useState('IT')   // modul aktif
  // Sub-tab per modul (BI-01): Tarif & parameter · Data biaya · Biaya insiden.
  // Satu halaman per modul, section bertumpuk ke bawah (tanpa tab di dalam tab):
  // Tarif & parameter → Data biaya → Biaya insiden.
  const setTab = (k) => setTabRaw(k)
  const goSection = (id) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior:'smooth', block:'start' }), 50)
  const [tickets, setTickets]         = useState([])
  const [maintenance, setMaintenance] = useState([])
  const [costs, setCosts]     = useState({})       // biaya insiden per No. Tiket
  const [periods, setPeriods] = useState({})       // status periode (PER-01..03)
  const [dirty, setDirty]     = useState(false)    // tarif diubah tapi belum disimpan
  const [closeOpen, setCloseOpen] = useState(false)
  const [closeAck, setCloseAck]   = useState(false)
  const [histOpen, setHistOpen]   = useState(false)
  const [reopenFor, setReopenFor] = useState(null)
  const [reopenWhy, setReopenWhy] = useState('')
  const [incFilter, setIncFilter] = useState('all')
  const [incSearch, setIncSearch] = useState('')
  const [importMsg, setImportMsg] = useState(null)
  const [importOpen, setImportOpen] = useState(false)

  // Periode acuan — dibagi dengan Dashboard Finansial & Asset Registry.
  const [periode, setPeriodeLocal] = useState(getPeriode)
  useEffect(() => onPeriodeChange(setPeriodeLocal), [])
  const pilihPeriode = (ym) => { setPeriodeLocal(ym); setPeriode(ym) }
  const CURRENT_MONTH = periode
  const AS_OF = useMemo(() => asOfPeriod(periode), [periode])

  useEffect(() => {
    if (!tenantId) return
    loadSlaInputs(tenantId, AS_OF).then(setSlaEvents).catch(() => setSlaEvents({ events: [], windows: null }))
  }, [tenantId, AS_OF])

  const load = () => {
    if (!tenantId) return
    // Work Order Building dicerminkan ke Ticketing dulu, supaya daftar biaya insiden Building lengkap.
    syncWorkOrdersToTickets(tenantId, WorkOrders.load(tenantId)).catch(() => {}).then(() => Promise.all([
      getFinanceSettings(tenantId),
      AssetFinancials.list(tenantId),
      DowntimeEvents.list(tenantId),
      SlaContracts.list(tenantId),
      FleetFinancials.list(tenantId),
      Assets.list(tenantId),
      // CR-07: biaya aset berlaku lintas modul, jadi dropdownnya memuat aset IT
      // DAN kendaraan. Sebelumnya hanya Asset Registry, sehingga kendaraan tidak
      // pernah bisa dipetakan ke biaya dan nilai bukunya tidak punya tempat.
      Vehicles.list(tenantId),
      // Ticketing hanya DIBACA (daftar kerja Biaya insiden); tidak ada yang ditulis ke tiket.
      Tickets.list(tenantId),
      Maintenance.list(tenantId),
    ])).then(([fs, a, e, s, fl, reg, veh, tk, mw]) => {
      setForm({ ...MODULE_DEFAULTS, ...DEFAULT_SETTINGS, ...(fs || {}) })
      setTickets(tk ?? []); setMaintenance(mw ?? [])
      setCosts(loadIncidentCosts(tenantId)); setPeriods(loadPeriods(tenantId)); setDirty(false)
      setAssets(a ?? []); setEvents(e ?? []); setSlas(s ?? []); setFleet(fl ?? []); setVehicles(veh ?? [])
      // Tiap entri membawa modul asalnya. Tanpa penanda ini daftar aset IT dan
      // daftar kendaraan bercampur dalam satu dropdown, dan pengguna tab Fleet
      // harus menyaring sendiri — sementara kode VH dan AST tidak saling relevan.
      setRegistry([
        ...(reg ?? []).map(r => ({ ...r, module:'IT' })),
        ...(veh ?? []).map(v => ({
          module:'FLEET',
          code: v.code,
          name: [v.plate, v.brand, v.model].filter(Boolean).join(' · '),
          type: 'Kendaraan',
        })),
        // Aset Building dari Asset Registry Building (satu daftar, sama dengan BMS Monitoring).
        ...loadBldSystems(tenantId).map(b => ({ module:'BLD', code:b.code, name: assetName(b), type:b.type })),
      ])
    }).catch(e => setErr(e.message))
  }
  useEffect(() => { setForm(null); setErr(null); load() }, [tenantId])

  // Didefinisikan lebih awal: dipakai pratinjau CFO dan kolom Nilai Buku.
  const registryByCode = useMemo(
    () => Object.fromEntries(registry.map(r => [r.code, r])), [registry])


  const setRate = (k, v) => { setDirty(true); setForm(f => ({ ...f, [k]: v === '' ? '' : Number(v) })) }

  // ── Biaya insiden & maintenance window → peta biaya periode ini ───────────
  const itAssets = useMemo(() => registry.filter(r => r.module === 'IT'), [registry])
  const modAssets = useMemo(() => registry.filter(r => r.module === tab), [registry, tab])
  const maps = useMemo(() => costMaps({ tickets, costs, maintenance, periode, assets: itAssets, vehicles }),
    [tickets, costs, maintenance, periode, itAssets, vehicles])
  const sumMap = (m) => Object.values(m).reduce((n, v) => n + v, 0)

  // ── Status periode ────────────────────────────────────────────────────────
  const per = periods[periode] || { status:'open', history:[] }
  const locked = per.status === 'closed'
  const ended = periode < currentPeriode()
  const setCost = (code, patch) => setCosts(saveIncidentCost(tenantId, code, patch))

  // Masa manfaat per TIPE aset — kebijakan akuntansi perusahaan, bukan konstanta
  // produk. Karena itu diatur di sini, bukan ditanam di kode.
  const lifeOf = (type) => assetLifePolicy(form, type)
  const setLife = (type, patch) => setForm(f => ({
    ...f,
    asset_life: { ...(f.asset_life || {}), [type]: { ...assetLifePolicy(f, type), ...patch } },
  }))

  // Live preview — recomputes as the rates are edited (before saving).
  // Apakah tab ini punya field yang menyentuh panel pratinjau sama sekali?
  // Hari ini hanya IT dan Fleet; tab lain parameternya dipakai engine domainnya
  // masing-masing, bukan oleh panel ini.
  const tabTouchesPreview = [...FIELDS_OF_TAB[tab]].some(k => DRIVING_FIELDS.has(k))

  const preview = useMemo(() => {
    if (!form) return null
    const mtd = events.filter(e => e.month === CURRENT_MONTH)
    // Angka IT hanya dari baris biaya modul IT; baris kendaraan punya engine sendiri.
    const itRows = assets.filter(a => (a.module || registryByCode[a.asset_code]?.module || 'IT') === 'IT')
    const assetsCalc = withBookValue(itRows, registryByCode, form, AS_OF)
    // Kontrak SLA diperkaya fakta hitung yang sama dengan Dashboard Finansial IT,
    // supaya Eksposur Penalti SLA di pratinjau tidak membaca kolom capaian lama.
    const slasCalc = slas.map(c => withSlaFacts(c, slaEvents.events, AS_OF, slaEvents.windows))
    const cfo = computeCfo({ assets: assetsCalc, events: mtd, slas: slasCalc, settings: form, asOf: AS_OF, recovery: sumMap(maps.itRecovery) })
    const fl = computeFleetFinance({
      extraMaint: maps.fleetMaint,
      vehicles, finRows: fleet,
      costRows: assets.filter(a => (a.module || registryByCode[a.asset_code]?.module) === 'FLEET'),
      trips: tenantId ? loadTrips(tenantId) : [],
      excursions: tenantId ? loadExcursions(tenantId) : [],
      compartments: tenantId ? loadCompartments(tenantId) : [],
      settings: form, asOf: AS_OF, periode: CURRENT_MONTH,
    })
    return { cfo, fl, itNoBook: assetsCalc.filter(a => !a.book_computed).length }
  }, [form, assets, events, slas, slaEvents, fleet, vehicles, registryByCode, CURRENT_MONTH, AS_OF, tenantId, maps])

  const handleSave = async () => {
    if (!form || busy) return
    setBusy(true); setErr(null)
    try {
      const patch = {}
      for (const t of MODULE_TABS) for (const g of MODULE_GROUPS[t.key]) for (const fld of g.fields) patch[fld.k] = Number(form[fld.k]) || 0
      // Masa Pakai diatur per aset di tabel Data Biaya Aset, jadi tidak ada
      // kebijakan per tipe aset yang ikut disimpan dari sini.
      await saveFinanceSettings(tenantId, patch)
      setSaved(true); setDirty(false); setTimeout(() => setSaved(false), 1500)
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  // Kode aset di sini bukan sekadar label: ia kunci penghubung ke Asset Registry
  // yang dipakai computeCfo(). Satu huruf meleset dan biayanya menempel pada aset
  // yang tidak ada — totalnya tetap terlihat wajar, tapi aset sungguhan hilang
  // dari Beban Aset Tidak Aktif dan Opportunity Cost tanpa satu pun peringatan.
  // Karena itu kode dipilih dari daftar, bukan diketik, dan namanya ikut kode.
  // Satu aset = satu baris biaya. Aset yang sudah punya baris disembunyikan dari
  // pilihan supaya biayanya tidak terhitung dua kali.
  const takenCodes = useMemo(
    () => new Set(assets.map(a => a.asset_code).filter(Boolean)), [assets])

  // Modul sebuah baris biaya: dari penanda yang ikut tersimpan saat baris dibuat,
  // atau — untuk baris lama yang belum punya penanda — dari modul aset yang
  // dirujuknya. Baris lama tanpa kode jatuh ke IT, modul asal fitur ini.
  const moduleOfRow = (a) => a.module || registryByCode[a.asset_code]?.module || 'IT'
  const assetsTab = useMemo(
    () => assets.filter(a => moduleOfRow(a) === tab), [assets, tab, registryByCode])
  const registryTab = useMemo(
    () => registry.filter(r => r.module === tab), [registry, tab])

  // --- asset_financials inline management ---
  // Live local edit (while typing) — no DB write.
  const editAsset = (row, patch) => setAssets(list => list.map(a => a.id === row.id ? { ...a, ...patch } : a))
  // Persist to DB (on blur for text/number, immediately for selects).
  const updateAsset = async (row, patch) => {
    editAsset(row, patch)
    try { await AssetFinancials.update(row.id, patch) } catch (e) { setErr(e.message); load() }
  }
  const addAsset = async () => {
    try {
      const created = await AssetFinancials.create(tenantId, {
        // Baris menempel pada tab tempat ia dibuat, supaya tidak berpindah
        // modul begitu kodenya diisi atau dikosongkan lagi.
        module: tab,
        asset_code:'', asset_name:'', monthly_cost:0,
        book_value:0, criticality:'normal',
        ...(tab === 'FLEET' ? { consumption_std_l_100km:'', residual_value_idr:0 } : { useful_life_months:48, residual_value_idr:0 }),
      })
      setAssets(list => [...list, created])
    } catch (e) { setErr(e.message) }
  }
  // Nama ikut terisi dari registry — tidak ada jalan untuk mengetiknya sendiri,
  // sehingga nama di sini selalu sama dengan nama di Asset Registry.
  const pickAsset = (row, code) => {
    const reg = registryByCode[code]
    updateAsset(row, { asset_code: code, asset_name: reg ? reg.name : '' })
  }
  const removeAsset = async (row) => {
    setAssets(list => list.filter(a => a.id !== row.id))
    try { await AssetFinancials.remove(row.id) } catch (e) { setErr(e.message); load() }
  }

  if (!form) return (
    <div style={{ padding:32, color:'var(--text-300)', fontSize:12 }}>{err ? `Gagal memuat: ${err}` : 'Memuat pengaturan…'}</div>
  )

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Pengaturan Keuangan</h1>
          <div className="page-sub">Tarif & parameter biaya per modul (IT · Fleet · Manufacturing · Healthcare · Building) — dipakai financial engine &amp; Dashboard Finansial · tanggal acuan <b>{asOfLabel(periode)}</b> · {tenantName ?? 'PT Lintas Tol Tbk'}</div>
        </div>
        <div style={{ display:'flex', alignItems:'flex-end', gap:8 }}>
          <div>
            <label htmlFor="fin-periode" style={{ display:'block', fontSize:10.5, color:'var(--text-300)', marginBottom:4, letterSpacing:'.03em' }}>
              Periode acuan
            </label>
            <select className="select w-full" id="fin-periode" value={periode} onChange={e => pilihPeriode(e.target.value)}
              style={{ width:'auto', padding:'6px 10px', fontSize:12 }}>
              {periodeOptions(12).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {/* PER-01 — status periode berlaku untuk semua modul sekaligus */}
          <span className={`badge ${locked ? 'badge-unknown' : 'badge-up'}`} style={{ marginBottom:6 }}
            title={locked ? `Ditutup ${new Date(per.closed_at).toLocaleString('id-ID')} oleh ${per.closed_by}` : 'Periode masih dapat diubah'}>
            {locked ? <><Lock size={10}/> Terkunci per {new Date(per.closed_at).toLocaleDateString('id-ID')}</> : 'Terbuka'}
          </span>
          {!locked && (
            <button className="btn btn-sm-outline" onClick={() => { setCloseAck(false); setCloseOpen(true) }} disabled={!ended}
              title={ended ? 'Kunci angka semua modul untuk periode ini' : 'Periode yang masih berjalan belum bisa ditutup'}>
              <Lock size={13}/> Tutup periode
            </button>
          )}
          <button className="btn btn-sm-outline" onClick={() => setHistOpen(true)}><History size={13}/> Riwayat</button>
          <button className="btn btn-sm-primary" onClick={handleSave} disabled={busy || locked} style={{ minWidth:130, justifyContent:'center' }}>
            <Save size={13}/> {saved ? '✓ Tersimpan' : 'Simpan Tarif'}
          </button>
        </div>
      </div>
      {locked && (
        <div className="card p-[15px] gap-0" style={{ fontSize:12, color:'var(--text-200)', marginBottom:14, display:'flex', gap:8, alignItems:'center' }}>
          <Lock size={14}/> Periode {periodeLabel(periode)} sudah ditutup. Semua isian hanya dapat dibaca; buka kembali lewat Riwayat bila perlu koreksi.
        </div>
      )}

      {err && <div className="card p-[15px] gap-0" style={{ borderColor:'var(--down)', color:'var(--down)', fontSize:12, marginBottom:14 }}>{err}</div>}

      {/* Tab per modul */}
      <div style={{ display:'flex', gap:8, marginBottom:16, flexWrap:'wrap' }}>
        {MODULE_TABS.map(t => (
          <button key={t.key} className={`btn ${tab === t.key ? 'btn-sm-primary' : 'btn-sm-outline'}`} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </div>

      <fieldset disabled={locked} style={{ border:0, padding:0, margin:0, minWidth:0 }}>
      {true && (
      <div id="sec-tarif" style={{ display:'grid', gridTemplateColumns:'1.4fr 1fr', gap:16, marginBottom:16, scrollMarginTop:16 }}>
        {/* Rate settings */}
        <div className="card p-[15px] gap-0">
          <div className="sect-hdr" style={{ display:'flex', alignItems:'center', gap:7, marginBottom:12 }}>
            <SlidersHorizontal size={14} style={{ color:'var(--cyan)' }}/>
            <span className="sect-lbl">Tarif & Parameter Biaya · {MODULE_TABS.find(t => t.key === tab)?.label}</span>
          </div>
          {MODULE_GROUPS[tab].map(g => (
            <div key={g.title} style={{ marginBottom:16 }}>
              <div style={{ fontSize:11, fontWeight:600, color:'var(--text-200)', textTransform:'uppercase', letterSpacing:'.05em', marginBottom:10 }}>{g.title}</div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 14px' }}>
                {g.fields.map(fld => (
                  <FIELD key={fld.k} label={fld.label} hint={fld.hint}
                    /* Tanda hanya dipasang di tab yang panelnya memang relevan
                       (IT & Fleet). Di tab lain seluruh field tidak menyentuh
                       panel ini, jadi menandai semuanya cuma jadi derau. */
                    tag={tabTouchesPreview && !DRIVING_FIELDS.has(fld.k)
                      ? <Tag text="TIDAK DI PANEL" title="Nilainya tersimpan, tetapi belum dibaca satu pun angka di panel pratinjau"/>
                      : null}>
                    <NumInput value={form[fld.k] ?? ''} decimal={fld.decimal}
                      onChange={v => setRate(fld.k, v)}
                      style={{ fontFamily:'var(--font-mono)' }}/>
                  </FIELD>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Live preview */}
        <div className="card p-[15px] gap-0" style={{ alignSelf:'flex-start', position:'sticky', top:8 }}>
          <div className="sect-hdr" style={{ display:'flex', alignItems:'center', gap:7, marginBottom:12 }}>
            <Calculator size={14} style={{ color:'var(--warn)' }}/>
            <span className="sect-lbl">Dampak Tarif ke Angka Finansial</span>
          </div>
          {tab === 'FLEET' ? (
            <>
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:12, lineHeight:1.55 }}>
                Angka armada periode <b>{asOfLabel(periode)}</b>, dihitung ulang setiap tarif diubah (belum disimpan).
                Rumus sama dengan Dashboard Finansial › Fleet.
              </div>
              <div style={{ background:'linear-gradient(135deg, rgba(255,45,85,.07), var(--bg-surface))', border:'1px solid rgba(255,45,85,.18)', borderRadius:'var(--radius)', padding:'14px 16px', marginBottom:12 }}>
                <div style={{ fontSize:10, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.1em', marginBottom:5 }}>Total Biaya Armada (TCO)</div>
                <div style={{ fontFamily:'var(--font-display)', fontSize:26, fontWeight:800, color:'var(--text-100)' }}>{idr(preview.fl.tco)}</div>
                <div style={{ fontSize:10, color:'var(--text-300)', marginTop:6 }}>{preview.fl.rows.length} kendaraan · penyusutan + biaya tetap + BBM + pemeliharaan + trip + idle + cold-chain</div>
              </div>
              {[
                ['Biaya BBM', preview.fl.fuel, `liter Traccar × ${idr(form.fuel_price_idr)}/L`],
                ['Idle Cost', preview.fl.idleCost, `${preview.fl.rows.reduce((n, r) => n + (r.hours || 0), 0)} jam idle mesin`],
                ['Fuel Variance', preview.fl.fuelVariance, preview.fl.why.fuelVar ? 'sebagian kendaraan tanpa sensor BBM' : 'liter sensor vs konsumsi standar'],
                ['Cold-chain Exposure', preview.fl.exposure, `${preview.fl.excursionCount} excursion di periode ini`],
                ['Cost per KM', preview.fl.costPerKm, `${Number(preview.fl.totalKm).toLocaleString('id-ID')} km`],
              ].map(([label, val, sub]) => (
                <div key={label} style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', padding:'8px 0', borderBottom:'1px solid var(--border-dim)' }}>
                  <div>
                    <div style={{ fontSize:12, color:'var(--text-200)' }}>{label}</div>
                    <div style={{ fontSize:10, color:'var(--text-300)' }}>{sub}</div>
                  </div>
                  <div style={{ fontFamily:'var(--font-mono)', fontSize:13, fontWeight:600, color:'var(--text-100)' }}>{val == null ? '—' : idrShort(val)}</div>
                </div>
              ))}
            </>
          ) : (<>
          <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:12, lineHeight:1.55 }}>
            Angka IT Infrastructure. Baris yang tidak digerakkan tab {MODULE_TABS.find(t => t.key === tab)?.label} diberi
            penanda dan nilainya tidak akan berubah walau field di kiri disunting.
          </div>

          <div style={{ background:'linear-gradient(135deg, rgba(255,45,85,.07), var(--bg-surface))', border:'1px solid rgba(255,45,85,.18)', borderRadius:'var(--radius)', padding:'14px 16px', marginBottom:12 }}>
            <div style={{ fontSize:10, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.1em', marginBottom:5 }}>Headline Finansial (Sunk + Opportunity)</div>
            <div style={{ fontFamily:'var(--font-display)', fontSize:26, fontWeight:800, color:'var(--text-100)' }}>{idr(preview.cfo.headline)}</div>
            <div style={{ fontSize:10, color:'var(--text-300)', marginTop:6, lineHeight:1.5 }}>
              Menjumlahkan tiga baris bertanda ∑ saja. Eksposur SLA (masih proyeksi, belum terjadi), Gap MTTR, dan BBM armada
              tidak termasuk — menjumlahkan keenam baris tidak akan cocok dengan angka ini.
            </div>
          </div>

          {[
            ['inactive',    'Beban Aset Tidak Aktif', preview.cfo.inactiveBurden, `${preview.cfo.inactiveCount} aset idle`],
            ['downtime',    'Dampak Downtime (MTD)',  preview.cfo.downtimeImpact, `${preview.cfo.incidents} insiden`],
            ['sla',         'Eksposur Penalti SLA',   preview.cfo.slaExposure,    `${preview.cfo.slaAtRiskCount} kontrak berisiko`],
            ['mttr',        'Gap Biaya MTTR',         preview.cfo.mttrCostGap,    `aktual ${preview.cfo.actualMttr}j / target ${preview.cfo.mttrTarget}j`],
            ['opportunity', 'Opportunity Cost',       preview.cfo.opportunityCost,`modal idle ${idrShort(preview.cfo.idleCapital)}`],
          ].map(([key, label, val, sub]) => {
            const drivers = PREVIEW_DRIVERS[key] || []
            const live = drivers.some(k => FIELDS_OF_TAB[tab].has(k))
            const owner = MODULE_TABS.find(t => drivers.some(k => FIELDS_OF_TAB[t.key].has(k)))
            return (
              <div key={key} style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', padding:'8px 0', borderBottom:'1px solid var(--border-dim)', opacity: live ? 1 : .62 }}>
                <div>
                  <div style={{ fontSize:12, color:'var(--text-200)' }}>
                    {HEADLINE_PARTS.has(key) && <span title="Ikut dijumlahkan ke Headline" style={{ marginRight:5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>∑</span>}
                    {label}
                    {!live && (drivers.length
                      ? <Tag text={`TAB ${owner?.key}`} title={`Diatur di tab ${owner?.label} — field: ${drivers.join(', ')}`}/>
                      : <Tag text="DI LUAR HALAMAN" title="Parameternya ada di data kontrak SLA, bukan di tarif halaman ini"/>)}
                  </div>
                  <div style={{ fontSize:10, color:'var(--text-300)' }}>{sub}</div>
                </div>
                <div style={{ fontFamily:'var(--font-mono)', fontSize:13, fontWeight:600, color:'var(--text-100)' }}>{idrShort(val)}</div>
              </div>
            )
          })}
          </>)}
        </div>
      </div>
      )}

      {/* Asset cost master data — hanya modul yang punya registry aset */}
      {(!SUMBER_ASET[tab] ? (
        <div className="card p-[15px] gap-0" style={{ fontSize:11.5, color:'var(--text-300)', lineHeight:1.6 }}>
          Modul {MODULE_TABS.find(t => t.key === tab)?.label} belum punya registry aset, jadi belum ada
          data biaya aset yang bisa dipetakan di sini. Tarifnya tetap tersimpan dan dipakai engine modulnya.
        </div>
      ) : tab === 'FLEET' ? (
      /* Data Biaya Kendaraan — PRD v1.3 FIN-FL-03..06. Masa pakai dari Umur
         Ekonomis di Fleet Registry; Nilai Residu diisi di sini; Nilai Buku,
         Status, dan hari tanpa trip hanya dibaca. */
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <div>
            <span className="sect-lbl">Data Biaya Kendaraan · Fleet &amp; Vehicle</span>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:2, lineHeight:1.55 }}>
              Kendaraan dipilih dari <b>Fleet Registry</b>. Masa pakai = Umur Ekonomis × 12 (Fleet Registry);
              usia dihitung dari 1 Januari Tahun Beli. Nilai Buku indikatif, bukan angka pembukuan.
            </div>
          </div>
          <button className="btn btn-sm-outline" onClick={addAsset}><Plus size={12}/> Tambah Kendaraan</button>
        </div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Kendaraan</th><th>Biaya Tetap/Bulan (Rp)</th><th>Konsumsi Standar (L/100 km)</th><th>Nilai Residu (Rp)</th>
              <th>Nilai Buku (dihitung · per {asOfLabel(periode)})</th><th>Status</th><th>Tanpa trip</th><th></th>
            </tr></thead>
            <tbody>
              {assetsTab.length === 0 && (
                <tr><td colSpan={8} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>
                  Belum ada kendaraan yang dibiayai — klik "Tambah Kendaraan"
                </td></tr>
              )}
              {assetsTab.map(a => {
                const veh = vehicles.find(v => v.code === a.asset_code)
                const bv = veh ? vehicleBookValue(veh, a.residual_value_idr, AS_OF) : null
                const op = preview?.fl.rows.find(r => r.code === a.asset_code)
                const small = { padding:'4px 6px', fontFamily:'var(--font-mono)', fontSize:11 }
                return (
                <tr key={a.id}>
                  <td>
                    <select className="select w-full" style={{ ...small, width:240, cursor:'pointer' }} value={a.asset_code || ''} onChange={e => pickAsset(a, e.target.value)}>
                      <option value="">— pilih kendaraan —</option>
                      {registryTab.filter(r => r.code === a.asset_code || !takenCodes.has(r.code)).map(r => (
                        <option key={r.code} value={r.code}>{r.code} · {r.name}</option>
                      ))}
                    </select>
                  </td>
                  <td><NumInput value={a.monthly_cost ?? 0} onChange={v => editAsset(a, { monthly_cost:v === '' ? 0 : v })} onCommit={v => updateAsset(a, { monthly_cost:v === '' ? 0 : v })} style={{ ...small, width:120 }}/></td>
                  <td><NumInput decimal value={a.consumption_std_l_100km ?? ''} onChange={v => editAsset(a, { consumption_std_l_100km:v })} onCommit={v => updateAsset(a, { consumption_std_l_100km:v })} style={{ ...small, width:90 }}/></td>
                  <td>
                    <NumInput value={a.residual_value_idr ?? 0} onChange={v => editAsset(a, { residual_value_idr:v === '' ? 0 : v })} onCommit={v => updateAsset(a, { residual_value_idr:v === '' ? 0 : v })} style={{ ...small, width:120 }}/>
                    {veh && Number(a.residual_value_idr) > Number(veh.purchase_price_idr) && (
                      <div style={{ fontSize:10, color:'var(--down)', marginTop:2 }}>Nilai Residu melebihi Harga Beli</div>)}
                  </td>
                  <td>
                    {bv ? (
                      <div>
                        <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-100)' }}>{Number(bv.book).toLocaleString('id-ID')}</span>
                        <div style={{ fontSize:10, color:'var(--text-300)', marginTop:2 }} title="Nilai indikatif untuk analisis biaya, bukan angka pembukuan">
                          {bv.age >= bv.life ? 'Sudah habis disusutkan' : `${bv.age}/${bv.life} bln · susut ${idrShort(bv.depPerMonth)}/bln`} · asumsi beli 1 Jan {bv.year}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>—</span>
                        <div style={{ fontSize:10, color:'var(--warn)', marginTop:2 }}>{veh ? 'Lengkapi data di Fleet Registry' : 'tidak ada di registry'}</div>
                      </div>
                    )}
                  </td>
                  <td>{veh ? <span className="badge badge-cyan" style={{ fontSize:9.5 }} title="Dari Traccar · tidak dapat diubah di sini">{String(veh.status || '—').toUpperCase()}</span> : '—'}</td>
                  <td>
                    {op?.idleDays == null ? <span style={{ fontSize:10, color:'var(--text-300)' }}>belum ada trip</span> : (
                      <span style={{ fontSize:10, color: op.inactive ? 'var(--warn)' : 'var(--text-300)' }}>
                        {op.idleDays} hari — {op.inactive ? 'masuk beban' : `belum masuk beban (ambang ${Number(form.idle_threshold_days || 30)})`}
                      </span>)}
                  </td>
                  <td><button className="btn btn-sm-ghost" aria-label="Hapus" onClick={() => removeAsset(a)} style={{ padding:'3px 7px', color:'var(--down)' }}><Trash2 size={12}/></button></td>
                </tr>)
              })}
            </tbody>
          </table></div>
        </div>
      </div>
      ) : (
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <div>
            <span className="sect-lbl">Data Biaya Aset · {MODULE_TABS.find(t => t.key === tab)?.label}</span>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:2 }}>
              Sumber Beban Aset Tidak Aktif &amp; Opportunity Cost. Kode dipilih dari <b>{SUMBER_ASET[tab].label}</b>;
              nama ikut otomatis. Isi Idle Sejak untuk memasukkan aset ke Beban Aset Tidak Aktif.
              Tabel ini hanya memuat {SUMBER_ASET[tab].satuan} modul {MODULE_TABS.find(t => t.key === tab)?.label}.
            </div>
          </div>
          <button className="btn btn-sm-outline" onClick={addAsset}><Plus size={12}/> Tambah {tab === 'FLEET' ? 'Kendaraan' : 'Aset'}</button>
        </div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Kode</th><th>Nama Aset</th><th>Biaya/Bulan (Rp)</th><th>Masa Pakai (bln)</th><th>Nilai Residu (Rp)</th><th>Nilai Buku (dihitung · per {asOfLabel(periode)})</th>
              <th>Kritikalitas</th><th>Kesehatan</th><th>Idle Sejak</th><th></th>
            </tr></thead>
            <tbody>
              {assetsTab.length === 0 && (
                <tr><td colSpan={10} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>
                  Belum ada {SUMBER_ASET[tab].satuan} yang dibiayai di modul ini — klik "Tambah {tab === 'FLEET' ? 'Kendaraan' : 'Aset'}"
                </td></tr>
              )}
              {assetsTab.map(a => (
                <tr key={a.id}>
                  <td>
                    <select className="select w-full"
                      style={{ width:230, padding:'4px 6px', fontFamily:'var(--font-mono)', fontSize:11, cursor:'pointer',
                        color: a.asset_code && !registryByCode[a.asset_code] ? 'var(--warn)' : undefined }}
                      value={a.asset_code || ''} onChange={e => pickAsset(a, e.target.value)}>
                      <option value="">— pilih {tab === 'FLEET' ? 'kendaraan' : 'aset'} —</option>
                      {registryTab
                        .filter(r => r.code === a.asset_code || !takenCodes.has(r.code))
                        .map(r => (
                          <option key={r.code} value={r.code}>{r.code} · {r.name} ({r.type})</option>
                        ))}
                      {a.asset_code && !registryByCode[a.asset_code] && (
                        <option value={a.asset_code}>{a.asset_code} · tidak ada di registry</option>
                      )}
                    </select>
                  </td>
                  <td style={{ fontSize:12, color: a.asset_name ? 'var(--text-200)' : 'var(--text-300)' }}>
                    {a.asset_name || '—'}
                  </td>
                  <td><NumInput value={a.monthly_cost ?? 0} onChange={v => editAsset(a, { monthly_cost:v === '' ? 0 : v })} onCommit={v => updateAsset(a, { monthly_cost:v === '' ? 0 : v })} style={{ width:120, padding:'4px 6px', fontFamily:'var(--font-mono)', fontSize:11 }}/></td>
                  {/* Masa Pakai per ASET (FIN-IT-05) — bukan per tipe aset. Nilai awal 48 bulan. */}
                  <td>
                    <NumInput value={a.useful_life_months ?? registryByCode[a.asset_code]?.useful_life_months ?? 48}
                      onChange={v => editAsset(a, { useful_life_months:v })}
                      onCommit={v => updateAsset(a, { useful_life_months: v === '' ? 48 : Math.min(600, Math.max(1, Math.round(v))) })}
                      style={{ width:70, padding:'4px 6px', fontFamily:'var(--font-mono)', fontSize:11 }}/>
                  </td>
                  <td>
                    <NumInput value={a.residual_value_idr ?? 0} onChange={v => editAsset(a, { residual_value_idr:v === '' ? 0 : v })}
                      onCommit={v => updateAsset(a, { residual_value_idr:v === '' ? 0 : v })}
                      style={{ width:110, padding:'4px 6px', fontFamily:'var(--font-mono)', fontSize:11 }}/>
                    {Number(a.residual_value_idr) > Number(registryByCode[a.asset_code]?.purchase_price_idr || Infinity) && (
                      <div style={{ fontSize:10, color:'var(--down)', marginTop:2 }}>Nilai Residu melebihi Harga Beli</div>)}
                  </td>
                  {/* Nilai buku DIHITUNG dari harga beli dan masa manfaat di Asset
                      Registry — tidak diketik, supaya satu aset tidak punya dua
                      nilai buku yang berbeda di dua halaman. */}
                  <td>
                    {(() => {
                      const reg = registryByCode[a.asset_code]
                      const bv = reg ? assetBookValue({ ...reg,
                        useful_life_months: a.useful_life_months || reg.useful_life_months || 48,
                        residual_value_idr: a.residual_value_idr }, form, AS_OF) : null
                      if (!bv) return (
                        <div>
                          <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>—</span>
                          <div style={{ fontSize:10, color:'var(--warn)', marginTop:2 }}>
                            {reg ? 'harga / tanggal beli belum diisi' : 'tidak ada di registry'}
                          </div>
                        </div>)
                      return (
                        <div>
                          <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-100)' }}>
                            {Number(bv.book).toLocaleString('id-ID')}
                          </span>
                          <div style={{ fontSize:10, color:'var(--text-300)', marginTop:2 }}>
                            {bv.age}/{bv.life} bln · susut {idrShort(bv.depPerMonth)}/bln
                          </div>
                        </div>)
                    })()}
                  </td>
                  <td>
                    <select className="select w-full" style={{ width:100, padding:'4px 6px', fontSize:11.5, cursor:'pointer' }} value={a.criticality || 'normal'} onChange={e => updateAsset(a, { criticality:e.target.value })}>
                      <option value="critical">Kritis</option>
                      <option value="high">Penting</option>
                      <option value="normal">Normal</option>
                    </select>
                  </td>
                  {/* Kesehatan milik monitoring. Ditampilkan BACA-SAJA supaya orang
                      yang mengisi biaya tahu kondisi perangkatnya, tanpa bisa
                      mengubahnya — penulisan dari sini pernah menimpa status
                      registry dan membuat Down/Saturated berubah jadi Active. */}
                  <td>
                    {(() => {
                      const reg = registryByCode[a.asset_code]
                      if (!reg) return <span style={{ fontSize:11, color:'var(--text-300)', fontStyle:'italic' }}>—</span>
                      return <span className={`badge ${HEALTH_BADGE[reg.status] || 'badge-unknown'}`}
                        style={{ fontSize:9.5 }} title="Dari Asset Registry · tidak dapat diubah di sini">
                        {HEALTH_LABEL[reg.status] || reg.status}
                      </span>
                    })()}
                  </td>
                  {/* Satu-satunya penentu beban idle. Aturannya ditampilkan di sel
                      supaya ambang 30 hari tidak tersembunyi di balik rumus. */}
                  <td>
                    <input className="input" type="date" style={{ width:130, padding:'4px 6px', fontFamily:'var(--font-mono)', fontSize:11 }}
                      value={a.idle_since || ''} onChange={e => updateAsset(a, { idle_since:e.target.value || null })}/>
                    {(() => {
                      const amb = Number(form.idle_threshold_days || 30)
                      if (!a.idle_since) return <div style={{ fontSize:10, color:'var(--text-300)', marginTop:3 }}>tidak dihitung</div>
                      // FIN-IT-09 AC4: perangkat Down tidak dianggap idle.
                      if (String(registryByCode[a.asset_code]?.status || '').toLowerCase() === 'down')
                        return <div style={{ fontSize:10, marginTop:3, color:'var(--down)' }}>perangkat Down — dihitung di Dampak Downtime</div>
                      const hari = Math.max(0, Math.floor((AS_OF - new Date(a.idle_since)) / 86400000))
                      const masuk = hari >= amb
                      return <div style={{ fontSize:10, marginTop:3, color: masuk ? 'var(--warn)' : 'var(--text-300)' }}>
                        {hari} hari — {masuk ? 'masuk beban' : `belum masuk beban (ambang ${amb})`}
                      </div>
                    })()}
                  </td>
                  <td><button className="btn btn-sm-ghost" aria-label="Hapus" onClick={() => removeAsset(a)} style={{ padding:'3px 7px', color:'var(--down)' }}><Trash2 size={12}/></button></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>
      ))}

      {/* ── Biaya insiden (BI-02..04) ───────────────────────────────────── */}
      {SUMBER_ASET[tab] && (() => {
        const rows = incidentWorklist({ tickets, module: tab, periode, assets: tab === 'BLD' ? modAssets : itAssets, vehicles, costs })
        const shown = rows.filter(r => (incFilter === 'all' || r.status === incFilter)
          && (!incSearch || `${r.code} ${r.asset || ''} ${r.targetName || ''}`.toLowerCase().includes(incSearch.toLowerCase())))
        const total = rows.reduce((n, r) => n + (r.status === 'filled' ? Number(r.amount) || 0 : 0), 0)
        const cnt = (s) => rows.filter(r => r.status === s).length
        const small = { padding:'4px 6px', fontSize:11.5 }
        // Unduh template, baca berkas, dan pratinjau pindah ke dialog Import
        // Biaya Insiden. Di sini tinggal menyimpan baris yang sudah dinyatakan
        // valid di sana — supaya aturan validasinya hidup di satu tempat saja.
        const simpanImpor = (baris) => {
          let next = costs
          baris.forEach(b => {
            next = saveIncidentCost(tenantId, b.code, {
              amount: b.amount, none: b.amount === 0,
              category: b.category || 'Lainnya', note: b.note || null,
            })
          })
          setCosts(next)
          setImportMsg({ ok: baris.length, gagal: [] })
        }

        return (
        <div id="sec-insiden" className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginTop:16, scrollMarginTop:16 }}>
          <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12 }}>
            <div>
              <span className="sect-lbl">Biaya insiden · {periodeLabel(periode)}</span>
              {maps.pending[tab] > 0 && <span className="badge badge-warn" style={{ fontSize:9, marginLeft:8 }} title="Tiket korektif yang belum diisi biayanya">{maps.pending[tab]} belum diisi</span>}
              <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:2, lineHeight:1.55 }}>
                Tiket <b>korektif</b> modul {MODULE_TABS.find(t => t.key === tab)?.label} yang selesai di periode ini. Isi biaya pemulihan dari invoice —
                {tab === 'FLEET' ? ' masuk ke Pemeliharaan kendaraan.' : ' masuk ke Dampak Downtime dan TCO aset.'} Data tiket hanya dibaca.
              </div>
            </div>
            <div style={{ display:'flex', gap:6 }}>
              <button className="btn btn-sm-outline" onClick={() => setImportOpen(true)}><Upload size={12}/> Import Excel</button>
            </div>
          </div>
          {importMsg && (
            <div style={{ padding:'8px 16px', fontSize:11.5, background:'var(--bg-overlay)', borderBottom:'1px solid var(--border-dim)' }}>
              {importMsg.ok} baris biaya insiden diimpor.
              <button className="btn btn-sm-ghost" style={{ marginLeft:8, padding:'0 6px' }} onClick={() => setImportMsg(null)}>Tutup</button>
            </div>
          )}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4, minmax(0,1fr))', gap:10, padding:'12px 16px' }}>
            {[['Tiket selesai', rows.length], ['Sudah diisi', cnt('filled') + cnt('none')], ['Belum diisi', cnt('pending')], ['Total biaya', idrShort(total)]].map(([l, v]) => (
              <div key={l} style={{ background: l === 'Belum diisi' && v ? 'rgba(245,158,11,.10)' : 'var(--bg-overlay)', borderRadius:'var(--radius)', padding:'8px 10px' }}>
                <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{l}</div>
                <div style={{ fontSize:16, fontWeight:700, color: l === 'Belum diisi' && v ? 'var(--warn)' : 'var(--text-100)' }}>{v}</div>
              </div>
            ))}
          </div>
          <div style={{ display:'flex', gap:8, padding:'0 16px 10px' }}>
            <select className="select w-full" value={incFilter} onChange={e => setIncFilter(e.target.value)} style={{ ...small, width:150 }}>
              <option value="all">Semua status</option><option value="pending">Belum diisi</option>
              <option value="filled">Diisi</option><option value="none">Tanpa biaya</option><option value="noasset">Tanpa aset</option>
            </select>
            <input className="input" value={incSearch} onChange={e => setIncSearch(e.target.value)} placeholder="Cari no. tiket atau aset" style={{ ...small, flex:1 }}/>
          </div>
          <div style={{ overflowX:'auto' }}>
            <div className="table-container"><table className="table dtable">
              <thead><tr><th>No. Tiket</th><th>Selesai</th><th>{tab === 'FLEET' ? 'Kendaraan' : 'Aset'}</th><th>Judul</th><th>Biaya Pemulihan (Rp)</th><th>Kategori</th><th>Status</th></tr></thead>
              <tbody>
                {shown.length === 0 && (
                  <tr><td colSpan={7} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>
                    {rows.length ? 'Tidak ada tiket dengan filter ini.' : `Tidak ada tiket korektif yang selesai di ${periodeLabel(periode)}.`}
                  </td></tr>
                )}
                {shown.map(r => (
                  <tr key={r.code} style={{ opacity: r.status === 'noasset' ? .6 : 1, background: r.status === 'pending' ? 'rgba(245,158,11,.06)' : undefined }}>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)' }}>{r.code}</td>
                    <td style={{ fontSize:11.5, color:'var(--text-300)' }}>{String(r.closedAt).slice(0, 10)}{r.hours != null && <div style={{ fontSize:10 }}>{r.hours} jam</div>}</td>
                    <td style={{ fontSize:12 }}>{r.targetName || <span style={{ fontSize:10.5, color:'var(--warn)' }}>aset belum diisi di tiket</span>}</td>
                    <td style={{ fontSize:12 }}>{r.title}</td>
                    <td>
                      {r.status === 'noasset' ? <span style={{ fontSize:10.5, color:'var(--text-300)' }}>tidak bisa dibebankan</span> : (
                        <NumInput value={r.none ? 0 : r.amount} style={{ ...small, width:120, fontFamily:'var(--font-mono)' }}
                          onChange={v => setCost(r.code, { amount: v === '' ? '' : Number(v), none: false, category: r.category || 'Sparepart' })}/>
                      )}
                    </td>
                    <td>
                      {r.status !== 'noasset' && (r.none ? <span style={{ fontSize:11, color:'var(--text-300)' }}>—</span> : (
                        <div style={{ display:'flex', gap:4 }}>
                          <select className="select w-full" value={r.category} onChange={e => setCost(r.code, { category: e.target.value })} style={{ ...small, width:110 }}>
                            <option value="">— pilih —</option>
                            {COST_CATEGORIES.map(c => <option key={c}>{c}</option>)}
                          </select>
                          {r.status === 'pending' && <button className="btn btn-sm-ghost" style={{ padding:'2px 6px', fontSize:10.5 }} onClick={() => setCost(r.code, { none: true, amount: 0 })}>Tanpa biaya</button>}
                        </div>
                      ))}
                    </td>
                    <td><span className={`badge ${INC_STATUS[r.status].cls}`} style={{ fontSize:9.5 }}>{INC_STATUS[r.status].label}</span>
                      {r.none && <button className="btn btn-sm-ghost" style={{ padding:'0 4px', fontSize:10 }} onClick={() => setCost(r.code, { none: false, amount: '' })}>ubah</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
          {importOpen && (
            <ImportBiayaInsiden periodeLabel={periodeLabel(periode)} rows={rows} categories={COST_CATEGORIES}
              onImport={simpanImpor} onClose={() => setImportOpen(false)} />
          )}
          <div style={{ padding:'10px 16px', borderTop:'1px solid var(--border-dim)', fontSize:10.5, color:'var(--text-300)' }}>
            Biaya pemeliharaan <b>terjadwal</b> tidak diisi di sini — diambil dari Biaya Aktual Maintenance Window yang sudah selesai
            ({idrShort(maintenance.filter(m => (m.status === 'completed' || m.actual_cost_idr)
              && String(m.done_at || m.to_ts || '').slice(0, 7) === periode
              && (m.module || (m.scope === 'Armada' ? 'FLEET' : 'IT')) === tab).reduce((n, m) => n + Number(m.actual_cost_idr || 0), 0))} di {periodeLabel(periode)}).
          </div>
        </div>)
      })()}
      </fieldset>

      {/* ── Modal Tutup periode (PER-02) ─────────────────────────────────── */}
      {closeOpen && preview && (() => {
        const pendingAll = maps.pending.IT + maps.pending.FLEET
        const mwRunning = maintenance.filter(m => !(m.status === 'completed' || m.actual_cost_idr)
          && String(m.from_ts || '').slice(0, 7) <= periode && String(m.to_ts || '').slice(0, 7) >= periode).length
        const noBook = preview.itNoBook + preview.fl.rows.filter(r => !r.bv).length
        const excNoQty = preview.fl.excursions.filter(e => e.sev?.level > 0 && e.exposure == null).length
        const checks = [
          { ok: !dirty, warn: true, text: dirty ? 'Ada perubahan tarif yang belum disimpan' : 'Tarif sudah disimpan', go: () => goSection('sec-tarif') },
          { ok: !pendingAll, warn: true, text: pendingAll ? `${pendingAll} tiket insiden belum diisi biayanya` : 'Semua tiket insiden sudah diisi', go: () => { setTab(maps.pending.IT ? 'IT' : 'FLEET'); goSection('sec-insiden') } },
          { ok: !mwRunning, warn: true, text: mwRunning ? `${mwRunning} maintenance window belum selesai` : 'Tidak ada maintenance window yang berlangsung' },
          { ok: !noBook, warn: false, text: noBook ? `${noBook} aset/kendaraan tanpa data pembelian · Nilai Buku tetap kosong` : 'Semua aset & kendaraan punya data pembelian' },
          { ok: !excNoQty, warn: false, text: excNoQty ? `${excNoQty} excursion tanpa jumlah produk terdampak` : 'Tidak ada excursion tanpa jumlah produk terdampak' },
        ]
        const warnings = checks.filter(c => !c.ok && c.warn).length
        const tutup = () => {
          const snapshot = {
            it_headline: preview.cfo.headline, it_downtime: preview.cfo.downtimeImpact,
            fleet_tco: preview.fl.tco, incident_costs: sumMap(maps.itRecovery) + sumMap(maps.fleetMaint),
            settings: form, at: new Date().toISOString(),
            // Ringkasan eksekutif ikut dibekukan: CFO Dashboard membaca periode
            // terkunci dari sini (PRD CFO Dashboard C4 / CFO-09).
            exec: execSnapshot(computeExecutive({
              tenantId, finRows: assets, events, slas, settings: form,
              registry: registry.filter(r => r.module === 'IT'), tickets, maintenance,
              fleetFin: fleet, vehicles,
              trips: loadTrips(tenantId), excursions: loadExcursions(tenantId), compartments: loadCompartments(tenantId),
            }, periode, slaEvents)),
          }
          setPeriods(closePeriod(tenantId, periode, 'Company Admin', snapshot)); setCloseOpen(false)
        }
        return (
          <div style={{ position:'fixed', inset:0, zIndex:90, background:'rgba(0,0,0,.55)', display:'flex', alignItems:'center', justifyContent:'center' }} onClick={() => setCloseOpen(false)}>
            <div role="dialog" aria-modal="true" aria-label="Tutup periode" onClick={e => e.stopPropagation()}
              style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', width:540, maxWidth:'92vw', padding:20 }}>
              <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-100)' }}>Tutup periode {periodeLabel(periode)}</h2>
              <div style={{ fontSize:12, color:'var(--text-300)', margin:'4px 0 14px', lineHeight:1.55 }}>
                Angka semua modul untuk {periodeLabel(periode)} akan dikunci beserta tarif yang dipakai. Perubahan setelah ini hanya berlaku untuk periode berikutnya.
              </div>
              <div style={{ fontSize:12, fontWeight:600, marginBottom:6 }}>Pemeriksaan data</div>
              <div style={{ border:'1px solid var(--border-dim)', borderRadius:'var(--radius)' }}>
                {checks.map((c, i) => (
                  <div key={i} style={{ display:'flex', gap:8, alignItems:'center', padding:'8px 10px', fontSize:12,
                    borderTop: i ? '1px solid var(--border-dim)' : 'none', background: !c.ok && c.warn ? 'rgba(245,158,11,.08)' : undefined }}>
                    {c.ok ? <Check size={14} style={{ color:'var(--up)' }}/> : c.warn ? <AlertTriangle size={14} style={{ color:'var(--warn)' }}/> : <Info size={14} style={{ color:'var(--text-300)' }}/>}
                    <span style={{ flex:1, color: !c.ok && c.warn ? 'var(--warn)' : !c.ok ? 'var(--text-300)' : 'var(--text-200)' }}>{c.text}</span>
                    {!c.ok && c.go && <button className="btn btn-sm-ghost" style={{ padding:'0 6px', fontSize:11 }} onClick={() => { c.go(); setCloseOpen(false) }}>Buka</button>}
                  </div>
                ))}
              </div>
              <div style={{ fontSize:12, fontWeight:600, margin:'14px 0 6px' }}>Angka yang akan dikunci</div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(3, minmax(0,1fr))', gap:8 }}>
                {[['Total Financial Exposure IT', preview.cfo.headline], ['Dampak Downtime IT', preview.cfo.downtimeImpact], ['TCO armada', preview.fl.tco]].map(([l, v]) => (
                  <div key={l} style={{ background:'var(--bg-overlay)', borderRadius:'var(--radius)', padding:'8px 10px' }}>
                    <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{l}</div>
                    <div style={{ fontFamily:'var(--font-mono)', fontSize:13, fontWeight:700 }}>{idrShort(v)}</div>
                  </div>
                ))}
              </div>
              {warnings > 0 && (
                <label style={{ display:'flex', gap:8, alignItems:'flex-start', margin:'14px 0 0', fontSize:12, color:'var(--text-200)' }}>
                  <input className="input" type="checkbox" checked={closeAck} onChange={e => setCloseAck(e.target.checked)} style={{ marginTop:2 }}/>
                  Saya paham {warnings} peringatan di atas: biaya yang belum diisi dihitung 0 dan maintenance yang berlangsung belum ikut.
                </label>
              )}
              <div style={{ display:'flex', gap:8, justifyContent:'flex-end', marginTop:16 }}>
                <button className="btn btn-sm-outline" onClick={() => setCloseOpen(false)}>Batal</button>
                <button className="btn btn-sm-primary" disabled={warnings > 0 && !closeAck} onClick={tutup}><Lock size={13}/> Tutup periode</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ── Riwayat periode (PER-03) ─────────────────────────────────────── */}
      {histOpen && (
        <div style={{ position:'fixed', inset:0, zIndex:90, background:'rgba(0,0,0,.55)', display:'flex', alignItems:'center', justifyContent:'center' }} onClick={() => setHistOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Riwayat periode" onClick={e => e.stopPropagation()}
            style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', width:600, maxWidth:'92vw', padding:20 }}>
            <h2 style={{ fontSize:16, fontWeight:700, color:'var(--text-100)', marginBottom:12 }}>Riwayat periode</h2>
            <div className="table-container"><table className="table dtable">
              <thead><tr><th>Periode</th><th>Status</th><th>Riwayat</th><th></th></tr></thead>
              <tbody>
                {periodeOptions(12).filter(o => o.value < currentPeriode()).map(o => {
                  const p = periods[o.value] || { status:'open', history:[] }
                  return (
                    <tr key={o.value}>
                      <td style={{ fontSize:12 }}>{o.label}</td>
                      <td><span className={`badge ${p.status === 'closed' ? 'badge-unknown' : 'badge-up'}`} style={{ fontSize:9.5 }}>{p.status === 'closed' ? 'Terkunci' : 'Terbuka'}</span></td>
                      <td style={{ fontSize:10.5, color:'var(--text-300)' }}>
                        {(p.history || []).length === 0 ? '—' : p.history.map((h, i) => (
                          <div key={i}>{new Date(h.at).toLocaleString('id-ID')} · {h.action} oleh {h.by}{h.reason ? ` — "${h.reason}"` : ''}</div>
                        ))}
                      </td>
                      <td>
                        {p.status === 'closed' && (reopenFor === o.value ? (
                          <div style={{ display:'flex', gap:4 }}>
                            <input className="input" autoFocus value={reopenWhy} onChange={e => setReopenWhy(e.target.value)} placeholder="Alasan wajib" style={{ padding:'3px 6px', fontSize:11, width:140 }}/>
                            <button className="btn btn-sm-primary" disabled={!reopenWhy.trim()} style={{ padding:'2px 8px', fontSize:11 }}
                              onClick={() => { setPeriods(reopenPeriod(tenantId, o.value, 'Company Admin', reopenWhy.trim())); setReopenFor(null); setReopenWhy('') }}>Buka</button>
                          </div>
                        ) : (
                          <button className="btn btn-sm-ghost" style={{ fontSize:11 }} onClick={() => { setReopenFor(o.value); setReopenWhy('') }}>Buka kembali</button>
                        ))}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table></div>
            <div style={{ display:'flex', justifyContent:'flex-end', marginTop:12 }}>
              <button className="btn btn-sm-outline" onClick={() => setHistOpen(false)}>Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
