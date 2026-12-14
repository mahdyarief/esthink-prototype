esp.define("lib/capacityScope.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.inScope = inScope;
exports.nodeName = nodeName;
exports.resourceNodeIds = resourceNodeIds;
exports.resourceSiteNames = resourceSiteNames;
exports.scopeLabel = scopeLabel;
exports.scopeOptions = scopeOptions;
exports.scopePath = scopePath;
exports.subtreeIds = subtreeIds;
var _locationHierarchy = require("./locationHierarchy");
// ============================================================================
// Lokasi resource kapasitas — diturunkan dari Hierarki Lokasi, bukan teks bebas.
//
// Sebelumnya `capacity_resources.scope` berisi teks seperti 'Jakarta DC' dan
// 'Backbone'. Dua masalahnya: 'Backbone' bukan lokasi, dan teks tidak bisa
// dijumlahkan — memilih "Kota Jakarta" tidak mungkin mengumpulkan site di
// bawahnya. Sekarang lokasinya dirujuk:
//
//   CPU/RAM/Disk  →  asset_code  →  assets.site  →  sites.hier_name  →  node SITE
//   WAN link      →  dua nama site (dua endpoint)
//   IP Pool       →  satu atau beberapa nama site
//   Lisensi       →  tanpa site; berlaku untuk seluruh perusahaan
//
// Aset dipindah antar site → lokasi resource-nya ikut pindah sendiri. Tidak ada
// dua tempat yang harus diubah bersamaan.
// ============================================================================

/** Nama site yang dipakai sebuah resource. Kosong = berlaku lintas lokasi. */
function resourceSiteNames(r, assetByCode = {}) {
  if (Array.isArray(r.sites)) return r.sites;
  const a = r.asset_code ? assetByCode[r.asset_code] : null;
  return a?.site ? [a.site] : [];
}

/** Label kolom Lokasi. WAN link menampilkan kedua ujungnya. */
function scopeLabel(r, assetByCode = {}) {
  const names = resourceSiteNames(r, assetByCode);
  if (!names.length) return null; // null → sel menampilkan "Lintas lokasi"
  return names.join(' ↔ ');
}

/** Id node SITE tempat resource ini menempel (bisa lebih dari satu). */
function resourceNodeIds(r, assetByCode, nodes, sites) {
  return resourceSiteNames(r, assetByCode).map(name => (0, _locationHierarchy.siteNodeForSite)(nodes, sites.find(s => s.name === name) || {
    name
  })).filter(Boolean).map(n => n.id);
}

/** Node terpilih + seluruh turunannya. */
function subtreeIds(nodes, nodeId) {
  return new Set([nodeId, ...(0, _locationHierarchy.descendantsOf)(nodes, nodeId).map(n => n.id)]);
}

/**
 * Apakah resource masuk lingkup yang dipilih.
 *
 * Resource tanpa lokasi SELALU masuk. WAN link menghubungkan dua site, IP pool
 * bisa melintasi beberapa lokasi, dan lisensi milik perusahaan — bukan milik
 * satu tempat. Menyembunyikannya membuat orang mengira resource-nya hilang.
 */
function inScope(nodeIds, scopeSet) {
  if (!nodeIds || !nodeIds.length) return true;
  if (!scopeSet) return true;
  return nodeIds.some(id => scopeSet.has(id));
}

/**
 * Pilihan filter: hanya node yang SUBTREE-nya punya resource.
 *
 * Tanpa aturan ini dropdown akan memuat seluruh pohon lintas produk — node
 * Ward, Line, dan Outlet yang tidak akan pernah punya resource IT, plus rak
 * kosong. Hasilnya urut mengikuti pohon, dengan kedalaman untuk indentasi.
 *
 * Angka pada tiap node WAJIB sama dengan jumlah baris yang nanti tampil di
 * tabel, jadi resource lintas lokasi (yang selalu ikut tampil) dihitung di
 * setiap node. Pilihan bertuliskan 7 yang membuka tabel berisi 8 baris adalah
 * selisih yang akan dilaporkan sebagai bug.
 */
function scopeOptions(nodes, nodeIdsPerResource) {
  const lintas = nodeIdsPerResource.filter(ids => !ids || !ids.length).length;
  // Berapa resource yang menempel langsung di tiap node.
  const direct = new Map();
  nodeIdsPerResource.forEach((ids, idx) => {
    ids.forEach(id => {
      if (!direct.has(id)) direct.set(id, new Set());
      direct.get(id).add(idx);
    });
  });
  const out = [];
  const walk = (node, depth) => {
    const mine = new Set(direct.get(node.id) || []);
    const kids = [];
    (0, _locationHierarchy.childrenOf)(nodes, node.id).forEach(c => {
      const sub = walk(c, depth + 1);
      sub.idx.forEach(i => mine.add(i));
      if (sub.rows.length) kids.push(...sub.rows);
    });
    const rows = mine.size ? [{
      id: node.id,
      name: node.name,
      levelCode: node.levelCode,
      depth,
      count: mine.size + lintas
    }, ...kids] : [];
    return {
      idx: mine,
      rows
    };
  };
  (0, _locationHierarchy.childrenOf)(nodes, null).forEach(root => {
    const {
      rows
    } = walk(root, 0);
    out.push(...rows);
  });
  return out;
}

/** "Indonesia › DKI Jakarta › Jakarta Pusat › Site Jakarta Pusat" */
function scopePath(nodes, nodeId) {
  if (!nodeId || nodeId === 'all') return null;
  return (0, _locationHierarchy.pathOf)(nodes, nodeId).map(n => n.name).join(' › ');
}
function nodeName(nodes, nodeId) {
  return nodes.find(n => n.id === nodeId)?.name || null;
}
});
