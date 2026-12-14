esp.define("lib/trips.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.TRIP_XLS_TEMPLATE = exports.TRIP_STATUS = exports.TRIP_CSV_TEMPLATE = exports.POS_BIAYA = exports.FAKTOR_JARAK_JALAN = void 0;
exports.addTrips = addTrips;
exports.geofenceContoh = geofenceContoh;
exports.geofencesContoh = geofencesContoh;
exports.loadTrips = loadTrips;
exports.parseTripCSV = parseTripCSV;
exports.parseTripFile = parseTripFile;
exports.realisasiTotal = void 0;
exports.removeTrip = removeTrip;
exports.saveTrips = saveTrips;
exports.updateTrip = updateTrip;
// ============================================================================
// Fleet Trip Management — penjadwalan perjalanan armada + proof of delivery.
// Prototype: disimpan di localStorage per tenant (tanpa migrasi DB). Mendukung
// import CSV/Excel(→CSV) dan lampiran bukti pengiriman (foto/dokumen, data URL).
// ============================================================================
const KEY = tid => `atlasone_trips_${tid ?? 'anon'}`;
const uid = () => globalThis.crypto?.randomUUID?.() || 't' + Math.random().toString(36).slice(2, 9);

// ── Data contoh ────────────────────────────────────────────────────────────
// Dibangkitkan RELATIF terhadap hari ini, bukan tanggal tetap, supaya grafik
// "Trip per Hari" di Dashboard Operasional selalu terisi berapa pun hari
// berkasnya dibuka. Angkanya deterministik: tanggal yang sama selalu
// menghasilkan jumlah trip yang sama, jadi tidak berubah tiap kali di-refresh.
// Koordinat kota tujuan — dipakai menaruh titik pusat geofence contoh.
const KOTA_LL = {
  'Jakarta Pusat': [-6.18, 106.83],
  'Bandung': [-6.92, 107.61],
  'Bogor': [-6.60, 106.79],
  'Bekasi': [-6.24, 106.99],
  'Cirebon': [-6.71, 108.56],
  'Cianjur': [-6.82, 107.14],
  'Malang': [-7.98, 112.63],
  'Semarang': [-6.97, 110.42],
  'Cikampek': [-6.42, 107.46],
  'Surabaya': [-7.26, 112.75]
};

/**
 * Geofence contoh untuk satu trip. Hanya trip yang BELUM selesai yang diberi,
 * karena area pantau tidak ada gunanya pada trip yang sudah lewat — dan
 * memberi geofence ke ratusan trip lampau hanya membuat Live Map penuh.
 *
 * Dipanggil dua tempat: saat data contoh dibuat, dan saat data lama di
 * localStorage dilengkapi. Keduanya memakai aturan yang sama supaya pengguna
 * lama dan baru melihat hal yang persis sama.
 */
function geofenceContoh(t) {
  if (t.geofence !== undefined) return t.geofence;
  if (t.status !== 'in_transit' && t.status !== 'scheduled') return null;
  const tujuan = KOTA_LL[t.route_to];
  if (!tujuan) return null;
  const n = [...String(t.code || t.plate || '')].reduce((a, c) => a + c.charCodeAt(0), 0);

  // Trip yang rutenya lengkap koordinatnya dibuat berkoridor — itu bentuk yang
  // menjawab "menyimpang dari jalur atau tidak", pertanyaan yang lebih sering
  // muncul selagi trip berjalan daripada "sudah sampai atau belum". Sisanya
  // memakai lingkaran di titik tujuan.
  const titik = [t.route_from, ...(t.waypoints || []), t.route_to].map(k => KOTA_LL[k]).filter(Boolean);
  if (titik.length >= 2 && n % 2 === 0) {
    return {
      type: 'corridor',
      path: titik,
      width_m: [400, 600, 1000][n % 3],
      label: `Koridor ${t.route_from} → ${t.route_to}`
    };
  }
  return {
    type: 'circle',
    lat: tujuan[0],
    lon: tujuan[1],
    radius_m: [500, 800, 1500][n % 3],
    label: `Area ${t.route_to}`
  };
}

/**
 * Daftar geofence contoh untuk satu trip (satu trip boleh punya beberapa).
 * Trip berkoridor juga diberi area bongkar di tujuan, supaya daftar geofence
 * di detail trip punya contoh lebih dari satu area.
 *
 * `utama` adalah geofence tunggal yang sudah ada di data lama; bila ada,
 * ia tetap jadi isi pertama dan tidak diganti.
 */
function geofencesContoh(t, utama = geofenceContoh(t)) {
  if (!utama) return [];
  const daftar = [utama];
  const tujuan = KOTA_LL[t.route_to];
  if (utama.type === 'corridor' && tujuan) {
    daftar.push({
      type: 'circle',
      lat: tujuan[0],
      lon: tujuan[1],
      radius_m: 800,
      label: `Area bongkar ${t.route_to}`
    });
  }
  return daftar;
}
const PLATES = [['B 9012 JMT', 'Truk Box', 'Budi Santoso'], ['B 3344 JMT', 'Pickup', 'Andi Pratama'], ['D 5566 JMT', 'Van', 'Rina Wijaya'], ['L 7788 JMT', 'Truk Box', 'Slamet Riyadi'], ['B 1122 JMT', 'Mobil', 'Dewi Lestari'], ['DD 3300 JMT', 'Pickup', 'Joko Susilo'], ['B 4455 JMT', 'Truk Box', 'Agus Salim'], ['BK 6677 JMT', 'Van', 'Hendra Gunawan']];
const RUTE = [['Jakarta Pusat', 'Bandung', ['Cikampek'], 151], ['Jakarta Pusat', 'Bogor', [], 60], ['Jakarta Pusat', 'Bekasi', [], 28], ['Jakarta Pusat', 'Cirebon', ['Cikampek'], 220], ['Bandung', 'Cianjur', [], 62], ['Surabaya', 'Malang', [], 95], ['Jakarta Pusat', 'Semarang', ['Cirebon'], 445], ['Jakarta Pusat', 'Cikampek', [], 80]];

// Acak semu yang stabil: kunci yang sama selalu memberi angka yang sama.
const rnd = key => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000 / 1000;
};
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

// Jumlah trip per hari: akhir pekan lebih sepi, hari kerja 2-5 trip.
const tripsHariItu = (d, key) => {
  const akhirPekan = d.getDay() === 0 || d.getDay() === 6;
  const r = rnd(key);
  return akhirPekan ? 1 + Math.floor(r * 2) : 2 + Math.floor(r * 4);
};
function buildSeed() {
  const out = [];
  const now = new Date();
  const hariIni = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let no = 1;

  // 95 hari ke belakang sampai 3 hari ke depan — cukup untuk rentang 90 hari
  // sekaligus mengisi panel Trip Terjadwal di Live Map.
  for (let off = -95; off <= 3; off++) {
    const d = new Date(hariIni.getFullYear(), hariIni.getMonth(), hariIni.getDate() + off);
    const kunci = ymd(d);
    const n = tripsHariItu(d, kunci);
    for (let k = 0; k < n; k++) {
      const r1 = rnd(kunci + ':v' + k),
        r2 = rnd(kunci + ':r' + k),
        r3 = rnd(kunci + ':h' + k);
      const [plate, vehicle, driver] = PLATES[Math.floor(r1 * PLATES.length)];
      const [from, to, waypoints, dist] = RUTE[Math.floor(r2 * RUTE.length)];
      const jam = 6 + Math.floor(r3 * 10); // berangkat 06:00-15:00
      const lama = 2 + Math.round(dist / 60); // perkiraan kasar
      const depart = `${kunci}T${pad2(jam)}:00`;
      const tiba = new Date(d.getFullYear(), d.getMonth(), d.getDate(), jam + lama);
      const arrive = `${ymd(tiba)}T${pad2(tiba.getHours())}:00`;

      // Status mengikuti posisi tanggalnya terhadap hari ini.
      let status = 'delivered';
      if (off > 0) status = 'scheduled';else if (off === 0) status = k === 0 ? 'in_transit' : 'delivered';else if (off === -1 && k === 0) status = 'in_transit';
      // Sekitar satu dari dua puluh trip lampau dibatalkan — supaya aturan
      // "trip Dibatalkan tidak dihitung" bisa diuji dengan data sungguhan.
      if (off < -1 && rnd(kunci + ':c' + k) > 0.95) status = 'cancelled';
      const bbm = Math.round(dist * 1200 / 1000) * 1000;
      const tol = Math.round(dist * 600 / 1000) * 1000;
      const baris = {
        code: `TRP-${String(no++).padStart(4, '0')}`,
        vehicle,
        plate,
        driver,
        route_from: from,
        route_to: to,
        waypoints,
        dist_km: dist,
        depart,
        arrive,
        status,
        pods: [],
        budget: bbm + tol + 8000 + 25000,
        budget_items: {
          bbm,
          tol,
          parkir: 8000,
          makan: 25000,
          lain: 0
        }
      };
      const geofence = geofenceContoh(baris);
      out.push({
        ...baris,
        geofence,
        geofences: geofencesContoh(baris, geofence)
      });
    }
  }
  return out;
}

// Realisasi biaya contoh untuk trip yang sudah selesai lebih dari dua hari.
// Trip dua hari terakhir sengaja dibiarkan kosong supaya pengingat "realisasi
// belum diisi" di Trip Management tetap bisa diperagakan. Angkanya
// deterministik dari kode trip: BBM 85–120% budget, tol sesuai budget,
// sesekali ada biaya lain-lain (mis. tambal ban).
const DUA_HARI = 2 * 86400000;
function realisasiContoh(t) {
  if (t.status !== 'delivered' || !t.budget_items) return null;
  if (Date.now() - new Date(t.depart).getTime() < DUA_HARI) return null;
  const r = k => rnd(`${t.code}:${k}`);
  const bulat = n => Math.round(n / 1000) * 1000;
  return {
    bbm: bulat(t.budget_items.bbm * (0.85 + r('bbm') * 0.35)),
    tol: t.budget_items.tol,
    parkir: r('pk') > 0.5 ? 8000 : 15000,
    makan: 25000,
    lain: r('ln') > 0.85 ? 50000 : 0
  };
}
const SEED = buildSeed().map(t => {
  const real = realisasiContoh(t);
  return real ? {
    ...t,
    realisasi: real
  } : t;
});
const TRIP_STATUS = exports.TRIP_STATUS = {
  scheduled: {
    label: 'Terjadwal',
    cls: 'badge-info'
  },
  in_transit: {
    label: 'Dalam Perjalanan',
    cls: 'badge-warn'
  },
  delivered: {
    label: 'Terkirim',
    cls: 'badge-up'
  },
  cancelled: {
    label: 'Dibatalkan',
    cls: 'badge-down'
  }
};

// ── Realisasi biaya trip ────────────────────────────────────────────────────
// Dipakai Trip Management dan laporan FL-TRIP. Satu definisi supaya angka di
// laporan tidak pernah berbeda dari yang tampil di layar trip.
//
// Pos Servis & Sparepart sengaja TIDAK ada di sini. Biaya pemeliharaan datang
// dari Work Order, bukan dari trip. Dari enam kategori di Dashboard Finansial,
// lima diisi di sini dan satu dari Work Order.
const POS_BIAYA = exports.POS_BIAYA = [['bbm', 'BBM'], ['tol', 'Tol'], ['parkir', 'Parkir'], ['makan', 'Uang Makan'], ['lain', 'Lainnya']];

// Peta menghitung jarak LURUS antar titik, sedangkan BBM habis mengikuti jalan.
// Selisihnya nyata: Jakarta–Bandung 119 km lurus, ±150 km lewat tol. Budget yang
// memakai jarak lurus otomatis kurang ±20% dan selalu jebol. Angka 1,25 adalah
// rasio lazim jalan raya Jawa; diganti perhitungan rute jalan sungguhan begitu
// peta rutenya tersedia.
const FAKTOR_JARAK_JALAN = exports.FAKTOR_JARAK_JALAN = 1.25;
const realisasiTotal = t => POS_BIAYA.reduce((n, [k]) => n + (Number(t?.realisasi?.[k]) || 0), 0);
exports.realisasiTotal = realisasiTotal;
function loadTrips(tid) {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(tid)) || 'null');
    if (Array.isArray(raw)) {
      // Data contoh lama (sebelum realisasi ada) dilengkapi sekali. Trip yang
      // realisasinya sudah pernah diisi pengguna tidak disentuh.
      let changed = false;
      const next = raw.map(t => {
        let r = t;
        // Data contoh dari versi sebelum geofence ada: dilengkapi sekali dengan
        // aturan yang sama seperti data baru. Trip yang geofence-nya sudah
        // pernah diatur pengguna (termasuk yang sengaja dikosongkan) tidak
        // disentuh — `undefined` artinya field-nya memang belum pernah ada.
        if (r.geofence === undefined) {
          r = {
            ...r,
            geofence: geofenceContoh(r)
          };
          changed = true;
        }
        // Versi sebelum satu trip boleh banyak geofence: geofence tunggalnya
        // dipindah ke daftar. Data contoh berkoridor ikut diberi area bongkar;
        // trip buatan pengguna hanya dipindah apa adanya.
        if (r.geofences === undefined) {
          const contoh = /^TRP-\d{4}$/.test(r.code || '');
          r = {
            ...r,
            geofences: contoh ? geofencesContoh(r, r.geofence) : r.geofence ? [r.geofence] : []
          };
          changed = true;
        }
        if (r.realisasi === undefined && /^TRP-\d{4}$/.test(r.code || '')) {
          const real = realisasiContoh(r);
          if (real) {
            r = {
              ...r,
              realisasi: real
            };
            changed = true;
          }
        }
        return r;
      });
      if (changed) saveTrips(tid, next);
      return next;
    }
  } catch {}
  const seeded = SEED.map(t => ({
    id: uid(),
    ...t
  }));
  saveTrips(tid, seeded);
  return seeded;
}
function saveTrips(tid, list) {
  try {
    localStorage.setItem(KEY(tid), JSON.stringify(list));
  } catch {}
}
function addTrips(tid, trips) {
  const list = loadTrips(tid);
  const next = [...trips.map(t => ({
    id: uid(),
    pods: [],
    status: t.status || 'scheduled',
    ...t
  })), ...list];
  saveTrips(tid, next);
  return next;
}
function updateTrip(tid, id, patch) {
  const next = loadTrips(tid).map(t => t.id === id ? {
    ...t,
    ...patch
  } : t);
  saveTrips(tid, next);
  return next;
}
function removeTrip(tid, id) {
  const next = loadTrips(tid).filter(t => t.id !== id);
  saveTrips(tid, next);
  return next;
}

// ── CSV parsing (Excel → Save As CSV) ───────────────────────────────────────
// Header fleksibel (ID/EN). Kolom minimal: kendaraan, plat, driver, rute,
// berangkat, tiba, budget. "rute" boleh "Jakarta - Bandung" atau "Jakarta>Bandung".
const HEADER_MAP = {
  vehicle: 'vehicle',
  kendaraan: 'vehicle',
  'jenis kendaraan': 'vehicle',
  plate: 'plate',
  plat: 'plate',
  'no polisi': 'plate',
  nopol: 'plate',
  driver: 'driver',
  pengemudi: 'driver',
  sopir: 'driver',
  route: 'route',
  rute: 'route',
  tujuan: 'route',
  from: 'route_from',
  asal: 'route_from',
  origin: 'route_from',
  dari: 'route_from',
  to: 'route_to',
  destination: 'route_to',
  ke: 'route_to',
  depart: 'depart',
  berangkat: 'depart',
  'jam berangkat': 'depart',
  'tanggal berangkat': 'depart',
  arrive: 'arrive',
  tiba: 'arrive',
  'jam tiba': 'arrive',
  'tanggal tiba': 'arrive',
  budget: 'budget',
  anggaran: 'budget',
  biaya: 'budget',
  // Budget dirinci per pos. Nama kolom mengikuti template yang dipakai tim,
  // plus padanan bahasa Indonesia agar berkas lama tetap terbaca.
  budget_fuel: 'b_bbm',
  'budget bbm': 'b_bbm',
  bbm: 'b_bbm',
  budget_toll: 'b_tol',
  'budget tol': 'b_tol',
  tol: 'b_tol',
  budget_parking: 'b_parkir',
  'budget parkir': 'b_parkir',
  parkir: 'b_parkir',
  budget_meal: 'b_makan',
  'budget makan': 'b_makan',
  'uang makan': 'b_makan',
  makan: 'b_makan',
  budget_other: 'b_lain',
  'budget lain': 'b_lain',
  lainnya: 'b_lain',
  lain: 'b_lain',
  // Titik, koordinat, dan jarak.
  origin_label: 'route_from',
  destination_label: 'route_to',
  origin_coordinate: 'origin_coord',
  destination_coordinate: 'dest_coord',
  scheduled_at: 'depart',
  arrived_at: 'arrive',
  distance_km: 'dist_km',
  'jarak km': 'dist_km',
  jarak: 'dist_km',
  jarak_km: 'dist_km',
  stopover_1_label: 'stop1',
  stopover_2_label: 'stop2',
  stopover_3_label: 'stop3',
  stopover_4_label: 'stop4',
  stopover_1_coordinate: 'stop1_coord',
  stopover_2_coordinate: 'stop2_coord',
  stopover_3_coordinate: 'stop3_coord',
  stopover_4_coordinate: 'stop4_coord',
  // Identitas & status.
  code: 'code',
  kode: 'code',
  'kode trip': 'code',
  'trip id': 'code',
  trip_code: 'code',
  vehicle_label: 'vehicle',
  status: 'status',
  // Total budget sengaja DIABAIKAN: nilainya dihitung dari lima pos di atas,
  // supaya kolom Budget di layar tidak pernah berbeda dari jumlah rinciannya.
  budget_total: null,
  'total budget': null
};

// Pos budget: kunci di berkas -> kunci di budget_items.
const POS_BUDGET = [['b_bbm', 'bbm'], ['b_tol', 'tol'], ['b_parkir', 'parkir'], ['b_makan', 'makan'], ['b_lain', 'lain']];
const angka = v => Number(String(v ?? '').replace(/[^\d]/g, '')) || 0;
const STATUS_SAH = ['scheduled', 'in_transit', 'delivered', 'cancelled'];

/**
 * "lat,lng" -> { lat, lng }. Nilai di luar jangkauan bumi ditolak, bukan
 * disimpan apa adanya: koordinat salah ketik akan melempar titik ke tengah
 * samudra dan tidak ada yang menyadarinya sampai petanya dibuka.
 */
function koordinat(v) {
  const t = String(v ?? '').trim();
  if (!t) return null;
  const m = t.split(',').map(x => Number(x.trim()));
  if (m.length !== 2 || !m.every(Number.isFinite)) return null;
  const [lat, lng] = m;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return {
    lat,
    lng
  };
}
function splitCSVLine(line) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;else cur += c;
    } else if (c === '"') q = true;else if (c === ',' || c === ';' || c === '\t') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map(s => s.trim());
}
function parseTripCSV(text) {
  const lines = String(text).split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return {
    trips: [],
    error: 'File kosong atau tidak ada baris data.'
  };
  // Nama kolom dinormalkan: tanda * penanda wajib pada template dibuang, dan
  // spasi berlebih dirapikan — berkas yang di-copy dari template sering membawa
  // "plate *" apa adanya.
  const headers = splitCSVLine(lines[0]).map(h => HEADER_MAP[h.toLowerCase().replace(/\*/g, '').trim()] || null);
  const trips = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCSVLine(lines[i]);
    const rec = {};
    headers.forEach((key, idx) => {
      if (key) rec[key] = cells[idx] ?? '';
    });
    // Pisah "rute" gabungan → from/to jika kolom terpisah tidak ada.
    if (rec.route && !rec.route_from && !rec.route_to) {
      const parts = rec.route.split(/\s*(?:-|>|→|ke|to)\s*/i);
      rec.route_from = parts[0] || '';
      rec.route_to = parts[1] || '';
    }
    delete rec.route;

    // Budget per pos. Bila berkas hanya punya kolom budget gabungan, nilainya
    // dipakai apa adanya dan rinciannya dibiarkan kosong — bukan ditebak.
    const items = {};
    let adaPos = false;
    POS_BUDGET.forEach(([src, pos]) => {
      if (rec[src] !== undefined && String(rec[src]).trim() !== '') adaPos = true;
      items[pos] = angka(rec[src]);
      delete rec[src];
    });
    if (adaPos) {
      rec.budget_items = items;
      // Total SELALU dihitung dari rinciannya, supaya kolom Budget di layar
      // tidak pernah berbeda dari jumlah posnya.
      rec.budget = POS_BUDGET.reduce((n, [, pos]) => n + items[pos], 0);
    } else if (rec.budget) {
      rec.budget = angka(rec.budget);
    }

    // Titik singgah: hanya yang terisi, urut sesuai nomor kolomnya. Label dan
    // koordinatnya dijaga sejajar — kalau koordinat satu titik kosong, titik itu
    // tidak digambar di peta, tetapi namanya tetap muncul di daftar trip.
    const singgah = [];
    const singgahKoord = [];
    [1, 2, 3, 4].forEach(i => {
      const nama = String(rec['stop' + i] || '').trim();
      const koord = koordinat(rec['stop' + i + '_coord']);
      delete rec['stop' + i];
      delete rec['stop' + i + '_coord'];
      if (!nama) return;
      singgah.push(nama);
      singgahKoord.push(koord);
    });
    if (singgah.length) {
      rec.waypoints = singgah;
      if (singgahKoord.some(Boolean)) rec.waypoint_coords = singgahKoord;
    }

    // Koordinat asal & tujuan. Label tetap yang ditampilkan; koordinat hanya
    // dipakai peta dan perhitungan jarak.
    const ko = koordinat(rec.origin_coord);
    delete rec.origin_coord;
    const kd = koordinat(rec.dest_coord);
    delete rec.dest_coord;
    if (ko) rec.origin_coord = ko;
    if (kd) rec.dest_coord = kd;
    if (rec.dist_km !== undefined) {
      const d = Number(String(rec.dist_km).replace(/[^\d.,]/g, '').replace(',', '.'));
      rec.dist_km = Number.isFinite(d) && d > 0 ? d : null;
    }

    // Status di luar daftar diabaikan, bukan dipaksa masuk — status karangan
    // akan membuat baris itu tidak muncul di filter mana pun.
    if (rec.status && !STATUS_SAH.includes(String(rec.status).trim())) delete rec.status;
    if (rec.vehicle || rec.plate || rec.driver) trips.push(rec);
  }
  return {
    trips,
    error: trips.length ? null : 'Tidak ada baris valid. Pastikan header sesuai template.'
  };
}

// File Excel lama (.xls) sebenarnya bisa berupa tabel HTML — Excel membukanya
// sebagai spreadsheet. Import mendeteksi HTML tabel & mem-parse-nya seperti CSV.
function parseTripHTML(text) {
  try {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const rows = [...doc.querySelectorAll('tr')].map(tr => [...tr.querySelectorAll('th,td')].map(td => td.textContent.trim()));
    if (rows.length < 2) return {
      trips: [],
      error: 'File kosong atau tidak ada baris data.'
    };
    const csv = rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
    return parseTripCSV(csv);
  } catch {
    return {
      trips: [],
      error: 'Gagal membaca file Excel. Simpan sebagai .csv lalu coba lagi.'
    };
  }
}

// Deteksi otomatis: tabel HTML (.xls lama) atau CSV.
function parseTripFile(text) {
  return /<table[\s>]/i.test(String(text)) ? parseTripHTML(text) : parseTripCSV(text);
}

// ── Template (satu sumber → CSV & Excel) ─────────────────────────────────────
// Budget dirinci per pos — total dihitung dari jumlahnya, tidak diketik sendiri.
const TEMPLATE_COLS = ['kode', 'kendaraan', 'plat', 'driver', 'origin_label', 'stopover_1_label', 'destination_label', 'scheduled_at', 'arrived_at', 'distance_km', 'status', 'budget_fuel', 'budget_toll', 'budget_parking', 'budget_meal', 'budget_other'];
const TEMPLATE_ROWS = [['TRIP-0101', 'Truk Box', 'B 9012 JMT', 'Budi Santoso', 'Jakarta', '', 'Surabaya', '2026-11-03 07:00', '2026-11-03 19:00', '780', 'scheduled', '900000', '280000', '20000', '50000', '0'], ['TRIP-0102', 'Pickup', 'B 3344 JMT', 'Andi Pratama', 'Jakarta', 'Rest Area Karawang', 'Semarang', '2026-11-04 06:00', '2026-11-04 14:00', '440', 'scheduled', '520000', '180000', '15000', '50000', '15000']];
const TRIP_CSV_TEMPLATE = exports.TRIP_CSV_TEMPLATE = [TEMPLATE_COLS, ...TEMPLATE_ROWS].map(r => r.join(',')).join('\n') + '\n';

// .xls berbasis HTML-table (dibuka Excel tanpa perlu library).
const TRIP_XLS_TEMPLATE = exports.TRIP_XLS_TEMPLATE = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">` + `<head><meta charset="utf-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>` + `<x:Name>Trip</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet>` + `</x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body>` + `<table border="1"><thead><tr>${TEMPLATE_COLS.map(c => `<th>${c}</th>`).join('')}</tr></thead>` + `<tbody>${TEMPLATE_ROWS.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;
});
