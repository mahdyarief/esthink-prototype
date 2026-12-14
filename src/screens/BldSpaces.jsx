import SearchSelect from '../components/SearchSelect'
import { useState, useEffect, Fragment } from 'react'
import { Building2, Edit2, Eraser, Search, ShieldAlert, Layers, ChevronDown, ChevronRight, Clock, MapPin, AlertTriangle, Upload, Download, Users, Timer, BarChart3 } from 'lucide-react'
import { INPUT, SELECT, Field, Modal, SourceNote } from '../components/HcUi'
import {
  Spaces, loadSpaceTemplates, spaceTemplate, OCC_SOURCES, spaceStatus, SPACE_STATUS_META, bldThreshold,
  SPACE_LEVEL_LABEL, buildingsWithoutSpaces,
  SENSOR_SOURCES, utilKind, UTIL_KIND_LABEL, capacityUtil, timeUsage, hourLabel, SPACE_CSV_TEMPLATE, planSpaceImport, applySpaceImport,
  OP_DAYS, loadOpHours, opHoursOf, saveOpHours, availableHours30, opHoursLabel,
} from '../lib/bldOps'
import { zoneCompleteness } from '../lib/bldCompleteness'

// ── Building · Gedung & Ruang ────────────────────────────────────────────────
// Susunan site → gedung → lantai → zona → ruang dibuat di Settings → Hierarki
// Lokasi (satu pohon untuk semua modul). Layar ini TIDAK membuat lokasi; ia
// melengkapi data Building untuk lokasi yang sudah ada: luas USABLE (bukan luas
// kotor), klasifikasi, criticality, zona kritikal, kapasitas, dan okupansi.
// Lokasi yang belum dilengkapi tampil "Belum dilengkapi" dan belum ikut dihitung.
const critC = { Tinggi:'var(--down)', Sedang:'var(--warn)', Rendah:'var(--text-300)' }
// Okupansi & utilisasi sengaja TIDAK jadi kolom: tidak semua zona dipantau, jadi
// datanya baru tampil saat nama zona diklik (MoM B.3.1).
const TH = ['Kode', 'Zona / Ruang', 'Tingkat', 'Klasifikasi', 'Usable m²', 'Criticality', 'Sumber utilisasi', 'Aset', 'Aksi']
const KIND_C = { kapasitas:'var(--cyan)', waktu:'#a855f7' }

// Detail okupansi & utilisasi satu zona — hanya muncul saat nama zona diklik.
function ZoneUsage({ r, st, tid, hours, onNavigate }) {
  const box = { background:'var(--bg-card)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'10px 14px' }
  const lbl = { fontSize:10.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:0.4, fontWeight:600 }
  const big = { fontFamily:'var(--font-mono)', fontSize:20, fontWeight:700, color:'var(--text-100)' }
  if (!r.utilKind) return (
    <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Zona ini tidak dipantau, jadi tidak ada data okupansi maupun utilisasi. Pilih sumber utilisasi (sensor people counting, sensor okupansi, atau catatan badge) lewat Edit bila ruang ini perlu dipantau.</div>
  )
  const statusBadge = <span className={`badge ${SPACE_STATUS_META[st].c}`} style={{ fontSize:9 }}>{SPACE_STATUS_META[st].l}</span>
  if (r.utilKind === 'kapasitas') {
    const c = capacityUtil(r)
    return (
      <div style={{ display:'flex', gap:12, flexWrap:'wrap', alignItems:'stretch' }}>
        <div style={{ ...box, minWidth:260, borderLeft:`3px solid ${c?.over ? 'var(--down)' : KIND_C.kapasitas}` }}>
          <div style={lbl}><Users size={11} style={{ verticalAlign:-1 }}/> Utilisasi kapasitas</div>
          {c ? (<>
            <div style={{ display:'flex', alignItems:'baseline', gap:8, marginTop:4 }}>
              <span style={{ ...big, color: c.over ? 'var(--down)' : 'var(--text-100)' }}>{c.pct}%</span>
              {c.over && <span className="badge badge-critical" style={{ fontSize:9 }}>Melebihi kapasitas</span>}
            </div>
            <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden', margin:'6px 0' }}><div style={{ width:`${Math.min(100, c.pct)}%`, height:'100%', background: c.over ? 'var(--down)' : KIND_C.kapasitas }}/></div>
            <div style={{ fontSize:11.5, color:'var(--text-200)' }}><b>{c.people}</b> orang terbaca ÷ kapasitas <b>{c.capacity}</b> orang{c.over ? ` · lebih ${c.people - c.capacity} orang` : ''}</div>
            {!c.over && <div style={{ marginTop:6, display:'flex', gap:6, alignItems:'center', fontSize:11, color:'var(--text-300)' }}>Status {statusBadge}{r.lowDays > 0 ? ` · ${r.lowDays} hari di bawah ambang` : ''}</div>}
          </>) : <div style={{ fontSize:11.5, color:'var(--text-300)', marginTop:4 }}>{Number(r.capacity) > 0 ? 'Menunggu data jumlah orang dari sumber.' : 'Kapasitas ruang belum diisi; lengkapi lewat Edit.'}</div>}
        </div>
        <div style={{ ...box, flex:1, minWidth:220, fontSize:11.5, color:'var(--text-200)', lineHeight:1.7 }}>
          <div>Sumber: <b>{r.occSource}</b>{r.sensor ? <span style={{ fontFamily:'var(--font-mono)' }}> · {r.sensor}</span> : null}</div>
          <div style={{ color:'var(--text-300)' }}>{r.occSource === 'Access log badge' ? 'Jumlah orang dihitung dari catatan badge access control' : 'Sensor people counting menghitung jumlah orang di ruang'}, jadi hasilnya persentase terhadap kapasitas dan bisa lebih dari 100%. Lama pemakaian ruang (utilisasi waktu) butuh sensor okupansi.</div>
        </div>
      </div>
    )
  }
  const t = timeUsage(r, tid, hours)
  if (!t) return <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Sumber: sensor okupansi <span style={{ fontFamily:'var(--font-mono)' }}>{r.sensor}</span>. Menunggu data dari sensor.</div>
  const maxH = Math.max(...t.hourly)
  return (
    <div style={{ display:'flex', gap:12, flexWrap:'wrap', alignItems:'stretch' }}>
      <div style={{ ...box, minWidth:220, borderLeft:`3px solid ${KIND_C.waktu}` }}>
        <div style={lbl}><Timer size={11} style={{ verticalAlign:-1 }}/> Utilisasi waktu</div>
        <div style={{ display:'flex', alignItems:'baseline', gap:8, marginTop:4 }}><span style={big}>{String(t.hoursDay).replace('.', ',')} jam</span><span style={{ fontSize:11, color:'var(--text-300)' }}>/ hari</span></div>
        <div style={{ fontSize:11.5, color:'var(--text-200)' }}>÷ 24 jam = <b>{String(t.pct).replace('.', ',')}%</b> · rata-rata 30 hari</div>
        <div style={{ marginTop:6, display:'flex', gap:6, alignItems:'center', fontSize:11, color:'var(--text-300)' }}>Status {statusBadge}{r.lowDays > 0 ? ` · ${r.lowDays} hari di bawah ambang` : ''}</div>
      </div>
      <div style={{ ...box, flex:1, minWidth:300 }}>
        <div style={{ display:'flex', alignItems:'center', marginBottom:6 }}>
          <span style={lbl}>Paling sering dipakai: <span style={{ color:'var(--text-100)', textTransform:'none' }}>pukul {hourLabel(t.peakHour)}</span></span>
          <span style={{ marginLeft:'auto', fontSize:10.5, color:'var(--text-300)' }}>Sensor <span style={{ fontFamily:'var(--font-mono)' }}>{r.sensor}</span></span>
        </div>
        <div style={{ display:'flex', alignItems:'flex-end', gap:2, height:44 }} aria-label="Profil pemakaian per jam">
          {t.hourly.map((v, h) => <div key={h} title={`${hourLabel(h)} · ${Math.round(v * 60)} menit/hari`} style={{ flex:1, height:`${Math.max(4, 100 * v / maxH)}%`, background: h === t.peakHour ? KIND_C.waktu : 'var(--border-base)', borderRadius:2 }}/>)}
        </div>
        <div style={{ display:'flex', justifyContent:'space-between', fontSize:9.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', marginTop:2 }}><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
        <button className="btn btn-sm-ghost" style={{ marginTop:6, padding:'2px 8px', fontSize:11 }} onClick={() => onNavigate?.('bld-reports')}><BarChart3 size={12}/> Analisis 30 hari di Reports</button>
      </div>
    </div>
  )
}

export default function BldSpaces({ tenantId, onNavigate }) {
  const [rows, setRows] = useState([])
  const [empty, setEmpty] = useState([])
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(null)
  const [closed, setClosed] = useState({})
  const [openZ, setOpenZ] = useState({})   // detail utilisasi per zona, dibuka saat nama zona diklik
  const [hours, setHours] = useState({})
  const [comp, setComp] = useState({ byNode:{}, unlinked:[] })
  const [detail, setDetail] = useState(null)   // baris yang rincian kelengkapan asetnya dibuka
  const [confirm, setConfirm] = useState(null)
  const [hForm, setHForm] = useState(null)   // { key, building, days, open, close }
  const [tpls, setTpls] = useState([])
  const [imp, setImp] = useState(null)   // { text, plan }
  const tpl = (cls) => spaceTemplate(tpls, cls)
  useEffect(() => { setTpls(loadSpaceTemplates(tenantId)); setRows(Spaces.all(tenantId)); setComp(zoneCompleteness(tenantId)); setEmpty(buildingsWithoutSpaces(tenantId)); setHours(loadOpHours(tenantId)) }, [tenantId])

  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const pickClass = (cls) => setForm(f => ({ ...f, cls, crit: tpl(cls).crit, critical: f.ownerIt ? true : !!tpl(cls).critical }))
  const [err, setErr] = useState('')
  const openEdit = (r) => { setErr(''); setForm({ ...r, usableM2: r.usableM2 || '', capacity: r.capacity || '', sensor: r.sensor || '' }) }
  const bySensor = SENSOR_SOURCES.includes(form?.occSource)
  const byCapacity = utilKind(form?.occSource) === 'kapasitas'
  const canSave = form && Number(form.usableM2) > 0 && (!bySensor || form.sensor.trim()) && (!byCapacity || Number(form.capacity) > 0)
  const save = () => {
    // Satu sensor hanya untuk satu ruang.
    const clash = bySensor && rows.find(r => r.nodeId !== form.nodeId && r.sensor && r.sensor.toLowerCase() === form.sensor.trim().toLowerCase())
    if (clash) { setErr(`Sensor ${form.sensor.trim()} sudah dipakai ${clash.zone}. Satu sensor hanya untuk satu ruang.`); return }
    setRows(Spaces.setAttrs(tenantId, form.nodeId, {
      code:form.code, cls:form.cls, crit:form.crit, critical:!!form.critical, occSource:form.occSource,
      // Utilisasi, hari berturut-turut rendah, dan jumlah orang TIDAK diisi di sini:
      // semuanya hasil baca sensor people counting / sensor okupansi / catatan badge.
      sensor: bySensor ? form.sensor.trim() : '', usableM2:Number(form.usableM2), capacity:Number(form.capacity || 0),
      ...(form.occSource === '—' ? { util30:null, lowDays:0 } : {}),   // tanpa sumber → utilisasi Not Available
    }))
    setComp(zoneCompleteness(tenantId))   // klasifikasi bisa berubah → butir template ikut berubah
    setForm(null)
  }
  const goHierarchy = () => onNavigate?.('location-hierarchy')

  const filtered = rows.filter(r => !search || `${r.code} ${r.zone} ${r.parentZone} ${r.building} ${r.floor} ${r.cls} ${r.site}`.toLowerCase().includes(search.toLowerCase()))
  const done = rows.filter(r => r.complete)
  const todo = rows.filter(r => !r.complete)
  const totalM2 = done.reduce((a, r) => a + Number(r.usableM2 || 0), 0)
  const vacant = done.filter(r => spaceStatus(r, tenantId) === 'vacant')
  const critical = done.filter(r => r.critical)
  const monitored = done.filter(r => r.utilKind)
  const overCap = done.filter(r => capacityUtil(r)?.over)
  const downloadTpl = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF' + SPACE_CSV_TEMPLATE], { type:'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = 'template_data_ruang.csv'; a.click(); URL.revokeObjectURL(url)
  }
  const readFile = (f) => { if (!f) return; const fr = new FileReader(); fr.onload = () => setImp({ text:String(fr.result), plan:planSpaceImport(tenantId, String(fr.result), tpls), file:f.name }); fr.readAsText(f) }
  const applyImport = () => { setRows(applySpaceImport(tenantId, imp.plan)); setComp(zoneCompleteness(tenantId)); setImp(null) }

  // Kelompok gedung → lantai, mengikuti pohon lokasi. Basement (B2, B1) dulu, lalu lantai 1, 2, …
  const floorKey = (f) => /^B(\d+)/i.test(f) ? -Number(f.match(/\d+/)[0]) : Number((f.match(/\d+/) || [0])[0])
  const tree = {}
  filtered.slice().sort((a, b) => a.site.localeCompare(b.site) || a.building.localeCompare(b.building) || floorKey(a.floor) - floorKey(b.floor))
    .forEach(r => { ((tree[r.buildingId] ??= { name:r.building, site:r.site, floors:{} }).floors[r.floor] ??= []).push(r) })
  const vp = bldThreshold(tenantId, 'vacantPct'), vd = bldThreshold(tenantId, 'vacantDays')

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Building · Gedung & Ruang</h1>
          <div className="page-sub">Data ruang untuk lokasi di Hierarki Lokasi: luas usable, klasifikasi, criticality, dan sumber utilisasi. Klik nama zona untuk melihat okupansi & utilisasinya.</div>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <button className="btn btn-sm-outline" onClick={() => setImp({ text:'', plan:null })}><Upload size={13}/> Import data ruang</button>
          <button className="btn btn-sm-outline" onClick={goHierarchy}><MapPin size={13}/> Kelola susunan di Hierarki Lokasi</button>
        </div>
      </div>

      <div className="g4 mb-4">
        {[
          { l:'Luas Usable', v:`${totalM2.toLocaleString('id-ID')} m²`, c:'var(--cyan)', s:`${new Set(done.map(r => r.buildingId)).size} gedung · ${done.length} zona/ruang lengkap` },
          { l:'Belum Dilengkapi', v:String(todo.length), c: todo.length ? 'var(--warn)' : 'var(--up)', s: todo.length ? 'Belum ikut dihitung di energi, biaya, dan kapasitas' : 'Semua lokasi sudah punya data ruang' },
          { l:'Zona Kritikal', v:String(critical.length), c:'var(--down)', s:critical.map(r => r.zone).join(', ') || '—' },
          { l:'Zona Vacant', v:String(vacant.length), c: vacant.length ? 'var(--warn)' : 'var(--up)', s:`${vacant.reduce((a, r) => a + Number(r.usableM2), 0)} m² · < ${vp}% selama ≥ ${vd} hari · ${monitored.length} dari ${done.length} zona dipantau${overCap.length ? ` · ${overCap.length} melebihi kapasitas` : ''}` },
        ].map(k => (
          <div key={k.l} className="kpi">
            <div className="kpi-label">{k.l}</div>
            <div className="kpi-value" style={{ color:k.c, fontSize:k.v.length > 8 ? 17 : undefined }}>{k.v}</div>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:4, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }} title={k.s}>{k.s}</div>
            <Building2 size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      {empty.length > 0 && (
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:16, padding:'10px 14px', border:'1px solid var(--border-base)', borderRadius:8, fontSize:12, color:'var(--text-200)' }}>
          <AlertTriangle size={14} style={{ color:'var(--warn)', flexShrink:0 }}/>
          <span>Gedung tanpa zona atau ruang: <b>{empty.join(', ')}</b>. Tambahkan lantai dan zonanya di Hierarki Lokasi supaya muncul di sini.</span>
        </div>
      )}

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', gap:10, alignItems:'center' }}>
          <span className="sect-lbl">Building & Space Registry</span>
          <Search size={13} style={{ color:'var(--text-300)', marginLeft:12 }}/>
          <input className="input" aria-label="Cari zona" placeholder="Cari zona / gedung / lantai / klasifikasi..." value={search} onChange={e => setSearch(e.target.value)} style={{ width:280, padding:'5px 10px', fontSize:12 }}/>
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-300)' }}>{filtered.length} zona/ruang</span>
        </div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr>{TH.map((h, i) => <th key={h} style={{ textAlign: i === 4 ? 'right' : undefined }}>{h}</th>)}</tr></thead>
            <tbody>
              {Object.keys(tree).length === 0 && <tr><td colSpan={TH.length} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Belum ada zona atau ruang. Susun gedung, lantai, dan zonanya di Hierarki Lokasi.</td></tr>}
              {Object.entries(tree).map(([bid, b]) => {
                const all = Object.values(b.floors).flat()
                const bm2 = all.reduce((a, r) => a + Number(r.usableM2 || 0), 0)
                const oh = opHoursOf(tenantId, bid, hours)
                return [
                  <tr key={bid} style={{ background:'var(--bg-overlay)', cursor:'pointer' }} onClick={() => setClosed(c => ({ ...c, [bid]: !c[bid] }))}>
                    <td colSpan={TH.length} style={{ fontSize:12, fontWeight:700, color:'var(--text-100)' }}>
                      {closed[bid] ? <ChevronRight size={12}/> : <ChevronDown size={12}/>} {b.name}
                      <span style={{ fontWeight:400, color:'var(--text-300)', marginLeft:10, fontSize:11 }}>{b.site ? `${b.site} · ` : ''}{Object.keys(b.floors).length} lantai · {bm2.toLocaleString('id-ID')} m² usable</span>
                      <span style={{ fontWeight:400, color:'var(--text-200)', marginLeft:16, fontSize:11 }}><Clock size={11} style={{ verticalAlign:-1 }}/> Jam operasional: {opHoursLabel(oh)}</span>
                      <button className="btn btn-sm-ghost" style={{ padding:'1px 8px', fontSize:11, marginLeft:6 }} onClick={e => { e.stopPropagation(); setHForm({ key:bid, building:b.name, ...oh }) }}>Ubah</button>
                    </td>
                  </tr>,
                  ...(closed[bid] ? [] : Object.entries(b.floors).flatMap(([fl, zs]) => [
                    <tr key={bid + fl}>
                      <td colSpan={TH.length} style={{ fontSize:11, color:'var(--cyan)', paddingLeft:28, fontWeight:600 }}><Layers size={11} style={{ verticalAlign:-1 }}/> {fl === '—' ? 'Tanpa lantai' : fl} <span style={{ color:'var(--text-300)', fontWeight:400 }}>· {zs.reduce((a, r) => a + Number(r.usableM2 || 0), 0).toLocaleString('id-ID')} m²</span></td>
                    </tr>,
                    ...zs.map(r => {
                      const st = spaceStatus(r, tenantId)
                      const dash = <span style={{ color:'var(--text-300)' }}>—</span>
                      return (
                        <Fragment key={r.id}>
                        <tr>
                          <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)', paddingLeft:44, whiteSpace:'nowrap' }}>{r.code || '—'}</td>
                          <td onClick={() => setOpenZ(o => ({ ...o, [r.id]: !o[r.id] }))} style={{ fontSize:12, color:'var(--text-100)', fontWeight:500, cursor:'pointer' }} title="Klik untuk melihat okupansi & utilisasi">{openZ[r.id] ? '▾ ' : '▸ '}{r.parentZone && <span style={{ color:'var(--text-300)', fontWeight:400 }}>{r.parentZone} › </span>}{r.zone} {r.complete && r.critical && <ShieldAlert size={11} style={{ color:'var(--down)', verticalAlign:-1 }} aria-label="Zona kritikal"/>}</td>
                          <td style={{ fontSize:11, color:'var(--text-300)', whiteSpace:'nowrap' }}>{SPACE_LEVEL_LABEL[r.level]}{r.ownerIt && <span className="badge badge-cyan" style={{ fontSize:8.5, marginLeft:5 }}>IT</span>}</td>
                          {r.complete ? (<>
                            <td><span className="tag" style={{ fontSize:9.5 }}>{r.cls}</span></td>
                            <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:12 }}>{Number(r.usableM2).toLocaleString('id-ID')}</td>
                            <td><span style={{ fontSize:11, color:critC[r.crit], fontWeight:600 }}>{r.crit}</span></td>
                            <td style={{ fontSize:11, color:'var(--text-300)', whiteSpace:'nowrap' }}>{r.utilKind ? (<>
                              <span style={{ fontSize:10, fontWeight:600, color:KIND_C[r.utilKind] }}>{r.utilKind === 'kapasitas' ? 'Kapasitas' : 'Waktu'}</span>
                              <span style={{ fontFamily:'var(--font-mono)', color:'var(--text-200)', marginLeft:6 }}>{r.sensor || 'Catatan badge'}</span>
                            </>) : <span style={{ fontStyle:'italic' }}>Tidak dipantau</span>}</td>
                            <td>{(() => { const c = comp.byNode[r.nodeId]; if (!c || !c.total) return <span style={{ color:'var(--text-300)' }}>—</span>; const full = c.have === c.total; return (
                              <button className="btn btn-sm-ghost" title="Lihat kelengkapan aset" aria-label={`Kelengkapan aset ${r.zone}`} onClick={() => setDetail(r)} style={{ padding:'2px 8px', fontFamily:'var(--font-mono)', fontSize:11.5, fontWeight:600, color: full ? 'var(--up)' : c.have ? 'var(--warn)' : 'var(--down)' }}>{c.have}/{c.total}</button>) })()}</td>
                            <td><div style={{ display:'flex', gap:6 }}>
                              <button className="btn btn-sm-ghost" title="Edit data ruang" aria-label={`Edit ${r.zone}`} onClick={() => openEdit(r)} style={{ padding:'3px 8px' }}><Edit2 size={12}/></button>
                              <button className="btn btn-sm-ghost" title="Kosongkan data ruang (lokasi tetap ada)" aria-label={`Kosongkan data ${r.zone}`} onClick={() => setConfirm(r)} style={{ padding:'3px 8px', color:'var(--down)' }}><Eraser size={12}/></button>
                            </div></td>
                          </>) : (<>
                            <td>{dash}</td><td style={{ textAlign:'right' }}>{dash}</td><td>{dash}</td>
                            <td><span className="badge badge-warn" style={{ fontSize:9 }}>Belum dilengkapi</span></td>
                            <td>{dash}</td>
                            <td><button className="btn btn-sm-outline" onClick={() => openEdit(r)} style={{ padding:'3px 8px', fontSize:11 }}>Lengkapi</button></td>
                          </>)}
                        </tr>
                        {openZ[r.id] && (
                          <tr style={{ background:'var(--bg-overlay)' }}>
                            <td colSpan={TH.length} style={{ padding:'10px 16px 12px 44px' }}>
                              {r.complete ? <ZoneUsage r={r} st={st} tid={tenantId} hours={hours} onNavigate={onNavigate}/> : <span style={{ fontSize:11.5, color:'var(--text-300)' }}>Lengkapi data ruang dulu untuk melihat okupansi dan utilisasi.</span>}
                            </td>
                          </tr>
                        )}
                        </Fragment>
                      )
                    }),
                  ])),
                ]
              })}
            </tbody>
          </table></div>
        </div>
        <div style={{ padding:'0 16px 10px' }}><SourceNote>susunan gedung, lantai, zona, dan ruang dari Settings → Hierarki Lokasi; menambah, mengganti nama, atau menghapus lokasi dilakukan di sana. Ruang Server milik IT ikut tampil sebagai zona kritikal. Zona yang punya ruang di bawahnya diwakili ruang-ruangnya. Kolom Aset = jumlah aset diharapkan (dari template klasifikasi) yang sudah ada di zona itu; hanya aset yang lokasinya ditautkan ke Hierarki Lokasi yang dihitung{comp.unlinked.length ? `, ${comp.unlinked.length} aset belum ditautkan (${comp.unlinked.slice(0, 4).join(', ')}${comp.unlinked.length > 4 ? ', …' : ''})` : ''}.</SourceNote></div>
      </div>

      <div className="card p-[15px] gap-0">
        <div style={{ display:'flex', alignItems:'center', marginBottom:12 }}>
          <span className="sect-lbl">Template Ruang & Aset per Klasifikasi</span>
          <button className="btn btn-sm-outline" style={{ marginLeft:'auto' }} onClick={() => onNavigate?.('bld-templates')}>Atur template</button>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(230px, 1fr))', gap:10 }}>
          {tpls.map(t => t.name).map(c => (
            <div key={c} style={{ background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'10px 12px' }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
                <span style={{ fontSize:12.5, fontWeight:600, color:'var(--text-100)' }}>{c}</span>
                <span style={{ fontSize:10.5, color:critC[tpl(c).crit], fontWeight:600 }}>{tpl(c).crit}{tpl(c).critical ? ' · Zona kritikal' : ''}</span>
              </div>
              <div style={{ fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>Aset diharapkan: {tpl(c).assets.join(', ') || '—'}</div>
            </div>
          ))}
        </div>
        <SourceNote>luas = usable area dari as-built/denah (bukan luas kotor gedung). Ada dua jenis utilisasi dengan nama berbeda. Utilisasi kapasitas = jumlah orang ÷ kapasitas ruang, dari sensor people counting atau catatan badge; di atas 100% ditandai melebihi kapasitas. Utilisasi waktu = jam ruang terpakai per hari ÷ 24 jam, dari sensor okupansi yang hanya tahu ada/tidak ada orang; analisis 30 harinya di Building → Reports. Satu ruang memakai satu sensor. Klasifikasi diambil dari master Template Ruang & Aset.</SourceNote>
      </div>

      {hForm && (
        <Modal title={`Jam Operasional — ${hForm.building}`} onClose={() => setHForm(null)} canSave={hForm.days.length > 0 && !!hForm.open && !!hForm.close}
          onSave={() => { const { key, building, ...v } = hForm; setHours(saveOpHours(tenantId, key, v)); setHForm(null) }}>
          <div style={{ gridColumn:'1 / -1' }}>
            <div style={{ fontSize:12, color:'var(--text-300)', marginBottom:6 }}>Hari buka</div>
            <div style={{ display:'flex', gap:12, flexWrap:'wrap', fontSize:12, color:'var(--text-200)' }}>
              {OP_DAYS.map((d, i) => <label key={d} style={{ display:'flex', alignItems:'center', gap:4 }}><input className="input" type="checkbox" checked={hForm.days.includes(i)} onChange={e => setHForm(h => ({ ...h, days: e.target.checked ? [...h.days, i] : h.days.filter(x => x !== i) }))}/>{d}</label>)}
            </div>
          </div>
          <Field label="Jam buka"><input className="input" type="time" value={hForm.open} onChange={e => setHForm(h => ({ ...h, open:e.target.value }))}/></Field>
          <Field label="Jam tutup"><input className="input" type="time" value={hForm.close} onChange={e => setHForm(h => ({ ...h, close:e.target.value }))}/></Field>
          <div style={{ gridColumn:'1 / -1', fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>
            {hForm.days.length ? `${availableHours30(hForm)} jam operasional dalam 30 hari.` : ''} Jam operasional tidak menjadi pembagi utilisasi waktu (pembaginya tetap 24 jam per hari); jam ini dipakai untuk menandai pemakaian ruang di luar jam operasional di Reports.
          </div>
        </Modal>
      )}

      {detail && (() => { const c = comp.byNode[detail.nodeId]; return (
        <Modal title={`Kelengkapan aset — ${detail.zone}`} saveLabel="Tutup" onClose={() => setDetail(null)} onSave={() => setDetail(null)} width={520}>
          <div style={{ gridColumn:'1 / -1', fontSize:12, color:'var(--text-200)' }}>Klasifikasi <b>{detail.cls}</b> · {c.have} dari {c.total} aset diharapkan sudah ada</div>
          <div style={{ gridColumn:'1 / -1' }}>
            {c.items.map(i => (
              <div key={i.name} style={{ display:'flex', alignItems:'center', gap:10, padding:'7px 0', borderBottom:'1px solid var(--border-dim)', fontSize:12 }}>
                <span className={`badge ${i.by.length ? 'badge-up' : 'badge-critical'}`} style={{ fontSize:9, minWidth:64, textAlign:'center' }}>{i.by.length ? 'Ada' : 'Belum ada'}</span>
                <span style={{ flex:1, color:'var(--text-100)' }}>{i.name}</span>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--cyan)' }}>{i.by.join(', ')}</span>
              </div>
            ))}
          </div>
          <div style={{ gridColumn:'1 / -1', fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>
            Aset di zona ini: {c.assets.length ? c.assets.join(', ') : 'belum ada aset yang ditautkan ke lokasi ini'}. Butir terpenuhi bila ada aset di zona ini yang kode, nama, atau tipenya memuat nama butir tersebut. Tempatkan aset lewat BMS Monitoring atau Asset Registry; ubah daftar butir di Template Ruang & Aset.
          </div>
        </Modal>) })()}

      {confirm && (
        <Modal title={`Kosongkan data ruang — ${confirm.zone}?`} saveLabel="Kosongkan" onClose={() => setConfirm(null)} onSave={() => { setRows(Spaces.clear(tenantId, confirm.nodeId)); setComp(zoneCompleteness(tenantId)); setConfirm(null) }} width={440}>
          <div style={{ gridColumn:'1 / -1', fontSize:12, color:'var(--text-200)', lineHeight:1.6 }}>
            Luas usable, klasifikasi, dan data okupansi ruang ini dihapus. Lokasinya tetap ada di Hierarki Lokasi dan kembali berstatus "Belum dilengkapi", sehingga tidak ikut dihitung lagi.
          </div>
        </Modal>
      )}

      {imp && (() => {
        const plan = imp.plan || [], ok = plan.filter(p => !p.errors.length), bad = plan.filter(p => p.errors.length)
        return (
        <Modal title="Import data zona / ruang" saveLabel={ok.length ? `Terapkan ${ok.length} baris` : 'Terapkan'} canSave={ok.length > 0} onClose={() => setImp(null)} onSave={applyImport} width={760}>
          <div style={{ gridColumn:'1 / -1', fontSize:12, color:'var(--text-200)', lineHeight:1.6 }}>
            Import hanya mengisi data Building untuk zona/ruang yang <b>sudah ada</b> di Hierarki Lokasi; lokasi baru tetap dibuat di sana. Baris dicocokkan lewat <b>kode</b>, atau <b>gedung + lantai + nama zona/ruang</b>. Klasifikasi harus ada di Template Ruang & Aset.
          </div>
          <div style={{ gridColumn:'1 / -1', display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
            <button className="btn btn-sm-ghost" onClick={downloadTpl}><Download size={13}/> Template CSV</button>
            <label className="btn btn-sm-outline" style={{ cursor:'pointer' }}><Upload size={13}/> Pilih berkas CSV
              <input className="input" type="file" accept=".csv,.txt,text/csv" style={{ display:'none' }} onChange={e => { readFile(e.target.files?.[0]); e.target.value = '' }}/>
            </label>
            {imp.file && <span style={{ fontSize:11, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{imp.file}</span>}
            <span style={{ fontSize:10.5, color:'var(--text-300)', marginLeft:'auto' }}>Kolom: kode; gedung; lantai; zona_ruang; klasifikasi; luas_usable_m2; kritikalitas; zona_kritikal; kapasitas_orang; sumber_utilisasi; id_sensor</span>
          </div>
          <textarea className="textarea" aria-label="Isi CSV" placeholder="…atau tempel isi CSV di sini" value={imp.text} onChange={e => setImp({ ...imp, text:e.target.value, plan: e.target.value.trim() ? planSpaceImport(tenantId, e.target.value, tpls) : null })}
            style={{ gridColumn:'1 / -1', minHeight:90, fontFamily:'var(--font-mono)', fontSize:11 }}/>
          {imp.plan && (
            <div style={{ gridColumn:'1 / -1' }}>
              <div style={{ fontSize:12, marginBottom:6 }}><b style={{ color:'var(--up)' }}>{ok.length} siap diterapkan</b>{bad.length ? <> · <b style={{ color:'var(--down)' }}>{bad.length} ditolak</b> (tidak diterapkan)</> : null}</div>
              <div style={{ maxHeight:240, overflowY:'auto', border:'1px solid var(--border-dim)', borderRadius:8 }}>
                <div className="table-container"><table className="table dtable">
                  <thead><tr><th>Baris</th><th>Zona / Ruang tujuan</th><th>Klasifikasi</th><th style={{ textAlign:'right' }}>m²</th><th>Sumber utilisasi</th><th>Hasil</th></tr></thead>
                  <tbody>{plan.map(p => (
                    <tr key={p.line}>
                      <td style={{ fontFamily:'var(--font-mono)', fontSize:11 }}>{p.line}</td>
                      <td style={{ fontSize:11.5 }}>{p.row ? <>{p.row.zone}<div style={{ fontSize:10, color:'var(--text-300)' }}>{p.row.building} · {p.row.floor}</div></> : '—'}</td>
                      <td style={{ fontSize:11 }}>{p.patch.cls || '—'}</td>
                      <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11 }}>{p.patch.usableM2 || '—'}</td>
                      <td style={{ fontSize:11 }}>{p.patch.occSource === '—' ? 'Tidak dipantau' : p.patch.occSource || '—'}{p.patch.sensor ? <span style={{ fontFamily:'var(--font-mono)', color:'var(--text-300)' }}> · {p.patch.sensor}</span> : null}</td>
                      <td style={{ fontSize:11 }}>{p.errors.length ? <span style={{ color:'var(--down)' }}>{p.errors.join('; ')}</span> : <span className="badge badge-up" style={{ fontSize:9 }}>{p.row.complete ? 'Perbarui' : 'Lengkapi'}</span>}</td>
                    </tr>))}
                  </tbody>
                </table></div>
              </div>
            </div>
          )}
        </Modal>) })()}

      {form && (
        <Modal title={form.complete ? `Edit data ruang — ${form.zone}` : `Lengkapi data ruang — ${form.zone}`} onClose={() => setForm(null)} onSave={save} canSave={!!canSave} width={620}>
          <div style={{ gridColumn:'1 / -1', fontSize:12, color:'var(--text-200)', background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:8, padding:'8px 12px', lineHeight:1.5 }}>
            <MapPin size={12} style={{ verticalAlign:-1, color:'var(--cyan)' }}/> {[form.site, form.building, form.floor !== '—' && form.floor, form.parentZone, form.zone].filter(Boolean).join(' › ')}
            <div style={{ fontSize:10.5, color:'var(--text-300)' }}>Lokasi dan namanya diatur di Hierarki Lokasi.{form.ownerIt ? ' Ruang Server milik IT: selalu zona kritikal.' : ''}</div>
          </div>
          <Field label="Kode (otomatis bila kosong)"><input className="input" value={form.code} onChange={e => setF('code', e.target.value)}/></Field>
          <Field label="Klasifikasi (mengisi template)"><SearchSelect ariaLabel="Klasifikasi" value={form.cls} onChange={v => pickClass(v)} options={[...new Set([...tpls.map(t => t.name), form.cls])].map(c => ({ value:c, label:c }))}/></Field>
          <Field label="Luas usable (m²) — bukan luas kotor"><input className="input" type="number" min="1" value={form.usableM2} onChange={e => setF('usableM2', e.target.value)}/></Field>
          <Field label="Criticality"><SearchSelect ariaLabel="Criticality" value={form.crit} onChange={v => setF('crit', v)} options={['Tinggi', 'Sedang', 'Rendah'].map(c => ({ value:c, label:c }))}/></Field>
          <Field label="Sumber utilisasi ruang"><SearchSelect ariaLabel="Sumber utilisasi" value={form.occSource} onChange={v => { setErr(''); setF('occSource', v) }} options={OCC_SOURCES.map(c => ({ value:c, label: c === '—' ? 'Tidak dipantau' : c, sub: utilKind(c) ? UTIL_KIND_LABEL[utilKind(c)] : 'tanpa data okupansi' }))}/></Field>
          <Field label={`Kapasitas ruang (orang)${byCapacity ? ' — wajib' : ''}`}><input className="input" type="number" min="0" value={form.capacity} onChange={e => setF('capacity', e.target.value)}/></Field>
          <Field label="ID sensor — satu sensor per ruang"><input className="input" disabled={!bySensor} placeholder={!bySensor ? 'Tidak dipakai' : form.occSource === 'Sensor okupansi' ? 'cth. OCC-A7-01' : 'cth. PPL-A7-01'} value={bySensor ? form.sensor : ''} onChange={e => { setErr(''); setF('sensor', e.target.value) }}/></Field>
          <label style={{ gridColumn:'1 / -1', display:'flex', alignItems:'center', gap:8, fontSize:12, color:'var(--text-200)' }}>
            <input className="input" type="checkbox" style={{ width:'auto', flex:'none' }} checked={!!form.critical} disabled={form.ownerIt} onChange={e => setF('critical', e.target.checked)}/> Zona kritikal (server room, ruang panel listrik, dsb.)
          </label>
          {err && <div style={{ gridColumn:'1 / -1', fontSize:11.5, color:'var(--down)' }}>{err}</div>}
          <div style={{ gridColumn:'1 / -1', fontSize:10.5, color:'var(--text-300)', lineHeight:1.5 }}>
            Template {form.cls}: aset diharapkan {tpl(form.cls).assets.join(', ') || '—'}. {byCapacity ? 'Utilisasi kapasitas = jumlah orang terbaca ÷ kapasitas ruang; di atas 100% ditandai melebihi kapasitas.' : form.occSource === 'Sensor okupansi' ? 'Utilisasi waktu = jam ruang terpakai per hari ÷ 24 jam; sensor okupansi hanya tahu ada/tidak ada orang.' : 'Tanpa sumber, zona ini tidak punya data okupansi dan utilisasi.'} Angka utilisasi tidak diisi di sini; semuanya dari pembacaan sensor atau catatan badge.
          </div>
        </Modal>
      )}
    </div>
  )
}
