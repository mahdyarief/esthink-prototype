esp.define("lib/subscriptionRequests.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
Object.defineProperty(exports, "SALES_EMAIL", {
  enumerable: true,
  get: function () {
    return _licensing.SALES_EMAIL;
  }
});
exports.buildDraft = buildDraft;
exports.mailtoUrl = exports.draftAsText = void 0;
var _licensing = require("./licensing");
// ============================================================================
// Pengajuan langganan tenant → EMAIL ke Internal Sales.
//
// MVP: tidak ada modul tiket sendiri untuk permintaan komersial. Draft disusun
// lengkap dengan konteks (perusahaan, nomor lisensi, periode, kuota) supaya
// sales tidak perlu bertanya balik hal yang sudah tampil di layar tenant.
//
// Dipakai dua layar dengan isi identik — ESOPT ▸ Langganan Saya dan
// ESTHINK ▸ Lisensi & Kuota — jadi kalimatnya tinggal di satu tempat.
// ============================================================================

const konteks = ({
  company,
  pkg,
  lic,
  quota,
  used
}) => [`Perusahaan   : ${company?.name || '—'}`, `Paket        : ${pkg?.name || '—'}`, `Nomor lisensi: ${lic?.licenseNo || '—'}`, `Periode      : ${lic ? `${lic.start} s.d. ${lic.expiry}` : '—'}`, quota?.licensed ? `Kuota outlet : ${used}/${quota.total} (${quota.free} bawaan + ${quota.addon} add-on)` : null].filter(Boolean).join('\n');

/** jenis: 'outlet' | 'perpanjangan' | 'paket' → { jenis, subject, body } */
function buildDraft(jenis, ctx) {
  const {
    company,
    lic,
    sisaHari
  } = ctx;
  const nama = company?.name || 'Perusahaan kami';
  const ekor = `\n\n${konteks(ctx)}\n\nTerima kasih.`;
  if (jenis === 'outlet') return {
    jenis: 'penambahan outlet',
    subject: `Permintaan Outlet Add-on — ${nama}`,
    body: `Halo Tim Estrada,\n\nKami ingin menambah kuota outlet ESTHINK.\n\nJumlah outlet tambahan: ___ outlet\nRencana pemakaian    : ___${ekor}`
  };
  if (jenis === 'perpanjangan') return {
    jenis: 'perpanjangan',
    subject: `Perpanjangan lisensi ${lic?.licenseNo || ''} — ${nama}`.replace('  ', ' ').trim(),
    body: `Halo Tim Estrada,\n\nKami ingin memperpanjang langganan yang akan berakhir ${lic?.expiry || '—'}` + `${Number.isFinite(sisaHari) && sisaHari >= 0 ? ` (${sisaHari} hari lagi)` : ''}.\n\nDurasi perpanjangan: ___ tahun${ekor}`
  };
  return {
    jenis: 'perubahan paket',
    subject: `Perubahan paket — ${nama}`,
    body: `Halo Tim Estrada,\n\nKami ingin mengubah isi paket langganan.\n\nModul yang ingin ditambah : ___\nModul yang ingin dilepas  : ___${ekor}`
  };
}
const mailtoUrl = draft => `mailto:${_licensing.SALES_EMAIL}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;
exports.mailtoUrl = mailtoUrl;
const draftAsText = draft => `Kepada: ${_licensing.SALES_EMAIL}\nPerihal: ${draft.subject}\n\n${draft.body}`;
exports.draftAsText = draftAsText;
});
