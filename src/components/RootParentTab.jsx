import { useState, useMemo } from 'react'
import { X, Search, Check, MapPin, Pencil, Plus, Map as MapIcon, AlertTriangle } from 'lucide-react'
import { suggestRoot, confidenceOf } from '../lib/wanEdge'
import { useFocusTrap } from '../lib/a11y'

// ============================================================================
// Tab "Root Parent per Site" di Network Topology.
// Form dua field: Pilih Site → Pilih Root Parent (node hasil discovery di site itu).
// Root parent bisa diganti (Edit) tapi TIDAK bisa dihapus: setiap site yang
// sudah punya root harus tetap punya root, karena peta dan tata letak pohon
// bergantung padanya.
// ============================================================================

const TYPE_LABEL = { router:'Router', fw:'Firewall', switch:'Switch', server:'Server', ap:'Access Point', ups:'UPS', cloud:'Cloud' }
const L3 = { router: 0, fw: 1, cloud: 2 }
const urutL3 = (a, b) => (L3[a.type] ?? 9) - (L3[b.type] ?? 9) || a.label.localeCompare(b.label)
const statusDot = { up:'var(--up)', warn:'var(--warn)', down:'var(--down)', unknown:'var(--text-300)' }

const fmtWaktu = (iso) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return isNaN(d) ? '—' : d.toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' })
}

export default function RootParentTab({ sites, nodesOf, roots, wanRows, assets, onSave, onViewMap }) {
  const [wizard, setWizard] = useState(null)   // { site, pick, edit }
  const [flash, setFlash] = useState(null)     // pesan sukses setelah simpan
  const [q, setQ] = useState('')

  const rows = useMemo(() => sites.map(name => {
    const nodes = nodesOf(name)
    const r = roots[name] || null
    const node = r ? nodes.find(n => n.label === r.asset) : null
    return { name, nodes, root: r, node, registered: r ? assets.some(a => a.name === r.asset) : null }
  }), [sites, nodesOf, roots, assets])

  const sudah = rows.filter(r => r.root).length
  const tampil = rows.filter(r => !q || r.name.toLowerCase().includes(q.toLowerCase())
    || (r.root && r.root.asset.toLowerCase().includes(q.toLowerCase())))

  const mulai = () => { setFlash(null); setWizard({ site: '', pick: '', edit: false }) }
  const ubah = (site) => { setFlash(null); setWizard({ site, pick: roots[site]?.asset || '', edit: true }) }

  const simpan = () => {
    const { site, pick } = wizard
    const saran = suggestRoot(wanRows, site)
    onSave(site, pick, saran && saran.device === pick ? 'suggested' : 'manual')
    setFlash({ site, label: pick, edit: wizard.edit })
    setWizard(null)
  }

  return (
    <div>
      {/* Ringkasan + aksi utama */}
      <div style={{ display:'flex', alignItems:'center', gap:14, marginBottom:14, flexWrap:'wrap' }}>
        <div className="card" style={{ padding:'10px 16px', display:'flex', alignItems:'center', gap:14 }}>
          <div>
            <div style={{ fontSize:10.5, color:'var(--text-300)', textTransform:'uppercase', letterSpacing:'.04em' }}>Site dengan root parent</div>
            <div style={{ fontFamily:'var(--font-display)', fontSize:18, fontWeight:700 }}>
              {sudah}<span style={{ fontSize:13, color:'var(--text-300)', fontWeight:500 }}> / {rows.length}</span>
            </div>
          </div>
          <div style={{ width:120, height:6, background:'var(--bg-overlay)', borderRadius:3, overflow:'hidden' }}>
            <div style={{ width:`${rows.length ? (sudah / rows.length) * 100 : 0}%`, height:'100%', background:'var(--cyan)', borderRadius:3 }}/>
          </div>
        </div>
        <div style={{ position:'relative', flex:1, minWidth:200, maxWidth:320 }}>
          <Search size={13} style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', color:'var(--text-300)' }}/>
          <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Cari site atau perangkat…"
            aria-label="Cari site atau perangkat"
            style={{ width:'100%', paddingLeft:30 }}/>
        </div>
        <button className="btn-sm" style={{ marginLeft:'auto' }} onClick={mulai}
          disabled={!rows.some(r => !r.root && r.nodes.length)}
          title={rows.some(r => !r.root && r.nodes.length) ? '' : 'Semua site yang punya hasil discovery sudah punya root parent'}>
          <Plus size={13}/> Tetapkan Root Parent
        </button>
      </div>

      {flash && (
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:12, padding:'9px 14px', fontSize:12,
                      background:'var(--up-dim)', border:'1px solid rgba(20,184,166,.35)', borderRadius:'var(--radius)', color:'var(--text-200)' }}>
          <Check size={14} style={{ color:'var(--up)' }}/>
          <span>Root parent <b>{flash.site}</b> {flash.edit ? 'diganti menjadi' : 'ditetapkan ke'} <b>{flash.label}</b>.</span>
          <button className="btn-sm-ghost" style={{ marginLeft:'auto', fontSize:11 }} onClick={() => onViewMap(flash.site, flash.label)}>
            <MapIcon size={12}/> Lihat di peta
          </button>
          <button className="btn-icon-ghost" aria-label="Tutup" onClick={() => setFlash(null)}><X size={13}/></button>
        </div>
      )}

      {/* Tabel root parent per site */}
      <div className="card p-0" style={{ overflow:'hidden' }}>
        <div className="table-container">
        <table className="table dtable">
          <thead>
            <tr>
              <th>Site</th>
              <th>Root Parent</th>
              <th>Tipe</th>
              <th>IP Address</th>
              <th>Node Discovery</th>
              <th>Ditetapkan</th>
              <th style={{ textAlign:'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {tampil.map(r => (
              <tr key={r.name}>
                <td>
                  <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                    <MapPin size={12} style={{ color:'var(--cyan)', flexShrink:0 }}/>
                    <span style={{ fontWeight:600, color:'var(--text-100)', fontSize:12.5 }}>{r.name}</span>
                  </div>
                </td>
                <td>
                  {r.root ? (
                    <div style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
                      <span style={{ width:16, height:16, borderRadius:'50%', border:'1.2px solid var(--cyan)', color:'var(--cyan)',
                                     display:'inline-flex', alignItems:'center', justifyContent:'center', fontSize:8.5, fontWeight:800 }}>R</span>
                      <span style={{ fontFamily:'var(--font-mono)', fontSize:12, color:'var(--text-100)' }}>{r.root.asset}</span>
                      {r.registered === false && (
                        <span className="badge badge-warn" style={{ fontSize:8.5 }} title="Terlihat lewat discovery tapi tidak terdaftar di Asset Registry">BELUM TERDAFTAR</span>
                      )}
                      {r.root.source === 'suggested' && <span className="badge badge-cyan" style={{ fontSize:8.5 }}>DARI SARAN</span>}
                    </div>
                  ) : (
                    <span className="badge badge-warn" style={{ fontSize:9 }}>BELUM DITETAPKAN</span>
                  )}
                </td>
                <td style={{ fontSize:12, color:'var(--text-200)' }}>{r.node ? (TYPE_LABEL[r.node.type] || r.node.type) : '—'}</td>
                <td style={{ fontFamily:'var(--font-mono)', fontSize:11.5, color:'var(--text-200)' }}>{r.node?.ip || '—'}</td>
                <td style={{ fontSize:12, color: r.nodes.length ? 'var(--text-200)' : 'var(--warn)' }}>
                  {r.nodes.length ? `${r.nodes.length} perangkat` : 'belum ada'}
                </td>
                <td>
                  {r.root ? (
                    <div style={{ display:'flex', flexDirection:'column', gap:1 }}>
                      <span style={{ fontSize:11.5, color:'var(--text-200)' }}>{r.root.by}</span>
                      <span style={{ fontSize:10, color:'var(--text-300)', fontFamily:'var(--font-mono)' }}>{fmtWaktu(r.root.at)}</span>
                    </div>
                  ) : <span style={{ color:'var(--text-300)' }}>—</span>}
                </td>
                <td style={{ textAlign:'right', whiteSpace:'nowrap' }}>
                  {r.root ? (
                    <>
                      <button className="btn-sm-ghost" style={{ fontSize:11 }} onClick={() => onViewMap(r.name, r.root.asset)}>
                        <MapIcon size={12}/> Peta
                      </button>
                      <button className="btn-sm-outline" style={{ fontSize:11, marginLeft:6 }} onClick={() => ubah(r.name)}>
                        <Pencil size={11}/> Edit
                      </button>
                    </>
                  ) : (
                    <button className="btn-sm-outline" style={{ fontSize:11 }} disabled={!r.nodes.length}
                      title={r.nodes.length ? '' : 'Discovery belum menemukan perangkat di site ini'}
                      onClick={() => { setFlash(null); setWizard({ site: r.name, pick: suggestRoot(wanRows, r.name)?.device || '', edit: false }) }}>
                      <Plus size={11}/> Tetapkan
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!tampil.length && (
              <tr><td colSpan={7} style={{ textAlign:'center', padding:28, color:'var(--text-300)', fontSize:12.5 }}>
                {rows.length ? 'Tidak ada site yang cocok dengan pencarian.' : 'Belum ada site dengan hasil discovery.'}
              </td></tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
      <div style={{ fontSize:11, color:'var(--text-300)', marginTop:8 }}>
        Satu site satu root parent. Root parent bisa diganti lewat <b>Edit</b>, tapi tidak bisa dihapus.
      </div>

      {wizard && (
        <Wizard wizard={wizard} setWizard={setWizard} rows={rows} wanRows={wanRows}
          onClose={() => setWizard(null)} onSave={simpan}/>
      )}
    </div>
  )
}

function Wizard({ wizard, setWizard, rows, wanRows, onClose, onSave }) {
  const trapRef = useFocusTrap(true)
  const { site, pick, edit } = wizard
  const row = rows.find(r => r.name === site)
  const saran = useMemo(() => (site ? suggestRoot(wanRows, site) : null), [wanRows, site])
  const current = row?.root?.asset || null

  // Site yang bisa dipilih saat menetapkan baru: punya node discovery dan belum punya root.
  const siteOpsi = edit ? rows.filter(r => r.name === site) : rows.filter(r => r.nodes.length && !r.root)

  const grup = useMemo(() => {
    if (!row) return []
    const s = row.nodes.filter(n => saran && n.label === saran.device)
    const kita = row.nodes.filter(n => n.registered !== false && !s.includes(n)).sort(urutL3)
    const luar = row.nodes.filter(n => n.registered === false && !s.includes(n)).sort(urutL3)
    return [
      { key:'saran', title: saran ? `Disarankan sistem · keyakinan ${confidenceOf(saran.signals)}%` : '', items: s },
      { key:'kita', title:'Perangkat terdaftar', items: kita },
      { key:'luar', title:'Di luar jaringan kita (tanpa padanan aset)', items: luar },
    ].filter(g => g.items.length)
  }, [row, saran])

  const set = (patch) => setWizard(w => ({ ...w, ...patch }))
  const gantiSite = (name) => set({ site: name, pick: name ? suggestRoot(wanRows, name)?.device || '' : '' })
  const pickNode = row?.nodes.find(n => n.label === pick)

  const label = { display:'block', fontSize:11.5, fontWeight:600, color:'var(--text-200)', marginBottom:6 }
  const field = { width:'100%', padding:'8px 10px', fontSize:12.5, borderRadius:'var(--radius)', border:'1px solid var(--border-base)',
                  background:'var(--bg-surface)', color:'var(--text-100)' }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" ref={trapRef} role="dialog" aria-modal="true" aria-labelledby="rp-title"
        style={{ width:520 }} onClick={e => e.stopPropagation()}>
        <div className="modal-hdr">
          <div id="rp-title" className="modal-title">{edit ? 'Edit Root Parent' : 'Tetapkan Root Parent'}</div>
          <button className="btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={15}/></button>
        </div>

        <div className="modal-body" style={{ display:'flex', flexDirection:'column', gap:16 }}>
          <div>
            <label htmlFor="rp-site" style={label}>Pilih Site <span style={{ color:'var(--down)' }}>*</span></label>
            <select className="select" id="rp-site" value={site} disabled={edit} onChange={e => gantiSite(e.target.value)}
              style={{ ...field, cursor: edit ? 'not-allowed' : 'pointer', opacity: edit ? .75 : 1 }}>
              <option value="">— pilih site —</option>
              {siteOpsi.map(r => <option key={r.name} value={r.name}>{r.name} · {r.nodes.length} perangkat</option>)}
            </select>
            {edit && <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:5 }}>Site tidak bisa diubah saat edit.</div>}
          </div>

          <div>
            <label htmlFor="rp-root" style={label}>Pilih Root Parent <span style={{ color:'var(--down)' }}>*</span></label>
            <select className="select" id="rp-root" value={pick} disabled={!site} onChange={e => set({ pick: e.target.value })}
              style={{ ...field, cursor: site ? 'pointer' : 'not-allowed', opacity: site ? 1 : .6 }}>
              <option value="">{site ? '— pilih perangkat hasil discovery —' : 'Pilih site terlebih dahulu'}</option>
              {grup.map(g => (
                <optgroup key={g.key} label={g.title}>
                  {g.items.map(n => (
                    <option key={n.id} value={n.label}>
                      {n.label} · {TYPE_LABEL[n.type] || n.type} · {n.ip || '—'}{current === n.label ? ' (saat ini)' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <div style={{ fontSize:10.5, color:'var(--text-300)', marginTop:5 }}>
              {site ? `${row?.nodes.length || 0} perangkat hasil discovery di ${site}.` : 'Daftar perangkat muncul setelah site dipilih.'}
              {!edit && saran && site && pick === saran.device && ' Terisi otomatis dari saran sistem.'}
            </div>
          </div>

          {pickNode && (
            <div style={{ display:'grid', gridTemplateColumns:'auto 1fr', gap:'6px 14px', padding:'10px 12px', fontSize:11.5,
                          background:'var(--bg-overlay)', border:'1px solid var(--border-dim)', borderRadius:'var(--radius)' }}>
              <span style={{ color:'var(--text-300)' }}>Tipe</span><span>{TYPE_LABEL[pickNode.type] || pickNode.type}</span>
              <span style={{ color:'var(--text-300)' }}>IP Address</span><span style={{ fontFamily:'var(--font-mono)' }}>{pickNode.ip || '—'}</span>
              <span style={{ color:'var(--text-300)' }}>Vendor</span><span>{pickNode.vendor || '—'}</span>
              <span style={{ color:'var(--text-300)' }}>Status</span>
              <span style={{ display:'inline-flex', alignItems:'center', gap:6 }}>
                <span style={{ width:7, height:7, borderRadius:'50%', background: statusDot[pickNode.status] || statusDot.unknown }}/>
                {(pickNode.status || 'unknown').toUpperCase()}
              </span>
            </div>
          )}

          {pickNode && pickNode.registered === false && (
            <div style={{ display:'flex', gap:7, padding:'8px 12px', fontSize:11, lineHeight:1.5,
                          background:'var(--warn-dim)', border:'1px solid rgba(245,158,11,.35)', borderRadius:'var(--radius)', color:'var(--text-200)' }}>
              <AlertTriangle size={13} style={{ color:'var(--warn)', flexShrink:0, marginTop:1 }}/>
              {pick} bukan aset terdaftar — biasanya perangkat sisi ISP. Root parent umumnya perangkat kita yang menghadap WAN.
            </div>
          )}
        </div>

        <div className="modal-ftr">
          {edit && current && pick && pick !== current && (
            <span style={{ fontSize:11, color:'var(--text-300)', marginRight:'auto', alignSelf:'center' }}>
              {current} → <b style={{ color:'var(--text-100)' }}>{pick}</b>
            </span>
          )}
          <button className="btn-sm-outline" onClick={onClose}>Batal</button>
          <button className="btn-sm" disabled={!site || !pick || pick === current} onClick={onSave}>
            <Check size={12}/> {edit ? 'Simpan Perubahan' : 'Tetapkan Root Parent'}
          </button>
        </div>
      </div>
    </div>
  )
}
