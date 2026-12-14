import { useMemo, useState } from 'react'
import { Sigma, BadgeCheck, Plus, Upload, Play, Trash2, Filter, Group, Calculator, Download, Database, Table2, Layers, LayoutDashboard, AlertTriangle } from 'lucide-react'
import { EsthinkPage, SectionCard, KpiCard, InlineNotice } from '../_shared'
import { BI_TABLES, BI_DIMS, BI_OUTLETS, runQuery, fmtValue, dimLabel, distinctValues, fieldsOf } from '../../../lib/biStudio'
import { useStudio, DEFAULT_RANGE } from './biStore'

// ESTHINK v3.0 · Analytics Studio — layar tambahan Epic S (Appendix B):
// Metric Builder, Data Preparation, Pipeline Monitor, Lineage Explorer, Explore.
// Governed self-service (ADR-39): metrik buatan pengguna berstatus Draft sampai disertifikasi Metric Owner;
// hanya metrik Certified yang boleh dipakai alert & report resmi.
// Data preparation hanya menghasilkan dataset di dalam tenant (ADR-40), tanpa write-back ke sumber.
const DOMAIN = 'Analytics Studio'
const mono = { fontFamily:'var(--font-mono)' }
const statusOf = (c) => c.status || 'Certified'
const versionOf = (c) => c.version || 1

// ── Metric Builder ──────────────────────────────────────────────────────────
export function StudioMetricBuilder() {
  const [st, update] = useStudio()
  const [draft, setDraft] = useState({ label:'', a:'pendapatan', op:'/', b:'pengunjung', scale:1, fmt:'idr' })
  const all = [...st.measures, ...st.calcs]
  const preview = useMemo(() => {
    if (!draft.a || !draft.b) return null
    const tmp = { id:'__preview', ...draft, scale:Number(draft.scale) || 1 }
    const { rows } = runQuery({ dims:[], measures:['__preview'], ...DEFAULT_RANGE, measureDefs:st.measures, calcDefs:[...st.calcs, tmp] })
    return rows[0]?.__preview ?? null
  }, [draft, st.measures, st.calcs])
  const problems = [!draft.label.trim() && 'Nama metrik wajib diisi', draft.a === draft.b && 'Ukuran A dan B sama', all.some(m => m.label.toLowerCase() === draft.label.trim().toLowerCase()) && 'Nama sudah dipakai', preview == null && 'Hasil tidak bisa dihitung (pembagi nol atau dimensi tidak cocok)'].filter(Boolean)
  const save = () => {
    const id = `m_${draft.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
    update(s => ({ ...s, calcs:[...s.calcs, { id, label:draft.label.trim(), a:draft.a, op:draft.op, b:draft.b, scale:Number(draft.scale) || 1, fmt:draft.fmt, desc:`${all.find(m => m.id === draft.a)?.label} ${draft.op} ${all.find(m => m.id === draft.b)?.label}${Number(draft.scale) !== 1 ? ` × ${draft.scale}` : ''}`, status:'Draft', version:1, owner:'Analyst' }] }))
    setDraft(d => ({ ...d, label:'' }))
  }
  const certify = (id) => update(s => ({ ...s, calcs:s.calcs.map(c => c.id === id ? { ...c, status:'Certified', version:versionOf(c) + (statusOf(c) === 'Certified' ? 1 : 0), certifiedBy:'Metric Owner' } : c) }))
  const toDraft = (id) => update(s => ({ ...s, calcs:s.calcs.map(c => c.id === id ? { ...c, status:'Draft' } : c) }))
  const remove = (id) => update(s => ({ ...s, calcs:s.calcs.filter(c => c.id !== id) }))
  return (
    <EsthinkPage title="Metric Builder" domain={DOMAIN} subtitle="Buat metrik turunan dari ukuran yang ter-govern, validasi hasilnya, lalu ajukan sertifikasi">
      <InlineNotice tone="info">Metrik baru berstatus <b>Draft</b> dan hanya bisa dipakai di dashboard pribadi. Setelah disertifikasi Metric Owner, metrik boleh dipakai untuk alert dan report resmi.</InlineNotice>
      <SectionCard title="Formula baru" style={{ marginTop:14 }}>
        <div style={{ display:'grid', gridTemplateColumns:'2fr 1.4fr 70px 1.4fr 90px 110px', gap:8, alignItems:'end' }}>
          <label style={{ fontSize:11, color:'var(--text-300)' }}>Nama metrik<input aria-label="Nama metrik" value={draft.label} onChange={e => setDraft(d => ({ ...d, label:e.target.value }))} placeholder="cth. Pendapatan per staf" className="input" style={{ width:'100%', marginTop:4 }} /></label>
          <label style={{ fontSize:11, color:'var(--text-300)' }}>Ukuran A<select aria-label="Ukuran A" value={draft.a} onChange={e => setDraft(d => ({ ...d, a:e.target.value }))} className="select" style={{ width:'100%', marginTop:4 }}>{all.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
          <label style={{ fontSize:11, color:'var(--text-300)' }}>Operasi<select aria-label="Operasi" value={draft.op} onChange={e => setDraft(d => ({ ...d, op:e.target.value }))} className="select" style={{ width:'100%', marginTop:4 }}>{['/', '*', '+', '-'].map(o => <option key={o}>{o}</option>)}</select></label>
          <label style={{ fontSize:11, color:'var(--text-300)' }}>Ukuran B<select aria-label="Ukuran B" value={draft.b} onChange={e => setDraft(d => ({ ...d, b:e.target.value }))} className="select" style={{ width:'100%', marginTop:4 }}>{all.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
          <label style={{ fontSize:11, color:'var(--text-300)' }}>Skala<input aria-label="Skala" type="number" value={draft.scale} onChange={e => setDraft(d => ({ ...d, scale:e.target.value }))} className="input" style={{ width:'100%', marginTop:4 }} /></label>
          <label style={{ fontSize:11, color:'var(--text-300)' }}>Format<select aria-label="Format" value={draft.fmt} onChange={e => setDraft(d => ({ ...d, fmt:e.target.value }))} className="select" style={{ width:'100%', marginTop:4 }}><option value="idr">Rupiah</option><option value="pct">Persen</option><option value="int">Angka</option><option value="dec">Desimal</option></select></label>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:12, marginTop:12, flexWrap:'wrap' }}>
          <span style={{ fontSize:12, color:'var(--text-300)' }}>Hasil validasi (1–25 Nov, semua outlet):</span>
          <span style={{ ...mono, fontSize:16, fontWeight:700 }}>{fmtValue(preview, draft.fmt)}</span>
          {problems.length > 0 && <span style={{ fontSize:11.5, color:'var(--warn)' }}><AlertTriangle size={12} style={{ verticalAlign:-2 }}/> {problems[0]}</span>}
          <button className="btn-sm" style={{ marginLeft:'auto' }} disabled={problems.length > 0} onClick={save}><Plus size={12}/> Simpan sebagai Draft</button>
        </div>
      </SectionCard>
      <SectionCard title="Metrik turunan" sub={`${st.calcs.length} metrik · ${st.calcs.filter(c => statusOf(c) === 'Certified').length} tersertifikasi`} style={{ marginTop:14 }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(260px, 1fr))', gap:10 }}>
          {st.calcs.map(c => { const cert = statusOf(c) === 'Certified'; return (
            <div key={c.id} className="card px-[14px] py-[12px]" style={{ borderTop:`3px solid ${cert ? 'var(--up)' : 'var(--warn)'}` }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <span style={{ fontSize:12.5, fontWeight:600 }}><Sigma size={12} style={{ verticalAlign:-1, color:'var(--cyan)' }}/> {c.label}</span>
                <span className={`badge ${cert ? 'badge-up' : 'badge-warn'}`} style={{ fontSize:9 }}>{cert ? `Certified v${versionOf(c)}` : 'Draft'}</span>
              </div>
              <div style={{ ...mono, fontSize:11, color:'var(--text-300)', margin:'6px 0' }}>{c.desc}</div>
              <div style={{ display:'flex', gap:6 }}>
                {!cert && <button className="btn-sm-outline" onClick={() => certify(c.id)}><BadgeCheck size={12}/> Sertifikasi</button>}
                {cert && <button className="btn-sm-ghost" onClick={() => toDraft(c.id)}>Ubah ke Draft</button>}
                {c.owner === 'Analyst' && <button className="btn-sm-ghost" aria-label={`Hapus ${c.label}`} onClick={() => remove(c.id)} style={{ color:'var(--down)' }}><Trash2 size={12}/></button>}
              </div>
            </div>) })}
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

// ── Data Preparation ────────────────────────────────────────────────────────
const STEP_KINDS = { filter:['Filter baris', Filter], aggregate:['Agregasi', Group], derive:['Kolom turunan', Calculator] }
function applySteps(rows, steps) {
  let out = rows, rejected = 0
  for (const s of steps) {
    if (s.kind === 'filter' && s.col && s.val !== '') { const before = out.length; out = out.filter(r => String(r[s.col]) === String(s.val)); rejected += before - out.length }
    if (s.kind === 'derive' && s.name && s.a && s.b) out = out.map(r => ({ ...r, [s.name]: Number(r[s.b]) ? Math.round(Number(r[s.a]) / Number(r[s.b]) * 100) / 100 : null }))
    if (s.kind === 'aggregate' && s.by && s.sum) {
      const g = new Map()
      out.forEach(r => { const k = r[s.by]; const cur = g.get(k) || { [s.by]:k, [s.sum]:0, rows:0 }; cur[s.sum] += Number(r[s.sum]) || 0; cur.rows += 1; g.set(k, cur) })
      out = [...g.values()]
    }
  }
  return { out, rejected }
}
const PIPE_SEED = [{ id:'pl-energi', name:'Energi per outlet (Retail)', table:'energy', schedule:'Setiap hari 03:00', steps:[{ kind:'aggregate', by:'outlet_id', sum:'kwh' }] }]
export function StudioDataPrep() {
  const [st, update] = useStudio()
  const pipes = st.pipelines || PIPE_SEED
  const [sel, setSel] = useState(pipes[0]?.id)
  const [upload, setUpload] = useState(null)
  const p = pipes.find(x => x.id === sel) || pipes[0]
  const setPipes = (fn) => update(s => ({ ...s, pipelines: fn(s.pipelines || PIPE_SEED) }))
  const patch = (fn) => setPipes(ps => ps.map(x => x.id === p.id ? fn(x) : x))
  const cols = BI_TABLES[p.table]?.columns.map(c => c.name) || []
  const { out, rejected } = applySteps(BI_TABLES[p.table]?.rows || [], p.steps)
  const outCols = out[0] ? Object.keys(out[0]) : cols
  const addPipe = () => { const id = `pl-${Date.now().toString(36)}`; setPipes(ps => [...ps, { id, name:'Pipeline baru', table:'transactions', schedule:'Manual', steps:[] }]); setSel(id) }
  return (
    <EsthinkPage title="Data Preparation" domain={DOMAIN} subtitle="Unggah dataset dan susun langkah transformasi tanpa coding: filter, kolom turunan, agregasi. Pratinjau sampel langsung.">
      <InlineNotice tone="info">Hasil pipeline menjadi dataset di dalam tenant ESTHINK dan tercatat di lineage. Tidak ada penulisan balik ke sistem sumber.</InlineNotice>
      <div style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', margin:'14px 0' }}>
        <select aria-label="Pilih pipeline" value={p.id} onChange={e => setSel(e.target.value)} className="select">{pipes.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <button className="btn-sm-outline" onClick={addPipe}><Plus size={12}/> Pipeline baru</button>
        <label className="btn-sm-outline" style={{ cursor:'pointer' }}><Upload size={12}/> Unggah dataset (CSV/XLSX)
          <input type="file" accept=".csv,.xlsx" style={{ display:'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) setUpload({ name:f.name, size:f.size }); e.target.value = '' }}/>
        </label>
        {upload && <span style={{ fontSize:11.5, color:'var(--text-300)' }}>{upload.name} · {Math.max(1, Math.round(upload.size / 1024))} KB · validasi skema: lulus (prototipe)</span>}
      </div>
      <SectionCard title="Pengaturan pipeline">
        <div style={{ display:'grid', gridTemplateColumns:'2fr 1.5fr 1.5fr', gap:8 }}>
          <label style={{ fontSize:11, color:'var(--text-300)' }}>Nama<input aria-label="Nama pipeline" value={p.name} onChange={e => patch(x => ({ ...x, name:e.target.value }))} className="input" style={{ width:'100%', marginTop:4 }} /></label>
          <label style={{ fontSize:11, color:'var(--text-300)' }}>Tabel sumber<select aria-label="Tabel sumber" value={p.table} onChange={e => patch(x => ({ ...x, table:e.target.value, steps:[] }))} className="select" style={{ width:'100%', marginTop:4 }}>{Object.values(BI_TABLES).map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
          <label style={{ fontSize:11, color:'var(--text-300)' }}>Jadwal<select aria-label="Jadwal" value={p.schedule} onChange={e => patch(x => ({ ...x, schedule:e.target.value }))} className="select" style={{ width:'100%', marginTop:4 }}>{['Manual', 'Setiap jam', 'Setiap hari 03:00', 'Saat data baru masuk'].map(o => <option key={o}>{o}</option>)}</select></label>
        </div>
      </SectionCard>
      <SectionCard title="Langkah transformasi" sub="Dijalankan berurutan dari atas" style={{ marginTop:14 }}>
        <div style={{ display:'grid', gap:8 }}>
          {p.steps.length === 0 && <div style={{ fontSize:12, color:'var(--text-300)' }}>Belum ada langkah. Tambahkan dari tombol di bawah.</div>}
          {p.steps.map((s, i) => { const [lab, Ic] = STEP_KINDS[s.kind]; const set = (k, v) => patch(x => ({ ...x, steps:x.steps.map((y, j) => j === i ? { ...y, [k]:v } : y) })); return (
            <div key={i} className="card px-[12px] py-[10px]" style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
              <span style={{ ...mono, fontSize:11, color:'var(--text-300)' }}>{i + 1}</span><Ic size={13} style={{ color:'var(--cyan)' }}/><span style={{ fontSize:12, fontWeight:600, minWidth:110 }}>{lab}</span>
              {s.kind === 'filter' && <><select aria-label="Kolom filter" value={s.col || ''} onChange={e => set('col', e.target.value)} className="select"><option value="">kolom…</option>{cols.map(c => <option key={c}>{c}</option>)}</select><span style={{ fontSize:12 }}>=</span><input aria-label="Nilai filter" value={s.val || ''} onChange={e => set('val', e.target.value)} placeholder="nilai" className="input" style={{ width:140 }} /></>}
              {s.kind === 'derive' && <><input aria-label="Nama kolom" value={s.name || ''} onChange={e => set('name', e.target.value)} placeholder="nama kolom" className="input" style={{ width:130 }} /><span style={{ fontSize:12 }}>=</span><select aria-label="Pembilang" value={s.a || ''} onChange={e => set('a', e.target.value)} className="select"><option value="">kolom…</option>{cols.map(c => <option key={c}>{c}</option>)}</select><span style={{ fontSize:12 }}>÷</span><select aria-label="Penyebut" value={s.b || ''} onChange={e => set('b', e.target.value)} className="select"><option value="">kolom…</option>{cols.map(c => <option key={c}>{c}</option>)}</select></>}
              {s.kind === 'aggregate' && <><span style={{ fontSize:12 }}>kelompokkan per</span><select aria-label="Kelompok" value={s.by || ''} onChange={e => set('by', e.target.value)} className="select"><option value="">kolom…</option>{cols.map(c => <option key={c}>{c}</option>)}</select><span style={{ fontSize:12 }}>jumlahkan</span><select aria-label="Kolom dijumlahkan" value={s.sum || ''} onChange={e => set('sum', e.target.value)} className="select"><option value="">kolom…</option>{cols.map(c => <option key={c}>{c}</option>)}</select></>}
              <button className="btn-sm-ghost" aria-label="Hapus langkah" onClick={() => patch(x => ({ ...x, steps:x.steps.filter((_, j) => j !== i) }))} style={{ marginLeft:'auto', color:'var(--down)' }}><Trash2 size={12}/></button>
            </div>) })}
          <div style={{ display:'flex', gap:6 }}>
            {Object.entries(STEP_KINDS).map(([k, [lab, Ic]]) => <button key={k} className="btn-sm-outline" onClick={() => patch(x => ({ ...x, steps:[...x.steps, { kind:k }] }))}><Ic size={12}/> {lab}</button>)}
          </div>
        </div>
      </SectionCard>
      <SectionCard title="Pratinjau sampel" sub={`${out.length} baris keluar · ${rejected} baris tersaring`} style={{ marginTop:14 }}>
        <div style={{ overflowX:'auto' }}>
          <table className="table dtable"><thead><tr>{outCols.map(c => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{out.slice(0, 8).map((r, i) => <tr key={i}>{outCols.map(c => <td key={c} style={{ ...mono, fontSize:11.5 }}>{r[c] == null ? '—' : typeof r[c] === 'number' ? r[c].toLocaleString('id-ID') : String(r[c])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

// ── Pipeline Monitor ────────────────────────────────────────────────────────
const RUNS = [
  { pipe:'Energi per outlet (Retail)', at:'30 Nov 2026 03:00', dur:'42 dtk', in:180, out:6, rej:0, status:'Sukses' },
  { pipe:'Energi per outlet (Retail)', at:'29 Nov 2026 03:00', dur:'39 dtk', in:174, out:6, rej:0, status:'Sukses' },
  { pipe:'Target penjualan bulanan', at:'29 Nov 2026 09:14', dur:'12 dtk', in:72, out:68, rej:4, status:'Sukses dengan penolakan' },
  { pipe:'Absensi staf (HRIS)', at:'29 Nov 2026 02:00', dur:'—', in:0, out:0, rej:0, status:'Gagal', error:'Koneksi PostgreSQL HRIS timeout setelah 30 dtk' },
  { pipe:'Absensi staf (HRIS)', at:'28 Nov 2026 02:00', dur:'1 mnt 4 dtk', in:540, out:540, rej:0, status:'Sukses' },
]
export function StudioPipelineMonitor() {
  const failed = RUNS.filter(r => r.status === 'Gagal').length
  return (
    <EsthinkPage title="Pipeline Monitor" domain={DOMAIN} subtitle="Riwayat eksekusi pipeline, jumlah baris masuk/keluar/ditolak, dan kegagalan">
      {failed > 0 && <InlineNotice tone="warn">{failed} eksekusi gagal dalam 3 hari terakhir. Kegagalan otomatis membuat alert ke pemilik pipeline.</InlineNotice>}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(170px, 1fr))', gap:12, margin:'14px 0' }}>
        <KpiCard label="Eksekusi (3 hari)" value={RUNS.length} icon={Play}/>
        <KpiCard label="Gagal" value={failed} tone={failed ? 'down' : 'up'}/>
        <KpiCard label="Baris ditolak" value={RUNS.reduce((a, r) => a + r.rej, 0)} tone="warn" sub="dapat diunduh untuk diperbaiki"/>
      </div>
      <div style={{ display:'grid', gap:8 }}>
        {RUNS.map((r, i) => { const col = r.status === 'Gagal' ? 'var(--down)' : r.rej ? 'var(--warn)' : 'var(--up)'; return (
          <div key={i} className="card px-[14px] py-[11px]" style={{ borderLeft:`3px solid ${col}`, display:'grid', gridTemplateColumns:'1.6fr 1.2fr 0.8fr 1.4fr 1.2fr', gap:10, alignItems:'center', fontSize:12 }}>
            <span style={{ fontWeight:600 }}>{r.pipe}</span>
            <span style={{ ...mono, fontSize:11, color:'var(--text-300)' }}>{r.at}</span>
            <span style={{ color:'var(--text-300)' }}>{r.dur}</span>
            <span style={mono}>in {r.in} · out {r.out} · tolak {r.rej}</span>
            <span style={{ color:col, fontWeight:600 }}>{r.status}{r.error && <div style={{ fontSize:10.5, fontWeight:400, color:'var(--text-300)' }}>{r.error}</div>}</span>
          </div>) })}
      </div>
    </EsthinkPage>
  )
}

// ── Lineage Explorer ────────────────────────────────────────────────────────
export function StudioLineage() {
  const [st] = useStudio()
  const [focus, setFocus] = useState(null)
  const nodes = useMemo(() => {
    const N = [], E = []
    st.sources.forEach(s => { N.push({ id:`s:${s.id}`, col:0, label:s.name }); s.tables.forEach(t => E.push([`s:${s.id}`, `t:${t}`])) })
    Object.values(BI_TABLES).forEach(t => N.push({ id:`t:${t.id}`, col:1, label:t.label }))
    st.datasets.forEach(d => { N.push({ id:`d:${d.id}`, col:2, label:d.name }); d.tables.forEach(t => E.push([`t:${t}`, `d:${d.id}`])) })
    st.measures.forEach(m => { N.push({ id:`m:${m.id}`, col:3, label:m.label }); E.push([`d:${(st.datasets.find(d => d.tables.includes(m.table)) || st.datasets[0]).id}`, `m:${m.id}`]); E.push([`t:${m.table}`, `m:${m.id}`]) })
    st.calcs.forEach(c => { N.push({ id:`m:${c.id}`, col:3, label:c.label, calc:true }); E.push([`m:${c.a}`, `m:${c.id}`]); E.push([`m:${c.b}`, `m:${c.id}`]) })
    st.dashboards.forEach(d => d.visuals.forEach((v, i) => { const id = `w:${d.id}:${i}`; N.push({ id, col:4, label:`${v.title} · ${d.name.split('·')[0].trim()}` }); v.values.forEach(m => E.push([`m:${m}`, id])) }))
    return { N, E }
  }, [st])
  const related = useMemo(() => {
    if (!focus) return null
    const set = new Set([focus]), up = [focus], down = [focus]
    while (up.length) { const x = up.pop(); nodes.E.filter(e => e[1] === x).forEach(e => { if (!set.has(e[0])) { set.add(e[0]); up.push(e[0]) } }) }
    while (down.length) { const x = down.pop(); nodes.E.filter(e => e[0] === x).forEach(e => { if (!set.has(e[1])) { set.add(e[1]); down.push(e[1]) } }) }
    return set
  }, [focus, nodes])
  const COLS = [['Sumber', Database], ['Tabel', Table2], ['Dataset', Layers], ['Metrik', Sigma], ['Widget', LayoutDashboard]]
  return (
    <EsthinkPage title="Lineage Explorer" domain={DOMAIN} subtitle="Telusuri asal angka: sumber → tabel → dataset → metrik → widget. Klik satu simpul untuk menyorot jalurnya.">
      {focus && <div style={{ marginBottom:10 }}><button className="btn-sm-ghost" onClick={() => setFocus(null)}>Hapus sorotan</button></div>}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(5, minmax(150px, 1fr))', gap:10, overflowX:'auto' }}>
        {COLS.map(([lab, Ic], ci) => (
          <div key={lab}>
            <div style={{ fontSize:10.5, fontWeight:700, color:'var(--text-300)', letterSpacing:'.05em', textTransform:'uppercase', marginBottom:6 }}><Ic size={11} style={{ verticalAlign:-1 }}/> {lab}</div>
            <div style={{ display:'grid', gap:6 }}>
              {nodes.N.filter(n => n.col === ci).map(n => { const on = !related || related.has(n.id); return (
                <button key={n.id} onClick={() => setFocus(n.id === focus ? null : n.id)}
                  style={{ textAlign:'left', padding:'7px 9px', borderRadius:6, border:`1px solid ${n.id === focus ? 'var(--cyan)' : 'var(--border-dim)'}`, background: n.id === focus ? 'var(--bg-overlay)' : 'var(--bg-surface)', opacity: on ? 1 : 0.25, cursor:'pointer', fontSize:11.5, color:'var(--text-100)' }}>
                  {n.label}{n.calc && <span style={{ fontSize:9.5, color:'var(--text-300)' }}> · turunan</span>}
                </button>) })}
            </div>
          </div>
        ))}
      </div>
    </EsthinkPage>
  )
}

// ── Explore ─────────────────────────────────────────────────────────────────
export function StudioExplore() {
  const [st] = useStudio()
  const [dsId, setDsId] = useState(st.datasets[0].id)
  const ds = st.datasets.find(d => d.id === dsId) || st.datasets[0]
  const F = useMemo(() => fieldsOf(ds, st.measures, st.calcs), [ds, st.measures, st.calcs])
  const all = [...F.measures, ...F.calcs.filter(c => statusOf(c) === 'Certified')]
  const [rowDim, setRowDim] = useState('outlet')
  const [colDim, setColDim] = useState('')
  const [measure, setMeasure] = useState('pendapatan')
  const [outlets, setOutlets] = useState([])
  const pickDs = id => { const d = st.datasets.find(x => x.id === id); const f = fieldsOf(d, st.measures, st.calcs); setDsId(id); setRowDim(d.siteDim); setColDim(''); setMeasure(f.measures[0]?.id || ''); setOutlets([]) }
  const rg = ds.range || DEFAULT_RANGE
  const siteName = BI_DIMS.find(d => d.id === ds.siteDim)?.label || 'Site'
  const m = all.find(x => x.id === measure)
  const { rows, notes } = runQuery({ dims:[rowDim, colDim].filter(Boolean), measures:[measure], filters: outlets.length ? { [ds.siteDim]:outlets } : {}, ...rg, measureDefs:st.measures, calcDefs:st.calcs })
  const colVals = colDim ? [...new Set(rows.map(r => r[colDim]))] : []
  const rowVals = [...new Set(rows.map(r => r[rowDim]))]
  const cell = (rv, cv) => rows.find(r => r[rowDim] === rv && (!colDim || r[colDim] === cv))?.[measure]
  const exportCsv = () => {
    const head = [BI_DIMS.find(d => d.id === rowDim)?.label, ...(colDim ? colVals.map(v => dimLabel(colDim, v)) : [m?.label])]
    const body = rowVals.map(rv => [dimLabel(rowDim, rv), ...(colDim ? colVals.map(cv => cell(rv, cv) ?? '') : [cell(rv) ?? ''])])
    const csv = [head, ...body].map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type:'text/csv' })); a.download = 'explore.csv'; a.click()
  }
  return (
    <EsthinkPage title="Explore" domain={DOMAIN} subtitle="Pivot dan drill ad-hoc di atas metrik ter-govern. Ekspor mengikuti hak akses (keamanan baris per site).">
      <InlineNotice tone="info">Hanya ukuran dasar dan metrik turunan berstatus <b>Certified</b> yang tersedia di sini.</InlineNotice>
      <div style={{ display:'flex', gap:8, alignItems:'end', flexWrap:'wrap', margin:'14px 0' }}>
        <label style={{ fontSize:11, color:'var(--text-300)' }}>Model data<select aria-label="Model data" value={ds.id} onChange={e => pickDs(e.target.value)} className="select" style={{ display:'block', marginTop:4 }}>{st.datasets.map(d => <option key={d.id} value={d.id}>{d.domain ? `${d.domain} · ` : ''}{d.name}</option>)}</select></label>
        <label style={{ fontSize:11, color:'var(--text-300)' }}>Baris<select aria-label="Dimensi baris" value={rowDim} onChange={e => setRowDim(e.target.value)} className="select" style={{ display:'block', marginTop:4 }}>{F.dims.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
        <label style={{ fontSize:11, color:'var(--text-300)' }}>Kolom<select aria-label="Dimensi kolom" value={colDim} onChange={e => setColDim(e.target.value)} className="select" style={{ display:'block', marginTop:4 }}><option value="">— tidak ada —</option>{F.dims.filter(d => d.id !== rowDim).map(d => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
        <label style={{ fontSize:11, color:'var(--text-300)' }}>Ukuran<select aria-label="Ukuran" value={measure} onChange={e => setMeasure(e.target.value)} className="select" style={{ display:'block', marginTop:4 }}>{all.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label style={{ fontSize:11, color:'var(--text-300)' }}>{siteName}<select aria-label={`Filter ${siteName}`} value={outlets[0] || ''} onChange={e => setOutlets(e.target.value ? [e.target.value] : [])} className="select" style={{ display:'block', marginTop:4 }}><option value="">Semua {siteName.toLowerCase()}</option>{distinctValues(ds.siteDim).map(v => <option key={v} value={v}>{v}</option>)}</select></label>
        <button className="btn-sm-outline" onClick={exportCsv} style={{ marginLeft:'auto' }}><Download size={12}/> Ekspor CSV</button>
      </div>
      {notes.length > 0 && <InlineNotice tone="warn">{notes.join(' · ')}</InlineNotice>}
      <SectionCard title={`${m?.label || ''} per ${BI_DIMS.find(d => d.id === rowDim)?.label}${colDim ? ` × ${BI_DIMS.find(d => d.id === colDim)?.label}` : ''}`} sub={`${rg.from} – ${rg.to}`}>
        <div style={{ overflowX:'auto' }}>
          <table className="table dtable">
            <thead><tr><th>{BI_DIMS.find(d => d.id === rowDim)?.label}</th>{colDim ? colVals.map(v => <th key={v} style={{ textAlign:'right' }}>{dimLabel(colDim, v)}</th>) : <th style={{ textAlign:'right' }}>{m?.label}</th>}</tr></thead>
            <tbody>{rowVals.map(rv => (
              <tr key={rv}><td>{dimLabel(rowDim, rv)}</td>{(colDim ? colVals : [null]).map((cv, i) => <td key={i} style={{ ...mono, textAlign:'right' }}>{fmtValue(cell(rv, cv), m?.fmt)}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      </SectionCard>
    </EsthinkPage>
  )
}

