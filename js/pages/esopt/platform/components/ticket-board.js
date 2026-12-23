// Ticket board — shared logic for the five Ticketing views. Port of the Ticketing
// screen in HEAD:src/screens/Ticketing.jsx to native HTML + Basecoat + plain JS.
// Libs: lib/api.js (Tickets, Sites, Users, timeline, nextCode), lib/ticketing.js,
// lib/format.js (fmtHM), lib/esthinkAlerts.js (findAlert, logEsthinkAudit).
// Exposes window.TicketBoard.mount(el, ctx, view).
(function () {
  'use strict';
  var h = App.h;
  var icon = App.icon;

  var MODULES = ['IT', 'Fleet', 'ESTHINK', 'Building'];
  var WO_TYPES = ['Corrective', 'Preventive', 'Inspection', 'Calibration'];
  var WO_TYPE_LABEL = { Corrective: 'Korektif', Preventive: 'Preventif', Inspection: 'Inspeksi', Calibration: 'Kalibrasi' };
  var STAGES = ['New', 'Acknowledged', 'In Progress', 'Pending Approval', 'Closed'];
  var STAGE_LABEL = {
    'New': 'Baru', 'Acknowledged': 'Diterima', 'In Progress': 'Dikerjakan',
    'Pending Approval': 'Menunggu Approval', 'Closed': 'Selesai',
  };
  var PRIORITY_MAP = {
    P0: { color: 'var(--down)', bg: 'var(--down-dim)', label: 'P0' },
    P1: { color: 'var(--warn)', bg: 'var(--warn-dim)', label: 'P1' },
    P2: { color: 'var(--cyan)', bg: 'var(--cyan-dim)', label: 'P2' },
    P3: { color: 'var(--text-300)', bg: 'var(--bg-overlay)', label: 'P3' },
  };
  var STATUS_MAP = {
    'New': { badge: 'badge-warn' },
    'Acknowledged': { badge: 'badge-warn' },
    'In Progress': { badge: 'badge-cyan' },
    'Pending Approval': { badge: 'badge-info' },
    'Resolved': { badge: 'badge-up' },
    'Closed': { badge: '' },
  };
  var VIEW_LABELS = {
    all: 'Semua Tiket', progress: 'Sedang Dikerjakan', mine: 'Tugas Saya',
    reported: 'Laporan Saya', group: 'Antrian Group',
  };
  var VIEW_SUBS = {
    all: 'Seluruh tiket tenant',
    progress: 'Tiket yang sedang berjalan',
    mine: 'Ditugaskan ke saya',
    reported: 'Tiket yang saya laporkan — termasuk yang ditangani tim lain',
    group: 'Tiket yang ditugaskan ke grup dan belum diambil siapa pun',
  };
  function normStatus(s) {
    return ({ Open: 'Acknowledged', Progress: 'In Progress', Investigating: 'In Progress', Resolved: 'Pending Approval' })[s] || s;
  }
  function fromPmSchedule(t) { return String(t && t.source || '').indexOf('maintenance') === 0 && !!t.source_ref; }
  function alertCodeOf(t) {
    var code = fromPmSchedule(t) ? null : (t && t.source_ref);
    if (code) return code;
    var m = /^\[ALERT (.+?)\]/.exec((t && t.title) || '');
    return m ? m[1] : null;
  }
  function isAutoAlertTicket(t) { return /sistem|system/i.test((t && t.created_by) || ''); }
  function sourceLabel(t) {
    if (fromPmSchedule(t)) return String(t.source_ref).indexOf('MW:') === 0 ? 'Maintenance Window · ' + String(t.source_ref).slice(3) : 'Jadwal PM · ' + String(t.source_ref).split('@')[0];
    var code = alertCodeOf(t);
    if ((t && t.source === 'alert') || code) return isAutoAlertTicket(t) ? 'Alert Kritis · ' + code : t.module === 'ESTHINK' ? 'Alert · ' + code : 'Alert · ' + code + ' (eskalasi)';
    if (t.source === 'maintenance-plan') return 'Maintenance Plan';
    if (t.source === 'maintenance') return 'Maintenance';
    return 'Manual';
  }
  function escAttr(v) { return String(v == null ? '' : v); }

  function mount(el, ctx, view) {
    var navParams = ctx.params || {};
    var auth = (ctx.state && ctx.state.auth) || {};
    var tenantId = ctx.tenantId || null;
    var isSupervisor = auth.role === 'super_admin' || (ctx.state && ctx.state.isAdmin);
    var myUser = auth.name || 'Pengguna';
    var myGroup = auth.group || null;
    var ACTOR = myUser;
    var createMode = view === 'group' ? 'group' : 'user';

    var API = null, TKT = null, FMT = null, EST = null, AM = null, DATA = null;
    var fmtHM = function () { return ''; };

    var st = {
      tickets: null, err: null, busy: false,
      sel: null, timeline: [],
      search: '', statusFilter: 'all', priorityFilter: 'all',
      moduleFilter: (navParams.module || 'all'),
      showCreate: false, fromAlert: null,
      form: { title: '', priority: 'P2', wo_type: 'Corrective', module: 'IT', asset: '', site: '', team: '', assignee: '— Unassigned —', desc: '', scheduled_date: '' },
      submitted: false, triedSubmit: false,
      reassignOpen: false, reassignTo: '',
      editOpen: false, editForm: null, editInit: null, editErr: '',
      page: 1, perPage: 10,
      comment: '',
      teamOptions: [], dbSites: [], dbAssignees: [],
      deviceAlerts: null, deviceRules: [], deviceAssets: [],
      disposed: false,
      autoOpened: false,
      submitTimer: null,
    };
    var myScope = null;
    var detailHandle = null;
    var createHandle = null;
    var editHandle = null;
    var reassignHandle = null;

    function titleValid() { var f = st.form; return f.title.trim().length >= 5 && f.title.trim().length <= 120; }
    function siteOptions() {
      var s = st.dbSites.slice();
      (st.tickets || []).forEach(function (t) { if (t.site) s.push(t.site); });
      if (st.form.site) s.push(st.form.site);
      return Array.from(new Set(s.filter(Boolean))).sort();
    }
    function assigneeOptions() {
      var s = st.dbAssignees.slice();
      (st.tickets || []).forEach(function (t) { if (t.assignee) s.push(t.assignee); });
      return ['— Unassigned —'].concat(Array.from(new Set(s.filter(Boolean))).sort(function (a, b) { return a.localeCompare(b, 'id'); }));
    }
    function esthinkAlertOf(t) {
      if (!t || t.module !== 'ESTHINK' || !EST || typeof EST.findAlert !== 'function') return null;
      return EST.findAlert(alertCodeOf(t));
    }
    function fromDB(t) {
      var row = Object.assign({}, t);
      row._uuid = t.id;
      row.id = t.code;
      row.status = normStatus(t.status);
      row.wo_type = t.wo_type || 'Corrective';
      row.created = fmtHM(t.created_at);
      row.sladue = fmtHM(t.sla_due);
      row.slabreach = t.sla_breach;
      row.desc = t.description;
      row.timeline = [];
      return row;
    }
    function mapEv(ev) { return { ts: fmtHM(ev.ts), actor: ev.actor, action: ev.action, type: ev.type, img: ev.img }; }
    function evidence() { return st.timeline.filter(function (ev) { return ev.type === 'evidence'; }); }
    function hasEvidence() { return evidence().length > 0; }

    function stepper(status) {
      var cur = STAGES.indexOf(status);
      if (cur < 0) cur = 0;
      return h`<div style="display:flex;align-items:center;gap:0">${STAGES.map(function (s, i) {
        var done = i < cur, active = i === cur;
        var color = done ? 'var(--up)' : active ? 'var(--cyan)' : 'var(--text-300)';
        return h`<div style="display:flex;align-items:center;flex:${i < STAGES.length - 1 ? '1' : '0 0 auto'}"><div style="display:flex;flex-direction:column;align-items:center;gap:4"><div style="width:20px;height:20px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:${done ? 'var(--up)' : active ? 'var(--cyan)' : 'var(--bg-overlay)'};border:2px solid ${done ? 'var(--up)' : active ? 'var(--cyan)' : 'var(--border-base)'};color:#fff;font-size:10px;font-weight:700">${done ? icon('Check', 11) : i + 1}</div><span style="font-size:9px;color:${color};font-weight:${active ? '700' : '500'};white-space:nowrap">${STAGE_LABEL[s]}</span></div>${i < STAGES.length - 1 ? h`<div style="flex:1;height:2px;margin:0 4px;margin-bottom:16px;background:${i < cur ? 'var(--up)' : 'var(--border-base)'}"></div>` : ''}</div>`;
      })}</div>`;
    }

    function fieldHtml(label, required, control, extra) {
      return h`<div style="margin-bottom:14px"><label style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">${label}${required ? h`<span style="color:var(--down);margin-left:2px">*</span>` : ''}</label>${control}${extra || ''}</div>`;
    }

    function filteredList() {
      var list = (st.tickets || []).slice().filter(function (t) {
        if (view === 'progress') return t.status === 'Acknowledged' || t.status === 'In Progress';
        if (view === 'mine') return t.assignee === myUser;
        if (view === 'reported') return t.created_by === myUser;
        if (view === 'group') {
          var inScope = !!t.team && (myScope === null || myScope.indexOf(t.team) !== -1);
          return TKT.isUnclaimed(t) && inScope && t.status !== 'Closed';
        }
        return true;
      }).filter(function (t) {
        if (st.statusFilter !== 'all' && t.status !== st.statusFilter) return false;
        if (st.priorityFilter !== 'all' && t.priority !== st.priorityFilter) return false;
        if (st.moduleFilter !== 'all' && t.module !== st.moduleFilter) return false;
        if (st.search && t.title.toLowerCase().indexOf(st.search.toLowerCase()) === -1 && t.id.toLowerCase().indexOf(st.search.toLowerCase()) === -1) return false;
        return true;
      });
      list.sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });
      return list;
    }

    function render() {
      if (st.disposed) return;
      var active = document.activeElement;
      var caretKey = null, caretPos = null;
      if (active && el.contains(active) && active.getAttribute) {
        caretKey = active.getAttribute('data-ticket-field');
        if (caretKey) { try { caretPos = active.selectionStart; } catch (e) {} }
      }
      var filtered = filteredList();
      var totalPages = Math.max(1, Math.ceil(filtered.length / st.perPage));
      var pageSafe = Math.min(st.page, totalPages);
      var paged = filtered.slice((pageSafe - 1) * st.perPage, pageSafe * st.perPage);
      var all = st.tickets || [];
      var openCount = all.filter(function (t) { return t.status !== 'Closed'; }).length;
      var critCount = all.filter(function (t) { return t.priority === 'P0' && t.status !== 'Closed'; }).length;
      var approvalCount = all.filter(function (t) { return t.status === 'Pending Approval'; }).length;
      var closedCount = all.filter(function (t) { return t.status === 'Closed'; }).length;
      var kpis = [
        { label: 'Tiket Terbuka', val: openCount, color: 'var(--text-100)' },
        { label: 'P0 Aktif', val: critCount, color: 'var(--down)' },
        { label: 'Menunggu Approval', val: approvalCount, color: 'var(--cyan)' },
        { label: 'Selesai', val: closedCount, color: 'var(--up)' },
      ];
      var filtersDisabled = st.statusFilter === 'all' && st.priorityFilter === 'all' && st.moduleFilter === 'all' && !st.search;
      var selectStyle = "background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:5px 10px;font-size:12px;color:var(--text-200);outline:none;cursor:pointer;width:auto";

      el.innerHTML = String(h`<div>
        <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
          <div>
            <h1 class="page-title">Ticketing</h1>
            <div class="page-sub">${VIEW_LABELS[view]} · ${VIEW_SUBS[view] || 'Insiden & maintenance dari dibuat sampai selesai'}${view === 'group' && myGroup ? h` · grup <b style="color:var(--text-200)">${myGroup}</b>${myScope && myScope.length > 1 ? ' + ' + (myScope.length - 1) + ' sub-grup' : ''}` : ''}${view === 'group' && !myGroup ? h` · <b style="color:var(--text-200)">semua tim</b> (akun tanpa grup)` : ''}</div>
          </div>
          <button class="btn-sm-primary" data-action="ticket-open-create" style="display:flex;align-items:center;gap:6px">${icon('Plus', 13)} Buat Tiket</button>
        </div>

        ${st.err && st.tickets !== null ? h`<div style="display:flex;align-items:flex-start;gap:9px;padding:9px 13px;background:var(--down-dim);border:1px solid rgba(220,38,38,.22);border-radius:var(--radius);font-size:12px;color:var(--text-200);line-height:1.5;margin-bottom:14px">${icon('AlertTriangle', 14, { style: 'color:var(--down);flex-shrink:0;margin-top:1px' })}<section><div>Gagal memuat: ${st.err}</div></section></div>` : ''}

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
          ${kpis.map(function (k) { return h`<div class="card p-[15px] gap-0" style="padding:12px 16px"><div style="font-size:10.5px;color:var(--text-300);margin-bottom:4px;text-transform:uppercase;letter-spacing:.04em">${k.label}</div><div style="font-size:22px;font-weight:700;color:${k.color};font-family:var(--font-mono)">${k.val}</div></div>`; })}
        </div>

        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
          <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <span style="display:inline-flex;color:var(--text-300)">${icon('Filter', 12)}</span>
            <input class="input" aria-label="Cari tiket" placeholder="Cari tiket atau ID..." data-ticket-field="search" value="${escAttr(st.search)}" style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:5px 10px;font-size:12px;color:var(--text-100);outline:none;width:200px">
            <select class="select w-full" aria-label="Filter status" data-ticket-field="statusFilter" style="${selectStyle}">
              <option value="all"${st.statusFilter === 'all' ? ' selected' : ''}>Semua Status</option>
              ${STAGES.map(function (s) { return h`<option value="${s}"${st.statusFilter === s ? ' selected' : ''}>${STAGE_LABEL[s]}</option>`; })}
            </select>
            <select class="select w-full" aria-label="Filter prioritas" data-ticket-field="priorityFilter" style="${selectStyle}">
              <option value="all"${st.priorityFilter === 'all' ? ' selected' : ''}>Semua Prioritas</option>
              ${['P0', 'P1', 'P2', 'P3'].map(function (p) { return h`<option value="${p}"${st.priorityFilter === p ? ' selected' : ''}>${p}</option>`; })}
            </select>
            <select class="select w-full" aria-label="Filter modul" data-ticket-field="moduleFilter" style="${selectStyle}">
              <option value="all"${st.moduleFilter === 'all' ? ' selected' : ''}>Semua Modul</option>
              ${MODULES.map(function (m) { return h`<option value="${m}"${st.moduleFilter === m ? ' selected' : ''}>${m}</option>`; })}
            </select>
            <button class="btn-sm-ghost" data-action="ticket-reset-filters" ${filtersDisabled ? 'disabled' : ''} style="display:flex;align-items:center;gap:5px;font-size:11.5px">${icon('RotateCcw', 12)} Reset</button>
            <span style="margin-left:auto;display:flex;align-items:center;gap:8px;font-size:11px;color:var(--text-300)">
              <span>${filtered.length} tiket</span>
              <label style="display:flex;align-items:center;gap:5px">Baris
                <select class="select w-full" aria-label="Baris per halaman" data-ticket-field="perPage" style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:3px 6px;font-size:11px;color:var(--text-200);outline:none;cursor:pointer">
                  ${[10, 25, 50].map(function (n) { return h`<option value="${n}"${st.perPage === n ? ' selected' : ''}>${n}</option>`; })}
                </select>
              </label>
            </span>
          </div>

          <div class="table-container"><table class="table dtable">
            <thead><tr><th>ID</th><th>Judul</th><th>Jenis</th><th>Sumber</th><th>Prioritas</th><th>Status</th><th>Assignee</th><th>Site/Lokasi</th>${view === 'group' ? '<th>Dibuat</th>' : ''}<th>SLA Due</th>${view === 'group' ? '<th>Aksi</th>' : ''}</tr></thead>
            <tbody>
              ${st.tickets === null ? h`<tr><td colspan="${view === 'group' ? 11 : 9}" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>` : ''}
              ${st.tickets !== null ? paged.map(function (t) { return ticketRow(t); }) : ''}
              ${st.tickets !== null && filtered.length === 0 ? h`<tr><td colspan="${view === 'group' ? 11 : 9}" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${view === 'group' ? 'Antrian group kosong — semua tiket sudah ditugaskan.' : 'Tidak ada tiket ditemukan'}</td></tr>` : ''}
            </tbody>
          </table></div>

          ${st.tickets !== null && filtered.length > 0 ? h`<div style="padding:9px 16px;border-top:1px solid var(--border-dim);display:flex;align-items:center;gap:10px;font-size:11.5px;color:var(--text-300)"><span>Menampilkan ${(pageSafe - 1) * st.perPage + 1}–${Math.min(pageSafe * st.perPage, filtered.length)} dari ${filtered.length} tiket · ${st.perPage} baris per halaman</span><span style="margin-left:auto;display:flex;align-items:center;gap:6px"><button class="btn-sm-ghost" data-action="ticket-page-prev" ${pageSafe <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya" style="padding:3px 8px">‹</button><span style="font-family:var(--font-mono)">${pageSafe} / ${totalPages}</span><button class="btn-sm-ghost" data-action="ticket-page-next" ${pageSafe >= totalPages ? 'disabled' : ''} aria-label="Halaman berikutnya" style="padding:3px 8px">›</button></span></div>` : ''}
        </div>
      </div>`);

      if (caretKey) {
        var next = el.querySelector('[data-ticket-field="' + caretKey + '"]');
        if (next) { next.focus(); if (caretPos != null && next.setSelectionRange) { try { next.setSelectionRange(caretPos, caretPos); } catch (e) {} } }
      }
    }

    function ticketRow(t) {
      var o = TKT.ownerOf(t);
      var pm = PRIORITY_MAP[t.priority] || PRIORITY_MAP.P3;
      var est = esthinkAlertOf(t);
      var srcHtml = est ? h`<button data-action="ticket-open-alert-source" data-ticket-code="${escAttr(t.id)}" style="background:none;border:none;padding:0;cursor:pointer;font-size:11px;text-align:left;color:var(--cyan);text-decoration:underline">${sourceLabel(t)}</button>` : sourceLabel(t);
      var open = t.status !== 'Closed';
      var late = open && (t.slabreach || TKT.waitingIsStale(t.created_at, t.priority));
      var groupExtra = '';
      if (view === 'group') {
        groupExtra = h`<td style="font-size:11px;font-family:var(--font-mono);color:var(--text-300)">${t.created}<div style="font-size:10px">${TKT.waitingLabel(t.created_at)} lalu</div></td>`;
      }
      var aksiExtra = '';
      if (view === 'group') {
        aksiExtra = h`<td><button class="btn-sm-ghost" data-action="ticket-open-row" data-ticket-code="${escAttr(t.id)}" aria-label="Buka detail ${escAttr(t.id)}" title="Buka detail & tugaskan" style="padding:3px 8px">${icon('Pencil', 12)}</button></td>`;
      }
      var selected = st.sel && st.sel._uuid === t._uuid;
      return h`<tr data-action="ticket-open-row" data-ticket-code="${escAttr(t.id)}" tabindex="0" aria-label="Buka tiket ${escAttr(t.id)}" style="cursor:pointer;background:${selected ? 'var(--bg-overlay)' : ''}">
        <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${t.id}</td>
        <td style="max-width:260px"><div style="font-size:12.5px;font-weight:500;color:var(--text-100);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${t.title}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:1px">${t.module}${t.asset ? ' · ' + t.asset : ''}${t.source === 'maintenance-plan' ? ' · dari Maintenance Plan' : ''}</div></td>
        <td><span class="badge" style="background:var(--bg-overlay);color:var(--text-200);font-size:10px">${WO_TYPE_LABEL[t.wo_type] || t.wo_type}</span></td>
        <td style="font-size:11px;color:var(--text-200);max-width:150px">${srcHtml}</td>
        <td><span style="padding:2px 7px;border-radius:3px;font-size:10.5px;font-weight:700;background:${pm.bg};color:${pm.color};font-family:var(--font-mono)">${t.priority}</span></td>
        <td><span class="badge ${((STATUS_MAP[t.status] || {}).badge || '')}">${STAGE_LABEL[t.status] || t.status}</span></td>
        <td style="font-size:11.5px;color:var(--text-200)">${!o ? h`<span style="color:var(--text-300);font-style:italic">Belum ditugaskan</span>` : o.kind === 'group' ? h`<span style="display:inline-flex;align-items:center;gap:5px">${icon('Users', 11, { style: 'color:var(--cyan)' })}${o.name}</span>` : o.name}</td>
        <td style="font-size:11.5px;color:var(--text-300)">${t.site || ''}</td>
        ${groupExtra}
        <td><span style="font-family:var(--font-mono);font-size:11px;color:${late ? 'var(--down)' : 'var(--text-300)'}">${t.sladue ? t.sladue + ' WIB' : '—'}</span>${late && t.sladue ? h`<span class="badge badge-critical" style="margin-left:4px;font-size:9px">BREACH</span>` : ''}${open && !t.sladue ? h`<span class="badge badge-warn" style="margin-left:4px;font-size:9px" title="Target SLA belum diterapkan pada tiket ini">SLA N/A</span>` : ''}</td>
        ${aksiExtra}
      </tr>`;
    }

    function restrictedOutlets() {
      return auth && Array.isArray(auth.outlets) && auth.outlets.length ? auth.outlets.map(String) : null;
    }
    function allowedOutletNames() {
      var ids = restrictedOutlets();
      if (!ids || !DATA) return null;
      var names = [];
      (DATA.OUTLETS || []).forEach(function (o) {
        if (!o) return;
        if (ids.indexOf(String(o.id)) >= 0 || ids.indexOf(String(o.name)) >= 0) names.push(String(o.name).toLowerCase());
      });
      ids.forEach(function (x) { if (names.indexOf(String(x).toLowerCase()) < 0) names.push(String(x).toLowerCase()); });
      return names;
    }
    function ticketAllowedByOutlet(t) {
      var ids = restrictedOutlets();
      if (!ids || !t) return true;
      var names = allowedOutletNames() || [];
      if (t.site && (ids.indexOf(String(t.site)) >= 0 || names.indexOf(String(t.site).toLowerCase()) >= 0)) return true;
      var code = alertCodeOf(t);
      var al = code && EST && typeof EST.findAlert === 'function' ? EST.findAlert(code) : null;
      if (al) {
        if (al.outletId != null && ids.indexOf(String(al.outletId)) >= 0) return true;
        if (al.outlet && names.indexOf(String(al.outlet).toLowerCase()) >= 0) return true;
      }
      return false;
    }
    function deviceAlertToFromAlert(da) {
      var ar = (st.deviceRules || []).find(function (r) { return r && (r.code === da.rule_code || r.id === da.rule_code); });
      var md = null;
      try { md = AM && AM.metricDef ? AM.metricDef(da.metric) : null; } catch (e) { md = null; }
      var asset = da.asset_code ? (st.deviceAssets || []).find(function (x) { return x && (x.code === da.asset_code || x.id === da.asset_code); }) : null;
      return {
        module: 'IT', code: da.code, sev: da.severity, device: da.device, vendor: da.vendor, site: da.site,
        asset: da.asset_code || da.device, assetType: asset ? asset.type : null,
        metricLabel: md ? (md.label + (da.metric_row ? ' · ' + da.metric_row : '')) : da.metric, metric: da.metric, value: da.value, threshold: da.threshold,
        rule: da.rule_code ? (da.rule_code + (ar && ar.name ? ' · ' + ar.name : '')) : '—',
        started: da.started_at
      };
    }
    function load() {
      if (!tenantId || !API) return;
      try { if (EST && EST.syncDashboardTickets) EST.syncDashboardTickets(); } catch (e) {}
      API.Tickets.list(tenantId).then(function (d) {
        if (st.disposed) return;
        st.tickets = (d || []).map(fromDB).filter(function (t) {
          var access = !EST || typeof EST.ticketVisible !== 'function' || EST.ticketVisible(t);
          return access && ticketAllowedByOutlet(t);
        });
        st.err = null;
        try { window.dispatchEvent(new Event('atlasone:tickets-changed')); } catch (e) {}
        render();
        handleNavParams();
      }).catch(function (e) {
        if (st.disposed) return;
        st.err = e && e.message ? e.message : String(e);
        if (st.tickets === null) render();
      });
      Promise.all([
        API.DeviceAlerts.list(tenantId).catch(function () { return []; }),
        API.AlertRules.list(tenantId).catch(function () { return []; }),
        API.Assets.list(tenantId).catch(function () { return []; })
      ]).then(function (r) {
        if (st.disposed) return;
        st.deviceAlerts = r[0] || [];
        st.deviceRules = r[1] || [];
        st.deviceAssets = r[2] || [];
        handleNavParams();
      });
      API.Sites.list(tenantId).then(function (d) {
        if (st.disposed) return;
        st.dbSites = (d || []).map(function (s) { return s.name; }).filter(Boolean);
        refreshCreateOption('site');
      }).catch(function () {});
      API.Users.list(tenantId).then(function (d) {
        if (st.disposed) return;
        st.dbAssignees = (d || []).map(function (u) { return u.name; }).filter(Boolean);
        refreshCreateOption('assignee');
      }).catch(function () {});
    }
    function refreshCreateOption(which) {
      if (!createHandle || !createHandle.el) return;
      var sel = createHandle.el.querySelector('[data-ticket-create-field="' + which + '"]');
      if (!sel) return;
      if (which === 'assignee') {
        sel.innerHTML = String(h`${assigneeOptions().map(function (a) { return h`<option value="${a}"${st.form.assignee === a ? ' selected' : ''}>${a}</option>`; })}`);
      } else if (which === 'site') {
        sel.innerHTML = String(h`<option value="">— Pilih lokasi —</option>${siteOptions().map(function (s) { return h`<option value="${s}"${st.form.site === s ? ' selected' : ''}>${s}</option>`; })}`);
      }
    }

    function handleNavParams() {
      if (st.tickets === null || st.autoOpened) return;
      var code = navParams.ticketCode;
      if (code) {
        var t = st.tickets.find(function (x) { return x.id === code; });
        if (t) { st.autoOpened = true; openDetail(t); return; }
      }
      if (navParams.createFromAlert) {
        var a = navParams.createFromAlert;
        if (typeof a === 'string') {
          var found = EST && typeof EST.findAlert === 'function' ? EST.findAlert(a) : null;
          if (!found) {
            if (st.deviceAlerts === null) return;
            var da = (st.deviceAlerts || []).find(function (x) { return x && (x.code === a || x.id === a); });
            if (!da) {
              st.autoOpened = true;
              st.err = 'Alert ' + a + ' tidak ditemukan atau di luar akses Anda.';
              render();
              return;
            }
            a = deviceAlertToFromAlert(da);
          } else {
            var z = [];
            [found.zone, found.sp].forEach(function (x) { if (x && x !== '—' && z.indexOf(x) === -1) z.push(x); });
            a = {
              module: 'ESTHINK', code: found.id, sev: found.severity, device: found.outlet,
              site: found.outlet, metricLabel: found.rule, metric: found.metric,
              value: found.current, threshold: found.threshold,
              rule: found.rule + ' · ' + found.ruleVersion, zone: z.join(' · '),
              started: found.createdAt, recommendation: found.recommendation
            };
          }
        }
        st.autoOpened = true;
        var ada = st.tickets.find(function (x) { return (x.title || '').indexOf('[ALERT ' + a.code + ']') === 0; });
        if (ada) { openDetail(ada); return; }
        var sevLabel = a.sev.charAt(0).toUpperCase() + a.sev.slice(1);
        var awal = '[ALERT ' + a.code + '] ';
        var akhir = ' — ' + a.metricLabel;
        var ruang = 120 - awal.length - akhir.length;
        var perangkat = a.device.length > ruang ? a.device.slice(0, Math.max(0, ruang - 1)) + '…' : a.device;
        var esthink = a.module === 'ESTHINK';
        st.fromAlert = a;
        st.form = {
          title: awal + perangkat + akhir,
          priority: ({ critical: 'P0', warning: 'P1', info: 'P2' })[a.sev] || 'P2',
          wo_type: 'Corrective', module: a.module || 'IT', asset: a.asset || '', site: a.site || '', team: '',
          assignee: '— Unassigned —', scheduled_date: '',
          desc: esthink ? [
            'Tiket dibuat dari alert ' + a.code + ' (' + sevLabel + ').',
            'Aturan      : ' + a.rule,
            'Metrik      : ' + a.metric + ' = ' + a.value + ' (threshold ' + a.threshold + ')',
            'Outlet      : ' + a.device,
            'Zona        : ' + (a.zone || '—'),
            'Mulai       : ' + (a.started || '—'),
            ...(a.recommendation ? ['Rekomendasi : ' + a.recommendation] : []),
            'Alasan dibuat tiket: ',
          ].join('\n') : [
            'Tiket dibuat dari eskalasi alert ' + a.code + ' (' + sevLabel + ').',
            'Aturan    : ' + a.rule,
            'Metrik    : ' + a.metricLabel + ' = ' + a.value + ' (threshold ' + a.threshold + ')',
            'Perangkat : ' + [a.device, a.vendor, a.assetType].filter(Boolean).join(' · '),
            'Site      : ' + (a.site || '—'),
            'Mulai     : ' + String(a.started || '').slice(0, 16).replace('T', ' '),
            'Alasan eskalasi: ',
          ].join('\n'),
        };
        st.triedSubmit = false;
        openCreate();
        return;
      }
      if (navParams.createFromSignal) {
        var s = navParams.createFromSignal;
        st.autoOpened = true;
        st.form = { title: s.title.slice(0, 120), priority: 'P2', wo_type: 'Corrective', module: 'ESTHINK', asset: '', site: s.site || '', team: '', assignee: '— Unassigned —', scheduled_date: '', desc: s.desc || '' };
        st.triedSubmit = false;
        openCreate();
      }
    }

    function refreshTimeline() {
      if (!st.sel || !st.sel._uuid || !API) return Promise.resolve();
      return API.getTicketTimeline(st.sel._uuid).then(function (evs) {
        if (st.disposed) return;
        st.timeline = (evs || []).map(mapEv);
        if (detailHandle) detailHandle.setBody(detailBody());
      }).catch(function (e) { st.err = e && e.message ? e.message : String(e); });
    }

    function setBusy(v) { st.busy = v; if (detailHandle) detailHandle.setBody(detailBody()); if (createHandle) createHandle.setBody(createBody()); }

    function changeStatus(newStatus, note) {
      if (!st.sel || st.busy) return;
      st.busy = true; if (detailHandle) detailHandle.setBody(detailBody());
      API.Tickets.update(st.sel._uuid, { status: newStatus })
        .then(function () { return API.addTimelineEvent(st.sel._uuid, { actor: ACTOR, action: note || ('Status → ' + (STAGE_LABEL[newStatus] || newStatus)), type: 'state' }); })
        .then(function () { load(); return refreshTimeline(); })
        .then(function () { if (st.sel) st.sel = Object.assign({}, st.sel, { status: newStatus }); if (detailHandle) detailHandle.setBody(detailBody()); render(); })
        .catch(function (e) { st.err = e && e.message ? e.message : String(e); })
        .finally(function () { st.busy = false; if (!st.disposed && detailHandle) detailHandle.setBody(detailBody()); });
    }
    function approve() {
      if (!st.sel || st.busy) return;
      st.busy = true; if (detailHandle) detailHandle.setBody(detailBody());
      API.addTimelineEvent(st.sel._uuid, { actor: ACTOR, action: '✓ Disetujui supervisor — Tiket ditutup', type: 'approval' })
        .then(function () { return API.Tickets.update(st.sel._uuid, { status: 'Closed' }); })
        .then(function () { load(); return refreshTimeline(); })
        .then(function () { if (st.sel) st.sel = Object.assign({}, st.sel, { status: 'Closed' }); if (detailHandle) detailHandle.setBody(detailBody()); render(); })
        .catch(function (e) { st.err = e && e.message ? e.message : String(e); })
        .finally(function () { st.busy = false; if (!st.disposed && detailHandle) detailHandle.setBody(detailBody()); });
    }
    function reject() {
      if (!st.sel || st.busy) return;
      st.busy = true; if (detailHandle) detailHandle.setBody(detailBody());
      API.addTimelineEvent(st.sel._uuid, { actor: ACTOR, action: '✗ Ditolak supervisor — dikembalikan untuk perbaikan', type: 'approval' })
        .then(function () { return API.Tickets.update(st.sel._uuid, { status: 'In Progress' }); })
        .then(function () { load(); return refreshTimeline(); })
        .then(function () { if (st.sel) st.sel = Object.assign({}, st.sel, { status: 'In Progress' }); if (detailHandle) detailHandle.setBody(detailBody()); render(); })
        .catch(function (e) { st.err = e && e.message ? e.message : String(e); })
        .finally(function () { st.busy = false; if (!st.disposed && detailHandle) detailHandle.setBody(detailBody()); });
    }
    function handleAcknowledge(t) {
      if (st.busy || !t) return;
      st.busy = true; if (detailHandle) detailHandle.setBody(detailBody()); render();
      API.Tickets.update(t._uuid, { status: 'Acknowledged' })
        .then(function () { return API.addTimelineEvent(t._uuid, { actor: ACTOR, type: 'state', action: 'Tiket diterima — Status → Diterima' }); })
        .then(function () {
          load();
          if (st.sel && st.sel._uuid === t._uuid) {
            st.sel = Object.assign({}, st.sel, { status: 'Acknowledged' });
            return refreshTimeline();
          }
        })
        .catch(function (e) { st.err = e && e.message ? e.message : String(e); })
        .finally(function () { st.busy = false; if (!st.disposed) { if (detailHandle) detailHandle.setBody(detailBody()); render(); } });
    }
    function handleReassign(choice) {
      if (!st.sel || st.busy) return Promise.resolve();
      var newAssignee = choice === '— Unassigned —' ? null : choice;
      if (newAssignee === (st.sel.assignee || null)) return Promise.resolve();
      st.busy = true;
      return API.Tickets.update(st.sel._uuid, { assignee: newAssignee })
        .then(function () {
          return API.addTimelineEvent(st.sel._uuid, {
            actor: ACTOR, type: 'assign',
            action: newAssignee ? 'Ditugaskan ke ' + newAssignee : 'Dikembalikan ke antrian ' + (st.sel.team || 'tim'),
          });
        })
        .then(function () {
          load();
          st.sel = Object.assign({}, st.sel, { assignee: newAssignee });
          return refreshTimeline();
        })
        .then(function () {
          if (detailHandle) detailHandle.setBody(detailBody());
          render();
        })
        .catch(function (e) { st.err = e && e.message ? e.message : String(e); })
        .finally(function () { st.busy = false; if (!st.disposed && detailHandle) detailHandle.setBody(detailBody()); });
    }
    function handleComment() {
      if (!st.sel || st.busy || !st.comment.trim()) return;
      st.busy = true; if (detailHandle) detailHandle.setBody(detailBody());
      API.addTimelineEvent(st.sel._uuid, { actor: ACTOR, action: st.comment.trim(), type: 'comment' })
        .then(function () { st.comment = ''; return refreshTimeline(); })
        .catch(function (e) { st.err = e && e.message ? e.message : String(e); })
        .finally(function () { st.busy = false; if (!st.disposed && detailHandle) detailHandle.setBody(detailBody()); });
    }

    function openDetail(t) {
      st.sel = t ? Object.assign({}, t) : null;
      st.comment = '';
      st.timeline = [];
      render();
      if (!t) return;
      if (detailHandle) { detailHandle.close(); return; }
      detailHandle = App.ui.drawer.open({
        title: 'Detail tiket',
        width: 500,
        body: detailBody(),
        onAction: function (act) { onDetailAction(act); },
        onClose: function () {
          detailHandle = null;
          if (st.sel) { st.sel = null; if (!st.disposed) render(); }
        },
      });
      // Detail drawer needs the full scrollable layout; rebuild the dialog panel styles.
      if (detailHandle.el) {
        detailHandle.el.style.width = '500px';
        detailHandle.el.style.maxWidth = '100vw';
      }
      refreshTimeline();
    }
    function closeDetail() { if (detailHandle) detailHandle.close(); }
    function onDetailAction(act) {
      if (act === 'detail-close') { closeDetail(); return; }
      if (act === 'detail-edit') { openEdit(); return; }
      if (act === 'detail-reassign') { st.reassignTo = ''; openReassign(); return; }
      if (act === 'detail-acknowledge') { if (st.sel) handleAcknowledge(st.sel); return; }
      if (act === 'detail-start') { changeStatus('In Progress'); return; }
      if (act === 'detail-finish') { changeStatus('Pending Approval', 'Pekerjaan selesai — menunggu persetujuan supervisor'); return; }
      if (act === 'detail-approve') { approve(); return; }
      if (act === 'detail-reject') { reject(); return; }
      if (act === 'detail-send-comment') { handleComment(); return; }
      if (act === 'detail-upload-evidence') {
        var inp = detailHandle && detailHandle.el.querySelector('[data-ticket-evidence-file]');
        if (inp) inp.click();
        return;
      }
      if (act === 'detail-open-alert') {
        var a = esthinkAlertOf(st.sel);
        if (a) ctx.navigate('esthink-alerts', { alertId: a.id });
      }
    }

    function detailBody() {
      var sel = st.sel;
      if (!sel) return h`<div></div>`;
      var pm = PRIORITY_MAP[sel.priority] || PRIORITY_MAP.P3;
      var estA = esthinkAlertOf(sel);
      var evList = evidence();
      var o = TKT.ownerOf(sel);
      var meta = [
        ['Jenis', WO_TYPE_LABEL[sel.wo_type] || sel.wo_type],
        ['Assignee', sel.assignee || 'Unassigned'],
        ['Aset', sel.asset || '—'],
        ['Modul', sel.module],
        ['Site', sel.site || '—'],
        ['Sumber', sourceLabel(sel)],
      ];
      if (sel.scheduled_date) meta.push(['Jadwal', sel.scheduled_date]);
      return h`<div style="display:flex;flex-direction:column;max-height:calc(100dvh - 120px)">
        <div style="padding:16px 20px 12px;border-bottom:1px solid var(--border-dim)">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap">
            <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${sel.id}</span>
            <span style="padding:2px 7px;border-radius:3px;font-size:10.5px;font-weight:700;background:${pm.bg};color:${pm.color};font-family:var(--font-mono)">${sel.priority}</span>
            <span class="badge ${((STATUS_MAP[sel.status] || {}).badge || '')}">${STAGE_LABEL[sel.status] || sel.status}</span>
            ${sel.slabreach && sel.status !== 'Closed' ? h`<span class="badge badge-critical">SLA BREACH</span>` : ''}
            ${sel.status === 'New' ? h`<button class="btn-sm-outline" data-va3-action="detail-edit" ${st.busy ? 'disabled' : ''} title="Ubah data tiket" style="display:flex;align-items:center;gap:5px;margin-left:auto">${icon('Pencil', 12)} Edit</button>` : ''}
          </div>
          <h2 style="font-size:13.5px;font-weight:600;color:var(--text-100);line-height:1.4;max-width:380px;margin:0">${sel.title}</h2>
        </div>
        <div style="padding:16px 20px 12px;border-bottom:1px solid var(--border-dim)">${stepper(sel.status)}</div>
        <div style="padding:14px 20px;border-bottom:1px solid var(--border-dim);display:grid;grid-template-columns:1fr 1fr;gap:8px">
          ${meta.map(function (kv) { return h`<div style="background:var(--bg-overlay);border-radius:5px;padding:7px 10px"><div style="font-size:10px;color:var(--text-300);margin-bottom:2px">${kv[0]}</div><div style="font-size:12px;font-family:var(--font-mono);color:var(--text-100);font-weight:500">${kv[1]}</div></div>`; })}
        </div>
        ${estA ? h`<div style="padding:14px 20px;border-bottom:1px solid var(--border-dim)">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px"><div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.04em">Alert sumber</div><button class="btn-sm-outline" data-va3-action="detail-open-alert">${estA.id}</button></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            ${[['Status alert', ({ open: 'Open', acknowledged: 'Acknowledged', resolved: 'Resolved' })[estA.status] || estA.status], ['Severity', estA.severity ? estA.severity.charAt(0).toUpperCase() + estA.severity.slice(1) : '—'], ['Nilai terakhir', estA.current], ['Outlet · Zona', estA.outlet + ' · ' + estA.zone]].map(function (kv) { return h`<div style="background:var(--bg-overlay);border-radius:5px;padding:7px 10px"><div style="font-size:10px;color:var(--text-300);margin-bottom:2px">${kv[0]}</div><div style="font-size:12px;color:var(--text-100);font-weight:500">${kv[1]}</div></div>`; })}
          </div>
        </div>` : ''}
        <div style="padding:14px 20px;border-bottom:1px solid var(--border-dim)">
          <div style="font-size:10.5px;color:var(--text-300);margin-bottom:6px;text-transform:uppercase;letter-spacing:.04em">Deskripsi</div>
          <div style="font-size:12.5px;color:var(--text-200);line-height:1.6;white-space:pre-line">${sel.desc || ''}</div>
        </div>
        <div style="padding:14px 20px;border-bottom:1px solid var(--border-dim)">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
            <div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.04em">Evidence (${evList.length})</div>
            ${sel.status !== 'Closed' ? h`<input class="input" data-ticket-evidence-file type="file" accept="image/*" style="display:none"><button class="btn-sm-outline" data-va3-action="detail-upload-evidence" ${st.busy ? 'disabled' : ''} style="display:flex;align-items:center;gap:5px">${icon('Camera', 12)} Unggah Foto</button>` : ''}
          </div>
          ${evList.length === 0 ? h`<div style="font-size:11.5px;color:var(--text-300);font-style:italic">Belum ada evidence. Wajib diunggah sebelum tiket diselesaikan.</div>` : h`<div style="display:flex;gap:8px;flex-wrap:wrap">${evList.map(function (ev) { return h`<div title="${escAttr(ev.action)}" style="width:66px;height:66px;border-radius:6px;overflow:hidden;border:1px solid var(--border-base);background:var(--bg-overlay);display:flex;align-items:center;justify-content:center;flex-shrink:0">${ev.img ? h`<img src="${escAttr(ev.img)}" alt="${escAttr(ev.action)}" style="width:100%;height:100%;object-fit:cover">` : icon('Camera', 20, { style: 'color:var(--text-300)' })}</div>`; })}</div>`}
        </div>
        <div style="flex:1;overflow-y:auto;padding:14px 20px;min-height:120px">
          <div style="font-size:10.5px;color:var(--text-300);margin-bottom:12px;text-transform:uppercase;letter-spacing:.04em">Timeline</div>
          ${st.timeline.map(function (ev, i) {
            var dot = ev.type === 'alert' ? 'var(--down)' : ev.type === 'approval' ? 'var(--up)' : ev.type === 'evidence' ? 'var(--warn)' : ev.type === 'comment' ? '#7C3AED' : ev.type === 'field' ? 'var(--info)' : 'var(--cyan)';
            return h`<div style="display:flex;gap:12px;margin-bottom:14px;position:relative">${i < st.timeline.length - 1 ? h`<div style="position:absolute;left:5px;top:14px;width:1px;height:calc(100% + 4px);background:var(--border-dim)"></div>` : ''}<div style="width:11px;height:11px;border-radius:50%;flex-shrink:0;margin-top:3px;background:${dot};border:2px solid var(--bg-elevated)"></div><div><div style="display:flex;align-items:center;gap:8px;margin-bottom:2px"><span style="font-family:var(--font-mono);font-size:10px;color:var(--text-300)">${ev.ts} WIB</span><span style="font-size:11px;font-weight:600;color:var(--text-200)">${ev.actor}</span></div><div style="font-size:12px;color:var(--text-200);line-height:1.5">${ev.action}</div></div></div>`;
          })}
        </div>
        <div style="padding:12px 20px;border-top:1px solid var(--border-dim);display:flex;flex-direction:column;gap:10px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px">
            <span style="color:var(--text-300)">Pemilik:</span>
            ${!o ? h`<span style="color:var(--text-300);font-style:italic">belum ditugaskan</span>` : o.kind === 'group' ? h`<span class="badge badge-cyan" style="display:inline-flex;align-items:center;gap:4px">${icon('Users', 10)} antrian ${o.name}</span>` : h`<span style="color:var(--text-100);font-weight:500">${o.name}</span>`}
            ${sel.assignee && sel.team ? h`<span style="color:var(--text-300)">· dari tim ${sel.team}</span>` : ''}
          </div>
          ${sel.status === 'New' || sel.status === 'Acknowledged' || sel.status === 'In Progress' ? h`<div style="display:flex;align-items:center;gap:8px"><button class="btn-sm-outline" data-va3-action="detail-reassign" ${st.busy ? 'disabled' : ''} style="display:flex;align-items:center;gap:5px">${icon('RotateCcw', 13)} Reassign</button></div>` : ''}
          ${sel.status === 'New' || sel.status === 'Acknowledged' || sel.status === 'In Progress' ? h`<div style="font-size:10.5px;color:var(--text-300);line-height:1.5">Penugasan hanya melalui <b>Reassign</b>, dan selalu ke perorangan. Pilih<b> — Unassigned —</b> sebagai petugas pengganti untuk mengembalikan tiket ke antrian ${sel.team || 'timnya'}.</div>` : ''}
          ${sel.status !== 'Closed' ? h`<div style="display:flex;gap:8px"><input class="input" aria-label="Tambah komentar" data-ticket-comment style="flex:1" placeholder="Tambah komentar..." value="${escAttr(st.comment)}" ${st.busy ? 'disabled' : ''}><button class="btn-sm-outline" data-va3-action="detail-send-comment" ${st.busy || !st.comment.trim() ? 'disabled' : ''}>Kirim</button></div>` : ''}
          ${sel.status === 'Pending Approval' && estA && estA.status !== 'resolved' ? h`<div style="background:var(--warn-dim);border:1px solid var(--warn);border-radius:6px;padding:8px 11px;font-size:12px;color:var(--text-100)">Alert ${estA.id} masih terbuka</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${sel.status === 'New' ? h`<button class="btn-sm-primary" data-va3-action="detail-acknowledge" ${st.busy ? 'disabled' : ''}>Terima Tiket</button>` : ''}
            ${sel.status === 'Acknowledged' ? h`<button class="btn-sm-primary" data-va3-action="detail-start" ${st.busy ? 'disabled' : ''}>Mulai Kerjakan</button>` : ''}
            ${sel.status === 'In Progress' ? h`<button class="btn-sm-primary" data-va3-action="detail-finish" ${st.busy || !hasEvidence() ? 'disabled' : ''} title="${hasEvidence() ? '' : 'Unggah evidence dulu'}">Selesai → Approval</button>${!hasEvidence() ? h`<span style="font-size:10.5px;color:var(--warn);align-self:center">Unggah evidence untuk melanjutkan</span>` : ''}` : ''}
            ${sel.status === 'Pending Approval' ? (isSupervisor ? h`<button class="btn-sm-primary" data-va3-action="detail-approve" ${st.busy ? 'disabled' : ''} style="display:flex;align-items:center;gap:5px">${icon('ShieldCheck', 13)} Setujui &amp; Tutup</button><button class="btn-sm-outline" data-va3-action="detail-reject" ${st.busy ? 'disabled' : ''} style="display:flex;align-items:center;gap:5px">${icon('RotateCcw', 12)} Tolak</button>` : h`<span style="font-size:11.5px;color:var(--text-300);display:flex;align-items:center;gap:6px">${icon('ShieldCheck', 13)} Menunggu persetujuan supervisor</span>`) : ''}
            ${sel.status === 'Closed' ? h`<span style="font-size:11.5px;color:var(--up);display:flex;align-items:center;gap:6px">${icon('Check', 14)} Tiket selesai &amp; disetujui</span>` : ''}
          </div>
        </div>
      </div>`;
    }

    function openCreate() {
      if (createHandle) { createHandle.setBody(createBody()); return; }
      createHandle = App.ui.modal.open({
        title: 'Buat Tiket Baru',
        width: 520,
        body: createBody(),
        footer: h`<button type="button" class="btn-sm-outline" data-va3-action="create-cancel">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="create-submit" ${st.busy && !st.submitted ? 'disabled' : ''} style="min-width:120px;justify-content:center">${st.submitted ? '✓ Tiket Dibuat' : 'Buat Tiket'}</button>`,
        onAction: function (act) {
          if (act === 'create-cancel') { closeCreate(); return; }
          if (act === 'create-submit') { handleCreate(); }
        },
        onClose: function () {
          createHandle = null;
          st.showCreate = false;
          st.fromAlert = null;
        },
      });
    }
    function closeCreate() { if (createHandle) createHandle.close(); }
    function createBody() {
      var f = st.form;
      var tv = titleValid();
      var pm = PRIORITY_MAP[f.priority] || PRIORITY_MAP.P2;
      var priorityNote = f.priority === 'P0' ? 'Eskalasi langsung ke on-call, notifikasi Telegram + email. SLA: 5 menit.'
        : f.priority === 'P1' ? 'Notifikasi tim terkait. SLA acknowledge: 15 menit.'
        : f.priority === 'P3' ? 'Low priority, diproses sesuai kapasitas tim.'
        : 'Masuk antrian normal tim. SLA: 60 menit.';
      return h`<div>
        ${st.fromAlert ? h`<div style="margin-bottom:14px;padding:9px 12px;border-radius:6px;background:var(--warn-dim);border:1px solid var(--warn);font-size:11.5px;color:var(--text-200);line-height:1.5">Dibuat dari ${st.fromAlert.module === 'ESTHINK' ? 'alert' : 'eskalasi alert'} <b>${st.fromAlert.code}</b> (${st.fromAlert.sev.charAt(0).toUpperCase() + st.fromAlert.sev.slice(1)} · ${st.fromAlert.device}). Isian di bawah diambil dari alert dan masih bisa diubah, kecuali Sumber.</div>` : ''}
        ${fieldHtml('Judul Tiket', true,
          h`<input class="input" data-ticket-create-field="title" maxlength="120" style="border-color:${st.triedSubmit && !tv ? 'var(--down)' : 'var(--border-base)'}" placeholder="Deskripsikan pekerjaan secara singkat..." value="${escAttr(f.title)}">`,
          h`<div style="display:flex;justify-content:space-between;font-size:10.5px;margin-top:4px"><span data-ticket-title-hint style="color:${st.triedSubmit && !tv ? 'var(--down)' : 'var(--text-300)'}">${st.triedSubmit && !tv ? 'Judul minimal 5 karakter.' : 'Minimal 5, maksimal 120 karakter.'}</span><span data-ticket-title-count style="color:var(--text-300);font-family:var(--font-mono)">${f.title.trim().length}/120</span></div>`)}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${fieldHtml('Jenis Kegiatan', true, h`<select class="select w-full" data-ticket-create-field="wo_type" style="cursor:pointer">${WO_TYPES.map(function (w) { return h`<option value="${w}"${f.wo_type === w ? ' selected' : ''}>${WO_TYPE_LABEL[w]}</option>`; })}</select>`)}
          ${fieldHtml('Prioritas', true, h`<select class="select w-full" data-ticket-create-field="priority" style="cursor:pointer">${[['P0', 'P0 — Critical'], ['P1', 'P1 — High'], ['P2', 'P2 — Medium'], ['P3', 'P3 — Low']].map(function (p) { return h`<option value="${p[0]}"${f.priority === p[0] ? ' selected' : ''}>${p[1]}</option>`; })}</select>`)}
        </div>
        ${st.fromAlert ? fieldHtml('Sumber (terkunci)', false, h`<div class="input" style="background:var(--bg-overlay);color:var(--text-300);cursor:default">Alert · ${st.fromAlert.code}</div>`) : ''}
        ${f.wo_type !== 'Corrective' ? fieldHtml('Jadwal Pelaksanaan (maintenance)', false, h`<input class="input" type="date" data-ticket-create-field="scheduled_date" value="${escAttr(f.scheduled_date || '')}">`) : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${fieldHtml('Modul', true, h`<select class="select w-full" data-ticket-create-field="module" style="cursor:pointer">${MODULES.map(function (m) { return h`<option value="${m}"${f.module === m ? ' selected' : ''}>${m}</option>`; })}</select>`)}
          ${fieldHtml('Aset Target', false, h`<input class="input" data-ticket-create-field="asset" placeholder="cth. FW-JKT-02, VH-005" value="${escAttr(f.asset)}">`)}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${fieldHtml('Site / Lokasi', false, h`<select class="select w-full" data-ticket-create-field="site" style="cursor:pointer"><option value="">— Pilih lokasi —</option>${siteOptions().map(function (s) { return h`<option value="${escAttr(s)}"${f.site === s ? ' selected' : ''}>${s}</option>`; })}</select>`)}
          ${fieldHtml(createMode === 'group' ? 'Grup / Tim (pemilik tiket)' : 'Grup / Tim (opsional)', createMode === 'group',
            h`<select class="select w-full" data-ticket-create-field="team" style="cursor:pointer;border-color:${st.triedSubmit && createMode === 'group' && !f.team ? 'var(--down)' : 'var(--border-base)'}"><option value="">${createMode === 'group' ? '— Pilih tim —' : '— Tanpa tim —'}</option>${st.teamOptions.map(function (g) { return h`<option value="${escAttr(g.name)}"${f.team === g.name ? ' selected' : ''}>${'  '.repeat(g.depth)}${g.depth ? '└ ' : ''}${g.name}</option>`; })}</select>`)}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:end">
          ${createMode === 'user'
            ? fieldHtml('Assignee (Teknisi)', true, h`<select class="select w-full" data-ticket-create-field="assignee" style="cursor:pointer;border-color:${st.triedSubmit && f.assignee === '— Unassigned —' ? 'var(--down)' : 'var(--border-base)'}">${assigneeOptions().map(function (a) { return h`<option value="${escAttr(a)}"${f.assignee === a ? ' selected' : ''}>${a}</option>`; })}</select>`)
            : fieldHtml('Assignee', false, h`<div class="input" style="display:flex;align-items:center;gap:7px;color:var(--text-300);cursor:default">${icon('Users', 13, { style: 'color:var(--cyan)' })}Masuk antrian tim — diisi saat ada yang menerima</div>`)}
          <div style="font-size:11px;color:var(--text-300);padding-bottom:9px;line-height:1.5">${createMode === 'group' ? h`Tiket ditugaskan ke <b>grup</b> dan masuk <b>Antrian Tim</b>. Nama pengambil tercatat saat tiket diterima (acknowledge), lalu lead dapat me-reassign ke anggota timnya.` : h`Tiket ditugaskan langsung ke <b>orang</b>. Isi Grup/Tim bila ingin tiket tetap punya tim pemilik saat assignee dikembalikan.`}</div>
        </div>
        ${fieldHtml('Deskripsi / Checklist', false,
          h`<textarea class="textarea" data-ticket-create-field="desc" maxlength="2000" style="min-height:80px;resize:vertical;font-family:inherit;line-height:1.6" placeholder="Detail pekerjaan, langkah, dampak...">${f.desc}</textarea>`,
          h`<div data-ticket-desc-count style="text-align:right;font-size:10.5px;color:var(--text-300);font-family:var(--font-mono);margin-top:4px">${f.desc.length}/2.000</div>`)}
        <div style="padding:10px 14px;border-radius:6px;margin-top:4px;background:${pm.bg};border:1px solid ${pm.color}44;display:flex;align-items:center;gap:10px">
          <span style="font-family:var(--font-mono);font-size:11px;font-weight:700;color:${pm.color}">${f.priority}</span>
          <span style="font-size:11.5px;color:var(--text-300)">${priorityNote}</span>
        </div>
      </div>`;
    }
    function handleCreate() {
      st.triedSubmit = true;
      if (!titleValid() || st.busy) { if (createHandle) createHandle.setBody(createBody()); return; }
      if (createMode === 'group' && !st.form.team) { if (createHandle) createHandle.setBody(createBody()); return; }
      if (createMode === 'user' && st.form.assignee === '— Unassigned —') { if (createHandle) createHandle.setBody(createBody()); return; }
      st.busy = true;
      if (createHandle) createHandle.setBody(createBody());
      var isMaint = st.form.wo_type !== 'Corrective';
      var createdAt = new Date().toISOString();
      var fromAlert = st.fromAlert;
      API.nextCode(tenantId, 'tickets', 'INC').then(function (code) {
        return API.Tickets.create(tenantId, {
          code: code, priority: st.form.priority, status: 'New', wo_type: st.form.wo_type, created_at: createdAt,
          sla_due: TKT.slaDueFor(createdAt, st.form.priority),
          source: fromAlert ? 'alert' : isMaint ? 'maintenance' : 'manual', source_ref: fromAlert ? fromAlert.code : null, title: st.form.title,
          assignee: createMode === 'group' ? null : (st.form.assignee === '— Unassigned —' ? null : st.form.assignee),
          team: st.form.team || null, asset: st.form.asset || null, site: st.form.site || null,
          created_by: myUser, sla_breach: false, module: st.form.module, description: st.form.desc,
          scheduled_date: (isMaint && st.form.scheduled_date) ? st.form.scheduled_date : null,
        }).then(function (created) { return { code: code, created: created }; });
      }).then(function (res) {
        var evt = fromAlert
          ? { actor: ACTOR, action: 'Tiket dibuat dari ' + (fromAlert.module === 'ESTHINK' ? '' : 'eskalasi ') + 'alert ' + fromAlert.code + ' oleh ' + myUser, type: 'alert' }
          : { actor: ACTOR, action: 'Tiket dibuat manual — ' + WO_TYPE_LABEL[st.form.wo_type] + (isMaint && st.form.scheduled_date ? ' · jadwal ' + st.form.scheduled_date : ''), type: 'create' };
        return API.addTimelineEvent(res.created.id, evt).then(function () {
          if (fromAlert && fromAlert.module === 'ESTHINK' && EST && EST.logEsthinkAudit) EST.logEsthinkAudit(auth, 'Ticket created from alert', fromAlert.code, 'Buat Tiket · ' + res.code);
          return res;
        });
      }).then(function () {
        load();
        st.submitted = true;
        if (createHandle) {
          createHandle.setFooter(h`<button type="button" class="btn-sm-outline" data-va3-action="create-cancel">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="create-submit" disabled style="min-width:120px;justify-content:center">✓ Tiket Dibuat</button>`);
          createHandle.setBody(createBody());
        }
        st.submitTimer = setTimeout(function () {
          st.submitted = false; st.triedSubmit = false;
          st.form = { title: '', priority: 'P2', wo_type: 'Corrective', module: 'IT', asset: '', site: '', team: '', assignee: '— Unassigned —', desc: '', scheduled_date: '' };
          closeCreate();
        }, 1200);
      }).catch(function (e) { st.err = e && e.message ? e.message : String(e); })
        .finally(function () { st.busy = false; if (!st.disposed && createHandle) createHandle.setBody(createBody()); });
    }

    function editDirty() {
      if (!st.editForm || !st.editInit) return false;
      return TKT.diffTicket(st.editInit, st.editForm).length > 0;
    }
    function openEdit() {
      if (!st.sel) return;
      var f = {
        title: st.sel.title || '', description: st.sel.desc || '', priority: st.sel.priority,
        module: st.sel.module || MODULES[0], wo_type: st.sel.wo_type || 'Corrective',
        asset: st.sel.asset || '', site: st.sel.site || '',
      };
      st.editForm = f; st.editInit = Object.assign({}, f); st.editErr = '';
      if (editHandle) { editHandle.setBody(editBody()); return; }
      editHandle = App.ui.modal.open({
        title: 'Edit Tiket',
        width: 520,
        body: editBody(),
        footer: editFooter(),
        onAction: function (act) {
          if (act === 'edit-cancel') { closeEdit(); return; }
          if (act === 'edit-save') { handleEditSave(); }
        },
        onClose: function () {
          editHandle = null; st.editOpen = false;
        },
      });
    }
    function editFooter() {
      return h`<button type="button" class="btn-sm-outline" data-va3-action="edit-cancel" ${st.busy ? 'disabled' : ''}>Batal</button><button type="button" class="btn-sm-primary" data-va3-action="edit-save" ${st.busy || !editDirty() ? 'disabled' : ''} style="min-width:110px;justify-content:center">${st.busy ? 'Menyimpan…' : 'Simpan'}</button>`;
    }
    function closeEdit() {
      function doClose() {
        if (editHandle) editHandle.close();
        st.editForm = null; st.editInit = null; st.editErr = ''; st.editOpen = false;
      }
      if (editDirty()) {
        App.ui.confirm({ title: 'Perubahan belum disimpan', body: 'Perubahan belum disimpan. Tutup dan buang perubahan?', confirmLabel: 'Tutup', danger: true }).then(function (ok) { if (ok) doClose(); });
        return;
      }
      doClose();
    }
    function editBody() {
      var f = st.editForm || { title: '', description: '', priority: 'P2', module: 'IT', wo_type: 'Corrective', asset: '', site: '' };
      var sel = st.sel || {};
      return h`<div>
        <div style="font-size:11px;color:var(--text-300);margin-bottom:12px;font-family:var(--font-mono)">${sel.id || ''}</div>
        ${fieldHtml('Judul Tiket', true, h`<input class="input" data-ticket-edit-field="title" maxlength="120" value="${escAttr(f.title)}">`)}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${fieldHtml('Jenis Kegiatan', true, h`<select class="select w-full" data-ticket-edit-field="wo_type" style="cursor:pointer">${WO_TYPES.map(function (w) { return h`<option value="${w}"${f.wo_type === w ? ' selected' : ''}>${WO_TYPE_LABEL[w]}</option>`; })}</select>`)}
          ${fieldHtml('Prioritas', true, h`<select class="select w-full" data-ticket-edit-field="priority" style="cursor:pointer">${['P0', 'P1', 'P2', 'P3'].map(function (p) { return h`<option value="${p}"${f.priority === p ? ' selected' : ''}>${p}</option>`; })}</select>`)}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${fieldHtml('Modul', true, h`<select class="select w-full" data-ticket-edit-field="module" style="cursor:pointer">${MODULES.map(function (m) { return h`<option value="${m}"${f.module === m ? ' selected' : ''}>${m}</option>`; })}</select>`)}
          ${fieldHtml('Aset Target', false, h`<input class="input" data-ticket-edit-field="asset" value="${escAttr(f.asset)}">`)}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          ${fieldHtml('Site / Lokasi', false, h`<select class="select w-full" data-ticket-edit-field="site" style="cursor:pointer"><option value="">— Pilih lokasi —</option>${siteOptions().map(function (s) { return h`<option value="${escAttr(s)}"${f.site === s ? ' selected' : ''}>${s}</option>`; })}</select>`)}
          ${fieldHtml('Penugasan', false, h`<div class="input" style="color:var(--text-300);cursor:default;display:flex;align-items:center;gap:6px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${sel.assignee ? escAttr(sel.assignee) : icon('Users', 12, { style: 'color:var(--cyan);flex-shrink:0' }) + (sel.team || 'Belum ditugaskan')}</div>`)}
        </div>
        ${fieldHtml('Deskripsi / Checklist', false,
          h`<textarea class="textarea" data-ticket-edit-field="description" maxlength="2000" style="min-height:80px;resize:vertical;font-family:inherit;line-height:1.6">${f.description}</textarea>`,
          h`<div style="text-align:right;font-size:10.5px;color:var(--text-300);font-family:var(--font-mono);margin-top:4px">${(f.description || '').length}/2.000</div>`)}
        <div style="font-size:10.5px;color:var(--text-300);line-height:1.6;background:var(--bg-overlay);padding:9px 12px;border-radius:6px">Penugasan tidak diubah dari sini. Jenis penugasan terkunci setelah tiket dibuat — perpindahan dari tim ke perorangan hanya lewat <b>Reassign</b>. Mengubah <b>Prioritas</b> menghitung ulang SLA due; waktu mulai tetap dari tiket dibuat. Setiap perubahan tercatat di timeline beserta nilai lama dan barunya.</div>
        ${st.editErr ? h`<div style="margin-top:10px;font-size:11.5px;color:var(--down);background:var(--down-dim);border:1px solid var(--down);border-radius:6px;padding:8px 11px">${st.editErr}</div>` : ''}
      </div>`;
    }
    function handleEditSave() {
      if (!st.sel || !st.editForm || st.busy) return;
      var title = st.editForm.title.trim();
      if (title.length < 5 || title.length > 120) { st.editErr = 'Judul minimal 5 dan maksimal 120 karakter.'; if (editHandle) editHandle.setBody(editBody()); return; }
      if ((st.editForm.description || '').length > 2000) { st.editErr = 'Deskripsi maksimal 2.000 karakter.'; if (editHandle) editHandle.setBody(editBody()); return; }
      var draft = Object.assign({}, st.editForm, { title: title });
      var changes = TKT.diffTicket(st.sel, draft);
      if (!changes.length) { closeEdit(); return; }
      st.busy = true;
      if (editHandle) { editHandle.setBody(editBody()); editHandle.setFooter(editFooter()); }
      API.Tickets.list(tenantId).then(function (rows) {
        var fresh = (rows || []).find(function (x) { return x.id === st.sel._uuid; });
        if (!fresh) { st.editErr = 'Tiket tidak ditemukan — mungkin sudah dihapus.'; return null; }
        if (normStatus(fresh.status) !== 'New') {
          st.editErr = 'Tiket sudah ' + (STAGE_LABEL[normStatus(fresh.status)] || fresh.status) + '. Perubahan tidak tersimpan.';
          st.sel = Object.assign({}, st.sel, { status: normStatus(fresh.status) });
          load();
          return null;
        }
        var patch = {};
        changes.forEach(function (c) { patch[c.field] = c.new || null; });
        if (patch.priority) patch.sla_due = TKT.slaDueFor(st.sel.created_at, patch.priority);
        return API.Tickets.update(st.sel._uuid, patch).then(function () {
          var chain = Promise.resolve();
          changes.forEach(function (c) {
            chain = chain.then(function () {
              return API.addTimelineEvent(st.sel._uuid, { actor: ACTOR, type: 'field', action: c.label + ': ' + (c.old || '—') + ' → ' + (c.new || '—') });
            });
          });
          if (patch.sla_due !== undefined) {
            chain = chain.then(function () {
              return API.addTimelineEvent(st.sel._uuid, { actor: ACTOR, type: 'field', action: 'SLA due dihitung ulang mengikuti prioritas ' + patch.priority });
            });
          }
          return chain.then(function () { return { patch: patch }; });
        });
      }).then(function (res) {
        if (!res) { if (editHandle) { editHandle.setBody(editBody()); editHandle.setFooter(editFooter()); } return; }
        var patch = res.patch;
        load();
        if (st.sel) {
          st.sel = Object.assign({}, st.sel, patch, { desc: patch.description != null ? patch.description : st.sel.desc, sladue: patch.sla_due ? fmtHM(patch.sla_due) : st.sel.sladue });
        }
        return refreshTimeline().then(function () {
          if (editHandle) editHandle.close();
          st.editForm = null; st.editInit = null;
          if (detailHandle) detailHandle.setBody(detailBody());
          render();
        });
      }).catch(function (e) { st.editErr = e && e.message ? e.message : String(e); if (editHandle) editHandle.setBody(editBody()); })
        .finally(function () {
          st.busy = false;
          if (!st.disposed && editHandle) { editHandle.setBody(editBody()); editHandle.setFooter(editFooter()); }
          if (!st.disposed && detailHandle) detailHandle.setBody(detailBody());
        });
    }

    function openReassign() {
      st.reassignOpen = true;
      if (reassignHandle) { reassignHandle.setBody(reassignBody()); reassignHandle.setFooter(reassignFooter()); return; }
      reassignHandle = App.ui.modal.open({
        title: 'Reassign',
        width: 440,
        body: reassignBody(),
        footer: reassignFooter(),
        onAction: function (act) {
          if (act === 'reassign-cancel') { closeReassign(); return; }
          if (act === 'reassign-save') {
            if (!st.reassignTo || st.busy) return;
            handleReassign(st.reassignTo).then(function () { closeReassign(); });
          }
        },
        onClose: function () { reassignHandle = null; st.reassignOpen = false; },
      });
    }
    function closeReassign() { if (reassignHandle) reassignHandle.close(); }
    function reassignBody() {
      var sel = st.sel || {};
      return h`<div>
        <div style="font-size:12px;color:var(--text-300);margin-bottom:12px">Pindahkan tiket ke petugas lain</div>
        ${fieldHtml('Petugas awal', false, h`<input class="input" readonly value="${escAttr(sel.assignee || '— Unassigned — (antrian ' + (sel.team || 'tim') + ')')}" style="color:var(--text-300);cursor:default">`)}
        ${fieldHtml('Petugas pengganti', true, h`<select class="select w-full" data-ticket-reassign-field="to" style="cursor:pointer"><option value="">— Pilih petugas —</option>${assigneeOptions().filter(function (a) { return a !== sel.assignee && !(a === '— Unassigned —' && !sel.assignee); }).map(function (a) { return h`<option value="${escAttr(a)}"${st.reassignTo === a ? ' selected' : ''}>${a}</option>`; })}</select>`)}
        <div style="font-size:10.5px;color:var(--text-300);line-height:1.5">Memilih <b>— Unassigned —</b> mengembalikan tiket ke antrian ${sel.team || 'timnya'}. Perubahan dicatat di timeline.</div>
      </div>`;
    }
    function reassignFooter() {
      return h`<button type="button" class="btn-sm-outline" data-va3-action="reassign-cancel" ${st.busy ? 'disabled' : ''} style="flex:1;justify-content:center">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="reassign-save" ${st.busy || !st.reassignTo ? 'disabled' : ''} style="flex:1;justify-content:center;display:flex;align-items:center;gap:6px">${icon('Check', 14)} Simpan</button>`;
    }

    function onClick(e) {
      if (st.disposed) return;
      var srcBtn = e.target.closest ? e.target.closest('[data-action="ticket-open-alert-source"]') : null;
      if (srcBtn) {
        e.preventDefault(); e.stopPropagation();
        var t = (st.tickets || []).find(function (x) { return x.id === srcBtn.getAttribute('data-ticket-code'); });
        var a = t && esthinkAlertOf(t);
        if (a) ctx.navigate('esthink-alerts', { alertId: alertCodeOf(t) });
        return;
      }
      var btn = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-action');
      if (act === 'ticket-open-create') {
        st.form = { title: '', priority: 'P2', wo_type: 'Corrective', module: 'IT', asset: '', site: '', team: '', assignee: '— Unassigned —', desc: '', scheduled_date: '' };
        st.fromAlert = null; st.triedSubmit = false; st.submitted = false;
        openCreate();
        return;
      }
      if (act === 'ticket-reset-filters') {
        st.statusFilter = 'all'; st.priorityFilter = 'all'; st.moduleFilter = 'all'; st.search = ''; st.page = 1;
        render(); return;
      }
      if (act === 'ticket-page-prev') { st.page = Math.max(1, st.page - 1); render(); return; }
      if (act === 'ticket-page-next') { st.page = st.page + 1; render(); return; }
      if (act === 'ticket-open-row') {
        var code = btn.getAttribute('data-ticket-code');
        if (btn.tagName && btn.tagName.toLowerCase() === 'button' && e.target.closest('td')) e.stopPropagation();
        var t2 = (st.tickets || []).find(function (x) { return x.id === code; });
        if (t2) {
          if (st.sel && st.sel._uuid === t2._uuid) { closeDetail(); return; }
          openDetail(t2);
        }
      }
    }
    function onInput(e) {
      if (st.disposed) return;
      var f = e.target.getAttribute ? e.target.getAttribute('data-ticket-field') : null;
      if (f === 'search') { st.search = e.target.value; st.page = 1; render(); return; }
      var cf = e.target.getAttribute ? e.target.getAttribute('data-ticket-create-field') : null;
      // create/edit forms live inside dialog bodies, handled by dialog click/input listeners below
      void cf;
    }
    function onChange(e) {
      if (st.disposed) return;
      var f = e.target.getAttribute ? e.target.getAttribute('data-ticket-field') : null;
      if (f === 'statusFilter') { st.statusFilter = e.target.value; st.page = 1; render(); return; }
      if (f === 'priorityFilter') { st.priorityFilter = e.target.value; st.page = 1; render(); return; }
      if (f === 'moduleFilter') { st.moduleFilter = e.target.value; st.page = 1; render(); return; }
      if (f === 'perPage') { st.perPage = Number(e.target.value); st.page = 1; render(); }
    }
    function onKeyDown(e) {
      var row = e.target.closest ? e.target.closest('[data-action="ticket-open-row"]') : null;
      if (row && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        var code = row.getAttribute('data-ticket-code');
        var t = (st.tickets || []).find(function (x) { return x.id === code; });
        if (t) openDetail(t);
        return;
      }
      if (e.key === 'Enter') {
        var inp = e.target.getAttribute ? e.target.getAttribute('data-ticket-comment') : null;
        if (inp != null) { e.preventDefault(); handleComment(); }
      }
    }

    function onDialogInput(e) {
      var cf = e.target.getAttribute ? e.target.getAttribute('data-ticket-create-field') : null;
      if (cf) {
        st.form[cf] = e.target.value;
        if (createHandle && cf === 'title') {
          var ok = titleValid();
          e.target.style.borderColor = st.triedSubmit && !ok ? 'var(--down)' : 'var(--border-base)';
          var cnt = createHandle.el.querySelector('[data-ticket-title-count]');
          if (cnt) cnt.textContent = st.form.title.trim().length + '/120';
          var hint = createHandle.el.querySelector('[data-ticket-title-hint]');
          if (hint) {
            hint.textContent = st.triedSubmit && !ok ? 'Judul minimal 5 karakter.' : 'Minimal 5, maksimal 120 karakter.';
            hint.style.color = st.triedSubmit && !ok ? 'var(--down)' : 'var(--text-300)';
          }
        } else if (createHandle && cf === 'desc') {
          var dcnt = createHandle.el.querySelector('[data-ticket-desc-count]');
          if (dcnt) dcnt.textContent = st.form.desc.length + '/2.000';
        }
        return;
      }
      var ef = e.target.getAttribute ? e.target.getAttribute('data-ticket-edit-field') : null;
      if (ef) {
        if (!st.editForm) st.editForm = {};
        st.editForm[ef] = e.target.value;
        if (editHandle) {
          var ae2 = document.activeElement;
          var pos2 = null;
          try { pos2 = ae2 && ae2.selectionStart; } catch (err3) {}
          editHandle.setBody(editBody());
          editHandle.setFooter(editFooter());
          var nf2 = editHandle.el.querySelector('[data-ticket-edit-field="' + ef + '"]');
          if (nf2) { nf2.focus(); if (pos2 != null && nf2.setSelectionRange) { try { nf2.setSelectionRange(pos2, pos2); } catch (err4) {} } }
        }
        return;
      }
      var rf = e.target.getAttribute ? e.target.getAttribute('data-ticket-reassign-field') : null;
      if (rf) {
        st.reassignTo = e.target.value;
        if (reassignHandle) reassignHandle.setFooter(reassignFooter());
        return;
      }
      var commentInp = e.target.getAttribute ? e.target.getAttribute('data-ticket-comment') : null;
      if (commentInp != null) {
        st.comment = e.target.value;
        var sendBtn = detailHandle && detailHandle.el.querySelector('[data-va3-action="detail-send-comment"]');
        if (sendBtn) sendBtn.disabled = !st.comment.trim() || st.busy;
      }
    }
    function onDialogChange(e) {
      // select/textarea changes also fire input in most browsers; ensure parity
      onDialogInput(e);
    }
    function onDialogFile() {}
    function dialogClickHandler() {}
    function attachDialogListeners() {
      // Listeners are attached via document-level delegation in mount cleanup scope below.
    }

    // Document-level delegation for dialog bodies (portals appended at body end by overlay).
    function onDocInput(e) { onDialogInput(e); }
    function onDocChange(e) {
      var fileInp = e.target.getAttribute ? e.target.getAttribute('data-ticket-evidence-file') : null;
      if (fileInp != null) { handleEvidenceFile(e.target); return; }
      onDialogChange(e);
    }
    function handleEvidenceFile(input) {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file || !st.sel || st.busy) return;
      st.busy = true;
      if (detailHandle) detailHandle.setBody(detailBody());
      var img = '';
      try { img = URL.createObjectURL(file); } catch (e3) { img = ''; }
      API.addTimelineEvent(st.sel._uuid, { actor: ACTOR, action: '📎 ' + file.name, type: 'evidence', img: img })
        .then(function () { return refreshTimeline(); })
        .catch(function (e) { st.err = e && e.message ? e.message : String(e); })
        .finally(function () { st.busy = false; if (!st.disposed && detailHandle) detailHandle.setBody(detailBody()); });
    }

    return App.lib('lib/api.js').then(function (api) { API = api; return App.lib('lib/ticketing.js'); })
      .then(function (tkt) { TKT = tkt; fmtHM = (function () { try { return App.libSync('lib/format.js').fmtHM; } catch (e) { return fmtHM; } })(); return App.lib('lib/format.js'); })
      .then(function (f) { FMT = f; fmtHM = f.fmtHM; return Promise.all([App.lib('lib/alertMetrics.js'), App.lib('lib/esthinkData.js'), App.lib('lib/esthinkAlerts.js')]); })
      .then(function (libs) {
        AM = libs[0]; DATA = libs[1]; EST = libs[2];
        if (!TKT) throw new Error('lib/ticketing.js tidak termuat');
        myScope = TKT.myGroupScope(tenantId, myGroup);
        try { st.teamOptions = TKT.groupOptions(tenantId); } catch (e) { st.teamOptions = []; }
        el.addEventListener('click', onClick);
        el.addEventListener('input', onInput);
        el.addEventListener('change', onChange);
        el.addEventListener('keydown', onKeyDown);
        document.addEventListener('input', onDocInput);
        document.addEventListener('change', onDocChange);
        render();
        load();
        return function cleanup() {
          st.disposed = true;
          if (st.submitTimer) clearTimeout(st.submitTimer);
          el.removeEventListener('click', onClick);
          el.removeEventListener('input', onInput);
          el.removeEventListener('change', onChange);
          el.removeEventListener('keydown', onKeyDown);
          document.removeEventListener('input', onDocInput);
          document.removeEventListener('change', onDocChange);
          if (createHandle) { try { createHandle.close(); } catch (e) {} createHandle = null; }
          if (editHandle) { try { editHandle.close(); } catch (e) {} editHandle = null; }
          if (reassignHandle) { try { reassignHandle.close(); } catch (e) {} reassignHandle = null; }
          if (detailHandle) { try { detailHandle.close(); } catch (e) {} detailHandle = null; }
        };
      })
      .catch(function (e) {
        el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e && e.message ? e.message : e}</div>`);
        return function () {};
      });
  }

  window.TicketBoard = { mount: mount };
})();
