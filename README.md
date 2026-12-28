# ESOPT & ESTHINK — Prototipe HTML Native

Aplikasi prototipe ini memakai HTML, CSS, dan JavaScript
module native browser. Tidak ada langkah build. Tidak ada `npm`.
Aplikasi hanya jalan lewat HTTP(S) statis. Jangan buka berkasnya langsung dari disk:
boot module native dan lazy import ditolak browser untuk berkas lokal.
Semua aset lokal. Semua jalur relatif dan portabel:
`assets/...`, `js/...`, `src/...` (tanpa `/` di awal, tanpa jalur
filesystem absolut), jadi folder ini bisa disajikan dari mount path
apa pun lewat server statis HTTP(S).

## Cara menjalankan

1. Sajikan folder ini dengan server statis apa pun, misalnya:

   ```sh
   python3 -m http.server 5500 --bind 127.0.0.1
   ```

2. Buka `http://localhost:5500/` (atau URL HTTPS yang setara).
   Halaman awal dimuat dari server statis itu, bukan dari file lokal.

`js/core/main.js` adalah module entry. Urutan impornya tetap dan penting:
bab demo `js/demo/studio.js` s.d. `gap-i.js`, lalu side effect perjalanan
dan putar otomatis `js/demo/journeys.js`, `js/demo/actions/studio.js`,
`operations.js`, `platform.js`, `finance.js`, dan `js/demo/playback.js`,
lalu `js/demo/runtime.js`, sesudah itu `src/shared/module-registry.js`,
file inti `js/core/*.js` dan `js/ui/*.js`, katalog `js/demo/catalog.js`,
dengan router terakhir. Jangan tukar urutan sebelum `runtime.js`:
runtime membaca bab, perjalanan, dan resep aksi saat halaman dimuat.
File halaman, modul `src/lib/*`, dan pustaka berat (mis. ApexCharts,
Leaflet) dimuat lazy dengan dynamic `import()` saat pertama dipakai.
Registry `esp` di `src/shared/module-registry.js` tetap dipertahankan:
`esp.define` / `esp.require` dan `App.lib` / `App.libSync` tetap
jadi jalan resmi untuk modul `src/lib/*`.
Rute memakai hash `#/<navId>`; hash tidak dikenal kembali ke beranda.

## Akun demo

Akun dibaca dari daftar `ACCOUNTS` di `src/lib/auth.js`.
Sesi login tersimpan di `localStorage`.

| Email | Kata sandi | Peran | Nama | Tenant | Grup / peran ESTHINK |
|---|---|---|---|---|---|
| `admin@estrada.test` | `demo-admin` | `super_admin` | Estrada Admin | — | — |
| `user@lintastol.test` | `demo-user` | `company_user` | Rudi Hartono | PT Lintas Tol Tbk | Grup: Core Network |
| `ops@andalan.test` | `demo-user` | `company_user` | Dewi Anggraini | PT Andalan Solusi | — |
| `store@kri.test` | `demo-user` | `company_user` | Bayu Saputra | KRI Indonesia | — |
| `admin2@kri.test` | `demo-user` | `company_user` | Rina Kusuma | KRI Indonesia | — |
| `analyst@kri.test` | `demo-user` | `company_user` | Anisa Rahma | KRI Indonesia | `analyst` |
| `manager@kri.test` | `demo-user` | `company_user` | Sari Puspita | KRI Indonesia | `outlet_mgr`, outlet OUT-04 |
| `exec@kri.test` | `demo-user` | `company_user` | Lina Kartika | KRI Indonesia | `executive` |
| `ops@arunika.test` | `demo-user` | `company_user` | Hendra Wijaya | PT Arunika Multi Industri | — |

Pengguna `super_admin` tidak punya tenant.
Pengguna `company_user` terikat pada satu tenant.

## Struktur folder

- `index.html` — titik masuk HTTP(S). Memuat CSS dan
  `js/core/main.js` sebagai module entry. `main.js` mengimpor bab demo,
  `journeys.js`, `actions/*.js`, `playback.js`, dan `runtime.js` dulu,
  lalu `src/shared/module-registry.js`, `js/core/*.js` dan `js/ui/*.js`,
  katalog demo, dengan router terakhir. Sisanya lazy import (dynamic `import()`).
- `js/core/` — inti aplikasi:
  - `main.js` — module entry: impor bab demo + journeys/actions/playback/runtime, lalu registry, core/UI, router terakhir.
  - `app.js` — namespace `App`, templat `App.h`, `App.load`, `App.lib`, `App.libSync`, `App.page`.
  - `router.js` — perutean berdasarkan hash `#/<navId>`.
  - `routes.js` — peta `navId` ke file halaman.
  - `layout.js` — kerangka tampilan.
  - `login.js` — layar masuk.
  - `gates.js` — layar gerbang akses.
  - `lib-deps.js` — peta dependensi modul di `src/lib/`.
- `js/ui/` — komponen antarmuka:
  - `kit.js` — bagian halaman, kartu, tabel, dan kontrol.
  - `overlay.js` — modal, drawer, konfirmasi, dan toast.
  - `charts.js` — grafik melalui `App.ui.chart`.
  - `icons.js` — ikon melalui `App.icon`.
- `js/pages/<area>/<page>.js` — satu file per halaman.
  File bantuan bersama memakai awalan `_`, misalnya `dashboard-widgets.js (di js/pages/esopt/platform/shared/)`.
  Area yang ada: `admin`, `esopt`, dan `esthink`.
- `src/shared/module-registry.js` — registry modul `esp` (`esp.define`/`esp.require`)
  untuk file JavaScript. Tetap dipertahankan; `App.lib` memakainya.
- `src/lib/` — data mock lokal dan logika domain.
  Modul dimuat lazy dengan `App.lib('lib/<nama>.js')` (dynamic import).
- `assets/css/` — `app.css` dan `fonts.css`.
- `assets/fonts/` — berkas font lokal.
- `assets/vendor/` — pustaka lokal: `basecoat`, `apexcharts`, dan `leaflet`.

## Menambah halaman

1. Tambahkan entri rute di `js/core/routes.js`:

   ```js
   "<navId>": { "file": "js/pages/<area>/<page>.js", "bc": ["..."], "screen": "<navId>" }
   ```

2. Daftarkan halaman di file halaman:

   ```js
   App.page('<navId>', function (el, ctx) {
     // gambar halaman ke dalam el
     return function cleanup() {
       // hentikan timer, listener, dan grafik
     };
   });
   ```

   Fungsi render boleh `async`. Fungsi cleanup tidak wajib, tetapi
   fungsi itu dipanggil router sebelum halaman berikutnya tampil.

3. Muat file bantuan bila perlu dengan `App.load(...)` sebelum dipakai.
   Muat modul data dengan `await App.lib('lib/<nama>.js')`.
   Router memuat file halaman lazy (dynamic `import()`) saat rute
   pertama kali dibuka; jangan impor semua halaman di boot.

### Aturan `App.h`

- `App.h` adalah templat bertanda. Interpolasi string biasa selalu di-escape.
- Nilai aman dari `App.h`, `App.raw(...)`, dan `App.icon(...)` tidak di-escape.
  Array berisi nilai aman juga tidak di-escape.
- Nilai `false` dan `null` menjadi string kosong. Array digabung langsung.
- Jangan ubah hasil `App.h`, `App.raw`, atau `App.icon` dengan
  `String(x)`, `x.toString()`, `'' + x`, atau `arr.join('')` sebelum
  menginterpolasikannya lagi. Hasilnya menjadi string biasa dan akan
  di-escape dua kali.
- Tulis ke `innerHTML` hanya pada langkah terakhir:
  `el.innerHTML = String(App.h`...`);`
- Pakai `App.raw(...)` hanya untuk markup tepercaya.
- Pakai `App.css({...})` untuk gaya inline dari objek.

## Perjalanan terpandu dan Putar Otomatis (ESTHINK fase 2)

Katalog di `?app=esthink#/journeys` punya dua tampilan. Tombol **Journey**
dan **Skenario** (`data-et-view`, `aria-pressed`) menukar tampilan tanpa
mengubah pencarian atau filter; tampilan awal adalah Journey. Kedua daftar
tetap ada di halaman, dan tampilan yang tidak aktif disembunyikan.
**Perjalanan** adalah urutan bab berdasarkan satu tujuan bisnis; tujuan
dan tombol mulai selalu terlihat, sedang pelaku, prasyarat, hasil, data
contoh, dan daftar bab tersembunyi di balik `Rincian perjalanan` (jumlah
bab tertulis di ringkasan). **Skenario per bab** adalah tabel bab satu per
satu. Semua tautan relatif, jadi katalog tetap jalan dari subpath URL mana
pun setelah folder disajikan lewat HTTP(S).

Cara pakai:

- **Manual (selalu tersedia).** Klik "Mulai manual" pada perjalanan untuk
  membuka bab pertama, atau klik chip bab mana pun untuk membuka bab itu.
  Tautan bab memakai `?scenario=<idBab>`; tautan dari perjalanan menambah
  `&journey=<slugPerjalanan>`. Di dalam panduan, langkah dikerjakan sendiri
  dan dapat dilewati, diulang, atau ditinggalkan kapan saja.
- **Auto Play (opt-in saja).** Klik "Auto Play" pada satu bab
  (tombol `data-et-play`) atau "Auto Play perjalanan"
  (`data-et-play-journey`). Auto Play tidak pernah mulai saat halaman
  dimuat, saat muat ulang, atau karena tombol kembali: kontrol hanya
  memanggil `window.ETDemo.play(idBab, slugPerjalananAtauNull)` dari klik
  pengguna. Kode panduan di `js/demo/runtime.js` mengoper satu serah terima
  sekali pakai lewat `sessionStorage` sebelum penyimpanan skenario diganti,
  lalu langsung menghapusnya di tujuan, sehingga URL saja tidak pernah
  memutar apa pun. Sesudah satu bab selesai, Auto Play perjalanan
  **melanjutkan sendiri ke bab berikutnya** sesudah penjelasan perpindahan
  singkat (selama jeda kecepatan terpilih, paling sedikit 1100 ms), kecuali
  pengguna menekan Jeda atau Manual lebih dulu. Bab manual yang dilewati
  tidak memicu perpindahan otomatis.
- **Kontrol di panduan.** `Jeda` menghentikan putaran pada langkah aktif;
  `Manual` kembali ke kendali tangan; `data-et-pace` memilih kecepatan
  (`window.ETDemo.delay`: normal 2400 ms, cepat 700 ms, lambat 4200 ms);
  `data-et-retry` mencoba lagi langkah yang gagal; `data-et-next` lanjut
  hanya sesudah bab benar-benar selesai. `window.ETDemo.playing` dan
  `window.ETDemo.status` (`index`, `ended`, `playing`, `error`, `observed`)
  tersedia untuk pemeriksaan QA. Keberhasilan tidak pernah dibuat-buat:
  langkah hanya selesai bila peristiwa sukses halaman cocok **dan**
  hasil teks teramati di DOM cocok, atau bila halaman langkah rute
  benar-benar terpasang. Unduhan saat putar otomatis ditahan dan hanya
  ditampilkan sebagai pratinjau di `window.ETDemo.preview`.

Penyimpanan dan reset:

- Bab dan perjalanan memakai fixture segar di memori peramban. Skenario
  tidak pernah membaca atau menulis data Pakai Bebas (`localStorage`).
  Muat ulang, mulai ulang, atau pindah ke bab berikutnya selalu mulai dari
  data contoh awal. Keluar dari bab kembali ke Pakai Bebas tanpa mengubah
  data tersimpannya.
- **Ganti pelaku.** Setiap bab memeriksa tier datanya sendiri. Sebagian
  bab dibaca sebagai Finance/Executive (`exec@kri.test`), bab SQL sebagai
  Data Analyst (`analyst@kri.test`), dan sisanya sebagai pengguna site
  (`store@kri.test`). Perjalanan yang berganti pelaku menyebutkannya
  secara eksplisit. Auto Play menunggu halaman
  dan login yang benar sebelum bertindak, dan memberi pilihan jeda sebelum
  pindah bab/pelaku, bukan login diam-diam.

Batasan pratinjau mock: semua angka, jadwal, ekspor, kuota, lisensi, dan
jawaban AI adalah simulasi lokal di browser. Tidak ada API bisnis, tidak
ada pengiriman nyata, tidak ada perubahan ke SIMRS/ERP/mesin sumber. Hasil
unduhan hanya pratinjau nama dan ukuran berkas supaya alur dapat diperiksa
tanpa berkas keluar dari browser.

Di mana memeriksa kode saat merawat:

- Definisi bab (langkah, peristiwa sukses, peran, prasyarat, hasil):
  `js/demo/studio.js`, `expansion.js`, `platform.js`, `gap-m.js` s.d.
  `gap-b.js`, `gap-i.js`. Kolom `fr` pada tiap bab adalah daftar FR resmi
  bab itu; chip FR di katalog dibaca dari sini.
- Urutan perjalanan: `js/demo/journeys.js` (`window.ETJourneys`, 9 perjalanan,
  71 bab, tiap bab tepat sekali). Tiap perjalanan berisi `actor`,
  `prerequisites`, `outcome`, dan catatan data contoh.
- Resep putar otomatis per langkah (`expect`, `act`, `read`):
  `js/demo/actions/studio.js`, `operations.js`, `platform.js`, `finance.js`
  (`window.ETActions`, satu entri per langkah bab; `null` untuk langkah rute).
- Mesin putar otomatis: `js/demo/playback.js` (`window.ETPlayback.run`).
- Panduan dan kontrol pengguna: `js/demo/runtime.js`. Katalog:
  `js/demo/catalog.js`. Urutan impor semuanya diatur di `js/core/main.js`.

## Batasan

- `assets/css/app.css` sudah terkompilasi.
  Kelas utilitas Tailwind baru tidak akan ada di dalamnya.
  Pakai kelas yang sudah ada atau gaya inline.
- Ubin peta dibuat secara offline di browser.
  Peta tidak mengambil ubin dari jaringan.
- Semua data adalah data mock lokal.
  Data Pakai Bebas dan sesi tersimpan di `localStorage` browser.
  Skenario/perjalanan tidak memakai `localStorage` sama sekali.
- Balasan chat AI adalah simulasi lokal.
  Tidak ada layanan AI yang dipanggil.
