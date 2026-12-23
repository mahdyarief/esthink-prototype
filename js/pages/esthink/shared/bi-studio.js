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
        '.bi-mon button,.bi-mon a,.bi-mon select,.bi-lineage button,.bi-lineage a,.bi-lineage select,.bi-lineage input,[data-bi-health-monitor]{min-height:44px}' +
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
    { n: 1, id: 'esthink-sources', label: 'Sumber Data', icon: 'Database' },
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
        parts.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-step="${s.id}"${on ? h` aria-current="step"` : ''} style="color:${on ? 'var(--cyan)' : 'var(--text-300)'};font-weight:${on ? 700 : 500};gap:6px">${icon(s.icon, 13)}${s.label}</button>`);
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
    var B = syncStudioLib(), none = { all: false, outlets: [], names: [] };
    try { return B && typeof B.scopeOf === 'function' ? B.scopeOf(user) : none; }
    catch (e) { return none; }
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
  // ── dipakai beberapa halaman Studio ──
  var VIS_ICON = { kpi: 'Hash', bar: 'BarChart3', hbar: 'BarChartHorizontal', stacked: 'BarChartBig', line: 'LineChart', area: 'AreaChart', combo: 'Combine', donut: 'PieChart', scatter: 'ScatterChart', table: 'Table2', matrix: 'Grid3x3', heatmap: 'Grid2x2', gauge: 'Gauge', funnel: 'Filter', denah: 'Map', text: 'Type' };
  var OP_SYMBOL = { '/': '÷', '-': '−', '+': '+', '*': '×' };
  function iconFor(type) { return VIS_ICON[type] || 'Hash'; }
  function num(n) { return Number(n || 0).toLocaleString('id-ID'); }
  function nowText() { return new Date().toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function etOk(detail) { try { window.dispatchEvent(new CustomEvent('et:success', { detail: detail })); } catch (e) {} }
  function currentEmail() {
    var auth = (App.state && App.state.auth) || {};
    return String(auth.email || '').trim().toLowerCase();
  }
  /** Metrik hitung ini dibuat atau dimiliki akun aktif. */
  function isCreator(c) {
    var me = currentEmail();
    if (!me || !c) return false;
    return [c.createdBy, c.ownerEmail].some(function (x) { return String(x || '').trim().toLowerCase() === me; });
  }
  function blockingUsers(B, st, id) {
    return B.usersOf(st, 'measure', id).filter(function (u) {
      return u.kind === 'dashboard' || u.kind === 'question' || u.kind === 'metric';
    });
  }
  /** what: 'Metrik' atau 'Ukuran hitung'. */
  function usageMessage(what, label, users) {
    var parts = [['dashboard', 'Dashboard'], ['question', 'Question'], ['metric', 'Metrik turunan']].map(function (k) {
      var names = users.filter(function (u) { return u.kind === k[0]; }).map(function (u) { return u.name; });
      return names.length ? k[1] + ': ' + names.join(', ') : '';
    }).filter(Boolean);
    return what + ' "' + label + '" tidak dapat dihapus karena masih dipakai oleh ' + parts.join('; ') + '.';
  }
  function drillTargetOf(B, dim, v, measureDefs, calcDefs) {
    var next = (B.BI_DRILL || {})[dim];
    if (!next) return null;
    var tables = ((B.BI_DIMS || []).find(function (d) { return d.id === next; }) || {}).tables || [];
    return v.values.length && v.values.every(function (id) { return B.tablesOfMeasure(id, measureDefs, calcDefs).every(function (t) { return tables.indexOf(t) >= 0; }); }) ? next : null;
  }
  function closestCardId(t) {
    var c = t.closest && t.closest('[data-bi-card]');
    return c ? c.getAttribute('data-bi-card') : null;
  }
  /** Lepas grafik dan pendengar kartu sebelum digambar ulang. */
  function releaseCards(mounts, destroys) {
    mounts.forEach(function (m) { try { if (m && m.destroy) m.destroy(); } catch (e) {} });
    destroys.forEach(function (d) { try { d(); } catch (e) {} });
  }
  /** Pasang grafik tiap kartu. gone(): halaman sudah ditutup; keep(d): simpan pelepasnya. */
  function mountCards(el, B, specs, mounts, gone, keep) {
    specs.forEach(function (entry) {
      var host = el.querySelector('[data-bi-card="' + entry.vid + '"] [data-bi-chart-host]');
      if (!host) return;
      B_ref = B;
      var pending = mountChart(host, entry.spec, entry.onPick);
      mounts.push(pending);
      pending.then(function (d) { if (!d) return; if (gone()) { try { d(); } catch (e) {} } else keep(d); });
    });
  }
  function datasetOptions(datasets, selected) {
    return datasets.map(function (d) { return h`<option value="${d.id}"${selected === d.id ? h` selected` : ''}>${d.domain ? d.domain + ' · ' : ''}${d.name}</option>`; });
  }
  function failedCard(v, text, attrs) {
    return h`<div class="card px-[12px] py-[12px]"${attrs || ''} data-bi-fail style="grid-column:span ${v.w || 6};min-height:96px;display:flex;flex-direction:column;gap:8px;justify-content:center;align-items:flex-start">
      <div role="alert" style="font-size:12px;color:var(--down);display:flex;gap:6px;align-items:flex-start">${icon('AlertTriangle', 14)} <span>Data gagal dimuat: ${text}</span></div>
      <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-retry>${icon('RefreshCw', 12)} Coba lagi</button>
    </div>`;
  }
  function crossTag(B, cross, prefix) {
    return h`<div style="margin-bottom:10px"><span class="tag" style="display:inline-flex;gap:6px;align-items:center">${icon('MousePointerClick', 12)} ${prefix || ''}${dimName(B, cross.dim)} = ${B.dimLabel(cross.dim, cross.value)} <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:2px" aria-label="Hapus filter" data-bi-clear-cross>${icon('X', 11)}</button></span></div>`;
  }
  // ── dipakai halaman Sumber Data, Registry Konektor, dan Perangkat & Collector ──
  var STICKY_TD = 'position:sticky;right:0;background:var(--bg-surface);z-index:1';
  var STICKY_TH = 'right:0;z-index:2';
  var ACTION_TH = h`<th style="${STICKY_TH}"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Aksi</span></th>`;
  function sourceDenied(role) { return 'Peran akun aktif tidak berhak ' + (role === 'target' ? 'mengajukan tujuan.' : 'menambah atau mengubah sumber data.'); }
  function requireSourceEdit(role) {
    if (can('source.edit')) return true;
    ui.toast('error', sourceDenied(role));
    return false;
  }
  function restoreFocus(el, trigger, sel) {
    var target = trigger && trigger.isConnected ? trigger : el.querySelector(sel);
    if (target) target.focus();
  }
  /** Label kecil di atas nilainya. valueStyle mengganti gaya nilai bawaan. */
  function labelValue(label, value, valueStyle) {
    return h`<div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:3px">${label}</div><div style="${valueStyle || 'font-size:12.5px;color:var(--text-100);line-height:1.45'}">${value}</div></div>`;
  }
  /** Bungkus isi halaman supaya tombol dan tautan tombol minimal 44 px di layar kecil. */
  function touchScope(body) {
    return h`<div data-esthink-page-scope><style>@media (max-width:600px){[data-esthink-page-scope] :is(button,a.btn-sm-outline){min-height:44px}[data-esthink-page-scope] button:has(>svg:only-child){min-width:44px}}</style>${body}</div>`;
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
  function isFlatType(type) { return ['kpi', 'gauge', 'text'].indexOf(type) >= 0; }
  var isFlat = function (v) { return isFlatType(v.type) || (v.type === 'funnel' && !(v.axis || []).length); };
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
    return { rows: rows, notes: res.notes, total: res.total(rows), cut: rows.length < res.rows.length };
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
  function dataTable(B, data, dims, ms, pickAttr) {
    var rows = data.rows;
    var totals = ms.map(function (m) { var t = data.total[m.id]; return m.fmt === 'pct' ? null : t == null && m.agg === 'sum' ? 0 : t; });
    var head = dims.map(function (d) { return h`<th>${dimName(B, d)}</th>`; }).concat(ms.map(function (m) { return h`<th style="text-align:right">${m.label}</th>`; }));
    var body = rows.map(function (r) {
      var cells = dims.map(function (d) { return h`<td style="font-weight:500">${B.dimLabel(d, r[d])}</td>`; })
        .concat(ms.map(function (m) { return h`<td style="text-align:right;font-family:var(--font-mono);font-size:12px">${B.fmtValue(r[m.id], m.fmt)}</td>`; }));
      var rowAttr = dims.length && pickAttr ? h` data-bi-pick-dim="${dims[0]}" data-bi-pick-value="${String(r[dims[0]])}" style="cursor:pointer"` : '';
      return h`<tr${rowAttr}>${cells}</tr>`;
    });
    var totalRow = dims.length ? h`<tr style="font-weight:700;background:var(--bg-overlay)"><td colspan="${dims.length}">${data.cut ? 'Total ' + rows.length + ' baris yang tampil' : 'Total'}</td>${totals.map(function (t, i) { return h`<td style="text-align:right;font-family:var(--font-mono);font-size:12px">${t == null ? '' : B.fmtValue(t, ms[i].fmt)}</td>`; })}</tr>` : '';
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
    if (visual.type === 'table') return { html: dataTable(B, data, visual.axis || [], (visual.values || []).map(M), hasPick), notes: notes };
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
      spec.chartType = visual.type === 'hbar' || visual.type === 'stacked' ? 'bar' : visual.type === 'combo' ? 'combo' : visual.type;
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
      var opSym = OP_SYMBOL[f.op] || f.op;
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


  // ── Lineage dan Explore. Data Preparation ada di components/pipeline-canvas.js,
  // Pipeline Monitor di components/pipeline-monitor.js.
  function lineageNodeType(id) {
    var p = String(id == null ? '' : id).split(':')[0];
    return ({ s: 'source', t: 'table', d: 'dataset', m: 'metric', w: 'widget', q: 'question', p: 'pipeline' })[p] || 'other';
  }
  function csvCell(v) { var s = v == null ? '' : String(v); return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function csvText(rows) { return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n'); }
  function downloadText(name, text, type) {
    var blob = new Blob([text], { type: type || 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); var url = URL.createObjectURL(blob);
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }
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
    var studio = createStudio(B, function () { render(); });
    var destroyed = false;
    var focus = null;
    var initialQuery = hashQueryParams();
    if (initialQuery.node) focus = String(initialQuery.node);
    var dsId = null, rowDim = 'outlet', colDim = '', measure = 'pendapatan', outlets = [];
    var sqlSim = null, sqlAudit = []; // FR-S13: simulasi SQL read-only lokal (sesi halaman saja)
    function scopeGuardRender() {
      var scope = studioScopeKeyOf(null);
      if (scope !== cacheScope) { cache = null; cacheScope = scope; sqlSim = null; sqlAudit = []; lineageQ = ''; lineageKind = 'semua'; lineageStatus = 'semua'; }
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

    var lineageData = null;
    var lineageQ = '', lineageKind = 'semua', lineageStatus = 'semua';
    var LINEAGE_PAGE_ACTION = { 'esthink-sources': 'source.edit', 'esthink-bi-model': 'model.edit', 'esthink-bi-metric': 'metric.create', 'esthink-bi-dash': 'dashboard.create', 'esthink-bi-question': 'question.create', 'esthink-bi-prep': 'prep.view' };
    function lineageOpenTarget(nodeId, st) {
      var to = lineageTargetOf(nodeId, st);
      return to && allowed(LINEAGE_PAGE_ACTION[to.href.slice(2).split('?')[0]]) ? to : null;
    }
    function lineageTargetOf(nodeId, st) {
      var parts = String(nodeId || '').split(':');
      var p = parts[0];
      var rest = parts.slice(1).join(':');
      if (p === 's') return { href: '#/esthink-sources', label: 'Buka Sumber Data' };
      if (p === 't') {
        if (rest.indexOf('mdl_') === 0) return { href: '#/esthink-bi-model?open=' + encodeURIComponent(rest.slice(4)), label: 'Buka Model Data' };
        var dsT = (st.datasets || []).find(function (d) { return d && (d.tables || []).indexOf(rest) >= 0; });
        if (dsT) return { href: '#/esthink-bi-model?open=' + encodeURIComponent(dsT.id), label: 'Buka Model Data' };
        return { href: '#/esthink-sources', label: 'Buka Sumber Data' };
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
      // Pipeline milik akun lain tidak ada di Data Preparation akun ini.
      if (p === 'p' && (st.pipelineRuns || []).some(function (r) { return r && r.pipeId === rest; })) return { href: '#/esthink-bi-prep?pipe=' + encodeURIComponent(rest), label: 'Buka Data Preparation' };
      return null;
    }
    function renderLineage() {
      scopeGuardRender();
      if (!guardPage(el, 'lineage.view', B)) return;
      var canLineageExport = B && typeof B.can === 'function' ? !!B.can('lineage.export') : false;
      var st = studio.get(); lineageData = { nodes: [], edges: [] };
      var N = [], E = [];
      var chained = (st.datasets || []).filter(function (d) { return d && d.lineage; });
      var viaPipeline = {}; // tabel hasil pipeline tersambung lewat rantainya, bukan langsung dari sumber
      chained.forEach(function (d) { (d.tables || []).forEach(function (t) { viaPipeline[t] = true; }); });
      (st.sources || []).forEach(function (s) { N.push({ id: 's:' + s.id, col: 0, label: s.name, status: '' }); (s.tables || []).forEach(function (t) { if ((B.BI_TABLES || {})[t] && !viaPipeline[t]) E.push(['s:' + s.id, 't:' + t]); }); });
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
      chained.forEach(function (d) {
        d.lineage.nodes.forEach(function (n) {
          var old = N.find(function (x) { return x.id === n.id; });
          if (!old) N.push({ id: n.id, col: n.type === 'source' ? 0 : 1, label: n.label, note: n.note || '', status: '' });
          else if (n.type === 'table') { old.label = n.label; old.note = old.note || n.note || ''; N.splice(N.indexOf(old), 1); N.push(old); } // urut sesuai rantai
          else if (n.type === 'pipeline' && old.label !== n.label && String(old.note).indexOf(n.label) < 0) old.note = [old.note, 'Model ' + d.name + ' memakai ' + n.label].filter(Boolean).join('. ');
        });
        d.lineage.edges.forEach(function (e) { if (!E.some(function (x) { return x[0] === e[0] && x[1] === e[1]; })) E.push(e); });
      });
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
      // Jalur yang tersorot naik ke atas kolom supaya terlihat tanpa menggulir.
      if (related) filtered = filtered.filter(function (n) { return related.has(n.id); }).concat(filtered.filter(function (n) { return !related.has(n.id); }));
      var openTarget = focus ? lineageOpenTarget(focus, st) : null;
      var COLS = [['Sumber', 'Database'], ['Tabel & pipeline', 'Table2'], ['Dataset', 'Layers'], ['Metrik', 'Sigma'], ['Widget', 'LayoutDashboard']];
      var colsHtml = COLS.map(function (cc, ci) {
        var nodes = filtered.filter(function (n) { return n.col === ci; }).map(function (n) {
          var on = !related || related.has(n.id);
          return h`<button type="button" data-bi-lineage-node="${n.id}" style="text-align:left;padding:7px 9px;border-radius:6px;border:1px solid ${n.id === focus ? 'var(--cyan)' : 'var(--border-dim)'};background:${n.id === focus ? 'var(--bg-overlay)' : 'var(--bg-surface)'};opacity:${on ? 1 : 0.25};cursor:pointer;font-size:11.5px;color:var(--text-100)">${n.label}${n.calc ? h`<span style="font-size:9.5px;color:var(--text-300)"> · turunan</span>` : ''}${n.note ? h`<div data-bi-lineage-note style="font-size:10px;color:var(--text-300);margin-top:2px;overflow-wrap:anywhere">${n.note}</div>` : ''}</button>`;
        });
        return h`<div><div style="font-size:10.5px;font-weight:700;color:var(--text-300);letter-spacing:.05em;text-transform:uppercase;margin-bottom:6px">${icon(cc[1], 11)} ${cc[0]}</div><div style="display:grid;gap:6px">${nodes}</div></div>`;
      });
      var kindOpts = [['semua', 'Semua jenis'], ['source', 'Sumber'], ['table', 'Tabel'], ['pipeline', 'Pipeline'], ['dataset', 'Dataset'], ['metric', 'Metrik'], ['widget', 'Widget']].map(function (o2) { return h`<option value="${o2[0]}"${kindFilter === o2[0] ? h` selected` : ''}>${o2[1]}</option>`; });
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
        subtitle: 'Telusuri asal angka: sumber → tabel & pipeline → dataset → metrik → widget. Klik satu simpul untuk menyorot jalurnya.',
        body: h`<div class="bi-lineage">${toolbar}${bodyHtml}</div>`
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
      var dsOpts = datasetOptions(datasets, ds.id);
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
      if (mode === 'lineage') renderLineage();
      else renderExplore();
    }
    function onClick(e) {
      var t = e.target;
      var nextBtn = t.closest && t.closest('[data-bi-next-step]');
      if (nextBtn) { e.preventDefault(); gotoRoute(nextBtn.getAttribute('data-bi-next-step')); return; }
      var nodeBtn = t.closest && t.closest('[data-bi-lineage-node]');
      if (nodeBtn) { var nid = nodeBtn.getAttribute('data-bi-lineage-node'); focus = nid === focus ? null : nid; render(); var again = el.querySelector('[data-bi-lineage-node="' + nid.replace(/["\\]/g, '\\$&') + '"]'); if (again) again.focus(); if (focus && nid === 'm:pendapatan') etOk('studio-lineage-highlighted'); return; }
      if (t.closest && t.closest('[data-bi-lineage-clear]')) { focus = null; render(); return; }
      if (t.closest && t.closest('[data-bi-lineage-reset]')) { lineageQ = ''; lineageKind = 'semua'; lineageStatus = 'semua'; render(); return; }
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
      scopeGuardRender();
      if (t.matches && t.matches('[data-bi-lineage-kind]')) { lineageKind = t.value; render(); return; }
      if (t.matches && t.matches('[data-bi-lineage-status]')) { lineageStatus = t.value; render(); return; }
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
    STICKY_TD: STICKY_TD,
    STICKY_TH: STICKY_TH,
    ACTION_TH: ACTION_TH,
    icon: icon,
    iconFor: iconFor,
    num: num,
    nowText: nowText,
    etOk: etOk,
    currentEmail: currentEmail,
    isCreator: isCreator,
    blockingUsers: blockingUsers,
    usageMessage: usageMessage,
    drillTargetOf: drillTargetOf,
    closestCardId: closestCardId,
    mountCards: mountCards,
    releaseCards: releaseCards,
    datasetOptions: datasetOptions,
    failedCard: failedCard,
    crossTag: crossTag,
    isFlatType: isFlatType,
    OP_SYMBOL: OP_SYMBOL,
    normalizeOutletKey: normalizeOutletKey,
    sourceDenied: sourceDenied,
    requireSourceEdit: requireSourceEdit,
    restoreFocus: restoreFocus,
    labelValue: labelValue,
    touchScope: touchScope,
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
    BI_COLORS: BI_COLORS,
    csvText: csvText,
    downloadText: downloadText
  };
})();
