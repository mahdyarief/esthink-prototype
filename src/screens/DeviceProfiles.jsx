import { useState, useEffect, useId, cloneElement } from 'react'
import { Cpu, Link2, Plus, X, Edit2, Trash2, Layers, Check, Info, Search } from 'lucide-react'
import {
  loadProfiles, addProfile, updateProfile, removeProfile, mappedCount, mappingStatus, channelMapped,
  DOMAINS, domainLabel, ASSET_TYPES, protocolsFor, DATATYPES, STATUSES,
  channelsFor, channelFrom, contractMetricsFor, rawLabelFor, genCode,
} from '../lib/deviceProfiles'

// ── Settings · Device Profile Type (master, shared lintas modul) ──────────────
// Alur: Protokol → Asset Type → metric IoT (kontrak, ATMD Sheet 4) muncul otomatis
// → petakan sumber raw tiap metric. Format raw menyesuaikan protokol.
const INPUT = { width:'100%', background:'var(--bg-overlay)', border:'1px solid var(--border-base)', borderRadius:'var(--radius)', padding:'8px 10px', fontSize:12.5, color:'var(--text-100)', outline:'none', boxSizing:'border-box' }
const CELL = { padding:'5px 7px', fontSize:11.5 }
const stColor = { Aktif:'badge-up', Draft:'badge-warn', Nonaktif:'badge-unknown' }

const Field = ({ label, children }) => {
  const id = useId()
  return (<label htmlFor={id} style={{ display:'flex', flexDirection:'column', gap:6 }}>
      <span style={{ fontSize:12, color:'var(--text-300)' }}>{label}</span>
      {cloneElement(children, { id })}
    </label>)
}

const emptyDraft = (domain) => {
  const assetType = ASSET_TYPES[domain][0]
  const protocol = protocolsFor(domain)[0]
  return { code:'', name:'', domain, assetType, protocol, status:'Aktif', channels:channelsFor(assetType) }
}

export default function DeviceProfiles({ tenantId }) {
  const [profiles, setProfiles] = useState([])
  const [filter, setFilter] = useState('all')      // 'all' | domain key
  const [editId, setEditId] = useState(null)         // null | 'new' | profile id
  const [draft, setDraft] = useState(emptyDraft('mfg'))
  const [err, setErr] = useState('')
  // Pemilih metric: panel dengan pencarian + centang banyak sekaligus. Daftar
  // kontrak IT panjang (42 metric), jadi satu dropdown panjang tidak memadai.
  const [pick, setPick] = useState(null)     // null = tertutup; [] = terbuka tanpa pilihan
  const [pickQ, setPickQ] = useState('')

  useEffect(() => { setProfiles(loadProfiles(tenantId)) }, [tenantId])
  const setD = (k, v) => setDraft(d => ({ ...d, [k]: v }))
  const setCh = (i, k, v) => setDraft(d => ({ ...d, channels: d.channels.map((c, x) => x === i ? { ...c, [k]: v } : c) }))
  // Metric boleh dibuang bila perangkatnya memang tidak punya — dan bisa
  // ditambahkan lagi kapan saja dari kontrak, jadi menghapus tidak menutup pintu.
  const delCh = (i) => setDraft(d => ({ ...d, channels: d.channels.filter((_, x) => x !== i) }))
  const addChannels = (names) => setDraft(d => {
    const pool = contractMetricsFor(d.assetType)
    const add = names.map(n => pool.find(x => x.m === n)).filter(Boolean).map(mt => channelFrom(mt))
    return add.length ? { ...d, channels: [...d.channels, ...add] } : d
  })
  // Ganti modul → reset protokol + asset type + metric-rows.
  const setDomain = (dv) => setDraft(d => { const at = ASSET_TYPES[dv][0], pr = protocolsFor(dv)[0]; return { ...d, domain:dv, protocol:pr, assetType:at, channels:channelsFor(at) } })
  // Ganti protokol → metric tetap; label kolom raw ikut protokol.
  const setProto = (pv) => setDraft(d => ({ ...d, protocol:pv }))
  // Ganti asset type → metric-rows di-regenerate dari kontrak (pertahankan raw lama).
  const setAsset = (at) => { closePick(); setDraft(d => ({ ...d, assetType:at, channels:channelsFor(at, d.channels) })) }

  const closePick = () => { setPick(null); setPickQ('') }
  const openAdd = () => { setDraft(emptyDraft(filter === 'all' ? 'mfg' : filter)); setErr(''); closePick(); setEditId('new') }
  const openEdit = (p) => { setDraft({ code:p.code, name:p.name, domain:p.domain, assetType:p.assetType, protocol:p.protocol, status:p.status || 'Aktif', version:p.version, channels: (p.channels || []).length ? p.channels : channelsFor(p.assetType) }); setErr(''); closePick(); setEditId(p.id) }
  const close = () => { setErr(''); setEditId(null) }
  const save = () => {
    if (!draft.name.trim()) { setErr('Brand/Model wajib diisi.'); return }
    // Profil hanya boleh dibuat bila SELURUH metric kontrak sudah punya sumber
    // raw. Metric tanpa sumber raw berarti Telegraf tidak tahu harus menarik
    // dari mana, sehingga nilainya selamanya kosong — dan Alert Rule pada metric
    // itu tidak akan pernah menyala meski terlihat aktif. Menolak di sini jauh
    // lebih murah daripada menemukannya berbulan-bulan kemudian di produksi.
    const map = mappingStatus(draft)
    if (!map.total) { setErr('Profil harus memuat minimal satu metric — tambahkan dari daftar di bawah tabel.'); return }
    if (!map.complete) {
      setErr(`Metric yang dipakai wajib punya sumber. Belum terisi (${map.missing.length}): ${map.missing.join(', ')}. `
        + `Metric yang memang tidak dimiliki perangkat sebaiknya dihapus, bukan dibiarkan kosong.`)
      return
    }
    let code = draft.code.trim() || genCode(draft.assetType, draft.name)
    // Device Profile ID = PRIMARY KEY (unik). Brand/Model boleh sama (mis. Teltonika FMC150) selama ID beda.
    const taken = (c) => profiles.some(p => p.code === c && p.id !== editId)
    if (draft.code.trim() && taken(code)) { setErr(`Device Profile ID "${code}" sudah dipakai — harus unik.`); return }
    if (!draft.code.trim()) { const base = code; let n = 2; while (taken(code)) code = `${base}-${n++}` }   // auto-generate unik
    if (editId === 'new') setProfiles(addProfile(tenantId, { ...draft, code }))
    else setProfiles(updateProfile(tenantId, editId, { ...draft, code, version:(draft.version || 1) + 1 })) // versi naik saat template diubah
    close()
  }
  const del = (p) => setProfiles(removeProfile(tenantId, p.id))

  const shown = profiles.filter(p => filter === 'all' || p.domain === filter)
  const groups = {}
  shown.forEach(p => { (groups[p.assetType] ??= []).push(p) })
  const groupKeys = Object.keys(groups).sort()
  const raw = rawLabelFor(draft.protocol)

  return (<div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Device Profile Type</h1>
          <div className="page-sub">Katalog per <b>brand/model</b> → asset type kanonik. Pilih protokol &amp; asset type → petakan sumber raw ke <b>metric baku</b> (ATMD).</div>
        </div>
        <button className="btn btn-sm-primary" onClick={openAdd}><Plus size={13}/> Buat Device Profile Type</button>
      </div>

      {/* Info alur */}
      <div className="card p-[15px] gap-0" style={{ marginBottom:16, display:'flex', alignItems:'center', gap:10, padding:'12px 16px' }}>
        <Info size={15} style={{ color:'var(--cyan)', flexShrink:0 }}/>
        <span style={{ fontSize:11.5, color:'var(--text-200)', lineHeight:1.5 }}>
          Alur: (1) pilih <b>protokol</b> (dibatasi per modul) → (2) pilih <b>asset type</b> → metric IoT baku muncul otomatis → (3) petakan sumber raw tiap metric. Metric turunan/manual dihitung backend (tidak dipetakan). Registry asset pilih profile → warisi mapping.
        </span>
      </div>

      {/* Filter modul */}
      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:16, flexWrap:'wrap' }}>
        {['all', ...DOMAINS.map(d => d.key)].map(k => (<button key={k} className={`btn ${filter === k ? 'btn-sm-primary' : 'btn-sm-outline'}`} onClick={() => setFilter(k)}>
            {k === 'all' ? 'Semua' : domainLabel(k)}
            <span style={{ marginLeft:6, opacity:.7 }}>{k === 'all' ? profiles.length : profiles.filter(p => p.domain === k).length}</span>
          </button>))}
        <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{shown.length} profile · {groupKeys.length} asset type</span>
      </div>

      {/* Grouped list per asset type kanonik */}
      {groupKeys.length === 0 && <div className="card p-[15px] gap-0" style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Belum ada device profile type</div>}
      {groupKeys.map(at => (<div key={at} className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:14 }}>
          <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:8, background:'var(--bg-overlay)' }}>
            <Layers size={13} style={{ color:'var(--cyan)' }}/>
            <span className="sect-lbl" style={{ margin:0 }}>{at}</span>
            <span style={{ fontSize:10.5, color:'var(--text-300)' }}>· {groups[at].length} brand/model · {domainLabel(groups[at][0].domain)}</span>
          </div>
          <div style={{ overflowX:'auto' }}>
            <div className="table-container"><table className="table dtable" style={{ minWidth:720 }}>
              <thead><tr><th>Device Profile ID</th><th>Brand / Model</th><th>Protokol / Adapter</th><th>Metric terpetakan</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {groups[at].map(p => {
                  const mapped = mappedCount(p)
                  const map = mappingStatus(p)
                  return (<tr key={p.id}>
                      <td className="mono" style={{ color:'var(--cyan)', fontSize:11 }}>{p.code}</td>
                      <td style={{ fontSize:12, color:'var(--text-100)', fontWeight:500, display:'flex', alignItems:'center', gap:7 }}><Cpu size={13} style={{ color:'var(--text-300)' }}/>{p.name}</td>
                      <td><span className="tag" style={{ fontSize:9.5 }}>{p.protocol}</span></td>
                      <td style={{ fontSize:11, fontFamily:'var(--font-mono)',
                        color: map.complete ? 'var(--up)' : 'var(--warn)' }}>
                        {mapped} metric
                        {!map.complete && (
                          <div style={{ fontSize:9.5, color:'var(--warn)', fontFamily:'inherit', marginTop:2, maxWidth:190, lineHeight:1.4 }}
                            title={`Belum dipetakan: ${map.missing.join(', ')}`}>
                            {map.missing.length} belum dipetakan
                          </div>
                        )}
                      </td>
                      <td><span className={`badge ${stColor[p.status] || 'badge-info'}`} style={{ fontSize:9 }}>{p.status || 'Aktif'}</span></td>
                      <td>
                        <div style={{ display:'flex', gap:6 }}>
                          <button className="btn btn-sm-ghost" title="Edit" aria-label={`Edit ${p.name}`} onClick={() => openEdit(p)} style={{ padding:'3px 8px' }}><Edit2 size={12}/></button>
                          <button className="btn btn-sm-ghost" title="Hapus" aria-label={`Hapus ${p.name}`} onClick={() => del(p)} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button>
                        </div>
                      </td>
                    </tr>)
                })}
              </tbody>
            </table></div>
          </div>
        </div>))}

      {/* Modal editor */}
      {editId && (<div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:90, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }} onClick={e => { if (e.target === e.currentTarget) close() }}>
          <div role="dialog" aria-modal="true" aria-label={editId === 'new' ? 'Buat Device Profile Type' : 'Edit Device Profile Type'} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border-base)', borderRadius:10, width:820, maxWidth:'96vw', maxHeight:'92vh', overflow:'auto', boxShadow:'0 24px 64px rgba(0,0,0,.5)' }}>
            <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--border-dim)', display:'flex', justifyContent:'space-between', alignItems:'center', position:'sticky', top:0, background:'var(--bg-elevated)', zIndex:1 }}>
              <h2 style={{ fontSize:15, fontWeight:700, color:'var(--text-100)' }}>{editId === 'new' ? 'Buat Device Profile Type' : 'Edit Device Profile Type'}</h2>
              <button className="btn btn-sm-ghost" aria-label="Tutup" onClick={close}><X size={14}/></button>
            </div>
            <div style={{ padding:'20px', display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:14 }}>
              <Field label="Brand / Model"><input className="input" placeholder="cth. Schneider PM5560" value={draft.name} onChange={e => setD('name', e.target.value)}/></Field>
              <Field label="Device Profile ID · kunci unik"><input className="input" style={{ fontFamily:'var(--font-mono)' }} placeholder={genCode(draft.assetType, draft.name)} value={draft.code} onChange={e => setD('code', e.target.value)}/></Field>
              <Field label="Status"><select className="select w-full" style={{ cursor:'pointer' }} value={draft.status} onChange={e => setD('status', e.target.value)}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Modul"><select className="select w-full" style={{ cursor:'pointer' }} value={draft.domain} onChange={e => setDomain(e.target.value)}>{DOMAINS.map(d => <option key={d.key} value={d.key}>{d.label}</option>)}</select></Field>
              <Field label={`Protokol / Adapter · MVP ${domainLabel(draft.domain)}`}><select className="select w-full" style={{ cursor: protocolsFor(draft.domain).length > 1 ? 'pointer' : 'default' }} disabled={protocolsFor(draft.domain).length === 1} value={draft.protocol} onChange={e => setProto(e.target.value)}>{protocolsFor(draft.domain).map(p => <option key={p}>{p}</option>)}</select></Field>
              <Field label="Asset Type (kanonik)"><select className="select w-full" style={{ cursor:'pointer' }} value={draft.assetType} onChange={e => setAsset(e.target.value)}>{(ASSET_TYPES[draft.domain] || []).map(a => <option key={a}>{a}</option>)}</select></Field>
            </div>

            {/* Mapping — baris = kontrak metric IoT asset type; sumber raw menyesuaikan protokol */}
            <div style={{ padding:'0 20px 8px' }}>
              <div className="sect-lbl mb-2" style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
                <Link2 size={13} style={{ color:'var(--cyan)' }}/> Mapping metric ({draft.assetType}) — sumber via <b style={{ color:'var(--cyan)' }}>{draft.protocol}</b>
                <span style={{ marginLeft:'auto', fontSize:10.5, fontFamily:'var(--font-mono)',
                  color: mappingStatus(draft).complete ? 'var(--up)' : 'var(--warn)' }}>
                  {draft.channels.filter(channelMapped).length} metric terpetakan
                  {!mappingStatus(draft).complete && ` · ${mappingStatus(draft).missing.length} belum punya sumber`}
                </span>
              </div>
              <div style={{ overflowX:'auto', border:'1px solid var(--border-dim)', borderRadius:8 }}>
                <div className="table-container"><table className="table dtable" style={{ minWidth:900 }}>
                  <thead><tr><th>Metric (backend)</th><th title="Kosong = scalar; selain itu nama tabel SNMP yang di-walk bersama">Tabel</th><th>envelopeKey (→ REST)</th><th>{raw.label} (Telegraf)</th><th>Datatype</th><th>Scale</th><th>Offset</th><th>Unit</th><th></th></tr></thead>
                  <tbody>
                    {draft.channels.length === 0 && <tr><td colSpan={9} style={{ textAlign:'center', padding:18, color:'var(--text-300)', fontSize:11.5 }}>Belum ada metric — tambahkan dari daftar di bawah tabel.</td></tr>}
                    {draft.channels.map((c, i) => (<tr key={c.metric}>
                        <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:channelMapped(c) ? 'var(--up)' : 'var(--text-200)' }}>
                          {channelMapped(c) ? '● ' : '○ '}{c.metric}
                          {c.is_tag && <span title="Dipakai sebagai label (tag), bukan angka yang diukur" style={{ marginLeft:6, fontSize:9, color:'var(--text-300)', border:'1px solid var(--border-dim)', borderRadius:3, padding:'0 4px' }}>tag</span>}
                        </td>
                        <td style={{ fontSize:11, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>
                          {c.table || 'scalar'}{c.index_as_tag && <span title="Nilainya dari index baris, bukan dari OID"> · idx</span>}
                        </td>
                        <td><input className="input" style={{ ...CELL, fontFamily:'var(--font-mono)', minWidth:120 }} placeholder="activePower" value={c.envelopeKey || ''} onChange={e => setCh(i, 'envelopeKey', e.target.value)}/></td>
                        <td>
                          {c.index_as_tag
                            ? <span style={{ fontSize:11, color:'var(--text-300)', fontStyle:'italic' }} title="Nilainya diambil dari index baris tabel, bukan dari OID">dari index baris</span>
                            : <input className="input" style={{ ...CELL, fontFamily:'var(--font-mono)', minWidth:150 }} placeholder={raw.ph} value={c.raw} onChange={e => setCh(i, 'raw', e.target.value)}/>}
                        </td>
                        <td><select className="select w-full" style={{ ...CELL, cursor:'pointer' }} value={c.datatype} onChange={e => setCh(i, 'datatype', e.target.value)}>{DATATYPES.map(d => <option key={d}>{d}</option>)}</select></td>
                        {/* Tag adalah label teks, bukan angka — scale & offset tidak berlaku. */}
                        <td><input className="input" style={{ ...CELL, width:64, fontFamily:'var(--font-mono)', opacity: c.is_tag ? .4 : 1 }} disabled={!!c.is_tag} value={c.scale} onChange={e => setCh(i, 'scale', e.target.value)}/></td>
                        <td><input className="input" style={{ ...CELL, width:64, fontFamily:'var(--font-mono)', opacity: c.is_tag ? .4 : 1 }} disabled={!!c.is_tag} value={c.offset} onChange={e => setCh(i, 'offset', e.target.value)}/></td>
                        <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{c.unit}</td>
                        <td>
                          <button className="btn btn-sm-ghost" title={`Hapus metric ${c.metric}`} aria-label={`Hapus metric ${c.metric}`}
                            onClick={() => delCh(i)} style={{ padding:'2px 6px', color:'var(--down)' }}><Trash2 size={12}/></button>
                        </td>
                      </tr>))}
                  </tbody>
                </table></div>
              </div>
              {(() => {
                const used = new Set(draft.channels.map(c => c.metric))
                const rest = contractMetricsFor(draft.assetType).filter(mt => !used.has(mt.m))
                const q = pickQ.trim().toLowerCase()
                // Pencarian menyapu nama metric, nama tabel, dan satuan — orang
                // mencari "interface" atau "bgp" sama seringnya dengan nama persis.
                const hits = rest.filter(mt => !q || `${mt.m} ${mt.tbl} ${mt.u}`.toLowerCase().includes(q))
                const sel = pick || []
                const toggle = (m) => setPick(p => (p || []).includes(m) ? p.filter(x => x !== m) : [...(p || []), m])
                const allHit = hits.length > 0 && hits.every(mt => sel.includes(mt.m))
                return (
                  <div style={{ marginTop:10 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
                      <button type="button" className="btn btn-sm-outline" disabled={!rest.length}
                        onClick={() => (pick ? closePick() : setPick([]))}>
                        <Plus size={12}/> Tambah metric{rest.length ? ` (${rest.length} tersedia)` : ' — semua sudah dipakai'}
                      </button>
                      <span style={{ fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>
                        Metric yang tidak dimiliki perangkat boleh dihapus lewat ikon tong sampah, dan bisa ditambahkan lagi dari sini.
                      </span>
                    </div>

                    {pick && (
                      <div style={{ marginTop:8, border:'1px solid var(--border-base)', borderRadius:8, background:'var(--bg-overlay)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:8, padding:'9px 11px', borderBottom:'1px solid var(--border-dim)' }}>
                          <Search size={13} style={{ color:'var(--text-300)', flexShrink:0 }}/>
                          <input className="input" autoFocus value={pickQ} onChange={e => setPickQ(e.target.value)} aria-label="Cari metric"
                            placeholder="Cari metric, tabel, atau satuan — mis. interface, bgp, percent"
                            style={{ ...CELL, flex:1, border:'none', background:'transparent' }}/>
                          <span style={{ fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{hits.length} hasil</span>
                          <button type="button" className="btn btn-sm-ghost" style={{ fontSize:10.5, padding:'2px 7px' }}
                            disabled={!hits.length}
                            onClick={() => setPick(allHit
                              ? sel.filter(m => !hits.some(h => h.m === m))
                              : [...new Set([...sel, ...hits.map(h => h.m)])])}>
                            {allHit ? 'Batal pilih semua' : 'Pilih semua hasil'}
                          </button>
                        </div>

                        <div style={{ maxHeight:220, overflowY:'auto', padding:'4px 0' }}>
                          {hits.length === 0 && (
                            <div style={{ padding:'14px 12px', fontSize:11.5, color:'var(--text-300)', textAlign:'center' }}>
                              Tidak ada metric kontrak yang cocok.
                            </div>
                          )}
                          {hits.map(mt => (
                            <label key={mt.m} style={{ display:'flex', alignItems:'center', gap:9, padding:'5px 12px', cursor:'pointer', fontSize:12 }}>
                              <input className="input" type="checkbox" style={{ width:'auto' }} checked={sel.includes(mt.m)} onChange={() => toggle(mt.m)}/>
                              <span style={{ fontFamily:'var(--font-mono)', color:'var(--text-100)' }}>{mt.m}</span>
                              <span style={{ fontSize:10.5, color:'var(--text-300)' }}>{mt.tbl || 'scalar'}{mt.u ? ` · ${mt.u}` : ''}</span>
                              {mt.tag && <span style={{ fontSize:9, color:'var(--text-300)', border:'1px solid var(--border-dim)', borderRadius:3, padding:'0 4px' }}>tag</span>}
                            </label>
                          ))}
                        </div>

                        <div style={{ display:'flex', alignItems:'center', gap:8, padding:'9px 11px', borderTop:'1px solid var(--border-dim)' }}>
                          <span style={{ fontSize:11, color:'var(--text-300)' }}>{sel.length} dipilih</span>
                          <button type="button" className="btn btn-sm-ghost" style={{ marginLeft:'auto' }} onClick={closePick}>Tutup</button>
                          <button type="button" className="btn btn-sm-primary" disabled={!sel.length}
                            onClick={() => { addChannels(sel); closePick() }}>
                            <Plus size={12}/> Tambah{sel.length ? ` ${sel.length} metric` : ''}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}
              <span style={{ fontSize:10.5, color:'var(--text-300)', marginTop:8, display:'inline-flex', alignItems:'center', gap:5, lineHeight:1.5 }}>
                <Check size={11} style={{ color:'var(--up)' }}/> 3 lapis: <b style={{ color:'var(--text-200)' }}>metric</b> = nama seragam backend · <b style={{ color:'var(--text-200)' }}>envelopeKey</b> = JSON key ke REST API · <b style={{ color:'var(--text-200)' }}>raw</b> = OID/register/NodeId disimpan di Telegraf untuk polling.
              </span>
            </div>

            <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border-dim)', display:'flex', justifyContent:'flex-end', gap:8, alignItems:'center', position:'sticky', bottom:0, background:'var(--bg-elevated)' }}>
              {err && <span style={{ marginRight:'auto', fontSize:11.5, color:'var(--down)' }}>{err}</span>}
              {(() => {
                const map = mappingStatus(draft)
                const blocked = !draft.name.trim() || !map.complete
                const why = !draft.name.trim() ? 'Brand/Model wajib diisi'
                  : !map.complete ? `${map.total - map.mapped} metric belum dipetakan: ${map.missing.join(', ')}`
                  : undefined
                return (<>
                  {blocked && (
                    <span style={{ flex:1, fontSize:11, color:'var(--warn)', lineHeight:1.45, textAlign:'left' }}>
                      {why}
                    </span>
                  )}
                  <button className="btn btn-sm-outline" onClick={close}>Batal</button>
                  <button className="btn btn-sm-primary" onClick={save} disabled={blocked} title={why}>
                    {editId === 'new' ? 'Buat' : 'Simpan'}
                  </button>
                </>)
              })()}
            </div>
          </div>
        </div>)}
    </div>)
}
