import { useState, useMemo, useRef } from 'react'
import { Upload, Download, X, CheckCircle2, AlertTriangle, FileSpreadsheet } from 'lucide-react'
import { defFor, parseCSV, validateRows, templateRows, rejectedCSV } from '../lib/masterImport'
import { downloadCSV } from '../lib/csv'


// Modal import master data — dipakai bersama oleh seluruh layar master.
// Layar cukup memberi `defId` (definisi kolom), `existingKeys` (untuk menandai
// baris mana yang memperbarui data lama), dan `onApply`.
export default function ImportMaster({ defId, existingKeys = [], onApply, onClose }) {
  const def = defFor(defId)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const fileRef = useRef(null)

  const result = useMemo(() => {
    if (!def || !text.trim()) return null
    return validateRows(def, parseCSV(text), existingKeys)
  }, [def, text, existingKeys])

  if (!def) return null

  const readFile = (f) => {
    if (!f) return
    const r = new FileReader()
    r.onload = () => { setText(String(r.result || '')); setDone(null) }
    r.readAsText(f)
  }

  const apply = async () => {
    if (!result?.valid.length || busy) return
    setBusy(true)
    try {
      await onApply(result.valid.map(v => v.data))
      setDone({ applied: result.valid.length, rejected: result.rejected.length })
    } finally { setBusy(false) }
  }

  const baru = result?.valid.filter(v => v.mode === 'baru').length ?? 0
  const update = result?.valid.filter(v => v.mode === 'update').length ?? 0

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 95,
      display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label={`Import ${def.entity}`}
        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-base)', borderRadius: 12,
          width: 720, maxWidth: '95vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column',
          boxShadow: '0 24px 64px rgba(0,0,0,.5)' }}>

        <div style={{ padding: '16px 20px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexShrink: 0 }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-100)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileSpreadsheet size={17} style={{ color: 'var(--cyan)' }}/> Import {def.entity}
            </h2>
            <div style={{ fontSize: 11.5, color: 'var(--text-300)', marginTop: 2 }}>
              {def.screen} · kunci identitas: <b style={{ fontFamily: 'var(--font-mono)' }}>{def.key}</b>
            </div>
          </div>
          <button className="btn-sm-ghost" aria-label="Tutup" onClick={onClose}><X size={14}/></button>
        </div>

        <div style={{ padding: '0 20px 16px', overflowY: 'auto' }}>

          {done ? (
            <div style={{ padding: '20px 0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 14, color: 'var(--up)', marginBottom: 8 }}>
                <CheckCircle2 size={18}/> {done.applied} baris diterapkan.
              </div>
              {done.rejected > 0 && (
                <div style={{ fontSize: 12, color: 'var(--text-300)', lineHeight: 1.6 }}>
                  {done.rejected} baris ditolak dan tidak ikut masuk. Unduh berkas penolakan, perbaiki, lalu unggah ulang —
                  baris yang sudah berhasil tidak akan terduplikasi karena dikunci oleh <b>{def.key}</b>.
                </div>
              )}
            </div>
          ) : (<>

            {/* Spesifikasi kolom */}
            <div style={{ background: 'var(--bg-overlay)', borderRadius: 'var(--radius)', padding: '10px 12px', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-200)', letterSpacing: '.05em' }}>KOLOM BERKAS</span>
                <button className="btn-sm-ghost" style={{ marginLeft: 'auto', fontSize: 11 }}
                  onClick={() => downloadCSV(`template-${defId}.csv`, templateRows(def).slice(1).map(r =>
                    Object.fromEntries(def.columns.map((c, i) => [c.k, r[i]]))), def.columns.map(c => [c.k, c.k]))}>
                  <Download size={12}/> Unduh template
                </button>
              </div>
              <div className="table-container">
              <table className="table dtable" style={{ background: 'transparent' }}>
                <thead><tr><th style={{ fontSize: 10 }}>Kolom</th><th style={{ fontSize: 10, width: 60 }}>Wajib</th><th style={{ fontSize: 10 }}>Keterangan</th></tr></thead>
                <tbody>
                  {def.columns.map(c => (
                    <tr key={c.k}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-100)' }}>{c.k}</td>
                      <td>{c.req
                        ? <span className="badge badge-critical" style={{ fontSize: 9 }}>WAJIB</span>
                        : <span style={{ fontSize: 10.5, color: 'var(--text-300)' }}>opsional</span>}</td>
                      <td style={{ fontSize: 11, color: 'var(--text-300)' }}>{c.hint}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>

            {/* Masukan berkas */}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
              <button className="btn-sm-outline" onClick={() => fileRef.current?.click()}>
                <Upload size={13}/> Pilih berkas .csv
              </button>
              <input ref={fileRef} type="file" accept=".csv,text/csv" style={{ display: 'none' }}
                onChange={e => readFile(e.target.files?.[0])}/>
              <span style={{ fontSize: 11, color: 'var(--text-300)' }}>atau tempel isinya di bawah</span>
            </div>
            <textarea className="textarea" value={text} onChange={e => { setText(e.target.value); setDone(null) }}
              placeholder={`${def.columns.map(c => c.k).join(',')}\n${def.columns.map(c => c.ex ?? '').join(',')}`}
              style={{ minHeight: 110, fontFamily: 'var(--font-mono)', fontSize: 11, lineHeight: 1.6 }}/>

            {/* Ringkasan validasi */}
            {result && (
              <div style={{ marginTop: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginBottom: 10 }}>
                  <Stat label="Baris terbaca" value={result.valid.length + result.rejected.length}/>
                  <Stat label="Valid" value={result.valid.length} color="var(--up)"
                    sub={result.valid.length ? `${baru} baru · ${update} perbarui` : null}/>
                  <Stat label="Ditolak" value={result.rejected.length || '—'}
                    color={result.rejected.length ? 'var(--down)' : undefined}/>
                </div>

                {result.unknownCols?.length > 0 && (
                  <Notice tone="warn">
                    Kolom tidak dikenal diabaikan: <b>{result.unknownCols.join(', ')}</b>.
                  </Notice>
                )}
                {update > 0 && (
                  <Notice tone="info">
                    {update} baris memakai <b>{def.key}</b> yang sudah terdaftar — data lamanya akan diperbarui,
                    bukan ditambahkan sebagai entri baru.
                  </Notice>
                )}
                {result.rejected.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--down)' }}>BARIS DITOLAK</span>
                      <button className="btn-sm-ghost" style={{ marginLeft: 'auto', fontSize: 11 }}
                        onClick={() => {
                          const rows = rejectedCSV(def, result.rejected)
                          const cols = rows[0].map(h => [h, h])
                          downloadCSV(`ditolak-${defId}.csv`,
                            rows.slice(1).map(r => Object.fromEntries(rows[0].map((h, i) => [h, r[i]]))), cols)
                        }}>
                        <Download size={12}/> Unduh baris tertolak
                      </button>
                    </div>
                    <div style={{ maxHeight: 150, overflowY: 'auto' }}>
                      <div className="table-container">
                      <table className="table dtable" style={{ background: 'transparent' }}>
                        <thead><tr><th style={{ fontSize: 10, width: 55 }}>Baris</th><th style={{ fontSize: 10 }}>Alasan</th></tr></thead>
                        <tbody>
                          {result.rejected.slice(0, 20).map(r => (
                            <tr key={r.line}>
                              <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{r.line}</td>
                              <td style={{ fontSize: 11, color: 'var(--down)' }}>{r.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>)}
        </div>

        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border-dim)',
          display: 'flex', justifyContent: 'flex-end', gap: 8, flexShrink: 0 }}>
          <button className="btn-sm-outline" onClick={onClose}>{done ? 'Tutup' : 'Batal'}</button>
          {!done && (
            <button className="btn-sm" disabled={busy || !result?.valid.length} onClick={apply}>
              <CheckCircle2 size={13}/> {busy ? 'Menerapkan…' : `Terapkan ${result?.valid.length || 0} baris`}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, color, sub }) {
  return (
    <div style={{ background: 'var(--bg-overlay)', borderRadius: 'var(--radius)', padding: '8px 11px' }}>
      <div style={{ fontSize: 10, color: 'var(--text-300)' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-mono)', color: color || 'var(--text-100)' }}>{value}</div>
      {sub && <div style={{ fontSize: 10, color: 'var(--text-300)' }}>{sub}</div>}
    </div>
  )
}

function Notice({ tone, children }) {
  const c = tone === 'warn' ? 'var(--warn)' : tone === 'down' ? 'var(--down)' : 'var(--cyan)'
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '8px 11px', marginBottom: 8,
      background: 'var(--bg-overlay)', borderLeft: `3px solid ${c}`, borderRadius: 'var(--radius)' }}>
      <AlertTriangle size={13} style={{ color: c, flexShrink: 0, marginTop: 1 }}/>
      <span style={{ fontSize: 11.5, color: 'var(--text-200)', lineHeight: 1.6 }}>{children}</span>
    </div>
  )
}
