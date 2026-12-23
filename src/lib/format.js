esp.define("lib/format.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.todayUTC = exports.num = exports.fmtHM = exports.fmtDateTime = void 0;
// Display formatters. DB returns timestamptz in UTC; the app shows WIB (Asia/Jakarta).

// ISO timestamp -> "HH:MM" in WIB (e.g. "14:22")
const fmtHM = iso => {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  });
};

// ISO timestamp -> "YYYY-MM-DD HH:MM" in WIB (e.g. "2026-05-24 08:47")
exports.fmtHM = fmtHM;
const fmtDateTime = iso => {
  if (!iso) return '';
  // sv-SE locale yields "YYYY-MM-DD HH:MM:SS"; trim seconds.
  return new Date(iso).toLocaleString('sv-SE', {
    timeZone: 'Asia/Jakarta'
  }).slice(0, 16);
};
exports.fmtDateTime = fmtDateTime;

// Angka format Indonesia; nilai kosong menjadi 0.
const num = n => Number(n || 0).toLocaleString('id-ID');
exports.num = num;

// Tanggal UTC "YYYY-MM-DD". Bukan todayISO di intelFilter.js, yang memakai waktu setempat.
const todayUTC = () => new Date().toISOString().slice(0, 10);
exports.todayUTC = todayUTC;
});
