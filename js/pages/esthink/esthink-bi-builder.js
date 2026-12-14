// esthink-bi-builder.js — ESTHINK Analytics Studio "Report Builder" (navId esthink-bi-builder).
// Replaces HEAD src/screens/esthink/BiBuilder.jsx (BiBuilder + VisualCard usage).
// Canvas: left data panel (field groups/search), centre grid canvas with
// drag-drop/resize/drill/cross-filter, right VisualPanel. Visuals are rendered
// by _bi-studio-shared.js (`__biStudio.visualCardHtml`); chart picks fall back
// to the shared helper's x-fraction index approximation.
App.page('esthink-bi-builder', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_bi-studio-shared.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio;
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };

  var VIS_ICON = { kpi: 'Hash', bar: 'BarChart3', hbar: 'BarChartHorizontal', stacked: 'BarChartBig', line: 'LineChart', area: 'AreaChart', combo: 'Combine', donut: 'PieChart', scatter: 'ScatterChart', table: 'Table2', matrix: 'Grid3x3', heatmap: 'Grid2x2', gauge: 'Gauge', funnel: 'Filter', denah: 'Map', text: 'Type' };
  var WELL_LABEL = { axis: 'Sumbu / Baris', legend: 'Legenda / Kolom', values: 'Nilai' };
  var SMALL = ['kpi', 'text'];
  var clone = SH.clone;
  var disposed = false;
  var destroys = [], pendingMounts = [];
  var studio = SH.createStudio(B, function () { if (!suppress) render(); });
  var suppress = false;
  var st0 = studio.get();
  var initial = null;
  if (ctx.params && ctx.params.open) {
    var found = (st0.dashboards || []).find(function (d) { return d.id === ctx.params.open; });
    if (found) initial = clone(found);
  }
  if (!initial && ctx.params && ctx.params.newReport) initial = blankReport(st0);
  if (!initial) {
    var custom = (st0.dashboards || []).find(function (d) { return d.kind === 'custom'; });
    initial = custom ? clone(custom) : blankReport(st0);
  }
  var draft = initial;
  var sel = draft.visuals && draft.visuals[0] ? draft.visuals[0].id : null;
  var q = '';
  var stInit = studio.get();
  var dsInit = stInit.datasets.find(function (d) { return d.id === draft.dataset; }) || stInit.datasets[0];
  var range = clone(draft.range || (dsInit ? dsInit.range : null) || SH.DEFAULT_RANGE);
  var site = 'all';
  var slicerVals = {};
  var cross = null;
  var dirty = false;
  var calcOpen = false;
  var alertFor = null;
  var pub = null;
  var ins = {};
  var drillOnMap = {};
  var drillPath = {};
  var focusKey = null;

  function blankReport(st) {
    var ds = st.datasets[0];
    return { id: B.uid('dash'), name: 'Report baru', kind: 'custom', domain: ds ? (ds.domain || 'Retail & F&B') : 'Retail & F&B', dataset: ds ? ds.id : 'ds-kinerja', owner: 'Citra Lestari',
      updated: '25 Nov 2026', share: { roles: ['Organization Admin'] }, schedule: null, slicers: [ds ? ds.siteDim : 'outlet', 'tanggal'], range: ds ? ds.range : SH.DEFAULT_RANGE, visuals: [] };
  }
  function newVisual(type) {
    type = type || 'bar';
    return { id: B.uid('v'), type: type, title: '', axis: [], legend: [], values: [], w: type === 'kpi' ? 3 : type === 'text' ? 12 : type === 'gauge' ? 4 : 6, h: SMALL.indexOf(type) >= 0 ? 1 : 2, filters: {}, sort: 'none', topN: 0, labels: false };
  }
  function dsOf() { var st = studio.get(); return st.datasets.find(function (d) { return d.id === draft.dataset; }) || st.datasets[0]; }
  function selVOf() { return (draft.visuals || []).find(function (v) { return v.id === sel; }) || null; }
  function typeDef(t) { return (B.BI_VISUALS || []).find(function (x) { return x.id === t; }); }
  function isDim(id) { return (B.BI_DIMS || []).some(function (d) { return d.id === id; }); }
  function dimName(id) { return SH.dimName(B, id); }
  function setDraftX(fn) { draft = fn(draft); dirty = true; }
  function patchVisual(id, p) {
    setDraftX(function (d) {
      return Object.assign({}, d, { visuals: d.visuals.map(function (v) {
        if (v.id !== id) return v;
        var patch = typeof p === 'function' ? p(v) : p;
        return Object.assign({}, v, patch);
      }) });
    });
  }
  function changeDataset(id) {
    var st = studio.get();
    var next = st.datasets.find(function (d) { return d.id === id; });
    if (!next) return;
    setDraftX(function (d) { return Object.assign({}, d, { dataset: next.id, domain: next.domain || d.domain, slicers: [next.siteDim, 'tanggal'], range: next.range }); });
    range = clone(next.range || SH.DEFAULT_RANGE); site = 'all'; slicerVals = {}; cross = null;
  }
  function addField(vid, field, roleHint) {
    var v = (draft.visuals || []).find(function (x) { return x.id === vid; });
    if (!v) return;
    var role = roleHint || (isDim(field) ? 'dim' : 'measure');
    var td = typeDef(v.type);
    if (v.type === 'text') { ui.toast('info', 'Visual teks tidak memakai field. Pilih atau buat visual lain.'); return; }
    if (role === 'measure') {
      if (v.values.indexOf(field) >= 0) return;
      patchVisual(vid, { values: v.values.concat([field]).slice(-Math.max(1, td.wells.values)) });
    } else {
      if (td.wells.axis && v.axis.length < td.wells.axis && v.axis.indexOf(field) < 0) patchVisual(vid, { axis: v.axis.concat([field]) });
      else if (td.wells.legend && !v.legend.length && v.axis.indexOf(field) < 0) patchVisual(vid, { legend: [field] });
      else if (td.wells.axis) patchVisual(vid, { axis: v.axis.slice(0, td.wells.axis - 1).concat([field]) });
    }
  }
  function dropToWell(vid, well, field) {
    var v = (draft.visuals || []).find(function (x) { return x.id === vid; });
    if (!v) return;
    var max = typeDef(v.type).wells[well];
    if (!max) return;
    if ((well === 'values') === isDim(field)) { ui.toast('info', well === 'values' ? 'Nilai hanya menerima ukuran' : 'Sumbu dan Legenda hanya menerima dimensi'); return; }
    patchVisual(vid, function (x) { var o = {}; o[well] = x[well].filter(function (f) { return f !== field; }).concat([field]).slice(-max); return o; });
  }
  function addVisual(type, field) {
    var v = newVisual(type);
    if (field) {
      if (isDim(field)) v.axis = [field];
      else { v.values = [field]; if (type !== 'kpi') { v.type = 'kpi'; v.w = 3; v.h = 1; } }
    }
    setDraftX(function (d) { return Object.assign({}, d, { visuals: d.visuals.concat([v]) }); });
    sel = v.id;
  }
  function changeType(t) {
    patchVisual(sel, function (v) {
      var w = typeDef(t).wells;
      return { type: t, axis: v.axis.slice(0, w.axis), legend: v.legend.slice(0, w.legend), values: w.values ? v.values.slice(0, w.values) : [],
        w: t === 'kpi' ? 3 : SMALL.indexOf(v.type) >= 0 ? 6 : v.w, h: SMALL.indexOf(t) >= 0 ? 1 : SMALL.indexOf(v.type) >= 0 ? 2 : v.h };
    });
  }
  function moveVisual(dragId, targetId) {
    if (dragId === targetId) return;
    setDraftX(function (d) {
      var moving = d.visuals.find(function (v) { return v.id === dragId; });
      if (!moving) return d;
      var rest = d.visuals.filter(function (v) { return v.id !== dragId; });
      var at = targetId ? rest.findIndex(function (v) { return v.id === targetId; }) : -1;
      return Object.assign({}, d, { visuals: at < 0 ? rest.concat([moving]) : rest.slice(0, at).concat([moving]).concat(rest.slice(at)) });
    });
  }
  function save(publish, pin) {
    var rec = Object.assign({}, draft, { range: clone(range), updated: '25 Nov 2026', status: publish ? 'Terbit' : 'Draf' });
    if (publish) rec.pinned = !!pin;
    suppress = true;
    studio.update(function (s) {
      var exists = s.dashboards.some(function (d) { return d.id === rec.id; });
      return Object.assign({}, s, { dashboards: exists ? s.dashboards.map(function (d) { return d.id === rec.id ? rec : d; }) : s.dashboards.concat([rec]) });
    });
    suppress = false;
    draft = rec; dirty = false; pub = null;
    if (!publish) { ui.toast('success', 'Draf tersimpan'); render(); return; }
    ui.toast('success', pin ? '"' + rec.name + '" dipublikasikan · tampil di menu Intelligence › ' + B.dashDomain(rec) : '"' + rec.name + '" dipublikasikan · bisa dibuka di Analytics Studio › Dashboard');
    ctx.navigate(pin ? 'esthink-pinned' : 'esthink-bi-dash', { open: rec.id });
  }
  function drillTargetOf(dim, v, measureDefs, calcDefs) {
    var next = (B.BI_DRILL || {})[dim];
    if (!next) return null;
    var tables = ((B.BI_DIMS || []).find(function (d) { return d.id === next; }) || {}).tables || [];
    return v.values.length && v.values.every(function (id) { return B.tablesOfMeasure(id, measureDefs, calcDefs).every(function (t) { return tables.indexOf(t) >= 0; }); }) ? next : null;
  }

  function wellHtml(st, v, w, nameOf) {
    var td = typeDef(v.type);
    var max = td.wells[w];
    if (!max) return '';
    var label = v.type === 'scatter' && w === 'values' ? 'Nilai (X lalu Y)' : v.type === 'funnel' && w === 'values' ? 'Nilai (beberapa ukuran = tahap, bila tanpa Sumbu)' : WELL_LABEL[w];
    var items = (v[w] || []).map(function (fid) {
      return h`<div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;background:var(--bg-overlay);border-radius:4px;padding:4px 6px"><span>${nameOf(fid)}</span><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:2px" aria-label="Lepas ${nameOf(fid)}" data-bi-well-remove="${w}" data-bi-well-field="${fid}">${icon('X', 11)}</button></div>`;
    });
    return h`<div style="margin-bottom:10px"><div style="font-size:10.5px;color:var(--text-300);font-weight:700;margin-bottom:4px">${label} <span style="font-weight:400">· maks ${max}</span></div><div data-bi-well="${w}" style="min-height:34px;border:1px dashed var(--border-base);border-radius:6px;padding:4px;display:flex;flex-direction:column;gap:3px">${items.length ? items : h`<div style="font-size:11px;color:var(--text-300);padding:5px 4px">Seret field ke sini</div>`}</div></div>`;
  }

  function visualPanelHtml(st, v, F) {
    var td = typeDef(v.type);
    var nameOf = function (id) { var d = (B.BI_DIMS || []).find(function (x) { return x.id === id; }); return d ? d.label : SH.measureOf(id, st.measures, st.calcs).label; };
    var isText = v.type === 'text';
    var typeGrid = (B.BI_VISUALS || []).map(function (t) {
      var on = t.id === v.type;
      return h`<button type="button" title="${t.label}" aria-label="${t.label}" aria-pressed="${on ? 'true' : 'false'}" data-bi-type="${t.id}" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:6px;justify-content:center;${on ? 'background:rgba(99,102,241,.14);color:#4F46E5' : ''}">${icon(VIS_ICON[t.id] || 'Hash', 15)}</button>`;
    });
    var wells = ['axis', 'legend', 'values'].map(function (w) { return wellHtml(st, v, w, nameOf); });
    var fdim = panelFdim[v.id] || Object.keys(v.filters || {})[0] || '';
    var cur = v.filters && v.filters[fdim] ? v.filters[fdim] : [];
    var vals = fdim ? B.distinctValues(fdim) : [];
    var filterHtml = '';
    if (!isText) {
      var fOpts = [h`<option value="">Pilih dimensi…</option>`].concat((F.dims || B.BI_DIMS).filter(function (d) { return d.id !== 'tanggal'; }).map(function (d) { return h`<option value="${d.id}"${fdim === d.id ? h` selected` : ''}>${d.label}</option>`; }));
      var checks = vals.map(function (x) {
        return h`<label style="display:flex;gap:6px;align-items:center;padding:2px 4px"><input type="checkbox" data-bi-filter-val="${x}"${cur.indexOf(x) >= 0 ? h` checked` : ''} class="input" style="width:auto;flex:none"> ${B.dimLabel(fdim, x)}</label>`;
      });
      var activeLines = Object.keys(v.filters || {}).filter(function (k) { return v.filters[k] && v.filters[k].length; }).map(function (k) {
        return h`<div style="font-size:11px;color:var(--text-300);margin-top:4px">${dimName(k)}: ${v.filters[k].map(function (x) { return B.dimLabel(k, x); }).join(', ')}</div>`;
      });
      filterHtml = h`<div style="font-weight:700;margin:14px 0 6px">Filter visual ini</div><select aria-label="Dimensi filter" data-bi-filter-dim class="select" style="padding:5px 8px;margin-bottom:6px">${fOpts}</select>${fdim ? h`<div style="max-height:130px;overflow:auto;border:1px solid var(--border-dim);border-radius:6px;padding:4px">${checks}</div>` : ''}${activeLines}`;
    }
    var wOpts = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (n) { return h`<option value="${n}"${v.w === n ? h` selected` : ''}>${n === 12 ? 'Penuh' : n + ' dari 12 kolom'}</option>`; });
    var hOpts = [[1, 'Pendek'], [2, 'Sedang'], [3, 'Tinggi'], [4, 'Sangat tinggi']].map(function (pair) { return h`<option value="${pair[0]}"${v.h === pair[0] ? h` selected` : ''}>${pair[1]}</option>`; });
    var sortHtml = (!isText && v.type !== 'gauge')
      ? h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 8px">${ui.field({ label: 'Urutan', span: 1, control: h`<select data-bi-panel="sort" class="select">${[['none', 'Bawaan'], ['desc', 'Terbesar dulu'], ['asc', 'Terkecil dulu']].map(function (pair) { return h`<option value="${pair[0]}"${v.sort === pair[0] ? h` selected` : ''}>${pair[1]}</option>`; })}</select>` })}${ui.field({ label: 'Top N', span: 1, control: h`<select data-bi-panel="topN" class="select">${[0, 3, 5, 10].map(function (n) { return h`<option value="${n}"${String(v.topN || 0) === String(n) ? h` selected` : ''}>${n ? 'Top ' + n : 'Semua'}</option>`; })}</select>` })}</div>`
      : '';
    var gaugeHtml = v.type === 'gauge'
      ? ui.field({ label: 'Batas maksimum gauge', span: 2, hint: 'Kosong = 100 untuk persen, atau otomatis dari nilainya.', control: h`<input type="number" data-bi-panel="gaugeMax" value="${v.gaugeMax == null ? '' : v.gaugeMax}" class="input">` })
      : '';
    var alertHtml = '';
    if (!isText) {
      var m0 = v.values && v.values[0] ? SH.measureOf(v.values[0], st.measures, st.calcs) : null;
      alertHtml = h`<div style="font-weight:700;margin:6px 0 6px">Alert</div>${v.alert && m0 ? h`<div style="font-size:11.5px">Aktif: ${m0.label} ${v.alert.op} ${v.alert.value} · ${v.alert.sev}</div>` : h`<div style="font-size:11.5px;color:var(--text-300)">Belum ada alert untuk visual ini.</div>`}<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-alert-open style="margin-top:6px" ${!v.values.length ? h`disabled` : ''}>${icon('BellPlus', 12)} ${v.alert ? 'Ubah alert' : 'Buat alert'}</button>`;
    }
    return h`<div style="font-size:12px">
      <div style="display:flex;align-items:center;margin-bottom:6px"><span style="font-weight:700;flex:1">Jenis visual</span><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:2px 6px;font-size:11px" data-bi-panel-done title="Lepas pilihan untuk menambah visual baru">Selesai</button></div>
      <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin-bottom:12px">${typeGrid}</div>
      <div style="font-size:11px;color:var(--text-300);margin-top:-6px;margin-bottom:10px">${td.label}</div>
      ${isText ? ui.field({ label: 'Isi catatan', control: h`<textarea data-bi-panel="text" placeholder="Konteks, definisi, atau cara membaca dashboard ini." class="textarea" style="min-height:120px;line-height:1.5">${v.text || ''}</textarea>` }) : ''}
      ${wells}${filterHtml}
      <div style="font-weight:700;margin:14px 0 6px">Format</div>
      ${ui.field({ label: 'Judul', control: h`<input data-bi-panel="title" value="${v.title || ''}" placeholder="${SH.autoTitle(v, st.measures, st.calcs, B)}" class="input">` })}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 8px">
        ${ui.field({ label: 'Lebar', span: 1, control: h`<select data-bi-panel="w" class="select">${wOpts}</select>` })}
        ${ui.field({ label: 'Tinggi', span: 1, control: h`<select data-bi-panel="h" class="select">${hOpts}</select>` })}
      </div>
      ${sortHtml}${gaugeHtml}
      ${!isText && v.type !== 'gauge' ? h`<label style="display:flex;gap:6px;align-items:center;margin-bottom:12px"><input type="checkbox" data-bi-panel="labels"${v.labels ? h` checked` : ''} class="input" style="width:auto;flex:none"> Tampilkan label data</label>` : ''}
      ${alertHtml}
    </div>`;
  }
  var panelFdim = {};

  function fieldChipHtml(f, kind, active) {
    var I = SH.KIND_ICON[kind] || 'Type';
    var color = kind === 'calc' ? '#8B5CF6' : kind === 'number' ? '#0EA5E9' : kind === 'date' ? '#F59E0B' : '#10B981';
    var role = kind === 'number' || kind === 'calc' ? 'measure' : 'dim';
    var titleText = f.label + (f.desc ? ' · ' + f.desc : '') + ' — seret ke visual, atau klik dua kali untuk menambah ke visual terpilih';
    return h`<div draggable="true" role="button" tabindex="0" data-bi-field="${f.id}" data-bi-field-role="${role}" data-bi-field-kind="${kind}" title="${titleText}" style="display:flex;align-items:center;gap:6px;padding:5px 8px;border-radius:6px;cursor:grab;font-size:12px;background:${active ? 'rgba(99,102,241,.12)' : 'transparent'};border:1px solid transparent;color:var(--text-100)"><span style="color:${color};flex-shrink:0;display:inline-flex">${icon(I, 12)}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${f.label}</span></div>`;
  }
  function groupHtml(title, list, selV) {
    if (!list.length) return '';
    var chips = list.map(function (f) {
      var active = selV && (selV.axis.concat(selV.legend, selV.values)).indexOf(f.id) >= 0;
      return fieldChipHtml(f, f.kind, active);
    });
    return h`<div style="margin-bottom:10px"><div style="font-size:10px;letter-spacing:.05em;color:var(--text-300);font-weight:700;margin:6px 4px">${title} · ${list.length}</div>${chips}</div>`;
  }

  function render() {
    if (disposed) return;
    pendingMounts.forEach(function (m) { try { if (m && m.destroy) m.destroy(); } catch (e) {} }); pendingMounts = []; destroys.forEach(function (d) { try { d(); } catch (e) {} });
    destroys = [];
    var st = studio.get();
    var ds = dsOf();
    if (!ds) { el.innerHTML = String(ui.emptyState({ icon: 'Layers', title: 'Belum ada model data', hint: 'Hubungkan sumber data lebih dulu di Langkah 1.' })); return; }
    var F = B.fieldsOf(ds, st.measures, st.calcs);
    var filters = {};
    Object.keys(slicerVals).forEach(function (k) { if (slicerVals[k] && slicerVals[k].length) filters[k] = slicerVals[k]; });
    if (site !== 'all') filters[ds.siteDim] = [site];
    if (cross) filters[cross.dim] = [cross.value];
    var vctx = { measureDefs: st.measures, calcDefs: st.calcs, filters: filters, from: range.from, to: range.to };
    var selV = selVOf();
    var allFields = F.dims.map(function (d) { return Object.assign({}, d, { kind: d.kind }); })
      .concat(F.measures.map(function (m) { return Object.assign({}, m, { kind: 'number' }); }))
      .concat(F.calcs.map(function (c) { return Object.assign({}, c, { kind: 'calc' }); }));
    var shown = allFields.filter(function (f) { return f.label.toLowerCase().indexOf(q.toLowerCase()) >= 0; });
    var dsOpts = st.datasets.map(function (d) { return h`<option value="${d.id}"${ds.id === d.id ? h` selected` : ''}>${d.domain ? d.domain + ' · ' : ''}${d.name}</option>`; });
    var leftPanel = h`<aside class="card px-[10px] py-[10px]" style="position:sticky;top:8px;max-height:calc(100vh - 120px);overflow:auto">
      <div style="font-weight:700;font-size:12.5px;margin-bottom:4px">Data</div>
      <select aria-label="Model data" data-bi-dataset value="${ds.id}" ${draft.visuals.length ? h`disabled` : ''} title="${draft.visuals.length ? 'Kosongkan kanvas dulu untuk mengganti model data' : 'Model data yang dipakai report ini'}" class="select" style="padding:5px 8px;margin-bottom:4px">${dsOpts}</select>
      <div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">v${ds.version} · ${ds.tables.length} tabel${draft.visuals.length ? ' · model terkunci selama kanvas terisi' : ''}</div>
      <div style="display:flex;align-items:center;gap:6px;background:var(--bg-overlay);border-radius:6px;padding:0 8px;margin-bottom:6px">${icon('Search', 12, { style: 'color:var(--text-300)' })}<input aria-label="Cari field" data-bi-q value="${q}" placeholder="Cari field…" style="border:none;background:transparent;padding:6px 0;font-size:12px;width:100%;box-shadow:none" class="input"></div>
      ${groupHtml('DIMENSI', shown.filter(function (f) { return f.kind === 'text' || f.kind === 'date'; }), selV)}
      ${groupHtml('UKURAN', shown.filter(function (f) { return f.kind === 'number'; }), selV)}
      ${groupHtml('UKURAN HITUNG', shown.filter(function (f) { return f.kind === 'calc'; }), selV)}
      <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="width:100%;justify-content:center" data-bi-new-calc>${icon('Sigma', 12)} Ukuran hitung baru</button>
    </aside>`;

    var cardSpecs = [];
    var cards = draft.visuals.map(function (v) {
      var path = drillPath[v.id] || [];
      var baseAxis = v.axis && v.axis[0];
      var flatType = ['kpi', 'gauge', 'text'].indexOf(v.type) >= 0;
      var curDim = path.length ? (B.BI_DRILL || {})[path[path.length - 1].dim] : baseAxis;
      var next = !flatType && curDim ? drillTargetOf(curDim, v, st.measures, st.calcs) : null;
      var ev = v;
      if (path.length) {
        var f = Object.assign({}, v.filters || {});
        path.forEach(function (p) { f[p.dim] = [p.value]; });
        ev = Object.assign({}, v, { axis: [curDim].concat(v.axis.slice(1)), filters: f });
      }
      var insightText = '';
      if (ins[v.id]) {
        var rd = SH.visualData(B, ev, vctx).rows;
        insightText = B.insightFor(ev, rd, st.measures, st.calcs) || 'Belum cukup data untuk insight.';
      }
      var built = SH.visualCardHtml(B, v, vctx, {
        selected: v.id === sel,
        readOnly: false,
        cross: cross,
        iconFor: function (t) { return VIS_ICON[t] || 'Hash'; },
        effectiveVisual: ev,
        path: path, curDim: curDim, next: next,
        drillOn: !!drillOnMap[v.id],
        ins: !!ins[v.id], insightText: insightText,
        onAlert: true, onResizeStart: true,
        onPick: function (dim, value) {
          if (drillOnMap[v.id] && next && dim === curDim) {
            drillPath[v.id] = (drillPath[v.id] || []).concat([{ dim: dim, value: value }]);
          } else {
            cross = cross && String(cross.value) === String(value) && cross.dim === dim ? null : { dim: dim, value: value };
          }
          render();
        }
      });
      if (built.chartSpec) cardSpecs.push({ vid: v.id, spec: built.chartSpec, onPick: function (dim, value) {
        if (drillOnMap[v.id] && next && dim === curDim) drillPath[v.id] = (drillPath[v.id] || []).concat([{ dim: dim, value: value }]);
        else cross = cross && String(cross.value) === String(value) && cross.dim === dim ? null : { dim: dim, value: value };
        render();
      } });
      return built.html;
    });
    var addCard = h`<button type="button" data-bi-add-visual class="card px-[15px] py-[15px]" style="grid-column:span 3;min-height:120px;display:grid;place-items:center;cursor:pointer;color:var(--text-300);border:1px dashed var(--border-base)"><div style="text-align:center;font-size:12px">${icon('Plus', 18)}<br>Visual baru<br><span style="font-size:10.5px">atau seret field ke area kosong</span></div></button>`;
    var canvas = h`<main style="min-width:0">
      <div class="card px-[10px] py-[10px]" style="margin-bottom:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <input aria-label="Nama report" data-bi-name value="${draft.name}" class="input" style="width:260px;font-weight:700">
        ${SH.slicersHtml(B, draft, { range: range, site: site, slicerVals: slicerVals }, {}, { siteDim: ds.siteDim, dims: F.dims })}
      </div>
      ${cross ? h`<div style="margin-bottom:10px"><span class="tag" style="display:inline-flex;gap:6px;align-items:center">${icon('MousePointerClick', 12)} Difilter dari visual: ${dimName(cross.dim)} = ${B.dimLabel(cross.dim, cross.value)} <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:2px" aria-label="Hapus filter" data-bi-clear-cross>${icon('X', 11)}</button></span></div>` : ''}
      <div data-bi-canvas style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10px;min-height:300px;padding:6px;border-radius:10px;border:1px dashed var(--border-base)">${cards}${addCard}</div>
    </main>`;

    var rightPanel;
    if (!selV) {
      var gridBtns = (B.BI_VISUALS || []).map(function (t) {
        return h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" title="Tambah ${t.label}" aria-label="Tambah ${t.label}" data-bi-add-type="${t.id}" style="justify-content:center;padding:8px">${icon(VIS_ICON[t.id] || 'Hash', 16)}</button>`;
      });
      rightPanel = h`<aside class="card px-[12px] py-[12px]" style="position:sticky;top:8px;max-height:calc(100vh - 120px);overflow:auto"><div style="font-size:12px;color:var(--text-300);line-height:1.6"><div style="font-weight:700;color:var(--text-100);margin-bottom:6px">Visualisasi</div>Pilih visual di kanvas untuk mengatur jenis, field, filter, format, dan alert-nya. Atau tambah visual baru:<div style="margin-top:12px;display:grid;grid-template-columns:repeat(4,1fr);gap:6px">${gridBtns}</div></div></aside>`;
    } else {
      rightPanel = h`<aside class="card px-[12px] py-[12px]" style="position:sticky;top:8px;max-height:calc(100vh - 120px);overflow:auto">${visualPanelHtml(st, selV, F)}</aside>`;
    }

    var actions = h`${dirty ? SH.pill('Belum disimpan', 'warn') : ''}<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-save-draft>${icon('Save', 13)} Simpan draf</button><button type="button" class="btn-sm" data-bi-publish ${!draft.visuals.length ? h`disabled` : ''}>${icon('Eye', 13)} Publikasikan</button>`;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Report Builder', domain: 'Analytics Studio · Langkah 3',
      subtitle: 'Seret field ke kanvas atau ke kotak Sumbu, Legenda, dan Nilai. Geser judul visual untuk memindahkannya, tarik sudut kanan bawah untuk mengubah ukurannya.',
      actions: actions,
      body: h`<div>${SH.stepBar(3)}<div style="display:grid;grid-template-columns:230px minmax(0,1fr) 290px;gap:12px;align-items:start">${leftPanel}${canvas}${rightPanel}</div></div>`
    }));
    if (focusKey) {
      var nf = el.querySelector('[data-bi-focus="' + focusKey.replace(/"/g, '') + '"]');
      if (nf) { nf.focus(); try { nf.setSelectionRange(nf.value.length, nf.value.length); } catch (e) {} }
      focusKey = null;
    }
    cardSpecs.forEach(function (entry) {
      var host = el.querySelector('[data-bi-card="' + entry.vid + '"] [data-bi-chart-host]');
      if (host) { SH.setB(B); var _pm = SH.mountChart(host, entry.spec, entry.onPick); pendingMounts.push(_pm); _pm.then(function (d) { if (disposed) { try { if (d) d(); } catch (e) {} } else if (d) destroys.push(d); }); }
    });
    if (calcOpen) openCalc();
    if (alertFor) openAlert(alertFor);
    if (pub) openPublish();
  }

  function openCalc() {
    var st = studio.get();
    var ds = dsOf();
    var F = B.fieldsOf(ds, st.measures, st.calcs);
    SH.openCalcModal({
      onClose: function () { calcOpen = false; },
      options: F.measures.concat(F.calcs),
      onSave: function (c) {
        suppress = true;
        studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.concat([Object.assign({ id: B.uid('calc') }, c)]) }); });
        suppress = false;
        ui.toast('success', 'Ukuran "' + c.label + '" ditambahkan ke model');
        render();
      }
    });
  }
  function openAlert(vid) {
    var v = (draft.visuals || []).find(function (x) { return x.id === vid; });
    if (!v) { alertFor = null; return; }
    var st = studio.get();
    var ds = dsOf();
    var m = SH.measureOf(v.values[0], st.measures, st.calcs);
    var siteLabel = dimName(ds.siteDim);
    var a = v.alert ? clone(v.alert) : { op: '>', value: '', sev: 'Warning', per: v.axis[0] ? dimName(v.axis[0]) : 'Total' };
    function perOpts() {
      var seen = {};
      var list = [siteLabel, v.axis[0] ? dimName(v.axis[0]) : null, 'Total', a.per].filter(function (x) { return !!x && !seen[x] && (seen[x] = true); });
      return list.map(function (o2) { return h`<option value="${o2}"${a.per === o2 ? h` selected` : ''}>${o2}</option>`; });
    }
    function unit() { return m.fmt === 'pct' ? '%' : m.fmt === 'idr' ? 'Rp' : m.fmt === 'min' ? 'menit' : m.fmt === 'hari' ? 'hari' : 'angka'; }
    function body() {
      return h`<div style="display:grid;grid-template-columns:1fr 80px 1fr;gap:0 10px">
        ${ui.field({ label: 'Ukuran', span: 1, control: h`<input value="${m.label}" readonly class="input">` })}
        ${ui.field({ label: 'Operator', span: 1, control: h`<select data-bi-alert-op class="select">${['>', '>=', '<', '<='].map(function (op) { return h`<option value="${op}"${a.op === op ? h` selected` : ''}>${op}</option>`; })}</select>` })}
        ${ui.field({ label: 'Threshold (' + unit() + ')', span: 1, control: h`<input type="number" data-bi-alert-value value="${a.value}" class="input">` })}
        ${ui.field({ label: 'Dicek per', span: 1, control: h`<select data-bi-alert-per class="select">${perOpts()}</select>` })}
        ${ui.field({ label: 'Severity', span: 2, control: h`<select data-bi-alert-sev class="select">${['Critical', 'Warning', 'Info'].map(function (s2) { return h`<option value="${s2}"${a.sev === s2 ? h` selected` : ''}>${s2}</option>`; })}</select>` })}
      </div>${ui.inlineNotice({ tone: 'info', body: 'Alert ini tersimpan sebagai aturan di Alert Rules dengan target sesuai filter visual. Alert Critical membuat tiket otomatis; Warning dan Info masuk Inbox. Kondisi dicek ulang setiap kali data tersinkron.' })}`;
    }
    function saveAlert() {
      var val = a.value === '' ? null : +a.value;
      if (val == null || isNaN(val)) return;
      patchVisual(vid, { alert: Object.assign({}, a, { value: val }) });
      alertFor = null;
      ui.toast('success', 'Alert dibuat · tercatat di Alert Rules; Critical membuat tiket otomatis');
      render();
    }
    var handle = ui.modal.open({ title: 'Alert dari visual', sub: SH.autoTitle(v, st.measures, st.calcs, B), width: 520, onClose: function(){ alertFor=null; }, body: body(),
      footer: h`${v.alert ? h`<button type="button" class="btn-sm-ghost" data-bi-alert-remove>Hapus alert</button>` : ''}<button type="button" class="btn-sm-outline" data-bi-alert-cancel>Batal</button><button type="button" class="btn-sm" data-bi-alert-save ${a.value === '' ? h`disabled` : ''}>Simpan alert</button>` });
    handle.el.addEventListener('input', onAlertInput);
    handle.el.addEventListener('change', onAlertInput);
    handle.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-bi-alert-cancel]')) { alertFor = null; handle.close(); }
      else if (e.target.closest('[data-bi-alert-remove]')) { patchVisual(vid, { alert: null }); alertFor = null; handle.close(); render(); }
      else if (e.target.closest('[data-bi-alert-save]')) { handle.close(); saveAlert(); }
    });
    function onAlertInput(e) {
      var t = e.target;
      if (t.matches('[data-bi-alert-op]')) a.op = t.value;
      else if (t.matches('[data-bi-alert-value]')) { a.value = t.value; handle.setFooter(h`${v.alert ? h`<button type="button" class="btn-sm-ghost" data-bi-alert-remove>Hapus alert</button>` : ''}<button type="button" class="btn-sm-outline" data-bi-alert-cancel>Batal</button><button type="button" class="btn-sm" data-bi-alert-save ${a.value === '' ? h`disabled` : ''}>Simpan alert</button>`); return; }
      else if (t.matches('[data-bi-alert-per]')) a.per = t.value;
      else if (t.matches('[data-bi-alert-sev]')) a.sev = t.value;
      else return;
      handle.setBody(body());
    }
  }
  function openPublish() {
    var ds = dsOf();
    var handle = ui.modal.open({ title: 'Publikasikan dashboard', sub: draft.name, width: 520, onClose: function(){ pub=null; },
      body: h`<div style="font-size:12.5px;color:var(--text-200);line-height:1.6;margin-bottom:12px">Dashboard yang dipublikasikan selalu tersimpan di <b>Analytics Studio › Dashboard</b>. Pilih apakah dashboard ini juga tampil sebagai menu di Intelligence.</div>
        <label style="display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid var(--border-base);border-radius:8px;cursor:pointer"><input type="checkbox" data-bi-pub-pin${pub.pin ? h` checked` : ''} class="input" style="width:auto;flex:none;margin-top:3px"><span style="font-size:12.5px"><b>Tampilkan di menu Intelligence › ${B.dashDomain(draft)}</b><div style="font-size:11.5px;color:var(--text-300);margin-top:2px">Domain mengikuti model data yang dipakai (${ds.name}). Bisa dilepas kapan saja dari halaman dashboard di Studio.</div></span></label>
        <div style="margin-top:12px">${ui.inlineNotice({ tone: 'info', body: 'Yang melihatnya tetap mengikuti pengaturan Bagikan (per role) dan akses site tiap user.' })}</div>`,
      footer: h`<button type="button" class="btn-sm-outline" data-bi-pub-cancel>Batal</button><button type="button" class="btn-sm" data-bi-pub-ok>${icon('Eye', 13)} Publikasikan</button>` });
    handle.el.addEventListener('change', function (e) {
      var t = e.target.closest && e.target.closest('[data-bi-pub-pin]');
      if (t) pub.pin = t.checked;
    });
    handle.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-bi-pub-cancel]')) { pub = null; handle.close(); }
      else if (e.target.closest('[data-bi-pub-ok]')) { var pin = pub.pin; pub = null; handle.close(); save(true, pin); }
    });
  }

  function closestCardId(t) {
    var c = t.closest && t.closest('[data-bi-card]');
    return c ? c.getAttribute('data-bi-card') : null;
  }
  function onStep(e) {
    var b = e.target.closest && e.target.closest('[data-bi-step]');
    if (b) { ctx.navigate(b.getAttribute('data-bi-step'), b.getAttribute('data-bi-step-tab') ? { _tab: b.getAttribute('data-bi-step-tab') } : undefined); return; }
  }
  function onClick(e) {
    onStep(e); if (disposed) return;
    var t = e.target;
    if (t.closest && t.closest('[data-bi-save-draft]')) { save(false); return; }
    if (t.closest && t.closest('[data-bi-publish]')) { pub = { pin: draft.pinned == null ? true : !!draft.pinned }; render(); return; }
    if (t.closest && t.closest('[data-bi-clear-cross]')) { cross = null; render(); return; }
    if (t.closest && t.closest('[data-bi-add-visual]')) { var sv = sel; sel = null; addVisual('bar'); render(); return; }
    var addType = t.closest && t.closest('[data-bi-add-type]');
    if (addType) { addVisual(addType.getAttribute('data-bi-add-type')); render(); return; }
    if (t.closest && t.closest('[data-bi-new-calc]')) { calcOpen = true; render(); return; }
    var panelDone = t.closest && t.closest('[data-bi-panel-done]');
    if (panelDone) { sel = null; render(); return; }
    var typeBtn = t.closest && t.closest('[data-bi-type]');
    if (typeBtn) { changeType(typeBtn.getAttribute('data-bi-type')); render(); return; }
    if (t.closest && t.closest('[data-bi-alert-open]')) { alertFor = sel; render(); return; }
    var wellRemove = t.closest && t.closest('[data-bi-well-remove]');
    if (wellRemove && sel) {
      var w = wellRemove.getAttribute('data-bi-well-remove');
      var fid = wellRemove.getAttribute('data-bi-well-field');
      patchVisual(sel, function (v) { var o = {}; o[w] = (v[w] || []).filter(function (y) { return y !== fid; }); return o; });
      render(); return;
    }
    if (t.closest && t.closest('[data-bi-card-action="drill-up"]')) {
      var vidUp = closestCardId(t);
      if (vidUp) { drillPath[vidUp] = (drillPath[vidUp] || []).slice(0, -1); render(); }
      return;
    }
    var cardAction = t.closest && t.closest('[data-bi-card-action]');
    if (cardAction) {
      var act = cardAction.getAttribute('data-bi-card-action');
      var vid = closestCardId(t);
      if (vid) {
        if (act === 'drill') { drillOnMap[vid] = !drillOnMap[vid]; render(); return; }
        if (act === 'insight') { ins[vid] = !ins[vid]; render(); return; }
        if (act === 'alert') { alertFor = vid; render(); return; }
        if (act === 'dup') {
          var src = (draft.visuals || []).find(function (x) { return x.id === vid; });
          if (src) { var c = clone(src); c.id = B.uid('v'); setDraftX(function (d) { return Object.assign({}, d, { visuals: d.visuals.concat([c]) }); }); sel = c.id; render(); }
          return;
        }
        if (act === 'del') {
          setDraftX(function (d) { return Object.assign({}, d, { visuals: d.visuals.filter(function (x) { return x.id !== vid; }) }); });
          if (sel === vid) sel = null;
          render(); return;
        }
      }
      return;
    }
    var pickEl = t.closest && t.closest('[data-bi-pick-dim]');
    if (pickEl) {
      var pvid = closestCardId(t);
      var dim = pickEl.getAttribute('data-bi-pick-dim');
      var value = pickEl.getAttribute('data-bi-pick-value');
      var pv = (draft.visuals || []).find(function (x) { return x.id === pvid; });
      var path = drillPath[pvid] || [];
      var baseAxis = pv ? pv.axis[0] : null;
      var curDim = path.length ? (B.BI_DRILL || {})[path[path.length - 1].dim] : baseAxis;
      var vis = pv && !['kpi', 'gauge', 'text'].indexOf(pv.type) >= 0 ? pv : null;
      var st2 = studio.get();
      var next = pv && curDim ? drillTargetOf(curDim, pv, st2.measures, st2.calcs) : null;
      var rawVal = value;
      try { rawVal = JSON.parse(value); } catch (err) {}
      if (pvid && drillOnMap[pvid] && next && dim === curDim) drillPath[pvid] = path.concat([{ dim: dim, value: rawVal }]);
      else cross = cross && String(cross.value) === String(rawVal) && cross.dim === dim ? null : { dim: dim, value: rawVal };
      render(); return;
    }
    var fieldEl = t.closest && t.closest('[data-bi-field]');
    if (fieldEl) {
      var fEl = fieldEl;
      var dbl = fEl.getAttribute('data-bi-dbl') === '1';
      if (dbl) {
        var sv2 = selVOf();
        if (sel && sv2 && sv2.type !== 'text') addField(sel, fEl.getAttribute('data-bi-field'));
        else addVisual('bar', fEl.getAttribute('data-bi-field'));
        render();
      }
      return;
    }
    var card = closestCardId(t);
    if (card && !t.closest('[data-bi-resize]')) { sel = card; render(); }
  }
  function onDblClick(e) {
    var f = e.target.closest && e.target.closest('[data-bi-field]');
    if (f) { f.setAttribute('data-bi-dbl', '1'); f.click(); }
  }
  function onKeyDown(e) {
    if ((e.key === 'Enter') && e.target.closest && e.target.closest('[data-bi-field]')) {
      var fEl = e.target.closest('[data-bi-field]');
      var sv = selVOf();
      if (sel && sv && sv.type !== 'text') addField(sel, fEl.getAttribute('data-bi-field'));
      else addVisual('bar', fEl.getAttribute('data-bi-field'));
      render();
    }
  }
  function onInput(e) {
    var t = e.target;
    if (t.matches && t.matches('[data-bi-q]')) {
      q = t.value; focusKey = null;
      var inp = el.querySelector('[data-bi-q]');
      render();
      var ni = el.querySelector('[data-bi-q]');
      if (ni) { ni.focus(); try { ni.setSelectionRange(ni.value.length, ni.value.length); } catch (err) {} }
      return;
    }
    if (t.matches && t.matches('[data-bi-name]')) { draft = Object.assign({}, draft, { name: t.value }); dirty = true; updateDirtyPill(); return; }
    if (t.matches && t.matches('[data-bi-panel]')) {
      var key = t.getAttribute('data-bi-panel');
      var sv = selVOf();
      if (!sv) return;
      var val = t.type === 'checkbox' ? t.checked : t.value;
      if (key === 'w' || key === 'h' || key === 'topN') val = +val;
      if (key === 'gaugeMax') val = t.value === '' ? null : +t.value;
      var patch = {}; patch[key] = val;
      patchVisual(sv.id, patch);
      renderPanelOnly();
      return;
    }
  }
  function updateDirtyPill() {
    var pillEl = el.querySelector('.page-hdr .badge-warn');
    if (dirty && !pillEl) render();
    else if (!dirty && pillEl) render();
  }
  function renderPanelOnly() {
    // Re-render whole page but keep focus on the same panel control.
    var sv = selVOf();
    var active = document.activeElement;
    var key = active && active.getAttribute ? active.getAttribute('data-bi-panel') : null;
    render();
    if (key) {
      var na = el.querySelector('[data-bi-panel="' + key + '"]');
      if (na) { na.focus(); if (na.setSelectionRange) { try { na.setSelectionRange(na.value.length, na.value.length); } catch (e) {} } }
    }
  }
  function onChange(e) {
    var t = e.target;
    if (t.matches && t.matches('[data-bi-dataset]')) { changeDataset(t.value); render(); return; }
    if (t.matches && t.matches('[data-bi-site]')) { site = t.value; render(); return; }
    if (t.matches && t.matches('[data-bi-from]')) { range = { from: t.value || range.from, to: range.to }; dirty = true; render(); return; }
    if (t.matches && t.matches('[data-bi-to]')) { range = { from: range.from, to: t.value || range.to }; dirty = true; render(); return; }
    var extra = t.closest && t.closest('[data-bi-extra]');
    if (extra) {
      var dim = extra.getAttribute('data-bi-extra');
      slicerVals = Object.assign({}, slicerVals, slicerVals);
      var nv = Object.assign({}, slicerVals);
      nv[dim] = t.value ? [t.value] : [];
      slicerVals = nv;
      render(); return;
    }
    var addS = t.closest && t.closest('[data-bi-add-slicer]');
    if (addS && t.value) {
      var val = t.value;
      setDraftX(function (d) { return Object.assign({}, d, { slicers: (d.slicers || []).concat([val]) }); });
      render(); return;
    }
    if (t.matches && t.matches('[data-bi-filter-dim]') && sel) { panelFdim[sel] = t.value; render(); return; }
    if (t.matches && t.matches('[data-bi-filter-val]') && sel) {
      var sv = selVOf();
      if (sv) {
        var fdim = panelFdim[sel] || Object.keys(sv.filters || {})[0] || '';
        var cur = sv.filters && sv.filters[fdim] ? sv.filters[fdim] : [];
        var x = t.getAttribute('data-bi-filter-val');
        var nv2 = t.checked ? cur.concat([x]) : cur.filter(function (y) { return y !== x; });
        var nf = Object.assign({}, sv.filters || {});
        nf[fdim] = nv2;
        patchVisual(sel, { filters: nf });
        render();
      }
      return;
    }
    if (t.matches && t.matches('[data-bi-panel]')) {
      var key = t.getAttribute('data-bi-panel');
      var sv3 = selVOf();
      if (sv3) {
        var val2 = t.type === 'checkbox' ? t.checked : t.value;
        if (key === 'w' || key === 'h' || key === 'topN') val2 = +val2;
        if (key === 'gaugeMax') val2 = t.value === '' ? null : +t.value;
        var p2 = {}; p2[key] = val2;
        patchVisual(sv3.id, p2);
        render();
      }
    }
  }
  function onDragStart(e) {
    var handle = e.target.closest && e.target.closest('[data-bi-drag-handle]');
    if (handle && e.dataTransfer) {
      var vid = closestCardId(handle);
      if (vid) { e.dataTransfer.setData('text/bi-visual', vid); e.dataTransfer.effectAllowed = 'move'; }
      return;
    }
    var f = e.target.closest && e.target.closest('[data-bi-field]');
    if (f && e.dataTransfer) {
      e.dataTransfer.setData('text/bi-field', JSON.stringify({ id: f.getAttribute('data-bi-field'), role: f.getAttribute('data-bi-field-role') }));
      e.dataTransfer.effectAllowed = 'copy';
    }
  }
  function onDragOver(e) { e.preventDefault(); }
  function onDrop(e) {
    var well = e.target.closest && e.target.closest('[data-bi-well]');
    var cardEl = e.target.closest && e.target.closest('[data-bi-card]');
    var canvasEl = e.target.closest && e.target.closest('[data-bi-canvas]');
    var mv = e.dataTransfer && e.dataTransfer.getData('text/bi-visual');
    var fld = e.dataTransfer && e.dataTransfer.getData('text/bi-field');
    if (well && sel && fld) {
      var parsedW = null;
      try { parsedW = JSON.parse(fld); } catch (err) {}
      if (parsedW) {
        var wv = selVOf();
        if (wv) { dropToWell(sel, well.getAttribute('data-bi-well'), parsedW.id); render(); }
      }
      return;
    }
    if (mv && cardEl) { moveVisual(mv, cardEl.getAttribute('data-bi-card')); render(); return; }
    if (mv && canvasEl && e.target === canvasEl) { moveVisual(mv, null); render(); return; }
    if (fld && cardEl) {
      var vid = cardEl.getAttribute('data-bi-card');
      var pf = null;
      try { pf = JSON.parse(fld); } catch (err) {}
      if (pf) { sel = vid; addField(vid, pf.id, pf.role); render(); }
      return;
    }
    if (fld && canvasEl && e.target === canvasEl) {
      var pf2 = null;
      try { pf2 = JSON.parse(fld); } catch (err) {}
      if (pf2) { addVisual(pf2.role === 'dim' ? 'bar' : 'kpi', pf2.id); render(); }
    }
  }
  function onPointerDown(e) {
    var rz = e.target.closest && e.target.closest('[data-bi-resize]');
    if (!rz) return;
    var cardEl = rz.closest('[data-bi-card]');
    if (!cardEl) return;
    var vid = cardEl.getAttribute('data-bi-card');
    var v = (draft.visuals || []).find(function (x) { return x.id === vid; });
    if (!v) return;
    e.preventDefault(); e.stopPropagation();
    var grid = cardEl.parentElement;
    var colW = grid ? (grid.clientWidth + 10) / 12 : 100;
    var sx = e.clientX, sy = e.clientY, sw = v.w, sh = SH.H[v.h] || 250;
    function move(m) {
      var w = Math.max(2, Math.min(12, Math.round(sw + (m.clientX - sx) / colW)));
      var px = sh + (m.clientY - sy);
      var nh = [1, 2, 3, 4].reduce(function (bk, k) { return Math.abs(SH.H[k] - px) < Math.abs(SH.H[bk] - px) ? k : bk; }, 1);
      patchVisual(vid, { w: w, h: nh });
      // Lightweight live update: patch grid span directly to avoid full re-render storm.
      cardEl.style.gridColumn = 'span ' + w;
    }
    function up() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.userSelect = '';
      render();
    }
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  el.addEventListener('click', onClick);
  el.addEventListener('dblclick', onDblClick);
  el.addEventListener('keydown', onKeyDown);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  el.addEventListener('dragstart', onDragStart);
  el.addEventListener('dragover', onDragOver);
  el.addEventListener('drop', onDrop);
  el.addEventListener('pointerdown', onPointerDown);
  render();

  return function () {
    disposed = true;
    pendingMounts.forEach(function (m) { try { if (m && m.destroy) m.destroy(); } catch (e) {} }); pendingMounts = []; destroys.forEach(function (d) { try { d(); } catch (e) {} });
    destroys = [];
    studio.dispose();
    el.removeEventListener('click', onClick);
    el.removeEventListener('dblclick', onDblClick);
    el.removeEventListener('keydown', onKeyDown);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    el.removeEventListener('dragstart', onDragStart);
    el.removeEventListener('dragover', onDragOver);
    el.removeEventListener('drop', onDrop);
    el.removeEventListener('pointerdown', onPointerDown);
  };
});
