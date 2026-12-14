// ============================================================================
// Status alert & aturan ESTHINK bersama (PRD ESTHINK Alert & Actions v1.4).
// Inbox, Alert Rules, Live Operations, Overview, dan Ticketing membaca sumber
// yang sama, supaya Acknowledge/Resolve & perubahan aturan tidak hilang saat
// pindah halaman. Di produk data ini berasal dari server.
// ============================================================================
import { useSyncExternalStore } from 'react'
import { ALERTS, ALERT_RULES_LIB, AUDIT_LOG } from './esthinkData'
import { ESTHINK_ROLE_PRESETS } from './permissions'

// Alert hanya punya tiga status; status lama di data contoh dipetakan.
const normStatus = s => (s === 'in_progress' || s === 'reopened') ? 'acknowledged' : s === 'closed' ? 'resolved' : s

let state = {
  alerts: ALERTS.map(a => ({ ...a, status: normStatus(a.status), history: [] })),
  rules: ALERT_RULES_LIB.map(r => ({ version: 1, ...r })),
  deletedRules: [],
}
const listeners = new Set()
const set = next => { state = { ...state, ...next }; listeners.forEach(l => l()) }
const subscribe = l => { listeners.add(l); return () => listeners.delete(l) }

export const useEsthinkAlerts = () => useSyncExternalStore(subscribe, () => state.alerts)
export const useEsthinkRules = () => useSyncExternalStore(subscribe, () => state.rules)
export const useDeletedRules = () => useSyncExternalStore(subscribe, () => state.deletedRules)

export const findAlert = id => state.alerts.find(a => a.id === id) || null
export const patchAlert = (id, p) => set({ alerts: state.alerts.map(a => a.id === id ? { ...a, ...p } : a) })

export const addRule = r => set({ rules: [...state.rules, { version: 1, ...r }] })
export const updateRule = (id, p) => set({ rules: state.rules.map(r => r.id === id ? { ...r, ...p } : r) })
export const removeRule = id => {
  const r = state.rules.find(x => x.id === id)
  set({ rules: state.rules.filter(x => x.id !== id), deletedRules: r ? [...state.deletedRules, r.name] : state.deletedRules })
}

/** Baris Audit Log ESTHINK untuk aksi alert, eskalasi, dan perubahan aturan. */
export function logEsthinkAudit(user, action, object, detail) {
  const ts = new Date().toISOString().slice(0, 16).replace('T', ' ')
  AUDIT_LOG.unshift({ id: `A-${Date.now().toString().slice(-6)}`, ts, actor: user?.name || 'Pengguna', role: user?.esthinkRole ? ESTHINK_ROLE_PRESETS[user.esthinkRole]?.label : 'Pengguna', action, object, detail })
}

/**
 * Hak akses halaman Alert & Actions untuk satu pengguna.
 * inbox: 'edit' | 'view' | null · rules: 'manage' | 'view' | null
 * Akun tanpa role ESTHINK diperlakukan sebagai Organization Admin.
 */
export function esthinkAccess(user) {
  const key = user?.esthinkRole || 'org_admin'
  const perms = ESTHINK_ROLE_PRESETS[key]?.perms || {}
  const a = perms.es_alerts, r = perms.es_rules
  return {
    inbox: (a === 'edit' || a === 'full') ? 'edit' : a === 'view' ? 'view' : null,
    rules: r === 'full' ? 'manage' : r === 'view' ? 'view' : null,
    outlets: user?.outlets || null,      // null = semua outlet
    coreOnly: key === 'it_viewer',       // IT Viewer: hanya kesehatan data
  }
}
export const canSeeAlert = (alert, access) => {
  if (access.outlets && !access.outlets.includes(alert.outletId)) return false
  if (access.coreOnly && !/Core/.test(alert.ruleVersion || '')) return false
  return true
}
