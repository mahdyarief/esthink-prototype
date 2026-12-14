// Guided chapters for Building gap FR-O. Load after studio.js/expansion.js.
// Push-only into window.ETChapters; coordinator registers this file.
// Every step is one real action that dispatches its own et:success event
// from the page handler on validated input. No placeholder events,
// no repeated unrelated actions, no navigation-only steps. Setup values
// are folded into the step that uses them. Test file: remaining-fr/O.cjs.
(function () {
  "use strict";
  var G = "Building (FR-O)";
  function ch(id, title, goal, fr, route, outcome, steps) {
    return { id: id, group: G, title: title, goal: goal, role: "Petugas gedung / facility manager", email: "store@kri.test", prerequisite: "Tetap di route Building yang terbuka. Semua angka simulasi lokal bertanda simulasi.", fr: fr, outcome: outcome, startRoute: route, steps: steps };
  }
  (window.ETChapters ||= []).push(
    ch('gap-o-bms', 'Petakan meter BMS Lt.5 lalu baca statusnya',
      'Terapkan mapping BACnet/IP ke Lt.5 — Kantor, lalu baca status read-only. Terukur: pesan mapping menyebut kWh, HVAC, dan CO2 zona; pesan baca menyebut suhu dan kelembapan.',
      ['FR-O01'], 'esthink-x-bld-live',
      'Pesan mapping: Meter BACnet/IP ter-mapping ke Lt.5 — Kantor (read-only) dengan kWh sumber utama, HVAC, CO2. Pesan baca: Status terbaca dengan HVAC, suhu, CO2, kelembapan.',
      [
        { instruction: 'Pilih protokol BACnet/IP dan zona Lt.5 — Kantor di kartu Simulasi konektor BMS read-only, lalu klik Terapkan mapping (simulasi). Pesan harus menyebut ter-mapping ke Lt.5 — Kantor dan ada kWh.', target: '[data-ob-bms-apply]', event: 'gap-o-bms-mapped' },
        { instruction: 'Klik Baca status (read-only, simulasi) di kartu yang sama. Pesan harus diawali Status terbaca (read-only): Lt.5 — Kantor.', target: '[data-ob-bms-read]', event: 'gap-o-bms-read' }
      ]),
    ch('gap-o-agg', 'Simpan lalu baca agregat turnstile 1200/980',
      'Isi count agregat masuk 1200 dan keluar 980, simpan, lalu baca ringkasannya. Terukur: neto 220 orang, tanpa ID kartu/plat.',
      ['FR-O02'], 'esthink-x-bld-live',
      'Simpan menampilkan Parameter tersimpan dengan neto 220. Baca menampilkan total masuk 1200 dan okupansi neto 220 orang.',
      [
        { instruction: 'Isi Count masuk 1200 dan Count keluar 980 di kartu Simulasi agregat turnstile & parkir, lalu klik Simpan count agregat (simulasi). Pesan harus menyebut Parameter tersimpan dan neto 220.', target: '[data-ob-agg-apply]', event: 'gap-o-agg-saved' },
        { instruction: 'Klik Baca ringkasan agregat (simulasi). Pesan harus menyebut total masuk 1200 dan okupansi neto 220 orang.', target: '[data-ob-agg-read]', event: 'gap-o-agg-read' }
      ]),
    ch('gap-o-lease', 'Simpan leasing U-101 seluas 120 m²',
      'Isi unit U-101, NLA 120, tarif 150000, tenant PT Contoh, akhir kontrak 2027-12-31, lalu simpan hanya atribut komersial itu. Terukur: pesan menyimpan menampilkan kelima nilai.',
      ['FR-O03'], 'esthink-x-bld-energy',
      'Pesan: Atribut leasing tersimpan dengan U-101, 120 m², tarif 150000, PT Contoh, 2027-12-31.',
      [
        { instruction: 'Isi Unit U-101, NLA unit 120, Tarif 150000, Tenant PT Contoh, Akhir kontrak 2027-12-31 di kartu Simulasi konektor leasing, lalu klik Simpan atribut leasing (simulasi).', target: '[data-en-lease-apply]', event: 'gap-o-lease-saved' }
      ]),
    ch('gap-o-waste', 'Jalankan uji pemborosan 30 menit',
      'Isi durasi minimum 30 menit lalu jalankan uji. Terukur: alert menyebut estimasi kWh terbuang per zona dan tanpa auto-actuation.',
      ['FR-O06'], 'esthink-x-bld-live',
      'Pesan diawali Alert 30 menit dan menyebut estimasi kWh per zona di bawah ambang dengan HVAC ON.',
      [
        { instruction: 'Isi Durasi minimum 30 di kartu Uji durasi pemborosan energi, lalu klik Jalankan uji durasi (simulasi). Pesan harus diawali Alert 30 menit.', target: '[data-ob-waste-run]', event: 'gap-o-waste-run' }
      ]),
    ch('gap-o-rent', 'Hitung sewa per m² lalu NOI',
      'Isi pendapatan sewa 1785000000, NLA tersewa 14280, total NLA 18400, NLA kosong dikecualikan 600, lalu klik Hitung sewa per m² (simulasi). Terukur: sewa Rp 125.000 per m² dan leased occupancy 80,2% dengan penyebut 17.800 m². Lalu klik Hitung NOI (simulasi): NOI Rp 1,3 M dari pendapatan operasional Rp 2,7 M dikurangi beban operasional Rp 1,4 M.',
      ['FR-O07', 'FR-O18'], 'esthink-x-bld-energy',
      'Pesan sewa: Rp 125.000 per m² dengan leased occupancy 80,2% (14.280 / 17.800 m²; total 18.400 dikurangi NLA kosong dikecualikan 600 m²). Pesan NOI: Rp 1,3 M = pendapatan operasional Rp 2,7 M - beban operasional Rp 1,4 M, definisi NOI tanpa bunga & penyusutan.',
      [
        { instruction: 'Isi Pendapatan sewa 1785000000, NLA tersewa 14280, Total NLA 18400, NLA kosong dikecualikan 600 di kartu Hitung sewa per m² dan leased occupancy (FR-O07), lalu klik Hitung sewa per m² (simulasi). Pesan harus menyebut Rp 125.000 dan 80,2%.', target: '[data-en-rent-apply]', event: 'gap-o-rent-shown' },
        { instruction: 'Klik Hitung NOI (simulasi) di kartu Bukti collection & NOI. Pesan harus menyebut NOI (simulasi), pendapatan operasional, dan definisi NOI tanpa bunga & penyusutan.', target: '[data-en-noi-apply]', event: 'gap-o-noi-shown' }
      ]),
    ch('gap-o-opex', 'Tampilkan bukti OPEX per pengunjung',
      'Klik Tampilkan bukti OPEX (simulasi). Terukur: pesan menyebut OPEX per pengunjung, sumber Sistem akuntansi (simulasi), dan periode Des 2026.',
      ['FR-O08'], 'esthink-x-bld-energy',
      'Pesan: OPEX per pengunjung dari sumber Sistem akuntansi (simulasi) periode Des 2026 dengan 186.400 pengunjung.',
      [
        { instruction: 'Klik Tampilkan bukti OPEX (simulasi) di kartu Bukti OPEX per pengunjung. Pesan harus menyebut sumber dan periode Des 2026.', target: '[data-en-opex-apply]', event: 'gap-o-opex-shown' }
      ]),
    ch('gap-o-foot', 'Terapkan footfall Atrium 18420',
      'Pilih area Atrium dan isi footfall 18420 lalu terapkan sebagai indikator aktivitas, bukan atribusi penjualan. Terukur: pesan menyebut 18.420 pengunjung.',
      ['FR-O09'], 'esthink-x-bld-live',
      'Pesan: Footfall Atrium: 18.420 pengunjung hari ini, indikator aktivitas zona bukan atribusi penjualan tenant.',
      [
        { instruction: 'Pilih Area Atrium, isi Footfall 18420 di kartu Uji footfall per area, lalu klik Terapkan footfall (simulasi). Pesan harus menyebut 18.420.', target: '[data-ob-foot-apply]', event: 'gap-o-foot-applied' }
      ]),
    ch('gap-o-rule', 'Simpan rule HVAC mati bila sepi 18%',
      'Isi nama rule HVAC mati bila sepi, threshold 18, mulai 10:00, selesai 22:00, durasi 20, lalu simpan. Terukur: pesan menyimpan menampilkan nama, 18%, 10:00-22:00, min 20 menit.',
      ['FR-O10'], 'esthink-x-bld-live',
      'Pesan Rule tersimpan menampilkan threshold 18%, 10:00-22:00, dan min 20 menit; tersimpan per tenant/pengguna bila sesi punya identitas.',
      [
        { instruction: 'Isi Nama rule HVAC mati bila sepi, Threshold 18, Mulai 10:00, Selesai 22:00, Durasi minimum 20 di kartu Simpan rule library, lalu klik Simpan rule (simulasi).', target: '[data-ob-rule-save]', event: 'gap-o-rule-saved' }
      ]),
    ch('gap-o-ieq', 'Terapkan ambang IEQ CO2 1000 suhu 26',
      'Isi ambang CO2 1000 ppm dan suhu maks 26 lalu terapkan dengan acuan ASHRAE 62.1 [Rekomendasi AI]. Terukur: pesan menyebut jumlah zona di luar ambang.',
      ['FR-O11'], 'esthink-x-bld-live',
      'Pesan: Ambang IEQ diterapkan, CO2 ≤ 1000 ppm, suhu ≤ 26°C, dengan hitungan Zona di luar ambang.',
      [
        { instruction: 'Isi Ambang CO2 1000 dan Ambang suhu maks 26 di kartu Uji ambang IEQ, lalu klik Terapkan ambang IEQ (simulasi).', target: '[data-ob-ieq-apply]', event: 'gap-o-ieq-applied' }
      ]),
    ch('gap-o-staff', 'Simpan sinyal staf Lt.1 Security 86',
      'Pilih zona Lt.1 — Lobby & Retail, fungsi Security, jumlah 86, lalu simpan sebagai sinyal penempatan agregat. Terukur: pesan menyebut Security Lt.1 dengan 86 orang.',
      ['FR-O12'], 'esthink-x-bld-live',
      'Pesan: Sinyal staf tersimpan, Security Lt.1 — Lobby & Retail = 86 orang agregat, bukan penilaian individu.',
      [
        { instruction: 'Pilih Zona Lt.1 — Lobby & Retail, Fungsi Security, isi Jumlah staf agregat 86 di kartu Simpan sinyal staf agregat, lalu klik Simpan sinyal staf (simulasi).', target: '[data-ob-staff-apply]', event: 'gap-o-staff-saved' }
      ]),
    ch('gap-o-chiller', 'Uji CH-01 terhadap baseline 0,60 kW/RT',
      'Kosongkan kW/RT uji agar CH-01 memakai 412 kW dan 560 RT, isi baseline 0,60, lalu uji. Terukur: efisiensi 0,74 kW/RT melebihi baseline 0,60 sehingga alert memburuk tampil [Rekomendasi AI].',
      ['FR-O13'], 'esthink-x-bld-energy',
      'Pesan: CH-01: 0,74 kW/RT vs baseline 0.6 — alert: efisiensi memburuk melewati ambang (simulasi).',
      [
        { instruction: 'Pilih Chiller CH-01, isi Baseline kW/RT 0,60, kosongkan kW uji dan RT uji di kartu Uji chiller efficiency, lalu klik Uji efisiensi chiller (simulasi). Pesan harus menyebut alert.', target: '[data-en-chiller-apply]', event: 'gap-o-chiller-alert' }
      ]),
    ch('gap-o-bench', 'Bandingkan cohort Retail dengan kualitas data',
      'Pilih cohort Retail lalu bandingkan. Terukur: pesan menampilkan EUI per zona Retail beserta persentase kualitas data.',
      ['FR-O15'], 'esthink-x-bld-energy',
      'Pesan diawali Cohort Retail dan menyebut EUI kWh/m² serta kualitas persen per zona Retail.',
      [
        { instruction: 'Pilih Cohort Retail di kartu Benchmark setara, lalu klik Bandingkan cohort (simulasi). Pesan harus menyebut kualitas persen.', target: '[data-en-bench-apply]', event: 'gap-o-bench-shown' }
      ]),
    ch('gap-o-cap', 'Terapkan kapasitas B1 400 atrium 900',
      'Isi kapasitas B1 400 slot dan atrium 900 orang lalu terapkan untuk utilisasi puncak. Terukur: pesan menyebut B1 400 dengan 79,5% terisi dari 318 kendaraan.',
      ['FR-O14'], 'esthink-x-bld-live',
      'Pesan: Kapasitas diterapkan, B1 400 slot (79,5% terisi), atrium 900 orang.',
      [
        { instruction: 'Isi Kapasitas Basement B1 400 dan Kapasitas atrium 900 di kartu Konfigurasi kapasitas parkir & atrium, lalu klik Terapkan kapasitas (simulasi).', target: '[data-ob-cap-apply]', event: 'gap-o-cap-applied' }
      ]),
    ch('gap-o-coll', 'Rekonsiliasi collection dan aging >90 hari',
      'Klik Rekonsiliasi collection (simulasi). Terukur: collection rate 88,0% dan aging PT Gadget Prima >90 hari Rp 58 jt; tenant hanya entitas komersial.',
      ['FR-O17'], 'esthink-x-bld-energy',
      'Pesan menyebut Collection rate dan aging tunggakan termasuk PT Gadget Prima >90 hari Rp 58 jt.',
      [
        { instruction: 'Klik Rekonsiliasi collection (simulasi) di kartu Bukti collection & NOI. Pesan harus menyebut Collection rate dan PT Gadget Prima.', target: '[data-en-coll-apply]', event: 'gap-o-coll-shown' }
      ])
  );
})();
