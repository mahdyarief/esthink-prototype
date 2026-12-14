// ============================================================================
// OEE Manufacturing (dummy deterministik, tanpa random) — satu sumber untuk
// Overview dan Wallboard, supaya angka OEE plant tidak berbeda antar layar.
// Nilai A/P/Q masih simulasi dari nama node; rumus PRD (FR-MFG-010..012)
// menggantikannya begitu runtime timeline & production count tersedia.
// ============================================================================
import { childrenOf, descendantsOf } from './locationHierarchy'

export const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
export const apqOf = (name) => { const h = hash(name); return { a: 82 + (h % 14), p: 84 + ((h >> 3) % 12), q: 92 + ((h >> 6) % 7) } }
export const oeeOf = ({ a, p, q }) => Math.round(a * p * q / 10000)

// Unit produksi terdalam (leaf: Line/Work Center) di bawah node; node leaf = dirinya.
export function leavesOf(nodes, id) {
  const nn = nodes.find(x => x.id === id)
  if (!nn) return []
  const isLeaf = nid => childrenOf(nodes, nid).length === 0
  return isLeaf(id) ? [nn] : descendantsOf(nodes, id).filter(d => isLeaf(d.id))
}

// Rata-rata A/P/Q dari leaf di bawah node.
export function apqForNode(nodes, id) {
  const ls = leavesOf(nodes, id)
  const self = nodes.find(x => x.id === id)
  const pool = ls.length ? ls : (self ? [self] : [])
  const avg = k => pool.length ? Math.round(pool.reduce((s, m) => s + apqOf(m.name)[k], 0) / pool.length) : 0
  return { a: avg('a'), p: avg('p'), q: avg('q') }
}

// Node default yang dibuka Overview: PLANT pertama, atau node pertama.
export const defaultNodeId = (nodes) => nodes.find(x => x.levelCode === 'PLANT')?.id || nodes[0]?.id || ''

export const plantOee = (nodes) => { const id = defaultNodeId(nodes); return id ? oeeOf(apqForNode(nodes, id)) : null }
