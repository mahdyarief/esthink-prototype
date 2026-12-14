// _bi-studio-shared.js — shared ported helpers for the Analytics Studio BI screens
// (Report Builder, dashboards, pinned dashboard, Model Data, Metric Builder).
// Ports HEAD src/screens/esthink/_ui.jsx (StepBar/Pill/FieldChip), biStore.js
// (useStudio store), BiVisual.jsx (useVisualData/measureOf/cmp, re-rendered with
// local ApexCharts instead of Recharts), and BiModel.jsx's CalcModal.
// Libs: lib/biStudio.js. Loaded by the BI pages via App.load.
(function () {
  'use strict';
  var App = window.App;
  var h = App.h;
  var ui = App.ui;
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };

  // ── studio store (biStore useStudio) ──────────────────────────────────────
  var EVT = 'esthink-bi-studio-change';
  var cache = null;
  function studioGet(B) {
    if (!cache) { try { cache = B.mergeSeed(B.loadStudio()) || B.seedStudio(); } catch (e) { cache = B.seedStudio(); } }
    return cache;
  }
  function createStudio(B, onChange) {
    var listener = function () { if (onChange) onChange(studioGet(B)); };
    window.addEventListener(EVT, listener);
    return {
      get: function () { return studioGet(B); },
      update: function (fn) {
        cache = typeof fn === 'function' ? fn(studioGet(B)) : fn;
        try { B.saveStudio(cache); } catch (e) { /* localStorage unavailable */ }
        window.dispatchEvent(new Event(EVT));
      },
      reset: function () { cache = B.seedStudio(); try { B.saveStudio(cache); } catch (e) {} window.dispatchEvent(new Event(EVT)); },
      dispose: function () { window.removeEventListener(EVT, listener); }
    };
  }
  var DEFAULT_RANGE = { from: '2026-11-01', to: '2026-11-25' };
  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  // ── small shared UI (ported _ui.jsx) ──────────────────────────────────────
  var STEPS = [
    { n: 1, id: 'esthink-admin', params: { _tab: 'sources' }, label: 'Sumber Data', icon: 'Database' },
    { n: 2, id: 'esthink-bi-model', label: 'Model Data', icon: 'Layers' },
    { n: 3, id: 'esthink-bi-builder', label: 'Report Builder', icon: 'PenTool' },
    { n: 4, id: 'esthink-bi-dash', label: 'Dashboard', icon: 'LayoutDashboard' }
  ];
  function pill(text, tone) {
    var c = { ok: 'badge-up', warn: 'badge-warn', bad: 'badge-down', neutral: 'badge-unknown', info: 'badge-info' }[tone || 'neutral'] || 'badge-unknown';
    return h`<span class="badge ${c}">${text}</span>`;
  }
  function stepBar(current) {
    var items = STEPS.map(function (s, i) {
      var on = s.n === current;
      return h`<div style="display:flex;align-items:center;gap:4px"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-step="${s.id}"${s.params ? h` data-bi-step-tab="${s.params._tab}"` : ''}${on ? h` aria-current="step"` : ''} style="color:${on ? 'var(--cyan)' : 'var(--text-300)'};font-weight:${on ? 700 : 500};gap:6px"><span style="width:18px;height:18px;border-radius:9px;display:grid;place-items:center;font-size:10px;background:${on ? 'var(--cyan)' : 'var(--bg-overlay)'};color:${on ? '#fff' : 'var(--text-300)'}">${s.n}</span>${icon(s.icon, 13)}${s.label}</button>${i < 3 ? icon('ChevronRight', 13, { style: 'color:var(--text-300)' }) : ''}</div>`;
    });
    return h`<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:14px;padding:8px 10px;background:var(--bg-elevated);border:1px solid var(--border-dim);border-radius:var(--radius)" aria-label="Alur Analytics Studio">${items}</div>`;
  }
  var KIND_ICON = { date: 'CalendarDays', text: 'Type', number: 'Hash', calc: 'Sigma' };

  function dimName(B, id) { var d = (B.BI_DIMS || []).find(function (x) { return x.id === id; }); return d ? d.label : id; }
  function measureOf(id, measureDefs, calcDefs) {
    return (measureDefs || []).find(function (m) { return m.id === id; })
      || (calcDefs || []).find(function (c) { return c.id === id; })
      || { id: id, label: id, fmt: 'int' };
  }
  function autoTitle(v, measureDefs, calcDefs, B) {
    if (v.type === 'text') return 'Catatan';
    var ms = (v.values || []).map(function (id) { return measureOf(id, measureDefs, calcDefs).label; });
    var ds = (v.axis || []).concat(v.legend || []).map(function (id) { return dimName(B, id); });
    if (!ms.length) return 'Visual baru';
    return ds.length ? ms.join(' & ') + ' per ' + ds.join(' & ') : ms.join(' & ');
  }

  // ── useVisualData port ────────────────────────────────────────────────────
  var H = { 1: 96, 2: 250, 3: 380, 4: 520 };
  var isFlat = function (v) { return ['kpi', 'gauge', 'text'].indexOf(v.type) >= 0 || (v.type === 'funnel' && !(v.axis || []).length); };
  var cmp = function (v, a) { return v != null && (a.op === '>' ? v > a.value : a.op === '>=' ? v >= a.value : a.op === '<' ? v < a.value : v <= a.value); };
  function visualData(B, visual, ctx) {
    var dims = isFlat(visual) ? [] : (visual.axis || []).concat(visual.legend || []);
    var merged = Object.assign({}, ctx.filters || {});
    Object.keys(visual.filters || {}).forEach(function (k) {
      var val = visual.filters[k];
      if (val && val.length) merged[k] = merged[k] && merged[k].length ? merged[k].filter(function (x) { return val.indexOf(x) >= 0; }) : val;
    });
    if (!visual.values || !visual.values.length) return { rows: [], notes: [] };
    var res = B.runQuery({ dims: dims, measures: visual.values, filters: merged, from: ctx.from, to: ctx.to, measureDefs: ctx.measureDefs, calcDefs: ctx.calcDefs });
    var rows = res.rows;
    if (visual.sort && visual.sort !== 'none' && visual.axis && visual.axis[0] && !(visual.legend || []).length && visual.values[0]) {
      var m = visual.values[0];
      rows = rows.slice().sort(visual.sort === 'desc'
        ? function (a, b) { return ((b[m] == null ? -Infinity : b[m]) - (a[m] == null ? -Infinity : a[m])); }
        : function (a, b) { return ((a[m] == null ? Infinity : a[m]) - (b[m] == null ? Infinity : b[m])); });
    }
    if (visual.topN > 0 && !(visual.legend || []).length) rows = rows.slice(0, visual.topN);
    return { rows: rows, notes: res.notes };
  }

  // Pivot: rows per axis value, columns per legend value (first measure).
  function pivot(rows, axis, legend, m) {
    var seriesSet = []; var map = new Map();
    rows.forEach(function (r) {
      var s = String(r[legend]);
      if (seriesSet.indexOf(s) < 0) seriesSet.push(s);
      if (!map.has(r[axis])) { var o = {}; o[axis] = r[axis]; map.set(r[axis], o); }
      map.get(r[axis])[s] = r[m];
    });
    return { data: Array.from(map.values()), series: seriesSet };
  }

  // ── visual body markup (ported BiVisual, Recharts -> DOM/Apex) ────────────
  var BI_COLORS = ['#6366F1', '#0EA5E9', '#F59E0B', '#10B981', '#EF4444', '#8B5CF6', '#14B8A6', '#64748B'];
  function hint(children) {
    return h`<div style="min-height:60px;display:grid;place-items:center;font-size:12px;color:var(--text-300);text-align:center"><div>${children}</div></div>`;
  }
  function dataTable(B, rows, dims, ms, pickAttr) {
    var totals = ms.map(function (m) { return m.fmt === 'pct' ? null : rows.reduce(function (s, r) { return s + (r[m.id] || 0); }, 0); });
    var head = dims.map(function (d) { return h`<th>${dimName(B, d)}</th>`; }).concat(ms.map(function (m) { return h`<th style="text-align:right">${m.label}</th>`; }));
    var body = rows.map(function (r) {
      var cells = dims.map(function (d) { return h`<td style="font-weight:500">${B.dimLabel(d, r[d])}</td>`; })
        .concat(ms.map(function (m) { return h`<td style="text-align:right;font-family:var(--font-mono);font-size:12px">${B.fmtValue(r[m.id], m.fmt)}</td>`; }));
      var rowAttr = dims.length && pickAttr ? h` data-bi-pick-dim="${dims[0]}" data-bi-pick-value="${String(r[dims[0]])}" style="cursor:pointer"` : '';
      return h`<tr${rowAttr}>${cells}</tr>`;
    });
    var totalRow = dims.length ? h`<tr style="font-weight:700;background:var(--bg-overlay)"><td colspan="${dims.length}">Total</td>${totals.map(function (t, i) { return h`<td style="text-align:right;font-family:var(--font-mono);font-size:12px">${t == null ? '' : B.fmtValue(t, ms[i].fmt)}</td>`; })}</tr>` : '';
    return h`<div style="max-height:320px;overflow:auto"><table class="table dtable"><thead><tr>${head}</tr></thead><tbody>${body}${totalRow}</tbody></table></div>`;
  }
  function matrixTable(B, rows, axis, legend, m, pickAttr) {
    if (!legend) return hint(h`Matriks butuh dimensi di <b>Legenda / Kolom</b>.`);
    var cols = Array.from(new Set(rows.map(function (r) { return r[legend]; }))).sort(B.dimSort(legend));
    var p = pivot(rows, axis, legend, m.id);
    var vals = rows.map(function (r) { return r[m.id]; }).filter(function (v) { return v != null; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var bg = function (v) { return v == null ? 'transparent' : 'rgba(99,102,241,' + (0.08 + 0.5 * (hi === lo ? 0 : (v - lo) / (hi - lo))) + ')'; };
    var body = p.data.map(function (r) {
      var rowAttr = pickAttr ? h` data-bi-pick-dim="${axis}" data-bi-pick-value="${String(r[axis])}" style="cursor:pointer"` : '';
      return h`<tr${rowAttr}><td style="font-weight:500">${B.dimLabel(axis, r[axis])}</td>${cols.map(function (c) { return h`<td style="text-align:right;font-family:var(--font-mono);font-size:12px;background:${bg(r[String(c)])}">${B.fmtValue(r[String(c)], m.fmt)}</td>`; })}</tr>`;
    });
    return h`<div style="overflow:auto;max-height:340px"><table class="table dtable"><thead><tr><th>${dimName(B, axis)} \\ ${dimName(B, legend)}</th>${cols.map(function (c) { return h`<th style="text-align:right">${B.dimLabel(legend, c)}</th>`; })}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  function heatmapGrid(B, rows, axis, legend, m, height) {
    if (!legend) return hint(h`Peta panas butuh dimensi di <b>Legenda / Kolom</b>.`);
    var xs = Array.from(new Set(rows.map(function (r) { return r[legend]; }))).sort(B.dimSort(legend));
    var ys = Array.from(new Set(rows.map(function (r) { return r[axis]; })));
    var get = function (y, x) { var found = rows.find(function (r) { return r[axis] === y && r[legend] === x; }); return found ? found[m.id] : undefined; };
    var vals = rows.map(function (r) { return r[m.id]; }).filter(function (v) { return v != null; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var col = function (v) { return v == null ? 'var(--bg-overlay)' : 'rgba(239,68,68,' + (0.1 + 0.8 * (hi === lo ? 0 : (v - lo) / (hi - lo))) + ')'; };
    var cells = [h`<div></div>`].concat(xs.map(function (x) { return h`<div style="text-align:center;color:var(--text-300)">${B.dimLabel(legend, x)}</div>`; }));
    ys.forEach(function (y) {
      cells.push(h`<div style="color:var(--text-200);align-self:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${B.dimLabel(axis, y)}</div>`);
      xs.forEach(function (x) {
        cells.push(h`<div title="${B.dimLabel(axis, y)} · ${B.dimLabel(legend, x)}: ${B.fmtValue(get(y, x), m.fmt)}" style="background:${col(get(y, x))};border-radius:3px;padding:7px 4px;text-align:center;font-family:var(--font-mono);color:var(--text-100)">${B.fmtValue(get(y, x), m.fmt)}</div>`);
      });
    });
    return h`<div style="display:grid;grid-template-columns:150px repeat(${xs.length},1fr);gap:3px;font-size:10.5px;min-height:${Math.max(0, height - 40)}px">${cells}</div>`;
  }
  function gaugeSvg(B, value, m, max, alert, height) {
    if (value == null) return hint('Tidak ada data untuk filter ini.');
    var top = max || Math.max(value * 1.25, (alert && alert.value) || 0) || 1;
    var t = Math.max(0, Math.min(1, value / top)), L = Math.PI * 80;
    var bad = alert && cmp(value, alert);
    var mark = alert && alert.value <= top ? Math.PI * (1 - alert.value / top) : null;
    var markLine = mark != null ? h`<line x1="${100 + 68 * Math.cos(mark)}" y1="${100 - 68 * Math.sin(mark)}" x2="${100 + 92 * Math.cos(mark)}" y2="${100 - 92 * Math.sin(mark)}" stroke="#EF4444" stroke-width="2.5"></line>` : '';
    return h`<div style="height:${Math.max(height, 120)}px;display:grid;place-items:center"><svg viewBox="0 0 200 122" style="width:100%;max-width:300px;max-height:${Math.max(height, 120)}px" role="img" aria-label="${m.label} ${B.fmtValue(value, m.fmt)} dari ${B.fmtValue(top, m.fmt)}"><path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="var(--bg-overlay)" stroke-width="16" stroke-linecap="round"></path><path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="${bad ? '#EF4444' : BI_COLORS[0]}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${t * L} ${L}"></path>${markLine}<text x="100" y="92" text-anchor="middle" style="font-size:24px;font-weight:700;font-family:var(--font-mono);fill:${bad ? '#EF4444' : 'var(--text-100)'}">${B.fmtValue(value, m.fmt)}</text><text x="20" y="118" text-anchor="middle" style="font-size:9px;fill:var(--text-300)">0</text><text x="180" y="118" text-anchor="middle" style="font-size:9px;fill:var(--text-300)">${B.fmtValue(top, m.fmt)}</text>${alert ? h`<text x="100" y="114" text-anchor="middle" style="font-size:9px;fill:${bad ? '#EF4444' : 'var(--text-300)'}">${bad ? 'Melewati' : 'Di dalam'} batas ${alert.op} ${B.fmtValue(alert.value, m.fmt)}</text>` : ''}</svg></div>`;
  }
  function funnelBody(B, stages, fmt, height, pickAttrFor, dimOf) {
    var list = stages.filter(function (s) { return s.value != null; });
    if (!list.length) return hint('Tidak ada data untuk filter ini.');
    var top = Math.max.apply(null, list.map(function (s) { return s.value; })) || 1;
    var rows = list.map(function (s, i) {
      var share = i && list[0].value ? 100 * s.value / list[0].value : null;
      var pa = pickAttrFor ? pickAttrFor(s.key) : '';
      return h`<div${pa} style="display:grid;grid-template-columns:minmax(90px,30%) 1fr 64px;gap:8px;align-items:center;font-size:11.5px;cursor:${pickAttrFor ? 'pointer' : 'default'};opacity:${dimOf(s.key)}"><span style="color:var(--text-200);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${s.label}">${s.label}</span><div style="display:flex;justify-content:center"><div style="width:${Math.max(6, 100 * s.value / top)}%;background:${BI_COLORS[i % BI_COLORS.length]};border-radius:4px;padding:6px 4px;text-align:center;color:#fff;font-family:var(--font-mono);font-weight:600;white-space:nowrap">${B.fmtValue(s.value, s.fmt || fmt)}</div></div><span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300);text-align:right" title="Persentase terhadap tahap pertama">${share == null ? 'awal' : share.toFixed(0) + '%'}</span></div>`;
    });
    return h`<div style="min-height:${height}px;display:flex;flex-direction:column;justify-content:center;gap:5px">${rows}</div>`;
  }
  function denahBody(B, rows, axis, m, alert, height, pickAttr, dimOf) {
    var list = rows.filter(function (r) { return r[m.id] != null; });
    if (!list.length) return hint('Tidak ada data untuk filter ini.');
    var vals = list.map(function (r) { return r[m.id]; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var tone = function (v) { return 0.16 + 0.7 * (hi === lo ? 0.5 : (v - lo) / (hi - lo)); };
    var stacked = axis === 'lantai';
    var items = stacked ? list.slice().reverse() : list;
    var cells = items.map(function (r) {
      var bad = alert && cmp(r[m.id], alert);
      return h`<div${pickAttr ? h` data-bi-pick-dim="${axis}" data-bi-pick-value="${String(r[axis])}"` : ''} title="${B.dimLabel(axis, r[axis])}: ${B.fmtValue(r[m.id], m.fmt)}" style="background:rgba(14,165,233,${tone(r[m.id])});border:${bad ? '2px solid #EF4444' : '1px solid var(--border-dim)'};border-radius:5px;padding:${stacked ? '7px 12px' : '10px 8px'};cursor:pointer;opacity:${dimOf(r[axis])};display:flex;justify-content:space-between;align-items:center;gap:8px;flex-direction:${stacked ? 'row' : 'column'};min-height:${stacked ? 0 : 58}px"><span style="font-size:11.5px;font-weight:600;color:var(--text-100);text-align:center">${B.dimLabel(axis, r[axis])}</span><span style="font-family:var(--font-mono);font-size:12.5px;font-weight:700;color:var(--text-100)">${B.fmtValue(r[m.id], m.fmt)}</span></div>`;
    });
    var wrap = stacked
      ? h`<div style="display:flex;flex-direction:column;gap:3px;width:100%;max-width:460px;margin:0 auto">${cells}</div>`
      : h`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:5px">${cells}</div>`;
    return h`<div style="min-height:${height}px;display:flex;flex-direction:column;justify-content:center">${wrap}<div style="font-size:10px;color:var(--text-300);margin-top:6px;text-align:center">Skematis · warna makin pekat = ${String(m.label).toLowerCase()} makin tinggi</div></div>`;
  }

  // Builds the visual body. opts: {compact, highlight}. Returns {html, chart} where
  // chart (optional) is a spec mounted later by mountCharts via App.ui.chart with
  // pick handling. Non-chart bodies are plain markup with data-bi-pick-* attrs.
  function visualBody(B, visual, ctx, opts) {
    opts = opts || {};
    var data = visualData(B, visual, ctx);
    var rows = data.rows, notes = data.notes;
    var M = function (id) { return measureOf(id, ctx.measureDefs, ctx.calcDefs); };
    var height = opts.compact ? Math.min(H[visual.h] || 250, 200) : (H[visual.h] || 250);
    var axis = (visual.axis || [])[0], legend = (visual.legend || [])[0];
    var m0 = visual.values && visual.values[0] ? M(visual.values[0]) : null;
    var lbl = function (v) { return B.dimLabel(axis, v); };
    var hasPick = !!opts.pickAttr;
    var pickAttr = hasPick ? h` data-bi-pick-attr="1"` : '';
    var dimOf = function (v) { return opts.highlight && opts.highlight.dim === axis && String(opts.highlight.value) !== String(v) ? 0.35 : 1; };

    if (visual.type === 'text') {
      return { html: h`<div style="min-height:${Math.min(height, 60)}px;font-size:12.5px;line-height:1.65;color:var(--text-200);white-space:pre-wrap">${visual.text || h`<span style="color:var(--text-300)">Tulis isi catatan di panel kanan.</span>`}</div>`, notes: notes };
    }
    if (!visual.values || !visual.values.length) return { html: hint(h`Seret ukuran ke <b>Nilai</b> untuk mulai.`), notes: notes };
    if ((B.NO_AXIS_NEEDED || []).indexOf(visual.type) < 0 && !axis) return { html: hint(h`Seret dimensi ke <b>Sumbu</b>.`), notes: notes };
    if (!rows.length) return { html: hint('Tidak ada data untuk filter ini.'), notes: notes };

    if (visual.type === 'kpi') {
      var v = rows[0] ? rows[0][m0.id] : null;
      return { html: h`<div style="height:${height}px;display:flex;flex-direction:column;justify-content:center"><div style="font-size:26px;font-weight:700;font-family:var(--font-mono);color:var(--text-100)">${B.fmtValue(v, m0.fmt)}</div>${visual.alert && v != null ? h`<div style="font-size:11px;margin-top:4px;color:${cmp(v, visual.alert) ? 'var(--down)' : 'var(--up)'}">${cmp(v, visual.alert) ? 'Melewati' : 'Di dalam'} batas alert ${visual.alert.op} ${B.fmtValue(visual.alert.value, m0.fmt)}</div>` : ''}${!visual.alert && m0.desc ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:4px">${m0.desc}</div>` : ''}</div>`, notes: notes };
    }
    if (visual.type === 'gauge') {
      return { html: gaugeSvg(B, rows[0] ? rows[0][m0.id] : null, m0, Number(visual.gaugeMax) || (m0.fmt === 'pct' ? 100 : null), visual.alert, height), notes: notes };
    }
    if (visual.type === 'funnel') {
      var stages = axis
        ? rows.map(function (r) { return { key: r[axis], label: lbl(r[axis]), value: r[m0.id] }; })
        : visual.values.map(M).map(function (m) { return { key: m.id, label: m.label, value: rows[0] ? rows[0][m.id] : null, fmt: m.fmt }; });
      var pickFor = axis ? function (k) { return hasPick ? h` data-bi-pick-dim="${axis}" data-bi-pick-value="${String(k)}"` : ''; } : null;
      return { html: funnelBody(B, stages, m0.fmt, height, pickFor, function (k) { return axis ? dimOf(k) : 1; }), notes: notes };
    }
    if (visual.type === 'denah') return { html: denahBody(B, rows, axis, m0, visual.alert, height, hasPick, dimOf), notes: notes };
    if (visual.type === 'table') return { html: dataTable(B, rows, visual.axis || [], (visual.values || []).map(M), hasPick), notes: notes };
    if (visual.type === 'matrix') return { html: matrixTable(B, rows, axis, legend, m0, hasPick), notes: notes };
    if (visual.type === 'heatmap') return { html: heatmapGrid(B, rows, axis, legend, m0, height), notes: notes };

    // Chart types -> spec consumed by mountChart (Apex via App.ui.chart).
    var spec = { type: visual.type, axis: axis, legend: legend, values: (visual.values || []).slice(), height: height, alert: visual.alert || null, labels: !!visual.labels };
    if (visual.type === 'donut') {
      spec.chartType = 'donut';
      spec.labels = rows.map(function (r) { return String(lbl(r[axis])); });
      spec.series = [rows.map(function (r) { return r[m0.id] == null ? 0 : r[m0.id]; })];
      spec.fmt = m0.fmt;
      spec.pickValues = rows.map(function (r) { return r[axis]; });
    } else if (visual.type === 'scatter') {
      var m1 = visual.values[1] ? M(visual.values[1]) : null;
      if (!m1) return { html: hint(h`Scatter butuh dua ukuran di <b>Nilai</b> (sumbu X dan Y).`), notes: notes };
      spec.chartType = 'scatter';
      spec.series = [{ name: m0.label, data: rows.map(function (r) { return { x: r[m0.id], y: r[m1.id] }; }) }];
      spec.fmt = m1.fmt; spec.fmtX = m0.fmt;
      spec.pickValues = rows.map(function (r) { return r[axis]; });
      spec.pointLabels = rows.map(function (r) { return String(lbl(r[axis])); });
    } else {
      var hasLegend = legend && ['bar', 'stacked', 'line', 'area'].indexOf(visual.type) >= 0;
      var cdata = rows;
      var seriesMeta = (visual.values || []).map(M).map(function (m) { return { key: m.id, name: m.label, fmt: m.fmt }; });
      if (hasLegend) {
        var p = pivot(rows, axis, legend, m0.id);
        cdata = p.data;
        seriesMeta = p.series.map(function (s) { return { key: s, name: B.dimLabel(legend, s), fmt: m0.fmt }; });
      }
      spec.chartType = visual.type === 'hbar' ? 'bar' : visual.type === 'combo' ? 'combo' : visual.type;
      spec.horizontal = visual.type === 'hbar';
      spec.stacked = visual.type === 'stacked';
      spec.categories = cdata.map(function (r) { return String(lbl(r[axis])); });
      spec.pickValues = cdata.map(function (r) { return r[axis]; });
      spec.fmt = seriesMeta.length ? seriesMeta[0].fmt : 'int';
      spec.fmt0 = seriesMeta[0] ? seriesMeta[0].fmt : 'int';
      spec.fmt1 = seriesMeta[1] ? seriesMeta[1].fmt : spec.fmt;
      spec.series = seriesMeta.map(function (s) {
        var out = { name: s.name, data: cdata.map(function (r) { var val = r[s.key]; return val == null ? 0 : val; }) };
        if (visual.type === 'combo') {
          var idx = seriesMeta.indexOf(s);
          out.type = idx === 0 ? 'bar' : 'line';
          out.yAxis = idx === 0 ? 0 : 1;
          out.color = idx === 0 ? BI_COLORS[0] : BI_COLORS[2];
        }
        return out;
      });
      spec.alertValue = visual.alert ? visual.alert.value : null;
      spec.height = visual.type === 'hbar' ? Math.max(height, cdata.length * 26 + 30) : height;
    }
    spec.pickAttr = hasPick;
    spec.dimOf = dimOf;
    spec.axis = axis;
    return { html: h`<div data-bi-chart-host></div>`, chart: spec, notes: notes };
  }

  function withNotes(body, notes) {
    if (!notes || !notes.length) return body.html;
    return h`<div>${body.html}<div style="font-size:10.5px;color:var(--warn);margin-top:4px">⚠ ${notes.join('; ')} — nilainya tidak bisa dipecah menurut dimensi itu.</div></div>`;
  }

  // Mounts one Apex chart spec into hostEl (App.ui.chart). Pick: App.ui.chart exposes
  // no click events, so pick is wired by a host-level click listener by the caller
  // via data-bi-pick-value mapping (index-based: caller reads series index).
  // We register the pick index mapping on the host element dataset instead:
  // hostEl._biChartSpec = spec; clicks resolve via the guest handler below.
  var B_ref = null;
  // Chart hardening (owned-file side of the NaN console errors):
  // - never hand ApexCharts a non-finite data point (scatter nulls, calc
  //   division results) — ApexCharts turns those into NaN widths/transforms;
  // - never mount while the host is detached or zero-width (navigating away
  //   or a mobile grid column can leave a host at width 0): wait for a real
  //   width, and cancel the wait when the caller destroys the mount. This
  //   complements the zero-width guard inside js/ui/charts.js (not owned here).
  function finiteOr(v, fallback) {
    var n = typeof v === 'string' ? parseFloat(v) : v;
    return (typeof n === 'number' && isFinite(n)) ? n : fallback;
  }
  function sanitizeSpec(spec) {
    var out = Object.assign({}, spec);
    if (spec.chartType === 'scatter') {
      out.series = (spec.series || []).map(function (s) {
        return { name: s.name, data: (s.data || []).filter(function (p) { return p && isFinite(p.x) && isFinite(p.y); }).map(function (p) { return { x: p.x, y: p.y }; }) };
      });
    } else if (spec.chartType === 'donut') {
      out.series = [(spec.series[0] || []).map(function (v) { return finiteOr(v, 0); })];
    } else {
      out.series = (spec.series || []).map(function (s) {
        var cp = { name: s.name, data: (s.data || []).map(function (v) { return finiteOr(v, 0); }) };
        if (s.type) cp.type = s.type;
        if (s.yAxis != null) cp.yAxis = s.yAxis;
        if (s.color) cp.color = s.color;
        return cp;
      });
    }
    return out;
  }
  function specHasPoints(spec) {
    if (spec.chartType === 'donut') return (spec.series[0] || []).some(function (v) { return isFinite(v) && v !== 0; });
    return (spec.series || []).some(function (s) { return (s.data || []).length > 0; });
  }
  function waitForHostWidth(hostEl, state) {
    return new Promise(function (resolve) {
      var finished = false, rafId = null, observer = null;
      var wasConnected = !!(hostEl && hostEl.isConnected);
      function finish(v) {
        if (finished) return;
        finished = true;
        if (rafId != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
        rafId = null;
        if (observer) { observer.disconnect(); observer = null; }
        resolve(v);
      }
      state.cancelWait = function () { finish(false); };
      function check() {
        if (state.dead) { finish(false); return; }
        if (hostEl.isConnected) wasConnected = true;
        if (hostEl.isConnected && hostEl.clientWidth > 0) { finish(true); return; }
        if (wasConnected && !hostEl.isConnected) { finish(false); return; }
        rafId = requestAnimationFrame(check);
      }
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(function () {
          if (state.dead) finish(false);
          else if (hostEl.isConnected && hostEl.clientWidth > 0) finish(true);
          else if (wasConnected && !hostEl.isConnected) finish(false);
        });
        try { observer.observe(hostEl); } catch (e) { observer.disconnect(); observer = null; }
      }
      rafId = requestAnimationFrame(check);
    });
  }
  function mountChart(hostEl, spec, onPick) {
    if (!B_ref && hostEl && hostEl._biB) B_ref = hostEl._biB;
    if (!hostEl || !spec) return Promise.resolve(null);
    spec = sanitizeSpec(spec);
    hostEl._biChartSpec = spec;
    hostEl._biChartPick = onPick || null;
    var state = { dead: false, cancelWait: null };
    if (!specHasPoints(spec)) {
      var emptyP = Promise.resolve(function () {});
      emptyP.destroy = function () { state.dead = true; };
      return emptyP;
    }
    // Highlight dimming for single-series charts is approximated by opacity on
    // the host (Apex per-point colors are out of kit scope).
    var opts;
    if (spec.chartType === 'donut') {
      opts = { type: 'donut', height: spec.height, series: spec.series[0], labels: spec.labels, colors: BI_COLORS, legend: true };
    } else if (spec.chartType === 'scatter') {
      var yf = function (v) { return B_ref ? B_ref.fmtValue(v, spec.fmt) : v; };
      opts = { type: 'scatter', height: spec.height, series: spec.series, colors: BI_COLORS, legend: false, yFormatter: yf };
    } else if (spec.chartType === 'combo') {
      var f0 = function (v) { return B_ref ? B_ref.fmtValue(v, spec.fmt0 || spec.fmt) : v; };
      var f1 = function (v) { return B_ref ? B_ref.fmtValue(v, spec.fmt1 || spec.fmt) : v; };
      opts = { type: 'combo', height: spec.height, categories: spec.categories, series: spec.series, colors: BI_COLORS, yFormatter: f0, yaxis: [
        { labels: { style: { fontSize: '9px', colors: 'var(--text-300)' }, formatter: f0 } },
        { opposite: true, labels: { style: { fontSize: '9px', colors: 'var(--text-300)' }, formatter: f1 } }
      ] };
    } else {
      var yf2 = function (v) { return B_ref ? B_ref.fmtValue(v, spec.fmt) : v; };
      opts = { type: spec.chartType, height: spec.height, categories: spec.categories, series: spec.series, colors: BI_COLORS, stacked: !!spec.stacked, horizontal: !!spec.horizontal, legend: spec.series.length > 1, yFormatter: yf2 };
    }
    var innerDestroy = null;
    var _p = waitForHostWidth(hostEl, state).then(function (ok) {
      if (!ok || state.dead) return function () {};
      var chartPromise = ui.chart(hostEl, opts);
      chartPromise.then(function (d) { innerDestroy = d; if (state.dead && d) { try { d(); } catch (e) {} } }).catch(function () {});
      return chartPromise;
    });
    // Flatten: resolve to the inner destroy fn when available.
    var _r = _p.then(function (destroy) {
      if (state.dead || hostEl._biDead) { try { if (destroy) destroy(); } catch (e) {} if (innerDestroy) { try { innerDestroy(); } catch (e) {} } return function () {}; }
      try {
        var inst = hostEl.querySelector && null;
      } catch (e) { /* noop */ }
      wireHostPick(hostEl, spec, onPick);
      var combined = function () { try { if (destroy) destroy(); } catch (e) {} try { if (innerDestroy) innerDestroy(); } catch (e) {} };
      innerDestroy = combined;
      return combined;
    }).catch(function () { return null; });
    _r.destroy = function () { state.dead = true; hostEl._biDead = true; if (state.cancelWait) { try { state.cancelWait(); } catch (e) {} } try { if (_p.destroy) _p.destroy(); } catch (e) {} try { if (innerDestroy) innerDestroy(); } catch (e) {} };
    return _r;
  }
  function wireHostPick(hostEl, spec, onPick) {
    if (hostEl._biPickWired) return;
    hostEl._biPickWired = true;
    hostEl.addEventListener('click', function (e) {
      if (!onPick) return;
      var rect = hostEl.getBoundingClientRect();
      if (!rect.width) return;
      var idx = -1;
      if (spec.chartType === 'donut' || spec.chartType === 'scatter') {
        // nearest point by x fraction
        var frac = (e.clientX - rect.left) / rect.width;
        idx = Math.max(0, Math.min(spec.pickValues.length - 1, Math.round(frac * (spec.pickValues.length - 1))));
      } else {
        // category index by x fraction over plot area (approx: full width)
        var frac2 = (e.clientX - rect.left) / rect.width;
        idx = Math.max(0, Math.min(spec.pickValues.length - 1, Math.floor(frac2 * spec.pickValues.length)));
      }
      if (idx >= 0 && spec.pickValues[idx] != null) onPick(spec.axis, spec.pickValues[idx]);
    });
  }

  // ── Slicers (ported from BiBuilder) ───────────────────────────────────────
  // state: { range, site, slicerVals }; callbacks: { onRange, onSite, onSlicerVals, onAddSlicer }
  function slicersHtml(B, draft, state, cbs, opts) {
    opts = opts || {};
    var siteDim = opts.siteDim;
    var slicers = draft.slicers || [];
    var extra = slicers.filter(function (s) { return ['outlet', 'tanggal', siteDim].indexOf(s) < 0; });
    var siteLabel = dimName(B, siteDim).toLowerCase();
    var siteOpts = [h`<option value="all">Semua ${siteLabel}</option>`].concat(B.distinctValues(siteDim).map(function (v) { return h`<option value="${String(v)}"${state.site === String(v) ? h` selected` : ''}>${B.dimLabel(siteDim, v)}</option>`; }));
    var extraControls = extra.map(function (dim) {
      var cur = (state.slicerVals[dim] || [])[0] || '';
      var so = [h`<option value="">Semua ${dimName(B, dim).toLowerCase()}</option>`].concat(B.distinctValues(dim).map(function (v) { return h`<option value="${String(v)}"${cur === String(v) ? h` selected` : ''}>${B.dimLabel(dim, v)}</option>`; }));
      return h`<select aria-label="${dimName(B, dim)}" data-bi-extra="${dim}" class="select" style="width:160px;padding:5px 8px">${so}</select>`;
    });
    var addControl = opts.readOnly ? '' : h`<select aria-label="Tambah slicer" data-bi-add-slicer class="select" style="width:130px;padding:5px 8px"><option value="">+ Slicer</option>${(opts.dims || B.BI_DIMS).filter(function (d) { return slicers.indexOf(d.id) < 0 && d.id !== siteDim && ['tanggal', 'bulan'].indexOf(d.id) < 0; }).map(function (d) { return h`<option value="${d.id}">${d.label}</option>`; })}</select>`;
    return h`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex:1">${icon('Filter', 13, { style: 'color:var(--text-300)' })}<select aria-label="${dimName(B, siteDim)}" data-bi-site class="select" style="width:200px;padding:5px 8px">${siteOpts}</select><input type="date" aria-label="Dari" data-bi-from value="${state.range.from}" max="${state.range.to}" class="input" style="width:138px;padding:5px 8px"><span style="color:var(--text-300)">–</span><input type="date" aria-label="Sampai" data-bi-to value="${state.range.to}" min="${state.range.from}" max="2026-11-25" class="input" style="width:138px;padding:5px 8px">${extraControls}${addControl}</div>`;
  }

  // ── CalcModal (ported from BiModel.jsx) ───────────────────────────────────
  // openCalcModal({options, onSave}) ; options: measures+calcs [{id,label}]
  function openCalcModal(o) {
    var f = { label: '', a: 'pendapatan', op: '/', b: 'kwh', scale: 1, fmt: 'idr' };
    var L = function (id) { var found = (o.options || []).find(function (x) { return x.id === id; }); return found ? found.label : id; };
    function desc() {
      var opSym = { '/': '÷', '-': '−', '+': '+', '*': '×' }[f.op] || f.op;
      return L(f.a) + ' ' + opSym + ' ' + L(f.b) + (+f.scale !== 1 ? ' × ' + f.scale : '');
    }
    function body() {
      var optsA = (o.options || []).map(function (opt) { return h`<option value="${opt.id}"${f.a === opt.id ? h` selected` : ''}>${opt.label}</option>`; });
      var optsB = (o.options || []).map(function (opt) { return h`<option value="${opt.id}"${f.b === opt.id ? h` selected` : ''}>${opt.label}</option>`; });
      var optsOp = ['/', '-', '+', '*'].map(function (op) { return h`<option value="${op}"${f.op === op ? h` selected` : ''}>${op}</option>`; });
      var optsFmt = [['idr', 'Rupiah'], ['pct', 'Persen'], ['int', 'Angka bulat'], ['dec', 'Desimal']].map(function (pair) { return h`<option value="${pair[0]}"${f.fmt === pair[0] ? h` selected` : ''}>${pair[1]}</option>`; });
      return h`<div style="display:grid;grid-template-columns:1fr 80px 1fr;gap:0 10px">${ui.field({ label: 'Nama', required: true, span: 3, control: h`<input data-calc-field="label" value="${f.label}" placeholder="mis. Pendapatan per kWh" class="input">` })}${ui.field({ label: 'Ukuran A', span: 1, control: h`<select data-calc-field="a" class="select">${optsA}</select>` })}${ui.field({ label: 'Operasi', span: 1, control: h`<select data-calc-field="op" class="select">${optsOp}</select>` })}${ui.field({ label: 'Ukuran B', span: 1, control: h`<select data-calc-field="b" class="select">${optsB}</select>` })}${ui.field({ label: 'Dikali', span: 1, hint: '100 untuk persen', control: h`<input data-calc-field="scale" type="number" value="${f.scale}" class="input">` })}${ui.field({ label: 'Format', span: 2, control: h`<select data-calc-field="fmt" class="select">${optsFmt}</select>` })}</div><div style="font-size:12px;background:var(--bg-overlay);padding:10px;border-radius:6px;font-family:var(--font-mono)">${f.label || 'Ukuran baru'} = ${desc()}</div>`;
    }
    function footer() {
      return (!f.label.trim() ? h`<button type="button" class="btn-sm-outline" data-calc-cancel>Batal</button><button type="button" class="btn-sm" data-calc-save disabled>Simpan</button>` : h`<button type="button" class="btn-sm-outline" data-calc-cancel>Batal</button><button type="button" class="btn-sm" data-calc-save>Simpan</button>`);
    }
    var handle = ui.modal.open({
      title: 'Ukuran hitung baru', sub: 'Gabungkan dua ukuran dengan satu operasi', width: 560, onClose: (o.onClose||null),
      body: body(), footer: footer()
    });
    handle.el.addEventListener('input', function (e) {
      var t = e.target.closest && e.target.closest('[data-calc-field]');
      if (!t) return;
      f[t.getAttribute('data-calc-field')] = t.value;
      handle.setBody(body());
      handle.setFooter(footer());
      var again = handle.el.querySelector('[data-calc-field="' + t.getAttribute('data-calc-field') + '"]');
      if (again) { again.focus(); try { again.setSelectionRange(again.value.length, again.value.length); } catch (err) {} }
    });
    handle.el.addEventListener('change', function (e) {
      var t = e.target.closest && e.target.closest('[data-calc-field]');
      if (!t) return;
      f[t.getAttribute('data-calc-field')] = t.value;
      handle.setBody(body());
      handle.setFooter(footer());
    });
    handle.el.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-calc-cancel]')) { handle.close(); }
      else if (e.target.closest && e.target.closest('[data-calc-save]') && f.label.trim()) {
        handle.close();
        o.onSave(Object.assign({}, f, { scale: +f.scale }));
      }
    });
    return handle;
  }

  // ── VisualCard (ported from BiBuilder, minus drag/resize wiring handled by page) ──
  // opts: {ctx, selected, readOnly, cross, tools, onPick(dim,value), onSelect(),
  //        onDup(), onDel(), onAlert(), onResizeStart(e), ins, drillOn, path, next, onToggleIns, onToggleDrill, onDrillUp}
  function visualCardHtml(B, v, ctx, o3) {
    o3 = o3 || {};
    var I = o3.iconFor ? o3.iconFor(v.type) : 'Hash';
    var title = v.title || autoTitle(v, ctx.measureDefs, ctx.calcDefs, B);
    var tools = o3.readOnly || o3.selected;
    var drills = o3.path || [];
    var curDimLabel = dimName(B, o3.curDim || (v.axis || [])[0] || '');
    var nextLabel = dimName(B, o3.next || o3.curDim || '');
    var headerBits = [];
    headerBits.push(o3.readOnly ? '' : icon('GripVertical', 12, { style: 'color:var(--text-300);flex-shrink:0;margin-left:-4px' }));
    headerBits.push(icon(I, 13, { style: 'color:var(--text-300);flex-shrink:0' }));
    headerBits.push(h`<div style="font-weight:700;font-size:12.5px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${title}</div>`);
    if (v.alert) headerBits.push(pill('Alert ' + v.alert.op + ' ' + v.alert.value, 'bad'));
    if (o3.next || drills.length) {
      headerBits.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px" aria-pressed="${o3.drillOn ? 'true' : 'false'}" title="${o3.drillOn ? 'Mode drill aktif: klik nilai untuk masuk ke tingkat berikutnya' : 'Drill-down: ' + curDimLabel + ' → ' + nextLabel}" aria-label="Mode drill-down" data-bi-card-action="drill">${icon('ArrowDownToLine', 12)}</button>`);
    }
    if (tools && v.type !== 'text') headerBits.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px" title="AI Insight" aria-label="AI Insight" data-bi-card-action="insight">${icon('Sparkles', 12)}</button>`);
    if (tools && o3.onAlert && v.type !== 'text') headerBits.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px" title="Buat alert dari visual ini" aria-label="Buat alert" data-bi-card-action="alert">${icon('BellPlus', 12)}</button>`);
    if (tools && !o3.readOnly) {
      headerBits.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px" title="Duplikat" aria-label="Duplikat" data-bi-card-action="dup">${icon('Copy', 12)}</button>`);
      headerBits.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px" title="Hapus" aria-label="Hapus visual" data-bi-card-action="del">${icon('Trash2', 12)}</button>`);
    }
    var drillPathHtml = drills.length ? h`<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:11px;margin-bottom:6px;color:var(--text-200)"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:1px 6px;font-size:11px" aria-label="Naik satu tingkat" data-bi-card-action="drill-up">${icon('CornerLeftUp', 11)} Naik</button>${drills.map(function (p) { return h`<span>${dimName(B, p.dim)}: <b>${B.dimLabel(p.dim, p.value)}</b> ›</span>`; })}<span style="color:var(--cyan);font-weight:600">${curDimLabel}</span></div>` : '';
    var insHtml = o3.ins ? h`<div style="font-size:11.5px;background:rgba(139,92,246,.08);border-radius:6px;padding:6px 8px;margin-bottom:6px;color:var(--text-200)">${icon('Sparkles', 11, { style: 'color:#8B5CF6' })} ${o3.insightText || 'Belum cukup data untuk insight.'}</div>` : '';
    var ev = o3.effectiveVisual || v;
    var body = visualBody(B, ev, ctx, { pickAttr: !!o3.onPick, highlight: o3.cross || null });
    var bodyHtml = withNotes(body, body.notes);
    var resizeHtml = (!o3.readOnly && o3.onResizeStart) ? h`<div data-bi-resize role="separator" aria-label="Ubah ukuran visual" title="Tarik untuk mengubah ukuran" style="position:absolute;right:2px;bottom:2px;width:16px;height:16px;cursor:nwse-resize;touch-action:none;background:linear-gradient(135deg,transparent 0 50%,var(--text-300) 50% 60%,transparent 60% 72%,var(--text-300) 72% 82%,transparent 82%);border-radius:3px;opacity:${o3.selected ? 0.9 : 0.45}"></div>` : '';
    return {
      html: h`<div class="card px-[15px] py-[15px]" data-bi-card="${v.id}" style="grid-column:span ${v.w};min-width:0;position:relative;cursor:${o3.readOnly ? 'default' : 'pointer'};outline:${o3.selected ? '2px solid var(--cyan)' : 'none'};outline-offset:1px"><div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;cursor:${o3.readOnly ? 'default' : 'grab'}"${o3.readOnly ? '' : h` draggable="true" data-bi-drag-handle title="Geser untuk memindahkan visual"`}><span style="display:flex;align-items:center;gap:6px">${headerBits}</span></div>${drillPathHtml}${insHtml}<div data-bi-card-body>${bodyHtml}</div>${resizeHtml}</div>`,
      chartSpec: body.chart || null,
      effectiveVisual: ev
    };
  }


  // ── StudioPlus screens (HEAD StudioPlus.jsx: DataPrep / PipelineMonitor /
  // Lineage / Explore). One mount fn so the four thin page files stay small.
  var PIPE_SEED = [{ id: 'pl-energi', name: 'Energi per outlet (Retail)', table: 'energy', schedule: 'Setiap hari 03:00', steps: [{ kind: 'aggregate', by: 'outlet_id', sum: 'kwh' }] }];
  var RUNS = [
    { pipe: 'Energi per outlet (Retail)', at: '30 Nov 2026 03:00', dur: '42 dtk', input: 180, output: 6, rej: 0, status: 'Sukses' },
    { pipe: 'Energi per outlet (Retail)', at: '29 Nov 2026 03:00', dur: '39 dtk', input: 174, output: 6, rej: 0, status: 'Sukses' },
    { pipe: 'Target penjualan bulanan', at: '29 Nov 2026 09:14', dur: '12 dtk', input: 72, output: 68, rej: 4, status: 'Sukses dengan penolakan' },
    { pipe: 'Absensi staf (HRIS)', at: '29 Nov 2026 02:00', dur: '—', input: 0, output: 0, rej: 0, status: 'Gagal', error: 'Koneksi PostgreSQL HRIS timeout setelah 30 dtk' },
    { pipe: 'Absensi staf (HRIS)', at: '28 Nov 2026 02:00', dur: '1 mnt 4 dtk', input: 540, output: 540, rej: 0, status: 'Sukses' }
  ];
  function applySteps(rows, steps) {
    var out = rows, rejected = 0;
    (steps || []).forEach(function (s) {
      if (s.kind === 'filter' && s.col && s.val !== '') { var before = out.length; out = out.filter(function (r) { return String(r[s.col]) === String(s.val); }); rejected += before - out.length; }
      if (s.kind === 'derive' && s.name && s.a && s.b) out = out.map(function (r) { var n = Object.assign({}, r); n[s.name] = Number(r[s.b]) ? Math.round(Number(r[s.a]) / Number(r[s.b]) * 100) / 100 : null; return n; });
      if (s.kind === 'aggregate' && s.by && s.sum) {
        var g = new Map();
        out.forEach(function (r) { var k = r[s.by]; var cur = g.get(k) || {}; cur[s.by] = k; cur[s.sum] = (cur[s.sum] || 0) + (Number(r[s.sum]) || 0); cur.rows = (cur.rows || 0) + 1; g.set(k, cur); });
        out = Array.from(g.values());
      }
    });
    return { out: out, rejected: rejected };
  }

  function mountStudioPlus(el, ctx, mode) {
    var B = ctx._B; B_ref = B;
    var studio = createStudio(B, function () { if (!suppress) render(); });
    var suppress = false, destroyed = false;
    var sel = null, upload = null, focus = null;
    var dsId = null, rowDim = 'outlet', colDim = '', measure = 'pendapatan', outlets = [];
    function update(fn) { suppress = true; studio.update(fn); suppress = false; }
    function setPipes(fn) {
      update(function (s) {
        var pipes = s.pipelines || clone(PIPE_SEED);
        var next = fn(clone(pipes));
        return Object.assign({}, s, { pipelines: next });
      });
    }
    function patchPipe(patchFn) {
      var st0 = studio.get(); var id = sel;
      setPipes(function (ps) { return ps.map(function (x) { return x.id === id ? patchFn(x) : x; }); });
      void st0;
    }
    function fmtNum(v) { return v == null ? '—' : (typeof v === 'number' ? v.toLocaleString('id-ID') : String(v)); }

    function renderPrep() {
      var st = studio.get();
      var pipes = st.pipelines && st.pipelines.length ? st.pipelines : PIPE_SEED;
      if (!sel || !pipes.some(function (x) { return x.id === sel; })) sel = pipes[0].id;
      var p = pipes.find(function (x) { return x.id === sel; }) || pipes[0];
      var table = B.BI_TABLES[p.table];
      var cols = table ? table.columns.map(function (c) { return c.name; }) : [];
      var applied = applySteps(table ? table.rows || [] : [], p.steps || []);
      var outCols = applied.out[0] ? Object.keys(applied.out[0]) : cols;
      var STEP_KINDS = [['filter', 'Filter baris', 'Filter'], ['aggregate', 'Agregasi', 'Group'], ['derive', 'Kolom turunan', 'Calculator']];
      var colOpts = function (cur) { return [h`<option value="">kolom…</option>`].concat(cols.map(function (c) { return h`<option value="${c}"${cur === c ? h` selected` : ''}>${c}</option>`; })); };
      var stepHtml = (p.steps || []).map(function (s, i) {
        var meta = STEP_KINDS.find(function (k) { return k[0] === s.kind; }) || STEP_KINDS[0];
        var ctrl = '';
        if (s.kind === 'filter') ctrl = h`<select aria-label="Kolom filter" data-bi-prep-step="${i}" data-bi-prep-field="col" class="select">${colOpts(s.col || '')}</select><span style="font-size:12px">=</span><input aria-label="Nilai filter" data-bi-prep-step="${i}" data-bi-prep-field="val" value="${s.val || ''}" placeholder="nilai" class="input" style="width:140px">`;
        else if (s.kind === 'derive') ctrl = h`<input aria-label="Nama kolom" data-bi-prep-step="${i}" data-bi-prep-field="name" value="${s.name || ''}" placeholder="nama kolom" class="input" style="width:130px"><span style="font-size:12px">=</span><select aria-label="Pembilang" data-bi-prep-step="${i}" data-bi-prep-field="a" class="select">${colOpts(s.a || '')}</select><span style="font-size:12px">÷</span><select aria-label="Penyebut" data-bi-prep-step="${i}" data-bi-prep-field="b" class="select">${colOpts(s.b || '')}</select>`;
        else ctrl = h`<span style="font-size:12px">kelompokkan per</span><select aria-label="Kelompok" data-bi-prep-step="${i}" data-bi-prep-field="by" class="select">${colOpts(s.by || '')}</select><span style="font-size:12px">jumlahkan</span><select aria-label="Kolom dijumlahkan" data-bi-prep-step="${i}" data-bi-prep-field="sum" class="select">${colOpts(s.sum || '')}</select>`;
        return h`<div class="card px-[12px] py-[10px]" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${i + 1}</span>${icon(meta[2], 13, { style: 'color:var(--cyan)' })}<span style="font-size:12px;font-weight:600;min-width:110px">${meta[1]}</span>${ctrl}<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" aria-label="Hapus langkah" data-bi-prep-delstep="${i}" style="margin-left:auto;color:var(--down)">${icon('Trash2', 12)}</button></div>`;
      });
      var tableOpts = Object.values(B.BI_TABLES || {}).map(function (t) { return h`<option value="${t.id}"${p.table === t.id ? h` selected` : ''}>${t.label}</option>`; });
      var schedOpts = ['Manual', 'Setiap jam', 'Setiap hari 03:00', 'Saat data baru masuk'].map(function (x) { return h`<option value="${x}"${p.schedule === x ? h` selected` : ''}>${x}</option>`; });
      var addBtns = STEP_KINDS.map(function (k) { return h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-prep-addstep="${k[0]}">${icon(k[2], 12)} ${k[1]}</button>`; });
      el.innerHTML = String(ui.esthinkPage({
        title: 'Data Preparation', domain: 'Analytics Studio',
        subtitle: 'Unggah dataset dan susun langkah transformasi tanpa coding: filter, kolom turunan, agregasi. Pratinjau sampel langsung.',
        body: h`<div>${ui.inlineNotice({ tone: 'info', body: 'Hasil pipeline menjadi dataset di dalam tenant ESTHINK dan tercatat di lineage. Tidak ada penulisan balik ke sistem sumber.' })}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:14px 0">
            <select aria-label="Pilih pipeline" data-bi-prep-pipe class="select">${pipes.map(function (x) { return h`<option value="${x.id}"${p.id === x.id ? h` selected` : ''}>${x.name}</option>`; })}</select>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-prep-new>${icon('Plus', 12)} Pipeline baru</button>
            <label class="btn-sm-outline" data-variant="outline" data-size="sm" style="cursor:pointer">${icon('Upload', 12)} Unggah dataset (CSV/XLSX)<input type="file" accept=".csv,.xlsx" data-bi-prep-upload style="display:none"></label>
            ${upload ? h`<span style="font-size:11.5px;color:var(--text-300)">${upload.name} · ${Math.max(1, Math.round(upload.size / 1024))} KB · validasi skema: lulus (prototipe)</span>` : ''}
          </div>
          ${ui.sectionCard({ title: 'Pengaturan pipeline', body: h`<div style="display:grid;grid-template-columns:2fr 1.5fr 1.5fr;gap:0 8px">
            ${ui.field({ label: 'Nama', span: 1, control: h`<input aria-label="Nama pipeline" data-bi-prep-name value="${p.name}" class="input">` })}
            ${ui.field({ label: 'Tabel sumber', span: 1, control: h`<select aria-label="Tabel sumber" data-bi-prep-table class="select">${tableOpts}</select>` })}
            ${ui.field({ label: 'Jadwal', span: 1, control: h`<select aria-label="Jadwal" data-bi-prep-schedule class="select">${schedOpts}</select>` })}
          </div>` })}
          ${ui.sectionCard({ title: 'Langkah transformasi', sub: 'Dijalankan berurutan dari atas', style: 'margin-top:14px', body: h`<div style="display:grid;gap:8px">${(p.steps || []).length ? stepHtml : h`<div style="font-size:12px;color:var(--text-300)">Belum ada langkah. Tambahkan dari tombol di bawah.</div>`}<div style="display:flex;gap:6px;flex-wrap:wrap">${addBtns}</div></div>` })}
          ${ui.sectionCard({ title: 'Pratinjau sampel', sub: applied.out.length + ' baris keluar · ' + applied.rejected + ' baris tersaring', style: 'margin-top:14px', body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr>${outCols.map(function (c) { return h`<th>${c}</th>`; })}</tr></thead><tbody>${applied.out.slice(0, 8).map(function (r) { return h`<tr>${outCols.map(function (c) { return h`<td style="font-family:var(--font-mono);font-size:11.5px">${fmtNum(r[c])}</td>`; })}</tr>`; })}</tbody></table></div>` })}
        </div>`
      }));
    }

    function renderPipeline() {
      var failed = RUNS.filter(function (r) { return r.status === 'Gagal'; }).length;
      var rejected = RUNS.reduce(function (a, r) { return a + r.rej; }, 0);
      var rows = RUNS.map(function (r) {
        var col = r.status === 'Gagal' ? 'var(--down)' : r.rej ? 'var(--warn)' : 'var(--up)';
        return h`<div class="card px-[14px] py-[11px]" style="border-left:3px solid ${col};display:grid;grid-template-columns:1.6fr 1.2fr 0.8fr 1.4fr 1.2fr;gap:10px;align-items:center;font-size:12px"><span style="font-weight:600">${r.pipe}</span><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${r.at}</span><span style="color:var(--text-300)">${r.dur}</span><span style="font-family:var(--font-mono)">in ${r.input} · out ${r.output} · tolak ${r.rej}</span><span style="color:${col};font-weight:600">${r.status}${r.error ? h`<div style="font-size:10.5px;font-weight:400;color:var(--text-300)">${r.error}</div>` : ''}</span></div>`;
      });
      el.innerHTML = String(ui.esthinkPage({
        title: 'Pipeline Monitor', domain: 'Analytics Studio',
        subtitle: 'Riwayat eksekusi pipeline, jumlah baris masuk/keluar/ditolak, dan kegagalan',
        body: h`<div>${failed > 0 ? ui.inlineNotice({ tone: 'warn', body: failed + ' eksekusi gagal dalam 3 hari terakhir. Kegagalan otomatis membuat alert ke pemilik pipeline.' }) : ''}
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:14px 0">
            ${ui.kpiCard({ label: 'Eksekusi (3 hari)', value: RUNS.length, icon: 'Play' })}
            ${ui.kpiCard({ label: 'Gagal', value: failed, tone: failed ? 'down' : 'up' })}
            ${ui.kpiCard({ label: 'Baris ditolak', value: rejected, tone: 'warn', sub: 'dapat diunduh untuk diperbaiki' })}
          </div>
          <div style="display:grid;gap:8px">${rows}</div>
        </div>`
      }));
    }

    function renderLineage() {
      var st = studio.get();
      var N = [], E = [];
      (st.sources || []).forEach(function (s) { N.push({ id: 's:' + s.id, col: 0, label: s.name }); (s.tables || []).forEach(function (t) { E.push(['s:' + s.id, 't:' + t]); }); });
      Object.values(B.BI_TABLES || {}).forEach(function (t) { N.push({ id: 't:' + t.id, col: 1, label: t.label }); });
      (st.datasets || []).forEach(function (d) { N.push({ id: 'd:' + d.id, col: 2, label: d.name }); (d.tables || []).forEach(function (t) { E.push(['t:' + t, 'd:' + d.id]); }); });
      (st.measures || []).forEach(function (m) { N.push({ id: 'm:' + m.id, col: 3, label: m.label }); var ds = (st.datasets || []).find(function (d) { return (d.tables || []).indexOf(m.table) >= 0; }) || (st.datasets || [])[0]; if (ds) E.push(['d:' + ds.id, 'm:' + m.id]); E.push(['t:' + m.table, 'm:' + m.id]); });
      (st.calcs || []).forEach(function (c) { N.push({ id: 'm:' + c.id, col: 3, label: c.label, calc: true }); E.push(['m:' + c.a, 'm:' + c.id]); E.push(['m:' + c.b, 'm:' + c.id]); });
      (st.dashboards || []).forEach(function (d) { (d.visuals || []).forEach(function (v, i) { var id = 'w:' + d.id + ':' + i; N.push({ id: id, col: 4, label: (v.title || autoTitle(v, st.measures, st.calcs, B)) + ' · ' + String(d.name).split('·')[0].trim() }); (v.values || []).forEach(function (m) { E.push(['m:' + m, id]); }); }); });
      var related = null;
      if (focus) {
        related = new Set([focus]); var up = [focus], down = [focus];
        while (up.length) { var x = up.pop(); E.filter(function (e) { return e[1] === x; }).forEach(function (e) { if (!related.has(e[0])) { related.add(e[0]); up.push(e[0]); } }); }
        while (down.length) { var y = down.pop(); E.filter(function (e) { return e[0] === y; }).forEach(function (e) { if (!related.has(e[1])) { related.add(e[1]); down.push(e[1]); } }); }
      }
      var COLS = [['Sumber', 'Database'], ['Tabel', 'Table2'], ['Dataset', 'Layers'], ['Metrik', 'Sigma'], ['Widget', 'LayoutDashboard']];
      var colsHtml = COLS.map(function (cc, ci) {
        var nodes = N.filter(function (n) { return n.col === ci; }).map(function (n) {
          var on = !related || related.has(n.id);
          return h`<button type="button" data-bi-lineage-node="${n.id}" style="text-align:left;padding:7px 9px;border-radius:6px;border:1px solid ${n.id === focus ? 'var(--cyan)' : 'var(--border-dim)'};background:${n.id === focus ? 'var(--bg-overlay)' : 'var(--bg-surface)'};opacity:${on ? 1 : 0.25};cursor:pointer;font-size:11.5px;color:var(--text-100)">${n.label}${n.calc ? h`<span style="font-size:9.5px;color:var(--text-300)"> · turunan</span>` : ''}</button>`;
        });
        return h`<div><div style="font-size:10.5px;font-weight:700;color:var(--text-300);letter-spacing:.05em;text-transform:uppercase;margin-bottom:6px">${icon(cc[1], 11)} ${cc[0]}</div><div style="display:grid;gap:6px">${nodes}</div></div>`;
      });
      el.innerHTML = String(ui.esthinkPage({
        title: 'Lineage Explorer', domain: 'Analytics Studio',
        subtitle: 'Telusuri asal angka: sumber → tabel → dataset → metrik → widget. Klik satu simpul untuk menyorot jalurnya.',
        body: h`<div>${focus ? h`<div style="margin-bottom:10px"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-lineage-clear>Hapus sorotan</button></div>` : ''}<div style="display:grid;grid-template-columns:repeat(5,minmax(150px,1fr));gap:10px;overflow-x:auto">${colsHtml}</div></div>`
      }));
    }

    function renderExplore() {
      var st = studio.get();
      var datasets = st.datasets || [];
      if (!datasets.length) { el.innerHTML = String(ui.emptyState({ icon: 'Layers', title: 'Belum ada model data' })); return; }
      if (!dsId || !datasets.some(function (d) { return d.id === dsId; })) dsId = datasets[0].id;
      var ds = datasets.find(function (d) { return d.id === dsId; }) || datasets[0];
      var F = B.fieldsOf(ds, st.measures, st.calcs);
      var all = (F.measures || []).concat((F.calcs || []).filter(function (c) { return (c.status || 'Certified') === 'Certified'; }));
      if (!all.some(function (x) { return x.id === measure; })) measure = all[0] ? all[0].id : '';
      if (!F.dims.some(function (d) { return d.id === rowDim; })) rowDim = ds.siteDim;
      var rg = ds.range || DEFAULT_RANGE;
      var siteDimObj = (B.BI_DIMS || []).find(function (d) { return d.id === ds.siteDim; }) || { label: 'Site' };
      var m = all.find(function (x) { return x.id === measure; }) || null;
      var res = { rows: [], notes: [] };
      try { res = B.runQuery({ dims: [rowDim, colDim].filter(Boolean), measures: measure ? [measure] : [], filters: outlets.length ? Object.assign({}, Object.fromEntries([[ds.siteDim, outlets]])) : {}, from: rg.from, to: rg.to, measureDefs: st.measures, calcDefs: st.calcs }); } catch (e) { res = { rows: [], notes: [] }; }
      var rows = res.rows || [], notes = res.notes || [];
      var colVals = colDim ? Array.from(new Set(rows.map(function (r) { return r[colDim]; }))) : [];
      var rowVals = Array.from(new Set(rows.map(function (r) { return r[rowDim]; })));
      var dimLbl = function (id) { var d = (B.BI_DIMS || []).find(function (x) { return x.id === id; }); return d ? d.label : id; };
      var cell = function (rv, cv) { var f = rows.find(function (r) { return r[rowDim] === rv && (!colDim || r[colDim] === cv); }); return f ? f[measure] : undefined; };
      var dsOpts = datasets.map(function (d) { return h`<option value="${d.id}"${ds.id === d.id ? h` selected` : ''}>${d.domain ? d.domain + ' · ' : ''}${d.name}</option>`; });
      var rowOpts = F.dims.map(function (d) { return h`<option value="${d.id}"${rowDim === d.id ? h` selected` : ''}>${d.label}</option>`; });
      var colOpts2 = [h`<option value="">— tidak ada —</option>`].concat(F.dims.filter(function (d) { return d.id !== rowDim; }).map(function (d) { return h`<option value="${d.id}"${colDim === d.id ? h` selected` : ''}>${d.label}</option>`; }));
      var measOpts = all.map(function (x) { return h`<option value="${x.id}"${measure === x.id ? h` selected` : ''}>${x.label}</option>`; });
      var siteVals = [];
      try { siteVals = B.distinctValues(ds.siteDim); } catch (e) { siteVals = []; }
      var siteOpts = [h`<option value="">Semua ${String(siteDimObj.label).toLowerCase()}</option>`].concat(siteVals.map(function (v) { return h`<option value="${String(v)}"${outlets[0] != null && String(outlets[0]) === String(v) ? h` selected` : ''}>${v}</option>`; }));
      var head = [dimLbl(rowDim)].concat(colDim ? colVals.map(function (v) { return B.dimLabel(colDim, v); }) : [m ? m.label : '']);
      var bodyRows = rowVals.map(function (rv) { return [B.dimLabel(rowDim, rv)].concat(colDim ? colVals.map(function (cv) { var c = cell(rv, cv); return c == null ? '' : c; }) : [ (function () { var c = cell(rv); return c == null ? '' : c; })() ]); });
      window.__biExploreCsv = function () {
        var lines = [head].concat(bodyRows).map(function (r) { return r.map(function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; }).join(','); });
        var blob = new Blob([lines.join('\n')], { type: 'text/csv' });
        var a = document.createElement('a'); var url = URL.createObjectURL(blob);
        a.href = url; a.download = 'explore.csv'; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      };
      var title = (m ? m.label : '') + ' per ' + dimLbl(rowDim) + (colDim ? ' × ' + dimLbl(colDim) : '');
      el.innerHTML = String(ui.esthinkPage({
        title: 'Explore', domain: 'Analytics Studio',
        subtitle: 'Pivot dan drill ad-hoc di atas metrik ter-govern. Ekspor mengikuti hak akses (keamanan baris per site).',
        body: h`<div>${ui.inlineNotice({ tone: 'info', body: 'Hanya ukuran dasar dan metrik turunan berstatus <b>Certified</b> yang tersedia di sini.' })}
          <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin:14px 0">
            <label style="font-size:11px;color:var(--text-300)">Model data<select aria-label="Model data" data-bi-explore-ds class="select" style="display:block;margin-top:4px">${dsOpts}</select></label>
            <label style="font-size:11px;color:var(--text-300)">Baris<select aria-label="Dimensi baris" data-bi-explore-row class="select" style="display:block;margin-top:4px">${rowOpts}</select></label>
            <label style="font-size:11px;color:var(--text-300)">Kolom<select aria-label="Dimensi kolom" data-bi-explore-col class="select" style="display:block;margin-top:4px">${colOpts2}</select></label>
            <label style="font-size:11px;color:var(--text-300)">Ukuran<select aria-label="Ukuran" data-bi-explore-measure class="select" style="display:block;margin-top:4px">${measOpts}</select></label>
            <label style="font-size:11px;color:var(--text-300)">${siteDimObj.label}<select aria-label="Filter ${siteDimObj.label}" data-bi-explore-site class="select" style="display:block;margin-top:4px">${siteOpts}</select></label>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-explore-export style="margin-left:auto">${icon('Download', 12)} Ekspor CSV</button>
          </div>
          ${notes.length ? ui.inlineNotice({ tone: 'warn', body: notes.join(' · ') }) : ''}
          ${ui.sectionCard({ title: title, sub: rg.from + ' – ' + rg.to, style: notes.length ? 'margin-top:12px' : '', body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>${dimLbl(rowDim)}</th>${colDim ? colVals.map(function (v) { return h`<th style="text-align:right">${B.dimLabel(colDim, v)}</th>`; }) : h`<th style="text-align:right">${m ? m.label : ''}</th>`}</tr></thead><tbody>${rowVals.map(function (rv) { return h`<tr><td>${B.dimLabel(rowDim, rv)}</td>${(colDim ? colVals : [null]).map(function (cv) { return h`<td style="font-family:var(--font-mono);text-align:right">${B.fmtValue(cell(rv, cv), m ? m.fmt : 'int')}</td>`; })}</tr>`; })}</tbody></table></div>` })}
        </div>`
      }));
    }

    function render() {
      if (destroyed) return;
      if (mode === 'prep') renderPrep();
      else if (mode === 'pipeline') renderPipeline();
      else if (mode === 'lineage') renderLineage();
      else renderExplore();
    }
    function onClick(e) {
      var t = e.target;
      var newPipe = t.closest && t.closest('[data-bi-prep-new]');
      if (newPipe) { var id = 'pl-' + Date.now().toString(36); setPipes(function (ps) { return ps.concat([{ id: id, name: 'Pipeline baru', table: 'transactions', schedule: 'Manual', steps: [] }]); }); sel = id; render(); return; }
      var addStep = t.closest && t.closest('[data-bi-prep-addstep]');
      if (addStep) { var kind = addStep.getAttribute('data-bi-prep-addstep'); patchPipe(function (x) { return Object.assign({}, x, { steps: (x.steps || []).concat([{ kind: kind }]) }); }); render(); return; }
      var delStep = t.closest && t.closest('[data-bi-prep-delstep]');
      if (delStep) { var di = +delStep.getAttribute('data-bi-prep-delstep'); patchPipe(function (x) { return Object.assign({}, x, { steps: (x.steps || []).filter(function (_s, j) { return j !== di; }) }); }); render(); return; }
      var nodeBtn = t.closest && t.closest('[data-bi-lineage-node]');
      if (nodeBtn) { var nid = nodeBtn.getAttribute('data-bi-lineage-node'); focus = nid === focus ? null : nid; render(); return; }
      if (t.closest && t.closest('[data-bi-lineage-clear]')) { focus = null; render(); return; }
      if (t.closest && t.closest('[data-bi-explore-export]') && window.__biExploreCsv) { window.__biExploreCsv(); return; }
    }
    function onChange(e) {
      var t = e.target;
      if (t.matches && t.matches('[data-bi-prep-pipe]')) { sel = t.value; render(); return; }
      if (t.matches && t.matches('[data-bi-prep-name]')) { patchPipe(function (x) { return Object.assign({}, x, { name: t.value }); }); return; }
      if (t.matches && t.matches('[data-bi-prep-table]')) { patchPipe(function (x) { return Object.assign({}, x, { table: t.value, steps: [] }); }); render(); return; }
      if (t.matches && t.matches('[data-bi-prep-schedule]')) { patchPipe(function (x) { return Object.assign({}, x, { schedule: t.value }); }); return; }
      if (t.matches && t.matches('[data-bi-prep-upload]')) { var f = t.files && t.files[0]; if (f) { upload = { name: f.name, size: f.size }; render(); } t.value = ''; return; }
      var stepEl = t.closest && t.closest('[data-bi-prep-step]');
      if (stepEl) { var idx = +stepEl.getAttribute('data-bi-prep-step'); var fld = stepEl.getAttribute('data-bi-prep-field'); var v = t.value; patchPipe(function (x) { return Object.assign({}, x, { steps: (x.steps || []).map(function (y, j) { return j === idx ? Object.assign({}, y, Object.assign({}, Object.fromEntries([[fld, v]]))) : y; }) }); }); render(); return; }
      if (t.matches && t.matches('[data-bi-explore-ds]')) {
        var st0 = studio.get(); var d = (st0.datasets || []).find(function (x) { return x.id === t.value; });
        dsId = t.value;
        if (d) { var f2 = B.fieldsOf(d, st0.measures, st0.calcs); rowDim = d.siteDim; colDim = ''; measure = f2.measures[0] ? f2.measures[0].id : ''; outlets = []; }
        render(); return;
      }
      if (t.matches && t.matches('[data-bi-explore-row]')) { rowDim = t.value; render(); return; }
      if (t.matches && t.matches('[data-bi-explore-col]')) { colDim = t.value; render(); return; }
      if (t.matches && t.matches('[data-bi-explore-measure]')) { measure = t.value; render(); return; }
      if (t.matches && t.matches('[data-bi-explore-site]')) { outlets = t.value ? [t.value] : []; render(); return; }
    }
    function onInput(e) {
      var t = e.target;
      var stepEl = t.closest && t.closest('[data-bi-prep-step]');
      if (stepEl) { var idx = +stepEl.getAttribute('data-bi-prep-step'); var fld = stepEl.getAttribute('data-bi-prep-field'); var v = t.value; patchPipe(function (x) { return Object.assign({}, x, { steps: (x.steps || []).map(function (y, j) { return j === idx ? Object.assign({}, y, Object.assign({}, Object.fromEntries([[fld, v]]))) : y; }) }); }); return; }
      if (t.matches && t.matches('[data-bi-prep-name]')) { patchPipe(function (x) { return Object.assign({}, x, { name: t.value }); }); }
    }
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    el.addEventListener('input', onInput);
    render();
    return function () {
      destroyed = true;
      studio.dispose();
      el.removeEventListener('click', onClick);
      el.removeEventListener('change', onChange);
      el.removeEventListener('input', onInput);
      delete window.__biExploreCsv;
    };
  }

  window.__biStudio = {
    createStudio: createStudio,
    DEFAULT_RANGE: DEFAULT_RANGE,
    clone: clone,
    STEPS: STEPS,
    pill: pill,
    stepBar: stepBar,
    KIND_ICON: KIND_ICON,
    dimName: dimName,
    measureOf: measureOf,
    autoTitle: autoTitle,
    H: H,
    cmp: cmp,
    isFlat: isFlat,
    visualData: visualData,
    visualBody: visualBody,
    withNotes: withNotes,
    mountChart: mountChart,
    setB: function (B) { B_ref = B; },
    slicersHtml: slicersHtml,
    openCalcModal: openCalcModal,
    visualCardHtml: visualCardHtml,
    mountStudioPlus: mountStudioPlus,
    BI_COLORS: BI_COLORS
  };
})();
