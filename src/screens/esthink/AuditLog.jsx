import { useState, useMemo } from 'react'
import { FileSearch, History, Users, ShieldAlert } from 'lucide-react'
import {
  EsthinkPage, SectionCard, KpiCard, SearchInput, InlineNotice, TableSkeleton, EmptyState,
  ErrorState, Drawer, StatCell, useMockLoad, useToast,
} from './_shared'
import { AUDIT_LOG } from '../../lib/esthinkData'

// Mock "today" — aligned with the seeded AUDIT_LOG timestamps.
const TODAY = '2026-08-13'

export default function EsthinkAuditLog({ role }) {
  const isAdmin = role === 'super_admin'
  const { loading, error, ready, reload } = useMockLoad('ok')
  const [q, setQ] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [actorFilter, setActorFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selId, setSelId] = useState(null)
  const { show, node } = useToast()

  const actionOptions = useMemo(() => [...new Set(AUDIT_LOG.map(a => a.action))], [])
  const actorOptions = useMemo(() => [...new Set(AUDIT_LOG.map(a => a.actor))], [])
  const todayCount = useMemo(() => AUDIT_LOG.filter(a => a.ts.startsWith(TODAY)).length, [])
  const configCount = useMemo(() => AUDIT_LOG.filter(a => /mapping|rule|source|switched/i.test(a.action)).length, [])

  const filtered = useMemo(() => AUDIT_LOG.filter(a => {
    const qq = q.trim().toLowerCase()
    const matchQ = !qq || a.actor.toLowerCase().includes(qq) || a.object.toLowerCase().includes(qq) || a.detail.toLowerCase().includes(qq)
    const matchAction = actionFilter === 'all' || a.action === actionFilter
    const matchActor = actorFilter === 'all' || a.actor === actorFilter
    return matchQ && matchAction && matchActor
  }), [q, actionFilter, actorFilter])

  const sel = AUDIT_LOG.find(a => a.id === selId) || null
  const onExport = () => show('Audit log diekspor (CSV)')

  return (
    <EsthinkPage title="Audit Log" subtitle="Jejak login, konfigurasi, source, rule, report, dan action"
      actions={<button className="btn-sm-outline" onClick={onExport}>Export CSV</button>}>

      <div className="g4 mb-4">
        <KpiCard label="Total Entri" value={String(AUDIT_LOG.length)} tone="cyan" icon={History}/>
        <KpiCard label="Entri Hari Ini" value={String(todayCount)} tone="up"/>
        <KpiCard label="Aktor Unik" value={String(actorOptions.length)} tone="cyan" icon={Users}/>
        <KpiCard label="Perubahan Konfigurasi" value={String(configCount)} tone="warn" icon={ShieldAlert} sub="source/rule/mapping"/>
      </div>

      <div style={{ marginBottom:14 }}>
        <InlineNotice tone="info">
          Audit bersifat immutable/tamper-evident. Retensi dikonfigurasi per kontrak (minimum 12 bulan). Akses hanya untuk role berizin.
        </InlineNotice>
      </div>

      {!isAdmin && (
        <div style={{ marginBottom:14 }}>
          <InlineNotice tone="warn">Akses audit terbatas untuk role Anda.</InlineNotice>
        </div>
      )}

      <div className="fbar">
        <SearchInput value={q} onChange={setQ} placeholder="Cari aktor, objek, detail…" width={240}/>
        <select aria-label="Filter aksi" value={actionFilter} onChange={e => setActionFilter(e.target.value)} style={{ width:'auto', fontSize:12.5 }} className="select">
          <option value="all">Semua aksi</option>
          {actionOptions.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <select aria-label="Filter aktor" value={actorFilter} onChange={e => setActorFilter(e.target.value)} style={{ width:'auto', fontSize:12.5 }} className="select">
          <option value="all">Semua aktor</option>
          {actorOptions.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <div style={{ display:'flex', alignItems:'center', gap:6, marginLeft:'auto' }}>
          <label htmlFor="audit-from" style={{ fontSize:11, color:'var(--text-300)' }}>Dari</label>
          <input id="audit-from" type="date" aria-label="Dari tanggal" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={{ width:'auto', fontSize:12 }} className="input" />
          <label htmlFor="audit-to" style={{ fontSize:11, color:'var(--text-300)' }}>Sampai</label>
          <input id="audit-to" type="date" aria-label="Sampai tanggal" value={dateTo} onChange={e => setDateTo(e.target.value)} style={{ width:'auto', fontSize:12 }} className="input" />
        </div>
      </div>

      <SectionCard title="Riwayat Aktivitas" sub={`${filtered.length} dari ${AUDIT_LOG.length} entri · klik baris untuk detail`} pad={false}>
        <table className="table dtable">
          <thead><tr><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Objek</th><th>Detail</th></tr></thead>
          {loading && <TableSkeleton cols={5} rows={6}/>}
          {error && <tbody><tr><td colSpan={5}><ErrorState onRetry={reload}/></td></tr></tbody>}
          {ready && (
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={5}><EmptyState icon={FileSearch} title="Tidak ada entri audit yang cocok" hint="Coba ubah kata kunci pencarian atau filter aksi/aktor."/></td></tr>
              )}
              {filtered.map(a => (
                <tr key={a.id} className={selId === a.id ? 'selected' : ''} data-state={selId === a.id ? 'selected' : undefined} onClick={() => setSelId(a.id)}>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-300)' }}>{a.ts}</td>
                  <td>
                    <div style={{ fontSize:12.5, color:'var(--text-100)', fontWeight:500 }}>{a.actor}</div>
                    <div style={{ fontSize:10.5, color:'var(--text-300)' }}>{a.role}</div>
                  </td>
                  <td style={{ fontSize:12, color:'var(--text-200)' }}>{a.action}</td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--cyan)' }}>{a.object}</td>
                  <td style={{ fontSize:12, color:'var(--text-200)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', maxWidth:260 }}>{a.detail}</td>
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </SectionCard>

      <Drawer open={!!sel} onClose={() => setSelId(null)} width={460}
        title={sel?.action} sub={sel ? `${sel.id} · ${sel.ts} WIB` : ''}
        footer={<button className="btn-sm-outline" onClick={() => setSelId(null)}>Tutup</button>}>
        {sel && (
          <>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:16 }}>
              <StatCell label="Aktor" value={sel.actor} mono={false}/>
              <StatCell label="Role" value={sel.role} mono={false}/>
              <StatCell label="Objek" value={sel.object}/>
              <StatCell label="Waktu" value={sel.ts}/>
            </div>
            <div className="sect-lbl" style={{ marginBottom:8 }}>Detail Perubahan</div>
            <div style={{ background:'var(--bg-overlay)', borderRadius:8, padding:'11px 13px', fontSize:12, color:'var(--text-200)', lineHeight:1.6, marginBottom:16 }}>
              {sel.detail}
            </div>
            <InlineNotice tone="info">Entri ini tercatat permanen (immutable) — tidak dapat diedit atau dihapus oleh role manapun.</InlineNotice>
          </>
        )}
      </Drawer>
      {node}
    </EsthinkPage>
  )
}
