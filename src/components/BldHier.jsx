import { Building2, Layers } from 'lucide-react'
import { floorKey } from '../lib/bldOps'

// Baris tabel dikelompokkan menurut hierarki lokasi: Gedung → Lantai → baris.
// Dipakai BMS Monitoring dan Energy & Environment supaya semua tabel dibaca
// dengan urutan yang sama seperti Gedung & Ruang.
export const WHOLE = '—'   // baris yang berlaku untuk seluruh gedung (lift, panel fire)
export const floorOrder = (f) => f === WHOLE ? -99 : /rooftop|atap/i.test(f) ? 999 : floorKey(f)
export const floorLabel = (f) => f === WHOLE ? 'Seluruh gedung' : f

/**
 * rows: [{ b, f, ... }]. Mengembalikan array <tr> siap ditaruh di <tbody>.
 * opts.noun     → kata benda untuk hitungan di kepala gedung ("unit", "zona").
 * opts.floorNote(f, rows) / opts.buildingNote(b, rows) → isi tambahan di kepala kelompok.
 */
export function hierRows(rows, colSpan, renderRow, opts = {}) {
  const tree = {}
  rows.forEach(r => { ((tree[r.b || 'Lokasi belum ditautkan'] ??= {})[r.f || WHOLE] ??= []).push(r) })
  return Object.keys(tree).sort().flatMap(b => {
    const all = Object.values(tree[b]).flat()
    return [
      <tr key={`b:${b}`} style={{ background:'var(--bg-overlay)' }}>
        <td colSpan={colSpan} style={{ fontSize:12, fontWeight:700, color:'var(--text-100)' }}>
          <Building2 size={12} style={{ verticalAlign:-1, color:'var(--cyan)' }}/> {b}
          <span style={{ fontWeight:400, color:'var(--text-300)', marginLeft:10, fontSize:11 }}>{all.length} {opts.noun || 'baris'}</span>
          {opts.buildingNote && <span style={{ fontWeight:400, marginLeft:14, fontSize:11 }}>{opts.buildingNote(b, all)}</span>}
        </td>
      </tr>,
      ...Object.keys(tree[b]).sort((x, y) => floorOrder(x) - floorOrder(y)).flatMap(f => [
        <tr key={`f:${b}:${f}`}>
          <td colSpan={colSpan} style={{ fontSize:11, color:'var(--cyan)', paddingLeft:28, fontWeight:600 }}>
            <Layers size={11} style={{ verticalAlign:-1 }}/> {floorLabel(f)}
            {opts.floorNote && <span style={{ fontWeight:400, color:'var(--text-300)', marginLeft:10 }}>{opts.floorNote(f, tree[b][f])}</span>}
          </td>
        </tr>,
        ...tree[b][f].map(renderRow),
      ]),
    ]
  })
}
export const INDENT = { paddingLeft:44 }

/**
 * Filter Gedung → Lantai untuk halaman monitoring. Memakai state penyaring yang sama dengan peta:
 * selected = { b, f } (f = null berarti seluruh gedung) atau null (semua).
 */
export function LocFilter({ cells, selected, onChange }) {
  const buildings = [...new Set(cells.map(c => c.b))].sort()
  const floors = selected?.b ? [...new Set(cells.filter(c => c.b === selected.b).map(c => c.f))].sort((x, y) => floorOrder(x) - floorOrder(y)) : []
  return (
    <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap', marginBottom:14 }}>
      <span style={{ fontSize:11, color:'var(--text-300)', fontWeight:600 }}>Tampilkan</span>
      <select aria-label="Filter gedung" value={selected?.b || ''} onChange={e => onChange(e.target.value ? { b:e.target.value, f:null } : null)} className="select">
        <option value="">Semua gedung</option>
        {buildings.map(b => <option key={b} value={b}>{b}</option>)}
      </select>
      <select className="select" aria-label="Filter lantai" disabled={!selected?.b} value={selected?.f || ''} onChange={e => onChange({ b:selected.b, f: e.target.value || null })} style={{ opacity: selected?.b ? 1 : .5 }}>
        <option value="">Semua lantai</option>
        {floors.map(f => <option key={f} value={f}>{floorLabel(f)}</option>)}
      </select>
      {selected && <button className="btn-sm-ghost" onClick={() => onChange(null)} style={{ fontSize:11 }}>Reset</button>}
    </div>
  )
}

const TONE_C = { crit:'var(--down)', warn:'var(--warn)', ok:'var(--up)' }
const TONE_L = { crit:'Kritis', warn:'Perhatian', ok:'Normal' }
/**
 * Peta kondisi per lantai: satu kartu per lantai, dikelompokkan per gedung.
 * cells: [{ b, f, tone: 'crit'|'warn'|'ok'|undefined, lines: [{ k, v }] }].
 * Klik kartu untuk menyaring tabel di bawahnya (selected = { b, f } atau null).
 */
export function LocMap({ cells, selected, onSelect }) {
  const byB = {}
  cells.forEach(c => { (byB[c.b] ??= []).push(c) })
  const isSel = (c) => !!selected && selected.b === c.b && selected.f === c.f
  return (
    <div style={{ padding:'12px 16px 14px', display:'grid', gap:16 }}>
      {Object.keys(byB).sort().map(b => (
        <div key={b}>
          <div style={{ fontSize:12, fontWeight:700, color:'var(--text-100)', marginBottom:8 }}>
            <Building2 size={12} style={{ verticalAlign:-1, color:'var(--cyan)' }}/> {b}
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(200px, 1fr))', gap:10 }}>
            {byB[b].sort((x, y) => floorOrder(x.f) - floorOrder(y.f)).map(c => { const on = isSel(c), col = TONE_C[c.tone] || 'var(--border-base)'; return (
              <button key={c.f} onClick={() => onSelect(on ? null : { b:c.b, f:c.f })}
                style={{ textAlign:'left', cursor:'pointer', display:'grid', gap:6, padding:'10px 12px', borderRadius:8, background: on ? 'var(--bg-overlay)' : 'var(--bg-surface)', border:`1px solid ${on ? col : 'var(--border-dim)'}`, borderTop:`3px solid ${col}` }}>
                <span style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:6 }}>
                  <span style={{ fontSize:12.5, fontWeight:600, color:'var(--text-100)' }}>{floorLabel(c.f)}</span>
                  {c.tone && <span style={{ fontSize:9.5, fontWeight:700, color:col, textTransform:'uppercase' }}>{TONE_L[c.tone]}</span>}
                </span>
                {c.lines.map(l => (
                  <span key={l.k} style={{ display:'flex', justifyContent:'space-between', gap:8, fontSize:11 }}>
                    <span style={{ color:'var(--text-300)' }}>{l.k}</span><span style={{ color:'var(--text-200)', textAlign:'right' }}>{l.v}</span>
                  </span>
                ))}
              </button>) })}
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * Sama seperti hierRows, tetapi isinya kartu (grid), bukan baris tabel.
 * renderCard(r) → elemen kartu. opts.buildingNote(b, rows) → teks kecil di kepala gedung.
 * opts.buildingExtra(b, rows) → blok tambahan di bawah kepala gedung (mis. ringkasan).
 */
export function hierCards(rows, renderCard, opts = {}) {
  const tree = {}
  rows.forEach(r => { ((tree[r.b || 'Lokasi belum ditautkan'] ??= {})[r.f || WHOLE] ??= []).push(r) })
  return Object.keys(tree).sort().map(b => {
    const all = Object.values(tree[b]).flat()
    return (
      <div key={`b:${b}`} style={{ marginBottom:14 }}>
        <div style={{ display:'flex', alignItems:'baseline', gap:10, flexWrap:'wrap', padding:'8px 16px', background:'var(--bg-overlay)', borderTop:'1px solid var(--border-dim)' }}>
          <span style={{ fontSize:12, fontWeight:700, color:'var(--text-100)' }}><Building2 size={12} style={{ verticalAlign:-1, color:'var(--cyan)' }}/> {b}</span>
          <span style={{ fontSize:11, color:'var(--text-300)' }}>{all.length} {opts.noun || 'item'}</span>
          {opts.buildingNote && <span style={{ fontSize:11 }}>{opts.buildingNote(b, all)}</span>}
        </div>
        {opts.buildingExtra && <div style={{ padding:'10px 16px 0' }}>{opts.buildingExtra(b, all)}</div>}
        {Object.keys(tree[b]).sort((x, y) => floorOrder(x) - floorOrder(y)).map(f => (
          <div key={`f:${b}:${f}`} style={{ padding:'10px 16px 0' }}>
            <div style={{ fontSize:11, color:'var(--cyan)', fontWeight:600, marginBottom:8 }}>
              <Layers size={11} style={{ verticalAlign:-1 }}/> {floorLabel(f)}
              {opts.floorNote && <span style={{ fontWeight:400, color:'var(--text-300)', marginLeft:10 }}>{opts.floorNote(f, tree[b][f])}</span>}
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(260px, 1fr))', gap:10 }}>
              {tree[b][f].map((r, i) => <div key={r.id || r.code || r.zone || r.name || i}>{renderCard(r)}</div>)}
            </div>
          </div>
        ))}
        <div style={{ height:4 }}/>
      </div>
    )
  })
}

/** Kartu satu item: kode di atas, judul, badge status, lalu baris ringkas. */
export function TileCard({ code, title, badge, accent = 'var(--border-dim)', children }) {
  return (
    <div className="card" style={{ padding:'11px 12px', borderLeft:`3px solid ${accent}`, display:'flex', flexDirection:'column', gap:7, height:'100%', boxSizing:'border-box' }}>
      <div style={{ display:'flex', alignItems:'flex-start', gap:8 }}>
        <div style={{ flex:1, minWidth:0 }}>
          {code && <div style={{ fontFamily:'var(--font-mono)', fontSize:10.5, color:'var(--cyan)' }}>{code}</div>}
          <div style={{ fontSize:12.5, fontWeight:600, color:'var(--text-100)', overflowWrap:'anywhere' }}>{title}</div>
        </div>
        {badge}
      </div>
      {children && <div style={{ display:'grid', gap:4 }}>{children}</div>}
    </div>
  )
}

/** Satu baris label–nilai di dalam kartu. */
export function KV({ k, v, mono, color }) {
  return (
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', gap:8, fontSize:11.5 }}>
      <span style={{ color:'var(--text-300)', flexShrink:0 }}>{k}</span>
      <span style={{ color: color || 'var(--text-200)', textAlign:'right', fontFamily: mono ? 'var(--font-mono)' : undefined }}>{v}</span>
    </div>
  )
}
