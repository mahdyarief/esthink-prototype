import SearchSelect from '../components/SearchSelect'
import DocUpload from '../components/DocUpload'
import { useState, useEffect } from 'react'
import { FileSignature, Plus, Trash2 } from 'lucide-react'
import { INPUT, SELECT, Field, Modal, SourceNote, rp } from '../components/HcUi'
import { Contracts, contractStatus, vendorSla, WorkOrders, daysUntil, today, nextCode, bldThreshold } from '../lib/bldOps'
import { loadBldSystems, assetName } from '../lib/bldSystems'

// ── Building · Kontrak & Vendor ──────────────────────────────────────────────
// Halaman tersendiri (sebelumnya bagian Maintenance & Work Order). Kontrak servis,
// SLA respons, dan garansi diisi admin gedung; sambungan ke ERP menyusul.
// Capaian SLA TIDAK diketik: dihitung dari Work Order yang dikerjakan vendor itu.
const SCOPES = ['HVAC', 'Elevator/Escalator', 'Fire & Life Safety', 'Security & CCTV', 'Plumbing', 'Kelistrikan/Genset']
const EMPTY = { vendor:'', scope:'HVAC', systems:'', slaRespHrs:'4', start:'', end:'', warranty:'', valueYr:'', source:'Input manual', files:[] }

export default function BldContracts({ tenantId, onNavigate }) {
  const [cons, setCons] = useState([])
  const [wos, setWos] = useState([])
  const [form, setForm] = useState(null)
  const [confirm, setConfirm] = useState(null)
  useEffect(() => { setCons(Contracts.load(tenantId)); setWos(WorkOrders.load(tenantId)) }, [tenantId])
  const assets = loadBldSystems(tenantId)
  const setF = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const save = () => { setCons(Contracts.add(tenantId, { ...form, code: nextCode(cons, 'KTR-B'), slaRespHrs:Number(form.slaRespHrs) || 0, valueYr:Number(form.valueYr) || 0 })); setForm(null) }

  const st = (c) => contractStatus(c, tenantId)[0]
  const slas = cons.map(c => vendorSla(c, wos)).filter(v => v != null)
  const avgSla = slas.length ? Math.round(slas.reduce((a, v) => a + v, 0) / slas.length) : null

  return (
    <div>
      <div className="page-hdr" style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
        <div>
          <h1 className="page-title">Building · Kontrak & Vendor</h1>
          <div className="page-sub">Kontrak servis, SLA respons, garansi, dan capaian SLA tiap vendor</div>
        </div>
        <button className="btn btn-sm-primary" onClick={() => setForm({ ...EMPTY, start: today() })}><Plus size={13}/> Tambah Kontrak</button>
      </div>

      <div className="g4 mb-4">
        {[
          { l:'Kontrak Aktif', v:cons.filter(c => st(c) === 'Aktif').length, c:'var(--up)' },
          { l:'Segera Berakhir', v:cons.filter(c => st(c) === 'Segera berakhir').length, c:'var(--warn)' },
          { l:'Berakhir', v:cons.filter(c => st(c) === 'Berakhir').length, c:'var(--down)' },
          { l:'Capaian SLA Rata-rata', v: avgSla == null ? 'N/A' : `${avgSla}%`, c:'var(--cyan)' },
        ].map(k => (
          <div key={k.l} className="kpi">
            <div className="kpi-label">{k.l}</div>
            <div className="kpi-value" style={{ color:k.c }}>{k.v}</div>
            <FileSignature size={40} className="kpi-icon"/>
          </div>
        ))}
      </div>

      <div className="card p-[15px] gap-0" style={{ padding:0, overflow:'hidden' }}>
        <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border-dim)', display:'flex', alignItems:'center' }}>
          <span className="sect-lbl">Kontrak Servis, SLA & Garansi</span>
          <button className="btn btn-sm-outline" style={{ marginLeft:'auto' }} onClick={() => onNavigate?.('ticket-all', { module: 'Building' })}>Buka Ticketing</button>
        </div>
        <div style={{ overflowX:'auto' }}>
          <div className="table-container"><table className="table dtable">
            <thead><tr><th>Kode</th><th>Vendor</th><th>Lingkup</th><th>Aset tercakup</th><th style={{ textAlign:'right' }}>SLA respons</th><th>Capaian SLA</th><th>Periode</th><th>Status</th><th>Garansi s/d</th><th style={{ textAlign:'right' }}>Nilai/thn</th><th>Sumber</th><th></th></tr></thead>
            <tbody>
              {cons.length === 0 && <tr><td colSpan={12} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12 }}>Belum ada kontrak</td></tr>}
              {cons.map(c => {
                const [sl, sc] = contractStatus(c, tenantId), ach = vendorSla(c, wos), wd = daysUntil(c.warranty)
                return (
                  <tr key={c.id}>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--text-300)' }}>{c.code}</td>
                    <td style={{ fontSize:12, color:'var(--text-100)', fontWeight:500 }}>{c.vendor}</td>
                    <td><span className="tag" style={{ fontSize:9.5 }}>{c.scope}</span></td>
                    <td style={{ fontSize:10.5, fontFamily:'var(--font-mono)', color:'var(--text-300)', maxWidth:180 }}>{c.systems || '—'}</td>
                    <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11 }}>{c.slaRespHrs} jam</td>
                    <td style={{ fontFamily:'var(--font-mono)', fontSize:11, color: ach == null ? 'var(--text-300)' : ach >= 90 ? 'var(--up)' : 'var(--down)' }}>{ach == null ? 'Belum ada WO' : `${ach}%`}</td>
                    <td style={{ fontSize:10.5, fontFamily:'var(--font-mono)', color:'var(--text-300)', whiteSpace:'nowrap' }}>{c.start} → {c.end}</td>
                    <td><span className={`badge ${sc}`} style={{ fontSize:9 }}>{sl}</span></td>
                    <td style={{ fontSize:10.5, fontFamily:'var(--font-mono)', color: wd != null && wd < 0 ? 'var(--down)' : 'var(--text-300)' }}>{c.warranty || '—'}{wd != null && wd < 0 ? ' (lewat)' : ''}</td>
                    <td style={{ textAlign:'right', fontFamily:'var(--font-mono)', fontSize:11 }}>{rp(c.valueYr)}</td>
                    <td style={{ fontSize:10.5, color:'var(--text-300)' }}>{c.source}</td>
                    <td><button className="btn btn-sm-ghost" aria-label={`Hapus ${c.code}`} onClick={() => setConfirm(c)} style={{ padding:'3px 8px', color:'var(--down)' }}><Trash2 size={12}/></button></td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
        <div style={{ padding:'0 16px 12px' }}><SourceNote>kontrak diisi admin gedung; ERP atau sistem kontrak tetap sumber resmi bila nanti tersambung. Capaian SLA = bagian Work Order vendor itu yang direspons dalam batas SLA. Kontrak ditandai segera berakhir bila sisa ≤ {bldThreshold(tenantId, 'contractWarn')} hari.</SourceNote></div>
      </div>

      {form && (
        <Modal title="Tambah Kontrak Vendor" onClose={() => setForm(null)} onSave={save} canSave={!!form.vendor.trim() && !!form.end} width={600}>
          <Field label="Vendor"><input className="input" value={form.vendor} onChange={e => setF('vendor', e.target.value)}/></Field>
          <Field label="Lingkup"><SearchSelect ariaLabel="Lingkup" value={form.scope} onChange={v => setF('scope', v)} options={SCOPES.map(t => ({ value:t, label:t }))}/></Field>
          <div style={{ gridColumn:'1 / -1' }}>
            <div style={{ fontSize:12, color:'var(--text-300)', marginBottom:6 }}>Aset tercakup (dari Asset Registry)</div>
            <SearchSelect multi ariaLabel="Aset tercakup" placeholder="— cari dan pilih aset —" emptyText="Tidak ada aset yang cocok"
              value={form.systems.split(',').map(x => x.trim()).filter(Boolean)}
              onChange={list => setF('systems', list.join(', '))}
              options={assets.map(a => ({ value:a.code, label:`${a.code} · ${assetName(a)}` }))}/>
          </div>
          <Field label="SLA respons (jam)"><input className="input" type="number" value={form.slaRespHrs} onChange={e => setF('slaRespHrs', e.target.value)}/></Field>
          <Field label="Nilai kontrak/tahun (Rp)"><input className="input" type="number" value={form.valueYr} onChange={e => setF('valueYr', e.target.value)}/></Field>
          <Field label="Mulai"><input className="input" type="date" value={form.start} onChange={e => setF('start', e.target.value)}/></Field>
          <Field label="Berakhir"><input className="input" type="date" value={form.end} onChange={e => setF('end', e.target.value)}/></Field>
          <Field label="Dokumen kontrak servis (riwayat versi)" wide><DocUpload value={form.files || []} onChange={v => setF('files', v)} ariaLabel="Unggah kontrak"/></Field>
          <Field label="Garansi s/d (opsional)"><input className="input" type="date" value={form.warranty} onChange={e => setF('warranty', e.target.value)}/></Field>
          <Field label="Sumber"><SearchSelect ariaLabel="Sumber kontrak" value={form.source} onChange={v => setF('source', v)} options={['Input manual', 'ERP'].map(t => ({ value:t, label:t }))}/></Field>
        </Modal>
      )}
      {confirm && (
        <Modal title={`Hapus kontrak ${confirm.code}?`} saveLabel="Hapus" onClose={() => setConfirm(null)} onSave={() => { setCons(Contracts.remove(tenantId, confirm.id)); setConfirm(null) }} width={420}>
          <div style={{ gridColumn:'1 / -1', fontSize:12, color:'var(--text-200)', lineHeight:1.6 }}>Kontrak {confirm.vendor} dihapus. Work Order yang sudah ada tidak berubah, tetapi capaian SLA vendor ini tidak lagi dihitung.</div>
        </Modal>
      )}
    </div>
  )
}
