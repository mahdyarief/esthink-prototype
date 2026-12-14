import { useState } from 'react'
import AnalyticsSources from './bi/BiSources'
import {
  Camera, CreditCard, MessageSquare, Radio, Utensils, Megaphone, Plus, Upload,
  Zap, RefreshCw, FileText, ShieldCheck, CheckCircle2, Server, HeartPulse,
  KeyRound, Download, Clock, Stethoscope, Users, Cpu, Database, Building2, DoorOpen, Receipt,
} from 'lucide-react'
import {
  EsthinkPage, KpiCard, SectionCard, Tabs, SourceStatusBadge, QualityBadge, FreshnessDot,
  Drawer, Modal, ConfirmDialog, Field, useToast, InlineNotice, StatCell, EmptyState,
  TableSkeleton, useMockLoad,
} from './_shared'
import {
  DATA_SOURCES, SOURCE_TYPES, SOURCE_VENDORS, COLLECTORS, collectorById,
} from '../../lib/esthinkData'
import {
  THRESHOLDS, collectorState, COLLECTOR_STATE, sourceState, staleLimitSec,
  qualityState, fmtDurasi,
} from '../../lib/esthinkHealth'
import { SITE_PACKS, packOf, loadSites, sourceTypesOf, sourceTypeDef, DOMAIN_COLLECTORS, DOMAIN_SOURCES_SEED } from '../../lib/esthinkSites'

const TYPE_ICON = { vision:Camera, pos:CreditCard, csat:MessageSquare, iot:Radio, kds:Utensils, crm:Megaphone,
  simrs:Stethoscope, hris:Users, ot:Cpu, erp:Database, bms:Building2, access:DoorOpen, leasing:Receipt }
// Sumber lama (Retail & F&B) belum punya penanda domain.
const domainOf = s => s.domain || 'retail'
const typeLabelOf = s => sourceTypeDef(domainOf(s), s.type).label
// Metode yang benar-benar didukung connector saat ini. Menampilkan pilihan
// yang belum didukung hanya memindahkan kegagalan ke saat uji koneksi.
const AUTH_METHODS = {
  api: {
    label: 'API',
    hint: 'Kunci/token yang diterbitkan VMS atau vendor.',
    fields: [{ k:'apiKey', label:'API Key', placeholder:'kunci dari VMS/vendor', secret:true }],
  },
  basic: {
    label: 'Basic',
    hint: 'HTTP Basic Auth — kredensial dikirim pada header setiap permintaan.',
    fields: [
      { k:'basicUser', label:'Username', placeholder:'cth. esthink-svc' },
      { k:'basicPass', label:'Password', placeholder:'••••••••', secret:true },
    ],
  },
  userpass: {
    label: 'Username & Password',
    hint: 'Login ke endpoint vendor lebih dulu, lalu memakai session/token hasil login.',
    fields: [
      { k:'username', label:'Username', placeholder:'cth. admin' },
      { k:'password', label:'Password', placeholder:'••••••••', secret:true },
    ],
  },
}
const EMPTY = { domain:'retail', site:'', type:'vision', name:'', vendor:SOURCE_VENDORS[0], auth:'api',
  apiKey:'', basicUser:'', basicPass:'', username:'', password:'', endpoint:'', owner:'', collectorId:COLLECTORS[0].id }

// Token sekali pakai yang ditempel ke konfigurasi agen di lapangan.
const buatToken = () => 'COL-' + Math.random().toString(36).slice(2, 8).toUpperCase()
  + '-' + Math.random().toString(36).slice(2, 8).toUpperCase()

// Status source hanya dapat dipercaya bila Collector-nya masih melapor.
// Saat Collector putus, kondisi perangkat TIDAK diketahui — menandainya
// "error" akan mengirim tim ke outlet untuk memeriksa kamera yang sebenarnya
// baik-baik saja.
const effStatus = (src, daftar) =>
  sourceState(src, (daftar || []).find(c => c.id === src.collectorId) || collectorById(src.collectorId))

const effQuality = (src) => qualityState(src.okPct, src.sampleEvents)

export default function DataSources({ onNavigate }) {
  const { loading, ready } = useMockLoad('ok')
  const [sources, setSources] = useState(() => [...DATA_SOURCES, ...DOMAIN_SOURCES_SEED])
  const [collectors, setCollectors] = useState(() => [...COLLECTORS, ...DOMAIN_COLLECTORS])
  const [domainFilter, setDomainFilter] = useState('all')
  const [colModal, setColModal] = useState(false)
  const [colForm, setColForm] = useState({ name:'', catatan:'' })
  const [colErrors, setColErrors] = useState({})
  const [enrolled, setEnrolled] = useState(null)   // collector baru + token pendaftaran
  const [typeFilter, setTypeFilter] = useState('all')
  const [detail, setDetail] = useState(null)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [testing, setTesting] = useState(null)   // source id being tested
  const [csvOpen, setCsvOpen] = useState(false)
  const [csvResult, setCsvResult] = useState(null)
  const { show, node } = useToast()

  const inDomain = domainFilter === 'all' ? sources : sources.filter(s => domainOf(s) === domainFilter)
  const filtered = typeFilter === 'all' ? inDomain : inDomain.filter(s => s.type === typeFilter)
  // Pilihan tipe mengikuti domain yang sedang disaring.
  const typeChoices = [...new Map(inDomain.map(s => [s.type, typeLabelOf(s)])).entries()]
  const formTypes = sourceTypesOf(form.domain)
  const formType = sourceTypeDef(form.domain, form.type)
  const formSites = form.domain === 'retail' ? [] : loadSites().filter(x => x.pack === form.domain && x.status !== 'locked')
  // Ganti domain → tipe, vendor, dan site ikut direset supaya tidak tertinggal pilihan domain lain.
  const pickDomain = d => { const t = sourceTypesOf(d)[0]; setForm(f => ({ ...f, domain:d, type:t.id, vendor:t.vendors[0] || '', site:'', auth: t.system ? 'userpass' : 'api', collectorId: d === 'retail' ? COLLECTORS[0].id : null })) }
  const pickType = id => { const t = sourceTypeDef(form.domain, id); setForm(f => ({ ...f, type:id, vendor:t.vendors[0] || '', auth: t.system ? 'userpass' : 'api' })) }
  const colOffline = collectors.filter(c => collectorState(c) === 'offline')
  const stats = {
    total: sources.length,
    issues: sources.filter(s => ['error','stale','offline'].includes(effStatus(s, collectors))).length,
    unknown: sources.filter(s => effStatus(s, collectors) === 'unknown').length,
    quarantined: sources.reduce((n, s) => n + (s.quarantined || 0), 0),
  }

  // Uji koneksi tidak dijalankan dari server ESTHINK, melainkan dititipkan ke
  // Collector di jaringan pelanggan. Bila Collector-nya sendiri putus, uji
  // tidak dapat dijalankan sama sekali — dan itu harus dikatakan apa adanya,
  // bukan dilaporkan sebagai perangkat bermasalah.
  const testConn = (id) => {
    const src = sources.find(x => x.id === id)
    const col = collectors.find(c => c.id === src.collectorId)
    if (col && collectorState(col) !== 'online') {
      show(col.status === 'pending'
        ? `${col.name} belum pernah melapor — pasang agen di lapangan dan daftarkan dengan token-nya lebih dulu.`
        : `Uji tidak dapat dijalankan — ${col.name} sedang offline. Periksa Collector lebih dulu, bukan perangkatnya.`, 'error')
      return
    }
    setTesting(id)
    setTimeout(() => {
      setTesting(null)
      if (src.status === 'error' || src.status === 'offline')
        show(`${col?.name || 'Collector'} melapor: gagal — ${src.error || 'perangkat tidak merespons'}`, 'error')
      else show(col ? `${col.name} melapor: perangkat merespons normal`
                    : 'Koneksi langsung berhasil — perangkat merespons normal')
    }, 1300)
  }

  const save = () => {
    const e = {}
    if (!form.name.trim()) e.name = 'Nama source wajib diisi'
    else if (sources.some(x => x.name?.toLowerCase() === form.name.trim().toLowerCase()))
      e.name = 'Nama sudah dipakai source lain'
    if (!form.vendor.trim()) e.vendor = 'Vendor wajib diisi'
    if (form.domain !== 'retail' && !form.site) e.site = `${packOf(form.domain).site} wajib dipilih`
    if (!form.endpoint.trim()) e.endpoint = 'Endpoint/URL wajib diisi'
    if (!form.owner.trim()) e.owner = 'Owner wajib diisi'
    AUTH_METHODS[form.auth].fields.forEach(fl => {
      if (!String(form[fl.k] || '').trim()) e[fl.k] = `${fl.label} wajib diisi`
    })
    setErrors(e)
    if (Object.keys(e).length) return
    setTesting('new')
    setTimeout(() => {
      setTesting(null)
      const id = `SRC-${String(sources.length + 12)}`
      const { apiKey, basicUser, basicPass, username, password, ...aman } = form   // credential tidak ikut disimpan di state layar
      setSources(s => [...s, { ...aman, auth:AUTH_METHODS[form.auth].label, name:form.name.trim(), id,
        status:'active', lastSync:'baru saja', freshnessSec:5, okPct:100, sampleEvents:0,
        channels:0, mapped:0, quarantined:0 }])
      setModal(false); setForm(EMPTY)
      const colBaru = collectors.find(c => c.id === form.collectorId)
      show(colBaru ? `Source ditambahkan · diuji lewat ${colBaru.name}`
                   : 'Source ditambahkan · diuji lewat koneksi langsung')
    }, 1400)
  }

  const daftarkanCollector = () => {
    const e = {}
    if (!colForm.name.trim()) e.name = 'Nama Collector wajib diisi'
    else if (collectors.some(c => c.name.toLowerCase() === colForm.name.trim().toLowerCase()))
      e.name = 'Nama sudah dipakai Collector lain'
    setColErrors(e)
    if (Object.keys(e).length) return
    const baru = {
      id: `COL-${String(collectors.length + 1).padStart(2, '0')}`,
      name: colForm.name.trim(), catatan: colForm.catatan.trim(),
      host: '—', version: '—', status: 'pending',
      heartbeatSec: null, lastHeartbeat: 'belum pernah melapor',
    }
    setCollectors(list => [...list, baru])
    setEnrolled({ ...baru, token: buatToken() })
  }

  const runCsv = () => {
    setCsvResult({ loading:true })
    setTimeout(() => setCsvResult({ total:420, accepted:414, errors:6 }), 1100)
  }

  return (
    <EsthinkPage title="Sumber Data & Connector" subtitle="Semua sumber data ESTHINK di satu tempat: Collector & Source perangkat, lalu database dan berkas untuk Analytics Studio"
      actions={
        <>
          <button className="btn-sm-outline" onClick={() => { setCsvOpen(true); setCsvResult(null) }}><Upload size={13}/> Import CSV POS</button>
          <button className="btn-sm-outline" onClick={() => { setColForm({ name:'', catatan:'' }); setColErrors({}); setEnrolled(null); setColModal(true) }}><Server size={13}/> Tambah Collector</button>
          <button className="btn-sm" onClick={() => { setForm(EMPTY); setErrors({}); setModal(true); if (domainFilter !== 'all' && domainFilter !== 'retail') { const t = sourceTypesOf(domainFilter)[0]; setForm({ ...EMPTY, domain:domainFilter, type:t.id, vendor:t.vendors[0], auth: t.system ? 'userpass' : 'api', collectorId:null }) } }}><Plus size={13}/> Tambah Source</button>
        </>
      }>

      <div className="g4 mb-4">
        <KpiCard label="Collector" value={`${collectors.filter(c => collectorState(c) === 'online').length}/${collectors.length}`} tone={colOffline.length ? 'down' : 'up'} sub="melapor / terdaftar"/>
        <KpiCard label="Total Source" value={String(stats.total)} tone="cyan" sub="perangkat terdaftar"/>
        <KpiCard label="Bermasalah" value={String(stats.issues)} tone="down" sub="error / stale — perangkat"/>
        <KpiCard label="Status Tidak Diketahui" value={String(stats.unknown)} tone="warn" sub="collector-nya sedang putus"/>
      </div>

      <div style={{ marginBottom:14 }}>
        <InlineNotice tone="info"><ShieldCheck size={13} style={{ display:'inline', verticalAlign:'-2px', marginRight:4 }}/> Credential source dienkripsi dan tidak pernah ditampilkan di UI/log. ESTHINK mengonsumsi <b>metadata analytics</b>, bukan raw video/stream. Sistem OT, BMS, SIMRS, dan ERP dibaca <b>read-only</b>; identitas pasien dihapus di connector.</InlineNotice>
      </div>

      {colOffline.length > 0 && (
        <div style={{ marginBottom:14 }}>
          <InlineNotice tone="down">
            <b>{colOffline.map(c => c.name).join(', ')} tidak melapor.</b> Source yang ditanganinya ditandai
            “Tidak diketahui”, bukan error — kondisi perangkatnya belum tentu bermasalah. Perbaiki Collector lebih dulu.
          </InlineNotice>
        </div>
      )}

      <SectionCard title="Collector" sub="Agen di jaringan pelanggan. Satu Collector menangani beberapa Source — bisa lintas outlet atau site — dan heartbeat-nya dipantau terpisah dari status perangkat. Source yang dapat dihubungi langsung tidak wajib memakai Collector." pad={false} style={{ marginBottom:16 }}>
        <table className="table dtable">
          <thead>
            <tr><th>Collector</th><th>Host</th><th>Versi</th><th>Heartbeat</th><th>Source Ditangani</th><th>Status</th><th>Aksi</th></tr>
          </thead>
          <tbody>
            {collectors.map(c => {
              const jml = sources.filter(x => x.collectorId === c.id).length
              const st = collectorState(c)
              const telat = st !== 'online'
              return (
                <tr key={c.id}>
                  <td>
                    <div style={{ display:'flex', alignItems:'center', gap:7 }}>
                      <Server size={14} style={{ color: telat ? 'var(--down)' : 'var(--cyan)' }}/>
                      <div>
                        <div style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>{c.name}</div>
                        <div style={{ fontSize:10.5, color:'var(--text-300)' }}>
                          <span style={{ fontFamily:'var(--font-mono)' }}>{c.id}</span>
                          {c.catatan ? ` · ${c.catatan}` : ''}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-300)' }}>{c.host}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-300)' }}>{c.version}</td>
                  <td>
                    <span style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:11.5,
                      color: telat ? 'var(--down)' : 'var(--up)', fontFamily:'var(--font-mono)' }}>
                      <HeartPulse size={12}/> {c.lastHeartbeat}
                    </span>
                  </td>
                  <td style={{ fontSize:11.5, color:'var(--text-200)' }}>
                    {jml === 0
                      ? <span style={{ color:'var(--text-300)' }}>belum ada</span>
                      : <span><b style={{ fontFamily:'var(--font-mono)' }}>{jml}</b> · {sources.filter(x => x.collectorId === c.id).map(x => x.name).join(', ')}</span>}
                  </td>
                  <td>
                    <span className={`badge ${COLLECTOR_STATE[st].cls}`}>{COLLECTOR_STATE[st].label}</span>
                  </td>
                  <td style={{ whiteSpace:'nowrap' }}>
                    <button className="btn-sm-ghost" title="Terbitkan token pendaftaran"
                      onClick={() => setEnrolled({ ...c, token: buatToken(), terbitUlang: st !== 'pending' })}>
                      <KeyRound size={13}/>
                    </button>
                    <button className="btn-sm-ghost" title="Unduh installer agen (.exe)"
                      onClick={() => show(`Mengunduh esthink-collector-${c.version !== '—' ? c.version : 'latest'}-setup.exe`)}>
                      <Download size={13}/>
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div style={{ padding:'10px 14px', borderTop:'1px solid var(--border-dim)', fontSize:11.5, color:'var(--text-300)', lineHeight:1.7 }}>
          Heartbeat dikirim agen tiap {THRESHOLDS.collector.heartbeatSec} detik. Melapor bila detak terakhir ≤ {THRESHOLDS.collector.lateSec} dtk;
          terlambat bila ≤ {THRESHOLDS.collector.offlineSec} dtk (satu detak terlewat, masih wajar); lebih dari itu dianggap tidak melapor.
          Heartbeat hanya menyatakan agennya hidup — bukan jaminan datanya segar; kesegaran data dinilai per Source di tabel bawah.
        </div>
      </SectionCard>

      <SectionCard title="Source" sub="Konfigurasi koneksi ke satu perangkat atau sistem, dijalankan oleh Collector yang menanganinya. Filter per Domain Pack." pad={false} style={{ marginBottom:0 }}
        actions={
          <select aria-label="Filter tipe source" value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="select" style={{ width:'auto', minWidth:190, padding:'5px 8px' }}>
            <option value="all">Semua tipe</option>
            {typeChoices.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        }>
        {/* Filter domain berupa chip, bukan tab: halaman ini sendiri sudah berada di dalam tab. */}
        <div role="group" aria-label="Filter domain" style={{ display:'flex', gap:6, flexWrap:'wrap', padding:'10px 14px', borderBottom:'1px solid var(--border-dim)' }}>
          {[{ id:'all', label:'Semua domain', count:sources.length },
            ...SITE_PACKS.map(p => ({ id:p.key, label:p.name, count: sources.filter(s => domainOf(s) === p.key).length }))].map(t => (
            <button key={t.id} className="btn-sm-ghost" aria-pressed={domainFilter === t.id} onClick={() => { setDomainFilter(t.id); setTypeFilter('all') }}
              style={{ border:'1px solid var(--border-base)', background: domainFilter === t.id ? 'rgba(99,102,241,.12)' : undefined, color: domainFilter === t.id ? '#4F46E5' : 'var(--text-200)', fontWeight: domainFilter === t.id ? 700 : 500 }}>
              {t.label} <span style={{ color:'var(--text-300)', fontWeight:400, fontFamily:'var(--font-mono)', fontSize:10.5 }}>{t.count}</span>
            </button>))}
        </div>
        <table className="table dtable">
          <thead>
            <tr><th>Tipe</th><th>Nama Source</th><th>Domain · Site</th><th>Collector</th><th>Vendor / Protokol</th><th>Auth</th><th>Status</th><th>Last Sync</th><th>Channel / tag</th><th>Quality</th><th>Aksi</th></tr>
          </thead>
          {loading && <TableSkeleton cols={11} rows={6}/>}
          {ready && (
            <tbody>
              {filtered.length === 0 && <tr><td colSpan={11}><EmptyState icon={Radio} title="Belum ada source pada filter ini" hint="Tambahkan connector untuk mulai mengingest data."/></td></tr>}
              {filtered.map(s => {
                const Icon = TYPE_ICON[s.type] || Radio
                return (
                  <tr key={s.id} onClick={() => setDetail(s)}>
                    <td>
                      <div style={{ display:'flex', alignItems:'center', gap:7 }}>
                        <Icon size={14} style={{ color:'var(--cyan)' }}/>
                        <span style={{ fontSize:11, color:'var(--text-300)', textTransform:'uppercase', fontFamily:'var(--font-mono)' }} title={typeLabelOf(s)}>{s.type}</span>
                      </div>
                    </td>
                    <td style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>{s.name || '—'}</td>
                    <td style={{ fontSize:11.5 }}>
                      <span className="tag" style={{ fontSize:10 }}>{packOf(domainOf(s))?.name}</span>
                      <div style={{ color:'var(--text-300)', marginTop:2 }}>{s.site || (domainOf(s) === 'retail' ? 'per channel (Pemetaan Kamera)' : '—')}</div>
                    </td>
                    <td style={{ fontSize:11.5 }}>
                      {(() => {
                        const col = collectors.find(c => c.id === s.collectorId)
                        if (!col) return <span style={{ color:'var(--text-300)' }} title="Dihubungi langsung oleh ESTHINK, tanpa agen di jaringan pelanggan">Koneksi langsung</span>
                        return (
                          <span style={{ display:'inline-flex', alignItems:'center', gap:5,
                            color: collectorState(col) !== 'online' ? 'var(--down)' : 'var(--text-200)' }}>
                            <Server size={12}/> {col.name.replace('Collector ', '')}
                          </span>
                        )
                      })()}
                    </td>
                    <td style={{ fontSize:12, color:'var(--text-200)' }}>{s.vendor}</td>
                    <td style={{ fontSize:11.5, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{s.auth}</td>
                    <td><SourceStatusBadge status={effStatus(s, collectors)}/></td>
                    <td><FreshnessDot seconds={s.freshnessSec} label={s.lastSync}/></td>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5 }}>
                      {s.mapped}/{s.channels}{s.quarantined ? <span style={{ color:'var(--warn)' }}> · {s.quarantined} Q</span> : ''}
                    </td>
                    <td>
                      {effQuality(s)
                        ? <QualityBadge level={effQuality(s)} small/>
                        : <span style={{ fontSize:11, color:'var(--text-300)' }} title={`Sampel < ${THRESHOLDS.quality.minSample} event dalam ${THRESHOLDS.quality.windowMin} menit`}>N/A</span>}
                    </td>
                    <td onClick={e => e.stopPropagation()}>
                      <button className="btn-sm-ghost" title="Connection test" onClick={() => testConn(s.id)} disabled={testing === s.id}>
                        {testing === s.id ? <RefreshCw size={13} className="spin"/> : <Zap size={13}/>}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          )}
        </table>
      </SectionCard>

      {/* Source health drawer */}
      <Drawer open={!!detail} onClose={() => setDetail(null)} width={480}
        title={detail?.name || detail?.vendor || ''} sub={detail ? `${typeLabelOf(detail)} · ${detail.id}` : ''}
        footer={detail && (
          <>
            {detail.type === 'vision' && <button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-mapping')}>Buka Mapping</button>}
            <button className="btn-sm" onClick={() => testConn(detail.id)} disabled={testing === detail.id}>
              {testing === detail.id ? <><RefreshCw size={13} className="spin"/> Menguji…</> : <><Zap size={13}/> Connection Test</>}
            </button>
          </>
        )}>
        {detail && (
          <>
            <div style={{ display:'flex', gap:8, marginBottom:14 }}><SourceStatusBadge status={effStatus(detail, collectors)}/>
              {effQuality(detail) ? <QualityBadge level={effQuality(detail)}/> : <span className="badge badge-unknown">Quality N/A</span>}</div>
            {collectors.find(c => c.id === detail.collectorId)?.status === 'offline' && (
              <div style={{ marginBottom:14 }}>
                <InlineNotice tone="down">
                  <b>{collectors.find(c => c.id === detail.collectorId).name} tidak melapor sejak {collectors.find(c => c.id === detail.collectorId).lastHeartbeat}.</b> Status
                  perangkat ini tidak dapat dipastikan dan uji koneksi tidak dapat dijalankan sampai Collector kembali terhubung.
                </InlineNotice>
              </div>
            )}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:16 }}>
              <StatCell label="Domain Pack" value={packOf(domainOf(detail))?.name} mono={false}/>
              <StatCell label={packOf(domainOf(detail))?.site || 'Site'} value={detail.site || (domainOf(detail) === 'retail' ? 'Ditentukan per channel' : '—')} mono={false}/>
              <StatCell label="Collector" value={collectors.find(c => c.id === detail.collectorId)?.name || 'Tanpa Collector (koneksi langsung)'} mono={false}/>
              <StatCell label="Endpoint" value={detail.endpoint} mono/>
              <StatCell label="Auth" value={detail.auth}/>
              <StatCell label="Owner" value={detail.owner} mono={false}/>
              <StatCell label={sourceTypeDef(domainOf(detail), detail.type).system ? 'Protokol / mode' : 'Vendor / Model'} value={detail.vendor} mono={false}/>
              <StatCell label="Last success" value={detail.status === 'error' ? 'gagal' : detail.lastSync} color={detail.status === 'error' ? 'var(--down)' : undefined}/>
              <StatCell label={sourceTypeDef(domainOf(detail), detail.type).system ? `${sourceTypeDef(domainOf(detail), detail.type).unit} terpetakan` : 'Channels mapped'} value={`${detail.mapped}/${detail.channels}`}/>
            </div>
            {sourceTypeDef(domainOf(detail), detail.type).note && <div style={{ marginBottom:14 }}><InlineNotice tone="info">{sourceTypeDef(domainOf(detail), detail.type).note}</InlineNotice></div>}
            {detail.error && <div style={{ marginBottom:14 }}><InlineNotice tone="down"><b>Error:</b> {detail.error}</InlineNotice></div>}
            {detail.note && <div style={{ marginBottom:14 }}><InlineNotice tone="warn">{detail.note}</InlineNotice></div>}
            {detail.quarantined > 0 && <div style={{ marginBottom:14 }}><InlineNotice tone="warn">{detail.quarantined} channel dikarantina — event tidak masuk KPI hingga dipetakan. <b onClick={() => onNavigate?.('esthink-mapping')} style={{ cursor:'pointer', textDecoration:'underline' }}>Petakan sekarang</b></InlineNotice></div>}
            <div className="sect-lbl" style={{ marginBottom:8 }}>Retry / Ingestion Log</div>
            <div style={{ background:'var(--bg-overlay)', borderRadius:8, padding:'6px 0' }}>
              {[
                ['14:24:02', detail.status === 'active' ? 'OK · 128 events' : 'RETRY (backoff 8s)'],
                ['14:23:54', detail.status === 'error' ? '401 Unauthorized' : 'OK · 131 events'],
                ['14:23:46', 'OK · 126 events'],
              ].map(([t, m], i) => (
                <div key={i} className="stat-row" style={{ padding:'6px 13px' }}>
                  <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{t}</span>
                  <span style={{ fontSize:11.5, color: m.includes('401') || m.includes('RETRY') ? 'var(--down)' : 'var(--text-200)', fontFamily:'var(--font-mono)' }}>{m}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </Drawer>

      {/* Add source modal (with connection test) */}
      <Modal open={modal} onClose={() => setModal(false)} title="Tambah Data Source" sub="Connection test dijalankan otomatis saat menyimpan"
        footer={<>
          <button className="btn-sm-outline" onClick={() => setModal(false)}>Batal</button>
          <button className="btn-sm" onClick={save} disabled={testing === 'new'} style={{ minWidth:150, justifyContent:'center' }}>
            {testing === 'new' ? <><RefreshCw size={13} className="spin"/> Menguji koneksi…</> : 'Simpan & Uji Koneksi'}
          </button>
        </>}>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 12px' }}>
          <Field label="Domain" span={1} hint="Menentukan tipe sumber yang tersedia.">
            <select aria-label="Domain" value={form.domain} onChange={e => pickDomain(e.target.value)} className="select">
              {SITE_PACKS.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Tipe Source" span={1}>
            <select aria-label="Tipe Source" value={form.type} onChange={e => pickType(e.target.value)} className="select">
              {formTypes.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </Field>
          {form.domain !== 'retail' && (
            <Field label={packOf(form.domain).site} span={1} required error={errors.site}
              hint={formSites.length ? 'Dari tab Site & Domain Pack.' : `Belum ada ${packOf(form.domain).plural} terdaftar; daftarkan dulu di tab Site & Domain Pack.`}>
              <select aria-label={packOf(form.domain).site} value={form.site} onChange={e => setForm(f => ({ ...f, site:e.target.value }))} className="select">
                <option value="">— pilih —</option>
                {formSites.map(x => <option key={x.id} value={x.name}>{x.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Nama Source" span={form.domain === 'retail' ? 2 : 1} required error={errors.name} hint={form.type === 'vision' ? 'Dipakai sebagai label di Pemetaan Kamera.' : undefined}>
            <input placeholder={form.type === 'vision' ? 'cth. CCTV Kelapa Gading' : `cth. ${formType.label.split(' (')[0]} ${form.site || ''}`.trim()} value={form.name} onChange={e => setForm(f => ({ ...f, name:e.target.value }))} className="input" />
          </Field>
          {formType.note && <div style={{ gridColumn:'1 / -1', marginBottom:14 }}><InlineNotice tone="info">{formType.note}</InlineNotice></div>}
          <Field label={formType.system ? 'Protokol / mode koneksi' : 'Vendor / Model'} required error={errors.vendor}>
            <select aria-label="Vendor atau protokol" value={form.vendor} onChange={e => setForm(f => ({ ...f, vendor:e.target.value }))} className="select">
              {(formType.vendors.length ? formType.vendors : SOURCE_VENDORS).map(v => <option key={v}>{v}</option>)}
            </select>
          </Field>
          <Field label="Auth Method" span={1} hint={AUTH_METHODS[form.auth].hint}>
            <select value={form.auth} onChange={e => setForm(f => ({ ...f, auth:e.target.value }))} className="select">
              {Object.entries(AUTH_METHODS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
            </select>
          </Field>
          <Field label="Collector" span={1} hint="Opsional. Kosongkan bila ESTHINK dapat menghubungi perangkat/VMS secara langsung.">
            <select value={form.collectorId || ''} onChange={e => setForm(f => ({ ...f, collectorId:e.target.value || null }))} className="select">
              <option value="">— Tanpa Collector (koneksi langsung) —</option>
              {collectors.map(c => { const st = collectorState(c); return (
                <option key={c.id} value={c.id}>{c.name}{st !== 'online' ? ` (${COLLECTOR_STATE[st].label.toLowerCase()})` : ''}</option>
              ) })}
            </select>
          </Field>
          <Field label="Owner" span={1} required error={errors.owner}>
            <input placeholder="cth. IT Ops" value={form.owner} onChange={e => setForm(f => ({ ...f, owner:e.target.value }))} className="input" />
          </Field>
          <Field label="Endpoint / URL" required error={errors.endpoint} hint={formType.system ? 'Alamat sistem atau gateway yang dihubungi Collector. Koneksi selalu read-only.' : 'Host perangkat atau VMS yang dihubungi Collector.'}>
            <input placeholder="host:port atau https://…" value={form.endpoint} onChange={e => setForm(f => ({ ...f, endpoint:e.target.value }))} className="input" />
          </Field>
          {AUTH_METHODS[form.auth].fields.map(fl => (
            <Field key={fl.k} label={fl.label} span={1} required error={errors[fl.k]}
              hint={fl.secret ? 'Disimpan terenkripsi dan tidak pernah ditampilkan kembali.' : undefined}>
              <input type={fl.secret ? 'password' : 'text'} placeholder={fl.placeholder}
                value={form[fl.k]} onChange={e => setForm(f => ({ ...f, [fl.k]:e.target.value }))} className="input" />
            </Field>
          ))}
        </div>
      </Modal>

      {/* Token diterbitkan ulang dari baris Collector */}
      <Modal open={!!enrolled && !colModal} onClose={() => setEnrolled(null)}
        title={enrolled?.terbitUlang ? 'Terbitkan Ulang Token' : 'Token Pendaftaran'}
        sub={enrolled?.name}
        footer={<button className="btn-sm" onClick={() => setEnrolled(null)}>Tutup</button>}>
        {enrolled && <TokenPanel data={enrolled} onCopy={() => show('Token disalin')} onUnduh={() => show('Mengunduh installer agen')}/>}
      </Modal>

      {/* Daftarkan Collector — agen mendaftar sendiri memakai token */}
      <Modal open={colModal} onClose={() => setColModal(false)}
        title={enrolled ? 'Collector Terdaftar' : 'Tambah Collector'}
        sub={enrolled ? 'Tempelkan token berikut pada konfigurasi agen di lapangan' : 'Collector adalah service yang dipasang di jaringan pelanggan'}
        footer={enrolled
          ? <button className="btn-sm" onClick={() => setColModal(false)}>Selesai</button>
          : <>
              <button className="btn-sm-outline" onClick={() => setColModal(false)}>Batal</button>
              <button className="btn-sm" onClick={daftarkanCollector}>Daftarkan &amp; Terbitkan Token</button>
            </>}>
        {!enrolled ? (
          <>
            <div style={{ marginBottom:14 }}>
              <InlineNotice tone="info">
                Yang dibuat di sini adalah <b>pendaftarannya</b>, bukan agennya. Host dan versi terisi sendiri saat agen
                melapor pertama kali. Source dihubungkan dari sisi Source — satu Collector dapat menangani beberapa
                Source, termasuk yang berada di outlet berbeda.
              </InlineNotice>
            </div>
            <Field label="Nama Collector" required error={colErrors.name} hint="Biasanya mengikuti lokasi jaringan tempat agen dipasang.">
              <input placeholder="cth. Collector Gudang Pusat" value={colForm.name}
                onChange={e => { setColForm(f => ({ ...f, name:e.target.value })); if (colErrors.name) setColErrors({}) }} className="input" />
            </Field>
            <Field label="Catatan" hint="Opsional — mis. letak server atau PIC di lapangan.">
              <input placeholder="cth. Rack lantai 2, PIC Pak Hadi" value={colForm.catatan}
                onChange={e => setColForm(f => ({ ...f, catatan:e.target.value }))} className="input" />
            </Field>
          </>
        ) : (
          <TokenPanel data={enrolled} onCopy={() => show('Token disalin')} onUnduh={() => show('Mengunduh installer agen')} lanjutan/>
        )}
      </Modal>

      {/* CSV fallback upload (FR-B04) */}
      <Modal open={csvOpen} onClose={() => setCsvOpen(false)} title="Import CSV POS (Fallback)" sub="Template tervalidasi · error row dapat diunduh · idempotent"
        footer={<>
          <button className="btn-sm-outline" onClick={() => setCsvOpen(false)}>Tutup</button>
          <button className="btn-sm" onClick={runCsv}>Validasi & Import</button>
        </>}>
        <div style={{ border:'1.5px dashed var(--border-bright)', borderRadius:8, padding:'24px', textAlign:'center', marginBottom:12 }}>
          <FileText size={26} style={{ color:'var(--text-300)', marginBottom:8 }}/>
          <div style={{ fontSize:12.5, color:'var(--text-200)' }}>Tarik file <b>.csv</b> POS ke sini atau <span style={{ color:'var(--cyan)', textDecoration:'underline', cursor:'pointer' }}>pilih file</span></div>
          <div style={{ fontSize:11, color:'var(--text-300)', marginTop:4 }}>transaksi_pos_2026-08.csv · gunakan template resmi</div>
        </div>
        {csvResult?.loading && <div style={{ textAlign:'center', color:'var(--text-300)', fontSize:12 }}><RefreshCw size={14} className="spin" style={{ verticalAlign:'-2px' }}/> Memvalidasi baris…</div>}
        {csvResult && !csvResult.loading && (
          <div>
            <div style={{ display:'flex', gap:10 }}>
              <StatCell label="Total baris" value={csvResult.total}/>
              <StatCell label="Diterima" value={csvResult.accepted} color="var(--up)"/>
              <StatCell label="Error" value={csvResult.errors} color="var(--down)"/>
            </div>
            <div style={{ marginTop:10 }}>
              <InlineNotice tone={csvResult.errors ? 'warn' : 'up'}>
                {csvResult.errors ? <>{csvResult.errors} baris ditolak (order mode kosong / timestamp invalid). <b style={{ cursor:'pointer', textDecoration:'underline' }}>Unduh error rows</b></> : 'Semua baris valid & diimport.'}
              </InlineNotice>
            </div>
          </div>
        )}
      </Modal>
      <AnalyticsSources onNavigate={onNavigate}/>
      {node}
    </EsthinkPage>
  )
}

// Token pendaftaran + installer agen. Token berumur pendek karena sekali dipakai
// agen akan menukarnya dengan kredensial permanen; token yang berlaku lama hanya
// menambah jendela penyalahgunaan tanpa menambah kemudahan.
function TokenPanel({ data, onCopy, onUnduh, lanjutan = false }) {
  return (
    <>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:14 }}>
        <StatCell label="Collector" value={data.name} mono={false}/>
        <StatCell label="ID" value={data.id}/>
      </div>

      <div className="sect-lbl" style={{ marginBottom:6 }}>Enrollment Token</div>
      <div style={{ display:'flex', alignItems:'center', gap:8, background:'var(--bg-overlay)', borderRadius:8, padding:'11px 13px', marginBottom:8 }}>
        <code style={{ flex:1, fontFamily:'var(--font-mono)', fontSize:12.5, color:'var(--text-100)' }}>{data.token}</code>
        <button className="btn-sm-ghost" onClick={onCopy}>Salin</button>
      </div>
      <div style={{ display:'flex', alignItems:'center', gap:6, fontSize:11.5, color:'var(--warn)', marginBottom:14 }}>
        <Clock size={13}/> Berlaku 1 jam sejak diterbitkan. Lewat itu, terbitkan ulang dari kolom Aksi pada daftar Collector.
      </div>

      <div className="sect-lbl" style={{ marginBottom:6 }}>Installer Agen</div>
      <div style={{ display:'flex', alignItems:'center', gap:12, background:'var(--bg-overlay)', borderRadius:8, padding:'12px 13px', marginBottom:12 }}>
        <Server size={20} style={{ color:'var(--cyan)', flexShrink:0 }}/>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:12.5, color:'var(--text-100)', fontFamily:'var(--font-mono)' }}>esthink-collector-setup.exe</div>
          <div style={{ fontSize:11, color:'var(--text-300)', marginTop:2 }}>Windows x64 · dipasang di server milik pelanggan</div>
        </div>
        <button className="btn-sm-outline" onClick={onUnduh}><Download size={13}/> Unduh</button>
      </div>

      <InlineNotice tone="warn">
        Token hanya ditampilkan sekali dan berlaku 1 jam. Jangan dikirim lewat kanal yang tidak aman — siapa pun yang
        memegangnya dapat mendaftarkan agen atas nama tenant ini. Status Collector tetap <b>Menunggu pendaftaran</b>
        sampai heartbeat pertama masuk.
      </InlineNotice>
      {lanjutan && (
        <div style={{ marginTop:12, fontSize:11.5, color:'var(--text-300)', lineHeight:1.7 }}>
          Langkah berikutnya: pasang installer di jaringan pelanggan, masukkan token di atas, lalu buka
          <b> Tambah Source</b> dan pilih Collector ini.
        </div>
      )}
    </>
  )
}
