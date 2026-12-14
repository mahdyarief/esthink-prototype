esp.define("lib/adminAudit.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.clearAdminAudit = exports.adminAuditLog = void 0;
exports.logAdmin = logAdmin;
// ============================================================================
// Audit Platform — jejak tindakan Estrada di Admin Console.
//
// Berbeda dari audit tenant (yang mencatat apa yang dilakukan DI DALAM data satu
// company), file ini mencatat apa yang dilakukan Estrada TERHADAP company:
// menerbitkan lisensi, mengubah kuota AI, mendaftarkan pengguna, membuka sesi
// dukungan. Inilah yang ditanyakan reviewer saat menilai isolasi antar-tenant.
// ============================================================================
const KEY = 'atlasone_admin_audit';
const uid = () => globalThis.crypto?.randomUUID?.() || 'aa' + Math.random().toString(36).slice(2, 9);
const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
};
const write = list => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 200)));
  } catch {}
};

/**
 * Catat satu tindakan platform.
 * @param {object} e
 * @param {string} e.action  — mis. 'Ubah kuota AI', 'Daftarkan pengguna'
 * @param {string} e.company — nama company yang terdampak
 * @param {string} [e.target]— objek yang disentuh (email user, nama modul, dst.)
 * @param {string} [e.detail]— ringkasan perubahan
 * @param {string} [e.actor] — pelaku
 */
function logAdmin({
  action,
  company,
  target = '',
  detail = '',
  actor = 'Estrada Admin'
}) {
  const row = {
    id: uid(),
    at: Date.now(),
    action,
    company,
    target,
    detail,
    actor
  };
  write([row, ...read()]);
  return row;
}
const adminAuditLog = () => read();
exports.adminAuditLog = adminAuditLog;
const clearAdminAudit = () => write([]);
exports.clearAdminAudit = clearAdminAudit;
});
