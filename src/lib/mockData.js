esp.define("lib/mockData.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.buildStore = buildStore;
// ============================================================================
// Dummy data for local preview (VITE_USE_MOCK=1). Everything is scoped to one
// tenant ('t1' = PT Lintas Tol Tbk). Illustrative values — not real.
// buildStore() returns { tableName: rows[] } consumed by mockClient.js.
// ============================================================================
const T = 't1';
const withT = arr => arr.map((r, i) => ({
  id: r.id || `${r.code || 'row'}_${i}`,
  tenant_id: T,
  ...r
}));

// ── Assets (CMDB) ───────────────────────────────────────────────────────────
const ASSETS = withT([{
  code: 'AST-001',
  name: 'JKT-CORE-01',
  type: 'Router',
  vendor: 'Cisco',
  model: 'ASR 1001-X',
  ip: '10.0.0.1',
  site: 'Jakarta Pusat',
  group: 'Core Network',
  status: 'active',
  lifecycle: 'production',
  util: 34,
  seen: '1m ago',
  serial_number: 'FXS1934A1',
  purchase_date: '2022-03-10',
  warranty_end: '2027-03-10',
  purchase_price_idr: 420000000,
  useful_life_months: 60,
  depreciation_method: 'Garis Lurus',
  maintenance_contract_idr: 38000000,
  replacement_cost_idr: 450000000,
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-002',
  name: 'FW-JKT-01',
  type: 'Firewall',
  vendor: 'Fortinet',
  model: 'FG-600E',
  ip: '10.1.0.1',
  site: 'Jakarta Pusat',
  group: 'Core Network',
  status: 'active',
  lifecycle: 'production',
  util: 28,
  seen: '1m ago',
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-003',
  name: 'FW-JKT-02',
  type: 'Firewall',
  vendor: 'Fortinet',
  model: 'FG-600E',
  ip: '10.1.0.2',
  site: 'Jakarta Pusat',
  group: 'Core Network',
  status: 'saturated',
  lifecycle: 'production',
  util: 97,
  seen: '30s ago'
}, {
  code: 'AST-004',
  name: 'DSW-JKT-01',
  type: 'Switch',
  vendor: 'Cisco',
  model: 'Cat 9300',
  ip: '10.2.0.1',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 12,
  seen: '1m ago',
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-005',
  name: 'DSW-JKT-02',
  type: 'Switch',
  vendor: 'Huawei',
  model: 'S6730',
  ip: '10.2.0.2',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 18,
  seen: '1m ago'
}, {
  code: 'AST-006',
  name: 'DSW-JKT-03',
  type: 'Switch',
  vendor: 'Cisco',
  model: 'Cat 9300',
  ip: '10.2.0.3',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'down',
  lifecycle: 'production',
  util: 0,
  seen: '1j ago'
}, {
  code: 'AST-007',
  name: 'ASW-JKT-01',
  type: 'Switch',
  vendor: 'Cisco',
  model: 'Cat 2960',
  ip: '10.3.0.1',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 8,
  seen: '1m ago'
}, {
  code: 'AST-008',
  name: 'ASW-JKT-02',
  type: 'Switch',
  vendor: 'MikroTik',
  model: 'CRS326',
  ip: '10.3.0.2',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 11,
  seen: '1m ago'
}, {
  code: 'AST-009',
  name: 'RTR-SBY-01',
  type: 'Router',
  vendor: 'Huawei',
  model: 'NE40E',
  ip: '10.10.0.1',
  site: 'Surabaya',
  group: 'Core Network',
  status: 'active',
  lifecycle: 'production',
  util: 41,
  seen: '2m ago',
  monitor_template: 'Router',
  monitor_agent: 'SNMP',
  snmp_version: 'v3',
  snmp_user: 'nms-monitor',
  snmp_seclevel: 'authPriv',
  snmp_auth_proto: 'SHA',
  snmp_priv_proto: 'AES'
}, {
  code: 'AST-010',
  name: 'DSW-SBY-03',
  type: 'Switch',
  vendor: 'Cisco',
  model: 'Cat 9300',
  ip: '10.10.2.3',
  site: 'Surabaya',
  group: 'Edge Network',
  status: 'down',
  lifecycle: 'production',
  util: 0,
  seen: '1j ago'
}, {
  code: 'AST-011',
  name: 'SRV-JKT-APP-01',
  type: 'Server',
  srv_role: 'App Server',
  virt: 'Physical',
  os: 'Ubuntu 22.04 LTS',
  vendor: 'Dell',
  model: 'PowerEdge R750',
  ip: '10.4.0.10',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 62,
  seen: '30s ago',
  serial_number: 'DLL-R750-7KJ2Q1',
  hostname: 'srv-jkt-app-01',
  tags: ['server', 'jakarta', 'production'],
  warranty_start: '2023-06-01',
  warranty_end: '2026-06-01',
  purchase_price_idr: 280000000,
  useful_life_months: 48,
  purchase_date: '2023-06-01',
  depreciation_method: 'Garis Lurus',
  maintenance_contract_idr: 22000000,
  replacement_cost_idr: 300000000,
  snmp_version: 'v3',
  snmp_user: 'srv-monitor',
  snmp_seclevel: 'authPriv',
  snmp_auth_proto: 'SHA',
  snmp_priv_proto: 'AES',
  monitor_agent: 'Agent'
}, {
  code: 'AST-012',
  name: 'SRV-JKT-APP-02',
  type: 'Server',
  srv_role: 'App Server',
  virt: 'Physical',
  os: 'RHEL 8',
  vendor: 'HP',
  model: 'ProLiant DL380',
  ip: '10.4.0.11',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'underutil',
  lifecycle: 'eol',
  util: 3,
  seen: '5m ago',
  serial_number: 'HPE-DL380-3MX8P4',
  hostname: 'srv-jkt-app-02',
  tags: ['server', 'jakarta', 'eol'],
  warranty_start: '2021-02-15',
  warranty_end: '2024-02-15',
  purchase_price_idr: 250000000,
  useful_life_months: 48,
  purchase_date: '2021-02-15',
  depreciation_method: 'Garis Lurus',
  maintenance_contract_idr: 20000000,
  replacement_cost_idr: 280000000,
  idle_since: '2026-03-01',
  snmp_version: 'v3',
  snmp_user: 'srv-monitor',
  snmp_seclevel: 'authPriv',
  snmp_auth_proto: 'SHA',
  snmp_priv_proto: 'AES',
  monitor_agent: 'Agent'
}, {
  code: 'AST-013',
  name: 'AP-BDG-F2-01',
  type: 'AP',
  vendor: 'Aruba',
  model: 'AP-535',
  ip: '10.20.5.1',
  site: 'Bandung',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 22,
  seen: '3m ago'
},
// Perangkat inti site Bandung — dipakai Network Topology sebagai contoh
// site yang punya root parent sendiri.
{
  code: 'AST-019',
  name: 'RTR-BDG-01',
  type: 'Router',
  vendor: 'Cisco',
  model: 'ISR 4451-X',
  ip: '10.40.0.1',
  site: 'Bandung',
  group: 'Core Network',
  status: 'active',
  lifecycle: 'production',
  util: 37,
  seen: '1m ago',
  serial_number: 'FXS2140B7',
  purchase_date: '2023-04-18',
  warranty_end: '2028-04-18',
  purchase_price_idr: 310000000,
  useful_life_months: 60,
  depreciation_method: 'Garis Lurus',
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-020',
  name: 'FW-BDG-01',
  type: 'Firewall',
  vendor: 'Fortinet',
  model: 'FG-200F',
  ip: '10.41.0.1',
  site: 'Bandung',
  group: 'Core Network',
  status: 'active',
  lifecycle: 'production',
  util: 51,
  seen: '1m ago',
  serial_number: 'FGT200F-9K2',
  purchase_date: '2023-04-18',
  warranty_end: '2028-04-18',
  purchase_price_idr: 185000000,
  useful_life_months: 60,
  depreciation_method: 'Garis Lurus',
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-021',
  name: 'DSW-BDG-01',
  type: 'Switch',
  vendor: 'Cisco',
  model: 'C9300-24P',
  ip: '10.42.0.1',
  site: 'Bandung',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 16,
  seen: '1m ago',
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-022',
  name: 'DSW-BDG-02',
  type: 'Switch',
  vendor: 'Cisco',
  model: 'C9300-24P',
  ip: '10.42.0.2',
  site: 'Bandung',
  group: 'Edge Network',
  status: 'saturated',
  lifecycle: 'production',
  util: 84,
  seen: '30s ago',
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-023',
  name: 'UPS-BDG-01',
  type: 'UPS',
  vendor: 'APC',
  model: 'Smart-UPS 5kVA',
  ip: '10.40.9.9',
  site: 'Bandung',
  group: 'Core Network',
  status: 'active',
  lifecycle: 'production',
  util: null,
  seen: '2m ago'
},
// Perangkat inti site Cikarang — site keempat di Network Topology. Site ini
// sudah ada di Site Master (ST-004) dan sudah disebut tiket INC-008, tapi
// sebelumnya belum punya satu pun aset, jadi petanya kosong.
{
  code: 'AST-024',
  name: 'RTR-CKR-01',
  type: 'Router',
  vendor: 'Cisco',
  model: 'ISR 4451-X',
  ip: '10.50.0.1',
  site: 'Cikarang',
  group: 'Core Network',
  status: 'active',
  lifecycle: 'production',
  util: 46,
  seen: '1m ago',
  serial_number: 'FXS2287C3',
  purchase_date: '2023-09-12',
  warranty_end: '2028-09-12',
  purchase_price_idr: 305000000,
  useful_life_months: 60,
  depreciation_method: 'Garis Lurus',
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-025',
  name: 'FW-CKR-01',
  type: 'Firewall',
  vendor: 'Fortinet',
  model: 'FG-200F',
  ip: '10.51.0.1',
  site: 'Cikarang',
  group: 'Core Network',
  status: 'active',
  lifecycle: 'production',
  util: 58,
  seen: '1m ago',
  serial_number: 'FGT200F-4C8',
  purchase_date: '2023-09-12',
  warranty_end: '2028-09-12',
  purchase_price_idr: 185000000,
  useful_life_months: 60,
  depreciation_method: 'Garis Lurus',
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-026',
  name: 'DSW-CKR-01',
  type: 'Switch',
  vendor: 'Cisco',
  model: 'C9300-24P',
  ip: '10.52.0.1',
  site: 'Cikarang',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 21,
  seen: '1m ago',
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-027',
  name: 'DSW-CKR-02',
  type: 'Switch',
  vendor: 'Cisco',
  model: 'C9300-24P',
  ip: '10.52.0.2',
  site: 'Cikarang',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 29,
  seen: '1m ago',
  snmp_community: 'jm-ro-2026',
  snmp_version: 'v2c',
  monitor_agent: 'SNMP'
}, {
  code: 'AST-028',
  name: 'AP-CKR-P1-01',
  type: 'AP',
  vendor: 'Ubiquiti',
  model: 'U6-Pro',
  ip: '10.53.0.11',
  site: 'Cikarang',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 17,
  seen: '2m ago'
}, {
  code: 'AST-029',
  name: 'UPS-CKR-01',
  type: 'UPS',
  vendor: 'APC',
  model: 'Smart-UPS 5kVA',
  ip: '10.50.9.9',
  site: 'Cikarang',
  group: 'Core Network',
  status: 'active',
  lifecycle: 'production',
  util: null,
  seen: '2m ago'
}, {
  code: 'AST-014',
  name: 'UPS-JKT-DC1',
  type: 'UPS',
  vendor: 'APC',
  model: 'Smart-UPS',
  ip: '10.0.9.9',
  site: 'Jakarta Pusat',
  group: 'Core Network',
  status: 'active',
  lifecycle: 'production',
  util: 55,
  seen: '1m ago'
},
// Server kedua di site lain + tiga aplikasi, supaya halaman Servers & Apps —
// yang kini membaca Asset Registry — punya contoh lintas site dan per endpoint.
{
  code: 'AST-015',
  name: 'SRV-SBY-01',
  type: 'Server',
  vendor: 'Dell',
  model: 'PowerEdge R650',
  ip: '10.10.4.10',
  site: 'Surabaya',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: 47,
  seen: '1m ago',
  os: 'Ubuntu 22.04 LTS',
  hostname: 'srv-sby-01',
  srv_role: 'DB Server',
  virt: 'Physical',
  serial_number: 'DLL-R650-9QW4T7',
  tags: ['server', 'surabaya', 'database'],
  purchase_price_idr: 310000000,
  purchase_date: '2024-02-20',
  depreciation_method: 'Garis Lurus',
  maintenance_contract_idr: 26000000,
  replacement_cost_idr: 330000000,
  warranty_start: '2024-02-20',
  warranty_end: '2027-02-20',
  snmp_version: 'v3',
  snmp_user: 'srv-monitor',
  snmp_seclevel: 'authPriv',
  snmp_auth_proto: 'SHA-256',
  snmp_priv_proto: 'AES-256',
  monitor_agent: 'SNMP',
  protocol: 'SNMP'
}, {
  code: 'AST-016',
  name: 'Portal Pelanggan',
  type: 'Application',
  vendor: '',
  model: '',
  ip: '',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: null,
  seen: '30s ago',
  app_subtype: 'Web',
  app_server: 'SRV-JKT-APP-01',
  app_runtime: 'Node.js 20',
  monitor_agent: 'Endpoint',
  protocol: 'HTTP',
  tags: ['aplikasi', 'publik', 'dikapitalisasi'],
  purchase_date: '2024-08-01',
  purchase_price_idr: 850000000,
  depreciation_method: 'Garis Lurus',
  maintenance_contract_idr: 120000000,
  app_endpoints: [{
    kind: 'web',
    url: 'https://portal.lintastol.test/health',
    method: 'GET',
    expect_status: '200',
    contains: '"status":"ok"',
    timeout: '5',
    follow_redirects: false,
    headers: '',
    auth_token: ''
  }, {
    kind: 'web',
    url: 'https://portal.lintastol.test/api/v1/tol/tarif',
    method: 'GET',
    expect_status: '200',
    contains: '',
    timeout: '8',
    follow_redirects: true,
    headers: 'X-Api-Key: <disimpan>\nAccept: application/json',
    auth_token: 'tok'
  }],
  app_metrics: {
    on: true,
    url: 'https://portal.lintastol.test/metrics',
    auth: 'Bearer token',
    has_secret: true,
    user: null,
    counter: 'http_requests_total',
    label: 'status'
  }
}, {
  code: 'AST-017',
  name: 'Billing API',
  type: 'Application',
  vendor: '',
  model: '',
  ip: '',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: null,
  seen: '30s ago',
  app_subtype: 'Web',
  app_server: 'SRV-JKT-APP-02',
  app_runtime: 'Java 21',
  monitor_agent: 'Endpoint',
  protocol: 'HTTP',
  tags: ['aplikasi', 'internal', 'lisensi'],
  purchase_date: '2025-01-15',
  purchase_price_idr: 450000000,
  depreciation_method: 'Garis Lurus',
  maintenance_contract_idr: 75000000,
  app_endpoints: [{
    kind: 'web',
    url: 'https://billing.internal/actuator/health',
    method: 'GET',
    expect_status: '200',
    contains: 'UP',
    timeout: '5',
    follow_redirects: false,
    headers: '',
    auth_token: ''
  }],
  app_metrics: {
    on: false
  }
}, {
  code: 'AST-018',
  name: 'DB Billing',
  type: 'Application',
  vendor: '',
  model: '',
  ip: '',
  site: 'Surabaya',
  group: 'Edge Network',
  status: 'active',
  lifecycle: 'production',
  util: null,
  seen: '1m ago',
  app_subtype: 'Database',
  app_server: 'SRV-SBY-01',
  app_runtime: 'PostgreSQL 16',
  monitor_agent: 'Endpoint',
  protocol: 'TCP',
  tags: ['database', 'surabaya', 'open-source'],
  maintenance_contract_idr: 60000000,
  app_endpoints: [{
    kind: 'db',
    protocol: 'TCP',
    host: 'db-billing.sby.internal',
    port: '5432',
    timeout: '3'
  }]
}]);
const ASSET_FIN = withT([{
  asset_code: 'AST-003',
  asset_name: 'FW-JKT-02',
  monthly_cost: 9500000,
  book_value: 120000000,
  idle_since: null
}, {
  asset_code: 'AST-006',
  asset_name: 'DSW-JKT-03',
  monthly_cost: 4200000,
  book_value: 60000000,
  idle_since: null
}, {
  asset_code: 'AST-012',
  asset_name: 'SRV-JKT-APP-02',
  monthly_cost: 8300000,
  book_value: 95000000,
  idle_since: '2026-03-01'
}, {
  asset_code: 'AST-010',
  asset_name: 'DSW-SBY-03',
  monthly_cost: 3800000,
  book_value: 52000000,
  idle_since: '2026-02-10'
}, {
  asset_code: 'AST-001',
  asset_name: 'JKT-CORE-01',
  monthly_cost: 12500000,
  book_value: 310000000,
  idle_since: null
}, {
  asset_code: 'AST-011',
  asset_name: 'SRV-JKT-APP-01',
  monthly_cost: 7600000,
  book_value: 180000000,
  idle_since: null
}, {
  asset_code: 'AST-002',
  asset_name: 'FW-JKT-01',
  monthly_cost: 6100000,
  book_value: 140000000,
  idle_since: null
},
// Data Biaya Kendaraan (tab Fleet). Nilai Buku TIDAK disimpan — dihitung dari
// Fleet Registry (harga, tahun beli, umur ekonomis) dan Nilai Residu di bawah.
{
  module: 'FLEET',
  asset_code: 'VH-001',
  asset_name: 'B 9012 JMT · Hino Ranger',
  monthly_cost: 6500000,
  consumption_std_l_100km: 9,
  residual_value_idr: 65000000,
  criticality: 'normal',
  idle_since: null
}, {
  module: 'FLEET',
  asset_code: 'VH-002',
  asset_name: 'B 3344 JMT · Mitsubishi Triton',
  monthly_cost: 4200000,
  consumption_std_l_100km: 10,
  residual_value_idr: 0,
  criticality: 'normal',
  idle_since: null
}, {
  module: 'FLEET',
  asset_code: 'VH-003',
  asset_name: 'D 5566 JMT · Toyota HiAce',
  monthly_cost: 5000000,
  consumption_std_l_100km: 8.5,
  residual_value_idr: 0,
  criticality: 'normal',
  idle_since: null
}, {
  module: 'FLEET',
  asset_code: 'VH-004',
  asset_name: 'L 7788 JMT · Isuzu Giga',
  monthly_cost: 9000000,
  consumption_std_l_100km: 12,
  residual_value_idr: 90000000,
  criticality: 'normal',
  idle_since: null
}]);

// Kejadian downtime = sumber Qualified Downtime untuk kontrak SLA sekaligus
// Dampak Downtime di dashboard. `asset_code` menghubungkannya ke Asset Registry;
// tanpa itu gangguan tidak bisa dibebankan ke kontrak mana pun. `planned`
// menandai downtime terencana, yang menurut PRD TIDAK mengurangi availability.
const DOWNTIME = withT([{
  month: '2026-05',
  asset_code: 'AST-001',
  criticality: 'critical',
  hours: 6.3,
  planned: false,
  cause: 'Core switch down'
}, {
  month: '2026-05',
  asset_code: 'AST-002',
  criticality: 'high',
  hours: 3.75,
  planned: false,
  cause: 'Firewall failover'
}, {
  month: '2026-05',
  asset_code: 'AST-004',
  criticality: 'normal',
  hours: 1.2,
  planned: false,
  cause: 'Link flap'
},
// Salinan alert ALT-009 (maintenance terjadwal). alert_code membuat baris ini
// dibuang saat digabung dengan alert, supaya tidak terhitung dua kali.
{
  month: '2026-05',
  asset_code: 'AST-001',
  criticality: 'critical',
  hours: 4.0,
  planned: true,
  cause: 'Maintenance window firmware',
  alert_code: 'ALT-009'
}, {
  month: '2026-04',
  asset_code: 'AST-001',
  criticality: 'critical',
  hours: 4.1,
  planned: false,
  cause: 'Power trip'
}, {
  month: '2026-03',
  asset_code: 'AST-002',
  criticality: 'high',
  hours: 2.5,
  planned: false,
  cause: 'Config rollback'
}, {
  month: '2026-02',
  asset_code: 'AST-004',
  criticality: 'normal',
  hours: 1.0,
  planned: false,
  cause: 'Port error'
}, {
  month: '2026-01',
  asset_code: 'AST-002',
  criticality: 'high',
  hours: 3.2,
  planned: false,
  cause: 'Uplink putus'
}]);

// Tiga kontrak dipetakan ke aset + periode Mei 2026, sehingga capaiannya
// DIHITUNG dari alert & downtime (FIN-L1-IT-01). Periode dikecualikan diambil
// dari Maintenance Window (MW-004 untuk AST-001), bukan diketik di kontrak. "Data Center Power" sengaja
// dibiarkan tanpa aset untuk memperlihatkan status "belum siap dihitung" —
// angkanya masih memakai kolom lama actual_pct/projected_pct.
// penalty_factor_idr = denda per 1% di bawah target (= per 0,1% × 10).
const SLA = withT([{
  service: 'Core Network Availability',
  module: 'it',
  scope_type: 'device',
  scope_ref: 'AST-001',
  period_start: '2026-05-01',
  period_end: '2026-05-31',
  target_pct: 99.9,
  actual_pct: 99.7,
  projected_pct: 99.6,
  penalty_per_tenth_idr: 12000000,
  penalty_factor_idr: 120000000,
  penalty_cap_idr: 120000000
}, {
  service: 'WAN Link Jakarta–Surabaya',
  module: 'it',
  scope_type: 'device',
  scope_ref: 'AST-009',
  period_start: '2026-05-01',
  period_end: '2026-05-31',
  maintenance_hours: 0,
  target_pct: 99.5,
  actual_pct: 99.5,
  projected_pct: 99.4,
  penalty_per_tenth_idr: 8000000,
  penalty_factor_idr: 80000000,
  penalty_cap_idr: 80000000
}, {
  service: 'Data Center Power',
  module: 'it',
  scope_type: 'device',
  scope_ref: null,
  target_pct: 99.99,
  actual_pct: 99.98,
  projected_pct: 99.98,
  penalty_per_tenth_idr: 20000000,
  penalty_cap_idr: 200000000
}, {
  service: 'Application SLA (APP-01)',
  module: 'it',
  scope_type: 'device',
  scope_ref: 'AST-011',
  period_start: '2026-05-01',
  period_end: '2026-05-31',
  maintenance_hours: 0,
  target_pct: 99.0,
  actual_pct: 99.3,
  projected_pct: 99.2,
  penalty_per_tenth_idr: 5000000,
  penalty_factor_idr: 50000000,
  penalty_cap_idr: 50000000
}]);

// ── Vehicles / Drivers ──────────────────────────────────────────────────────
const VEHICLES = [{
  id: 'veh-1',
  imei: '860123045678901',
  code: 'VH-001',
  purchase_price_idr: 650000000,
  purchase_year: 2021,
  economic_life_years: 8,
  plate: 'B 9012 JMT',
  type: 'Reefer Unit',
  body_type: 'Truk',
  brand: 'Hino',
  model: 'Ranger',
  driver: 'Budi Santoso',
  site: 'Jakarta Pusat',
  status: 'moving',
  fuel: 78,
  mileage: 142300,
  engine_status: 'OK',
  last_service: '2026-04-10',
  next_service: '2026-07-10'
}, {
  id: 'veh-2',
  imei: '860123045678902',
  code: 'VH-002',
  purchase_price_idr: 420000000,
  purchase_year: 2022,
  economic_life_years: 8,
  plate: 'B 3344 JMT',
  type: 'Vehicle',
  body_type: 'Pickup',
  brand: 'Mitsubishi',
  model: 'Triton',
  driver: 'Andi Pratama',
  site: 'Jakarta Pusat',
  status: 'moving',
  fuel: 54,
  mileage: 98120,
  engine_status: 'OK',
  last_service: '2026-03-22',
  next_service: '2026-06-22'
}, {
  id: 'veh-3',
  imei: '860123045678903',
  code: 'VH-003',
  purchase_price_idr: 560000000,
  purchase_year: 2020,
  economic_life_years: 8,
  plate: 'D 5566 JMT',
  type: 'Reefer Unit',
  body_type: 'Van',
  brand: 'Toyota',
  model: 'HiAce',
  driver: 'Rina Wijaya',
  site: 'Bandung',
  status: 'idle',
  fuel: 31,
  mileage: 75600,
  engine_status: 'WARN',
  last_service: '2026-02-15',
  next_service: '2026-05-15'
}, {
  id: 'veh-4',
  imei: '860123045678904',
  code: 'VH-004',
  purchase_price_idr: 900000000,
  purchase_year: 2019,
  economic_life_years: 10,
  plate: 'L 7788 JMT',
  type: 'Reefer Unit',
  body_type: 'Truk',
  brand: 'Isuzu',
  model: 'Giga',
  driver: 'Slamet Riyadi',
  site: 'Surabaya',
  status: 'moving',
  fuel: 66,
  mileage: 203400,
  engine_status: 'OK',
  last_service: '2026-04-01',
  next_service: '2026-07-01'
}, {
  id: 'veh-5',
  imei: '860123045678905',
  code: 'VH-005',
  purchase_price_idr: 240000000,
  purchase_year: 2023,
  economic_life_years: 8,
  plate: 'B 1122 JMT',
  type: 'Vehicle',
  body_type: 'Mobil',
  brand: 'Toyota',
  model: 'Avanza',
  driver: 'Dewi Lestari',
  site: 'Jakarta Pusat',
  status: 'offline',
  fuel: 12,
  mileage: 44210,
  engine_status: 'DTC',
  last_service: '2025-12-10',
  next_service: '2026-03-10'
}, {
  id: 'veh-6',
  imei: '860123045678906',
  code: 'VH-006',
  purchase_price_idr: 180000000,
  purchase_year: 2018,
  economic_life_years: 8,
  plate: 'DD 3300 JMT',
  type: 'Vehicle',
  body_type: 'Pickup',
  brand: 'Suzuki',
  model: 'Carry',
  driver: 'Joko Susilo',
  site: 'Makassar',
  status: 'idle',
  fuel: 48,
  mileage: 61200,
  engine_status: 'OK',
  last_service: '2026-03-05',
  next_service: '2026-06-05'
}, {
  id: 'veh-7',
  imei: '860123045678907',
  code: 'VH-007',
  purchase_price_idr: 520000000,
  purchase_year: 2022,
  economic_life_years: 8,
  plate: 'B 4455 JMT',
  type: 'Reefer Unit',
  body_type: 'Truk',
  brand: 'Hino',
  model: 'Dutro',
  driver: 'Agus Salim',
  site: 'Jakarta Pusat',
  status: 'moving',
  fuel: 83,
  mileage: 157800,
  engine_status: 'OK',
  last_service: '2026-04-18',
  next_service: '2026-07-18'
}, {
  id: 'veh-8',
  imei: '860123045678908',
  code: 'VH-008',
  plate: 'BK 6677 JMT',
  type: 'Reefer Unit',
  body_type: 'Van',
  brand: 'Daihatsu',
  model: 'Gran Max',
  driver: 'Hendra Gunawan',
  site: 'Medan',
  status: 'offline',
  fuel: 5,
  mileage: 88900,
  engine_status: 'WARN',
  last_service: '2026-01-20',
  next_service: '2026-04-20'
}].map(v => ({
  tenant_id: T,
  ...v
}));
const DRIVERS = withT([{
  code: 'DRV-001',
  name: 'Budi Santoso',
  plate: 'B 9012 JMT',
  route: 'Jakarta → Bandung',
  score: 95,
  speeding: 4,
  braking: 6,
  idle: 18,
  fuel_consumption: '9.2',
  distance: 1240,
  status: 'good',
  sim_no: '3201-8842-0021',
  sim_type: 'B2 Umum',
  sim_expiry: '2027-03-15',
  phone: '0812-3456-7890',
  join_date: '2021-03-15',
  employment: 'Tetap',
  master_status: 'Aktif'
}, {
  code: 'DRV-002',
  name: 'Andi Pratama',
  plate: 'B 3344 JMT',
  route: 'Jakarta → Bogor',
  score: 87,
  speeding: 8,
  braking: 11,
  idle: 32,
  fuel_consumption: '10.1',
  distance: 980,
  status: 'warn',
  sim_no: '3201-7723-1145',
  sim_type: 'B1 Umum',
  sim_expiry: '2026-08-01',
  phone: '0813-1122-3344',
  join_date: '2022-06-01',
  employment: 'Tetap',
  master_status: 'Aktif'
}, {
  code: 'DRV-003',
  name: 'Rina Wijaya',
  plate: 'D 5566 JMT',
  route: 'Bandung → Cianjur',
  score: 95,
  speeding: 2,
  braking: 5,
  idle: 12,
  fuel_consumption: '8.7',
  distance: 760,
  status: 'good',
  sim_no: '3273-5566-8890',
  sim_type: 'B1 Umum',
  sim_expiry: '2028-01-20',
  phone: '0857-9988-7766',
  join_date: '2020-11-10',
  employment: 'Tetap',
  master_status: 'Cuti'
}, {
  code: 'DRV-004',
  name: 'Slamet Riyadi',
  plate: 'L 7788 JMT',
  route: 'Surabaya → Malang',
  score: 86,
  speeding: 14,
  braking: 17,
  idle: 55,
  fuel_consumption: '12.4',
  distance: 1520,
  status: 'warn',
  sim_no: '3578-7788-2231',
  sim_type: 'B2 Umum',
  sim_expiry: '2026-07-18',
  phone: '0851-4455-6677',
  join_date: '2023-02-20',
  employment: 'Kontrak',
  master_status: 'Aktif'
}, {
  code: 'DRV-005',
  name: 'Dewi Lestari',
  plate: 'B 1122 JMT',
  route: 'Jakarta → Tangerang',
  score: 85,
  speeding: 6,
  braking: 9,
  idle: 27,
  fuel_consumption: '9.8',
  distance: 640,
  status: 'warn',
  sim_no: '3201-1122-9087',
  sim_type: 'B1',
  sim_expiry: '2027-09-05',
  phone: '0821-3311-2200',
  join_date: '2022-09-05',
  employment: 'Kontrak',
  master_status: 'Aktif'
}, {
  code: 'DRV-006',
  name: 'Agus Salim',
  plate: 'B 4455 JMT',
  route: 'Jakarta → Bekasi',
  score: 93,
  speeding: 5,
  braking: 7,
  idle: 20,
  fuel_consumption: '9.5',
  distance: 1100,
  status: 'good',
  sim_no: '3201-4455-3312',
  sim_type: 'B2 Umum',
  sim_expiry: '2026-12-01',
  phone: '0819-7766-5544',
  join_date: '2019-07-22',
  employment: 'Tetap',
  master_status: 'Nonaktif'
},
// Rute jarak jauh dengan pelanggaran sedikit — menguji bahwa normalisasi
// membuat pengemudi berjarak jauh tidak otomatis terlihat lebih buruk.
{
  code: 'DRV-007',
  name: 'Hendra Saputra',
  plate: 'B 7788 JMT',
  route: 'Jakarta → Surabaya',
  score: 96,
  speeding: 7,
  braking: 9,
  idle: 34,
  fuel_consumption: '11.2',
  distance: 2480,
  status: 'good',
  sim_no: '3201-7788-4410',
  sim_type: 'B2 Umum',
  sim_expiry: '2027-05-30',
  phone: '0812-8899-1020',
  join_date: '2018-04-02',
  employment: 'Tetap',
  master_status: 'Aktif'
}, {
  code: 'DRV-008',
  name: 'Rizky Maulana',
  plate: 'L 9012 JMT',
  route: 'Surabaya → Makassar',
  score: 97,
  speeding: 3,
  braking: 4,
  idle: 16,
  fuel_consumption: '10.6',
  distance: 1850,
  status: 'good',
  sim_no: '3578-9012-7731',
  sim_type: 'B2 Umum',
  sim_expiry: '2028-02-11',
  phone: '0852-3344-5566',
  join_date: '2019-10-14',
  employment: 'Tetap',
  master_status: 'Aktif'
},
// Pelanggaran padat pada jarak pendek — kandidat Kritis.
{
  code: 'DRV-009',
  name: 'Deni Kurniawan',
  plate: 'D 3456 JMT',
  route: 'Bandung → Semarang',
  score: 52,
  speeding: 19,
  braking: 24,
  idle: 71,
  fuel_consumption: '13.1',
  distance: 610,
  status: 'poor',
  sim_no: '3273-3456-1182',
  sim_type: 'B1 Umum',
  sim_expiry: '2026-10-22',
  phone: '0878-2233-4455',
  join_date: '2023-08-19',
  employment: 'Kontrak',
  master_status: 'Aktif'
}, {
  code: 'DRV-010',
  name: 'Irwan Saragih',
  plate: 'BM 3344 JMT',
  route: 'Medan → Pekanbaru',
  score: 23,
  speeding: 26,
  braking: 33,
  idle: 94,
  fuel_consumption: '14.0',
  distance: 520,
  status: 'poor',
  sim_no: '1271-3344-9923',
  sim_type: 'B2 Umum',
  sim_expiry: '2026-06-08',
  phone: '0813-9900-1122',
  join_date: '2024-01-08',
  employment: 'Kontrak',
  master_status: 'Aktif'
},
// Jarak di bawah sampel minimum (200 km) — skor wajib N/A, bukan 0.
{
  code: 'DRV-011',
  name: 'Yusuf Maulana',
  plate: 'B 2233 JMT',
  route: 'Jakarta → Depok',
  score: 0,
  speeding: 1,
  braking: 2,
  idle: 7,
  fuel_consumption: '8.9',
  distance: 145,
  status: 'good',
  sim_no: '3201-2233-5567',
  sim_type: 'B1',
  sim_expiry: '2027-11-30',
  phone: '0896-5544-3322',
  join_date: '2025-02-03',
  employment: 'Kontrak',
  master_status: 'Aktif'
}, {
  code: 'DRV-012',
  name: 'Sari Handayani',
  plate: 'B 6677 JMT',
  route: 'Jakarta → Karawang',
  score: 0,
  speeding: 0,
  braking: 1,
  idle: 9,
  fuel_consumption: '8.4',
  distance: 180,
  status: 'good',
  sim_no: '3201-6677-8812',
  sim_type: 'B1',
  sim_expiry: '2028-04-17',
  phone: '0811-2244-6688',
  join_date: '2024-11-25',
  employment: 'Kontrak',
  master_status: 'Aktif'
},
// Menengah — untuk menguji perpindahan band saat ambang diubah.
{
  code: 'DRV-013',
  name: 'Joko Widagdo',
  plate: 'B 5566 JMT',
  route: 'Jakarta → Cirebon',
  score: 92,
  speeding: 4,
  braking: 6,
  idle: 21,
  fuel_consumption: '9.9',
  distance: 820,
  status: 'good',
  sim_no: '3201-5566-2278',
  sim_type: 'B2 Umum',
  sim_expiry: '2027-01-09',
  phone: '0857-1122-3344',
  join_date: '2021-12-06',
  employment: 'Tetap',
  master_status: 'Aktif'
}, {
  code: 'DRV-014',
  name: 'Fajar Hidayat',
  plate: 'KT 1122 JMT',
  route: 'Balikpapan → Samarinda',
  score: 89,
  speeding: 9,
  braking: 12,
  idle: 38,
  fuel_consumption: '11.8',
  distance: 1340,
  status: 'warn',
  sim_no: '6471-1122-3390',
  sim_type: 'B2 Umum',
  sim_expiry: '2026-09-14',
  phone: '0821-7788-9900',
  join_date: '2020-05-18',
  employment: 'Tetap',
  master_status: 'Aktif'
}]);

// ── Pengemudi PT Andalan Solusi (t5) ─────────────────────────────────────
// Tenant paket Pro: ESOPT dengan modul Fleet, tanpa ESTHINK. Armada sendiri,
// terpisah dari Lintas Tol, supaya isolasi data antar tenant benar-benar teruji.
const DRIVERS_NST = [{
  code: 'NST-D01',
  name: 'Bagus Nugroho',
  plate: 'D 1209 NST',
  route: 'Bandung → Jakarta',
  score: 97,
  speeding: 3,
  braking: 5,
  idle: 16,
  fuel_consumption: '9.4',
  distance: 1680,
  status: 'good',
  sim_no: '3273-1000-2200',
  sim_type: 'B2 Umum',
  sim_expiry: '2027-01-10',
  phone: '0812-3300-7700',
  join_date: '2021-01-10',
  employment: 'Kontrak',
  master_status: 'Aktif'
}, {
  code: 'NST-D02',
  name: 'Sinta Rahayu',
  plate: 'D 2317 NST',
  route: 'Bandung → Cirebon',
  score: 97,
  speeding: 2,
  braking: 3,
  idle: 11,
  fuel_consumption: '8.6',
  distance: 1120,
  status: 'good',
  sim_no: '3273-1111-2207',
  sim_type: 'B1 Umum',
  sim_expiry: '2027-02-11',
  phone: '0812-3301-7703',
  join_date: '2022-02-11',
  employment: 'Tetap',
  master_status: 'Aktif'
}, {
  code: 'NST-D03',
  name: 'Toni Gunawan',
  plate: 'D 4428 NST',
  route: 'Bandung → Garut',
  score: 91,
  speeding: 5,
  braking: 8,
  idle: 24,
  fuel_consumption: '10.2',
  distance: 940,
  status: 'good',
  sim_no: '3273-1222-2214',
  sim_type: 'B1',
  sim_expiry: '2027-03-12',
  phone: '0812-3302-7706',
  join_date: '2023-03-12',
  employment: 'Tetap',
  master_status: 'Aktif'
}, {
  code: 'NST-D04',
  name: 'Lestari Puspa',
  plate: 'D 5531 NST',
  route: 'Bandung → Tasikmalaya',
  score: 91,
  speeding: 7,
  braking: 10,
  idle: 29,
  fuel_consumption: '10.8',
  distance: 1240,
  status: 'good',
  sim_no: '3273-1333-2221',
  sim_type: 'B2 Umum',
  sim_expiry: '2027-04-13',
  phone: '0812-3303-7709',
  join_date: '2024-04-13',
  employment: 'Kontrak',
  master_status: 'Aktif'
}, {
  code: 'NST-D05',
  name: 'Rahmat Hidayat',
  plate: 'D 6642 NST',
  route: 'Bandung → Sukabumi',
  score: 78,
  speeding: 11,
  braking: 15,
  idle: 41,
  fuel_consumption: '12.1',
  distance: 780,
  status: 'warn',
  sim_no: '3273-1444-2228',
  sim_type: 'B2 Umum',
  sim_expiry: '2027-05-14',
  phone: '0812-3304-7712',
  join_date: '2025-05-14',
  employment: 'Tetap',
  master_status: 'Aktif'
}, {
  code: 'NST-D06',
  name: 'Nur Aisyah',
  plate: 'D 7753 NST',
  route: 'Bandung → Purwakarta',
  score: 97,
  speeding: 1,
  braking: 2,
  idle: 9,
  fuel_consumption: '8.2',
  distance: 660,
  status: 'good',
  sim_no: '3273-1555-2235',
  sim_type: 'B1',
  sim_expiry: '2027-06-15',
  phone: '0812-3305-7715',
  join_date: '2021-06-15',
  employment: 'Tetap',
  master_status: 'Aktif'
}, {
  code: 'NST-D07',
  name: 'Wawan Setiawan',
  plate: 'D 8864 NST',
  route: 'Bandung → Semarang',
  score: 64,
  speeding: 16,
  braking: 21,
  idle: 58,
  fuel_consumption: '13.4',
  distance: 690,
  status: 'poor',
  sim_no: '3273-1666-2242',
  sim_type: 'B2 Umum',
  sim_expiry: '2027-07-16',
  phone: '0812-3306-7718',
  join_date: '2022-07-16',
  employment: 'Kontrak',
  master_status: 'Aktif'
}, {
  code: 'NST-D08',
  name: 'Dimas Prakoso',
  plate: 'D 9975 NST',
  route: 'Bandung → Yogyakarta',
  score: 39,
  speeding: 22,
  braking: 28,
  idle: 77,
  fuel_consumption: '14.6',
  distance: 560,
  status: 'poor',
  sim_no: '3273-1777-2249',
  sim_type: 'B2 Umum',
  sim_expiry: '2027-08-17',
  phone: '0812-3307-7721',
  join_date: '2023-08-17',
  employment: 'Tetap',
  master_status: 'Aktif'
}, {
  code: 'NST-D09',
  name: 'Fitri Handayani',
  plate: 'D 1186 NST',
  route: 'Bandung → Cimahi',
  score: 0,
  speeding: 0,
  braking: 1,
  idle: 6,
  fuel_consumption: '7.9',
  distance: 120,
  status: 'good',
  sim_no: '3273-1888-2256',
  sim_type: 'B1',
  sim_expiry: '2027-09-18',
  phone: '0812-3308-7724',
  join_date: '2024-09-18',
  employment: 'Tetap',
  master_status: 'Aktif'
},
// jarak < 200 km -> N/A di layar
{
  code: 'NST-D10',
  name: 'Yudi Saputra',
  plate: 'D 2297 NST',
  route: 'Bandung → Lembang',
  score: 0,
  speeding: 2,
  braking: 2,
  idle: 8,
  fuel_consumption: '8.8',
  distance: 175,
  status: 'good',
  sim_no: '3273-1999-2263',
  sim_type: 'B1',
  sim_expiry: '2027-01-10',
  phone: '0812-3309-7727',
  join_date: '2025-01-10',
  employment: 'Kontrak',
  master_status: 'Aktif'
} // jarak < 200 km -> N/A di layar
].map((r, i) => ({
  id: `${r.code}_${i}`,
  tenant_id: 't5',
  ...r
}));
const FLEET_FIN = withT([{
  plate: 'B 9012 JMT',
  driver: 'Budi Santoso',
  type: 'Truk',
  idle_hours: 18,
  fuel_liters_traccar: 125,
  liter_source: 'Sensor/CAN',
  distance_km: 1240,
  consumption_l_100km: 9.2,
  maintenance_cost: 1800000,
  toll_cost: 420000
}, {
  plate: 'B 3344 JMT',
  driver: 'Andi Pratama',
  type: 'Pickup',
  idle_hours: 32,
  fuel_liters_traccar: 104,
  liter_source: 'Sensor/CAN',
  distance_km: 980,
  consumption_l_100km: 10.1,
  maintenance_cost: 1200000,
  toll_cost: 310000
}, {
  plate: 'D 5566 JMT',
  driver: 'Rina Wijaya',
  type: 'Van',
  idle_hours: 12,
  fuel_liters_traccar: 70,
  liter_source: 'Sensor/CAN',
  distance_km: 760,
  consumption_l_100km: 8.7,
  maintenance_cost: 2100000,
  toll_cost: 180000
}, {
  plate: 'L 7788 JMT',
  driver: 'Slamet Riyadi',
  type: 'Truk',
  idle_hours: 55,
  distance_km: 1520,
  consumption_l_100km: 12.4,
  maintenance_cost: 2600000,
  toll_cost: 560000
}, {
  plate: 'B 1122 JMT',
  driver: 'Dewi Lestari',
  type: 'Mobil',
  idle_hours: 27,
  distance_km: 640,
  consumption_l_100km: 7.5,
  maintenance_cost: 900000,
  toll_cost: 220000
}, {
  plate: 'B 4455 JMT',
  driver: 'Agus Salim',
  type: 'Truk',
  idle_hours: 20,
  distance_km: 1100,
  consumption_l_100km: 9.5,
  maintenance_cost: 1500000,
  toll_cost: 390000
}]);

// ── Biaya armada PT Andalan Solusi (t5) ──────────────────────────────────
// Jarak dan konsumsi mengikuti data pengemudi di DRIVERS_NST supaya kedua
// halaman tidak saling bertentangan: satu kendaraan, satu angka.
const FLEET_FIN_NST = [{
  plate: 'D 1209 NST',
  driver: 'Bagus Nugroho',
  type: 'Truk',
  distance_km: 1680,
  consumption_l_100km: 9.4,
  maintenance_cost: 1400000,
  toll_cost: 520000
}, {
  plate: 'D 2317 NST',
  driver: 'Sinta Rahayu',
  type: 'Van',
  distance_km: 1120,
  consumption_l_100km: 8.6,
  maintenance_cost: 900000,
  toll_cost: 380000
}, {
  plate: 'D 4428 NST',
  driver: 'Toni Gunawan',
  type: 'Pickup',
  distance_km: 940,
  consumption_l_100km: 10.2,
  maintenance_cost: 1100000,
  toll_cost: 240000
}, {
  plate: 'D 5531 NST',
  driver: 'Lestari Puspa',
  type: 'Truk',
  distance_km: 1240,
  consumption_l_100km: 10.8,
  maintenance_cost: 1250000,
  toll_cost: 410000
}, {
  plate: 'D 6642 NST',
  driver: 'Rahmat Hidayat',
  type: 'Truk',
  distance_km: 780,
  consumption_l_100km: 12.1,
  maintenance_cost: 650000,
  toll_cost: 190000
}, {
  plate: 'D 7753 NST',
  driver: 'Nur Aisyah',
  type: 'Mobil',
  distance_km: 660,
  consumption_l_100km: 8.2,
  maintenance_cost: 500000,
  toll_cost: 150000
}, {
  plate: 'D 8864 NST',
  driver: 'Wawan Setiawan',
  type: 'Truk',
  distance_km: 690,
  consumption_l_100km: 13.4,
  maintenance_cost: 850000,
  toll_cost: 320000
}, {
  plate: 'D 9975 NST',
  driver: 'Dimas Prakoso',
  type: 'Truk',
  distance_km: 560,
  consumption_l_100km: 14.6,
  maintenance_cost: 1050000,
  toll_cost: 230000
}, {
  plate: 'D 1186 NST',
  driver: 'Fitri Handayani',
  type: 'Mobil',
  distance_km: 120,
  consumption_l_100km: 7.9,
  maintenance_cost: 150000,
  toll_cost: 20000
}, {
  plate: 'D 2297 NST',
  driver: 'Yudi Saputra',
  type: 'Pickup',
  distance_km: 175,
  consumption_l_100km: 8.8,
  maintenance_cost: 150000,
  toll_cost: 20000
}].map((r, i) => ({
  id: `nstfin_${i}`,
  tenant_id: 't5',
  ...r
}));

// ── Users & Roles ───────────────────────────────────────────────────────────
const ROLES = withT([{
  name: 'Super Admin',
  description: 'Akses penuh ke seluruh modul & pengaturan',
  user_count: 2,
  color: '#DC2626'
}, {
  name: 'NOC Operator',
  description: 'Pantau alert & wallboard, acknowledge insiden',
  user_count: 3,
  color: '#F59E0B'
}, {
  name: 'Network Admin',
  description: 'Kelola perangkat jaringan & topologi',
  user_count: 2,
  color: '#1E3ABA'
}, {
  name: 'Fleet Operator',
  description: 'Pantau armada & pengemudi',
  user_count: 2,
  color: '#14B8A6'
}, {
  name: 'CFO Viewer',
  description: 'Akses baca dashboard finansial',
  user_count: 1,
  color: '#3B82F6'
}, {
  name: 'Viewer',
  description: 'Akses baca terbatas',
  user_count: 1,
  color: '#64748B'
}]);
const USERS = withT([{
  code: 'USR-001',
  name: 'Emma Parson',
  email: 'emma.p@lintastol',
  role: 'Super Admin',
  site: 'All Sites',
  status: 'active',
  mfa: true,
  last_login: '2026-07-09T08:12:00Z'
}, {
  code: 'USR-002',
  name: 'Rudi Hartono',
  email: 'rudi.h@lintastol',
  role: 'NOC Operator',
  site: 'Jakarta Pusat',
  status: 'active',
  mfa: true,
  last_login: '2026-07-09T07:45:00Z'
}, {
  code: 'USR-003',
  name: 'Siti Rahayu',
  email: 'siti.r@lintastol',
  role: 'Network Admin',
  site: 'Jakarta Pusat',
  status: 'active',
  mfa: false,
  last_login: '2026-07-08T16:30:00Z'
}, {
  code: 'USR-004',
  name: 'Bagus Wibowo',
  email: 'bagus.w@lintastol',
  role: 'Fleet Operator',
  site: 'Surabaya',
  status: 'active',
  mfa: false,
  last_login: '2026-07-08T14:05:00Z'
}, {
  code: 'USR-005',
  name: 'Maya Sari',
  email: 'maya.s@lintastol',
  role: 'CFO Viewer',
  site: 'All Sites',
  status: 'active',
  mfa: true,
  last_login: '2026-07-07T09:20:00Z'
}, {
  code: 'USR-006',
  name: 'Toni Kurnia',
  email: 'toni.k@lintastol',
  role: 'Viewer',
  site: 'Bandung',
  status: 'inactive',
  mfa: false,
  last_login: '2026-06-20T10:00:00Z'
}]);
// User tenant lain — supaya Super Admin melihat pengguna lintas-company.
// KRI Indonesia hanya berlangganan ESTHINK. User dan role-nya duduk di tabel
// yang sama dengan tenant ESOPT — satu direktori untuk dua produk. Yang membedakan
// hanya cakupannya: ESOPT dibatasi per site, ESTHINK per outlet.
const ROLES_ESTHINK = [{
  id: 'r-kri-1',
  tenant_id: 't4',
  name: 'Organization Admin',
  description: 'Akses penuh seluruh outlet & pengaturan ESTHINK',
  user_count: 1,
  color: '#DC2626'
}, {
  id: 'r-kri-2',
  tenant_id: 't4',
  name: 'Outlet Manager',
  description: 'Kelola outlet yang ditugaskan, tindak lanjut alert',
  user_count: 1,
  color: '#F59E0B'
}, {
  id: 'r-kri-3',
  tenant_id: 't4',
  name: 'Operations',
  description: 'Pantau operasional harian & tindak lanjut tiket',
  user_count: 0,
  color: '#14B8A6'
}, {
  id: 'r-kri-4',
  tenant_id: 't4',
  name: 'Commercial',
  description: 'Analisa penjualan & konversi, import POS',
  user_count: 1,
  color: '#1E3ABA'
}, {
  id: 'r-kri-5',
  tenant_id: 't4',
  name: 'CX Manager',
  description: 'Kelola survei CSAT & pengalaman pelanggan',
  user_count: 1,
  color: '#8B5CF6'
}, {
  id: 'r-kri-6',
  tenant_id: 't4',
  name: 'Executive Viewer',
  description: 'Akses baca seluruh outlet',
  user_count: 0,
  color: '#3B82F6'
}, {
  id: 'r-kri-7',
  tenant_id: 't4',
  name: 'IT Viewer',
  description: 'Kesehatan sumber data & connector saja',
  user_count: 1,
  color: '#64748B'
}];
const USERS_ESTHINK = [{
  id: 'u-kri-1',
  tenant_id: 't4',
  code: 'USR-301',
  name: 'Rahmat Hidayat',
  email: 'rahmat@kri.test',
  role: 'Organization Admin',
  site: 'All Sites',
  outlets: 'all',
  status: 'active',
  mfa: true,
  last_login: '2026-09-09T07:58:00Z'
}, {
  id: 'u-kri-2',
  tenant_id: 't4',
  code: 'USR-302',
  name: 'Sari Puspita',
  email: 'sari@kri.test',
  role: 'Outlet Manager',
  site: 'All Sites',
  outlets: 'OUT-04',
  status: 'active',
  mfa: true,
  last_login: '2026-09-09T07:52:00Z'
}, {
  id: 'u-kri-3',
  tenant_id: 't4',
  code: 'USR-303',
  name: 'Budi Santoso',
  email: 'budi@kri.test',
  role: 'Commercial',
  site: 'All Sites',
  outlets: 'OUT-01,OUT-02',
  status: 'active',
  mfa: false,
  last_login: '2026-09-09T06:40:00Z'
}, {
  id: 'u-kri-4',
  tenant_id: 't4',
  code: 'USR-304',
  name: 'Maya Anggraini',
  email: 'maya@kri.test',
  role: 'CX Manager',
  site: 'All Sites',
  outlets: 'OUT-04,OUT-05,OUT-06',
  status: 'active',
  mfa: true,
  last_login: '2026-09-08T15:10:00Z'
}, {
  id: 'u-kri-5',
  tenant_id: 't4',
  code: 'USR-305',
  name: 'Andi Wijaya',
  email: 'andi@kri.test',
  role: 'IT Viewer',
  site: 'All Sites',
  outlets: 'all',
  status: 'inactive',
  mfa: false,
  last_login: '2026-08-30T09:00:00Z'
}];

// PT Andalan Solusi memegang paket Pro (IT + Fleet) — ESOPT tanpa ESTHINK.
// Ada di sini supaya kasus "hanya beli satu produk" bisa diuji dari dua arah,
// bukan hanya dari sisi ESTHINK.
const ROLES_ESOPT_ONLY = [{
  id: 'r-nst-1',
  tenant_id: 't5',
  name: 'Super Admin',
  description: 'Akses penuh ke seluruh modul & pengaturan',
  user_count: 1,
  color: '#DC2626'
}, {
  id: 'r-nst-2',
  tenant_id: 't5',
  name: 'NOC Operator',
  description: 'Pantau alert & wallboard, acknowledge insiden',
  user_count: 1,
  color: '#F59E0B'
}, {
  id: 'r-nst-3',
  tenant_id: 't5',
  name: 'Network Admin',
  description: 'Kelola perangkat jaringan & topologi',
  user_count: 1,
  color: '#1E3ABA'
}, {
  id: 'r-nst-4',
  tenant_id: 't5',
  name: 'Fleet Operator',
  description: 'Pantau armada & pengemudi',
  user_count: 1,
  color: '#14B8A6'
}, {
  id: 'r-nst-5',
  tenant_id: 't5',
  name: 'Viewer',
  description: 'Akses baca terbatas',
  user_count: 0,
  color: '#64748B'
}];
const USERS_ESOPT_ONLY = [{
  id: 'u-nst-1',
  tenant_id: 't5',
  code: 'USR-401',
  name: 'Gilang Pratama',
  email: 'gilang.p@andalan.test',
  role: 'Super Admin',
  site: 'All Sites',
  status: 'active',
  mfa: true,
  last_login: '2026-09-09T08:05:00Z'
}, {
  id: 'u-nst-2',
  tenant_id: 't5',
  code: 'USR-402',
  name: 'Vina Kusuma',
  email: 'vina.k@andalan.test',
  role: 'NOC Operator',
  site: 'Bandung',
  status: 'active',
  mfa: true,
  last_login: '2026-09-09T07:30:00Z'
}, {
  id: 'u-nst-3',
  tenant_id: 't5',
  code: 'USR-403',
  name: 'Reza Mahendra',
  email: 'reza.m@andalan.test',
  role: 'Network Admin',
  site: 'Bandung',
  status: 'active',
  mfa: false,
  last_login: '2026-09-08T17:20:00Z'
}, {
  id: 'u-nst-4',
  tenant_id: 't5',
  code: 'USR-404',
  name: 'Putri Larasati',
  email: 'putri.l@andalan.test',
  role: 'Fleet Operator',
  site: 'Jakarta Pusat',
  status: 'active',
  mfa: false,
  last_login: '2026-09-08T11:45:00Z'
}];

// PT Arunika Multi Industri — tenant demo Wave 2 (Manufacturing, Healthcare,
// Building). Nama fiktif.
const ROLES_WAVE2 = [{
  id: 'r-ark-1',
  tenant_id: 't6',
  name: 'Super Admin',
  description: 'Akses penuh ke seluruh modul & pengaturan',
  user_count: 1,
  color: '#DC2626'
}, {
  id: 'r-ark-2',
  tenant_id: 't6',
  name: 'Plant Manager',
  description: 'OEE, downtime, produksi & energi plant',
  user_count: 1,
  color: '#1E3ABA'
}, {
  id: 'r-ark-3',
  tenant_id: 't6',
  name: 'Biomedical Engineer',
  description: 'Readiness, kalibrasi & cold-chain alat medis',
  user_count: 1,
  color: '#14B8A6'
}, {
  id: 'r-ark-4',
  tenant_id: 't6',
  name: 'Facility Manager',
  description: 'Sistem gedung, energi & compliance sertifikat',
  user_count: 1,
  color: '#F59E0B'
}];
const USERS_WAVE2 = [{
  id: 'u-ark-1',
  tenant_id: 't6',
  code: 'USR-501',
  name: 'Hendra Wijaya',
  email: 'ops@arunika.test',
  role: 'Super Admin',
  site: 'All Sites',
  status: 'active',
  mfa: true,
  last_login: '2026-10-29T07:45:00Z'
}, {
  id: 'u-ark-2',
  tenant_id: 't6',
  code: 'USR-502',
  name: 'Sinta Maharani',
  email: 'plant@arunika.test',
  role: 'Plant Manager',
  site: 'Cikarang',
  status: 'active',
  mfa: true,
  last_login: '2026-10-29T07:20:00Z'
}, {
  id: 'u-ark-3',
  tenant_id: 't6',
  code: 'USR-503',
  name: 'Doni Prakoso',
  email: 'biomed@arunika.test',
  role: 'Biomedical Engineer',
  site: 'All Sites',
  status: 'active',
  mfa: false,
  last_login: '2026-10-28T16:10:00Z'
}, {
  id: 'u-ark-4',
  tenant_id: 't6',
  code: 'USR-504',
  name: 'Ratna Kusuma',
  email: 'facility@arunika.test',
  role: 'Facility Manager',
  site: 'All Sites',
  status: 'active',
  mfa: false,
  last_login: '2026-10-28T14:05:00Z'
}];
const USERS_OTHER = [{
  id: 'u-pjr-1',
  tenant_id: 't2',
  code: 'USR-101',
  name: 'Aris Setiawan',
  email: 'aris.s@pjrpolda',
  role: 'Super Admin',
  site: 'All Sites',
  status: 'active',
  mfa: true,
  last_login: '2026-07-09T08:00:00Z'
}, {
  id: 'u-pjr-2',
  tenant_id: 't2',
  code: 'USR-102',
  name: 'Lestari Ningsih',
  email: 'lestari.n@pjrpolda',
  role: 'NOC Operator',
  site: 'Jakarta Pusat',
  status: 'active',
  mfa: false,
  last_login: '2026-07-08T15:00:00Z'
}, {
  id: 'u-pjr-3',
  tenant_id: 't2',
  code: 'USR-103',
  name: 'Bambang Sutrisno',
  email: 'bambang.s@pjrpolda',
  role: 'Viewer',
  site: 'All Sites',
  status: 'inactive',
  mfa: false,
  last_login: '2026-07-05T11:00:00Z'
}, {
  id: 'u-mtf-1',
  tenant_id: 't3',
  code: 'USR-201',
  name: 'Dewi Anggraini',
  email: 'dewi.a@mtf',
  role: 'Super Admin',
  site: 'All Sites',
  status: 'active',
  mfa: true,
  last_login: '2026-07-09T09:10:00Z'
}, {
  id: 'u-mtf-2',
  tenant_id: 't3',
  code: 'USR-202',
  name: 'Rizky Ramadhan',
  email: 'rizky.r@mtf',
  role: 'CFO Viewer',
  site: 'All Sites',
  status: 'active',
  mfa: true,
  last_login: '2026-07-08T13:30:00Z'
}];

// ── Tickets ─────────────────────────────────────────────────────────────────
// Work Order = Ticket (satu entitas). wo_type = jenis kegiatan; source = 'alert' |
// 'manual' | 'maintenance-plan'. Status kanonik lifecycle WO:
// New → Acknowledged → In Progress → Pending Approval → Closed.
// ── Backup config per ASET (scope MVP: Cisco & Fortinet) ────────────────────
const BACKUP_JOBS = withT([{
  code: 'BKP-001',
  name: 'Config JKT-CORE-01',
  vendor: 'Cisco',
  asset: 'AST-001',
  type: 'Config',
  target: '10.0.0.1',
  method: 'SSH',
  schedule: 'Harian 02:00',
  size: '184 KB',
  duration: '00:42',
  status: 'success',
  last_run: '2026-08-26 02:00',
  next_run: '2026-08-27 02:00'
}, {
  code: 'BKP-002',
  name: 'Config FW-JKT-01',
  vendor: 'Fortinet',
  asset: 'AST-002',
  type: 'Config',
  target: '10.0.1.1',
  method: 'API',
  schedule: 'Harian 02:10',
  size: '96 KB',
  duration: '00:28',
  status: 'success',
  last_run: '2026-08-26 02:10',
  next_run: '2026-08-27 02:10'
}, {
  code: 'BKP-003',
  name: 'Config DSW-JKT-01',
  vendor: 'Cisco',
  asset: 'AST-004',
  type: 'Config',
  target: '10.0.2.1',
  method: 'SSH',
  schedule: 'Harian 02:20',
  size: '142 KB',
  duration: '00:35',
  status: 'success',
  last_run: '2026-08-26 02:20',
  next_run: '2026-08-27 02:20'
}, {
  code: 'BKP-004',
  name: 'Config DSW-JKT-03',
  vendor: 'Cisco',
  asset: 'AST-006',
  type: 'Config',
  target: '10.0.2.3',
  method: 'SSH',
  schedule: 'Harian 02:30',
  size: '—',
  duration: '00:15',
  status: 'failed',
  last_run: '2026-08-24 02:30',
  next_run: 'Retry pending'
}]);
const TICKETS = [{
  id: 'tk-1',
  code: 'INC-001',
  priority: 'P0',
  status: 'In Progress',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'Core switch DSW-JKT-03 down',
  assignee: 'Rudi Hartono',
  team: 'Core Network',
  asset: 'DSW-JKT-03',
  site: 'Jakarta Pusat',
  sla_breach: true,
  module: 'IT',
  description: 'Perangkat tidak merespons ping sejak 07:10.',
  created_at: '2026-07-09T07:15:00Z',
  created_by: 'system'
}, {
  id: 'tk-2',
  code: 'INC-002',
  priority: 'P1',
  status: 'In Progress',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'FW-JKT-02 utilisasi 97%',
  assignee: 'Siti Rahayu',
  team: 'Edge Network',
  asset: 'FW-JKT-02',
  site: 'Jakarta Pusat',
  sla_breach: false,
  module: 'IT',
  description: 'Throughput mendekati kapasitas.',
  created_at: '2026-07-09T06:40:00Z',
  created_by: 'system'
}, {
  id: 'tk-3',
  code: 'INC-003',
  priority: 'P2',
  status: 'New',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'Kendaraan B 1122 offline',
  assignee: null,
  team: 'Fleet Operations',
  asset: null,
  site: 'Jakarta Pusat',
  sla_breach: false,
  module: 'Fleet',
  description: 'GPS tidak mengirim data.',
  created_at: '2026-07-09T05:55:00Z',
  created_by: 'system'
}, {
  id: 'tk-4',
  code: 'INC-004',
  priority: 'P2',
  status: 'In Progress',
  wo_type: 'Corrective',
  source: 'manual',
  title: 'Antrean kasir Zona A spike',
  assignee: 'Bagus Wibowo',
  team: 'Ops',
  asset: null,
  site: 'Mall Kelapa Gading',
  sla_breach: false,
  module: 'ESTHINK',
  description: 'Antrean > 8 orang selama 15 menit.',
  created_at: '2026-07-08T12:10:00Z',
  created_by: 'Estrada Admin'
}, {
  id: 'tk-5',
  code: 'INC-005',
  priority: 'P3',
  status: 'Pending Approval',
  wo_type: 'Preventive',
  source: 'maintenance-plan',
  title: 'Update firmware AP Bandung',
  assignee: 'Siti Rahayu',
  team: 'Core Network',
  asset: 'AP-BDG-F2-01',
  site: 'Bandung',
  sla_breach: false,
  module: 'IT',
  description: 'Preventive maintenance terjadwal dari plan PM Firmware AP (bulanan).',
  created_at: '2026-07-07T09:00:00Z',
  created_by: 'system'
}, {
  id: 'tk-6',
  code: 'INC-006',
  priority: 'P1',
  status: 'Acknowledged',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'DTC mesin B 1122',
  assignee: 'Bagus Wibowo',
  team: 'Fleet Operations',
  asset: null,
  site: 'Jakarta Pusat',
  sla_breach: false,
  module: 'Fleet',
  description: 'Kode DTC P0301 terdeteksi.',
  created_at: '2026-07-09T04:30:00Z',
  created_by: 'system'
}, {
  id: 'tk-7',
  code: 'INC-007',
  priority: 'P0',
  status: 'New',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'SW-CORE-01 CPU 96% sustained',
  assignee: null,
  team: 'Core Network',
  asset: 'SW-CORE-01',
  site: 'Bandung',
  sla_breach: true,
  module: 'IT',
  description: 'Auto-generated dari alert. CPU 96% selama 10 menit.',
  created_at: '2026-07-09T07:40:00Z',
  created_by: 'system'
}, {
  id: 'tk-8',
  code: 'INC-008',
  priority: 'P1',
  status: 'New',
  wo_type: 'Corrective',
  source: 'manual',
  title: 'Link redundansi Cikarang turun',
  assignee: null,
  team: 'Core Network',
  asset: 'RTR-CKR-01',
  site: 'Cikarang',
  sla_breach: false,
  module: 'IT',
  description: 'Dilaporkan tim lain — perlu dicek dari sisi core.',
  created_at: '2026-07-09T06:05:00Z',
  created_by: 'Estrada Admin'
}, {
  id: 'tk-9',
  code: 'WO-0311',
  priority: 'P2',
  status: 'New',
  wo_type: 'Preventive',
  source: 'maintenance-plan',
  title: 'Preventive — patching switch akses',
  assignee: null,
  team: 'Access Layer',
  asset: 'SW-ACC-12',
  site: 'Jakarta Pusat',
  sla_breach: false,
  module: 'IT',
  description: 'Pekerjaan maintenance terjadwal.',
  created_at: '2026-07-08T08:00:00Z',
  created_by: 'system'
},
// Tiket korektif yang sudah selesai — sumber daftar kerja Biaya insiden di
// Pengaturan Keuangan. closed_at & downtime_hours dibaca saja oleh keuangan.
{
  id: 'tk-10',
  code: 'INC-009',
  priority: 'P0',
  status: 'Closed',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'Core router JKT-CORE-01 down',
  assignee: 'Rudi Hartono',
  team: 'Core Network',
  asset: 'JKT-CORE-01',
  site: 'Jakarta Pusat',
  sla_breach: false,
  module: 'IT',
  closed_at: '2026-10-03T10:30:00Z',
  downtime_hours: 1.5
}, {
  id: 'tk-11',
  code: 'INC-010',
  priority: 'P1',
  status: 'Closed',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'Firewall FW-JKT-02 failover',
  assignee: 'Siti Rahayu',
  team: 'Edge Network',
  asset: 'FW-JKT-02',
  site: 'Jakarta Pusat',
  sla_breach: false,
  module: 'IT',
  closed_at: '2026-10-09T15:00:00Z',
  downtime_hours: 3
}, {
  id: 'tk-12',
  code: 'INC-011',
  priority: 'P2',
  status: 'Closed',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'Switch DSW-SBY-03 mati',
  assignee: 'Rudi Hartono',
  team: 'Core Network',
  asset: 'DSW-SBY-03',
  site: 'Surabaya',
  sla_breach: false,
  module: 'IT',
  closed_at: '2026-10-21T09:00:00Z',
  downtime_hours: 4
}, {
  id: 'tk-13',
  code: 'INC-012',
  priority: 'P2',
  status: 'Closed',
  wo_type: 'Corrective',
  source: 'manual',
  title: 'Gangguan VPN cabang',
  assignee: 'Siti Rahayu',
  team: 'Edge Network',
  asset: null,
  site: 'Bandung',
  sla_breach: false,
  module: 'IT',
  closed_at: '2026-10-27T11:00:00Z',
  downtime_hours: 1
}, {
  id: 'tk-14',
  code: 'INC-013',
  priority: 'P1',
  status: 'Closed',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'Kendaraan mogok — ganti alternator',
  assignee: 'Bagus Wibowo',
  team: 'Fleet Operations',
  asset: 'B 9012 JMT',
  site: 'Jakarta Pusat',
  sla_breach: false,
  module: 'Fleet',
  closed_at: '2026-10-24T16:00:00Z',
  downtime_hours: 6
}, {
  id: 'tk-15',
  code: 'INC-014',
  priority: 'P2',
  status: 'Closed',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'Reefer VH-004 tidak dingin',
  assignee: 'Bagus Wibowo',
  team: 'Fleet Operations',
  asset: 'L 7788 JMT',
  site: 'Surabaya',
  sla_breach: false,
  module: 'Fleet',
  closed_at: '2026-11-02T10:00:00Z',
  downtime_hours: 3
},
// November 2026 — tiket korektif IT yang sudah selesai. Empat aset berbeda
// dengan sebab yang berbeda pula, supaya Biaya insiden punya contoh tiap
// kategori biaya: sparepart, jasa vendor, lembur, dan satu tanpa biaya.
{
  id: 'tk-16',
  code: 'INC-015',
  priority: 'P1',
  status: 'Closed',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'Modul SFP DSW-JKT-01 port 12 mati',
  assignee: 'Rudi Hartono',
  team: 'Edge Network',
  asset: 'DSW-JKT-01',
  site: 'Jakarta Pusat',
  sla_breach: false,
  module: 'IT',
  closed_at: '2026-11-03T14:20:00Z',
  downtime_hours: 2
}, {
  id: 'tk-17',
  code: 'INC-016',
  priority: 'P0',
  status: 'Closed',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'Power supply SRV-JKT-APP-01 rusak',
  assignee: 'Siti Rahayu',
  team: 'Core Network',
  asset: 'SRV-JKT-APP-01',
  site: 'Jakarta Pusat',
  sla_breach: true,
  module: 'IT',
  closed_at: '2026-11-04T09:45:00Z',
  downtime_hours: 5
}, {
  id: 'tk-18',
  code: 'INC-017',
  priority: 'P2',
  status: 'Closed',
  wo_type: 'Corrective',
  source: 'manual',
  title: 'Baterai UPS-JKT-DC1 drop',
  assignee: 'Rudi Hartono',
  team: 'Core Network',
  asset: 'UPS-JKT-DC1',
  site: 'Jakarta Pusat',
  sla_breach: false,
  module: 'IT',
  closed_at: '2026-11-05T16:10:00Z',
  downtime_hours: 0
}, {
  id: 'tk-19',
  code: 'INC-018',
  priority: 'P1',
  status: 'Closed',
  wo_type: 'Corrective',
  source: 'alert',
  title: 'RTR-CKR-01 kehilangan uplink MPLS',
  assignee: 'Siti Rahayu',
  team: 'Core Network',
  asset: 'RTR-CKR-01',
  site: 'Cikarang',
  sla_breach: false,
  module: 'IT',
  closed_at: '2026-11-05T20:30:00Z',
  downtime_hours: 3.5
}].map(t => ({
  tenant_id: T,
  ...t
}));

// ── Integrations ─────────────────────────────────────────────────────────
// Bentuk mengikuti kontrak backend: identitas + `kind` + `config` per jenis.
// Saat ini hanya email (SMTP). Sumber data tingkat platform (Traccar, SNMP,
// MQTT) tidak dikelola maupun ditampilkan di halaman Integrations.
const _ago = min => new Date(Date.now() - min * 60000).toISOString();
const INTEGRATIONS = withT([{
  code: 'INT-001',
  name: 'SMTP Ops',
  kind: 'email.smtp',
  category: 'notification',
  initials: 'SM',
  color: '#2563eb',
  description: 'Relay email untuk notifikasi NOC',
  enabled: true,
  config: {
    host: 'smtp.lintastol.internal',
    port: 587,
    security: 'starttls',
    from_address: 'noreply@lintastol.test',
    from_name: 'ESOPT NOC'
  },
  last_success_at: _ago(35),
  last_run_at: _ago(35),
  last_run_status: 'success',
  runs: [{
    at: _ago(35),
    status: 'success',
    msg: 'Email uji terkirim dari noreply@lintastol.test'
  }]
}]);
const TIMELINE = [{
  id: 'tl-1',
  ticket_id: 'tk-1',
  ts: '2026-07-09T07:15:00Z',
  actor: 'system',
  action: 'Tiket dibuat otomatis dari alert kritis',
  type: 'create'
}, {
  id: 'tl-2',
  ticket_id: 'tk-1',
  ts: '2026-07-09T07:18:00Z',
  actor: 'Rudi Hartono',
  action: 'Ditugaskan ke Rudi Hartono',
  type: 'assign'
}, {
  id: 'tl-3',
  ticket_id: 'tk-1',
  ts: '2026-07-09T07:25:00Z',
  actor: 'Rudi Hartono',
  action: 'Status → In Progress',
  type: 'state'
},
// tk-5: preventive dari maintenance plan, sudah dikerjakan + ada evidence → menunggu approval
{
  id: 'tl-4',
  ticket_id: 'tk-5',
  ts: '2026-07-07T09:00:00Z',
  actor: 'system',
  action: 'WO dibuat otomatis dari Maintenance Plan (PM Firmware AP)',
  type: 'create'
}, {
  id: 'tl-5',
  ticket_id: 'tk-5',
  ts: '2026-07-07T09:20:00Z',
  actor: 'Siti Rahayu',
  action: 'Status → In Progress',
  type: 'state'
}, {
  id: 'tl-6',
  ticket_id: 'tk-5',
  ts: '2026-07-07T10:05:00Z',
  actor: 'Siti Rahayu',
  action: '📎 ap-bdg-sebelum.jpg',
  type: 'evidence'
}, {
  id: 'tl-7',
  ticket_id: 'tk-5',
  ts: '2026-07-07T10:40:00Z',
  actor: 'Siti Rahayu',
  action: '📎 ap-bdg-sesudah.jpg',
  type: 'evidence'
}, {
  id: 'tl-8',
  ticket_id: 'tk-5',
  ts: '2026-07-07T10:42:00Z',
  actor: 'Siti Rahayu',
  action: 'Pekerjaan selesai — menunggu persetujuan supervisor',
  type: 'state'
}];

// ── Maintenance Plans (jadwal preventif → auto-generate Work Order) ──────────
// Saat next_due tiba, plan membuat Work Order (ticket) untuk teknisi yang di-assign.
const MAINTENANCE_PLANS = withT([{
  code: 'PLAN-001',
  name: 'PM Genset & UPS DC Jakarta',
  wo_type: 'Preventive',
  scope: 'Aset',
  target: 'UPS-JKT-DC1',
  module: 'IT',
  frequency: 'Bulanan',
  interval_days: 30,
  last_done: '2026-06-15',
  next_due: '2026-07-15',
  assignee: 'Rudi Hartono',
  auto_generate: true,
  status: 'active',
  checklist: 'Cek level BBM, uji start, ganti oli bila perlu'
}, {
  code: 'PLAN-002',
  name: 'PM Firmware Access Point',
  wo_type: 'Preventive',
  scope: 'Aset',
  target: 'AP-BDG-F2-01',
  module: 'IT',
  frequency: 'Bulanan',
  interval_days: 30,
  last_done: '2026-07-07',
  next_due: '2026-08-07',
  assignee: 'Siti Rahayu',
  auto_generate: true,
  status: 'active',
  checklist: 'Update firmware, verifikasi SSID, cek client count'
}, {
  code: 'PLAN-003',
  name: 'Kalibrasi Sensor Suhu DC',
  wo_type: 'Calibration',
  scope: 'Grup',
  target: 'Core Network',
  module: 'IT',
  frequency: 'Triwulan',
  interval_days: 90,
  last_done: '2026-05-01',
  next_due: '2026-08-01',
  assignee: 'Siti Rahayu',
  auto_generate: true,
  status: 'active',
  checklist: 'Kalibrasi sensor, bandingkan referensi, catat deviasi'
}, {
  code: 'PLAN-004',
  name: 'Inspeksi Rutin Switch Edge',
  wo_type: 'Inspection',
  scope: 'Grup',
  target: 'Edge Network',
  module: 'IT',
  frequency: 'Bulanan',
  interval_days: 30,
  last_done: '2026-06-06',
  next_due: '2026-07-06',
  assignee: 'Rudi Hartono',
  auto_generate: true,
  status: 'active',
  checklist: 'Cek suhu, kabel, port error, kebersihan rak'
}, {
  code: 'PLAN-005',
  name: 'Servis Berkala Kendaraan',
  wo_type: 'Preventive',
  scope: 'Grup',
  target: 'Fleet',
  module: 'Fleet',
  frequency: 'Bulanan',
  interval_days: 30,
  last_done: '2026-06-10',
  next_due: '2026-07-10',
  assignee: 'Bagus Wibowo',
  auto_generate: true,
  status: 'active',
  checklist: 'Ganti oli, cek rem, tekanan ban, filter'
}, {
  code: 'PLAN-006',
  name: 'Uji Beban Tahunan UPS',
  wo_type: 'Inspection',
  scope: 'Aset',
  target: 'UPS-JKT-DC1',
  module: 'IT',
  frequency: 'Tahunan',
  interval_days: 365,
  last_done: '2025-08-01',
  next_due: '2026-08-01',
  assignee: 'Rudi Hartono',
  auto_generate: false,
  status: 'paused',
  checklist: 'Uji beban penuh, catat runtime baterai'
}]);
const TRIPS = [{
  id: 'tr-1',
  vehicle_id: 'veh-1',
  code: 'TRIP-001',
  trip_date: '2026-07-08',
  start_time: '06:10',
  end_time: '09:30',
  from_loc: 'Jakarta',
  to_loc: 'Bandung',
  dist_km: 150,
  fuel_l: 18,
  duration_text: '3j 20m',
  status: 'done'
}, {
  id: 'tr-2',
  vehicle_id: 'veh-1',
  code: 'TRIP-002',
  trip_date: '2026-07-07',
  start_time: '13:00',
  end_time: '15:10',
  from_loc: 'Bandung',
  to_loc: 'Cianjur',
  dist_km: 62,
  fuel_l: 7,
  duration_text: '2j 10m',
  status: 'done'
}, {
  id: 'tr-3',
  vehicle_id: 'veh-2',
  code: 'TRIP-003',
  trip_date: '2026-07-08',
  start_time: '08:00',
  end_time: '10:20',
  from_loc: 'Jakarta',
  to_loc: 'Bogor',
  dist_km: 58,
  fuel_l: 6,
  duration_text: '2j 20m',
  status: 'done'
}].map(r => ({
  tenant_id: T,
  ...r
}));

// ── Device alerts ───────────────────────────────────────────────────────────
// `started_at` & `resolved_at` adalah yang SEBENARNYA disimpan; durasi dihitung
// dari keduanya, bukan disimpan sebagai teks. Alasannya: durasi teks tidak bisa
// dipotong menurut periode kontrak, tidak bisa menjawab gangguan yang melewati
// pergantian bulan, dan kehilangan titik acuan begitu alert selesai.
//
// `planned` menandai pemeliharaan terjadwal. Menurut PRD, downtime terencana
// tidak menurunkan availability dan tidak dihitung sebagai kerugian.
//
// `asset_code` menghubungkan alert ke Asset Registry, supaya gangguan bisa
// dibebankan ke kontrak SLA aset yang tepat.
const DEVICE_ALERTS = withT([
// Setiap alert lahir dari aturan yang ADA di Alert Rules (ALERT_RULES di
// bawah): `rule_code`, `metric` (key katalog lib/alertMetrics.js), severity,
// dan `threshold` (salinan kondisi aturan saat terbit) harus cocok dengan
// aturannya. Perangkat bermasalah yang tidak dijangkau aturan mana pun
// (mis. NVR disk penuh, baterai UPS, agen offline) sengaja TIDAK punya alert —
// Device Map menjelaskan hal itu di panel Perangkat Bermasalah.
//
// Alert untuk perangkat Device Map — kodenya harus sama dengan devices di
// layar itu, supaya tautan dari Perangkat Bermasalah dan Live Alert mendarat
// pada baris yang benar.
{
  code: 'ALT-101',
  rule_code: 'AR-009',
  asset_code: null,
  device: 'MDN-WAN-02',
  vendor: 'Cisco',
  site: 'Medan',
  metric: 'device_unreachable',
  value: 'DOWN',
  threshold: 'Kejadian · ICMP gagal 3 siklus',
  severity: 'critical',
  status: 'firing',
  started_at: '2026-10-06T08:56:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: null
}, {
  code: 'ALT-102',
  rule_code: 'AR-009',
  asset_code: null,
  device: 'MKS-DSW-02',
  vendor: 'Cisco',
  site: 'Makassar',
  metric: 'device_unreachable',
  value: 'DOWN',
  threshold: 'Kejadian · ICMP gagal 3 siklus',
  severity: 'critical',
  status: 'firing',
  started_at: '2026-10-06T08:49:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: null
}, {
  code: 'ALT-103',
  rule_code: 'AR-009',
  asset_code: null,
  device: 'AMB-AP-01',
  vendor: 'Aruba',
  site: 'Ambon',
  metric: 'device_unreachable',
  value: 'DOWN',
  threshold: 'Kejadian · ICMP gagal 3 siklus',
  severity: 'critical',
  status: 'firing',
  started_at: '2026-10-06T08:43:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: null
}, {
  code: 'ALT-104',
  rule_code: 'AR-009',
  asset_code: null,
  device: 'JAP-VSAT-01',
  vendor: 'Hughes',
  site: 'Jayapura',
  metric: 'device_unreachable',
  value: 'DOWN',
  threshold: 'Kejadian · ICMP gagal 3 siklus',
  severity: 'critical',
  status: 'ack',
  started_at: '2026-10-06T08:34:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: 'Rudi Hartono'
}, {
  code: 'ALT-106',
  rule_code: 'AR-003',
  asset_code: null,
  device: 'BPN-SRV-01',
  vendor: 'Dell',
  site: 'Balikpapan',
  metric: 'cpu_utilization',
  value: '94%',
  threshold: '> 85% · 10 mnt',
  severity: 'warning',
  status: 'firing',
  started_at: '2026-10-06T09:10:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: null
}, {
  code: 'ALT-001',
  rule_code: 'AR-009',
  asset_code: 'AST-006',
  device: 'DSW-JKT-03',
  vendor: 'Cisco',
  site: 'Jakarta Pusat',
  metric: 'device_unreachable',
  value: 'DOWN',
  threshold: 'Kejadian · ICMP gagal 3 siklus',
  severity: 'critical',
  status: 'firing',
  started_at: '2026-05-30T23:17:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: null
}, {
  code: 'ALT-002',
  rule_code: 'AR-001',
  asset_code: 'AST-003',
  device: 'FW-JKT-02',
  vendor: 'Fortinet',
  site: 'Jakarta Pusat',
  metric: 'cpu_utilization',
  value: '97%',
  threshold: '> 90% · 5 mnt',
  severity: 'critical',
  status: 'firing',
  started_at: '2026-05-30T23:48:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: null
}, {
  code: 'ALT-003',
  rule_code: 'AR-008',
  asset_code: 'AST-009',
  device: 'RTR-SBY-01',
  vendor: 'Huawei',
  site: 'Surabaya',
  metric: 'memory_usage_percent',
  value: '88%',
  threshold: '> 85% · 10 mnt',
  severity: 'warning',
  status: 'firing',
  started_at: '2026-05-30T23:52:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: null
}, {
  code: 'ALT-004',
  rule_code: 'AR-003',
  asset_code: 'AST-011',
  device: 'SRV-JKT-APP-01',
  vendor: 'Dell',
  site: 'Jakarta Pusat',
  metric: 'cpu_utilization',
  value: '88%',
  threshold: '> 85% · 10 mnt',
  severity: 'warning',
  status: 'firing',
  started_at: '2026-05-30T23:35:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: null
}, {
  code: 'ALT-005',
  rule_code: 'AR-005',
  asset_code: 'AST-011',
  device: 'SRV-JKT-APP-01',
  vendor: 'Dell',
  site: 'Jakarta Pusat',
  metric: 'disk_usage_percent',
  value: '94%',
  threshold: '> 90% · 5 mnt',
  severity: 'critical',
  status: 'ack',
  started_at: '2026-05-30T21:40:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: 'Siti Rahayu'
}, {
  code: 'ALT-006',
  rule_code: 'AR-009',
  asset_code: 'AST-010',
  device: 'DSW-SBY-03',
  vendor: 'Cisco',
  site: 'Surabaya',
  metric: 'device_unreachable',
  value: 'DOWN',
  threshold: 'Kejadian · ICMP gagal 3 siklus',
  severity: 'critical',
  status: 'ack',
  started_at: '2026-05-30T22:55:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: 'Super Admin'
}, {
  code: 'ALT-007',
  rule_code: 'AR-004',
  asset_code: 'AST-007',
  device: 'ASW-JKT-01',
  vendor: 'Cisco',
  site: 'Jakarta Pusat',
  metric: 'interface_status',
  metric_row: 'Gi0/12',
  value: 'DOWN',
  threshold: '≠ Up · 2 mnt',
  severity: 'critical',
  status: 'ack',
  started_at: '2026-05-30T22:00:00+07:00',
  resolved_at: null,
  planned: false,
  acked_by: 'Rudi Hartono'
}, {
  code: 'ALT-008',
  rule_code: 'AR-006',
  asset_code: 'AST-002',
  device: 'FW-JKT-01',
  vendor: 'Fortinet',
  site: 'Jakarta Pusat',
  metric: 'bgp_peer_state',
  metric_row: 'peer 10.0.0.1',
  value: 'ESTABLISHED',
  threshold: '= Not established · 1 mnt',
  severity: 'critical',
  status: 'resolved',
  started_at: '2026-05-29T10:00:00+07:00',
  resolved_at: '2026-05-29T10:35:00+07:00',
  planned: false,
  acked_by: 'Siti Rahayu'
}, {
  code: 'ALT-010',
  rule_code: 'AR-007',
  asset_code: 'AST-007',
  device: 'ASW-JKT-01',
  vendor: 'Cisco',
  site: 'Jakarta Pusat',
  metric: 'memory_usage_percent',
  value: '72%',
  threshold: '> 80% · 10 mnt',
  severity: 'warning',
  status: 'resolved',
  started_at: '2026-05-29T14:10:00+07:00',
  resolved_at: '2026-05-29T15:05:00+07:00',
  planned: false,
  acked_by: 'Rudi Hartono'
},
// Gangguan router WAN Surabaya — tidak ada di downtime_events. Kontrak
// "WAN Link Jakarta–Surabaya" menghitung 2,5 jam ini LANGSUNG dari alert.
{
  code: 'ALT-011',
  rule_code: 'AR-009',
  asset_code: 'AST-009',
  device: 'RTR-SBY-01',
  vendor: 'Huawei',
  site: 'Surabaya',
  metric: 'device_unreachable',
  value: 'DOWN',
  threshold: 'Kejadian · ICMP gagal 3 siklus',
  severity: 'critical',
  status: 'resolved',
  started_at: '2026-05-21T02:10:00+07:00',
  resolved_at: '2026-05-21T04:40:00+07:00',
  planned: false,
  acked_by: 'Siti Rahayu'
},
// Pemeliharaan terjadwal — perangkat memang mati, tetapi tidak menurunkan
// availability dan tidak dihitung sebagai kerugian.
{
  code: 'ALT-009',
  rule_code: 'AR-009',
  asset_code: 'AST-001',
  device: 'JKT-CORE-01',
  vendor: 'Cisco',
  site: 'Jakarta Pusat',
  metric: 'device_unreachable',
  value: 'DOWN',
  threshold: 'Kejadian · ICMP gagal 3 siklus',
  severity: 'critical',
  status: 'resolved',
  started_at: '2026-05-15T01:00:00+07:00',
  resolved_at: '2026-05-15T05:00:00+07:00',
  planned: true,
  acked_by: 'Rudi Hartono'
}]);

// ── Capacity ────────────────────────────────────────────────────────────────
// Lokasi resource TIDAK lagi berupa teks bebas. CPU/RAM/Disk menunjuk asetnya
// (asset_code) lalu lokasinya diturunkan: aset → site → node Hierarki Lokasi.
// Resource yang tidak menempel di satu aset menyebut nama site-nya langsung;
// WAN link menyebut DUA endpoint. `sites: []` = berlaku lintas lokasi (lisensi).
const CAPACITY = withT([{
  resource: 'CPU - SRV-JKT-APP-01',
  asset_code: 'AST-011',
  used: 68,
  total: 100,
  unit: '%',
  trend: '+1.2%/mgg',
  time_to_fill: '45 hari',
  risk: 'warn'
}, {
  resource: 'CPU - SRV-JKT-APP-02',
  asset_code: 'AST-012',
  used: 12,
  total: 100,
  unit: '%',
  trend: '-0.3%/mgg',
  time_to_fill: '>90 hari',
  risk: 'ok'
}, {
  resource: 'RAM - SRV-JKT-APP-01',
  asset_code: 'AST-011',
  used: 88,
  total: 100,
  unit: '%',
  trend: '+2.1%/mgg',
  time_to_fill: '21 hari',
  risk: 'crit'
}, {
  resource: 'Disk - SRV-JKT-APP-01',
  asset_code: 'AST-011',
  used: 84,
  total: 100,
  unit: '%',
  trend: '+1.5%/mgg',
  time_to_fill: '38 hari',
  risk: 'warn'
}, {
  resource: 'Disk - SRV-SBY-01',
  asset_code: 'AST-015',
  used: 45,
  total: 100,
  unit: '%',
  trend: '+0.6%/mgg',
  time_to_fill: '2 bulan',
  risk: 'ok'
},
// Dua endpoint — link ini milik Jakarta DAN Surabaya, jadi ikut tampil pada
// kedua lokasi itu dan dihitung sekali saat lingkupnya mencakup keduanya.
{
  resource: 'WAN Link JKT-SBY',
  sites: ['Jakarta Pusat', 'Surabaya'],
  used: 91,
  total: 100,
  unit: '%',
  trend: '+3.0%/mgg',
  time_to_fill: '14 hari',
  risk: 'crit'
}, {
  resource: 'WAN Link JKT-BDG',
  sites: ['Jakarta Pusat', 'Bandung'],
  used: 62,
  total: 100,
  unit: '%',
  trend: '+0.9%/mgg',
  time_to_fill: '60 hari',
  risk: 'warn'
}, {
  resource: 'IP Pool 10.2.0.0/24',
  sites: ['Jakarta Pusat'],
  used: 210,
  total: 254,
  unit: 'IP',
  trend: '+3/mgg',
  time_to_fill: '52 hari',
  risk: 'warn'
},
// Lisensi tidak "penuh", melainkan kedaluwarsa, dan tidak punya lokasi.
{
  resource: 'Lisensi Monitoring (node)',
  sites: [],
  used: 268,
  total: 300,
  unit: 'node',
  trend: '+6/mgg',
  time_to_fill: '20 hari (exp 9 Nov)',
  risk: 'crit'
}]);

// ── AI anomalies + insights ─────────────────────────────────────────────────
const AI_ANOMALIES = withT([{
  code: 'ANM-001',
  device: 'FW-JKT-02',
  metric: 'cpu.util',
  baseline: '45%',
  current_val: '92%',
  delta: '+47%',
  confidence: 97,
  action: 'Investigasi proses',
  detected_at: '2026-07-09T08:34:00Z'
}, {
  code: 'ANM-002',
  device: 'RTR-MDN-01',
  metric: 'packet.loss',
  baseline: '0.1%',
  current_val: '4.2%',
  delta: '+4.1%',
  confidence: 88,
  action: 'Cek link fisik',
  detected_at: '2026-07-09T08:05:00Z'
}, {
  code: 'ANM-003',
  device: 'SRV-JKT-APP-01',
  metric: 'disk.util',
  baseline: '70%',
  current_val: '88%',
  delta: '+18%',
  confidence: 93,
  action: 'Bersihkan log lama',
  detected_at: '2026-07-09T07:20:00Z'
}, {
  code: 'ANM-004',
  device: 'FW-JKT-01',
  metric: 'auth.fail',
  baseline: '10',
  current_val: '52',
  delta: '+42',
  confidence: 81,
  action: 'Cek brute-force',
  detected_at: '2026-07-09T06:50:00Z'
}, {
  code: 'ANM-005',
  device: 'AP-BDG-F2-01',
  metric: 'http.probe',
  baseline: '120ms',
  current_val: '640ms',
  delta: '+520ms',
  confidence: 76,
  action: 'Cek gateway',
  detected_at: '2026-07-09T06:10:00Z'
}]);
const AI_INSIGHTS = withT([{
  type: 'prediction',
  title: 'Prediksi disk penuh',
  body: 'SRV-JKT-APP-01 diproyeksikan mencapai 95% disk dalam 38 hari.',
  severity: 'warning',
  ts: '2026-07-09T07:00:00Z'
}, {
  type: 'pattern',
  title: 'Pola lonjakan sore hari',
  body: 'Trafik WAN JKT-SBY konsisten memuncak 16:00–18:00 WIB.',
  severity: 'info',
  ts: '2026-07-08T18:00:00Z'
}, {
  type: 'optimization',
  title: 'Aset idle terdeteksi',
  body: 'SRV-JKT-APP-02 utilisasi < 5% selama 30 hari — pertimbangkan realokasi.',
  severity: 'warning',
  ts: '2026-07-08T10:00:00Z'
}, {
  type: 'correlation',
  title: 'Korelasi suhu & error',
  body: 'Kenaikan suhu CPU FW-JKT-02 berkorelasi dengan lonjakan error rate.',
  severity: 'critical',
  ts: '2026-07-09T08:30:00Z'
}]);

// ── Reports ─────────────────────────────────────────────────────────────────
// Riwayat BERKAS laporan yang pernah dibuat (PRD Reports v2.0 bagian 12).
// Jadwal tinggal di tabel lain — jadwal adalah definisi, laporan adalah berkas
// hasil; dulu keduanya bercampur sehingga satu baris bisa berstatus "scheduled"
// tanpa berkas apa pun.
//
// period_kind 'range' = laporan Periode (period_from/to terisi); 'position' =
// laporan Posisi (hanya as_of). Berkas disimpan 90 hari (expires_at).
const RPT = o => ({
  template_version: '2.0',
  error: null,
  retry_of: null,
  schedule_code: null,
  source: 'manual',
  period_from: null,
  period_to: null,
  ...o
});
const REPORTS = withT([RPT({
  code: 'RPT-0131',
  template: 'IT-NET',
  name: 'Kinerja Jaringan',
  module: 'IT Infrastructure',
  period_kind: 'range',
  period_from: '2026-10-19',
  period_to: '2026-10-25',
  period: '19 – 25 Okt 2026',
  as_of: '2026-10-26T20:00:00Z',
  scope: 'all',
  format: 'XLSX',
  status: 'ready',
  row_count: 9,
  size_bytes: 14336,
  source: 'schedule',
  schedule_code: 'SCH-004',
  created_by: 'system',
  requested_at: '2026-10-26T20:00:00Z',
  generated_at: '2026-10-26T20:00:09Z',
  expires_at: '2027-01-24T20:00:09Z'
}), RPT({
  code: 'RPT-0130',
  template: 'IT-CAP',
  name: 'Kapasitas & Proyeksi',
  module: 'IT Infrastructure',
  period_kind: 'position',
  period: 'Posisi 1 Okt 2026 04:10',
  as_of: '2026-09-30T21:10:00Z',
  scope: 'all',
  format: 'XLSX',
  status: 'ready',
  row_count: 9,
  size_bytes: 11264,
  source: 'schedule',
  schedule_code: 'SCH-002',
  created_by: 'system',
  requested_at: '2026-09-30T21:10:00Z',
  generated_at: '2026-09-30T21:10:04Z',
  expires_at: '2026-12-29T21:10:04Z'
}),
// Contoh gagal: alasannya untuk manusia, bukan stack trace. Barisnya tetap
// tercatat walau sudah dicoba ulang (RPT-0129).
RPT({
  code: 'RPT-0128',
  template: 'IT-BKP',
  name: 'Kepatuhan Backup & DR',
  module: 'IT Infrastructure',
  period_kind: 'range',
  period_from: '2026-09-01',
  period_to: '2026-09-30',
  period: '1 – 30 Sep 2026',
  as_of: '2026-09-30T21:15:00Z',
  scope: 'all',
  format: 'XLSX',
  status: 'failed',
  row_count: null,
  size_bytes: null,
  error: 'Sumber data Backup & DR tidak merespons dalam batas waktu. Coba lagi beberapa saat lagi.',
  source: 'schedule',
  schedule_code: 'SCH-003',
  created_by: 'system',
  requested_at: '2026-09-30T21:15:00Z',
  generated_at: '2026-09-30T21:25:00Z',
  expires_at: null
}), RPT({
  code: 'RPT-0129',
  template: 'IT-BKP',
  name: 'Kepatuhan Backup & DR',
  module: 'IT Infrastructure',
  period_kind: 'range',
  period_from: '2026-09-01',
  period_to: '2026-09-30',
  period: '1 – 30 Sep 2026',
  as_of: '2026-09-30T21:40:00Z',
  scope: 'all',
  format: 'XLSX',
  status: 'ready',
  row_count: 4,
  size_bytes: 9216,
  retry_of: 'RPT-0128',
  source: 'schedule',
  schedule_code: 'SCH-003',
  created_by: 'system',
  requested_at: '2026-09-30T21:40:00Z',
  generated_at: '2026-09-30T21:40:06Z',
  expires_at: '2026-12-29T21:40:06Z'
}), RPT({
  code: 'RPT-0132',
  template: 'FL-TRIP',
  name: 'Perjalanan & Konsumsi BBM',
  module: 'Fleet & Vehicle',
  period_kind: 'range',
  period_from: '2026-10-01',
  period_to: '2026-10-25',
  period: '1 – 25 Okt 2026',
  as_of: '2026-10-26T03:12:00Z',
  scope: 'all',
  format: 'CSV',
  status: 'ready',
  row_count: 58,
  size_bytes: 9830,
  created_by: 'Rudi Hartono',
  requested_at: '2026-10-26T03:12:00Z',
  generated_at: '2026-10-26T03:12:03Z',
  expires_at: '2027-01-24T03:12:03Z'
}),
// Nol baris tetap Siap: "tidak ada tiket P0 bulan ini" adalah jawaban yang sah.
RPT({
  code: 'RPT-0133',
  template: 'PF-TKT',
  name: 'Tiket & Penanganan Insiden',
  module: 'Platform',
  period_kind: 'range',
  period_from: '2026-10-01',
  period_to: '2026-10-26',
  period: '1 – 26 Okt 2026',
  as_of: '2026-10-26T07:30:00Z',
  scope: 'Surabaya',
  format: 'XLSX',
  status: 'ready',
  row_count: 0,
  size_bytes: 6144,
  created_by: 'Dewi Anggraini',
  requested_at: '2026-10-26T07:30:00Z',
  generated_at: '2026-10-26T07:30:02Z',
  expires_at: '2027-01-24T07:30:02Z'
}),
// Lewat masa simpan 90 hari: berkasnya sudah dihapus dari penyimpanan,
// tetapi baris dan parameternya tetap ada supaya bisa dibuat ulang.
RPT({
  code: 'RPT-0087',
  template: 'IT-AST',
  name: 'Inventaris & Siklus Hidup Aset',
  module: 'IT Infrastructure',
  period_kind: 'position',
  period: 'Posisi 3 Jul 2026 09:20',
  as_of: '2026-07-03T02:20:00Z',
  scope: 'Jakarta Pusat',
  format: 'XLSX',
  status: 'ready',
  row_count: 21,
  size_bytes: 15360,
  created_by: 'Siti Rahayu',
  requested_at: '2026-07-03T02:20:00Z',
  generated_at: '2026-07-03T02:20:05Z',
  expires_at: '2026-10-01T02:20:05Z'
})]);

// Jadwal laporan = definisi yang berjalan berulang. Penerima disimpan sebagai
// KODE pengguna — e-mail dibaca dari tabel pengguna saat kirim, supaya alamat
// yang berubah tidak tertinggal di sini.
const SCH = o => ({
  consecutive_failures: 0,
  paused_reason: null,
  last_status: null,
  last_report_code: null,
  ...o
});
const REPORT_SCHEDULES = withT([
// Menunjuk laporan yang DITUNDA: dinonaktifkan dan dikunci (PRD G10).
SCH({
  code: 'SCH-001',
  template: 'IT-EXEC',
  name: 'Ringkasan Eksekutif IT',
  module: 'IT Infrastructure',
  freq: 'Bulanan',
  jam: '04:00',
  tanggal: '1',
  scope: 'all',
  format: 'XLSX',
  recipient_codes: ['USR-001', 'USR-005'],
  owner_code: 'USR-001',
  active: false,
  paused_reason: 'Laporan ini ditunda dan tidak dapat dijalankan',
  last_run: '2026-09-30T21:00:00Z',
  last_status: 'failed',
  next_run: null
}), SCH({
  code: 'SCH-002',
  template: 'IT-CAP',
  name: 'Kapasitas & Proyeksi',
  module: 'IT Infrastructure',
  freq: 'Bulanan',
  jam: '04:00',
  tanggal: '1',
  scope: 'all',
  format: 'XLSX',
  recipient_codes: ['USR-003'],
  owner_code: 'USR-003',
  active: true,
  last_run: '2026-09-30T21:10:00Z',
  last_status: 'ready',
  last_report_code: 'RPT-0130'
}), SCH({
  code: 'SCH-003',
  template: 'IT-BKP',
  name: 'Kepatuhan Backup & DR',
  module: 'IT Infrastructure',
  freq: 'Bulanan',
  jam: '04:00',
  tanggal: '1',
  scope: 'all',
  format: 'XLSX',
  recipient_codes: ['USR-003', 'USR-001'],
  owner_code: 'USR-003',
  active: true,
  last_run: '2026-09-30T21:40:00Z',
  last_status: 'ready',
  last_report_code: 'RPT-0129'
}),
// USR-006 sudah nonaktif dan USR-004 tidak punya akses IT: keduanya dilewati
// saat kirim, dan barisnya menampilkan penanda.
SCH({
  code: 'SCH-004',
  template: 'IT-NET',
  name: 'Kinerja Jaringan',
  module: 'IT Infrastructure',
  freq: 'Mingguan',
  jam: '03:00',
  hari: 'Senin',
  scope: 'all',
  format: 'XLSX',
  recipient_codes: ['USR-002', 'USR-003', 'USR-006', 'USR-004'],
  owner_code: 'USR-002',
  active: true,
  last_run: '2026-10-26T20:00:00Z',
  last_status: 'ready',
  last_report_code: 'RPT-0131'
}),
// Dihentikan sistem setelah gagal 3 kali berturut-turut (PRD 11.2).
SCH({
  code: 'SCH-005',
  template: 'FL-REG',
  name: 'Kondisi & Pemeliharaan Kendaraan',
  module: 'Fleet & Vehicle',
  freq: 'Harian',
  jam: '06:00',
  scope: 'Surabaya',
  format: 'CSV',
  recipient_codes: ['USR-004'],
  owner_code: 'USR-004',
  active: false,
  consecutive_failures: 3,
  paused_reason: 'Gagal 3 kali berturut-turut, jadwal dihentikan',
  last_run: '2026-10-24T23:00:00Z',
  last_status: 'failed'
})]);

// ── Alert rules ─────────────────────────────────────────────────────────────
// Format PRD Alert Rules v1.2: metrik dari katalog lib/alertMetrics.js, tipe
// aset (kosong = semua tipe), dan pengecualian aset. AR-007 dan AR-008 sengaja
// BERIRISAN (Memory Warning: Jakarta Pusat semua tipe vs Semua Site Router +
// Server) — contoh aturan lama dari sebelum cek irisan, yang di tabel diberi
// penanda supaya dirapikan.
const AR = o => ({
  domain: 'IT',
  asset_types: [],
  exclude: [],
  comparator: null,
  threshold: null,
  threshold_value: null,
  duration_min: null,
  channels: ['email'],
  enabled: true,
  ...o
});
const ALERT_RULES = withT([AR({
  code: 'AR-001',
  name: 'CPU Kritis Perangkat Jaringan',
  scope: 'Semua Site',
  asset_types: ['Router', 'Switch', 'Firewall'],
  metric: 'cpu_utilization',
  comparator: '>',
  threshold: 90,
  duration_min: 5,
  severity: 'critical'
}), AR({
  code: 'AR-002',
  name: 'CPU Warning Router Jakarta',
  scope: 'Jakarta Pusat',
  asset_types: ['Router'],
  metric: 'cpu_utilization',
  comparator: '>',
  threshold: 80,
  duration_min: 10,
  severity: 'warning'
}), AR({
  code: 'AR-003',
  name: 'CPU Warning Server',
  scope: 'Semua Site',
  asset_types: ['Server'],
  metric: 'cpu_utilization',
  comparator: '>',
  threshold: 85,
  duration_min: 10,
  severity: 'warning',
  exclude: ['AST-012']
}), AR({
  code: 'AR-004',
  name: 'Interface Down',
  scope: 'Semua Site',
  asset_types: ['Router', 'Switch', 'Firewall'],
  metric: 'interface_status',
  comparator: '!=',
  threshold_value: 'up',
  duration_min: 2,
  severity: 'critical'
}), AR({
  code: 'AR-005',
  name: 'Disk Kritis Server',
  scope: 'Semua Site',
  asset_types: ['Server'],
  metric: 'disk_usage_percent',
  comparator: '>',
  threshold: 90,
  duration_min: 5,
  severity: 'critical'
}), AR({
  code: 'AR-006',
  name: 'BGP Peer Down',
  scope: 'Semua Site',
  asset_types: ['Router', 'Firewall'],
  metric: 'bgp_peer_state',
  comparator: '==',
  threshold_value: 'not_established',
  duration_min: 1,
  severity: 'critical'
}), AR({
  code: 'AR-007',
  name: 'Memory Warning Jakarta',
  scope: 'Jakarta Pusat',
  metric: 'memory_usage_percent',
  comparator: '>',
  threshold: 80,
  duration_min: 10,
  severity: 'warning'
}), AR({
  code: 'AR-008',
  name: 'Memory Warning Router & Server',
  scope: 'Semua Site',
  asset_types: ['Router', 'Server'],
  metric: 'memory_usage_percent',
  comparator: '>',
  threshold: 85,
  duration_min: 10,
  severity: 'warning'
}), AR({
  code: 'AR-009',
  name: 'Perangkat Tidak Merespons',
  scope: 'Semua Site',
  metric: 'device_unreachable',
  severity: 'critical'
}), AR({
  code: 'AR-010',
  name: 'Idle Kendaraan > 2 Jam',
  domain: 'FLEET',
  scope: 'Semua Armada',
  metric: 'idle_duration',
  comparator: '>',
  threshold: 120,
  duration_min: 1,
  severity: 'info',
  enabled: false
})]);
const AUDIT = withT([{
  action: 'asset.update',
  object_id: 'AST-012',
  detail: 'Lifecycle diubah ke eol',
  ts: '2026-07-08T10:12:00Z',
  actor_user: 'Siti Rahayu'
}, {
  action: 'ticket.create',
  object_id: 'INC-001',
  detail: 'Tiket P0 dibuat dari alert',
  ts: '2026-07-09T07:15:00Z',
  actor_user: 'system'
}, {
  action: 'user.login',
  object_id: 'USR-001',
  detail: 'Login berhasil',
  ts: '2026-07-09T08:12:00Z',
  actor_user: 'Emma Parson'
}]);

// ── Retail (ESTHINK) ────────────────────────────────────────────────────────
const RETAIL_ALERTS = withT([{
  code: 'RET-001',
  zone: 'Kasir Zona A',
  type: 'Antrean Panjang',
  detail: '8 orang menunggu > 15 menit',
  ts: '12:10',
  severity: 'critical'
}, {
  code: 'RET-002',
  zone: 'Display Utama',
  type: 'Kepadatan Tinggi',
  detail: 'Densitas 78%',
  ts: '12:05',
  severity: 'warning'
}, {
  code: 'RET-003',
  zone: 'Fitting Room',
  type: 'Dwell Rendah',
  detail: 'Konversi turun 12%',
  ts: '11:40',
  severity: 'warning'
}]);
const ZONES = withT([{
  code: 'Z1',
  name: 'Entrance',
  type: 'entrance',
  x: 10,
  y: 10,
  w: 22,
  h: 22
}, {
  code: 'Z2',
  name: 'Display Utama',
  type: 'display',
  x: 38,
  y: 12,
  w: 26,
  h: 24
}, {
  code: 'Z3',
  name: 'F&B Corner',
  type: 'fnb',
  x: 10,
  y: 40,
  w: 24,
  h: 22
}, {
  code: 'Z4',
  name: 'Fitting Room',
  type: 'service',
  x: 40,
  y: 42,
  w: 20,
  h: 20
}, {
  code: 'Z5',
  name: 'Kasir Zona A',
  type: 'checkout',
  x: 66,
  y: 14,
  w: 20,
  h: 26
}, {
  code: 'Z6',
  name: 'Kasir Zona B',
  type: 'checkout',
  x: 66,
  y: 46,
  w: 20,
  h: 20
}]);
const ZONE_METRICS = withT([{
  zone_code: 'Z1',
  visitors: 420,
  dwell_sec: 65,
  density_pct: 30
}, {
  zone_code: 'Z2',
  visitors: 610,
  dwell_sec: 180,
  density_pct: 72
}, {
  zone_code: 'Z3',
  visitors: 280,
  dwell_sec: 340,
  density_pct: 44
}, {
  zone_code: 'Z4',
  visitors: 150,
  dwell_sec: 420,
  density_pct: 38
}, {
  zone_code: 'Z5',
  visitors: 390,
  dwell_sec: 210,
  density_pct: 81
}, {
  zone_code: 'Z6',
  visitors: 240,
  dwell_sec: 150,
  density_pct: 35
}]);

// ── Finance settings (one row) ──────────────────────────────────────────────
const FINANCE_SETTINGS_NST = [{
  tenant_id: 't5',
  fuel_price_idr: 13500,
  toll_idr_per_trip: 0,
  downtime_rate_crit_idr: 18000000,
  downtime_rate_high_idr: 6000000,
  downtime_rate_norm_idr: 1500000
}];
const FINANCE_SETTINGS = withT([{
  fuel_price_idr: 13500,
  toll_idr_per_trip: 0,
  downtime_rate_crit_idr: 18000000,
  downtime_rate_high_idr: 6000000,
  downtime_rate_norm_idr: 1500000,
  idle_wacc_pct: 10.0,
  mttr_target_hours: 2.0,
  mttr_actual_hours: 4.2,
  mttr_incidents_mtd: 6,
  mttr_cost_idr_per_hour: 9500000,
  idle_threshold_days: 30
}]);

// ── analytics_series (chart/series keys) ────────────────────────────────────
const SERIES = (key, points) => ({
  tenant_id: T,
  key,
  points
});
const ANALYTICS_SERIES = [
// Hasil penemuan LLDP/CDP per site. `site` dibawa dari agent yang memeriksa —
// node BUKAN selalu aset: tetangga di sisi ISP terlihat lewat LLDP tapi tidak
// pernah terdaftar di Asset Registry. `registered:false` menandainya, dan
// justru itu sinyal aturan ke-3 (lldp_remote_chassis_id di luar daftar aset).
SERIES('topo.nodes', [{
  id: 'core',
  label: 'JKT-CORE-01',
  type: 'router',
  status: 'up',
  ip: '10.0.0.1',
  uptime: '182d',
  vendor: 'Cisco',
  cpu: 34,
  mem: 41,
  x: 440,
  y: 160,
  group: 'Core Network',
  site: 'Jakarta Pusat',
  registered: true
}, {
  id: 'fw1',
  label: 'FW-JKT-01',
  type: 'fw',
  status: 'up',
  ip: '10.1.0.1',
  uptime: '120d',
  vendor: 'Fortinet',
  cpu: 28,
  mem: 55,
  x: 250,
  y: 250,
  group: 'Core Network',
  site: 'Jakarta Pusat',
  registered: true
}, {
  id: 'fw2',
  label: 'FW-JKT-02',
  type: 'fw',
  status: 'warn',
  ip: '10.1.0.2',
  uptime: '96d',
  vendor: 'Fortinet',
  cpu: 92,
  mem: 88,
  x: 640,
  y: 250,
  group: 'Core Network',
  site: 'Jakarta Pusat',
  registered: true
}, {
  id: 'dsw1',
  label: 'DSW-JKT-01',
  type: 'switch',
  status: 'up',
  ip: '10.2.0.1',
  uptime: '88d',
  vendor: 'Cisco',
  cpu: 12,
  mem: 30,
  x: 170,
  y: 360,
  group: 'Edge Network',
  site: 'Jakarta Pusat',
  registered: true
}, {
  id: 'dsw3',
  label: 'DSW-JKT-03',
  type: 'switch',
  status: 'down',
  ip: '10.2.0.3',
  uptime: '—',
  vendor: 'Cisco',
  cpu: null,
  mem: null,
  x: 330,
  y: 360,
  group: 'Edge Network',
  site: 'Jakarta Pusat',
  registered: true
}, {
  id: 'srv1',
  label: 'SRV-JKT-APP-01',
  type: 'server',
  status: 'up',
  ip: '10.4.0.10',
  uptime: '240d',
  vendor: 'Dell',
  cpu: 62,
  mem: 70,
  x: 560,
  y: 360,
  group: 'Edge Network',
  site: 'Jakarta Pusat',
  registered: true
}, {
  id: 'ups1',
  label: 'UPS-JKT-DC1',
  type: 'ups',
  status: 'up',
  ip: '10.0.9.9',
  uptime: '365d',
  vendor: 'APC',
  cpu: null,
  mem: null,
  x: 80,
  y: 250,
  group: 'Core Network',
  site: 'Jakarta Pusat',
  registered: true
},
// Tetangga LLDP yang TIDAK ada di Asset Registry — sisi ISP. chassis_id
// terbaca, tapi perangkatnya bukan milik kita.
{
  id: 'nb-tlkm',
  label: 'TLKM-PE-JKT-04',
  type: 'router',
  status: 'up',
  ip: '103.28.14.1',
  uptime: '—',
  vendor: '—',
  cpu: null,
  mem: null,
  x: 300,
  y: 60,
  group: 'Core Network',
  site: 'Jakarta Pusat',
  registered: false,
  chassis_id: '00:1b:0d:aa:17:40'
}, {
  id: 'nb-bzn',
  label: 'BIZNET-AGG-02',
  type: 'router',
  status: 'up',
  ip: '103.47.132.9',
  uptime: '—',
  vendor: '—',
  cpu: null,
  mem: null,
  x: 600,
  y: 60,
  group: 'Core Network',
  site: 'Jakarta Pusat',
  registered: false,
  chassis_id: 'f8:1a:67:3c:02:11'
},
// Surabaya: discovery sudah melaporkan dua node.
{
  id: 'sby-rtr',
  label: 'RTR-SBY-01',
  type: 'router',
  status: 'up',
  ip: '10.30.0.1',
  uptime: '140d',
  vendor: 'Cisco',
  cpu: 41,
  mem: 38,
  x: 440,
  y: 180,
  group: 'Core Network',
  site: 'Surabaya',
  registered: true
}, {
  id: 'sby-sw',
  label: 'DSW-SBY-03',
  type: 'switch',
  status: 'up',
  ip: '10.30.2.3',
  uptime: '77d',
  vendor: 'Cisco',
  cpu: 18,
  mem: 26,
  x: 440,
  y: 320,
  group: 'Edge Network',
  site: 'Surabaya',
  registered: true
},
// Bandung: site ketiga. Dibuat lebih lengkap daripada Surabaya supaya
// penetapan root punya lebih dari satu calon yang masuk akal — router
// memegang tepi WAN, firewall memegang jalur internet cadangan.
{
  id: 'bdg-rtr',
  label: 'RTR-BDG-01',
  type: 'router',
  status: 'up',
  ip: '10.40.0.1',
  uptime: '96d',
  vendor: 'Cisco',
  cpu: 37,
  mem: 44,
  x: 440,
  y: 150,
  group: 'Core Network',
  site: 'Bandung',
  registered: true
}, {
  id: 'bdg-fw',
  label: 'FW-BDG-01',
  type: 'fw',
  status: 'up',
  ip: '10.41.0.1',
  uptime: '96d',
  vendor: 'Fortinet',
  cpu: 51,
  mem: 63,
  x: 260,
  y: 260,
  group: 'Core Network',
  site: 'Bandung',
  registered: true
}, {
  id: 'bdg-sw1',
  label: 'DSW-BDG-01',
  type: 'switch',
  status: 'up',
  ip: '10.42.0.1',
  uptime: '88d',
  vendor: 'Cisco',
  cpu: 16,
  mem: 28,
  x: 180,
  y: 370,
  group: 'Edge Network',
  site: 'Bandung',
  registered: true
}, {
  id: 'bdg-sw2',
  label: 'DSW-BDG-02',
  type: 'switch',
  status: 'warn',
  ip: '10.42.0.2',
  uptime: '21d',
  vendor: 'Cisco',
  cpu: 84,
  mem: 79,
  x: 400,
  y: 370,
  group: 'Edge Network',
  site: 'Bandung',
  registered: true
}, {
  id: 'bdg-ap',
  label: 'AP-BDG-F2-01',
  type: 'ap',
  status: 'up',
  ip: '10.43.0.11',
  uptime: '54d',
  vendor: 'Ubiquiti',
  cpu: 22,
  mem: 35,
  x: 620,
  y: 370,
  group: 'Edge Network',
  site: 'Bandung',
  registered: true
}, {
  id: 'bdg-ups',
  label: 'UPS-BDG-01',
  type: 'ups',
  status: 'up',
  ip: '10.40.9.9',
  uptime: '301d',
  vendor: 'APC',
  cpu: null,
  mem: null,
  x: 620,
  y: 260,
  group: 'Core Network',
  site: 'Bandung',
  registered: true
},
// Tetangga LLDP sisi ISP — terbaca discovery, bukan milik kita.
{
  id: 'bdg-nb',
  label: 'LINTAS-PE-BDG-02',
  type: 'router',
  status: 'up',
  ip: '103.52.8.1',
  uptime: '—',
  vendor: '—',
  cpu: null,
  mem: null,
  x: 440,
  y: 40,
  group: 'Core Network',
  site: 'Bandung',
  registered: false
},
// Cikarang: site keempat. Jalur keluarnya ganda — MPLS ke Jakarta lewat
// RTR-CKR-01 dan internet cadangan lewat FW-CKR-01 — dan tepi cadangan itu
// sedang putus, yang di sisi operasional muncul sebagai tiket INC-008.
{
  id: 'ckr-rtr',
  label: 'RTR-CKR-01',
  type: 'router',
  status: 'up',
  ip: '10.50.0.1',
  uptime: '112d',
  vendor: 'Cisco',
  cpu: 46,
  mem: 52,
  x: 440,
  y: 150,
  group: 'Core Network',
  site: 'Cikarang',
  registered: true
}, {
  id: 'ckr-fw',
  label: 'FW-CKR-01',
  type: 'fw',
  status: 'warn',
  ip: '10.51.0.1',
  uptime: '112d',
  vendor: 'Fortinet',
  cpu: 58,
  mem: 67,
  x: 250,
  y: 260,
  group: 'Core Network',
  site: 'Cikarang',
  registered: true
}, {
  id: 'ckr-sw1',
  label: 'DSW-CKR-01',
  type: 'switch',
  status: 'up',
  ip: '10.52.0.1',
  uptime: '74d',
  vendor: 'Cisco',
  cpu: 21,
  mem: 33,
  x: 170,
  y: 370,
  group: 'Edge Network',
  site: 'Cikarang',
  registered: true
}, {
  id: 'ckr-sw2',
  label: 'DSW-CKR-02',
  type: 'switch',
  status: 'up',
  ip: '10.52.0.2',
  uptime: '74d',
  vendor: 'Cisco',
  cpu: 29,
  mem: 37,
  x: 400,
  y: 370,
  group: 'Edge Network',
  site: 'Cikarang',
  registered: true
}, {
  id: 'ckr-ap',
  label: 'AP-CKR-P1-01',
  type: 'ap',
  status: 'up',
  ip: '10.53.0.11',
  uptime: '38d',
  vendor: 'Ubiquiti',
  cpu: 17,
  mem: 29,
  x: 620,
  y: 370,
  group: 'Edge Network',
  site: 'Cikarang',
  registered: true
}, {
  id: 'ckr-ups',
  label: 'UPS-CKR-01',
  type: 'ups',
  status: 'up',
  ip: '10.50.9.9',
  uptime: '212d',
  vendor: 'APC',
  cpu: null,
  mem: null,
  x: 620,
  y: 260,
  group: 'Core Network',
  site: 'Cikarang',
  registered: true
},
// Dua tetangga LLDP sisi ISP. Yang kedua inilah jalur yang sedang turun.
{
  id: 'ckr-nb1',
  label: 'TLKM-PE-CKR-07',
  type: 'router',
  status: 'up',
  ip: '103.28.41.1',
  uptime: '—',
  vendor: '—',
  cpu: null,
  mem: null,
  x: 330,
  y: 40,
  group: 'Core Network',
  site: 'Cikarang',
  registered: false,
  chassis_id: '00:1b:0d:c4:51:08'
}, {
  id: 'ckr-nb2',
  label: 'CBN-AGG-CKR-01',
  type: 'router',
  status: 'down',
  ip: '202.158.6.9',
  uptime: '—',
  vendor: '—',
  cpu: null,
  mem: null,
  x: 100,
  y: 150,
  group: 'Core Network',
  site: 'Cikarang',
  registered: false,
  chassis_id: '0c:8d:db:71:3a:62'
},
// Perangkat UNMANAGED — hanya MAC yang terbaca dari tabel FDB switch, tanpa
// identitas LLDP dan tanpa polling. `seen_on` = switch tempat MAC terlihat.
// Vendor diturunkan dari awalan MAC (OUI).
...[['bc:24:11:9c:98:a3', 'Proxmox', '10.2.0.41', 'Gi1/0/12', '2 mnt lalu'], ['bc:24:11:4e:02:a1', 'Proxmox', '10.2.0.42', 'Gi1/0/13', '2 mnt lalu'], ['bc:24:11:7d:61:0c', 'Proxmox', null, 'Gi1/0/14', '5 mnt lalu'], ['00:60:2e:11:8a:3f', 'Cyclades', null, 'Gi1/0/20', '1 jam lalu'], ['84:39:be:20:5c:d2', 'Shenzhen', '10.2.0.77', 'Gi1/0/31', '8 mnt lalu'], ['10:82:86:aa:31:07', 'Luxshare', null, 'Gi1/0/33', '3 mnt lalu'], ['44:19:b6:02:9e:51', 'Hikvision', '10.2.5.21', 'Gi1/0/40', '1 mnt lalu'], ['44:19:b6:02:9e:58', 'Hikvision', '10.2.5.22', 'Gi1/0/41', '1 mnt lalu']].map(([mac, vendor, ip, port, last], i) => ({
  id: `um-jkt-${i + 1}`,
  label: `unmanaged:mac:${mac}`,
  mac,
  type: 'unknown',
  status: 'unknown',
  ip,
  vendor,
  port,
  last_seen: last,
  seen_on: 'dsw1',
  managed: false,
  registered: false,
  uptime: '—',
  cpu: null,
  mem: null,
  group: 'Edge Network',
  site: 'Jakarta Pusat'
})), ...[['3c:52:82:10:7a:11', 'HP', '10.42.0.60', 'Gi1/0/5', '4 mnt lalu'], ['3c:52:82:10:7a:19', 'HP', null, 'Gi1/0/6', '4 mnt lalu'], ['f0:9f:c2:33:01:aa', 'Ubiquiti', null, 'Gi1/0/22', '12 mnt lalu']].map(([mac, vendor, ip, port, last], i) => ({
  id: `um-bdg-${i + 1}`,
  label: `unmanaged:mac:${mac}`,
  mac,
  type: 'unknown',
  status: 'unknown',
  ip,
  vendor,
  port,
  last_seen: last,
  seen_on: 'bdg-sw1',
  managed: false,
  registered: false,
  uptime: '—',
  cpu: null,
  mem: null,
  group: 'Edge Network',
  site: 'Bandung'
})),
// Satu perangkat unmanaged di port LAN FW-JKT-01 — tampil sendiri, tidak dikelompokkan.
{
  id: 'um-jkt-fw',
  label: 'unmanaged:mac:bc:24:11:9c:98:77',
  mac: 'bc:24:11:9c:98:77',
  type: 'unknown',
  status: 'unknown',
  ip: '10.1.0.50',
  vendor: 'Proxmox',
  port: 'port7',
  last_seen: '1 mnt lalu',
  seen_on: 'fw1',
  managed: false,
  registered: false,
  uptime: '—',
  cpu: null,
  mem: null,
  group: 'Core Network',
  site: 'Jakarta Pusat'
},
// Aset terdaftar yang BELUM punya link — discovery tidak menemukan
// tetangganya (LLDP/CDP mati atau tidak didukung).
{
  id: 'iso-edge',
  label: 'RTR-JKT-EDGE-02',
  type: 'router',
  status: 'up',
  ip: '10.0.0.2',
  uptime: '45d',
  vendor: 'MikroTik',
  cpu: 18,
  mem: 22,
  x: 0,
  y: 0,
  group: 'Core Network',
  site: 'Jakarta Pusat',
  registered: true
}, {
  id: 'iso-pve',
  label: 'PVE-JKT-L2-01',
  type: 'server',
  status: 'unknown',
  ip: '10.4.0.31',
  uptime: '—',
  vendor: 'Proxmox',
  cpu: null,
  mem: null,
  x: 0,
  y: 0,
  group: 'Core Network',
  site: 'Jakarta Pusat',
  registered: true
},
// Aplikasi bukan perangkat jaringan — tidak ditampilkan di topologi.
{
  id: 'app-portal',
  label: 'Portal Pelanggan',
  type: 'app',
  status: 'up',
  ip: '—',
  uptime: '—',
  vendor: '—',
  cpu: null,
  mem: null,
  x: 0,
  y: 0,
  group: 'Core Network',
  site: 'Jakarta Pusat',
  registered: true
}]), SERIES('topo.links', [{
  from: 'core',
  to: 'fw1',
  util: 45,
  status: 'up',
  latency: 4,
  bw: 1000
}, {
  from: 'core',
  to: 'fw2',
  util: 88,
  status: 'warn',
  latency: 120,
  bw: 1000
}, {
  from: 'fw1',
  to: 'dsw1',
  util: 22,
  status: 'up',
  latency: 2,
  bw: 1000
}, {
  from: 'fw1',
  to: 'dsw3',
  util: 0,
  status: 'down',
  latency: null,
  bw: 1000
}, {
  from: 'fw2',
  to: 'srv1',
  util: 64,
  status: 'up',
  latency: 3,
  bw: 1000
}, {
  from: 'ups1',
  to: 'fw1',
  util: 10,
  status: 'up',
  latency: 1,
  bw: 100
},
// Link ke tetangga yang belum terdaftar — inilah jalur keluar yang terlihat
// LLDP sebelum ada yang menetapkan tepi WAN.
{
  from: 'nb-tlkm',
  to: 'core',
  util: 91,
  status: 'up',
  latency: 8,
  bw: 1000
}, {
  from: 'nb-bzn',
  to: 'core',
  util: 71,
  status: 'up',
  latency: 11,
  bw: 300
}, {
  from: 'sby-rtr',
  to: 'sby-sw',
  util: 34,
  status: 'up',
  latency: 2,
  bw: 1000
}, {
  from: 'bdg-nb',
  to: 'bdg-rtr',
  util: 76,
  status: 'up',
  latency: 9,
  bw: 500
}, {
  from: 'bdg-rtr',
  to: 'bdg-fw',
  util: 52,
  status: 'up',
  latency: 3,
  bw: 1000
}, {
  from: 'bdg-rtr',
  to: 'bdg-ups',
  util: 8,
  status: 'up',
  latency: 1,
  bw: 100
}, {
  from: 'bdg-fw',
  to: 'bdg-sw1',
  util: 31,
  status: 'up',
  latency: 2,
  bw: 1000
}, {
  from: 'bdg-fw',
  to: 'bdg-sw2',
  util: 87,
  status: 'warn',
  latency: 46,
  bw: 1000
}, {
  from: 'bdg-sw2',
  to: 'bdg-ap',
  util: 19,
  status: 'up',
  latency: 3,
  bw: 1000
}, {
  from: 'ckr-nb1',
  to: 'ckr-rtr',
  util: 68,
  status: 'up',
  latency: 7,
  bw: 500
}, {
  from: 'ckr-nb2',
  to: 'ckr-fw',
  util: 0,
  status: 'down',
  latency: null,
  bw: 200
}, {
  from: 'ckr-rtr',
  to: 'ckr-fw',
  util: 49,
  status: 'up',
  latency: 3,
  bw: 1000
}, {
  from: 'ckr-rtr',
  to: 'ckr-ups',
  util: 7,
  status: 'up',
  latency: 1,
  bw: 100
}, {
  from: 'ckr-fw',
  to: 'ckr-sw1',
  util: 36,
  status: 'up',
  latency: 2,
  bw: 1000
}, {
  from: 'ckr-fw',
  to: 'ckr-sw2',
  util: 41,
  status: 'up',
  latency: 3,
  bw: 1000
}, {
  from: 'ckr-sw2',
  to: 'ckr-ap',
  util: 14,
  status: 'up',
  latency: 3,
  bw: 1000
}]), SERIES('fleet.telemetry', [{
  id: 'B 9012 JMT',
  driver: 'Budi Santoso',
  status: 'moving',
  lat: 358,
  lon: 252,
  speed: 62,
  fuel: 78,
  engine: 'on',
  last: 'baru saja',
  city: 'Jakarta',
  dtc: null
}, {
  id: 'B 3344 JMT',
  driver: 'Andi Pratama',
  status: 'moving',
  lat: 398,
  lon: 272,
  speed: 44,
  fuel: 54,
  engine: 'on',
  last: '1m',
  city: 'Bandung',
  dtc: null
}, {
  id: 'D 5566 JMT',
  driver: 'Rina Wijaya',
  status: 'idle',
  lat: 398,
  lon: 272,
  speed: 0,
  fuel: 31,
  engine: 'on',
  last: '3m',
  city: 'Bandung',
  dtc: null
}, {
  id: 'L 7788 JMT',
  driver: 'Slamet Riyadi',
  status: 'moving',
  lat: 510,
  lon: 248,
  speed: 71,
  fuel: 66,
  engine: 'on',
  last: 'baru saja',
  city: 'Surabaya',
  dtc: null
}, {
  id: 'B 1122 JMT',
  driver: 'Dewi Lestari',
  status: 'offline',
  lat: 358,
  lon: 252,
  speed: 0,
  fuel: 12,
  engine: 'off',
  last: '1j',
  city: 'Jakarta',
  dtc: 'P0301'
}, {
  id: 'DD 3300 JMT',
  driver: 'Joko Susilo',
  status: 'idle',
  lat: 642,
  lon: 265,
  speed: 0,
  fuel: 48,
  engine: 'on',
  last: '8m',
  city: 'Makassar',
  dtc: null
}, {
  id: 'B 4455 JMT',
  driver: 'Agus Salim',
  status: 'moving',
  lat: 358,
  lon: 252,
  speed: 55,
  fuel: 83,
  engine: 'on',
  last: 'baru saja',
  city: 'Jakarta',
  dtc: null
}, {
  id: 'BK 6677 JMT',
  driver: 'Hendra Gunawan',
  status: 'offline',
  lat: 138,
  lon: 95,
  speed: 0,
  fuel: 5,
  engine: 'off',
  last: '2j',
  city: 'Medan',
  dtc: 'P0128'
}]), SERIES('fleet.alerts', [{
  ts: '12:10',
  sev: 'down',
  id: 'B 1122 JMT',
  msg: 'Kendaraan offline — GPS hilang'
}, {
  ts: '11:50',
  sev: 'warn',
  id: 'BK 6677 JMT',
  msg: 'BBM rendah (5%)'
}, {
  ts: '11:30',
  sev: 'warn',
  id: 'D 5566 JMT',
  msg: 'Idle > 30 menit'
}]), SERIES('anomaly.series', Array.from({
  length: 13
}, (_, i) => ({
  t: `${8 + Math.floor(i / 2)}:${i % 2 ? '30' : '00'}`,
  v: i < 8 ? 42 + i * 2 : 60 + (i - 8) * 12
}))), SERIES('cap.consumers', [{
  name: 'SRV-JKT-APP-01',
  cpu: 68,
  mem: 88,
  disk: 84
}, {
  name: 'SRV-JKT-APP-02',
  cpu: 12,
  mem: 20,
  disk: 30
}, {
  name: 'SRV-SBY-01',
  cpu: 45,
  mem: 52,
  disk: 45
}, {
  name: 'FW-JKT-02',
  cpu: 92,
  mem: 88,
  disk: 40
}, {
  name: 'RTR-SBY-01',
  cpu: 41,
  mem: 38,
  disk: 22
}]),
// WAN per aset — satu baris per interface WAN di perangkat yang membawanya.
// Angka Mbps adalah rata-rata 5 menit terakhir; peak = tertinggi 7 hari.
// WAN per aset — satu baris per interface WAN di perangkat yang membawanya.
// Angka Mbps adalah rata-rata 5 menit terakhir; peak = tertinggi 7 hari.
//
// `signals` = bukti yang dikumpulkan probe agent untuk MENYARANKAN interface
// ini sebagai tepi WAN, memakai kode aturan hasil eksplorasi Nazmi (7 Okt):
// ip_global, nexthop_global, lldp_remote_unknown. Saran saja — keputusan tetap
// milik user. Gi0/0/2 sengaja bersinyal lemah, dan port1 FW sengaja tanpa
// sinyal kunci untuk memperagakan status Perlu Ditinjau.
SERIES('cap.wan', [{
  asset: 'AST-001',
  device: 'JKT-CORE-01',
  site: 'Jakarta Pusat',
  iface: 'Gi0/0/0',
  link: 'WAN JKT–SBY (MPLS)',
  provider: 'Telkom',
  capacity: 1000,
  in_mbps: 862,
  out_mbps: 910,
  peak_mbps: 968,
  trend: '+3,0%/mgg',
  signals: ['ip_global', 'nexthop_global', 'default_route', 'isp_oui', 'desc_match']
}, {
  asset: 'AST-001',
  device: 'JKT-CORE-01',
  site: 'Jakarta Pusat',
  iface: 'Gi0/0/1',
  link: 'WAN JKT–BDG (MPLS)',
  provider: 'Lintasarta',
  capacity: 500,
  in_mbps: 288,
  out_mbps: 311,
  peak_mbps: 402,
  trend: '+0,9%/mgg',
  signals: ['nexthop_global', 'isp_oui', 'desc_match']
}, {
  asset: 'AST-001',
  device: 'JKT-CORE-01',
  site: 'Jakarta Pusat',
  iface: 'Gi0/0/2',
  link: 'Internet DIA',
  provider: 'Biznet',
  capacity: 300,
  in_mbps: 214,
  out_mbps: 66,
  peak_mbps: 281,
  trend: '+1,4%/mgg',
  signals: ['desc_match']
}, {
  asset: 'AST-002',
  device: 'FW-JKT-01',
  site: 'Jakarta Pusat',
  iface: 'port1',
  link: 'Internet backup',
  provider: 'Indosat',
  capacity: 200,
  in_mbps: 18,
  out_mbps: 9,
  peak_mbps: 44,
  trend: '-0,2%/mgg',
  signals: ['isp_oui', 'desc_match']
}, {
  asset: 'AST-009',
  device: 'RTR-SBY-01',
  site: 'Surabaya',
  iface: 'Gi0/0/0',
  link: 'WAN SBY–JKT (MPLS)',
  provider: 'Telkom',
  capacity: 1000,
  in_mbps: 905,
  out_mbps: 858,
  peak_mbps: 971,
  trend: '+3,0%/mgg',
  signals: ['ip_global', 'nexthop_global', 'lldp_remote_unknown', 'default_route', 'isp_oui', 'desc_match']
}, {
  asset: 'AST-009',
  device: 'RTR-SBY-01',
  site: 'Surabaya',
  iface: 'Gi0/0/1',
  link: 'Internet DIA',
  provider: 'MyRepublic',
  capacity: 200,
  in_mbps: 97,
  out_mbps: 31,
  peak_mbps: 151,
  trend: '+0,5%/mgg',
  signals: ['ip_global', 'desc_match']
}, {
  asset: 'AST-019',
  device: 'RTR-BDG-01',
  site: 'Bandung',
  iface: 'Gi0/0/0',
  link: 'WAN BDG–JKT (MPLS)',
  provider: 'Lintasarta',
  capacity: 500,
  in_mbps: 388,
  out_mbps: 361,
  peak_mbps: 462,
  trend: '+2,1%/mgg',
  signals: ['ip_global', 'nexthop_global', 'lldp_remote_unknown', 'default_route', 'isp_oui', 'desc_match']
}, {
  asset: 'AST-019',
  device: 'RTR-BDG-01',
  site: 'Bandung',
  iface: 'Gi0/0/1',
  link: 'Internet DIA',
  provider: 'Biznet',
  capacity: 300,
  in_mbps: 142,
  out_mbps: 58,
  peak_mbps: 221,
  trend: '+1,2%/mgg',
  signals: ['ip_global', 'desc_match']
}, {
  asset: 'AST-020',
  device: 'FW-BDG-01',
  site: 'Bandung',
  iface: 'port1',
  link: 'Internet backup',
  provider: 'Indosat',
  capacity: 200,
  in_mbps: 24,
  out_mbps: 11,
  peak_mbps: 52,
  trend: '-0,4%/mgg',
  signals: ['isp_oui', 'desc_match']
}, {
  asset: 'AST-024',
  device: 'RTR-CKR-01',
  site: 'Cikarang',
  iface: 'Gi0/0/0',
  link: 'WAN CKR–JKT (MPLS)',
  provider: 'Telkom',
  capacity: 500,
  in_mbps: 342,
  out_mbps: 318,
  peak_mbps: 433,
  trend: '+2,6%/mgg',
  signals: ['ip_global', 'nexthop_global', 'lldp_remote_unknown', 'default_route', 'isp_oui', 'desc_match']
}, {
  asset: 'AST-024',
  device: 'RTR-CKR-01',
  site: 'Cikarang',
  iface: 'Gi0/0/1',
  link: 'Internet DIA',
  provider: 'Biznet',
  capacity: 300,
  in_mbps: 131,
  out_mbps: 49,
  peak_mbps: 198,
  trend: '+1,0%/mgg',
  signals: ['ip_global', 'desc_match']
},
// Tepi cadangan yang sedang putus — trafiknya nol, tapi interface-nya tetap
// terbaca sebagai kandidat WAN. Inilah yang dilaporkan tiket INC-008.
{
  asset: 'AST-025',
  device: 'FW-CKR-01',
  site: 'Cikarang',
  iface: 'port1',
  link: 'Internet backup',
  provider: 'CBN',
  capacity: 200,
  in_mbps: 0,
  out_mbps: 0,
  peak_mbps: 0,
  trend: '—',
  signals: ['isp_oui', 'desc_match']
}]), SERIES('cap.series', [{
  m: 'Jul',
  cpu: 58,
  mem: 72,
  disk: 80
}, {
  m: 'Aug',
  cpu: 61,
  mem: 75,
  disk: 82
}, {
  m: 'Sep',
  cpu: 64,
  mem: 78,
  disk: 85
}, {
  m: 'Oct',
  cpu: 67,
  mem: 82,
  disk: 88
}, {
  m: 'Nov',
  cpu: 70,
  mem: 86,
  disk: 91
}, {
  m: 'Dec',
  cpu: 73,
  mem: 90,
  disk: 95
}]), SERIES('fleet.fin.series', [{
  m: 'Des',
  fuel: 52,
  maint: 18,
  total: 78
}, {
  m: 'Jan',
  fuel: 55,
  maint: 20,
  total: 83
}, {
  m: 'Feb',
  fuel: 49,
  maint: 22,
  total: 79
}, {
  m: 'Mar',
  fuel: 58,
  maint: 19,
  total: 85
}, {
  m: 'Apr',
  fuel: 61,
  maint: 24,
  total: 92
}, {
  m: 'Mei',
  fuel: 57,
  maint: 21,
  total: 88
}]), SERIES('fleet.budget', [{
  cat: 'BBM',
  budget: 90000000
}, {
  cat: 'Pemeliharaan',
  budget: 30000000
}, {
  cat: 'Tol & Retribusi',
  budget: 12000000
}]), SERIES('fleet.trips', [{
  trip_id: 'TRIP-001',
  vehicle: 'B 9012 JMT',
  driver: 'Budi Santoso',
  origin: 'Jakarta',
  destination: 'Bandung',
  date: '2026-05-20',
  distance_km: 150,
  liters: 18,
  fuel_cost: 243000,
  toll_cost: 85000,
  total_cost: 328000
}, {
  trip_id: 'TRIP-002',
  vehicle: 'B 3344 JMT',
  driver: 'Andi Pratama',
  origin: 'Jakarta',
  destination: 'Bogor',
  date: '2026-05-20',
  distance_km: 58,
  liters: 6,
  fuel_cost: 81000,
  toll_cost: 30000,
  total_cost: 111000
}, {
  trip_id: 'TRIP-003',
  vehicle: 'L 7788 JMT',
  driver: 'Slamet Riyadi',
  origin: 'Surabaya',
  destination: 'Malang',
  date: '2026-05-19',
  distance_km: 95,
  liters: 12,
  fuel_cost: 162000,
  toll_cost: 45000,
  total_cost: 207000
}, {
  trip_id: 'TRIP-004',
  vehicle: 'D 5566 JMT',
  driver: 'Rina Wijaya',
  origin: 'Bandung',
  destination: 'Cianjur',
  date: '2026-05-19',
  distance_km: 62,
  liters: 7,
  fuel_cost: 94500,
  toll_cost: 0,
  total_cost: 94500
}, {
  trip_id: 'TRIP-005',
  vehicle: 'B 4455 JMT',
  driver: 'Agus Salim',
  origin: 'Jakarta',
  destination: 'Bekasi',
  date: '2026-05-18',
  distance_km: 40,
  liters: 5,
  fuel_cost: 67500,
  toll_cost: 22000,
  total_cost: 89500
}]), SERIES('ip.pool', [{
  ip: '10.0.0.1',
  subnet: '10.0.0.0/24',
  hostname: 'jkt-core-01',
  device: 'JKT-CORE-01',
  type: 'Router',
  site: 'Jakarta Pusat',
  group: 'Core Network',
  status: 'used',
  last_seen: '1m ago'
}, {
  ip: '10.1.0.1',
  subnet: '10.1.0.0/24',
  hostname: 'fw-jkt-01',
  device: 'FW-JKT-01',
  type: 'Firewall',
  site: 'Jakarta Pusat',
  group: 'Core Network',
  status: 'used',
  last_seen: '1m ago'
}, {
  ip: '10.1.0.2',
  subnet: '10.1.0.0/24',
  hostname: 'fw-jkt-02',
  device: 'FW-JKT-02',
  type: 'Firewall',
  site: 'Jakarta Pusat',
  group: 'Core Network',
  status: 'used',
  last_seen: '30s ago'
}, {
  ip: '10.2.0.1',
  subnet: '10.2.0.0/24',
  hostname: 'dsw-jkt-01',
  device: 'DSW-JKT-01',
  type: 'Switch',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'used',
  last_seen: '1m ago'
}, {
  ip: '10.2.0.50',
  subnet: '10.2.0.0/24',
  hostname: '—',
  device: '—',
  type: '—',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'available',
  last_seen: '—'
}, {
  ip: '10.4.0.10',
  subnet: '10.4.0.0/24',
  hostname: 'srv-app-01',
  device: 'SRV-JKT-APP-01',
  type: 'Server',
  site: 'Jakarta Pusat',
  group: 'Edge Network',
  status: 'used',
  last_seen: '30s ago'
}, {
  ip: '10.10.0.1',
  subnet: '10.10.0.0/24',
  hostname: 'rtr-sby-01',
  device: 'RTR-SBY-01',
  type: 'Router',
  site: 'Surabaya',
  group: 'Core Network',
  status: 'used',
  last_seen: '2m ago'
}, {
  ip: '10.10.0.9',
  subnet: '10.10.0.0/24',
  hostname: '—',
  device: '—',
  type: '—',
  site: 'Surabaya',
  group: 'Core Network',
  status: 'reserved',
  last_seen: '—'
}]), SERIES('ip.unregistered', [{
  ip: '10.2.0.117',
  subnet: '10.2.0.0/24',
  mac: 'A4:5E:60:12:9C:31',
  last_seen: '5m ago',
  vendor: 'Apple'
}, {
  ip: '10.2.0.203',
  subnet: '10.2.0.0/24',
  mac: 'DC:A6:32:8F:2B:14',
  last_seen: '12m ago',
  vendor: 'Raspberry Pi'
}, {
  ip: '10.3.0.88',
  subnet: '10.3.0.0/24',
  mac: 'F0:9F:C2:41:AA:07',
  last_seen: '1h ago',
  vendor: 'Ubiquiti'
}, {
  ip: '10.4.0.150',
  subnet: '10.4.0.0/24',
  mac: '00:1B:44:11:3A:B7',
  last_seen: '3h ago',
  vendor: 'Unknown'
}]), SERIES('ssl.certs', [{
  domain: 'portal.lintastol.test',
  issuer: 'DigiCert',
  type: 'EV',
  issued: '2025-08-01',
  expiry: '2026-08-01',
  days_left: 33
}, {
  domain: 'api.lintastol.test',
  issuer: "Let's Encrypt",
  type: 'DV',
  issued: '2026-05-01',
  expiry: '2026-07-30',
  days_left: 31
}, {
  domain: 'noc.lintastol.test',
  issuer: 'DigiCert',
  type: 'OV',
  issued: '2026-06-20',
  expiry: '2026-07-05',
  days_left: 6
}, {
  domain: 'vpn.lintastol.test',
  issuer: 'Sectigo',
  type: 'OV',
  issued: '2025-06-01',
  expiry: '2026-06-25',
  days_left: -4
}, {
  domain: 'mail.lintastol.test',
  issuer: 'DigiCert',
  type: 'OV',
  issued: '2025-12-01',
  expiry: '2026-12-01',
  days_left: 155
}, {
  domain: 'cdn.lintastol.test',
  issuer: "Let's Encrypt",
  type: 'DV',
  issued: '2026-06-01',
  expiry: '2026-08-30',
  days_left: 62
}]), SERIES('lumora.hourly', Array.from({
  length: 12
}, (_, i) => ({
  t: `${9 + i}:00`,
  v: Math.round(80 + Math.sin(i / 2) * 60 + i * 8)
}))), SERIES('lumora.funnel', [{
  name: 'Kunjungan',
  value: 1842,
  fill: '#5821B6'
}, {
  name: 'Browsing',
  value: 1240,
  fill: '#7C5BD6'
}, {
  name: 'Interaksi',
  value: 620,
  fill: '#818CF8'
}, {
  name: 'Pembelian',
  value: 288,
  fill: '#2DD4BF'
}]), SERIES('lumora.topzones', [{
  zone: 'Display Utama',
  visitors: 610,
  dwell: '3m 00s',
  conv: '34%',
  revenue: 'Rp 24 jt',
  status: 'queue'
}, {
  zone: 'Kasir Zona A',
  visitors: 390,
  dwell: '3m 30s',
  conv: '—',
  revenue: 'Rp 18 jt',
  status: 'queue'
}, {
  zone: 'F&B Corner',
  visitors: 280,
  dwell: '5m 40s',
  conv: '28%',
  revenue: 'Rp 12 jt',
  status: 'normal'
}, {
  zone: 'Entrance',
  visitors: 420,
  dwell: '1m 05s',
  conv: '—',
  revenue: '—',
  status: 'normal'
}, {
  zone: 'Fitting Room',
  visitors: 150,
  dwell: '7m 00s',
  conv: '18%',
  revenue: 'Rp 6 jt',
  status: 'low'
}])];

// ── Seri grafik PT Andalan Solusi (t5) ───────────────────────────────────
// Angka tren dalam juta rupiah, sejalan dengan jumlah biaya per kendaraan di
// FLEET_FIN_NST untuk bulan berjalan (BBM ±11,2 jt · pemeliharaan 8,0 jt).
const SERIES_NST = (key, points) => ({
  tenant_id: 't5',
  key,
  points
});
const ANALYTICS_SERIES_NST = [SERIES_NST('fleet.fin.series', [{
  m: 'Des',
  fuel: 9.8,
  maint: 6.4,
  total: 18.4
}, {
  m: 'Jan',
  fuel: 10.4,
  maint: 7.1,
  total: 19.6
}, {
  m: 'Feb',
  fuel: 9.2,
  maint: 6.8,
  total: 17.9
}, {
  m: 'Mar',
  fuel: 11.0,
  maint: 7.6,
  total: 20.8
}, {
  m: 'Apr',
  fuel: 11.9,
  maint: 8.4,
  total: 22.4
}, {
  m: 'Mei',
  fuel: 11.2,
  maint: 8.0,
  total: 21.7
}]),
// Budget bulanan armada Andalan. Realisasinya tidak ikut disimpan di sini —
// halaman menghitungnya sendiri dari biaya per kendaraan.
SERIES_NST('fleet.budget', [{
  cat: 'BBM',
  budget: 12000000
}, {
  cat: 'Pemeliharaan',
  budget: 7500000
}, {
  cat: 'Tol & Retribusi',
  budget: 3000000
}]), SERIES_NST('fleet.trips', [{
  trip_id: 'NST-TRIP-001',
  vehicle: 'D 1209 NST',
  driver: 'Bagus Nugroho',
  origin: 'Bandung',
  destination: 'Jakarta',
  date: '2026-05-21',
  distance_km: 151,
  liters: 14.2,
  fuel_cost: 191700,
  toll_cost: 84000,
  total_cost: 310700
}, {
  trip_id: 'NST-TRIP-002',
  vehicle: 'D 2317 NST',
  driver: 'Sinta Rahayu',
  origin: 'Bandung',
  destination: 'Cirebon',
  date: '2026-05-21',
  distance_km: 132,
  liters: 11.4,
  fuel_cost: 153900,
  toll_cost: 62000,
  total_cost: 250900
}, {
  trip_id: 'NST-TRIP-003',
  vehicle: 'D 4428 NST',
  driver: 'Toni Gunawan',
  origin: 'Bandung',
  destination: 'Garut',
  date: '2026-05-20',
  distance_km: 64,
  liters: 6.5,
  fuel_cost: 87750,
  toll_cost: 0,
  total_cost: 122750
}, {
  trip_id: 'NST-TRIP-004',
  vehicle: 'D 5531 NST',
  driver: 'Lestari Puspa',
  origin: 'Bandung',
  destination: 'Tasikmalaya',
  date: '2026-05-20',
  distance_km: 109,
  liters: 11.8,
  fuel_cost: 159300,
  toll_cost: 0,
  total_cost: 209300
}, {
  trip_id: 'NST-TRIP-005',
  vehicle: 'D 6642 NST',
  driver: 'Rahmat Hidayat',
  origin: 'Bandung',
  destination: 'Sukabumi',
  date: '2026-05-19',
  distance_km: 96,
  liters: 11.6,
  fuel_cost: 156600,
  toll_cost: 0,
  total_cost: 201600
}, {
  trip_id: 'NST-TRIP-006',
  vehicle: 'D 7753 NST',
  driver: 'Nur Aisyah',
  origin: 'Bandung',
  destination: 'Purwakarta',
  date: '2026-05-19',
  distance_km: 71,
  liters: 5.8,
  fuel_cost: 78300,
  toll_cost: 28000,
  total_cost: 131300
}, {
  trip_id: 'NST-TRIP-007',
  vehicle: 'D 8864 NST',
  driver: 'Wawan Setiawan',
  origin: 'Bandung',
  destination: 'Semarang',
  date: '2026-05-18',
  distance_km: 345,
  liters: 46.2,
  fuel_cost: 623700,
  toll_cost: 196000,
  total_cost: 879700
}, {
  trip_id: 'NST-TRIP-008',
  vehicle: 'D 9975 NST',
  driver: 'Dimas Prakoso',
  origin: 'Bandung',
  destination: 'Yogyakarta',
  date: '2026-05-18',
  distance_km: 280,
  liters: 40.9,
  fuel_cost: 552150,
  toll_cost: 151000,
  total_cost: 778150
}, {
  trip_id: 'NST-TRIP-009',
  vehicle: 'D 1186 NST',
  driver: 'Fitri Handayani',
  origin: 'Bandung',
  destination: 'Cimahi',
  date: '2026-05-17',
  distance_km: 12,
  liters: 0.9,
  fuel_cost: 12150,
  toll_cost: 0,
  total_cost: 27150
}, {
  trip_id: 'NST-TRIP-010',
  vehicle: 'D 2297 NST',
  driver: 'Yudi Saputra',
  origin: 'Bandung',
  destination: 'Lembang',
  date: '2026-05-17',
  distance_km: 18,
  liters: 1.6,
  fuel_cost: 21600,
  toll_cost: 0,
  total_cost: 36600
}])];
function buildStore() {
  return {
    tenants: [{
      id: 't1',
      name: 'PT Lintas Tol Tbk',
      code: 'JM'
    }, {
      id: 't2',
      name: 'PJR Polda Metro Jaya',
      code: 'PJR'
    }, {
      id: 't3',
      name: 'Mandiri Taspen Finance',
      code: 'MTF'
    }, {
      id: 't4',
      name: 'KRI Indonesia',
      code: 'KRI'
    }, {
      id: 't5',
      name: 'PT Andalan Solusi',
      code: 'NST'
    }, {
      id: 't6',
      name: 'PT Arunika Multi Industri',
      code: 'ARK'
    }],
    assets: ASSETS,
    asset_financials: ASSET_FIN,
    downtime_events: DOWNTIME,
    sla_contracts: SLA,
    vehicles: VEHICLES,
    drivers: [...DRIVERS, ...DRIVERS_NST],
    fleet_financials: [...FLEET_FIN, ...FLEET_FIN_NST],
    roles: [...ROLES, ...ROLES_ESTHINK, ...ROLES_ESOPT_ONLY, ...ROLES_WAVE2],
    app_users: [...USERS, ...USERS_OTHER, ...USERS_ESTHINK, ...USERS_ESOPT_ONLY, ...USERS_WAVE2],
    tickets: TICKETS,
    ticket_timeline: TIMELINE,
    maintenance_plans: MAINTENANCE_PLANS,
    trips: TRIPS,
    device_alerts: DEVICE_ALERTS,
    capacity_resources: CAPACITY,
    ai_anomalies: AI_ANOMALIES,
    ai_insights: AI_INSIGHTS,
    reports: REPORTS,
    report_schedules: REPORT_SCHEDULES,
    audit_log: AUDIT,
    retail_alerts: RETAIL_ALERTS,
    zones: ZONES,
    zone_metrics: ZONE_METRICS,
    finance_settings: [...FINANCE_SETTINGS, ...FINANCE_SETTINGS_NST],
    analytics_series: [...ANALYTICS_SERIES, ...ANALYTICS_SERIES_NST],
    // tabel lain yang mungkin di-query — kosong agar tidak error.
    sites: withT([
    // hier_name = node SITE di Hierarki Lokasi yang diwakili site ini. Inilah
    // sambungan rantai Agent → Site → Hierarki. Makassar sengaja dibiarkan
    // kosong sebagai contoh site yang belum dipetakan.
    {
      code: 'ST-001',
      site_code: 'JKT-01',
      name: 'Jakarta Pusat',
      address: 'Jl. Medan Merdeka',
      city: 'Jakarta Pusat',
      tz: 'WIB (UTC+7)',
      lat: -6.1751,
      lon: 106.8272,
      asset_count: 8,
      active: true,
      hier_name: 'Site Jakarta Pusat',
      geofence: true,
      geofence_radius_m: 600
    }, {
      code: 'ST-002',
      site_code: 'BDG-01',
      name: 'Bandung',
      address: 'Jl. Asia Afrika',
      city: 'Bandung',
      tz: 'WIB (UTC+7)',
      lat: -6.9175,
      lon: 107.6191,
      asset_count: 5,
      active: true,
      hier_name: 'Site Bandung'
    }, {
      code: 'ST-003',
      site_code: 'SBY-01',
      name: 'Surabaya',
      address: 'Jl. Tunjungan',
      city: 'Surabaya',
      tz: 'WIB (UTC+7)',
      lat: -7.2575,
      lon: 112.7521,
      asset_count: 4,
      active: true,
      hier_name: 'Site Surabaya',
      geofence: true,
      geofence_radius_m: 800
    }, {
      code: 'ST-004',
      site_code: 'CKR-01',
      name: 'Cikarang',
      address: 'Kawasan Industri',
      city: 'Cikarang',
      tz: 'WIB (UTC+7)',
      lat: -6.2617,
      lon: 107.1526,
      asset_count: 6,
      active: true,
      hier_name: 'Site Cikarang'
    }, {
      code: 'ST-005',
      site_code: 'MKS-01',
      name: 'Makassar',
      address: 'Jl. Boulevard',
      city: 'Makassar',
      tz: 'WITA (UTC+8)',
      lat: -5.1477,
      lon: 119.4327,
      asset_count: 3,
      active: true
    }]),
    alert_rules: ALERT_RULES,
    maintenance_windows: withT([
    // Maintenance core router 15 Mei 01:00–05:00 WIB (sama dengan alert ALT-009).
    // Kontrak "Core Network Availability" mengecualikan 4 jam ini dari jam
    // terjadwal — sebelumnya diketik sebagai angka maintenance_hours di kontrak.
    {
      code: 'MW-004',
      name: 'Upgrade firmware JKT-CORE-01',
      module: 'IT',
      target_code: 'AST-001',
      scope: 'AST-001',
      from_ts: '2026-05-14T18:00:00Z',
      to_ts: '2026-05-14T22:00:00Z',
      status: 'completed',
      done_at: '2026-05-15'
    }, {
      code: 'MW-001',
      name: 'Upgrade firmware FW-JKT-02',
      module: 'IT',
      target_code: 'AST-003',
      scope: 'AST-003',
      budget_idr: 350000,
      from_ts: '2026-10-12T01:00:00Z',
      to_ts: '2026-10-12T04:00:00Z',
      status: 'completed',
      actual_cost_idr: 350000,
      done_at: '2026-10-12'
    }, {
      code: 'MW-002',
      name: 'Servis berkala Hino Ranger',
      module: 'FLEET',
      target_code: 'VH-001',
      scope: 'Armada',
      budget_idr: 2500000,
      from_ts: '2026-10-18T01:00:00Z',
      to_ts: '2026-10-18T10:00:00Z',
      status: 'completed',
      actual_cost_idr: 2800000,
      done_at: '2026-10-18'
    }, {
      code: 'MW-003',
      name: 'Ganti oli Isuzu Giga',
      module: 'FLEET',
      target_code: 'VH-004',
      scope: 'Armada',
      budget_idr: 900000,
      from_ts: '2026-11-20T01:00:00Z',
      to_ts: '2026-11-20T05:00:00Z',
      status: 'upcoming'
    },
    // Contoh panel Detail (PRD v1.3): jadwal yang diperpanjang dua kali, lalu lewat → Perlu Ditutup.
    {
      code: 'MW-005',
      name: 'Penggantian UPS ruang server',
      module: 'IT',
      target_code: 'AST-002',
      scope: 'AST-002',
      budget_idr: 4500000,
      from_ts: '2026-11-10T01:00:00Z',
      to_ts: '2026-11-15T10:00:00Z',
      status: 'upcoming',
      created_by: 'Affri',
      created_at: '2026-11-06T03:00:00Z',
      history: [{
        type: 'created',
        ts: '2026-11-06T03:00:00Z',
        actor: 'Affri'
      }, {
        type: 'extended',
        ts: '2026-11-12T08:30:00Z',
        actor: 'Affri',
        old_to: '2026-11-12T10:00:00Z',
        new_to: '2026-11-13T10:00:00Z',
        reason: 'Baterai pengganti belum tiba dari vendor'
      }, {
        type: 'extended',
        ts: '2026-11-13T07:15:00Z',
        actor: 'Agung',
        old_to: '2026-11-13T10:00:00Z',
        new_to: '2026-11-15T10:00:00Z',
        reason: 'Uji beban gagal, perlu penggantian modul inverter'
      }]
    },
    // Contoh pembatalan: jadwal dibuat untuk kendaraan yang salah.
    {
      code: 'MW-006',
      name: 'Servis rem Mitsubishi Fuso',
      module: 'FLEET',
      target_code: 'VH-002',
      scope: 'Armada',
      budget_idr: 1200000,
      from_ts: '2026-11-14T01:00:00Z',
      to_ts: '2026-11-16T10:00:00Z',
      status: 'cancelled',
      created_by: 'Affri',
      created_at: '2026-11-11T02:00:00Z',
      cancelled_at: '2026-11-14T04:20:00Z',
      cancelled_by: 'Affri',
      cancel_reason: 'Kendaraan yang dipilih keliru, seharusnya VH-003',
      history: [{
        type: 'created',
        ts: '2026-11-11T02:00:00Z',
        actor: 'Affri'
      }, {
        type: 'cancelled',
        ts: '2026-11-14T04:20:00Z',
        actor: 'Affri',
        reason: 'Kendaraan yang dipilih keliru, seharusnya VH-003'
      }]
    }]),
    integrations: INTEGRATIONS,
    backup_jobs: BACKUP_JOBS,
    dr_plans: [],
    servers: [],
    apps: [],
    topology_links: [],
    vehicle_telemetry: [],
    fleet_alerts: [],
    zone_flows: [],
    queues: [],
    queue_spikes: [],
    journey_patterns: [],
    retail_recos: []
  };
}
});
