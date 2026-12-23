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
exports.normStatus = normStatus;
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
const findAlert = id => state.alerts.find(a => a.id === id) || findVisibleDashboardAlert(id) || null;
exports.findAlert = findAlert;
const patchAlert = (id, p) => {
  if (state.alerts.some(a => a.id === id)) {
    set({
      alerts: state.alerts.map(a => a.id === id ? {
        ...a,
        ...p
      } : a)
    });
    return;
  }
  patchDashboardAlert(id, p);
};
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
  if (access.outlets && !outletMatchesList(alert, access.outlets)) return false;
  if (access.coreOnly && !/Core/.test(alert.ruleVersion || '')) return false;
  return true;
};
exports.canSeeAlert = canSeeAlert;

// ============================================================================
// Aturan dan alert dari dashboard (gelombang 2, kontrak F).
// Disimpan per organisasi mengikuti pola kunci simpanan bersama di biStudio.js,
// terpisah dari data contoh supaya data contoh tetap utuh.
// ============================================================================
const ALERTS_STORE_KEY = 'esthink_bi_alerts_v1';

function encScope(v) {
  return encodeURIComponent(String(v)).replace(/%/g, '-');
}
function orgTenantPart() {
  try {
    const st = typeof window !== 'undefined' && window.App && window.App.state || null;
    if (!st) return 'anon';
    const auth = st.auth || {};
    const support = st.support || null;
    const tenant = st.tenant || null;
    const part = String(support && (support.tenantId ?? support.tenantName) || tenant && (tenant.id ?? tenant.name) || st.tenantName || auth.tenant || '').trim();
    return part || 'anon';
  } catch {
    return 'anon';
  }
}
function orgStoreKey() {
  return `${ALERTS_STORE_KEY}:shared:${encScope(orgTenantPart())}`;
}
function emptyOrgStore() {
  return {
    rules: [],
    alerts: [],
    tickets: []
  };
}
function readOrgStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(orgStoreKey()) || 'null');
    if (!raw || typeof raw !== 'object') return emptyOrgStore();
    return {
      rules: Array.isArray(raw.rules) ? raw.rules : [],
      alerts: Array.isArray(raw.alerts) ? raw.alerts : [],
      tickets: Array.isArray(raw.tickets) ? raw.tickets : []
    };
  } catch {
    return emptyOrgStore();
  }
}
function writeOrgStore(store) {
  try {
    localStorage.setItem(orgStoreKey(), JSON.stringify({
      rules: store.rules || [],
      alerts: store.alerts || [],
      tickets: store.tickets || []
    }));
  } catch {
    throw new Error('Gagal menyimpan ke penyimpanan lokal. Periksa ruang penyimpanan browser lalu coba lagi.');
  }
}
function cloneValue(v) {
  try {
    return JSON.parse(JSON.stringify(v));
  } catch {
    return v;
  }
}
function currentAccountOutlets() {
  try {
    const st = typeof window !== 'undefined' && window.App && window.App.state || null;
    const auth = st && st.auth || null;
    return auth && Array.isArray(auth.outlets) ? auth.outlets.map(String) : null;
  } catch {
    return null;
  }
}
function outletCatalog() {
  return _esthinkData.OUTLETS || [];
}
function findOutlet(raw) {
  let id = '';
  let name = '';
  if (raw && typeof raw === 'object') {
    id = String(raw.id || raw.outletId || raw.value || '');
    name = String(raw.name || raw.outlet || raw.label || '');
  } else {
    const s = String(raw == null ? '' : raw).trim();
    id = s;
    name = s;
  }
  const list = outletCatalog();
  let hit = list.find(o => o && (o.id === id || o.code === id));
  if (!hit && name) hit = list.find(o => o && String(o.name).toLowerCase() === name.toLowerCase());
  if (!hit && id) hit = list.find(o => o && String(o.name).toLowerCase() === id.toLowerCase());
  if (hit) return {
    id: hit.id,
    name: hit.name
  };
  return {
    id: id || name,
    name: name || id
  };
}
function outletMatchesList(alert, outlets) {
  if (!Array.isArray(outlets) || !outlets.length) return true;
  const ids = new Set(outlets.map(String));
  const names = new Set(outlets.map(x => String(x).toLowerCase()));
  const aid = String(alert && alert.outletId || '');
  const an = String(alert && alert.outlet || '').toLowerCase();
  if (aid && ids.has(aid)) return true;
  if (an && names.has(an)) return true;
  const cat = outletCatalog();
  const hit = cat.find(o => o && (o.id === aid || String(o.name).toLowerCase() === an));
  if (hit && (ids.has(hit.id) || names.has(String(hit.name).toLowerCase()))) return true;
  return false;
}
function normalizeOutlets(outlets) {
  if (outlets == null || outlets === 'all' || outlets === 'Semua') return 'all';
  if (Array.isArray(outlets)) {
    const list = outlets.map(x => x && typeof x === 'object' ? x.id || x.outletId || x.name || x.outlet : x).filter(x => x != null && x !== '').map(String);
    return list.length ? list : 'all';
  }
  const s = String(outlets).trim();
  return !s || s === 'all' ? 'all' : [s];
}
function ruleAllowsOutlet(rule, outlet) {
  if (!outlet) return false;
  const outs = normalizeOutlets(rule && rule.outlets);
  if (outs === 'all') return true;
  return outletMatchesList({
    outletId: outlet.id,
    outlet: outlet.name
  }, outs);
}
function ruleVisibleToAccount(rule, scope) {
  if (!scope) return true;
  const outs = normalizeOutlets(rule && rule.outlets);
  if (outs === 'all') return true;
  return outs.some(x => {
    const o = findOutlet(x);
    return outletMatchesList({
      outletId: o.id,
      outlet: o.name
    }, scope);
  });
}
function normalizeSeverity(sev) {
  const s = String(sev || '').trim().toLowerCase();
  if (s === 'critical' || s === 'warning' || s === 'info') return s;
  return 'warning';
}
function toNumber(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const s = String(v == null ? '' : v).trim().replace(/,/g, '.');
  if (!s) return null;
  const n = Number(s);
  return isFinite(n) ? n : null;
}
function crossesThreshold(value, op, threshold) {
  const a = toNumber(value);
  const b = toNumber(threshold);
  if (a == null || b == null) return false;
  const o = String(op || '>').trim();
  if (o === '>') return a > b;
  if (o === '>=' || o === '≥') return a >= b;
  if (o === '<') return a < b;
  if (o === '<=' || o === '≤') return a <= b;
  if (o === '=' || o === '==') return a === b;
  if (o === '!=' || o === '<>') return a !== b;
  return a > b;
}
function formatAlertValue(v) {
  const n = toNumber(v);
  if (n == null) return String(v == null ? '' : v);
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace('.', ',');
}
function jamLabelNow() {
  try {
    return new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit'
    }).replace('.', ':') + ' WIB';
  } catch {
    return new Date().toISOString().slice(11, 16) + ' WIB';
  }
}
function nextRuleId(store) {
  let max = 0;
  (store.rules || []).forEach(r => {
    const m = /^RULE-D-(\d+)$/.exec(String(r && r.id || ''));
    if (m) max = Math.max(max, Number(m[1]));
  });
  return `RULE-D-${String(max + 1).padStart(3, '0')}`;
}
function nextAlertId(store) {
  let max = 0;
  (store.alerts || []).forEach(a => {
    const m = /^ALT-D-(\d+)$/.exec(String(a && a.id || ''));
    if (m) max = Math.max(max, Number(m[1]));
  });
  return `ALT-D-${String(max + 1).padStart(3, '0')}`;
}
function tenantIdForTickets() {
  try {
    const st = typeof window !== 'undefined' && window.App && window.App.state || null;
    const t = st && st.tenant || null;
    if (t && t.id != null) return String(t.id);
    const auth = st && st.auth || null;
    if (auth && auth.tenant) return String(auth.tenant);
  } catch {/* abaikan */}
  return orgTenantPart();
}
function nextTicketCode(store, tenantId) {
  let max = 0;
  const scan = list => {
    (list || []).forEach(t => {
      if (!t) return;
      if (tenantId != null && t.tenant_id != null && String(t.tenant_id) !== String(tenantId)) return;
      const m = /^INC-(\d+)$/.exec(String(t.code || ''));
      if (m) max = Math.max(max, Number(m[1]));
    });
  };
  scan(store.tickets);
  const mc = mockClientLib();
  if (mc && typeof mc.snapshot === 'function') scan(mc.snapshot('tickets'));
  return `INC-${String(max + 1).padStart(3, '0')}`;
}
function mockClientLib() {
  try {
    const mod = require('./mockClient');
    return mod && mod.mockClient || null;
  } catch {
    return null;
  }
}
function describeRule(rule) {
  return rule && (rule.metricName || rule.metricId || rule.dashboardName) || 'Metrik';
}
function buildDashboardTicket(rule, alert, store) {
  const tenantId = tenantIdForTickets();
  const title = `[ALERT ${alert.id}] ${alert.outlet} — ${describeRule(rule)}`.slice(0, 120);
  return {
    id: `tk-${String(alert.id).toLowerCase()}`,
    tenant_id: tenantId,
    code: nextTicketCode(store, tenantId),
    priority: 'P0',
    status: 'New',
    wo_type: 'Corrective',
    source: 'alert',
    source_ref: alert.id,
    alertId: alert.id,
    dashboardId: rule.dashboardId,
    dashboardOwner: rule.dashboardOwner || '',
    dataset: rule.dataset || '',
    title,
    assignee: null,
    team: null,
    asset: null,
    site: alert.outlet,
    created_at: new Date().toISOString(),
    created_by: 'Sistem · ESTHINK Alert',
    sla_breach: false,
    sla_due: null,
    module: 'ESTHINK',
    description: [
      `Tiket dibuat otomatis dari alert ${alert.id} (Critical).`,
      `Dashboard : ${rule.dashboardName || rule.dashboardId || '—'}`,
      `Widget    : ${rule.widgetId || '—'}`,
      `Metrik    : ${describeRule(rule)} = ${alert.current} (threshold ${rule.op} ${rule.threshold})`,
      `Outlet    : ${alert.outlet}`
    ].join('\n')
  };
}
function mirrorTicketToMock(ticket) {
  const mc = mockClientLib();
  if (!mc || typeof mc.snapshot !== 'function') return false;
  try {
    const rows = mc.snapshot('tickets') || [];
    if (rows.some(r => r && r.id === ticket.id)) return true;
    mc.from('tickets').insert(ticket).then(() => {});
    if (ticket.tenant_id != null) {
      mc.from('ticket_timeline').insert({
        id: `tl-${ticket.id}-1`,
        ticket_id: ticket.id,
        ts: new Date().toISOString(),
        actor: 'Sistem',
        type: 'alert',
        action: `Alert ${ticket.source_ref || ticket.alertId} terbit · tiket dibuat otomatis`
      }).then(() => {});
    }
    return true;
  } catch {
    return false;
  }
}
function dashboardRulesRaw() {
  return readOrgStore().rules;
}
function dashboardAlertsRaw() {
  return readOrgStore().alerts;
}
function findDashboardAlert(id) {
  const hit = readOrgStore().alerts.find(a => a && a.id === id);
  return hit || null;
}
function biStudioLib() {
  try {
    return require('./biStudio') || null;
  } catch {
    return null;
  }
}
function accountAccessContext() {
  const B = biStudioLib();
  if (!B || typeof B.currentAccountInfo !== 'function' || typeof B.sharedDashboardVisible !== 'function') return null;
  let info = null;
  try { info = B.currentAccountInfo(); } catch { info = null; }
  if (!info) return null;
  let shared = [];
  try { shared = typeof B.loadStudioShared === 'function' ? B.loadStudioShared() || [] : []; } catch { shared = []; }
  let state = null;
  try { state = typeof B.loadStudio === 'function' ? B.loadStudio() : null; } catch { state = null; }
  if (state && typeof B.mergeSeed === 'function') {
    try { state = B.mergeSeed(state) || state; } catch {/* abaikan */}
  }
  if (!state && typeof B.seedStudio === 'function') {
    try { state = B.seedStudio(); } catch { state = null; }
  }
  let seed = [];
  try { seed = typeof B.seedStudio === 'function' ? (B.seedStudio() || {}).dashboards || [] : []; } catch { seed = []; }
  return { B, info, shared, state, seed };
}
function dashboardRawFor(ctx, dashboardId) {
  if (!ctx || dashboardId == null) return null;
  const did = String(dashboardId);
  let hit = (ctx.shared || []).find(d => d && String(d.id) === did);
  if (hit) return hit;
  if (ctx.state && Array.isArray(ctx.state.dashboards)) {
    hit = ctx.state.dashboards.find(d => d && String(d.id) === did);
    if (hit) return hit;
  }
  hit = (ctx.seed || []).find(d => d && String(d.id) === did);
  return hit || null;
}
function modelAccessible(ctx, datasetId) {
  if (!ctx || !datasetId || typeof ctx.B.modelAccess !== 'function') return false;
  try {
    return ctx.B.modelAccess(ctx.state, datasetId) === 'ok';
  } catch {
    return false;
  }
}
function dashboardAccessible(ctx, dashboardId, ownerFallback, datasetFallback) {
  if (!ctx) return false;
  const dash = dashboardRawFor(ctx, dashboardId);
  if (dash) {
    const owner = String(dash.ownerEmail || '').trim().toLowerCase();
    const isOwner = !!owner && owner === ctx.info.email;
    const dsId = dash.dataset || datasetFallback;
    if (dash.archived) return isOwner && modelAccessible(ctx, dsId);
    let visible = false;
    try { visible = !!ctx.B.sharedDashboardVisible(dash, ctx.info); } catch { visible = false; }
    return visible && modelAccessible(ctx, dsId);
  }
  let ownerRaw = String(ownerFallback || '').trim().toLowerCase();
  if (!ownerRaw && datasetFallback && ctx.state && Array.isArray(ctx.state.datasets)) {
    const rec = ctx.state.datasets.find(d => d && String(d.id) === String(datasetFallback));
    ownerRaw = String(rec && rec.ownerEmail || '').trim().toLowerCase();
  }
  if (!ownerRaw || ownerRaw !== ctx.info.email) return false;
  if (datasetFallback) return modelAccessible(ctx, datasetFallback);
  return true;
}
function alertDashboardAccess(alert, ctx) {
  const rule = alert && alert.ruleId ? dashboardRulesRaw().find(r => r && String(r.id) === String(alert.ruleId)) : null;
  const dashboardId = alert && alert.dashboardId != null ? alert.dashboardId : rule && rule.dashboardId;
  const owner = alert && alert.dashboardOwner || rule && rule.dashboardOwner || '';
  const dataset = alert && alert.dataset || rule && rule.dataset || '';
  return dashboardAccessible(ctx, dashboardId, owner, dataset);
}
function findVisibleDashboardAlert(id) {
  const hit = findDashboardAlert(id);
  if (!hit) return null;
  const ctx = accountAccessContext();
  if (!ctx) return null;
  return alertDashboardAccess(hit, ctx) ? hit : null;
}
function ticketAlertId(t) {
  if (!t || typeof t !== 'object') return '';
  if (t.alertId) return String(t.alertId);
  const src = String(t.source || '');
  if (src !== 'maintenance-plan' && t.source_ref != null && String(t.source_ref) && String(t.source_ref).indexOf('MW:') !== 0) return String(t.source_ref);
  const m = /^\[ALERT (.+?)\]/.exec(t.title || '');
  return m ? m[1] : '';
}
function ticketVisibleWithCtx(t, ctx) {
  if (!t || typeof t !== 'object') return true;
  const aid = ticketAlertId(t);
  if (!aid) return true;
  const rawAlert = dashboardAlertsRaw().find(a => a && String(a.id) === aid) || null;
  if (!rawAlert && !/^ALT-D-/i.test(aid)) return true;
  if (!ctx) return false;
  const rule = rawAlert && rawAlert.ruleId ? dashboardRulesRaw().find(r => r && String(r.id) === String(rawAlert.ruleId)) : null;
  const dashboardId = rawAlert && rawAlert.dashboardId || rule && rule.dashboardId || t.dashboardId || '';
  const owner = rawAlert && rawAlert.dashboardOwner || rule && rule.dashboardOwner || t.dashboardOwner || '';
  const dataset = rawAlert && rawAlert.dataset || rule && rule.dataset || t.dataset || '';
  return dashboardAccessible(ctx, dashboardId, owner, dataset);
}
function ticketVisible(t) {
  return ticketVisibleWithCtx(t, accountAccessContext());
}
function patchDashboardAlert(id, p) {
  const store = readOrgStore();
  const idx = store.alerts.findIndex(a => a && a.id === id);
  if (idx < 0) return false;
  store.alerts[idx] = {
    ...store.alerts[idx],
    ...p
  };
  writeOrgStore(store);
  return true;
}

/**
 * Simpan aturan alert dari visual dashboard. Kunci unik dashboardId + widgetId;
 * menyimpan ulang memperbarui aturan yang sama (tidak menggandakan).
 */
function saveDashboardRule(input) {
  const o = input || {};
  const dashboardId = o.dashboardId != null ? String(o.dashboardId) : '';
  const widgetId = o.widgetId != null ? String(o.widgetId) : '';
  if (!dashboardId) throw new Error('dashboardId wajib diisi untuk aturan dashboard.');
  if (!widgetId) throw new Error('widgetId wajib diisi untuk aturan dashboard.');
  const store = readOrgStore();
  let idx = -1;
  if (o.id) idx = store.rules.findIndex(r => r && r.id === String(o.id));
  if (idx < 0) idx = store.rules.findIndex(r => r && String(r.dashboardId) === dashboardId && String(r.widgetId) === widgetId);
  const existing = idx >= 0 ? store.rules[idx] : null;
  const ctx = accountAccessContext();
  const dashRec = dashboardRawFor(ctx, dashboardId);
  const givenOwner = o.dashboardOwner != null ? String(o.dashboardOwner).trim().toLowerCase() : '';
  const storedOwner = existing && existing.dashboardOwner ? String(existing.dashboardOwner).trim().toLowerCase() : '';
  const dashboardOwner = givenOwner || storedOwner || String(dashRec && dashRec.ownerEmail || '').trim().toLowerCase();
  const givenDataset = o.dataset != null ? String(o.dataset) : '';
  const storedDataset = existing && existing.dataset ? String(existing.dataset) : '';
  const dataset = givenDataset || storedDataset || String(dashRec && dashRec.dataset || '');
  let id;
  if (existing) id = existing.id;
  else if (o.id && !store.rules.some(r => r && r.id === String(o.id))) id = String(o.id);
  else id = nextRuleId(store);
  const now = new Date().toISOString();
  const rule = {
    ...(existing || {}),
    id,
    dashboardId,
    dashboardName: String(o.dashboardName != null ? o.dashboardName : existing && existing.dashboardName || 'Dashboard'),
    dashboardOwner,
    dataset,
    widgetId,
    widgetName: String(o.widgetName != null ? o.widgetName : existing && existing.widgetName || ''),
    metricId: o.metricId != null ? String(o.metricId) : existing && existing.metricId || '',
    metricName: String(o.metricName != null ? o.metricName : existing && existing.metricName || ''),
    op: String(o.op != null ? o.op : existing && existing.op || '>'),
    threshold: o.threshold != null ? o.threshold : existing ? existing.threshold : 0,
    severity: normalizeSeverity(o.severity != null ? o.severity : existing && existing.severity),
    outlets: o.outlets !== undefined ? normalizeOutlets(o.outlets) : existing ? normalizeOutlets(existing.outlets) : 'all',
    version: existing ? Number(existing.version || 1) + 1 : 1,
    createdAt: existing && existing.createdAt || now,
    updatedAt: now
  };
  if (idx >= 0) store.rules[idx] = rule;
  else store.rules.push(rule);
  writeOrgStore(store);
  return cloneValue(rule);
}

/** Alias ringkas dari kontrak gelombang 2: menyimpan aturan dari visual dashboard. */
function addDashboardAlert(input) {
  const o = input || {};
  return saveDashboardRule({
    id: o.id,
    dashboardId: o.dashboardId,
    dashboardName: o.dashboardName,
    widgetId: o.widgetId,
    widgetName: o.widgetName,
    metricId: o.metricId,
    metricName: o.metricName || o.metricId,
    op: o.op,
    threshold: o.threshold,
    severity: o.severity,
    outlets: o.outlets
  });
}

function removeDashboardRule(dashboardId, widgetId) {
  const store = readOrgStore();
  const did = String(dashboardId);
  const wid = String(widgetId);
  const idx = store.rules.findIndex(r => r && String(r.dashboardId) === did && String(r.widgetId) === wid);
  if (idx < 0) return null;
  const removed = store.rules.splice(idx, 1)[0];
  writeOrgStore(store);
  return cloneValue(removed);
}

function dashboardRules() {
  const scope = currentAccountOutlets();
  const ctx = accountAccessContext();
  return dashboardRulesRaw().filter(r => {
    if (!ruleVisibleToAccount(r, scope)) return false;
    if (!ctx) return false;
    return dashboardAccessible(ctx, r.dashboardId, r.dashboardOwner, r.dataset);
  }).map(cloneValue);
}

function dashboardRulesUnfiltered(dashboardId) {
  const raw = dashboardRulesRaw();
  const list = dashboardId == null ? raw : raw.filter(r => r && String(r.dashboardId) === String(dashboardId));
  return list.map(cloneValue);
}

function dashboardAlerts() {
  const scope = currentAccountOutlets();
  const ctx = accountAccessContext();
  return dashboardAlertsRaw().filter(a => {
    if (!a) return false;
    if (scope && !outletMatchesList(a, scope)) return false;
    if (!ctx) return false;
    return alertDashboardAccess(a, ctx);
  }).map(cloneValue);
}

function alertsOfDashboard(dashboardId) {
  const did = String(dashboardId);
  const scope = currentAccountOutlets();
  const ctx = accountAccessContext();
  return dashboardAlertsRaw().filter(a => {
    if (!a || String(a.dashboardId) !== did) return false;
    if (scope && !outletMatchesList(a, scope)) return false;
    if (!ctx) return false;
    return alertDashboardAccess(a, ctx);
  }).map(cloneValue);
}

/**
 * Nilai aturan untuk daftar [{ outlet, value }]. Kejadian yang masih terbuka
 * untuk aturan + outlet yang sama diperbarui; kejadian baru dibuat bila belum
 * ada atau bila kejadian lama sudah selesai. Critical membuat tepat satu tiket.
 */
function evaluateDashboardRule(ruleId, samples) {
  const store = readOrgStore();
  const rule = store.rules.find(r => r && r.id === String(ruleId));
  if (!rule) return {
    alerts: [],
    tickets: []
  };
  const rows = Array.isArray(samples) ? samples : [];
  const scope = currentAccountOutlets();
  const outAlerts = [];
  const outTickets = [];
  const toMirror = [];
  let changed = false;
  const seen = new Set();
  rows.forEach(sample => {
    if (!sample || typeof sample !== 'object') return;
    if (!crossesThreshold(sample.value, rule.op, rule.threshold)) return;
    const outlet = findOutlet(sample.outlet != null ? sample.outlet : sample.outletId);
    if (!outlet || !outlet.id && !outlet.name) return;
    if (scope && !outletMatchesList({
      outletId: outlet.id,
      outlet: outlet.name
    }, scope)) return;
    if (!ruleAllowsOutlet(rule, outlet)) return;
    const key = outlet.id || outlet.name;
    if (seen.has(key)) return;
    seen.add(key);
    const nowIso = new Date().toISOString();
    let alert = store.alerts.find(a => a && a.ruleId === rule.id && a.status !== 'resolved' && outletMatchesList(a, [outlet.id, outlet.name]));
    if (alert) {
      alert.value = sample.value;
      alert.current = formatAlertValue(sample.value);
      alert.threshold = `${rule.op} ${rule.threshold}`;
      alert.updatedAt = nowIso;
      alert.ageMin = 0;
      alert.dashboardOwner = rule.dashboardOwner || alert.dashboardOwner || '';
      alert.dataset = rule.dataset || alert.dataset || '';
      alert.evidence = [['Nilai', `${alert.current} (threshold ${alert.threshold})`], ['Dashboard', rule.dashboardName || rule.dashboardId], ['Outlet', alert.outlet]];
      changed = true;
      outAlerts.push(cloneValue(alert));
    } else {
      const id = nextAlertId(store);
      alert = {
        id,
        ruleId: rule.id,
        rule: describeRule(rule),
        ruleVersion: 'Dashboard',
        dashboardId: rule.dashboardId,
        dashboardName: rule.dashboardName || rule.dashboardId,
        dashboardOwner: rule.dashboardOwner || '',
        dataset: rule.dataset || '',
        widgetId: rule.widgetId,
        metricId: rule.metricId || '',
        metricName: rule.metricName || '',
        metric: rule.metricName || 'Nilai',
        outletId: outlet.id,
        outlet: outlet.name || outlet.id,
        zone: '—',
        sp: '—',
        severity: normalizeSeverity(rule.severity),
        status: 'open',
        current: formatAlertValue(sample.value),
        value: sample.value,
        threshold: `${rule.op} ${rule.threshold}`,
        op: rule.op,
        duration: '—',
        createdAt: jamLabelNow(),
        createdAtIso: nowIso,
        ageMin: 0,
        ackAt: null,
        evidence: [['Nilai', `${formatAlertValue(sample.value)} (threshold ${rule.op} ${rule.threshold})`], ['Dashboard', rule.dashboardName || rule.dashboardId], ['Outlet', outlet.name || outlet.id]],
        recommendation: `Buka dashboard ${rule.dashboardName || rule.dashboardId} untuk menelusuri visual ini.`,
        beforeAfter: null,
        history: [],
        source: 'dashboard'
      };
      store.alerts.unshift(alert);
      changed = true;
      outAlerts.push(cloneValue(alert));
    }
    if (normalizeSeverity(rule.severity) === 'critical') {
      let ticket = store.tickets.find(t => t && (t.alertId === alert.id || String(t.title || '').indexOf(`[ALERT ${alert.id}]`) === 0));
      if (!ticket) {
        ticket = buildDashboardTicket(rule, alert, store);
        store.tickets.push(ticket);
        toMirror.push(ticket);
        changed = true;
        outTickets.push(cloneValue(ticket));
      }
    }
  });
  if (changed) writeOrgStore(store);
  toMirror.forEach(mirrorTicketToMock);
  return {
    alerts: outAlerts,
    tickets: outTickets
  };
}

/** Salin tiket dari aturan dashboard ke penyimpanan tiket (mockClient) bila belum ada. */
function syncDashboardTickets() {
  const store = readOrgStore();
  const mc = mockClientLib();
  if (!mc || typeof mc.snapshot !== 'function') return 0;
  const rows = mc.snapshot('tickets') || [];
  const ctx = accountAccessContext();
  let added = 0;
  (store.tickets || []).forEach(t => {
    if (!t || !t.id) return;
    if (!ticketVisibleWithCtx(t, ctx)) return;
    if (rows.some(r => r && r.id === t.id)) return;
    try {
      mc.from('tickets').insert(t).then(() => {});
      added++;
    } catch {/* abaikan */}
  });
  return added;
}
exports.saveDashboardRule = saveDashboardRule;
exports.addDashboardAlert = addDashboardAlert;
exports.removeDashboardRule = removeDashboardRule;
exports.dashboardRules = dashboardRules;
exports.dashboardRulesUnfiltered = dashboardRulesUnfiltered;
exports.evaluateDashboardRule = evaluateDashboardRule;
exports.alertsOfDashboard = alertsOfDashboard;
exports.dashboardAlerts = dashboardAlerts;
exports.ticketVisible = ticketVisible;
exports.syncDashboardTickets = syncDashboardTickets;
});
