import { useState, useEffect, useMemo } from 'react'
import {
  HardDrive, CheckCircle, AlertTriangle, RefreshCw, Play, Clock, Plus, X, Download, Lock, Info,
  ChevronRight, ExternalLink, Server, Pencil, FileText, Check,
} from 'lucide-react'
import { BackupJobs, DRPlans, Assets, nextCode } from '../lib/api'
import {
  versionsOfJob, addVersion, recordBackup, downloadConfig, VERSION_STATUS,
} from '../lib/backupHistory'

const INP = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const VENDORS = ['Cisco', 'Fortinet']   // MVP scope
const SCHEDULES = ['Harian 02:00', 'Mingguan (Minggu 03:00)', 'Bulanan (Tgl 1, 04:00)']   // manual = tombol Run di tabel
const EMPTY_JOB = { name:'', vendor:'Cisco', asset:'', target:'', method:'SSH', username:'', password:'', enable:'', schedule:'Harian 02:00' }

// Konfigurasi contoh (mock) untuk job yang belum punya riwayat versi.
const mockConfig = (j) => j.vendor === 'Fortinet'
  ? `#config-version=FGT-7.4\n#backup: ${j.name} (${j.target})\nconfig system global\n  set hostname "${j.name}"\nend\nconfig firewall policy\n  edit 1\n    set srcintf "port1"\n    set action accept\n  next\nend\n`
  : `! Cisco IOS config backup — ${j.name} (${j.target})\n!\nhostname ${j.name}\n!\ninterface GigabitEthernet0/0\n ip address dhcp\n no shutdown\n!\nline vty 0 4\n transport input ssh\n!\nend\n`

// Map DB rows to the shape this screen renders.
// DB backup_jobs: code,name,asset,target,type,schedule,size,duration,status,last_run,next_run
const backupFromDB = b => ({ ...b, _uuid: b.id, id: b.code, last: b.last_run, next: b.next_run })
// DB dr_plans: code,plan,rto,rpo,tier,tested,status
const drFromDB = p => ({ ...p, _uuid: p.id })

const statusBadge = {
  success: <span className="badge badge-up">Sukses</span>,
  failed:  <span className="badge badge-critical">Gagal</span>,
  running: <span className="badge badge-warn" style={{display:'flex',alignItems:'center',gap:4}}><RefreshCw size={10} style={{animation:'spin 1.2s linear infinite'}}/> Berjalan</span>,
}

/** Unduh satu versi config sebagai .cfg. */
const downloadVersion = (job, version) => downloadConfig(job, version, mockConfig(job))

export default function BackupDR({ tenantId, onNavigate, navParams }) {
  const [activeTab, setActiveTab] = useState('backup')
  const [runningId, setRunningId] = useState(null)
  const [testingId, setTestingId] = useState(null)
  const [backups, setBackups] = useState(null)
  const [drPlans, setDrPlans] = useState(null)
  const [err, setErr] = useState(null)
  // Buat Backup Job (device config backup — MVP Cisco/Fortinet)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY_JOB)
  const [saving, setSaving] = useState(false)
  const [versionTick, setVersionTick] = useState(0)       // pemicu muat ulang riwayat
  const [editing, setEditing] = useState(null)            // job yang sedang diedit; null = mode tambah
  const [detail, setDetail] = useState(null)              // job yang hasil backup-nya dibuka
  const [note, setNote] = useState(null)                  // hasil Run terakhir (berubah / tidak)
  // Aset dari registry — untuk memilih perangkat sesuai vendor (Cisco/Fortinet).
  const [assetList, setAssetList] = useState([])
  useEffect(() => { if (tenantId) Assets.list(tenantId).then(d => setAssetList((d||[]).map(a => ({ code:a.code, name:a.name||a.code, ip:a.ip, vendor:a.vendor||'', site:a.site||'', model:a.model||'' })))).catch(()=>{}) }, [tenantId])

  const load = () => {
    if (!tenantId) return
    BackupJobs.list(tenantId).then(d=>setBackups(d.map(backupFromDB))).catch(e=>setErr(e.message))
    DRPlans.list(tenantId).then(d=>setDrPlans(d.map(drFromDB))).catch(e=>setErr(e.message))
  }
  useEffect(()=>{ setBackups(null); setDrPlans(null); setErr(null); setDetail(null); load() }, [tenantId])

  const backupRows = backups ?? []
  const drRows = drPlans ?? []

  // Datang dari Asset Registry — buka panel hasil backup job yang dimaksud.
  useEffect(() => {
    const code = navParams?.jobId
    if (!code || !backupRows.length) return
    const j = backupRows.find(x => x.id === code)
    if (j) { setActiveTab('backup'); setDetail(j) }
  }, [navParams, backups])

  useEffect(() => {
    if (!detail) return
    const h = e => { if (e.key === 'Escape') setDetail(null) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [detail])

  // Panel detail memegang salinan job, jadi ikut disegarkan tiap data dimuat
  // ulang — kalau tidak, waktu "Diperiksa" di panel basi sehabis Run.
  useEffect(() => {
    if (!detail || !backups) return
    const fresh = backupRows.find(x => x._uuid === detail._uuid)
    if (fresh && fresh !== detail) setDetail(fresh)
  }, [backups])

  const assetOf = (job) => assetList.find(a => a.code === job?.asset)

  // Riwayat versi SELURUH job, dikelompokkan per kode job. Dihitung sekali di
  // sini supaya tabel tidak membaca localStorage berulang tiap baris.
  const jobVersions = useMemo(() => {
    const map = {}
    for (const j of backupRows) map[j.id] = versionsOfJob(tenantId, j.id)
    return map
  }, [backups, tenantId, versionTick])

  const triggerBackup = async (job) => {
    if (runningId) return
    setRunningId(job.id)
    try {
      await BackupJobs.update(job._uuid, { status:'running' })
      load()
      const now = new Date().toLocaleString('sv-SE', { timeZone:'Asia/Jakarta' }).slice(0,16)
      await new Promise(r=>setTimeout(r, 3000))
      await BackupJobs.update(job._uuid, { status:'success', last_run: now })
      // Perangkat selalu ditarik, tapi hasilnya hanya disimpan kalau config
      // benar-benar berbeda dari hasil tersimpan terakhir. Kalau sama, yang
      // diperbarui cuma waktu periksa — daftar hasil tidak bertambah.
      const prev = versionsOfJob(tenantId, job.id).find(v => v.content)
      const fresh = prev?.content || mockConfig(job)
      const { changed } = recordBackup(tenantId, job.id, fresh, now, {
        size: job.size && job.size !== '—' ? job.size : '18 KB',
        duration: '00:31',
        note: 'Perubahan terdeteksi saat backup manual',
      })
      setNote(changed
        ? { tone:'up', text:`${job.name}: config berubah — hasil baru disimpan (${now}).` }
        : { tone:'info', text:`${job.name}: config tidak berubah sejak ${prev?.ts || 'backup terakhir'} — tidak ada hasil baru disimpan.` })
      setVersionTick(t => t + 1)
      load()
    } catch(e) {
      setErr(e.message)
    } finally {
      setRunningId(null)
    }
  }

  const testPlan = async (plan) => {
    if (testingId) return
    setTestingId(plan._uuid)
    try {
      const today = new Date().toLocaleDateString('sv-SE', { timeZone:'Asia/Jakarta' })
      await DRPlans.update(plan._uuid, { tested: today, status:'ok' })
      load()
    } catch(e) {
      setErr(e.message)
    } finally {
      setTestingId(null)
    }
  }

  // Field yang boleh berubah saat EDIT. Sengaja TIDAK memuat: code, asset,
  // vendor, dan type — keempatnya mengikat riwayat hasil backup ke satu
  // perangkat. Kalau bisa dipindah, hasil backup perangkat A tiba-tiba jadi
  // milik perangkat B dan jejak auditnya rusak. Perangkat diganti unit =
  // buat job baru, bukan edit job lama.
  const closeForm = () => { setShowForm(false); setEditing(null); setForm(EMPTY_JOB); setErr(null) }

  const openEdit = (j) => {
    setEditing(j)
    setForm({
      name: j.name || '', vendor: j.vendor || 'Cisco', asset: j.asset || '',
      target: j.target || '', method: j.method || 'SSH',
      username: j.username || '', password: '', enable: '',
      schedule: j.schedule || SCHEDULES[0],
    })
    setErr(null); setShowForm(true)
  }

  const saveEdit = async () => {
    if (saving) return
    if (!form.name.trim() || !form.target.trim()) { setErr('Nama job & perangkat/host wajib diisi'); return }
    setSaving(true); setErr(null)
    try {
      const patch = {
        name: form.name.trim(), target: form.target.trim(), method: form.method,
        schedule: form.schedule, username: form.username.trim() || null,
      }
      // Password hanya ditimpa kalau memang diisi ulang — field sengaja kosong
      // saat form dibuka, karena kredensial tersimpan tidak ditampilkan kembali.
      if (form.password) patch.has_credentials = true
      await BackupJobs.update(editing._uuid, patch)
      setShowForm(false); setEditing(null); setForm(EMPTY_JOB)
      setNote({ tone:'up', text:`Perubahan pada ${patch.name} tersimpan.` })
      load()
    } catch (e) { setErr(e.message) } finally { setSaving(false) }
  }

  // Buat backup job via UI — kredensial disimpan (password tidak ditampilkan kembali).
  const createJob = async () => {
    if (saving) return
    if (!form.asset) { setErr('Job backup wajib terikat ke satu aset'); return }
    if (!form.name.trim() || !form.target.trim()) { setErr('Nama job & perangkat/host wajib diisi'); return }
    setSaving(true); setErr(null)
    try {
      const code = await nextCode(tenantId, 'backup_jobs', 'BKP')
      const now = new Date().toLocaleString('sv-SE', { timeZone:'Asia/Jakarta' }).slice(0,16)
      const payload = {
        code, name: form.name.trim(), vendor: form.vendor, asset: form.asset, target: form.target.trim(),
        type: 'Config', method: form.method, schedule: form.schedule,
        username: form.username.trim() || null, has_credentials: !!form.password,   // password TIDAK disimpan plaintext (mock)
        size: '18 KB', duration: '00:04', status: 'success', last_run: now,
        next_run: form.schedule,
      }
      await BackupJobs.create(tenantId, payload)
      addVersion(tenantId, code, {
        ts: now, size: '18 KB', duration: '00:04', status: 'success',
        content: mockConfig(payload), note: 'Backup pertama saat job dibuat',
      })
      setVersionTick(t => t + 1)
      setShowForm(false); setForm(EMPTY_JOB); load()
    } catch (e) { setErr(e.message) } finally { setSaving(false) }
  }

  const success = backupRows.filter(j=>j.status==='success').length
  const failed  = backupRows.filter(j=>j.status==='failed').length
  const running = backupRows.filter(j=>j.status==='running').length
  const totalSize = '555 GB'
  // Aset yang vendornya cocok dengan pilihan vendor pada form (Cisco/Fortinet).
  const vendorAssets = assetList.filter(a => a.vendor && a.vendor.toLowerCase().includes(form.vendor.toLowerCase()))

  return (
    <div>
      <div className="page-hdr" style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between'}}>
        <div>
          <h1 className="page-title">Backup & Disaster Recovery</h1>
          <div className="page-sub">{success} job sukses · {running} berjalan · {failed > 0 ? `${failed} gagal` : 'semua aman'}</div>
        </div>
        {/* Tanpa badge "N backup job gagal" di sini — angkanya sudah ada di KPI
            Job Gagal, dan badge itu tidak melakukan apa pun yang KPI tidak bisa. */}
        <div style={{display:'flex',alignItems:'center',gap:10}}>
          <button className="btn btn-primary" onClick={()=>{ setEditing(null); setForm(EMPTY_JOB); setErr(null); setShowForm(true) }}><Plus size={14}/> Buat Backup Job</button>
        </div>
      </div>

      {note && (
        <div style={{display:'flex',alignItems:'flex-start',gap:10,marginBottom:12,padding:'10px 14px',
          borderRadius:'var(--radius)',fontSize:12,lineHeight:1.5,
          background: note.tone==='up' ? 'var(--up-dim)' : 'var(--cyan-dim)',
          border:'1px solid var(--border-dim)', color:'var(--text-200)'}}>
          {note.tone==='up' ? <CheckCircle size={15} style={{color:'var(--up)',flexShrink:0,marginTop:1}}/>
            : <Info size={15} style={{color:'var(--cyan)',flexShrink:0,marginTop:1}}/>}
          <span style={{flex:1}}>{note.text}</span>
          <button className="btn btn-sm-ghost" aria-label="Tutup pesan" onClick={()=>setNote(null)}
            style={{padding:'0 4px',flexShrink:0}}><X size={13}/></button>
        </div>
      )}

      {/* Scope MVP — backup ASET (config perangkat) Cisco/Fortinet + syslog raw */}
      <div style={{display:'flex',alignItems:'flex-start',gap:10,background:'var(--cyan-dim)',border:'1px solid var(--border-dim)',borderRadius:'var(--radius)',padding:'10px 14px',marginBottom:16,fontSize:12,color:'var(--text-200)',lineHeight:1.5}}>
        <Info size={15} style={{color:'var(--cyan)',flexShrink:0,marginTop:1}}/>
        <span><b>Scope MVP:</b> yang di-backup hanya <b>aset</b> — setiap job terikat ke satu perangkat di Asset Registry, difokuskan ke <b>Cisco</b> &amp; <b>Fortinet</b>. Buat job via UI, simpan kredensial, backup manual/terjadwal, lalu buka <b>Detail</b> untuk mengunduh tiap hasil backup sebagai berkas config (<b>.cfg</b>). Perangkat ditarik tiap jadwal, tapi hasilnya <b>hanya disimpan kalau config-nya berubah</b>. &nbsp;<b>Syslog</b> diterima <b>raw</b> dulu; parsing menyusul (RnD tim IoT).</span>
      </div>

      {/* KPI */}
      <div className="g4 mb-4">
        {[
          { label:'Job Sukses',    val:success,   c:'c-up',   color:'var(--up)' },
          { label:'Job Gagal',     val:failed,    c:'c-down', color:'var(--down)' },
          { label:'Sedang Jalan',  val:running,   c:'c-warn', color:'var(--warn)' },
          { label:'Total Data',    val:totalSize, c:'c-cyan', color:'var(--cyan)' },
        ].map(k=>(
          <div key={k.label} className={`kpi ${k.c}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{color:k.color}}>{k.val}</div>
            <HardDrive size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="card p-[15px] gap-0" style={{padding:0,overflow:'hidden'}}>
        <div style={{display:'flex',alignItems:'center',borderBottom:'1px solid var(--border-dim)',padding:'0 16px'}}>
          {[['backup','Backup Jobs'],['dr','DR Plans']].map(([v,l])=>(
            <button key={v} onClick={()=>setActiveTab(v)} style={{
              padding:'11px 16px',background:'transparent',border:'none',
              borderBottom:activeTab===v?'2px solid var(--cyan)':'2px solid transparent',
              color:activeTab===v?'var(--cyan)':'var(--text-300)',
              cursor:'pointer',fontSize:12.5,fontFamily:'var(--font-mono)',transition:'all var(--t-fast)',marginBottom:-1,
            }}>{l}</button>
          ))}
        </div>

        {activeTab === 'backup' ? (
          <div style={{overflowX:'auto'}}>
            <div className="table-container"><table className="table dtable">
              <thead><tr>
                <th>Status</th><th>Job</th><th>Aset</th><th>Vendor</th><th>Tipe</th><th>Target</th>
                <th>Jadwal</th><th>Diperiksa</th><th>Berubah Terakhir</th><th>Berikutnya</th><th>Aksi</th>
              </tr></thead>
              <tbody>
                {backups === null && (
                  <tr><td colSpan={11} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                    {err ? `Gagal memuat: ${err}` : 'Memuat data…'}
                  </td></tr>
                )}
                {backups !== null && backupRows.length === 0 && (
                  <tr><td colSpan={11} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                    Belum ada backup job
                  </td></tr>
                )}
                {backupRows.map(j=>{
                  const a = assetOf(j)
                  const vs = jobVersions[j.id] || []
                  const latest = vs.find(v => v.content)   // hasil terakhir yang benar-benar tersimpan
                  return (
                  <tr key={j._uuid} onClick={()=>setDetail(j)} style={{cursor:'pointer'}}>
                    <td>{statusBadge[j.status]}</td>
                    <td>
                      <div style={{fontWeight:500,color:'var(--text-100)',fontSize:12.5}}>{j.name}</div>
                      <div style={{fontSize:10.5,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>{j.id}</div>
                    </td>
                    <td>
                      {j.asset ? (
                        <div style={{display:'flex',alignItems:'center',gap:5}} onClick={e=>e.stopPropagation()}>
                          <Server size={11} style={{color:'var(--text-300)',flexShrink:0}}/>
                          <div>
                            {onNavigate ? (
                              <button className="btn btn-sm-ghost" title={`Buka ${a?.name || j.asset} di Asset Registry`}
                                onClick={()=>onNavigate('registry', { assetCode: j.asset, assetTab: 'Riwayat' })}
                                style={{padding:0,fontSize:12,color:'var(--cyan)',display:'flex',alignItems:'center',gap:4}}>
                                {a?.name || j.asset} <ExternalLink size={10}/>
                              </button>
                            ) : <div style={{fontSize:12,color:'var(--text-100)'}}>{a?.name || j.asset}</div>}
                            <div style={{fontSize:10,color:'var(--text-300)',fontFamily:'var(--font-mono)'}}>{j.asset}</div>
                          </div>
                        </div>
                      ) : <span style={{color:'var(--text-300)'}}>—</span>}
                    </td>
                    <td>{j.vendor ? <span className={`badge ${j.vendor==='Fortinet'?'badge-warn':'badge-cyan'}`}>{j.vendor}</span> : <span style={{color:'var(--text-300)'}}>—</span>}</td>
                    <td><span className="badge badge-cyan">{j.type}</span></td>
                    <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--cyan)'}}>{j.target}</td>
                    <td style={{fontSize:11.5,color:'var(--text-300)'}}>{j.schedule}</td>
                    <td style={{fontFamily:'var(--font-mono)',fontSize:10.5,color:'var(--text-300)'}}>{j.last || '—'}</td>
                    <td>
                      <div style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-100)'}}>{latest?.ts || '—'}</div>
                      <div style={{fontSize:10.5,color:'var(--text-300)'}}>
                        {latest?.size ? `${latest.size} · ` : ''}{vs.length} hasil
                      </div>
                    </td>
                    <td style={{fontFamily:'var(--font-mono)',fontSize:10.5,color:j.next==='Retry pending'?'var(--warn)':'var(--text-300)'}}>{j.next}</td>
                    <td onClick={e=>e.stopPropagation()}>
                      <div style={{display:'flex',gap:6,alignItems:'center'}}>
                        {j.status !== 'running' && (
                          <button className="btn btn-sm-outline" onClick={()=>triggerBackup(j)} disabled={runningId===j.id}>
                            {runningId===j.id
                              ? <><RefreshCw size={10} style={{animation:'spin 1s linear infinite'}}/> Running</>
                              : <><Play size={10}/> Run</>
                            }
                          </button>
                        )}
                        <button className="btn btn-sm-outline" onClick={()=>setDetail(j)}
                          title={`Lihat ${vs.length} hasil backup`}>
                          Detail <ChevronRight size={11}/>
                        </button>
                        <button className="btn btn-sm-ghost" title="Edit backup job"
                          onClick={()=>openEdit(j)}><Pencil size={12}/></button>
                      </div>
                    </td>
                  </tr>

                )})}
              </tbody>
            </table></div>
          </div>
        ) : (
          <div style={{overflowX:'auto'}}>
            <div className="table-container"><table className="table dtable">
              <thead><tr>
                <th>Skenario DR</th><th>Tier</th><th>RTO (target)</th><th>RPO (target)</th><th>Terakhir Diuji</th><th>Status</th>
              </tr></thead>
              <tbody>
                {drPlans === null && (
                  <tr><td colSpan={6} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                    {err ? `Gagal memuat: ${err}` : 'Memuat data…'}
                  </td></tr>
                )}
                {drPlans !== null && drRows.length === 0 && (
                  <tr><td colSpan={6} style={{textAlign:'center',padding:32,color:'var(--text-300)',fontSize:12}}>
                    Belum ada DR plan
                  </td></tr>
                )}
                {drRows.map(p=>(
                  <tr key={p._uuid}>
                    <td style={{fontWeight:500,color:'var(--text-100)'}}>{p.plan}</td>
                    <td><span className={`badge ${p.tier===1?'badge-critical':p.tier===2?'badge-warn':'badge-cyan'}`}>Tier {p.tier}</span></td>
                    <td>
                      <div style={{display:'flex',alignItems:'center',gap:5}}>
                        <Clock size={12} style={{color:'var(--warn)'}}/>
                        <span style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--warn)'}}>{p.rto}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{display:'flex',alignItems:'center',gap:5}}>
                        <Clock size={12} style={{color:'var(--cyan)'}}/>
                        <span style={{fontFamily:'var(--font-mono)',fontSize:12,color:'var(--cyan)'}}>{p.rpo}</span>
                      </div>
                    </td>
                    <td style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)'}}>{p.tested}</td>
                    <td>
                      <div style={{display:'flex',alignItems:'center',gap:10}}>
                        {p.status==='ok'
                          ? <span style={{display:'flex',alignItems:'center',gap:5,fontSize:11.5,color:'var(--up)'}}><CheckCircle size={13}/> Siap</span>
                          : <span style={{display:'flex',alignItems:'center',gap:5,fontSize:11.5,color:'var(--warn)'}}><AlertTriangle size={13}/> Perlu Diuji</span>
                        }
                        <button className="btn btn-sm-outline" onClick={()=>testPlan(p)} disabled={testingId===p._uuid}>
                          {testingId===p._uuid
                            ? <><RefreshCw size={10} style={{animation:'spin 1s linear infinite'}}/> Menguji</>
                            : <><Play size={10}/> Uji</>
                          }
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <div style={{padding:'16px',background:'var(--bg-overlay)',borderTop:'1px solid var(--border-dim)',fontSize:12,color:'var(--text-300)'}}>
              <strong style={{color:'var(--warn)'}}>⚠ Catatan:</strong> DR plan Ransomware dan Bencana Alam belum diuji lebih dari 6 bulan. Disarankan jadwalkan DR drill segera.
            </div>
          </div>
        )}
      </div>

      {/* ── Detail: hasil backup job ini ────────────────────────────────
          Isi config sengaja tidak ditampilkan — panel ini daftar hasil yang
          bisa diunduh, bukan pembaca config. ------------------------------ */}
      {detail && (() => {
        const a = assetOf(detail)
        const vs = jobVersions[detail.id] || []
        const latest = vs.find(v => v.content)
        return (<>
          <div className="so-back" onClick={()=>setDetail(null)}/>
          <div className="slide-over" role="dialog" aria-modal="true" aria-label="Hasil backup">
            <div className="so-hdr">
              <div style={{minWidth:0}}>
                <h2 className="so-title">{detail.name}</h2>
                <div style={{fontSize:11.5,color:'var(--text-300)',marginTop:2}}>
                  {detail.id} · {detail.vendor} · {detail.type} · <span className="mono">{detail.target}</span>
                </div>
              </div>
              <div style={{display:'flex',gap:6,alignItems:'center',flexShrink:0}}>
                {detail.status !== 'running' && (
                  <button className="btn btn-sm-outline" onClick={()=>triggerBackup(detail)} disabled={runningId===detail.id}>
                    {runningId===detail.id
                      ? <><RefreshCw size={11} style={{animation:'spin 1s linear infinite'}}/> Running</>
                      : <><Play size={11}/> Run</>}
                  </button>
                )}
                <button className="btn btn-sm-outline" onClick={()=>openEdit(detail)}><Pencil size={12}/> Edit</button>
                <button className="btn btn-icon-ghost" aria-label="Tutup" onClick={()=>setDetail(null)}><X size={15}/></button>
              </div>
            </div>

            {/* Jalan balik ke aset — arah kedua yang diminta FE. */}
            {detail.asset && onNavigate && (
              <div style={{padding:'9px 18px',borderBottom:'1px solid var(--border-dim)',background:'var(--bg-overlay)',
                display:'flex',alignItems:'center',gap:9}}>
                <Server size={14} style={{color:'var(--cyan)',flexShrink:0}}/>
                <span style={{flex:1,minWidth:0,fontSize:11.5,color:'var(--text-300)'}}>
                  Aset <b style={{color:'var(--text-100)'}}>{a?.name || detail.asset}</b>
                  {a?.site ? ` · ${a.site}` : ''}
                </span>
                <button className="btn btn-sm-outline" style={{flexShrink:0}}
                  onClick={()=>onNavigate('registry', { assetCode: detail.asset, assetTab: 'Riwayat' })}>
                  Buka Aset <ExternalLink size={11}/>
                </button>
              </div>
            )}

            <div className="so-body">
              <div style={{display:'flex',gap:10,marginBottom:16}}>
                {[
                  { l:'Jadwal',           v: detail.schedule },
                  { l:'Diperiksa',        v: detail.last || '—' },
                  { l:'Berubah terakhir', v: latest?.ts || '—' },
                ].map(k => (
                  <div key={k.l} style={{flex:1,padding:'9px 11px',background:'var(--bg-overlay)',
                    border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                    <div style={{fontSize:10,color:'var(--text-300)',textTransform:'uppercase',letterSpacing:'.05em'}}>{k.l}</div>
                    <div style={{fontSize:11.5,color:'var(--text-100)',fontFamily:'var(--font-mono)',marginTop:3}}>{k.v}</div>
                  </div>
                ))}
              </div>

              <div style={{display:'flex',alignItems:'center',gap:7,marginBottom:10}}>
                <FileText size={13} style={{color:'var(--cyan)'}}/>
                <span style={{fontSize:11,fontFamily:'var(--font-mono)',letterSpacing:'.06em',
                  textTransform:'uppercase',color:'var(--text-300)'}}>Hasil Backup ({vs.length})</span>
                <span style={{flex:1,height:1,background:'var(--border-dim)'}}/>
              </div>

              <div style={{fontSize:11,color:'var(--text-300)',lineHeight:1.7,marginBottom:12}}>
                Perangkat ditarik tiap jadwal, tapi hasilnya hanya disimpan kalau config-nya
                <b> berbeda</b> dari hasil sebelumnya. Jadi tiap baris di bawah berarti
                <b> ada yang berubah</b> pada tanggal itu — bukan sekadar backup jalan.
              </div>

              {vs.length === 0 ? (
                <div style={{fontSize:12,color:'var(--text-300)',padding:'12px 0'}}>
                  Belum ada hasil backup tersimpan. Jalankan <b>Run</b> untuk membuat yang pertama.
                </div>
              ) : (
                <div style={{display:'flex',flexDirection:'column',gap:7}}>
                  {vs.map(v => {
                    const st = VERSION_STATUS[v.status] || VERSION_STATUS.success
                    return (
                      <div key={v.id} style={{display:'flex',alignItems:'center',gap:9,padding:'9px 11px',
                        background:'var(--bg-overlay)',border:'1px solid var(--border-dim)',borderRadius:'var(--radius)'}}>
                        <span className={`badge ${st.badge}`} style={{fontSize:9.5,flexShrink:0}}>{st.label}</span>
                        <div style={{flex:1,minWidth:0}}>
                          <div style={{fontFamily:'var(--font-mono)',fontSize:11.5,color:'var(--text-100)'}}>{v.ts}</div>
                          {v.note && (
                            <div style={{fontSize:10.5,lineHeight:1.5,marginTop:2,
                              color: v.status==='failed' ? 'var(--down)' : 'var(--text-300)'}}>{v.note}</div>
                          )}
                        </div>
                        <span style={{fontFamily:'var(--font-mono)',fontSize:11,color:'var(--text-300)',flexShrink:0}}>
                          {v.size} · {v.duration}
                        </span>
                        {v.content ? (
                          <button className="btn btn-sm-outline" style={{flexShrink:0}}
                            title="Unduh hasil backup ini (.cfg)"
                            onClick={()=>downloadVersion(detail, v)}><Download size={11}/> Unduh</button>
                        ) : <span style={{width:74,flexShrink:0}}/>}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </>)
      })()}

      {/* Modal: Buat / Edit Backup Job — device config backup (Cisco/Fortinet) */}
      {showForm && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.6)',zIndex:90,display:'flex',alignItems:'center',justifyContent:'center',padding:20}} onClick={e=>{ if(e.target===e.currentTarget) closeForm() }}>
          <div role="dialog" aria-modal="true" aria-label={editing ? "Edit Backup Job" : "Buat Backup Job"} style={{background:'var(--bg-elevated)',border:'1px solid var(--border-base)',borderRadius:10,width:560,maxWidth:'94vw',maxHeight:'90vh',display:'flex',flexDirection:'column',boxShadow:'0 24px 64px rgba(0,0,0,.5)'}}>
            <div style={{padding:'16px 20px',borderBottom:'1px solid var(--border-dim)',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <div>
                <h2 style={{fontSize:15,fontWeight:700,color:'var(--text-100)'}}>{editing ? 'Edit Backup Job' : 'Buat Backup Job'}</h2>
                <div style={{fontSize:11,color:'var(--text-300)',marginTop:2}}>
                  {editing ? `${editing.id} · ${editing.name}` : 'Backup konfigurasi aset (MVP: Cisco & Fortinet)'}
                </div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={closeForm}><X size={14}/></button>
            </div>
            <div style={{padding:'18px 20px',overflowY:'auto',display:'flex',flexDirection:'column',gap:12}}>
              {editing ? (
                // Aset, vendor, dan tipe mengikat riwayat hasil backup ke satu
                // perangkat — dikunci supaya jejak auditnya tidak bisa berpindah.
                <div style={{padding:'10px 12px',background:'var(--bg-overlay)',border:'1px solid var(--border-dim)',
                  borderRadius:'var(--radius)',display:'flex',flexDirection:'column',gap:7}}>
                  <div style={{display:'flex',alignItems:'center',gap:6,fontSize:10.5,color:'var(--text-300)',
                    fontFamily:'var(--font-mono)',textTransform:'uppercase',letterSpacing:'.06em'}}>
                    <Lock size={11}/> Terkunci
                  </div>
                  {[
                    ['Aset', `${assetOf(editing)?.name || editing.asset || '—'} (${editing.asset || '—'})`],
                    ['Vendor', editing.vendor || '—'],
                    ['Tipe backup', editing.type || '—'],
                  ].map(([l,v]) => (
                    <div key={l} style={{display:'flex',justifyContent:'space-between',gap:12,fontSize:12}}>
                      <span style={{color:'var(--text-300)'}}>{l}</span>
                      <span style={{color:'var(--text-100)'}}>{v}</span>
                    </div>
                  ))}
                  <div style={{fontSize:10.5,color:'var(--text-300)',lineHeight:1.6,marginTop:2}}>
                    Ketiganya mengikat {jobVersions[editing.id]?.length || 0} hasil backup ke perangkat ini.
                    Kalau perangkatnya diganti unit, buat job baru — riwayat unit lama tetap utuh untuk audit.
                  </div>
                </div>
              ) : (<>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                  <Field label="Vendor (pilih dulu)"><select className="select w-full" style={INP} value={form.vendor} onChange={e=>setForm(f=>({...f,vendor:e.target.value,asset:'',target:''}))}>{VENDORS.map(v=><option key={v}>{v}</option>)}</select></Field>
                  <Field label="Metode"><select className="select w-full" style={INP} value={form.method} onChange={e=>setForm(f=>({...f,method:e.target.value}))}>{['SSH','SCP'].map(v=><option key={v}>{v}</option>)}</select></Field>
                </div>
                <Field label={`Aset ${form.vendor} (wajib — backup selalu per aset)`}>
                  <select className="select w-full" style={INP} value={form.asset} onChange={e=>{ const a=vendorAssets.find(x=>x.code===e.target.value); setForm(f=>({...f, asset:e.target.value, target:a?(a.ip||''):'', name:(a?`Config ${a.name}`:f.name)})) }}>
                    <option value="">{vendorAssets.length ? `— pilih aset ${form.vendor} —` : `— tidak ada aset ${form.vendor} di registry —`}</option>
                    {vendorAssets.map(a=><option key={a.code} value={a.code}>{a.name} · {a.code} · {a.ip||'—'}</option>)}
                  </select>
                </Field>
              </>)}
              {editing && (
                <Field label="Metode"><select className="select w-full" style={INP} value={form.method} onChange={e=>setForm(f=>({...f,method:e.target.value}))}>{['SSH','SCP','API'].map(v=><option key={v}>{v}</option>)}</select></Field>
              )}
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                <Field label="Perangkat / Host (IP)"><input className="input" style={INP} value={form.target} onChange={e=>setForm(f=>({...f,target:e.target.value}))} placeholder="otomatis dari aset"/></Field>
                <Field label="Nama Job"><input className="input" style={INP} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="cth. Config FW-JKT-02"/></Field>
              </div>
              <div style={{fontSize:11,color:'var(--text-300)',fontFamily:'var(--font-mono)',textTransform:'uppercase',letterSpacing:'.06em',display:'flex',alignItems:'center',gap:6,marginTop:2}}><Lock size={12}/> Kredensial Perangkat</div>
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                <Field label="Username"><input className="input" style={INP} value={form.username} onChange={e=>setForm(f=>({...f,username:e.target.value}))} placeholder="admin" autoComplete="off"/></Field>
                <Field label="Password"><input className="input" type="password" style={INP} value={form.password} onChange={e=>setForm(f=>({...f,password:e.target.value}))} placeholder="••••••••" autoComplete="new-password"/></Field>
              </div>
              <Field label={form.vendor==='Cisco'?'Enable Secret (privilege)':'Admin Secret (opsional)'}><input className="input" type="password" style={INP} value={form.enable} onChange={e=>setForm(f=>({...f,enable:e.target.value}))} placeholder="••••••••" autoComplete="new-password"/></Field>
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:-6,lineHeight:1.6}}>
                Kredensial disimpan aman &amp; tidak ditampilkan kembali.
                {editing && ' Biarkan kosong kalau password tidak diganti — kredensial lama tetap dipakai.'}
              </div>
              <Field label="Jadwal (Harian / Mingguan / Bulanan)"><select className="select w-full" style={INP} value={form.schedule} onChange={e=>setForm(f=>({...f,schedule:e.target.value}))}>{SCHEDULES.map(s=><option key={s}>{s}</option>)}</select></Field>
              <div style={{fontSize:10.5,color:'var(--text-300)',marginTop:-6}}>Backup <b>manual</b> dijalankan kapan saja lewat tombol <b>Run</b> di tabel.</div>
              {err && <div style={{fontSize:12,color:'var(--down)'}}>{err}</div>}
            </div>
            <div style={{padding:'14px 20px',borderTop:'1px solid var(--border-dim)',display:'flex',justifyContent:'flex-end',gap:8}}>
              <button className="btn btn-sm-outline" onClick={closeForm} disabled={saving}>Batal</button>
              <button className="btn btn-sm-primary" onClick={editing ? saveEdit : createJob} disabled={saving}>
                {saving ? 'Menyimpan…' : editing ? <><Check size={13}/> Simpan Perubahan</> : <><Plus size={13}/> Simpan &amp; Backup</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label style={{ display:'flex', flexDirection:'column', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {children}
    </label>
  )
}
