esp.define("lib/coldchain.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.activePrecoolOf = exports.ZONE_PRESETS = exports.ZONE_KEYS = exports.STALE_MIN = exports.PRECOOL_STATUS = exports.PRECOOL_SESSION = exports.PRECOOL_NO_DROP_MIN = exports.PRECOOL_FAIL_MIN = exports.PRECOOL_ENDED = exports.PRECOOL_BASIS = exports.MAX_TOLERANCE_MIN = exports.MAX_PRECOOL_MIN = exports.MAX_CMP_PER_VEHICLE = exports.LOADING_ALLOWANCE_MIN = exports.CMP_STATUS = void 0;
exports.addCompartment = addCompartment;
exports.advancePrecool = advancePrecool;
exports.canAddCompartment = void 0;
exports.closeExcursion = closeExcursion;
exports.openExcursionOf = exports.loadPrecoolSessions = exports.loadExcursions = exports.loadCompartments = exports.lastPrecoolOf = exports.hasReefer = exports.deviationOf = exports.compartmentsOf = void 0;
exports.precoolProgress = precoolProgress;
exports.precoolingCheck = precoolingCheck;
exports.precoolingLabel = precoolingLabel;
exports.precoolingOf = precoolingOf;
exports.removeCompartment = removeCompartment;
exports.sensorIssue = exports.savePrecoolSessions = exports.saveExcursions = exports.saveCompartments = void 0;
exports.startPrecool = startPrecool;
exports.statusOf = statusOf;
exports.stopPrecool = stopPrecool;
exports.summary = summary;
exports.tempSeries = tempSeries;
exports.updateCompartment = updateCompartment;
// ============================================================================
// Cold-Chain — Fleet & Vehicle.
//
// Rantai dingin dipantau pada tiga asset type ATMD (Sheet 3/4) yang sebelumnya
// belum dipakai layar mana pun:
//   • Reefer Unit       — unit pendingin pada kendaraan
//   • Cargo Compartment — zona suhu tempat kargo (chiller / frozen / ambient)
//   • Door/Seal Sensor  — sensor pintu & segel kompartemen
//
// MVP: SATU KENDARAAN SATU KOMPARTEMEN. Keputusan ini menyederhanakan layar,
// pendaftaran, dan laporan. Struktur datanya sengaja TIDAK ikut dibatasi —
// relasinya tetap satu-ke-banyak, dan pembatasannya hanya aturan di aplikasi
// (MAX_CMP_PER_VEHICLE). Jadi kalau nanti truk berzona ganda memang ada di
// lapangan, yang dicabut cukup aturannya, tanpa memindahkan data.
//
// Unit analisisnya tetap KOMPARTEMEN, bukan kendaraan, karena ambang batas
// melekat pada zona muatan — bukan pada kendaraannya.
//
// Excursion = suhu keluar rentang [min,max] selama LEBIH LAMA dari toleransi.
// Toleransi ada supaya pembukaan pintu yang wajar saat bongkar-muat tidak
// tercatat sebagai pelanggaran; yang dinilai durasinya, bukan sekejapnya.
// ============================================================================

const CMP_KEY = tid => `atlasone_coldchain_compartments_${tid ?? 'anon'}`;
const EXC_KEY = tid => `atlasone_coldchain_excursions_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'cc' + Math.random().toString(36).slice(2, 9);

/** Preset zona suhu — mengikuti praktik distribusi farmasi & pangan.
 *
 *  `precool` = berapa menit suhu harus sudah berada di dalam rentang SEBELUM
 *  pintu dibuka untuk muat. Frozen paling lama karena massa boks yang harus
 *  didinginkan paling besar; ambient tidak memerlukannya sama sekali.
 *
 *  ANGKA SEMENTARA — menunggu penetapan QA pelanggan, dan tempat akhirnya di
 *  master zona suhu (bukan konstanta di kode), karena berbeda antar pelanggan
 *  dan antar ukuran boks. */
const ZONE_PRESETS = exports.ZONE_PRESETS = {
  frozen: {
    label: 'Frozen',
    min: -25,
    max: -18,
    setpoint: -20,
    tol: 15,
    precool: 60
  },
  chiller: {
    label: 'Chiller',
    min: 2,
    max: 8,
    setpoint: 5,
    tol: 20,
    precool: 30
  },
  cool: {
    label: 'Cool',
    min: 8,
    max: 15,
    setpoint: 12,
    tol: 30,
    precool: 20
  },
  ambient: {
    label: 'Ambient',
    min: 15,
    max: 25,
    setpoint: 20,
    tol: 60,
    precool: 0
  }
};
const ZONE_KEYS = exports.ZONE_KEYS = Object.keys(ZONE_PRESETS);
const CMP_STATUS = exports.CMP_STATUS = {
  ok: {
    label: 'Dalam batas',
    badge: 'badge-up'
  },
  warn: {
    label: 'Mendekati',
    badge: 'badge-warn'
  },
  excursion: {
    label: 'Excursion',
    badge: 'badge-critical'
  },
  stale: {
    label: 'Sensor diam',
    badge: 'badge-warn'
  },
  unlinked: {
    label: 'Belum ada data',
    badge: 'badge-warn'
  },
  off: {
    label: 'Nonaktif',
    badge: ''
  }
};

// ── Seed ────────────────────────────────────────────────────────────────────
// Empat kendaraan berpendingin; sengaja memuat satu kasus multi-zona (VH-001),
// satu excursion aktif (VH-004), dan satu sensor bermasalah (VH-007) supaya
// ketiga kondisi bisa diperagakan tanpa menunggu data nyata.
function seedCompartments() {
  const C = (vehicle, code, name, zone, over = {}) => {
    const z = ZONE_PRESETS[zone];
    return {
      id: uid(),
      vehicle,
      code,
      name,
      zone,
      setpoint: z.setpoint,
      min: z.min,
      max: z.max,
      tolerance_min: z.tol,
      precool_min: over.precool_min ?? z.precool,
      sensor_mac: over.sensor_mac || '',
      door_mac: over.door_mac || '',
      // Sengaja memakai `in`, bukan ??, supaya null bisa berarti TIDAK DIKETAHUI.
      // Kompartemen tanpa sensor tidak boleh mengaku pintunya tertutup atau
      // baterainya 92% — itu angka bawaan, bukan bacaan perangkat.
      battery: 'battery' in over ? over.battery : 92,
      rssi: 'rssi' in over ? over.rssi : -61,
      door: 'door' in over ? over.door : 'closed',
      last_seen: over.last_seen ?? 0,
      // menit sejak data terakhir
      temp: 'temp' in over ? over.temp : z.setpoint,
      humidity: over.humidity ?? 55,
      active: over.active ?? true
    };
  };
  // Satu kompartemen per kendaraan, satu kendaraan per kondisi — supaya kelima
  // status tetap bisa diperagakan tanpa melanggar aturan satu banding satu.
  return [
  // VH-001 — normal
  C('VH-001', 'CMP-001', 'Zona Kargo — Frozen', 'frozen', {
    sensor_mac: 'C4:BE:84:12:AA:01',
    door_mac: 'C4:BE:84:12:DD:01',
    temp: -19.4,
    battery: 88,
    rssi: -58
  }),
  // VH-003 — mendekati batas atas
  C('VH-003', 'CMP-002', 'Kabin Kargo — Chiller', 'chiller', {
    sensor_mac: 'C4:BE:84:12:AA:03',
    door_mac: 'C4:BE:84:12:DD:03',
    temp: 7.6,
    battery: 74,
    rssi: -70
  }),
  // VH-004 — excursion aktif, pintu terbuka saat transit
  C('VH-004', 'CMP-003', 'Zona Utama — Frozen', 'frozen', {
    sensor_mac: 'C4:BE:84:12:AA:04',
    door_mac: 'C4:BE:84:12:DD:04',
    temp: -11.2,
    battery: 69,
    rssi: -74,
    door: 'open'
  }),
  // VH-007 — sensor diam 3 jam, data tidak bisa dipercaya
  C('VH-007', 'CMP-004', 'Zona Utama — Chiller', 'chiller', {
    sensor_mac: 'C4:BE:84:12:AA:05',
    door_mac: '',
    temp: 5.1,
    battery: 12,
    rssi: -88,
    last_seen: 184
  }),
  // VH-008 — didaftarkan, perangkat belum terpasang, zona belum dipakai.
  // battery/rssi/door sengaja null: belum ada yang mengukurnya.
  C('VH-008', 'CMP-005', 'Zona Kargo — Ambient', 'ambient', {
    sensor_mac: '',
    temp: null,
    battery: null,
    rssi: null,
    door: null,
    active: false
  })];
}
function seedExcursions() {
  return [{
    id: uid(),
    compartment: 'CMP-003',
    vehicle: 'VH-004',
    start: '2026-08-26 07:12',
    end: null,
    duration_min: 96,
    peak: -11.2,
    limit: -18,
    affected_units: 180,
    confidence: 0.9,
    recovery_cost_idr: 750000,
    cause: 'Pintu terbuka saat transit',
    status: 'open',
    action: null,
    actor: null
  }, {
    id: uid(),
    compartment: 'CMP-002',
    vehicle: 'VH-003',
    start: '2026-08-24 13:40',
    end: '2026-08-24 14:05',
    duration_min: 25,
    peak: 9.8,
    limit: 8,
    affected_units: 150,
    confidence: 0.8,
    recovery_cost_idr: 0,
    cause: 'Bongkar muat melebihi jadwal',
    status: 'closed',
    action: 'Kargo diperiksa, mutu masih layak. Driver diingatkan soal durasi bongkar.',
    actor: 'Rina Wijaya'
  }, {
    id: uid(),
    compartment: 'CMP-001',
    vehicle: 'VH-001',
    start: '2026-08-21 02:15',
    end: '2026-08-21 02:38',
    duration_min: 23,
    peak: -16.9,
    limit: -18,
    cause: 'Siklus defrost reefer',
    status: 'closed',
    action: 'Normal — siklus defrost terjadwal, di luar toleransi 15 menit karena beban penuh.',
    actor: 'Budi Santoso'
  }];
}

// Excursion contoh untuk periode keuangan Oktober–November 2026 — satu per
// tingkat keparahan, supaya Dashboard Finansial Fleet (tab Excursion & Per
// Trip) bisa diperagakan. ID tetap supaya bisa ditambahkan ke data yang sudah
// tersimpan tanpa menggandakan. Satu excursion sengaja belum diisi jumlah
// produk terdampaknya (menunggu QA).
const FIN_EXCURSIONS = [{
  id: 'exc-fin-01',
  compartment: 'CMP-002',
  vehicle: 'VH-003',
  start: '2026-10-05 10:20',
  end: '2026-10-05 11:20',
  duration_min: 60,
  peak: 12.5,
  limit: 8,
  cause: 'Pintu terbuka saat bongkar di gudang pelanggan',
  status: 'closed',
  action: 'Produk dicek QA, 200 unit dikarantina.',
  actor: 'Rina Wijaya',
  affected_units: 200,
  confidence: 0.8,
  recovery_cost_idr: 500000
}, {
  id: 'exc-fin-02',
  compartment: 'CMP-001',
  vehicle: 'VH-001',
  start: '2026-10-22 14:05',
  end: '2026-10-22 14:30',
  duration_min: 25,
  peak: -16.5,
  limit: -18,
  cause: 'Antrean loading dock',
  status: 'closed',
  action: 'Mutu masih layak, dicatat untuk evaluasi jadwal dock.',
  actor: 'Budi Santoso',
  affected_units: 150,
  confidence: 0.8,
  recovery_cost_idr: 0
}, {
  id: 'exc-fin-03',
  compartment: 'CMP-004',
  vehicle: 'VH-007',
  start: '2026-10-28 08:40',
  end: '2026-10-28 09:10',
  duration_min: 30,
  peak: 9.5,
  limit: 8,
  cause: 'Reefer telat menyala setelah istirahat driver',
  status: 'closed',
  action: null,
  actor: 'Agus Salim'
}, {
  id: 'exc-fin-04',
  compartment: 'CMP-003',
  vehicle: 'VH-004',
  start: '2026-11-02 06:30',
  end: '2026-11-02 09:50',
  duration_min: 200,
  peak: -8,
  limit: -18,
  cause: 'Kompresor reefer gagal (tiket INC-014)',
  status: 'closed',
  action: 'Produk frozen dimusnahkan sebagian, kargo dipindah ke unit cadangan.',
  actor: 'Slamet Riyadi',
  affected_units: 120,
  confidence: 0.9,
  recovery_cost_idr: 750000
}];
const load = (key, seedFn) => {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const a = JSON.parse(raw);
      if (Array.isArray(a)) return a;
    }
  } catch {}
  const s = seedFn();
  try {
    localStorage.setItem(key, JSON.stringify(s));
  } catch {}
  return s;
};
const loadCompartments = tid => load(CMP_KEY(tid), seedCompartments);
exports.loadCompartments = loadCompartments;
const saveCompartments = (tid, list) => {
  try {
    localStorage.setItem(CMP_KEY(tid), JSON.stringify(list));
  } catch {}
};
exports.saveCompartments = saveCompartments;
const loadExcursions = tid => {
  const list = load(EXC_KEY(tid), seedExcursions);
  // Lengkapi data yang sudah tersimpan dengan excursion contoh periode keuangan.
  const have = new Set(list.map(e => e.id));
  const add = FIN_EXCURSIONS.filter(e => !have.has(e.id));
  if (!add.length) return list;
  const next = [...list, ...add];
  try {
    localStorage.setItem(EXC_KEY(tid), JSON.stringify(next));
  } catch {}
  return next;
};
exports.loadExcursions = loadExcursions;
const saveExcursions = (tid, list) => {
  try {
    localStorage.setItem(EXC_KEY(tid), JSON.stringify(list));
  } catch {}
};

/** Kompartemen milik satu kendaraan. */
exports.saveExcursions = saveExcursions;
const compartmentsOf = (tid, vehicleCode) => loadCompartments(tid).filter(c => c.vehicle === vehicleCode);

/** Kendaraan ini berpendingin? Dinilai dari ADA-TIDAKNYA kompartemen terdaftar,
 *  bukan dari flag terpisah — supaya tidak mungkin ada kendaraan bertanda
 *  reefer tapi tanpa zona, atau sebaliknya. */
exports.compartmentsOf = compartmentsOf;
const hasReefer = (tid, vehicleCode) => compartmentsOf(tid, vehicleCode).length > 0;

/** Batas kompartemen per kendaraan. MVP: satu. Aturan aplikasi, bukan skema —
 *  mencabutnya cukup mengubah angka ini. */
exports.hasReefer = hasReefer;
const MAX_CMP_PER_VEHICLE = exports.MAX_CMP_PER_VEHICLE = 1;

/** Kendaraan ini masih boleh ditambah kompartemen? */
const canAddCompartment = (tid, vehicleCode) => compartmentsOf(tid, vehicleCode).length < MAX_CMP_PER_VEHICLE;
exports.canAddCompartment = canAddCompartment;
function addCompartment(tid, patch) {
  const list = loadCompartments(tid);
  const sudah = list.filter(c => c.vehicle === patch.vehicle).length;
  if (sudah >= MAX_CMP_PER_VEHICLE) {
    throw new Error(`Satu kendaraan hanya boleh punya ${MAX_CMP_PER_VEHICLE} kompartemen`);
  }
  const n = list.length + 1;
  const next = [...list, {
    id: uid(),
    code: `CMP-${String(n).padStart(3, '0')}`,
    ...patch
  }];
  saveCompartments(tid, next);
  return next;
}
function updateCompartment(tid, id, patch) {
  const next = loadCompartments(tid).map(c => c.id === id ? {
    ...c,
    ...patch
  } : c);
  saveCompartments(tid, next);
  return next;
}
function removeCompartment(tid, id) {
  const next = loadCompartments(tid).filter(c => c.id !== id);
  saveCompartments(tid, next);
  return next;
}

/** Ambang "sensor diam" — di atas ini angkanya tidak boleh dipercaya. */
const STALE_MIN = exports.STALE_MIN = 30;

/** Batas atas toleransi yang boleh diisi manusia. Tanpa batas, toleransi besar
 *  membuat excursion tidak pernah tercatat — pengawasan mati tanpa terlihat. */
const MAX_TOLERANCE_MIN = exports.MAX_TOLERANCE_MIN = 120;

/** Batas atas ambang pre-cooling yang boleh diisi manusia. */
const MAX_PRECOOL_MIN = exports.MAX_PRECOOL_MIN = 240;

/**
 * Status satu kompartemen. Urutan penilaian sengaja menempatkan `stale` lebih
 * dulu daripada suhu: kalau sensornya sudah lama tidak mengirim, angka suhu
 * terakhir tidak menggambarkan keadaan sekarang, jadi menyatakan "dalam batas"
 * justru menyesatkan.
 */
function statusOf(c) {
  if (!c.active) return 'off';
  // Tanpa sensor, atau sensor terpasang tapi belum pernah mengirim, kompartemen
  // ini tidak diketahui keadaannya. Menyebutnya "dalam batas" adalah pernyataan
  // yang tidak dimiliki datanya.
  if (!c.sensor_mac || c.temp == null) return 'unlinked';
  if ((c.last_seen ?? 0) > STALE_MIN) return 'stale';
  const span = c.max - c.min;
  const margin = Math.max(span * 0.1, 0.5); // 10% rentang, minimal 0,5°C
  if (c.temp < c.min || c.temp > c.max) return 'excursion';
  if (c.temp < c.min + margin || c.temp > c.max - margin) return 'warn';
  return 'ok';
}

/** Selisih terhadap batas terdekat — negatif berarti masih di dalam rentang. */
const deviationOf = c => c.temp == null ? 0 : c.temp > c.max ? +(c.temp - c.max).toFixed(1) : c.temp < c.min ? +(c.min - c.temp).toFixed(1) : 0;

/** Sensor perlu perhatian? Baterai lemah, sinyal payah, atau sudah diam. */
exports.deviationOf = deviationOf;
const sensorIssue = c => {
  if (!c.active) return null;
  // Belum terpasang BUKAN sensor diam. Yang pertama pekerjaan yang belum
  // selesai, yang kedua perangkat terpasang yang berhenti mengirim.
  if (!c.sensor_mac) return 'Sensor belum terpasang';
  if ((c.last_seen ?? 0) > STALE_MIN) return `Tidak mengirim data ${c.last_seen} menit`;
  if ((c.battery ?? 100) < 20) return `Baterai ${c.battery}%`;
  if ((c.rssi ?? 0) < -85) return `Sinyal lemah ${c.rssi} dBm`;
  return null;
};

/** Excursion yang masih terbuka untuk satu kompartemen. */
exports.sensorIssue = sensorIssue;
const openExcursionOf = (tid, cmpCode) => loadExcursions(tid).find(e => e.compartment === cmpCode && e.status === 'open') || null;

/** Tutup excursion dengan catatan tindakan — bukti kepatuhan ke pelanggan. */
exports.openExcursionOf = openExcursionOf;
function closeExcursion(tid, id, action, actor) {
  const next = loadExcursions(tid).map(e => e.id === id ? {
    ...e,
    status: 'closed',
    action,
    actor
  } : e);
  saveExcursions(tid, next);
  return next;
}

/** Ringkasan untuk KPI halaman. */
function summary(tid) {
  const cs = loadCompartments(tid);
  const by = s => cs.filter(c => statusOf(c) === s).length;
  return {
    total: cs.length,
    aktif: cs.filter(c => c.active).length,
    ok: by('ok'),
    warn: by('warn'),
    excursion: by('excursion'),
    stale: by('stale'),
    doorOpen: cs.filter(c => c.active && c.door === 'open').length,
    sensorIssues: cs.filter(c => sensorIssue(c)).length,
    openExcursions: loadExcursions(tid).filter(e => e.status === 'open').length
  };
}

// ════════════════════════════════════════════════════════════════════════════
// PRE-COOLING
//
// Pre-cooling adalah pertanyaan PER PENGIRIMAN, bukan sifat tetap sebuah zona:
// "apakah boks sudah dingin sebelum pintu dibuka untuk muat?" Karena itu
// hasilnya melekat ke trip, bukan ke kompartemen, dan TIDAK PERNAH diketik.
//
// Sebelumnya ada kolom boolean `precooled` yang nilainya ditulis di kode dan
// tidak punya sumber apa pun. Kolom itu dibuang — lihat catatan di bawah.
//
// Acuan yang BENAR adalah kejadian pintu pertama sebelum muat. Sensor pintu
// belum terpasang, jadi sementara dipakai jam berangkat dikurangi perkiraan
// lama muat. Begitu kejadian pintu tersedia, ganti PRECOOL_BASIS dan refMin —
// sisanya tidak perlu diubah.
//
// Riwayat suhunya masih memakai tempSeries (deret bangkitan). Begitu BE
// menyediakan endpoint riwayat, ganti pemanggilannya saja.
// ════════════════════════════════════════════════════════════════════════════

/** Perkiraan lama muat, dipakai hanya selama belum ada sensor pintu. */
const LOADING_ALLOWANCE_MIN = exports.LOADING_ALLOWANCE_MIN = 45;
const PRECOOL_BASIS = exports.PRECOOL_BASIS = `jam berangkat − ${LOADING_ALLOWANCE_MIN} mnt · sensor pintu belum terpasang`;
const PRECOOL_STATUS = exports.PRECOOL_STATUS = {
  // "Siap muat" adalah urusan FR-FL-028 (Loading readiness: sanitasi &
  // kompatibilitas produk). Pre-cooling hanya salah satu syaratnya, jadi
  // labelnya dibatasi pada suhu saja.
  ok: {
    label: 'Suhu siap',
    badge: 'badge-up'
  },
  kurang: {
    label: 'Belum cukup dingin',
    badge: 'badge-warn'
  },
  na: {
    label: 'Tidak berlaku',
    badge: ''
  },
  unknown: {
    label: 'Tidak dapat dipastikan',
    badge: ''
  }
};

/** Batas penelusuran mundur — 12 jam sudah jauh melampaui ambang mana pun. */
const PRECOOL_LOOKBACK_MIN = 720;
const hhmm = mins => {
  const m = (mins % 1440 + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/**
 * Menilai pre-cooling satu kompartemen terhadap satu jam keberangkatan.
 *
 * Mengembalikan { status, minutes, required, temp, refLabel, basis }.
 *   ok      — suhu sudah di dalam rentang ≥ ambang zona sebelum acuan
 *   kurang  — sudah di dalam rentang, tetapi belum selama ambangnya
 *   na      — zona ini tidak memerlukan pre-cooling (ambient)
 *   unknown — tidak ada sensor, atau jam berangkat belum diisi
 *
 * Yang dihitung adalah lama suhu berada DI DALAM RENTANG, bukan menyentuh
 * setpoint. Banyak operator sengaja mendinginkan lebih rendah dari setpoint
 * untuk memberi cadangan sebelum pintu dibuka, dan itu praktik yang benar.
 */
function precoolingCheck(c, departISO) {
  if (!c) return null;
  const required = Number(c.precool_min ?? ZONE_PRESETS[c.zone]?.precool ?? 0);
  const basis = PRECOOL_BASIS;
  if (!(required > 0)) {
    return {
      status: 'na',
      required: 0,
      basis,
      note: 'zona ini tidak memerlukan pre-cooling'
    };
  }
  if (!c.sensor_mac) {
    return {
      status: 'unknown',
      required,
      basis,
      note: 'sensor belum terpasang'
    };
  }
  if (!departISO) {
    return {
      status: 'unknown',
      required,
      basis,
      note: 'jam berangkat belum diisi'
    };
  }
  const d = new Date(departISO);
  if (Number.isNaN(d.getTime())) {
    return {
      status: 'unknown',
      required,
      basis,
      note: 'jam berangkat tidak terbaca'
    };
  }
  const STEP = 10;
  const series = tempSeries(c, 1440 / STEP);
  const refMin = d.getHours() * 60 + d.getMinutes() - LOADING_ALLOWANCE_MIN;
  const refIdx = (Math.floor((refMin % 1440 + 1440) % 1440 / STEP) + series.length) % series.length;
  let run = 0;
  const maxSteps = Math.min(series.length, PRECOOL_LOOKBACK_MIN / STEP);
  for (let k = 0; k < maxSteps; k++) {
    const s = series[(refIdx - k + series.length) % series.length];
    if (s.suhu > c.max || s.suhu < c.min) break;
    run++;
  }
  const minutes = run * STEP;
  return {
    status: minutes >= required ? 'ok' : 'kurang',
    minutes,
    capped: run >= maxSteps,
    required,
    temp: series[refIdx].suhu,
    refLabel: hhmm(refMin),
    basis
  };
}

/** Pre-cooling kendaraan (kompartemen tunggalnya) terhadap satu keberangkatan. */
function precoolingOf(tid, vehicleCode, departISO) {
  const c = compartmentsOf(tid, vehicleCode).find(x => x.active);
  return c ? {
    ...precoolingCheck(c, departISO),
    compartment: c
  } : null;
}

/** Ringkasan satu baris untuk ditampilkan — angka, bukan sekadar ya/tidak. */
function precoolingLabel(r) {
  if (!r) return '—';
  if (r.status === 'na') return PRECOOL_STATUS.na.label;
  if (r.status === 'unknown') return `${PRECOOL_STATUS.unknown.label} · ${r.note}`;
  const lama = r.capped ? `> ${Math.floor(r.minutes / 60)} jam` : `${r.minutes} mnt`;
  return `${lama} pada ${r.temp}°C · ambang ${r.required} mnt`;
}

// ════════════════════════════════════════════════════════════════════════════
// SESI PRE-COOLING  (FR-FL-027)
//
// PRD meminta enam hal dilacak: setpoint, waktu mulai, suhu saat ini,
// stabilisasi, waktu mencapai target, dan penyelesaian. Begitu ada waktu mulai
// dan penyelesaian, pre-cooling bukan lagi penilaian sesaat melainkan sebuah
// PROSES yang punya awal, jalan, dan akhir — dan prosesnya sendiri disimpan
// sebagai catatan, karena inilah yang ditunjukkan ke pelanggan.
//
// Tahapannya lima:
//   cooling → suhu masih di luar rentang dan sedang diturunkan
//   reached → suhu pertama kali masuk rentang (BELUM siap: yang dingin baru
//             udaranya, dinding boks belum)
//   done    → suhu bertahan di dalam rentang selama ambang zona
//   failed  → tidak pernah mencapai target, atau suhu tidak turun sama sekali
//   stopped → dihentikan manusia sebelum selesai (wajib beralasan)
//
// Suhu keluar rentang di tengah jalan membuat hitungan stabilisasi MULAI DARI
// NOL. Itu bukan kekeliruan, itu memang maksudnya.
//
// Tombol Mulai hanya menetapkan WAKTU MULAI. Mencapai target, stabilisasi, dan
// hasil akhirnya tetap dihitung dari suhu — tidak ada tombol untuk menyatakan
// selesai, karena yang begitu berhenti menjadi bukti dan berubah jadi pengakuan.
// ════════════════════════════════════════════════════════════════════════════

const PRE_KEY = tid => `atlasone_precool_sessions_${tid ?? 'anon'}`;
const PRECOOL_SESSION = exports.PRECOOL_SESSION = {
  cooling: {
    label: 'Menurunkan suhu',
    badge: 'badge-warn'
  },
  reached: {
    label: 'Mencapai target',
    badge: 'badge-cyan'
  },
  done: {
    label: 'Suhu siap',
    badge: 'badge-up'
  },
  failed: {
    label: 'Gagal',
    badge: 'badge-critical'
  },
  stopped: {
    label: 'Dihentikan',
    badge: ''
  }
};
const PRECOOL_ENDED = exports.PRECOOL_ENDED = ['done', 'failed', 'stopped'];

/** Suhu belum turun sejak dimulai — biasanya pendingin belum dinyalakan. */
const PRECOOL_NO_DROP_MIN = exports.PRECOOL_NO_DROP_MIN = 30;
/** Batas menyerah bila target tak kunjung tercapai. Menunggu penetapan Ops. */
const PRECOOL_FAIL_MIN = exports.PRECOOL_FAIL_MIN = 180;
const loadPrecoolSessions = tid => {
  try {
    const a = JSON.parse(localStorage.getItem(PRE_KEY(tid)) || 'null');
    if (Array.isArray(a)) return a;
  } catch {}
  return [];
};
exports.loadPrecoolSessions = loadPrecoolSessions;
const savePrecoolSessions = (tid, list) => {
  try {
    localStorage.setItem(PRE_KEY(tid), JSON.stringify(list));
  } catch {}
};
exports.savePrecoolSessions = savePrecoolSessions;
const minutesBetween = (a, b) => Math.max(0, Math.floor((new Date(b) - new Date(a)) / 60000));

/** Sesi yang belum berakhir untuk satu kompartemen. */
const activePrecoolOf = (tid, cmpCode) => loadPrecoolSessions(tid).find(s => s.compartment === cmpCode && !PRECOOL_ENDED.includes(s.status)) || null;

/** Sesi terakhir kompartemen ini, berakhir maupun belum. */
exports.activePrecoolOf = activePrecoolOf;
const lastPrecoolOf = (tid, cmpCode) => loadPrecoolSessions(tid).filter(s => s.compartment === cmpCode).sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))[0] || null;

/**
 * Memulai sesi. Waktunya SELALU sekarang — tidak ada isian jam mulai, karena
 * jam mulai yang bisa diketik membuat catatan ini berhenti menjadi bukti.
 * Suhu saat penekanan ikut disimpan supaya klaimnya bisa diperiksa.
 */
exports.lastPrecoolOf = lastPrecoolOf;
function startPrecool(tid, c, opts = {}) {
  if (!c) throw new Error('Kompartemen tidak ditemukan');
  if (!c.active) throw new Error('Kompartemen sedang nonaktif');
  if (!c.sensor_mac) throw new Error('Sensor belum terpasang — sesi tidak akan bisa dinilai');
  if (activePrecoolOf(tid, c.code)) throw new Error('Sudah ada sesi pre-cooling yang berjalan');
  const now = new Date().toISOString();
  const inRange = c.temp != null && c.temp >= c.min && c.temp <= c.max;
  const sesi = {
    id: uid(),
    compartment: c.code,
    vehicle: c.vehicle,
    trip_id: opts.tripId || null,
    // Salinan ambang: mengubah master besok tidak boleh mengubah hasil sesi hari ini.
    setpoint: c.setpoint,
    min: c.min,
    max: c.max,
    required_min: Number(c.precool_min ?? ZONE_PRESETS[c.zone]?.precool ?? 0),
    started_at: now,
    start_source: opts.source || 'manual',
    start_by: opts.by || null,
    start_temp: c.temp ?? null,
    reached_at: inRange ? now : null,
    stable_since: inRange ? now : null,
    done_at: null,
    ended_at: null,
    end_reason: null,
    status: inRange ? 'reached' : 'cooling'
  };
  savePrecoolSessions(tid, [sesi, ...loadPrecoolSessions(tid)]);
  return sesi;
}

/** Menghentikan sesi sebelum selesai. Alasan wajib (aturan P5 modul ini). */
function stopPrecool(tid, id, reason) {
  if (!String(reason || '').trim()) throw new Error('Alasan wajib diisi');
  const now = new Date().toISOString();
  const next = loadPrecoolSessions(tid).map(s => s.id === id ? {
    ...s,
    status: 'stopped',
    ended_at: now,
    end_reason: String(reason).trim()
  } : s);
  savePrecoolSessions(tid, next);
  return next;
}

/**
 * Menjalankan sesi satu langkah terhadap suhu terkini. Dipanggil berkala oleh
 * layar. Perpindahan tahap disimpan supaya waktu mencapai target dan waktu
 * penyelesaian tercatat sebagai kejadian, bukan dihitung ulang tiap render.
 */
function advancePrecool(tid, sesi, c, now = new Date()) {
  if (!sesi || PRECOOL_ENDED.includes(sesi.status)) return sesi;
  const iso = now.toISOString();
  const t = c?.temp;
  const inRange = t != null && t >= sesi.min && t <= sesi.max;
  let n = {
    ...sesi
  };
  if (inRange) {
    if (!n.reached_at) n.reached_at = iso;
    if (!n.stable_since) n.stable_since = iso;
    n.status = 'reached';
    if (minutesBetween(n.stable_since, iso) >= n.required_min) {
      n.status = 'done';
      n.done_at = iso;
      n.ended_at = iso;
      n.end_reason = 'stabil sesuai ambang';
    }
  } else {
    // Keluar rentang lagi: hitungan stabilisasi mulai dari nol.
    n.stable_since = null;
    n.status = 'cooling';
    const jalan = minutesBetween(n.started_at, iso);
    const turun = n.start_temp != null && t != null ? n.start_temp - t : null;
    if (!n.reached_at && jalan >= PRECOOL_NO_DROP_MIN && (turun == null || turun <= 0.5)) {
      n.status = 'failed';
      n.ended_at = iso;
      n.end_reason = 'suhu tidak turun sejak dimulai';
    } else if (!n.reached_at && jalan >= PRECOOL_FAIL_MIN) {
      n.status = 'failed';
      n.ended_at = iso;
      n.end_reason = 'target tidak tercapai';
    }
  }
  if (JSON.stringify(n) !== JSON.stringify(sesi)) {
    savePrecoolSessions(tid, loadPrecoolSessions(tid).map(s => s.id === n.id ? n : s));
  }
  return n;
}

/** Angka-angka untuk ditampilkan, termasuk perkiraan waktu mencapai target. */
function precoolProgress(sesi, c, now = new Date()) {
  if (!sesi) return null;
  const iso = now.toISOString();
  const akhir = sesi.ended_at || iso;
  const elapsed = minutesBetween(sesi.started_at, akhir);
  const stable = sesi.stable_since ? minutesBetween(sesi.stable_since, akhir) : 0;
  const sisa = Math.max(0, sesi.required_min - stable);

  // Perkiraan mencapai target dari laju pendinginan sejauh ini. Hanya
  // ditampilkan bila suhunya memang sedang turun — menebak saat suhu diam
  // hanya akan memberi angka yang salah dengan percaya diri.
  let eta = null;
  const t = c?.temp;
  if (sesi.status === 'cooling' && t != null && sesi.start_temp != null && elapsed > 0) {
    const laju = (sesi.start_temp - t) / elapsed; // °C per menit
    const jarak = t > sesi.max ? t - sesi.max : t < sesi.min ? sesi.min - t : 0;
    if (laju > 0.01 && jarak > 0) eta = Math.ceil(jarak / laju);
  }
  return {
    elapsed,
    stable,
    sisa,
    eta,
    required: sesi.required_min,
    status: sesi.status
  };
}

/**
 * Deret suhu satu kompartemen untuk grafik — dibangkitkan deterministik dari
 * kode kompartemen, bukan acak, supaya bentuk grafiknya sama tiap kali dibuka.
 * Data deret waktu sungguhan belum ada di prototype; ini penggantinya sampai
 * BE menyediakan endpoint riwayat.
 */
function tempSeries(c, points = 48) {
  const seed = [...String(c.code)].reduce((h, ch) => h * 31 + ch.charCodeAt(0) >>> 0, 7);
  const out = [];
  // Ekor drift & label jam dihitung dari jumlah titik, supaya deret bisa
  // diminta pada resolusi berapa pun (48 titik = 30 menit, 144 = 10 menit)
  // tanpa mengubah bentuk grafiknya.
  const stepMin = 1440 / points;
  const tail = Math.max(2, Math.round(points / 6));
  const pad = n => String(n).padStart(2, '0');
  for (let i = 0; i < points; i++) {
    const t = (seed + i * 97) % 1000 / 1000;
    const wave = Math.sin(i / points * Math.PI * 3 + seed % 7) * ((c.max - c.min) * 0.18);
    const akhir = c.temp ?? c.setpoint;
    const drift = i > points - tail ? (akhir - c.setpoint) * ((i - (points - tail)) / tail) : 0;
    const menit = Math.round(i * stepMin);
    const jam = pad(Math.floor(menit / 60)) + ':' + pad(menit % 60);
    out.push({
      jam,
      suhu: +(c.setpoint + wave + drift + (t - 0.5) * 0.4).toFixed(1),
      min: c.min,
      max: c.max,
      setpoint: c.setpoint
    });
  }
  return out;
}
});
