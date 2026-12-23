// ESTHINK fase 2 — Auto Play actions for platform chapters.
// Chapters: J5 (xplat-*) + P (gap-p*, Edge/LDAP) per D assignment.
// Side-effect module: Object.assign(window.ETActions ||= {}, {...}).
// One recipe per chapter step; read() checks real visible DOM only.
// Scope rule (D2): never search document.body (the demo guide lives there).
// All reads use [data-outlet] (the page <main>), except the connector drawer
// body and sim output, scoped to 'dialog[open] ...' (js/ui/overlay.js drawer;
// esthink-connectors.js attaches click handler on connDetailHandle.el, reads
// [data-conn-sim-out] there). Guide text lives outside both scopes.
// Note: gap-p chapters are also registered by actions/finance.js (concurrent
// worker). These registrations are identical in behavior; if finance.js is
// loaded after this file it wins. Keep both in sync or remove one copy.
(function () {
  'use strict';
  function outlet() { return document.querySelector('[data-outlet]'); }
  function text(sel) {
    var o = outlet(); if (!o) return '';
    var el = o.querySelector(sel);
    return el ? (el.textContent || '').trim().replace(/\s+/g, ' ') : '';
  }
  function outletText() {
    var o = outlet();
    return o ? (o.textContent || '').replace(/\s+/g, ' ') : '';
  }
  function drawerText() {
    var d = document.querySelector('dialog[open] [data-va3-body]');
    return d ? (d.textContent || '').replace(/\s+/g, ' ') : '';
  }
  function simOutText() {
    var d = document.querySelector('dialog[open] [data-conn-sim-out]');
    return d ? (d.textContent || '').trim().replace(/\s+/g, ' ') : '';
  }
  function rowText(name) {
    var o = outlet(); if (!o) return '';
    var rows = o.querySelectorAll('tr');
    for (var i = 0; i < rows.length; i++) {
      var t = (rows[i].textContent || '').replace(/\s+/g, ' ');
      if (t.indexOf(name) >= 0) return t.trim();
    }
    return '';
  }
  function liveText() { return text('[data-dp-preview-live]'); }
  // Returns the outlet element text when every needle is present, else falsy.
  function ok(sel, needles) {
    var t = text(sel.split(' ')[0]);
    if (!t) return '';
    for (var i = 0; i < needles.length; i++) if (t.indexOf(needles[i]) < 0) return '';
    return t.slice(0, 220);
  }
  function okOutlet(needles) {
    var t = outletText();
    for (var i = 0; i < needles.length; i++) if (t.indexOf(needles[i]) < 0) return '';
    return t.slice(0, 220);
  }
  function preview(needle, label) {
    var p = (window.ETDemo && typeof window.ETDemo.preview === 'string') ? window.ETDemo.preview : '';
    return p.toLowerCase().indexOf(needle.toLowerCase()) >= 0 ? label + ': ' + p : '';
  }
  // Click a checkbox only when it is not already in the wanted state.
  async function ensureChecked(a, sel, want) {
    var o = outlet(); if (!o) return;
    var el = o.querySelector(sel);
    if (el && !!el.checked !== want) await a.click(sel);
  }
  function step(expect, act, read) { return { expect: expect, act: act, read: read }; }

  Object.assign(window.ETActions || (window.ETActions = {}), {
    // ---------------- J5: platform ----------------
    'xplat-domainpack': [
      step('Tab Pratinjau Modul tampil dengan modul Healthcare dan kuota 3 dari 3.',
        async function (a) { await a.click('[data-va3-tab="preview"]'); },
        function () {
          var o = outlet(); if (!o) return '';
          var mod = o.querySelector('[data-dp-preview-module="healthcare"]');
          var sec = outletText();
          return mod && /3 dari 3/.test(sec) ? 'Pratinjau modul tampil: Healthcare terdaftar dengan kuota 3 dari 3.' : '';
        }),
      step('Modul Healthcare terpilih dengan label Intelligence › Healthcare — RS/Klinik dan format RS Tipe A.',
        async function (a) { await a.click('[data-dp-preview-module="healthcare"]'); },
        function () {
          var o = outlet(); if (!o) return '';
          var sel = o.querySelector('[data-dp-preview-format]');
          var radio = o.querySelector('[data-dp-preview-module="healthcare"]');
          var sec = outletText();
          return radio && radio.checked && sel && (sel.value === 'rs_a' || /RS Tipe A/.test(sel.textContent || ''))
            && /Intelligence › Healthcare — RS\/Klinik/.test(sec)
            ? 'Healthcare terpilih: label Intelligence › Healthcare — RS/Klinik dan format RS Tipe A tampil.'
            : '';
        }),
      step('Penambahan rs/klinik tanpa add-on ditolak: pesan Ditolak kuota tampil dan jumlah tetap 3.',
        async function (a) {
          await a.fill('[data-dp-preview-sitename]', 'Outlet Tambahan');
          await a.click('[data-dp-preview-addsite]');
        },
        function () {
          var t = liveText();
          return /Ditolak: kuota 3/.test(t) && /sudah penuh/.test(t) ? 'Ditolak kuota: ' + t : '';
        }),
      step('Pilihan Dengan add-on (simulasi) terpilih.',
        async function (a) { await a.click('[data-dp-preview-addon="yes"]'); },
        function () {
          var o = outlet(); if (!o) return '';
          var r = o.querySelector('[data-dp-preview-addon="yes"]');
          return r && r.checked ? 'Add-on simulasi terpilih untuk satu rs/klinik tambahan.' : '';
        }),
      step('Tambahan diterima memakai add-on: pesan Diterima (simulasi) tampil, terpakai 4, add-on habis.',
        async function (a) { await a.click('[data-dp-preview-addsite]'); },
        function () {
          var t = liveText();
          return /Diterima \(simulasi\)/.test(t) && /Terpakai 4/.test(t) && /add-on kini habis/.test(t)
            ? 'Diterima dengan add-on: ' + t : '';
        })
    ],
    'xplat-connectors': [
      step('Registry tersaring ke satu konektor SIMRS — Rekam Medis & Kunjungan (HL7 FHIR R4, read-only).',
        async function (a) { await a.fill('[data-reg-q]', 'SIMRS'); },
        function () {
          var o = outlet(); if (!o) return '';
          var details = o.querySelectorAll('[data-conn-detail="simrs"]');
          var sec = outletText();
          return details.length === 1 && /SIMRS — Rekam Medis/.test(sec)
            ? 'Registry tersaring: hanya SIMRS — Rekam Medis & Kunjungan (HL7 FHIR R4, read-only) yang tampil.'
            : '';
        }),
      step('Panel detail SIMRS read-only tampil dengan pemilik Tim Integrasi Kesehatan, mapping Loket Pendaftaran, dan rekonsiliasi 99,0%.',
        async function (a) { await a.click('[data-conn-detail="simrs"]'); },
        function () {
          // Retry button lives in the drawer dialog, outside [data-outlet].
          if (!document.querySelector('dialog[open] [data-conn-sim-retry="simrs"]')) return '';
          var d = drawerText();
          return /Tim Integrasi Kesehatan/.test(d) && /RS Contoh — Jakarta/.test(d) && /Loket Pendaftaran/.test(d)
            && /1\.271/.test(d) && /99,0%/.test(d)
            ? 'Detail SIMRS tampil read-only: RS Contoh — Jakarta, Loket Pendaftaran, rekonsiliasi 1.271 dari 1.284 kunjungan (99,0%).'
            : '';
        }),
      step('Hasil simulasi retry menyebut backoff otomatis dan duplikat tetap dibuang.',
        async function (a) { await a.click('[data-conn-sim-retry="simrs"]'); },
        function () {
          var d = simOutText();
          return /Simulasi retry:/.test(d) && /backoff otomatis/.test(d) && /Duplikat setelah retry tetap dibuang/.test(d)
            ? 'Retry simulasi tampil di panel detail: backoff otomatis, duplikat tetap dibuang.'
            : '';
        }),
      step('Hasil simulasi dedup menyebut 42 event duplikat diperiksa/dibuang dan rekonsiliasi tidak berubah.',
        async function (a) { await a.click('[data-conn-sim-dedup="simrs"]'); },
        function () {
          var d = simOutText();
          return /Simulasi dedup:/.test(d) && /42 event duplikat/.test(d) && /tidak berubah/.test(d)
            ? 'Dedup simulasi tampil di panel detail: 42 event duplikat diperiksa/dibuang, rekonsiliasi tidak berubah.'
            : '';
        })
    ],
    'xplat-sales-margin': [
      step('Tampilan F&B: KPI Bill-to-Visitor Ratio, tabel Order Mode tampil, dan Bistro Senopati margin N/A.',
        async function (a) { await a.click('[data-action="intel-domain"][data-id="fnb"]'); },
        function () {
          var sec = outletText();
          var row = rowText('Bistro Senopati');
          return /Bill-to-Visitor Ratio/.test(sec) && /Order Mode/.test(sec) && /HPP tidak tersedia/.test(row)
            ? 'F&B tampil: Bill-to-Visitor Ratio dan Order Mode; Bistro Senopati ' + row
            : '';
        }),
      step('Tampilan Retail: Grand Indonesia Supermarket bertuliskan HPP tidak tersedia dan N/A; kolom SDM agregat per jam tampil.',
        async function (a) { await a.click('[data-action="intel-domain"][data-id="retail"]'); },
        function () {
          var row = rowText('Grand Indonesia Supermarket');
          var sec = outletText();
          return /HPP tidak tersedia/.test(row) && /N\/A/.test(row) && /SDM agregat \/ jam/.test(sec)
            ? 'Retail tampil: Grand Indonesia Supermarket ' + row
            : '';
        })
    ],

    // ---------------- P: gap-p (Edge/LDAP) ----------------
    // Positive path only (D2). Invalid-first checks from P.cjs are QA-only;
    // do not repeat a rejected submit here (contract: positive path only).
    'gap-p01-mode': [step('Mode Edge tercatat untuk organisasi KRI (simulasi)',
      async function (a) {
        await a.fill('[data-gp-org]', 'KRI');
        await a.click('[data-action="gp-mode-edge"]');
        await a.click('[data-action="gp-mode-save"]');
      },
      function () { return ok('[data-testid="gp-mode-result"]', ['Mode tercatat', 'KRI']); })],

    'gap-p02-parity': [step('Paritas contoh: 3 kunci dibandingkan dengan perbedaan terdokumentasi',
      async function (a) {
        await a.select('[data-gp-parity]', 'ada-pengecualian');
        await a.fill('[data-gp-parity-note]', 'FR-X belum di Edge');
        await a.click('[data-action="gp-parity-save"]');
      },
      function () { return ok('[data-testid="gp-parity-result"]', ['3 kunci dibandingkan', 'perbedaan']); })],

    'gap-p03-egress': [step('Capture egress simulasi segmen-lokal selesai dengan 0 byte operasional keluar',
      async function (a) {
        await a.select('[data-gp-egress-seg]', 'segmen-lokal');
        await a.click('[data-action="gp-egress-run"]');
      },
      function () { return ok('[data-testid="gp-egress-result"]', ['0 byte']); })],

    'gap-p11-crypto': [step('Verifikasi simulasi lulus: AES-256 dan TLS 1.3, cipher lemah nonaktif',
      async function (a) {
        await ensureChecked(a, '[data-gp-weak]', false);
        await a.click('[data-action="gp-crypto-scan"]');
      },
      function () { return ok('[data-testid="gp-crypto-result"]', ['AES-256']); })],

    'gap-p12-audit': [
      step('Rantai hash audit valid terverifikasi (simulasi)',
        async function (a) { await a.click('[data-action="gp-audit-verify"]'); },
        function () { return ok('[data-testid="gp-audit-result"]', ['Rantai hash valid']); }),
      step('CSV audit diekspor oleh Auditor; berkas audit terpratinjau tanpa unduhan nyata',
        async function (a) {
          await a.select('[data-gp-audit-role]', 'Auditor');
          await a.click('[data-action="gp-audit-export"]');
        },
        function () { return preview('audit', 'Pratinjau unduhan audit'); })
    ],

    'gap-p13-backup': [
      step('RPO=4 jam dan RTO=2 jam tercatat (simulasi)',
        async function (a) {
          await a.fill('[data-gp-rpo]', '4');
          await a.fill('[data-gp-rto]', '2');
          await a.click('[data-action="gp-rpo-save"]');
        },
        function () { return ok('[data-testid="gp-rpo-result"]', ['RPO=4']); }),
      step('Pemulihan backup selesai dalam simulasi lokal',
        async function (a) { await a.click('[data-action="edge-backup-restore"]'); },
        function () { return okOutlet(['Pemulihan selesai dalam simulasi']); })
    ],

    'gap-p14-health': [step('Pemeriksaan kesehatan ambang 85 menampilkan metrik di atas ambang',
      async function (a) {
        await a.fill('[data-gp-health-thr]', '85');
        await a.click('[data-action="gp-health-check"]');
      },
      function () { return ok('[data-testid="gp-health-result"]', ['metrik di atas ambang']); })],

    'gap-p15-retention': [step('Deletion job retensi 365 hari menghitung 3 dari 5 record contoh',
      async function (a) {
        await a.select('[data-gp-ret-domain]', 'Kunjungan pasien');
        await a.fill('[data-gp-ret-days]', '365');
        await a.click('[data-action="gp-ret-run"]');
      },
      function () { return ok('[data-testid="gp-ret-result"]', ['3 dari 5 record contoh']); })],

    'gap-p04-06-chat': [step('Jawaban AI Chat simulasi unit milik sendiri: Rp 4,2 M untuk RS Arunika Pusat',
      async function (a) {
        await a.select('[data-gp-chat-scope]', 'milik');
        await a.fill('[data-gp-chat-q]', 'Berapa pendapatan unit saya?');
        await a.click('[data-action="gp-chat-ask"]');
      },
      function () { return ok('[data-testid="gp-chat-answer"]', ['Rp 4,2 M', 'RS Arunika Pusat']); })],

    'gap-p07-narrative': [
      step('Draf narasi tersimpan berstatus Draf',
        async function (a) {
          await a.fill('[data-gp-narrative]', 'Pendapatan contoh naik.');
          await a.click('[data-action="gp-narr-draft"]');
        },
        function () { return ok('[data-testid="gp-narr-result"]', ['Draf']); }),
      step('Narasi disetujui role berwenang untuk laporan resmi (simulasi)',
        async function (a) { await a.click('[data-action="gp-narr-approve"]'); },
        function () { return ok('[data-testid="gp-narr-result"]', ['Disetujui']); })
    ],

    'gap-p10-ldap': [
      step('Turunan role GG-Direksi tampil pada tinjauan LDAP (simulasi)',
        async function (a) {
          await a.select('[data-gp-review-group]', 'GG-Direksi');
          await a.fill('[data-gp-inactive-min]', '5');
          await a.click('[data-action="gp-ldap-review"]');
        },
        function () { return ok('[data-testid="gp-ldap-lifecycle-result"]', ['Turunan role', 'GG-Direksi']); }),
      step('Sinkronisasi simulasi LDAP selesai dan hasilnya tampil',
        async function (a) { await a.click('[data-action="gp-ldap-sync"]'); },
        function () { return ok('[data-testid="gp-ldap-sync-result"]', ['Sinkronisasi simulasi']); }),
      step('Pengguna dinonaktifkan (simulasi) dan pemeriksaan ulang menunjukkan nonaktif',
        async function (a) {
          await a.click('[data-action="gp-ldap-deactivate"]');
          await a.click('[data-action="gp-ldap-recheck"]');
        },
        function () { return ok('[data-testid="gp-ldap-lifecycle-result"]', ['nonaktif']); })
    ],

    'gap-p16-diagnostic': [step('Diagnostic bundle ter-scrub diekspor sesudah tinjauan; berkas diagnostic terpratinjau',
      async function (a) {
        await ensureChecked(a, '[data-gp-diag-review]', true);
        await a.click('[data-action="gp-diag-export"]');
      },
      function () {
        var p = preview('diagnostic', 'Pratinjau unduhan diagnostic');
        if (p) return p;
        return ok('[data-testid="gp-diag-result"]', ['Bundle ter-scrub diekspor']);
      })]
  });
})();
