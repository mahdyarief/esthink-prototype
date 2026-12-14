esp.define("lib/ticketing.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.SLA_RESOLUTION_MIN = exports.EDITABLE_FIELDS = exports.DEFAULT_TEAM_BY_MODULE = void 0;
exports.defaultTeamFor = defaultTeamFor;
exports.diffTicket = diffTicket;
exports.isUnclaimed = exports.groupOptions = void 0;
exports.myGroupScope = myGroupScope;
exports.ownerOf = ownerOf;
exports.slaDueFor = slaDueFor;
exports.waitingIsStale = void 0;
exports.waitingLabel = waitingLabel;
var _groups = require("./groups");
// ============================================================================
// Model penugasan tiket (hasil grooming Ticketing).
//
// Satu tiket punya TEPAT SATU pemilik: seorang user, ATAU sebuah grup.
//   • assignee terisi  → pemilik = orang itu       (muncul di "Tugas Saya")
//   • assignee kosong  → pemilik = grup di `team`  (muncul di "Tim Saya")
// Penugasan BERPINDAH, tidak menumpuk: begitu seorang anggota mengambil tiket
// dari antrian tim, kepemilikan pindah ke dia dan tiket keluar dari antrian.
// `team` tetap disimpan sebagai grup asal supaya tiket bisa dikembalikan.
//
// Tiket buatan mesin (Alert Center, Maintenance Plan) tidak punya orang untuk
// dituju, jadi selalu ditugaskan ke GRUP — lihat defaultTeamFor().
// ============================================================================

/** Pemilik aktif sebuah tiket. null = belum ditugaskan ke siapa pun. */
function ownerOf(t) {
  if (t?.assignee) return {
    kind: 'user',
    name: t.assignee
  };
  if (t?.team) return {
    kind: 'group',
    name: t.team
  };
  return null;
}
/** Tiket yang masih menganggur di antrian grup (belum diambil siapa pun). */
const isUnclaimed = t => !t?.assignee && !!t?.team;

/** Grup default per modul — dipakai tiket otomatis yang tidak punya calon assignee. */
exports.isUnclaimed = isUnclaimed;
const DEFAULT_TEAM_BY_MODULE = exports.DEFAULT_TEAM_BY_MODULE = {
  IT: 'IT Infrastructure',
  Fleet: 'Fleet Operations',
  ESTHINK: 'IT Infrastructure'
};
/**
 * Grup tujuan untuk tiket otomatis. Pakai peta per modul; kalau grup itu tidak
 * ada di master Group/Departemen tenant ini, jatuh ke grup root pertama.
 * Mengembalikan null hanya bila tenant belum punya grup sama sekali.
 */
function defaultTeamFor(tenantId, module) {
  const groups = (0, _groups.loadGroups)(tenantId);
  if (!groups.length) return null;
  const wanted = DEFAULT_TEAM_BY_MODULE[module];
  if (wanted && (0, _groups.findByName)(groups, wanted)) return wanted;
  return (groups.find(g => !g.parentId) || groups[0]).name;
}

/** Nama grup milik user + seluruh turunannya (manajer melihat antrian sub-grupnya). */
function myGroupScope(tenantId, groupName) {
  if (!groupName) return null; // null = tanpa batas grup (mis. Estrada)
  const groups = (0, _groups.loadGroups)(tenantId);
  const g = (0, _groups.findByName)(groups, groupName);
  return g ? (0, _groups.groupAndDescendantNames)(groups, g.id) : [groupName];
}

/**
 * Daftar grup untuk dropdown routing — beserta kedalaman, supaya dropdown dapat
 * menampilkan hierarki dengan indentasi (sub-grup menjorok di bawah induknya).
 */
const groupOptions = tenantId => (0, _groups.flattenTree)((0, _groups.loadGroups)(tenantId)).map(g => ({
  name: g.name,
  depth: g.depth || 0
}));

/** Lama tiket menganggur di antrian — kolom kunci halaman "Tim Saya". */
exports.groupOptions = groupOptions;
function waitingLabel(createdAt, now = new Date()) {
  if (!createdAt) return '—';
  const mins = Math.max(0, Math.floor((now - new Date(createdAt)) / 60000));
  if (mins < 60) return `${mins} mnt`;
  if (mins < 1440) return `${Math.floor(mins / 60)} jam`;
  return `${Math.floor(mins / 1440)} hari`;
}
/** Ambang "sudah terlalu lama menganggur" untuk penanda visual. */
const waitingIsStale = (createdAt, priority, now = new Date()) => {
  if (!createdAt) return false;
  const mins = (now - new Date(createdAt)) / 60000;
  return mins > ({
    P0: 15,
    P1: 60,
    P2: 480
  }[priority] ?? 1440);
};

// ============================================================================
// Edit tiket — hanya berlaku selama status "Baru" (hasil freeze flow ticketing).
// Penugasan SAMA SEKALI tidak diubah dari sini: jenis penugasan (grup/perorangan)
// terkunci setelah tiket dibuat, dan satu-satunya jalur perubahannya adalah
// tombol Reassign. Edit murni mengubah data tiket.
// ============================================================================

/**
 * Target penyelesaian (resolution) per prioritas, dalam menit.
 * ANGKA SEMENTARA — menunggu penetapan Ops. Dipakai untuk menghitung ulang
 * SLA due saat prioritas diubah. Waktu mulai tetap = created_at.
 */
exports.waitingIsStale = waitingIsStale;
const SLA_RESOLUTION_MIN = exports.SLA_RESOLUTION_MIN = {
  P0: 240,
  P1: 480,
  P2: 4320,
  P3: 7200
};

/** SLA due = created_at + target prioritas. null bila salah satunya tidak ada. */
function slaDueFor(createdAt, priority) {
  const mins = SLA_RESOLUTION_MIN[priority];
  if (!createdAt || !mins) return null;
  return new Date(new Date(createdAt).getTime() + mins * 60000).toISOString();
}

/** Field yang boleh diubah lewat Edit, beserta label untuk timeline & audit. */
const EDITABLE_FIELDS = exports.EDITABLE_FIELDS = {
  title: 'Judul',
  description: 'Deskripsi',
  priority: 'Prioritas',
  module: 'Modul',
  wo_type: 'Jenis Kegiatan',
  asset: 'Aset',
  site: 'Site'
  // Sengaja TIDAK memuat team maupun assignee — keduanya hanya lewat Reassign.
};
const norm = v => v === undefined || v === null || v === '' ? '' : String(v).trim();

/**
 * Bandingkan tiket asal dengan draft; kembalikan HANYA field yang benar-benar
 * berubah. Draft yang isinya sama persis menghasilkan array kosong — supaya
 * menyimpan tanpa mengubah apa pun tidak melahirkan entry timeline.
 */
function diffTicket(orig, draft) {
  return Object.entries(EDITABLE_FIELDS).filter(([k]) => k in draft).map(([field, label]) => ({
    field,
    label,
    old: norm(orig?.[field]),
    new: norm(draft[field])
  })).filter(c => c.old !== c.new);
}
});
