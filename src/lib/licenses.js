esp.define("lib/licenses.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.VALIDITY = exports.USE_STATE = exports.LICENSE_FILE_VERSION = exports.FREE_OUTLETS = exports.DEPLOYMENTS = exports.DEFAULT_GRACE = void 0;
exports.activateLicense = activateLicense;
exports.activeLicenseOf = activeLicenseOf;
exports.addLicense = addLicense;
exports.addOutletAddons = addOutletAddons;
exports.applyLicenseFile = applyLicenseFile;
exports.daysToExpiry = daysToExpiry;
exports.deploymentLabel = void 0;
exports.ensureLicenseFor = ensureLicenseFor;
exports.expiringSoon = void 0;
exports.installDeployment = installDeployment;
exports.licenseById = exports.isOnPrem = void 0;
exports.licenseFile = licenseFile;
exports.licensesOf = exports.licenseFileText = exports.licenseFileName = void 0;
exports.loadAddons = loadAddons;
exports.loadLicenses = loadLicenses;
exports.markUsedElsewhere = void 0;
exports.newLicenseNo = newLicenseNo;
exports.outletQuotaOf = outletQuotaOf;
exports.remapCompanyId = remapCompanyId;
exports.removeAddon = removeAddon;
exports.removeLicense = removeLicense;
exports.renewLicense = renewLicense;
exports.saveAddons = saveAddons;
exports.saveLicenses = saveLicenses;
exports.seedLicensesFor = seedLicensesFor;
exports.setInstallDeployment = setInstallDeployment;
exports.signatureOf = signatureOf;
exports.signatureValid = void 0;
exports.updateLicense = updateLicense;
exports.validityOf = validityOf;
exports.verifyLicenseFile = verifyLicenseFile;
// ============================================================================
// LISENSI — satu model untuk ESOPT (PRD §3.4 Licensing & Activation) dan
// ESTHINK (PRD §2.5 Licensing & Entitlement Model).
//
// Lisensi menjawab: "tenant ini boleh memakai langganannya, sejak kapan sampai
// kapan, di instalasi mana, dan berapa outlet". Ia TIDAK menyimpan daftar modul.
//
// Cakupan modul datang dari PAKET yang dilanggan company (licensing.js) — satu
// company satu paket. Menyalinnya ke sini hanya melahirkan dua daftar yang bisa
// berselisih tanpa ada yang tahu mana yang menang.
//
// Yang SENGAJA tidak ada di sini:
//   - cakupan modul & fitur  -> paket (Subscription)
//   - kuota AI Chat & paket AI Analytics -> layar AI masing-masing
//
// Dari ESOPT (PRD 3.4) : nomor lisensi single-use, signature untuk validasi
//   offline, mode deployment, status penggunaan.
// Dari ESTHINK (PRD 2.5): periode tahunan + grace, 3 outlet bawaan, Outlet
//   Add-on perpetual.
//
// Dua state machine yang HARUS dibedakan (sering tertukar):
//   1. Status penggunaan (artefak)  : belum_aktif -> aktif -> sudah_dipakai
//      Menjawab "kode ini sudah dipakai di instalasi lain atau belum".
//   2. Masa berlaku (waktu)         : active -> grace -> locked
//      Menjawab "apakah hari ini tenant boleh masuk".
//   Lisensi yang sudah diaktifkan tetap bisa jatuh tempo; lisensi yang masih
//   berlaku tetap tidak berguna bila belum diaktifkan.
// ============================================================================
const LIC_KEY = 'atlasone_license_records';
const ADDON_KEY = 'atlasone_outlet_addons';
const uid = () => globalThis.crypto?.randomUUID?.() || 'x' + Math.random().toString(36).slice(2, 9);
const today = () => new Date().toISOString().slice(0, 10);

// [DECIDED] Setiap Module License Retail & F&B menyertakan 3 outlet aktif gratis.
const FREE_OUTLETS = exports.FREE_OUTLETS = 3;
// [PROPOSED] Grace period default setelah jatuh tempo, dengan notifikasi H-30/H-7/H-1.
const DEFAULT_GRACE = exports.DEFAULT_GRACE = 14;
const DEPLOYMENTS = exports.DEPLOYMENTS = [{
  id: 'cloud',
  label: 'Cloud'
}, {
  id: 'onprem',
  label: 'On-Premise'
}];
const deploymentLabel = id => DEPLOYMENTS.find(d => d.id === id)?.label || id;

// ── Mode instalasi ini ──────────────────────────────────────────────────────
// Cloud  : Estrada mengaktifkan langsung dari Admin Console. Pelanggan tidak
//          pernah memegang file lisensi — tidak ada yang perlu diunggah.
// On-Prem: instalasi berdiri di infrastruktur pelanggan dan bisa saja tanpa
//          jalur ke Estrada, jadi aktivasi memakai file .lic bertanda tangan.
//
// Di produksi nilai ini ditetapkan saat build/instalasi (env), bukan pilihan
// pengguna. Di prototype dibaca dari localStorage supaya kedua mode bisa
// didemokan di browser yang sama.
exports.deploymentLabel = deploymentLabel;
const DEPLOY_KEY = 'atlasone_deployment';
function installDeployment() {
  try {
    return localStorage.getItem(DEPLOY_KEY) === 'onprem' ? 'onprem' : 'cloud';
  } catch {
    return 'cloud';
  }
}
function setInstallDeployment(mode) {
  try {
    localStorage.setItem(DEPLOY_KEY, mode === 'onprem' ? 'onprem' : 'cloud');
  } catch {}
}
const isOnPrem = () => installDeployment() === 'onprem';

// Status penggunaan artefak lisensi (PRD ESOPT §3.4 — "Status Penggunaan").
exports.isOnPrem = isOnPrem;
const USE_STATE = exports.USE_STATE = {
  belum_aktif: {
    label: 'Belum Diaktifkan',
    badge: 'badge-unknown'
  },
  aktif: {
    label: 'Aktif',
    badge: 'badge-up'
  },
  sudah_dipakai: {
    label: 'Sudah Dipakai',
    badge: 'badge-warn'
  }
};
// Masa berlaku (dihitung dari tanggal, bukan disimpan).
const VALIDITY = exports.VALIDITY = {
  active: {
    label: 'Berlaku',
    badge: 'badge-up'
  },
  grace: {
    label: 'Grace Period',
    badge: 'badge-warn'
  },
  locked: {
    label: 'Locked',
    badge: 'badge-critical'
  }
};

// ── Kode & tanda tangan ─────────────────────────────────────────────────────
/** Nomor lisensi manusiawi: ESO-2026-XXXX-XXXX. Unik & dipakai sekali. */
function newLicenseNo(prefix = 'ESO') {
  const blk = () => Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${new Date().getFullYear()}-${blk()}-${blk()}`;
}
/**
 * Checksum tanda tangan (simulasi). Di produksi ini tanda tangan digital yang
 * diverifikasi OFFLINE dengan public key — prototype hanya meniru bentuknya
 * supaya alur "validasi tanpa internet" terlihat di UI.
 */
function signatureOf(lic) {
  const src = `${lic.licenseNo}|${lic.companyId}|${lic.start}|${lic.expiry}`;
  let h = 0;
  for (let i = 0; i < src.length; i++) h = (h << 5) - h + src.charCodeAt(i) | 0;
  const hex = n => (n >>> 0).toString(16).padStart(8, '0').toUpperCase();
  return `${hex(h)}-${hex(h * 31 + src.length)}`;
}
const signatureValid = lic => !!lic?.signature && lic.signature === signatureOf(lic);

// ── Penyimpanan ─────────────────────────────────────────────────────────────
exports.signatureValid = signatureValid;
const normalize = l => {
  const {
    modules,
    features,
    aiChat,
    aiQuota,
    ...rest
  } = l; // peninggalan model lama
  return {
    graceDays: DEFAULT_GRACE,
    deployment: 'cloud',
    useState: 'belum_aktif',
    activatedAt: null,
    note: '',
    ...rest
  };
};
function loadLicenses() {
  try {
    const r = localStorage.getItem(LIC_KEY);
    if (r) {
      const a = JSON.parse(r);
      if (Array.isArray(a)) return a.map(normalize);
    }
  } catch {}
  return [];
}
function saveLicenses(list) {
  try {
    localStorage.setItem(LIC_KEY, JSON.stringify(list));
  } catch {}
}
function addLicense(lic) {
  const row = normalize({
    id: uid(),
    licenseNo: newLicenseNo(),
    ...lic
  });
  const next = [...loadLicenses(), {
    ...row,
    signature: signatureOf(row)
  }];
  saveLicenses(next);
  return next;
}
function updateLicense(id, patch) {
  const next = loadLicenses().map(l => {
    if (l.id !== id) return l;
    const merged = normalize({
      ...l,
      ...patch
    });
    // Tanda tangan mengikat isi lisensi — ikut dihitung ulang setiap kali
    // cakupan/periode berubah, persis seperti penerbitan ulang file lisensi.
    return {
      ...merged,
      signature: signatureOf(merged)
    };
  });
  saveLicenses(next);
  return next;
}
function removeLicense(id) {
  const next = loadLicenses().filter(l => l.id !== id);
  saveLicenses(next);
  return next;
}
const licensesOf = companyId => loadLicenses().filter(l => l.companyId === companyId);
exports.licensesOf = licensesOf;
const licenseById = id => loadLicenses().find(l => l.id === id) || null;

// ── Siklus hidup ────────────────────────────────────────────────────────────
exports.licenseById = licenseById;
const DAY = 86400000;
const endOf = d => new Date(`${d}T23:59:59`);
function daysToExpiry(lic, now = new Date()) {
  if (!lic?.expiry) return 0;
  return Math.ceil((endOf(lic.expiry) - now) / DAY);
}
/** active | grace | locked — murni fungsi waktu, bukan status tersimpan. */
function validityOf(lic, now = new Date()) {
  if (!lic) return 'locked';
  if (lic.useState !== 'aktif') return 'locked'; // belum diaktifkan / sudah dipakai di instalasi lain
  const d = daysToExpiry(lic, now);
  if (d >= 0) return 'active';
  return -d <= (lic.graceDays ?? DEFAULT_GRACE) ? 'grace' : 'locked';
}
const expiringSoon = (lic, now = new Date()) => validityOf(lic, now) === 'active' && daysToExpiry(lic, now) <= 30;

/** Aktivasi: kode ditandai terpakai dan tidak bisa dipakai di instalasi lain. */
exports.expiringSoon = expiringSoon;
function activateLicense(id, deployment = 'cloud') {
  return updateLicense(id, {
    useState: 'aktif',
    deployment,
    activatedAt: new Date().toISOString()
  });
}
/** Tandai lisensi sudah terpakai di instalasi lain (mencegah reuse). */
const markUsedElsewhere = id => updateLicense(id, {
  useState: 'sudah_dipakai'
});

// ── File lisensi (.lic) — jalur aktivasi mandiri oleh Company Admin ─────────
// Estrada menerbitkan lisensi, mengunduh filenya, dan mengirimkannya ke
// pelanggan. Company Admin mengunggah file itu di instalasinya sendiri; sistem
// memverifikasi tanda tangan TANPA koneksi ke Estrada (PRD ESOPT §3.4).
//
// Isi file sengaja hanya yang ditandatangani: nomor, tenant, periode. Cakupan
// modul TIDAK ikut — ia milik paket yang sudah ada di sisi instalasi.
exports.markUsedElsewhere = markUsedElsewhere;
const LICENSE_FILE_VERSION = exports.LICENSE_FILE_VERSION = 1;
function licenseFile(lic, companyName = '') {
  return {
    format: 'ESTRADA-LICENSE',
    version: LICENSE_FILE_VERSION,
    licenseNo: lic.licenseNo,
    companyId: lic.companyId,
    companyName,
    start: lic.start,
    expiry: lic.expiry,
    graceDays: lic.graceDays ?? DEFAULT_GRACE,
    deployment: lic.deployment,
    issuedAt: today(),
    signature: lic.signature
  };
}
const licenseFileText = (lic, companyName) => JSON.stringify(licenseFile(lic, companyName), null, 2);
exports.licenseFileText = licenseFileText;
const licenseFileName = lic => `${lic.licenseNo}.lic`;

/**
 * Periksa file lisensi terhadap satu company. Mengembalikan alasan yang bisa
 * langsung ditampilkan ke Company Admin — bukan sekadar true/false, karena
 * "ditolak" tanpa sebab adalah tiket support yang tidak perlu.
 *   { ok, code, message, payload, license }
 */
exports.licenseFileName = licenseFileName;
function verifyLicenseFile(text, company, now = new Date()) {
  // Tanpa company terdaftar, tidak ada yang bisa dicocokkan — menerima file di
  // keadaan ini berarti mengaktifkan lisensi milik entitas yang tidak dikenal.
  if (!company) return {
    ok: false,
    code: 'no-company',
    message: 'Perusahaan Anda belum terdaftar di instalasi ini, jadi file lisensi tidak bisa dicocokkan. Hubungi Estrada untuk pendaftaran company lebih dulu.'
  };
  let p;
  try {
    p = JSON.parse(text);
  } catch {
    return {
      ok: false,
      code: 'parse',
      message: 'File tidak terbaca — pastikan file .lic asli dari Estrada, bukan hasil edit.'
    };
  }
  if (p?.format !== 'ESTRADA-LICENSE') return {
    ok: false,
    code: 'format',
    message: 'Bukan file lisensi Estrada.'
  };
  if (p.version > LICENSE_FILE_VERSION) return {
    ok: false,
    code: 'version',
    message: `Versi file (${p.version}) lebih baru dari yang didukung instalasi ini.`
  };
  if (!p.licenseNo || !p.start || !p.expiry) return {
    ok: false,
    code: 'incomplete',
    message: 'Isi file tidak lengkap.'
  };

  // Tanda tangan dihitung ulang dari isi file — inilah bagian yang membuat
  // verifikasi bisa berjalan offline.
  const recomputed = signatureOf({
    licenseNo: p.licenseNo,
    companyId: p.companyId,
    start: p.start,
    expiry: p.expiry
  });
  if (recomputed !== p.signature) return {
    ok: false,
    code: 'signature',
    message: 'Tanda tangan tidak cocok — file kemungkinan diubah atau tidak diterbitkan Estrada.',
    payload: p
  };
  if (company && p.companyId !== company.id) {
    // Nama sama tapi ID berbeda = data demo lama (ID company dulu acak, sekarang
    // tetap). Sebutkan apa adanya, karena "A bukan untuk A" mustahil dipahami.
    const namaSama = (p.companyName || '').trim().toLowerCase() === company.name.trim().toLowerCase();
    return {
      ok: false,
      code: namaSama ? 'tenant-id' : 'tenant',
      payload: p,
      message: namaSama ? `Nama perusahaan cocok, tetapi ID-nya berbeda — file untuk "${p.companyId}", instalasi ini "${company.id}". Ini terjadi bila data demo dibuat sebelum ID company ditetapkan tetap. Muat ulang halaman sekali untuk memperbaruinya, lalu unggah lagi.` : `Lisensi ini diterbitkan untuk ${p.companyName || 'perusahaan lain'}, bukan untuk ${company.name}.`
    };
  }
  const existing = loadLicenses().find(l => l.licenseNo === p.licenseNo);
  if (existing?.useState === 'sudah_dipakai') {
    return {
      ok: false,
      code: 'used',
      message: 'Kode lisensi ini sudah dipakai di instalasi lain. Hubungi Estrada untuk lisensi baru.',
      payload: p,
      license: existing
    };
  }
  const grace = p.graceDays ?? DEFAULT_GRACE;
  const d = Math.ceil((endOf(p.expiry) - now) / DAY);
  if (-d > grace) {
    return {
      ok: false,
      code: 'expired',
      message: `Masa berlaku sudah lewat ${-d} hari (melebihi grace ${grace} hari). Perpanjang lebih dulu.`,
      payload: p,
      license: existing
    };
  }
  return {
    ok: true,
    code: 'valid',
    message: 'Lisensi valid dan siap diaktifkan.',
    payload: p,
    license: existing || null
  };
}

/**
 * Terapkan file lisensi yang sudah lolos verifikasi: perbarui record yang ada,
 * atau buat record baru bila instalasi ini belum pernah melihatnya (kasus
 * on-premise). Status penggunaan langsung menjadi `aktif`.
 */
function applyLicenseFile(payload) {
  const rec = {
    companyId: payload.companyId,
    licenseNo: payload.licenseNo,
    start: payload.start,
    expiry: payload.expiry,
    graceDays: payload.graceDays ?? DEFAULT_GRACE,
    deployment: payload.deployment || 'cloud',
    useState: 'aktif',
    activatedAt: new Date().toISOString(),
    note: payload.note || ''
  };
  const existing = loadLicenses().find(l => l.licenseNo === payload.licenseNo);
  if (existing) {
    updateLicense(existing.id, rec);
    return licenseById(existing.id);
  }
  const next = addLicense(rec);
  return next[next.length - 1];
}
/** Perpanjang dari jatuh tempo berjalan — add-on outlet tidak disentuh. */
function renewLicense(id, years = 1) {
  const lic = licenseById(id);
  if (!lic) return loadLicenses();
  const e = new Date(lic.expiry || today());
  e.setFullYear(e.getFullYear() + years);
  return updateLicense(id, {
    expiry: e.toISOString().slice(0, 10),
    useState: 'aktif'
  });
}

/** Lisensi yang menentukan akses tenant hari ini: yang berlaku, atau yang terbaru. */
function activeLicenseOf(companyId) {
  const rows = licensesOf(companyId);
  return rows.find(l => validityOf(l) === 'active') || rows.find(l => validityOf(l) === 'grace') || rows.sort((a, b) => (b.expiry || '').localeCompare(a.expiry || ''))[0] || null;
}

// ── Outlet Add-on License (perpetual, milik organization) ───────────────────
// Sengaja disimpan per COMPANY, bukan di dalam record lisensi: [DECIDED] add-on
// tidak hangus saat Module License non-renewal dan otomatis berlaku lagi saat
// reaktivasi. Kalau ia menempel pada record lisensi, ia ikut mati bersamanya.
/**
 * Pindahkan seluruh jejak satu company ke ID baru — dipakai saat data demo lama
 * (ID acak) diselaraskan ke ID tetap, supaya lisensi & add-on yang sudah ada
 * tidak menggantung tanpa pemilik.
 */
function remapCompanyId(oldId, newId) {
  const next = loadLicenses().map(l => l.companyId === oldId ? {
    ...l,
    companyId: newId
  } : l);
  saveLicenses(next);
  try {
    const addons = localStorage.getItem(`${ADDON_KEY}_${oldId}`);
    if (addons !== null) {
      localStorage.setItem(`${ADDON_KEY}_${newId}`, addons);
      localStorage.removeItem(`${ADDON_KEY}_${oldId}`);
    }
  } catch {}
}
function loadAddons(companyId) {
  try {
    const r = localStorage.getItem(`${ADDON_KEY}_${companyId}`);
    if (r) {
      const a = JSON.parse(r);
      if (Array.isArray(a)) return a;
    }
  } catch {}
  return [];
}
function saveAddons(companyId, list) {
  try {
    localStorage.setItem(`${ADDON_KEY}_${companyId}`, JSON.stringify(list));
  } catch {}
}
/** Terbitkan add-on — satu license per outlet (PRD: outlet ke-4 dst). */
function addOutletAddons(companyId, qty = 1, note = '') {
  const rows = loadAddons(companyId);
  const next = [...rows];
  for (let i = 0; i < (Number(qty) || 1); i++) {
    next.push({
      id: `OL-${String(next.length + 1).padStart(2, '0')}`,
      purchased: today(),
      model: 'Perpetual',
      note
    });
  }
  saveAddons(companyId, next);
  return next;
}
function removeAddon(companyId, id) {
  const next = loadAddons(companyId).filter(a => a.id !== id);
  saveAddons(companyId, next);
  return next;
}

/**
 * Kuota outlet tenant = 3 gratis dari Module License Retail & F&B + add-on.
 * `hasEsthink` (dari paket company) dilewatkan pemanggil, supaya modul ini tidak
 * perlu tahu apa pun tentang katalog paket.
 * `locked` menandai seluruh outlet terkunci karena Module License tidak berlaku
 * — add-on tetap dihitung (tidak hangus), hanya tidak bisa dipakai.
 */
function outletQuotaOf(companyId, hasEsthink = false) {
  const lic = activeLicenseOf(companyId);
  const licensed = !!lic && hasEsthink;
  const free = licensed ? FREE_OUTLETS : 0;
  const addon = loadAddons(companyId).length;
  return {
    free,
    addon,
    total: free + addon,
    licensed,
    locked: !licensed || validityOf(lic) === 'locked'
  };
}

// ── Seed demo ───────────────────────────────────────────────────────────────
// Dipanggil sekali dari licensing.loadCompanies() saat company pertama dibuat,
// supaya nomor lisensi selalu menunjuk company yang benar-benar ada.
// Lisensi demo tenant Wave 2 (PT Arunika Multi Industri).
const WAVE2_LICENSE = ['2026-10-01', '2027-09-30', {
  deployment: 'cloud',
  note: 'Demo Wave 2 — Manufacturing, Healthcare, Building'
}];

/**
 * Tambahkan lisensi aktif untuk company yang belum punya satu pun — dipakai
 * tenant demo yang ditambahkan setelah browser sudah pernah di-seed.
 */
function ensureLicenseFor(co) {
  if (!co || loadLicenses().some(l => l.companyId === co.id)) return;
  const [start, expiry, extra] = WAVE2_LICENSE;
  const row = normalize({
    id: uid(),
    licenseNo: newLicenseNo('ESO'),
    companyId: co.id,
    start,
    expiry,
    useState: 'aktif',
    activatedAt: `${start}T09:00:00.000Z`,
    ...extra
  });
  saveLicenses([...loadLicenses(), {
    ...row,
    signature: signatureOf(row)
  }]);
}
function seedLicensesFor(companies) {
  // Kunci yang SUDAH ADA — termasuk `[]` — berarti instalasi ini sudah pernah
  // diinisialisasi. Menyimpan array kosong adalah cara mengosongkan lisensi
  // dengan sengaja (skenario "tenant belum aktivasi") tanpa terisi ulang.
  try {
    if (localStorage.getItem(LIC_KEY) !== null) return loadLicenses();
  } catch {}
  const jm = companies.find(c => c.name.includes('Lintas Tol'));
  const nt = companies.find(c => c.name.includes('Andalan'));
  const mf = companies.find(c => c.name.includes('KRI'));
  const L = (co, prefix, start, expiry, extra = {}) => normalize({
    id: uid(),
    licenseNo: newLicenseNo(prefix),
    companyId: co.id,
    start,
    expiry,
    useState: 'aktif',
    activatedAt: `${start}T09:00:00.000Z`,
    ...extra
  });
  const rows = [];
  if (jm) rows.push(L(jm, 'ESO', '2026-01-01', '2026-12-31', {
    deployment: 'onprem',
    note: 'Kontrak korporat — dua produk'
  }));
  if (nt) rows.push(L(nt, 'ESO', '2025-10-01', '2026-09-30', {
    deployment: 'cloud'
  }));
  if (mf) rows.push(L(mf, 'EST', '2026-04-01', '2027-03-31', {
    deployment: 'cloud',
    note: 'ESTHINK-only'
  }));
  const ar = companies.find(c => c.id === 'co-arunika');
  if (ar) rows.push(L(ar, 'ESO', ...WAVE2_LICENSE));
  const signed = rows.map(r => ({
    ...r,
    signature: signatureOf(r)
  }));
  saveLicenses(signed);
  // Lintas Tol sudah membeli 3 Outlet Add-on (outlet ke-4 s.d. ke-6).
  if (jm && !loadAddons(jm.id).length) {
    saveAddons(jm.id, [{
      id: 'OL-01',
      purchased: '2024-02-10',
      model: 'Perpetual',
      note: 'Kopi Lumbung — Kemang'
    }, {
      id: 'OL-02',
      purchased: '2024-08-25',
      model: 'Perpetual',
      note: 'QSR Bintaro Drive-Thru'
    }, {
      id: 'OL-03',
      purchased: '2023-11-01',
      model: 'Perpetual',
      note: 'Bistro Senopati'
    }]);
  }
  // KRI memakai dataset outlet yang sama (6 outlet aktif) tetapi masih punya
  // sisa kuota — supaya dua keadaan berbeda terlihat berdampingan di demo:
  // Lintas Tol penuh (6/6), KRI longgar (6/8).
  if (mf && !loadAddons(mf.id).length) {
    saveAddons(mf.id, [{
      id: 'OL-01',
      purchased: '2026-05-12',
      model: 'Perpetual',
      note: 'Outlet ke-4'
    }, {
      id: 'OL-02',
      purchased: '2026-05-12',
      model: 'Perpetual',
      note: 'Outlet ke-5'
    }, {
      id: 'OL-03',
      purchased: '2026-06-20',
      model: 'Perpetual',
      note: 'Outlet ke-6'
    }, {
      id: 'OL-04',
      purchased: '2026-07-02',
      model: 'Perpetual',
      note: 'Cadangan ekspansi'
    }, {
      id: 'OL-05',
      purchased: '2026-07-02',
      model: 'Perpetual',
      note: 'Cadangan ekspansi'
    }]);
  }
  return signed;
}
});
