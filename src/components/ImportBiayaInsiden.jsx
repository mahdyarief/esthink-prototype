// ============================================================================
// Import Biaya Insiden dari Excel — unduh template, unggah, tinjau, lalu impor.
//
// Alurnya sengaja: pengguna TIDAK boleh mengimpor tanpa melihat dulu apa yang
// akan masuk. Biaya insiden mengalir ke Dampak Downtime dan TCO aset, jadi satu
// baris salah ketik berpindah diam-diam ke laporan keuangan. Karena itu tombol
// impor baru hidup setelah pratinjau dihitung, dan jumlah barisnya ditulis di
// tombolnya sendiri.
//
// Template berisi daftar kerja periode ini yang sudah terisi nomor tiket, plus
// lembar Petunjuk. Yang diisi pengguna hanya Biaya Pemulihan dan Kategori;
// kolom Selesai/Aset/Judul ikut supaya pengisi tahu tiket mana yang dihargai
// tanpa membuka Ticketing.
// ============================================================================
import { useState, useRef } from 'react'
import { X, FileSpreadsheet, Download, UploadCloud, CheckCircle2, Trash2, Loader2 } from 'lucide-react'
import { buildWorkbook } from '../lib/xlsx'
import { readXLSX, isXlsx } from '../lib/xlsxRead'
import { useFocusTrap } from '../lib/a11y'

const MAX_MB = 2
const COLS = [
  { key: 'code',     label: 'No. Tiket',        width: 14 },
  { key: 'amount',   label: 'Biaya Pemulihan',  width: 18 },
  { key: 'category', label: 'Kategori',         width: 16 },
  { key: 'note',     label: 'Catatan',          width: 28 },
  { key: 'closed',   label: 'Selesai',          width: 13 },
  { key: 'asset',    label: 'Aset',             width: 22 },
  { key: 'title',    label: 'Judul',            width: 44 },
]

const fmtSize = (n) => n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} kB` : `${(n / 1048576).toFixed(1)} MB`
const idr = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID')

/** Pecah satu baris CSV/TSV, menghormati tanda kutip. */
function splitLine(line) {
  const out = []; let cur = ''; let q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === ';' || c === ',' || c === '\t') { out.push(cur); cur = '' }
    else cur += c
  }
  out.push(cur)
  return out.map(s => s.trim())
}

export default function ImportBiayaInsiden({ periodeLabel, rows, categories, onImport, onClose }) {
  const ref = useFocusTrap(onClose)
  const fileRef = useRef(null)
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const [preview, setPreview] = useState(null)   // [{no, code, asset, amount, category, err}]
  const [drag, setDrag] = useState(false)

  // Baris yang asetnya belum diisi di tiket tidak bisa dibebankan, jadi tidak
  // ikut diturunkan — percuma dikirim ke orang yang mengisi invoice.
  const isian = rows.filter(r => r.status !== 'noasset')

  const unduhTemplate = () => {
    const bytes = buildWorkbook([
      {
        sheetName: 'Biaya Insiden',
        columns: COLS,
        rows: isian.map(r => ({
          code: r.code, amount: '', category: '', note: '',
          closed: String(r.closedAt).slice(0, 10),
          asset: r.targetName || '', title: r.title || '',
        })),
      },
      {
        sheetName: 'Petunjuk',
        filter: false,
        columns: [{ key: 'k', label: 'Kolom', width: 20 }, { key: 'v', label: 'Cara mengisi', width: 76 }],
        rows: [
          { k: 'No. Tiket', v: 'Sudah terisi. Jangan diubah — nomor inilah yang dicocokkan saat import.' },
          { k: 'Biaya Pemulihan', v: 'Angka rupiah, mis. 3200000. Boleh pakai titik. Isi 0 bila insiden tidak berbiaya.' },
          { k: 'Kategori', v: categories.join(' / ') + '. Kategori di luar daftar ini akan dibaca sebagai Lainnya.' },
          { k: 'Catatan', v: 'Opsional. Mis. nomor invoice atau nama vendor.' },
          { k: 'Selesai / Aset / Judul', v: 'Hanya keterangan agar mudah dikenali. Tidak ikut diimpor, boleh dibiarkan.' },
          { k: '', v: '' },
          { k: 'Catatan', v: 'Baris yang asetnya belum diisi di tiket tidak dapat dibebankan, jadi tidak ikut di lembar ini.' },
        ],
      },
    ])
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `template-biaya-insiden-${String(periodeLabel).toLowerCase().replace(/\s+/g, '-')}.xlsx`
    document.body.appendChild(a); a.click(); document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  /** Larik baris mentah → baris pratinjau beserta alasan bila ditolak. */
  const nilai = (grid) => {
    const byCode = Object.fromEntries(rows.map(r => [r.code, r]))
    const out = []
    for (const cells of grid) {
      const code = (cells[0] || '').trim()
      if (!code || /^no\.?\s*tiket$/i.test(code) || code.startsWith('#')) continue   // header & keterangan
      const r = byCode[code]
      const biaya = String(cells[1] ?? '').trim()
      const kat = (cells[2] || '').trim()
      const note = (cells[3] || '').trim()
      const n = Number(biaya.replace(/[^\d]/g, ''))
      let error = null
      if (!r) error = 'nomor tiket tidak ada di periode ini'
      else if (r.status === 'noasset') error = 'aset belum diisi di tiket'
      else if (biaya === '') error = 'biaya pemulihan kosong'
      else if (!(n >= 0)) error = 'biaya bukan angka'
      out.push({
        no: out.length + 1, code,
        asset: r?.targetName || '—', title: r?.title || '—',
        amount: error ? null : n,
        category: categories.find(c => c.toLowerCase() === kat.toLowerCase()) || (error ? '—' : 'Lainnya'),
        note, err: error,
      })
    }
    return out
  }

  const ambil = async (f) => {
    setErr(null); setPreview(null); setFile(null)
    if (!f) return
    if (!/\.(xlsx|csv|txt)$/i.test(f.name)) { setErr('Format tidak didukung. Gunakan .xlsx atau .csv.'); return }
    if (f.size > MAX_MB * 1024 * 1024) { setErr(`Ukuran berkas melebihi ${MAX_MB} MB.`); return }
    setFile(f); setBusy(true)
    try {
      const grid = isXlsx(f)
        ? await readXLSX(f)
        : (await f.text()).split(/\r?\n/).filter(l => l.trim()).map(splitLine)
      const hasil = nilai(grid)
      if (!hasil.length) { setErr('Tidak ada baris data yang terbaca di berkas ini.'); setFile(null) }
      else setPreview(hasil)
    } catch (e) {
      setErr(e.message || 'Berkas gagal dibaca.'); setFile(null)
    } finally { setBusy(false) }
  }

  const valid = (preview || []).filter(r => !r.err)
  const invalid = (preview || []).filter(r => r.err)

  const S = {
    box: { border: '1px solid var(--border-base)', borderRadius: 'var(--radius)', background: 'var(--bg-surface)' },
    th: { padding: '9px 12px', fontSize: 10.5, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase',
      color: '#fff', textAlign: 'left', whiteSpace: 'nowrap' },
    td: { padding: '9px 12px', fontSize: 12, borderBottom: '1px solid var(--border-dim)', whiteSpace: 'nowrap' },
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.55)', zIndex: 120, display: 'flex',
      alignItems: 'center', justifyContent: 'center', padding: 20 }}
      onClick={e => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div role="dialog" aria-modal="true" aria-label="Import Biaya Insiden dari Excel" ref={ref} tabIndex={-1}
        style={{ background: 'var(--bg-elevated)', borderRadius: 12, width: 660, maxWidth: '96vw', maxHeight: '92vh',
          display: 'flex', flexDirection: 'column', boxShadow: '0 24px 64px rgba(15,23,42,.28)' }}>

        <div style={{ padding: '20px 24px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>Import Biaya Insiden dari Excel</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-300)', marginTop: 4 }}>
              Unggah file .xlsx untuk meninjau hasil validasi sebelum mengimpor biaya · {periodeLabel}
            </div>
          </div>
          <button className="btn-icon-ghost" aria-label="Tutup" onClick={onClose}><X size={16} /></button>
        </div>

        <div style={{ padding: '16px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 'var(--radius)',
            background: 'var(--cyan-dim)', fontSize: 12, color: 'var(--text-200)', lineHeight: 1.55 }}>
            <span aria-hidden style={{ color: 'var(--cyan)', fontWeight: 700 }}>i</span>
            Pilih template, lalu file akan terunduh otomatis. Template sudah berisi tiket periode ini —
            cukup isi kolom Biaya Pemulihan dan Kategori.
          </div>

          <button onClick={unduhTemplate} style={{ ...S.box, padding: '12px 14px', display: 'flex', alignItems: 'center',
            gap: 10, cursor: 'pointer', textAlign: 'left', width: '100%' }}>
            <FileSpreadsheet size={17} style={{ color: 'var(--up)', flexShrink: 0 }} />
            <span style={{ flex: 1, fontSize: 13 }}>Template Excel (.xlsx)</span>
            <Download size={15} style={{ color: 'var(--cyan)' }} />
          </button>

          <div>
            <div style={{ fontSize: 11, color: 'var(--text-300)', marginBottom: 6 }}>Unggah File/Template Excel (.xlsx)</div>
            <div onDragOver={e => { e.preventDefault(); setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); ambil(e.dataTransfer.files?.[0]) }}
              onClick={() => fileRef.current?.click()}
              style={{ border: `1.5px dashed ${drag ? 'var(--cyan)' : 'var(--border-bright)'}`, borderRadius: 'var(--radius)',
                background: drag ? 'var(--cyan-dim)' : 'var(--bg-overlay)', padding: '26px 16px', textAlign: 'center', cursor: 'pointer' }}>
              <UploadCloud size={24} style={{ color: 'var(--cyan)' }} />
              <div style={{ fontSize: 13, color: 'var(--text-200)', marginTop: 8 }}>Tambahkan File</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-300)', marginTop: 2 }}>
                Atau <span style={{ color: 'var(--cyan)', fontWeight: 600 }}>Pilih File</span>
              </div>
              <div style={{ fontSize: 12, fontWeight: 600, marginTop: 8 }}>Maksimal {MAX_MB} MB</div>
              <input ref={fileRef} type="file" accept=".xlsx,.csv,.txt" style={{ display: 'none' }}
                onChange={e => { ambil(e.target.files?.[0]); e.target.value = '' }} />
            </div>
          </div>

          {file && (
            <div style={{ ...S.box, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
              {busy ? <Loader2 size={16} className="spin" style={{ color: 'var(--cyan)' }} />
                : <CheckCircle2 size={16} style={{ color: 'var(--up)' }} />}
              <span style={{ flex: 1, fontSize: 13 }}>{file.name}</span>
              <span style={{ fontSize: 11.5, color: 'var(--text-300)' }}>{fmtSize(file.size)}</span>
              <button className="btn-icon-ghost" aria-label="Hapus berkas"
                onClick={() => { setFile(null); setPreview(null); setErr(null) }}><Trash2 size={15} /></button>
            </div>
          )}

          {err && (
            <div style={{ padding: '10px 12px', borderRadius: 'var(--radius)', background: 'var(--down-dim)',
              border: '1px solid rgba(220,38,38,.25)', fontSize: 12.5, color: 'var(--down)' }}>{err}</div>
          )}

          {preview && (
            <>
              <div style={{ padding: '10px 12px', borderRadius: 'var(--radius)', fontSize: 12.5,
                background: invalid.length ? 'var(--warn-dim)' : 'var(--up-dim)',
                border: `1px solid ${invalid.length ? 'rgba(245,158,11,.3)' : 'rgba(20,184,166,.3)'}`,
                color: 'var(--text-100)' }}>
                <b>{valid.length} baris valid</b> · {invalid.length} baris tidak valid
                {invalid.length > 0 && ' — baris tidak valid dilewati, sisanya tetap bisa diimpor.'}
              </div>

              <div style={{ border: '1px solid var(--border-dim)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
                <div style={{ maxHeight: 250, overflow: 'auto' }}>
                  <div className="table-container">
                  <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead><tr style={{ background: 'var(--cyan)', position: 'sticky', top: 0 }}>
                      {['#', 'No. Tiket', 'Aset', 'Biaya Pemulihan', 'Kategori', 'Status'].map(h =>
                        <th key={h} style={S.th}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {preview.map(r => (
                        <tr key={r.no} style={{ background: r.err ? 'rgba(220,38,38,.06)' : undefined }}>
                          <td style={{ ...S.td, color: 'var(--text-300)' }}>{r.no}</td>
                          <td style={{ ...S.td, fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>{r.code}</td>
                          <td style={S.td}>{r.asset}</td>
                          <td style={{ ...S.td, fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>
                            {r.amount == null ? '—' : idr(r.amount)}</td>
                          <td style={S.td}>{r.category}</td>
                          <td style={S.td}>{r.err
                            ? <span style={{ color: 'var(--down)', fontSize: 11.5 }}>⚠ {r.err}</span>
                            : <span style={{ color: 'var(--up)', fontSize: 11.5 }}>✓ valid</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <div style={{ padding: '14px 24px 20px', display: 'flex', gap: 12, borderTop: '1px solid var(--border-dim)' }}>
          <button className="btn-outline" style={{ flex: 1 }} onClick={onClose} disabled={busy}>Batal</button>
          <button className="btn" style={{ flex: 2 }} disabled={!valid.length || busy}
            onClick={() => { onImport(valid.map(({ code, amount, category, note }) => ({ code, amount, category, note }))); onClose() }}>
            {valid.length ? `Import ${valid.length} Baris` : 'Import'}
          </button>
        </div>
      </div>
    </div>
  )
}
