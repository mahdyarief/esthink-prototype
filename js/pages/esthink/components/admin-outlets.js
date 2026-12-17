// admin-outlets.js — ESTHINK Admin hub, tab "Site & Domain Pack".
// Ports HEAD:src/screens/esthink/OutletMaster.jsx (incl. its BaselineModal)
// and HEAD:src/screens/esthink/DomainSites.jsx (non-retail packs).
// Libs: lib/esthinkData.js + lib/esthinkSites.js (passed by the hub),
// lib/licenseMaster.js + lib/esthinkBaseline.js (loaded here via App.lib).
// React state -> local state + render(); modals/drawers via App.ui overlay;
// events by delegation (data-admin-action / data-admin-field) on el and on
// each dialog handle. Loaded by the hub with App.load on first entry.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;

  var TIMEZONES = ['WIB', 'WITA', 'WIT'];
  var STATUS_META = { active: ['badge-up', 'Active'], locked: ['badge-warn', '🔒 Locked'], setup: ['badge-info', 'Setup'] };
  var CONFIRM_META = {
    duplicate: { title: 'Duplikat konfigurasi outlet?', label: 'Duplikat', danger: false },
    deactivate: { title: 'Nonaktifkan outlet?', label: 'Nonaktifkan', danger: true },
    activate: { title: 'Aktifkan outlet?', label: 'Aktifkan', danger: false }
  };
  var emptyForm = { name: '', code: '', format: 'retail_store', city: '', province: '', tz: 'WIB', hours: '', capacity: '', targetPrimary: '', targetSecondary: '' };
  var TARGET_LABEL = {
    retail: { primary: 'Target Conversion (%)', secondary: 'Target RPV (Rp rb)', step: '0.1', ph1: 'cth. 15', ph2: 'cth. 45' },
    fnb: { primary: 'Target Bill-Ratio', secondary: 'Target RPOV (Rp rb)', step: '0.01', ph1: 'cth. 0,75', ph2: 'cth. 38' }
  };
  var SITE_STATUS_META = STATUS_META;
  var nf = new Intl.NumberFormat('id-ID');
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function numOrNull(v) { return (v === '' || v == null) ? null : Number(v); }
  function inputStyle() {
    return App.css({ width: '100%', background: 'var(--bg-overlay)', border: '1px solid var(--border-base)', borderRadius: 'var(--radius)', padding: '8px 11px', fontSize: 12.5, color: 'var(--text-100)', outline: 'none' });
  }

  window.AdminOutletsTab = { mount: mount };

  async function mount(el, env) {
    var D = env.libs.D, S = env.libs.S;
    var LM, BL;
    try {
      LM = await App.lib('lib/licenseMaster.js');
      BL = await App.lib('lib/esthinkBaseline.js');
    } catch (e) {
      if (!env.isDisposed()) el.innerHTML = String(ui.errorState({ message: (e && e.message) || String(e) }));
      return function () {};
    }
    if (env.isDisposed()) return function () {};

    // ---- state (React useState equivalents) ----
    var outlets = clone(D.OUTLETS || []);
    var pack = 'retail';
    var q = '';
    var modal = null; // {mode:'create'|'edit', id?}
    var form = Object.assign({}, emptyForm);
    var errors = {};
    var confirmSt = null; // {kind, outlet}
    var baselines = BL.loadBaselines();
    var picked = [];
    var blTargets = null;
    var searching = false;
    // DomainSites state (fresh whenever pack changes, like key={pack})
    var ds = null;
    function freshDs(p) {
      return { packKey: p.key, q: '', modal: null, form: blankSite(p), errors: {}, confirm: null };
    }
    function blankSite(p) { return { name: '', code: '', type: p.types[0], city: '', tz: 'WIB', hours: '', capacity: '' }; }

    var mock = 'loading';
    var timers = [];
    function later(fn, ms) { var t = setTimeout(function () { if (!env.isDisposed()) fn(); }, ms); timers.push(t); return t; }
    later(function () { mock = 'ready'; render(); }, 650);

    var modalHandle = null, blHandle = null, confirmHandle = null;

    function quotaInfo() {
      var company = LM.companyByName(env.tenantName);
      var oq = LM.outletQuota(company);
      var licNo = (LM.licenseOf(company) || {}).licenseNo || null;
      var quota = oq.licensed
        ? { used: outlets.filter(function (o) { return o.status === 'active'; }).length, total: oq.total, free: oq.free, addon: oq.addon }
        : Object.assign({}, D.LICENSE.quota);
      return { company: company, quota: quota, licNo: licNo, quotaFull: quota.used >= quota.total };
    }
    function canBaseline(o) { return o.status !== 'locked'; }
    function filteredOutlets() {
      var qq = q.trim().toLowerCase();
      return outlets.filter(function (o) { return !qq || o.name.toLowerCase().indexOf(qq) >= 0 || o.code.toLowerCase().indexOf(qq) >= 0; });
    }
    function identityLocked() {
      if (!modal || modal.mode !== 'edit') return false;
      var ed = outlets.filter(function (o) { return o.id === modal.id; })[0];
      return !!ed && ed.status !== 'setup';
    }

    // ---------- outlet modal ----------
    function outletModalFooter(quotaFull) {
      var dis = (modal && modal.mode === 'create' && quotaFull) ? ' disabled' : '';
      return h`<button type="button" class="btn-sm-outline" data-admin-action="modal-close">Batal</button><button type="button" class="btn-sm"${App.raw(dis)} data-admin-action="save-outlet">Simpan</button>`;
    }
    function outletModalBody() {
      var qi = quotaInfo();
      var parts = [];
      if (modal && modal.mode === 'create' && qi.quotaFull) {
        parts.push(h`<div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'down', body: h`Kuota outlet penuh (${qi.quota.used}/${qi.quota.total})${qi.licNo ? ' — lisensi ' + qi.licNo : ''}. Tambah Outlet Add-on License untuk membuat outlet baru.${' '}<button type="button" class="btn-sm-ghost" style="padding:2px 6px;color:var(--down);text-decoration:underline" data-admin-action="goto-license">Kelola Lisensi</button>` })}</div>`);
      }
      var locked = identityLocked();
      var fields = [];
      fields.push(ui.field({ label: 'Nama Outlet', required: true, error: errors.name, span: 1, control: h`<input value="${form.name || ''}" data-admin-field="name" class="input">` }));
      fields.push(ui.field({
        label: 'Kode Outlet', required: !locked, error: errors.code, span: 1,
        hint: locked ? 'terkunci — dipakai integrasi & import' : 'otomatis huruf kapital',
        control: locked
          ? h`<div style="${inputStyle()};display:flex;align-items:center;color:var(--text-300);font-family:var(--font-mono)">${form.code || ''}</div>`
          : h`<input value="${form.code || ''}" data-admin-field="code" class="input">`
      }));
      fields.push(ui.field({
        label: 'Format', span: 1, hint: locked ? 'terkunci — menentukan metodologi KPI' : undefined,
        control: locked
          ? h`<div style="${inputStyle()};display:flex;align-items:center;color:var(--text-300)">${D.formatLabel(form.format)}</div>`
          : h`<select class="select" data-admin-field="format">${(D.OUTLET_FORMATS || []).map(function (f) { return h`<option value="${f.id}"${f.id === form.format ? ' selected' : ''}>${f.label}</option>`; })}</select>`
      }));
      fields.push(ui.field({ label: 'Domain (otomatis)', span: 1, control: h`<div style="${inputStyle()};display:flex;align-items:center;color:var(--text-300)">${D.formatDomain(form.format) === 'retail' ? 'Retail' : 'F&B'}</div>` }));
      fields.push(ui.field({ label: 'Kota', span: 1, control: h`<input value="${form.city || ''}" data-admin-field="city" class="input">` }));
      fields.push(ui.field({ label: 'Provinsi', span: 1, control: h`<input value="${form.province || ''}" data-admin-field="province" class="input">` }));
      fields.push(ui.field({ label: 'Timezone', span: 1, control: h`<select class="select" data-admin-field="tz">${TIMEZONES.map(function (t) { return h`<option${t === form.tz ? ' selected' : ''}>${t}</option>`; })}</select>` }));
      fields.push(ui.field({ label: 'Jam Operasional', span: 1, control: h`<input placeholder="cth. 10:00–22:00" value="${form.hours || ''}" data-admin-field="hours" class="input">` }));
      fields.push(ui.field({ label: 'Kapasitas', span: 1, control: h`<input type="number" value="${form.capacity}" data-admin-field="capacity" class="input">` }));
      fields.push(ui.field({ label: 'Cohort (otomatis)', span: 1, hint: 'FR-H02 — mengikuti Domain & Format', control: h`<div style="${inputStyle()};display:flex;align-items:center;color:var(--text-300)">${D.cohortOf(form.format)}</div>` }));
      var L = TARGET_LABEL[D.formatDomain(form.format)];
      fields.push(ui.field({ label: L.primary, span: 1, hint: 'FR-H05 — target internal outlet ini; boleh beda dari outlet sekohort', control: h`<input type="number" step="${L.step}" placeholder="${L.ph1}" value="${form.targetPrimary != null ? form.targetPrimary : ''}" data-admin-field="targetPrimary" class="input">` }));
      fields.push(ui.field({ label: L.secondary, span: 1, hint: 'kosongkan bila belum ditetapkan', control: h`<input type="number" placeholder="${L.ph2}" value="${form.targetSecondary != null ? form.targetSecondary : ''}" data-admin-field="targetSecondary" class="input">` }));
      parts.push(h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">${fields}</div>`);
      if (modal && modal.mode === 'edit') {
        var editing = outlets.filter(function (o) { return o.id === modal.id; })[0];
        if (editing) {
          var hist = baselines[editing.id] || [];
          var bl = hist[hist.length - 1];
          parts.push(h`<div style="margin-top:4px;margin-bottom:14px;padding:12px 14px;border:1px solid var(--border-dim);border-radius:var(--radius)">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">${App.icon('CalendarCheck', 13, { style: 'color:var(--cyan)' })}<span style="flex:1;font-size:12.5px;font-weight:600;color:var(--text-100)">Baseline Historis</span>
            <button type="button" class="btn-sm-outline" data-admin-action="open-baseline-one" data-outlet-id="${editing.id}"${canBaseline(editing) ? '' : ' disabled'}>${bl ? 'Ganti Baseline' : 'Tetapkan Baseline'}</button></div>
            ${bl ? h`<div style="font-size:11.5px;color:var(--text-200);line-height:1.7"><b style="font-family:var(--font-mono)">${BL.baselineFmt(editing, bl.value)}</b> · versi ${bl.v} · ${BL.fmtRange(bl.start, bl.end)} · ${bl.eligible}/${BL.BASELINE_DAYS} hari layak · ditetapkan ${bl.by}, ${bl.at}${hist.length > 1 ? h`<div style="margin-top:6px;color:var(--text-300)">Riwayat: ${hist.slice(0, -1).reverse().map(function (x) { return 'v' + x.v + ' ' + BL.fmtRange(x.start, x.end) + ' (' + x.reason + ')'; }).join(' · ')}</div>` : ''}</div>`
              : h`<div style="font-size:11.5px;color:var(--text-300);line-height:1.6">Belum ditetapkan. Selama kosong, pembanding <b>Baseline historis</b> di Benchmarking tidak dapat dipilih untuk outlet ini.</div>`}
          </div>`);
        }
        parts.push(h`<div style="margin-top:6px">${ui.inlineNotice({ tone: 'warn', body: h`Perubahan berlaku langsung dan <b>berlaku surut</b>. Tanggal berlaku (FR-A08) belum tersedia, sehingga mengubah Kapasitas, Jam Operasional, Timezone, atau Target internal ikut menghitung ulang metric periode sebelumnya.` })}</div>`);
      }
      return h`${parts}`;
    }
    function saveOutlet() {
      var e = {};
      if (!String(form.name || '').trim()) e.name = 'Nama outlet wajib diisi';
      if (!String(form.code || '').trim()) e.code = 'Kode outlet wajib diisi';
      errors = e;
      if (Object.keys(e).length) { if (modalHandle) { modalHandle.setBody(outletModalBody()); modalHandle.setFooter(outletModalFooter(quotaInfo().quotaFull)); } return; }
      if (modal.mode === 'create') {
        var qi = quotaInfo();
        if (qi.quotaFull) return;
        var id = 'OUT-' + String(outlets.length + 1).padStart(2, '0');
        var created = Object.assign({}, form, {
          id: id, code: String(form.code).toUpperCase(), capacity: Number(form.capacity) || 0,
          targetPrimary: numOrNull(form.targetPrimary), targetSecondary: numOrNull(form.targetSecondary),
          status: 'setup', quotaSource: 'addon', zones: 0, sources: 0, quality: 'insufficient',
          openedAt: new Date().toISOString().slice(0, 10)
        });
        outlets = [created].concat(outlets);
        env.toast('success', 'Outlet baru dibuat (status: Setup)');
      } else {
        outlets = outlets.map(function (o) {
          return o.id === modal.id ? Object.assign({}, o, form, {
            code: String(form.code).toUpperCase(), capacity: Number(form.capacity) || 0,
            targetPrimary: numOrNull(form.targetPrimary), targetSecondary: numOrNull(form.targetSecondary)
          }) : o;
        });
        env.toast('success', 'Perubahan outlet tersimpan');
      }
      modal = null;
      if (modalHandle) { var hd = modalHandle; modalHandle = null; env.closeHandle(hd); }
      render();
    }
    function openOutletModal(mode, o) {
      if (mode === 'create') { form = Object.assign({}, emptyForm); modal = { mode: 'create' }; }
      else {
        form = Object.assign({}, o, {
          capacity: String(o.capacity),
          targetPrimary: o.targetPrimary != null ? o.targetPrimary : '',
          targetSecondary: o.targetSecondary != null ? o.targetSecondary : ''
        });
        modal = { mode: 'edit', id: o.id };
      }
      errors = {};
      modalHandle = env.track(ui.modal.open({
        title: mode === 'create' ? 'Tambah Outlet' : 'Edit Outlet',
        sub: mode === 'create' ? 'Outlet baru dimulai dengan status Setup' : form.code,
        width: 640,
        body: outletModalBody(),
        footer: outletModalFooter(quotaInfo().quotaFull),
        onClose: function () { modalHandle = null; modal = null; }
      }));
      wireOutletModal(modalHandle);
    }
    function wireOutletModal(handle) {
      if (!handle) return;
      handle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'modal-close') { var hd = modalHandle; modalHandle = null; env.closeHandle(hd); }
        else if (act === 'save-outlet') saveOutlet();
        else if (act === 'goto-license') { modal = null; var h2 = modalHandle; modalHandle = null; env.closeHandle(h2); env.navigateTo('esthink-license'); }
        else if (act === 'open-baseline-one') { var o = outlets.filter(function (x) { return x.id === b.getAttribute('data-outlet-id'); })[0]; if (o) openBaseline([o]); }
      });
      handle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t) return;
        var k = t.getAttribute('data-admin-field');
        if (k === 'format') {
          var next = t.value;
          var sameDomain = D.formatDomain(next) === D.formatDomain(form.format);
          form = sameDomain ? Object.assign({}, form, { format: next }) : Object.assign({}, form, { format: next, targetPrimary: '', targetSecondary: '' });
          handle.setBody(outletModalBody());
          return;
        }
        if (k === 'code') { form.code = t.value.toUpperCase(); t.value = form.code; return; }
        form[k] = t.value;
      });
    }

    // ---------- confirm dialog (local, so body buttons can be wired) ----------
    function openConfirm(opts) {
      confirmHandle = env.track(ui.modal.open({
        title: opts.title, danger: !!opts.danger, width: 440,
        body: opts.body,
        footer: h`<button type="button" class="btn-sm-outline" data-admin-action="confirm-cancel">Batal</button><button type="button" class="${opts.danger ? 'btn-sm-destructive' : 'btn-sm-primary'}" data-admin-action="confirm-ok"${opts.confirmDisabled ? ' disabled' : ''} style="min-width:110px;min-height:36px;justify-content:center">${opts.confirmLabel}</button>`,
        onClose: function () { confirmHandle = null; }
      }));
      confirmHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'goto-license') { closeConfirm(); env.navigateTo('esthink-license'); return; }
        if (act === 'confirm-cancel') closeConfirm();
        else if (act === 'confirm-ok') { var cb = opts.onConfirm; closeConfirm(); cb(); }
      });
    }
    function closeConfirm() { var hd = confirmHandle; confirmHandle = null; env.closeHandle(hd); }

    function runOutletConfirm() {
      var kind = confirmSt.kind, outlet = confirmSt.outlet;
      confirmSt = null;
      if (!outlet) return;
      if (kind === 'duplicate') {
        var id = 'OUT-' + String(outlets.length + 1).padStart(2, '0');
        var dup = Object.assign({}, outlet, { id: id, code: outlet.code + '-CPY', name: outlet.name + ' (Copy)', status: 'setup', zones: 0, sources: 0, quality: 'insufficient' });
        outlets = [dup].concat(outlets);
        env.toast('success', 'Konfigurasi disalin — review sebelum publish');
      } else if (kind === 'activate') {
        if (quotaInfo().quotaFull) { env.toast('error', 'Aktivasi ditolak — kuota outlet penuh'); render(); return; }
        outlets = outlets.map(function (o) { return o.id === outlet.id ? Object.assign({}, o, { status: 'active' }) : o; });
        env.toast('success', outlet.name + ' aktif — menempati 1 slot kuota');
      } else {
        outlets = outlets.map(function (o) { return o.id === outlet.id ? Object.assign({}, o, { status: 'locked' }) : o; });
        env.toast('success', 'Outlet dinonaktifkan (locked)');
      }
      render();
    }
    function confirmOutlet(kind, outlet) {
      confirmSt = { kind: kind, outlet: outlet };
      var meta = CONFIRM_META[kind];
      var qi = quotaInfo();
      var body;
      if (kind === 'duplicate') body = h`<div>Salin konfigurasi dari outlet seformat? Hasil dapat direview sebelum publish dan tercatat di audit log.</div>`;
      else if (kind === 'deactivate') body = h`<div>Outlet "${outlet.name}" akan dikunci dan tidak lagi menerima data baru. Slot kuotanya dikembalikan. Tindakan ini tercatat di audit log.</div>`;
      else {
        body = h`<div>
          <p style="margin:0 0 10px">Outlet "${outlet.name}" ${outlet.status === 'setup' ? 'akan diaktifkan pertama kali' : 'akan kembali aktif'} dan mulai menerima data. Tindakan ini tercatat di audit log.</p>
          ${qi.quotaFull
            ? ui.inlineNotice({ tone: 'down', body: h`Kuota outlet penuh (${qi.quota.used}/${qi.quota.total})${qi.licNo ? ' — lisensi ' + qi.licNo : ''}. Aktivasi menempati satu slot, jadi harus menambah Outlet Add-on License dulu.${' '}<button type="button" class="btn-sm-ghost" style="padding:2px 6px;color:var(--down);text-decoration:underline" data-admin-action="goto-license">Kelola Lisensi</button>` })
            : ui.inlineNotice({ tone: 'info', body: h`Kuota terpakai menjadi <b>${qi.quota.used + 1}/${qi.quota.total}</b>.` })}
          ${outlet.status === 'setup' && !qi.quotaFull ? h`<div style="margin-top:10px">${ui.inlineNotice({ tone: 'warn', body: h`Outlet ini belum melewati checklist <b>Implementation Readiness</b> (FR-L06). Mengaktifkan lebih awal berarti KPI-nya berjalan sebelum sumber data tervalidasi.` })}</div>` : ''}
        </div>`;
      }
      openConfirm({
        title: meta.title, confirmLabel: meta.label, danger: meta.danger,
        confirmDisabled: kind === 'activate' && qi.quotaFull,
        body: body, onConfirm: runOutletConfirm
      });
    }

    // ---------- baseline modal ----------
    var blState = null; // {targets, start, reason, openId}
    function blResults() {
      return blState.targets.map(function (o) {
        return { outlet: o, ev: BL.evaluatePeriod(o, blState.start), had: !!BL.activeBaseline(o.id, baselines) };
      });
    }
    function baselineBody() {
      var results = blResults();
      var failed = results.filter(function (r) { return !r.ev.ok; });
      var passed = results.filter(function (r) { return r.ev.ok; });
      var replacing = passed.some(function (r) { return r.had; });
      var reasonMissing = replacing && !String(blState.reason || '').trim();
      return h`
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">
          ${ui.field({ label: 'Tanggal mulai', required: true, span: 1, control: h`<input type="date" value="${blState.start}" max="${BL.yesterday()}" data-admin-field="bl-start" class="input">` })}
          ${ui.field({ label: 'Tanggal selesai (otomatis)', span: 1, control: h`<div style="${inputStyle()};display:flex;align-items:center;color:var(--text-300)">${BL.endOf(blState.start)}</div>` })}
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">
          ${results.map(function (r) {
            var bad = r.ev.days.filter(function (d) { return !d.ok; });
            return h`<div style="padding:9px 12px;border:1px solid var(--border-dim);border-radius:var(--radius)">
              <div style="display:flex;align-items:center;gap:8px">
                ${r.ev.ok ? App.icon('CheckCircle2', 14, { style: 'color:var(--up)' }) : App.icon('XCircle', 14, { style: 'color:var(--down)' })}
                <span style="flex:1;font-size:12.5px;color:var(--text-100);font-weight:500">${r.outlet.name}${r.had ? h`<span style="font-size:10.5px;color:var(--warn);margin-left:6px">menggantikan baseline lama</span>` : ''}</span>
                <span style="font-family:var(--font-mono);font-size:11.5px;color:${r.ev.ok ? 'var(--up)' : 'var(--down)'}">${r.ev.eligible}/${BL.BASELINE_DAYS} hari layak</span>
                ${bad.length > 0 ? h`<button type="button" class="btn-sm-ghost" style="padding:2px 6px;font-size:11px" data-admin-action="bl-toggle-days" data-outlet-id="${r.outlet.id}">${blState.openId === r.outlet.id ? 'Tutup' : bad.length + ' hari tidak layak'}</button>` : ''}
              </div>
              ${!r.ev.ok ? h`<div style="font-size:11px;color:var(--down);margin-top:4px;margin-left:22px">${r.ev.problems.join(' · ')}</div>` : ''}
              ${blState.openId === r.outlet.id ? h`<div style="margin-top:6px;margin-left:22px;display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;font-size:11px;color:var(--text-300)">${bad.map(function (d) { return h`<div><span style="font-family:var(--font-mono)">${d.date}</span> — ${d.reason}</div>`; })}</div>` : ''}
            </div>`;
          })}
        </div>
        ${replacing ? ui.field({ label: 'Alasan penggantian', required: true, error: reasonMissing ? 'Wajib diisi saat mengganti baseline' : undefined, control: h`<input value="${blState.reason || ''}" placeholder="cth. periode awal bertepatan dengan promo besar" data-admin-field="bl-reason" class="input">` }) : ''}
        ${ui.inlineNotice({ tone: 'info', body: h`Hari layak = data kamera pintu masuk dengan cakupan ≥ 95% <b>dan</b> batch POS hari itu sudah diterapkan. Baseline yang ditetapkan <b>tidak berubah</b> walau berkas POS lama diunggah ulang; baseline lama tetap tersimpan sebagai riwayat. Penetapan hanya oleh Org Admin dan tercatat di Audit Log.` })}`;
    }
    function baselineFooter() {
      var results = blResults();
      var passed = results.filter(function (r) { return r.ev.ok; });
      var replacing = passed.some(function (r) { return r.had; });
      var reasonMissing = replacing && !String(blState.reason || '').trim();
      var dis = (!passed.length || reasonMissing) ? ' disabled' : '';
      return h`<button type="button" class="btn-sm-outline" data-admin-action="bl-close">Batal</button><button type="button" class="btn-sm"${App.raw(dis)} data-admin-action="bl-apply">${App.icon('CalendarCheck', 13)} Tetapkan untuk ${passed.length} outlet</button>`;
    }
    function openBaseline(targets) {
      var d = new Date(BL.yesterday() + 'T00:00:00');
      d.setDate(d.getDate() - (BL.BASELINE_DAYS - 1));
      blState = { targets: targets, start: d.toISOString().slice(0, 10), reason: '', openId: null };
      blHandle = env.track(ui.modal.open({
        title: targets.length === 1 ? 'Tetapkan Baseline — ' + targets[0].name : 'Tetapkan Baseline — ' + targets.length + ' outlet',
        sub: 'Periode ' + BL.BASELINE_DAYS + ' hari yang sudah selesai · minimal ' + BL.MIN_ELIGIBLE_DAYS + ' hari layak · total pengunjung ≥ ' + BL.MIN_VISITORS.toLocaleString('id-ID'),
        width: 640,
        body: baselineBody(),
        footer: baselineFooter(),
        onClose: function () { blHandle = null; blState = null; }
      }));
      blHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b || !blState) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'bl-close') { var hd = blHandle; blHandle = null; blState = null; env.closeHandle(hd); }
        else if (act === 'bl-toggle-days') { blState.openId = blState.openId === b.getAttribute('data-outlet-id') ? null : b.getAttribute('data-outlet-id'); blHandle.setBody(baselineBody()); }
        else if (act === 'bl-apply') applyBaseline();
      });
      blHandle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t || !blState) return;
        var k = t.getAttribute('data-admin-field');
        if (k === 'bl-start') blState.start = t.value;
        else if (k === 'bl-reason') blState.reason = t.value;
        else return;
        blHandle.setBody(baselineBody());
        blHandle.setFooter(baselineFooter());
        var nr = blHandle.el.querySelector('[data-admin-field="bl-reason"]');
        if (nr) { nr.focus(); var v = nr.value.length; try { nr.setSelectionRange(v, v); } catch (e2) {} }
      });
    }
    function applyBaseline() {
      if (!blState) return;
      var results = blResults();
      var passed = results.filter(function (r) { return r.ev.ok; }).map(function (r) { return r.outlet; });
      var failed = results.filter(function (r) { return !r.ev.ok; }).map(function (r) { return r.outlet; });
      var start = blState.start, reason = String(blState.reason || '').trim();
      var all = baselines;
      passed.forEach(function (o) { all = BL.setBaseline(o, start, { reason: reason }); });
      baselines = all;
      var hd = blHandle; blHandle = null; blState = null; env.closeHandle(hd);
      picked = [];
      env.toast(failed.length ? 'info' : 'success', 'Baseline ditetapkan untuk ' + passed.length + ' outlet' + (failed.length ? ' · ' + failed.length + ' tidak memenuhi syarat' : ''));
      render();
    }

    // ---------- DomainSites (non-retail packs) ----------
    function siteQuotaOf(packObj, all) { return S.siteQuota(packObj, all); }
    function dsCommit(list) { return S.saveSites(list); }
    function dsSave() {
      var p = S.packOf(ds.packKey);
      var all = S.loadSites();
      var f = ds.form, e = {};
      if (!String(f.name || '').trim()) e.name = 'Wajib diisi';
      if (!String(f.code || '').trim()) e.code = 'Wajib diisi';
      else if (all.some(function (s) { return s.code === String(f.code).trim() && s.id !== (ds.modal && ds.modal.id); })) e.code = 'Kode sudah dipakai';
      if (!String(f.city || '').trim()) e.city = 'Wajib diisi';
      if (!String(f.hours || '').trim()) e.hours = 'Wajib diisi';
      if (f.capacity === '' || Number(f.capacity) < 0 || Number.isNaN(Number(f.capacity))) e.capacity = 'Isi angka 0 atau lebih';
      ds.errors = e;
      if (Object.keys(e).length) { if (modalHandle) { modalHandle.setBody(siteModalBody(p)); } return; }
      var rec = { name: String(f.name).trim(), code: String(f.code).trim(), type: f.type, city: String(f.city).trim(), tz: f.tz, hours: String(f.hours).trim(), capacity: Number(f.capacity) };
      if (ds.modal.mode === 'create') {
        var sites = all.filter(function (s) { return s.pack === p.key; });
        var quota = siteQuotaOf(p, all);
        var src = sites.filter(function (s) { return s.status !== 'locked'; }).length < quota.free ? 'Gratis' : 'Add-on';
        dsCommit(all.concat([Object.assign({ id: 'site-' + Date.now().toString(36), pack: p.key, status: 'setup', quotaSource: src }, rec)]));
        env.toast('success', rec.name + ' didaftarkan dengan status Setup');
      } else {
        dsCommit(all.map(function (s) { return s.id === ds.modal.id ? Object.assign({}, s, rec) : s; }));
        env.toast('success', 'Perubahan disimpan');
      }
      ds.modal = null;
      if (modalHandle) { var hd = modalHandle; modalHandle = null; env.closeHandle(hd); }
      render();
    }
    function siteModalBody(p) {
      var quota = siteQuotaOf(p, S.loadSites());
      var f = ds.form, e = ds.errors || {};
      var parts = [];
      if (ds.modal && ds.modal.mode === 'create' && quota.full) {
        parts.push(h`<div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'down', body: h`Kuota ${p.plural} penuh (${quota.used}/${quota.total}). Tambah Add-on License ${p.name} untuk mendaftarkan yang baru.${' '}<button type="button" class="btn-sm-ghost" style="padding:2px 6px;color:var(--down);text-decoration:underline" data-admin-action="goto-license">Kelola Lisensi</button>` })}</div>`);
      }
      var fields = [];
      fields.push(ui.field({ label: 'Nama ' + p.site, required: true, error: e.name, span: 1, control: h`<input value="${f.name || ''}" data-admin-field="name" class="input">` }));
      fields.push(ui.field({ label: 'Kode', required: true, error: e.code, span: 1, hint: 'otomatis huruf kapital · cth. ' + p.prefix + '-XXX', control: h`<input value="${f.code || ''}" data-admin-field="code" class="input">` }));
      fields.push(ui.field({ label: 'Jenis', span: 1, hint: 'menentukan cohort benchmark', control: h`<select class="select" data-admin-field="type">${p.types.map(function (t) { return h`<option${t === f.type ? ' selected' : ''}>${t}</option>`; })}</select>` }));
      fields.push(ui.field({ label: 'Kota', required: true, error: e.city, span: 1, control: h`<input value="${f.city || ''}" data-admin-field="city" class="input">` }));
      fields.push(ui.field({ label: 'Jam operasional', required: true, error: e.hours, span: 1, hint: 'cth. 24 jam, 07:00–21:00, 3 shift', control: h`<input value="${f.hours || ''}" data-admin-field="hours" class="input">` }));
      fields.push(ui.field({ label: 'Zona waktu', span: 1, control: h`<select class="select" data-admin-field="tz">${TIMEZONES.map(function (t) { return h`<option${t === f.tz ? ' selected' : ''}>${t}</option>`; })}</select>` }));
      fields.push(ui.field({ label: p.capLabel + ' (' + p.capUnit + ')', required: true, error: e.capacity, span: 1, hint: p.capHint, control: h`<input type="number" min="0" value="${f.capacity}" data-admin-field="capacity" class="input">` }));
      parts.push(h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">${fields}</div>`);
      return h`${parts}`;
    }
    function openSiteModal(mode, s) {
      var p = S.packOf(ds.packKey);
      if (mode === 'create') { ds.form = blankSite(p); ds.modal = { mode: 'create' }; }
      else { ds.form = { name: s.name, code: s.code, type: s.type, city: s.city, tz: s.tz, hours: s.hours, capacity: String(s.capacity != null ? s.capacity : '') }; ds.modal = { mode: 'edit', id: s.id }; }
      ds.errors = {};
      var quota = siteQuotaOf(p, S.loadSites());
      modalHandle = env.track(ui.modal.open({
        title: mode === 'create' ? 'Tambah ' + p.site : 'Edit ' + p.site,
        sub: mode === 'create' ? 'Domain Pack ' + p.name + ' · dimulai dengan status Setup' : ds.form.code,
        width: 640,
        body: siteModalBody(p),
        footer: h`<button type="button" class="btn-sm-outline" data-admin-action="modal-close">Batal</button><button type="button" class="btn-sm"${mode === 'create' && quota.full ? ' disabled' : ''} data-admin-action="save-site">Simpan</button>`,
        onClose: function () { modalHandle = null; if (ds) ds.modal = null; }
      }));
      modalHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'modal-close') { var hd = modalHandle; modalHandle = null; env.closeHandle(hd); }
        else if (act === 'save-site') dsSave();
        else if (act === 'goto-license') { if (ds) ds.modal = null; var h2 = modalHandle; modalHandle = null; env.closeHandle(h2); env.navigateTo('esthink-license'); }
      });
      modalHandle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t || !ds) return;
        var k = t.getAttribute('data-admin-field');
        if (k === 'code') { ds.form.code = t.value.toUpperCase(); t.value = ds.form.code; return; }
        ds.form[k] = t.value;
      });
    }
    function dsRunConfirm() {
      var kind = ds.confirm.kind, site = ds.confirm.site;
      ds.confirm = null;
      var all = S.loadSites();
      dsCommit(all.map(function (s) { return s.id === site.id ? Object.assign({}, s, { status: kind === 'activate' ? 'active' : 'locked' }) : s; }));
      env.toast('success', kind === 'activate' ? site.name + ' diaktifkan' : site.name + ' dinonaktifkan (locked)');
      render();
    }
    function confirmSite(kind, site) {
      ds.confirm = { kind: kind, site: site };
      var p = S.packOf(ds.packKey);
      var quota = siteQuotaOf(p, S.loadSites());
      var blocked = kind === 'activate' && site.status === 'locked' && quota.full;
      var body = kind === 'activate'
        ? (blocked
          ? ui.inlineNotice({ tone: 'down', body: 'Kuota ' + p.plural + ' penuh (' + quota.used + '/' + quota.total + '). Tambah Add-on License ' + p.name + ' sebelum mengaktifkan kembali.' })
          : h`<div>KPI ${p.name} untuk <b>${site.name}</b> mulai dihitung setelah sumber datanya tersambung.</div>`)
        : h`<div>Data <b>${site.name}</b> tetap tersimpan, tetapi dashboard dan alert-nya berhenti diperbarui, dan kuotanya dilepas.</div>`;
      openConfirm({
        title: (kind === 'activate' ? 'Aktifkan ' : 'Nonaktifkan ') + site.name + '?',
        confirmLabel: kind === 'activate' ? 'Aktifkan' : 'Nonaktifkan',
        danger: kind === 'deactivate', confirmDisabled: blocked,
        body: body, onConfirm: dsRunConfirm
      });
    }
    function domainSitesBody() {
      var p = S.packOf(ds.packKey);
      var all = S.loadSites();
      var sites = all.filter(function (s) { return s.pack === p.key; });
      var quota = siteQuotaOf(p, all);
      var qq = String(ds.q || '').toLowerCase();
      var filtered = sites.filter(function (s) { return !qq || (s.code + ' ' + s.name + ' ' + s.type + ' ' + s.city).toLowerCase().indexOf(qq) >= 0; });
      var iconName = { hc: 'HeartPulse', mfg: 'Factory', bld: 'Building2' }[p.key] || 'Building2';
      var tableBody;
      if (filtered.length === 0) {
        tableBody = h`<div>${ui.emptyState({ icon: iconName, title: sites.length ? 'Tidak ada yang cocok' : 'Belum ada ' + p.plural, hint: sites.length ? 'Ubah kata pencarian.' : 'Daftarkan ' + p.plural + ' pertama untuk Domain Pack ' + p.name + '.' })}</div>`;
      } else {
        tableBody = h`<div style="overflow-x:auto"><table class="table dtable">
          <thead><tr><th>Kode</th><th>Nama</th><th>Jenis</th><th>Kota</th><th>Cohort</th><th>Jam operasional</th><th style="text-align:right">${p.capLabel}</th><th>Sumber kuota</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>${filtered.map(function (s) {
            var sm = SITE_STATUS_META[s.status] || ['badge-info', s.status];
            return h`<tr>
              <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-300);white-space:nowrap">${s.code}</td>
              <td style="font-weight:600;color:var(--text-100)">${s.name}</td>
              <td style="font-size:12px">${s.type}</td>
              <td style="font-size:12px">${s.city}</td>
              <td style="font-size:11.5px;color:var(--text-300)">${S.siteCohort(s)}</td>
              <td style="font-family:var(--font-mono);font-size:11.5px;white-space:nowrap">${s.hours} <span style="color:var(--text-300)">${s.tz}</span></td>
              <td style="text-align:right;font-family:var(--font-mono);font-size:12px;white-space:nowrap">${s.capacity ? nf.format(s.capacity) + ' ' + p.capUnit : '—'}</td>
              <td style="font-size:12px">${s.quotaSource}</td>
              <td><span class="badge ${sm[0]}">${sm[1]}</span></td>
              <td style="white-space:nowrap">
                <button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit ${s.name}" data-admin-action="site-edit" data-site-id="${s.id}" style="padding:6px">${App.icon('Pencil', 14)}</button>
                ${s.status === 'active'
                  ? h`<button type="button" class="btn-sm-ghost" title="Nonaktifkan" aria-label="Nonaktifkan ${s.name}" data-admin-action="site-deactivate" data-site-id="${s.id}" style="padding:6px;color:var(--down)">${App.icon('Ban', 14)}</button>`
                  : h`<button type="button" class="btn-sm-ghost" title="Aktifkan" aria-label="Aktifkan ${s.name}" data-admin-action="site-activate" data-site-id="${s.id}" style="padding:6px;color:var(--up)">${App.icon('CheckCircle2', 14)}</button>`}
              </td></tr>`;
          })}</tbody></table></div>`;
      }
      return h`
        <div class="g4 mb-4">
          ${ui.kpiCard({ label: 'Total ' + p.site, value: String(sites.length), tone: 'cyan', icon: iconName })}
          ${ui.kpiCard({ label: 'Aktif', value: String(sites.filter(function (s) { return s.status === 'active'; }).length), tone: 'up' })}
          ${ui.kpiCard({ label: 'Setup / Locked', value: sites.filter(function (s) { return s.status === 'setup'; }).length + ' / ' + sites.filter(function (s) { return s.status === 'locked'; }).length, tone: 'warn', sub: 'Setup = belum diaktifkan' })}
          ${ui.kpiCard({ label: 'Kuota Terpakai', value: quota.used + '/' + quota.total, tone: quota.full ? 'down' : 'cyan', sub: quota.full ? h`<span style="color:var(--down)">Penuh — perlu Add-on License</span>` : h`<span style="color:var(--text-300)">${quota.free} gratis Module License + ${quota.addon} add-on</span>` })}
        </div>
        ${ui.sectionCard({
          title: 'Daftar ' + p.site,
          sub: filtered.length + ' dari ' + sites.length + ' ' + p.plural + ' · Domain Pack ' + p.name,
          pad: false,
          actions: h`<div style="display:flex;gap:8px;align-items:center">${ui.searchInput({ id: 'outlet-search', value: ds.q || '', placeholder: 'Cari nama/kode ' + p.plural + '…', width: 250 })}<button type="button" class="btn-sm" data-admin-action="site-add">${App.icon('Plus', 13)} Tambah ${p.site}</button></div>`,
          body: h`${tableBody}`
        })}
        <div style="margin-top:12px">${ui.inlineNotice({ tone: 'info', body: h`Setelah ${p.plural} didaftarkan, ${p.next}. Cohort benchmark mengikuti jenisnya, dan kuota mengikuti Module License ${p.name} (tidak bisa dipindah dari Domain Pack lain).` })}</div>`;
    }

    // ---------- retail body ----------
    function retailBody() {
      var qi = quotaInfo();
      var quota = qi.quota;
      var filtered = filteredOutlets();
      var eligible = filtered.filter(canBaseline);
      var allPicked = eligible.length > 0 && eligible.every(function (o) { return picked.indexOf(o.id) >= 0; });
      var tableBody;
      if (mock === 'loading') tableBody = ui.tableSkeleton(15, 5);
      else if (filtered.length === 0) tableBody = h`<tbody><tr><td colspan="15">${ui.emptyState({ title: 'Outlet tidak ditemukan', hint: 'Coba kata kunci lain, atau tambah outlet baru.' })}</td></tr></tbody>`;
      else tableBody = h`<tbody>${filtered.map(function (o) {
        var domain = D.formatDomain(o.format);
        var sm = STATUS_META[o.status] || ['badge-unknown', o.status];
        var bl = BL.activeBaseline(o.id, baselines);
        return h`<tr>
          <td><input type="checkbox" aria-label="Pilih ${o.name}" data-admin-field="pick-one" data-outlet-id="${o.id}"${canBaseline(o) ? '' : ' disabled title="Outlet terkunci lisensi"'}${picked.indexOf(o.id) >= 0 ? ' checked' : ''} class="input"></td>
          <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-300)">${o.code}</td>
          <td style="font-weight:500;color:var(--text-100);font-size:12.5px">${o.name}</td>
          <td style="font-size:12px">${D.formatLabel(o.format)}</td>
          <td><span class="badge ${domain === 'retail' ? 'badge-cyan' : 'badge-info'}">${domain === 'retail' ? 'Retail' : 'F&B'}</span></td>
          <td style="font-size:12px;color:var(--text-200)">${o.city}</td>
          <td style="font-size:11.5px;color:var(--text-300)">${D.cohortOf(o.format)}</td>
          <td style="font-family:var(--font-mono);font-size:11px">${o.hours}</td>
          <td style="font-family:var(--font-mono);font-size:12px">${o.capacity}</td>
          <td style="font-size:11.5px;color:${o.targetPrimary == null ? 'var(--text-300)' : 'var(--text-200)'}">${o.targetPrimary == null ? '—' : (D.formatDomain(o.format) === 'retail' ? o.targetPrimary + '%' : o.targetPrimary)}</td>
          <td style="font-size:11px;white-space:nowrap">${bl ? h`<span title="Versi ${bl.v} · ${BL.fmtRange(bl.start, bl.end)} · ${bl.eligible}/${BL.BASELINE_DAYS} hari layak"><span style="font-family:var(--font-mono);color:var(--text-200)">${BL.baselineFmt(o, bl.value)}</span><span style="color:var(--text-300)"> · v${bl.v}</span></span>` : h`<span style="color:var(--text-300)">Belum ditetapkan</span>`}</td>
          <td style="font-size:11px">${o.quotaSource === 'free' ? 'Gratis' : 'Add-on'}</td>
          <td>${ui.qualityBadge(o.quality, true)}</td>
          <td><span class="badge ${sm[0]}">${sm[1]}</span></td>
          <td><div style="display:flex;gap:5px">
            <button type="button" class="btn-sm-ghost" aria-label="Edit ${o.name}" data-admin-action="outlet-edit" data-outlet-id="${o.id}">${App.icon('Pencil', 12)}</button>
            <button type="button" class="btn-sm-ghost" aria-label="Duplikat ${o.name}" data-admin-action="outlet-duplicate" data-outlet-id="${o.id}">${App.icon('Copy', 12)}</button>
            <button type="button" class="btn-sm-ghost" aria-label="Tetapkan baseline ${o.name}" data-admin-action="outlet-baseline" data-outlet-id="${o.id}"${canBaseline(o) ? '' : ' disabled title="Outlet terkunci lisensi"'} title="${canBaseline(o) ? (bl ? 'Ganti baseline' : 'Tetapkan baseline') : 'Outlet terkunci lisensi'}">${App.icon('CalendarCheck', 12)}</button>
            ${o.status === 'active'
              ? h`<button type="button" class="btn-sm-ghost" style="color:var(--down)" aria-label="Nonaktifkan ${o.name}" title="Nonaktifkan — slot kuota dikembalikan" data-admin-action="outlet-deactivate" data-outlet-id="${o.id}">${App.icon('Ban', 12)}</button>`
              : h`<button type="button" class="btn-sm-ghost" style="color:var(--up)" aria-label="Aktifkan ${o.name}" title="Aktifkan — menempati 1 slot kuota" data-admin-action="outlet-activate" data-outlet-id="${o.id}">${App.icon('CheckCircle2', 12)}</button>`}
          </div></td></tr>`;
      })}</tbody>`;
      return h`
        <div class="g4 mb-4">
          ${ui.kpiCard({ label: 'Total Outlet', value: String(outlets.length), tone: 'cyan', icon: 'Building2' })}
          ${ui.kpiCard({ label: 'Aktif', value: String(outlets.filter(function (o) { return o.status === 'active'; }).length), tone: 'up' })}
          ${ui.kpiCard({ label: 'Locked', value: String(outlets.filter(function (o) { return o.status === 'locked'; }).length), tone: 'down' })}
          ${ui.kpiCard({ label: 'Kuota Terpakai', value: quota.used + '/' + quota.total, tone: qi.quotaFull ? 'down' : 'cyan', sub: qi.quotaFull ? h`<span style="color:var(--down)">Penuh — perlu Add-on License</span>` : h`<span style="color:var(--text-300)">${quota.free} gratis Module License + ${quota.addon} add-on</span>` })}
        </div>
        ${ui.sectionCard({
          title: 'Daftar Outlet',
          sub: filtered.length + ' dari ' + outlets.length + ' outlet',
          pad: false,
          actions: h`<div style="display:flex;gap:8px;align-items:center"><button type="button" class="btn-sm-outline" data-admin-action="baseline-set-all"${picked.length ? '' : ' disabled title="Centang outlet untuk menetapkan baseline sekaligus"'}>${App.icon('CalendarCheck', 13)} Tetapkan Baseline${picked.length ? ' (' + picked.length + ')' : ''}</button>${ui.searchInput({ id: 'outlet-search', value: q, placeholder: 'Cari nama/kode outlet…' })}</div>`,
          body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr>
            <th style="width:28px"><input type="checkbox" aria-label="Pilih semua outlet" data-admin-field="pick-all"${allPicked ? ' checked' : ''} class="input"></th>
            <th>Kode</th><th>Nama</th><th>Format</th><th>Domain</th><th>Kota</th><th>Cohort</th><th>Jam</th><th>Kapasitas</th><th>Target</th><th>Baseline</th><th>Sumber Kuota</th><th>Quality</th><th>Status</th><th>Aksi</th>
          </tr></thead>${tableBody}</table></div>`
        })}`;
    }

    function render() {
      if (env.isDisposed()) return;
      var SITE_PACKS = S.SITE_PACKS || [];
      var activeCount = SITE_PACKS.filter(function (p) { return p.status === 'active'; }).length;
      var body = h`
        <div class="card px-[15px] py-[15px]" style="display:flex;flex-direction:row;flex-wrap:wrap;gap:24px;align-items:center;justify-content:space-between;margin-bottom:16px">
          <div style="display:flex;gap:28px;flex-wrap:wrap">
            <div><div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.06em">Organisasi</div><div style="font-size:14.5px;font-weight:600;color:var(--text-100)">${D.ORG.name}</div></div>
            <div><div style="font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.06em">Domain Pack aktif</div><div style="font-size:14.5px;font-weight:600;color:var(--text-100)">${activeCount} dari ${SITE_PACKS.length}</div></div>
          </div>
          <button type="button" class="btn-sm-outline" data-admin-action="manage-license">${App.icon('Lock', 13)} Kelola Lisensi</button>
        </div>
        <div role="group" aria-label="Domain Pack" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:16px">
          ${SITE_PACKS.map(function (p) {
            var on = pack === p.key;
            var n = p.key === 'retail' ? outlets.length : S.loadSites().filter(function (x) { return x.pack === p.key; }).length;
            return h`<button type="button" aria-pressed="${on ? 'true' : 'false'}" data-admin-action="pack-select" data-pack="${p.key}" class="card px-[14px] py-[12px]" style="text-align:left;cursor:pointer;border:${on ? '2px solid var(--cyan)' : '1px solid var(--border-base)'};background:${on ? 'rgba(99,102,241,.06)' : 'transparent'}">
              <div style="display:flex;align-items:center;gap:8px;justify-content:space-between"><span style="font-size:13.5px;font-weight:700;color:var(--text-100)">${p.name}</span><span class="badge ${p.status === 'active' ? 'badge-up' : 'badge-warn'}">${p.status === 'active' ? 'Active' : 'Locked'}</span></div>
              <div style="font-size:11px;color:var(--text-300);margin:3px 0 6px">${p.desc}</div>
              <div style="font-size:12px;color:var(--text-200)"><b style="font-family:var(--font-mono)">${n}</b> ${p.plural} <span style="color:var(--text-300);font-family:var(--font-mono);font-size:10.5px">· ${p.version}</span></div>
            </button>`;
          })}
        </div>
        ${pack !== 'retail' && ds ? domainSitesBody() : retailBody()}`;
      var actions = pack === 'retail'
        ? h`<button type="button" class="btn-sm" data-admin-action="outlet-add">${App.icon('Plus', 13)} Tambah Outlet</button>`
        : '';
      el.innerHTML = String(env.pageShell('Site & Domain Pack', 'Domain Pack yang aktif dan site di tiap domain: outlet, rumah sakit/klinik, plant, dan gedung', actions, body));
      if (searching) {
        var si = el.querySelector('#outlet-search');
        if (si) { si.focus(); try { si.setSelectionRange(si.value.length, si.value.length); } catch (e) {} }
        searching = false;
      }
    }

    // ---------- page events ----------
    function findOutlet(id) { return outlets.filter(function (o) { return o.id === id; })[0] || null; }
    function findSite(id) { return S.loadSites().filter(function (s) { return s.id === id; })[0] || null; }
    function onClick(e) {
      var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-admin-action');
      var oid = b.getAttribute('data-outlet-id');
      if (act === 'pack-select') {
        pack = b.getAttribute('data-pack');
        ds = pack !== 'retail' ? freshDs(S.packOf(pack)) : null;
        render();
      } else if (act === 'manage-license') env.navigateTo('esthink-license');
      else if (act === 'outlet-add') openOutletModal('create');
      else if (act === 'outlet-edit') { var o1 = findOutlet(oid); if (o1) openOutletModal('edit', o1); }
      else if (act === 'outlet-duplicate') { var o2 = findOutlet(oid); if (o2) confirmOutlet('duplicate', o2); }
      else if (act === 'outlet-deactivate') { var o3 = findOutlet(oid); if (o3) confirmOutlet('deactivate', o3); }
      else if (act === 'outlet-activate') { var o4 = findOutlet(oid); if (o4) confirmOutlet('activate', o4); }
      else if (act === 'outlet-baseline') { var o5 = findOutlet(oid); if (o5) openBaseline([o5]); }
      else if (act === 'baseline-set-all') { var tg = outlets.filter(function (o) { return picked.indexOf(o.id) >= 0; }); if (tg.length) openBaseline(tg); }
      else if (act === 'site-add') { if (ds) openSiteModal('create'); }
      else if (act === 'site-edit') { var s1 = findSite(b.getAttribute('data-site-id')); if (s1 && ds) openSiteModal('edit', s1); }
      else if (act === 'site-deactivate') { var s2 = findSite(b.getAttribute('data-site-id')); if (s2) confirmSite('deactivate', s2); }
      else if (act === 'site-activate') { var s3 = findSite(b.getAttribute('data-site-id')); if (s3) confirmSite('activate', s3); }
    }
    function onChange(e) {
      var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
      if (!t) return;
      var k = t.getAttribute('data-admin-field');
      if (k === 'pick-all') {
        picked = t.checked ? filteredOutlets().filter(canBaseline).map(function (o) { return o.id; }) : [];
        render();
      } else if (k === 'pick-one') {
        var id = t.getAttribute('data-outlet-id');
        picked = t.checked ? picked.concat([id]) : picked.filter(function (x) { return x !== id; });
        render();
      }
    }
    function onSearch(e) {
      if (!e.target.closest || !e.target.closest('[data-va3-search]')) return;
      var v = e.detail && e.detail.value != null ? e.detail.value : e.target.value;
      if (pack !== 'retail' && ds) ds.q = v; else q = v;
      searching = true;
      render();
    }
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    el.addEventListener('va3:search', onSearch);

    render();

    return function dispose() {
      timers.forEach(clearTimeout);
      el.removeEventListener('click', onClick);
      el.removeEventListener('change', onChange);
      el.removeEventListener('va3:search', onSearch);
      [modalHandle, blHandle, confirmHandle].forEach(function (hd) { if (hd) env.closeHandle(hd); });
      modalHandle = blHandle = confirmHandle = null;
    };
  }
})();
