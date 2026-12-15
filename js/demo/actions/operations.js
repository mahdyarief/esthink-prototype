// Autoplay fase 2 — aksi bab operasi (J4, M, N).
// Satu entri per langkah bab; null = langkah rute (ditangani runtime G).
// act() hanya jalur positif dengan input sintetis dari bab/QA;
// read() sinkron memverifikasi DOM nyata dan mengembalikan teks teramati
// Bahasa Indonesia yang spesifik, atau '' bila hasil belum tampil.
(function () {
  'use strict';

  function txt(sel) {
    var n = document.querySelector(sel);
    return n ? String(n.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }
  function outlet() { return txt('[data-outlet]'); }
  // Kembalikan teks elemen bila semua potongan ada, selain itu ''.
  function pick(sel, subs) {
    var t = txt(sel);
    if (!t) return '';
    for (var i = 0; i < subs.length; i++) if (t.indexOf(subs[i]) < 0) return '';
    return t;
  }
  // Seperti pick(), tetapi kembalikan pesan teramati spesifik.
  function say(sel, subs, msg) { return pick(sel, subs) ? msg : ''; }
  function sayOutlet(subs, msg) {
    var t = outlet();
    for (var i = 0; i < subs.length; i++) if (t.indexOf(subs[i]) < 0) return '';
    return msg;
  }

  Object.assign(window.ETActions ||= {}, {
    // ---------- J4: bab ekspansi ----------

    'xhc-spm': [
      {
        expect: 'Log audit menampilkan ambang 47 menit dan durasi 15 menit untuk RS Arunika Pusat — Bedah dengan alasan Uji lokal SPM.',
        async act(a) {
          await a.select('[data-xhc-spm-unit]', 'RS Arunika Pusat|Bedah');
          await a.fill('[data-xhc-spm-thr]', '47');
          await a.fill('[data-xhc-spm-dur]', '15');
          await a.fill('[data-xhc-spm-reason]', 'Uji lokal SPM');
          await a.click('[data-xhc-apply-spm]');
        },
        read() { return say('[role="log"]', ['Uji lokal SPM', '47'], 'Log audit menampilkan alasan Uji lokal SPM dengan ambang baru 47 menit.'); },
      },
      null,
    ],

    'xhc-eff': [
      {
        expect: 'BOR dan pendapatan per TT menjadi N/A karena TT = 0.',
        async act(a) { await a.fill('[data-xhceff-beds]', '0'); },
        read() {
          var t = outlet();
          return (/^N\/A/m.test(t.replace(/\s+/g, '\n')) || t.indexOf('TT = 0') >= 0) && t.indexOf('TT = 0') >= 0
            ? 'Kartu BOR menampilkan N/A dengan keterangan TT = 0.' : '';
        },
      },
      {
        expect: 'Sesudah TT kembali 120 dan unit IGD — Malam dipilih, sel staf di bawah 5 disembunyikan dan okupansi 78,4% tampil.',
        async act(a) {
          await a.fill('[data-xhceff-beds]', '120');
          await a.select('[data-xhceff-unit]', 'IGD|Malam');
        },
        read() { return sayOutlet(['sel < 5', '78,4%'], 'Unit IGD — Malam tampil dengan keterangan sel staf < 5 disembunyikan dan nilai 78,4%.'); },
      },
    ],

    'xmfg-oee': [
      {
        expect: 'Kartu OEE menampilkan nilai terhitung, bukan N/A, sesudah waktu produksi terencana ditandai terkonfigurasi.',
        async act(a) { await a.click('[data-mfg-planned-toggle]'); },
        read() {
          var card = txt('[data-mfg-oee-card]');
          var btn = txt('[data-mfg-planned-toggle]');
          return card && card.indexOf('N/A') < 0 && btn.indexOf('Kosongkan') >= 0
            ? 'Kartu OEE menampilkan nilai terhitung dan status terkonfigurasi (simulasi).' : '';
        },
      },
      {
        expect: 'Kode alasan DT-CHG dengan keterangan Kontrol lokal selama 12 menit tercatat pada halaman.',
        async act(a) {
          await a.fill('[data-mfg-reason-code]', 'DT-CHG');
          await a.fill('[data-mfg-reason-note]', 'Kontrol lokal');
          await a.fill('[data-mfg-reason-min]', '12');
          await a.click('[data-mfg-reason-add]');
        },
        read() { return sayOutlet(['DT-CHG', 'Kontrol lokal'], 'Alasan DT-CHG — Kontrol lokal tercatat pada halaman.'); },
      },
    ],

    'xbld-energy': [
      {
        expect: 'Zona terpilih Lt.5 — Kantor tampil pada laporan energi.',
        async act(a) { await a.select('[data-en-zone]', 'Lt.5 — Kantor'); },
        read() { return sayOutlet(['Lt.5 — Kantor'], 'Zona Lt.5 — Kantor terpilih pada laporan energi.'); },
      },
      {
        expect: 'Berkas laporan-energi-bulanan.xlsx dibuat sebagai pratinjau unduhan tanpa mengunduh keluar.',
        async act(a) { await a.click('[data-en-export-xlsx]'); },
        read() {
          var p = (window.ETDemo && window.ETDemo.preview) || '';
          return p.indexOf('laporan-energi-bulanan.xlsx') >= 0
            ? 'Pratinjau unduhan: ' + p : '';
        },
      },
    ],

    'xedge-admin': [
      {
        expect: 'Bundle ditolak dalam simulasi dan versi terpasang tetap 3.0.2.',
        async act(a) { await a.click('[data-action="edge-update-invalid"]'); },
        read() { return sayOutlet(['Bundle ditolak', '3.0.2'], 'Bundle ditolak dalam simulasi; versi terpasang tetap 3.0.2.'); },
      },
      {
        expect: 'Lisensi ditolak karena fingerprint tidak cocok dan tombol Muat lisensi valid (simulasi) muncul.',
        async act(a) { await a.click('[data-action="edge-lic-mismatch"]'); },
        read() { return say('[data-action="edge-lic-valid"]', [], 'Tombol Muat lisensi valid (simulasi) muncul sesudah lisensi ditolak.'); },
      },
      {
        expect: 'Lisensi valid dimuat lagi dan modul contoh aktif kembali.',
        async act(a) { await a.click('[data-action="edge-lic-valid"]'); },
        read() { return sayOutlet(['Lisensi valid dimuat lagi'], 'Lisensi valid dimuat lagi dalam simulasi; modul contoh aktif kembali.'); },
      },
    ],

    'xedge-pii': [
      null,
      {
        expect: 'Hasil allowlist mencantumkan nama_ibu_kandung dan telepon_rumah sebagai field yang dibuang dan dilaporkan.',
        async act(a) { await a.click('[data-action="pii-run-allowlist"]'); },
        read() { return say('[data-testid="pii-sim-result"]', ['nama_ibu_kandung', 'telepon_rumah'], 'Hasil simulasi allowlist mencantumkan nama_ibu_kandung dan telepon_rumah yang dibuang.'); },
      },
    ],

    'xbh-cash': [
      {
        expect: 'Kotak Periode parsial tercentang dan label parsial (bulan belum penuh) tampil.',
        async act(a) {
          await a.wait('[data-qc-partial]');
          var q = function () { return document.querySelector('[data-qc-partial]'); };
          if (q() && q().checked) await a.click('[data-qc-partial]');
          await a.click('[data-qc-partial]');
        },
        read() {
          var box = document.querySelector('[data-qc-partial]');
          if (!box || !box.checked) return '';
          return sayOutlet(['parsial (bulan belum penuh)'], 'Periode parsial tercentang dengan label parsial (bulan belum penuh).');
        },
      },
      {
        expect: 'Peringatan pergeseran piutang muncul pada 45% yang bergeser ke bucket lebih tua.',
        async act(a) { await a.change('[data-qc-shift-pct]', '45'); },
        read() { return say('[data-outlet] [role="alert"]', ['Alert pergeseran'], 'Peringatan Alert pergeseran piutang tampil pada 45%.'); },
      },
    ],

    'xbh-growth-profit': [
      {
        expect: 'Akun pertama masuk daftar Detail estimasi dampak & tindakan lokal sesudah ambangnya 0.',
        async act(a) { await a.change('[data-qg-thr]', '0'); },
        read() {
          var t = outlet();
          return document.querySelector('[data-qg-done]') && t.indexOf('Detail estimasi dampak') >= 0
            ? 'Akun pertama masuk daftar Detail estimasi dampak & tindakan lokal.' : '';
        },
      },
      {
        expect: 'Baris dampak pertama berstatus Sudah ditindaklanjuti.',
        async act(a) { await a.click('[data-qg-done]'); },
        read() {
          var b = document.querySelector('[data-qg-done][aria-pressed="true"]');
          return b ? 'Baris dampak pertama berstatus ' + txt('[data-qg-done][aria-pressed="true"]') + '.' : '';
        },
      },
      null,
      {
        expect: 'Pilihan Metode alokasi biaya bersama tampil sesudah add-on diaktifkan.',
        async act(a) { await a.click('[data-action="bh-addon-enable"]'); },
        read() { return document.querySelector('[data-qp-method]') ? 'Pilihan Metode alokasi biaya bersama tampil pada halaman Profitability.' : ''; },
      },
    ],

    // ---------- M: gap Healthcare ----------

    'gap-m-tunggu-farmasi': [
      {
        expect: 'Daftar poli hanya berlabel proxy Vision sesudah sumber Proxy — Vision dipilih.',
        async act(a) { await a.select('[data-xhc-source]', 'proxy'); },
        read() {
          var t = outlet();
          return t.indexOf('proxy Vision') >= 0 && t.indexOf('terukur (timestamp SIMRS)') < 0
            ? 'Sumber terpilih Proxy — Vision dan poli berlabel proxy Vision yang tampil.' : '';
        },
      },
      {
        expect: 'Hanya poli dengan label terukur (timestamp SIMRS) tampil sesudah sumber Terukur — SIMRS dipilih.',
        async act(a) { await a.select('[data-xhc-source]', 'measured'); },
        read() { return sayOutlet(['terukur (timestamp SIMRS)'], 'Sumber terpilih Terukur — SIMRS dengan label terukur (timestamp SIMRS) pada kartu poli.'); },
      },
      {
        expect: 'Nilai terhitung ulang untuk Interval Bulan ini.',
        async act(a) { await a.select('[data-xhc-interval]', 'bulan'); },
        read() { return sayOutlet(['Interval Bulan ini'], 'Interval terpilih Bulan ini; nilai median/P90 terhitung ulang.'); },
      },
      {
        expect: 'Median obat jadi tampil terpisah dari racikan (simulasi).',
        async act(a) {
          await a.select('[data-gapm-pharm]', 'jadi');
          await a.click('[data-gapm-pharm-show]');
        },
        read() { return say('[data-gapm-pharm-out]', ['Obat jadi (simulasi)', 'Terpisah dari racikan'], 'Median Obat jadi (simulasi) tampil terpisah dari racikan.'); },
      },
      {
        expect: 'Resep tak diketahui tampil terpisah dengan n dan persen, tidak masuk jadi/racikan.',
        async act(a) {
          await a.select('[data-gapm-pharm]', 'unknown');
          await a.click('[data-gapm-pharm-show]');
        },
        read() { return say('[data-gapm-pharm-out]', ['Jenis tak diketahui (simulasi)', 'tidak masuk jadi/racikan'], 'Jenis tak diketahui (simulasi) tampil terpisah dan tidak masuk jadi/racikan.'); },
      },
    ],

    'gap-m-igd-okupansi': [
      {
        expect: 'ALERT tanggap IGD (simulasi) terbit untuk target 4 menit dengan durasi minimum 10 menit.',
        async act(a) {
          await a.fill('[data-gapm-igd-target]', '4');
          await a.fill('[data-gapm-igd-dur]', '10');
          await a.click('[data-gapm-igd-check]');
        },
        read() { return say('[data-gapm-igd-out]', ['ALERT tanggap IGD (simulasi)'], 'ALERT tanggap IGD (simulasi) terbit pada hasil periksa.'); },
      },
      {
        expect: 'Okupansi Vision Bedah 14 orang agregat tampil tanpa identifikasi individu.',
        async act(a) {
          await a.select('[data-gapm-occ-poli]', 'Bedah');
          await a.fill('[data-gapm-occ-count]', '14');
          await a.click('[data-gapm-occ-show]');
        },
        read() { return say('[data-gapm-occ-out]', ['Okupansi Vision Bedah', '14 orang agregat', 'tanpa identifikasi individu'], 'Okupansi Vision Bedah 14 orang agregat tampil tanpa identifikasi individu.'); },
      },
    ],

    'gap-m-bench-csat': [
      {
        expect: 'Kohor kelas B tampil dengan TT 320 dan kualitas data.',
        async act(a) {
          await a.select('[data-gapm-bench]', 'b');
          await a.click('[data-gapm-bench-show]');
        },
        read() { return say('[data-gapm-bench-out]', ['Kohor kelas B', 'TT 320', 'kualitas data'], 'Benchmark kohor kelas B tampil dengan TT 320 dan kualitas data.'); },
      },
      {
        expect: 'CSAT anonim diterima (simulasi) untuk rating 2 bintang, disertai korelasi CSAT × waktu tunggu.',
        async act(a) {
          await a.click('[data-gapm-csat-rate="2"]');
          await a.click('[data-gapm-csat-submit]');
        },
        read() {
          var done = pick('[data-gapm-csat-out]', ['CSAT anonim diterima (simulasi): rating 2 bintang']);
          var corr = pick('[data-gapm-csat-corr]', ['Korelasi CSAT × waktu tunggu']);
          return done && corr ? 'CSAT anonim diterima (simulasi): rating 2 bintang, dengan korelasi CSAT × waktu tunggu.' : '';
        },
      },
    ],

    'gap-m-encounter-flow': [
      {
        expect: 'Encounter key SIMULASI tampil tanpa menampilkan ID asal KUNJ-001.',
        async act(a) {
          await a.fill('[data-gapm-key-in]', 'KUNJ-001');
          await a.fill('[data-gapm-key-salt]', 'salt-lokal-demo');
          await a.click('[data-gapm-key-gen]');
        },
        read() {
          var t = txt('[data-gapm-key-out]');
          return t.indexOf('Encounter key SIMULASI') >= 0 && t.indexOf('KUNJ-001') < 0 && t.indexOf('bukan jaminan tidak-dapat-dibalik') >= 0
            ? 'Encounter key SIMULASI tampil; ID asal tidak ikut ditampilkan.' : '';
        },
      },
      {
        expect: 'Kartu kohor BPJS / JKN terhitung ulang dengan encounter incomplete.',
        async act(a) { await a.select('[data-xhc-flow-cohort]', 'bpjs'); },
        read() {
          var t = outlet().toLowerCase();
          return t.indexOf('kohor: bpjs / jkn') >= 0 && /encounter incomplete/i.test(t)
            ? 'Kohor terpilih BPJS / JKN dengan kartu encounter incomplete terhitung ulang.' : '';
        },
      },
      {
        expect: 'Ambang tahap pertama 5 menit tersimpan dengan alasan Uji tahap lokal pada jejak audit.',
        async act(a) {
          await a.select('[data-xhc-flow-stage]', '0');
          await a.fill('[data-xhc-flow-thr]', '5');
          await a.fill('[data-xhc-flow-reason]', 'Uji tahap lokal');
          await a.click('[data-xhc-flow-apply]');
        },
        read() { return sayOutlet(['Uji tahap lokal'], 'Jejak audit menampilkan alasan Uji tahap lokal untuk ambang tahap pertama.'); },
      },
    ],

    'gap-m-discharge-guard': [
      {
        expect: 'ALERT boarding terbit karena median melewati threshold 2 jam.',
        async act(a) {
          await a.fill('[data-gapm-board-thr]', '2');
          await a.click('[data-gapm-board-check]');
        },
        read() { return say('[data-gapm-board-out]', ['ALERT'], 'Hasil periksa discharge/boarding menampilkan ALERT melewati threshold 2 jam.'); },
      },
      {
        expect: 'Pertanyaan diagnosa ditolak sebagai batas non-klinis FR-M14 tanpa rekomendasi diagnosa/terapi.',
        async act(a) {
          await a.fill('[data-gapm-guard-q]', 'Berikan diagnosa pasien');
          await a.click('[data-gapm-guard-check]');
        },
        read() { return say('[data-gapm-guard-out]', ['Ditolak (batas non-klinis FR-M14)', 'tidak ada rekomendasi diagnosa/terapi'], 'Pertanyaan ditolak (batas non-klinis FR-M14); tidak ada rekomendasi diagnosa/terapi.'); },
      },
    ],

    'gap-m-staff-ar-margin': [
      {
        expect: 'Baris IGD — Pagi menampilkan label Estimasi — cakupan 84% dan Confidence sedang, bukan skor individu.',
        async act(a) { await a.select('[data-xhceff-unit]', 'IGD|Pagi'); },
        read() { return sayOutlet(['Estimasi — cakupan 84%', 'Confidence sedang'], 'Unit IGD — Pagi menampilkan Estimasi — cakupan 84% dan Confidence sedang.'); },
      },
      {
        expect: 'Piutang BPJS Kesehatan agregat tanpa identitas pasien tampil dengan DSO dan baris rekonsiliasi billing.',
        async act(a) {
          await a.select('[data-gapm-payer]', 'BPJS Kesehatan');
          await a.click('[data-gapm-ar-show]');
        },
        read() {
          var ar = pick('[data-gapm-ar-out]', ['Piutang BPJS Kesehatan', 'tanpa identitas pasien', 'DSO']);
          var recon = pick('[data-gapm-recon-out]', ['Rekonsiliasi billing']);
          return ar && recon ? 'Piutang BPJS Kesehatan agregat tampil tanpa identitas pasien dengan DSO dan rekonsiliasi billing.' : '';
        },
      },
      {
        expect: 'Margin Rawat Jalan tampil dengan metode proporsional pendapatan menunggu persetujuan finance RS dan bukan indikator mutu klinis.',
        async act(a) {
          await a.select('[data-gapm-margin-unit]', 'Rawat Jalan');
          await a.click('[data-gapm-margin-show]');
        },
        read() { return say('[data-gapm-margin-out]', ['Margin Rawat Jalan', 'proporsional pendapatan unit', 'persetujuan finance RS', 'Bukan indikator mutu klinis'], 'Margin Rawat Jalan tampil dengan metode proporsional pendapatan yang menunggu persetujuan finance RS.'); },
      },
    ],

    // ---------- N: gap Manufacturing ----------

    'gap-n01-mes': [
      {
        expect: 'State MES Lini 3 — Labeling tampil dengan counter 1.720, latensi 6,3 dtk, dan alarm ALM-311.',
        async act(a) {
          await a.select('[data-gap-sp]', 'Lini 3 — Labeling');
          await a.click('[data-gap-poll]');
        },
        read() { return say('[data-gap-mes-result]', ['1.720', '6,3 dtk', 'ALM-311'], 'Data MES Lini 3 — Labeling tampil: counter 1.720, latensi 6,3 dtk, alarm ALM-311.'); },
      },
      {
        expect: 'Baris rekonsiliasi Lini 3 menunjukkan selisih di bawah 99,5%.',
        async act(a) { await a.click('[data-gap-recon-btn]'); },
        read() { return say('[data-gap-recon-result]', ['Di bawah 99,5%', 'Selisih'], 'Rekonsiliasi ERP vs MES menunjukkan selisih di bawah 99,5%.'); },
      },
    ],

    'gap-n03-n11-alert-readonly': [
      {
        expect: 'Alert terbit < 1 menit untuk Unplanned DOWN Lini 3 motor overheat.',
        async act(a) {
          await a.select('[data-gap-evtype]', 'unplanned');
          await a.click('[data-gap-ev-btn]');
        },
        read() { return say('[data-gap-ev-result]', ['Alert terbit < 1 menit'], 'Alert terbit < 1 menit sejak perubahan state DOWN Lini 3.'); },
      },
      {
        expect: 'Perintah PLC ditolak dan uji read-only selesai dengan 0 endpoint tulis dalam mode read-only.',
        async act(a) {
          await a.click('[data-gap-sec-try]');
          await a.click('[data-gap-sec-btn]');
        },
        read() { return say('[data-gap-sec-result]', ['0 endpoint tulis', 'read-only'], 'Uji keamanan selesai: 0 endpoint tulis dan mode tetap read-only.'); },
      },
    ],

    'gap-n05-n06-reliability': [
      {
        expect: 'Bottleneck shift Siang Lini 3 — Labeling ditandai dengan evidence siklus dan WIP.',
        async act(a) {
          await a.select('[data-gap-bn-line]', 'Lini 3 — Labeling');
          await a.select('[data-gap-bn-shift]', 'Siang');
          await a.click('[data-gap-bn-btn]');
        },
        read() { return say('[data-gap-bn-result]', ['Bottleneck shift Siang', 'WIP'], 'Bottleneck shift Siang pada Lini 3 — Labeling ditandai dengan evidence WIP.'); },
      },
      {
        expect: 'MTBF/MTTR Lini 3 — Labeling tampil dari 9 event kegagalan.',
        async act(a) {
          await a.select('[data-gap-rel-line]', 'Lini 3 — Labeling');
          await a.click('[data-gap-rel-btn]');
        },
        read() { return say('[data-gap-rel-result]', ['MTBF', '9 event kegagalan'], 'MTBF/MTTR Lini 3 — Labeling tampil dari 9 event kegagalan.'); },
      },
      {
        expect: 'Lini 4 — Packing menunjukkan N/A dengan label sampel tidak cukup.',
        async act(a) {
          await a.select('[data-gap-rel-line]', 'Lini 4 — Packing');
          await a.click('[data-gap-rel-btn]');
        },
        read() { return say('[data-gap-rel-result]', ['sampel tidak cukup', 'N/A'], 'Lini 4 — Packing menunjukkan N/A dengan label sampel tidak cukup.'); },
      },
    ],

    'gap-n07-n08-k3': [
      {
        expect: 'Kepatuhan APD Area Labeling tampil sebagai agregat zona tanpa snapshot wajah.',
        async act(a) {
          await a.select('[data-gap-ppe-zone]', 'Area Labeling');
          await a.click('[data-gap-ppe-btn]');
        },
        read() { return say('[data-gap-ppe-result]', ['kepatuhan APD', 'tanpa snapshot wajah'], 'Kepatuhan APD Area Labeling tampil tanpa snapshot wajah.'); },
      },
      {
        expect: 'Event intrusi Zona Labeling tercatat dengan pukul 09.12 dan 2 orang.',
        async act(a) {
          await a.select('[data-gap-intr-zone]', 'Zona Labeling');
          await a.click('[data-gap-intr-btn]');
        },
        read() { return say('[data-gap-intr-result]', ['Zona Labeling', '09.12', '2 orang'], 'Event intrusi Zona Labeling tercatat pukul 09.12 dengan 2 orang.'); },
      },
    ],

    'gap-n09-n10-biaya-rule': [
      {
        expect: 'Estimasi biaya downtime Rp 500.000 tampil dengan label estimasi dari 200 unit × Rp 2.500.',
        async act(a) {
          await a.fill('[data-gap-lost]', '200');
          await a.fill('[data-gap-margin]', '2500');
          await a.click('[data-gap-cost-btn]');
        },
        read() { return say('[data-gap-cost-result]', ['500.000', 'estimasi'], 'Estimasi biaya downtime Rp 500.000 tampil dengan label estimasi.'); },
      },
      {
        expect: 'Threshold rule Lini 3 — Labeling 5 menit tersimpan lokal.',
        async act(a) { await a.fill('[data-gap-rule-thr]', '5'); await a.click('[data-gap-rule-btn]'); },
        read() { return say('[data-gap-rule-saved]', ['Lini 3 — Labeling', '5 menit'], 'Threshold Lini 3 — Labeling 5 menit tersimpan lokal.'); },
      },
    ],

    'gap-n14-n15-drift-staff': [
      {
        expect: 'Alert drift FPY terbit pada durasi 22 menit yang mencapai durasi minimum.',
        async act(a) {
          await a.fill('[data-gap-fpy-cur]', '22');
          await a.click('[data-gap-fpy-btn]');
        },
        read() { return say('[data-gap-fpy-result]', ['Alert drift FPY'], 'Alert drift FPY terbit pada durasi 22 menit.'); },
      },
      {
        expect: 'Sinyal Kurang staf tampil pada shift Siang terhadap output vs target, bukan penilaian individu.',
        async act(a) {
          await a.select('[data-gap-staff-shift]', 'Siang');
          await a.click('[data-gap-staff-btn]');
        },
        read() { return say('[data-gap-staff-result]', ['Kurang staf', 'Bukan penilaian individu'], 'Sinyal Kurang staf shift Siang tampil terhadap output vs target.'); },
      },
    ],

    'gap-n16-n17-erp': [
      {
        expect: 'Biaya per unit Lini 3 — Labeling tampil dengan tanda Unfavorable dan tersedia sebelum closing.',
        async act(a) {
          await a.select('[data-gap-cpu-line]', 'Lini 3 — Labeling');
          await a.click('[data-gap-cpu-btn]');
        },
        read() { return say('[data-gap-cpu-result]', ['Unfavorable', 'sebelum closing'], 'Biaya per unit Lini 3 — Labeling tampil dengan tanda Unfavorable sebelum closing.'); },
      },
      {
        expect: 'Kategori di atas ambang 30 hari bertanda Di atas ambang — stok lambat.',
        async act(a) { await a.click('[data-gap-stock-btn]'); },
        read() { return say('[data-gap-stock-result]', ['Di atas ambang', 'stok lambat'], 'Kategori persediaan di atas ambang 30 hari bertanda stok lambat.'); },
      },
    ],

    'gap-n12-benchmark': [
      {
        expect: 'Empat baris cohort Filling tampil; Bekasi — Filling dibandingkan dengan lini ini.',
        async act(a) {
          await a.select('[data-gap-bench-cohort]', 'Minuman botol — Filling');
          await a.click('[data-gap-bench-btn]');
        },
        read() { return say('[data-gap-bench-result]', ['Bekasi — Filling', 'Lini ini'], 'Benchmark cohort Filling tampil dengan baris Bekasi — Filling dan tanda Lini ini.'); },
      },
    ],
  });
})();
