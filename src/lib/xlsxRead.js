esp.define("lib/xlsxRead.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.isXlsx = void 0;
exports.readXLSX = readXLSX;
// ============================================================================
// Pembaca .xlsx minimal — tanpa dependensi, pasangan dari lib/xlsx.js.
//
// Dibutuhkan karena template import sekarang berupa .xlsx: percuma memberi
// pengguna berkas Excel kalau yang bisa diunggah balik hanya CSV. Yang dibaca
// cukup satu sheet pertama menjadi larik baris berisi teks — import kita memang
// hanya butuh itu; rumus, format, dan gaya sel diabaikan.
//
// Dua bentuk berkas harus ditangani:
//   • buatan lib/xlsx.js  — ZIP metode STORE, teks sel inlineStr
//   • hasil simpan Excel  — ZIP metode DEFLATE, teks sel lewat sharedStrings
// Karena itu ada jalur dekompresi (DecompressionStream) dan jalur tabel string.
// ============================================================================

const dec = new TextDecoder();

// ── ZIP ─────────────────────────────────────────────────────────────────────
/** Cari End Of Central Directory, dibaca mundur karena panjang komentar bebas. */
function findEOCD(b) {
  for (let i = b.length - 22; i >= 0 && i > b.length - 22 - 65536; i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) return i;
  }
  return -1;
}

/** Daftar isi arsip: nama → {method, offset, size}. */
function entries(b) {
  const eocd = findEOCD(b);
  if (eocd < 0) throw new Error('Berkas ini bukan .xlsx yang utuh.');
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = {};
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    out[name] = {
      method,
      csize,
      local
    };
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}
async function inflate(bytes) {
  // deflate-raw: isi ZIP tidak memakai pembungkus zlib.
  const ds = new DecompressionStream('deflate-raw');
  const buf = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
  return new Uint8Array(buf);
}

/** Isi satu berkas di dalam arsip sebagai teks. */
async function fileText(b, ent) {
  if (!ent) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // Header lokal: 30 byte tetap + nama + extra. Panjang nama/extra di sini bisa
  // berbeda dari yang di central directory, jadi dibaca ulang.
  const nameLen = dv.getUint16(ent.local + 26, true);
  const extraLen = dv.getUint16(ent.local + 28, true);
  const start = ent.local + 30 + nameLen + extraLen;
  const raw = b.subarray(start, start + ent.csize);
  if (ent.method === 0) return dec.decode(raw);
  if (ent.method === 8) return dec.decode(await inflate(raw));
  throw new Error(`Kompresi ZIP tidak dikenal (metode ${ent.method}).`);
}

// ── XML sheet ───────────────────────────────────────────────────────────────
const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&'); // terakhir, supaya &amp;lt; tidak jadi '<'

/** Seluruh teks di dalam potongan XML, tag dibuang. */
const textOf = xml => {
  const m = xml.match(/<t[^>]*>([\s\S]*?)<\/t>/g);
  if (!m) return '';
  return m.map(x => unesc(x.replace(/^<t[^>]*>/, '').replace(/<\/t>$/, ''))).join('');
};

/** "BC" → 55. Dipakai agar sel kosong tidak menggeser kolom. */
function colIndex(ref) {
  const letters = String(ref).match(/^[A-Z]+/)?.[0] || 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/**
 * Baca sheet pertama sebuah .xlsx menjadi larik baris berisi string.
 * Baris dan kolom kosong di tengah tetap dipertahankan supaya posisi kolom
 * tidak bergeser; baris kosong di ujung bawah dibuang.
 */
async function readXLSX(file) {
  const b = new Uint8Array(await file.arrayBuffer());
  const list = entries(b);
  const sheetName = Object.keys(list).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  if (!sheetName) throw new Error('Tidak ada lembar kerja di berkas ini.');
  const shared = [];
  const sharedXml = await fileText(b, list['xl/sharedStrings.xml']);
  if (sharedXml) {
    for (const si of sharedXml.match(/<si>[\s\S]*?<\/si>/g) || []) shared.push(textOf(si));
  }
  const xml = await fileText(b, list[sheetName]);
  const rows = [];
  for (const rowXml of xml.match(/<row[^>]*>[\s\S]*?<\/row>/g) || []) {
    const cells = [];
    for (const cXml of rowXml.match(/<c[^>]*\/>|<c[^>]*>[\s\S]*?<\/c>/g) || []) {
      const ref = cXml.match(/\sr="([A-Z]+\d+)"/)?.[1];
      const type = cXml.match(/\st="(\w+)"/)?.[1];
      let val = '';
      if (type === 'inlineStr') val = textOf(cXml);else if (type === 's') {
        const i = Number(cXml.match(/<v>(\d+)<\/v>/)?.[1]);
        val = shared[i] ?? '';
      } else {
        const v = cXml.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        val = v == null ? '' : unesc(v);
      }
      const at = ref ? colIndex(ref) : cells.length;
      while (cells.length < at) cells.push('');
      cells[at] = String(val).trim();
    }
    rows.push(cells);
  }
  while (rows.length && rows[rows.length - 1].every(c => !c)) rows.pop();
  return rows;
}

/** Berkas ini .xlsx atau bukan — dipakai untuk memilih pembaca. */
const isXlsx = file => /\.xlsx$/i.test(file?.name || '');
exports.isXlsx = isXlsx;
});
