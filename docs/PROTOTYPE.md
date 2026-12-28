# Catatan Prototipe ESOPT & ESTHINK

Dokumen ini mencatat sifat prototipe aplikasi HTML native ini.
Cara menjalankan, akun demo, struktur folder, dan cara menambah halaman
ada di `../README.md`.

## Sifat aplikasi

- Aplikasi jalan hanya lewat HTTP(S) statis.
  Sajikan folder ini dengan server statis apa pun, lalu buka
  `http://localhost:5500/` (atau URL HTTPS yang setara).
  Jangan buka berkasnya langsung dari disk: boot module native
dan lazy import ditolak browser untuk berkas lokal.
- Tidak ada build dan tidak ada `npm`.
- Semua aset lokal di folder ini: CSS, font, dan pustaka vendor.
- Semua jalur relatif dan portabel (`assets/...`, `js/...`, `src/...`),
  tanpa `/` di awal dan tanpa jalur filesystem absolut. Folder dapat
  disajikan dari mount path mana pun.
- Boot memakai native ES module: `js/core/main.js` adalah module
  entry. Urutan impor tetap: bab demo (`js/demo/studio.js` s.d. `gap-i.js`),
  lalu side effect `js/demo/journeys.js`, `js/demo/actions/*.js`
  (studio, operations, platform, finance), dan `js/demo/playback.js`, lalu
  `js/demo/runtime.js`, sesudah itu `src/shared/module-registry.js`, file
  inti `js/core/*.js` dan `js/ui/*.js`, `js/demo/catalog.js`, dengan router
  terakhir. Runtime harus sesudah bab/perjalanan/aksi/playback.
- Halaman, modul `src/lib/*`, dan pustaka berat dimuat lazy dengan
  dynamic `import()` saat pertama dipakai, bukan semua di boot.
- Registry `esp` di `src/shared/module-registry.js` tetap dipertahankan
  (`esp.define`/`esp.require`, `App.lib`/`App.libSync`). Berkas ini dulu.
- Rute halaman memakai hash, misalnya `#/dashboard`.
- File halaman dimuat saat rute pertama kali dibuka.
- Hash yang tidak dikenal kembali ke beranda aplikasi.

## Data dan penyimpanan

- Semua data adalah data mock lokal dari `src/lib/`.
- Perubahan data disimpan di `localStorage` browser.
- Sesi login juga tersimpan di `localStorage`.
- Menghapus data browser menghapus sesi dan data lokal tersebut.
- Tidak ada server data yang dipakai saat prototipe berjalan.

## Peta

- Halaman peta memakai Leaflet lokal dari `assets/vendor/leaflet/`.
- Ubin peta dibuat secara offline oleh `src/lib/offlineTiles.js`.
- Pembuatan ubin memakai elemen `canvas` di browser.
- Peta tidak mengambil ubin dari jaringan.

## Chat AI

- Halaman chat memakai modul lokal `lib/aiEngine.js`,
  `lib/aiSettings.js`, dan `lib/aiThreads.js`.
- Balasan chat adalah hasil simulasi lokal, bukan layanan AI.
- Kuota dan riwayat chat disimpan di `localStorage`.
- Halaman chat menyediakan kontrol simulasi hasil respons
  untuk keperluan demo.

## Gaya dan pustaka lokal

- `assets/css/app.css` sudah terkompilasi.
  Kelas utilitas Tailwind baru tidak akan ada di dalamnya.
  Pakai kelas yang sudah ada atau gaya inline.
- Font dimuat dari `assets/fonts/`.
- Basecoat dimuat dari `assets/vendor/basecoat/`.
- ApexCharts dimuat lazy (dynamic `import()`) dari
  `assets/vendor/apexcharts/` saat grafik pertama kali dipakai.
- Leaflet dimuat lazy (dynamic `import()`) dari
  `assets/vendor/leaflet/` saat halaman peta membutuhkannya.

## Perjalanan terpandu fase 2 (ESTHINK v3)

- Katalog bab demo (sebelum login):
  `http://localhost:5500/index.html?app=esthink#/journeys`
  di server statis lokal.
- Mulai langsung satu bab:
  `http://localhost:5500/index.html?scenario=xplat-domainpack`
  (ganti id bab). Halaman masuk otomatis dengan akun demo bab itu
  dan mulai di rute awal bab.
- Bebas pakai (Free Use) tanpa bab:
  `http://localhost:5500/index.html?app=esthink`
  Data mock disimpan di `localStorage` dan pulih setelah muat ulang.
- Bab terpandu terisolasi: penyimpanan skenario memakai memori
  saja, tidak menulis ke penyimpanan bebas pakai. Muat ulang
  memulai bab lagi dari awal. Keluar dari bab tidak mengubah
  data bebas pakai yang tersimpan.
- Bab didefinisikan di `js/demo/studio.js`,
  `js/demo/expansion.js`, `js/demo/platform.js`, dan
  `js/demo/gap-m.js` s.d. `gap-i.js` (m, n, o, p, q, b, i).
  Perjalanan (urutan bab per tujuan bisnis) di `js/demo/journeys.js`.
  Resep Putar Otomatis per langkah di `js/demo/actions/*.js`
  (studio, operations, platform, finance). Mesin putar di
  `js/demo/playback.js`. Runtime (`js/demo/runtime.js`) menggambar
  panduan melayang dan kontrol Putar Otomatis.
  Katalog (`js/demo/catalog.js`) hanya untuk ESTHINK.

### Perjalanan dan Putar Otomatis

- Katalog membagi tampilan jadi **Perjalanan** (9 perjalanan, 71 bab,
  tiap bab tepat sekali, dengan pelaku, prasyarat, hasil, dan catatan
  data contoh) dan **Skenario per bab** (tabel bab lama, tetap ada).
  Tombol `data-et-view="journey"` dan `data-et-view="scenario"`
  (`aria-pressed`) menukar tampilan (awal: Journey) tanpa mengubah
  pencarian/filter; kedua daftar tetap di DOM dan yang tidak aktif
  disembunyikan. Pada kartu perjalanan, tujuan dan tombol mulai selalu
  terlihat; pelaku, prasyarat, hasil, data contoh, dan daftar bab ada di
  balik ringkasan `details` dengan jumlah bab di judulnya.
- Manual selalu dapat dipakai: klik bab atau chip perjalanan,
  `?scenario=<idBab>` dan `&journey=<slug>` bila datang dari perjalanan.
- Auto Play adalah opt-in eksplisit; label tombolnya tertulis
  "Auto Play". Sesudah bab selesai, Auto Play perjalanan **melanjutkan
  sendiri ke bab berikutnya** sesudah penjelasan perpindahan singkat
  (selama jeda kecepatan, paling sedikit 1100 ms), kecuali dijeda atau
  diambil alih manual lebih dulu. Tombol katalog
  `data-et-play="<idBab>"` dan `data-et-play-journey="<slug>"` memanggil
  `window.ETDemo.play(idBab, slugAtauNull)` saat diklik. Tidak ada putar
  otomatis saat muat halaman, muat ulang, atau tombol kembali: runtime
  memakai serah terima `sessionStorage` sekali pakai yang dihapus segera
  di tujuan. URL saja tidak pernah memulai putaran.
- Di panduan: `Jeda` (`data-et-pause`), `Manual` (`data-et-manual`),
  kecepatan `data-et-pace` (`window.ETDemo.delay`: 2400 normal, 700 cepat,
  4200 lambat), `data-et-retry` untuk ulangi langkah gagal, dan
  `data-et-next` untuk lanjut sesudah bab selesai. Periksa
  `window.ETDemo.playing` dan `window.ETDemo.status`
  (`index`, `ended`, `playing`, `error`, `observed`) untuk status.
  Langkah selesai hanya bila peristiwa sukses cocok **dan** teks hasil
  teramati di DOM cocok, atau halaman rute terpasang nyata. Pindah bab
  selalu memberitahu fixture/pelaku baru dan menawarkan jeda dulu;
  pelaku tidak diganti diam-diam (bab Finance/Executive membaca
  `exec@kri.test`, bab SQL membaca `analyst@kri.test`, bab site
  membaca `store@kri.test`, sesuai babnya).
- Unduhan selama putar otomatis tidak keluar dari browser. Berkas hanya
  tampil sebagai pratinjau nama dan ukuran di `window.ETDemo.preview`.
  Semua jadwal, ekspor, kuota, lisensi, dan jawaban AI tetap simulasi
  lokal tanpa API bisnis.

### Peta modul ke FR aktual (dari kolom fr bab)

Daftar ini persis kolom `fr` di berkas bab, bukan rentang.
FR yang tidak tertulis di bab tidak diklaim diajarkan di sini.

| Modul demo | FR aktual di bab |
|---|---|
| `js/demo/studio.js` | FR-S03, FR-S04, FR-S05, FR-S06, FR-S07, FR-S08, FR-S09, FR-S10, FR-S11, FR-S15 |
| `js/demo/expansion.js` | FR-A18, FR-I15, FR-M02, FR-M08, FR-M09, FR-M11, FR-M17, FR-N04, FR-N13, FR-O04, FR-O05, FR-O16, FR-P08, FR-P09, FR-P17, FR-Q05, FR-Q06, FR-Q07, FR-Q08, FR-Q09 |
| `js/demo/platform.js` | FR-A15, FR-A16, FR-A17, FR-B13, FR-B15, FR-F12, FR-F13, FR-M01 |
| `js/demo/gap-m.js` | FR-M03, FR-M04, FR-M05, FR-M06, FR-M07, FR-M10, FR-M12, FR-M13, FR-M14, FR-M15, FR-M16, FR-M18, FR-M19 |
| `js/demo/gap-n.js` | FR-N01, FR-N02, FR-N03, FR-N05, FR-N06, FR-N07, FR-N08, FR-N09, FR-N10, FR-N11, FR-N12, FR-N14, FR-N15, FR-N16, FR-N17 |
| `js/demo/gap-o.js` | FR-O01, FR-O02, FR-O03, FR-O06, FR-O07, FR-O08, FR-O09, FR-O10, FR-O11, FR-O12, FR-O13, FR-O14, FR-O15, FR-O17, FR-O18 |
| `js/demo/gap-p.js` | FR-P01, FR-P02, FR-P03, FR-P04, FR-P05, FR-P06, FR-P07, FR-P10, FR-P11, FR-P12, FR-P13, FR-P14, FR-P15, FR-P16 |
| `js/demo/gap-q.js` | FR-Q01, FR-Q02, FR-Q03, FR-Q04, FR-Q10, FR-Q11, FR-Q12, FR-Q13 |
| `js/demo/gap-b.js` | FR-B12, FR-B14, FR-S01, FR-S02, FR-S14 |
| `js/demo/gap-i.js` | FR-I14, FR-S12, FR-S13 |

### Batas simulasi (mock)

- Halaman harus disajikan lewat HTTP(S) statis; berkas JS/CSS
  memang dimuat lewat HTTP dari server itu. Data bisnisnya
  mock lokal dari `src/lib/*` (mis. `FIN_SAMPLE`, registry
  konektor contoh), bukan layanan backend. Jadi: ada lalu
  lintas HTTP untuk aset, tidak ada panggilan API bisnis.
- Semua angka adalah contoh fiktif deterministik.
  Bukan bukti produksi.
- Kuota Domain Pack, retry/dedup konektor, dan lisensi hanya
  simulasi tampilan lokal. Tidak mengubah hak nyata, menu
  global, SIMRS/ERP sumber, atau perangkat.
- Sukses langkah manual hanya dari handler halaman nyata lewat
  `CustomEvent('et:success')`; pada Putar Otomatis, `js/demo/playback.js`
  juga mensyaratkan `read()` melihat hasil nyata di DOM sebelum lanjut,
  atau — khusus langkah rute — hanya setelah halaman rute
  itu benar-benar terpasang (mount sukses di router,
  bukan dari `hashchange` saja). Rute awal bab tidak
  otomatis menyelesaikan langkah apa pun.
- Hanya FR fase 2 yang terimplementasi yang diajarkan.
  FR masa depan / baseline di luar cakupan bab. Fitur Should
  tanpa bukti halaman tidak dibuat bab.
- Bab gap (`gap-m.js` s.d. `gap-i.js`) adalah simulasi lokal:
  angka contoh deterministik, tanpa koneksi ERP/SIMRS nyata,
  tanpa penjurnalan/closing, tanpa jawaban LLM nyata. Item
  berlabel PROPOSED dan keputusan yang belum ditetapkan tetap
  terbuka dan tidak diklaim selesai; tidak ada klaim produksi.
