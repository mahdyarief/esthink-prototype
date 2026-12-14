esp.define("lib/groups.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.childrenOf = void 0;
exports.descendantsOf = descendantsOf;
exports.findByName = void 0;
exports.flattenTree = flattenTree;
exports.groupAndDescendantNames = groupAndDescendantNames;
exports.groupById = void 0;
exports.isAncestor = isAncestor;
exports.loadAssignments = loadAssignments;
exports.loadGroups = loadGroups;
exports.newGroupId = void 0;
exports.pathOf = pathOf;
exports.saveGroups = saveGroups;
exports.setAssignment = setAssignment;
// ============================================================================
// Hierarchical groups — shared by Settings ▸ Grouping Setting and every menu
// with a group filter. Each group is { id, name, parentId }. parentId=null is
// a root (top-level department). Stored in localStorage per tenant.
//
// Konsep akses: sebuah grup "mencakup" dirinya + seluruh turunannya. Jadi
// user di grup induk bisa melihat data grup induk dan semua grup di bawahnya.
// ============================================================================
const KEY = tid => `atlasone_groups_${tid ?? 'anon'}`;
const OLD_KEY = tid => `atlasone_topo_groups_${tid ?? 'anon'}`; // format lama (array string)

const uid = () => globalThis.crypto?.randomUUID?.() || 'g' + Math.random().toString(36).slice(2, 9);

// Pohon grup contoh (mode mock) supaya hierarki parent-child & pembatasan akses
// per-grup langsung terlihat di demo tanpa harus dibuat manual dulu.
function seedDefaultGroups() {
  const it = {
    id: uid(),
    name: 'IT Infrastructure',
    parentId: null
  };
  const fleet = {
    id: uid(),
    name: 'Fleet Operations',
    parentId: null
  };
  const core = {
    id: uid(),
    name: 'Core Network',
    parentId: it.id
  };
  const edge = {
    id: uid(),
    name: 'Edge Network',
    parentId: it.id
  };
  const access = {
    id: uid(),
    name: 'Access Layer',
    parentId: edge.id
  };
  return [it, fleet, core, edge, access];
}
function loadGroups(tid) {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(tid)) || 'null');
    if (Array.isArray(raw) && raw.every(g => g && typeof g === 'object' && 'id' in g)) return raw;
    // Migrasi dari format lama (array nama string) → grup root tanpa parent.
    const old = JSON.parse(localStorage.getItem(OLD_KEY(tid)) || 'null');
    if (Array.isArray(old) && old.length) {
      const migrated = old.map(name => ({
        id: uid(),
        name: String(name),
        parentId: null
      }));
      saveGroups(tid, migrated);
      return migrated;
    }
    // Seed pohon contoh hanya di mode mock/preview (produksi tetap kosong).
    const seeded = seedDefaultGroups();
    saveGroups(tid, seeded);
    return seeded;
  } catch {
    return [];
  }
}
function saveGroups(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
const newGroupId = exports.newGroupId = uid;

// ── Penetapan entitas → grup (mis. aset → grup, user → grup) ───────────────
// Disimpan di localStorage (prototype) supaya berfungsi tanpa migrasi DB.
// `kind` memisahkan namespace (mis. 'asset', 'user'). Map { [entityId]: groupName }.
const ASSIGN_KEY = (tid, kind = 'asset') => `atlasone_group_assign_${kind}_${tid ?? 'anon'}`;
function loadAssignments(tid, kind = 'asset') {
  try {
    return JSON.parse(localStorage.getItem(ASSIGN_KEY(tid, kind)) || '{}') || {};
  } catch {
    return {};
  }
}
function setAssignment(tid, kind, entityId, groupName) {
  const m = loadAssignments(tid, kind);
  // null/undefined → hapus (kembali ke nilai dari data). '' → eksplisit tanpa grup (reset).
  if (groupName != null) m[entityId] = groupName;else delete m[entityId];
  try {
    localStorage.setItem(ASSIGN_KEY(tid, kind), JSON.stringify(m));
  } catch {}
  return m;
}

// ── Derived helpers ─────────────────────────────────────────────────────────
const groupById = (groups, id) => groups.find(g => g.id === id) || null;
exports.groupById = groupById;
const findByName = (groups, name) => groups.find(g => g.name === name) || null;
exports.findByName = findByName;
const childrenOf = (groups, id) => groups.filter(g => g.parentId === id);

// Semua turunan (anak, cucu, …) dari sebuah grup.
exports.childrenOf = childrenOf;
function descendantsOf(groups, id) {
  const out = [];
  const walk = pid => {
    for (const g of groups.filter(x => x.parentId === pid)) {
      out.push(g);
      walk(g.id);
    }
  };
  walk(id);
  return out;
}

// Jalur dari root ke grup: ['IT Department','Network Team','Core Network'].
function pathOf(groups, id) {
  const names = [];
  const seen = new Set();
  let cur = groupById(groups, id);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    names.unshift(cur.name);
    cur = cur.parentId ? groupById(groups, cur.parentId) : null;
  }
  return names;
}

// Nama grup + seluruh turunannya (untuk filter "grup ini dan di bawahnya").
function groupAndDescendantNames(groups, id) {
  const g = groupById(groups, id);
  if (!g) return [];
  return [g.name, ...descendantsOf(groups, id).map(d => d.name)];
}

// True bila `maybeAncestorId` adalah leluhur dari `id` (untuk cegah siklus).
function isAncestor(groups, maybeAncestorId, id) {
  let cur = groupById(groups, id);
  const seen = new Set();
  while (cur && cur.parentId && !seen.has(cur.id)) {
    seen.add(cur.id);
    if (cur.parentId === maybeAncestorId) return true;
    cur = groupById(groups, cur.parentId);
  }
  return false;
}

// Ratakan pohon jadi daftar terurut dengan kedalaman (untuk render indentasi).
function flattenTree(groups) {
  const ids = new Set(groups.map(g => g.id));
  const isRoot = g => !g.parentId || !ids.has(g.parentId);
  const byName = (a, b) => String(a.name).localeCompare(String(b.name));
  const out = [];
  const walk = (node, depth) => {
    out.push({
      ...node,
      depth
    });
    childrenOf(groups, node.id).sort(byName).forEach(c => walk(c, depth + 1));
  };
  groups.filter(isRoot).sort(byName).forEach(r => walk(r, 0));
  return out;
}
});
