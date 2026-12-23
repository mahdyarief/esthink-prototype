// bi-studio.js — shared ported helpers for the Analytics Studio BI screens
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
  var cache = null, cacheScope = '__none__';
  function studioScopeKeyOf(B) {
    // Kunci scope yang sama dengan yang dipakai biStudio (loadStudio/saveStudio),
    // dibangun dari window.App.state — supaya cache di sini dan storage sepakat.
    try {
      var st = (window.App && window.App.state) || null;
      if (!st) return null;
      var auth = st.auth || {};
      var email = String(auth.email || '').trim().toLowerCase();
      var role = String(auth.esthinkRole || auth.role || st.role || '').trim().toLowerCase();
      var support = st.support || null, tenant = st.tenant || null;
      var tenantPart = String((support && (support.tenantId != null ? support.tenantId : support.tenantName)) || (tenant && (tenant.id != null ? tenant.id : tenant.name)) || st.tenantName || auth.tenant || '').trim();
      var outlets = Array.isArray(auth.outlets) ? auth.outlets.map(function (v) { return String(v).trim(); }).filter(Boolean).sort() : [];
      if (!email || !role || !tenantPart) return null;
      var enc = function (v) { return encodeURIComponent(String(v)).replace(/%/g, '-'); };
      return 'esthink_bi_studio_v1:' + enc(tenantPart) + ':' + enc(email) + ':' + enc(role) + ':' + enc(outlets.join(','));
    } catch (e) { return null; }
  }
  function syncIfNeeded(B, state) {
    if (B && typeof B.syncModelTables === 'function') { try { B.syncModelTables(state); } catch (e) { /* ignore */ } }
  }
  function studioGet(B) {
    var scope = studioScopeKeyOf(B);
    if (scope !== cacheScope) { cache = null; cacheScope = scope; }
    if (!cache) { try { cache = B.mergeSeed(B.loadStudio() || {}) || B.seedStudio(); } catch (e) { cache = B.seedStudio(); } }
    syncIfNeeded(B, cache);
    return cache;
  }
  function createStudio(B, onChange) {
    var listener = function (e) {
      if (e && e.detail && e.detail.external) { cache = null; cacheScope = '__none__'; }
      if (onChange) onChange(studioGet(B));
    };
    var storageListener = function (e) {
      if (!e) return;
      if (e.key !== null && String(e.key).indexOf('esthink_bi_studio_v1') !== 0) return;
      cache = null;
      if (onChange) { try { onChange(studioGet(B)); } catch (err) {} }
    };
    window.addEventListener(EVT, listener);
    window.addEventListener('storage', storageListener);
    return {
      get: function () { return studioGet(B); },
      update: function (fn) {
        var scope = studioScopeKeyOf(B);
        if (scope !== cacheScope) { cache = null; cacheScope = scope; }
        var cur = studioGet(B);
        var next = typeof fn === 'function' ? fn(cur) : fn;
        if (next && typeof next === 'object' && Object.prototype.hasOwnProperty.call(next, 'ok')) {
          if (next.ok === false) {
            try { syncIfNeeded(B, cur); } catch (e) {}
            try {
              if (ui && typeof ui.toast === 'function') ui.toast('error', next.reason || 'Penyimpanan penuh atau tidak tersedia — perubahan terakhir tidak tersimpan.');
            } catch (e) {}
            return false;
          }
          next = Object.assign({}, next);
          delete next.ok;
        }
        if (B && typeof B.reconcileSharedDefinitions === 'function') { try { next = B.reconcileSharedDefinitions(next); } catch (e) {} }
        if (studioScopeKeyOf(B) !== scope) { cache = null; cacheScope = studioScopeKeyOf(B); return false; }
        syncIfNeeded(B, next);
        var ok = false;
        try { ok = B.saveStudio(next) !== false; } catch (e) { ok = false; }
        if (!ok) {
          try { syncIfNeeded(B, cache); } catch (e) {}
          try { if (ui && typeof ui.toast === 'function') ui.toast('error', 'Penyimpanan penuh atau tidak tersedia — perubahan terakhir tidak tersimpan.'); } catch (e) {}
          return false;
        }
        cache = next;
        window.dispatchEvent(new Event(EVT));
        return true;
      },
      reset: function () {
        var scope = studioScopeKeyOf(B);
        var next = B.mergeSeed({}) || B.seedStudio();
        var ok = false;
        try { ok = B.saveStudio(next) !== false; } catch (e) { ok = false; }
        if (!ok) {
          try { if (ui && typeof ui.toast === 'function') ui.toast('error', 'Penyimpanan penuh atau tidak tersedia — perubahan terakhir tidak tersimpan.'); } catch (e) {}
          return false;
        }
        cache = next; cacheScope = scope; syncIfNeeded(B, cache);
        window.dispatchEvent(new Event(EVT));
        return true;
      },
      dispose: function () {
        window.removeEventListener(EVT, listener);
        window.removeEventListener('storage', storageListener);
      }
    };
  }
  var DEFAULT_RANGE = { from: '2026-11-01', to: '2026-11-25' };
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  var OUTLET_CODE_FALLBACK = { 'OUT-01': 'Kelapa Gading Flagship', 'OUT-04': 'Kopi Lumbung Kemang' };
  var outletMasterNames = null;
  (function loadOutletMaster() {
    try {
      if (!(window.App && typeof window.App.lib === 'function')) return;
      window.App.lib('lib/esthinkData.js').then(function (D) {
        if (!D || !Array.isArray(D.OUTLETS)) return;
        outletMasterNames = {};
        D.OUTLETS.forEach(function (o) {
          if (!o || !o.name) return;
          [o.id, o.code, o.name].filter(Boolean).forEach(function (k) {
            outletMasterNames[String(k).trim().toLowerCase()] = o.name;
          });
        });
        try { window.dispatchEvent(new Event(EVT)); } catch (e) {}
      }).catch(function () {});
    } catch (e) {}
  })();
  function normalizeOutletKey(v) {
    return String(v == null ? '' : v).trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
  }
  function outletKeysFor(B, rawVal) {
    var out = [];
    function add(v) {
      if (v == null) return;
      var trimmed = String(v).trim();
      if (!trimmed) return;
      var norm = normalizeOutletKey(trimmed);
      if (norm && out.indexOf(norm) < 0) out.push(norm);
      var low = trimmed.toLowerCase();
      if (out.indexOf(low) < 0) out.push(low);
    }
    var raw = String(rawVal == null ? '' : rawVal).trim();
    if (!raw) return out;
    add(raw);
    var alias = OUTLET_CODE_FALLBACK[raw.toUpperCase()];
    if (alias) add(alias);
    var master = outletMasterNames && outletMasterNames[raw.toLowerCase()];
    if (master) add(master);
    ((B && B.BI_OUTLETS) || []).forEach(function (o) {
      if (!o) return;
      if (normalizeOutletKey(o.outlet_id) === normalizeOutletKey(raw) || normalizeOutletKey(o.outlet) === normalizeOutletKey(raw)) {
        add(o.outlet); add(o.outlet_id);
      }
    });
    return out;
  }
  function scopedOutlets(B, ds) {
    try {
      var scope = B && typeof B.scopeOf === 'function' ? B.scopeOf() : null;
      if (scope && scope.all === true) return { scoped: false, values: null };
      if (scope && scope.all === false) {
        var siteDim = ds && ds.siteDim;
        var allowed = [];
        if (siteDim) {
          try { allowed = (B.distinctValues(siteDim) || []).slice(); } catch (e) { allowed = []; }
        }
        return { scoped: true, values: allowed };
      }
    } catch (e) { /* terus ke cadangan lama */ }
    try {
      var stt = (window.App && window.App.state) || {};
      var auth = stt.auth || {};
      var role = String(auth.esthinkRole || auth.role || stt.role || '').trim().toLowerCase();
      var raw = Array.isArray(auth.outlets) ? auth.outlets.map(function (v) { return String(v).trim(); }).filter(Boolean) : [];
      var scoped = role === 'outlet_mgr' || raw.length > 0;
      if (!scoped) return { scoped: false, values: null };
      var siteDim = ds && ds.siteDim;
      var allowed = [];
      if (siteDim) {
        var distinct = [];
        try { distinct = B.distinctValues(siteDim) || []; } catch (e) { distinct = []; }
        raw.forEach(function (v) {
          var keys = outletKeysFor(B, v);
          distinct.forEach(function (dv) {
            var norm = normalizeOutletKey(dv);
            var low = String(dv).trim().toLowerCase();
            if (keys.indexOf(norm) >= 0 || keys.indexOf(low) >= 0) {
              if (allowed.indexOf(dv) < 0) allowed.push(dv);
            }
          });
        });
      }
      return { scoped: true, values: allowed };
    } catch (e) { return { scoped: true, values: [] }; }
  }

  (function injectBiMobileCss() {
    try {
      if (document.getElementById('bi-studio-mobile-css')) return;
      var style = document.createElement('style');
      style.id = 'bi-studio-mobile-css';
      style.textContent =
        '@media (max-width:600px){' +
        '.bi-prep-settings{grid-template-columns:minmax(0,1fr)!important}' +
        '.bi-prep-settings>*{min-width:0!important;max-width:100%!important}' +
        '.bi-prep-settings .input,.bi-prep-settings .select{width:100%!important;max-width:100%!important;box-sizing:border-box}' +
        '.bi-mon-row{grid-template-columns:minmax(0,1fr)!important}' +
        '.bi-mon-row>*{min-width:0!important}' +
        '[data-bi-card]{grid-column:span 12 / span 12!important}' +
        '[data-bi-card][data-bi-vis="kpi"]{grid-column:span 6 / span 6!important}' +
        '[data-bi-card][data-bi-vis="kpi"] [data-bi-card-body]>div>div:first-child{font-size:20px!important;overflow-wrap:anywhere}' +
        '.bi-explore-filters>label{min-width:0!important;max-width:100%!important;flex:1 1 100%!important}' +
        '.bi-explore-filters .select{width:100%!important;max-width:100%!important;box-sizing:border-box}' +
        '}';
      (document.head || document.documentElement).appendChild(style);
    } catch (e) {}
  })();

  // ── small shared UI (ported _ui.jsx) ──────────────────────────────────────
  var STEPS = [
    { n: 1, id: 'esthink-admin', params: { _tab: 'sources' }, label: 'Sumber Data', icon: 'Database' },
    {
      n: 2, label: 'Siapkan data', icon: 'FileSearch', options: [
        { id: 'esthink-bi-question', label: 'Question', icon: 'FileSearch' },
        { id: 'esthink-bi-prep', label: 'Data Preparation', icon: 'Filter' }
      ]
    },
    {
      n: 3, label: 'Model & Metrik', icon: 'Layers', options: [
        { id: 'esthink-bi-model', label: 'Model Data', icon: 'Layers' },
        { id: 'esthink-bi-metric', label: 'Metric Builder', icon: 'Sigma' }
      ]
    },
    { n: 4, id: 'esthink-bi-builder', params: { newReport: 1 }, label: 'Report Builder', icon: 'PenTool' },
    { n: 5, id: 'esthink-bi-dash', label: 'Dashboard', icon: 'LayoutDashboard' }
  ];
  (function wireReportBuilderStep() {
    try {
      if (window.__biStepBuilderWired) return;
      window.__biStepBuilderWired = true;
      document.addEventListener('click', function (e) {
        var b = e.target && e.target.closest && e.target.closest('[data-bi-step="esthink-bi-builder"]');
        if (!b) return;
        if (b.getAttribute('aria-current') === 'step') return;
        e.preventDefault();
        e.stopPropagation();
        if (window.App && typeof window.App.navigate === 'function') window.App.navigate('esthink-bi-builder', { newReport: 1 });
      }, true);
    } catch (e) {}
  })();
  function pill(text, tone) {
    var c = { ok: 'badge-up', warn: 'badge-warn', bad: 'badge-down', neutral: 'badge-unknown', info: 'badge-info' }[tone || 'neutral'] || 'badge-unknown';
    return h`<span class="badge ${c}">${text}</span>`;
  }
  function stepBar(current) {
    var items = STEPS.map(function (s, i) {
      var on = s.n === current;
      var num = h`<span style="width:18px;height:18px;border-radius:9px;display:grid;place-items:center;font-size:10px;background:${on ? 'var(--cyan)' : 'var(--bg-overlay)'};color:${on ? '#fff' : 'var(--text-300)'}">${s.n}</span>`;
      var parts = [];
      if (s.options) {
        parts.push(h`<span style="display:inline-flex;align-items:center;gap:5px;color:${on ? 'var(--cyan)' : 'var(--text-300)'};font-weight:${on ? 700 : 500};font-size:12px">${icon(s.icon, 13)}${s.label}</span>`);
        s.options.forEach(function (t) {
          parts.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-step="${t.id}" style="color:var(--text-300);font-weight:500;gap:5px;padding:2px 7px;border:1px solid var(--border-dim);border-radius:6px">${icon(t.icon, 12)}${t.label}</button>`);
        });
      } else {
        var tabAttr = s.params && s.params._tab != null ? h` data-bi-step-tab="${s.params._tab}"` : '';
        parts.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-step="${s.id}"${tabAttr}${on ? h` aria-current="step"` : ''} style="color:${on ? 'var(--cyan)' : 'var(--text-300)'};font-weight:${on ? 700 : 500};gap:6px">${icon(s.icon, 13)}${s.label}</button>`);
      }
      var ch = i < STEPS.length - 1 ? icon('ChevronRight', 13, { style: 'color:var(--text-300)' }) : '';
      return h`<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">${num}${parts}${ch}</div>`;
    });
    return h`<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:14px;padding:8px 10px;background:var(--bg-elevated);border:1px solid var(--border-dim);border-radius:var(--radius)" aria-label="Alur Analytics Studio">${items}</div>`;
  }
  function syncStudioLib() {
    try { return App.libSync('lib/biStudio.js'); } catch (e) { return B_ref; }
  }
  function scopeOf(user) {
    var B = syncStudioLib();
    try { return B && typeof B.scopeOf === 'function' ? B.scopeOf(user) : { all: false, outlets: [], names: [] }; }
    catch (e) { return { all: false, outlets: [], names: [] }; }
  }
  function can(userOrAction, action) {
    var B = syncStudioLib();
    try { return B && typeof B.can === 'function' ? !!B.can(userOrAction, action) : false; }
    catch (e) { return false; }
  }
  function guardPage(el, aksi, B) {
    var lib = B || syncStudioLib();
    var ok = false;
    try { ok = lib && typeof lib.can === 'function' ? !!lib.can(aksi) : false; } catch (e) { ok = false; }
    if (ok) return true;
    try {
      el.innerHTML = String(ui.esthinkPage({
        title: 'Tidak ada akses', domain: 'Analytics Studio',
        subtitle: 'Peran akun aktif tidak memiliki akses ke halaman ini',
        body: h`<div data-bi-no-access="1">${ui.emptyState({ icon: 'ShieldOff', title: 'Tidak ada akses', hint: 'Peran akun aktif tidak memiliki akses ke halaman ini. Kembali ke Dashboard untuk melanjutkan.', action: h`<a href="#/esthink-bi-dash" class="btn-sm" data-bi-go-dashboard>${icon('LayoutDashboard', 11)} Ke Dashboard</a>` })}</div>`
      }));
    } catch (e) { try { el.textContent = 'Tidak ada akses.'; } catch (e2) {} }
    return false;
  }
  var KIND_ICON = { date: 'CalendarDays', text: 'Type', number: 'Hash', calc: 'Sigma' };

  function dimName(B, id) { var d = (B.BI_DIMS || []).find(function (x) { return x.id === id; }); return d ? d.label : id; }
  function measureOf(id, measureDefs, calcDefs) {
    return (measureDefs || []).find(function (m) { return m.id === id; })
      || (calcDefs || []).find(function (c) { return c.id === id; })
      || { id: id, label: 'Metrik sudah dihapus', fmt: 'int' };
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
    if (res.denied) return { rows: [], notes: [], denied: true };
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
    if (data.denied) return { html: hint('Anda tidak memiliki akses ke data widget ini'), notes: [], denied: true };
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
    var missingVal = (visual.values || []).some(function (id) { return !valueDefExists(ctx, id); });
    if (missingVal) return { html: hint('Metrik sudah dihapus.'), notes: notes };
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
  function valueDefOf(ctx, id) {
    if (!ctx) return null;
    return (ctx.measureDefs || []).find(function (m) { return m && m.id === id; })
      || (ctx.calcDefs || []).find(function (c) { return c && c.id === id; })
      || null;
  }
  function valueDefExists(ctx, id) { return !!valueDefOf(ctx, id); }
  function valueStatusOf(ctx, id) {
    var d = valueDefOf(ctx, id);
    if (!d) return 'missing';
    return d.status || 'Certified';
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
      return h`<div style="display:grid;grid-template-columns:1fr 80px 1fr;gap:0 10px">${ui.field({ label: 'Nama', required: true, span: 3, id: 'calc-label', control: h`<input id="calc-label" aria-label="Nama ukuran hitung baru" data-calc-field="label" value="${f.label}" placeholder="mis. Pendapatan per kWh" class="input">` })}${ui.field({ label: 'Ukuran A', span: 1, id: 'calc-a', control: h`<select id="calc-a" aria-label="Ukuran A ukuran hitung baru" data-calc-field="a" class="select">${optsA}</select>` })}${ui.field({ label: 'Operasi', span: 1, id: 'calc-op', control: h`<select id="calc-op" aria-label="Operasi ukuran hitung baru" data-calc-field="op" class="select">${optsOp}</select>` })}${ui.field({ label: 'Ukuran B', span: 1, id: 'calc-b', control: h`<select id="calc-b" aria-label="Ukuran B ukuran hitung baru" data-calc-field="b" class="select">${optsB}</select>` })}${ui.field({ label: 'Dikali', span: 1, id: 'calc-scale', hint: '100 untuk persen', control: h`<input id="calc-scale" aria-label="Pengali skala ukuran hitung baru" data-calc-field="scale" type="number" value="${f.scale}" class="input">` })}${ui.field({ label: 'Format', span: 2, id: 'calc-fmt', control: h`<select id="calc-fmt" aria-label="Format ukuran hitung baru" data-calc-field="fmt" class="select">${optsFmt}</select>` })}</div><div style="font-size:12px;background:var(--bg-overlay);padding:10px;border-radius:6px;font-family:var(--font-mono)">${f.label || 'Ukuran baru'} = ${desc()}</div>`;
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
    var ev = o3.effectiveVisual || v;
    var body = visualBody(B, ev, ctx, { pickAttr: !!o3.onPick, highlight: o3.cross || null });
    var denied = !!body.denied;
    var I = o3.iconFor ? o3.iconFor(v.type) : 'Hash';
    var title = denied ? 'Widget tanpa akses' : (v.title || autoTitle(v, ctx.measureDefs, ctx.calcDefs, B));
    var tools = o3.readOnly || o3.selected;
    var drills = o3.path || [];
    var curDimLabel = dimName(B, o3.curDim || (v.axis || [])[0] || '');
    var nextLabel = dimName(B, o3.next || o3.curDim || '');
    var headerBits = [];
    headerBits.push(o3.readOnly ? '' : icon('GripVertical', 12, { style: 'color:var(--text-300);flex-shrink:0;margin-left:-4px' }));
    headerBits.push(icon(I, 13, { style: 'color:var(--text-300);flex-shrink:0' }));
    var hasDraftMetric = !denied && (v.values || []).some(function (id) { return valueStatusOf(ctx, id) === 'Draft'; });
    headerBits.push(h`<div style="font-weight:700;font-size:12.5px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${title}</div>`);
    if (hasDraftMetric) headerBits.push(h`<span class="badge badge-warn" data-bi-widget-draft="1" title="Widget memakai metrik berstatus Draft">Draft</span>`);
    if (v.alert && !denied) headerBits.push(pill('Alert ' + v.alert.op + ' ' + v.alert.value, 'bad'));
    if (!denied && (o3.next || drills.length)) {
      headerBits.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px" aria-pressed="${o3.drillOn ? 'true' : 'false'}" title="${o3.drillOn ? 'Mode drill aktif: klik nilai untuk masuk ke tingkat berikutnya' : 'Drill-down: ' + curDimLabel + ' → ' + nextLabel}" aria-label="Mode drill-down" data-bi-card-action="drill">${icon('ArrowDownToLine', 12)}</button>`);
    }
    if (!denied && tools && v.type !== 'text') headerBits.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px" title="AI Insight" aria-label="AI Insight" data-bi-card-action="insight">${icon('Sparkles', 12)}</button>`);
    if (!denied && tools && o3.onAlert && v.type !== 'text') headerBits.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px" title="Buat alert dari visual ini" aria-label="Buat alert" data-bi-card-action="alert">${icon('BellPlus', 12)}</button>`);
    if (tools && !o3.readOnly) {
      headerBits.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px" title="Duplikat" aria-label="Duplikat" data-bi-card-action="dup">${icon('Copy', 12)}</button>`);
      headerBits.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px" title="Hapus" aria-label="Hapus visual" data-bi-card-action="del">${icon('Trash2', 12)}</button>`);
    }
    var drillPathHtml = (!denied && drills.length) ? h`<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:11px;margin-bottom:6px;color:var(--text-200)"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:1px 6px;font-size:11px" aria-label="Naik satu tingkat" data-bi-card-action="drill-up">${icon('CornerLeftUp', 11)} Naik</button>${drills.map(function (p) { return h`<span>${dimName(B, p.dim)}: <b>${B.dimLabel(p.dim, p.value)}</b> ›</span>`; })}<span style="color:var(--cyan);font-weight:600">${curDimLabel}</span></div>` : '';
    var insHtml = (!denied && o3.ins) ? h`<div style="font-size:11.5px;background:rgba(139,92,246,.08);border-radius:6px;padding:6px 8px;margin-bottom:6px;color:var(--text-200)">${icon('Sparkles', 11, { style: 'color:#8B5CF6' })} ${o3.insightText || 'Belum cukup data untuk insight.'}</div>` : '';
    var bodyHtml = withNotes(body, body.notes);
    var resizeHtml = (!o3.readOnly && o3.onResizeStart) ? h`<div data-bi-resize role="separator" aria-label="Ubah ukuran visual" title="Tarik untuk mengubah ukuran" style="position:absolute;right:2px;bottom:2px;width:16px;height:16px;cursor:nwse-resize;touch-action:none;background:linear-gradient(135deg,transparent 0 50%,var(--text-300) 50% 60%,transparent 60% 72%,var(--text-300) 72% 82%,transparent 82%);border-radius:3px;opacity:${o3.selected ? 0.9 : 0.45}"></div>` : '';
    return {
      html: h`<div class="card px-[15px] py-[15px]" data-bi-card="${v.id}" data-bi-vis="${v.type}" style="grid-column:span ${v.w};min-width:0;position:relative;cursor:${o3.readOnly ? 'default' : 'pointer'};outline:${o3.selected ? '2px solid var(--cyan)' : 'none'};outline-offset:1px"><div style="display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:6px;cursor:${o3.readOnly ? 'default' : 'grab'}"${o3.readOnly ? '' : h` draggable="true" data-bi-drag-handle title="Geser untuk memindahkan visual"`}><span style="display:flex;align-items:center;gap:6px">${headerBits}</span></div>${drillPathHtml}${insHtml}<div data-bi-card-body>${bodyHtml}</div>${resizeHtml}</div>`,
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
  function parseNumericText(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v == null ? '' : v).trim();
    if (!s) return null;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    var n = Number(s);
    return isFinite(n) ? n : null;
  }
  function isDateValue(v) { var s = String(v == null ? '' : v).trim(); return /^\d{4}-\d{2}-\d{2}/.test(s) || /^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(s); }
  function buildModelTableFromRows(colNames, rawMatrix) {
    var cols = colNames.map(function (n) { return { name: String(n), label: String(n), type: 'text' }; });
    cols.forEach(function (c, j) {
      var values = rawMatrix.map(function (r) { return r[j]; }).filter(function (v) { return v != null && String(v).trim() !== ''; });
      var allNum = values.length > 0 && values.every(function (v) { return parseNumericText(v) !== null; });
      var allDate = values.length > 0 && values.every(isDateValue);
      if (allDate) c.type = 'date';
      else if (allNum) c.type = 'number';
      else c.type = 'text';
    });
    var rows = rawMatrix.map(function (raw) {
      var o = {};
      cols.forEach(function (c, j) {
        if (c.type === 'number') o[c.name] = parseNumericText(raw[j]);
        else o[c.name] = String(raw[j] == null ? '' : raw[j]).trim();
      });
      return o;
    });
    var dateCol = cols.find(function (c) { return c.type === 'date'; });
    var range = { from: DEFAULT_RANGE.from, to: DEFAULT_RANGE.to };
    if (dateCol) {
      var dates = rows.map(function (r) { return String(r[dateCol.name] || '').slice(0, 10); }).filter(function (v) { return v !== ''; }).sort();
      if (dates.length) range = { from: dates[0], to: dates[dates.length - 1] };
    }
    var siteCol = null;
    for (var ci = 0; ci < cols.length; ci++) {
      if (/outlet|site|cabang|toko/i.test(cols[ci].name)) { siteCol = cols[ci].name; break; }
    }
    return { cols: cols, rows: rows, range: range, siteColumn: siteCol };
  }
  function modelTableFromObjects(keys, rowObjects) {
    var cols = keys.map(function (k) { return String(k); });
    var matrix = (rowObjects || []).map(function (r) { return cols.map(function (k) { return r ? r[k] : ''; }); });
    return buildModelTableFromRows(cols, matrix);
  }
  function modelTableFromUpload(headers, piiCols, validRows, preferredSite) {
    var keepIdx = [];
    (headers || []).forEach(function (_h, i) { if (!(piiCols && piiCols[i])) keepIdx.push(i); });
    var cols = keepIdx.map(function (i) { return String(headers[i] || '').trim(); });
    var matrix = (validRows || []).map(function (r) {
      return keepIdx.map(function (i) { return r && r.vals ? r.vals[i] : r[i]; });
    });
    var built = buildModelTableFromRows(cols, matrix);
    if (preferredSite != null) {
      var pref = String(headers[preferredSite] == null ? '' : headers[preferredSite]).trim();
      if (pref && built.cols.some(function (c) { return c.name === pref; })) built.siteColumn = pref;
    }
    return built;
  }
  function fmtRunAt(d) {
    try {
      var tanggal = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
      var jam = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      return tanggal + ' ' + jam;
    } catch (e) { return 'baru saja'; }
  }
  function lineageNodeType(id) {
    var p = String(id == null ? '' : id).split(':')[0];
    return ({ s: 'source', t: 'table', d: 'dataset', m: 'metric', w: 'widget', q: 'question', p: 'pipeline' })[p] || 'other';
  }
  function safePipelineSlug(id) { return String(id == null ? '' : id).replace(/[^A-Za-z0-9_-]/g, '-') || 'pipeline'; }
  function hashQueryParams() {
    try {
      var h = location.hash || '';
      var qi = h.indexOf('?');
      if (qi < 0) return {};
      var out = {};
      new URLSearchParams(h.slice(qi + 1)).forEach(function (v, k) { out[k] = v; });
      return out;
    } catch (e) { return {}; }
  }

  // A second async mount can finish on the same outlet before router cleanup.
  var studioCleanup = Symbol.for('esthink.studio.cleanup');
  function mountStudioPlus(el, ctx, mode) {
    if (el[studioCleanup]) el[studioCleanup]();
    var B = ctx._B; B_ref = B;
    var studio = createStudio(B, function () { if (!suppress) render(); });
    var suppress = false, destroyed = false;
    var sel = null, upload = null, focus = null;
    var initialQuery = hashQueryParams();
    if (initialQuery.node) focus = String(initialQuery.node);
    if (initialQuery.pipe && !sel) sel = String(initialQuery.pipe);
    var dsId = null, rowDim = 'outlet', colDim = '', measure = 'pendapatan', outlets = [];
    var sqlSim = null, sqlAudit = []; // FR-S13: simulasi SQL read-only lokal (sesi halaman saja)
    function update(fn) {
      suppress = true;
      var r;
      try { r = studio.update(fn); } finally { suppress = false; }
      return r;
    }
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
    function scopeGuardRender() {
      var scope = studioScopeKeyOf(null);
      if (scope !== cacheScope) { cache = null; cacheScope = scope; uploadRes = null; rawGrid = null; upload = null; registered = []; committedKeys = {}; sqlSim = null; sqlAudit = []; monSeedRuns = clone(RUNS); monStatus = 'semua'; monPipe = 'semua'; monDetail = -1; runNotice = ''; lineageQ = ''; lineageKind = 'semua'; lineageStatus = 'semua'; pipeQueryApplied = false; }
    }
    function gotoRoute(navId, params) {
      try {
        if (window.App && typeof window.App.navigate === 'function') window.App.navigate(navId, params);
        else location.hash = '#/' + navId;
      } catch (e) { try { location.hash = '#/' + navId; } catch (e2) {} }
    }
    function allowed(action) {
      try { return !!(B && typeof B.can === 'function' && B.can(action)); } catch (e) { return false; }
    }
    function fmtNum(v) { return v == null ? '—' : (typeof v === 'number' ? v.toLocaleString('id-ID') : String(v)); }
    function etOk(detail) { try { window.dispatchEvent(new CustomEvent('et:success', { detail: detail })); } catch (e) {} }

    // ── Paket S: unggahan lokal nyata (CSV/XLSX), registri, monitor, lineage ──
    // Semua status di bawah adalah state halaman lokal (simulasi) dan hilang saat unmount.
    var MAX_FILE_BYTES = 50 * 1024 * 1024; // contoh pilot: 50 MB per berkas
    var MAX_ROWS_SAMPLE = 10000; // contoh kuota simulasi: baris diproses per unggahan
    var uploadRes = null, uploadErr = '', rawGrid = null, siteColIdx = -1, committedKeys = {}, registered = [], regNotice = '';
    var monSeedRuns = clone(RUNS), monStatus = 'semua', monPipe = 'semua', monDetail = -1, lineageData = null;
    var runNotice = '', lineageQ = '', lineageKind = 'semua', lineageStatus = 'semua', pipeQueryApplied = false;
    function fmtSize(n) { return n < 1024 ? n + ' B' : n < 1024 * 1024 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
    function csvCell(v) { var s = v == null ? '' : String(v); return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
    function csvText(rows) { return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n'); }
    function downloadText(name, text, type) {
      var blob = new Blob([text], { type: type || 'text/csv;charset=utf-8' });
      var a = document.createElement('a'); var url = URL.createObjectURL(blob);
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }
    function hashStr(s) { var x = 5381; for (var i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0; return x.toString(36); }
    function parseCsvText(text) {
      var rows = [], row = [], cur = '', q = false, i, c;
      text = String(text || '').replace(/^\uFEFF/, '');
      for (i = 0; i < text.length; i++) {
        c = text[i];
        if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
        else if (c === '"') q = true;
        else if (c === ',' || c === ';' || c === '\t') { row.push(cur.trim()); cur = ''; }
        else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur.trim()); cur = ''; rows.push(row); row = []; }
        else cur += c;
      }
      row.push(cur.trim()); rows.push(row);
      return rows;
    }
    function isPiiHeader(name) { return /nik|ktp|no[_ ]?ktp|email|telepon|no[_ ]?hp|nomor[_ ]?hp|password|kata[_ ]?sandi|token|gaji/i.test(String(name || '')); }
    function knownSites() {
      var out = [];
      (B.BI_OUTLETS || []).forEach(function (o) { if (o.outlet_id) out.push(String(o.outlet_id)); if (o.outlet) out.push(String(o.outlet)); });
      return out;
    }
    function autoSiteCol(headers) {
      for (var i = 0; i < headers.length; i++) if (/outlet|site|cabang|toko/i.test(headers[i]) && !isPiiHeader(headers[i])) return i;
      return -1;
    }
    function validateGrid(grid, sIdx) {
      var res = { headers: [], piiCols: [], valid: [], errors: [], total: 0, fileError: '' };
      var rows = (grid || []).filter(function (r) { return r && r.some(function (c) { return String(c || '').trim() !== ''; }); });
      if (!rows.length) { res.fileError = 'Tidak ada baris terbaca di berkas ini.'; return res; }
      res.headers = rows[0].map(function (c) { return String(c || '').trim(); });
      if (res.headers.some(function (x) { return !x; })) res.fileError = 'Ada judul kolom yang kosong. Perbaiki baris judul lalu unggah lagi.';
      var seenH = {}, dupH = '';
      res.headers.forEach(function (x) { var k = x.toLowerCase(); if (seenH[k]) dupH = x; seenH[k] = 1; });
      if (dupH && !res.fileError) res.fileError = 'Judul kolom ganda: ' + dupH + '. Setiap judul harus unik.';
      res.piiCols = res.headers.map(function (x) { return isPiiHeader(x); });
      if (rows.length - 1 > MAX_ROWS_SAMPLE) { res.fileError = 'Jumlah baris melebihi kuota contoh simulasi (' + MAX_ROWS_SAMPLE.toLocaleString('id-ID') + ' baris diproses per unggahan). Pecah berkas menjadi beberapa bagian.'; return res; }
      var known = knownSites().map(function (x) { return x.toLowerCase(); });
      var dataRows = rows.slice(1);
      var numericCols = res.headers.map(function (_x, ci) {
        if (res.piiCols[ci]) return false;
        var vals = dataRows.map(function (cells) { return String(cells[ci] == null ? '' : cells[ci]).trim(); }).filter(function (v) { return v !== ''; });
        if (!vals.length) return false;
        var numCount = vals.filter(function (v) { return parseNumericText(v) !== null; }).length;
        return numCount > vals.length / 2;
      });
      var seenKey = {};
      dataRows.forEach(function (cells, ri) {
        var lineNo = ri + 2;
        res.total++;
        var vals = res.headers.map(function (_x, ci) { return String(cells[ci] == null ? '' : cells[ci]).trim(); });
        var fail = '';
        if (cells.length !== res.headers.length) fail = 'Jumlah kolom tidak sama dengan judul (' + cells.length + ' vs ' + res.headers.length + ')';
        else if (sIdx >= 0 && !vals[sIdx]) fail = 'Kolom site kosong';
        else if (sIdx >= 0 && known.length && known.indexOf(vals[sIdx].toLowerCase()) < 0) fail = 'Site tidak dikenal: ' + vals[sIdx];
        if (!fail) {
          for (var nc = 0; nc < numericCols.length; nc++) {
            if (numericCols[nc] && vals[nc] !== '' && parseNumericText(vals[nc]) === null) {
              fail = 'Nilai bukan angka pada kolom ' + res.headers[nc] + ': ' + vals[nc];
              break;
            }
          }
        }
        var key = vals.filter(function (_v, ci) { return !res.piiCols[ci]; }).join('|').toLowerCase();
        if (!fail && (seenKey[key] || committedKeys[key])) fail = 'Duplikat — baris ini sudah pernah diimpor (idempoten), tidak dicatat dua kali';
        if (fail) res.errors.push({ line: lineNo, reason: fail, vals: vals });
        else { seenKey[key] = 1; res.valid.push({ line: lineNo, vals: vals, key: key }); }
      });
      return res;
    }
    function revalidate() {
      if (!rawGrid || !uploadRes) return;
      var v = validateGrid(rawGrid, siteColIdx);
      uploadRes.headers = v.headers; uploadRes.piiCols = v.piiCols; uploadRes.valid = v.valid; uploadRes.errors = v.errors; uploadRes.total = v.total; uploadRes.fileError = v.fileError;
    }
    function handleUpload(file) {
      var scopeAtStart = studioScopeKeyOf(null);
      uploadErr = ''; regNotice = '';
      if (!/\.(csv|xlsx)$/i.test(file.name || '')) { uploadErr = 'Format tidak didukung. Gunakan berkas .csv atau .xlsx.'; uploadRes = null; rawGrid = null; render(); return; }
      if (file.size > MAX_FILE_BYTES) { uploadErr = 'Ukuran berkas ' + fmtSize(file.size) + ' melebihi batas contoh pilot ' + fmtSize(MAX_FILE_BYTES) + ' per berkas. Berkas tidak dibaca.'; uploadRes = null; rawGrid = null; render(); return; }
      upload = { name: file.name, size: file.size };
      uploadRes = { name: file.name, size: file.size, fmt: /\.xlsx$/i.test(file.name) ? 'XLSX (sheet pertama)' : 'CSV', headers: [], piiCols: [], valid: [], errors: [], total: 0, fileError: '' };
      render();
      var parsed;
      if (/\.xlsx$/i.test(file.name)) {
        parsed = Promise.resolve().then(function () { return App.lib('lib/xlsxRead.js'); }).then(function (lib) { return lib.readXLSX(file); });
      } else {
        parsed = Promise.resolve().then(function () { return file.text(); }).then(parseCsvText);
      }
      parsed.then(function (grid) {
        if (destroyed) return;
        if (studioScopeKeyOf(null) !== scopeAtStart) { uploadRes = null; rawGrid = null; upload = null; cache = null; cacheScope = studioScopeKeyOf(null); render(); return; }
        rawGrid = grid; siteColIdx = autoSiteCol(grid && grid[0] ? grid[0] : []);
        revalidate(); render();
        if (uploadRes && uploadRes.valid.length) etOk('studio-prep-upload-validated');
      }).catch(function (e) {
        if (destroyed) return;
        if (studioScopeKeyOf(null) !== scopeAtStart) { cache = null; cacheScope = studioScopeKeyOf(null); render(); return; }
        uploadErr = 'Berkas gagal dibaca: ' + ((e && e.message) || 'format tidak terbaca'); uploadRes = null; rawGrid = null; render();
      });
    }
    function staleDashboardsFor(pipeName) {
      var n = String(pipeName || '');
      if (/energi/i.test(n)) return ['Dashboard Energi Outlet'];
      if (/absensi|hris|staf/i.test(n)) return ['Dashboard Kehadiran Staf'];
      if (/target|penjualan/i.test(n)) return ['Dashboard Target Penjualan'];
      return ['Dashboard terkait ' + n];
    }


    function renderPrep() {
      scopeGuardRender();
      if (!guardPage(el, 'prep.view', B)) return;
      var canPrepEdit = B && typeof B.can === 'function' ? !!B.can('prep.edit') : false;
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
        return h`<div class="card px-[12px] py-[10px]" style="display:flex;flex-direction:row;gap:8px;align-items:center;flex-wrap:wrap"><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${i + 1}</span>${icon(meta[2], 13, { style: 'color:var(--cyan)' })}<span style="font-size:12px;font-weight:600;min-width:110px">${meta[1]}</span>${ctrl}<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" aria-label="Hapus langkah" data-bi-prep-delstep="${i}" style="margin-left:auto;color:var(--down)">${icon('Trash2', 12)}</button></div>`;
      });
      var tableOpts = Object.values(B.BI_TABLES || {}).map(function (t) { return h`<option value="${t.id}"${p.table === t.id ? h` selected` : ''}>${t.label}</option>`; });
      var schedOpts = ['Manual', 'Setiap jam', 'Setiap hari 03:00', 'Saat data baru masuk'].map(function (x) { return h`<option value="${x}"${p.schedule === x ? h` selected` : ''}>${x}</option>`; });
      var addBtns = canPrepEdit ? STEP_KINDS.map(function (k) { return h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-prep-addstep="${k[0]}">${icon(k[2], 12)} ${k[1]}</button>`; }) : [];
      el.innerHTML = String(ui.esthinkPage({
        title: 'Data Preparation', domain: 'Analytics Studio',
        subtitle: 'Unggah dataset dan susun langkah transformasi tanpa coding: filter, kolom turunan, agregasi. Pratinjau sampel langsung.',
        body: h`<div>${ui.inlineNotice({ tone: 'info', body: 'Hasil pipeline menjadi dataset di dalam tenant ESTHINK dan tercatat di lineage. Tidak ada penulisan balik ke sistem sumber.' })}
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:14px 0">
            <select aria-label="Pilih pipeline" data-bi-prep-pipe class="select">${pipes.map(function (x) { return h`<option value="${x.id}"${p.id === x.id ? h` selected` : ''}>${x.name}</option>`; })}</select>
            ${canPrepEdit ? h`<button type="button" class="btn-sm" data-bi-prep-run>${icon('Play', 12)} Jalankan</button>` : ''}
            ${canPrepEdit ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-prep-new>${icon('Plus', 12)} Pipeline baru</button>` : ''}
            <a href="#/esthink-bi-pipeline" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-prep-to-monitor>${icon('Activity', 12)} Pipeline Monitor</a>
            <a href="#/esthink-bi-model" class="btn-sm" data-bi-next-step="esthink-bi-model" aria-label="Langkah berikutnya: Model & Metrik">${icon('ArrowRight', 12)} Langkah berikutnya: Model &amp; Metrik</a>
            ${canPrepEdit ? h`<label class="btn-sm-outline" data-variant="outline" data-size="sm" style="cursor:pointer">${icon('Upload', 12)} Unggah dataset (CSV/XLSX)<input type="file" accept=".csv,.xlsx" data-bi-prep-upload style="display:none" aria-label="Unggah dataset CSV atau XLSX, dibaca lokal"></label>` : ''}
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-prep-template>${icon('Download', 12)} Unduh template</button>
            ${uploadErr ? h`<span role="alert" style="font-size:11.5px;color:var(--down)">${uploadErr}</span>` : ''}
          </div>
          ${runNotice ? h`<div role="status" aria-live="polite" data-bi-prep-run-notice style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;margin-bottom:12px;padding:8px 10px;border:1px solid var(--border-base);border-radius:var(--radius);background:var(--bg-overlay)"><span>${runNotice}</span><a href="#/esthink-bi-pipeline" style="color:var(--cyan)">Lihat di Pipeline Monitor</a></div>` : ''}
          ${uploadRes ? (function () {
            var u = uploadRes, scrubbed = u.headers.filter(function (_x, i) { return u.piiCols[i]; });
            var siteOptsU = [h`<option value="-1"${siteColIdx < 0 ? h` selected` : ''}>— tanpa kolom site —</option>`].concat(u.headers.map(function (hh, ci) { return h`<option value="${ci}"${siteColIdx === ci ? h` selected` : ''}>${hh}</option>`; }));
            var shownValid = u.valid.slice(0, 5).map(function (r) { return h`<tr>${u.headers.map(function (_c, ci) { return u.piiCols[ci] ? '' : h`<td style="font-family:var(--font-mono);font-size:11.5px">${r.vals[ci]}</td>`; })}</tr>`; });
            var shown = u.fileError ? h`<div role="alert" style="font-size:12px;color:var(--down)">${u.fileError}</div>`
              : h`<div style="font-size:12px"><b>${u.valid.length} baris valid</b> · ${u.errors.length} baris ditolak · ${u.total} baris data terbaca. ${u.errors.length ? 'Baris yang ditolak tidak dicatat; unduh alasannya untuk diperbaiki.' : ''}</div>
                ${u.piiCols.some(Boolean) ? h`<div style="font-size:11.5px;color:var(--warn);margin-top:4px">Kolom yang tampak seperti data pribadi (${scrubbed.join(', ')}) dihilangkan dari hasil dan tidak ikut tercatat.</div>` : ''}
                <div style="overflow-x:auto;margin-top:8px"><table class="table dtable"><thead><tr>${u.headers.map(function (c, ci) { return u.piiCols[ci] ? '' : h`<th>${c}</th>`; })}</tr></thead><tbody>${shownValid}</tbody></table></div>
                ${u.valid.length < 1 ? '' : h`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn-sm" data-bi-prep-commit>${icon('Check', 12)} Catat ke registri dataset</button>${u.errors.length ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-prep-errors>${icon('Download', 12)} Unduh alasan penolakan (${u.errors.length})</button>` : ''}</div>`}`;
            return ui.sectionCard({ title: 'Hasil validasi lokal', sub: u.name + ' · ' + fmtSize(u.size) + ' · ' + u.fmt + ' · batas contoh pilot 50 MB/berkas, ' + MAX_ROWS_SAMPLE.toLocaleString('id-ID') + ' baris per unggahan · dibaca hanya di browser ini', body: h`<div><label style="font-size:11px;color:var(--text-300)">Kolom site untuk pemetaan<select aria-label="Kolom site" data-bi-prep-sitecol class="select" style="display:block;margin-top:4px">${siteOptsU}</select></label><div style="margin-top:8px">${shown}</div>${regNotice ? h`<div role="status" style="font-size:12px;color:var(--up);margin-top:6px">${regNotice}</div>` : ''}</div>` });
          })() : ''}
          ${registered.length ? ui.sectionCard({ title: 'Dataset tercatat (registri lokal)', sub: 'Contoh simulasi — hanya tersimpan selama halaman ini terbuka', style: 'margin-top:14px', body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Nama dataset</th><th>Pemilik</th><th>Versi</th><th>Segar sampai</th><th>Baris tercatat</th></tr></thead><tbody>${registered.map(function (r) { return h`<tr><td style="font-weight:500">${r.name}</td><td>${r.owner}</td><td>${r.version}</td><td>${r.fresh}</td><td style="font-family:var(--font-mono)">${r.rows}</td></tr>`; })}</tbody></table></div>` }) : ''}
          ${ui.sectionCard({ title: 'Pengaturan pipeline', body: h`<div class="bi-prep-settings" style="display:grid;grid-template-columns:2fr 1.5fr 1.5fr;gap:0 8px">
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
      scopeGuardRender();
      if (!guardPage(el, 'pipeline.view', B)) return;
      var canPipeEdit = B && typeof B.can === 'function' ? !!B.can('prep.edit') : false;
      var st = studio.get();
      var allRuns = monSeedRuns.concat(Array.isArray(st.pipelineRuns) ? st.pipelineRuns : []);
      var savedPipes = st.pipelines && st.pipelines.length ? st.pipelines : clone(PIPE_SEED);
      if (!pipeQueryApplied && initialQuery.pipe) {
        pipeQueryApplied = true;
        var qPipe = savedPipes.find(function (x) { return x && (x.id === initialQuery.pipe || x.name === initialQuery.pipe); });
        if (qPipe) monPipe = qPipe.name;
      }
      var shown = allRuns.filter(function (r) { return (monStatus === 'semua' || (monStatus === 'gagal' ? r.status === 'Gagal' : r.status !== 'Gagal')) && (monPipe === 'semua' || r.pipe === monPipe); });
      var failed = allRuns.filter(function (r) { return r.status === 'Gagal'; }).length;
      var rejected = allRuns.reduce(function (a, r) { return a + (Number(r.rej) || 0); }, 0);
      var pipeNames = [];
      savedPipes.forEach(function (p2) { if (p2 && p2.name && pipeNames.indexOf(p2.name) < 0) pipeNames.push(p2.name); });
      allRuns.forEach(function (r) { if (r && r.pipe && pipeNames.indexOf(r.pipe) < 0) pipeNames.push(r.pipe); });
      if (monPipe !== 'semua' && pipeNames.indexOf(monPipe) < 0) monPipe = 'semua';
      var rows = shown.map(function (r) {
        var idx = allRuns.indexOf(r);
        var col = r.status === 'Gagal' ? '#B91C1C' : (r.rej ? '#B45309' : '#047857');
        var detail = '';
        if (monDetail === idx) {
          var prepHref = '#/esthink-bi-prep' + (r.pipeId ? '?pipe=' + encodeURIComponent(r.pipeId) : '');
          detail = h`<div style="grid-column:1/-1;font-size:11.5px;background:var(--bg-overlay);border-radius:6px;padding:8px 10px">${r.error ? h`<div style="color:var(--text-100)">${r.error}</div>` : ''}${r.status === 'Gagal' ? h`<div style="margin-top:4px;color:var(--text-200)">Kegagalan eksekusi ini tercatat pada riwayat monitor. Perbaiki sumber atau langkah pipeline lalu jalankan ulang.</div>` : h`<div>Eksekusi selesai tanpa error. ${r.rej ? r.rej + ' baris ditolak — rincian alasan tersedia dari unduhan penolakan pada unggahan.' : ''}</div>`}<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${canPipeEdit ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-retry="${idx}">${icon('RotateCcw', 12)} Coba ulang sekarang</button>` : ''}${r.rej > 0 ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-errors="${idx}">${icon('Download', 12)} Unduh alasan penolakan</button>` : ''}<a href="${prepHref}" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-open-prep>${icon('ArrowLeft', 12)} Buka di Data Preparation</a></div></div>`;
        }
        return h`<div class="card px-[14px] py-[11px] bi-mon-row" style="border-left:3px solid ${col};display:grid;grid-template-columns:1.6fr 1.2fr 0.8fr 1.4fr 1.2fr 0.7fr;gap:10px;align-items:center;font-size:12px"><span style="font-weight:600">${r.pipe}</span><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${r.at}</span><span style="color:var(--text-300)">${r.dur}</span><span style="font-family:var(--font-mono)">in ${r.input} · out ${r.output} · tolak ${r.rej}</span><span style="color:${col};font-weight:700">${r.status}${r.error ? h`<div style="font-size:10.5px;font-weight:400;color:var(--text-300)">${r.error}</div>` : ''}</span><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-mon-detail="${idx}" aria-expanded="${monDetail === idx ? 'true' : 'false'}">${monDetail === idx ? 'Tutup' : 'Detail'} ${icon('ChevronRight', 12)}</button>${detail}</div>`;
      });
      var savedHtml = ui.sectionCard({
        title: 'Pipeline tersimpan', sub: savedPipes.length + ' pipeline · dibaca dari Data Preparation', style: 'margin:14px 0',
        body: h`<div style="display:grid;gap:4px">${savedPipes.map(function (px) {
          var tbLabel = (B.BI_TABLES || {})[px.table] ? B.BI_TABLES[px.table].label : px.table;
          var lastRun = null;
          allRuns.forEach(function (rr) { if (rr && (rr.pipeId === px.id || rr.pipe === px.name)) lastRun = rr; });
          return h`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;padding:5px 0;border-bottom:1px solid var(--border-dim)"><b style="font-weight:600">${px.name}</b><span style="color:var(--text-300)">${tbLabel} · ${(px.steps || []).length} langkah</span><span style="margin-left:auto;color:var(--text-300)">${lastRun ? lastRun.status : 'Belum dijalankan'}</span><a href="#/esthink-bi-prep?pipe=${encodeURIComponent(px.id)}" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-to-prep-pipe="${px.id}">${icon('ArrowLeft', 12)} Buka di Data Preparation</a></div>`;
        })}</div>`
      });
      el.innerHTML = String(ui.esthinkPage({
        title: 'Pipeline Monitor', domain: 'Analytics Studio',
        subtitle: 'Riwayat eksekusi pipeline, jumlah baris masuk/keluar/ditolak, dan kegagalan',
        body: h`<div>${failed > 0 ? ui.inlineNotice({ tone: 'warn', body: failed + ' eksekusi gagal pada riwayat ini. Periksa detail untuk penyebabnya.' }) : ui.inlineNotice({ tone: 'info', body: 'Tidak ada eksekusi gagal pada riwayat ini. Semua pipeline yang ditampilkan berhasil.' })}
          <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin:14px 0">
            <label style="font-size:11px;color:var(--text-300)">Status<select aria-label="Filter status pipeline" data-bi-mon-status class="select" style="display:block;margin-top:4px">${[['semua', 'Semua status'], ['gagal', 'Gagal saja'], ['ok', 'Berhasil']].map(function (o) { return h`<option value="${o[0]}"${monStatus === o[0] ? h` selected` : ''}>${o[1]}</option>`; })}</select></label>
            <label style="font-size:11px;color:var(--text-300)">Pipeline<select aria-label="Filter nama pipeline" data-bi-mon-pipe class="select" style="display:block;margin-top:4px">${[h`<option value="semua"${monPipe === 'semua' ? h` selected` : ''}>Semua pipeline</option>`].concat(pipeNames.map(function (n) { return h`<option value="${n}"${monPipe === n ? h` selected` : ''}>${n}</option>`; }))}</select></label>
            <a href="#/esthink-bi-prep" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-mon-to-prep>${icon('ArrowLeft', 12)} Data Preparation</a>
            <a href="#/esthink-bi-model" class="btn-sm" data-bi-next-step="esthink-bi-model" aria-label="Langkah berikutnya: Model & Metrik" style="margin-left:auto">${icon('ArrowRight', 12)} Langkah berikutnya: Model &amp; Metrik</a>
            <span style="font-size:11.5px;color:var(--text-300)">${shown.length} eksekusi ditampilkan · ${failed} gagal</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:14px 0">
            ${ui.kpiCard({ label: 'Eksekusi', value: allRuns.length, icon: 'Play' })}
            ${ui.kpiCard({ label: 'Gagal', value: failed, tone: failed ? 'down' : 'up' })}
            ${ui.kpiCard({ label: 'Baris ditolak', value: rejected, tone: 'warn', sub: 'alasan dapat diunduh dari detail' })}
          </div>
          ${savedHtml}
          <div style="display:grid;gap:8px">${shown.length ? rows : h`<div style="font-size:12px;color:var(--text-300)">Tidak ada eksekusi yang cocok dengan filter. Ubah filter status atau pipeline.</div>`}</div>
        </div>`
      }));
    }

    function lineageOpenTarget(nodeId, st) {
      var parts = String(nodeId || '').split(':');
      var p = parts[0];
      var rest = parts.slice(1).join(':');
      if (p === 's') return { href: '#/esthink-admin?_tab=sources', label: 'Buka Sumber Data' };
      if (p === 't') {
        if (rest.indexOf('mdl_') === 0) return { href: '#/esthink-bi-model?open=' + encodeURIComponent(rest.slice(4)), label: 'Buka Model Data' };
        var dsT = (st.datasets || []).find(function (d) { return d && (d.tables || []).indexOf(rest) >= 0; });
        if (dsT) return { href: '#/esthink-bi-model?open=' + encodeURIComponent(dsT.id), label: 'Buka Model Data' };
        return { href: '#/esthink-admin?_tab=sources', label: 'Buka Sumber Data' };
      }
      if (p === 'd') return { href: '#/esthink-bi-model?open=' + encodeURIComponent(rest), label: 'Buka Model Data' };
      if (p === 'm') {
        if ((st.calcs || []).some(function (c) { return c && c.id === rest; })) return { href: '#/esthink-bi-metric', label: 'Buka Metric Builder' };
        var mDef = (st.measures || []).find(function (m) { return m && m.id === rest; });
        if (mDef) {
          var dsM = (st.datasets || []).find(function (d) { return d && (d.tables || []).indexOf(mDef.table) >= 0; });
          if (dsM) return { href: '#/esthink-bi-model?open=' + encodeURIComponent(dsM.id), label: 'Buka Model Data' };
        }
        return { href: '#/esthink-bi-metric', label: 'Buka Metric Builder' };
      }
      if (p === 'w') return { href: '#/esthink-bi-dash?open=' + encodeURIComponent(parts[1] || ''), label: 'Buka Dashboard' };
      if (p === 'q') return { href: '#/esthink-bi-question?open=' + encodeURIComponent(rest), label: 'Buka Question' };
      if (p === 'p') return { href: '#/esthink-bi-prep?pipe=' + encodeURIComponent(rest), label: 'Buka Data Preparation' };
      return null;
    }
    function renderLineage() {
      scopeGuardRender();
      if (!guardPage(el, 'lineage.view', B)) return;
      var canLineageExport = B && typeof B.can === 'function' ? !!B.can('lineage.export') : false;
      var st = studio.get(); lineageData = { nodes: [], edges: [] };
      var N = [], E = [];
      (st.sources || []).forEach(function (s) { N.push({ id: 's:' + s.id, col: 0, label: s.name, status: '' }); (s.tables || []).forEach(function (t) { E.push(['s:' + s.id, 't:' + t]); }); });
      Object.values(B.BI_TABLES || {}).forEach(function (t) { N.push({ id: 't:' + t.id, col: 1, label: t.label, status: '' }); });
      (st.questions || []).forEach(function (q) { if (q && q.id) N.push({ id: 'q:' + q.id, col: 1, label: q.name || q.id, status: '' }); });
      (st.datasets || []).forEach(function (d) {
        if (!d) return;
        N.push({ id: 'd:' + d.id, col: 2, label: d.name, status: d.status || 'Terbit' });
        var mdlId = null;
        (d.tables || []).forEach(function (t) { E.push(['t:' + t, 'd:' + d.id]); if (String(t).indexOf('mdl_') === 0) mdlId = t; });
        if (d.origin === 'question' && d.questionId) {
          var q = (st.questions || []).find(function (x) { return x && x.id === d.questionId; });
          if (q) {
            var baseId = q.base || (B.resolveTable ? B.resolveTable(q.table) : null);
            if (baseId && B.BI_TABLES && B.BI_TABLES[baseId]) E.push(['t:' + baseId, 'q:' + q.id]);
            E.push(['q:' + q.id, 'd:' + d.id]);
            var srcId = q.sourceId || d.sourceId;
            if (srcId && mdlId && (st.sources || []).some(function (s) { return s && s.id === srcId; })) E.push(['s:' + srcId, 't:' + mdlId]);
          } else if (d.sourceId && mdlId) {
            E.push(['s:' + d.sourceId, 't:' + mdlId]);
          }
        }
      });
      (st.measures || []).forEach(function (m) { N.push({ id: 'm:' + m.id, col: 3, label: m.label, status: m.status || 'Certified' }); var ds = (st.datasets || []).find(function (d) { return (d.tables || []).indexOf(m.table) >= 0; }) || (st.datasets || [])[0]; if (ds) E.push(['d:' + ds.id, 'm:' + m.id]); E.push(['t:' + m.table, 'm:' + m.id]); });
      (st.calcs || []).forEach(function (c) { N.push({ id: 'm:' + c.id, col: 3, label: c.label, calc: true, status: c.status || 'Certified' }); E.push(['m:' + c.a, 'm:' + c.id]); E.push(['m:' + c.b, 'm:' + c.id]); });
      (st.dashboards || []).forEach(function (d) { (d.visuals || []).forEach(function (v, i) { var wid = v && v.id ? v.id : i; var id = (B.lineageNodeId ? B.lineageNodeId('widget', wid, d.id) : ('w:' + d.id + ':' + wid)); N.push({ id: id, col: 4, label: (v.title || autoTitle(v, st.measures, st.calcs, B)) + ' · ' + String(d.name).split('·')[0].trim(), status: d.status || 'Terbit' }); (v.values || []).forEach(function (m) { E.push(['m:' + m, id]); }); }); });
      lineageData = { nodes: N, edges: E };
      var related = null;
      if (focus) {
        related = new Set([focus]); var up = [focus], down = [focus];
        while (up.length) { var x = up.pop(); E.filter(function (e) { return e[1] === x; }).forEach(function (e) { if (!related.has(e[0])) { related.add(e[0]); up.push(e[0]); } }); }
        while (down.length) { var y = down.pop(); E.filter(function (e) { return e[0] === y; }).forEach(function (e) { if (!related.has(e[1])) { related.add(e[1]); down.push(e[1]); } }); }
      }
      var q = String(lineageQ || '').trim().toLowerCase();
      var kindFilter = lineageKind || 'semua';
      var statusFilter = lineageStatus || 'semua';
      var filtered = N.filter(function (n) {
        if (kindFilter !== 'semua' && lineageNodeType(n.id) !== kindFilter) return false;
        if (statusFilter !== 'semua' && String(n.status || '') !== statusFilter) return false;
        if (q && String(n.label || '').toLowerCase().indexOf(q) < 0 && String(n.id || '').toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      var openTarget = focus ? lineageOpenTarget(focus, st) : null;
      var COLS = [['Sumber', 'Database'], ['Tabel', 'Table2'], ['Dataset', 'Layers'], ['Metrik', 'Sigma'], ['Widget', 'LayoutDashboard']];
      var colsHtml = COLS.map(function (cc, ci) {
        var nodes = filtered.filter(function (n) { return n.col === ci; }).map(function (n) {
          var on = !related || related.has(n.id);
          return h`<button type="button" data-bi-lineage-node="${n.id}" style="text-align:left;padding:7px 9px;border-radius:6px;border:1px solid ${n.id === focus ? 'var(--cyan)' : 'var(--border-dim)'};background:${n.id === focus ? 'var(--bg-overlay)' : 'var(--bg-surface)'};opacity:${on ? 1 : 0.25};cursor:pointer;font-size:11.5px;color:var(--text-100)">${n.label}${n.calc ? h`<span style="font-size:9.5px;color:var(--text-300)"> · turunan</span>` : ''}</button>`;
        });
        return h`<div><div style="font-size:10.5px;font-weight:700;color:var(--text-300);letter-spacing:.05em;text-transform:uppercase;margin-bottom:6px">${icon(cc[1], 11)} ${cc[0]}</div><div style="display:grid;gap:6px">${nodes}</div></div>`;
      });
      var kindOpts = [['semua', 'Semua jenis'], ['source', 'Sumber'], ['table', 'Tabel'], ['dataset', 'Dataset'], ['metric', 'Metrik'], ['widget', 'Widget']].map(function (o2) { return h`<option value="${o2[0]}"${kindFilter === o2[0] ? h` selected` : ''}>${o2[1]}</option>`; });
      var statusOpts = [['semua', 'Semua status'], ['Certified', 'Certified'], ['Reviewed', 'Reviewed'], ['Draft', 'Draft'], ['Terbit', 'Terbit']].map(function (o3) { return h`<option value="${o3[0]}"${statusFilter === o3[0] ? h` selected` : ''}>${o3[1]}</option>`; });
      var toolbar = h`<div style="margin-bottom:10px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        ${focus ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-lineage-clear>Hapus sorotan</button>` : ''}
        ${openTarget ? h`<a href="${openTarget.href}" class="btn-sm" data-bi-lineage-open="${focus}">${icon('ExternalLink', 12)} ${openTarget.label}</a>` : ''}
        <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-300)">${icon('Search', 12)}<input aria-label="Cari simpul di Lineage" data-bi-lineage-search value="${lineageQ}" placeholder="Cari simpul…" class="input" style="width:190px;padding:5px 8px"></label>
        <select aria-label="Filter jenis simpul" data-bi-lineage-kind class="select" style="width:140px;padding:5px 8px">${kindOpts}</select>
        <select aria-label="Filter status simpul" data-bi-lineage-status class="select" style="width:145px;padding:5px 8px">${statusOpts}</select>
        ${(lineageQ || kindFilter !== 'semua' || statusFilter !== 'semua') ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-lineage-reset>Reset</button>` : ''}
        ${canLineageExport ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-lineage-export>${icon('Download', 12)} Ekspor lineage (CSV)</button>` : ''}
        <a href="#/esthink-bi-dash" class="btn-sm" data-bi-next-step="esthink-bi-dash" aria-label="Langkah berikutnya: Dashboard">${icon('ArrowRight', 12)} Langkah berikutnya: Dashboard</a>
        <span role="status" aria-live="polite" style="font-size:11.5px;color:var(--text-300);margin-left:auto">${filtered.length} dari ${N.length} simpul</span>
      </div>`;
      var bodyHtml = filtered.length
        ? h`<div style="display:grid;grid-template-columns:repeat(5,minmax(150px,1fr));gap:10px;overflow-x:auto">${colsHtml}</div>`
        : h`<div class="card px-[12px] py-[12px]" style="font-size:12px;color:var(--text-300)">Tidak ada simpul yang cocok dengan pencarian atau filter.</div>`;
      el.innerHTML = String(ui.esthinkPage({
        title: 'Lineage Explorer', domain: 'Analytics Studio',
        subtitle: 'Telusuri asal angka: sumber → tabel → dataset → metrik → widget. Klik satu simpul untuk menyorot jalurnya.',
        body: h`<div>${toolbar}${bodyHtml}</div>`
      }));
    }
    function biIsDataAnalyst() {
      try {
        var stt = (window.App && window.App.state) || {};
        var auth = stt.auth || {};
        var r = String(auth.esthinkRole || auth.role || stt.role || '').trim().toLowerCase();
        return r.indexOf('analyst') >= 0 || r.indexOf('analis') >= 0;
      } catch (e) { return false; }
    }
    // Scope outlet sesi (fail-closed untuk Explore + contoh SQL sintetis):
    // dipindah ke scopedOutlets di cakupan modul (perilaku sama).
    function runSqlSim(q, ds, st, rg) {
      var MAX_ROWS = 100, LIMIT_MS = 5000;
      var started = Date.now();
      var elapsed = Math.max(1, Math.round(Date.now() - started));
      function finish(kind, reason, rowsOut) {
        sqlAudit.unshift({ kol: null, at: new Date().toLocaleString('id-ID'), kind: kind, reason: reason, rows: rowsOut ? rowsOut.length : 0, sql: q });
        sqlAudit = sqlAudit.slice(0, 8);
        return { kind: kind, reason: reason, rows: rowsOut || [], ms: elapsed, limitMs: LIMIT_MS, maxRows: MAX_ROWS, sql: q };
      }
      if (!(B && typeof B.can === 'function' ? B.can('question.sql') : false)) return finish('denied', 'Ditolak: SQL editor hanya untuk peran Data Analyst dan tertutup bagi sesi satu outlet. Tidak ada kueri yang dijalankan.', []);
      var s = String(q || '').trim();
      if (!s) return finish('empty', 'Kueri kosong: tulis SELECT untuk menjalankan simulasi read-only.', []);
      var first = s.split(/\s+/)[0].toLowerCase();
      if (first !== 'select') return finish('readonly', 'Ditolak read-only: simulasi hanya menerima SELECT satu pernyataan; kata pertama harus SELECT. Kata tulis (INSERT, UPDATE, DELETE, DROP, ALTER, dll.) tidak pernah dijalankan.', []);
      if (/;\s*\S/.test(s) || /(insert|update|delete|drop|alter|truncate|create|grant|revoke)\b/i.test(s)) return finish('readonly', 'Ditolak read-only: simulasi menolak pernyataan ganda dan kata tulis/kontrol apa pun (INSERT, UPDATE, DELETE, DROP, ALTER, dll.).', []);
      var tables = (st.datasets || []).reduce(function (acc, d) { return acc.concat(d.tables || []); }, []);
      var tablesOf = {};
      tables.forEach(function (t) { tablesOf[t] = true; });
      var tableMatch = s.match(/\bfrom\s+(["'`]?[a-zA-Z0-9_.]+)/i);
      var tableId = tableMatch ? tableMatch[1].replace(/["'`]/g, '') : '';
      // Nama tabel UI: 'transactions' = transaksi_pos_harian; 'energy' = energy_meter_daily.
      var NAME_TO_ID = { transaksi_pos_harian: 'transactions', energy_meter_daily: 'energy', kunjungan_zona_harian: 'visits', absensi_harian: 'attendance', target_penjualan: 'targets' };
      var tblId = NAME_TO_ID[String(tableId).toLowerCase()] || String(tableId).toLowerCase();
      if (!tableId || !tablesOf[tblId]) return finish('unknown-table', 'Tabel tidak dikenal pada model data aktif: ' + (tableId || '(tidak ada FROM)') + '. Pilih tabel semantic layer aktif (mis. transaksi_pos_harian, energy_meter_daily).', []);
      var limitMatch = s.match(/\blimit\s+(\d+)/i);
      var want = limitMatch ? Number(limitMatch[1]) : 0;
      if (limitMatch && !(want > 0)) return finish('bad-limit', 'LIMIT tidak valid: gunakan LIMIT positif; simulasi membatasi hasil sampai ' + MAX_ROWS + ' baris.', []);
      var measureDefs = st.measures || [], calcDefs = st.calcs || [];
      var cand = measureDefs.filter(function (mm) { return mm.table === tblId; });
      if (!cand.length) return finish('no-measure', 'Tidak ada ukuran pada tabel ' + tableId + ' di model data aktif.', []);
      var meas = cand[0];
      if (want > MAX_ROWS) {
        meas.__sqlTruncated = true;
      }
      var res, capNote = '';
      try {
        res = B.runQuery({ dims: [ds.siteDim], measures: [meas.id], from: rg.from, to: rg.to, measureDefs: measureDefs, calcDefs: calcDefs });
      } catch (e) { return finish('error', 'Simulasi gagal menjalankan kueri contoh (error lokal).', []); }
      var rowsOut = (res.rows || []).map(function (r) { return { label: B.dimLabel(ds.siteDim, r[ds.siteDim]), value: B.fmtValue(r[meas.id], meas.fmt) }; });
      if (want && rowsOut.length > want) { rowsOut = rowsOut.slice(0, want); capNote = ' LIMIT ' + want + ' diterapkan.'; }
      if (rowsOut.length > MAX_ROWS) { rowsOut = rowsOut.slice(0, MAX_ROWS); capNote += ' Hasil dipotong pada batas simulasi ' + MAX_ROWS + ' baris'; capNote += '.'; }
      if (!rowsOut.length) return finish('empty-result', 'Simulasi SELECT selesai tetapi tidak ada baris pada rentang model data aktif.', []);
      return finish('ok', 'SELECT simulasi selesai pada tabel ' + tableId + ' (' + meas.label + ' per ' + ds.siteDim + ').' + capNote + ' Batas baris ' + MAX_ROWS + ', timeout simulasi ' + LIMIT_MS + ' ms.', rowsOut);
    }
    function runSqlSample(ds, st, rg) {
      // FR-S13 contoh eksplisit: perhitungan SELECT sintetis canned saja.
      // Tidak mengubah peran, tidak mengeksekusi SQL nyata, tidak memakai eval.
      // Fail closed untuk sesi ter-scope outlet: tanpa pemetaan terpercaya
      // auth.outlets -> nilai site BI, contoh dimatikan (tidak menjalankan
      // runQuery tanpa filter). Sesi tak-ter-scope (mis. store@kri.test)
      // tetap boleh memakai contoh seperti sebelumnya.
      if (scopedOutlets(B, ds).scoped) return { kind: 'sample-denied', reason: 'Contoh analis dinonaktifkan untuk sesi terbatas outlet: tidak ada pemetaan terpercaya dari outlet sesi ke site BI, jadi contoh sintetis tidak dijalankan agar tidak menampilkan hasil di luar cakupan. Gunakan kueri nyata Anda sesuai peran sesi.', rows: [], sql: 'SELECT outlet_id, revenue FROM transaksi_pos_harian LIMIT 5' };
      var meas = (st.measures || []).find(function (mm) { return mm.id === 'pendapatan'; }) || (st.measures || []).filter(function (mm) { return mm.table === 'transactions'; })[0];
      if (!meas) return { kind: 'sample-error', reason: 'Contoh analis gagal: ukuran Pendapatan tidak tersedia pada model data aktif.', rows: [], sql: 'SELECT outlet_id, revenue FROM transaksi_pos_harian LIMIT 5' };
      var res;
      try { res = B.runQuery({ dims: [ds.siteDim], measures: [meas.id], from: rg.from, to: rg.to, measureDefs: st.measures, calcDefs: st.calcs }); } catch (e) { return { kind: 'sample-error', reason: 'Contoh analis gagal menjalankan perhitungan sintetis (error lokal).', rows: [], sql: 'SELECT outlet_id, revenue FROM transaksi_pos_harian LIMIT 5' }; }
      var rowsOut = (res.rows || []).map(function (r) { return { label: B.dimLabel(ds.siteDim, r[ds.siteDim]), value: B.fmtValue(r[meas.id], meas.fmt) }; }).slice(0, 5);
      var out = { kind: 'sample-ok', reason: 'Contoh analis (simulasi sintetis): SELECT outlet_id, revenue FROM transaksi_pos_harian LIMIT 5 dihitung dari runQuery lokal. Batas 100 baris, timeout simulasi 5000 ms. Ini bukan SQL nyata dan bukan elevasi peran.', rows: rowsOut, ms: 1, limitMs: 5000, maxRows: 100, sql: 'SELECT outlet_id, revenue FROM transaksi_pos_harian LIMIT 5' };
      sqlAudit.unshift({ at: new Date().toLocaleString('id-ID'), kind: 'sample', reason: out.reason, rows: rowsOut.length, sql: out.sql });
      sqlAudit = sqlAudit.slice(0, 8);
      return out;
    }
    function renderSqlSim(ds, st, rg) {
      var isDA = biIsDataAnalyst();
      var sampleScoped = scopedOutlets(B, ds).scoped;
      var auditHtml = sqlAudit.length ? sqlAudit.map(function (a) { return h`<div>· ${a.at} — ${a.kind}: ${a.reason} (${a.rows} baris)</div>`; }) : h`<div>Belum ada kueri pada sesi ini.</div>`;
      var resultHtml = '';
      if (sqlSim) {
        if (sqlSim.kind === 'ok' || sqlSim.kind === 'sample-ok') {
          resultHtml = h`<div data-testid="bi-sql-result" style="margin-top:10px;font-size:12.5px;color:var(--text-200)"><div>${sqlSim.reason} ${pill('read-only · simulasi', 'ok')}</div><div style="margin-top:6px">${sqlSim.rows.map(function (r) { return h`<div><span style="font-family:var(--font-mono)">${r.label} — ${r.value}</span></div>`; })}</div></div>`;
        } else {
          resultHtml = h`<div data-testid="bi-sql-result" role="alert" style="margin-top:10px;font-size:12.5px;color:var(--down)">${sqlSim.reason}</div>`;
        }
      }
      return ui.sectionCard({
        title: 'SQL read-only (simulasi)',
        sub: 'Editor simulasi terhadap contoh sintetis — tanpa eksekusi SQL nyata, tanpa eval, tanpa perubahan peran. Hanya SELECT satu pernyataan pada tabel model data aktif; batas ' + 100 + ' baris dan timeout simulasi 5000 ms per kueri; setiap percobaan teraudit pada sesi ini; PII tidak ditampilkan karena hanya agregat per site.',
        body: h`<div data-testid="bi-sql-box">
          <label style="display:block;font-size:11px;color:var(--text-300)">Kueri SELECT (simulasi read-only)<textarea data-testid="bi-sql-q" data-bi-sql-q rows="4" class="input" style="width:100%;margin-top:4px;font-family:var(--font-mono);color:var(--text-100)" placeholder="cth. SELECT outlet_id, revenue FROM transaksi_pos_harian LIMIT 5" aria-label="Kueri SQL simulasi" ${isDA ? '': ' disabled'}>${sqlSim ? sqlSim.sql : ''}</textarea></label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px">
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-sql-sample${sampleScoped ? ' disabled aria-disabled="true" title="Dinonaktifkan untuk sesi terbatas outlet (fail-closed)"' : ' title="Contoh sintetis canned — bukan elevasi peran"'}>${icon('FlaskConical', 12)} Contoh Data Analyst (simulasi sintetis)</button>
            ${sampleScoped ? h`<div role="note" style="font-size:11.5px;color:var(--warn)">Contoh analis dinonaktifkan untuk sesi terbatas outlet: tidak ada pemetaan terpercaya dari outlet sesi ke site BI, jadi contoh tidak dijalankan. Editor kueri nyata tetap mengikuti peran sesi Anda.</div>` : ''}
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-sql-run>Tulis/Jalankan percobaan (simulasi)</button>
            <span style="font-size:11.5px;color:var(--text-300)">Peran sesi: <b>${biIsDataAnalyst() ? 'Data Analyst (simulasi) — editor terbuka' : 'bukan Data Analyst — editor terkunci, percobaan tetap ditolak dan teraudit'}</b></span>
          </div>
          ${resultHtml}
          <div style="margin-top:10px;font-size:11.5px;color:var(--text-300)"><div style="font-weight:700;margin-bottom:4px">Jejak audit sesi ini (simulasi)</div><div data-testid="bi-sql-audit">${auditHtml}</div></div>
        </div>`
      });
    }

    function renderExplore() {
      scopeGuardRender();
      if (!guardPage(el, 'explore.use', B)) return;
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
      var scopedInfo = scopedOutlets(B, ds);
      var exploreFilters = outlets.length ? Object.assign({}, Object.fromEntries([[ds.siteDim, outlets]])) : {};
      if (scopedInfo.scoped) {
        var allowedVals = scopedInfo.values || [];
        var wanted = outlets.length ? outlets.filter(function (v) { return allowedVals.map(String).indexOf(String(v)) >= 0; }) : allowedVals;
        exploreFilters[ds.siteDim] = wanted.length ? wanted.slice() : ['__scoped_no_outlet__'];
      }
      try { res = B.runQuery({ dims: [rowDim, colDim].filter(Boolean), measures: measure ? [measure] : [], filters: exploreFilters, from: rg.from, to: rg.to, measureDefs: st.measures, calcDefs: st.calcs }); } catch (e) { res = { rows: [], notes: [] }; }
      var rows = res.rows || [], notes = res.notes || [];
      var exploreDenied = !!res.denied;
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
      if (scopedInfo.scoped) { var allowSet = (scopedInfo.values || []).map(String); siteVals = siteVals.filter(function (v) { return allowSet.indexOf(String(v)) >= 0; }); }
      var siteOpts = (!scopedInfo.scoped || (scopedInfo.values || []).length ? [h`<option value="">Semua ${String(siteDimObj.label).toLowerCase()}</option>`] : []).concat(siteVals.map(function (v) { return h`<option value="${String(v)}"${outlets[0] != null && String(outlets[0]) === String(v) ? h` selected` : ''}>${v}</option>`; }));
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
        subtitle: 'Pivot dan drill ad-hoc di atas metrik yang sudah disertifikasi (Certified). Ekspor mengikuti hak akses (keamanan baris per site).',
        body: h`<div>${ui.inlineNotice({ tone: 'info', body: 'Hanya ukuran dasar dan metrik turunan berstatus <b>Certified</b> yang tersedia di sini.' })}
          <div class="bi-explore-filters" style="display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin:14px 0">
            <label style="font-size:11px;color:var(--text-300)">Model data<select aria-label="Model data" data-bi-explore-ds class="select" style="display:block;margin-top:4px">${dsOpts}</select></label>
            <label style="font-size:11px;color:var(--text-300)">Baris<select aria-label="Dimensi baris" data-bi-explore-row class="select" style="display:block;margin-top:4px">${rowOpts}</select></label>
            <label style="font-size:11px;color:var(--text-300)">Kolom<select aria-label="Dimensi kolom" data-bi-explore-col class="select" style="display:block;margin-top:4px">${colOpts2}</select></label>
            <label style="font-size:11px;color:var(--text-300)">Ukuran<select aria-label="Ukuran" data-bi-explore-measure class="select" style="display:block;margin-top:4px">${measOpts}</select></label>
            <label style="font-size:11px;color:var(--text-300)">${siteDimObj.label}<select aria-label="Filter ${siteDimObj.label}" data-bi-explore-site class="select" style="display:block;margin-top:4px">${siteOpts}</select></label>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-explore-export style="margin-left:auto">${icon('Download', 12)} Ekspor CSV</button>
            <a href="#/esthink-bi-dash" class="btn-sm" data-bi-next-step="esthink-bi-dash" aria-label="Langkah berikutnya: Dashboard">${icon('ArrowRight', 12)} Langkah berikutnya: Dashboard</a>
          </div>
          ${exploreDenied ? ui.inlineNotice({ tone: 'warn', body: 'Anda tidak memiliki akses ke data model ini.' }) : ''}
          ${scopedInfo.scoped ? ui.inlineNotice({ tone: 'warn', body: 'Sesi terbatas outlet: Explore dan ekspor CSV hanya dalam cakupan outlet sesi Anda.' + ((scopedInfo.values && scopedInfo.values.length) ? '' : ' Outlet sesi tidak cocok dengan data model ini, jadi tidak ada baris yang ditampilkan.') }) : ''}${notes.length ? ui.inlineNotice({ tone: 'warn', body: notes.join(' · ') }) : ''}
          ${ui.sectionCard({ title: title, sub: rg.from + ' – ' + rg.to, style: notes.length ? 'margin-top:12px' : '', body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>${dimLbl(rowDim)}</th>${colDim ? colVals.map(function (v) { return h`<th style="text-align:right">${B.dimLabel(colDim, v)}</th>`; }) : h`<th style="text-align:right">${m ? m.label : ''}</th>`}</tr></thead><tbody>${rowVals.map(function (rv) { return h`<tr><td>${B.dimLabel(rowDim, rv)}</td>${(colDim ? colVals : [null]).map(function (cv) { return h`<td style="font-family:var(--font-mono);text-align:right">${B.fmtValue(cell(rv, cv), m ? m.fmt : 'int')}</td>`; })}</tr>`; })}</tbody></table><div role="status" aria-live="polite" data-testid="bi-explore-count" style="margin-top:8px;font-size:12px;color:var(--text-300)">${rowVals.length} baris · kondisi saat ini dipakai oleh ekspor CSV</div></div>` })}
          <div data-testid="bi-sql-sim" style="margin-top:16px">${renderSqlSim(ds, st, rg)}</div>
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
    function runSelectedPipeline() {
      scopeGuardRender();
      var stR = studio.get();
      var pipesR = stR.pipelines && stR.pipelines.length ? clone(stR.pipelines) : clone(PIPE_SEED);
      if (!sel || !pipesR.some(function (x) { return x && x.id === sel; })) sel = pipesR[0] ? pipesR[0].id : null;
      var pR = pipesR.find(function (x) { return x && x.id === sel; }) || pipesR[0];
      if (!pR) { try { ui.toast('error', 'Pipeline tidak ditemukan'); } catch (e) {} return; }
      var tbl = B.BI_TABLES[pR.table];
      if (!tbl) { try { ui.toast('error', 'Tabel sumber pipeline tidak ditemukan'); } catch (e) {} return; }
      var appliedR = applySteps(tbl.rows || [], pR.steps || []);
      var outRows = appliedR.out || [];
      var outKeys = outRows[0] ? Object.keys(outRows[0]).filter(function (k) { return k !== '_k'; }) : (tbl.columns || []).map(function (c) { return c.name; });
      var model = modelTableFromObjects(outKeys, outRows);
      var ownerSlug = 'anon';
      try {
        var ownerEmail = ((window.App && window.App.state && window.App.state.auth) || {}).email;
        ownerSlug = String(ownerEmail || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'anon';
      } catch (e) {}
      var dsId = 'ds-pipe-' + safePipelineSlug(pR.id) + '-' + ownerSlug;
      var tableId = 'mdl_' + dsId;
      var sourceId = tbl.source || ((stR.sources || [])[0] && stR.sources[0].id) || 'src-esthink';
      var runRec = {
        pipe: pR.name || 'Pipeline', pipeId: pR.id, at: fmtRunAt(new Date()), dur: '1 dtk',
        input: (tbl.rows || []).length, output: outRows.length, rej: appliedR.rejected || 0,
        status: 'Sukses', datasetId: dsId
      };
      update(function (s) {
        var dsList = clone(s.datasets || []);
        var exIdx = dsList.findIndex(function (d) { return d && d.id === dsId; });
        var exDs = exIdx >= 0 ? dsList[exIdx] : null;
        var rec = {
          id: dsId, name: pR.name || 'Hasil pipeline', desc: '', domain: 'Retail & F&B',
          siteDim: 'outlet', siteColumn: model.siteColumn, siteMapped: !!model.siteColumn,
          range: model.range, version: exDs ? ((exDs.version || 1) + 1) : 1,
          status: 'Terbit', updated: '25 Nov 2026', owner: 'Pipeline',
          tables: [tableId], sourceId: sourceId, origin: 'pipeline', pipelineId: pR.id,
          rls: !!model.siteColumn, certified: false,
          rows: model.rows.length, modelRows: model.rows, modelColumns: model.cols
        };
        if (exIdx >= 0) dsList[exIdx] = Object.assign({}, exDs, rec); else dsList.push(rec);
        var sources = clone(s.sources || []);
        var srcRec = sources.find(function (x) { return x && x.id === sourceId; });
        if (srcRec && (srcRec.tables || []).indexOf(tableId) < 0) srcRec.tables = (srcRec.tables || []).concat([tableId]);
        var runs = Array.isArray(s.pipelineRuns) ? s.pipelineRuns.slice() : [];
        runs.push(runRec);
        return Object.assign({}, s, { pipelines: clone(pipesR), datasets: dsList, sources: sources, pipelineRuns: runs });
      });
      runNotice = 'Pipeline "' + pR.name + '" dijalankan · ' + outRows.length + ' baris keluaran menjadi model "' + pR.name + '".';
      render();
      try { ui.toast('success', 'Pipeline "' + pR.name + '" dijalankan · 1 baris eksekusi ditambahkan ke Pipeline Monitor'); } catch (e) {}
      etOk('studio-prep-run');
    }
    function runsNow() {
      var stNow = studio.get();
      return monSeedRuns.concat(Array.isArray(stNow.pipelineRuns) ? stNow.pipelineRuns : []);
    }
    function onClick(e) {
      var t = e.target;
      var nextBtn = t.closest && t.closest('[data-bi-next-step]');
      if (nextBtn) { e.preventDefault(); gotoRoute(nextBtn.getAttribute('data-bi-next-step')); return; }
      var newPipe = t.closest && t.closest('[data-bi-prep-new]');
      if (newPipe) { if (!allowed('prep.edit')) return; var id = 'pl-' + Date.now().toString(36); setPipes(function (ps) { return ps.concat([{ id: id, name: 'Pipeline baru', table: 'transactions', schedule: 'Manual', steps: [] }]); }); sel = id; render(); return; }
      if (t.closest && t.closest('[data-bi-prep-run]')) { if (!allowed('prep.edit')) return; runSelectedPipeline(); return; }
      var addStep = t.closest && t.closest('[data-bi-prep-addstep]');
      if (addStep) { if (!allowed('prep.edit')) return; var kind = addStep.getAttribute('data-bi-prep-addstep'); patchPipe(function (x) { return Object.assign({}, x, { steps: (x.steps || []).concat([{ kind: kind }]) }); }); render(); if (kind === 'filter') etOk('studio-prep-step-added'); return; }
      var delStep = t.closest && t.closest('[data-bi-prep-delstep]');
      if (delStep) { if (!allowed('prep.edit')) return; var di = +delStep.getAttribute('data-bi-prep-delstep'); patchPipe(function (x) { return Object.assign({}, x, { steps: (x.steps || []).filter(function (_s, j) { return j !== di; }) }); }); render(); return; }
      var nodeBtn = t.closest && t.closest('[data-bi-lineage-node]');
      if (nodeBtn) { var nid = nodeBtn.getAttribute('data-bi-lineage-node'); focus = nid === focus ? null : nid; render(); if (focus && nid === 'm:pendapatan') etOk('studio-lineage-highlighted'); return; }
      if (t.closest && t.closest('[data-bi-lineage-clear]')) { focus = null; render(); return; }
      if (t.closest && t.closest('[data-bi-lineage-reset]')) { lineageQ = ''; lineageKind = 'semua'; lineageStatus = 'semua'; render(); return; }
      var eT = t.closest && t.closest('[data-bi-prep-template]');
      if (eT) { downloadText('template-dataset.csv', csvText([['outlet_id', 'tanggal', 'kategori', 'jumlah'], ['O-KGF', '2026-11-01', 'Elektronik', '12'], ['O-KMG', '2026-11-01', 'F&B', '30']]), 'text/csv;charset=utf-8'); return; }
      var eC = t.closest && t.closest('[data-bi-prep-commit]');
      if (eC) {
        if (!allowed('prep.edit')) return;
        scopeGuardRender();
        if (!uploadRes || !uploadRes.valid.length) { regNotice = 'Tidak ada baris valid untuk dicatat.'; render(); return; }
        var validRows = uploadRes.valid.slice();
        var model = modelTableFromUpload(uploadRes.headers, uploadRes.piiCols, validRows, siteColIdx);
        var regName = uploadRes.name.replace(/\.(csv|xlsx)$/i, '').replace(/[_-]+/g, ' ');
        var uploadOwnerSlug = 'anon';
        try {
          var uploadOwnerEmail = ((window.App && window.App.state && window.App.state.auth) || {}).email;
          uploadOwnerSlug = String(uploadOwnerEmail || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'anon';
        } catch (e) {}
        var slug = 'imp-' + hashStr(uploadRes.name + '|' + validRows.map(function (r) { return r.key; }).join('|')) + '-' + uploadOwnerSlug;
        var kept = validRows.length;
        var saved = false;
        try {
          saved = update(function (s) {
            var dsList = clone(s.datasets || []);
            var exIdx = dsList.findIndex(function (d) { return d && d.id === slug; });
            var exDs = exIdx >= 0 ? dsList[exIdx] : null;
            var tableId = 'mdl_' + slug;
            var sourceId = 'src-up-' + slug;
            var sources = clone(s.sources || []);
            var srcRec = sources.find(function (x) { return x && x.id === sourceId; });
            if (!srcRec) {
              srcRec = { id: sourceId, connector: 'file', name: 'Unggahan ' + (regName || 'dataset'), detail: uploadRes.name + ' · dibaca lokal', tables: [tableId], mode: 'Manual', schedule: 'Unggah ulang bila berubah', lastSync: 'baru saja (simulasi)', status: 'ok', owner: 'Pengunggah (simulasi)' };
              sources.push(srcRec);
            } else if ((srcRec.tables || []).indexOf(tableId) < 0) srcRec.tables = (srcRec.tables || []).concat([tableId]);
            var rec = {
              id: slug, name: regName || 'Dataset unggahan', desc: '', domain: 'Unggahan lokal',
              siteDim: 'outlet', siteColumn: model.siteColumn || null, siteMapped: !!model.siteColumn,
              range: model.range, version: exDs ? (exDs.version || 1) : 1, status: 'Terbit',
              owner: 'Pengunggah (simulasi)', updated: 'baru saja (simulasi)',
              tables: [tableId], sourceId: sourceId, origin: 'upload', rls: !!model.siteColumn, certified: false,
              rows: model.rows.length, modelRows: model.rows, modelColumns: model.cols, fileName: uploadRes.name
            };
            if (exIdx >= 0) dsList[exIdx] = Object.assign({}, exDs, rec); else dsList.push(rec);
            return Object.assign({}, s, { datasets: dsList, sources: sources });
          });
        } catch (e) { saved = false; }
        if (!saved) {
          uploadErr = 'Penyimpanan penuh atau tidak tersedia — unggahan dibatalkan dan tidak dicatat. Kosongkan ruang penyimpanan lalu coba lagi.';
          regNotice = '';
          render();
          try { if (ui && typeof ui.toast === 'function') ui.toast('error', 'Penyimpanan penuh — unggahan dibatalkan dan tidak dicatat.'); } catch (e) {}
          return;
        }
        uploadRes.valid.forEach(function (r) { committedKeys[r.key] = 1; });
        var same = registered.filter(function (r) { return r.slug === slug; })[0];
        if (same) same.rows += 0;
        else registered.push({ slug: slug, name: regName || 'Dataset unggahan', owner: 'Pengunggah (simulasi)', version: 'v1', fresh: 'Segar — baru saja (simulasi)', rows: validRows.length });
        regNotice = kept + ' baris dicatat ke registri dataset lokal (simulasi). Unggah berkas yang sama lagi tidak menambah baris.';
        revalidate();
        render(); etOk('studio-dataset-registered'); return;
      }
      var eE = t.closest && t.closest('[data-bi-prep-errors]');
      if (eE) {
        var rowsE = [['baris', 'alasan']].concat((uploadRes ? uploadRes.errors : []).map(function (x) { return [x.line, x.reason]; }));
        downloadText('alasan-penolakan.csv', csvText(rowsE)); return;
      }
      var mD = t.closest && t.closest('[data-bi-mon-detail]');
      if (mD) { var mi = +mD.getAttribute('data-bi-mon-detail'); monDetail = monDetail === mi ? -1 : mi; render(); if (monDetail === mi && mi === 3) etOk('studio-pipeline-detail-opened'); return; }
      var mR = t.closest && t.closest('[data-bi-mon-retry]');
      if (mR) {
        if (!allowed('prep.edit')) return;
        var ri = +mR.getAttribute('data-bi-mon-retry');
        var applyRetry = function (run) {
          if (!run) return;
          run.status = 'Sukses'; run.error = null; run.dur = run.dur && run.dur !== '—' ? run.dur : '18 dtk';
          if (run.input === 0) { run.input = 180; run.output = 175; }
          run.at = fmtRunAt(new Date());
        };
        if (ri < monSeedRuns.length) applyRetry(monSeedRuns[ri]);
        else {
          var uidx = ri - monSeedRuns.length;
          update(function (s) {
            var arr = Array.isArray(s.pipelineRuns) ? s.pipelineRuns.slice() : [];
            if (arr[uidx]) arr[uidx] = Object.assign({}, arr[uidx]);
            applyRetry(arr[uidx]);
            return Object.assign({}, s, { pipelineRuns: arr });
          });
        }
        monDetail = -1; render(); if (ri === 3) etOk('studio-pipeline-retried'); return;
      }
      var mE = t.closest && t.closest('[data-bi-mon-errors]');
      if (mE) {
        var ei = +mE.getAttribute('data-bi-mon-errors'); var er = runsNow()[ei];
        var rowsM = [['baris', 'pipeline', 'alasan']];
        for (var k2 = 1; k2 <= (er ? er.rej : 0); k2++) rowsM.push([k2, er.pipe, 'Contoh simulasi: baris ditolak saat eksekusi pipeline']);
        downloadText('alasan-penolakan-pipeline.csv', csvText(rowsM)); return;
      }
      var eL = t.closest && t.closest('[data-bi-lineage-export]');
      if (eL) {
        if (!allowed('lineage.export')) { try { ui.toast('error', 'Peran Anda tidak dapat mengekspor lineage.'); } catch (e) {} return; }
        var lblOf = {};
        (lineageData ? lineageData.nodes : []).forEach(function (n) { lblOf[n.id] = n.label; });
        var outL = [['dari', 'ke']];
        (lineageData ? lineageData.edges : []).forEach(function (e) { outL.push([lblOf[e[0]] || e[0], lblOf[e[1]] || e[1]]); });
        downloadText('lineage.csv', csvText(outL)); etOk('studio-lineage-exported'); return;
      }
      if (t.closest && t.closest('[data-bi-explore-export]') && window.__biExploreCsv) { window.__biExploreCsv(); if (rowDim === 'region' && measure === 'pendapatan' && outlets.length === 1) etOk('gap-i-s12-exported'); return; }
      var sqlRun = t.closest && t.closest('[data-bi-sql-run]');
      if (sqlRun) {
        scopeGuardRender();
        var stS = studio.get();
        var dss = (stS.datasets || [])[0] || {};
        var rgS = dss.range || DEFAULT_RANGE;
        var qEl = el.querySelector('[data-bi-sql-q]');
        var q = qEl ? qEl.value : '';
        sqlSim = runSqlSim(q, dss, stS, rgS);
        // audit tidak perlu disimpan; runSqlSim sudah mendorong ke sqlAudit
        render();
        if (sqlSim.kind === 'ok' && sqlSim.sql.toUpperCase().indexOf('TRANSAKSI_POS_HARIAN') >= 0) etOk('gap-i-s13-ok');
        return;
      }
      var sqlSample = t.closest && t.closest('[data-bi-sql-sample]');
      if (sqlSample) {
        scopeGuardRender();
        var stS2 = studio.get();
        var dss2 = (stS2.datasets || [])[0] || {};
        var rgS2 = dss2.range || DEFAULT_RANGE;
        sqlSim = runSqlSample(dss2, stS2, rgS2);
        render();
        if (sqlSim.kind === 'sample-ok') etOk('gap-i-s13-sample-ok');
        return;
      }
    }
    function onChange(e) {
      var t = e.target;
      if (t.matches && t.matches('[data-bi-prep-pipe]')) { sel = t.value; render(); return; }
      if (t.matches && t.matches('[data-bi-prep-name]')) { if (!allowed('prep.edit')) return; patchPipe(function (x) { return Object.assign({}, x, { name: t.value }); }); return; }
      if (t.matches && t.matches('[data-bi-prep-table]')) { if (!allowed('prep.edit')) return; patchPipe(function (x) { return Object.assign({}, x, { table: t.value, steps: [] }); }); render(); return; }
      if (t.matches && t.matches('[data-bi-prep-schedule]')) { if (!allowed('prep.edit')) return; patchPipe(function (x) { return Object.assign({}, x, { schedule: t.value }); }); return; }
      if (t.matches && t.matches('[data-bi-prep-upload]')) { if (!allowed('prep.edit')) { t.value = ''; return; } var f = t.files && t.files[0]; if (f) handleUpload(f); t.value = ''; return; }
      scopeGuardRender();
      if (t.matches && t.matches('[data-bi-prep-sitecol]')) { if (!allowed('prep.edit')) return; siteColIdx = +t.value; revalidate(); render(); return; }
      if (t.matches && t.matches('[data-bi-mon-status]')) { monStatus = t.value; monDetail = -1; render(); return; }
      if (t.matches && t.matches('[data-bi-mon-pipe]')) { monPipe = t.value; monDetail = -1; render(); return; }
      if (t.matches && t.matches('[data-bi-lineage-kind]')) { lineageKind = t.value; render(); return; }
      if (t.matches && t.matches('[data-bi-lineage-status]')) { lineageStatus = t.value; render(); return; }
      var stepEl = t.closest && t.closest('[data-bi-prep-step]');
      if (stepEl) { if (!allowed('prep.edit')) return; var idx = +stepEl.getAttribute('data-bi-prep-step'); var fld = stepEl.getAttribute('data-bi-prep-field'); var v = t.value; patchPipe(function (x) { return Object.assign({}, x, { steps: (x.steps || []).map(function (y, j) { return j === idx ? Object.assign({}, y, Object.assign({}, Object.fromEntries([[fld, v]]))) : y; }) }); }); render(); return; }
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
      if (t.matches && t.matches('[data-bi-sql-q]')) { /* teks disimpan di textarea DOM; render hanya saat run */ return; }
    }
    function onInput(e) {
      var t = e.target;
      if (t.matches && t.matches('[data-bi-sql-q]')) { return; } // nilai dibaca langsung dari DOM saat run; jangan render ulang (fokus aman)
      if (t.matches && t.matches('[data-bi-lineage-search]')) {
        lineageQ = t.value;
        render();
        var linp = el.querySelector('[data-bi-lineage-search]');
        if (linp) { linp.focus(); try { linp.setSelectionRange(linp.value.length, linp.value.length); } catch (err) {} }
        return;
      }
      var stepEl = t.closest && t.closest('[data-bi-prep-step]');
      if (stepEl) { if (!allowed('prep.edit')) return; var idx = +stepEl.getAttribute('data-bi-prep-step'); var fld = stepEl.getAttribute('data-bi-prep-field'); var v = t.value; patchPipe(function (x) { return Object.assign({}, x, { steps: (x.steps || []).map(function (y, j) { return j === idx ? Object.assign({}, y, Object.assign({}, Object.fromEntries([[fld, v]]))) : y; }) }); }); return; }
      if (t.matches && t.matches('[data-bi-prep-name]')) { if (!allowed('prep.edit')) return; patchPipe(function (x) { return Object.assign({}, x, { name: t.value }); }); }
    }
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    el.addEventListener('input', onInput);
    el[studioCleanup] = dispose;
    render();
    return dispose;

    function dispose() {
      if (destroyed) return;
      destroyed = true;
      delete el[studioCleanup];
      sqlSim = null; sqlAudit = [];
      studio.dispose();
      el.removeEventListener('click', onClick);
      el.removeEventListener('change', onChange);
      el.removeEventListener('input', onInput);
      delete window.__biExploreCsv;
    }
  }

  window.__biStudio = {
    createStudio: createStudio,
    DEFAULT_RANGE: DEFAULT_RANGE,
    clone: clone,
    STEPS: STEPS,
    scopeOf: scopeOf,
    can: can,
    guardPage: guardPage,
    scopedOutlets: scopedOutlets,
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
