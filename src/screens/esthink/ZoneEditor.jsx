import { useState, useEffect } from 'react'
import { Plus, Trash2, MapPin, Pencil, RotateCcw, Bell } from 'lucide-react'
import {
  useSpConfigs, saveSpConfig, resetSpConfig, removeSpConfig, spConfigStatus,
  SP_TEMPLATES, SP_AGGREGATION, fmtSla,
} from '../../lib/spConfig'
import SpCategoryDefaults from './SpCategoryDefaults'
import {
  EsthinkPage, SectionCard, OutletFilter, Field, Modal, ConfirmDialog, useToast,
  useMockLoad, TableSkeleton, EmptyState, ErrorState, InlineNotice, } from './_shared'
import {
  OUTLETS, activeOutlets, zonesForOutlet, ZONE_TYPES, servicePointsForOutlet,
  SERVICE_POINTS, SP_LABEL, SERVICE_POINT_CATEGORIES, formatDomain, outletById,
  CHANNEL_MAPPINGS,
} from '../../lib/esthinkData'
import { onActivateKey } from '../../lib/a11y'

const ZONE_COLOR = {
  entrance: 'rgba(88,33,182,.55)', display: 'rgba(129,140,248,.55)', service: 'rgba(167,139,250,.55)',
  checkout: 'rgba(45,212,191,.55)', dining: 'rgba(245,158,11,.5)', kitchen: 'rgba(220,38,38,.5)',
  fnb: 'rgba(6,182,212,.5)', drivethru: 'rgba(129,140,248,.4)',
}
const emptyZoneForm = { name: '', type: 'display', capacity: '' }
const emptySpForm = {
  name: '', category: '', zoneId: '',
  queueThreshold: '', slaMin: '', minDurationMin: '', cooldownMin: '', aggregation: 'max',
}
// Form menyimpan target tunggu dalam menit (lebih mudah diisi Ops); store
// menyimpan detik agar sama dengan rumus SLC/bottleneck.
const cfgToForm = cfg => ({
  queueThreshold: cfg?.queueThreshold ?? '',
  slaMin: cfg?.slaSec ? +(cfg.slaSec / 60).toFixed(2) : '',
  minDurationMin: cfg?.minDurationMin ?? '',
  cooldownMin: cfg?.cooldownMin ?? '',
  aggregation: cfg?.aggregation || 'max',
})
const formToCfg = f => ({
  queueThreshold: f.queueThreshold === '' ? null : Number(f.queueThreshold),
  slaSec: f.slaMin === '' ? null : Math.round(Number(f.slaMin) * 60),
  minDurationMin: f.minDurationMin === '' ? null : Number(f.minDurationMin),
  cooldownMin: f.cooldownMin === '' ? null : Number(f.cooldownMin),
  aggregation: f.aggregation,
})
const CFG_STATUS = {
  custom:  <span className="badge badge-up">Lengkap</span>,
  default: <span className="badge badge-info" title="Memakai nilai default kategori">Default kategori</span>,
  missing: <span className="badge badge-critical">Belum lengkap</span>,
}

export default function ZoneEditor({ onNavigate }) {
  const { loading, error, ready, reload } = useMockLoad('ok')
  const [outlet, setOutlet] = useState('OUT-01')
  const [zones, setZones] = useState(() => zonesForOutlet('OUT-01'))
  const [servicePoints, setServicePoints] = useState(() => servicePointsForOutlet('OUT-01'))
  const [selZoneId, setSelZoneId] = useState(null)
  const [zoneModal, setZoneModal] = useState(false)
  const [zoneForm, setZoneForm] = useState(emptyZoneForm)
  const [zoneErr, setZoneErr] = useState('')
  const [spModal, setSpModal] = useState(null) // null | { mode:'add'|'edit', id? }
  const spConfigs = useSpConfigs()
  const [spForm, setSpForm] = useState(emptySpForm)
  const [spErr, setSpErr] = useState({})
  const [confirm, setConfirm] = useState(null) // { kind:'zone'|'sp', id }
  const { show, node } = useToast()

  useEffect(() => {
    setZones(zonesForOutlet(outlet))
    setServicePoints(servicePointsForOutlet(outlet))
    setSelZoneId(null)
  }, [outlet])

  const o = outletById(outlet)
  const domain = o ? formatDomain(o.format) : 'retail'
  const isActiveOutlet = activeOutlets().some(a => a.id === outlet)
  const selZone = zones.find(z => z.id === selZoneId) || null

  const patchZone = p => setZones(list => list.map(z => (z.id === selZoneId ? { ...z, ...p } : z)))
  const zoneName = id => zones.find(z => z.id === id)?.name || '—'

  const openZoneModal = () => { setZoneForm(emptyZoneForm); setZoneErr(''); setZoneModal(true) }
  const saveZone = () => {
    if (!zoneForm.name.trim()) { setZoneErr('Nama zona wajib diisi'); return }
    const id = `Z-NEW-${Date.now().toString().slice(-5)}`
    const col = zones.length % 4
    setZones(list => [...list, {
      id, outletId: outlet, name: zoneForm.name.trim(), type: zoneForm.type,
      // TANPA channel. Channel adalah kanal kamera milik connector VMS —
      // aplikasi tidak boleh mengarangnya, karena zona yang belum dipetakan akan
      // terlihat seolah sudah punya sumber data.
      capacity: zoneForm.capacity === '' ? null : Number(zoneForm.capacity), channel: null,
      x: 6 + col * 23, y: 80, w: 20, h: 16,
    }])
    setZoneModal(false)
    show('Zona baru ditambahkan')
  }

  const openSpModal = () => {
    const cats = SERVICE_POINT_CATEGORIES[domain] || []
    const category = cats[0] || ''
    setSpForm({ ...emptySpForm, category, zoneId: zones[0]?.id || '', ...cfgToForm(SP_TEMPLATES[category]) })
    setSpErr({})
    setSpModal({ mode: 'add' })
  }
  const openSpEdit = sp => {
    setSpForm({ ...emptySpForm, name: sp.name, category: sp.category, zoneId: sp.zoneId, ...cfgToForm(spConfigs[sp.id]) })
    setSpErr({})
    setSpModal({ mode: 'edit', id: sp.id })
  }
  // Ganti kategori pada form = tawarkan default kategori baru (hanya saat tambah,
  // agar override yang sudah diisi saat edit tidak tertimpa diam-diam).
  const changeCategory = category => setSpForm(f => (
    spModal?.mode === 'add' ? { ...f, category, ...cfgToForm(SP_TEMPLATES[category]) } : { ...f, category }
  ))
  const applyTemplate = () => setSpForm(f => ({ ...f, ...cfgToForm(SP_TEMPLATES[f.category]) }))

  const saveSp = () => {
    const e = {}
    if (!spForm.name.trim()) e.name = 'Nama service point wajib diisi'
    if (!(Number(spForm.queueThreshold) > 0)) e.queueThreshold = 'Wajib diisi, minimal 1 orang'
    if (!(Number(spForm.slaMin) > 0)) e.slaMin = 'Wajib diisi, lebih dari 0 menit'
    if (!(Number(spForm.minDurationMin) > 0)) e.minDurationMin = 'Wajib diisi, minimal 1 menit'
    if (!(Number(spForm.cooldownMin) > 0)) e.cooldownMin = 'Wajib diisi, minimal 1 menit'
    setSpErr(e)
    if (Object.keys(e).length) return
    const cfg = formToCfg(spForm)
    const tpl = SP_TEMPLATES[spForm.category] || {}
    const samaDefault = ['queueThreshold', 'slaSec', 'minDurationMin', 'cooldownMin'].every(k => cfg[k] === tpl[k]) && cfg.aggregation === 'max'
    if (spModal.mode === 'add') {
      const id = `SP-NEW-${Date.now().toString().slice(-5)}`
      setServicePoints(list => [...list, {
        id, outletId: outlet, zoneId: spForm.zoneId, name: spForm.name.trim(), category: spForm.category,
      }])
      if (samaDefault) resetSpConfig(id, spForm.category); else saveSpConfig(id, cfg, spForm.category)
      show('Service point baru ditambahkan')
    } else {
      const id = spModal.id
      setServicePoints(list => list.map(s => (s.id === id
        ? { ...s, name: spForm.name.trim(), category: spForm.category, zoneId: spForm.zoneId } : s)))
      if (samaDefault) resetSpConfig(id, spForm.category); else saveSpConfig(id, cfg, spForm.category)
      show('Konfigurasi service point tersimpan — berlaku untuk evaluasi berikutnya')
    }
    setSpModal(null)
  }
  const belumLengkap = servicePoints.filter(sp => spConfigStatus(spConfigs[sp.id]) === 'missing')
  const kameraSp = id => CHANNEL_MAPPINGS.filter(m => m.spId === id && m.status === 'mapped')

  const runConfirm = () => {
    if (confirm.kind === 'zone') {
      setZones(list => list.filter(z => z.id !== confirm.id))
      if (selZoneId === confirm.id) setSelZoneId(null)
      show('Zona dihapus')
    } else {
      setServicePoints(list => list.filter(s => s.id !== confirm.id))
      removeSpConfig(confirm.id)
      show('Service point dihapus')
    }
    setConfirm(null)
  }

  return (
    <EsthinkPage title="Zone & Service Point Editor" subtitle="Editor zona pada denah, service point, dan kapasitas"
      actions={<OutletFilter outlets={OUTLETS} value={outlet} onChange={setOutlet} allowAll={false}/>}>

      {!isActiveOutlet && o && (
        <div style={{ marginBottom: 14 }}>
          <InlineNotice tone="warn">
            Outlet <b>{o.name}</b> berstatus <b>{o.status === 'setup' ? 'Setup' : 'Locked'}</b> — konfigurasi zona & service point dapat disiapkan sekarang dan akan aktif penuh saat outlet go-live.
          </InlineNotice>
        </div>
      )}

      <div className="g21" style={{ marginBottom: 16, alignItems: 'start' }}>
        <SectionCard title="Denah Zona" sub={`${zones.length} zona · ${o?.name ?? outlet}`}
          actions={<button className="btn-sm-outline" onClick={openZoneModal}><Plus size={12}/> Tambah Zona</button>}>
          {loading && <div style={{ height: 320 }}/>}
          {error && <ErrorState onRetry={reload}/>}
          {ready && zones.length === 0 && (
            <EmptyState icon={MapPin} title="Belum ada zona — mulai dengan Tambah Zona"
              action={<button className="btn-sm" onClick={openZoneModal}><Plus size={12}/> Tambah Zona</button>}/>
          )}
          {ready && zones.length > 0 && (
            <div style={{ position: 'relative', height: 340, background: '#1E1B4B', borderRadius: 8, border: '1px solid #2A2660', overflow: 'hidden' }}>
              {zones.map(z => (
                <div key={z.id} role="button" tabIndex={0} aria-label={`Pilih zona ${z.name}`}
                  onClick={() => setSelZoneId(cur => (cur === z.id ? null : z.id))}
                  onKeyDown={onActivateKey(() => setSelZoneId(cur => (cur === z.id ? null : z.id)))}
                  style={{
                    position: 'absolute', left: `${z.x}%`, top: `${z.y}%`, width: `${z.w}%`, height: `${z.h}%`,
                    background: ZONE_COLOR[z.type] || 'rgba(148,163,184,.5)',
                    border: `1px solid ${selZoneId === z.id ? '#fff' : 'rgba(255,255,255,.18)'}`,
                    boxShadow: selZoneId === z.id ? '0 0 0 2px #5821B6' : 'none',
                    borderRadius: 4, cursor: 'pointer', display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center', gap: 2, textAlign: 'center', padding: 2,
                  }}>
                  <span style={{ fontSize: 10.5, fontWeight: 600, color: '#fff', lineHeight: 1.2 }}>{z.name}</span>
                  <span style={{ fontSize: 9, color: 'rgba(255,255,255,.75)', fontFamily: 'var(--font-mono)' }}>cap. {z.capacity ?? 'N/A'}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        {!selZone ? (
          <SectionCard title="Edit Zona">
            <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-300)', fontSize: 12.5 }}>Pilih zona untuk edit.</div>
          </SectionCard>
        ) : (
          <SectionCard title={`Edit — ${selZone.name}`} sub={selZone.id}>
            <Field label="Nama Zona" required><input value={selZone.name} onChange={e => patchZone({ name: e.target.value })} className="input" /></Field>
            <Field label="Tipe">
              <select value={selZone.type} onChange={e => patchZone({ type: e.target.value })} className="select">
                {Object.entries(ZONE_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </Field>
            <Field label="Kapasitas" hint="Kosongkan bila belum diketahui — occupancy rate akan N/A">
              <input type="number" value={selZone.capacity ?? ''} onChange={e => patchZone({ capacity: e.target.value === '' ? null : Number(e.target.value) })} className="input" />
            </Field>
            {/* Channel BUKAN isian di sini: pemiliknya Pemetaan Kamera. Yang
                ditampilkan adalah kanal yang benar-benar dipetakan ke zona ini. */}
            <Field label="Channel kamera" hint="Dipetakan di Pemetaan Kamera, bukan diketik di sini.">
              {(() => {
                const dipetakan = CHANNEL_MAPPINGS
                  .filter(m => m.zoneId === selZone.id && m.status === 'mapped')
                  .map(m => `${m.id} · ${m.raw}`)
                const warisan = dipetakan.length === 0 && selZone.channel ? [selZone.channel] : []
                const daftar = [...dipetakan, ...warisan]
                return (
                  <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                    {daftar.length > 0
                      ? daftar.map(c => (
                          <span key={c} style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-100)' }}>{c}</span>
                        ))
                      : <span style={{ fontSize:11.5, color:'var(--warn)' }}>
                          Belum dipetakan — zona ini belum menerima event kamera, jadi footfall &amp; dwell-nya kosong.
                        </span>}
                    <button className="btn-sm-outline" style={{ alignSelf:'flex-start' }}
                      onClick={() => onNavigate?.('esthink-mapping')}>
                      <MapPin size={12}/> {daftar.length ? 'Ubah pemetaan' : 'Petakan kamera'}
                    </button>
                  </div>
                )
              })()}
            </Field>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button className="btn-sm" onClick={() => show('Perubahan zona tersimpan')}>Simpan</button>
              <button className="btn-sm-destructive" onClick={() => setConfirm({ kind: 'zone', id: selZone.id })}><Trash2 size={12}/> Hapus</button>
            </div>
          </SectionCard>
        )}
      </div>

      <div style={{ marginBottom: 16 }}>
        <InlineNotice tone="info">Kapasitas dipakai menghitung occupancy rate; jika kosong, occupancy rate = N/A.</InlineNotice>
      </div>

      {ready && <SpCategoryDefaults show={show}/>}

      {ready && belumLengkap.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <InlineNotice tone="warn">
            <b>{belumLengkap.length} service point belum lengkap konfigurasinya</b> ({belumLengkap.map(s => s.name).join(', ')}).
            Status, riwayat spike, dan kepatuhan target untuk service point tersebut tampil N/A di Service &amp; Queue sampai batas antrean dan target tunggu diisi.
          </InlineNotice>
        </div>
      )}

      <SectionCard title="Service Points & Target Layanan"
        sub={`${servicePoints.length} pada outlet ini · ${SERVICE_POINTS.length} total jaringan · nilai default diambil dari template kategori`}
        actions={<button className="btn-sm-outline" onClick={openSpModal} disabled={zones.length === 0}><Plus size={12}/> Tambah Service Point</button>}
        pad={false} style={{ marginBottom: 16 }}>
        <div style={{ overflowX: 'auto' }}>
        <table className="table dtable">
          <thead><tr>
            <th>Nama</th><th>Kategori</th><th>Zona</th><th>Kamera</th>
            <th>Batas Antrean</th><th>Target Tunggu</th><th>Durasi Min.</th><th>Konfigurasi</th><th>Aksi</th>
          </tr></thead>
          {loading && <TableSkeleton cols={9} rows={3}/>}
          {ready && (
            <tbody>
              {servicePoints.length === 0 && <tr><td colSpan={9}><EmptyState title="Belum ada service point" hint="Tambahkan service point setelah zona tersedia."/></td></tr>}
              {servicePoints.map(sp => {
                const cfg = spConfigs[sp.id]
                const status = spConfigStatus(cfg)
                const cams = kameraSp(sp.id)
                return (
                  <tr key={sp.id}>
                    <td style={{ fontWeight: 500, color: 'var(--text-100)', fontSize: 12.5 }}>{sp.name}</td>
                    <td style={{ fontSize: 12 }}>{SP_LABEL[sp.category] || sp.category}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-300)' }}>{zoneName(sp.zoneId)}</td>
                    <td style={{ fontSize: 11.5 }}>
                      {cams.length
                        ? <span style={{ fontFamily: 'var(--font-mono)' }}>{cams.map(c => c.raw).join(', ')}{cams.length > 1 && <span style={{ color: 'var(--text-300)' }}> · {SP_AGGREGATION[cfg?.aggregation || 'max']}</span>}</span>
                        : <span style={{ color: 'var(--warn)' }}>Belum dipetakan</span>}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                      {cfg?.queueThreshold > 0 ? `> ${cfg.queueThreshold} org` : <span style={{ color: 'var(--down)' }}>—</span>}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{fmtSla(cfg?.slaSec)}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-300)' }}>
                      {cfg?.minDurationMin > 0 ? `${cfg.minDurationMin} mnt` : '—'}
                    </td>
                    <td>{CFG_STATUS[status]}</td>
                    <td onClick={e => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn-sm-ghost" aria-label={`Atur ${sp.name}`} onClick={() => openSpEdit(sp)}><Pencil size={12}/> Atur</button>
                      <button className="btn-sm-ghost" style={{ color: 'var(--down)' }} aria-label={`Hapus ${sp.name}`} onClick={() => setConfirm({ kind: 'sp', id: sp.id })}><Trash2 size={12}/></button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          )}
        </table>
        </div>
      </SectionCard>

      <div style={{ marginBottom: 16 }}>
        <InlineNotice tone="info" icon={Bell}>
          Halaman ini menentukan <b>berapa yang dianggap normal</b> per service point. Tingkat severity, kanal notifikasi, dan siapa yang dihubungi diatur di{' '}
          <a href="#" onClick={e => { e.preventDefault(); onNavigate?.('esthink-rules') }} style={{ color: 'var(--accent-300, #A78BFA)' }}>Alert Rules</a>{' '}
          — rule Queue Overload membaca batas antrean dan durasi minimum dari sini.
        </InlineNotice>
      </div>

      <InlineNotice tone="info">Perubahan zona/service point berlaku efektif pada tanggal berlaku (FR-A08); metric historis tidak berubah tanpa reprocessing eksplisit.</InlineNotice>

      <Modal open={zoneModal} onClose={() => setZoneModal(false)} title="Tambah Zona" sub={o?.name}
        footer={<><button className="btn-sm-outline" onClick={() => setZoneModal(false)}>Batal</button><button className="btn-sm" onClick={saveZone}>Simpan</button></>}>
        <Field label="Nama Zona" required error={zoneErr}>
          <input value={zoneForm.name} onChange={e => { setZoneForm({ ...zoneForm, name: e.target.value }); if (zoneErr) setZoneErr('') }} className="input" />
        </Field>
        <Field label="Tipe">
          <select value={zoneForm.type} onChange={e => setZoneForm({ ...zoneForm, type: e.target.value })} className="select">
            {Object.entries(ZONE_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label="Kapasitas" hint="Kosongkan bila belum diketahui"><input type="number" value={zoneForm.capacity} onChange={e => setZoneForm({ ...zoneForm, capacity: e.target.value })} className="input" /></Field>
      </Modal>

      <Modal open={!!spModal} onClose={() => setSpModal(null)} width={620}
        title={spModal?.mode === 'edit' ? `Atur Service Point — ${spForm.name || ''}` : 'Tambah Service Point'} sub={o?.name}
        footer={<><button className="btn-sm-outline" onClick={() => setSpModal(null)}>Batal</button><button className="btn-sm" onClick={saveSp}>Simpan</button></>}>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-300)', textTransform: 'uppercase', letterSpacing: '.04em', marginBottom: 8 }}>Identitas</div>
        <Field label="Nama" required error={spErr.name}><input value={spForm.name} onChange={e => setSpForm({ ...spForm, name: e.target.value })} className="input" /></Field>
        <div className="g2">
          <Field label="Kategori" span={1} hint="Menentukan tab Retail/F&B dan nilai default">
            <select value={spForm.category} onChange={e => changeCategory(e.target.value)} className="select">
              {(SERVICE_POINT_CATEGORIES[domain] || []).map(c => <option key={c} value={c}>{SP_LABEL[c] || c}</option>)}
            </select>
          </Field>
          <Field label="Zona" span={1}>
            <select value={spForm.zoneId} onChange={e => setSpForm({ ...spForm, zoneId: e.target.value })} className="select">
              {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
            </select>
          </Field>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '14px 0 8px' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-300)', textTransform: 'uppercase', letterSpacing: '.04em' }}>Target layanan</div>
          <button type="button" className="btn-sm-ghost" onClick={applyTemplate}>
            <RotateCcw size={12}/> Pakai default {SP_LABEL[spForm.category] || 'kategori'}
          </button>
        </div>
        <div className="g2">
          <Field label="Batas antrean (orang)" required span={1} error={spErr.queueThreshold} hint="Lebih dari angka ini = melewati batas">
            <input type="number" min="1" value={spForm.queueThreshold} onChange={e => setSpForm({ ...spForm, queueThreshold: e.target.value })} className="input" />
          </Field>
          <Field label="Target waktu tunggu (menit)" required span={1} error={spErr.slaMin} hint="Dipakai bila kamera mengirim durasi tunggu">
            <input type="number" min="0.5" step="0.5" value={spForm.slaMin} onChange={e => setSpForm({ ...spForm, slaMin: e.target.value })} className="input" />
          </Field>
          <Field label="Durasi minimum (menit)" required span={1} error={spErr.minDurationMin} hint="Lonjakan lebih singkat dari ini diabaikan">
            <input type="number" min="1" value={spForm.minDurationMin} onChange={e => setSpForm({ ...spForm, minDurationMin: e.target.value })} className="input" />
          </Field>
          <Field label="Cooldown (menit)" required span={1} error={spErr.cooldownMin} hint="Spike selesai setelah di bawah batas selama ini">
            <input type="number" min="1" value={spForm.cooldownMin} onChange={e => setSpForm({ ...spForm, cooldownMin: e.target.value })} className="input" />
          </Field>
        </div>
        <Field label="Bila diliput lebih dari satu kamera" hint="Ambil terbesar untuk kamera yang tumpang tindih; jumlahkan bila tiap kamera meliput lajur berbeda">
          <select value={spForm.aggregation} onChange={e => setSpForm({ ...spForm, aggregation: e.target.value })} className="select">
            {Object.entries(SP_AGGREGATION).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        {Number(spForm.queueThreshold) > 0 && Number(spForm.minDurationMin) > 0 && (
          <InlineNotice tone="info">
            Pratinjau: spike tercatat bila antrean <b>lebih dari {spForm.queueThreshold} orang selama ≥ {spForm.minDurationMin} menit</b>
            {Number(spForm.cooldownMin) > 0 && <>, dan dianggap selesai setelah kembali di bawah batas selama {spForm.cooldownMin} menit</>}.
          </InlineNotice>
        )}
      </Modal>

      <ConfirmDialog open={!!confirm} danger title={confirm?.kind === 'zone' ? 'Hapus zona?' : 'Hapus service point?'}
        body={confirm?.kind === 'zone' ? 'Zona dan pemetaan channel terkait akan dihapus. Data historis tidak terpengaruh.' : 'Service point ini akan dihapus dari daftar. Data historis tidak terpengaruh.'}
        confirmLabel="Hapus" onCancel={() => setConfirm(null)} onConfirm={runConfirm}/>
      {node}
    </EsthinkPage>
  )
}
