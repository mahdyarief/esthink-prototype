esp.define("lib/deviceProfiles.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.STATUSES = exports.PROTOCOLS_BY_DOMAIN = exports.METRICS_BY_ASSET_TYPE = exports.IT_METRICS = exports.DOMAINS = exports.DATATYPES = exports.ASSET_TYPES = void 0;
exports.addProfile = addProfile;
exports.bindingHint = void 0;
exports.channelFrom = channelFrom;
exports.genCode = exports.envSuggest = exports.domainLabel = exports.datatypeForUnit = exports.contractMetricsFor = exports.channelsFor = exports.channelMapped = void 0;
exports.getProfile = getProfile;
exports.isUsable = void 0;
exports.loadProfiles = loadProfiles;
exports.mappedCount = void 0;
exports.mappingStatus = mappingStatus;
exports.newId = exports.metricsFor = void 0;
exports.profilesForDomain = profilesForDomain;
exports.rawLabelFor = exports.protocolsFor = void 0;
exports.removeProfile = removeProfile;
exports.saveProfiles = saveProfiles;
exports.updateProfile = updateProfile;
exports.usableProfilesForDomain = usableProfilesForDomain;
exports.usableProfilesForType = usableProfilesForType;
// ============================================================================
// Device Profile Type — master shared lintas modul.
// Selaras dokumen ATMD (Asset Type & Metric Definition):
//   • Asset Type = KANONIK & brand-agnostic (Sheet 3). Brand/model tinggal di sini.
//   • Metric per asset type = kontrak baku (Sheet 4). HANYA metric ber-sumber IoT
//     yang dipetakan di device profile (Derived/Manual = dihitung backend).
//   • Alur editor: protokol → asset type → metric IoT muncul otomatis → petakan raw.
//   • Format mapping raw menyesuaikan protokol (Modbus register / MQTT·REST JSON path
//     / OPC-UA NodeId / Tracca AVL·GATT).
// Disimpan di localStorage per tenant.
// ============================================================================
const KEY = tid => `atlasone_devprofiles_v3_${tid ?? 'anon'}`;
const KEY_OLD = [tid => `atlasone_devprofiles_v2_${tid ?? 'anon'}`, tid => `atlasone_devprofiles_${tid ?? 'anon'}`];
const uid = () => globalThis.crypto?.randomUUID?.() || 'dp' + Math.random().toString(36).slice(2, 9);
const newId = exports.newId = uid;
const DOMAINS = exports.DOMAINS = [{
  key: 'it',
  label: 'IT Infrastructure'
}, {
  key: 'fleet',
  label: 'Fleet & Vehicle'
}, {
  key: 'mfg',
  label: 'Manufacturing'
}, {
  key: 'hc',
  label: 'Healthcare'
}, {
  key: 'bld',
  label: 'Building'
}];
const domainLabel = k => DOMAINS.find(d => d.key === k)?.label || k;

// Asset type KANONIK per domain (ATMD Sheet 3) — hanya tipe fisik/ber-telemetry
// (tipe logis spt IP Address/Trip/Ward tidak butuh device profile).
exports.domainLabel = domainLabel;
const ASSET_TYPES = exports.ASSET_TYPES = {
  // IT disamakan dengan pilihan Tipe di Asset Registry, supaya profil bisa
  // disaring persis menurut tipe aset yang dipilih saat menambah aset.
  // Application sengaja tidak ada: dipantau lewat endpoint HTTP, bukan SNMP,
  // jadi tidak memakai device profile.
  it: ['Router', 'Firewall', 'Switch', 'Server', 'AP'],
  fleet: ['Vehicle', 'Reefer Unit', 'Cargo Compartment'],
  mfg: ['Machine/Equipment', 'OT Tag/Signal', 'Energy Meter'],
  hc: ['Medical Equipment', 'Cold-chain Storage', 'Medical Gas System', 'Critical Power', 'HVAC/Utilities (RS)', 'Facility Asset (RS)'],
  bld: ['HVAC System', 'Lighting System', 'Elevator/Escalator', 'Fire & Life Safety', 'Access Control', 'Energy/Utility Meter', 'Electrical Power', 'Water/Plumbing', 'CCTV/Camera', 'IAQ Sensor', 'Space/Zone']
};

// Metric IoT per asset type (ATMD Sheet 4, difilter IoT-T/IoT-E). {m: metric, u: unit}.
// ── Kontrak metric IT (ESOPT_Canonical_Metrics_v2) ─────────────────────────
// Satu daftar untuk seluruh tipe IT; kolom `types` menentukan tipe mana yang
// memakainya. `oid` sudah terisi sehingga profil baru langsung siap — yang
// diisi manusia hanya penyimpangan per brand.
//   tbl  = tabel SNMP (kosong = scalar). Baris satu tabel di-walk bersama.
//   idx  = nilainya dari index baris, bukan dari OID (Telegraf index_as_tag).
//   tag  = dipakai sebagai label, bukan angka yang diukur.
const IT_METRICS = exports.IT_METRICS = [{
  m: "system_name",
  u: "string",
  tbl: "",
  oid: ".1.3.6.1.2.1.1.5.0",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "system_description",
  u: "string",
  tbl: "",
  oid: ".1.3.6.1.2.1.1.1.0",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "system_object_id",
  u: "OID",
  tbl: "",
  oid: ".1.3.6.1.2.1.1.2.0",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "system_uptime",
  u: "centiseconds",
  tbl: "",
  oid: ".1.3.6.1.2.1.1.3.0",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "lldp_local_chassis_id",
  u: "string",
  tbl: "",
  oid: ".1.0.8802.1.1.2.1.3.2.0",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP"]
}, {
  m: "interface_index",
  u: "integer",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.2.2.1.1",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "interface_name",
  u: "string",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.31.1.1.1.1",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "interface_alias",
  u: "string",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.31.1.1.1.18",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "interface_type",
  u: "enum",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.2.2.1.3",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "interface_admin_status",
  u: "enum",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.2.2.1.7",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "interface_status",
  u: "enum",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.2.2.1.8",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "interface_speed",
  u: "Mbps",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.31.1.1.1.15",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "interface_traffic_in",
  u: "bytes",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.31.1.1.1.6",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "interface_traffic_out",
  u: "bytes",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.31.1.1.1.10",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "interface_errors_in",
  u: "count",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.2.2.1.14",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "interface_discards_out",
  u: "count",
  tbl: "interface",
  oid: ".1.3.6.1.2.1.2.2.1.19",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "cpu_index",
  u: "integer",
  tbl: "cpu",
  oid: "",
  idx: true,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "cpu_util",
  u: "percent",
  tbl: "cpu",
  oid: ".1.3.6.1.2.1.25.3.3.1.2",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "storage_index",
  u: "integer",
  tbl: "storage",
  oid: ".1.3.6.1.2.1.25.2.3.1.1",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "storage_type",
  u: "OID",
  tbl: "storage",
  oid: ".1.3.6.1.2.1.25.2.3.1.2",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "storage_description",
  u: "string",
  tbl: "storage",
  oid: ".1.3.6.1.2.1.25.2.3.1.3",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "storage_allocation_units",
  u: "bytes",
  tbl: "storage",
  oid: ".1.3.6.1.2.1.25.2.3.1.4",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "storage_size",
  u: "units",
  tbl: "storage",
  oid: ".1.3.6.1.2.1.25.2.3.1.5",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "storage_used",
  u: "units",
  tbl: "storage",
  oid: ".1.3.6.1.2.1.25.2.3.1.6",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP", "Server"]
}, {
  m: "bgp_peer_address",
  u: "ip_address",
  tbl: "bgp",
  oid: ".1.3.6.1.2.1.15.3.1.7",
  idx: false,
  tag: true,
  types: ["Router", "Firewall"]
}, {
  m: "bgp_peer_remote_as",
  u: "integer",
  tbl: "bgp",
  oid: ".1.3.6.1.2.1.15.3.1.9",
  idx: false,
  tag: true,
  types: ["Router", "Firewall"]
}, {
  m: "bgp_peer_admin_status",
  u: "enum",
  tbl: "bgp",
  oid: ".1.3.6.1.2.1.15.3.1.3",
  idx: false,
  tag: true,
  types: ["Router", "Firewall"]
}, {
  m: "bgp_peer_state",
  u: "enum",
  tbl: "bgp",
  oid: ".1.3.6.1.2.1.15.3.1.2",
  idx: false,
  tag: false,
  types: ["Router", "Firewall"]
}, {
  m: "bgp_peer_established_time",
  u: "seconds",
  tbl: "bgp",
  oid: ".1.3.6.1.2.1.15.3.1.16",
  idx: false,
  tag: false,
  types: ["Router", "Firewall"]
}, {
  m: "arp_interface_index",
  u: "integer",
  tbl: "arp",
  oid: ".1.3.6.1.2.1.4.22.1.1",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall"]
}, {
  m: "arp_ip_address",
  u: "ip_address",
  tbl: "arp",
  oid: ".1.3.6.1.2.1.4.22.1.3",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall"]
}, {
  m: "arp_mac_address",
  u: "mac_address",
  tbl: "arp",
  oid: ".1.3.6.1.2.1.4.22.1.2",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall"]
}, {
  m: "arp_type",
  u: "enum",
  tbl: "arp",
  oid: ".1.3.6.1.2.1.4.22.1.4",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall"]
}, {
  m: "lldp_local_port_num",
  u: "integer",
  tbl: "lldp_local_port",
  oid: ".1.0.8802.1.1.2.1.3.7.1.1",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP"]
}, {
  m: "lldp_local_port_id",
  u: "string",
  tbl: "lldp_local_port",
  oid: ".1.0.8802.1.1.2.1.3.7.1.3",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP"]
}, {
  m: "lldp_local_port_subtype",
  u: "enum",
  tbl: "lldp_local_port",
  oid: ".1.0.8802.1.1.2.1.3.7.1.2",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP"]
}, {
  m: "lldp_remote_index",
  u: "string",
  tbl: "lldp_remote",
  oid: "",
  idx: true,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP"]
}, {
  m: "lldp_remote_chassis_id",
  u: "string",
  tbl: "lldp_remote",
  oid: ".1.0.8802.1.1.2.1.4.1.1.5",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP"]
}, {
  m: "lldp_remote_port_id",
  u: "string",
  tbl: "lldp_remote",
  oid: ".1.0.8802.1.1.2.1.4.1.1.7",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP"]
}, {
  m: "lldp_remote_port_desc",
  u: "string",
  tbl: "lldp_remote",
  oid: ".1.0.8802.1.1.2.1.4.1.1.8",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP"]
}, {
  m: "lldp_remote_sysname",
  u: "string",
  tbl: "lldp_remote",
  oid: ".1.0.8802.1.1.2.1.4.1.1.9",
  idx: false,
  tag: true,
  types: ["Router", "Switch", "Firewall", "AP"]
}, {
  m: "lldp_remote_chassis_subtype",
  u: "enum",
  tbl: "lldp_remote",
  oid: ".1.0.8802.1.1.2.1.4.1.1.4",
  idx: false,
  tag: false,
  types: ["Router", "Switch", "Firewall", "AP"]
}];
const itMetricsFor = type => IT_METRICS.filter(x => x.types.includes(type)).map(x => ({
  m: x.m,
  u: x.u,
  tbl: x.tbl,
  oid: x.oid,
  idx: x.idx,
  tag: x.tag
}));
/** Metric kontrak untuk satu tipe aset IT — dipakai saat menambah metric lagi. */
const contractMetricsFor = assetType => metricsFor(assetType);
exports.contractMetricsFor = contractMetricsFor;
const METRICS_BY_ASSET_TYPE = exports.METRICS_BY_ASSET_TYPE = {
  // Manufacturing
  'Machine/Equipment': [{
    m: 'state',
    u: 'enum'
  }, {
    m: 'vibrasi',
    u: 'mm/s'
  }, {
    m: 'suhu_bearing',
    u: '°C'
  }, {
    m: 'arus_motor',
    u: 'A'
  }, {
    m: 'production_count',
    u: 'pcs'
  }, {
    m: 'good_reject_count',
    u: 'pcs'
  }, {
    m: 'micro_stop',
    u: 'count'
  }, {
    m: 'andon_call',
    u: 'event'
  }],
  'OT Tag/Signal': [{
    m: 'nilai_proses_raw',
    u: 'var'
  }],
  'Energy Meter': [{
    m: 'daya_aktif',
    u: 'kW'
  }, {
    m: 'energi_kumulatif',
    u: 'kWh'
  }],
  'Energy Meter / Power Meter': [{
    m: 'daya_aktif',
    u: 'kW'
  }, {
    m: 'energi_kumulatif',
    u: 'kWh'
  }],
  // Healthcare
  'Medical Equipment': [{
    m: 'device_health_selftest',
    u: 'ok/err'
  }, {
    m: 'lokasi_rtls',
    u: 'zona'
  }],
  'Cold-chain Storage': [{
    m: 'suhu',
    u: '°C'
  }, {
    m: 'kelembapan',
    u: '%RH'
  }],
  'Medical Gas System': [{
    m: 'tekanan_gas',
    u: 'bar'
  }, {
    m: 'level_alarm',
    u: 'event'
  }],
  'Critical Power': [{
    m: 'status_catu',
    u: 'enum'
  }, {
    m: 'beban',
    u: '%/kW'
  }, {
    m: 'kapasitas_baterai',
    u: '%'
  }],
  'HVAC/Utilities (RS)': [{
    m: 'suhu_ruang',
    u: '°C'
  }, {
    m: 'tekanan_diferensial',
    u: 'Pa'
  }],
  'Facility Asset (RS)': [{
    m: 'parameter_operasi',
    u: 'var'
  }],
  // Building
  'HVAC System': [{
    m: 'suhu_ruang',
    u: '°C'
  }, {
    m: 'setpoint',
    u: '°C'
  }, {
    m: 'status_onoff_mode',
    u: 'enum'
  }],
  'Lighting System': [{
    m: 'status_pencahayaan',
    u: 'on/off'
  }, {
    m: 'energi_pencahayaan',
    u: 'kWh'
  }],
  'Elevator/Escalator': [{
    m: 'status_operasi',
    u: 'enum'
  }, {
    m: 'jumlah_trip',
    u: 'count'
  }, {
    m: 'fault_code',
    u: 'code'
  }],
  'Fire & Life Safety': [{
    m: 'status_alarm',
    u: 'event'
  }, {
    m: 'status_device_health',
    u: 'ok/fault'
  }],
  'Access Control': [{
    m: 'event_akses',
    u: 'event'
  }, {
    m: 'status_pintu',
    u: 'open/close'
  }],
  'Access Controller / Panel': [{
    m: 'event_akses',
    u: 'event'
  }, {
    m: 'status_pintu',
    u: 'open/close'
  }],
  'Energy/Utility Meter': [{
    m: 'daya_aktif',
    u: 'kW'
  }, {
    m: 'energi_kumulatif',
    u: 'kWh'
  }],
  'Water/Plumbing': [{
    m: 'flow_air',
    u: 'L/min'
  }, {
    m: 'level_tangki',
    u: '%'
  }, {
    m: 'deteksi_kebocoran',
    u: 'event'
  }, {
    m: 'tekanan',
    u: 'bar'
  }],
  'IAQ Sensor': [{
    m: 'co2',
    u: 'ppm'
  }, {
    m: 'pm25',
    u: 'µg/m³'
  }, {
    m: 'suhu',
    u: '°C'
  }, {
    m: 'kelembapan',
    u: '%RH'
  }, {
    m: 'voc',
    u: 'ppb'
  }],
  'Space/Zone': [{
    m: 'okupansi',
    u: 'orang'
  }],
  // Kelistrikan/genset/UPS dan CCTV diminta PRD FR-BLD-003 sebagai aset gedung.
  'Electrical Power': [{
    m: 'status_catu',
    u: 'enum'
  }, {
    m: 'beban',
    u: '%/kW'
  }, {
    m: 'kapasitas_baterai',
    u: '%'
  }],
  'CCTV/Camera': [{
    m: 'status_kamera',
    u: 'online/offline'
  }, {
    m: 'event_analitik',
    u: 'event'
  }],
  // IT — Router/Firewall/Switch/AP memakai kontrak perangkat jaringan yang sama.
  'Router': itMetricsFor('Router'),
  'Firewall': itMetricsFor('Firewall'),
  'Switch': itMetricsFor('Switch'),
  'AP': itMetricsFor('AP'),
  'Server': itMetricsFor('Server'),
  'Network Device': [{
    m: 'reachability',
    u: 'up/down'
  }, {
    m: 'cpu_util',
    u: '%'
  }, {
    m: 'mem_util',
    u: '%'
  }, {
    m: 'suhu',
    u: '°C'
  }, {
    m: 'uptime',
    u: 's'
  }, {
    m: 'syslog_event',
    u: 'event'
  }],
  'Server/Host': [{
    m: 'availability',
    u: 'up/down'
  }, {
    m: 'cpu_load',
    u: '%'
  }, {
    m: 'mem_usage',
    u: '%'
  }, {
    m: 'disk_usage',
    u: '%'
  }],
  'Interface/Port': [{
    m: 'status_link',
    u: 'up/down'
  }, {
    m: 'traffic_in',
    u: 'bps'
  }, {
    m: 'traffic_out',
    u: 'bps'
  }, {
    m: 'error_discard',
    u: 'count'
  }],
  'WAN Link/Circuit': [{
    m: 'latency',
    u: 'ms'
  }, {
    m: 'packet_loss',
    u: '%'
  }],
  'IP Address': [{
    m: 'status_aktual',
    u: 'up/down'
  }],
  // Fleet
  'Vehicle': [{
    m: 'gps_lat',
    u: '°'
  }, {
    m: 'gps_lng',
    u: '°'
  }, {
    m: 'kecepatan',
    u: 'km/j'
  }, {
    m: 'ignition',
    u: 'on/off'
  }, {
    m: 'odometer',
    u: 'km'
  }, {
    m: 'level_bbm',
    u: '%'
  }, {
    m: 'dtc',
    u: 'code'
  }, {
    m: 'harsh_event',
    u: 'count'
  }],
  'Reefer Unit': [{
    m: 'setpoint',
    u: '°C'
  }, {
    m: 'suhu_supply',
    u: '°C'
  }, {
    m: 'suhu_return',
    u: '°C'
  }, {
    m: 'mode',
    u: 'enum'
  }, {
    m: 'level_bbm',
    u: '%'
  }, {
    m: 'alarm',
    u: 'event'
  }],
  // pre_cooling sengaja TIDAK ada di sini: pre-cooling bukan kanal dari
  // perangkat melainkan hasil hitung dari riwayat suhu (FR-FL-027). Dulu
  // dipetakan ke alamat yang sama dengan suhu, jadi namanya menyesatkan.
  'Cargo Compartment': [{
    m: 'suhu',
    u: '°C'
  }, {
    m: 'kelembapan',
    u: '%RH'
  }, {
    m: 'sensor_health',
    u: '%'
  }],
  'Door/Seal Sensor': [{
    m: 'status_pintu',
    u: 'open/close'
  }, {
    m: 'status_segel',
    u: 'locked/broken'
  }]
};
const metricsFor = assetType => METRICS_BY_ASSET_TYPE[assetType] || [];

// Protokol MVP per modul — FINAL (keputusan tertulis; OPC-UA hanya MFG, BACnet post-MVP).
exports.metricsFor = metricsFor;
const PROTOCOLS_BY_DOMAIN = exports.PROTOCOLS_BY_DOMAIN = {
  mfg: ['Modbus TCP', 'Modbus RTU', 'OPC-UA', 'MQTT', 'REST API'],
  hc: ['Modbus TCP', 'Modbus RTU', 'MQTT', 'REST API'],
  bld: ['Modbus TCP', 'Modbus RTU', 'MQTT', 'REST API'],
  it: ['SNMP'],
  // Sensor BLE di kompartemen dibaca oleh tracker lalu ikut dikirim lewat
  // koneksi TCP tracker itu — jadi satu protokol cukup untuk seluruh Fleet.
  fleet: ['TCP']
};
const protocolsFor = domain => PROTOCOLS_BY_DOMAIN[domain] || PROTOCOLS_BY_DOMAIN.mfg;

// Label + placeholder kolom "sumber raw" menyesuaikan protokol.
exports.protocolsFor = protocolsFor;
const RAW_BY_PROTOCOL = {
  'Modbus TCP': {
    label: 'Register / Address',
    ph: 'reg 3054 · FC03'
  },
  'Modbus RTU': {
    label: 'Register / Address',
    ph: 'reg 40001 · FC03'
  },
  'OPC-UA': {
    label: 'NodeId',
    ph: 'ns=3;s=Run_State'
  },
  'MQTT': {
    label: 'JSON path',
    ph: '$.data.active_power'
  },
  'REST API': {
    label: 'JSON path',
    ph: '$.data.active_power'
  },
  'SNMP': {
    label: 'OID',
    ph: '.1.3.6.1.2.1.1.3'
  },
  'TCP': {
    label: 'AVL IO',
    ph: 'IO 16 / lat'
  },
  'TCP AVL (Tracca)': {
    label: 'AVL IO',
    ph: 'IO 16 / lat'
  },
  'BLE (Tracca)': {
    label: 'GATT char',
    ph: '0x2A19'
  }
};
const rawLabelFor = proto => RAW_BY_PROTOCOL[proto] || {
  label: 'Sumber raw',
  ph: ''
};

// Identitas & binding tipikal per protokol (auto-saran).
exports.rawLabelFor = rawLabelFor;
const BINDING_BY_PROTOCOL = {
  'Modbus TCP': 'Slave/Unit ID + IP:port',
  'Modbus RTU': 'Slave ID + serial port',
  'OPC-UA': 'Endpoint URL + NodeId root',
  'MQTT': 'Client ID + Topic',
  'REST API': 'Base URL + Device ID',
  'SNMP': 'IP + community / v3 user',
  'TCP AVL (Tracca)': 'IMEI → plat',
  'BLE (Tracca)': 'MAC → kompartemen/role'
};
const bindingHint = proto => BINDING_BY_PROTOCOL[proto] || '';
exports.bindingHint = bindingHint;
const STATUSES = exports.STATUSES = ['Aktif', 'Draft', 'Nonaktif'];
const DATATYPES = exports.DATATYPES = ['float32', 'int16', 'uint16', 'int32', 'uint32', 'bool', 'string'];

// envelopeKey = JSON key yang masuk ke REST API backend (default: segmen akhir metric).
const envSuggest = m => String(m).split('.').pop();
// Bangun baris channel dari kontrak metric asset type; pertahankan nilai yang sudah ada.
// 3 lapis: metric (nama kanonik backend) · envelopeKey (JSON key ke backend) · raw (di Telegraf untuk polling).
// Satuan kontrak → datatype Telegraf. Teks tetap teks; pencacah tetap bulat;
// hanya yang memang pecahan yang jadi float.
exports.envSuggest = envSuggest;
const DATATYPE_BY_UNIT = {
  string: 'string',
  OID: 'string',
  ip_address: 'string',
  mac_address: 'string',
  integer: 'int32',
  enum: 'int32',
  bytes: 'uint32',
  count: 'uint32',
  units: 'uint32',
  seconds: 'uint32',
  centiseconds: 'uint32',
  percent: 'float32',
  Mbps: 'float32'
};
const datatypeForUnit = u => DATATYPE_BY_UNIT[u] || 'float32';
exports.datatypeForUnit = datatypeForUnit;
const channelsFor = (assetType, existing = []) => metricsFor(assetType).map(mt => channelFrom(mt, existing.find(c => c.metric === mt.m)));

/** Satu baris channel dari satu metric kontrak; nilai yang sudah ada dipertahankan. */
exports.channelsFor = channelsFor;
function channelFrom(mt, prev) {
  return {
    metric: mt.m,
    unit: mt.u,
    // Tabel & penanda tag milik kontrak, bukan pilihan pengguna — Telegraf yang
    // memakainya (`index_as_tag`, `is_tag`), dan salah di sini merusak seri data.
    table: mt.tbl || '',
    index_as_tag: !!mt.idx,
    is_tag: !!mt.tag,
    envelopeKey: prev?.envelopeKey || envSuggest(mt.m),
    raw: prev?.raw || mt.oid || '',
    datatype: prev?.datatype || datatypeForUnit(mt.u),
    scale: prev?.scale ?? 1,
    offset: prev?.offset ?? 0
  };
}

// Auto-saran Device Profile ID: DP-<assetType>-<brand>.
const abbr = (s, n = 4) => String(s || '').replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').map(w => w[0]).join('').toUpperCase().slice(0, n) || 'XXX';
const genCode = (assetType, brand) => `DP-${abbr(assetType, 3)}-${abbr(brand, 4)}`;
exports.genCode = genCode;
function seed() {
  const p = (code, name, domain, assetType, protocol, filled) => ({
    id: uid(),
    code,
    name,
    domain,
    assetType,
    protocol,
    status: 'Aktif',
    version: 1,
    channels: channelsFor(assetType).map(c => ({
      ...c,
      raw: filled[c.metric] || c.raw
    }))
  });
  return [
  // IT — satu profil per tipe di Asset Registry (Application tidak memakai profil)
  p('DP-RTR-CSCO', 'Cisco ASR 1000', 'it', 'Router', 'SNMP', {}), p('DP-FW-FTNT', 'Fortinet FortiGate', 'it', 'Firewall', 'SNMP', {}), p('DP-SW-CSCO', 'Cisco Catalyst', 'it', 'Switch', 'SNMP', {}), p('DP-AP-ARBA', 'Aruba AP', 'it', 'AP', 'SNMP', {}), p('DP-SRV-GEN', 'Generic Server', 'it', 'Server', 'SNMP', {}),
  // Fleet — semua lewat TCP tracker; sensor BLE dibaca tracker sebagai IO
  p('DP-VEH-TLT-FMC150', 'Teltonika FMC150', 'fleet', 'Vehicle', 'TCP', {
    gps_lat: 'AVL lat',
    gps_lng: 'AVL lng',
    kecepatan: 'AVL speed',
    ignition: 'IO 239',
    odometer: 'IO 16',
    level_bbm: 'IO 48',
    dtc: 'IO 281',
    harsh_event: 'IO 253'
  }), p('DP-RFR-TK', 'Thermo King (via FMC650)', 'fleet', 'Reefer Unit', 'TCP', {
    setpoint: 'IO 10800',
    suhu_supply: 'IO 10801',
    suhu_return: 'IO 10802',
    mode: 'IO 10803',
    level_bbm: 'IO 10804',
    alarm: 'IO 10805'
  }), p('DP-CMP-BLE', 'BLE Cargo Sensor (via tracker)', 'fleet', 'Cargo Compartment', 'TCP', {
    suhu: 'IO 25 (BLE temp)',
    kelembapan: 'IO 86 (BLE hum)',
    sensor_health: 'IO 29 (BLE batt)'
  }),
  // Manufacturing
  p('DP-ME-SIEM', 'Siemens S7-1500', 'mfg', 'Machine/Equipment', 'OPC-UA', {
    state: 'ns=3;s=Run_State',
    vibrasi: 'ns=3;s=Vibration_RMS',
    suhu_bearing: 'ns=3;s=Temp_Bearing',
    arus_motor: 'ns=3;s=Motor_Current',
    production_count: 'ns=3;s=Part_Count'
  }), p('DP-EM-SCHN-PM8000', 'Schneider PM8000', 'mfg', 'Energy Meter', 'Modbus TCP', {
    daya_aktif: 'reg 3054 · FC03',
    energi_kumulatif: 'reg 3204 · FC03'
  }),
  // Healthcare
  p('DP-ME-PHIL', 'Philips IntelliVue', 'hc', 'Medical Equipment', 'REST API', {
    device_health_selftest: '$.device.status'
  }), p('DP-CS-GEN', 'Cold Storage Logger', 'hc', 'Cold-chain Storage', 'Modbus TCP', {
    suhu: 'reg 40001 · FC04',
    kelembapan: 'reg 40002 · FC04'
  }), p('DP-MG-GEN', 'Medical Gas Manifold', 'hc', 'Medical Gas System', 'Modbus TCP', {
    tekanan_gas: 'reg 40010 · FC03',
    level_alarm: 'reg 10005 · FC02'
  }),
  // Building
  p('DP-HV-GEN', 'AHU Controller', 'bld', 'HVAC System', 'Modbus TCP', {
    suhu_ruang: 'reg 40001 · FC03',
    setpoint: 'reg 40002 · FC03',
    status_onoff_mode: 'reg 10001 · FC02'
  }), p('DP-EM-SCHN-PM5560', 'Schneider PM5560', 'bld', 'Energy/Utility Meter', 'Modbus TCP', {
    daya_aktif: 'reg 3054 · FC03',
    energi_kumulatif: 'reg 3204 · FC03'
  }), p('DP-EM-SIEM-PAC', 'Siemens SENTRON PAC', 'bld', 'Energy/Utility Meter', 'Modbus TCP', {
    daya_aktif: 'reg 0x001A · FC03'
  })];
}

// Tipe & protokol lama → yang berlaku sekarang. Profil buatan pengguna tidak
// dibuang; yang tipenya berubah akan tampil "belum dipetakan" bila metric-nya
// tidak lagi cocok, sehingga ketahuan dan bisa dilengkapi.
const TYPE_MIGRATE = {
  'Network Device': 'Switch',
  'Server/Host': 'Server',
  'Interface/Port': 'Switch',
  'WAN Link/Circuit': 'Router',
  'IP Address': 'Switch',
  'Door/Seal Sensor': 'Cargo Compartment'
};
function migrate(p) {
  const assetType = TYPE_MIGRATE[p.assetType] || p.assetType;
  const protocol = p.domain === 'it' ? 'SNMP' : p.domain === 'fleet' ? 'TCP' : p.protocol;
  // Profil IT dibangun ulang dari kontrak metric yang baru; sumber raw yang
  // sudah diisi pengguna tetap dipakai untuk metric dengan nama yang sama.
  if (p.domain === 'it') return {
    ...p,
    assetType,
    protocol,
    channels: channelsFor(assetType, p.channels || [])
  };
  if (assetType === p.assetType && protocol === p.protocol) return p;
  return {
    ...p,
    assetType,
    protocol,
    channels: channelsFor(assetType, p.channels || [])
  };
}
function loadProfiles(tid) {
  try {
    const raw = localStorage.getItem(KEY(tid));
    if (raw) {
      const a = JSON.parse(raw);
      if (Array.isArray(a)) return a;
    }
  } catch {}
  // Belum ada data versi ini: bawa profil versi sebelumnya (bila ada) lalu
  // lengkapi dengan seed yang kodenya belum ada.
  let old = [];
  for (const k of KEY_OLD) {
    try {
      const a = JSON.parse(localStorage.getItem(k(tid)) || 'null');
      if (Array.isArray(a) && a.length) {
        old = a.map(migrate);
        break;
      }
    } catch {}
  }
  const have = new Set(old.map(p => p.code));
  const s = [...old, ...seed().filter(p => !have.has(p.code))];
  saveProfiles(tid, s);
  return s;
}
function saveProfiles(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addProfile(tid, p) {
  const next = [...loadProfiles(tid), {
    id: uid(),
    version: 1,
    status: 'Aktif',
    ...p
  }];
  saveProfiles(tid, next);
  return next;
}
function updateProfile(tid, id, patch) {
  const next = loadProfiles(tid).map(p => p.id === id ? {
    ...p,
    ...patch
  } : p);
  saveProfiles(tid, next);
  return next;
}
function removeProfile(tid, id) {
  const next = loadProfiles(tid).filter(p => p.id !== id);
  saveProfiles(tid, next);
  return next;
}
function profilesForDomain(tid, domain) {
  return loadProfiles(tid).filter(p => p.domain === domain);
}
/** Untuk dropdown di registry aset — hanya profil yang benar-benar siap dipakai. */
function usableProfilesForDomain(tid, domain) {
  return profilesForDomain(tid, domain).filter(isUsable);
}
/** Dropdown Device Profile di form aset: hanya yang cocok dengan tipe aset terpilih. */
function usableProfilesForType(tid, domain, assetType) {
  return usableProfilesForDomain(tid, domain).filter(p => p.assetType === assetType);
}
function getProfile(tid, id) {
  return loadProfiles(tid).find(p => p.id === id) || null;
}
// Metric yang nilainya diambil dari index baris (Telegraf index_as_tag) memang
// tidak punya OID — tidak ada yang perlu dipetakan, jadi ia tidak boleh dihitung
// sebagai pemetaan yang bolong.
const channelMapped = c => !!c.index_as_tag || !!(c.raw && String(c.raw).trim());
exports.channelMapped = channelMapped;
const mappedCount = p => (p.channels || []).filter(channelMapped).length;

/**
 * Pemetaan lengkap = setiap metric kontrak sudah punya sumber raw.
 *
 * Metric tanpa sumber raw berarti Telegraf tidak tahu harus menarik dari mana —
 * nilainya akan selamanya kosong. Yang berbahaya bukan grafiknya yang kosong,
 * melainkan Alert Rule pada metric itu yang tidak akan pernah menyala: aturannya
 * tersimpan rapi dan terlihat aktif, tetapi diam karena datanya tidak pernah
 * masuk. Diam yang menyerupai aman.
 */
exports.mappedCount = mappedCount;
function mappingStatus(p) {
  const total = (p.channels || []).length;
  const mapped = mappedCount(p);
  const missing = (p.channels || []).filter(c => !channelMapped(c)).map(c => c.metric);
  return {
    mapped,
    total,
    missing,
    complete: total > 0 && mapped === total
  };
}

/** Profil yang boleh dipasang ke aset: berstatus Aktif DAN pemetaannya lengkap. */
const isUsable = p => p.status === 'Aktif' && mappingStatus(p).complete;
exports.isUsable = isUsable;
});
