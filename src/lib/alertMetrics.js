esp.define("lib/alertMetrics.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.metricDef = exports.metricAppliesTo = exports.comparatorLabel = exports.canonMetric = exports.LEGACY_METRIC = exports.COMPARATORS_BY_TYPE = exports.CAPABILITIES = exports.ASSET_TYPES_IT = exports.ASSET_TYPES_FLEET = exports.ALERT_METRICS = void 0;
exports.metricsForTypes = metricsForTypes;
exports.unsupportedTypes = void 0;
// ============================================================================
// Katalog metrik Alert Rules.
//
// IT    → mengikuti ESOPT_Canonical_Metrics_v3.2 (tab Device Profile Metrics,
//         Memory Formulas, Bandwidth). Key raw = "Metric Name" di sheet itu;
//         key hitungan = "Calculated Metric" di tab formula. Aturan yang memakai
//         nama lain tidak akan pernah cocok dengan data yang masuk.
// Fleet → mengikuti metric Device Profile Type (lib/deviceProfiles.js), karena
//         sheet v3.2 baru mencakup perangkat SNMP.
//
//   src: 'raw'      → metric apa adanya dari perangkat
//        'formula'  → calculated metric resmi di sheet v3.2
//        'turunan'  → dihitung engine alert dari metric raw di `from`
//                     (nama key = usulan, belum ada di sheet v3.2)
//
//   type: 'num'    → komparator > >= < <= · threshold angka · durasi wajib
//         'status' → komparator == != · threshold dari `values` · durasi wajib
//         'event'  → tanpa komparator/threshold/durasi; alert langsung saat terjadi
//
// Yang sengaja BELUM masuk (lihat docs/PRD_Alert_Rules.md bagian 7):
//   interface_utilization_*_percent — Read me v3.2: alert utilisasi = "Later".
//   Metric inventaris/tag (lldp_*, arp_*, fdb_*, ip_address, vlan_*) — bukan kondisi.
//   memory_size/used/utilization & cpu_util per core — input formula, tidak dialert langsung.
// ============================================================================

// Tipe aset IT yang bisa jadi sasaran aturan. Dipakai scope dan penyaring
// metrik; urutannya mengikuti Asset Registry.
const ASSET_TYPES_IT = exports.ASSET_TYPES_IT = ['Router', 'Switch', 'Firewall', 'AP', 'Server', 'UPS'];
const ASSET_TYPES_FLEET = exports.ASSET_TYPES_FLEET = ['Vehicle', 'Reefer Unit'];

// Kemampuan perangkat yang dibutuhkan sebuah metrik. Tipe aset saja tidak cukup:
// Mikrotik adalah Router tetapi tidak mengekspos BGP4-MIB, jadi aturan BGP untuk
// "semua router" akan melewati sebagian asetnya diam-diam.
const CAPABILITIES = exports.CAPABILITIES = {
  'HOST-RESOURCES-MIB': 'Disk & memori per perangkat',
  'BGP4-MIB': 'Status BGP peer',
  'IF-MIB': 'Status & counter interface',
  'ICMP': 'Dapat di-ping',
  'SNMP': 'Agen SNMP merespons'
};
const IT = [{
  key: 'cpu_utilization',
  label: 'CPU Utilization',
  type: 'num',
  unit: '%',
  pct: true,
  src: 'raw',
  applies_to: ['Router', 'Switch', 'Firewall', 'AP', 'Server'],
  requires: ['SNMP'],
  note: 'per profil: cpu_utilization atau rata-rata cpu_util per core — tidak pernah keduanya'
}, {
  key: 'memory_usage_percent',
  label: 'Memory Usage',
  type: 'num',
  unit: '%',
  pct: true,
  src: 'formula',
  applies_to: ['Router', 'Switch', 'Firewall', 'Server'],
  requires: ['SNMP'],
  from: ['memory_size', 'memory_used', 'memory_utilization', 'storage_used', 'storage_size'],
  note: 'tab Memory Formulas, per profil'
},
// B1 — switch tidak mengeluarkan disk usage. Dulu hanya catatan teks, kini
// ditegakkan lewat applies_to sehingga metriknya tidak bisa dipilih untuk switch.
{
  key: 'disk_usage_percent',
  label: 'Disk Usage',
  type: 'num',
  unit: '%',
  pct: true,
  src: 'formula',
  applies_to: ['Firewall', 'Router', 'Server'],
  requires: ['HOST-RESOURCES-MIB'],
  from: ['disk_used', 'disk_size', 'storage_used', 'storage_size'],
  note: 'Switch tidak mengeluarkan disk usage. disk_size 0 = tanpa disk, aset dilewati'
},
// B2 & B3 — sysUpTime SNMP adalah uptime AGEN, bukan perangkat; dan TimeTicks
// 32-bit berputar pada ~497 hari (2^32 / 100 detik).
{
  key: 'device_rebooted',
  label: 'Perangkat Restart',
  type: 'event',
  src: 'turunan',
  applies_to: ['Router', 'Switch', 'Firewall', 'AP', 'Server'],
  requires: ['SNMP'],
  from: ['hrSystemUptime', 'snmpEngineBoots', 'sysUpTime'],
  note: 'Sumber berurut: hrSystemUptime → snmpEngineBoots (v3) → sysUpTime. Bila hanya sysUpTime ' + 'yang tersedia, alert berlabel "SNMP agent restart", bukan perangkat restart. ' + 'Reboot bila uptime TURUN dan uptime sebelumnya < 495 hari; ≥ 495 hari dianggap counter wrap (≈497 hari)'
},
// B4 — dipecah dua. Perangkat mati dan agen SNMP bermasalah memanggil orang
// yang berbeda; digabung berarti tim lapangan dikirim untuk salah community.
{
  key: 'device_unreachable',
  label: 'Perangkat Tidak Merespons (ICMP)',
  type: 'event',
  src: 'turunan',
  applies_to: ['Router', 'Switch', 'Firewall', 'AP', 'Server', 'UPS'],
  requires: ['ICMP'],
  from: ['icmp_reply'],
  note: 'ICMP gagal 3 siklus poll berturut-turut. Bila ICMP diblokir sehingga tidak bisa dipakai, ' + 'aset DILEWATI — bukan dianggap mati'
}, {
  key: 'snmp_agent_unreachable',
  label: 'Agen SNMP Tidak Merespons',
  type: 'event',
  src: 'turunan',
  applies_to: ['Router', 'Switch', 'Firewall', 'AP', 'Server'],
  requires: ['ICMP', 'SNMP'],
  from: ['icmp_reply', 'system_uptime'],
  note: 'ICMP berhasil tetapi SNMP gagal 3 siklus. Perangkat hidup, pemantauannya yang buta — ' + 'biasanya community string, ACL, atau agen mati'
},
// B5 — ifOperStatus punya tujuh nilai; "semua selain 1" membanjiri switch
// berport banyak karena notPresent berarti SFP dicabut, bukan gangguan.
{
  key: 'interface_status',
  label: 'Status Interface',
  type: 'status',
  src: 'raw',
  applies_to: ['Router', 'Switch', 'Firewall'],
  requires: ['IF-MIB'],
  // PRD v1.2 G20d — bawaan "≠ Up". Nilai di daftar `ignored` tidak memicu
  // alert meski ≠ Up, jadi yang tersisa hanya down(2) dan lowerLayerDown(7).
  default: {
    comparator: '!=',
    value: 'up'
  },
  values: [{
    v: 'down',
    l: 'Down (2)'
  }, {
    v: 'lower_layer_down',
    l: 'Lower Layer Down (7)'
  }, {
    v: 'up',
    l: 'Up (1)'
  }],
  ignored: [{
    v: 'not_present',
    l: 'Not Present (6)',
    why: 'modul/SFP dicabut — bukan gangguan'
  }, {
    v: 'dormant',
    l: 'Dormant (5)',
    why: 'menunggu panggilan (dial/standby)'
  }, {
    v: 'testing',
    l: 'Testing (3)',
    why: 'sedang diuji'
  }, {
    v: 'unknown',
    l: 'Unknown (4)',
    why: 'tidak terbaca — aset dilewati (Guard)'
  }],
  note: 'Hanya port dengan ifAdminStatus = up(1). Nilai 6 notPresent, 5 dormant, dan 3 testing ' + 'TIDAK menerbitkan alert; 4 unknown dilewati'
}, {
  key: 'interface_errors_in',
  label: 'Error Interface Masuk',
  type: 'num',
  unit: 'paket/menit',
  src: 'raw',
  applies_to: ['Router', 'Switch', 'Firewall'],
  requires: ['IF-MIB'],
  note: 'counter — dihitung selisih per menit'
}, {
  key: 'interface_errors_out',
  label: 'Error Interface Keluar',
  type: 'num',
  unit: 'paket/menit',
  src: 'raw',
  applies_to: ['Router', 'Switch', 'Firewall'],
  requires: ['IF-MIB'],
  note: 'counter — dihitung selisih per menit'
}, {
  key: 'interface_discards_in',
  label: 'Paket Terbuang Masuk',
  type: 'num',
  unit: 'paket/menit',
  src: 'raw',
  applies_to: ['Router', 'Switch', 'Firewall'],
  requires: ['IF-MIB'],
  note: 'counter — dihitung selisih per menit'
}, {
  key: 'interface_discards_out',
  label: 'Paket Terbuang Keluar',
  type: 'num',
  unit: 'paket/menit',
  src: 'raw',
  applies_to: ['Router', 'Switch', 'Firewall'],
  requires: ['IF-MIB'],
  note: 'counter — dihitung selisih per menit'
},
// B6 — penentunya kemampuan, bukan tipe aset.
{
  key: 'bgp_peer_state',
  label: 'Status BGP Peer',
  type: 'status',
  src: 'raw',
  applies_to: ['Router', 'Firewall'],
  requires: ['BGP4-MIB'],
  values: [{
    v: 'not_established',
    l: 'Tidak Established'
  }, {
    v: 'established',
    l: 'Established'
  }],
  note: 'Butuh BGP4-MIB. Sebagian router (mis. Mikrotik) tidak mengekspos MIB ini — asetnya ' + 'ditandai "tidak didukung" pada pratinjau dampak, bukan dilewati diam-diam'
}];
const FLEET = [{
  key: 'kecepatan',
  label: 'Kecepatan Kendaraan',
  type: 'num',
  unit: 'km/j',
  src: 'raw',
  applies_to: ['Vehicle', 'Reefer Unit'],
  requires: ['GPS']
}, {
  key: 'level_bbm',
  label: 'Level BBM',
  type: 'num',
  unit: '%',
  pct: true,
  src: 'raw'
}, {
  key: 'harsh_event',
  label: 'Harsh Event',
  type: 'num',
  unit: 'kali/jam',
  src: 'raw'
}, {
  key: 'dtc',
  label: 'Kode Gangguan Mesin (DTC)',
  type: 'event',
  src: 'raw'
}, {
  key: 'idle_duration',
  label: 'Durasi Idle',
  type: 'num',
  unit: 'menit',
  src: 'turunan',
  from: ['ignition', 'kecepatan'],
  note: 'mesin hidup & kecepatan 0'
}, {
  key: 'gps_no_data',
  label: 'Kendaraan Tidak Mengirim Data',
  type: 'num',
  unit: 'menit',
  src: 'turunan',
  from: ['gps_lat', 'gps_lng'],
  note: 'menit sejak posisi terakhir'
}];
const ALERT_METRICS = exports.ALERT_METRICS = {
  IT,
  FLEET
};

// Nama metric lama di data yang sudah tersimpan → key yang berlaku sekarang.
const LEGACY_METRIC = exports.LEGACY_METRIC = {
  cpu_utilization: 'cpu_utilization',
  cpu_util: 'cpu_utilization',
  memory_used_pct: 'memory_usage_percent',
  memory_util: 'memory_usage_percent',
  disk_used_pct: 'disk_usage_percent',
  disk_util: 'disk_usage_percent',
  ifOperStatus: 'interface_status',
  bgp_session_state: 'bgp_peer_state',
  vehicle_idle_min: 'idle_duration',
  fuel_level: 'level_bbm',
  speed_kmh: 'kecepatan',
  gps_last_seen_min: 'gps_no_data'
};
const canonMetric = k => LEGACY_METRIC[k] || k;
exports.canonMetric = canonMetric;
const metricDef = key => {
  const k = canonMetric(key);
  return [...IT, ...FLEET].find(m => m.key === k) || null;
};
exports.metricDef = metricDef;
const COMPARATORS_BY_TYPE = exports.COMPARATORS_BY_TYPE = {
  num: ['>', '>=', '<', '<='],
  status: ['==', '!='],
  event: []
};
const comparatorLabel = c => ({
  '==': '=',
  '!=': '≠'
})[c] || c;

// ── Penyaring metrik menurut tipe aset ─────────────────────────────────────
/** Metrik berlaku untuk tipe aset ini? Tanpa applies_to dianggap berlaku semua. */
exports.comparatorLabel = comparatorLabel;
const metricAppliesTo = (def, type) => !def?.applies_to || !type || def.applies_to.includes(type);

/**
 * Metrik yang masuk akal untuk gabungan tipe aset terpilih.
 * Tipe kosong = seluruh tipe, sehingga daftarnya utuh.
 */
exports.metricAppliesTo = metricAppliesTo;
function metricsForTypes(domain, types) {
  const list = ALERT_METRICS[domain] || [];
  if (!types || !types.length) return list;
  return list.filter(m => types.some(t => metricAppliesTo(m, t)));
}

/** Tipe aset dalam scope yang TIDAK didukung metrik ini. */
const unsupportedTypes = (def, types) => (types || []).filter(t => !metricAppliesTo(def, t));
exports.unsupportedTypes = unsupportedTypes;
});
