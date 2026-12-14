esp.define("lib/periode.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.PERIODE_DEFAULT = void 0;
exports.asOfLabel = asOfLabel;
Object.defineProperty(exports, "asOfPeriod", {
  enumerable: true,
  get: function () {
    return _finance.asOfPeriod;
  }
});
exports.currentPeriode = currentPeriode;
exports.getPeriode = getPeriode;
exports.onPeriodeChange = onPeriodeChange;
exports.periodeLabel = periodeLabel;
Object.defineProperty(exports, "periodeOptions", {
  enumerable: true,
  get: function () {
    return _finance.periodeOptions;
  }
});
exports.setPeriode = setPeriode;
var _finance = require("./finance");
/**
 * Periode acuan finansial — satu nilai untuk SEMUA halaman finansial
 * (Pengaturan Keuangan, Dashboard Finansial, tab Finansial Asset Registry,
 * Kontrak SLA). Sebelumnya tiap halaman menyimpan tanggalnya sendiri, jadi
 * Nilai Buku di dua halaman bisa berbeda hanya karena beda tanggal acuan.
 *
 * Tanggal acuan = AKHIR BULAN periode terpilih (lihat asOfPeriod).
 */
const KEY = 'atlasone_fin_periode';
const EVT = 'atlasone:periode';

/** Periode bawaan. Di prototype = bulan terakhir yang punya data downtime/SLA. */
const PERIODE_DEFAULT = exports.PERIODE_DEFAULT = '2026-05';
function currentPeriode(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
function getPeriode() {
  try {
    const v = localStorage.getItem(KEY);
    if (v && /^\d{4}-\d{2}$/.test(v)) return v;
  } catch {/* storage diblokir — pakai bawaan */}
  return PERIODE_DEFAULT;
}
function setPeriode(ym) {
  try {
    localStorage.setItem(KEY, ym);
  } catch {/* abaikan */}
  try {
    window.dispatchEvent(new Event(EVT));
  } catch {/* abaikan */}
}

/** Dengarkan perubahan periode dari halaman/tab lain. */
function onPeriodeChange(fn) {
  const h = () => fn(getPeriode());
  window.addEventListener(EVT, h);
  window.addEventListener('storage', h);
  return () => {
    window.removeEventListener(EVT, h);
    window.removeEventListener('storage', h);
  };
}
function periodeLabel(ym) {
  const d = (0, _finance.asOfPeriod)(ym);
  return d.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric'
  });
}

/** Label tanggal acuan siap tampil, mis. "31 Mei 2026". */
function asOfLabel(ym) {
  return (0, _finance.asOfPeriod)(ym).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}
});
