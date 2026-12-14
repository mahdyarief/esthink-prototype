import { useState, useEffect } from 'react'
import { Tickets } from '../../lib/api'
import { useEsthinkAlerts } from '../../lib/esthinkAlerts'
import {
  Users, Gauge, ListChecks, AlertTriangle, ArrowRight, RefreshCw, Radio, Wifi,
} from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import {
  EsthinkPage, KpiCard, SectionCard, OutletFilter, MethodologyTip, SeverityBadge,
  AlertStatusBadge, SourceStatusBadge, FreshnessDot, InlineNotice, useMockLoad, useToast,
  TableSkeleton, EmptyState, ErrorState,
} from './_shared'
import {
  OUTLETS, activeOutlets, outletById, QUEUES,
  DATA_SOURCES, hourlyTraffic, METHODOLOGY, LIVE_TODAY,
} from '../../lib/esthinkData'
import { onActivateKey } from '../../lib/a11y'

const SRC_TYPE = { vision:'Vision', pos:'POS', csat:'CSAT', iot:'IoT', kds:'KDS', crm:'CRM' }
const QUEUE_STATUS = {
  critical:<span className="badge badge-critical">KRITIS</span>,
  warn:<span className="badge badge-warn">PERINGATAN</span>,
  ok:<span className="badge badge-up">NORMAL</span>,
}
const fmtId = n => n.toLocaleString('id-ID')

// Actual-vs-target progress bar
function TargetBar({ label, actual, target, pct }) {
  const clamped = Math.min(Math.max(pct, 0), 100)
  const color = pct >= 100 ? 'var(--up)' : pct >= 80 ? 'var(--cyan)' : 'var(--warn)'
  return (
    <div>
      <div style={{ display:'flex', justifyContent:'space-between', fontSize:11.5, marginBottom:5 }}>
        <span style={{ color:'var(--text-200)', fontWeight:500 }}>{label}</span>
        <span style={{ fontFamily:'var(--font-mono)', color:'var(--text-100)' }}>
          {actual} <span style={{ color:'var(--text-300)' }}>/ {target}</span>
          <span style={{ color, marginLeft:8 }}>{Math.round(pct)}%</span>
        </span>
      </div>
      <div style={{ height:8, background:'var(--bg-overlay)', borderRadius:4, overflow:'hidden' }}>
        <div style={{ width:`${clamped}%`, height:'100%', background:color, borderRadius:4, transition:'width .4s' }}/>
      </div>
    </div>
  )
}

export default function EsthinkLiveOps({ onNavigate, role, navParams, tenantId }) {
  const [outlet, setOutlet] = useState('OUT-01')
  const { loading, error, ready, reload } = useMockLoad('ok')
  const { show, node } = useToast()

  const o = outletById(outlet)
  const isSetup = o && (o.status === 'setup' || o.zones === 0)
  const live = LIVE_TODAY[outlet] || LIVE_TODAY['OUT-01']
  const seed = Math.max(activeOutlets().findIndex(x => x.id === outlet), 0) + 2

  const outletQueues = QUEUES.filter(q => q.outletId === outlet)
  const alerts = useEsthinkAlerts()
  const openAlerts = alerts.filter(a => a.outletId === outlet && ['open','acknowledged'].includes(a.status))
  // Action Board dihapus — tindak lanjut alert dipantau dari tiket ESTHINK yang belum Selesai.
  const [tickets, setTickets] = useState([])
  useEffect(() => {
    if (!tenantId) return
    Tickets.list(tenantId).then(d => setTickets((d || []).filter(t => t.module === 'ESTHINK' && t.status !== 'Closed'))).catch(() => setTickets([]))
  }, [tenantId])
  const TICKET_STAGE = { New:'Baru', Open:'Diterima', Acknowledged:'Diterima', Investigating:'Dikerjakan', 'In Progress':'Dikerjakan', Resolved:'Menunggu Approval', 'Pending Approval':'Menunggu Approval' }
  const sources = DATA_SOURCES

  const capacity = o?.capacity
  const occPct = capacity ? Math.round(live.occNow / capacity * 100) : null
  const occTone = occPct == null ? 'text' : occPct > 85 ? 'down' : occPct > 70 ? 'warn' : 'cyan'
  const visitorsPct = Math.round(live.visitors / live.visitorsTarget * 100)
  const criticalQueue = outletQueues.some(q => q.status === 'critical')

  const go = id => onNavigate?.(id)
  const refresh = () => { reload(); show('Data live outlet disegarkan') }

  return (
    <EsthinkPage
      title="Live Operations"
      subtitle="Kondisi outlet hari ini — traffic, occupancy, antrean, alert, dan tiket berjalan"
      actions={<OutletFilter outlets={activeOutlets()} value={outlet} onChange={setOutlet} allowAll={false}/>}
    >
      {isSetup ? (
        <SectionCard>
          <EmptyState
            icon={Radio}
            title="Outlet dalam proses setup — sumber data belum aktif"
            hint="Selesaikan koneksi connector (Vision/POS) dan pemetaan zona sebelum KPI live dapat ditampilkan untuk outlet ini."
            action={<button className="btn-sm-outline" onClick={() => go('esthink-sources')}>Buka Data Sources <ArrowRight size={12}/></button>}
          />
        </SectionCard>
      ) : (
        <>
          {/* KPI row — methodology-aware */}
          <div className="g4 mb-4">
            <KpiCard label="Pengunjung Hari Ini" value={fmtId(live.visitors)} tone="cyan" icon={Users}
              sub={<><span style={{ color: visitorsPct >= 90 ? 'var(--up)' : 'var(--warn)' }}>{visitorsPct}%</span> dari target {fmtId(live.visitorsTarget)}</>}
              methodology={METHODOLOGY.visitors} quality="good" freshnessSec={12}/>
            <KpiCard label="Current Occupancy" value={occPct == null ? undefined : `${occPct}%`} na={occPct == null} tone={occTone} icon={Gauge}
              sub={capacity ? `${fmtId(live.occNow)} / ${fmtId(capacity)} kapasitas` : 'Kapasitas belum diisi'}
              methodology={METHODOLOGY.occupancy} quality={capacity ? 'good' : 'insufficient'} freshnessSec={12}/>
            <KpiCard label="Antrean Aktif" value={String(outletQueues.length)} tone={criticalQueue ? 'down' : 'warn'} icon={ListChecks}
              sub={outletQueues.length ? <>{outletQueues.filter(q => q.status === 'critical').length} kritis · <span role="button" tabIndex={0} onClick={() => go('esthink-queue')} onKeyDown={onActivateKey(() => go('esthink-queue'))} style={{ color:'var(--cyan)', cursor:'pointer' }}>Service &amp; Queue</span></> : 'Tidak ada antrean aktif'}/>
            <KpiCard label="Alert Aktif" value={String(openAlerts.length)} tone="down" icon={AlertTriangle}
              sub={openAlerts.length ? 'perlu tindakan · SLA berjalan' : 'semua alert tertangani'}/>
          </div>

          {/* Today vs Target */}
          <SectionCard title="Today vs Target" sub={`${o?.name} · progres terhadap target harian`} style={{ marginBottom:16 }}>
            {loading && <div style={{ height:96 }}/>}
            {error && <ErrorState onRetry={reload}/>}
            {ready && (
              <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                <TargetBar label="Pengunjung" actual={fmtId(live.visitors)} target={fmtId(live.visitorsTarget)} pct={visitorsPct}/>
                <TargetBar label="Revenue" actual={`Rp ${live.revenue.toLocaleString('id-ID')}jt`} target={`Rp ${live.revenueTarget}jt`} pct={live.revenue / live.revenueTarget * 100}/>
                <TargetBar label="Conversion" actual={`${live.conv.toLocaleString('id-ID')}%`} target={`${live.convTarget.toLocaleString('id-ID')}%`} pct={live.conv / live.convTarget * 100}/>
              </div>
            )}
          </SectionCard>

          <div style={{ display:'grid', gridTemplateColumns:'1.5fr 1fr', gap:16, marginBottom:16 }}>
            {/* Live traffic */}
            <SectionCard title="Live Traffic — Hari Ini" sub="pengunjung & transaksi per jam"
              actions={<MethodologyTip meta={METHODOLOGY.visitors}/>}>
              {loading && <div style={{ height:200 }}/>}
              {error && <ErrorState onRetry={reload}/>}
              {ready && (
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={hourlyTraffic(seed)}>
                    <defs>
                      <linearGradient id="loVis" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#5821B6" stopOpacity={0.32}/><stop offset="95%" stopColor="#5821B6" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="loTx" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2DD4BF" stopOpacity={0.3}/><stop offset="95%" stopColor="#2DD4BF" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="t" tick={{ fontSize:9, fill:'var(--text-300)', fontFamily:'var(--font-mono)' }} axisLine={false} tickLine={false}/>
                    <YAxis tick={{ fontSize:9, fill:'var(--text-300)' }} axisLine={false} tickLine={false} width={28}/>
                    <Tooltip contentStyle={{ background:'var(--bg-overlay)', border:'1px solid var(--border-base)', fontSize:11 }}/>
                    <CartesianGrid stroke="var(--border-dim)" strokeDasharray="3 3"/>
                    <Area type="monotone" dataKey="v" name="Pengunjung" stroke="#5821B6" fill="url(#loVis)" strokeWidth={2} dot={false} isAnimationActive={false}/>
                    <Area type="monotone" dataKey="tx" name="Transaksi" stroke="#2DD4BF" fill="url(#loTx)" strokeWidth={2} dot={false} isAnimationActive={false}/>
                  </AreaChart>
                </ResponsiveContainer>
              )}
              <div style={{ display:'flex', gap:16, justifyContent:'center', marginTop:6 }}>
                {[['Pengunjung','#5821B6'],['Transaksi','#2DD4BF']].map(([l,c]) => (
                  <div key={l} style={{ display:'flex', alignItems:'center', gap:5, fontSize:10.5 }}>
                    <div style={{ width:10, height:10, background:c, borderRadius:2 }}/><span style={{ color:'var(--text-300)' }}>{l}</span>
                  </div>
                ))}
              </div>
            </SectionCard>

            {/* Live queue snapshot */}
            <SectionCard title="Live Queue Snapshot" sub="antrean aktif per service point"
              actions={<button className="btn-sm-outline" onClick={() => go('esthink-queue')}>Detail <ArrowRight size={12}/></button>} pad={false}>
              {loading && <table className="table"><thead><tr><th>Service Point</th><th>Antrian</th><th>Avg Tunggu</th><th>Status</th></tr></thead><TableSkeleton cols={4} rows={3}/></table>}
              {ready && outletQueues.length === 0 && <EmptyState icon={ListChecks} title="Tidak ada antrean aktif" hint="Semua service point di outlet ini berada di bawah threshold."/>}
              {ready && outletQueues.length > 0 && (
                <table className="table">
                  <thead><tr><th>Service Point</th><th>Antrian</th><th>Avg Tunggu</th><th>Status</th></tr></thead>
                  <tbody>
                    {outletQueues.map(q => (
                      <tr key={q.id} onClick={() => go('esthink-queue')}>
                        <td style={{ fontWeight:500, color:'var(--text-100)' }}>{q.sp}<div style={{ fontSize:10.5, color:'var(--text-300)' }}>{q.zone}</div></td>
                        <td><span style={{ fontFamily:'var(--font-mono)', fontSize:13, fontWeight:700, color:q.length > 10 ? 'var(--down)' : q.length > 5 ? 'var(--warn)' : 'var(--up)' }}>{q.length}</span><span style={{ fontSize:10, color:'var(--text-300)', marginLeft:3 }}>org</span></td>
                        <td style={{ fontFamily:'var(--font-mono)', fontSize:12, color:q.status !== 'ok' ? 'var(--down)' : 'var(--text-200)' }}>{q.avgWait}</td>
                        <td>{QUEUE_STATUS[q.status]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </SectionCard>
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:16, marginBottom:16 }}>
            {/* Active alerts */}
            <SectionCard title="Alert Aktif" sub="open · acknowledged"
              actions={<button className="btn-sm-outline" onClick={() => go('esthink-alerts')}>Alert & Actions <ArrowRight size={12}/></button>} pad={false}>
              {loading && <table className="table"><TableSkeleton cols={3} rows={3}/></table>}
              {ready && openAlerts.length === 0 && <EmptyState title="Tidak ada alert aktif" hint="Semua KPI outlet ini dalam batas normal."/>}
              {ready && openAlerts.map((a, i) => (
                <div key={a.id} style={{ display:'flex', alignItems:'center', gap:12, padding:'11px 16px', borderBottom:i < openAlerts.length - 1 ? '1px solid var(--border-dim)' : 'none' }}>
                  <SeverityBadge sev={a.severity}/>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12.5, fontWeight:500, color:'var(--text-100)' }}>{a.rule} · {a.zone}</div>
                    <div style={{ fontSize:11, color:'var(--text-300)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{a.metric} {a.current} (thr {a.threshold}) · {a.createdAt}</div>
                  </div>
                  <div style={{ display:'flex', alignItems:'center', gap:8, flexShrink:0 }}>
                    <AlertStatusBadge status={a.status}/>
                    <button className="btn-sm-outline" onClick={() => onNavigate?.('esthink-alerts', { alertId: a.id })}>Buka</button>
                  </div>
                </div>
              ))}
            </SectionCard>

            {/* Tiket berjalan — pengganti Action Due (penanganan alert ada di Ticketing) */}
            <SectionCard title="Tiket Berjalan" sub="tiket ESTHINK yang belum Selesai"
              actions={<button className="btn-sm-outline" onClick={() => onNavigate?.('ticket-all', { module: 'ESTHINK' })}>Lihat Tiket <ArrowRight size={12}/></button>} pad={false}>
              {loading && <table className="table"><TableSkeleton cols={3} rows={3}/></table>}
              {ready && tickets.length === 0 && <EmptyState title="Tidak ada tiket berjalan" hint="Tiket ESTHINK yang belum Selesai muncul di sini."/>}
              {ready && tickets.slice(0, 5).map((t, i, arr) => (
                <div key={t.id} role="button" tabIndex={0} onClick={() => onNavigate?.('ticket-all', { ticketCode: t.code })} onKeyDown={onActivateKey(() => onNavigate?.('ticket-all', { ticketCode: t.code }))}
                  style={{ display:'flex', alignItems:'center', gap:12, padding:'11px 16px', cursor:'pointer', borderBottom:i < arr.length - 1 ? '1px solid var(--border-dim)' : 'none' }}>
                  <span className="badge badge-info">{TICKET_STAGE[t.status] || t.status}</span>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12.5, fontWeight:500, color:'var(--text-100)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{t.title}</div>
                    <div style={{ fontSize:11, color:'var(--text-300)' }}>{t.code} · {t.assignee || 'Belum ditugaskan'}</div>
                  </div>
                  <div style={{ fontSize:10.5, color:'var(--text-300)', fontFamily:'var(--font-mono)', flexShrink:0 }}>{t.priority}</div>
                </div>
              ))}
            </SectionCard>
          </div>

          {/* Source health strip */}
          <SectionCard title="Kesehatan Sumber Data" sub="status connector & freshness seluruh source"
            actions={<button className="btn-sm-outline" onClick={refresh}><RefreshCw size={12}/> Segarkan</button>}>
            {sources.some(s => s.status !== 'active') && (
              <div style={{ marginBottom:12 }}>
                <InlineNotice tone="warn">Sebagian sumber tidak <b>active</b> — KPI yang bergantung pada sumber tersebut dapat ditandai <b>PARTIAL/INSUFFICIENT</b> hingga koneksi pulih.</InlineNotice>
              </div>
            )}
            {loading && <div style={{ height:64 }}/>}
            {ready && sources.length === 0 && <EmptyState icon={Wifi} title="Belum ada sumber data" hint="Hubungkan connector di halaman Sumber Data."/>}
            {ready && sources.length > 0 && (
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))', gap:12 }}>
                {sources.map(s => (
                  <div key={s.id} style={{ border:'1px solid var(--border-dim)', borderRadius:'var(--radius)', padding:'11px 13px', background:'var(--bg-surface)' }}>
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:6, gap:8 }}>
                      <span style={{ fontSize:11.5, fontWeight:600, color:'var(--text-100)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{s.name || SRC_TYPE[s.type] || s.type}</span>
                      <SourceStatusBadge status={s.status}/>
                    </div>
                    <div style={{ fontSize:11, color:'var(--text-300)', marginBottom:8, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{SRC_TYPE[s.type] || s.type} · {s.vendor}</div>
                    <FreshnessDot seconds={s.freshnessSec}/>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </>
      )}
      {node}
    </EsthinkPage>
  )
}
