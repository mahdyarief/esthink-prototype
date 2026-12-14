import { useState, useEffect, useMemo } from 'react'
import {
  X, RefreshCw, ZoomIn, ZoomOut, Maximize, Info, Filter,
  Cloud, Check, Ban, AlertTriangle, Star, RotateCcw, Unplug, ChevronRight,
} from 'lucide-react'
import { getSeries, Assets } from '../lib/api'
import { onActivateKey } from '../lib/a11y'
import { loadGroups, flattenTree, findByName, groupAndDescendantNames } from '../lib/groups'
import { loadIcons } from '../lib/topoIcons'
import {
  SIGNALS, MIN_CONFIDENCE, confidenceLabel, withDecisions, acceptedEdges,
  loadDecisions, decide, togglePrimary, loadRoots, setRoot, rootOf, suggestRoot,
} from '../lib/wanEdge'
import RootParentTab from '../components/RootParentTab'

const statusColor = { up:'#14B8A6', warn:'#F59E0B', down:'#DC2626', unknown:'#64748B' }
// Non-color status cue (WCAG 1.4.1) — distinct symbol per status.
const statusSym   = { up:'✓', warn:'!', down:'✕', unknown:'?' }
const statusName  = { up:'UP', warn:'WARN', down:'DOWN', unknown:'UNKNOWN' }
const edgeColor   = { up:'#CBD5E1', warn:'rgba(245,158,11,.55)', down:'rgba(220,38,38,.45)' }

function nodePos(nodes, id) { return nodes.find(n => n.id === id) }

const isApp = (n) => n.type === 'app'
// Unmanaged = hanya MAC yang terbaca dari FDB switch; tidak dipantau.
const isUnmanaged = (n) => n.managed === false
// Label manusiawi untuk perangkat unmanaged — tanpa awalan "unmanaged:mac:".
const shortMac = (mac = '') => mac.split(':').slice(-3).join(':')
const displayName = (n) => !isUnmanaged(n) ? n.label
  : n.hostname || `${n.vendor || 'Perangkat'} · ${n.ip || shortMac(n.mac)}`

function NodeShape({ type, status, size=28 }) {
  const c = statusColor[status] || statusColor.unknown
  if (type === 'cloud') return (
    <ellipse cx={0} cy={0} rx={size} ry={size*0.6} fill="#FFFFFF" stroke={c} strokeWidth={1.5}/>
  )
  if (type === 'fw') return (
    <polygon points={`0,${-size} ${size*.8},${size*.5} ${-size*.8},${size*.5}`}
      fill="#FFFFFF" stroke={c} strokeWidth={1.5}/>
  )
  if (type === 'server') return (
    <rect x={-size*.8} y={-size*.55} width={size*1.6} height={size*1.1}
      rx={3} fill="#FFFFFF" stroke={c} strokeWidth={1.5}/>
  )
  if (type === 'router') return (
    <g>
      {/* 4 garis keluar */}
      <line x1={0} y1={-size*0.7} x2={0} y2={-size}     stroke={c} strokeWidth={1.5}/>
      <line x1={0} y1={size*0.7}  x2={0} y2={size}      stroke={c} strokeWidth={1.5}/>
      <line x1={-size*0.7} y1={0} x2={-size} y2={0}     stroke={c} strokeWidth={1.5}/>
      <line x1={size*0.7} y1={0}  x2={size} y2={0}      stroke={c} strokeWidth={1.5}/>
      <circle cx={0} cy={0} r={size*0.7} fill="#FFFFFF" stroke={c} strokeWidth={1.5}/>
    </g>
  )
  if (type === 'ap') return (
    <g>
      {/* gelombang sinyal */}
      <path d={`M ${-size*0.45},${size*0.15} A ${size*0.55},${size*0.55} 0 0 1 ${size*0.45},${size*0.15}`} fill="none" stroke={c} strokeWidth={1.5} opacity={0.9}/>
      <path d={`M ${-size*0.72},${-size*0.18} A ${size*0.85},${size*0.85} 0 0 1 ${size*0.72},${-size*0.18}`} fill="none" stroke={c} strokeWidth={1.5} opacity={0.7}/>
      <path d={`M ${-size},${-size*0.5} A ${size*1.2},${size*1.2} 0 0 1 ${size},${-size*0.5}`} fill="none" stroke={c} strokeWidth={1.5} opacity={0.5}/>
      <circle cx={0} cy={size*0.42} r={3.2} fill={c}/>
    </g>
  )
  if (type === 'ups') return (
    <g>
      <rect x={-size*.8} y={-size*.55} width={size*1.6} height={size*1.1} rx={3} fill="#FFFFFF" stroke={c} strokeWidth={1.5}/>
      {/* ikon petir */}
      <path d={`M ${size*0.12},${-size*0.34} L ${-size*0.16},${size*0.04} L ${size*0.01},${size*0.04} L ${-size*0.12},${size*0.38} L ${size*0.22},${-size*0.06} L ${size*0.03},${-size*0.06} Z`}
        fill={c} stroke="none"/>
    </g>
  )
  // switch (default)
  return (
    <rect x={-size} y={-size*.55} width={size*2} height={size*1.1}
      rx={4} fill="#FFFFFF" stroke={c} strokeWidth={1.5}/>
  )
}

// Format Mbps → "900M" / "1G" / "2.5G".
const fmtBw = (m) => m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? 1 : 0)}G` : `${Math.round(m)}M`

function EdgeLabel({ nodes, from, to, util, latency, lat, bw, bandwidth, capacity, status: es }) {
  const a = nodePos(nodes, from), b = nodePos(nodes, to)
  if (!a || !b) return null
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
  const col = es === 'down' ? statusColor.down : es === 'warn' ? statusColor.warn : (util > 70 ? statusColor.warn : '#334155')
  const ms = latency ?? lat ?? null
  const msCol = ms == null ? '#64748B' : ms > 100 ? '#DC2626' : ms > 50 ? '#F59E0B' : '#64748B'
  // Kapasitas link (Mbps) dari data; default 1 Gbps bila belum ada. Usage = util% × kapasitas.
  const cap  = Number(bw ?? bandwidth ?? capacity ?? 1000)
  const used = Math.round((Number(util) || 0) / 100 * cap)
  const bwLabel = `${fmtBw(used)}/${fmtBw(cap)}`
  return (
    <g>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y}
        stroke={edgeColor[es] || edgeColor.up}
        strokeWidth={es === 'down' ? 1 : util > 70 ? 2.5 : 1.5}
        strokeDasharray={es === 'down' ? '6,4' : 'none'}/>
      {es !== 'down' && (
        <g transform={`translate(${mx},${my})`}>
          {/* Bandwidth usage: terpakai / kapasitas */}
          <rect x={-24} y={-9} width={48} height={16} rx={3} fill="#FFFFFF" stroke={edgeColor[es]}/>
          <text textAnchor="middle" dy={4.5} style={{fontSize:8, fill:col, fontWeight:600, fontFamily:'IBM Plex Mono'}}>
            {bwLabel}
          </text>
          {ms != null && (
            <text x={28} dy={4.5} textAnchor="start" style={{fontSize:8, fill:msCol, fontFamily:'IBM Plex Mono'}}>
              {ms}ms
            </text>
          )}
        </g>
      )}
    </g>
  )
}

export default function NetworkTopology({ tenantId, role, user }) {
  const [NODES, setNODES] = useState([])
  const [EDGES, setEDGES] = useState([])
  const [selected, setSelected] = useState(null)
  const [activeTab, setActiveTab] = useState('overview')
  const [groupFilter, setGroupFilter] = useState('all')
  const [groups, setGroups] = useState([])   // hierarki grup dari Grouping Setting
  const [deviceIcons, setDeviceIcons] = useState({})  // ikon PNG kustom per tipe
  const [wanRows, setWanRows] = useState([])          // interface WAN dari probe agent
  const [wanDec, setWanDec]   = useState({})          // keputusan user per interface
  const [wanWhy, setWanWhy] = useState(false)         // buka bukti saran
  const [assets, setAssets] = useState([])           // untuk memetakan node -> site
  const [siteSel, setSiteSel] = useState('')         // lingkup utama halaman
  const [roots, setRoots] = useState({})             // root device per site
  const [pageTab, setPageTab] = useState('map')      // 'map' | 'root'
  const [expanded, setExpanded] = useState(() => new Set())  // kelompok unmanaged yang dibuka (id switch)

  useEffect(() => {
    if (!tenantId) return
    getSeries(tenantId, 'topo.nodes').then(setNODES).catch(() => {})
    getSeries(tenantId, 'topo.links').then(setEDGES).catch(() => {})
    getSeries(tenantId, 'cap.wan').then(r => setWanRows(r ?? [])).catch(() => {})
    Assets.list(tenantId).then(r => setAssets(r ?? [])).catch(() => {})
  }, [tenantId])

  // Muat hierarki grup (dikelola di Settings ▸ Grouping Setting) + ikon kustom.
  useEffect(() => {
    setGroups(loadGroups(tenantId))
    setDeviceIcons(loadIcons(tenantId))
    setWanDec(loadDecisions(tenantId))
    setRoots(loadRoots(tenantId))
    setGroupFilter('all')
  }, [tenantId])

  // Opsi dropdown = grup hierarki (indentasi) + grup dari data node yang belum dikelola.
  const managedRows  = flattenTree(groups)
  const managedNames = new Set(groups.map(g => g.name))
  const dataOnlyGroups = [...new Set(NODES.map(n => n.group).filter(Boolean))].filter(n => !managedNames.has(n))

  // Pembatasan akses: company_user hanya melihat grup miliknya + turunannya.
  const scopeGroup = role === 'company_user' ? (user?.group || null) : null
  const scopeNames = (() => {
    if (!scopeGroup) return null
    const g = findByName(groups, scopeGroup)
    return new Set(g ? groupAndDescendantNames(groups, g.id) : [scopeGroup])
  })()

  // Memilih grup induk mencakup dirinya + semua turunannya.
  const filterNames = (() => {
    if (groupFilter === 'all') return null
    const g = findByName(groups, groupFilter)
    return new Set(g ? groupAndDescendantNames(groups, g.id) : [groupFilter])
  })()
  const inScope = (n) => !scopeNames || scopeNames.has(n.group)
  // Site setiap node diturunkan lewat nama perangkat -> Asset Registry. Node
  // topologi belum punya kolom site sendiri; begitu punya, cukup tukar peta ini.
  // Site node dibaca dari hasil discovery (`node.site`). Pencocokan nama aset
  // hanya jaring pengaman untuk data lama yang belum membawa kolom itu.
  const siteOfLabel = useMemo(() => {
    const byAsset = Object.fromEntries(assets.map(a => [a.name, a.site]))
    NODES.forEach(n => { if (n.site) byAsset[n.label] = n.site })
    return byAsset
  }, [assets, NODES])

  // Site yang punya topologi. Site yang hanya punya aset tapi belum punya node
  // tetap ditawarkan — kekosongannya harus terlihat, bukan disembunyikan.
  const siteOpts = useMemo(() => {
    const dariNode = NODES.map(n => siteOfLabel[n.label]).filter(Boolean)
    const dariWan = wanRows.map(r => r.site)
    return [...new Set([...dariNode, ...dariWan])].sort()
  }, [NODES, siteOfLabel, wanRows])

  useEffect(() => {
    if (!siteOpts.length) return
    setSiteSel(v => (v && siteOpts.includes(v) ? v : siteOpts[0]))
  }, [siteOpts])

  // Node yang belum terpetakan ke site TIDAK ikut tampil di site mana pun —
  // kalau ikut, SRV-APP-01 akan terbaca sebagai perangkat Surabaya saat site
  // Surabaya dipilih. Jumlahnya tetap dilaporkan di baris status supaya tidak
  // hilang tanpa jejak.
  // Aplikasi bukan perangkat jaringan — tidak pernah masuk topologi.
  const siteNodesAll = NODES.filter(n =>
    !isApp(n) && inScope(n) && (!filterNames || filterNames.has(n.group))
    && (!siteSel || siteOfLabel[n.label] === siteSel))
  // Perangkat unmanaged (hanya MAC dari FDB) dipisah dari perangkat yang dipantau.
  const unmanaged = siteNodesAll.filter(isUnmanaged)
  const baseNodes = siteNodesAll.filter(n => !isUnmanaged(n))
  const nodeTanpaSite = useMemo(
    () => NODES.filter(n => !siteOfLabel[n.label]).map(n => n.label), [NODES, siteOfLabel])

  // ── Tepi WAN ────────────────────────────────────────────────────────────
  // Kandidat = interface WAN dari probe agent + keputusan user. Keyakinan dan
  // buktinya dihitung di lib/wanEdge.js supaya panel, peta, dan nanti Capacity
  // memakai satu sumber.
  const wanCand = useMemo(() => withDecisions(wanRows, wanDec), [wanRows, wanDec])
  const wanAktif = useMemo(() => acceptedEdges(wanCand), [wanCand])

  // Tepi WAN site ini. Root site = perangkat yang memegang tepi WAN itu —
  // satu konsep, bukan dua tanda berbeda yang bisa saling bertentangan.
  const wanSite = useMemo(() => wanCand.filter(r => r.site === siteSel), [wanCand, siteSel])
  const wanSiteAktif = useMemo(() => wanSite.filter(r => r.status === 'accepted' || r.status === 'review'), [wanSite])
  const wanSiteSaran = useMemo(() => wanSite.filter(r => r.status === 'suggested'), [wanSite])
  // Root site dibaca dari penetapannya sendiri, BUKAN dari siapa yang memegang
  // tepi WAN — uplink backup bisa duduk di perangkat lain.
  const rootSite = useMemo(() => rootOf(roots, siteSel), [roots, siteSel])
  // Root disimpan sebagai LABEL perangkat, bukan kode aset: tetangga sisi ISP
  // tidak punya kode aset sama sekali.
  const rootLabel = rootSite ? rootSite.asset : null
  const rootBelumTerdaftar = useMemo(
    () => Boolean(rootLabel) && !assets.some(a => a.name === rootLabel), [rootLabel, assets])
  const rootSaran = useMemo(() => suggestRoot(wanRows, siteSel), [wanRows, siteSel])
  const rootSaranAsset = useMemo(
    () => (rootSaran ? { code: rootSaran.device } : null), [rootSaran])

  // Kandidat root = SELURUH node hasil penemuan LLDP di site ini, termasuk
  // tetangga yang belum terdaftar sebagai aset. Perangkat sisi ISP memang tidak
  // akan pernah ada di Asset Registry, jadi daftar aset bukan sumber yang benar.
  const nodeSite = useMemo(
    () => NODES.filter(n => siteOfLabel[n.label] === siteSel), [NODES, siteOfLabel, siteSel])

  // Aset site ini yang belum terlihat LLDP — supaya site yang discovery-nya
  // belum jalan tetap bisa ditetapkan root-nya, dan celahnya kelihatan.
  const asetBelumTerlihat = useMemo(() => {
    const terlihat = new Set(nodeSite.map(n => n.label))
    return assets.filter(a => a.site === siteSel && !terlihat.has(a.name))
  }, [assets, siteSel, nodeSite])

  // Perangkat lapis 3 lebih dulu: yang jadi root parent praktis selalu router
  // atau firewall. Switch akses, server, dan UPS tetap bisa dipilih, hanya tidak
  // ditawarkan lebih dulu.
  const L3 = { router: 0, fw: 1, cloud: 2 }
  const urutL3 = (a, b) => (L3[a.type] ?? 9) - (L3[b.type] ?? 9) || a.label.localeCompare(b.label)

  const kandidat = useMemo(() => {
    const saran = nodeSite.filter(n => rootSaran && n.label === rootSaran.device)
    const kita = nodeSite.filter(n => n.registered !== false && !saran.includes(n)).sort(urutL3)
    const luar = nodeSite.filter(n => n.registered === false && !saran.includes(n)).sort(urutL3)
    return { saran, kita, luar }
  }, [nodeSite, rootSaran])

  const ifaceSel = useMemo(
    () => (selected ? wanSite.filter(r => r.device === (NODES.find(n => n.id === selected) || {}).label) : [])
      .sort((a, b) => b.conf - a.conf),
    [selected, wanSite, NODES])

  // Cloud per provider, hanya dari tepi WAN yang diterima DI SITE INI.
  const { wanNodes, wanEdges } = useMemo(() => {
    const byLabel = Object.fromEntries(NODES.map(n => [n.label, n]))
    const dipakai = wanSiteAktif.filter(r => byLabel[r.device])
    const providers = [...new Set(dipakai.map(r => r.provider || 'ISP'))]
    const step = 880 / (providers.length + 1)
    const nodes = providers.map((p, i) => ({
      id: `wan-${p}`, label: p, type: 'cloud', status: 'up', ip: '—', uptime: '—',
      vendor: 'ISP', cpu: null, mem: null, x: Math.round(step * (i + 1)), y: 52,
      group: byLabel[dipakai.find(r => (r.provider || 'ISP') === p).device]?.group, _wan: true,
    }))
    const edges = dipakai.map(r => ({
      from: `wan-${r.provider || 'ISP'}`, to: byLabel[r.device].id,
      util: r.util ?? 0, status: r.status === 'review' ? 'warn' : 'up', bw: r.capacity,
    }))
    return { wanNodes: nodes, wanEdges: edges }
  }, [NODES, wanSiteAktif])

  const putuskan = (row, keputusan) => setWanDec(decide(tenantId, row, keputusan, user))
  const tetapkanRoot = (assetCode, source = 'manual') =>
    setRoots(setRoot(tenantId, siteSel, assetCode, user, source))
  const utama = (row) => setWanDec(togglePrimary(tenantId, row, user))

  // Tab Root Parent: daftar site = site yang punya node discovery atau aset.
  const rootSites = useMemo(
    () => [...new Set([...siteOpts, ...assets.map(a => a.site).filter(Boolean)])].sort(),
    [siteOpts, assets])
  const nodesOfSite = useMemo(() => {
    const cache = {}
    // Ikut pembatasan grup company_user, sama seperti peta.
    // Unmanaged & aplikasi tidak bisa jadi root parent.
    return (site) => (cache[site] ??= NODES.filter(n =>
      inScope(n) && !isApp(n) && !isUnmanaged(n) && siteOfLabel[n.label] === site))
  }, [NODES, siteOfLabel, scopeGroup, groups])
  const simpanRoot = (site, label, source) => setRoots(setRoot(tenantId, site, label, user, source))
  const lihatDiPeta = (site, label) => {
    setPageTab('map')
    if (siteOpts.includes(site)) setSiteSel(site)
    setGroupFilter('all')
    setSelected(NODES.find(n => n.label === label)?.id ?? null)
  }

  // Cloud ISP ikut aturan filter grup yang sama dengan perangkatnya.
  const wanVisible = wanNodes.filter(n => (!scopeNames || scopeNames.has(n.group)) && (!filterNames || filterNames.has(n.group)))

  // Perangkat terdaftar tanpa link sama sekali tidak disebar di kanvas — terlihat
  // seperti bagian dari topologi padahal belum. Dikumpulkan di baki "Belum terhubung".
  const linked = new Set([...EDGES, ...wanEdges].flatMap(e => [e.from, e.to]))
  unmanaged.forEach(u => linked.add(u.seen_on))
  const isolated = baseNodes.filter(n => !linked.has(n.id))
  const mapNodes = baseNodes.filter(n => linked.has(n.id))
  const mapIds = new Set(mapNodes.map(n => n.id))

  // Unmanaged dikelompokkan per switch tempat MAC-nya terlihat. Tertutup =
  // satu node kelompok; terbuka = tiap perangkat di baris bawah switch.
  const { umNodes, umEdges, canvasH } = useMemo(() => {
    const byParent = {}
    unmanaged.filter(u => mapIds.has(u.seen_on)).forEach(u => { (byParent[u.seen_on] ||= []).push(u) })
    const nodes = [], edges = []
    let maxY = 500
    Object.entries(byParent).forEach(([pid, items]) => {
      const p = mapNodes.find(n => n.id === pid)
      // Satu perangkat saja tidak perlu dikelompokkan — tampil langsung.
      if (items.length === 1) {
        nodes.push({ ...items[0], x: p.x, y: p.y + 80, _solo: true })
        edges.push({ from: pid, to: items[0].id })
        maxY = Math.max(maxY, p.y + 145)
        return
      }
      if (!expanded.has(pid)) {
        const id = `cl-${pid}`
        nodes.push({ id, _cluster: true, parent: pid, items, x: p.x, y: p.y + 95 })
        edges.push({ from: pid, to: id })
        maxY = Math.max(maxY, p.y + 150)
        return
      }
      const perRow = 8, gap = 92
      items.forEach((u, i) => {
        const row = Math.floor(i / perRow), col = i % perRow
        const nRow = Math.min(perRow, items.length - row * perRow)
        const x = Math.min(840 - (nRow - 1) * gap, Math.max(45, p.x - ((nRow - 1) * gap) / 2)) + col * gap
        const y = p.y + 115 + row * 90
        nodes.push({ ...u, x, y })
        edges.push({ from: pid, to: u.id })
        maxY = Math.max(maxY, y + 60)
      })
    })
    return { umNodes: nodes, umEdges: edges, canvasH: maxY }
  }, [unmanaged, mapNodes, mapIds, expanded])

  const visibleNodes = [...mapNodes, ...wanVisible]
  const visibleIds = new Set(visibleNodes.map(n => n.id))
  const visibleEdges = [...EDGES, ...wanEdges].filter(e => visibleIds.has(e.from) && visibleIds.has(e.to))
  const allDrawn = [...visibleNodes, ...umNodes]

  const toggleCluster = (pid) => setExpanded(s => { const n = new Set(s); n.has(pid) ? n.delete(pid) : n.add(pid); return n })
  const pilih = (id) => {
    // Memilih perangkat unmanaged dari daftar kelompok ikut membuka kelompoknya.
    const u = unmanaged.find(x => x.id === id)
    if (u && !expanded.has(u.seen_on)) toggleCluster(u.seen_on)
    setSelected(id); setActiveTab('overview')
  }

  const sel = selected ? (umNodes.find(n => n.id === selected) || NODES.find(n => n.id === selected)) : null
  const selKind = !sel ? null : sel._cluster ? 'cluster' : isUnmanaged(sel) ? 'unmanaged' : isolated.some(n => n.id === sel.id) ? 'isolated' : 'device'

  // Ringkasan hanya menghitung perangkat yang DIPANTAU.
  const dipantau = baseNodes.filter(n => n.registered !== false)
  const hitung = (s) => dipantau.filter(n => n.status === s).length

  return (
    <div>
      <div className="page-hdr" style={{display:'flex', alignItems:'flex-end', justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Network Topology{pageTab === 'map' && siteSel ? ` — ${siteSel}` : ''}</h1>
          <div className="page-sub">Peta koneksi antar perangkat jaringan secara real-time — penemuan otomatis (LLDP/CDP)</div>
        </div>
        {pageTab === 'map' && (
        <div style={{display:'flex', gap:8, alignItems:'center'}}>
          {/* Site = lingkup utama halaman. Satu peta satu site; grup turun jadi
              filter sekunder di dalam site itu. */}
          <select className="select w-full" aria-label="Pilih site" value={siteSel} onChange={e => { setSiteSel(e.target.value); setSelected(null); setExpanded(new Set()) }}
            style={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'6px 10px',fontSize:12,color:'var(--text-100)',cursor:'pointer',fontWeight:600}}>
            {siteOpts.map(x => <option key={x} value={x}>{x}</option>)}
          </select>
          {!scopeGroup && (
          <select className="select w-full" aria-label="Filter grup" value={groupFilter} onChange={e=>setGroupFilter(e.target.value)}
            style={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'6px 10px',fontSize:12,color:'var(--text-100)',cursor:'pointer'}}>
            <option value="all">Semua Grup</option>
            {managedRows.map(g => <option key={g.id} value={g.name}>{`${'  '.repeat(g.depth)}${g.name}`}</option>)}
            {dataOnlyGroups.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          )}
          <button className="btn btn-sm-outline"><RefreshCw size={13}/> Refresh</button>
          <button className="btn btn-sm-outline"><Maximize size={13}/> Fullscreen</button>
        </div>
        )}
      </div>

      <div className="so-tabs" role="tablist" style={{padding:0, marginBottom:16}}>
        {[['map','Topologi'],['root','Root Parent per Site']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={pageTab === k} onClick={() => setPageTab(k)}
            className={`so-tab${pageTab === k ? ' active' : ''}`}
            style={{background:'none', border:'none', borderBottom:`2px solid ${pageTab === k ? 'var(--cyan)' : 'transparent'}`, fontWeight: pageTab === k ? 600 : 400}}>
            {l}
            {k === 'root' && rootSites.some(s => !roots[s] && nodesOfSite(s).length) && (
              <span className="badge badge-warn" style={{fontSize:8.5, marginLeft:6}}>
                {rootSites.filter(s => !roots[s] && nodesOfSite(s).length).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {pageTab === 'root' ? (
        <RootParentTab sites={rootSites} nodesOf={nodesOfSite} roots={roots} wanRows={wanRows}
          assets={assets} onSave={simpanRoot} onViewMap={lihatDiPeta}/>
      ) : (<>

      {/* Legend */}
      <div style={{display:'flex', gap:18, marginBottom:14, flexWrap:'wrap'}}>
        {Object.entries(statusColor).map(([s,c]) => (
          <div key={s} style={{display:'flex', alignItems:'center', gap:6, fontSize:11.5}}>
            <div style={{width:13,height:13,borderRadius:'50%',background:c,display:'flex',alignItems:'center',justifyContent:'center',fontSize:8,fontWeight:800,color:'#0A0E16'}}>{statusSym[s]}</div>
            <span style={{color:'var(--text-300)', textTransform:'capitalize'}}>{statusName[s] || s}</span>
          </div>
        ))}
        <div style={{display:'flex', alignItems:'center', gap:6, fontSize:11.5, marginLeft:8}}>
          <div style={{width:20,height:2,background:'rgba(245,158,11,.55)'}}/>
          <span style={{color:'var(--text-300)'}}>{'> 70% bandwidth'}</span>
        </div>
        <div style={{display:'flex', alignItems:'center', gap:6, fontSize:11.5}}>
          <div style={{width:20,height:2,background:'rgba(220,38,38,.45)', borderTop:'2px dashed rgba(220,38,38,.45)'}}/>
          <span style={{color:'var(--text-300)'}}>Link Down</span>
        </div>
        <div style={{display:'flex', alignItems:'center', gap:6, fontSize:11.5}}>
          <div style={{width:13,height:13,borderRadius:'50%',border:'1.2px solid #1E3ABA',background:'#FFF',
                       display:'flex',alignItems:'center',justifyContent:'center',fontSize:8,fontWeight:800,color:'#1E3ABA'}}>R</div>
          <span style={{color:'var(--text-300)'}}>Root parent</span>
        </div>
        <div style={{display:'flex', alignItems:'center', gap:6, fontSize:11.5}}>
          <div style={{width:13,height:13,borderRadius:'50%',border:'1.2px dashed #94A3B8',background:'#F8FAFC'}}/>
          <span style={{color:'var(--text-300)'}}>Tidak dipantau (belum terdaftar)</span>
        </div>
      </div>

      <div style={{display:'flex', gap:14}}>
        {/* SVG Canvas */}
        <div className="card p-[15px] gap-0" style={{flex:1, padding:0, overflow:'hidden', background:'var(--bg-surface)'}}>
          <svg viewBox={`0 0 880 ${canvasH}`} style={{width:'100%', height:'auto', display:'block', cursor:'default'}}>
            {/* Grid */}
            <defs>
              <pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse">
                <path d="M 44 0 L 0 0 0 44" fill="none" stroke="rgba(100,116,139,0.06)" strokeWidth="1"/>
              </pattern>
            </defs>
            <rect width="880" height={canvasH} fill="url(#grid)"/>

            {/* Edges */}
            {visibleEdges.map((e,i) => <EdgeLabel key={i} nodes={visibleNodes} {...e}/>)}
            {/* Link ke perangkat unmanaged: tipis, putus-putus, tanpa label —
                tidak ada data interface untuk ditampilkan. */}
            {umEdges.map(e => {
              const a = nodePos(allDrawn, e.from), b = nodePos(allDrawn, e.to)
              return a && b ? <line key={e.to} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#CBD5E1" strokeWidth={1} strokeDasharray="3,3"/> : null
            })}

            {/* Site tanpa node harus mengatakannya — kanvas kosong tanpa
                keterangan terbaca sebagai gagal memuat. */}
            {mapNodes.length === 0 && (
              <g>
                <text x={440} y={230} textAnchor="middle"
                  style={{fontSize:13,fill:'#64748B',fontFamily:'IBM Plex Mono'}}>
                  Belum ada topologi untuk {siteSel || 'site ini'}
                </text>
                <text x={440} y={252} textAnchor="middle"
                  style={{fontSize:10.5,fill:'#94A3B8'}}>
                  Penemuan LLDP/CDP belum melaporkan perangkat di site ini
                </text>
              </g>
            )}

            {/* Nodes */}
            {visibleNodes.map(n => (
              <g key={n.id} transform={`translate(${n.x},${n.y})`}
                onClick={() => pilih(n.id)}
                onKeyDown={onActivateKey(() => pilih(n.id))}
                tabIndex={0} role="button"
                aria-label={`${n.label}, status ${statusName[n.status] || n.status}`}
                style={{cursor:'pointer'}}>
                {deviceIcons[n.type] ? (
                  (() => { const sz = n.type==='cloud'?34:22; return (
                    <image href={deviceIcons[n.type]} x={-sz} y={-sz} width={sz*2} height={sz*2}
                      preserveAspectRatio="xMidYMid meet" style={{pointerEvents:'none'}}/>
                  )})()
                ) : (
                  <NodeShape type={n.type} status={n.status} size={n.type==='cloud'?34:22}/>
                )}
                {/* Status dot + non-color symbol (WCAG 1.4.1) */}
                <circle cx={n.type==='cloud'?30:18} cy={n.type==='cloud'?-14:-16}
                  r={4.5} fill={statusColor[n.status]}
                  style={n.status==='down'?{filter:'drop-shadow(0 0 4px rgba(220,38,38,.8))'}:{}}/>
                <text x={n.type==='cloud'?30:18} y={n.type==='cloud'?-14:-16}
                  textAnchor="middle" dominantBaseline="central"
                  style={{fontSize:6, fontWeight:800, fill:'#0A0E16', fontFamily:'sans-serif', pointerEvents:'none'}}>
                  {statusSym[n.status]}
                </text>
                {/* Label */}
                <text textAnchor="middle" y={n.type==='cloud'?28:32}
                  style={{fontSize:9.5, fill: selected===n.id ? '#1E3ABA' : '#64748B', fontFamily:'IBM Plex Mono', fontWeight: selected===n.id?600:400}}>
                  {n.label}
                </text>
                {/* Tipe device (kecil, text-300) */}
                <text textAnchor="middle" y={n.type==='cloud'?38:42}
                  style={{fontSize:7.5, fill:'#64748B', fontFamily:'IBM Plex Mono', textTransform:'uppercase', letterSpacing:'0.05em'}}>
                  {n.type}
                </text>
                {n.cpu !== null && (
                  <text textAnchor="middle" y={n.type==='cloud'?50:53}
                    style={{fontSize:8.5, fill: n.cpu > 80 ? '#F59E0B' : '#64748B', fontFamily:'IBM Plex Mono'}}>
                    CPU {n.cpu}%
                  </text>
                )}
                {/* Node hasil LLDP yang belum terdaftar sebagai aset */}
                {n.registered === false && (
                  <text textAnchor="middle" y={n.type==='cloud'?62:64}
                    style={{fontSize:7,fill:'#F59E0B',fontFamily:'IBM Plex Mono'}}>
                    belum terdaftar
                  </text>
                )}
                {/* Penanda root site */}
                {rootLabel === n.label && (
                  <g transform="translate(-20,-20)">
                    <circle r={6.5} fill="#FFFFFF" stroke="#1E3ABA" strokeWidth={1.2}/>
                    <text textAnchor="middle" dominantBaseline="central"
                      style={{fontSize:7,fontWeight:800,fill:'#1E3ABA',fontFamily:'sans-serif',pointerEvents:'none'}}>R</text>
                  </g>
                )}
                {/* Selected ring */}
                {selected === n.id && (
                  <circle cx={0} cy={0} r={n.type==='cloud'?38:28}
                    fill="none" stroke="#1E3ABA" strokeWidth={1.5} strokeDasharray="4,3" opacity={0.6}/>
                )}
              </g>
            ))}

            {/* Perangkat unmanaged — kelompok tertutup atau tiap perangkat */}
            {umNodes.map(n => n._cluster ? (
              <g key={n.id} transform={`translate(${n.x},${n.y})`} role="button" tabIndex={0}
                aria-label={`${n.items.length} perangkat belum terdaftar, klik untuk detail`}
                onClick={() => pilih(n.id)} onKeyDown={onActivateKey(() => pilih(n.id))} style={{cursor:'pointer'}}>
                <rect x={-62} y={-15} width={124} height={30} rx={15} fill="#F8FAFC"
                  stroke={selected === n.id ? '#1E3ABA' : '#94A3B8'} strokeWidth={1.2} strokeDasharray="4,3"/>
                <text textAnchor="middle" dy={4} style={{fontSize:9.5,fill:'#475569',fontFamily:'IBM Plex Mono',fontWeight:600}}>
                  +{n.items.length} belum terdaftar
                </text>
              </g>
            ) : (
              <g key={n.id} transform={`translate(${n.x},${n.y})`} role="button" tabIndex={0}
                aria-label={`${displayName(n)}, tidak dipantau`}
                onClick={() => pilih(n.id)} onKeyDown={onActivateKey(() => pilih(n.id))} style={{cursor:'pointer'}}>
                <circle r={14} fill="#F8FAFC" stroke={selected === n.id ? '#1E3ABA' : '#94A3B8'} strokeWidth={1.2} strokeDasharray="3,2.5"/>
                <text textAnchor="middle" dy={3.5} style={{fontSize:9,fill:'#94A3B8',fontWeight:700}}>?</text>
                <text textAnchor="middle" y={26} style={{fontSize:8.5,fill: selected === n.id ? '#1E3ABA' : '#64748B',fontFamily:'IBM Plex Mono',fontWeight: selected === n.id ? 600 : 400}}>
                  {displayName(n).length > 20 ? displayName(n).slice(0, 19) + '…' : displayName(n)}
                </text>
                <text textAnchor="middle" y={36} style={{fontSize:7,fill:'#94A3B8',fontFamily:'IBM Plex Mono',letterSpacing:'0.05em'}}>
                  TIDAK DIPANTAU
                </text>
              </g>
            ))}
            {umNodes.some(n => !n._cluster && !n._solo) && [...new Set(umNodes.filter(n => !n._cluster && !n._solo).map(n => n.seen_on))].map(pid => {
              const p = mapNodes.find(x => x.id === pid)
              return (
                <g key={`ciut-${pid}`} transform={`translate(${p.x + 40},${p.y + 62})`} role="button" tabIndex={0}
                  onClick={() => toggleCluster(pid)} onKeyDown={onActivateKey(() => toggleCluster(pid))} style={{cursor:'pointer'}}>
                  <rect x={0} y={-9} width={46} height={18} rx={9} fill="#FFFFFF" stroke="#CBD5E1"/>
                  <text x={23} dy={3.5} textAnchor="middle" style={{fontSize:8.5,fill:'#475569'}}>ciutkan</text>
                </g>
              )
            })}
          </svg>

          {/* Perangkat terdaftar tanpa link — tidak disebar di kanvas */}
          {isolated.length > 0 && (
            <div style={{borderTop:'1px dashed var(--border-base)', padding:'10px 14px', background:'var(--bg-overlay)'}}>
              <div style={{display:'flex', alignItems:'center', gap:6, fontSize:11, color:'var(--text-300)', marginBottom:8}}>
                <Unplug size={12}/>
                <b style={{color:'var(--text-200)'}}>Belum terhubung ({isolated.length})</b>
                <span>· terdaftar, tapi link-nya belum ditemukan discovery</span>
              </div>
              <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
                {isolated.map(n => (
                  <button key={n.id} type="button" onClick={() => pilih(n.id)}
                    style={{display:'inline-flex', alignItems:'center', gap:7, padding:'6px 10px', borderRadius:'var(--radius)', cursor:'pointer',
                            background:'var(--bg-surface)', border:`1px solid ${selected === n.id ? 'var(--cyan)' : 'var(--border-base)'}`}}>
                    <span style={{width:7, height:7, borderRadius:'50%', background:statusColor[n.status] || statusColor.unknown}}/>
                    <span style={{fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-100)'}}>{n.label}</span>
                    <span style={{fontSize:10, color:'var(--text-300)', textTransform:'uppercase'}}>{n.type}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Side panel */}
        <div className="card p-[15px] gap-0" style={{width:280, flexShrink:0, padding:0, overflow:'hidden'}}>
          {selKind === 'cluster' || selKind === 'unmanaged' ? (
            <UnmanagedPanel sel={sel} kind={selKind} unmanaged={unmanaged} NODES={NODES}
              expanded={expanded} onToggle={toggleCluster} onPick={pilih} onClose={() => setSelected(null)}/>
          ) : sel ? (
            <>
              <div style={{padding:'14px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', justifyContent:'space-between'}}>
                <div>
                  <div style={{fontFamily:'var(--font-display)', fontSize:13.5, fontWeight:700}}>{sel.label}</div>
                  <div style={{fontSize:11, color:'var(--text-300)', marginTop:2}}>{sel.vendor}</div>
                </div>
                <button className="btn btn-icon-ghost" onClick={() => setSelected(null)}><X size={14}/></button>
              </div>
              <div style={{padding:'4px 0', borderBottom:'1px solid var(--border-dim)'}}>
                {['overview','telemetry'].map(t => (
                  <button key={t} onClick={() => setActiveTab(t)}
                    className={`so-tab${activeTab===t?' active':''}`}
                    style={{fontSize:11.5, padding:'8px 14px'}}>
                    {t === 'overview' ? 'Overview' : 'Telemetri'}
                  </button>
                ))}
              </div>
              <div style={{padding:16}}>
                {activeTab === 'overview' ? (
                  <div style={{display:'flex', flexDirection:'column', gap:12}}>
                    <Row label="IP Address"  val={sel.ip} mono/>
                    <Row label="Status"      val={<span className={`badge badge-${sel.status}`}>{sel.status.toUpperCase()}</span>}/>
                    <Row label="Uptime"      val={sel.uptime} mono/>
                    <Row label="Tipe"        val={sel.type.charAt(0).toUpperCase()+sel.type.slice(1)}/>
                    <Row label="Vendor"      val={sel.vendor}/>
                    <Row label="Lokasi"      val={siteOfLabel[sel.label] || siteSel || '—'}/>
                    <Row label="Polling"     val="60s SNMP v3"/>
                    <Row label="Terakhir OK" val="2026-05-24 07:41"/>
                    {selKind === 'isolated' && (
                      <div style={{display:'flex', gap:7, padding:'8px 10px', fontSize:11, lineHeight:1.5, borderRadius:'var(--radius)',
                                   background:'var(--warn-dim)', border:'1px solid rgba(245,158,11,.35)', color:'var(--text-200)'}}>
                        <Unplug size={13} style={{color:'var(--warn)', flexShrink:0, marginTop:1}}/>
                        <span>Link perangkat ini belum ditemukan discovery. Pastikan LLDP/CDP aktif di perangkat ini dan perangkat tetangganya.</span>
                      </div>
                    )}
                    {/* Root site & tepi WAN — ditetapkan dari perangkatnya, tempat
                        orang sudah melihat konteksnya. */}
                    <div className="divider"/>
                    <div>
                      <div style={{fontSize:10.5,color:'var(--text-300)',letterSpacing:'.04em',marginBottom:6}}>
                        ROOT PARENT
                      </div>
                      {(() => {
                        const aset = assets.find(a => a.name === sel.label)
                        const iniRoot = rootLabel === sel.label
                        // Node yang belum terdaftar sebagai aset TETAP boleh jadi
                        // root — perangkat sisi ISP memang tidak akan terdaftar.
                        return (
                          <div style={{marginBottom:12}}>
                            {iniRoot ? (
                              // Root parent tidak bisa dilepas — hanya diganti.
                              <div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
                                <span className="badge badge-cyan" style={{fontSize:9}}>ROOT PARENT {siteSel}</span>
                              </div>
                            ) : (
                              <button className="btn btn-sm-outline"
                                style={{width:'100%',justifyContent:'center',fontSize:10.5}}
                                onClick={() => tetapkanRoot(sel.label)}>
                                <Check size={10}/> {rootSite ? 'Ganti root parent ke perangkat ini' : `Jadikan root parent ${siteSel}`}
                              </button>
                            )}
                            {rootSite && !iniRoot && (
                              <div style={{fontSize:9.5,color:'var(--text-300)',marginTop:5,lineHeight:1.45}}>
                                Root site sekarang {rootLabel} — menetapkan
                                perangkat ini akan menggantikannya. Satu site satu root.
                              </div>
                            )}
                          </div>
                        )
                      })()}
                      <div style={{fontSize:10.5,color:'var(--text-300)',letterSpacing:'.04em',marginBottom:6}}>
                        TEPI WAN
                      </div>
                      {ifaceSel.length === 0 ? (
                        <div style={{fontSize:11,color:'var(--text-300)',lineHeight:1.55}}>
                          Tidak ada interface WAN terdeteksi pada perangkat ini. Perangkat tanpa uplink
                          ISP tetap boleh jadi root site, tapi tidak punya tepi WAN untuk ditandai.
                        </div>
                      ) : (
                        <div style={{display:'flex',flexDirection:'column',gap:7}}>
                          {ifaceSel.map(r => {
                            const aktif = r.status === 'accepted' || r.status === 'review'
                            return (
                              <div key={r.key} style={{padding:'7px 9px',borderRadius:'var(--radius)',
                                background: aktif ? 'var(--cyan-dim)' : 'var(--bg-overlay)',
                                border:`1px solid ${aktif ? 'rgba(30,58,186,.25)' : 'var(--border-dim)'}`}}>
                                <div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}>
                                  <span style={{fontFamily:'var(--font-mono)',fontSize:11.5,color:'var(--text-100)'}}>{r.iface}</span>
                                  <span style={{fontSize:10.5,color:'var(--text-300)'}}>{r.provider}</span>
                                  <span style={{marginLeft:'auto',fontFamily:'var(--font-mono)',fontSize:10,
                                    color: r.util > 85 ? 'var(--down)' : r.util > 70 ? 'var(--warn)' : 'var(--text-300)'}}>
                                    {fmtBw(r.capacity)} · {r.util}%
                                  </span>
                                </div>
                                <div style={{display:'flex',alignItems:'center',gap:6,marginTop:5}}>
                                  <div style={{width:48,height:4,background:'var(--bg-surface)',borderRadius:2,overflow:'hidden'}}>
                                    <div style={{width:`${r.conf}%`,height:'100%',borderRadius:2,
                                      background: r.conf >= 75 ? 'var(--up)' : r.conf >= MIN_CONFIDENCE ? 'var(--cyan)' : 'var(--text-300)'}}/>
                                  </div>
                                  <span style={{fontFamily:'var(--font-mono)',fontSize:9.5,color:'var(--text-300)'}}>
                                    {r.conf}% {confidenceLabel(r.conf)}
                                  </span>
                                  {r.status === 'suggested' && (
                                    <span className="badge badge-cyan" style={{fontSize:8.5}}>DISARANKAN</span>
                                  )}
                                  {r.status === 'review' && (
                                    <span className="badge badge-warn" style={{fontSize:8.5}}>PERLU DITINJAU</span>
                                  )}
                                  <button className="btn btn-sm-ghost" style={{marginLeft:'auto',fontSize:9.5,padding:'2px 5px'}}
                                    onClick={() => setWanWhy(v => (v === r.key ? false : r.key))}>
                                    bukti
                                  </button>
                                </div>
                                {wanWhy === r.key && (
                                  <div style={{display:'flex',flexWrap:'wrap',gap:4,marginTop:6}}>
                                    {(r.signals || []).map(c => (
                                      <span key={c} title={SIGNALS[c] && SIGNALS[c].label}
                                        style={{fontSize:9,padding:'1px 5px',borderRadius:4,cursor:'help',
                                          background:'var(--bg-surface)',border:'1px solid var(--border-dim)',
                                          color: SIGNALS[c] && SIGNALS[c].strength === 'kuat' ? 'var(--cyan)' : 'var(--text-300)'}}>
                                        {c}
                                      </span>
                                    ))}
                                    {!(r.signals || []).length && (
                                      <span style={{fontSize:9.5,color:'var(--text-300)'}}>tanpa bukti — penetapan manual</span>
                                    )}
                                  </div>
                                )}
                                {r.status === 'review' && (
                                  <div style={{fontSize:9.5,color:'var(--warn)',marginTop:5,lineHeight:1.45}}>
                                    Sinyal kunci hilang. Tag tidak dilepas otomatis — tinjau dulu.
                                  </div>
                                )}
                                <div style={{display:'flex',gap:5,marginTop:7}}>
                                  {aktif ? (
                                    <>
                                      <button className="btn btn-sm-ghost" style={{fontSize:10.5}}
                                        onClick={() => utama(r)}>
                                        <Star size={10} style={r.decision && r.decision.primary
                                          ? {color:'var(--cyan)',fill:'var(--cyan)'} : undefined}/>
                                        {r.decision && r.decision.primary ? 'Uplink utama' : 'Jadikan utama'}
                                      </button>
                                      <button className="btn btn-sm-ghost" style={{fontSize:10.5}}
                                        onClick={() => putuskan(r, 'reset')}>
                                        <RotateCcw size={10}/> Lepas
                                      </button>
                                    </>
                                  ) : r.status === 'rejected' ? (
                                    <button className="btn btn-sm-ghost" style={{fontSize:10.5}}
                                      onClick={() => putuskan(r, 'reset')}>
                                      <RotateCcw size={10}/> Batalkan tolak
                                    </button>
                                  ) : (
                                    <>
                                      <button className="btn btn-sm-outline" style={{flex:1,justifyContent:'center',fontSize:10.5}}
                                        onClick={() => putuskan(r, 'accepted')}>
                                        <Check size={10}/> Tetapkan sebagai tepi WAN
                                      </button>
                                      <button className="btn btn-sm-ghost" style={{fontSize:10.5}}
                                        title="Bukan tepi WAN" onClick={() => putuskan(r, 'rejected')}>
                                        <Ban size={10}/>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                    <div style={{marginTop:4, display:'flex', gap:8}}>
                      <button className="btn btn-sm-outline" disabled title="Belum aktif — fase implementasi" style={{flex:1, justifyContent:'center', fontSize:11, opacity:.5, cursor:'not-allowed'}}>Backup Config</button>
                      <button className="btn btn-sm-outline" disabled title="Belum aktif — fase implementasi" style={{flex:1, justifyContent:'center', fontSize:11, opacity:.5, cursor:'not-allowed'}}>Ping</button>
                    </div>
                  </div>
                ) : (
                  <div style={{display:'flex', flexDirection:'column', gap:12}}>
                    {sel.cpu !== null ? <>
                      <MetricBar label="CPU" val={sel.cpu}   warn={80} crit={90}/>
                      <MetricBar label="Memory" val={sel.mem} warn={80} crit={90}/>
                      <Row label="Latensi (avg)" val={sel.status==='down'?'—':'4.2 ms'} mono/>
                      <Row label="Packet Loss"   val={sel.status==='down'?'100%':'0.01%'} mono/>
                      <Row label="InOctets"      val={sel.status==='down'?'—':'2.4 Gbps'} mono/>
                      <Row label="OutOctets"     val={sel.status==='down'?'—':'1.8 Gbps'} mono/>
                    </> : (
                      <div style={{color:'var(--text-300)', fontSize:12.5, textAlign:'center', padding:'24px 0'}}>
                        Tidak ada telemetri untuk node ini
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div style={{display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', padding:24, gap:10, color:'var(--text-300)'}}>
              <Info size={28} style={{opacity:.4}}/>
              <div style={{fontSize:12.5, textAlign:'center', lineHeight:1.6}}>
                Klik pada node<br/>untuk melihat detail perangkat
              </div>
              <div className="divider w-full"/>
              <div style={{fontSize:11.5, textAlign:'center'}}>
                <div style={{marginBottom:8}}>Ringkasan Jaringan</div>
                {[['Perangkat dipantau', dipantau.length], ['UP', hitung('up')], ['WARN', hitung('warn')], ['DOWN', hitung('down')], ['UNKNOWN', hitung('unknown')]].map(([l,v]) => (
                  <div key={l} style={{display:'flex', justifyContent:'space-between', padding:'4px 0', fontSize:11.5}}>
                    <span style={{color:'var(--text-300)'}}>{l}</span>
                    <span className="mono" style={{color:'var(--text-100)'}}>{v}</span>
                  </div>
                ))}
                <div className="divider"/>
                {[['Belum terdaftar', unmanaged.length + baseNodes.filter(n => n.registered === false).length], ['Belum terhubung', isolated.length]].map(([l,v]) => (
                  <div key={l} style={{display:'flex', justifyContent:'space-between', padding:'4px 0', fontSize:11.5}}>
                    <span style={{color:'var(--text-300)'}}>{l}</span>
                    <span className="mono" style={{color: v ? 'var(--warn)' : 'var(--text-100)'}}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      </>)}
    </div>
  )
}

function UnmanagedPanel({ sel, kind, unmanaged, NODES, expanded, onToggle, onPick, onClose }) {
  const parentId = kind === 'cluster' ? sel.parent : sel.seen_on
  const parent = NODES.find(n => n.id === parentId)
  const items = unmanaged.filter(u => u.seen_on === parentId)
  const hdr = (title, sub) => (
    <div style={{padding:'14px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:8}}>
      <div style={{minWidth:0}}>
        <div style={{fontFamily:'var(--font-display)', fontSize:13.5, fontWeight:700, wordBreak:'break-word'}}>{title}</div>
        <div style={{fontSize:11, color:'var(--text-300)', marginTop:2}}>{sub}</div>
      </div>
      <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={14}/></button>
    </div>
  )
  if (kind === 'cluster') return (
    <>
      {hdr(`${items.length} perangkat belum terdaftar`, `Terlihat di ${parent?.label || '—'}`)}
      <div style={{padding:16, display:'flex', flexDirection:'column', gap:10}}>
        <div style={{fontSize:11, color:'var(--text-300)', lineHeight:1.55}}>
          Perangkat ini hanya terbaca MAC-nya dari tabel switch. Tidak dipantau dan tidak punya status.
        </div>
        <div style={{display:'flex', flexDirection:'column', gap:4, maxHeight:300, overflowY:'auto'}}>
          {items.map(u => (
            <button key={u.id} type="button" onClick={() => onPick(u.id)}
              style={{display:'flex', alignItems:'center', gap:8, padding:'6px 8px', textAlign:'left', cursor:'pointer',
                      borderRadius:'var(--radius)', background:'var(--bg-overlay)', border:'1px solid var(--border-dim)'}}>
              <span style={{flex:1, minWidth:0}}>
                <span style={{display:'block', fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-100)'}}>{displayName(u)}</span>
                <span style={{display:'block', fontSize:10, color:'var(--text-300)'}}>{u.mac} · {u.port}</span>
              </span>
              <ChevronRight size={12} style={{color:'var(--text-300)'}}/>
            </button>
          ))}
        </div>
        <button className="btn btn-sm-outline" style={{justifyContent:'center'}} onClick={() => onToggle(parentId)}>
          {expanded.has(parentId) ? 'Ciutkan di peta' : 'Tampilkan semua di peta'}
        </button>
      </div>
    </>
  )
  return (
    <>
      {hdr(displayName(sel), 'Tidak dipantau · belum terdaftar')}
      <div style={{padding:16, display:'flex', flexDirection:'column', gap:12}}>
        <Row label="MAC Address" val={sel.mac} mono/>
        <Row label="Vendor"      val={sel.vendor || '—'}/>
        <Row label="IP Address"  val={sel.ip || '—'} mono/>
        <Row label="Terlihat di" val={`${parent?.label || '—'} · ${sel.port || '—'}`} mono/>
        <Row label="Terakhir terlihat" val={sel.last_seen || '—'}/>
        <Row label="Status"      val={<span className="badge badge-unknown">TIDAK DIPANTAU</span>}/>
        <div style={{fontSize:11, color:'var(--text-300)', lineHeight:1.55, padding:'8px 10px', background:'var(--bg-overlay)', borderRadius:'var(--radius)'}}>
          Data di atas berasal dari tabel MAC switch. Daftarkan ke Asset Registry supaya perangkat ini dipantau dan punya status.
        </div>
        <button className="btn btn-sm-primary" disabled title="Belum aktif — fase implementasi"
          style={{justifyContent:'center', opacity:.6, cursor:'not-allowed'}}>
          Daftarkan ke Asset Registry
        </button>
      </div>
    </>
  )
}

function Row({ label, val, mono }) {
  return (
    <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:8}}>
      <span style={{fontSize:11, color:'var(--text-300)', flexShrink:0}}>{label}</span>
      <span style={{fontFamily: mono?'var(--font-mono)':'var(--font-body)', fontSize:11.5, color:'var(--text-100)', textAlign:'right'}}>{val}</span>
    </div>
  )
}

function MetricBar({ label, val, warn, crit }) {
  const color = val >= crit ? 'var(--down)' : val >= warn ? 'var(--warn)' : 'var(--cyan)'
  return (
    <div>
      <div style={{display:'flex', justifyContent:'space-between', marginBottom:5, fontSize:11}}>
        <span style={{color:'var(--text-300)'}}>{label}</span>
        <span className="mono" style={{color, fontWeight:600}}>{val}%</span>
      </div>
      <div style={{height:5, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden'}}>
        <div style={{height:'100%', width:`${val}%`, background:color, borderRadius:3, transition:'width .6s ease'}}/>
      </div>
    </div>
  )
}
