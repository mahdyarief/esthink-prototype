// Guided journeys for Finish B (FR-B12, FR-B14, FR-S01, FR-S02, FR-S14).
// Side-effect module: pushes chapters into (window.ETChapters ||= []).
// All simulations are local/UI only; failed input never emits success.
(window.ETChapters ||= []).push(
  {
    id: 'gap-b-connect', title: 'Polling gateway read-only dan adapter generik', group: 'Konektor',
    goal: 'Buktikan Edge Protocol Gateway hanya membaca: polling tanpa protokol ditolak, polling terpilih menampilkan baris perangkat, uji tulis ditolak 403, lalu adapter REST/Webhook generik memetakan payload contoh dengan retry dan dedup.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test. Bab dimulai di Konektor. Semua aksi adalah simulasi lokal di browser ini; tidak ada perintah yang dikirim ke PLC atau sistem sumber.',
    fr: ['FR-B12', 'FR-B14'],
    outcome: 'Polling OPC-UA menampilkan 1 perangkat dengan 1.284 sampel Read-only, tulis ditolak 403, dan adapter HRIS melaporkan 5 payload terpetakan dari 7 payload, 2 retry, 2 duplikat dibuang.',
    startRoute: 'esthink-connectors',
    steps: [
      { instruction: 'Di kartu Edge Protocol Gateway: klik "Polling read-only (simulasi)" tanpa memilih protokol — halaman menolak dan langkah tidak maju. Lalu pilih OPC-UA pada "Protokol" dan klik tombol yang sama sampai baris perangkat Read-only tampil.', target: '[data-gapb-gw-poll]', event: 'gap-b12-gw-poll' },
      { instruction: 'Klik "Tulis ke PLC (simulasi uji)" — harus ditolak 403 read-only; tidak ada endpoint tulis yang terekspos.', target: '[data-gapb-gw-write]', event: 'gap-b12-write-rejected' },
      { instruction: 'Di kartu Adapter REST/Webhook generik: klik "Jalankan adapter (simulasi)" tanpa memilih sistem — halaman menolak dan langkah tidak maju. Lalu pilih HRIS pada "Sistem sumber" dan klik tombol yang sama sampai hasil mapping tampil.', target: '[data-gapb-ad-run]', event: 'gap-b14-adapter' },
    ],
  },
  {
    id: 'gap-b-widgets', title: 'Tambah enam visual dari Metric Engine', group: 'Dashboard',
    goal: 'Tambahkan visual dari bagian Simulasi untuk demo ke kanvas Report Builder melalui handler data-gapb-add/addVisual; visual hanya membaca Metric Engine. Kanvas bawaan sudah berisi visual, jadi target dihitung dari visual yang ditambahkan pada sesi ini: enam visual.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test. Bab dimulai di Report Builder (esthink-bi-builder). Draf bawaan dapat sudah berisi visual; hitungan enam memakai label "ditambahkan sesi ini" pada pesan panel, bukan total kanvas.',
    fr: ['FR-S01', 'FR-S02'],
    outcome: 'Pesan panel menyatakan visual ditambahkan dari Metric Engine, dan label "ditambahkan sesi ini" mencapai 6 pada klik visual keenam sesi ini.',
    startRoute: 'esthink-bi-builder',
    steps: [
      { instruction: 'Di paling bawah halaman, buka bagian "Simulasi untuk demo", lalu klik "Kartu KPI" — satu visual ditambahkan ke kanvas dan pesan hasil tampil.', target: '[data-bi-demo-sim]:not([open]) > summary, [data-gapb-add="kpi"]', event: 'gap-b-widget-added' },
      { instruction: 'Klik "Garis", "Batang", "Batang bertumpuk", "Tabel & pivot", dan "Heatmap" satu per satu sampai pesan panel menyatakan "ditambahkan sesi ini: 6". Bila label itu belum 6 karena hitungan sesi baru mulai, klik "Kartu KPI" sekali lagi sampai labelnya 6.', target: '[data-bi-demo-sim]:not([open]) > summary, [data-gapb-add="heatmap"]', event: 'gap-b-six-widgets' },
    ],
  },
  {
    id: 'gap-b-edge', title: 'Paritas Edge builder, metric builder, dan data preparation', group: 'Dashboard',
    goal: 'Jalankan ketiga langkah Edge di builder yang sama. Setiap langkah menghitung contoh lokal yang terlihat: jumlah terfilter, total, dan rasio, dengan 0 byte egress.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test. Bab dimulai di Report Builder pada bagian "Simulasi untuk demo" di paling bawah halaman. Semua perhitungan berjalan di contoh lokal browser ini.',
    fr: ['FR-S14'],
    outcome: 'Ketiga langkah Edge selesai dengan hasil berbeda: builder 2 dari 4 baris lulus (3200 dari 4400, 72,7%), metric 3 dari 4 baris bernilai minimal 800 (4000 dari 4400, 90,9%), preparation 2 dari 4 baris maksimal 800 (1200 dari 4400, 27,3%); total 0 byte egress.',
    startRoute: 'esthink-bi-builder',
    steps: [
      { instruction: 'Buka bagian "Simulasi untuk demo", lalu klik "Dashboard builder di Edge" — hasil harus menampilkan jumlah, rasio, dan baris terfilter dari contoh lokal.', target: '[data-bi-demo-sim]:not([open]) > summary, [data-gapb-edge="builder"]', event: 'gap-b-edge-builder' },
      { instruction: 'Klik "Metric builder di Edge" — hasil harus menampilkan jumlah, rasio, dan baris terfilter untuk nilai minimal 800.', target: '[data-bi-demo-sim]:not([open]) > summary, [data-gapb-edge="metric"]', event: 'gap-b-edge-metric' },
      { instruction: 'Klik "Data preparation di Edge" — hasil harus menampilkan jumlah, rasio, dan baris terfilter, lalu paritas tiga langkah tercatat.', target: '[data-bi-demo-sim]:not([open]) > summary, [data-gapb-edge="prep"]', event: 'gap-b-edge-prep' },
    ],
  },
);
