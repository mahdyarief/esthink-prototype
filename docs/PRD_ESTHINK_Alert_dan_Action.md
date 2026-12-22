# PRD — ESTHINK Alert & Actions

> Versi terbaru dan terlengkap ada di `PRD_ESTHINK_Alert_dan_Action.docx` (v1.2, 9 November 2026). Bila berbeda, yang berlaku adalah versi .docx.

**Melihat alert outlet, menindaklanjutinya lewat Ticketing, dan mengatur aturannya**

| Item | Keterangan |
|---|---|
| Halaman | ESTHINK — Retail & F&B ▸ Alert & Actions |
| Tab | **Inbox** dan **Alert Rules**. Tab Action Board dihapus (lihat 1.1) |
| Domain | Retail dan F&B (alert dari outlet, zona, dan service point) |
| Dokumen terkait | PRD Alert Center v1.4 (pola tiket otomatis yang sama untuk IT dan Fleet), modul Ticketing |
| Referensi desain | Mockup: Inbox (tabel alert), modal Detail Alert, daftar Alert Rules, form Buat/Edit Rule, dialog Hapus Alert Rule |
| Tanggal | 5 November 2026 |

---

## 1. Ringkasan

Alert & Actions adalah tempat tim outlet melihat kejadian yang menyimpang dari target: antrean terlalu panjang, waktu tunggu lewat batas, CSAT turun, data kamera berhenti mengalir, dan sejenisnya. Alert terbit dari aturan di tab Alert Rules.

Penanganan alert **seluruhnya dilakukan di Ticketing**. Halaman ini hanya untuk melihat alert, mengonfirmasi (Acknowledge), menyelesaikan (Resolve), dan membuka tiketnya. Penugasan orang, batas waktu, catatan pekerjaan, dan bukti penyelesaian semuanya ada di tiket.

- **Alert Critical otomatis membuat tiket** P0 di Ticketing, bermodul ESTHINK, tanpa grup dan tanpa petugas, sehingga masuk ke Semua Tiket untuk ditugaskan.
- **Alert Warning dan Info tidak otomatis bertiket.** Bila perlu ditindaklanjuti orang lain, pengguna menekan **Cek Tiket** dan form Buat Tiket di Ticketing terbuka sudah terisi dari alert.

### 1.1 Mengapa Action Board dihapus

Action Board di prototype mencatat tindakan, pemilik, due date, evidence, dan status In Progress / Resolved. Semua itu sudah dimiliki Ticketing: petugas, target SLA, status Baru → Diterima → Dikerjakan → Menunggu Approval → Selesai, unggah evidence, dan approval supervisor. Menyimpan dua papan tindakan membuat pekerjaan yang sama tercatat di dua tempat dengan status yang bisa berbeda.

Akibatnya:

| Yang ada di Action Board | Penggantinya |
|---|---|
| Catat Action, Owner, Due date | Buat Tiket (petugas dan target SLA tiket) |
| Kolom In Progress / Resolved / Open | Status tiket di Ticketing |
| Lampiran evidence | Unggah evidence di tiket |
| Before / After | Tetap ada di alert (section Before / After di modal Detail) dan dicatat di timeline tiket |
| Recurring plan, improvement experiment | Tidak dibawa ke MVP (bagian 10) |

---

## 2. Masalah yang diselesaikan

| Siapa | Yang ingin diketahui / dilakukan |
|---|---|
| Outlet Manager | "Saat antrean checkout meledak, saya mau langsung tahu, dan tahu siapa yang sedang menanganinya." |
| Ops / Regional Manager | "Setiap kejadian kritis di outlet harus ada yang memegang, dan saya bisa memantau penyelesaiannya di satu tempat." |
| CX Manager | "Kalau CSAT turun, saya mau tugaskan perbaikannya ke tim outlet dan melihat apakah skornya naik setelahnya." |
| Admin ESTHINK | "Saya mau mengatur kapan alert terbit tanpa membuat tim kebanjiran notifikasi." |

---

## 3. Hak akses

| Akses | Yang bisa dilakukan |
|---|---|
| Alert & Actions — ubah | Melihat Inbox dan detail, Acknowledge, Resolve, Cek Tiket |
| Alert & Actions — lihat | Melihat Inbox dan detail saja. Tombol Acknowledge dan Resolve tidak ditampilkan. Cek Tiket mengikuti hak akses Ticketing |
| Alert Rules — ubah | Melihat, membuat, mengubah, mengaktifkan/menonaktifkan, dan menghapus aturan |
| Alert Rules — lihat | Melihat daftar dan isi aturan. Tombol Buat Rule, Edit, Hapus, dan sakelar Aktif tidak ditampilkan |
| Tanpa akses | Tab tidak muncul. Bila kedua tab tidak bisa diakses, menu Alert & Actions tidak muncul |

- **Batas outlet:** pengguna hanya melihat alert dari outlet yang menjadi wewenangnya. Outlet Manager Kelapa Gading tidak melihat alert outlet Kemang. Pengguna tanpa batas outlet (mis. Org Admin, Regional Manager) melihat semua outlet.
- **Paket domain:** alert dari aturan berdomain Retail hanya tampil bila tenant punya paket Retail, begitu juga F&B. Aturan berdomain Both dan Core tampil untuk semua tenant ESTHINK.

---

## 4. Cakupan

**Termasuk**
- Tab Inbox: kartu ringkasan, pencarian dan filter, tab severity, tabel alert, paginasi, modal Detail Alert.
- Aksi alert: Acknowledge, Resolve, Cek Tiket.
- Tiket otomatis dari alert Critical dan tiket dari alert Warning/Info lewat Cek Tiket.
- Tab Alert Rules: daftar, buat, ubah, aktif/nonaktif, hapus.
- Penghapusan tab Action Board dan perubahan tautan dari halaman lain yang menuju ke sana.

**Tidak termasuk**
- Alur kerja tiket setelah terbentuk (terima, kerjakan, approval). Mengikuti modul Ticketing yang sudah berjalan.
- Alert Center platform (IT dan Fleet), yang punya PRD sendiri.

---

## 5. Gambaran alur

| Alur | Ringkasan |
|---|---|
| A. Critical | Aturan terpenuhi → alert Critical terbit → sistem membuat tiket P0 berstatus Baru, modul ESTHINK, tanpa grup dan petugas → notifikasi alert memuat kode tiket → pengguna Acknowledge → di Ticketing, tiket di-Reassign ke petugas dan dikerjakan sampai Selesai |
| B. Warning / Info | Alert terbit tanpa tiket → pengguna Acknowledge → bila cukup ditangani sendiri: Resolve, tanpa tiket. Bila perlu orang lain: Cek Tiket → form Buat Tiket terisi dari alert → pilih petugas → tiket Baru masuk Tugas Saya petugas |
| C. Ticketing | Petugas Terima Tiket → Mulai Kerjakan → unggah evidence → ajukan Selesai → supervisor Setujui & Tutup atau Tolak |
| Aturan bersama | Alert dan tiket tidak saling menutup. Alert menjawab "apakah kondisinya masih terjadi"; tiket menjawab "apakah pekerjaannya sudah beres dan disetujui" (7.4) |

---

## 6. Tab Inbox

### 6.1 Struktur halaman

Dari atas ke bawah, mengikuti mockup:
1. Tab halaman: **Inbox · Alert Rules**.
2. Label paket "ESTHINK · Retail & F&B", judul **Alert & Actions**, subjudul "Inbox exception — acknowledge, resolve, dan tindak lanjut lewat tiket". Di kanan: dropdown **Outlet** (bawaan Semua Outlet).
3. Empat kartu ringkasan: Critical, Warning, Info, Resolved.
4. Baris pencarian dan filter: kotak cari, dropdown Status, tombol Reset.
5. Tab severity: Semua Alert, Critical (n), Warning (n), Info (n).
6. Tabel alert, dikelompokkan per severity.
7. Paginasi PREV · 1 2 3 … · NEXT.

### 6.2 Kartu ringkasan

| Kartu | Angka | Keterangan di kartu | Saat diklik |
|---|---|---|---|
| Critical | Alert Critical berstatus Open | "Perlu penanganan segera" | Tab Critical, Status = Open |
| Warning | Alert Warning berstatus Open | "Perlu diperhatikan" | Tab Warning, Status = Open |
| Info | Alert Info berstatus Open | "Informasi seputar outlet" | Tab Info, Status = Open |
| Resolved | Alert yang selesai dalam 24 jam terakhir | "Sudah ditangani · 24 jam terakhir" | Tab Semua Alert, Status = Resolved |

- Angka kartu mengikuti dropdown Outlet, tetapi tidak ikut berubah karena pencarian, tab, atau dropdown Status.
- Klik kartu yang sedang aktif sekali lagi mengembalikan filter ke bawaan. Kartu yang aktif diberi garis tepi berwarna severity-nya.

### 6.3 Pencarian dan filter

| Elemen | Aturan |
|---|---|
| Kotak cari | Placeholder "Cari nama alert, outlet, zona…". Mencocokkan ID alert, nama alert, metrik, outlet, zona, service point, dan kode tiket. Tidak peka huruf besar/kecil, cocok sebagian |
| Dropdown Status | Pilihan: Terbuka (Open + Acknowledged), Open, Acknowledged, Resolved, Semua. Bawaan: **Terbuka**, supaya yang tampil pertama adalah yang masih perlu perhatian |
| Batas Resolved | Pada pilihan Resolved dan Semua, alert Resolved yang tampil hanya yang selesai dalam 30 hari terakhir. Riwayat lebih lama dilihat lewat Reports |
| Dropdown Outlet | Bawaan Semua Outlet. Hanya berisi outlet dalam wewenang pengguna |
| Reset | Mengosongkan kotak cari, Status kembali ke Terbuka, tab kembali ke Semua Alert, dan melepas kartu yang aktif. Dropdown Outlet tidak ikut di-reset. Tombol hanya aktif bila ada filter yang berbeda dari bawaan |

Mengubah pencarian, Status, tab, atau Outlet selalu membawa tabel kembali ke halaman 1.

### 6.4 Tab severity

- Tab: Semua Alert, Critical (n), Warning (n), Info (n). Tab Semua Alert tanpa angka.
- Angka tab = jumlah baris yang tampil di tab itu setelah pencarian, Status, dan Outlet diterapkan, sehingga selalu sama dengan isi tabelnya.

### 6.5 Tabel alert

| Kolom | Isi |
|---|---|
| # | Nomor urut di dalam grup severity, bersambung antarhalaman |
| ID | Kode alert ALT-#### dalam badge berwarna severity |
| Nama Alert | Baris 1: nama aturan (tebal), mis. "Queue Overload". Baris 2 (kecil, abu): metrik, mis. "Queue Length" |
| Outlet | Nama outlet |
| Zona | Zona atau service point. "—" bila alert berlaku untuk seluruh outlet (mis. Source Stale) |
| Severity | Badge CRITICAL / WARNING / INFO |
| Status | Badge OPEN (biru muda), ACKNOWLEDGED (kuning), RESOLVED (hijau) |
| Tiket | Kode tiket sebagai tautan, dengan status tiket di bawahnya (mis. "INC-0142 · Dikerjakan"). Critical: selalu berisi tiket otomatis. Warning / Info: "—" sampai tiketnya dibuat lewat Cek Tiket |
| Petugas | Petugas tiket. "Belum ditugaskan" bila tiket ada tetapi belum punya petugas. "—" bila alert belum bertiket |
| SLA / Due | Batas penyelesaian tiket (jam, mis. "14:30 WIB"; ditambah tanggal bila bukan hari ini). Merah bila sudah lewat. "—" bila alert belum bertiket |
| Aksi | Tombol aksi status (ACK saat Open, RESOLVE saat Acknowledged, tidak ada saat Resolved) dan tombol **Detail** |

- Petugas dan SLA / Due selalu diambil dari tiket. Alert sendiri tidak punya pemilik maupun batas waktu.
- Klik di mana pun pada baris (kecuali kolom Tiket dan Aksi) membuka modal Detail.

### 6.6 Urutan, pengelompokan, dan paginasi

- Grup tampil berurutan Critical → Warning → Info, dengan judul "● CRITICAL · 2 Pemberitahuan". Angkanya = jumlah baris grup itu dalam filter saat ini.
- Di dalam grup: Open dulu, lalu Acknowledged, lalu Resolved. Di dalam status yang sama, yang terbaru di atas.
- 25 baris per halaman. Judul grup diulang di setiap halaman yang memuat grup itu. PREV nonaktif di halaman 1, NEXT nonaktif di halaman terakhir.

### 6.7 Aksi per status

| Status alert | Kolom Aksi di tabel | Tombol di kaki modal Detail |
|---|---|---|
| Open | ACK · Detail | Cek Tiket · Acknowledge |
| Acknowledged | RESOLVE · Detail | Cek Tiket · Resolve |
| Resolved | Detail | Cek Tiket (satu tombol penuh) |

**Acknowledge**
- Langsung tersimpan tanpa dialog. Status menjadi Acknowledged, dengan nama pengguna dan waktunya tercatat.
- Acknowledge tidak mengubah status tiket. Acknowledge berarti "sudah saya lihat", bukan "saya yang mengerjakan". Pengambilan pekerjaan tetap lewat Ticketing.

**Resolve**
- Hanya untuk alert yang sudah Acknowledged, supaya selalu tercatat siapa yang melihatnya.
- Membuka dialog "Tandai alert selesai?" dengan Catatan penyelesaian (opsional, maks. 500 karakter) dan kalimat: "Bila kondisinya masih terjadi, alert baru akan terbit pada pengecekan berikutnya."
- Setelah disimpan: status Resolved, waktu dan nama penyelesai tercatat, dan pengukuran Before / After dimulai (6.9).
- Alert juga selesai sendiri bila kondisinya kembali normal pada dua pengecekan berturut-turut. Penyelesainya tercatat "Sistem".

**Aturan umum**
- Selama aksi diproses, tombol pada alert itu nonaktif supaya tidak terkirim dua kali.
- Bila alert sudah diubah orang lain lebih dulu, tampil pesan "Alert ini sudah dikonfirmasi oleh {nama} pukul {jam}" (atau "sudah diselesaikan") dan barisnya diperbarui.
- Semua aksi tercatat di Audit Log.

### 6.8 Modal Detail Alert

Modal di tengah layar, mengikuti mockup.

- **Kepala:** ID alert, badge severity, badge status, badge versi aturan (mis. "v3 · Retail Pack"), tombol ×.
- **Judul:** nama alert. **Subjudul:** "Outlet · Zona".
- **Tiga section bertumpuk ke bawah** dalam satu modal, tanpa tab: Detail & Evidence, **Tiket** (menggantikan "Action & Owner"), Before / After. Modal ini sudah berada di dalam tab Inbox, jadi isinya tidak dipecah lagi menjadi tab.

**Section Detail & Evidence** (isi sama dengan mockup)

| Bagian | Isi |
|---|---|
| Kotak informasi | Metric, Aktual, Threshold, Durasi di atas threshold, Dibuat, Acknowledged (nama + jam, atau "—") |
| Evidence | Rincian data pemicu dari aturan, mis. panjang antrean, durasi berturut-turut, staf terdeteksi, kamera dan kesegaran datanya |
| Rekomendasi · dari rule library | Teks Template Rekomendasi dari aturan |

**Section Tiket** (menggantikan tab Action & Owner di mockup)

Tab Action & Owner di mockup berisi penugasan owner, due time, dan catat action. Karena penanganan pindah ke Ticketing, isinya diganti:

| Keadaan | Isi section |
|---|---|
| Alert sudah bertiket | Kode tiket (tautan), status tiket, prioritas, petugas ("Belum ditugaskan" bila kosong), batas SLA, dan tiga entry terakhir timeline tiket. Tombol kecil "Buka di Ticketing" |
| Alert belum bertiket (Warning / Info) | Teks "Alert ini belum punya tiket. Gunakan Cek Tiket bila perlu ditindaklanjuti orang lain." |
| Tiket Critical sedang dibuat | Teks "Tiket sedang dibuat…" |

Di bawahnya selalu ada **Riwayat alert**: terbit, tiket dibuat, dikonfirmasi, dieskalasi ke tiket, resolved, beserta siapa dan kapan.

**Section Before / After**
- Sebelum alert Resolved atau sebelum masa pengamatan lewat: "Before/After belum tersedia — ditampilkan otomatis setelah alert Resolved dan masa pengamatan terlewati."
- Setelahnya: nilai Sebelum dan Sesudah untuk metrik alert, masa pengamatan, dan keterangan "KPI membaik setelah tindakan" atau "KPI belum membaik".

**Kaki modal:** tombol sesuai 6.7. Tombol kiri **Cek Tiket** bergaya sekunder (putih bergaris), tombol kanan aksi status bergaya utama (ungu). Di mockup kaki modal hanya berisi Acknowledge; tambahkan Cek Tiket di kiri.

- Modal tertutup lewat ×, klik di luar modal, atau Esc.
- Setelah aksi berhasil, modal tetap terbuka dan isinya diperbarui.

### 6.9 Before / After

- Masa pengamatan dimulai saat alert Resolved. Lamanya mengikuti metrik: 30 menit untuk metrik operasional (Queue Length, Avg Waiting Time, Occupancy Rate, Staffing Coverage), 7 hari untuk CSAT dan Conversion.
- Nilai Sebelum = nilai saat alert terbit. Nilai Sesudah = rata-rata metrik selama masa pengamatan.
- Bila alert bertiket, hasil Before / After juga dicatat sebagai entry di timeline tiket, mis. "Before/After Queue Length: 12 → 4 orang · membaik", supaya supervisor bisa memakainya saat menyetujui penutupan tiket.
- Untuk metrik yang tidak punya nilai bisnis (mis. Source Freshness), section Before / After menampilkan "Tidak berlaku untuk alert ini".

### 6.10 Keadaan memuat, kosong, dan gagal

| Keadaan | Tampilan |
|---|---|
| Memuat | Baris kerangka di tabel; kartu menampilkan "—" |
| Gagal memuat | "Gagal memuat alert." dan tombol Coba lagi |
| Kosong karena filter | "Tidak ada alert yang cocok dengan filter." dan tombol Reset |
| Belum ada alert sama sekali | "Belum ada alert. Alert muncul di sini setelah kondisi di Alert Rules terpenuhi." Bila pengguna punya akses Alert Rules, tambahkan tautan "Buka Alert Rules" |
| Tidak ada yang terbuka | "Tidak ada alert terbuka. Semua sudah ditangani." |

- Data diperbarui otomatis setiap 30 detik tanpa memindahkan halaman, mengubah filter, atau menutup modal yang terbuka. Alert baru yang masuk filter tidak langsung disisipkan; muncul bilah "{n} alert baru · Tampilkan" di atas tabel.

---

## 7. Tiket dari alert

### 7.1 Kapan tiket dibuat otomatis

| Kejadian | Tiket otomatis? | Keterangan |
|---|---|---|
| Alert terbit sebagai Critical | Ya | Dibuat sistem saat alert terbit, walaupun tidak ada yang sedang membuka halaman |
| Alert Warning/Info naik menjadi Critical | Ya | Berlaku juga bila alert sudah Acknowledged. SLA mulai dihitung saat naik ke Critical |
| Alert Critical terbit lagi untuk aturan + outlet + zona yang sama, dan tiket sebelumnya belum Selesai | Tidak, ditautkan ke tiket yang ada | Mencegah tiket ganda saat kondisi naik-turun. Timeline tiket mencatat "Alert terbit lagi: ALT-xxxx" |
| Tiket sebelumnya sudah Selesai | Ya, tiket baru | Masalah yang kembali setelah pekerjaan ditutup adalah pekerjaan baru |
| Alert Warning / Info | Tidak | Dibuat manual lewat Cek Tiket (7.3) |
| Tenant tidak punya akses Ticketing | Tidak | Kolom Tiket, Petugas, dan SLA / Due berisi "—"; tombol Cek Tiket dan section Tiket tidak ditampilkan |

- Gagal membuat tiket tidak menggagalkan alert. Alert tetap tampil dengan Tiket "—", dan sistem mencoba lagi setiap menit sampai berhasil tanpa membuat tiket ganda.
- Severity hanya naik selama alert terbuka, tidak turun. Alert Critical yang nilainya turun ke rentang Warning tetap Critical sampai Resolved.

### 7.2 Isi tiket otomatis (Critical)

| Field tiket | Nilai | Catatan |
|---|---|---|
| Kode | Nomor berikut di seri INC tenant | Seri yang sama dengan tiket lain |
| Judul | "[ALERT ALT-1042] Kelapa Gading Flagship — Queue Overload" | Format "[ALERT {kode}] {outlet} — {nama alert}". Maks. 120 karakter; bila lebih, nama outlet dipotong dengan "…", kode alert tidak pernah dipotong |
| Prioritas | P0 — Critical | Bisa diubah lewat Edit tiket sesuai aturan Ticketing |
| Status | Baru | |
| Jenis Kegiatan | Corrective | |
| Modul | ESTHINK | |
| Sumber | Alert Kritis · ALT-1042 | Tautan ke modal Detail alert. Tidak bisa diubah |
| Site / Outlet | Outlet alert | Ditambah zona/service point di deskripsi |
| Grup | Kosong | Tidak diarahkan ke grup mana pun |
| Petugas | Kosong | Tiket hanya tampil di **Semua Tiket** dengan penanda "Belum ditugaskan", tidak di Antrian Group maupun Tugas Saya. Penugasan lewat tombol Reassign di Ticketing |
| Dibuat oleh | "Sistem · ESTHINK Alert" | |
| Target SLA | Target P0 Ticketing | Dihitung sejak tiket dibuat. Badge BREACH baru muncul setelah batasnya lewat |
| Deskripsi | Templat di bawah | |

Templat deskripsi:

```
Tiket dibuat otomatis dari alert ALT-1042 (Critical).
Aturan      : RULE-01 · Queue Overload
Metrik      : Queue Length = 12 orang (threshold > 8 orang selama 5 menit)
Outlet      : Kelapa Gading Flagship
Zona        : Checkout · Checkout 1
Mulai       : 13:42 WIB
Rekomendasi : Buka/tambah kapasitas layanan; konfirmasi staffing dan ketersediaan counter.
Detail alert: {tautan ke modal Detail alert}
```

### 7.3 Tombol Cek Tiket

| Alert | Klik Cek Tiket | Hasil |
|---|---|---|
| Sudah punya tiket (Critical, atau Warning/Info yang pernah dieskalasi) | Membuka Ticketing ▸ Semua Tiket dengan detail tiket itu terbuka. Modal alert ditutup | Tidak ada tiket baru |
| Warning / Info yang belum punya tiket | Membuka Ticketing ▸ Semua Tiket dengan form Buat Tiket terbuka dan terisi (tabel di bawah). Modal alert ditutup | Tiket terbentuk setelah pengguna memilih petugas lalu klik Buat Tiket. Batal = tidak ada tiket |

**Isian form Buat Tiket dari alert Warning / Info**

| Field | Nilai awal | Bisa diubah? |
|---|---|---|
| Judul | "[ALERT {kode}] {outlet} — {nama alert}", mis. "[ALERT ALT-1040] Kopi Lumbung — Kemang — F&B Service Bottleneck" | Ya |
| Prioritas | Warning = P1 — High, Info = P2 — Medium | Ya |
| Jenis Kegiatan | Corrective | Ya |
| Modul | ESTHINK | Ya |
| Sumber | Alert · {kode alert} | Tidak (terkunci) |
| Site / Outlet | Outlet alert | Ya |
| Petugas | Kosong, **wajib** dipilih (perorangan). Tiket masuk Tugas Saya petugas itu | — |
| Grup | Kosong, opsional | Ya |
| Deskripsi | Templat 7.2, diawali "Tiket dibuat dari eskalasi alert {kode} ({severity})" dan diakhiri baris "Alasan eskalasi:" untuk diisi | Ya |

Di atas form tampil banner: "Isian berasal dari alert {kode}. Periksa lalu pilih petugas."

**Setelah tiket dibuat**
- Kolom Tiket, Petugas, dan SLA / Due di Inbox langsung terisi. Kolom Tiket diberi keterangan "dari eskalasi".
- Riwayat alert mencatat "Dieskalasi ke Ticketing · INC-xxxx oleh {nama}".
- Status alert tidak berubah karena eskalasi.
- Bila dua orang mengeskalasi alert yang sama hampir bersamaan, hanya tiket pertama yang dibuat. Orang kedua melihat "Alert ini sudah punya tiket INC-xxxx" dan diarahkan ke tiket tersebut.

**Kapan tombol tidak tampil atau nonaktif**
- Tiket Critical belum terbentuk: tombol nonaktif dengan tooltip "Tiket sedang dibuat. Coba lagi sebentar."
- Pengguna tanpa akses Ticketing: tombol tidak ditampilkan.
- Pengguna yang hanya boleh melihat Ticketing: untuk alert tanpa tiket, tombol nonaktif dengan tooltip "Anda tidak punya hak membuat tiket". Untuk alert yang sudah bertiket, tombol tetap membuka tiketnya.

### 7.4 Hubungan status alert dan status tiket

| Yang terjadi | Akibat ke pasangannya |
|---|---|
| Alert di-Acknowledge | Status tiket tidak berubah; timeline tiket mendapat entry "Alert ALT-xxxx dikonfirmasi oleh {nama}" |
| Alert Resolved (manual atau oleh sistem) | Status tiket tidak berubah; timeline tiket mendapat entry "Alert ALT-xxxx resolved {jam} oleh {nama / Sistem}". Tiket tetap harus melewati alur Ticketing sampai Selesai |
| Hasil Before / After tersedia | Entry timeline tiket (6.9) |
| Tiket diterima, dikerjakan, ditolak, atau prioritasnya diubah | Alert tidak berubah |
| Tiket diajukan / disetujui Selesai saat alertnya masih terbuka | Tidak diblokir. Detail tiket menampilkan peringatan kuning "Alert ALT-xxxx masih terbuka" di atas tombol Setujui & Tutup |

Di Ticketing, detail tiket yang bersumber alert ESTHINK menampilkan kotak **Alert sumber**: status alert, severity, nilai terakhir, outlet · zona, dan tautan ke modal Detail alert.

### 7.5 Notifikasi

- Notifikasi alert dikirim lewat kanal yang dipilih di aturan (in-app, email).
- Notifikasi alert Critical memuat kode tiket, tautan Buka tiket, dan keterangan "Belum ditugaskan". Tidak ada notifikasi kedua khusus untuk tiketnya.
- Penerima: pengguna aktif yang punya akses Alert & Actions dan wewenang atas outlet alert.
- Eskalasi pada aturan (7 dan 8.3): bila alert belum di-Acknowledge setelah waktu tunggu, notifikasi dikirim ke role eskalasi. Eskalasi ini hanya notifikasi; tidak mengubah status alert maupun tiket.

---

## 8. Tab Alert Rules

### 8.1 Struktur halaman

Mengikuti mockup:
1. Judul **Alert Rules**, subjudul "Rule per metric/outlet/zona/service point — threshold, channel, dan eskalasi". Tombol **+ Buat Rule** di kanan.
2. Banner kuning: "Suppression & cooldown mencegah alert flood. Kanal WhatsApp/SMS belum tersedia — in-app & email adalah kanal utama."
3. Kotak cari "Cari id, nama rule & metrik…" dan tombol Reset.
4. Kartu **Daftar Rule** dengan penanda jumlah "7 dari 7 rule", tabel, dan paginasi.

### 8.2 Tabel aturan

| Kolom | Isi |
|---|---|
| # | Nomor urut |
| Nama | Nama aturan (tebal) dan kode RULE-xx di bawahnya |
| Metric | Nama metrik |
| Kondisi | Operator + threshold, mis. "> 8 orang" |
| Min Durasi | Lama kondisi harus terjadi sebelum alert terbit, atau "—" |
| Severity | Badge CRITICAL / WARNING / INFO |
| Cooldown | Jeda sebelum alert yang sama boleh terbit lagi |
| Channels | Badge kanal: In-app, Email (WhatsApp/SMS tampil abu bila belum tersedia) |
| Escalation | Role + waktu tunggu, mis. "Ops Manager (30 mnt)", atau "—" |
| Domain | Retail, F&B, Both, atau Core |
| Aktif | Sakelar Aktif / Nonaktif |
| Aksi | Edit dan ikon Hapus |

Mockup memakai judul "DOMAIN" untuk dua kolom; kolom sakelar seharusnya berjudul **Aktif**.

### 8.3 Form Buat / Edit Rule

| Field | Aturan |
|---|---|
| Nama Rule | Wajib, 3–80 karakter, unik dalam tenant |
| Metric | Wajib. Pilihan: Queue Length, Avg Waiting Time, Occupancy Rate, Conversion Response, CSAT, Source Freshness, Staffing Coverage Ratio |
| Operator | Lebih dari (>), Kurang dari (<), Gap / kombinasi |
| Threshold | Wajib, dengan satuan metrik, mis. "8 orang" |
| Min Durasi | Opsional, dalam menit. Petunjuk: "Durasi di atas threshold sebelum alert terpicu" |
| Schedule | Jam berlaku aturan, mis. "06:00–22:00" atau "Selalu aktif". Di luar jadwal, aturan tidak dievaluasi |
| Severity | Critical, Warning, Info. Bila Critical dipilih, tampil petunjuk: "**Alert Critical otomatis membuat tiket P0 di Ticketing.**" |
| Cooldown | Opsional, dalam menit. Petunjuk: "Jeda sebelum re-alert" |
| Channel Notifikasi | Sakelar In-app, Email, WhatsApp, SMS, Webhook. WhatsApp dan SMS nonaktif dengan ikon info "Belum tersedia". Minimal satu kanal aktif |
| Eskalasi ke | Role penerima eskalasi, atau "—" |
| Setelah (menit) | Wajib bila Eskalasi ke diisi. Petunjuk: "Waktu tunggu sebelum eskalasi bila alert belum di-Acknowledge" |
| Domain | Retail, F&B, Both, Core |
| Template Rekomendasi | Opsional, maks. 500 karakter. Ditampilkan di modal Detail alert dan disalin ke deskripsi tiket |

Tombol: **Batal** dan **+ Simpan Rule**.

Pesan validasi:
- "Nama rule wajib diisi" / "Nama rule sudah dipakai"
- "Threshold wajib diisi"
- "Pilih minimal satu channel notifikasi"
- "Isi waktu tunggu eskalasi"

Setelah disimpan: toast "Rule baru dibuat" atau "Rule diperbarui". Perubahan aturan hanya berlaku untuk alert yang terbit sesudahnya; alert yang sudah ada tetap menyimpan nama, threshold, dan severity saat terbit.

### 8.4 Aktif / Nonaktif

- Sakelar langsung tersimpan, dengan toast "Rule "{nama}" dinonaktifkan" atau "diaktifkan".
- Aturan nonaktif tidak menerbitkan alert baru. Alert yang sudah terbuka dari aturan itu tidak ikut ditutup dan tiketnya tidak berubah.

### 8.5 Hapus

Dialog mengikuti mockup: ikon tempat sampah, judul **"Hapus Alert rule ?"**, isi "Rule akan dihapus dan tidak lagi memicu alert baru. **Alert yang sudah tercatat sebelumnya tidak terpengaruh.** Apakah Anda yakin ingin menghapus ?", tombol **Hapus** (merah bergaris) dan **Batal**.

- Alert dan tiket lama dari aturan itu tetap ada. Di modal Detail alert, nama aturan tetap tampil dengan keterangan "(aturan dihapus)".
- Setelah dihapus: toast "Rule "{nama}" dihapus".

---

## 9. Hubungan dengan halaman lain

| Halaman | Perubahan |
|---|---|
| Ticketing | Menerima tiket otomatis Critical dan tiket dari Cek Tiket. Modul ESTHINK. Kotak Alert sumber di detail tiket. Filter Sumber = Alert Kritis untuk memantau tiket yang belum ditugaskan |
| Live Operations | Tombol "Action Board" diganti **"Lihat Tiket"**, membuka Ticketing ▸ Semua Tiket dengan filter Modul = ESTHINK |
| Service & Queue | Tombol "Kirim ke Action Board" diganti **"Buat Tiket"**, membuka form Buat Tiket di Ticketing yang terisi dari sinyal understaffing (outlet, zona, judul) |
| Overview, Dashboard ESTHINK | Tautan alert membuka tab Inbox dengan modal Detail alert yang dituju. Bila alert di luar wewenang pengguna: "Alert tidak ditemukan atau di luar akses Anda" |
| Audit Log | Acknowledge, Resolve, Cek Tiket (eskalasi), serta buat/ubah/aktif-nonaktif/hapus aturan masing-masing tercatat: siapa, kapan, apa yang berubah |
| Reports | Riwayat alert lebih dari 30 hari dan ekspor |

---

## 10. Di luar cakupan

- Tab Action Board beserta Catat Action, Recurring plan, dan Improvement experiment.
- Menugaskan alert langsung ke orang atau memberi due time pada alert. Penugasan hanya lewat tiket.
- Catatan / komentar langsung pada alert. Diskusi dan evidence dilakukan di tiket.
- Tiket otomatis untuk alert Warning dan Info.
- Kanal WhatsApp dan SMS.
- Bungkam (snooze) alert secara manual.

---

## 11. User Acceptance Criteria

### Tab dan akses
- **UAC-EA-01 · Tanpa Action Board.** Membuka Alert & Actions hanya menampilkan tab Inbox dan Alert Rules.
- **UAC-EA-02 · Hak lihat.** Pengguna dengan akses lihat membuka Inbox: daftar dan detail tampil, tombol ACK/RESOLVE tidak ada.
- **UAC-EA-03 · Batas outlet.** Outlet Manager Kelapa Gading tidak melihat alert Kopi Lumbung — Kemang di tabel, kartu, maupun pencarian.

### Inbox
- **UAC-EA-04 · Kartu.** Ada 2 alert Critical Open dan 1 Critical Acknowledged. Kartu Critical menampilkan 2. Mengetik "Kemang" di kotak cari mengubah tabel, tetapi angka kartu tetap.
- **UAC-EA-05 · Bawaan Terbuka.** Membuka Inbox tanpa filter tidak menampilkan baris Resolved.
- **UAC-EA-06 · Kolom dari tiket.** Alert ALT-1040 bertiket INC-0150 dengan petugas Alex S dan batas 14:30. Baris ALT-1040 menampilkan "INC-0150 · Dikerjakan", Petugas "Alex S", SLA / Due "14:30 WIB". Alert Warning tanpa tiket menampilkan "—" di ketiga kolom.
- **UAC-EA-07 · Acknowledge.** Klik ACK pada alert Open: status Acknowledged, nama dan jam pengguna tercatat, tombol berubah menjadi RESOLVE, kartu severity-nya berkurang satu, status tiketnya tidak berubah.
- **UAC-EA-08 · Open tidak bisa langsung Resolve.** Alert Open tidak punya tombol Resolve, baik di tabel maupun di modal.
- **UAC-EA-09 · Resolve.** Resolve pada alert Acknowledged dengan catatan "tambah 1 kasir": status Resolved, tombol aksi hilang, catatan terlihat di Riwayat, tiketnya tetap berstatus sebelumnya dan timeline tiket mendapat entry resolved.
- **UAC-EA-10 · Section Tiket.** Modal Detail alert Critical menampilkan tiga section bertumpuk tanpa tab: Detail & Evidence, Tiket, Before / After. Section Tiket berisi kode, status, prioritas, petugas ("Belum ditugaskan"), dan batas SLA. Tidak ada field Owner, Due time, maupun Catat Action.
- **UAC-EA-11 · Before / After.** Alert Queue Overload (12 orang) di-Resolve. Setelah 30 menit, section Before / After menampilkan 12 → rata-rata antrean 30 menit terakhir, dan timeline tiketnya mendapat entry Before/After.

### Tiket
- **UAC-EA-12 · Tiket otomatis.** Alert ALT-1042 Queue Overload, Kelapa Gading Flagship, Critical, terbit pukul 02.00 tanpa ada yang login. Dalam 1 menit ada tiket P0 berstatus Baru, modul ESTHINK, judul "[ALERT ALT-1042] Kelapa Gading Flagship — Queue Overload", Sumber "Alert Kritis · ALT-1042", grup dan petugas kosong, tampil di Semua Tiket dengan penanda "Belum ditugaskan", dan tidak tampil di Antrian Group.
- **UAC-EA-13 · Satu alert satu tiket.** Memuat ulang Inbox berkali-kali tidak membuat tiket kedua untuk ALT-1042.
- **UAC-EA-14 · Naik ke Critical.** Alert Warning yang sudah Acknowledged naik ke Critical. ID tetap, status tetap Acknowledged, riwayat mencatat kenaikan, dan tiket P0 terbentuk.
- **UAC-EA-15 · Terbit lagi.** ALT-1042 Resolved lalu kondisi yang sama terbit lagi sebagai ALT-1050 saat tiketnya masih Dikerjakan. Tidak ada tiket baru; ALT-1050 menampilkan tiket yang sama dan timeline tiket mencatat "Alert terbit lagi: ALT-1050".
- **UAC-EA-16 · Cek Tiket Critical.** Klik Cek Tiket di modal ALT-1042 membuka Ticketing dengan detail tiketnya terbuka. Tidak ada tiket baru.
- **UAC-EA-17 · Cek Tiket Warning.** Klik Cek Tiket di modal ALT-1040 (Warning, belum bertiket) membuka form Buat Tiket berjudul "[ALERT ALT-1040] Kopi Lumbung — Kemang — F&B Service Bottleneck", prioritas P1, modul ESTHINK, Sumber "Alert · ALT-1040" terkunci. Tanpa memilih petugas, Buat Tiket menampilkan pesan wajib. Setelah petugas dipilih dan disimpan, kolom Tiket ALT-1040 berisi kode baru dengan keterangan "dari eskalasi". Batal tidak membuat tiket.
- **UAC-EA-18 · Alert Info.** Cek Tiket pada alert Info menghasilkan prioritas awal P2.
- **UAC-EA-19 · Tutup tiket saat alert terbuka.** Supervisor menyetujui penutupan tiket saat alertnya masih Open. Peringatan "Alert ALT-xxxx masih terbuka" tampil di atas Setujui & Tutup, persetujuan tetap bisa dilakukan, dan alert tetap Open.
- **UAC-EA-20 · Gagal membuat tiket.** Saat Ticketing tidak tersedia, alert Critical tetap tampil dengan Tiket "—" dan Cek Tiket nonaktif dengan tooltip "Tiket sedang dibuat. Coba lagi sebentar." Setelah pulih, tiket terbentuk tanpa duplikat.

### Alert Rules
- **UAC-EA-21 · Petunjuk Critical.** Memilih Severity Critical di form menampilkan "Alert Critical otomatis membuat tiket P0 di Ticketing."
- **UAC-EA-22 · Validasi.** Menyimpan form tanpa nama, tanpa threshold, atau tanpa channel menampilkan pesan masing-masing dan tidak tersimpan. Mengisi Eskalasi ke tanpa waktu tunggu menampilkan "Isi waktu tunggu eskalasi".
- **UAC-EA-23 · Nonaktif.** Menonaktifkan RULE-01 menghentikan alert Queue Overload baru. Alert RULE-01 yang sedang Open tetap Open dan tiketnya tidak berubah.
- **UAC-EA-24 · Hapus.** Menghapus RULE-03 lewat dialog "Hapus Alert rule ?" menghilangkannya dari daftar. Alert lama RULE-03 tetap tampil dengan keterangan "(aturan dihapus)", tiketnya tetap ada.
- **UAC-EA-25 · Eskalasi notifikasi.** Alert dari RULE-03 (eskalasi Outlet Manager, 15 mnt) tidak di-Acknowledge selama 15 menit. Outlet Manager menerima notifikasi; status alert dan tiket tidak berubah.

### Halaman lain dan audit
- **UAC-EA-26 · Tautan lama.** Tombol di Live Operations berlabel "Lihat Tiket" dan membuka Ticketing dengan filter Modul ESTHINK. Tombol di Service & Queue berlabel "Buat Tiket" dan membuka form Buat Tiket terisi.
- **UAC-EA-27 · Audit.** Acknowledge, Resolve, eskalasi lewat Cek Tiket, dan perubahan aturan masing-masing menghasilkan satu baris Audit Log berisi siapa, kapan, dan perubahannya.

---

## 12. Penyesuaian mockup

| Layar | Di mockup | Yang benar |
|---|---|---|
| Tab halaman | Inbox · Action Board · Alert Rules | Inbox · Alert Rules |
| Subjudul Inbox | "acknowledge, assign, act, resolve, dengan before/after" | "acknowledge, resolve, dan tindak lanjut lewat tiket" |
| Tabel Inbox | Kolom Owner dan SLA / Due tanpa kolom Tiket | Tambah kolom **Tiket**; Owner diganti **Petugas**; Petugas dan SLA / Due diambil dari tiket (6.5) |
| Tabel Inbox | Kolom Aksi hanya Detail | ACK / RESOLVE + Detail (6.7) |
| Status alert | Open, Acknowledged, In Progress, Resolved | Open, Acknowledged, Resolved. "Sedang dikerjakan" dilihat dari status tiket |
| Modal Detail | Tiga tab: Detail & Evidence, Action & Owner, Before / After | Tiga section bertumpuk tanpa tab; "Action & Owner" diganti section **Tiket** (6.8) |
| Modal Detail | Kaki hanya tombol Acknowledge | **Cek Tiket** di kiri + aksi status di kanan |
| Alert Rules — tabel | Dua kolom berjudul "DOMAIN" | Kolom sakelar berjudul **Aktif** |
| Alert Rules — form | Severity tanpa petunjuk | Petunjuk tiket otomatis saat Critical dipilih |
