esp.define("lib/aiQuota.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.DEFAULT_QUOTA = exports.DEFAULT_PER_USER = void 0;
exports.clampToPlafon = clampToPlafon;
exports.monthLabel = exports.loadTenantLimits = exports.loadQuotaHistory = exports.loadQuota = exports.lastMonths = void 0;
exports.monthUsage = monthUsage;
exports.quotaFor = exports.pct = exports.nextReset = void 0;
exports.quotaStatus = quotaStatus;
exports.saveQuota = saveQuota;
exports.saveTenantLimits = void 0;
exports.topUsage = topUsage;
exports.ymOf = void 0;
var _aiSettings = require("./aiSettings");
// ============================================================================
// Kuota AI BULANAN per company — dipakai Admin Console ▸ Kuota & Pemakaian AI
// (PRD AI Chat v2.0, bagian 2 & PRD A).
//
// Dua satuan, dihitung terpisah: pertanyaan dan dokumen yang di-generate.
// Token bukan batas lagi, hanya metrik internal.
//
// Plafon company + riwayat perubahannya disimpan di localStorage. PEMAKAIAN di
// sini data contoh (deterministik per company + bulan) — di produk nyata angka
// ini datang dari Gateway AI, bukan dari browser.
// ============================================================================

// Nilai awal demo. BUKAN default resmi per paket — angka per tier belum
// ditetapkan Estrada (pertanyaan terbuka PRD §3.4).
const DEFAULT_QUOTA = exports.DEFAULT_QUOTA = {
  maxQuestions: 1500,
  maxDocs: 50,
  aiMode: 'cloud',
  staticOnExhaust: true
};
const qKey = tid => `atlasone_ai_quota_${tid ?? 'anon'}`;
const hKey = tid => `atlasone_ai_quota_hist_${tid ?? 'anon'}`;
const readJson = (k, fb) => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null') ?? fb;
  } catch {
    return fb;
  }
};
const writeJson = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const n = v => Number(v).toLocaleString('id-ID');
const FIELDS = [{
  key: 'maxQuestions',
  label: 'Plafon pertanyaan/bulan',
  fmt: n
}, {
  key: 'maxDocs',
  label: 'Plafon dokumen/bulan',
  fmt: n
}, {
  key: 'aiMode',
  label: 'Mode AI',
  fmt: v => v === 'static' ? 'Statis' : 'Cloud'
}, {
  key: 'staticOnExhaust',
  label: 'Statis saat habis',
  fmt: v => v ? 'Ya' : 'Tidak'
}];
const loadQuota = tid => ({
  ...DEFAULT_QUOTA,
  ...readJson(qKey(tid), {})
});
exports.loadQuota = loadQuota;
const loadQuotaHistory = tid => readJson(hKey(tid), []);

/** Simpan plafon + catat nilai lama → baru. Mengembalikan daftar perubahan. */
exports.loadQuotaHistory = loadQuotaHistory;
function saveQuota(tid, next, {
  reason,
  actor = 'Estrada Admin'
}) {
  const prev = loadQuota(tid);
  const changes = FIELDS.filter(f => prev[f.key] !== next[f.key]).map(f => ({
    label: f.label,
    from: f.fmt(prev[f.key]),
    to: f.fmt(next[f.key])
  }));
  if (!changes.length) return [];
  writeJson(qKey(tid), {
    ...prev,
    ...next
  });
  writeJson(hKey(tid), [{
    at: Date.now(),
    actor,
    reason,
    changes
  }, ...loadQuotaHistory(tid)].slice(0, 100));
  // AI Chat masih membaca flag lama `staticMode` (= statis saat kuota habis).
  const cfg = (0, _aiSettings.loadAiConfig)(tid);
  (0, _aiSettings.saveAiConfig)(tid, {
    ...cfg,
    company: {
      ...cfg.company,
      staticMode: !!next.staticOnExhaust
    }
  });
  return changes;
}

// ── Periode ─────────────────────────────────────────────────────────────────
const ymOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
exports.ymOf = ymOf;
const lastMonths = (count = 6) => Array.from({
  length: count
}, (_, i) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - i);
  return ymOf(d);
});
exports.lastMonths = lastMonths;
const monthLabel = ym => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric'
  });
};
/** Reset berikutnya: tanggal 1 bulan depan, 00.00 zona waktu tenant. */
exports.monthLabel = monthLabel;
const nextReset = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + 1, 1);
};

// ── Pemakaian (data contoh) ─────────────────────────────────────────────────
exports.nextReset = nextReset;
const hash = s => {
  let h = 2166136261;
  for (const ch of String(s)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};
const rng = seed => {
  let s = seed >>> 0;
  return () => {
    s = Math.imul(s, 1664525) + 1013904223 >>> 0;
    return s / 4294967296;
  };
};
const spread = (total, parts, r) => {
  const w = Array.from({
    length: parts
  }, () => 0.4 + r());
  const sum = w.reduce((a, b) => a + b, 0);
  const out = w.map(v => Math.floor(v / sum * total));
  let rem = total - out.reduce((a, b) => a + b, 0);
  for (let i = 0; rem > 0; i++, rem--) out[i % parts]++;
  return out;
};
// Supaya demo memperlihatkan ketiga status: [porsi pertanyaan, porsi dokumen].
const DEMO_LOAD = {
  'PT Lintas Tol Tbk': [0.31, 0.2],
  'PT Andalan Solusi': [0.87, 0.46],
  'PT Arunika Multi Industri': [1, 0.72]
};

/** Pemakaian satu company pada satu bulan. `seed` = nama company. */
function monthUsage(seed, ym) {
  const [y, m] = ym.split('-').map(Number);
  const current = ym === ymOf();
  const daysInMonth = new Date(y, m, 0).getDate();
  const days = current ? new Date().getDate() : daysInMonth;
  const r = rng(hash(seed + ym));
  const [fq, fd] = current ? DEMO_LOAD[seed] ?? [0.25 + hash(seed) % 60 / 100, 0.15 + hash(seed + 'd') % 70 / 100] : [0.35 + r() * 0.6, 0.3 + r() * 0.6];
  const q = Math.round(DEFAULT_QUOTA.maxQuestions * fq);
  const d = Math.round(DEFAULT_QUOTA.maxDocs * fd);
  const dq = spread(q, days, r),
    dd = spread(d, days, r);
  return {
    ym,
    current,
    daysInMonth,
    q,
    d,
    tokens: q * 1800 + d * 6000,
    daily: dq.map((v, i) => ({
      day: i + 1,
      q: v,
      d: dd[i]
    }))
  };
}
const USERS = ['Budi Santoso', 'Sari Wulandari', 'Agus Pratama', 'Dewi Lestari', 'Rizky Hidayat', 'Putri Anggraini', 'Joko Susilo', 'Maya Kartika', 'Fajar Nugroho', 'Indah Permata'];
const GROUPS = ['Operasional', 'IT Infrastructure', 'Fleet & Logistik', 'Finance'];

/** Top 10 user & top grup (urut pertanyaan terbanyak). */
function topUsage(seed, usage) {
  const r = rng(hash(seed + usage.ym + 'top'));
  const desc = a => a.sort((x, y) => y - x);
  const uq = desc(spread(Math.round(usage.q * 0.8), 10, r)),
    ud = desc(spread(Math.round(usage.d * 0.8), 10, r));
  const gq = desc(spread(usage.q, 4, r)),
    gd = desc(spread(usage.d, 4, r));
  return {
    users: USERS.map((name, i) => ({
      name,
      group: GROUPS[i % 4],
      q: uq[i],
      d: ud[i]
    })),
    groups: GROUPS.map((name, i) => ({
      name,
      q: gq[i],
      d: gd[i]
    }))
  };
}

/** Plafon yang berlaku pada bulan itu. Bulan lampau belum punya plafon historis
 *  (perlu field dari backend), jadi demo memakai nilai awal. */
const quotaFor = (tid, ym) => ym === ymOf() ? loadQuota(tid) : {
  ...loadQuota(tid),
  maxQuestions: DEFAULT_QUOTA.maxQuestions,
  maxDocs: DEFAULT_QUOTA.maxDocs
};
exports.quotaFor = quotaFor;
const pct = (used, cap) => cap > 0 ? Math.round(used / cap * 100) : used > 0 ? 100 : 0;

/** Status company = kondisi terburuk dari dua satuan. */
exports.pct = pct;
function quotaStatus(usage, quota) {
  if (quota.aiMode === 'static') return 'Normal';
  const p = Math.max(pct(usage.q, quota.maxQuestions), pct(usage.d, quota.maxDocs));
  return p >= 100 ? 'Habis' : p >= 80 ? 'Mendekati batas' : 'Normal';
}

// ── Setting AI Limit tenant (PRD v2.0 PRD B · K24/K25) ─────────────────────
// Company Admin membagi plafon company ke user: default per user per bulan,
// lalu override per grup (dari master Grouping) dan per user. Satuan sama
// dengan plafon Estrada: pertanyaan/bulan dan dokumen/bulan. Token dan Mode
// statis tidak diatur di sini.
// Bentuk: { def:{q,d}, groups:{[groupId]:{q,d}}, users:{[userId]:{q,d, email, name}} }
// q/d null = ikut lapis di atasnya ("Default").
const lKey = tid => `atlasone_ai_limit_monthly_${tid ?? 'anon'}`;
const DEFAULT_PER_USER = exports.DEFAULT_PER_USER = {
  q: 60,
  d: 5
};
const loadTenantLimits = tid => {
  const v = readJson(lKey(tid), {});
  return {
    def: {
      ...DEFAULT_PER_USER,
      ...(v.def || {})
    },
    groups: v.groups || {},
    users: v.users || {}
  };
};
exports.loadTenantLimits = loadTenantLimits;
const saveTenantLimits = (tid, v) => writeJson(lKey(tid), v);

/**
 * Nilai yang melewati plafon company dipotong ke plafon (MoM 24 Nov, butir 22).
 * Mengembalikan { limits, cut:[{scope, id, unit, from, to}] } — pemanggil
 * mencatat potongan itu ke Audit Log tenant sebagai Sistem.
 */
exports.saveTenantLimits = saveTenantLimits;
function clampToPlafon(limits, quota) {
  const cap = {
    q: quota.maxQuestions,
    d: quota.maxDocs
  };
  const cut = [];
  const fix = (obj, scope, id) => {
    const out = {
      ...obj
    };
    for (const u of ['q', 'd']) {
      if (cap[u] != null && out[u] != null && out[u] > cap[u]) {
        cut.push({
          scope,
          id,
          unit: u,
          from: out[u],
          to: cap[u]
        });
        out[u] = cap[u];
      }
    }
    return out;
  };
  const next = {
    def: fix(limits.def, 'default', 'company'),
    groups: Object.fromEntries(Object.entries(limits.groups).map(([k, v]) => [k, fix(v, 'grup', k)])),
    users: Object.fromEntries(Object.entries(limits.users).map(([k, v]) => [k, fix(v, 'user', k)]))
  };
  return {
    limits: next,
    cut
  };
}
});
