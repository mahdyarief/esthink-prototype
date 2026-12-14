// ============================================================================
// Custom device icons for Network Topology. User uploads a PNG per device
// type; it's stored as a data-URI in localStorage (per tenant) and rendered
// in place of the default drawn shape. Prototype: no server/DB needed.
// ============================================================================
const KEY = (tid) => `atlasone_topo_icons_${tid ?? 'anon'}`

export const DEVICE_TYPES = [
  { key:'router', label:'Router' },
  { key:'switch', label:'Switch' },
  { key:'server', label:'Server' },
  { key:'fw',     label:'Firewall' },
  { key:'ap',     label:'Access Point' },
  { key:'ups',    label:'UPS' },
  { key:'cloud',  label:'Cloud / WAN' },
]

// Batas ukuran file agar tidak menembus kuota localStorage (~5 MB).
export const MAX_ICON_BYTES = 200 * 1024 // 200 KB

export function loadIcons(tid) {
  try { return JSON.parse(localStorage.getItem(KEY(tid)) || '{}') || {} } catch { return {} }
}
// Menyimpan (atau menghapus jika dataUri null). Bisa throw saat kuota penuh.
export function setIcon(tid, type, dataUri) {
  const m = loadIcons(tid)
  if (dataUri) m[type] = dataUri; else delete m[type]
  localStorage.setItem(KEY(tid), JSON.stringify(m))
  return m
}
