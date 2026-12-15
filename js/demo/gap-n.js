// ESTHINK fase 2 — bab demo FR-N (Manufacturing) sisa.
// Modul efek samping: mendorong bab ke (window.ETChapters ||= []). Tanpa
// import (hindari lingkaran). Sukses hanya dari handler halaman nyata via
// CustomEvent 'et:success'. Konsol ada di layar lama esthink-x-mfg-live dan
// esthink-x-mfg-oee lewat components/manufacturing-operations.js (tanpa rute baru).
(window.ETChapters ||= []).push(
  {
    id: 'gap-n01-mes', group: 'Manufacturing', title: 'Baca state MES dan rekonsiliasi ERP per shift', goal: 'Pilih Service Point Lini 3 — Labeling lalu segarkan data MES contoh (state, counter, reject, alarm, latensi P95), lalu rekonsiliasi output ERP vs counter MES per shift.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Konsol ada di bawah Status Lini & K3 Live. Data contoh simulasi dari gateway read-only.',
    fr: ['FR-N01', 'FR-N02'], outcome: 'Kartu hasil menampilkan state DOWN Lini 3, counter 1.720, reject 130, alarm motor overheat, dan latensi P95 di bawah 10 detik. Rekonsiliasi menunjukkan selisih per lini terhadap toleransi 0,5%.',
    startRoute: 'esthink-x-mfg-live',
    steps: [
      { instruction: 'Pertama klik Segarkan data MES (simulasi) tanpa memilih Service Point. Pesan belum tersimpan harus tampil dan langkah tidak maju. Kedua, pada Service Point pilih Lini 3 — Labeling. Klik lagi Segarkan data MES (simulasi). Hasil harus menunjukkan counter 1.720 dan latensi P95 kurang dari 10 detik.', target: '[data-gap-poll]', event: 'gap-n01-poll' },
      { instruction: 'Klik Rekonsiliasi ERP vs MES per shift (simulasi) pada kartu Konektor ERP Produksi. Baris Lini 3 harus menunjukkan selisih di luar toleransi 0,5% (di bawah target cocok 99,5%).', target: '[data-gap-recon-btn]', event: 'gap-n02-recon' },
    ],
  },
  {
    id: 'gap-n03-n11-alert-readonly', group: 'Manufacturing', title: 'Bedakan berhenti terencana, terbitkan alert DOWN, uji read-only', goal: 'Simulasikan berhenti terencana yang tidak memicu alert, lalu DOWN tak terencana yang memicu alert kurang dari 1 menit. Terakhir uji keamanan read-only: perintah ke PLC ditolak dan 0 endpoint tulis.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Kartu Downtime tak terencana dan Read-only enforcement ada di konsol bawah.',
    fr: ['FR-N03', 'FR-N11'], outcome: 'Perubahan terencana tercatat tanpa alert. Perubahan DOWN Lini 3 menerbitkan alert simulasi kurang dari 1 menit. Uji keamanan selesai: percobaan perintah ditolak, 0 endpoint tulis, mode tetap read-only.',
    startRoute: 'esthink-x-mfg-live',
    steps: [
      { instruction: 'Pertama klik Simulasikan perubahan state (lokal) dengan jenis Berhenti terencana. Pesan harus menyatakan tidak memicu alert dan langkah tidak maju. Kedua, pada Jenis perubahan state pilih Unplanned DOWN — Lini 3 motor overheat, lalu klik lagi Simulasikan perubahan state (lokal). Pesan alert kurang dari 1 menit harus tampil.', target: '[data-gap-ev-btn]', event: 'gap-n03-alert' },
      { instruction: 'Klik Uji: coba kirim perintah ke PLC (simulasi). Pesan ditolak harus tampil dan tidak ada perintah terkirim. Lalu klik Jalankan uji keamanan read-only (simulasi). Hasil harus menyatakan 0 endpoint tulis dan mode read-only tetap aktif.', target: '[data-gap-sec-btn]', event: 'gap-n11-sectest' },
    ],
  },
  {
    id: 'gap-n05-n06-reliability', group: 'Manufacturing', title: 'Tandai bottleneck, hitung MTBF/MTTR, lihat sampel tidak cukup', goal: 'Deteksi bottleneck Lini 3 shift Siang dengan evidence. Hitung MTBF/MTTR Lini 3 dari 9 event, lalu Lini 4 dengan 2 event harus tetap N/A sampel tidak cukup.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Kartu bottleneck dan MTBF/MTTR ada di konsol Manufacturing.',
    fr: ['FR-N05', 'FR-N06'], outcome: 'Stasiun bottleneck shift Siang ditandai dengan siklus, WIP, dan utilisasi. Lini 3 menunjukkan MTBF/MTTR dari 9 event. Lini 4 menunjukkan N/A sampel tidak cukup.',
    startRoute: 'esthink-x-mfg-live',
    steps: [
      { instruction: 'Pada Deteksi bottleneck: pilih Lini pada Lini 3 — Labeling dan Shift pada Siang. Lalu klik Deteksi bottleneck shift (simulasi). Evidence stasiun, siklus, WIP, dan utilisasi harus tampil.', target: '[data-gap-bn-btn]', event: 'gap-n05-bottleneck' },
      { instruction: 'Pada MTBF & MTTR: pilih Lini 3 — Labeling sebagai Mesin / lini. Lalu klik Hitung MTBF/MTTR (simulasi). Nilai MTBF dan MTTR harus tampil dari 9 event kegagalan.', target: '[data-gap-rel-btn]', event: 'gap-n06-reliability' },
      { instruction: 'Pertama klik Hitung MTBF/MTTR (simulasi) tanpa memilih mesin. Pesan belum tersimpan harus tampil dan langkah tidak maju. Kedua, pilih Lini 4 — Packing pada Mesin / lini, lalu klik lagi Hitung MTBF/MTTR (simulasi). Hasil harus N/A dengan label sampel tidak cukup karena baru 2 event.', target: '[data-gap-rel-btn]', event: 'gap-n06-sampel' },
    ],
  },
  {
    id: 'gap-n07-n08-k3', group: 'Manufacturing', title: 'Catat APD per zona dan intrusi zona bahaya', goal: 'Muat agregat APD Area Labeling tanpa identitas, lalu catat satu event intrusi zona bahaya dengan bukti zona, waktu, durasi, dan jumlah orang.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Kedua kartu ada di konsol Manufacturing.',
    fr: ['FR-N07', 'FR-N08'], outcome: 'Kepatuhan APD Area Labeling tampil sebagai agregat zona. Event intrusi tercatat dengan zona, pukul 09.12, durasi 3 menit, dan 2 orang, tanpa identitas.',
    startRoute: 'esthink-x-mfg-live',
    steps: [
      { instruction: 'Pada Zona kartu Kepatuhan APD, pilih Area Labeling. Lalu klik Muat agregat APD zona (simulasi). Persentase patuh, jumlah patuh, dan observasi valid harus tampil.', target: '[data-gap-ppe-btn]', event: 'gap-n07-ppe' },
      { instruction: 'Pada Zona bahaya kartu Intrusi, pilih Zona Labeling. Lalu klik Catat event intrusi (simulasi). Event pertama harus tercatat dengan zona, waktu, durasi, dan jumlah orang.', target: '[data-gap-intr-btn]', event: 'gap-n08-intrusion' },
    ],
  },
  {
    id: 'gap-n09-n10-biaya-rule', group: 'Manufacturing', title: 'Hitung estimasi biaya downtime dan simpan threshold rule', goal: 'Isi unit hilang dan margin untuk menghitung estimasi downtime, lalu simpan threshold rule Lini 3 yang tetap ada sesudah reload Free Use.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Formula estimasi: unit hilang × kontribusi margin per unit. Contoh: 200 unit × Rp 2.500. Threshold rule contoh: 5 menit untuk Lini 3 — Labeling.',
    fr: ['FR-N09', 'FR-N10'], outcome: 'Estimasi Rp 500.000 tampil dengan label estimasi. Threshold Lini 3 tersimpan lokal untuk tenant/pengguna ini dan muncul lagi sesudah reload.',
    startRoute: 'esthink-x-mfg-oee',
    steps: [
      { instruction: 'Klik Hitung estimasi (simulasi) dengan unit hilang dan margin kosong. Pesan belum tersimpan harus tampil dan langkah tidak maju. Kedua, isi Unit hilang dengan 200 dan Kontribusi margin (Rp/unit) dengan 2500. Lalu klik lagi Hitung estimasi (simulasi). Hasil estimasi harus Rp 500.000 dengan label estimasi.', target: '[data-gap-cost-btn]', event: 'gap-n09-cost' },
      { instruction: 'Pada Rule library: biarkan Lini / mesin pada Lini 3 — Labeling. Isi Threshold alert downtime (menit) dengan 5. Lalu klik Simpan threshold (lokal). Baris tersimpan Lini 3 harus tampil.', target: '[data-gap-rule-btn]', event: 'gap-n10-rule' },
    ],
  },
  {
    id: 'gap-n14-n15-drift-staff', group: 'Manufacturing', title: 'Tahan alert drift FPY sampai durasi minimum, korelasikan staf per lini', goal: 'Turunkan durasi di bawah ambang FPY ke 5 menit dan pastikan alert belum terbit, lalu kembalikan 22 menit sampai alert terbit. Aturan FPY tersimpan lokal. Lalu hitung sinyal staffing shift Siang per lini terhadap output vs target.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Nilai awal FPY: Baseline 97, Threshold 2, Durasi minimum 15, FPY saat ini 94,8, Sudah di bawah ambang 22.',
    fr: ['FR-N14', 'FR-N15'], outcome: 'Pada 5 menit muncul pesan belum alert. Pada 22 menit muncul alert drift FPY simulasi dan aturan baseline/threshold/durasi tersimpan lokal. Sinyal kurang staf terlihat pada lini dengan operator di bawah kebutuhan terhadap output shift Siang, tanpa penilaian individu.',
    startRoute: 'esthink-x-mfg-oee',
    steps: [
      { instruction: 'Pertama, isi Sudah di bawah ambang (menit) dengan 5, lalu klik Terapkan aturan drift FPY (simulasi). Pesan belum alert harus tampil dan langkah tidak maju. Kedua, isi kembali Sudah di bawah ambang (menit) dengan 22, lalu klik lagi Terapkan aturan drift FPY (simulasi). Pesan alert drift FPY harus tampil.', target: '[data-gap-fpy-btn]', event: 'gap-n14-fpy' },
      { instruction: 'Pada Shift kartu Kehadiran staf, pilih Siang. Lalu klik Hitung sinyal staffing (simulasi). Baris Lini 2 dan Lini 3 harus bertanda Kurang staf terhadap output vs target.', target: '[data-gap-staff-btn]', event: 'gap-n15-staff-siang' },
    ],
  },
  {
    id: 'gap-n16-n17-erp', group: 'Manufacturing', title: 'Muat biaya per unit ERP dan tandai stok lambat', goal: 'Muat biaya per unit Lini 3 shift Pagi dari ERP contoh dengan variance favorable/unfavorable, lalu tandai kategori stok di atas ambang 30 hari.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user). Ambang stok contoh: 30 hari.',
    fr: ['FR-N16', 'FR-N17'], outcome: 'Total biaya Lini 3 tampil dengan rincian material, labor, overhead dan tanda favorable/unfavorable. Kategori di atas 30 hari bertanda stok lambat. Ambang 30 hari tersimpan lokal.',
    startRoute: 'esthink-x-mfg-oee',
    steps: [
      { instruction: 'Klik Muat biaya per unit ERP (simulasi) tanpa memilih lini. Pesan belum tersimpan harus tampil. Kedua, pilih Lini 3 — Labeling pada Lini / produk, biarkan Shift Pagi, lalu klik lagi Muat biaya per unit ERP (simulasi). Rincian material, labor, overhead harus tampil dengan tanda variance.', target: '[data-gap-cpu-btn]', event: 'gap-n16-unitcost' },
      { instruction: 'Biarkan Ambang hari stok pada 30. Lalu klik Tandai stok lambat (simulasi). Baris resin dan tutup botol harus bertanda di atas ambang.', target: '[data-gap-stock-btn]', event: 'gap-n17-stock' },
    ],
  },
  {
    id: 'gap-n12-benchmark', group: 'Manufacturing', title: 'Bandingkan cohort lini setara', goal: 'Pilih cohort Minuman botol — Filling dan bandingkan OEE/FPY lini ini terhadap lini setara berdasarkan tipe proses dan produk.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test (demo-user).',
    fr: ['FR-N12'], outcome: 'Empat baris cohort Filling tampil dengan OEE dan FPY. Lini ini ditandai dan baris Labeling tidak ikut karena cohort berbeda.',
    startRoute: 'esthink-x-mfg-live',
    steps: [
      { instruction: 'Klik Bandingkan cohort setara (simulasi) tanpa memilih cohort. Pesan belum tersimpan harus tampil. Kedua, pilih Minuman botol — Filling pada Cohort, lalu klik lagi Bandingkan cohort setara (simulasi). Empat baris Filling harus tampil.', target: '[data-gap-bench-btn]', event: 'gap-n12-benchmark' },
    ],
  },
);
