import { useState, useMemo } from 'react'
import { Video, CheckCircle2, Ban, SignalLow, MapPin } from 'lucide-react'
import {
  EsthinkPage, SectionCard, KpiCard, Modal, Field, Tabs, useToast, useMockLoad,
  TableSkeleton, EmptyState, ErrorState, InlineNotice,
} from './_shared'
import {
  CHANNEL_MAPPINGS, OUTLETS, zonesForOutlet, servicePointsForOutlet, DATA_SOURCES,
  COLLECTORS,
} from '../../lib/esthinkData'
import {
  THRESHOLDS, sourceState, channelState, CHANNEL_STATE, fmtDurasi,
} from '../../lib/esthinkHealth'

// FR-B07 — pemetaan channel ke konteks bisnis.
//
// Dua status yang TIDAK boleh dicampur:
// • Status mapping (mapped / unmapped) — sudah dipetakan ke outlet & zona atau
//   belum. Hanya dua nilai ini; "quarantined" bukan status mapping.
// • Status device (aktif / tidak ada sinyal / error / tidak diketahui) —
//   kondisi perangkatnya, dihitung dari kesegaran event per channel.
// Channel bisa sudah dipetakan tetapi perangkatnya mati, dan sebaliknya.
const STATUS_BADGE = { mapped: 'badge-up', unmapped: 'badge-unknown' }
const STATUS_LABEL = { mapped: 'Mapped', unmapped: 'Unmapped' }

const devState = (m) => {
  const src = DATA_SOURCES.find(x => x.id === m.sourceId)
  const col = COLLECTORS.find(c => c.id === src?.collectorId)
  return channelState(m, src ? sourceState(src, col) : 'unknown')
}
const today = () => new Date().toISOString().slice(0, 10)

export default function CameraMapping({ onNavigate, role, navParams }) {
  const { loading, error, ready, reload } = useMockLoad('ok')
  const [mappings, setMappings] = useState(CHANNEL_MAPPINGS)
  const [tab, setTab] = useState('all')
  const [target, setTarget] = useState(null)   // channel currently being mapped
  const [form, setForm] = useState({ outletId: '', zoneId: '', spId: '', effective: today() })
  const [errors, setErrors] = useState({})
  const { show, node } = useToast()

  const counts = useMemo(() => ({
    total: mappings.length,
    mapped: mappings.filter(m => m.status === 'mapped').length,
    unmapped: mappings.filter(m => m.status === 'unmapped').length,
    bermasalah: mappings.filter(m => ['no_signal', 'error', 'unknown'].includes(devState(m))).length,
  }), [mappings])

  const filtered = useMemo(() => tab === 'all' ? mappings : mappings.filter(m => m.status === tab), [mappings, tab])

  const openMap = (ch) => {
    setErrors({})
    setTarget(ch)
    setForm({ outletId: ch.outletId || '', zoneId: ch.zoneId || '', spId: ch.spId || '', effective: today() })
  }
  const close = () => setTarget(null)

  const save = () => {
    const errs = {}
    if (!form.outletId) errs.outletId = 'Outlet wajib dipilih'
    if (!form.zoneId) errs.zoneId = 'Zona wajib dipilih'
    if (Object.keys(errs).length) { setErrors(errs); return }
    setMappings(ms => ms.map(m => m.id === target.id ? {
      ...m, outletId: form.outletId, zoneId: form.zoneId, spId: form.spId || null,
      status: 'mapped', effective: form.effective, reason: undefined,
    } : m))
    show('Channel dipetakan')
    close()
  }

  const zoneOptions = form.outletId ? zonesForOutlet(form.outletId) : []
  const spOptions = form.outletId ? servicePointsForOutlet(form.outletId) : []

  const mappingLabel = (m) => {
    if (!m.outletId) return '—'
    const outlet = OUTLETS.find(o => o.id === m.outletId)
    const zone = m.zoneId ? zonesForOutlet(m.outletId).find(z => z.id === m.zoneId) : null
    const sp = m.spId ? servicePointsForOutlet(m.outletId).find(s => s.id === m.spId) : null
    return [outlet?.name, zone?.name, sp?.name].filter(Boolean).join(' › ') || '—'
  }

  return (
    <EsthinkPage title="Pemetaan Kamera ke Zona" subtitle="Petakan channel ke outlet, zona, dan service point. Status mapping dan kondisi perangkat dinilai terpisah.">

      <div className="g4 mb-4">
        <KpiCard label="Total Channel" value={String(counts.total)} tone="cyan" icon={Video} />
        <KpiCard label="Mapped" value={String(counts.mapped)} tone="up" icon={CheckCircle2} />
        <KpiCard label="Unmapped" value={String(counts.unmapped)} tone="warn" icon={Ban} />
        <KpiCard label="Device Bermasalah" value={String(counts.bermasalah)} tone="down" icon={SignalLow}
          sub="tidak ada sinyal / error" />
      </div>

      <div style={{ marginBottom: 14 }}>
        <InlineNotice tone="warn">
          Event dari channel <b>unmapped</b> tidak masuk KPI sampai pemetaan outlet/zona valid. Status device terpisah:
          channel yang sudah dipetakan pun tidak menghasilkan data bila perangkatnya tidak mengirim sinyal.
        </InlineNotice>
      </div>

      <div className="fbar">
        <Tabs value={tab} onChange={setTab} tabs={[
          { id: 'all', label: 'Semua', count: mappings.length },
          { id: 'mapped', label: 'Mapped', count: counts.mapped },
          { id: 'unmapped', label: 'Unmapped', count: counts.unmapped },
        ]} />
      </div>

      <SectionCard title="Daftar Channel" pad={false}>
        <table className="table dtable">
          <thead>
            <tr><th>Raw Channel</th><th>Nama Source</th><th>Status Device</th><th>Mapping saat ini</th><th>Status Mapping</th><th>Effective</th><th></th></tr>
          </thead>
          {loading && <TableSkeleton cols={7} rows={5} />}
          {error && <tbody><tr><td colSpan={7}><ErrorState onRetry={reload} /></td></tr></tbody>}
          {ready && (
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={7}><EmptyState icon={Video} title="Tidak ada channel pada status ini" hint="Coba pilih tab status lain." /></td></tr>
              )}
              {filtered.map(m => {
                const src = DATA_SOURCES.find(s => s.id === m.sourceId)
                return (
                  <tr key={m.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-100)' }}>{m.raw}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-100)' }} title={src?.vendor || ''}>
                      {src?.name || m.sourceId}
                      {src?.vendor && <div style={{ fontSize: 10.5, color: 'var(--text-300)' }}>{src.vendor}</div>}
                    </td>
                    <td>
                      {(() => {
                        const st = devState(m)
                        return (
                          <span className={`badge ${CHANNEL_STATE[st].cls}`}
                            title={m.deviceError || (m.lastEventSec == null ? 'Belum pernah menerima event'
                              : `Event terakhir ${fmtDurasi(m.lastEventSec)} lalu`)}>
                            {CHANNEL_STATE[st].label}
                          </span>
                        )
                      })()}
                      <div style={{ fontSize: 10.5, color: 'var(--text-300)', marginTop: 2 }}>
                        {m.lastEventSec == null ? 'belum ada event' : `${fmtDurasi(m.lastEventSec)} lalu`}
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: m.outletId ? 'var(--text-100)' : 'var(--text-300)' }}>{mappingLabel(m)}</td>
                    <td><span className={`badge ${STATUS_BADGE[m.status]}`}>{STATUS_LABEL[m.status]}</span></td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-300)' }}>{m.effective || '—'}</td>
                    <td><button className="btn-sm-outline" onClick={() => openMap(m)}><MapPin size={12} /> Petakan</button></td>
                  </tr>
                )
              })}
            </tbody>
          )}
        </table>
        <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border-dim)', fontSize: 11.5, color: 'var(--text-300)', lineHeight: 1.75 }}>
          <b>Status device</b> — Aktif: ada event ≤ {THRESHOLDS.channel.noSignalSec / 60} menit terakhir ·
          Tidak ada sinyal: lewat dari itu atau belum pernah mengirim ·
          Error: perangkat/VMS melaporkan gangguan (mis. video loss) ·
          Tidak diketahui: Collector yang menangani Source-nya sedang tidak melapor, sehingga kondisi perangkat belum dapat dipastikan.
          <br/>
          <b>Status mapping</b> — hanya Mapped atau Unmapped. Kondisi perangkat tidak pernah mengubah status mapping.
        </div>
      </SectionCard>

      <Modal open={!!target} onClose={close} width={520}
        title={`Petakan Channel — ${target?.raw || ''}`}
        sub={target?.reason ? target.reason : 'Pilih outlet, zona, dan service point tujuan (FR-B07)'}
        footer={<>
          <button className="btn-sm-outline" onClick={close}>Batal</button>
          <button className="btn-sm" onClick={save}>Simpan Mapping</button>
        </>}>
        {target && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
            <Field label="Outlet" required span={2} error={errors.outletId}>
              <select value={form.outletId} onChange={e => setForm(f => ({ ...f, outletId: e.target.value, zoneId: '', spId: '' }))} className="select">
                <option value="">— pilih outlet —</option>
                {OUTLETS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="Zona" required span={1} error={errors.zoneId} hint={!form.outletId ? 'pilih outlet dulu' : undefined}>
              <select value={form.zoneId} onChange={e => setForm(f => ({ ...f, zoneId: e.target.value }))} disabled={!form.outletId} className="select">
                <option value="">— pilih zona —</option>
                {zoneOptions.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
              </select>
            </Field>
            <Field label="Service Point" span={1} hint="opsional">
              <select value={form.spId} onChange={e => setForm(f => ({ ...f, spId: e.target.value }))} disabled={!form.outletId} className="select">
                <option value="">— tidak ada —</option>
                {spOptions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Effective date" span={2}>
              <input type="date" value={form.effective} onChange={e => setForm(f => ({ ...f, effective: e.target.value }))}  className="input" />
            </Field>
          </div>
        )}
      </Modal>
      {node}
    </EsthinkPage>
  )
}
