import { useState, useEffect } from 'react'
import { Wind, Lightbulb, Gauge, DoorClosed, Cctv, Flame, BellOff, Building2, Search, Boxes } from 'lucide-react'
import { loadBldSystems, assetName } from '../lib/bldSystems'
import { hierRows, hierCards, TileCard, INDENT, KV, floorLabel, WHOLE, LocMap, LocFilter } from '../components/BldHier'
import { PM_STATUS_META, healthOf, WorkOrders, BAND_C, assetPlaces } from '../lib/bldOps'
import { INPUT as INPUT_STYLE } from '../components/HcUi'
import { STATUS_META as CERT_META } from '../lib/bldCompliance'
import { zoneCompleteness } from '../lib/bldCompleteness'
import { NotAvailable, SourceNote, fmtWhen, INPUT } from '../components/HcUi'
import {
  HVAC, LIGHTING, LIGHT_EVENTS, elevatorRows, LIFT_STATUS_META, fireRows, lifeSafetyAlerts, loadSuppress, saveSuppress,
  DOORS, DOOR_BADGE, CAMERAS, CAM_BADGE, ANALYTICS, ANALYTIC_TYPES, snapshotFor,
} from '../lib/bldMonitor'

// ── Building · BMS Monitoring ────────────────────────────────────────────────
// Struktur: filter Gedung/Lantai → tab (Ringkasan, lalu satu tab per sistem).
// Ringkasan menjawab "ada masalah apa sekarang"; tiap tab sistem menjawab "kondisinya seperti apa".
// Semua data tetap. Kelengkapan aset per zona ada di Gedung & Ruang. Bacaan sensor = simulasi.
export { ELEVATORS } from '../lib/bldMonitor'
const na = (v, fmt = (x) => x) => v == null ? <NotAvailable/> : fmt(v)
const mono = { fontFamily:'var(--font-mono)', fontSize:11.5 }
const sc = { ok:'var(--up)', warn:'var(--warn)', crit:'var(--down)' }
const TONE_BMS = { crit:'var(--down)', warn:'var(--warn)', ok:'var(--up)' }
const TONE_BADGE = { crit:'badge-critical', warn:'badge-warn', ok:'badge-up' }
const TONE_LABEL = { crit:'Kritis', warn:'Perhatian', ok:'Normal' }
const TABS = [
  ['ringkasan', 'Ringkasan'], ['aset', 'Aset Terpantau'], ['hvac', 'HVAC'], ['lighting', 'Lighting'], ['lift', 'Lift & Eskalator'],
  ['fire', 'Fire & Life Safety'], ['akses', 'Akses & Keamanan'], ['cctv', 'CCTV'],
]

const Card = ({ icon:Ic, color = 'var(--cyan)', title, right, children }) => (
  <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
    <div style={{ padding:'11px 16px 10px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:6 }}>
      <Ic size={13} style={{ color }}/><span className="sect-lbl">{title}</span><span style={{ marginLeft:'auto' }}>{right}</span>
    </div>
    {children}
  </div>
)
const Note = ({ children }) => <div style={{ padding:'0 16px 10px' }}><SourceNote>{children}</SourceNote></div>
const Metric = ({ label, value, color }) => (
  <div>
    <div style={{ fontSize:10, color:'var(--text-300)', fontWeight:600 }}>{label}</div>
    <div style={{ fontFamily:'var(--font-mono)', fontSize:15, fontWeight:700, color: color || 'var(--text-100)' }}>{value}</div>
  </div>
)
const Stat = ({ label, value, sub, color }) => (
  <div className="card p-[15px] gap-0" style={{ padding:'12px 14px', borderTop:`3px solid ${color || 'var(--border-dim)'}` }}>
    <div style={{ fontSize:10.5, color:'var(--text-300)', fontWeight:600, letterSpacing:'.04em', textTransform:'uppercase' }}>{label}</div>
    <div style={{ fontFamily:'var(--font-mono)', fontSize:22, fontWeight:700, color: color || 'var(--text-100)', marginTop:4 }}>{value}</div>
    {sub && <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:2 }}>{sub}</div>}
  </div>
)

// Lift & escalator: papan status, satu petak per unit; klik untuk detail yang dikelompokkan.
const TONE = { 'badge-up':'var(--up)', 'badge-warn':'var(--warn)', 'badge-critical':'var(--down)' }
const toneOf = (cls) => TONE[cls] || 'var(--text-300)'
function LiftBoard({ lifts, onNavigate }) {
  const [sel, setSel] = useState(null)
  const cur = lifts.find(e => e.code === sel)
  return (
    <div style={{ padding:'12px 16px 14px' }}>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(170px, 1fr))', gap:8 }}>
        {lifts.map(e => { const m = LIFT_STATUS_META[e.shown], c = toneOf(m.c), on = sel === e.code; return (
          <button key={e.code} onClick={() => setSel(on ? null : e.code)} title={`${e.shown}: ${m.d}`}
            style={{ textAlign:'left', background: on ? 'var(--bg-overlay)' : 'var(--bg-surface)', border:`1px solid ${on ? c : 'var(--border-dim)'}`, borderLeft:`4px solid ${c}`, borderRadius:8, padding:'9px 11px', cursor:'pointer', display:'grid', gap:3 }}>
            <span style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:6 }}>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)' }}>{e.code}</span>
              <span style={{ fontSize:9.5, color:c, fontWeight:700, textTransform:'uppercase' }}>{e.shown}</span>
            </span>
            <span style={{ fontSize:11.5, color:'var(--text-100)' }}>{e.kind === 'lift' ? 'Lift' : 'Escalator'} · {e.modeLabel}</span>
            <span style={{ fontSize:10.5, color:'var(--text-300)' }}>{floorLabel(e.f || WHOLE)} · {e.kind === 'lift' ? `${e.at}, pintu ${String(e.door).toLowerCase()}` : `${e.trips} trip hari ini`}</span>
            {e.fault && <span style={{ fontSize:10.5, color:'var(--down)' }}>Fault {e.fault}{e.critical ? ' · kritikal' : ''}</span>}
          </button>) })}
      </div>
      {cur && (
        <div style={{ marginTop:12, border:'1px solid var(--border-dim)', borderRadius:8, padding:'12px 14px', display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(220px, 1fr))', gap:16 }}>
          <div style={{ display:'grid', gap:5 }}>
            <div style={{ fontSize:10.5, color:'var(--text-300)', fontWeight:700, letterSpacing:'.04em', textTransform:'uppercase' }}>Kondisi sekarang</div>
            <KV k="Status" v={<span className={`badge ${LIFT_STATUS_META[cur.shown].c}`} style={{ fontSize:9 }}>{cur.shown}</span>}/>
            <KV k="Mode operasi" v={cur.modeLabel}/>
            {cur.kind === 'lift' && <KV k="Posisi · pintu" v={`${cur.at} · pintu ${String(cur.door).toLowerCase()}`}/>}
            <KV k="Trip hari ini" v={cur.trips} mono/>
            <KV k="Fault code" v={cur.fault ? <span style={{ color:'var(--down)' }}>{cur.fault}{cur.critical && <span className="badge badge-critical" style={{ fontSize:8.5, marginLeft:6 }}>kritikal</span>}</span> : '—'}/>
          </div>
          <div style={{ display:'grid', gap:5 }}>
            <div style={{ fontSize:10.5, color:'var(--text-300)', fontWeight:700, letterSpacing:'.04em', textTransform:'uppercase' }}>Pemeliharaan</div>
            <KV k="Work Order" v={cur.wo ? <button className="btn btn-sm-ghost" style={{ ...mono, fontSize:11, padding:'2px 6px', color:'var(--cyan)' }} title="Buka di Ticketing" onClick={() => onNavigate?.('ticket-all', { module: 'Building' })}>{cur.wo.code} · {cur.wo.status}</button> : cur.critical ? <span style={{ color:'var(--down)' }}>Belum ada WO</span> : '—'}/>
            <KV k="Maintenance berikutnya" v={cur.pm ? <span><span className={`badge ${PM_STATUS_META[cur.pmSt].c}`} style={{ fontSize:9 }}>{PM_STATUS_META[cur.pmSt].l}</span> <span style={{ ...mono, fontSize:10.5 }}>{cur.pm.next}</span></span> : <span style={{ color:'var(--warn)' }}>Belum dijadwalkan</span>}/>
          </div>
          <div style={{ display:'grid', gap:5 }}>
            <div style={{ fontSize:10.5, color:'var(--text-300)', fontWeight:700, letterSpacing:'.04em', textTransform:'uppercase' }}>Sertifikasi</div>
            <KV k="Laik operasi" v={cur.cert ? <span><span className={`badge ${CERT_META[cur.certSt].c}`} style={{ fontSize:9 }}>{CERT_META[cur.certSt].l}</span> <span style={{ ...mono, fontSize:10.5 }}>s.d. {cur.cert.expiry}</span></span> : <span style={{ color:'var(--warn)' }}>Belum terdaftar</span>}/>
          </div>
        </div>
      )}
    </div>
  )
}

export default function BldBms({ tenantId, onNavigate }) {
  const [rows, setRows] = useState([])
  const [sup, setSup] = useState({})
  const [ask, setAsk] = useState(null)
  const [reason, setReason] = useState('')
  const [sel, setSel] = useState(null)
  const [tab, setTab] = useState('ringkasan')
  const [search, setSearch] = useState('')

  // zoneCompleteness ikut dipanggil: ia menautkan aset contoh ke lokasinya sebelum daftar aset dibaca.
  useEffect(() => { zoneCompleteness(tenantId); setRows(loadBldSystems(tenantId)); setSup(loadSuppress(tenantId)) }, [tenantId])
  const setSupp = (k, v) => setSup(prev => { const next = { ...prev }; if (v) next[k] = v; else delete next[k]; saveSuppress(tenantId, next); return next })
  const lifts = elevatorRows(tenantId), fire = fireRows(tenantId), lsAlerts = lifeSafetyAlerts(tenantId)

  // Penyaring Gedung/Lantai: dipakai peta dan semua tabel sistem.
  const keep = (r) => !sel || ((r.b || 'Lokasi belum ditautkan') === sel.b && (!sel.f || (r.f || WHOLE) === sel.f))
  const cnt = (st) => rows.filter(s => s.st === st).length
  const wos = WorkOrders.load(tenantId)
  const places = assetPlaces(tenantId)
  const placeOf = (x) => places.find(p => p.id === x.locId)
  const stLabel = { ok:'Normal', warn:'Perhatian', crit:'Kritis' }
  const stBadge = { ok:'badge-up', warn:'badge-warn', crit:'badge-critical' }
  const critC = { Tinggi:'var(--down)', Sedang:'var(--warn)', Rendah:'var(--text-300)' }
  const assets = rows
    .filter(x => !search || `${x.code} ${assetName(x)} ${x.type} ${x.loc}`.toLowerCase().includes(search.toLowerCase()))
    .map(x => { const p = placeOf(x); return { ...x, b:p?.building, f: p ? p.floor : undefined, place: p } })
  const liftDown = lifts.filter(e => e.shown !== 'Beroperasi').length
  const doorAlarm = DOORS.filter(d => d.alarm).length
  const camOff = CAMERAS.filter(c => c.st !== 'Online').length

  // Peta per lantai (dari data yang sama dengan tab sistem).
  const cellMap = {}
  const cellOf = (r) => { const b = r.b || 'Lokasi belum ditautkan', f = r.f || WHOLE, id = `${b}|${f}`; return (cellMap[id] ??= { b, f, hv:[], lf:[], fi:[], dr:[], cm:[], lt:[] }) }
  HVAC.forEach(x => cellOf(x).hv.push(x)); lifts.forEach(x => cellOf(x).lf.push(x)); fire.forEach(x => cellOf(x).fi.push(x))
  DOORS.forEach(x => cellOf(x).dr.push(x)); CAMERAS.forEach(x => cellOf(x).cm.push(x)); LIGHTING.forEach(x => cellOf(x).lt.push(x))
  const mapCells = Object.values(cellMap).map(c => {
    const lines = [], tones = []
    const hvCrit = c.hv.filter(h => h.status === 'crit').length, hvWarn = c.hv.filter(h => h.status === 'warn').length
    if (c.hv.length) { lines.push({ k:'HVAC', v: hvCrit || hvWarn ? `${hvCrit} kritis · ${hvWarn} deviasi` : `${c.hv.length} unit normal` }); tones.push(hvCrit ? 'crit' : hvWarn ? 'warn' : 'ok') }
    const ldown = c.lf.filter(e => e.shown !== 'Beroperasi').length
    if (c.lf.length) { lines.push({ k:'Lift', v: ldown ? `${ldown} tidak beroperasi` : 'beroperasi' }); tones.push(ldown ? 'warn' : 'ok') }
    const fbad = c.fi.filter(d => d.st !== 'Normal').length
    if (c.fi.length) { lines.push({ k:'Fire', v: fbad ? `${fbad} perangkat alarm` : 'normal' }); tones.push(fbad ? 'crit' : 'ok') }
    const dal = c.dr.filter(d => d.alarm).length
    if (c.dr.length) { lines.push({ k:'Akses', v: dal ? `${dal} pintu alarm` : 'tanpa alarm' }); tones.push(dal ? 'crit' : 'ok') }
    const coff = c.cm.filter(x => x.st !== 'Online').length
    if (c.cm.length) { lines.push({ k:'CCTV', v: coff ? `${coff} offline` : 'online' }); tones.push(coff ? 'warn' : 'ok') }
    if (c.lt.length) lines.push({ k:'Lighting', v: `${c.lt.filter(l => l.on).length} dari ${c.lt.length} menyala` })
    const tone = tones.includes('crit') ? 'crit' : tones.includes('warn') ? 'warn' : tones.length ? 'ok' : undefined
    return { b:c.b, f:c.f, tone, lines }
  })

  // Layanan Gedung: satu baris per sistem, status dan satu angka utama.
  const hvCrit = HVAC.filter(h => h.status === 'crit').length, hvWarn = HVAC.filter(h => h.status === 'warn').length
  const fireBad = fire.filter(d => d.st !== 'Normal').length
  const svcTone = (bad, warn) => bad ? 'crit' : warn ? 'warn' : 'ok'
  const svc = [
    { k:'HVAC', key:'hvac', icon:Wind, tone: svcTone(hvCrit, hvWarn), v: hvCrit || hvWarn ? `${hvCrit} kritis · ${hvWarn} deviasi` : `${HVAC.length} unit normal` },
    { k:'Lighting', key:'lighting', icon:Lightbulb, tone:'ok', v: `${LIGHTING.filter(l => l.on).length} dari ${LIGHTING.length} menyala` },
    { k:'Lift & Eskalator', key:'lift', icon:Gauge, tone: svcTone(0, liftDown), v: liftDown ? `${liftDown} tidak beroperasi` : 'semua beroperasi' },
    { k:'Fire & Life Safety', key:'fire', icon:Flame, tone: svcTone(fireBad, 0), v: fireBad ? `${fireBad} perangkat bermasalah` : `${fire.length} perangkat normal` },
    { k:'Akses & Keamanan', key:'akses', icon:DoorClosed, tone: svcTone(doorAlarm, 0), v: doorAlarm ? `${doorAlarm} pintu alarm` : 'tanpa alarm' },
    { k:'CCTV', key:'cctv', icon:Cctv, tone: svcTone(0, camOff), v: camOff ? `${camOff} kamera offline` : 'semua online' },
  ]


  // Badge jumlah isu per tab, supaya pembaca tahu tab mana yang perlu dibuka.
  const issues = { hvac: hvCrit + hvWarn, lighting: 0, lift: liftDown, fire: fireBad, akses: doorAlarm, cctv: camOff }

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Building · BMS Monitoring</h1>
          <div className="page-sub">Kondisi sistem gedung per lokasi: HVAC, lighting, lift, fire & life safety, akses, CCTV</div>
        </div>
      </div>

      <LocFilter cells={mapCells} selected={sel} onChange={setSel}/>

      {/* Tab */}
      <div role="tablist" style={{ display:'flex', gap:2, borderBottom:'1px solid var(--border-dim)', marginBottom:16, overflowX:'auto' }}>
        {TABS.map(([k, l]) => {
          const on = tab === k, n = issues[k]
          return (
            <button key={k} role="tab" aria-selected={on} onClick={() => setTab(k)}
              style={{ padding:'9px 14px', background:'none', border:'none', borderBottom: on ? '2px solid var(--cyan)' : '2px solid transparent', marginBottom:-1, color: on ? 'var(--text-100)' : 'var(--text-300)', fontSize:12.5, fontWeight:600, cursor:'pointer', whiteSpace:'nowrap', display:'flex', alignItems:'center', gap:6 }}>
              {l}
              {n > 0 && <span style={{ fontSize:10, fontWeight:700, color:'var(--down)', background:'color-mix(in srgb, var(--down) 14%, transparent)', borderRadius:10, padding:'1px 7px' }}>{n}</span>}
            </button>
          )
        })}
      </div>

      {/* ── Ringkasan ── */}
      {tab === 'ringkasan' && (<>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:10, marginBottom:16 }}>
          <Stat label="Aset Kritis" value={cnt('crit')} sub={`dari ${rows.length} aset`} color="var(--down)"/>
          <Stat label="Aset Perhatian" value={cnt('warn')} color="var(--warn)"/>
          <Stat label="Alert life-safety" value={lsAlerts.length} sub="aktif" color={lsAlerts.length ? 'var(--down)' : undefined}/>
          <Stat label="Lift / escalator" value={liftDown} sub={`dari ${lifts.length} unit tidak beroperasi`} color={liftDown ? 'var(--warn)' : undefined}/>
          <Stat label="Pintu alarm" value={doorAlarm} sub={`dari ${DOORS.length} pintu`} color={doorAlarm ? 'var(--down)' : undefined}/>
          <Stat label="Kamera offline" value={camOff} sub={`dari ${CAMERAS.length} kamera`} color={camOff ? 'var(--warn)' : undefined}/>
        </div>

        <Card icon={Building2} title="Layanan Gedung" right={<span style={{ fontSize:11, color:'var(--text-300)' }}>kondisi saat ini · klik untuk membuka tab</span>}>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(260px, 1fr))' }}>
            {svc.map(s => { const col = TONE_BMS[s.tone], Ic = s.icon; return (
              <button key={s.k} onClick={() => setTab(s.key)} style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 16px', background:'none', border:'none', borderBottom:'1px solid var(--border-dim)', borderRight:'1px solid var(--border-dim)', cursor:'pointer', textAlign:'left' }}>
                <span style={{ width:32, height:32, borderRadius:8, background:`color-mix(in srgb, ${col} 14%, transparent)`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}><Ic size={15} style={{ color:col }}/></span>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:12.5, fontWeight:600, color:'var(--text-100)' }}>{s.k}</div>
                  <div style={{ fontSize:11, color:'var(--text-300)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{s.v}</div>
                </div>
                <span className={`badge ${TONE_BADGE[s.tone]}`} style={{ fontSize:9 }}>{TONE_LABEL[s.tone]}</span>
              </button>) })}
          </div>
        </Card>


        <Card icon={Building2} title="Peta kondisi per lantai" right={<span style={{ fontSize:11, color:'var(--text-300)' }}>klik lantai untuk filter tab</span>}>
          <LocMap cells={mapCells} selected={sel} onSelect={setSel}/>
        </Card>
      </>)}

      {/* ── Aset terpantau ── */}
      {tab === 'aset' && (
        <Card icon={Boxes} title="Aset Terpantau" right={<span style={{ display:'flex', gap:8, alignItems:'center' }}>
          <Search size={13} style={{ color:'var(--text-300)' }}/>
          <input className="input" aria-label="Cari aset" placeholder="Cari kode / nama / jenis..." value={search} onChange={e => setSearch(e.target.value)} style={{ width:210, padding:'5px 10px', fontSize:12 }}/>
          <button className="btn btn-sm-outline" onClick={() => onNavigate?.('bld-registry')}>Kelola di Asset Registry</button></span>}>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Kode</th><th>Aset</th><th>Jenis</th><th>Lokasi</th><th>Criticality</th><th>Sumber data</th><th>Health</th><th>Status</th></tr></thead>
            <tbody>
              {assets.length === 0 && <tr><td colSpan={8} style={{ textAlign:'center', padding:24, color:'var(--text-300)', fontSize:12 }}>Tidak ada aset</td></tr>}
              {hierRows(assets.filter(keep), 8, x => { const h = healthOf(x, wos); return (
                <tr key={x.id}>
                  <td style={{ ...mono, fontSize:11, color:'var(--cyan)', ...INDENT }}>{x.code}</td>
                  <td style={{ fontSize:12, color:'var(--text-100)' }}>{assetName(x)}</td>
                  <td style={{ fontSize:11.5, color:'var(--text-300)' }}>{x.type}</td>
                  <td style={{ fontSize:11.5, color: x.place ? 'var(--text-200)' : 'var(--warn)' }}>{x.place ? `${x.place.level} · ${x.place.name}` : `${x.loc || '—'} · belum ditautkan`}</td>
                  <td><span style={{ fontSize:11, color:critC[x.crit] || 'var(--text-300)', fontWeight:600 }}>{x.crit}</span></td>
                  <td>{!x.conn || x.conn === '—' ? <span style={{ color:'var(--text-300)' }}>—</span> : <span className="tag" style={{ fontSize:9.5 }}>{x.conn}</span>}</td>
                  <td title={h.worst ? `Faktor terlemah: ${h.worst}` : ''}><span style={{ ...mono, fontSize:12, fontWeight:700, color:BAND_C[h.band] }}>{h.score ?? 'N/A'}</span>{h.score != null && <span style={{ fontSize:9.5, color:BAND_C[h.band] }}> {h.band}</span>}</td>
                  <td><span className={`badge ${stBadge[x.st] || ''}`} style={{ fontSize:9 }}>{stLabel[x.st] || x.st}</span></td>
                </tr>) }, { noun:'aset' })}
            </tbody>
          </table></div>
        </Card>
      )}

      {/* ── HVAC ── */}
      {tab === 'hvac' && (
        <Card icon={Wind} title="HVAC Monitoring (simulasi)" right={<span style={{ fontSize:11, color:'var(--text-300)' }}>{HVAC.filter(keep).length} unit</span>}>
          <div style={{ paddingBottom:6 }}>
            {hierCards(HVAC.filter(keep), h => (
              <TileCard code={h.code} title={`${h.kind} · ${h.z}`} accent={sc[h.status]}
                badge={<span className={`badge ${h.status === 'ok' ? 'badge-up' : h.status === 'warn' ? 'badge-warn' : 'badge-critical'}`} style={{ fontSize:9 }}>{h.status === 'ok' ? 'Normal' : h.status === 'warn' ? 'Deviasi' : 'Kritis'}</span>}>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, margin:'4px 0 2px' }}>
                  <Metric label="Suhu" value={na(h.temp, v => `${v.toLocaleString('id-ID')}°C`)} color={sc[h.status]}/>
                  <Metric label="Setpoint" value={na(h.setpoint, v => `${v}°C`)}/>
                  <Metric label="Kelembapan" value={na(h.rh, v => `${v}%`)}/>
                  <Metric label="Airflow" value={na(h.airflow, v => `${v.toLocaleString('id-ID')} m³/jam`)}/>
                </div>
                <KV k="Tekanan" v={na(h.pressure, v => `${v.toLocaleString('id-ID')} ${h.pUnit}`)} mono/>
                <KV k="Sumber" v={h.src}/>
              </TileCard>), { noun:'unit' })}
          </div>
          <Note>BMS/IoT lewat BACnet atau Modbus. Nilai yang tidak didukung perangkat tampil Not Available, bukan nol.</Note>
        </Card>
      )}

      {/* ── Lighting ── */}
      {tab === 'lighting' && (
        <Card icon={Lightbulb} color="var(--warn)" title="Lighting — monitoring saja (simulasi)">
          <div style={{ paddingBottom:6 }}>
            {hierCards(LIGHTING.filter(keep), l => {
              const maxKwh = Math.max(1, ...LIGHTING.map(x => Number(x.kwh) || 0))
              const pct = l.kwh == null ? 0 : Math.round((Number(l.kwh) / maxKwh) * 100)
              return (
                <TileCard code={l.code} title={l.serves.join(', ')} accent={l.on ? 'var(--up)' : 'var(--border-dim)'}
                  badge={<span style={{ display:'inline-flex', alignItems:'center', gap:6, fontSize:10, fontWeight:700, color: l.on ? 'var(--up)' : 'var(--text-300)' }}>
                    <span style={{ width:30, height:16, borderRadius:8, background: l.on ? 'var(--up)' : 'var(--border-base)', position:'relative', display:'inline-block' }}>
                      <span style={{ position:'absolute', top:2, left: l.on ? 16 : 2, width:12, height:12, borderRadius:6, background:'#fff' }}/>
                    </span>
                    {l.on ? 'ON' : 'OFF'}
                  </span>}>
                  {l.serves.length > 1 && <KV k="Cakupan" v={`${l.serves.length} zona`}/>}
                  <KV k="Jadwal di BMS" v={l.schedule}/>
                  <div style={{ display:'grid', gap:4, marginTop:2 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:11.5 }}><span style={{ color:'var(--text-300)' }}>Konsumsi hari ini</span><span style={mono}>{na(l.kwh, v => `${v.toLocaleString('id-ID')} kWh`)}</span></div>
                    {l.kwh != null && <div style={{ height:5, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}><div style={{ width:`${pct}%`, height:'100%', background:'var(--warn)', borderRadius:3 }}/></div>}
                  </div>
                  <KV k="Sumber" v={l.src}/>
                </TileCard>
              )
            }, { noun:'sirkuit', floorNote:(f, rs) => `${rs.filter(x => x.on).length} dari ${rs.length} menyala` })}
          </div>
          <div style={{ padding:'12px 16px 6px', borderTop:'1px solid var(--border-dim)' }}>
            <div style={{ fontSize:11, color:'var(--text-300)', fontWeight:700, letterSpacing:'.04em', textTransform:'uppercase', marginBottom:8 }}>Event perubahan status</div>
            <div style={{ position:'relative', paddingLeft:18 }}>
              <div style={{ position:'absolute', left:5, top:4, bottom:4, width:2, background:'var(--border-dim)' }}/>
              {LIGHT_EVENTS.map((e, i) => (
                <div key={i} style={{ position:'relative', display:'grid', gridTemplateColumns:'auto 1fr auto', gap:10, alignItems:'center', padding:'6px 0', fontSize:11.5 }}>
                  <span style={{ position:'absolute', left:-17, width:9, height:9, borderRadius:5, background: e.inSchedule ? 'var(--text-300)' : 'var(--warn)' }}/>
                  <span style={{ ...mono, fontSize:10.5, color:'var(--text-300)', whiteSpace:'nowrap' }}>{fmtWhen(e.at)}</span>
                  <span style={{ color:'var(--text-100)' }}>{e.zone} <span style={{ ...mono, fontSize:10.5, color:'var(--text-200)' }}>· {e.change}</span></span>
                  <span style={{ fontSize:10.5, color: e.inSchedule ? 'var(--text-300)' : 'var(--warn)', whiteSpace:'nowrap' }}>{e.note}</span>
                </div>
              ))}
            </div>
          </div>
          <Note>satu sirkuit lighting bisa melayani beberapa zona; ia dicatat sekali di lantainya dan menyebut zona yang dilayani. Jadwal dibaca dari BMS; ESOPT tidak mengubah atau menjalankan jadwal lighting.</Note>
        </Card>
      )}

      {/* ── Lift & eskalator ── */}
      {tab === 'lift' && (
        <Card icon={Gauge} title="Elevator & Escalator (simulasi)" right={<span style={{ fontSize:11, color:'var(--text-300)' }}>{lifts.filter(keep).length} unit · klik untuk detail</span>}>
          <LiftBoard lifts={lifts.filter(keep)} onNavigate={onNavigate}/>
          <Note>Mode operasi mengikuti objek Lift dan Escalator di BACnet (ANSI/ASHRAE 135). Status adalah ringkasan ESOPT untuk operator; arti tiap status ada di tooltip kartunya. Fault code kritikal membuat Alert dan Work Order otomatis.</Note>
        </Card>
      )}

      {/* ── Fire & life safety ── */}
      {tab === 'fire' && (<>
        <Card icon={Flame} color="var(--down)" title="Fire & Life Safety (simulasi)" right={<span style={{ fontSize:11, color:'var(--text-300)' }}>{fire.filter(keep).length} perangkat</span>}>
          <div style={{ paddingBottom:6 }}>
            {hierCards(fire.filter(keep), d => (
              <TileCard title={d.name} accent={d.st === 'Normal' ? 'var(--border-dim)' : 'var(--down)'}
                badge={<span className={`badge ${d.st === 'Normal' ? 'badge-up' : 'badge-critical'}`} style={{ fontSize:9 }}>{d.st}</span>}>
                <KV k="Keterangan" v={d.detail}/>
                <KV k="Work Order" v={d.wo ? `${d.wo.code} · ${d.wo.status}` : '—'} mono/>
                <KV k="Inspeksi wajib" v={d.insp ? <span>{d.insp.item} <span style={{ ...mono, fontSize:10.5 }}>s.d. {d.insp.expiry}</span></span> : <span style={{ color:'var(--warn)' }}>Belum ada catatan</span>}/>
                {d.insp && <div><span className={`badge ${CERT_META[d.inspSt].c}`} style={{ fontSize:9 }}>{CERT_META[d.inspSt].l}</span></div>}
              </TileCard>), { noun:'perangkat' })}
          </div>
          <div style={{ padding:'10px 16px 12px', borderTop:'1px solid var(--border-dim)' }}>
            <div style={{ fontSize:11, color:'var(--text-300)', fontWeight:700, letterSpacing:'.04em', textTransform:'uppercase', marginBottom:8 }}>Alert life-safety aktif ({lsAlerts.length})</div>
            {lsAlerts.length === 0 && <div style={{ fontSize:11.5, color:'var(--text-300)' }}>Tidak ada alert life-safety aktif.</div>}
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(340px, 1fr))', gap:10 }}>
              {lsAlerts.map(a => (
                <div key={a.key} className="card p-[15px] gap-0" style={{ padding:'11px 13px', borderLeft:'3px solid var(--down)', display:'grid', gap:8 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <span className="badge badge-critical" style={{ fontSize:9 }}>{a.sev}</span>
                    <span style={{ fontSize:10.5, color:'var(--text-300)' }}>{a.source}</span>
                  </div>
                  <div style={{ fontSize:12, color:'var(--text-100)' }}>{a.msg}</div>
                  {sup[a.key] ? (
                    <div style={{ fontSize:10.5, color:'var(--warn)', display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
                      Suppress diajukan, menunggu approval — alert tetap aktif
                      <button className="btn btn-sm-ghost" style={{ padding:'2px 6px', fontSize:10.5 }} onClick={() => setSupp(a.key, null)}>Batalkan</button>
                    </div>
                  ) : ask === a.key ? (
                    <div style={{ display:'flex', gap:6, alignItems:'center', flexWrap:'wrap' }}>
                      <input className="input" aria-label="Alasan suppress" placeholder="Alasan suppress" value={reason} onChange={e => setReason(e.target.value)} style={{ width:200, padding:'4px 8px', fontSize:11.5 }}/>
                      <button className="btn btn-sm-primary" style={{ padding:'3px 8px', fontSize:11 }} disabled={!reason.trim()} onClick={() => { setSupp(a.key, { reason:reason.trim(), at:new Date().toISOString() }); setAsk(null); setReason('') }}>Ajukan</button>
                      <button className="btn btn-sm-ghost" style={{ padding:'3px 8px', fontSize:11 }} onClick={() => { setAsk(null); setReason('') }}>Batal</button>
                    </div>
                  ) : (
                    <div><button className="btn btn-sm-outline" style={{ padding:'3px 8px', fontSize:11 }} onClick={() => { setAsk(a.key); setReason('') }}><BellOff size={11}/> Ajukan suppress</button></div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <Note>panel alarm kebakaran dan Compliance & Sertifikasi. Kegagalan atau kedaluwarsa inspeksi sistem life-safety selalu severity tertinggi dan tidak bisa di-suppress tanpa approval.</Note>
        </Card>
      </>)}

      {/* ── Akses & keamanan ── */}
      {tab === 'akses' && (
        <Card icon={DoorClosed} title="Access Control & Security (simulasi)" right={<span style={{ fontSize:11, color:'var(--text-300)' }}>{DOORS.filter(keep).length} pintu</span>}>
          <div style={{ paddingBottom:6 }}>
            {hierCards(DOORS.filter(keep), d => (
              <TileCard code={d.code} title={d.name} accent={d.alarm ? 'var(--down)' : 'var(--border-dim)'}
                badge={<span className={`badge ${DOOR_BADGE[d.st]}`} style={{ fontSize:9 }}>{d.st}</span>}>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, margin:'4px 0 2px' }}>
                  <Metric label="Badge diterima" value={na(d.granted)}/>
                  <Metric label="Badge ditolak" value={na(d.denied)} color={d.denied ? 'var(--warn)' : undefined}/>
                </div>
                <KV k="Alarm" v={d.alarm ? <span className="badge badge-critical" style={{ fontSize:9 }}>{d.alarm}</span> : '—'}/>
                <KV k="Kamera terkait" v={d.cam ? <span style={mono}>{d.cam}{d.alarm && <span style={{ marginLeft:6, fontFamily:'inherit', fontSize:10.5, color: snapshotFor(d.cam) ? 'var(--up)' : 'var(--text-300)' }}>{snapshotFor(d.cam) || 'Snapshot Not Available'}</span>}</span> : '—'}/>
              </TileCard>), { noun:'pintu' })}
          </div>
          <Note>sistem access control yang sudah ada. ESOPT hanya menerima event (jumlah badge dan alarm), tidak mengelola kredensial dan tidak menyimpan identitas pemegang kartu.</Note>
        </Card>
      )}

      {/* ── CCTV ── */}
      {tab === 'cctv' && (
        <Card icon={Cctv} title="CCTV & Video Analytics (simulasi)" right={<span style={{ fontSize:11, color:'var(--text-300)' }}>{CAMERAS.filter(keep).length} kamera</span>}>
          <div style={{ paddingBottom:6 }}>
            {hierCards(CAMERAS.filter(keep), c => { const a = ANALYTICS.find(x => x.cam === c.code); return (
              <TileCard code={c.code} title={c.loc} accent={c.st === 'Online' ? 'var(--up)' : 'var(--warn)'}
                badge={<span className={`badge ${CAM_BADGE[c.st]}`} style={{ fontSize:9 }}>{c.st}</span>}>
                <KV k="Terakhir online" v={fmtWhen(c.last)}/>
                <KV k="Analitik terakhir" v={a ? <span><span className="tag" style={{ fontSize:9.5, marginRight:6 }}>{a.type}</span>{a.note}</span> : '—'}/>
                <KV k="Keyakinan" v={a ? `${a.conf}%` : '—'} mono/>
                <KV k="Diteruskan ke" v={a?.to || '—'}/>
              </TileCard>) }, { noun:'kamera', floorNote:(f, rs) => `${rs.filter(x => x.st === 'Online').length} dari ${rs.length} online` })}
          </div>
          <Note>VMS/CCTV yang sudah ada lewat ONVIF/RTSP atau API vendor. Jenis analitik yang diterima: {ANALYTIC_TYPES.join(', ')}. Hanya metadata, event, dan snapshot yang diperlukan; tanpa rekaman video mentah dan tanpa identifikasi wajah.</Note>
        </Card>
      )}
    </div>
  )
}
