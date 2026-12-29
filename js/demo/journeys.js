// ESTHINK fase 2 — perjalanan terpandu (journey) antar-bab.
// Side-effect module: menetapkan window.ETJourneys. Dimuat oleh coordinator
// sebelum runtime.js. Setiap bab tetap dapat dibuka sendiri lewat
// ?scenario=<chapterId>; perjalanan hanya mengurutkan bab yang sama.
// Tidak ada auto-play saat halaman dimuat: putar otomatis hanya mulai
// dari tombol eksplisit di katalog (data-et-play / data-et-play-journey).
(window.ETJourneys ||= []).push(
  {
    "id": "studio-data-to-report",
    "title": "Dari data ke laporan resmi",
    "goal": "Unggah dataset, gabungkan data cabang, bentuk metrik terverifikasi, telusuri lineage, jelajahi data, bagikan, jadwalkan, dan tanyakan AI atas laporan resmi, lalu jalankan SQL read-only.",
    "outcome": "Dataset tercatat di registri lokal, pendapatan tiga cabang tampil di dashboard, metrik baru menunggu pengesahan akun lain dan metrik contoh kembali Certified, lineage menyorot jalur Pendapatan, laporan terjadwal lokal tanpa tautan publik, dan SQL selain SELECT ditolak.",
    "actor": "Pengguna perusahaan KRI (store@kri.test); Data Analyst (analyst@kri.test) untuk bab SQL",
    "prerequisites": "Masuk sebagai store@kri.test, kecuali bab SQL yang memakai analyst@kri.test. Berkas contoh studio-prep berisi dua baris valid. Urutan bab mengikuti alur kerja Analytics Studio dari data ke laporan. Bab penggabungan data cabang memerlukan layar minimal 1024 px.",
    "chapters": [
      "studio-prep",
      "studio-cabang-mart",
      "studio-metric",
      "studio-pipeline-lineage",
      "gap-i-s12-explore",
      "studio-share-schedule",
      "studio-reports-schedule",
      "gap-i14-chat",
      "gap-i-s13-sql-sim"
    ],
    "reset": "Data contoh: setiap bab dimulai dari data contoh segar di memori peramban. Hasil bab sebelumnya tidak terbawa ke bab berikutnya, dan data Pakai Bebas tidak diubah. Auto Play hanya mulai sesudah tombol ditekan."
  },
  {
    "id": "healthcare-operations",
    "title": "Operasional rumah sakit",
    "goal": "Atur ambang layanan dan kapasitas, uji privasi sel staf kecil, lalu telusuri alur pasien dari tunggu farmasi sampai discharge dan margin unit.",
    "outcome": "Ambang SPM dan okupansi teramati, sel staf kurang dari lima tetap tersembunyi, benchmark dan CSAT tampil, dan alur encounter sampai margin unit terbaca pada data contoh.",
    "actor": "Pengguna perusahaan KRI (store@kri.test)",
    "prerequisites": "Masuk sebagai store@kri.test. Data contoh: poli Bedah RS Arunika Pusat, jumlah TT awal 120, sel IGD — Malam mempunyai 4 staf.",
    "chapters": [
      "xhc-spm",
      "xhc-eff",
      "gap-m-tunggu-farmasi",
      "gap-m-igd-okupansi",
      "gap-m-bench-csat",
      "gap-m-encounter-flow",
      "gap-m-discharge-guard",
      "gap-m-staff-ar-margin"
    ],
    "reset": "Data contoh: setiap bab dimulai dari data contoh segar di memori peramban. Hasil bab sebelumnya tidak terbawa ke bab berikutnya, dan data Pakai Bebas tidak diubah. Auto Play hanya mulai sesudah tombol ditekan."
  },
  {
    "id": "manufacturing-excellence",
    "title": "Produksi: OEE sampai benchmarking",
    "goal": "Hitung OEE, bedakan berhenti terencana dari alert DOWN, ukur reliabilitas dan K3, nilai biaya downtime, lalu tutup dengan drift FPY, biaya ERP, dan benchmark lini.",
    "outcome": "OEE terhitung sesudah waktu terencana ditandai, kode alasan downtime tercatat, MTBF/MTTR dan sampel tidak cukup terbaca, dan cohort lini setara dibandingkan.",
    "actor": "Pengguna perusahaan KRI (store@kri.test)",
    "prerequisites": "Masuk sebagai store@kri.test. Pada awal bab OEE, waktu produksi terencana belum ditandai sehingga OEE masih N/A.",
    "chapters": [
      "xmfg-oee",
      "gap-n01-mes",
      "gap-n03-n11-alert-readonly",
      "gap-n05-n06-reliability",
      "gap-n07-n08-k3",
      "gap-n09-n10-biaya-rule",
      "gap-n14-n15-drift-staff",
      "gap-n16-n17-erp",
      "gap-n12-benchmark"
    ],
    "reset": "Data contoh: setiap bab dimulai dari data contoh segar di memori peramban. Hasil bab sebelumnya tidak terbawa ke bab berikutnya, dan data Pakai Bebas tidak diubah. Auto Play hanya mulai sesudah tombol ditekan."
  },
  {
    "id": "building-energy-systems",
    "title": "Energi dan sistem gedung",
    "goal": "Pilih zona energi, petakan meter BMS, uji pemborosan, simpan rule HVAC dan ambang IEQ, uji chiller terhadap baseline, lalu simpan sinyal staf.",
    "outcome": "Laporan energi per zona terunduh, status meter BMS terbaca, rule HVAC dan ambang IEQ tersimpan lokal, dan chiller diuji terhadap baseline 0,60 kW/RT.",
    "actor": "Petugas gedung / facility manager (store@kri.test)",
    "prerequisites": "Masuk sebagai store@kri.test. Zona awal Semua zona; meter contoh BMS Lt.5. Bab ekspor energi hanya mengunduh berkas di browser.",
    "chapters": [
      "xbld-energy",
      "gap-o-bms",
      "gap-o-waste",
      "gap-o-rule",
      "gap-o-ieq",
      "gap-o-chiller",
      "gap-o-staff"
    ],
    "reset": "Data contoh: setiap bab dimulai dari data contoh segar di memori peramban. Hasil bab sebelumnya tidak terbawa ke bab berikutnya, dan data Pakai Bebas tidak diubah. Auto Play hanya mulai sesudah tombol ditekan."
  },
  {
    "id": "building-occupancy-commercial",
    "title": "Okupansi, sewa, dan biaya gedung",
    "goal": "Baca agregat turnstile dan footfall, terapkan kapasitas, simpan leasing, hitung sewa dan NOI, buktikan OPEX per pengunjung, benchmark cohort, lalu rekonsiliasi collection.",
    "outcome": "Footfall Atrium 18420 dan kapasitas B1 400/atrium 900 diterapkan, unit U-101 seluas 120 m² tersimpan, dan aging collection lebih dari 90 hari terekonsiliasi pada data contoh.",
    "actor": "Petugas gedung / facility manager (store@kri.test)",
    "prerequisites": "Masuk sebagai store@kri.test. Nilai contoh: turnstile 1200 masuk/980 keluar, footfall Atrium 18420, unit U-101 seluas 120 m².",
    "chapters": [
      "gap-o-agg",
      "gap-o-foot",
      "gap-o-cap",
      "gap-o-lease",
      "gap-o-rent",
      "gap-o-opex",
      "gap-o-bench",
      "gap-o-coll"
    ],
    "reset": "Data contoh: setiap bab dimulai dari data contoh segar di memori peramban. Hasil bab sebelumnya tidak terbawa ke bab berikutnya, dan data Pakai Bebas tidak diubah. Auto Play hanya mulai sesudah tombol ditekan."
  },
  {
    "id": "edge-compliance",
    "title": "Edge, keamanan, dan compliance",
    "goal": "Tetapkan mode deployment dan paritas, jalankan egress-deny dan allowlist PII, verifikasi kripto dan rantai audit, uji backup/restore, retensi, dan lisensi bundle, lalu ekspor diagnostic bundle.",
    "outcome": "Mode dan paritas tercatat, field di luar allowlist terkarantina tanpa nilai pribadi, rantai audit terverifikasi, lisensi valid pulih, dan diagnostic bundle hanya terunduh sesudah review.",
    "actor": "Pengguna perusahaan KRI (store@kri.test)",
    "prerequisites": "Masuk sebagai store@kri.test. Lisensi contoh awal valid dengan versi terpasang 3.0.2. Data PII contoh hanya berisi nama field, tanpa nilai pribadi.",
    "chapters": [
      "gap-p01-mode",
      "gap-p02-parity",
      "gap-p03-egress",
      "xedge-pii",
      "gap-p11-crypto",
      "gap-p12-audit",
      "gap-p13-backup",
      "gap-p14-health",
      "gap-p15-retention",
      "xedge-admin",
      "gap-p16-diagnostic"
    ],
    "reset": "Data contoh: setiap bab dimulai dari data contoh segar di memori peramban. Hasil bab sebelumnya tidak terbawa ke bab berikutnya, dan data Pakai Bebas tidak diubah. Auto Play hanya mulai sesudah tombol ditekan."
  },
  {
    "id": "local-ai-directory",
    "title": "AI lokal dan direktori",
    "goal": "Tanya AI Chat lokal dengan RBAC, simpan dan setujui draf narasi, lalu tinjau turunan LDAP dan nonaktifkan entri contoh.",
    "outcome": "Chat menjawab sesuai izin peran, draf narasi tersimpan lalu disetujui, dan akun turunan LDAP dinonaktifkan pada data contoh.",
    "actor": "Pengguna perusahaan KRI (store@kri.test)",
    "prerequisites": "Masuk sebagai store@kri.test. Jawaban AI hanya memakai data contoh lokal yang tampil di halaman bab.",
    "chapters": [
      "gap-p04-06-chat",
      "gap-p07-narrative",
      "gap-p10-ldap"
    ],
    "reset": "Data contoh: setiap bab dimulai dari data contoh segar di memori peramban. Hasil bab sebelumnya tidak terbawa ke bab berikutnya, dan data Pakai Bebas tidak diubah. Auto Play hanya mulai sesudah tombol ditekan."
  },
  {
    "id": "financial-health",
    "title": "Kesehatan finansial: dari ERP ke proyeksi",
    "goal": "Sinkronkan ERP read-only, petakan COA ke IFRS/PSAK, simulasikan aging piutang dan profitabilitas, susun skor kesehatan dan rasio, versikan kamus metrik, hasilkan proyeksi 3 bulan, lalu uji AI dan RBAC fail-closed.",
    "outcome": "Trial balance tie-out 100%, COA terpetakan 100%, skor dan 8 rasio tampil, proyeksi 3 bulan terhasil, AI menolak saran investasi/kredit, dan rincian akun tertutup dari pengguna site.",
    "actor": "Executive (exec@kri.test) untuk ERP, COA, dan Business Health; Finance (store@kri.test) untuk skor, rasio, kamus, proyeksi, dan AI; pengguna site (store@kri.test) untuk uji RBAC",
    "prerequisites": "Peran berganti per bab: masuk sebagai exec@kri.test untuk bab ERP, COA, dan xbh-growth-profit; sebagai Finance pada store@kri.test untuk skor, rasio, kamus, proyeksi, dan AI; sebagai pengguna site pada store@kri.test untuk uji RBAC. Setiap bab memeriksa tier datanya sendiri.",
    "chapters": [
      "gap-q-erp-readonly",
      "gap-q-coa-mapping",
      "xbh-cash",
      "xbh-growth-profit",
      "gap-q-health-score",
      "gap-q-fin-ratios",
      "gap-q-metric-dictionary",
      "gap-q-proyeksi-3bulan",
      "gap-q-ai-finance",
      "gap-q-rbac-finance"
    ],
    "reset": "Data contoh: setiap bab dimulai dari data contoh segar di memori peramban. Hasil bab sebelumnya tidak terbawa ke bab berikutnya, dan data Pakai Bebas tidak diubah. Auto Play hanya mulai sesudah tombol ditekan."
  },
  {
    "id": "platform-connectors-dashboards",
    "title": "Platform, konektor, dan dashboard",
    "goal": "Pratinjau domain pack dan kuota modul, verifikasi konektor SIMRS, polling gateway read-only, tambah visual dari Metric Engine, cek paritas Edge builder, lalu hitung margin dan biaya SDM per jam.",
    "outcome": "Kuota modul menolak site keempat tanpa add-on lalu menerima dengan satu add-on, konektor terverifikasi, enam visual tersedia, dan margin F&B versus Retail dibandingkan.",
    "actor": "Pengguna perusahaan KRI (store@kri.test)",
    "prerequisites": "Masuk sebagai store@kri.test. Pratinjau modul dan gateway adalah simulasi lokal read-only; kuota awal semua modul 3 dari 3.",
    "chapters": [
      "xplat-domainpack",
      "xplat-connectors",
      "gap-b-connect",
      "gap-b-widgets",
      "gap-b-edge",
      "xplat-sales-margin"
    ],
    "reset": "Data contoh: setiap bab dimulai dari data contoh segar di memori peramban. Hasil bab sebelumnya tidak terbawa ke bab berikutnya, dan data Pakai Bebas tidak diubah. Auto Play hanya mulai sesudah tombol ditekan."
  }
);

// Alur tidak bisa disusun di layar sempit, jadi bab itu tidak ikut dalam perjalanan.
if (window.ETNarrow) {
  const j = window.ETJourneys.find((x) => x.id === 'studio-data-to-report');
  j.chapters = j.chapters.filter((id) => id !== 'studio-cabang-mart');
  j.goal = j.goal.replace(' gabungkan data cabang,', '');
  j.outcome = j.outcome.replace(' pendapatan tiga cabang tampil di dashboard,', '');
}
