// ESTHINK fase 2 — bab demo FR-I14, FR-S12, FR-S13 (BI).
// Modul efek samping: mendorong bab ke (window.ETChapters ||= []). Tanpa
// import antar-module (hindari lingkaran). Sukses hanya dari handler
// halaman nyata via CustomEvent 'et:success'.
// - FR-I14: AI Chat lokal di esthink-reports memakai sitasi laporan nyata.
// - FR-S12: Explore di esthink-bi-explore (pivot/filter tanpa simpan
//   dashboard) + ekspor CSV kondisi saat ini.
// - FR-S13: SQL read-only DIMODELKAN sebagai simulasi lokal bertanda
//   jelas terhadap contoh sintetis: tanpa eksekusi SQL nyata, tanpa
//   eval, tanpa perubahan auth/peran. store@kri.test bukan Data
//   Analyst, jadi editor terkunci dan percobaan tetap ditolak+teraudit.
//   Tombol Contoh Data Analyst menjalankan perhitungan SELECT sintetis
//   canned saja (bukan elevasi peran/data) dan memancarkan sukses
//   khusus setelah uji terkunci nyata.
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
    goal: 'Di Explore, ubah Baris menjadi Region dan Ukuran tetap Pendapatan (pivot ad-hoc atas metrik ter-govern tanpa menyimpan dashboard), lalu filter Outlet ke Kelapa Gading Flagship. Terakhir ekspor CSV kondisi saat ini: hasil ekspor mengikuti pivot/filter yang terlihat dan izin baris per site.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Buka Explore (Analytics Studio). Model data awal Kinerja Outlet (Retail & F&B). Pivot/filter ini ad-hoc: Explore tidak menyimpan dashboard baru. Ekspor mengikuti kondisi saat ini dan keamanan baris per site; angka adalah data contoh lokal 1–25 Nov 2026.',
    fr: ['FR-S12'],
    outcome: 'Tabel pivot menunjukkan Pendapatan per Region (judul kartu berubah, baris Jakarta/Surabaya/Bandung). Setelah filter Kelapa Gading Flagship, tabel menyusut ke satu baris dengan angka yang sama seperti baris outlet tersebut pada pivot sebelumnya. Ekspor CSV kondisi saat ini terunduh (explore.csv) dan langkah selesai.',
    startRoute: 'esthink-bi-explore',
    steps: [
      { instruction: 'Pertama, pada Baris pilih Region dan pastikan Ukuran tetap Pendapatan, lalu pada Outlet pilih Kelapa Gading Flagship. Tabel harus hanya satu baris untuk outlet itu. Terakhir klik Ekspor CSV: hanya dengan kondisi Baris=Region, Ukuran=Pendapatan, dan tepat satu outlet terfilter langkah maju dan file explore.csv kondisi saat ini terunduh. Ekspor dengan kondisi lain tetap mengunduh tetapi tidak memajukan langkah.', target: '[data-bi-explore-export]', event: 'gap-i-s12-exported' },
    ],
  },
  {
    id: 'gap-i-s13-sql-sim', group: 'Analytics Studio — SQL (simulasi)', title: 'SQL simulasi: terkunci ditolak, contoh analis sintetis teraudit',
    goal: 'Di panel SQL read-only (simulasi) pada Explore, uji pengguna terkunci saat ini (store@kri.test, bukan Data Analyst), lalu jalankan Contoh Data Analyst (simulasi sintetis) yang dihitung dari runQuery lokal. Panel ini tidak mengeksekusi SQL nyata, tidak memakai eval, dan tidak mengubah peran.',
    role: 'Pengguna perusahaan KRI — contoh analis DIMODELKAN (simulasi)', email: 'store@kri.test',
    prerequisite: 'Penting: bab ini adalah simulasi lokal terhadap contoh sintetis. Masuk sebagai store@kri.test (demo-user) membuat editor TERKUNCI (peran sesi bukan Data Analyst) — percobaan apa pun tetap ditolak dan teraudit. Tombol Contoh Data Analyst kemudian menjalankan perhitungan SELECT sintetis canned (Pendapatan per outlet, LIMIT 5) dari data lokal yang sama, tanpa elevasi peran, tanpa SQL nyata, dan tanpa eval; auth tidak diubah.',
    fr: ['FR-S13'],
    outcome: 'Percobaan terkunci ditolak dengan alasan hanya untuk peran Data Analyst dan tercatat di jejak audit sesi tanpa baris hasil (langkah tidak maju). Klik Contoh Data Analyst (simulasi sintetis) kemudian menampilkan hasil agregat Pendapatan per outlet, alasan menyebut batas 100 baris dan timeout 5000 ms, contoh tercatat teraudit, dan langkah selesai khusus dari hasil contoh itu.',
    startRoute: 'esthink-bi-explore',
    steps: [
      { instruction: 'Pertama, pada kartu SQL read-only (simulasi) klik Tulis/Jalankan percobaan (simulasi) sebagai pengguna terkunci saat ini. Penolakan hanya untuk peran Data Analyst harus tampil dan tercatat di jejak audit, tanpa hasil baris, dan langkah tidak maju. Kedua, klik Contoh Data Analyst (simulasi sintetis). Hasil agregat Pendapatan per outlet (termasuk Kelapa Gading Flagship) harus tampil dengan alasan batas 100 baris dan timeout 5000 ms, dan contoh tercatat teraudit.', target: '[data-bi-sql-sample]', event: 'gap-i-s13-sample-ok' },
    ],
  },
);
