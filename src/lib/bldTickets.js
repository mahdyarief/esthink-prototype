esp.define("lib/bldTickets.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.syncWorkOrdersToTickets = syncWorkOrdersToTickets;
var _api = require("./api");
// ============================================================================
// Building → Ticketing. Setiap Work Order Building dicerminkan sebagai tiket
// modul "Building" di Ticketing, supaya pekerjaan gedung tampil di satu antrean
// bersama modul lain. Tiket memakai kode Work Order yang sama (WO-B-xxx).
// Sumber status tetap Work Order; tiket mengikutinya saat disinkronkan.
// ============================================================================

const WO_TYPE = {
  Preventif: 'Preventive',
  Korektif: 'Corrective',
  Darurat: 'Emergency'
};
const TICKET_STATUS = wo => {
  if (wo.status === 'Selesai' || wo.status === 'Dibatalkan') return 'Closed';
  if (['In Progress', 'Testing', 'Menunggu Approval'].includes(wo.status)) return 'In Progress';
  return 'Open';
};
const PRIORITY = {
  P0: 'P0',
  P1: 'P1',
  P2: 'P2',
  P3: 'P3'
};

/** Cerminkan daftar Work Order ke Ticketing: buat yang belum ada, perbarui yang status-nya berubah. */
async function syncWorkOrdersToTickets(tenantId, wos) {
  let existing = [];
  try {
    existing = await _api.Tickets.list(tenantId);
  } catch {
    return {
      created: 0,
      updated: 0,
      error: true
    };
  }
  const byCode = new Map(existing.map(t => [t.id, t]));
  let created = 0,
    updated = 0;
  for (const wo of wos) {
    const status = TICKET_STATUS(wo);
    const cur = byCode.get(wo.code);
    try {
      if (!cur) {
        await _api.Tickets.create(tenantId, {
          code: wo.code,
          priority: PRIORITY[wo.priority] || 'P2',
          status,
          closed_at: status === 'Closed' ? wo.closed || new Date().toISOString() : null,
          title: wo.title,
          assignee: null,
          team: null,
          asset: wo.system || null,
          site: wo.loc || null,
          created_by: wo.vendor || 'system',
          module: 'Building',
          wo_type: WO_TYPE[wo.type] || 'Corrective',
          description: `Work Order ${wo.code} · ${wo.type} · sumber: ${wo.source || '—'}${wo.status === 'Dibatalkan' ? ' · Dibatalkan' : ''}${wo.lifeSafety ? ' · life-safety (wajib pengujian dan approval)' : ''}`
        });
        created++;
      } else if (cur.status !== status) {
        await _api.Tickets.update(cur._uuid, {
          status,
          closed_at: status === 'Closed' ? wo.closed || new Date().toISOString() : null
        });
        updated++;
      }
    } catch (e) {
      console.warn('[Building→Ticketing] gagal sinkron', wo.code, e?.message || e);
    }
  }
  return {
    created,
    updated,
    error: false
  };
}
});
