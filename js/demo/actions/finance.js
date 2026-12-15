// Autoplay actions for Finance-adjacent chapters: exactly the chapters in
// remaining-fr O.cjs and Q.cjs (FR-P chapters are owned by D). Positive path only, synthetic inputs.
// Each read() checks the real visible DOM and returns a concise
// Indonesian observed string.
(function () {
  'use strict';
  var txt = function (sel) {
    var el = document.querySelector(sel);
    return el ? (el.textContent || '').trim() : '';
  };
  var has = function (sel) { return !!document.querySelector(sel); };
  // Returns the element text when every needle is present, else falsy.
  var ok = function (sel, needles) {
    var t = txt(sel);
    if (!t) return '';
    for (var i = 0; i < needles.length; i++) if (t.indexOf(needles[i]) < 0) return '';
    return t.slice(0, 220);
  };
  var step = function (expect, act, read) { return { expect: expect, act: act, read: read }; };

  Object.assign(window.ETActions || (window.ETActions = {}), {
    // ---- FR-O (Building) ----
    'gap-o-bms': [
      step('Meter BACnet/IP ter-mapping ke Lt.5 — Kantor dengan kWh (read-only)',
        async function (a) {
          await a.select('[data-ob-bms-proto]', 'BACnet/IP');
          await a.select('[data-ob-bms-zone]', 'Lt.5 — Kantor');
          await a.click('[data-ob-bms-apply]');
        },
        function () { return ok('[data-ob-bms-msg]', ['ter-mapping ke Lt.5', 'kWh']); }),
      step('Status Lt.5 — Kantor terbaca (read-only, simulasi)',
        async function (a) { await a.click('[data-ob-bms-read]'); },
        function () { var t = txt('[data-ob-bms-msg]'); return t.indexOf('Status terbaca (read-only): Lt.5') === 0 ? t.slice(0, 220) : ''; }),
    ],

    'gap-o-agg': [
      step('Parameter turnstile tersimpan dengan neto 220 orang',
        async function (a) {
          await a.change('[data-ob-agg-in]', '1200');
          await a.change('[data-ob-agg-out]', '980');
          await a.click('[data-ob-agg-apply]');
        },
        function () { return ok('[data-ob-agg-msg]', ['Parameter tersimpan', 'neto 220']); }),
      step('Ringkasan agregat: total masuk 1200 dan okupansi neto 220 orang',
        async function (a) { await a.click('[data-ob-agg-read]'); },
        function () { return ok('[data-ob-agg-msg]', ['total masuk 1200', 'neto 220']); }),
    ],

    'gap-o-lease': [step('Atribut leasing U-101, 120 m², PT Contoh, akhir 2027-12-31 tersimpan',
      async function (a) {
        await a.change('[data-en-lease-unit]', 'U-101');
        await a.change('[data-en-lease-nla]', '120');
        await a.change('[data-en-lease-rate]', '150000');
        await a.change('[data-en-lease-tenant]', 'PT Contoh');
        await a.change('[data-en-lease-end]', '2027-12-31');
        await a.click('[data-en-lease-apply]');
      },
      function () { return ok('[data-en-lease-msg]', ['Atribut leasing tersimpan', 'U-101', 'PT Contoh', '2027-12-31']); })],

    'gap-o-waste': [step('Alert 30 menit pemborosan energi dengan estimasi kWh terbuang tampil',
      async function (a) {
        await a.change('[data-ob-waste-dur]', '30');
        await a.click('[data-ob-waste-run]');
      },
      function () { var t = txt('[data-ob-waste-msg]'); return t.indexOf('Alert 30 menit') === 0 && t.indexOf('kWh terbuang') >= 0 ? t.slice(0, 220) : ''; })],

    'gap-o-rent': [
      step('Sewa Rp 125.000 per m² dengan leased occupancy 80,2% tampil',
        async function (a) {
          await a.change('[data-en-rent-rev]', '1785000000');
          await a.change('[data-en-rent-leased]', '14280');
          await a.change('[data-en-rent-total]', '18400');
          await a.change('[data-en-rent-excluded]', '600');
          await a.click('[data-en-rent-apply]');
        },
        function () { return ok('[data-en-rent-msg]', ['Sewa per m²', 'Rp 125.000', '80,2%']); }),
      step('NOI (simulasi) tampil: pendapatan operasional dikurangi beban operasional, tanpa bunga & penyusutan',
        async function (a) { await a.click('[data-en-noi-apply]'); },
        function () { return ok('[data-en-noi-msg]', ['NOI (simulasi)', 'pendapatan operasional', 'NOI tanpa bunga']); }),
    ],

    'gap-o-opex': [step('OPEX per pengunjung dari Sistem akuntansi periode Des 2026 tampil',
      async function (a) { await a.click('[data-en-opex-apply]'); },
      function () { return ok('[data-en-opex-msg]', ['OPEX per pengunjung', 'Sistem akuntansi', 'Des 2026']); })],

    'gap-o-foot': [step('Footfall Atrium 18.420 pengunjung diterapkan, bukan atribusi penjualan',
      async function (a) {
        await a.select('[data-ob-foot-area]', 'Atrium');
        await a.change('[data-ob-foot-n]', '18420');
        await a.click('[data-ob-foot-apply]');
      },
      function () { return ok('[data-ob-foot-msg]', ['18.420', 'bukan atribusi penjualan']); })],

    'gap-o-rule': [step('Rule HVAC mati bila sepi tersimpan: 18%, 10:00-22:00, min 20 menit',
      async function (a) {
        await a.change('[data-ob-rule-name]', 'HVAC mati bila sepi');
        await a.change('[data-ob-rule-thr]', '18');
        await a.change('[data-ob-rule-start]', '10:00');
        await a.change('[data-ob-rule-end]', '22:00');
        await a.change('[data-ob-rule-dur]', '20');
        await a.click('[data-ob-rule-save]');
      },
      function () { return ok('[data-ob-rule-msg]', ['Rule tersimpan', '18%', '10:00-22:00', 'min 20 menit']); })],

    'gap-o-ieq': [step('Ambang IEQ CO2 1000 ppm dan suhu 26°C diterapkan dengan jumlah zona di luar ambang',
      async function (a) {
        await a.change('[data-ob-ieq-co2]', '1000');
        await a.change('[data-ob-ieq-temp]', '26');
        await a.click('[data-ob-ieq-apply]');
      },
      function () { return ok('[data-ob-ieq-msg]', ['Ambang IEQ diterapkan', 'Zona di luar ambang']); })],

    'gap-o-staff': [step('Sinyal staf Security Lt.1 — Lobby & Retail = 86 orang agregat tersimpan',
      async function (a) {
        await a.select('[data-ob-staff-zone]', 'Lt.1 — Lobby & Retail');
        await a.select('[data-ob-staff-func]', 'Security');
        await a.change('[data-ob-staff-n]', '86');
        await a.click('[data-ob-staff-apply]');
      },
      function () { return ok('[data-ob-staff-msg]', ['Sinyal staf tersimpan', '86 orang']); })],

    'gap-o-chiller': [step('CH-01: 0,74 kW/RT vs baseline 0,60 — alert efisiensi memburuk tampil',
      async function (a) {
        await a.select('[data-en-chiller-id]', 'CH-01');
        await a.change('[data-en-chiller-base]', '0.60');
        await a.change('[data-en-chiller-kw]', '');
        await a.change('[data-en-chiller-rt]', '');
        await a.click('[data-en-chiller-apply]');
      },
      function () { return ok('[data-en-chiller-msg]', ['CH-01: 0,74 kW/RT', 'alert: efisiensi memburuk']); })],

    'gap-o-bench': [step('Cohort Retail tampil dengan EUI dan kualitas data per zona',
      async function (a) {
        await a.select('[data-en-bench-cohort]', 'Retail');
        await a.click('[data-en-bench-apply]');
      },
      function () { var t = txt('[data-en-bench-msg]'); return t.indexOf('Cohort Retail') === 0 && t.indexOf('kualitas') >= 0 ? t.slice(0, 220) : ''; })],

    'gap-o-cap': [step('Kapasitas diterapkan: B1 400 slot dan atrium 900 orang',
      async function (a) {
        await a.change('[data-ob-park-b1]', '400');
        await a.change('[data-ob-atrium-form]', '900');
        await a.click('[data-ob-cap-apply]');
      },
      function () { return ok('[data-ob-cap-msg]', ['Kapasitas diterapkan', 'B1 400 slot', 'atrium 900 orang']); })],

    'gap-o-coll': [step('Collection rate dan aging PT Gadget Prima >90 hari tampil',
      async function (a) { await a.click('[data-en-coll-apply]'); },
      function () { return ok('[data-en-coll-msg]', ['Collection rate', 'PT Gadget Prima']); })],

    // ---- FR-Q (Financial health) ----
    'gap-q-erp-readonly': [
      step('Tie-out 100% dengan selisih Rp 0 per akun tampil (read-only)',
        async function (a) {
          await a.select('[data-gapq-conn-source]', 'erp');
          await a.click('[data-gapq-conn-btn]');
        },
        function () { return ok('[data-gapq-conn-result]', ['100%', 'Selisih Rp 0', 'AR aging total']); }),
      step('Uji read-only: 0 operasi tulis tersedia dan mode konektor tetap read-only',
        async function (a) { await a.click('[data-gapq-ro-btn]'); },
        function () { return ok('[data-gapq-ro-result]', ['0 operasi tulis', 'read-only']); }),
    ],

    'gap-q-coa-mapping': [
      step('Versi mapping aktif pada 2026-11-01 tampil dengan exception saat ini: 2',
        async function (a) {
          await a.change('[data-gapq-map-date]', '2026-11-01');
          await a.click('[data-gapq-map-date-btn]');
        },
        function () { return ok('[data-gapq-map-result]', ['Versi aktif', 'exception saat ini: 2']); }),
      step('Mapping 6-9100 dan 7-1000 tersimpan; status 100% terpetakan',
        async function (a) {
          await a.select('[data-gapq-map-assign="6-9100"]', 'Beban Operasional Lain');
          await a.select('[data-gapq-map-assign="7-1000"]', 'Pendapatan Lain-lain');
          await a.click('[data-gapq-map-save]');
        },
        function () { return ok('[data-gapq-map-status]', ['100% terpetakan']); }),
    ],

    'gap-q-health-score': [
      step('Skor kesehatan terhitung dengan total bobot tepat 100% dan band Sehat/Waspada/Kritis',
        async function (a) {
          await a.change('[data-gapq-w="0"]', '30');
          await a.click('[data-gapq-health-recalc]');
        },
        function () {
          var t = txt('[data-gapq-health-total]');
          var card = txt('[data-gapq-health-score]');
          return t.indexOf('100%') >= 0 && /(Sehat|Waspada|Kritis)/.test(card) ? ('Total bobot 100%; skor: ' + card.slice(0, 120)) : '';
        }),
      step('Bobot disetujui (simulasi CFO klien) dengan total 100% tercatat lokal',
        async function (a) { await a.click('[data-gapq-health-approve]'); },
        function () { return ok('[data-gapq-health-approved]', ['disetujui (simulasi CFO klien)', '100%']); }),
    ],

    'gap-q-fin-ratios': [
      step('Delapan rasio November 2026 tampil: GPM 40,0% dan DER 1,32x vs lalu dan target',
        async function (a) {
          await a.select('[data-gapq-period]', 'nov');
          await a.click('[data-gapq-ratio-btn]');
        },
        function () {
          var gpm = txt('[data-gapq-ratio="Gross profit margin"]');
          var der = txt('[data-gapq-ratio="Debt to equity"]');
          var rows = document.querySelectorAll('[data-gapq-ratio]').length;
          return rows === 8 && gpm.indexOf('40,0%') >= 0 && gpm.indexOf('vs lalu') >= 0 && gpm.indexOf('Target') >= 0 && der.indexOf('1,32x') >= 0
            ? '8 rasio tampil; ' + gpm.slice(0, 160) : '';
        }),
      step('Formula dan sumber akun Gross profit margin tampil',
        async function (a) {
          await a.select('[data-gapq-kpi]', 'Gross profit margin');
          await a.click('[data-gapq-kpi-btn]');
        },
        function () { return ok('[data-gapq-dict-result]', ['Gross profit margin', 'Formula:', 'Sumber akun:']); }),
    ],

    'gap-q-proyeksi-3bulan': [
      step('Proyeksi 3 bulan Des 2026–Feb 2027 berlabel Proyeksi, bukan LLM, lengkap dengan DSO',
        async function (a) {
          await a.select('[data-gapq-proj-model]', 'ts');
          await a.click('[data-gapq-proj-btn]');
        },
        function () {
          var t = txt('[data-gapq-proj-result]');
          var rows = document.querySelectorAll('[data-gapq-proj-row]').length;
          return rows === 3 && t.indexOf('Proyeksi') >= 0 && t.indexOf('tidak dihasilkan oleh LLM') >= 0 && t.indexOf('DSO') >= 0
            ? '3 baris proyeksi; ' + t.slice(0, 160) : '';
        }),
      step('Detail backtest DSO: MAPE 6,2% pada rentang keyakinan 80%',
        async function (a) {
          await a.select('[data-gapq-proj-metric]', 'DSO');
          await a.click('[data-gapq-proj-detail-btn]');
        },
        function () { return ok('[data-gapq-proj-detail-msg]', ['DSO', 'MAPE 6,2%', 'rentang keyakinan 80%']); }),
    ],

    'gap-q-ai-finance': [
      step('Jawaban GPM = 40,0% bersitasi Laporan laba rugi tampil',
        async function (a) {
          await a.fill('[data-gapq-ai-q]', 'Mengapa GPM berubah vs Oktober?');
          await a.click('[data-gapq-ai-send]');
        },
        function () { return ok('[data-gapq-ai-result]', ['GPM = 40,0%', 'Laporan laba rugi']); }),
      step('Jawaban DER = 1,32x bersitasi Neraca 30 Nov 2026 tampil',
        async function (a) {
          await a.fill('[data-gapq-ai-q]', 'Bagaimana Debt to Equity menurut neraca?');
          await a.click('[data-gapq-ai-send]');
        },
        function () { return ok('[data-gapq-ai-result]', ['DER = 1,32x', 'Neraca 30 Nov 2026']); }),
    ],

    'gap-q-rbac-finance': [
      step('Rincian akun tersamar untuk peran saat ini dan akses diaudit lokal (fail-closed)',
        async function (a) { await a.click('[data-gapq-rbac-btn]'); },
        function () {
          var t = ok('[data-gapq-rbac-result]', ['tersamar']);
          var log = txt('[data-gapq-access-log]');
          return t && log.indexOf('Rincian akun ditolak') >= 0 ? (t + ' ' + log.slice(0, 120)) : '';
        }),
      step('Agregat site sendiri Mall Kelapa Gading tampil dengan margin langsung',
        async function (a) {
          await a.select('[data-gapq-site]', 'Mall Kelapa Gading');
          await a.click('[data-gapq-site-btn]');
        },
        function () { return ok('[data-gapq-site-result]', ['Mall Kelapa Gading', 'margin langsung']); }),
    ],

    'gap-q-metric-dictionary': [step('Versi kamus naik ke v4 dan audit log memuat Uji kamus Q — simulasi lokal',
      async function (a) {
        await a.fill('[data-gapq-dict-note]', 'Uji kamus Q — simulasi lokal');
        await a.click('[data-gapq-dict-btn]');
      },
      function () {
        var v = txt('[data-gapq-dict-version]');
        var log = txt('[data-gapq-dict-audit]');
        return v.indexOf('v4') >= 0 && log.indexOf('Uji kamus Q') >= 0 ? ('Versi ' + v + '; audit: ' + log.slice(0, 120)) : '';
      })],
  });
})();
