esp.define("lib/driverScoring.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.fmtRate = exports.exposure = exports.UNIT_PAPARAN_KM = exports.DEFAULT_SCORING = exports.BOBOT_VERSI = exports.BOBOT = void 0;
exports.loadScoring = loadScoring;
exports.rate = rate;
exports.resetScoring = resetScoring;
exports.saveScoring = saveScoring;
exports.scoreOf = scoreOf;
exports.statusOf = statusOf;
exports.violationPoints = violationPoints;
// ============================================================================
// Ambang, bobot, dan band Driver Safety Score (ESOPT Fleet).
//
// Acuan: FR-FL-042 "Komponen skor dan threshold dapat dikonfigurasi" dan
// FIN-L1-FL-07 "Skor = 100 − (Total Skor Pelanggaran Berbobot ÷ Unit Paparan)".
// PRD sengaja tidak menyebut angkanya. Pembagiannya di sini: BOBOT adalah
// standar produk (dikunci, sama untuk semua tenant), sedangkan unit paparan,
// band status, dan sampel minimum adalah kebijakan tenant yang dapat diubah
// dari layar Pengaturan Skor & Status.
//
// Kenapa dibagi Unit Paparan: tanpa itu, 2 kali ngebut dalam 1.420 km dianggap
// setara dengan 3 kali dalam 760 km, sehingga pengemudi berjarak jauh selalu
// terlihat lebih buruk. Prototype: disimpan di localStorage per tenant.
// ============================================================================
const KEY = tid => `atlasone_driver_scoring_${tid ?? 'anon'}`;

// ── Bobot pelanggaran — STANDAR PRODUK, bukan isian tenant ─────────────────
// Bobot menentukan urutan antar pengemudi, jadi membiarkannya berbeda-beda per
// tenant membuat angka lintas armada tidak dapat dibandingkan dan mengundang
// tawar-menawar ("kecilkan bobot ngebut di tempat kami"). Nilainya dikunci di
// sini dan di backend; yang boleh berbeda per tenant hanyalah band status.
// Perubahan bobot = perubahan versi skor, bukan pengaturan.
const BOBOT = exports.BOBOT = Object.freeze({
  speeding: 10,
  // paling berbahaya
  braking: 4,
  accel: 3,
  corner: 3,
  idle10: 1 // per 10 menit idle
});
const BOBOT_VERSI = exports.BOBOT_VERSI = 'bobot-v1';

// Unit paparan — STANDAR, bukan isian tenant. Ini satuan pelaporan (seperti
// konsumsi BBM yang selalu ditulis L/100km), bukan kebijakan. Menggesernya
// memindahkan skor SELURUH pengemudi tanpa ada perubahan perilaku, sehingga
// band yang sudah dikalibrasi langsung tidak berlaku.
const UNIT_PAPARAN_KM = exports.UNIT_PAPARAN_KM = 100;
const DEFAULT_SCORING = exports.DEFAULT_SCORING = {
  // ── Ambang deteksi event (dipakai pipeline telematik saat produksi) ──────
  speedTolKmh: 5,
  // toleransi di atas batas kecepatan
  speedMinSec: 10,
  // durasi minimal agar dihitung satu pelanggaran
  brakeG: 0.35,
  // perlambatan pengereman keras
  accelG: 0.30,
  // percepatan akselerasi keras
  cornerG: 0.35,
  // percepatan lateral belokan keras
  idleMaxKmh: 3,
  // kecepatan maksimum saat dianggap diam
  idleMinMin: 3,
  // durasi minimal idle berturut-turut

  // ── Band status & sampel minimum (kebijakan tenant) ─────────────────────
  bandGood: 90,
  bandWarn: 75,
  minKm: 200,
  // di bawah ini skor N/A — sampel terlalu kecil
  periodDays: 30
};
function loadScoring(tid) {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(tid)) || 'null');
    if (raw && typeof raw === 'object') return {
      ...DEFAULT_SCORING,
      ...raw
    };
  } catch {}
  return {
    ...DEFAULT_SCORING
  };
}
function saveScoring(tid, cfg) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(cfg));
  } catch {}
  return cfg;
}
function resetScoring(tid) {
  try {
    localStorage.removeItem(KEY(tid));
  } catch {}
  return {
    ...DEFAULT_SCORING
  };
}

/** Jarak tempuh dinyatakan dalam unit paparan (per 100 km). */
const exposure = d => (d.distance || 0) / UNIT_PAPARAN_KM;

/** Laju kejadian per unit paparan. null bila jarak belum terukur. */
exports.exposure = exposure;
function rate(count, d) {
  const e = exposure(d);
  return e > 0 ? count / e : null;
}

/** Total Skor Pelanggaran Berbobot (FIN-L1-FL-07) — memakai bobot standar. */
function violationPoints(d) {
  return (d.speeding || 0) * BOBOT.speeding + (d.braking || 0) * BOBOT.braking + (d.accel || 0) * BOBOT.accel + (d.cornering || 0) * BOBOT.corner + (d.idle || 0) / 10 * BOBOT.idle10;
}

/** Skor 0-100, atau null bila jarak di bawah sampel minimum (tampil N/A). */
function scoreOf(d, c) {
  const e = exposure(d);
  if (!d.distance || d.distance < c.minKm || e <= 0) return null;
  const raw = 100 - violationPoints(d) / e;
  return Math.round(Math.max(0, Math.min(100, raw)) * 10) / 10;
}

/** good | warn | poor | na */
function statusOf(score, c) {
  if (score === null || score === undefined) return 'na';
  return score >= c.bandGood ? 'good' : score >= c.bandWarn ? 'warn' : 'poor';
}
const fmtRate = r => r === null ? '—' : r.toFixed(r < 10 ? 2 : 1);
exports.fmtRate = fmtRate;
});
