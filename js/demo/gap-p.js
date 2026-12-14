// Gap P — ESTHINK fase 2 remaining FR-P01..P07, P10..P16.
// Side-effect module: pushes chapters into (window.ETChapters ||= []).
// All simulations are local/UI only; proposals remain open.
(window.ETChapters ||= []).push(
  {
    id: 'gap-p01-mode', group: 'Edge', title: 'Catat mode deployment per organisasi',
    goal: 'Isi organisasi, pilih Edge, lalu catat mode (simulasi). Fitur yang tidak tersedia di Edge harus tampil tersembunyi.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test. Bab dimulai di Edge Administration.',
    fr: ['FR-P01'], outcome: 'Mode Edge tercatat untuk organisasi dan daftar fitur tersembunyi tampil dengan jelas.',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu Mode deployment per organisasi FR-P01: isi Organisasi dengan KRI, klik Edge, lalu klik Catat mode (simulasi).', target: '[data-action="gp-mode-save"]', event: 'gap-p-mode-saved' },
    ],
  },
  {
    id: 'gap-p02-parity', group: 'Edge', title: 'Bandingkan contoh paritas Cloud/Edge',
    goal: 'Pilih ada pengecualian, isi catatan terlebih dahulu sebagai uji tidak valid hanya bila catatan kosong, lalu bandingkan contoh Cloud/Edge dan lihat jumlah perbedaan.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test di Edge Administration. Perbandingan hanya contoh lokal, bukan klaim 100% semua Must.',
    fr: ['FR-P02'], outcome: 'Hasil perbandingan contoh menampilkan jumlah kunci dibandingkan dan jumlah perbedaan/pengecualian, bukan deklarasi 100%.',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu Paritas FR-P02: pilih Gagal dengan pengecualian terdokumentasi, biarkan catatan kosong dan klik Simpan — harus ditolak. Lalu isi catatan FR-X belum di Edge dan klik Simpan lagi. Hasil harus menyebut 3 kunci dibandingkan dan jumlah perbedaan.', target: '[data-action="gp-parity-save"]', event: 'gap-p-parity-saved' },
    ],
  },
  {
    id: 'gap-p03-egress', group: 'Edge', title: 'Jalankan capture egress-deny simulasi',
    goal: 'Pilih internet terlebih dahulu (harus ditolak), lalu pilih segmen-lokal dan jalankan capture simulasi 72 jam.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test di Edge Administration. Ini simulasi UI, bukan capture jaringan nyata.',
    fr: ['FR-P03'], outcome: 'Capture simulasi selesai dengan 0 byte operasional keluar segmen yang diizinkan, berlabel simulasi.',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu Egress-deny FR-P03: pilih internet dan klik Jalankan capture simulasi — harus ditolak. Lalu pilih segmen-lokal dan klik lagi sampai hasil capture tampil.', target: '[data-action="gp-egress-run"]', event: 'gap-p-egress-run' },
    ],
  },
  {
    id: 'gap-p11-crypto', group: 'Edge', title: 'Verifikasi AES-256/TLS 1.3 simulasi',
    goal: 'Centang cipher lemah (harus gagal), lalu hilangkan centang dan verifikasi konfigurasi sampai lulus.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test di Edge Administration. Bukan scan kriptografi nyata.',
    fr: ['FR-P11'], outcome: 'Konfigurasi simulasi lulus: AES-256 at rest, TLS 1.3 termasuk komunikasi internal box, cipher lemah nonaktif.',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu AES-256/TLS 1.3 FR-P11: centang Sertakan cipher lemah dan klik Verifikasi (simulasi) — harus gagal. Lalu hapus centang dan klik Verifikasi lagi sampai lulus.', target: '[data-action="gp-crypto-scan"]', event: 'gap-p-crypto-ok' },
    ],
  },
  {
    id: 'gap-p12-audit', group: 'Edge', title: 'Verifikasi rantai audit dan ekspor Auditor',
    goal: 'Verifikasi rantai hash, lalu coba ekspor sebagai Store Manager (harus ditolak), kemudian ekspor sebagai Auditor.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test di Edge Administration. Audit berisi data contoh simulasi.',
    fr: ['FR-P12'], outcome: 'Rantai hash valid terverifikasi dan CSV audit diekspor oleh Auditor.',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu Audit log FR-P12: klik Verifikasi rantai hash (simulasi).', target: '[data-action="gp-audit-verify"]', event: 'gap-p-audit-verified' },
      { instruction: 'Pada Peran pengekspor pilih Store Manager lalu klik Ekspor CSV (simulasi) — harus ditolak. Lalu pilih Auditor dan klik Ekspor CSV lagi sampai terunduh.', target: '[data-action="gp-audit-export"]', event: 'gap-p-audit-exported' },
    ],
  },
  {
    id: 'gap-p13-backup', group: 'Edge', title: 'Tetapkan RPO/RTO lalu uji restore',
    goal: 'Isi RPO dan RTO, tetapkan, lalu jalankan aksi pemulihan backup yang sudah ada pada kartu Backup & retensi.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test di Edge Administration. Restore adalah simulasi lokal, bukan uji restore nyata.',
    fr: ['FR-P13'], outcome: 'RPO/RTO tercatat sebelum Gate G9 dan aksi pemulihan backup menghasilkan status pemulihan selesai.',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu Backup & restore lokal FR-P13: isi RPO jam dengan 4 dan RTO jam dengan 2, lalu klik Tetapkan RPO/RTO (simulasi).', target: '[data-action="gp-rpo-save"]', event: 'gap-p-rpo-saved' },
      { instruction: 'Klik Uji pemulihan backup (simulasi) pada kartu Backup & retensi yang sudah ada. Halaman harus menyatakan pemulihan selesai dalam simulasi lokal.', target: '[data-action="edge-backup-restore"]', event: 'gap-p-backup-restored' },
    ],
  },
  {
    id: 'gap-p14-health', group: 'Edge', title: 'Periksa ambang kesehatan lokal',
    goal: 'Isi ambang tidak valid lalu perbaiki, dan periksa monitoring disk/GPU/connector/ingestion.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test di Edge Administration. Alert adalah notifikasi in-app simulasi ke Customer Admin.',
    fr: ['FR-P14'], outcome: 'Hasil pemeriksaan menampilkan jumlah metrik di atas ambang contoh dan alert simulasi bila ada.',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu Health monitoring FR-P14: isi Ambang peringatan (%) dengan 10 dan klik Periksa (simulasi) — harus ditolak. Lalu isi 85 dan klik Periksa lagi.', target: '[data-action="gp-health-check"]', event: 'gap-p-health-checked' },
    ],
  },
  {
    id: 'gap-p15-retention', group: 'Edge', title: 'Hitung deletion dari retensi per domain',
    goal: 'Pilih domain Kunjungan pasien, isi retensi 365 hari, dan jalankan deletion job sampai jumlah record contoh berumur lebih dari retensi terhitung.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test di Edge Administration. Umur record contoh: 30, 90, 400, 430, 800 hari.',
    fr: ['FR-P15'], outcome: 'Deletion job menghitung 3 dari 5 record contoh berumur >365 hari dan mencatatnya; bukan angka tetap.',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu Retensi FR-P15: biarkan Domain Kunjungan pasien, isi Retensi (hari) dengan 365, lalu klik Jalankan deletion job (simulasi). Hasil harus menyebut 3 dari 5 record contoh.', target: '[data-action="gp-ret-run"]', event: 'gap-p-retention-run' },
    ],
  },
  {
    id: 'gap-p04-06-chat', group: 'Edge', title: 'Tanya AI Chat lokal dengan RBAC',
    goal: 'Coba cakupan semua unit (harus ditolak), lalu tanya sebagai unit milik sendiri dan lihat angka dari Metric Engine contoh.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test di Edge Administration. ADR-32 tetap [PROPOSED]; semua inferensi adalah simulasi lokal.',
    fr: ['FR-P04', 'FR-P05', 'FR-P06'], outcome: 'Jawaban simulasi hanya untuk unit milik pengguna, angka identik dengan Metric Engine contoh, tanpa panggilan LLM eksternal.',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu Local LLM & AI Chat FR-P04–P07: pilih Semua unit, isi Pertanyaan Berapa pendapatan unit saya?, lalu klik Tanya (simulasi) — harus ditolak. Lalu pilih Unit milik saya dan klik Tanya lagi sampai jawaban tampil.', target: '[data-action="gp-chat-ask"]', event: 'gap-p-chat-answered' },
    ],
  },
  {
    id: 'gap-p07-narrative', group: 'Edge', title: 'Simpan draf narasi lalu setujui',
    goal: 'Tulis draf narasi, simpan sebagai draf, lalu setujui sebagai role berwenang.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test di Edge Administration. ADR-32 tetap [PROPOSED].',
    fr: ['FR-P07'], outcome: 'Narasi berstatus Draf hingga disetujui role berwenang untuk laporan resmi (simulasi).',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu Local LLM & AI Chat: isi Draf narasi AI dengan Pendapatan contoh naik., lalu klik Simpan sebagai draf.', target: '[data-action="gp-narr-draft"]', event: 'gap-p-narrative-draft' },
      { instruction: 'Klik Setujui untuk laporan resmi (simulasi). Status harus berubah dari Draf menjadi Disetujui role berwenang (simulasi).', target: '[data-action="gp-narr-approve"]', event: 'gap-p-narrative-approved' },
    ],
  },
  {
    id: 'gap-p10-ldap', group: 'Directory', title: 'Tinjau turunan LDAP lalu nonaktifkan',
    goal: 'Tinjau turunan role untuk group, sinkronkan, nonaktifkan pengguna, lalu periksa ulang statusnya.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test. ADR-33 tetap [PROPOSED]; direktori adalah simulasi lokal.',
    fr: ['FR-P10'], outcome: 'Turunan role tampil, pengguna dinonaktifkan dalam simulasi, dan pemeriksaan ulang menunjukkan status nonaktif.',
    startRoute: 'esthink-x-edge-ldap',
    steps: [
      { instruction: 'Di kartu Sinkronisasi FR-P10: isi Menit sejak nonaktif dengan 5, lalu klik Tinjau turunan role (simulasi).', target: '[data-action="gp-ldap-review"]', event: 'gap-p-ldap-reviewed' },
      { instruction: 'Klik Sinkronkan sekarang (simulasi). Hasil sinkronisasi harus tampil.', target: '[data-action="gp-ldap-sync"]', event: 'gap-p-ldap-synced' },
      { instruction: 'Klik Nonaktifkan pengguna (simulasi), lalu klik Periksa ulang status (simulasi) — harus menunjukkan nonaktif.', target: '[data-action="gp-ldap-recheck"]', event: 'gap-p-ldap-rechecked' },
    ],
  },
  {
    id: 'gap-p16-diagnostic', group: 'Edge', title: 'Ekspor diagnostic bundle sesudah review',
    goal: 'Coba ekspor tanpa tinjauan (harus ditolak), centang tinjauan Customer Admin, lalu ekspor bundle scrubbed.',
    role: 'Pengguna perusahaan KRI', email: 'store@kri.test',
    prerequisite: 'Masuk sebagai store@kri.test di Edge Administration. Bundle adalah berkas teks simulasi tanpa data operasional.',
    fr: ['FR-P16'], outcome: 'Bundle ter-scrub diekspor hanya sesudah Customer Admin meninjau; hasil unduhan tidak memuat data operasional.',
    startRoute: 'esthink-x-edge-admin',
    steps: [
      { instruction: 'Di kartu Diagnostic bundle FR-P16: klik Ekspor bundle (simulasi) tanpa centang tinjauan — harus ditolak. Lalu centang Customer Admin sudah meninjau dan klik Ekspor lagi sampai hasil tampil.', target: '[data-action="gp-diag-export"]', event: 'gap-p-diag-exported' },
    ],
  },
);
