// Alert Center — port of HEAD:src/screens/AlertCenter.jsx to native HTML + Basecoat + plain JS.
// Libs: lib/api.js (DeviceAlerts, Tickets, Assets, AlertRules, nextCode),
// lib/ticketing.js (defaultTeamFor), lib/periode.js (getPeriode, asOfPeriod),
// lib/alertMetrics.js (metricDef). The a11y focus trap is provided by App.ui.modal.
App.page('alert-center', async function (el, ctx) {
  var h = App.h;
  var API = null, TKTN = null, PER = null, AM = null;
  try {
    API = await App.lib('lib/api.js');
    TKTN = await App.lib('lib/ticketing.js');
    PER = await App.lib('lib/periode.js');
    AM = await App.lib('lib/alertMetrics.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var icon = App.icon;
  var AS_OF = PER.asOfPeriod(PER.getPeriode());

  function alertHours(a) {
    if (!a || !a.started_at) return null;
    var t0 = new Date(a.started_at).getTime();
    var t1 = a.resolved_at ? new Date(a.resolved_at).getTime() : AS_OF.getTime();
    if (isNaN(t0) || isNaN(t1) || t1 < t0) return null;
    return (t1 - t0) / 3600000;
  }
  function fmtDur(hh) {
    if (hh == null) return '—';
    var total = Math.round(hh * 60), j = Math.floor(total / 60), m = total % 60;
    return j ? j + 'j ' + String(m).padStart(2, '0') + 'm' : m + 'm';
  }
  var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function fmtSingkat(iso) {
    var s = String(iso || '');
    if (s.length < 16) return '—';
    return s.slice(8, 10) + ' ' + (BULAN[Number(s.slice(5, 7)) - 1] || '') + ' ' + s.slice(11, 16);
  }
  function jam(iso) { return iso ? String(iso).slice(11, 16) : '—'; }

  var PILL = {
    critical: ['CRITICAL', 'var(--down)', 'var(--down-dim)'], warning: ['WARNING', 'var(--warn)', 'var(--warn-dim)'],
    info: ['INFO', 'var(--info)', 'var(--info-dim)'],
    firing: ['FIRING', 'var(--down)', 'var(--down-dim)'], ack: ['ACKNOWLEDGED', 'var(--warn)', 'var(--warn-dim)'],
    resolved: ['RESOLVED', 'var(--up)', 'var(--up-dim)'], planned: ['DALAM MAINTENANCE', 'var(--text-300)', 'var(--bg-overlay)'],
  };
  function pill(k) {
    var p = PILL[k] || [String(k || '').toUpperCase(), 'var(--text-300)', 'var(--bg-overlay)'];
    return h`<span style="font-size:10px;font-weight:700;letter-spacing:.04em;color:${p[1]};background:${p[2]};border:1px solid ${p[1]};border-radius:999px;padding:3px 10px;white-space:nowrap">${p[0]}</span>`;
  }

  function fromDB(a) {
    var hours = alertHours(a);
    var md = AM.metricDef(a.metric);
    return {
      _uuid: a.id, id: a.code, asset: a.asset_code, device: a.device, vendor: a.vendor, site: a.site,
      metric: a.metric, metricLabel: (md && md.label) || a.metric, row: a.metric_row || null,
      rule: a.rule_code || null, value: a.value, threshold: a.threshold, sev: a.severity, status: a.status,
      started: a.started_at, resolved: a.resolved_at, planned: !!a.planned,
      hours: hours, dur: fmtDur(hours), ack: a.acked_by || '—',
    };
  }

  var sevColor = { critical: 'var(--down)', warning: 'var(--warn)', info: 'var(--info)' };
  var SEV_GROUPS = [['critical', 'Critical'], ['warning', 'Warning'], ['info', 'Info']];
  var statusBadge = {
    firing: 'badge-critical', ack: 'badge-warn', resolved: 'badge-up',
  };
  var statusLabel = { firing: 'Firing', ack: 'Acknowledged', resolved: 'Resolved' };
  var TICKET_STAGE = {
    New: 'Baru', Open: 'Diterima', Acknowledged: 'Diterima', Progress: 'Dikerjakan', Investigating: 'Dikerjakan',
    'In Progress': 'Dikerjakan', Resolved: 'Menunggu Approval', 'Pending Approval': 'Menunggu Approval', Closed: 'Selesai',
  };
  var PIL_AKSI = 'border-radius:999px;font-size:10.5px;font-weight:700;padding:4px 12px;letter-spacing:.02em;display:inline-flex;align-items:center';

  var st = {
    tab: 'all', deviceFilter: null, sev: 'all',
    alerts: null, tickets: null, assets: [], rules: [],
    err: null, sel: null, busy: false, disposed: false,
  };
  if (ctx.params && ctx.params.device) { st.deviceFilter = String(ctx.params.device); }
  if (ctx.params && ctx.params._tab && ['all', 'firing', 'ack', 'resolved'].indexOf(ctx.params._tab) !== -1) st.tab = ctx.params._tab;

  var tenantId = ctx.tenantId || null;
  var autoRef = false;
  var detailHandle = null;

  function ruleNameMap() {
    var m = {};
    (st.rules || []).forEach(function (r) { m[r.code] = r.name; });
    return m;
  }
  function ruleLabel(code) {
    if (!code) return '—';
    var nm = ruleNameMap()[code];
    return nm ? code + ' · ' + nm : code;
  }
  function assetByNameMap() {
    var m = {};
    (st.assets || []).forEach(function (a) { m[a.name] = a; });
    return m;
  }
  function ticketByAlertMap() {
    var m = {};
    (st.tickets || []).forEach(function (t) {
      var mt = /^\[ALERT (.+?)\]/.exec(t.title || '');
      if (mt) m[mt[1]] = t.code;
    });
    return m;
  }
  function ticketByCodeMap() {
    var m = {};
    (st.tickets || []).forEach(function (t) { m[t.code] = t; });
    return m;
  }

  function load() {
    if (!tenantId || st.disposed) return;
    API.DeviceAlerts.list(tenantId)
      .then(function (d) {
        if (st.disposed) return;
        st.alerts = (d || []).map(fromDB);
        maybeAutoTicket();
        render();
      })
      .catch(function (e) { if (!st.disposed) { st.err = e && e.message ? e.message : String(e); render(); } });
  }
  function loadTickets() {
    if (!tenantId || st.disposed) return;
    API.Tickets.list(tenantId)
      .then(function (d) { if (!st.disposed) { st.tickets = d || []; maybeAutoTicket(); render(); } })
      .catch(function () { if (!st.disposed) { st.tickets = []; render(); } });
  }

  function maybeAutoTicket() {
    if (!tenantId || st.alerts === null || st.tickets === null || autoRef) return;
    var tmap = ticketByAlertMap();
    var missing = st.alerts.filter(function (a) { return a.sev === 'critical' && a.status !== 'resolved' && !a.planned && !tmap[a.id]; });
    if (!missing.length) return;
    autoRef = true;
    (async function () {
      try {
        for (var i = 0; i < missing.length; i++) {
          var a = missing[i];
          var code = await API.nextCode(tenantId, 'tickets', 'INC');
          await API.Tickets.create(tenantId, {
            code: code, priority: 'P0', status: 'Open',
            title: '[ALERT ' + a.id + '] ' + a.device + ' — ' + a.metricLabel,
            assignee: null, team: TKTN.defaultTeamFor(tenantId, 'IT'), asset: a.device, site: a.site,
            created_by: 'system',
            sla_breach: true, module: 'IT',
            description: 'Auto-generated dari alert ' + a.id + ' (aturan ' + ruleLabel(a.rule) + '). ' + a.metricLabel + (a.row ? ' ' + a.row : '') + ' = ' + a.value + ' (threshold ' + a.threshold + ').',
          });
        }
        loadTickets();
      } catch (e) {
        if (!st.disposed) { st.err = e && e.message ? e.message : String(e); render(); }
      } finally { autoRef = false; }
    })();
  }

  function filteredList(list) {
    return list.filter(function (a) {
      if (st.deviceFilter && a.device !== st.deviceFilter) return false;
      if (st.tab !== 'all' && a.status !== st.tab) return false;
      if (st.sev !== 'all' && a.sev !== st.sev) return false;
      return true;
    });
  }

  async function ack(a) {
    if (st.busy) return;
    st.busy = true; render();
    try {
      await API.DeviceAlerts.update(a._uuid, { status: 'ack', acked_by: 'Super Admin' });
      if (st.sel && st.sel._uuid === a._uuid) { st.sel = Object.assign({}, st.sel, { status: 'ack', ack: 'Super Admin' }); if (detailHandle) refreshDetail(); }
      load();
    } catch (e) {
      if (!st.disposed) { st.err = e && e.message ? e.message : String(e); render(); }
    } finally { st.busy = false; if (!st.disposed) render(); }
  }
  async function res(a) {
    if (st.busy) return;
    st.busy = true; render();
    try {
      await API.DeviceAlerts.update(a._uuid, { status: 'resolved' });
      if (st.sel && st.sel._uuid === a._uuid) { st.sel = Object.assign({}, st.sel, { status: 'resolved' }); if (detailHandle) refreshDetail(); }
      load();
    } catch (e) {
      if (!st.disposed) { st.err = e && e.message ? e.message : String(e); render(); }
    } finally { st.busy = false; if (!st.disposed) render(); }
  }

  function detailBodyHtml() {
    var sel = st.sel;
    if (!sel) return h``;
    var tByAlert = ticketByAlertMap();
    var tByCode = ticketByCodeMap();
    var tCode = tByAlert[sel.id];
    var tik = tCode ? tByCode[tCode] : null;
    var tiketOtomatis = sel.sev === 'critical' && !sel.planned;
    var tiketMenunggu = tiketOtomatis && !tCode;
    var pakaiTiket = !!tCode || tiketOtomatis;
    var riwayat = [
      [sel.started, 'Alert terbit · ' + sel.sev.charAt(0).toUpperCase() + sel.sev.slice(1)],
    ];
    if (tik) riwayat.push([tik.created_at, tiketOtomatis ? 'Tiket ' + tCode + ' dibuat otomatis' : 'Dieskalasi ke Ticketing · ' + tCode]);
    if (sel.ack !== '—') riwayat.push([null, 'Dikonfirmasi oleh ' + sel.ack]);
    if (sel.resolved) riwayat.push([sel.resolved, 'Resolved']);

    function box(label, v) {
      return h`<div style="background:var(--bg-overlay);border-radius:8px;padding:10px 12px;min-width:0"><div style="font-size:11.5px;color:var(--text-300);margin-bottom:3px">${label}</div><div style="font-size:13.5px;font-weight:700;color:var(--text-100);overflow-wrap:anywhere">${v == null ? '—' : v}</div></div>`;
    }
    return h`<div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span style="font-size:13px;font-weight:600;color:var(--text-200);margin-right:2px">${sel.id}</span>
        ${pill(sel.sev)}${pill(sel.status)}${sel.planned ? pill('planned') : ''}
      </div>
      <h2 style="font-size:21px;font-weight:700;color:var(--text-100);margin:4px 0 2px">${sel.device}</h2>
      <div style="font-size:12.5px;color:var(--text-300);margin-bottom:16px">${sel.vendor} · ${sel.site}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">
        ${box('Metrik', sel.row ? sel.metricLabel + ' · ' + sel.row : sel.metricLabel)}
        ${box('Nilai Saat Ini', sel.value)}
        ${box('Threshold', sel.threshold)}
        ${box('Mulai', fmtSingkat(sel.started))}
        ${box('Selesai', sel.resolved ? fmtSingkat(sel.resolved) : 'masih berlangsung')}
        ${box('Durasi', sel.dur)}
        ${box('Dikonfirmasi oleh', sel.ack)}
        ${box('Aturan', ruleLabel(sel.rule))}
        ${box('Aset', sel.asset || '—')}
      </div>
      ${pakaiTiket ? h`<div style="margin-top:12px;border:1px solid var(--cyan-glow);background:var(--cyan-dim);border-radius:8px;padding:10px 12px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <span style="font-size:12px;color:var(--text-300)">Tiket</span>
        ${tCode ? h`<button type="button" data-action="open-ticket-code" title="Buka detail tiket ${tCode}" style="background:none;border:none;padding:0;cursor:pointer;font-size:14px;font-weight:700;color:var(--cyan);text-decoration:underline;text-underline-offset:2px">${tCode}</button>
        ${tik ? h`<span style="font-size:11px;font-weight:600;color:var(--cyan);background:var(--bg-elevated);border-radius:999px;padding:2px 9px">${TICKET_STAGE[tik.status] || tik.status}</span>` : ''}
        <span style="margin-left:auto;font-size:12px;color:var(--text-300)">Petugas: ${(tik && tik.assignee) || 'Belum ditugaskan'}</span>` : h`<span style="font-size:12px;color:var(--text-300)">${st.tickets === null ? 'memuat…' : 'Tiket sedang dibuat…'}</span>`}
      </div>` : ''}
      <div style="margin-top:14px">
        <div style="font-size:12px;font-weight:700;color:var(--text-200);margin-bottom:4px">Riwayat</div>
        ${riwayat.map(function (r) {
          return h`<div style="display:flex;gap:10px;font-size:12px;color:var(--text-200);padding:2px 0"><span style="width:38px;color:var(--text-300);font-family:var(--font-mono);font-size:11px">${jam(r[0])}</span><span>${r[1]}</span></div>`;
        })}
      </div>
    </div>`;
  }

  function detailFooterHtml() {
    var sel = st.sel;
    if (!sel) return h``;
    var tByAlert = ticketByAlertMap();
    var tByCode = ticketByCodeMap();
    var tCode = tByAlert[sel.id];
    var tiketOtomatis = sel.sev === 'critical' && !sel.planned;
    var tiketMenunggu = tiketOtomatis && !tCode;
    var bulat = 'flex:1;height:44px;border-radius:999px;font-size:14px;font-weight:600;justify-content:center';
    return h`<button type="button" class="btn-outline" data-va3-action="cek-tiket" style="${bulat}" ${tiketMenunggu ? h`disabled title="Tiket sedang dibuat. Coba lagi sebentar."` : ''}>Cek Tiket</button>${sel.status === 'firing' ? h`<button type="button" class="btn-primary" data-va3-action="ack" style="${bulat}" ${st.busy ? h`disabled` : ''}>Acknowledge Alert</button>` : ''}${sel.status === 'ack' ? h`<button type="button" class="btn-primary" data-va3-action="resolve" style="${bulat}" ${st.busy ? h`disabled` : ''}>Mark Resolved</button>` : ''}`;
  }

  function refreshDetail() {
    if (!detailHandle || !st.sel) return;
    detailHandle.setBody(detailBodyHtml());
    if (detailHandle.setFooter) detailHandle.setFooter(detailFooterHtml());
  }

  function closeDetail() {
    st.sel = null;
    if (detailHandle) { var hh = detailHandle; detailHandle = null; hh.close(); }
    render();
  }

  function openDetail(a) {
    st.sel = a;
    render();
    if (detailHandle) { refreshDetail(); return; }
    detailHandle = App.ui.modal.open({
      title: 'Detail alert',
      width: 600,
      body: detailBodyHtml(),
      footer: detailFooterHtml(),
      onAction: function (act) {
        if (!st.sel) return;
        if (act === 'cek-tiket') {
          var sel = st.sel;
          var tCode = ticketByAlertMap()[sel.id];
          closeDetail();
          if (tCode) { ctx.navigate('ticket-all', { ticketCode: tCode }); return; }
          var abn = assetByNameMap()[sel.device] || {};
          ctx.navigate('ticket-all', {
            createFromAlert: {
              code: sel.id, sev: sel.sev, device: sel.device, vendor: sel.vendor, site: sel.site,
              asset: sel.asset || sel.device, assetType: abn.type || null,
              metricLabel: sel.row ? sel.metricLabel + ' · ' + sel.row : sel.metricLabel,
              value: sel.value, threshold: sel.threshold, rule: ruleLabel(sel.rule), started: sel.started,
            },
          });
        } else if (act === 'ack') { ack(st.sel); }
        else if (act === 'resolve') { res(st.sel); }
      },
      onClose: function () {
        detailHandle = null;
        if (st.sel) { st.sel = null; if (!st.disposed) render(); }
      },
    });
    var dlgEl = detailHandle.el;
    dlgEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-action="open-ticket-code"]') : null;
      if (!b) return;
      var tCode = ticketByAlertMap()[st.sel.id];
      closeDetail();
      if (tCode) ctx.navigate('ticket-all', { ticketCode: tCode });
    });
  }

  function render() {
    if (st.disposed) return;
    var list = st.alerts || [];
    var filtered = filteredList(list);
    var counts = {
      firing: list.filter(function (a) { return a.status === 'firing'; }).length,
      ack: list.filter(function (a) { return a.status === 'ack'; }).length,
      resolved: list.filter(function (a) { return a.status === 'resolved'; }).length,
    };
    var kpis = [
      { label: 'Critical Firing', val: list.filter(function (a) { return a.sev === 'critical' && a.status === 'firing'; }).length, c: 'c-down', color: 'var(--down)', t: 'firing', s: 'critical' },
      { label: 'Warning Firing', val: list.filter(function (a) { return a.sev === 'warning' && a.status === 'firing'; }).length, c: 'c-warn', color: 'var(--warn)', t: 'firing', s: 'warning' },
      { label: 'Info Firing', val: list.filter(function (a) { return a.sev === 'info' && a.status === 'firing'; }).length, c: 'c-cyan', color: 'var(--info)', t: 'firing', s: 'info' },
      { label: 'Acknowledged', val: counts.ack, c: 'c-up', color: 'var(--up)', t: 'ack', s: 'all' },
    ];
    var abn = assetByNameMap();
    var tByAlert = ticketByAlertMap();
    var tByCode = ticketByCodeMap();

    var tabBtns = [['all', 'Semua'], ['firing', 'Firing'], ['ack', 'Acknowledged'], ['resolved', 'Resolved']].map(function (pair) {
      var v = pair[0], l = pair[1];
      var on = st.tab === v;
      return h`<button type="button" data-action="alert-tab" data-tab="${v}" style="padding:11px 16px;background:transparent;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-family:var(--font-mono);transition:all var(--t-fast);margin-bottom:-1px">${l} ${v !== 'all' ? h`<span style="margin-left:4px;opacity:.7">(${counts[v] != null ? counts[v] : filtered.length})</span>` : ''}</button>`;
    });
    var sevBtns = ['all', 'critical', 'warning', 'info'].map(function (s) {
      return h`<button type="button" data-action="alert-sev" data-sev="${s}" class="${st.sev === s ? 'btn-sm-primary' : 'btn-sm-outline'}">${s === 'all' ? 'Semua' : s.charAt(0).toUpperCase() + s.slice(1)}</button>`;
    });

    var bodyRows = [];
    if (st.alerts !== null) {
      SEV_GROUPS.forEach(function (grp) {
        var sevKey = grp[0], sevLbl = grp[1];
        var group = filtered.filter(function (a) { return a.sev === sevKey; });
        if (!group.length) return;
        bodyRows.push(h`<tr aria-hidden="true"><td colspan="11" style="background:var(--bg-overlay);padding:6px 12px;border-top:1px solid var(--border-base)"><span style="font-family:var(--font-mono);font-size:10.5px;text-transform:uppercase;letter-spacing:.1em;color:${sevColor[sevKey]};font-weight:700">${sevLbl} <span style="color:var(--text-300);font-weight:400">· ${group.length}</span></span></td></tr>`);
        group.forEach(function (a) {
          var selOn = st.sel && st.sel._uuid === a._uuid;
          var tk = tByAlert[a.id];
          var tkStage = tk ? ((tByCode[tk] && (TICKET_STAGE[tByCode[tk].status] || tByCode[tk].status)) || '') : '';
          bodyRows.push(h`<tr data-action="alert-row" data-uuid="${a._uuid}" tabindex="0" aria-label="Buka detail alert ${a.device}" class="${selOn ? 'selected' : ''}" style="cursor:pointer">
            <td><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${a.id}</span></td>
            <td>
              <div style="font-weight:500;color:var(--text-100)">${a.device}</div>
              <div style="font-size:11px;color:var(--text-300)">${a.vendor}</div>
              ${abn[a.device] && abn[a.device].type ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:1px">${abn[a.device].type}</div>` : ''}
            </td>
            <td style="color:var(--text-200)">${a.site}</td>
            <td>
              <div style="font-weight:500;color:var(--text-100)">${a.metricLabel}${a.row ? h`<span style="color:var(--text-300);font-weight:400"> · ${a.row}</span>` : ''}</div>
              <div style="font-size:10.5px;color:var(--text-300);margin-top:1px">${ruleLabel(a.rule)}</div>
            </td>
            <td><span style="font-family:var(--font-mono);font-size:12px;color:${sevColor[a.sev] || 'var(--text-200)'};font-weight:700">${a.value}</span></td>
            <td><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${a.threshold}</span></td>
            <td><span class="badge badge-${a.sev === 'critical' ? 'critical' : a.sev === 'warning' ? 'warn' : 'info'}">${a.sev}</span></td>
            <td>${statusBadge[a.status] ? h`<span class="badge ${statusBadge[a.status]}">${statusLabel[a.status] || a.status}</span>` : ''}</td>
            <td style="font-family:var(--font-mono);font-size:11px">${a.dur}</td>
            <td data-stop>
              ${tk ? h`<button type="button" data-action="open-ticket" data-code="${tk}" title="Buka detail tiket ${tk}" style="background:none;border:none;padding:0;cursor:pointer;font-family:var(--font-mono);font-size:11px;color:var(--cyan);text-decoration:underline;text-underline-offset:2px">${tk}</button><div style="font-size:10.5px;color:var(--text-300);margin-top:1px;white-space:nowrap">${tkStage}${a.sev !== 'critical' ? ' · dari eskalasi' : ''}</div>` : h`<span style="color:var(--text-300)">—</span>`}
            </td>
            <td data-stop>
              <div style="display:flex;gap:6px;align-items:center">
                ${a.status === 'firing' ? h`<button type="button" class="btn-sm-primary" data-action="ack-alert" data-uuid="${a._uuid}" ${st.busy ? h`disabled` : ''} style="${PIL_AKSI};background:var(--bg-overlay);color:var(--text-200);border:1px solid var(--border-bright)">ACK</button>` : ''}
                ${a.status === 'ack' ? h`<button type="button" class="btn-sm-primary" data-action="resolve-alert" data-uuid="${a._uuid}" ${st.busy ? h`disabled` : ''} style="${PIL_AKSI};background:var(--up-dim);color:var(--up);border:1px solid var(--up)">RESOLVE</button>` : ''}
                <button type="button" class="btn-sm-primary" data-action="open-alert" data-uuid="${a._uuid}" aria-label="Detail alert ${a.id}" style="${PIL_AKSI};background:var(--bg-elevated);color:var(--text-100);border:1px solid var(--border-bright);gap:4px">${icon('Eye', 12)} Detail</button>
              </div>
            </td>
          </tr>`);
        });
      });
    }

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Alert Center</h1>
          <div class="page-sub">${counts.firing} aktif · ${counts.ack} dikonfirmasi · ${counts.resolved} selesai</div>
        </div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-sm-outline" data-action="refresh-alerts">${icon('RefreshCw', 13)} Refresh</button>
        </div>
      </div>

      <div class="g4 mb-4">
        ${kpis.map(function (k) {
          var active = st.tab === k.t && st.sev === k.s;
          return h`<div class="kpi ${k.c}" data-action="kpi-filter" data-tab="${k.t}" data-sev="${k.s}" role="button" tabindex="0" aria-label="Filter alert: ${k.label}" style="cursor:pointer;box-shadow:${active ? 'inset 0 0 0 2px ' + k.color : 'none'}">
            <div class="kpi-label">${k.label}</div>
            <div class="kpi-value" style="color:${k.color}">${k.val}</div>
            ${icon('Bell', 40, { class: 'kpi-icon' })}
          </div>`;
        })}
      </div>

      ${st.deviceFilter ? h`<div class="card p-[15px] gap-0" style="padding:9px 14px;margin-bottom:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <span style="font-size:12px;color:var(--text-300)">Menampilkan alert untuk perangkat</span>
        <span class="mono" style="font-size:12px;font-weight:700;color:var(--cyan)">${st.deviceFilter}</span>
        <span style="font-size:12px;color:var(--text-300)">· ${filtered.length} alert</span>
        <button type="button" class="btn-sm-ghost" data-action="clear-device-filter" style="font-size:11px;color:var(--cyan);margin-left:auto">Tampilkan semua perangkat</button>
      </div>` : ''}
      ${st.deviceFilter && filtered.length === 0 ? h`<div class="card p-[15px] gap-0" style="padding:12px 14px;margin-bottom:10px;font-size:12px;color:var(--text-300);line-height:1.6">
        Tidak ada alert untuk <span class="mono" style="color:var(--text-100)">${st.deviceFilter}</span>.
        Perangkat bisa berstatus bermasalah tanpa alert bila belum ada rule yang cocok di Alert Rules —
        status berasal dari pemeriksaan sistem, alert berasal dari rule.
      </div>` : ''}

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="display:flex;align-items:center;gap:0;border-bottom:1px solid var(--border-dim);padding:0 16px;flex-wrap:wrap">
          <div style="display:flex">${tabBtns}</div>
          <div style="margin-left:auto;display:flex;gap:8px;padding:8px 0;flex-wrap:wrap">${sevBtns}</div>
        </div>
        <div style="overflow-x:auto">
          <div class="table-container"><table class="table dtable">
            <thead>
              <tr>
                <th>ID</th><th>Perangkat</th><th>Site</th><th>Metrik</th>
                <th>Nilai</th><th>Threshold</th><th>Severity</th><th>Status</th>
                <th>Durasi</th><th>Tiket</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${st.alerts === null ? h`<tr><td colspan="11" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat…'}</td></tr>` : ''}
              ${st.alerts !== null && filtered.length === 0 ? h`<tr><td colspan="11" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Tidak ada alert.</td></tr>` : ''}
              ${bodyRows}
            </tbody>
          </table></div>
        </div>
      </div>
    </div>`);
  }

  function findAlert(uuid) {
    return (st.alerts || []).find(function (a) { return String(a._uuid) === String(uuid); }) || null;
  }

  function onClick(e) {
    var t = e.target;
    var closest = function (sel) { return t.closest ? t.closest(sel) : null; };
    var stopCell = closest('td[data-stop]');
    var openTicket = closest('[data-action="open-ticket"]');
    if (openTicket) {
      e.stopPropagation();
      ctx.navigate('ticket-all', { ticketCode: openTicket.getAttribute('data-code') });
      return;
    }
    if (!stopCell || (t.closest && t.closest('[data-action="open-alert"]') && e.target.closest('[data-action="open-alert"]') === stopCell.querySelector('[data-action="open-alert"]'))) {
      // fall through for action buttons inside stop cell
    }
    var actBtn = closest('[data-action="ack-alert"],[data-action="resolve-alert"],[data-action="open-alert"]');
    if (actBtn) {
      var a = findAlert(actBtn.getAttribute('data-uuid'));
      if (!a) return;
      var act = actBtn.getAttribute('data-action');
      if (act === 'ack-alert') { ack(a); return; }
      if (act === 'resolve-alert') { res(a); return; }
      openDetail(a); return;
    }
    if (stopCell) return;

    var kpi = closest('[data-action="kpi-filter"]');
    if (kpi) {
      var kt = kpi.getAttribute('data-tab'), ks = kpi.getAttribute('data-sev');
      var active = st.tab === kt && st.sev === ks;
      if (active) { st.tab = 'all'; st.sev = 'all'; } else { st.tab = kt; st.sev = ks; }
      render(); return;
    }
    var tabBtn = closest('[data-action="alert-tab"]');
    if (tabBtn) { st.tab = tabBtn.getAttribute('data-tab'); render(); return; }
    var sevBtn = closest('[data-action="alert-sev"]');
    if (sevBtn) { st.sev = sevBtn.getAttribute('data-sev'); render(); return; }
    var refresh = closest('[data-action="refresh-alerts"]');
    if (refresh) { load(); return; }
    var clearDev = closest('[data-action="clear-device-filter"]');
    if (clearDev) { st.deviceFilter = null; render(); return; }
    var row = closest('[data-action="alert-row"]');
    if (row) {
      var ra = findAlert(row.getAttribute('data-uuid'));
      if (!ra) return;
      if (st.sel && st.sel._uuid === ra._uuid) closeDetail();
      else openDetail(ra);
      return;
    }
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var act = t.getAttribute('data-action');
    if (act === 'kpi-filter') {
      e.preventDefault();
      var active = st.tab === t.getAttribute('data-tab') && st.sev === t.getAttribute('data-sev');
      if (active) { st.tab = 'all'; st.sev = 'all'; } else { st.tab = t.getAttribute('data-tab'); st.sev = t.getAttribute('data-sev'); }
      render(); return;
    }
    if (act === 'alert-row') {
      e.preventDefault();
      var a = findAlert(t.getAttribute('data-uuid'));
      if (!a) return;
      if (st.sel && st.sel._uuid === a._uuid) closeDetail(); else openDetail(a);
    }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKey);

  load(); loadTickets();
  if (tenantId) {
    API.Assets.list(tenantId).then(function (d) { if (!st.disposed) { st.assets = d || []; render(); } }).catch(function () {});
    API.AlertRules.list(tenantId).then(function (d) { if (!st.disposed) { st.rules = d || []; render(); } }).catch(function () {});
  }
  render();

  return function () {
    st.disposed = true;
    if (detailHandle) { var hh = detailHandle; detailHandle = null; try { hh.close(); } catch (e) {} }
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKey);
  };
});
