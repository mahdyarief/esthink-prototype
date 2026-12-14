// ============================================================================
// AI Chat daily-limit settings & usage — shared by the AI Chat screen and the
// Settings ▸ Setting AI Limit submenu. Backed by localStorage, per tenant/day.
//
// Limit bisa diatur berlapis (feedback demo): default per company, override per
// grup, dan override per user. Prioritas efektif: user > grup > company.
// ============================================================================
export const DEFAULT_LIMITS = { maxHits: 50, maxTokens: 100000, staticMode: false }

export const todayKey    = () => new Date().toISOString().slice(0, 10)
// Pemakaian dihitung per-subjek (mis. email user) agar limit per-user berarti.
export const usageKey    = (tid, who = 'anon') => `atlasone_ai_usage_${tid ?? 'anon'}_${who}_${todayKey()}`
export const settingsKey = (tid) => `atlasone_ai_settings_${tid ?? 'anon'}`   // company (flat) — kompat lama
export const configKey   = (tid) => `atlasone_ai_config_${tid ?? 'anon'}`     // berlapis (company/groups/users)

// ── Company-level (kompat lama; dipakai sebagai default) ────────────────────
export const loadAiSettings = (tid) => {
  try {
    const s = JSON.parse(localStorage.getItem(settingsKey(tid)) || 'null')
    return s ? { ...DEFAULT_LIMITS, ...s } : { ...DEFAULT_LIMITS }
  } catch { return { ...DEFAULT_LIMITS } }
}
export const saveAiSettings = (tid, next) => {
  try { localStorage.setItem(settingsKey(tid), JSON.stringify(next)) } catch {}
}

// ── Berlapis: { company, groups:{[name]:{maxHits,maxTokens}}, users:{[email]:…} }
export const loadAiConfig = (tid) => {
  let cfg = {}
  try { cfg = JSON.parse(localStorage.getItem(configKey(tid)) || 'null') || {} } catch { cfg = {} }
  return {
    company: { ...loadAiSettings(tid), ...(cfg.company || {}) },
    groups:  cfg.groups || {},
    users:   cfg.users  || {},
  }
}
export const saveAiConfig = (tid, cfg) => {
  try { localStorage.setItem(configKey(tid), JSON.stringify(cfg)) } catch {}
  // Simpan juga company ke key lama supaya kompat dengan pembaca lama.
  saveAiSettings(tid, cfg.company)
}

// Limit efektif untuk seorang subjek { email, group }. user > grup > company.
export const resolveLimit = (tid, subject = {}) => {
  const cfg = loadAiConfig(tid)
  let out = { ...DEFAULT_LIMITS, ...cfg.company }
  let source = 'company'
  const g = subject.group && cfg.groups[subject.group]
  if (g) { out = { ...out, ...num(g) }; source = `grup: ${subject.group}` }
  const u = subject.email && cfg.users[subject.email]
  if (u) { out = { ...out, ...num(u) }; source = `user: ${subject.email}` }
  return { ...out, source }
}
// Ambil hanya field numerik yang terisi (override tidak menimpa dengan kosong).
const num = (o) => {
  const r = {}
  if (o.maxHits   != null && o.maxHits   !== '') r.maxHits   = Number(o.maxHits)
  if (o.maxTokens != null && o.maxTokens !== '') r.maxTokens = Number(o.maxTokens)
  return r
}

export const loadAiUsage = (tid, who = 'anon') => {
  try {
    const u = JSON.parse(localStorage.getItem(usageKey(tid, who)) || 'null')
    return u && u.date === todayKey() ? { hits: u.hits || 0, tokens: u.tokens || 0 } : { hits: 0, tokens: 0 }
  } catch { return { hits: 0, tokens: 0 } }
}
