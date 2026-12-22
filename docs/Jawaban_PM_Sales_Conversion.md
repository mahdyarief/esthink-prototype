# Jawaban PM — Sales & Conversion Retail/F&B

- Dijawab per nomor. Tiap poin: **keputusan** dulu, lalu alasan dan acuan.
- Acuan: PRD ESTHINK v2.0 (Estrada) dan FSD ESTHINK v1.3.

**Aturan umum untuk seluruh jawaban**

- **Uang hanya digabung bila currency sama.** Rasio gabungan selalu Σ pembilang ÷ Σ penyebut, bukan rata-rata rasio (FSD §2, PRD FR-H01).
- **Semua aturan N/A juga berlaku di ekspor dan laporan.** Dashboard dan file ekspor harus menampilkan nilai dan keterangan yang sama (PRD release gate *Report parity*).
- **Tab F&B tidak memakai istilah conversion.** Berlaku untuk label, kolom, tooltip, dan satuan persen pada target bill (PRD §12.3, FSD AC-SC-03).

---

## 1. Panel "Revenue Opportunity — Estimasi"

### 1a. Batas satu outlet untuk MVP

- **Boleh satu outlet dahulu, hanya sebagai tahap wiring.** Gabungan multi-outlet **tidak ditunda ke Phase 2** dan tetap masuk MVP.
  - PRD memakai opportunity pada tampilan lintas outlet: Overview Executive/Regional dan laporan Executive Overview ("KPI network … opportunity"). FR-F07 berstatus Must.
- **Cara menggabungkan multi-outlet:** hitung opportunity tiap outlet dengan target dan inputnya sendiri, lalu jumlahkan.
  - Outlet yang sudah mencapai target dihitung **0**. Outlet itu tidak mengurangi peluang outlet lain.
  - Contoh: Outlet A (target 25%, aktual 20%) menghasilkan nilai sesuai rumus. Outlet B (target 10%, aktual 15%) = 0. Total = nilai Outlet A.
  - Jangan menghitung dari conversion gabungan. Hasil Outlet B yang melebihi target akan menutupi kekurangan Outlet A.
- **Selama gabungan belum tersedia:** pesan **"N/A — pilih satu outlet untuk melihat estimasi"** boleh dipakai.
- **Outlet dengan currency berbeda:** N/A sesuai 2a.
- Contoh API di FSD SC-R08 (`outlet_id=all`) akan disesuaikan dengan aturan ini.

### 1b. Periode estimasi mengikuti filter

- **Ya, periode mengikuti filter tanggal.** Label "/ minggu" diganti label periode, misalnya **"1–7 Nov 2026"** (FSD SC-R08, G-SC-03).
- **Rumus Retail tetap** `(target − aktual) × visitor × ATV`, dengan contoh Rp500.000 seperti di dokumen.
- **Panel menampilkan inputnya:** target, sumber target, aktual, visitor, dan ATV (PRD FR-F07: asumsi dan formula wajib terlihat).
- **Target sudah tercapai:** tampil **"Tidak ada peluang terukur"**, bukan Rp0 (FSD AC-SC-07).
- **Kualitas data INSUFFICIENT:** panel tidak eligible dan menampilkan alasannya (PRD §12.2 "hanya jika quality pass").
- **Ada tanggal tanpa data POS:** hitungan hanya memakai tanggal yang punya data POS **dan** visitor, diberi badge "POS n/m hari" (FSD AC-SC-13).
- Disclaimer **"estimasi, bukan jaminan revenue"** tetap tampil.

---

## 2. Nilai uang saat memilih beberapa outlet

### 2a. Currency berbeda

- **Ya, nilai uang gabungan tampil N/A** dengan keterangan **"Currency berbeda — pilih outlet dengan currency yang sama"**. Konversi kurs ditunda.
  - FSD §3.9 sudah menolak import yang currency-nya beda dari currency outlet karena MVP tidak mengonversi kurs. PRD FR-H01 mensyaratkan currency konsisten.
- **Berlaku untuk semua komponen uang di bagian 2:** Revenue / Visitor, Avg Transaction Value, Revenue / Onsite Visitor, kolom Revenue di Order Mode, dan Revenue / Visitor di Overview.
- **Metrik non-uang tetap digabung,** misalnya conversion, bill ratio, dan jumlah transaksi.
- **Order Mix: jumlah transaksi dan share tetap tampil.** Share dihitung dari jumlah order, bukan dari uang. Hanya kolom Revenue gabungan yang N/A.

---

## 3. Panel "Revenue Opportunity — Estimasi" pada F&B

### 3a. Formula estimasi yang dipakai

- **Keputusan: Pilihan B, berbasis target RPOV.**
  - Rumus `MAX(target RPOV − aktual RPOV, 0) × visitor onsite`.
  - Contoh di dokumen menghasilkan **Rp500.000**.
- **Definisinya sama dengan card RPOV No17** supaya angka panel dan card tidak berbeda:
  - Pembilang = pendapatan neto dine-in + takeaway. Delivery dikecualikan (PRD FR-F06).
  - Visitor = visitor entrance.
  - Target RPOV diambil dari konfigurasi Outlet.
- **Label: "Peluang revenue onsite (estimasi)".** Panel menampilkan target RPOV, aktual RPOV, dan visitor onsite.
- **Alasan Pilihan A tidak dipakai:**
  - Hasilnya bisa naik hanya karena satu pembayaran dipecah jadi beberapa bill, padahal pendapatannya sama.
  - Pilihan A bergantung pada kamera dining area. Sumber ini paling sering belum ada (FSD §7.6: "Bersyarat").
  - Bill-to-Visitor Ratio sendiri masih berstatus PROPOSED di PRD (ADR-09). Pilihan A membangun rumus di atas keputusan yang belum disahkan.
- **Batas outlet dan periode mengikuti jawaban 1a dan 1b.**
- FSD SC-F10 akan direvisi dari Pilihan A ke Pilihan B.

---

## 4. Tabel "Revenue per Zona"

### 4a. Batas satu outlet

- **Ya, satu outlet dahulu untuk Retail dan F&B.** Pesan **"N/A — pilih satu outlet"** boleh dipakai saat memilih beberapa outlet atau Semua Outlet.
- **Untuk gabungan nanti,** zona antar-outlet digabung menurut **kategori zona yang setara**, bukan menurut nama zona (PRD FR-D04). Jadi Beauty Jakarta dan Beauty Bali digabung hanya bila keduanya berkategori sama, dan currency-nya juga sama.

### 4b. Arti zona pada revenue

- **Tab Retail: tabel disembunyikan di MVP.** Atribusi seluruh nilai bill menurut zona POS tidak dipakai.
  - Di Retail, zona pada transaksi POS adalah lokasi kasir. Kalau dipakai, hampir semua revenue jatuh ke zona Checkout, jadi tabelnya tidak menjawab pertanyaan "zona produk mana yang menghasilkan".
  - PRD FR-F09 melarang klaim atribusi item tanpa tautan transaksi–zona. FSD SC-R09 menyembunyikan widget ini sampai template line item tersedia.
- **Syarat untuk menampilkannya kembali:**
  - template import POS memuat rincian item (kategori dan nominal per item);
  - mapping kategori produk → zona sudah diisi.
- **Prioritasnya Should (FR-F09),** jadi menyembunyikan tabel ini tidak mengurangi scope Must.

### 4c. Judul dan rasio pada F&B

- **Ya, tabel tetap tampil di tab F&B** dengan judul **"Revenue per Area"** (FSD SC-F11).
  - Judul "Revenue per Zona (Retail)" di tab F&B dicatat FSD sebagai pelanggaran aturan metodologi (G-SC-01).
- **Kolom rasio tidak ditampilkan.** Revenue tetap tampil.
  - Bill-to-Visitor per area butuh visitor per area, artinya kamera per area dining. Sumber ini belum bisa diandalkan.
- **Kolom conversion dihapus dari tabel F&B, bukan diisi N/A.** Kata conversion dilarang muncul di tab F&B, termasuk sebagai header kolom yang kosong.

### 4d. Kolom, populasi dan cakupan Revenue per Area F&B

- **Kolom mengikuti FSD:** Area, Revenue, Share %, Bill, dan Avg bill value.
- **Populasinya hanya dine-in.**
  - Tabel ini menjawab area makan mana yang menghasilkan. Takeaway tidak memakai area makan.
  - Contoh di dokumen: revenue Indoor = **Rp200.000**.
  - Delivery dikecualikan (PRD FR-F06).
- **Share % = revenue area ÷ total revenue dine-in yang punya area valid.** Di bawah tabel tampil keterangan cakupan, misalnya **"Mencakup 92% bill dine-in"**.
  - Dengan begitu total Share % selalu 100%. Bagian yang tidak teratribusi tetap terlihat dari angka cakupannya.
- **Ambang 80% dipakai.** Pada contoh cakupan 60%, tabel diganti empty state:
  - **"Cakupan area 60% dari bill dine-in (minimal 80%). Lengkapi kolom area pada berkas import POS."**
  - Alasan: di bawah 80%, area yang paling rajin diisi kasir akan tampak paling besar, padahal belum tentu begitu.
- **Ambang 80% dicatat dalam tabel quality gate per KPI** bersama syarat eligible Opportunity (1b) dan ambang 70% Party Size. Tabel ini menjawab open decision PRD *"Data quality gate minimum untuk setiap KPI"*.

---

## Dokumen yang perlu diperbarui setelah jawaban ini

- **FSD SC-R08:** contoh multi-outlet memakai penjumlahan opportunity per outlet.
- **FSD SC-F10:** diganti ke Pilihan B (RPOV).
- **FSD SC-F11 dan §7.6:** populasi Revenue per Area F&B = dine-in, bukan semua mode.
- **PRD ADR-09:** status Bill-to-Visitor Ratio perlu disahkan, dari PROPOSED menjadi DECIDED.
- **Tabel quality gate per KPI:** dibuat satu tabel untuk Opportunity, Revenue per Area, dan Party Size.
