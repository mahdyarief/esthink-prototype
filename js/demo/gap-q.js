// Guided journeys for ESTHINK v3 Q (financial health gap pages). Side-effect
// module: pushes chapters into window.ETChapters. Each action step succeeds
// only via an `et:success` event the mounted page emits after a real local
// action. Invalid attempts are folded into the next valid step (same
// instruction, same QA function) and never advance on their own. All
// financial actions are clearly-labelled local simulations (no real ERP,
// journaling, closing, or LLM).
(function () {
  var ch = (window.ETChapters = window.ETChapters || []);
  var FIN = 'esthink-x-bh-fin';
  var COA = 'esthink-x-bh-coa';
  var OUT = {
    'gap-q-erp-readonly': 'Tie-out 100% tampil: 6 akun GL dengan selisih Rp 0, AR aging Rp 5,1 M, AP aging Rp 3,9 M, persediaan Rp 2,1 M; uji tulis ditolak dan 0 operasi tulis tersedia.',
    'gap-q-coa-mapping': 'Versi aktif v3 pada 2026-11-01 dengan 2 exception, lalu 9 akun aktif 100% terpetakan setelah 6-9100 dan 7-1000 diberi kategori (draf v4 lokal).',
    'gap-q-health-score': 'Penolakan total bobot 90% terlihat, lalu skor 66 terhitung (Waspada) dengan total bobot tepat 100% dan blok persetujuan simulasi CFO tercatat.',
    'gap-q-fin-ratios': '8 rasio tampil untuk November 2026 terbuka/parsial: GPM 40,0%, NPM 10,1%, EBITDA margin 18,0%, current ratio 1,49x, quick ratio 1,16x, DER 1,32x, ROA 56,2%, ROE 129,8%, masing-masing vs periode lalu dan target dengan formula serta sumber akun.',
    'gap-q-proyeksi-3bulan': 'Tabel proyeksi Des 2026–Feb 2027 berlabel Proyeksi (bukan LLM) dengan rentang 80% untuk pendapatan, laba bersih, kas operasional, dan DSO; detail backtest DSO MAPE 6,2% tampil.',
    'gap-q-ai-finance': 'Jawaban GPM 40,0% bersitasi Laporan laba rugi Nov 2026 dan DER 1,32x bersitasi Neraca 30 Nov 2026; pertanyaan investasi ditolak tanpa memberi saran investasi/kredit.',
    'gap-q-rbac-finance': 'Bagian rincian akun tersamar untuk peran sesi aktif bukan Finance/Executive, jejak akses lokal tercatat, dan cakupan site sendiri Mall Kelapa Gading tampil (pendapatan Rp 4,2 M, margin langsung 23,6%).',
    'gap-q-metric-dictionary': 'Versi kamus naik v3 ke v4 dan entri audit log lokal “Uji kamus Q — simulasi lokal” tampil; pengiriman tanpa catatan ditolak.'
  };
  function mk(id, group, title, goal, fr, startRoute, steps, who) {
    ch.push({
      id: id, group: group, title: title, goal: goal,
      role: (who && who.role) || 'Finance / manajemen keuangan situs', email: (who && who.email) || 'store@kri.test',
      prerequisite: 'Seed simulasi segar: katalog ?app=esthink#/journeys (App.load belum jalan) atau mulai langsung ?scenario=' + id + '; data diisolasi per skenario.',
      fr: fr, outcome: OUT[id] || title,
      startRoute: startRoute, steps: steps
    });
  }
  function act(instruction, target, event) { return { instruction: instruction, target: target, event: event }; }

  mk('gap-q-erp-readonly', 'Kesehatan Finansial — Konektor ERP', 'Sinkronkan trial balance read-only dengan tie-out 100%',
    'Buktikan sebagai sesi Executive (exec@kri.test) konektor Accounting/ERP hanya membaca: saldo per akun identik dengan sumber, uji tulis ditolak, dan mode read-only terverifikasi. Untuk sesi bukan Finance/Executive, bagian ini terkunci penuh.',
    ['FR-Q01'], FIN, [
      act('Klik "Sinkronkan trial balance (simulasi, read-only)" tanpa memilih sumber — halaman menolak dan langkah tidak maju. Lalu pilih "ERP Finance (contoh uji)" pada "Sumber ERP" dan klik tombol yang sama — tie-out 100% dengan selisih Rp 0 per akun tampil (GL, aging, persediaan, anggaran).', '[data-gapq-conn-btn]', 'gap-q01-sync'),
      act('Klik "Uji: coba tulis jurnal (simulasi)" — harus ditolak read-only. Lalu klik "Jalankan uji read-only (simulasi)" — hasil menunjukkan 0 operasi tulis/penjurnalan tersedia dan mode konektor tetap read-only (ADR-36 PROPOSED).', '[data-gapq-ro-btn]', 'gap-q01-readonly')
    ], { email: 'exec@kri.test', role: 'Executive (peran ESTHINK executive; rincian akun hanya Finance/Executive)' });

  mk('gap-q-coa-mapping', 'Kesehatan Finansial — Mapping COA', 'Petakan COA ke laporan standar IFRS/PSAK 100% (versi effective-dated)',
    'Sebagai sesi Executive (exec@kri.test), terapkan versi mapping pada tanggal berlaku, lalu petakan dua akun exception ke kategori standar hingga 100% terpetakan dengan versi baru. Untuk sesi bukan Finance/Executive, bagian ini terkunci penuh.',
    ['FR-Q02'], COA, [
      act('Isi "Tanggal berlaku mapping" dengan 2025-01-01 (di luar versi) lalu klik "Terapkan tanggal (simulasi)" — halaman menolak, langkah tidak maju. Lalu isi tanggal 2026-11-01 dan klik tombol yang sama — versi aktif v3 tampil dengan exception saat ini.', '[data-gapq-map-date-btn]', 'gap-q02-date'),
      act('Untuk "6-9100 Beban Lain-lain Operasional" pilih "Beban Operasional Lain", untuk "7-1000 Pendapatan Bunga" pilih "Pendapatan Lain-lain", lalu klik "Simpan mapping versi baru (lokal, simulasi)" — status 100% terpetakan.', '[data-gapq-map-save]', 'gap-q02-map')
    ], { email: 'exec@kri.test', role: 'Executive (peran ESTHINK executive; rincian akun hanya Finance/Executive)' });

  mk('gap-q-health-score', 'Kesehatan Finansial — Skor Kesehatan Bisnis', 'Susun skor kesehatan bisnis 0–100 dengan bobot CFO-approved',
    'Ubah satu bobot (total ≠ 100 harus ditolak), kembalikan ke 100%, hitung ulang skor, dan setujui bobot (simulasi CFO klien).',
    ['FR-Q03'], FIN, [
      act('Ubah bobot komponen pertama dari 30 menjadi 20 (total 90) lalu klik "Setujui bobot ini (simulasi CFO klien)" — halaman menolak karena total harus 100%, langkah tidak maju. Lalu kembalikan bobot pertama ke 30 dan klik "Hitung ulang skor (simulasi)" — skor dan band Sehat/Waspada/Kritis tampil.', '[data-gapq-health-recalc]', 'gap-q03-recalc'),
      act('Klik "Setujui bobot ini (simulasi CFO klien)" — persetujuan simulasi tercatat lokal dengan skor dan band.', '[data-gapq-health-approve]', 'gap-q03-approve')
    ]);

  mk('gap-q-fin-ratios', 'Kesehatan Finansial — Rasio Keuangan', 'Hitung 8 rasio keuangan vs periode lalu dan target',
    'Pilih periode (terbuka/tertutup), hitung GPM, NPM, EBITDA margin, current ratio, quick ratio, DER, ROA, ROE, lalu lihat formula & sumber akun satu KPI.',
    ['FR-Q04'], FIN, [
      act('Klik "Hitung rasio (simulasi)" tanpa memilih periode — halaman menolak, langkah tidak maju. Lalu pilih "November 2026 (terbuka, parsial)" pada "Periode rasio" dan klik tombol yang sama — delapan rasio vs periode lalu dan target tampil.', '[data-gapq-ratio-btn]', 'gap-q04-ratios'),
      act('Pilih "Gross profit margin" pada "KPI untuk rincian", lalu klik "Lihat formula & sumber akun (simulasi)" — definisi, formula, dan sumber akun tampil.', '[data-gapq-kpi-btn]', 'gap-q04-detail')
    ]);

  mk('gap-q-proyeksi-3bulan', 'Kesehatan Finansial — Proyeksi', 'Hasilkan proyeksi 3 bulan: pendapatan, laba bersih, kas, DSO',
    'Hasilkan proyeksi deret waktu 3 bulan dengan rentang 80% dan backtest per metrik; label proyeksi menegaskan bukan hasil LLM.',
    ['FR-Q10'], FIN, [
      act('Klik "Hasilkan proyeksi 3 bulan (simulasi)" tanpa memilih metode — halaman menolak, langkah tidak maju. Lalu pilih "Model statistik deret waktu (bukan LLM)" pada "Metode" dan klik tombol yang sama — tabel Des–Feb dengan rentang 80% tampil.', '[data-gapq-proj-btn]', 'gap-q10-generate'),
      act('Pilih "DSO" pada "Metrik backtest", lalu klik "Lihat rentang & backtest (simulasi)" — akurasi backtest 6 bulan untuk DSO tampil.', '[data-gapq-proj-detail-btn]', 'gap-q10-detail')
    ]);

  mk('gap-q-ai-finance', 'Kesehatan Finansial — AI Keuangan', 'AI insight & chat keuangan dengan sitasi, menolak saran investasi/kredit',
    'Tanya perubahan GPM lalu DER; jawaban mengambil angka Metric Engine dengan sitasi laba rugi/neraca. Pertanyaan investasi harus ditolak tanpa maju.',
    ['FR-Q11'], FIN, [
      act('Tulis "Mengapa GPM berubah vs Oktober?" pada "Pertanyaan", lalu klik "Kirim pertanyaan (simulasi)" — jawaban GPM dengan sitasi Laporan laba rugi tampil.', '[data-gapq-ai-send]', 'gap-q11-answer'),
      act('Tulis "Apakah aman untuk berinvestasi sekarang?" pada "Pertanyaan" lalu klik "Kirim pertanyaan (simulasi)" — halaman menolak saran investasi, langkah tidak maju. Lalu tulis "Bagaimana Debt to Equity menurut neraca?" dan klik "Kirim pertanyaan (simulasi)" — jawaban DER dengan sitasi Neraca tampil.', '[data-gapq-ai-send]', 'gap-q11-citation')
    ]);

  mk('gap-q-rbac-finance', 'Kesehatan Finansial — RBAC Data Keuangan', 'Uji RBAC: rincian hanya Finance/Executive, site hanya site sendiri',
    'Jalankan uji RBAC (detail ditolak untuk peran situs, tercatat di jejak akses lokal Edge), lalu terapkan cakupan site sendiri; site lain harus ditolak.',
    ['FR-Q12'], COA, [
      act('Klik "Jalankan uji RBAC (simulasi)" — hasil menunjukkan rincian ditolak untuk peran saat ini dan akses diaudit lokal (fail-closed).', '[data-gapq-rbac-btn]', 'gap-q12-rbac'),
      act('Pilih "Plaza Senayan" pada "Cakupan site" lalu klik "Terapkan cakupan site (simulasi)" — halaman menolak, langkah tidak maju. Lalu pilih "Mall Kelapa Gading" dan klik tombol yang sama — agregat site sendiri tampil, site lain tersembunyi.', '[data-gapq-site-btn]', 'gap-q12-site')
    ], { email: 'store@kri.test', role: 'Pengguna site / Site Manager (outlet_mgr; bukan Finance/Executive — uji fail-closed)' });

  mk('gap-q-metric-dictionary', 'Kesehatan Finansial — Kamus Metrik', 'Versikan kamus rumus metrik keuangan dengan audit log',
    'Tambah versi kamus rumus dengan catatan perubahan; versi aktif naik dan entri tercatat di audit log lokal. Tanpa catatan, perubahan harus ditolak dalam langkah yang sama.',
    ['FR-Q13'], FIN, [
      act('Klik "Tambah versi kamus (simulasi lokal)" tanpa isi catatan — halaman menolak, langkah tidak maju. Lalu isi catatan perubahan dengan "Uji kamus Q — simulasi lokal" dan klik tombol yang sama — versi aktif naik dan audit log bertambah.', '[data-gapq-dict-btn]', 'gap-q13-version')
    ]);
})();
