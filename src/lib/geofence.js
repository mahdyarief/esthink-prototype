esp.define("lib/geofence.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.fmtMeter = exports.CUKUP_BESAR_PX = exports.CORRIDOR_MIN_M = exports.CORRIDOR_MAX_M = exports.CORRIDOR_DEFAULT_M = exports.CIRCLE_MIN_M = exports.CIRCLE_MAX_M = exports.CIRCLE_DEFAULT_M = void 0;
exports.geofenceCheck = geofenceCheck;
exports.geofenceLabel = geofenceLabel;
exports.geofenceType = void 0;
exports.geofencesOf = geofencesOf;
exports.isCorridor = exports.isCircle = void 0;
exports.isOutside = isOutside;
exports.menyimpang = menyimpang;
exports.meterBetween = meterBetween;
exports.meterToPath = meterToPath;
exports.meterToPx = void 0;
exports.meterToSegment = meterToSegment;
// ============================================================================
// Geofence — bentuk area dan aturan "di dalam / di luar".
//
// Satu berkas supaya aturannya tidak pernah bercabang: dipakai penggambar di
// form, peta Live Map, dan nanti evaluator di BE. Begitu aturan jarak ditulis
// dua kali, lingkaran di layar dan keputusan sistem akan berbeda pada kasus
// batas — dan itu jenis selisih yang paling sulit dijelaskan ke pelanggan.
//
// Dua bentuk:
//   • circle   — titik pusat + radius. Untuk gudang, pool, titik bongkar-muat.
//   • corridor — pita selebar X meter sepanjang rute trip. Untuk menjawab
//                "kendaraan menyimpang dari jalur atau tidak", yang justru
//                lebih sering ditanyakan saat trip berjalan daripada
//                "sudah sampai atau belum".
// ============================================================================

const CIRCLE_MIN_M = exports.CIRCLE_MIN_M = 50;
const CIRCLE_MAX_M = exports.CIRCLE_MAX_M = 20000;
const CIRCLE_DEFAULT_M = exports.CIRCLE_DEFAULT_M = 500;

// Koridor dinyatakan sebagai LEBAR TOTAL pita, bukan jarak dari garis tengah:
// "koridor 300 meter" lebih mudah disepakati daripada "toleransi 150 meter ke
// kiri dan kanan". Pembagian duanya urusan hitungan, bukan urusan pengguna.
const CORRIDOR_MIN_M = exports.CORRIDOR_MIN_M = 100;
const CORRIDOR_MAX_M = exports.CORRIDOR_MAX_M = 5000;
const CORRIDOR_DEFAULT_M = exports.CORRIDOR_DEFAULT_M = 400;

/**
 * Semua geofence milik satu trip, selalu berupa array.
 * Satu trip boleh punya beberapa area (mis. area muat, koridor rute, area
 * bongkar). Data lama hanya punya satu `geofence`; dibaca sebagai array satu
 * isi supaya semua layar cukup memakai satu cara membaca.
 */
function geofencesOf(t) {
  if (!t) return [];
  if (Array.isArray(t.geofences)) return t.geofences.filter(Boolean);
  return t.geofence ? [t.geofence] : [];
}

/** Bentuk sebuah geofence. Data lama tanpa `type` adalah lingkaran. */
const geofenceType = g => !g ? null : g.type || (g.lat != null ? 'circle' : null);
exports.geofenceType = geofenceType;
const isCircle = g => geofenceType(g) === 'circle';
exports.isCircle = isCircle;
const isCorridor = g => geofenceType(g) === 'corridor';

// ── Geometri ────────────────────────────────────────────────────────────────
exports.isCorridor = isCorridor;
const R = 6371000;
const rad = d => d * Math.PI / 180;

/** Jarak dua titik [lat, lon] dalam meter. */
function meterBetween(a, b) {
  const dLat = rad(b[0] - a[0]),
    dLon = rad(b[1] - a[1]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/**
 * Jarak titik ke ruas garis, dalam meter.
 * Lat/lon diproyeksikan datar lebih dulu (equirectangular) dengan skala bujur
 * dikoreksi menurut lintangnya. Untuk ruas sepanjang puluhan kilometer di
 * Indonesia, selisihnya jauh di bawah lebar koridor mana pun — jadi tidak perlu
 * proyeksi yang lebih mahal.
 */
function meterToSegment(p, a, b) {
  const lat0 = rad((a[0] + b[0]) / 2);
  const x = ll => rad(ll[1]) * Math.cos(lat0) * R;
  const y = ll => rad(ll[0]) * R;
  const px = x(p),
    py = y(p),
    ax = x(a),
    ay = y(a),
    bx = x(b),
    by = y(b);
  const dx = bx - ax,
    dy = by - ay;
  const len2 = dx * dx + dy * dy;
  // Ruas sepanjang nol: jatuh kembali ke jarak antar-titik.
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t)); // dijepit supaya tidak keluar ruas
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Jarak titik ke jalur (rangkaian ruas), dalam meter. */
function meterToPath(p, path) {
  if (!path || path.length === 0) return null;
  if (path.length === 1) return meterBetween(p, path[0]);
  let min = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const d = meterToSegment(p, path[i], path[i + 1]);
    if (d < min) min = d;
  }
  return min;
}

/**
 * Seberapa jauh sebuah posisi dari batas area.
 * Mengembalikan { inside, jarak, batas } — `jarak` adalah jarak ke pusat
 * (lingkaran) atau ke garis tengah jalur (koridor), `batas` adalah angka
 * pembandingnya. Null bila geofence atau posisinya tidak lengkap.
 */
function geofenceCheck(pos, g) {
  if (!pos || !g) return null;
  if (isCircle(g)) {
    if (g.lat == null || !g.radius_m) return null;
    const jarak = meterBetween(pos, [Number(g.lat), Number(g.lon)]);
    return {
      inside: jarak <= Number(g.radius_m),
      jarak,
      batas: Number(g.radius_m)
    };
  }
  if (isCorridor(g)) {
    if (!g.path?.length || !g.width_m) return null;
    const jarak = meterToPath(pos, g.path.map(p => [Number(p[0]), Number(p[1])]));
    const batas = Number(g.width_m) / 2; // lebar total → setengah ke tiap sisi
    return {
      inside: jarak <= batas,
      jarak,
      batas
    };
  }
  return null;
}

/**
 * Apakah posisi di luar area ini berarti MASALAH.
 * Sejak satu trip boleh punya beberapa area, artinya dibedakan per bentuk:
 *   • koridor   — kendaraan wajib di dalam selama trip; di luar = menyimpang.
 *   • lingkaran — tempat yang dituju (area muat/bongkar). Selama di jalan,
 *                 kendaraan memang di luar area tujuan; itu bukan pelanggaran.
 * Dipakai Detail Trip dan Live Map supaya warna merahnya punya arti yang sama.
 */
function menyimpang(pos, g) {
  if (!isCorridor(g)) return false;
  const c = geofenceCheck(pos, g);
  return c ? !c.inside : false;
}

/** true bila posisi berada DI LUAR area. Null bila tidak bisa dinilai. */
function isOutside(pos, g) {
  const c = geofenceCheck(pos, g);
  return c ? !c.inside : null;
}

// ── Tampilan ────────────────────────────────────────────────────────────────
const fmtMeter = m => Number(m) >= 1000 ? `${(Number(m) / 1000).toLocaleString('id-ID', {
  maximumFractionDigits: 1
})} km` : `${Math.round(Number(m))} m`;

/** Ringkasan satu baris untuk ditampilkan di form dan tooltip. */
exports.fmtMeter = fmtMeter;
function geofenceLabel(g) {
  if (isCircle(g) && g.lat != null && g.radius_m) {
    return `${g.label ? `${g.label} · ` : ''}Lingkaran ${fmtMeter(g.radius_m)} · ${Number(g.lat).toFixed(4)}, ${Number(g.lon).toFixed(4)}`;
  }
  if (isCorridor(g) && g.path?.length && g.width_m) {
    return `${g.label ? `${g.label} · ` : ''}Koridor rute ${fmtMeter(g.width_m)} · ${g.path.length} titik`;
  }
  return null;
}

/**
 * Lebar sebuah jarak meter di layar, dalam piksel.
 * Dipakai memutuskan sebuah area layak digambar atau belum: lingkaran 500 m
 * pada zoom provinsi kurang dari satu piksel — digambar pun tidak terlihat,
 * tetapi membuat orang mengira areanya tidak ada.
 */
const meterToPx = (lat, meters, zoom) => meters / (156543.03392 * Math.cos(lat * Math.PI / 180) / Math.pow(2, zoom));
exports.meterToPx = meterToPx;
const CUKUP_BESAR_PX = exports.CUKUP_BESAR_PX = 7;
});
