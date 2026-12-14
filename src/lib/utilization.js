esp.define("lib/utilization.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.seedOf = exports.rnd = exports.SOURCE_METRIC = exports.SOURCE_LABEL = void 0;
exports.utilCandidates = utilCandidates;
exports.utilColor = void 0;
exports.utilizationOf = utilizationOf;
// ============================================================================
// Utilisasi aset IT — SATU aturan untuk semua tipe.
//
//   Utilisasi = beban TERTINGGI di antara sumber daya yang dimiliki aset itu.
//
// Tidak ada cabang per tipe: aset yang tidak punya port tinggal tidak menyumbang
// angka port. Yang dibandingkan selalu dalam persen, jadi satu kolom tetap bisa
// diurutkan lintas tipe.
//
// Alasan memakai yang tertinggi, bukan rata-rata: yang menghentikan layanan
// adalah sumber daya yang lebih dulu habis. Router dengan CPU 20% tetapi port
// 95% sudah bermasalah, dan rata-rata 57% akan menyembunyikannya.
//
// Sumber tiap kandidat (kontrak ESOPT_Canonical_Metrics_v2):
//   CPU    → cpu_util
//   Memori → storage_used ÷ storage_size pada baris storage bertipe RAM
//   Disk   → storage_used ÷ storage_size pada baris storage bertipe disk
//   Port   → (interface_traffic_in|out ÷ interface_speed) per interface,
//            diambil interface tersibuk
//
// PROTOTIPE: nilai kandidat selain CPU disimulasikan secara deterministik dari
// kode aset supaya stabil antar-refresh. Di BE, semuanya dibaca dari hasil
// polling; bentuk keluaran fungsi ini tidak perlu berubah.
// ============================================================================

const seedOf = code => [...String(code)].reduce((n, c) => n * 31 + c.charCodeAt(0) >>> 0, 7);
exports.seedOf = seedOf;
const rnd = (seed, i, lo, hi) => lo + (Math.sin(seed + i * 12.9898) * 43758.5453 % 1 + 1) % 1 * (hi - lo);

// Tipe aset → sumber daya yang memang dimilikinya.
exports.rnd = rnd;
const SOURCES_BY_TYPE = {
  Router: ['cpu', 'mem', 'port'],
  Switch: ['cpu', 'mem', 'port'],
  AP: ['cpu', 'mem', 'port'],
  Firewall: ['cpu', 'mem'],
  Server: ['cpu', 'mem', 'disk']
};
const SOURCE_LABEL = exports.SOURCE_LABEL = {
  cpu: 'CPU',
  mem: 'Memori',
  disk: 'Disk',
  port: 'Port'
};
const SOURCE_METRIC = exports.SOURCE_METRIC = {
  cpu: 'cpu_util',
  mem: 'storage_used ÷ storage_size (RAM)',
  disk: 'storage_used ÷ storage_size (disk)',
  port: 'interface_traffic ÷ interface_speed'
};
const IFACE = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/1/0', 'Te1/0/1'];

/**
 * Seluruh kandidat beban aset, sudah dalam persen.
 * `asset.util` dipakai sebagai nilai CPU karena itulah yang diisi polling hari
 * ini; kandidat lain menyusul saat metric-nya masuk.
 */
function utilCandidates(asset) {
  if (!asset) return [];
  const kinds = SOURCES_BY_TYPE[asset.type];
  if (!kinds) return []; // Application dipantau lewat endpoint, bukan beban perangkat
  if (asset.util == null) return []; // belum ada polling sama sekali
  const s = seedOf(asset.id || asset.code || asset.name || '');
  const cpu = Math.round(Number(asset.util));
  return kinds.map(kind => {
    if (kind === 'cpu') return {
      kind,
      pct: cpu,
      label: SOURCE_LABEL.cpu
    };
    if (kind === 'port') {
      const iface = IFACE[Math.floor(rnd(s, 5, 0, IFACE.length)) % IFACE.length];
      return {
        kind,
        pct: Math.round(rnd(s, 6, 5, 96)),
        label: `Port ${iface}`,
        iface
      };
    }
    const i = kind === 'mem' ? 7 : 8;
    return {
      kind,
      pct: Math.round(rnd(s, i, 25, 92)),
      label: SOURCE_LABEL[kind]
    };
  });
}

/** Beban tertinggi + sumbernya. Null bila aset ini memang tidak punya beban terukur. */
function utilizationOf(asset) {
  const list = utilCandidates(asset);
  if (!list.length) return null;
  const top = list.reduce((a, b) => b.pct > a.pct ? b : a);
  return {
    ...top,
    candidates: list
  };
}

/** Warna seragam: >90 jenuh · >70 waspada · <5 nyaris tidak dipakai. */
const utilColor = pct => pct > 90 ? 'var(--down)' : pct > 70 ? 'var(--warn)' : pct < 5 ? 'var(--warn)' : 'var(--cyan)';
exports.utilColor = utilColor;
});
