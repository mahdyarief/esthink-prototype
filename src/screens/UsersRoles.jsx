import { useState, useEffect, useMemo } from 'react'
import { Users as UsersIcon, Plus, Search, Shield, Trash2, Edit2, Eye, EyeOff, Check, Minus, Info, ChevronRight, ChevronDown } from 'lucide-react'
import { Users, Roles, nextCode, listTenants } from '../lib/api'
import { fmtDateTime } from '../lib/format'
import { useFocusTrap } from '../lib/a11y'
import { loadGroups, flattenTree, loadAssignments, setAssignment } from '../lib/groups'
import { RESOURCES, RESOURCE_GROUPS, ACTIONS, actionLabel, getRolePerms, setRolePerms as persistRolePerms, renameRolePerms, permSummary, defaultPermsFor, resourcesForMenus, permsFromEsthinkPreset, ESTHINK_ROLE_PRESETS } from '../lib/permissions'
import { productLicensed } from '../lib/shell'
import { OUTLETS } from '../lib/esthinkData'
const cloneP = (p) => JSON.parse(JSON.stringify(p))

// Penjelasan tiap aksi (tooltip info di tree permission).
const ACTION_HINT = {
  view:   'Melihat / membaca data pada menu ini',
  create: 'Menambah / membuat data baru',
  edit:   'Mengubah / memperbarui data',
  delete: 'Menghapus data',
  export: 'Mengunduh / ekspor data (CSV/Excel/PDF)',
}
// Checkbox 3-status: on (centang) · mixed (sebagian) · off (kosong).
function TriCheck({ state, onClick, label }) {
  return (
    <span role="checkbox" aria-checked={state === 'mixed' ? 'mixed' : state === 'on'} aria-label={label} tabIndex={0}
      onClick={onClick} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onClick() } }}
      style={{
        width:18, height:18, borderRadius:5, cursor:'pointer', flexShrink:0,
        display:'inline-flex', alignItems:'center', justifyContent:'center',
        background: state === 'off' ? 'transparent' : 'var(--up)',
        border: '1.5px solid ' + (state === 'off' ? 'var(--border-bright)' : 'var(--up)'),
        color:'#fff', transition:'all var(--t-fast)',
      }}>
      {state === 'on' && <Check size={13}/>}
      {state === 'mixed' && <Minus size={13}/>}
    </span>
  )
}

const roleColor = {
  'Super Admin':'var(--down)', 'NOC Operator':'var(--warn)',
  'Network Admin':'var(--cyan)', 'Fleet Operator':'var(--up)',
  'CFO Viewer':'var(--cyan)', 'Viewer':'var(--text-300)', 'API':'var(--text-300)',
}

// Map DB rows to the shape this screen renders.
// app_users cols: code,name,email,role,site,status,last_login,mfa
const userFromDB = u => ({ ...u, _uuid: u.id, id: u.code, last: fmtDateTime(u.last_login) })
// roles cols: name,description,user_count,color
const roleFromDB = r => ({ _uuid: r.id, role: r.name, desc: r.description, users: r.user_count, color: r.color })

const SITE_OPTIONS = ['All Sites','Jakarta Pusat','Surabaya','Bandung','Makassar','Pontianak']

// Cakupan ESOPT dan ESTHINK sengaja disimpan di dua kolom berbeda. ESOPT membatasi
// orang per site dan grup, ESTHINK per outlet; satu orang bisa sah memegang
// keduanya sekaligus. Dipaksa jadi satu kolom, salah satunya pasti dikorbankan.
// Kolom outlets menyimpan 'all' atau daftar id dipisah koma — id, bukan nama,
// supaya outlet yang berganti nama tidak memutus penugasan yang sudah ada.
const ALL_OUTLETS = 'all'
const outletIdsOf = (v) => (!v || v === ALL_OUTLETS) ? [] : String(v).split(',').map(x => x.trim()).filter(Boolean)
const outletLabel = (v) => {
  if (!v || v === ALL_OUTLETS) return 'Semua outlet'
  const names = outletIdsOf(v).map(id => OUTLETS.find(o => o.id === id)?.name).filter(Boolean)
  return names.length ? names.join(', ') : '—'
}

export default function UsersRoles({ tenantId, role, allowed, entitled }) {
  const isAdmin = role === 'super_admin'
  // Satu layar untuk dua produk: bagian yang tidak dilisensikan tenant ini tidak
  // ditampilkan sama sekali, bukan ditampilkan lalu ditolak saat disimpan.
  // Dasarnya paket TENANT, bukan menu efektif grup si admin — kalau tidak, admin
  // yang grupnya dibatasi tidak akan bisa memberi izin yang tenant-nya punya.
  const pack = entitled ?? allowed
  const hasEsopt   = productLicensed(pack, 'esopt')
  const hasEsthink = productLicensed(pack, 'esthink')
  const visibleResources = useMemo(() => resourcesForMenus(pack), [pack])
  const visibleGroups = useMemo(() => [...new Set(visibleResources.map(r => r.group))], [visibleResources])
  const [users, setUsers] = useState(null)   // null = loading
  const [roles, setRoles] = useState(null)
  const [err, setErr]     = useState(null)
  const [search, setSearch] = useState('')
  const [companyFilter, setCompanyFilter] = useState('')  // '' = semua company (super admin)
  const [tenants, setTenants] = useState([])              // daftar company (untuk pilih tujuan user)
  const [tab, setTab]     = useState('users')
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState(null)   // null = create, else user object
  const [form, setForm]   = useState({ name:'', email:'', role:'', site:'All Sites', outlets:ALL_OUTLETS, status:'active', mfa:false, group:'', password:'', password2:'' })
  const [busy, setBusy]   = useState(false)
  const [formErr, setFormErr] = useState('')   // validasi di dalam modal (mis. kata sandi)
  const [showPw, setShowPw]   = useState(false)
  // Hierarki grup + penetapan user → grup (Settings ▸ Grouping Setting).
  const [managedGroups, setManagedGroups] = useState([])
  const [userGroupMap, setUserGroupMap]   = useState({})
  const ugrp = (u) => userGroupMap[u.id] ?? u.group ?? null
  const modalRef = useFocusTrap(showModal)
  const [showRoleModal, setShowRoleModal] = useState(false)
  const [roleEditId, setRoleEditId] = useState(null)
  const [roleForm, setRoleForm] = useState({ name:'', desc:'', color:'#00CFFF' })
  const [roleInitColor, setRoleInitColor] = useState('#00CFFF')
  const [roleInitName, setRoleInitName] = useState('')
  const [permMatrix, setPermMatrix] = useState({})
  const [expandedRes, setExpandedRes] = useState(new Set())  // tree permission: default tertutup (banyak halaman)
  const toggleExpand = (k) => setExpandedRes(s => { const x = new Set(s); x.has(k) ? x.delete(k) : x.add(k); return x })
  const roleModalRef = useFocusTrap(showRoleModal)

  const load = () => {
    // Admin Console memanggil layar ini tanpa tenant tertentu: yang ditampilkan
    // seluruh company sekaligus, jadi tidak ada satu tenantId untuk ditunggu.
    if (!tenantId && !isAdmin) return
    if (isAdmin) {
      listTenants()
        .then(async (tnts) => {
          setTenants(tnts || [])
          const perTenant = await Promise.all((tnts || []).map(async t => ({
            users: await Users.list(t.id)
              .then(d => d.map(u => ({ ...userFromDB(u), _company: t.name, _tenantId: t.id })))
              .catch(() => []),
            // Role juga diambil per tenant. Tanpa ini, dropdown Role saat menambah
            // pengguna akan menawarkan role milik company lain — nama role sah di
            // satu tenant belum tentu ada di tenant tujuan.
            roles: await Roles.list(t.id)
              .then(d => d.map(r => ({ ...roleFromDB(r), _tenantId: t.id })))
              .catch(() => []),
          })))
          setUsers(perTenant.flatMap(x => x.users))
          setRoles(perTenant.flatMap(x => x.roles))
        })
        .catch(e => setErr(e.message))
    } else {
      Users.list(tenantId).then(d => setUsers(d.map(userFromDB))).catch(e => setErr(e.message))
      Roles.list(tenantId).then(d => setRoles(d.map(roleFromDB))).catch(e => setErr(e.message))
    }
  }
  useEffect(() => {
    setUsers(null); setRoles(null); setErr(null); load()
    setManagedGroups(loadGroups(tenantId)); setUserGroupMap(loadAssignments(tenantId, 'user'))
  }, [tenantId])

  useEffect(() => {
    if (!showModal) return
    const h = e => { if (e.key === 'Escape') setShowModal(false) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [showModal])

  const setField = (k, v) => setForm(f => ({ ...f, [k]: v }))

  // Grup yang ditawarkan form: ikut company tujuan saat lintas tenant.
  const formGroups = useMemo(
    () => (isAdmin ? loadGroups(form.company || tenantId) : managedGroups),
    [isAdmin, form.company, tenantId, managedGroups])

  const openCreate = () => {
    // Lintas tenant tidak punya "tenant sekarang", jadi company tujuan default ke
    // yang pertama di daftar — sama dengan yang ditampilkan dropdown-nya. Tanpa
    // ini form terlihat memilih sebuah company padahal nilainya kosong, dan
    // dropdown Role ikut kosong karena tidak ada tenant yang cocok.
    const co = isAdmin ? (tenants[0]?.id ?? tenantId) : tenantId
    const firstRole = (roles ?? []).find(r => !isAdmin || r._tenantId === co)?.role || ''
    setEditing(null); setFormErr(''); setShowPw(false)
    setForm({ name:'', email:'', role:firstRole, site:'All Sites', outlets:ALL_OUTLETS, status:'active', mfa:false, group:'', company: co, password:'', password2:'' })
    setShowModal(true)
  }

  const openEdit = (u) => {
    setEditing(u); setFormErr(''); setShowPw(false)
    setForm({ name:u.name, email:u.email, role:u.role, site:u.site || 'All Sites', outlets:u.outlets || ALL_OUTLETS, status:u.status, mfa:!!u.mfa, group: ugrp(u) || '', company: u._tenantId || tenantId, password:'', password2:'' })
    setShowModal(true)
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.email.trim() || busy) return
    if (isAdmin && !form.company) { setFormErr('Pilih company tujuan lebih dulu.'); return }
    // Validasi kata sandi — wajib saat buat baru; saat edit opsional (kosong = tidak diubah).
    const pw = form.password || '', pw2 = form.password2 || ''
    if (!editing || pw || pw2) {
      if (pw.length < 8) { setFormErr('Kata sandi minimal 8 karakter.'); return }
      if (pw !== pw2)    { setFormErr('Konfirmasi kata sandi tidak cocok.'); return }
    }
    setFormErr('')
    setBusy(true)
    // Super Admin bisa pilih company tujuan; company user selalu tenant-nya sendiri.
    const targetTid = (isAdmin && form.company) ? form.company : tenantId
    try {
      if (editing) {
        await Users.update(editing._uuid, {
          name: form.name, email: form.email, role: form.role,
          site: form.site || 'All Sites', outlets: form.outlets || ALL_OUTLETS,
          status: form.status, mfa: !!form.mfa,
          ...(isAdmin ? { tenant_id: targetTid } : {}),   // pindah company bila diubah
        })
        const m = setAssignment(targetTid, 'user', editing.id, form.group || null)
        if (targetTid === tenantId) setUserGroupMap({ ...m })
      } else {
        const code = await nextCode(targetTid, 'app_users', 'USR')
        await Users.create(targetTid, {
          code, name: form.name, email: form.email, role: form.role,
          site: form.site || 'All Sites', outlets: form.outlets || ALL_OUTLETS,
          status: 'active', mfa: false,
        })
        const m = setAssignment(targetTid, 'user', code, form.group || null)
        if (targetTid === tenantId) setUserGroupMap({ ...m })
      }
      load()
      setShowModal(false)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const openRoleAdd = () => {
    setRoleEditId(null); setRoleInitName(''); setRoleInitColor('#00CFFF')
    setRoleForm({ name:'', desc:'', color:'#00CFFF' })
    setPermMatrix(defaultPermsFor(''))
    setShowRoleModal(true)
  }
  const openRoleEdit = (r) => {
    const c = r.color || '#00CFFF'
    setRoleEditId(r._uuid); setRoleInitName(r.role); setRoleInitColor(c)
    setRoleForm({ name: r.role, desc: r.desc || '', color: c })
    setPermMatrix(cloneP(getRolePerms(tenantId, r.role)))
    setShowRoleModal(true)
  }
  const togglePerm = (resKey, actKey) => setPermMatrix(m => ({ ...m, [resKey]: { ...(m[resKey] || {}), [actKey]: !(m[resKey]?.[actKey]) } }))
  const toggleRowAll = (res) => setPermMatrix(m => {
    const row = m[res.key] || {}; const all = res.actions.every(a => row[a])
    const nv = { ...row }; res.actions.forEach(a => { nv[a] = !all }); return { ...m, [res.key]: nv }
  })

  const saveRole = async () => {
    if (!roleForm.name.trim() || busy) return
    setBusy(true)
    try {
      if (roleEditId) {
        const patch = { name: roleForm.name, description: roleForm.desc }
        if (roleForm.color && roleForm.color !== roleInitColor) patch.color = roleForm.color
        await Roles.update(roleEditId, patch)
        if (roleInitName && roleInitName !== roleForm.name) renameRolePerms(tenantId, roleInitName, roleForm.name)
      } else {
        await Roles.create(tenantId, { name: roleForm.name, description: roleForm.desc, color: roleForm.color, user_count: 0 })
      }
      persistRolePerms(tenantId, roleForm.name, permMatrix)   // simpan permission matrix
      load()
      setShowRoleModal(false)
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  const handleDelete = async (u) => {
    if (!confirm(`Hapus pengguna ${u.name}?`)) return
    try { await Users.remove(u._uuid); load() }
    catch (e) { setErr(e.message) }
  }

  // Status · Nama · Email · Role · Grup · MFA · Login · Aksi = 8, plus kolom opsional.
  const colCount = 8 + (isAdmin ? 1 : 0) + (hasEsopt ? 1 : 0) + (hasEsthink ? 1 : 0)
  const userRows = users ?? []
  const roleRows = roles ?? []

  const companies = isAdmin ? [...new Set(userRows.map(u => u._company).filter(Boolean))].sort() : []
  const filtered = userRows.filter(u => {
    const q = search.toLowerCase()
    const matchQ = !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.role.toLowerCase().includes(q) || (u._company || '').toLowerCase().includes(q)
    const matchCo = !companyFilter || u._company === companyFilter
    return matchQ && matchCo
  })

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Users & Roles</h1>
          <div className="page-sub">{userRows.filter(u=>u.status==='active').length} pengguna aktif{isAdmin ? ` · ${companies.length} company (lintas tenant)` : ` · ${roleRows.length} role terdefinisi`}</div>
        </div>
        <button className="btn btn-sm-primary" onClick={openCreate}><Plus size={13}/> Tambah Pengguna</button>
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { label:'Total Pengguna',    val:userRows.length,                              c:'c-cyan', color:'var(--cyan)' },
          { label:'Aktif',             val:userRows.filter(u=>u.status==='active').length, c:'c-up', color:'var(--up)' },
          { label:'MFA Aktif',         val:userRows.filter(u=>u.mfa).length,             c:'c-up',  color:'var(--up)' },
          { label:'Non-aktif',         val:userRows.filter(u=>u.status==='inactive').length, c:'c-warn', color:'var(--warn)' },
        ].map(k=>(
          <div key={k.label} className={`kpi ${k.c}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <UsersIcon size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{display:'flex',alignItems:'center',gap:0,borderBottom:'1px solid var(--border-dim)',padding:'0 16px'}}>
          {(isAdmin ? [['users','Pengguna']] : [['users','Pengguna'],['roles','Role & Permissions']]).map(([v,l])=>(
            <button key={v} onClick={()=>setTab(v)} style={{
              padding:'11px 16px',background:'transparent',border:'none',
              borderBottom:tab===v?'2px solid var(--cyan)':'2px solid transparent',
              color:tab===v?'var(--cyan)':'var(--text-300)',
              cursor:'pointer',fontSize:12.5,fontFamily:'var(--font-mono)',transition:'all var(--t-fast)',marginBottom:-1,
            }}>{l}</button>
          ))}
          {tab==='users' && (
            <div style={{marginLeft:'auto',display:'flex',alignItems:'center',gap:8,padding:'8px 0'}}>
              {isAdmin && (
                <select className="select w-full" aria-label="Filter company" value={companyFilter} onChange={e=>setCompanyFilter(e.target.value)}
                  style={{fontSize:11.5,padding:'5px 8px',background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',color:'var(--text-100)',cursor:'pointer'}}>
                  <option value="">Semua Company</option>
                  {companies.map(c=><option key={c} value={c}>{c}</option>)}
                </select>
              )}
              <div style={{position:'relative'}}>
                <Search size={12} style={{position:'absolute',left:10,top:'50%',transform:'translateY(-50%)',color:'var(--text-300)'}}/>
                <input className="input" aria-label="Cari pengguna" style={{paddingLeft:28,width:220,fontSize:11.5}} placeholder="Cari nama, email, role..."
                  value={search} onChange={e=>setSearch(e.target.value)}/>
              </div>
            </div>
          )}
        </div>

        {tab === 'users' ? (
          <div style={{overflowX:'auto'}}>
            <div className="table-container"><table className="table dtable">
              <thead><tr>
                <th>Status</th>{isAdmin && <th>Company</th>}<th>Nama</th><th>Email / Username</th><th>Role</th>
                {hasEsopt && <th>Site</th>}{hasEsthink && <th>Outlet</th>}<th>Grup</th><th>MFA</th><th>Login Terakhir</th><th>Aksi</th>
              </tr></thead>
              <tbody>
                {users === null && (
                  <tr><td colSpan={colCount} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                    {err ? `Gagal memuat: ${err}` : 'Memuat data…'}
                  </td></tr>
                )}
                {users !== null && filtered.length === 0 && (
                  <tr><td colSpan={colCount} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                    Tidak ada pengguna
                  </td></tr>
                )}
                {filtered.map(u=>(
                  <tr key={u._uuid}>
                    <td><span className={`dot ${u.status==='active'?'up':'warn'}`} style={{marginLeft:6}}/></td>
                    {isAdmin && <td><span className="badge badge-cyan" style={{fontSize:9.5}}>{u._company || '—'}</span></td>}
                    <td>
                      <div style={{fontWeight:500,color:'var(--text-100)'}}>{u.name}</div>
                      <div style={{fontSize:11,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>{u.id}</div>
                    </td>
                    <td style={{fontFamily:'var(--font-mono)',fontSize:11.5,color:'var(--cyan)'}}>{u.email}</td>
                    <td>
                      <span style={{
                        fontSize:11,fontWeight:600,fontFamily:'var(--font-mono)',
                        color:roleColor[u.role]||'var(--text-200)',
                        background:'var(--bg-overlay)',padding:'2px 7px',borderRadius:4,
                      }}>{u.role}</span>
                    </td>
                    {hasEsopt && <td style={{fontSize:12,color:'var(--text-200)'}}>{u.site}</td>}
                    {hasEsthink && (
                      <td style={{fontSize:12,color: (!u.outlets || u.outlets === ALL_OUTLETS) ? 'var(--text-300)' : 'var(--text-200)'}}>
                        {outletLabel(u.outlets)}
                      </td>
                    )}
                    <td>{ugrp(u) ? <span style={{fontSize:12,color:'var(--text-200)'}}>{ugrp(u)}</span> : <span style={{color:'var(--text-300)',fontSize:11}}>—</span>}</td>
                    <td>
                      {u.mfa
                        ? <span className="badge badge-up">ON</span>
                        : <span className="badge badge-warn">OFF</span>
                      }
                    </td>
                    <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{u.last}</td>
                    <td onClick={e=>e.stopPropagation()}>
                      <div style={{display:'flex',gap:4}}>
                        <button className="btn btn-sm-ghost" aria-label="Edit" onClick={()=>openEdit(u)}><Edit2 size={11}/></button>
                        <button className="btn btn-sm-ghost" aria-label="Hapus" style={{color:'var(--down)'}} onClick={()=>handleDelete(u)}><Trash2 size={11}/></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        ) : (
          <div style={{padding:16,display:'grid',gap:10}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <span style={{fontSize:11.5,color:'var(--text-300)'}}>{roleRows.length} role · RBAC — atur permission per role</span>
              <button className="btn btn-sm-primary" onClick={openRoleAdd}><Plus size={12}/> Tambah Role</button>
            </div>
            {roles === null && (
              <div style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                {err ? `Gagal memuat: ${err}` : 'Memuat data…'}
              </div>
            )}
            {roles !== null && roleRows.length === 0 && (
              <div style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                Tidak ada role
              </div>
            )}
            {roleRows.map(r=>{
              const sum = permSummary(getRolePerms(tenantId, r.role))
              return (
              <div key={r._uuid} style={{display:'flex',alignItems:'center',gap:14,padding:'12px 16px',background:'var(--bg-overlay)',borderRadius:6,border:'1px solid var(--border-dim)'}}>
                <Shield size={18} style={{color:r.color,flexShrink:0}}/>
                <div style={{flex:1}}>
                  <div style={{fontSize:13,fontWeight:600,color:r.color,marginBottom:3}}>{r.role}</div>
                  <div style={{fontSize:11.5,color:'var(--text-300)'}}>{r.desc}</div>
                  <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:3,fontFamily:'var(--font-mono)'}}>🔑 {sum.count} izin · {sum.resources} menu dapat dilihat</div>
                </div>
                <div style={{textAlign:'right'}}>
                  <div style={{fontSize:18,fontWeight:700,color:'var(--text-100)'}}>{r.users}</div>
                  <div style={{fontSize:10,color:'var(--text-300)'}}>pengguna</div>
                </div>
                <button className="btn btn-sm-outline" onClick={()=>openRoleEdit(r)}><Edit2 size={11}/> Edit & Permission</button>
              </div>
            )})}
          </div>
        )}
      </div>

      {/* Add User Modal */}
      {showModal && (
        <div style={{position:'fixed',inset:0,zIndex:90,background:'rgba(0,0,0,.6)',display:'flex',alignItems:'center',justifyContent:'center'}}
          onClick={()=>setShowModal(false)}>
          <div ref={modalRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={editing ? 'Edit Pengguna' : 'Tambah Pengguna'} style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',width:420,padding:24}}
            onClick={e=>e.stopPropagation()}>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:20}}>
              <h2 style={{fontSize:15,fontWeight:700}}>{editing ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}</h2>
              <button className="btn btn-sm-ghost" onClick={()=>setShowModal(false)}>✕</button>
            </div>
            <div style={{display:'flex',flexDirection:'column',gap:12}}>
              {isAdmin && (
                <div>
                  <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>Company (tenant tujuan)</div>
                  <select className="select w-full" aria-label="Company" style={{width:'100%'}} value={form.company || ''} onChange={e=>{
                    const co = e.target.value
                    const first = roleRows.find(r => r._tenantId === co)?.role || ''
                    setForm(f => ({ ...f, company: co, role: first, group: '' }))
                  }}>
                    {tenants.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
              )}
              <div>
                <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>Nama Lengkap</div>
                <input className="input" type="text" aria-label="Nama Lengkap" placeholder="Ahmad Wijaya" style={{width:'100%'}}
                  value={form.name} onChange={e=>setField('name', e.target.value)}/>
              </div>
              <div>
                <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>Email</div>
                <input className="input" type="email" aria-label="Email" placeholder="user@lintastol" style={{width:'100%'}}
                  value={form.email} onChange={e=>setField('email', e.target.value)}/>
              </div>
              <div>
                <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>
                  {editing ? 'Kata Sandi Baru' : 'Kata Sandi'}
                  {editing && <span style={{fontWeight:400}}> · kosongkan bila tidak diubah</span>}
                </div>
                <div style={{position:'relative'}}>
                  <input className="input" type={showPw ? 'text' : 'password'} aria-label="Kata Sandi" placeholder="Min. 8 karakter" autoComplete="new-password"
                    style={{width:'100%', paddingRight:34}} value={form.password} onChange={e=>setField('password', e.target.value)}/>
                  <button type="button" aria-label={showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={()=>setShowPw(s=>!s)}
                    style={{position:'absolute', right:8, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', cursor:'pointer', color:'var(--text-300)', padding:2, display:'flex'}}>
                    {showPw ? <EyeOff size={14}/> : <Eye size={14}/>}
                  </button>
                </div>
              </div>
              <div>
                <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>Konfirmasi Kata Sandi</div>
                <input className="input" type={showPw ? 'text' : 'password'} aria-label="Konfirmasi Kata Sandi" placeholder="Ulangi kata sandi" autoComplete="new-password"
                  style={{width:'100%'}} value={form.password2} onChange={e=>setField('password2', e.target.value)}/>
              </div>
              <div>
                <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>Role</div>
                <select className="select w-full" aria-label="Role" style={{width:'100%'}} value={form.role} onChange={e=>setField('role', e.target.value)}>
                  {roleRows.filter(r => !isAdmin || r._tenantId === (form.company || tenantId))
                    .map(r=><option key={r._uuid}>{r.role}</option>)}
                </select>
              </div>
              {hasEsopt && (
                <div>
                  <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>Site{hasEsthink && ' · ESOPT'}</div>
                  <select className="select w-full" aria-label="Site" style={{width:'100%'}} value={form.site} onChange={e=>setField('site', e.target.value)}>
                    {SITE_OPTIONS.map(s=><option key={s}>{s}</option>)}
                  </select>
                </div>
              )}
              {hasEsthink && (
                <div>
                  <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>Cakupan Outlet{hasEsopt && ' · ESTHINK'}</div>
                  <select className="select w-full" aria-label="Cakupan Outlet" style={{width:'100%'}}
                    value={form.outlets === ALL_OUTLETS ? 'all' : 'pick'}
                    onChange={e=>setField('outlets', e.target.value === 'all' ? ALL_OUTLETS : '')}>
                    <option value="all">Semua outlet</option>
                    <option value="pick">Outlet tertentu…</option>
                  </select>
                  {form.outlets !== ALL_OUTLETS && (
                    <div style={{marginTop:8, maxHeight:132, overflowY:'auto', border:'1px solid var(--border-dim)', borderRadius:6, padding:'6px 8px'}}>
                      {OUTLETS.map(o=>{
                        const ids = outletIdsOf(form.outlets)
                        const on = ids.includes(o.id)
                        return (
                          <label key={o.id} style={{display:'flex', alignItems:'center', gap:8, padding:'3px 0', fontSize:12, cursor:'pointer'}}>
                            <input className="input" type="checkbox" checked={on} style={{width:'auto'}}
                              onChange={()=>setField('outlets', (on ? ids.filter(x=>x!==o.id) : [...ids, o.id]).join(','))}/>
                            <span style={{color:'var(--text-200)'}}>{o.name}</span>
                            <span style={{marginLeft:'auto', fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)'}}>{o.code}</span>
                          </label>
                        )
                      })}
                      {outletIdsOf(form.outlets).length === 0 && (
                        <div style={{fontSize:10.5, color:'var(--warn)', marginTop:4}}>Belum ada outlet dipilih — pengguna tidak akan melihat data apa pun.</div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div>
                <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>Grup</div>
                <select className="select w-full" aria-label="Grup" style={{width:'100%'}} value={form.group} onChange={e=>setField('group', e.target.value)}>
                  <option value="">— Tanpa grup —</option>
                  {flattenTree(formGroups).map(g=><option key={g.id} value={g.name}>{`${'  '.repeat(g.depth)}${g.name}`}</option>)}
                  {form.group && !formGroups.some(g=>g.name===form.group) && <option value={form.group}>{form.group}</option>}
                </select>
                {formGroups.length === 0 && (
                  <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:4}}>Belum ada grup — buat dulu di Settings ▸ Grouping Setting.</div>
                )}
              </div>
              {editing && (
                <>
                  <div>
                    <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>Status</div>
                    <select className="select w-full" aria-label="Status" style={{width:'100%'}} value={form.status} onChange={e=>setField('status', e.target.value)}>
                      <option value="active">active</option>
                      <option value="inactive">inactive</option>
                    </select>
                  </div>
                  <div>
                    <div style={{fontSize:11.5,color:'var(--text-300)',marginBottom:5}}>MFA</div>
                    <select className="select w-full" aria-label="MFA" style={{width:'100%'}} value={form.mfa ? 'on' : 'off'} onChange={e=>setField('mfa', e.target.value === 'on')}>
                      <option value="on">ON</option>
                      <option value="off">OFF</option>
                    </select>
                  </div>
                </>
              )}
            </div>
            {formErr && <div style={{marginTop:14, fontSize:11.5, color:'var(--down)'}}>⚠ {formErr}</div>}
            <div style={{display:'flex',gap:8,marginTop: formErr?10:20,justifyContent:'flex-end'}}>
              <button className="btn btn-sm-outline" onClick={()=>setShowModal(false)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={handleSave} disabled={busy}>Simpan</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Role Modal */}
      {showRoleModal && (
        <div style={{position:'fixed',inset:0,zIndex:90,background:'rgba(0,0,0,.6)',display:'flex',alignItems:'center',justifyContent:'center'}}
          onClick={()=>setShowRoleModal(false)}>
          <div ref={roleModalRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={roleEditId ? 'Edit Role' : 'Tambah Role'}
            style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',width:560,maxHeight:'92vh',overflowY:'auto',padding:24}}
            onClick={e=>e.stopPropagation()}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:18}}>
              <h2 style={{fontSize:15,fontWeight:700}}>{roleEditId ? 'Edit Role & Permission' : 'Tambah Role & Permission'}</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={()=>setShowRoleModal(false)}>✕</button>
            </div>
            <div style={{marginBottom:14}}>
              <label htmlFor="role-name" style={{display:'block',fontSize:11,color:'var(--text-300)',marginBottom:5}}>Nama Role</label>
              <input className="input" id="role-name" value={roleForm.name} onChange={e=>setRoleForm(f=>({...f,name:e.target.value}))}
                style={{width:'100%',background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'8px 10px',fontSize:12.5,color:'var(--text-100)',boxSizing:'border-box'}}/>
            </div>
            <div style={{marginBottom:14}}>
              <label htmlFor="role-desc" style={{display:'block',fontSize:11,color:'var(--text-300)',marginBottom:5}}>Deskripsi</label>
              <input className="input" id="role-desc" value={roleForm.desc} onChange={e=>setRoleForm(f=>({...f,desc:e.target.value}))}
                style={{width:'100%',background:'var(--bg-overlay)',border:'1px solid var(--border-base)',borderRadius:'var(--radius)',padding:'8px 10px',fontSize:12.5,color:'var(--text-100)',boxSizing:'border-box'}}/>
            </div>
            <div style={{marginBottom:18}}>
              <label htmlFor="role-color" style={{display:'block',fontSize:11,color:'var(--text-300)',marginBottom:5}}>Warna</label>
              <div style={{display:'flex',alignItems:'center',gap:10}}>
                <input className="input" id="role-color" type="color" value={roleForm.color} onChange={e=>setRoleForm(f=>({...f,color:e.target.value}))}
                  style={{width:44,height:32,background:'none',border:'1px solid var(--border-base)',borderRadius:6,cursor:'pointer'}}/>
                <span className="mono" style={{fontSize:12,color:'var(--text-300)'}}>{roleForm.color}</span>
              </div>
            </div>

            {hasEsthink && (
              <div style={{marginBottom:16}}>
                <label htmlFor="role-preset" style={{display:'block',fontSize:11,color:'var(--text-300)',marginBottom:5}}>Preset ESTHINK</label>
                <select className="select w-full" id="role-preset" defaultValue="" style={{width:'100%'}}
                  onChange={e=>{ if (e.target.value) { setPermMatrix(permsFromEsthinkPreset(e.target.value)); e.target.value = '' } }}>
                  <option value="">— pilih untuk mengisi centangan di bawah —</option>
                  {Object.entries(ESTHINK_ROLE_PRESETS).map(([id, pr]) => (
                    <option key={id} value={id}>{pr.label} · {pr.scope}</option>
                  ))}
                </select>
                <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:4}}>
                  Mengikuti matriks kapabilitas PRD §16. Centangan tetap bisa diubah manual setelahnya.
                </div>
              </div>
            )}

            {/* Permission tree (RBAC) — menu (induk) → aksi (anak), induk tri-state */}
            <div style={{marginBottom:16}}>
              <div style={{display:'flex', alignItems:'center', marginBottom:8, gap:8}}>
                <Shield size={13} style={{color:'var(--cyan)'}}/>
                <span style={{fontSize:12, fontWeight:600, color:'var(--text-100)'}}>Permissions</span>
                <span style={{fontSize:10.5, color:'var(--text-300)'}}>· centang izin per menu (induk mencakup semua aksi)</span>
                <button type="button" className="btn btn-sm-ghost" style={{marginLeft:'auto', fontSize:10.5, padding:'2px 8px'}}
                  onClick={()=>setExpandedRes(prev => prev.size === visibleResources.length ? new Set() : new Set(visibleResources.map(r=>r.key)))}>
                  {expandedRes.size === visibleResources.length ? 'Tutup semua' : 'Buka semua'}
                </button>
              </div>
              <div style={{border:'1px solid var(--border-dim)', borderRadius:8, padding:'4px 2px', maxHeight:'42vh', overflowY:'auto'}}>
                {visibleGroups.map(group => (
                  <div key={group}>
                    <div style={{padding:'8px 8px 3px', fontSize:9.5, fontWeight:700, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.07em'}}>{group}</div>
                    {visibleResources.filter(r => r.group === group).map(res=>{
                      const row = permMatrix[res.key] || {}
                      const onN = res.actions.filter(a=>row[a]).length
                      const state = onN === 0 ? 'off' : onN === res.actions.length ? 'on' : 'mixed'
                      const open = expandedRes.has(res.key)
                      return (
                        <div key={res.key}>
                          <div style={{display:'flex', alignItems:'center', gap:8, padding:'5px 8px'}}>
                            <button type="button" onClick={()=>toggleExpand(res.key)} aria-label={open?'Tutup':'Buka'} aria-expanded={open}
                              style={{background:'none', border:'none', cursor:'pointer', color:'var(--text-300)', display:'flex', padding:0, width:16}}>
                              <ChevronRight size={14} style={{transform: open?'rotate(90deg)':'none', transition:'transform var(--t-fast)'}}/>
                            </button>
                            <TriCheck state={state} onClick={()=>toggleRowAll(res)} label={`${res.label} — semua`}/>
                            <span style={{fontSize:12.5, fontWeight:500, color:'var(--text-100)', cursor:'pointer'}} onClick={()=>toggleExpand(res.key)}>{res.label}</span>
                            <span style={{marginLeft:'auto', fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)'}}>{onN}/{res.actions.length}</span>
                          </div>
                          {open && res.actions.map(aKey=>(
                            <div key={aKey} style={{display:'flex', alignItems:'center', gap:8, padding:'4px 8px 4px 40px'}}>
                              <span style={{width:1, alignSelf:'stretch', background:'var(--border-dim)', marginLeft:6, marginRight:8}}/>
                              <TriCheck state={row[aKey] ? 'on' : 'off'} onClick={()=>togglePerm(res.key, aKey)} label={`${res.label} — ${actionLabel(aKey)}`}/>
                              <span style={{fontSize:12.5, color:'var(--text-200)'}}>{actionLabel(aKey)}</span>
                              <span title={ACTION_HINT[aKey]} style={{cursor:'help', color:'var(--text-300)', display:'flex'}}><Info size={12}/></span>
                            </div>
                          ))}
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div style={{display:'flex',justifyContent:'flex-end',gap:8}}>
              <button className="btn btn-sm-outline" onClick={()=>setShowRoleModal(false)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={saveRole} disabled={busy}>Simpan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
