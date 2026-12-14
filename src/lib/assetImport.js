esp.define("lib/assetImport.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.HEADER_MAP = exports.EXAMPLE_ROWS = exports.ASSET_TYPES = exports.ASSET_COLS = void 0;
exports.downloadAssetExample = downloadAssetExample;
exports.downloadAssetExport = downloadAssetExport;
exports.downloadAssetTemplate = void 0;
exports.validateRow = validateRow;
// ============================================================================
// Import & export Asset Registry — satu definisi kolom untuk tiga hal:
// template kosong, file contoh, dan hasil export. Karena kolomnya sama, file
// hasil export bisa langsung diedit lalu di-import kembali.
//
// Kolom mengikuti urutan form Tambah Aset: identitas → profil → lokasi →
// pemantauan → pembelian. Nilai rujukan (agent, hierarki, device profile)
// ditulis dengan NAMA/KODE yang terlihat di layar, lalu dicocokkan saat import.
// ============================================================================

const ASSET_TYPES = exports.ASSET_TYPES = ['Router', 'Firewall', 'Switch', 'Server', 'AP', 'Application'];
const ASSET_COLS = exports.ASSET_COLS = [{
  key: 'nama',
  label: 'nama',
  required: true,
  hint: 'Nama aset'
}, {
  key: 'tipe',
  label: 'tipe',
  required: true,
  hint: ASSET_TYPES.join(' / ')
}, {
  key: 'vendor',
  label: 'vendor',
  required: 'device',
  hint: 'Wajib selain Application'
}, {
  key: 'model',
  label: 'model',
  required: false,
  hint: 'Opsional'
}, {
  key: 'device_profile',
  label: 'device_profile',
  required: 'device',
  hint: 'Kode profil, mis. DP-RTR-CSCO'
}, {
  key: 'ip',
  label: 'ip',
  required: 'device',
  hint: 'Wajib selain Application'
}, {
  key: 'probe_agent',
  label: 'probe_agent',
  required: true,
  hint: 'Nama agent — site ikut agent'
},
// Site hierarki tidak ditulis: ia mengikuti agent. Yang diisi hanya lokasi
// lebih rinci di dalam site agent tersebut.
{
  key: 'hierarki_lokasi',
  label: 'hierarki_lokasi',
  required: false,
  hint: 'Gedung/ruang di dalam site agent, opsional'
}, {
  key: 'snmp_version',
  label: 'snmp_version',
  required: 'device',
  hint: 'v2c / v3'
}, {
  key: 'snmp_community',
  label: 'snmp_community',
  required: false,
  hint: 'Isi bila v2c'
}, {
  key: 'snmp_user',
  label: 'snmp_user',
  required: false,
  hint: 'Isi bila v3'
}, {
  key: 'lifecycle',
  label: 'lifecycle',
  required: false,
  hint: 'production / staging / eol'
}, {
  key: 'serial_number',
  label: 'serial_number',
  required: false,
  hint: 'Opsional'
}, {
  key: 'tanggal_beli',
  label: 'tanggal_beli',
  required: false,
  hint: 'YYYY-MM-DD'
}, {
  key: 'harga_beli',
  label: 'harga_beli',
  required: false,
  hint: 'Angka tanpa titik'
}];
const EXAMPLE_ROWS = exports.EXAMPLE_ROWS = [{
  nama: 'Core-Router-JKT-01',
  tipe: 'Router',
  vendor: 'Cisco',
  model: 'ASR 1001-X',
  device_profile: 'DP-RTR-CSCO',
  ip: '10.0.0.1',
  probe_agent: 'telegraf-jkt-01',
  hierarki_lokasi: 'Rack B-01',
  snmp_version: 'v2c',
  snmp_community: 'jm-ro-2026',
  snmp_user: '',
  lifecycle: 'production',
  serial_number: 'FXS1934A1',
  tanggal_beli: '2022-03-10',
  harga_beli: '420000000'
}, {
  nama: 'FW-JKT-03',
  tipe: 'Firewall',
  vendor: 'Fortinet',
  model: 'FG-600E',
  device_profile: 'DP-FW-FTNT',
  ip: '10.1.0.3',
  probe_agent: 'telegraf-jkt-01',
  hierarki_lokasi: '',
  snmp_version: 'v3',
  snmp_community: '',
  snmp_user: 'nms-monitor',
  lifecycle: 'production',
  serial_number: '',
  tanggal_beli: '',
  harga_beli: ''
}, {
  nama: 'DSW-SBY-04',
  tipe: 'Switch',
  vendor: 'Cisco',
  model: 'Cat 9300',
  device_profile: 'DP-SW-CSCO',
  ip: '10.10.0.4',
  probe_agent: 'telegraf-sby-01',
  hierarki_lokasi: '',
  snmp_version: 'v2c',
  snmp_community: 'jm-ro-2026',
  snmp_user: '',
  lifecycle: 'production',
  serial_number: '',
  tanggal_beli: '',
  harga_beli: ''
}, {
  nama: 'SRV-JKT-DB-01',
  tipe: 'Server',
  vendor: 'Dell',
  model: 'PowerEdge R750',
  device_profile: 'DP-SRV-GEN',
  ip: '10.4.0.20',
  probe_agent: 'telegraf-jkt-01',
  hierarki_lokasi: 'Ruang Server Lt.2',
  snmp_version: 'v3',
  snmp_community: '',
  snmp_user: 'srv-monitor',
  lifecycle: 'production',
  serial_number: '',
  tanggal_beli: '2024-01-15',
  harga_beli: '310000000'
}, {
  nama: 'AP-BDG-F3-02',
  tipe: 'AP',
  vendor: 'Aruba',
  model: 'AP-515',
  device_profile: 'DP-AP-ARBA',
  ip: '10.30.3.2',
  probe_agent: 'telegraf-bdg-01',
  hierarki_lokasi: '',
  snmp_version: 'v2c',
  snmp_community: 'jm-ro-2026',
  snmp_user: '',
  lifecycle: 'staging',
  serial_number: '',
  tanggal_beli: '',
  harga_beli: ''
}, {
  nama: 'Portal Pelanggan',
  tipe: 'Application',
  vendor: '',
  model: '',
  device_profile: '',
  ip: '',
  probe_agent: 'telegraf-jkt-01',
  hierarki_lokasi: '',
  snmp_version: '',
  snmp_community: '',
  snmp_user: '',
  lifecycle: 'production',
  serial_number: '',
  tanggal_beli: '',
  harga_beli: ''
}];

// Header yang diterima saat import — nama kolom template plus padanan umum.
const HEADER_MAP = exports.HEADER_MAP = {
  ...Object.fromEntries(ASSET_COLS.map(c => [c.key, c.key])),
  name: 'nama',
  type: 'tipe',
  'ip address': 'ip',
  agent: 'probe_agent',
  lokasi: 'hierarki_lokasi',
  profile: 'device_profile',
  'device profile': 'device_profile',
  community: 'snmp_community',
  'versi snmp': 'snmp_version',
  serial: 'serial_number',
  purchase_date: 'tanggal_beli',
  purchase_price: 'harga_beli'
};
const esc = v => {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csvOf = rows => [ASSET_COLS.map(c => c.label).join(','), ...rows.map(r => ASSET_COLS.map(c => esc(r[c.key])).join(','))].join('\n') + '\n';
function download(content, filename, type) {
  const blob = new Blob(['﻿' + content], {
    type
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Template kosong: hanya baris header, siap diisi. */
const downloadAssetTemplate = () => download(csvOf([]), 'template-import-aset.csv', 'text/csv;charset=utf-8;');

/**
 * Contoh terisi dalam format Excel. Lembar dibuat dari tabel HTML supaya bisa
 * dibuka Excel tanpa library; baris kedua menjelaskan isi tiap kolom dan
 * menandai yang wajib, lalu enam baris contoh mencakup semua tipe aset.
 */
exports.downloadAssetTemplate = downloadAssetTemplate;
function downloadAssetExample() {
  const th = ASSET_COLS.map(c => `<th style="background:#1E3ABA;color:#fff">${c.label}${c.required ? ' *' : ''}</th>`).join('');
  const hint = ASSET_COLS.map(c => `<td style="color:#666;font-style:italic">${c.hint}</td>`).join('');
  const body = EXAMPLE_ROWS.map(r => `<tr>${ASSET_COLS.map(c => `<td>${r[c.key] ?? ''}</td>`).join('')}</tr>`).join('');
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">` + `<head><meta charset="utf-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>` + `<x:Name>Contoh Aset</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet>` + `</x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body>` + `<table border="1"><thead><tr>${th}</tr><tr>${hint}</tr></thead><tbody>${body}</tbody></table>` + `<p>* wajib diisi. Kolom bertanda wajib-perangkat boleh kosong untuk tipe Application. ` + `Hapus baris keterangan (baris ke-2) sebelum di-import, lalu simpan sebagai CSV.</p></body></html>`;
  download(html, 'contoh-import-aset.xls', 'application/vnd.ms-excel');
}

/** Export aset ke kolom yang sama dengan template — bisa di-import kembali. */
function downloadAssetExport(assets, {
  profileCode,
  probeOf
}) {
  const rows = assets.map(a => ({
    nama: a.name,
    tipe: a.type,
    vendor: a.vendor,
    model: a.model,
    device_profile: profileCode(a.device_profile_id) || '',
    ip: a.ip,
    probe_agent: probeOf(a) || '',
    hierarki_lokasi: a.loc_node || '',
    snmp_version: a.snmp_version || '',
    snmp_community: '',
    // kredensial tidak pernah ikut diekspor
    snmp_user: a.snmp_user || '',
    lifecycle: a.lifecycle || '',
    serial_number: a.serial_number || '',
    tanggal_beli: a.purchase_date || '',
    harga_beli: a.purchase_price_idr ?? ''
  }));
  const d = new Date().toISOString().slice(0, 10);
  download(csvOf(rows), `asset-registry-${d}.csv`, 'text/csv;charset=utf-8;');
}

/**
 * Validasi satu baris import terhadap field wajib yang sama dengan form.
 * `ctx` membawa daftar rujukan supaya nama agent/site/profil yang salah ketik
 * tertangkap di pratinjau, bukan diam-diam tersimpan kosong.
 */
function validateRow(r, ctx) {
  const errs = [];
  const isApp = r.tipe === 'Application';
  if (!r.nama) errs.push('nama kosong');
  if (!ASSET_TYPES.includes(r.tipe)) errs.push(`tipe "${r.tipe || ''}" tidak dikenal`);
  if (!isApp) {
    if (!r.vendor) errs.push('vendor kosong');
    if (!r.ip) errs.push('ip kosong');
    if (!r.device_profile) errs.push('device_profile kosong');else if (!ctx.profileByCode[r.device_profile]) errs.push(`profil ${r.device_profile} tidak ditemukan`);else if (ctx.profileByCode[r.device_profile].assetType !== r.tipe) errs.push(`profil ${r.device_profile} bukan untuk ${r.tipe}`);
    if (!['v2c', 'v3'].includes(r.snmp_version)) errs.push('snmp_version harus v2c / v3');
  }
  if (!r.probe_agent) errs.push('probe_agent kosong');else if (!ctx.agentByName[r.probe_agent]) errs.push(`agent ${r.probe_agent} tidak ditemukan`);
  const site = r.probe_agent && ctx.agentByName[r.probe_agent] ? ctx.siteOfAgent(r.probe_agent) : null;
  if (r.probe_agent && ctx.agentByName[r.probe_agent] && !site) errs.push(`agent ${r.probe_agent} belum terhubung ke Hierarki Lokasi`);
  if (site && r.hierarki_lokasi && !ctx.nodesUnder(site.id).some(n => n.name.toLowerCase() === r.hierarki_lokasi.toLowerCase())) errs.push(`${r.hierarki_lokasi} tidak ada di dalam ${site.name}`);
  if (r.ip && ctx.existingIps.has(r.ip)) errs.push(`ip ${r.ip} sudah dipakai aset lain`);
  return errs;
}
});
