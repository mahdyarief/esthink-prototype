esp.define("lib/integrationHealth.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.rejectLimit = exports.minsSince = exports.lagLimit = exports.PULL = void 0;
exports.statusOf = statusOf;
// Status kesehatan integrasi (PRD Integrations bagian 3.4). Dipakai halaman
// Integrations dan Wallboard supaya status sumber data selalu sama di keduanya.
const PULL = p => p === 'Polling' || p === 'Batch file' || p === 'Site collector';
exports.PULL = PULL;
const lagLimit = i => Number(i.max_lag_min) || (Number(i.interval_min) || 5) * 3;
exports.lagLimit = lagLimit;
const rejectLimit = i => Number(i.max_reject_pct ?? 5);
exports.rejectLimit = rejectLimit;
const minsSince = iso => iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)) : null;
exports.minsSince = minsSince;
function statusOf(i) {
  if (i.enabled === false) return 'disabled';
  if (i.last_run_status === 'failed') return 'failed';
  if (!i.last_success_at) return 'untested';
  const rejPct = i.processed_24h ? Number(i.rejected_24h || 0) / Number(i.processed_24h) * 100 : 0;
  // Keterlambatan hanya berlaku untuk pola yang datanya diharapkan mengalir
  // terus (polling, batch, site collector, streaming). Webhook/notifikasi
  // memang bisa sepi lama tanpa berarti bermasalah.
  const lagApplies = PULL(i.pattern) || i.pattern === 'Streaming';
  if (lagApplies && minsSince(i.last_success_at) > lagLimit(i) || rejPct > rejectLimit(i)) return 'alert';
  return 'healthy';
}
});
