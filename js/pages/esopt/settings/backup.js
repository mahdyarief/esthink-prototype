// Backup & Disaster Recovery (navId: backup) — port of HEAD BackupDR.jsx to native HTML.
// Libs: lib/api.js (BackupJobs, DRPlans, Assets, nextCode), lib/backupHistory.js
// (versionsOfJob, addVersion, recordBackup, downloadConfig, VERSION_STATUS).
// Create/Edit form uses App.ui.modal; detail panel keeps React so-back/slide-over markup.
App.page('backup', async function (el, ctx) {
  'use strict';
  var h = App.h;
  var icon = App.icon;
  var API = null, BH = null;
  try {
    API = await App.lib('lib/api.js');
    BH = await App.lib('lib/backupHistory.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var INP = App.css({ width: '100%', background: 'var(--bg-overlay)', border: '1px solid var(--border-base)', borderRadius: 'var(--radius)', padding: '8px 10px', fontSize: 12.5, color: 'var(--text-100)', outline: 'none', boxSizing: 'border-box' });
  var VENDORS = ['Cisco', 'Fortinet'];
  var SCHEDULES = ['Harian 02:00', 'Mingguan (Minggu 03:00)', 'Bulanan (Tgl 1, 04:00)'];
  var EMPTY_JOB = { name: '', vendor: 'Cisco', asset: '', target: '', method: 'SSH', username: '', password: '', enable: '', schedule: 'Harian 02:00' };
  function nowJakarta() { return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).slice(0, 16); }
  function mockConfig(j) {
    return j.vendor === 'Fortinet'
      ? '#config-version=FGT-7.4\n#backup: ' + j.name + ' (' + j.target + ')\nconfig system global\n  set hostname "' + j.name + '"\nend\nconfig firewall policy\n  edit 1\n    set srcintf "port1"\n    set action accept\n  next\nend\n'
      : '! Cisco IOS config backup — ' + j.name + ' (' + j.target + ')\n!\nhostname ' + j.name + '\n!\ninterface GigabitEthernet0/0\n ip address dhcp\n no shutdown\n!\nline vty 0 4\n transport input ssh\n!\nend\n';
  }
  function backupFromDB(b) { var o = Object.assign({}, b); o._uuid = b.id; o.id = b.code; o.last = b.last_run; o.next = b.next_run; return o; }
  function drFromDB(p) { var o = Object.assign({}, p); o._uuid = p.id; return o; }
  function statusBadge(status) {
    if (status === 'success') return h`<span class="badge badge-up">Sukses</span>`;
    if (status === 'failed') return h`<span class="badge badge-critical">Gagal</span>`;
    if (status === 'running') return h`<span class="badge badge-warn" style="display:flex;align-items:center;gap:4px">${icon('RefreshCw', 10, { style: 'animation:spin 1.2s linear infinite' })} Berjalan</span>`;
    return '';
  }
  var tenantId = ctx.tenantId || null;
  var navParams = ctx.params || {};
  var st = {
    tab: navParams._tab || 'backup',
    runningId: null, testingId: null, backups: null, drPlans: null, err: null,
    form: Object.assign({}, EMPTY_JOB), saving: false, versionTick: 0,
    detail: null, note: null, assetList: [], disposed: false,
    versionsMap: {}, timer: null,
  };
  var fb = { handle: null, editing: null, formErr: '' };
  var reopenForm = false;

  function backupRows() { return st.backups || []; }
  function drRows() { return st.drPlans || []; }
  function assetOf(job) {
    if (!job) return null;
    var f = st.assetList.filter(function (a) { return a.code === job.asset; });
    return f[0] || null;
  }
  function vendorAssets() {
    var v = String(st.form.vendor || '').toLowerCase();
    return st.assetList.filter(function (a) { return a.vendor && a.vendor.toLowerCase().indexOf(v) !== -1; });
  }
  function computeVersions() {
    var map = {};
    backupRows().forEach(function (j) { map[j.id] = BH.versionsOfJob(tenantId, j.id); });
    st.versionsMap = map;
  }
  function afterLoad() {
    if (st.disposed) return;
    computeVersions();
    if (st.detail && st.backups) {
      var fresh = backupRows().filter(function (x) { return x._uuid === st.detail._uuid; })[0];
      if (fresh) st.detail = fresh;
    }
    var code = navParams.jobId;
    if (code && backupRows().length) {
      var j = backupRows().filter(function (x) { return x.id === code; })[0];
      if (j) { st.tab = 'backup'; st.detail = j; }
    }
    render();
  }
  function load() {
    if (!tenantId || st.disposed) return;
    API.BackupJobs.list(tenantId).then(function (d) {
      if (st.disposed) return;
      st.backups = (d || []).map(backupFromDB);
      afterLoad();
    }).catch(function (e) { if (!st.disposed) { st.err = e.message; render(); } });
    API.DRPlans.list(tenantId).then(function (d) {
      if (st.disposed) return;
      st.drPlans = (d || []).map(drFromDB);
      render();
    }).catch(function (e) { if (!st.disposed) { st.err = e.message; render(); } });
  }
  function loadAssets() {
    if (!tenantId) return;
    API.Assets.list(tenantId).then(function (d) {
      if (st.disposed) return;
      st.assetList = (d || []).map(function (a) {
        return { code: a.code, name: a.name || a.code, ip: a.ip, vendor: a.vendor || '', site: a.site || '', model: a.model || '' };
      });
    }).catch(function () {});
  }
  function findJob(uuid) { return backupRows().filter(function (j) { return String(j._uuid) === String(uuid); })[0] || null; }
  function findPlan(uuid) { return drRows().filter(function (p) { return String(p._uuid) === String(uuid); })[0] || null; }

  async function triggerBackup(job) {
    if (st.runningId || !job) return;
    st.runningId = job.id;
    render();
    try {
      await API.BackupJobs.update(job._uuid, { status: 'running' });
      load();
      var now = nowJakarta();
      await new Promise(function (res) {
        var id = setTimeout(res, 3000);
        st.timer = { id: id, res: res };
      });
      st.timer = null;
      if (st.disposed) return;
      await API.BackupJobs.update(job._uuid, { status: 'success', last_run: now });
      var prev = BH.versionsOfJob(tenantId, job.id).filter(function (v) { return v.content; })[0] || null;
      var fresh = prev ? prev.content : mockConfig(job);
      var out = BH.recordBackup(tenantId, job.id, fresh, now, {
        size: job.size && job.size !== '—' ? job.size : '18 KB',
        duration: '00:31',
        note: 'Perubahan terdeteksi saat backup manual',
      });
      st.note = out.changed
        ? { tone: 'up', text: job.name + ': config berubah — hasil baru disimpan (' + now + ').' }
        : { tone: 'info', text: job.name + ': config tidak berubah sejak ' + (prev ? prev.ts : 'backup terakhir') + ' — tidak ada hasil baru disimpan.' };
      st.versionTick += 1;
      computeVersions();
      load();
    } catch (e) {
      if (!st.disposed) st.err = e.message;
    } finally {
      st.runningId = null;
      if (!st.disposed) render();
    }
  }
  async function testPlan(plan) {
    if (st.testingId || !plan) return;
    st.testingId = plan._uuid;
    render();
    try {
      var today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
      await API.DRPlans.update(plan._uuid, { tested: today, status: 'ok' });
      load();
    } catch (e) {
      if (!st.disposed) st.err = e.message;
    } finally {
      st.testingId = null;
      if (!st.disposed) render();
    }
  }

  // ---------- Form modal (Buat / Edit) ----------
  function field(label, inner) {
    return h`<label style="display:flex;flex-direction:column;gap:6"><span style="font-size:12px;color:var(--text-300)">${label}</span>${inner}</label>`;
  }
  function formBody() {
    var form = st.form;
    var editing = fb.editing;
    var va = vendorAssets();
    var count = editing ? ((st.versionsMap[editing.id] || []).length) : 0;
    var a0 = editing ? assetOf(editing) : null;
    var locked = [
      ['Aset', (a0 ? a0.name : (editing ? editing.asset : '')) || '—' + ' (' + (editing && editing.asset ? editing.asset : '—') + ')'],
      ['Vendor', (editing && editing.vendor) || '—'],
      ['Tipe backup', (editing && editing.type) || '—'],
    ];
    // Fix Aset label parentheses: React is `${name} (${code})`.
    locked[0][1] = ((a0 ? a0.name : (editing ? editing.asset : '')) || '—') + ' (' + (editing && editing.asset ? editing.asset : '—') + ')';
    return h`<div style="display:flex;flex-direction:column;gap:12px">
      ${editing ? h`<div style="padding:10px 12px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);display:flex;flex-direction:column;gap:7">
        <div style="display:flex;align-items:center;gap:6px;font-size:10.5px;color:var(--text-300);font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.06em">${icon('Lock', 11)} Terkunci</div>
        ${locked.map(function (kv) {
          return h`<div style="display:flex;justify-content:space-between;gap:12px;font-size:12px"><span style="color:var(--text-300)">${kv[0]}</span><span style="color:var(--text-100)">${kv[1]}</span></div>`;
        })}
        <div style="font-size:10.5px;color:var(--text-300);line-height:1.6;margin-top:2px">Ketiganya mengikat ${count} hasil backup ke perangkat ini. Kalau perangkatnya diganti unit, buat job baru — riwayat unit lama tetap utuh untuk audit.</div>
      </div>` : h`<div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          ${field('Vendor (pilih dulu)', h`<select class="select w-full" style="${INP}" data-field="vendor">${VENDORS.map(function (v) { return h`<option value="${v}" ${form.vendor === v ? h`selected` : ''}>${v}</option>`; })}</select>`)}
          ${field('Metode', h`<select class="select w-full" style="${INP}" data-field="method">${['SSH', 'SCP'].map(function (v) { return h`<option value="${v}" ${form.method === v ? h`selected` : ''}>${v}</option>`; })}</select>`)}
        </div>
        <div style="margin-top:12px">${field('Aset ' + form.vendor + ' (wajib — backup selalu per aset)', h`<select class="select w-full" style="${INP}" data-field="asset">
          <option value="">${va.length ? '— pilih aset ' + form.vendor + ' —' : '— tidak ada aset ' + form.vendor + ' di registry —'}</option>
          ${va.map(function (a) { return h`<option value="${a.code}" ${form.asset === a.code ? h`selected` : ''}>${a.name} · ${a.code} · ${a.ip || '—'}</option>`; })}
        </select>`)}</div>
      </div>`}
      ${editing ? field('Metode', h`<select class="select w-full" style="${INP}" data-field="method">${['SSH', 'SCP', 'API'].map(function (v) { return h`<option value="${v}" ${form.method === v ? h`selected` : ''}>${v}</option>`; })}</select>`) : ''}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        ${field('Perangkat / Host (IP)', h`<input class="input" style="${INP}" data-field="target" value="${form.target || ''}" placeholder="otomatis dari aset" />`)}
        ${field('Nama Job', h`<input class="input" style="${INP}" data-field="name" value="${form.name || ''}" placeholder="cth. Config FW-JKT-02" />`)}
      </div>
      <div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.06em;display:flex;align-items:center;gap:6px;margin-top:2px">${icon('Lock', 12)} Kredensial Perangkat</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        ${field('Username', h`<input class="input" style="${INP}" data-field="username" value="${form.username || ''}" placeholder="admin" autocomplete="off" />`)}
        ${field('Password', h`<input class="input" type="password" style="${INP}" data-field="password" value="${form.password || ''}" placeholder="••••••••" autocomplete="new-password" />`)}
      </div>
      ${field(form.vendor === 'Cisco' ? 'Enable Secret (privilege)' : 'Admin Secret (opsional)', h`<input class="input" type="password" style="${INP}" data-field="enable" value="${form.enable || ''}" placeholder="••••••••" autocomplete="new-password" />`)}
      <div style="font-size:10.5px;color:var(--text-300);margin-top:-6px;line-height:1.6">Kredensial disimpan aman &amp; tidak ditampilkan kembali.${editing ? ' Biarkan kosong kalau password tidak diganti — kredensial lama tetap dipakai.' : ''}</div>
      ${field('Jadwal (Harian / Mingguan / Bulanan)', h`<select class="select w-full" style="${INP}" data-field="schedule">${SCHEDULES.map(function (s) { return h`<option value="${s}" ${form.schedule === s ? h`selected` : ''}>${s}</option>`; })}</select>`)}
      <div style="font-size:10.5px;color:var(--text-300);margin-top:-6px">Backup <b>manual</b> dijalankan kapan saja lewat tombol <b>Run</b> di tabel.</div>
      ${fb.formErr ? h`<div style="font-size:12px;color:var(--down)">${fb.formErr}</div>` : ''}
    </div>`;
  }
  function formFooter() {
    var editing = fb.editing;
    var dis = st.saving ? h`disabled` : '';
    return h`<button type="button" class="btn-sm-outline" data-form-action="cancel" ${dis}>Batal</button><button type="button" class="btn-sm-primary" data-form-action="save" ${dis}>${st.saving ? 'Menyimpan…' : editing ? h`${icon('Check', 13)} Simpan Perubahan` : h`${icon('Plus', 13)} Simpan &amp; Backup`}</button>`;
  }
  function refreshForm() {
    if (!fb.handle) return;
    var active = document.activeElement;
    var key = active && active.getAttribute ? (active.getAttribute('data-field') || '') : '';
    fb.handle.setBody(formBody());
    fb.handle.setFooter(formFooter());
    if (fb.handle.el && key) {
      var next = fb.handle.el.querySelector('[data-field="' + key + '"]');
      if (next && next.focus) {
        try { next.focus(); if (next.setSelectionRange && typeof next.value === 'string') next.setSelectionRange(next.value.length, next.value.length); } catch (e) {}
      }
    }
  }
  function closeForm() {
    if (fb.handle) { var m = fb.handle; fb.handle = null; try { m.close(); } catch (e) {} }
    fb.editing = null;
    fb.formErr = '';
    st.form = Object.assign({}, EMPTY_JOB);
  }
  function openCreate() {
    fb.editing = null;
    fb.formErr = '';
    st.form = Object.assign({}, EMPTY_JOB);
    // openFormWrap closes then reopens; state above is re-applied after close inside wrapper guard is complex — set again after close.
    reopenForm = true;
    if (fb.handle) { var m = fb.handle; fb.handle = null; try { m.close(); } catch (e) {} }
    reopenForm = false;
    st.form = Object.assign({}, EMPTY_JOB);
    fb.editing = null; fb.formErr = '';
    fb.handle = App.ui.modal.open({
      title: 'Buat Backup Job', sub: 'Backup konfigurasi aset (MVP: Cisco & Fortinet)', width: 560,
      body: formBody(), footer: formFooter(),
      onClose: function () { fb.handle = null; if (!st.disposed) { fb.editing = null; fb.formErr = ''; st.form = Object.assign({}, EMPTY_JOB); } },
    });
    attachFormListeners();
  }
  function openEdit(j) {
    if (!j) return;
    fb.editing = j;
    fb.formErr = '';
    st.form = {
      name: j.name || '', vendor: j.vendor || 'Cisco', asset: j.asset || '',
      target: j.target || '', method: j.method || 'SSH',
      username: j.username || '', password: '', enable: '',
      schedule: j.schedule || SCHEDULES[0],
    };
    reopenForm = true;
    if (fb.handle) { var m = fb.handle; fb.handle = null; try { m.close(); } catch (e) {} }
    reopenForm = false;
    fb.editing = j; fb.formErr = '';
    fb.handle = App.ui.modal.open({
      title: 'Edit Backup Job', sub: j.id + ' · ' + j.name, width: 560,
      body: formBody(), footer: formFooter(),
      onClose: function () { fb.handle = null; if (!st.disposed) { fb.editing = null; fb.formErr = ''; st.form = Object.assign({}, EMPTY_JOB); } },
    });
    attachFormListeners();
  }
  function attachFormListeners() {
    if (fb.handle && fb.handle.el) {
      fb.handle.el.addEventListener('click', onFormClick);
      fb.handle.el.addEventListener('input', onFormInput);
      fb.handle.el.addEventListener('change', onFormChange);
    }
  }
  async function submitForm() {
    if (st.saving) return;
    if (fb.editing) await saveEdit(); else await createJob();
  }
  async function saveEdit() {
    if (!String(st.form.name).trim() || !String(st.form.target).trim()) { fb.formErr = 'Nama job & perangkat/host wajib diisi'; refreshForm(); return; }
    st.saving = true; fb.formErr = ''; refreshForm();
    try {
      var patch = {
        name: String(st.form.name).trim(), target: String(st.form.target).trim(), method: st.form.method,
        schedule: st.form.schedule, username: String(st.form.username).trim() || null,
      };
      if (st.form.password) patch.has_credentials = true;
      await API.BackupJobs.update(fb.editing._uuid, patch);
      var nm = patch.name;
      closeForm();
      st.note = { tone: 'up', text: 'Perubahan pada ' + nm + ' tersimpan.' };
      load();
      render();
    } catch (e) {
      fb.formErr = e.message;
      refreshForm();
    } finally {
      st.saving = false;
      if (fb.handle) refreshForm();
    }
  }
  async function createJob() {
    if (!st.form.asset) { fb.formErr = 'Job backup wajib terikat ke satu aset'; refreshForm(); return; }
    if (!String(st.form.name).trim() || !String(st.form.target).trim()) { fb.formErr = 'Nama job & perangkat/host wajib diisi'; refreshForm(); return; }
    st.saving = true; fb.formErr = ''; refreshForm();
    try {
      var code = await API.nextCode(tenantId, 'backup_jobs', 'BKP');
      var now = nowJakarta();
      var payload = {
        code: code, name: String(st.form.name).trim(), vendor: st.form.vendor, asset: st.form.asset, target: String(st.form.target).trim(),
        type: 'Config', method: st.form.method, schedule: st.form.schedule,
        username: String(st.form.username).trim() || null, has_credentials: !!st.form.password,
        size: '18 KB', duration: '00:04', status: 'success', last_run: now,
        next_run: st.form.schedule,
      };
      await API.BackupJobs.create(tenantId, payload);
      BH.addVersion(tenantId, code, {
        ts: now, size: '18 KB', duration: '00:04', status: 'success',
        content: mockConfig(payload), note: 'Backup pertama saat job dibuat',
      });
      st.versionTick += 1;
      closeForm();
      load();
      render();
    } catch (e) {
      fb.formErr = e.message;
      refreshForm();
    } finally {
      st.saving = false;
      if (fb.handle) refreshForm();
    }
  }
  function onFormClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var act = t.closest('[data-form-action]');
    if (!act) return;
    var a = act.getAttribute('data-form-action');
    if (a === 'cancel') closeForm();
    else if (a === 'save') submitForm();
  }
  function onFormInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute || t.tagName === 'SELECT') return;
    var f = t.getAttribute('data-field');
    if (!f) return;
    var nf = Object.assign({}, st.form);
    nf[f] = t.value;
    st.form = nf;
  }
  function onFormChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var f = t.getAttribute('data-field');
    if (!f) return;
    var nf = Object.assign({}, st.form);
    if (f === 'vendor') { nf.vendor = t.value; nf.asset = ''; nf.target = ''; }
    else if (f === 'asset') {
      var a = null;
      vendorAssets().forEach(function (x) { if (x.code === t.value) a = x; });
      nf.asset = t.value;
      nf.target = a ? (a.ip || '') : '';
      nf.name = a ? 'Config ' + a.name : nf.name;
    } else {
      nf[f] = t.value;
    }
    st.form = nf;
    refreshForm();
  }

  // ---------- Render ----------
  function render() {
    if (st.disposed) return;
    var rows = backupRows();
    var success = rows.filter(function (j) { return j.status === 'success'; }).length;
    var failed = rows.filter(function (j) { return j.status === 'failed'; }).length;
    var running = rows.filter(function (j) { return j.status === 'running'; }).length;
    var kpis = [
      { label: 'Job Sukses', val: success, c: 'c-up', color: 'var(--up)' },
      { label: 'Job Gagal', val: failed, c: 'c-down', color: 'var(--down)' },
      { label: 'Sedang Jalan', val: running, c: 'c-warn', color: 'var(--warn)' },
      { label: 'Total Data', val: '555 GB', c: 'c-cyan', color: 'var(--cyan)' },
    ];
    var tabBtn = function (v, l) {
      var on = st.tab === v;
      return h`<button type="button" data-action="tab" data-tab="${v}" style="padding:11px 16px;background:transparent;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-family:var(--font-mono);transition:all var(--t-fast);margin-bottom:-1px">${l}</button>`;
    };
    var body;
    if (st.tab === 'backup') {
      var brows;
      if (st.backups === null) {
        brows = h`<tr><td colspan="11" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>`;
      } else if (rows.length === 0) {
        brows = h`<tr><td colspan="11" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Belum ada backup job</td></tr>`;
      } else {
        brows = rows.map(function (j) {
          var a = assetOf(j);
          var vs = st.versionsMap[j.id] || [];
          var latest = null;
          vs.forEach(function (v) { if (!latest && v.content) latest = v; });
          var assetName = a ? a.name : j.asset;
          return h`<tr data-action="row-detail" data-uuid="${j._uuid}" style="cursor:pointer">
            <td>${statusBadge(j.status)}</td>
            <td>
              <div style="font-weight:500;color:var(--text-100);font-size:12.5px">${j.name}</div>
              <div style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${j.id}</div>
            </td>
            <td>${j.asset ? h`<div style="display:flex;align-items:center;gap:5px" data-action="asset-cell">
              <span style="color:var(--text-300);flex-shrink:0;display:inline-flex">${icon('Server', 11)}</span>
              <div>
                <button type="button" class="btn-sm-ghost" title="Buka ${assetName} di Asset Registry" data-action="open-asset" data-code="${j.asset}" style="padding:0;font-size:12px;color:var(--cyan);display:flex;align-items:center;gap:4px">${assetName} ${icon('ExternalLink', 10)}</button>
                <div style="font-size:10px;color:var(--text-300);font-family:var(--font-mono)">${j.asset}</div>
              </div>
            </div>` : h`<span style="color:var(--text-300)">—</span>`}</td>
            <td>${j.vendor ? h`<span class="badge ${j.vendor === 'Fortinet' ? 'badge-warn' : 'badge-cyan'}">${j.vendor}</span>` : h`<span style="color:var(--text-300)">—</span>`}</td>
            <td><span class="badge badge-cyan">${j.type}</span></td>
            <td style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${j.target || ''}</td>
            <td style="font-size:11.5px;color:var(--text-300)">${j.schedule || ''}</td>
            <td style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">${j.last || '—'}</td>
            <td>
              <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-100)">${latest ? latest.ts : '—'}</div>
              <div style="font-size:10.5px;color:var(--text-300)">${latest && latest.size ? latest.size + ' · ' : ''}${vs.length} hasil</div>
            </td>
            <td style="font-family:var(--font-mono);font-size:10.5px;color:${j.next === 'Retry pending' ? 'var(--warn)' : 'var(--text-300)'}">${j.next || ''}</td>
            <td>
              <div style="display:flex;gap:6px;align-items:center">
                ${j.status !== 'running' ? h`<button type="button" class="btn-sm-outline" data-action="run" data-uuid="${j._uuid}" ${st.runningId === j.id ? h`disabled` : ''}>${st.runningId === j.id ? h`${icon('RefreshCw', 10, { style: 'animation:spin 1s linear infinite' })} Running` : h`${icon('Play', 10)} Run`}</button>` : ''}
                <button type="button" class="btn-sm-outline" data-action="detail" data-uuid="${j._uuid}" title="Lihat ${vs.length} hasil backup">Detail ${icon('ChevronRight', 11)}</button>
                <button type="button" class="btn-sm-ghost" title="Edit backup job" data-action="edit" data-uuid="${j._uuid}">${icon('Pencil', 12)}</button>
              </div>
            </td>
          </tr>`;
        });
      }
      body = h`<div style="overflow-x:auto">
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>Status</th><th>Job</th><th>Aset</th><th>Vendor</th><th>Tipe</th><th>Target</th><th>Jadwal</th><th>Diperiksa</th><th>Berubah Terakhir</th><th>Berikutnya</th><th>Aksi</th></tr></thead>
          <tbody>${brows}</tbody>
        </table></div>
      </div>`;
    } else {
      var drows;
      var plans = drRows();
      if (st.drPlans === null) {
        drows = h`<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>`;
      } else if (plans.length === 0) {
        drows = h`<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Belum ada DR plan</td></tr>`;
      } else {
        drows = plans.map(function (p) {
          var tierBadge = p.tier === 1 ? 'badge-critical' : p.tier === 2 ? 'badge-warn' : 'badge-cyan';
          var testing = st.testingId === p._uuid;
          return h`<tr>
            <td style="font-weight:500;color:var(--text-100)">${p.plan}</td>
            <td><span class="badge ${tierBadge}">Tier ${p.tier}</span></td>
            <td><div style="display:flex;align-items:center;gap:5px"><span style="color:var(--warn);display:inline-flex">${icon('Clock', 12)}</span><span style="font-family:var(--font-mono);font-size:12px;color:var(--warn)">${p.rto || ''}</span></div></td>
            <td><div style="display:flex;align-items:center;gap:5px"><span style="color:var(--cyan);display:inline-flex">${icon('Clock', 12)}</span><span style="font-family:var(--font-mono);font-size:12px;color:var(--cyan)">${p.rpo || ''}</span></div></td>
            <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${p.tested || ''}</td>
            <td><div style="display:flex;align-items:center;gap:10px">
              ${p.status === 'ok' ? h`<span style="display:flex;align-items:center;gap:5px;font-size:11.5px;color:var(--up)">${icon('CheckCircle', 13)} Siap</span>` : h`<span style="display:flex;align-items:center;gap:5px;font-size:11.5px;color:var(--warn)">${icon('AlertTriangle', 13)} Perlu Diuji</span>`}
              <button type="button" class="btn-sm-outline" data-action="test" data-uuid="${p._uuid}" ${testing ? h`disabled` : ''}>${testing ? h`${icon('RefreshCw', 10, { style: 'animation:spin 1s linear infinite' })} Menguji` : h`${icon('Play', 10)} Uji`}</button>
            </div></td>
          </tr>`;
        });
      }
      body = h`<div style="overflow-x:auto">
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>Skenario DR</th><th>Tier</th><th>RTO (target)</th><th>RPO (target)</th><th>Terakhir Diuji</th><th>Status</th></tr></thead>
          <tbody>${drows}</tbody>
        </table></div>
        <div style="padding:16px;background:var(--bg-overlay);border-top:1px solid var(--border-dim);font-size:12px;color:var(--text-300)"><strong style="color:var(--warn)">⚠ Catatan:</strong> DR plan Ransomware dan Bencana Alam belum diuji lebih dari 6 bulan. Disarankan jadwalkan DR drill segera.</div>
      </div>`;
    }

    var detailHtml = '';
    if (st.detail) {
      var detail = st.detail;
      var da = assetOf(detail);
      var dvs = st.versionsMap[detail.id] || [];
      var dlatest = null;
      dvs.forEach(function (v) { if (!dlatest && v.content) dlatest = v; });
      var drunning = st.runningId === detail.id;
      var stats = [
        { l: 'Jadwal', v: detail.schedule || '—' },
        { l: 'Diperiksa', v: detail.last || '—' },
        { l: 'Berubah terakhir', v: dlatest ? dlatest.ts : '—' },
      ];
      var vrows;
      if (dvs.length === 0) {
        vrows = h`<div style="font-size:12px;color:var(--text-300);padding:12px 0">Belum ada hasil backup tersimpan. Jalankan <b>Run</b> untuk membuat yang pertama.</div>`;
      } else {
        vrows = h`<div style="display:flex;flex-direction:column;gap:7px">${dvs.map(function (v) {
          var vst = BH.VERSION_STATUS[v.status] || BH.VERSION_STATUS.success;
          return h`<div style="display:flex;align-items:center;gap:9px;padding:9px 11px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
            <span class="badge ${vst.badge}" style="font-size:9.5px;flex-shrink:0">${vst.label}</span>
            <div style="flex:1;min-width:0">
              <div style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-100)">${v.ts}</div>
              ${v.note ? h`<div style="font-size:10.5px;line-height:1.5;margin-top:2px;color:${v.status === 'failed' ? 'var(--down)' : 'var(--text-300)'}">${v.note}</div>` : ''}
            </div>
            <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300);flex-shrink:0">${v.size} · ${v.duration}</span>
            ${v.content ? h`<button type="button" class="btn-sm-outline" style="flex-shrink:0" title="Unduh hasil backup ini (.cfg)" data-action="download" data-uuid="${detail._uuid}" data-vid="${v.id}">${icon('Download', 11)} Unduh</button>` : h`<span style="width:74px;flex-shrink:0"></span>`}
          </div>`;
        })}</div>`;
      }
      detailHtml = h`<div class="so-back" data-action="close-detail"></div>
        <div class="slide-over" role="dialog" aria-modal="true" aria-label="Hasil backup">
          <div class="so-hdr">
            <div style="min-width:0">
              <h2 class="so-title">${detail.name}</h2>
              <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${detail.id} · ${detail.vendor} · ${detail.type} · <span class="mono">${detail.target}</span></div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-shrink:0">
              ${detail.status !== 'running' ? h`<button type="button" class="btn-sm-outline" data-action="run" data-uuid="${detail._uuid}" ${drunning ? h`disabled` : ''}>${drunning ? h`${icon('RefreshCw', 11, { style: 'animation:spin 1s linear infinite' })} Running` : h`${icon('Play', 11)} Run`}</button>` : ''}
              <button type="button" class="btn-sm-outline" data-action="edit" data-uuid="${detail._uuid}">${icon('Pencil', 12)} Edit</button>
              <button type="button" class="btn-icon-ghost" aria-label="Tutup" data-action="close-detail">${icon('X', 15)}</button>
            </div>
          </div>
          ${detail.asset ? h`<div style="padding:9px 18px;border-bottom:1px solid var(--border-dim);background:var(--bg-overlay);display:flex;align-items:center;gap:9px">
            <span style="color:var(--cyan);flex-shrink:0;display:inline-flex">${icon('Server', 14)}</span>
            <span style="flex:1;min-width:0;font-size:11.5px;color:var(--text-300)">Aset <b style="color:var(--text-100)">${da ? da.name : detail.asset}</b>${da && da.site ? ' · ' + da.site : ''}</span>
            <button type="button" class="btn-sm-outline" style="flex-shrink:0" data-action="open-asset" data-code="${detail.asset}">Buka Aset ${icon('ExternalLink', 11)}</button>
          </div>` : ''}
          <div class="so-body">
            <div style="display:flex;gap:10px;margin-bottom:16px">
              ${stats.map(function (k) {
                return h`<div style="flex:1;padding:9px 11px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">
                  <div style="font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.05em">${k.l}</div>
                  <div style="font-size:11.5px;color:var(--text-100);font-family:var(--font-mono);margin-top:3px">${k.v}</div>
                </div>`;
              })}
            </div>
            <div style="display:flex;align-items:center;gap:7px;margin-bottom:10px">
              <span style="color:var(--cyan);display:inline-flex">${icon('FileText', 13)}</span>
              <span style="font-size:11px;font-family:var(--font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--text-300)">Hasil Backup (${dvs.length})</span>
              <span style="flex:1;height:1px;background:var(--border-dim)"></span>
            </div>
            <div style="font-size:11px;color:var(--text-300);line-height:1.7;margin-bottom:12px">Perangkat ditarik tiap jadwal, tapi hasilnya hanya disimpan kalau config-nya<b> berbeda</b> dari hasil sebelumnya. Jadi tiap baris di bawah berarti<b> ada yang berubah</b> pada tanggal itu — bukan sekadar backup jalan.</div>
            ${vrows}
          </div>
        </div>`;
    }

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Backup &amp; Disaster Recovery</h1>
          <div class="page-sub">${success} job sukses · ${running} berjalan · ${failed > 0 ? failed + ' gagal' : 'semua aman'}</div>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <button type="button" class="btn" data-action="create-job">${icon('Plus', 14)} Buat Backup Job</button>
        </div>
      </div>
      ${st.note ? h`<div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:12px;padding:10px 14px;border-radius:var(--radius);font-size:12px;line-height:1.5;background:${st.note.tone === 'up' ? 'var(--up-dim)' : 'var(--cyan-dim)'};border:1px solid var(--border-dim);color:var(--text-200)">
        ${st.note.tone === 'up' ? h`<span style="color:var(--up);flex-shrink:0;margin-top:1px;display:inline-flex">${icon('CheckCircle', 15)}</span>` : h`<span style="color:var(--cyan);flex-shrink:0;margin-top:1px;display:inline-flex">${icon('Info', 15)}</span>`}
        <span style="flex:1">${st.note.text}</span>
        <button type="button" class="btn-sm-ghost" aria-label="Tutup pesan" data-action="dismiss-note" style="padding:0 4px;flex-shrink:0">${icon('X', 13)}</button>
      </div>` : ''}
      <div style="display:flex;align-items:flex-start;gap:10px;background:var(--cyan-dim);border:1px solid var(--border-dim);border-radius:var(--radius);padding:10px 14px;margin-bottom:16px;font-size:12px;color:var(--text-200);line-height:1.5">
        <span style="color:var(--cyan);flex-shrink:0;margin-top:1px;display:inline-flex">${icon('Info', 15)}</span>
        <span><b>Scope MVP:</b> yang di-backup hanya <b>aset</b> — setiap job terikat ke satu perangkat di Asset Registry, difokuskan ke <b>Cisco</b> &amp; <b>Fortinet</b>. Buat job via UI, simpan kredensial, backup manual/terjadwal, lalu buka <b>Detail</b> untuk mengunduh tiap hasil backup sebagai berkas config (<b>.cfg</b>). Perangkat ditarik tiap jadwal, tapi hasilnya <b>hanya disimpan kalau config-nya berubah</b>. &nbsp;<b>Syslog</b> diterima <b>raw</b> dulu; parsing menyusul (RnD tim IoT).</span>
      </div>
      <div class="g4 mb-4">
        ${kpis.map(function (k) {
          return h`<div class="kpi ${k.c}">
            <div class="kpi-label">${k.label}</div>
            <div class="kpi-value" style="color:${k.color}">${k.val}</div>
            ${icon('HardDrive', 40, { class: 'kpi-icon' })}
          </div>`;
        })}
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="display:flex;align-items:center;border-bottom:1px solid var(--border-dim);padding:0 16px">
          ${tabBtn('backup', 'Backup Jobs')}${tabBtn('dr', 'DR Plans')}
        </div>
        ${body}
      </div>
      ${detailHtml}
    </div>`);
  }

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var node;
    node = t.closest('[data-action="open-asset"]');
    if (node) { App.navigate('registry', { assetCode: node.getAttribute('data-code'), assetTab: 'Riwayat' }); return; }
    node = t.closest('[data-action="run"]');
    if (node) { var j0 = findJob(node.getAttribute('data-uuid')); if (j0) triggerBackup(j0); return; }
    node = t.closest('[data-action="edit"]');
    if (node) { var j1 = findJob(node.getAttribute('data-uuid')); if (j1) openEdit(j1); return; }
    node = t.closest('[data-action="detail"]');
    if (node) { var j2 = findJob(node.getAttribute('data-uuid')); if (j2) { st.detail = j2; render(); } return; }
    node = t.closest('[data-action="test"]');
    if (node) { var p0 = findPlan(node.getAttribute('data-uuid')); if (p0) testPlan(p0); return; }
    node = t.closest('[data-action="download"]');
    if (node) {
      var dj = findJob(node.getAttribute('data-uuid'));
      var vid = node.getAttribute('data-vid');
      var ver = null;
      if (dj) (st.versionsMap[dj.id] || []).forEach(function (v) { if (String(v.id) === String(vid)) ver = v; });
      if (dj && ver) BH.downloadConfig(dj, ver, mockConfig(dj));
      return;
    }
    node = t.closest('[data-action="dismiss-note"]');
    if (node) { st.note = null; render(); return; }
    node = t.closest('[data-action="create-job"]');
    if (node) { openCreate(); return; }
    node = t.closest('[data-action="tab"]');
    if (node) { st.tab = node.getAttribute('data-tab'); render(); return; }
    node = t.closest('[data-action="close-detail"]');
    if (node) { st.detail = null; render(); return; }
    if (t.closest('[data-action="asset-cell"]')) return;
    node = t.closest('[data-action="row-detail"]');
    if (node) { var j3 = findJob(node.getAttribute('data-uuid')); if (j3) { st.detail = j3; render(); } }
  }
  function onDocKeydown(e) {
    if (e.key === 'Escape' && st.detail && !st.disposed) { st.detail = null; render(); }
  }

  el.addEventListener('click', onClick);
  document.addEventListener('keydown', onDocKeydown);
  loadAssets();
  load();
  render();

  return function cleanup() {
    st.disposed = true;
    if (st.timer) { try { clearTimeout(st.timer.id); } catch (e) {} try { st.timer.res(); } catch (e) {} st.timer = null; }
    el.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onDocKeydown);
    closeForm();
  };
});
