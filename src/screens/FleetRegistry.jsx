import { useState, useEffect, useId, cloneElement } from 'react'
import { Search, Download, Truck, MapPin, Clock, Fuel, ChevronLeft, Plus, X, Upload, Snowflake, Pencil, Trash2, Thermometer, Check } from 'lucide-react'
import ImportMaster from '../components/ImportMaster'
import { Vehicles, listTrips, nextCode, Sites, Maintenance } from '../lib/api'
import { loadTrips } from '../lib/trips'
import { profilesForDomain, ASSET_TYPES } from '../lib/deviceProfiles'
import { useFocusTrap, onActivateKey } from '../lib/a11y'
import { idr } from '../lib/finance'
import LocHierarchyField from '../components/LocHierarchyField'
import ComplianceDocs from '../components/ComplianceDocs'
import FuelConsumptionTab from '../components/FuelConsumptionTab'
import {
  compartmentsOf, statusOf, sensorIssue, CMP_STATUS, ZONE_PRESETS, ZONE_KEYS,
  addCompartment, updateCompartment, removeCompartment,
  MAX_CMP_PER_VEHICLE, MAX_TOLERANCE_MIN, MAX_PRECOOL_MIN,
} from '../lib/coldchain'

// Protokol integrasi telematik (PRD 12.2).
const FLEET_PROTOCOLS = ['Fleet IoT API (REST)', 'MQTT', 'Teltonika', 'FMS/CAN', 'REST API']
const vehProtocol = (v) => v.protocol || 'Fleet IoT API (REST)'

// Status ADMINISTRATIF — keputusan manusia soal kendaraan, bukan keadaan yang
// dibaca perangkat. Status pergerakan (Bergerak/Idle/Offline) datang dari GPS
// tracker dan sengaja TIDAK punya isian di mana pun.
const ADMIN_STATUS = ['Aktif', 'Maintenance', 'Out of Service', 'Retired']
const adminOf = (v) => v.admin_status || 'Aktif'
// Maintenance yang rencana selesainya sudah lewat. Ditandai, TIDAK diaktifkan
// sendiri — tanggal yang lewat bukan bukti kendaraan sudah layak jalan.
const mtLewatJadwal = (v) => adminOf(v) === 'Maintenance' && v.maintenance_end
  && v.maintenance_end < new Date().toISOString().slice(0, 10)

// Tipe perangkat yang membawa zona suhu. Kompartemennya diisi sekalian saat
// kendaraan didaftarkan — satu kendaraan satu kompartemen (MVP).
const COLD_TYPES = ['Cargo Compartment', 'Reefer Unit']

const NA = <span style={{fontSize:11,color:'var(--text-300)'}}>N/A</span>

// Nilai buku kendaraan — garis lurus dari harga beli sampai habis pada akhir
// umur ekonomis. Tiga isiannya ada di form yang sama dengan pendaftaran
// kendaraan, bukan di halaman terpisah (CR-05, CR-06).
export function nilaiBuku(v, asOf = new Date()) {
  const harga = Number(v?.purchase_price_idr)
  const tahun = Number(v?.purchase_year)
  const umur = Number(v?.economic_life_years)
  if (!(harga > 0) || !(tahun > 0) || !(umur > 0)) return null
  const jalan = Math.max(0, asOf.getFullYear() - tahun)
  const sisa = Math.max(0, umur - jalan)
  return Math.round(harga * (sisa / umur))
}

const EMPTY_FLEET = {
  plate:'', brand:'', model:'', imei:'', type:'Vehicle',
  profileId:'', site:'Jakarta Pusat', hier_site:'', loc_node:'',
  admin_status:'Aktif', admin_reason:'',
  mt_cost:'', mt_start:'', mt_end:'',
  mt_real_cost:'', mt_done:'',
  purchase_price_idr:'', purchase_year:'', economic_life_years:'',
  odometer_km:'',
  protocol:'Fleet IoT API (REST)',
  // Kompartemen — hanya terpakai bila tipe perangkatnya cold-chain.
  cmp_name:'', cmp_zone:'chiller',
  cmp_setpoint: ZONE_PRESETS.chiller.setpoint, cmp_min: ZONE_PRESETS.chiller.min,
  cmp_max: ZONE_PRESETS.chiller.max, cmp_tol: ZONE_PRESETS.chiller.tol,
  cmp_precool: ZONE_PRESETS.chiller.precool, cmp_active: true,
}

// IMEI GPS tracker: 15 digit angka (14 + 1 check digit) sesuai standar 3GPP.
const IMEI_RE = /^\d{15}$/
// Tipe aset fleet mengikuti daftar kanonik yang sama dengan Device Profile
// Type, supaya profil bisa disaring persis menurut tipe yang dipilih.
const FLEET_TYPES = ASSET_TYPES.fleet

function Field({ label, children }) {
  const id = useId()
  return (
    <label htmlFor={id} style={{display:'flex', flexDirection:'column', gap:6}}>
      <span style={{fontSize:12, color:'var(--text-300)'}}>{label}</span>
      {cloneElement(children, { id })}
    </label>
  )
}

const fromDB = v => ({ ...v, _uuid: v.id, id: v.code, eng: v.engine_status, lastSvc: v.last_service, nextSvc: v.next_service })

const statusConfig = {
  moving:  { label:'Bergerak', cls:'badge-up' },
  idle:    { label:'Idle',     cls:'badge-warn' },
  offline: { label:'Offline',  cls:'badge-critical' },
}

const engConfig = {
  OK:   <span className="badge badge-up">OK</span>,
  WARN: <span className="badge badge-warn">WARNING</span>,
  DTC:  <span className="badge badge-critical">DTC</span>,
}

const INP = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)',
  borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)',
  outline:'none', boxSizing:'border-box' }

function Fld({ label, children }) {
  return (
    <label style={{ display:'flex', flexDirection:'column', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {children}
    </label>
  )
}

export default function FleetRegistry({ tenantId, navParams, onNavigate }) {
  const [search, setSearch] = useState('')
  const [statusF, setStatusF] = useState('all')
  const [siteF, setSiteF] = useState('Semua')
  const [sel, setSel] = useState(null)
  const [showHistory, setShowHistory] = useState(false)
  // CR-40: tab di panel detail kendaraan. Kembali ke Detail tiap kali
  // kendaraan lain dibuka.
  const [detailTab, setDetailTab] = useState('detail')
  useEffect(() => { setDetailTab('detail') }, [sel?._uuid])
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState(null)
  const [trips, setTrips] = useState([])
  const [busy, setBusy] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState(EMPTY_FLEET)
  const [needsService, setNeedsService] = useState(false)
  // Master kompartemen berpendingin. `cmpTick` memaksa daftar dibaca ulang
  // setelah tambah/ubah/hapus — datanya di localStorage, bukan state React.
  const [cmpForm, setCmpForm] = useState(null)   // null = modal tertutup
  const [cmpTick, setCmpTick] = useState(0)

  // Zona menentukan setpoint & rentang bawaan. Diisi otomatis saat preset
  // dipilih, tetapi tetap boleh ditimpa — ada pelanggan yang memakai ambang
  // lebih ketat daripada standar industri.
  const emptyCmp = (vehicle) => {
    const z = ZONE_PRESETS.chiller
    return { vehicle, name:'', zone:'chiller', setpoint:z.setpoint, min:z.min, max:z.max,
      tolerance_min:z.tol, precool_min:z.precool, sensor_mac:'', door_mac:'',
      battery:100, rssi:-60, last_seen:0, temp:null, humidity:55, door:'closed', active:true }
  }
  const setCmpZone = (key) => setCmpForm(f => {
    const z = ZONE_PRESETS[key]
    return { ...f, zone:key, setpoint:z.setpoint, min:z.min, max:z.max,
      tolerance_min:z.tol, precool_min:z.precool }
  })
  const saveCmp = () => {
    if (!cmpForm.name.trim()) { setErr('Nama kompartemen wajib diisi'); return }
    const mn = Number(cmpForm.min), mx = Number(cmpForm.max)
    const sp = Number(cmpForm.setpoint), tol = Number(cmpForm.tolerance_min)
    if (!Number.isFinite(mn) || !Number.isFinite(mx) || !Number.isFinite(sp)) {
      setErr('Setpoint, minimum, dan maksimum harus berupa angka'); return
    }
    if (mn >= mx) { setErr('Suhu minimum harus lebih kecil dari maksimum'); return }
    // Setpoint di luar rentangnya sendiri membuat kompartemen mustahil normal.
    if (sp < mn || sp > mx) { setErr(`Setpoint harus berada di antara ${mn}°C dan ${mx}°C`); return }
    // Toleransi tanpa batas atas adalah cara paling mudah mematikan pengawasan
    // tanpa terlihat mematikannya — excursion tidak akan pernah tercatat.
    if (!Number.isFinite(tol) || tol < 0 || tol > MAX_TOLERANCE_MIN) {
      setErr(`Toleransi harus antara 0 dan ${MAX_TOLERANCE_MIN} menit`); return
    }
    const pre = Number(cmpForm.precool_min)
    if (!Number.isFinite(pre) || pre < 0 || pre > MAX_PRECOOL_MIN) {
      setErr(`Pre-cooling harus antara 0 dan ${MAX_PRECOOL_MIN} menit`); return
    }
    const payload = {
      ...cmpForm, name: cmpForm.name.trim(),
      setpoint: Number(cmpForm.setpoint), min: Number(cmpForm.min), max: Number(cmpForm.max),
      tolerance_min: Number(cmpForm.tolerance_min),
      precool_min: Number(cmpForm.precool_min),
      // Kompartemen baru belum punya suhu. Sengaja null, bukan setpoint —
      // angka yang belum pernah diukur tidak boleh terlihat seperti bacaan.
      temp: cmpForm.id ? cmpForm.temp : null,
    }
    try {
      if (cmpForm.id) updateCompartment(tenantId, cmpForm.id, payload)
      else addCompartment(tenantId, payload)
    } catch (e) { setErr(e.message); return }
    setCmpForm(null); setErr(null); setCmpTick(t => t + 1)
  }
  const delCmp = (c) => {
    if (!window.confirm(`Hapus kompartemen "${c.name}"? Riwayat excursion-nya ikut kehilangan rujukan.`)) return
    removeCompartment(tenantId, c.id); setCmpTick(t => t + 1)
  }

  const detailRef = useFocusTrap(Boolean(sel))
  const addRef = useFocusTrap(showAdd)

  // CR-09 — form yang sama dipakai untuk menambah dan mengubah. editId null
  // berarti menambah. Kompartemen tidak ikut di mode ubah: pengelolaannya
  // sudah ada di panel detail, dan menaruhnya di dua tempat membuat dua jalur
  // yang bisa berbeda hasil.
  const [editId, setEditId] = useState(null)

  // ── Penutupan maintenance ────────────────────────────────────────────────
  // Tanggal selesai yang diketik seminggu lalu adalah RENCANA. Melewati tanggal
  // itu tidak membuktikan kendaraan sudah layak jalan — yang tahu hanya bengkel.
  // Karena itu kendaraan tidak pernah kembali Aktif sendiri: lewat jadwal hanya
  // ditandai, dan seseorang harus menutupnya sambil mencatat biaya nyata.
  const [tutupMt, setTutupMt] = useState(null)   // kendaraan yang sedang ditutup
  const [mtReal, setMtReal] = useState({ cost:'', done:'', note:'' })
  const [mtErr, setMtErr] = useState(null)
  const bukaTutupMt = (v) => {
    setMtReal({ cost: v.maintenance_cost_idr ?? '', done: new Date().toISOString().slice(0,10), note:'' })
    setMtErr(null); setTutupMt(v)
  }
  const simpanTutupMt = async () => {
    if (!(Number(mtReal.cost) > 0)) { setMtErr('Biaya maintenance yang sebenarnya wajib diisi'); return }
    if (!mtReal.done) { setMtErr('Tanggal selesai wajib diisi'); return }
    if (tutupMt.maintenance_start && mtReal.done < tutupMt.maintenance_start) {
      setMtErr('Tanggal selesai tidak boleh lebih awal dari tanggal mulai'); return
    }
    setBusy(true)
    try {
      await Vehicles.update(tutupMt._uuid, {
        admin_status:'Aktif', admin_reason:null,
        // Rencana TIDAK ditimpa — selisih rencana vs nyata itu informasinya.
        maintenance_actual_cost_idr: Number(mtReal.cost),
        maintenance_done_at: mtReal.done,
        maintenance_close_note: mtReal.note.trim() || null,
      })
      setTutupMt(null); setSel(null); load()
    } catch (e) { setMtErr(e.message) }
    finally { setBusy(false) }
  }
  // Status bisa diubah dari dua tempat: tombol Selesaikan Maintenance dan form
  // ini. Keduanya harus meminta hal yang sama, kalau tidak form jadi pintu
  // belakang yang melewatkan biaya nyata.
  const asalMaintenance = editId
    ? adminOf((rows ?? []).find(v => v._uuid === editId) || {}) === 'Maintenance'
    : false
  const keluarMaintenance = asalMaintenance && form.admin_status !== 'Maintenance'

  const openAdd  = () => { setEditId(null); setForm(EMPTY_FLEET); setErr(null); setShowAdd(true) }
  const openEdit = (v) => {
    setEditId(v._uuid)
    setForm({
      ...EMPTY_FLEET,
      plate: v.plate || '', brand: v.brand || '', model: v.model || '',
      imei: v.imei || '', type: v.type || 'Vehicle',
      profileId: v.device_profile_id || '', site: v.site || '',
      hier_site: v.hier_site || '', loc_node: v.loc_node || '',
      admin_status: v.admin_status || 'Aktif', admin_reason: v.admin_reason || '',
      mt_cost: v.maintenance_cost_idr ?? '',
      mt_start: v.maintenance_start || '', mt_end: v.maintenance_end || '',
      // Diisi awal dengan perkiraan dan tanggal hari ini; keduanya baru dipakai
      // bila statusnya memang dipindahkan keluar dari Maintenance.
      mt_real_cost: v.maintenance_cost_idr ?? '',
      mt_done: new Date().toISOString().slice(0,10),
      purchase_price_idr: v.purchase_price_idr ?? '',
      purchase_year: v.purchase_year ?? '',
      economic_life_years: v.economic_life_years ?? '',
      odometer_km: v.odometer_start_km ?? '',
      protocol: v.protocol || 'Fleet IoT API (REST)',
    })
    setErr(null); setShowAdd(true)
  }
  const closeAdd = () => { if (!busy) { setShowAdd(false); setEditId(null) } }
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const fleetProfiles = profilesForDomain(tenantId, 'fleet')
  const [siteOpts, setSiteOpts] = useState([])   // dari Site Master (Settings ▸ Sites)
  useEffect(() => { Sites.list(tenantId).then(rows => setSiteOpts((rows || []).filter(s => s.active !== false).map(s => s.name))).catch(() => {}) }, [tenantId])
  // Driver diambil dari Driver Master, bukan diketik bebas — supaya nama yang
  // sama tidak tertulis dalam beberapa ejaan dan kendaraan selalu merujuk ke
  // pengemudi yang benar-benar terdaftar. Yang berstatus nonaktif disaring;
  // status lain (mis. Cuti) tetap muncul karena penugasannya belum berakhir.
  // Pengemudi TIDAK disimpan sebagai kolom di kendaraan. Hubungan pengemudi dan
  // kendaraan hanya ada di trip, jadi "pengemudi saat ini" dibaca dari trip yang
  // sedang berjalan — bukan dari isian yang bisa basi tanpa ada yang tahu.
  const [tripRows, setTripRows] = useState([])
  useEffect(() => { setTripRows(loadTrips(tenantId)) }, [tenantId])
  const driverNow = (plate) => tripRows.find(t => t.plate === plate && t.status === 'in_transit')?.driver || null

  const createVehicle = async () => {
    if (busy) return
    const plate = form.plate.trim()
    if (!plate) { setErr('No. plat wajib diisi'); return }
    // Plat adalah identitas kendaraan di jalan — dua baris dengan plat sama
    // membuat trip, biaya, dan riwayat servis menempel ke baris yang salah.
    const lain = (rows ?? []).filter(v => v._uuid !== editId)
    if (lain.some(v => String(v.plate).toLowerCase() === plate.toLowerCase())) {
      setErr(`Plat ${plate} sudah terdaftar`); return
    }
    const imei = form.imei.trim()
    if (imei && !IMEI_RE.test(imei)) { setErr('IMEI harus 15 digit angka'); return }
    // IMEI menempel ke satu perangkat fisik — tidak boleh dipakai dua kendaraan.
    if (imei && lain.some(v => v.imei === imei)) { setErr(`IMEI ${imei} sudah dipakai kendaraan lain`); return }
    if (form.admin_status !== 'Aktif' && !form.admin_reason.trim()) {
      setErr('Alasan wajib diisi untuk status administratif selain Aktif'); return
    }
    // Maintenance menahan kendaraan dari penjadwalan DAN menahan uang. Tanpa
    // biaya dan rentang waktunya, "Maintenance" cuma label: tidak ada yang tahu
    // kapan kendaraan kembali dan berapa yang sudah dikeluarkan.
    if (form.admin_status === 'Maintenance') {
      if (!(Number(form.mt_cost) > 0)) { setErr('Perkiraan biaya maintenance wajib diisi'); return }
      if (!form.mt_start || !form.mt_end) { setErr('Tanggal mulai dan rencana selesai maintenance wajib diisi'); return }
      if (form.mt_end < form.mt_start) { setErr('Rencana selesai tidak boleh lebih awal dari tanggal mulai'); return }
    }
    if (keluarMaintenance) {
      if (!(Number(form.mt_real_cost) > 0)) { setErr('Biaya maintenance yang sebenarnya wajib diisi saat keluar dari status Maintenance'); return }
      if (!form.mt_done) { setErr('Tanggal selesai maintenance wajib diisi'); return }
    }
    const thnIni = new Date().getFullYear()
    if (form.purchase_year !== '' && (Number(form.purchase_year) < 1980 || Number(form.purchase_year) > thnIni)) {
      setErr(`Tahun beli harus antara 1980 dan ${thnIni}`); return
    }
    if (form.economic_life_years !== '' && (Number(form.economic_life_years) < 1 || Number(form.economic_life_years) > 30)) {
      setErr('Umur ekonomis harus antara 1 dan 30 tahun'); return
    }
    const cold = COLD_TYPES.includes(form.type) && !editId
    if (cold) {
      if (!form.cmp_name.trim()) { setErr('Nama kompartemen wajib diisi untuk tipe perangkat cold-chain'); return }
      const mn = Number(form.cmp_min), mx = Number(form.cmp_max), sp = Number(form.cmp_setpoint)
      const tol = Number(form.cmp_tol), pre = Number(form.cmp_precool)
      if (!(mn < mx)) { setErr('Suhu minimum harus lebih kecil dari maksimum'); return }
      if (!(sp >= mn && sp <= mx)) { setErr(`Setpoint harus berada di antara ${mn}°C dan ${mx}°C`); return }
      if (!(tol >= 0 && tol <= MAX_TOLERANCE_MIN)) { setErr(`Toleransi harus antara 0 dan ${MAX_TOLERANCE_MIN} menit`); return }
      if (!(pre >= 0 && pre <= MAX_PRECOOL_MIN)) { setErr(`Pre-cooling harus antara 0 dan ${MAX_PRECOOL_MIN} menit`); return }
    }
    setBusy(true); setErr(null)
    try {
      const isiUmum = {
        plate, imei: imei || null, type: form.type,
        brand: form.brand.trim(), model: form.model.trim(),
        site: form.site.trim(),
        admin_status: form.admin_status,
        admin_reason: form.admin_status === 'Aktif' ? null : form.admin_reason.trim(),
        // Angka dan tanggal di sini RENCANA, bukan hasil. Realisasinya dicatat
        // saat maintenance ditutup, supaya selisih rencana vs nyata terlihat.
        maintenance_cost_idr: form.admin_status === 'Maintenance' ? Number(form.mt_cost) : null,
        maintenance_start: form.admin_status === 'Maintenance' ? form.mt_start : null,
        maintenance_end: form.admin_status === 'Maintenance' ? form.mt_end : null,
        // Hasil nyata hanya ditulis saat benar-benar keluar dari Maintenance.
        ...(keluarMaintenance ? {
          maintenance_actual_cost_idr: Number(form.mt_real_cost),
          maintenance_done_at: form.mt_done,
        } : {}),
        // CR-05: dasar perhitungan nilai buku kendaraan.
        purchase_price_idr: form.purchase_price_idr === '' ? null : Number(form.purchase_price_idr),
        purchase_year: form.purchase_year === '' ? null : Number(form.purchase_year),
        economic_life_years: form.economic_life_years === '' ? null : Number(form.economic_life_years),
        // CR-04: satu kolom odometer. Isian ini titik awal; begitu tracker
        // mengirim, nilai perangkat yang dipakai dan isian ini jadi riwayat.
        odometer_start_km: form.odometer_km === '' ? null : Number(form.odometer_km),
        odometer_source: form.odometer_km === '' ? null : 'manual',
        protocol: form.protocol,
        device_profile_id: form.profileId || null,
        loc_node: form.loc_node || null,
      }
      if (editId) {
        // Status pergerakan, BBM, odometer berjalan, dan status mesin TIDAK
        // ikut dikirim: keempatnya milik perangkat dan tidak boleh ditimpa
        // dari form.
        await Vehicles.update(editId, isiUmum)
        setShowAdd(false); setEditId(null); load()
        setBusy(false); return
      }
      const code = await nextCode(tenantId, 'vehicles', 'VH')
      await Vehicles.create(tenantId, {
        code, ...isiUmum,
        // Milik perangkat. Kendaraan baru belum mengirim apa pun.
        status: 'offline', fuel: null, mileage: null, engine_status: null,
      })
      if (cold) {
        addCompartment(tenantId, {
          vehicle: code, name: form.cmp_name.trim(), zone: form.cmp_zone,
          setpoint: Number(form.cmp_setpoint), min: Number(form.cmp_min),
          max: Number(form.cmp_max), tolerance_min: Number(form.cmp_tol),
          precool_min: Number(form.cmp_precool),
          sensor_mac: '', door_mac: '',
          battery: null, rssi: null, door: null, last_seen: 0,
          temp: null, humidity: null, active: form.cmp_active,
        })
        setCmpTick(t => t + 1)
      }
      setShowAdd(false)
      load()
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  const load = () => { if(!tenantId) return; Vehicles.list(tenantId).then(d=>setRows(d.map(fromDB))).catch(e=>setErr(e.message)) }

  // Servis Berikutnya tidak lagi hanya angka di tabel kendaraan. Jadwal yang
  // sudah benar-benar dibuat di Maintenance Window lebih tahu: ia punya tanggal
  // yang disepakati, sedangkan next_service cuma proyeksi 90 hari dari servis
  // terakhir. Yang terdekat dan belum lewat yang dipakai.
  const [windows, setWindows] = useState([])
  useEffect(() => {
    if (!tenantId) return
    Maintenance.list(tenantId).then(d => setWindows(d ?? [])).catch(() => {})
  }, [tenantId])
  const servisBerikutnya = (v) => {
    const hariIni = new Date().toISOString().slice(0, 10)
    const jadwal = windows
      .filter(m => m.target_code === v.code && m.from_ts && String(m.from_ts).slice(0,10) >= hariIni)
      .map(m => String(m.from_ts).slice(0,10))
      .sort()[0]
    if (jadwal) return { tanggal: jadwal, sumber: 'jadwal' }
    return v.nextSvc ? { tanggal: v.nextSvc, sumber: 'proyeksi' } : null
  }

  // "Jadwalkan Servis" → persist a service schedule: stamp last_service today,
  // set next_service 90 days out, and clear the engine flag. Busy-guarded.
  const scheduleService = async (v) => {
    if(busy || !v?._uuid) return
    setBusy(true)
    try {
      const today = new Date()
      const next = new Date(today); next.setDate(next.getDate() + 90)
      const iso = d => d.toISOString().slice(0,10)
      const updated = await Vehicles.update(v._uuid, { last_service: iso(today), next_service: iso(next), engine_status: 'OK' })
      load()
      setSel(s => s && s._uuid === v._uuid ? fromDB(updated) : s)
    } catch(e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(()=>{ setRows(null); setErr(null); load() }, [tenantId])

  useEffect(()=>{
    if(!sel) return
    const h = e => { if(e.key === 'Escape') setSel(null) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [sel])

  useEffect(()=>{
    if(showHistory && sel?._uuid){
      setTrips([])
      listTrips(sel._uuid)
        .then(d=>setTrips(d.map(t => ({ id: t.code, date: t.trip_date, start: t.start_time, end: t.end_time, from: t.from_loc, to: t.to_loc, dist: Number(t.dist_km), fuel: Number(t.fuel_l), duration: t.duration_text, status: t.status }))))
        .catch(()=>setTrips([]))
    }
  }, [showHistory, sel?._uuid])

  const sites = ['Semua','Jakarta Pusat','Bandung','Surabaya','Makassar','Medan','Pontianak']

  // Tautan langsung dari pencarian global (FR-SPF-026).
  useEffect(() => {
    const code = navParams?.vehicleCode
    if (!code || !rows?.length) return
    const v = rows.find(x => x.id === code)
    if (v) { setSel(v); setShowHistory(false) }
  }, [navParams, rows])

  const filtered = (rows ?? []).filter(v => {
    const q = search.toLowerCase()
    const matchQ = !q || v.plate.toLowerCase().includes(q) || v.driver.toLowerCase().includes(q)
      || v.model.toLowerCase().includes(q) || (v.imei || '').includes(q)
    const matchS = statusF === 'all' || v.status === statusF
    const matchSite = siteF === 'Semua' || v.site === siteF
    const matchSvc = !needsService || v.eng !== 'OK'
    return matchQ && matchS && matchSite && matchSvc
  })

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Fleet Registry</h1>
          <div className="page-sub">{(rows ?? []).length} kendaraan terdaftar · {(rows ?? []).filter(v=>v.status==='moving').length} bergerak · {(rows ?? []).filter(v=>v.eng!=='OK').length} perlu perhatian</div>
        </div>
        <div style={{display:'flex',gap:8}}>
          <button className="btn btn-sm-outline" disabled title="Belum aktif — fase implementasi" style={{opacity:.5, cursor:'not-allowed'}}><Download size={13}/> Export</button>
          <button className="btn btn-sm-outline" onClick={()=>setShowImport(true)}><Upload size={13}/> Import</button>
          <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Add Fleet</button>
        </div>
      </div>

      {/* KPI — klik untuk memfilter tabel (klik lagi untuk reset) */}
      <div className="g4 mb-4">
        {[
          { label:'Bergerak',     val: (rows ?? []).filter(v=>v.status==='moving').length,  c:'c-up',   color:'var(--up)',     kind:'status', key:'moving' },
          { label:'Idle',         val: (rows ?? []).filter(v=>v.status==='idle').length,    c:'c-warn', color:'var(--warn)',   kind:'status', key:'idle' },
          { label:'Offline',      val: (rows ?? []).filter(v=>v.status==='offline').length, c:'c-down', color:'var(--down)',   kind:'status', key:'offline' },
          { label:'Perlu Servis', val: (rows ?? []).filter(v=>v.eng!=='OK').length,         c:'c-orange',color:'var(--orange)',kind:'svc' },
        ].map(k=>{
          const active = k.kind==='svc' ? needsService : statusF===k.key
          const onPick = k.kind==='svc'
            ? () => setNeedsService(s=>!s)
            : () => setStatusF(statusF===k.key ? 'all' : k.key)
          return (
          <div key={k.label} className={`kpi ${k.c}`} onClick={onPick} role="button" tabIndex={0}
            onKeyDown={onActivateKey(onPick)} aria-label={`Filter kendaraan: ${k.label}`}
            style={{cursor:'pointer', boxShadow: active ? `inset 0 0 0 2px ${k.color}` : 'none'}}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <Truck size={40} className="kpi-icon"/>
          </div>
        )})}
      </div>

      {/* Filter bar */}
      <div style={{display:'flex',gap:10,marginBottom:12,alignItems:'center',flexWrap:'wrap'}}>
        <div style={{position:'relative',flex:1,maxWidth:300}}>
          <Search size={13} style={{position:'absolute',left:10,top:'50%',transform:'translateY(-50%)',color:'var(--text-300)'}}/>
          <input className="input" aria-label="Cari kendaraan" style={{paddingLeft:30}} placeholder="Cari plat, IMEI, driver, model..."
            value={search} onChange={e=>setSearch(e.target.value)}/>
        </div>
        <div style={{display:'flex',gap:6}}>
          {[['all','Semua'],['moving','Bergerak'],['idle','Idle'],['offline','Offline']].map(([v,l])=>(
            <button key={v} onClick={()=>setStatusF(v)} className={`btn ${statusF===v?'btn-sm-primary':'btn-sm-outline'}`}>{l}</button>
          ))}
        </div>
        <select className="select w-full" aria-label="Filter lokasi" style={{width:'auto',minWidth:140}} value={siteF} onChange={e=>setSiteF(e.target.value)}>
          {sites.map(s=><option key={s}>{s}</option>)}
        </select>
      </div>

      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{padding:'10px 16px',borderBottom:'1px solid var(--border-dim)'}}>
          <span className="sect-lbl">Menampilkan {filtered.length} kendaraan</span>
        </div>
        <div style={{overflowX:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>
              <th>Status</th><th>No. Plat</th><th>IMEI</th><th>Tipe</th><th>Merk / Model</th>
              <th>Pengemudi Saat Ini</th><th>Site</th><th>Cold-Chain</th><th>BBM</th><th>Odometer</th><th>Mesin</th><th>Servis Berikutnya</th><th>Aksi</th>
            </tr></thead>
            <tbody>
              {rows===null && <tr><td colSpan={13} style={{textAlign:'center',padding:'24px',color:'var(--text-300)'}}>{err ? `Gagal memuat: ${err}` : 'Memuat data…'}</td></tr>}
              {rows!==null && filtered.length===0 && <tr><td colSpan={13} style={{textAlign:'center',padding:'24px',color:'var(--text-300)'}}>Tidak ada kendaraan</td></tr>}
              {filtered.map(v=>(
                <tr key={v._uuid} onClick={()=>{ setSel(sel?._uuid===v._uuid?null:v); setShowHistory(false) }} className={sel?._uuid===v._uuid?'selected':''} tabIndex={0} onKeyDown={onActivateKey(()=>{ setSel(sel?._uuid===v._uuid?null:v); setShowHistory(false) })} aria-label={`Buka detail kendaraan ${v.plate}`}>
                  <td>
                    {v.imei
                      ? <span className={`badge ${statusConfig[v.status]?.cls || ''}`}>{statusConfig[v.status]?.label || 'N/A'}</span>
                      : <span className="badge" style={{fontSize:9.5}}>belum terpasang</span>}
                    {adminOf(v) !== 'Aktif' && (
                      <div style={{marginTop:3}}>
                        <span className="badge badge-warn" style={{fontSize:9.5}}>{adminOf(v)}</span>
                        {mtLewatJadwal(v) && (
                          <span className="badge badge-critical" style={{fontSize:9.5}}
                            title={`Rencana selesai ${v.maintenance_end} sudah lewat — belum ditutup`}>LEWAT JADWAL</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td>
                    <span style={{fontFamily:'var(--font-mono)',fontSize:12.5,fontWeight:700,color:'var(--text-100)'}}>{v.plate}</span>
                  </td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:11,color: v.imei ? 'var(--text-200)' : 'var(--text-300)'}}>
                    {v.imei || <span style={{fontStyle:'italic'}}>belum terpasang</span>}
                  </td>
                  <td style={{fontSize:12,color:'var(--text-300)'}}>{v.type}</td>
                  <td>
                    <div style={{fontSize:12.5,color:'var(--text-100)'}}>{v.brand}</div>
                    <div style={{fontSize:11,color:'var(--text-300)'}}>{v.model}</div>
                  </td>
                  <td style={{color:'var(--text-200)',fontSize:12}}>
                    {driverNow(v.plate) || <span style={{fontSize:11,color:'var(--text-300)'}}>tidak dalam trip</span>}
                  </td>
                  <td style={{color:'var(--text-300)',fontSize:12}}>{v.site}</td>
                  <td onClick={e=>e.stopPropagation()}>{(() => {
                    // Berpendingin atau tidak ditentukan dari ADA-TIDAKNYA kompartemen
                    // terdaftar — bukan flag terpisah, supaya tidak mungkin ada
                    // kendaraan bertanda reefer tapi tanpa zona.
                    const cs = compartmentsOf(tenantId, v.id)
                    if (!cs.length) return <span style={{fontSize:11,color:'var(--text-300)'}}>—</span>
                    // Urutannya mengikuti lib/coldchain: yang tidak diketahui
                    // keadaannya tidak boleh diringkas menjadi "dalam batas".
                    const worst = cs.some(c => statusOf(c) === 'excursion') ? 'excursion'
                      : cs.some(c => statusOf(c) === 'stale') ? 'stale'
                      : cs.some(c => statusOf(c) === 'unlinked') ? 'unlinked'
                      : cs.some(c => statusOf(c) === 'warn') ? 'warn'
                      : cs.every(c => statusOf(c) === 'off') ? 'off' : 'ok'
                    const meta = CMP_STATUS[worst]
                    return (
                      <button className="btn btn-sm-ghost" style={{padding:0,display:'flex',flexDirection:'column',alignItems:'flex-start',gap:2}}
                        title={`Buka ${v.plate} di Cold-Chain Monitoring`}
                        onClick={()=>onNavigate && onNavigate('fleet-coldchain')}>
                        <span className={`badge ${meta.badge || 'badge-cyan'}`} style={{fontSize:9.5}}>{meta.label}</span>
                        <span style={{fontSize:10,color:'var(--text-300)'}}>{cs.length} zona</span>
                      </button>
                    )
                  })()}</td>
                  <td>
                    {v.fuel == null ? NA : (
                      <div style={{display:'flex',alignItems:'center',gap:6}}>
                        <div style={{width:36,height:4,background:'var(--bg-overlay)',borderRadius:2,overflow:'hidden'}}>
                          <div style={{width:`${v.fuel}%`,height:'100%',background:v.fuel<30?'var(--down)':v.fuel<50?'var(--warn)':'var(--up)',borderRadius:2}}/>
                        </div>
                        <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:v.fuel<30?'var(--down)':v.fuel<50?'var(--warn)':'var(--text-200)'}}>{v.fuel}%</span>
                      </div>
                    )}
                  </td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>
                    {v.mileage == null ? NA : `${v.mileage.toLocaleString('id-ID')} km`}
                  </td>
                  <td>{engConfig[v.eng] || NA}</td>
                  <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{(() => {
                    const sv = servisBerikutnya(v)
                    if (!sv) return NA
                    return (
                      <span title={sv.sumber === 'jadwal'
                        ? 'Dari Maintenance Window yang sudah dijadwalkan'
                        : 'Proyeksi 90 hari dari servis terakhir — belum ada jadwal'}>
                        {sv.tanggal}
                        <span style={{fontSize:9,marginLeft:5,color: sv.sumber === 'jadwal' ? 'var(--cyan)' : 'var(--text-300)'}}>
                          {sv.sumber === 'jadwal' ? 'terjadwal' : 'proyeksi'}
                        </span>
                      </span>
                    )
                  })()}</td>
                  {/* Baris dipakai untuk membuka detail, jadi tombolnya harus
                      menghentikan klik agar panel tidak ikut terbuka di belakang. */}
                  <td onClick={e=>e.stopPropagation()}>
                    <div style={{display:'flex',gap:4}}>
                      <button className="btn btn-sm-ghost" aria-label={`Ubah ${v.plate}`} title="Ubah kendaraan"
                        onClick={()=>openEdit(v)} style={{padding:'3px 7px'}}>
                        <Pencil size={12}/>
                      </button>
                      {adminOf(v) === 'Maintenance' && (
                        <button className="btn btn-sm-ghost" aria-label={`Selesaikan maintenance ${v.plate}`}
                          title="Selesaikan maintenance" onClick={()=>bukaTutupMt(v)}
                          style={{padding:'3px 7px',color:'var(--up)'}}>
                          <Check size={12}/>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      </div>

      {showImport && (
        <ImportMaster defId="vehicle" onClose={()=>setShowImport(false)}
          existingKeys={(rows ?? []).map(v => v.plate)}
          onApply={async (list) => {
            const byPlate = Object.fromEntries((rows ?? []).map(v => [String(v.plate).toLowerCase(), v]))
            for (const r of list) {
              const found = byPlate[String(r.plate).toLowerCase()]
              const payload = {
                plate:r.plate, imei:r.imei || null, type:r.type || 'Vehicle',
                brand:r.brand || '', model:r.model || '', driver:r.driver || '',
                site:r.site || '', status:r.status || 'idle',
                mileage: r.mileage === '' ? 0 : Number(r.mileage),
              }
              if (found) await Vehicles.update(found._uuid, payload)
              else {
                const code = await nextCode(tenantId, 'vehicles', 'VH')
                await Vehicles.create(tenantId, { code, ...payload, fuel:100, engine_status:'OK' })
              }
            }
            load()
          }}/>
      )}

      {sel && (
        <div style={{position:'fixed',inset:0,zIndex:80}} onClick={()=>setSel(null)}>
          <div role="dialog" aria-modal="true" aria-label={showHistory ? 'Riwayat perjalanan kendaraan' : 'Detail kendaraan'} ref={detailRef} tabIndex={-1} style={{
            position:'absolute',right:0,top:0,bottom:0,width:400,
            background:'var(--bg-elevated)',borderLeft:'1px solid var(--border-base)',
            animation:'slideRight .2s ease',overflowY:'auto',
          }} onClick={e=>e.stopPropagation()}>

            {!showHistory ? (
              /* ── Detail view ── */
              <div style={{padding:24}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:16}}>
                  <span className={`badge ${statusConfig[sel.status].cls}`}>{statusConfig[sel.status].label}</span>
                  <button className="btn btn-sm-ghost" onClick={()=>setSel(null)}>✕</button>
                </div>
                <h2 style={{fontSize:22,fontFamily:'var(--font-mono)',fontWeight:800,color:'var(--text-100)',marginBottom:4}}>{sel.plate}</h2>
                <div style={{fontSize:13,color:'var(--text-300)',marginBottom:16}}>{sel.brand} {sel.model} · {sel.type}</div>
                <div role="tablist" aria-label="Bagian detail kendaraan" style={{display:'flex',gap:6,marginBottom:16}}>
                  {[['detail','Detail',Truck],['bbm','Konsumsi BBM',Fuel]].map(([k,l,Ic])=>(
                    <button key={k} role="tab" aria-selected={detailTab===k}
                      className={`btn ${detailTab===k?'btn-sm-primary':'btn-sm-outline'}`}
                      onClick={()=>setDetailTab(k)}><Ic size={13}/> {l}</button>
                  ))}
                </div>
                {detailTab === 'bbm' ? <FuelConsumptionTab vehicle={sel}/> : <>
                {[
                  ['IMEI GPS',       sel.imei || '— belum terpasang'],
                  ['Driver',         sel.driver],
                  ['Site',           sel.site],
                  ['Protokol',       vehProtocol(sel)],
                  ['BBM',            `${sel.fuel}%`],
                  ['Odometer',       `${sel.mileage.toLocaleString('id-ID')} km`],
                  ['Status Mesin',   sel.eng],
                  ['Terakhir Servis',sel.lastSvc],
                  ['Jadwal Servis',  sel.nextSvc],
                ].map(([l,v])=>(
                  <div key={l} style={{display:'flex',justifyContent:'space-between',padding:'9px 0',borderBottom:'1px solid var(--border-dim)'}}>
                    <span style={{fontSize:12,color:'var(--text-300)'}}>{l}</span>
                    <span style={{fontSize:12,color:'var(--text-100)',fontFamily:'var(--font-mono)'}}>{v}</span>
                  </div>
                ))}
                <div style={{marginTop:20,display:'flex',flexDirection:'column',gap:8}}>
                  <button className="btn btn-outline">Lihat di Live Map</button>
                  <button className="btn btn-outline" onClick={()=>setShowHistory(true)}>
                    <Clock size={13}/> Riwayat Perjalanan
                  </button>
                  <button className="btn btn-outline" onClick={()=>openEdit(sel)}>
                    <Pencil size={13}/> Ubah Kendaraan
                  </button>
                  {adminOf(sel) === 'Maintenance' && (
                    <button className="btn btn-primary" disabled={busy} onClick={()=>bukaTutupMt(sel)}>
                      Selesaikan Maintenance
                    </button>
                  )}
                  {sel.eng !== 'OK' && <button className="btn btn-destructive" disabled={busy} onClick={()=>scheduleService(sel)}>Jadwalkan Servis</button>}
                </div>
                {/* ── Kompartemen berpendingin ────────────────────────────
                    Arah dari sisi kendaraan; jalan baliknya ada di kolom
                    Cold-Chain pada tabel dan di halaman Cold-Chain Monitoring. */}
                {(() => {
                  const cs = compartmentsOf(tenantId, sel.id, cmpTick)
                  return (
                    <div style={{marginTop:20,paddingTop:16,borderTop:'1px solid var(--border-dim)'}}>
                      <div style={{display:'flex',alignItems:'center',gap:7,marginBottom:10}}>
                        <Snowflake size={13} style={{color:'var(--cyan)'}}/>
                        <span style={{flex:1,fontSize:11,fontFamily:'var(--font-mono)',letterSpacing:'.06em',
                          textTransform:'uppercase',color:'var(--text-300)'}}>Kompartemen ({cs.length})</span>
                        {/* MVP: satu kendaraan satu kompartemen. Tombolnya hilang
                            begitu kuotanya terpakai, bukan sekadar ditolak saat simpan. */}
                        {cs.length < MAX_CMP_PER_VEHICLE && (
                          <button className="btn btn-sm-ghost" style={{padding:'2px 6px'}}
                            title="Tambah kompartemen berpendingin"
                            onClick={()=>{ setErr(null); setCmpForm(emptyCmp(sel.id)) }}>
                            <Plus size={13}/>
                          </button>
                        )}
                      </div>
                      {cs.length === 0 && (
                        <div style={{fontSize:11.5,color:'var(--text-300)',lineHeight:1.6,padding:'2px 0 8px'}}>
                          Kendaraan ini belum punya kompartemen berpendingin. Menambahkan satu zona
                          otomatis menjadikannya kendaraan cold-chain.
                        </div>
                      )}
                      <div style={{display:'flex',flexDirection:'column',gap:7}}>
                        {cs.map(c => {
                          const st = statusOf(c)
                          const meta = CMP_STATUS[st]
                          const issue = sensorIssue(c)
                          return (
                            <div key={c.id} style={{padding:'9px 11px',background:'var(--bg-overlay)',
                              border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                              <div style={{display:'flex',alignItems:'center',gap:8}}>
                                <span className={`badge ${meta.badge || 'badge-cyan'}`} style={{fontSize:9.5}}>{meta.label}</span>
                                <span style={{flex:1,fontSize:12,color:'var(--text-100)'}}>{c.name}</span>
                                <span style={{fontFamily:'var(--font-mono)',fontSize:12.5,fontWeight:600,
                                  color: st==='excursion' ? 'var(--down)' : st==='warn' ? 'var(--warn)' : 'var(--up)'}}>
                                  {c.temp == null ? 'N/A' : `${c.temp}°C`}
                                </span>
                                <button className="btn btn-sm-ghost" title="Ubah kompartemen"
                                  onClick={()=>{ setErr(null); setCmpForm({ ...c }) }}
                                  style={{padding:'2px 4px'}}><Pencil size={11}/></button>
                                <button className="btn btn-sm-ghost" title="Hapus kompartemen"
                                  onClick={()=>delCmp(c)}
                                  style={{padding:'2px 4px',color:'var(--down)'}}><Trash2 size={11}/></button>
                              </div>
                              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:3,fontFamily:'var(--font-mono)'}}>
                                {ZONE_PRESETS[c.zone]?.label} · setpoint {c.setpoint}°C · rentang {c.min}…{c.max}°C
                                {c.door === 'open' ? ' · pintu terbuka' : ''}
                              </div>
                              {issue && (
                                <div style={{fontSize:10.5,color:'var(--warn)',marginTop:3}}>{issue}</div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                      {onNavigate && (
                        <button className="btn btn-sm-outline" style={{marginTop:10,width:'100%'}}
                          onClick={()=>onNavigate('fleet-coldchain')}>
                          Buka Cold-Chain Monitoring
                        </button>
                      )}
                    </div>
                  )
                })()}

                <div style={{marginTop:20,paddingTop:16,borderTop:'1px solid var(--border-dim)'}}>
                  <ComplianceDocs tenantId={tenantId} kind="vehicle" entityId={sel.id}/>
                </div>
                </>}
              </div>
            ) : (
              /* ── Trip history view ── */
              <div>
                <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border-dim)',display:'flex',alignItems:'center',gap:10}}>
                  <button className="btn btn-sm-ghost" onClick={()=>setShowHistory(false)}>
                    <ChevronLeft size={14}/>
                  </button>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,fontWeight:700,color:'var(--text-100)'}}>Riwayat Perjalanan</div>
                    <div style={{fontSize:11,fontFamily:'var(--font-mono)',color:'var(--cyan)'}}>{sel.plate}</div>
                  </div>
                  <button className="btn btn-sm-ghost" onClick={()=>{ setSel(null); setShowHistory(false) }}>✕</button>
                </div>

                {/* Summary strip */}
                {(() => {
                  const totalDist = trips.reduce((s,t)=>s+t.dist,0).toFixed(1)
                  const totalFuelL = trips.reduce((s,t)=>s+t.fuel,0).toFixed(1)
                  return (
                    <>
                      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:1,background:'var(--border-dim)',borderBottom:'1px solid var(--border-dim)'}}>
                        {[
                          [trips.length+'','Perjalanan','var(--cyan)'],
                          [totalDist+' km','Total Jarak','var(--up)'],
                          [totalFuelL+' L','BBM Terpakai','var(--warn)'],
                        ].map(([val,lbl,col])=>(
                          <div key={lbl} style={{padding:'12px 16px',background:'var(--bg-elevated)',textAlign:'center'}}>
                            <div style={{fontSize:16,fontWeight:700,color:col,fontFamily:'var(--font-mono)'}}>{val}</div>
                            <div style={{fontSize:10,color:'var(--text-300)',marginTop:2}}>{lbl}</div>
                          </div>
                        ))}
                      </div>

                      <div style={{padding:'0 0 16px'}}>
                        {trips.map((t,i)=>(
                          <div key={t.id} style={{padding:'14px 20px',borderBottom:'1px solid var(--border-dim)'}}>
                            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
                              <span style={{fontFamily:'var(--font-mono)',fontSize:10.5,color:'var(--text-300)'}}>{t.id}</span>
                              <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{t.date}</span>
                            </div>

                            {/* Route */}
                            <div style={{display:'flex',gap:10,marginBottom:8}}>
                              <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:0,paddingTop:2}}>
                                <div style={{width:8,height:8,borderRadius:'50%',background:'var(--up)',flexShrink:0}}/>
                                <div style={{width:1,height:28,background:'var(--border-base)'}}/>
                                <MapPin size={10} style={{color:'var(--down)',flexShrink:0}}/>
                              </div>
                              <div style={{flex:1,display:'flex',flexDirection:'column',justifyContent:'space-between',minHeight:44}}>
                                <div style={{fontSize:12,color:'var(--text-100)',fontWeight:500}}>{t.from}</div>
                                <div style={{fontSize:12,color:'var(--text-200)'}}>{t.to}</div>
                              </div>
                            </div>

                            {/* Stats */}
                            <div style={{display:'flex',gap:16}}>
                              <div style={{display:'flex',alignItems:'center',gap:4}}>
                                <Clock size={10} style={{color:'var(--text-300)'}}/>
                                <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{t.start}–{t.end}</span>
                              </div>
                              <div style={{display:'flex',alignItems:'center',gap:4}}>
                                <MapPin size={10} style={{color:'var(--cyan)'}}/>
                                <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--cyan)'}}>{t.dist} km</span>
                              </div>
                              <div style={{display:'flex',alignItems:'center',gap:4}}>
                                <Fuel size={10} style={{color:'var(--warn)'}}/>
                                <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--warn)'}}>{t.fuel} L</span>
                              </div>
                              <div style={{fontSize:11,color:'var(--text-300)'}}>{t.duration}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Tambah / Ubah Kompartemen ────────────────────────────────────
          Menambah satu kompartemen otomatis menjadikan kendaraan ini
          cold-chain — `hasReefer()` menilai dari ada-tidaknya zona terdaftar,
          bukan dari flag terpisah yang bisa lupa dicentang. ------------- */}
      {cmpForm && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.6)',zIndex:95,display:'flex',
          alignItems:'center',justifyContent:'center',padding:20}}
          onClick={e=>{ if(e.target===e.currentTarget) setCmpForm(null) }}>
          <div role="dialog" aria-modal="true" aria-label={cmpForm.id ? 'Ubah Kompartemen' : 'Tambah Kompartemen'}
            style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:10,
              width:540,maxWidth:'94vw',maxHeight:'90vh',display:'flex',flexDirection:'column',
              boxShadow:'0 24px 64px rgba(0,0,0,.5)'}}>

            <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border-dim)',
              display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <h2 style={{fontSize:15,fontWeight:700,color:'var(--text-100)'}}>
                  {cmpForm.id ? 'Ubah Kompartemen' : 'Tambah Kompartemen'}
                </h2>
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:2}}>
                  {sel?.plate} · {cmpForm.id ? cmpForm.code : 'zona berpendingin baru'}
                </div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={()=>setCmpForm(null)}>
                <X size={14}/>
              </button>
            </div>

            <div style={{padding:'18px 20px',overflowY:'auto',display:'flex',flexDirection:'column',gap:12}}>
              <Fld label="Nama kompartemen">
                <input className="input" style={INP} value={cmpForm.name} autoFocus
                  onChange={e=>setCmpForm(f=>({...f,name:e.target.value}))}
                  placeholder="cth. Zona Depan — Frozen"/>
              </Fld>

              <Fld label="Zona suhu">
                <select className="select w-full" style={INP} value={cmpForm.zone} onChange={e=>setCmpZone(e.target.value)}>
                  {ZONE_KEYS.map(k => (
                    <option key={k} value={k}>
                      {ZONE_PRESETS[k].label} · {ZONE_PRESETS[k].min}…{ZONE_PRESETS[k].max}°C · toleransi {ZONE_PRESETS[k].tol} mnt
                    </option>
                  ))}
                </select>
              </Fld>
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:-6,lineHeight:1.6}}>
                Memilih zona mengisi setpoint, rentang, dan toleransi di bawah. Ketiganya tetap boleh
                diubah bila pelanggan memakai ambang yang lebih ketat.
              </div>

              <div style={{display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:8}}>
                <Fld label="Setpoint °C">
                  <input className="input" style={INP} type="number" step="0.5" value={cmpForm.setpoint}
                    onChange={e=>setCmpForm(f=>({...f,setpoint:e.target.value}))}/>
                </Fld>
                <Fld label="Min °C">
                  <input className="input" style={INP} type="number" step="0.5" value={cmpForm.min}
                    onChange={e=>setCmpForm(f=>({...f,min:e.target.value}))}/>
                </Fld>
                <Fld label="Max °C">
                  <input className="input" style={INP} type="number" step="0.5" value={cmpForm.max}
                    onChange={e=>setCmpForm(f=>({...f,max:e.target.value}))}/>
                </Fld>
                <Fld label="Toleransi (mnt)">
                  <input className="input" style={INP} type="number" min="0" value={cmpForm.tolerance_min}
                    onChange={e=>setCmpForm(f=>({...f,tolerance_min:e.target.value}))}/>
                </Fld>
                <Fld label="Pre-cooling (mnt)">
                  <input className="input" style={INP} type="number" min="0" value={cmpForm.precool_min ?? 0}
                    onChange={e=>setCmpForm(f=>({...f,precool_min:e.target.value}))}/>
                </Fld>
              </div>
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:-6,lineHeight:1.6}}>
                <b>Toleransi</b> = berapa lama suhu boleh keluar rentang sebelum dicatat sebagai excursion.
                Tanpa ini, tiap bongkar-muat akan memicu alarm.
                <br/><b>Pre-cooling</b> = berapa lama suhu harus sudah di dalam rentang sebelum pintu
                dibuka untuk muat. Dinilai per trip, tidak pernah diketik — isi 0 bila zona ini tidak memerlukannya.
              </div>

              <div style={{fontSize:11,color:'var(--text-300)',fontFamily:'var(--font-mono)',
                textTransform:'uppercase',letterSpacing:'.06em',display:'flex',alignItems:'center',
                gap:6,marginTop:2}}><Thermometer size={12}/> Sensor</div>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                <Fld label="MAC sensor suhu">
                  <input className="input" style={{...INP,fontFamily:'var(--font-mono)'}} value={cmpForm.sensor_mac}
                    onChange={e=>setCmpForm(f=>({...f,sensor_mac:e.target.value.toUpperCase()}))}
                    placeholder="C4:BE:84:12:AA:01"/>
                </Fld>
                <Fld label="MAC sensor pintu">
                  <input className="input" style={{...INP,fontFamily:'var(--font-mono)'}} value={cmpForm.door_mac}
                    onChange={e=>setCmpForm(f=>({...f,door_mac:e.target.value.toUpperCase()}))}
                    placeholder="opsional"/>
                </Fld>
              </div>
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:-6,lineHeight:1.6}}>
                MAC inilah yang menyambungkan data sensor ke kompartemen ini. Boleh dikosongkan dulu
                bila perangkatnya belum terpasang — statusnya akan tampil sebagai <b>sensor belum
                terpasang</b>, bukan sensor diam.
              </div>

              <label style={{display:'flex',alignItems:'center',gap:8,marginTop:4,cursor:'pointer'}}>
                <input className="input" type="checkbox" checked={cmpForm.active}
                  onChange={e=>setCmpForm(f=>({...f,active:e.target.checked}))}/>
                <span style={{fontSize:12.5,color:'var(--text-100)'}}>Kompartemen aktif dipakai</span>
              </label>
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:-6,lineHeight:1.6}}>
                Zona yang dinonaktifkan tetap tersimpan beserta riwayatnya, tetapi tidak ikut dihitung
                pada KPI dan tidak memicu alert.
              </div>

              {err && <div style={{fontSize:12,color:'var(--down)'}}>{err}</div>}
            </div>

            <div style={{padding:'14px 20px',borderTop:'1px solid var(--border-dim)',
              display:'flex',justifyContent:'flex-end',gap:8}}>
              <button className="btn btn-sm-outline" onClick={()=>{ setCmpForm(null); setErr(null) }}>Batal</button>
              <button className="btn btn-sm-primary" onClick={saveCmp}>
                {cmpForm.id ? 'Simpan Perubahan' : <><Plus size={13}/> Tambah</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Fleet slide-over */}
      {showAdd && (
        <>
          <div className="so-back" onClick={closeAdd}/>
          <div className="slide-over" role="dialog" aria-modal="true" aria-label="Add Fleet" ref={addRef} tabIndex={-1} style={{width:400}}>
            <div className="so-hdr">
              <div>
                <h2 className="so-title">{editId ? 'Ubah Kendaraan' : 'Add Fleet'}</h2>
                <div style={{fontSize:11.5, color:'var(--text-300)', marginTop:2}}>
                  {editId ? 'Ubah identitas, kepemilikan, dan status administratif' : 'Daftarkan kendaraan baru ke armada'}
                </div>
              </div>
              <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={closeAdd}><X size={15}/></button>
            </div>
            <div className="so-body">
              <div style={{display:'flex', flexDirection:'column', gap:14}}>
                <Field label="No. Plat *">
                  <input className="input" value={form.plate} onChange={e=>setF('plate', e.target.value)} placeholder="mis. B 1234 XYZ"/>
                </Field>

                <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:14}}>
                  <Field label="Merk">
                    <input className="input" value={form.brand} onChange={e=>setF('brand', e.target.value)} placeholder="mis. Mitsubishi"/>
                  </Field>
                  <Field label="Model">
                    <input className="input" value={form.model} onChange={e=>setF('model', e.target.value)} placeholder="mis. Fuso"/>
                  </Field>
                </div>

                <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:14}}>
                  <Field label="IMEI">
                    <input className="input" value={form.imei} inputMode="numeric" maxLength={15}
                      onChange={e=>setF('imei', e.target.value.replace(/\D/g, ''))}
                      placeholder="15 digit perangkat"/>
                  </Field>
                  <Field label="Tipe perangkat">
                    <select className="select w-full" value={form.type} onChange={e=>setF('type', e.target.value)}>
                      {FLEET_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                    </select>
                  </Field>
                </div>
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.5}}>
                  Identitas perangkat GPS yang terpasang di kendaraan ini. Kosongkan bila tracker belum dipasang —
                  kendaraan tetap terdaftar, tetapi status, BBM, odometer, dan status mesinnya tampil N/A
                  sampai data pertama masuk.
                </div>

                <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:14}}>
                  <Field label="Device Profile Type">
                    <select className="select w-full" value={form.profileId} onChange={e=>{ const p = fleetProfiles.find(x=>x.id===e.target.value); setForm(f=>({...f, profileId:e.target.value, protocol: p?.protocol || f.protocol})) }}>
                      <option value="">— pilih device profile type —</option>
                      {fleetProfiles.map(p=><option key={p.id} value={p.id}>{p.assetType} · {p.name} ({p.protocol})</option>)}
                    </select>
                  </Field>
                  <Field label="Site/Lokasi">
                    <select className="select w-full" value={form.site} onChange={e=>setF('site', e.target.value)}>
                      <option value="">— Pilih site —</option>
                      {form.site && !siteOpts.includes(form.site) && <option value={form.site}>{form.site}</option>}
                      {siteOpts.map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                  </Field>
                </div>
                {(() => { const p = fleetProfiles.find(x=>x.id===form.profileId); return p ? (
                  <div style={{fontSize:11,color:'var(--up)',marginTop:-8,lineHeight:1.5}}>Protokol <b>{p.protocol}</b> + {p.channels.length} mapping diwarisi dari template. Pemilihan protokol diatur di Settings → Device Profile Type.</div>
                ) : (
                  <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.5}}>Protokol integrasi mengikuti device profile type (bukan dipilih di sini).</div>
                ) })()}

                <LocHierarchyField tenantId={tenantId} siteId={form.hier_site} node={form.loc_node} onChange={(s,n)=>setForm(f=>({ ...f, hier_site:s, loc_node:n }))}/>

                {/* Status ADMINISTRATIF — keputusan manusia soal kendaraan.
                    Bukan Bergerak/Idle/Offline: ketiganya dibaca dari tracker
                    dan sengaja tidak punya isian. */}
                <Field label="Status Administratif">
                  <select className="select w-full" value={form.admin_status} onChange={e=>setF('admin_status', e.target.value)}>
                    {ADMIN_STATUS.map(x=><option key={x} value={x}>{x}</option>)}
                  </select>
                </Field>
                {form.admin_status !== 'Aktif' && (
                  <Field label="Alasan *">
                    <input className="input" value={form.admin_reason} onChange={e=>setF('admin_reason', e.target.value)}
                      placeholder="mis. masuk bengkel sampai 12 Okt"/>
                  </Field>
                )}
                {keluarMaintenance && (() => {
                  const asal = (rows ?? []).find(v => v._uuid === editId) || {}
                  const rencana = Number(asal.maintenance_cost_idr) || 0
                  const nyata = Number(form.mt_real_cost) || 0
                  return (
                    <div style={{padding:'10px 12px',borderRadius:'var(--radius)',
                                 background:'var(--bg-overlay)',border:'1px solid var(--border-base)',
                                 display:'grid',gap:11}}>
                      <div style={{fontSize:11.5,color:'var(--text-200)',lineHeight:1.55}}>
                        Kendaraan keluar dari status <b>Maintenance</b>. Catat hasil yang sebenarnya sebelum disimpan.
                      </div>
                      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:14}}>
                        <Field label="Tanggal Selesai Sebenarnya *">
                          <input className="input" type="date" value={form.mt_done} onChange={e=>setF('mt_done', e.target.value)}/>
                        </Field>
                        <Field label="Biaya Maintenance Sebenarnya (Rp) *">
                          <input className="input" type="number" min={0} value={form.mt_real_cost}
                            onChange={e=>setF('mt_real_cost', e.target.value)} placeholder="mis. 5200000"/>
                        </Field>
                      </div>
                      {nyata > 0 && rencana > 0 && (
                        <div style={{fontSize:11,color:'var(--text-300)',marginTop:-4,lineHeight:1.5}}>
                          Perkiraan {idr(rencana)} → selisih{' '}
                          <b style={{color: nyata > rencana ? 'var(--down)' : 'var(--up)'}}>
                            {nyata === rencana ? 'tepat anggaran' : `${nyata > rencana ? '+' : '−'}${idr(Math.abs(nyata - rencana))}`}
                          </b>
                        </div>
                      )}
                    </div>
                  )
                })()}
                {form.admin_status === 'Maintenance' && (
                  <>
                    <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:14}}>
                      <Field label="Mulai Maintenance *">
                        <input className="input" type="date" value={form.mt_start} onChange={e=>setF('mt_start', e.target.value)}/>
                      </Field>
                      <Field label="Rencana Selesai *">
                        <input className="input" type="date" value={form.mt_end} min={form.mt_start || undefined}
                          onChange={e=>setF('mt_end', e.target.value)}/>
                      </Field>
                    </div>
                    <Field label="Perkiraan Biaya Maintenance (Rp) *">
                      <input className="input" type="number" min={0} value={form.mt_cost}
                        onChange={e=>setF('mt_cost', e.target.value)} placeholder="mis. 4500000"/>
                    </Field>
                    <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.55}}>
                      Ketiganya <b>rencana</b>. Biaya dan tanggal selesai yang sebenarnya dicatat saat
                      maintenance ditutup lewat tombol <b>Selesaikan Maintenance</b> di panel detail —
                      kendaraan tidak kembali Aktif dengan sendirinya walau tanggalnya sudah lewat.
                    </div>
                  </>
                )}
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.5}}>
                  Menentukan apakah kendaraan boleh dijadwalkan trip. Status selain Aktif wajib beralasan,
                  dan alasannya ikut tercatat.
                </div>

                {/* CR-05 — dasar perhitungan nilai buku. Diisi di form yang sama
                    dengan pendaftaran kendaraan, bukan halaman terpisah. */}
                <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:14}}>
                  <Field label="Harga Beli (Rp)">
                    <input className="input" type="number" min={0} value={form.purchase_price_idr}
                      onChange={e=>setF('purchase_price_idr', e.target.value)} placeholder="mis. 850000000"/>
                  </Field>
                  <Field label="Tahun Beli">
                    <input className="input" type="number" min={1980} max={new Date().getFullYear()} value={form.purchase_year}
                      onChange={e=>setF('purchase_year', e.target.value)} placeholder="mis. 2023"/>
                  </Field>
                  <Field label="Umur Ekonomis (tahun)">
                    <input className="input" type="number" min={1} max={30} value={form.economic_life_years}
                      onChange={e=>setF('economic_life_years', e.target.value)} placeholder="mis. 8"/>
                  </Field>
                  <Field label="Odometer Saat Ini (km)">
                    <input className="input" type="number" min={0} value={form.odometer_km}
                      onChange={e=>setF('odometer_km', e.target.value)} placeholder="opsional"/>
                  </Field>
                </div>
                {(() => {
                  const nb = nilaiBuku({
                    purchase_price_idr: form.purchase_price_idr,
                    purchase_year: form.purchase_year,
                    economic_life_years: form.economic_life_years,
                  })
                  return (
                    <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.55}}>
                      Ketiganya menjadi dasar <b>Nilai Buku</b> yang muncul di Pengaturan Keuangan dan Dashboard Finansial.
                      {nb != null && <> Nilai buku saat ini <b style={{color:'var(--cyan)'}}>{idr(nb)}</b>.</>}
                      <br/><b>Odometer</b> hanya titik awal. Begitu tracker mengirim, nilai perangkat yang dipakai dan
                      isian ini disimpan sebagai riwayat — bukan ditimpa diam-diam.
                    </div>
                  )
                })()}

                {/* Kompartemen — muncul bila tipe perangkatnya membawa zona suhu.
                    Satu kendaraan satu kompartemen, jadi diisi sekalian di sini. */}
                {COLD_TYPES.includes(form.type) && !editId && (
                  <div style={{borderTop:'1px solid var(--border-dim)',paddingTop:14,display:'flex',flexDirection:'column',gap:14}}>
                    <div>
                      <div style={{fontSize:12.5,fontWeight:600,color:'var(--text-100)'}}>Kompartemen</div>
                      <div style={{fontSize:11,color:'var(--text-300)',marginTop:2}}>Wajib diisi untuk tipe perangkat cold-chain.</div>
                    </div>
                    <Field label="Nama kompartemen *">
                      <input className="input" value={form.cmp_name} onChange={e=>setF('cmp_name', e.target.value)}
                        placeholder="mis. Zona Depan — Frozen"/>
                    </Field>
                    <Field label="Zona suhu">
                      <select className="select w-full" value={form.cmp_zone} onChange={e=>{
                        const z = ZONE_PRESETS[e.target.value]
                        setForm(f=>({ ...f, cmp_zone:e.target.value, cmp_setpoint:z.setpoint,
                          cmp_min:z.min, cmp_max:z.max, cmp_tol:z.tol, cmp_precool:z.precool }))
                      }}>
                        {ZONE_KEYS.map(k=>(
                          <option key={k} value={k}>
                            {ZONE_PRESETS[k].label} · {ZONE_PRESETS[k].min}…{ZONE_PRESETS[k].max}°C · toleransi {ZONE_PRESETS[k].tol} mnt · pre-cooling {ZONE_PRESETS[k].precool} mnt
                          </option>
                        ))}
                      </select>
                    </Field>
                    <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.5}}>
                      Angka di bawah adalah <b>saran</b> dari zona yang dipilih, bukan nilai baku —
                      seluruhnya tetap dapat diubah sesuai kebutuhan pelanggan.
                    </div>
                    <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:14}}>
                      <Field label="Setpoint °C">
                        <input className="input" type="number" step="0.5" value={form.cmp_setpoint} onChange={e=>setF('cmp_setpoint', e.target.value)}/>
                      </Field>
                      <Field label="Min °C">
                        <input className="input" type="number" step="0.5" value={form.cmp_min} onChange={e=>setF('cmp_min', e.target.value)}/>
                      </Field>
                      <Field label="Max °C">
                        <input className="input" type="number" step="0.5" value={form.cmp_max} onChange={e=>setF('cmp_max', e.target.value)}/>
                      </Field>
                      <Field label="Toleransi (mnt)">
                        <input className="input" type="number" min={0} value={form.cmp_tol} onChange={e=>setF('cmp_tol', e.target.value)}/>
                      </Field>
                      <Field label="Pre-cooling (mnt)">
                        <input className="input" type="number" min={0} value={form.cmp_precool} onChange={e=>setF('cmp_precool', e.target.value)}/>
                      </Field>
                    </div>
                    <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.55}}>
                      <b>Toleransi</b> adalah berapa lama suhu boleh keluar rentang sebelum dicatat sebagai excursion.
                      <br/><b>Pre-cooling</b> adalah berapa lama suhu harus sudah di dalam rentang sebelum pintu dibuka
                      untuk muat. Angka ini <b>ambangnya</b>, bukan hasilnya — hasilnya dihitung per trip dan tidak pernah diketik.
                    </div>

                    <label style={{display:'flex',alignItems:'center',gap:8,cursor:'pointer'}}>
                      <input className="input" type="checkbox" checked={form.cmp_active}
                        onChange={e=>setF('cmp_active', e.target.checked)}/>
                      <span style={{fontSize:12.5,color:'var(--text-100)'}}>Kompartemen aktif dipakai</span>
                    </label>
                    <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.55}}>
                      Zona yang dinonaktifkan tetap tersimpan beserta riwayatnya, tetapi tidak ikut dihitung
                      pada KPI dan tidak memicu alert.
                    </div>
                  </div>
                )}
                {err && <div style={{fontSize:12, color:'var(--down)'}}>{err}</div>}
                <div style={{display:'flex', gap:10, marginTop:6}}>
                  <button className="btn btn-primary" onClick={createVehicle} disabled={busy}>
                    {editId ? null : <Plus size={14}/>} {busy ? 'Menyimpan…' : editId ? 'Simpan Perubahan' : 'Simpan'}
                  </button>
                  <button className="btn btn-ghost" onClick={closeAdd} disabled={busy}>Batal</button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Penutupan maintenance — satu-satunya jalan kembali ke Aktif. */}
      {tutupMt && (
        <div style={{position:'fixed',inset:0,zIndex:95,background:'rgba(0,0,0,.55)',
                     display:'flex',alignItems:'center',justifyContent:'center',padding:20}}
             onClick={()=>!busy && setTutupMt(null)}>
          <div className="card p-[15px] gap-0" style={{width:430,maxWidth:'100%'}} onClick={e=>e.stopPropagation()}>
            <div style={{fontSize:14,fontWeight:700,color:'var(--text-100)',marginBottom:3}}>Selesaikan Maintenance</div>
            <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:12,lineHeight:1.55}}>
              {tutupMt.plate} akan kembali <b>Aktif</b> dan bisa dijadwalkan trip lagi.
              {tutupMt.maintenance_end && <> Rencana selesai {tutupMt.maintenance_end}.</>}
            </div>
            <div style={{display:'grid',gap:11}}>
              <Field label="Tanggal Selesai Sebenarnya *">
                <input className="input" type="date" value={mtReal.done} onChange={e=>setMtReal(p=>({...p,done:e.target.value}))}/>
              </Field>
              <Field label="Biaya Maintenance Sebenarnya (Rp) *">
                <input className="input" type="number" min={0} value={mtReal.cost}
                  onChange={e=>setMtReal(p=>({...p,cost:e.target.value}))} placeholder="mis. 5200000"/>
              </Field>
              {Number(mtReal.cost) > 0 && Number(tutupMt.maintenance_cost_idr) > 0 && (
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:-4,lineHeight:1.5}}>
                  Perkiraan {idr(Number(tutupMt.maintenance_cost_idr))} → selisih{' '}
                  <b style={{color: Number(mtReal.cost) > Number(tutupMt.maintenance_cost_idr) ? 'var(--down)' : 'var(--up)'}}>
                    {(() => { const d = Number(mtReal.cost) - Number(tutupMt.maintenance_cost_idr)
                      return d === 0 ? 'tepat anggaran' : `${d > 0 ? '+' : '−'}${idr(Math.abs(d))}` })()}
                  </b>
                </div>
              )}
              <Field label="Catatan Pekerjaan">
                <input className="input" value={mtReal.note} onChange={e=>setMtReal(p=>({...p,note:e.target.value}))}
                  placeholder="opsional — mis. ganti kampas rem & servis AC"/>
              </Field>
            </div>
            {mtErr && <div style={{fontSize:11.5,color:'var(--down)',marginTop:9}}>{mtErr}</div>}
            <div style={{display:'flex',gap:10,marginTop:14}}>
              <button className="btn btn-primary" disabled={busy} onClick={simpanTutupMt}>
                {busy ? 'Menyimpan…' : 'Tutup & Aktifkan'}
              </button>
              <button className="btn btn-ghost" disabled={busy} onClick={()=>setTutupMt(null)}>Batal</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
