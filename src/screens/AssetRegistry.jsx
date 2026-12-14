import { useState, useEffect, useId, useRef, cloneElement } from 'react'
import { Search, Download, Upload, Tag, Trash2, X, Plus, ChevronDown, Database, RotateCcw, Radar, Wifi, Check, Pencil, HardDrive, ExternalLink, Activity } from 'lucide-react'
import { Assets, AssetFinancials, AuditLogs, BackupJobs, Sites, getFinanceSettings, nextCode } from '../lib/api'
import { versionsOfAsset, downloadConfig, VERSION_STATUS } from '../lib/backupHistory'
import { usableProfilesForType, loadProfiles } from '../lib/deviceProfiles'
import { HEADER_MAP, downloadAssetTemplate, downloadAssetExample, downloadAssetExport, validateRow } from '../lib/assetImport'
import { vendorsForType, SUPPORT, supportOf } from '../lib/vendors'
import { downloadCSV } from '../lib/csv'
import { utilizationOf, utilColor, SOURCE_METRIC } from '../lib/utilization'
import { usefulLifeMonths, assetBookValue, assetLifePolicy } from '../lib/finance'
import { getPeriode, asOfPeriod, asOfLabel } from '../lib/periode'
import { useFocusTrap, onActivateKey } from '../lib/a11y'
import { loadGroups, flattenTree, findByName, groupAndDescendantNames, loadAssignments, setAssignment } from '../lib/groups'
import { templateForType } from '../lib/monitorTemplates'
import { isMonitored } from '../lib/deviceTelemetry'
import { loadAgents } from '../lib/telegraf'
import { loadNodes as loadLocNodes, levelLabel, siteNodeForAgent, nodesUnderSite } from '../lib/locationHierarchy'
import ComplianceDocs from '../components/ComplianceDocs'

// Protokol integrasi (PRD 12.2) — protokol yang dipakai memonitor/mengintegrasi aset.
const PROTOCOLS = ['SNMP', 'REST API', 'MQTT', 'OPC-UA', 'Modbus', 'TCP', 'ICMP', 'Syslog']
const assetProtocol = (a) => a.protocol || (a.monitor_agent === 'SNMP' ? 'SNMP' : a.monitor_agent === 'ICMP' ? 'ICMP' : a.monitor_agent === 'Docker' ? 'REST API' : '—')

// Map a DB row to the shape this screen renders.
const fromDB = a => ({ ...a, _uuid: a.id, id: a.code, util: a.util == null ? null : Number(a.util), group: a.group ?? a.grup ?? null })

const idr = n => (n == null || n === '') ? '—' : 'Rp ' + Number(n).toLocaleString('id-ID')
// Umur aset dalam BULAN PENUH yang sudah terlewati sejak tanggal beli.
// Bulan berjalan belum dihitung sampai tanggalnya terlampaui, karena depresiasi
// dibukukan per bulan penuh, bukan per hari.
const monthsBetween = (iso, to) => {
  if (!iso) return null
  const d = new Date(iso + 'T00:00:00Z')
  if (Number.isNaN(d.getTime())) return null
  let m = (to.getUTCFullYear() - d.getUTCFullYear()) * 12 + (to.getUTCMonth() - d.getUTCMonth())
  if (to.getUTCDate() < d.getUTCDate()) m -= 1
  return Math.max(0, m)
}

const statusBadge = {
  active:     <span className="badge badge-up">Active</span>,
  down:       <span className="badge badge-down">Down</span>,
  saturated:  <span className="badge badge-critical">Saturated</span>,
  underutil:  <span className="badge badge-warn">Underutil</span>,
  discovered: <span className="badge badge-info">Discovered</span>,
  decom:      <span className="badge badge-unknown">Decom</span>,
}

const TABS = ['Overview','Telemetri','Finansial','Compliance','Riwayat']
// Tipe Server = peran server di infrastruktur. Fisik / VM disimpan terpisah.
const SERVER_TYPES = ['App Server','DB Server','Web Server','Cache','Storage']

// Endpoint default per sub-tipe aplikasi — Web = cek HTTP; Database = cek port TCP/UDP.
const defaultEndpoint = (subtype) => subtype === 'Database'
  ? { kind:'db', protocol:'TCP', host:'', port:'', timeout:'3' }
  : { kind:'web', url:'', method:'GET', expect_status:'200', contains:'', timeout:'5', follow_redirects:false, headers:'', auth_token:'' }

// Application dibaca sebagai Web kecuali subtype-nya Database; aset lama yang
// belum punya subtype tetap dianggap Web seperti sebelumnya.
const isWebApp = (a) => (a.app_subtype || a.app_category || 'Web') !== 'Database'
// Hanya NAMA header yang ditampilkan — nilainya sering berisi token.
const headerNames = (raw) => String(raw || '').split('\n')
  .map(l => l.split(':')[0].trim()).filter(Boolean)
const metricsAuthLabel = (m) => {
  if (!m || m.auth === 'None' || !m.auth) return 'Tanpa autentikasi'
  const who = m.auth === 'Basic auth' && m.user ? ` · ${m.user}` : ''
  return `${m.auth}${who}${m.has_secret ? ' · kredensial tersimpan' : ' · kredensial belum diisi'}`
}

// Header seksi form Application — badge angka + judul (lebih ramah dari sect-lbl mono).
const AppSecHead = ({ n, title, sub }) => (
  <div style={{ display:'flex', alignItems:'center', gap:10, marginTop:12, marginBottom:4 }}>
    <span style={{ width:22, height:22, borderRadius:'50%', flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center', background:'var(--cyan-dim)', color:'var(--cyan)', fontSize:11, fontWeight:700, fontFamily:'var(--font-mono)' }}>{n}</span>
    <div>
      <div style={{ fontSize:13, fontWeight:600, color:'var(--text-100)' }}>{title}</div>
      {sub && <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:1 }}>{sub}</div>}
    </div>
  </div>
)

// Discovery (simulasi) — host yang menjawab ping, lalu ditanya sysName lewat
// SNMP GET. Tipe dan vendor TIDAK ditebak: ping tidak membawa informasi itu, dan
// menebaknya dari sysObjectID pun hanya sampai ke vendor, bukan ke tipe. Keduanya
// dipilih manusia di langkah pendaftaran.
const DISC_HOSTS = [
  { n:2,   sys:'rtr-edge' },
  { n:10,  sys:'dsw-core' },
  { n:20,  sys:'fw-dmz' },
  { n:35,  sys:'srv-app' },
  { n:50,  sys:'ap-lt2' },
  { n:117, sys:null },       // menjawab ping, tidak menjawab SNMP
  { n:240, sys:'asw-floor' },
]
const discBase = (t) => { const m = String(t).match(/(\d+)\.(\d+)\.(\d+)\./); return m ? `${m[1]}.${m[2]}.${m[3]}` : '10.7.0' }
// Kolom template import aset (CSV/Excel) + peta header (ID/EN → field) + parser baris CSV.
const parseCSVLine = (line) => { const out=[]; let cur=''; let q=false; for (let i=0;i<line.length;i++){ const c=line[i]; if(q){ if(c==='"'&&line[i+1]==='"'){cur+='"';i++} else if(c==='"')q=false; else cur+=c } else if(c==='"')q=true; else if(c===','||c===';'){out.push(cur);cur=''} else cur+=c } out.push(cur); return out.map(s=>s.trim()) }
const INP_D = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }

export default function AssetRegistry({ tenantId, role, user, navParams, onNavigate }) {
  const [rows, setRows] = useState(null)   // null = loading
  const [err, setErr] = useState(null)
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('all')
  const [filterSite, setFilterSite] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const [filterGroup, setFilterGroup] = useState('all')
  const [selected, setSelected] = useState([])
  const [detail, setDetail] = useState(null)
  const [detailTab, setDetailTab] = useState('Overview')
  // Job backup milik tenant — dipakai tab Backup pada detail aset, supaya
  // riwayat config bisa dibaca dari sisi aset tanpa pindah halaman dulu.
  const [backupJobs, setBackupJobs] = useState([])
  const [editing, setEditing] = useState(null)   // aset yang sedang diedit; null = mode tambah
  const [showAdd, setShowAdd] = useState(false)
  const [busy, setBusy] = useState(false)
  // Device Discovery (ping sweep) — cari IP aktif yang belum jadi aset.
  const [showDiscover, setShowDiscover] = useState(false)
  const [discTarget, setDiscTarget] = useState('10.7.0.0/24')
  const [discPhase, setDiscPhase] = useState('idle')   // idle | scanning | done
  const [discProgress, setDiscProgress] = useState(0)
  const [discRows, setDiscRows] = useState([])
  const discTimer = useRef(null)
  // SNMP untuk discovery — dipakai mengidentifikasi host sekaligus diwariskan
  // ke aset yang didaftarkan dari hasil scan.
  const [discSnmp, setDiscSnmp] = useState({ version:'v2c', community:'', user:'', seclevel:'authPriv', auth_proto:'SHA', priv_proto:'AES' })
  const [discPick, setDiscPick] = useState([])      // IP kandidat yang dicentang
  const [regRows, setRegRows] = useState([])        // baris form pendaftaran massal
  const [regErr, setRegErr] = useState('')
  // Cek Koneksi SNMP (di form Tambah Aset).
  const [snmpTest, setSnmpTest] = useState('idle')     // idle | testing | ok | fail
  const [snmpTestMsg, setSnmpTestMsg] = useState('')
  // Import CSV/Excel — bulk via file (hasil discovery bisa di-download lalu diedit di Excel).
  const [showImport, setShowImport] = useState(false)
  const [importRows, setImportRows] = useState([])
  const [importErr, setImportErr] = useState('')
  const [importBusy, setImportBusy] = useState(false)
  const [importDone, setImportDone] = useState('')
  useEffect(() => () => { if (discTimer.current) clearInterval(discTimer.current) }, [])
  const emptyForm = {
    name:'', type:'Router', vendor:'', model:'', ip:'', site:'', group:'', hier_site:'', loc_node:'', probe_agent:'', lifecycle:'production',
    serial_number:'', purchase_date:'', purchase_price_idr:'', useful_life_months:'', warranty_start:'', warranty_end:'',
    monitor_template:'Router', monitor_agent:'SNMP', protocol:'SNMP', profileId:'',
    snmp_version:'v2c', snmp_community:'',
    snmp_user:'', snmp_seclevel:'authPriv', snmp_auth_proto:'SHA', snmp_auth_pass:'', snmp_priv_proto:'AES', snmp_priv_pass:'',
    // Server/Host (khusus tipe Server)
    os:'', hostname:'', srv_role:'App Server', virt:'Physical',
    // Application/Service (khusus tipe Application)
    // Application (registrasi monitoring) — sub-tipe menentukan field lanjutan.
    app_subtype:'Web', app_server:'', app_runtime:'',
    app_endpoints:[defaultEndpoint('Web')],
    app_metrics_on:false, app_metrics_url:'', app_metrics_auth:'None', app_metrics_token:'', app_metrics_user:'', app_metrics_pass:'',
    app_metrics_adv:false, app_metrics_counter:'http_requests_total', app_metrics_label:'status',
  }
  const [form, setForm] = useState(emptyForm)

  const addRef = useFocusTrap(showAdd)
  const detailRef = useFocusTrap(Boolean(detail))

  const [finByCode, setFinByCode] = useState({})
  // Kebijakan masa manfaat per tipe aset (Pengaturan Keuangan). Null = belum
  // termuat; usefulLifeMonths() akan memakai cadangan bawaan produk.
  const [finSettings, setFinSettings] = useState(null)
  const [auditRows, setAuditRows] = useState([])
  // Hierarki grup dari Settings ▸ Grouping Setting (muncul di filter grup).
  const [managedGroups, setManagedGroups] = useState([])
  // Penetapan aset → grup (localStorage, keyed by asset code).
  const [assignMap, setAssignMap] = useState({})
  // Probe agent (Telegraf) — daftar agent + penetapan aset → agent.
  const [agents, setAgents] = useState([])
  const [probeMap, setProbeMap] = useState({})
  const [hierNodes, setHierNodes] = useState([])   // node Hierarki Lokasi (untuk field lokasi aset)
  const [siteRows, setSiteRows] = useState([])     // Site Master — penghubung agent ke hierarki
  useEffect(() => {
    setManagedGroups(loadGroups(tenantId)); setAssignMap(loadAssignments(tenantId, 'asset'))
    setAgents(loadAgents(tenantId)); setProbeMap(loadAssignments(tenantId, 'probe'))
    setHierNodes(loadLocNodes(tenantId))
    Sites.list(tenantId).then(r => setSiteRows(r ?? [])).catch(() => {})
  }, [tenantId])
  // Grup efektif sebuah aset: penetapan lokal mengalahkan nilai dari DB.
  const grp = (a) => assignMap[a.id] ?? a.group ?? null
  // Probe agent efektif: penetapan lokal > field aset > default per-site.
  // Site hierarki sebuah agent: lewat Site Master, bukan tebakan nama.
  const hierSiteOfAgent = (agentName) =>
    siteNodeForAgent(hierNodes, agents.find(g => g.name === agentName), siteRows)
  const probeOf = (a) => probeMap[a.id] ?? a.probe_agent ?? (agents.find(g => g.site === a.site)?.name) ?? null

  const load = () => {
    if (!tenantId) return
    Assets.list(tenantId).then(d => setRows(d.map(fromDB))).catch(e => setErr(e.message))
    AssetFinancials.list(tenantId)
      .then(d => setFinByCode(Object.fromEntries((d ?? []).map(f => [f.asset_code, f]))))
      .catch(() => {})
    getFinanceSettings(tenantId).then(d => setFinSettings(d ?? null)).catch(() => {})
    AuditLogs.list(tenantId).then(d => setAuditRows(d ?? [])).catch(() => {})
    BackupJobs.list(tenantId).then(d => setBackupJobs(d ?? [])).catch(() => {})
  }
  useEffect(() => { setRows(null); setErr(null); load() }, [tenantId])

  const all = rows ?? []
  // Hanya profil siap pakai (status Aktif + pemetaan metric lengkap) yang boleh
  // dipasang ke aset. Profil Draft atau yang pemetaannya bolong sengaja tidak
  // ditawarkan — memasangnya berarti membuat aset yang sebagian metriknya tidak
  // akan pernah terisi, dan tidak ada yang memperingatkan.
  const itProfiles = usableProfilesForType(tenantId, 'it', form.type)
  const sites   = ['all', ...new Set(all.map(a => a.site))]
  const types   = ['all', ...new Set(all.map(a => a.type))]
  const statuses= ['all','active','down','saturated','underutil','discovered']

  // Grup: hierarki dari Grouping Setting (indentasi) + grup dari data aset.
  const managedRows  = flattenTree(managedGroups)
  const managedNames = new Set(managedGroups.map(g => g.name))
  const dataOnlyGroups = [...new Set(all.map(grp).filter(Boolean))].filter(n => !managedNames.has(n))
  // Memilih grup induk mencakup dirinya + semua turunannya.
  const groupFilterNames = (() => {
    if (filterGroup === 'all') return null
    const g = findByName(managedGroups, filterGroup)
    return new Set(g ? groupAndDescendantNames(managedGroups, g.id) : [filterGroup])
  })()

  // Pembatasan akses: company_user hanya melihat grup miliknya + turunannya.
  const scopeGroup = role === 'company_user' ? (user?.group || null) : null
  const scopeNames = (() => {
    if (!scopeGroup) return null
    const g = findByName(managedGroups, scopeGroup)
    return new Set(g ? groupAndDescendantNames(managedGroups, g.id) : [scopeGroup])
  })()
  // Himpunan aset dalam scope user (dasar untuk KPI & hitungan header).
  const scoped = scopeNames ? all.filter(a => scopeNames.has(grp(a))) : all

  const filtered = all.filter(a => {
    if (scopeNames && !scopeNames.has(grp(a))) return false
    if (search && !a.name.toLowerCase().includes(search.toLowerCase()) && !a.id.toLowerCase().includes(search.toLowerCase())) return false
    if (filterType !== 'all' && a.type !== filterType) return false
    if (filterSite !== 'all' && a.site !== filterSite) return false
    if (groupFilterNames && !groupFilterNames.has(grp(a))) return false
    if (filterStatus !== 'all' && a.status !== filterStatus) return false
    return true
  })

  const toggleSelect = (id) => setSelected(s => s.includes(id) ? s.filter(x=>x!==id) : [...s, id])

  const decommission = async () => {
    if (busy) return
    setBusy(true)
    try {
      await Promise.all(selected.map(uuid => Assets.update(uuid, { status:'decom' })))
      setSelected([])
      load()
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  // Tetapkan grup ke aset terpilih (bulk) — disimpan lokal per kode aset.
  const assignGroupBulk = (groupName) => {
    if (!groupName || !selected.length) return
    const byUuid = Object.fromEntries(all.map(a => [a._uuid, a]))
    let m = assignMap
    selected.forEach(uuid => { const a = byUuid[uuid]; if (a) m = setAssignment(tenantId, 'asset', a.id, groupName) })
    setAssignMap({ ...m })
    setSelected([])
  }
  // Reset grup aset terpilih → kosong lagi ('' = eksplisit tanpa grup).
  const resetGroupBulk = () => {
    if (!selected.length) return
    const byUuid = Object.fromEntries(all.map(a => [a._uuid, a]))
    let m = assignMap
    selected.forEach(uuid => { const a = byUuid[uuid]; if (a) m = setAssignment(tenantId, 'asset', a.id, '') })
    setAssignMap({ ...m })
    setSelected([])
  }
  // Tetapkan grup ke satu aset (dari panel detail).
  const assignGroupOne = (a, groupName) => {
    const m = setAssignment(tenantId, 'asset', a.id, groupName || null)
    setAssignMap({ ...m })
    setDetail(d => (d && d._uuid === a._uuid) ? { ...d, group: groupName || null } : d)
  }
  // Tetapkan probe agent (Telegraf) ke satu aset — config agent itu yang di-update.
  const assignProbeOne = (a, agentName) => {
    const m = setAssignment(tenantId, 'probe', a.id, agentName || null)
    setProbeMap({ ...m })
    setDetail(d => (d && d._uuid === a._uuid) ? { ...d, probe_agent: agentName || null } : d)
  }

  // Company user: default grup aset baru = grup miliknya, agar langsung tampil di scope-nya.
  const openAdd  = () => { setEditing(null); setForm({ ...emptyForm, group: scopeGroup || '' }); setSnmpTest('idle'); setSnmpTestMsg(''); setShowAdd(true) }

  // Edit aset yang sudah ada. ID dan Tipe dikunci: mengganti tipe akan membuat
  // template monitoring, field spesifik, dan riwayat telemetri tidak sebanding.
  const openEdit = (a) => {
    if (!a) return
    setEditing(a)
    setErr(null); setSnmpTest('idle'); setSnmpTestMsg('')
    setForm({
      ...emptyForm,
      name: a.name || '', type: a.type || 'Router', vendor: a.vendor || '', model: a.model || '',
      ip: a.ip || '', site: a.site || '',
      group: assignMap[a.id] ?? a.group ?? '',
      loc_node: a.loc_node || '',
      // Aset lama belum tentu punya probe agent tercatat; pakai agent default
      // site-nya supaya membuka Edit tidak menuntut pilihan yang sebenarnya sudah jelas.
      probe_agent: probeOf(a) || '',
      lifecycle: a.lifecycle || 'production',
      hier_site: a.hier_site || hierSiteOfAgent(probeOf(a))?.id || '',
      serial_number: a.serial_number || '',
      purchase_date: a.purchase_date || '', purchase_price_idr: a.purchase_price_idr ?? '',
      // Dikosongkan bila aset ini memang mengikuti kebijakan tipenya — kalau
      // diisi dengan angka kebijakan, membuka lalu menyimpan ulang aset akan
      // diam-diam mengubahnya jadi override permanen.
      useful_life_months: a.useful_life_months ?? '',
      warranty_start: a.warranty_start || '', warranty_end: a.warranty_end || '',
      monitor_agent: a.monitor_agent || 'SNMP', protocol: a.protocol || 'SNMP',
      // Aset lama belum tentu punya device profile. Bila untuk tipenya hanya ada
      // SATU profil siap pakai, itu yang dipilihkan — tidak ada pilihan lain yang
      // masuk akal, dan membiarkannya kosong hanya menahan penyimpanan.
      profileId: a.device_profile_id || (() => {
        const pr = usableProfilesForType(tenantId, 'it', a.type || '')
        return pr.length === 1 ? pr[0].id : ''
      })(),
      snmp_version: a.snmp_version || 'v2c', snmp_community: a.snmp_community || '',
      snmp_user: a.snmp_user || '', snmp_seclevel: a.snmp_seclevel || 'authPriv',
      snmp_auth_proto: a.snmp_auth_proto || 'SHA', snmp_priv_proto: a.snmp_priv_proto || 'AES',
      os: a.os || '', hostname: a.hostname || '', srv_role: a.srv_role || emptyForm.srv_role,
      virt: a.virt || emptyForm.virt,
      app_subtype: a.app_subtype || emptyForm.app_subtype, app_server: a.app_server || '',
      app_runtime: a.app_runtime || '', app_endpoints: a.app_endpoints || emptyForm.app_endpoints,
      app_metrics_on: !!a.app_metrics?.on, app_metrics_url: a.app_metrics?.url || '',
      app_metrics_auth: a.app_metrics?.auth || 'None', app_metrics_user: a.app_metrics?.user || '',
      app_metrics_counter: a.app_metrics?.counter || emptyForm.app_metrics_counter,
      app_metrics_label: a.app_metrics?.label || emptyForm.app_metrics_label,
    })
    setShowAdd(true)
  }
  // Discovery: ping sweep + SNMP get (simulasi) → IP yang online, tandai yang
  // sudah jadi aset. Kredensial SNMP wajib karena tanpa itu host tak bisa dikenali.
  const startDiscover = () => {
    const cred = discSnmp.version === 'v3' ? discSnmp.user.trim() : discSnmp.community.trim()
    if (!discTarget.trim()) { setRegErr('Isi IP range dulu.'); return }
    if (!cred) { setRegErr(discSnmp.version === 'v3' ? 'Isi username SNMPv3 dulu.' : 'Isi SNMP community dulu.'); return }
    setRegErr('')
    if (discTimer.current) clearInterval(discTimer.current)
    setDiscPhase('scanning'); setDiscProgress(0); setDiscRows([]); setDiscPick([])
    discTimer.current = setInterval(() => {
      setDiscProgress(p => {
        const np = p + 16
        if (np >= 100) {
          clearInterval(discTimer.current); discTimer.current = null
          const base = discBase(discTarget)
          const known = new Set((all || []).map(a => a.ip).filter(Boolean))
          // IP yang sudah jadi aset tidak ikut ditampilkan — yang dicari di layar
          // ini hanya perangkat yang belum terdaftar.
          setDiscRows(DISC_HOSTS.map(h => {
            const ip = `${base}.${h.n}`
            return { ip, latency:(h.n % 25) + 2, registered: known.has(ip), snmp: !!h.sys,
              sysName: h.sys ? `${h.sys}-${h.n}` : '' }
          // Host yang tidak menjawab SNMP tidak ditampilkan: tanpa jawaban SNMP
          // tidak ada metric yang bisa dipolling, jadi tidak ada yang bisa didaftarkan.
          }).filter(r => !r.registered && r.snmp))
          setDiscPhase('done')
          return 100
        }
        return np
      })
    }, 200)
  }
  // Kandidat yang dicentang → tabel pendaftaran. Nama, tipe, dan vendor terisi
  // dari hasil SNMP; yang wajib dilengkapi manusia: profil, agent, hierarki.
  const toRegister = () => {
    const agentOfRange = agents[0]?.name || ''
    setRegRows(discRows.filter(r => discPick.includes(r.ip)).map(r => {
      // Hanya nama yang terisi dari hasil SNMP; tipe, vendor, dan profil dipilih
      // manusia karena scan tidak bisa mengetahuinya.
      const type = 'Switch'
      const prof = usableProfilesForType(tenantId, 'it', type)
      return { ip:r.ip, name:r.sysName || `Device ${r.ip}`, type, vendor:'',
        profileId: prof.length === 1 ? prof[0].id : '', probe_agent: agentOfRange, loc_node:'' }
    }))
    setRegErr(''); setDiscPhase('register')
  }
  const setReg = (i, patch) => setRegRows(rs => rs.map((r, x) => x === i ? { ...r, ...patch } : r))
  const regMissing = (r) => {
    const m = []
    if (!r.name.trim()) m.push('nama')
    if (!r.vendor) m.push('vendor')
    if (!r.profileId) m.push('profil')
    if (!r.probe_agent) m.push('agent')
    else if (!hierSiteOfAgent(r.probe_agent)) m.push('hierarki')
    return m
  }
  const saveRegistered = async () => {
    const bad = regRows.map((r, i) => [i, regMissing(r)]).filter(([, m]) => m.length)
    if (bad.length) { setRegErr(`${bad.length} baris belum lengkap — lengkapi kolom yang ditandai merah.`); return }
    setBusy(true); setRegErr('')
    try {
      for (const r of regRows) {
        const code = await nextCode(tenantId, 'assets', 'AST')
        const ag = agents.find(g => g.name === r.probe_agent)
        await Assets.create(tenantId, {
          code, name: r.name.trim(), type: r.type, vendor: r.vendor, model: '', ip: r.ip,
          site: ag?.site || '', probe_agent: r.probe_agent,
          hier_site: hierSiteOfAgent(r.probe_agent)?.id || null, loc_node: r.loc_node || null,
          // Pengguna yang dibatasi grup harus bisa melihat aset yang baru ia daftarkan.
          group: scopeGroup || null,
          status: 'active', lifecycle: 'production', util: null, seen: 'baru saja',
          monitor_template: templateForType(r.type), monitor_agent: 'SNMP', protocol: 'SNMP',
          device_profile_id: r.profileId,
          snmp_version: discSnmp.version,
          snmp_community: discSnmp.version === 'v2c' ? discSnmp.community.trim() : null,
          snmp_user: discSnmp.version === 'v3' ? discSnmp.user.trim() : null,
          snmp_seclevel: discSnmp.version === 'v3' ? discSnmp.seclevel : null,
        })
        if (r.probe_agent) setProbeMap({ ...setAssignment(tenantId, 'probe', code, r.probe_agent) })
        if (scopeGroup) setAssignMap({ ...setAssignment(tenantId, 'asset', code, scopeGroup) })
      }
      setShowDiscover(false); setRegRows([]); setDiscPick([]); setDiscPhase('idle')
      load()
    } catch (e) { setRegErr(e.message) }
    finally { setBusy(false) }
  }
  // Cek koneksi SNMP (simulasi) — sukses → identifikasi vendor/model perangkat.
  const testSnmp = () => {
    const cred = form.snmp_version === 'v3' ? form.snmp_user.trim() : form.snmp_community.trim()
    if (!cred) { setSnmpTest('fail'); setSnmpTestMsg('Kredensial kosong — isi community / user SNMP dulu.'); return }
    setSnmpTest('testing'); setSnmpTestMsg('')
    setTimeout(() => {
      setSnmpTest('ok')
      setSnmpTestMsg(`Terhubung ke ${form.ip || 'host'} · sysName teridentifikasi · vendor/model terisi otomatis.`)
      setForm(f => ({ ...f, vendor: f.vendor || 'Cisco', model: f.model || 'Catalyst 2960', name: f.name || `Device ${f.ip}` }))
    }, 900)
  }
  // ── Download hasil discovery (CSV) — siap diedit di Excel lalu di-import ──
  // Rujukan untuk import & export: nama/kode yang terlihat di layar ↔ id internal.
  const allProfiles = loadProfiles(tenantId)
  const importCtx = () => ({
    profileByCode: Object.fromEntries(allProfiles.map(p => [p.code, p])),
    agentByName: Object.fromEntries(agents.map(g => [g.name, g])),
    siteOfAgent: hierSiteOfAgent,
    nodesUnder: (siteId) => nodesUnderSite(hierNodes, siteId),
    existingIps: new Set(all.map(a => a.ip).filter(Boolean)),
  })
  const exportAssets = () => downloadAssetExport(filtered, {
    profileCode: id => allProfiles.find(p => p.id === id)?.code,
    probeOf,
  })
  // Baca file CSV → preview baris (header ID/EN fleksibel).
  const onImportFile = (file) => {
    setImportErr(''); setImportDone('')
    const reader = new FileReader()
    reader.onload = () => {
      const lines = String(reader.result).split(/\r?\n/).filter(l => l.trim())
      if (lines.length < 2) { setImportErr('File kosong / tidak ada baris data.'); setImportRows([]); return }
      const headers = parseCSVLine(lines[0].replace(/^\ufeff/, '')).map(h => HEADER_MAP[h.toLowerCase().replace(/\s*\*$/, '')] || null)
      if (!headers.includes('nama')) { setImportErr('Header tidak dikenali. Pakai template atau file contoh.'); setImportRows([]); return }
      const ctx = importCtx()
      const rows = []
      for (let i = 1; i < lines.length; i++) {
        const cells = parseCSVLine(lines[i]); const rec = {}
        headers.forEach((k, idx) => { if (k) rec[k] = (cells[idx] ?? '').trim() })
        if (!rec.nama && !rec.ip) continue
        // Baris keterangan dari file contoh ikut tersalin? lewati.
        if (rec.nama === 'Nama aset') continue
        rows.push({ ...rec, _errs: validateRow(rec, ctx) })
      }
      if (!rows.length) setImportErr('Tidak ada baris data. Pastikan header sesuai template.')
      setImportRows(rows)
    }
    reader.readAsText(file)
  }
  // Import → buat aset per baris (tiap baris bisa beda).
  // Hanya baris yang lolos validasi yang dibuat; baris bermasalah tetap
  // terlihat di pratinjau beserta alasannya supaya bisa diperbaiki di file.
  const doImport = async () => {
    const good = importRows.filter(r => !r._errs.length)
    if (importBusy || !good.length) return
    setImportBusy(true); setImportErr('')
    try {
      const ctx = importCtx()
      let n = 0
      for (const r of good) {
        const code = await nextCode(tenantId, 'assets', 'AST')
        const isApp = r.tipe === 'Application'
        const ag = ctx.agentByName[r.probe_agent]
        const v3 = r.snmp_version === 'v3'
        await Assets.create(tenantId, {
          code, name: r.nama, type: r.tipe, vendor: r.vendor || '', model: r.model || '', ip: r.ip || '',
          site: ag?.site || '', probe_agent: r.probe_agent,
          hier_site: ctx.siteOfAgent(r.probe_agent)?.id || null, loc_node: r.hierarki_lokasi || null,
          group: scopeGroup || null,
          status: 'active', lifecycle: r.lifecycle || 'production', util: null, seen: 'baru saja',
          monitor_template: templateForType(r.tipe),
          monitor_agent: isApp ? 'Endpoint' : 'SNMP', protocol: isApp ? 'HTTP' : 'SNMP',
          device_profile_id: isApp ? null : ctx.profileByCode[r.device_profile]?.id || null,
          snmp_version: isApp ? null : r.snmp_version,
          snmp_community: !isApp && !v3 ? (r.snmp_community || null) : null,
          snmp_user: !isApp && v3 ? (r.snmp_user || null) : null,
          serial_number: r.serial_number || null, purchase_date: r.tanggal_beli || null,
          purchase_price_idr: r.harga_beli ? Number(r.harga_beli) : null,
        })
        if (r.probe_agent) setProbeMap({ ...setAssignment(tenantId, 'probe', code, r.probe_agent) })
        if (scopeGroup) setAssignMap({ ...setAssignment(tenantId, 'asset', code, scopeGroup) })
        n++
      }
      const skipped = importRows.length - n
      setImportDone(`${n} aset berhasil di-import.${skipped ? ` ${skipped} baris dilewati karena belum lengkap.` : ''}`)
      setImportRows([]); load()
    } catch (e) { setImportErr('Gagal import: ' + e.message) }
    finally { setImportBusy(false) }
  }
  // Endpoint aplikasi (Section 2) — tambah/ubah/hapus.
  const addEndpoint = () => setForm(f => ({ ...f, app_endpoints:[...f.app_endpoints, defaultEndpoint(f.app_subtype)] }))
  const updEndpoint = (i, patch) => setForm(f => ({ ...f, app_endpoints: f.app_endpoints.map((e,idx)=> idx===i ? { ...e, ...patch } : e) }))
  const removeEndpoint = (i) => setForm(f => ({ ...f, app_endpoints: f.app_endpoints.filter((_,idx)=> idx!==i) }))
  const closeAdd = () => { if (!busy) { setShowAdd(false); setEditing(null) } }

  useEffect(() => {
    if (!showAdd) return
    const h = e => { if (e.key === 'Escape') closeAdd() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [showAdd, busy])

  // Tautan langsung dari pencarian global (FR-SPF-026): buka panel detail aset
  // yang dituju begitu datanya termuat.
  useEffect(() => {
    const code = navParams?.assetCode
    if (!code || !all.length) return
    const a = all.find(x => x.id === code)
    if (a) { setDetail(a); setDetailTab(navParams?.assetTab || 'Overview') }
  }, [navParams, all])

  useEffect(() => {
    if (!detail) return
    const h = e => { if (e.key === 'Escape') setDetail(null) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [detail])

  // Satu bentuk payload untuk tambah DAN ubah — form keduanya sama, jadi
  // isinya tidak boleh berbeda. Yang tidak pernah ikut hanya kode aset.
  const assetPayload = () => {
    const t = form.type
    const isApp = t === 'Application'
    const isSrv = t === 'Server'
    const ag = agents.find(g => g.name === form.probe_agent)
    return {
      name: form.name.trim(),
      type: t,
      vendor: form.vendor.trim(),
      model: form.model.trim(),
      ip: form.ip.trim(),
      site: ag?.site || form.site || '',
      hier_site: form.hier_site || null,
      loc_node: form.loc_node || null,
      probe_agent: form.probe_agent || null,
      lifecycle: form.lifecycle,
      serial_number: form.serial_number.trim() || null,
      purchase_date: form.purchase_date || null,
      purchase_price_idr: form.purchase_price_idr === '' ? null : Number(form.purchase_price_idr),
      // null = ikut kebijakan tipe aset di Pengaturan Keuangan.
      useful_life_months: form.useful_life_months === '' ? null : Number(form.useful_life_months),
      warranty_start: form.warranty_start || null,
      warranty_end: form.warranty_end || null,
      // Server
      os: isSrv ? (form.os.trim() || null) : null,
      hostname: isSrv ? (form.hostname.trim() || null) : null,
      srv_role: isSrv ? form.srv_role : null,
      virt: isSrv ? form.virt : null,
      // Application
      app_subtype: isApp ? form.app_subtype : null,
      app_server: isApp ? (form.app_server.trim() || null) : null,
      app_runtime: isApp ? (form.app_runtime.trim() || null) : null,
      app_endpoints: isApp ? form.app_endpoints : null,
      app_metrics: isApp && form.app_subtype === 'Web'
        ? { on: form.app_metrics_on, url: form.app_metrics_url.trim(), auth: form.app_metrics_auth,
            has_secret: !!(form.app_metrics_token || form.app_metrics_pass),
            user: form.app_metrics_auth === 'Basic auth' ? form.app_metrics_user.trim() : null,
            counter: form.app_metrics_counter.trim() || 'http_requests_total',
            label: form.app_metrics_label || 'status' }
        : null,
      // Pemantauan
      monitor_template: templateForType(t),
      monitor_agent: isApp ? 'Endpoint' : 'SNMP',
      protocol: isApp ? (form.app_subtype === 'Web' ? 'HTTP' : 'TCP') : 'SNMP',
      device_profile_id: isApp ? null : (form.profileId || null),
      snmp_version:   isApp ? null : form.snmp_version,
      snmp_community: !isApp && form.snmp_version === 'v2c' ? (form.snmp_community.trim() || null) : null,
      snmp_user:      !isApp && form.snmp_version === 'v3'  ? (form.snmp_user.trim() || null) : null,
      snmp_seclevel:  !isApp && form.snmp_version === 'v3'  ? form.snmp_seclevel : null,
      snmp_auth_proto: !isApp && form.snmp_version === 'v3' && form.snmp_seclevel !== 'noAuthNoPriv' ? form.snmp_auth_proto : null,
      snmp_priv_proto: !isApp && form.snmp_version === 'v3' && form.snmp_seclevel === 'authPriv' ? form.snmp_priv_proto : null,
    }
  }

  const updateAsset = async () => {
    if (busy || !editing) return
    const miss = missingFields(form)
    if (miss.length) { setErr(`Wajib diisi: ${miss.join(', ')}.`); return }
    setBusy(true); setErr(null)
    try {
      const patch = assetPayload()
      await Assets.update(editing._uuid, patch)
      // Penetapan grup & probe agent hidup di localStorage, bukan kolom DB.
      if (form.group.trim()) setAssignMap({ ...setAssignment(tenantId, 'asset', editing.id, form.group.trim()) })
      if (form.probe_agent) setProbeMap({ ...setAssignment(tenantId, 'probe', editing.id, form.probe_agent) })
      setShowAdd(false); setEditing(null)
      setDetail(d => (d && d._uuid === editing._uuid) ? { ...d, ...patch } : d)
      load()
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  // Field wajib saat menambah aset. Application tidak punya vendor, IP, maupun
  // device profile — ia dijangkau lewat endpoint, bukan dipolling via SNMP.
  const missingFields = (f) => {
    const isApp = f.type === 'Application'
    const miss = []
    if (!f.name.trim()) miss.push('Nama Aset')
    if (!isApp && !f.vendor) miss.push('Vendor')
    if (!isApp && !f.profileId) miss.push('Device Profile Type')
    if (!isApp && !f.ip.trim()) miss.push('IP Address')
    if (!f.probe_agent) miss.push('Site (Probe Agent)')
    else if (!f.hier_site) miss.push('agent yang terhubung ke Hierarki Lokasi')
    return miss
  }

  const createAsset = async () => {
    if (busy) return
    const miss = missingFields(form)
    if (miss.length) { setErr(`Wajib diisi: ${miss.join(', ')}.`); return }
    setBusy(true)
    setErr(null)
    try {
      const code = await nextCode(tenantId, 'assets', 'AST')
      await Assets.create(tenantId, {
        code,
        ...assetPayload(),
        group:  form.group.trim() || null,
        status: 'active',
        // Aset baru belum punya pembacaan apa pun — diisi oleh polling, bukan
        // oleh yang mendaftarkan. Sampai itu terjadi, kolom Utilisasi "—".
        util:   null,
        seen:   'baru saja',
      })
      // Simpan penetapan grup & probe agent secara lokal juga (agar tampil tanpa kolom DB).
      if (form.group.trim()) setAssignMap({ ...setAssignment(tenantId, 'asset', code, form.group.trim()) })
      if (form.probe_agent) setProbeMap({ ...setAssignment(tenantId, 'probe', code, form.probe_agent) })
      setShowAdd(false)
      load()
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  return (<div>
      <div className="page-hdr" style={{display:'flex', alignItems:'flex-end', justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Asset Registry — CMDB</h1>
          <div className="page-sub">{scoped.length} aset terdaftar · {new Set(scoped.map(a => a.site).filter(Boolean)).size} lokasi</div>
        </div>
        <div style={{display:'flex', gap:8}}>
          <button className="btn btn-outline" onClick={()=>{ setDiscPhase('idle'); setDiscRows([]); setDiscPick([]); setRegRows([]); setRegErr(''); setShowDiscover(true) }}><Radar size={14}/> Discover</button>
          <button className="btn btn-outline" onClick={()=>{ setImportRows([]); setImportErr(''); setImportDone(''); setShowImport(true) }}><Upload size={14}/> Import</button>
          <button className="btn btn-primary" onClick={openAdd}><Plus size={14}/> Tambah Aset</button>
        </div>
      </div>


      {/* KPI strip — klik untuk memfilter tabel berdasarkan status (klik lagi untuk reset) */}
      <div className="g4 mb-4">
        {[
          { key:'active',    label:'Active',    color:'var(--up)',   c:'c-up' },
          { key:'saturated', label:'Saturated', color:'var(--down)', c:'c-down' },
          { key:'underutil', label:'Underutil', color:'var(--warn)', c:'c-warn' },
          { key:'down',      label:'Down',      color:'var(--down)', c:'c-down' },
        ].map(k=>{
          const n = scoped.filter(a=>a.status===k.key).length
          const active = filterStatus===k.key
          const onPick = () => setFilterStatus(active ? 'all' : k.key)
          return (<div key={k.key} className={`kpi ${k.c}`} onClick={onPick} role="button" tabIndex={0}
            onKeyDown={onActivateKey(onPick)} aria-label={`Filter status: ${k.label}`}
            style={{cursor:'pointer', boxShadow: active ? `inset 0 0 0 2px ${k.color}` : 'none'}}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{n}</div>
            <Database size={40} className="kpi-icon"/>
          </div>)})}
      </div>

      {/* Filters */}
      <div className="fbar">
        <div style={{position:'relative', flex:1, minWidth:200}}>
          <Search size={13} style={{position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', color:'var(--text-300)'}}/>
          <input className="input" aria-label="Cari aset" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari nama atau ID aset..." style={{paddingLeft:32}}/>
        </div>
        <select className="select w-full" aria-label="Filter tipe" value={filterType} onChange={e=>setFilterType(e.target.value)}>
          {types.map(t=><option key={t} value={t}>{t==='all'?'Semua Tipe':t}</option>)}
        </select>
        <select className="select w-full" aria-label="Filter lokasi" value={filterSite} onChange={e=>setFilterSite(e.target.value)}>
          {sites.map(s=><option key={s} value={s}>{s==='all'?'Semua Lokasi':s}</option>)}
        </select>
        <select className="select w-full" aria-label="Filter status" value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}>
          {statuses.map(s=><option key={s} value={s}>{s==='all'?'Semua Status':s.charAt(0).toUpperCase()+s.slice(1)}</option>)}
        </select>
      </div>

      {/* Bulk action bar */}
      {selected.length > 0 && (<div style={{
          display:'flex', alignItems:'center', gap:10, padding:'9px 14px', marginBottom:12,
          background:'var(--cyan-dim)', border:'1px solid rgba(0,207,255,.2)',
          borderRadius:'var(--radius)', animation:'fadeIn .2s ease'
        }}>
          <span style={{fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)'}}>
            {selected.length} aset dipilih
          </span>
          <button className="btn btn-sm-outline" disabled title="Belum aktif — fase implementasi" style={{marginLeft:8, opacity:.5, cursor:'not-allowed'}}><Download size={12}/> Ekspor</button>
          <button className="btn btn-sm-ghost" style={{marginLeft:'auto'}} onClick={() =>setSelected([])}>Batal</button>
        </div>)}

      {/* Table */}
      <div className="card p-[15px] gap-0" style={{padding:0, overflow:'hidden'}}>
        <div style={{overflowX:'auto', maxHeight:'60vh', overflowY:'auto'}}>
          <div className="table-container"><table className="table dtable">
            <thead>
              <tr>
                <th style={{width:32}}>
                  <input className="input" type="checkbox" aria-label="Pilih semua aset" onChange={e=>setSelected(e.target.checked ? filtered.map(a=>a._uuid) : [])}
                    checked={selected.length===filtered.length&&filtered.length>0}
                    style={{width:14,height:14, cursor:'pointer'}}/>
                </th>
                <th>ID</th><th>Nama</th><th>Tipe</th><th>Vendor / Model</th>
                <th>IP</th><th>Lokasi</th><th>Hierarki</th><th>Status</th><th>Lifecycle</th>
                <th>Utilisasi</th><th>Last Seen</th>
              </tr>
            </thead>
            <tbody>
              {rows === null && (<tr><td colSpan={12} style={{textAlign:'center', padding:32, color:'var(--text-300)', fontSize:12}}>
                  {err ? `Gagal memuat: ${err}` : 'Memuat data…'}
                </td></tr>)}
              {rows !== null && filtered.length === 0 && (<tr><td colSpan={12} style={{textAlign:'center', padding:32, color:'var(--text-300)', fontSize:12}}>
                  Tidak ada aset
                </td></tr>)}
              {filtered.map(a => (<tr key={a._uuid} className={selected.includes(a._uuid)?'selected':''} onClick={() =>{ setDetail(a); setDetailTab('Overview') }} tabIndex={0} onKeyDown={onActivateKey(() =>{ setDetail(a); setDetailTab('Overview') })} aria-label={`Buka detail ${a.name}`}>
                  <td onClick={e=>{ e.stopPropagation(); toggleSelect(a._uuid) }}>
                    <input className="input" type="checkbox" aria-label="Pilih aset" checked={selected.includes(a._uuid)} onChange={() =>{}} style={{width:14,height:14,cursor:'pointer'}}/>
                  </td>
                  <td><span className="mono" style={{color:'var(--text-300)', fontSize:11}}>{a.id}</span></td>
                  <td><span style={{color:'var(--text-100)', fontWeight:500}}>{a.name}</span></td>
                  <td><span className="tag">{a.type}</span></td>
                  <td><span style={{fontSize:12}}>{a.vendor} {a.model}</span></td>
                  <td><span className="mono" style={{fontSize:11.5}}>{a.ip}</span></td>
                  <td>{a.site}</td>
                  <td>{a.loc_node ? <span style={{fontSize:12,color:'var(--text-200)'}}>{a.loc_node}</span> : <span style={{color:'var(--text-300)',fontSize:11}}>—</span>}</td>
                  <td>{statusBadge[a.status] || statusBadge.active}</td>
                  <td>
                    <span style={{
                      fontFamily:'var(--font-mono)', fontSize:10.5,
                      color: a.lifecycle==='eol'?'var(--warn)' : a.lifecycle==='staging'?'var(--info)' : 'var(--text-300)'
                    }}>{a.lifecycle}</span>
                  </td>
                  <td>
                    {(() => {
                      const u = utilizationOf(a)
                      if (!u) return <span style={{color:'var(--text-300)', fontSize:11}}>—</span>
                      return (
                        <div title={`Beban tertinggi dari ${u.candidates.map(c => `${c.label} ${c.pct}%`).join(' · ')}`}>
                          <div style={{display:'flex', alignItems:'center', gap:7}}>
                            <div style={{width:52, height:4, background:'var(--bg-overlay)', borderRadius:2, overflow:'hidden'}}>
                              <div style={{ height:'100%', width:`${u.pct}%`, background:utilColor(u.pct), borderRadius:2 }}/>
                            </div>
                            <span className="mono" style={{fontSize:11, color: u.pct>90?'var(--down)':u.pct<5?'var(--warn)':'var(--text-300)'}}>{u.pct}%</span>
                          </div>
                          <div style={{fontSize:9.5, color:'var(--text-300)', marginTop:2}}>{u.label}</div>
                        </div>
                      )
                    })()}
                  </td>
                  <td><span style={{fontSize:11.5, color:'var(--text-300)'}}>{a.seen}</span></td>
                </tr>))}
            </tbody>
          </table></div>
        </div>
        <div style={{padding:'10px 16px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', fontSize:11.5, color:'var(--text-300)'}}>
          <span>Menampilkan {filtered.length} dari {all.length} aset</span>
          <button className="btn btn-sm-ghost" style={{fontSize:11}} onClick={exportAssets} disabled={!filtered.length}
            title="Kolomnya sama dengan template import — file bisa diedit lalu di-import kembali">
            <Download size={11}/> Export CSV</button>
        </div>
      </div>

      {/* Add asset slide-over */}
      {showAdd && (<>
          <div className="so-back" onClick={closeAdd}/>
          <div className="slide-over" role="dialog" aria-modal="true" aria-label={editing ? 'Edit Aset' : 'Tambah Aset'} ref={addRef} tabIndex={-1}>
            <div className="so-hdr">
              <div>
                <h2 className="so-title">{editing ? 'Edit Aset' : 'Tambah Aset'}</h2>
                <div style={{fontSize:11.5, color:'var(--text-300)', marginTop:2}}>
                  {editing
                    ? <>Mengubah <span className="mono">{editing.id}</span> · ID dan Tipe tidak dapat diubah</>
                    : 'Daftarkan aset baru ke CMDB'}
                </div>
              </div>
              <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={closeAdd}><X size={15}/></button>
            </div>
            <div className="so-body">
              <div style={{display:'flex', flexDirection:'column', gap:14}}>
                {/* Urutan: identitas → profil → lokasi → pemantauan → spesifikasi → pembelian.
                    Field bertanda * wajib; Application tidak butuh vendor, IP,
                    maupun device profile karena dijangkau lewat endpoint. */}
                <Field label="Nama Aset *">
                  <input className="input" value={form.name} onChange={e=>setForm(f=>({...f, name:e.target.value}))} placeholder="mis. Core-Router-JKT-01"/>
                </Field>
                {editing && (
                  <div style={{fontSize:11, color:'var(--text-300)', lineHeight:1.6, padding:'9px 11px', background:'var(--bg-overlay)', borderRadius:'var(--radius)'}}>
                    ID aset <span className="mono">{editing.id}</span> tidak berubah. Mengubah IP, probe agent, atau kredensial SNMP
                    berarti aset ini dipolling ulang dengan konfigurasi baru — angka historisnya tetap, tetapi sumbernya berganti.
                  </div>
                )}
                <Field label="Tipe Aset *">
                  <select className="select w-full" value={form.type}
                    onChange={e=>setForm(f=>{
                      const type = e.target.value
                      // Vendor & profil yang tidak cocok dengan tipe baru dikosongkan,
                      // supaya tidak tersimpan pasangan yang mustahil.
                      const stillValid = vendorsForType(type).some(v => v.name === f.vendor)
                      return { ...f, type, vendor: stillValid ? f.vendor : '', profileId:'' }
                    })}>
                    {['Router','Firewall','Switch','Server','AP','Application'].map(t=><option key={t} value={t}>{t}</option>)}
                  </select>
                </Field>
                {form.type !== 'Application' && (<>
                <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:10}}>
                  <Field label="Vendor *">
                    <select className="select w-full" value={form.vendor} onChange={e=>setForm(f=>({...f, vendor:e.target.value}))}>
                      <option value="">— Pilih vendor —</option>
                      {vendorsForType(form.type, form.vendor).map(v => (
                        <option key={v.name} value={v.name}>{v.name}{v.legacy ? ' (data lama)' : ''}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Model">
                    <input className="input" value={form.model} onChange={e=>setForm(f=>({...f, model:e.target.value}))} placeholder="mis. ASR-1001-X"/>
                  </Field>
                </div>
                <VendorHint type={form.type} vendor={form.vendor}/>
                <Field label={`Device Profile Type * · ${form.type}`}>
                  <select className="select w-full" value={form.profileId} onChange={e=>setForm(f=>({...f, profileId:e.target.value}))}>
                    <option value="">{itProfiles.length ? '— pilih device profile type —' : `— belum ada profil siap pakai untuk ${form.type} —`}</option>
                    {itProfiles.map(p=><option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}
                  </select>
                </Field>
                {(() => { const p = itProfiles.find(x=>x.id===form.profileId); return p
                  ? (<div style={{fontSize:11,color:'var(--up)',marginTop:-8,lineHeight:1.5}}>{p.channels.length} mapping metric diwarisi dari profil ini.</div>)
                  : (<div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.5}}>Hanya profil berstatus Aktif dengan pemetaan lengkap untuk tipe <b>{form.type}</b> yang ditampilkan.</div>) })()}
                <Field label="IP Address *">
                  <input className="input" value={form.ip} onChange={e=>setForm(f=>({...f, ip:e.target.value}))} placeholder="mis. 10.0.0.1"/>
                </Field>
                </>)}

                <div className="sect-lbl" style={{marginTop:4}}>Lokasi</div>
                <Field label="Site (dari Probe Agent) *">
                  <select className="select w-full" value={form.probe_agent} onChange={e=>{
                    const ag = agents.find(g=>g.name===e.target.value)
                    // Site hierarki mengikuti agent — tidak dipilih ulang secara terpisah,
                    // supaya lokasi aset tidak bisa berbeda dari lokasi agent yang memantaunya.
                    const hs = hierSiteOfAgent(e.target.value)
                    setForm(f=>({...f, probe_agent:e.target.value, site: ag ? ag.site : '', hier_site: hs?.id || '', loc_node:''}))
                  }}>
                    <option value="">— Pilih site —</option>
                    {agents.map(g=><option key={g.id} value={g.name}>{g.site} - {g.name}</option>)}
                  </select>
                </Field>
                {(() => {
                  if (!form.probe_agent) return (
                    <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.5}}>
                      Site mengikuti probe agent (Telegraf) — sekaligus menentukan config agent mana yang di-update, dan cabang Hierarki Lokasi yang bisa dipilih.
                    </div>)
                  const hs = hierNodes.find(n => n.id === form.hier_site)
                  return hs ? (<>
                    <div style={{fontSize:11,color:'var(--up)',marginTop:-8,lineHeight:1.5}}>Hierarki: <b>{hs.name}</b> (dari agent)</div>
                    <Field label="Hierarki Lokasi">
                      <select className="select w-full" value={form.loc_node} onChange={e=>setForm(f=>({...f, loc_node:e.target.value}))}>
                        <option value="">— langsung di {hs.name} —</option>
                        {nodesUnderSite(hierNodes, hs.id).slice(1).map(n=>(
                          <option key={n.id} value={n.name}>{'\u00a0\u00a0'.repeat(n.depth - 1)}{n.name} · {levelLabel(n.levelCode, 'id')}</option>
                        ))}
                      </select>
                    </Field>
                  </>) : (
                    <div style={{fontSize:11,color:'var(--warn)',marginTop:-8,lineHeight:1.5}}>
                      Agent ini belum terhubung ke site mana pun di Hierarki Lokasi. Tambahkan site-nya di Settings ▸ Hierarki Lokasi.
                    </div>)
                })()}

                {/* Pemantauan: perangkat = SNMP; Application = cek endpoint */}
                <div className="sect-lbl" style={{marginTop:4}}>Monitoring</div>
                {form.type !== 'Application' ? (<>
                <Field label="Metode Monitoring">
                  <select className="select w-full" value="SNMP" disabled style={{opacity:.75, cursor:'default'}}>
                    <option value="SNMP">SNMP</option>
                  </select>
                </Field>
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.5}}>
                  Untuk saat ini seluruh perangkat dipantau lewat SNMP.
                </div>
                <Field label="Versi SNMP *">
                  <select className="select w-full" value={form.snmp_version} onChange={e=>setForm(f=>({...f, snmp_version:e.target.value}))}>
                    {['v2c','v3'].map(o=><option key={o} value={o}>{o}</option>)}
                  </select>
                </Field>
                {form.snmp_version==='v2c' && (<Field label="SNMP Community">
                    <input className="input" value={form.snmp_community} onChange={e=>setForm(f=>({...f, snmp_community:e.target.value}))} placeholder="mis. public / jm-ro-2026"/>
                  </Field>)}
                {form.snmp_version==='v3' && (<div style={{display:'flex',flexDirection:'column',gap:14,padding:12,background:'var(--bg-overlay)',border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                    <div style={{fontSize:11,color:'var(--text-300)',fontFamily:'var(--font-mono)',textTransform:'uppercase',letterSpacing:'.06em'}}>Kredensial SNMPv3</div>
                    <Field label="Username (Security Name)">
                      <input className="input" value={form.snmp_user} onChange={e=>setForm(f=>({...f, snmp_user:e.target.value}))} placeholder="mis. nms-monitor"/>
                    </Field>
                    <Field label="Security Level">
                      <select className="select w-full" value={form.snmp_seclevel} onChange={e=>setForm(f=>({...f, snmp_seclevel:e.target.value}))}>
                        <option value="noAuthNoPriv">noAuthNoPriv</option>
                        <option value="authNoPriv">authNoPriv</option>
                        <option value="authPriv">authPriv</option>
                      </select>
                    </Field>
                    {form.snmp_seclevel!=='noAuthNoPriv' && <>
                      <Field label="Auth Protocol">
                        <select className="select w-full" value={form.snmp_auth_proto} onChange={e=>setForm(f=>({...f, snmp_auth_proto:e.target.value}))}>
                          {['SHA','SHA-256','MD5'].map(o=><option key={o} value={o}>{o}</option>)}
                        </select>
                      </Field>
                      <Field label="Auth Password">
                        <input className="input" type="password" value={form.snmp_auth_pass} onChange={e=>setForm(f=>({...f, snmp_auth_pass:e.target.value}))} placeholder="••••••••" autoComplete="new-password"/>
                      </Field>
                    </>}
                    {form.snmp_seclevel==='authPriv' && <>
                      <Field label="Privacy Protocol">
                        <select className="select w-full" value={form.snmp_priv_proto} onChange={e=>setForm(f=>({...f, snmp_priv_proto:e.target.value}))}>
                          {['AES','AES-256','DES'].map(o=><option key={o} value={o}>{o}</option>)}
                        </select>
                      </Field>
                      <Field label="Privacy Password">
                        <input className="input" type="password" value={form.snmp_priv_pass} onChange={e=>setForm(f=>({...f, snmp_priv_pass:e.target.value}))} placeholder="••••••••" autoComplete="new-password"/>
                      </Field>
                    </>}
                  </div>)}
                {/* Cek Koneksi SNMP — uji kredensial (langkah verifikasi sebelum device dibuat) */}
                <div style={{display:'flex', alignItems:'center', gap:10, marginTop:2, flexWrap:'wrap'}}>
                  <button type="button" className="btn btn-sm-outline" onClick={testSnmp} disabled={snmpTest==='testing'}>
                    <Wifi size={13}/> {snmpTest==='testing' ? 'Menguji…' : 'Cek Koneksi SNMP'}
                  </button>
                  {snmpTest==='ok'   && <span style={{fontSize:11.5, color:'var(--up)'}}>✓ {snmpTestMsg}</span>}
                  {snmpTest==='fail' && <span style={{fontSize:11.5, color:'var(--down)'}}>✕ {snmpTestMsg}</span>}
                  {snmpTest==='idle' && <span style={{fontSize:11, color:'var(--text-300)'}}>Uji kredensial sebelum menyimpan (disarankan untuk aset hasil discovery).</span>}
                </div>
                </>) : (
                  <div style={{fontSize:11.5,color:'var(--text-300)',lineHeight:1.55,padding:'9px 11px',background:'var(--bg-overlay)',border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                    Application tidak dipolling lewat SNMP. Kesehatannya diukur dari endpoint di bawah —
                    <b> HTTP</b> untuk Web, <b>TCP/UDP</b> untuk Database — jadi metodenya mengikuti tipe aplikasi.
                  </div>
                )}

                {/* Field khusus per tipe */}
                {form.type === 'Server' && (<>
                  <div className="sect-lbl" style={{marginTop:4}}>Spesifikasi Server</div>
                  <Field label="Hostname"><input className="input" value={form.hostname} onChange={e=>setForm(f=>({...f, hostname:e.target.value}))} placeholder="mis. app-db-01"/></Field>
                  <Field label="Sistem Operasi"><input className="input" value={form.os} onChange={e=>setForm(f=>({...f, os:e.target.value}))} placeholder="mis. Ubuntu 22.04 LTS"/></Field>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                    <Field label="Tipe Server"><select className="select w-full" value={form.srv_role} onChange={e=>setForm(f=>({...f, srv_role:e.target.value}))}>{SERVER_TYPES.map(o=><option key={o}>{o}</option>)}</select></Field>
                    <Field label="Fisik / VM"><select className="select w-full" value={form.virt} onChange={e=>setForm(f=>({...f, virt:e.target.value}))}>{['Physical','VM','Container'].map(o=><option key={o}>{o}</option>)}</select></Field>
                  </div>
                  {/* CPU, RAM, dan disk tidak diinput: kapasitasnya terbaca dari
                      polling SNMP (hrProcessor, hrStorage) dan angka ketikan akan
                      basi begitu server di-upgrade. */}
                </>)}
                {form.type === 'Application' && (<>
                  {/* ── 1 · Tentang Aplikasi ── */}
                  <AppSecHead n="1" title="Tentang Aplikasi"/>
                  <Field label="Tipe Aplikasi">
                    <select className="select w-full" value={form.app_subtype} onChange={e=>setForm(f=>({...f, app_subtype:e.target.value, app_endpoints:[defaultEndpoint(e.target.value)], app_metrics_on:false}))}>
                      {['Web','Database'].map(o=><option key={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Server / Host"><input className="input" value={form.app_server} onChange={e=>setForm(f=>({...f, app_server:e.target.value}))} placeholder="mis. SRV-JKT-APP-01"/></Field>
                  <Field label="Runtime">
                    <input className="input" list="app-runtime-suggest" value={form.app_runtime} onChange={e=>setForm(f=>({...f, app_runtime:e.target.value}))} placeholder="mis. Go, Java, PostgreSQL 16 — tulis 'unknown' bila tak yakin"/>
                  </Field>
                  <datalist id="app-runtime-suggest">{['Go','Java','Node.js','Python','.NET','PHP','PostgreSQL 16','MySQL 8','Redis 7','MongoDB 7','unknown'].map(o=><option key={o} value={o}/>)}</datalist>
                  <div style={{fontSize:11,color:'var(--text-300)',marginTop:-8,lineHeight:1.5}}>Runtime diketik manual (mis. <span className="mono">unknown</span> bila ragu). Site &amp; Probe diambil dari field Lokasi di atas.</div>

                  {/* ── 2 · Cara Menjangkau (endpoints, bisa lebih dari satu) ── */}
                  <AppSecHead n="2" title="Cara Menjangkau" sub={form.app_endpoints.length>1 ? ('Endpoint yang kami cek · ' + form.app_endpoints.length + ' endpoint') : 'Endpoint yang kami cek — bisa lebih dari satu'}/>
                  {form.app_endpoints.map((ep,i)=>(
                    <div key={i} style={{border:'1px solid var(--border-dim)',borderRadius:'var(--radius)',padding:12,display:'flex',flexDirection:'column',gap:10}}>
                      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                        <span style={{fontSize:11,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>Endpoint #{i+1}</span>
                        {form.app_endpoints.length>1 && <button type="button" className="btn btn-sm-ghost" onClick={()=>removeEndpoint(i)} style={{fontSize:11,color:'var(--down)'}}><Trash2 size={12}/> Hapus</button>}
                      </div>
                      {form.app_subtype==='Web' ? (<>
                        <Field label="URL"><input className="input" value={ep.url} onChange={e=>updEndpoint(i,{url:e.target.value})} placeholder="https://app.internal/health"/></Field>
                        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                          <Field label="Method"><select className="select w-full" value={ep.method} onChange={e=>updEndpoint(i,{method:e.target.value})}>{['GET','HEAD','POST'].map(o=><option key={o}>{o}</option>)}</select></Field>
                          <Field label="Expected status code"><input className="input" type="number" value={ep.expect_status} onChange={e=>updEndpoint(i,{expect_status:e.target.value})} placeholder="200"/></Field>
                        </div>
                        <Field label="Response must contain (opsional, disarankan)"><input className="input" value={ep.contains} onChange={e=>updEndpoint(i,{contains:e.target.value})} placeholder="mis. teks unik pada response sehat"/></Field>
                        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,alignItems:'end'}}>
                          <Field label="Response timeout (detik)"><input className="input" type="number" value={ep.timeout} onChange={e=>updEndpoint(i,{timeout:e.target.value})} placeholder="5"/></Field>
                          <label style={{display:'flex',alignItems:'center',gap:8,fontSize:12,color:'var(--text-200)',padding:'8px 0'}}>
                            <input type="checkbox" checked={ep.follow_redirects} onChange={e=>updEndpoint(i,{follow_redirects:e.target.checked})} role="switch" className="input" />
                            Follow redirects
                          </label>
                        </div>
                        <Field label="Request headers (opsional)"><textarea className="textarea" value={ep.headers} onChange={e=>updEndpoint(i,{headers:e.target.value})} rows={2} placeholder="Nama-Header: nilai (satu per baris)" style={{width:'100%',resize:'vertical',background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'7px 9px',fontSize:12,color:'var(--text-100)',fontFamily:'var(--font-mono)'}}/></Field>
                        <Field label="Authentication token (opsional)"><input className="input" type="password" value={ep.auth_token} onChange={e=>updEndpoint(i,{auth_token:e.target.value})} placeholder="ditangani aman" autoComplete="new-password"/></Field>
                      </>) : (<>
                        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                          <Field label="Protocol"><select className="select w-full" value={ep.protocol} onChange={e=>updEndpoint(i,{protocol:e.target.value})}>{['TCP','UDP'].map(o=><option key={o}>{o}</option>)}</select></Field>
                          <Field label="Timeout (detik)"><input className="input" type="number" value={ep.timeout} onChange={e=>updEndpoint(i,{timeout:e.target.value})} placeholder="3"/></Field>
                        </div>
                        <div style={{display:'grid',gridTemplateColumns:'2fr 1fr',gap:10}}>
                          <Field label="Host"><input className="input" value={ep.host} onChange={e=>updEndpoint(i,{host:e.target.value})} placeholder="db.internal"/></Field>
                          <Field label="Port"><input className="input" type="number" value={ep.port} onChange={e=>updEndpoint(i,{port:e.target.value})} placeholder="5432"/></Field>
                        </div>
                      </>)}
                    </div>
                  ))}
                  <button type="button" className="btn btn-sm-outline" onClick={addEndpoint} style={{alignSelf:'flex-start'}}><Plus size={13}/> Tambah endpoint</button>
                  {form.app_subtype==='Web'
                    ? <div style={{fontSize:11,color:'var(--text-300)',lineHeight:1.5}}>Tips: pakai URL health-check tanpa login. Isi <b>Response must contain</b> agar cek memastikan aplikasi benar-benar sehat.</div>
                    : <div style={{fontSize:11,color:'var(--text-300)',lineHeight:1.5}}>Form ini juga untuk apa pun tanpa antarmuka HTTP — message broker, cache, atau port tambahan milik aplikasi yang sudah didaftarkan.</div>}

                  {/* ── 3 · Opsional — metrics (khusus Web) ── */}
                  {form.app_subtype==='Web' && (<>
                    <AppSecHead n="3" title="Metrics (opsional)" sub="Membuka kolom Requests/sec & Error Rate"/>
                    <label style={{display:'flex',alignItems:'center',gap:8,fontSize:12,color:'var(--text-200)'}}>
                      <input type="checkbox" checked={form.app_metrics_on} onChange={e=>setForm(f=>({...f, app_metrics_on:e.target.checked}))} role="switch" className="input" />
                      Aplikasi mengekspos metrics endpoint
                    </label>
                    {form.app_metrics_on && (<div style={{display:'flex',flexDirection:'column',gap:10,padding:12,background:'var(--bg-overlay)',border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                      <Field label="Metrics URL"><input className="input" value={form.app_metrics_url} onChange={e=>setForm(f=>({...f, app_metrics_url:e.target.value}))} placeholder="https://app.internal/metrics"/></Field>
                      <Field label="Metrics authentication"><select className="select w-full" value={form.app_metrics_auth} onChange={e=>setForm(f=>({...f, app_metrics_auth:e.target.value}))}>{['None','Bearer token','Basic auth'].map(o=><option key={o}>{o}</option>)}</select></Field>
                      {/* Kredensial hanya muncul bila endpoint metrics memang dilindungi. */}
                      {form.app_metrics_auth === 'Bearer token' && (
                        <Field label="Token"><input className="input" type="password" value={form.app_metrics_token} onChange={e=>setForm(f=>({...f, app_metrics_token:e.target.value}))} placeholder="disimpan terenkripsi" autoComplete="new-password"/></Field>
                      )}
                      {form.app_metrics_auth === 'Basic auth' && (
                        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                          <Field label="Username"><input className="input" value={form.app_metrics_user} onChange={e=>setForm(f=>({...f, app_metrics_user:e.target.value}))}/></Field>
                          <Field label="Password"><input className="input" type="password" value={form.app_metrics_pass} onChange={e=>setForm(f=>({...f, app_metrics_pass:e.target.value}))} autoComplete="new-password"/></Field>
                        </div>
                      )}
                      {/* Nama counter & label sudah punya nilai baku yang dipakai
                          hampir semua framework; disembunyikan supaya tidak
                          membingungkan, tapi tetap bisa diubah bila berbeda. */}
                      <button type="button" className="btn btn-sm-ghost" style={{alignSelf:'flex-start',fontSize:11,padding:'2px 6px'}}
                        onClick={()=>setForm(f=>({...f, app_metrics_adv:!f.app_metrics_adv}))}>
                        {form.app_metrics_adv ? '▾' : '▸'} Pengaturan lanjutan
                      </button>
                      {form.app_metrics_adv && (
                        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                          <Field label="Request counter name"><input className="input" value={form.app_metrics_counter} onChange={e=>setForm(f=>({...f, app_metrics_counter:e.target.value}))} placeholder="http_requests_total"/></Field>
                          <Field label="Status label name"><select className="select w-full" value={form.app_metrics_label} onChange={e=>setForm(f=>({...f, app_metrics_label:e.target.value}))}>{['status','code'].map(o=><option key={o}>{o}</option>)}</select></Field>
                        </div>
                      )}
                    </div>)}
                    <div style={{fontSize:11,color:'var(--text-300)',lineHeight:1.5}}>Isi hanya bila endpoint metrics sudah ada — tak perlu menulis kode. Bila kosong, kolom Requests/sec &amp; Error Rate tampil <span className="mono">n/a</span>.</div>
                  </>)}

                  {/* Yang tidak perlu diisi */}
                  <div style={{fontSize:11,color:'var(--text-300)',lineHeight:1.6,padding:'9px 11px',background:'var(--cyan-dim)',border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                    <b style={{color:'var(--text-200)'}}>Tidak perlu diisi:</b> ID Aplikasi (dibuat platform) · Status, Latency, Availability, Requests/sec, Error Rate (diukur, bukan diinput) · Container/Docker monitoring (diaktifkan per-server, bukan per-aplikasi).
                  </div>
                </>)}


                <Field label="Lifecycle">
                  <select className="select w-full" value={form.lifecycle} onChange={e=>setForm(f=>({...f, lifecycle:e.target.value}))}>
                    {['production','staging','eol'].map(l=><option key={l} value={l}>{l}</option>)}
                  </select>
                </Field>
                {/* Pembelian & garansi (manual / import — tidak dari monitoring) */}
                <div className="sect-lbl" style={{marginTop:4}}>Pembelian & Garansi</div>
                <Field label="Serial Number">
                  <input className="input" value={form.serial_number} onChange={e=>setForm(f=>({...f, serial_number:e.target.value}))} placeholder="mis. SN-CIS-204000-A"/>
                </Field>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                  <Field label="Tanggal Beli">
                    <input className="input" type="date" value={form.purchase_date} onChange={e=>setForm(f=>({...f, purchase_date:e.target.value}))}/>
                  </Field>
                  <Field label="Harga Beli (Rp)">
                    <input className="input" type="number" value={form.purchase_price_idr} onChange={e=>setForm(f=>({...f, purchase_price_idr:e.target.value}))} placeholder="mis. 18000000"/>
                  </Field>
                </div>
                {/* Masa manfaat: KOSONG berarti ikut kebijakan tipe aset. Diisi
                    hanya untuk aset yang memang menyimpang — mis. perangkat bekas
                    atau yang masa manfaatnya ditetapkan lain oleh finance. */}
                {(() => {
                  const pol = assetLifePolicy(finSettings, form.type)
                  const pakai = form.useful_life_months === '' ? pol.months : Number(form.useful_life_months)
                  const depr = form.purchase_price_idr !== '' && pakai
                    ? Math.round(Number(form.purchase_price_idr) / pakai) : null
                  return (<>
                    <Field label="Masa Manfaat (bulan)">
                      <input className="input" type="number" min={1} value={form.useful_life_months}
                        onChange={e=>setForm(f=>({...f, useful_life_months:e.target.value}))}
                        placeholder={`kosong = ikut kebijakan ${form.type} (${pol.months} bulan)`}/>
                    </Field>
                    <div style={{fontSize:11,color:'var(--text-300)',marginTop:-6,lineHeight:1.55}}>
                      Dasar depresiasi aset ini. Kosongkan untuk mengikuti kebijakan tipe{' '}
                      <b>{form.type}</b> ({pol.months} bulan) yang diatur di Pengaturan Keuangan — begitu
                      kebijakannya berubah, aset ini ikut berubah. Isi hanya bila aset ini memang menyimpang.
                      {depr != null && (<> Dengan {pakai} bulan, depresiasinya{' '}
                        <b>{idr(depr)}/bulan</b> (garis lurus).</>)}
                    </div>
                  </>)
                })()}
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                  <Field label="Garansi Mulai">
                    <input className="input" type="date" value={form.warranty_start} onChange={e=>setForm(f=>({...f, warranty_start:e.target.value}))}/>
                  </Field>
                  <Field label="Garansi s/d">
                    <input className="input" type="date" value={form.warranty_end} min={form.warranty_start||undefined} onChange={e=>setForm(f=>({...f, warranty_end:e.target.value}))}/>
                  </Field>
                </div>

                {err && <div style={{fontSize:12, color:'var(--down)'}}>{err}</div>}
                <div style={{display:'flex', gap:10, marginTop:6}}>
                  <button className="btn btn-primary" onClick={editing ? updateAsset : createAsset} disabled={busy}>
                    {editing ? <Check size={14}/> : <Plus size={14}/>}
                    {busy ? 'Menyimpan…' : (editing ? 'Simpan Perubahan' : 'Simpan Aset')}
                  </button>
                  <button className="btn btn-ghost" onClick={closeAdd} disabled={busy}>Batal</button>
                </div>
              </div>
            </div>
          </div>
        </>)}

      {/* Device Discovery — scan range + SNMP → pilih kandidat → lengkapi → simpan massal */}
      {showDiscover && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.6)',zIndex:90,display:'flex',alignItems:'center',justifyContent:'center',padding:20}} onClick={e=>{ if(e.target===e.currentTarget && !busy) setShowDiscover(false) }}>
          <div role="dialog" aria-modal="true" aria-label="Device Discovery" style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:10,width: discPhase==='register' ? 1120 : 640,maxWidth:'96vw',maxHeight:'90vh',display:'flex',flexDirection:'column',boxShadow:'0 24px 64px rgba(0,0,0,.5)'}}>
            <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border-dim)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <h2 style={{fontSize:15,fontWeight:700,color:'var(--text-100)'}}>Device Discovery</h2>
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:2}}>
                  {discPhase==='register'
                    ? `Langkah 3 dari 3 · Lengkapi ${regRows.length} aset lalu simpan`
                    : discPhase==='done' ? 'Langkah 2 dari 3 · Pilih IP yang akan didaftarkan'
                    : 'Langkah 1 dari 3 · Masukkan IP range dan kredensial SNMP'}
                </div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={()=>{ if(!busy) setShowDiscover(false) }}><X size={14}/></button>
            </div>

            <div style={{padding:'18px 20px',overflowY:'auto'}}>
              {discPhase !== 'register' && (<>
                <div style={{display:'grid',gridTemplateColumns:'2fr 1fr',gap:10}}>
                  <label style={{display:'flex',flexDirection:'column',gap:6}}>
                    <span style={{fontSize:12,color:'var(--text-300)'}}>IP Range *</span>
                    <input className="input" value={discTarget} onChange={e=>setDiscTarget(e.target.value)} placeholder="10.7.0.0/24 atau 10.7.0.1-10.7.0.254" style={INP_D} disabled={discPhase==='scanning'}/>
                  </label>
                  <label style={{display:'flex',flexDirection:'column',gap:6}}>
                    <span style={{fontSize:12,color:'var(--text-300)'}}>Versi SNMP *</span>
                    <select className="select w-full" value={discSnmp.version} onChange={e=>setDiscSnmp(x=>({...x, version:e.target.value}))} style={INP_D} disabled={discPhase==='scanning'}>
                      <option value="v2c">v2c</option><option value="v3">v3</option>
                    </select>
                  </label>
                </div>
                {discSnmp.version==='v2c' ? (
                  <label style={{display:'flex',flexDirection:'column',gap:6,marginTop:10}}>
                    <span style={{fontSize:12,color:'var(--text-300)'}}>SNMP Community *</span>
                    <input className="input" value={discSnmp.community} onChange={e=>setDiscSnmp(x=>({...x, community:e.target.value}))} placeholder="mis. jm-ro-2026" style={INP_D} disabled={discPhase==='scanning'}/>
                  </label>
                ) : (
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10,marginTop:10}}>
                    <label style={{display:'flex',flexDirection:'column',gap:6}}>
                      <span style={{fontSize:12,color:'var(--text-300)'}}>Username *</span>
                      <input className="input" value={discSnmp.user} onChange={e=>setDiscSnmp(x=>({...x, user:e.target.value}))} placeholder="nms-monitor" style={INP_D}/>
                    </label>
                    <label style={{display:'flex',flexDirection:'column',gap:6}}>
                      <span style={{fontSize:12,color:'var(--text-300)'}}>Security Level</span>
                      <select className="select w-full" value={discSnmp.seclevel} onChange={e=>setDiscSnmp(x=>({...x, seclevel:e.target.value}))} style={INP_D}>
                        {['noAuthNoPriv','authNoPriv','authPriv'].map(o=><option key={o}>{o}</option>)}
                      </select>
                    </label>
                    <label style={{display:'flex',flexDirection:'column',gap:6}}>
                      <span style={{fontSize:12,color:'var(--text-300)'}}>Auth / Privacy</span>
                      <input className="input" value={`${discSnmp.auth_proto} / ${discSnmp.priv_proto}`} readOnly style={{...INP_D, opacity:.7}}/>
                    </label>
                  </div>
                )}
                <div style={{display:'flex',justifyContent:'flex-end',marginTop:12}}>
                  <button className="btn btn-sm-primary" onClick={startDiscover} disabled={discPhase==='scanning'}>
                    <Radar size={13}/> {discPhase==='scanning' ? 'Memindai…' : discPhase==='done' ? 'Scan ulang' : 'Scan'}
                  </button>
                </div>
              </>)}

              {discPhase==='scanning' && (
                <div style={{marginTop:14}}>
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:11.5,color:'var(--text-200)',marginBottom:5}}><span>Ping sweep + SNMP get {discTarget}…</span><span className="mono">{discProgress}%</span></div>
                  <div style={{height:7,background:'var(--bg-overlay)',borderRadius:4,overflow:'hidden'}}><div style={{width:`${discProgress}%`,height:'100%',background:'var(--cyan)',borderRadius:4,transition:'width .2s'}}/></div>
                </div>
              )}

              {discPhase==='done' && (() => {
                const cands = discRows
                const allOn = cands.length > 0 && cands.every(r => discPick.includes(r.ip))
                return (<>
                <div style={{margin:'16px 0 8px',fontSize:11.5,color:'var(--text-300)'}}>
                  <b style={{color:'var(--up)'}}>{cands.length}</b> perangkat siap didaftarkan
                </div>
                <div style={{border:'1px solid var(--border-dim)',borderRadius:8,overflow:'hidden'}}>
                  <div className="table-container"><table className="table dtable">
                    <thead><tr>
                      <th style={{width:30}}><input className="input" type="checkbox" aria-label="Pilih semua kandidat" checked={allOn} disabled={!cands.length}
                        onChange={()=>setDiscPick(allOn ? [] : cands.map(r=>r.ip))} style={{width:'auto'}}/></th>
                      <th>IP</th><th>Ping</th><th>sysName</th>
                    </tr></thead>
                    <tbody>
                      {discRows.map(r=>(
                        <tr key={r.ip}>
                          <td><input className="input" type="checkbox" aria-label={`Pilih ${r.ip}`} style={{width:'auto'}}
                            checked={discPick.includes(r.ip)} onChange={()=>setDiscPick(p=>p.includes(r.ip) ? p.filter(x=>x!==r.ip) : [...p, r.ip])}/></td>
                          <td className="mono" style={{fontSize:12,color:'var(--cyan)'}}>{r.ip}</td>
                          <td className="mono" style={{fontSize:11,color:'var(--up)'}}>● {r.latency} ms</td>
                          <td className="mono" style={{fontSize:11}}>{r.sysName || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                </div>
                <div style={{marginTop:8,fontSize:11,color:'var(--text-300)',lineHeight:1.5}}>
                  Yang ditampilkan hanya IP yang menjawab SNMP dan belum terdaftar sebagai aset. Host yang membalas ping
                  tetapi tidak menjawab SNMP tidak ditampilkan, karena tanpa jawaban SNMP tidak ada metric yang bisa dipolling.
                  Bila perangkat yang dicari tidak muncul, periksa kredensial, apakah SNMP sudah aktif, dan ACL perangkat.
                </div>
                </>)
              })()}

              {discPhase==='register' && (
                <div style={{overflowX:'auto',border:'1px solid var(--border-dim)',borderRadius:8}}>
                  <div className="table-container"><table className="table dtable" style={{minWidth:1060}}>
                    <thead><tr>
                      <th>IP</th><th>Nama *</th><th>Tipe Aset *</th><th>Vendor *</th><th>Device Profile *</th>
                      <th>Site (Agent) *</th><th>Hierarki Lokasi</th><th></th>
                    </tr></thead>
                    <tbody>
                      {regRows.map((r, i) => {
                        const miss = regMissing(r)
                        const bad = (k) => miss.includes(k) ? { border:'1px solid var(--down)' } : undefined
                        const profs = usableProfilesForType(tenantId, 'it', r.type)
                        const CELL = { ...INP_D, padding:'5px 7px', fontSize:11.5 }
                        return (
                          <tr key={r.ip}>
                            <td className="mono" style={{fontSize:11.5,color:'var(--cyan)',whiteSpace:'nowrap'}}>{r.ip}</td>
                            <td><input className="input" style={{...CELL, ...bad('nama'), minWidth:140}} value={r.name} onChange={e=>setReg(i,{name:e.target.value})}/></td>
                            <td>
                              <select className="select w-full" style={{...CELL, minWidth:100}} value={r.type} onChange={e=>{
                                const t = e.target.value; const pr = usableProfilesForType(tenantId, 'it', t)
                                setReg(i,{ type:t, vendor: vendorsForType(t).some(v=>v.name===r.vendor) ? r.vendor : '', profileId: pr.length===1 ? pr[0].id : '' })
                              }}>
                                {['Router','Firewall','Switch','Server','AP'].map(t=><option key={t}>{t}</option>)}
                              </select>
                            </td>
                            <td>
                              <select className="select w-full" style={{...CELL, ...bad('vendor'), minWidth:110}} value={r.vendor} onChange={e=>setReg(i,{vendor:e.target.value})}>
                                <option value="">— vendor —</option>
                                {vendorsForType(r.type, r.vendor).map(v=><option key={v.name} value={v.name}>{v.name}</option>)}
                              </select>
                            </td>
                            <td>
                              <select className="select w-full" style={{...CELL, ...bad('profil'), minWidth:150}} value={r.profileId} onChange={e=>setReg(i,{profileId:e.target.value})}>
                                <option value="">{profs.length ? '— profil —' : '— tidak ada profil —'}</option>
                                {profs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                              </select>
                            </td>
                            <td>
                              <select className="select w-full" style={{...CELL, ...bad('agent'), minWidth:150}} value={r.probe_agent} onChange={e=>setReg(i,{probe_agent:e.target.value, loc_node:''})}>
                                <option value="">— site —</option>
                                {agents.map(g=><option key={g.id} value={g.name}>{g.site} - {g.name}</option>)}
                              </select>
                            </td>
                            <td>
                              {(() => {
                                const hs = hierSiteOfAgent(r.probe_agent)
                                if (!r.probe_agent) return <span style={{fontSize:11,color:'var(--text-300)'}}>pilih agent dulu</span>
                                if (!hs) return <span style={{fontSize:11,color:'var(--down)'}}>agent belum terhubung ke hierarki</span>
                                return (
                                  <select className="select w-full" style={{...CELL, minWidth:160}} value={r.loc_node} onChange={e=>setReg(i,{loc_node:e.target.value})}>
                                    <option value="">{hs.name}</option>
                                    {nodesUnderSite(hierNodes, hs.id).slice(1).map(n=><option key={n.id} value={n.name}>{'\u00a0\u00a0'.repeat(n.depth - 1)}{n.name}</option>)}
                                  </select>)
                              })()}
                            </td>
                            <td>
                              <button className="btn btn-sm-ghost" aria-label={`Keluarkan ${r.ip}`} title="Keluarkan dari daftar"
                                onClick={()=>setRegRows(rs=>rs.filter((_,x)=>x!==i))} style={{color:'var(--down)',padding:'3px 7px'}}><Trash2 size={12}/></button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table></div>
                </div>
              )}
              {discPhase==='register' && (
                <div style={{marginTop:10,fontSize:11,color:'var(--text-300)',lineHeight:1.55}}>
                  Kredensial SNMP ({discSnmp.version}) dari langkah 1 dipakai untuk semua aset ini. Hanya nama yang
                  terisi dari sysName; tipe, vendor, dan profil dipilih di sini karena scan tidak bisa mengetahuinya.
                </div>
              )}
              {regErr && <div style={{marginTop:10,fontSize:12,color:'var(--down)'}}>{regErr}</div>}
            </div>

            <div style={{padding:'14px 20px',borderTop:'1px solid var(--border-dim)',display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}>
              {discPhase==='register'
                ? <button className="btn btn-sm-ghost" onClick={()=>{ setDiscPhase('done'); setRegErr('') }} disabled={busy}>← Kembali ke hasil scan</button>
                : <span style={{fontSize:11,color:'var(--text-300)'}}>{discPick.length ? `${discPick.length} IP dipilih` : ''}</span>}
              <div style={{display:'flex',gap:8}}>
                <button className="btn btn-sm-outline" onClick={()=>setShowDiscover(false)} disabled={busy}>Tutup</button>
                {discPhase==='done' && (
                  <button className="btn btn-sm-primary" onClick={toRegister} disabled={!discPick.length}>
                    <Plus size={13}/> Daftarkan{discPick.length ? ` (${discPick.length})` : ''}
                  </button>
                )}
                {discPhase==='register' && (
                  <button className="btn btn-sm-primary" onClick={saveRegistered} disabled={busy || !regRows.length}>
                    <Check size={13}/> {busy ? 'Menyimpan…' : `Simpan ${regRows.length} aset`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Aset (CSV/Excel) — bulk via file, tiap baris bisa beda */}
      {showImport && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.6)',zIndex:90,display:'flex',alignItems:'center',justifyContent:'center',padding:20}} onClick={e=>{ if(e.target===e.currentTarget) setShowImport(false) }}>
          <div role="dialog" aria-modal="true" aria-label="Import Aset" style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:10,width:560,maxWidth:'94vw',maxHeight:'88vh',display:'flex',flexDirection:'column',boxShadow:'0 24px 64px rgba(0,0,0,.5)'}}>
            <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border-dim)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <h2 style={{fontSize:15,fontWeight:700,color:'var(--text-100)'}}>Import Aset (CSV / Excel)</h2>
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:2}}>Daftar banyak aset sekaligus dari file — tiap baris bisa beda konfigurasi.</div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={()=>setShowImport(false)}><X size={14}/></button>
            </div>
            <div style={{padding:'18px 20px',overflowY:'auto'}}>
              <ol style={{margin:'0 0 14px',paddingLeft:20,fontSize:12,color:'var(--text-200)',lineHeight:1.9}}>
                <li>
                  <button className="btn btn-sm-outline" onClick={downloadAssetTemplate} style={{fontSize:11}}><Download size={12}/> Unduh template (.csv)</button>
                  {' '}
                  <button className="btn btn-sm-ghost" onClick={downloadAssetExample} style={{fontSize:11}}><Download size={12}/> Unduh contoh terisi (.xls)</button>
                </li>
                <li>Isi tiap baris di Excel → <b>Save As CSV</b>. Contoh memuat keterangan tiap kolom dan satu baris untuk setiap tipe aset.</li>
                <li>Unggah file di bawah lalu klik <b>Import</b>.</li>
              </ol>
              <label style={{display:'block',border:'1.5px dashed var(--border-base)',borderRadius:8,padding:'18px',textAlign:'center',cursor:'pointer',fontSize:12,color:'var(--text-300)'}}>
                <input className="input" type="file" accept=".csv,text/csv" onChange={e=>{ const f=e.target.files && e.target.files[0]; if(f) onImportFile(f) }} style={{display:'none'}}/>
                <Upload size={18} style={{color:'var(--text-300)',marginBottom:5}}/><br/>Klik untuk pilih file CSV
              </label>
              {importErr && <div style={{marginTop:10,fontSize:12,color:'var(--down)'}}>{importErr}</div>}
              {importDone && <div style={{marginTop:10,fontSize:12,color:'var(--up)'}}>✓ {importDone}</div>}
              {importRows.length>0 && (
                <div style={{marginTop:12}}>
                  <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:6}}>
                    <b style={{color:'var(--up)'}}>{importRows.filter(r=>!r._errs.length).length}</b> baris siap ·
                    <b style={{color: importRows.some(r=>r._errs.length) ? 'var(--down)' : 'var(--text-300)'}}> {importRows.filter(r=>r._errs.length).length}</b> perlu diperbaiki
                  </div>
                  <div style={{border:'1px solid var(--border-dim)',borderRadius:8,overflow:'auto',maxHeight:240}}>
                    <div className="table-container"><table className="table dtable">
                      <thead><tr><th>Nama</th><th>Tipe</th><th>IP</th><th>Agent</th><th>Hasil cek</th></tr></thead>
                      <tbody>{importRows.map((r,i)=>(
                        <tr key={i}>
                          <td>{r.nama||'—'}</td><td>{r.tipe||'—'}</td>
                          <td className="mono" style={{fontSize:11}}>{r.ip||'—'}</td><td style={{fontSize:11}}>{r.probe_agent||'—'}</td>
                          <td style={{fontSize:11,color: r._errs.length ? 'var(--down)' : 'var(--up)'}}>{r._errs.length ? r._errs.join('; ') : '✓ siap'}</td>
                        </tr>))}</tbody>
                    </table></div>
                  </div>
                </div>
              )}
            </div>
            <div style={{padding:'14px 20px',borderTop:'1px solid var(--border-dim)',display:'flex',justifyContent:'flex-end',gap:8}}>
              <button className="btn btn-sm-outline" onClick={()=>setShowImport(false)}>Tutup</button>
              <button className="btn btn-sm-primary" onClick={doImport} disabled={importBusy || !importRows.some(r=>!r._errs.length)}>
                <Plus size={13}/> Import{importRows.some(r=>!r._errs.length) ? ` (${importRows.filter(r=>!r._errs.length).length})` : ''}</button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over detail */}
      {detail && (<>
          <div className="so-back" onClick={() =>setDetail(null)}/>
          <div className="slide-over" role="dialog" aria-modal="true" aria-label="Detail aset" ref={detailRef} tabIndex={-1}>
            <div className="so-hdr">
              <div>
                <h2 className="so-title">{detail.name}</h2>
                <div style={{fontSize:11.5, color:'var(--text-300)', marginTop:2}}>{detail.id} · {detail.vendor} {detail.model}</div>
              </div>
              <div style={{display:'flex', gap:6, alignItems:'center'}}>
                {/* Grafik telemetri & report NMS ada di halaman Monitoring
                    Perangkat (CR-29/30); Detail Asset cukup menautkan ke sana. */}
                {isMonitored(detail) && onNavigate && (
                  <button className="btn btn-sm-outline" onClick={() => onNavigate('nms', { assetCode: detail.id })}
                    style={{display:'flex', alignItems:'center', gap:5}}>
                    <Activity size={13}/> Monitoring
                  </button>
                )}
                <button className="btn btn-sm-outline" onClick={() => { setDetail(null); openEdit(detail) }}
                  style={{display:'flex', alignItems:'center', gap:5}}>
                  <Pencil size={13}/> Edit
                </button>
                <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={() =>setDetail(null)}><X size={15}/></button>
              </div>
            </div>
            <div className="so-tabs">
              {['Overview','Telemetri','Syslog','Finansial','Compliance','Riwayat']
                .map(t=>(<button key={t} className={`so-tab${detailTab===t?' active':''}`} onClick={() =>setDetailTab(t)}>{t}</button>))}
            </div>
            <div className="so-body">
              {detailTab==='Overview' && (<div style={{display:'flex', flexDirection:'column', gap:0}}>
                  <InfoRow label="ID Aset" val={detail.id} mono/>
                  <InfoRow label="Nama" val={detail.name}/>
                  <InfoRow label="Tipe" val={detail.type}/>
                  {detail.type === 'Application' ? (<>
                    <InfoRow label="Tipe Aplikasi" val={detail.app_subtype || detail.app_category || '—'}/>
                    <InfoRow label="Server / Host" val={detail.app_server || '—'} mono/>
                    <InfoRow label="Runtime" val={detail.app_runtime || '—'}/>
                    {/* Ringkas saja di sini — parameter tiap endpoint ada di blok Monitoring. */}
                    <InfoRow label="Endpoint" val={detail.app_endpoints?.length
                      ? `${detail.app_endpoints.length} endpoint — rincian di Monitoring`
                      : '— belum ada endpoint'}/>
                  </>) : (<>
                    <InfoRow label="Vendor" val={detail.vendor}/>
                    <InfoRow label="Model" val={detail.model}/>
                    <InfoRow label="Serial Number" val={detail.serial_number || '—'} mono/>
                    <InfoRow label="IP Address" val={detail.ip} mono/>
                    {/* Hostname dari data aset; sufiks .jm.internal hanya dipakai
                        sebagai dugaan bila hostname belum diisi. */}
                    <InfoRow label="Hostname" val={detail.hostname
                      ? <span className="mono">{detail.hostname}</span>
                      : <span style={{color:'var(--text-300)'}}>— belum diisi</span>}/>
                    {detail.type === 'Server' && (<>
                      <InfoRow label="Peran Server" val={detail.srv_role || '—'}/>
                      <InfoRow label="Fisik / VM" val={detail.virt || '—'}/>
                      <InfoRow label="Sistem Operasi" val={detail.os || '—'}/>
                    </>)}
                  </>)}
                  <InfoRow label="Lokasi" val={detail.site}/>
                  {/* Probe Agent — bisa di-assign langsung dari sini */}
                  <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', padding:'9px 0', borderBottom:'1px solid var(--border-dim)', gap:12}}>
                    <span style={{fontSize:12, color:'var(--text-300)', flexShrink:0}}>Probe Agent</span>
                    <select className="select w-full" value={probeMap[detail.id] ?? detail.probe_agent ?? ''} onChange={e=>assignProbeOne(detail, e.target.value)} disabled={busy}
                      style={{maxWidth:190, background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'5px 8px', fontSize:12, color:'var(--text-100)', cursor:'pointer'}}>
                      <option value="">Otomatis by site ({agents.find(g=>g.site===detail.site)?.name || '—'})</option>
                      {agents.map(g=><option key={g.id} value={g.name}>{g.name} · {g.site}</option>)}
                    </select>
                  </div>
                  <InfoRow label="Status" val={statusBadge[detail.status]}/>
                  <InfoRow label="Lifecycle" val={detail.lifecycle}/>
                  {/* Konfigurasi monitoring — SNMP/agent untuk device; endpoint untuk Application */}
                  <div style={{marginTop:6,marginBottom:2}}><span className="sect-lbl">Monitoring</span></div>
                  {detail.type === 'Application' ? (() => {
                    // Seluruh baris di bawah adalah turunan input form Application.
                    // Tidak ada angka yang ditulis mati: frekuensi cek dan aturan
                    // error belum punya field, jadi sengaja tidak ditampilkan.
                    const web  = isWebApp(detail)
                    const eps  = detail.app_endpoints || []
                    const mtr  = detail.app_metrics
                    return (<>
                      <InfoRow label="Metode" val={web ? 'HTTP check' : 'Cek port TCP / UDP'}/>
                      {eps.length === 0
                        ? <InfoRow label="Endpoint" val="— belum ada endpoint yang dicek"/>
                        : eps.map((ep, i) => <AppEndpointCard key={i} ep={ep} i={i} total={eps.length} web={web}/>)}
                      {web && (<>
                        <InfoRow label="Metrics (RPS / Error Rate)" val={mtr?.on ? 'Aktif' : 'n/a — tidak dikonfigurasi'}/>
                        {mtr?.on && (<>
                          <InfoRow label="Metrics URL" val={mtr.url || '—'} mono/>
                          <InfoRow label="Metrics auth" val={metricsAuthLabel(mtr)}/>
                          <InfoRow label="Counter / label" val={`${mtr.counter || 'http_requests_total'} · ${mtr.label || 'status'}`} mono/>
                        </>)}
                      </>)}
                    </>)
                  })() : (<>
                    <InfoRow label="Template" val={detail.monitor_template || templateForType(detail.type) || '—'}/>
                    <InfoRow label="Metode" val={detail.monitor_agent || 'SNMP'}/>
                    <InfoRow label="Protokol" val={<span className="tag">{assetProtocol(detail)}</span>}/>
                    <InfoRow label="Versi SNMP" val={detail.snmp_version || '—'} mono/>
                    {(detail.snmp_version || 'v2c') === 'v3' ? (<>
                        <InfoRow label="Username" val={detail.snmp_user || '—'} mono/>
                        <InfoRow label="Security Level" val={detail.snmp_seclevel || '—'} mono/>
                        <InfoRow label="Auth / Priv" val={`${detail.snmp_auth_proto || '—'} / ${detail.snmp_priv_proto || '—'}`} mono/>
                      </>) : (<InfoRow label="SNMP Community" val={detail.snmp_community || '—'} mono/>)}
                  </>)}
                  <InfoRow label="Tanggal Beli" val={detail.purchase_date || '—'}/>
                  <InfoRow label="Garansi" val={detail.warranty_end ? `${detail.warranty_start ? detail.warranty_start+' ' : ''}s/d ${detail.warranty_end}` : '—'}/>
                  <InfoRow label="Tags" val={detail.tags?.length
                    ? <div style={{display:'flex',gap:4,flexWrap:'wrap'}}>{detail.tags.map(t => <span key={t} className="tag">{t}</span>)}</div>
                    : '—'}/>
                </div>)}
              {detailTab==='Telemetri' && (<div>
                  {detail.util !== null ? (<>
                      {(() => {
                        const u = utilizationOf(detail)
                        if (!u) return null
                        return (<>
                          <MetricBarDetail label={`Utilisasi (live) · ${u.label}`} val={u.pct} unit="%"/>
                          <div style={{fontSize:10.5, color:'var(--text-300)', lineHeight:1.6, margin:'-4px 0 10px'}}>
                            Beban tertinggi di antara sumber daya aset ini:
                            {u.candidates.map(c => (
                              <span key={c.kind} style={{ marginLeft:6, color: c.kind === u.kind ? 'var(--text-100)' : undefined }}>
                                {c.label} {c.pct}%{c.kind === u.kind ? ' ←' : ''}
                              </span>
                            ))}
                            <div style={{marginTop:3}}>Sumber: <span className="mono">{SOURCE_METRIC[u.kind]}</span></div>
                          </div>
                        </>)
                      })()}
                      <InfoRow label="Lokasi" val={detail.site}/>
                      <InfoRow label="IP Address" val={detail.ip} mono/>
                      <InfoRow label="Status" val={statusBadge[detail.status]}/>
                      <InfoRow label="Terakhir terlihat" val={detail.seen || '—'} mono/>
                      <div className="divider"/>
                      <div style={{fontSize:11.5, color:'var(--text-300)', padding:'6px 0', lineHeight:1.6}}>
                        Grafik riwayat CPU, memori, latensi, dan packet loss ada di tab <b>Monitoring</b>;
                        trafik per port ada di tab <b>Interface</b>.
                      </div>
                    </>) : (<div style={{color:'var(--text-300)', textAlign:'center', padding:'40px 0', fontSize:13}}>
                      Belum ada data telemetri untuk aset ini
                    </div>)}
                </div>)}
              {detailTab==='Syslog' && (() => {
                const h = [...String(detail.id || 'x')].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7)
                const SEV = [['INFO','var(--text-300)'],['WARN','var(--warn)'],['ERROR','var(--down)'],['NOTICE','var(--cyan)']]
                const MSGS = ['sshd: Accepted publickey for admin','kernel: CPU throttling detected','systemd: service restarted','nginx: upstream timed out','cron: job completed','auth: failed login attempt']
                const logs = Array.from({length:6}, (_,i)=>{ const hh=(h>>i)&0x7fffffff; const [sev,col]=SEV[hh%SEV.length]; return { time:`${8+hh%12}:${String(hh%60).padStart(2,'0')}`, sev, col, msg:MSGS[hh%MSGS.length], fac:['auth','kern','daemon','cron'][hh%4] } })
                return (<div>
                    <div style={{display:'flex',gap:6,marginBottom:10,flexWrap:'wrap'}}>
                      {SEV.map(([s,c])=><span key={s} className="tag" style={{fontSize:9.5,color:c}}>{s}</span>)}
                      <span style={{marginLeft:'auto',fontSize:10.5,color:'var(--text-300)'}}>via Syslog collector</span>
                    </div>
                    {logs.map((l,i)=>(<div key={i} style={{display:'flex',alignItems:'baseline',gap:10,padding:'7px 0',borderBottom:'1px solid var(--border-dim)'}}>
                        <span className="mono" style={{fontSize:11,color:'var(--text-300)',width:44}}>{l.time}</span>
                        <span className="mono" style={{fontSize:10,color:l.col,fontWeight:700,width:52}}>{l.sev}</span>
                        <span className="mono" style={{fontSize:10,color:'var(--text-300)',width:56}}>{l.fac}</span>
                        <span style={{flex:1,fontSize:11.5,color:'var(--text-200)'}}>{l.msg}</span>
                      </div>))}
                    <div style={{fontSize:10.5,color:'var(--text-300)',fontStyle:'italic',paddingTop:8}}>Syslog = kanal event/log (beda dari metrik Telegraf). Timeout &amp; retensi diatur di collector.</div>
                  </div>)
              })()}
              {detailTab==='Finansial' && (() => {
                const fin = finByCode[detail.id]
                const price = detail.purchase_price_idr
                const life = usefulLifeMonths(detail, finSettings)
                const lifeM = life.months
                // Usia dihitung terhadap TANGGAL ACUAN (akhir bulan periode
                // terpilih di Pengaturan Keuangan), bukan hari ini — supaya
                // nilai buku di halaman ini dan di Pengaturan Keuangan identik.
                const asOf = asOfPeriod(getPeriode())
                const ageM = monthsBetween(detail.purchase_date, asOf)
                const deprMonth = (price && lifeM) ? Math.round(price / lifeM) : null
                // Straight-line book value from this asset's own purchase price
                // (asset_financials.book_value is for the CFO idle-capital calc,
                // a different concept — don't show it here).
                // Satu fungsi untuk seluruh produk — dipakai juga oleh Pengaturan
                // Keuangan, supaya nilai buku di dua halaman tidak pernah berbeda.
                const bv = assetBookValue(detail, finSettings, asOf)
                const bookValue = bv ? bv.book
                  : (fin?.book_value != null ? Number(fin.book_value) : null)
                const hasFin = price != null
                return (<div>
                  <InfoRow label="Harga Beli" val={idr(price)} mono/>
                  <InfoRow label="Tanggal Beli" val={detail.purchase_date || '—'}/>
                  <InfoRow label="Usia (bulan)" val={ageM != null ? ageM : '—'}/>
                  <InfoRow label="Masa Manfaat" val={`${lifeM} bulan${life.standard
                    ? (life.configured ? ` · kebijakan ${detail.type}` : ` · bawaan produk (${detail.type})`)
                    : ' · khusus aset ini'}`}/>
                  <InfoRow label={`Nilai Buku (per ${asOfLabel(getPeriode())})`} val={idr(bookValue)} mono/>
                  <InfoRow label="Depresiasi/Bulan" val={idr(deprMonth)} mono/>
                  <InfoRow label="Kontrak Pemeliharaan" val={detail.maintenance_contract_idr != null ? `${idr(detail.maintenance_contract_idr)}/thn` : '—'} mono/>
                  {!hasFin && (<div style={{fontSize:11.5, color:'var(--text-300)', padding:'8px 0'}}>
                      Data finansial aset ini belum diisi.
                    </div>)}
                  <div className="divider"/>
                  <div style={{background:detail.status==='underutil'?'var(--warn-dim)':'var(--bg-overlay)', border:`1px solid ${detail.status==='underutil'?'rgba(255,184,0,.2)':'var(--border-dim)'}`, borderRadius:'var(--radius)', padding:14, marginTop:8}}>
                    <div style={{fontSize:11, color:'var(--text-300)', marginBottom:6, fontFamily:'var(--font-mono)', textTransform:'uppercase', letterSpacing:'.08em'}}>
                      {detail.status==='underutil'?'⚠ Rekomendasi':'Status Finansial'}
                    </div>
                    <div style={{fontSize:13, color: detail.status==='underutil'?'var(--warn)':'var(--text-100)'}}>
                      {detail.status==='underutil'
                        ? `Aset ini menghasilkan beban${deprMonth!=null?` ${idr(deprMonth)}/bulan`:''} tanpa nilai bisnis yang terukur. Pertimbangkan dekomisi atau realokasi.`
                        : 'Aset beroperasi dalam parameter normal. Tidak ada tindakan finansial yang diperlukan.'}
                    </div>
                  </div>
                </div>)
              })()}
              {detailTab==='Compliance' && (<ComplianceDocs tenantId={tenantId} kind="asset" entityId={detail.id}/>)}
              {detailTab==='Riwayat' && (() => {
                // Satu tab untuk seluruh jejak aset ini: hasil backup config
                // (bisa diunduh) di atas, lalu perubahan datanya. Tetap dua arah —
                // dari sini ada jalan balik ke Backup & DR untuk mengatur job-nya.
                const jobs = backupJobs.filter(j => j.asset === detail.id)
                const versions = versionsOfAsset(tenantId, detail.id, jobs.map(j => ({ id:j.code, asset:j.asset })))
                const history = auditRows
                  .filter(r => r.object_id === detail.id)
                  .sort((a,b) => String(b.ts).localeCompare(String(a.ts)))

                return (<div style={{display:'flex', flexDirection:'column', gap:20}}>

                  {/* Riwayat backup config */}
                  <div>
                    <div style={{display:'flex', alignItems:'center', gap:7, marginBottom:10}}>
                      <HardDrive size={13} style={{color:'var(--cyan)'}}/>
                      <span style={{fontSize:11, fontFamily:'var(--font-mono)', letterSpacing:'.06em',
                        textTransform:'uppercase', color:'var(--text-300)'}}>Riwayat Backup Config</span>
                      <span style={{flex:1, height:1, background:'var(--border-dim)'}}/>
                      {jobs.length > 0 && onNavigate && (
                        <button className="btn btn-sm-ghost" style={{padding:'2px 7px', flexShrink:0}}
                          onClick={() => onNavigate('backup', { jobId: jobs[0].code })}>
                          Kelola Job <ExternalLink size={11}/>
                        </button>
                      )}
                    </div>

                    {jobs.length === 0 ? (
                      <div style={{fontSize:12, color:'var(--text-300)', lineHeight:1.7, padding:'4px 0'}}>
                        Aset ini belum punya backup job.
                        {onNavigate && (
                          <button className="btn btn-sm-outline" style={{marginLeft:10}}
                            onClick={() => onNavigate('backup')}>
                            Buat di Backup &amp; DR <ExternalLink size={11}/>
                          </button>
                        )}
                      </div>
                    ) : versions.length === 0 ? (
                      <div style={{fontSize:12, color:'var(--text-300)', padding:'4px 0'}}>
                        Job <span className="mono">{jobs.map(j => j.code).join(', ')}</span> belum punya versi tersimpan.
                      </div>
                    ) : (
                      <div style={{display:'flex', flexDirection:'column', gap:7}}>
                        {versions.map(v => {
                          const st = VERSION_STATUS[v.status] || VERSION_STATUS.success
                          const job = jobs.find(j => j.code === v.jobId)
                          return (
                            <div key={v.id} style={{display:'flex', alignItems:'center', gap:9, padding:'8px 11px',
                              background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:'var(--radius)'}}>
                              <span className={`badge ${st.badge}`} style={{fontSize:9.5, flexShrink:0}}>{st.label}</span>
                              <div style={{flex:1, minWidth:0}}>
                                <div style={{fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-100)'}}>{v.ts}</div>
                                {v.note && (
                                  <div style={{fontSize:10.5, lineHeight:1.5, marginTop:2,
                                    color: v.status==='failed' ? 'var(--down)' : 'var(--text-300)'}}>{v.note}</div>
                                )}
                              </div>
                              <span style={{fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)', flexShrink:0}}>{v.size}</span>
                              {v.content ? (
                                <button className="btn btn-sm-ghost" title="Unduh hasil backup ini (.cfg)"
                                  onClick={() => downloadConfig({ ...job, asset: detail.id }, v)}
                                  style={{padding:'2px 6px', flexShrink:0}}><Download size={12}/></button>
                              ) : <span style={{width:24, flexShrink:0}}/>}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* Riwayat perubahan data aset */}
                  <div>
                    <div style={{display:'flex', alignItems:'center', gap:7, marginBottom:10}}>
                      <RotateCcw size={13} style={{color:'var(--text-300)'}}/>
                      <span style={{fontSize:11, fontFamily:'var(--font-mono)', letterSpacing:'.06em',
                        textTransform:'uppercase', color:'var(--text-300)'}}>Riwayat Perubahan Aset</span>
                      <span style={{flex:1, height:1, background:'var(--border-dim)'}}/>
                    </div>
                    {history.length === 0 ? (
                      <div style={{fontSize:12, color:'var(--text-300)', padding:'4px 0'}}>
                        Belum ada perubahan tercatat untuk aset ini.
                      </div>
                    ) : (
                      <div style={{display:'flex', flexDirection:'column', gap:10}}>
                        {history.map((h,i) => (
                          <div key={h.id || i} style={{display:'flex', gap:12, paddingBottom:10, borderBottom:'1px solid var(--border-dim)'}}>
                            <div style={{width:4, background:'var(--cyan-dim)', borderRadius:2, flexShrink:0}}/>
                            <div style={{flex:1}}>
                              <div style={{fontSize:12.5, color:'var(--text-100)', marginBottom:3}}>{h.detail || h.action}</div>
                              <div style={{display:'flex', gap:12, fontSize:11, color:'var(--text-300)'}}>
                                <span className="mono">{String(h.ts).slice(0,16).replace('T',' ')}</span>
                                <span>oleh {h.actor_user || 'system'}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>)
              })()}
            </div>
          </div>
        </>)}
    </div>)
}

function Field({ label, children }) {
  const id = useId()
  return (<label htmlFor={id} style={{display:'flex', flexDirection:'column', gap:6}}>
      <span style={{fontSize:12, color:'var(--text-300)'}}>{label}</span>
      {cloneElement(children, { id })}
    </label>)
}

function VendorHint({ type, vendor }) {
  const lvl = supportOf(type, vendor)
  if (!lvl) return null
  const m = SUPPORT[lvl]
  return (
    <div style={{fontSize:10.5, color:'var(--text-300)', marginTop:-8, display:'flex', alignItems:'center', gap:6}}>
      <span style={{width:7, height:7, borderRadius:'50%', background:m.tone, flexShrink:0}}/>
      {vendor}: <b style={{color:'var(--text-200)'}}>{m.label}</b>
      {lvl === 'api' && <span>— pemantauan penuh butuh kanal vendor, bukan SNMP saja.</span>}
      {lvl === 'full' && <span>— termasuk config backup otomatis.</span>}
    </div>
  )
}


function InfoRow({ label, val, mono }) {
  return (<div style={{display:'flex', justifyContent:'space-between', alignItems:'center', padding:'9px 0', borderBottom:'1px solid var(--border-dim)', gap:12}}>
      <span style={{fontSize:12, color:'var(--text-300)', flexShrink:0}}>{label}</span>
      <span style={{fontFamily: mono?'var(--font-mono)':'var(--font-body)', fontSize:12.5, color:'var(--text-100)', textAlign:'right'}}>{val}</span>
    </div>)
}

// Satu kartu per endpoint pada detail Application. Isinya persis field yang
// diisi di form; "Sehat bila" dirangkai dari field itu, bukan aturan tetap.
function AppEndpointCard({ ep, i, total, web }) {
  const db = ep.kind === 'db' || !web
  const timeout = ep.timeout ? `${ep.timeout} detik` : '—'
  const heads = db ? [] : headerNames(ep.headers)
  const sehat = db
    ? `port ${ep.port || '—'} menerima koneksi ${ep.protocol || 'TCP'}${ep.timeout ? ` dalam ${ep.timeout} detik` : ''}`
    // Dirangkai sebagai JSX supaya teks `contains` bisa bergaya mono tanpa
    // kutip bertumpuk saat isinya sendiri mengandung tanda kutip.
    : (<>status {ep.expect_status || '—'}
        {ep.contains ? <> dan response memuat <span className="mono">{ep.contains}</span></> : null}
        {ep.timeout ? ` dalam ${ep.timeout} detik` : ''}</>)
  return (<div style={{border:'1px solid var(--border-dim)', borderRadius:'var(--radius)', padding:'2px 10px 6px', margin:'8px 0'}}>
      <div style={{fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', textTransform:'uppercase',
                   letterSpacing:'.06em', padding:'8px 0 2px'}}>
        Endpoint {total > 1 ? `#${i + 1}` : ''} · {db ? (ep.protocol || 'TCP') : (ep.method || 'GET')}
      </div>
      {db ? (<>
        <InfoRow label="Host : Port" val={`${ep.host || '—'}:${ep.port || '—'}`} mono/>
        <InfoRow label="Protokol" val={ep.protocol || 'TCP'}/>
        <InfoRow label="Timeout" val={timeout}/>
      </>) : (<>
        <InfoRow label="URL" val={ep.url || '—'} mono/>
        <InfoRow label="Method" val={ep.method || 'GET'} mono/>
        <InfoRow label="Status diharapkan" val={ep.expect_status || '—'} mono/>
        <InfoRow label="Timeout" val={timeout}/>
        <InfoRow label="Follow redirects" val={ep.follow_redirects ? 'Ya' : 'Tidak'}/>
        <InfoRow label="Response harus memuat" val={ep.contains
          ? <span className="mono">{ep.contains}</span> : '— tidak diperiksa'}/>
        <InfoRow label="Request headers" val={heads.length
          ? <span className="mono" style={{fontSize:11}}>{heads.join(', ')}</span> : '— tidak ada'}/>
        {/* Nilainya tidak pernah ditampilkan; yang dilaporkan hanya ada/tidak. */}
        <InfoRow label="Authentication token" val={ep.auth_token ? 'Ada — nilai disembunyikan' : '— tidak dipakai'}/>
      </>)}
      <InfoRow label="Sehat bila" val={sehat}/>
    </div>)
}

function MetricBarDetail({ label, val, unit }) {
  const color = val >= 90 ? 'var(--down)' : val >= 75 ? 'var(--warn)' : val < 5 ? 'rgba(255,184,0,.6)' : 'var(--cyan)'
  return (<div style={{marginBottom:14}}>
      <div style={{display:'flex', justifyContent:'space-between', marginBottom:6, fontSize:12}}>
        <span style={{color:'var(--text-300)'}}>{label}</span>
        <span className="mono" style={{color, fontWeight:600}}>{val}{unit}</span>
      </div>
      <div style={{height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden'}}>
        <div style={{height:'100%', width:`${val}%`, background:color, borderRadius:3, transition:'width .5s ease'}}/>
      </div>
    </div>)
}
