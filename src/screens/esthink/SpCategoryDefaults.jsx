// ============================================================================
// Default per Kategori Service Point — diinput Org Admin client
// (keputusan PO 18 Nov 2026). SP berstatus "Default kategori" mewarisi nilai
// di sini; SP yang di-override tidak ikut berubah.
// ============================================================================
import { useState } from 'react'
import { Pencil, CheckCircle2 } from 'lucide-react'
import { SectionCard, Field, Modal, InlineNotice } from './_shared'
import { SERVICE_POINT_CATEGORIES, SP_LABEL } from '../../lib/esthinkData'
import { useSpTemplates, useSpConfigs, saveTemplate, confirmTemplates, templateUsage, fmtSla } from '../../lib/spConfig'

// Satu baris per kategori; kategori yang dipakai kedua domain (mis. Pickup)
// berbagi satu default.
const ROWS = [...new Set([...SERVICE_POINT_CATEGORIES.retail, ...SERVICE_POINT_CATEGORIES.fnb])].map(c => ({
  cat: c,
  domain: [SERVICE_POINT_CATEGORIES.retail.includes(c) && 'Retail', SERVICE_POINT_CATEGORIES.fnb.includes(c) && 'F&B'].filter(Boolean).join(' & '),
}))
const MONO = { fontFamily: 'var(--font-mono)', fontSize: 12 }

export default function SpCategoryDefaults({ show }) {
  const tpl = useSpTemplates()
  useSpConfigs() // re-render saat jumlah pemakai berubah
  const [edit, setEdit] = useState(null) // { cat, form }
  const [err, setErr] = useState({})

  const open = cat => {
    const v = tpl.values[cat] || {}
    setErr({})
    setEdit({ cat, form: {
      queueThreshold: v.queueThreshold ?? '', slaMin: v.slaSec ? +(v.slaSec / 60).toFixed(2) : '',
      minDurationMin: v.minDurationMin ?? '', cooldownMin: v.cooldownMin ?? '',
    } })
  }
  const setF = p => setEdit(e => ({ ...e, form: { ...e.form, ...p } }))
  const save = () => {
    const f = edit.form, e = {}
    if (!(Number(f.queueThreshold) > 0)) e.queueThreshold = 'Wajib diisi, minimal 1 orang'
    if (!(Number(f.slaMin) > 0)) e.slaMin = 'Wajib diisi, lebih dari 0 menit'
    if (!(Number(f.minDurationMin) > 0)) e.minDurationMin = 'Wajib diisi, minimal 1 menit'
    if (!(Number(f.cooldownMin) > 0)) e.cooldownMin = 'Wajib diisi, minimal 1 menit'
    setErr(e)
    if (Object.keys(e).length) return
    saveTemplate(edit.cat, {
      queueThreshold: Number(f.queueThreshold), slaSec: Math.round(Number(f.slaMin) * 60),
      minDurationMin: Number(f.minDurationMin), cooldownMin: Number(f.cooldownMin),
    })
    const u = templateUsage(edit.cat)
    show?.(`Default ${SP_LABEL[edit.cat]} tersimpan — berlaku untuk ${u.inherit} service point yang memakai default`)
    setEdit(null)
  }
  const usage = edit ? templateUsage(edit.cat) : null

  return (
    <>
      <SectionCard title="Default per Kategori"
        sub="diisi Org Admin sesuai SOP layanan · service point berstatus Default kategori mewarisi nilai ini"
        actions={!tpl.confirmed && (
          <button className="btn-sm" onClick={() => { confirmTemplates(); show?.('Default per kategori dikonfirmasi') }}>
            <CheckCircle2 size={12}/> Konfirmasi default
          </button>
        )}
        pad={false} style={{ marginBottom: 16 }}>
        {!tpl.confirmed && (
          <div style={{ padding: '10px 16px 0' }}>
            <InlineNotice tone="warn">
              <b>Angka contoh — belum dikonfirmasi.</b> Sesuaikan dengan SOP layanan, lalu tekan Konfirmasi default.
              Batas antrean awal ≈ target tunggu ÷ lama melayani satu pelanggan (mis. 3 menit ÷ 30 detik ≈ 6 orang).
            </InlineNotice>
          </div>
        )}
        <div style={{ overflowX: 'auto' }}>
          <table className="table dtable">
            <thead><tr>
              <th>Kategori</th><th>Domain</th><th>Batas Antrean</th><th>Target Tunggu</th>
              <th>Durasi Min.</th><th>Cooldown</th><th>Dipakai</th><th>Aksi</th>
            </tr></thead>
            <tbody>
              {ROWS.map(({ cat, domain }) => {
                const v = tpl.values[cat] || {}
                const u = templateUsage(cat)
                return (
                  <tr key={cat}>
                    <td style={{ fontWeight: 500, color: 'var(--text-100)', fontSize: 12.5 }}>{SP_LABEL[cat] || cat}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-300)' }}>{domain}</td>
                    <td style={MONO}>&gt; {v.queueThreshold} org</td>
                    <td style={MONO}>{fmtSla(v.slaSec)}</td>
                    <td style={{ ...MONO, color: 'var(--text-300)' }}>{v.minDurationMin} mnt</td>
                    <td style={{ ...MONO, color: 'var(--text-300)' }}>{v.cooldownMin} mnt</td>
                    <td style={{ fontSize: 11.5, color: 'var(--text-300)' }}>
                      {u.inherit + u.custom === 0 ? '—' : <>{u.inherit} default{u.custom > 0 && <> · {u.custom} khusus</>}</>}
                    </td>
                    <td><button className="btn-sm-ghost" onClick={() => open(cat)} aria-label={`Ubah default ${SP_LABEL[cat]}`}><Pencil size={12}/> Ubah</button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Modal open={!!edit} onClose={() => setEdit(null)} width={560}
        title={`Ubah Default — ${edit ? SP_LABEL[edit.cat] : ''}`} sub="Default per kategori · Org Admin"
        footer={<><button className="btn-sm-outline" onClick={() => setEdit(null)}>Batal</button><button className="btn-sm" onClick={save}>Simpan</button></>}>
        {edit && (
          <>
            <div className="g2">
              <Field label="Batas antrean (orang)" required span={1} error={err.queueThreshold} hint="Lebih dari angka ini = melewati batas">
                <input type="number" min="1" value={edit.form.queueThreshold} onChange={e => setF({ queueThreshold: e.target.value })} className="input" />
              </Field>
              <Field label="Target waktu tunggu (menit)" required span={1} error={err.slaMin} hint="Dari SOP layanan client">
                <input type="number" min="0.5" step="0.5" value={edit.form.slaMin} onChange={e => setF({ slaMin: e.target.value })} className="input" />
              </Field>
              <Field label="Durasi minimum (menit)" required span={1} error={err.minDurationMin} hint="Lonjakan lebih singkat diabaikan">
                <input type="number" min="1" value={edit.form.minDurationMin} onChange={e => setF({ minDurationMin: e.target.value })} className="input" />
              </Field>
              <Field label="Cooldown (menit)" required span={1} error={err.cooldownMin} hint="Spike selesai setelah di bawah batas selama ini">
                <input type="number" min="1" value={edit.form.cooldownMin} onChange={e => setF({ cooldownMin: e.target.value })} className="input" />
              </Field>
            </div>
            <InlineNotice tone="info">
              Perubahan berlaku untuk <b>{usage.inherit} service point</b> yang memakai default kategori ini
              {usage.custom > 0 && <>; <b>{usage.custom} service point dengan nilai khusus tidak berubah</b></>}.
              Berlaku pada evaluasi berikutnya, data historis tidak dihitung ulang, dan tercatat di Audit Log.
            </InlineNotice>
          </>
        )}
      </Modal>
    </>
  )
}
