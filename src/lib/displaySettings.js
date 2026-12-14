// ============================================================================
// Display preferences — shared by the Settings ▸ Display submenu and the
// screens that honour them (e.g. Dashboard Finansial SLA section). Per-tenant.
// ============================================================================
export const DEFAULT_DISPLAY = { showSlaSection: true }

export const displayKey = (tid) => `atlasone_display_settings_${tid ?? 'anon'}`

export const loadDisplay = (tid) => {
  try {
    const d = JSON.parse(localStorage.getItem(displayKey(tid)) || 'null')
    return d ? { ...DEFAULT_DISPLAY, ...d } : { ...DEFAULT_DISPLAY }
  } catch { return { ...DEFAULT_DISPLAY } }
}
export const saveDisplay = (tid, next) => {
  try { localStorage.setItem(displayKey(tid), JSON.stringify(next)) } catch {}
}
