// bi-dash-viewer.js — ported gallery + viewer from BiDashboards.jsx (incl.
// PinnedDashboard). Loaded by esthink-bi-dash.js and esthink-pinned.js via App.load.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };
  var VIS_ICON = { kpi: 'Hash', bar: 'BarChart3', hbar: 'BarChartHorizontal', stacked: 'BarChartBig', line: 'LineChart', area: 'AreaChart', combo: 'Combine', donut: 'PieChart', scatter: 'ScatterChart', table: 'Table2', matrix: 'Grid3x3', heatmap: 'Grid2x2', gauge: 'Gauge', funnel: 'Filter', denah: 'Map', text: 'Type' };
  var ROLES = ['Organization Admin', 'Outlet Manager', 'Operations', 'Commercial', 'CX Manager', 'Executive Viewer', 'Data Analyst'];
  var INTERVALS = [[30, '30 detik'], [60, '1 menit'], [300, '5 menit']];

  function mount(el, ctx, intel, P) {
    var B = ctx._B, SH = ctx._SH;
    var clone = SH.clone;
    var destroyed = false, destroys = [], pendingMounts = [], tvTimer = null;
    var studio = SH.createStudio(B, function () { if (!suppress) render(); });
    var suppress = false;
    var openId = ctx.params && ctx.params.open ? ctx.params.open : null;
    var domain = 'Semua';
    var range = null, site = 'all', slicerVals = {}, cross = null;
    var tv = false, every = 60, tick = new Date();
    var modal = null, shareRoles = null, sched = null, schedEmail = '';
    var shareDashRoles = null;
    var viewAs = 'self';
    var drillOnMap = {}, drillPath = {};
    var showArchived = false;
    var currentPick = null;
    var seedIdsCache = null;
    var AL = null, evalCtx = null, scopeNow = null, lastEvalErr = '', evalSig = null;

    function canDo(action) {
      try {
        if (SH && typeof SH.can === 'function') return SH.can(action) === true;
        if (B && typeof B.can === 'function') return B.can(action) === true;
      } catch (e) {}
      return false;
    }
    function readScope() {
      try {
        if (!B || typeof B.scopeOf !== 'function') return null;
        var s = B.scopeOf();
        if (!s || typeof s !== 'object') return null;
        if (s.all === true) return { all: true };
        if (s.all === false && Array.isArray(s.outlets) && Array.isArray(s.names)) {
          return { all: false, outlets: s.outlets.slice(), names: s.names.slice() };
        }
        return null;
      } catch (e) { return null; }
    }
    function showNoAccess() {
      try {
        el.innerHTML = String(ui.esthinkPage({
          title: 'Tidak ada akses', domain: 'Analytics Studio',
          subtitle: 'Peran akun aktif tidak memiliki akses ke halaman ini',
          body: h`<div data-bi-no-access="1">${ui.emptyState({ icon: 'ShieldOff', title: 'Tidak ada akses', hint: 'Peran akun aktif tidak memiliki akses ke halaman ini. Kembali ke Dashboard untuk melanjutkan.', action: h`<a href="#/esthink-bi-dash" class="btn-sm" data-bi-go-dashboard>${icon('LayoutDashboard', 11)} Ke Dashboard</a>` })}</div>`
        }));
      } catch (e) { try { el.textContent = 'Tidak ada akses.'; } catch (e2) {} }
    }
    function showScopeDenied() {
      if (tvTimer) { clearInterval(tvTimer); tvTimer = null; }
      try {
        el.innerHTML = String(ui.esthinkPage({
          title: 'Tidak ada akses', domain: intel ? 'Intelligence' : 'Analytics Studio',
          subtitle: 'Cakupan outlet akun tidak dapat dibaca',
          body: h`<div data-bi-no-access="1">${ui.emptyState({ icon: 'ShieldOff', title: 'Tidak ada akses', hint: 'Cakupan outlet akun tidak dapat dibaca. Kembali ke Dashboard untuk melanjutkan.', action: h`<a href="#/esthink-bi-dash" class="btn-sm" data-bi-go-dashboard>${icon('LayoutDashboard', 11)} Ke Dashboard</a>` })}</div>`
        }));
      } catch (e) { try { el.textContent = 'Tidak ada akses.'; } catch (e2) {} }
    }
    function modelAccessOf(st, dsId) {
      try {
        if (B && typeof B.modelAccess === 'function') return B.modelAccess(st, dsId);
      } catch (e) {}
      return 'revoked';
    }
    function normOutletKey(v) {
      return String(v == null ? '' : v).trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    }

    function seedDashboardIds() {
      if (seedIdsCache) return seedIdsCache;
      seedIdsCache = {};
      try {
        var seed = typeof B.seedStudio === 'function' ? B.seedStudio() : null;
        ((seed && seed.dashboards) || []).forEach(function (d) { if (d && d.id) seedIdsCache[d.id] = true; });
      } catch (e) {}
      return seedIdsCache;
    }
    function etOk(detail) { try { window.dispatchEvent(new CustomEvent('et:success', { detail: detail })); } catch (e) {} }
    function currentAuthEmail() {
      var stt = (window.App && window.App.state) || ctx.state || {};
      var auth = stt.auth || {};
      return String(auth.email || '').trim().toLowerCase();
    }
    function currentAuthName() {
      var stt = (window.App && window.App.state) || ctx.state || {};
      var auth = stt.auth || {};
      return String(auth.name || '').trim() || 'Citra Lestari';
    }
    function isOwner(d) {
      if (!d || d.kind === 'template' || d.owner === 'Estrada (template)') return false;
      var ow = String(d.ownerEmail || '').trim().toLowerCase();
      if (ow) { var em = currentAuthEmail(); return !!em && ow === em; }
      if (seedDashboardIds()[d.id]) return false;
      return d.status === 'Draf' || d.kind === 'custom' || !d.kind;
    }
    function canEdit(d) {
      if (typeof B.canEditDashboard === 'function') { try { return !!B.canEditDashboard(d); } catch (e) {} }
      return isOwner(d);
    }
    function showControls(d) {
      if (!d) return false;
      if (!canDo('dashboard.create')) return false;
      if (d.kind === 'template') return true;
      return canEdit(d);
    }
    function drillTargetOf(dim, v, measureDefs, calcDefs) {
      var next = (B.BI_DRILL || {})[dim];
      if (!next) return null;
      var tables = ((B.BI_DIMS || []).find(function (d) { return d.id === next; }) || {}).tables || [];
      return v.values.length && v.values.every(function (id) { return B.tablesOfMeasure(id, measureDefs, calcDefs).every(function (t) { return tables.indexOf(t) >= 0; }); }) ? next : null;
    }
    function closestCardId(t) {
      var c = t.closest && t.closest('[data-bi-card]');
      return c ? c.getAttribute('data-bi-card') : null;
    }

    function outletChoices(ds) {
      var sc = scopeNow;
      if (!sc) return [];
      var vals = [];
      var dim = ds && ds.siteDim;
      try {
        if (dim && typeof B.distinctValues === 'function') {
          var raw = B.distinctValues(dim);
          if (Array.isArray(raw)) vals = raw.filter(function (x) { return x != null && String(x).trim() !== ''; });
        }
      } catch (e) { vals = []; }
      if (sc.all) {
        if (vals.length) return vals;
        return (B.BI_OUTLETS || []).map(function (o) { return o && o.outlet; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
      }
      var keys = {};
      (sc.outlets || []).concat(sc.names || []).forEach(function (x) { var k = normOutletKey(x); if (k) keys[k] = true; });
      var filtered = vals.filter(function (v) { return keys[normOutletKey(v)]; });
      if (!filtered.length && dim === 'outlet') {
        filtered = (sc.names || []).filter(function (n) {
          return !vals.length || vals.some(function (v) { return normOutletKey(v) === normOutletKey(n); });
        });
      }
      return filtered.filter(function (v, i, a) { return a.indexOf(v) === i; });
    }
    function viewAsHtml(ds) {
      var opts = [h`<option value="self"${viewAs === 'self' ? ' selected' : ''}>Akses saya</option>`].concat(outletChoices(ds).map(function (o) {
        return h`<option value="${o}"${viewAs === o ? ' selected' : ''}>Outlet Manager · ${o}</option>`;
      }));
      return h`<label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-300);min-width:0;max-width:100%">Lihat sebagai<select data-bi-viewas aria-label="Lihat sebagai" class="select" style="width:auto;padding:4px 8px;min-width:0;max-width:100%">${opts}</select></label>`;
    }
    function freshMeta(fr) {
      var kind = (fr && fr.kind) || 'ok';
      return {
        kind: kind,
        label: kind === 'ok' ? 'Data terkini' : kind === 'failed' ? 'Gagal memuat' : 'Data lama',
        tone: kind === 'ok' ? 'ok' : kind === 'failed' ? 'bad' : 'warn',
        text: (fr && fr.text) || ''
      };
    }
    var HEALTH = { ok: ['Data normal', 'ok', 'CheckCircle2'], sebagian: ['Sebagian', 'warn', 'AlertTriangle'], gagal: ['Run gagal', 'bad', 'AlertTriangle'] };
    // Hanya dataset hasil pipeline yang punya health; dataset lain tidak mendapat bilah.
    function healthBar(health) {
      if (!health) return '';
      var m = HEALTH[health.kind];
      return h`<div class="card px-[10px] py-[8px]" data-bi-dash-health="${health.kind}" role="status" style="display:flex;flex-direction:row;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
        ${icon(m[2], 14)} ${SH.pill(m[0], m[1])}
        <span style="font-size:12px;color:var(--text-200);min-width:0;overflow-wrap:anywhere">${P.healthText(health)}</span>
        ${!tv && canDo('pipeline.view') ? h`<a href="#/esthink-bi-pipeline" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-health-monitor style="margin-left:auto">${icon('Activity', 12)} Lihat Pipeline Monitor</a>` : ''}
      </div>`;
    }
    function activeDashDs() {
      var st = studio.get();
      var d = openId ? (st.dashboards || []).find(function (x) { return x.id === openId; }) : null;
      if (!d) return null;
      return (st.datasets || []).find(function (x) { return x.id === d.dataset; }) || null;
    }

    function update(fn) {
      suppress = true;
      var ok = false;
      try { ok = studio.update(fn) === true; } finally { suppress = false; }
      return ok;
    }
    function dashById(id) { return studio.get().dashboards.find(function (d) { return d.id === id; }); }
    function dup(d) {
      if (!d || !canDo('dashboard.create')) return null;
      var c = clone(d); c.id = B.uid('dash'); c.name = d.name + ' (salinan)'; c.kind = 'custom'; c.owner = currentAuthName(); c.ownerEmail = currentAuthEmail(); c.updated = '25 Nov 2026';
      c.status = 'Draf'; c.pinned = false; delete c.archived; delete c.draft;
      var saved = update(function (s) { return Object.assign({}, s, { dashboards: s.dashboards.concat([c]) }); });
      if (!saved) return null;
      ui.toast('success', 'Salinan dibuat · bisa diubah bebas tanpa mengganggu dashboard asal');
      return c;
    }
    function thumbHtml(d) {
      var cells = (d.visuals || []).slice(0, 8).map(function (v) {
        var bg = v.type === 'kpi' ? 'rgba(99,102,241,.25)' : v.type === 'text' ? 'rgba(100,116,139,.18)' : 'rgba(14,165,233,.2)';
        return h`<div style="grid-column:span ${v.w};background:${bg};border-radius:3px;height:${v.h === 1 ? 14 : 26}px"></div>`;
      });
      return h`<div style="display:grid;grid-template-columns:repeat(12,1fr);gap:3px;background:var(--bg-overlay);border-radius:6px;padding:6px;height:74px;overflow:hidden">${cells}</div>`;
    }

    function renderGallery() {
      var st = studio.get();
      currentPick = null;
      var all = st.dashboards || [];
      var ownedArchived = all.filter(function (d) { return d.archived && isOwner(d); });
      if (showArchived && !ownedArchived.length) showArchived = false;
      var count = function (x) { return all.filter(function (d) { return !d.archived && (x === 'Semua' || B.dashDomain(d) === x); }).length; };
      var pool = showArchived ? ownedArchived : all.filter(function (d) { return !d.archived; });
      var list = pool.filter(function (d) { return domain === 'Semua' || B.dashDomain(d) === domain; });
      var chipBtns = ['Semua'].concat(B.BI_DOMAINS).map(function (x) {
        var on = domain === x;
        return h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-domain="${x}" aria-pressed="${on ? 'true' : 'false'}" style="border:1px solid var(--border-base);background:${on ? 'rgba(99,102,241,.12)' : 'transparent'};color:${on ? '#4F46E5' : 'var(--text-200)'};font-weight:${on ? 700 : 500}">${x} <span style="color:var(--text-300);font-weight:400">${count(x)}</span></button>`;
      });
      var archiveChip = ownedArchived.length ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-show-archived aria-pressed="${showArchived ? 'true' : 'false'}" style="border:1px solid var(--border-base);background:${showArchived ? 'rgba(99,102,241,.12)' : 'transparent'};color:${showArchived ? '#4F46E5' : 'var(--text-200)'};font-weight:${showArchived ? 700 : 500}">${icon('Archive', 12)} Arsip <span style="color:var(--text-300);font-weight:400">${ownedArchived.length}</span></button>` : '';
      var canCreate = canDo('dashboard.create');
      var cards = list.map(function (d) {
        var owned = isOwner(d);
        var pinnedPill = d.pinned && d.status !== 'Draf' && !d.archived ? h`<div>${SH.pill('Tampil di Intelligence › ' + B.dashDomain(d), 'ok')}</div>` : '';
        var kindPill = d.archived ? SH.pill('Diarsipkan', 'neutral') : d.kind === 'template' ? SH.pill('Template', 'info') : d.status === 'Draf' ? SH.pill('Draf', 'neutral') : SH.pill('Buatan sendiri', 'neutral');
        var dashDs = (st.datasets || []).find(function (x) { return x.id === d.dataset; });
        var uncertPill = dashDs && dashDs.origin === 'question' ? SH.pill('Belum tersertifikasi', 'warn') : '';
        var secondBtn = !canCreate ? ''
          : d.archived
            ? (owned ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-restore="${d.id}">${icon('RotateCcw', 12)} Pulihkan</button>` : '')
            : (d.kind === 'template' || !canEdit(d))
              ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-dup-open="${d.id}">${icon('Copy', 12)} Salin &amp; ubah</button>`
              : h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-edit="${d.id}">${icon('Pencil', 12)} Edit</button>`;
        var archiveBtn = owned && !d.archived && canCreate
          ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-archive="${d.id}">${icon('Archive', 12)} Arsipkan</button>`
          : '';
        return h`<div class="card px-[14px] py-[14px]" style="display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;justify-content:space-between;gap:8px">
            <div style="display:flex;gap:8px;align-items:center;min-width:0">${icon('LayoutDashboard', 16, { style: 'color:var(--cyan);flex-shrink:0' })}<b style="font-size:13px">${d.name}</b></div>
            ${uncertPill ? h`<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${uncertPill}${kindPill}</div>` : kindPill}
          </div>
          ${pinnedPill}
          ${thumbHtml(d)}
          <div style="font-size:11px;color:var(--text-300)">${d.domain} · ${(d.visuals || []).length} visual · ${d.owner} · ${d.updated}</div>
          <div style="font-size:11px;color:var(--text-300)">${icon('Users', 11)} ${(d.share && d.share.roles || []).join(', ')}${d.schedule ? ' · Terjadwal ' + String(d.schedule.freq).toLowerCase() : ''}</div>
          <div style="display:flex;gap:6px;margin-top:auto;flex-wrap:wrap">
            <button type="button" class="btn-sm" data-bi-open-dash="${d.id}">Buka</button>
            ${secondBtn}
            ${archiveBtn}
          </div>
        </div>`;
      });
      var empty = list.length ? '' : h`<div style="font-size:12px;color:var(--text-300);padding:16px">${showArchived ? 'Belum ada dashboard diarsipkan.' : 'Belum ada dashboard untuk domain ini.'}</div>`;
      el.innerHTML = String(ui.esthinkPage({
        title: 'Dashboard', domain: 'Analytics Studio · Langkah 5',
        subtitle: 'Template domain dari Estrada dan dashboard buatan tim. Template bisa disalin lalu diubah sendiri; isinya tetap dibatasi site yang ditugaskan ke tiap user.',
        actions: canCreate ? h`<button type="button" class="btn-sm" data-bi-new-report>${icon('Plus', 13)} Report baru</button>` : '',
        body: h`<div>${SH.stepBar(5)}
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px" role="group" aria-label="Filter domain">${chipBtns}</div>
          ${archiveChip ? h`<div style="margin-bottom:12px">${archiveChip}</div>` : ''}
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;margin-bottom:16px">${cards}${empty}</div>
        </div>`
      }));
    }

    function q(st, filters, dims, measures) {
      return B.runQuery({ dims: dims, measures: measures, filters: filters, from: range.from, to: range.to, measureDefs: st.measures, calcDefs: st.calcs });
    }
    function flat(v) { return ['kpi', 'gauge'].indexOf(v.type) >= 0; }
    function revokedCardHtml(v) {
      return h`<div class="card px-[12px] py-[12px]" data-bi-card="${v.id}" data-bi-revoked="1" style="grid-column:span ${v.w || 6};min-height:96px;display:flex;flex-direction:column;gap:8px;justify-content:center;align-items:flex-start">
        <div data-bi-card-body role="alert" style="font-size:12px;color:var(--down);display:flex;gap:6px;align-items:flex-start">${icon('ShieldOff', 14)} <span><b>Akses ke model dicabut</b><br>Anda tidak memiliki akses ke data widget ini sampai model data dibagikan lagi.</span></div>
      </div>`;
    }
    function alertSamples(st, ds, v, defRange) {
      var siteDim = ds && ds.siteDim;
      var measure = (v && v.values && v.values[0]) || '';
      if (!siteDim || !measure) return [];
      var fr = defRange || SH.DEFAULT_RANGE;
      var vf = clone(v.filters || {});
      Object.keys(vf).forEach(function (k) { if (!vf[k] || !vf[k].length) delete vf[k]; });
      var r;
      try {
        r = B.runQuery({ dims: [siteDim], measures: [measure], filters: vf, from: fr.from, to: fr.to, measureDefs: st.measures, calcDefs: st.calcs });
      } catch (e) { return []; }
      if (!r || r.denied) return [];
      var out = [];
      (r.rows || []).forEach(function (row) {
        var val = row[measure], outlet = row[siteDim];
        if (outlet == null || outlet === '' || val == null || !isFinite(Number(val))) return;
        out.push({ outlet: outlet, value: val });
      });
      out.sort(function (a, b) { return String(a.outlet).localeCompare(String(b.outlet)); });
      return out;
    }
    function uncertifiedOfWidget(st, v) {
      var fallback = (v && v.values && v.values[0]) || '';
      try {
        if (B && typeof B.uncertifiedOf === 'function') return B.uncertifiedOf(st, { visuals: [v] }) || [];
      } catch (e) {
        return [{ id: fallback, name: fallback || 'Metrik', status: 'tidak dapat diperiksa' }];
      }
      return [{ id: fallback, name: fallback || 'Metrik', status: 'belum diperiksa' }];
    }
    function runAlertEval() {
      var ec = evalCtx;
      if (!ec || !AL) return;
      if (typeof AL.evaluateDashboardRule !== 'function' || typeof AL.dashboardRulesUnfiltered !== 'function' || typeof AL.saveDashboardRule !== 'function') return;
      if (!evalSig || evalSig.dashId !== String(ec.dash.id)) evalSig = { dashId: String(ec.dash.id), byRule: {} };
      try {
        var rules = AL.dashboardRulesUnfiltered(ec.dash.id) || [];
        (ec.dash.visuals || []).forEach(function (v) {
          if (!v || v.type === 'text' || !v.alert || !(v.values || []).length) return;
          if (uncertifiedOfWidget(ec.st, v).length) return;
          var rule = rules.find(function (r) { return r && String(r.dashboardId) === String(ec.dash.id) && String(r.widgetId) === String(v.id); });
          if (!rule) {
            if (!scopeNow || scopeNow.all !== true) return;
            try {
              rule = AL.saveDashboardRule({
                dashboardId: ec.dash.id,
                dashboardName: ec.dash.name,
                dashboardOwner: ec.dash.ownerEmail || '',
                dataset: ec.dash.dataset || '',
                widgetId: v.id,
                widgetName: v.title || SH.autoTitle(v, ec.st.measures, ec.st.calcs, B),
                metricId: v.values[0],
                metricName: SH.measureOf(v.values[0], ec.st.measures, ec.st.calcs).label,
                op: (v.alert && v.alert.op) || '>',
                threshold: (v.alert && v.alert.value),
                severity: (v.alert && v.alert.sev) || 'Warning',
                outlets: 'all'
              });
              if (rule) rules.push(rule);
            } catch (eSave) { lastEvalErr = eSave && eSave.message ? eSave.message : 'Penyimpanan aturan gagal.'; return; }
          }
          if (!rule) return;
          var samples = alertSamples(ec.st, ec.ds, v, ec.range);
          if (!samples.length) return;
          var sig = JSON.stringify(samples);
          if (evalSig.byRule[rule.id] === sig) return;
          try {
            AL.evaluateDashboardRule(rule.id, samples);
            evalSig.byRule[rule.id] = sig;
            lastEvalErr = '';
          } catch (eEv) { lastEvalErr = eEv && eEv.message ? eEv.message : 'Evaluasi alert gagal.'; }
        });
      } catch (e) { lastEvalErr = e && e.message ? e.message : 'Evaluasi alert gagal.'; }
    }

    function renderViewer(dash) {
      var st = studio.get();
      var access = modelAccessOf(st, dash.dataset);
      var ds = (st.datasets || []).find(function (d) { return d.id === dash.dataset; }) || null;
      var revoked = access !== 'ok' || !ds;
      if (!range) range = clone(dash.range || (ds && ds.range) || SH.DEFAULT_RANGE);
      var dom = B.dashDomain(dash);
      var isQ = !!(ds && ds.origin === 'question');
      var fresh = null;
      if (!revoked && isQ && typeof B.freshness === 'function') { try { fresh = B.freshness(ds, st); } catch (e) { fresh = null; } }
      var failSrc = [];
      if (!revoked && typeof B.failingSources === 'function') { try { failSrc = B.failingSources(st, dash) || []; } catch (e) { failSrc = []; } }
      // Hasil pipeline sudah tersimpan, jadi sumbernya yang mati tidak menghapus angka terakhir.
      var health = (!revoked && ds.health) || null;
      if (health) failSrc = failSrc.filter(function (x) { return x.id !== ds.sourceId; });
      var failNames = failSrc.map(function (x) { return x.name; }).filter(Boolean);
      var failMsg = (fresh && fresh.text) || (failSrc[0] && failSrc[0].reason) || 'Query gagal.';
      var fm = isQ ? freshMeta(fresh) : null;
      var failed = !revoked && !!((isQ && fm && fm.kind === 'failed') || failSrc.length);
      var stale = !revoked && !!(isQ && fm && fm.kind === 'stale');
      var choices = (revoked || !ds) ? [] : outletChoices(ds);
      if (viewAs !== 'self' && choices.indexOf(viewAs) < 0) viewAs = 'self';
      var lockSite = (!revoked && ds && viewAs !== 'self') ? viewAs : null;
      var effectiveSite = lockSite || site;
      var freshBar = '';
      if (isQ && !revoked) {
        freshBar = h`<div class="card px-[10px] py-[8px]" data-bi-freshness style="display:flex;flex-direction:row;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
          ${SH.pill('Belum tersertifikasi', 'warn')}
          ${!ds.siteMapped ? SH.pill('Data organisasi', 'neutral') : ''}
          ${SH.pill(fm ? fm.label : 'Data terkini', fm ? fm.tone : 'ok')}
          <span role="status" aria-live="polite" style="font-size:12px;color:var(--text-200)">${fm ? fm.text : ''}</span>
          <span style="margin-left:auto;min-width:0;max-width:100%">${viewAsHtml(ds)}</span>
          <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-dash-reload>${icon('RefreshCw', 12)} Muat ulang</button>
        </div>`;
      }
      if (!revoked && lockSite && ds && (!ds.siteDim || ds.siteMapped === false)) {
        window.__biExportCsv = function () { ui.toast('error', 'Tidak ada akses: model ini tidak dapat dibatasi per outlet.'); };
        var lockControl = isQ ? '' : h`<div class="card px-[10px] py-[8px]" style="margin-bottom:10px">${viewAsHtml(ds)}</div>`;
        el.innerHTML = String(ui.esthinkPage({
          title: dash.name,
          domain: intel ? 'Intelligence · ' + dom : 'Dashboard · ' + dash.domain,
          subtitle: dash.owner + ' · diperbarui ' + dash.updated,
          actions: intel
            ? (canDo('dashboard.create') ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-back-studio>${icon('Pencil', 12)} Kelola di Studio</button>` : '')
            : h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-back>${icon('ArrowLeft', 13)} Semua dashboard</button>`,
          body: h`<div>${freshBar}${lockControl}${ui.emptyState({ icon: 'ShieldOff', title: 'Tidak ada akses', hint: 'Model ini tidak memuat dimensi Outlet sehingga tidak dapat dilihat sebagai Outlet Manager.' })}</div>`
        }));
        return;
      }
      var F = (ds && !revoked) ? B.fieldsOf(ds, st.measures, st.calcs) : { dims: [] };
      var filters = revoked ? {} : clone(slicerVals);
      if (!revoked) {
        Object.keys(filters).forEach(function (k) { if (!filters[k] || !filters[k].length) delete filters[k]; });
        if (effectiveSite !== 'all' && ds && ds.siteDim) filters[ds.siteDim] = [effectiveSite];
        if (cross) filters[cross.dim] = [cross.value];
        if (lockSite && ds && ds.siteDim) filters[ds.siteDim] = [lockSite];
      }
      var vctx = { measureDefs: st.measures, calcDefs: st.calcs, filters: filters, from: range.from, to: range.to };

      var summary = [];
      if (!failed && !revoked) {
        try {
          summary = (dash.visuals || []).filter(function (v) { return ['table', 'text'].indexOf(v.type) < 0 && v.values && v.values.length; }).slice(0, 4).map(function (v) {
            var r = q(st, filters, flat(v) ? [] : (v.axis || []).slice(), v.values);
            return B.insightFor(Object.assign({}, v, { legend: [] }), r.rows, st.measures, st.calcs);
          }).filter(Boolean);
        } catch (e) { summary = []; }
      }
      var breached = [];
      if (!failed && !revoked) {
        (dash.visuals || []).filter(function (v) { return v.alert && v.values && v.values.length; }).forEach(function (v) {
          var r = q(st, filters, flat(v) ? [] : (v.axis || []).slice(0, 1), [v.values[0]]);
          var hit = r.rows.filter(function (row) { return SH.cmp(row[v.values[0]], v.alert); });
          if (hit.length) breached.push({ v: v, hit: hit });
        });
      }
      var uncAlert = [];
      if (!failed && !revoked && ds) {
        (dash.visuals || []).forEach(function (v) {
          if (!v || v.type === 'text' || !v.alert || !(v.values || []).length) return;
          var unc = uncertifiedOfWidget(st, v);
          if (unc.length) uncAlert.push({ v: v, unc: unc });
        });
      }

      currentPick = function (vid, dim, value) {
        if (lockSite && ds && dim === ds.siteDim) return;
        var v = (dash.visuals || []).find(function (x) { return x.id === vid; });
        var path = drillPath[vid] || [];
        var baseAxis = v && v.axis && v.axis[0];
        var curDim = path.length ? (B.BI_DRILL || {})[path[path.length - 1].dim] : baseAxis;
        var flatType = !v || ['kpi', 'gauge', 'text'].indexOf(v.type) >= 0;
        var next = v && !flatType && curDim ? drillTargetOf(curDim, v, st.measures, st.calcs) : null;
        if (drillOnMap[vid] && next && dim === curDim) {
          drillPath[vid] = path.concat([{ dim: dim, value: value }]);
        } else {
          cross = cross && String(cross.value) === String(value) && cross.dim === dim ? null : { dim: dim, value: value };
        }
        render();
      };

      function exportCsv() {
        if (revoked) {
          ui.toast('error', 'Ekspor dibatalkan: akses ke model dicabut.');
          return;
        }
        if (failed) {
          ui.toast('error', 'Ekspor dibatalkan: ' + (failMsg || 'data gagal dimuat.'));
          return;
        }
        var lines = health && health.kind !== 'ok' ? ['"' + P.healthText(health).replace(/"/g, '""') + '"'] : [];
        (dash.visuals || []).filter(function (v) { return v.type !== 'text'; }).forEach(function (v) {
          var dims2 = flat(v) ? [] : (v.axis || []).concat(v.legend || []);
          var r = q(st, filters, dims2, v.values || []);
          lines.push('"' + (v.title || SH.autoTitle(v, st.measures, st.calcs, B)) + '"');
          lines.push(dims2.map(function (d) { return SH.dimName(B, d); }).concat((v.values || []).map(function (id) { return SH.measureOf(id, st.measures, st.calcs).label; })).join(';'));
          r.rows.forEach(function (row) {
            lines.push(dims2.map(function (d) { return B.dimLabel(d, row[d]); }).concat((v.values || []).map(function (id) { return row[id] == null ? '' : String(Math.round(row[id] * 100) / 100).replace('.', ','); })).join(';'));
          });
          lines.push('');
        });
        var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a');
        var url = URL.createObjectURL(blob);
        a.href = url;
        a.download = String(dash.name).replace(/[^\w]+/g, '-').toLowerCase() + '-' + range.from + '_' + range.to + '.csv';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        ui.toast('success', 'Data semua visual diekspor (CSV, bisa dibuka di Excel)');
      }
      window.__biExportCsv = exportCsv;

      var cardSpecs = [];
      var cards;
      if (revoked) {
        cards = (dash.visuals || []).map(function (v) { return revokedCardHtml(v); });
      } else if (failed) {
        cards = (dash.visuals || []).map(function (v) {
          return h`<div class="card px-[12px] py-[12px]" data-bi-fail style="grid-column:span ${v.w || 6};min-height:96px;display:flex;flex-direction:column;gap:8px;justify-content:center;align-items:flex-start">
            <div role="alert" style="font-size:12px;color:var(--down);display:flex;gap:6px;align-items:flex-start">${icon('AlertTriangle', 14)} <span>Data gagal dimuat: ${failMsg}${failNames.length ? ' · Sumber: ' + failNames.join(', ') : ''}</span></div>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-retry>${icon('RefreshCw', 12)} Coba lagi</button>
          </div>`;
        });
      } else {
        cards = (dash.visuals || []).map(function (v) {
          var path = drillPath[v.id] || [];
          var baseAxis = v.axis && v.axis[0];
          var flatType = ['kpi', 'gauge', 'text'].indexOf(v.type) >= 0;
          var curDim = path.length ? (B.BI_DRILL || {})[path[path.length - 1].dim] : baseAxis;
          var next = !flatType && curDim ? drillTargetOf(curDim, v, st.measures, st.calcs) : null;
          var ev = v;
          if (path.length) {
            var f = Object.assign({}, v.filters || {});
            path.forEach(function (p) { f[p.dim] = [p.value]; });
            ev = Object.assign({}, v, { axis: [curDim].concat((v.axis || []).slice(1)), filters: f });
          }
          var pickFor = function (dim, value) { currentPick(v.id, dim, value); };
          var built = SH.visualCardHtml(B, v, vctx, {
            readOnly: true, cross: cross,
            iconFor: function (t) { return VIS_ICON[t] || 'Hash'; },
            effectiveVisual: ev, path: path, curDim: curDim, next: next,
            drillOn: !!drillOnMap[v.id],
            onPick: pickFor
          });
          if (built.chartSpec) cardSpecs.push({ vid: v.id, spec: built.chartSpec, onPick: pickFor });
          return built.html;
        });
      }
      var grid = h`<div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10px">${cards}</div>`;
      var crossTag = (!revoked && cross) ? h`<div style="margin-bottom:10px"><span class="tag" style="display:inline-flex;gap:6px;align-items:center">${icon('MousePointerClick', 12)} ${SH.dimName(B, cross.dim)} = ${B.dimLabel(cross.dim, cross.value)} <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:2px" aria-label="Hapus filter" data-bi-clear-cross>${icon('X', 11)}</button></span></div>` : '';
      var staleNotice = stale ? h`<div style="margin-bottom:10px">${ui.inlineNotice({ tone: 'warn', body: (fresh && fresh.text) || 'Data lama.' })}</div>` : '';
      var revokedNotice = revoked ? h`<div style="margin-bottom:10px">${ui.inlineNotice({ tone: 'warn', body: 'Akses ke model dicabut. Data dashboard tidak dapat ditampilkan sampai model data dibagikan lagi oleh pemiliknya.' })}</div>` : '';
      evalCtx = (!revoked && !failed && ds && dash.status !== 'Draf') ? { st: st, dash: dash, ds: ds, range: clone(dash.range || ds.range || SH.DEFAULT_RANGE) } : null;
      if (evalCtx && AL) runAlertEval();
      var firstBreachWidget = breached.length && breached[0].v && breached[0].v.id ? breached[0].v.id : '';
      var uncAlertNames = [], uncAlertWidgets = [], uncWidgetMap = {};
      uncAlert.forEach(function (x) {
        uncWidgetMap[String(x.v.id)] = x;
        var title = x.v.title || SH.autoTitle(x.v, st.measures, st.calcs, B);
        if (title && uncAlertWidgets.indexOf(title) < 0) uncAlertWidgets.push(title);
        (x.unc || []).forEach(function (u) {
          var nm = (u && u.name) ? String(u.name) : String(u && u.id || '');
          if (!nm) return;
          var full = u && u.status ? nm + ' (' + u.status + ')' : nm;
          if (uncAlertNames.indexOf(full) < 0) uncAlertNames.push(full);
        });
      });
      var uncAlertNote = uncAlert.length
        ? 'Alert belum dibuat: metrik belum Certified — ' + uncAlertNames.join(', ') + (uncAlertWidgets.length ? ' (widget ' + uncAlertWidgets.join(', ') + ').' : '.')
        : '';
      var alertBaseNote = (ds && ds.siteDim)
        ? 'Alert dari visual dicatat ke Alert Rules dan kotak masuk Alert & Actions; severity Critical membuat tiket. Evaluasi berkala dan pengiriman email masih simulasi.'
        : 'Model ini tidak memuat dimensi outlet; batas alert hanya ditandai di dashboard ini (simulasi).';
      var alertNote = (uncAlertNote ? uncAlertNote + ' ' : '') + alertBaseNote;
      var breachCard = breached.length ? h`<div class="card px-[12px] py-[12px]" style="border-left:3px solid var(--down)">
          <div style="font-weight:700;font-size:12.5px;margin-bottom:4px">Alert aktif dari visual</div>
          <div style="font-size:11px;color:var(--text-300);margin-bottom:6px">${alertNote}${lastEvalErr ? ' Gagal mencatat: ' + lastEvalErr : ''}</div>
          ${breached.map(function (x) {
            var v = x.v, hit = x.hit;
            var detail = (!flat(v) && v.axis && v.axis[0]) ? ' (' + hit.slice(0, 3).map(function (r) { return B.dimLabel(v.axis[0], r[v.axis[0]]); }).join(', ') + (hit.length > 3 ? '…' : '') + ')' : '';
            var what = (!flat(v) && v.axis && v.axis[0]) ? hit.length + ' ' + String(SH.dimName(B, v.axis[0])).toLowerCase() : 'nilai';
            return h`<div style="font-size:11.5px;margin-bottom:6px"><b>${v.title || SH.autoTitle(v, st.measures, st.calcs, B)}</b>: ${what} melewati ${v.alert.op} ${v.alert.value}${detail}${uncWidgetMap[String(v.id)] ? h` <span style="color:var(--warn)">· alert belum dibuat (metrik belum Certified)</span>` : ''}</div>`;
          })}
          <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-go-alerts data-bi-go-alerts-dash="${dash.id}" data-bi-go-alerts-widget="${firstBreachWidget}">Buka Alert &amp; Actions</button>
        </div>` : '';
      var alertBlockedCard = (!breached.length && uncAlertNote) ? h`<div class="card px-[12px] py-[12px]" style="border-left:3px solid var(--warn)">
          <div style="font-weight:700;font-size:12.5px;margin-bottom:4px">Alert dari visual</div>
          <div style="font-size:11.5px;color:var(--text-200)">${uncAlertNote} Sertifikasi metrik di Metric Builder agar aturan alert dibuat.</div>
        </div>` : '';
      var breachTv = breached.length ? h`<div class="card px-[12px] py-[8px]" style="margin-bottom:10px;border-left:3px solid var(--down);font-size:12.5px"><b>Alert aktif (evaluasi berkala simulasi):</b> ${breached.map(function (x) { return (x.v.title || SH.autoTitle(x.v, st.measures, st.calcs, B)) + ' (' + x.hit.length + ')'; }).join(' · ')}${uncAlertNote ? ' · ' + uncAlertNote : ''}</div>` : '';

      if (tv) {
        var siteText = revoked ? 'Model tidak tersedia' : (effectiveSite === 'all' ? 'Semua ' + String(SH.dimName(B, ds.siteDim)).toLowerCase() : effectiveSite);
        el.innerHTML = String(h`<div role="dialog" aria-label="Mode layar ${dash.name}" style="position:fixed;inset:0;z-index:2000;background:var(--bg-base,#f4f6fa);overflow:auto;padding:14px 20px">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;flex-wrap:wrap">
            ${icon('MonitorPlay', 18, { style: 'color:var(--cyan)' })}
            <div style="font-size:18px;font-weight:700;color:var(--text-100)">${dash.name}</div>
            <span style="font-size:12px;color:var(--text-300)">${siteText} · ${range.from} – ${range.to}</span>
            <span style="margin-left:auto;font-size:12px;color:var(--text-200);display:inline-flex;align-items:center;gap:6px">${icon('RefreshCw', 12)} Diperbarui ${tick.toLocaleTimeString('id-ID')} · tiap
              <select aria-label="Interval pembaruan" data-bi-tv-every class="select" style="width:auto;padding:3px 6px">${INTERVALS.map(function (p) { return h`<option value="${p[0]}"${every === p[0] ? h` selected` : ''}>${p[1]}</option>`; })}</select>
            </span>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-tv-exit>${icon('X', 12)} Keluar (Esc)</button>
          </div>
          ${healthBar(health)}${crossTag}${breachTv || (uncAlertNote ? alertBlockedCard : '')}${staleNotice}${revokedNotice}
          <div data-bi-tv-grid>${grid}</div>
        </div>`);
        if (!revoked) { linkOriginButtons(dash); mountCards(cardSpecs); }
        return;
      }

      var pinBtn = dash.status === 'Draf'
        ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" disabled title="Publikasikan dulu supaya bisa ditampilkan di Intelligence">${dash.pinned ? h`${icon('PinOff', 12)} Lepas dari Intelligence` : h`${icon('Pin', 12)} Tampilkan di Intelligence`}</button>`
        : h`<button type="button" class="${dash.pinned ? 'btn-sm' : 'btn-sm-outline'}" data-variant="${dash.pinned ? '' : 'outline'}" data-size="sm" aria-pressed="${dash.pinned ? 'true' : 'false'}" data-bi-toggle-pin title="${dash.pinned ? 'Sedang tampil di menu Intelligence › ' + dom + '. Klik untuk melepas.' : 'Tampilkan sebagai menu di Intelligence › ' + dom}">${dash.pinned ? h`${icon('PinOff', 12)} Lepas dari Intelligence` : h`${icon('Pin', 12)} Tampilkan di Intelligence`}</button>`;
      var controls = showControls(dash);
      var canCreate = canDo('dashboard.create');
      var editOrDup = !canCreate ? ''
        : (dash.kind === 'template' || !canEdit(dash))
          ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-dup-open2="${dash.id}">${icon('Copy', 12)} Salin &amp; ubah</button>`
          : h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-edit="${dash.id}">${icon('Pencil', 12)} Edit</button>`;
      var actions = intel
        ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-tv-enter title="Tampilkan memenuhi layar dengan pembaruan otomatis">${icon('MonitorPlay', 12)} Mode layar</button>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-export>${icon('FileDown', 12)} CSV</button>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-print>${icon('Printer', 12)} PDF</button>
            ${canCreate ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-back-studio title="Edit, bagikan, atau jadwalkan di Analytics Studio">${icon('Pencil', 12)} Kelola di Studio</button>` : ''}
            ${controls ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-unpin-open style="color:var(--down)" title="Hilangkan dari menu Intelligence. Dashboard tetap ada di Analytics Studio.">${icon('PinOff', 12)} Lepas dari Intelligence</button>` : ''}`
        : h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-back>${icon('ArrowLeft', 13)} Semua dashboard</button>
            ${editOrDup}
            ${controls ? pinBtn : ''}
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-tv-enter title="Tampilkan memenuhi layar dengan pembaruan otomatis">${icon('MonitorPlay', 12)} Mode layar</button>
            ${controls ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-share-open>${icon('Share2', 12)} Bagikan</button>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-sched-open>${icon('CalendarClock', 12)} Jadwalkan</button>` : ''}
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-export>${icon('FileDown', 12)} CSV</button>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-print>${icon('Printer', 12)} PDF</button>`;

      var summaryLis = failed ? [] : summary.map(function (s) { return h`<li>${s}</li>`; });
      var summaryBody = failed
        ? h`<div role="alert" style="font-size:12px;color:var(--down);line-height:1.6">Data gagal dimuat: ${failMsg}${failNames.length ? ' · Sumber: ' + failNames.join(', ') : ''}</div><div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><a href="#/esthink-admin?_tab=sources" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-open-sources>${icon('Database', 12)} Buka Sumber Data</a></div>`
        : h`<ul style="margin:0;padding-left:18px;font-size:12px;line-height:1.7;color:var(--text-200)">${summaryLis.length ? summaryLis : h`<li>Belum cukup data untuk ringkasan.</li>`}</ul>`;
      var summaryCard = h`<div class="card px-[12px] py-[12px]" style="background:rgba(139,92,246,.06)">
        <div style="font-weight:700;font-size:12.5px;margin-bottom:4px">${icon('Sparkles', 13, { style: 'color:#8B5CF6' })} AI Insight · ringkasan halaman</div>
        ${summaryBody}
      </div>`;
      var alertPanel = breachCard || alertBlockedCard;
      var topRow = revoked ? '' : h`<div style="display:grid;grid-template-columns:${alertPanel ? '2fr 1fr' : '1fr'};gap:10px;margin-bottom:10px">${summaryCard}${alertPanel}</div>`;
      var slicerCard = (revoked || !ds) ? '' : h`<div class="card px-[10px] py-[10px]" style="margin-bottom:10px;display:flex;flex-direction:row;flex-wrap:wrap;gap:10px;align-items:center">${SH.slicersHtml(B, dash, { range: range, site: effectiveSite, slicerVals: slicerVals }, {}, { siteDim: ds.siteDim, dims: F.dims, readOnly: true })}${!isQ ? h`<span style="margin-left:auto;min-width:0;max-width:100%">${viewAsHtml(ds)}</span>` : ''}</div>`;

      el.innerHTML = String(ui.esthinkPage({
        title: dash.name,
        domain: intel ? 'Intelligence · ' + dom : 'Dashboard · ' + dash.domain,
        subtitle: dash.owner + ' · diperbarui ' + dash.updated + ' · dibagikan ke ' + ((dash.share && dash.share.roles) || []).join(', '),
        actions: actions,
        body: h`<div>
          ${freshBar}
          ${healthBar(health)}
          ${revoked ? revokedNotice : slicerCard}
          ${crossTag}
          ${staleNotice}
          ${topRow}
          ${grid}
        </div>`
      }));
      if (!revoked) { linkOriginButtons(dash); mountCards(cardSpecs); }
      if (lockSite) {
        var siteSel = el.querySelector('[data-bi-site]');
        if (siteSel) siteSel.disabled = true;
      }
      if (modal === 'share') openShare(dash);
      else if (modal === 'schedule') openSchedule(dash);
      else if (modal === 'unpin') openUnpin(dash);
    }

    function mountCards(cardSpecs) {
      cardSpecs.forEach(function (entry) {
        var host = el.querySelector('[data-bi-card="' + entry.vid + '"] [data-bi-chart-host]');
        if (host) { SH.setB(B); var _pm2 = SH.mountChart(host, entry.spec, entry.onPick); pendingMounts.push(_pm2); _pm2.then(function (d) { if (destroyed) { try { if (d) d(); } catch (e) {} } else if (d) destroys.push(d); }); }
      });
    }
    function linkOriginButtons(dash) {
      if (!canDo('lineage.view')) return;
      (dash.visuals || []).forEach(function (v) {
        if (!v || !v.id) return;
        var card = el.querySelector('[data-bi-card="' + String(v.id).replace(/["\\]/g, '\\$&') + '"]');
        if (!card || card.querySelector('[data-bi-origin]')) return;
        var head = card.firstElementChild;
        if (!head) return;
        head.insertAdjacentHTML('beforeend', String(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:3px;gap:4px" title="Asal angka: telusuri asal angka widget di Lineage" aria-label="Asal angka" data-bi-origin="${v.id}" data-bi-origin-dash="${dash.id}">${icon('GitBranch', 12)} Asal angka</button>`));
      });
    }
    function saveDash(id, p) {
      return update(function (s) {
        return Object.assign({}, s, { dashboards: s.dashboards.map(function (d) {
          if (d.id !== id) return d;
          var nd = Object.assign({}, d, p);
          if (d.draft && typeof d.draft === 'object') nd.draft = Object.assign({}, d.draft, p);
          return nd;
        }) });
      });
    }
    function togglePin(dash) {
      if (!showControls(dash)) return;
      var next = !dash.pinned;
      var dom2 = B.dashDomain(dash);
      if (!saveDash(dash.id, { pinned: next })) return;
      ui.toast('success', next ? 'Dashboard tampil di menu Intelligence › ' + dom2 : 'Dashboard dilepas dari menu Intelligence');
      if (!next && intel) ctx.navigate('esthink-bi-dash', { open: dash.id });
    }

    function openShare(dash) {
      if (!showControls(dash)) { modal = null; return; }
      if (!shareRoles) shareRoles = clone((dash.share && dash.share.roles) || []);
      var rows = ROLES.map(function (r) {
        var dis = r === 'Organization Admin';
        return h`<label style="display:flex;gap:8px;align-items:center;padding:6px 2px;border-bottom:1px solid var(--border-dim);font-size:12.5px"><input type="checkbox" data-bi-share-role="${r}"${shareRoles.indexOf(r) >= 0 ? h` checked` : ''}${dis ? h` disabled` : ''} class="input" style="width:auto;flex:none">${r}</label>`;
      });
      var handle = ui.modal.open({ title: 'Bagikan dashboard', sub: dash.name, width: 500, onClose: function(){ modal=null; },
        body: h`<div style="font-size:12px;color:var(--text-300);margin-bottom:8px">Pilih role yang boleh melihat. Isi tetap dibatasi site yang ditugaskan ke tiap user.</div>${rows}`,
        footer: h`<button type="button" class="btn-sm" data-bi-share-save ${!shareRoles.length ? h`disabled` : ''}>Simpan</button>` });
      handle.el.addEventListener('change', function (e) {
        var cb = e.target.closest && e.target.closest('[data-bi-share-role]');
        if (!cb) return;
        var r = cb.getAttribute('data-bi-share-role');
        shareRoles = cb.checked ? shareRoles.concat([r]) : shareRoles.filter(function (x) { return x !== r; });
        shareDashRoles = shareRoles.slice();
        var btn = handle.el.querySelector('[data-bi-share-save]');
        if (btn) btn.disabled = !shareRoles.length;
      });
      handle.el.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('[data-bi-share-save]')) {
          if (!showControls(dash)) { modal = null; handle.close(); return; }
          if (!saveDash(dash.id, { share: { roles: shareRoles.slice() } })) return;
          modal = null; shareRoles = null; handle.close();
          ui.toast('success', 'Akses dashboard diperbarui');
          render();
        }
      });
    }
    function openSchedule(dash) {
      if (!showControls(dash)) { modal = null; return; }
      if (!sched) sched = clone(dash.schedule || { freq: 'Mingguan', day: 'Senin', time: '07:00', to: [] });
      function uncertifiedCheck() {
        try {
          if (typeof B.uncertifiedOf !== 'function') return { blocked: true, msg: 'Jadwal ditolak: status metrik tidak dapat diperiksa.' };
          var stNow = studio.get();
          var list = B.uncertifiedOf(stNow, dash) || [];
          if (!list.length) return { blocked: false, msg: '' };
          var widgetsByMetric = {};
          (dash.visuals || []).forEach(function (v) {
            if (!v || v.type === 'text') return;
            var title = v.title || SH.autoTitle(v, stNow.measures, stNow.calcs, B);
            (v.values || []).forEach(function (id) {
              if (widgetsByMetric[id] == null) widgetsByMetric[id] = [];
              if (title && widgetsByMetric[id].indexOf(title) < 0) widgetsByMetric[id].push(title);
            });
          });
          var parts = list.map(function (x) {
            var ws = widgetsByMetric[x.id] || [];
            return String(x.name || x.id) + ' (' + String(x.status || 'belum Certified') + ')' + (ws.length ? ' di widget ' + ws.join(', ') : '');
          });
          return { blocked: true, msg: 'Jadwal ditolak: metrik belum Certified — ' + parts.join('; ') + '.' };
        } catch (e) {
          return { blocked: true, msg: 'Jadwal ditolak: status metrik tidak dapat diperiksa.' };
        }
      }
      function bodyHtml() {
        var unc = uncertifiedCheck();
        var draftNotice = unc.blocked ? h`<div style="margin-bottom:10px">${ui.inlineNotice({ tone: 'warn', body: unc.msg })}</div>` : '';
        var freqOpts = ['Harian', 'Mingguan', 'Bulanan'].map(function (x) { return h`<option value="${x}"${sched.freq === x ? h` selected` : ''}>${x}</option>`; });
        var dayOpts = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Tanggal 1'].map(function (x) { return h`<option value="${x}"${sched.day === x ? h` selected` : ''}>${x}</option>`; });
        var tags = (sched.to || []).map(function (t2) { return h`<span class="tag">${t2} <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:1px" aria-label="Hapus ${t2}" data-bi-sched-rm="${t2}">${icon('X', 10)}</button></span>`; });
        return h`${draftNotice}<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:0 10px">
          ${ui.field({ label: 'Frekuensi', span: 1, control: h`<select data-bi-sched-field="freq" class="select">${freqOpts}</select>` })}
          ${ui.field({ label: 'Hari', span: 1, control: h`<select data-bi-sched-field="day" class="select"${sched.freq === 'Harian' ? h` disabled` : ''}>${dayOpts}</select>` })}
          ${ui.field({ label: 'Jam', span: 1, control: h`<input type="time" data-bi-sched-field="time" value="${sched.time}" class="input">` })}
          ${ui.field({ label: 'Penerima', span: 3, hint: 'Hanya user tenant. Isi email mengikuti akses site tiap penerima.', control: h`<div style="display:flex;gap:6px"><input data-bi-sched-email value="${schedEmail}" placeholder="nama@perusahaan.co.id" class="input"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-sched-add ${schedEmail.indexOf('@') < 0 ? h`disabled` : ''}>Tambah</button></div>` })}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">${tags}</div>
        <div style="margin-top:10px">${ui.inlineNotice({ tone: 'info', body: 'Email berisi PDF dashboard dan ringkasan AI Insight, dengan filter bawaan dashboard (rentang bawaan, semua site sesuai akses).' })}</div>`;
      }
      function footerHtml() {
        return h`${dash.schedule ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-sched-del>Hapus jadwal</button>` : ''}<button type="button" class="btn-sm" data-bi-sched-save ${!(sched.to || []).length ? h`disabled` : ''}>Simpan jadwal</button>`;
      }
      var handle = ui.modal.open({ title: 'Jadwalkan kiriman email', sub: dash.name, width: 520, onClose: function(){ modal=null; }, body: bodyHtml(), footer: footerHtml() });
      function refresh(keepFocus) {
        handle.setBody(bodyHtml()); handle.setFooter(footerHtml());
        if (keepFocus) {
          var inp = handle.el.querySelector('[data-bi-sched-email]');
          if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
        }
      }
      function addEmail() {
        if (schedEmail.indexOf('@') < 0) return;
        sched = Object.assign({}, sched, { to: (sched.to || []).concat([schedEmail]) });
        schedEmail = ''; refresh(true);
      }
      handle.el.addEventListener('input', function (e) {
        var t = e.target;
        if (t.matches && t.matches('[data-bi-sched-email]')) { schedEmail = t.value; refresh(true); return; }
        var f = t.closest && t.closest('[data-bi-sched-field]');
        if (f) { var k = f.getAttribute('data-bi-sched-field'); var o2 = Object.assign({}, sched); o2[k] = t.value; sched = o2; refresh(k === 'time'); }
      });
      handle.el.addEventListener('change', function (e) {
        var t = e.target;
        if (t.matches && t.matches('[data-bi-sched-email]')) { schedEmail = t.value; refresh(true); return; }
        var f = t.closest && t.closest('[data-bi-sched-field]');
        if (f) { var k = f.getAttribute('data-bi-sched-field'); var o2 = Object.assign({}, sched); o2[k] = t.value; sched = o2; refresh(false); }
      });
      handle.el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-bi-sched-email]')) { e.preventDefault(); addEmail(); }
      });
      handle.el.addEventListener('click', function (e) {
        var rm = e.target.closest && e.target.closest('[data-bi-sched-rm]');
        if (rm) { sched = Object.assign({}, sched, { to: sched.to.filter(function (x) { return x !== rm.getAttribute('data-bi-sched-rm'); }) }); refresh(false); return; }
        if (e.target.closest && e.target.closest('[data-bi-sched-add]')) { addEmail(); return; }
        if (e.target.closest && e.target.closest('[data-bi-sched-del]')) {
          if (!showControls(dash)) { modal = null; sched = null; handle.close(); return; }
          var delRes = null;
          suppress = true;
          try {
            delRes = typeof B.setSchedule === 'function' ? B.setSchedule(dash.id, null) : { ok: false, reason: 'Fungsi jadwal tidak tersedia.' };
          } catch (errD) { delRes = { ok: false, reason: (errD && errD.message) || 'Penyimpanan gagal.' }; }
          suppress = false;
          if (!delRes || !delRes.ok) {
            refresh(false);
            ui.toast('error', (delRes && delRes.reason) || 'Jadwal gagal dihapus.');
            return;
          }
          modal = null; sched = null; handle.close();
          ui.toast('success', 'Jadwal dihapus'); render(); return;
        }
        if (e.target.closest && e.target.closest('[data-bi-sched-save]')) {
          if (!showControls(dash)) { modal = null; sched = null; handle.close(); return; }
          var uncNow = uncertifiedCheck();
          if (uncNow.blocked) {
            refresh(false);
            ui.toast('error', uncNow.msg);
            return;
          }
          var sc = clone(sched);
          var payload = { freq: sc.freq, day: sc.day, time: sc.time, to: (sc.to || []).slice() };
          var saveRes = null;
          suppress = true;
          try {
            saveRes = typeof B.setSchedule === 'function' ? B.setSchedule(dash.id, payload) : { ok: false, reason: 'Fungsi jadwal tidak tersedia.' };
          } catch (errS) { saveRes = { ok: false, reason: (errS && errS.message) || 'Penyimpanan gagal.' }; }
          suppress = false;
          if (!saveRes || !saveRes.ok) {
            refresh(false);
            ui.toast('error', (saveRes && saveRes.reason) || 'Jadwal gagal disimpan.');
            return;
          }
          var finalTo = (saveRes.schedule && Array.isArray(saveRes.schedule.to)) ? saveRes.schedule.to : payload.to;
          modal = null; sched = null; handle.close();
          ui.toast('success', 'Dijadwalkan ' + String(payload.freq).toLowerCase() + ' ' + payload.time + ' ke ' + finalTo.length + ' penerima');
          if (saveRes.droppedRecipients && saveRes.droppedRecipients.length) {
            ui.toast('info', 'Penerima tanpa akses dilewati: ' + saveRes.droppedRecipients.join(', '));
          }
          etOk('studio-dashboard-schedule-saved');
          render();
        }
      });
    }
    function openUnpin(dash) {
      if (!showControls(dash)) { modal = null; return; }
      var handle = ui.modal.open({ title: 'Lepas dari menu Intelligence?', sub: dash.name, width: 460, onClose: function(){ modal=null; },
        body: h`<div style="font-size:12.5px;color:var(--text-200);line-height:1.6">Menu <b>${dash.name}</b> hilang dari Intelligence › ${B.dashDomain(dash)} untuk semua pengguna. Dashboard-nya tidak dihapus: tetap ada di Analytics Studio › Dashboard dan bisa ditampilkan lagi kapan saja.</div>`,
        footer: h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-unpin-cancel>Batal</button><button type="button" class="btn-sm" data-bi-unpin-ok>${icon('PinOff', 12)} Lepas</button>` });
      handle.el.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('[data-bi-unpin-cancel]')) { modal = null; handle.close(); }
        else if (e.target.closest && e.target.closest('[data-bi-unpin-ok]')) { modal = null; handle.close(); togglePin(dash); }
      });
    }
    function openArchiveModal(dash, restore) {
      var handle = ui.modal.open({ title: restore ? 'Pulihkan dashboard?' : 'Arsipkan dashboard?', sub: dash.name, width: 460,
        body: h`<div style="font-size:12.5px;color:var(--text-200);line-height:1.6">${restore
          ? h`Dashboard <b>${dash.name}</b> kembali tampil di galeri dashboard.`
          : h`Dashboard <b>${dash.name}</b> disembunyikan dari galeri dan menu Intelligence. Dashboard tidak dihapus dan bisa dipulihkan kapan saja dari daftar arsip.`}</div>`,
        footer: h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-archive-cancel>Batal</button><button type="button" class="btn-sm" data-bi-${restore ? 'restore' : 'archive'}-ok>${icon(restore ? 'RotateCcw' : 'Archive', 12)} ${restore ? 'Pulihkan' : 'Arsipkan'}</button>` });
      handle.el.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('[data-bi-archive-cancel]')) { handle.close(); return; }
        if (e.target.closest && e.target.closest('[data-bi-archive-ok]')) {
          if (!isOwner(dash) || !canDo('dashboard.create')) { handle.close(); return; }
          if (!saveDash(dash.id, { archived: true })) return;
          handle.close();
          ui.toast('success', 'Dashboard diarsipkan');
          render();
          return;
        }
        if (e.target.closest && e.target.closest('[data-bi-restore-ok]')) {
          if (!isOwner(dash) || !canDo('dashboard.create')) { handle.close(); return; }
          if (!saveDash(dash.id, { archived: false })) return;
          handle.close();
          ui.toast('success', 'Dashboard dipulihkan');
          render();
        }
      });
    }

    function guardAccess() {
      if (intel) return true;
      var res = false;
      try {
        if (SH && typeof SH.guardPage === 'function') res = SH.guardPage(el, 'dashboard.create', B);
        else if (B && typeof B.guardPage === 'function') res = B.guardPage(el, 'dashboard.create');
      } catch (e) { res = false; }
      if (res === true) return true;
      try { if (!el.querySelector('[data-bi-no-access]')) showNoAccess(); } catch (e2) {}
      return false;
    }
    function render() {
      if (destroyed) return;
      pendingMounts.forEach(function (m) { try { if (m && m.destroy) m.destroy(); } catch (e) {} }); pendingMounts = []; destroys.forEach(function (d) { try { d(); } catch (e) {} }); destroys = [];
      if (!guardAccess()) return;
      scopeNow = readScope();
      if (!scopeNow) { showScopeDenied(); return; }
      var st = studio.get();
      if (intel) {
        var dash = st.dashboards.find(function (d) { return d.id === openId && d.pinned && d.status !== 'Draf' && !d.archived; });
        if (!dash) {
          if (tvTimer) { clearInterval(tvTimer); tvTimer = null; }
          el.innerHTML = String(ui.esthinkPage({
            title: 'Dashboard', domain: 'Intelligence', subtitle: 'Dashboard ini sudah tidak ditampilkan di Intelligence.',
            body: ui.emptyState({ icon: 'LayoutDashboard', title: 'Dashboard tidak ditemukan', hint: 'Mungkin sudah dilepas dari Intelligence atau dikembalikan menjadi draf.', action: h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-go-studio>Buka daftar dashboard di Studio</button>` })
          }));
          return;
        }
        renderViewer(dash); return;
      }
      var dash2 = openId ? dashById(openId) : null;
      if (dash2 && dash2.archived) {
        if (tvTimer) { clearInterval(tvTimer); tvTimer = null; }
        el.innerHTML = String(ui.esthinkPage({
          title: dash2.name,
          domain: 'Dashboard · ' + dash2.domain,
          subtitle: dash2.owner + ' · diarsipkan',
          actions: h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-back>${icon('ArrowLeft', 13)} Semua dashboard</button>`,
          body: ui.emptyState({ icon: 'Archive', title: 'Dashboard diarsipkan', hint: isOwner(dash2) ? 'Dashboard ini sudah diarsipkan. Pulihkan dulu dari daftar arsip di galeri Dashboard untuk membukanya kembali.' : 'Dashboard ini sudah diarsipkan atau tidak dapat diakses.' })
        }));
        return;
      }
      if (dash2) { renderViewer(dash2); return; }
      if (tvTimer) { clearInterval(tvTimer); tvTimer = null; }
      renderGallery();
    }

    function startTv() {
      stopTvTimer();
      tvTimer = setInterval(function () { tick = new Date(); render(); }, every * 1000);
    }
    function stopTvTimer() { if (tvTimer) { clearInterval(tvTimer); tvTimer = null; } }

    function onClick(e) {
      var t = e.target;
      var step = t.closest && t.closest('[data-bi-step]');
      if (step) { ctx.navigate(step.getAttribute('data-bi-step'), step.getAttribute('data-bi-step-tab') ? { _tab: step.getAttribute('data-bi-step-tab') } : undefined); return; }
      if (t.closest && t.closest('[data-bi-domain]')) { domain = t.closest('[data-bi-domain]').getAttribute('data-bi-domain'); render(); return; }
      if (t.closest && t.closest('[data-bi-show-archived]')) { showArchived = !showArchived; render(); return; }
      if (t.closest && t.closest('[data-bi-new-report]')) {
        if (!canDo('dashboard.create')) { ui.toast('error', 'Anda tidak memiliki akses membuat dashboard.'); return; }
        ctx.navigate('esthink-bi-builder', { newReport: true }); return;
      }
      var od = t.closest && t.closest('[data-bi-open-dash]');
      if (od) { ctx.navigate('esthink-bi-dash', { open: od.getAttribute('data-bi-open-dash') }); return; }
      var arBtn = t.closest && t.closest('[data-bi-archive]');
      if (arBtn) { var dAr = dashById(arBtn.getAttribute('data-bi-archive')); if (dAr && isOwner(dAr) && canDo('dashboard.create')) openArchiveModal(dAr, false); return; }
      var rsBtn = t.closest && t.closest('[data-bi-restore]');
      if (rsBtn) { var dRs = dashById(rsBtn.getAttribute('data-bi-restore')); if (dRs && isOwner(dRs) && canDo('dashboard.create')) openArchiveModal(dRs, true); return; }
      var orgBtn = t.closest && t.closest('[data-bi-origin]');
      if (orgBtn) {
        if (!canDo('lineage.view')) return;
        var ovid = orgBtn.getAttribute('data-bi-origin');
        var odid = orgBtn.getAttribute('data-bi-origin-dash') || openId;
        var onode = B.lineageNodeId ? B.lineageNodeId('widget', ovid, odid) : ('w:' + odid + ':' + ovid);
        ctx.navigate('esthink-bi-lineage', { node: onode });
        return;
      }
      var dup2 = t.closest && t.closest('[data-bi-dup-open]');
      if (dup2) {
        if (!canDo('dashboard.create')) { ui.toast('error', 'Anda tidak memiliki akses menyalin dashboard.'); return; }
        var dd = dashById(dup2.getAttribute('data-bi-dup-open')); if (dd) { var nd2 = dup(dd); if (nd2) ctx.navigate('esthink-bi-builder', { open: nd2.id }); } return;
      }
      var dup3 = t.closest && t.closest('[data-bi-dup-open2]');
      if (dup3) {
        if (!canDo('dashboard.create')) { ui.toast('error', 'Anda tidak memiliki akses menyalin dashboard.'); return; }
        var dd2 = dashById(dup3.getAttribute('data-bi-dup-open2')); if (dd2) { var nd3 = dup(dd2); if (nd3) ctx.navigate('esthink-bi-builder', { open: nd3.id }); } return;
      }
      var ed = t.closest && t.closest('[data-bi-edit]');
      if (ed) { var dEd = dashById(ed.getAttribute('data-bi-edit')); if (dEd && canEdit(dEd) && canDo('dashboard.create')) ctx.navigate('esthink-bi-builder', { open: ed.getAttribute('data-bi-edit') }); return; }
      if (t.closest && t.closest('[data-bi-back-dash]')) { ctx.navigate('esthink-bi-dash'); return; }
      if (t.closest && t.closest('[data-bi-back]')) { ctx.navigate('esthink-bi-dash'); return; }
      if (t.closest && t.closest('[data-bi-back-studio]')) { ctx.navigate('esthink-bi-dash', { open: openId }); return; }
      if (t.closest && t.closest('[data-bi-go-studio]')) { ctx.navigate('esthink-bi-dash'); return; }
      var goAlerts = t.closest && t.closest('[data-bi-go-alerts]');
      if (goAlerts) {
        var gd = goAlerts.getAttribute('data-bi-go-alerts-dash') || openId || '';
        var gw = goAlerts.getAttribute('data-bi-go-alerts-widget') || '';
        var gp = {};
        if (gd) gp.dashboard = gd;
        if (gw) gp.widget = gw;
        ctx.navigate('esthink-alerts', (gd || gw) ? gp : undefined);
        return;
      }
      if (t.closest && t.closest('[data-bi-clear-cross]')) { cross = null; render(); return; }
      if (t.closest && t.closest('[data-bi-toggle-pin]')) { var c1 = dashById(openId); if (c1 && showControls(c1)) togglePin(c1); return; }
      if (t.closest && t.closest('[data-bi-unpin-open]')) { var c2 = dashById(openId); if (c2 && showControls(c2)) { modal = 'unpin'; render(); } return; }
      if (t.closest && t.closest('[data-bi-share-open]')) { var c3 = dashById(openId); if (c3 && showControls(c3)) { modal = 'share'; shareRoles = null; render(); } return; }
      if (t.closest && t.closest('[data-bi-sched-open]')) { var c4 = dashById(openId); if (c4 && showControls(c4)) { modal = 'schedule'; sched = null; schedEmail = ''; render(); } return; }
      if (t.closest && t.closest('[data-bi-export]') && window.__biExportCsv) { window.__biExportCsv(); return; }
      if (t.closest && t.closest('[data-bi-print]')) { window.print(); return; }
      if (t.closest && t.closest('[data-bi-tv-enter]')) { tv = true; tick = new Date(); render(); startTv(); return; }
      if (t.closest && t.closest('[data-bi-tv-exit]')) { tv = false; stopTvTimer(); render(); return; }
      if (t.closest && t.closest('[data-bi-dash-reload]')) { tick = new Date(); render(); ui.toast('info', 'Data dimuat ulang'); return; }
      if (t.closest && t.closest('[data-bi-retry]')) { tick = new Date(); render(); return; }
      if (t.closest && t.closest('[data-bi-card-action="drill-up"]')) {
        var vidUp = closestCardId(t);
        if (vidUp && drillPath[vidUp]) { drillPath[vidUp] = drillPath[vidUp].slice(0, -1); render(); }
        return;
      }
      var drillBtn = t.closest && t.closest('[data-bi-card-action="drill"]');
      if (drillBtn) {
        var vidD = closestCardId(t);
        if (vidD) { drillOnMap[vidD] = !drillOnMap[vidD]; render(); }
        return;
      }
      var pickEl = t.closest && t.closest('[data-bi-pick-dim]');
      if (pickEl) {
        var dim = pickEl.getAttribute('data-bi-pick-dim');
        var val = pickEl.getAttribute('data-bi-pick-value');
        var rv = val;
        try { rv = JSON.parse(val); } catch (err) {}
        var pvid = closestCardId(t);
        if (pvid && typeof currentPick === 'function') { currentPick(pvid, dim, rv); return; }
        var curDs = activeDashDs();
        if (curDs && curDs.siteDim && viewAs !== 'self' && dim === curDs.siteDim) return;
        cross = cross && String(cross.value) === String(rv) && cross.dim === dim ? null : { dim: dim, value: rv };
        render();
      }
    }
    function onChange(e) {
      var t = e.target;
      if (t.matches && t.matches('[data-bi-viewas]')) {
        var nvAs = t.value || 'self';
        if (nvAs !== 'self') {
          var allowedHere = outletChoices(activeDashDs());
          if (allowedHere.indexOf(nvAs) < 0) { render(); return; }
        }
        viewAs = nvAs; cross = null; render(); return;
      }
      if (t.matches && t.matches('[data-bi-site]')) {
        var curDs = activeDashDs();
        if (curDs && curDs.siteDim && viewAs !== 'self') { render(); return; }
        site = t.value; render(); return;
      }
      if (t.matches && t.matches('[data-bi-from]')) { range = { from: t.value || range.from, to: range.to }; render(); return; }
      if (t.matches && t.matches('[data-bi-to]')) { range = { from: range.from, to: t.value || range.to }; render(); return; }
      if (t.matches && t.matches('[data-bi-tv-every]')) { every = +t.value; if (tv) startTv(); render(); return; }
      var extra = t.closest && t.closest('[data-bi-extra]');
      if (extra) {
        var dim = extra.getAttribute('data-bi-extra');
        var nv = clone(slicerVals); nv[dim] = t.value ? [t.value] : []; slicerVals = nv; render();
      }
    }
    function onKeyDown(e) {
      if (tv && e.key === 'Escape') { tv = false; stopTvTimer(); render(); }
    }
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    window.addEventListener('keydown', onKeyDown);
    try {
      App.lib('lib/esthinkAlerts.js').then(function (m) {
        if (destroyed) return;
        AL = m;
        if (evalCtx) runAlertEval();
      }).catch(function () {});
    } catch (e) {}
    render();
    return function () {
      destroyed = true;
      stopTvTimer();
      pendingMounts.forEach(function (m) { try { if (m && m.destroy) m.destroy(); } catch (e) {} }); pendingMounts = []; destroys.forEach(function (d) { try { d(); } catch (e) {} }); destroys = [];
      studio.dispose();
      window.removeEventListener('keydown', onKeyDown);
      el.removeEventListener('click', onClick);
      el.removeEventListener('change', onChange);
      delete window.__biExportCsv;
    };
  }

  window.__biDashViewer = {
    mount: async function (el, ctx, intel) { return mount(el, ctx, intel, await App.lib('lib/biPipeline.js')); }
  };
})();
