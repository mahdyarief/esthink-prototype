// Maintenance Schedule — port of HEAD:src/screens/MaintenanceSchedule.jsx plus the
// maintenance-window part of HEAD:src/screens/AlertRules.jsx (view="maintenance").
// Libs: lib/api.js (Assets, Vehicles, Maintenance, nextCode), lib/bldOps.js
// (PM_BASIS, PM_STATUS_META, daysUntil, today, bldThreshold, WorkOrders),
// lib/bldSystems.js (loadBldSystems), lib/bldTickets.js (syncWorkOrdersToTickets),
// lib/maintSchedule.js (PM_MODULES, H_MINUS, moduleLabel, licensedModules, loadPlans,
// addPlan, updatePlan, removePlan, planStatus, ticketDate, syncPmTickets, windowStatus,
// windowTicketDate), lib/format.js (fmtDateTime), lib/finance.js (idr).
App.page('maint-schedule', async function (el, ctx) {
  var h = App.h;
  var icon = App.icon;
  var API = null, BLD = null, SYS = null, BT = null, MS = null, FMT = null, FIN = null;
  try {
    API = await App.lib('lib/api.js');
    BLD = await App.lib('lib/bldOps.js');
    SYS = await App.lib('lib/bldSystems.js');
    BT = await App.lib('lib/bldTickets.js');
    MS = await App.lib('lib/maintSchedule.js');
    FMT = await App.lib('lib/format.js');
    FIN = await App.lib('lib/finance.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var fmtDateTime = FMT.fmtDateTime;
  var idr = FIN.idr;
  var PM_BASIS = BLD.PM_BASIS, PM_STATUS_META = BLD.PM_STATUS_META;
  var daysUntil = BLD.daysUntil, today = BLD.today, bldThreshold = BLD.bldThreshold;
  var PM_MODULES = MS.PM_MODULES, H_MINUS = MS.H_MINUS;
  var moduleLabel = MS.moduleLabel, licensedModules = MS.licensedModules;
  var loadPlans = MS.loadPlans, addPlan = MS.addPlan, updatePlan = MS.updatePlan, removePlan = MS.removePlan;
  var planStatus = MS.planStatus, ticketDate = MS.ticketDate, syncPmTickets = MS.syncPmTickets;
  var windowStatus = MS.windowStatus, windowTicketDate = MS.windowTicketDate;

  var tenantId = ctx.tenantId || null;
  var allowed = (ctx.state && ctx.state.allowed) || null;
  var authUser = (ctx.state && ctx.state.auth) || null;
  var aktor = (authUser && (authUser.name || authUser.email)) || 'Pengguna';
  var product = (ctx.state && ctx.state.shell) || null;
  var lockedModule = (ctx && ctx.lockedModule) || null; // set by bld-maintenance ('Building'); null = all modules

  var modules = licensedModules(allowed).filter(function (m) { return !lockedModule || m === lockedModule; });
  var MOD_C = { IT: 'var(--cyan)', Fleet: '#a855f7', Building: '#f59e0b' };
  var TICKET_LABEL = { New: 'Baru', Acknowledged: 'Diterima', 'In Progress': 'Dikerjakan', 'Pending Approval': 'Menunggu approval', Closed: 'Selesai', Open: 'Baru' };
  function fmtTgl(d) { return d ? new Date(d + 'T00:00:00+07:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; }
  var EMPTY = { module: 'IT', asset: '', assetName: '', task: '', basis: 'Tanggal', interval: '30 hari', last: '', next: '', vendor: '', blockIfOverdue: false };

  // ── Maintenance Window constants (AlertRules view="maintenance") ──
  var MODUL_MW = [
    { key: 'IT', label: 'IT Infrastructure', semua: 'Semua Aset IT', satuan: 'Aset' },
    { key: 'FLEET', label: 'Fleet & Vehicle', semua: 'Semua Armada', satuan: 'Kendaraan' },
  ];
  var STATUS_MW = {
    upcoming: { label: 'Terjadwal', cls: 'badge-info' },
    ongoing: { label: 'Berlangsung', cls: 'badge-warn' },
    overdue: { label: 'Perlu Ditutup', cls: 'badge-critical' },
    completed: { label: 'Selesai', cls: '' },
    cancelled: { label: 'Dibatalkan', cls: '' },
  };
  var AKSI_MW = {
    upcoming: ['edit', 'hapus'],
    ongoing: ['selesaikan', 'edit', 'batalkan'],
    overdue: ['selesaikan', 'edit', 'batalkan'],
    completed: [],
    cancelled: [],
  };
  function bolehMw(m, aksi) { return (AKSI_MW[windowStatus(m)] || []).indexOf(aksi) !== -1; }
  var LABEL_TIKET = TICKET_LABEL;
  function modulDari(m) { return (m && m.module) || (m && m.scope === 'Armada' ? 'FLEET' : 'IT'); }
  function riwayatMw(m) {
    var hh = (Array.isArray(m.history) && m.history.length) ? m.history
      : [{ type: 'created', ts: m.created_at || m.from_ts, actor: m.created_by || '—' }];
    return hh.slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });
  }
  function selisihTeks(nyata, rencana) {
    var d = Number(nyata) - Number(rencana);
    if (d === 0) return 'tepat anggaran';
    return (d > 0 ? '+' : '−') + idr(Math.abs(d));
  }
  function tglLokal(d) {
    var x = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(x.getTime())) return '';
    var p = function (n) { return String(n).padStart(2, '0'); };
    return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate());
  }
  function jamLokal(d) {
    var x = d instanceof Date ? d : new Date(d);
    var p = function (n) { return String(n).padStart(2, '0'); };
    return tglLokal(x) + 'T' + p(x.getHours()) + ':' + p(x.getMinutes());
  }
  function selisihHari(a, b) { return Math.round((Date.parse(a + 'T00:00:00') - Date.parse(b + 'T00:00:00')) / 864e5); }
  function mwFromDB(m) { return Object.assign({}, m, { _uuid: m.id, id: m.code, from: fmtDateTime(m.from_ts), to: fmtDateTime(m.to_ts) }); }
  function sourceNote(text) {
    return h`<div style="font-size:10.5px;color:var(--text-300);font-style:italic;margin-top:8px;line-height:1.45">Sumber: ${text}</div>`;
  }

  var st = {
    filter: 'all', plans: [], tickets: {}, masters: { IT: [], Fleet: [], Building: [] },
    msg: '', busy: false, disposed: false,
    mw: null, mwErr: null, mwTickets: {}, mwBusy: false,
    masterIT: [], masterFleet: [],
  };
  var timers = [];
  var pmHandle = null, pmConfirmHandle = null, mwHandle = null, tutupHandle = null, batalHandle = null, hapusHandle = null, detailHandle = null;
  var pmForm = null, pmConfirm = null;
  var mwForm = null, mwEditId = null, mwAsal = null, mwErrMsg = null;
  var tutup = null, tutupF = null, tutupErr = null;
  var batal = null, batalAlasan = '', batalErr = null;
  var hapusMw = null;

  function flash(t) {
    st.msg = t;
    var tm = setTimeout(function () { st.msg = ''; if (!st.disposed) render(); }, 6000);
    timers.push(tm);
  }

  function sync(announce) {
    if (announce === undefined) announce = true;
    if (!tenantId || !modules.length || st.disposed) return Promise.resolve();
    st.busy = true; render();
    return syncPmTickets(tenantId, modules).then(function (res) {
      if (st.disposed) return;
      st.plans = loadPlans(tenantId, modules);
      st.tickets = res.tickets || {};
      st.mwTickets = res.windows || {};
      st.busy = false;
      render();
      if (!announce) return;
      var parts = [];
      if (res.created && res.created.length) parts.push(res.created.length + ' tiket PM dibuat otomatis: ' + res.created.join(', '));
      if (res.rolled && res.rolled.length) parts.push(res.rolled.length + ' jadwal digeser ke siklus berikutnya karena tiketnya sudah selesai');
      if (res.error && !parts.length) parts.push('Ticketing tidak bisa dihubungi (' + res.error + '); tiket otomatis ditunda');
      if (parts.length) flash(parts.join(' · '));
    }).catch(function () { st.busy = false; if (!st.disposed) render(); });
  }
  function muatUlangMw(id) {
    return API.Maintenance.list(tenantId).then(function (d) {
      if (st.disposed) return;
      var all = (d || []).map(mwFromDB);
      st.mw = all;
      if (id && st.detailUuid) {
        var cur = all.find(function (x) { return x._uuid === id; });
        if (cur) st.detailUuid = cur._uuid;
      }
      render();
      if (detailHandle && st.detailUuid) {
        var cur2 = all.find(function (x) { return x._uuid === st.detailUuid; });
        if (cur2) { detailHandle.setBody(detailBody(cur2)); if (detailHandle.setFooter) detailHandle.setFooter(detailFooter(cur2)); }
        else closeDetail();
      }
    }).catch(function (e) { st.mwErr = e.message; st.err = e.message; if (!st.disposed) render(); });
  }
  function syncMwTickets() {
    if (!tenantId || st.mw === null) return;
    syncPmTickets(tenantId, licensedModules(allowed)).then(function (r) {
      if (!st.disposed) { st.mwTickets = r.windows || {}; render(); }
    }).catch(function () {});
  }

  function loadMastersNeedsMw() {
    var showWindows = !lockedModule || lockedModule !== 'Building';
    var hasMwModule = modules.indexOf('IT') !== -1 || modules.indexOf('Fleet') !== -1;
    return showWindows && hasMwModule && product !== 'esthink';
  }

  function initLoad() {
    if (!tenantId || st.disposed) return;
    st.plans = loadPlans(tenantId, modules);
    render();
    if (modules.indexOf('IT') !== -1) {
      API.Assets.list(tenantId).then(function (r) {
        if (st.disposed) return;
        st.masters.IT = (r || []).map(function (a) { return { value: a.code, label: [a.code, a.name].filter(Boolean).join(' · '), sub: a.type || '', name: [a.name, a.type].filter(Boolean).join(' · ') }; });
        st.masterIT = (r || []).map(function (a) { return { code: a.code, name: [a.name, a.type].filter(Boolean).join(' · ') }; });
        render();
      }).catch(function () {});
    }
    if (modules.indexOf('Fleet') !== -1) {
      API.Vehicles.list(tenantId).then(function (r) {
        if (st.disposed) return;
        st.masters.Fleet = (r || []).map(function (v) { return { value: v.code, label: [v.code, v.plate].filter(Boolean).join(' · '), sub: v.type || '', name: [v.plate, v.type].filter(Boolean).join(' · ') }; });
        st.masterFleet = (r || []).map(function (v) { return { code: v.code, name: [v.plate, v.brand, v.model].filter(Boolean).join(' · ') }; });
        render();
      }).catch(function () {});
    }
    if (modules.indexOf('Building') !== -1) {
      st.masters.Building = SYS.loadBldSystems(tenantId).map(function (s) { return { value: s.code, label: [s.code, s.name].filter(Boolean).join(' · '), sub: s.type || '', name: [s.name, s.type].filter(Boolean).join(' · ') }; });
      BT.syncWorkOrdersToTickets(tenantId, BLD.WorkOrders.load(tenantId)).catch(function () {});
    }
    if (loadMastersNeedsMw()) {
      API.Maintenance.list(tenantId).then(function (d) {
        if (st.disposed) return;
        st.mw = (d || []).map(mwFromDB);
        render();
        syncMwTickets();
      }).catch(function (e) { st.mw = []; st.mwErr = e.message; st.err = e.message; render(); });
    }
    sync(false);
  }

  function derived() {
    var shown = st.plans.filter(function (p) { return st.filter === 'all' || p.module === st.filter; });
    function stOf(p) { return planStatus(p, tenantId); }
    var due = shown.filter(function (p) { return stOf(p) === 'due'; });
    var overdue = shown.filter(function (p) { return stOf(p) === 'overdue'; });
    var openTickets = shown.filter(function (p) { return st.tickets[p.key] && st.tickets[p.key].status !== 'Closed'; });
    var blocked = overdue.filter(function (p) { return p.blockIfOverdue; });
    return { shown: shown, due: due, overdue: overdue, openTickets: openTickets, blocked: blocked, stOf: stOf };
  }
  function subOf(p) {
    var list = st.masters[p.module] || [];
    var found = list.find(function (o) { return o.value === p.asset; });
    return (found && found.name) || p.assetName || '';
  }

  // ── PM form modal ──
  function pmCanSave() { return !!(pmForm && pmForm.asset && String(pmForm.task || '').trim() && pmForm.next && String(pmForm.interval || '').trim()); }
  function pmField(label, control, wide) {
    return h`<label style="display:flex;flex-direction:column;gap:6px;${wide ? 'grid-column:1 / -1;' : ''}"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control}</label>`;
  }
  function optSel(cur, v, label) { return h`<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${label != null ? label : v}</option>`; }
  function pmBody() {
    var f = pmForm;
    if (!f) return h``;
    var satuan = (PM_MODULES.find(function (m) { return m.key === f.module; }) || {}).satuan || 'Aset';
    var assetOpts = (st.masters[f.module] || []);
    var assetField;
    if (assetOpts.length) {
      assetField = h`<select class="select w-full" data-pm-field="asset" aria-label="${satuan}">${[optSel(f.asset, '', '— cari dan pilih —')].concat(assetOpts.map(function (o) { return optSel(f.asset, o.value, o.label); }))}</select>`;
    } else {
      assetField = h`<select class="select w-full" data-pm-field="asset" aria-label="${satuan}"><option value="">Tidak ada yang cocok</option></select>`;
    }
    var ticketNote = f.next
      ? 'Tiket dibuat otomatis pada ' + fmtTgl(ticketDate(f)) + ' (' + H_MINUS + ' hari sebelum jatuh tempo)' + (daysUntil(f.next) != null && daysUntil(f.next) <= H_MINUS ? ', yaitu langsung saat jadwal ini disimpan' : '') + '.'
      : 'Tiket dibuat otomatis ' + H_MINUS + ' hari sebelum jatuh tempo.';
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${pmField('Modul', h`<select class="select w-full" data-pm-field="module" aria-label="Modul"${(f._edit || modules.length === 1) ? ' disabled' : ''}>${modules.map(function (m) { return optSel(f.module, m, moduleLabel(m)); })}</select>`)}
      ${pmField(satuan, assetField)}
      ${pmField('Pekerjaan', h`<input class="input" data-pm-field="task" value="${f.task}" placeholder="cth. Servis berkala, pembaruan firmware">`, true)}
      ${pmField('Basis jadwal', h`<select class="select w-full" data-pm-field="basis" aria-label="Basis jadwal">${PM_BASIS.map(function (b) { return optSel(f.basis, b); })}</select>`)}
      ${pmField('Interval', h`<input class="input" data-pm-field="interval" placeholder="cth. 90 hari" value="${f.interval}">`)}
      ${pmField('Terakhir dilakukan', h`<input class="input" data-pm-field="last" type="date" value="${f.last}" max="${today()}">`)}
      ${pmField('Jatuh tempo berikutnya', h`<input class="input" data-pm-field="next" type="date" value="${f.next}">`)}
      ${pmField('Pelaksana / vendor', h`<input class="input" data-pm-field="vendor" value="${f.vendor}" placeholder="">`, true)}
      ${f.module === 'Building' ? h`<label style="grid-column:1 / -1;display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200)"><input class="input" data-pm-field="blockIfOverdue" type="checkbox" style="width:auto;flex:none"${f.blockIfOverdue ? ' checked' : ''}> Blokir penggunaan/reservasi bila terlambat (lift, proteksi kebakaran)</label>` : ''}
      <div style="grid-column:1 / -1;font-size:10.5px;color:var(--text-300);line-height:1.5">${ticketNote}</div>
    </div>`;
  }
  function pmFooter() {
    return h`<button type="button" class="btn-sm-outline" data-va3-action="pm-cancel">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="pm-save"${pmCanSave() ? '' : ' disabled'}>Simpan</button>`;
  }
  function setBodyKeepFocus(handle, body, footer) {
    // setBody replaces the DOM (would drop the caret); restore focus/selection after.
    if (!handle) return;
    var ae = document.activeElement;
    var sel = null, pos = null;
    if (ae && handle.el.contains(ae) && ae.tagName === 'INPUT') {
      sel = ae.getAttribute('data-mw-field') || ae.getAttribute('data-pm-field') || ae.getAttribute('data-tutup-field') || ae.getAttribute('data-batal-field');
      try { pos = ae.selectionStart; } catch (e) {}
    }
    handle.setBody(body);
    if (handle.setFooter && footer) handle.setFooter(footer);
    if (sel) {
      var attr = ae.getAttribute('data-mw-field') ? 'data-mw-field' : ae.getAttribute('data-pm-field') ? 'data-pm-field' : ae.getAttribute('data-tutup-field') ? 'data-tutup-field' : 'data-batal-field';
      var inp = handle.el.querySelector('[' + attr + '="' + sel + '"]');
      if (inp && inp.tagName === 'INPUT') { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (e) {} }
    }
  }

  function refreshPm() {
    if (!pmHandle) return;
    setBodyKeepFocus(pmHandle, pmBody(), pmFooter());
  }
  function closePm() { if (pmHandle) { var x = pmHandle; pmHandle = null; pmForm = null; x.close(); } }
  function openPm(form) {
    pmForm = form;
    var title = form._edit ? 'Edit Jadwal PM — ' + form._edit.code : 'Tambah Jadwal PM';
    pmHandle = App.ui.modal.open({
      title: title, width: 620, body: pmBody(), footer: pmFooter(),
      onAction: function (a) { if (a === 'pm-cancel') closePm(); else if (a === 'pm-save') savePm(); },
      onClose: function () { pmHandle = null; pmForm = null; },
    });
    pmHandle.el.addEventListener('change', onPmChange);
    pmHandle.el.addEventListener('input', onPmChange);
  }
  function onPmChange(e) {
    var c = e.target;
    if (!c || !c.getAttribute || !pmForm) return;
    var k = c.getAttribute('data-pm-field');
    if (!k) return;
    if (c.type === 'checkbox') pmForm[k] = c.checked;
    else if (k === 'module') { pmForm.module = c.value; pmForm.asset = ''; pmForm.blockIfOverdue = false; }
    else pmForm[k] = c.value;
    if (k === 'module' || k === 'next' || c.type === 'date' || c.type === 'checkbox') refreshPm();
    else if (pmHandle) { var btn = pmHandle.el.querySelector('[data-va3-action="pm-save"]'); if (btn) btn.disabled = !pmCanSave(); }
  }
  function savePm() {
    if (!pmCanSave() || !pmForm) return;
    var f = Object.assign({}, pmForm);
    var edit = f._edit;
    delete f._edit; delete f.key; delete f.id; delete f.code;
    var list = st.masters[f.module] || [];
    var found = list.find(function (o) { return o.value === f.asset; });
    f.assetName = (found && found.name) || f.assetName || '';
    if (edit) updatePlan(tenantId, edit, f); else addPlan(tenantId, f);
    closePm();
    sync(true);
  }
  function openAdd() { openPm(Object.assign({}, EMPTY, { module: st.filter !== 'all' ? st.filter : modules[0], last: today() })); }
  function openEdit(p) { openPm(Object.assign({}, EMPTY, p, { _edit: p })); }

  function closePmConfirm() { if (pmConfirmHandle) { var x = pmConfirmHandle; pmConfirmHandle = null; x.close(); } }
  function openPmConfirm(p) {
    pmConfirm = p;
    var t = st.tickets[p.key];
    var body = h`<div style="font-size:12px;color:var(--text-200);line-height:1.6">Jadwal <b>${p.task}</b> untuk ${p.asset} dihapus dan tidak lagi membuat tiket otomatis.${t ? ' Tiket ' + t.code + ' yang sudah dibuat tetap ada di Ticketing.' : ''}</div>`;
    pmConfirmHandle = App.ui.modal.open({
      title: 'Hapus jadwal ' + p.code + '?', width: 440, body: body,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="pm-confirm-cancel">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="pm-confirm-save">Hapus</button>`,
      onAction: function (a) {
        if (a === 'pm-confirm-cancel') closePmConfirm();
        else if (a === 'pm-confirm-save') { removePlan(tenantId, pmConfirm); closePmConfirm(); pmConfirm = null; st.plans = loadPlans(tenantId, modules); render(); }
      },
      onClose: function () { pmConfirmHandle = null; pmConfirm = null; },
    });
  }

  // ── Maintenance window modals ──
  function mwKunci() { return !!mwAsal && windowStatus(mwAsal) !== 'upcoming'; }
  function mwModulAktif() { return MODUL_MW.find(function (m) { return m.key === mwForm.module; }) || MODUL_MW[0]; }
  function mwDaftarTarget() { return mwForm.module === 'FLEET' ? st.masterFleet : st.masterIT; }
  function mwField(label, control, wide) {
    return h`<div class="form-group"${wide ? '' : ''} style="${wide ? 'grid-column:1 / -1;' : ''}"><label class="form-label" style="display:block;margin-bottom:5px">${label}</label>${control}</div>`;
  }
  function mwBody() {
    var f = mwForm, aktif = mwModulAktif(), kunci = mwKunci();
    var daftar = mwDaftarTarget();
    var targetOpts = [optSel(f.target, '', '— pilih ' + aktif.satuan.toLowerCase() + ' —'), optSel(f.target, '__SEMUA__', aktif.semua)].concat(
      daftar.map(function (t) { return optSel(f.target, t.code, t.code === t.name ? t.name : t.code + ' · ' + t.name); }));
    var minSelesai = kunci && mwAsal ? jamLokal(new Date(Math.max(Date.now(), new Date(mwAsal.to_ts).getTime()))) : '';
    return h`<div>
      ${kunci ? h`<div style="font-size:11.5px;color:var(--text-200);line-height:1.55;margin-bottom:12px;padding:8px 10px;border-radius:6px;background:var(--bg-overlay);border:1px solid var(--border-base)">Jadwal ini ${windowStatus(mwAsal) === 'overdue' ? 'sudah lewat dari waktu selesai' : 'sedang berlangsung'} — hanya waktu <b>Selesai</b> yang bisa dimundurkan untuk memperpanjang maintenance. Alert aset tetap dibungkam sampai waktu baru.</div>` : ''}
      <div class="form-group" style="margin-bottom:12px"><label class="form-label" style="display:block;margin-bottom:5px">Nama</label><input class="input" data-mw-field="name" aria-label="Nama" value="${f.name}"${kunci ? ' disabled' : ''} placeholder="Contoh: Upgrade Firmware Core Switch"></div>
      <div class="form-row" style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:12px">
        <div class="form-group"><label class="form-label" style="display:block;margin-bottom:5px">Modul</label><select class="select w-full" data-mw-field="module" aria-label="Modul"${kunci ? ' disabled' : ''}>${MODUL_MW.map(function (m) { return optSel(f.module, m.key, m.label); })}</select></div>
        <div class="form-group"><label class="form-label" style="display:block;margin-bottom:5px">${aktif.satuan}</label><select class="select w-full" data-mw-field="target" aria-label="${aktif.satuan}"${kunci ? ' disabled' : ''}>${targetOpts}</select></div>
      </div>
      <div style="font-size:10.5px;color:var(--text-300);margin-top:-6px;margin-bottom:10px;line-height:1.55">Daftar diambil dari ${f.module === 'FLEET' ? 'Fleet Registry' : 'Asset Registry'}. Biarkan pada <b>${aktif.semua}</b> untuk pekerjaan yang tidak menempel pada satu aset.</div>
      <div class="form-group" style="margin-bottom:12px"><label class="form-label" style="display:block;margin-bottom:5px">Perkiraan Biaya (Rp) — opsional</label><input class="input" data-mw-field="budget" type="number" min="0" aria-label="Perkiraan Biaya" value="${f.budget}"${kunci ? ' disabled' : ''} placeholder="mis. 4500000"><div style="font-size:10.5px;color:var(--text-300);margin-top:5px;line-height:1.55">Info pembanding saja, tidak dijumlahkan. Biaya yang masuk Dashboard Finansial dicatat saat Selesaikan.${f.module === 'FLEET' && f.target ? ' Untuk satu kendaraan, angkanya harus sama dengan perkiraan biaya di Fleet Registry — keduanya merujuk pekerjaan yang sama.' : ''}</div></div>
      <div class="form-row" style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:12px">
        <div class="form-group"><label class="form-label" style="display:block;margin-bottom:5px">Mulai (WIB)</label><input class="input" data-mw-field="from" type="datetime-local" aria-label="Mulai" value="${f.from}"${kunci ? ' disabled' : ''}></div>
        <div class="form-group"><label class="form-label" style="display:block;margin-bottom:5px">Selesai (WIB)</label><input class="input" data-mw-field="to" type="datetime-local" aria-label="Selesai" value="${f.to}"${minSelesai ? ' min="' + minSelesai + '"' : ''}></div>
      </div>
      ${kunci ? h`<div class="form-group"><label class="form-label" style="display:block;margin-bottom:5px">Alasan Perpanjangan</label><input class="input" data-mw-field="reason" aria-label="Alasan Perpanjangan" value="${f.reason || ''}" placeholder="mis. Menunggu sparepart dari vendor"><div style="font-size:10.5px;color:var(--text-300);margin-top:5px">Tampil di panel Detail jadwal (Riwayat).</div></div>` : ''}
      ${mwErrMsg ? h`<div role="alert" style="font-size:11.5px;color:var(--down);line-height:1.5;margin-top:10px">${mwErrMsg}</div>` : ''}
    </div>`;
  }
  function mwFooter() {
    var label = mwKunci() ? 'Perpanjang' : (mwEditId ? 'Simpan Perubahan' : 'Jadwalkan');
    return h`<button type="button" class="btn-sm-outline" data-va3-action="mw-cancel">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="mw-save"${st.mwBusy ? ' disabled' : ''}>${icon('Calendar', 13)} ${st.mwBusy ? 'Menyimpan…' : label}</button>`;
  }
  function refreshMw() { if (!mwHandle) return; setBodyKeepFocus(mwHandle, mwBody(), mwFooter()); }
  function closeMw() { if (mwHandle) { var x = mwHandle; mwHandle = null; x.close(); } }
  function openMwModal() {
    mwHandle = App.ui.modal.open({
      title: mwEditId ? 'Edit Maintenance Window' : 'Jadwalkan Maintenance Window', width: 560,
      body: mwBody(), footer: mwFooter(),
      onAction: function (a) { if (a === 'mw-cancel') closeMw(); else if (a === 'mw-save') submitMw(); },
      onClose: function () { mwHandle = null; },
    });
    mwHandle.el.addEventListener('change', onMwChange);
    mwHandle.el.addEventListener('input', onMwChange);
  }
  function onMwChange(e) {
    var c = e.target;
    if (!c || !c.getAttribute || !mwForm) return;
    var k = c.getAttribute('data-mw-field');
    if (!k) return;
    mwForm[k] = c.value;
    mwErrMsg = null;
    if (k === 'module' || k === 'target') refreshMw();
    else refreshMwErr();
  }
  function refreshMwErr() { refreshMw(); }
  function openMwCreate() {
    mwAsal = null; mwEditId = null;
    mwForm = { name: '', module: 'IT', target: '', from: '', to: '', budget: '' };
    mwErrMsg = null; openMwModal();
  }
  function openMwEdit(m) {
    mwAsal = m; mwEditId = m._uuid;
    mwForm = {
      name: m.name, module: modulDari(m), target: m.target_code || '__SEMUA__',
      from: m.from_ts ? jamLokal(m.from_ts) : '', to: m.to_ts ? jamLokal(m.to_ts) : '',
      budget: m.budget_idr != null ? m.budget_idr : '', reason: '',
    };
    mwErrMsg = null; openMwModal();
  }
  function submitMw() {
    if (st.mwBusy || !mwForm) return;
    function toIso(v) { return (v && v.length === 16) ? v + ':00+07:00' : v; }
    if (mwKunci()) {
      if (!mwForm.to) { mwErrMsg = 'Waktu selesai wajib diisi'; refreshMw(); return; }
      var baru = new Date(toIso(mwForm.to)).getTime();
      if (baru <= Date.now()) { mwErrMsg = 'Selesai tidak boleh lebih awal dari waktu sekarang'; refreshMw(); return; }
      if (baru <= new Date(mwAsal.to_ts).getTime()) { mwErrMsg = 'Selesai baru harus lebih lambat dari jadwal sebelumnya'; refreshMw(); return; }
      if (!String(mwForm.reason || '').trim()) { mwErrMsg = 'Alasan perpanjangan wajib diisi'; refreshMw(); return; }
      mwErrMsg = null; st.mwBusy = true; refreshMw();
      var entri = { type: 'extended', ts: new Date().toISOString(), actor: aktor, old_to: mwAsal.to_ts, new_to: toIso(mwForm.to), reason: String(mwForm.reason).trim() };
      API.Maintenance.update(mwEditId, { to_ts: toIso(mwForm.to), history: riwayatMw(mwAsal).concat([entri]) })
        .then(function () { return muatUlangMw(mwEditId); })
        .then(function () { closeMw(); })
        .catch(function (e) { mwErrMsg = e.message; refreshMw(); })
        .then(function () { st.mwBusy = false; if (!st.disposed) render(); });
      return;
    }
    var aktif = mwModulAktif();
    if (!String(mwForm.name || '').trim()) { mwErrMsg = 'Nama jadwal wajib diisi'; refreshMw(); return; }
    if (!mwForm.target) { mwErrMsg = 'Pilih ' + aktif.satuan.toLowerCase() + ' lebih dulu — atau pilih "' + aktif.semua + '" bila pekerjaannya memang mencakup seluruh modul'; refreshMw(); return; }
    if (!mwForm.from || !mwForm.to) { mwErrMsg = 'Tanggal mulai dan selesai wajib diisi'; refreshMw(); return; }
    if (mwForm.to < mwForm.from) { mwErrMsg = 'Selesai tidak boleh lebih awal dari Mulai'; refreshMw(); return; }
    mwErrMsg = null; st.mwBusy = true; refreshMw();
    var semua = mwForm.target === '__SEMUA__';
    var daftar = mwDaftarTarget();
    var t = semua ? null : daftar.find(function (x) { return x.code === mwForm.target; });
    var payload = {
      name: mwForm.name,
      module: mwForm.module,
      target_code: semua ? null : (mwForm.target || null),
      target_name: t ? t.name : null,
      scope: semua ? aktif.semua : (t ? t.code : mwForm.target),
      budget_idr: mwForm.budget === '' ? null : Number(mwForm.budget),
      from_ts: toIso(mwForm.from),
      to_ts: toIso(mwForm.to),
    };
    var saveP;
    if (mwEditId) saveP = API.Maintenance.update(mwEditId, payload);
    else {
      saveP = API.nextCode(tenantId, 'maintenance_windows', 'MW').then(function (code) {
        var kini = new Date().toISOString();
        return API.Maintenance.create(tenantId, Object.assign({ code: code }, payload, { status: 'upcoming', created_at: kini, created_by: aktor, history: [{ type: 'created', ts: kini, actor: aktor }] }));
      });
    }
    saveP.then(function () { return muatUlangMw(); })
      .then(function () { closeMw(); })
      .catch(function (e) { mwErrMsg = e.message; refreshMw(); })
      .then(function () { st.mwBusy = false; if (!st.disposed) render(); });
  }

  // ── Tutup (selesaikan) ──
  function tutupMin() { return tutup && tutup.from_ts ? tglLokal(tutup.from_ts) : ''; }
  function tutupMax() { return tglLokal(new Date()); }
  function tutupLewat() { return tutup && tutup.to_ts && tutupF && tutupF.done ? selisihHari(tutupF.done, tglLokal(tutup.to_ts)) : 0; }
  function tutupBody() {
    var lewat = tutupLewat();
    return h`<div>
      <div style="font-size:11.5px;color:var(--text-300);line-height:1.6;margin-bottom:12px"><b style="color:var(--text-100)">${tutup.name}</b>${tutup.target_code ? ' · ' + tutup.target_code : ' · ' + tutup.scope}${modulDari(tutup) === 'FLEET' && tutup.target_code ? ' — kendaraan ini akan kembali berstatus Aktif dan bisa dijadwalkan trip lagi.' : ''}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:12px">
        <div class="form-group"><label class="form-label" style="display:block;margin-bottom:5px">Tanggal Selesai Sebenarnya</label><input class="input" data-tutup-field="done" type="date" aria-label="Tanggal Selesai Sebenarnya" value="${tutupF.done}"${tutupMin() ? ' min="' + tutupMin() + '"' : ''} max="${tutupMax()}">${lewat > 0 ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:5px">Melewati jadwal ${lewat} hari</div>` : ''}</div>
        <div class="form-group"><label class="form-label" style="display:block;margin-bottom:5px">Biaya Sebenarnya (Rp)</label><input class="input" data-tutup-field="cost" type="number" min="0" aria-label="Biaya Sebenarnya" value="${tutupF.free ? 0 : tutupF.cost}"${tutupF.free ? ' disabled' : ''} placeholder="mis. 5200000"><label style="display:flex;align-items:center;gap:6px;font-size:11px;color:var(--text-200);margin-top:6px;cursor:pointer"><input class="input" data-tutup-field="free" type="checkbox" style="width:auto;margin:0;flex:none"${tutupF.free ? ' checked' : ''}> Tanpa biaya (dikerjakan internal)</label></div>
      </div>
      ${tutupF.done ? h`<div style="font-size:11px;color:var(--text-300);margin-top:-4px;margin-bottom:8px;line-height:1.5">Masuk ke ${modulDari(tutup) === 'FLEET' ? 'Pemeliharaan kendaraan' : (tutup.target_code ? 'TCO aset & Total Biaya Pemeliharaan IT' : 'Total Biaya Pemeliharaan IT')} bulan ${new Date(tutupF.done + 'T00:00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}.</div>` : ''}
      ${!tutupF.free && Number(tutupF.cost) > 0 && Number(tutup.budget_idr) > 0 ? h`<div style="font-size:11px;color:var(--text-300);margin-top:-6px;margin-bottom:10px;line-height:1.5">Perkiraan ${idr(Number(tutup.budget_idr))} → selisih <b style="color:${Number(tutupF.cost) > Number(tutup.budget_idr) ? 'var(--down)' : 'var(--up)'}">${selisihTeks(tutupF.cost, tutup.budget_idr)}</b></div>` : ''}
      <div class="form-group"><label class="form-label" style="display:block;margin-bottom:5px">Catatan Pekerjaan</label><input class="input" data-tutup-field="note" aria-label="Catatan Pekerjaan" value="${tutupF.note}" placeholder="opsional — mis. ganti kampas rem & servis AC"></div>
      ${tutupErr ? h`<div style="font-size:11.5px;color:var(--down)">${tutupErr}</div>` : ''}
    </div>`;
  }
  function tutupFooter() {
    return h`<button type="button" class="btn-sm-outline" data-va3-action="tutup-cancel"${st.mwBusy ? ' disabled' : ''}>Batal</button><button type="button" class="btn-sm-primary" data-va3-action="tutup-save"${st.mwBusy ? ' disabled' : ''}>${st.mwBusy ? 'Menyimpan…' : 'Tutup & Catat Biaya'}</button>`;
  }
  function refreshTutup() { if (!tutupHandle) return; setBodyKeepFocus(tutupHandle, tutupBody(), tutupFooter()); }
  function closeTutup() { if (tutupHandle) { var x = tutupHandle; tutupHandle = null; x.close(); } }
  function bukaTutup(m) {
    tutup = m;
    tutupF = { cost: m.budget_idr != null ? m.budget_idr : '', done: '', note: '', free: false };
    tutupErr = null;
    tutupHandle = App.ui.modal.open({
      title: 'Selesaikan Maintenance', width: 560, body: tutupBody(), footer: tutupFooter(),
      onAction: function (a) { if (a === 'tutup-cancel') { if (!st.mwBusy) closeTutup(); } else if (a === 'tutup-save') simpanTutup(); },
      onClose: function () { tutupHandle = null; },
    });
    tutupHandle.el.addEventListener('change', onTutupChange);
    tutupHandle.el.addEventListener('input', onTutupChange);
  }
  function onTutupChange(e) {
    var c = e.target;
    if (!c || !c.getAttribute || !tutupF) return;
    var k = c.getAttribute('data-tutup-field');
    if (!k) return;
    tutupF[k] = c.type === 'checkbox' ? c.checked : c.value;
    tutupErr = null;
    refreshTutup();
  }
  function simpanTutup() {
    if (st.mwBusy || !tutup) return;
    if (!tutupF.done) { tutupErr = 'Tanggal selesai sebenarnya wajib diisi'; refreshTutup(); return; }
    if (tutupF.done > tutupMax()) { tutupErr = 'Tanggal selesai tidak boleh setelah hari ini'; refreshTutup(); return; }
    if (tutupMin() && tutupF.done < tutupMin()) { tutupErr = 'Tanggal selesai tidak boleh sebelum tanggal Mulai'; refreshTutup(); return; }
    if (!tutupF.free && !(Number(tutupF.cost) > 0)) { tutupErr = 'Biaya yang sebenarnya wajib diisi'; refreshTutup(); return; }
    tutupErr = null; st.mwBusy = true; refreshTutup();
    var target = tutup;
    API.Maintenance.update(target._uuid, {
      status: 'completed',
      actual_cost_idr: tutupF.free ? 0 : Number(tutupF.cost),
      done_at: tutupF.done,
      close_note: String(tutupF.note || '').trim() || null,
      done_by: aktor,
      history: riwayatMw(target).concat([{ type: 'completed', ts: new Date().toISOString(), actor: aktor, done_at: tutupF.done, cost: tutupF.free ? 0 : Number(tutupF.cost), reason: String(tutupF.note || '').trim() || null }]),
    }).then(function () {
      if (modulDari(target) === 'FLEET' && target.target_code) {
        return API.Vehicles.list(tenantId).then(function (daftar) {
          var v = (daftar || []).find(function (x) { return x.code === target.target_code; });
          if (v && v.admin_status === 'Maintenance') {
            return API.Vehicles.update(v.id, {
              admin_status: 'Aktif', admin_reason: null,
              maintenance_actual_cost_idr: tutupF.free ? 0 : Number(tutupF.cost),
              maintenance_done_at: tutupF.done,
              maintenance_close_note: String(tutupF.note || '').trim() || null,
            });
          }
        });
      }
    }).then(function () { return muatUlangMw(target._uuid); })
      .then(function () { closeTutup(); })
      .catch(function (e) { tutupErr = e.message; refreshTutup(); })
      .then(function () { st.mwBusy = false; if (!st.disposed) render(); });
  }

  // ── Batalkan ──
  function batalBody() {
    return h`<div>
      <div style="font-size:11.5px;color:var(--text-300);line-height:1.6;margin-bottom:12px"><b style="color:var(--text-100)">${batal.name}</b> · ${batal.target_code || batal.scope}<br>${batal.from} → ${batal.to}<br>Status menjadi <b>Dibatalkan</b>, alert aset kembali dikirim saat ini juga, dan tidak ada biaya yang dicatat. Riwayat jadwal tetap tersimpan.</div>
      <div class="form-group"><label class="form-label" style="display:block;margin-bottom:5px">Alasan Pembatalan</label><input class="input" data-batal-field="alasan" aria-label="Alasan Pembatalan" value="${batalAlasan}" placeholder="mis. Aset yang dipilih keliru"><div style="font-size:10.5px;color:var(--text-300);margin-top:5px">Tampil di panel Detail jadwal.</div></div>
      ${batalErr ? h`<div style="font-size:11.5px;color:var(--down)">${batalErr}</div>` : ''}
    </div>`;
  }
  function batalFooter() {
    return h`<button type="button" class="btn-sm-outline" data-va3-action="batal-cancel"${st.mwBusy ? ' disabled' : ''}>Kembali</button><button type="button" class="btn-sm-destructive" data-va3-action="batal-save"${st.mwBusy ? ' disabled' : ''}>${st.mwBusy ? 'Menyimpan…' : 'Batalkan Maintenance'}</button>`;
  }
  function refreshBatal() { if (!batalHandle) return; setBodyKeepFocus(batalHandle, batalBody(), batalFooter()); }
  function closeBatal() { if (batalHandle) { var x = batalHandle; batalHandle = null; x.close(); } }
  function bukaBatal(m) {
    batal = m; batalAlasan = ''; batalErr = null;
    batalHandle = App.ui.modal.open({
      title: 'Batalkan Maintenance', width: 440, body: batalBody(), footer: batalFooter(),
      onAction: function (a) { if (a === 'batal-cancel') { if (!st.mwBusy) closeBatal(); } else if (a === 'batal-save') simpanBatal(); },
      onClose: function () { batalHandle = null; },
    });
    batalHandle.el.addEventListener('input', function (e) {
      if (e.target && e.target.getAttribute && e.target.getAttribute('data-batal-field') === 'alasan') { batalAlasan = e.target.value; batalErr = null; refreshBatalErrOnly(); }
    });
  }
  function refreshBatalErrOnly() { refreshBatal(); }
  function simpanBatal() {
    if (st.mwBusy || !batal) return;
    if (!bolehMw(batal, 'batalkan')) { batalErr = 'Jadwal ini tidak bisa dibatalkan.'; refreshBatal(); return; }
    if (!String(batalAlasan || '').trim()) { batalErr = 'Alasan pembatalan wajib diisi'; refreshBatal(); return; }
    var target = batal;
    st.mwBusy = true; refreshBatal();
    var kini = new Date().toISOString();
    API.Maintenance.update(target._uuid, {
      status: 'cancelled', cancelled_at: kini, cancelled_by: aktor, cancel_reason: String(batalAlasan).trim(),
      history: riwayatMw(target).concat([{ type: 'cancelled', ts: kini, actor: aktor, reason: String(batalAlasan).trim() }]),
    }).then(function () { return muatUlangMw(target._uuid); })
      .then(function () { closeBatal(); })
      .catch(function (e) { batalErr = e.message; refreshBatal(); })
      .then(function () { st.mwBusy = false; if (!st.disposed) render(); });
  }

  // ── Hapus window ──
  function closeHapus() { if (hapusHandle) { var x = hapusHandle; hapusHandle = null; x.close(); } }
  function openHapusMw(m) {
    hapusMw = m;
    var body = h`<div>
      <div style="font-size:12.5px;color:var(--text-100);line-height:1.6;margin-bottom:7px">Apakah Anda yakin akan menghapus jadwal maintenance <b>${m.target_name || m.target_code || m.scope}</b> ini?</div>
      <div style="font-size:11.5px;color:var(--text-300);line-height:1.6"><b style="color:var(--text-200)">${m.name || '(tanpa nama)'}</b><br>${m.target_code ? m.target_code + ' · ' : ''}${m.from} → ${m.to}<br>Alert aset ini tidak akan dibungkam pada rentang tersebut, dan jadwalnya hilang dari kolom Servis Berikutnya.<br><br>Tindakan ini tidak bisa dibatalkan.</div>
    </div>`;
    hapusHandle = App.ui.modal.open({
      title: 'Konfirmasi Hapus', width: 430, body: body,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="hapus-cancel"${st.mwBusy ? ' disabled' : ''}>Batal</button><button type="button" class="btn-sm-destructive" data-va3-action="hapus-save"${st.mwBusy ? ' disabled' : ''}>${icon('Trash2', 13)} ${st.mwBusy ? 'Menghapus…' : 'Hapus'}</button>`,
      onAction: function (a) {
        if (a === 'hapus-cancel') closeHapus();
        else if (a === 'hapus-save') jalankanHapusMw();
      },
      onClose: function () { hapusHandle = null; },
    });
  }
  function jalankanHapusMw() {
    if (st.mwBusy || !hapusMw) return;
    if (!bolehMw(hapusMw, 'hapus')) { st.mwErr = 'Jadwal yang sudah berjalan atau selesai tidak bisa dihapus.'; st.err = st.mwErr; closeHapus(); render(); return; }
    var target = hapusMw;
    st.mwBusy = true;
    if (hapusHandle && hapusHandle.setFooter) hapusHandle.setFooter(h`<button type="button" class="btn-sm-outline" data-va3-action="hapus-cancel" disabled>Batal</button><button type="button" class="btn-sm-destructive" data-va3-action="hapus-save" disabled>${icon('Trash2', 13)} Menghapus…</button>`);
    API.Maintenance.remove(target._uuid)
      .then(function () { return muatUlangMw(); })
      .then(function () { closeHapus(); })
      .catch(function (e) { st.mwErr = e.message; st.err = e.message; closeHapus(); render(); })
      .then(function () { st.mwBusy = false; if (!st.disposed) render(); });
  }

  // ── Detail drawer ──
  function closeDetail() { if (detailHandle) { var x = detailHandle; detailHandle = null; x.close(); } }
  function barisHtml(k, v, mono) {
    return h`<div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:3px">${k}</div><div class="${mono ? 'mono' : ''}" style="font-size:12.5px;color:var(--text-100);line-height:1.45">${v}</div></div>`;
  }
  function sectHtml(judul, body) {
    return h`<div style="padding:14px 0;border-bottom:1px solid var(--border-dim)"><div class="sect-lbl" style="margin-bottom:10px">${judul}</div>${body}</div>`;
  }
  function detailBody(m) {
    var stt = windowStatus(m);
    var s = STATUS_MW[stt];
    var riwayat = riwayatMw(m);
    var perpanjang = riwayat.filter(function (x) { return x.type === 'extended'; });
    var toAwal = perpanjang.length ? perpanjang[perpanjang.length - 1].old_to : null;
    var LABEL_H = { created: 'Dibuat', extended: 'Diperpanjang', completed: 'Diselesaikan', cancelled: 'Dibatalkan' };
    var WARNA_H = { created: 'var(--info)', extended: 'var(--warn)', completed: 'var(--up)', cancelled: 'var(--down)' };
    var selesaiMono = h`${m.to}${toAwal ? h`<div style="font-size:10.5px;color:var(--text-300);font-family:inherit">awalnya ${fmtDateTime(toAwal)} · diperpanjang ${perpanjang.length}×</div>` : ''}`;
    var info = sectHtml('Info Jadwal', h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      ${barisHtml('Aset / Armada', m.target_code ? h`${m.target_code}${m.target_name ? h`<span style="color:var(--text-300)"> · ${m.target_name}</span>` : ''}` : m.scope)}
      ${barisHtml('Dibuat oleh', m.created_by || (riwayat.find(function (x) { return x.type === 'created'; }) || {}).actor || '—')}
      ${barisHtml('Mulai', m.from, true)}
      ${barisHtml('Selesai', selesaiMono, true)}
    </div>`);
    var biayaVal;
    if (stt === 'completed') {
      biayaVal = Number(m.actual_cost_idr) === 0 ? 'Rp 0 · tanpa biaya'
        : h`${idr(Number(m.actual_cost_idr))}${m.budget_idr ? h`<span style="font-size:10.5px;margin-left:6px;color:${Number(m.actual_cost_idr) > Number(m.budget_idr) ? 'var(--down)' : 'var(--up)'}">${selisihTeks(m.actual_cost_idr, m.budget_idr)}</span>` : ''}`;
    } else biayaVal = stt === 'cancelled' ? 'Tidak dicatat (dibatalkan)' : 'Belum dicatat';
    var biaya = sectHtml('Biaya', h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      ${barisHtml('Perkiraan Biaya', m.budget_idr ? idr(Number(m.budget_idr)) : '—', true)}
      ${barisHtml('Biaya Sebenarnya', biayaVal, true)}
    </div>`);
    var penutupan = '';
    if (stt === 'completed') {
      penutupan = sectHtml('Penutupan', h`<div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          ${barisHtml('Tanggal Selesai Sebenarnya', m.done_at ? new Date(m.done_at + 'T00:00:00').toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—', true)}
          ${barisHtml('Ditutup oleh', m.done_by || '—')}
        </div>
        ${m.close_note ? h`<div style="margin-top:12px">${barisHtml('Catatan Pekerjaan', m.close_note)}</div>` : ''}
      </div>`);
    }
    var pembatalan = '';
    if (stt === 'cancelled') {
      pembatalan = sectHtml('Pembatalan', h`<div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          ${barisHtml('Dibatalkan pada', m.cancelled_at ? fmtDateTime(m.cancelled_at) : '—', true)}
          ${barisHtml('Dibatalkan oleh', m.cancelled_by || '—')}
        </div>
        <div style="margin-top:12px;padding:8px 10px;border-radius:6px;background:var(--bg-overlay);border:1px solid var(--border-base)">${barisHtml('Alasan Pembatalan', m.cancel_reason || '—')}</div>
      </div>`);
    }
    var riwayatHtml = sectHtml('Riwayat', h`<div>
      <div style="display:flex;flex-direction:column;gap:0">
      ${riwayat.map(function (hh, i) {
        return h`<div style="display:flex;gap:10px">
          <div style="display:flex;flex-direction:column;align-items:center"><span style="width:8px;height:8px;border-radius:50%;background:${WARNA_H[hh.type] || 'var(--text-300)'};margin-top:5px;flex:none"></span>${i < riwayat.length - 1 ? h`<span style="width:1px;flex:1;background:var(--border-base);margin:3px 0"></span>` : ''}</div>
          <div style="padding-bottom:14px;font-size:12px;line-height:1.5">
            <div style="color:var(--text-100)"><b>${LABEL_H[hh.type] || hh.type}</b>${hh.type === 'extended' ? h`<span class="mono" style="font-size:11px;color:var(--text-200)"> · ${fmtDateTime(hh.old_to)} → ${fmtDateTime(hh.new_to)}</span>` : ''}${hh.type === 'completed' ? h`<span style="color:var(--text-200)"> · biaya ${Number(hh.cost) === 0 ? 'Rp 0' : idr(Number(hh.cost))}</span>` : ''}</div>
            <div style="font-size:10.5px;color:var(--text-300)">${hh.ts ? fmtDateTime(hh.ts) : '—'} · ${hh.actor || '—'}</div>
            ${hh.reason ? h`<div style="margin-top:4px;font-size:11.5px;color:var(--text-200)">${hh.type === 'extended' ? 'Alasan: ' : hh.type === 'cancelled' ? 'Alasan: ' : 'Catatan: '}“${hh.reason}”</div>` : ''}
          </div>
        </div>`;
      })}
      </div>
      <div style="font-size:10.5px;color:var(--text-300)">Riwayat lengkap juga tercatat di Audit Log.</div>
    </div>`);
    return h`<div>
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap"><span class="mono" style="font-size:11px;color:var(--text-300)">${m.id}</span><span class="badge ${s.cls}">${s.label}</span><span class="tag">${(MODUL_MW.find(function (x) { return x.key === modulDari(m); }) || {}).label || '—'}</span></div>
      <h2 style="font-size:14px;font-weight:600;color:var(--text-100);line-height:1.4;margin-bottom:4px">${m.name}</h2>
      ${info}${biaya}${penutupan}${pembatalan}${riwayatHtml}
    </div>`;
  }
  function detailFooter(m) {
    var stt = windowStatus(m);
    var btns = [];
    if (bolehMw(m, 'hapus')) btns.push(h`<button type="button" class="btn-sm-outline" style="color:var(--down)" data-va3-action="mw-hapus"${st.mwBusy ? ' disabled' : ''}>Hapus</button>`);
    if (bolehMw(m, 'batalkan')) btns.push(h`<button type="button" class="btn-sm-outline" style="color:var(--down)" data-va3-action="mw-batalkan"${st.mwBusy ? ' disabled' : ''}>Batalkan</button>`);
    if (bolehMw(m, 'edit')) btns.push(h`<button type="button" class="btn-sm-outline" data-va3-action="mw-edit"${st.mwBusy ? ' disabled' : ''}>${stt === 'upcoming' ? 'Edit' : 'Perpanjang'}</button>`);
    if (bolehMw(m, 'selesaikan')) btns.push(h`<button type="button" class="btn-sm-primary" data-va3-action="mw-selesaikan"${st.mwBusy ? ' disabled' : ''}>Selesaikan</button>`);
    return btns.length ? btns : '';
  }
  function openDetail(m) {
    st.detailUuid = m._uuid;
    var cur = m;
    detailHandle = App.ui.drawer.open({
      title: 'Detail Maintenance Window', width: 480, body: detailBody(cur), footer: detailFooter(cur),
      onAction: function (a) {
        var target = cur;
        if (a === 'mw-hapus') { closeDetail(); openHapusMw(target); }
        else if (a === 'mw-batalkan') { closeDetail(); bukaBatal(target); }
        else if (a === 'mw-edit') { closeDetail(); openMwEdit(target); }
        else if (a === 'mw-selesaikan') { closeDetail(); bukaTutup(target); }
      },
      onClose: function () { detailHandle = null; st.detailUuid = null; },
    });
  }

  function findPlan(key) { return st.plans.find(function (p) { return p.key === key; }) || null; }
  function findMw(uuid) { return (st.mw || []).find(function (m) { return m._uuid === uuid; }) || null; }

  function render() {
    if (st.disposed) return;
    if (!modules.length) {
      el.innerHTML = String(h`<div><div class="page-hdr"><h1 class="page-title">Maintenance Schedule</h1></div><div class="card p-[15px] gap-0" style="font-size:12.5px;color:var(--text-300)">Paket langganan ini belum memuat modul IT, Fleet, atau Building.</div></div>`);
      return;
    }
    var d = derived();
    var shown = d.shown;
    var showWindows = !lockedModule || lockedModule !== 'Building';
    var hasMwModule = modules.indexOf('IT') !== -1 || modules.indexOf('Fleet') !== -1;
    var showMw = showWindows && hasMwModule && product !== 'esthink';

    var kpis = [
      { l: 'Jadwal PM', v: shown.length, c: 'var(--cyan)', s: modules.map(function (m) { return moduleLabel(m) + ' ' + st.plans.filter(function (p) { return p.module === m; }).length; }).join(' · ') },
      { l: 'Jatuh tempo ≤ ' + bldThreshold(tenantId, 'pmDueDays') + ' hari', v: d.due.length, c: d.due.length ? 'var(--warn)' : 'var(--up)', s: d.due.map(function (p) { return p.asset; }).join(', ') || 'Tidak ada' },
      { l: 'Terlambat', v: d.overdue.length, c: d.overdue.length ? 'var(--down)' : 'var(--up)', s: d.blocked.length ? d.blocked.length + ' sistem diblokir: ' + d.blocked.map(function (p) { return p.asset; }).join(', ') : (d.overdue.map(function (p) { return p.asset; }).join(', ') || 'Tidak ada') },
      { l: 'Tiket PM terbuka', v: d.openTickets.length, c: 'var(--text-100)', s: 'Dibuat otomatis H-' + H_MINUS + ' sebelum jatuh tempo' },
    ];

    var filterBtns = '';
    if (modules.length > 1) {
      filterBtns = h`<div role="group" aria-label="Filter modul" style="display:flex;gap:4px;margin-left:10px">${['all'].concat(modules).map(function (m) {
        return h`<button type="button" class="${st.filter === m ? 'btn-sm-primary' : 'btn-sm-outline'}" aria-pressed="${st.filter === m ? 'true' : 'false'}" data-action="ms-filter" data-filter="${m}" style="padding:3px 10px;font-size:11px">${m === 'all' ? 'Semua modul' : moduleLabel(m)}</button>`;
      })}</div>`;
    }

    var pmRows;
    if (!shown.length) {
      pmRows = h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Belum ada jadwal preventive maintenance${st.filter !== 'all' ? ' untuk ' + moduleLabel(st.filter) : ''}.</td></tr>`;
    } else {
      pmRows = shown.map(function (p) {
        var s = d.stOf(p), dd = daysUntil(p.next), t = st.tickets[p.key];
        var isBlocked = s === 'overdue' && p.blockIfOverdue;
        var meta = PM_STATUS_META[s] || PM_STATUS_META.scheduled;
        return h`<tr>
          <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300);white-space:nowrap">${p.code}</td>
          ${lockedModule ? '' : h`<td><span style="font-size:10.5px;font-weight:600;color:${MOD_C[p.module]};white-space:nowrap">${moduleLabel(p.module)}</span></td>`}
          <td style="white-space:nowrap"><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${p.asset}</span>${subOf(p) ? h`<div style="font-size:10.5px;color:var(--text-300);max-width:180px;overflow:hidden;text-overflow:ellipsis">${subOf(p)}</div>` : ''}</td>
          <td style="font-size:12px;color:var(--text-100);min-width:220px">${p.task}<div style="font-size:10.5px;color:var(--text-300)">Basis: ${p.basis}${p.vendor ? ' · Pelaksana: ' + p.vendor : ''}</div></td>
          <td style="font-size:11px;font-family:var(--font-mono);white-space:nowrap">${p.interval}</td>
          <td style="font-size:11px;font-family:var(--font-mono);white-space:nowrap">${fmtTgl(p.next)} <span style="color:${dd < 0 ? 'var(--down)' : 'var(--text-300)'}">(${dd == null ? '—' : dd < 0 ? (-dd) + ' hr lewat' : dd + ' hr'})</span><div style="font-size:10.5px;color:var(--text-300)">terakhir ${fmtTgl(p.last)}</div></td>
          <td><span class="badge ${meta.c}" style="font-size:9px">${meta.l}</span>${isBlocked ? h`<div style="font-size:10px;color:var(--down);margin-top:3px;display:flex;align-items:center;gap:3px">${icon('Lock', 10)} Penggunaan diblokir</div>` : ''}</td>
          <td style="white-space:nowrap">${t ? h`<button type="button" class="btn-sm-ghost" style="padding:2px 6px;font-family:var(--font-mono);font-size:11px;color:var(--cyan)" title="Buka di Ticketing" data-action="ms-ticket" data-key="${p.key}">${icon('Ticket', 11)} ${t.code} <span style="color:var(--text-300);font-family:inherit">· ${TICKET_LABEL[t.status] || t.status}</span></button>` : h`<span style="font-size:10.5px;color:var(--text-300)">otomatis ${fmtTgl(ticketDate(p))}</span>`}</td>
          <td><div style="display:flex;gap:6px"><button type="button" class="btn-sm-ghost" title="Edit jadwal" aria-label="Edit ${p.code}" data-action="ms-edit" data-key="${p.key}" style="padding:3px 8px">${icon('Edit2', 12)}</button><button type="button" class="btn-sm-ghost" title="Hapus jadwal" aria-label="Hapus ${p.code}" data-action="ms-hapus" data-key="${p.key}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button></div></td>
        </tr>`;
      });
    }

    var mwSection = '';
    if (showMw) {
      var mwRows;
      if (st.mw === null) {
        mwRows = h`<tr><td colspan="11" style="text-align:center;color:var(--text-300)">${st.mwErr ? 'Gagal memuat: ' + st.mwErr : 'Memuat data…'}</td></tr>`;
      } else if (!st.mw.length) {
        mwRows = h`<tr><td colspan="11" style="text-align:center;color:var(--text-300)">Belum ada maintenance window.</td></tr>`;
      } else {
        mwRows = st.mw.map(function (m, i) {
          var stt = windowStatus(m);
          var s = STATUS_MW[stt];
          var nPanjang = riwayatMw(m).filter(function (x) { return x.type === 'extended'; }).length;
          var t = st.mwTickets[m.code];
          var tiketCell;
          if (t) {
            tiketCell = h`<button type="button" class="btn-sm-ghost" style="font-size:11px;font-family:var(--font-mono);color:var(--cyan);padding:2px 6px" title="Buka di Ticketing" data-action="ms-mw-ticket" data-uuid="${m._uuid}">${t.code} <span style="color:var(--text-300)">· ${LABEL_TIKET[t.status] || t.status}</span></button>`;
          } else if (stt === 'completed' || stt === 'cancelled' || !m.from_ts) {
            tiketCell = h`<span style="color:var(--text-300)">—</span>`;
          } else {
            tiketCell = h`<span style="font-size:10.5px;color:var(--text-300)" title="Tiket dibuat otomatis ${H_MINUS} hari sebelum mulai">otomatis ${new Date(windowTicketDate(m) + 'T00:00:00+07:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</span>`;
          }
          var actualCell;
          if (Number(m.actual_cost_idr) === 0 && stt === 'completed') {
            actualCell = h`<span title="${m.done_at ? 'Selesai ' + m.done_at : ''}">Rp 0 <span style="font-size:9.5px;color:var(--text-300)">tanpa biaya</span></span>`;
          } else if (m.actual_cost_idr) {
            actualCell = h`<span title="${m.done_at ? 'Selesai ' + m.done_at : ''}">${idr(Number(m.actual_cost_idr))}${m.budget_idr ? h`<span style="font-size:9.5px;margin-left:5px;color:${Number(m.actual_cost_idr) > Number(m.budget_idr) ? 'var(--down)' : 'var(--up)'}">${selisihTeks(m.actual_cost_idr, m.budget_idr)}</span>` : ''}</span>`;
          } else actualCell = h`<span style="color:var(--text-300)">—</span>`;
          return h`<tr data-action="ms-mw-detail" data-uuid="${m._uuid}" style="cursor:pointer" title="Klik untuk melihat detail">
            <td class="mono" style="font-size:11px;color:var(--text-300)">${i + 1}</td>
            <td style="color:var(--text-100);font-weight:500">${m.name}</td>
            <td><span class="tag">${(MODUL_MW.find(function (x) { return x.key === modulDari(m); }) || {}).label || '—'}</span></td>
            <td style="font-size:11.5px;color:var(--text-200)">${m.target_code ? h`<span class="mono" style="font-size:11px" title="${m.target_name || ''}">${m.target_code}</span>` : h`<span style="color:var(--text-300)">${m.scope}</span>`}</td>
            <td><span class="mono" style="font-size:11.5px">${m.from}</span></td>
            <td><span class="mono" style="font-size:11.5px">${m.to}</span></td>
            <td class="mono" style="font-size:11px;color:${m.budget_idr ? 'var(--text-200)' : 'var(--text-300)'}">${m.budget_idr ? idr(Number(m.budget_idr)) : '—'}</td>
            <td class="mono" style="font-size:11px">${actualCell}</td>
            <td><span style="display:inline-flex;align-items:center;gap:5px"><span class="badge ${s.cls}"${stt === 'overdue' ? ' title="Rencana selesai ' + m.to + ' sudah lewat — biaya nyatanya belum dicatat"' : ''}>${s.label}</span>${(stt === 'cancelled' || nPanjang > 0) ? h`<span aria-label="${stt === 'cancelled' ? 'Ada alasan pembatalan' : 'Diperpanjang ' + nPanjang + '×'}" style="display:inline-flex;color:var(--text-300)">${icon('Info', 12)}</span>` : ''}</span></td>
            <td data-stop="1" style="cursor:default;white-space:nowrap">${tiketCell}</td>
            <td data-stop="1" style="cursor:default">
              ${bolehMw(m, 'selesaikan') ? h`<button type="button" class="btn-sm-ghost" style="font-size:11px;color:var(--up)" data-action="ms-mw-selesaikan" data-uuid="${m._uuid}"${st.mwBusy ? ' disabled' : ''}>Selesaikan</button>` : ''}
              ${bolehMw(m, 'edit') ? h`<button type="button" class="btn-sm-ghost" style="font-size:11px" data-action="ms-mw-edit" data-uuid="${m._uuid}"${st.mwBusy ? ' disabled' : ''} title="${stt === 'upcoming' ? '' : 'Perpanjang waktu selesai'}">Edit</button>` : ''}
              ${bolehMw(m, 'batalkan') ? h`<button type="button" class="btn-sm-ghost" style="font-size:11px;color:var(--down)" data-action="ms-mw-batalkan" data-uuid="${m._uuid}"${st.mwBusy ? ' disabled' : ''}>Batalkan</button>` : ''}
              ${bolehMw(m, 'hapus') ? h`<button type="button" class="btn-sm-ghost" style="font-size:11px;color:var(--down)" data-action="ms-mw-hapus" data-uuid="${m._uuid}"${st.mwBusy ? ' disabled' : ''}>Hapus</button>` : ''}
              <button type="button" class="btn-sm-ghost" style="font-size:11px" data-action="ms-mw-detail-btn" data-uuid="${m._uuid}">Detail</button>
            </td>
          </tr>`;
        });
      }
      mwSection = h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap"><span style="display:inline-flex;color:var(--cyan)">${icon('Calendar', 13)}</span><span class="sect-lbl">Maintenance Window</span><span style="font-size:11px;color:var(--text-300);margin-left:6px">Periode blackout: selama berlangsung, notifikasi alert asetnya dibungkam dan downtime-nya tidak dihitung. Tiket dibuat otomatis 7 hari sebelum mulai.</span></div>
          <button type="button" class="btn-sm-outline" data-action="ms-mw-create">${icon('Plus', 12)} Buat Jadwal Baru</button>
        </div>
        <div class="table-container"><table class="table dtable"><thead><tr><th>#</th><th>Nama</th><th>Modul</th><th>Aset / Armada</th><th>Mulai</th><th>Selesai</th><th>Perkiraan Biaya</th><th>Biaya Aktual</th><th>Status</th><th>Tiket</th><th>Aksi</th></tr></thead><tbody>${mwRows}</tbody></table></div>
      </div>`;
    }

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px">
        <div>
          <h1 class="page-title">${lockedModule ? moduleLabel(lockedModule) + ' · Maintenance Schedule' : 'Maintenance Schedule'}</h1>
          <div class="page-sub">${lockedModule ? 'Jadwal preventive maintenance ' + moduleLabel(lockedModule) + '. Work order dan insiden/keluhan ditangani di Ticketing.' : 'Satu pintu jadwal pemeliharaan IT, Fleet, dan Building: jadwal preventive maintenance dan maintenance window.'}</div>
        </div>
        ${lockedModule ? h`<button type="button" class="btn-sm-outline" data-action="ms-all-modules">${icon('CalendarClock', 13)} Semua modul & maintenance window</button>` : ''}
      </div>

      ${st.err ? h`<div class="card p-[15px] gap-0" style="border-color:var(--down);color:var(--down);font-size:12px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center">${st.err}<button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="ms-err-close">${icon('X', 12)}</button></div>` : ''}

      <div class="g4 mb-4">${kpis.map(function (k) {
        return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c}">${k.v}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${k.s}">${k.s}</div></div>`;
      })}</div>

      <div class="card p-[15px] gap-0" style="margin-bottom:14px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <span style="display:inline-flex;color:var(--cyan);flex-shrink:0">${icon('Ticket', 14)}</span>
        <span style="font-size:12px;color:var(--text-200);flex:1 1 380px;line-height:1.5">Pekerjaan pemeliharaan dikerjakan lewat <b>Ticketing</b>. Setiap jadwal membuat tiket otomatis ${H_MINUS} hari sebelum jatuh tempo; setelah tiketnya selesai, jadwal bergeser ke siklus berikutnya. Work order dan insiden/keluhan juga ditangani di Ticketing.</span>
        ${st.msg ? h`<span role="status" style="font-size:11.5px;color:var(--up);flex:1 1 100%">${st.msg}</span>` : ''}
        <button type="button" class="btn-sm-outline" data-action="ms-open-ticketing">Buka Ticketing</button>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span style="display:inline-flex;color:var(--cyan)">${icon('CalendarClock', 13)}</span>
          <span class="sect-lbl">Jadwal Preventive Maintenance</span>
          ${filterBtns}
          <span style="margin-left:auto;display:flex;gap:6px">
            <button type="button" class="btn-sm-ghost" data-action="ms-sync"${st.busy ? ' disabled' : ''} title="Periksa ulang tiket: buat tiket H-7 yang belum ada, geser jadwal yang tiketnya sudah selesai">${icon('RefreshCw', 12)} Sinkron tiket</button>
            <button type="button" class="btn-sm-primary" data-action="ms-add">${icon('Plus', 13)} Tambah Jadwal</button>
          </span>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Kode</th>${lockedModule ? '' : '<th>Modul</th>'}<th>Aset</th><th>Pekerjaan</th><th>Interval</th><th>Jatuh tempo berikutnya</th><th>Status</th><th>Tiket</th><th>Aksi</th></tr></thead>
          <tbody>${pmRows}</tbody>
        </table></div></div>
        <div style="padding:0 16px 12px">${sourceNote('tiket dibuat otomatis ' + H_MINUS + ' hari sebelum jatuh tempo, dengan modul sesuai asetnya; grup dan assignee kosong sehingga masuk Semua Tiket. Satu siklus jadwal hanya punya satu tiket. Jadwal bergeser ke siklus berikutnya setelah tiketnya selesai. Sistem Building bertanda blokir (lift, fire) tidak boleh dipakai bila PM terlambat.')}</div>
      </div>

      ${mwSection}
      ${showWindows && hasMwModule ? h`<div style="padding:6px 2px 0">${sourceNote('selama maintenance window berlangsung, masalah pada asetnya tidak menjadi notifikasi dan downtime-nya tidak dihitung. Tiketnya dibuat otomatis 7 hari sebelum mulai dan ditutup otomatis saat window diselesaikan atau dibatalkan. Maintenance window tersedia untuk aset IT dan Fleet.')}</div>` : ''}
    </div>`);
  }

  function onClick(e) {
    var stopCell = e.target.closest ? e.target.closest('[data-stop="1"]') : null;
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    var act = b.getAttribute('data-action');
    // Row-click detail must not fire when the click came from an action cell button handled below,
    // and action buttons inside stop cells only run their own action.
    if (act === 'ms-mw-detail') {
      if (stopCell && !b.matches('button')) { /* fallthrough to buttons below */ }
      else { var m0 = findMw(b.getAttribute('data-uuid')); if (m0) openDetail(m0); return; }
    }
    if (stopCell && b.tagName !== 'BUTTON') return;
    var key = b.getAttribute('data-key');
    var uuid = b.getAttribute('data-uuid');
    if (act === 'ms-filter') { st.filter = b.getAttribute('data-filter'); render(); }
    else if (act === 'ms-add') openAdd();
    else if (act === 'ms-sync') sync(true);
    else if (act === 'ms-edit') { var p1 = findPlan(key); if (p1) openEdit(p1); }
    else if (act === 'ms-hapus') { var p2 = findPlan(key); if (p2) openPmConfirm(p2); }
    else if (act === 'ms-ticket') { var p3 = findPlan(key); if (p3) ctx.navigate('ticket-all', { module: p3.module }); }
    else if (act === 'ms-open-ticketing') {
      var mod = lockedModule || (st.filter !== 'all' ? st.filter : null);
      ctx.navigate('ticket-all', mod ? { module: mod } : undefined);
    }
    else if (act === 'ms-all-modules') ctx.navigate('maint-schedule');
    else if (act === 'ms-err-close') { st.err = null; st.mwErr = null; render(); }
    else if (act === 'ms-mw-create') openMwCreate();
    else if (act === 'ms-mw-detail-btn') { var m1 = findMw(uuid); if (m1) openDetail(m1); }
    else if (act === 'ms-mw-selesaikan') { var m2 = findMw(uuid); if (m2) bukaTutup(m2); }
    else if (act === 'ms-mw-edit') { var m3 = findMw(uuid); if (m3) openMwEdit(m3); }
    else if (act === 'ms-mw-batalkan') { var m4 = findMw(uuid); if (m4) bukaBatal(m4); }
    else if (act === 'ms-mw-hapus') { var m5 = findMw(uuid); if (m5) openHapusMw(m5); }
    else if (act === 'ms-mw-ticket') {
      var m6 = findMw(uuid);
      if (m6) ctx.navigate('ticket-all', { module: modulDari(m6) === 'FLEET' ? 'Fleet' : 'IT' });
    }
  }

  el.addEventListener('click', onClick);

  render();
  initLoad();

  return function cleanup() {
    st.disposed = true;
    timers.forEach(function (tm) { clearTimeout(tm); });
    [pmHandle, pmConfirmHandle, mwHandle, tutupHandle, batalHandle, hapusHandle, detailHandle].forEach(function (hd) {
      if (hd) { try { hd.close(); } catch (e) {} }
    });
    pmHandle = pmConfirmHandle = mwHandle = tutupHandle = batalHandle = hapusHandle = detailHandle = null;
    el.removeEventListener('click', onClick);
  };
});
