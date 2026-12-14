esp.define("lib/bldCompleteness.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.completenessStatus = exports.COMPLETENESS_META = void 0;
exports.ensureSampleLinks = ensureSampleLinks;
exports.zoneCompleteness = zoneCompleteness;
var _bldOps = require("./bldOps");
var _bldSystems = require("./bldSystems");
var _bldAssetTypes = require("./bldAssetTypes");
// ============================================================================
// Kelengkapan aset per zona — membandingkan "aset diharapkan" dari Template Aset
// per Zona dengan aset yang benar-benar ditempatkan di lokasi itu (Asset Registry).
//
// Hanya aset yang lokasinya DITAUTKAN ke Hierarki Lokasi yang dihitung. Aset yang
// lokasinya masih teks tidak ditebak; jumlahnya dilaporkan terpisah.
//
// Pencocokan: butir template dipilih dari daftar jenis aset, jadi terpenuhi bila
// di zona itu ada aset dengan jenis yang sama persis.
// ============================================================================

const GENERIC = new Set(['sensor', 'backup', 'presisi', 'system', 'sistem', 'unit', 'utama', 'dan']);
const tokens = s => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const keyTokens = s => {
  const t = tokens(s).filter(x => !GENERIC.has(x));
  return t.length ? t : tokens(s);
};

// Data contoh lama menyimpan lokasi sebagai teks. Sekali saja, aset contoh yang
// zonanya jelas ditautkan ke lokasinya supaya kelengkapan punya isi untuk dilihat.
const SAMPLE_LINKS = {
  'AHU-DC-01': 'Data Center',
  'CAM-B2': 'Parkir B2',
  'BLD-FAP-01': 'Ruang Panel LVMDP',
  'BLD-EM-12': 'Ruang Panel LVMDP',
  'BLD-ACS-05': 'Lobby Utama',
  'BLD-AHU-03': 'Open Office Lt.3',
  'BLD-IAQ-07': 'Open Office Lt.5'
};
function linkSamples(tid, rows) {
  const flag = `atlasone_bld_sample_links_${tid ?? 'anon'}`;
  try {
    if (localStorage.getItem(flag)) return;
    localStorage.setItem(flag, '1');
  } catch {
    return;
  }
  const nodeOf = code => {
    const m = rows.filter(r => r.zone === SAMPLE_LINKS[code]);
    return m.length === 1 ? m[0] : null;
  };
  (0, _bldSystems.saveBldSystems)(tid, (0, _bldSystems.loadBldSystems)(tid).map(s => {
    const z = !s.locId && nodeOf(s.code);
    return z ? {
      ...s,
      locId: z.nodeId,
      loc: [z.building, z.floor, z.zone].join(' · ')
    } : s;
  }));
}

// Aset contoh yang melayani seluruh gedung/lantai ditempatkan di tingkat itu.
const SAMPLE_LINKS_2 = {
  'CHLR-01': 'Gedung A · B1',
  'BLD-CHL-01': 'Gedung A · B1',
  'LIFT-03': 'Gedung A',
  'BLD-LIFT-02': 'Gedung A',
  'FIRE-PNL': 'Gedung A',
  'BLD-PMP-03': 'Gedung A · B2'
};
/** Sekali jalan per tenant: menautkan aset contoh ke lokasinya. Aman dipanggil berulang. */
function ensureSampleLinks(tid) {
  linkSamples(tid, _bldOps.Spaces.all(tid));
  const flag = `atlasone_bld_sample_links2_${tid ?? 'anon'}`;
  try {
    if (localStorage.getItem(flag)) return;
    localStorage.setItem(flag, '1');
  } catch {
    return;
  }
  const places = (0, _bldOps.assetPlaces)(tid);
  (0, _bldSystems.saveBldSystems)(tid, (0, _bldSystems.loadBldSystems)(tid).map(s => {
    const pl = !s.locId && places.find(x => x.label === SAMPLE_LINKS_2[s.code]);
    return pl ? {
      ...s,
      locId: pl.id,
      loc: pl.label
    } : s;
  }));
}
const COMPLETENESS_META = exports.COMPLETENESS_META = {
  full: ['Lengkap', 'badge-up'],
  partial: ['Sebagian', 'badge-warn'],
  none: ['Belum ada', 'badge-critical'],
  na: ['Tanpa template', 'badge-unknown']
};
const completenessStatus = c => !c || !c.total ? 'na' : c.have === c.total ? 'full' : c.have ? 'partial' : 'none';

/** { byNode: { nodeId: { total, have, items:[{ name, by:[kode aset] }], assets:[kode] } }, unlinked:[kode] } */
exports.completenessStatus = completenessStatus;
function zoneCompleteness(tid) {
  ensureSampleLinks(tid);
  const rows = _bldOps.Spaces.all(tid);
  const all = (0, _bldSystems.loadBldSystems)(tid).map(s => ({
    code: s.code,
    type: s.type,
    at: s.locId,
    text: `${s.code} ${s.name || ''} ${s.type}`
  })).map(a => ({
    ...a,
    tok: new Set(tokens(a.text))
  }));
  const known = new Set((0, _bldAssetTypes.loadAssetTypes)(tid).map(t => t.name));
  const tpls = (0, _bldOps.loadSpaceTemplates)(tid);
  const byNode = {};
  rows.filter(r => r.complete).forEach(r => {
    const here = all.filter(a => a.at === r.nodeId);
    const items = (0, _bldOps.spaceTemplate)(tpls, r.cls).assets.map(name => ({
      name,
      // Butir template = jenis aset → cocok persis dengan jenis aset yang terdaftar.
      // Butir lama berupa teks bebas masih dicocokkan dari kata-katanya.
      by: here.filter(a => known.has(name) ? a.type === name : name.split('/').some(alt => keyTokens(alt).every(t => a.tok.has(t)))).map(a => a.code)
    }));
    byNode[r.nodeId] = {
      total: items.length,
      have: items.filter(i => i.by.length).length,
      items,
      assets: here.map(a => a.code)
    };
  });
  const placeIds = new Set((0, _bldOps.assetPlaces)(tid).map(x => x.id));
  return {
    byNode,
    unlinked: all.filter(a => !placeIds.has(a.at)).map(a => a.code)
  };
}
});
