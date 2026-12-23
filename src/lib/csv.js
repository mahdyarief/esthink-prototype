esp.define("lib/csv.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.downloadCSV = downloadCSV;
exports.toCSV = toCSV;
exports.csvCell = csvCell;
exports.csvText = csvText;
// Client-side CSV export. Builds a CSV string from rows and triggers a browser download.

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
