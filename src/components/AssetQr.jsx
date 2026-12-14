// Kode QR aset untuk prototype. Polanya dibuat dari kode aset supaya tetap sama
// setiap kali ditampilkan, tetapi INI BUKAN kode QR yang bisa dipindai — hanya
// contoh tampilan label. Di produk sebenarnya kode QR berisi tautan halaman aset.
const N = 21
const finder = (r, c) => {
  const inBox = (r0, c0) => r >= r0 && r < r0 + 7 && c >= c0 && c < c0 + 7
  const cell = (r0, c0) => { const y = r - r0, x = c - c0; return y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4) }
  if (inBox(0, 0)) return cell(0, 0)
  if (inBox(0, N - 7)) return cell(0, N - 7)
  if (inBox(N - 7, 0)) return cell(N - 7, 0)
  return null
}
function cells(seed) {
  let h = 2166136261
  for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) }
  const out = []
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const f = finder(r, c)
    h = Math.imul(h ^ (h >>> 13), 1274126177) + r * 31 + c
    if (f === null ? ((h >>> 8) & 3) < 2 : f) out.push([r, c])
  }
  return out
}
export const assetUrl = (code) => `esopt.app/a/${String(code || '').toLowerCase()}`

export function QrImage({ code, size = 120 }) {
  return (
    <svg width={size} height={size} viewBox={`-1 -1 ${N + 2} ${N + 2}`} role="img" aria-label={`Kode QR ${code}`} style={{ background:'#fff', borderRadius:4, flexShrink:0 }}>
      {cells(assetUrl(code)).map(([r, c]) => <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#111827"/>)}
    </svg>
  )
}

/** Label siap cetak: QR + kode + nama + lokasi. Selalu terang karena akan dicetak. */
export function QrLabel({ code, name, loc }) {
  return (
    <div style={{ display:'flex', gap:10, alignItems:'center', background:'#fff', color:'#111827', border:'1px solid #d1d5db', borderRadius:6, padding:10, width:280 }}>
      <QrImage code={code} size={84}/>
      <div style={{ minWidth:0 }}>
        <div style={{ fontFamily:'var(--font-mono)', fontSize:13, fontWeight:700 }}>{code}</div>
        <div style={{ fontSize:11.5, lineHeight:1.35 }}>{name}</div>
        <div style={{ fontSize:10, color:'#6b7280', lineHeight:1.35 }}>{loc || 'Lokasi belum ditautkan'}</div>
        <div style={{ fontSize:8.5, color:'#9ca3af', fontFamily:'var(--font-mono)', marginTop:3 }}>{assetUrl(code)}</div>
      </div>
    </div>
  )
}
