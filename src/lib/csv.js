esp.define("lib/csv.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.downloadCSV = downloadCSV;
exports.toCSV = toCSV;
exports.csvCell = csvCell;
exports.csvText = csvText;
exports.parseCSV = parseCSV;
// Client-side CSV parse/export. parseCSV reads CSV text into a grid of trimmed strings.

function toCSV(rows, columns) {
  if (!rows || !rows.length) return '';
  const cols = columns ?? Object.keys(rows[0]);
  const esc = v => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = cols.map(c => typeof c === 'object' ? c.label : c).join(',');
  const keys = cols.map(c => typeof c === 'object' ? c.key : c);
  const body = rows.map(r => keys.map(k => esc(r[k])).join(',')).join('\n');
  return `${header}\n${body}`;
}
// Ekspor ESTHINK: baris berupa larik; `;` ikut dikutip karena Excel Indonesia memakainya sebagai pemisah.
function csvCell(v) {
  const s = v == null ? '' : String(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function csvText(rows, separator = ',') {
  return rows.map(r => r.map(csvCell).join(separator)).join('\n');
}
function parseCSV(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let q = false;
  text = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true; else if (c === ',' || c === ';' || c === '\t') {
      row.push(cur.trim());
      cur = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur.trim());
      cur = '';
      rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur.trim());
  rows.push(row);
  return rows;
}
function downloadCSV(filename, rows, columns) {
  const csv = toCSV(rows, columns);
  const blob = new Blob(['﻿' + csv], {
    type: 'text/csv;charset=utf-8;'
  }); // BOM for Excel
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
});
