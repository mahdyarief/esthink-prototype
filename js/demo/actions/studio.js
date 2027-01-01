// Autoplay actions for Analytics Studio / Reports chapters from J3.cjs,
// B.cjs and I.cjs (11 chapters). Positive path only, synthetic inputs.
// Each read() checks the real visible DOM (or the playback download
// preview for download steps) and returns a concise Indonesian string.
(function () {
  'use strict';
  var txt = function (sel) {
    var el = document.querySelector(sel);
    return el ? (el.textContent || '').trim().replace(/\s+/g, ' ') : '';
  };
  var bodyTxt = function () {
    var el = document.querySelector('[data-outlet]');
    return el ? (el.textContent || '').replace(/\s+/g, ' ') : '';
  };
  var pageHas = function (needle) { return bodyTxt().indexOf(needle) >= 0; };
  // Returns the element text when every needle is present, else falsy.
  var ok = function (sel, needles) {
    var t = txt(sel);
    if (!t) return '';
    for (var i = 0; i < needles.length; i++) if (t.indexOf(needles[i]) < 0) return '';
    return t.slice(0, 220);
  };
  var preview = function (needle, label) {
    var p = (window.ETDemo && typeof window.ETDemo.preview === 'string') ? window.ETDemo.preview : '';
    return p.toLowerCase().indexOf(needle.toLowerCase()) >= 0 ? label + ': ' + p : '';
  };
  // Click a checkbox only when it is not already in the wanted state.
  var ensureChecked = async function (a, sel, want) {
    var el = document.querySelector(sel);
    if (el && !!el.checked !== want) await a.click(sel);
  };
  // Panel simulasi di Report Builder tertutup saat halaman dibuka.
  var openSim = async function (a) {
    await a.wait('[data-bi-demo-toggle]');
    if (!document.querySelector('[data-bi-demo-sim][open]')) await a.click('[data-bi-demo-toggle]');
  };
  var step = function (expect, act, read) { return { expect: expect, act: act, read: read }; };
  var metricCardByLabel = function (label) {
    var cards = document.querySelectorAll('tbody[data-bi-metric-id]');
    for (var i = 0; i < cards.length; i++) {
      var b = cards[i].querySelector('b');
      if (b && (b.textContent || '').trim() === label) return cards[i];
    }
    return null;
  };
  var metricStatusByLabel = function (label) {
    var card = metricCardByLabel(label);
    var el = card && card.querySelector('[data-bi-metric-status]');
    return el ? el.getAttribute('data-status') || '' : '';
  };
  var metricStatusById = function (id) {
    var el = document.querySelector('[data-bi-metric-status="' + id + '"]');
    return el ? el.getAttribute('data-status') || '' : '';
  };

  // Teks angka pada satu langkah kanvas, misalnya "350 baris".
  var nodeTxt = function (sel) { return txt('[data-bi-node]' + sel + ' small'); };
  // Pesan hasil di Data Preparation, bila memuat semua potongan yang diminta.
  var noticeHas = function (needles) { return ok('[data-bi-prep-notice]', needles); };
  // Nama pipeline terpilih membedakan alur ini dari pipeline bawaan yang juga Terbit versi 1.
  var published = function (layer) {
    return function () {
      var t = txt('[data-bi-prep-version]');
      var sel = document.querySelector('[data-bi-prep-pipe]'), name = sel && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '';
      return /^Terbit · versi 1 /.test(t) && name.indexOf(layer) >= 0 ? t : '';
    };
  };
  var litNodes = function () {
    return Array.from(document.querySelectorAll('[data-bi-lineage-node]')).filter(function (n) { return n.style.opacity === '1'; })
      .map(function (n) { return (n.textContent || '').trim().replace(/\s+/g, ' '); });
  };
  var REVENUE = 'Rp168,7 jt';
  var cardRevenue = function () {
    var cards = Array.from(document.querySelectorAll('[data-bi-card]'));
    var hit = cards.map(function (c) { return (c.textContent || '').replace(/\s+/g, ' '); }).find(function (t) { return t.indexOf('Pendapatan cabang') >= 0; }) || '';
    var m = /Rp\s?[\d.,]+\s?jt/.exec(hit);
    return m && m[0].replace(/\s+/g, ' ') === REVENUE ? m[0] : '';
  };
  var dashRevenue = '';

  Object.assign(window.ETActions || (window.ETActions = {}), {
    // ---- J3: studio-prep ----
    'studio-prep': [
      step('Hasil validasi lokal: 2 baris valid dari berkas contoh',
        async function (a) {
          var csv = 'outlet_id,tanggal,kategori,jumlah\nO-KGF,2026-11-01,Elektronik,12\nO-KMG,2026-11-01,F&B,30\n';
          await a.file('[data-bi-prep-upload]', new File([csv], 'contoh-studio.csv', { type: 'text/csv' }));
        },
        function () {
          return document.querySelector('[data-bi-prep-commit]') && pageHas('2 baris valid')
            ? 'Hasil validasi lokal: 2 baris valid.'
            : '';
        }),
      step('Dataset tercatat: 2 baris dicatat ke registri dataset lokal',
        async function (a) { await a.click('[data-bi-prep-commit]'); },
        function () {
          return pageHas('2 baris dicatat ke registri dataset lokal')
            ? 'Dataset tercatat: 2 baris dicatat ke registri dataset lokal (simulasi).'
            : '';
        }),
      window.ETNarrow
        ? step('Uji coba menampilkan jumlah baris tanpa mengubah tabel tujuan',
          async function (a) { await a.click('[data-bi-prep-test]'); },
          function () { return noticeHas(['Tabel tujuan tidak diubah', 'baris dibaca', 'baris keluar']); })
        : step('Satu langkah Filter baris baru muncul di alur dan terpilih',
          async function (a) {
            await a.click('[popovertarget="bi-prep-add"]');
            await a.click('[data-bi-prep-addstep="filter"]');
          },
          function () {
            var t = nodeTxt('[data-kind="filter"][aria-pressed="true"]');
            return t ? 'Langkah Filter baris muncul di alur dengan keterangan: ' + t + '.' : '';
          }),
    ],

    // ---- studio-cabang-mart ----
    'studio-cabang-mart': [
      step('Alur tiga cabang muncul dan langkah Tujuan menampilkan 350 baris',
        async function (a) {
          await a.wait('[data-bi-prep-pipe]');
          if (document.querySelector('[data-bi-flow-narrow]')) throw new Error('Menyusun alur memerlukan layar minimal 1024 px. Buka bab ini di layar yang lebih lebar.');
          await a.click('[popovertarget="bi-prep-new"]');
          await a.click('[data-bi-prep-from="cabang-ods"]');
        },
        function () {
          var t = nodeTxt('[data-kind="target"]'), n = document.querySelectorAll('[data-bi-node][data-kind="source"]').length;
          return n === 3 && t === '350 baris' ? n + ' sumber cabang, Tujuan: ' + t + '.' : '';
        }),
      step('Uji coba: 376 baris dibaca, 350 baris keluar, tabel tujuan tidak diubah',
        async function (a) {
          await a.click('[data-bi-node][data-kind="dedup"]');
          await a.click('[data-bi-prep-test]');
        },
        function () {
          var d = nodeTxt('[data-kind="dedup"][aria-pressed="true"]');
          var t = noticeHas(['Tabel tujuan tidak diubah', '376 baris dibaca', '350 baris keluar']);
          return d === '15 dibuang' && t ? 'Hapus duplikat: ' + d + '. ' + t : '';
        }),
      step('Alur cabang terbit sebagai versi 1',
        async function (a) { await a.click('[data-bi-prep-publish]'); }, published('ODS')),
      step('350 baris ditulis ke DB Analitik',
        async function (a) { await a.click('[data-bi-prep-run]'); },
        function () { return noticeHas(['350 baris keluaran', 'DB Analitik']); }),
      step('Alur ringkasan muncul dan langkah Tujuan menampilkan 150 baris',
        async function (a) {
          await a.click('[popovertarget="bi-prep-new"]');
          await a.click('[data-bi-prep-from="ods-sales"]');
        },
        function () {
          var s = nodeTxt('[data-kind="source"]'), t = nodeTxt('[data-kind="target"]');
          return s === '350 baris' && t === '150 baris' ? 'Sumber: ' + s + ', Tujuan: ' + t + '.' : '';
        }),
      step('Alur ringkasan terbit sebagai versi 1',
        async function (a) { await a.click('[data-bi-prep-publish]'); }, published('Mart')),
      step('150 baris menjadi model ODS ke Mart Sales',
        async function (a) { await a.click('[data-bi-prep-run]'); },
        function () { return noticeHas(['150 baris keluaran', 'model "ODS ke Mart Sales"']); }),
      step('Kartu Pendapatan cabang menampilkan ' + REVENUE + ' dan draf tersimpan',
        async function (a) {
          await a.click('[data-bi-step="esthink-bi-builder"]');
          var ds = await a.wait('[data-bi-dataset]');
          var opt = Array.from(ds.options).find(function (o) { return o.textContent.indexOf('ODS ke Mart Sales') >= 0; });
          if (!opt) throw new Error('Model ODS ke Mart Sales tidak ada di pilihan model.');
          await a.select('[data-bi-dataset]', opt.value);
          await a.fill('[data-bi-name]', 'Sales Cabang');
          var metric = Array.from((await a.wait('[data-bi-first="metric"]')).options).find(function (o) { return o.textContent.trim().indexOf('Pendapatan cabang') === 0; });
          if (!metric) throw new Error('Metrik Pendapatan cabang tidak ada di model.');
          await a.select('[data-bi-first="metric"]', metric.value);
          await a.click('[data-bi-create]');
          await a.click('[data-bi-type="kpi"]');
          await a.click('[data-bi-save-draft]');
        },
        function () {
          var v = cardRevenue();
          return v ? 'Kartu Pendapatan cabang: ' + v + '. Draf tersimpan.' : '';
        }),
      step('Dashboard menampilkan ' + REVENUE + ' dan jalurnya sampai DB Cabang 1, 2, dan 3',
        async function (a) {
          dashRevenue = '';
          await a.click('[data-bi-publish]');
          await a.click('[data-bi-pub-ok]');
          await a.wait('[data-bi-origin]');
          dashRevenue = cardRevenue();
          await a.click('[data-bi-origin]');
          await a.wait('[data-bi-lineage-clear]');
          await a.click('[data-bi-lineage-export]');
        },
        function () {
          var lit = litNodes(), p = preview('lineage.csv', 'Pratinjau unduhan lineage');
          var branches = lit.filter(function (t) { return /^DB Cabang [123]$/.test(t); });
          return dashRevenue && branches.length === 3 && p ? 'Dashboard: ' + dashRevenue + '. Asal angka: ' + branches.join(', ') + '. ' + p : '';
        }),
    ],

    // ---- J3: studio-metric ----
    'studio-metric': [
      step('Metrik Pendapatan per Pengunjung Uji tersimpan sebagai Draft',
        async function (a) {
          await a.select('[data-bi-metric-model]', 'ds-kinerja');
          await a.click('[data-bi-metric-new]');
          await a.select('[data-bi-metric-field="a"]', 'pendapatan');
          await a.select('[data-bi-metric-field="b"]', 'pengunjung');
          await a.fill('[data-bi-metric-field="label"]', 'Pendapatan per Pengunjung Uji');
          await a.click('[data-bi-metric-save]');
        },
        function () {
          return metricStatusByLabel('Pendapatan per Pengunjung Uji') === 'Draft' ? 'Metrik tersimpan: status Draft.' : '';
        }),
      step('Metrik diajukan; pembuat tidak melihat tombol Tandai Reviewed',
        async function (a) {
          if (!document.querySelector('[data-bi-metric-submit^="m-"]')) await a.click('[data-bi-metric-open^="m-"]');
          await a.click('[data-bi-metric-submit^="m-"]');
        },
        function () {
          var card = metricCardByLabel('Pendapatan per Pengunjung Uji');
          var badge = card && card.querySelector('[data-bi-metric-status]');
          var note = card && card.querySelector('[data-bi-metric-owner-note]');
          if (!badge || !badge.hasAttribute('data-submitted')) return '';
          if (card.querySelector('[data-bi-metric-review]')) return '';
          if (!note) return '';
          return 'Metrik menunggu tinjauan; Tandai Reviewed tidak tampil (' + (note.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100) + ').';
        }),
      step('Metrik contoh Konversi dikembalikan ke Draft lalu ditandai Reviewed',
        async function (a) {
          if (!document.querySelector('[data-bi-metric-todraft="konversi"]')) await a.click('[data-bi-metric-open="konversi"]');
          await a.click('[data-bi-metric-todraft="konversi"]');
          await a.click('[data-va3-confirm-ok]');
          await a.click('[data-bi-metric-review="konversi"]');
        },
        function () {
          return metricStatusById('konversi') === 'Reviewed' ? 'Metrik contoh Konversi berstatus Reviewed.' : '';
        }),
      step('Metrik contoh Konversi disertifikasi oleh akun yang berhak',
        async function (a) {
          if (!document.querySelector('[data-bi-metric-certify="konversi"]')) await a.click('[data-bi-metric-open="konversi"]');
          await a.click('[data-bi-metric-certify="konversi"]');
        },
        function () {
          var card = document.querySelector('[data-bi-metric-status="konversi"]');
          var box = card && card.closest('[data-bi-metric-id]');
          var t = box ? (box.textContent || '').replace(/\s+/g, ' ') : '';
          return metricStatusById('konversi') === 'Certified' && t.indexOf('Dapat dipakai di rule/alert') >= 0
            ? 'Metrik contoh Konversi: status Certified.'
            : '';
        }),
    ],

    // ---- J3: studio-pipeline-lineage ----
    'studio-pipeline-lineage': [
      step('Detail kegagalan pipeline Absensi staf (HRIS) tampil dengan error koneksi',
        async function (a) { await a.click('[data-bi-mon-detail="3"]'); },
        function () {
          return document.querySelector('[data-bi-mon-retry="3"]') && pageHas('Koneksi PostgreSQL HRIS timeout')
            ? 'Detail kegagalan tampil: Koneksi PostgreSQL HRIS timeout.'
            : '';
        }),
      step('Coba ulang selesai: status pipeline menjadi Sukses dan tombol coba ulang hilang',
        async function (a) { await a.click('[data-bi-mon-retry="3"]'); },
        function () {
          if (document.querySelector('[data-bi-mon-retry="3"]')) return '';
          var cards = document.querySelectorAll('.card');
          for (var i = 0; i < cards.length; i++) {
            var t = (cards[i].textContent || '').replace(/\s+/g, ' ');
            if (t.indexOf('Absensi staf (HRIS)') >= 0 && t.indexOf('Sukses') >= 0) return 'Coba ulang selesai: Absensi staf (HRIS) berstatus Sukses.';
          }
          return '';
        }),
      null,
      step('Jalur lineage simpul Pendapatan tersorot: kontrol Hapus sorotan tampil',
        async function (a) { await a.click('[data-bi-lineage-node="m:pendapatan"]'); },
        function () { return ok('[data-bi-lineage-clear]', ['Hapus sorotan']); }),
      step('Ekspor lineage menghasilkan berkas lineage.csv (terpratinjau playback)',
        async function (a) { await a.click('[data-bi-lineage-export]'); },
        function () { return preview('lineage.csv', 'Pratinjau unduhan lineage'); }),
    ],

    // ---- J3: studio-share-schedule ----
    'studio-share-schedule': [
      step('Pengaturan berbagi diterapkan ke draf lokal',
        async function (a) { await openSim(a); await a.click('[data-bi-share-apply]'); },
        function () { return ok('[data-bi-share-msg]', ['diterapkan']); }),
      null,
      step('Jadwal dashboard mingguan Senin 08:00 tersimpan untuk satu penerima',
        async function (a) {
          await a.click('[data-bi-open-dash="dash-kinerja"]');
          await a.click('[data-bi-sched-open]');
          await a.select('[data-bi-sched-field="freq"]', 'Mingguan');
          await a.select('[data-bi-sched-field="day"]', 'Senin');
          await a.fill('[data-bi-sched-field="time"]', '08:00');
          await a.fill('[data-bi-sched-email]', 'ops@kri.test');
          await a.click('[data-bi-sched-add]');
          await a.click('[data-bi-sched-save]');
        },
        function () {
          var t = (document.body.innerText || '').replace(/\s+/g, ' ');
          return t.indexOf('Dijadwalkan mingguan 08:00 ke 1 penerima') >= 0
            ? 'Jadwal dashboard tersimpan: mingguan Senin 08:00 untuk 1 penerima.'
            : '';
        }),
      null,
      step('Salinan dashboard dibuat dan menjadi draf yang sedang diedit',
        async function (a) { await openSim(a); await a.click('[data-bi-clone-dash]'); },
        function () {
          return bodyTxt().indexOf('Anda sedang mengedit salinan') >= 0
            ? 'Salinan dibuat: Anda mengedit salinan, dashboard asal tetap utuh.'
            : '';
        }),
    ],

    // ---- J3: studio-reports-schedule ----
    'studio-reports-schedule': [
      step('Jadwal laporan mingguan 09:45 ditambahkan (lokal saja)',
        async function (a) {
          await a.select('[data-testid="rp-f-report"]', 'weekly');
          await a.select('[data-testid="rp-f-freq"]', 'Mingguan');
          await a.fill('[data-testid="rp-f-time"]', '09:45');
          await a.select('[data-testid="rp-f-tz"]', 'WIB (UTC+7)');
          await a.select('[data-testid="rp-f-role"]', 'Eksekutif');
          await a.click('[data-testid="rp-schedule-form"] button[type="submit"]');
        },
        function () {
          var st = txt('[data-testid="rp-schedule-status"]');
          var rows = document.querySelectorAll('[data-testid="rp-schedule-row"]');
          var baru = '';
          for (var i = 0; i < rows.length; i++) {
            var t = (rows[i].textContent || '').replace(/\s+/g, ' ');
            if (t.indexOf('Weekly Performance Report') >= 0 && t.indexOf('09:45') >= 0) baru = t;
          }
          return st.indexOf('ditambahkan') >= 0 && baru ? 'Jadwal ditambahkan: ' + baru.slice(0, 180) : '';
        }),
      step('Jadwal local-1 berubah menjadi Jeda',
        async function (a) { await a.click('[data-testid="rp-schedule-row"][data-id="local-1"] [data-action="rp-pause"]'); },
        function () {
          var row = document.querySelector('[data-testid="rp-schedule-row"][data-id="local-1"]');
          var t = row ? (row.textContent || '').replace(/\s+/g, ' ') : '';
          return t.indexOf('Jeda') >= 0 && !!document.querySelector('[data-testid="rp-schedule-row"][data-id="local-1"] [data-action="rp-resume"]')
            ? 'Jadwal Daily Operations Report dijeda: status Jeda.'
            : '';
        }),
      step('Jadwal local-1 kembali Aktif',
        async function (a) { await a.click('[data-testid="rp-schedule-row"][data-id="local-1"] [data-action="rp-resume"]'); },
        function () {
          var row = document.querySelector('[data-testid="rp-schedule-row"][data-id="local-1"]');
          var t = row ? (row.textContent || '').replace(/\s+/g, ' ') : '';
          return t.indexOf('Aktif') >= 0 && !!document.querySelector('[data-testid="rp-schedule-row"][data-id="local-1"] [data-action="rp-pause"]')
            ? 'Jadwal Daily Operations Report dilanjutkan: status Aktif.'
            : '';
        }),
    ],

    // ---- B: gap-b-connect ----
    'gap-b-connect': [
      step('Polling gateway OPC-UA read-only: 1 perangkat dan 1.284 sampel contoh terbaca',
        async function (a) {
          await a.select('[data-gapb-gw-proto]', 'OPC-UA');
          await a.click('[data-gapb-gw-poll]');
        },
        function () {
          var t = ok('[data-gapb-gw-out]', ['1 perangkat OPC-UA', '1.284 sampel contoh']);
          var rows = txt('[data-gapb-gw-rows]');
          return t && rows.indexOf('PLC Lini 1') >= 0 && rows.indexOf('Read-only') >= 0 ? t : '';
        }),
      step('Tulis ke PLC ditolak 403: gateway read-only',
        async function (a) { await a.click('[data-gapb-gw-write]'); },
        function () { return ok('[data-gapb-gw-write-out]', ['Ditolak', '403', 'read-only']); }),
      step('Adapter HRIS selesai: 5 terpetakan, 2 perlu percobaan ulang, 2 duplikat dibuang',
        async function (a) {
          await a.select('[data-gapb-ad-sys]', 'HRIS');
          await a.click('[data-gapb-ad-run]');
        },
        function () {
          return ok('[data-gapb-ad-out]', ['5 terpetakan ke agregat roster & biaya per unit', '2 event perlu percobaan ulang', '2 event duplikat dibuang']);
        }),
    ],

    // ---- B: gap-b-widgets ----
    'gap-b-widgets': [
      step('Visual kpi ditambahkan: ditambahkan sesi ini: 1 dari Metric Engine',
        async function (a) { await openSim(a); await a.click('[data-gapb-add="kpi"]'); },
        function () { return ok('[data-gapb-out]', ['Visual kpi ditambahkan', 'Metric Engine', 'ditambahkan sesi ini: 1']); }),
      step('Lima visual lagi ditambahkan sampai ditambahkan sesi ini: 6',
        async function (a) {
          await openSim(a);
          await a.click('[data-gapb-add="line"]');
          await a.click('[data-gapb-add="bar"]');
          await a.click('[data-gapb-add="stacked"]');
          await a.click('[data-gapb-add="table"]');
          await a.click('[data-gapb-add="heatmap"]');
          if (txt('[data-gapb-out]').indexOf('ditambahkan sesi ini: 6') < 0) await a.click('[data-gapb-add="gauge"]');
        },
        function () { return ok('[data-gapb-out]', ['ditambahkan sesi ini: 6', 'Metric Engine']); }),
    ],

    // ---- B: gap-b-edge ----
    'gap-b-edge': [
      step('Edge dashboard builder: 2 dari 4 baris terfilter, rasio 72,7%, 0 byte egress',
        async function (a) { await openSim(a); await a.click('[data-gapb-edge="builder"]'); },
        function () {
          return ok('[data-gapb-edge-out]', ['2 dari 4 baris terfilter', 'A=1200, C=2000', 'total terfilter 3200 dari total 4400', 'rasio 72,7%', '0 byte egress']);
        }),
      step('Edge metric builder: 3 dari 4 baris terfilter, rasio 90,9%, 0 byte egress',
        async function (a) { await openSim(a); await a.click('[data-gapb-edge="metric"]'); },
        function () {
          return ok('[data-gapb-edge-out]', ['3 dari 4 baris terfilter', 'A=1200, B=800, C=2000', 'total terfilter 4000 dari total 4400', 'rasio 90,9%', '0 byte egress']);
        }),
      step('Edge data preparation: 2 dari 4 baris terfilter, rasio 27,3%, 0 byte egress',
        async function (a) { await openSim(a); await a.click('[data-gapb-edge="prep"]'); },
        function () {
          return ok('[data-gapb-edge-out]', ['2 dari 4 baris terfilter', 'B=800, D=400', 'total terfilter 1200 dari total 4400', 'rasio 27,3%', '0 byte egress']);
        }),
    ],

    // ---- I: gap-i14-chat ----
    'gap-i14-chat': [
      step('AI Chat terverifikasi: total pengunjung 7.044 dengan sitasi Daily Operations Report',
        async function (a) {
          await a.fill('[data-testid="rp-chat-q"]', 'Berapa total pengunjung?');
          await a.click('[data-testid="rp-chat-ask"]');
        },
        function () {
          var t = txt('[data-testid="rp-chat-answer"]');
          var cit = txt('[data-testid="rp-chat-citation"]');
          return /terverifikasi/.test(t) && /7\.044|7044/.test(t) && /Daily Operations Report/.test(t) && /Sumber: Vision \+ POS/.test(cit)
            ? 'Jawaban terverifikasi: ' + t.slice(0, 160)
            : '';
        }),
    ],

    // ---- I: gap-i-s12-explore ----
    'gap-i-s12-explore': [
      step('Explore Region/Pendapatan satu outlet: 1 baris dan berkas explore.csv terpratinjau',
        async function (a) {
          await a.select('[data-bi-explore-row]', 'region');
          await a.select('[data-bi-explore-measure]', 'pendapatan');
          await a.select('[data-bi-explore-site]', 'Kelapa Gading Flagship');
          await a.click('[data-bi-explore-export]');
        },
        function () {
          var countLine = txt('[data-testid="bi-explore-count"]');
          var p = preview('explore.csv', 'Pratinjau unduhan explore');
          return /^1 baris/.test(countLine) && p
            ? 'Explore satu baris (' + countLine + '); ' + p
            : '';
        }),
    ],

    // ---- I: gap-i-s13-sql-sim ----
    'gap-i-s13-sql-sim': [
      step('SELECT dijalankan: 100 baris pengunjung per outlet per tanggal',
        async function (a) {
          await a.click('[data-q-new]');
          await a.click('[data-q-tab="sql"]');
          await a.click('[data-q-run]');
        },
        function () {
          return ok('[data-q-preview][data-state="ready"]', ['simulasi atas data contoh', 'Pengunjung', 'Kelapa Gading Flagship'])
            && ok('[data-q-preview] [role="status"]', ['100 baris']);
        }),
      step('DELETE ditolak: hanya SELECT yang diizinkan, tanpa baris hasil',
        async function (a) {
          await a.fill('[data-q-sql]', 'DELETE FROM kunjungan_zona_harian');
          await a.click('[data-q-run]');
        },
        function () {
          return document.querySelector('[data-q-preview] table') ? '' : ok('[data-q-preview][data-state="error"] [role="alert"]', ['DELETE', 'hanya SELECT']);
        }),
    ],
  });
})();
