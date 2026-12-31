esp.define("lib/intelFilter.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.addDays = exports.MAX_RANGE_DAYS = exports.MAX_POINTS = exports.INTERVALS = exports.COMPARISONS = void 0;
exports.buildSeries = buildSeries;
exports.comparisonRange = comparisonRange;
exports.comparisonsFor = void 0;
exports.defaultInterval = defaultInterval;
exports.intervalById = exports.fmtTanggal = exports.delta = void 0;
exports.intervalOptions = intervalOptions;
exports.rangeDays = exports.pointCount = exports.maxDaysFor = void 0;
exports.ringkas = ringkas;
exports.todayISO = exports.toISO = void 0;
// Aturan filter halaman Intelligence (PRD FR-C01 & FR-J02), dipakai bersama
// oleh Overview, Sales & Conversion, dan Service & Queue.
//
// Rentang tanggal menjawab "periode mana", interval menjawab "sedetail apa
// periode itu dipecah". Keduanya saling membatasi: satu series dibatasi
// MAX_POINTS titik agar grafik tetap terbaca dan ringan di browser. Jumlah
// titik per hari mengikuti dukungan BE (15 menit = 96 titik/hari), dihitung
// atas hari penuh — bukan atas jam operasional.

const MAX_POINTS = exports.MAX_POINTS = 200;
const MAX_RANGE_DAYS = exports.MAX_RANGE_DAYS = 90;
const INTERVALS = exports.INTERVALS = [{
  id: '15m',
  label: '15 menit',
  perDay: 96
}, {
  id: '1h',
  label: 'Per jam',
  perDay: 24
}, {
  id: '1d',
  label: 'Per hari',
  perDay: 1
}, {
  id: '1w',
  label: 'Per minggu',
  perDay: 1 / 7
}, {
  id: '1mo',
  label: 'Per bulan',
  perDay: 1 / 30
}];
const intervalById = id => INTERVALS.find(i => i.id === id) || INTERVALS[1];

// ── tanggal ────────────────────────────────────────────────────────────────
exports.intervalById = intervalById;
const MS = 86400000;
const toISO = d => new Date(d).toISOString().slice(0, 10);
exports.toISO = toISO;
const addDays = (iso, n) => toISO(new Date(iso).getTime() + n * MS);
exports.addDays = addDays;
// Awal minggu (Minggu) dari satu tanggal. Definisi minggu dipakai bersama oleh
// interval grafik dan dimensi Minggu di mesin BI, supaya tidak ada dua versi.
const weekStartISO = iso => {
  const d = new Date(iso);
  return toISO(new Date(d.getTime() - d.getUTCDay() * MS));
};
exports.weekStartISO = weekStartISO;
const todayISO = () => toISO(new Date());
exports.todayISO = todayISO;
const rangeDays = (from, to) => Math.max(1, Math.round((new Date(to) - new Date(from)) / MS) + 1);
exports.rangeDays = rangeDays;
const fmtTanggal = iso => {
  const d = new Date(iso);
  return `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][d.getMonth()]}`;
};

// ── interval vs rentang ────────────────────────────────────────────────────
exports.fmtTanggal = fmtTanggal;
const pointCount = (id, days) => Math.max(1, Math.ceil(days * intervalById(id).perDay));
exports.pointCount = pointCount;
const maxDaysFor = id => Math.min(MAX_RANGE_DAYS, Math.max(1, Math.floor(MAX_POINTS / intervalById(id).perDay)));

// Opsi interval untuk sebuah rentang. Kombinasi yang tidak valid dimatikan di
// dropdown lengkap dengan alasannya — bukan ditolak setelah user menekannya.
exports.maxDaysFor = maxDaysFor;
function intervalOptions(days) {
  return INTERVALS.map(iv => {
    const points = pointCount(iv.id, days);
    const kebanyakan = points > MAX_POINTS;
    const kesedikitan = points < 3; // terlalu kasar untuk dibaca sebagai tren
    return {
      ...iv,
      points,
      disabled: kebanyakan || kesedikitan,
      reason: kebanyakan ? `${points} titik — lewat batas ${MAX_POINTS}; maksimal ${maxDaysFor(iv.id)} hari` : kesedikitan ? `hanya ${points} titik untuk rentang ini` : `${points} titik`
    };
  });
}
// Default per jam selama masih valid (sesuai dukungan BE), kalau tidak ambil
// interval valid pertama yang lebih kasar.
function defaultInterval(days) {
  const opsi = intervalOptions(days);
  const perJam = opsi.find(o => o.id === '1h');
  if (perJam && !perJam.disabled) return '1h';
  return opsi.find(o => !o.disabled)?.id || '1d';
}

// ── pembanding ─────────────────────────────────────────────────────────────
const COMPARISONS = exports.COMPARISONS = [{
  id: 'none',
  label: 'Tanpa pembanding'
}, {
  id: 'prev',
  label: 'Periode sebelumnya'
}, {
  id: 'week',
  label: 'Minggu sebelumnya'
}];
// Queue hanya mendukung minggu sebelumnya (keterbatasan BE saat ini).
const comparisonsFor = mode => mode === 'weekOnly' ? COMPARISONS.filter(c => c.id !== 'prev') : COMPARISONS;
exports.comparisonsFor = comparisonsFor;
function comparisonRange(from, to, id) {
  if (!id || id === 'none') return null;
  const geser = id === 'week' ? 7 : rangeDays(from, to);
  return {
    from: addDays(from, -geser),
    to: addDays(to, -geser)
  };
}

// ── pembangkit series contoh ───────────────────────────────────────────────
// Nilai dibuat deterministik terhadap tanggal + bucket supaya grafik tidak
// berubah setiap render, dan supaya pembanding periode lalu konsisten.
const BUKA = 7,
  TUTUP = 22; // jam operasional outlet
const BOBOT_JAM = [40, 90, 150, 220, 260, 340, 300, 240, 210, 260, 320, 380, 300, 210, 120]; // 07:00–21:00
const BOBOT_HARI = [0.9, 0.95, 1, 1.02, 1.15, 1.35, 1.2]; // Minggu→Sabtu

const acak = s => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000 / 1000;
};
const jam2 = n => String(n).padStart(2, '0');

// Pertumbuhan pelan dari waktu ke waktu. Tanpa ini, dua periode yang
// dibandingkan menghasilkan angka nyaris sama dan deltanya selalu 0,0% —
// terlihat seperti kerusakan, padahal datanya memang terlalu rata.
const TREN_HARIAN = 0.002;
const ANCHOR = new Date('2026-01-01').getTime();
const tren = iso => 1 + TREN_HARIAN * ((new Date(iso).getTime() - ANCHOR) / MS);

// Satu bucket intraday → { v: pengunjung, tx: transaksi }
function bucket(iso, jam, menit, seed, lebarMenit) {
  const w = BOBOT_JAM[jam - BUKA] ?? 0;
  const hari = BOBOT_HARI[new Date(iso).getDay()];
  const noise = 0.85 + acak(`${iso}-${jam}-${menit}-${seed}`) * 0.3;
  const v = Math.round(w * hari * noise * tren(iso) * (lebarMenit / 60) * (0.85 + seed % 5 * 0.06));
  // Rasio transaksi ikut bergerak sedikit per hari supaya conversion rate
  // tidak membeku di satu angka.
  const rasio = (0.14 + jam % 3 * 0.01) * (0.95 + acak(`${iso}-tx`) * 0.1);
  return {
    v,
    tx: Math.round(v * rasio)
  };
}

/**
 * Bangun data grafik untuk sebuah rentang + interval.
 * Titik hanya dibuat pada jam operasional (07:00–22:00); di luar itu outlet
 * tutup, jadi titik nol hanya akan membuat grafik menyesatkan.
 * @returns {Array<{t:string, full:string, v:number, tx:number}>}
 */
function buildSeries(from, to, intervalId, seed = 1) {
  const iv = intervalById(intervalId);
  const hariList = [];
  for (let i = 0; i < rangeDays(from, to); i++) hariList.push(addDays(from, i));
  const satuHari = hariList.length === 1;
  if (iv.id === '15m' || iv.id === '1h') {
    const lebar = iv.id === '15m' ? 15 : 60;
    const out = [];
    hariList.forEach(iso => {
      for (let j = BUKA; j < TUTUP; j++) {
        for (let m = 0; m < 60; m += lebar) {
          const {
            v,
            tx
          } = bucket(iso, j, m, seed, lebar);
          if (!v) continue;
          const waktu = `${jam2(j)}:${jam2(m)}`;
          out.push({
            t: satuHari ? waktu : `${fmtTanggal(iso)} ${waktu}`,
            full: `${fmtTanggal(iso)} ${waktu}`,
            v,
            tx
          });
        }
      }
    });
    return out;
  }

  // Interval kasar: jumlahkan seluruh bucket per jam di dalam satu kelompok.
  const totalHari = iso => {
    let v = 0,
      tx = 0;
    for (let j = BUKA; j < TUTUP; j++) {
      const b = bucket(iso, j, 0, seed, 60);
      v += b.v;
      tx += b.tx;
    }
    return {
      v,
      tx
    };
  };
  if (iv.id === '1d') {
    return hariList.map(iso => ({
      t: fmtTanggal(iso),
      full: fmtTanggal(iso),
      ...totalHari(iso)
    }));
  }
  const kelompok = new Map();
  hariList.forEach(iso => {
    const d = new Date(iso);
    const kunci = iv.id === '1w' ? weekStartISO(iso) // awal minggu
    : `${d.getFullYear()}-${jam2(d.getMonth() + 1)}-01`; // awal bulan
    const akum = kelompok.get(kunci) || {
      v: 0,
      tx: 0
    };
    const h = totalHari(iso);
    kelompok.set(kunci, {
      v: akum.v + h.v,
      tx: akum.tx + h.tx
    });
  });
  return [...kelompok.entries()].map(([kunci, nilai]) => ({
    t: iv.id === '1w' ? `Mg ${fmtTanggal(kunci)}` : fmtTanggal(kunci).split(' ')[1],
    full: iv.id === '1w' ? `Minggu mulai ${fmtTanggal(kunci)}` : fmtTanggal(kunci),
    ...nilai
  }));
}

// Ringkasan satu rentang — dipakai KPI card dan perhitungan pembanding.
function ringkas(from, to, seed = 1) {
  const s = buildSeries(from, to, '1d', seed);
  const v = s.reduce((a, x) => a + x.v, 0);
  const tx = s.reduce((a, x) => a + x.tx, 0);
  return {
    visitor: v,
    tx,
    conv: v ? tx / v * 100 : null
  };
}

// Selisih dua angka sebagai persen; null bila pembandingnya nol/absen.
// Dibagi nilai mutlaknya supaya arah tetap benar bila angka lalu negatif.
const delta = (kini, lalu) => lalu == null || !lalu ? null : (kini - lalu) / Math.abs(lalu) * 100;
exports.delta = delta;
});
