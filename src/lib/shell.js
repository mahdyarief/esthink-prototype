// ============================================================================
// Shell resolution & Sesi Dukungan.
//
// Model akses (hasil grooming 25 Agu 2026):
//   • TIGA pintu masuk — admin console + dua aplikasi produk.
//   • Aplikasi produk TIDAK punya kemampuan ganti tenant. Tenant aktif selalu
//     berasal dari satu sumber: sesi. Company user memakai tenant miliknya;
//     Estrada memakai tenant yang tertulis di SESI DUKUNGAN.
//   • Karena itu tidak ada percabangan "kalau super admin" di jalur data.
//
// Di produksi, shell ditentukan oleh subdomain (admin./esopt./esthink.).
// Untuk demo satu domain (vercel.app) dipakai query ?app= dengan arti yang sama.
// ============================================================================

export const PRODUCTS = {
  admin:   { id: 'admin',   label: 'Admin Console', host: 'admin',   sub: 'Platform · lintas company' },
  esopt:   { id: 'esopt',   label: 'ESOPT',         host: 'esopt',   sub: 'Precision Performance' },
  esthink: { id: 'esthink', label: 'ESTHINK',       host: 'esthink', sub: 'Retail & F&B Intelligence' },
}
export const isProduct = id => id === 'esopt' || id === 'esthink'

/** Host yang ditampilkan di UI — memakai subdomain asli bila ada, selain itu bentuk demo. */
export function shellHost(id) {
  if (typeof location === 'undefined') return `${id}.estrada.test`
  const parts = location.hostname.split('.')
  if (PRODUCTS[parts[0]]) return [id, ...parts.slice(1)].join('.')
  return `${location.hostname}/?app=${id}`
}

/** Shell yang sedang dibuka. null = belum ditentukan (ditetapkan setelah login). */
export function resolveShell() {
  if (typeof location === 'undefined') return null
  const q = new URLSearchParams(location.search).get('app')
  if (q && PRODUCTS[q]) return q
  const h = location.hostname.split('.')[0]
  if (PRODUCTS[h]) return h
  return null
}

/**
 * Pindah shell. Sengaja memakai navigasi penuh (bukan setState) supaya
 * perilakunya identik dengan berpindah subdomain sungguhan: shell dimuat ulang
 * dari nol, tidak ada state produk yang terbawa.
 */
export function gotoShell(id) {
  const parts = location.hostname.split('.')
  if (PRODUCTS[parts[0]]) {
    location.assign(`${location.protocol}//${[id, ...parts.slice(1)].join('.')}${location.pathname}`)
    return
  }
  const u = new URL(location.href)
  u.searchParams.set('app', id)
  location.assign(u.toString())
}

/**
 * Hapus penanda shell dari URL tanpa memuat ulang halaman.
 * Dipakai saat logout: sesi berikutnya harus menentukan shell dari lisensinya
 * sendiri, bukan mewarisi `?app=` milik user sebelumnya. Pada subdomain sungguhan
 * tidak ada yang perlu dibersihkan — host-nya memang shell itu.
 */
export function clearShellParam() {
  if (typeof location === 'undefined' || typeof history === 'undefined') return
  const u = new URL(location.href)
  if (!u.searchParams.has('app')) return
  u.searchParams.delete('app')
  history.replaceState(null, '', u.toString())
}

// ── Lisensi → produk ────────────────────────────────────────────────────────
// ESOPT dianggap aktif bila tenant memegang salah satu modul domain ESOPT.
const ESOPT_MODULES = ['it', 'fleet', 'manufacturing', 'healthcare', 'building']

/** Apakah tenant ini berlangganan produk tersebut? `entitled` = Set menu id. */
export function productLicensed(entitled, product) {
  if (!entitled) return true                       // Estrada tanpa tenant → tidak difilter
  if (product === 'esthink') return entitled.has('retail')
  return ESOPT_MODULES.some(m => entitled.has(m))
}

// Menu lintas produk: dijual terpisah, hadir di kedua shell bila dilisensikan
// (keputusan U6). Tanpa ini, tenant ESTHINK-only kehilangan AI Chat, wallboard,
// dan Ticketing — padahal ketiganya Shared Base, bukan milik ESOPT.
// `alerts`, `reports`, dan `audit` ikut sejak 27 Agu 2026: ESTHINK punya layarnya
// sendiri, tetapi yang MENJUALNYA satu centang paket yang sama. Sebelumnya
// ketiganya selalu tampil di ESTHINK apa pun isi paketnya.
export const CROSS_SHELL_MENUS = ['ai-chat', 'noc', 'ticketing', 'alerts', 'reports', 'audit']

/** Menu ini milik shell yang mana. Dipakai untuk menyaring sidebar per produk. */
export function inShell(product, menuId) {
  if (product === 'esthink') return menuId === 'retail' || CROSS_SHELL_MENUS.includes(menuId)
  return menuId !== 'retail'
}

// ── Fondasi platform: ada di KEDUA shell, apa pun produk yang dibeli ─────────
// Group/Departemen (RBAC), kanal notifikasi, user, dan jalur tiket dibutuhkan
// tenant ESTHINK-only juga. Ini bukan fitur ESOPT — ini Lapis 0 / Shared Base.
//
// Hierarki Lokasi ikut disertakan atas permintaan produk. Catatan yang perlu
// diingat saat menyentuh bagian ini: PRD ESTHINK v2.0 sendiri memakai struktur
// berkedalaman TETAP — Organization → Site/Outlet → Zone → ServicePoint (§13.1)
// — dan meng-scope akses lewat outlet assignment (FR-A05), bukan pewarisan dari
// node induk. Jadi pohon lokasi di sini berperan sebagai konteks wilayah di ATAS
// outlet (negara/kota/site), bukan pengganti struktur outlet–zona–service point
// yang tetap dikelola di hub Data & Administration.
// `my-subscription` sengaja TIDAK di sini: di ESTHINK, isinya sudah dibawa tab
// Data & Administration ▸ Lisensi & Kuota. Satu isi, satu pintu.
export const PLATFORM_NAV = new Set([
  'location-hierarchy', 'topo-groups', 'integrations', 'display-settings',
  'users', 'alerts', 'audit-log',
])

/** Boleh tidak nav ini dibuka dari shell tersebut? Dipakai navigasi & pencarian. */
export function navInShell(product, navId) {
  const isEsthinkNav = navId.startsWith('esthink-')
  if (product === 'esthink') {
    return isEsthinkNav || PLATFORM_NAV.has(navId) ||
      navId === 'chat' || navId.startsWith('noc') ||
      navId.startsWith('ticket-')
  }
  return !isEsthinkNav
}

// ── Sesi Dukungan ───────────────────────────────────────────────────────────
// Estrada tidak pernah "menjadi" user tenant. Ia membuka sesi dengan alasan
// tertulis; token sesi itulah yang membawa tenant aktif.
//
// Sesi TIDAK berbatas waktu (keputusan produk): berjalan sampai ditutup manual
// lewat tombol "Akhiri sesi", dihentikan paksa dari Admin Console, atau pemakainya
// logout. Karena tidak ada penutupan otomatis, dua hal jadi pengingat utamanya:
// spanduk permanen di aplikasi produk dan penanda "sesi berjalan" di Admin Console.
const SS_KEY = 'atlasone_support_session'
const SS_LOG = 'atlasone_support_log'
const uid = () => (globalThis.crypto?.randomUUID?.() || ('ss' + Math.random().toString(36).slice(2, 9)))

const readLog = () => { try { return JSON.parse(localStorage.getItem(SS_LOG) || '[]') } catch { return [] } }
const writeLog = list => { try { localStorage.setItem(SS_LOG, JSON.stringify(list.slice(0, 60))) } catch {} }

/** Mulai sesi dukungan. Mencatat ADALAH langkah untuk masuk — bukan efek samping. */
export function startSupportSession({ tenantId, tenantName, product, reason, mode = 'read', actor = 'Estrada Admin' }) {
  const now = Date.now()
  const s = {
    id: uid(), tenantId: tenantId ?? null, tenantName, product,
    reason: String(reason || '').trim(), mode, actor, startedAt: now,
  }
  try { localStorage.setItem(SS_KEY, JSON.stringify(s)) } catch {}
  writeLog([{ ...s, event: 'started' }, ...readLog()])
  return s
}

/** Sesi aktif, atau null bila tidak ada. Tidak ada kedaluwarsa otomatis. */
export function getSupportSession() {
  try { return JSON.parse(localStorage.getItem(SS_KEY) || 'null') } catch { return null }
}

export function endSupportSession(reason = 'ended') {
  const s = (() => { try { return JSON.parse(localStorage.getItem(SS_KEY) || 'null') } catch { return null } })()
  try { localStorage.removeItem(SS_KEY) } catch {}
  if (s) writeLog([{ ...s, event: reason, endedAt: Date.now() }, ...readLog()])
  return s
}

export const supportLog = () => readLog()
export const activeSupportCount = () => (getSupportSession() ? 1 : 0)

/** Sudah berjalan berapa lama (H:MM:SS / MM:SS). */
export function elapsedLabel(s, now = Date.now()) {
  if (!s?.startedAt) return ''
  const total = Math.max(0, Math.floor((now - s.startedAt) / 1000))
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60
  const mm = String(m).padStart(2, '0'), ss = String(sec).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`
}

/** Jam mulai sesi. */
export const startedAtLabel = s =>
  s?.startedAt ? new Date(s.startedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''

/** Lama sesi yang sudah selesai, dibulatkan ke menit. */
export const durationLabel = s => {
  if (!s?.startedAt || !s?.endedAt) return '—'
  const mnt = Math.max(1, Math.round((s.endedAt - s.startedAt) / 60000))
  return `${mnt} menit`
}
export const MODE_LABEL = { read: 'hanya lihat', write: 'bisa ubah' }
