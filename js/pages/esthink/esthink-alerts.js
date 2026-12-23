// ESTHINK Alert & Actions hub — replaces HEAD:src/screens/esthink/hubs.jsx (AlertsHub),
// Alerts.jsx (Inbox tab) and AlertRules.jsx (Alert Rules tab).
// Libs: lib/esthinkAlerts.js, lib/esthinkData.js, lib/esthinkMetrics.js, lib/api.js, lib/ticketing.js.
// useEsthinkAlerts/useEsthinkRules/useDeletedRules hooks ported to plain reads:
// alerts via findAlert (live store), rules mirrored locally + persisted on window across mounts.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;

  var OPEN = ['open', 'acknowledged'];
  var SEV_GROUPS = [['critical', 'CRITICAL', 'var(--down)'], ['warning', 'WARNING', 'var(--warn)'], ['info', 'INFO', 'var(--info)']];
  var SEV_COLOR = { critical: 'var(--down)', warning: 'var(--warn)', info: 'var(--info)' };
  var STATUS_ORDER = { open: 0, acknowledged: 1, resolved: 2 };
  var PER_PAGE_INBOX = 25, PER_PAGE_RULES = 10, TEST_LIMIT = 5;
  var TICKET_STAGE = {
    New: 'Baru', Open: 'Diterima', Acknowledged: 'Diterima', Investigating: 'Dikerjakan', 'In Progress': 'Dikerjakan',
    Resolved: 'Menunggu Approval', 'Pending Approval': 'Menunggu Approval', Closed: 'Selesai'
  };
  var STATUS_OPTS = [['terbuka', 'Terbuka'], ['open', 'Open'], ['acknowledged', 'Acknowledged'], ['resolved', 'Resolved'], ['all', 'Semua']];
  var OBS_WINDOW = function (m) { return /CSAT|Conversion/i.test(m) ? '7 hari' : '30 menit'; };
  var BA_NA = function (m) { return /Freshness/i.test(m); };
  var SEVERITIES = [['critical', 'Critical'], ['warning', 'Warning'], ['info', 'Info']];
  var CHANNEL_META = [
    ['in_app', 'In-app', true], ['email', 'Email', true],
    ['whatsapp', 'WhatsApp', false], ['sms', 'SMS', false], ['webhook', 'Webhook', false]
  ];

  function jamWIB(iso) {
    if (!iso) return null;
    var d = new Date(iso);
    var hm = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':') + ' WIB';
    return d.toDateString() === new Date().toDateString() ? hm : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) + ' ' + hm;
  }
  function zonaLabel(a) { return Array.from(new Set([a.zone, a.sp])).filter(function (x) { return x && x !== '—'; }).join(' · '); }
  function isManual(t) { return !!t && !/sistem|system/i.test(t.created_by || ''); }
  function nowWIB() { return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':') + ' WIB'; }
  function normStatus(s) { return (s === 'in_progress' || s === 'reopened') ? 'acknowledged' : s === 'closed' ? 'resolved' : s; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function sevColorOf(sev) { return SEV_COLOR[sev] || 'var(--text-300)'; }

  var creating = (window.EsthinkAlertCreating = window.EsthinkAlertCreating || new Set());
  var testLog = (window.EsthinkAlertTestLog = window.EsthinkAlertTestLog || new Map());

  function renderPage(el, ctx) {
    return (async function () {
      var D, AL, M, API, TK;
      try {
        D = await App.lib('lib/esthinkData.js');
        AL = await App.lib('lib/esthinkAlerts.js');
        M = await App.lib('lib/esthinkMetrics.js');
        API = await App.lib('lib/api.js');
        TK = await App.lib('lib/ticketing.js');
      } catch (e) {
        el.innerHTML = String(ui.errorState({ message: e && e.message ? e.message : String(e) }));
        return function () {};
      }
      var OUTLETS = D.OUTLETS || [];
      var user = (ctx.state && ctx.state.auth) || null;
      var me = (user && user.name) || 'Pengguna';
      var tenantId = ctx.tenantId || null;
      var allowed = ctx.state ? ctx.state.allowed : null;
      var hasTicketing = !allowed || (typeof allowed.has === 'function' ? allowed.has('ticketing') : true);
      var access = AL.esthinkAccess(user);
      var canEdit = access.inbox === 'edit';
      var canManage = access.rules === 'manage';
      var scope = access.outlets || null;
      var outletOptions = access.outlets ? OUTLETS.filter(function (o) { return access.outlets.includes(o.id); }) : OUTLETS;
      try { if (AL.syncDashboardTickets) AL.syncDashboardTickets(); } catch (e) {}

      if (!window.EsthinkAlertRules) {
        window.EsthinkAlertRules = (D.ALERT_RULES_LIB || []).map(function (r) { var c = clone(r); c.version = c.version || 1; return c; });
        window.EsthinkAlertRulesDeleted = [];
      }

      function allAlerts() {
        var list = (D.ALERTS || []).map(function (a) {
          var live = null;
          try { live = AL.findAlert(a.id); } catch (e) {}
          var src = live || a;
          var o = {}; Object.keys(src).forEach(function (k) { o[k] = src[k]; });
          o.status = normStatus(src.status);
          if (!o.history) o.history = [];
          if (!o.evidence) o.evidence = [];
          return o;
        });
        var dashAlerts = [];
        try { dashAlerts = AL.dashboardAlerts ? AL.dashboardAlerts() : []; } catch (e) { dashAlerts = []; }
        dashAlerts.forEach(function (a) {
          var o = {}; Object.keys(a).forEach(function (k) { o[k] = a[k]; });
          o.status = normStatus(o.status);
          if (!o.history) o.history = [];
          if (!o.evidence) o.evidence = [];
          list.push(o);
        });
        return list.filter(function (a) { return AL.canSeeAlert(a, access); });
      }
      function allRules() { return window.EsthinkAlertRules || []; }
      function deletedRules() { return window.EsthinkAlertRulesDeleted || []; }

      var wantedTab = (ctx.params && ctx.params._tab) || (ctx.query && ctx.query._tab) || (ctx.navId === 'esthink-rules' ? 'rules' : 'inbox');
      var qDash = (ctx.params && ctx.params.dashboard) || (ctx.query && ctx.query.dashboard) || null;
      var qWidget = (ctx.params && ctx.params.widget) || (ctx.query && ctx.query.widget) || null;
      var tabDefs = [];
      if (access.inbox) tabDefs.push({ id: 'inbox', label: 'Inbox' });
      if (access.rules) tabDefs.push({ id: 'rules', label: 'Alert Rules' });
      if (!tabDefs.length) tabDefs = [{ id: 'inbox', label: 'Inbox' }, { id: 'rules', label: 'Alert Rules' }];

      var st = {
        tab: tabDefs.some(function (t) { return t.id === wantedTab; }) ? wantedTab : tabDefs[0].id,
        mock: 'loading',
        // inbox
        outlet: (access.outlets && access.outlets.length === 1) ? access.outlets[0] : 'all',
        q: '', status: qDash ? 'all' : 'terbuka', sevTab: 'all', card: null, page: 1,
        dashFilter: qDash ? String(qDash) : null,
        widgetFilter: qWidget ? String(qWidget) : null,
        actionErr: '',
        selId: (ctx.params && ctx.params.alertId) || (ctx.query && ctx.query.alertId) || null,
        resolveFor: null, note: '', busy: null,
        seenIds: {}, // filled after first read
        tickets: null, ticketErr: null,
        // rules
        rq: '', rpage: 1,
        modal: null, errors: {}, domainMsg: '', showUnsup: false, outletOpen: false,
        test: null, testUsers: []
      };
      allAlerts().forEach(function (a) { st.seenIds[a.id] = true; });

      var timers = [], handles = [], disposed = false, ticketTimer = null, mockTimer = null;
      function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
      function track(handle) { handles.push(handle); return handle; }
      function closeHandle(handle) {
        var i = handles.indexOf(handle);
        if (i >= 0) handles.splice(i, 1);
        try { handle.close(); } catch (e) {}
      }

      // ---------- tickets ----------
      function ticketByAlertMap() {
        var m = {};
        (st.tickets || []).forEach(function (t) {
          var mt = /^\[ALERT (.+?)\]/.exec(t.title || '');
          if (mt && !m[mt[1]]) m[mt[1]] = t;
        });
        return m;
      }
      function loadTickets() {
        if (!tenantId) { st.tickets = []; st.ticketErr = null; return Promise.resolve(); }
        return API.Tickets.list(tenantId).then(function (d) {
          st.tickets = (d || []).filter(function (t) {
            return !AL || typeof AL.ticketVisible !== 'function' || AL.ticketVisible(t);
          });
          st.ticketErr = null;
        }).catch(function (e) { st.tickets = []; st.ticketErr = e && e.message ? e.message : String(e); });
      }
      function timelineToTicket(alertId, action) {
        var t = ticketByAlertMap()[alertId];
        if (t && API.addTimelineEvent) API.addTimelineEvent(t.id, { actor: me, type: 'system', action: action }).catch(function () {});
      }
      function maybeAutoCreate() {
        if (!tenantId || st.tickets === null || st.ticketErr || !hasTicketing) return;
        var tb = ticketByAlertMap();
        var rawAlerts = (D.ALERTS || []).map(function (a) {
          var live = null; try { live = AL.findAlert(a.id); } catch (e) {}
          var o = {}; Object.keys(live || a).forEach(function (k) { o[k] = (live || a)[k]; });
          o.status = normStatus(o.status); return o;
        }).filter(function (a) { return AL.canSeeAlert(a, access); });
        var missing = rawAlerts.filter(function (a) {
          return a.severity === 'critical' && a.status !== 'resolved' && !tb[a.id] && !creating.has(tenantId + ':' + a.id);
        });
        if (!missing.length) return;
        missing.forEach(function (a) { creating.add(tenantId + ':' + a.id); });
        (async function () {
          try {
            for (var i = 0; i < missing.length; i++) {
              var a = missing[i];
              var code = await API.nextCode(tenantId, 'tickets', 'INC');
              var awal = '[ALERT ' + a.id + '] ', akhir = ' — ' + a.rule;
              var ruang = 120 - awal.length - akhir.length;
              var nama = a.outlet.length > ruang ? a.outlet.slice(0, Math.max(0, ruang - 1)) + '…' : a.outlet;
              var created_at = new Date().toISOString();
              var t = await API.Tickets.create(tenantId, {
                code: code, priority: 'P0', status: 'New', wo_type: 'Corrective', created_at: created_at,
                source: 'alert', source_ref: a.id, title: awal + nama + akhir,
                assignee: null, team: null, asset: null, site: a.outlet,
                created_by: 'Sistem · ESTHINK Alert', sla_breach: false,
                sla_due: TK.slaDueFor ? TK.slaDueFor(created_at, 'P0') : null,
                module: 'ESTHINK',
                description: [
                  'Tiket dibuat otomatis dari alert ' + a.id + ' (Critical).',
                  'Aturan      : ' + a.rule + ' · ' + a.ruleVersion,
                  'Metrik      : ' + a.metric + ' = ' + a.current + ' (threshold ' + a.threshold + (a.duration && a.duration !== '—' ? ' selama ' + a.duration : '') + ')',
                  'Outlet      : ' + a.outlet,
                  'Zona        : ' + (zonaLabel(a) || '—'),
                  'Mulai       : ' + a.createdAt,
                  'Rekomendasi : ' + a.recommendation
                ].join('\n')
              });
              if (API.addTimelineEvent) {
                await API.addTimelineEvent(t.id, { actor: 'Sistem', type: 'alert', action: 'Alert ' + a.id + ' terbit: ' + a.metric + ' ' + a.current + ' (' + a.threshold + ') · Critical' }).catch(function () {});
                await API.addTimelineEvent(t.id, { actor: 'Sistem', type: 'system', action: 'Prioritas P0 dari severity Critical · modul ESTHINK · belum ditugaskan' }).catch(function () {});
              }
            }
            await loadTickets();
            if (!disposed) render();
          } catch (e) {
            missing.forEach(function (a) { creating.delete(tenantId + ':' + a.id); });
            st.ticketErr = e && e.message ? e.message : String(e);
            if (!disposed) render();
          }
        })();
      }

      // ---------- inbox derived ----------
      function dashFilterName() {
        var id = st.dashFilter;
        if (!id) return '';
        var dashRules = [];
        try { dashRules = AL.dashboardRules ? AL.dashboardRules() : []; } catch (e) { dashRules = []; }
        var r = dashRules.find(function (x) { return String(x.dashboardId) === String(id); });
        if (r && r.dashboardName) return r.dashboardName;
        var al = allAlerts().find(function (a) { return String(a.dashboardId) === String(id); });
        return (al && al.dashboardName) || '';
      }
      function inboxDerived() {
        var alerts = allAlerts();
        var inOutlet = alerts.filter(function (a) {
          if (st.dashFilter) {
            if (String(a.dashboardId || '') !== st.dashFilter) return false;
            if (st.widgetFilter && String(a.widgetId || '') !== st.widgetFilter) return false;
          }
          return (st.outlet === 'all' || a.outletId === st.outlet) && st.seenIds[a.id];
        });
        var counts = {
          critical: inOutlet.filter(function (a) { return a.severity === 'critical' && a.status === 'open'; }).length,
          warning: inOutlet.filter(function (a) { return a.severity === 'warning' && a.status === 'open'; }).length,
          info: inOutlet.filter(function (a) { return a.severity === 'info' && a.status === 'open'; }).length,
          resolved: inOutlet.filter(function (a) { return a.status === 'resolved' && (a.resolvedAt || a.ageMin <= 1440); }).length
        };
        var k = st.q.trim().toLowerCase();
        var tb = ticketByAlertMap();
        var base = inOutlet.filter(function (a) {
          if (st.dashFilter) {
            if (String(a.dashboardId || '') !== st.dashFilter) return false;
            if (st.widgetFilter && String(a.widgetId || '') !== st.widgetFilter) return false;
          }
          if (st.status === 'terbuka' && !OPEN.includes(a.status)) return false;
          if (['open', 'acknowledged', 'resolved'].includes(st.status) && a.status !== st.status) return false;
          if (!k) return true;
          var tCode = (tb[a.id] && tb[a.id].code) || '';
          return [a.id, a.rule, a.metric, a.outlet, a.zone, a.sp, tCode, a.dashboardName].some(function (x) { return String(x || '').toLowerCase().includes(k); });
        });
        var sevCount = function (s) { return base.filter(function (a) { return a.severity === s; }).length; };
        var rows = base.filter(function (a) { return st.sevTab === 'all' || a.severity === st.sevTab; })
          .slice().sort(function (a, b) {
            return SEV_GROUPS.findIndex(function (g) { return g[0] === a.severity; }) - SEV_GROUPS.findIndex(function (g) { return g[0] === b.severity; })
              || STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.ageMin - b.ageMin;
          });
        var pages = Math.max(1, Math.ceil(rows.length / PER_PAGE_INBOX));
        if (st.page > pages) st.page = pages;
        var pageRows = rows.slice((st.page - 1) * PER_PAGE_INBOX, st.page * PER_PAGE_INBOX);
        var unseen = alerts.filter(function (a) { return !st.seenIds[a.id]; });
        return { alerts: alerts, counts: counts, base: base, sevCount: sevCount, rows: rows, pages: pages, pageRows: pageRows, unseen: unseen, tb: tb };
      }

      function renderInbox() {
        var d = inboxDerived();
        var loading = st.mock === 'loading', ready = st.mock === 'ready';
        var isDefault = !st.q && st.status === 'terbuka' && st.sevTab === 'all' && !st.card;
        var cardDefs = [
          ['critical', 'Critical', d.counts.critical, 'down', 'AlertTriangle', 'Perlu penanganan segera'],
          ['warning', 'Warning', d.counts.warning, 'warn', 'AlertTriangle', 'Perlu diperhatikan'],
          ['info', 'Info', d.counts.info, 'cyan', 'Info', 'Informasi seputar outlet'],
          ['resolved', 'Resolved', d.counts.resolved, 'up', 'ShieldCheck', 'Sudah ditangani · 24 jam terakhir']
        ];
        var head = h`<tr><th style="width:34px">#</th><th>ID</th><th>Nama Alert</th><th>Outlet</th><th>Zona / Service Point</th><th>Severity</th><th>Status</th><th>Tiket</th><th>Petugas</th><th>SLA / Due</th><th>Aksi</th></tr>`;
        var tbody;
        if (loading) {
          tbody = ui.tableSkeleton({ cols: 11, rows: 5 });
        } else {
          var rowsHtml = [];
          if (d.rows.length === 0) {
            var empty;
            if (d.alerts.length === 0) {
              empty = ui.emptyState({
                icon: 'Bell', title: 'Belum ada alert', hint: 'Alert muncul di sini setelah kondisi di Alert Rules terpenuhi.',
                action: access.rules ? h`<button type="button" class="btn-sm-outline" data-action="alert-goto-rules">Buka Alert Rules</button>` : ''
              });
            } else if (st.status === 'terbuka' && !st.q) {
              empty = ui.emptyState({ icon: 'CheckCircle2', title: 'Tidak ada alert terbuka', hint: 'Semua sudah ditangani.' });
            } else {
              empty = ui.emptyState({ icon: 'Bell', title: 'Tidak ada alert yang cocok dengan filter.', action: h`<button type="button" class="btn-sm" data-action="alert-reset">Reset</button>` });
            }
            rowsHtml.push(h`<tr><td colspan="11">${empty}</td></tr>`);
          }
          SEV_GROUPS.forEach(function (g) {
            var sev = g[0], label = g[1], color = g[2];
            var grp = d.pageRows.filter(function (a) { return a.severity === sev; });
            if (!grp.length) return;
            var totalSev = d.rows.filter(function (a) { return a.severity === sev; }).length;
            var offset = d.rows.filter(function (a) { return a.severity === sev; }).indexOf(grp[0]);
            rowsHtml.push(h`<tr style="background:var(--bg-overlay)"><td colspan="11" style="font-size:11.5px;font-weight:700;color:${color}">● ${label} <span style="color:var(--text-300);font-weight:500">· ${totalSev} Pemberitahuan</span></td></tr>`);
            grp.forEach(function (a, i) {
              var t = d.tb[a.id] || null;
              var due = t ? (t.sla_due || (TK.slaDueFor ? TK.slaDueFor(t.created_at, t.priority) : null)) : null;
              var lewat = due && new Date(due) < new Date() && t.status !== 'Closed';
              rowsHtml.push(h`<tr tabindex="0" data-action="alert-open" data-id="${a.id}" class="${st.selId === a.id ? 'selected' : ''}" style="cursor:pointer">
                <td style="color:var(--text-300)">${offset + i + 1}</td>
                <td><span style="font-family:var(--font-mono);font-size:10.5px;font-weight:600;color:${color};border:1px solid ${color};border-radius:999px;padding:2px 8px;white-space:nowrap">${a.id}</span></td>
                <td><div style="font-weight:600;color:var(--text-100);font-size:12.5px">${a.rule}</div><div style="font-size:11px;color:var(--text-300)">${a.attr ? a.metric + ' · ' + a.attr : a.metric}${a.dashboardName ? ' · ' + a.dashboardName : ''}</div></td>
                <td style="font-size:12px">${a.outlet}</td>
                <td style="font-size:12px;color:var(--text-200)">${zonaLabel(a) || '—'}</td>
                <td>${ui.severityBadge(a.severity)}</td>
                <td>${ui.alertStatusBadge(a.status)}</td>
                <td style="font-size:12px">${t ? h`<button type="button" class="btn-sm-ghost" style="padding:0;font-weight:700;color:var(--cyan);text-decoration:underline" data-action="alert-ticket" data-code="${t.code}">${t.code}</button><div style="font-size:10.5px;color:var(--text-300);display:flex;gap:5px;align-items:center;flex-wrap:wrap"><span>${TICKET_STAGE[t.status] || t.status}</span>${isManual(t) ? h`<span class="badge badge-unknown" style="font-size:9px">dari alert</span>` : ''}</div>` : h`<span style="color:var(--text-300)">—</span>`}</td>
                <td style="font-size:12px;color:${t && t.assignee ? 'var(--text-200)' : 'var(--text-300)'}">${t ? (t.assignee || 'Belum ditugaskan') : '—'}</td>
                <td style="font-family:var(--font-mono);font-size:11.5px;color:${lewat ? 'var(--down)' : due ? 'var(--warn)' : 'var(--text-300)'};font-weight:${due ? 600 : 400}">${due ? jamWIB(due) : '—'}</td>
                <td><div style="display:flex;gap:6px">
                  ${canEdit && a.status === 'open' ? h`<button type="button" class="btn-sm-outline" data-action="alert-ack" data-id="${a.id}" ${st.busy === a.id ? h`disabled` : ''}>ACK</button>` : ''}
                  ${canEdit && a.status === 'acknowledged' ? h`<button type="button" class="btn-sm-outline" data-action="alert-resolve-open" data-id="${a.id}">RESOLVE</button>` : ''}
                  <button type="button" class="btn-sm-outline" data-action="alert-open" data-id="${a.id}">${App.icon('Eye', 12)} Detail</button>
                </div></td>
              </tr>`);
            });
          });
          tbody = h`<tbody>${rowsHtml}</tbody>`;
        }
        var body = h`
          ${st.actionErr ? h`<div style="margin-bottom:12px">${ui.inlineNotice({ tone: 'down', body: h`<span>${st.actionErr}</span>` })}</div>` : ''}
          ${st.dashFilter && dashFilterName() ? h`<div style="margin-bottom:12px">${ui.inlineNotice({ tone: 'info', body: h`<span>Menampilkan alert dashboard <b>${dashFilterName()}</b>${st.widgetFilter ? ' · widget ' + st.widgetFilter : ''}. <button type="button" class="btn-sm-ghost" data-action="alert-clear-dash" style="padding:0;font-weight:700;text-decoration:underline">Tampilkan semua</button></span>` })}</div>` : ''}
          <div class="g4 mb-4">${cardDefs.map(function (c) {
            var tone = c[3];
            return h`<div role="button" tabindex="0" data-action="alert-card" data-id="${c[0]}" style="cursor:pointer;border-radius:12px;outline:${st.card === c[0] ? '2px solid var(--' + (tone === 'cyan' ? 'info' : tone) + ')' : 'none'}">${ui.kpiCard({ label: c[1], value: loading ? '—' : String(c[2]), tone: tone, icon: c[4], sub: c[5] })}</div>`;
          })}</div>
          <div class="fbar" style="gap:10px">
            <div style="display:flex;align-items:center;gap:8px;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:0 10px;width:260px">${App.icon('Search', 13, { style: 'color:var(--text-300);flex-shrink:0' })}<input class="input" data-e4-search aria-label="Cari nama alert, outlet, zona…" value="${st.q}" placeholder="Cari nama alert, outlet, zona…" style="border:none;background:transparent;padding:6px 0;font-size:12.5px;box-shadow:none;width:100%"></div>
            <select aria-label="Filter status" data-e4-status class="select" style="width:170px">${STATUS_OPTS.map(function (o) { return h`<option value="${o[0]}" ${st.status === o[0] ? h`selected` : ''}>${o[1]}</option>`; })}</select>
            <button type="button" class="btn-sm" data-action="alert-reset" ${isDefault ? h`disabled` : ''}>${App.icon('RotateCcw', 12)} Reset</button>
          </div>
          ${st.ticketErr ? h`<div style="margin-bottom:12px">${ui.inlineNotice({ tone: 'warn', body: h`<span>Tiket belum bisa dimuat (${st.ticketErr}). Alert tetap tampil; kolom Tiket berisi "—".</span>` })}</div>` : ''}
          ${d.unseen.length > 0 ? h`<button type="button" class="btn-sm-outline" data-action="alert-shownew" style="width:100%;justify-content:center;margin-bottom:10px;border-style:dashed">${d.unseen.length} alert baru · Tampilkan</button>` : ''}
          ${ui.sectionCard({
            pad: false, style: 'margin-bottom:0',
            body: h`
              <div>${ui.tabs({
                id: 'alert-sev-tabs', value: st.sevTab,
                tabs: [
                  { id: 'all', label: 'Semua Alert' },
                  { id: 'critical', label: 'Critical', count: d.sevCount('critical') },
                  { id: 'warning', label: 'Warning', count: d.sevCount('warning') },
                  { id: 'info', label: 'Info', count: d.sevCount('info') }
                ]
              })}</div>
              <div style="overflow-x:auto"><table class="table"><thead>${head}</thead>${tbody}</table></div>
              ${ready && d.rows.length > 0 ? h`<div style="display:flex;justify-content:center;align-items:center;gap:6px;padding:12px">
                <button type="button" class="btn-sm-ghost" data-action="alert-prev" ${st.page === 1 ? h`disabled` : ''}>PREV</button>
                ${Array.from({ length: d.pages }, function (_, i) { return i + 1; }).map(function (n) { return h`<button type="button" class="btn-sm${n === st.page ? '' : '-outline'}" data-action="alert-page" data-n="${n}">${n}</button>`; })}
                <button type="button" class="btn-sm-ghost" data-action="alert-next" ${st.page === d.pages ? h`disabled` : ''}>NEXT</button>
              </div>` : ''}
            `})}`;
        var openCount = d.alerts.filter(function (a) { return a.status === 'open'; }).length;
        return ui.esthinkPage({
          title: 'Alert & Actions',
          subtitle: 'Inbox exception — acknowledge, resolve, dan tindak lanjut lewat tiket',
          domain: 'Retail & F&B',
          tabs: tabDefs.map(function (t) { return { id: t.id, label: t.label, badge: t.id === 'inbox' && openCount ? String(openCount) : undefined }; }),
          activeTab: 'inbox',
          actions: ui.outletFilter({ outlets: outletOptions, value: st.outlet, allowAll: !access.outlets || access.outlets.length > 1 }),
          body: body
        });
      }

      // ---------- rules list ----------
      function formFromRule(r) {
        return {
          name: r.name, domain: r.domain, metric: r.metric, attr: r.attr || null,
          outlets: r.outlets === 'all' ? 'all' : (r.outlets || []).slice(),
          place: (r.place && r.place.zoneId) ? (r.place.spId ? r.place.zoneId + '|' + r.place.spId : r.place.zoneId) : '',
          operator: r.operator, threshold: String(r.threshold), duration: r.duration ? String(r.duration) : '',
          schedMode: (r.schedule && r.schedule.mode) || 'always', days: (r.schedule && r.schedule.days) || [1, 2, 3, 4, 5],
          from: (r.schedule && r.schedule.from) || '08:00', to: (r.schedule && r.schedule.to) || '20:00',
          interval: r.interval || 1, severity: r.severity, cooldown: String(r.cooldown != null ? r.cooldown : M.DEFAULT_COOLDOWN),
          channels: { in_app: (r.channels || []).includes('in_app'), email: (r.channels || []).includes('email') },
          notif: r.notif || clone(M.DEFAULT_NOTIF), template: r.template || '', confirm: false
        };
      }
      function blankForm() {
        return {
          name: '', domain: 'Both', metric: '', attr: null, outlets: [], place: '',
          operator: '', threshold: '', duration: '', schedMode: 'always', days: [1, 2, 3, 4, 5], from: '08:00', to: '20:00',
          interval: 1, severity: 'warning', cooldown: String(M.DEFAULT_COOLDOWN), channels: { in_app: true, email: false },
          notif: clone(M.DEFAULT_NOTIF), template: '', confirm: false
        };
      }
      function roundedDuration(f) {
        var d = Number(f.duration) || 0, i = Number(f.interval) || 1;
        return d > 0 && d % i ? Math.ceil(d / i) * i : d;
      }
      function ruleFromForm(f, base) {
        base = base || {};
        var parts = (f.place || '').split('|');
        var zoneId = parts[0], spId = parts[1];
        var o = {};
        Object.keys(base).forEach(function (k) { o[k] = base[k]; });
        o.name = f.name.trim(); o.domain = f.domain; o.metric = f.metric; o.attr = f.attr || null;
        o.outlets = f.outlets;
        o.place = (f.outlets !== 'all' && f.outlets.length === 1 && zoneId) ? (spId ? { zoneId: zoneId, spId: spId } : { zoneId: zoneId }) : null;
        o.operator = f.operator; o.threshold = String(f.threshold).trim().replace(',', '.');
        o.duration = roundedDuration(f);
        o.schedule = f.schedMode === 'custom' ? { mode: 'custom', days: f.days.slice().sort(), from: f.from, to: f.to } : { mode: 'always' };
        o.interval = Number(f.interval) || 1; o.severity = f.severity;
        o.cooldown = f.cooldown === '' ? M.DEFAULT_COOLDOWN : Number(f.cooldown);
        o.channels = Object.keys(f.channels).filter(function (k) { return f.channels[k]; });
        o.notif = f.notif; o.template = f.template;
        o.enabled = base.enabled != null ? base.enabled : true;
        return o;
      }

      function outletsLabel(o) {
        if (o === 'all' || !o || (Array.isArray(o) && !o.length)) return 'Semua outlet';
        var ids = Array.isArray(o) ? o : [o];
        return ids.map(function (id) {
          var hit = OUTLETS.find(function (x) { return x.id === id || x.name === id; });
          return hit ? hit.name : id;
        }).join(', ');
      }
      function renderRules() {
        var rules = allRules();
        var k = st.rq.trim().toLowerCase();
        var filtered = rules.filter(function (r) { return !k || [r.id, r.name, r.metric].some(function (x) { return String(x).toLowerCase().includes(k); }); });
        var pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE_RULES));
        if (st.rpage > pages) st.rpage = pages;
        var pageRows = filtered.slice((st.rpage - 1) * PER_PAGE_RULES, st.rpage * PER_PAGE_RULES);
        var loading = st.mock === 'loading', ready = st.mock === 'ready';
        var dashRules = [];
        try { dashRules = AL.dashboardRules ? AL.dashboardRules() : []; } catch (e) { dashRules = []; }
        if (k) dashRules = dashRules.filter(function (r) {
          return [r.id, r.dashboardName, r.metricName, r.metricId].some(function (x) { return String(x || '').toLowerCase().includes(k); });
        });
        var dashRulesCard = '';
        if (dashRules.length) {
          dashRulesCard = ui.sectionCard({
            title: 'Aturan dari Dashboard', pad: false, style: 'margin-bottom:12px',
            actions: h`<span style="font-size:11.5px;color:var(--text-300)">${dashRules.length} aturan</span>`,
            body: h`<div style="overflow-x:auto"><table class="table"><thead><tr><th>Dashboard</th><th>Metric</th><th>Kondisi</th><th>Target</th><th>Severity</th><th>Aksi</th></tr></thead><tbody>
              ${dashRules.map(function (r) {
                return h`<tr data-dashboard-rule="${r.id}" data-dashboard-id="${r.dashboardId}">
                  <td><div style="font-weight:600;color:var(--text-100);font-size:12.5px">${r.dashboardName || r.dashboardId}</div><div style="font-family:var(--font-mono);font-size:10px;color:var(--text-300)">${r.id}</div></td>
                  <td style="font-size:12px">${r.metricName || r.metricId || '—'}</td>
                  <td style="font-family:var(--font-mono);font-size:12px;white-space:nowrap">${r.op} ${r.threshold}</td>
                  <td style="font-size:12px">${outletsLabel(r.outlets)}</td>
                  <td>${ui.severityBadge(r.severity)}</td>
                  <td><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                    <button type="button" class="btn-sm-outline" data-action="dr-open" data-dashboard="${r.dashboardId}">${App.icon('ExternalLink', 12)} Buka dashboard</button>
                    ${canManage ? h`<button type="button" class="btn-sm-ghost" aria-label="Hapus aturan ${r.dashboardName || r.id}" data-action="dr-del" data-dashboard="${r.dashboardId}" data-widget="${r.widgetId}">${App.icon('Trash2', 13, { style: 'color:var(--down)' })}</button>` : ''}
                  </div></td>
                </tr>`;
              })}
            </tbody></table></div>`
          });
        }
        var head = h`<tr><th style="width:34px">#</th><th>Nama</th><th>Metric</th><th>Target</th><th>Kondisi</th><th>Min Durasi</th><th>Jadwal</th><th>Severity</th><th>Cooldown</th><th>Channels</th><th>Domain</th><th>Aktif</th><th>Aksi</th></tr>`;
        var tbody;
        if (loading) tbody = ui.tableSkeleton({ cols: 13, rows: 5 });
        else {
          var rowsHtml = [];
          if (filtered.length === 0) {
            rowsHtml.push(h`<tr><td colspan="13">${ui.emptyState({
              icon: 'Bell', title: 'Rule tidak ditemukan',
              hint: canManage ? 'Coba kata kunci lain, atau buat rule baru.' : 'Coba kata kunci lain.',
              action: canManage ? h`<button type="button" class="btn-sm" data-action="e4r-create">+ Buat Rule</button>` : ''
            })}</td></tr>`);
          }
          pageRows.forEach(function (r, i) {
            var sup = { places: [], by: [] };
            try { if (r.enabled) sup = M.supersededPlaces(r, rules, scope); } catch (e) {}
            var sch = { txt: '', interval: '' };
            try { sch = M.scheduleLabel(r); } catch (e) {}
            rowsHtml.push(h`<tr>
              <td style="color:var(--text-300)">${(st.rpage - 1) * PER_PAGE_RULES + i + 1}</td>
              <td><div style="font-weight:600;color:var(--text-100);font-size:12.5px">${r.name}</div>
                <div style="font-family:var(--font-mono);font-size:10px;color:var(--text-300)">${r.id}</div>
                ${sup.places.length > 0 ? h`<div style="font-size:10px;color:var(--text-300);margin-top:2px" title="${(sup.by || []).map(function (o) { return o.id + ' · ' + o.name; }).join('\n')}">Digantikan di ${sup.places.length} tempat oleh aturan yang lebih spesifik</div>` : ''}</td>
              <td style="font-size:12px">${M.metricName(r.metric, r.attr)}</td>
              <td style="font-size:12px">${M.targetLabel(r)}</td>
              <td style="font-family:var(--font-mono);font-size:12px;white-space:nowrap">${M.conditionLabel(r)}</td>
              <td style="font-family:var(--font-mono);font-size:12px">${M.durationLabel(r.duration)}</td>
              <td style="font-size:11.5px"><div>${sch.txt}</div><div style="font-size:10.5px;color:var(--text-300)">${sch.interval}</div></td>
              <td>${ui.severityBadge(r.severity)}</td>
              <td style="font-family:var(--font-mono);font-size:12px">${M.cooldownLabel(r.cooldown)}</td>
              <td><div style="display:flex;gap:4px;flex-wrap:wrap;max-width:130px">${(r.channels || []).map(function (c) {
                var meta = CHANNEL_META.find(function (x) { return x[0] === c; });
                return h`<span style="font-size:9.5px;padding:2px 6px;border-radius:8px;background:var(--bg-overlay);border:1px solid var(--border-dim);color:var(--text-300)">${meta ? meta[1] : c}</span>`;
              })}</div></td>
              <td style="font-size:12px">${r.domain}</td>
              <td><div style="${canManage ? '' : 'opacity:.55;pointer-events:none'}" aria-disabled="${!canManage}">${ui.toggle({ id: 'alert-rule-enabled-' + r.id, checked: !!r.enabled, disabled: !canManage })}</div></td>
              <td><div style="display:flex;gap:6px;align-items:center">
                <button type="button" class="btn-sm-outline" data-action="e4r-open" data-id="${r.id}">${canManage ? h`${App.icon('Pencil', 12)} Edit` : h`${App.icon('Eye', 12)} Lihat`}</button>
                ${canManage ? h`<button type="button" class="btn-sm-ghost" aria-label="Hapus ${r.name}" data-action="e4r-del" data-id="${r.id}">${App.icon('Trash2', 13, { style: 'color:var(--down)' })}</button>` : ''}
              </div></td>
            </tr>`);
          });
          tbody = h`<tbody>${rowsHtml}</tbody>`;
        }
        var openCount = allAlerts().filter(function (a) { return a.status === 'open'; }).length;
        var body = h`
          ${st.actionErr ? h`<div style="margin-bottom:12px">${ui.inlineNotice({ tone: 'down', body: h`<span>${st.actionErr}</span>` })}</div>` : ''}
          <div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'warn', body: h`<span><b>Suppression &amp; cooldown mencegah alert flood.</b> Kanal WhatsApp/SMS belum tersedia — in-app &amp; email adalah kanal utama.</span>` })}</div>
          ${dashRulesCard}
          <div class="fbar" style="gap:10px">
            <div style="display:flex;align-items:center;gap:8px;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:0 10px;width:280px">${App.icon('Search', 13, { style: 'color:var(--text-300);flex-shrink:0' })}<input class="input" data-e4r-search aria-label="Cari id, nama rule & metrik…" value="${st.rq}" placeholder="Cari id, nama rule & metrik…" style="border:none;background:transparent;padding:6px 0;font-size:12.5px;box-shadow:none;width:100%"></div>
            <button type="button" class="btn-sm" data-action="e4r-reset" ${!st.rq ? h`disabled` : ''}>${App.icon('RotateCcw', 12)} Reset</button>
          </div>
          ${ui.sectionCard({
            title: 'Daftar Rule', pad: false,
            actions: h`<span style="font-size:11.5px;color:var(--text-300)">${filtered.length} dari ${rules.length} rule</span>`,
            body: h`<div style="overflow-x:auto"><table class="table"><thead>${head}</thead>${tbody}</table></div>
              ${ready && filtered.length > 0 ? h`<div style="display:flex;justify-content:center;align-items:center;gap:6px;padding:12px">
                <button type="button" class="btn-sm-ghost" data-action="e4r-prev" ${st.rpage === 1 ? h`disabled` : ''}>PREV</button>
                ${Array.from({ length: pages }, function (_, i) { return i + 1; }).map(function (n) { return h`<button type="button" class="btn-sm${n === st.rpage ? '' : '-outline'}" data-action="e4r-page" data-n="${n}">${n}</button>`; })}
                <button type="button" class="btn-sm-ghost" data-action="e4r-next" ${st.rpage === pages ? h`disabled` : ''}>NEXT</button>
              </div>` : ''}`
          })}`;
        return ui.esthinkPage({
          title: 'Alert Rules',
          subtitle: 'Rule per metric/outlet/zona/service point — threshold, jadwal, dan channel',
          domain: 'Retail & F&B',
          tabs: tabDefs.map(function (t) { return { id: t.id, label: t.label, badge: t.id === 'inbox' && openCount ? String(openCount) : undefined }; }),
          activeTab: 'rules',
          actions: canManage ? h`<button type="button" class="btn-sm" data-action="e4r-create">${App.icon('Plus', 13)} Buat Rule</button>` : '',
          body: body
        });
      }

      function render() {
        if (disposed) return;
        var active = document.activeElement;
        var focusSel = null, caret = null;
        if (active && el.contains(active)) {
          if (active.hasAttribute('data-e4-search')) { focusSel = '[data-e4-search]'; try { caret = active.selectionStart; } catch (e) {} }
          if (active.hasAttribute('data-e4r-search')) { focusSel = '[data-e4r-search]'; try { caret = active.selectionStart; } catch (e) {} }
        }
        el.innerHTML = String(st.tab === 'rules' ? renderRules() : renderInbox());
        if (focusSel) {
          var n = el.querySelector(focusSel);
          if (n) { n.focus(); if (caret != null) { try { n.setSelectionRange(caret, caret); } catch (e) {} } }
        }
      }

      // ---------- actions: inbox ----------
      function findLiveAlert(id) {
        return allAlerts().find(function (a) { return a.id === id; }) || null;
      }
      function acknowledge(a) {
        st.busy = a.id;
        st.actionErr = '';
        var at = nowWIB();
        var hist = (a.history || []).concat([[at, 'Dikonfirmasi oleh ' + me]]);
        try {
          AL.patchAlert(a.id, { status: 'acknowledged', ackAt: at, ackBy: me, history: hist });
        } catch (e) {
          st.busy = null;
          st.actionErr = e && e.message ? e.message : 'Gagal menyimpan perubahan alert.';
          if (ui.toast) ui.toast('error', st.actionErr);
          render();
          return;
        }
        timelineToTicket(a.id, 'Alert ' + a.id + ' dikonfirmasi oleh ' + me);
        AL.logEsthinkAudit(user, 'Alert acknowledged', a.id, 'Status Open → Acknowledged');
        if (ui.toast) ui.toast('success', a.id + ' di-acknowledge');
        st.busy = null;
        render();
        var fresh = findLiveAlert(a.id);
        if (fresh && st.selId === a.id && detailHandle) {
          closeHandle(detailHandle); detailHandle = null;
          openDetail(fresh);
        }
      }
      function doResolve() {
        var a = findLiveAlert(st.resolveFor);
        if (!a) return;
        st.actionErr = '';
        var at = nowWIB();
        var noteT = st.note.trim();
        var hist = (a.history || []).concat([[at, 'Resolved oleh ' + me + (noteT ? ' — ' + noteT : '')]]);
        try {
          AL.patchAlert(a.id, { status: 'resolved', resolvedAt: at, resolvedBy: me, resolveNote: noteT, history: hist });
        } catch (e) {
          st.actionErr = e && e.message ? e.message : 'Gagal menyimpan perubahan alert.';
          if (ui.toast) ui.toast('error', st.actionErr);
          if (resolveHandle) { closeHandle(resolveHandle); resolveHandle = null; }
          st.resolveFor = null; st.note = '';
          render();
          return;
        }
        timelineToTicket(a.id, 'Alert ' + a.id + ' resolved ' + at + ' oleh ' + me);
        AL.logEsthinkAudit(user, 'Alert resolved', a.id, 'Status Acknowledged → Resolved' + (noteT ? ' · ' + noteT : ''));
        if (ui.toast) ui.toast('success', a.id + ' ditandai selesai');
        var wasDetail = st.selId === a.id;
        st.resolveFor = null; st.note = '';
        if (resolveHandle) { closeHandle(resolveHandle); resolveHandle = null; }
        render();
        var fresh = findLiveAlert(a.id);
        if (wasDetail && fresh) {
          if (detailHandle) { closeHandle(detailHandle); detailHandle = null; }
          openDetail(fresh);
        }
      }
      function cekTiket(a) {
        var t = ticketByAlertMap()[a.id];
        st.selId = null;
        if (detailHandle) { closeHandle(detailHandle); detailHandle = null; }
        if (t) { ctx.navigate('ticket-all', { ticketCode: t.code }); return; }
        ctx.navigate('ticket-all', { createFromAlert: a.id });
      }
      function resetInbox() {
        st.q = ''; st.status = 'terbuka'; st.sevTab = 'all'; st.card = null; st.page = 1;
        render();
      }
      function clickCard(k) {
        if (st.card === k) { resetInbox(); return; }
        st.card = k; st.q = '';
        if (k === 'resolved') { st.sevTab = 'all'; st.status = 'resolved'; }
        else { st.sevTab = k; st.status = 'open'; }
        st.page = 1;
        render();
      }

      // ---------- modals ----------
      var detailHandle = null, resolveHandle = null;
      function lbl(txt) { return h`<div class="sect-lbl" style="margin:18px 0 8px">${txt}</div>`; }
      function openDetail(sel) {
        var tb = ticketByAlertMap();
        var t = tb[sel.id] || null;
        var tiketDibuat = hasTicketing && sel.severity === 'critical' && sel.status !== 'resolved' && !t;
        var due = t ? (t.sla_due || (TK.slaDueFor ? TK.slaDueFor(t.created_at, t.priority) : null)) : null;
        var riwayat = [[sel.createdAt, 'Alert terbit · ' + sel.severity.charAt(0).toUpperCase() + sel.severity.slice(1)]];
        if (t) riwayat.push([jamWIB(t.created_at), isManual(t) ? 'Tiket dibuat · ' + t.code + ' oleh ' + (t.created_by || '—') : 'Tiket ' + t.code + ' dibuat otomatis']);
        if (sel.ackAt && !(sel.history || []).some(function (hh) { return String(hh[1]).indexOf('Dikonfirmasi') === 0; })) {
          riwayat.push([sel.ackAt, 'Dikonfirmasi' + (sel.ackBy ? ' oleh ' + sel.ackBy : '')]);
        }
        (sel.history || []).forEach(function (hh) { riwayat.push(hh); });
        var footer = h`
          ${hasTicketing ? h`<button type="button" class="btn-outline" style="flex:1;border-radius:999px;justify-content:center" data-e4d="ticket" ${tiketDibuat ? h`disabled title="Tiket sedang dibuat. Coba lagi sebentar."` : h`title="${t ? 'Buka tiket ' + t.code + ' di Ticketing' : 'Buat tiket di Ticketing dari alert ini'}"`}>${(t || sel.severity === 'critical') ? 'Cek Tiket' : 'Buat Tiket'}</button>` : ''}
          ${canEdit && sel.status === 'open' ? h`<button type="button" class="btn" style="flex:1;border-radius:999px;justify-content:center" data-e4d="ack">Acknowledge</button>` : ''}
          ${canEdit && sel.status === 'acknowledged' ? h`<button type="button" class="btn" style="flex:1;border-radius:999px;justify-content:center" data-e4d="resolve">Resolve</button>` : ''}
        `;
        var body = h`
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">${ui.severityBadge(sel.severity)}${ui.alertStatusBadge(sel.status)}<span class="badge badge-unknown">${sel.ruleVersion}</span></div>
          <h2 style="font-size:20px;font-weight:700;color:var(--text-100);margin:0 0 2px">${sel.rule}</h2>
          <div style="font-size:12.5px;color:var(--text-300)">${sel.outlet}${zonaLabel(sel) ? ' · ' + zonaLabel(sel) : ''}${deletedRules().includes(sel.rule) ? ' · (aturan dihapus)' : ''}</div>
          ${lbl('Detail & Evidence')}
          <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;margin-bottom:12px">
            ${ui.statCell({ label: 'Metric', value: sel.attr ? sel.metric + ' · ' + sel.attr : sel.metric, mono: false })}
            ${ui.statCell({ label: 'Aktual', value: sel.current, color: 'var(--down)' })}
            ${ui.statCell({ label: 'Threshold', value: sel.threshold })}
            ${ui.statCell({ label: 'Durasi di atas threshold', value: sel.duration })}
            ${ui.statCell({ label: 'Dibuat', value: sel.createdAt })}
            ${ui.statCell({ label: 'Acknowledged', value: sel.ackAt ? ((sel.ackBy || '') + ' ' + sel.ackAt).trim() : '—' })}
          </div>
          <div style="background:var(--bg-overlay);border-radius:8px;padding:4px 0;margin-bottom:12px">
            ${(sel.evidence || []).map(function (kv) { return h`<div class="stat-row" style="padding:8px 13px"><span style="font-size:11.5px;color:var(--text-300)">${kv[0]}</span><span style="font-size:12px;color:var(--text-100);font-weight:600;text-align:right">${kv[1]}</span></div>`; })}
          </div>
          <div style="font-size:11px;color:var(--text-300);margin-bottom:6px">Rekomendasi · dari rule library</div>
          <div style="display:flex;gap:9px;padding:11px 13px;background:rgba(88,33,182,.06);border:1px solid rgba(88,33,182,.2);border-radius:8px">
            ${App.icon('TrendingUp', 15, { style: 'color:#5821B6;flex-shrink:0;margin-top:1px' })}
            <div style="font-size:12.5px;color:var(--text-200);line-height:1.6">${sel.recommendation}</div>
          </div>
          ${hasTicketing ? lbl('Tiket') : ''}
          ${!hasTicketing ? '' : t ? h`<div style="border:1px solid var(--cyan-glow);background:var(--cyan-dim);border-radius:8px;padding:10px 12px">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <button type="button" class="btn-sm-ghost" style="padding:0;font-size:14px;font-weight:700;color:var(--cyan);text-decoration:underline" data-e4d="ticket">${t.code}</button>
              <span class="badge badge-info">${TICKET_STAGE[t.status] || t.status}</span>
              <span class="badge badge-unknown">${t.priority}</span>
              ${isManual(t) ? h`<span class="badge badge-unknown">dari alert</span>` : ''}
            </div>
            <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:12px;color:var(--text-200);margin-top:8px">
              <span>Petugas: <b>${t.assignee || 'Belum ditugaskan'}</b></span>
              <span>Batas SLA: <b>${due ? jamWIB(due) : '—'}</b></span>
            </div>
          </div>` : h`<div style="font-size:12.5px;color:var(--text-300);background:var(--bg-overlay);border-radius:8px;padding:10px 12px">${tiketDibuat ? 'Tiket sedang dibuat…' : 'Alert ini belum punya tiket. Gunakan Buat Tiket bila perlu ditindaklanjuti orang lain.'}</div>`}
          <div style="font-size:11px;color:var(--text-300);margin:12px 0 4px">Riwayat alert</div>
          ${riwayat.map(function (r) { return h`<div style="display:flex;gap:10px;font-size:12px;color:var(--text-200);padding:2px 0"><span style="width:92px;flex-shrink:0;color:var(--text-300);font-family:var(--font-mono);font-size:11px">${r[0] || '—'}</span><span>${r[1]}</span></div>`; })}
          ${lbl('Before / After')}
          ${BA_NA(sel.metric) ? h`<div style="font-size:12.5px;color:var(--text-300)">Tidak berlaku untuk alert ini.</div>`
            : sel.status === 'resolved' && sel.beforeAfter ? h`
              <div style="display:flex;align-items:center;gap:14px;margin-bottom:10px">
                <div style="flex:1;text-align:center;background:var(--bg-overlay);border-radius:8px;padding:14px 10px">
                  <div style="font-size:10px;color:var(--text-300)">SEBELUM · ${sel.beforeAfter.metric}</div>
                  <div style="font-size:22px;font-weight:700;color:var(--text-200)">${sel.beforeAfter.before}</div>
                </div>
                ${App.icon('ArrowRight', 18, { style: 'color:' + (sel.beforeAfter.improved ? 'var(--up)' : 'var(--down)') })}
                <div style="flex:1;text-align:center;background:${sel.beforeAfter.improved ? 'var(--up-dim)' : 'var(--down-dim)'};border-radius:8px;padding:14px 10px">
                  <div style="font-size:10px;color:var(--text-300)">SESUDAH</div>
                  <div style="font-size:22px;font-weight:700;color:${sel.beforeAfter.improved ? '#0F766E' : 'var(--down)'}">${sel.beforeAfter.after}</div>
                </div>
              </div>
              ${ui.inlineNotice({ tone: sel.beforeAfter.improved ? 'up' : 'warn', body: h`<span>Masa pengamatan: <b>${sel.beforeAfter.window || OBS_WINDOW(sel.metric)}</b>. ${sel.beforeAfter.improved ? 'KPI membaik setelah tindakan.' : 'KPI belum membaik.'}</span>` })}`
            : h`<div style="display:flex;gap:8px;align-items:center;font-size:12.5px;color:var(--text-300)">${App.icon('Clock', 14)}<span>Before/After belum tersedia — ditampilkan otomatis setelah alert Resolved dan masa pengamatan (${OBS_WINDOW(sel.metric)}) terlewati.</span></div>`}
        `;
        detailHandle = track(ui.modal.open({
          title: 'Detail alert ' + sel.id, width: 600, body: body, footer: footer,
          onClose: function () { detailHandle = null; if (st.selId === sel.id) { st.selId = null; render(); } }
        }));
        detailHandle.el.addEventListener('click', function (e) {
          var b = e.target.closest ? e.target.closest('[data-e4d]') : null;
          if (!b) return;
          var act = b.getAttribute('data-e4d');
          var cur = findLiveAlert(sel.id);
          if (!cur) return;
          if (act === 'ack') acknowledge(cur);
          else if (act === 'resolve') { st.note = ''; st.resolveFor = cur.id; openResolve(); }
          else if (act === 'ticket') cekTiket(cur);
        });
      }
      function openResolve() {
        var body = h`
          ${ui.field({ label: 'Catatan penyelesaian', hint: 'opsional, maks. 500 karakter', span: 2, control: h`<textarea rows="3" maxlength="500" class="textarea" style="resize:vertical" data-e4-resolve-note placeholder="cth. tambah 1 kasir di Checkout">${st.note}</textarea>` })}
          <div style="font-size:12px;color:var(--text-300)">Bila kondisinya masih terjadi, alert baru akan terbit setelah masa cooldown aturan.</div>`;
        // textarea content via h would escape; set value after open by query.
        var handle = track(ui.modal.open({
          title: 'Tandai alert selesai?', width: 460, body: body,
          footer: h`<button type="button" class="btn-sm-outline" data-va3-action="cancel">Batal</button><button type="button" class="btn-sm" data-va3-action="ok">Resolve</button>`,
          onAction: function (act) {
            if (act === 'cancel') { closeHandle(handle); if (resolveHandle === handle) resolveHandle = null; st.resolveFor = null; }
            else if (act === 'ok') doResolve();
          },
          onClose: function () { if (resolveHandle === handle) resolveHandle = null; }
        }));
        resolveHandle = handle;
        var ta = handle.el.querySelector('[data-e4-resolve-note]');
        if (ta) { ta.value = st.note; ta.addEventListener('input', function () { st.note = ta.value; }); }
      }

      // ---------- rules form modal ----------
      var formHandle = null, testHandle = null;
      function formCtx() {
        var f = st.modal.form;
        var metricDef = M.metricByLabel(f.metric);
        var attrDef = M.attrOf(metricDef, f.attr);
        if (metricDef && !attrDef) attrDef = metricDef.attrs && metricDef.attrs[0];
        // React: metrics tanpa atribut -> attrDef null, Operator/Threshold disabled (disabled={!attrDef}).
        var outletChoices = [];
        try { outletChoices = M.outletsForDomain(f.domain, scope); } catch (e) {}
        var singleOutlet = (f.outlets !== 'all' && f.outlets.length === 1) ? f.outlets[0] : null;
        var placeOpts = [];
        if (singleOutlet && f.metric) { try { placeOpts = M.placeOptions(singleOutlet, f.metric); } catch (e) {} }
        var draft = ruleFromForm(f, { id: st.modal.id });
        var preview = null;
        try { preview = M.previewRule(draft, allRules(), scope); } catch (e) { preview = { ready: false }; }
        return { f: f, metricDef: metricDef, attrDef: attrDef, outletChoices: outletChoices, singleOutlet: singleOutlet, placeOpts: placeOpts, draft: draft, preview: preview };
      }
      function sampleVars(f, attrDef, outletName, opts) {
        opts = opts || {};
        var sevL = (SEVERITIES.find(function (s) { return s[0] === f.severity; }) || [])[1];
        var val = (attrDef && attrDef.type === 'status') ? f.threshold : (Number(String(f.threshold).replace(',', '.')) || 0) + (opts.plusOne ? 1 : 0);
        var draft0 = ruleFromForm(f, { id: st.modal && st.modal.id });
        return {
          kode_alert: opts.test ? 'ALT-TEST' : 'ALT-1042', nama_alert: f.name || '…', severity: sevL, metrik: f.metric, atribut: f.attr,
          nilai: String(val).replace('.', ','), satuan: (attrDef && attrDef.unit === '%') ? '%' : (attrDef ? attrDef.unit : undefined),
          kondisi: M.conditionLabel(draft0),
          durasi: M.durationLabel(roundedDuration(f)), outlet: outletName, zona_service_point: '—',
          waktu_mulai: new Date().toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short', year: 'numeric' }) + ' WIB',
          versi_aturan: 'v' + ((st.modal && st.modal.version) || 1), rekomendasi: f.template, pengirim_uji: me,
          kode_tiket: f.severity === 'critical' && !opts.test ? 'INC-019' : null,
          status_tiket: f.severity === 'critical' && !opts.test ? 'Baru' : null,
          petugas: f.severity === 'critical' && !opts.test ? 'Belum ditugaskan' : null
        };
      }
      function outletDropdownHtml(c) {
        var f = c.f;
        var all = f.outlets === 'all';
        var val = all ? 'all' : (f.outlets || []);
        var ringkas = all ? 'Semua outlet' : !val.length ? 'Pilih outlet…' : val.length === 1 ? ((c.outletChoices.find(function (o) { return o.id === val[0]; }) || {}).name || val[0]) : val.length + ' outlet';
        var itemS = 'display:flex;gap:8px;align-items:center;justify-content:flex-start;text-align:left;font-size:12.5px;padding:7px 10px;cursor:pointer';
        var cb = 'width:15px;height:15px;flex:0 0 auto;margin:0;padding:0';
        return h`<div style="position:relative">
          <button type="button" aria-haspopup="listbox" aria-expanded="${st.outletOpen}" class="btn-outline" data-e4f="outlet-toggle" style="display:flex;width:100%;align-items:center;justify-content:space-between;text-align:left;cursor:pointer;color:${!all && !val.length ? 'var(--text-300)' : 'var(--text-100)'}">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${ringkas}</span>${App.icon('ChevronDown', 14, { style: 'flex-shrink:0;color:var(--text-300)' })}
          </button>
          ${st.outletOpen ? h`<div role="listbox" aria-multiselectable="true" style="position:absolute;z-index:50;top:calc(100% + 4px);left:0;right:0;max-height:240px;overflow-y:auto;background:var(--bg-surface);border:1px solid var(--border-base);border-radius:var(--radius);box-shadow:var(--shadow-md)">
            <label style="${itemS};font-weight:600;border-bottom:1px solid var(--border-dim)"><input type="checkbox" class="input" style="${cb}" data-e4f-all ${all ? h`checked` : ''}> Semua outlet</label>
            ${c.outletChoices.map(function (o) { return h`<label style="${itemS};opacity:${all ? .5 : 1}"><input type="checkbox" class="input" style="${cb}" data-e4f-outlet="${o.id}" ${all ? h`disabled` : ''} ${all || val.includes(o.id) ? h`checked` : ''}> ${o.name}</label>`; })}
            ${!c.outletChoices.length ? h`<div style="${itemS};color:var(--text-300);cursor:default">Tidak ada outlet untuk Domain ini</div>` : ''}
          </div>` : ''}
        </div>`;
      }
      function formBodyHtml() {
        var c = formCtx(), f = c.f, attrDef = c.attrDef, metricDef = c.metricDef;
        var errors = st.errors, ro = st.modal.mode === 'view';
        var preview = c.preview;
        var durRounded = Number(f.duration) > 0 && Number(f.duration) % (Number(f.interval) || 1) !== 0;
        var canTest = f.name.trim() && f.metric && f.operator && String(f.threshold).trim() !== '' && f.severity && (f.channels.in_app || f.channels.email);
        var sevLabel = (SEVERITIES.find(function (s) { return s[0] === f.severity; }) || ['warning', 'Warning'])[1];
        var outside = false;
        try { outside = M.outsideSchedule(c.draft); } catch (e) {}
        var sampleBox = '';
        if (preview && preview.ready) {
          var oName = (c.outletChoices[0] && c.outletChoices[0].name) || 'Outlet';
          var v = sampleVars(f, attrDef, oName, {});
          sampleBox = h`<div style="font-size:11.5px;border:1px dashed var(--border-base);border-radius:6px;padding:6px 9px;background:var(--bg-surface)">
            <div style="color:var(--text-300);margin-bottom:2px">Contoh notifikasi</div>
            <div><b>${M.renderTemplate(f.notif.title, v)}</b></div>
            <div style="color:var(--text-300)">Email: ${M.renderTemplate(f.notif.subject, v, { upperSeverity: true })}</div>
          </div>`;
        }
        var previewBox = h`<div style="border:1px solid var(--border-base);border-radius:var(--radius);padding:12px 14px;background:var(--bg-overlay)">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
            <span class="sect-lbl">Preview Aturan</span>
            ${!ro && canManage ? h`<button type="button" class="btn-sm-outline" style="margin-left:auto" data-e4f="test-open" ${canTest ? '' : h`disabled title="Lengkapi Nama, Metric, Operator, Threshold, Severity, dan channel"`}>${App.icon('Send', 12)} Kirim Test Alert</button>` : ''}
          </div>
          <div style="font-family:var(--font-mono);font-size:12px;line-height:1.6;padding:8px 10px;background:var(--bg-surface);border-radius:6px;border:1px solid var(--border-dim)">
            <span style="color:${sevColorOf(f.severity)}">● </span>IF <span style="color:var(--info)">${f.metric ? M.metricName(f.metric, f.attr) : '…'}</span> <span style="color:#EA580C">${f.operator && f.threshold !== '' ? M.conditionLabel(c.draft) : '…'}</span> FOR ${roundedDuration(f) ? roundedDuration(f) + 'm' : '0m'} ON ${f.outlets === 'all' || f.outlets.length ? M.targetLabel(c.draft) : '…'} → <b style="color:${sevColorOf(f.severity)}">${sevLabel} ALERT</b>
          </div>
          ${!preview || !preview.ready ? h`<div style="font-size:12px;color:var(--text-300);margin-top:8px">Lengkapi Metric, Operator, Threshold, dan Outlet untuk melihat preview.</div>` : h`
            <div style="font-size:12px;color:var(--text-200);margin-top:8px;display:grid;gap:6px">
              <div>Terjangkau: <b>${preview.reach}</b> · Didukung: <b>${preview.supported}</b> · Tidak didukung: <button type="button" class="btn-sm-ghost" style="padding:0;font-weight:700;text-decoration:${preview.unsupported.length ? 'underline' : 'none'}" data-e4f="unsup" ${preview.unsupported.length ? '' : h`disabled`}>${preview.unsupported.length}</button></div>
              ${st.showUnsup && preview.unsupported.length > 0 ? h`<div style="font-size:11.5px;color:var(--text-300);padding-left:10px">${preview.unsupported.map(function (p) { return h`<div>· ${p.label}</div>`; })}</div>` : ''}
              ${preview.replacedHere > 0 ? h`<div style="color:var(--text-300)">${preview.replacedHere} tempat memakai aturan yang lebih spesifik</div>` : ''}
              ${(preview.replacing || []).map(function (x) { return h`<div style="color:var(--text-300)">Menggantikan ${x.rule.id} · ${x.rule.name} di ${x.n} tempat</div>`; })}
              ${preview.supported === 0 ? ui.inlineNotice({ tone: 'down', body: h`<span>Tidak ada tempat dalam target yang punya data ${f.metric}. Aturan ini tidak akan pernah memicu alert.</span>` }) : h`<div>Estimasi pemicu: <b>${preview.triggers.length} ${preview.level} (${preview.pct}%)</b></div>`}
              <div style="font-size:11px;color:var(--text-300)">Estimasi memakai observasi 15 menit terakhir dan mengabaikan durasi rule.${outside ? ' Saat ini di luar jadwal aturan.' : ''}${preview.slow ? ' Estimasi memakai nilai terakhir yang tersedia.' : ''}</div>
              ${preview.triggers.length > 0 ? h`<div style="font-size:11.5px"><div style="color:var(--text-300);margin-bottom:2px">Contoh pemicu</div>${preview.triggers.slice(0, 5).map(function (p) { return h`<div style="display:flex;gap:8px"><span style="flex:1">${p.label}</span><span style="font-family:var(--font-mono)">${typeof p.value === 'number' ? String(p.value).replace('.', ',') : p.value}${preview.unit && typeof p.value === 'number' ? ' ' + preview.unit : ''}</span></div>`; })}</div>` : ''}
              ${preview.triggers.length > 20 ? ui.inlineNotice({ tone: 'warn', body: h`<span>Aturan ini akan langsung memicu lebih dari 20 alert dan masuk kondisi banjir. Pertimbangkan menaikkan threshold atau mempersempit target.</span>` }) : ''}
              ${sampleBox}
            </div>`}
          ${!ro ? h`<div style="margin-top:10px;padding:8px 10px;border-radius:6px;background:var(--warn-dim);border:1px solid rgba(245,158,11,.3)">
            <div style="font-size:11.5px;font-weight:600;margin-bottom:4px">Konfirmasi dampak aturan sebelum menyimpan</div>
            <label style="display:flex;gap:7px;align-items:flex-start;font-size:12px;cursor:pointer">
              <input type="checkbox" class="input" data-e4f-confirm ${f.confirm ? h`checked` : ''} ${preview && preview.ready ? '' : h`disabled`}> <span>Saya mengonfirmasi penyimpanan rule dengan dampak yang ditampilkan di atas.</span>
            </label>
          </div>` : ''}
          ${errors.conflict ? h`<div style="margin-top:10px">${ui.inlineNotice({ tone: 'down', body: h`<span>${errors.conflict}</span>` })}</div>` : ''}
        </div>`;
        var fields = h`<fieldset ${ro ? h`disabled` : ''} style="border:0;padding:0;margin:0;min-width:0">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">
            ${ui.field({ label: 'Nama Rule', required: true, span: 2, error: errors.name, control: h`<input class="input" maxlength="80" data-e4-name value="${f.name}" placeholder="cth. Queue Overload">` })}
            ${ui.field({ label: 'Domain', required: true, span: 1, hint: 'Menentukan metric dan outlet yang bisa dipilih', control: h`<select class="select" data-e4-domain>${M.DOMAINS.map(function (d) { return h`<option value="${d}" ${f.domain === d ? h`selected` : ''}>${d}</option>`; })}</select>` })}
            ${ui.field({ label: 'Metric', required: true, span: 1, error: errors.metric, hint: metricDef ? metricDef.arti : undefined, control: h`<select class="select" data-e4-metric><option value="">Pilih metric…</option>${M.metricsForDomain(f.domain).map(function (mm) { return h`<option value="${mm.label}" ${f.metric === mm.label ? h`selected` : ''}>${mm.label}</option>`; })}</select>` })}
            ${st.domainMsg ? h`<div style="grid-column:span 2;margin-top:-6px;margin-bottom:12px">${ui.inlineNotice({ tone: 'info', body: h`<span>${st.domainMsg}</span>` })}</div>` : ''}
            ${metricDef && metricDef.attrs && metricDef.attrs.length > 1 ? ui.field({ label: 'Atribut', required: true, span: 2, hint: 'Operator dan satuan threshold mengikuti atribut', control: h`<div style="display:flex;gap:6px">${metricDef.attrs.map(function (a) { return h`<button type="button" class="btn-sm${f.attr === a.key ? '' : '-outline'}" data-e4f="attr" data-k="${a.key}">${a.key}</button>`; })}</div>` }) : ''}
            ${ui.field({ label: 'Outlet', required: true, span: 1, error: errors.outlets, hint: 'Outlet ' + ((f.domain === 'Both' || f.domain === 'Core') ? 'Retail & F&B' : 'ber-Domain ' + f.domain) + ' dalam cakupan Anda', control: outletDropdownHtml(c) })}
            ${ui.field({ label: 'Zona / Service Point', span: 1, hint: !c.singleOutlet ? 'Untuk aturan per zona / service point, pilih satu outlet.' : !f.metric ? 'Pilih Metric dulu — hanya tempat yang punya data metric tampil.' : (metricDef && metricDef.guard === 'outlet') ? 'Metric ini dihitung per outlet.' : 'Kosong = seluruh outlet', control: h`<select class="select" data-e4-place ${!c.singleOutlet || !f.metric || (metricDef && metricDef.guard === 'outlet') ? h`disabled` : ''}><option value="">${c.singleOutlet ? 'Seluruh outlet' : 'Terkunci — berlaku untuk semua zona & service point'}</option>${c.placeOpts.map(function (p) { return h`<option value="${p.value}" ${f.place === p.value ? h`selected` : ''}>${p.label}</option>`; })}</select>` })}
            ${ui.field({ label: 'Operator', required: true, span: 1, error: errors.operator, control: h`<select class="select" data-e4-operator ${attrDef ? '' : h`disabled`}><option value="">Pilih…</option>${(attrDef && attrDef.type === 'status' ? M.OPS_STATUS : M.OPS_NUM).map(function (o) { return h`<option value="${o}" ${f.operator === o ? h`selected` : ''}>${o}</option>`; })}</select>` })}
            ${ui.field({ label: 'Threshold' + (attrDef && attrDef.unit ? ' (' + attrDef.unit + ')' : ''), required: true, span: 1, error: errors.threshold, hint: attrDef && attrDef.type === 'num' ? 'Rentang: ' + attrDef.min + (attrDef.max != null ? '–' + attrDef.max : ' ke atas') + (attrDef.int ? ', bilangan bulat' : '') : undefined, control: attrDef && attrDef.type === 'status' ? h`<select class="select" data-e4-threshold><option value="">Pilih…</option>${attrDef.options.map(function (o) { return h`<option value="${o}" ${String(f.threshold) === o ? h`selected` : ''}>${o}</option>`; })}</select>` : h`<input class="input" inputmode="decimal" data-e4-threshold value="${f.threshold}" ${attrDef ? '' : h`disabled`} placeholder="${attrDef ? 'cth. 8' : 'Pilih metric dulu'}">` })}
            ${ui.field({ label: 'Min Durasi (menit)', span: 1, hint: durRounded ? 'Min Durasi dibulatkan menjadi ' + roundedDuration(f) + ' menit mengikuti Interval cek' : 'Lama kondisi terpenuhi sebelum alert terpicu', control: h`<input class="input" type="number" min="0" data-e4-duration value="${f.duration}" placeholder="0">` })}
            ${ui.field({ label: 'Interval cek', required: true, span: 1, hint: 'Seberapa sering kondisi dicek', control: h`<select class="select" data-e4-interval>${M.INTERVALS.map(function (n) { return h`<option value="${n}" ${Number(f.interval) === n ? h`selected` : ''}>${n} menit</option>`; })}</select>` })}
            ${ui.field({ label: 'Schedule', required: true, span: 2, error: errors.schedule, control: h`<div>
              <div style="display:flex;gap:6px;margin-bottom:${f.schedMode === 'custom' ? '8px' : '0'}">${[['always', 'Selalu aktif'], ['custom', 'Kustom']].map(function (p) { return h`<button type="button" class="btn-sm${f.schedMode === p[0] ? '' : '-outline'}" data-e4f="sched" data-k="${p[0]}">${p[1]}</button>`; })}</div>
              ${f.schedMode === 'custom' ? h`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                <div style="display:flex;gap:4px">${M.DAYS.map(function (dd) { return h`<button type="button" aria-pressed="${f.days.includes(dd[0])}" class="btn-sm${f.days.includes(dd[0]) ? '' : '-outline'}" style="padding:3px 8px" data-e4f="day" data-k="${dd[0]}">${dd[1]}</button>`; })}</div>
                <input type="time" class="input" style="width:110px" data-e4-from value="${f.from}" aria-label="Jam mulai"><span style="color:var(--text-300)">–</span><input type="time" class="input" style="width:110px" data-e4-to value="${f.to}" aria-label="Jam selesai">
                ${f.from > f.to ? h`<span style="font-size:11px;color:var(--text-300)">melewati tengah malam</span>` : ''}
              </div>` : ''}
            </div>` })}
            ${ui.field({ label: 'Severity', required: true, span: 1, hint: f.severity === 'critical' ? 'Alert Critical otomatis membuat tiket P0 di Ticketing.' : undefined, control: h`<select class="select" data-e4-severity>${SEVERITIES.map(function (s) { return h`<option value="${s[0]}" ${f.severity === s[0] ? h`selected` : ''}>${s[1]}</option>`; })}</select>` })}
            ${ui.field({ label: 'Cooldown (menit)', span: 1, hint: 'Jeda sebelum re-alert', control: h`<input class="input" type="number" min="0" data-e4-cooldown value="${f.cooldown}">` })}
            ${ui.field({ label: 'Channel Notifikasi', required: true, span: 2, error: errors.channels, hint: 'Penerima ditentukan otomatis dari hak akses Inbox dan cakupan outlet', control: h`<div style="display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center">${CHANNEL_META.map(function (cm) {
              return cm[2] ? h`<label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px;color:var(--text-200)"><input type="checkbox" class="input" data-e4-channel="${cm[0]}" style="width:15px;height:15px;accent-color:var(--cyan)" ${f.channels[cm[0]] ? h`checked` : ''}>${cm[1]}</label>`
                : h`<span title="Belum tersedia" style="display:inline-flex;align-items:center;gap:4px;opacity:.5"><span style="pointer-events:none" aria-disabled="true"><label style="display:inline-flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text-200)"><input type="checkbox" class="input" style="width:15px;height:15px;accent-color:var(--cyan)" disabled>${cm[1]}</label></span>${App.icon('Info', 12, { 'aria-label': 'Belum tersedia' })}</span>`;
            })}</div>` })}
            ${ui.field({ label: 'Template Notifikasi', span: 2, error: errors.notif, hint: h`<span>Variabel dalam kurung kurawal, mis. {'{outlet}'}, {'{nilai}'}, {'{kode_tiket}'}. ${!ro ? h`<button type="button" class="btn-sm-ghost" style="padding:0;font-size:11px;text-decoration:underline" data-e4f="notif-reset">Kembalikan ke bawaan</button>` : ''}</span>`, control: h`<div style="display:grid;gap:6px">
              <input class="input" data-e4-notif-title value="${f.notif.title}" aria-label="Judul in-app" placeholder="Judul in-app">
              <input class="input" data-e4-notif-subject value="${f.notif.subject}" aria-label="Subjek email" placeholder="Subjek email">
              <textarea rows="4" class="textarea" style="resize:vertical;font-family:var(--font-mono);font-size:11.5px" data-e4-notif-body aria-label="Isi email">${f.notif.body}</textarea>
            </div>` })}
            ${ui.field({ label: 'Template Rekomendasi', span: 2, hint: 'Ditampilkan di Detail alert dan disalin ke deskripsi tiket', control: h`<textarea rows="2" maxlength="500" class="textarea" style="resize:vertical" data-e4-template placeholder="cth. Buka/tambah kapasitas layanan; konfirmasi staffing…">${f.template}</textarea>` })}
          </div>
          ${previewBox}
        </fieldset>`;
        return fields;
      }
      function formFooterHtml() {
        var ro = st.modal.mode === 'view';
        if (ro) return h`<button type="button" class="btn-sm-outline" data-va3-action="close">Tutup</button>`;
        return h`<button type="button" class="btn-sm-outline" data-va3-action="cancel">Batal</button><button type="button" class="btn-sm" data-va3-action="save" ${st.modal.form.confirm ? '' : h`disabled title="Centang Konfirmasi dampak di Preview Aturan"`}>${App.icon('Plus', 13)} Simpan Rule</button>`;
      }
      function setForm(patch) {
        var m = st.modal; if (!m) return;
        var nf = {};
        Object.keys(m.form).forEach(function (k) { nf[k] = m.form[k]; });
        Object.keys(patch).forEach(function (k) { nf[k] = patch[k]; });
        nf.confirm = patch.confirm != null ? patch.confirm : false;
        m.form = nf;
      }
      function refreshForm() {
        if (!formHandle || !st.modal) return;
        formHandle.setBody(formBodyHtml());
            if (formHandle.setFooter) formHandle.setFooter(formFooterHtml());
        wireFormValues();
      }
      function wireFormValues() {
        if (!formHandle) return;
        var root = formHandle.el;
        var f = st.modal.form;
        var bodyTa = root.querySelector('[data-e4-notif-body]');
        if (bodyTa && bodyTa.value !== f.notif.body) bodyTa.value = f.notif.body;
        var tpl = root.querySelector('[data-e4-template]');
        if (tpl && tpl.value !== f.template) tpl.value = f.template;
      }
      function changeDomain(d) {
        var f = st.modal.form;
        var okMetric = M.metricsForDomain(d).some(function (mm) { return mm.label === f.metric; });
        var allowedIds = [];
        try { allowedIds = M.outletsForDomain(d, scope).map(function (o) { return o.id; }); } catch (e) {}
        var outlets = f.outlets === 'all' ? 'all' : f.outlets.filter(function (id) { return allowedIds.includes(id); });
        var cleared = (!okMetric && f.metric) || (f.outlets !== 'all' && outlets.length !== f.outlets.length);
        st.domainMsg = cleared ? 'Metric dan Outlet yang tidak sesuai Domain ' + d + ' dikosongkan.' : '';
        var p = { domain: d, outlets: outlets };
        if (!okMetric) { p.metric = ''; p.attr = null; p.operator = ''; p.threshold = ''; }
        if (outlets === 'all' || outlets.length !== 1) p.place = '';
        setForm(p);
        refreshForm();
      }
      function changeMetric(label) {
        var mm = M.metricByLabel(label);
        var a = mm && mm.attrs && mm.attrs[0];
        setForm({ metric: label, attr: a ? a.key : null, operator: '', threshold: '', place: '' });
        refreshForm();
      }
      function changeAttr(key) {
        var f = st.modal.form;
        var md = M.metricByLabel(f.metric);
        var prev = M.attrOf(md, f.attr);
        var next = M.attrOf(md, key);
        var p = { attr: key };
        if ((prev && prev.type) !== (next && next.type)) { p.operator = ''; p.threshold = ''; }
        setForm(p);
        refreshForm();
      }
      function toggleOutletId(id) {
        var f = st.modal.form;
        var cur = f.outlets === 'all' ? [] : f.outlets;
        var outlets = cur.includes(id) ? cur.filter(function (x) { return x !== id; }) : cur.concat([id]);
        var p = { outlets: outlets };
        if (outlets.length !== 1) p.place = '';
        setForm(p);
        refreshForm();
      }
      function validateForm() {
        var f = st.modal.form;
        var errs = {};
        var name = f.name.trim();
        if (!name) errs.name = 'Nama rule wajib diisi';
        else if (name.length < 3 || name.length > 80) errs.name = 'Nama rule 3–80 karakter';
        else if (allRules().some(function (r) { return r.id !== st.modal.id && r.name.toLowerCase() === name.toLowerCase(); })) errs.name = 'Nama rule sudah dipakai';
        if (!f.metric) errs.metric = 'Pilih metric';
        if (!f.operator) errs.operator = 'Pilih operator';
        if (String(f.threshold).trim() === '') errs.threshold = 'Threshold wajib diisi';
        else {
          var te = null;
          try { te = M.thresholdError(f.metric, f.attr, f.threshold); } catch (e) {}
          if (te) errs.threshold = te;
        }
        if (f.outlets !== 'all' && !f.outlets.length) errs.outlets = 'Pilih minimal satu outlet';
        if (f.schedMode === 'custom' && (!f.days.length || !f.from || !f.to)) errs.schedule = 'Pilih minimal satu hari dan rentang jam';
        if (!f.channels.in_app && !f.channels.email) errs.channels = 'Pilih minimal satu channel notifikasi';
        var bad = [];
        try { bad = M.unknownVars(f.notif.title, f.notif.subject, f.notif.body); } catch (e) {}
        if (bad.length) errs.notif = 'Variabel {' + bad[0] + '} tidak dikenal';
        if (!Object.keys(errs).length) {
          var c = null;
          try { c = M.sameLevelConflict(Object.assign({}, ruleFromForm(f, {}), { enabled: true }), allRules()); } catch (e) {}
          if (c) {
            var sevL = (SEVERITIES.find(function (s) { return s[0] === c.severity; }) || [])[1];
            errs.conflict = 'Sudah ada aturan ' + sevL + ' untuk ' + M.metricName(c.metric, c.attr) + ' di tingkat yang sama yang mencakup ' + M.targetLabel(ruleFromForm(f, { id: st.modal.id })) + ' (' + c.id + '). Ubah aturan itu, atau pilih target yang lebih spesifik.';
          }
        }
        return errs;
      }
      function saveRule() {
        var errs = validateForm();
        st.errors = errs;
        if (Object.keys(errs).length) { refreshForm(); return; }
        var f = st.modal.form;
        var rules = allRules();
        if (st.modal.mode === 'create') {
          var n = Math.max.apply(null, [0].concat(rules.map(function (r) { return Number(String(r.id).split('-')[1]) || 0; }))) + 1;
          var id = 'RULE-' + String(n).padStart(2, '0');
          var nr = Object.assign({}, ruleFromForm(f, {}), { id: id, enabled: true, version: 1 });
          try { AL.addRule(clone(nr)); } catch (e) {}
          rules.push(nr);
          window.EsthinkAlertRules = rules;
          AL.logEsthinkAudit(user, 'Alert rule created', id, 'Rule "' + f.name.trim() + '" dibuat');
          if (ui.toast) ui.toast('success', 'Rule baru dibuat');
        } else {
          var v = (st.modal.version || 1) + 1;
          var upd = Object.assign({}, ruleFromForm(f, { enabled: st.modal.enabled }), { version: v });
          try { AL.updateRule(st.modal.id, clone(upd)); } catch (e) {}
          window.EsthinkAlertRules = rules.map(function (r) { return r.id === st.modal.id ? Object.assign({}, r, upd) : r; });
          AL.logEsthinkAudit(user, 'Alert rule updated', st.modal.id, 'Rule "' + f.name.trim() + '" diperbarui ke versi ' + v);
          if (ui.toast) ui.toast('success', 'Rule diperbarui');
        }
        closeForm();
        render();
      }
      function closeForm() {
        st.modal = null; st.errors = {}; st.domainMsg = ''; st.showUnsup = false; st.outletOpen = false;
        if (formHandle) { closeHandle(formHandle); formHandle = null; }
      }
      function openRuleModal(mode, rule) {
        st.errors = {}; st.domainMsg = ''; st.showUnsup = false; st.outletOpen = false;
        st.modal = {
          mode: mode, id: rule ? rule.id : null,
          version: rule ? (rule.version || 1) : 1,
          enabled: rule ? !!rule.enabled : true,
          form: rule ? formFromRule(rule) : blankForm()
        };
        var f = st.modal.form;
        var ro = mode === 'view';
        try {
          formHandle = track(ui.modal.open({
            title: mode === 'create' ? 'Buat Rule' : f.name || 'Rule',
            sub: st.modal.id ? st.modal.id + ' · versi ' + (st.modal.version || 1) + (ro ? ' · hanya baca' : '') : 'Target, kondisi, jadwal, dan channel notifikasi',
            width: 720, body: formBodyHtml(), footer: formFooterHtml(),
            onAction: function (act) {
              if (act === 'cancel' || act === 'close') closeForm();
              else if (act === 'save') saveRule();
            },
            onClose: function () { formHandle = null; st.modal = null; }
          }));
        } catch (err) { return; }
        wireFormValues();
        formHandle.el.addEventListener('click', function (e) {
          var confCb = e.target && e.target.hasAttribute && e.target.hasAttribute('data-e4f-confirm') ? e.target : null;
          if (confCb && st.modal) {
            // checked is already toggled on click; change fires after, but a
            // preceding input listener may rebuild the body first — set here.
            st.modal.form = Object.assign({}, st.modal.form, { confirm: !!confCb.checked });
            if (formHandle.setFooter) formHandle.setFooter(formFooterHtml());
          }
          var b = e.target.closest ? e.target.closest('[data-e4f]') : null;
          if (!b || !st.modal || !(b instanceof HTMLButtonElement)) return;
          var act = b.getAttribute('data-e4f');
          var cur = st.modal.form;
          if (act === 'outlet-toggle') { st.outletOpen = !st.outletOpen; refreshForm(); }
          else if (act === 'attr') changeAttr(b.getAttribute('data-k'));
          else if (act === 'sched') { setForm({ schedMode: b.getAttribute('data-k') }); refreshForm(); }
          else if (act === 'day') {
            var dn = Number(b.getAttribute('data-k'));
            setForm({ days: cur.days.includes(dn) ? cur.days.filter(function (x) { return x !== dn; }) : cur.days.concat([dn]) });
            refreshForm();
          }
          else if (act === 'unsup') { st.showUnsup = !st.showUnsup; refreshForm(); }
          else if (act === 'notif-reset') { setForm({ notif: clone(M.DEFAULT_NOTIF) }); refreshForm(); }
          else if (act === 'test-open') openTestAlert();
        });
        formHandle.el.addEventListener('input', function (e) {
          var t = e.target; if (!st.modal) return;
          var f2 = st.modal.form;
          if (t.hasAttribute('data-e4-name')) { f2.name = t.value; f2.confirm = false; refreshFormSoft(); }
          else if (t.hasAttribute('data-e4-threshold')) { f2.threshold = t.value; f2.confirm = false; refreshFormSoft(); }
          else if (t.hasAttribute('data-e4-duration')) { f2.duration = t.value; f2.confirm = false; refreshFormSoft(); }
          else if (t.hasAttribute('data-e4-cooldown')) { f2.cooldown = t.value; f2.confirm = false; refreshFormSoft(); }
          else if (t.hasAttribute('data-e4-notif-title')) { f2.notif.title = t.value; f2.confirm = false; refreshFormSoft(); }
          else if (t.hasAttribute('data-e4-notif-subject')) { f2.notif.subject = t.value; f2.confirm = false; refreshFormSoft(); }
          else if (t.hasAttribute('data-e4-notif-body')) { f2.notif.body = t.value; f2.confirm = false; refreshFormSoft(); }
          else if (t.hasAttribute('data-e4-template')) { f2.template = t.value; f2.confirm = false; refreshFormSoft(); }
          else if (t.hasAttribute('data-e4-from')) { f2.from = t.value; f2.confirm = false; refreshFormSoft(); }
          else if (t.hasAttribute('data-e4-to')) { f2.to = t.value; f2.confirm = false; refreshFormSoft(); }
        });
        formHandle.el.addEventListener('change', function (e) {
          var t = e.target; if (!st.modal) return;
          if (t.hasAttribute('data-e4-domain')) { changeDomain(t.value); return; }
          if (t.hasAttribute('data-e4-metric')) { changeMetric(t.value); return; }
          if (t.hasAttribute('data-e4-place')) { setForm({ place: t.value }); refreshForm(); return; }
          if (t.hasAttribute('data-e4-operator')) { setForm({ operator: t.value }); refreshForm(); return; }
          if (t.hasAttribute('data-e4-interval')) { setForm({ interval: Number(t.value) }); refreshForm(); return; }
          if (t.hasAttribute('data-e4-severity')) { setForm({ severity: t.value }); refreshForm(); return; }
          if (t.hasAttribute('data-e4-confirm')) {
            var nf = Object.assign({}, st.modal.form, { confirm: !!t.checked });
            st.modal.form = nf;
            if (formHandle.setFooter) formHandle.setFooter(formFooterHtml());
            return;
          }
          if (t.hasAttribute('data-e4-channel')) {
            var ch = Object.assign({}, st.modal.form.channels);
            ch[t.getAttribute('data-e4-channel')] = !!t.checked;
            setForm({ channels: ch });
            refreshForm();
            return;
          }
          if (t.hasAttribute('data-e4f-all')) {
            setForm({ outlets: t.checked ? 'all' : [], place: '' });
            refreshForm();
            return;
          }
          if (t.hasAttribute('data-e4f-outlet')) { toggleOutletId(t.getAttribute('data-e4f-outlet')); return; }
        });
      }
      // Soft refresh for duration/time inputs: rerender body but keep focus on same field.
      function refreshFormSoft() {
        if (!formHandle || !st.modal) return;
        var active = document.activeElement;
        var key = null, caret = null;
        if (active && formHandle.el.contains(active)) {
          var attrs = ['data-e4-name', 'data-e4-threshold', 'data-e4-duration', 'data-e4-cooldown', 'data-e4-notif-title', 'data-e4-notif-subject', 'data-e4-notif-body', 'data-e4-template', 'data-e4-from', 'data-e4-to'];
          for (var i = 0; i < attrs.length; i++) if (active.hasAttribute(attrs[i])) { key = attrs[i]; break; }
          if (key) { try { caret = active.selectionStart; } catch (e) {} }
        }
        refreshForm();
        if (key) {
          var n = formHandle.el.querySelector('[' + key + ']');
          if (n) { n.focus(); if (caret != null) { try { n.setSelectionRange(caret, caret); } catch (e) {} } }
        }
      }
      function toggleEnabled(r) {
        var rules = allRules();
        window.EsthinkAlertRules = rules.map(function (x) { return x.id === r.id ? Object.assign({}, x, { enabled: !x.enabled }) : x; });
        try { AL.updateRule(r.id, { enabled: !r.enabled }); } catch (e) {}
        AL.logEsthinkAudit(user, r.enabled ? 'Alert rule disabled' : 'Alert rule enabled', r.id, 'Rule "' + r.name + '"');
        if (ui.toast) ui.toast('success', r.enabled ? 'Rule "' + r.name + '" dinonaktifkan' : 'Rule "' + r.name + '" diaktifkan');
        render();
      }
      function doDeleteRule(id) {
        var r = allRules().find(function (x) { return x.id === id; }) || null;
        window.EsthinkAlertRules = allRules().filter(function (x) { return x.id !== id; });
        if (r && !deletedRules().includes(r.name)) window.EsthinkAlertRulesDeleted = deletedRules().concat([r.name]);
        try { AL.removeRule(id); } catch (e) {}
        AL.logEsthinkAudit(user, 'Alert rule deleted', id, 'Rule "' + (r && r.name) + '" dihapus');
        if (ui.toast) ui.toast('success', 'Rule "' + (r && r.name) + '" dihapus');
        st.rpage = 1;
        render();
      }

      // ---------- test alert ----------
      function testPreview() {
        var f = st.modal.form;
        var c = formCtx();
        var outletObj = c.outletChoices.find(function (x) { return x.id === st.test.outlet; });
        var oName = outletObj ? outletObj.name : 'Outlet';
        var v = sampleVars(f, c.attrDef, oName, { test: true, plusOne: true });
        return {
          title: '[TEST] ' + M.renderTemplate(f.notif.title, v),
          subject: '[TEST] ' + (f.name || '…') + ' — uji kirim notifikasi',
          sender: me
        };
      }
      function testBodyHtml() {
        var pv = testPreview();
        var cand = st.testUsers.filter(function (n) {
          return !st.test.to.includes(n) && st.test.add && n.toLowerCase().includes(st.test.add.toLowerCase());
        }).slice(0, 6);
        var c = formCtx();
        return h`<div>
          ${ui.field({ label: 'Penerima · Tambahkan user', required: true, error: st.test.err, hint: 'Maks. 10 penerima. Boleh di luar cakupan outlet karena memakai nilai contoh.', span: 2, control: h`<div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">${st.test.to.map(function (n) { return h`<span class="badge badge-info" style="display:inline-flex;align-items:center;gap:4px">${n}<button type="button" aria-label="Hapus ${n}" class="btn-sm-ghost" style="padding:0;min-height:0" data-e4t="rm" data-n="${n}">${App.icon('X', 11)}</button></span>`; })}</div>
            <input class="input" data-e4t-add value="${st.test.add}" ${st.test.to.length >= 10 ? h`disabled` : ''} placeholder="Cari nama atau email…">
            ${cand.length > 0 ? h`<div style="border:1px solid var(--border-dim);border-radius:6px;margin-top:4px">${cand.map(function (n) { return h`<button type="button" class="btn-sm-ghost" style="display:block;width:100%;text-align:left" data-e4t="adduser" data-n="${n}">${n}</button>`; })}</div>` : ''}
          </div>` })}
          ${ui.field({ label: 'Channel', span: 2, control: h`<div style="display:flex;gap:18px">${['in_app', 'email'].map(function (k) { return h`<label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px;color:var(--text-200)"><input type="checkbox" class="input" data-e4t-channel="${k}" style="width:15px;height:15px;accent-color:var(--cyan)" ${st.test.channels[k] ? h`checked` : ''}>${k === 'in_app' ? 'In-app' : 'Email'}</label>`; })}</div>` })}
          ${ui.field({ label: 'Outlet contoh', span: 2, hint: 'Nilai contoh = threshold + 1 satuan', control: h`<select class="select" data-e4t-outlet>${c.outletChoices.map(function (o) { return h`<option value="${o.id}" ${st.test.outlet === o.id ? h`selected` : ''}>${o.name}</option>`; })}</select>` })}
          <div style="font-size:11.5px;border:1px dashed var(--border-base);border-radius:6px;padding:8px 10px;background:var(--bg-overlay)">
            <div><b>${pv.title}</b></div>
            <div style="color:var(--text-300)">Email: ${pv.subject}</div>
            <div style="color:var(--text-300);margin-top:2px">Ini uji kirim dari ${pv.sender}. Bukan alert sungguhan.</div>
          </div>
        </div>`;
      }
      function openTestAlert() {
        var c = formCtx();
        st.test = {
          to: [me], add: '', channels: Object.assign({}, st.modal.form.channels),
          outlet: (c.outletChoices[0] || {}).id, err: ''
        };
        st.testUsers = [];
        var handle = track(ui.modal.open({
          title: 'Kirim Test Alert',
          sub: 'Tidak muncul di Inbox, tidak membuat tiket, tidak dihitung cooldown maupun banjir',
          width: 480, body: testBodyHtml(),
          footer: h`<button type="button" class="btn-sm-outline" data-va3-action="cancel">Batal</button><button type="button" class="btn-sm" data-va3-action="send">${App.icon('Send', 12)} Kirim</button>`,
          onAction: function (act) {
            if (act === 'cancel') { closeHandle(handle); if (testHandle === handle) testHandle = null; st.test = null; return; }
            if (act !== 'send') return;
            if (!st.test.to.length) { st.test.err = 'Tambahkan minimal satu penerima'; handle.setBody(testBodyHtml()); return; }
            var key = (st.modal.id || 'baru') + ':' + me;
            var now = Date.now();
            var recent = (testLog.get(key) || []).filter(function (t) { return now - t < 3600000; });
            if (recent.length >= TEST_LIMIT) {
              var jam = new Date(recent[0] + 3600000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
              st.test.err = 'Batas uji kirim tercapai. Coba lagi pukul ' + jam + '.';
              handle.setBody(testBodyHtml());
              return;
            }
            testLog.set(key, recent.concat([now]));
            var ch = Object.keys(st.test.channels).filter(function (k) { return st.test.channels[k]; }).map(function (k) { return k === 'in_app' ? 'In-app' : 'Email'; });
            AL.logEsthinkAudit(user, 'Test alert sent', st.modal.id || st.modal.form.name, 'Penerima: ' + st.test.to.join(', ') + ' · ' + ch.join(', '));
            if (ui.toast) ui.toast('success', 'Test alert dikirim ke ' + st.test.to.length + ' penerima');
            closeHandle(handle);
            if (testHandle === handle) testHandle = null;
            st.test = null;
          },
          onClose: function () { if (testHandle === handle) testHandle = null; }
        }));
        testHandle = handle;
        handle.el.addEventListener('click', function (e) {
          var b = e.target.closest ? e.target.closest('[data-e4t]') : null;
          if (!b || !st.test) return;
          var act = b.getAttribute('data-e4t');
          var n = b.getAttribute('data-n');
          if (act === 'rm') { st.test.to = st.test.to.filter(function (x) { return x !== n; }); st.test.err = ''; }
          else if (act === 'adduser') { st.test.to = st.test.to.concat([n]); st.test.add = ''; st.test.err = ''; }
          else return;
          handle.setBody(testBodyHtml());
        });
        handle.el.addEventListener('input', function (e) {
          var t = e.target;
          if (t.hasAttribute && t.hasAttribute('data-e4t-add')) {
            st.test.add = t.value;
            handle.setBody(testBodyHtml());
            var ni = handle.el.querySelector('[data-e4t-add]');
            if (ni) { ni.focus(); try { ni.setSelectionRange(ni.value.length, ni.value.length); } catch (err) {} }
          }
        });
        handle.el.addEventListener('change', function (e) {
          var t = e.target; if (!st.test) return;
          if (t.hasAttribute && t.hasAttribute('data-e4t-channel')) {
            st.test.channels[t.getAttribute('data-e4t-channel')] = !!t.checked;
          } else if (t.hasAttribute && t.hasAttribute('data-e4t-outlet')) {
            st.test.outlet = t.value;
            handle.setBody(testBodyHtml());
          }
        });
        if (tenantId && API.Users && API.Users.list) {
          API.Users.list(tenantId).then(function (d) {
            if (disposed || !st.test) return;
            st.testUsers = (d || []).filter(function (u) { return u.status !== 'inactive'; }).map(function (u) { return u.name || u.email; }).filter(Boolean);
            if (testHandle === handle) handle.setBody(testBodyHtml());
          }).catch(function () {});
        }
      }

      // ---------- page events ----------
      function onClick(e) {
        var pageTab = e.target.closest ? e.target.closest('[data-va3-page-tab]') : null;
        if (pageTab) {
          var tid = pageTab.getAttribute('data-va3-page-tab');
          if (tabDefs.some(function (t) { return t.id === tid; })) { st.tab = tid; render(); }
          return;
        }
        var sevBtn = e.target.closest ? e.target.closest('[data-va3-tab]') : null;
        if (sevBtn && st.tab === 'inbox') {
          st.sevTab = sevBtn.getAttribute('data-va3-tab');
          st.card = null; st.page = 1;
          render();
          return;
        }
        var a = e.target.closest ? e.target.closest('[data-action]') : null;
        if (!a) return;
        var act = a.getAttribute('data-action');
        if (act === 'alert-card') clickCard(a.getAttribute('data-id'));
        else if (act === 'alert-reset') resetInbox();
        else if (act === 'alert-shownew') {
          allAlerts().forEach(function (x) { st.seenIds[x.id] = true; });
          render();
        }
        else if (act === 'alert-goto-rules') { st.tab = 'rules'; render(); }
        else if (act === 'alert-clear-dash') { ctx.navigate('esthink-alerts'); }
        else if (act === 'dr-open') { ctx.navigate('esthink-bi-dash', { open: a.getAttribute('data-dashboard') }); }
        else if (act === 'dr-del') {
          var drDash = a.getAttribute('data-dashboard'), drWidget = a.getAttribute('data-widget');
          var drRules = [];
          try { drRules = AL.dashboardRules ? AL.dashboardRules() : []; } catch (e) { drRules = []; }
          var drRule = drRules.find(function (x) { return String(x.dashboardId) === String(drDash) && String(x.widgetId) === String(drWidget); });
          var drName = drRule ? (drRule.dashboardName || drRule.id) : drDash;
          ui.confirm({
            title: 'Hapus aturan dashboard ?', danger: true, confirmLabel: 'Hapus',
            body: h`<span>Aturan alert dari dashboard <b>${drName}</b> akan dihapus dan tidak lagi memicu alert baru. <b>Alert yang sudah tercatat sebelumnya tidak terpengaruh.</b></span>`
          }).then(function (ok) {
            if (!ok || disposed) return;
            st.actionErr = '';
            try {
              AL.removeDashboardRule(drDash, drWidget);
              if (ui.toast) ui.toast('success', 'Aturan dashboard dihapus');
            } catch (e) {
              st.actionErr = e && e.message ? e.message : 'Gagal menghapus aturan dashboard.';
              if (ui.toast) ui.toast('error', st.actionErr);
            }
            render();
          });
        }
        else if (act === 'alert-prev') { st.page = Math.max(1, st.page - 1); render(); }
        else if (act === 'alert-next') { st.page = st.page + 1; render(); }
        else if (act === 'alert-page') { st.page = Number(a.getAttribute('data-n')); render(); }
        else if (act === 'alert-ticket') {
          e.stopPropagation();
          ctx.navigate('ticket-all', { ticketCode: a.getAttribute('data-code') });
        }
        else if (act === 'alert-ack') {
          e.stopPropagation();
          var aa = findLiveAlert(a.getAttribute('data-id'));
          if (aa) acknowledge(aa);
        }
        else if (act === 'alert-resolve-open') {
          e.stopPropagation();
          st.note = ''; st.resolveFor = a.getAttribute('data-id');
          openResolve();
        }
        else if (act === 'alert-open') {
          var id = a.getAttribute('data-id');
          var al = findLiveAlert(id);
          if (al) { st.selId = id; openDetail(al); }
        }
        else if (act === 'e4r-create') openRuleModal('create', null);
        else if (act === 'e4r-reset') { st.rq = ''; st.rpage = 1; render(); }
        else if (act === 'e4r-prev') { st.rpage = Math.max(1, st.rpage - 1); render(); }
        else if (act === 'e4r-next') { st.rpage = st.rpage + 1; render(); }
        else if (act === 'e4r-page') { st.rpage = Number(a.getAttribute('data-n')); render(); }
        else if (act === 'e4r-open') {
          var r = allRules().find(function (x) { return x.id === a.getAttribute('data-id'); });
          if (r) openRuleModal(canManage ? 'edit' : 'view', r);
        }
        else if (act === 'e4r-del') {
          var rid = a.getAttribute('data-id');
          ui.confirm({
            title: 'Hapus Alert rule ?', danger: true, confirmLabel: 'Hapus',
            body: h`<span>Rule akan dihapus dan tidak lagi memicu alert baru. <b>Alert yang sudah tercatat sebelumnya tidak terpengaruh.</b> Apakah Anda yakin ingin menghapus ?</span>`
          }).then(function (ok) { if (ok && !disposed) doDeleteRule(rid); });
        }
      }
      function onKey(e) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute) {
          var act = e.target.getAttribute('data-action');
          if (act === 'alert-card') { e.preventDefault(); clickCard(e.target.getAttribute('data-id')); }
          else if (act === 'alert-open' && e.target.tagName === 'TR') { e.preventDefault(); var al = findLiveAlert(e.target.getAttribute('data-id')); if (al) { st.selId = al.id; openDetail(al); } }
        }
      }
      function onInput(e) {
        var t = e.target;
        if (t.hasAttribute && t.hasAttribute('data-e4-search')) { st.q = t.value; st.page = 1; st.card = null; render(); }
        else if (t.hasAttribute && t.hasAttribute('data-e4r-search')) { st.rq = t.value; st.rpage = 1; render(); }
      }
      function onChange(e) {
        var t = e.target;
        if (t.hasAttribute && t.hasAttribute('data-e4-status')) {
          st.status = t.value; st.card = null; st.page = 1; render();
        } else if (t.id && t.id.indexOf('alert-rule-enabled-') === 0 && st.tab === 'rules') {
          var id = t.id.slice('alert-rule-enabled-'.length);
          var r = allRules().find(function (x) { return x.id === id; });
          if (r && canManage) toggleEnabled(r);
        }
      }
      function onOutlet(e) {
        var wrap = e.target.closest ? e.target.closest('[data-va3-outlet]') : null;
        if (wrap && e.detail && e.detail.value != null && st.tab === 'inbox') {
          st.outlet = e.detail.value; st.page = 1; render();
        }
      }
      el.addEventListener('click', onClick);
      el.addEventListener('keydown', onKey);
      el.addEventListener('input', onInput);
      el.addEventListener('change', onChange);
      el.addEventListener('va3:outlet-change', onOutlet);

      render();
      mockTimer = later(function () {
        st.mock = 'ready';
        render();
        maybeAutoCreate();
        // Deep link: buka modal detail alert yang diminta (navParams.alertId).
        var aid = (ctx.params && ctx.params.alertId) || (ctx.query && ctx.query.alertId) || null;
        if (aid && st.tab === 'inbox') {
          var found = findLiveAlert(aid);
          if (found) { st.selId = aid; openDetail(found); }
          else if (ui.toast) ui.toast('error', 'Alert tidak ditemukan atau di luar akses Anda');
        }
      }, 650);
      loadTickets().then(function () { if (!disposed) { maybeAutoCreate(); render(); } });
      ticketTimer = setInterval(function () {
        loadTickets().then(function () { if (!disposed) render(); });
      }, 30000);

      return function () {
        disposed = true;
        timers.forEach(clearTimeout);
        if (ticketTimer) clearInterval(ticketTimer);
        handles.slice().forEach(function (hh) { try { hh.close(); } catch (e) {} });
        handles = [];
        detailHandle = null; resolveHandle = null; formHandle = null; testHandle = null;
        el.removeEventListener('click', onClick);
        el.removeEventListener('keydown', onKey);
        el.removeEventListener('input', onInput);
        el.removeEventListener('change', onChange);
        el.removeEventListener('va3:outlet-change', onOutlet);
      };
    })();
  }

  App.page('esthink-alerts', renderPage);
})();
