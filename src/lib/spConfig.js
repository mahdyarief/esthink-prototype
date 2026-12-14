// ============================================================================
// Konfigurasi Service Point (PRD Service & Queue, temuan A-01).
// Satu sumber untuk "berapa yang dianggap normal" per service point:
//   - batas antrean (orang) & target waktu tunggu → dipakai status, spike, SLC
//   - durasi minimum & cooldown → kapan lonjakan dianggap spike
//   - aturan agregasi bila satu SP diliput > 1 kamera
// Severity & kanal notifikasi TIDAK di sini — itu milik Alert Rules; rule
// "Queue Overload" membaca threshold dari konfigurasi ini.
//
// Default per kategori diinput sendiri oleh Org Admin client (keputusan PO
// 18 Nov 2026). SP berstatus "Default kategori" mewarisi nilai kategorinya dan
// ikut berubah bila default diubah; SP yang di-override tidak ikut berubah.
// Tenant baru mendapat angka contoh berlabel "belum dikonfirmasi".
// ============================================================================
import { useSyncExternalStore } from 'react'
import { SERVICE_POINTS } from './esthinkData'

// Angka contoh awal tenant baru — BUKAN standar produk; Org Admin wajib
// mengonfirmasi atau mengubahnya sesuai SOP layanan client.
const STARTER_TEMPLATES = {
  cashier:          { queueThreshold: 8,  slaSec: 180, minDurationMin: 5, cooldownMin: 3 },
  fitting:          { queueThreshold: 5,  slaSec: 300, minDurationMin: 5, cooldownMin: 3 },
  customer_service: { queueThreshold: 5,  slaSec: 240, minDurationMin: 5, cooldownMin: 3 },
  pickup:           { queueThreshold: 6,  slaSec: 360, minDurationMin: 5, cooldownMin: 3 },
  returns:          { queueThreshold: 4,  slaSec: 300, minDurationMin: 5, cooldownMin: 3 },
  ordering:         { queueThreshold: 8,  slaSec: 240, minDurationMin: 5, cooldownMin: 3 },
  payment:          { queueThreshold: 6,  slaSec: 180, minDurationMin: 5, cooldownMin: 3 },
  waiting_list:     { queueThreshold: 10, slaSec: 900, minDurationMin: 10, cooldownMin: 5 },
  drive_thru:       { queueThreshold: 6,  slaSec: 240, minDurationMin: 5, cooldownMin: 3 },
}
export const SP_AGGREGATION = { max: 'Ambil terbesar', sum: 'Jumlahkan' }
export const SP_CONFIG_FIELDS = ['queueThreshold', 'slaSec', 'minDurationMin', 'cooldownMin']

// Contoh awal: SP-01 & SP-02 sudah di-override, SP-03/04/41 memakai default
// kategori, SP-42 belum ada batas antreannya (state "Belum lengkap").
const SEED = {
  'SP-01': { queueThreshold: 8, slaSec: 180, minDurationMin: 5, cooldownMin: 3, aggregation: 'max', custom: true },
  'SP-02': { queueThreshold: 8, slaSec: 180, minDurationMin: 5, cooldownMin: 3, aggregation: 'max', custom: true },
  'SP-42': { queueThreshold: null, slaSec: 360, minDurationMin: 5, cooldownMin: 3, aggregation: 'max', custom: true },
}

let templates = { values: { ...STARTER_TEMPLATES }, confirmed: false, confirmedAt: null }
const fromTemplate = category => ({ ...(templates.values[category] || {}), aggregation: 'max', custom: false, category })

let state = Object.fromEntries(SERVICE_POINTS.map(sp => [sp.id,
  SEED[sp.id] ? { ...SEED[sp.id], category: sp.category } : fromTemplate(sp.category)]))
const listeners = new Set()
const emit = () => listeners.forEach(l => l())
const subscribe = l => { listeners.add(l); return () => listeners.delete(l) }

export const useSpConfigs = () => useSyncExternalStore(subscribe, () => state)
export const useSpTemplates = () => useSyncExternalStore(subscribe, () => templates)
export const getSpConfig = id => state[id]
export const getTemplate = category => templates.values[category]

export function saveSpConfig(id, cfg, category) {
  state = { ...state, [id]: { ...cfg, category: category ?? state[id]?.category, custom: true } }
  emit()
}
export function resetSpConfig(id, category) {
  state = { ...state, [id]: fromTemplate(category) }
  emit()
}
export function initSpConfig(id, category) {
  if (state[id]) return
  state = { ...state, [id]: fromTemplate(category) }
  emit()
}
export function removeSpConfig(id) {
  const { [id]: _gone, ...rest } = state
  state = rest
  emit()
}

// Jumlah SP yang mewarisi / meng-override default sebuah kategori.
export function templateUsage(category) {
  const list = Object.values(state).filter(c => c.category === category)
  return { inherit: list.filter(c => !c.custom).length, custom: list.filter(c => c.custom).length }
}

// Ubah default kategori: SP yang mewarisi ikut berubah, SP override tidak.
export function saveTemplate(category, vals) {
  templates = { ...templates, values: { ...templates.values, [category]: { ...vals } } }
  state = Object.fromEntries(Object.entries(state).map(([id, c]) => (
    !c.custom && c.category === category ? [id, { ...c, ...vals }] : [id, c]
  )))
  emit()
}
export function confirmTemplates() {
  templates = { ...templates, confirmed: true, confirmedAt: new Date().toISOString() }
  emit()
}

// Lengkap = semua field wajib terisi angka > 0. Tanpa batas antrean, status,
// spike, dan kepatuhan batas antrean service point ini tidak bisa dihitung.
export function spConfigStatus(cfg) {
  if (!cfg) return 'missing'
  const lengkap = SP_CONFIG_FIELDS.every(k => Number(cfg[k]) > 0)
  if (!lengkap) return 'missing'
  return cfg.custom ? 'custom' : 'default'
}

export const fmtSla = sec => {
  if (!(sec > 0)) return '—'
  const m = Math.floor(sec / 60), s = sec % 60
  return s ? `≤ ${m}m ${String(s).padStart(2, '0')}s` : `≤ ${m} menit`
}

// Kompatibilitas: komponen lama membaca SP_TEMPLATES sebagai objek.
export const SP_TEMPLATES = new Proxy({}, { get: (_, k) => templates.values[k] })
