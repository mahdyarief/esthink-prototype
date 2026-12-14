// Integrations (navId: integrations) — port of HEAD Integrations.jsx to native HTML.
// Libs: lib/api.js (Integrations, nextCode), lib/integrationHealth.js (minsSince, statusOf).
// Form/detail/test/confirm dialogs use App.ui.modal / App.ui.drawer / App.ui.confirm.
// Note: components/ConnectorRegistry.jsx is used by HcColdchain/MfgMachines, not this screen.
App.page('integrations', async function (el, ctx) {
  'use strict';
  var h = App.h;
  var icon = App.icon;
  var API = null, HEALTH = null;
  try {
    API = await App.lib('lib/api.js');
    HEALTH = await App.lib('lib/integrationHealth.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var userEmail = (ctx.state && ctx.state.auth && ctx.state.auth.email) || '';
  var minsSince = HEALTH.minsSince;
  var statusOf = HEALTH.statusOf;

  var CATEGORY_LABEL = { notification: 'Notifikasi' };
  var PROVIDERS = {
    'email.smtp': {
      label: 'Email (SMTP)', category: 'notification', description: 'Relay email untuk notifikasi',
      initials: 'SM', color: '#2563eb',
      fields: [
        { key: 'host', label: 'Host server email', type: 'text', req: true, placeholder: 'smtp.perusahaan.co.id' },
        { key: 'port', label: 'Port', type: 'number', req: true, def: 587, placeholder: '587' },
        { key: 'security', label: 'Keamanan koneksi', type: 'select', req: true, def: 'starttls', options: [['none', 'Tanpa enkripsi'], ['starttls', 'STARTTLS'], ['tls', 'SSL/TLS']] },
        { key: 'from_address', label: 'Alamat pengirim', type: 'email', req: true, placeholder: 'noreply@perusahaan.co.id' },
        { key: 'from_name', label: 'Nama pengirim', type: 'text', req: true, placeholder: 'ESOPT Notifikasi' },
      ],
      testLabel: 'Kirim email uji',
    },
  };
  function optLabel(kind, key, v) {
    var p = PROVIDERS[kind];
    if (!p) return v || '—';
    var f = null;
    p.fields.forEach(function (x) { if (x.key === key) f = x; });
    if (!f || !f.options) return v || '—';
    var hit = null;
    f.options.forEach(function (o) { if (o[0] === v) hit = o; });
    return hit ? hit[1] : (v || '—');
  }
  function providerSummary(c) {
    return [
      ['Server', c.host ? c.host + ':' + (c.port == null ? '' : c.port) : '—'],
      ['Keamanan', optLabel('email.smtp', 'security', c.security)],
      ['Pengirim', c.from_address ? ((c.from_name || '') + ' <' + c.from_address + '>').trim() : '—'],
    ];
  }
  function defaultConfig(kind) {
    var o = {};
    PROVIDERS[kind].fields.forEach(function (f) { o[f.key] = (f.def != null ? f.def : ''); });
    return o;
  }
  var STATUS = {
    healthy: { label: 'Sehat', color: 'var(--up)', Icon: 'CheckCircle2' },
    alert: { label: 'Alert', color: 'var(--warn)', Icon: 'AlertTriangle' },
    failed: { label: 'Gagal', color: 'var(--down)', Icon: 'XCircle' },
    untested: { label: 'Belum Diuji', color: 'var(--text-300)', Icon: 'CircleDashed' },
    disabled: { label: 'Dinonaktifkan', color: 'var(--text-300)', Icon: 'PauseCircle' },
  };
  function rel(iso) {
    var m = minsSince(iso);
    if (m == null) return 'Belum pernah';
    if (m < 1) return 'baru saja';
    if (m < 60) return m + ' menit lalu';
    if (m < 1440) return Math.round(m / 60) + ' jam lalu';
    return Math.round(m / 1440) + ' hari lalu';
  }
  function fromDB(i) { var o = Object.assign({}, i); o._uuid = i.id; o.id = i.code; o.config = i.config || {}; return o; }
  var INPUT = App.css({ width: '100%', background: 'var(--bg-overlay)', border: '1px solid var(--border-dim)', borderRadius: 4, padding: '7px 9px', fontSize: 12, color: 'var(--text-100)', boxSizing: 'border-box' });
  var KINDS = Object.keys(PROVIDERS);
  function emptyForm(kind) {
    kind = kind || KINDS[0];
    var p = PROVIDERS[kind];
    return { name: '', kind: kind, category: p.category, initials: '', color: p.color, description: p.description, enabled: true, config: defaultConfig(kind) };
  }
  function fieldWrap(label, req, hint, err, inner) {
    return h`<div>
      <div style="font-size:10.5px;color:var(--text-300);margin-bottom:4px">${label}${req ? h`<span style="color:var(--down)"> *</span>` : ''}</div>
      ${inner}
      ${err ? h`<div style="font-size:10.5px;color:var(--down);margin-top:3px">${err}</div>` : hint ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:3px">${hint}</div>` : ''}
    </div>`;
  }
  function sectionWrap(title, inner) {
    return h`<div style="border-top:1px solid var(--border-dim);padding-top:12px;margin-top:12px">
      <div style="font-size:11px;font-weight:700;color:var(--text-200);text-transform:uppercase;letter-spacing:.05em;margin-bottom:10px">${title}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${inner}</div>
    </div>`;
  }

  var st = { rows: null, err: null, q: '', fStatus: 'all', busyId: null, disposed: false, timer: null };
  var formSt = { handle: null, form: null, formErr: {}, saving: false };
  var detailSt = { handle: null, uuid: null };
  var testSt = { handle: null, intg: null, to: '', err: '' };

  function allRows() {
    return (st.rows || []).map(function (i) { var o = Object.assign({}, i); o.st = statusOf(i); return o; });
  }
  function countOf(list) {
    var all = allRows();
    return all.filter(function (i) { return list.indexOf(i.st) !== -1; }).length;
  }
  function filteredRows() {
    var q = st.q.toLowerCase();
    return allRows().filter(function (i) {
      var okStatus = st.fStatus === 'all' || (st.fStatus === 'attention' ? (i.st === 'alert' || i.st === 'failed') : i.st === st.fStatus);
      if (!okStatus) return false;
      if (!q) return true;
      var hay = i.name + ' ' + (CATEGORY_LABEL[i.category] || i.category) + ' ' + (PROVIDERS[i.kind] ? PROVIDERS[i.kind].label : '') + ' ' + (i.config.host || '');
      return hay.toLowerCase().indexOf(q) !== -1;
    });
  }
  function findRow(uuid) {
    var hit = null;
    allRows().forEach(function (i) { if (String(i._uuid) === String(uuid)) hit = i; });
    return hit;
  }
  function load() {
    if (!tenantId || st.disposed) return;
    API.Integrations.list(tenantId).then(function (d) {
      if (st.disposed) return;
      st.rows = (d || []).map(fromDB);
      render();
    }).catch(function (e) { if (!st.disposed) { st.err = e.message; render(); } });
  }
  async function patch(intg, p, note) {
    var changes = note ? (intg.changes || []).concat([{ at: new Date().toISOString(), by: 'Company Admin', what: note }]) : intg.changes;
    var body = Object.assign({}, p);
    if (note) body.changes = changes;
    await API.Integrations.update(intg._uuid, body);
    load();
  }
  function runTest(intg, to) {
    if (st.busyId || st.disposed) return;
    st.busyId = intg.id;
    render();
    st.timer = setTimeout(async function () {
      st.timer = null;
      if (st.disposed) return;
      var ok = !/fail/i.test(intg.config.host || '');
      var now = new Date().toISOString();
      var msg = ok ? 'Email uji terkirim ke ' + to + ' dari ' + intg.config.from_address : 'Gagal mengirim ke ' + to + ': server email tidak dapat dijangkau (timeout 10 detik)';
      var run = { at: now, status: ok ? 'success' : 'failed', msg: msg, to: to };
      try {
        if (ok) {
          await patch(intg, { last_run_at: now, last_success_at: now, last_run_status: 'success', last_error: null, runs: [run].concat(intg.runs || []).slice(0, 50) }, 'Uji berhasil');
        } else {
          await patch(intg, { last_run_at: now, last_run_status: 'failed', last_error: msg, runs: [run].concat(intg.runs || []).slice(0, 50) }, 'Uji gagal');
        }
      } catch (e) {
        if (!st.disposed) { st.err = e.message; render(); }
      } finally {
        st.busyId = null;
        if (!st.disposed) render();
      }
    }, 1200);
  }

  // ---------- Form modal ----------
  function validateForm() {
    var e = {};
    var f = formSt.form;
    if (!String(f.name).trim()) e.name = 'Nama wajib diisi';
    else {
      var dup = allRows().some(function (i) {
        return i.name.toLowerCase() === String(f.name).trim().toLowerCase() && String(i._uuid) !== String(f._edit ? f._edit._uuid : null);
      });
      if (dup) e.name = 'Nama sudah dipakai integrasi lain';
    }
    PROVIDERS[f.kind].fields.forEach(function (fd) {
      var raw = f.config[fd.key];
      var v = String(raw == null ? '' : raw).trim();
      if (fd.req && !v) e['c_' + fd.key] = fd.label + ' wajib diisi';
      else if (fd.type === 'number' && v && !(Number(v) >= 1 && Number(v) <= 65535)) e['c_' + fd.key] = 'Isi angka 1–65535';
      else if (fd.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) e['c_' + fd.key] = 'Format email tidak valid';
    });
    formSt.formErr = e;
    return Object.keys(e).length === 0;
  }
  function formBody() {
    var form = formSt.form;
    var errs = formSt.formErr;
    var fp = PROVIDERS[form.kind];
    var kindHint = form._edit ? (form._edit ? 'Jenis tidak dapat diubah setelah dibuat' : null) : (KINDS.length === 1 ? 'Saat ini baru email yang tersedia' : null);
    if (form._edit) kindHint = 'Jenis tidak dapat diubah setelah dibuat';
    var cfgFields = fp.fields.map(function (fd) {
      var inner;
      if (fd.type === 'select') {
        inner = h`<select class="select w-full" style="${INPUT}" data-cfg-field="${fd.key}" aria-label="${fd.label}">${fd.options.map(function (o) { return h`<option value="${o[0]}" ${String(form.config[fd.key]) === String(o[0]) ? h`selected` : ''}>${o[1]}</option>`; })}</select>`;
      } else {
        inner = h`<input class="input" style="${INPUT}" data-cfg-field="${fd.key}" value="${form.config[fd.key] == null ? '' : form.config[fd.key]}" placeholder="${fd.placeholder || ''}" ${fd.type === 'number' ? h`inputmode="numeric"` : ''} aria-label="${fd.label}" />`;
      }
      return fieldWrap(fd.label, fd.req, null, errs['c_' + fd.key], inner);
    });
    return h`<div>
      ${sectionWrap('Jenis integrasi', h`<div>
        ${fieldWrap('Jenis', true, kindHint, null, h`<select class="select w-full" style="${INPUT}" data-field="kind" aria-label="Jenis integrasi" ${form._edit ? h`disabled` : ''}>${KINDS.map(function (k) { return h`<option value="${k}" ${form.kind === k ? h`selected` : ''}>${PROVIDERS[k].label}</option>`; })}</select>`)}
      </div>
      <div>${fieldWrap('Kategori', false, 'Mengikuti jenis integrasi', null, h`<input class="input" style="${INPUT};color:var(--text-300)" value="${CATEGORY_LABEL[form.category] || form.category}" readonly aria-label="Kategori" />`)}</div>`)}
      ${sectionWrap('Identitas', h`<div>
        ${fieldWrap('Nama', true, null, errs.name, h`<input class="input" style="${INPUT}" data-field="name" value="${form.name || ''}" placeholder="SMTP Ops" maxlength="60" aria-label="Nama" />`)}
      </div>
      <div>${fieldWrap('Inisial & warna', false, 'Opsional · maks. 2 huruf', null, h`<div style="display:flex;gap:6px">
        <input class="input" style="${INPUT};width:70px" maxlength="2" data-field="initials" value="${form.initials || ''}" placeholder="${String(form.name || '').slice(0, 2).toUpperCase() || fp.initials}" aria-label="Inisial" />
        <input class="input" type="color" data-field="color" value="${form.color}" aria-label="Warna" style="width:44px;height:32px;padding:2px;border:1px solid var(--border-dim);border-radius:4px;background:var(--bg-overlay)" />
      </div>`)}</div>
      <div style="grid-column:1 / -1">${fieldWrap('Deskripsi', false, null, null, h`<input class="input" style="${INPUT}" data-field="description" value="${form.description || ''}" placeholder="${fp.description}" aria-label="Deskripsi" />`)}</div>`)}
      ${sectionWrap('Konfigurasi ' + fp.label, cfgFields)}
      <label style="display:inline-flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);margin-top:14px;cursor:pointer">
        <input type="checkbox" data-field="enabled" ${form.enabled ? h`checked` : ''} style="width:auto;flex:0 0 auto;margin:0" />
        <span>Aktifkan integrasi ini</span>
      </label>
    </div>`;
  }
  function formFooter() {
    var dis = formSt.saving ? h`disabled` : '';
    return h`<button type="button" class="btn-sm-outline" data-form-action="cancel" ${dis}>Batal</button><button type="button" class="btn-sm-primary" data-form-action="save" ${dis}>${formSt.saving ? 'Menyimpan…' : formSt.form && formSt.form._edit ? 'Simpan perubahan' : 'Simpan integrasi'}</button>`;
  }
  function refreshForm() {
    if (!formSt.handle || !formSt.form) return;
    var active = document.activeElement;
    var key = '';
    var cfgKey = '';
    if (active && active.getAttribute) {
      key = active.getAttribute('data-field') || '';
      cfgKey = active.getAttribute('data-cfg-field') || '';
    }
    formSt.handle.setBody(formBody());
    formSt.handle.setFooter(formFooter());
    if (formSt.handle.el && (key || cfgKey)) {
      var sel = cfgKey ? '[data-cfg-field="' + cfgKey + '"]' : '[data-field="' + key + '"]';
      var next = formSt.handle.el.querySelector(sel);
      if (next && next.focus) {
        try { next.focus(); if (next.setSelectionRange && typeof next.value === 'string') next.setSelectionRange(next.value.length, next.value.length); } catch (e) {}
      }
    }
  }
  function closeForm() {
    if (formSt.handle) { var m = formSt.handle; formSt.handle = null; try { m.close(); } catch (e) {} }
    formSt.form = null;
    formSt.formErr = {};
  }
  function attachFormListeners() {
    if (formSt.handle && formSt.handle.el) {
      formSt.handle.el.addEventListener('click', onFormClick);
      formSt.handle.el.addEventListener('input', onFormInput);
      formSt.handle.el.addEventListener('change', onFormChange);
    }
  }
  function openFormModal() {
    if (formSt.handle) { var m = formSt.handle; formSt.handle = null; try { m.close(); } catch (e) {} }
    var isEdit = !!formSt.form._edit;
    formSt.handle = App.ui.modal.open({
      title: isEdit ? 'Edit ' + formSt.form._edit.name : 'Buat Integrasi Baru',
      sub: 'Isian konfigurasi menyesuaikan jenis integrasi yang dipilih.',
      width: 620,
      body: formBody(),
      footer: formFooter(),
      onClose: function () { formSt.handle = null; if (!st.disposed) { formSt.form = null; formSt.formErr = {}; } },
    });
    attachFormListeners();
  }
  function openNew() {
    formSt.form = emptyForm();
    formSt.formErr = {};
    openFormModal();
  }
  function openEdit(i) {
    var base = emptyForm(i.kind);
    var cfg = Object.assign({}, defaultConfig(i.kind), i.config || {});
    formSt.form = {
      name: i.name, kind: i.kind, category: i.category, initials: i.initials || '',
      color: i.color || (PROVIDERS[i.kind] ? PROVIDERS[i.kind].color : base.color),
      description: i.description || '', enabled: i.enabled !== false, config: cfg, _edit: i,
    };
    formSt.formErr = {};
    openFormModal();
  }
  function setFormField(k, v) {
    var nf = Object.assign({}, formSt.form);
    nf[k] = v;
    formSt.form = nf;
  }
  function setKind(kind) {
    var f = formSt.form;
    var prev = PROVIDERS[f.kind];
    var next = PROVIDERS[kind];
    var nf = Object.assign({}, f);
    nf.kind = kind;
    nf.category = next.category;
    nf.config = defaultConfig(kind);
    nf.description = (!f.description || (prev && f.description === prev.description)) ? next.description : f.description;
    nf.color = (prev && f.color === prev.color) ? next.color : f.color;
    formSt.form = nf;
  }
  async function saveForm() {
    if (!formSt.form || formSt.saving) return;
    if (!validateForm()) { refreshForm(); return; }
    formSt.saving = true;
    refreshForm();
    var f = formSt.form;
    var p = PROVIDERS[f.kind];
    var config = {};
    p.fields.forEach(function (fd) {
      config[fd.key] = fd.type === 'number' ? Number(f.config[fd.key]) : String(f.config[fd.key] == null ? '' : f.config[fd.key]).trim();
    });
    var body = {
      name: String(f.name).trim(), kind: f.kind, category: f.category,
      initials: String(f.initials || String(f.name).trim().slice(0, 2)).toUpperCase().slice(0, 2),
      color: f.color, description: String(f.description || '').trim() || p.description, enabled: f.enabled, config: config,
    };
    try {
      if (f._edit) {
        var labels = { name: 'Nama', initials: 'Inisial', color: 'Warna', description: 'Deskripsi' };
        var parts = [];
        Object.keys(labels).forEach(function (k) {
          if (String(body[k] == null ? '' : body[k]) !== String(f._edit[k] == null ? '' : f._edit[k])) parts.push(labels[k] + ' diubah');
        });
        p.fields.forEach(function (fd) {
          var oldV = f._edit.config ? f._edit.config[fd.key] : null;
          if (String(config[fd.key] == null ? '' : config[fd.key]) !== String(oldV == null ? '' : oldV)) parts.push(fd.label + ' diubah');
        });
        if (body.enabled !== (f._edit.enabled !== false)) parts.push(body.enabled ? 'Diaktifkan kembali' : 'Dinonaktifkan');
        var what = parts.length ? parts.join(', ') : 'Disimpan tanpa perubahan';
        await patch(f._edit, body, what);
      } else {
        var code = await API.nextCode(tenantId, 'integrations', 'INT');
        await API.Integrations.create(tenantId, Object.assign({ code: code }, body, {
          last_success_at: null, last_run_at: null, last_run_status: null,
          changes: [{ at: new Date().toISOString(), by: 'Company Admin', what: 'Integrasi dibuat' }],
        }));
        load();
      }
      closeForm();
    } catch (e) {
      if (!st.disposed) { st.err = e.message; render(); }
    } finally {
      formSt.saving = false;
      if (formSt.handle) refreshForm();
    }
  }
  function onFormClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var act = t.closest('[data-form-action]');
    if (!act) return;
    var a = act.getAttribute('data-form-action');
    if (a === 'cancel') { if (!formSt.saving) closeForm(); }
    else if (a === 'save') saveForm();
  }
  function onFormInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute || t.tagName === 'SELECT') return;
    var cfg = t.getAttribute('data-cfg-field');
    if (cfg) {
      var nf = Object.assign({}, formSt.form);
      var ncfg = Object.assign({}, nf.config);
      ncfg[cfg] = t.value;
      nf.config = ncfg;
      formSt.form = nf;
      return;
    }
    var f = t.getAttribute('data-field');
    if (!f || f === 'enabled' || f === 'color') return;
    setFormField(f, t.value);
  }
  function onFormChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var cfg = t.getAttribute('data-cfg-field');
    if (cfg) {
      var nf = Object.assign({}, formSt.form);
      var ncfg = Object.assign({}, nf.config);
      ncfg[cfg] = t.value;
      nf.config = ncfg;
      formSt.form = nf;
      refreshForm();
      return;
    }
    var f = t.getAttribute('data-field');
    if (!f) return;
    if (f === 'kind') { setKind(t.value); refreshForm(); return; }
    if (f === 'enabled') { setFormField('enabled', !!t.checked); return; }
    if (f === 'color') { setFormField('color', t.value); refreshForm(); return; }
    if (f === 'initials') { setFormField('initials', String(t.value).toUpperCase()); refreshForm(); return; }
    setFormField(f, t.value);
    refreshForm();
  }

  // ---------- Detail drawer ----------
  function detailBody(i) {
    var S = STATUS[i.st] || STATUS.untested;
    var P = PROVIDERS[i.kind];
    var runs = i.runs || [];
    var changes = (i.changes && i.changes.length ? i.changes.slice().reverse() : [{ at: null, by: 'Company Admin', what: 'Integrasi dibuat' }]);
    var cfgCells = (P ? P.fields : []).map(function (fd) {
      var v = fd.type === 'select' ? optLabel(i.kind, fd.key, i.config[fd.key]) : (i.config[fd.key] == null ? '—' : i.config[fd.key]);
      return h`<div style="background:var(--bg-overlay);border-radius:4px;padding:8px 10px;min-width:0">
        <div style="font-size:10px;color:var(--text-300)">${fd.label}</div>
        <div style="font-size:12px;color:var(--text-100);margin-top:2px;overflow:hidden;text-overflow:ellipsis">${v}</div>
      </div>`;
    });
    var runRows;
    if (runs.length === 0) {
      runRows = h`<tr><td colspan="4" style="text-align:center;padding:16px;color:var(--text-300);font-size:12px">Belum pernah diuji.</td></tr>`;
    } else {
      runRows = runs.slice(0, 10).map(function (r) {
        var ok = r.status === 'success';
        return h`<tr>
          <td style="font-size:11px;white-space:nowrap">${new Date(r.at).toLocaleString('id-ID')}</td>
          <td><span class="badge ${ok ? 'badge-up' : 'badge-down'}" style="font-size:9.5px">${ok ? 'Berhasil' : 'Gagal'}</span></td>
          <td style="font-size:11px;font-family:var(--font-mono)">${r.to || '—'}</td>
          <td style="font-size:11px;color:var(--text-300)">${r.msg}</td>
        </tr>`;
      });
    }
    return h`<div>
      <div class="sect-lbl" style="margin:0 0 8px">Kesehatan</div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
        <div style="background:var(--bg-overlay);border-radius:4px;padding:8px 10px">
          <div style="font-size:10px;color:var(--text-300)">Status</div>
          <div style="font-size:12px;margin-top:2px;color:${S.color};font-weight:700">${S.label}</div>
        </div>
        <div style="background:var(--bg-overlay);border-radius:4px;padding:8px 10px">
          <div style="font-size:10px;color:var(--text-300)">Uji berhasil terakhir</div>
          <div style="font-size:12px;color:var(--text-100);margin-top:2px">${rel(i.last_success_at)}</div>
        </div>
      </div>
      ${i.last_error ? h`<div style="font-size:11.5px;color:var(--down);margin-top:8px">Error terakhir: ${i.last_error}</div>` : ''}
      <div class="sect-lbl" style="margin:18px 0 8px">Konfigurasi</div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${cfgCells}</div>
      <div class="sect-lbl" style="margin:18px 0 8px">Riwayat uji</div>
      <div class="table-container"><table class="table dtable">
        <thead><tr><th>Waktu</th><th>Status</th><th>Penerima</th><th>Pesan</th></tr></thead>
        <tbody>${runRows}</tbody>
      </table></div>
      <div class="sect-lbl" style="margin:18px 0 8px">Riwayat perubahan</div>
      ${changes.map(function (c) {
        return h`<div style="font-size:11.5px;color:var(--text-200);padding:5px 0;border-bottom:1px solid var(--border-dim)">
          <span style="color:var(--text-300)">${c.at ? new Date(c.at).toLocaleString('id-ID') : 'Data awal'} · ${c.by}</span> — ${c.what}
        </div>`;
      })}
    </div>`;
  }
  function openDetail(uuid) {
    closeDetail();
    var i = findRow(uuid);
    if (!i) return;
    detailSt.uuid = uuid;
    detailSt.handle = App.ui.drawer.open({
      title: i.name,
      sub: (CATEGORY_LABEL[i.category] || i.category) + ' · ' + (PROVIDERS[i.kind] ? PROVIDERS[i.kind].label : i.kind),
      width: 620,
      body: detailBody(i),
      onClose: function () { detailSt.handle = null; detailSt.uuid = null; },
    });
  }
  function closeDetail() {
    if (detailSt.handle) { var m = detailSt.handle; detailSt.handle = null; detailSt.uuid = null; try { m.close(); } catch (e) {} }
  }
  function refreshDetail() {
    if (!detailSt.handle || !detailSt.uuid) return;
    var i = findRow(detailSt.uuid);
    if (i) detailSt.handle.setBody(detailBody(i));
  }

  // ---------- Test-email modal ----------
  function testBody() {
    var i = testSt.intg;
    var c = i.config;
    return h`<div>
      <div style="font-size:12px;color:var(--text-300);margin:0 0 14px;line-height:1.55">Satu email uji dikirim lewat integrasi <b>${i.name}</b> untuk memastikan server email bisa dipakai mengirim notifikasi.</div>
      ${fieldWrap('Kirim ke', true, 'Bawaan: email Anda. Bisa diganti ke alamat lain untuk dicek.', testSt.err, h`<input class="input" type="email" data-test-to value="${testSt.to}" placeholder="nama@perusahaan.co.id" aria-label="Kirim ke" style="border-color:${testSt.err ? 'var(--down)' : 'var(--border-dim)'}" />`)}
      <div style="margin-top:12px;background:var(--bg-overlay);border-radius:6px;padding:8px 10px;font-size:11.5px;color:var(--text-200);display:grid;grid-template-columns:90px 1fr;row-gap:4px">
        <span style="color:var(--text-300)">Dari</span><span>${c.from_name || '—'} &lt;${c.from_address || '—'}&gt;</span>
        <span style="color:var(--text-300)">Lewat</span><span style="font-family:var(--font-mono)">${c.host || '—'}:${c.port == null ? '' : c.port} · ${optLabel(i.kind, 'security', c.security)}</span>
        <span style="color:var(--text-300)">Subjek</span><span>[ESOPT] Email uji dari ${i.name}</span>
      </div>
      <div style="font-size:11px;color:var(--text-300);margin-top:8px">Hasilnya tercatat di Riwayat uji. Email uji tidak dikirim ke penerima notifikasi lain.</div>
    </div>`;
  }
  function testFooter() {
    return h`<button type="button" class="btn-sm-outline" data-test-action="cancel">Batal</button><button type="button" class="btn-sm-primary" data-test-action="send">${icon('PlugZap', 11)} Kirim</button>`;
  }
  function refreshTest(focusTo) {
    if (!testSt.handle) return;
    testSt.handle.setBody(testBody());
    testSt.handle.setFooter(testFooter());
    if (focusTo && testSt.handle.el) {
      var inp = testSt.handle.el.querySelector('[data-test-to]');
      if (inp) { try { inp.focus(); if (inp.setSelectionRange && typeof inp.value === 'string') inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
    }
  }
  function closeTest() {
    if (testSt.handle) { var m = testSt.handle; testSt.handle = null; try { m.close(); } catch (e) {} }
    testSt.intg = null; testSt.to = ''; testSt.err = '';
  }
  function openTest(uuid) {
    var i = findRow(uuid);
    if (!i) return;
    closeTest();
    testSt.intg = i;
    testSt.to = userEmail || '';
    testSt.err = '';
    testSt.handle = App.ui.modal.open({
      title: 'Kirim Email Uji', width: 460,
      body: testBody(), footer: testFooter(),
      onClose: function () { testSt.handle = null; testSt.intg = null; testSt.to = ''; testSt.err = ''; },
    });
    if (testSt.handle.el) {
      testSt.handle.el.addEventListener('click', onTestClick);
      testSt.handle.el.addEventListener('input', onTestInput);
      testSt.handle.el.addEventListener('keydown', onTestKeydown);
    }
    if (testSt.handle.el) {
      var inp = testSt.handle.el.querySelector('[data-test-to]');
      if (inp) { try { inp.focus(); } catch (e) {} }
    }
  }
  function sendTest() {
    var to = String(testSt.to).trim();
    if (!to) { testSt.err = 'Alamat penerima wajib diisi'; refreshTest(true); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { testSt.err = 'Format email tidak valid'; refreshTest(true); return; }
    var intg = testSt.intg;
    closeTest();
    if (intg) runTest(intg, to);
  }
  function onTestClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var act = t.closest('[data-test-action]');
    if (!act) return;
    var a = act.getAttribute('data-test-action');
    if (a === 'cancel') closeTest();
    else if (a === 'send') sendTest();
  }
  function onTestInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-test-to') != null) { testSt.to = t.value; if (testSt.err) { testSt.err = ''; refreshTest(true); } }
  }
  function onTestKeydown(e) {
    if (e.key === 'Enter') { e.preventDefault(); sendTest(); }
  }

  // ---------- Confirm (enable/disable/delete) ----------
  async function askConfirm(kind, uuid) {
    var i = findRow(uuid);
    if (!i) return;
    var title = kind === 'delete' ? 'Hapus ' + i.name + '?' : kind === 'disable' ? 'Nonaktifkan ' + i.name + '?' : 'Aktifkan ' + i.name + '?';
    var bodyText = kind === 'delete'
      ? 'Konfigurasi integrasi dihapus dan tidak dapat dikembalikan.'
      : kind === 'disable'
        ? 'Notifikasi lewat integrasi ini berhenti dikirim. Konfigurasinya tetap tersimpan dan dapat diaktifkan kembali kapan saja.'
        : 'Notifikasi lewat integrasi ini kembali dikirim.';
    var ok = await App.ui.confirm({
      title: title, body: bodyText, width: 420,
      confirmLabel: kind === 'delete' ? 'Hapus' : kind === 'disable' ? 'Nonaktifkan' : 'Aktifkan',
      danger: kind === 'delete',
    });
    if (!ok || st.disposed) return;
    try {
      if (kind === 'disable') await patch(i, { enabled: false }, 'Dinonaktifkan');
      else if (kind === 'enable') await patch(i, { enabled: true }, 'Diaktifkan kembali');
      else if (kind === 'delete') { await API.Integrations.remove(i._uuid); load(); }
    } catch (e) {
      if (!st.disposed) { st.err = e.message; render(); }
    }
  }

  // ---------- Render ----------
  function render() {
    if (st.disposed) return;
    var all = allRows();
    var filt = filteredRows();
    var cards = [
      { k: 'healthy', label: 'Sehat', v: countOf(['healthy']), sub: 'Uji terakhir berhasil', c: 'c-up', Icon: 'CheckCircle2' },
      { k: 'attention', label: 'Perlu Perhatian', v: countOf(['alert', 'failed']), sub: 'Uji atau pengiriman gagal', c: 'c-down', Icon: 'AlertTriangle' },
      { k: 'untested', label: 'Belum Diuji', v: countOf(['untested']), sub: 'Belum pernah diuji', c: 'c-cyan', Icon: 'CircleDashed' },
      { k: 'disabled', label: 'Dinonaktifkan', v: countOf(['disabled']), sub: 'Dihentikan oleh Admin', c: 'c-warn', Icon: 'PauseCircle' },
    ];
    var listHtml;
    if (st.rows === null) {
      listHtml = h`<div style="text-align:center;padding:48px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</div>`;
    } else if (all.length === 0) {
      listHtml = h`<div style="text-align:center;padding:48px;color:var(--text-300);font-size:12px">
        Belum ada integrasi. Saat ini yang tersedia: ${KINDS.map(function (k) { return PROVIDERS[k].label; }).join(', ')}.
        <div style="margin-top:10px"><button type="button" class="btn-sm-primary" data-action="new">${icon('Plus', 13)} Buat Integrasi</button></div>
      </div>`;
    } else if (filt.length === 0) {
      listHtml = h`<div style="text-align:center;padding:48px;color:var(--text-300);font-size:12px">Tidak ada integrasi yang cocok · <button type="button" class="btn-sm-ghost" data-action="reset">Reset</button></div>`;
    } else {
      listHtml = h`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:12px">
        ${filt.map(function (i) {
          var S = STATUS[i.st] || STATUS.untested;
          var P = PROVIDERS[i.kind];
          var busy = st.busyId === i.id;
          var cells = (P ? providerSummary(i.config) : []).concat([['Uji berhasil terakhir', rel(i.last_success_at)]]);
          return h`<div style="background:var(--bg-surface);border-radius:var(--radius);padding:16px;border:1px solid ${i.st === 'failed' ? 'rgba(220,38,38,.3)' : 'var(--border-dim)'};opacity:${i.st === 'disabled' ? '0.7' : '1'}">
            <div style="display:flex;gap:12px;margin-bottom:12px">
              <div style="width:40px;height:40px;border-radius:8px;background:${i.color};color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;font-family:var(--font-mono);flex-shrink:0">${i.initials}</div>
              <div style="min-width:0;flex:1">
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                  <span style="font-size:13.5px;font-weight:700;color:var(--text-100)">${i.name}</span>
                  <span class="badge badge-cyan" style="font-size:9.5px">${CATEGORY_LABEL[i.category] || i.category}</span>
                  <span class="badge" style="font-size:9.5px;background:var(--bg-overlay);color:var(--text-200)">${P ? P.label : i.kind}</span>
                </div>
                <div style="font-size:11.5px;color:var(--text-300);line-height:1.4;margin-top:2px">${i.description || ''}</div>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px">
              ${cells.map(function (kv) {
                return h`<div style="background:var(--bg-overlay);border-radius:4px;padding:6px 8px;min-width:0">
                  <div style="font-size:10px;color:var(--text-300);margin-bottom:2px">${kv[0]}</div>
                  <div title="${kv[1]}" style="font-size:10.5px;font-family:var(--font-mono);color:var(--text-200);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${kv[1]}</div>
                </div>`;
              })}
            </div>
            ${i.st === 'failed' && i.last_error ? h`<div style="font-size:11px;color:var(--down);margin-bottom:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${i.last_error}">⚠ ${i.last_error}</div>` : ''}
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span style="display:flex;align-items:center;gap:5px;flex:1;font-size:11.5px;color:${S.color};font-weight:600"><span style="display:inline-flex">${icon(S.Icon, 14)}</span> ${S.label}</span>
              ${i.st !== 'disabled' && P ? h`<button type="button" class="btn-sm-outline" data-action="test" data-uuid="${i._uuid}" ${busy ? h`disabled` : ''}>${icon('PlugZap', 11)} ${busy ? 'Menguji…' : P.testLabel}</button>` : ''}
              <button type="button" class="btn-sm-ghost" title="Lihat detail" aria-label="Lihat detail" data-action="detail" data-uuid="${i._uuid}">${icon('Eye', 11)}</button>
              <button type="button" class="btn-sm-ghost" title="Edit" aria-label="Edit" data-action="edit" data-uuid="${i._uuid}">${icon('Pencil', 11)}</button>
              <button type="button" class="btn-sm-ghost" title="${i.st === 'disabled' ? 'Aktifkan' : 'Nonaktifkan'}" aria-label="${i.st === 'disabled' ? 'Aktifkan' : 'Nonaktifkan'}" data-action="toggle" data-uuid="${i._uuid}">${icon('Power', 11)}</button>
              ${i.st === 'disabled' ? h`<button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus" style="color:var(--down)" data-action="delete" data-uuid="${i._uuid}">${icon('Trash2', 11)}</button>` : ''}
            </div>
          </div>`;
        })}
      </div>`;
    }
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Integrations</h1>
          <div class="page-sub">${all.length} integrasi · ${countOf(['healthy'])} sehat · ${countOf(['alert', 'failed'])} perlu perhatian</div>
        </div>
        <button type="button" class="btn-sm-primary" data-action="new">${icon('Plus', 13)} Buat Integrasi</button>
      </div>
      ${st.err ? h`<div class="card" style="border-color:var(--down);color:var(--down);font-size:12px;margin-bottom:12px;padding:15px">${st.err}</div>` : ''}
      <div class="g4 mb-4">
        ${cards.map(function (card) {
          var on = st.fStatus === card.k;
          return h`<button type="button" class="kpi ${card.c}" data-action="card-filter" data-filter="${card.k}" style="text-align:left;cursor:pointer;outline:${on ? '2px solid var(--cyan)' : 'none'}">
            <div class="kpi-label">${card.label}</div>
            <div class="kpi-value">${card.v}</div>
            <div class="kpi-sub">${card.sub}</div>
            ${icon(card.Icon, 36, { class: 'kpi-icon' })}
          </button>`;
        })}
      </div>
      <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;align-items:center">
        <div style="position:relative;flex:1 1 220px">
          <span style="position:absolute;left:9px;top:9px;color:var(--text-300);display:inline-flex">${icon('Search', 13)}</span>
          <input class="input" data-search value="${st.q}" placeholder="Cari nama, kategori, host…" style="padding-left:28px" aria-label="Cari integrasi" />
        </div>
        <select class="select w-full" data-status-filter style="width:170px" aria-label="Filter status">
          <option value="all" ${st.fStatus === 'all' ? h`selected` : ''}>Semua status</option>
          <option value="healthy" ${st.fStatus === 'healthy' ? h`selected` : ''}>Sehat</option>
          <option value="attention" ${st.fStatus === 'attention' ? h`selected` : ''}>Perlu Perhatian</option>
          <option value="untested" ${st.fStatus === 'untested' ? h`selected` : ''}>Belum Diuji</option>
          <option value="disabled" ${st.fStatus === 'disabled' ? h`selected` : ''}>Dinonaktifkan</option>
        </select>
        <button type="button" class="btn-sm-outline" data-action="reset">${icon('RotateCcw', 12)} Reset</button>
      </div>
      ${listHtml}
    </div>`);
    refreshDetail();
  }

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var node;
    node = t.closest('[data-action="new"]');
    if (node) { openNew(); return; }
    node = t.closest('[data-action="reset"]');
    if (node) { st.q = ''; st.fStatus = 'all'; render(); return; }
    node = t.closest('[data-action="card-filter"]');
    if (node) { var k = node.getAttribute('data-filter'); st.fStatus = st.fStatus === k ? 'all' : k; render(); return; }
    node = t.closest('[data-action="detail"]');
    if (node) { openDetail(node.getAttribute('data-uuid')); return; }
    node = t.closest('[data-action="edit"]');
    if (node) { var i1 = findRow(node.getAttribute('data-uuid')); if (i1) openEdit(i1); return; }
    node = t.closest('[data-action="test"]');
    if (node) { openTest(node.getAttribute('data-uuid')); return; }
    node = t.closest('[data-action="toggle"]');
    if (node) { var i2 = findRow(node.getAttribute('data-uuid')); if (i2) askConfirm(i2.st === 'disabled' ? 'enable' : 'disable', i2._uuid); return; }
    node = t.closest('[data-action="delete"]');
    if (node) { askConfirm('delete', node.getAttribute('data-uuid')); return; }
  }
  function onInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-search') != null) {
      var pos = t.selectionStart;
      st.q = t.value;
      render();
      var nx = el.querySelector('[data-search]');
      if (nx) { try { nx.focus(); nx.setSelectionRange(pos, pos); } catch (err) {} }
    }
  }
  function onChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-status-filter') != null) { st.fStatus = t.value; render(); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  load();
  render();

  return function cleanup() {
    st.disposed = true;
    if (st.timer) { try { clearTimeout(st.timer); } catch (e) {} st.timer = null; }
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    closeForm();
    closeDetail();
    closeTest();
  };
});
