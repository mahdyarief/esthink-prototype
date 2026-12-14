import { useState } from 'react'
import { Plus, Pencil, Ban, CheckCircle2, Building2, HeartPulse, Factory } from 'lucide-react'
import { SectionCard, KpiCard, Modal, Field, ConfirmDialog, useToast, EmptyState, InlineNotice, SearchInput } from './_shared'
import { loadSites, saveSites, siteQuota, siteCohort } from '../../lib/esthinkSites'

// Pendaftaran site untuk Domain Pack selain Retail & F&B: rumah sakit/klinik
// (Healthcare), plant (Manufacturing), dan gedung (Building). Ditanam di tab
// "Site & Domain Pack"; outlet Retail & F&B tetap memakai daftar outlet yang ada.
const TIMEZONES = ['WIB', 'WITA', 'WIT']
const STATUS_META = { active: ['badge-up', 'Active'], locked: ['badge-warn', '🔒 Locked'], setup: ['badge-info', 'Setup'] }
const ICON = { hc: HeartPulse, mfg: Factory, bld: Building2 }
const nf = new Intl.NumberFormat('id-ID')
const blank = pack => ({ name: '', code: '', type: pack.types[0], city: '', tz: 'WIB', hours: '', capacity: '' })

export default function DomainSites({ pack, onNavigate, onChanged }) {
  const [all, setAll] = useState(loadSites)
  const [q, setQ] = useState('')
  const [modal, setModal] = useState(null)     // { mode:'create'|'edit', id? }
  const [form, setForm] = useState(() => blank(pack))
  const [errors, setErrors] = useState({})
  const [confirm, setConfirm] = useState(null) // { kind:'deactivate'|'activate', site }
  const { show, node } = useToast()

  const sites = all.filter(s => s.pack === pack.key)
  const quota = siteQuota(pack, all)
  const filtered = sites.filter(s => !q || `${s.code} ${s.name} ${s.type} ${s.city}`.toLowerCase().includes(q.toLowerCase()))
  const commit = list => { setAll(saveSites(list)); onChanged?.() }
  const Icon = ICON[pack.key] || Building2
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const openCreate = () => { setForm(blank(pack)); setErrors({}); setModal({ mode: 'create' }) }
  const openEdit = s => { setForm({ name: s.name, code: s.code, type: s.type, city: s.city, tz: s.tz, hours: s.hours, capacity: String(s.capacity ?? '') }); setErrors({}); setModal({ mode: 'edit', id: s.id }) }
  const save = () => {
    const e = {}
    if (!form.name.trim()) e.name = 'Wajib diisi'
    if (!form.code.trim()) e.code = 'Wajib diisi'
    else if (all.some(s => s.code === form.code.trim() && s.id !== modal.id)) e.code = 'Kode sudah dipakai'
    if (!form.city.trim()) e.city = 'Wajib diisi'
    if (!form.hours.trim()) e.hours = 'Wajib diisi'
    if (form.capacity === '' || Number(form.capacity) < 0 || Number.isNaN(Number(form.capacity))) e.capacity = 'Isi angka 0 atau lebih'
    setErrors(e); if (Object.keys(e).length) return
    const rec = { name: form.name.trim(), code: form.code.trim(), type: form.type, city: form.city.trim(), tz: form.tz, hours: form.hours.trim(), capacity: Number(form.capacity) }
    if (modal.mode === 'create') {
      const src = sites.filter(s => s.status !== 'locked').length < quota.free ? 'Gratis' : 'Add-on'
      commit([...all, { id: `site-${Date.now().toString(36)}`, pack: pack.key, status: 'setup', quotaSource: src, ...rec }])
      show(`${rec.name} didaftarkan dengan status Setup`)
    } else {
      commit(all.map(s => s.id === modal.id ? { ...s, ...rec } : s)); show('Perubahan disimpan')
    }
    setModal(null)
  }
  const runConfirm = () => {
    const { kind, site } = confirm
    commit(all.map(s => s.id === site.id ? { ...s, status: kind === 'activate' ? 'active' : 'locked' } : s))
    show(kind === 'activate' ? `${site.name} diaktifkan` : `${site.name} dinonaktifkan (locked)`)
    setConfirm(null)
  }
  const activateBlocked = confirm?.kind === 'activate' && confirm.site.status === 'locked' && quota.full

  return (
    <>
      <div className="g4 mb-4">
        <KpiCard label={`Total ${pack.site}`} value={String(sites.length)} tone="cyan" icon={Icon}/>
        <KpiCard label="Aktif" value={String(sites.filter(s => s.status === 'active').length)} tone="up"/>
        <KpiCard label="Setup / Locked" value={`${sites.filter(s => s.status === 'setup').length} / ${sites.filter(s => s.status === 'locked').length}`} tone="warn" sub="Setup = belum diaktifkan"/>
        <KpiCard label="Kuota Terpakai" value={`${quota.used}/${quota.total}`} tone={quota.full ? 'down' : 'cyan'}
          sub={quota.full
            ? <span style={{ color: 'var(--down)' }}>Penuh — perlu Add-on License</span>
            : <span style={{ color: 'var(--text-300)' }}>{quota.free} gratis Module License + {quota.addon} add-on</span>}/>
      </div>

      <SectionCard title={`Daftar ${pack.site}`} sub={`${filtered.length} dari ${sites.length} ${pack.plural} · Domain Pack ${pack.name}`} pad={false}
        actions={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <SearchInput value={q} onChange={setQ} placeholder={`Cari nama/kode ${pack.plural}…`} width={250}/>
            <button className="btn-sm" onClick={openCreate}><Plus size={13}/> Tambah {pack.site}</button>
          </div>
        }>
        {filtered.length === 0 ? (
          <EmptyState icon={Icon} title={sites.length ? 'Tidak ada yang cocok' : `Belum ada ${pack.plural}`} hint={sites.length ? 'Ubah kata pencarian.' : `Daftarkan ${pack.plural} pertama untuk Domain Pack ${pack.name}.`}/>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table dtable">
              <thead><tr><th>Kode</th><th>Nama</th><th>Jenis</th><th>Kota</th><th>Cohort</th><th>Jam operasional</th><th style={{ textAlign: 'right' }}>{pack.capLabel}</th><th>Sumber kuota</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {filtered.map(s => (
                  <tr key={s.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-300)', whiteSpace: 'nowrap' }}>{s.code}</td>
                    <td style={{ fontWeight: 600, color: 'var(--text-100)' }}>{s.name}</td>
                    <td style={{ fontSize: 12 }}>{s.type}</td>
                    <td style={{ fontSize: 12 }}>{s.city}</td>
                    <td style={{ fontSize: 11.5, color: 'var(--text-300)' }}>{siteCohort(s)}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, whiteSpace: 'nowrap' }}>{s.hours} <span style={{ color: 'var(--text-300)' }}>{s.tz}</span></td>
                    <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 12, whiteSpace: 'nowrap' }}>{s.capacity ? `${nf.format(s.capacity)} ${pack.capUnit}` : '—'}</td>
                    <td style={{ fontSize: 12 }}>{s.quotaSource}</td>
                    <td><span className={`badge ${STATUS_META[s.status]?.[0] || 'badge-info'}`}>{STATUS_META[s.status]?.[1] || s.status}</span></td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn-sm-ghost" title="Edit" aria-label={`Edit ${s.name}`} onClick={() => openEdit(s)} style={{ padding: 6 }}><Pencil size={14}/></button>
                      {s.status === 'active'
                        ? <button className="btn-sm-ghost" title="Nonaktifkan" aria-label={`Nonaktifkan ${s.name}`} onClick={() => setConfirm({ kind: 'deactivate', site: s })} style={{ padding: 6, color: 'var(--down)' }}><Ban size={14}/></button>
                        : <button className="btn-sm-ghost" title="Aktifkan" aria-label={`Aktifkan ${s.name}`} onClick={() => setConfirm({ kind: 'activate', site: s })} style={{ padding: 6, color: 'var(--up)' }}><CheckCircle2 size={14}/></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
      <div style={{ marginTop: 12 }}>
        <InlineNotice tone="info">Setelah {pack.plural} didaftarkan, {pack.next}. Cohort benchmark mengikuti jenisnya, dan kuota mengikuti Module License {pack.name} (tidak bisa dipindah dari Domain Pack lain).</InlineNotice>
      </div>

      <Modal open={!!modal} onClose={() => setModal(null)} width={640}
        title={modal?.mode === 'create' ? `Tambah ${pack.site}` : `Edit ${pack.site}`}
        sub={modal?.mode === 'create' ? `Domain Pack ${pack.name} · dimulai dengan status Setup` : form.code}
        footer={<>
          <button className="btn-sm-outline" onClick={() => setModal(null)}>Batal</button>
          <button className="btn-sm" disabled={modal?.mode === 'create' && quota.full} onClick={save}>Simpan</button>
        </>}>
        {modal?.mode === 'create' && quota.full && (
          <div style={{ marginBottom: 16 }}>
            <InlineNotice tone="down">
              Kuota {pack.plural} penuh ({quota.used}/{quota.total}). Tambah Add-on License {pack.name} untuk mendaftarkan yang baru.{' '}
              <button className="btn-sm-ghost" style={{ padding: '2px 6px', color: 'var(--down)', textDecoration: 'underline' }}
                onClick={() => { setModal(null); onNavigate?.('esthink-license') }}>Kelola Lisensi</button>
            </InlineNotice>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
          <Field label={`Nama ${pack.site}`} required error={errors.name} span={1}><input value={form.name} onChange={e => setF('name', e.target.value)} className="input" /></Field>
          <Field label="Kode" required error={errors.code} span={1} hint={`otomatis huruf kapital · cth. ${pack.prefix}-XXX`}><input value={form.code} onChange={e => setF('code', e.target.value.toUpperCase())} className="input" /></Field>
          <Field label="Jenis" span={1} hint="menentukan cohort benchmark"><select value={form.type} onChange={e => setF('type', e.target.value)} className="select">{pack.types.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Kota" required error={errors.city} span={1}><input value={form.city} onChange={e => setF('city', e.target.value)} className="input" /></Field>
          <Field label="Jam operasional" required error={errors.hours} span={1} hint="cth. 24 jam, 07:00–21:00, 3 shift"><input value={form.hours} onChange={e => setF('hours', e.target.value)} className="input" /></Field>
          <Field label="Zona waktu" span={1}><select value={form.tz} onChange={e => setF('tz', e.target.value)} className="select">{TIMEZONES.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label={`${pack.capLabel} (${pack.capUnit})`} required error={errors.capacity} span={1} hint={pack.capHint}><input type="number" min="0" value={form.capacity} onChange={e => setF('capacity', e.target.value)} className="input" /></Field>
        </div>
      </Modal>

      <ConfirmDialog open={!!confirm}
        title={confirm?.kind === 'activate' ? `Aktifkan ${confirm?.site.name}?` : `Nonaktifkan ${confirm?.site.name}?`}
        confirmLabel={confirm?.kind === 'activate' ? 'Aktifkan' : 'Nonaktifkan'} danger={confirm?.kind === 'deactivate'} confirmDisabled={activateBlocked}
        body={confirm && (confirm.kind === 'activate'
          ? (activateBlocked
            ? <InlineNotice tone="down">Kuota {pack.plural} penuh ({quota.used}/{quota.total}). Tambah Add-on License {pack.name} sebelum mengaktifkan kembali.</InlineNotice>
            : <>KPI {pack.name} untuk <b>{confirm.site.name}</b> mulai dihitung setelah sumber datanya tersambung.</>)
          : <>Data <b>{confirm.site.name}</b> tetap tersimpan, tetapi dashboard dan alert-nya berhenti diperbarui, dan kuotanya dilepas.</>)}
        onCancel={() => setConfirm(null)} onConfirm={runConfirm}/>
      {node}
    </>
  )
}
