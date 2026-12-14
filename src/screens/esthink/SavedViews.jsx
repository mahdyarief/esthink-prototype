import { useState } from 'react'
import { Bookmark, ArrowRight, Trash2, Star } from 'lucide-react'
import {
  EsthinkPage, SectionCard, InlineNotice, Modal, ConfirmDialog, Field, Toggle, useToast, useMockLoad, TableSkeleton, EmptyState,
} from './_shared'

// Layar target — label ditampilkan, navId untuk cross-link "Buka".
const SCREENS = [
  { label:'Overview', nav:'esthink-overview' },
  { label:'Sales', nav:'esthink-sales' },
  { label:'Benchmark', nav:'esthink-benchmark' },
  { label:'Experience', nav:'esthink-experience' },
]
const SCHEDULES = ['Tidak dijadwalkan', 'Setiap hari 06:00', 'Setiap Senin 08:00', 'Setiap Jumat 09:00', 'Tanggal 1 · 09:00']
const screenNav = label => SCREENS.find(s => s.label === label)?.nav || 'esthink-overview'

const SEED_VIEWS = [
  { id:'SV-01', name:'Flagship — Minggu Ini', screen:'Overview', filters:'Outlet: Kelapa Gading Flagship · Period: Minggu ini', owner:'Budi Santoso', subscribed:true, schedule:'Setiap Senin 08:00' },
  { id:'SV-02', name:'F&B Cohort Benchmark', screen:'Benchmark', filters:'Cohort: F&B — Café · Compare: Baseline', owner:'Rahmat Hidayat', subscribed:false, schedule:'Tidak dijadwalkan' },
  { id:'SV-03', name:'CSAT Mingguan CX', screen:'Experience', filters:'Outlet: Semua F&B · Period: 7 hari terakhir', owner:'Maya Anggraini', subscribed:true, schedule:'Setiap Jumat 09:00' },
]
const emptyForm = { name:'', screen:'Overview', filters:'', subscribed:false, schedule:'Tidak dijadwalkan' }

export default function SavedViews({ onNavigate }) {
  const { loading, ready } = useMockLoad('ok')
  const [views, setViews] = useState(SEED_VIEWS)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)   // {id, name}
  const { show, node } = useToast()

  const openCreate = () => { setForm(emptyForm); setError(null); setModalOpen(true) }

  const saveView = () => {
    if (!form.name.trim()) { setError('Nama view wajib diisi.'); return }
    const row = { id:`SV-${String(views.length + 1).padStart(2, '0')}`, name:form.name.trim(), screen:form.screen,
      filters: form.filters.trim() || 'Tidak ada filter tambahan', owner:'Anda', subscribed:form.subscribed, schedule: form.subscribed ? form.schedule : 'Tidak dijadwalkan' }
    setViews(v => [row, ...v])
    setModalOpen(false)
    show(`View "${row.name}" tersimpan.`)
  }

  const toggleSub = id => setViews(vs => vs.map(v => {
    if (v.id !== id) return v
    const subscribed = !v.subscribed
    show(subscribed ? `Langganan email diaktifkan untuk "${v.name}".` : `Langganan email dinonaktifkan untuk "${v.name}".`)
    return { ...v, subscribed, schedule: subscribed ? (v.schedule === 'Tidak dijadwalkan' ? 'Setiap Senin 08:00' : v.schedule) : 'Tidak dijadwalkan' }
  }))

  const doDelete = () => {
    setViews(vs => vs.filter(v => v.id !== confirmDelete.id))
    show(`View "${confirmDelete.name}" dihapus.`)
    setConfirmDelete(null)
  }

  return (
    <EsthinkPage title="Saved Views & Langganan" subtitle="Simpan kombinasi filter dan jadwalkan laporan berulang"
      actions={<button className="btn-sm" onClick={openCreate}>+ Simpan View</button>}>

      <div style={{ marginBottom:16 }}>
        <InlineNotice tone="info">
          Fitur Should-have (FR-J07) — dapat ditunda dari MVP. Ditampilkan untuk kelengkapan.
        </InlineNotice>
      </div>

      <SectionCard title="Saved Views" sub={`${views.length} view tersimpan`} pad={false}>
        <table className="table dtable">
          <thead><tr><th>Nama</th><th>Layar</th><th>Filter</th><th>Owner</th><th>Langganan</th><th>Jadwal</th><th>Aksi</th></tr></thead>
          {loading && <TableSkeleton cols={7} rows={3}/>}
          {ready && (
            <tbody>
              {views.length === 0 && (
                <tr><td colSpan={7}>
                  <EmptyState icon={Bookmark} title="Belum ada saved view" hint="Simpan kombinasi filter yang sering dipakai agar dapat dibuka atau dilanggan ulang dengan cepat."
                    action={<button className="btn-sm" onClick={openCreate}>+ Simpan View</button>}/>
                </td></tr>
              )}
              {views.map(v => (
                <tr key={v.id}>
                  <td style={{ fontWeight:500, color:'var(--text-100)', fontSize:12.5 }}>{v.name}</td>
                  <td><span className="badge badge-unknown">{v.screen}</span></td>
                  <td style={{ fontSize:11.5, color:'var(--text-300)' }}>{v.filters}</td>
                  <td style={{ fontSize:12, color:'var(--text-200)' }}>{v.owner}</td>
                  <td onClick={e => e.stopPropagation()}><label style={{ display:'inline-flex', alignItems:'center', gap:8, cursor:'pointer' }}><input type="checkbox" role="switch" className="input" checked={v.subscribed} onChange={() => toggleSub(v.id)}/></label></td>
                  <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color: v.subscribed ? 'var(--text-200)' : 'var(--text-300)' }}>{v.schedule}</td>
                  <td>
                    <div style={{ display:'flex', gap:6 }}>
                      <button className="btn-sm-outline" onClick={() => onNavigate?.(screenNav(v.screen))}>Buka <ArrowRight size={11}/></button>
                      <button className="btn-sm-ghost" aria-label={`Hapus ${v.name}`} onClick={() => setConfirmDelete({ id:v.id, name:v.name })}><Trash2 size={13} style={{ color:'var(--down)' }}/></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </SectionCard>

      {/* Create modal */}
      <Modal open={modalOpen} title="Simpan View Baru" sub="Kombinasi filter saat ini dapat dibuka ulang atau dilanggan sebagai laporan berkala."
        onClose={() => setModalOpen(false)}
        footer={<>
          <button className="btn-sm-outline" onClick={() => setModalOpen(false)}>Batal</button>
          <button className="btn-sm" onClick={saveView}><Star size={12}/> Simpan</button>
        </>}>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 12px' }}>
          <Field label="Nama view" required span={2} error={error}>
            <input placeholder="cth. Flagship — Minggu Ini" value={form.name}
              onChange={e => { setForm(f => ({ ...f, name:e.target.value })); setError(null) }} className="input" />
          </Field>
          <Field label="Layar" span={1}>
            <select value={form.screen} onChange={e => setForm(f => ({ ...f, screen:e.target.value }))} className="select">
              {SCREENS.map(s => <option key={s.label} value={s.label}>{s.label}</option>)}
            </select>
          </Field>
          <Field label="Filter ringkas" span={1} hint="Deskripsi singkat kombinasi filter.">
            <input placeholder="cth. Outlet: Flagship · Period: Minggu ini" value={form.filters}
              onChange={e => setForm(f => ({ ...f, filters:e.target.value }))} className="input" />
          </Field>
        </div>
        <div style={{ marginTop:6, paddingTop:14, borderTop:'1px solid var(--border-dim)' }}>
          <Toggle checked={form.subscribed} onChange={v => setForm(f => ({ ...f, subscribed:v }))} label="Langganan email — kirim laporan berkala untuk view ini"/>
          {form.subscribed && (
            <div style={{ marginTop:12, maxWidth:260 }}>
              <Field label="Jadwal pengiriman" span={2}>
                <select value={form.schedule === 'Tidak dijadwalkan' ? 'Setiap Senin 08:00' : form.schedule}
                  onChange={e => setForm(f => ({ ...f, schedule:e.target.value }))} className="select">
                  {SCHEDULES.filter(s => s !== 'Tidak dijadwalkan').map(s => <option key={s}>{s}</option>)}
                </select>
              </Field>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog open={!!confirmDelete} danger title="Hapus saved view?"
        body={`View "${confirmDelete?.name}" akan dihapus permanen beserta jadwal langganannya. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus" onCancel={() => setConfirmDelete(null)} onConfirm={doDelete}/>
      {node}
    </EsthinkPage>
  )
}
