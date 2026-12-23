esp.define("lib/esthinkData.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.activeOutlets = exports.ZONE_TYPES = exports.ZONE_REVENUE = exports.ZONES = exports.TOP_ZONES = exports.STAFF_SIGNALS = exports.SP_LABEL = exports.SOURCE_VENDORS = exports.SOURCE_TYPES = exports.SEVERITIES = exports.SERVICE_POINT_CATEGORIES = exports.SERVICE_POINTS = exports.SCHEDULED_REPORTS = exports.REPORT_TEMPLATES = exports.REPORT_HISTORY = exports.READINESS = exports.QUEUE_SPIKES = exports.QUEUES = exports.QUALITY_META = exports.OUTLET_FORMATS = exports.OUTLETS = exports.ORG = exports.ORDER_MODES = exports.METHODOLOGY = exports.LIVE_TODAY = exports.LICENSE = exports.HEARTBEAT_TIMEOUT_SEC = exports.DOMAIN_PACK = exports.DATA_SOURCES = exports.CSAT_SURVEYS = exports.CSAT_RESPONSES = exports.CSAT_CATEGORIES = exports.COLLECTORS = exports.COHORTS = exports.CHANNEL_MAPPINGS = exports.BENCHMARK_FNB = exports.BENCHMARK = exports.AUDIT_LOG = exports.ALERT_STATUS_LABEL = exports.ALERT_STATUSES = exports.ALERT_RULES_LIB = exports.ALERTS = void 0;
exports.atvByOrderMode = atvByOrderMode;
exports.atvOverall = atvOverall;
exports.avgWaitingSeconds = avgWaitingSeconds;
exports.cohortOf = cohortOf;
exports.collectorById = void 0;
exports.complianceByServicePoint = complianceByServicePoint;
exports.hourlyTraffic = exports.funnel = exports.formatLabel = exports.formatDomain = exports.domainLabel = exports.csatTrend = exports.conversionTrend = void 0;
exports.occupancyByOutlet = occupancyByOutlet;
exports.occupancyRateAvg = occupancyRateAvg;
exports.opportunityByOutlet = opportunityByOutlet;
exports.queueTrend = exports.outletById = exports.opportunityTotal = void 0;
exports.rupiahToNumber = rupiahToNumber;
exports.secondsToWait = void 0;
exports.serviceCompliance = serviceCompliance;
exports.shortRupiah = exports.servicePointsForOutlet = void 0;
exports.slaToSeconds = slaToSeconds;
exports.sourceById = void 0;
exports.waitByServicePoint = waitByServicePoint;
exports.waitToSeconds = waitToSeconds;
exports.zonesForOutlet = void 0;
// ============================================================================
// ESTHINK — Cross-Industry Business Intelligence Platform
// Self-contained mock data for the Retail & F&B MVP Domain Pack.
//
// This module is the single source of truth for every ESTHINK prototype screen.
// It is deliberately independent of the ESOPT Supabase mock layer so the ESTHINK
// module renders deterministically for PM / UX / dev review. Data is realistic
// (Indonesian retail + F&B) and traceable to the PRD entities & KPI dictionary.
// ============================================================================

// ── Domain Pack ─────────────────────────────────────────────────────────────
const DOMAIN_PACK = exports.DOMAIN_PACK = {
  id: 'DP-RETAIL-FNB',
  name: 'Retail & F&B',
  version: 'v1.4.0',
  status: 'active',
  // active | locked
  contractVersion: '2025.08',
  updatedAt: '2026-08-06'
};
const ORG = exports.ORG = {
  id: 'ORG-001',
  name: 'PT Ritel Nusantara Prima',
  domainPack: 'Retail & F&B',
  timezone: 'WIB (UTC+7)',
  locale: 'id-ID',
  currency: 'IDR'
};

// ── Outlet formats (FR-A02) ─────────────────────────────────────────────────
// cohortLabel dipisah dari label karena istilah bisnisnya berbeda: format
// "Retail Store" dikenal sebagai cohort "Mall Store".
const OUTLET_FORMATS = exports.OUTLET_FORMATS = [{
  id: 'retail_store',
  label: 'Retail Store',
  domain: 'retail',
  cohortLabel: 'Mall Store'
}, {
  id: 'supermarket',
  label: 'Supermarket',
  domain: 'retail',
  cohortLabel: 'Supermarket'
}, {
  id: 'flagship',
  label: 'Flagship',
  domain: 'retail',
  cohortLabel: 'Flagship'
}, {
  id: 'cafe',
  label: 'Café',
  domain: 'fnb',
  cohortLabel: 'Café'
}, {
  id: 'qsr',
  label: 'QSR',
  domain: 'fnb',
  cohortLabel: 'QSR'
}, {
  id: 'restaurant',
  label: 'Restaurant',
  domain: 'fnb',
  cohortLabel: 'Restaurant'
}, {
  id: 'drive_thru',
  label: 'Drive-Thru',
  domain: 'fnb',
  cohortLabel: 'Drive-Thru'
}];
const formatLabel = id => OUTLET_FORMATS.find(f => f.id === id)?.label ?? id;
exports.formatLabel = formatLabel;
const formatDomain = id => OUTLET_FORMATS.find(f => f.id === id)?.domain ?? 'retail';
exports.formatDomain = formatDomain;
const domainLabel = d => d === 'retail' ? 'Retail' : 'F&B';

// FR-H02 — cohort SELALU turunan Domain + Format, tidak pernah diketik manual.
// Satu sumber di sini supaya nilai di master outlet, tabel, dan Benchmarking
// tidak mungkin berbeda karena salah ketik.
exports.domainLabel = domainLabel;
function cohortOf(formatId) {
  const f = OUTLET_FORMATS.find(x => x.id === formatId);
  if (!f) return '—';
  return `${domainLabel(f.domain)} — ${f.cohortLabel}`;
}
const COHORTS = exports.COHORTS = OUTLET_FORMATS.map(f => ({
  id: f.id,
  name: cohortOf(f.id),
  domain: f.domain
}));

// ── Outlets / Sites (FR-A02, A04, H02) ──────────────────────────────────────
// status: active (in quota, module active) · locked (module non-renewal) · setup
// quotaSource: free (1 of 3 free slots) · addon (Outlet Add-on License)
const OUTLETS = exports.OUTLETS = [{
  id: 'OUT-01',
  code: 'KG-FLG',
  name: 'Kelapa Gading Flagship',
  format: 'flagship',
  city: 'Jakarta Utara',
  province: 'DKI Jakarta',
  tz: 'WIB',
  hours: '10:00–22:00',
  capacity: 420,
  status: 'active',
  quotaSource: 'free',
  zones: 8,
  sources: 4,
  quality: 'good',
  targetPrimary: 18.0,
  targetSecondary: 55,
  openedAt: '2023-04-11'
}, {
  id: 'OUT-02',
  code: 'PS-STR',
  name: 'Plaza Senayan Store',
  format: 'retail_store',
  city: 'Jakarta Pusat',
  province: 'DKI Jakarta',
  tz: 'WIB',
  hours: '10:00–22:00',
  capacity: 180,
  status: 'active',
  quotaSource: 'free',
  zones: 6,
  sources: 3,
  quality: 'good',
  targetPrimary: 15.0,
  targetSecondary: 45,
  openedAt: '2022-09-02'
}, {
  id: 'OUT-03',
  code: 'GI-SPM',
  name: 'Grand Indonesia Supermarket',
  format: 'supermarket',
  city: 'Jakarta Pusat',
  province: 'DKI Jakarta',
  tz: 'WIB',
  hours: '09:00–22:00',
  capacity: 640,
  status: 'active',
  quotaSource: 'free',
  zones: 7,
  sources: 5,
  quality: 'partial',
  targetPrimary: 11.0,
  targetSecondary: 30,
  openedAt: '2021-01-20'
}, {
  id: 'OUT-04',
  code: 'KL-KMG',
  name: 'Kopi Lumbung — Kemang',
  format: 'cafe',
  city: 'Jakarta Selatan',
  province: 'DKI Jakarta',
  tz: 'WIB',
  hours: '07:00–23:00',
  capacity: 64,
  status: 'active',
  quotaSource: 'addon',
  zones: 5,
  sources: 3,
  quality: 'good',
  targetPrimary: 0.75,
  targetSecondary: 38,
  openedAt: '2024-02-14'
}, {
  id: 'OUT-05',
  code: 'QB-BTR',
  name: 'QSR Bintaro Drive-Thru',
  format: 'drive_thru',
  city: 'Tangerang Selatan',
  province: 'Banten',
  tz: 'WIB',
  hours: '06:00–24:00',
  capacity: 48,
  status: 'active',
  quotaSource: 'addon',
  zones: 5,
  sources: 4,
  quality: 'good',
  targetPrimary: 0.88,
  targetSecondary: 28,
  openedAt: '2024-08-30'
}, {
  id: 'OUT-06',
  code: 'BS-SNP',
  name: 'Bistro Senopati',
  format: 'restaurant',
  city: 'Jakarta Selatan',
  province: 'DKI Jakarta',
  tz: 'WIB',
  hours: '11:00–23:00',
  capacity: 96,
  status: 'active',
  quotaSource: 'addon',
  zones: 4,
  sources: 2,
  quality: 'partial',
  targetPrimary: 0.7,
  targetSecondary: 110,
  openedAt: '2023-11-05'
}, {
  id: 'OUT-07',
  code: 'BD-PVJ',
  name: 'Bandung Paris van Java',
  format: 'retail_store',
  city: 'Bandung',
  province: 'Jawa Barat',
  tz: 'WIB',
  hours: '10:00–21:00',
  capacity: 150,
  status: 'locked',
  quotaSource: 'addon',
  zones: 5,
  sources: 3,
  quality: 'good',
  targetPrimary: 14.0,
  targetSecondary: 42,
  openedAt: '2022-06-18'
}, {
  id: 'OUT-08',
  code: 'SB-TJG',
  name: 'Surabaya Tunjungan Café',
  format: 'cafe',
  city: 'Surabaya',
  province: 'Jawa Timur',
  tz: 'WIB',
  hours: '08:00–22:00',
  capacity: 72,
  status: 'setup',
  quotaSource: 'addon',
  zones: 0,
  sources: 1,
  quality: 'insufficient',
  targetPrimary: 0.7,
  targetSecondary: 34,
  openedAt: '2026-07-28'
}];
const outletById = id => OUTLETS.find(o => o.id === id);
exports.outletById = outletById;
const activeOutlets = () => OUTLETS.filter(o => o.status === 'active');

// ── Zones (FR-A03, C02, C03, D01) ───────────────────────────────────────────
exports.activeOutlets = activeOutlets;
const ZONE_TYPES = exports.ZONE_TYPES = {
  entrance: 'Entrance',
  display: 'Display Area',
  service: 'Service',
  checkout: 'Checkout',
  dining: 'Dining',
  kitchen: 'Kitchen/Prep',
  fnb: 'F&B Counter',
  drivethru: 'Drive-Thru Lane'
};
// Floor-plan geometry uses %-based x/y/w/h for the SVG overlay.
const ZONES = exports.ZONES = [
// Kelapa Gading Flagship (OUT-01)
{
  id: 'Z-01',
  outletId: 'OUT-01',
  name: 'Main Entrance',
  type: 'entrance',
  x: 10,
  y: 8,
  w: 26,
  h: 16,
  capacity: 60,
  channel: 'CH-KG-01'
}, {
  id: 'Z-02',
  outletId: 'OUT-01',
  name: 'Womenswear',
  type: 'display',
  x: 40,
  y: 8,
  w: 24,
  h: 22,
  capacity: 90,
  channel: 'CH-KG-02'
}, {
  id: 'Z-03',
  outletId: 'OUT-01',
  name: 'Menswear',
  type: 'display',
  x: 68,
  y: 8,
  w: 22,
  h: 22,
  capacity: 80,
  channel: 'CH-KG-03'
}, {
  id: 'Z-04',
  outletId: 'OUT-01',
  name: 'Beauty & Fragrance',
  type: 'display',
  x: 10,
  y: 30,
  w: 26,
  h: 22,
  capacity: 70,
  channel: 'CH-KG-04'
}, {
  id: 'Z-05',
  outletId: 'OUT-01',
  name: 'Fitting Rooms',
  type: 'service',
  x: 40,
  y: 34,
  w: 24,
  h: 18,
  capacity: 24,
  channel: 'CH-KG-05'
}, {
  id: 'Z-06',
  outletId: 'OUT-01',
  name: 'Checkout',
  type: 'checkout',
  x: 68,
  y: 34,
  w: 22,
  h: 18,
  capacity: 40,
  channel: 'CH-KG-06'
}, {
  id: 'Z-07',
  outletId: 'OUT-01',
  name: 'Café Corner',
  type: 'fnb',
  x: 10,
  y: 58,
  w: 34,
  h: 26,
  capacity: 40,
  channel: 'CH-KG-07'
}, {
  id: 'Z-08',
  outletId: 'OUT-01',
  name: 'Kids & Toys',
  type: 'display',
  x: 50,
  y: 58,
  w: 40,
  h: 26,
  capacity: 56,
  channel: 'CH-KG-08'
},
// Kopi Lumbung Kemang (OUT-04)
{
  id: 'Z-41',
  outletId: 'OUT-04',
  name: 'Entrance',
  type: 'entrance',
  x: 8,
  y: 10,
  w: 24,
  h: 20,
  capacity: 16,
  channel: 'CH-KL-01'
}, {
  id: 'Z-42',
  outletId: 'OUT-04',
  name: 'Order Counter',
  type: 'fnb',
  x: 36,
  y: 10,
  w: 26,
  h: 20,
  capacity: 12,
  channel: 'CH-KL-02'
}, {
  id: 'Z-43',
  outletId: 'OUT-04',
  name: 'Pickup',
  type: 'service',
  x: 66,
  y: 10,
  w: 24,
  h: 20,
  capacity: 10,
  channel: 'CH-KL-03'
}, {
  id: 'Z-44',
  outletId: 'OUT-04',
  name: 'Indoor Seating',
  type: 'dining',
  x: 8,
  y: 36,
  w: 44,
  h: 48,
  capacity: 40,
  channel: 'CH-KL-04'
}, {
  id: 'Z-45',
  outletId: 'OUT-04',
  name: 'Outdoor Seating',
  type: 'dining',
  x: 56,
  y: 36,
  w: 34,
  h: 48,
  capacity: 24,
  channel: 'CH-KL-05'
}];
const zonesForOutlet = id => ZONES.filter(z => z.outletId === id);

// ── Service Points (FR-A03, E05, E06) ───────────────────────────────────────
exports.zonesForOutlet = zonesForOutlet;
const SERVICE_POINT_CATEGORIES = exports.SERVICE_POINT_CATEGORIES = {
  retail: ['cashier', 'fitting', 'customer_service', 'pickup', 'returns'],
  fnb: ['ordering', 'payment', 'pickup', 'waiting_list', 'drive_thru']
};
const SP_LABEL = exports.SP_LABEL = {
  cashier: 'Cashier',
  fitting: 'Fitting Room',
  customer_service: 'Customer Service',
  pickup: 'Pickup',
  returns: 'Returns',
  ordering: 'Ordering',
  payment: 'Payment',
  waiting_list: 'Waiting List',
  drive_thru: 'Drive-Thru'
};
const SERVICE_POINTS = exports.SERVICE_POINTS = [{
  id: 'SP-01',
  outletId: 'OUT-01',
  zoneId: 'Z-06',
  name: 'Checkout 1',
  category: 'cashier',
  target: '≤ 3 min',
  slaSec: 180
}, {
  id: 'SP-02',
  outletId: 'OUT-01',
  zoneId: 'Z-06',
  name: 'Checkout 2',
  category: 'cashier',
  target: '≤ 3 min',
  slaSec: 180
}, {
  id: 'SP-03',
  outletId: 'OUT-01',
  zoneId: 'Z-05',
  name: 'Fitting Room',
  category: 'fitting',
  target: '≤ 5 min',
  slaSec: 300
}, {
  id: 'SP-04',
  outletId: 'OUT-01',
  zoneId: 'Z-04',
  name: 'Beauty CS',
  category: 'customer_service',
  target: '≤ 4 min',
  slaSec: 240
}, {
  id: 'SP-41',
  outletId: 'OUT-04',
  zoneId: 'Z-42',
  name: 'Order Counter',
  category: 'ordering',
  target: '≤ 4 min',
  slaSec: 240
}, {
  id: 'SP-42',
  outletId: 'OUT-04',
  zoneId: 'Z-43',
  name: 'Barista Pickup',
  category: 'pickup',
  target: '≤ 6 min',
  slaSec: 360
}];
const servicePointsForOutlet = id => SERVICE_POINTS.filter(s => s.outletId === id);

// ── Data Sources & Connectors (FR-B01–B11) ──────────────────────────────────
// Connector yang didaftarkan di Perangkat & Collector hanya perangkat: kamera dan sensor.
// POS & KDS masuk lewat Import POS & KDS, CSAT lewat Survey Builder — keduanya
// bukan connector perangkat, jadi tidak ditawarkan sebagai tipe source di sini.
exports.servicePointsForOutlet = servicePointsForOutlet;
const SOURCE_TYPES = exports.SOURCE_TYPES = {
  vision: 'Vision / CCTV (VMS)',
  iot: 'IoT Sensor'
};
const SOURCE_VENDORS = exports.SOURCE_VENDORS = ['Hikvision', 'Dahua'];
// ── Collector (agen di jaringan pelanggan) ──────────────────────────────────
// Relasi: Collector 1—N Source. Collector TIDAK melekat ke outlet — satu agen
// dapat menangani perangkat di beberapa outlet sekaligus, dan outlet baru
// ditentukan saat channel dipetakan (lihat CHANNEL_MAPPINGS).
// Satu Collector adalah service yang berjalan di jaringan pelanggan dan
// menangani beberapa Source. ESTHINK tidak menghubungi perangkat langsung:
// permintaan uji koneksi dititipkan ke Collector, lalu hasilnya dilaporkan
// balik. Heartbeat Collector dipantau TERPISAH dari status Source supaya
// "agen mati" dapat dibedakan dari "perangkat tidak merespons" — tanpa
// pemisahan ini, satu Collector yang putus akan terlihat seperti seluruh
// perangkat di outlet itu rusak bersamaan.
const HEARTBEAT_TIMEOUT_SEC = exports.HEARTBEAT_TIMEOUT_SEC = 90; // 1,5x interval heartbeat 60 dtk

const COLLECTORS = exports.COLLECTORS = [{
  id: 'COL-01',
  name: 'Collector Kelapa Gading',
  host: '10.20.1.15',
  version: '1.4.2',
  status: 'online',
  heartbeatSec: 18,
  lastHeartbeat: '18 dtk lalu'
}, {
  id: 'COL-02',
  name: 'Collector Grand Indonesia',
  host: '10.31.4.8',
  version: '1.4.2',
  status: 'online',
  heartbeatSec: 24,
  lastHeartbeat: '24 dtk lalu'
}, {
  id: 'COL-03',
  name: 'Collector Kemang',
  host: '10.44.2.21',
  version: '1.3.9',
  status: 'online',
  heartbeatSec: 31,
  lastHeartbeat: '31 dtk lalu',
  note: 'Versi tertinggal satu rilis'
}, {
  id: 'COL-04',
  name: 'Collector Bintaro',
  host: '10.52.7.3',
  version: '1.4.2',
  status: 'offline',
  heartbeatSec: 5400,
  lastHeartbeat: '1 j 30 mnt lalu',
  error: 'Tidak ada heartbeat sejak 12:58 — periksa jaringan atau service di sisi outlet'
}];
const collectorById = id => COLLECTORS.find(c => c.id === id);
exports.collectorById = collectorById;
const DATA_SOURCES = exports.DATA_SOURCES = [{
  id: 'SRC-01',
  okPct: 99.4,
  sampleEvents: 1840,
  sendIntervalMin: null,
  collectorId: 'COL-01',
  name: 'CCTV Kelapa Gading',
  type: 'vision',
  vendor: 'Hikvision',
  auth: 'API Key',
  endpoint: 'hikcentral.local:8443',
  owner: 'IT Ops',
  status: 'active',
  lastSync: '12 dtk lalu',
  freshnessSec: 12,
  quality: 'good',
  channels: 8,
  mapped: 8,
  quarantined: 0
}, {
  id: 'SRC-03',
  okPct: 96.1,
  sampleEvents: 142,
  sendIntervalMin: 10,
  collectorId: 'COL-01',
  name: 'Sensor IoT Kelapa Gading',
  type: 'iot',
  vendor: 'Hikvision',
  auth: 'MQTT',
  endpoint: 'mqtt://iot.local:1883',
  owner: 'IT Ops',
  status: 'stale',
  lastSync: '11 mnt lalu',
  freshnessSec: 660,
  quality: 'partial',
  channels: 4,
  mapped: 4,
  quarantined: 0
}, {
  id: 'SRC-05',
  okPct: 41.0,
  sampleEvents: 380,
  sendIntervalMin: null,
  collectorId: 'COL-02',
  name: 'CCTV Grand Indonesia',
  type: 'vision',
  vendor: 'Dahua',
  auth: 'API Key',
  endpoint: 'dss.local:443',
  owner: 'IT Ops',
  status: 'error',
  lastSync: 'gagal',
  freshnessSec: null,
  quality: 'insufficient',
  channels: 6,
  mapped: 5,
  quarantined: 1,
  error: '401 Unauthorized — credential ditolak'
}, {
  id: 'SRC-07',
  okPct: 99.8,
  sampleEvents: 1120,
  sendIntervalMin: null,
  collectorId: 'COL-03',
  name: 'CCTV Kopi Lumbung Kemang',
  type: 'vision',
  vendor: 'Hikvision',
  auth: 'API Key',
  endpoint: 'hikcentral.kl.local',
  owner: 'IT Ops',
  status: 'active',
  lastSync: '8 dtk lalu',
  freshnessSec: 8,
  quality: 'good',
  channels: 5,
  mapped: 5,
  quarantined: 0
}, {
  id: 'SRC-10',
  okPct: 98.6,
  sampleEvents: 12,
  sendIntervalMin: 5,
  collectorId: 'COL-04',
  name: 'Loop Sensor Drive-Thru Bintaro',
  type: 'iot',
  vendor: 'Dahua',
  auth: 'MQTT',
  endpoint: 'mqtt://qb.local',
  owner: 'IT Ops',
  status: 'active',
  lastSync: '5 dtk lalu',
  freshnessSec: 5,
  quality: 'good',
  channels: 3,
  mapped: 3,
  quarantined: 0
}, {
  id: 'SRC-12',
  okPct: 99.1,
  sampleEvents: 640,
  sendIntervalMin: null,
  collectorId: null,
  name: 'CCTV Plaza Senayan (cloud VMS)',
  type: 'vision',
  vendor: 'Hikvision',
  auth: 'API',
  endpoint: 'https://vms.psx.cloud',
  owner: 'IT Ops',
  status: 'active',
  lastSync: '19 dtk lalu',
  freshnessSec: 19,
  quality: 'good',
  channels: 4,
  mapped: 4,
  quarantined: 0,
  note: 'Dihubungi langsung tanpa Collector — VMS berada di jaringan yang dapat dijangkau ESTHINK.'
}];
const sourceById = id => DATA_SOURCES.find(s => s.id === id);

// ── Camera / Channel → business-context mapping (FR-B07) ─────────────────────
// Status mapping HANYA 'mapped' / 'unmapped'. Kondisi perangkat tidak dicampur
// ke sini: channel bisa saja sudah dipetakan tetapi perangkatnya error, dan
// sebaliknya. Status device dihitung dari lastEventSec + deviceError lewat
// channelState() di lib/esthinkHealth.js.
exports.sourceById = sourceById;
const CHANNEL_MAPPINGS = exports.CHANNEL_MAPPINGS = [{
  id: 'CH-KG-01',
  lastEventSec: 14,
  sourceId: 'SRC-01',
  raw: 'CAM_01_ENTRANCE',
  outletId: 'OUT-01',
  zoneId: 'Z-01',
  spId: null,
  status: 'mapped',
  effective: '2026-01-05'
}, {
  id: 'CH-KG-02',
  lastEventSec: 9,
  sourceId: 'SRC-01',
  raw: 'CAM_02_WOMENS',
  outletId: 'OUT-01',
  zoneId: 'Z-02',
  spId: null,
  status: 'mapped',
  effective: '2026-01-05'
}, {
  id: 'CH-KG-05',
  lastEventSec: 22,
  sourceId: 'SRC-01',
  raw: 'CAM_05_FITTING',
  outletId: 'OUT-01',
  zoneId: 'Z-05',
  spId: 'SP-03',
  status: 'mapped',
  effective: '2026-01-05'
}, {
  id: 'CH-KG-06',
  lastEventSec: 11,
  sourceId: 'SRC-01',
  raw: 'CAM_06_CHECKOUT',
  outletId: 'OUT-01',
  zoneId: 'Z-06',
  spId: 'SP-01',
  status: 'mapped',
  effective: '2026-01-05'
}, {
  id: 'CH-GI-09',
  lastEventSec: null,
  deviceError: 'Video loss dilaporkan VMS',
  sourceId: 'SRC-05',
  raw: 'CAM_09_UNKNOWN',
  outletId: null,
  zoneId: null,
  spId: null,
  status: 'unmapped',
  effective: null,
  reason: 'Channel baru terdeteksi — belum dipetakan ke zona'
}, {
  id: 'CH-GI-10',
  lastEventSec: 1380,
  sourceId: 'SRC-05',
  raw: 'CAM_10_STORAGE',
  outletId: 'OUT-03',
  zoneId: null,
  spId: null,
  status: 'unmapped',
  effective: null
}];

// ── KPI time-series (charts) ────────────────────────────────────────────────
// Hourly visitor trend per outlet-domain (07:00 → 21:00).
const HRS = ['07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21'];
const hourlyTraffic = (seed = 1) => HRS.map((t, i) => {
  const base = [40, 90, 150, 220, 260, 340, 300, 240, 210, 260, 320, 380, 300, 210, 120][i];
  const v = Math.round(base * (0.85 + seed % 5 * 0.06));
  return {
    t,
    v,
    tx: Math.round(v * (0.14 + i % 3 * 0.01))
  };
});
exports.hourlyTraffic = hourlyTraffic;
const csatTrend = exports.csatTrend = [{
  d: 'Sen',
  csat: 4.4,
  resp: 38
}, {
  d: 'Sel',
  csat: 4.5,
  resp: 41
}, {
  d: 'Rab',
  csat: 4.2,
  resp: 52
}, {
  d: 'Kam',
  csat: 3.9,
  resp: 47
}, {
  d: 'Jum',
  csat: 3.7,
  resp: 63
}, {
  d: 'Sab',
  csat: 4.1,
  resp: 88
}, {
  d: 'Min',
  csat: 4.3,
  resp: 79
}];
const queueTrend = exports.queueTrend = HRS.map((t, i) => ({
  t,
  co1: [1, 2, 3, 5, 6, 9, 12, 7, 4, 5, 8, 11, 6, 3, 2][i],
  fnb: [0, 1, 2, 3, 4, 7, 9, 6, 3, 4, 6, 8, 5, 2, 1][i],
  co2: [0, 1, 2, 3, 3, 5, 6, 4, 2, 3, 4, 6, 3, 1, 1][i]
}));
const conversionTrend = exports.conversionTrend = [{
  d: 'W-4',
  conv: 14.1,
  rpv: 41
}, {
  d: 'W-3',
  conv: 14.8,
  rpv: 44
}, {
  d: 'W-2',
  conv: 15.2,
  rpv: 46
}, {
  d: 'W-1',
  conv: 15.6,
  rpv: 47
}];
const funnel = exports.funnel = [{
  name: 'Traffic (Pengunjung)',
  value: 1842,
  fill: '#5821B6'
}, {
  name: 'Engaged (Zone dwell)',
  value: 1180,
  fill: '#7C4DD6'
}, {
  name: 'Queue / Service',
  value: 612,
  fill: '#A78BFA'
}, {
  name: 'Transactions',
  value: 288,
  fill: '#2DD4BF'
}];

// ── Top zones (Overview / Customer Flow) ────────────────────────────────────
const TOP_ZONES = exports.TOP_ZONES = [{
  zone: 'Womenswear',
  visitors: 412,
  dwell: '6m 20s',
  engagement: 68,
  conv: '22.4%',
  revenue: 'Rp 24.1jt',
  status: 'normal'
}, {
  zone: 'Beauty & Fragrance',
  visitors: 388,
  dwell: '7m 05s',
  engagement: 74,
  conv: '28.1%',
  revenue: 'Rp 19.8jt',
  status: 'normal'
}, {
  zone: 'Checkout',
  visitors: 296,
  dwell: '4m 12s',
  engagement: 41,
  conv: '—',
  revenue: '—',
  status: 'queue'
}, {
  zone: 'Kids & Toys',
  visitors: 214,
  dwell: '3m 40s',
  engagement: 33,
  conv: '11.2%',
  revenue: 'Rp 7.4jt',
  status: 'low'
}, {
  zone: 'Café Corner',
  visitors: 186,
  dwell: '11m 30s',
  engagement: 81,
  conv: '—',
  revenue: 'Rp 5.2jt',
  status: 'normal'
}];

// ── Queues (Service & Queue Intelligence) FR-E, FR-C09/C10 ──────────────────
const QUEUES = exports.QUEUES = [{
  id: 'Q-01',
  outletId: 'OUT-01',
  sp: 'Checkout 1',
  zone: 'Checkout',
  camera: 'CAM_06',
  length: 12,
  avgWait: '6m 40s',
  maxWait: '11m',
  sla: '≤3m',
  score: 82,
  status: 'critical',
  served: 214,
  abandoned: 18,
  staff: 1,
  demand: 12
}, {
  id: 'Q-02',
  outletId: 'OUT-01',
  sp: 'Checkout 2',
  zone: 'Checkout',
  camera: 'CAM_06',
  length: 5,
  avgWait: '3m 05s',
  maxWait: '6m',
  sla: '≤3m',
  score: 48,
  status: 'warn',
  served: 188,
  abandoned: 6,
  staff: 2,
  demand: 5
}, {
  id: 'Q-03',
  outletId: 'OUT-01',
  sp: 'Fitting Room',
  zone: 'Fitting Rooms',
  camera: 'CAM_05',
  length: 3,
  avgWait: '4m 10s',
  maxWait: '8m',
  sla: '≤5m',
  score: 31,
  status: 'ok',
  served: 96,
  abandoned: 2,
  staff: 1,
  demand: 3
}, {
  id: 'Q-41',
  outletId: 'OUT-04',
  sp: 'Order Counter',
  zone: 'Order Counter',
  camera: 'CAM_KL_02',
  length: 7,
  avgWait: '4m 55s',
  maxWait: '9m',
  sla: '≤4m',
  score: 64,
  status: 'warn',
  served: 142,
  abandoned: 9,
  staff: 1,
  demand: 7
}, {
  id: 'Q-42',
  outletId: 'OUT-04',
  sp: 'Barista Pickup',
  zone: 'Pickup',
  camera: 'CAM_KL_03',
  length: 4,
  avgWait: '5m 30s',
  maxWait: '10m',
  sla: '≤6m',
  score: 39,
  status: 'ok',
  served: 138,
  abandoned: 3,
  staff: 2,
  demand: 4
}];
const QUEUE_SPIKES = exports.QUEUE_SPIKES = [{
  id: 'SPK-014',
  outletId: 'OUT-01',
  zone: 'Checkout 1',
  ts: '13:42',
  length: 14,
  resolved: true
}, {
  id: 'SPK-013',
  outletId: 'OUT-01',
  zone: 'Checkout 1',
  ts: '12:18',
  length: 11,
  resolved: true
}, {
  id: 'SPK-012',
  outletId: 'OUT-04',
  zone: 'Order Counter',
  ts: '12:05',
  length: 9,
  resolved: false
}];
// Staff count per zone (FR-C09/C10) — aggregate, non-identifying.
const STAFF_SIGNALS = exports.STAFF_SIGNALS = [{
  zone: 'Checkout',
  outletId: 'OUT-01',
  staff: 1,
  visitors: 296,
  queue: 12,
  ratio: '1:296',
  signal: 'understaffed',
  confidence: 'Estimated · 0.82'
}, {
  zone: 'Order Counter',
  outletId: 'OUT-04',
  staff: 1,
  visitors: 186,
  queue: 7,
  ratio: '1:186',
  signal: 'understaffed',
  confidence: 'Estimated · 0.79'
}, {
  zone: 'Beauty & Fragrance',
  outletId: 'OUT-01',
  staff: 4,
  visitors: 388,
  queue: 0,
  ratio: '1:97',
  signal: 'balanced',
  confidence: 'Estimated · 0.85'
}, {
  zone: 'Kids & Toys',
  outletId: 'OUT-01',
  staff: 3,
  visitors: 214,
  queue: 0,
  ratio: '1:71',
  signal: 'overstaffed',
  confidence: 'Estimated · 0.80'
}];

// ── Sales & Conversion (Epic F) ─────────────────────────────────────────────
const ORDER_MODES = exports.ORDER_MODES = [{
  mode: 'Dine-in',
  orders: 184,
  revenue: 'Rp 41.2jt',
  share: 52,
  onsite: true
}, {
  mode: 'Takeaway',
  orders: 96,
  revenue: 'Rp 14.8jt',
  share: 27,
  onsite: true
}, {
  mode: 'Delivery',
  orders: 58,
  revenue: 'Rp 11.1jt',
  share: 16,
  onsite: false
}, {
  mode: 'Drive-thru',
  orders: 14,
  revenue: 'Rp 2.3jt',
  share: 4,
  onsite: true
}, {
  mode: 'Unknown',
  orders: 4,
  revenue: 'Rp 0.6jt',
  share: 1,
  onsite: false
}];
const ZONE_REVENUE = exports.ZONE_REVENUE = [{
  zone: 'Womenswear',
  revenue: 24.1,
  conv: 22.4
}, {
  zone: 'Beauty & Fragrance',
  revenue: 19.8,
  conv: 28.1
}, {
  zone: 'Menswear',
  revenue: 12.4,
  conv: 18.0
}, {
  zone: 'Kids & Toys',
  revenue: 7.4,
  conv: 11.2
}, {
  zone: 'Café Corner',
  revenue: 5.2,
  conv: null
}];

// ── Benchmarking (Epic H) ───────────────────────────────────────────────────
const BENCHMARK = exports.BENCHMARK = [{
  id: 'OUT-01',
  name: 'Kelapa Gading Flagship',
  format: 'flagship',
  conv: 15.6,
  prev: 14.8,
  rpv: 47,
  csat: 4.3,
  traffic: 1842,
  rank: 1,
  trend: 'up',
  quality: 'good',
  excluded: false
}, {
  id: 'OUT-02',
  name: 'Plaza Senayan Store',
  format: 'retail_store',
  conv: 14.2,
  prev: 14.0,
  rpv: 41,
  csat: 4.1,
  traffic: 1210,
  rank: 2,
  trend: 'flat',
  quality: 'good',
  excluded: false
}, {
  id: 'OUT-03',
  name: 'Grand Indonesia Supermarket',
  format: 'supermarket',
  conv: 11.8,
  prev: 12.6,
  rpv: 33,
  csat: 3.9,
  traffic: 2440,
  rank: 3,
  trend: 'down',
  quality: 'partial',
  excluded: false
}, {
  id: 'OUT-07',
  name: 'Bandung Paris van Java',
  format: 'retail_store',
  conv: null,
  prev: null,
  rpv: null,
  csat: null,
  traffic: null,
  rank: null,
  trend: null,
  quality: 'insufficient',
  excluded: true,
  excludeReason: 'Outlet locked (Module License non-renewal)'
}];
const BENCHMARK_FNB = exports.BENCHMARK_FNB = [{
  id: 'OUT-04',
  name: 'Kopi Lumbung — Kemang',
  format: 'cafe',
  billRatio: 0.71,
  prev: 0.68,
  rpov: 38,
  csat: 4.4,
  traffic: 612,
  rank: 1,
  trend: 'up',
  quality: 'good',
  excluded: false
}, {
  id: 'OUT-06',
  name: 'Bistro Senopati',
  format: 'restaurant',
  billRatio: 0.66,
  prev: 0.67,
  rpov: 112,
  csat: 4.0,
  traffic: 288,
  rank: 1,
  trend: 'flat',
  quality: 'partial',
  excluded: false
}, {
  id: 'OUT-05',
  name: 'QSR Bintaro Drive-Thru',
  format: 'drive_thru',
  billRatio: 0.83,
  prev: 0.79,
  rpov: 29,
  csat: 4.2,
  traffic: 940,
  rank: 1,
  trend: 'up',
  quality: 'good',
  excluded: false
}];

// ── Alerts & Actions (Epic I) ───────────────────────────────────────────────
const SEVERITIES = exports.SEVERITIES = ['critical', 'warning', 'info'];
const ALERT_STATUSES = exports.ALERT_STATUSES = ['open', 'acknowledged', 'in_progress', 'resolved', 'closed', 'reopened'];
const ALERT_STATUS_LABEL = exports.ALERT_STATUS_LABEL = {
  open: 'Open',
  acknowledged: 'Acknowledged',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed',
  reopened: 'Reopened'
};
const ALERTS = exports.ALERTS = [{
  id: 'ALT-1042',
  outletId: 'OUT-01',
  outlet: 'Kelapa Gading Flagship',
  zone: 'Checkout',
  sp: 'Checkout 1',
  ruleId: 'RULE-01',
  rule: 'Queue Overload',
  metric: 'Queue Length',
  severity: 'critical',
  status: 'open',
  current: '12 orang',
  threshold: '> 8 orang',
  duration: '7 mnt',
  createdAt: '13:42 WIB',
  ageMin: 22,
  ackAt: null,
  evidence: [['Queue length', '12 orang (threshold > 8 orang)'], ['Durasi di atas threshold', '7 menit berturut-turut'], ['Staf terdeteksi', '1 kasir aktif dari 2'], ['Kamera', 'CAM_06 · data 12 dtk lalu']],
  recommendation: 'Buka/tambah kapasitas layanan; konfirmasi staffing dan ketersediaan counter.',
  ruleVersion: 'v3 · Retail',
  beforeAfter: null
}, {
  id: 'ALT-1041',
  outletId: 'OUT-04',
  outlet: 'Kopi Lumbung — Kemang',
  zone: 'Order Counter',
  sp: 'Order Counter',
  ruleId: 'RULE-04',
  rule: 'F&B Service Bottleneck',
  metric: 'Avg Waiting Time',
  severity: 'warning',
  status: 'acknowledged',
  current: '14 menit',
  threshold: '> 10 menit',
  duration: '12 mnt',
  createdAt: '12:05 WIB',
  ageMin: 139,
  ackAt: '12:14 WIB',
  ackBy: 'Sari Puspita',
  evidence: [['Avg waiting time', '14 menit (threshold > 10 menit)'], ['Pelanggan dilayani 15 mnt terakhir', '23 orang'], ['Order mode', 'Dine-in + Takeaway']],
  recommendation: 'Cek antrean pesanan di counter; tambah staf saji bila perlu.',
  ruleVersion: 'v1 · F&B',
  beforeAfter: null
}, {
  id: 'ALT-1040',
  outletId: 'OUT-06',
  outlet: 'Bistro Senopati',
  zone: '—',
  sp: '—',
  ruleId: 'RULE-09',
  rule: 'Conversion Drop',
  metric: 'Conversion Response',
  severity: 'info',
  status: 'open',
  current: '21 %',
  threshold: '< 25 %',
  duration: '—',
  createdAt: '11:50 WIB',
  ageMin: 156,
  ackAt: null,
  evidence: [['Kunjungan hari ini', '412 orang (kamera pintu masuk)'], ['Transaksi', '87 (impor POS 11:30)'], ['Conversion', '21 % (threshold < 25 %)']],
  recommendation: 'Tinjau waktu tunggu meja dan ketersediaan menu saat jam makan siang.',
  ruleVersion: 'v1 · F&B',
  beforeAfter: null
}, {
  id: 'ALT-1039',
  outletId: 'OUT-03',
  outlet: 'Grand Indonesia Supermarket',
  zone: 'Checkout',
  sp: '—',
  ruleId: 'RULE-07',
  rule: 'Source Stale',
  metric: 'Source Freshness',
  attr: 'Freshness',
  severity: 'warning',
  status: 'acknowledged',
  current: '32 menit',
  threshold: '> 15 menit',
  duration: '—',
  createdAt: '11:20 WIB',
  ageMin: 284,
  ackAt: '11:31 WIB',
  ackBy: 'IT Ops',
  evidence: [['Sumber bermasalah', '2 dari 3 kamera tidak mengirim data: Kamera A (32 mnt), Kamera B (18 mnt)'], ['Connector', 'Dahua DSS · 401 Unauthorized'], ['Dampak', 'KPI traffic outlet ini ditandai INSUFFICIENT']],
  recommendation: 'Periksa status connector/network/kredensial sebelum menginterpretasi business metric.',
  ruleVersion: 'v1 · Core',
  beforeAfter: null
}, {
  id: 'ALT-1036',
  outletId: 'OUT-01',
  outlet: 'Kelapa Gading Flagship',
  zone: '—',
  sp: '—',
  ruleId: 'RULE-06',
  rule: 'CSAT Drop',
  metric: 'CSAT',
  severity: 'warning',
  status: 'resolved',
  current: '3,8',
  threshold: '< 4,0',
  duration: '—',
  createdAt: 'Kemarin 15:10',
  ageMin: 1400,
  ackAt: 'Kemarin 15:22',
  ackBy: 'Budi (Commercial)',
  resolvedAt: 'Kemarin 17:40',
  resolvedBy: 'Budi (Commercial)',
  evidence: [['CSAT hari ini', '3,8 dari 42 respons'], ['Keluhan terbanyak', 'Waktu tunggu kasir']],
  recommendation: 'Tinjau keluhan terbaru dan waktu tunggu kasir; briefing tim checkout.',
  ruleVersion: 'v2 · Retail',
  beforeAfter: {
    metric: 'CSAT',
    before: '3,8',
    after: '4,2',
    window: '7 hari',
    improved: true
  }
}];

// ── Alert Rules (PRD ESTHINK Alert & Actions v1.4 · 10.2–10.5) ──────────────
// outlets: 'all' atau daftar id outlet; place hanya untuk satu outlet
// ({ zoneId, spId? }). schedule: { mode:'always' } atau { mode:'custom',
// days:[1..7], from, to }. Durasi, interval, dan cooldown dalam menit.
const ALERT_RULES_LIB = exports.ALERT_RULES_LIB = [{
  id: 'RULE-01',
  name: 'Queue Overload',
  domain: 'Retail',
  metric: 'Queue Length',
  attr: null,
  outlets: 'all',
  place: null,
  operator: '>',
  threshold: '8',
  duration: 5,
  schedule: {
    mode: 'always'
  },
  interval: 1,
  severity: 'critical',
  cooldown: 15,
  channels: ['in_app', 'email'],
  template: 'Buka/tambah kapasitas layanan; konfirmasi staffing dan ketersediaan counter.',
  version: 3,
  enabled: true
}, {
  id: 'RULE-02',
  name: 'Waiting Breach',
  domain: 'Both',
  metric: 'Avg Waiting Time',
  attr: null,
  outlets: 'all',
  place: null,
  operator: '>',
  threshold: '10',
  duration: 10,
  schedule: {
    mode: 'always'
  },
  interval: 5,
  severity: 'warning',
  cooldown: 20,
  channels: ['in_app', 'email'],
  template: 'Tambah staf di service point dengan antrean terpanjang.',
  version: 2,
  enabled: true
}, {
  id: 'RULE-03',
  name: 'Occupancy Risk',
  domain: 'Both',
  metric: 'Occupancy Rate',
  attr: null,
  outlets: 'all',
  place: null,
  operator: '≥',
  threshold: '90',
  duration: 5,
  schedule: {
    mode: 'always'
  },
  interval: 1,
  severity: 'critical',
  cooldown: 15,
  channels: ['in_app', 'email'],
  template: 'Atur alur pengunjung; batasi masuk sementara di zona penuh.',
  version: 1,
  enabled: true
}, {
  id: 'RULE-04',
  name: 'F&B Service Bottleneck',
  domain: 'F&B',
  metric: 'Avg Waiting Time',
  attr: null,
  outlets: ['OUT-04'],
  place: {
    zoneId: 'Z-42'
  },
  operator: '>',
  threshold: '10',
  duration: 10,
  schedule: {
    mode: 'always'
  },
  interval: 5,
  severity: 'warning',
  cooldown: 15,
  channels: ['in_app', 'email'],
  template: 'Cek antrean pesanan di counter; tambah staf saji bila perlu.',
  version: 1,
  enabled: true
}, {
  id: 'RULE-05',
  name: 'F&B Service Critical',
  domain: 'F&B',
  metric: 'Avg Waiting Time',
  attr: null,
  outlets: ['OUT-04'],
  place: {
    zoneId: 'Z-42'
  },
  operator: '>',
  threshold: '20',
  duration: 5,
  schedule: {
    mode: 'always'
  },
  interval: 5,
  severity: 'critical',
  cooldown: 15,
  channels: ['in_app', 'email'],
  template: 'Buka counter tambahan; prioritaskan pesanan takeaway.',
  version: 1,
  enabled: true
}, {
  id: 'RULE-06',
  name: 'CSAT Drop',
  domain: 'Both',
  metric: 'CSAT',
  attr: null,
  outlets: 'all',
  place: null,
  operator: '<',
  threshold: '4.0',
  duration: 0,
  schedule: {
    mode: 'always'
  },
  interval: 60,
  severity: 'warning',
  cooldown: 360,
  channels: ['in_app', 'email'],
  template: 'Tinjau keluhan terbaru dan waktu tunggu; briefing tim outlet.',
  version: 2,
  enabled: true
}, {
  id: 'RULE-07',
  name: 'Source Stale',
  domain: 'Core',
  metric: 'Source Freshness',
  attr: 'Freshness',
  outlets: 'all',
  place: null,
  operator: '>',
  threshold: '15',
  duration: 0,
  schedule: {
    mode: 'always'
  },
  interval: 1,
  severity: 'warning',
  cooldown: 30,
  channels: ['in_app', 'email'],
  template: 'Periksa status connector/network/kredensial sebelum menginterpretasi business metric.',
  version: 1,
  enabled: true
}, {
  id: 'RULE-08',
  name: 'Understaffing Risk',
  domain: 'Both',
  metric: 'Staffing Coverage Ratio',
  attr: null,
  outlets: 'all',
  place: null,
  operator: '<',
  threshold: '80',
  duration: 15,
  schedule: {
    mode: 'custom',
    days: [1, 2, 3, 4, 5],
    from: '08:00',
    to: '20:00'
  },
  interval: 5,
  severity: 'warning',
  cooldown: 30,
  channels: ['in_app'],
  template: 'Redistribusi staf dari zona yang berlebih.',
  version: 1,
  enabled: false
}, {
  id: 'RULE-09',
  name: 'Conversion Drop',
  domain: 'F&B',
  metric: 'Conversion Response',
  attr: null,
  outlets: 'all',
  place: null,
  operator: '<',
  threshold: '25',
  duration: 0,
  schedule: {
    mode: 'custom',
    days: [1, 2, 3, 4, 5, 6, 7],
    from: '10:00',
    to: '22:00'
  },
  interval: 60,
  severity: 'info',
  cooldown: 1440,
  channels: ['in_app'],
  template: 'Tinjau waktu tunggu meja dan ketersediaan menu saat jam ramai.',
  version: 1,
  enabled: true
}];

// ── CSAT (Epic G) ───────────────────────────────────────────────────────────
const CSAT_SURVEYS = exports.CSAT_SURVEYS = [{
  id: 'CS-01',
  name: 'Kepuasan Checkout — Flagship',
  source: 'native',
  scale: '1–5 ⭐',
  outletId: 'OUT-01',
  zone: 'Checkout',
  sp: 'Checkout 1',
  active: '2026-06-01 → aktif',
  responses: 412,
  avg: 4.1,
  qr: 'esthink.app/s/kg-checkout',
  waitAnchor: true,
  questions: [{
    q: 'Seberapa puas Anda dengan layanan checkout hari ini?',
    type: 'rating'
  }, {
    q: 'Berapa lama Anda menunggu?',
    type: 'wait'
  }, {
    q: 'Komentar (opsional)',
    type: 'comment'
  }]
}, {
  id: 'CS-02',
  name: 'Pengalaman Kafe — Kopi Lumbung',
  source: 'native',
  scale: '1–5 ⭐',
  outletId: 'OUT-04',
  zone: 'Indoor Seating',
  sp: '—',
  active: '2026-05-15 → aktif',
  responses: 288,
  avg: 4.4,
  qr: 'esthink.app/s/kl-cafe',
  waitAnchor: false,
  questions: [{
    q: 'Bagaimana pengalaman Anda di Kopi Lumbung?',
    type: 'rating'
  }, {
    q: 'Komentar (opsional)',
    type: 'comment'
  }]
}, {
  id: 'CS-03',
  name: 'Survey Eksternal — Bistro',
  source: 'external',
  scale: 'Google Forms',
  outletId: 'OUT-06',
  zone: 'Dining',
  sp: '—',
  active: '2026-04-01 → aktif',
  responses: 96,
  avg: 4.0,
  qr: 'forms.gle/bistro-cx',
  waitAnchor: false,
  externalTool: 'Google Forms',
  questions: []
}];
const CSAT_RESPONSES = exports.CSAT_RESPONSES = [{
  id: 'R-9821',
  surveyId: 'CS-01',
  rating: 5,
  comment: 'Kasir cepat dan ramah.',
  category: 'Service',
  wait: '2 mnt',
  at: '13:58',
  outlet: 'Kelapa Gading Flagship'
}, {
  id: 'R-9820',
  surveyId: 'CS-01',
  rating: 2,
  comment: 'Antrean panjang di checkout, menunggu lama.',
  category: 'Queue/Wait',
  wait: '9 mnt',
  at: '13:44',
  outlet: 'Kelapa Gading Flagship'
}, {
  id: 'R-9819',
  surveyId: 'CS-01',
  rating: 3,
  comment: 'Produk oke tapi kasir kurang.',
  category: 'Staffing',
  wait: '6 mnt',
  at: '13:30',
  outlet: 'Kelapa Gading Flagship'
}, {
  id: 'R-9818',
  surveyId: 'CS-02',
  rating: 5,
  comment: 'Kopinya enak, tempat nyaman.',
  category: 'Product',
  wait: '—',
  at: '12:20',
  outlet: 'Kopi Lumbung — Kemang'
}, {
  id: 'R-9817',
  surveyId: 'CS-02',
  rating: 4,
  comment: 'Agak lama nunggu pesanan pas ramai.',
  category: 'Queue/Wait',
  wait: '—',
  at: '12:05',
  outlet: 'Kopi Lumbung — Kemang'
}];
const CSAT_CATEGORIES = exports.CSAT_CATEGORIES = [{
  cat: 'Queue/Wait',
  count: 34,
  pct: 38,
  sentiment: 'negative'
}, {
  cat: 'Service',
  count: 22,
  pct: 24,
  sentiment: 'positive'
}, {
  cat: 'Product',
  count: 18,
  pct: 20,
  sentiment: 'positive'
}, {
  cat: 'Staffing',
  count: 11,
  pct: 12,
  sentiment: 'negative'
}, {
  cat: 'Cleanliness',
  count: 5,
  pct: 6,
  sentiment: 'neutral'
}];

// ── Reports (Epic K) ────────────────────────────────────────────────────────
const REPORT_TEMPLATES = exports.REPORT_TEMPLATES = [{
  id: 'RPT-DAILY',
  name: 'Daily Operations Report',
  audience: 'Outlet / Ops',
  period: 'Harian',
  sections: ['Traffic', 'Peak hour', 'Queue events', 'Alerts & actions', 'Source status']
}, {
  id: 'RPT-WEEKLY',
  name: 'Weekly Performance Report',
  audience: 'Ops / Commercial / CX',
  period: 'Mingguan',
  sections: ['Traffic–sales', 'Conversion / ratio', 'CX & CSAT', 'Benchmark', 'Priorities']
}, {
  id: 'RPT-MONTHLY',
  name: 'Monthly Executive Report',
  audience: 'Executive / Owner',
  period: 'Bulanan',
  sections: ['Network trend', 'Outlet ranking', 'Business gaps', 'Action closure', 'Recommended priorities']
}];
const REPORT_HISTORY = exports.REPORT_HISTORY = [{
  id: 'GEN-3391',
  template: 'Weekly Performance Report',
  outlet: 'Kelapa Gading Flagship',
  period: 'W-1 Agu 2026',
  generatedAt: '2026-08-11 08:02',
  by: 'Sistem (terjadwal)',
  format: 'PDF',
  status: 'ready',
  size: '1.8 MB'
}, {
  id: 'GEN-3390',
  template: 'Daily Operations Report',
  outlet: 'Kopi Lumbung — Kemang',
  period: '2026-08-10',
  generatedAt: '2026-08-11 06:00',
  by: 'Sistem (terjadwal)',
  format: 'PDF',
  status: 'ready',
  size: '640 KB'
}, {
  id: 'GEN-3388',
  template: 'Monthly Executive Report',
  outlet: 'Semua outlet',
  period: 'Jul 2026',
  generatedAt: '2026-08-01 09:14',
  by: 'Rahmat (Executive)',
  format: 'Excel',
  status: 'ready',
  size: '3.2 MB'
}, {
  id: 'GEN-3387',
  template: 'Weekly Performance Report',
  outlet: 'Grand Indonesia Supermarket',
  period: 'W-1 Agu 2026',
  generatedAt: '2026-08-11 08:05',
  by: 'Sistem (terjadwal)',
  format: 'PDF',
  status: 'failed',
  size: '—',
  error: 'Source Dahua DSS error — data quality gate tidak lulus'
}];
const SCHEDULED_REPORTS = exports.SCHEDULED_REPORTS = [{
  id: 'SCH-01',
  template: 'Weekly Performance Report',
  recipients: 'ops@ritelnusantara.co, cx@ritelnusantara.co',
  schedule: 'Setiap Senin 08:00',
  tz: 'WIB',
  format: 'PDF',
  enabled: true,
  lastDelivery: '2026-08-11 08:02 · terkirim'
}, {
  id: 'SCH-02',
  template: 'Daily Operations Report',
  recipients: 'outlet-managers@ritelnusantara.co',
  schedule: 'Setiap hari 06:00',
  tz: 'WIB',
  format: 'PDF',
  enabled: true,
  lastDelivery: '2026-08-11 06:00 · terkirim'
}, {
  id: 'SCH-03',
  template: 'Monthly Executive Report',
  recipients: 'exec@ritelnusantara.co',
  schedule: 'Tanggal 1 · 09:00',
  tz: 'WIB',
  format: 'Excel',
  enabled: false,
  lastDelivery: '2026-08-01 09:14 · terkirim'
}];

// ── License & Entitlement (§2.5, FR-A09–A12) ────────────────────────────────
const LICENSE = exports.LICENSE = {
  module: {
    name: 'Module License — Retail & F&B',
    type: 'Yearly Subscription',
    status: 'active',
    startDate: '2025-08-15',
    expiryDate: '2026-08-15',
    daysToExpiry: 2,
    gracePeriodDays: 14,
    autoRenew: false
  },
  quota: {
    free: 3,
    addon: 3,
    used: 6,
    total: 6
  },
  // 3 free + 3 add-on = 6, all used
  outletLicenses: [{
    id: 'OL-01',
    outlet: 'Kopi Lumbung — Kemang',
    type: 'Outlet Add-on',
    model: 'Perpetual',
    purchased: '2024-02-10',
    status: 'active'
  }, {
    id: 'OL-02',
    outlet: 'QSR Bintaro Drive-Thru',
    type: 'Outlet Add-on',
    model: 'Perpetual',
    purchased: '2024-08-25',
    status: 'active'
  }, {
    id: 'OL-03',
    outlet: 'Bistro Senopati',
    type: 'Outlet Add-on',
    model: 'Perpetual',
    purchased: '2023-11-01',
    status: 'active'
  }, {
    id: 'OL-04',
    outlet: 'Bandung Paris van Java',
    type: 'Outlet Add-on',
    model: 'Perpetual',
    purchased: '2022-06-15',
    status: 'locked',
    note: 'Terkunci mengikuti status Module License; auto-restore saat reaktivasi.'
  }]
};

// ── Users & Roles (FR-A05, §16) ─────────────────────────────────────────────
// Daftar user & role ESTHINK dulu tinggal di sini, terpisah dari tabel user ESOPT.
// Sejak 9 Sep 2026 keduanya satu direktori: lihat ROLES_ESTHINK / USERS_ESTHINK di
// lib/mockData.js, dikelola lewat layar Users & Roles bersama di section Platform.
// ── Audit Log (FR-L01/L02) ──────────────────────────────────────────────────
const AUDIT_LOG = exports.AUDIT_LOG = [{
  id: 'A-5521',
  ts: '2026-08-13 13:44',
  actor: 'Sari Puspita',
  role: 'Outlet Mgr',
  action: 'Alert acknowledged',
  object: 'ALT-1041',
  detail: 'Status Open → Acknowledged'
}, {
  id: 'A-5520',
  ts: '2026-08-13 12:14',
  actor: 'Sistem',
  role: 'Engine',
  action: 'Alert created',
  object: 'ALT-1041',
  detail: 'Rule F&B Service Bottleneck terpicu'
}, {
  id: 'A-5519',
  ts: '2026-08-13 09:30',
  actor: 'Rahmat Hidayat',
  role: 'Org Admin',
  action: 'Source mapping changed',
  object: 'CH-GI-10',
  detail: 'CAM_10_STORAGE dikarantina (unmapped)'
}, {
  id: 'A-5518',
  ts: '2026-08-13 08:02',
  actor: 'Rahmat Hidayat',
  role: 'Org Admin',
  action: 'CSAT source switched',
  object: 'CS-03',
  detail: 'native → external (Google Forms)'
}, {
  id: 'A-5517',
  ts: '2026-08-12 17:22',
  actor: 'Budi Santoso',
  role: 'Commercial',
  action: 'Alert rule updated',
  object: 'RULE-04',
  detail: 'Threshold traffic↑ 8% → 10%'
}, {
  id: 'A-5516',
  ts: '2026-08-12 14:05',
  actor: 'Rahmat Hidayat',
  role: 'Org Admin',
  action: 'Outlet created',
  object: 'OUT-08',
  detail: 'Surabaya Tunjungan Café (setup)'
}];

// ── Implementation Readiness (FR-L06) ───────────────────────────────────────
const READINESS = exports.READINESS = [{
  stage: '0. Readiness',
  items: [{
    label: 'Assessment source/API (Vision, POS)',
    status: 'done',
    owner: 'Impl. Team',
    evidence: 'readiness-checklist.pdf'
  }, {
    label: 'Privacy & security review',
    status: 'done',
    owner: 'Security',
    evidence: 'privacy-signoff.pdf'
  }]
}, {
  stage: '1. Connect & Validate',
  items: [{
    label: 'Connector + mapping ≥ 98% record',
    status: 'done',
    owner: 'IT Ops',
    evidence: '98.6% mapped'
  }, {
    label: 'Reconciliation metric (POS)',
    status: 'in_progress',
    owner: 'Finance',
    evidence: '99.2% — draft'
  }]
}, {
  stage: '2. Baseline',
  items: [{
    label: 'Baseline 2–4 minggu',
    status: 'pending',
    owner: 'Ops',
    evidence: '—'
  }, {
    label: 'Threshold approved',
    status: 'pending',
    owner: 'Business Owner',
    evidence: '—'
  }]
}, {
  stage: '3. Operate & Act',
  items: [{
    label: 'Alert → action → before/after live',
    status: 'pending',
    owner: 'Ops',
    evidence: '—'
  }]
}];

// ── Data-quality helpers (FR-B09/B10, J05) ──────────────────────────────────
const QUALITY_META = exports.QUALITY_META = {
  good: {
    label: 'GOOD',
    color: 'up',
    note: 'Coverage & freshness memenuhi gate.'
  },
  partial: {
    label: 'PARTIAL',
    color: 'warn',
    note: 'Coverage/freshness sebagian — lihat caveat.'
  },
  insufficient: {
    label: 'INSUFFICIENT',
    color: 'down',
    note: 'Data tidak cukup untuk KPI — dikarantina/di-flag.'
  }
};

// Reusable methodology definitions for KPI cards (Methodology-before-metric).
const METHODOLOGY = exports.METHODOLOGY = {
  visitors: {
    formula: 'Σ valid entry/visitor events',
    coverage: 'CAM_01–08 · 100% mapped',
    freshness: '~12 dtk',
    caveat: 'Retail: visitor masih dapat mencakup staff hingga staff filtering aktif.'
  },
  conversion: {
    formula: 'Transactions ÷ Visitors × 100%',
    coverage: 'Vision + POS',
    freshness: '~34 dtk',
    caveat: 'Denominator dapat mencakup staff (caveat). Zero traffic → N/A.'
  },
  rpv: {
    formula: 'Net revenue ÷ Visitors',
    coverage: 'POS (net completed)',
    freshness: '~34 dtk',
    caveat: 'N/A bila visitor coverage tidak valid.'
  },
  billRatio: {
    formula: 'Bill dine-in ÷ Visitor dine-in terdeteksi',
    coverage: 'Vision + POS (order mode)',
    freshness: '~34 dtk',
    caveat: 'Bukan conversion — satu bill dapat mewakili beberapa orang (party counting).'
  },
  occupancy: {
    formula: 'Occupancy ÷ capacity × 100%',
    coverage: 'Vision / IoT occupancy',
    freshness: '~12 dtk',
    caveat: 'N/A bila capacity belum diisi.'
  },
  waitTime: {
    formula: 'Rata-rata durasi wait valid',
    coverage: 'Vision (measured)',
    freshness: '~12 dtk',
    caveat: 'Bedakan measured vs POS proxy.'
  },
  csat: {
    formula: 'Rata-rata rating respons valid',
    coverage: 'Native form + external',
    freshness: '~2 mnt',
    caveat: 'Low-sample warning bila respons < 10.'
  },
  staff: {
    formula: 'Σ staff terdeteksi standby / zone',
    coverage: 'Vision (uniform/zone classification)',
    freshness: '~12 dtk',
    caveat: 'Estimated, aggregate & non-identifying (bukan face recognition).'
  }
};

// ── Angka "hari ini" per outlet ─────────────────────────────────────────────
// Sebelumnya konstanta lokal di layar Live Operations. Dipindahkan ke sini
// supaya Overview dan Live Ops membaca angka yang sama: kalau tetap dua salinan,
// Occupancy Rate di Overview bisa berbeda dari Occupancy Rate di Live Ops.
const LIVE_TODAY = exports.LIVE_TODAY = {
  'OUT-01': {
    visitors: 1842,
    visitorsTarget: 2000,
    occNow: 262,
    revenue: 81.4,
    revenueTarget: 95,
    conv: 15.6,
    convTarget: 16.0
  },
  'OUT-02': {
    visitors: 1210,
    visitorsTarget: 1400,
    occNow: 96,
    revenue: 38.2,
    revenueTarget: 44,
    conv: 14.2,
    convTarget: 15.0
  },
  'OUT-03': {
    visitors: 2440,
    visitorsTarget: 2300,
    occNow: 410,
    revenue: 112.5,
    revenueTarget: 120,
    conv: 11.8,
    convTarget: 13.0
  },
  'OUT-04': {
    visitors: 612,
    visitorsTarget: 680,
    occNow: 41,
    revenue: 9.6,
    revenueTarget: 12,
    conv: 18.0,
    convTarget: 18.0
  },
  'OUT-05': {
    visitors: 940,
    visitorsTarget: 900,
    occNow: 22,
    revenue: 14.1,
    revenueTarget: 14,
    conv: 22.0,
    convTarget: 20.0
  },
  'OUT-06': {
    visitors: 288,
    visitorsTarget: 340,
    occNow: 78,
    revenue: 31.4,
    revenueTarget: 36,
    conv: 16.0,
    convTarget: 17.0
  }
};

// ── Turunan KPI (PRD Bagian 12) ─────────────────────────────────────────────
// Metrik di bawah TIDAK menyimpan angkanya sendiri — semuanya dihitung dari
// data mentah di atas. Dengan begitu satu perubahan data langsung tercermin di
// semua tempat, dan tidak mungkin ada dua versi angka yang sama.

/** '6m 40s' -> 400 detik. Format lain dikembalikan null, bukan 0. */
function waitToSeconds(txt) {
  const m = String(txt || '').match(/(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?/);
  if (!m || !m[1] && !m[2]) return null;
  return Number(m[1] || 0) * 60 + Number(m[2] || 0);
}
/** '≤3m' -> 180 detik. */
function slaToSeconds(txt) {
  const m = String(txt || '').match(/(\d+)\s*m/);
  return m ? Number(m[1]) * 60 : null;
}
const secondsToWait = sec => sec == null ? '—' : `${Math.floor(sec / 60)}m ${String(Math.round(sec % 60)).padStart(2, '0')}s`;

/** 'Rp 41.2jt' -> 41_200_000. */
exports.secondsToWait = secondsToWait;
function rupiahToNumber(txt) {
  const m = String(txt || '').match(/([\d.,]+)\s*(jt|rb|m)?/i);
  if (!m) return 0;
  const n = Number(String(m[1]).replace(/\./g, '.').replace(/,/g, '.'));
  const mult = {
    jt: 1e6,
    rb: 1e3,
    m: 1e9
  }[String(m[2] || '').toLowerCase()] || 1;
  return n * mult;
}
const shortRupiah = n => n >= 1e9 ? `Rp ${(n / 1e9).toFixed(1)}M` : n >= 1e6 ? `Rp ${(n / 1e6).toFixed(1)}jt` : n >= 1e3 ? `Rp ${Math.round(n / 1e3)}rb` : `Rp ${Math.round(n)}`;

/**
 * PRD 12.1 Occupancy Rate = Occupancy ÷ capacity × 100%.
 * Guardrail PRD: N/A bila capacity belum diisi — outlet tanpa capacity
 * DIKELUARKAN dari perhitungan, bukan dihitung sebagai nol. Menghitungnya
 * sebagai nol akan menurunkan rata-rata dan menyembunyikan outlet yang penuh.
 */
exports.shortRupiah = shortRupiah;
function occupancyByOutlet() {
  return activeOutlets().filter(o => o.capacity && LIVE_TODAY[o.id]).map(o => ({
    outlet: o.code,
    name: o.name,
    okupansi: Math.round(LIVE_TODAY[o.id].occNow / o.capacity * 100),
    isi: LIVE_TODAY[o.id].occNow,
    kapasitas: o.capacity
  }));
}
function occupancyRateAvg() {
  const rows = occupancyByOutlet();
  if (!rows.length) return null;
  return Math.round(rows.reduce((a, r) => a + r.okupansi, 0) / rows.length);
}

/** PRD 12.1 Average Waiting Time — rata-rata durasi wait yang valid. */
function waitByServicePoint() {
  return QUEUES.map(q => ({
    sp: q.sp,
    outlet: q.outletId,
    zona: q.zone,
    tunggu_detik: waitToSeconds(q.avgWait),
    tunggu: q.avgWait,
    sla: q.sla,
    status: q.status
  })).filter(r => r.tunggu_detik != null);
}
function avgWaitingSeconds() {
  const rows = waitByServicePoint();
  if (!rows.length) return null;
  return Math.round(rows.reduce((a, r) => a + r.tunggu_detik, 0) / rows.length);
}

/**
 * PRD 12.1 Service Compliance = interval dalam target ÷ interval valid.
 * Guardrail PRD: target dan denominator harus terlihat — karena itu fungsi ini
 * mengembalikan `patuh` dan `total`, bukan hanya persentasenya.
 */
function complianceByServicePoint() {
  return QUEUES.map(q => {
    const w = waitToSeconds(q.avgWait),
      t = slaToSeconds(q.sla);
    return {
      sp: q.sp,
      zona: q.zone,
      tunggu: q.avgWait,
      target: q.sla,
      patuh: w != null && t != null ? w <= t : null,
      selisih_detik: w != null && t != null ? w - t : null
    };
  }).filter(r => r.patuh !== null);
}
function serviceCompliance() {
  const rows = complianceByServicePoint();
  if (!rows.length) return null;
  const patuh = rows.filter(r => r.patuh).length;
  return {
    pct: Math.round(patuh / rows.length * 100),
    patuh,
    total: rows.length
  };
}

/** PRD 12.2 Average Transaction Value = revenue neto ÷ transaksi. */
function atvByOrderMode() {
  return ORDER_MODES.map(m => ({
    mode: m.mode,
    order: m.orders,
    atv: m.orders ? Math.round(rupiahToNumber(m.revenue) / m.orders) : 0
  }));
}
function atvOverall() {
  const orders = ORDER_MODES.reduce((a, m) => a + m.orders, 0);
  const rev = ORDER_MODES.reduce((a, m) => a + rupiahToNumber(m.revenue), 0);
  return orders ? Math.round(rev / orders) : 0;
}

/**
 * PRD 12.2 Revenue Opportunity = (target conversion − aktual) × visitor × ATV.
 * Guardrail PRD: estimasi, HANYA bila target > aktual. Outlet yang sudah
 * melampaui target menghasilkan 0, bukan angka negatif — peluang yang sudah
 * tercapai bukan kerugian.
 */
function opportunityByOutlet() {
  const atv = atvOverall();
  return activeOutlets().filter(o => LIVE_TODAY[o.id]).map(o => {
    const l = LIVE_TODAY[o.id];
    const gap = Math.max(l.convTarget - l.conv, 0) / 100;
    return {
      outlet: o.code,
      name: o.name,
      gap_pp: +(l.convTarget - l.conv).toFixed(1),
      peluang: Math.round(gap * l.visitors * atv)
    };
  });
}
const opportunityTotal = () => opportunityByOutlet().reduce((a, r) => a + r.peluang, 0);
exports.opportunityTotal = opportunityTotal;
});
