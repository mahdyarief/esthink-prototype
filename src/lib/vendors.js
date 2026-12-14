esp.define("lib/vendors.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.typeNeedsVendor = exports.supportOf = exports.VENDORS_BY_TYPE = exports.SUPPORT = void 0;
exports.vendorsForType = vendorsForType;
// ============================================================================
// Vendor Master — daftar vendor per tipe aset.
//
// Kolom Vendor sebelumnya input teks bebas, sehingga "Cisco", "CISCO", dan
// "Cisco Systems" tersimpan sebagai tiga vendor berbeda dan laporan per vendor
// tidak bisa dipercaya. Di sini vendor dikunci ke daftar, dan daftarnya menyempit
// mengikuti TIPE aset yang dipilih — merek firewall tidak muncul saat mendaftar
// server, dan sebaliknya.
//
// `support` menandai kedalaman dukungan, bukan sekadar merek yang dikenal:
//   full — ada integrasi khusus (mis. config backup Cisco/Fortinet)
//   snmp — dipantau lewat SNMP standar, tanpa kode per-vendor
//   api  — butuh API/kanal vendor sendiri (cloud controller, iDRAC/iLO, dsb.)
// ============================================================================

const SUPPORT = exports.SUPPORT = {
  full: {
    label: 'Integrasi penuh',
    tone: 'var(--up)'
  },
  snmp: {
    label: 'SNMP standar',
    tone: 'var(--cyan)'
  },
  api: {
    label: 'Perlu API vendor',
    tone: 'var(--warn)'
  }
};
const V = (name, support) => ({
  name,
  support
});

// Urutan sengaja mengikuti seberapa sering ditemui di lapangan, bukan alfabet —
// vendor yang paling mungkin dipilih ada di atas.
const VENDORS_BY_TYPE = exports.VENDORS_BY_TYPE = {
  Router: [V('Cisco', 'full'), V('Huawei', 'snmp'), V('MikroTik', 'snmp'), V('Juniper', 'snmp'), V('Aruba', 'snmp')],
  Switch: [V('Cisco', 'full'), V('Huawei', 'snmp'), V('MikroTik', 'snmp'), V('Juniper', 'snmp'), V('Aruba', 'snmp'), V('Ruijie', 'snmp')],
  Firewall: [V('Fortinet', 'full'), V('Palo Alto', 'api'), V('Cisco', 'full'), V('Sophos', 'api'), V('Sangfor', 'api')],
  AP: [V('Aruba', 'snmp'), V('Ubiquiti', 'api'), V('Cisco Meraki', 'api'), V('Ruckus', 'snmp'), V('MikroTik', 'snmp'), V('TP-Link Omada', 'api')],
  Server: [V('Dell', 'api'), V('HPE', 'api'), V('Lenovo', 'api'), V('Supermicro', 'api'), V('Huawei', 'snmp')],
  Storage: [V('Dell EMC', 'api'), V('NetApp', 'api'), V('Synology', 'snmp'), V('QNAP', 'snmp'), V('Huawei', 'snmp')],
  UPS: [V('APC', 'snmp'), V('Eaton', 'snmp'), V('Vertiv', 'snmp'), V('ICA', 'snmp')],
  // Aplikasi/service tidak punya merek perangkat — vendor tidak ditanyakan.
  Application: []
};

/**
 * Daftar vendor untuk satu tipe aset. `current` disisipkan bila nilainya belum
 * ada di master (data lama, mis. "HP") supaya penyuntingan tidak diam-diam
 * mengganti vendor aset yang sudah terdaftar.
 */
function vendorsForType(type, current = '') {
  const list = VENDORS_BY_TYPE[type] || [];
  const cur = String(current || '').trim();
  if (cur && !list.some(v => v.name === cur)) {
    return [...list, {
      name: cur,
      support: 'snmp',
      legacy: true
    }];
  }
  return list;
}

/** true bila tipe aset memang memerlukan vendor (Application tidak). */
const typeNeedsVendor = type => (VENDORS_BY_TYPE[type] || []).length > 0 || type !== 'Application';
exports.typeNeedsVendor = typeNeedsVendor;
const supportOf = (type, name) => (VENDORS_BY_TYPE[type] || []).find(v => v.name === name)?.support || null;
exports.supportOf = supportOf;
});
