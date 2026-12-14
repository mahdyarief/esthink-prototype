// ESTHINK fase 2 (ekspansi) — bab demo platform. Side-effect module: mendorong
// bab ke (window.ETChapters ||= []). Tanpa import antar-module (hindari lingkaran).
// Sukses langkah hanya dari handler halaman nyata via CustomEvent 'et:success'.
(window.ETChapters ||= []).push(
  {
    id: 'xplat-domainpack',
    group: 'Platform — Domain Pack',
    title: 'Pratinjau modul: kuota penuh ditolak, add-on menerima',
    goal: 'Buka pratinjau modul Healthcare, coba tambah RS keempat tanpa add-on sampai ditolak kuota, lalu terima dengan satu add-on simulasi.',
    role: 'Pengguna perusahaan KRI',
    email: 'store@kri.test',
    prerequisite: 'Tidak ada. Pratinjau adalah simulasi lokal: tidak mengubah hak lisensi nyata atau menu global. Kuota awal semua modul 3 dari 3.',
    fr: ['FR-A15', 'FR-A16', 'FR-A17'],
    outcome: 'Modul Healthcare tampil dengan alias RS/Klinik dan format RS Tipe A; site keempat ditolak tanpa add-on, lalu diterima memakai satu add-on.',
    startRoute: 'esthink-domainpack',
    steps: [
      { instruction: 'Klik tab Pratinjau Modul (Simulasi). Empat modul tampil, masing-masing 3 dari 3 termasuk.', target: '[data-va3-tab="preview"]', event: 'xplat-dp-tab' },
      { instruction: 'Pada Pilih modul, klik Healthcare. Label menu menjadi Intelligence › Healthcare — RS/Klinik dan Format menjadi RS Tipe A dengan cohort RS A.', target: '[data-dp-preview-module="healthcare"]', event: 'xplat-dp-module' },
      { instruction: 'Isi Nama rs/klinik baru dengan Outlet Tambahan. Biarkan Tanpa add-on terpilih, lalu klik Tambah rs/klinik ke pratinjau. Pesan Ditolak kuota 3 harus muncul dan jumlah tetap 3.', target: '[data-dp-preview-addsite]', event: 'xplat-dp-quota-full' },
      { instruction: 'Pilih Dengan add-on (simulasi). Satu add-on hanya menutup satu site tambahan pada modul ini.', target: '[data-dp-preview-addon="yes"]', event: 'xplat-dp-addon' },
      { instruction: 'Klik lagi Tambah rs/klinik ke pratinjau. Pesan Diterima (simulasi) harus muncul, terpakai 4, dan add-on kini habis.', target: '[data-dp-preview-addsite]', event: 'xplat-dp-addsite-ok' },
    ],
  },
  {
    id: 'xplat-connectors',
    group: 'Platform — Konektor',
    title: 'Verifikasi konektor SIMRS: filter, detail, coba ulang, dedup',
    goal: 'Saring registry ke konektor SIMRS, buka detail read-only-nya, lalu jalankan simulasi coba ulang dan dedup tanpa menulis ke sumber.',
    role: 'Pengguna perusahaan KRI',
    email: 'store@kri.test',
    prerequisite: 'Tidak ada. Registry dan simulasi adalah contoh fiktif lokal; tidak ada data yang ditulis ke SIMRS atau perangkat mana pun.',
    fr: ['FR-B13', 'FR-B15', 'FR-M01'],
    outcome: 'Detail SIMRS tampil read-only dengan mapping RS Contoh — Jakarta dan rekonsiliasi 99,0%; hasil coba ulang dan dedup simulasi tampil di panel.',
    startRoute: 'esthink-connectors',
    steps: [
      { instruction: 'Pada Cari konektor, isi SIMRS. Registry menyaring ke konektor SIMRS — Rekam Medis & Kunjungan (HL7 FHIR R4, read-only).', target: '[data-reg-q]', event: 'xplat-conn-filter' },
      { instruction: 'Klik Detail pada baris SIMRS. Panel menampilkan pemilik Tim Integrasi Kesehatan, mapping Loket Pendaftaran, dan rekonsiliasi 1.271 dari 1.284 kunjungan.', target: '[data-conn-detail="simrs"]', event: 'xplat-conn-detail' },
      { instruction: 'Di panel, klik Jalankan simulasi retry. Hasil simulasi harus menyebut backoff otomatis dan duplikat tetap dibuang.', target: '[data-conn-sim-retry="simrs"]', event: 'xplat-conn-sim-retry' },
      { instruction: 'Klik Jalankan simulasi dedup. Hasil harus menyebut 42 event duplikat diperiksa/dibuang dan jumlah rekonsiliasi tidak berubah.', target: '[data-conn-sim-dedup="simrs"]', event: 'xplat-conn-sim-dedup' },
    ],
  },
  {
    id: 'xplat-sales-margin',
    group: 'Platform — Sales & Margin',
    title: 'Margin kotor dan biaya SDM per jam: F&B lalu Retail',
    goal: 'Buka tampilan F&B, lalu kembali ke Retail dan periksa margin kotor per outlet serta biaya SDM agregat per jam sesuai filter.',
    role: 'Pengguna perusahaan KRI',
    email: 'store@kri.test',
    prerequisite: 'Tidak ada. Angka keuangan adalah contoh simulasi fiktif; OUT-03 dan OUT-06 tidak punya HPP contoh.',
    fr: ['FR-F12', 'FR-F13'],
    outcome: 'F&B memakai Bill-to-Visitor Ratio dengan N/A pada Bistro Senopati; Retail menampilkan margin Grand Indonesia Supermarket sebagai N/A (HPP tidak tersedia) dan kolom SDM agregat per jam.',
    startRoute: 'esthink-sales',
    steps: [
      { instruction: 'Klik F&B di kanan atas. KPI menjadi Bill-to-Visitor Ratio, tabel Order Mode tampil, dan Bistro Senopati menunjukkan margin N/A karena HPP contohnya kosong.', target: '[data-action="intel-domain"][data-id="fnb"]', event: 'xplat-fnb-domain' },
      { instruction: 'Klik Retail untuk kembali. Pada tabel Margin Kotor per Outlet & Biaya SDM Agregat per Jam, Grand Indonesia Supermarket harus bertuliskan HPP tidak tersedia dan N/A; outlet lain menampilkan margin % dan SDM agregat/jam.', target: '[data-action="intel-domain"][data-id="retail"]', event: 'xplat-retail-domain' },
    ],
  },
);
