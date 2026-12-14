esp.define("lib/esthinkAlerts.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.canSeeAlert = exports.addRule = void 0;
exports.esthinkAccess = esthinkAccess;
exports.findAlert = void 0;
exports.logEsthinkAudit = logEsthinkAudit;
exports.useEsthinkRules = exports.useEsthinkAlerts = exports.useDeletedRules = exports.updateRule = exports.removeRule = exports.patchAlert = void 0;
var _react = require("react");
var _esthinkData = require("./esthinkData");
var _permissions = require("./permissions");
// ============================================================================
// Status alert & aturan ESTHINK bersama (PRD ESTHINK Alert & Actions v1.4).
// Inbox, Alert Rules, Live Operations, Overview, dan Ticketing membaca sumber
// yang sama, supaya Acknowledge/Resolve & perubahan aturan tidak hilang saat
// pindah halaman. Di produk data ini berasal dari server.
// ============================================================================

// Alert hanya punya tiga status; status lama di data contoh dipetakan.
const normStatus = s => s === 'in_progress' || s === 'reopened' ? 'acknowledged' : s === 'closed' ? 'resolved' : s;
let state = {
  alerts: _esthinkData.ALERTS.map(a => ({
    ...a,
    status: normStatus(a.status),
    history: []
  })),
  rules: _esthinkData.ALERT_RULES_LIB.map(r => ({
    version: 1,
    ...r
  })),
  deletedRules: []
};
const listeners = new Set();
const set = next => {
  state = {
    ...state,
    ...next
  };
  listeners.forEach(l => l());
};
const subscribe = l => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const useEsthinkAlerts = () => (0, _react.useSyncExternalStore)(subscribe, () => state.alerts);
exports.useEsthinkAlerts = useEsthinkAlerts;
const useEsthinkRules = () => (0, _react.useSyncExternalStore)(subscribe, () => state.rules);
exports.useEsthinkRules = useEsthinkRules;
const useDeletedRules = () => (0, _react.useSyncExternalStore)(subscribe, () => state.deletedRules);
exports.useDeletedRules = useDeletedRules;
const findAlert = id => state.alerts.find(a => a.id === id) || null;
exports.findAlert = findAlert;
const patchAlert = (id, p) => set({
  alerts: state.alerts.map(a => a.id === id ? {
    ...a,
    ...p
  } : a)
});
exports.patchAlert = patchAlert;
const addRule = r => set({
  rules: [...state.rules, {
    version: 1,
    ...r
  }]
});
exports.addRule = addRule;
const updateRule = (id, p) => set({
  rules: state.rules.map(r => r.id === id ? {
    ...r,
    ...p
  } : r)
});
exports.updateRule = updateRule;
const removeRule = id => {
  const r = state.rules.find(x => x.id === id);
  set({
    rules: state.rules.filter(x => x.id !== id),
    deletedRules: r ? [...state.deletedRules, r.name] : state.deletedRules
  });
};

/** Baris Audit Log ESTHINK untuk aksi alert, eskalasi, dan perubahan aturan. */
exports.removeRule = removeRule;
function logEsthinkAudit(user, action, object, detail) {
  const ts = new Date().toISOString().slice(0, 16).replace('T', ' ');
  _esthinkData.AUDIT_LOG.unshift({
    id: `A-${Date.now().toString().slice(-6)}`,
    ts,
    actor: user?.name || 'Pengguna',
    role: user?.esthinkRole ? _permissions.ESTHINK_ROLE_PRESETS[user.esthinkRole]?.label : 'Pengguna',
    action,
    object,
    detail
  });
}

/**
 * Hak akses halaman Alert & Actions untuk satu pengguna.
 * inbox: 'edit' | 'view' | null · rules: 'manage' | 'view' | null
 * Akun tanpa role ESTHINK diperlakukan sebagai Organization Admin.
 */
function esthinkAccess(user) {
  const key = user?.esthinkRole || 'org_admin';
  const perms = _permissions.ESTHINK_ROLE_PRESETS[key]?.perms || {};
  const a = perms.es_alerts,
    r = perms.es_rules;
  return {
    inbox: a === 'edit' || a === 'full' ? 'edit' : a === 'view' ? 'view' : null,
    rules: r === 'full' ? 'manage' : r === 'view' ? 'view' : null,
    outlets: user?.outlets || null,
    // null = semua outlet
    coreOnly: key === 'it_viewer' // IT Viewer: hanya kesehatan data
  };
}
const canSeeAlert = (alert, access) => {
  if (access.outlets && !access.outlets.includes(alert.outletId)) return false;
  if (access.coreOnly && !/Core/.test(alert.ruleVersion || '')) return false;
  return true;
};
exports.canSeeAlert = canSeeAlert;
});
