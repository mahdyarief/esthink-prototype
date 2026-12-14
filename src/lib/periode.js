import { asOfPeriod, periodeOptions } from './finance'

/**
 * Periode acuan finansial — satu nilai untuk SEMUA halaman finansial
 * (Pengaturan Keuangan, Dashboard Finansial, tab Finansial Asset Registry,
 * Kontrak SLA). Sebelumnya tiap halaman menyimpan tanggalnya sendiri, jadi
 * Nilai Buku di dua halaman bisa berbeda hanya karena beda tanggal acuan.
 *
 * Tanggal acuan = AKHIR BULAN periode terpilih (lihat asOfPeriod).
 */
const KEY = 'atlasone_fin_periode'
const EVT = 'atlasone:periode'

/** Periode bawaan. Di prototype = bulan terakhir yang punya data downtime/SLA. */
export const PERIODE_DEFAULT = '2026-05'

export function currentPeriode(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function getPeriode() {
  try {
    const v = localStorage.getItem(KEY)
    if (v && /^\d{4}-\d{2}$/.test(v)) return v
  } catch { /* storage diblokir — pakai bawaan */ }
  return PERIODE_DEFAULT
}

export function setPeriode(ym) {
  try { localStorage.setItem(KEY, ym) } catch { /* abaikan */ }
  try { window.dispatchEvent(new Event(EVT)) } catch { /* abaikan */ }
}

/** Dengarkan perubahan periode dari halaman/tab lain. */
export function onPeriodeChange(fn) {
  const h = () => fn(getPeriode())
  window.addEventListener(EVT, h)
  window.addEventListener('storage', h)
  return () => { window.removeEventListener(EVT, h); window.removeEventListener('storage', h) }
}

export function periodeLabel(ym) {
  const d = asOfPeriod(ym)
  return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
}

/** Label tanggal acuan siap tampil, mis. "31 Mei 2026". */
export function asOfLabel(ym) {
  return asOfPeriod(ym).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
}

export { asOfPeriod, periodeOptions }
