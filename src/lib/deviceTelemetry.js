esp.define("lib/deviceTelemetry.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.POLL = exports.MIN_PORTS = exports.METRICS = exports.MAX_MONTHS = exports.DETAIL_DAYS = exports.BANDWIDTH_RULE = void 0;
exports.bandwidthSeries = bandwidthSeries;
exports.defaultRange = exports.capacityOf = void 0;
exports.diskVolumeOf = diskVolumeOf;
exports.interfaceSeries = interfaceSeries;
exports.interfacesOf = interfacesOf;
exports.metricColor = exports.isMonitored = void 0;
exports.metricSeries = metricSeries;
exports.metricsOf = void 0;
exports.rangeOf = rangeOf;
exports.summarize = summarize;
exports.ymd = void 0;
// ============================================================================
// Telemetri per PERANGKAT (CR-30).
//
// Yang dicari saat seseorang membuka satu aset adalah riwayat aset itu sendiri,
// bukan rata-rata satu cluster: "CPU-nya memang sudah tinggi sejak kemarin, atau
// baru sejak tadi pagi?". Agregat tidak pernah bisa menjawab itu.
//
// PROTOTIPE: deret waktu dibangkitkan dari kode aset sehingga stabil antar
// render dan antar halaman — grafik yang berubah tiap refresh membuat orang
// berhenti mempercayainya. Di BE, bentuk keluaran fungsi-fungsi ini tidak perlu
// berubah; isinya tinggal diganti hasil query ke penyimpanan time-series.
//
// Metrik mengikuti kontrak SNMP yang sama dengan Asset Registry (lihat
// lib/utilization.js): aset hanya punya metrik yang memang dimilikinya —
// Server tidak punya trafik port, AP tidak punya disk.
// ============================================================================

const hash = s => [...String(s ?? '')].reduce((n, c) => n * 31 + c.charCodeAt(0) >>> 0, 7);
// Deret pseudo-acak yang mulus: dua gelombang sinus beda frekuensi + derau
// kecil. Bentuknya menyerupai beban harian dan tidak melompat-lompat.
const wave = (seed, i, lo, hi, period) => {
  const a = Math.sin(i / period * Math.PI * 2 + seed % 100 / 16);
  const b = Math.sin(i / (period * 0.37) * Math.PI * 2 + seed % 37 / 7);
  const n = (Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453 % 1 + 1) % 1 - 0.5;
  const v = 0.5 + 0.34 * a + 0.12 * b + 0.08 * n;
  return lo + Math.max(0, Math.min(1, v)) * (hi - lo);
};

// ── Rentang waktu ───────────────────────────────────────────────────────────
// Pengguna memilih rentang TANGGAL { from, to } (YYYY-MM-DD, inklusif).
// Jumlah titik dijaga ±48–90: cukup untuk melihat bentuk, dan tidak membuat
// grafik selebar layar menggambar ribuan titik yang saling menimpa.
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
exports.ymd = ymd;
const tgl = s => new Date(s + 'T00:00').toLocaleDateString('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
});

/** Rentang bawaan: hari ini saja. */
const defaultRange = () => {
  const t = ymd(new Date());
  return {
    from: t,
    to: t
  };
};
exports.defaultRange = defaultRange;
function rangeOf(sel) {
  const today = ymd(new Date());
  let {
    from,
    to
  } = sel && typeof sel === 'object' ? sel : defaultRange();
  if (from > to) [from, to] = [to, from];
  if (to > today) to = today; // tidak ada data masa depan
  if (from > to) from = to;
  const start = new Date(from + 'T00:00').getTime();
  const endOfTo = new Date(to + 'T00:00').getTime() + 86400000;
  const isLive = to === today;
  // Titik terakhir rentang lampau = 23.59 tanggal "Sampai", supaya sumbu tidak
  // menampilkan tanggal sesudah rentang yang dipilih.
  const endMs = isLive ? Date.now() : endOfTo - 60000;
  const days = Math.round((endOfTo - start) / 86400000);
  const points = days <= 1 ? 72 : Math.min(90, Math.max(48, days * 12));
  // Langkah TIDAK dibulatkan saat dipakai menghitung waktu: pembulatan
  // menggeser titik pertama ke sebelum tanggal "Dari".
  const stepMin = Math.max(1, (endMs - start) / 60000 / (points - 1));
  // Rentang yang menyentuh tanggal lebih lama dari DETAIL_DAYS memakai
  // ringkasan per jam, karena data detailnya sudah tidak disimpan.
  const batasDetail = new Date();
  batasDetail.setDate(batasDetail.getDate() - DETAIL_DAYS);
  const hourly = from < ymd(batasDetail);
  return {
    key: `${from}_${to}`,
    from,
    to,
    days,
    points,
    stepMin,
    endMs,
    isLive,
    hourly,
    fmt: days <= 1 ? 'jam' : days <= 3 ? 'tgljam' : 'tanggal',
    label: from === to ? tgl(from) : `${tgl(from)} – ${tgl(to)}`
  };
}
const stamp = (d, fmt) => fmt === 'jam' ? d.toLocaleTimeString('id-ID', {
  hour: '2-digit',
  minute: '2-digit'
}) : fmt === 'tgljam' ? `${d.toLocaleDateString('id-ID', {
  day: '2-digit',
  month: 'short'
})} ${d.toLocaleTimeString('id-ID', {
  hour: '2-digit',
  minute: '2-digit'
})}` : d.toLocaleDateString('id-ID', {
  day: '2-digit',
  month: 'short'
});

// ── Metrik yang dimiliki tiap tipe aset ─────────────────────────────────────
// Sengaja dipisah dari grafiknya: daftar inilah yang menentukan tab Monitoring
// menampilkan apa, sehingga tidak ada grafik kosong yang menyiratkan "datanya
// hilang" padahal perangkatnya memang tidak punya metrik itu.
const METRICS = exports.METRICS = {
  cpu: {
    key: 'cpu',
    label: 'CPU',
    unit: '%',
    warn: 80,
    crit: 90,
    oid: 'cpu_util'
  },
  mem: {
    key: 'mem',
    label: 'Memori',
    unit: '%',
    warn: 80,
    crit: 90,
    oid: 'storage_used ÷ storage_size (RAM)'
  },
  disk: {
    key: 'disk',
    label: 'Disk',
    unit: '%',
    warn: 80,
    crit: 90,
    oid: 'storage_used ÷ storage_size (disk)'
  },
  latency: {
    key: 'latency',
    label: 'Latensi',
    unit: 'ms',
    warn: 60,
    crit: 120,
    oid: 'icmp.rtt'
  },
  loss: {
    key: 'loss',
    label: 'Packet loss',
    unit: '%',
    warn: 1,
    crit: 3,
    oid: 'icmp.loss'
  }
};
const BY_TYPE = {
  Router: ['cpu', 'mem', 'latency', 'loss'],
  Switch: ['cpu', 'mem', 'latency', 'loss'],
  Firewall: ['cpu', 'mem', 'latency', 'loss'],
  AP: ['cpu', 'mem', 'latency', 'loss'],
  Server: ['cpu', 'mem', 'disk', 'latency']
};

/** Perangkat ini memang dipantau? Aplikasi dipantau lewat endpoint, bukan SNMP. */
const isMonitored = a => !!a && a.type !== 'Application' && !!BY_TYPE[a.type];
exports.isMonitored = isMonitored;
const metricsOf = a => (BY_TYPE[a?.type] || []).map(k => METRICS[k]);

// Rentang nilai per metrik; CPU bertolak dari utilisasi aset yang sedang tampil
// supaya grafik dan angka "live" di layar yang sama tidak saling bertentangan.
exports.metricsOf = metricsOf;
function bounds(a, key) {
  const live = Number(a?.util);
  switch (key) {
    case 'cpu':
      return Number.isFinite(live) ? [Math.max(2, live - 22), Math.min(99, live + 14)] : [15, 70];
    case 'mem':
      return [38, 86];
    case 'disk':
      return [55, 92];
    case 'latency':
      return [6, 48];
    case 'loss':
      return [0, 1.6];
    default:
      return [0, 100];
  }
}

// Rentang yang berakhir hari ini memakai seed dasar (cocok dengan angka live);
// rentang lampau diberi garam dari tanggalnya supaya tiap periode berbeda bentuk.
const periodSalt = r => r.isLive ? 0 : hash(r.key) % 997;

/**
 * Deret waktu satu metrik untuk satu aset.
 * @returns [{ t: 'HH.MM', ts: Date, v: number }]
 */
function metricSeries(asset, key, sel) {
  const r = rangeOf(sel);
  const seed = hash(`${asset?.code || asset?.id || ''}:${key}`) + periodSalt(r);
  const [lo, hi] = bounds(asset, key);
  const now = r.endMs;
  const out = [];
  for (let i = r.points - 1; i >= 0; i--) {
    const ts = new Date(now - i * r.stepMin * 60000);
    const v = wave(seed, r.points - i, lo, hi, r.points / 3);
    out.push({
      t: stamp(ts, r.fmt),
      ts,
      v: key === 'loss' ? +v.toFixed(2) : Math.round(v)
    });
  }
  // Titik terakhir CPU = utilisasi live aset, supaya angka di daftar perangkat,
  // KPI, dan ujung grafik tidak saling berbeda.
  const live = Number(asset?.util);
  if (r.isLive && key === 'cpu' && Number.isFinite(live) && out.length) out[out.length - 1].v = Math.round(live);
  return out;
}

/** Ringkasan Min / Max / Rata-rata sebuah deret — dipakai kartu dan ekspor. */
function summarize(series) {
  if (!series?.length) return null;
  const vals = series.map(p => p.v);
  const sum = vals.reduce((a, b) => a + b, 0);
  return {
    min: Math.min(...vals),
    max: Math.max(...vals),
    avg: +(sum / vals.length).toFixed(vals.some(v => v % 1) ? 2 : 1),
    last: vals[vals.length - 1],
    n: vals.length
  };
}

// ── Interface ───────────────────────────────────────────────────────────────
// Minimal 4 port per perangkat (catatan IT Infra, 17 Nov 2026): laporan dan
// halaman Monitoring Perangkat menampilkan in & out tiap port, dan perangkat
// dengan kurang dari 4 port tidak mewakili kondisi lapangan.
const MIN_PORTS = exports.MIN_PORTS = 4;
const IF_NAMES = {
  Router: ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/1/0'],
  Switch: ['Gi1/0/1', 'Gi1/0/2', 'Gi1/0/3', 'Gi1/0/24', 'Te1/0/1', 'Te1/0/2'],
  Firewall: ['port1', 'port2', 'port3', 'port4', 'wan1'],
  AP: ['eth0', 'eth1', 'wlan0', 'wlan1'],
  Server: ['eno1', 'eno2', 'eno3', 'eno4']
};

/**
 * Daftar interface sebuah aset beserta kondisi terkininya.
 * Satu interface sengaja dibuat `down` pada sebagian perangkat: daftar yang
 * semuanya hijau tidak pernah menguji tampilan keadaan buruk.
 */
function interfacesOf(asset) {
  const names = IF_NAMES[asset?.type];
  if (!names) return [];
  const seed = hash(asset?.code || asset?.id || '');
  // Perangkat yang tidak terjangkau tidak mungkin punya port yang mengalirkan trafik.
  const devDown = asset?.status === 'down' || asset?.status === 'offline';
  return names.map((name, i) => {
    const speed = [100, 1000, 1000, 10000][(seed + i) % 4];
    const down = devDown || (seed + i * 7) % 11 === 0;
    const inM = down ? 0 : Math.round(wave(seed + i, 9, speed * 0.04, speed * 0.78, 17));
    const outM = down ? 0 : Math.round(wave(seed + i * 3, 5, speed * 0.02, speed * 0.62, 13));
    return {
      name,
      speed,
      status: down ? 'down' : 'up',
      in_mbps: inM,
      out_mbps: outM,
      util: down ? 0 : Math.round(Math.max(inM, outM) / speed * 100),
      errors: down ? 0 : (seed + i * 13) % 9 === 0 ? (seed + i) % 40 : 0,
      oper: down ? 'Link down' : 'Normal'
    };
  });
}

/** Deret trafik masuk/keluar satu interface, dalam Mbps. */
function interfaceSeries(asset, ifName, sel) {
  const r = rangeOf(sel);
  const iface = interfacesOf(asset).find(x => x.name === ifName);
  if (!iface) return [];
  const seed = hash(`${asset?.code}:${ifName}`) + periodSalt(r);
  const now = r.endMs;
  const out = [];
  for (let i = r.points - 1; i >= 0; i--) {
    const ts = new Date(now - i * r.stepMin * 60000);
    const masuk = iface.status === 'down' ? 0 : Math.round(wave(seed, r.points - i, iface.speed * 0.03, iface.speed * 0.8, r.points / 3));
    const keluar = iface.status === 'down' ? 0 : Math.round(wave(seed + 991, r.points - i, iface.speed * 0.02, iface.speed * 0.6, r.points / 2.6));
    out.push({
      t: stamp(ts, r.fmt),
      ts,
      in: masuk,
      out: keluar
    });
  }
  // Titik terakhir = nilai live di tabel interface, apa pun rentangnya.
  if (r.isLive && out.length) Object.assign(out[out.length - 1], {
    in: iface.in_mbps,
    out: iface.out_mbps
  });
  return out;
}

// ── Total trafik perangkat (PRD Monitoring Perangkat §8.5–8.7) ──────────────
// Trafik port = selisih total data dua bacaan berturut-turut × 8 ÷ selisih
// detik. Dihitung saat data masuk (setiap 60 detik) lalu disimpan — halaman
// hanya membaca. Total perangkat = jumlah trafik semua port yang UP.
const BANDWIDTH_RULE = exports.BANDWIDTH_RULE = {
  rumus: 'Trafik port = selisih total data dua bacaan × 8 ÷ selisih waktu (detik)',
  catatan: 'Pada switch, data yang masuk di satu port dan keluar di port lain terhitung di keduanya: angka ini menunjukkan beban kerja perangkat, bukan jumlah data unik yang lewat jaringan.'
};

// Frekuensi pengambilan data (PRD §6.1) dan lama penyimpanan (§6.4).
const POLL = exports.POLL = {
  statusSec: 30,
  metricSec: 60,
  refreshSec: 30
};
const DETAIL_DAYS = exports.DETAIL_DAYS = 30; // data detail disimpan 30 hari
const MAX_MONTHS = exports.MAX_MONTHS = 13; // ringkasan per jam disimpan 13 bulan

// Volume yang ditampilkan untuk Disk = volume paling penuh (PRD §8.3).
function diskVolumeOf(asset) {
  if (asset?.type !== 'Server') return null;
  const win = /windows/i.test(`${asset?.os || ''} ${asset?.model || ''}`);
  const opsi = win ? ['C:', 'D:', 'E:'] : ['/', '/var', '/data'];
  return opsi[hash(asset?.code || '') % opsi.length];
}

/**
 * Bandwidth total perangkat = jumlah trafik semua port yang UP, per titik waktu.
 * Port down tidak menyumbang trafik, jadi tidak perlu disaring lagi di sini.
 * @returns [{ t, ts, in, out }] dalam Mbps
 */
function bandwidthSeries(asset, sel) {
  const ports = interfacesOf(asset);
  if (!ports.length) return [];
  const perPort = ports.map(p => interfaceSeries(asset, p.name, sel));
  return perPort[0].map((p, i) => ({
    t: p.t,
    ts: p.ts,
    in: perPort.reduce((n, s) => n + (s[i]?.in || 0), 0),
    out: perPort.reduce((n, s) => n + (s[i]?.out || 0), 0)
  }));
}

/** Kapasitas total port yang UP, dalam Mbps — pembanding untuk bandwidth. */
const capacityOf = asset => interfacesOf(asset).filter(p => p.status === 'up').reduce((n, p) => n + p.speed, 0);

/** Warna ambang seragam dengan kartu utilisasi di Asset Registry. */
exports.capacityOf = capacityOf;
const metricColor = (m, v) => v >= m.crit ? 'var(--down)' : v >= m.warn ? 'var(--warn)' : 'var(--cyan)';
exports.metricColor = metricColor;
});
