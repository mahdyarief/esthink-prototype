esp.define("lib/machines.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.STATE_SOURCES = exports.MACHINE_STATE_KEYS = exports.MACHINE_STATES = void 0;
exports.addMachine = addMachine;
exports.loadMachines = loadMachines;
exports.machineStateBucket = exports.machineStateBadge = void 0;
exports.removeMachine = removeMachine;
exports.saveMachines = saveMachines;
exports.updateMachine = updateMachine;
// ============================================================================
// Machine Registry (Manufacturing) — master mesin per tenant (localStorage).
// Fungsi seperti Asset Registry: CRUD identitas/kapasitas/siklus/criticality/
// lifecycle/strategi maintenance/connector/state. .
// ============================================================================
const KEY = tid => `atlasone_machines_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'm' + Math.random().toString(36).slice(2, 9);
const SEED = [{
  code: 'MC-EXTR-01',
  name: 'Extruder 90mm',
  cap: '420 kg/j',
  cycle: '—',
  crit: 'Tinggi',
  age: '4 th',
  maint: 'CBM',
  conn: 'OPC-UA',
  state: 'RUNNING'
}, {
  code: 'MC-INJ-02',
  name: 'Injection 250T',
  cap: '180 shot/j',
  cycle: '12,4 s',
  crit: 'Tinggi',
  age: '6 th',
  maint: 'PM',
  conn: 'Modbus TCP',
  state: 'MINOR_STOP'
}, {
  code: 'MC-CNC-03',
  name: 'CNC Mill 5-axis',
  cap: '—',
  cycle: '320 s',
  crit: 'Sedang',
  age: '3 th',
  maint: 'CBM',
  conn: 'MQTT',
  state: 'RUNNING'
}, {
  code: 'MC-PACK-04',
  name: 'Case Packer',
  cap: '60 cs/j',
  cycle: '—',
  crit: 'Sedang',
  age: '5 th',
  maint: 'PM',
  conn: '—',
  state: 'SETUP'
}, {
  code: 'MC-WELD-05',
  name: 'Robot Welder',
  cap: '—',
  cycle: '45 s',
  crit: 'Tinggi',
  age: '9 th',
  maint: 'CBM',
  conn: 'OPC-UA',
  state: 'BREAKDOWN'
}, {
  code: 'MC-ASSY-06',
  name: 'Assembly Cell',
  cap: '120 pcs/j',
  cycle: '30 s',
  crit: 'Sedang',
  age: '6 th',
  maint: 'PM',
  conn: 'Modbus TCP',
  state: 'MAINTENANCE'
}];

// Enum machine state FR-MFG-005 (16 status). `bucket` = pengelompokan untuk
// Wallboard: up (produktif/siap), warn (tidak produktif tetapi terencana atau
// sementara), down (berhenti tidak terencana / rusak / dalam perbaikan).
const MACHINE_STATES = exports.MACHINE_STATES = [['OFF', 'badge-unknown', 'down'], ['STANDBY', 'badge-info', 'warn'], ['READY', 'badge-up', 'up'], ['RUNNING', 'badge-up', 'up'], ['IDLE', 'badge-warn', 'warn'], ['SETUP', 'badge-cyan', 'warn'], ['CHANGEOVER', 'badge-cyan', 'warn'], ['CLEANING', 'badge-cyan', 'warn'], ['STARVED', 'badge-warn', 'warn'], ['BLOCKED', 'badge-warn', 'warn'], ['MINOR_STOP', 'badge-warn', 'warn'], ['PLANNED_STOP', 'badge-info', 'warn'], ['UNPLANNED_STOP', 'badge-critical', 'down'], ['ALARM', 'badge-critical', 'down'], ['BREAKDOWN', 'badge-critical', 'down'], ['MAINTENANCE', 'badge-info', 'down']];
const MACHINE_STATE_KEYS = exports.MACHINE_STATE_KEYS = MACHINE_STATES.map(s => s[0]);
const machineStateBadge = k => MACHINE_STATES.find(s => s[0] === k)?.[1] || '';
exports.machineStateBadge = machineStateBadge;
const machineStateBucket = k => MACHINE_STATES.find(s => s[0] === k)?.[2] || 'warn';
// Sumber status (FR-MFG-005: sumber & versi rule disimpan).
exports.machineStateBucket = machineStateBucket;
const STATE_SOURCES = exports.STATE_SOURCES = ['Manual (operator)', 'Rule telemetry v1', 'MES/SCADA'];
function loadMachines(tid) {
  try {
    const raw = localStorage.getItem(KEY(tid));
    if (raw) {
      const a = JSON.parse(raw);
      if (Array.isArray(a)) return a;
    }
  } catch {}
  const seeded = SEED.map(s => ({
    id: uid(),
    ...s
  }));
  saveMachines(tid, seeded);
  return seeded;
}
function saveMachines(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addMachine(tid, m) {
  const next = [...loadMachines(tid), {
    id: uid(),
    ...m
  }];
  saveMachines(tid, next);
  return next;
}
function updateMachine(tid, id, patch) {
  const next = loadMachines(tid).map(m => m.id === id ? {
    ...m,
    ...patch
  } : m);
  saveMachines(tid, next);
  return next;
}
function removeMachine(tid, id) {
  const next = loadMachines(tid).filter(m => m.id !== id);
  saveMachines(tid, next);
  return next;
}
});
