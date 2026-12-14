esp.define("lib/reportTemplates.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.VERSI_TEMPLATE = exports.TEMPLATES_TUNDA = exports.TEMPLATES_AKTIF = exports.TEMPLATES = exports.TANGGAL = exports.RETENSI_HARI = exports.REPORT_MODULES = exports.MAX_HARI = exports.MAX_BARIS = exports.JAM = exports.HARI = exports.FREKUENSI = exports.FORMATS = void 0;
exports.ambilBaris = ambilBaris;
exports.bolehTemplate = void 0;
exports.infoBerkas = infoBerkas;
exports.iso = void 0;
exports.jadwalLabel = jadwalLabel;
exports.jalanBerikutnya = jalanBerikutnya;
exports.keDate = keDate;
exports.labelPosisi = void 0;
exports.labelRentang = labelRentang;
exports.modulUntuk = void 0;
exports.namaBerkas = namaBerkas;
exports.periodeJadwalTeks = void 0;
exports.rentangJadwal = rentangJadwal;
exports.templatesUntuk = exports.templateById = void 0;
exports.tulisBerkas = tulisBerkas;
exports.unduhBlob = unduhBlob;
var _api = require("./api");
var _finance = require("./finance");
var _downtime = require("./downtime");
var _periode = require("./periode");
var _capacityScope = require("./capacityScope");
var _trips = require("./trips");
var _backupHistory = require("./backupHistory");
var _coldchain = require("./coldchain");
var _ticketing = require("./ticketing");
var _xlsx = require("./xlsx");
// ============================================================================
// Katalog template laporan ESOPT v2.0 (IT Infrastructure · Fleet & Vehicle ·
// Platform). Acuan: docs/PRD_Reports.md dan docs/Template_Laporan_ESOPT_v2.0.xlsx
// — nama, urutan kolom, dan rumus di sini harus sama dengan lampiran itu.
//
// Satu template = satu pertanyaan bisnis, satu pembaca, satu set kolom. Isi
// berkas DIBANGUN DARI KOLOM TEMPLATE INI, bukan dari dump tabel modul.
//
// Dua jenis laporan (PRD 5.2):
//   posisi  — kondisi saat berkas dibuat; dialog tidak menawarkan rentang.
//   periode — kejadian yang dasar tanggalnya jatuh di dalam rentang. Rentang
//             WAJIB benar-benar menyaring baris; sebelumnya rentang dipilih tapi
//             isi berkas tetap seluruh data.
//
// Modul lain (Manufacturing · Healthcare · Building · ESTHINK) punya halaman
// laporannya sendiri, jadi tidak ikut di katalog ini.
// ============================================================================

const REPORT_MODULES = exports.REPORT_MODULES = ['IT Infrastructure', 'Fleet & Vehicle', 'Platform'];
// PDF ditunda ke Fase 2 (PRD G3): layout per laporan belum ada, dan menawarkan
// pilihan yang hasilnya tetap CSV hanya membuat pengguna menerima format lain.
const FORMATS = exports.FORMATS = ['XLSX', 'CSV'];
const VERSI_TEMPLATE = exports.VERSI_TEMPLATE = '2.0';

// Batas per berkas (PRD 9.5). Rentang maksimal default; PF-AUD lebih pendek.
const MAX_BARIS = exports.MAX_BARIS = 100000;
const MAX_HARI = exports.MAX_HARI = 366;
// Masa simpan berkas (PRD 10).
const RETENSI_HARI = exports.RETENSI_HARI = 90;

// ── Jadwal ────────────────────────────────────────────────────────────────
// Frekuensi menentukan field lanjutannya: harian cukup jam, mingguan butuh
// hari, bulanan butuh tanggal.
const FREKUENSI = exports.FREKUENSI = ['Harian', 'Mingguan', 'Bulanan'];
const HARI = exports.HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const JAM = exports.JAM = Array.from({
  length: 24
}, (_, i) => `${String(i).padStart(2, '0')}:00`);
// 1-28 saja. Tanggal 29-31 tidak ada di semua bulan; jadwal yang terlewat di
// Februari tidak akan ada yang menyadari sampai laporannya ditanyakan.
const TANGGAL = exports.TANGGAL = [...Array.from({
  length: 28
}, (_, i) => String(i + 1)), 'Hari terakhir'];

/** Teks jadwal siap tampil, mis. "Mingguan · Senin 03:00". */
function jadwalLabel({
  freq,
  jam,
  hari,
  tanggal
}) {
  if (freq === 'Harian') return `Harian · ${jam}`;
  if (freq === 'Mingguan') return `Mingguan · ${hari} ${jam}`;
  const tgl = tanggal === 'Hari terakhir' ? 'hari terakhir' : `tgl ${tanggal}`;
  return `Bulanan · ${tgl} ${jam}`;
}

// ── Tanggal ─────────────────────────────────────────────────────────────────
// Semua tanggal dibentuk dari komponen LOKAL (zona waktu tenant = zona browser
// di prototype), bukan toISOString(): di WIB tengah malam lokal jatuh di hari
// sebelumnya menurut UTC, sehingga rentang bergeser satu hari.
const p2 = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
exports.iso = iso;
const isoJam = d => `${iso(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;

/** Teks waktu dari basis data → Date. "2026-08-24 02:00" dibaca sebagai waktu lokal. */
function keDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return v;
  const s = String(v);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
const tglLokal = v => {
  const d = keDate(v);
  return d ? iso(d) : '';
};
const waktuLokal = v => {
  const d = keDate(v);
  return d ? isoJam(d) : '';
};

/** Batas rentang inklusif: dari 00:00:00 sampai 23:59:59.999 waktu lokal. */
function batasRentang(dari, sampai) {
  const a = keDate(dari),
    b = keDate(sampai);
  return [a, new Date(b.getFullYear(), b.getMonth(), b.getDate(), 23, 59, 59, 999)];
}
const dalamRentang = (v, ctx) => {
  const d = keDate(v);
  if (!d) return false;
  const [a, b] = batasRentang(ctx.dari, ctx.sampai);
  return d >= a && d <= b;
};
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
/** "1 – 25 Okt 2026" / "28 Sep – 25 Okt 2026" / "25 Okt 2026" */
function labelRentang(dari, sampai) {
  if (!dari || !sampai) return '—';
  const a = keDate(dari),
    b = keDate(sampai);
  const f = (d, bulan, tahun) => `${d.getDate()}${bulan ? ' ' + BLN[d.getMonth()] : ''}${tahun ? ' ' + d.getFullYear() : ''}`;
  if (dari === sampai) return f(b, true, true);
  const bulanSama = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  return `${f(a, !bulanSama, a.getFullYear() !== b.getFullYear())} – ${f(b, true, true)}`;
}
/** "Posisi 27 Okt 2026 14:05" */
const labelPosisi = d => {
  const x = keDate(d);
  return x ? `Posisi ${x.getDate()} ${BLN[x.getMonth()]} ${x.getFullYear()} ${p2(x.getHours())}:${p2(x.getMinutes())}` : '—';
};

/** Periode yang dipakai jadwal saat jalan, sebagai teks untuk dialog. */
exports.labelPosisi = labelPosisi;
const periodeJadwalTeks = (freq, jenis) => jenis === 'posisi' ? 'Posisi data saat jadwal jalan' : freq === 'Harian' ? 'Hari sebelumnya' : freq === 'Mingguan' ? 'Minggu lengkap terakhir (Senin–Minggu)' : 'Bulan lengkap terakhir';

/** Rentang yang dipakai saat sebuah jadwal dijalankan pada `now` (PRD 7.6). */
exports.periodeJadwalTeks = periodeJadwalTeks;
function rentangJadwal(freq, now = new Date()) {
  if (freq === 'Harian') {
    const a = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    return {
      dari: iso(a),
      sampai: iso(a)
    };
  }
  if (freq === 'Mingguan') {
    // Minggu terakhir yang LENGKAP: Minggu hari ini belum selesai, jadi mundur 7.
    const mundur = now.getDay() === 0 ? 7 : now.getDay();
    const akhir = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mundur);
    const awal = new Date(akhir.getFullYear(), akhir.getMonth(), akhir.getDate() - 6);
    return {
      dari: iso(awal),
      sampai: iso(akhir)
    };
  }
  return {
    dari: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    sampai: iso(new Date(now.getFullYear(), now.getMonth(), 0))
  };
}

/** Waktu jalan berikutnya setelah `now` untuk sebuah jadwal. */
function jalanBerikutnya({
  freq,
  jam,
  hari,
  tanggal
}, now = new Date()) {
  const h = parseInt(jam, 10) || 0;
  if (freq === 'Harian') {
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h);
    if (t <= now) t.setDate(t.getDate() + 1);
    return t;
  }
  if (freq === 'Mingguan') {
    const target = (HARI.indexOf(hari) + 1) % 7; // Senin=1 … Minggu=0
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h);
    t.setDate(t.getDate() + (target - t.getDay() + 7) % 7);
    if (t <= now) t.setDate(t.getDate() + 7);
    return t;
  }
  // Bulanan. "Hari terakhir" = tanggal terakhir bulan itu (28/29/30/31).
  const pada = (y, m) => tanggal === 'Hari terakhir' ? new Date(y, m + 1, 0, h) : new Date(y, m, Number(tanggal) || 1, h);
  let t = pada(now.getFullYear(), now.getMonth());
  if (t <= now) t = pada(now.getFullYear(), now.getMonth() + 1);
  return t;
}

// ── Bantu isi baris ─────────────────────────────────────────────────────────
const NET_TYPES = ['Router', 'Switch', 'Firewall', 'AP'];
const bulat = (v, d = 1) => v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(Number(v).toFixed(d));
const bySite = (rows, scope, key = 'site') => scope && scope !== 'all' ? rows.filter(r => (r[key] || '') === scope) : rows;

// Status aset -> kondisi di laporan, kosakata yang sama dengan Asset Registry
// supaya angka laporan bisa dicocokkan ke layar.
const KONDISI = {
  active: 'Normal',
  saturated: 'Jenuh',
  underutil: 'Kurang terpakai',
  down: 'Mati',
  decom: 'Decom',
  discovered: 'Baru ditemukan'
};
const URUT_KONDISI = {
  Mati: 0,
  Jenuh: 1,
  Normal: 2
};

// Akses modul untuk tiket: tiket modul yang tidak bisa dibuka pembuat laporan
// tidak ikut dimuat (PRD 3). Modul tanpa pemetaan (Platform) selalu ikut.
const MENU_TIKET = {
  IT: 'it',
  Fleet: 'fleet',
  ESTHINK: 'retail'
};
const bolehMenu = (allowed, menu) => !allowed || !menu || allowed.has(menu);

// ── Katalog ────────────────────────────────────────────────────────────────
// Field per template:
//   menu       menu lisensi/akses yang wajib dimiliki pembuat dan penerima
//   jenis      'posisi' | 'periode'
//   lingkup    false = field Lingkup disembunyikan (PF-AUD)
//   maxHari    batas rentang untuk laporan periode
//   catatan    ditulis apa adanya ke sheet Info
//   columns    { key, label, type, fmt, width } — type/fmt dipakai penulis XLSX
//   rows(ctx)  ctx = { tenantId, scope, dari, sampai, asOf, allowed }
//   urut       pembanding baris (opsional)
const TEMPLATES = exports.TEMPLATES = [
// ── IT Infrastructure ─────────────────────────────────────────────────────
{
  id: 'IT-NET',
  name: 'Kinerja Jaringan',
  module: 'IT Infrastructure',
  menu: 'it',
  audience: 'Tim NOC',
  ringkas: 'Kondisi perangkat · Alert & downtime periode ini · Availability',
  jenis: 'periode',
  periodeBawaan: 'Mingguan',
  source: 'Asset Registry · Alert perangkat',
  catatan: 'Downtime dihitung dari alert reachability yang tidak terencana, dipotong ke periode laporan. Kondisi dan Utilisasi adalah nilai saat berkas dibuat.',
  columns: [{
    key: 'kode',
    label: 'Kode',
    width: 11
  }, {
    key: 'perangkat',
    label: 'Perangkat',
    width: 18
  }, {
    key: 'tipe',
    label: 'Tipe',
    width: 11
  }, {
    key: 'site',
    label: 'Site',
    width: 16
  }, {
    key: 'ip',
    label: 'IP',
    width: 13
  }, {
    key: 'kondisi',
    label: 'Kondisi Saat Dibuat',
    width: 16
  }, {
    key: 'util_terakhir',
    label: 'Utilisasi Terakhir (%)',
    type: 'number',
    fmt: '1',
    width: 12
  }, {
    key: 'jml_alert',
    label: 'Jumlah Alert',
    type: 'number',
    fmt: 'int',
    width: 10
  }, {
    key: 'alert_critical',
    label: 'Alert Critical',
    type: 'number',
    fmt: 'int',
    width: 10
  }, {
    key: 'downtime_menit',
    label: 'Downtime (menit)',
    type: 'number',
    fmt: 'int',
    width: 11
  }, {
    key: 'availability',
    label: 'Availability (%)',
    type: 'number',
    fmt: '2',
    width: 12
  }],
  async rows(ctx) {
    const [assets, alerts] = await Promise.all([_api.Assets.list(ctx.tenantId), _api.DeviceAlerts.list(ctx.tenantId)]);
    const [awal, akhirRentang] = batasRentang(ctx.dari, ctx.sampai);
    // Rentang yang berakhir hari ini dipotong ke saat berkas dibuat: menit
    // yang belum terjadi tidak boleh dihitung sebagai menit "tersedia".
    const akhir = akhirRentang > ctx.asOf ? ctx.asOf : akhirRentang;
    const totalMenit = Math.max(1, (akhir - awal) / 60000);
    const milik = a => x => x.asset_code === a.code || x.device === a.name || x.device === a.code;
    return bySite(assets.filter(a => NET_TYPES.includes(a.type)), ctx.scope).map(a => {
      const irisan = alerts.filter(milik(a)).map(x => ({
        ...x,
        s: keDate(x.started_at),
        e: keDate(x.resolved_at) || ctx.asOf
      })).filter(x => x.s && x.s <= akhir && x.e >= awal);
      // Irisan downtime yang tumpang tindih digabung supaya dihitung sekali.
      const iv = irisan.filter(x => x.metric === 'icmp.reachability' && !x.planned).map(x => [Math.max(+x.s, +awal), Math.min(+x.e, +akhir)]).filter(([s, e]) => e > s).sort((p, q) => p[0] - q[0]);
      let dt = 0,
        cur = null;
      for (const [s, e] of iv) {
        if (!cur || s > cur[1]) {
          if (cur) dt += cur[1] - cur[0];
          cur = [s, e];
        } else cur[1] = Math.max(cur[1], e);
      }
      if (cur) dt += cur[1] - cur[0];
      const menit = Math.round(dt / 60000);
      return {
        kode: a.code,
        perangkat: a.name,
        tipe: a.type,
        site: a.site,
        ip: a.ip || null,
        kondisi: KONDISI[a.status] || a.status,
        util_terakhir: bulat(a.util),
        jml_alert: irisan.length,
        alert_critical: irisan.filter(x => x.severity === 'critical').length,
        downtime_menit: menit,
        availability: bulat((1 - menit / totalMenit) * 100, 2)
      };
    });
  },
  urut: (a, b) => (URUT_KONDISI[a.kondisi] ?? 3) - (URUT_KONDISI[b.kondisi] ?? 3) || b.downtime_menit - a.downtime_menit
}, {
  id: 'IT-CAP',
  name: 'Kapasitas & Proyeksi',
  module: 'IT Infrastructure',
  menu: 'it',
  audience: 'Tim Infrastruktur',
  ringkas: 'Utilisasi per resource · Tren · Perkiraan penuh & risiko',
  jenis: 'posisi',
  periodeBawaan: 'Bulanan',
  source: 'Capacity Planning',
  catatan: 'Lokasi diturunkan aset → site, sama seperti halaman Capacity. Resource lintas lokasi (WAN link, IP pool, lisensi) selalu ikut pada lingkup mana pun.',
  columns: [{
    key: 'resource',
    label: 'Resource',
    width: 24
  }, {
    key: 'jenis',
    label: 'Jenis',
    width: 9
  }, {
    key: 'lokasi',
    label: 'Lokasi',
    width: 24
  }, {
    key: 'penggunaan',
    label: 'Penggunaan',
    type: 'number',
    width: 11
  }, {
    key: 'kapasitas',
    label: 'Kapasitas',
    type: 'number',
    width: 10
  }, {
    key: 'satuan',
    label: 'Satuan',
    width: 8
  }, {
    key: 'utilisasi',
    label: 'Utilisasi (%)',
    type: 'number',
    fmt: '1',
    width: 11
  }, {
    key: 'tren',
    label: 'Tren',
    width: 12
  }, {
    key: 'perkiraan_penuh',
    label: 'Perkiraan Penuh',
    width: 13
  }, {
    key: 'risiko',
    label: 'Risiko',
    width: 9
  }],
  async rows(ctx) {
    const [rows, assets] = await Promise.all([_api.CapacityRes.list(ctx.tenantId), _api.Assets.list(ctx.tenantId)]);
    const byCode = Object.fromEntries(assets.map(a => [a.code, a]));
    const RISK = {
      ok: 'Rendah',
      warn: 'Sedang',
      crit: 'Tinggi',
      critical: 'Tinggi'
    };
    const jenisDari = r => {
      const n = String(r.resource || '');
      if (/^CPU/i.test(n)) return 'CPU';
      if (/^RAM|memory/i.test(n)) return 'RAM';
      if (/^Disk|storage/i.test(n)) return 'Disk';
      if (/WAN/i.test(n)) return 'WAN';
      if (/IP Pool/i.test(n)) return 'IP Pool';
      if (/lisensi|license/i.test(n)) return 'Lisensi';
      return 'Lainnya';
    };
    return rows.filter(r => {
      if (!ctx.scope || ctx.scope === 'all') return true;
      const s = (0, _capacityScope.resourceSiteNames)(r, byCode);
      return !s.length || s.includes(ctx.scope);
    }).map(r => ({
      resource: r.resource,
      jenis: jenisDari(r),
      lokasi: (0, _capacityScope.scopeLabel)(r, byCode) || 'Lintas lokasi',
      penggunaan: r.used,
      kapasitas: r.total,
      satuan: r.unit,
      utilisasi: r.total ? bulat(r.used / r.total * 100) : null,
      tren: r.trend,
      perkiraan_penuh: r.time_to_fill,
      risiko: RISK[r.risk] || r.risk
    }));
  },
  urut: (a, b) => ({
    Tinggi: 0,
    Sedang: 1,
    Rendah: 2
  }[a.risiko] ?? 3) - ({
    Tinggi: 0,
    Sedang: 1,
    Rendah: 2
  }[b.risiko] ?? 3) || (parseFloat(a.perkiraan_penuh) || 999) - (parseFloat(b.perkiraan_penuh) || 999)
}, {
  id: 'IT-AST',
  name: 'Inventaris & Siklus Hidup Aset',
  module: 'IT Infrastructure',
  menu: 'it',
  audience: 'Tim Aset & Audit',
  ringkas: 'Daftar aset per site · Garansi & lifecycle · Kondisi',
  jenis: 'posisi',
  periodeBawaan: 'Bulanan',
  source: 'Asset Registry',
  catatan: 'Status Garansi dihitung terhadap tanggal berkas dibuat. Nilai buku tidak dimuat: itu data finansial dan mengikuti hak akses keuangan.',
  columns: [{
    key: 'kode',
    label: 'Kode',
    width: 10
  }, {
    key: 'nama',
    label: 'Nama',
    width: 18
  }, {
    key: 'tipe',
    label: 'Tipe',
    width: 11
  }, {
    key: 'vendor',
    label: 'Vendor',
    width: 11
  }, {
    key: 'model',
    label: 'Model',
    width: 16
  }, {
    key: 'site',
    label: 'Site',
    width: 16
  }, {
    key: 'grup',
    label: 'Grup',
    width: 15
  }, {
    key: 'kondisi',
    label: 'Kondisi',
    width: 14
  }, {
    key: 'lifecycle',
    label: 'Lifecycle',
    width: 12
  }, {
    key: 'garansi_sd',
    label: 'Garansi s/d',
    type: 'date',
    width: 12
  }, {
    key: 'sisa_garansi',
    label: 'Sisa Garansi (hari)',
    type: 'number',
    fmt: 'int',
    width: 11
  }, {
    key: 'status_garansi',
    label: 'Status Garansi',
    width: 15
  }, {
    key: 'utilisasi',
    label: 'Utilisasi (%)',
    type: 'number',
    fmt: '1',
    width: 11
  }],
  async rows(ctx) {
    const assets = await _api.Assets.list(ctx.tenantId);
    const hari = keDate(iso(ctx.asOf));
    return bySite(assets, ctx.scope).map(a => {
      const g = keDate(a.warranty_end);
      const sisa = g ? Math.round((g - hari) / 86400000) : null;
      return {
        kode: a.code,
        nama: a.name,
        tipe: a.type,
        vendor: a.vendor || null,
        model: a.model || null,
        site: a.site,
        grup: a.group || null,
        kondisi: KONDISI[a.status] || a.status,
        lifecycle: a.lifecycle || null,
        garansi_sd: g ? iso(g) : null,
        sisa_garansi: sisa,
        status_garansi: sisa == null ? 'Tidak diketahui' : sisa < 0 ? 'Habis' : sisa <= 90 ? 'Segera habis' : 'Aktif',
        utilisasi: bulat(a.util)
      };
    });
  },
  urut: (a, b) => String(a.site).localeCompare(String(b.site)) || String(a.kode).localeCompare(String(b.kode))
}, {
  id: 'IT-BKP',
  name: 'Kepatuhan Backup & DR',
  module: 'IT Infrastructure',
  menu: 'it',
  audience: 'Tim Infrastruktur & Audit',
  ringkas: 'Tingkat keberhasilan per job · Job gagal & penyebab · Jadwal berikutnya',
  jenis: 'periode',
  periodeBawaan: 'Bulanan',
  source: 'Backup & DR',
  catatan: 'Job dengan Jumlah Jalan = 0 adalah temuan: jadwalnya tidak berjalan. Tingkat Keberhasilan dibiarkan kosong untuk job itu, bukan 0% atau 100%.',
  columns: [{
    key: 'kode_job',
    label: 'Kode Job',
    width: 10
  }, {
    key: 'job',
    label: 'Job',
    width: 22
  }, {
    key: 'aset',
    label: 'Aset',
    width: 10
  }, {
    key: 'site',
    label: 'Site',
    width: 15
  }, {
    key: 'tipe',
    label: 'Tipe',
    width: 9
  }, {
    key: 'jadwal',
    label: 'Jadwal',
    width: 14
  }, {
    key: 'jml_jalan',
    label: 'Jumlah Jalan',
    type: 'number',
    fmt: 'int',
    width: 10
  }, {
    key: 'berhasil',
    label: 'Berhasil',
    type: 'number',
    fmt: 'int',
    width: 9
  }, {
    key: 'gagal',
    label: 'Gagal',
    type: 'number',
    fmt: 'int',
    width: 8
  }, {
    key: 'tingkat_berhasil',
    label: 'Tingkat Keberhasilan (%)',
    type: 'number',
    fmt: '1',
    width: 13
  }, {
    key: 'terakhir_jalan',
    label: 'Terakhir Jalan',
    type: 'datetime',
    width: 16
  }, {
    key: 'hasil_terakhir',
    label: 'Hasil Terakhir',
    width: 12
  }, {
    key: 'penyebab_gagal',
    label: 'Penyebab Gagal Terakhir',
    width: 34
  }, {
    key: 'jadwal_berikutnya',
    label: 'Jadwal Berikutnya',
    type: 'datetime',
    width: 16
  }],
  async rows(ctx) {
    const [jobs, assets] = await Promise.all([_api.BackupJobs.list(ctx.tenantId), _api.Assets.list(ctx.tenantId)]);
    const versi = (0, _backupHistory.loadVersions)(ctx.tenantId);
    const siteOf = Object.fromEntries(assets.map(a => [a.code, a.site]));
    const HASIL = {
      success: 'Berhasil',
      failed: 'Gagal',
      running: 'Berjalan',
      warning: 'Peringatan'
    };
    return jobs.map(j => ({
      ...j,
      site: siteOf[j.asset] || null
    })).filter(j => !ctx.scope || ctx.scope === 'all' || j.site === ctx.scope).map(j => {
      const v = versi.filter(x => x.jobId === j.code && dalamRentang(x.ts, ctx));
      const ok = v.filter(x => x.status === 'success').length;
      const gagalTerakhir = versi.filter(x => x.jobId === j.code && x.status !== 'success').sort((a, b) => String(b.ts).localeCompare(String(a.ts)))[0];
      return {
        kode_job: j.code,
        job: j.name,
        aset: j.asset || null,
        site: j.site,
        tipe: j.type,
        jadwal: j.schedule,
        jml_jalan: v.length,
        berhasil: ok,
        gagal: v.length - ok,
        tingkat_berhasil: v.length ? bulat(ok / v.length * 100) : null,
        terakhir_jalan: waktuLokal(j.last_run) || null,
        hasil_terakhir: HASIL[j.status] || j.status,
        penyebab_gagal: j.status === 'failed' ? gagalTerakhir?.note || null : null,
        jadwal_berikutnya: waktuLokal(j.next_run) || null
      };
    });
  },
  // Tingkat terendah dulu; job yang tidak jalan sama sekali paling atas.
  urut: (a, b) => (a.tingkat_berhasil ?? -1) - (b.tingkat_berhasil ?? -1)
},
// ── Fleet & Vehicle ───────────────────────────────────────────────────────
{
  id: 'FL-TRIP',
  name: 'Perjalanan & Konsumsi BBM',
  module: 'Fleet & Vehicle',
  menu: 'fleet',
  audience: 'Tim Operasional Armada',
  ringkas: 'Budget vs realisasi BBM per trip · Efisiensi km/L dari nota',
  jenis: 'periode',
  periodeBawaan: 'Bulanan',
  source: 'Trip Management · Fleet Registry',
  catatan: 'Efisiensi hanya dihitung dari liter nota; liter perkiraan berasal dari konsumsi standar, jadi memakainya membuat angka ini membenarkan dirinya sendiri. Pengemudi adalah pengemudi pada trip itu, bukan pengemudi kendaraan saat ini. Jarak adalah jarak jalan (garis lurus peta × ' + _trips.FAKTOR_JARAK_JALAN + ').',
  columns: [{
    key: 'trip',
    label: 'Trip',
    width: 11
  }, {
    key: 'tanggal',
    label: 'Tanggal',
    type: 'date',
    width: 11
  }, {
    key: 'kendaraan',
    label: 'Kendaraan',
    width: 10
  }, {
    key: 'plat',
    label: 'Plat',
    width: 12
  }, {
    key: 'pengemudi',
    label: 'Pengemudi',
    width: 16
  }, {
    key: 'asal',
    label: 'Asal',
    width: 12
  }, {
    key: 'tujuan',
    label: 'Tujuan',
    width: 12
  }, {
    key: 'status',
    label: 'Status',
    width: 14
  }, {
    key: 'jarak_km',
    label: 'Jarak (km)',
    type: 'number',
    fmt: '1',
    width: 10
  }, {
    key: 'budget_bbm',
    label: 'Budget BBM (Rp)',
    type: 'number',
    fmt: 'idr',
    width: 13
  }, {
    key: 'bbm_liter',
    label: 'BBM (L)',
    type: 'number',
    fmt: '1',
    width: 9
  }, {
    key: 'sumber_liter',
    label: 'Sumber Liter',
    width: 11
  }, {
    key: 'realisasi_bbm',
    label: 'Realisasi BBM (Rp)',
    type: 'number',
    fmt: 'idr',
    width: 13
  }, {
    key: 'selisih_bbm',
    label: 'Selisih BBM (Rp)',
    type: 'number',
    fmt: 'idr',
    width: 13
  }, {
    key: 'efisiensi',
    label: 'Efisiensi (km/L)',
    type: 'number',
    fmt: '1',
    width: 11
  }, {
    key: 'total_budget',
    label: 'Total Budget (Rp)',
    type: 'number',
    fmt: 'idr',
    width: 13
  }, {
    key: 'total_realisasi',
    label: 'Total Realisasi (Rp)',
    type: 'number',
    fmt: 'idr',
    width: 14
  }],
  async rows(ctx) {
    // Sumber sama dengan Trip Management (lib/trips.js), bukan tabel trips
    // lama — supaya angka laporan bisa dicocokkan ke layar trip.
    const [vehicles] = await Promise.all([_api.Vehicles.list(ctx.tenantId)]);
    const byPlate = Object.fromEntries(vehicles.map(v => [v.plate, v]));
    const SUMBER = {
      nota: 'Nota',
      perkiraan: 'Perkiraan',
      sensor: 'Sensor'
    };
    return (0, _trips.loadTrips)(ctx.tenantId).filter(t => dalamRentang(t.depart, ctx)).filter(t => !ctx.scope || ctx.scope === 'all' || byPlate[t.plate]?.site === ctx.scope).map(t => {
      const v = byPlate[t.plate];
      const batal = t.status === 'cancelled';
      const real = batal ? 0 : (0, _trips.realisasiTotal)(t);
      const liter = !batal && Number(t.realisasi_liter) > 0 ? Number(t.realisasi_liter) : null;
      const jarak = t.dist_km > 0 ? bulat(t.dist_km * _trips.FAKTOR_JARAK_JALAN) : null;
      const budgetBbm = t.budget_items?.bbm ?? null;
      const realBbm = real > 0 ? Number(t.realisasi?.bbm) || 0 : null;
      const totalBudget = t.budget_items ? Object.values(t.budget_items).reduce((n, x) => n + (Number(x) || 0), 0) : Number(t.budget) || null;
      const dariNota = liter && t.liter_sumber !== 'perkiraan';
      return {
        trip: t.code,
        tanggal: tglLokal(t.depart),
        kendaraan: v?.code || t.vehicle || null,
        plat: t.plate,
        pengemudi: t.driver || null,
        asal: t.route_from,
        tujuan: t.route_to,
        status: _trips.TRIP_STATUS[t.status]?.label || t.status,
        jarak_km: jarak,
        budget_bbm: budgetBbm,
        bbm_liter: liter,
        sumber_liter: liter ? SUMBER[t.liter_sumber] || 'Nota' : null,
        realisasi_bbm: realBbm,
        selisih_bbm: realBbm != null && budgetBbm != null ? realBbm - budgetBbm : null,
        efisiensi: dariNota && jarak ? bulat(jarak / liter) : null,
        total_budget: totalBudget,
        total_realisasi: real > 0 ? real : null
      };
    });
  },
  urut: (a, b) => String(a.tanggal).localeCompare(String(b.tanggal)) || String(a.trip).localeCompare(String(b.trip))
}, {
  id: 'FL-REG',
  name: 'Kondisi & Pemeliharaan Kendaraan',
  module: 'Fleet & Vehicle',
  menu: 'fleet',
  audience: 'Tim Pemeliharaan',
  ringkas: 'Status kendaraan · Servis terakhir & berikutnya · Lewat jadwal',
  jenis: 'posisi',
  periodeBawaan: 'Bulanan',
  source: 'Fleet Registry · Maintenance Window',
  catatan: 'Servis Berikutnya diambil dari jadwal Maintenance Window terdekat yang belum lewat; bila tidak ada, dipakai proyeksi 90 hari dari servis terakhir. Kolom Dasar Servis Berikutnya menyebut mana yang dipakai.',
  columns: [{
    key: 'kode',
    label: 'Kode',
    width: 9
  }, {
    key: 'plat',
    label: 'Plat',
    width: 12
  }, {
    key: 'tipe',
    label: 'Tipe',
    width: 13
  }, {
    key: 'merek',
    label: 'Merek',
    width: 11
  }, {
    key: 'model',
    label: 'Model',
    width: 13
  }, {
    key: 'tahun',
    label: 'Tahun',
    type: 'number',
    width: 7
  }, {
    key: 'lokasi',
    label: 'Lokasi',
    width: 15
  }, {
    key: 'pengemudi',
    label: 'Pengemudi',
    width: 16
  }, {
    key: 'status',
    label: 'Status',
    width: 12
  }, {
    key: 'odometer',
    label: 'Odometer (km)',
    type: 'number',
    fmt: 'idr',
    width: 12
  }, {
    key: 'servis_terakhir',
    label: 'Servis Terakhir',
    type: 'date',
    width: 12
  }, {
    key: 'servis_berikutnya',
    label: 'Servis Berikutnya',
    type: 'date',
    width: 12
  }, {
    key: 'dasar_servis',
    label: 'Dasar Servis Berikutnya',
    width: 18
  }, {
    key: 'lewat_jadwal',
    label: 'Lewat Jadwal',
    width: 9
  }, {
    key: 'maintenance_sd',
    label: 'Maintenance s/d',
    type: 'date',
    width: 12
  }],
  async rows(ctx) {
    const [vehicles, windows] = await Promise.all([_api.Vehicles.list(ctx.tenantId), _api.Maintenance.list(ctx.tenantId).catch(() => [])]);
    const hariIni = iso(ctx.asOf);
    return bySite(vehicles, ctx.scope).map(v => {
      // Logika yang sama dengan kolom Servis Berikutnya di Fleet Registry.
      const jadwal = (windows || []).filter(m => m.target_code === v.code && m.from_ts && String(m.from_ts).slice(0, 10) >= hariIni).map(m => String(m.from_ts).slice(0, 10)).sort()[0];
      const servis = jadwal || v.next_service || null;
      const status = v.admin_status || 'Aktif';
      const mtSd = status === 'Maintenance' ? v.maintenance_end || null : null;
      const lewat = servis && servis < hariIni || mtSd && mtSd < hariIni;
      return {
        kode: v.code,
        plat: v.plate,
        tipe: v.body_type || v.type,
        merek: v.brand || null,
        model: v.model || null,
        tahun: v.purchase_year || null,
        lokasi: v.site || null,
        pengemudi: v.driver || null,
        status,
        odometer: v.mileage ?? null,
        servis_terakhir: v.last_service || null,
        servis_berikutnya: servis,
        dasar_servis: jadwal ? 'Jadwal Maintenance' : servis ? 'Proyeksi 90 hari' : null,
        lewat_jadwal: lewat ? 'Ya' : 'Tidak',
        maintenance_sd: mtSd
      };
    });
  },
  urut: (a, b) => (a.lewat_jadwal === 'Ya' ? 0 : 1) - (b.lewat_jadwal === 'Ya' ? 0 : 1) || String(a.servis_berikutnya || '9').localeCompare(String(b.servis_berikutnya || '9'))
},
// ── Platform ──────────────────────────────────────────────────────────────
{
  id: 'PF-TKT',
  name: 'Tiket & Penanganan Insiden',
  module: 'Platform',
  menu: 'ticketing',
  audience: 'Service Desk & Manajemen',
  ringkas: 'Tiket per prioritas · Durasi penyelesaian · Pelanggaran SLA',
  jenis: 'periode',
  periodeBawaan: 'Bulanan',
  source: 'Ticketing',
  catatan: 'Tiket dari modul yang tidak bisa diakses pembuat laporan tidak dimuat. Durasi Penyelesaian dihitung dari Dibuat sampai Diselesaikan dan dibiarkan kosong untuk tiket yang belum selesai.',
  columns: [{
    key: 'tiket',
    label: 'Tiket',
    width: 10
  }, {
    key: 'jenis',
    label: 'Jenis',
    width: 10
  }, {
    key: 'asal',
    label: 'Asal',
    width: 14
  }, {
    key: 'prioritas',
    label: 'Prioritas',
    width: 8
  }, {
    key: 'status',
    label: 'Status',
    width: 14
  }, {
    key: 'judul',
    label: 'Judul',
    width: 30
  }, {
    key: 'modul',
    label: 'Modul',
    width: 9
  }, {
    key: 'aset',
    label: 'Aset',
    width: 13
  }, {
    key: 'site',
    label: 'Site',
    width: 15
  }, {
    key: 'tim',
    label: 'Tim',
    width: 15
  }, {
    key: 'assignee',
    label: 'Assignee',
    width: 15
  }, {
    key: 'dibuat',
    label: 'Dibuat',
    type: 'datetime',
    width: 16
  }, {
    key: 'diselesaikan',
    label: 'Diselesaikan',
    type: 'datetime',
    width: 16
  }, {
    key: 'durasi_jam',
    label: 'Durasi Penyelesaian (jam)',
    type: 'number',
    fmt: '1',
    width: 13
  }, {
    key: 'target_sla_jam',
    label: 'Target SLA (jam)',
    type: 'number',
    width: 10
  }, {
    key: 'melewati_sla',
    label: 'Melewati SLA',
    width: 9
  }],
  async rows(ctx) {
    const rows = await _api.Tickets.list(ctx.tenantId);
    const JENIS = {
      Corrective: 'Korektif',
      Preventive: 'Preventif',
      Inspection: 'Inspeksi',
      Calibration: 'Kalibrasi'
    };
    const ASAL = {
      alert: 'Alert',
      manual: 'Manual',
      'maintenance-plan': 'Rencana pemeliharaan'
    };
    return bySite(rows, ctx.scope).filter(t => bolehMenu(ctx.allowed, MENU_TIKET[t.module])).filter(t => dalamRentang(t.created_at, ctx)).map(t => {
      const selesai = t.resolved_at || t.closed_at || null;
      const dur = selesai ? (keDate(selesai) - keDate(t.created_at)) / 3600000 : null;
      const slaMin = _ticketing.SLA_RESOLUTION_MIN[t.priority];
      return {
        tiket: t.code,
        jenis: JENIS[t.wo_type] || t.wo_type || null,
        asal: ASAL[t.source] || t.source || null,
        prioritas: t.priority,
        status: t.status,
        judul: t.title,
        modul: t.module,
        aset: t.asset || null,
        site: t.site || null,
        tim: t.team || null,
        assignee: t.assignee || null,
        dibuat: waktuLokal(t.created_at),
        diselesaikan: selesai ? waktuLokal(selesai) : null,
        durasi_jam: dur == null ? null : bulat(dur),
        target_sla_jam: slaMin ? slaMin / 60 : null,
        melewati_sla: t.sla_breach ? 'Ya' : 'Tidak'
      };
    });
  },
  urut: (a, b) => String(a.prioritas).localeCompare(String(b.prioritas)) || String(a.dibuat).localeCompare(String(b.dibuat))
}, {
  id: 'PF-AUD',
  name: 'Jejak Audit',
  module: 'Platform',
  menu: 'audit',
  audience: 'Audit & Compliance',
  ringkas: 'Aktivitas pengguna & sistem · Perubahan konfigurasi',
  jenis: 'periode',
  periodeBawaan: 'Bulanan',
  lingkup: false,
  maxHari: 93,
  source: 'Audit Log',
  catatan: 'Aktivitas laporan itu sendiri (report.generate, report.download) ikut tercatat dan ikut muncul di laporan berikutnya.',
  columns: [{
    key: 'waktu',
    label: 'Waktu',
    type: 'datetime',
    width: 16
  }, {
    key: 'pengguna',
    label: 'Pengguna',
    width: 16
  }, {
    key: 'aksi',
    label: 'Aksi',
    width: 16
  }, {
    key: 'objek',
    label: 'Objek',
    width: 12
  }, {
    key: 'detail',
    label: 'Detail',
    width: 50
  }],
  async rows(ctx) {
    const rows = await _api.AuditLogs.list(ctx.tenantId);
    return rows.filter(a => dalamRentang(a.ts, ctx)).map(a => ({
      waktu: waktuLokal(a.ts),
      pengguna: a.actor_user,
      aksi: a.action,
      objek: a.object_id,
      detail: a.detail
    }));
  },
  urut: (a, b) => String(a.waktu).localeCompare(String(b.waktu))
},
// ── Usulan & ditunda ─────────────────────────────────────────────────────
{
  id: 'FL-CC',
  aktif: false,
  alasanTunda: 'Usulan Fase 2, urutan pertama — bukti kepatuhan rantai dingin ke pelanggan.',
  name: 'Suhu & Excursion Cold-Chain',
  module: 'Fleet & Vehicle',
  menu: 'fleet',
  audience: 'QA Rantai Dingin & Operasional Armada',
  ringkas: 'Excursion per kompartemen · Durasi & suhu puncak · Tindak lanjut',
  jenis: 'periode',
  periodeBawaan: 'Mingguan',
  source: 'Cold-Chain · Fleet Registry · Ticketing',
  catatan: 'Status excursion mengikuti data suhu, bukan tombol Tindak. Penyebab tidak dimuat karena belum punya sumber data yang dapat dipercaya.',
  columns: [{
    key: 'kendaraan',
    label: 'Kendaraan',
    width: 10
  }, {
    key: 'plat',
    label: 'Plat',
    width: 12
  }, {
    key: 'kompartemen',
    label: 'Kompartemen',
    width: 22
  }, {
    key: 'zona',
    label: 'Zona',
    width: 9
  }, {
    key: 'batas',
    label: 'Batas (°C)',
    type: 'number',
    fmt: '1',
    width: 9
  }, {
    key: 'mulai',
    label: 'Mulai',
    type: 'datetime',
    width: 16
  }, {
    key: 'selesai',
    label: 'Selesai',
    type: 'datetime',
    width: 16
  }, {
    key: 'durasi',
    label: 'Durasi (menit)',
    type: 'number',
    fmt: 'int',
    width: 10
  }, {
    key: 'puncak',
    label: 'Suhu Puncak (°C)',
    type: 'number',
    fmt: '1',
    width: 11
  }, {
    key: 'melebihi_toleransi',
    label: 'Melebihi Toleransi',
    width: 11
  }, {
    key: 'status',
    label: 'Status',
    width: 12
  }, {
    key: 'tiket',
    label: 'Tiket',
    width: 10
  }],
  async rows(ctx) {
    const vehicles = await _api.Vehicles.list(ctx.tenantId);
    const byCode = Object.fromEntries(vehicles.map(v => [v.code, v]));
    const cmp = Object.fromEntries((0, _coldchain.loadCompartments)(ctx.tenantId).map(c => [c.code, c]));
    const ZONA = {
      frozen: 'Frozen',
      chiller: 'Chiller',
      ambient: 'Ambient'
    };
    return (0, _coldchain.loadExcursions)(ctx.tenantId).filter(x => dalamRentang(x.start, ctx)).filter(x => !ctx.scope || ctx.scope === 'all' || byCode[x.vehicle]?.site === ctx.scope).map(x => {
      const c = cmp[x.compartment] || {};
      const durasi = Math.round(((keDate(x.end) || ctx.asOf) - keDate(x.start)) / 60000);
      return {
        kendaraan: x.vehicle,
        plat: byCode[x.vehicle]?.plate || null,
        kompartemen: c.name || x.compartment,
        zona: ZONA[c.zone] || c.zone || null,
        batas: x.limit,
        mulai: waktuLokal(x.start),
        selesai: x.end ? waktuLokal(x.end) : null,
        durasi,
        puncak: x.peak,
        melebihi_toleransi: durasi > (c.tolerance_min ?? 15) ? 'Ya' : 'Tidak',
        status: x.status === 'open' ? 'Berlangsung' : 'Selesai',
        tiket: x.ticket || null
      };
    });
  },
  urut: (a, b) => String(a.mulai).localeCompare(String(b.mulai))
}, {
  id: 'IT-EXEC',
  aktif: false,
  alasanTunda: 'Ditunda — membaca 5 tabel sekaligus dan hampir seluruh nilainya turunan. Bentuk yang cocok adalah PDF satu halaman (Fase 2).',
  name: 'Ringkasan Eksekutif IT',
  module: 'IT Infrastructure',
  menu: 'it',
  audience: 'Manajemen & CIO',
  ringkas: 'Availability & SLA · Insiden · Kapasitas berisiko',
  jenis: 'posisi',
  periodeBawaan: 'Bulanan',
  source: 'Asset Registry · Kontrak SLA · Tiket · Kapasitas',
  catatan: '',
  columns: [{
    key: 'kpi',
    label: 'KPI',
    width: 34
  }, {
    key: 'nilai',
    label: 'Nilai'
  }, {
    key: 'target',
    label: 'Target'
  }, {
    key: 'status',
    label: 'Status'
  }, {
    key: 'sumber',
    label: 'Sumber Data',
    width: 26
  }],
  async rows(ctx) {
    const asOf = (0, _periode.asOfPeriod)((0, _periode.getPeriode)());
    const [assets, slas, events, tickets, cap] = await Promise.all([_api.Assets.list(ctx.tenantId), _api.SlaContracts.list(ctx.tenantId), (0, _downtime.loadSlaInputs)(ctx.tenantId, asOf), _api.Tickets.list(ctx.tenantId), _api.CapacityRes.list(ctx.tenantId)]);
    const aset = bySite(assets, ctx.scope);
    const down = aset.filter(a => a.status === 'down').length;
    const sla = slas.map(c => (0, _finance.withSlaFacts)(c, events.events, asOf, events.windows));
    // Sama dengan "SLA Keseluruhan" di Dashboard Operasional: rata-rata
    // availability hasil hitung, dibobot jam terjadwal, terhadap target kontrak.
    const overall = (0, _finance.slaOverall)(sla);
    const avail = overall?.availability ?? null;
    const tgt = overall?.target ?? null;
    const breach = sla.filter(c => (0, _finance.slaRisk)(c, asOf) !== 'ok').length;
    const risiko = cap.filter(c => c.risk !== 'ok').length;
    return [{
      kpi: 'Availability rata-rata kontrak SLA',
      nilai: avail == null ? null : `${bulat(avail)}%`,
      target: tgt == null ? null : `${bulat(tgt)}%`,
      status: avail == null ? 'Data belum cukup' : avail >= tgt ? 'Tercapai' : 'Di bawah target',
      sumber: 'Kontrak SLA + alert & event downtime'
    }, {
      kpi: 'Kontrak SLA bermasalah',
      nilai: `${breach} dari ${sla.length}`,
      target: '0',
      status: breach ? 'Perlu tindakan' : 'Aman',
      sumber: 'Dashboard Finansial'
    }, {
      kpi: 'Perangkat mati saat laporan dibuat',
      nilai: String(down),
      target: '0',
      status: down ? 'Perlu tindakan' : 'Aman',
      sumber: 'Asset Registry'
    }, {
      kpi: 'Tiket IT',
      nilai: String(tickets.filter(t => t.module === 'IT').length),
      target: null,
      status: 'Informasi',
      sumber: 'Ticketing'
    }, {
      kpi: 'Resource kapasitas berisiko',
      nilai: String(risiko),
      target: '0',
      status: risiko ? 'Perlu perencanaan' : 'Aman',
      sumber: 'Capacity Planning'
    }];
  }
}, {
  id: 'IT-SLA',
  aktif: false,
  alasanTunda: 'Ditunda — menunggu penetapan hak akses data finansial.',
  name: 'Kepatuhan SLA & Eksposur Penalti',
  module: 'IT Infrastructure',
  menu: 'it',
  audience: 'Manajemen & Finance',
  ringkas: 'Realisasi vs target · Proyeksi · Eksposur penalti',
  jenis: 'posisi',
  periodeBawaan: 'Bulanan',
  source: 'Kontrak SLA · alert & event downtime · Maintenance Window (dihitung, bukan input)',
  catatan: 'FR-IT-014: periode yang masuk dan yang dikecualikan dicantumkan per kontrak.',
  columns: [{
    key: 'layanan',
    label: 'Layanan',
    width: 22
  }, {
    key: 'aset',
    label: 'Aset'
  }, {
    key: 'periode',
    label: 'Periode Masuk',
    width: 18
  }, {
    key: 'jam_dikecualikan',
    label: 'Jam Dikecualikan',
    type: 'number',
    fmt: '1'
  }, {
    key: 'dikecualikan',
    label: 'Periode Dikecualikan',
    width: 40
  }, {
    key: 'target',
    label: 'Target (%)',
    type: 'number',
    fmt: '1'
  }, {
    key: 'aktual',
    label: 'Realisasi (%)',
    type: 'number',
    fmt: '1'
  }, {
    key: 'proyeksi',
    label: 'Proyeksi Akhir Periode (%)',
    type: 'number',
    fmt: '1'
  }, {
    key: 'penalti',
    label: 'Eksposur Penalti'
  }, {
    key: 'risiko',
    label: 'Risiko'
  }, {
    key: 'kelengkapan',
    label: 'Kelengkapan Data (%)',
    type: 'number',
    fmt: '1'
  }, {
    key: 'siap',
    label: 'Siap Dihitung'
  }],
  async rows(ctx) {
    const asOf = (0, _periode.asOfPeriod)((0, _periode.getPeriode)());
    const [slas, inputs] = await Promise.all([_api.SlaContracts.list(ctx.tenantId), (0, _downtime.loadSlaInputs)(ctx.tenantId, asOf)]);
    // Kunci mengikuti nilai slaRisk(): ok / med / high.
    const RISK = {
      ok: 'Aman',
      med: 'Sedang',
      high: 'Tinggi'
    };
    const jam = iso => new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
    const daftarKecuali = c => {
      if (c.excluded_source === 'window') return c.excluded_periods.map(p => `${p.code} ${p.name} (${jam(p.from)}–${jam(p.to)}, ${bulat(p.hours)} jam)`).join('; ');
      if (c.excluded_source === 'legacy') return 'Angka jam lama — tanpa rincian periode';
      return c.period_start ? 'Tidak ada' : null;
    };
    return slas.map(raw => {
      const c = (0, _finance.withSlaFacts)(raw, inputs.events, asOf, inputs.windows);
      return {
        layanan: c.service || c.name || c.code,
        aset: c.scope_ref || null,
        periode: c.period_start && c.period_end ? `${c.period_start} s.d. ${c.period_end}` : null,
        jam_dikecualikan: c.excluded_hours == null ? null : bulat(c.excluded_hours),
        dikecualikan: daftarKecuali(c),
        target: bulat(c.target_pct),
        aktual: bulat((0, _finance.slaAvailability)(c)),
        proyeksi: bulat((0, _finance.slaProjected)(c, asOf)),
        penalti: (0, _finance.idr)((0, _finance.slaPenalty)(c, asOf)),
        risiko: RISK[(0, _finance.slaRisk)(c, asOf)] || null,
        kelengkapan: bulat(c.data_completeness_pct),
        siap: c.scope_ref && c.period_start && c.period_end && c.target_pct ? 'Ya' : 'Belum'
      };
    });
  }
}].map(t => ({
  lingkup: true,
  maxHari: MAX_HARI,
  formats: FORMATS,
  ...t
}));
const templateById = id => TEMPLATES.find(t => t.id === id) || null;

/** Laporan yang bisa dibuat sekarang. Yang ditunda tetap di katalog. */
exports.templateById = templateById;
const TEMPLATES_AKTIF = exports.TEMPLATES_AKTIF = TEMPLATES.filter(t => t.aktif !== false);
const TEMPLATES_TUNDA = exports.TEMPLATES_TUNDA = TEMPLATES.filter(t => t.aktif === false);

/** Laporan aktif yang lolos lisensi tenant dan akses pengguna (PRD 3). */
const templatesUntuk = allowed => TEMPLATES_AKTIF.filter(t => bolehMenu(allowed, t.menu));
/** Modul yang punya minimal satu laporan untuk pengguna ini. */
exports.templatesUntuk = templatesUntuk;
const modulUntuk = allowed => REPORT_MODULES.filter(m => templatesUntuk(allowed).some(t => t.module === m));
exports.modulUntuk = modulUntuk;
const bolehTemplate = (allowed, t) => !!t && bolehMenu(allowed, t.menu);

// ── Pembuatan berkas ────────────────────────────────────────────────────────
// Di produk, langkah ini berjalan di worker server (PRD 10). Di prototype ia
// berjalan di browser, tetapi hasilnya tetap DISIMPAN sebagai snapshot dan
// unduhan selanjutnya memakai snapshot itu — bukan dihitung ulang.

/** Ambil & urutkan baris. Melempar Error berpesan manusia bila melewati batas. */
exports.bolehTemplate = bolehTemplate;
async function ambilBaris(t, ctx) {
  const rows = await t.rows(ctx);
  if (rows.length > MAX_BARIS) {
    throw new Error(`Data melebihi ${MAX_BARIS.toLocaleString('id-ID')} baris (${rows.length.toLocaleString('id-ID')} baris). Persempit lingkup atau rentang tanggal.`);
  }
  return t.urut ? [...rows].sort(t.urut) : rows;
}
const slug = s => String(s || '').trim().replace(/\s+/g, '-').replace(/[^A-Za-z0-9_-]/g, '');

/** RPT-0142_IT-NET_Jakarta-Pusat_2026-10-20_2026-10-26.xlsx (PRD 9.1) */
function namaBerkas(r) {
  const lingkup = r.scope === 'all' || !r.scope ? 'Semua-site' : slug(r.scope);
  const periode = r.period_kind === 'position' ? `posisi-${tglLokal(r.as_of)}` : `${r.period_from}_${r.period_to}`;
  const bagian = [r.code, r.template, ...(templateById(r.template)?.lingkup === false ? [] : [lingkup]), periode];
  return `${bagian.join('_')}.${String(r.format).toLowerCase()}`;
}

/** Baris sheet Info (PRD 9.2). */
function infoBerkas(t, r, {
  tenantName,
  label
}) {
  return [['Laporan', `${t.name} (${t.id})`], ['Nomor', r.code], ['Perusahaan', tenantName || ''], ['Lingkup', t.lingkup === false ? 'Tidak berlaku' : r.scope === 'all' ? 'Semua site' : r.scope], ['Periode', label], ['Zona waktu', 'WIB (UTC+7)'], ['Dibuat', waktuLokal(r.generated_at || new Date())], ['Dibuat oleh', r.source === 'schedule' ? `Jadwal ${r.schedule_code}` : r.created_by || ''], ['Jumlah baris', String(r.row_count ?? 0)], ['Sumber data', t.source], ['Catatan', t.catatan || ''], ['Versi template', `${t.id} v${r.template_version || VERSI_TEMPLATE}`]].map(([f, v]) => ({
    f,
    v
  }));
}

// CSV untuk mesin (PRD 9.3): BOM, header di baris pertama, tanpa baris
// catatan, angka titik desimal tanpa pemisah ribuan, tanggal ISO.
function csvDari(columns, rows) {
  const esc = v => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = columns.map(c => esc(c.label)).join(',');
  const body = rows.map(r => columns.map(c => esc(r[c.key])).join(','));
  return '﻿' + [head, ...body].join('\r\n') + '\r\n';
}

/** Bangun berkas dari snapshot baris → Blob. */
function tulisBerkas(t, r, rows, meta) {
  if (String(r.format).toUpperCase() === 'CSV') {
    return new Blob([csvDari(t.columns, rows)], {
      type: 'text/csv;charset=utf-8'
    });
  }
  const data = rows.length ? rows : [{
    [t.columns[0].key]: 'Tidak ada data untuk parameter ini.'
  }];
  const bytes = (0, _xlsx.buildWorkbook)([{
    sheetName: 'Data',
    columns: t.columns,
    rows: data
  }, {
    sheetName: 'Info',
    columns: [{
      key: 'f',
      label: 'Field',
      width: 18
    }, {
      key: 'v',
      label: 'Isi',
      width: 90
    }],
    rows: infoBerkas(t, r, meta),
    filter: false,
    labelCol: true
  }]);
  return new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
}
function unduhBlob(blob, nama) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
});
