esp.define("lib/esthinkHealth.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.THRESHOLDS = exports.COLLECTOR_STATE = exports.CHANNEL_STATE = void 0;
exports.channelState = channelState;
exports.collectorState = collectorState;
exports.fmtDurasi = void 0;
exports.qualityState = qualityState;
exports.sourceState = sourceState;
exports.staleLimitSec = staleLimitSec;
// ============================================================================
// Ambang kesehatan ESTHINK — Collector, Source, Channel, dan Quality.
//
// Satu berkas untuk semua layar (Perangkat & Collector, Pemetaan Kamera) supaya angka
// yang sama tidak ditulis ulang di tiap komponen lalu melenceng diam-diam.
//
// Acuan:
// • Catatan requirement Source §4 (status berbasis test connection) dan §6
//   (quality ≥98% good, ≥50% partial, <50% insufficient) — 7 Sep 2026.
// • Catatan threshold terakhir: cek 15 menit, retry 2x, stale 1 jam.
// • PRD ESTHINK FR-B09: completeness, freshness, mapping coverage, duplicate,
//   rejected record sebagai komponen Data Quality.
//
// Dua penyesuaian terhadap catatan awal, dengan alasannya:
// 1. Freshness TIDAK satu angka untuk semua. Kamera mengirim event terus
//    menerus, sensor IoT berinterval 10-30 menit sesuai konfigurasi perangkat.
//    Ambang 1 jam untuk semuanya berarti kamera yang mati 50 menit lalu belum
//    tertandai apa pun. Karena itu ambang dihitung relatif terhadap pola kirim
//    tiap tipe, dan dapat di-override per Source.
// 2. Quality perlu sampel minimum. Tanpa itu, Source dengan 1 event sukses
//    akan tampil "good 100%" — lebih menyesatkan daripada tidak menampilkan
//    angka sama sekali.
// ============================================================================

const THRESHOLDS = exports.THRESHOLDS = {
  // ── Collector: heartbeat agen di jaringan pelanggan ─────────────────────
  collector: {
    heartbeatSec: 60,
    // agen mengirim heartbeat tiap 60 detik
    lateSec: 90,
    // 1,5x interval — satu detak terlewat, masih wajar
    offlineSec: 180 // 3x interval — tiga detak terlewat, dianggap putus
  },
  // ── Source: status berbasis test connection + kesegaran event ───────────
  source: {
    checkIntervalMin: 15,
    // pengecekan berkala
    maxRetry: 2,
    // percobaan ulang sebelum status berubah
    backoffSec: [30, 120],
    // jeda antar percobaan
    manualRefreshCooldownSec: 60,
    // batas laju tombol refresh manual
    freshness: {
      vision: 15 * 60,
      // kamera: event mengalir terus, 15 menit sudah janggal
      iotIntervalMin: 10,
      // interval kirim default sensor
      iotMultiplier: 3 // stale = 3x interval kirim (default 30 menit)
    }
  },
  // ── Quality: rasio event OK dalam jendela bergulir ──────────────────────
  quality: {
    goodPct: 98,
    partialPct: 50,
    windowMin: 60,
    // jendela bergulir 60 menit, bukan akumulasi seumur Source
    minSample: 20 // di bawah ini rasio tidak bermakna -> tampil N/A
  },
  // ── Channel: kesegaran per jalur data ───────────────────────────────────
  channel: {
    noSignalSec: 15 * 60 // tidak ada event dari channel ini
  }
};

// ── Collector ──────────────────────────────────────────────────────────────
/** 'pending' | 'online' | 'late' | 'offline' */
function collectorState(c) {
  if (!c) return 'offline';
  if (c.heartbeatSec == null) return 'pending';
  const {
    lateSec,
    offlineSec
  } = THRESHOLDS.collector;
  if (c.heartbeatSec > offlineSec) return 'offline';
  if (c.heartbeatSec > lateSec) return 'late';
  return 'online';
}
const COLLECTOR_STATE = exports.COLLECTOR_STATE = {
  online: {
    label: 'Melapor',
    cls: 'badge-up'
  },
  late: {
    label: 'Terlambat melapor',
    cls: 'badge-warn'
  },
  offline: {
    label: 'Tidak melapor',
    cls: 'badge-critical'
  },
  pending: {
    label: 'Menunggu pendaftaran',
    cls: 'badge-warn'
  }
};

// ── Source ─────────────────────────────────────────────────────────────────
/** Ambang stale per tipe source; dapat di-override lewat src.staleSec. */
function staleLimitSec(src) {
  if (src?.staleSec) return src.staleSec;
  const f = THRESHOLDS.source.freshness;
  if (src?.type === 'iot') return (src.sendIntervalMin || f.iotIntervalMin) * 60 * f.iotMultiplier;
  return f.vision;
}

/**
 * Status efektif Source. Urutan penilaian penting: masalah yang lebih "atas"
 * menutupi yang di bawahnya, supaya satu Collector putus tidak tampil sebagai
 * belasan perangkat rusak. Collector opsional — bila tidak ada, penilaian
 * langsung memakai hasil test connection Source itu sendiri.
 * 'unknown' | 'pending' | 'error' | 'offline' | 'stale' | 'active'
 */
function sourceState(src, collector) {
  // Collector opsional. Tanpa Collector, Source dihubungi langsung sehingga
  // tidak ada perantara yang bisa membuat kondisinya tidak diketahui.
  if (collector) {
    const cs = collectorState(collector);
    if (cs === 'offline' || cs === 'pending') return 'unknown';
  }
  if (src.status === 'never_tested') return 'pending';
  if (src.status === 'error') return 'error'; // auth/konfigurasi — tidak sembuh sendiri
  if (src.status === 'offline') return 'offline'; // tidak terjangkau setelah retry habis
  if (src.freshnessSec != null && src.freshnessSec > staleLimitSec(src)) return 'stale';
  return 'active';
}

// ── Quality ────────────────────────────────────────────────────────────────
/** 'good' | 'partial' | 'insufficient' | null (sampel kurang -> N/A) */
function qualityState(okPct, sampleEvents) {
  if (sampleEvents == null || sampleEvents < THRESHOLDS.quality.minSample) return null;
  if (okPct >= THRESHOLDS.quality.goodPct) return 'good';
  if (okPct >= THRESHOLDS.quality.partialPct) return 'partial';
  return 'insufficient';
}

// ── Channel ────────────────────────────────────────────────────────────────
/**
 * Status device per channel — terpisah dari status mapping.
 * 'unknown' | 'error' | 'no_signal' | 'active'
 */
function channelState(ch, srcState) {
  if (srcState === 'unknown') return 'unknown';
  if (ch.deviceError) return 'error';
  if (ch.lastEventSec == null || ch.lastEventSec > THRESHOLDS.channel.noSignalSec) return 'no_signal';
  return 'active';
}
const CHANNEL_STATE = exports.CHANNEL_STATE = {
  active: {
    label: 'Aktif',
    cls: 'badge-up'
  },
  no_signal: {
    label: 'Tidak ada sinyal',
    cls: 'badge-warn'
  },
  error: {
    label: 'Error',
    cls: 'badge-critical'
  },
  unknown: {
    label: 'Tidak diketahui',
    cls: 'badge-unknown'
  }
};
const fmtDurasi = sec => {
  if (sec == null) return '—';
  if (sec < 60) return `${sec} dtk`;
  if (sec < 3600) return `${Math.round(sec / 60)} mnt`;
  const j = Math.floor(sec / 3600),
    m = Math.round(sec % 3600 / 60);
  return m ? `${j} j ${m} mnt` : `${j} jam`;
};
exports.fmtDurasi = fmtDurasi;
});
