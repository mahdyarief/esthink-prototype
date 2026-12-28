// ESTHINK fase 2 — bab demo FR-I14, FR-S12, FR-S13 (BI).
// Modul efek samping: mendorong bab ke (window.ETChapters ||= []). Tanpa
// import antar-module (hindari lingkaran). Sukses hanya dari handler
// halaman nyata via CustomEvent 'et:success'.
// - FR-I14: AI Chat lokal di esthink-reports memakai sitasi laporan nyata.
// - FR-S12: Explore di esthink-bi-explore (pivot/filter; menyimpan hanya
//   lewat tombol Simpan ke dashboard) + ekspor CSV kondisi saat ini.
// - FR-S13: SQL di esthink-bi-question. SELECT dijalankan oleh simulasi
//   Question (parseSelect/runQuestion) atas data contoh; perintah lain
//   ditolak dengan alasan. Memakai analyst@kri.test karena hanya peran
//   Data Analyst yang boleh menulis SQL.
(window.ETChapters ||= []).push(
  {
    id: 'gap-i14-chat', group: 'Analytics Studio — AI Chat', title: 'Tanya AI Chat: tanpa metrik ditolak, pengunjung tersitasi',
    goal: 'Pada Reports & Penjadwalan, AI Chat menjawab pertanyaan metrik dari laporan terpilih (Daily Operations Report): pertanyaan tanpa metrik ditandai tidak terverifikasi tanpa sitasi, lalu pertanyaan pengunjung dijawab dengan sitasi laporan nyata dalam cakupan outlet.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Buka Reports & Penjadwalan; laporan terpilih awal adalah Daily Operations Report. AI Chat adalah simulasi lokal: jawaban hanya dibangun dari baris/KPI laporan yang tampil (contoh fiksi), tidak ada model AI eksternal dan tidak ada data produksi.',
    fr: ['FR-I14'],
    outcome: 'Percobaan pertama menunjukkan label tidak terverifikasi tanpa sitasi dan langkah tidak maju. Pertanyaan pengunjung kemudian menunjukkan total pengunjung laporan terpilih beserta sitasi laporan nyata (Sumber: Vision + POS … · contoh fiksi).',
    startRoute: 'esthink-reports',
    steps: [
      { instruction: 'Pertama, pada kartu AI Chat laporan (simulasi lokal) isi Pertanyaan dengan cuaca hari ini lalu klik Tanyakan (simulasi). Pesan tidak terverifikasi harus tampil tanpa sitasi dan langkah tidak maju. Kedua, isi Pertanyaan dengan Berapa total pengunjung? lalu klik lagi Tanyakan (simulasi). Jawaban harus memuat total pengunjung Daily Operations Report dan sitasi Sumber: Vision + POS.', target: '[data-testid="rp-chat-ask"]', event: 'gap-i14-cited' },
    ],
  },
  {
    id: 'gap-i-s12-explore', group: 'Analytics Studio — Explore', title: 'Pivot Pendapatan per Region, filter satu outlet, ekspor CSV',
    goal: 'Di Explore, kelompokkan Pendapatan per Region, lalu saring ke satu outlet tanpa menyimpan apa pun. Terakhir ekspor CSV: isinya mengikuti pilihan yang terlihat dan hak akses outlet akun.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Buka Explore (Analytics Studio). Model data awal Kinerja Outlet (Retail & F&B). Grafik dipilih otomatis, dan ukuran bisa ditambah sampai lima. Explore baru menyimpan bila Anda menekan Simpan ke dashboard; bab ini tidak memerlukannya. Angka adalah data contoh lokal 1–25 Nov 2026.',
    fr: ['FR-S12'],
    outcome: 'Grafik dan tabel menunjukkan Pendapatan per Region (Jakarta, Surabaya, Bandung). Setelah filter Kelapa Gading Flagship, hanya tersisa satu baris, Jakarta, berisi pendapatan outlet itu. Ekspor CSV terunduh (explore.csv) dan langkah selesai.',
    startRoute: 'esthink-bi-explore',
    steps: [
      { instruction: 'Pada Baris pilih Region, dan pastikan ukuran pertama adalah Pendapatan. Lalu ganti Semua outlet menjadi Kelapa Gading Flagship. Hasilnya harus tinggal satu baris. Terakhir klik Ekspor CSV. Ekspor dengan pilihan lain tetap mengunduh, tetapi tidak memajukan langkah.', target: '[data-bi-explore-export]', event: 'gap-i-s12-exported' },
    ],
  },
  {
    id: 'gap-i-s13-sql-sim', group: 'Analytics Studio — SQL (simulasi)', title: 'SQL di Question: SELECT dijalankan, perintah lain ditolak',
    goal: 'Di Question, jalankan satu perintah SELECT sebagai Data Analyst. Lalu buktikan bahwa perintah selain SELECT ditolak beserta alasannya. SQL dibaca di browser dan dihitung dari data contoh, tidak dikirim ke database.',
    role: 'Data Analyst KRI', email: 'analyst@kri.test',
    prerequisite: 'Masuk sebagai analyst@kri.test (demo-user). SQL hanya terbuka untuk peran Data Analyst dengan akses seluruh outlet. Akun lain, misalnya store@kri.test, hanya melihat Query builder dan alasannya.',
    fr: ['FR-S13'],
    outcome: 'Pratinjau SELECT menampilkan 100 baris pengunjung per outlet per tanggal. Perintah DELETE ditolak dengan alasan hanya SELECT yang diizinkan, tanpa baris hasil.',
    startRoute: 'esthink-bi-question',
    steps: [
      { instruction: 'Klik Question baru, lalu buka tab SQL. Contoh perintah SELECT sudah terisi dari tabel Kunjungan per zona. Klik Jalankan pratinjau. Tabel pengunjung per outlet per tanggal harus tampil.', target: '[data-q-new], [data-q-tab="sql"][aria-selected="false"], [data-q-run]', event: 'gap-i-s13-sql-ran' },
      { instruction: 'Ganti isi kotak Query SQL dengan DELETE FROM kunjungan_zona_harian, lalu klik Jalankan pratinjau. Pratinjau harus menolak perintah itu dengan alasan hanya SELECT yang diizinkan, tanpa baris hasil.', target: '[data-q-run]', event: 'gap-i-s13-sql-rejected' },
    ],
  },
);
