import { useState, useEffect } from 'react'
import { Zap, Building2, Wind, Droplets, Gauge } from 'lucide-react'

const TABS = [['ringkasan','Ringkasan'], ['energi','Energi'], ['okupansi','Okupansi & Ruang'], ['iaq','Kualitas Udara (IAQ)'], ['air','Air & Plumbing']]
import { Meters, QUALITY_C, Spaces, spaceStatus, SPACE_STATUS_META, UTIL_KIND_LABEL, energyByFloor } from '../lib/bldOps'
import { IAQ_LIMITS, IAQ_ZONES, iaqBreaches, iaqSeverity, iaqSummary, WATER, waterUse, snapshotFor } from '../lib/bldMonitor'
import { hierCards, TileCard, KV, LocMap, LocFilter, floorLabel, WHOLE } from '../components/BldHier'
import { fmtWhen, NotAvailable, SourceNote } from '../components/HcUi'

// ── Building · Energy & Environment ──────────────────────────────────────────
// Ringkasan di atas (kartu), detail per meter, lantai, zona, dan titik air dalam tabel,
// dikelompokkan menurut lokasi (Gedung → Lantai).
// Diekspor: Building Overview memakai total yang sama (KPI Energi Hari Ini).
export const BLDENERGY = [
  ['HVAC', 1120, 'var(--cyan)'], ['Lighting', 312, 'var(--warn)'], ['Elevator', 148, 'var(--up)'], ['Plug & Lainnya', 262, 'var(--text-300)'],
]
const mono = { fontFamily:'var(--font-mono)', fontSize:11.5 }
const num = (v) => v == null ? '—' : Number(v).toLocaleString('id-ID')
export const bldEnergyTotal = () => BLDENERGY.reduce((s, [, k]) => s + k, 0)
const Card = ({ icon:Ic, color = 'var(--cyan)', title, right, children }) => (
  <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden', marginBottom:16 }}>
    <div style={{ padding:'11px 16px 10px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center', gap:6 }}><Ic size={13} style={{ color }}/><span className="sect-lbl">{title}</span><span style={{ marginLeft:'auto' }}>{right}</span></div>
    {children}
  </div>
)
const Metric = ({ label, value, color }) => (
  <div>
    <div style={{ fontSize:10, color:'var(--text-300)', fontWeight:600 }}>{label}</div>
    <div style={{ fontFamily:'var(--font-mono)', fontSize:15, fontWeight:700, color: color || 'var(--text-100)' }}>{value}</div>
  </div>
)
const Note = ({ children }) => <div style={{ padding:'0 16px 10px' }}><SourceNote>{children}</SourceNote></div>
const Stat = ({ label, value, sub, color }) => (
  <div className="card p-[15px] gap-0" style={{ padding:'12px 14px', borderTop:`3px solid ${color || 'var(--border-dim)'}` }}>
    <div style={{ fontSize:10.5, color:'var(--text-300)', fontWeight:600, letterSpacing:'.04em', textTransform:'uppercase' }}>{label}</div>
    <div style={{ fontFamily:'var(--font-mono)', fontSize:22, fontWeight:700, color: color || 'var(--text-100)', marginTop:4 }}>{value}</div>
    {sub && <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:2 }}>{sub}</div>}
  </div>
)

export default function BldEnergy({ tenantId, onNavigate }) {
  const total = bldEnergyTotal()
  const [meters, setMeters] = useState([])
  const [spaces, setSpaces] = useState([])
  const [sel, setSel] = useState(null)
  const [tab, setTab] = useState('ringkasan')
  useEffect(() => { setMeters(Meters.load(tenantId)); setSpaces(Spaces.load(tenantId)) }, [tenantId])
  const water = waterUse(tenantId)
  const floors = energyByFloor(tenantId, meters, spaces)
  const kwhOf = (b, f) => floors.find(x => x.building === b && x.floor === f)
  const waterRows = [
    ...WATER,
    ...water.map(m => ({ pt:`Meter ${m.code}`, b:m.building, f:m.floor || undefined, kind:'Konsumsi air', val:`${num(m.value)} ${m.unit}`, st:m.quality, note:'Periode berjalan', meter:true })),
  ]
  const iaqKeys = Object.keys(IAQ_LIMITS)
  const iaqBreachZones = IAQ_ZONES.filter(z => iaqSeverity(iaqBreaches(z))).length
  const waterAlarm = WATER.filter(w => w.st === 'Alarm').length
  const vacant = spaces.filter(s => spaceStatus(s, tenantId) === 'vacant').length

  // Peta per lantai: satu kartu per gedung-lantai, klik untuk menyaring tabel di bawahnya.
  const keepBF = (b, f) => !sel || ((b || 'Lokasi belum ditautkan') === sel.b && (!sel.f || (f || WHOLE) === sel.f))
  const cellMap = {}
  const cellOf = (b, f) => { const bb = b || 'Lokasi belum ditautkan', ff = f || WHOLE, id = `${bb}|${ff}`; return (cellMap[id] ??= { b:bb, f:ff, kwh:0, zones:[], water:[], vacant:0 }) }
  floors.forEach(x => { cellOf(x.building, x.floor).kwh += Number(x.kwh) || 0 })
  IAQ_ZONES.forEach(z => cellOf(z.b, z.f).zones.push(z))
  WATER.forEach(w => cellOf(w.b, w.f).water.push(w))
  spaces.forEach(s => { if (spaceStatus(s, tenantId) === 'vacant') cellOf(s.building, s.floor).vacant++ })
  const mapCells = Object.values(cellMap).map(c => {
    const lines = [], tones = []
    if (c.kwh) { lines.push({ k:'Energi', v:`${num(Math.round(c.kwh))} kWh` }); tones.push('ok') }
    const sev = c.zones.map(z => iaqSeverity(iaqBreaches(z)))
    const hi = sev.filter(s => s === 'Tinggi').length, mid = sev.filter(s => s && s !== 'Tinggi').length
    if (c.zones.length) { lines.push({ k:'IAQ', v: hi || mid ? `${hi} tinggi · ${mid} sedang` : 'dalam ambang' }); tones.push(hi ? 'crit' : mid ? 'warn' : 'ok') }
    const al = c.water.filter(w => w.st === 'Alarm').length
    if (c.water.length) { lines.push({ k:'Air', v: al ? `${al} alarm` : 'normal' }); tones.push(al ? 'crit' : 'ok') }
    if (c.vacant) { lines.push({ k:'Ruang kosong', v:`${c.vacant}` }); tones.push('warn') }
    const tone = tones.includes('crit') ? 'crit' : tones.includes('warn') ? 'warn' : tones.length ? 'ok' : undefined
    return { b:c.b, f:c.f, tone, lines }
  })

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Building · Energy & Environment</h1>
          <div className="page-sub">Meter energi & utilitas, okupansi, kualitas udara, dan air — per gedung dan lantai</div>
        </div>
      </div>

      <LocFilter cells={mapCells} selected={sel} onChange={setSel}/>

      <div role="tablist" style={{ display:'flex', gap:2, borderBottom:'1px solid var(--border-dim)', marginBottom:16, overflowX:'auto' }}>
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            style={{ padding:'9px 14px', background:'none', border:'none', borderBottom: tab === k ? '2px solid var(--cyan)' : '2px solid transparent', marginBottom:-1, color: tab === k ? 'var(--text-100)' : 'var(--text-300)', fontSize:12.5, fontWeight:600, cursor:'pointer', whiteSpace:'nowrap' }}>{l}</button>
        ))}
      </div>

      {tab === 'ringkasan' && (<>
      {/* Ringkasan */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(150px, 1fr))', gap:10, marginBottom:16 }}>
        <Stat label="Energi hari ini" value={`${num(total)} kWh`} sub="total sistem (simulasi)"/>
        <Stat label="Zona IAQ melewati ambang" value={iaqBreachZones} sub={`dari ${IAQ_ZONES.length} zona`} color={iaqBreachZones ? 'var(--down)' : undefined}/>
        <Stat label="Titik air alarm" value={waterAlarm} sub={`dari ${WATER.length} titik`} color={waterAlarm ? 'var(--down)' : undefined}/>
        <Stat label="Ruang kosong" value={vacant} sub={`dari ${spaces.length} ruang`} color={vacant ? 'var(--warn)' : undefined}/>
      </div>

      {/* Peta per lantai */}
      <Card icon={Building2} title="Peta kondisi per lantai" right={sel
        ? <button className="btn btn-sm-ghost" onClick={() => setSel(null)} style={{ fontSize:11 }}>{sel.b} · {floorLabel(sel.f)} ✕</button>
        : <span style={{ fontSize:11, color:'var(--text-300)' }}>klik lantai untuk filter tabel</span>}>
        <LocMap cells={mapCells} selected={sel} onSelect={setSel}/>
      </Card>

      </>)}

      {tab === 'energi' && (<>
      {/* Meter energi & utilitas */}
      <Card icon={Gauge} title="Meter Energi & Utilitas (periode berjalan)">
        <div style={{ paddingBottom:6 }}>
              {hierCards(meters.filter(m => keepBF(m.building, m.floor)).map(m => ({ ...m, b:m.building, f:m.floor || undefined })), m => (
                <TileCard code={m.code} title={m.type} badge={<span className={`badge ${QUALITY_C[m.quality]}`} style={{ fontSize:9 }}>{m.quality}</span>}>
                  <KV k="Konsumsi" v={`${num(m.value)} ${m.unit}`} mono/>
                  <KV k="Cakupan" v={m.scope}/>
                  <KV k="Bacaan terakhir" v={fmtWhen(m.last)}/>
                  <KV k="Sumber" v={m.source}/>
                </TileCard>), { noun:'meter' })}
            </div>
        <Note>meter listrik/air/gas via BACnet/Modbus/MQTT. Meter utama tampil di "Seluruh gedung"; sub-meter di lantainya.</Note>
      </Card>

      {/* Energi per lantai */}
      <Card icon={Zap} color="var(--warn)" title="Konsumsi Listrik per Lantai (periode berjalan)">
        <div style={{ paddingBottom:6 }}>
              {hierCards(floors.filter(x => keepBF(x.building, x.floor)).map(x => ({ ...x, b:x.building, f:x.floor })), x => (
                <TileCard title="Konsumsi listrik" badge={<span className={`badge ${QUALITY_C[x.quality]}`} style={{ fontSize:9 }}>{x.quality}</span>}>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, margin:'4px 0 2px' }}>
                    <Metric label="Konsumsi" value={`${num(Math.round(x.kwh))} kWh`}/>
                    <Metric label="kWh per m²" value={x.m2 ? (x.kwh / x.m2).toFixed(1).replace('.', ',') : '—'}/>
                  </div>
                  <KV k="Luas usable" v={`${num(x.m2)} m²`} mono/>
                  <KV k="Cara mendapatkannya" v={x.method}/>
                </TileCard>), { noun:'lantai', buildingNote: (b, rs) => <span style={{ color:'var(--text-200)' }}>{num(Math.round(rs.reduce((a, r) => a + r.kwh, 0)))} kWh</span> })}
            </div>
        <div style={{ padding:'10px 16px 4px', borderTop:'1px solid var(--border-dim)' }}>
          <div style={{ fontSize:11, color:'var(--text-300)', fontWeight:600, marginBottom:6 }}>Pembagian per sistem — hari ini (simulasi)</div>
          <div style={{ display:'flex', gap:18, flexWrap:'wrap' }}>
            {BLDENERGY.map(([l, kwh, c]) => (
              <div key={l} style={{ fontSize:11.5, color:'var(--text-200)' }}><span style={{ display:'inline-block', width:8, height:8, borderRadius:2, background:c, marginRight:6 }}/>{l} <span style={mono}>{num(kwh)} kWh · {Math.round(kwh / total * 100)}%</span></div>
            ))}
            <div style={{ fontSize:11.5, color:'var(--text-100)', fontWeight:600 }}>Total <span style={mono}>{num(total)} kWh</span></div>
          </div>
        </div>
        <Note>lantai yang punya sub-meter memakai bacaan sub-meternya. Lantai tanpa sub-meter mendapat sisa meter utama, dibagi menurut luas usable. Konsumsi × tarif = Building Energy Cost di halaman Finansial.</Note>
      </Card>

      </>)}

      {tab === 'okupansi' && (<>
      {/* Okupansi */}
      <Card icon={Building2} title="Occupancy & Space Utilization">
        <div style={{ paddingBottom:6 }}>
              {hierCards(spaces.filter(sp => keepBF(sp.building, sp.floor)).map(sp => ({ ...sp, b:sp.building, f:sp.floor })), sp => { const st = spaceStatus(sp, tenantId); return (
                <TileCard code={sp.sensor || undefined} title={sp.zone}
                  accent={st === 'vacant' || st === 'over' ? 'var(--down)' : st === 'low' ? 'var(--warn)' : 'var(--border-dim)'}
                  badge={<span className={`badge ${SPACE_STATUS_META[st].c}`} style={{ fontSize:9 }}>{SPACE_STATUS_META[st].l}</span>}>
                  <KV k="Sumber okupansi" v={sp.occSource === 'Access log badge' ? 'Catatan badge' : sp.utilKind ? sp.occSource : '—'}/>
                  <KV k="Jumlah orang" v={sp.people == null ? <NotAvailable/> : `${sp.people} / ${sp.capacity}`} mono/>
                  <KV k={sp.utilKind ? UTIL_KIND_LABEL[sp.utilKind] : 'Utilisasi'} v={sp.utilPct == null ? <NotAvailable/> : sp.utilKind === 'waktu' ? `${String(sp.utilPct).replace('.', ',')}% · ${String(Math.round(sp.utilHours * 10) / 10).replace('.', ',')} jam/hari` : `${sp.utilPct}%`} mono/>
                  {sp.utilPct != null && <div style={{ height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden', marginTop:2 }}><div style={{ width:`${Math.min(100, sp.utilPct)}%`, height:'100%', background: st === 'vacant' || st === 'over' ? 'var(--down)' : st === 'low' ? 'var(--warn)' : 'var(--cyan)', borderRadius:3 }}/></div>}
                </TileCard>) }, { noun:'zona/ruang', floorNote:(f, rs) => { const m = rs.filter(r => r.utilKind); return m.length ? `${m.length} dari ${rs.length} dipantau` : 'tidak dipantau' } })}
            </div>
        <Note>Gedung & Ruang. Utilisasi = lama ruang terpakai / waktu tersedia pada jam operasional gedung; satu ruang satu sensor okupansi.</Note>
      </Card>

      </>)}

      {tab === 'iaq' && (<>
      {/* IAQ */}
      <Card icon={Wind} title="Indoor Environmental Quality per Zona (simulasi)">
        <div style={{ paddingBottom:6 }}>
              {hierCards(IAQ_ZONES.filter(z => keepBF(z.b, z.f)), z => { const br = iaqBreaches(z), sev = iaqSeverity(br); return (
                <TileCard title={z.zone} accent={sev === 'Tinggi' ? 'var(--down)' : sev ? 'var(--warn)' : 'var(--border-dim)'}
                  badge={sev ? <span className={`badge ${sev === 'Tinggi' ? 'badge-critical' : 'badge-warn'}`} style={{ fontSize:9 }}>{sev}</span> : null}>
                  {iaqKeys.map(k => <KV key={k} k={`${IAQ_LIMITS[k].label} (${IAQ_LIMITS[k].unit})`} v={z[k] == null ? <NotAvailable/> : num(z[k])} mono color={br.includes(k) ? 'var(--down)' : undefined}/>)}
                  {br.length > 0 && <div style={{ fontSize:10.5, color:'var(--text-300)' }}>Melewati ambang: {br.map(k => IAQ_LIMITS[k].label).join(', ')}</div>}
                </TileCard>) }, { noun:'zona', buildingExtra: (b, rs) => { const sum = iaqSummary(rs); return (
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(260px, 1fr))', gap:10, marginBottom:12 }}>
                    <TileCard title={`Nilai terburuk · ${b}`} accent="var(--cyan)">
                      {iaqKeys.map(k => <KV key={k} k={IAQ_LIMITS[k].label} v={num(sum.worst[k])} mono color={iaqBreaches({ [k]: sum.worst[k] }).length ? 'var(--down)' : undefined}/>)}
                      <div style={{ fontSize:10.5, color:'var(--text-300)' }}>dipakai untuk ringkasan</div>
                    </TileCard>
                    <TileCard title={`Rata-rata · ${b}`}>
                      {iaqKeys.map(k => <KV key={k} k={IAQ_LIMITS[k].label} v={num(sum.avg[k])} mono/>)}
                      <div style={{ fontSize:10.5, color:'var(--text-300)' }}>pembanding</div>
                    </TileCard>
                  </div>) } })}
            </div>
        <Note>sensor IAQ per zona. Ambang: {Object.values(IAQ_LIMITS).map(l => `${l.label} ${l.min != null ? `${l.min}–${l.max}` : `≤ ${l.max}`} ${l.unit}`).join(' · ')}. Alert selalu dinilai per zona. Untuk ringkasan lantai atau gedung dipakai nilai terburuk, supaya pelanggaran di satu zona tidak tertutup rata-rata: tertinggi untuk CO₂, PM2.5, dan kebisingan; paling jauh dari rentang nyaman untuk suhu dan kelembapan.</Note>
      </Card>

      </>)}

      {tab === 'air' && (<>
      {/* Water & plumbing */}
      <Card icon={Droplets} title="Water & Plumbing (simulasi)">
        <div style={{ paddingBottom:6 }}>
              {hierCards(waterRows.filter(w => keepBF(w.b, w.f)), w => (
                <TileCard title={w.pt} accent={w.st === 'Alarm' ? 'var(--down)' : 'var(--border-dim)'}
                  badge={w.meter ? <span className={`badge ${QUALITY_C[w.st]}`} style={{ fontSize:9 }}>{w.st}</span> : <span className={`badge ${w.st === 'Normal' ? 'badge-up' : 'badge-critical'}`} style={{ fontSize:9 }}>{w.st === 'Alarm' ? 'Alert prioritas tinggi' : w.st}</span>}>
                  <KV k="Jenis" v={w.kind}/>
                  <KV k="Bacaan" v={w.val} mono/>
                  <KV k="Keterangan" v={w.note}/>
                  {w.st === 'Alarm' && (
                    <div style={{ display:'flex', gap:6, alignItems:'center', flexWrap:'wrap', fontSize:11, marginTop:2 }}>
                      <button className="btn btn-sm-ghost" style={{ ...mono, fontSize:11, padding:'2px 6px', color:'var(--cyan)' }} title="Buka di Ticketing" onClick={() => onNavigate?.('ticket-all', { module: 'Building' })}>{w.incident}</button>
                      <span style={{ color: snapshotFor(w.cam) ? 'var(--up)' : 'var(--text-300)' }}>{snapshotFor(w.cam) || `Snapshot Not Available (${w.cam} tidak online)`}</span>
                    </div>
                  )}
                </TileCard>), { noun:'titik' })}
            </div>
        <Note>sensor level, status pompa, sensor bocor, dan meter air. Kebocoran membuat Alert prioritas tinggi dan dikonfirmasi dengan snapshot CCTV terkait bila kameranya online.</Note>
      </Card>
      </>)}
    </div>
  )
}
