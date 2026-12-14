// _admin-zones.js — ESTHINK Admin hub, tab "Zona & Service Point".
// Ports HEAD:src/screens/esthink/ZoneEditor.jsx and
// HEAD:src/screens/esthink/SpCategoryDefaults.jsx.
// The lib/spConfig.js React hook (useSpConfigs/useSpTemplates via
// useSyncExternalStore) is ported to plain JS here: the store lives in this
// helper, seeded from D.SERVICE_POINTS, and render() re-reads it. The store
// functions (save/reset/remove/confirm/templateUsage/fmtSla/spConfigStatus)
// mirror lib/spConfig.js exactly. Zone channel identity uses the a11y helper
// lib/a11y.js (onActivateKey) via App.lib.
// Loaded by the hub with App.load on first entry.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;

  var ZONE_COLOR = {
    entrance: 'rgba(88,33,182,.55)', display: 'rgba(129,140,248,.55)', service: 'rgba(167,139,250,.55)',
    checkout: 'rgba(45,212,191,.55)', dining: 'rgba(245,158,11,.5)', kitchen: 'rgba(220,38,38,.5)',
    fnb: 'rgba(6,182,212,.5)', drivethru: 'rgba(129,140,248,.4)'
  };
  var emptyZoneForm = { name: '', type: 'display', capacity: '' };
  var emptySpForm = { name: '', category: '', zoneId: '', queueThreshold: '', slaMin: '', minDurationMin: '', cooldownMin: '', aggregation: 'max' };
  function cfgToForm(cfg) {
    cfg = cfg || {};
    return {
      queueThreshold: cfg.queueThreshold != null ? cfg.queueThreshold : '',
      slaMin: cfg.slaSec ? +(cfg.slaSec / 60).toFixed(2) : '',
      minDurationMin: cfg.minDurationMin != null ? cfg.minDurationMin : '',
      cooldownMin: cfg.cooldownMin != null ? cfg.cooldownMin : '',
      aggregation: cfg.aggregation || 'max'
    };
  }
  function formToCfg(f) {
    return {
      queueThreshold: f.queueThreshold === '' ? null : Number(f.queueThreshold),
      slaSec: f.slaMin === '' ? null : Math.round(Number(f.slaMin) * 60),
      minDurationMin: f.minDurationMin === '' ? null : Number(f.minDurationMin),
      cooldownMin: f.cooldownMin === '' ? null : Number(f.cooldownMin),
      aggregation: f.aggregation
    };
  }
  var CFG_STATUS = {
    custom: h`<span class="badge badge-up">Lengkap</span>`,
    default: h`<span class="badge badge-info" title="Memakai nilai default kategori">Default kategori</span>`,
    missing: h`<span class="badge badge-critical">Belum lengkap</span>`
  };
  var MONO = 'font-family:var(--font-mono);font-size:12px';
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function inputStyle() {
    return App.css({ width: '100%', background: 'var(--bg-overlay)', border: '1px solid var(--border-base)', borderRadius: 'var(--radius)', padding: '8px 11px', fontSize: 12.5, color: 'var(--text-100)', outline: 'none' });
  }

  // ---- spConfig store (plain-JS port of lib/spConfig.js) ----
  var STARTER_TEMPLATES = {
    cashier: { queueThreshold: 8, slaSec: 180, minDurationMin: 5, cooldownMin: 3 },
    fitting: { queueThreshold: 5, slaSec: 300, minDurationMin: 5, cooldownMin: 3 },
    customer_service: { queueThreshold: 5, slaSec: 240, minDurationMin: 5, cooldownMin: 3 },
    pickup: { queueThreshold: 6, slaSec: 360, minDurationMin: 5, cooldownMin: 3 },
    returns: { queueThreshold: 4, slaSec: 300, minDurationMin: 5, cooldownMin: 3 },
    ordering: { queueThreshold: 8, slaSec: 240, minDurationMin: 5, cooldownMin: 3 },
    payment: { queueThreshold: 6, slaSec: 180, minDurationMin: 5, cooldownMin: 3 },
    waiting_list: { queueThreshold: 10, slaSec: 900, minDurationMin: 10, cooldownMin: 5 },
    drive_thru: { queueThreshold: 6, slaSec: 240, minDurationMin: 5, cooldownMin: 3 }
  };
  var SP_AGGREGATION = { max: 'Ambil terbesar', sum: 'Jumlahkan' };
  var SP_CONFIG_FIELDS = ['queueThreshold', 'slaSec', 'minDurationMin', 'cooldownMin'];
  var SP_SEED = {
    'SP-01': { queueThreshold: 8, slaSec: 180, minDurationMin: 5, cooldownMin: 3, aggregation: 'max', custom: true },
    'SP-02': { queueThreshold: 8, slaSec: 180, minDurationMin: 5, cooldownMin: 3, aggregation: 'max', custom: true },
    'SP-42': { queueThreshold: null, slaSec: 360, minDurationMin: 5, cooldownMin: 3, aggregation: 'max', custom: true }
  };
  function createSpStore(servicePoints) {
    var templates = { values: clone(STARTER_TEMPLATES), confirmed: false, confirmedAt: null };
    function fromTemplate(category) {
      var base = clone(templates.values[category] || {});
      base.aggregation = 'max'; base.custom = false; base.category = category;
      return base;
    }
    var state = {};
    (servicePoints || []).forEach(function (sp) {
      state[sp.id] = SP_SEED[sp.id]
        ? Object.assign(clone(SP_SEED[sp.id]), { category: sp.category })
        : fromTemplate(sp.category);
    });
    return {
      getConfig: function (id) { return state[id]; },
      getTemplate: function (cat) { return templates.values[cat]; },
      getTemplates: function () { return templates; },
      saveSpConfig: function (id, cfg, category) {
        var c = Object.assign({}, cfg);
        c.category = category != null ? category : (state[id] && state[id].category);
        c.custom = true;
        state[id] = c;
      },
      resetSpConfig: function (id, category) { state[id] = fromTemplate(category); },
      initSpConfig: function (id, category) { if (!state[id]) state[id] = fromTemplate(category); },
      removeSpConfig: function (id) { delete state[id]; },
      templateUsage: function (category) {
        var list = Object.keys(state).map(function (k) { return state[k]; }).filter(function (c) { return c.category === category; });
        return {
          inherit: list.filter(function (c) { return !c.custom; }).length,
          custom: list.filter(function (c) { return c.custom; }).length
        };
      },
      saveTemplate: function (category, vals) {
        templates.values[category] = Object.assign({}, vals);
        Object.keys(state).forEach(function (id) {
          var c = state[id];
          if (!c.custom && c.category === category) state[id] = Object.assign({}, c, vals);
        });
      },
      confirmTemplates: function () { templates.confirmed = true; templates.confirmedAt = new Date().toISOString(); },
      spConfigStatus: function (cfg) {
        if (!cfg) return 'missing';
        var ok = SP_CONFIG_FIELDS.every(function (k) { return Number(cfg[k]) > 0; });
        if (!ok) return 'missing';
        return cfg.custom ? 'custom' : 'default';
      },
      fmtSla: function (sec) {
        if (!(sec > 0)) return '—';
        var m = Math.floor(sec / 60), s = sec % 60;
        return s ? '≤ ' + m + 'm ' + (s < 10 ? '0' : '') + s + 's' : '≤ ' + m + ' menit';
      }
    };
  }

  window.AdminZonesTab = { mount: mount };

  async function mount(el, env) {
    var D = env.libs.D;
    var A11Y = null;
    try { A11Y = await App.lib('lib/a11y.js'); } catch (e) { A11Y = null; }
    if (env.isDisposed()) return function () {};
    var onActivateKey = (A11Y && A11Y.onActivateKey) || function (fn) {
      return function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(e); } };
    };

    var store = createSpStore(D.SERVICE_POINTS || []);

    // ---- state ----
    var outlet = 'OUT-01';
    var zones = clone(D.zonesForOutlet('OUT-01') || []);
    var servicePoints = clone(D.servicePointsForOutlet('OUT-01') || []);
    var selZoneId = null;
    var zoneForm = Object.assign({}, emptyZoneForm);
    var zoneErr = '';
    var spModal = null; // null | {mode:'add'|'edit', id?}
    var spForm = Object.assign({}, emptySpForm);
    var spErr = {};
    var confirmSt = null; // {kind:'zone'|'sp', id}
    // SpCategoryDefaults modal state
    var tplEdit = null; // {cat, form}
    var tplErr = {};
    var mock = 'loading';

    var zoneHandle = null, spHandle = null, confirmHandle = null, tplHandle = null;
    var timers = [];
    function later(fn, ms) { var t = setTimeout(function () { if (!env.isDisposed()) fn(); }, ms); timers.push(t); return t; }
    later(function () { mock = 'ready'; render(); }, 650);

    function currentOutlet() { return D.outletById(outlet); }
    function domain() { var o = currentOutlet(); return o ? D.formatDomain(o.format) : 'retail'; }
    function zoneName(id) {
      var z = zones.filter(function (x) { return x.id === id; })[0];
      return z ? z.name : '—';
    }
    function selZone() {
      var z = zones.filter(function (x) { return x.id === selZoneId; })[0];
      return z || null;
    }
    function kameraSp(id) { return (D.CHANNEL_MAPPINGS || []).filter(function (m) { return m.spId === id && m.status === 'mapped'; }); }
    function belumLengkap() {
      return servicePoints.filter(function (sp) { return store.spConfigStatus(store.getConfig(sp.id)) === 'missing'; });
    }

    // ---------- SpCategoryDefaults section ----------
    function tplRows() {
      var cats = [];
      (D.SERVICE_POINT_CATEGORIES.retail || []).concat(D.SERVICE_POINT_CATEGORIES.fnb || []).forEach(function (c) {
        if (cats.indexOf(c) < 0) cats.push(c);
      });
      return cats.map(function (c) {
        return {
          cat: c,
          dom: [
            (D.SERVICE_POINT_CATEGORIES.retail || []).indexOf(c) >= 0 ? 'Retail' : null,
            (D.SERVICE_POINT_CATEGORIES.fnb || []).indexOf(c) >= 0 ? 'F&B' : null
          ].filter(Boolean).join(' & ')
        };
      });
    }
    function tplModalBody() {
      if (!tplEdit) return h``;
      var f = tplEdit.form;
      var u = store.templateUsage(tplEdit.cat);
      var parts = [];
      parts.push(h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">
        ${ui.field({ label: 'Batas antrean (orang)', required: true, error: tplErr.queueThreshold, hint: 'Lebih dari angka ini = melewati batas', span: 1, control: h`<input type="number" min="1" value="${f.queueThreshold}" data-admin-field="tpl-queueThreshold" class="input">` })}
        ${ui.field({ label: 'Target waktu tunggu (menit)', required: true, error: tplErr.slaMin, hint: 'Dari SOP layanan client', span: 1, control: h`<input type="number" min="0.5" step="0.5" value="${f.slaMin}" data-admin-field="tpl-slaMin" class="input">` })}
        ${ui.field({ label: 'Durasi minimum (menit)', required: true, error: tplErr.minDurationMin, hint: 'Lonjakan lebih singkat diabaikan', span: 1, control: h`<input type="number" min="1" value="${f.minDurationMin}" data-admin-field="tpl-minDurationMin" class="input">` })}
        ${ui.field({ label: 'Cooldown (menit)', required: true, error: tplErr.cooldownMin, hint: 'Spike selesai setelah di bawah batas selama ini', span: 1, control: h`<input type="number" min="1" value="${f.cooldownMin}" data-admin-field="tpl-cooldownMin" class="input">` })}
      </div>`);
      parts.push(h`<div style="margin-top:6px">${ui.inlineNotice({ tone: 'info', body: h`Perubahan berlaku untuk <b>${u.inherit} service point</b> yang memakai default kategori ini${u.custom > 0 ? h`; <b>${u.custom} service point dengan nilai khusus tidak berubah</b>` : ''}. Berlaku pada evaluasi berikutnya, data historis tidak dihitung ulang, dan tercatat di Audit Log.` })}</div>`);
      return h`${parts}`;
    }
    function openTplModal(cat) {
      var v = store.getTemplate(cat) || {};
      tplErr = {};
      tplEdit = {
        cat: cat,
        form: {
          queueThreshold: v.queueThreshold != null ? v.queueThreshold : '',
          slaMin: v.slaSec ? +(v.slaSec / 60).toFixed(2) : '',
          minDurationMin: v.minDurationMin != null ? v.minDurationMin : '',
          cooldownMin: v.cooldownMin != null ? v.cooldownMin : ''
        }
      };
      tplHandle = env.track(ui.modal.open({
        title: 'Ubah Default — ' + (D.SP_LABEL[cat] || cat),
        sub: 'Default per kategori · Org Admin',
        width: 560,
        body: tplModalBody(),
        footer: h`<button type="button" class="btn-sm-outline" data-admin-action="tpl-close">Batal</button><button type="button" class="btn-sm" data-admin-action="tpl-save">Simpan</button>`,
        onClose: function () { tplHandle = null; tplEdit = null; }
      }));
      tplHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'tpl-close') { var hd = tplHandle; tplHandle = null; tplEdit = null; env.closeHandle(hd); }
        else if (act === 'tpl-save') saveTpl();
      });
      tplHandle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t || !tplEdit) return;
        var k = t.getAttribute('data-admin-field').replace(/^tpl-/, '');
        tplEdit.form[k] = t.value;
      });
    }
    function saveTpl() {
      if (!tplEdit) return;
      var f = tplEdit.form, e = {};
      if (!(Number(f.queueThreshold) > 0)) e.queueThreshold = 'Wajib diisi, minimal 1 orang';
      if (!(Number(f.slaMin) > 0)) e.slaMin = 'Wajib diisi, lebih dari 0 menit';
      if (!(Number(f.minDurationMin) > 0)) e.minDurationMin = 'Wajib diisi, minimal 1 menit';
      if (!(Number(f.cooldownMin) > 0)) e.cooldownMin = 'Wajib diisi, minimal 1 menit';
      tplErr = e;
      if (Object.keys(e).length) { if (tplHandle) tplHandle.setBody(tplModalBody()); return; }
      store.saveTemplate(tplEdit.cat, {
        queueThreshold: Number(f.queueThreshold),
        slaSec: Math.round(Number(f.slaMin) * 60),
        minDurationMin: Number(f.minDurationMin),
        cooldownMin: Number(f.cooldownMin)
      });
      var u = store.templateUsage(tplEdit.cat);
      env.toast('success', 'Default ' + (D.SP_LABEL[tplEdit.cat] || tplEdit.cat) + ' tersimpan — berlaku untuk ' + u.inherit + ' service point yang memakai default');
      var hd = tplHandle; tplHandle = null; tplEdit = null; env.closeHandle(hd);
      render();
    }
    function spDefaultsBody() {
      var tpl = store.getTemplates();
      var rows = tplRows();
      return h`
        ${ui.sectionCard({
          title: 'Default per Kategori',
          sub: 'diisi Org Admin sesuai SOP layanan · service point berstatus Default kategori mewarisi nilai ini',
          pad: false,
          actions: tpl.confirmed ? '' : h`<button type="button" class="btn-sm" data-admin-action="tpl-confirm">${App.icon('CheckCircle2', 12)} Konfirmasi default</button>`,
          body: h`
            ${tpl.confirmed ? '' : h`<div style="padding:10px 16px 0">${ui.inlineNotice({ tone: 'warn', body: h`<b>Angka contoh — belum dikonfirmasi.</b> Sesuaikan dengan SOP layanan, lalu tekan Konfirmasi default. Batas antrean awal ≈ target tunggu ÷ lama melayani satu pelanggan (mis. 3 menit ÷ 30 detik ≈ 6 orang).` })}</div>`}
            <div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Kategori</th><th>Domain</th><th>Batas Antrean</th><th>Target Tunggu</th><th>Durasi Min.</th><th>Cooldown</th><th>Dipakai</th><th>Aksi</th></tr></thead>
            <tbody>${rows.map(function (r) {
              var v = store.getTemplate(r.cat) || {};
              var u = store.templateUsage(r.cat);
              return h`<tr>
                <td style="font-weight:500;color:var(--text-100);font-size:12.5px">${D.SP_LABEL[r.cat] || r.cat}</td>
                <td style="font-size:12px;color:var(--text-300)">${r.dom}</td>
                <td style="${MONO}">&gt; ${v.queueThreshold} org</td>
                <td style="${MONO}">${store.fmtSla(v.slaSec)}</td>
                <td style="${MONO};color:var(--text-300)">${v.minDurationMin} mnt</td>
                <td style="${MONO};color:var(--text-300)">${v.cooldownMin} mnt</td>
                <td style="font-size:11.5px;color:var(--text-300)">${u.inherit + u.custom === 0 ? '—' : h`${u.inherit} default${u.custom > 0 ? ' · ' + u.custom + ' khusus' : ''}`}</td>
                <td><button type="button" class="btn-sm-ghost" aria-label="Ubah default ${(D.SP_LABEL[r.cat] || r.cat)}" data-admin-action="tpl-edit" data-cat="${r.cat}">${App.icon('Pencil', 12)} Ubah</button></td>
              </tr>`;
            })}</tbody></table></div>`
        })}`;
    }

    // ---------- zone modal ----------
    function zoneModalBody() {
      return h`
        ${ui.field({ label: 'Nama Zona', required: true, error: zoneErr, control: h`<input value="${zoneForm.name || ''}" data-admin-field="zone-name" class="input">` })}
        ${ui.field({ label: 'Tipe', control: h`<select class="select" data-admin-field="zone-type">${Object.keys(D.ZONE_TYPES).map(function (k) { return h`<option value="${k}"${k === zoneForm.type ? ' selected' : ''}>${D.ZONE_TYPES[k]}</option>`; })}</select>` })}
        ${ui.field({ label: 'Kapasitas', hint: 'Kosongkan bila belum diketahui', control: h`<input type="number" value="${zoneForm.capacity}" data-admin-field="zone-capacity" class="input">` })}`;
    }
    function openZoneModal() {
      zoneForm = Object.assign({}, emptyZoneForm); zoneErr = '';
      var o = currentOutlet();
      zoneHandle = env.track(ui.modal.open({
        title: 'Tambah Zona',
        sub: o ? o.name : outlet,
        body: zoneModalBody(),
        footer: h`<button type="button" class="btn-sm-outline" data-admin-action="zone-close">Batal</button><button type="button" class="btn-sm" data-admin-action="zone-save">Simpan</button>`,
        onClose: function () { zoneHandle = null; }
      }));
      zoneHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'zone-close') { var hd = zoneHandle; zoneHandle = null; env.closeHandle(hd); }
        else if (act === 'zone-save') saveZone();
      });
      zoneHandle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t) return;
        var k = t.getAttribute('data-admin-field');
        if (k === 'zone-name') { zoneForm.name = t.value; if (zoneErr) { zoneErr = ''; zoneHandle.setBody(zoneModalBody()); } }
        else if (k === 'zone-type') zoneForm.type = t.value;
        else if (k === 'zone-capacity') zoneForm.capacity = t.value;
      });
    }
    function saveZone() {
      if (!String(zoneForm.name || '').trim()) {
        zoneErr = 'Nama zona wajib diisi';
        if (zoneHandle) zoneHandle.setBody(zoneModalBody());
        return;
      }
      var id = 'Z-NEW-' + Date.now().toString().slice(-5);
      var col = zones.length % 4;
      zones = zones.concat([{
        id: id, outletId: outlet, name: String(zoneForm.name).trim(), type: zoneForm.type,
        capacity: zoneForm.capacity === '' ? null : Number(zoneForm.capacity), channel: null,
        x: 6 + col * 23, y: 80, w: 20, h: 16
      }]);
      var hd = zoneHandle; zoneHandle = null; env.closeHandle(hd);
      env.toast('success', 'Zona baru ditambahkan');
      render();
    }

    // ---------- SP modal ----------
    function spModalBody() {
      var f = spForm;
      var parts = [];
      parts.push(h`<div style="font-size:11px;font-weight:600;color:var(--text-300);text-transform:uppercase;letter-spacing:.04em;margin-bottom:8px">Identitas</div>`);
      parts.push(ui.field({ label: 'Nama', required: true, error: spErr.name, control: h`<input value="${f.name || ''}" data-admin-field="sp-name" class="input">` }));
      parts.push(h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">
        ${ui.field({ label: 'Kategori', span: 1, hint: 'Menentukan tab Retail/F&B dan nilai default', control: h`<select class="select" data-admin-field="sp-category">${(D.SERVICE_POINT_CATEGORIES[domain()] || []).map(function (c) { return h`<option value="${c}"${c === f.category ? ' selected' : ''}>${D.SP_LABEL[c] || c}</option>`; })}</select>` })}
        ${ui.field({ label: 'Zona', span: 1, control: h`<select class="select" data-admin-field="sp-zoneId">${zones.map(function (z) { return h`<option value="${z.id}"${z.id === f.zoneId ? ' selected' : ''}>${z.name}</option>`; })}</select>` })}
      </div>`);
      parts.push(h`<div style="display:flex;align-items:center;justify-content:space-between;margin:14px 0 8px">
        <div style="font-size:11px;font-weight:600;color:var(--text-300);text-transform:uppercase;letter-spacing:.04em">Target layanan</div>
        <button type="button" class="btn-sm-ghost" data-admin-action="sp-template">${App.icon('RotateCcw', 12)} Pakai default ${D.SP_LABEL[f.category] || 'kategori'}</button>
      </div>`);
      parts.push(h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 14px">
        ${ui.field({ label: 'Batas antrean (orang)', required: true, error: spErr.queueThreshold, hint: 'Lebih dari angka ini = melewati batas', span: 1, control: h`<input type="number" min="1" value="${f.queueThreshold}" data-admin-field="sp-queueThreshold" class="input">` })}
        ${ui.field({ label: 'Target waktu tunggu (menit)', required: true, error: spErr.slaMin, hint: 'Dipakai bila kamera mengirim durasi tunggu', span: 1, control: h`<input type="number" min="0.5" step="0.5" value="${f.slaMin}" data-admin-field="sp-slaMin" class="input">` })}
        ${ui.field({ label: 'Durasi minimum (menit)', required: true, error: spErr.minDurationMin, hint: 'Lonjakan lebih singkat dari ini diabaikan', span: 1, control: h`<input type="number" min="1" value="${f.minDurationMin}" data-admin-field="sp-minDurationMin" class="input">` })}
        ${ui.field({ label: 'Cooldown (menit)', required: true, error: spErr.cooldownMin, hint: 'Spike selesai setelah di bawah batas selama ini', span: 1, control: h`<input type="number" min="1" value="${f.cooldownMin}" data-admin-field="sp-cooldownMin" class="input">` })}
      </div>`);
      parts.push(ui.field({
        label: 'Bila diliput lebih dari satu kamera',
        hint: 'Ambil terbesar untuk kamera yang tumpang tindih; jumlahkan bila tiap kamera meliput lajur berbeda',
        control: h`<select class="select" data-admin-field="sp-aggregation">${Object.keys(SP_AGGREGATION).map(function (k) { return h`<option value="${k}"${k === f.aggregation ? ' selected' : ''}>${SP_AGGREGATION[k]}</option>`; })}</select>`
      }));
      if (Number(f.queueThreshold) > 0 && Number(f.minDurationMin) > 0) {
        parts.push(h`<div style="margin-top:6px">${ui.inlineNotice({ tone: 'info', body: h`Pratinjau: spike tercatat bila antrean <b>lebih dari ${f.queueThreshold} orang selama ≥ ${f.minDurationMin} menit</b>${Number(f.cooldownMin) > 0 ? h`, dan dianggap selesai setelah kembali di bawah batas selama ${f.cooldownMin} menit` : ''}.` })}</div>`);
      }
      return h`${parts}`;
    }
    function openSpModal(mode, sp) {
      if (mode === 'add') {
        var cats = D.SERVICE_POINT_CATEGORIES[domain()] || [];
        var category = cats[0] || '';
        spForm = Object.assign({}, emptySpForm, { category: category, zoneId: zones[0] ? zones[0].id : '' }, cfgToForm(store.getTemplate(category)));
        spModal = { mode: 'add' };
      } else {
        spForm = Object.assign({}, emptySpForm, { name: sp.name, category: sp.category, zoneId: sp.zoneId }, cfgToForm(store.getConfig(sp.id)));
        spModal = { mode: 'edit', id: sp.id };
      }
      spErr = {};
      var o = currentOutlet();
      spHandle = env.track(ui.modal.open({
        title: mode === 'edit' ? 'Atur Service Point — ' + (spForm.name || '') : 'Tambah Service Point',
        sub: o ? o.name : outlet,
        width: 620,
        body: spModalBody(),
        footer: h`<button type="button" class="btn-sm-outline" data-admin-action="sp-close">Batal</button><button type="button" class="btn-sm" data-admin-action="sp-save">Simpan</button>`,
        onClose: function () { spHandle = null; spModal = null; }
      }));
      spHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'sp-close') { var hd = spHandle; spHandle = null; spModal = null; env.closeHandle(hd); }
        else if (act === 'sp-save') saveSp();
        else if (act === 'sp-template') { spForm = Object.assign({}, spForm, cfgToForm(store.getTemplate(spForm.category))); spHandle.setBody(spModalBody()); }
      });
      spHandle.el.addEventListener('input', function (e) {
        var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
        if (!t) return;
        var k = t.getAttribute('data-admin-field');
        if (k === 'sp-category') {
          var category = t.value;
          spForm = spModal && spModal.mode === 'add'
            ? Object.assign({}, spForm, { category: category }, cfgToForm(store.getTemplate(category)))
            : Object.assign({}, spForm, { category: category });
          spHandle.setBody(spModalBody());
          return;
        }
        if (k.slice(0, 3) === 'sp-') spForm[k.slice(3)] = t.value;
        if (k === 'sp-queueThreshold' || k === 'sp-minDurationMin' || k === 'sp-cooldownMin') spHandle.setBody(spModalBody());
      });
    }
    function saveSp() {
      if (!spModal) return;
      var f = spForm, e = {};
      if (!String(f.name || '').trim()) e.name = 'Nama service point wajib diisi';
      if (!(Number(f.queueThreshold) > 0)) e.queueThreshold = 'Wajib diisi, minimal 1 orang';
      if (!(Number(f.slaMin) > 0)) e.slaMin = 'Wajib diisi, lebih dari 0 menit';
      if (!(Number(f.minDurationMin) > 0)) e.minDurationMin = 'Wajib diisi, minimal 1 menit';
      if (!(Number(f.cooldownMin) > 0)) e.cooldownMin = 'Wajib diisi, minimal 1 menit';
      spErr = e;
      if (Object.keys(e).length) { if (spHandle) spHandle.setBody(spModalBody()); return; }
      var cfg = formToCfg(f);
      var tpl = store.getTemplate(f.category) || {};
      var samaDefault = SP_CONFIG_FIELDS.every(function (k) { return cfg[k] === tpl[k]; }) && cfg.aggregation === 'max';
      if (spModal.mode === 'add') {
        var id = 'SP-NEW-' + Date.now().toString().slice(-5);
        servicePoints = servicePoints.concat([{ id: id, outletId: outlet, zoneId: f.zoneId, name: String(f.name).trim(), category: f.category }]);
        if (samaDefault) store.resetSpConfig(id, f.category); else store.saveSpConfig(id, cfg, f.category);
        env.toast('success', 'Service point baru ditambahkan');
      } else {
        var eid = spModal.id;
        servicePoints = servicePoints.map(function (s) {
          return s.id === eid ? Object.assign({}, s, { name: String(f.name).trim(), category: f.category, zoneId: f.zoneId }) : s;
        });
        if (samaDefault) store.resetSpConfig(eid, f.category); else store.saveSpConfig(eid, cfg, f.category);
        env.toast('success', 'Konfigurasi service point tersimpan — berlaku untuk evaluasi berikutnya');
      }
      var hd = spHandle; spHandle = null; spModal = null; env.closeHandle(hd);
      render();
    }

    // ---------- confirm (zone / SP delete) ----------
    function openConfirm() {
      if (!confirmSt) return;
      var isZone = confirmSt.kind === 'zone';
      confirmHandle = env.track(ui.modal.open({
        title: isZone ? 'Hapus zona?' : 'Hapus service point?',
        sub: '',
        width: 440,
        danger: true,
        body: h`<div>${isZone ? 'Zona dan pemetaan channel terkait akan dihapus. Data historis tidak terpengaruh.' : 'Service point ini akan dihapus dari daftar. Data historis tidak terpengaruh.'}</div>`,
        footer: h`<button type="button" class="btn-sm-outline" data-admin-action="confirm-cancel">Batal</button><button type="button" class="btn-sm-destructive" data-admin-action="confirm-ok">Hapus</button>`,
        onClose: function () { confirmHandle = null; confirmSt = null; }
      }));
      confirmHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (!b) return;
        var act = b.getAttribute('data-admin-action');
        if (act === 'confirm-cancel') { var hd = confirmHandle; confirmHandle = null; confirmSt = null; env.closeHandle(hd); }
        else if (act === 'confirm-ok') runConfirm();
      });
    }
    function runConfirm() {
      if (!confirmSt) return;
      var c = confirmSt;
      if (c.kind === 'zone') {
        zones = zones.filter(function (z) { return z.id !== c.id; });
        if (selZoneId === c.id) selZoneId = null;
        env.toast('success', 'Zona dihapus');
      } else {
        servicePoints = servicePoints.filter(function (s) { return s.id !== c.id; });
        store.removeSpConfig(c.id);
        env.toast('success', 'Service point dihapus');
      }
      confirmSt = null;
      var hd = confirmHandle; confirmHandle = null; env.closeHandle(hd);
      render();
    }

    // ---------- render ----------
    function render() {
      if (env.isDisposed()) return;
      var o = currentOutlet();
      var isActiveOutlet = (D.activeOutlets() || []).some(function (a) { return a.id === outlet; });
      var sel = selZone();
      var belum = belumLengkap();

      var floorBody;
      if (mock === 'loading') floorBody = h`<div style="height:320px"></div>`;
      else if (zones.length === 0) {
        floorBody = ui.emptyState({ icon: 'MapPin', title: 'Belum ada zona — mulai dengan Tambah Zona', action: h`<button type="button" class="btn-sm" data-admin-action="zone-add">${App.icon('Plus', 12)} Tambah Zona</button>` });
      } else {
        floorBody = h`<div style="position:relative;height:340px;background:#1E1B4B;border-radius:8px;border:1px solid #2A2660;overflow:hidden">
          ${zones.map(function (z) {
            return h`<div role="button" tabindex="0" aria-label="Pilih zona ${z.name}" data-admin-action="zone-select" data-zone-id="${z.id}" style="position:absolute;left:${z.x}%;top:${z.y}%;width:${z.w}%;height:${z.h}%;background:${ZONE_COLOR[z.type] || 'rgba(148,163,184,.5)'};border:1px solid ${selZoneId === z.id ? '#fff' : 'rgba(255,255,255,.18)'};box-shadow:${selZoneId === z.id ? '0 0 0 2px #5821B6' : 'none'};border-radius:4px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;text-align:center;padding:2px">
              <span style="font-size:10.5px;font-weight:600;color:#fff;line-height:1.2">${z.name}</span>
              <span style="font-size:9px;color:rgba(255,255,255,.75);font-family:var(--font-mono)">cap. ${z.capacity != null ? z.capacity : 'N/A'}</span>
            </div>`;
          })}
        </div>`;
      }

      var editBody;
      if (!sel) {
        editBody = h`<div style="text-align:center;padding:30px 10px;color:var(--text-300);font-size:12.5px">Pilih zona untuk edit.</div>`;
      } else {
        var dipetakan = (D.CHANNEL_MAPPINGS || [])
          .filter(function (m) { return m.zoneId === sel.id && m.status === 'mapped'; })
          .map(function (m) { return m.id + ' · ' + m.raw; });
        var warisan = dipetakan.length === 0 && sel.channel ? [sel.channel] : [];
        var daftar = dipetakan.concat(warisan);
        editBody = h`
          ${ui.field({ label: 'Nama Zona', required: true, control: h`<input value="${sel.name}" data-admin-field="edit-zone-name" class="input">` })}
          ${ui.field({ label: 'Tipe', control: h`<select class="select" data-admin-field="edit-zone-type">${Object.keys(D.ZONE_TYPES).map(function (k) { return h`<option value="${k}"${k === sel.type ? ' selected' : ''}>${D.ZONE_TYPES[k]}</option>`; })}</select>` })}
          ${ui.field({ label: 'Kapasitas', hint: 'Kosongkan bila belum diketahui — occupancy rate akan N/A', control: h`<input type="number" value="${sel.capacity != null ? sel.capacity : ''}" data-admin-field="edit-zone-capacity" class="input">` })}
          ${ui.field({
            label: 'Channel kamera', hint: 'Dipetakan di Pemetaan Kamera, bukan diketik di sini.',
            control: h`<div style="display:flex;flex-direction:column;gap:6px">
              ${daftar.length > 0 ? daftar.map(function (c) { return h`<span style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-100)">${c}</span>`; })
                : h`<span style="font-size:11.5px;color:var(--warn)">Belum dipetakan — zona ini belum menerima event kamera, jadi footfall & dwell-nya kosong.</span>`}
              <button type="button" class="btn-sm-outline" style="align-self:flex-start" data-admin-action="goto-mapping">${App.icon('MapPin', 12)} ${daftar.length ? 'Ubah pemetaan' : 'Petakan kamera'}</button>
            </div>`
          })}
          <div style="display:flex;gap:8px;margin-top:4px">
            <button type="button" class="btn-sm" data-admin-action="zone-save-edit">Simpan</button>
            <button type="button" class="btn-sm-destructive" data-admin-action="zone-delete" data-zone-id="${sel.id}">${App.icon('Trash2', 12)} Hapus</button>
          </div>`;
      }

      var spTableBody;
      if (mock === 'loading') spTableBody = ui.tableSkeleton(9, 3);
      else if (servicePoints.length === 0) spTableBody = h`<tbody><tr><td colspan="9">${ui.emptyState({ title: 'Belum ada service point', hint: 'Tambahkan service point setelah zona tersedia.' })}</td></tr></tbody>`;
      else spTableBody = h`<tbody>${servicePoints.map(function (sp) {
        var cfg = store.getConfig(sp.id);
        var status = store.spConfigStatus(cfg);
        var cams = kameraSp(sp.id);
        var camCell = cams.length
          ? h`<span style="font-family:var(--font-mono)">${cams.map(function (c) { return c.raw; }).join(', ')}${cams.length > 1 ? h`<span style="color:var(--text-300)"> · ${SP_AGGREGATION[(cfg && cfg.aggregation) || 'max']}</span>` : ''}</span>`
          : h`<span style="color:var(--warn)">Belum dipetakan</span>`;
        return h`<tr>
          <td style="font-weight:500;color:var(--text-100);font-size:12.5px">${sp.name}</td>
          <td style="font-size:12px">${D.SP_LABEL[sp.category] || sp.category}</td>
          <td style="font-size:12px;color:var(--text-300)">${zoneName(sp.zoneId)}</td>
          <td style="font-size:11.5px">${camCell}</td>
          <td style="${MONO}">${cfg && cfg.queueThreshold > 0 ? '> ' + cfg.queueThreshold + ' org' : h`<span style="color:var(--down)">—</span>`}</td>
          <td style="${MONO}">${store.fmtSla(cfg && cfg.slaSec)}</td>
          <td style="${MONO};color:var(--text-300)">${cfg && cfg.minDurationMin > 0 ? cfg.minDurationMin + ' mnt' : '—'}</td>
          <td>${CFG_STATUS[status]}</td>
          <td style="white-space:nowrap">
            <button type="button" class="btn-sm-ghost" aria-label="Atur ${sp.name}" data-admin-action="sp-edit" data-sp-id="${sp.id}">${App.icon('Pencil', 12)} Atur</button>
            <button type="button" class="btn-sm-ghost" style="color:var(--down)" aria-label="Hapus ${sp.name}" data-admin-action="sp-delete" data-sp-id="${sp.id}">${App.icon('Trash2', 12)}</button>
          </td>
        </tr>`;
      })}</tbody>`;

      var body =
        h`${!isActiveOutlet && o ? h`<div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'warn', body: h`Outlet <b>${o.name}</b> berstatus <b>${o.status === 'setup' ? 'Setup' : 'Locked'}</b> — konfigurasi zona & service point dapat disiapkan sekarang dan akan aktif penuh saat outlet go-live.` })}</div>` : ''}
        <div class="g21" style="margin-bottom:16px;align-items:start">
          ${ui.sectionCard({
            title: 'Denah Zona',
            sub: zones.length + ' zona · ' + (o ? o.name : outlet),
            actions: h`<button type="button" class="btn-sm-outline" data-admin-action="zone-add">${App.icon('Plus', 12)} Tambah Zona</button>`,
            body: floorBody
          })}
          ${ui.sectionCard({
            title: sel ? 'Edit — ' + sel.name : 'Edit Zona',
            sub: sel ? sel.id : undefined,
            body: editBody
          })}
        </div>
        <div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'info', body: 'Kapasitas dipakai menghitung occupancy rate; jika kosong, occupancy rate = N/A.' })}</div>
        ${mock === 'ready' ? h`<div style="margin-bottom:16px">${spDefaultsBody()}</div>` : ''}
        ${mock === 'ready' && belum.length > 0 ? h`<div style="margin-bottom:12px">${ui.inlineNotice({ tone: 'warn', body: h`<b>${belum.length} service point belum lengkap konfigurasinya</b> (${belum.map(function (s) { return s.name; }).join(', ')}). Status, riwayat spike, dan kepatuhan target untuk service point tersebut tampil N/A di Service & Queue sampai batas antrean dan target tunggu diisi.` })}</div>` : ''}
        ${ui.sectionCard({
          title: 'Service Points & Target Layanan',
          sub: servicePoints.length + ' pada outlet ini · ' + (D.SERVICE_POINTS || []).length + ' total jaringan · nilai default diambil dari template kategori',
          pad: false,
          actions: h`<button type="button" class="btn-sm-outline" data-admin-action="sp-add"${zones.length === 0 ? ' disabled' : ''}>${App.icon('Plus', 12)} Tambah Service Point</button>`,
          body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Nama</th><th>Kategori</th><th>Zona</th><th>Kamera</th><th>Batas Antrean</th><th>Target Tunggu</th><th>Durasi Min.</th><th>Konfigurasi</th><th>Aksi</th></tr></thead>${spTableBody}</table></div>`
        })}
        <div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'info', icon: 'Bell', body: h`Halaman ini menentukan <b>berapa yang dianggap normal</b> per service point. Tingkat severity, kanal notifikasi, dan siapa yang dihubungi diatur di ${' '}<button type="button" class="btn-sm-ghost" style="padding:2px 6px;color:var(--accent-300,#A78BFA);text-decoration:underline" data-admin-action="goto-rules">Alert Rules</button>${' '}— rule Queue Overload membaca batas antrean dan durasi minimum dari sini.` })}</div>
        ${ui.inlineNotice({ tone: 'info', body: 'Perubahan zona/service point berlaku efektif pada tanggal berlaku (FR-A08); metric historis tidak berubah tanpa reprocessing eksplisit.' })}`;

      var actions = ui.outletFilter({ outlets: D.OUTLETS || [], value: outlet, allowAll: false });
      el.innerHTML = String(env.pageShell('Zone & Service Point Editor', 'Editor zona pada denah, service point, dan kapasitas', actions, body));
    }

    // ---------- events ----------
    function toggleZone(id) { selZoneId = selZoneId === id ? null : id; render(); }
    function onClick(e) {
      var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-admin-action');
      var zid = b.getAttribute('data-zone-id');
      var spid = b.getAttribute('data-sp-id');
      if (act === 'zone-select') toggleZone(zid);
      else if (act === 'zone-add') openZoneModal();
      else if (act === 'zone-save-edit') env.toast('success', 'Perubahan zona tersimpan');
      else if (act === 'zone-delete') { confirmSt = { kind: 'zone', id: zid }; openConfirm(); }
      else if (act === 'sp-add') openSpModal('add');
      else if (act === 'sp-edit') {
        var sp = servicePoints.filter(function (s) { return s.id === spid; })[0];
        if (sp) openSpModal('edit', sp);
      } else if (act === 'sp-delete') { confirmSt = { kind: 'sp', id: spid }; openConfirm(); }
      else if (act === 'tpl-edit') openTplModal(b.getAttribute('data-cat'));
      else if (act === 'tpl-confirm') { store.confirmTemplates(); env.toast('success', 'Default per kategori dikonfirmasi'); render(); }
      else if (act === 'goto-mapping') env.navigateTo('esthink-mapping');
      else if (act === 'goto-rules') env.navigateTo('esthink-rules');
    }
    function onActivateZoneKey(e) {
      var b = e.target.closest ? e.target.closest('[data-admin-action="zone-select"]') : null;
      if (!b) return;
      var handler = onActivateKey(function () { toggleZone(b.getAttribute('data-zone-id')); });
      handler(e);
    }
    function onChange(e) {
      var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
      if (!t) return;
      var k = t.getAttribute('data-admin-field');
      var sel = selZone();
      if (!sel) return;
      if (k === 'edit-zone-name') sel.name = t.value;
      else if (k === 'edit-zone-type') sel.type = t.value;
      else if (k === 'edit-zone-capacity') sel.capacity = t.value === '' ? null : Number(t.value);
    }
    function onOutletChange(e) {
      var v = e.detail && e.detail.value;
      if (v == null || v === outlet) return;
      outlet = v;
      zones = clone(D.zonesForOutlet(outlet) || []);
      servicePoints = clone(D.servicePointsForOutlet(outlet) || []);
      selZoneId = null;
      render();
    }
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onActivateZoneKey);
    el.addEventListener('change', onChange);
    el.addEventListener('va3:outlet-change', onOutletChange);

    render();

    return function dispose() {
      timers.forEach(clearTimeout);
      el.removeEventListener('click', onClick);
      el.removeEventListener('keydown', onActivateZoneKey);
      el.removeEventListener('change', onChange);
      el.removeEventListener('va3:outlet-change', onOutletChange);
      [zoneHandle, spHandle, confirmHandle, tplHandle].forEach(function (hd) { if (hd) env.closeHandle(hd); });
      zoneHandle = spHandle = confirmHandle = tplHandle = null;
    };
  }
})();
