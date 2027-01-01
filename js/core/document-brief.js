// js/core/document-brief.js — Brief dokumen per menu ESTHINK (Indonesian).
(function (global) {
  'use strict';
  var App = global.App || (global.App = {});
  function H() {
    if (typeof App.h === 'function') return App.h.apply(null, arguments);
    var out = '';
    for (var i = 0; i < arguments[0].length; i++) {
      out += arguments[0][i];
      if (i + 1 < arguments.length) out += String(arguments[i + 1] == null ? '' : arguments[i + 1]);
    }
    return { __html: out };
  }

  // FR letter -> satu section sumber (jangan daftar semua section).
  var SECTION_BY_LETTER = {
    'S': '§11.1', 'A': '§11.3', 'B': '§11.4', 'I': '§11.11',
    'M': '§11.15', 'N': '§11.16', 'O': '§11.17', 'P': '§11.18',
    'Q': '§11.19'
  };

  function frLetter(scopeDetail) {
    var m = String(scopeDetail || '').match(/FR-([A-Z])/);
    return m ? m[1] : null;
  }

  var descriptions = {
    "esthink-overview": "Mulai dari ringkasan kinerja untuk menentukan lokasi mana yang perlu diperiksa lebih dulu.",
    "esthink-liveops": "Periksa kondisi operasional saat ini dan cari lokasi yang membutuhkan bantuan.",
    "esthink-flow": "Ikuti arus pengunjung untuk menemukan area yang ramai atau jarang dikunjungi.",
    "esthink-queue": "Bandingkan waktu tunggu dengan lama pelayanan untuk mencari penyebab antrean.",
    "esthink-sales": "Berapa yang tersisa dari penjualan setelah biaya barang dikurangi? Berapa bagian pendapatan yang digunakan untuk membayar tenaga kerja?",
    "esthink-experience": "Bandingkan nilai kepuasan dengan komentar pelanggan. Periksa jumlah tanggapan sebelum menarik kesimpulan.",
    "esthink-benchmark": "Bandingkan lokasi dengan kelompok yang sejenis agar perbedaan kinerja lebih mudah ditafsirkan.",
    "esthink-x-hc-queue": "Periksa antrean pasien dan keterisian ruang untuk menentukan area yang perlu tambahan kapasitas.",
    "esthink-x-hc-flow": "Ikuti tahapan pelayanan pasien untuk menemukan titik tunggu terlama.",
    "esthink-x-hc-eff": "Bandingkan jumlah petugas dan penggunaan tempat tidur dengan beban pelayanan.",
    "esthink-x-mfg-live": "Lihat lini produksi yang berhenti dan periksa peringatan keselamatan kerja.",
    "esthink-x-mfg-oee": "Telusuri pengaruh waktu berhenti mesin terhadap efektivitas peralatan dan biaya produksi.",
    "esthink-x-bld-live": "Bandingkan jumlah pengguna gedung dengan pemakaian air dan listrik.",
    "esthink-x-bld-energy": "Periksa pemakaian energi dan biaya sewa untuk menilai biaya tiap ruang.",
    "esthink-x-bh-overview": "Mulai dari pendapatan, laba, dan kas untuk menentukan bagian keuangan yang perlu ditelusuri.",
    "esthink-x-bh-fin": "Periksa apakah kondisi keuangan usaha cukup kuat untuk memenuhi kewajibannya.",
    "esthink-x-bh-profit": "Bandingkan pendapatan dan biaya untuk melihat unit mana yang menghasilkan laba.",
    "esthink-x-bh-cash": "Periksa apakah kas dan modal kerja mencukupi untuk kegiatan sehari-hari.",
    "esthink-x-bh-growth": "Bandingkan pertumbuhan pendapatan dengan perubahan biaya dari waktu ke waktu.",
    "esthink-x-bh-coa": "Cocokkan akun pembukuan tiap unit dengan kategori laporan agar angka antarunit dapat dibandingkan.",
    "esthink-alerts": "Buka peringatan untuk melihat masalah dan tindakan yang disarankan sesuai bidang usaha.",
    "esthink-admin": "Kelola perangkat dan collector di lapangan, dan periksa modul yang boleh digunakan tiap lokasi berdasarkan lisensinya.",
    "esthink-sources": "Hubungkan database, berkas, atau modul ESOPT sebagai sumber laporan, dan ajukan database tujuan pipeline.",
    "esthink-connectors": "Cari konektor perangkat atau sistem dan periksa status serta kecocokan datanya.",
    "esthink-domainpack": "Susun pilihan modul dan pengaturan yang sesuai dengan kebutuhan bidang usaha.",
    "esthink-bi-dash": "Pilih indikator yang ingin dipantau bersama dalam satu dasbor.",
    "esthink-bi-prep": "Gabungkan, bersihkan, dan ringkas data tanpa kode, lalu terbitkan hasilnya supaya bisa dipakai di laporan.",
    "esthink-bi-pipeline": "Periksa apakah pembaruan data berhasil, dan dashboard mana yang terdampak bila ada yang gagal.",
    "esthink-bi-question": "Buat pertanyaan ke sumber data dengan query builder atau SQL read-only, lalu simpan sebagai Model.",
    "esthink-bi-model": "Periksa arti setiap kolom dan siapa yang boleh melihatnya sebelum dipakai di laporan.",
    "esthink-bi-metric": "Susun metrik turunan dari metrik yang tersedia agar setiap laporan menghitungnya dengan cara yang sama.",
    "esthink-bi-builder": "Pilih data dan tampilan yang membantu pembaca menjawab pertanyaan bisnis.",
    "esthink-bi-explore": "Ubah pengelompokan dan filter untuk menyelidiki pola sebelum menyusun laporan.",
    "esthink-bi-lineage": "Telusuri angka laporan dari widget sampai ke sumber datanya.",
    "esthink-reports": "Tentukan laporan yang perlu dikirim, siapa penerimanya, dan kapan mereka membutuhkannya.",
    "chat": "Periksa sumber yang dirujuk dalam jawaban agar angka dapat dicocokkan dengan laporan asal.",
    "esthink-x-edge-pii": "Tentukan informasi pribadi yang perlu disamarkan sebelum data digunakan.",
    "esthink-x-edge-ot": "Periksa hubungan perangkat operasional dan sistem pengelola gedung dengan ESTHINK.",
    "esthink-x-edge-admin": "Periksa kondisi perangkat yang memproses data di lokasi operasional.",
    "esthink-x-edge-ldap": "Cocokkan akun dan grup pengguna dengan direktori organisasi.",
    "ticket-all": "Telusuri seluruh tiket untuk melihat masalah yang sudah dilaporkan.",
    "ticket-progress": "Pantau tiket yang sedang ditangani dan periksa perkembangan terakhir.",
    "ticket-mine": "Lihat tiket yang menjadi tanggung jawab Anda.",
    "ticket-reported": "Pantau tindak lanjut masalah yang Anda laporkan.",
    "ticket-group": "Periksa tiket yang menunggu penanganan tim Anda.",
    "location-hierarchy": "Susun lokasi berdasarkan wilayah dan cabang agar laporan dapat ditinjau per tingkat.",
    "topo-groups": "Kelompokkan pengguna berdasarkan tim atau departemen.",
    "users": "Periksa siapa yang dapat masuk dan fitur apa saja yang boleh mereka gunakan.",
    "integrations": "Tinjau hubungan aplikasi dengan sistem lain.",
    "esthink-pinned": "Buka dasbor yang sudah disematkan ke menu agar tim memantau angka yang sama setiap hari."
};

  // Brief P2 per menu: [rujukan PRD, contoh, yang bisa dicoba + hasil, batas prototipe vs requirement,
  //   opsional: kebutuhan terkait per PRD (isi requirement, bukan klaim status prototipe)].
  // Rujukan diambil dari docs/ESTHINK_FASE_2_RTM.md (kolom section PRD per FR).
  var MOCK = 'Angka di halaman ini adalah data contoh prototipe, bukan dari sistem sumber. ';
  var TARGET = 'Menulis ke database di luar ESTHINK masih menunggu persetujuan klien. Dokumen saat ini menetapkan hasil pipeline hanya disimpan sebagai dataset di dalam ESTHINK (NG-16, ADR-40, BR-DP-01, AC-DP-04).';
  var P2 = {
    'esthink-alerts': ['§11.11 · FR-I15',
      'Alert mesin berhenti sebaiknya dicatat bersama kode alasan downtime, sedangkan alert keselamatan kerja dicatat bersama jenis tindakan K3.',
      'Cari alert di kotak masuk, tekan Acknowledge lalu Resolve. Status alert berubah. Buka Alert Rules untuk melihat aturan yang memicu alert.',
      MOCK + 'Requirement meminta kolom tindakan khusus per domain yang didefinisikan di Domain Pack, bukan di core.'],
    'esthink-admin': ['§11.3 · FR-A15–A18',
      'Satu rumah sakit memakai lisensi modul Healthcare dan menambah satu add-on lokasi. Lokasi itu hanya melihat menu yang termasuk lisensinya.',
      'Buka tab Perangkat & Collector untuk melihat collector yang tidak melapor dan perangkat yang ditanganinya. Di tab impor dan mapping, tekan Validasi Berkas pada impor, lalu Simpan Mapping. Halaman menampilkan hasil validasi dan mapping tersimpan.',
      MOCK + 'Pembatasan menu di sini adalah simulasi. Requirement meminta lisensi, add-on, dan format lokasi berlaku di seluruh aplikasi. Semua koneksi disimulasikan dan kata sandi tidak disimpan.'],
    'esthink-sources': ['§11.4 · FR-B12–B15',
      'Database penjualan tiap cabang dihubungkan sebagai sumber, lalu DB Analitik didaftarkan sebagai tujuan pipeline.',
      'Klik Tabel pada sebuah cabang untuk melihat tabel, kolom, dan kolom data pribadi yang dihapus saat data dibaca. Untuk menambah database, klik Hubungkan pada kartu Database di katalog, lalu pilih Jenis database: PostgreSQL, MySQL, atau SQL Server. Di bagian Tujuan, klik Ajukan tujuan, lalu pilih Jenis database dan isi koneksinya untuk mendaftarkan database yang boleh ditulis pipeline. Tujuan hanya bisa berupa database. Izinnya harus disetujui admin lain.',
      MOCK + 'Semua koneksi disimulasikan dan kata sandi tidak disimpan. ' + TARGET],
    'esthink-reports': ['§11.1 · FR-S04',
      'Laporan CSAT mingguan dikirim setiap Senin pukul 08.00 WIB kepada peran Store Manager.',
      'Pilih laporan, frekuensi, waktu kirim, zona waktu, dan peran penerima, lalu simpan. Jadwal muncul di daftar dan dapat dijeda, dilanjutkan, atau dihapus.',
      MOCK + 'Tidak ada laporan yang benar-benar dikirim dan tidak ada tautan publik. Jadwal hanya tersimpan selama halaman terbuka.'],
    'chat': ['§11.11 · FR-I14',
      'Pertanyaan "Berapa CSAT rata-rata minggu ini?" dijawab dengan angka dan rujukan ke metrik atau laporan asalnya.',
      'Ajukan pertanyaan tentang metrik, lalu periksa sumber yang dirujuk di bawah jawaban. Cocokkan angkanya dengan laporan asal.',
      MOCK + 'Requirement meminta setiap angka dalam jawaban AI disertai sitasi ke sumbernya.'],
    'esthink-connectors': ['§11.4 · FR-B12–B15 · §11.15 · FR-M01',
      'Gateway Edge membaca data mesin lewat OPC-UA atau Modbus TCP, dan rumah sakit menghubungkan SIMRS lewat HL7/FHIR. Semuanya hanya membaca data.',
      'Saring konektor berdasarkan tipe, status, atau pemilik. Pilih protokol gateway, lalu tekan Tulis ke PLC (simulasi uji). Operasi tulis ditolak karena koneksi hanya membaca.',
      MOCK + 'Tidak ada koneksi ke perangkat atau sistem nyata.',
      ['FR-M01 (§11.15): konektor SIMRS harus mengubah data kunjungan menjadi event per lokasi, zona, dan titik layanan, dengan kecocokan minimal 99,5% terhadap laporan SIMRS per hari.']],
    'esthink-domainpack': ['§11.3 · FR-A15–A17',
      'Di Domain Pack Healthcare, istilah "Outlet" tampil sebagai "Unit". Format lokasi dibedakan, misalnya Klinik atau Kantor.',
      'Ubah alias tampilan atau format lokasi, lalu tekan Simpan. Periksa kuota tiap modul, misalnya 2 dari 3 lokasi.',
      MOCK + 'Requirement meminta alias yang sama tampil di UI, laporan, label API, dan AI Chat. Prototipe hanya menunjukkan pengaturannya.'],
    'esthink-pinned': ['§11.1 · FR-S03–S04',
      'Manajer area menyematkan dasbor "Antrean harian" sehingga tim membukanya dari sidebar tanpa mencari di Studio.',
      'Buka dasbor yang tersemat dari sidebar. Isinya sama dengan dasbor sumbernya di Analytics Studio.',
      MOCK + 'Requirement juga mengatur hak berbagi (pemilik, editor, pembaca) dan template dari Domain Pack.'],
    'esthink-bi-dash': ['§11.1 · FR-S03–S04',
      'Tim menyalin dasbor bawaan Domain Pack, menyesuaikannya, lalu membagikannya ke peran tertentu sebagai pembaca.',
      'Buka daftar dasbor, pilih Salin & ubah pada template, lalu sunting salinannya di Report Builder. Atur berbagi per peran di bagian "Simulasi untuk demo" paling bawah Report Builder.',
      MOCK + 'Mode layar ruang kontrol dan pengiriman terjadwal adalah bagian requirement yang sama.'],
    'esthink-bi-builder': ['§11.1 · FR-S01, FR-S02, FR-S11, FR-S14',
      'Seorang analis menaruh kartu KPI CSAT dan grafik garis antrean dalam satu kanvas, lalu menambahkan filter lokasi untuk semua visual.',
      'Tambahkan visual, pilih metrik dan dimensi, lalu ubah ukuran atau posisinya. Pilih pembanding periode supaya kartu KPI menampilkan perubahannya. Kanvas langsung menampilkan perubahan, dan setiap langkah bisa diurungkan. Setelah terbit, buka Riwayat versi untuk melihat versi lama atau memulihkannya sebagai draf.',
      MOCK + 'Requirement meminta metrik dan dimensi diambil dari semantic layer.',
      ['FR-S11: hak akses per peran dan pembatasan per site atau unit juga berlaku pada dasbor, metrik, dataset, dan pipeline buatan pengguna. Field sensitif mengikuti FR-M02 dan FR-Q12, dan setiap pembuatan, perubahan, berbagi, dan ekspor tercatat di audit log.',
        'FR-S14: pembuat dasbor, pembuat metrik, dan persiapan data harus berjalan penuh di Edge Box tanpa internet, dengan 0 byte data keluar saat diuji.']],
    'esthink-bi-prep': ['§11.1 · FR-S07, FR-S08, FR-S15',
      'Penjualan dari tiga database cabang digabungkan. Baris ganda dibuang, baris dengan nilai salah atau kode outlet yang tidak dikenal ditolak, lalu hasilnya diringkas per outlet per hari.',
      'Klik Pipeline baru, pilih Templat: Gabungkan cabang ke ODS, lalu pilih sebuah langkah untuk melihat baris yang masuk, keluar, dibuang, dan ditolak. Uji coba tidak mengubah tabel tujuan. Klik Terbitkan, lalu Jalankan. Anda juga bisa mengunggah berkas CSV atau XLSX. Alur disusun di layar minimal 1024 px. Di layar yang lebih kecil, pipeline hanya bisa dilihat, diuji, dan dijalankan.',
      MOCK + 'Koneksi, jadwal, dan proses pipeline disimulasikan. Requirement meminta validasi skema dan mapping ke Site/Zone saat unggah. ' + TARGET,
      ['FR-S15: ada kuota dataset dan pipeline per organisasi, batas waktu query, dan batas proses yang berjalan bersamaan. Tujuannya agar beban self-service tidak memperlambat alert dan dasbor utama.']],
    'esthink-bi-pipeline': ['§11.1 · FR-S09',
      'Pipeline harian gagal karena satu sumber tidak merespons. Akibatnya angka dasbor masih memakai data kemarin.',
      'Saring proses yang berstatus Gagal atau Sebagian, lalu buka Detail untuk melihat hasil tiap langkah, sumber yang tidak terbaca, alasan baris ditolak, dan dashboard yang terdampak. Klik Coba ulang setelah sumbernya pulih. Bila proses gagal, dashboard tetap menampilkan data terakhir dengan label.',
      MOCK + 'Requirement meminta alert kegagalan dikirim ke pemilik pipeline.'],
    'esthink-bi-question': ['§11.1 · FR-S01, FR-S02, FR-S13 (Should)',
      'Question "Penjualan harian per outlet" membaca tabel public.penjualan_harian, dikelompokkan per tanggal dan outlet, lalu disimpan sebagai Model.',
      'Pilih sumber dan tabel, susun dimensi, ukuran, dan filter di Query builder atau, sebagai Data Analyst, tulis SQL read-only, lalu jalankan pratinjau dan simpan sebagai Model.',
      MOCK + 'Pada prototipe ini query hanya membaca data contoh lokal; mode Live, cache, dan batas 30 detik disimulasikan.'],
    'esthink-bi-model': ['§11.1 · FR-S08',
      'Tabel transaksi POS dan tabel master outlet dipakai bersama lewat dimensi Outlet, sehingga penjualan bisa dibaca per wilayah.',
      'Pilih model, periksa kolom yang dipakai sebagai angka dan pengelompok, ubah cara hitung bila perlu, lalu terbitkan perubahan. Rumus dari angka tersebut dibuat di Metric Builder.',
      MOCK + 'Requirement meminta join dan union antardataset pada kolom kunci; pada prototipe ini relasi tabel ditampilkan dan belum dapat diubah.'],
    'esthink-bi-metric': ['§11.1 · FR-S05–S06',
      'Metrik "Konversi" dihitung sebagai transaksi dibagi pengunjung. Metrik ini baru dianggap resmi setelah Metric Owner mengubah statusnya menjadi Certified.',
      'Pilih model data, gabungkan dua metriknya, lalu simpan sebagai Draft. Ajukan untuk ditinjau; Organization Admin atau Metric Owner lain yang mengubahnya menjadi Reviewed lalu Certified.',
      MOCK + 'Requirement meminta perbandingan periode dan alur sertifikasi oleh Metric Owner.'],
    'esthink-bi-explore': ['§11.1 · FR-S12 (Should)',
      'Sebelum membuat laporan, analis mengelompokkan antrean per jam dan per zona untuk melihat jam tersibuk.',
      'Ubah Baris, Kolom, filter, dan sampai lima Ukuran; grafiknya dipilih otomatis. Klik nilai untuk merinci. Tidak ada yang tersimpan sampai Anda menekan Simpan ke dashboard, dan ekspor CSV mengikuti pilihan saat ini.',
      MOCK + 'FR ini berprioritas Should. Ekspor mengikuti hak akses.'],
    'esthink-bi-lineage': ['§11.1 · FR-S10',
      'Angka konversi pada widget ditelusuri ke metrik Konversi, lalu ke dataset dan tabel POS, sampai ke sumbernya.',
      'Cari atau klik satu simpul, lalu ikuti rantai yang tersorot ke belakang sampai sumber data. Gunakan filter jenis dan status untuk mempersempit kolom.',
      MOCK + 'Requirement meminta rantai widget → metrik → dataset → transformasi → sumber.'],
    'esthink-x-hc-queue': ['§11.15 · FR-M04–M07, FR-M11, FR-M13 (Should), FR-M16–M17',
      'Median tunggu di poli melewati 60 menit selama durasi minimum, sehingga alert muncul. Ambang 60 menit adalah nilai bawaan yang merujuk Kepmenkes 129/2008.',
      'Ganti interval (15 menit sampai bulan ini) dan unit, lalu ubah ambang atau durasi. Alert dan jejak audit perubahan ikut diperbarui. Waktu yang terukur dari SIMRS diberi label berbeda dari proxy Vision.',
      MOCK + 'Antrean dihitung agregat tanpa mengenali individu. Ambang yang Anda ubah hanya tersimpan di peramban ini.',
      ['FR-M11: tersedia kumpulan aturan peringatan bawaan Healthcare, dan ambang serta durasinya dapat diatur per unit.',
        'FR-M13 (Should): kepuasan pasien dikumpulkan lewat formulir QR anonim lalu dikaitkan dengan waktu tunggu. Komentar bebas tidak boleh memuat data pribadi.']],
    'esthink-x-hc-flow': ['§11.15 · FR-M03, FR-M12, FR-M14, FR-M15–M16',
      'Satu kunjungan melewati registrasi → poli → penunjang → farmasi → kasir. Tahap farmasi paling lama dibanding RS lain sekelas.',
      'Pilih RS, interval, dan unit. Tahap yang tidak punya timestamp ditandai, bukan diperkirakan diam-diam.',
      MOCK + 'Requirement memakai kunci kunjungan yang di-hash satu arah, bukan identitas pasien.',
      ['FR-M14: semua keluaran bersifat non-klinis, tanpa saran diagnosis atau terapi. AI Chat wajib menolak pertanyaan klinis, dan 50 pertanyaan uji harus 100% ditolak.']],
    'esthink-x-hc-eff': ['§11.15 · FR-M08–M10, FR-M18–M19',
      'Bangsal dengan 0 tempat tidur menampilkan BOR N/A. Sel staf di bawah 5 orang disembunyikan agar tidak dapat dikenali.',
      'Bandingkan BOR, ALOS, biaya SDM per pasien, usia klaim per penjamin, dan margin per unit.',
      MOCK + 'Margin memakai metode alokasi berlabel dan bukan indikator mutu klinis. Kehadiran staf bersifat estimasi, bukan penilaian individu.'],
    'esthink-x-mfg-live': ['§11.16 · FR-N01, FR-N02, FR-N03, FR-N05, FR-N06, FR-N07–N08, FR-N12 (Should)',
      'Lini 3 berhenti tanpa rencana dan memicu alert. Di zona berbahaya tercatat satu intrusi lengkap dengan zona, waktu, durasi, dan jumlah orang.',
      'Periksa status tiap lini dan tingkat kepatuhan APD per zona.',
      MOCK + 'Henti terencana tidak memicu alert. Data K3 bersifat agregat tanpa wajah atau identitas.',
      ['FR-N01: konektor MES/SCADA/PLC hanya membaca status mesin, jumlah output, reject, dan alarm per titik layanan. Data harus tiba dalam 10 detik untuk 95% kiriman (target rekomendasi AI).',
        'FR-N02: konektor ERP produksi membawa work order, target output, cycle time ideal, dan biaya. Output ERP harus cocok minimal 99,5% dengan counter MES per shift, dan selisihnya ditampilkan.',
        'FR-N05: stasiun yang menjadi bottleneck ditandai per shift beserta buktinya, misalnya cycle aktual lebih lama dari takt atau WIP menumpuk.',
        'FR-N06: MTBF dan MTTR dihitung per mesin. Jika kegagalan tercatat kurang dari 3 kali, hasilnya tampil "sampel tidak cukup".',
        'FR-N12 (Should): benchmark antar-plant atau antarlini hanya dalam kelompok tipe proses dan produk yang setara.']],
    'esthink-x-mfg-oee': ['§11.16 · FR-N04, FR-N09, FR-N10, FR-N13–N14, FR-N15, FR-N16–N17',
      'Jika waktu produksi terencana belum diisi, OEE tampil N/A. Biaya downtime diberi label estimasi dan rumusnya ditampilkan.',
      'Pilih lini, lalu periksa kode alasan downtime, drift First Pass Yield, biaya per unit aktual dibanding standar, dan stok di atas ambang 30 hari.',
      MOCK + 'Requirement menetapkan OEE menurut ISO 22400-2 dan biaya per unit bersumber dari ERP.',
      ['FR-N10: tersedia kumpulan aturan peringatan bawaan Manufacturing, dan ambangnya dapat diatur per lini atau mesin.',
        'FR-N15: jumlah staf agregat per lini dibandingkan dengan output terhadap target untuk memberi sinyal kekurangan atau kelebihan staf, bukan menilai individu.']],
    'esthink-x-bld-live': ['§11.17 · FR-O01, FR-O02, FR-O04, FR-O06, FR-O09, FR-O10, FR-O11 (Should), FR-O12, FR-O14',
      'AC di lantai 5 tetap menyala saat okupansi di bawah ambang. Alert menunjukkan estimasi kWh yang terbuang.',
      'Pilih zona dan sumber utamanya, lalu ubah ambang atau jadwal pemborosan. Lihat footfall, sinyal staf agregat, dan kapasitas atrium.',
      MOCK + 'Tidak ada perintah ke peralatan gedung. Footfall adalah indikator, bukan atribusi penjualan tenant.',
      ['FR-O01: konektor BMS (BACnet/IP, Modbus, MQTT) hanya membaca energi per meter, status HVAC/AHU/chiller, suhu, CO₂, dan kelembapan. Setiap meter dipetakan ke zona atau titik layanan.',
        'FR-O02: konektor akses, turnstile, dan parkir hanya menyimpan jumlah orang atau kendaraan yang masuk dan keluar. ID kartu dan plat nomor tidak disimpan.',
        'FR-O10: tersedia kumpulan aturan peringatan bawaan Building, dengan ambang per zona dan jadwal operasional.',
        'FR-O11 (Should): kualitas udara dalam ruang (suhu, CO₂) dibandingkan dengan okupansi. Ambangnya dapat diatur, dengan nilai awal merujuk ASHRAE 62.1 (rekomendasi AI).']],
    'esthink-x-bld-energy': ['§11.17 · FR-O03, FR-O05–O07, FR-O08, FR-O13 (Should), FR-O15–O18',
      'Energi per m² hanya dihitung bila luas area sudah diisi. Jika penyebutnya kosong, hasilnya N/A.',
      'Periksa intensitas energi, sewa per m², aging tunggakan tenant, NOI per m², dan perbandingan dalam kohor. Unduh laporan energi bulanan.',
      MOCK + 'Ekspor dibuat di peramban dari data contoh. Data tenant dibatasi pada entitas komersial.',
      ['FR-O03: konektor sistem leasing membawa unit, luas sewa bersih (NLA), tarif, tenant, dan masa kontrak, tanpa data pribadi penandatangan kontrak.',
        'FR-O08: biaya operasional per pengunjung ditampilkan bersama sumber data OPEX dan periodenya.',
        'FR-O13 (Should): tren efisiensi chiller dan peralatan utama (kW/RT). Alert muncul bila efisiensi memburuk melewati ambang dibanding baseline (rekomendasi AI).']],
    'esthink-x-bh-overview': ['§11.19 · FR-Q03',
      'Skor Kesehatan Bisnis 0–100 disusun dari profitabilitas, likuiditas, solvabilitas, modal kerja, dan pertumbuhan.',
      'Ubah bobot tiap komponen. Skor dan kategorinya langsung dihitung ulang sebagai pratinjau.',
      MOCK + 'Persetujuan bobot oleh CFO di sini hanya simulasi.'],
    'esthink-x-bh-fin': ['§11.19 · FR-Q04, FR-Q11, FR-Q13',
      'Current ratio dihitung sebagai aset lancar dibagi liabilitas lancar. Jika penyebutnya 0, hasilnya N/A.',
      'Bandingkan rasio dengan periode lalu dan target, lalu buka kamus rumus beserta riwayat versinya.',
      MOCK + 'Requirement meminta satu definisi angka yang dipakai lintas divisi.',
      ['FR-Q11: AI insight dan AI Chat keuangan mengambil angka dari Metric Engine dan menyertakan sitasi ke laporan laba rugi, neraca, atau arus kas. AI wajib menolak permintaan saran investasi atau kredit.']],
    'esthink-x-bh-profit': ['§11.19 · FR-Q07 · §11.3 · FR-A18',
      'Laba unit dihitung dari pendapatan dikurangi biaya langsung dan alokasi biaya bersama. Metode alokasi diberi versi.',
      'Ganti metode alokasi, lalu lihat perubahan urutan unit yang menghasilkan laba. Sebagian bagian memerlukan add-on Business Health Advanced.',
      MOCK + 'Add-on dapat diaktifkan sebagai simulasi di peramban ini.'],
    'esthink-x-bh-cash': ['§11.19 · FR-Q05–Q06, FR-Q09',
      'Jika 10% piutang di bucket 61+ hari tertagih lebih cepat, halaman menghitung perkiraan kas yang terbebas.',
      'Ubah persentase pergeseran piutang atau utang. Estimasi dampak terhadap kas dan CCC diperbarui.',
      MOCK + 'Dampak yang ditampilkan adalah estimasi, bukan proyeksi resmi.'],
    'esthink-x-bh-growth': ['§11.19 · FR-Q08, FR-Q10 (Should) · §11.3 · FR-A18',
      'Proyeksi pendapatan 3 bulan ditampilkan dengan rentang keyakinan 80%, bukan satu angka pasti.',
      'Aktifkan simulasi add-on, lalu bandingkan tren pendapatan dengan biaya dan rentang proyeksinya.',
      MOCK + 'Tanpa add-on Business Health Advanced, bagian proyeksi terkunci.',
      ['FR-Q08: anggaran dibandingkan dengan realisasi per site dan per akun. Ambang selisih dapat diatur, alert muncul saat ambang terlewati, dan selisih ditandai menguntungkan atau merugikan sesuai jenis akun. FR-Q08 termasuk paket inti, jadi tidak memerlukan add-on.']],
    'esthink-x-bh-coa': ['§11.19 · FR-Q01–Q02, FR-Q12',
      'Akun "Beban listrik" di satu unit dipetakan ke kategori beban operasional pada laporan laba rugi standar.',
      'Periksa akun yang belum dipetakan, lalu cocokkan dengan kategori laporan.',
      MOCK + 'Requirement meminta struktur laporan sesuai IFRS/PSAK dan koneksi akuntansi hanya-baca.',
      ['FR-Q12: detail akun hanya boleh dilihat peran Finance atau Executive, dan Site Manager hanya melihat site-nya sendiri. Setiap akses diaudit, dan di Edge data tetap berada di lokasi.']],
    'esthink-x-edge-pii': ['§11.18 · FR-P17 · §11.15 · FR-M02',
      'Payload contoh berisi field nama_ibu_kandung yang tidak ada di allowlist. Record itu masuk karantina.',
      'Jalankan simulasi allowlist. Halaman memisahkan nama field yang lolos dan yang ditolak.',
      'Hanya nama field yang diperiksa. Tidak ada nilai data pribadi yang dibaca atau ditampilkan.'],
    'esthink-x-edge-ot': ['§11.4 · FR-B12 · §11.16 · FR-N11',
      'Gateway membaca PLC dan BMS lewat OPC-UA, MQTT, Modbus TCP, atau BACnet tanpa mengirim perintah balik.',
      'Periksa kartu tiap perangkat: protokol, mode read-only, interval polling, dan waktu terakhir terlihat.',
      MOCK + 'Halaman ini hanya tampilan status. Tidak ada kontrol yang dapat dicoba.'],
    'esthink-x-edge-admin': ['§11.18 · FR-P01–P09, FR-P11–P16',
      'File lisensi offline yang tidak cocok ditolak. Audit log berantai menunjukkan bila ada catatan yang diubah.',
      'Coba skenario lisensi, bundle update, backup dan restore, retensi, serta verifikasi audit log. Hasil tiap aksi tercatat di riwayat halaman.',
      'Simulasi lokal saja. Aksi di sini tidak membuktikan enkripsi, egress-deny, atau kriptografi yang sebenarnya.'],
    'esthink-x-edge-ldap': ['§11.18 · FR-P10',
      'Grup direktori GG-Manajemen-Unit dipetakan ke peran Store Manager. Anggota yang dinonaktifkan di direktori ikut nonaktif.',
      'Ubah pemetaan grup ke peran, lalu jalankan sinkronisasi contoh. Hasil sinkronisasi dan status grup diperbarui.',
      'Simulasi saja, tidak terhubung ke direktori nyata. Pemetaan yang disimpan hanya ada di peramban ini.']
  };
  function build(navId, scope, label) {
    var sales = navId === 'esthink-sales';
    var p2 = !sales && scope && scope.text === 'P2' ? P2[navId] : null;
    var detail = scope && scope.detail || '';
    var section = sales ? '§11.8' : p2 ? p2[0].split(' · ')[0] : SECTION_BY_LETTER[frLetter(detail)];
    var refs = sales ? 'FR-F12 dan FR-F13 · Keduanya wajib' : p2 ? p2[0].split(' · ').slice(1).join(' · ') : detail.split(' · ').pop();
    var phase = !scope ? 'Menu tambahan' : scope.text === 'P1' ? 'Fase 1' :
      detail.startsWith('Menu P1') ? 'Pengembangan fase 2' : 'Fase 2';
    var source = section ? 'PRD ESTHINK Fase 2 · ' + section + ' · ' + refs :
      (scope ? 'Menu ini sudah ada di aplikasi. Belum ada tambahan fase 2 yang dipetakan di sini.' :
        'Belum ada rujukan khusus untuk menu ini dalam pemetaan fase 2.');
    function block(title, text) {
      return H`<section><h3 style="font-size:15px;margin:0 0 4px;font-weight:650">${title}</h3><p style="margin:0">${text}</p></section>`;
    }
    var body = sales ? [
      block('Berapa margin kotor tiap gerai?', 'Misalnya, penjualan bersih Rp10 juta dan harga pokok penjualan (HPP) Rp6 juta. Margin kotornya Rp4 juta, atau 40% dari penjualan. Jika HPP belum tersedia, tabel menampilkan N/A. Artinya margin belum bisa dihitung.'),
      block('Berapa porsi biaya tenaga kerja?', 'Jika total biaya tenaga kerja Rp2 juta dari penjualan bersih Rp10 juta, porsinya 20%. Angka ini mencakup seluruh tim di gerai. Gaji masing-masing orang tetap rahasia.'),
      block('Yang bisa Anda coba', 'Pilih gerai dan periode, lalu lihat tabel Margin Kotor per Outlet & Biaya SDM Agregat per Jam. Data contoh menunjukkan persentase biaya selama periode itu dan biaya dalam rupiah per jam. Persentase untuk tiap jam belum tersedia.'),
      block('Apakah sudah ada di aplikasi?', 'Kami belum menemukan kedua metrik ini dalam kode antarmuka aplikasi yang kami periksa. Kami belum memeriksa apakah server sudah menghitungnya.')
    ] : p2 ? [
      block('Contoh', p2[1]),
      block('Yang bisa Anda coba', p2[2]),
      block('Batas prototipe', p2[3]),
      p2[4] ? H`<section><h3 style="font-size:15px;margin:0 0 4px;font-weight:650">Kebutuhan terkait per PRD</h3><ul style="margin:0;padding-left:18px">${p2[4].map(function (t) { return H`<li>${t}</li>`; })}</ul></section>` : ''
    ] : '';
    return H`<div style="display:grid;gap:18px;font-size:14px;line-height:1.6;overflow-wrap:anywhere">
      <span class="badge" style="justify-self:start">${phase}</span>
      <p style="margin:0;font-size:16px;font-weight:550">${descriptions[navId] || 'Panduan untuk ' + label + ' belum tersedia.'}</p>
      ${body}
      <footer style="border-top:1px solid var(--border-base);padding-top:12px;font-size:13px">
        <strong>Rujukan</strong><div>${source}</div>
        ${section ? H`<details><summary style="cursor:pointer">Detail dokumen</summary>ESTHINK_PRD_EXPANSION_V1.md${sales ? H`<br>FR-F12 · Margin kotor per gerai<br>FR-F13 · Persentase biaya tenaga kerja per gerai dan per jam<br>Versi aplikasi yang diperiksa · d29e5853` : p2 ? H`<br>${p2[0]}<br>FR dipetakan lewat ESTHINK_FASE_2_RTM.md` : ''}</details>` : ''}
      </footer></div>`;
  }
  App.documentBrief = { build: build };
})(window);
