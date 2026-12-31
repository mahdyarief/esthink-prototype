// ESTHINK fase 2 (Studio + Reports) — guided chapter definitions.
// Side-effect module: pushes chapter objects into (window.ETChapters ||= []).
// No imports (avoid circular dependencies). Step success comes only from real
// page handlers via CustomEvent 'et:success' with the event detail named here.
// Reports chapter is the FR-S04 expansion scheduling surface (Epic K FR-K01-07
// are baseline, so no K-only chapter); no real delivery or public link.
// Menyusun alur di Data Preparation memerlukan layar minimal 1024 px. Dipakai juga
// oleh journeys.js dan actions/studio.js.
window.ETNarrow = window.matchMedia('(max-width:1023px)').matches;
(window.ETChapters ||= []).push(
  {
    id: 'studio-prep',
    group: 'Analytics Studio',
    title: 'Unggah dataset, catat ke registri, tambah langkah filter',
    goal: 'Unggah CSV contoh dari browser, catat baris valid ke registri dataset lokal, lalu tambah langkah Filter baris pada pipeline terpilih tanpa menulis balik ke sumber.',
    role: 'Pengguna perusahaan KRI',
    email: 'store@kri.test',
    prerequisite: "Masuk sebagai store@kri.test (demo-user). Pipeline awal terpilih adalah pipeline pertama yang tampil. Berkas contoh: outlet_id,tanggal,kategori,jumlah dengan baris O-KGF,2026-11-01,Elektronik,12 dan O-KMG,2026-11-01,F&B,30. Kolom outlet_id dikenali sebagai kolom site yang sah.",
    fr: ['FR-S07', 'FR-S08', 'FR-S15'],
    outcome: 'Validasi lokal menunjukkan 2 baris valid, dataset tercatat di registri lokal, dan satu langkah Filter baris muncul di alur pipeline.',
    startRoute: 'esthink-bi-prep',
    steps: [
      { instruction: 'Klik Unggah data, lalu Unggah dataset (CSV/XLSX), dan pilih berkas CSV berisi header outlet_id,tanggal,kategori,jumlah dan baris O-KGF,2026-11-01,Elektronik,12 serta O-KMG,2026-11-01,F&B,30. Tunggu hasil validasi lokal tampil dengan 2 baris valid. Berkas hanya dibaca di browser ini.', target: '[data-bi-prep-upload], [popovertarget="bi-prep-data"]', event: 'studio-prep-upload-validated' },
      { instruction: 'Klik Catat ke registri dataset pada kartu Hasil validasi lokal. Dataset tercatat sebagai contoh simulasi; mengunggah berkas yang sama lagi tidak menambah baris (idempoten).', target: '[data-bi-prep-commit]', event: 'studio-dataset-registered' },
      { instruction: 'Klik tombol + di sisi kanan langkah yang terpilih, lalu pilih Filter baris. Satu langkah filter baru harus muncul di alur. Keterangan Perlu diperbaiki wajar karena syarat filternya belum diisi.', target: '[data-bi-prep-addstep="filter"], [popovertarget="bi-prep-add"]', event: 'studio-prep-step-added' },
    ],
  },
  {
    id: 'studio-cabang-mart',
    group: 'Analytics Studio',
    title: 'Gabungkan data tiga cabang sampai menjadi dashboard',
    goal: 'Gabungkan penjualan dari tiga database cabang, bersihkan datanya, ringkas per outlet per hari, tampilkan di dashboard, lalu telusuri angkanya kembali ke cabang asal.',
    role: 'Pengguna perusahaan KRI',
    email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Gunakan layar dengan lebar minimal 1024 px karena alur disusun di kanvas. Data ketiga cabang adalah contoh dan semua koneksi disimulasikan.',
    fr: ['FR-S01', 'FR-S08', 'FR-S09', 'FR-S10'],
    outcome: 'Data tiga cabang menjadi 350 transaksi bersih dan 150 baris ringkasan harian. Dashboard menampilkan pendapatan Rp168.678.000 dalam bentuk ringkas, dan Lineage Explorer menunjukkan jalurnya sampai DB Cabang 1, 2, dan 3.',
    startRoute: 'esthink-bi-prep',
    steps: [
      { instruction: 'Klik Pipeline baru, lalu Templat: Gabungkan cabang ke ODS. Alur dengan tiga sumber cabang harus muncul, dan langkah Tujuan menampilkan 350 baris.', target: '[data-bi-prep-from="cabang-ods"], [popovertarget="bi-prep-new"]', event: 'studio-flow-created' },
      { instruction: 'Klik langkah Hapus duplikat pada alur untuk melihat jumlah baris yang dibuang. Lalu klik Uji coba. Hasilnya harus menyebut 376 baris dibaca dan 350 baris keluar, tanpa mengubah tabel tujuan.', target: '[data-bi-prep-test]', event: 'studio-flow-tested' },
      { instruction: 'Klik Terbitkan. Status di bawah nama pipeline harus berubah menjadi Terbit versi 1.', target: '[data-bi-prep-publish]', event: 'studio-flow-published' },
      { instruction: 'Klik Jalankan. Pesan hasil harus menyebut 350 baris ditulis ke DB Analitik. Status Sebagian berarti ada baris yang ditolak karena nilainya salah atau kode outletnya tidak dikenal.', target: '[data-bi-prep-run]', event: 'studio-flow-ran' },
      { instruction: 'Klik Pipeline baru, lalu Templat: ODS ke Mart Sales. Alur ini meringkas transaksi per outlet per hari, dan langkah Tujuan menampilkan 150 baris.', target: '[data-bi-prep-from="ods-sales"], [popovertarget="bi-prep-new"]', event: 'studio-flow-created' },
      { instruction: 'Klik Terbitkan untuk alur ODS ke Mart Sales.', target: '[data-bi-prep-publish]', event: 'studio-flow-published' },
      { instruction: 'Klik Jalankan. Pesan hasil harus menyebut 150 baris menjadi model "ODS ke Mart Sales".', target: '[data-bi-prep-run]', event: 'studio-flow-ran' },
      { instruction: 'Klik Report Builder pada baris langkah di atas. Pilih model ODS ke Mart Sales, isi nama Sales Cabang, pilih metrik Pendapatan cabang, lalu klik Buat draf & buka editor. Di panel Jenis visual, pilih Kartu KPI. Kartu harus menampilkan Rp168,7 jt. Klik Simpan draf.', target: '[data-bi-save-draft], [data-bi-step="esthink-bi-builder"]', event: 'studio-dashboard-draft-saved' },
      { instruction: 'Klik Terbitkan dan konfirmasi. Pada dashboard yang terbuka, klik Asal angka di kartu Pendapatan cabang. Jalurnya harus sampai ke DB Cabang 1, 2, dan 3. Terakhir, klik Ekspor lineage (CSV).', target: '[data-bi-lineage-export], [data-bi-origin], [data-bi-publish]', event: 'studio-lineage-exported' },
    ],
  },
  {
    id: 'studio-metric',
    group: 'Analytics Studio',
    title: 'Buat metrik Draft lalu Reviewed; pengesahan hanya oleh akun berhak',
    goal: 'Buat metrik turunan Pendapatan per Pengunjung Uji dari metrik dasar Pendapatan dibagi Pengunjung, simpan sebagai Draft, tandai Reviewed, lalu perhatikan pembuat tidak dapat mensertifikasi metriknya sendiri. Kembalikan metrik contoh Konversi (bawaan, tanpa pembuat) ke Draft, tandai Reviewed, lalu Sertifikasi sebagai akun Organization Admin.',
    role: 'Pengguna perusahaan KRI',
    email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (Organization Admin pengguna perusahaan KRI). Formulir awal (tombol Metrik turunan baru): Metrik A Pendapatan, Operasi bagi, Metrik B Pengunjung, Skala 1, Format Rupiah. Catatan metode terisi otomatis dan pembagi Pengunjung tidak nol, jadi gerbang Reviewed/Certified lolos. Id metrik baru unik (bukan dari nama). Metrik contoh Konversi bawaan tidak punya pembuat sehingga boleh disertifikasi akun Organization Admin.',
    fr: ['FR-S05', 'FR-S06', 'FR-S11'],
    outcome: 'Baris metrik Pendapatan per Pengunjung Uji mencapai Draft v1 lalu Reviewed v2 dengan catatan sertifikasi oleh akun lain (tombol Sertifikasi tidak tampil untuk pembuatnya). Metrik contoh Konversi kembali Certified sesudah dikembalikan ke Draft, ditandai Reviewed, dan disertifikasi.',
    startRoute: 'esthink-bi-metric',
    steps: [
      { instruction: 'Klik Metrik turunan baru, lalu isi Nama metrik dengan Pendapatan per Pengunjung Uji. Biarkan Metrik A Pendapatan, Operasi bagi, Metrik B Pengunjung, Skala 1, dan Format Rupiah. Lalu klik Simpan sebagai Draft.', target: '[data-bi-metric-new][aria-expanded="false"], [data-bi-metric-save]', event: 'studio-metric-draft-saved' },
      { instruction: 'Pada detail baris Pendapatan per Pengunjung Uji, klik Tandai Reviewed. Catatan metode sudah terisi otomatis dan validasi pembagi harus lolos. Tombol Sertifikasi harus tidak tampil dan detail menyebut sertifikasi oleh akun lain.', target: '[data-bi-metric-review^="m-"], [data-bi-metric-open^="m-"][aria-expanded="false"]', event: 'studio-metric-reviewed' },
      { instruction: 'Cari Konversi, buka baris metrik contoh Konversi (bawaan tanpa pembuat), klik Ubah ke Draft dan konfirmasi, lalu klik Tandai Reviewed. Metrik contoh ini milik contoh bawaan, jadi boleh disahkan akun yang berhak.', target: '[data-bi-metric-open="konversi"][aria-expanded="false"], [data-bi-metric-todraft="konversi"]', event: 'studio-metric-reviewed' },
      { instruction: 'Pada detail Konversi yang berstatus Reviewed, klik Sertifikasi. Status harus berubah Certified dan detail menyatakan metrik dapat dipakai di rule/alert, report resmi, dan Business Health.', target: '[data-bi-metric-certify="konversi"], [data-bi-metric-open="konversi"][aria-expanded="false"]', event: 'studio-metric-certified' },
    ],
  },
  {
    id: 'studio-pipeline-lineage',
    group: 'Analytics Studio',
    title: 'Lihat detail pipeline gagal, coba ulang, lalu telusuri lineage',
    goal: 'Buka detail kegagalan pipeline Absensi staf (HRIS), coba ulang sampai status Sukses, lalu telusuri asal angka pada Lineage Explorer dan unduh ekspor lineage CSV lokal.',
    role: 'Pengguna perusahaan KRI',
    email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Baris gagal contoh: Absensi staf (HRIS), 29 Nov 2026 02:00, error koneksi timeout. Sesudah coba ulang, baris itu menjadi Sukses dan label stale hilang.',
    fr: ['FR-S09', 'FR-S10'],
    outcome: 'Detail kegagalan tampil, coba ulang mengubah status menjadi Sukses, lineage menyorot jalur metrik Pendapatan, dan berkas lineage.csv terunduh.',
    startRoute: 'esthink-bi-pipeline',
    steps: [
      { instruction: 'Pada baris Absensi staf (HRIS) berstatus Gagal tanggal 29 Nov 2026 02:00, klik Detail. Detail harus memuat error koneksi dan dampak dashboard stale.', target: '[data-bi-mon-detail="3"]', event: 'studio-pipeline-detail-opened' },
      { instruction: 'Klik Coba ulang sekarang pada detail yang terbuka. Status baris itu harus berubah Sukses dan tombol Coba ulang pada detail itu hilang.', target: '[data-bi-mon-retry="3"]', event: 'studio-pipeline-retried' },
      { instruction: 'Buka halaman Lineage Explorer dari Analytics Studio. Halaman ini menunjukkan kolom Sumber, Tabel & pipeline, Dataset, Metrik, dan Widget.', route: 'esthink-bi-lineage' },
      { instruction: 'Pada kolom Metrik, klik simpul Pendapatan. Jalur terkaitnya tersorot dan varian lineage lain meredup.', target: '[data-bi-lineage-node="m:pendapatan"]', event: 'studio-lineage-highlighted' },
      { instruction: 'Klik Ekspor lineage (CSV). Berkas lineage.csv dengan kolom dari dan ke harus terunduh dari browser.', target: '[data-bi-lineage-export]', event: 'studio-lineage-exported' },
    ],
  },
  {
    id: 'studio-share-schedule',
    group: 'Analytics Studio',
    title: 'Terapkan berbagi per peran, jadwalkan dashboard, buat salinan',
    goal: 'Terapkan pengaturan berbagi per peran ke draf tanpa tautan publik, jadwalkan dashboard bawaan Mingguan Senin 08:00 untuk satu penerima lewat dialog Jadwalkan, lalu buat salinan dashboard yang dapat diedit tanpa mengubah asalnya.',
    role: 'Pengguna perusahaan KRI',
    email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Panel berbagi dan salinan berada di bagian "Simulasi untuk demo" paling bawah Report Builder. Jadwal dibuat dari dialog Jadwalkan pada tampilan dashboard (Analytics Studio › Dashboard) untuk dashboard bawaan tanpa metrik Draft. Tidak ada email nyata yang dikirim.',
    fr: ['FR-S03', 'FR-S04', 'FR-S11'],
    outcome: 'Pesan pengaturan berbagi diterapkan tampil, jadwal dashboard tersimpan untuk satu penerima, dan draf menjadi salinan yang dapat diedit dengan asal tetap utuh.',
    startRoute: 'esthink-bi-builder',
    steps: [
      { instruction: 'Buka bagian "Simulasi untuk demo" di paling bawah halaman. Pada panel Bagikan per peran (pratinjau penerima), biarkan pilihan peran yang tampil apa adanya, lalu klik Terapkan pengaturan berbagi ke draf. Tidak ada tautan publik yang dibuat dan penerima tetap harus masuk sesuai perannya.', target: '[data-bi-demo-sim]:not([open]) > summary, [data-bi-share-apply]', event: 'studio-dashboard-share-applied' },
      { instruction: 'Buka halaman Dashboard Analytics Studio untuk memilih dashboard bawaan yang akan dijadwalkan.', route: 'esthink-bi-dash' },
      { instruction: 'Buka dashboard bawaan "Kinerja Outlet · Retail & F&B" (tanpa metrik Draft), klik Jadwalkan, isi Frekuensi Mingguan, Hari Senin, Jam 08:00, tambah penerima ops@kri.test, lalu klik Simpan jadwal.', target: '[data-bi-open-dash="dash-kinerja"]', event: 'studio-dashboard-schedule-saved' },
      { instruction: 'Kembali ke Report Builder untuk membuat salinan dashboard yang dapat diedit.', route: 'esthink-bi-builder' },
      { instruction: 'Buka bagian "Simulasi untuk demo", lalu klik Duplikat sebagai salinan yang dapat diedit pada kartu Salinan dashboard. Panel menyatakan Anda mengedit salinan dan dashboard asal tetap utuh.', target: '[data-bi-demo-sim]:not([open]) > summary, [data-bi-clone-dash]', event: 'studio-dashboard-cloned' },
    ],
  },
  {
    id: 'studio-reports-schedule',
    group: 'Reports & Penjadwalan',
    title: 'Jadwalkan laporan mingguan lalu jeda dan lanjutkan jadwal contoh',
    goal: 'Simpan jadwal laporan Weekly Performance Report Mingguan 09:45 WIB untuk peran terbatas, lalu jeda dan lanjutkan jadwal harian contoh. Ini permukaan penjadwalan FR-S04; tidak ada pengiriman nyata dan tidak ada tautan publik.',
    role: 'Pengguna perusahaan KRI',
    email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Jadwal contoh awal: Daily Operations Report Harian 06:00 WIB untuk Outlet Manager berstatus Aktif (id local-1). Formulir jadwal lokal berada di kartu Jadwalkan laporan (lokal).',
    fr: ['FR-S04', 'FR-S11'],
    outcome: 'Baris jadwal baru 09:45 tampil dan status formulir menyatakan ditambahkan lokal saja. Jadwal local-1 berubah Jeda lalu Aktif kembali. Halaman tetap menandai laporan sebagai draf yang perlu review.',
    startRoute: 'esthink-reports',
    steps: [
      { instruction: 'Pada formulir Jadwalkan laporan (lokal): pilih Laporan Weekly Performance Report, Frekuensi Mingguan, Waktu 09:45, Zona waktu WIB (UTC+7), dan Peran penerima Eksekutif. Lalu klik Simpan jadwal lokal. Penerima dibatasi pada peran terpilih dan tidak ada alamat email yang dipakai.', target: '[data-testid="rp-schedule-form"] button[type="submit"]', event: 'reports-schedule-saved' },
      { instruction: 'Pada baris Daily Operations Report Harian 06:00 di tabel Jadwal tersimpan di halaman ini, klik Jeda. Status baris itu harus berubah Jeda.', target: '[data-testid="rp-schedule-row"][data-id="local-1"] [data-action="rp-pause"]', event: 'reports-schedule-paused' },
      { instruction: 'Pada baris Daily Operations Report yang sama, klik Lanjutkan. Status baris itu harus kembali Aktif.', target: '[data-testid="rp-schedule-row"][data-id="local-1"] [data-action="rp-resume"]', event: 'reports-schedule-resumed' },
    ],
  },
);

// Di layar sempit bab pertama menguji pipeline yang sudah ada, bukan menambah langkah.
if (window.ETNarrow) {
  const prep = window.ETChapters.find((c) => c.id === 'studio-prep');
  Object.assign(prep, {
    title: 'Unggah dataset, catat ke registri, uji pipeline',
    goal: 'Unggah CSV contoh dari browser, catat baris valid ke registri dataset lokal, lalu uji pipeline terpilih tanpa mengubah tabel tujuannya.',
    outcome: 'Validasi lokal menunjukkan 2 baris valid, dataset tercatat di registri lokal, dan uji coba pipeline menampilkan jumlah baris yang dibaca dan keluar.',
    steps: prep.steps.slice(0, 2).concat({ instruction: 'Klik Uji coba. Hasilnya menampilkan jumlah baris yang dibaca dan keluar, dan tabel tujuan tidak diubah. Menambah langkah memerlukan layar minimal 1024 px.', target: '[data-bi-prep-test]', event: 'studio-flow-tested' }),
  });
  window.ETChapters.find((c) => c.id === 'studio-cabang-mart').steps[0].instruction = 'Bab ini memerlukan layar minimal 1024 px karena alur disusun di kanvas. Buka bab ini di laptop atau layar yang lebih lebar.';
}
