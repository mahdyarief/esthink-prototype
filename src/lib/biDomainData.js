esp.define("lib/biDomainData.js", function (require, module, exports) {
"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.DOMAIN_TABLES = exports.DOMAIN_SOURCES = exports.DOMAIN_MONTHLY = exports.DOMAIN_MEASURES = exports.DOMAIN_DRILL = exports.DOMAIN_DIMS = exports.DOMAIN_DATASETS = exports.DOMAIN_DAILY = exports.DOMAIN_CALCS = void 0;
exports.domainDashboards = domainDashboards;
// ============================================================================
// ESTHINK Analytics Studio — data contoh 4 domain v3.0 (Healthcare, Manufacturing,
// Building, Business Health) supaya dashboard domain bisa disusun, di-clone, dan
// diubah sendiri di Studio seperti dashboard Retail & F&B (PRD v3.0 FR-S03).
// Tiap tabel sudah "datar": nilai dimensi (RS, poli, lini, gedung, …) ada di kolomnya.
// Semua data sintetis untuk prototype.
// ============================================================================
function rng(seed) {
  let s = seed;
  return () => (s = s * 16807 % 2147483647) / 2147483647;
}
const R = rng(2026);
const rnd = (a, b) => a + R() * (b - a);
const TODAY = '2026-11-25';
const DAYS = (() => {
  const out = [];
  const end = new Date(TODAY + 'T00:00:00');
  for (let i = 29; i >= 0; i--) {
    const d = new Date(end);
    d.setDate(d.getDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
})();
const MONTHS = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
const weekend = d => [0, 6].includes(new Date(d + 'T00:00:00').getDay());
// Riwayat 28 hari sebelum DAYS supaya periode bisa dibandingkan. Disalin dari hari yang sama
// empat minggu sesudahnya, bukan diacak ulang, supaya angka November tidak berubah.
// ubah(baris) → pengali per kolom, atau kosong.
const HISTORY_DAYS = 28;
const withHistory = exports.withHistory = (rows, ubah) => {
  if (!rows.length || !rows[0].date) return rows;
  const lama = rows.map(r => {
    const d = new Date(r.date + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() - HISTORY_DAYS);
    return [r, d.toISOString().slice(0, 10)];
  }).filter(([, date]) => date < DAYS[0]).map(([r, date]) => {
    const kali = Object.entries(ubah && ubah(r) || {}).map(([k, x]) => [k, Math.round(r[k] * x)]);
    return { ...r, ...Object.fromEntries(kali), date };
  });
  return lama.concat(rows);
};
const col = (name, type, label) => ({
  name,
  type,
  label: label || name
});
const T = (id, source, name, label, rows, columns) => ({
  id,
  source,
  name,
  label,
  kind: 'fakta',
  rows,
  columns
});
const M = (id, label, table, c, fmt = 'int', agg = 'sum') => ({
  id,
  label,
  table,
  col: c,
  agg,
  fmt
});
const C = (id, label, a, op, b, scale, fmt, desc) => ({
  id,
  label,
  a,
  op,
  b,
  scale,
  fmt,
  desc
});

// ── Healthcare ────────────────────────────────────────────────────────────────
const RS = [['RS Estrada Medika Jakarta', 1.3, 220, 1.1], ['RS Estrada Medika Bekasi', 1, 160, 1], ['RS Estrada Medika Depok', .7, 110, .85]];
// [poli, menit tunggu dasar, volume, faktor biaya langsung]
const POLI = [['Penyakit Dalam', 55, 1.2, 1.06], ['Anak', 40, 1, 1], ['Kandungan', 45, .8, .93], ['Jantung', 70, .7, .8], ['Mata', 35, .6, .88], ['Gigi', 30, .6, 1.12]];
const PENJAMIN = [['BPJS', .62, 1.15, 180e3, .86], ['Asuransi', .2, .9, 420e3, .62], ['Umum', .18, .8, 350e3, .58]];
const BANGSAL = [['VIP', .08, 62, 3.1, 2.4e6, 3], ['Kelas 1', .2, 74, 3.8, 1.3e6, 4], ['Kelas 2', .3, 82, 4.2, 9e5, 5], ['Kelas 3', .34, 91, 4.9, 5.2e5, 7], ['ICU', .08, 78, 6.5, 4.8e6, 2]];
const TAHAP = [['Registrasi', 1, 9], ['Poli', .97, 48], ['Penunjang (lab/radiologi)', .41, 37], ['Farmasi', .88, 26], ['Kasir', .86, 8]];
const hcKunjungan = [],
  hcStaf = [],
  hcBangsal = [],
  hcIgd = [],
  hcAlur = [],
  hcKlaim = [];
for (const d of DAYS) for (const [rs, k, tt, wf] of RS) {
  const day = weekend(d) ? .45 : 1;
  for (const [poli, wait, vol, cf] of POLI) {
    const plan = Math.max(2, Math.round(6 * k * vol)),
      hadir = Math.max(1, plan - (R() < .22 ? Math.ceil(R() * 2) : 0));
    hcStaf.push({
      date: d,
      rs,
      poli,
      staf_terjadwal: plan,
      staf_hadir: hadir
    });
    for (const [penjamin, share, pf, tarif, cost] of PENJAMIN) {
      const n = Math.max(1, Math.round(60 * k * vol * share * day * rnd(.8, 1.2)));
      const w = wait * wf * pf * (plan / hadir) * rnd(.85, 1.2);
      const rev = Math.round(n * tarif * (1 + vol * .2) * rnd(.95, 1.05));
      hcKunjungan.push({
        date: d,
        rs,
        poli,
        penjamin,
        kunjungan: n,
        menit_tunggu: Math.round(n * w),
        lewat_spm: Math.round(n * Math.min(.75, Math.max(.02, (w - 38) / 70))),
        pendapatan_unit: rev,
        biaya_langsung: Math.round(rev * Math.min(.97, cost * cf) * rnd(.97, 1.04))
      });
    }
  }
  const base = Math.round(330 * k * day * rnd(.9, 1.1));
  for (const [tahap, share, menit] of TAHAP) {
    const n = Math.round(base * share * rnd(.97, 1.02));
    hcAlur.push({
      date: d,
      rs,
      tahap,
      pasien_tahap: n,
      menit_tahap: Math.round(n * menit * wf * rnd(.9, 1.15))
    });
  }
  for (const [bangsal, share, bor, alos, tarif, ratio] of BANGSAL) {
    const sedia = Math.round(tt * share),
      isi = Math.min(sedia, Math.round(sedia * bor / 100 * rnd(.92, 1.08))),
      keluar = Math.max(1, Math.round(isi / rnd(3.4, 5.4)));
    const perawat = Math.max(2, Math.round(isi / ratio * rnd(.85, 1.1)));
    hcBangsal.push({
      date: d,
      rs,
      bangsal,
      tt_tersedia: sedia,
      tt_terisi: isi,
      pasien_keluar: keluar,
      hari_rawat: Math.round(keluar * alos * rnd(.9, 1.1)),
      pendapatan_ri: Math.round(isi * tarif * rnd(.92, 1.08)),
      menit_discharge: Math.round(keluar * rnd(130, 250) * (bangsal === 'Kelas 3' ? 1.25 : 1)),
      perawat,
      biaya_sdm: perawat * 3 * 450e3
    });
  }
  const kasus = Math.round(45 * k * rnd(.8, 1.3)),
    brd = Math.round(kasus * .18);
  hcIgd.push({
    date: d,
    rs,
    kasus_igd: kasus,
    menit_tanggap: Math.round(kasus * rnd(3.2, 6.4) * wf),
    kasus_boarding: brd,
    menit_boarding: Math.round(brd * rnd(90, 230) * wf)
  });
}
for (const m of MONTHS) for (const [rs, k] of RS) for (const [penjamin, share] of PENJAMIN.slice(0, 2)) for (const [status, p] of [['Dibayar', .68], ['Diajukan', .14], ['Pending', .12], ['Dispute', .06]]) hcKlaim.push({
  month: m,
  rs,
  penjamin,
  status_klaim: status,
  nilai_klaim: Math.round(4.2e9 * k * share * p * rnd(.85, 1.15) * (status !== 'Dibayar' && m < '2026-10' ? .25 : 1))
});

// ── Manufacturing ─────────────────────────────────────────────────────────────
// [lini, plant, produk, A, P, Q, unit/menit, operator standar, biaya material/unit, biaya standar/unit, biaya downtime/menit]
const LINI = [['CKR-L1 Filling', 'Plant Cikarang', 'Minuman 330 ml', .91, .93, .985, 120, 8, 1450, 1900, 1.9e6], ['CKR-L2 Labeling', 'Plant Cikarang', 'Minuman 330 ml', .88, .78, .975, 118, 6, 180, 420, 1.4e6], ['CKR-L3 Packing', 'Plant Cikarang', 'Karton isi 24', .93, .9, .992, 5, 7, 9800, 12400, 1.1e6], ['KRW-L1 Molding', 'Plant Karawang', 'Tutup botol', .84, .9, .962, 300, 6, 95, 150, 2.3e6], ['KRW-L2 Assembly', 'Plant Karawang', 'Dispenser', .9, .86, .97, 1.6, 10, 182e3, 236e3, 1.6e6], ['KRW-L3 Packing', 'Plant Karawang', 'Dispenser', .94, .92, .99, 1.7, 5, 6400, 9100, 9e5]];
const ALASAN = [['Kerusakan mekanik', 3], ['Setting ulang', 2], ['Material habis', 2], ['Menunggu operator', 1], ['Listrik / utilitas', 1]];
const ZONA_K3 = [['Area Forklift', .97], ['Mesin Press', .925], ['Gudang Bahan Kimia', .985], ['Loading Dock', .95]];
const mfProduksi = [],
  mfDown = [],
  mfK3 = [],
  mfStok = [];
for (const d of DAYS) {
  for (const [lini, plant, produk, A, P, Q, rate, ops, mat, std, cpm] of LINI) for (const shift of ['Shift 1', 'Shift 2', 'Shift 3']) {
    const rencana = 450,
      planned = shift === 'Shift 1' ? 15 : 0;
    const unplanned = Math.round(rencana * (1 - A) * rnd(.5, 1.6) * (shift === 'Shift 3' ? 1.25 : 1));
    const jalan = rencana - planned - unplanned;
    const ideal = Math.round(jalan * rate),
      output = Math.round(ideal * P * rnd(.95, 1.04)),
      baik = Math.min(output, Math.round(output * Q * rnd(.985, 1.008)));
    const hadir = ops - (R() < .2 ? Math.ceil(R() * 2) : 0);
    const material = Math.round(output * mat),
      labor = hadir * 220e3,
      overhead = Math.round(rencana * rate * (std - mat) * .32);
    mfProduksi.push({
      date: d,
      plant,
      lini,
      shift,
      produk,
      menit_rencana: rencana,
      menit_jalan: jalan,
      output_ideal: ideal,
      output,
      output_baik: baik,
      scrap: output - baik,
      target_output: Math.round(rencana * rate * .8),
      detik_siklus: jalan * 60,
      detik_takt: Math.round(output * 60 / (rate * .9)),
      operator_standar: ops,
      operator_hadir: hadir,
      biaya_material: material,
      biaya_labor: labor,
      biaya_overhead: overhead,
      biaya_total: material + labor + overhead,
      biaya_standar: Math.round(baik * std)
    });
    if (planned) mfDown.push({
      date: d,
      plant,
      lini,
      shift,
      alasan: 'Ganti produk (changeover)',
      jenis_down: 'Terencana',
      kejadian: 1,
      menit_down: planned,
      biaya_down: 0
    });
    if (unplanned > 0) {
      const a = ALASAN[Math.floor(R() * R() * ALASAN.length)],
        b = ALASAN[Math.floor(R() * ALASAN.length)];
      const x = Math.round(unplanned * rnd(.5, .85));
      [[a[0], x], [b[0], unplanned - x]].filter(([, mn]) => mn > 0).forEach(([alasan, mn]) => mfDown.push({
        date: d,
        plant,
        lini,
        shift,
        alasan,
        jenis_down: 'Tidak terencana',
        kejadian: Math.max(1, Math.round(mn / rnd(8, 22))),
        menit_down: mn,
        biaya_down: Math.round(mn * cpm / 10)
      }));
    }
  }
  for (const plant of ['Plant Cikarang', 'Plant Karawang']) for (const [zona_k3, base] of ZONA_K3) {
    const det = Math.round(rnd(300, 700));
    mfK3.push({
      date: d,
      plant,
      zona_k3,
      deteksi_apd: det,
      patuh_apd: Math.min(det, Math.round(det * base * rnd(.97, 1.012))),
      intrusi: zona_k3 === 'Mesin Press' && R() < .3 ? Math.ceil(R() * 3) : R() < .06 ? 1 : 0
    });
  }
}
for (const m of MONTHS) for (const [plant, k] of [['Plant Cikarang', 1.2], ['Plant Karawang', .9]]) for (const [jenis_stok, nilai, hpp, lambat] of [['Bahan baku', 6.2e9, 7.4e9, .07], ['Barang dalam proses (WIP)', 1.9e9, 7.4e9, .03], ['Barang jadi', 4.8e9, 7.4e9, .12]]) mfStok.push({
  month: m,
  plant,
  jenis_stok,
  nilai_stok: Math.round(nilai * k * rnd(.9, 1.15)),
  hpp_bulan: Math.round(hpp * k * rnd(.95, 1.05)),
  stok_lambat: Math.round(nilai * k * lambat * rnd(.8, 1.3))
});

// ── Building / Commercial Property ────────────────────────────────────────────
// [gedung, lantai, kapasitas orang, luas m², jenis]
const LANTAI = [['Mall Kelapa Gading', 'LG', 900, 5200, 'mall'], ['Mall Kelapa Gading', 'GF', 1400, 6100, 'mall'], ['Mall Kelapa Gading', 'Lt.1', 1200, 5800, 'mall'], ['Mall Kelapa Gading', 'Lt.2', 1000, 5600, 'mall'], ['Mall Kelapa Gading', 'Lt.3', 800, 4900, 'mall'], ['Menara Sudirman', 'Lobby', 300, 1800, 'office'], ['Menara Sudirman', 'Lt.5–10', 1100, 9600, 'office'], ['Menara Sudirman', 'Lt.11–20', 1700, 16000, 'office'], ['Menara Sudirman', 'Lt.21–30', 1500, 16000, 'office']];
const AREA = [['Atrium Utama', 5200], ['Zona Fashion', 3900], ['Zona F&B', 4600], ['Zona Elektronik', 1500], ['Bioskop & Hiburan', 2100]];
const TENANT = [['Mall Kelapa Gading', 'Sinar Fashion', 'Fashion', 1850, 410e3, .99], ['Mall Kelapa Gading', 'Dapur Nusantara', 'F&B', 620, 520e3, .82], ['Mall Kelapa Gading', 'Elektra Mart', 'Elektronik', 940, 360e3, .96], ['Mall Kelapa Gading', 'Cineplex 9', 'Hiburan', 2400, 210e3, .9], ['Mall Kelapa Gading', 'Kopi Lumbung', 'F&B', 180, 640e3, 1], ['Menara Sudirman', 'PT Arunika Multi Industri', 'Kantor', 4200, 285e3, 1], ['Menara Sudirman', 'Bank Mitra Nusa', 'Kantor', 6100, 310e3, .97], ['Menara Sudirman', 'Lex & Partners', 'Kantor', 1300, 330e3, .71]];
const bdLantai = [],
  bdArea = [],
  bdTenant = [],
  bdFas = [],
  bdChiller = [],
  bdKeu = [];
for (const d of DAYS) {
  const we = weekend(d);
  for (const [gedung, lantai, cap, luas, jenis] of LANTAI) {
    const occ = (jenis === 'mall' ? we ? .62 : .41 : we ? .06 : .58) * rnd(.85, 1.15) * (lantai === 'Lt.3' ? .7 : 1);
    const orangJam = Math.round(cap * 12 * occ),
      kwh = Math.round(luas * (jenis === 'mall' ? .55 : .32) * (.8 + .4 * occ) * rnd(.95, 1.06));
    bdLantai.push({
      date: d,
      gedung,
      lantai,
      orang_jam: orangJam,
      kapasitas_jam: cap * 12,
      pengunjung: Math.round(orangJam / (jenis === 'mall' ? 1.5 : 8)),
      luas_m2: luas,
      kwh,
      kwh_boros: Math.round(kwh * (jenis === 'office' && we ? rnd(.25, .4) : rnd(.02, .09))),
      staf_hadir: Math.max(2, Math.round(luas / 900 * rnd(.8, 1.1))),
      menit_co2_lewat: occ > .6 ? Math.round(rnd(10, 70)) : 0
    });
  }
  AREA.forEach(([area_tenant, base], i) => bdArea.push({
    date: d,
    gedung: 'Mall Kelapa Gading',
    area_tenant,
    footfall: Math.round(base * (we ? 1.5 : 1) * rnd(.85, 1.12) * (i === 3 ? .74 : 1)),
    footfall_baseline: Math.round(base * (we ? 1.5 : 1))
  }));
  for (const [gedung, fasilitas, kap, base] of [['Mall Kelapa Gading', 'Parkir mobil', 1200, .7], ['Mall Kelapa Gading', 'Parkir motor', 1800, .55], ['Mall Kelapa Gading', 'Atrium', 600, .5], ['Mall Kelapa Gading', 'Lift penumpang', 96, .45], ['Menara Sudirman', 'Parkir mobil', 900, .66], ['Menara Sudirman', 'Lift penumpang', 208, .52]]) {
    const office = gedung === 'Menara Sudirman',
      u = base * (office ? we ? .12 : 1 : we ? 1.3 : 1) * rnd(.88, 1.1);
    bdFas.push({
      date: d,
      gedung,
      fasilitas,
      terpakai: Math.round(kap * 12 * Math.min(.98, u)),
      kapasitas_fas: kap * 12,
      puncak_pct: Math.round(Math.min(100, u * 138) * 10) / 10
    });
  }
  for (const [gedung, chiller, load, eff] of [['Mall Kelapa Gading', 'CH-01', 420, .62], ['Mall Kelapa Gading', 'CH-02', 380, .71], ['Mall Kelapa Gading', 'CH-03', 300, .84], ['Menara Sudirman', 'CH-A', 520, .64], ['Menara Sudirman', 'CH-B', 480, .69]]) {
    const rt = Math.round(load * 14 * rnd(.85, 1.1) * (gedung === 'Menara Sudirman' && we ? .3 : 1)),
      drift = chiller === 'CH-03' ? 1 + DAYS.indexOf(d) * .004 : 1;
    bdChiller.push({
      date: d,
      gedung,
      chiller,
      rt_jam: rt,
      kwh_chiller: Math.round(rt * eff * drift * rnd(.97, 1.04))
    });
  }
}
for (const m of MONTHS) {
  for (const [gedung, tenant, kategori_tenant, nla, tarif, coll] of TENANT) {
    const sewa = nla * tarif,
      sc = nla * 95e3,
      tagih = sewa + sc,
      terima = Math.round(tagih * Math.min(1, coll * rnd(.97, 1.03)));
    bdTenant.push({
      month: m,
      gedung,
      tenant,
      kategori_tenant,
      nla_m2: nla,
      sewa,
      service_charge: sc,
      ditagih: tagih,
      diterima: terima,
      tunggakan: tagih - terima
    });
  }
  for (const [gedung, rev, opex, vis] of [['Mall Kelapa Gading', 4.9e9, 2.75e9, 498e3], ['Menara Sudirman', 5.3e9, 2.2e9, 96e3]]) bdKeu.push({
    month: m,
    gedung,
    pendapatan_operasi: Math.round(rev * rnd(.95, 1.06)),
    opex_gedung: Math.round(opex * rnd(.96, 1.07)),
    pengunjung_bulan: Math.round(vis * rnd(.9, 1.1))
  });
}

// ── Financial & Business Health ───────────────────────────────────────────────
// [unit bisnis, pendapatan/bulan, porsi HPP, porsi opex]
const UNIT = [['Retail (6 outlet)', 14.8e9, .61, .27], ['Mall Kelapa Gading', 4.9e9, .22, .34], ['Menara Sudirman', 5.3e9, .18, .24], ['Plant Cikarang', 21.5e9, .72, .14], ['RS Estrada Medika Jakarta', 17.2e9, .58, .31]];
const finLr = [],
  finNeraca = [],
  finAr = [],
  finDampak = [];
MONTHS.forEach((m, i) => {
  let totalRev = 0;
  for (const [unit_bisnis, rev, hppP, opexP] of UNIT) {
    const pend = Math.round(rev * (1 + i * .012) * rnd(.95, 1.06)),
      hpp = Math.round(pend * hppP * rnd(.97, 1.04)),
      opex = Math.round(pend * opexP * rnd(.95, 1.08));
    const pbp = Math.round(pend * .045),
      laba = pend - hpp - opex - pbp;
    totalRev += pend;
    finLr.push({
      month: m,
      unit_bisnis,
      pendapatan: pend,
      hpp,
      opex,
      beban_lain: pbp,
      anggaran_pendapatan: Math.round(rev * (1 + i * .015)),
      anggaran_biaya: Math.round(rev * (1 + i * .012) * (hppP + opexP)),
      kas_operasi: Math.round((laba + pbp * .5) * rnd(.6, 1.15))
    });
    for (const [sumber_dampak, share, units] of [['Downtime mesin', .011, ['Plant Cikarang']], ['Pemborosan energi', .006, ['Mall Kelapa Gading', 'Menara Sudirman', 'Plant Cikarang']], ['Antrean / lost sales', .009, ['Retail (6 outlet)', 'RS Estrada Medika Jakarta']], ['Tempat tidur kosong (BOR rendah)', .008, ['RS Estrada Medika Jakarta']], ['Tunggakan sewa', .012, ['Mall Kelapa Gading', 'Menara Sudirman']]]) if (units.includes(unit_bisnis)) finDampak.push({
      month: m,
      unit_bisnis,
      sumber_dampak,
      estimasi_dampak: Math.round(pend * share * rnd(.6, 1.5))
    });
  }
  const piutang = Math.round(totalRev * rnd(1.25, 1.5)),
    sedia = Math.round(totalRev * .42),
    lancar = Math.round(totalRev * 2.3 * rnd(.97, 1.05));
  const totalAset = Math.round(totalRev * 9.6),
    liab = Math.round(totalAset * rnd(.46, .5));
  finNeraca.push({
    month: m,
    aset_lancar: lancar,
    persediaan: sedia,
    piutang,
    liabilitas_lancar: Math.round(lancar / rnd(1.28, 1.5)),
    utang_usaha: Math.round(totalRev * .38 * rnd(.9, 1.1)),
    total_aset: totalAset,
    total_liabilitas: liab,
    ekuitas: totalAset - liab
  });
  for (const [kategori_pelanggan, share] of [['Tenant', .16], ['Penjamin (BPJS / asuransi)', .44], ['Korporat', .31], ['Ritel', .09]]) for (const [umur_piutang, p] of [['0–30 hari', .56], ['31–60 hari', .22], ['61–90 hari', .13], ['> 90 hari', .09]]) finAr.push({
    month: m,
    kategori_pelanggan,
    umur_piutang,
    saldo_piutang: Math.round(piutang * share * p * rnd(.85, 1.15) * (umur_piutang === '> 90 hari' ? 1 + i * .05 : 1))
  });
});

// ── Tabel, sumber, dimensi ────────────────────────────────────────────────────
const n = c => col(c, 'number'),
  t = c => col(c, 'text'),
  dt = col('date', 'date'),
  mo = col('month', 'text');
// CH-03 baru memburuk sejak hari pertama DAYS, jadi riwayatnya memakai efisiensi awal.
const HISTORY_SCALE = { bd_chiller: r => r.chiller === 'CH-03' ? { kwh_chiller: 1 / (1 + DAYS.indexOf(r.date) * .004) } : null };
const DOMAIN_TABLES = exports.DOMAIN_TABLES = Object.fromEntries([T('hc_kunjungan', 'src-simrs', 'v_kunjungan_rajal_harian', 'Kunjungan rawat jalan (SIMRS)', hcKunjungan, [dt, t('rs'), t('poli'), t('penjamin'), n('kunjungan'), n('menit_tunggu'), n('lewat_spm'), n('pendapatan_unit'), n('biaya_langsung')]), T('hc_alur', 'src-simrs', 'v_alur_pasien_harian', 'Alur pasien per tahap (SIMRS)', hcAlur, [dt, t('rs'), t('tahap'), n('pasien_tahap'), n('menit_tahap')]), T('hc_bangsal', 'src-simrs', 'v_sensus_bangsal_harian', 'Sensus tempat tidur per bangsal (SIMRS)', hcBangsal, [dt, t('rs'), t('bangsal'), n('tt_tersedia'), n('tt_terisi'), n('pasien_keluar'), n('hari_rawat'), n('pendapatan_ri'), n('menit_discharge'), n('perawat'), n('biaya_sdm')]), T('hc_igd', 'src-simrs', 'v_igd_harian', 'IGD: tanggap & boarding (SIMRS)', hcIgd, [dt, t('rs'), n('kasus_igd'), n('menit_tanggap'), n('kasus_boarding'), n('menit_boarding')]), T('hc_staf', 'src-pg-hris', 'public.jadwal_poli_harian', 'Kehadiran petugas poli (HRIS)', hcStaf, [dt, t('rs'), t('poli'), n('staf_terjadwal'), n('staf_hadir')]), T('hc_klaim', 'src-simrs', 'v_klaim_penjamin_bulanan', 'Klaim penjamin per status (SIMRS)', hcKlaim, [mo, t('rs'), t('penjamin'), t('status_klaim'), n('nilai_klaim')]), T('mf_produksi', 'src-esopt-mfg', 'produksi_per_shift', 'Produksi per lini per shift (MES)', mfProduksi, [dt, t('plant'), t('lini'), t('shift'), t('produk'), n('menit_rencana'), n('menit_jalan'), n('output_ideal'), n('output'), n('output_baik'), n('scrap'), n('target_output'), n('detik_siklus'), n('detik_takt'), n('operator_standar'), n('operator_hadir'), n('biaya_material'), n('biaya_labor'), n('biaya_overhead'), n('biaya_total'), n('biaya_standar')]), T('mf_downtime', 'src-esopt-mfg', 'downtime_event', 'Downtime per alasan (MES)', mfDown, [dt, t('plant'), t('lini'), t('shift'), t('alasan'), t('jenis_down'), n('kejadian'), n('menit_down'), n('biaya_down')]), T('mf_k3', 'src-vision-ind', 'k3_zona_harian', 'Kepatuhan APD & intrusi zona (Vision)', mfK3, [dt, t('plant'), t('zona_k3'), n('deteksi_apd'), n('patuh_apd'), n('intrusi')]), T('mf_persediaan', 'src-erp-prod', 'inv.saldo_bulanan', 'Persediaan per jenis (ERP Produksi)', mfStok, [mo, t('plant'), t('jenis_stok'), n('nilai_stok'), n('hpp_bulan'), n('stok_lambat')]), T('bd_lantai', 'src-esopt-bms', 'okupansi_energi_lantai', 'Okupansi & energi per lantai (BMS + turnstile)', bdLantai, [dt, t('gedung'), t('lantai'), n('orang_jam'), n('kapasitas_jam'), n('pengunjung'), n('luas_m2'), n('kwh'), n('kwh_boros'), n('staf_hadir'), n('menit_co2_lewat')]), T('bd_area', 'src-vision-ind', 'footfall_area_harian', 'Footfall area tenant & atrium (Vision)', bdArea, [dt, t('gedung'), t('area_tenant'), n('footfall'), n('footfall_baseline')]), T('bd_fasilitas', 'src-esopt-bms', 'utilisasi_fasilitas', 'Utilisasi parkir, atrium, lift', bdFas, [dt, t('gedung'), t('fasilitas'), n('terpakai'), n('kapasitas_fas'), n('puncak_pct')]), T('bd_chiller', 'src-esopt-bms', 'chiller_harian', 'Chiller: kWh & beban pendinginan (BMS)', bdChiller, [dt, t('gedung'), t('chiller'), n('rt_jam'), n('kwh_chiller')]), T('bd_tenant', 'src-leasing', 'leasing.tagihan_bulanan', 'Sewa & tagihan per tenant (Leasing)', bdTenant, [mo, t('gedung'), t('tenant'), t('kategori_tenant'), n('nla_m2'), n('sewa'), n('service_charge'), n('ditagih'), n('diterima'), n('tunggakan')]), T('bd_keuangan', 'src-leasing', 'leasing.opex_bulanan', 'Pendapatan operasi & OPEX gedung', bdKeu, [mo, t('gedung'), n('pendapatan_operasi'), n('opex_gedung'), n('pengunjung_bulan')]), T('fin_lr', 'src-erp-fin', 'gl.laba_rugi_bulanan', 'Laba rugi per unit bisnis (ERP Keuangan)', finLr, [mo, t('unit_bisnis'), n('pendapatan'), n('hpp'), n('opex'), n('beban_lain'), n('anggaran_pendapatan'), n('anggaran_biaya'), n('kas_operasi')]), T('fin_neraca', 'src-erp-fin', 'gl.neraca_bulanan', 'Neraca ringkas (ERP Keuangan)', finNeraca, [mo, n('aset_lancar'), n('persediaan'), n('piutang'), n('liabilitas_lancar'), n('utang_usaha'), n('total_aset'), n('total_liabilitas'), n('ekuitas')]), T('fin_ar', 'src-erp-fin', 'ar.aging_bulanan', 'Umur piutang per kategori pelanggan', finAr, [mo, t('kategori_pelanggan'), t('umur_piutang'), n('saldo_piutang')]), T('fin_dampak', 'src-esthink-bridge', 'jembatan_operasional_finansial', 'Estimasi dampak finansial KPI operasional', finDampak, [mo, t('unit_bisnis'), t('sumber_dampak'), n('estimasi_dampak')])].map(x => [x.id, { ...x, rows: withHistory(x.rows, HISTORY_SCALE[x.id]) }]));
const DOMAIN_SOURCES = exports.DOMAIN_SOURCES = [{
  id: 'src-simrs',
  connector: 'mssql',
  name: 'SQL Server · SIMRS (staging view)',
  detail: 'simrs-db.rs.local / staging (read-only) · identitas pasien dihapus di konektor',
  tables: ['hc_kunjungan', 'hc_alur', 'hc_bangsal', 'hc_igd', 'hc_klaim'],
  mode: 'Terjadwal',
  schedule: 'Setiap 15 menit',
  lastSync: '25 Nov 2026 14:15',
  status: 'ok',
  owner: 'Org Admin'
}, {
  id: 'src-esopt-mfg',
  connector: 'esopt',
  name: 'ESOPT · Manufacturing',
  detail: 'Status mesin, counter output, downtime dari MES/SCADA (read-only)',
  tables: ['mf_produksi', 'mf_downtime'],
  mode: 'Otomatis',
  schedule: 'Per shift & real-time',
  lastSync: '25 Nov 2026 14:28',
  status: 'ok',
  owner: 'Sistem'
}, {
  id: 'src-vision-ind',
  connector: 'esthink',
  name: 'ESTHINK Vision · K3 & footfall',
  detail: 'Metadata Vision: kepatuhan APD, intrusi zona, footfall area',
  tables: ['mf_k3', 'bd_area'],
  mode: 'Otomatis',
  schedule: 'Real-time',
  lastSync: '25 Nov 2026 14:30',
  status: 'ok',
  owner: 'Sistem'
}, {
  id: 'src-erp-prod',
  connector: 'postgres',
  name: 'PostgreSQL · ERP Produksi',
  detail: 'erp-db.internal:5432 / erp_prod (read-only)',
  tables: ['mf_persediaan'],
  mode: 'Terjadwal',
  schedule: 'Setiap hari 01:00',
  lastSync: '25 Nov 2026 01:00',
  status: 'ok',
  owner: 'Org Admin'
}, {
  id: 'src-esopt-bms',
  connector: 'esopt',
  name: 'ESOPT · Building (BMS)',
  detail: 'Energi, HVAC, chiller, turnstile & parkir (read-only)',
  tables: ['bd_lantai', 'bd_fasilitas', 'bd_chiller'],
  mode: 'Terjadwal',
  schedule: 'Setiap 15 menit',
  lastSync: '25 Nov 2026 14:15',
  status: 'ok',
  owner: 'Org Admin'
}, {
  id: 'src-leasing',
  connector: 'mysql',
  name: 'MySQL · Sistem Leasing',
  detail: 'leasing-db.internal:3306 / leasing (read-only)',
  tables: ['bd_tenant', 'bd_keuangan'],
  mode: 'Terjadwal',
  schedule: 'Setiap hari 02:00',
  lastSync: '25 Nov 2026 02:00',
  status: 'ok',
  owner: 'Finance'
}, {
  id: 'src-erp-fin',
  connector: 'mssql',
  name: 'SQL Server · ERP Keuangan',
  detail: 'GL, AR/AP aging, persediaan, anggaran (read-only)',
  tables: ['fin_lr', 'fin_neraca', 'fin_ar'],
  mode: 'Terjadwal',
  schedule: 'Setiap hari 03:00',
  lastSync: '25 Nov 2026 03:00',
  status: 'ok',
  owner: 'Finance'
}, {
  id: 'src-esthink-bridge',
  connector: 'esthink',
  name: 'ESTHINK · Jembatan operasional–finansial',
  detail: 'Estimasi dampak KPI operasional ke laba/kas, dihitung ESTHINK',
  tables: ['fin_dampak'],
  mode: 'Otomatis',
  schedule: 'Setiap tutup bulan',
  lastSync: '1 Nov 2026 06:00',
  status: 'ok',
  owner: 'Sistem'
}];
const D = (id, label, tables, order) => ({
  id,
  label,
  kind: 'text',
  from: id,
  tables,
  ...(order ? {
    order
  } : {})
});
const DOMAIN_DIMS = exports.DOMAIN_DIMS = [D('rs', 'Rumah sakit', ['hc_kunjungan', 'hc_alur', 'hc_bangsal', 'hc_igd', 'hc_staf', 'hc_klaim']), D('poli', 'Poli', ['hc_kunjungan', 'hc_staf']), D('penjamin', 'Penjamin', ['hc_kunjungan', 'hc_klaim']), D('bangsal', 'Bangsal', ['hc_bangsal'], BANGSAL.map(b => b[0])), D('tahap', 'Tahap alur pasien', ['hc_alur'], TAHAP.map(x => x[0])), D('status_klaim', 'Status klaim', ['hc_klaim'], ['Dibayar', 'Diajukan', 'Pending', 'Dispute']), D('plant', 'Plant', ['mf_produksi', 'mf_downtime', 'mf_k3', 'mf_persediaan']), D('lini', 'Lini', ['mf_produksi', 'mf_downtime']), D('shift', 'Shift', ['mf_produksi', 'mf_downtime']), D('produk', 'Produk', ['mf_produksi']), D('alasan', 'Alasan downtime', ['mf_downtime']), D('jenis_down', 'Jenis downtime', ['mf_downtime']), D('zona_k3', 'Zona K3', ['mf_k3']), D('jenis_stok', 'Jenis persediaan', ['mf_persediaan'], ['Bahan baku', 'Barang dalam proses (WIP)', 'Barang jadi']), D('gedung', 'Gedung', ['bd_lantai', 'bd_area', 'bd_fasilitas', 'bd_chiller', 'bd_tenant', 'bd_keuangan']), D('lantai', 'Lantai', ['bd_lantai'], LANTAI.map(l => l[1])), D('area_tenant', 'Area tenant / atrium', ['bd_area']), D('fasilitas', 'Fasilitas', ['bd_fasilitas']), D('chiller', 'Chiller', ['bd_chiller']), D('tenant', 'Tenant', ['bd_tenant']), D('kategori_tenant', 'Kategori tenant', ['bd_tenant']), D('unit_bisnis', 'Site / unit bisnis', ['fin_lr', 'fin_dampak']), D('kategori_pelanggan', 'Kategori pelanggan', ['fin_ar']), D('umur_piutang', 'Umur piutang', ['fin_ar'], ['0–30 hari', '31–60 hari', '61–90 hari', '> 90 hari']), D('sumber_dampak', 'Sumber dampak', ['fin_dampak'])];
// Tabel yang punya kolom tanggal harian / bulan — dipakai untuk memperluas dimensi waktu bersama.
const DOMAIN_DAILY = exports.DOMAIN_DAILY = Object.values(DOMAIN_TABLES).filter(x => x.columns.some(c => c.name === 'date')).map(x => x.id);
const DOMAIN_MONTHLY = exports.DOMAIN_MONTHLY = Object.keys(DOMAIN_TABLES);
// Drill-down: tingkat berikutnya untuk tiap dimensi (FR-S12).
const DOMAIN_DRILL = exports.DOMAIN_DRILL = {
  rs: 'poli',
  plant: 'lini',
  lini: 'shift',
  gedung: 'lantai',
  kategori_tenant: 'tenant',
  jenis_down: 'alasan',
  kategori_pelanggan: 'umur_piutang'
};

// ── Ukuran & ukuran hitung ────────────────────────────────────────────────────
const DOMAIN_MEASURES = exports.DOMAIN_MEASURES = [M('hc_kunjungan', 'Kunjungan rawat jalan', 'hc_kunjungan', 'kunjungan'), M('hc_menit_tunggu', 'Total menit tunggu', 'hc_kunjungan', 'menit_tunggu'), M('hc_lewat_spm', 'Kunjungan melewati target SPM', 'hc_kunjungan', 'lewat_spm'), M('hc_pendapatan_unit', 'Pendapatan unit layanan', 'hc_kunjungan', 'pendapatan_unit', 'idr'), M('hc_biaya_unit', 'Biaya langsung unit layanan', 'hc_kunjungan', 'biaya_langsung', 'idr'), M('hc_pasien_tahap', 'Pasien per tahap', 'hc_alur', 'pasien_tahap'), M('hc_menit_tahap', 'Total menit per tahap', 'hc_alur', 'menit_tahap'), M('hc_tt_tersedia', 'Tempat tidur tersedia (TT-hari)', 'hc_bangsal', 'tt_tersedia'), M('hc_tt_terisi', 'Tempat tidur terisi (TT-hari)', 'hc_bangsal', 'tt_terisi'), M('hc_pasien_keluar', 'Pasien keluar', 'hc_bangsal', 'pasien_keluar'), M('hc_hari_rawat', 'Hari rawat pasien keluar', 'hc_bangsal', 'hari_rawat'), M('hc_pendapatan_ri', 'Pendapatan rawat inap', 'hc_bangsal', 'pendapatan_ri', 'idr'), M('hc_menit_discharge', 'Total menit discharge-to-bed-ready', 'hc_bangsal', 'menit_discharge'), M('hc_perawat', 'Perawat bertugas (hari-orang)', 'hc_bangsal', 'perawat'), M('hc_biaya_sdm', 'Biaya SDM bangsal', 'hc_bangsal', 'biaya_sdm', 'idr'), M('hc_kasus_igd', 'Kasus IGD', 'hc_igd', 'kasus_igd'), M('hc_menit_tanggap', 'Total menit tanggap IGD', 'hc_igd', 'menit_tanggap'), M('hc_kasus_boarding', 'Kasus boarding IGD', 'hc_igd', 'kasus_boarding'), M('hc_menit_boarding', 'Total menit boarding IGD', 'hc_igd', 'menit_boarding'), M('hc_staf_hadir', 'Petugas poli hadir (hari-orang)', 'hc_staf', 'staf_hadir'), M('hc_staf_jadwal', 'Petugas poli terjadwal (hari-orang)', 'hc_staf', 'staf_terjadwal'), M('hc_klaim', 'Nilai klaim penjamin', 'hc_klaim', 'nilai_klaim', 'idr'), M('mf_menit_rencana', 'Waktu produksi terencana (menit)', 'mf_produksi', 'menit_rencana'), M('mf_menit_jalan', 'Waktu mesin jalan (menit)', 'mf_produksi', 'menit_jalan'), M('mf_output_ideal', 'Output ideal', 'mf_produksi', 'output_ideal'), M('mf_output', 'Output aktual', 'mf_produksi', 'output'), M('mf_output_baik', 'Output baik', 'mf_produksi', 'output_baik'), M('mf_scrap', 'Scrap / reject', 'mf_produksi', 'scrap'), M('mf_target', 'Target output', 'mf_produksi', 'target_output'), M('mf_detik_siklus', 'Total detik siklus aktual', 'mf_produksi', 'detik_siklus'), M('mf_detik_takt', 'Total detik takt', 'mf_produksi', 'detik_takt'), M('mf_op_standar', 'Operator standar (shift-orang)', 'mf_produksi', 'operator_standar'), M('mf_op_hadir', 'Operator hadir (shift-orang)', 'mf_produksi', 'operator_hadir'), M('mf_biaya_material', 'Biaya material', 'mf_produksi', 'biaya_material', 'idr'), M('mf_biaya_labor', 'Biaya tenaga kerja', 'mf_produksi', 'biaya_labor', 'idr'), M('mf_biaya_overhead', 'Biaya overhead', 'mf_produksi', 'biaya_overhead', 'idr'), M('mf_biaya_total', 'Biaya produksi aktual', 'mf_produksi', 'biaya_total', 'idr'), M('mf_biaya_standar', 'Biaya produksi standar', 'mf_produksi', 'biaya_standar', 'idr'), M('mf_menit_down', 'Downtime (menit)', 'mf_downtime', 'menit_down'), M('mf_kejadian_down', 'Kejadian downtime', 'mf_downtime', 'kejadian'), M('mf_biaya_down', 'Estimasi biaya downtime', 'mf_downtime', 'biaya_down', 'idr'), M('mf_deteksi_apd', 'Deteksi orang di zona K3', 'mf_k3', 'deteksi_apd'), M('mf_patuh_apd', 'Deteksi patuh APD', 'mf_k3', 'patuh_apd'), M('mf_intrusi', 'Intrusi zona bahaya', 'mf_k3', 'intrusi'), M('mf_nilai_stok', 'Nilai persediaan', 'mf_persediaan', 'nilai_stok', 'idr'), M('mf_hpp_bulan', 'HPP bulanan (plant)', 'mf_persediaan', 'hpp_bulan', 'idr'), M('mf_stok_lambat', 'Nilai stok lambat (> 90 hari)', 'mf_persediaan', 'stok_lambat', 'idr'), M('bd_orang_jam', 'Okupansi (orang-jam)', 'bd_lantai', 'orang_jam'), M('bd_kapasitas_jam', 'Kapasitas (orang-jam)', 'bd_lantai', 'kapasitas_jam'), M('bd_pengunjung', 'Pengunjung / penghuni', 'bd_lantai', 'pengunjung'), M('bd_luas', 'Luas terkondisi (m²-hari)', 'bd_lantai', 'luas_m2'), M('bd_kwh', 'Energi gedung (kWh)', 'bd_lantai', 'kwh'), M('bd_kwh_boros', 'Energi terbuang saat sepi (kWh)', 'bd_lantai', 'kwh_boros'), M('bd_staf', 'Security & cleaning hadir (hari-orang)', 'bd_lantai', 'staf_hadir'), M('bd_co2', 'Menit CO₂ di atas ambang', 'bd_lantai', 'menit_co2_lewat'), M('bd_footfall', 'Footfall area', 'bd_area', 'footfall'), M('bd_footfall_base', 'Footfall baseline', 'bd_area', 'footfall_baseline'), M('bd_terpakai', 'Fasilitas terpakai (unit-jam)', 'bd_fasilitas', 'terpakai'), M('bd_kap_fas', 'Kapasitas fasilitas (unit-jam)', 'bd_fasilitas', 'kapasitas_fas'), M('bd_puncak', 'Utilisasi puncak', 'bd_fasilitas', 'puncak_pct', 'pct', 'max'), M('bd_rt', 'Beban pendinginan (RT-jam)', 'bd_chiller', 'rt_jam'), M('bd_kwh_chiller', 'Energi chiller (kWh)', 'bd_chiller', 'kwh_chiller'), M('bd_nla', 'NLA tersewa (m²)', 'bd_tenant', 'nla_m2'), M('bd_sewa', 'Pendapatan sewa', 'bd_tenant', 'sewa', 'idr'), M('bd_ditagih', 'Tagihan jatuh tempo', 'bd_tenant', 'ditagih', 'idr'), M('bd_diterima', 'Tagihan diterima', 'bd_tenant', 'diterima', 'idr'), M('bd_tunggakan', 'Tunggakan tenant', 'bd_tenant', 'tunggakan', 'idr'), M('bd_pend_operasi', 'Pendapatan operasi gedung', 'bd_keuangan', 'pendapatan_operasi', 'idr'), M('bd_opex', 'OPEX gedung', 'bd_keuangan', 'opex_gedung', 'idr'), M('bd_pengunjung_bulan', 'Pengunjung bulanan', 'bd_keuangan', 'pengunjung_bulan'), M('fin_pendapatan', 'Pendapatan', 'fin_lr', 'pendapatan', 'idr'), M('fin_hpp', 'HPP', 'fin_lr', 'hpp', 'idr'), M('fin_opex', 'Beban operasional', 'fin_lr', 'opex', 'idr'), M('fin_beban_lain', 'Penyusutan, bunga & pajak', 'fin_lr', 'beban_lain', 'idr'), M('fin_ang_pendapatan', 'Anggaran pendapatan', 'fin_lr', 'anggaran_pendapatan', 'idr'), M('fin_ang_biaya', 'Anggaran biaya', 'fin_lr', 'anggaran_biaya', 'idr'), M('fin_kas_operasi', 'Arus kas operasional', 'fin_lr', 'kas_operasi', 'idr'), M('fin_aset_lancar', 'Aset lancar', 'fin_neraca', 'aset_lancar', 'idr'), M('fin_persediaan', 'Persediaan', 'fin_neraca', 'persediaan', 'idr'), M('fin_piutang', 'Piutang usaha', 'fin_neraca', 'piutang', 'idr'), M('fin_liab_lancar', 'Liabilitas lancar', 'fin_neraca', 'liabilitas_lancar', 'idr'), M('fin_utang_usaha', 'Utang usaha', 'fin_neraca', 'utang_usaha', 'idr'), M('fin_total_aset', 'Total aset', 'fin_neraca', 'total_aset', 'idr'), M('fin_total_liab', 'Total liabilitas', 'fin_neraca', 'total_liabilitas', 'idr'), M('fin_ekuitas', 'Ekuitas', 'fin_neraca', 'ekuitas', 'idr'), M('fin_saldo_piutang', 'Saldo piutang (aging)', 'fin_ar', 'saldo_piutang', 'idr'), M('fin_dampak', 'Estimasi dampak ke laba', 'fin_dampak', 'estimasi_dampak', 'idr')];
const DOMAIN_CALCS = exports.DOMAIN_CALCS = [C('hc_tunggu', 'Rata-rata waktu tunggu rawat jalan', 'hc_menit_tunggu', '/', 'hc_kunjungan', 1, 'min', 'Total menit tunggu ÷ kunjungan'), C('hc_pct_lewat_spm', 'Kunjungan melewati SPM', 'hc_lewat_spm', '/', 'hc_kunjungan', 100, 'pct', 'Kunjungan di atas target SPM ÷ kunjungan × 100'), C('hc_menit_per_tahap', 'Rata-rata waktu per tahap', 'hc_menit_tahap', '/', 'hc_pasien_tahap', 1, 'min', 'Total menit tahap ÷ pasien di tahap itu'), C('hc_bor', 'BOR', 'hc_tt_terisi', '/', 'hc_tt_tersedia', 100, 'pct', 'TT terisi ÷ TT tersedia × 100'), C('hc_alos', 'ALOS', 'hc_hari_rawat', '/', 'hc_pasien_keluar', 1, 'hari', 'Hari rawat pasien keluar ÷ pasien keluar'), C('hc_pendapatan_per_tt', 'Pendapatan per TT per hari', 'hc_pendapatan_ri', '/', 'hc_tt_tersedia', 1, 'idr', 'Pendapatan rawat inap ÷ TT tersedia'), C('hc_discharge', 'Discharge-to-bed-ready', 'hc_menit_discharge', '/', 'hc_pasien_keluar', 1, 'min', 'Total menit discharge ÷ pasien keluar'), C('hc_pasien_per_perawat', 'Pasien per perawat', 'hc_tt_terisi', '/', 'hc_perawat', 1, 'dec', 'TT terisi ÷ perawat bertugas'), C('hc_sdm_per_pasien', 'Biaya SDM per pasien-hari', 'hc_biaya_sdm', '/', 'hc_tt_terisi', 1, 'idr', 'Biaya SDM bangsal ÷ TT terisi'), C('hc_tanggap', 'Waktu tanggap IGD', 'hc_menit_tanggap', '/', 'hc_kasus_igd', 1, 'min', 'Total menit tanggap ÷ kasus IGD'), C('hc_boarding', 'IGD boarding time', 'hc_menit_boarding', '/', 'hc_kasus_boarding', 1, 'min', 'Total menit boarding ÷ kasus boarding'), C('hc_kehadiran_poli', 'Kehadiran petugas poli', 'hc_staf_hadir', '/', 'hc_staf_jadwal', 100, 'pct', 'Petugas hadir ÷ terjadwal × 100'), C('hc_laba_unit', 'Laba unit layanan', 'hc_pendapatan_unit', '-', 'hc_biaya_unit', 1, 'idr', 'Pendapatan − biaya langsung'), C('hc_margin_unit', 'Margin unit layanan', 'hc_laba_unit', '/', 'hc_pendapatan_unit', 100, 'pct', 'Laba unit ÷ pendapatan unit × 100'), C('mf_availability', 'Availability', 'mf_menit_jalan', '/', 'mf_menit_rencana', 100, 'pct', 'Waktu jalan ÷ waktu terencana × 100'), C('mf_performance', 'Performance', 'mf_output', '/', 'mf_output_ideal', 100, 'pct', 'Output aktual ÷ output ideal × 100'), C('mf_fpy', 'First Pass Yield (Quality)', 'mf_output_baik', '/', 'mf_output', 100, 'pct', 'Output baik ÷ output aktual × 100'), C('mf_ap', 'Availability × Performance', 'mf_availability', '*', 'mf_performance', .01, 'pct', 'Komponen antara OEE'), C('mf_oee', 'OEE', 'mf_ap', '*', 'mf_fpy', .01, 'pct', 'Availability × Performance × Quality'), C('mf_capaian', 'Capaian target output', 'mf_output', '/', 'mf_target', 100, 'pct', 'Output aktual ÷ target × 100'), C('mf_scrap_rate', 'Scrap rate', 'mf_scrap', '/', 'mf_output', 100, 'pct', 'Scrap ÷ output aktual × 100'), C('mf_siklus_takt', 'Cycle time vs takt', 'mf_detik_siklus', '/', 'mf_detik_takt', 100, 'pct', 'Cycle time aktual ÷ takt time × 100; di atas 110% = bottleneck'), C('mf_coverage_op', 'Coverage operator', 'mf_op_hadir', '/', 'mf_op_standar', 100, 'pct', 'Operator hadir ÷ standar × 100'), C('mf_cpu', 'Cost per unit aktual', 'mf_biaya_total', '/', 'mf_output_baik', 1, 'idr', 'Biaya produksi aktual ÷ output baik'), C('mf_cpu_standar', 'Cost per unit standar', 'mf_biaya_standar', '/', 'mf_output_baik', 1, 'idr', 'Biaya standar ÷ output baik'), C('mf_cost_variance', 'Biaya aktual vs standar', 'mf_biaya_total', '/', 'mf_biaya_standar', 100, 'pct', 'Biaya aktual ÷ biaya standar × 100'), C('mf_mttr', 'MTTR', 'mf_menit_down', '/', 'mf_kejadian_down', 1, 'min', 'Menit downtime ÷ kejadian'), C('mf_mtbf', 'MTBF', 'mf_menit_jalan', '/', 'mf_kejadian_down', 1, 'min', 'Waktu jalan ÷ kejadian downtime'), C('mf_ppe', 'Kepatuhan APD', 'mf_patuh_apd', '/', 'mf_deteksi_apd', 100, 'pct', 'Deteksi patuh ÷ total deteksi × 100'), C('mf_dio', 'DIO persediaan', 'mf_nilai_stok', '/', 'mf_hpp_bulan', 30, 'hari', 'Nilai persediaan ÷ HPP bulanan × 30'), C('bd_okupansi', 'Okupansi gedung', 'bd_orang_jam', '/', 'bd_kapasitas_jam', 100, 'pct', 'Orang-jam ÷ kapasitas-jam × 100'), C('bd_eui', 'EUI harian (kWh/m²)', 'bd_kwh', '/', 'bd_luas', 1, 'dec', 'Energi ÷ luas terkondisi'), C('bd_kwh_per_orang', 'Energi per okupansi (kWh/orang-jam)', 'bd_kwh', '/', 'bd_orang_jam', 1, 'dec', 'Energi ÷ orang-jam'), C('bd_pct_boros', 'Porsi energi terbuang', 'bd_kwh_boros', '/', 'bd_kwh', 100, 'pct', 'kWh saat sepi ÷ kWh total × 100'), C('bd_pengunjung_per_staf', 'Pengunjung per petugas', 'bd_pengunjung', '/', 'bd_staf', 1, 'int', 'Pengunjung ÷ security & cleaning hadir'), C('bd_footfall_vs_base', 'Footfall vs baseline', 'bd_footfall', '/', 'bd_footfall_base', 100, 'pct', 'Footfall ÷ baseline × 100'), C('bd_util_fas', 'Utilisasi fasilitas', 'bd_terpakai', '/', 'bd_kap_fas', 100, 'pct', 'Unit-jam terpakai ÷ kapasitas × 100'), C('bd_kw_rt', 'Efisiensi chiller (kW/RT)', 'bd_kwh_chiller', '/', 'bd_rt', 1, 'dec', 'kWh chiller ÷ RT-jam; lebih rendah lebih efisien'), C('bd_sewa_per_m2', 'Sewa per m²', 'bd_sewa', '/', 'bd_nla', 1, 'idr', 'Pendapatan sewa ÷ NLA tersewa'), C('bd_collection', 'Collection rate', 'bd_diterima', '/', 'bd_ditagih', 100, 'pct', 'Tagihan diterima ÷ jatuh tempo × 100'), C('bd_noi', 'NOI', 'bd_pend_operasi', '-', 'bd_opex', 1, 'idr', 'Pendapatan operasi − OPEX (tanpa bunga & penyusutan)'), C('bd_noi_per_m2', 'NOI per m²', 'bd_noi', '/', 'bd_nla', 1, 'idr', 'NOI ÷ NLA tersewa'), C('bd_opex_per_pengunjung', 'OPEX per pengunjung', 'bd_opex', '/', 'bd_pengunjung_bulan', 1, 'idr', 'OPEX gedung ÷ pengunjung bulanan'), C('fin_laba_kotor', 'Laba kotor', 'fin_pendapatan', '-', 'fin_hpp', 1, 'idr', 'Pendapatan − HPP'), C('fin_gpm', 'Gross profit margin', 'fin_laba_kotor', '/', 'fin_pendapatan', 100, 'pct', 'Laba kotor ÷ pendapatan × 100'), C('fin_ebitda', 'EBITDA', 'fin_laba_kotor', '-', 'fin_opex', 1, 'idr', 'Laba kotor − beban operasional'), C('fin_ebitda_margin', 'EBITDA margin', 'fin_ebitda', '/', 'fin_pendapatan', 100, 'pct', 'EBITDA ÷ pendapatan × 100'), C('fin_laba_bersih', 'Laba bersih', 'fin_ebitda', '-', 'fin_beban_lain', 1, 'idr', 'EBITDA − penyusutan, bunga & pajak'), C('fin_npm', 'Net profit margin', 'fin_laba_bersih', '/', 'fin_pendapatan', 100, 'pct', 'Laba bersih ÷ pendapatan × 100'), C('fin_biaya', 'Biaya aktual (HPP + opex)', 'fin_hpp', '+', 'fin_opex', 1, 'idr', 'HPP + beban operasional'), C('fin_capaian_pendapatan', 'Pendapatan vs anggaran', 'fin_pendapatan', '/', 'fin_ang_pendapatan', 100, 'pct', 'Pendapatan ÷ anggaran × 100'), C('fin_biaya_vs_anggaran', 'Biaya vs anggaran', 'fin_biaya', '/', 'fin_ang_biaya', 100, 'pct', 'Biaya aktual ÷ anggaran × 100; di atas 110% = overrun'), C('fin_ccr', 'Cash conversion ratio', 'fin_kas_operasi', '/', 'fin_laba_bersih', 100, 'pct', 'Arus kas operasional ÷ laba bersih × 100'), C('fin_current', 'Current ratio', 'fin_aset_lancar', '/', 'fin_liab_lancar', 1, 'x', 'Aset lancar ÷ liabilitas lancar'), C('fin_aset_cepat', 'Aset cepat', 'fin_aset_lancar', '-', 'fin_persediaan', 1, 'idr', 'Aset lancar − persediaan'), C('fin_quick', 'Quick ratio', 'fin_aset_cepat', '/', 'fin_liab_lancar', 1, 'x', '(Aset lancar − persediaan) ÷ liabilitas lancar'), C('fin_der', 'Debt to equity (DER)', 'fin_total_liab', '/', 'fin_ekuitas', 1, 'x', 'Total liabilitas ÷ ekuitas'), C('fin_roa', 'ROA (bulanan)', 'fin_laba_bersih', '/', 'fin_total_aset', 100, 'pct', 'Laba bersih ÷ total aset × 100'), C('fin_roe', 'ROE (bulanan)', 'fin_laba_bersih', '/', 'fin_ekuitas', 100, 'pct', 'Laba bersih ÷ ekuitas × 100'), C('fin_dso', 'DSO', 'fin_piutang', '/', 'fin_pendapatan', 30, 'hari', 'Piutang usaha ÷ pendapatan × 30'), C('fin_dio', 'DIO', 'fin_persediaan', '/', 'fin_hpp', 30, 'hari', 'Persediaan ÷ HPP × 30'), C('fin_dpo', 'DPO', 'fin_utang_usaha', '/', 'fin_hpp', 30, 'hari', 'Utang usaha ÷ HPP × 30')];

// ── Model data per domain ─────────────────────────────────────────────────────
// siteDim = dimensi "lokasi utama" untuk slicer pertama; range = rentang tanggal bawaan.
const NOV = exports.DEFAULT_RANGE = {
    from: '2026-11-01',
    to: '2026-11-25'
  },
  SEMESTER = {
    from: '2026-06-01',
    to: '2026-11-25'
  };
const DOMAIN_DATASETS = exports.DOMAIN_DATASETS = [{
  id: 'ds-hc',
  name: 'Operasional Rumah Sakit',
  domain: 'Healthcare',
  siteDim: 'rs',
  range: NOV,
  version: 1,
  status: 'Terbit',
  updated: '25 Nov 2026',
  owner: 'Estrada (Domain Pack)',
  rls: true,
  tables: ['hc_kunjungan', 'hc_alur', 'hc_bangsal', 'hc_igd', 'hc_staf', 'hc_klaim']
}, {
  id: 'ds-mfg',
  name: 'Operasional Pabrik',
  domain: 'Manufacturing',
  siteDim: 'plant',
  range: NOV,
  version: 1,
  status: 'Terbit',
  updated: '25 Nov 2026',
  owner: 'Estrada (Domain Pack)',
  rls: true,
  tables: ['mf_produksi', 'mf_downtime', 'mf_k3', 'mf_persediaan']
}, {
  id: 'ds-bld',
  name: 'Operasional Gedung',
  domain: 'Building',
  siteDim: 'gedung',
  range: NOV,
  version: 1,
  status: 'Terbit',
  updated: '25 Nov 2026',
  owner: 'Estrada (Domain Pack)',
  rls: true,
  tables: ['bd_lantai', 'bd_area', 'bd_fasilitas', 'bd_chiller', 'bd_tenant', 'bd_keuangan']
}, {
  id: 'ds-fin',
  name: 'Keuangan & Business Health',
  domain: 'Business Health',
  siteDim: 'unit_bisnis',
  range: SEMESTER,
  version: 1,
  status: 'Terbit',
  updated: '25 Nov 2026',
  owner: 'Estrada (Domain Pack)',
  rls: true,
  tables: ['fin_lr', 'fin_neraca', 'fin_ar', 'fin_dampak']
}];

// ── Template dashboard domain (bisa dibuka, di-clone, lalu diubah di Report Builder) ──
let _n = 0;
const vid = () => `vt-${(++_n).toString(36)}`;
const V = (type, title, axis, values, legend = [], w = 6, h = 2, extra = {}) => ({
  id: vid(),
  type,
  title,
  axis,
  legend,
  values,
  w,
  h,
  filters: {},
  sort: 'none',
  topN: 0,
  labels: false,
  ...extra
});
const KPI = (title, m, w = 3, extra) => V('kpi', title, [], [m], [], w, 1, extra);
const NOTE = (title, text, w = 12) => V('text', title, [], [], [], w, 1, {
  text
});
const TPL = (id, name, domain, dataset, slicers, visuals, range) => ({
  id,
  name,
  kind: 'template',
  domain,
  dataset,
  owner: 'Estrada (Domain Pack)',
  updated: '25 Nov 2026',
  share: {
    roles: ['Organization Admin', 'Operations', 'Executive Viewer']
  },
  schedule: null,
  slicers,
  range,
  visuals
});
const ALERT = (op, value, sev = 'Warning') => ({
  alert: {
    op,
    value,
    sev,
    per: 'Total'
  }
});
function domainDashboards() {
  _n = 0;
  return [TPL('tpl-hc-antrean', 'Healthcare · Antrean & Alur Pasien', 'Healthcare', 'ds-hc', ['rs', 'tanggal', 'penjamin'], [KPI('Rata-rata waktu tunggu rawat jalan', 'hc_tunggu'), KPI('Kunjungan melewati SPM', 'hc_pct_lewat_spm'), KPI('Waktu tanggap IGD', 'hc_tanggap', 3, ALERT('>', 5, 'Critical')), KPI('IGD boarding time', 'hc_boarding'), V('bar', 'Waktu tunggu per poli vs target SPM 60 menit', ['poli'], ['hc_tunggu'], [], 6, 2, {
    sort: 'desc',
    labels: true,
    ...ALERT('>', 60)
  }), V('funnel', 'Alur pasien per tahap', ['tahap'], ['hc_pasien_tahap'], [], 6, 2), V('hbar', 'Rata-rata waktu per tahap alur', ['tahap'], ['hc_menit_per_tahap'], [], 6, 2, {
    labels: true
  }), V('combo', 'Kunjungan vs kehadiran petugas poli per hari', ['tanggal'], ['hc_kunjungan', 'hc_kehadiran_poli'], [], 6, 2), V('heatmap', 'Waktu tunggu: poli × penjamin', ['poli'], ['hc_tunggu'], ['penjamin'], 6, 2), V('table', 'Benchmark antar rumah sakit', ['rs'], ['hc_kunjungan', 'hc_tunggu', 'hc_pct_lewat_spm', 'hc_tanggap', 'hc_boarding'], [], 6, 2)], NOV), TPL('tpl-hc-efisiensi', 'Healthcare · Efisiensi SDM & Tempat Tidur', 'Healthcare', 'ds-hc', ['rs', 'tanggal', 'bangsal'], [V('gauge', 'BOR', [], ['hc_bor'], [], 3, 2, {
    gaugeMax: 100,
    ...ALERT('>', 85)
  }), KPI('ALOS', 'hc_alos'), KPI('Pendapatan per TT per hari', 'hc_pendapatan_per_tt'), KPI('Discharge-to-bed-ready', 'hc_discharge'), V('bar', 'BOR per bangsal', ['bangsal'], ['hc_bor'], [], 6, 2, {
    labels: true,
    ...ALERT('>', 85)
  }), V('bar', 'Pasien per perawat per bangsal', ['bangsal'], ['hc_pasien_per_perawat'], [], 6, 2, {
    labels: true
  }), V('bar', 'Margin per unit layanan (poli)', ['poli'], ['hc_margin_unit'], [], 6, 2, {
    sort: 'desc',
    labels: true
  }), V('stacked', 'Klaim penjamin per status', ['penjamin'], ['hc_klaim'], ['status_klaim'], 6, 2), V('line', 'BOR per rumah sakit per hari', ['tanggal'], ['hc_bor'], ['rs'], 8, 2), V('table', 'Benchmark antar rumah sakit', ['rs'], ['hc_bor', 'hc_alos', 'hc_pendapatan_per_tt', 'hc_sdm_per_pasien', 'hc_discharge'], [], 4, 2)], NOV), TPL('tpl-mfg-oee', 'Manufacturing · OEE & Biaya Downtime', 'Manufacturing', 'ds-mfg', ['plant', 'tanggal', 'shift'], [V('gauge', 'OEE', [], ['mf_oee'], [], 3, 2, {
    gaugeMax: 100
  }), KPI('Availability', 'mf_availability'), KPI('Performance', 'mf_performance'), KPI('First Pass Yield', 'mf_fpy'), V('bar', 'OEE per lini', ['lini'], ['mf_oee'], [], 6, 2, {
    sort: 'asc',
    labels: true
  }), V('hbar', 'Pareto downtime per alasan', ['alasan'], ['mf_menit_down'], [], 6, 2, {
    sort: 'desc',
    labels: true,
    filters: {
      jenis_down: ['Tidak terencana']
    }
  }), V('bar', 'Cycle time vs takt per lini (bottleneck di atas 110%)', ['lini'], ['mf_siklus_takt'], [], 6, 2, {
    labels: true,
    ...ALERT('>', 110)
  }), V('table', 'Keandalan lini', ['lini'], ['mf_kejadian_down', 'mf_mttr', 'mf_mtbf', 'mf_biaya_down'], [], 6, 2), V('line', 'OEE per plant per hari', ['tanggal'], ['mf_oee'], ['plant'], 8, 2), KPI('Estimasi biaya downtime', 'mf_biaya_down', 4)], NOV), TPL('tpl-mfg-mutu', 'Manufacturing · Mutu, Biaya & K3', 'Manufacturing', 'ds-mfg', ['plant', 'tanggal', 'lini'], [KPI('Scrap rate', 'mf_scrap_rate'), KPI('Biaya aktual vs standar', 'mf_cost_variance', 3, ALERT('>', 105)), KPI('Kepatuhan APD', 'mf_ppe', 3, ALERT('<', 95)), KPI('Intrusi zona bahaya', 'mf_intrusi'), V('line', 'First Pass Yield per lini per hari', ['tanggal'], ['mf_fpy'], ['lini'], 8, 2), V('bar', 'Kepatuhan APD per zona K3', ['zona_k3'], ['mf_ppe'], [], 4, 2, {
    labels: true,
    ...ALERT('<', 95)
  }), V('table', 'Cost per unit aktual vs standar', ['lini'], ['mf_cpu', 'mf_cpu_standar', 'mf_cost_variance', 'mf_biaya_material', 'mf_biaya_labor', 'mf_biaya_overhead'], [], 8, 2), V('scatter', 'Coverage operator vs capaian target per lini', ['lini'], ['mf_coverage_op', 'mf_capaian'], [], 4, 2), V('bar', 'DIO persediaan per jenis', ['jenis_stok'], ['mf_dio'], [], 6, 2, {
    labels: true
  }), V('table', 'Benchmark antar plant', ['plant'], ['mf_oee', 'mf_fpy', 'mf_scrap_rate', 'mf_cost_variance', 'mf_ppe'], [], 6, 2)], NOV), TPL('tpl-bld-okupansi', 'Building · Okupansi & Utilitas', 'Building', 'ds-bld', ['gedung', 'tanggal'], [V('gauge', 'Okupansi gedung', [], ['bd_okupansi'], [], 3, 2, {
    gaugeMax: 100
  }), KPI('Pengunjung / penghuni', 'bd_pengunjung'), KPI('Energi per okupansi', 'bd_kwh_per_orang'), KPI('Pengunjung per petugas', 'bd_pengunjung_per_staf'), V('denah', 'Denah okupansi per lantai', ['lantai'], ['bd_okupansi'], [], 6, 2), V('bar', 'Utilisasi parkir, atrium & lift', ['fasilitas'], ['bd_util_fas', 'bd_puncak'], [], 6, 2, {
    labels: true
  }), V('bar', 'Footfall area tenant vs baseline', ['area_tenant'], ['bd_footfall_vs_base'], [], 6, 2, {
    labels: true,
    ...ALERT('<', 80)
  }), V('line', 'Okupansi per gedung per hari', ['tanggal'], ['bd_okupansi'], ['gedung'], 6, 2), V('table', 'Benchmark antar gedung', ['gedung'], ['bd_okupansi', 'bd_eui', 'bd_kwh_per_orang', 'bd_pct_boros', 'bd_co2'], [], 12, 1)], NOV), TPL('tpl-bld-energi', 'Building · Energi & Pendapatan Sewa', 'Building', 'ds-bld', ['gedung', 'tanggal'], [KPI('EUI harian (kWh/m²)', 'bd_eui'), KPI('Energi terbuang saat sepi', 'bd_kwh_boros'), KPI('Sewa per m²', 'bd_sewa_per_m2'), KPI('Collection rate', 'bd_collection', 3, ALERT('<', 90)), V('bar', 'Energi terbuang per lantai', ['lantai'], ['bd_kwh_boros'], [], 6, 2, {
    sort: 'desc',
    labels: true
  }), V('line', 'Tren efisiensi chiller (kW/RT)', ['tanggal'], ['bd_kw_rt'], ['chiller'], 6, 2), V('hbar', 'Tunggakan per tenant', ['tenant'], ['bd_tunggakan'], [], 6, 2, {
    sort: 'desc',
    labels: true
  }), V('table', 'NOI & biaya per gedung', ['gedung'], ['bd_pend_operasi', 'bd_opex', 'bd_noi', 'bd_noi_per_m2', 'bd_opex_per_pengunjung'], [], 6, 2)], NOV), TPL('tpl-bld-esg', 'Building · Laporan Energi ESG (GRI 302)', 'Building', 'ds-bld', ['gedung', 'tanggal'], [NOTE('Tentang laporan ini', 'Struktur mengikuti GRI 302. 302-1: konsumsi energi di dalam organisasi (kWh). 302-3: intensitas energi (kWh per m² dan per orang-jam). 302-4: pengurangan konsumsi, dibaca dari energi terbuang saat sepi. Angka berasal dari meter BMS; faktor emisi tidak dihitung di sini.'), KPI('302-1 · Konsumsi energi (kWh)', 'bd_kwh', 4), KPI('302-3 · Intensitas energi (kWh/m²)', 'bd_eui', 4), KPI('302-4 · Porsi energi terbuang', 'bd_pct_boros', 4), V('stacked', 'Konsumsi energi per gedung per hari', ['tanggal'], ['bd_kwh'], ['gedung'], 8, 2), V('donut', 'Konsumsi energi per lantai', ['lantai'], ['bd_kwh'], [], 4, 2), V('table', 'Rincian per gedung', ['gedung'], ['bd_kwh', 'bd_eui', 'bd_kwh_per_orang', 'bd_kwh_boros', 'bd_pct_boros', 'bd_kwh_chiller'], [], 12, 1)], NOV), TPL('tpl-fin-health', 'Business Health · Ringkasan Keuangan', 'Business Health', 'ds-fin', ['unit_bisnis', 'tanggal'], [KPI('Pendapatan', 'fin_pendapatan'), KPI('Laba bersih', 'fin_laba_bersih'), KPI('Gross profit margin', 'fin_gpm'), KPI('Arus kas operasional', 'fin_kas_operasi'), V('combo', 'Tren pendapatan & net profit margin', ['bulan'], ['fin_pendapatan', 'fin_npm'], [], 8, 2), V('gauge', 'Current ratio', [], ['fin_current'], [], 4, 2, {
    gaugeMax: 3,
    ...ALERT('<', 1, 'Critical')
  }), V('table', 'Rasio keuangan per bulan', ['bulan'], ['fin_gpm', 'fin_ebitda_margin', 'fin_npm', 'fin_current', 'fin_quick', 'fin_der', 'fin_roa', 'fin_roe'], [], 12, 2), V('bar', 'Laba bersih per site / unit bisnis', ['unit_bisnis'], ['fin_laba_bersih'], [], 6, 2, {
    sort: 'desc',
    labels: true
  }), V('bar', 'Biaya vs anggaran per unit bisnis', ['unit_bisnis'], ['fin_biaya_vs_anggaran'], [], 6, 2, {
    labels: true,
    ...ALERT('>', 110)
  })], SEMESTER), TPL('tpl-fin-kas', 'Business Health · Kas, Piutang & Dampak Operasional', 'Business Health', 'ds-fin', ['unit_bisnis', 'tanggal'], [KPI('DSO', 'fin_dso'), KPI('DIO', 'fin_dio'), KPI('DPO', 'fin_dpo'), KPI('Cash conversion ratio', 'fin_ccr'), V('stacked', 'Umur piutang per kategori pelanggan', ['kategori_pelanggan'], ['fin_saldo_piutang'], ['umur_piutang'], 6, 2), V('line', 'Tren DSO, DIO, DPO', ['bulan'], ['fin_dso', 'fin_dio', 'fin_dpo'], [], 6, 2), V('hbar', 'Jembatan operasional–finansial: estimasi dampak ke laba', ['sumber_dampak'], ['fin_dampak'], [], 6, 2, {
    sort: 'desc',
    labels: true
  }), V('matrix', 'Dampak per unit bisnis × sumber', ['unit_bisnis'], ['fin_dampak'], ['sumber_dampak'], 6, 2), NOTE('Cara membaca jembatan operasional–finansial', 'Estimasi mengalikan KPI operasional dengan nilai rupiahnya: menit downtime × biaya per menit, kWh terbuang × tarif, antrean yang batal × nilai transaksi, tempat tidur kosong × pendapatan per TT, dan tunggakan sewa. Ini estimasi untuk prioritas, bukan angka pembukuan.')], SEMESTER)];
}
});
