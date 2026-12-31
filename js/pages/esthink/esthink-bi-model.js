// esthink-bi-model.js — ESTHINK Analytics Studio "Model Data" (navId esthink-bi-model).
// Replaces HEAD src/screens/esthink/BiModel.jsx (default export) + CalcModal from it.
// Uses lib/biStudio.js via App.lib; shared visuals/store helpers in bi-studio.js.
App.page('esthink-bi-model', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js'), P = await App.lib('lib/biPipeline.js');
  var SH = window.__biStudio;
  if (!SH.guardPage(el, 'model.edit', B)) return;
  var canEditModel = function () { return !!SH.can('model.edit'); };
  var currentEmail = SH.currentEmail;
  var isModelOwner = function (ds) {
    var me = currentEmail();
    if (!me || !ds) return false;
    var oe = String(ds.ownerEmail || '').trim().toLowerCase();
    return !oe || oe === me;
  };

  var studio = SH.createStudio(B, function () { render(); });
  var openParam = (ctx.params && ctx.params.open) ? String(ctx.params.open) : '';
  var _st0 = studio.get();
  var _list0 = _st0.datasets || [];
  var dsId = openParam || (_list0[0] && _list0[0].id);
  var disposed = false;
  var detailOpen = false;
  var SUBTITLE = 'Periksa arti setiap kolom sebelum dipakai di laporan: mana yang dihitung, mana yang jadi pengelompok, dan siapa yang boleh melihatnya.';
  var AGGS = [['sum', 'Dijumlahkan'], ['avg', 'Dirata-rata'], ['max', 'Nilai terbesar'], ['min', 'Nilai terkecil'], ['count', 'Dihitung barisnya']];
  function syncUrl() { history.replaceState(null, '', '#/esthink-bi-model?open=' + encodeURIComponent(dsId)); }

  function accessOf(st, id) {
    if (typeof B.modelAccess === 'function') {
      try { return B.modelAccess(st, id); } catch (e) { /* abaikan */ }
    }
    return (st.datasets || []).some(function (d) { return d && String(d.id) === String(id); }) ? 'ok' : 'missing';
  }
  function renderModelAccess(access) {
    var revoked = access === 'revoked';
    el.innerHTML = String(ui.esthinkPage({
      title: 'Model Data',
      domain: 'Analytics Studio',
      subtitle: SUBTITLE,
      body: h`<div data-bi-model-access="${revoked ? 'revoked' : 'missing'}">${ui.emptyState({
        icon: revoked ? 'ShieldOff' : 'FileSearch',
        title: revoked ? 'Akses ke model dicabut' : 'Model tidak ditemukan',
        hint: revoked
          ? 'Akses ke model ini dicabut. Model tidak dapat dibuka sampai pemiliknya membagikan dashboard yang memakai model ini lagi.'
          : 'Model yang diminta tidak ditemukan atau sudah tidak tersedia. Buka Model Data tanpa parameter untuk melihat model yang tersedia.',
        action: h`<a href="#/esthink-bi-dash" class="btn-sm" data-bi-go-dashboard>${App.icon('LayoutDashboard', 11)} Ke Dashboard</a>`
      })}</div>`
    }));
  }
  function dsOf(st) { return (st.datasets || []).find(function (d) { return d.id === dsId; }) || st.datasets[0]; }

  function render() {
    if (disposed) return;
    var st = studio.get();
    if (openParam && String(dsId) === openParam) {
      var access = accessOf(st, openParam);
      if (access !== 'ok') { renderModelAccess(access); return; }
    }
    var ds = (st.datasets || []).find(function (d) { return d.id === dsId; });
    if (!ds && !(openParam && String(dsId) === openParam)) ds = dsOf(st);
    if (!ds) { el.innerHTML = String(ui.emptyState({ icon: 'Layers', title: 'Belum ada model data', hint: 'Jalankan pipeline di Data Prep, atau simpan Question sebagai Model.' })); return; }
    dsId = ds.id;
    var changes = B.modelDraftCount(ds), mayEdit = canEditModel() && isModelOwner(ds);
    // Halaman menampilkan model seperti setelah draf diterbitkan.
    st = B.applyModelDraft(st, dsId);
    ds = dsOf(st);
    var measureDefs = st.measures, calcDefs = st.calcs;
    var F = B.fieldsOf(ds, measureDefs, calcDefs);
    var rg = ds.range || B.DEFAULT_RANGE;
    var rgLabel = B.reportTime({ dataset: ds.id }, st) === 'fixed' ? 'Seluruh data · ' + B.periodLabel(ds.inputRange) : B.periodLabel(rg);
    var retail = ds.id === 'ds-kinerja';
    var isQuestion = ds.origin === 'question';
    var question = isQuestion ? (st.questions || []).find(function (x) { return x.id === ds.questionId; }) : null;
    var source = (st.sources || []).find(function (x) { return x.id === (ds.sourceId || (question && question.sourceId)); }) || null;
    var fresh = isQuestion && typeof B.freshness === 'function' ? B.freshness(ds, st) : null;
    var usedDashboards = (st.dashboards || []).filter(function (d) { return d.dataset === ds.id; });
    var siteDimDef = (B.BI_DIMS || []).find(function (d) { return d.id === ds.siteDim; });
    var siteLabel = siteDimDef ? siteDimDef.label : 'Site';
    // siteMapped kosong berarti terpetakan lewat siteDim (sama dengan lib); hanya false yang belum dipetakan.
    var unmapped = ds.siteMapped === false;
    function total(id) { var r = B.runQuery({ measures: [id], from: rg.from, to: rg.to, measureDefs: measureDefs, calcDefs: calcDefs }); return r.rows[0] ? r.rows[0][id] : undefined; }
    function srcName(id) { var s = (st.sources || []).find(function (x) { return x.id === id; }); return s ? s.name : (ds.location && ds.location.connId === id ? ds.location.connName : id); }

    // ── tables in model ──
    var tableCards = ds.tables.map(function (t) {
      var tb = B.BI_TABLES[t];
      var colChips = tb.columns.map(function (c) { return h`<span style="display:inline-flex;align-items:center;gap:4px;max-width:100%;overflow-wrap:anywhere;font-size:10.5px;line-height:1.5;background:var(--bg-overlay);padding:2px 6px;border-radius:4px">${App.icon(SH.KIND_ICON[c.type] || 'Type', 10)} ${c.name}</span>`; });
      return h`<div class="card px-[10px] py-[10px]" style="border-top:3px solid ${tb.kind === 'dimensi' ? '#10B981' : '#6366F1'}"><div style="display:flex;flex-direction:row;flex-wrap:wrap;justify-content:space-between;gap:6px"><b style="font-size:12.5px">${App.icon('Table2', 12)} ${tb.label}</b>${SH.pill(tb.kind, tb.kind === 'dimensi' ? 'ok' : 'info')}</div><div style="font-size:10.5px;color:var(--text-300);margin:4px 0 8px;line-height:1.5">${srcName(tb.source)} · ${tb.name} · ${tb.rows.length.toLocaleString('id-ID')} baris</div><div style="display:flex;flex-wrap:wrap;gap:6px">${colChips}</div></div>`;
    });
    var tablesCard = ui.sectionCard({
      title: 'Tabel dalam model',
      sub: ds.tables.length + ' tabel dari ' + new Set(ds.tables.map(function (t) { return B.BI_TABLES[t].source; })).size + ' sumber',
      style: 'gap:0;margin-bottom:10px',
      body: h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:10px">${tableCards}</div>`
    });

    // ── asal model ──
    var origin = SH.modelOrigin(ds);
    var pipe = ds.pipelineId ? P.pipelinesOf(st).find(function (p) { return p.id === ds.pipelineId; }) : null;
    var link = function (page, params, label) { return h`<a class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:0;color:var(--cyan)" data-bi-model-origin-link href="#/${page}${params ? '?' + new URLSearchParams(params).toString() : ''}">${label} ${App.icon('ArrowRight', 12)}</a>`; };
    var health = ds.health && ds.health.kind !== 'ok' ? ds.health : null;
    var from = origin === 'pipeline' ? {
      icon: 'Sliders', title: 'Pipeline ' + (pipe ? pipe.name : ds.name),
      note: [ds.refreshedAt && 'Terakhir dijalankan ' + ds.refreshedAt, pipe && pipe.schedule && 'Jadwal: ' + pipe.schedule].filter(Boolean).join(' · '),
      link: pipe && SH.can('prep.view') ? link('esthink-bi-prep', { pipe: pipe.id }, 'Buka di Data Prep') : ''
    } : origin === 'question' ? {
      icon: 'FileSearch', title: 'Question ' + (question ? question.name : ds.questionId || '—'),
      note: [fresh && fresh.text, 'Belum tersertifikasi'].filter(Boolean).join(' · '),
      link: question && SH.can('question.create') ? link('esthink-bi-question', { open: question.id }, 'Buka Question') : ''
    } : origin === 'upload' ? {
      icon: 'Upload', title: 'File ' + (ds.fileName || ds.name), note: 'Unggah ulang file bila isinya berubah.', link: ''
    } : {
      icon: 'Database', title: 'Contoh bawaan', note: 'Tersedia sejak awal, langsung dari sumber data tanpa lewat Data Prep.', link: ''
    };
    var sourceIds = pipe ? pipe.nodes.filter(function (n) { return n.kind === 'source'; }).map(function (n) { return n.config.connId; })
      : source ? [source.id] : ds.tables.map(function (t) { return B.BI_TABLES[t].source; });
    var sourceRows = Array.from(new Set(sourceIds.filter(Boolean))).map(function (id) {
      var s = (st.sources || []).find(function (x) { return x.id === id; });
      return h`<div><div style="font-size:12.5px;font-weight:600;overflow-wrap:anywhere">${srcName(id)}</div>${s && s.lastSync ? h`<div style="font-size:11px;color:var(--text-300)">Diperbarui ${s.lastSync}</div>` : ''}</div>`;
    });
    var rowTotal = ds.tables.reduce(function (n, t) { return n + B.BI_TABLES[t].rows.length; }, 0);
    var originCell = function (label, body) { return h`<div style="min-width:0"><div style="font-size:11px;color:var(--text-300);margin-bottom:4px">${label}</div>${body}</div>`; };
    var originCard = h`<section class="card" aria-label="Asal model" data-bi-model-origin="${origin}" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:14px 24px;padding:12px 14px;margin-bottom:10px">
      ${originCell('Asal model', h`<div style="display:flex;gap:6px;align-items:center;font-size:12.5px;font-weight:600;overflow-wrap:anywhere">${App.icon(from.icon, 13, { style: 'flex:none' })}<span>${from.title}</span></div><div style="font-size:11px;color:var(--text-300);line-height:1.5">${from.note}</div>${health ? h`<div style="font-size:11.5px;color:var(--warn);margin-top:2px">${P.healthText(health)}</div>` : ''}${from.link}`)}
      ${originCell('Sumber data', h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px 14px">${sourceRows.length ? sourceRows : '—'}</div>${SH.can('source.edit') ? link('esthink-sources', null, 'Buka Data Source') : ''}`)}
      ${originCell('Isi data', h`<div style="font-size:12.5px;font-weight:600">${ds.tables.length} tabel · ${rowTotal.toLocaleString('id-ID')} baris</div><div style="font-size:11px;color:var(--text-300);line-height:1.5">${ds.tables.map(function (t) { return B.BI_TABLES[t].label; }).join(', ')}</div>`)}
    </section>`;

    var freshCard = '';
    if (isQuestion) {
      var srcConnector = source ? String(source.connector || '').toLowerCase() : '';
      var scheduleOnly = B.isScheduleOnlyConnector ? B.isScheduleOnlyConnector(srcConnector) : B.isFileLikeConnector(srcConnector);
      var curMode = scheduleOnly || ds.mode === 'Terjadwal' ? 'Terjadwal' : 'Live';
      var modeOptions = scheduleOnly ? ['Terjadwal'] : ['Live', 'Terjadwal'];
      var cacheOpts = B.CACHE_OPTIONS;
      var curCache = [60, 300, 900].indexOf(Number(ds.cacheSec)) >= 0 ? Number(ds.cacheSec) : 60;
      var schedOpts = B.SYNC_OPTIONS;
      if (ds.schedule && schedOpts.indexOf(ds.schedule) < 0) schedOpts = schedOpts.concat([ds.schedule]);
      var curSched = ds.schedule || 'Setiap hari 02:00';
      var freshKind = fresh ? fresh.kind : 'ok';
      var freshTone = freshKind === 'ok' ? 'ok' : freshKind === 'failed' ? 'bad' : 'warn';
      var freshLabel = freshKind === 'ok' ? 'Data terkini' : freshKind === 'failed' ? 'Gagal memuat' : 'Data lama';
      var modeField = ui.field({ label: 'Mode data', span: 1, control: h`<select class="select" data-bi-model-mode>${modeOptions.map(function (m) { return h`<option value="${m}"${curMode === m ? ' selected' : ''}>${m}</option>`; })}</select>` });
      var cacheField = curMode === 'Live' ? ui.field({ label: 'Durasi cache', span: 1, control: h`<select class="select" data-bi-model-cache>${cacheOpts.map(function (p) { return h`<option value="${p[0]}"${curCache === p[0] ? ' selected' : ''}>${p[1]}</option>`; })}</select>` }) : '';
      var schedField = curMode === 'Terjadwal' ? ui.field({ label: 'Jadwal sinkron', span: 1, control: h`<select class="select" data-bi-model-schedule>${schedOpts.map(function (x) { return h`<option value="${x}"${curSched === x ? ' selected' : ''}>${x}</option>`; })}</select>` }) : '';
      freshCard = ui.sectionCard({
        title: 'Mode & kesegaran',
        sub: 'Mode data dan status kesegaran Model',
        style: 'gap:0;margin-bottom:10px',
        body: h`<div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px" role="status" aria-live="polite">${SH.pill(freshLabel, freshTone)}<span style="font-size:12.5px;color:var(--text-200)">${fresh ? fresh.text : ''}</span></div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0 12px">${modeField}${cacheField}${schedField}</div>
          ${ui.inlineNotice({ tone: 'info', body: 'Mode Live memakai cache, Terjadwal mengikuti jadwal sinkron.' })}
        </div>`
      });

    }

    // ── lokasi data hasil pipeline ──
    var locationCard = '';
    if (ds.location) {
      var cell = function (label, value) {
        return h`<div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:3px">${label}</div><div style="font-size:12.5px;color:var(--text-100);line-height:1.45;overflow-wrap:anywhere">${value || '—'}</div></div>`;
      };
      var shared = ds.sharedDims || [];
      var refs = [shared.indexOf('outlet') >= 0 && 'Outlet', shared.indexOf('tanggal') >= 0 && 'Tanggal'].filter(Boolean);
      locationCard = ui.sectionCard({
        title: 'Lokasi data',
        sub: 'Model ini diisi oleh pipeline di Data Prep',
        style: 'gap:0;margin-bottom:10px',
        body: h`<div data-bi-model-location style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px">
          ${cell('Database', ds.location.connName)}${cell('Skema', ds.location.schema)}${cell('Tabel', ds.location.table)}${cell('Butir data', ds.grain)}
          ${cell('Waktu data', (ds.health && ds.health.dataAt) || ds.refreshedAt)}${cell('Versi pipeline', ds.pipelineVersion ? 'v' + ds.pipelineVersion : '')}
          <div data-bi-model-refs>${cell('Tabel acuan bersama', refs.join(', ') || 'Tidak ada')}</div>
        </div>`
      });
    }

    // ── relations ──
    var relCard = '';
    if (ds.tables.length < 2) {
      relCard = '';
    } else if (!retail) {
      var relRows = ds.tables.map(function (t) {
        var shared = F.dims.filter(function (d) { return d.tables.indexOf(t) >= 0 && d.tables.filter(function (x) { return ds.tables.indexOf(x) >= 0; }).length > 1; });
        return h`<div style="display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px"><span class="card px-[10px] py-[6px]" style="flex:0 0 300px">${B.BI_TABLES[t].label}</span><span style="font-size:11px;color:var(--text-300)">${App.icon('Link2', 11)} ${shared.map(function (d) { return d.label; }).join(' · ') || 'berdiri sendiri'}</span></div>`;
      });
      relCard = ui.sectionCard({
        title: 'Relasi',
        sub: 'Tabel di model ini terhubung lewat dimensi bersama: ' + siteLabel + ' dan kalender.',
        style: 'gap:0;margin-bottom:10px',
        body: h`<div style="display:grid;gap:6px">${relRows}</div><div style="margin-top:10px">${ui.inlineNotice({ tone: 'info', body: 'Metrik dari dua tabel hanya bisa dipecah menurut dimensi yang dimiliki keduanya. Tabel bulanan hanya bisa dipecah per Bulan, bukan per Tanggal.' })}</div>`
      });
    } else {
      var relRows2 = (B.BI_RELATIONS || []).map(function (r) {
        return h`<div style="display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px"><span class="card px-[10px] py-[6px]" style="flex:1">${B.BI_TABLES[r.from].label}</span><span style="font-size:10.5px;color:var(--text-300);white-space:nowrap">${App.icon('Link2', 11)} ${r.key} · ${r.card}</span></div>`;
      });
      relCard = ui.sectionCard({
        title: 'Relasi',
        sub: 'Semua tabel fakta terhubung ke Master outlet lewat outlet_id, dan ke kalender lewat tanggal.',
        style: 'gap:0;margin-bottom:10px',
        body: h`<div class="et-stack" style="display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:center"><div style="display:grid;gap:6px">${relRows2}</div><div class="bi-relation-link" style="width:40px;border-top:2px dashed var(--border-base)"></div><div class="card px-[12px] py-[12px]" style="border-top:3px solid #10B981"><b style="font-size:12.5px">Master outlet</b><div style="font-size:11px;color:var(--text-300);margin-top:4px">Memberi dimensi Outlet, Region, dan Format ke semua tabel fakta. Tanggal diturunkan menjadi Bulan dan Hari otomatis.</div><div style="font-size:11px;color:var(--text-300);margin-top:6px">Target penjualan bersifat bulanan, jadi hanya bisa dipecah per Bulan, bukan per Tanggal.</div></div></div>`
      });
    }

    // ── arti kolom ──
    function sample(rows, c) {
      var seen = [];
      for (var i = 0; i < rows.length && seen.length < 2; i++) { var v = rows[i][c.name]; if (v != null && v !== '' && seen.indexOf(v) < 0) seen.push(v); }
      return seen.map(function (v) { return typeof v === 'number' ? v.toLocaleString('id-ID') : String(v); }).join(', ') || '—';
    }
    function statusBadge(m) {
      var s = B.measureStatus(st, m.id);
      return s === 'Certified' ? '' : h` <span class="badge badge-${s === 'Draft' ? 'warn' : 'info'}" data-bi-model-measure-status="${m.id}" data-status="${s}">${s}</span>`;
    }
    var suspects = [];
    function columnRows(t) {
      var tb = B.BI_TABLES[t], textNumbers = P.numericTextColumns(tb.columns, tb.rows);
      textNumbers.forEach(function (n) { suspects.push(n); });
      // Model dari Question memakai kolom pilihan Question, bukan seluruh kolom tabelnya.
      var cols = isQuestion && ds.columns ? ds.columns.map(function (own) {
        var m = F.measures.find(function (x) { return x.id === own.id; }), d = (B.BI_DIMS || []).find(function (x) { return x.id === own.id; });
        return { name: m ? m.col : d ? d.from : own.id, label: own.label, ms: m ? [m] : [], dims: m ? [] : [d || own], own: own };
      }) : tb.columns.map(function (c) {
        var ms = F.measures.filter(function (m) { return m.table === t && m.col === c.name; });
        var dims = F.dims.filter(function (d) { return d.from === c.name && (tb.kind === 'dimensi' || d.tables.indexOf(t) >= 0); });
        // Kolom outlet pada tabel fakta memakai pengelompok bersama dari Master outlet.
        if (!ms.length && !dims.length && c.name === 'outlet_id') dims = F.dims.filter(function (d) { return d.id === 'outlet'; });
        return { name: c.name, label: (ms[0] || dims[0] || c).label || c.name, ms: ms, dims: dims };
      });
      return cols.map(function (c) {
        var ms = c.ms, dims = c.dims, own = c.own, label = c.label;
        var name = own && mayEdit
          ? h`<input class="input" data-bi-model-edit="label" data-id="${own.id}" value="${own.label || ''}" aria-label="Nama tampilan ${c.name}" style="padding:5px 8px"><input class="input" data-bi-model-edit="desc" data-id="${own.id}" value="${own.desc || ''}" aria-label="Deskripsi ${c.name}" placeholder="Deskripsi (opsional)" style="padding:5px 8px;margin-top:4px">`
          : h`<b>${label}</b>${ms.map(statusBadge)}${own && own.desc ? h`<div style="font-size:11px;color:var(--text-300)">${own.desc}</div>` : ''}`;
        var warn = textNumbers.indexOf(c.name) >= 0;
        var role = ms.length ? 'Angka' : dims.length ? 'Pengelompok' : 'Tidak dipakai';
        var calc = !ms.length ? '—' : ms.map(function (m) {
          var cur = m.agg || 'sum';
          return mayEdit ? h`<select data-bi-model-edit="agg" data-id="${m.id}" aria-label="Cara hitung ${m.label}" class="select" style="padding:3px 28px 3px 8px;width:auto;min-width:150px">${AGGS.map(function (o) { return h`<option value="${o[0]}"${cur === o[0] ? ' selected' : ''}>${o[1]}</option>`; })}</select>`
            : (AGGS.find(function (o) { return o[0] === cur; }) || [])[1];
        });
        return h`<tr data-bi-model-col="${c.name}" data-role="${role}"><td>${name}${label !== c.name ? h`<div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${c.name}</div>` : ''}</td>
          <td style="font-size:12px;color:var(--text-300)">${own && isQuestion && dims.length ? B.distinctValues(own.id).slice(0, 2).map(function (v) { return B.dimLabel(own.id, v); }).join(', ') || '—' : sample(tb.rows, c)}</td>
          <td>${SH.pill(role, ms.length ? 'info' : dims.length ? 'ok' : 'neutral')}${warn ? h`<div style="font-size:11.5px;color:var(--warn);margin-top:4px">Isinya angka, terbaca teks</div>` : ''}</td>
          <td>${calc}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px">${ms.map(function (m) { return B.fmtValue(total(m.id), m.fmt); })}</td></tr>`;
      });
    }
    var tablesHtml = ds.tables.map(function (t) {
      return h`${ds.tables.length > 1 ? h`<div style="padding:12px 14px 4px;font-size:12.5px;font-weight:700">${B.BI_TABLES[t].label}</div>` : ''}<div style="overflow-x:auto"><table class="table dtable bi-model-table"><thead><tr><th>Kolom</th><th>Contoh isi</th><th>Dipakai sebagai</th><th>Cara hitung</th><th style="text-align:right">Total</th></tr></thead><tbody>${columnRows(t)}</tbody></table></div>`;
    });
    var columnsCard = ui.sectionCard({
      title: 'Arti kolom', sub: 'Angka dihitung di laporan. Pengelompok dipakai untuk memecah dan memfilter angka. Total: ' + rgLabel + '.',
      pad: false, style: 'gap:0;margin-bottom:10px', body: h`<div data-bi-model-columns>${tablesHtml}</div>`
    });
    var fixable = ds.pipelineId && SH.can('prep.edit') && P.pipelinesOf(studio.get()).some(function (p) { return p.id === ds.pipelineId; });
    var warnCard = !suspects.length ? '' : h`<div role="alert" data-bi-model-text-number style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px;padding:10px 12px;font-size:12.5px;border:1px solid var(--border-base);border-left:3px solid var(--warn);border-radius:var(--radius);background:var(--bg-elevated)">
      ${App.icon('AlertTriangle', 14, { style: 'color:var(--warn);flex:none' })}<span style="flex:1;min-width:220px"><b>${suspects.join(', ')}</b> berisi angka tetapi terbaca sebagai teks, jadi belum bisa dihitung di laporan.${fixable ? '' : ' Ubah tipenya di sumber atau lewat Data Prep.'}</span>
      ${fixable ? h`<a class="btn-sm" data-bi-model-fix-type href="#/esthink-bi-prep?${new URLSearchParams({ pipe: ds.pipelineId, cast: suspects.join(',') }).toString()}">Perbaiki di Data Prep ${App.icon('ArrowRight', 12)}</a>` : ''}</div>`;

    // ── row security ──
    var siteLower = siteLabel.toLowerCase();
    var lackingTables = ds.tables.filter(function (t) { var d = (B.BI_DIMS || []).find(function (x) { return x.id === ds.siteDim; }); return !d || d.tables.indexOf(t) < 0; })
      .map(function (t) { return B.BI_TABLES[t].label; }).join(', ');
    var orgData = B.orgDataOf ? B.orgDataOf(ds) : !!ds.orgData;
    var sc = SH.scopeOf ? SH.scopeOf() : { all: true };
    var scopeNames = (sc && sc.all === false) ? ((sc.names && sc.names.length ? sc.names : sc.outlets) || []) : [];
    var scopeLine = (sc && sc.all === false)
      ? h`<div data-bi-model-scope style="margin-top:10px;font-size:11.5px;color:var(--text-300)">Akun ini dibatasi pada outlet: <b>${scopeNames.join(', ') || 'tidak ada outlet'}</b>.</div>`
      : '';
    var securityBody;
    if (unmapped) {
      securityBody = orgData
        ? h`<div data-bi-model-orgdata-state="marked" style="font-size:12.5px;line-height:1.6"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b>Data organisasi</b>${SH.pill('Data organisasi', 'neutral')}</div>Kolom outlet/site model ini tidak dipetakan dan model sudah ditandai <b>Data organisasi</b> — dinyatakan tidak berisi data per outlet (mis. kalender atau kurs). Model ini dapat dilihat semua peran yang berhak.<div style="margin-top:10px">${ui.inlineNotice({ tone: 'info', body: 'Model bertanda Data organisasi dipakai tanpa pembatasan outlet.' })}</div>${scopeLine}</div>`
        : h`<div data-bi-model-orgdata-state="unmarked" style="font-size:12.5px;line-height:1.6"><b>Belum ditandai Data organisasi.</b> Belum ada kolom outlet/site yang dipetakan pada model ini, sehingga baris tidak dapat dibatasi per outlet. Akun satu outlet tidak dapat melihat data visual dari model ini. Bila model ini memang hanya berisi data tingkat organisasi, tandai sebagai <b>Data organisasi</b>; bila tidak, petakan kolom outlet terlebih dahulu.<div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-model-mark-orgdata>${App.icon('ShieldCheck', 12)} Tandai sebagai Data organisasi</button></div><div style="margin-top:10px">${ui.inlineNotice({ tone: 'warn', body: 'Selama kolom outlet belum dipetakan, data model ini tidak tampil bagi sesi satu outlet.' })}</div>${scopeLine}</div>`;
    } else if (isQuestion) {
      securityBody = h`<div style="font-size:12.5px;line-height:1.6"><b>Outlet mengikuti penugasan user.</b> Outlet Manager hanya melihat baris outlet yang ditugaskan kepadanya; Organization Admin dan Executive Viewer melihat semua outlet. Aturan ini memakai dimensi Outlet pada model ini.<div style="margin-top:10px">${ui.inlineNotice({ tone: 'info', body: 'Baris dibatasi per outlet untuk sesi Outlet Manager; ekspor dan email terjadwal mengikuti aturan yang sama.' })}</div>${scopeLine}</div>`;
    } else if (retail) {
      securityBody = h`<div style="font-size:12.5px;line-height:1.6"><b>Outlet mengikuti penugasan user.</b> Outlet Manager hanya melihat baris outlet yang ditugaskan kepadanya; Organization Admin dan Executive Viewer melihat semua outlet. Aturan ini memakai Master outlet, jadi otomatis berlaku untuk tabel dari ESOPT, HRIS, maupun Excel yang terhubung lewat outlet_id.<div style="margin-top:10px">${ui.inlineNotice({ tone: 'warn', body: 'Tabel tanpa outlet_id tidak bisa dibatasi per outlet; tabel seperti itu hanya boleh dipakai di model yang dibagikan ke Organization Admin.' })}</div>${scopeLine}</div>`;
    } else {
      securityBody = h`<div style="font-size:12.5px;line-height:1.6"><b>${siteLabel} mengikuti penugasan user.</b> User hanya melihat baris ${siteLower} yang ditugaskan kepadanya; Organization Admin dan Executive Viewer melihat semuanya. Aturan yang sama berlaku di dashboard, ekspor, dan email terjadwal dari model ini.<div style="margin-top:10px">${ui.inlineNotice({ tone: 'warn', body: h`Tabel tanpa kolom ${siteLower} (${lackingTables || 'tidak ada'}) tidak bisa dibatasi per ${siteLower}; hanya untuk role yang boleh melihat semuanya.` })}</div>${scopeLine}</div>`;
    }
    var securityCard = ui.sectionCard({
      title: 'Siapa yang boleh melihat', sub: 'Berlaku di semua report, dashboard, ekspor, dan email terjadwal',
      body: h`<div data-bi-model-security style="display:flex;gap:12px;align-items:flex-start">${App.icon('ShieldCheck', 20)}<div>${securityBody}</div></div>`
    });

    var usageCard = ui.sectionCard({
      title: 'Dipakai di dashboard',
      sub: usedDashboards.length + ' dashboard memakai model ini',
      style: 'gap:0;margin-bottom:10px',
      body: usedDashboards.length
        ? h`<div style="display:grid;gap:4px">${usedDashboards.map(function (d) { return h`<div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:4px 0;border-bottom:1px solid var(--border-dim)"><span style="font-weight:600">${d.name}</span><span style="color:var(--text-300)">${d.domain || ''}${d.status ? ' · ' + d.status : ''}</span></div>`; })}</div>`
        : h`<div style="font-size:12px;color:var(--text-300)">Belum ada dashboard yang memakai model ini.</div>`
    });

    var dsOpts = SH.datasetOptions(st.datasets, ds.id);
    var orgPill = unmapped && orgData
      ? SH.pill('Data organisasi', 'neutral')
      : (unmapped ? h`<button type="button" class="badge badge-warn" data-bi-model-to-security style="border:0;cursor:pointer;text-decoration:underline">Belum ditandai · atur</button>` : '');
    var useBuilderBtn = SH.can('dashboard.create')
      ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-model-use-builder>${App.icon('PenTool', 12)} Pakai di Report Builder</button>`
      : '';
    var publishBtn = mayEdit
      ? [changes ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-model-discard>Batalkan perubahan</button>` : '',
        h`<button type="button" class="btn-sm" data-bi-model-publish${changes ? '' : ' disabled title="Belum ada perubahan"'}>${App.icon('Upload', 13)} ${changes ? 'Terbitkan ' + changes + ' perubahan' : 'Terbitkan perubahan'}</button>`]
      : h`<span data-bi-model-publish-note style="font-size:11.5px;color:var(--text-300)">Model milik akun lain. Hanya pemilik yang dapat mengubahnya.</span>`;
    var actions = h`<select aria-label="Model data" data-bi-model-ds class="select" style="width:auto;min-width:230px;max-width:100%;padding:5px 8px">${dsOpts}</select>${SH.pill(ds.status + ' · v' + ds.version, 'ok')}${orgPill}${useBuilderBtn}${publishBtn}`;

    el.innerHTML = String(ui.esthinkPage({
      title: 'Model Data · ' + ds.name,
      domain: 'Analytics Studio',
      subtitle: SUBTITLE,
      actions: actions,
      body: h`<div><style>@media (min-width:601px){.bi-model-table{width:100%;max-width:100%;table-layout:fixed}.bi-model-table th,.bi-model-table td{white-space:normal!important;overflow-wrap:anywhere}.bi-model-table select{max-width:100%}}</style>${SH.stepBar({ dataset: ds.id }, SH.can('metric.create') ? { id: 'esthink-bi-metric', label: 'Metric Builder', params: { dataset: ds.id } } : null)}${changes ? h`<div role="status" data-bi-model-draft style="font-size:12.5px;color:var(--text-200);margin-bottom:10px">${changes} perubahan belum diterbitkan. Laporan masih memakai versi ${ds.version}.</div>` : ''}${originCard}${warnCard}${columnsCard}${securityCard}${usageCard}
        <details class="card" data-bi-model-detail style="display:block;margin-top:10px;padding:12px 14px"${detailOpen ? ' open' : ''}><summary style="cursor:pointer;font-size:12.5px;font-weight:600">Detail teknis: tabel${ds.tables.length > 1 ? ' dan relasi' : ''}</summary><div style="margin-top:12px">${locationCard}${freshCard}${tablesCard}${relCard}</div></details></div>`
    }));
  }

  function onClick(e) {
    var t = e.target;
    var stepBtn = t.closest && t.closest('[data-bi-step]');
    if (stepBtn) { ctx.navigate(stepBtn.dataset.biStep, stepBtn.dataset.biStep === 'esthink-bi-metric' ? { dataset: dsId } : {}); return; }
    if (t.closest && t.closest('[data-bi-model-to-security]')) { el.querySelector('[data-bi-model-security]').scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    if (t.closest && t.closest('[data-bi-model-discard]')) { studio.update(function (s) { return B.discardModelDraft(s, dsId); }); return; }
    if (t.closest && t.closest('[data-bi-model-use-builder]')) { if (!SH.can('dashboard.create')) { ui.toast('error', 'Akun ini tidak berhak membuka Report Builder.'); return; } App.navigate('esthink-bi-builder', { newReport: 1, dataset: dsId }); return; }
    if (t.closest && t.closest('[data-bi-model-mark-orgdata]')) {
      if (!canEditModel()) { ui.toast('error', 'Akun ini tidak berhak menandai model.'); return; }
      var stO = studio.get();
      var dsO = dsOf(stO);
      if (!dsO || dsO.siteMapped !== false || B.orgDataOf(dsO)) return;
      ui.confirm({
        title: 'Tandai sebagai Data organisasi?',
        body: h`<div style="font-size:12.5px;line-height:1.6"><p>Model <b>${dsO.name}</b> belum memetakan kolom outlet/site. Tandai <b>Data organisasi</b> hanya bila model ini memang tidak berisi data per outlet (mis. kalender atau kurs).</p><p style="margin-top:8px">Bila ragu, petakan kolom outlet terlebih dahulu. Data bertanda Data organisasi dapat dilihat semua peran yang berhak.</p></div>`,
        confirmLabel: 'Tandai Data organisasi'
      }).then(function (ok) {
        if (!ok || disposed) return;
        var stNowO = studio.get();
        var dsNowO = dsOf(stNowO);
        if (!dsNowO || dsNowO.siteMapped !== false || B.orgDataOf(dsNowO)) return;
        var savedOrg = studio.update(function (s) {
          return Object.assign({}, s, {
            datasets: (s.datasets || []).map(function (d) {
              return d && d.id === dsNowO.id ? Object.assign({}, d, { orgData: true }) : d;
            })
          });
        });
        if (!savedOrg) return;
        ui.toast('success', 'Model "' + dsNowO.name + '" ditandai Data organisasi');
      });
      return;
    }
    if (t.closest && t.closest('[data-bi-model-publish]')) {
      if (!canEditModel()) { ui.toast('error', 'Akun ini tidak berhak menerbitkan model.'); return; }
      var st = studio.get(); var ds = dsOf(st);
      if (!ds) return;
      if (!isModelOwner(ds)) {
        ui.toast('error', 'Model milik akun lain tidak dapat diterbitkan. Hanya pemilik model yang dapat menerbitkan versi baru.');
        return;
      }
      if (!B.modelDraftCount(ds)) return;
      var savedPub = studio.update(function (s) { return B.publishModel(s, ds.id); });
      if (!savedPub) return;
      ui.toast('success', 'Model "' + ds.name + '" v' + (ds.version + 1) + ' terbit · semua dashboard yang memakainya ikut diperbarui');
      return;
    }
  }
  function onChange(e) {
    var t = e.target;
    if (t.matches && t.matches('[data-bi-model-ds]')) { dsId = t.value; syncUrl(); render(); return; }
    if (!canEditModel()) return;
    if (t.matches && t.matches('[data-bi-model-mode]')) {
      var curSt = studio.get();
      var curDs = dsOf(curSt);
      var wantMode = t.value === 'Terjadwal' ? 'Terjadwal' : 'Live';
      var src = curSt && curDs ? (curSt.sources || []).find(function (x) { return x.id === curDs.sourceId; }) : null;
      if (src && (B.isScheduleOnlyConnector ? B.isScheduleOnlyConnector(src.connector) : B.isFileLikeConnector(src.connector))) wantMode = 'Terjadwal';
      studio.update(function (s) {
        return Object.assign({}, s, {
          datasets: (s.datasets || []).map(function (d) {
            if (d.id !== dsId) return d;
            return Object.assign({}, d, {
              mode: wantMode,
              cacheSec: wantMode === 'Live' ? (Number(d.cacheSec) || 60) : null,
              schedule: wantMode === 'Terjadwal' ? (d.schedule || 'Setiap hari 02:00') : null
            });
          })
        });
      });
      return;
    }
    if (t.matches && t.matches('[data-bi-model-cache]')) {
      var cacheSec = Number(t.value) || 60;
      studio.update(function (s) {
        return Object.assign({}, s, { datasets: (s.datasets || []).map(function (d) { return d.id === dsId ? Object.assign({}, d, { cacheSec: cacheSec }) : d; }) });
      });
      return;
    }
    if (t.matches && t.matches('[data-bi-model-schedule]')) {
      var sched = t.value;
      studio.update(function (s) {
        return Object.assign({}, s, { datasets: (s.datasets || []).map(function (d) { return d.id === dsId ? Object.assign({}, d, { schedule: sched }) : d; }) });
      });
      return;
    }
    var field = t.closest && t.closest('[data-bi-model-edit]');
    if (field) {
      if (!isModelOwner(dsOf(studio.get()))) return;
      var kind = field.dataset.biModelEdit, value = field.value.trim();
      if (kind === 'label' && !value) { render(); return; }
      studio.update(function (s) { return B.editModel(s, dsId, kind, field.dataset.id, value); });
    }
  }
  function onToggle(e) { if (e.target.matches('[data-bi-model-detail]')) detailOpen = e.target.open; }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('toggle', onToggle, true);
  render();

  return function () {
    disposed = true;
    studio.dispose();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('toggle', onToggle, true);
  };
});
