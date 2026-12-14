import { useState, useEffect, useId, cloneElement } from 'react'
import { Plus, Search, Edit2, Power, X, MapPin, Upload } from 'lucide-react'
import ImportMaster from '../components/ImportMaster'
import { Sites as SitesApi, Assets, nextCode } from '../lib/api'
import { useFocusTrap } from '../lib/a11y'
import { cityNames } from '../lib/locations'
import { loadNodes as loadLocNodes } from '../lib/locationHierarchy'
import { loadRoots } from '../lib/wanEdge'

const TIMEZONES = ['WIB (UTC+7)', 'WITA (UTC+8)', 'WIT (UTC+9)']

// Map a DB row to the shape this screen renders, and back for writes.
const fromDB = s => ({
  _uuid: s.id, id: s.code, code: s.site_code, name: s.name, address: s.address,
  city: s.city, province: s.province ?? '', country: s.country ?? '',
  tz: s.tz, lat: Number(s.lat) || 0, lon: Number(s.lon) || 0,
  assets: s.asset_count ?? 0, active: s.active,
  // Geofence site: lingkaran di sekeliling koordinat site yang dipakai Live Map
  // dan aturan masuk/keluar area. Radius wajib begitu geofence dinyalakan —
  // tanpa radius, lingkarannya tidak punya ukuran dan tidak bisa dievaluasi.
  geofence: !!s.geofence, geofence_radius_m: s.geofence_radius_m ?? '',
  // Sambungan ke Hierarki Lokasi: id node SITE (hier_node), atau nama node
  // pada data contoh (hier_name) yang dicocokkan sekali lalu disimpan sebagai id.
  hier_node: s.hier_node ?? '', hier_name: s.hier_name ?? '',
})
const toDB = f => ({
  site_code: f.code, name: f.name, address: f.address, city: f.city,
  province: f.province || null, country: f.country || null, tz: f.tz,
  lat: f.lat === '' ? null : parseFloat(f.lat), lon: f.lon === '' ? null : parseFloat(f.lon),
  asset_count: Number(f.assets) || 0, active: f.active,
  hier_node: f.hier_node || null,
  geofence: !!f.geofence,
  geofence_radius_m: f.geofence ? Number(f.geofence_radius_m) : null,
})

const EMPTY_FORM = { name:'', code:'', address:'', city:'', province:'', country:'', tz:'WIB (UTC+7)', lat:'', lon:'', assets:0, active:true, hier_node:'', hier_name:'', geofence:false, geofence_radius_m:'' }

// Radius bawaan saat geofence dinyalakan. 500 m cukup menutup halaman dan area
// parkir, dan masih lebih besar daripada jarak tempuh kendaraan di antara dua
// kiriman posisi — pada 60 km/j dengan jeda 30 detik kendaraan berpindah 500 m,
// sehingga radius yang lebih kecil bisa terlewati tanpa satu titik pun jatuh di
// dalamnya. Angka ini sama dengan yang dipakai Live Map.
const RADIUS_DEFAULT_M = 500
const RADIUS_MIN_M = 50
const RADIUS_MAX_M = 20000

const FIELD = ({ label, children, required, half }) => {
  const id = useId()
  return (
  <div style={{ marginBottom:14, gridColumn: half ? 'span 1' : 'span 2' }}>
    <label htmlFor={id} style={{ display:'block', fontSize:11, color:'var(--text-300)', marginBottom:5, letterSpacing:'.03em' }}>
      {label}{required && <span style={{ color:'var(--down)', marginLeft:2 }}>*</span>}
    </label>
    {cloneElement(children, { id })}
  </div>
  )
}

const INPUT_STYLE = {
  width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)',
  borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5,
  color:'var(--text-100)', outline:'none', boxSizing:'border-box',
}

export default function Sites({ tenantId }) {
  const [sites, setSites]       = useState(null)   // null = loading
  const [err, setErr]           = useState(null)
  const [search, setSearch]     = useState('')
  // Root site per site + daftar aset untuk pilihannya. Root device adalah
  // puncak pohon topologi; Nazmi: "tiap site harus diset siapa root device nya".
  const [assets, setAssets] = useState([])
  const [roots, setRoots] = useState({})
  const [showModal, setShowModal] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [editing, setEditing]   = useState(null)   // null = create, else site object
  const [form, setForm]         = useState(EMPTY_FORM)
  const [saved, setSaved]       = useState(false)
  const [busy, setBusy]         = useState(false)
  const [cities, setCities]     = useState([])   // dari Location Master (Settings)
  const [hierSites, setHierSites] = useState([])  // node SITE di Hierarki Lokasi
  const modalRef = useFocusTrap(showModal)

  const load = () => {
    if (!tenantId) return
    SitesApi.list(tenantId).then(rows => setSites(rows.map(fromDB))).catch(e => setErr(e.message))
  }
  useEffect(() => { setSites(null); setErr(null); load(); setCities(cityNames(tenantId))
    setHierSites(loadLocNodes(tenantId).filter(n => n.levelCode === 'SITE')) }, [tenantId])

  // Root site + aset untuk pilihannya.
  useEffect(() => {
    if (!tenantId) return
    setRoots(loadRoots(tenantId))
    Assets.list(tenantId).then(r => setAssets(r ?? [])).catch(() => {})
  }, [tenantId])
  // Segarkan daftar kota tiap kali modal dibuka (kalau ada perubahan di Location Master).
  useEffect(() => { if (showModal) setCities(cityNames(tenantId)) }, [showModal, tenantId])

  const setField = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const openCreate = () => { setEditing(null); setForm(EMPTY_FORM); setShowModal(true) }
  const openEdit   = (s)  => { setEditing(s);  setForm({ ...s, lat:String(s.lat), lon:String(s.lon) }); setShowModal(true) }

  useEffect(() => {
    if (!showModal) return
    const h = e => { if (e.key === 'Escape') setShowModal(false) }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [showModal])

  // Geofence tanpa radius tidak punya arti apa-apa, jadi ditahan di sini — bukan
  // disimpan diam-diam lalu gagal dievaluasi saat kendaraan lewat.
  const radiusErr = () => {
    if (!form.geofence) return null
    const r = Number(form.geofence_radius_m)
    if (!form.geofence_radius_m) return 'Radius geofence wajib diisi.'
    if (!(r >= RADIUS_MIN_M && r <= RADIUS_MAX_M))
      return `Radius geofence harus antara ${RADIUS_MIN_M} dan ${RADIUS_MAX_M.toLocaleString('id-ID')} meter.`
    if (form.lat === '' || form.lon === '') return 'Geofence memerlukan koordinat site (latitude & longitude).'
    return null
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.code.trim() || busy) return
    const re = radiusErr()
    if (re) { setErr(re); return }
    setErr(null)
    setBusy(true)
    try {
      if (editing) {
        await SitesApi.update(editing._uuid, toDB(form))
      } else {
        const code = await nextCode(tenantId, 'sites', 'ST')
        await SitesApi.create(tenantId, { code, ...toDB(form) })
      }
      setSaved(true)
      load()
      setTimeout(() => { setShowModal(false); setSaved(false) }, 800)
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const toggleActive = async (s) => {
    try { await SitesApi.update(s._uuid, { active: !s.active }); load() }
    catch (e) { setErr(e.message) }
  }

  const rows = sites ?? []
  const filtered = rows.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    (s.code || '').toLowerCase().includes(search.toLowerCase()) ||
    (s.city || '').toLowerCase().includes(search.toLowerCase())
  )

  const totalAssets = rows.filter(s => s.active).reduce((n, s) => n + s.assets, 0)
  const activeSites = rows.filter(s => s.active).length

  return (
    <div>
      {/* Header */}
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Sites</h1>
          <div className="page-sub">Kelola lokasi & kantor cabang — {activeSites} aktif dari {rows.length} total</div>
        </div>
        <button className="btn btn-sm-outline" style={{ display:'flex', alignItems:'center', gap:6 }} onClick={() => setShowImport(true)}>
          <Upload size={13}/> Import
        </button>
        <button className="btn btn-sm-primary" style={{ display:'flex', alignItems:'center', gap:6 }} onClick={openCreate}>
          <Plus size={13}/> Tambah Site
        </button>
      </div>

      {/* KPI */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12, marginBottom:16 }}>
        {[
          { label:'Total Site',        val:rows.length,  color:'var(--text-100)' },
          { label:'Site Aktif',        val:activeSites,   color:'var(--up)' },
          { label:'Site Nonaktif',     val:rows.length - activeSites, color:'var(--text-300)' },
          { label:'Total Aset (Aktif)',val:totalAssets,   color:'var(--cyan)' },
        ].map(k => (
          <div key={k.label} className="card p-[15px] gap-0" style={{ padding:'12px 16px' }}>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginBottom:4, textTransform:'uppercase', letterSpacing:'.04em' }}>{k.label}</div>
            <div style={{ fontSize:22, fontWeight:700, color:k.color, fontFamily:'var(--font-mono)' }}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center' }}>
          <Search size={13} style={{ color:'var(--text-300)' }}/>
          <input className="input"
            aria-label="Cari site"
            placeholder="Cari nama, kode, atau kota..."
            value={search} onChange={e => setSearch(e.target.value)}
            style={{ width:240, padding:'5px 10px', fontSize:12 }}
          />
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{filtered.length} site</span>
        </div>

        <div className="table-container"><table className="table dtable">
          <thead>
            <tr>
              <th>ID</th><th>Nama Site</th><th>Kode</th><th>Hierarki Lokasi</th><th>Perangkat Root</th><th>Alamat</th>
              <th>Negara</th><th>Provinsi</th><th>Kota</th><th>Timezone</th><th>Koordinat</th><th>Geofence</th><th>Aset</th><th>Status</th><th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {sites === null && (
              <tr><td colSpan={14} style={{ textAlign:'center', padding:32, color:'var(--text-300)', fontSize:12 }}>
                {err ? `Gagal memuat: ${err}` : 'Memuat data…'}
              </td></tr>
            )}
            {sites !== null && filtered.length === 0 && (
              <tr><td colSpan={14} style={{ textAlign:'center', padding:32, color:'var(--text-300)', fontSize:12 }}>
                Tidak ada site
              </td></tr>
            )}
            {filtered.map(s => (
              <tr key={s._uuid}>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{s.id}</td>
                <td>
                  <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                    <MapPin size={11} style={{ color: s.active ? 'var(--cyan)' : 'var(--text-300)', flexShrink:0 }}/>
                    <span style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>{s.name}</span>
                  </div>
                </td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)' }}>{s.code}</td>
                <td>{(() => {
                  const hs = hierSites.find(n => n.id === s.hier_node) || hierSites.find(n => n.name === s.hier_name)
                  return hs
                    ? <span style={{ fontSize:12, color:'var(--text-200)' }}>{hs.name}</span>
                    : <span style={{ fontSize:11, color:'var(--warn)' }} title="Aset & agent di site ini belum punya tempat di Hierarki Lokasi">belum dipetakan</span>
                })()}</td>
                <td>{(() => {
                  // READ-ONLY. Penetapannya di Network Topology — satu tempat
                  // menulis, supaya tidak ada dua layar yang bisa berbeda isi.
                  // Kolom ini ada untuk menjawab "site mana yang belum punya
                  // root" dalam satu tabel.
                  const r = roots[s.name] || null
                  const a = r ? assets.find(x => x.name === r.asset) : null
                  if (!r) return (
                    <span style={{ fontSize:11, color:'var(--warn)' }}
                      title="Tetapkan di Network Topology — pilih site lalu pilih root site">
                      belum ditetapkan
                    </span>
                  )
                  return (
                    <div style={{ display:'flex', flexDirection:'column', gap:2 }}
                      title={`Ditetapkan ${r.by} dari Network Topology`}>
                      <span style={{ fontSize:12, color:'var(--text-200)' }}>
                        <span style={{ color:'var(--cyan)', fontWeight:700, marginRight:4 }}>R</span>
                        {r.asset}
                        {!a && (
                          <span style={{ fontSize:9.5, color:'var(--warn)', marginLeft:5 }}
                            title="Terlihat lewat LLDP tapi tidak terdaftar sebagai aset">
                            belum terdaftar
                          </span>
                        )}
                      </span>
                      <span style={{ fontSize:9.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>
                        {r.by} · {new Date(r.at).toLocaleDateString('id-ID', { day:'2-digit', month:'short' })}
                      </span>
                    </div>
                  )
                })()}</td>
                <td style={{ fontSize:11.5, color:'var(--text-300)', maxWidth:180, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{s.address}</td>
                <td style={{ fontSize:12, color:'var(--text-200)' }}>{s.country || '—'}</td>
                <td style={{ fontSize:12, color:'var(--text-200)' }}>{s.province || '—'}</td>
                <td style={{ fontSize:12, color:'var(--text-200)' }}>{s.city}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{s.tz}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--text-300)' }}>
                  {s.lat.toFixed(4)}, {s.lon.toFixed(4)}
                </td>
                <td>
                  {s.geofence && s.geofence_radius_m
                    ? <span className="badge badge-up" style={{ fontFamily:'var(--font-mono)', fontSize:10 }}>
                        {Number(s.geofence_radius_m) >= 1000
                          ? `${(Number(s.geofence_radius_m) / 1000).toLocaleString('id-ID')} km`
                          : `${Number(s.geofence_radius_m)} m`}
                      </span>
                    : <span style={{ fontSize:11.5, color:'var(--text-300)' }}>—</span>}
                </td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:12, color:'var(--text-100)', textAlign:'right' }}>{s.assets}</td>
                <td>
                  {s.active
                    ? <span className="badge badge-up">Aktif</span>
                    : <span className="badge">Nonaktif</span>
                  }
                </td>
                <td>
                  <div style={{ display:'flex', gap:6 }}>
                    <button
                      className="btn btn-sm-ghost"
                      title="Edit"
                      aria-label="Edit"
                      onClick={() => openEdit(s)}
                      style={{ padding:'3px 8px' }}
                    >
                      <Edit2 size={12}/>
                    </button>
                    <button
                      className="btn btn-sm-ghost"
                      title={s.active ? 'Nonaktifkan' : 'Aktifkan'}
                      aria-label={s.active ? 'Nonaktifkan' : 'Aktifkan'}
                      onClick={() => toggleActive(s)}
                      style={{ padding:'3px 8px', color: s.active ? 'var(--down)' : 'var(--up)' }}
                    >
                      <Power size={12}/>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {/* Modal */}
      {showImport && (
        <ImportMaster defId="site" onClose={() => setShowImport(false)}
          existingKeys={rows.map(r => r.code)}
          onApply={async (list) => {
            const byCode = Object.fromEntries(rows.map(r => [String(r.code).toLowerCase(), r]))
            for (const r of list) {
              const f = { code:r.code, name:r.name, address:r.address || '', city:r.city || '',
                province:r.province || '', country:r.country || '', tz:r.tz || 'WIB (UTC+7)',
                lat:r.lat ?? '', lon:r.lon ?? '', assets:0, active:true }
              const found = byCode[String(r.code).toLowerCase()]
              if (found) await SitesApi.update(found._uuid, toDB(f))
              else {
                const code = await nextCode(tenantId, 'sites', 'ST')
                await SitesApi.create(tenantId, { code, ...toDB(f) })
              }
            }
            load()
          }}/>
      )}

      {showModal && (
        <div
          style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center' }}
          onClick={e => { if (e.target === e.currentTarget) setShowModal(false) }}
        >
          <div ref={modalRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={editing ? 'Edit Site' : 'Tambah Site'} style={{
            background:'var(--bg-elevated)', border:'1px solid var(--border-base)',
            borderRadius:10, width:540, maxHeight:'90vh', display:'flex', flexDirection:'column',
            boxShadow:'0 24px 64px rgba(0,0,0,.5)',
          }}>
            {/* Modal header */}
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div>
                <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editing ? 'Edit Site' : 'Tambah Site Baru'}</h2>
                <div style={{ fontSize:11, color:'var(--text-300)', marginTop:2 }}>{editing ? editing.id : 'Site baru akan otomatis mendapat ID'}</div>
              </div>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={() => setShowModal(false)}><X size={14}/></button>
            </div>

            {/* Modal body */}
            <div style={{ padding:'20px', overflowY:'auto', flex:1 }}>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 14px' }}>
                <FIELD label="Nama Site" required>
                  <input className="input" placeholder="cth. Kantor Cabang Surabaya" value={form.name} onChange={e => setField('name', e.target.value)}/>
                </FIELD>
                <FIELD label="Kode Site" required half>
                  <input className="input" placeholder="cth. SBY-01" value={form.code} onChange={e => setField('code', e.target.value.toUpperCase())}/>
                </FIELD>

                <FIELD label="Hierarki Lokasi (node SITE)">
                  <select className="select w-full" value={form.hier_node || (hierSites.find(n => n.name === form.hier_name)?.id ?? '')}
                    onChange={e => setField('hier_node', e.target.value)}>
                    <option value="">{hierSites.length ? '— belum dipetakan —' : '— belum ada site di Hierarki Lokasi —'}</option>
                    {hierSites.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
                  </select>
                </FIELD>
                <div style={{ gridColumn:'span 2', fontSize:10.5, color:'var(--text-300)', marginTop:-10, marginBottom:12, lineHeight:1.5 }}>
                  Rantainya: probe agent menunjuk ke site ini, site ini menunjuk ke satu node SITE di Hierarki Lokasi.
                  Aset yang dipantau agent tersebut otomatis berada di cabang itu.
                </div>
                <FIELD label="Alamat">
                  <input className="input" placeholder="Nama jalan, nomor" value={form.address} onChange={e => setField('address', e.target.value)}/>
                </FIELD>
                <FIELD label="Negara" half>
                  <input className="input" placeholder="cth. Indonesia" value={form.country} onChange={e => setField('country', e.target.value)}/>
                </FIELD>
                <FIELD label="Provinsi" half>
                  <input className="input" placeholder="cth. DKI Jakarta" value={form.province} onChange={e => setField('province', e.target.value)}/>
                </FIELD>
                <FIELD label="Kota" half>
                  <select className="select w-full" style={{ cursor:'pointer' }} value={form.city} onChange={e => setField('city', e.target.value)}>
                    <option value="">— Pilih kota —</option>
                    {form.city && !cities.includes(form.city) && <option value={form.city}>{form.city}</option>}
                    {cities.map(c => <option key={c}>{c}</option>)}
                  </select>
                </FIELD>

                <FIELD label="Latitude" half>
                  <input className="input" placeholder="-6.2297" type="number" step="0.0001" value={form.lat} onChange={e => setField('lat', e.target.value)}/>
                </FIELD>
                <FIELD label="Longitude" half>
                  <input className="input" placeholder="106.8295" type="number" step="0.0001" value={form.lon} onChange={e => setField('lon', e.target.value)}/>
                </FIELD>

                {/* Geofence — radius baru muncul (dan baru wajib) setelah dinyalakan,
                    supaya site yang tidak memakainya tidak perlu mengisi apa pun. */}
                <FIELD label="Geofence" half>
                  <label style={{ display:'flex', alignItems:'center', gap:8, fontSize:12.5, cursor:'pointer', paddingTop:6 }}>
                    <input className="input" type="checkbox" checked={form.geofence}
                      onChange={e => setForm(f => ({ ...f, geofence: e.target.checked,
                        geofence_radius_m: e.target.checked ? (f.geofence_radius_m || RADIUS_DEFAULT_M) : '' }))}/>
                    Aktifkan area geofence
                  </label>
                </FIELD>
                <FIELD label={form.geofence ? 'Radius (meter) *' : 'Radius (meter)'} half>
                  <input className="input" style={{ opacity: form.geofence ? 1 : .5 }} type="number"
                    min={RADIUS_MIN_M} max={RADIUS_MAX_M} step={50} disabled={!form.geofence}
                    placeholder={String(RADIUS_DEFAULT_M)} value={form.geofence_radius_m}
                    onChange={e => setField('geofence_radius_m', e.target.value)}/>
                </FIELD>
                {form.geofence && (
                  <div style={{ gridColumn:'span 2', marginTop:-8, marginBottom:12, fontSize:11, color:'var(--text-300)', lineHeight:1.55 }}>
                    Lingkaran berpusat di koordinat site. Dipakai Live Map dan aturan kendaraan
                    masuk/keluar area. Isi {RADIUS_MIN_M}–{RADIUS_MAX_M.toLocaleString('id-ID')} meter;
                    radius di bawah {RADIUS_DEFAULT_M} m berisiko terlewati karena posisi kendaraan
                    hanya dikirim tiap beberapa detik.
                  </div>
                )}

                <FIELD label="Timezone" half>
                  <select className="select w-full" style={{ cursor:'pointer' }} value={form.tz} onChange={e => setField('tz', e.target.value)}>
                    {TIMEZONES.map(t => <option key={t}>{t}</option>)}
                  </select>
                </FIELD>
                <FIELD label="Status" half>
                  <select className="select w-full" style={{ cursor:'pointer' }} value={form.active ? 'aktif' : 'nonaktif'} onChange={e => setField('active', e.target.value === 'aktif')}>
                    <option value="aktif">Aktif</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </FIELD>
              </div>
            </div>

            {/* Modal footer. Pesan galat ditaruh di sini, bukan di halaman di
                belakang modal — kalau di belakang, tombol Simpan terasa tidak
                bereaksi sama sekali saat isian ditolak. */}
            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex',
              justifyContent:'flex-end', alignItems:'center', gap:8 }}>
              {err && <span style={{ flex:1, fontSize:11.5, color:'var(--down)', lineHeight:1.45 }}>{err}</span>}
              <button className="btn btn-sm-outline" onClick={() => setShowModal(false)}>Batal</button>
              <button className="btn btn-sm-primary" onClick={handleSave} style={{ minWidth:100, justifyContent:'center' }}>
                {saved ? '✓ Tersimpan' : editing ? 'Simpan Perubahan' : 'Tambah Site'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
