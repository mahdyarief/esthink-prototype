// js/core/document-brief.js — Brief dokumen per menu ESTHINK (Indonesian).
(function (global) {
  'use strict';
  var App = global.App || (global.App = {});
  function H() {
    if (typeof App.h === 'function') return App.h.apply(null, arguments);
    var out = '';
    for (var i = 0; i < arguments[0].length; i++) {
      out += arguments[0][i];
      if (i + 1 < arguments.length) out += String(arguments[i + 1] == null ? '' : arguments[i + 1]);
    }
    return { __html: out };
  }

  // FR letter -> satu section sumber (jangan daftar semua section).
  var SECTION_BY_LETTER = {
    'S': '§11.1', 'A': '§11.3', 'B': '§11.4', 'I': '§11.11',
    'M': '§11.15', 'N': '§11.16', 'O': '§11.17', 'P': '§11.18',
    'Q': '§11.19'
  };

  function frLetter(scopeDetail) {
    var m = String(scopeDetail || '').match(/FR-([A-Z])/);
    return m ? m[1] : null;
  }

  var descriptions = {
    "esthink-overview": "Mulai dari ringkasan kinerja untuk menentukan lokasi mana yang perlu diperiksa lebih dulu.",
    "esthink-liveops": "Periksa kondisi operasional saat ini dan cari lokasi yang membutuhkan bantuan.",
    "esthink-flow": "Ikuti arus pengunjung untuk menemukan area yang ramai atau jarang dikunjungi.",
    "esthink-queue": "Bandingkan waktu tunggu dengan lama pelayanan untuk mencari penyebab antrean.",
    "esthink-sales": "Berapa yang tersisa dari penjualan setelah biaya barang dikurangi? Berapa bagian pendapatan yang digunakan untuk membayar tenaga kerja?",
    "esthink-experience": "Bandingkan nilai kepuasan dengan komentar pelanggan. Periksa jumlah tanggapan sebelum menarik kesimpulan.",
    "esthink-benchmark": "Bandingkan lokasi dengan kelompok yang sejenis agar perbedaan kinerja lebih mudah ditafsirkan.",
    "esthink-x-hc-queue": "Periksa antrean pasien dan keterisian ruang untuk menentukan area yang perlu tambahan kapasitas.",
    "esthink-x-hc-flow": "Ikuti tahapan pelayanan pasien untuk menemukan titik tunggu terlama.",
    "esthink-x-hc-eff": "Bandingkan jumlah petugas dan penggunaan tempat tidur dengan beban pelayanan.",
    "esthink-x-mfg-live": "Lihat lini produksi yang berhenti dan periksa peringatan keselamatan kerja.",
    "esthink-x-mfg-oee": "Telusuri pengaruh waktu berhenti mesin terhadap efektivitas peralatan dan biaya produksi.",
    "esthink-x-bld-live": "Bandingkan jumlah pengguna gedung dengan pemakaian air dan listrik.",
    "esthink-x-bld-energy": "Periksa pemakaian energi dan biaya sewa untuk menilai biaya tiap ruang.",
    "esthink-x-bh-overview": "Mulai dari pendapatan, laba, dan kas untuk menentukan bagian keuangan yang perlu ditelusuri.",
    "esthink-x-bh-fin": "Periksa apakah kondisi keuangan usaha cukup kuat untuk memenuhi kewajibannya.",
    "esthink-x-bh-profit": "Bandingkan pendapatan dan biaya untuk melihat unit mana yang menghasilkan laba.",
    "esthink-x-bh-cash": "Periksa apakah kas dan modal kerja mencukupi untuk kegiatan sehari-hari.",
    "esthink-x-bh-growth": "Bandingkan pertumbuhan pendapatan dengan perubahan biaya dari waktu ke waktu.",
    "esthink-x-bh-coa": "Cocokkan akun pembukuan tiap unit dengan kategori laporan agar angka antarunit dapat dibandingkan.",
    "esthink-alerts": "Buka peringatan untuk melihat masalah dan tindakan yang disarankan sesuai bidang usaha.",
    "esthink-admin": "Periksa modul yang boleh digunakan oleh tiap lokasi berdasarkan lisensinya.",
    "esthink-connectors": "Cari sumber data yang ingin dihubungkan dan periksa konektor yang sesuai.",
    "esthink-domainpack": "Susun pilihan modul dan pengaturan yang sesuai dengan kebutuhan bidang usaha.",
    "esthink-bi-dash": "Pilih indikator yang ingin dipantau bersama dalam satu dasbor.",
    "esthink-bi-prep": "Periksa kolom, tipe data, dan nilai kosong sebelum menggunakan data dalam laporan.",
    "esthink-bi-pipeline": "Cari proses pembaruan data yang gagal untuk mengetahui mengapa angka laporan belum berubah.",
    "esthink-bi-model": "Tentukan hubungan antartabel agar data dari beberapa sumber dapat dibaca bersama.",
    "esthink-bi-metric": "Tetapkan rumus indikator agar setiap laporan menghitungnya dengan cara yang sama.",
    "esthink-bi-builder": "Pilih data dan tampilan yang membantu pembaca menjawab pertanyaan bisnis.",
    "esthink-bi-explore": "Ubah pengelompokan dan filter untuk menyelidiki pola sebelum menyusun laporan.",
    "esthink-bi-lineage": "Telusuri angka laporan hingga ke sumbernya dan periksa proses yang mengubah data tersebut.",
    "esthink-reports": "Tentukan laporan yang perlu dikirim, siapa penerimanya, dan kapan mereka membutuhkannya.",
    "chat": "Periksa sumber yang dirujuk dalam jawaban agar angka dapat dicocokkan dengan laporan asal.",
    "esthink-x-edge-pii": "Tentukan informasi pribadi yang perlu disamarkan sebelum data digunakan.",
    "esthink-x-edge-ot": "Periksa hubungan perangkat operasional dan sistem pengelola gedung dengan ESTHINK.",
    "esthink-x-edge-admin": "Periksa kondisi perangkat yang memproses data di lokasi operasional.",
    "esthink-x-edge-ldap": "Cocokkan akun dan grup pengguna dengan direktori organisasi.",
    "ticket-all": "Telusuri seluruh tiket untuk melihat masalah yang sudah dilaporkan.",
    "ticket-progress": "Pantau tiket yang sedang ditangani dan periksa perkembangan terakhir.",
    "ticket-mine": "Lihat tiket yang menjadi tanggung jawab Anda.",
    "ticket-reported": "Pantau tindak lanjut masalah yang Anda laporkan.",
    "ticket-group": "Periksa tiket yang menunggu penanganan tim Anda.",
    "location-hierarchy": "Susun lokasi berdasarkan wilayah dan cabang agar laporan dapat ditinjau per tingkat.",
    "topo-groups": "Kelompokkan pengguna berdasarkan tim atau departemen.",
    "users": "Periksa siapa yang dapat masuk dan fitur apa saja yang boleh mereka gunakan.",
    "integrations": "Tinjau hubungan aplikasi dengan sistem lain.",
    "esthink-pinned": "Pilih indikator yang ingin dipantau bersama dalam satu dasbor."
};
  function build(navId, scope, label) {
    var sales = navId === 'esthink-sales';
    var detail = scope && scope.detail || '';
    var section = sales ? '§11.8' : SECTION_BY_LETTER[frLetter(detail)];
    var refs = sales ? 'FR-F12 dan FR-F13 · Keduanya wajib' : detail.split(' · ').pop();
    var phase = !scope ? 'Menu tambahan' : scope.text === 'P1' ? 'Fase 1' :
      detail.startsWith('Menu P1') ? 'Pengembangan fase 2' : 'Fase 2';
    var source = section ? 'PRD ESTHINK Fase 2 · ' + section + ' · ' + refs :
      (scope ? 'Menu ini sudah ada di aplikasi. Belum ada tambahan fase 2 yang dipetakan di sini.' :
        'Belum ada rujukan khusus untuk menu ini dalam pemetaan fase 2.');
    function block(title, text) {
      return H`<section><h3 style="font-size:15px;margin:0 0 4px;font-weight:650">${title}</h3><p style="margin:0">${text}</p></section>`;
    }
    var body = sales ? [
      block('Berapa margin kotor tiap gerai?', 'Misalnya, penjualan bersih Rp10 juta dan harga pokok penjualan (HPP) Rp6 juta. Margin kotornya Rp4 juta, atau 40% dari penjualan. Jika HPP belum tersedia, tabel menampilkan N/A. Artinya margin belum bisa dihitung.'),
      block('Berapa porsi biaya tenaga kerja?', 'Jika total biaya tenaga kerja Rp2 juta dari penjualan bersih Rp10 juta, porsinya 20%. Angka ini mencakup seluruh tim di gerai. Gaji masing-masing orang tetap rahasia.'),
      block('Yang bisa Anda coba', 'Pilih gerai dan periode, lalu lihat tabel Margin Kotor per Outlet & Biaya SDM Agregat per Jam. Data contoh menunjukkan persentase biaya selama periode itu dan biaya dalam rupiah per jam. Persentase untuk tiap jam belum tersedia.'),
      block('Apakah sudah ada di aplikasi?', 'Kami belum menemukan kedua metrik ini dalam kode antarmuka aplikasi yang kami periksa. Kami belum memeriksa apakah server sudah menghitungnya.')
    ] : '';
    return H`<div style="display:grid;gap:18px;font-size:14px;line-height:1.6;overflow-wrap:anywhere">
      <span class="badge" style="justify-self:start">${phase}</span>
      <p style="margin:0;font-size:16px;font-weight:550">${descriptions[navId] || 'Panduan untuk ' + label + ' belum tersedia.'}</p>
      ${body}
      <footer style="border-top:1px solid var(--border-base);padding-top:12px;font-size:13px">
        <strong>Rujukan</strong><div>${source}</div>
        ${section ? H`<details><summary style="cursor:pointer">Detail dokumen</summary>ESTHINK_PRD_EXPANSION_V1.md${sales ? H`<br>FR-F12 · Margin kotor per gerai<br>FR-F13 · Persentase biaya tenaga kerja per gerai dan per jam<br>Versi aplikasi yang diperiksa · d29e5853` : ''}</details>` : ''}
      </footer></div>`;
  }
  App.documentBrief = { build: build };
})(window);
