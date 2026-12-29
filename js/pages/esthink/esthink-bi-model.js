// esthink-bi-model.js — ESTHINK Analytics Studio "Model Data" (navId esthink-bi-model).
// Replaces HEAD src/screens/esthink/BiModel.jsx (default export) + CalcModal from it.
// Uses lib/biStudio.js via App.lib; shared visuals/store helpers in bi-studio.js.
App.page('esthink-bi-model', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio;
  if (!SH.guardPage(el, 'model.edit', B)) return;
  var canEditModel = function () { return !!SH.can('model.edit'); };
  var currentEmail = SH.currentEmail, isCalcCreator = SH.isCreator;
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
  var calcMsg = '';
  var TABS = [{ id: 'tabel', label: 'Tabel & relasi' }, { id: 'metrik', label: 'Dimensi & metrik' }, { id: 'keamanan', label: 'Pemakaian & keamanan' }];
  var tab = TABS.some(function (x) { return x.id === ctx.params.tab; }) ? ctx.params.tab : 'tabel';
  function syncUrl() { history.replaceState(null, '', '#/esthink-bi-model?open=' + encodeURIComponent(dsId) + '&tab=' + tab); }
  function showTab(id) {
    tab = id; syncUrl(); render();
    var btn = el.querySelector('[data-va3-tab="' + id + '"]');
    if (btn) btn.focus();
  }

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
      domain: 'Analytics Studio · Langkah 3',
      subtitle: 'Satukan tabel dari berbagai sumber: tentukan peran field, relasi, metrik turunan, dan siapa boleh melihat baris mana.',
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
    if (!ds) { el.innerHTML = String(ui.emptyState({ icon: 'Layers', title: 'Belum ada model data', hint: 'Hubungkan sumber data di Langkah 1, lalu buat Model dari Question di Langkah 2.' })); return; }
    dsId = ds.id;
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

    var originCard = '';
    var freshCard = '';
    var columnsCard = '';
    if (isQuestion) {
      var qName = question ? question.name : (ds.questionId || '—');
      var qVal = question
        ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:0;color:var(--cyan)" data-bi-model-open-q="${question.id}">${App.icon('FileSearch', 12)} ${qName}</button>`
        : qName;
      var sourceName = source ? source.name : (ds.sourceId || '—');
      var mdlTb = ds.tables[0] ? B.BI_TABLES[ds.tables[0]] : null;
      var tableName = (question && question.table) || (mdlTb && mdlTb.name) || (ds.tables || []).join(', ');
      var originCell = function (label, value) {
        return h`<div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:3px">${label}</div><div style="font-size:12.5px;color:var(--text-100);line-height:1.45">${value}</div></div>`;
      };
      originCard = ui.sectionCard({
        title: 'Asal Model',
        sub: 'Model ini dibuat dari Question di Analytics Studio',
        style: 'gap:0;margin-bottom:10px',
        body: h`<div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${SH.pill('Belum tersertifikasi', 'warn')}${B.orgDataOf(ds) ? SH.pill('Data organisasi', 'neutral') : (unmapped ? SH.pill('Belum dipetakan ke outlet', 'warn') : '')}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
            ${originCell('Question', qVal)}
            ${originCell('Sumber', sourceName)}
            ${originCell('Tabel', tableName)}
          </div>
        </div>`
      });

      var srcConnector = source ? String(source.connector || '').toLowerCase() : '';
      var scheduleOnly = B.isFileLikeConnector ? B.isFileLikeConnector(srcConnector) : srcConnector === 'file';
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

      var colRows = (ds.columns || []).map(function (c) {
        var typeLabel = c.type === 'date' ? 'Tanggal' : c.type === 'number' ? 'Angka' : 'Teks';
        return h`<tr>
          <td><input class="input" data-bi-model-col-label="${c.id}" value="${c.label || ''}" aria-label="Label kolom ${c.id}" style="padding:5px 8px"></td>
          <td>${typeLabel}</td>
          <td><input class="input" data-bi-model-col-desc="${c.id}" value="${c.desc || ''}" aria-label="Deskripsi kolom ${c.id}" placeholder="Deskripsi kolom" style="padding:5px 8px"></td>
        </tr>`;
      });
      columnsCard = ui.sectionCard({
        title: 'Kolom model',
        sub: 'Label dan deskripsi tampil di daftar field Report Builder',
        pad: false,
        style: 'gap:0;margin-bottom:10px',
        body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Nama tampilan</th><th>Tipe</th><th>Deskripsi</th></tr></thead><tbody>${colRows}</tbody></table></div>`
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
        sub: 'Model ini diisi oleh pipeline di Data Preparation',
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
    if (isQuestion) {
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

    // ── dims table ──
    var dimRows = F.dims.map(function (d) {
      var I = SH.KIND_ICON[d.kind] || 'Type';
      var mine = d.tables.filter(function (t) { return ds.tables.indexOf(t) >= 0; });
      var facts = ds.tables.filter(function (t) { return B.BI_TABLES[t].kind !== 'dimensi'; });
      return h`<tr><td style="font-weight:600">${App.icon(I, 12)} ${d.label}</td><td>${d.kind === 'date' ? 'Tanggal' : 'Teks'}</td><td style="font-size:11px;color:var(--text-300)">${mine.length >= facts.length ? 'Semua tabel fakta' : mine.map(function (t) { return B.BI_TABLES[t].label; }).join(', ')}</td></tr>`;
    });
    var dimsCard = ui.sectionCard({
      title: 'Dimensi', sub: 'Dipakai untuk mengelompokkan dan memfilter', pad: false,
      body: h`<div style="overflow-x:auto"><table class="table dtable bi-model-table"><thead><tr><th>Nama tampilan</th><th>Jenis</th><th>Tersedia di</th></tr></thead><tbody>${dimRows}</tbody></table></div>`
    });

    // ── measures table ──
    var aggOpts = [['sum', 'Jumlah'], ['avg', 'Rata-rata'], ['max', 'Maks'], ['min', 'Min'], ['count', 'Hitung']];
    var measRows = F.measures.map(function (m) {
      var opts = aggOpts.map(function (pair) { return h`<option value="${pair[0]}"${m.agg === pair[0] ? h` selected` : ''}>${pair[1]}</option>`; });
      var mStatus = typeof B.measureStatus === 'function' ? B.measureStatus(st, m.id) : (m.status || 'Certified');
      var mBadge = mStatus === 'Draft'
        ? h`<span class="badge badge-warn" data-bi-model-measure-status="${m.id}" data-status="Draft">Draft</span>`
        : mStatus === 'Reviewed'
          ? h`<span class="badge badge-info" data-bi-model-measure-status="${m.id}" data-status="Reviewed">Reviewed</span>`
          : '';
      return h`<tr><td style="font-weight:600">${App.icon('Hash', 12)} ${m.label}${mBadge ? h` ${mBadge}` : ''}</td><td style="font-size:11px;color:var(--text-300)">${B.BI_TABLES[m.table].label} · ${m.col}${m.filterZone ? ' (zona ' + m.filterZone + ')' : ''}</td><td><select data-bi-model-agg="${m.id}" aria-label="Agregasi ${m.label}" class="select" style="padding:3px 28px 3px 8px;width:auto;min-width:130px">${opts}</select></td><td style="text-align:right;font-family:var(--font-mono);font-size:12px">${B.fmtValue(total(m.id), m.fmt)}</td></tr>`;
    });
    var measCard = ui.sectionCard({
      title: 'Metrik', sub: 'Angka yang dijumlahkan atau dirata-rata', pad: false,
      body: h`<div style="overflow-x:auto"><table class="table dtable bi-model-table"><thead><tr><th>Nama tampilan</th><th>Tabel · kolom</th><th>Agregasi</th><th style="text-align:right">${rgLabel}</th></tr></thead><tbody>${measRows}</tbody></table></div>`
    });

    // ── calcs table ──
    var fmtMap = { pct: 'Persen', idr: 'Rupiah', int: 'Angka', dec: 'Desimal', min: 'Menit', hari: 'Hari', x: 'Kali (×)' };
    var calcRows = F.calcs.map(function (c) {
      var canDelete = !c.desc || !c.desc.length || c.custom || (['konversi', 'rpv', 'atv', 'energi_vs_pendapatan', 'kehadiran', 'capaian_target'].indexOf(c.id) < 0 && !/^(hc|mf|bd|fin)_/.test(c.id));
      var cStatus = c.status || 'Certified';
      var cBadge = cStatus === 'Draft'
        ? h`<span class="badge badge-warn" data-bi-model-calc-status="${c.id}" data-status="Draft">Draft</span>`
        : cStatus === 'Reviewed'
          ? h`<span class="badge badge-info" data-bi-model-calc-status="${c.id}" data-status="Reviewed">Reviewed</span>`
          : '';
      var showDelete = canDelete && isCalcCreator(c) && canEditModel();
      return h`<tr><td style="font-weight:600">${App.icon('Sigma', 12)} ${c.label}${cBadge ? h` ${cBadge}` : ''}</td><td style="font-family:var(--font-mono);font-size:11.5px">${c.desc || ''}</td><td>${fmtMap[c.fmt] || c.fmt}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px">${B.fmtValue(total(c.id), c.fmt)}</td><td>${showDelete ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-model-del-calc="${c.id}" aria-label="Hapus ${c.label}">${App.icon('Trash2', 12)}</button>` : ''}</td></tr>`;
    });
    var calcsCard = ui.sectionCard({
      title: 'Metrik turunan', sub: 'Rumus dihitung dari total setiap kelompok, bukan rata-rata dari rasio harian',
      actions: canEditModel() ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-model-new-calc>${App.icon('Plus', 12)} Metrik turunan</button>` : '',
      pad: false, style: 'margin-bottom:16px',
      body: h`<div>${calcMsg ? h`<div role="alert" data-bi-model-msg style="padding:10px 14px;font-size:12px;color:var(--down);border-bottom:1px solid var(--border-dim)">${calcMsg}</div>` : ''}<div style="overflow-x:auto"><table class="table dtable bi-model-table"><thead><tr><th>Nama</th><th>Rumus</th><th>Format</th><th style="text-align:right">${rgLabel}</th><th></th></tr></thead><tbody>${calcRows}</tbody></table></div></div>`
    });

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
      title: 'Keamanan baris', sub: 'Berlaku di semua report, dashboard, ekspor, dan email terjadwal',
      body: h`<div style="display:flex;gap:12px;align-items:flex-start">${App.icon('ShieldCheck', 20)}<div>${securityBody}</div></div>`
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
    var ownerSelf = isModelOwner(ds);
    var orgPill = unmapped && orgData
      ? SH.pill('Data organisasi', 'neutral')
      : (unmapped ? h`<button type="button" class="badge badge-warn" data-bi-model-tab="keamanan" style="border:0;cursor:pointer;text-decoration:underline">Belum ditandai · atur</button>` : '');
    var useBuilderBtn = SH.can('dashboard.create')
      ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-model-use-builder>${App.icon('PenTool', 12)} Pakai di Report Builder</button>`
      : '';
    var publishBtn = (canEditModel() && ownerSelf)
      ? h`<button type="button" class="btn-sm" data-bi-model-publish>${App.icon('Upload', 13)} Terbitkan versi baru</button>`
      : h`<span data-bi-model-publish-note style="font-size:11.5px;color:var(--text-300)">Model milik akun lain — hanya pemilik yang dapat menerbitkan versi baru.</span>`;
    var actions = h`<select aria-label="Model data" data-bi-model-ds class="select" style="width:auto;min-width:230px;max-width:100%;padding:5px 8px">${dsOpts}</select>${SH.pill(ds.status + ' · v' + ds.version, 'ok')}${orgPill}${useBuilderBtn}${publishBtn}`;

    el.innerHTML = String(ui.esthinkPage({
      title: 'Model Data · ' + ds.name,
      domain: 'Analytics Studio · Langkah 3',
      subtitle: 'Satukan tabel dari berbagai sumber: tentukan peran field, relasi, metrik turunan, dan siapa boleh melihat baris mana.',
      actions: actions,
      body: h`<div><style>@media (min-width:601px){.bi-model-table{width:100%;max-width:100%;table-layout:fixed}.bi-model-table th,.bi-model-table td{white-space:normal!important;overflow-wrap:anywhere}.bi-model-table select{max-width:100%}}.bi-model-tabs .tabs>nav{justify-content:flex-start;min-width:0;max-width:100%;box-sizing:border-box}@media(max-width:600px){.bi-model-tabs .tabs>nav{height:auto}.bi-model-tabs [role=tab]{flex:1;white-space:normal!important;padding:6px 4px!important;min-height:48px;justify-content:center}}</style>${SH.stepBar(3, { dataset: ds.id }, SH.can('metric.create') ? { id: 'esthink-bi-metric', label: 'Metric Builder', params: { dataset: ds.id } } : null)}<div class="bi-model-tabs" style="margin-bottom:10px">${ui.tabs({ id: 'bi-model-tabs', label: 'Bagian model', value: tab, tabs: TABS })}</div><div role="tabpanel" aria-label="${TABS.filter(function (x) { return x.id === tab; })[0].label}">${tab === 'tabel' ? [originCard, locationCard, freshCard, columnsCard, tablesCard, relCard] : tab === 'metrik' ? [h`<div style="display:grid;gap:16px;margin-bottom:16px">${dimsCard}${measCard}</div>`, calcsCard] : [usageCard, securityCard]}</div></div>`
    }));
  }

  function onClick(e) {
    var t = e.target;
    var stepBtn = t.closest && t.closest('[data-bi-step]');
    if (stepBtn) { ctx.navigate(stepBtn.dataset.biStep, stepBtn.dataset.biStep === 'esthink-bi-metric' ? { dataset: dsId } : {}); return; }
    var toTab = t.closest && t.closest('[data-bi-model-tab]');
    if (toTab) { showTab(toTab.getAttribute('data-bi-model-tab')); return; }
    var openQ = t.closest && t.closest('[data-bi-model-open-q]');
    if (openQ) { App.navigate('esthink-bi-question', { open: openQ.getAttribute('data-bi-model-open-q') }); return; }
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
      var savedPub = studio.update(function (s) { return Object.assign({}, s, { datasets: s.datasets.map(function (d) { return d.id === ds.id ? Object.assign({}, d, { version: d.version + 1, status: 'Terbit', updated: '25 Nov 2026' }) : d; }) }); });
      if (!savedPub) return;
      ui.toast('success', 'Model "' + ds.name + '" v' + (ds.version + 1) + ' terbit · semua dashboard yang memakainya ikut diperbarui');
      return;
    }
    if (t.closest && t.closest('[data-bi-model-new-calc]')) {
      if (!canEditModel()) { ui.toast('error', 'Akun ini tidak berhak menambah metrik turunan.'); return; }
      var st2 = studio.get(); var ds2 = dsOf(st2); var F = B.fieldsOf(ds2, st2.measures, st2.calcs);
      SH.openCalcModal({
        options: F.measures.concat(F.calcs),
        onSave: function (c) {
          if (!canEditModel()) { ui.toast('error', 'Akun ini tidak berhak menambah metrik turunan.'); return; }
          var rec = Object.assign({ id: B.uid('calc') }, c, {
            desc: calcDesc(F, c),
            status: 'Draft',
            version: 1,
            history: [{ at: SH.nowText(), from: '—', to: 'Draft', by: 'Analyst', note: 'Metrik turunan dibuat' }]
          });
          var me = currentEmail();
          if (me) rec.createdBy = me;
          var savedCalc = studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.concat([rec]) }); });
          if (!savedCalc) return;
          calcMsg = '';
          ui.toast('success', 'Metrik turunan "' + c.label + '" ditambahkan · langsung bisa dipakai di Report Builder');
        }
      });
      return;
    }
    var delBtn = t.closest && t.closest('[data-bi-model-del-calc]');
    if (delBtn) {
      if (!canEditModel()) { ui.toast('error', 'Akun ini tidak berhak menghapus metrik turunan.'); return; }
      var id = delBtn.getAttribute('data-bi-model-del-calc');
      var stDel = studio.get();
      var recDel = (stDel.calcs || []).find(function (c) { return c.id === id; });
      if (!recDel) return;
      if (!isCalcCreator(recDel)) {
        calcMsg = 'Metrik turunan "' + (recDel.label || recDel.id) + '" hanya dapat dihapus oleh pembuatnya.';
        render();
        ui.toast('error', calcMsg);
        return;
      }
      var users = SH.blockingUsers(B, stDel, id);
      if (users.length) {
        calcMsg = SH.usageMessage('Metrik turunan', recDel.label || recDel.id, users);
        render();
        ui.toast('error', calcMsg);
        return;
      }
      ui.confirm({
        title: 'Hapus metrik turunan?',
        body: h`<span>Metrik turunan <b>${recDel.label || recDel.id}</b> akan dihapus. Tindakan ini tidak dapat dibatalkan.</span>`,
        confirmLabel: 'Hapus',
        danger: true
      }).then(function (ok) {
        if (!ok || disposed) return;
        var stNow = studio.get();
        var hit = (stNow.calcs || []).find(function (c) { return c.id === id; });
        if (!hit) return;
        if (!isCalcCreator(hit)) {
          calcMsg = 'Metrik turunan "' + (hit.label || hit.id) + '" hanya dapat dihapus oleh pembuatnya.';
          render();
          ui.toast('error', calcMsg);
          return;
        }
        var usersNow = SH.blockingUsers(B, stNow, id);
        if (usersNow.length) {
          calcMsg = SH.usageMessage('Metrik turunan', hit.label || hit.id, usersNow);
          render();
          ui.toast('error', calcMsg);
          return;
        }
        var savedDel = studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.filter(function (c) { return c.id !== id; }) }); });
        if (!savedDel) return;
        calcMsg = '';
        ui.toast('success', 'Metrik turunan "' + (hit.label || hit.id) + '" dihapus');
      });
      return;
    }
  }
  function calcDesc(F, c) {
    var all = F.measures.concat(F.calcs);
    var L = function (id) { var f = all.find(function (x) { return x.id === id; }); return f ? f.label : id; };
    return SH.calcText(c, L);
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
      if (src && (B.isFileLikeConnector ? B.isFileLikeConnector(src.connector) : String(src.connector || '').toLowerCase() === 'file')) wantMode = 'Terjadwal';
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
    var colLabelEl = t.closest && t.closest('[data-bi-model-col-label]');
    if (colLabelEl) {
      var cid = colLabelEl.getAttribute('data-bi-model-col-label');
      var newLabel = String(colLabelEl.value || '').trim();
      var stNow = studio.get();
      var dsNow = dsOf(stNow);
      var prevCol = dsNow && dsNow.columns ? dsNow.columns.find(function (c) { return c.id === cid; }) : null;
      if (!newLabel) {
        colLabelEl.value = prevCol ? (prevCol.label || '') : '';
        return;
      }
      studio.update(function (s) {
        return Object.assign({}, s, {
          datasets: (s.datasets || []).map(function (d) {
            return d.id === dsId ? Object.assign({}, d, { columns: (d.columns || []).map(function (c) { return c.id === cid ? Object.assign({}, c, { label: newLabel }) : c; }) }) : d;
          }),
          measures: (s.measures || []).map(function (m) { return m.id === cid ? Object.assign({}, m, { label: newLabel }) : m; })
        });
      });
      return;
    }
    var colDescEl = t.closest && t.closest('[data-bi-model-col-desc]');
    if (colDescEl) {
      var did = colDescEl.getAttribute('data-bi-model-col-desc');
      var newDesc = colDescEl.value;
      studio.update(function (s) {
        return Object.assign({}, s, {
          datasets: (s.datasets || []).map(function (d) {
            return d.id === dsId ? Object.assign({}, d, { columns: (d.columns || []).map(function (c) { return c.id === did ? Object.assign({}, c, { desc: newDesc }) : c; }) }) : d;
          })
        });
      });
      return;
    }
    var agg = t.closest && t.closest('[data-bi-model-agg]');
    if (agg) {
      var id = agg.getAttribute('data-bi-model-agg');
      studio.update(function (s) { return Object.assign({}, s, { measures: s.measures.map(function (x) { return x.id === id ? Object.assign({}, x, { agg: agg.value }) : x; }) }); });
    }
  }

  // Tombol panah memindahkan tab terpilih tanpa mengirim va3:tab-change, jadi isinya disusulkan di sini.
  function onTabKey(e) {
    var id = /^(Arrow|Home|End)/.test(e.key) && e.target.getAttribute && e.target.getAttribute('data-va3-tab');
    if (id && id !== tab) showTab(id);
  }
  function onTab(e) { if (e.detail && e.detail.id !== tab) showTab(e.detail.id); }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('va3:tab-change', onTab);
  el.addEventListener('keyup', onTabKey);
  render();

  return function () {
    disposed = true;
    studio.dispose();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('va3:tab-change', onTab);
    el.removeEventListener('keyup', onTabKey);
  };
});
