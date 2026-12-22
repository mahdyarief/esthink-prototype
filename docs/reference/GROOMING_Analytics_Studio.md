# Analytics Studio (Custom Dashboard): Bahan Diskusi Awal Grooming

| | |
|---|---|
| Status | Draft untuk diskusi, belum menjadi keputusan |
| Tanggal | 22 Desember 2026 |
| Sumber utama | [Catatan meeting 22 Desember](reference/meet1.md) · [rekaman](https://fathom.video/share/csPDcxEHfKAgQLJDK_PyyZPojhB4zxYx) |
| Dokumen terkait | [FSD Studio v3.0](FSD_ESTHINK_v3.0_Studio_SelfService.md) · [Ringkasan PRD v3.0](ESTHINK_PRD_v3.0_summary.md) · [Task breakdown](ESTHINK_FASE_2_TASK_BREAKDOWN.md) |
| PIC | Mahdy (prototipe) · Agung (review) |

Penanda: **[MEETING]** dari catatan meeting · **[DOKUMEN]** dari PRD/FSD/prototipe · **[RISET]** dari sumber luar (bagian 9) · **[USULAN]** rekomendasi penyusun, perlu disetujui.

## 1. Ringkasan

Meeting sepakat memakai alur ala Metabase untuk dashboard kustom: **Sumber Data → Question → Model → Dashboard**. Data eksternal di-query langsung dan di-cache di Redis.

Ada empat hal yang perlu diputuskan sebelum pengembangan:

1. **Query langsung bertentangan dengan PRD/FSD.** Keduanya menyatakan tidak ada query langsung ke source system.
2. **Metabase tidak mendukung join lintas database.** Catatan meeting menganggap Model bisa menggabungkannya. Kalau kita butuh, kita harus membangunnya sendiri.
3. **Isi widget berbeda.** Di meeting, widget membaca Model. Di FSD, widget hanya membaca metrik yang terdefinisi.
4. **Prototipe Analytics Studio sudah ada.** Pekerjaan Mahdy lebih tepat menyesuaikannya daripada membuat dari nol.

**Rekomendasi [USULAN]:** pakai mode hybrid. Satu sumber boleh live dengan cache; gabungan lintas sumber dan REST API disinkronkan dulu menjadi dataset. Rilis pertama tetap memakai data yang sudah ada di ESTHINK.

## 2. Hasil meeting

**Masalah [MEETING].** Dashboard fase 1 bersifat preset dan tidak bisa dikustomisasi. Fase 2 perlu dashboard kustom yang mirip Tableau atau Power BI.

> Catatan meeting menulis "Pest 1" dan "Pest 2". Dokumen ini membacanya sebagai "Fase 1" dan "Fase 2" karena kemungkinan salah transkrip. Mohon dikonfirmasi.

| Topik | Arah dari meeting |
|---|---|
| Model kerja | Mengikuti Metabase: Sumber Data → Questions → Models → Dashboards |
| Sumber eksternal | PostgreSQL, MySQL, MS SQL, dan REST API, terhubung langsung |
| File | CSV/Excel diunggah ke sistem |
| Penyimpanan | Data eksternal tidak disimpan di database utama; hasil query di-cache di Redis |
| REST API | Lewat modul pipeline: meratakan JSON bertingkat dan memetakan field |
| Data internal | Data kolektor (mis. kamera) tetap di database utama |
| Layar | Admin Data (host, kredensial, SSH), Query Builder/SQL, Data Models, Dashboard Builder |
| Tampilan akhir | Dashboard kustom muncul di daftar dashboard Analytics Studio |

## 3. Istilah yang dipakai bersama

| Istilah | Arti | Contoh |
|---|---|---|
| Sumber Data | Koneksi read-only ke database, API, atau file | DB ERP cabang |
| Question | Satu query tersimpan, dari query builder atau SQL | Penjualan harian per outlet |
| Model | Tabel siap pakai: nama kolom, tipe, dan deskripsi sudah dirapikan | "Penjualan Outlet" |
| Metrik | Definisi angka yang berlaku sama di semua dashboard | Rata-rata nilai transaksi |
| Dashboard | Kumpulan widget dengan filter bersama | Performa Outlet Mingguan |

Metabase memposisikan Model sebagai titik awal untuk membuat Question baru, jadi alurnya bisa bolak-balik: Question → Model → Question → Dashboard [RISET 1].

## 4. Perbedaan yang harus diselesaikan

| # | Hasil meeting | Kondisi saat ini | Yang perlu diputuskan |
|---|---|---|---|
| 1 | Query langsung ke DB eksternal | PRD §11.1 dan FSD §2: tidak ada query langsung ke source system. ADR-39/40 masih [PROPOSED] | Ubah ADR, atau pertahankan sinkronisasi |
| 2 | Model menggabungkan beberapa database | Metabase hanya mendukung tabel dari database yang sama [RISET 1, 2] | Apakah wajib, dan memakai mesin apa |
| 3 | Widget dibangun dari Model | FSD BR-DB-01: widget hanya membaca metrik, tanpa SQL atau kolom mentah | Apakah Model boleh langsung dipakai widget |
| 4 | SQL mentah ke sumber data | FR-S13 berprioritas Should, khusus Data Analyst, dan hanya pada view semantic/dataset | Siapa yang boleh, dan terhadap data apa |
| 5 | Cache di Redis | FSD: cache 60 detik. PRD/FSD tidak menyebut Redis | Durasi cache dan komponen infrastruktur baru |
| 6 | Data kolektor di PostgreSQL | FSD §2: definisi di PostgreSQL, nilai metrik di InfluxDB | Konfirmasi arsitektur aktual ke backend |
| 7 | Dashboard kustom menggantikan preset | FR-S03: dashboard default tetap ada dan bisa di-clone | Usul: preset tetap ada sebagai template |
| 8 | Koneksi ke DB eksternal | FR-S14: Studio harus berjalan penuh di Edge tanpa internet | Di Edge, sumber dibatasi ke jaringan lokal? |

**Prototipe yang sudah ada [DOKUMEN].** `esthink-prototype` sudah memiliki menu Analytics Studio: Dashboard, Data Preparation, Pipeline Monitor, Model Data, Metric Builder, Report Builder, Explore, dan Lineage.

- Wizard sumber data sudah mencakup PostgreSQL, MySQL, MS SQL, dan file. Alurnya adalah **jadwal sinkron**, bukan query langsung.
- Belum ada: konfigurasi SSH, serta Question sebagai objek tersendiri.
- Adapter REST dan editor SQL baru berupa simulasi.

## 5. Best practice

### 5.1 Live query atau sinkronisasi

- Microsoft menyarankan **import sebagai default** untuk Power BI. Query langsung (DirectQuery) dipakai bila ada alasan khusus seperti kebutuhan near real-time, volume terlalu besar, atau aturan kedaulatan data [RISET 3].
- Pada query langsung, setiap visual mengirim satu atau beberapa query ke sumber. Kecepatannya bergantung pada database klien [RISET 3].
- Cache membantu query yang berulang, tetapi pembuka pertama setelah cache habis tetap menunggu [RISET 4].

**Implikasi:** Redis mengurangi beban, tetapi tidak memperbaiki query yang lambat dan tidak bisa melakukan join sendiri.

### 5.2 Gabungan lintas database

- Metabase sengaja tidak menyediakannya karena data harus ditarik ke memori aplikasi dan sulit diskalakan. Saran utamanya adalah data warehouse [RISET 2].
- Bila hanya perlu dua garis dalam satu grafik, gabungkan dua seri di widget tanpa join database [RISET 2].
- Dokumentasi Metabase kini menyarankan mempertimbangkan **Transforms** sebagai pengganti Models [RISET 1].
- Mesin yang bisa dievaluasi: DuckDB dapat menggabungkan PostgreSQL dan MySQL dalam satu query [RISET 5]. Trino mendukung banyak sumber, tetapi join hanya bisa didorong ke sumber bila tabelnya berasal dari catalog yang sama [RISET 6].

### 5.3 Cache

- Metabase menyediakan kebijakan berbasis durasi, jadwal, dan adaptif (berdasarkan lama query) [RISET 4].
- Refresh otomatis di Metabase tidak tersedia bila row-level security aktif, karena hasil tiap pengguna berbeda [RISET 4].
- **[USULAN]** Cache key wajib memuat tenant, cakupan akses, versi query, dan filter. Tanpa itu, data satu pengguna bisa tampil ke pengguna lain.
- **[USULAN]** Tampilkan "Data per 10.15" di setiap widget, sediakan tombol muat ulang, dan batasi ukuran hasil yang di-cache.

### 5.4 Keamanan koneksi

- Pakai user database khusus dengan akses baca, hanya ke tabel yang diperlukan [RISET 7].
- SSH tunnel dipakai bila koneksi langsung tidak memungkinkan atau dilarang kebijakan keamanan [RISET 8].
- Host yang diisi pengguna membuka risiko SSRF, yaitu server kita dipakai untuk menjangkau jaringan internal. OWASP menyarankan allowlist, tidak mengikuti redirect, dan pembatasan di tingkat jaringan [RISET 9].
- **[USULAN]** Kredensial disimpan terenkripsi, tidak pernah ditampilkan lagi, dan tidak masuk log. Hanya admin yang dapat mengelola koneksi.
- **[USULAN]** SQL hanya `SELECT`, satu pernyataan, dengan timeout dan batas baris. Parser saja tidak cukup; hak read-only di database tetap wajib.

### 5.5 Akses data antar tenant

- Pembatasan data harus diterapkan saat query atau di lapisan data, bukan lewat filter di frontend [RISET 10].
- **Celah yang perlu dibahas:** FSD menambahkan filter site secara otomatis, tetapi SQL bebas ke DB eksternal belum tentu punya kolom site. **[USULAN]** Model tanpa pemetaan site hanya boleh dibagikan sebagai "Data organisasi", mengikuti BR-GL-05.

### 5.6 Konsistensi angka

- Definisi metrik sebaiknya terpusat supaya semua tim memakai angka yang sama [RISET 11].
- FSD sudah punya alur Draft → Reviewed → Certified. **[USULAN]** Pertahankan, dan beri label "Belum tersertifikasi" pada angka yang langsung berasal dari Model.

### 5.7 Desain dashboard

- Mulai dari keputusan yang ingin dibantu, lalu pilih datanya [RISET 12].
- Utamakan query builder dibanding SQL agar pengguna non-teknis bisa melanjutkan eksplorasi [RISET 12].
- Metabase menyarankan maksimal 10 kartu per dashboard untuk performa [RISET 13]. Batas FSD saat ini 12 widget.

## 6. Opsi arsitektur

| | A. Live + Redis | B. Sinkronisasi penuh | C. Hybrid (disarankan) |
|---|---|---|---|
| Cara kerja | Semua query langsung ke sumber | Semua data disalin terjadwal | Live untuk satu sumber; sinkron untuk lintas sumber dan REST |
| Kesegaran data | Paling baru, dibatasi durasi cache | Sesuai jadwal | Dipilih per Model |
| Beban ke DB klien | Tinggi dan sulit ditebak | Rendah dan terjadwal | Terkendali |
| Join lintas sumber | Perlu mesin query tambahan | Bisa di dataset store | Bisa lewat dataset |
| Data klien tersimpan di kita | Hanya cache sementara | Ya | Hanya Model yang disinkronkan |
| Kesesuaian PRD/FSD | Perlu mengubah ADR | Paling sesuai | Perlu pengecualian ADR yang terbatas |
| Risiko utama | Sumber lambat atau mati, dashboard ikut gagal | Penyimpanan bertambah | Dua jalur yang harus dirawat dan diuji |

**Alasan memilih C [USULAN]:** kebutuhan data terkini dari meeting tetap terpenuhi, sedangkan join yang berat tidak berjalan di memori aplikasi. Dataset disimpan **terpisah dari tabel operasional**, sejalan dengan keinginan meeting untuk menjaga database utama.

Bila Agung tetap menghendaki data eksternal sama sekali tidak disimpan, pilih A dan keluarkan join lintas database dari lingkup awal.

```mermaid
flowchart LR
  DB[(DB eksternal)] -->|satu sumber, read-only| Q[Query service<br/>akses, timeout, limit]
  Q <--> R[(Redis cache)]
  DB -->|lintas sumber, terjadwal| P[Pipeline]
  API[REST API] --> P
  F[CSV / Excel] --> P
  P --> D[(Dataset store)]
  D --> Q
  E[(Data ESTHINK)] --> Q
  Q --> M[Question / Model / Metrik] --> W[Dashboard]
```

## 7. Usulan lingkup dan backlog

Urutan ini mempertahankan S1 di FSD §18 dan MOM 30 Oktober ("dashboard sendiri dari data yang ada"). Estimasi diisi bersama BE/FE saat grooming.

### Tahap 0: Keputusan dan uji teknis
- Putuskan pertanyaan P0 di bagian 8.
- Uji teknis: query langsung ke PostgreSQL klien contoh, 12 widget, dengan cache kosong dan terisi. Target FSD: P95 di bawah 3 detik.

### Tahap 1: Dashboard dari data ESTHINK

| Story | Kriteria penerimaan awal |
|---|---|
| Sebagai pengguna, saya menyusun dashboard dari data yang ada | Tambah, geser, dan ubah ukuran widget; draft tersimpan otomatis; tampil di daftar setelah dipublikasikan |
| Sebagai pengguna, saya memulai dari dashboard preset | Hasil clone bisa diubah tanpa memengaruhi preset |
| Sebagai pemilik, saya membagikan dashboard | Penerima hanya melihat data sesuai hak aksesnya |

### Tahap 2: Sumber eksternal dan Question (satu sumber)

| Story | Kriteria penerimaan awal |
|---|---|
| Sebagai admin, saya menghubungkan database | Tes koneksi memberi alasan gagal yang jelas; kata sandi tidak pernah tampil lagi; host terlarang ditolak |
| Sebagai admin, saya memakai SSH tunnel | Koneksi berhasil lewat bastion; putusnya tunnel terlihat di status sumber |
| Sebagai pengguna, saya membuat Question tanpa SQL | Pilih tabel, filter, agregasi, lalu pratinjau hasil |
| Sebagai analis, saya membuat Question dengan SQL | Selain `SELECT` ditolak; query berhenti di 30 detik; hasil maksimal 10.000 baris (batas FSD §3.5) |
| Sebagai pengguna, saya menyimpan Question sebagai Model | Nama, tipe, dan deskripsi kolom bisa diatur; daftar pemakainya terlihat |
| Sebagai pengguna, saya tahu kesegaran data | Waktu data tampil; bila sumber mati, widget menampilkan data terakhir dengan peringatan atau pesan gagal |

### Tahap 3: File, REST API, dan gabungan data

| Story | Kriteria penerimaan awal |
|---|---|
| Sebagai analis, saya mengunggah CSV/Excel | Skema divalidasi; baris gagal bisa diunduh; kolom data pribadi terdeteksi |
| Sebagai analis, saya mengubah respons API menjadi tabel | JSON bertingkat diratakan; field bisa dipetakan; ada pratinjau |
| Sebagai analis, saya menggabungkan beberapa sumber | Kunci dan jenis join dipilih; jumlah baris sebelum dan sesudah terlihat; jadwal bisa diatur |

**Di luar lingkup awal [USULAN]:** menulis balik ke sumber, dashboard publik tanpa login, edit bersama secara real-time, dan pembuatan query dengan AI.

### Fokus prototipe Mahdy
1. Tambahkan opsi SSH dan status koneksi pada wizard sumber data.
2. Tambahkan halaman Question: query builder, SQL, dan pratinjau.
3. Sesuaikan Model Data: asal Question, metadata kolom, serta mode live/sinkron.
4. Hubungkan Model ke Report Builder sampai muncul di daftar Dashboard.
5. Tampilkan kondisi kosong, memuat, koneksi gagal, timeout, data lama, dan tanpa akses.

**Skenario demo untuk review Agung:** hubungkan PostgreSQL → buat Question penjualan harian → simpan sebagai Model → pasang di dashboard → publikasikan → buka sebagai pengguna dengan akses satu outlet.

## 8. Pertanyaan untuk grooming

| # | Prioritas | Pertanyaan | Usulan jawaban | Pemutus |
|---|---|---|---|---|
| 1 | P0 | Live, sinkronisasi, atau hybrid? | Hybrid | Product + Engineering |
| 2 | P0 | Apakah join lintas database wajib di rilis pertama? Apa contoh kasus nyatanya? | Tidak; masuk Tahap 3 | Product |
| 3 | P0 | Apakah ADR-39/40 diubah untuk mengizinkan query langsung? | Ya, terbatas read-only dan satu sumber | Product + Architect |
| 4 | P0 | Apakah widget boleh membaca Model langsung? | Boleh, dengan label "Belum tersertifikasi" | Product |
| 5 | P0 | Tahap 1 dulu, atau langsung ke sumber eksternal? | Tahap 1 dulu | Product |
| 6 | P0 | Membangun sendiri atau menanam Metabase? | Bangun sendiri dengan alur serupa. Penanaman perlu cek lisensi: edisi open source memakai AGPL, dan ada opsi lisensi embedding/komersial [RISET 14] | Product + Legal |
| 7 | P1 | Siapa yang boleh menulis SQL dan mengelola koneksi? | SQL: Data Analyst. Koneksi: Org Admin | Product + Security |
| 8 | P1 | Seberapa segar data yang dibutuhkan? | Default cache 60 detik, bisa diatur per sumber | Product |
| 9 | P1 | Bagaimana akses per outlet pada data eksternal? | Wajib petakan kolom site, atau tandai "Data organisasi" | Product + Security |
| 10 | P1 | Database mana yang didukung lebih dulu? | PostgreSQL, lalu MySQL dan MS SQL | Engineering |
| 11 | P1 | Apakah sumber eksternal berlaku di Edge? | Hanya sumber di jaringan lokal klien | Product + Engineering |
| 12 | P2 | Apakah fitur ini termasuk lisensi atau add-on? | Ikuti keputusan terbuka PRD §25.2 | Business |

### Usulan agenda (60 menit)

| Durasi | Bahasan | Hasil |
|---|---|---|
| 5 menit | Tujuan dan istilah | Pemahaman yang sama |
| 20 menit | Pertanyaan P0 nomor 1–4 | Keputusan arsitektur |
| 15 menit | Alur dan prototipe | Daftar revisi UI |
| 15 menit | Lingkup, urutan, dan story Tahap 1–2 | Backlog awal |
| 5 menit | PIC dan tenggat | Tindak lanjut |

### Tindak lanjut

| PIC | Tugas | Asal | Tenggat |
|---|---|---|---|
| Mahdy | Membuat prototipe HTML berdasarkan alur Metabase | [MEETING] | Belum ditentukan |
| Agung | Meninjau prototipe sebelum pengembangan dimulai | [MEETING] | Belum ditentukan |
| Belum ada | Menyiapkan 2–3 kasus dashboard nyata beserta sumber datanya | [USULAN] | Sebelum grooming |
| Belum ada | Memperbarui ADR-39/40 dan FSD setelah keputusan P0 | [USULAN] | Setelah grooming |

## 9. Sumber riset

Diakses 22 Desember 2026.

1. Metabase, [Models](https://www.metabase.com/docs/latest/data-modeling/models/models)
2. Metabase, [Combining data from different databases](https://www.metabase.com/learn/metabase-basics/querying-and-dashboards/questions/cross-db-joins)
3. Microsoft, [DirectQuery in Power BI](https://learn.microsoft.com/en-us/power-bi/connect-data/desktop-directquery-about)
4. Metabase, [Caching query results](https://www.metabase.com/docs/latest/configuring-metabase/caching)
5. DuckDB, [Multi-database support](https://duckdb.org/2024/01/26/multi-database-support-in-duckdb)
6. Trino, [Pushdown](https://trino.io/docs/current/optimizer/pushdown.html)
7. Metabase, [Database users, roles, and privileges](https://www.metabase.com/docs/latest/databases/users-roles-privileges)
8. Metabase, [SSH tunneling](https://www.metabase.com/docs/latest/databases/ssh-tunnel)
9. OWASP, [SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)
10. Luzmo, [Embedded analytics security](https://www.luzmo.com/blog/embedded-analytics-security) (blog vendor)
11. dbt, [Semantic Layer](https://docs.getdbt.com/docs/use-dbt-semantic-layer/dbt-sl)
12. Metabase, [BI dashboard best practices](https://www.metabase.com/learn/metabase-basics/querying-and-dashboards/dashboards/bi-dashboard-best-practices)
13. Metabase, [My dashboard is slow](https://www.metabase.com/docs/latest/troubleshooting-guide/my-dashboard-is-slow)
14. Metabase, [Licenses](https://www.metabase.com/license)
