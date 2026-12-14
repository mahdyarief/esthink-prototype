import { useState, useEffect, useRef } from 'react'
import { Network, RefreshCw, PlusCircle, ChevronLeft, ChevronRight, Radar, Loader2, AlertTriangle, RotateCcw, List as ListIcon, Bookmark, X } from 'lucide-react'
import { getSeries } from '../lib/api'
import { onActivateKey } from '../lib/a11y'
import { loadAgents } from '../lib/telegraf'

// ── Status per-IP ───────────────────────────────────────────────────────────
// 5 kondisi (feedback demo): terpakai, tersedia, reserve, terdaftar di NMS,
// tidak terdaftar di NMS. Status pemakaian & registrasi NMS ditampilkan terpisah.
const usedStatuses = new Set(['used', 'active', 'allocated', 'terpakai'])

// Kuota IP usable dari prefix CIDR (mis. /24 -> 254). Network + broadcast dikurangi utk prefix <= 30.
const usableFromCidr = (cidr) => {
  const m = /\/(\d{1,2})$/.exec(String(cidr || ''))
  if (!m) return null
  const prefix = parseInt(m[1], 10)
  if (isNaN(prefix) || prefix < 0 || prefix > 32) return null
  const total = Math.pow(2, 32 - prefix)
  return prefix >= 31 ? total : Math.max(0, total - 2)
}
const normStatus = (s) => {
  const k = String(s ?? '').toLowerCase()
  if (usedStatuses.has(k)) return 'used'
  if (k === 'reserved' || k === 'reserve') return 'reserved'
  return 'available'
}
const STATUS_META = {
  used:      { label:'Terpakai', cls:'badge-up' },
  available: { label:'Tersedia', cls:'badge-cyan' },
  reserved:  { label:'Reserve',  cls:'badge-warn' },
}
const statusBadge = (s) => { const m = STATUS_META[normStatus(s)]; return <span className={`badge ${m.cls}`}>{m.label}</span> }
const nmsBadge = (reg) => reg
  ? <span className="badge badge-up">Terdaftar NMS</span>
  : <span className="badge badge-down">Tidak terdaftar</span>

// Map DB rows → IP baris seragam.
const fromPool = p => ({
  ip: p.ip ?? p.ip_address ?? '—', subnet: p.subnet ?? '—',
  hostname: p.hostname ?? '—', device: p.device ?? '—', type: p.type ?? '—',
  site: p.site ?? '—', group: p.group ?? p.grup ?? '—',
  status: normStatus(p.status), seen: p.last_seen ?? p.seen ?? '—',
  registered: true, mac: '—', vendor: '—',
})
const fromUnreg = p => ({
  ip: p.ip ?? p.ip_address ?? '—', subnet: p.subnet ?? '—',
  hostname: '—', device: '—', type: '—', site: p.site ?? '—', group: p.group ?? '—',
  status: 'used', seen: p.last_seen ?? p.seen ?? '—',
  registered: false, mac: p.mac ?? '—', vendor: p.vendor ?? '—',
})

// Simulasikan scan sebuah subnet → beberapa IP contoh (used/available/reserve).
const scanSubnet = (cidr, site, group) => {
  const base = String(cidr).split('/')[0].split('.').slice(0, 3).join('.')
  const rnd = (n) => Math.floor(Math.random() * n)
  const rows = []
  const gw = `${base}.1`
  rows.push({ ip:gw, subnet:cidr, hostname:`gw-${base.replace(/\./g,'-')}`, device:'Gateway', type:'Router', site, group, status:'used', seen:'baru saja', registered:true, mac:'—', vendor:'—' })
  const usedN = 2 + rnd(3), availN = 2 + rnd(3)
  for (let i = 0; i < usedN; i++) rows.push({ ip:`${base}.${10+i}`, subnet:cidr, hostname:`host-${10+i}`, device:'Endpoint', type:'Server', site, group, status:'used', seen:`${1+rnd(30)}m ago`, registered:true, mac:'—', vendor:'—' })
  for (let i = 0; i < availN; i++) rows.push({ ip:`${base}.${100+i}`, subnet:cidr, hostname:'—', device:'—', type:'—', site, group, status:'available', seen:'—', registered:true, mac:'—', vendor:'—' })
  rows.push({ ip:`${base}.${200+rnd(50)}`, subnet:cidr, hostname:'—', device:'—', type:'—', site, group, status:'reserved', seen:'—', registered:true, mac:'—', vendor:'—' })
  // Satu perangkat tak terdaftar (ditemukan saat scan)
  if (rnd(2)) rows.push({ ip:`${base}.${150+rnd(40)}`, subnet:cidr, hostname:'—', device:'—', type:'—', site, group, status:'used', seen:'baru saja', registered:false, mac:'AA:BB:CC:'+String(rnd(90)+10)+':'+String(rnd(90)+10)+':'+String(rnd(90)+10), vendor:'Unknown' })
  return rows
}

// Site subnet ditentukan dari RANGE IP saat discovery selesai (pola IoT/NMS:
// agent/site yang "memiliki" range itu yang terdeteksi), bukan diinput manual.
const PREFIX_SITE = {
  '10.0':'Jakarta Pusat','10.1':'Jakarta Pusat','10.2':'Jakarta Pusat','10.3':'Jakarta Pusat','10.4':'Jakarta Pusat','10.20':'Jakarta Pusat',
  '10.10':'Surabaya','172.16':'Surabaya','10.30':'Bandung','10.40':'Medan','10.50':'Denpasar',
}
const rangeToSite = (cidr, agents = []) => {
  const [o1, o2] = String(cidr).split('/')[0].split('.').map(Number)
  const hit = PREFIX_SITE[`${o1}.${o2}`]
  if (hit) return hit
  const sites = [...new Set(agents.map(a => a.site).filter(Boolean))]
  return sites.length ? sites[(o2 || 0) % sites.length] : 'Tidak diketahui'
}

export default function IPManagement({ tenantId }) {
  const [rows, setRows] = useState(null)     // gabungan pool + unregistered; null = loading
  const [err, setErr] = useState(null)
  const [openSubnet, setOpenSubnet] = useState(null)   // CIDR yang dibuka detailnya
  const [detailFilter, setDetailFilter] = useState('all')
  const [registered, setRegistered] = useState([])     // IP yang baru didaftarkan ke NMS
  const [showAdd, setShowAdd] = useState(false)
  const [addForm, setAddForm] = useState({ cidr:'', agent:'' })
  const [reserveFor, setReserveFor] = useState(null)   // subnet yang sedang diisi form reserve
  const [resForm, setResForm] = useState({ from:'', to:'', site:'', note:'' })
  const [resErr, setResErr] = useState('')
  const [scanning, setScanning] = useState(false)
  const [agents, setAgents] = useState([])   // probe agent (Telegraf) — untuk resolusi site dari range
  // Subnet yang masih diproses (discovery berjalan di belakang) — belum langsung terdaftar.
  const [pending, setPending] = useState([
    { cidr:'10.7.0.0/24',   agent:'telegraf-jkt-01', progress:62, status:'scanning' },
    { cidr:'172.16.9.0/24', agent:'telegraf-sby-01', progress:28, status:'scanning' },
  ])
  const pendingRef = useRef(pending)
  useEffect(() => { pendingRef.current = pending }, [pending])
  // Progress discovery hanya untuk yang masih 'scanning' (cap 96%).
  useEffect(() => {
    const t = setInterval(() => setPending(p => p.map(x => x.status === 'scanning' ? { ...x, progress: Math.min(96, x.progress + 3) } : x)), 2000)
    return () => clearInterval(t)
  }, [])

  const load = () => {
    if (!tenantId) return
    setRows(null); setErr(null)
    Promise.all([
      getSeries(tenantId, 'ip.pool').then(d => (d ?? []).map(fromPool)).catch(() => []),
      getSeries(tenantId, 'ip.unregistered').then(d => (d ?? []).map(fromUnreg)).catch(() => []),
    ]).then(([pool, unreg]) => setRows([...pool, ...unreg])).catch(e => { setErr(e.message); setRows([]) })
  }
  useEffect(() => { setOpenSubnet(null); load(); setAgents(loadAgents(tenantId)) }, [tenantId])

  // Selesaikan discovery: sukses → catat IP; gagal (timeout/host tak merespons) → tandai untuk scan ulang.
  const finishScan = (cidr, outcome, open) => {
    const item = pendingRef.current.find(x => x.cidr === cidr && x.status === 'scanning')
    if (!item) return
    const fail = outcome === 'fail' || (outcome === undefined && Math.random() < 0.4)
    if (fail) { setPending(p => p.map(x => x.cidr === cidr ? { ...x, status:'failed' } : x)); return }
    const site = agents.find(a => a.name === item.agent)?.site || rangeToSite(cidr, agents)
    const found = scanSubnet(cidr, site, '—')
    setRows(prev => [...(prev ?? []), ...found])
    setPending(p => p.filter(x => x.cidr !== cidr))
    if (open) setOpenSubnet(cidr)
  }
  const rescan = (cidr) => {
    setPending(p => p.map(x => x.cidr === cidr ? { ...x, status:'scanning', progress:8 } : x))
    setTimeout(() => finishScan(cidr, 'success', true), 3500)   // scan ulang → berhasil
  }
  const dropPending = (cidr) => setPending(p => p.filter(x => x.cidr !== cidr))

  // Demo: satu subnet awal gagal (timeout), satu berhasil — memperlihatkan kedua state.
  useEffect(() => {
    const t1 = setTimeout(() => finishScan('10.7.0.0/24', 'fail'), 6000)
    const t2 = setTimeout(() => finishScan('172.16.9.0/24', 'success'), 8500)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  const all = (rows ?? []).map(r => (!r.registered && registered.includes(r.ip)) ? { ...r, registered:true } : r)

  // Agregasi per subnet.
  const subnets = (() => {
    const m = new Map()
    for (const r of all) {
      const key = r.subnet || '—'
      if (!m.has(key)) m.set(key, { subnet:key, site:r.site, group:r.group, used:0, available:0, reserved:0, unregistered:0, total:0 })
      const s = m.get(key)
      s.total++
      if (!r.registered) s.unregistered++
      else if (r.status === 'used') s.used++
      else if (r.status === 'reserved') s.reserved++
      else s.available++
      if (s.site === '—' && r.site !== '—') s.site = r.site
      if (s.group === '—' && r.group !== '—') s.group = r.group
    }
    return [...m.values()].map(s => {
      const kuota = usableFromCidr(s.subnet)
      // IP yang TIDAK bisa dibagikan lagi = terpakai + reserve + tak terdaftar.
      // IP tak terdaftar tetap dihitung: ada perangkat yang memakainya, walau
      // belum tercatat. Tersedia adalah sisanya, supaya utilisasi + tersedia = kuota.
      const occupied = s.used + s.reserved + s.unregistered
      const tersedia = kuota != null ? Math.max(0, kuota - occupied) : s.available
      const pct = kuota ? Math.round(occupied / kuota * 100) : 0
      return { ...s, kuota, tersedia, occupied, pct }
    }).sort((a,b)=>a.subnet.localeCompare(b.subnet))
  })()

  // Total KPI lintas subnet.
  const tot = subnets.reduce((a,s)=>({ used:a.used+s.used, tersedia:a.tersedia+s.tersedia, reserved:a.reserved+s.reserved, unregistered:a.unregistered+s.unregistered }), { used:0, tersedia:0, reserved:0, unregistered:0 })

  const registerToNms = (ip) => setRegistered(r => [...r, ip])

  // Reserve satu IP di subnet: IP yang masih tersedia ditandai reserve, lengkap
  // dengan site dan keperluannya — supaya orang lain tidak membagikannya.
  // Reserve dilakukan per RENTANG, bukan satu-satu: yang disisihkan biasanya
  // satu blok untuk satu keperluan (mis. 10.2.0.1–10.2.0.15 untuk perangkat
  // jaringan), dan menyimpannya satu per satu mengundang blok yang bolong.
  const openReserve = (s) => {
    const free = all.find(r => r.subnet === s.subnet && r.registered && r.status === 'available')
    setReserveFor(s); setResErr('')
    setResForm({ from: free?.ip || '', to: free?.ip || '', site: s.site && s.site !== '—' ? s.site : '', note:'' })
  }
  const inSubnet = (ip, cidr) => {
    const [base, bits] = String(cidr).split('/')
    const toN = x => x.split('.').reduce((a, o) => (a << 8) + (Number(o) & 255), 0) >>> 0
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return false
    const mask = bits ? (~0 << (32 - Number(bits))) >>> 0 : 0
    return (toN(ip) & mask) === (toN(base) & mask)
  }
  // Rentang IP → daftar alamat. Dibatasi 256 alamat sekali simpan supaya salah
  // ketik (mis. /16 penuh) tidak membuat ribuan baris tanpa disadari.
  const MAX_RESERVE = 256
  const toNum = (ip) => ip.split('.').reduce((a, o) => (a << 8) + (Number(o) & 255), 0) >>> 0
  const toIp = (n) => [24, 16, 8, 0].map(sh => (n >>> sh) & 255).join('.')
  const expandRange = (from, to) => {
    const a = toNum(from), b = toNum(to)
    if (b < a) return null
    if (b - a + 1 > MAX_RESERVE) return 'too-many'
    const out = []
    for (let n = a; n <= b; n++) out.push(toIp(n))
    return out
  }
  const reservePreview = (() => {
    if (!reserveFor) return null
    const from = resForm.from.trim(), to = (resForm.to.trim() || from)
    const ipRe = /^\d{1,3}(\.\d{1,3}){3}$/
    if (!ipRe.test(from) || !ipRe.test(to)) return null
    const list = expandRange(from, to)
    if (!Array.isArray(list)) return null
    const blocked = list.filter(ip => { const r = all.find(x => x.ip === ip); return r && (r.status === 'used' || !r.registered) })
    const already = list.filter(ip => all.find(x => x.ip === ip)?.status === 'reserved')
    return { list, blocked, already, fresh: list.length - blocked.length - already.length }
  })()

  const saveReserve = () => {
    const cidr = reserveFor.subnet
    const from = resForm.from.trim(), to = (resForm.to.trim() || from)
    const ipRe = /^\d{1,3}(\.\d{1,3}){3}$/
    if (!ipRe.test(from) || !ipRe.test(to)) { setResErr('Format IP belum benar. Contoh: 10.2.0.1'); return }
    if (!inSubnet(from, cidr) || !inSubnet(to, cidr)) { setResErr(`Seluruh rentang harus berada di dalam ${cidr}.`); return }
    const list = expandRange(from, to)
    if (list === null) { setResErr('IP akhir harus sama atau lebih besar dari IP awal.'); return }
    if (list === 'too-many') { setResErr(`Maksimal ${MAX_RESERVE} alamat sekali simpan.`); return }
    if (!resForm.site.trim()) { setResErr('Site wajib diisi.'); return }
    const blocked = list.filter(ip => { const r = all.find(x => x.ip === ip); return r && (r.status === 'used' || !r.registered) })
    if (blocked.length) {
      setResErr(`${blocked.length} IP dalam rentang ini sedang dipakai perangkat (${blocked.slice(0, 3).join(', ')}${blocked.length > 3 ? '…' : ''}) — persempit rentangnya.`)
      return
    }
    const base = { subnet:cidr, hostname:'—', device: resForm.note.trim() || 'Reserve', type:'—',
      site: resForm.site.trim(), group:'—', status:'reserved', seen:'—', registered:true, mac:'—', vendor:'—' }
    setRows(prev => {
      const cur = prev ?? []
      const known = new Set(cur.map(r => r.ip))
      const updated = cur.map(r => (list.includes(r.ip) ? { ...r, ...base, ip:r.ip } : r))
      const added = list.filter(ip => !known.has(ip)).map(ip => ({ ...base, ip }))
      return [...updated, ...added]
    })
    setReserveFor(null)
  }

  const doScan = () => {
    const cidr = addForm.cidr.trim()
    if (!/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(cidr)) { setErr('Format subnet tidak valid. Contoh: 10.5.0.0/24'); return }
    setErr(null)
    if (!addForm.agent) { setErr('Pilih agent yang akan menjalankan scan.'); return }
    // Scan dijalankan oleh probe agent yang menjangkau range itu; site subnet
    // mengikuti site agent tersebut.
    setPending(p => [{ cidr, agent:addForm.agent, progress:5, status:'scanning' }, ...p])
    setShowAdd(false); setAddForm({ cidr:'', agent:'' })
    setTimeout(() => finishScan(cidr, undefined, true), 4500)   // ← selesai: sukses (site auto dari range) / gagal-timeout
  }

  const KPI = [
    // Urutan sama dengan kolom tabel: Tersedia, Terpakai, Reserve, Tak Terdaftar.
    { key:'available',    label:'Tersedia',        val: tot.tersedia,     color:'var(--cyan)', c:'c-cyan' },
    { key:'used',         label:'Terpakai',        val: tot.used,         color:'var(--up)',   c:'c-up' },
    { key:'reserved',     label:'Reserve',         val: tot.reserved,     color:'var(--warn)', c:'c-warn' },
    { key:'unregistered', label:'Tidak Terdaftar', val: tot.unregistered, color:'var(--down)', c:'c-down' },
  ]

  const detail = openSubnet ? all.filter(r => r.subnet === openSubnet) : []
  const detailShown = detail.filter(r => {
    if (detailFilter === 'all') return true
    if (detailFilter === 'unregistered') return !r.registered
    return r.registered && r.status === detailFilter
  })

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">IP Management</h1>
          <div className="page-sub">Kelola alamat IP per subnet/prefix — klik subnet untuk melihat detail pool</div>
        </div>
        <div style={{display:'flex',gap:8}}>
          <button className="btn btn-sm-primary" onClick={()=>{ setShowAdd(true); setErr(null) }}><Radar size={13}/> Buat &amp; Scan Subnet</button>
          <button className="btn btn-sm-outline" onClick={load}><RefreshCw size={13}/> Refresh</button>
        </div>
      </div>

      {/* KPI status IP */}
      <div className="g4 mb-4">
        {KPI.map(k=>(
          <div key={k.key} className={`kpi ${k.c}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{rows===null ? '—' : k.val}</div>
            <Network size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {/* Form tambah subnet + simulasi scan */}
      {showAdd && (
        <div className="card p-[15px] gap-0 mb-4" style={{borderColor:'var(--cyan)'}}>
          <div className="sect-lbl mb-3">Buat &amp; Scan Subnet — agent memindai range · Site mengikuti agent</div>
          <div style={{display:'grid',gridTemplateColumns:'1.3fr 1.6fr auto auto',gap:10,alignItems:'end'}}>
            <label style={{display:'flex',flexDirection:'column',gap:5}}>
              <span style={{fontSize:11,color:'var(--text-300)'}}>Agent *</span>
              <select className="select w-full" value={addForm.agent} onChange={e=>setAddForm(f=>({...f,agent:e.target.value}))} disabled={scanning}
                style={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'8px 10px',fontSize:12.5,color:'var(--text-100)'}}>
                <option value="">— pilih agent —</option>
                {agents.map(a=><option key={a.name} value={a.name}>{a.site} - {a.name}{a.status==='offline' ? ' (offline)' : ''}</option>)}
              </select>
            </label>
            <label style={{display:'flex',flexDirection:'column',gap:5}}>
              <span style={{fontSize:11,color:'var(--text-300)'}}>IP Range (CIDR) *</span>
              <input className="input" value={addForm.cidr} onChange={e=>setAddForm(f=>({...f,cidr:e.target.value}))} placeholder="mis. 10.5.0.0/24" disabled={scanning}
                style={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'8px 10px',fontSize:12.5,color:'var(--text-100)'}}/>
            </label>
            <button className="btn btn-sm-primary" onClick={doScan} disabled={scanning} style={{height:34}}>
              {scanning ? <><Loader2 size={13} style={{animation:'spin .9s linear infinite'}}/> Memindai…</> : <><Radar size={13}/> Scan</>}
            </button>
            <button className="btn btn-sm-ghost" onClick={()=>{ if(!scanning){ setShowAdd(false); setErr(null) } }} disabled={scanning} style={{height:34}}>Batal</button>
          </div>
          {err && <div style={{fontSize:12,color:'var(--down)',marginTop:10}}>{err}</div>}
          {scanning && <div style={{fontSize:11.5,color:'var(--cyan)',marginTop:10,fontFamily:'var(--font-mono)'}}>› Mengirim ICMP/ARP sweep ke {addForm.cidr} …</div>}
        </div>
      )}

      {!openSubnet ? (
        /* ── Daftar subnet (tampilan utama) ─────────────────────────── */
        <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
          <div style={{padding:'12px 16px 10px',borderBottom:'1px solid var(--border-dim)',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
            <span className="sect-lbl">Subnet / Prefix</span>
            <span style={{fontSize:11,color:'var(--text-300)'}}>{subnets.length + pending.length} subnet{pending.length ? ` · ${pending.length} diproses` : ''}</span>
          </div>
          <div style={{overflowX:'auto'}}>
            <div className="table-container"><table className="table dtable">
              <thead><tr>
                <th>Subnet</th><th>Site</th><th>Kuota</th><th>Tersedia</th><th>Terpakai</th>
                <th>Reserve</th><th>Tak Terdaftar</th>
                <th style={{minWidth:130}} title="(Terpakai + Reserve + Tak Terdaftar) ÷ Kuota">Utilisasi</th><th>Aksi</th>
              </tr></thead>
              <tbody>
                {rows===null && <tr><td colSpan={9} style={{textAlign:'center',padding:24,color:'var(--text-300)',fontSize:12}}>{err ? `Gagal memuat: ${err}` : 'Memuat…'}</td></tr>}
                {rows!==null && subnets.length===0 && pending.length===0 && <tr><td colSpan={9} style={{textAlign:'center',padding:24,color:'var(--text-300)',fontSize:12}}>Belum ada subnet. Klik "Buat &amp; Scan Subnet".</td></tr>}
                {/* Subnet dalam proses discovery (belum langsung terdaftar) */}
                {pending.map(p => p.status === 'failed' ? (
                  <tr key={'pending-'+p.cidr} style={{background:'var(--down-dim)'}} title="Scan gagal — bisa dijalankan ulang">
                    <td><span className="mono" style={{fontSize:12,color:'var(--down)',fontWeight:600}}>{p.cidr}</span></td>
                    <td style={{fontSize:11.5,color:'var(--text-300)'}}>{p.agent || '—'}</td>
                    <td colSpan={6}>
                      <span style={{display:'inline-flex',alignItems:'center',gap:7,fontSize:11.5,color:'var(--down)'}}>
                        <AlertTriangle size={13}/> Scan gagal — timeout / host tidak merespons. Hasil tidak tersimpan.
                      </span>
                    </td>
                    <td>
                      <div style={{display:'flex',gap:6}}>
                        <button className="btn btn-sm-primary" onClick={()=>rescan(p.cidr)} style={{padding:'3px 8px'}}><RotateCcw size={12}/> Scan Ulang</button>
                        <button className="btn btn-sm-ghost" onClick={()=>dropPending(p.cidr)} title="Hapus dari antrean" style={{padding:'3px 8px',color:'var(--text-300)'}}>Batal</button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr key={'pending-'+p.cidr} style={{background:'var(--warn-dim)'}} title="Discovery sedang berjalan — IP akan muncul setelah selesai">
                    <td><span className="mono" style={{fontSize:12,color:'var(--warn)',fontWeight:600}}>{p.cidr}</span></td>
                    <td style={{fontSize:11.5,color:'var(--text-300)'}}>{p.agent || '—'}</td>
                    <td colSpan={5}>
                      <span style={{display:'inline-flex',alignItems:'center',gap:7,fontSize:11.5,color:'var(--warn)'}}>
                        <Loader2 size={13} style={{animation:'spin .9s linear infinite'}}/> Memindai jaringan… discovery berjalan di belakang
                      </span>
                    </td>
                    <td>
                      <div style={{display:'flex',alignItems:'center',gap:7}}>
                        <div style={{flex:1,height:6,background:'var(--bg-overlay)',borderRadius:3,overflow:'hidden',minWidth:60}}>
                          <div style={{width:`${p.progress}%`,height:'100%',background:'var(--warn)',borderRadius:3,transition:'width .4s'}}/>
                        </div>
                        <span className="mono" style={{fontSize:11,color:'var(--warn)',minWidth:32,textAlign:'right'}}>{p.progress}%</span>
                      </div>
                    </td>
                    <td><span className="badge badge-warn">Processing</span></td>
                  </tr>
                ))}
                {subnets.map(s=>{
                  const pct = s.pct
                  const open = () => { setOpenSubnet(s.subnet); setDetailFilter('all') }
                  return (
                    <tr key={s.subnet}>
                      <td><span className="mono" style={{fontSize:12,color:'var(--cyan)',fontWeight:600}}>{s.subnet}</span></td>
                      <td style={{fontSize:12,color:'var(--text-200)'}}>{s.site}</td>
                      <td><span className="mono" style={{fontSize:12,color:'var(--text-200)'}}>{s.kuota != null ? s.kuota : '—'}</span></td>
                      <td><span style={{color:'var(--cyan)',fontWeight:600}}>{s.tersedia}</span></td>
                      <td><span style={{color:'var(--up)',fontWeight:600}}>{s.used}</span></td>
                      <td><span style={{color:'var(--warn)'}}>{s.reserved}</span></td>
                      <td>{s.unregistered ? <span style={{color:'var(--down)',fontWeight:600}}>{s.unregistered}</span> : <span style={{color:'var(--text-300)'}}>0</span>}</td>
                      <td title={`(${s.used} + ${s.reserved} + ${s.unregistered}) ÷ ${s.kuota ?? '—'}`}>
                        <div style={{display:'flex',alignItems:'center',gap:7}}>
                          <div style={{flex:1,height:6,background:'var(--bg-overlay)',borderRadius:3,overflow:'hidden',minWidth:60}}>
                            <div style={{width:`${Math.min(100,pct)}%`,height:'100%',background:pct>=90?'var(--down)':pct>=70?'var(--warn)':'var(--up)',borderRadius:3}}/>
                          </div>
                          <span className="mono" style={{fontSize:11,color:'var(--text-300)',minWidth:32,textAlign:'right'}}>{pct}%</span>
                        </div>
                      </td>
                      <td>
                        <div style={{display:'flex',gap:6,whiteSpace:'nowrap'}}>
                          <button className="btn btn-sm-outline" style={{padding:'3px 8px'}} onClick={open} aria-label={`List IP subnet ${s.subnet}`}>
                            <ListIcon size={12}/> List IP
                          </button>
                          <button className="btn btn-sm-outline" style={{padding:'3px 8px'}} onClick={()=>openReserve(s)}
                            disabled={!s.tersedia} title={s.tersedia ? 'Reserve satu IP di subnet ini' : 'Tidak ada IP tersedia'}
                            aria-label={`Reserve IP di ${s.subnet}`}>
                            <Bookmark size={12}/> Reserve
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
      ) : (
        /* ── Detail IP dalam subnet ─────────────────────────────────── */
        <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
          <div style={{padding:'12px 16px',borderBottom:'1px solid var(--border-dim)',display:'flex',alignItems:'center',gap:12,flexWrap:'wrap'}}>
            <button className="btn btn-sm-ghost" onClick={()=>setOpenSubnet(null)}><ChevronLeft size={14}/> Semua Subnet</button>
            <span className="mono" style={{fontSize:14,color:'var(--cyan)',fontWeight:700}}>{openSubnet}</span>
            <span style={{fontSize:11.5,color:'var(--text-300)'}}>{detail.length} IP · {detail.filter(r=>!r.registered).length} tak terdaftar</span>
            <div style={{marginLeft:'auto',display:'flex',gap:4,flexWrap:'wrap'}}>
              {[['all','Semua'],['used','Terpakai'],['available','Tersedia'],['reserved','Reserve'],['unregistered','Tak Terdaftar']].map(([v,l])=>(
                <button key={v} onClick={()=>setDetailFilter(v)} style={{
                  padding:'4px 10px',fontSize:11,borderRadius:5,cursor:'pointer',fontFamily:'var(--font-mono)',
                  border:'1px solid '+(detailFilter===v?'var(--cyan)':'var(--border-base)'),
                  background:detailFilter===v?'var(--cyan-dim)':'transparent',
                  color:detailFilter===v?'var(--cyan)':'var(--text-300)',
                }}>{l}</button>
              ))}
            </div>
          </div>
          <div style={{overflowX:'auto'}}>
            <div className="table-container"><table className="table dtable">
              <thead><tr>
                <th>IP Address</th><th>Hostname</th><th>Device</th><th>Tipe</th>
                <th>Status</th><th>Registrasi NMS</th><th>MAC / Vendor</th><th>Last Seen</th><th>Aksi</th>
              </tr></thead>
              <tbody>
                {detailShown.length===0 && <tr><td colSpan={9} style={{textAlign:'center',padding:24,color:'var(--text-300)',fontSize:12}}>Tidak ada IP untuk filter ini.</td></tr>}
                {detailShown.sort((a,b)=>a.ip.localeCompare(b.ip,undefined,{numeric:true})).map((r,i)=>(
                  <tr key={r.ip+i}>
                    <td><span className="mono" style={{fontSize:11.5,color:r.registered?'var(--cyan)':'var(--warn)'}}>{r.ip}</span></td>
                    <td style={{fontSize:12,color:'var(--text-100)'}}>{r.hostname}</td>
                    <td style={{fontSize:12,color:'var(--text-200)'}}>{r.device}</td>
                    <td>{r.type==='—' ? <span style={{color:'var(--text-300)'}}>—</span> : <span className="tag">{r.type}</span>}</td>
                    <td>{statusBadge(r.status)}</td>
                    <td>{nmsBadge(r.registered)}</td>
                    <td><span className="mono" style={{fontSize:10.5,color:'var(--text-300)'}}>{r.registered ? '—' : `${r.mac} · ${r.vendor}`}</span></td>
                    <td><span style={{fontSize:11.5,color:'var(--text-300)'}}>{r.seen}</span></td>
                    <td>{!r.registered
                      ? <button className="btn btn-sm-outline" onClick={()=>registerToNms(r.ip)}><PlusCircle size={11}/> Daftarkan</button>
                      : <span style={{fontSize:11,color:'var(--text-300)'}}>—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        </div>
      )}

      {reserveFor && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.55)',zIndex:90,display:'flex',alignItems:'center',justifyContent:'center',padding:20}}
          onClick={e=>{ if(e.target===e.currentTarget) setReserveFor(null) }}>
          <div role="dialog" aria-modal="true" aria-label={`Reserve IP di ${reserveFor.subnet}`}
            style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:10,width:440,maxWidth:'94vw',boxShadow:'0 24px 64px rgba(0,0,0,.5)'}}>
            <div style={{padding:'14px 18px',borderBottom:'1px solid var(--border-dim)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <h2 style={{fontSize:15,fontWeight:700,color:'var(--text-100)'}}>Reserve IP</h2>
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:2}}>{reserveFor.subnet} · {reserveFor.tersedia} IP tersedia</div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={()=>setReserveFor(null)}><X size={14}/></button>
            </div>
            <div style={{padding:'16px 18px',display:'flex',flexDirection:'column',gap:12}}>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                {[['from','IP Awal *','mis. 10.2.0.1'],['to','IP Akhir *','mis. 10.2.0.15']].map(([k,l,ph])=>(
                  <label key={k} style={{display:'flex',flexDirection:'column',gap:5}}>
                    <span style={{fontSize:11,color:'var(--text-300)'}}>{l}</span>
                    <input value={resForm[k]} placeholder={ph} className="input mono"
                      onChange={e=>{ setResForm(f=>({...f,[k]:e.target.value})); setResErr('') }}
                      style={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'8px 10px',fontSize:12.5,color:'var(--text-100)'}}/>
                  </label>
                ))}
              </div>
              {[['site','Site *','mis. Jakarta Pusat'],['note','Keperluan','mis. Blok perangkat jaringan']].map(([k,l,ph])=>(
                <label key={k} style={{display:'flex',flexDirection:'column',gap:5}}>
                  <span style={{fontSize:11,color:'var(--text-300)'}}>{l}</span>
                  <input className="input" value={resForm[k]} placeholder={ph} onChange={e=>{ setResForm(f=>({...f,[k]:e.target.value})); setResErr('') }}
                    style={{background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'8px 10px',fontSize:12.5,color:'var(--text-100)'}}/>
                </label>
              ))}
              {reservePreview && (
                <div style={{fontSize:11.5,color: reservePreview.blocked.length ? 'var(--down)' : 'var(--up)',lineHeight:1.5}}>
                  {reservePreview.list.length} alamat dalam rentang ·
                  {' '}{reservePreview.fresh} akan di-reserve
                  {reservePreview.already.length ? ` · ${reservePreview.already.length} sudah reserve` : ''}
                  {reservePreview.blocked.length ? ` · ${reservePreview.blocked.length} sedang dipakai perangkat` : ''}
                </div>
              )}
              <div style={{fontSize:11,color:'var(--text-300)',lineHeight:1.5}}>
                Isi satu rentang, mis. 10.2.0.1 sampai 10.2.0.15. Untuk satu alamat saja, isi IP Awal dan IP Akhir dengan nilai sama.
                IP yang sedang dipakai perangkat tidak bisa di-reserve.
              </div>
              {resErr && <div style={{fontSize:12,color:'var(--down)'}}>{resErr}</div>}
            </div>
            <div style={{padding:'12px 18px',borderTop:'1px solid var(--border-dim)',display:'flex',justifyContent:'flex-end',gap:8}}>
              <button className="btn btn-sm-ghost" onClick={()=>setReserveFor(null)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={saveReserve}>
                <Bookmark size={12}/> Simpan Reserve{reservePreview && reservePreview.fresh > 0 ? ` (${reservePreview.fresh} IP)` : ''}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
