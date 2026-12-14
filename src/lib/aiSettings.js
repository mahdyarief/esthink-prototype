esp.define("lib/aiSettings.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.usageKey = exports.todayKey = exports.settingsKey = exports.saveAiSettings = exports.saveAiConfig = exports.resolveLimit = exports.loadAiUsage = exports.loadAiSettings = exports.loadAiConfig = exports.configKey = exports.DEFAULT_LIMITS = void 0;
// ============================================================================
// AI Chat daily-limit settings & usage — shared by the AI Chat screen and the
// Settings ▸ Setting AI Limit submenu. Backed by localStorage, per tenant/day.
//
// Limit bisa diatur berlapis (feedback demo): default per company, override per
// grup, dan override per user. Prioritas efektif: user > grup > company.
// ============================================================================
const DEFAULT_LIMITS = exports.DEFAULT_LIMITS = {
  maxHits: 50,
  maxTokens: 100000,
  staticMode: false
};
const todayKey = () => new Date().toISOString().slice(0, 10);
// Pemakaian dihitung per-subjek (mis. email user) agar limit per-user berarti.
exports.todayKey = todayKey;
const usageKey = (tid, who = 'anon') => `atlasone_ai_usage_${tid ?? 'anon'}_${who}_${todayKey()}`;
exports.usageKey = usageKey;
const settingsKey = tid => `atlasone_ai_settings_${tid ?? 'anon'}`; // company (flat) — kompat lama
exports.settingsKey = settingsKey;
const configKey = tid => `atlasone_ai_config_${tid ?? 'anon'}`; // berlapis (company/groups/users)

// ── Company-level (kompat lama; dipakai sebagai default) ────────────────────
exports.configKey = configKey;
const loadAiSettings = tid => {
  try {
    const s = JSON.parse(localStorage.getItem(settingsKey(tid)) || 'null');
    return s ? {
      ...DEFAULT_LIMITS,
      ...s
    } : {
      ...DEFAULT_LIMITS
    };
  } catch {
    return {
      ...DEFAULT_LIMITS
    };
  }
};
exports.loadAiSettings = loadAiSettings;
const saveAiSettings = (tid, next) => {
  try {
    localStorage.setItem(settingsKey(tid), JSON.stringify(next));
  } catch {}
};

// ── Berlapis: { company, groups:{[name]:{maxHits,maxTokens}}, users:{[email]:…} }
exports.saveAiSettings = saveAiSettings;
const loadAiConfig = tid => {
  let cfg = {};
  try {
    cfg = JSON.parse(localStorage.getItem(configKey(tid)) || 'null') || {};
  } catch {
    cfg = {};
  }
  return {
    company: {
      ...loadAiSettings(tid),
      ...(cfg.company || {})
    },
    groups: cfg.groups || {},
    users: cfg.users || {}
  };
};
exports.loadAiConfig = loadAiConfig;
const saveAiConfig = (tid, cfg) => {
  try {
    localStorage.setItem(configKey(tid), JSON.stringify(cfg));
  } catch {}
  // Simpan juga company ke key lama supaya kompat dengan pembaca lama.
  saveAiSettings(tid, cfg.company);
};

// Limit efektif untuk seorang subjek { email, group }. user > grup > company.
exports.saveAiConfig = saveAiConfig;
const resolveLimit = (tid, subject = {}) => {
  const cfg = loadAiConfig(tid);
  let out = {
    ...DEFAULT_LIMITS,
    ...cfg.company
  };
  let source = 'company';
  const g = subject.group && cfg.groups[subject.group];
  if (g) {
    out = {
      ...out,
      ...num(g)
    };
    source = `grup: ${subject.group}`;
  }
  const u = subject.email && cfg.users[subject.email];
  if (u) {
    out = {
      ...out,
      ...num(u)
    };
    source = `user: ${subject.email}`;
  }
  return {
    ...out,
    source
  };
};
// Ambil hanya field numerik yang terisi (override tidak menimpa dengan kosong).
exports.resolveLimit = resolveLimit;
const num = o => {
  const r = {};
  if (o.maxHits != null && o.maxHits !== '') r.maxHits = Number(o.maxHits);
  if (o.maxTokens != null && o.maxTokens !== '') r.maxTokens = Number(o.maxTokens);
  return r;
};
const loadAiUsage = (tid, who = 'anon') => {
  try {
    const u = JSON.parse(localStorage.getItem(usageKey(tid, who)) || 'null');
    return u && u.date === todayKey() ? {
      hits: u.hits || 0,
      tokens: u.tokens || 0
    } : {
      hits: 0,
      tokens: 0
    };
  } catch {
    return {
      hits: 0,
      tokens: 0
    };
  }
};
exports.loadAiUsage = loadAiUsage;
});
