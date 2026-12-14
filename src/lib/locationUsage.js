esp.define("lib/locationUsage.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.locationUsage = locationUsage;
var _bldOps = require("./bldOps");
var _bldSystems = require("./bldSystems");
// ============================================================================
// Pemakaian sebuah lokasi oleh modul Building — dipakai Hierarki Lokasi untuk
// menolak penghapusan lokasi yang masih punya data ruang atau aset.
// Dipisah dari locationHierarchy.js supaya pohon lokasi tidak bergantung ke modul.
// ============================================================================

/** Daftar alasan lokasi tidak boleh dihapus; kosong = boleh. */
function locationUsage(tid, node) {
  const out = [];
  const space = _bldOps.Spaces.all(tid).find(r => r.nodeId === node.id && r.complete);
  if (space) out.push(`data ruang Building (${Number(space.usableM2).toLocaleString('id-ID')} m² usable)`);
  const all = (0, _bldSystems.loadBldSystems)(tid).filter(s => s.locId === node.id).map(s => s.code);
  if (all.length) out.push(`${all.length} aset (${all.slice(0, 3).join(', ')}${all.length > 3 ? ', …' : ''})`);
  return out;
}
});
