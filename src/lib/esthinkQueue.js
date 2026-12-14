esp.define("lib/esthinkQueue.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.capsOf = exports.VISION_CAPS = exports.SPIKES = exports.KDS_PROXY = exports.HOURS = void 0;
exports.dailySeries = dailySeries;
exports.diningOf = diningOf;
exports.domainOfSp = void 0;
exports.driveThruOf = driveThruOf;
exports.spById = exports.nowHour = exports.nowHHMM = exports.hourlySeries = void 0;
var _esthinkData = require("./esthinkData");
// ============================================================================
// Data dummy khusus halaman Service & Queue (PRD Service & Queue — Fase 1).
// Dipisah dari esthinkData agar Live Ops & widget lain yang memakai QUEUES
// tidak berubah. Semua angka dummy.
// ============================================================================

// Kemampuan sumber Vision per outlet (hasil PoC vendor). Kolom/KPI yang
// bergantung pada kemampuan ini disembunyikan bila tidak didukung (temuan A-09),
// bukan diisi N/A di setiap baris.
const VISION_CAPS = exports.VISION_CAPS = {
  'OUT-01': {
    waitMeasured: true,
    maxWait: false,
    abandoned: false,
    vendor: 'Hikvision'
  },
  'OUT-04': {
    waitMeasured: false,
    maxWait: false,
    abandoned: false,
    vendor: 'Dahua'
  }
};
const capsOf = outletId => VISION_CAPS[outletId] || {
  waitMeasured: false,
  maxWait: false,
  abandoned: false
};

// Ringkasan import KDS per outlet F&B (POS & KDS hanya lewat import → H-1).
exports.capsOf = capsOf;
const KDS_PROXY = exports.KDS_PROXY = {
  'OUT-04': {
    avgSec: 312,
    p90Sec: 540,
    lastDate: '2026-11-17',
    daysImported: 6,
    daysTotal: 7,
    matchRate: 94
  }
};
const domainOfSp = sp => _esthinkData.SERVICE_POINT_CATEGORIES.fnb.includes(sp?.category) ? 'fnb' : 'retail';

// Seri antrean per jam per service point (07–21). SP-01/02/41 memakai seri
// queueTrend yang sudah ada; sisanya turunan agar konsisten.
exports.domainOfSp = domainOfSp;
const HOURLY = {
  'SP-01': _esthinkData.queueTrend.map(r => r.co1),
  'SP-02': _esthinkData.queueTrend.map(r => r.co2),
  'SP-03': _esthinkData.queueTrend.map(r => Math.round(r.co2 * 0.6)),
  'SP-04': _esthinkData.queueTrend.map(r => Math.round(r.co2 * 0.5)),
  'SP-41': _esthinkData.queueTrend.map(r => r.fnb),
  'SP-42': _esthinkData.queueTrend.map(r => Math.round(r.fnb * 0.7))
};
const HOURS = exports.HOURS = _esthinkData.queueTrend.map(r => r.t);
// Jam tanpa data (kamera offline) → null, bukan 0. Contoh: SP-04 13:00–14:00.
const HOUR_GAPS = {
  'SP-04': ['13', '14']
};
// Hari tanpa data sama sekali (kamera offline seharian) → null.
const DAY_GAPS = {
  'SP-02': ['2026-11-21'],
  'SP-42': ['2026-11-23']
};

// Jam saat ini (prototype memakai jam perangkat). Dipakai untuk memotong sumbu
// mode hari ini dan menandai hari ini sebagai data berjalan.
const nowHour = () => String(new Date().getHours()).padStart(2, '0');
exports.nowHour = nowHour;
const nowHHMM = () => {
  const n = new Date();
  return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
};

// Seri per jam: angka = puncak antrean di jam itu; null = tidak ada data.
// uptoHour ('HH') memotong jam yang belum terjadi (mode hari ini).
exports.nowHHMM = nowHHMM;
const hourlySeries = (spId, uptoHour) => {
  const base = HOURLY[spId];
  return HOURS.map((h, i) => {
    if (!base) return null;
    if (uptoHour != null && h > uptoHour) return null;
    if (HOUR_GAPS[spId]?.includes(h)) return null;
    return base[i];
  });
};

// Seri harian: puncak harian = nilai terbesar dari puncak tiap jam pada hari
// itu (per service point), beserta jam terjadinya. Hari tanpa data → null.
// Hari ini dihitung sampai jam berjalan dan ditandai partial.
exports.hourlySeries = hourlySeries;
function dailySeries(spId, dates, today) {
  const base = HOURLY[spId];
  return dates.map((d, i) => {
    if (!base || DAY_GAPS[spId]?.includes(d) || today && d > today) return {
      d,
      avg: null,
      max: null,
      at: null,
      partial: false
    };
    const partial = d === today;
    const hrs = hourlySeries(spId, partial ? nowHour() : undefined);
    const f = 0.75 + 0.25 * Math.sin(i * 1.7 + spId.length);
    const vals = hrs.map(v => v == null ? null : Math.round(v * f));
    const known = vals.filter(v => v != null);
    if (!known.length) return {
      d,
      avg: null,
      max: null,
      at: null,
      partial
    };
    let max = Math.max(...known);
    let at = `${HOURS[vals.indexOf(max)]}:00`;
    // Puncak harian tidak boleh lebih kecil dari puncak spike di hari itu.
    const spike = SPIKES.filter(s => s.spId === spId && s.date === d).sort((a, b) => b.peak - a.peak)[0];
    if (spike && spike.peak >= max) {
      max = spike.peak;
      at = spike.start;
    }
    return {
      d,
      avg: +(known.reduce((s, v) => s + v, 0) / known.length).toFixed(1),
      max,
      at,
      partial
    };
  });
}

// Episode spike (FR-E02): antrean > batas selama ≥ durasi minimum. Tertaut ke
// alert Queue Overload yang dipicu rule yang sama.
const SPIKES = exports.SPIKES = [{
  id: 'SPK-016',
  spId: 'SP-41',
  date: '2026-11-18',
  start: '12:05',
  end: null,
  peak: 9,
  alertId: 'ALT-1063',
  severity: 'warning'
}, {
  id: 'SPK-015',
  spId: 'SP-01',
  date: '2026-11-18',
  start: '17:40',
  end: '18:25',
  peak: 12,
  alertId: 'ALT-1061',
  severity: 'critical'
}, {
  id: 'SPK-014',
  spId: 'SP-01',
  date: '2026-11-18',
  start: '13:42',
  end: '14:10',
  peak: 14,
  alertId: 'ALT-1058',
  severity: 'critical'
}, {
  id: 'SPK-013',
  spId: 'SP-01',
  date: '2026-11-18',
  start: '12:18',
  end: '12:36',
  peak: 11,
  alertId: 'ALT-1055',
  severity: 'warning'
}, {
  id: 'SPK-012',
  spId: 'SP-41',
  date: '2026-11-17',
  start: '12:10',
  end: '12:48',
  peak: 10,
  alertId: 'ALT-1049',
  severity: 'warning'
}, {
  id: 'SPK-011',
  spId: 'SP-02',
  date: '2026-11-16',
  start: '18:05',
  end: '18:22',
  peak: 9,
  alertId: 'ALT-1041',
  severity: 'warning'
}, {
  id: 'SPK-010',
  spId: 'SP-01',
  date: '2026-11-15',
  start: '13:00',
  end: '13:50',
  peak: 15,
  alertId: 'ALT-1036',
  severity: 'critical'
}, {
  id: 'SPK-009',
  spId: 'SP-41',
  date: '2026-11-14',
  start: '19:20',
  end: '19:41',
  peak: 9,
  alertId: 'ALT-1030',
  severity: 'warning'
}];
const spById = id => _esthinkData.SERVICE_POINTS.find(s => s.id === id);

// ── SQ-12 Table Utilization (F&B dine-in, dari import KDS + master meja) ────
// Utilisasi meja per jam = durasi meja terisi (overlap digabung) ÷ (meja aktif
// × 60 menit). Utilisasi kursi = kursi terisi ÷ kursi tersedia. Angka per jam
// adalah rata-rata hari yang sudah diimport (H-1). Semua angka dummy.
exports.spById = spById;
const DINING_RAW = {
  'OUT-04': {
    lastDate: '2026-11-17',
    daysImported: 6,
    daysTotal: 7,
    startHour: 7,
    seatFill: 0.58,
    hourly: [18, 34, 42, 38, 46, 72, 81, 64, 48, 44, 52, 58, 66, 62, 48, 30],
    zones: [{
      name: 'Indoor',
      tables: 10,
      seats: 40,
      factor: 1.08
    }, {
      name: 'Outdoor',
      tables: 6,
      seats: 24,
      factor: 0.87
    }]
  },
  'OUT-06': {
    lastDate: '2026-11-17',
    daysImported: 7,
    daysTotal: 7,
    startHour: 11,
    seatFill: 0.71,
    hourly: [22, 68, 84, 61, 28, 20, 26, 58, 88, 92, 74, 40],
    zones: [{
      name: 'Main Hall',
      tables: 16,
      seats: 64,
      factor: 1.04
    }, {
      name: 'Terrace',
      tables: 6,
      seats: 24,
      factor: 0.86
    }, {
      name: 'Private Room',
      tables: 1,
      seats: 8,
      factor: 0.95
    }]
  }
};
const clampPct = v => Math.max(0, Math.min(100, Math.round(v)));
const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);

/** Ringkasan utilisasi meja satu outlet, atau null bila belum ada master meja. */
function diningOf(outletId) {
  const d = DINING_RAW[outletId];
  if (!d) return null;
  const zones = d.zones.map(z => {
    const series = d.hourly.map(v => clampPct(v * z.factor));
    const peakIdx = series.indexOf(Math.max(...series));
    return {
      ...z,
      tableUtil: Math.round(mean(series)),
      seatUtil: Math.round(mean(series) * d.seatFill),
      peakHour: d.startHour + peakIdx,
      peak: series[peakIdx],
      series
    };
  });
  const tables = zones.reduce((s, z) => s + z.tables, 0);
  const seats = zones.reduce((s, z) => s + z.seats, 0);
  // Agregat outlet = rata-rata zona berbobot jumlah meja (kursi untuk utilisasi kursi).
  const hourly = d.hourly.map((_, i) => {
    const t = zones.reduce((s, z) => s + z.series[i] * z.tables, 0) / tables;
    const st = zones.reduce((s, z) => s + z.series[i] * d.seatFill * z.seats, 0) / seats;
    return {
      h: `${String(d.startHour + i).padStart(2, '0')}:00`,
      table: Math.round(t),
      seat: Math.round(st)
    };
  });
  const peak = hourly.reduce((a, b) => b.table > a.table ? b : a);
  return {
    ...d,
    zones,
    tables,
    seats,
    hourly,
    peak,
    tableUtil: Math.round(mean(hourly.map(r => r.table))),
    seatUtil: Math.round(mean(hourly.map(r => r.seat)))
  };
}

// ── SQ-13 Drive-thru Cycle Time (dari import KDS) ───────────────────────────
// Cycle time = service_complete_ts − lane_enter_ts per kendaraan. Kepatuhan =
// % kendaraan dengan cycle time ≤ target. Semua angka dummy.
const DRIVE_RAW = {
  'OUT-05': {
    lastDate: '2026-11-17',
    daysImported: 7,
    daysTotal: 7,
    startHour: 6,
    lanes: 1,
    cars: [22, 48, 61, 38, 30, 54, 96, 88, 46, 34, 40, 58, 92, 84, 52, 36, 24, 14],
    avgSec: [172, 198, 214, 186, 176, 205, 262, 248, 190, 178, 184, 206, 258, 244, 196, 182, 170, 160]
  }
};

/** Ringkasan cycle time drive-thru satu outlet terhadap target (detik). */
function driveThruOf(outletId, targetSec) {
  const d = DRIVE_RAW[outletId];
  if (!d) return null;
  const hourly = d.cars.map((cars, i) => {
    const avg = d.avgSec[i];
    const p90 = Math.round(avg * 1.45);
    // Porsi kendaraan ≤ target turun saat rata-rata mendekati/melewati target.
    const within = Math.max(35, Math.min(97, Math.round(100 - (avg - targetSec * 0.58) * 0.4 * (240 / targetSec))));
    return {
      h: `${String(d.startHour + i).padStart(2, '0')}:00`,
      cars,
      avg,
      p90,
      within
    };
  });
  const cars = hourly.reduce((s, r) => s + r.cars, 0);
  const w = k => Math.round(hourly.reduce((s, r) => s + r[k] * r.cars, 0) / cars);
  const peak = hourly.reduce((a, b) => b.avg > a.avg ? b : a);
  return {
    ...d,
    hourly,
    cars,
    avg: w('avg'),
    p90: w('p90'),
    compliance: w('within'),
    peak,
    overTarget: hourly.filter(r => r.avg > targetSec).map(r => r.h)
  };
}
});
