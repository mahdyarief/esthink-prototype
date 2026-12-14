import { useMemo, useState } from 'react'
import { Plus, Link2, ShieldCheck, Sigma, Upload, Table2, Trash2 } from 'lucide-react'
import { EsthinkPage, SectionCard, Modal, Field, InlineNotice, useToast } from '../_shared'
import { StepBar, Pill, KIND_ICON } from './_ui'
import { useStudio } from './biStore'
import { BI_TABLES, BI_DIMS, BI_RELATIONS, runQuery, fmtValue, uid, fieldsOf } from '../../../lib/biStudio'

// Langkah 2: Model Data — menyatukan tabel dari berbagai sumber menjadi satu model.
export default function BiModel({ onNavigate }) {
  const [st, update] = useStudio()
  const [dsId, setDsId] = useState(st.datasets[0].id)
  const ds = st.datasets.find(d => d.id === dsId) || st.datasets[0]
  const [calcOpen, setCalcOpen] = useState(false)
  const { show, node } = useToast()
  const measureDefs = st.measures, calcDefs = st.calcs
  const F = useMemo(() => fieldsOf(ds, measureDefs, calcDefs), [ds, measureDefs, calcDefs])
  const rg = ds.range || { from: '2026-11-01', to: '2026-11-25' }
  const rgLabel = rg.from.slice(0, 7) === rg.to.slice(0, 7) ? '1–25 Nov' : 'Jun–Nov'
  const retail = ds.id === 'ds-kinerja'
  const siteLabel = BI_DIMS.find(d => d.id === ds.siteDim)?.label || 'Site'
  const total = id => runQuery({ measures: [id], from: rg.from, to: rg.to, measureDefs, calcDefs }).rows[0]?.[id]
  const publish = () => { update(s => ({ ...s, datasets: s.datasets.map(d => d.id === ds.id ? { ...d, version: d.version + 1, status: 'Terbit', updated: '25 Nov 2026' } : d) })); show(`Model "${ds.name}" v${ds.version + 1} terbit · semua dashboard yang memakainya ikut diperbarui`) }
  const removeCalc = id => update(s => ({ ...s, calcs: s.calcs.filter(c => c.id !== id) }))
  const srcName = id => st.sources.find(s => s.id === id)?.name || id

  return (
    <EsthinkPage title={`Model Data · ${ds.name}`} domain="Analytics Studio · Langkah 2"
      subtitle="Satukan tabel dari berbagai sumber: tentukan peran field, relasi, ukuran hitung, dan siapa boleh melihat baris mana."
      actions={<>
        <select aria-label="Model data" value={ds.id} onChange={e => setDsId(e.target.value)} className="select" style={{ width: 'auto', minWidth: 230, padding: '5px 8px' }}>
          {st.datasets.map(d => <option key={d.id} value={d.id}>{d.domain ? `${d.domain} · ` : ''}{d.name}</option>)}
        </select>
        <Pill tone="ok">{ds.status} · v{ds.version}</Pill>
        <button className="btn-sm" onClick={publish}><Upload size={13}/> Terbitkan versi baru</button>
      </>}>
      <StepBar current={2} onNavigate={onNavigate}/>

      <SectionCard title="Tabel dalam model" sub={`${ds.tables.length} tabel dari ${new Set(ds.tables.map(t => BI_TABLES[t].source)).size} sumber`} style={{ marginBottom: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
          {ds.tables.map(t => {
            const tb = BI_TABLES[t]
            return (
              <div key={t} className="card px-[10px] py-[10px]" style={{ borderTop: `3px solid ${tb.kind === 'dimensi' ? '#10B981' : '#6366F1'}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                  <b style={{ fontSize: 12.5 }}><Table2 size={12}/> {tb.label}</b><Pill tone={tb.kind === 'dimensi' ? 'ok' : 'info'}>{tb.kind}</Pill>
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-300)', margin: '3px 0 6px' }}>{srcName(tb.source)} · {tb.name} · {tb.rows.length.toLocaleString('id-ID')} baris</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {tb.columns.map(c => { const I = KIND_ICON[c.type]; return <span key={c.name} style={{ fontSize: 10.5, background: 'var(--bg-overlay)', padding: '2px 6px', borderRadius: 4 }}><I size={10}/> {c.name}</span> })}
                </div>
              </div>
            )
          })}
        </div>
      </SectionCard>

      {!retail && (
        <SectionCard title="Relasi" sub={`Tabel di model ini terhubung lewat dimensi bersama: ${siteLabel} dan kalender.`} style={{ marginBottom: 16 }}>
          <div style={{ display: 'grid', gap: 6 }}>
            {ds.tables.map(t => { const shared = F.dims.filter(d => d.tables.includes(t) && d.tables.filter(x => ds.tables.includes(x)).length > 1); return (
              <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                <span className="card px-[10px] py-[6px]" style={{ flex: '0 0 300px' }}>{BI_TABLES[t].label}</span>
                <span style={{ fontSize: 11, color: 'var(--text-300)' }}><Link2 size={11}/> {shared.map(d => d.label).join(' · ') || 'berdiri sendiri'}</span>
              </div>) })}
          </div>
          <InlineNotice tone="info">Ukuran dari dua tabel hanya bisa dipecah menurut dimensi yang dimiliki keduanya. Tabel bulanan hanya bisa dipecah per Bulan, bukan per Tanggal.</InlineNotice>
        </SectionCard>
      )}
      {retail && <SectionCard title="Relasi" sub="Semua tabel fakta terhubung ke Master outlet lewat outlet_id, dan ke kalender lewat tanggal." style={{ marginBottom: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 14, alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: 6 }}>
            {BI_RELATIONS.map(r => (
              <div key={r.from} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                <span className="card px-[10px] py-[6px]" style={{ flex: 1 }}>{BI_TABLES[r.from].label}</span>
                <span style={{ fontSize: 10.5, color: 'var(--text-300)', whiteSpace: 'nowrap' }}><Link2 size={11}/> {r.key} · {r.card}</span>
              </div>
            ))}
          </div>
          <div style={{ width: 40, borderTop: '2px dashed var(--border-base)' }}/>
          <div className="card px-[12px] py-[12px]" style={{ borderTop: '3px solid #10B981' }}>
            <b style={{ fontSize: 12.5 }}>Master outlet</b>
            <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 4 }}>Memberi dimensi Outlet, Region, dan Format ke semua tabel fakta. Tanggal diturunkan menjadi Bulan dan Hari otomatis.</div>
            <div style={{ fontSize: 11, color: 'var(--text-300)', marginTop: 6 }}>Target penjualan bersifat bulanan, jadi hanya bisa dipecah per Bulan, bukan per Tanggal.</div>
          </div>
        </div>
      </SectionCard>}

      <div className="g2" style={{ alignItems: 'start', marginBottom: 16 }}>
        <SectionCard title="Dimensi" sub="Dipakai untuk mengelompokkan dan memfilter" pad={false}>
          <table className="table dtable">
            <thead><tr><th>Nama tampilan</th><th>Jenis</th><th>Tersedia di</th></tr></thead>
            <tbody>{F.dims.map(d => { const I = KIND_ICON[d.kind]; const mine = d.tables.filter(t => ds.tables.includes(t)); const facts = ds.tables.filter(t => BI_TABLES[t].kind !== 'dimensi'); return (
              <tr key={d.id}><td style={{ fontWeight: 600 }}><I size={12} style={{ color: d.kind === 'date' ? '#F59E0B' : '#10B981' }}/> {d.label}</td>
                <td>{d.kind === 'date' ? 'Tanggal' : 'Teks'}</td>
                <td style={{ fontSize: 11, color: 'var(--text-300)' }}>{mine.length >= facts.length ? 'Semua tabel fakta' : mine.map(t => BI_TABLES[t].label).join(', ')}</td></tr>) })}
            </tbody>
          </table>
        </SectionCard>
        <SectionCard title="Ukuran" sub="Angka yang dijumlahkan atau dirata-rata" pad={false}>
          <table className="table dtable">
            <thead><tr><th>Nama tampilan</th><th>Tabel · kolom</th><th>Agregasi</th><th style={{ textAlign: 'right' }}>{rgLabel}</th></tr></thead>
            <tbody>{F.measures.map(m => (
              <tr key={m.id}><td style={{ fontWeight: 600 }}><KIND_ICON.number size={12} style={{ color: '#0EA5E9' }}/> {m.label}</td>
                <td style={{ fontSize: 11, color: 'var(--text-300)' }}>{BI_TABLES[m.table].label} · {m.col}{m.filterZone ? ` (zona ${m.filterZone})` : ''}</td>
                <td><select value={m.agg} onChange={e => update(s => ({ ...s, measures: s.measures.map(x => x.id === m.id ? { ...x, agg: e.target.value } : x) }))} className="select" style={{ padding: '3px 6px', width: 'auto' }}>
                  {[['sum', 'Jumlah'], ['avg', 'Rata-rata'], ['max', 'Maks'], ['min', 'Min'], ['count', 'Hitung']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
                <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 12 }}>{fmtValue(total(m.id), m.fmt)}</td></tr>))}
            </tbody>
          </table>
        </SectionCard>
      </div>

      <SectionCard title="Ukuran hitung" sub="Rumus dihitung dari total setiap kelompok, bukan rata-rata dari rasio harian"
        actions={<button className="btn-sm-outline" onClick={() => setCalcOpen(true)}><Plus size={12}/> Ukuran hitung</button>} pad={false} style={{ marginBottom: 16 }}>
        <table className="table dtable">
          <thead><tr><th>Nama</th><th>Rumus</th><th>Format</th><th style={{ textAlign: 'right' }}>{rgLabel}</th><th/></tr></thead>
          <tbody>{F.calcs.map(c => (
            <tr key={c.id}><td style={{ fontWeight: 600 }}><Sigma size={12} style={{ color: '#8B5CF6' }}/> {c.label}</td>
              <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>{c.desc}</td><td>{{ pct: 'Persen', idr: 'Rupiah', int: 'Angka', dec: 'Desimal', min: 'Menit', hari: 'Hari', x: 'Kali (×)' }[c.fmt]}</td>
              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 12 }}>{fmtValue(total(c.id), c.fmt)}</td>
              <td>{!c.desc?.length || c.custom || (!['konversi', 'rpv', 'atv', 'energi_vs_pendapatan', 'kehadiran', 'capaian_target'].includes(c.id) && !/^(hc|mf|bd|fin)_/.test(c.id)) ?
                <button className="btn-sm-ghost" aria-label={`Hapus ${c.label}`} onClick={() => removeCalc(c.id)}><Trash2 size={12}/></button> : null}</td></tr>))}
          </tbody>
        </table>
      </SectionCard>

      <SectionCard title="Keamanan baris" sub="Berlaku di semua report, dashboard, ekspor, dan email terjadwal">
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <ShieldCheck size={20} style={{ color: 'var(--up)', flexShrink: 0 }}/>
          <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>
            {retail ? <>
              <b>Outlet mengikuti penugasan user.</b> Outlet Manager hanya melihat baris outlet yang ditugaskan kepadanya; Organization Admin dan Executive Viewer melihat semua outlet.
              Aturan ini memakai Master outlet, jadi otomatis berlaku untuk tabel dari ESOPT, HRIS, maupun Excel yang terhubung lewat outlet_id.
              <InlineNotice tone="warn">Tabel tanpa outlet_id tidak bisa dibatasi per outlet; tabel seperti itu hanya boleh dipakai di model yang dibagikan ke Organization Admin.</InlineNotice>
            </> : <>
              <b>{siteLabel} mengikuti penugasan user.</b> User hanya melihat baris {siteLabel.toLowerCase()} yang ditugaskan kepadanya; Organization Admin dan Executive Viewer melihat semuanya. Aturan yang sama berlaku di dashboard, ekspor, dan email terjadwal dari model ini.
              <InlineNotice tone="warn">Tabel tanpa kolom {siteLabel.toLowerCase()} ({ds.tables.filter(t => !BI_DIMS.find(d => d.id === ds.siteDim)?.tables.includes(t)).map(t => BI_TABLES[t].label).join(', ') || 'tidak ada'}) tidak bisa dibatasi per {siteLabel.toLowerCase()}; hanya untuk role yang boleh melihat semuanya.</InlineNotice>
            </>}
          </div>
        </div>
      </SectionCard>

      <CalcModal open={calcOpen} onClose={() => setCalcOpen(false)} options={[...F.measures, ...F.calcs]}
        onSave={c => { update(s => ({ ...s, calcs: [...s.calcs, c] })); setCalcOpen(false); show(`Ukuran "${c.label}" ditambahkan · langsung bisa dipakai di Report Builder`) }}/>
      {node}
    </EsthinkPage>
  )
}

export function CalcModal({ open, onClose, onSave, options }) {
  const [f, setF] = useState({ label: '', a: 'pendapatan', op: '/', b: 'kwh', scale: 1, fmt: 'idr' })
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const L = id => options.find(o => o.id === id)?.label
  const desc = `${L(f.a)} ${{ '/': '÷', '-': '−', '+': '+', '*': '×' }[f.op]} ${L(f.b)}${+f.scale !== 1 ? ` × ${f.scale}` : ''}`
  return (
    <Modal open={open} title="Ukuran hitung baru" sub="Gabungkan dua ukuran dengan satu operasi" onClose={onClose} width={560}
      footer={<button className="btn-sm" disabled={!f.label.trim()} onClick={() => onSave({ id: uid('calc'), ...f, scale: +f.scale, desc })}>Simpan</button>}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 1fr', gap: '0 10px' }}>
        <Field label="Nama" required span={3}><input value={f.label} onChange={e => set('label', e.target.value)} placeholder="mis. Pendapatan per kWh" className="input" /></Field>
        <Field label="Ukuran A" span={1}><select value={f.a} onChange={e => set('a', e.target.value)} className="select">{options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select></Field>
        <Field label="Operasi" span={1}><select value={f.op} onChange={e => set('op', e.target.value)} className="select">{['/', '-', '+', '*'].map(o => <option key={o}>{o}</option>)}</select></Field>
        <Field label="Ukuran B" span={1}><select value={f.b} onChange={e => set('b', e.target.value)} className="select">{options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select></Field>
        <Field label="Dikali" span={1} hint="100 untuk persen"><input type="number" value={f.scale} onChange={e => set('scale', e.target.value)} className="input" /></Field>
        <Field label="Format" span={2}><select value={f.fmt} onChange={e => set('fmt', e.target.value)} className="select">
          {[['idr', 'Rupiah'], ['pct', 'Persen'], ['int', 'Angka bulat'], ['dec', 'Desimal']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      </div>
      <div style={{ fontSize: 12, background: 'var(--bg-overlay)', padding: 10, borderRadius: 6, fontFamily: 'var(--font-mono)' }}>{f.label || 'Ukuran baru'} = {desc}</div>
    </Modal>
  )
}
