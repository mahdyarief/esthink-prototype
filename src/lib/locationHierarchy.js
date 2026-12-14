esp.define("lib/locationHierarchy.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.LEVEL_TYPES = exports.LEVEL_RULES = exports.DOMAINS = void 0;
exports.addNode = addNode;
exports.allowedChildren = allowedChildren;
exports.allowedRoots = allowedRoots;
exports.childrenOf = void 0;
exports.descendantLevels = descendantLevels;
exports.descendantsOf = descendantsOf;
exports.domainsUsing = domainsUsing;
exports.effectiveDomain = effectiveDomain;
exports.flatten = flatten;
exports.levelType = exports.levelLabel = void 0;
exports.levelsForDomain = levelsForDomain;
exports.lineageDomain = lineageDomain;
exports.lineageViolation = lineageViolation;
exports.loadDomainNodes = loadDomainNodes;
exports.loadNodes = loadNodes;
exports.newId = void 0;
exports.nodesUnderSite = nodesUnderSite;
exports.pairDomain = pairDomain;
exports.pathOf = pathOf;
exports.removeNode = removeNode;
exports.renameNode = renameNode;
exports.saveNodes = saveNodes;
exports.siteNodeForAgent = siteNodeForAgent;
exports.siteNodeForSite = siteNodeForSite;
// ============================================================================
// Hierarki Lokasi 2-Dimensi — SATU tabel lokasi untuk SELURUH domain.
// Spec: ESOPT_Hierarchy_2Dimensi_Spec_v1.
//  • Location ≠ Group (dua dimensi terpisah). Group/Departemen = lib/groups.js.
//  • Bentuk tree dibatasi ATURAN induk-anak (LEVEL_RULES) per domain — bukan enum
//    linear (ZONA di BLD induknya LANTAI, di HC induknya WARD).
//  • Label level bilingual & configurable. Level geografis opsional.
//  • Mesin/Alat/Sistem = ASET (bukan node). Sensor = Device Profile (bukan node).
//  • Layar per modul = VIEW terfilter atas satu tabel.
// Disimpan di localStorage per tenant (prototype).
// ============================================================================
const KEY = tid => `atlasone_locnodes_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'ln' + Math.random().toString(36).slice(2, 9);
const newId = exports.newId = uid;

// Katalog level type (Sheet 3). Label bilingual; geo=level geografis.
const LEVEL_TYPES = exports.LEVEL_TYPES = [{
  code: 'NEGARA',
  id: 'Negara',
  en: 'Country',
  geo: true
}, {
  code: 'PROVINSI',
  id: 'Provinsi',
  en: 'Province',
  geo: true
}, {
  code: 'KOTA',
  id: 'Kota',
  en: 'City',
  geo: true
}, {
  code: 'SITE',
  id: 'Site',
  en: 'Site',
  geo: false
}, {
  code: 'RUMAH_SAKIT',
  id: 'Rumah Sakit',
  en: 'Hospital',
  geo: false
}, {
  code: 'ROOM',
  id: 'Ruang',
  en: 'Room',
  geo: false
}, {
  code: 'GEDUNG',
  id: 'Gedung',
  en: 'Building',
  geo: false
}, {
  code: 'LANTAI',
  id: 'Lantai',
  en: 'Floor',
  geo: false
}, {
  code: 'WARD',
  id: 'Ward/Ruang',
  en: 'Ward/Room',
  geo: false
}, {
  code: 'ZONA',
  id: 'Zona',
  en: 'Zone',
  geo: false
}, {
  code: 'OUTLET',
  id: 'Outlet',
  en: 'Outlet',
  geo: false
}, {
  code: 'PLANT',
  id: 'Plant',
  en: 'Plant',
  geo: false
}, {
  code: 'AREA',
  id: 'Area',
  en: 'Area',
  geo: false
}, {
  code: 'LINE',
  id: 'Line',
  en: 'Line',
  geo: false
}, {
  code: 'WORK_CENTER',
  id: 'Work Center',
  en: 'Work Center',
  geo: false
}, {
  code: 'POOL',
  id: 'Pool',
  en: 'Pool',
  geo: false
}, {
  code: 'GARASI',
  id: 'Garasi',
  en: 'Garage',
  geo: false
}, {
  code: 'RUANG_SERVER',
  id: 'Ruang Server',
  en: 'Server Room',
  geo: false
}, {
  code: 'RACK',
  id: 'Rak',
  en: 'Rack',
  geo: false
}];
const levelType = code => LEVEL_TYPES.find(l => l.code === code);
exports.levelType = levelType;
const levelLabel = (code, lang = 'id') => {
  const l = levelType(code);
  return l ? lang === 'en' ? l.en : l.id : code;
};

// Aturan induk-anak (Sheet 4). parent=null → boleh root. max=maksimal bersarang di diri sendiri.
exports.levelLabel = levelLabel;
const LEVEL_RULES = exports.LEVEL_RULES = [
// SHARED — geografis + site
{
  domain: 'SHARED',
  parent: null,
  child: 'NEGARA'
}, {
  domain: 'SHARED',
  parent: 'NEGARA',
  child: 'PROVINSI'
}, {
  domain: 'SHARED',
  parent: 'PROVINSI',
  child: 'KOTA'
}, {
  domain: 'SHARED',
  parent: 'KOTA',
  child: 'SITE'
}, {
  domain: 'SHARED',
  parent: null,
  child: 'SITE'
},
// jalur pendek single-city
// IT
{
  domain: 'IT',
  parent: 'SITE',
  child: 'GEDUNG'
}, {
  domain: 'IT',
  parent: 'GEDUNG',
  child: 'LANTAI'
}, {
  domain: 'IT',
  parent: 'LANTAI',
  child: 'RUANG_SERVER'
}, {
  domain: 'IT',
  parent: 'SITE',
  child: 'RUANG_SERVER'
}, {
  domain: 'IT',
  parent: 'RUANG_SERVER',
  child: 'RACK'
},
// FLEET
{
  domain: 'FLEET',
  parent: 'SITE',
  child: 'POOL',
  required: true
}, {
  domain: 'FLEET',
  parent: 'POOL',
  child: 'GARASI'
},
// MFG
{
  domain: 'MFG',
  parent: 'SITE',
  child: 'PLANT',
  required: true
}, {
  domain: 'MFG',
  parent: 'PLANT',
  child: 'AREA',
  required: true,
  max: 2
}, {
  domain: 'MFG',
  parent: 'AREA',
  child: 'LINE',
  required: true
}, {
  domain: 'MFG',
  parent: 'LINE',
  child: 'WORK_CENTER'
},
// HC
{
  domain: 'HC',
  parent: 'SITE',
  child: 'RUMAH_SAKIT',
  required: true
}, {
  domain: 'HC',
  parent: 'RUMAH_SAKIT',
  child: 'GEDUNG',
  required: true
}, {
  domain: 'HC',
  parent: 'GEDUNG',
  child: 'LANTAI',
  required: true
}, {
  domain: 'HC',
  parent: 'LANTAI',
  child: 'WARD',
  required: true
}, {
  domain: 'HC',
  parent: 'WARD',
  child: 'ZONA'
}, {
  domain: 'HC',
  parent: 'WARD',
  child: 'ROOM'
},
// ESTHINK — Retail & F&B. Outlet adalah NODE di pohon yang sama, bukan tabel
// sendiri; zona outlet adalah anaknya. Jalur pendek KOTA→OUTLET disediakan
// karena outlet ritel jarang berada di bawah "Site".
{
  domain: 'ESTHINK',
  parent: 'KOTA',
  child: 'OUTLET'
}, {
  domain: 'ESTHINK',
  parent: 'SITE',
  child: 'OUTLET'
}, {
  domain: 'ESTHINK',
  parent: 'OUTLET',
  child: 'ZONA'
},
// BLD
{
  domain: 'BLD',
  parent: 'SITE',
  child: 'GEDUNG',
  required: true
}, {
  domain: 'BLD',
  parent: 'GEDUNG',
  child: 'LANTAI',
  required: true
}, {
  domain: 'BLD',
  parent: 'LANTAI',
  child: 'ZONA'
},
// Tingkat Building yang disepakati: Site → Gedung → Lantai → Zona → Ruang.
// Ruang hanya boleh di bawah Zona (tidak ada jalan pintas Lantai → Ruang).
{
  domain: 'BLD',
  parent: 'ZONA',
  child: 'ROOM'
}];
const DOMAINS = exports.DOMAINS = [{
  key: 'ALL',
  label: 'Semua'
}, {
  key: 'IT',
  label: 'IT Infrastructure'
}, {
  key: 'FLEET',
  label: 'Fleet & Vehicle'
}, {
  key: 'MFG',
  label: 'Manufacturing'
}, {
  key: 'HC',
  label: 'Healthcare'
}, {
  key: 'BLD',
  label: 'Building'
}, {
  key: 'ESTHINK',
  label: 'ESTHINK — Retail & F&B'
}];

// Level type yang diizinkan sebagai anak dari parentCode pada domain tsb.
function allowedChildren(parentCode, domain = 'ALL') {
  const rules = LEVEL_RULES.filter(r => (r.parent || null) === (parentCode || null) && (domain === 'ALL' || r.domain === domain || r.domain === 'SHARED'));
  return [...new Set(rules.map(r => r.child))];
}
// Root BOLEH level apa pun (tidak dipaksa Negara/Site).
function allowedRoots(domain = 'ALL') {
  return domain === 'ALL' ? LEVEL_TYPES.map(l => l.code) : levelsForDomain(domain);
}
// Semua level yang berada DI BAWAH parentCode (transitif via aturan) — boleh skip level.
// Dipakai saat tambah sub-lokasi: tidak dibatasi ke satu anak langsung.
function descendantLevels(parentCode, domain = 'ALL') {
  const out = new Set();
  const stack = [parentCode];
  while (stack.length) {
    const p = stack.pop();
    allowedChildren(p, domain).forEach(c => {
      if (!out.has(c)) {
        out.add(c);
        stack.push(c);
      }
    });
  }
  return [...out];
}
// Level code yang muncul di view sebuah domain (parent+child dari rule domain + SHARED).
function levelsForDomain(domain) {
  if (domain === 'ALL') return LEVEL_TYPES.map(l => l.code);
  const set = new Set();
  LEVEL_RULES.filter(r => r.domain === domain || r.domain === 'SHARED').forEach(r => {
    if (r.parent) set.add(r.parent);
    set.add(r.child);
  });
  return [...set];
}
// Domain mana saja yang memakai level code ini (untuk badge di node).
function domainsUsing(code) {
  return [...new Set(LEVEL_RULES.filter(r => r.child === code || r.parent === code).map(r => r.domain))].filter(d => d !== 'SHARED');
}

// ── Penguncian domain per jalur (lineage lock) ───────────────────────────────
// Sebuah pasangan induk-anak "tegas" bila hanya satu domain yang punya rule itu.
// Contoh: RUMAH_SAKIT → GEDUNG hanya ada di HC ⇒ tegas HC.
//         SITE        → GEDUNG ada di IT & BLD ⇒ ambigu (null).
function pairDomain(parentCode, childCode) {
  const doms = [...new Set(LEVEL_RULES.filter(r => r.child === childCode && (r.parent || null) === (parentCode || null)).map(r => r.domain))].filter(d => d !== 'SHARED');
  return doms.length === 1 ? doms[0] : null;
}

// Domain yang MENGIKAT sebuah node, ditelusuri dari jalur leluhurnya.
// Begitu satu pasangan di jalur itu tegas, seluruh subtree di bawahnya terkunci
// di domain tsb — mis. apa pun di bawah Rumah Sakit wajib HC. null = netral.
function lineageDomain(nodes, nodeId) {
  if (!nodeId) return null;
  const path = pathOf(nodes, nodeId);
  for (let i = path.length - 1; i > 0; i--) {
    const d = pairDomain(path[i - 1].levelCode, path[i].levelCode);
    if (d) return d;
  }
  if (!path.length) return null;
  const rootDoms = domainsUsing(path[0].levelCode); // root: tegas bila hanya 1 domain memakainya
  return rootDoms.length === 1 ? rootDoms[0] : null;
}

// Domain efektif untuk memfilter opsi level: kunci jalur menang atas filter layar.
function effectiveDomain(nodes, parentId, viewDomain = 'ALL') {
  return lineageDomain(nodes, parentId) || viewDomain;
}

// Node lama yang melanggar kunci jalur (data localStorage sebelum aturan ini).
// Return domain yang seharusnya, atau null bila node sah.
function lineageViolation(nodes, node) {
  const lock = lineageDomain(nodes, node.parentId);
  if (!lock) return null;
  const doms = domainsUsing(node.levelCode);
  return doms.length && !doms.includes(lock) ? lock : null;
}

// ── Tree ops (flat array node) ──────────────────────────────────────────────
const n = (id, parentId, levelCode, name) => ({
  id,
  parentId,
  levelCode,
  name
});
function seed() {
  const ids = {};
  const mk = (key, parentKey, levelCode, name) => {
    const id = uid();
    ids[key] = id;
    return n(id, parentKey ? ids[parentKey] : null, levelCode, name);
  };
  return [mk('id', null, 'NEGARA', 'Indonesia'), mk('jabar', 'id', 'PROVINSI', 'Jawa Barat'),
  // Bandung — HC + BLD + IT + Fleet
  mk('bdg', 'jabar', 'KOTA', 'Bandung'), mk('siteBdg', 'bdg', 'SITE', 'Site Bandung'), mk('hq', 'siteBdg', 'GEDUNG', 'Gedung HQ'), mk('hqL1', 'hq', 'LANTAI', 'Lantai 1'), mk('hqZonaLobi', 'hqL1', 'ZONA', 'Zona Lobi'), mk('dc', 'hq', 'LANTAI', 'Lantai 3 · Data Center'), mk('sr', 'dc', 'RUANG_SERVER', 'Ruang Server DC'), mk('rack', 'sr', 'RACK', 'Rack A-04'), mk('rs', 'siteBdg', 'RUMAH_SAKIT', 'RS Nusantara'), mk('rsA', 'rs', 'GEDUNG', 'Gedung A'), mk('rsL2', 'rsA', 'LANTAI', 'Lantai 2'), mk('icu', 'rsL2', 'WARD', 'ICU'), mk('icuZona', 'icu', 'ZONA', 'Zona Isolasi'), mk('pool', 'siteBdg', 'POOL', 'Pool Bandung'), mk('garasi', 'pool', 'GARASI', 'Garasi Utara'),
  // ── ESTHINK — Retail & F&B ──────────────────────────────────────
  // Outlet & zona di sini sengaja dicocokkan dengan lib/esthinkData.js
  // supaya pohon lokasi dan layar Outlets/Zone bicara tentang benda yang sama.
  mk('dki', 'id', 'PROVINSI', 'DKI Jakarta'), mk('jkt_u', 'dki', 'KOTA', 'Jakarta Utara'), mk('outKG', 'jkt_u', 'OUTLET', 'Kelapa Gading Flagship'), mk('kgEnt', 'outKG', 'ZONA', 'Main Entrance'), mk('kgWmn', 'outKG', 'ZONA', 'Womenswear'), mk('kgMen', 'outKG', 'ZONA', 'Menswear'), mk('kgBty', 'outKG', 'ZONA', 'Beauty & Fragrance'), mk('kgFit', 'outKG', 'ZONA', 'Fitting Rooms'), mk('kgChk', 'outKG', 'ZONA', 'Checkout'), mk('kgCafe', 'outKG', 'ZONA', 'Café Corner'), mk('kgKids', 'outKG', 'ZONA', 'Kids & Toys'), mk('jkt_p', 'dki', 'KOTA', 'Jakarta Pusat'),
  // Site IT tempat probe agent Jakarta & Surabaya berada — tanpa ini aset
  // yang dipantau agent tersebut tidak punya tempat di hierarki.
  mk('siteJkt', 'jkt_p', 'SITE', 'Site Jakarta Pusat'), mk('jktDc', 'siteJkt', 'GEDUNG', 'Gedung Data Center'), mk('jktSr', 'jktDc', 'RUANG_SERVER', 'Ruang Server Lt.2'), mk('jktRack', 'jktSr', 'RACK', 'Rack B-01'), mk('jktNoc', 'siteJkt', 'GEDUNG', 'Gedung Kantor Pusat'), mk('outPS', 'jkt_p', 'OUTLET', 'Plaza Senayan Store'), mk('outGI', 'jkt_p', 'OUTLET', 'Grand Indonesia Supermarket'), mk('jkt_s', 'dki', 'KOTA', 'Jakarta Selatan'), mk('outKL', 'jkt_s', 'OUTLET', 'Kopi Lumbung — Kemang'), mk('klEnt', 'outKL', 'ZONA', 'Entrance'), mk('klOrd', 'outKL', 'ZONA', 'Order Counter'), mk('klPck', 'outKL', 'ZONA', 'Pickup'), mk('klIn', 'outKL', 'ZONA', 'Indoor Seating'), mk('klOut', 'outKL', 'ZONA', 'Outdoor Seating'), mk('outBS', 'jkt_s', 'OUTLET', 'Bistro Senopati'), mk('bant', 'id', 'PROVINSI', 'Banten'), mk('tngs', 'bant', 'KOTA', 'Tangerang Selatan'), mk('outQB', 'tngs', 'OUTLET', 'QSR Bintaro Drive-Thru'), mk('outPVJ', 'bdg', 'OUTLET', 'Bandung Paris van Java'), mk('jatim', 'id', 'PROVINSI', 'Jawa Timur'), mk('sby', 'jatim', 'KOTA', 'Surabaya'), mk('siteSby', 'sby', 'SITE', 'Site Surabaya'), mk('sbyDc', 'siteSby', 'GEDUNG', 'Gedung Regional Jatim'), mk('sbySr', 'sbyDc', 'RUANG_SERVER', 'Ruang Server Regional'), mk('outSB', 'sby', 'OUTLET', 'Surabaya Tunjungan Café'),
  // Cikarang — MFG
  mk('ckr', 'jabar', 'KOTA', 'Cikarang'), mk('siteCkr', 'ckr', 'SITE', 'Site Cikarang'), mk('plant', 'siteCkr', 'PLANT', 'Plant Cikarang'), mk('areaIE', 'plant', 'AREA', 'Area Injection & Extrusion'), mk('lineExtr', 'areaIE', 'LINE', 'Line Extrusion A'), mk('lineInj', 'areaIE', 'LINE', 'Line Injection B'), mk('areaMach', 'plant', 'AREA', 'Area Machining'), mk('lineMach', 'areaMach', 'LINE', 'Line Machining C'), mk('areaAP', 'plant', 'AREA', 'Area Assembly & Packaging'), mk('lineAsm', 'areaAP', 'LINE', 'Line Assembly F'), mk('linePack', 'areaAP', 'LINE', 'Line Packaging D'), mk('lineWeld', 'areaAP', 'LINE', 'Line Welding E')];
}
function loadNodes(tid) {
  try {
    const raw = localStorage.getItem(KEY(tid));
    if (raw) {
      const a = JSON.parse(raw);
      if (Array.isArray(a)) return withSeedSites(tid, a);
    }
  } catch {}
  const s = seed();
  saveNodes(tid, s);
  return s;
}

// Data yang sudah tersimpan di browser tidak dihapus. Hanya node SITE dari seed
// yang belum ada (beserta turunannya) yang ditambahkan, dan hanya bila induknya
// — dicocokkan dari nama — memang ada. Hierarki buatan pengguna tidak disentuh.
function withSeedSites(tid, stored) {
  const names = new Set(stored.map(x => x.name));
  const s = seed();
  const add = [];
  s.filter(x => x.levelCode === 'SITE' && !names.has(x.name)).forEach(site => {
    const seedParent = s.find(x => x.id === site.parentId);
    const parent = seedParent && stored.find(x => x.name === seedParent.name && x.levelCode === seedParent.levelCode);
    if (!parent) return;
    const idMap = {
      [site.id]: uid()
    };
    add.push({
      ...site,
      id: idMap[site.id],
      parentId: parent.id
    });
    const q = [site.id];
    while (q.length) {
      const pid = q.shift();
      s.filter(x => x.parentId === pid).forEach(c => {
        idMap[c.id] = uid();
        add.push({
          ...c,
          id: idMap[c.id],
          parentId: idMap[pid]
        });
        q.push(c.id);
      });
    }
  });
  if (!add.length) return stored;
  const next = [...stored, ...add];
  saveNodes(tid, next);
  return next;
}
const norm = v => String(v || '').toLowerCase().replace(/^site\s+/, '').trim();

/**
 * Node SITE di Hierarki Lokasi yang diwakili satu baris Site Master.
 * Rantainya: Agent → Site (Site Master) → Hierarki. Sambungannya disimpan di
 * kolom `hier_node` (id node) — atau `hier_name` pada data contoh. Pencocokan
 * nama hanya dipakai sebagai jaring pengaman untuk site lama yang belum
 * dipetakan, dan sengaja tidak menebak lebih jauh dari itu.
 */
function siteNodeForSite(nodes, site) {
  if (!site) return null;
  if (site.hier_node) {
    const n = nodes.find(x => x.id === site.hier_node);
    if (n) return n;
  }
  if (site.hier_name) {
    const n = nodes.find(x => x.levelCode === 'SITE' && x.name === site.hier_name);
    if (n) return n;
  }
  const want = norm(site.name);
  return nodes.find(x => x.levelCode === 'SITE' && norm(x.name) === want) || null;
}

/**
 * Site di Hierarki Lokasi tempat sebuah probe agent berada — lewat Site Master.
 * Agent menyimpan NAMA site; site itu yang memegang rujukan ke hierarki.
 * Null bila site-nya belum dipetakan, dan itu memang harus terlihat, bukan
 * ditebak dari kemiripan nama kota.
 */
function siteNodeForAgent(nodes, agent, sites = []) {
  if (!agent) return null;
  const site = sites.find(s => s.name === agent.site) || null;
  const viaSite = siteNodeForSite(nodes, site);
  if (viaSite) return viaSite;
  // Site Master belum dimuat (mis. dipanggil sebelum fetch selesai): jatuh ke
  // pencocokan nama supaya layar tidak kosong seketika.
  if (sites.length) return null;
  const want = norm(agent.site);
  return nodes.find(x => x.levelCode === 'SITE' && norm(x.name) === want) || null;
}

/** Node di dalam satu site (termasuk site-nya sendiri) — pilihan "Hierarki Lokasi". */
function nodesUnderSite(nodes, siteId) {
  if (!siteId) return [];
  const root = nodes.find(x => x.id === siteId);
  const out = root ? [{
    ...root,
    depth: 0
  }] : [];
  const walk = (pid, depth) => nodes.filter(x => x.parentId === pid).forEach(c => {
    out.push({
      ...c,
      depth
    });
    walk(c.id, depth + 1);
  });
  walk(siteId, 1);
  return out;
}
// Node yang relevan untuk view domain (mis. 'MFG' → geo/site + plant/area/line/wc).
function loadDomainNodes(tid, domainKey) {
  const levels = levelsForDomain(domainKey);
  return loadNodes(tid).filter(n => levels.includes(n.levelCode));
}
function saveNodes(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addNode(tid, node) {
  const next = [...loadNodes(tid), {
    id: uid(),
    ...node
  }];
  saveNodes(tid, next);
  return next;
}
function renameNode(tid, id, name) {
  const next = loadNodes(tid).map(x => x.id === id ? {
    ...x,
    name
  } : x);
  saveNodes(tid, next);
  return next;
}
// RESTRICT: tolak hapus bila punya anak (: penghapusan ditolak bila masih dipakai).
function removeNode(tid, id) {
  const list = loadNodes(tid);
  if (list.some(x => x.parentId === id)) return {
    list,
    error: 'Punya sub-lokasi — pindahkan/hapus dulu.'
  };
  const next = list.filter(x => x.id !== id);
  saveNodes(tid, next);
  return {
    list: next
  };
}
const childrenOf = (nodes, id) => nodes.filter(x => (x.parentId || null) === (id || null));
exports.childrenOf = childrenOf;
function flatten(nodes, rootId = null, depth = 0, acc = []) {
  childrenOf(nodes, rootId).forEach(c => {
    acc.push({
      ...c,
      depth
    });
    flatten(nodes, c.id, depth + 1, acc);
  });
  return acc;
}
function descendantsOf(nodes, id) {
  const out = [];
  const rec = p => childrenOf(nodes, p).forEach(c => {
    out.push(c);
    rec(c.id);
  });
  rec(id);
  return out;
}
function pathOf(nodes, id) {
  const out = [];
  let cur = nodes.find(x => x.id === id);
  while (cur) {
    out.unshift(cur);
    cur = cur.parentId ? nodes.find(x => x.id === cur.parentId) : null;
  }
  return out;
}
});
