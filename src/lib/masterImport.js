esp.define("lib/masterImport.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.defFor = exports.IMPORT_DEFS = void 0;
exports.parseCSV = parseCSV;
exports.rejectedCSV = rejectedCSV;
exports.templateRows = templateRows;
exports.validateRows = validateRows;
// ============================================================================
// Import master data — satu mesin untuk semua layar master.
//
// Sebelumnya tiap layar yang butuh import menulis parser dan validasinya
// sendiri (Asset Registry, SSL Certificates, ESTHINK Data Sources), sehingga
// aturan template, penanganan baris tertolak, dan idempotensi berbeda-beda.
// Di sini semuanya disatukan: layar cukup mendaftarkan DEFINISI KOLOM, sisanya
// (template, parsing, validasi, pratinjau, ringkasan) memakai komponen yang sama.
//
// Aturan yang berlaku untuk seluruh entitas:
//   • Setiap entitas punya KUNCI unik. Baris dengan kunci yang sudah ada
//     memperbarui data lama, bukan membuat duplikat.
//   • Baris yang gagal validasi ditolak satuan — sisanya tetap masuk.
//   • Baris tertolak dapat diunduh kembali beserta alasannya.
// ============================================================================

/** Parser CSV sederhana: mendukung field berkutip dan koma di dalam kutip. */
function parseCSV(text) {
  const rows = [];
  let field = '',
    row = [],
    inQuote = false;
  const src = String(text || '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuote) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuote = false;
      } else field += c;
    } else if (c === '"') inQuote = true;else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}
const req = msg => v => String(v ?? '').trim() ? null : msg;
const digits = (n, msg) => v => !String(v ?? '').trim() || new RegExp(`^\\d{${n}}$`).test(String(v).trim()) ? null : msg;
const oneOf = (list, msg) => v => {
  const s = String(v ?? '').trim();
  return !s || list.includes(s) ? null : `${msg}: ${list.join(', ')}`;
};
const isDate = msg => v => !String(v ?? '').trim() || /^\d{4}-\d{2}-\d{2}$/.test(String(v).trim()) ? null : msg;
const isNum = msg => v => !String(v ?? '').trim() || !Number.isNaN(Number(v)) ? null : msg;

// ── Definisi per entitas ──────────────────────────────────────────────────
// `key` = kolom penentu identitas (dipakai untuk memperbarui, bukan menduplikasi).
const IMPORT_DEFS = exports.IMPORT_DEFS = {
  vehicle: {
    entity: 'Kendaraan',
    screen: 'Fleet Registry',
    key: 'plate',
    columns: [{
      k: 'plate',
      req: true,
      ex: 'B 1234 XYZ',
      hint: 'No. plat — kunci identitas, wajib unik',
      v: req('No. plat wajib diisi')
    }, {
      k: 'imei',
      ex: '860123045678901',
      hint: 'IMEI GPS tracker, 15 digit; kosongkan bila belum terpasang',
      v: digits(15, 'IMEI harus 15 digit angka')
    }, {
      k: 'type',
      req: true,
      ex: 'Vehicle',
      hint: 'Vehicle | Reefer Unit | Cargo Compartment',
      v: oneOf(['Vehicle', 'Reefer Unit', 'Cargo Compartment'], 'Tipe harus salah satu')
    }, {
      k: 'brand',
      ex: 'Hino',
      hint: 'Merek kendaraan'
    }, {
      k: 'model',
      ex: 'Ranger',
      hint: 'Model kendaraan'
    },
    // Pengemudi, status bergerak/idle/offline, BBM, odometer berjalan, dan
    // status mesin TIDAK diimpor: pengemudi dari Trip Management, sisanya
    // telemetri Traccar. File export boleh memuatnya sebagai potret, tetapi
    // kolom-kolom itu diabaikan saat diimpor ulang.
    {
      k: 'site',
      ex: 'Jakarta Pusat',
      hint: 'Harus sudah terdaftar di Sites'
    }, {
      k: 'admin_status',
      ex: 'active',
      hint: 'active | maintenance | out_of_service | retired — kosongkan untuk active',
      v: x => !x || ['active', 'maintenance', 'out_of_service', 'retired'].includes(x) ? null : 'Status administratif tidak dikenal'
    }, {
      k: 'admin_reason',
      ex: '',
      hint: 'Wajib diisi bila status administratif selain active'
    }, {
      k: 'odometer_initial',
      ex: '142300',
      hint: 'Odometer saat pendaftaran (km), opsional. Tidak menimpa data Traccar',
      v: x => x === '' || x == null || !Number.isNaN(Number(x)) ? null : 'Odometer harus angka'
    }]
  },
  site: {
    entity: 'Site',
    screen: 'Sites',
    key: 'code',
    columns: [{
      k: 'code',
      req: true,
      ex: 'SBY-01',
      hint: 'Kode site — kunci identitas, wajib unik',
      v: req('Kode site wajib diisi')
    }, {
      k: 'name',
      req: true,
      ex: 'Kantor Cabang Surabaya',
      hint: 'Nama site',
      v: req('Nama site wajib diisi')
    }, {
      k: 'address',
      ex: 'Jl. Basuki Rahmat 12',
      hint: 'Alamat lengkap'
    }, {
      k: 'city',
      ex: 'Surabaya',
      hint: 'Kota'
    }, {
      k: 'province',
      ex: 'Jawa Timur',
      hint: 'Provinsi'
    }, {
      k: 'country',
      ex: 'Indonesia',
      hint: 'Negara'
    }, {
      k: 'tz',
      ex: 'WIB (UTC+7)',
      hint: 'Zona waktu'
    }, {
      k: 'lat',
      ex: '-7.2575',
      hint: 'Lintang (desimal)',
      v: isNum('Lintang harus angka')
    }, {
      k: 'lon',
      ex: '112.7521',
      hint: 'Bujur (desimal)',
      v: isNum('Bujur harus angka')
    }]
  },
  driver: {
    entity: 'Pengemudi',
    screen: 'Driver Master',
    key: 'sim_no',
    columns: [{
      k: 'sim_no',
      req: true,
      ex: '3175012345670001',
      hint: 'Nomor SIM — kunci identitas, wajib unik',
      v: req('Nomor SIM wajib diisi')
    }, {
      k: 'name',
      req: true,
      ex: 'Budi Santoso',
      hint: 'Nama lengkap pengemudi',
      v: req('Nama wajib diisi')
    }, {
      k: 'sim_type',
      ex: 'B1 Umum',
      hint: 'A | B1 | B1 Umum | B2 | B2 Umum'
    }, {
      k: 'sim_expiry',
      ex: '2027-05-14',
      hint: 'Masa berlaku SIM (YYYY-MM-DD)',
      v: isDate('Format tanggal harus YYYY-MM-DD')
    }, {
      k: 'phone',
      ex: '081234567890',
      hint: 'Nomor telepon'
    }, {
      k: 'join_date',
      ex: '2022-03-01',
      hint: 'Tanggal bergabung (YYYY-MM-DD)',
      v: isDate('Format tanggal harus YYYY-MM-DD')
    }, {
      k: 'employment',
      ex: 'Tetap',
      hint: 'Tetap | Kontrak | Harian',
      v: oneOf(['Tetap', 'Kontrak', 'Harian'], 'Status kerja harus salah satu')
    }, {
      k: 'master_status',
      ex: 'Aktif',
      hint: 'Aktif | Nonaktif',
      v: oneOf(['Aktif', 'Nonaktif'], 'Status harus salah satu')
    }]
  },
  machine: {
    entity: 'Mesin',
    screen: 'Machine Registry (Manufacturing)',
    key: 'code',
    columns: [{
      k: 'code',
      req: true,
      ex: 'MC-EXTR-01',
      hint: 'Kode mesin — kunci identitas',
      v: req('Kode mesin wajib diisi')
    }, {
      k: 'name',
      req: true,
      ex: 'Extruder 90mm',
      hint: 'Nama mesin',
      v: req('Nama mesin wajib diisi')
    }, {
      k: 'cap',
      ex: '420 kg/j',
      hint: 'Kapasitas produksi'
    }, {
      k: 'cycle',
      ex: '12,4 s',
      hint: 'Waktu siklus'
    }, {
      k: 'crit',
      ex: 'Tinggi',
      hint: 'Tinggi | Sedang | Rendah',
      v: oneOf(['Tinggi', 'Sedang', 'Rendah'], 'Kritikalitas harus salah satu')
    }, {
      k: 'maint',
      ex: 'CBM',
      hint: 'Strategi maintenance: PM | CBM | RTF'
    }, {
      k: 'conn',
      ex: 'OPC-UA',
      hint: 'Protokol konektor'
    }]
  },
  hcasset: {
    entity: 'Alat Medis',
    screen: 'Healthcare Asset Registry',
    key: 'code',
    columns: [{
      k: 'code',
      req: true,
      ex: 'HC-VENT-01',
      hint: 'Kode alat — kunci identitas',
      v: req('Kode alat wajib diisi')
    }, {
      k: 'name',
      req: true,
      ex: 'Ventilator',
      hint: 'Nama alat',
      v: req('Nama alat wajib diisi')
    }, {
      k: 'cls',
      ex: 'Life-support',
      hint: 'Kelas alat'
    }, {
      k: 'ward',
      ex: 'ICU',
      hint: 'Ward/ruang penempatan'
    }, {
      k: 'vendor',
      ex: 'Dräger',
      hint: 'Vendor'
    }, {
      k: 'acq',
      ex: '2022',
      hint: 'Tahun akuisisi'
    }, {
      k: 'proto',
      ex: 'MQTT',
      hint: 'Protokol integrasi'
    }]
  },
  outlet: {
    entity: 'Outlet',
    screen: 'ESTHINK — Outlets & Domain Pack',
    key: 'code',
    columns: [{
      k: 'code',
      req: true,
      ex: 'KG-FLG',
      hint: 'Kode outlet — kunci identitas',
      v: req('Kode outlet wajib diisi')
    }, {
      k: 'name',
      req: true,
      ex: 'Kelapa Gading Flagship',
      hint: 'Nama outlet',
      v: req('Nama outlet wajib diisi')
    }, {
      k: 'format',
      ex: 'flagship',
      hint: 'Format outlet sesuai Domain Pack'
    }, {
      k: 'city',
      ex: 'Jakarta Utara',
      hint: 'Kota'
    }, {
      k: 'province',
      ex: 'DKI Jakarta',
      hint: 'Provinsi'
    }, {
      k: 'hours',
      ex: '10:00–22:00',
      hint: 'Jam operasional'
    }, {
      k: 'capacity',
      ex: '420',
      hint: 'Kapasitas pengunjung',
      v: isNum('Kapasitas harus angka')
    }]
  }
};
const defFor = id => IMPORT_DEFS[id] || null;

/** Baris template: header + satu contoh isi. */
exports.defFor = defFor;
function templateRows(def) {
  return [def.columns.map(c => c.k), def.columns.map(c => c.ex ?? '')];
}

/**
 * Validasi hasil parse terhadap definisi.
 * Mengembalikan { header, valid, rejected, dupInFile } — `rejected` memuat
 * nomor baris asli supaya pengguna bisa memperbaiki di berkas sumbernya.
 */
function validateRows(def, parsed, existingKeys = []) {
  if (!parsed.length) return {
    header: [],
    valid: [],
    rejected: [],
    dupInFile: 0,
    unknownCols: []
  };
  const header = parsed[0].map(h => String(h).trim());
  const known = def.columns.map(c => c.k);
  const unknownCols = header.filter(h => h && !known.includes(h));
  const missingReq = def.columns.filter(c => c.req && !header.includes(c.k)).map(c => c.k);
  const valid = [],
    rejected = [];
  const seen = new Set();
  const existing = new Set(existingKeys.map(k => String(k).trim().toLowerCase()));
  let dupInFile = 0;
  parsed.slice(1).forEach((cells, idx) => {
    const lineNo = idx + 2; // +1 header, +1 basis 1
    const obj = {};
    header.forEach((h, i) => {
      if (known.includes(h)) obj[h] = String(cells[i] ?? '').trim();
    });
    const errs = [];
    if (missingReq.length) errs.push(`Kolom wajib tidak ada di berkas: ${missingReq.join(', ')}`);
    for (const c of def.columns) {
      if (c.req && !String(obj[c.k] ?? '').trim()) {
        errs.push(`${c.k} wajib diisi`);
        continue;
      }
      const e = c.v?.(obj[c.k]);
      if (e) errs.push(e);
    }
    const key = String(obj[def.key] ?? '').trim().toLowerCase();
    if (key && seen.has(key)) {
      errs.push(`${def.key} "${obj[def.key]}" muncul lebih dari sekali di berkas`);
      dupInFile++;
    }
    if (key) seen.add(key);
    if (errs.length) rejected.push({
      line: lineNo,
      data: obj,
      reason: errs.join(' · ')
    });else valid.push({
      line: lineNo,
      data: obj,
      mode: existing.has(key) ? 'update' : 'baru'
    });
  });
  return {
    header,
    valid,
    rejected,
    dupInFile,
    unknownCols,
    missingReq
  };
}

/** Berkas CSV berisi baris tertolak + kolom alasan, untuk diperbaiki lalu diunggah ulang. */
function rejectedCSV(def, rejected) {
  const cols = def.columns.map(c => c.k);
  return [['_baris', ...cols, '_alasan'], ...rejected.map(r => [r.line, ...cols.map(c => r.data[c] ?? ''), r.reason])];
}
});
