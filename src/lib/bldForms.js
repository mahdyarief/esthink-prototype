esp.define("lib/bldForms.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.REQUIRED_FIELDS = exports.ITEM_KINDS = exports.FORM_KINDS = void 0;
exports.addInspection = addInspection;
exports.builtinForm = builtinForm;
exports.loadForm = loadForm;
exports.loadInspections = loadInspections;
exports.newItem = void 0;
exports.resetForm = resetForm;
exports.saveForm = saveForm;
// ============================================================================
// Building — form yang diisi teknisi di ponsel (Mobile Technician).
// Dua jenis form per JENIS ASET, bisa disusun admin gedung (seperti Survey
// Builder CSAT):
//   maintenance → dipakai saat mengerjakan Work Order
//   inspeksi    → dipakai untuk inspeksi wajib / compliance
// Bawaan produk tersedia per kategori; pelanggan boleh mengubahnya per jenis.
// Hasil yang sudah dikirim menyimpan salinan butirnya sendiri, jadi mengubah
// form tidak mengubah hasil lama.
// ============================================================================
const KEY = tid => `atlasone_bld_forms_${tid ?? 'anon'}`;
const INSP = tid => `atlasone_bld_inspections_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 'f' + Math.random().toString(36).slice(2, 9);
const FORM_KINDS = exports.FORM_KINDS = [['maintenance', 'Form maintenance'], ['inspeksi', 'Form inspeksi']];
const ITEM_KINDS = exports.ITEM_KINDS = [['check', 'Centang'], ['choice', 'Pilihan'], ['number', 'Angka'], ['note', 'Catatan']];
const REQUIRED_FIELDS = exports.REQUIRED_FIELDS = [['condition', 'Kondisi aset'], ['photo', 'Foto'], ['parts', 'Suku cadang'], ['note', 'Catatan']];
const I = (label, kind = 'check', options = '') => ({
  label,
  kind,
  options
});
const MAINT = {
  'HVAC System': [I('Filter bersih atau sudah diganti'), I('Belt dan pulley', 'choice', 'Baik, Aus, Perlu ganti'), I('Suhu supply (°C)', 'number'), I('Getaran dan suara', 'choice', 'Normal, Tidak normal')],
  'Elevator/Escalator': [I('Rem dan tali penggantung', 'choice', 'Baik, Aus, Perlu ganti'), I('Pintu membuka dan menutup sempurna'), I('Tombol darurat dan interkom berfungsi'), I('Pelumasan rel selesai')],
  'Fire & Life Safety': [I('Panel tanpa fault'), I('Uji fungsi detektor'), I('Tekanan jaringan (bar)', 'number'), I('Baterai cadangan', 'choice', 'Baik, Lemah, Perlu ganti')],
  'Electrical Power': [I('Terminal dan sambungan kencang'), I('Suhu panel (°C)', 'number'), I('Tidak ada bau atau bekas hangus')],
  'Water/Plumbing': [I('Tidak ada kebocoran'), I('Tekanan (bar)', 'number'), I('Suara dan getaran pompa', 'choice', 'Normal, Tidak normal')]
};
const MAINT_GENERIC = [I('Kondisi fisik unit', 'choice', 'Baik, Cukup, Buruk'), I('Unit bersih'), I('Kabel dan sambungan rapi')];
const INSPEKSI = {
  'Fire & Life Safety': [I('Segel dan pin pengaman utuh'), I('Tekanan pada rentang hijau'), I('Label inspeksi terpasang dan terbaca'), I('Sesuai standar inspeksi', 'choice', 'Ya, Tidak'), I('Temuan', 'note')],
  'Elevator/Escalator': [I('Sertifikat laik operasi terpasang di kabin'), I('Rem darurat diuji'), I('Sesuai standar inspeksi', 'choice', 'Ya, Tidak'), I('Temuan', 'note')]
};
const INSPEKSI_GENERIC = [I('Label dan penandaan terpasang'), I('Tidak ada kerusakan terlihat'), I('Sesuai standar inspeksi', 'choice', 'Ya, Tidak'), I('Temuan', 'note')];
const REQ_DEFAULT = {
  maintenance: {
    condition: true,
    photo: false,
    parts: false,
    note: false
  },
  inspeksi: {
    condition: true,
    photo: true,
    parts: false,
    note: false
  }
};
function builtinForm(kind, cat) {
  const src = kind === 'inspeksi' ? INSPEKSI[cat] || INSPEKSI_GENERIC : MAINT[cat] || MAINT_GENERIC;
  // ID butir bawaan harus tetap sama tiap kali dimuat: jawaban teknisi dikunci ke ID ini.
  return {
    items: src.map((x, n) => ({
      id: `b${n + 1}`,
      ...x
    })),
    required: {
      ...REQ_DEFAULT[kind]
    },
    custom: false
  };
}
const all = tid => {
  try {
    return JSON.parse(localStorage.getItem(KEY(tid))) || {};
  } catch {
    return {};
  }
};
const fk = (kind, type) => `${kind}:${type}`;
/** Form untuk satu jenis aset: yang disusun pelanggan bila ada, selain itu bawaan kategorinya. */
function loadForm(tid, kind, type, cat) {
  const saved = all(tid)[fk(kind, type)];
  return saved ? {
    ...saved,
    custom: true
  } : builtinForm(kind, cat);
}
function saveForm(tid, kind, type, form) {
  const {
    custom,
    ...f
  } = form;
  try {
    localStorage.setItem(KEY(tid), JSON.stringify({
      ...all(tid),
      [fk(kind, type)]: f
    }));
  } catch {}
  return {
    ...f,
    custom: true
  };
}
function resetForm(tid, kind, type, cat) {
  const a = all(tid);
  delete a[fk(kind, type)];
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(a));
  } catch {}
  return builtinForm(kind, cat);
}
const newItem = () => ({
  id: uid(),
  label: '',
  kind: 'check',
  options: ''
});

// Hasil form inspeksi — bukti pada catatan inspeksi aset.
exports.newItem = newItem;
function loadInspections(tid) {
  try {
    const a = JSON.parse(localStorage.getItem(INSP(tid)));
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
function addInspection(tid, rec) {
  const next = [{
    id: uid(),
    ...rec
  }, ...loadInspections(tid)];
  try {
    localStorage.setItem(INSP(tid), JSON.stringify(next));
  } catch {}
  return next;
}
});
