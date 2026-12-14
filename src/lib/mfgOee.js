esp.define("lib/mfgOee.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.apqForNode = apqForNode;
exports.hash = exports.defaultNodeId = exports.apqOf = void 0;
exports.leavesOf = leavesOf;
exports.plantOee = exports.oeeOf = void 0;
var _locationHierarchy = require("./locationHierarchy");
// ============================================================================
// OEE Manufacturing (dummy deterministik, tanpa random) — satu sumber untuk
// Overview dan Wallboard, supaya angka OEE plant tidak berbeda antar layar.
// Nilai A/P/Q masih simulasi dari nama node; rumus PRD (FR-MFG-010..012)
// menggantikannya begitu runtime timeline & production count tersedia.
// ============================================================================

const hash = s => [...String(s)].reduce((h, c) => h * 31 + c.charCodeAt(0) >>> 0, 7);
exports.hash = hash;
const apqOf = name => {
  const h = hash(name);
  return {
    a: 82 + h % 14,
    p: 84 + (h >> 3) % 12,
    q: 92 + (h >> 6) % 7
  };
};
exports.apqOf = apqOf;
const oeeOf = ({
  a,
  p,
  q
}) => Math.round(a * p * q / 10000);

// Unit produksi terdalam (leaf: Line/Work Center) di bawah node; node leaf = dirinya.
exports.oeeOf = oeeOf;
function leavesOf(nodes, id) {
  const nn = nodes.find(x => x.id === id);
  if (!nn) return [];
  const isLeaf = nid => (0, _locationHierarchy.childrenOf)(nodes, nid).length === 0;
  return isLeaf(id) ? [nn] : (0, _locationHierarchy.descendantsOf)(nodes, id).filter(d => isLeaf(d.id));
}

// Rata-rata A/P/Q dari leaf di bawah node.
function apqForNode(nodes, id) {
  const ls = leavesOf(nodes, id);
  const self = nodes.find(x => x.id === id);
  const pool = ls.length ? ls : self ? [self] : [];
  const avg = k => pool.length ? Math.round(pool.reduce((s, m) => s + apqOf(m.name)[k], 0) / pool.length) : 0;
  return {
    a: avg('a'),
    p: avg('p'),
    q: avg('q')
  };
}

// Node default yang dibuka Overview: PLANT pertama, atau node pertama.
const defaultNodeId = nodes => nodes.find(x => x.levelCode === 'PLANT')?.id || nodes[0]?.id || '';
exports.defaultNodeId = defaultNodeId;
const plantOee = nodes => {
  const id = defaultNodeId(nodes);
  return id ? oeeOf(apqForNode(nodes, id)) : null;
};
exports.plantOee = plantOee;
});
