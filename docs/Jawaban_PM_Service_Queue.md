# Jawaban PM — Service & Queue

- Dijawab per nomor. Tiap poin: **keputusan** dulu, lalu alasan dan acuan.
- Acuan: PRD ESTHINK v2.0 (Estrada) dan FSD ESTHINK v1.3.

**Aturan umum untuk seluruh jawaban**

- **Satu rule untuk semua tampilan.** Status Kritis, kolom Status, Riwayat Spike, dan alert Queue Overload memakai batas dan durasi yang sama (FSD BR-SQ-02, §6.4).
- **Angka batas di dokumen ini adalah default template.** Nilai di production disetujui customer per format outlet dan bisa diubah per service point (PRD §18, open decision P1, FR-E06).
- **Kemampuan sumber menentukan kolom tampil atau tidak. Ketersediaan data menentukan isinya ada atau N/A.**
  - Kolom disembunyikan bila sumber memang tidak mampu.
  - Bila sumber mampu tetapi datanya belum ada, kolom tetap tampil dengan N/A.

---

## 1. Card "Zona Antrian Aktif"

### 1a. Satuan dan arti aktif

- **Satuannya service point.** Nama card diganti menjadi **"Service Point Antre Aktif"** (FSD SQ-04, BR-SQ-06; PRD FR-E01 "per service point").
  - Antrean melekat pada kasir atau counter. Informasi yang dibutuhkan adalah kasir mana yang perlu dibantu.
- **Aktif = antrean minimal 1 orang pada pengamatan terbaru yang masih valid.**
  - Area terpantau dengan antrean 0 **tidak** dihitung aktif, tetapi dihitung sebagai terpantau.
  - Area tanpa pengamatan terbaru tidak dihitung aktif, dan ditampilkan sebagai "belum ada data" (PRD FR-I02: tidak ada angka tanpa data dan cakupan sumber).
  - Contoh di dokumen menghasilkan **2**, dengan sub-teks **"dari 3 titik terpantau · 1 belum ada data"**.
- **Mapping sampai kasir/counter bukan prasyarat agar data masuk hitungan.**
  - Kamera yang hanya dipetakan ke zona dihitung sebagai **satu titik**, bernama **"Checkout (seluruh zona)"**.
  - Kalau data seperti ini ditolak, card akan menulis "tidak ada antrean" padahal ada orang yang antre.
  - Mapping sampai service point tetap masuk checklist onboarding supaya rinciannya per kasir.

### 1b. Perhitungan historis

- **Angka per hari = jumlah terbanyak service point yang antre pada saat yang sama.**
  - Contoh 0, 2, 0, 0 menghasilkan **2**.
  - Bukan 0,5. Setengah service point tidak ada wujudnya, dan angkanya ikut turun hanya karena jam buka lebih panjang.
- **Beberapa tanggal = rata-rata angka harian tersebut.** Labelnya **"rata-rata puncak 2,0 titik/hari"**.
- **Jumlah titik berbeda yang pernah antre** menjadi sub-teks, misalnya **"5 titik pernah antre pada periode ini"**.
- **Satuannya tetap service point** sesuai 1a.
- Jawaban ini memperjelas "rata-rata harian" di FSD SQ-04.

### 1c. Rentang mencakup hari ini

- **Card mengikuti rentang yang dipilih.**
  - **Rentang hanya hari ini:** kondisi terbaru, dengan keterangan **"pengamatan terakhir 12.00"**.
  - **Rentang lebih dari satu hari, termasuk 1–3 November:** rangkuman sesuai 1b. Tanggal 3 dihitung sampai pengamatan terakhir.
- **Hari yang belum selesai diberi penanda,** misalnya **"3 Nov baru sampai 12.00"** (PRD FR-J04: periode belum lengkap wajib diberi label).
  - Tanpa penanda ini, hari berjalan selalu tampak lebih sepi dan terbaca sebagai tren turun.
- Tab **Status Live** tetap menampilkan kondisi live bila rentang mencakup hari ini (FSD SQ-10).
- FSD SQ-04 dan SQ-05 diperbarui sesuai aturan ini.

---

## 2. Card "Status Kritis"

### 2a. Pemicu dan batas

- **Dua pemicu. Cukup salah satu terpenuhi.**

| Pemicu | Batas default | Durasi minimum |
|---|---|---|
| Panjang antrean | lebih dari 8 orang | 5 menit berturut-turut |
| Rata-rata waktu tunggu | di atas target SLA service point | 10 menit berturut-turut |

- **Ya, contoh PRD "lebih dari 8 orang selama 5 menit" dipakai** sebagai default. Pemicu kedua mengikuti rule Waiting Breach di PRD §18 dan FSD BR-SQ-02.
- **Kalau kedua pemicu harus terpenuhi bersamaan,** card hampir tidak pernah menyala, padahal satu pemicu saja sudah berarti layanan bermasalah.
- **Okupansi zona tidak dihitung di card ini.**
  - Okupansi berlaku di tingkat zona, sedangkan card menghitung service point.
  - Okupansi tetap punya alert sendiri (Occupancy Risk) di Live Operations dan Alert Center.
- **Hasil untuk contoh di dokumen:**
  - **Kasir A:** baru 6 menit di atas target → **belum kritis**. Kritis kalau sudah 10 menit.
  - **Counter B:** baru 2 menit di atas 8 orang → **belum kritis**. Kritis kalau sudah 5 menit.
  - **Zona C:** di luar card ini. Muncul sebagai alert okupansi bila di atas 90% selama 5 menit.
- **Batas boleh berbeda per service point.** Angka di tabel adalah default template dan bisa diubah per service point (PRD FR-E06).

### 2b. Sumber status dan satuan

- **Card mengikuti alert critical yang sudah aktif.**
  - Antrean yang sudah melewati batas tetapi belum memenuhi durasi minimum **belum** dihitung (PRD FR-E02, FSD BR-SQ-01).
- **Satuannya service point.** Dua kasir kritis di Zona Checkout → card menampilkan **2**, dengan sub-teks **"di 1 zona"**.
- **Ya, kolom Status di Status Live mengikuti rule yang sama.**
  - Kritis = ada alert critical aktif.
  - Peringatan = ada alert warning aktif.
  - Selain itu Normal.
  - Saat disorot, kolom menyebut rule yang memicunya beserta batasnya.

### 2c. Perhitungan historis

- **Card historis menampilkan 2 kejadian,** dengan sub-teks **"di 1 service point"** (FSD SQ-05).
  - Yang dinilai adalah seberapa sering layanan gagal. Kasir yang kritis sepuluh kali tidak boleh terlihat sama dengan yang kritis sekali.
- **Rentang mencakup hari ini dan hari sebelumnya:** kejadian yang sudah selesai ikut dihitung. Kejadian yang masih berlangsung dihitung 1 dan ditandai **masih aktif**.
- **Rentang hanya hari ini:** card menampilkan critical yang masih aktif sekarang, dengan sub-teks **"x kejadian hari ini"**.

---

## 3. Grafik "Tren Panjang Antrian — Hari Ini"

### 3a. Tinggi batang

- **Tinggi batang memakai maksimum. Contoh 8, 11, 5, 4 menghasilkan 11 orang.**
  - Grafik ini dipakai untuk menemukan jam yang melewati batas. Dengan rata-rata (7), batang berada di bawah batas 8 padahal antrean sempat 11.
  - Konsisten dengan FSD SQ-08, yang memilih 3 service point teratas berdasarkan antrean maksimum.
- **Tooltip menampilkan keduanya:** **"maks 11 orang · rata-rata 7 orang"** (FSD SQ-08).
- **Keterangan di bawah judul:** "Tinggi batang = antrean tertinggi pada jam tersebut".

### 3b. Mapping dan garis batas

- **Series yang ditampilkan:**
  - Service point yang sudah dipetakan tampil sebagai series sendiri.
  - Kamera yang baru dipetakan ke zona tampil sebagai satu series **"Checkout (seluruh zona)"**, sama dengan 1a.
- **Ya, garis batas memakai batas masing-masing.** Bentuknya garis putus-putus dengan warna yang sama dengan series-nya (FSD SQ-08, AC-SQ-10).
  - Bila semua series memakai batas yang sama, cukup satu garis.

---

## 4. Tabel "Staff Coverage & Understaffing Signal"

### 4a. Rasio dan periode

- **Ya, kedua rasio ditampilkan dalam dua kolom:** Staf:Pengunjung dan Staf:Antrean (FSD SQ-09).
- **Ringkasan periode dihitung dari data per jam.** Jumlah staf saat ini tidak dibandingkan dengan total pengunjung sejak pagi.
  - **Staf:Pengunjung periode** = total pengunjung ÷ total staf-jam. Dibaca sebagai **"1 staf : N pengunjung per jam"**.
  - **Staf:Antrean periode** = total antrean rata-rata per jam ÷ total staf-jam.
  - **Jam terburuk** ditampilkan di sampingnya, misalnya **"terburuk 1:25 pukul 12.00"**.
- **Contoh:** 2 staf selama 10 jam menghadapi 200 pengunjung → **1:10 per jam**. Kalau dihitung 2 staf dibanding 200 sekaligus (1:100), keadaan yang sebenarnya normal akan tampak darurat.
- **Jumlah staf yang berubah sepanjang hari** sudah tertangani karena staf dihitung per jam. Kolom Staff di ringkasan menampilkan rata-rata dengan satu angka desimal dan diberi label "rata-rata".
- **Interval per jam** mengikuti sumber visitor yang sudah disepakati.
- Contoh respons di FSD §6.7 (1 staf : 296 visitor sehari) akan diperbaiki.

### 4b. Sinyal kecukupan staf

- **Sinyal dibandingkan dengan target rasio tiap zona atau service point** (PRD FR-C10).

| Sinyal | Batas default | Durasi |
|---|---|---|
| Understaffed | rasio pengunjung lebih buruk dari target lebih dari 20%, **atau** rasio antrean melewati batasnya | 1 jam (satu interval) |
| Balanced | selain Understaffed dan Overstaffed | — |
| Overstaffed | rasio pengunjung lebih longgar dari target lebih dari 40% | 2 jam berturut-turut |

- **Contoh di dokumen:** target 1:10, aktual 1:15 → 50% lebih buruk → **Understaffed**.
- **Ambangnya sengaja tidak simetris.**
  - Kekurangan staf langsung dirasakan pelanggan, jadi sinyalnya harus cepat.
  - Kelebihan staf baru jadi masalah biaya kalau berlangsung lama. Kalau dibuat sama cepatnya, setiap jam sepi akan menampilkan "Overstaffed".
- **Durasi minimum mengikuti interval per jam,** karena data pengunjung hanya tersedia per jam.
- **Sinyal bersifat rekomendasi,** bukan perubahan jadwal staf otomatis (PRD FR-C10).

### 4c. Data staf atau confidence belum tersedia

- **Jumlah staf tersedia, confidence belum:** kolom confidence tetap tampil sebagai **N/A**, dengan tooltip **"sumber tidak menyediakan confidence"**. PRD FR-C09 meminta confidence hanya "bila source mendukung".
- **Sumber mampu menghitung staf, tetapi data outlet atau periode ini belum ada:** section tetap tampil dengan keterangan apa yang kurang.
- **Sumber belum mampu, karena PoC belum lulus:** section **disembunyikan** sesuai FSD OQ-12 dan §10.1.
  - FR-C09/C10 berstatus Must di PRD (ADR-22). Karena itu kondisi ini **dicatat sebagai risiko PRD yang terjadi**, bukan sebagai pengurangan scope diam-diam.
- **Untuk wiring development sekarang,** section tetap tampil dengan data contoh. Penyembunyian diatur per tenant sesuai hasil PoC.

### 4d. Kolom Staff pada Status Live

- **Kolom Staff dihapus dari Status Live.**
  - Kolom ini tidak ada di spesifikasi Status Live (FSD SQ-10), dan PRD menghitung staf per zona, bukan per kasir (FR-C09).
  - Jumlah staf per zona tetap terlihat di tabel Staff Coverage.
- Kalau nanti sumber mampu menghitung staf per kasir, penambahan kolom ini dibahas ulang.

---

## 5. Tabel "Status Live"

### 5a. Bottleneck Score

- **Ya, formula draft dipakai.**
  - Contohnya sudah dicek: 37,5 + 25 = 62,5; tepat di batas = 50; dua kali batas atau lebih = 100.
  - Ini menutup FSD OQ-04.
- **Ya, bobotnya sama, masing-masing 50%.**
- **Ya, skala dan batas maksimum sesuai.** Batas dua kali lipat mencegah satu antrean ekstrem membuat semua skor 100 sehingga urutannya tidak berguna.
- **Ya, skor hanya untuk urutan.** Status tetap mengikuti 2b.
  - Skor bisa 50 sementara Status masih Normal karena durasi belum terpenuhi. Itu wajar karena keduanya menjawab hal yang berbeda.
- **Ya, batas antrean mengikuti konfigurasi 2a,** termasuk nilai per service point. Target SLA memakai yang sudah tersedia.
- **Tambahan: bila salah satu faktor tidak punya data,** skor dihitung dari faktor yang ada saja dan ditandai **parsial**.
  - Faktor yang kosong tidak boleh dihitung 0. Kalau dihitung 0, kasir yang sensornya mati justru tampak paling sehat.

### 5b. Served

- **Served menghitung orang bila sumber vision mendukung.** Kalau tidak, jumlah transaksi completed **boleh dipakai sebagai pengganti** (FSD §6.5).
- **Satuan wajib ikut sumbernya:**
  - dari vision → **"214 orang"**;
  - dari POS → **"214 transaksi"**.
  - Keduanya tidak boleh dijumlahkan atau ditampilkan dengan label yang sama. Satu bill bisa mewakili empat tamu.
- **Bila kedua sumber tersedia,** tampilkan satu saja dengan prioritas vision (orang). Transaksi POS tampil di tooltip.
- **Ya, POS boleh dipakai di Status Live, dengan dua syarat:**
  - Satuan dan tanggal data ditulis di sel itu sendiri, misalnya **"214 transaksi · 3 Nov"** (PRD FR-J05: freshness wajib terlihat).
  - Bila tanggal data bukan hari ini, sel diredupkan. Data POS masuk lewat import dan umumnya H-1.
- **Sumber POS butuh kolom service point pada berkas import POS.** Outlet yang tidak mengisinya hanya mendapat Served dari vision.

### 5c. Abandoned jika sumber belum mendukung

- **Sumber tidak mampu membedakan orang yang pergi dari orang yang maju dilayani:** kolom **disembunyikan** (FSD §10.1).
- **Sumber mampu, tetapi data outlet atau periode ini belum ada:** kolom tampil dengan **N/A** (FSD G-SQ-08).
  - Dua aturan FSD ini tidak bertentangan. Keduanya membahas dua kondisi yang berbeda.
- **Bila tampil, nilainya wajib berlabel "estimasi"** dan metodologinya terlihat (PRD FR-E04).

---

## 6. Tab "Riwayat Spike"

### 6a. Mulai episode

- **Ya, spike memakai batas dan durasi yang sama dengan Status Kritis dan alert Queue Overload:** lebih dari 8 orang selama 5 menit, termasuk nilai per service point (FSD §6.4).
  - Satu rule untuk tiga tampilan, supaya daftar spike dan daftar alert tidak berbeda isinya untuk menit yang sama.
- **Kasus "lewat batas 3 menit, turun, lalu naik lagi 2 menit": hitungan dimulai ulang. Episode belum terbentuk.**
  - Durasi minimum harus dipenuhi **berturut-turut** (FSD §6.4, AC-SQ-01). Kalau potongan-potongan pendek digabung, lonjakan sesaat ikut menjadi spike.
- **Penggabungan hanya berlaku setelah episode berjalan.** Lihat 6b.

### 6b. Selesai episode

- **Episode tidak langsung selesai pukul 10.06.**
- **Episode dinyatakan selesai setelah antrean berada di bawah atau tepat pada batas selama 5 menit berturut-turut.** Waktu selesai dicatat **saat antrean pertama kali turun**.
  - Pada contoh di dokumen: episode **10.00–10.06**, durasi 6 menit, dipastikan selesai pukul 10.11.
  - Masa tunggu 5 menit mencegah satu keramaian terpecah menjadi banyak episode.
  - Waktu selesai tidak ditulis 10.11, supaya durasi episode tidak selalu bertambah 5 menit.
- **Bila antrean naik lagi sebelum 5 menit,** episode yang sama berlanjut dan durasinya terus dihitung.
- **Masa tunggu 5 menit adalah setting rule (cooldown),** bukan angka tetap di layar (PRD FR-I01, FR-I11).

---

## Tindak lanjut setelah kemampuan sumber diketahui

- **Interval Service-Level Compliance mengikuti sumber waktu tunggu,** bukan sumber pengunjung.
  - Waktu tunggu tersedia per 15 menit → pakai 15 menit. Hanya per jam → pakai per jam.
- **Penyebutnya ditulis,** misalnya **"87% dari 48 interval"** (PRD §12.1: target dan denominator terlihat).
- **Tooltip menjelaskan artinya:** persentase **interval** yang memenuhi SLA, bukan persentase **pelanggan**.
- **Avg Wait Time, Max Tunggu, dan Abandoned** mengikuti aturan umum (tampil, sembunyi, atau N/A) setelah konfirmasi dari Mas Agung.

---

## Dokumen yang perlu diperbarui setelah jawaban ini

- **FSD SQ-04 dan SQ-05:** perilaku rentang (hanya hari ini vs lebih dari satu hari), dan definisi angka harian sebagai puncak bersamaan.
- **FSD SQ-09 dan contoh respons §6.7:** rasio periode memakai staf-jam.
- **FSD SQ-10:** kolom Staff dihapus.
- **FSD §6.4:** nilai default cooldown spike 5 menit, dan aturan perhitungan durasi minimum berturut-turut.
- **Rule library:** rule Understaffing Risk memakai target rasio per zona. Okupansi tidak ikut status service point.
- **Checklist onboarding:** persetujuan nilai batas oleh customer per format outlet, dan mapping kamera sampai service point.
