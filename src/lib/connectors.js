esp.define("lib/connectors.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.PRD_PROTOCOLS = exports.PATTERNS = exports.CONN_STATUS = void 0;
exports.addConnector = addConnector;
exports.defaultPattern = exports.connectorsFor = void 0;
exports.fmtRun = fmtRun;
exports.isMvpProtocol = void 0;
exports.loadConnectors = loadConnectors;
exports.nextConnectorCode = nextConnectorCode;
exports.removeConnector = removeConnector;
exports.saveConnectors = saveConnectors;
exports.testConnector = testConnector;
exports.updateConnector = updateConnector;
var _deviceProfiles = require("./deviceProfiles");
// ============================================================================
// Connector Registry (FR-SPF-008, PRD §12) — sumber data per domain, per tenant
// (localStorage). Satu registry dipakai Manufacturing, Healthcare, Building.
//
// Aturan PRD yang dijaga di sini:
//   • Seluruh connector read-only/inbound — tidak ada write-back (§12.3).
//   • Secret TIDAK disimpan; yang disimpan hanya referensi ID ke secret store.
//   • Status: Sehat · Alert · Gagal · Dinonaktifkan, beserta eksekusi terakhir,
//     error, jumlah rekaman diproses & ditolak (Connector Health).
//   • Connector Healthcare wajib punya field allow-list (data minimization).
// ============================================================================

const KEY = tid => `atlasone_connectors_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'c' + Math.random().toString(36).slice(2, 9);
const CONN_STATUS = exports.CONN_STATUS = {
  healthy: {
    l: 'Sehat',
    c: 'badge-up'
  },
  alert: {
    l: 'Alert',
    c: 'badge-warn'
  },
  failed: {
    l: 'Gagal',
    c: 'badge-critical'
  },
  disabled: {
    l: 'Dinonaktifkan',
    c: 'badge-unknown'
  }
};

// Pola integrasi PRD §12.1.
const PATTERNS = exports.PATTERNS = ['Polling / pull', 'Push / webhook', 'Streaming / pub-sub', 'Agent / site collector', 'Batch file'];

// Protokol per domain menurut PRD (FR-MFG-040, FR-HC-039, FR-BLD-027). Yang di
// luar daftar MVP (deviceProfiles.PROTOCOLS_BY_DOMAIN — keputusan tertulis)
// tetap bisa dipilih tetapi ditandai post-MVP, supaya selisih PRD vs keputusan
// MVP terlihat, bukan disembunyikan.
const PRD_PROTOCOLS = exports.PRD_PROTOCOLS = {
  mfg: ['OPC-UA', 'Modbus TCP', 'Modbus RTU', 'MQTT', 'File/SFTP', 'REST API', 'Database connector', 'ONVIF/RTSP'],
  hc: ['MQTT', 'REST API', 'RTLS/RFID/BLE', 'FHIR/HL7 subset', 'Modbus TCP', 'Modbus RTU', 'File/SFTP'],
  bld: ['BACnet', 'Modbus TCP', 'Modbus RTU', 'KNX', 'ONVIF/RTSP', 'MQTT', 'REST API', 'File/SFTP']
};
const isMvpProtocol = (domain, p) => (_deviceProfiles.PROTOCOLS_BY_DOMAIN[domain] || []).includes(p);

// Pola default yang wajar per protokol (bisa diubah di form).
exports.isMvpProtocol = isMvpProtocol;
const defaultPattern = p => p === 'MQTT' ? 'Streaming / pub-sub' : p === 'File/SFTP' ? 'Batch file' : ['Modbus TCP', 'Modbus RTU', 'OPC-UA', 'BACnet', 'KNX'].includes(p) ? 'Agent / site collector' : 'Polling / pull';
exports.defaultPattern = defaultPattern;
const C = (domain, code, name, protocol, endpoint, extra = {}) => ({
  domain,
  code,
  name,
  protocol,
  pattern: defaultPattern(protocol),
  endpoint,
  secretRef: '',
  schedule: '60',
  agent: '',
  profileId: '',
  allowList: '',
  minimizationReviewed: false,
  status: 'healthy',
  lastRun: '2026-10-29T07:40:00+07:00',
  lastSuccess: '2026-10-29T07:40:00+07:00',
  lastError: '',
  records: 0,
  rejected: 0,
  ...extra
});

// Connector utilitas RS: gas medis, listrik, HVAC lewat BMS/gateway (read-only).
const HC_BMS = C('hc', 'CON-HC-004', 'BMS & gateway utilitas RS', 'Modbus TCP', '10.70.1.20:502', {
  agent: 'telegraf-jkt-01',
  records: 14220,
  allowList: 'tag_id, value, unit, ts',
  minimizationReviewed: true
});
const SEED = [C('mfg', 'CON-MFG-001', 'PLC Line Extrusion & Injection', 'OPC-UA', 'opc.tcp://10.50.20.11:4840', {
  secretRef: 'sec/mfg/opcua-cert',
  agent: 'telegraf-ckr-01',
  records: 18420
}), C('mfg', 'CON-MFG-002', 'Energy meter panel produksi', 'Modbus TCP', '10.50.20.40:502', {
  agent: 'telegraf-ckr-01',
  records: 9640,
  rejected: 12,
  status: 'alert',
  lastError: '12 register di luar rentang (scaling)'
}), C('mfg', 'CON-MFG-003', 'Sensor getaran via gateway', 'MQTT', 'mqtts://broker.plant.local:8883', {
  secretRef: 'sec/mfg/mqtt-client',
  records: 52310
}), C('mfg', 'CON-MFG-004', 'Impor production order (MES)', 'File/SFTP', 'sftp://mes.plant.local/export', {
  schedule: '3600',
  status: 'failed',
  lastSuccess: '2026-10-28T23:00:00+07:00',
  lastError: 'Checksum tidak cocok — file dipindah ke error archive'
}), C('hc', 'CON-HC-001', 'Sensor suhu kulkas vaksin & lab', 'MQTT', 'mqtts://iot.rs.local:8883', {
  secretRef: 'sec/hc/mqtt-client',
  records: 30880,
  allowList: 'device_id, temp_c, rh, door_open, ts',
  minimizationReviewed: true
}), C('hc', 'CON-HC-002', 'Lokasi alat medis (RTLS)', 'RTLS/RFID/BLE', 'https://rtls.rs.local/api/v2', {
  status: 'disabled',
  lastRun: '',
  lastSuccess: '',
  allowList: 'tag_id, zone, ts, confidence',
  minimizationReviewed: false
}), C('hc', 'CON-HC-003', 'Konteks ruang & layanan (HIS)', 'FHIR/HL7 subset', 'https://his.rs.local/fhir', {
  status: 'disabled',
  lastRun: '',
  lastSuccess: '',
  allowList: 'Location.id, Location.name, Device.id, Device.status',
  minimizationReviewed: false
}), HC_BMS, C('bld', 'CON-BLD-001', 'BMS HVAC — AHU & Chiller', 'BACnet', 'bacnet://10.60.1.10 (device 1201)', {
  agent: 'telegraf-jkt-01',
  records: 22080,
  schedule: '30'
}), C('bld', 'CON-BLD-002', 'Meter energi & panel listrik', 'Modbus TCP', '10.60.1.40:502', {
  agent: 'telegraf-jkt-01',
  records: 8760
}), C('bld', 'CON-BLD-003', 'Lighting (monitoring)', 'KNX', 'knxip://10.60.1.70:3671', {
  status: 'disabled',
  lastRun: '',
  lastSuccess: ''
}), C('bld', 'CON-BLD-004', 'Event CCTV / VMS', 'ONVIF/RTSP', 'https://vms.gedung.local/api', {
  status: 'alert',
  records: 412,
  lastError: '2 kamera offline (CAM-B2, CAM-RT)'
})];
function loadConnectors(tid) {
  try {
    const raw = localStorage.getItem(KEY(tid));
    if (raw) {
      const a = JSON.parse(raw);
      if (Array.isArray(a)) {
        // Browser lama: connector utilitas ditambahkan sekali; yang sudah dihapus tidak diisi ulang.
        const flag = `${KEY(tid)}_hcbms`;
        if (!localStorage.getItem(flag)) {
          localStorage.setItem(flag, '1');
          if (!a.some(c => c.code === HC_BMS.code)) {
            const next = [...a, {
              id: uid(),
              ...HC_BMS
            }];
            saveConnectors(tid, next);
            return next;
          }
        }
        return a;
      }
    }
  } catch {}
  const seeded = SEED.map(s => ({
    id: uid(),
    ...s
  }));
  saveConnectors(tid, seeded);
  return seeded;
}
function saveConnectors(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
const connectorsFor = (tid, domain) => loadConnectors(tid).filter(c => c.domain === domain);
exports.connectorsFor = connectorsFor;
function addConnector(tid, c) {
  const next = [...loadConnectors(tid), {
    id: uid(),
    records: 0,
    rejected: 0,
    lastRun: '',
    lastSuccess: '',
    lastError: '',
    ...c
  }];
  saveConnectors(tid, next);
  return next;
}
function updateConnector(tid, id, p) {
  const next = loadConnectors(tid).map(c => c.id === id ? {
    ...c,
    ...p
  } : c);
  saveConnectors(tid, next);
  return next;
}
function removeConnector(tid, id) {
  const next = loadConnectors(tid).filter(c => c.id !== id);
  saveConnectors(tid, next);
  return next;
}

/** Kode berikutnya per domain: CON-MFG-005, CON-HC-004, … */
function nextConnectorCode(tid, domain) {
  const pre = `CON-${domain.toUpperCase()}-`;
  const n = loadConnectors(tid).filter(c => c.code?.startsWith(pre)).map(c => Number(c.code.slice(pre.length)) || 0);
  return pre + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0');
}

/**
 * Uji koneksi (simulasi prototype): tanpa endpoint → Gagal; connector Healthcare
 * tanpa allow-list atau belum direview → Gagal (PRD §12.3); selain itu Sehat.
 * Tidak ada yang dikirim ke sistem sumber — connector hanya membaca.
 */
function testConnector(c, now = new Date()) {
  const ts = now.toISOString();
  if (!c.endpoint?.trim()) return {
    status: 'failed',
    lastRun: ts,
    lastError: 'Endpoint kosong'
  };
  if (c.domain === 'hc' && (!c.allowList?.trim() || !c.minimizationReviewed)) return {
    status: 'failed',
    lastRun: ts,
    lastError: 'Healthcare: field allow-list & data minimization review wajib sebelum aktif'
  };
  return {
    status: 'healthy',
    lastRun: ts,
    lastSuccess: ts,
    lastError: ''
  };
}

/** Ringkas waktu ISO → "29 Okt 07.40". */
function fmtRun(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}
});
