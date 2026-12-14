esp.define("lib/aiPackages.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.tierKey = exports.tierDiff = exports.tenantCeiling = exports.saveTier = exports.overCeiling = exports.loadTier = exports.countOverCeiling = exports.classifyPkg = exports.classifyInsight = exports.clampToCeiling = exports.ceilingOf = exports.aiActive = exports.activeAnalyses = exports.TIER_OPTIONS = exports.TIER_BY_KEY = exports.TIERS = exports.NO_TIER = exports.DEFAULT_TIER = exports.ANALYSIS_BY_KEY = exports.ANALYSES = exports.AI_MODULES = void 0;
var _aiSettings = require("./aiSettings");
// ============================================================================
// AI Analytics — analysis types + package tiers (hardcode). The active tier
// (set in Admin Console ▸ Package AI Analytics, per company) decides which
// analysis types run, and therefore which anomalies appear on the AI &
// Analytics screen of each module. Lihat docs/PRD_Package_AI_Analytics.md.
// ============================================================================

// The individual analysis types, per modul. `window` = interval jalan (seberapa
// sering analisa dihitung ulang) — tampilkan sebagai "tiap 5 menit".
const ANALYSES = exports.ANALYSES = [{
  key: 'availability',
  module: 'it',
  name: 'Availability',
  window: '5 menit',
  scope: ['icmp.ping', 'http.probe', 'tcp.port', 'uptime']
}, {
  key: 'server',
  module: 'it',
  name: 'Server Resource',
  window: '1 jam',
  scope: ['cpu.util', 'mem.util', 'disk.util', 'load.avg']
}, {
  key: 'network',
  module: 'it',
  name: 'Network Anomaly',
  window: '24 jam',
  scope: ['interface.in/out', 'packet.loss', 'latency', 'bgp.state']
}, {
  key: 'security',
  module: 'it',
  name: 'Security',
  window: '15 menit',
  scope: ['auth.fail', 'ids.alert', 'port.scan', 'firewall.deny']
}, {
  key: 'fleet-efficiency',
  module: 'fleet',
  name: 'Efisiensi Operasional',
  window: '1 jam',
  scope: ['idle.pct', 'fuel.level', 'fuel.eff']
}, {
  key: 'fleet-health',
  module: 'fleet',
  name: 'Kesehatan Kendaraan',
  window: '1 jam',
  scope: ['engine.dtc', 'battery.health', 'brake.fluid.level']
}, {
  key: 'fleet-driver',
  module: 'fleet',
  name: 'Perilaku Pengemudi',
  window: '24 jam',
  scope: ['harsh.braking', 'harsh.accel', 'speeding']
}, {
  key: 'fleet-coldchain',
  module: 'fleet',
  name: 'Cold-Chain Prediktif',
  window: '15 menit',
  scope: ['temp.compartment', 'door.open', 'precool']
}];
const ANALYSIS_BY_KEY = exports.ANALYSIS_BY_KEY = Object.fromEntries(ANALYSES.map(a => [a.key, a]));
const AI_MODULES = exports.AI_MODULES = [{
  key: 'it',
  name: 'IT Infrastructure'
}, {
  key: 'fleet',
  name: 'Fleet & Vehicle'
}];

// Package tiers — each bundles a set of analysis types (lintas modul).
// `ceiling` = PLAFON kuota AI Chat harian yang dibawa paket (FR-SPF-032).
// Batas per Company/Group/User boleh lebih rendah, TIDAK boleh melebihi plafon ini.
// `rank` menentukan naik/turun paket.
const TIERS = exports.TIERS = [{
  key: 'basic',
  rank: 1,
  name: 'Basic',
  desc: 'Pemantauan dasar: ketersediaan, resource server, efisiensi & kesehatan armada.',
  analyses: ['availability', 'server', 'fleet-efficiency', 'fleet-health'],
  ceiling: {
    maxHits: 30,
    maxTokens: 60000
  }
}, {
  key: 'standard',
  rank: 2,
  name: 'Standard',
  desc: 'Basic + anomali jaringan & perilaku pengemudi.',
  analyses: ['availability', 'server', 'network', 'fleet-efficiency', 'fleet-health', 'fleet-driver'],
  ceiling: {
    maxHits: 100,
    maxTokens: 200000
  }
}, {
  key: 'advanced',
  rank: 3,
  name: 'Advanced',
  desc: 'Seluruh paket analisa, termasuk keamanan & cold-chain prediktif.',
  analyses: ['availability', 'server', 'network', 'security', 'fleet-efficiency', 'fleet-health', 'fleet-driver', 'fleet-coldchain'],
  ceiling: {
    maxHits: 300,
    maxTokens: 750000
  }
}];
// "Tidak aktif" — tanpa analisa, tanpa plafon AI Chat; menu AI & Analytics
// disembunyikan. Bukan kartu katalog, jadi tidak masuk TIERS.
const NO_TIER = exports.NO_TIER = {
  key: 'none',
  rank: 0,
  name: 'Tidak aktif',
  desc: 'Add-on AI Analytics belum dibeli.',
  analyses: [],
  ceiling: {
    maxHits: 0,
    maxTokens: 0
  }
};
const TIER_OPTIONS = exports.TIER_OPTIONS = [NO_TIER, ...TIERS];
const TIER_BY_KEY = exports.TIER_BY_KEY = Object.fromEntries(TIER_OPTIONS.map(t => [t.key, t]));
// Company yang belum pernah ditetapkan paketnya: demo tetap Standard supaya
// tenant contoh tidak kehilangan menu. Di BE, company baru = 'none' (PRD U3).
const DEFAULT_TIER = exports.DEFAULT_TIER = 'standard';

// Active tier persistence (per tenant).
const tierKey = tid => `atlasone_ai_tier_${tid ?? 'anon'}`;
exports.tierKey = tierKey;
const loadTier = tid => {
  try {
    const t = localStorage.getItem(tierKey(tid));
    return TIER_BY_KEY[t] ? t : DEFAULT_TIER;
  } catch {
    return DEFAULT_TIER;
  }
};
exports.loadTier = loadTier;
const saveTier = (tid, key) => {
  try {
    localStorage.setItem(tierKey(tid), key);
  } catch {}
};

/** Paket AI Analytics tenant ini aktif (bukan "Tidak aktif")? */
exports.saveTier = saveTier;
const aiActive = tid => loadTier(tid) !== NO_TIER.key;

/** Analisa aktif untuk satu modul. */
exports.aiActive = aiActive;
const activeAnalyses = (tierKey, module) => (TIER_BY_KEY[tierKey]?.analyses ?? []).filter(k => ANALYSIS_BY_KEY[k]?.module === module);

/** Analisa yang ditambah/dihentikan bila paket berganti from → to. */
exports.activeAnalyses = activeAnalyses;
const tierDiff = (from, to) => {
  const a = new Set(TIER_BY_KEY[from]?.analyses ?? []),
    b = new Set(TIER_BY_KEY[to]?.analyses ?? []);
  return {
    added: [...b].filter(k => !a.has(k)),
    removed: [...a].filter(k => !b.has(k))
  };
};

/** Plafon kuota AI Chat dari paket aktif sebuah tenant. */
exports.tierDiff = tierDiff;
const ceilingOf = tierKey => TIER_BY_KEY[tierKey]?.ceiling ?? TIER_BY_KEY[DEFAULT_TIER].ceiling;
exports.ceilingOf = ceilingOf;
const tenantCeiling = tid => ceilingOf(loadTier(tid));

/** Apakah sebuah batas melampaui plafon paket? */
exports.tenantCeiling = tenantCeiling;
const overCeiling = (limit, ceiling) => (Number(limit?.maxHits) || 0) > ceiling.maxHits || (Number(limit?.maxTokens) || 0) > ceiling.maxTokens;

/**
 * Potong semua lapis kuota (company, grup, user) ke plafon. Dipanggil saat
 * paket turun. Mengembalikan daftar lapis yang dipotong (untuk audit).
 */
exports.overCeiling = overCeiling;
const clampToCeiling = (tid, ceiling) => {
  const cfg = (0, _aiSettings.loadAiConfig)(tid);
  const clipped = [];
  const clip = (o, label) => {
    if (!o) return o;
    const next = {
      ...o
    };
    let hit = false;
    if (o.maxHits !== '' && o.maxHits != null && Number(o.maxHits) > ceiling.maxHits) {
      next.maxHits = ceiling.maxHits;
      hit = true;
    }
    if (o.maxTokens !== '' && o.maxTokens != null && Number(o.maxTokens) > ceiling.maxTokens) {
      next.maxTokens = ceiling.maxTokens;
      hit = true;
    }
    if (hit) clipped.push(label);
    return next;
  };
  const next = {
    company: clip(cfg.company, 'Default company'),
    groups: Object.fromEntries(Object.entries(cfg.groups).map(([k, v]) => [k, clip(v, `Grup ${k}`)])),
    users: Object.fromEntries(Object.entries(cfg.users).map(([k, v]) => [k, clip(v, `User ${k}`)]))
  };
  if (clipped.length) (0, _aiSettings.saveAiConfig)(tid, next);
  return clipped;
};

/** Jumlah lapis kuota yang akan dipotong bila plafon menjadi `ceiling`. */
exports.clampToCeiling = clampToCeiling;
const countOverCeiling = (tid, ceiling) => {
  const cfg = (0, _aiSettings.loadAiConfig)(tid);
  return [cfg.company, ...Object.values(cfg.groups), ...Object.values(cfg.users)].filter(o => o && overCeiling(o, ceiling)).length;
};

// Petakan metrik anomali ke salah satu analysis type.
exports.countOverCeiling = countOverCeiling;
const classifyPkg = metric => {
  const m = String(metric).toLowerCase();
  if (/cpu|mem|ram|disk|load|storage/.test(m)) return 'server';
  if (/auth|login|ids|ips|threat|scan|firewall|deny|intrusion|security/.test(m)) return 'security';
  if (/ping|probe|uptime|availab|reachab|icmp|http|tcp/.test(m)) return 'availability';
  return 'network';
};

/** Jenis analisa sebuah insight IT — ditebak dari judul+isi sampai BE mengisi
 *  `analysis_key` sendiri (PRD G1/G2). */
exports.classifyPkg = classifyPkg;
const classifyInsight = ins => {
  const t = `${ins?.title ?? ''} ${ins?.body ?? ''}`.toLowerCase();
  if (/wan|latency|packet|bgp|interface|bandwidth/.test(t)) return 'network';
  if (/utiliz|utilisasi/.test(t)) return 'server';
  return classifyPkg(t);
};
exports.classifyInsight = classifyInsight;
});
