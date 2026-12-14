esp.define("lib/wanEdge.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.acceptedEdges = exports.SIGNALS = exports.MIN_CONFIDENCE = void 0;
exports.confidenceLabel = confidenceLabel;
exports.confidenceOf = confidenceOf;
exports.decide = decide;
exports.edgeKey = void 0;
exports.loadDecisions = loadDecisions;
exports.loadRoots = loadRoots;
exports.rootOf = void 0;
exports.saveDecisions = saveDecisions;
exports.setRoot = setRoot;
exports.sitesWithoutEdge = sitesWithoutEdge;
exports.suggestRoot = suggestRoot;
exports.togglePrimary = togglePrimary;
exports.utilOf = utilOf;
exports.withDecisions = withDecisions;
// ============================================================================
// Tepi WAN (WAN edge) — interface mana yang keluar ke ISP.
//
// Keputusannya MILIK USER. Sistem hanya menyarankan, beserta buktinya, dan
// tidak pernah mengaktifkan sendiri. Alasannya: salah menandai tepi WAN
// mengubah gambar topologi DAN angka kapasitas WAN untuk semua orang.
//
// Tag disimpan per INTERFACE, bukan per perangkat. JKT-CORE-01 punya tiga
// uplink ke tiga provider berbeda — tag di level perangkat tidak bisa
// menjawab "link mana yang keluar", dan utilisasi bandwidth tidak punya
// tempat menempel.
//
// Penyimpanan di prototype: localStorage per tenant. Di produksi ini tabel
// asset_interfaces(role='wan_uplink', provider, primary, source, decided_by,
// decided_at, evidence) — lihat PRD.
// ============================================================================

const KEY = tid => `atlasone_wanedge_${tid || 'default'}`;

/**
 * Sinyal penentu tepi WAN.
 *
 * Tiga sinyal pertama adalah aturan hasil eksplorasi Nazmi (7 Okt): IP perangkat
 * globally routable, next-hop route globally routable, dan lldp_remote_chassis_id
 * yang menunjuk perangkat di luar daftar aset. Sisanya pendukung.
 *
 * `collected` menandai apakah probe agent SUDAH mengumpulkan sinyal itu hari ini.
 * Sinyal yang belum dikumpulkan berbobot 0 — biar jelas mana yang sudah bisa
 * dipakai dan mana yang masih rencana, bukan angka keyakinan yang menipu.
 *
 * Catatan Nazmi yang wajib diingat:
 *   - lldp_local_chassis_id TIDAK dijawab semua perangkat, jadi butuh metrik
 *     MAC per port yang lebih akurat sebelum aturan ke-3 bisa diandalkan.
 *   - Aturan ke-3 hanya sahih bila SELURUH aset sudah terdaftar.
 *   - Ketiganya belum diuji di jaringan nyata; perangkat uji belum cukup.
 */
const SIGNALS = exports.SIGNALS = {
  ip_global: {
    label: 'IP perangkat termasuk daftar globally routable (aturan 1)',
    weight: 35,
    strength: 'kuat',
    collected: true
  },
  nexthop_global: {
    label: 'Next-hop route juga globally routable (aturan 2)',
    weight: 30,
    strength: 'kuat',
    collected: true
  },
  lldp_remote_unknown: {
    label: 'lldp_remote_chassis_id menunjuk perangkat di luar daftar aset (aturan 3)',
    weight: 20,
    strength: 'sedang',
    collected: true,
    caveat: 'Hanya sahih bila seluruh aset sudah terdaftar; lldp_local_chassis_id tidak dijawab semua perangkat.'
  },
  default_route: {
    label: 'Default route 0.0.0.0/0 lewat interface ini',
    weight: 12,
    strength: 'sedang',
    collected: true
  },
  isp_oui: {
    label: 'OUI next-hop milik ISP',
    weight: 8,
    strength: 'lemah',
    collected: true
  },
  desc_match: {
    label: 'Deskripsi interface menyebut WAN/ISP/provider',
    weight: 5,
    strength: 'lemah',
    collected: true
  },
  ebgp_peer: {
    label: 'eBGP peer dengan AS berbeda — belum dikumpulkan agent',
    weight: 0,
    strength: 'lemah',
    collected: false
  },
  mac_per_port: {
    label: 'MAC per port — metrik belum ada, menunggu penambahan di agent',
    weight: 0,
    strength: 'lemah',
    collected: false
  }
};
const MIN_CONFIDENCE = exports.MIN_CONFIDENCE = 40; // di bawah ini tidak disarankan, tetap bisa dipilih manual

/** 0–100. Dibatasi 100 supaya banyak sinyal lemah tidak mengalahkan sinyal kuat. */
function confidenceOf(signals = []) {
  const total = signals.reduce((s, c) => s + (SIGNALS[c]?.weight || 0), 0);
  return Math.min(100, total);
}
function confidenceLabel(pct) {
  if (pct >= 75) return 'tinggi';
  if (pct >= MIN_CONFIDENCE) return 'sedang';
  return 'rendah';
}

/** Satu interface = satu kandidat. Kuncinya aset + nama interface. */
const edgeKey = row => `${row.asset}|${row.iface}`;
exports.edgeKey = edgeKey;
function utilOf(row) {
  const used = Math.max(Number(row.in_mbps) || 0, Number(row.out_mbps) || 0);
  const cap = Number(row.capacity) || 0;
  return cap ? Math.round(used / cap * 100) : null;
}

// ── Keputusan user ─────────────────────────────────────────────────────────
// { [key]: { decision:'accepted'|'rejected', primary:bool, by, at, evidence:[] } }
function loadDecisions(tid) {
  try {
    const raw = localStorage.getItem(KEY(tid));
    const o = raw ? JSON.parse(raw) : null;
    return o && typeof o === 'object' ? o : {};
  } catch {
    return {};
  }
}
function saveDecisions(tid, map) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(map));
  } catch {/* abaikan */}
}

/**
 * Catat keputusan beserta siapa dan kapan, plus snapshot bukti saat itu.
 * Tanpa jejak ini tidak ada yang bisa menjawab "kok topologinya jadi begini".
 */
function decide(tid, row, decision, user, extra = {}) {
  const map = loadDecisions(tid);
  const key = edgeKey(row);
  if (decision === 'reset') delete map[key];else map[key] = {
    decision,
    primary: extra.primary ?? map[key]?.primary ?? false,
    by: user?.name || '—',
    at: new Date().toISOString(),
    evidence: row.signals || [],
    provider: row.provider || null
  };
  saveDecisions(tid, map);
  return map;
}
function togglePrimary(tid, row, user) {
  const map = loadDecisions(tid);
  const key = edgeKey(row);
  if (!map[key] || map[key].decision !== 'accepted') return map;
  map[key] = {
    ...map[key],
    primary: !map[key].primary,
    by: user?.name || '—',
    at: new Date().toISOString()
  };
  saveDecisions(tid, map);
  return map;
}

/**
 * Gabungkan data interface dengan keputusan user.
 *
 * status:
 *   accepted  — sudah ditandai sebagai tepi WAN
 *   rejected  — pernah ditolak user; tidak disarankan lagi
 *   suggested — keyakinan cukup, menunggu keputusan
 *   candidate — keyakinan rendah; hanya muncul lewat pilihan manual
 *   review    — sudah ditandai tapi sinyal kuncinya hilang → PERLU DITINJAU
 */
function withDecisions(wanRows, decisions) {
  return wanRows.map(r => {
    const d = decisions[edgeKey(r)] || null;
    const conf = confidenceOf(r.signals);
    // Sinyal kunci = dua aturan terkuat. Hilang keduanya berarti interface ini
    // kemungkinan bukan tepi WAN lagi — tapi tag TIDAK dilepas otomatis.
    const kehilanganSinyal = !(r.signals || []).includes('ip_global') && !(r.signals || []).includes('nexthop_global');
    let status;
    if (d?.decision === 'accepted') status = kehilanganSinyal ? 'review' : 'accepted';else if (d?.decision === 'rejected') status = 'rejected';else status = conf >= MIN_CONFIDENCE ? 'suggested' : 'candidate';
    return {
      ...r,
      key: edgeKey(r),
      conf,
      status,
      decision: d,
      util: utilOf(r)
    };
  });
}
const acceptedEdges = rows => rows.filter(r => r.status === 'accepted' || r.status === 'review');

/** Site yang tidak punya satu pun tepi WAN diterima — harus terlihat, bukan senyap. */
exports.acceptedEdges = acceptedEdges;
function sitesWithoutEdge(rows) {
  const sites = [...new Set(rows.map(r => r.site).filter(Boolean))];
  const ok = new Set(acceptedEdges(rows).map(r => r.site));
  return sites.filter(s => !ok.has(s));
}

// ── Root site ──────────────────────────────────────────────────────────────
// SATU perangkat per site: puncak pohon topologi dan dasar tata letak peta.
// Dipisah dari tepi WAN karena uplink backup bisa duduk di perangkat lain —
// kalau disatukan, site dengan uplink backup di firewall akan punya dua root.
//
// Produksi: kolom sites.root_asset_id. Prototype: localStorage per tenant,
// supaya bisa ditetapkan sebelum discovery menghasilkan node topologi.
const ROOT_KEY = tid => `atlasone_siteroot_${tid || 'default'}`;
function loadRoots(tid) {
  try {
    const raw = localStorage.getItem(ROOT_KEY(tid));
    const o = raw ? JSON.parse(raw) : null;
    return o && typeof o === 'object' ? o : {};
  } catch {
    return {};
  }
}
function setRoot(tid, site, assetCode, user, source = 'manual') {
  const map = loadRoots(tid);
  if (!assetCode) delete map[site];else map[site] = {
    asset: assetCode,
    by: user?.name || '—',
    at: new Date().toISOString(),
    source
  };
  try {
    localStorage.setItem(ROOT_KEY(tid), JSON.stringify(map));
  } catch {/* abaikan */}
  return map;
}
const rootOf = (roots, site) => site ? roots[site] || null : null;

/**
 * Saran root site: perangkat dengan interface WAN berkeyakinan tertinggi.
 * Hanya saran — Nazmi menegaskan penandaan oleh user tetap jalan utamanya,
 * karena ketiga aturan otomatis belum teruji di jaringan nyata.
 */
exports.rootOf = rootOf;
function suggestRoot(wanRows, site) {
  const pool = wanRows.filter(r => r.site === site).map(r => ({
    ...r,
    conf: confidenceOf(r.signals)
  })).sort((a, b) => b.conf - a.conf);
  return pool[0] || null;
}
});
