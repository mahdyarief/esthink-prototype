esp.define("lib/monitorTemplates.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.templateForType = exports.TEMPLATE_KEYS = exports.MONITOR_TEMPLATES = void 0;
// ============================================================================
// Template monitoring generic (MVP). 4 kelas perangkat: Firewall, Router,
// Switch, Access Point. Tiap template menentukan tipe + set OID (SNMP) yang
// di-poll platform. Custom template per-brand → next development.
//
// OID memakai standar MIB-2 (IF-MIB, HOST-RESOURCES-MIB) yang jalan di
// mayoritas vendor — itulah alasan generic sudah cukup untuk MVP.
// ============================================================================
const COMMON = [{
  name: 'sysUpTime',
  oid: '1.3.6.1.2.1.1.3.0'
}, {
  name: 'sysName',
  oid: '1.3.6.1.2.1.1.5.0'
}];
const CPU_MEM = [{
  name: 'cpu',
  oid: '1.3.6.1.2.1.25.3.3.1.2'
},
// hrProcessorLoad
{
  name: 'memUsed',
  oid: '1.3.6.1.2.1.25.2.3.1.6'
} // hrStorageUsed
];
const IF_TABLE = [{
  name: 'ifOperStatus',
  oid: '1.3.6.1.2.1.2.2.1.8'
}, {
  name: 'ifInOctets',
  oid: '1.3.6.1.2.1.2.2.1.10'
}, {
  name: 'ifOutOctets',
  oid: '1.3.6.1.2.1.2.2.1.16'
}];
const MONITOR_TEMPLATES = exports.MONITOR_TEMPLATES = {
  'Firewall': {
    type: 'Firewall',
    metrics: 'Sesi aktif, throughput, CPU/RAM, tunnel VPN, status HA',
    fields: [...COMMON, ...CPU_MEM, ...IF_TABLE, {
      name: 'activeSessions',
      oid: '1.3.6.1.4.1.<vendor>',
      note: 'vendor-specific (next dev)'
    }]
  },
  'Router': {
    type: 'Router',
    metrics: 'CPU/RAM, throughput interface, BGP/OSPF neighbor, latensi, uptime',
    fields: [...COMMON, ...CPU_MEM, ...IF_TABLE, {
      name: 'ifInErrors',
      oid: '1.3.6.1.2.1.2.2.1.14'
    }]
  },
  'Switch': {
    type: 'Switch',
    metrics: 'Status port, throughput per-port, error/discard, PoE, CPU/RAM',
    fields: [...COMMON, ...CPU_MEM, ...IF_TABLE, {
      name: 'ifInErrors',
      oid: '1.3.6.1.2.1.2.2.1.14'
    }, {
      name: 'ifOutDiscards',
      oid: '1.3.6.1.2.1.2.2.1.19'
    }]
  },
  'Access Point': {
    type: 'AP',
    metrics: 'Klien terkoneksi, sinyal, channel utilization, throughput, uptime',
    fields: [...COMMON, ...IF_TABLE, {
      name: 'assocClients',
      oid: '1.3.6.1.4.1.<vendor>',
      note: 'vendor-specific (next dev)'
    }]
  }
};
const TEMPLATE_KEYS = exports.TEMPLATE_KEYS = Object.keys(MONITOR_TEMPLATES);
const templateForType = t => TEMPLATE_KEYS.find(k => MONITOR_TEMPLATES[k].type === t) || null;
exports.templateForType = templateForType;
});
