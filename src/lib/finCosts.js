esp.define("lib/finCosts.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.COST_CATEGORIES = void 0;
exports.closePeriod = closePeriod;
exports.costMaps = costMaps;
exports.incidentWorklist = incidentWorklist;
exports.periodStatus = exports.loadPeriods = exports.loadIncidentCosts = exports.isClosed = void 0;
exports.reopenPeriod = reopenPeriod;
exports.saveIncidentCost = saveIncidentCost;
exports.ticketModule = exports.ticketClosedAt = void 0;
// ============================================================================
// Biaya insiden & status periode keuangan — PRD Pengaturan Keuangan (BI-01..04,
// MW-01, PER-01..03).
//
// Ticketing TIDAK diubah: tiket hanya dibaca. Biaya perbaikan tak terencana
// diisi Admin di Pengaturan Keuangan › Biaya insiden, disimpan terpisah dengan
// kunci No. Tiket. Biaya pemeliharaan terjadwal diambil dari Biaya Aktual
// Maintenance Window yang sudah Selesai.
//
// Prototype: disimpan di localStorage per tenant, seperti trips.js.
// ============================================================================

const COST_KEY = tid => `atlasone_incident_costs_${tid ?? 'anon'}`;
const PER_KEY = tid => `atlasone_fin_periods_${tid ?? 'anon'}`;
const read = (k, def) => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || 'null');
    return v ?? def;
  } catch {
    return def;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {/* abaikan */}
};
const COST_CATEGORIES = exports.COST_CATEGORIES = ['Sparepart', 'Jasa vendor', 'Lembur', 'Lainnya'];

// ── Biaya insiden ───────────────────────────────────────────────────────────
const loadIncidentCosts = tid => read(COST_KEY(tid), {});
exports.loadIncidentCosts = loadIncidentCosts;
function saveIncidentCost(tid, ticketCode, patch) {
  const all = loadIncidentCosts(tid);
  all[ticketCode] = {
    ...(all[ticketCode] || {}),
    ...patch,
    updated_at: new Date().toISOString()
  };
  write(COST_KEY(tid), all);
  return all;
}
const ym = iso => String(iso || '').slice(0, 7);
/** Tanggal selesai tiket. Tiket lama tanpa catatan waktu dianggap selesai saat dibuat. */
const ticketClosedAt = t => t.closed_at || t.updated_at || t.created_at || null;
/** Modul tiket → kunci tab Pengaturan Keuangan. */
exports.ticketClosedAt = ticketClosedAt;
const ticketModule = t => /fleet/i.test(t.module || '') ? 'FLEET' : /^it$/i.test(t.module || '') ? 'IT' : /^building$/i.test(t.module || '') ? 'BLD' : null;

/**
 * Daftar kerja Biaya insiden untuk satu modul & periode: tiket Korektif yang
 * sudah Selesai dengan tanggal selesai di periode tsb. Aset tiket (nama aset IT
 * atau plat kendaraan) dipetakan ke kode registry; tiket tanpa aset ditandai
 * dan tidak bisa dibebankan.
 */
exports.ticketModule = ticketModule;
function incidentWorklist({
  tickets = [],
  module,
  periode,
  assets = [],
  vehicles = [],
  costs = {}
}) {
  const itByName = Object.fromEntries(assets.map(a => [a.name, a]));
  const vehByPlate = Object.fromEntries(vehicles.map(v => [v.plate, v]));
  return tickets.filter(t => t.wo_type === 'Corrective' && t.status === 'Closed' && ticketModule(t) === module && ym(ticketClosedAt(t)) === periode && !/Dibatalkan/.test(t.description || '')).map(t => {
    const target = module === 'FLEET' ? vehByPlate[t.asset] : itByName[t.asset] || assets.find(a => a.code === t.asset);
    const c = costs[t.code] || {};
    const filled = c.none || Number(c.amount) > 0;
    return {
      code: t.code,
      title: t.title,
      closedAt: ticketClosedAt(t),
      hours: t.downtime_hours ?? null,
      asset: t.asset || null,
      targetCode: target?.code || null,
      targetName: target ? target.name || target.plate : null,
      amount: c.none ? 0 : c.amount ?? '',
      category: c.category || '',
      none: !!c.none,
      status: !target ? 'noasset' : filled ? c.none ? 'none' : 'filled' : 'pending'
    };
  }).sort((a, b) => String(a.closedAt).localeCompare(String(b.closedAt)));
}

/**
 * Peta biaya untuk engine keuangan satu periode:
 *   itRecovery[assetCode]  — biaya insiden tiket IT (masuk Dampak Downtime & TCO)
 *   itMaint[assetCode]     — Biaya Aktual Maintenance Window IT yang selesai
 *   fleetMaint[vehCode]    — Maintenance Window kendaraan + biaya insiden Fleet
 */
function costMaps({
  tickets = [],
  costs = {},
  maintenance = [],
  periode,
  assets = [],
  vehicles = []
}) {
  const add = (m, k, v) => {
    if (k && v) m[k] = (m[k] || 0) + v;
  };
  const out = {
    itRecovery: {},
    itMaint: {},
    fleetMaint: {},
    pending: {
      IT: 0,
      FLEET: 0
    }
  };
  for (const mod of ['IT', 'FLEET']) {
    for (const r of incidentWorklist({
      tickets,
      module: mod,
      periode,
      assets,
      vehicles,
      costs
    })) {
      if (r.status === 'pending') out.pending[mod] += 1;
      if (r.status !== 'filled') continue;
      add(mod === 'IT' ? out.itRecovery : out.fleetMaint, r.targetCode, Number(r.amount) || 0);
    }
  }
  for (const m of maintenance) {
    const done = m.status === 'completed' || m.actual_cost_idr;
    if (!done || ym(m.done_at || m.to_ts) !== periode) continue;
    const mod = m.module || (m.scope === 'Armada' ? 'FLEET' : 'IT');
    add(mod === 'FLEET' ? out.fleetMaint : out.itMaint, m.target_code, Number(m.actual_cost_idr) || 0);
  }
  return out;
}

// ── Status periode ──────────────────────────────────────────────────────────
const loadPeriods = tid => read(PER_KEY(tid), {});
exports.loadPeriods = loadPeriods;
const periodStatus = (tid, ymKey) => loadPeriods(tid)[ymKey] || {
  status: 'open',
  history: []
};
exports.periodStatus = periodStatus;
const isClosed = (tid, ymKey) => periodStatus(tid, ymKey).status === 'closed';
exports.isClosed = isClosed;
function closePeriod(tid, ymKey, by, snapshot) {
  const all = loadPeriods(tid);
  const p = all[ymKey] || {
    history: []
  };
  const at = new Date().toISOString();
  all[ymKey] = {
    ...p,
    status: 'closed',
    closed_at: at,
    closed_by: by,
    snapshot,
    history: [...(p.history || []), {
      at,
      by,
      action: 'Ditutup'
    }]
  };
  write(PER_KEY(tid), all);
  return all;
}
function reopenPeriod(tid, ymKey, by, reason) {
  const all = loadPeriods(tid);
  const p = all[ymKey] || {
    history: []
  };
  const at = new Date().toISOString();
  // Angka versi sebelumnya tetap disimpan supaya bisa dibandingkan.
  all[ymKey] = {
    ...p,
    status: 'open',
    previous: [...(p.previous || []), p.snapshot].filter(Boolean),
    snapshot: null,
    history: [...(p.history || []), {
      at,
      by,
      action: 'Dibuka kembali',
      reason
    }]
  };
  write(PER_KEY(tid), all);
  return all;
}
});
