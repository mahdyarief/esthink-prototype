esp.define("lib/xlsx.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.buildWorkbook = buildWorkbook;
exports.buildXLSX = buildXLSX;
exports.downloadXLSX = downloadXLSX;
// ============================================================================
// Penulis .xlsx minimal — tanpa dependensi.
//
// Kenapa tidak CSV: CSV kehilangan tipe kolom, lebar kolom, dan header. Kenapa
// tidak tabel HTML ber-ekstensi .xls (pola lama di CERT_XLS_TEMPLATE): Excel
// modern memunculkan peringatan "format berbeda dari ekstensi" setiap kali
// dibuka, dan berkasnya bukan xlsx sungguhan — merepotkan kalau hasil ekspor
// dikirim ke pihak lain.
//
// Sebuah .xlsx adalah arsip ZIP berisi XML. Di sini ZIP ditulis dengan metode
// STORE (tanpa kompresi) supaya tidak perlu implementasi deflate; Excel
// menerimanya. Teks sel memakai inlineStr agar tidak perlu tabel sharedStrings.
// ============================================================================

const enc = new TextEncoder();

// ── CRC32 (dibutuhkan header ZIP) ───────────────────────────────────────────
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ c >>> 8;
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// ── ZIP (store) ─────────────────────────────────────────────────────────────
function zip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const data = enc.encode(f.data);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // versi minimum
    lv.setUint16(6, 0, true); // flags
    lv.setUint16(8, 0, true); // metode 0 = store
    lv.setUint16(10, 0, true); // waktu
    lv.setUint16(12, 0x2821, true); // tanggal (2000-01-01)
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true); // ukuran terkompresi
    lv.setUint32(22, data.length, true); // ukuran asli
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // panjang extra
    local.set(nameBytes, 30);
    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // versi pembuat
    cv.setUint16(6, 20, true); // versi minimum
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x2821, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true); // posisi header lokal
    cd.set(nameBytes, 46);
    chunks.push(local, data);
    central.push(cd);
    offset += local.length + data.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const total = offset + cdSize + end.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  for (const c of central) {
    out.set(c, p);
    p += c.length;
  }
  out.set(end, p);
  return out;
}

// ── XML ─────────────────────────────────────────────────────────────────────
const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
// Excel menolak karakter kontrol; buang sebelum sempat merusak berkas.
.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
const colName = n => {
  let s = '';
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s;
  return s;
};

// Tanggal "2026-10-26" atau "2026-10-26 14:05" / ISO → nomor seri Excel.
// Komponen dibaca apa adanya (tanpa geser zona waktu): nilai yang masuk ke sini
// sudah dalam zona waktu tenant.
function excelSerial(v) {
  const m = String(v ?? '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  return ms / 86400000 + 25569;
}

// Indeks gaya di cellXfs (lihat STYLES).
const S_TEXT = 0,
  S_HEAD = 1,
  S_DATE = 2,
  S_DATETIME = 3,
  S_IDR = 4,
  S_DEC1 = 5,
  S_DEC2 = 6,
  S_INT = 7,
  S_LABEL = 8;
const NUM_STYLE = {
  idr: S_IDR,
  int: S_INT,
  '1': S_DEC1,
  '2': S_DEC2
};

/**
 * Bangun satu sheet.
 * columns: [{ key, label, width?, type?, fmt? }]
 *   type: 'text' (default) | 'number' | 'date' | 'datetime'
 *   fmt (khusus number): 'int' | '1' | '2' | 'idr' — tanpa fmt angka tampil apa adanya
 * opsi: { filter = true, labelCol = false } — labelCol menebalkan kolom pertama (sheet Info)
 */
function sheetXml(columns, rows, {
  filter = true,
  labelCol = false
} = {}) {
  const cols = columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width ?? 18}" customWidth="1"/>`).join('');
  const header = `<row r="1" ht="20" customHeight="1">` + columns.map((c, i) => `<c r="${colName(i + 1)}1" s="${S_HEAD}" t="inlineStr"><is><t>${esc(c.label)}</t></is></c>`).join('') + `</row>`;
  const teks = (ref, st, v) => `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const body = rows.map((r, ri) => {
    const cells = columns.map((c, ci) => {
      const ref = `${colName(ci + 1)}${ri + 2}`;
      const v = r[c.key];
      const kosong = v == null || v === '';
      if (c.type === 'number') {
        const st = NUM_STYLE[c.fmt] ?? S_TEXT;
        if (kosong) return `<c r="${ref}" s="${st}"/>`;
        // Nilai yang bukan angka (mis. baris "Tidak ada data") tetap ditulis
        // sebagai teks, bukan dibuang diam-diam.
        return Number.isNaN(Number(v)) ? teks(ref, S_TEXT, v) : `<c r="${ref}" s="${st}"><v>${Number(v)}</v></c>`;
      }
      if (c.type === 'date' || c.type === 'datetime') {
        const st = c.type === 'date' ? S_DATE : S_DATETIME;
        if (kosong) return `<c r="${ref}" s="${st}"/>`;
        const n = excelSerial(v);
        return n == null ? teks(ref, S_TEXT, v) : `<c r="${ref}" s="${st}"><v>${n}</v></c>`;
      }
      const st = labelCol && ci === 0 ? S_LABEL : S_TEXT;
      return kosong ? `<c r="${ref}" s="${st}"/>` : teks(ref, st, v);
    }).join('');
    return `<row r="${ri + 2}">${cells}</row>`;
  }).join('');
  const lastCol = colName(columns.length);
  const lastRow = rows.length + 1;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${cols}</cols>
<sheetData>${header}${body}</sheetData>
${filter ? `<autoFilter ref="A1:${lastCol}${lastRow}"/>` : ''}
</worksheet>`;
}
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3">
<numFmt numFmtId="164" formatCode="dd/mm/yyyy"/>
<numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/>
<numFmt numFmtId="166" formatCode="0.0"/>
</numFmts>
<fonts count="3">
<font><sz val="11"/><name val="Arial"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
<font><b/><sz val="11"/><name val="Arial"/></font>
</fonts>
<fills count="3">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF1E3ABA"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="9">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
const sheetSafeName = (n, i) => String(n || `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || `Sheet${i + 1}`;

/**
 * Bangun berkas .xlsx berisi satu atau beberapa sheet → Uint8Array.
 * sheets: [{ sheetName, columns, rows, filter?, labelCol? }]
 */
function buildWorkbook(sheets) {
  const names = sheets.map((s, i) => sheetSafeName(s.sheetName, i));
  return zip([{
    name: '[Content_Types].xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n')}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`
  }, {
    name: '_rels/.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  }, {
    name: 'xl/workbook.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
</workbook>`
  }, {
    name: 'xl/_rels/workbook.xml.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n')}
<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  }, {
    name: 'xl/styles.xml',
    data: STYLES
  }, ...sheets.map((s, i) => ({
    name: `xl/worksheets/sheet${i + 1}.xml`,
    data: sheetXml(s.columns, s.rows, s)
  }))]);
}

/** Bangun berkas .xlsx satu sheet → Uint8Array. */
function buildXLSX({
  sheetName = 'Sheet1',
  columns,
  rows
}) {
  return buildWorkbook([{
    sheetName,
    columns,
    rows
  }]);
}

/** Bangun lalu picu unduhan di browser. */
function downloadXLSX(filename, sheet) {
  const bytes = buildXLSX(sheet);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
});
