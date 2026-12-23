esp.define("lib/esthinkExpansion.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.rp = exports.pct = exports.oeeOf = exports.num = exports.healthScore = exports.healthBand = exports.PII_QUARANTINE = exports.PII_FIELDS = exports.OT_DEVICES = exports.MFG_RELIABILITY = exports.MFG_PPE_ZONES = exports.MFG_PARETO = exports.MFG_LINES = exports.METH = exports.LDAP = exports.HC_WARD = exports.HC_STAFF = exports.HC_SITES = exports.HC_POLI = exports.HC_PHARMACY = exports.HC_LOV = exports.HC_IGD = exports.HC_FLOW = exports.HC_CLAIMS = exports.EDGE_BOX = exports.COA_MAP = exports.BLD_PARKING = exports.BLD_FLOORS = exports.BLD_FIN = exports.BLD_CHILLERS = exports.BLD_AGING = exports.BH_TREND = exports.BH_SITES = exports.BH_PROJECTION = exports.BH_PL = exports.BH_COMPONENTS = exports.BH_CASH = exports.BH_BUDGET = exports.BH_BS = exports.BH_AGING = void 0;
// ============================================================================
// ESTHINK v3.0 Expansion — data contoh untuk prototipe Wave 2.
// Sumber: ESTHINK PRD v3.0 (24 Nov 2026) — Epic M (Healthcare), N (Manufacturing),
// O (Building), P (Edge & Compliance), Q (Business Health), Appendix B (inventori screen),
// bagian 12.5–12.8 (kamus KPI). Semua angka di sini SIMULASI; formula mengikuti PRD.
// ============================================================================

const r1 = n => Math.round(n * 10) / 10;
const pct = n => `${r1(n).toString().replace('.', ',')}%`;
exports.pct = pct;
const rp = n => n >= 1e9 ? `Rp ${r1(n / 1e9).toString().replace('.', ',')} M` : n >= 1e6 ? `Rp ${r1(n / 1e6).toString().replace('.', ',')} jt` : `Rp ${Math.round(n).toLocaleString('id-ID')}`;
exports.rp = rp;
const { num } = require("./format.js");

// Metodologi KPI (format MethodologyTip: formula, coverage, freshness, caveat)
exports.num = num;
const METH = exports.METH = {
  waitOpd: {
    formula: 'Timestamp diperiksa − timestamp registrasi; median & P90 per poli',
    coverage: 'Encounter dengan dua timestamp lengkap',
    freshness: 'Agregat 15 menit',
    caveat: 'Default target ≤ 60 menit (SPM RS) [PROPOSED]. Measured vs proxy dilabeli.'
  },
  pharmacy: {
    formula: 'Obat diserahkan − resep diterima, dipisah jadi / racikan',
    coverage: 'Resep dengan status serah',
    freshness: 'Agregat 15 menit',
    caveat: 'Default target ≤ 30 / ≤ 60 menit (SPM RS) [PROPOSED].'
  },
  igd: {
    formula: 'Penanganan dokter − kedatangan pasien',
    coverage: 'Kunjungan IGD',
    freshness: 'Agregat 15 menit',
    caveat: 'Tidak menilai dokter individual. Target ≤ 5 menit [PROPOSED].'
  },
  bor: {
    formula: 'Hari perawatan ÷ (TT tersedia × hari periode) × 100%',
    coverage: 'Seluruh TT aktif',
    freshness: 'Harian',
    caveat: 'TT = 0 → N/A. Acuan ideal 60–85%.'
  },
  alos: {
    formula: 'Total hari rawat pasien keluar ÷ jumlah pasien keluar',
    coverage: 'Pasien keluar periode berjalan',
    freshness: 'Harian',
    caveat: 'Jumlah sampel minimum ditampilkan.'
  },
  sdmPerPx: {
    formula: 'Biaya SDM agregat unit (HRIS) ÷ pasien unit',
    coverage: 'Unit dengan ≥ 5 staf',
    freshness: 'Bulanan',
    caveat: 'Agregat unit; sel < 5 staf disuppress.'
  },
  revPerBed: {
    formula: 'Pendapatan rawat inap ÷ TT tersedia',
    coverage: 'Pendapatan rawat inap periode',
    freshness: 'Bulanan',
    caveat: 'Basis pendapatan (bruto/neto, klaim BPJS) wajib dikonfigurasi.'
  },
  oee: {
    formula: 'Availability × Performance × Quality (ISO 22400-2)',
    coverage: 'Lini dengan planned production time',
    freshness: 'Per menit',
    caveat: 'Tanpa planned production time → N/A.'
  },
  mtbf: {
    formula: 'MTBF = run time ÷ jumlah kegagalan; MTTR = Σ waktu perbaikan ÷ jumlah kegagalan',
    coverage: 'Minimum 3 event',
    freshness: 'Harian',
    caveat: 'Kurang dari 3 event → N/A.'
  },
  dtCost: {
    formula: 'Output hilang × kontribusi margin per unit',
    coverage: 'Downtime tidak terencana',
    freshness: 'Per jam',
    caveat: 'Label "estimasi".'
  },
  ppe: {
    formula: 'Observasi patuh ÷ observasi valid per zona',
    coverage: 'Zona dengan kamera Vision',
    freshness: 'Per 5 menit',
    caveat: 'Agregat zona, tanpa identitas. Bergantung vendor Vision (DP-15).'
  },
  eui: {
    formula: 'kWh ÷ m² area terkondisi per periode',
    coverage: 'Area terkonfigurasi',
    freshness: 'Harian',
    caveat: 'Area wajib dikonfigurasi.'
  },
  chiller: {
    formula: 'kW listrik ÷ refrigeration ton (kW/RT)',
    coverage: 'Chiller dengan data beban & daya',
    freshness: 'Per 15 menit',
    caveat: 'Rekomendasi AI — butuh data beban & daya chiller.'
  },
  rentM2: {
    formula: 'Pendapatan sewa ÷ NLA tersewa',
    coverage: 'Kontrak sewa aktif',
    freshness: 'Bulanan',
    caveat: 'Basis accrual konsisten.'
  },
  noi: {
    formula: 'Pendapatan operasional gedung − beban operasional',
    coverage: 'Gedung dengan data OPEX',
    freshness: 'Bulanan',
    caveat: 'Tidak termasuk bunga & penyusutan.'
  },
  health: {
    formula: 'Σ (bobot × skor komponen), skala 0–100',
    coverage: 'Entitas dengan trial balance terhubung',
    freshness: 'Bulanan (periode tutup)',
    caveat: 'Sehat ≥ 70, Waspada 50–69, Kritis < 50 [PROPOSED]. Bukan rating kredit.'
  }
};

// ── Healthcare (Epic M) ─────────────────────────────────────────────────────
const HC_SITES = exports.HC_SITES = ['RS Arunika Pusat', 'Klinik Arunika BSD'];
const HC_POLI = exports.HC_POLI = [{
  site: 'RS Arunika Pusat',
  poli: 'Penyakit Dalam',
  median: 52,
  p90: 88,
  queue: 17,
  waitRoom: 82,
  source: 'SIMRS',
  measured: true
}, {
  site: 'RS Arunika Pusat',
  poli: 'Anak',
  median: 38,
  p90: 61,
  queue: 9,
  waitRoom: 64,
  source: 'SIMRS',
  measured: true
}, {
  site: 'RS Arunika Pusat',
  poli: 'Bedah',
  median: 71,
  p90: 115,
  queue: 12,
  waitRoom: 91,
  source: 'SIMRS',
  measured: true
}, {
  site: 'RS Arunika Pusat',
  poli: 'Obgyn',
  median: 44,
  p90: 70,
  queue: 8,
  waitRoom: 58,
  source: 'Vision',
  measured: false
}, {
  site: 'Klinik Arunika BSD',
  poli: 'Umum',
  median: 26,
  p90: 43,
  queue: 6,
  waitRoom: 47,
  source: 'SIMRS',
  measured: true
}, {
  site: 'Klinik Arunika BSD',
  poli: 'Gigi',
  median: 33,
  p90: 55,
  queue: 4,
  waitRoom: 39,
  source: 'SIMRS',
  measured: true
}];
const HC_PHARMACY = exports.HC_PHARMACY = {
  jadi: {
    median: 24,
    target: 30
  },
  racikan: {
    median: 57,
    target: 60
  }
};
const HC_IGD = exports.HC_IGD = {
  median: 4.3,
  target: 5,
  visitsToday: 46
};
const HC_FLOW = exports.HC_FLOW = [{
  stage: 'Registrasi → Triase/Skrining',
  median: 9,
  target: 10
}, {
  stage: 'Triase → Pemeriksaan',
  median: 41,
  target: 30
}, {
  stage: 'Pemeriksaan → Penunjang',
  median: 22,
  target: 30
}, {
  stage: 'Penunjang → Farmasi',
  median: 18,
  target: 20
}, {
  stage: 'Farmasi → Kasir/Keluar',
  median: 11,
  target: 15
}];
const HC_LOV = exports.HC_LOV = {
  median: 101,
  p90: 164,
  incomplete: 7
};
const HC_WARD = exports.HC_WARD = {
  beds: 120,
  bor: 78.4,
  alos: 3.6,
  alosSample: 214,
  dischargeDelayH: 3.4,
  revPerBed: 41_500_000,
  sdmPerPx: 186_000,
  staffRatio: '1 : 6,2'
};
const HC_STAFF = exports.HC_STAFF = [{
  unit: 'Rawat Jalan',
  shift: 'Pagi',
  staff: 24,
  patients: 210
}, {
  unit: 'Rawat Jalan',
  shift: 'Siang',
  staff: 18,
  patients: 146
}, {
  unit: 'Rawat Inap',
  shift: 'Pagi',
  staff: 31,
  patients: 94
}, {
  unit: 'Rawat Inap',
  shift: 'Malam',
  staff: 19,
  patients: 92
}, {
  unit: 'IGD',
  shift: 'Pagi',
  staff: 9,
  patients: 28
}, {
  unit: 'IGD',
  shift: 'Malam',
  staff: 4,
  patients: 21
}];
const HC_CLAIMS = exports.HC_CLAIMS = [{
  payer: 'BPJS Kesehatan',
  diajukan: 2_840_000_000,
  pending: 610_000_000,
  dispute: 145_000_000,
  dibayar: 2_085_000_000
}, {
  payer: 'Asuransi Swasta',
  diajukan: 920_000_000,
  pending: 120_000_000,
  dispute: 38_000_000,
  dibayar: 762_000_000
}, {
  payer: 'Umum / Tunai',
  diajukan: 410_000_000,
  pending: 0,
  dispute: 0,
  dibayar: 410_000_000
}];

// ── Manufacturing (Epic N) ──────────────────────────────────────────────────
const MFG_LINES = exports.MFG_LINES = [{
  line: 'Lini 1 — Filling',
  state: 'RUN',
  output: 4180,
  target: 4500,
  ppe: 96,
  intrusion: 0,
  operators: '6/6',
  plannedMin: 420,
  runMin: 388,
  idealCycleSec: 5.2,
  total: 4310,
  good: 4180,
  margin: 3_200
}, {
  line: 'Lini 2 — Capping',
  state: 'IDLE',
  output: 2950,
  target: 4200,
  ppe: 91,
  intrusion: 1,
  operators: '4/5',
  plannedMin: 420,
  runMin: 301,
  idealCycleSec: 5.6,
  total: 3060,
  good: 2950,
  margin: 2_800
}, {
  line: 'Lini 3 — Labeling',
  state: 'DOWN',
  output: 1720,
  target: 3800,
  ppe: 88,
  intrusion: 2,
  operators: '3/5',
  plannedMin: 420,
  runMin: 214,
  idealCycleSec: 6.1,
  total: 1850,
  good: 1720,
  margin: 2_500
}, {
  line: 'Lini 4 — Packing',
  state: 'RUN',
  output: 3610,
  target: 3700,
  ppe: 98,
  intrusion: 0,
  operators: '7/7',
  plannedMin: 420,
  runMin: 402,
  idealCycleSec: 6.4,
  total: 3680,
  good: 3610,
  margin: 4_100
}];
const oeeOf = l => {
  if (!l.plannedMin) return null;
  const A = l.runMin / l.plannedMin,
    P = Math.min(1, l.idealCycleSec * l.total / (l.runMin * 60)),
    Q = l.good / l.total;
  return {
    A,
    P,
    Q,
    oee: A * P * Q
  };
};
exports.oeeOf = oeeOf;
const MFG_PARETO = exports.MFG_PARETO = [{
  reason: 'Penggantian material (changeover)',
  min: 96
}, {
  reason: 'Jam sensor label',
  min: 74
}, {
  reason: 'Menunggu operator',
  min: 41
}, {
  reason: 'Motor konveyor overheat',
  min: 33
}, {
  reason: 'Lain-lain',
  min: 18
}];
const MFG_RELIABILITY = exports.MFG_RELIABILITY = [{
  line: 'Lini 1 — Filling',
  failures: 3,
  runH: 388 / 60 * 22,
  repairH: 2.1
}, {
  line: 'Lini 2 — Capping',
  failures: 5,
  runH: 301 / 60 * 22,
  repairH: 4.6
}, {
  line: 'Lini 3 — Labeling',
  failures: 9,
  runH: 214 / 60 * 22,
  repairH: 11.8
}, {
  line: 'Lini 4 — Packing',
  failures: 2,
  runH: 402 / 60 * 22,
  repairH: 1.2
}];
const MFG_PPE_ZONES = exports.MFG_PPE_ZONES = [{
  zone: 'Area Filling',
  valid: 412,
  ok: 398
}, {
  zone: 'Gudang Bahan',
  valid: 268,
  ok: 239
}, {
  zone: 'Area Labeling',
  valid: 190,
  ok: 164
}, {
  zone: 'Loading Dock',
  valid: 155,
  ok: 149
}];

// ── Building (Epic O) ───────────────────────────────────────────────────────
const BLD_FLOORS = exports.BLD_FLOORS = [{
  floor: 'Lt.1 — Lobby & Retail',
  occ: 412,
  cap: 600,
  hvac: 'ON',
  co2: 720,
  temp: 24.1,
  rh: 55,
  kwh: 1840,
  m2: 3200,
  lowOccWasteKwh: 0
}, {
  floor: 'Lt.2 — Retail',
  occ: 286,
  cap: 500,
  hvac: 'ON',
  co2: 880,
  temp: 24.8,
  rh: 58,
  kwh: 1520,
  m2: 2900,
  lowOccWasteKwh: 40
}, {
  floor: 'Lt.3 — F&B',
  occ: 198,
  cap: 350,
  hvac: 'ON',
  co2: 1040,
  temp: 25.9,
  rh: 61,
  kwh: 1610,
  m2: 2100,
  lowOccWasteKwh: 0
}, {
  floor: 'Lt.5 — Kantor',
  occ: 34,
  cap: 420,
  hvac: 'ON',
  co2: 520,
  temp: 22.6,
  rh: 49,
  kwh: 1180,
  m2: 2600,
  lowOccWasteKwh: 610
}, {
  floor: 'Lt.6 — Kantor',
  occ: 0,
  cap: 420,
  hvac: 'OFF',
  co2: 450,
  temp: 27.4,
  rh: 62,
  kwh: 180,
  m2: 2600,
  lowOccWasteKwh: 0
}];
const BLD_PARKING = exports.BLD_PARKING = [{
  area: 'Basement B1',
  used: 318,
  cap: 400
}, {
  area: 'Basement B2',
  used: 204,
  cap: 380
}, {
  area: 'Parkir Motor',
  used: 612,
  cap: 700
}];
const BLD_CHILLERS = exports.BLD_CHILLERS = [{
  id: 'CH-01',
  kw: 412,
  rt: 560
}, {
  id: 'CH-02',
  kw: 388,
  rt: 470
}, {
  id: 'CH-03',
  kw: 0,
  rt: 0
}];
const BLD_FIN = exports.BLD_FIN = {
  nlaTotal: 18_400,
  nlaLeased: 15_640,
  rentRevenue: 2_190_000_000,
  opex: 1_420_000_000,
  visitors: 186_400,
  opRevenue: 2_740_000_000,
  billed: 2_600_000_000,
  collected: 2_288_000_000
};
const BLD_AGING = exports.BLD_AGING = [{
  tenant: 'PT Kopi Nusantara',
  b0: 42_000_000,
  b30: 18_000_000,
  b60: 0,
  b90: 0
}, {
  tenant: 'CV Busana Ceria',
  b0: 31_000_000,
  b30: 24_000_000,
  b60: 21_000_000,
  b90: 0
}, {
  tenant: 'PT Gadget Prima',
  b0: 0,
  b30: 0,
  b60: 36_000_000,
  b90: 58_000_000
}];

// ── Business Health (Epic Q) ────────────────────────────────────────────────
const BH_COMPONENTS = exports.BH_COMPONENTS = [{
  key: 'profit',
  label: 'Profitabilitas',
  weight: 30,
  score: 68
}, {
  key: 'liq',
  label: 'Likuiditas',
  weight: 20,
  score: 74
}, {
  key: 'solv',
  label: 'Solvabilitas',
  weight: 20,
  score: 62
}, {
  key: 'wc',
  label: 'Efisiensi modal kerja',
  weight: 15,
  score: 55
}, {
  key: 'growth',
  label: 'Pertumbuhan',
  weight: 15,
  score: 71
}];
const healthScore = () => Math.round(BH_COMPONENTS.reduce((s, c) => s + c.weight * c.score, 0) / 100);
exports.healthScore = healthScore;
const healthBand = s => s >= 70 ? ['Sehat', 'up'] : s >= 50 ? ['Waspada', 'warn'] : ['Kritis', 'down'];
exports.healthBand = healthBand;
const BH_TREND = exports.BH_TREND = [{
  m: 'Jun',
  rev: 9.8,
  cost: 8.6
}, {
  m: 'Jul',
  rev: 10.4,
  cost: 8.9
}, {
  m: 'Agu',
  rev: 10.1,
  cost: 9.0
}, {
  m: 'Sep',
  rev: 10.9,
  cost: 9.2
}, {
  m: 'Okt',
  rev: 11.3,
  cost: 9.6
}, {
  m: 'Nov',
  rev: 11.8,
  cost: 10.1
}];
const BH_PL = exports.BH_PL = {
  revenue: 11_800_000_000,
  cogs: 7_080_000_000,
  opex: 3_020_000_000,
  ebitda: 2_120_000_000,
  netIncome: 1_190_000_000,
  prevRevenue: 11_300_000_000,
  prevNet: 1_240_000_000
};
const BH_BS = exports.BH_BS = {
  currentAssets: 9_400_000_000,
  inventory: 2_100_000_000,
  currentLiab: 6_300_000_000,
  totalLiab: 14_800_000_000,
  equity: 11_200_000_000,
  totalAssetsAvg: 25_400_000_000,
  equityAvg: 11_000_000_000,
  arAvg: 5_100_000_000,
  apAvg: 3_900_000_000,
  creditRevenue: 9_600_000_000
};
const BH_CASH = exports.BH_CASH = {
  ocf: 1_430_000_000,
  days: 30
};
const BH_SITES = exports.BH_SITES = [{
  site: 'Mall Kelapa Gading',
  revenue: 4_200_000_000,
  direct: 3_210_000_000,
  shared: 390_000_000
}, {
  site: 'Plaza Senayan',
  revenue: 3_600_000_000,
  direct: 2_940_000_000,
  shared: 330_000_000
}, {
  site: 'RS Arunika Pusat',
  revenue: 2_700_000_000,
  direct: 2_310_000_000,
  shared: 250_000_000
}, {
  site: 'Pabrik Cikarang',
  revenue: 1_300_000_000,
  direct: 1_260_000_000,
  shared: 120_000_000
}];
const BH_BUDGET = exports.BH_BUDGET = [{
  account: 'Pendapatan',
  budget: 11_500_000_000,
  actual: 11_800_000_000,
  kind: 'rev'
}, {
  account: 'HPP',
  budget: 6_900_000_000,
  actual: 7_080_000_000,
  kind: 'cost'
}, {
  account: 'Beban SDM',
  budget: 1_650_000_000,
  actual: 1_720_000_000,
  kind: 'cost'
}, {
  account: 'Beban utilitas',
  budget: 540_000_000,
  actual: 498_000_000,
  kind: 'cost'
}, {
  account: 'Beban pemasaran',
  budget: 380_000_000,
  actual: 402_000_000,
  kind: 'cost'
}];
const BH_AGING = exports.BH_AGING = {
  ar: [{
    b: '0–30 hari',
    v: 3_200_000_000
  }, {
    b: '31–60 hari',
    v: 1_100_000_000
  }, {
    b: '61–90 hari',
    v: 520_000_000
  }, {
    b: '> 90 hari',
    v: 280_000_000
  }],
  ap: [{
    b: '0–30 hari',
    v: 2_400_000_000
  }, {
    b: '31–60 hari',
    v: 1_000_000_000
  }, {
    b: '61–90 hari',
    v: 380_000_000
  }, {
    b: '> 90 hari',
    v: 120_000_000
  }]
};
const BH_PROJECTION = exports.BH_PROJECTION = [{
  m: 'Des',
  p: 12.1,
  lo: 11.4,
  hi: 12.8
}, {
  m: 'Jan',
  p: 11.6,
  lo: 10.7,
  hi: 12.5
}, {
  m: 'Feb',
  p: 11.9,
  lo: 10.8,
  hi: 13.0
}];
const COA_MAP = exports.COA_MAP = [{
  code: '4-1000',
  name: 'Penjualan Barang',
  category: 'Pendapatan',
  version: 'v3',
  status: 'mapped'
}, {
  code: '4-2000',
  name: 'Pendapatan Jasa Rawat Inap',
  category: 'Pendapatan',
  version: 'v3',
  status: 'mapped'
}, {
  code: '5-1000',
  name: 'Harga Pokok Penjualan',
  category: 'HPP',
  version: 'v3',
  status: 'mapped'
}, {
  code: '6-1100',
  name: 'Gaji & Tunjangan',
  category: 'Beban SDM',
  version: 'v3',
  status: 'mapped'
}, {
  code: '6-2300',
  name: 'Listrik, Air & Gas',
  category: 'Beban Utilitas',
  version: 'v3',
  status: 'mapped'
}, {
  code: '6-9100',
  name: 'Beban Lain-lain Operasional',
  category: '—',
  version: 'v3',
  status: 'exception'
}, {
  code: '1-1200',
  name: 'Piutang Usaha',
  category: 'Aset Lancar',
  version: 'v3',
  status: 'mapped'
}, {
  code: '2-1100',
  name: 'Utang Usaha',
  category: 'Liabilitas Jangka Pendek',
  version: 'v3',
  status: 'mapped'
}, {
  code: '7-1000',
  name: 'Pendapatan Bunga',
  category: '—',
  version: 'v3',
  status: 'unmapped'
}];

// ── Edge & Compliance (Epic P) ──────────────────────────────────────────────
const PII_FIELDS = exports.PII_FIELDS = [{
  field: 'Nama pasien',
  method: 'Drop',
  test: 'Lulus',
  sample: '—'
}, {
  field: 'NIK',
  method: 'Drop',
  test: 'Lulus',
  sample: '—'
}, {
  field: 'No. rekam medis',
  method: 'Hash (pseudonymous encounter key)',
  test: 'Lulus',
  sample: 'enc_7f3a…'
}, {
  field: 'Tanggal lahir',
  method: 'Generalisasi ke kelompok umur',
  test: 'Lulus',
  sample: '35–44 th'
}, {
  field: 'Alamat',
  method: 'Generalisasi ke kecamatan',
  test: 'Gagal 2 record',
  sample: 'Kec. Kelapa Gading'
}, {
  field: 'Diagnosa (ICD-10)',
  method: 'Tidak diambil (allowlist)',
  test: 'Lulus',
  sample: '—'
}];
const PII_QUARANTINE = exports.PII_QUARANTINE = [{
  at: '2026-11-29 08:14',
  source: 'SIMRS RS Arunika',
  reason: 'Alamat berisi nama jalan & nomor rumah',
  records: 2
}, {
  at: '2026-11-27 13:40',
  source: 'SIMRS RS Arunika',
  reason: 'Kolom bebas berisi NIK',
  records: 1
}];
const OT_DEVICES = exports.OT_DEVICES = [{
  device: 'PLC Lini 1 (Siemens S7-1500)',
  protocol: 'OPC-UA',
  site: 'Pabrik Cikarang',
  poll: '1 s',
  health: 'OK',
  lastSeen: 'baru saja'
}, {
  device: 'PLC Lini 3 (Mitsubishi iQ-R)',
  protocol: 'Modbus TCP',
  site: 'Pabrik Cikarang',
  poll: '2 s',
  health: 'Degraded',
  lastSeen: '40 dtk lalu'
}, {
  device: 'BMS Gedung (Honeywell EBI)',
  protocol: 'BACnet/IP',
  site: 'Mall Kelapa Gading',
  poll: '60 s',
  health: 'OK',
  lastSeen: '12 dtk lalu'
}, {
  device: 'Sensor IEQ Lt.3',
  protocol: 'MQTT',
  site: 'Mall Kelapa Gading',
  poll: '30 s',
  health: 'OK',
  lastSeen: '5 dtk lalu'
}];
const EDGE_BOX = exports.EDGE_BOX = {
  mode: 'On-Premise Edge Box',
  site: 'RS Arunika Pusat',
  license: {
    status: 'Valid',
    signedBy: 'Estrada License Authority',
    modules: 'Healthcare · Business Health',
    sites: 3,
    until: '2027-11-30',
    fingerprint: 'TPM-9F2C…41AD'
  },
  bundle: {
    current: '3.0.2',
    available: '3.0.3 (signed, offline)',
    lastApplied: '2026-11-12'
  },
  backup: {
    last: '2026-11-30 02:00',
    target: 'NAS lokal (RAID-1)',
    status: 'Sukses'
  },
  health: {
    cpu: 38,
    gpu: 22,
    ram: 61,
    disk: 44,
    temp: 58
  },
  egress: {
    status: 'Tidak ada lalu lintas keluar',
    lastCheck: '2026-11-30 06:00'
  }
};
const LDAP = exports.LDAP = {
  host: 'ldaps://ad.arunika.local:636',
  baseDn: 'DC=arunika,DC=local',
  status: 'Terhubung',
  lastSync: '2026-11-30 05:30',
  users: 342,
  mapping: [{
    group: 'GG-Direksi',
    role: 'Executive Viewer'
  }, {
    group: 'GG-Manajemen-Unit',
    role: 'Site Manager'
  }, {
    group: 'GG-Finance',
    role: 'Finance Analyst'
  }, {
    group: 'GG-IT-Admin',
    role: 'Org Admin'
  }]
};

// ── Hitungan dan daftar yang dipakai lebih dari satu halaman ekspansi ──
/** Pilihan interval aktif; id tidak dikenal kembali ke yang pertama. Faktor tiap halaman berbeda, jadi daftarnya dari pemanggil. */
exports.intervalOf = (intervals, id) => intervals.filter(i => i.id === id)[0] || intervals[0];

// Manufacturing.
exports.MFG_SHIFTS = ['Pagi', 'Siang', 'Malam'];
exports.MFG_ERP_DELTA = [0.2, -0.6, 1.8, -0.3]; // % terhadap counter MES per lini, simulasi
const MFG_STATIONS = {
  'Lini 1 — Filling': ['Pengisian', 'Penutupan awal', 'Pemeriksaan visual'],
  'Lini 2 — Capping': ['Pemasangan tutup', 'Pengencangan', 'Pemeriksaan torsi'],
  'Lini 3 — Labeling': ['Pemberian label', 'Pemeriksaan sensor label', 'QC akhir'],
  'Lini 4 — Packing': ['Pengemasan karton', 'Penyegelan', 'Paletisasi']
};
const MFG_UTIL = [97, 92, 99, 88]; // utilisasi %, simulasi
/** Bottleneck satu lini pada satu shift. Indeks mengikuti MFG_LINES dan MFG_SHIFTS. */
exports.mfgBottleneck = (lineIdx, shiftIdx) => {
  const stations = MFG_STATIONS[MFG_LINES[lineIdx].line], i = lineIdx + shiftIdx;
  return { station: stations[i % stations.length], util: MFG_UTIL[i % MFG_UTIL.length], wip: 14 + (lineIdx * 7 + shiftIdx * 3) % 22, cycle: '+18%' };
};

// Building: satu sumber utama per zona, urutan BLD_COVERAGE mengikuti BLD_FLOORS.
const BLD_SOURCES = exports.BLD_SOURCES = [
  { name: 'Meter PLN utama', share: 0.78 },
  { name: 'Sub-meter zona', share: 0.17 },
  { name: 'Genset (cadangan)', share: 0.05 }
];
exports.BLD_COVERAGE = [98, 96, 94, 91, 88]; // cakupan meter valid %, simulasi
const BLD_NOW = exports.BLD_NOW = '16:20'; // waktu simulasi untuk uji jadwal
exports.pctOf = (a, b) => b > 0 ? pct(a / b * 100) : 'N/A';
exports.floorsOf = zone => zone === 'all' ? BLD_FLOORS : BLD_FLOORS.filter(f => f.floor === zone);
/** kWh dari sumber utama terpilih. cfg.primary: indeks BLD_SOURCES per lantai. */
exports.srcKwh = (f, cfg) => Math.round(f.kwh * BLD_SOURCES[cfg.primary[f.floor] || 0].share);
/** Estimasi kWh terbuang. cfg: { thr, excludePrecool, schedStart, schedEnd }. */
exports.wasteKwh = (f, cfg) => {
  const thr = Number(cfg.thr[f.floor]) || 0;
  const occP = f.cap > 0 ? f.occ / f.cap * 100 : 0;
  if (!thr || occP >= thr || f.hvac !== 'ON') return 0;
  if (cfg.excludePrecool && BLD_NOW < cfg.schedStart) return 0; // jendela pre-cooling dikecualikan
  if (BLD_NOW < cfg.schedStart || BLD_NOW > cfg.schedEnd) return 0;
  return Math.round(f.kwh * (1 - occP / thr));
};

// Business Health
exports.COA_CATS = ['Pendapatan', 'HPP', 'Beban SDM', 'Beban Utilitas', 'Beban Operasional Lain', 'Pendapatan Lain-lain', 'Aset Lancar', 'Liabilitas Jangka Pendek'];
exports.ERP_NOTICE = 'Angka dibaca dari sistem akuntansi/ERP lewat pemetaan COA dan ter-rekonsiliasi dengan trial balance. ESTHINK tidak menjurnal atau melakukan closing.';
exports.ratio = (v, dp) => v == null || isNaN(v) ? 'N/A' : v.toFixed(dp == null ? 2 : dp).replace('.', ',');
exports.div = (a, b) => b > 0 ? a / b : null;
/** Skor kesehatan dari daftar { weight, score }; total bobot seharusnya 100. */
exports.healthCalc = list => {
  const total = list.reduce((a, c) => a + (Number(c.weight) || 0), 0);
  const score = Math.round(list.reduce((a, c) => a + (Number(c.weight) || 0) * c.score, 0) / 100);
  return { total, score, band: healthBand(score) };
};
});
