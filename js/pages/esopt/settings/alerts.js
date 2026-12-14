// Alert Rules (navId: alerts) — port of HEAD:src/screens/AlertRules.jsx (view 'rules')
// to native HTML + Basecoat + plain JS. The Maintenance Window view of the same
// React screen is owned by the Maintenance Schedule page (navId maint-schedule);
// here it appears only as the banner the React screen shows.
// Libs: lib/api.js (AlertRules, Assets, Sites, DeviceAlerts, nextCode),
// lib/alertMetrics.js (ALERT_METRICS, canonMetric, metricDef, COMPARATORS_BY_TYPE,
// comparatorLabel, ASSET_TYPES_IT/FLEET, metricsForTypes, metricAppliesTo).
// Focus trap / Escape / backdrop for the modals are provided by App.ui.modal.
App.page('alerts', async function (el, ctx) {
  'use strict';
  var h = App.h;
  var API = null, AM = null;
  try {
    API = await App.lib('lib/api.js');
    AM = await App.lib('lib/alertMetrics.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var icon = App.icon;
  var tenantId = ctx.tenantId || null;
  var allowed = (ctx.state && ctx.state.allowed) || null;

  var SEVERITIES = ['critical', 'warning', 'info'];
  var sevLabel = function (s) { return String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1); };
  var AMBANG_PERSEN = 20;
  var AMBANG_ALERT = 50;
  var DOMAINS = [
    { key: 'IT', label: 'IT Infrastructure', semua: 'Semua Site' },
    { key: 'FLEET', label: 'Fleet & Vehicle', semua: 'Semua Armada' },
  ];
  var domainOf = function (key) {
    for (var i = 0; i < DOMAINS.length; i++) if (DOMAINS[i].key === key) return DOMAINS[i];
    return DOMAINS[0];
  };
  var metricsOf = function (dom) { return AM.ALERT_METRICS[dom] || []; };
  var domainRule = function (r) {
    return (r && r.domain) || (AM.ALERT_METRICS.FLEET.some(function (m) { return m.key === AM.canonMetric(r && r.metric); }) || (r && r.scope === 'Armada') ? 'FLEET' : 'IT');
  };
  var defaultsFor = function (def) {
    return {
      comparator: (def && def.default && def.default.comparator != null) ? def.default.comparator : ((def && AM.COMPARATORS_BY_TYPE[def.type] && AM.COMPARATORS_BY_TYPE[def.type][0]) || ''),
      threshold: def && def.type === 'status' ? ((def.default && def.default.value != null) ? def.default.value : def.values[0].v) : '',
      duration: def && def.type === 'event' ? '' : '5',
    };
  };
  var SCOPE_SEMUA_LAMA = ['All Sites', 'Semua', 'Armada'];
  var scopeSemua = function (r) { return r.scope === domainOf(domainRule(r)).semua || SCOPE_SEMUA_LAMA.indexOf(r.scope) !== -1; };
  function irisanAturan(a, b) {
    if (domainRule(a) !== domainRule(b) || AM.canonMetric(a.metric) !== AM.canonMetric(b.metric) || a.severity !== b.severity) return null;
    var sa = scopeSemua(a), sb = scopeSemua(b);
    if (!sa && !sb && a.scope !== b.scope) return null;
    var ta = a.asset_types || [], tb = b.asset_types || [];
    var tipe = !ta.length ? tb : !tb.length ? ta : ta.filter(function (t) { return tb.indexOf(t) !== -1; });
    if (ta.length && tb.length && !tipe.length) return null;
    return { scope: sa ? b.scope : a.scope, tipe: tipe };
  }
  var irisanTeks = function (x) { return (x.tipe.length ? x.tipe.join(', ') : 'semua tipe aset') + ' di ' + x.scope; };
  function emptyRule(domain) {
    domain = domain || 'IT';
    var m = metricsOf(domain)[0];
    var o = { name: '', domain: domain, scope: domainOf(domain).semua, asset_types: [], exclude: [], metric: m.key, severity: 'warning', ch_email: true };
    var d = defaultsFor(m);
    o.comparator = d.comparator; o.threshold = d.threshold; o.duration = d.duration;
    return o;
  }
  var satuan = function (d) { return d && d.unit === '%' ? '%' : d && d.unit ? ' ' + d.unit : ''; };
  function kondisiTeks(metric, comparator, threshold) {
    var d = AM.metricDef(metric);
    if (!d) return ((metric || '') + ' ' + (comparator == null ? '' : comparator) + ' ' + (threshold == null ? '' : threshold)).trim();
    if (d.type === 'event') return d.label + ' terjadi';
    if (d.type === 'status') {
      var found = null;
      (d.values || []).forEach(function (v) { if (v.v === threshold) found = v; });
      return d.label + ' ' + AM.comparatorLabel(comparator) + ' ' + (found ? found.l : threshold);
    }
    return d.label + ' ' + comparator + ' ' + threshold + satuan(d);
  }
  var KATA_KOMPARATOR = { '>': 'lebih dari', '>=': 'minimal', '<': 'kurang dari', '<=': 'maksimal', '==': '=', '!=': '≠' };
  var sevColor = { critical: 'var(--down)', warning: 'var(--warn)', info: 'var(--info)' };
  var PER_HALAMAN = 10;
  var SEV_KARTU = [
    { key: 'critical', label: 'Critical', sub: 'Aturan dengan status kritis', cls: 'c-down', color: 'var(--down)' },
    { key: 'warning', label: 'Warning', sub: 'Aturan dengan status peringatan', cls: 'c-warn', color: 'var(--warn)' },
    { key: 'info', label: 'Info', sub: 'Aturan dengan status informasi', cls: 'c-cyan', color: 'var(--info)' },
  ];
  var ALERT_TERBUKA = ['firing', 'ack'];
  var FILTER_STYLE = 'background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:6px 10px;font-size:12px;color:var(--text-100);outline:none;cursor:pointer;width:auto';
  var ruleFromDB = function (r) {
    var o = Object.assign({}, r);
    o._uuid = r.id;
    o.id = r.code;
    o.duration = r.duration_min;
    o.threshold = r.threshold_value != null ? r.threshold_value : (r.threshold == null || r.threshold === '' ? '' : Number(r.threshold));
    return o;
  };
  var sevBadge = function (s) {
    if (s === 'critical') return h`<span class="badge badge-critical">Critical</span>`;
    if (s === 'warning') return h`<span class="badge badge-warn">Warning</span>`;
    if (s === 'info') return h`<span class="badge badge-info">Info</span>`;
    return h`<span class="badge">${s || ''}</span>`;
  };

  var domainBoleh = DOMAINS.filter(function (d) { return !allowed || allowed.has(d.key === 'FLEET' ? 'fleet' : 'it'); });

  var st = {
    rules: null, alerts: [], assets: [], siteOpts: [],
    cari: '', cariAktif: '', fDomain: 'all', fStatus: 'all', fSev: 'all', halaman: 1,
    err: null, busy: false, disposed: false,
    form: null, editId: null, ruleErr: null, konfirmasiLuas: false,
    hapus: null, tutupAlert: false, alasanTutup: '',
  };
  var debounceTimer = null;
  var toastTimer = null;
  var toastState = null;
  var modalHandle = null;
  var hapusHandle = null;

  function alertTerbukaDari(r) {
    return (st.alerts || []).filter(function (a) { return a.rule_code === r.id && ALERT_TERBUKA.indexOf(a.status) !== -1; });
  }
  function tutupMassal(r, alasan) {
    var daftar = alertTerbukaDari(r);
    return Promise.all(daftar.map(function (a) {
      return API.DeviceAlerts.update(a.id, { status: 'resolved', resolved_at: new Date().toISOString(), close_reason: alasan });
    })).then(function () { return daftar.length; });
  }
  function clearToast() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    var t = el.querySelector('[data-alert-toast]');
    if (t && t.parentNode) t.parentNode.removeChild(t);
    toastState = null;
  }
  function tampilkanToast(t) {
    toastState = Object.assign({}, t, { id: Date.now() });
    renderToast();
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { clearToast(); }, t.aksi ? 8000 : 4000);
  }
  function renderToast() {
    var old = el.querySelector('[data-alert-toast]');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    if (!toastState) return;
    var wrap = document.createElement('div');
    wrap.setAttribute('data-alert-toast', '');
    wrap.setAttribute('role', 'status');
    wrap.setAttribute('aria-live', 'polite');
    wrap.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:100;display:flex;align-items:center;gap:10px;max-width:440px;background:var(--bg-elevated);border:1px solid ' + (toastState.jenis === 'gagal' ? 'var(--down)' : 'var(--border-base)') + ';border-radius:8px;padding:10px 12px;box-shadow:0 12px 32px rgba(0,0,0,.25);font-size:12px;color:var(--text-100)';
    wrap.innerHTML = String(h`<span style="flex:1;line-height:1.45">${toastState.teks}</span>${toastState.aksi ? h`<button type="button" class="btn-sm-outline" data-rule-toast-action>${toastState.aksi.label}</button>` : ''}<button type="button" class="btn-sm-icon-ghost" aria-label="Tutup notifikasi" data-rule-toast-close>${icon('X', 11)}</button>`);
    el.appendChild(wrap);
  }

  function beririsanMap() {
    var out = {};
    var list = st.rules || [];
    list.forEach(function (a) {
      out[a._uuid] = list.filter(function (b) { return b._uuid !== a._uuid; })
        .map(function (b) { return { id: b.id, x: irisanAturan(a, b) }; })
        .filter(function (o) { return o.x; });
    });
    return out;
  }

  function load() {
    if (!tenantId || st.disposed) return;
    API.AlertRules.list(tenantId)
      .then(function (d) { if (!st.disposed) { st.rules = (d || []).map(ruleFromDB); render(); } })
      .catch(function (e) { if (!st.disposed) { st.err = e && e.message ? e.message : String(e); render(); } });
    API.DeviceAlerts.list(tenantId)
      .then(function (d) { if (!st.disposed) { st.alerts = d || []; render(); } })
      .catch(function () {});
  }
  function loadMasters() {
    if (!tenantId) return;
    API.Sites.list(tenantId)
      .then(function (rows) {
        if (st.disposed) return;
        st.siteOpts = (rows || []).filter(function (x) { return x.active !== false; }).map(function (x) { return x.name; });
        if (modalHandle) refreshModal();
      }).catch(function () {});
    API.Assets.list(tenantId)
      .then(function (r) {
        if (st.disposed) return;
        st.assets = r || [];
        if (modalHandle) refreshModal();
      }).catch(function () {});
  }

  function filteredRules() {
    var q = st.cariAktif.trim().toLowerCase();
    return (st.rules || [])
      .filter(function (r) { return !q || String(r.name || '').toLowerCase().indexOf(q) !== -1 || String(r.id || '').toLowerCase().indexOf(q) !== -1; })
      .filter(function (r) { return st.fDomain === 'all' || domainRule(r) === st.fDomain; })
      .filter(function (r) { return st.fStatus === 'all' || (st.fStatus === 'on' ? r.enabled : !r.enabled); })
      .filter(function (r) { return st.fSev === 'all' || r.severity === st.fSev; })
      .sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
  }
  function resetFilter() {
    st.cari = ''; st.cariAktif = ''; st.fDomain = 'all'; st.fStatus = 'all'; st.fSev = 'all'; st.halaman = 1;
    render();
  }

  function render() {
    if (st.disposed) return;
    var semua = st.rules || [];
    var kartu = SEV_KARTU.map(function (k) {
      return Object.assign({}, k, {
        aktif: semua.filter(function (r) { return r.severity === k.key && r.enabled; }).length,
        nonaktif: semua.filter(function (r) { return r.severity === k.key && !r.enabled; }).length,
      });
    });
    var tersaring = filteredRules();
    var jmlHalaman = Math.max(1, Math.ceil(tersaring.length / PER_HALAMAN));
    if (st.halaman > jmlHalaman) st.halaman = jmlHalaman;
    var tampil = tersaring.slice((st.halaman - 1) * PER_HALAMAN, st.halaman * PER_HALAMAN);
    var filterAktif = !!(st.cari || st.fDomain !== 'all' || st.fStatus !== 'all' || st.fSev !== 'all');
    var beririsan = beririsanMap();

    var rows = [];
    if (st.rules === null) {
      rows.push(h`<tr><td colspan="10" style="text-align:center;color:var(--text-300)">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>`);
    } else if (st.rules.length === 0) {
      rows.push(h`<tr><td colspan="10" style="text-align:center;color:var(--text-300)">Belum ada aturan alert. Klik <b>Buat Aturan Baru</b> untuk mulai.</td></tr>`);
    } else if (tersaring.length === 0) {
      rows.push(h`<tr><td colspan="10" style="text-align:center;color:var(--text-300)">Tidak ada aturan yang cocok dengan filter. <button type="button" class="btn-sm-ghost" data-action="reset-filter">Reset</button></td></tr>`);
    } else {
      tampil.forEach(function (r, i) {
        var list = beririsan[r._uuid] || [];
        var irisanTitle = list.map(function (o) { return o.id + ': ' + irisanTeks(o.x); }).join('\n');
        var tampilTipe = (r.asset_types || []).length > 0 || (r.exclude || []).length > 0;
        rows.push(h`<tr>
          <td><span class="mono" style="color:var(--text-300);font-size:11px">${(st.halaman - 1) * PER_HALAMAN + i + 1}</span></td>
          <td>
            <div style="color:var(--text-100);font-weight:500">${r.name}</div>
            <div style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${r.id}</div>
            ${list.length > 0 ? h`<div style="font-size:10.5px;color:var(--warn);margin-top:3px;max-width:240px;line-height:1.45" title="${irisanTitle}">Beririsan dengan ${list.map(function (o) { return o.id; }).join(', ')} — rapikan supaya threshold-nya jelas</div>` : ''}
          </td>
          <td><span class="tag">${domainOf(domainRule(r)).label}</span></td>
          <td>
            <span class="tag">${r.scope}</span>
            ${tampilTipe ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:3px">${(r.asset_types || []).join(', ')}${(r.asset_types || []).length > 0 && (r.exclude || []).length > 0 ? ' · ' : ''}${(r.exclude || []).length > 0 ? (r.exclude.length + ' aset dikecualikan') : ''}</div>` : ''}
          </td>
          <td><span style="font-size:12px;color:var(--text-100)">${kondisiTeks(r.metric, r.comparator, r.threshold)}</span></td>
          <td><span class="mono" style="color:var(--text-300)">${r.duration ? String(r.duration) + 'm' : '—'}</span></td>
          <td>${sevBadge(r.severity)}</td>
          <td>
            <div style="display:flex;gap:4px;flex-wrap:wrap">
              ${(r.channels || []).length === 0 ? h`<span style="color:var(--text-300)">—</span>` : ''}
              ${(r.channels || []).map(function (c) { return h`<span class="tag" style="font-size:9.5px;text-transform:capitalize">${c}</span>`; })}
            </div>
          </td>
          <td style="white-space:nowrap">
            <input type="checkbox" aria-label="Aktifkan aturan ${r.id || ''}" data-rule-toggle="${r._uuid}" ${r.enabled ? h`checked` : ''} role="switch" class="input" style="vertical-align:middle" />
            <span style="font-size:11px;margin-left:6px;color:${r.enabled ? 'var(--up)' : 'var(--text-300)'};vertical-align:middle">${r.enabled ? 'Aktif' : 'Nonaktif'}</span>
          </td>
          <td>
            <div style="display:flex;gap:4px">
              <button type="button" class="btn-sm-icon-ghost" aria-label="Edit" data-action="edit-rule" data-uuid="${r._uuid}" ${st.busy ? h`disabled` : ''}>${icon('Edit2', 12)}</button>
              <button type="button" class="btn-sm-icon-ghost" aria-label="Hapus" style="color:var(--down)" data-action="delete-rule" data-uuid="${r._uuid}" ${st.busy ? h`disabled` : ''}>${icon('Trash2', 12)}</button>
            </div>
          </td>
        </tr>`);
      });
    }

    var pages = [];
    for (var n = 1; n <= jmlHalaman; n++) pages.push(n);

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Alert Rules</h1>
          <div class="page-sub">${semua.filter(function (r) { return r.enabled; }).length} aturan aktif dari ${semua.length} total</div>
        </div>
        <button type="button" class="btn-sm-primary" data-action="create-rule">${icon('Plus', 14)} Buat Aturan Baru</button>
      </div>

      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:14px">
        ${kartu.map(function (k) {
          return h`<div class="kpi ${k.cls}" role="button" tabindex="0" aria-pressed="${st.fSev === k.key ? 'true' : 'false'}" data-action="sev-card" data-sev="${k.key}" style="cursor:pointer;outline:${st.fSev === k.key ? '2px solid ' + k.color : 'none'};outline-offset:-2px">
            <div class="kpi-label">${k.label}</div>
            <div class="kpi-value" style="color:${k.color}">${k.aktif}</div>
            <div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${k.sub}${k.nonaktif ? ' · ' + k.nonaktif + ' nonaktif' : ''}</div>
          </div>`;
        })}
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="sect-lbl" style="margin-right:6px">Aturan Alert</span>
          <div style="position:relative">
            <span style="position:absolute;left:9px;top:8px;color:var(--text-300);display:inline-flex">${icon('Search', 13)}</span>
            <input class="input" aria-label="Cari nama aturan" placeholder="Cari nama aturan…" data-rule-search value="${st.cari}" style="${FILTER_STYLE};cursor:text;width:220px;padding-left:28px" />
          </div>
          <select class="select w-full" aria-label="Saring domain" data-rule-fdomain style="${FILTER_STYLE}">
            <option value="all" ${st.fDomain === 'all' ? h`selected` : ''}>Semua domain</option>
            ${domainBoleh.map(function (d) { return h`<option value="${d.key}" ${st.fDomain === d.key ? h`selected` : ''}>${d.label}</option>`; })}
          </select>
          <select class="select w-full" aria-label="Saring status" data-rule-fstatus style="${FILTER_STYLE}">
            <option value="all" ${st.fStatus === 'all' ? h`selected` : ''}>Semua status</option>
            <option value="on" ${st.fStatus === 'on' ? h`selected` : ''}>Aktif</option>
            <option value="off" ${st.fStatus === 'off' ? h`selected` : ''}>Nonaktif</option>
          </select>
          <select class="select w-full" aria-label="Saring severity" data-rule-fsev style="${FILTER_STYLE}">
            <option value="all" ${st.fSev === 'all' ? h`selected` : ''}>Semua severity</option>
            ${SEV_KARTU.map(function (k) { return h`<option value="${k.key}" ${st.fSev === k.key ? h`selected` : ''}>${k.label}</option>`; })}
          </select>
          ${filterAktif ? h`<button type="button" class="btn-sm-ghost" style="font-size:11px" data-action="reset-filter">${icon('RotateCcw', 11)} Reset</button>` : ''}
          <span style="margin-left:auto;font-size:11px;color:var(--text-300)">${tersaring.length} dari ${semua.length} aturan</span>
        </div>
        <div style="overflow-x:auto">
          <div class="table-container"><table class="table dtable">
            <thead>
              <tr>
                <th style="width:36px">#</th>
                <th>Nama Aturan</th><th>Domain</th><th>Scope</th><th>Kondisi</th>
                <th>Durasi</th><th>Severity</th><th>Channel</th><th>Status</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table></div>
        </div>
        ${jmlHalaman > 1 ? h`<div style="display:flex;justify-content:center;align-items:center;gap:6px;padding:10px 0;border-top:1px solid var(--border-dim)">
          <button type="button" class="btn-sm-ghost" data-action="page-prev" ${st.halaman === 1 ? h`disabled` : ''}>PREV</button>
          ${pages.map(function (pn) { return h`<button type="button" class="${pn === st.halaman ? 'btn-sm-primary' : 'btn-sm-ghost'}" data-action="page-num" data-page="${pn}">${pn}</button>`; })}
          <button type="button" class="btn-sm-ghost" data-action="page-next" ${st.halaman === jmlHalaman ? h`disabled` : ''}>NEXT</button>
        </div>` : ''}
      </div>

      <div class="card p-[15px] gap-0" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <span style="color:var(--cyan);flex-shrink:0;display:inline-flex">${icon('Calendar', 14)}</span>
        <span style="font-size:12px;color:var(--text-200);flex:1 1 360px">
          Maintenance Window sekarang ada di halaman <b>Maintenance Schedule</b>, bersama jadwal preventive maintenance IT, Fleet, dan Building. Perilakunya tidak berubah: selama window berlangsung, notifikasi alert asetnya dibungkam dan downtime-nya tidak dihitung.
        </span>
        <button type="button" class="btn-sm-outline" data-action="open-maint">Buka Maintenance Schedule</button>
      </div>
    </div>`);
    if (toastState) renderToast();
  }

  async function toggleRule(rule) {
    if (st.disposed || !rule) return;
    var nyala = !rule.enabled;
    st.rules = (st.rules || []).map(function (x) { return x._uuid === rule._uuid ? Object.assign({}, x, { enabled: nyala }) : x; });
    render();
    try {
      await API.AlertRules.update(rule._uuid, { enabled: nyala });
      if (st.disposed) return;
      var terbuka = nyala ? 0 : alertTerbukaDari(rule).length;
      tampilkanToast({
        teks: 'Aturan ' + (rule.name || rule.id) + (nyala ? ' diaktifkan.' : ' dinonaktifkan.'),
        aksi: terbuka ? {
          label: 'Tutup ' + terbuka + ' alert terbuka',
          jalan: async function () {
            try {
              var n = await tutupMassal(rule, 'Aturan ' + rule.id + ' dinonaktifkan');
              load();
              tampilkanToast({ teks: n + ' alert dari ' + rule.id + ' ditutup.' });
            } catch (e) {
              tampilkanToast({ jenis: 'gagal', teks: 'Gagal menutup alert: ' + (e && e.message ? e.message : String(e)) });
            }
          },
        } : null,
      });
    } catch (e) {
      if (st.disposed) return;
      st.rules = (st.rules || []).map(function (x) { return x._uuid === rule._uuid ? Object.assign({}, x, { enabled: rule.enabled }) : x; });
      render();
      tampilkanToast({ jenis: 'gagal', teks: 'Gagal menyimpan status ' + (rule.name || rule.id) + ': ' + (e && e.message ? e.message : String(e)) });
    }
  }

  function findRule(uuid) {
    return (st.rules || []).filter(function (r) { return String(r._uuid) === String(uuid); })[0] || null;
  }

  // ---------- Create / Edit modal ----------
  function impactOf(form) {
    var def = AM.metricDef(form.metric);
    var tipe = (def && def.type) || 'num';
    var dom = domainOf(form.domain);
    var semuaSite = form.scope === dom.semua;
    var sasaran = form.domain !== 'IT' ? [] : (st.assets || []).filter(function (a) {
      return (semuaSite || a.site === form.scope)
        && (!form.asset_types.length || form.asset_types.indexOf(a.type) !== -1)
        && form.exclude.indexOf(a.code) === -1;
    });
    var didukung = sasaran.filter(function (a) { return AM.metricAppliesTo(def, a.type); });
    var takDidukung = sasaran.length - didukung.length;
    var bisaPerkirakan = form.metric === 'cpu_utilization' && tipe === 'num' && String(form.threshold).trim() !== '';
    var memicu = null;
    if (bisaPerkirakan) {
      var t = Number(form.threshold);
      memicu = didukung.filter(function (a) {
        var v = Number(a.util);
        if (!Number.isFinite(v)) return false;
        return form.comparator === '>' ? v > t : form.comparator === '>=' ? v >= t : form.comparator === '<' ? v < t : form.comparator === '<=' ? v <= t : false;
      }).length;
    }
    var persenMemicu = memicu != null && didukung.length ? Math.round((memicu / didukung.length) * 100) : null;
    var terlaluLuas = memicu != null && (memicu > AMBANG_ALERT || (persenMemicu != null && persenMemicu > AMBANG_PERSEN));
    return { def: def, tipe: tipe, dom: dom, sasaran: sasaran, didukung: didukung, takDidukung: takDidukung, memicu: memicu, persenMemicu: persenMemicu, terlaluLuas: terlaluLuas };
  }

  function ruleModalBody() {
    var form = st.form;
    var imp = impactOf(form);
    var def = imp.def, tipe = imp.tipe, dom = imp.dom;
    var metrikList = AM.metricsForTypes(form.domain, form.asset_types);
    var scopeList = [];
    [dom.semua].concat(st.siteOpts || [], [form.scope]).forEach(function (x) {
      if (x && scopeList.indexOf(x) === -1) scopeList.push(x);
    });
    var tipeOpts = form.domain === 'FLEET' ? AM.ASSET_TYPES_FLEET : AM.ASSET_TYPES_IT;
    var lengkap = !!(String(form.name || '').trim() && (tipe !== 'num' || String(form.threshold).trim() !== '') && (tipe === 'event' || String(form.duration).trim() !== ''));
    var nilaiTeks;
    if (tipe === 'status') {
      var found = null;
      ((def && def.values) || []).forEach(function (v) { if (v.v === form.threshold) found = v; });
      nilaiTeks = found ? found.l : form.threshold;
    } else {
      nilaiTeks = String(form.threshold) + satuan(def);
    }
    var editRule = st.editId ? findRule(st.editId) : null;

    var unsupported = (form.asset_types || []).filter(function (t) { return !AM.metricAppliesTo(def, t); });

    return h`<div>
      <div class="form-group">
        <label class="form-label">Nama Aturan</label>
        <input class="input" aria-label="Nama Aturan" data-rule-field="name" value="${form.name || ''}" placeholder="Ex. CPU Kritis Router Core" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Domain</label>
          <select class="select w-full" aria-label="Domain" data-rule-field="domain" ${st.editId ? h`disabled` : ''}>
            ${domainBoleh.map(function (d) { return h`<option value="${d.key}" ${form.domain === d.key ? h`selected` : ''}>${d.label}</option>`; })}
          </select>
          ${st.editId ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:4px">Untuk domain lain, buat aturan baru.</div>` : ''}
        </div>
        <div class="form-group">
          <label class="form-label">Scope</label>
          <select class="select w-full" aria-label="Scope" data-rule-field="scope">
            ${scopeList.map(function (x) { return h`<option value="${x}" ${form.scope === x ? h`selected` : ''}>${x}</option>`; })}
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">Tipe Aset <span style="color:var(--text-300);font-weight:400">— kosong berarti semua tipe</span></label>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${tipeOpts.map(function (t) {
            var dipilih = (form.asset_types || []).indexOf(t) !== -1;
            var cocok = AM.metricAppliesTo(def, t);
            var title = cocok ? '' : ((def && def.label) || form.metric) + ' tidak tersedia untuk ' + t;
            return h`<button type="button" data-rule-asset-type="${t}" title="${title}" style="font-size:11px;padding:3px 10px;border-radius:12px;cursor:pointer;background:${dipilih ? 'var(--cyan-dim)' : 'var(--bg-overlay)'};border:1px solid ${dipilih ? 'var(--cyan)' : 'var(--border-base)'};color:${dipilih ? 'var(--cyan)' : cocok ? 'var(--text-200)' : 'var(--text-300)'};opacity:${cocok ? 1 : 0.55};font-family:var(--font-body)">${t}${!cocok ? ' ✕' : ''}</button>`;
          })}
        </div>
        ${unsupported.length > 0 ? h`<div style="font-size:10.5px;color:var(--warn);margin-top:5px;line-height:1.5">${(def && def.label) || form.metric} tidak tersedia untuk ${unsupported.join(', ')} — aset bertipe itu akan dilewati engine, bukan menghasilkan alert.</div>` : ''}
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Metrik</label>
          <select class="select w-full" aria-label="Metrik" data-rule-field="metric">
            ${metrikList.map(function (m) { return h`<option value="${m.key}" ${form.metric === m.key ? h`selected` : ''}>${m.label}${m.src !== 'raw' ? ' (dihitung)' : ''}</option>`; })}
            ${!def ? h`<option value="${form.metric}" selected>${form.metric} (tidak ada di katalog metrik)</option>` : ''}
          </select>
          ${def ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:4px;line-height:1.5">
            <span class="mono">${def.key}</span>${def.src === 'formula' ? ' · calculated metric' : ''}${def.src === 'turunan' ? h` · dari <span class="mono">${(def.from || []).join(', ')}</span>` : ''}${def.note ? ' · ' + def.note : ''}
          </div>` : ''}
        </div>
        <div class="form-group">
          <label class="form-label">Severity</label>
          <select class="select w-full" aria-label="Severity" data-rule-field="severity">
            ${SEVERITIES.map(function (x) { return h`<option value="${x}" ${form.severity === x ? h`selected` : ''}>${sevLabel(x)}</option>`; })}
          </select>
        </div>
      </div>

      ${tipe !== 'event' ? h`<div class="form-row">
        <div class="form-group">
          <label class="form-label">Komparator</label>
          <select class="select w-full" aria-label="Komparator" data-rule-field="comparator">
            ${(AM.COMPARATORS_BY_TYPE[tipe] || []).map(function (c) { return h`<option value="${c}" ${String(form.comparator) === c ? h`selected` : ''}>${AM.comparatorLabel(c)}</option>`; })}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">${tipe === 'status' ? 'Nilai' : 'Threshold' + (def && def.unit ? ' (' + def.unit + ')' : '')}</label>
          ${tipe === 'status'
            ? h`<select class="select w-full" aria-label="Nilai" data-rule-field="threshold">${((def && def.values) || []).map(function (v) { return h`<option value="${v.v}" ${String(form.threshold) === String(v.v) ? h`selected` : ''}>${v.l}</option>`; })}</select>`
            : h`<input class="input" aria-label="Threshold" inputmode="decimal" data-rule-field="threshold" value="${form.threshold == null ? '' : form.threshold}" placeholder="Ex. 90" />`}
        </div>
      </div>` : ''}

      ${tipe !== 'event' ? h`<div class="form-group">
        <label class="form-label">Durasi ("for" clause) — menit</label>
        <input class="input" aria-label="Durasi (menit)" inputmode="numeric" data-rule-field="duration" value="${form.duration == null ? '' : form.duration}" placeholder="Ex. 5" />
      </div>` : ''}
      ${tipe === 'event' ? h`<div style="font-size:11px;color:var(--text-300);margin-bottom:12px;line-height:1.5">Metrik ini berupa kejadian — alert langsung dibuat begitu terjadi, tanpa threshold dan durasi.</div>` : ''}

      <div class="form-group">
        <label class="form-label">Channel Notifikasi</label>
        <div style="display:flex;gap:16px;margin-top:6px">
          <label style="display:flex;align-items:center;gap:7px;cursor:pointer;font-size:13px;color:var(--text-200)">
            <input type="checkbox" data-rule-field="ch_email" ${form.ch_email ? h`checked` : ''} role="switch" class="input" /> Email
          </label>
        </div>
      </div>

      <div style="padding:10px 12px;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:5px;font-size:12px;color:var(--text-200);line-height:1.6">
        <div style="color:var(--text-300);font-size:10px;margin-bottom:4px;text-transform:uppercase;letter-spacing:.08em">Preview Aturan</div>
        ${!lengkap ? h`<span style="color:var(--text-300)">Lengkapi semua field terlebih dahulu</span>` : h`<span>
          Kirim alert <b style="color:${sevColor[form.severity] || 'var(--text-100)'}">${sevLabel(form.severity)}</b>${form.ch_email ? h` lewat <b>Email</b>` : ' di Alert Center'} kalau <b>${(def && def.label) || form.metric}</b> ${tipe === 'event' ? h`<b>terjadi</b> di <b>${form.scope}</b>` : h`di <b>${form.scope}</b> <b>${(KATA_KOMPARATOR[form.comparator] != null ? KATA_KOMPARATOR[form.comparator] : form.comparator) + ' ' + nilaiTeks}</b> selama <b>${form.duration} menit</b>`}.
        </span>`}
      </div>

      ${form.domain === 'IT' ? h`<div style="margin-top:12px;padding:10px 12px;border-radius:5px;font-size:11.5px;line-height:1.65;background:${imp.terlaluLuas ? 'var(--warn-dim)' : 'var(--bg-overlay)'};border:1px solid ${imp.terlaluLuas ? 'rgba(245,158,11,.45)' : 'var(--border-base)'}">
        <div style="color:var(--text-300);font-size:10px;margin-bottom:4px;text-transform:uppercase;letter-spacing:.08em">Dampak Aturan</div>
        Menyasar <b>${imp.sasaran.length} aset</b>${form.exclude.length ? h` (setelah ${form.exclude.length} pengecualian)` : ''}.
        ${imp.takDidukung > 0 ? h` <b style="color:var(--warn)">${imp.takDidukung}</b> tidak mendukung metrik ini dan akan dilewati.` : ''}
        ${imp.memicu != null ? h` Dari ${imp.didukung.length} sisanya, <b style="color:${imp.terlaluLuas ? 'var(--down)' : 'var(--text-100)'}">${imp.memicu} memicu alert sekarang</b>${imp.persenMemicu != null ? ' (' + imp.persenMemicu + '%)' : ''}.` : ' Perkiraan jumlah pemicu belum tersedia untuk metrik ini di prototype.'}
        ${imp.terlaluLuas ? h`<div style="margin-top:6px;color:var(--warn)">Melewati ambang kewajaran (${AMBANG_PERSEN}% aset atau ${AMBANG_ALERT} alert). Periksa lagi threshold dan scope-nya sebelum menyimpan.</div>` : ''}
        ${imp.sasaran.length === 0 ? h`<div style="margin-top:6px;color:var(--warn)">Tidak ada aset yang disasar — aturan ini tidak akan pernah berbunyi.</div>` : ''}
      </div>` : ''}

      ${form.domain === 'IT' && imp.sasaran.length + form.exclude.length > 0 ? h`<div class="form-group" style="margin-top:12px">
        <label class="form-label" for="pengecualian-alert-rules">Pengecualian Aset <span style="color:var(--text-300);font-weight:400">— opsional</span></label>
        <select class="select w-full" id="pengecualian-alert-rules" data-rule-exclude value="">
          <option value="">— tambah aset yang dikecualikan —</option>
          ${imp.sasaran.map(function (a) { return h`<option value="${a.code}">${a.code} · ${a.name} (${a.type})</option>`; })}
        </select>
        ${(form.exclude || []).length > 0 ? h`<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:7px">
          ${(form.exclude || []).map(function (code) {
            var a = (st.assets || []).filter(function (x) { return x.code === code; })[0];
            return h`<span style="display:inline-flex;align-items:center;gap:6px;font-size:10.5px;padding:3px 9px;border-radius:12px;background:var(--bg-overlay);border:1px solid var(--border-base);color:var(--text-200);font-family:var(--font-mono)">${a ? a.name : code}<button type="button" data-rule-exclude-remove="${code}" aria-label="Batalkan pengecualian ${code}" style="background:none;border:none;padding:0;cursor:pointer;display:flex;color:var(--text-300)">${icon('X', 10)}</button></span>`;
          })}
        </div>` : ''}
      </div>` : ''}
    </div>`;
  }

  function ruleModalFooter() {
    var imp = impactOf(st.form);
    var primary;
    if (imp.terlaluLuas && !st.konfirmasiLuas) {
      primary = h`<button type="button" class="btn" data-rule-modal-action="confirm-wide" ${st.busy ? h`disabled` : ''} style="background:var(--warn);border-color:var(--warn)">${icon('Bell', 13)} Tetap simpan — ${imp.memicu} alert akan terbit</button>`;
    } else {
      primary = h`<button type="button" class="btn" data-rule-modal-action="save" ${st.busy ? h`disabled` : ''}>${icon('Bell', 13)} ${imp.terlaluLuas ? 'Saya mengerti, simpan' : st.editId ? 'Simpan' : 'Simpan Aturan'}</button>`;
    }
    return h`<button type="button" class="btn-outline" data-rule-modal-action="cancel">Batal</button>${primary}`;
  }

  function ruleModalTitle() {
    var editRule = st.editId ? findRule(st.editId) : null;
    return editRule ? String(editRule.id || '') : '';
  }

  function refreshModal() {
    if (!modalHandle || !st.form) return;
    var active = document.activeElement;
    var key = active && active.getAttribute ? (active.getAttribute('data-rule-field') || active.getAttribute('data-rule-asset-type') || active.getAttribute('data-rule-exclude') || '') : '';
    var assetType = active && active.getAttribute ? active.getAttribute('data-rule-asset-type') : null;
    modalHandle.setBody(ruleModalBody());
    modalHandle.setFooter(ruleModalFooter());
    if (key && modalHandle.el) {
      var sel = assetType ? '[data-rule-asset-type="' + assetType + '"]' : '[data-rule-field="' + key + '"]';
      var next = modalHandle.el.querySelector(sel);
      if (next && next.focus) {
        try {
          next.focus();
          if (next.setSelectionRange && typeof next.value === 'string') next.setSelectionRange(next.value.length, next.value.length);
        } catch (e) {}
        return;
      }
    }
    st._modalErrorShown = false;
    if (st.ruleErr) {
      var errHost = modalHandle.el.querySelector('[data-rule-modal-error]');
      if (!errHost) {
        errHost = document.createElement('div');
        errHost.setAttribute('data-rule-modal-error', '');
        errHost.setAttribute('role', 'alert');
        errHost.style.cssText = 'padding:0 22px 6px;font-size:11.5px;color:var(--down);line-height:1.5';
        var bd = modalHandle.el.querySelector('[data-va3-body]');
        if (bd && bd.parentNode) bd.parentNode.insertBefore(errHost, bd.nextSibling);
      }
      errHost.textContent = st.ruleErr;
    }
  }
  function setRuleForm(patch) {
    st.form = Object.assign({}, st.form, patch);
    st.ruleErr = null;
    st.konfirmasiLuas = false;
    refreshModal();
  }

  function closeRuleModal() {
    if (modalHandle) { var m = modalHandle; modalHandle = null; try { m.close(); } catch (e) {} }
  }
  // overlay onClose fires synchronously inside m.close() and would null
  // st.form/st.editId, wiping the freshly opened form. The flag detaches it.
  var reopeningModal = false;
  function openRuleModal() {
    var sub = st.editId ? '' : 'Tambahkan aturan peringatan baru untuk ditampilkan di sisi pengguna.';
    var codeLine = ruleModalTitle();
    var body = h`<div>${codeLine ? h`<div class="mono" style="font-size:10.5px;color:var(--text-300);margin-bottom:2px">${codeLine}</div>` : ''}${ruleModalBody()}${st.ruleErr ? h`<div role="alert" style="font-size:11.5px;color:var(--down);line-height:1.5;margin-top:10px">${st.ruleErr}</div>` : ''}</div>`;
    modalHandle = App.ui.modal.open({
      title: st.editId ? (st.form.name || 'Edit Aturan Alert') : 'Buat Aturan Alert Baru',
      sub: sub,
      width: 640,
      body: body,
      footer: ruleModalFooter(),
      onClose: function () { modalHandle = null; if (!reopeningModal && !st.disposed) { st.editId = null; st.form = null; } },
    });
    if (modalHandle.el) {
      modalHandle.el.addEventListener('click', onModalClick);
      modalHandle.el.addEventListener('input', onModalInput);
      modalHandle.el.addEventListener('change', onModalChange);
    }
  }
  function openCreate() {
    st.editId = null;
    st.form = emptyRule();
    st.ruleErr = null;
    st.konfirmasiLuas = false;
    reopeningModal = true;
    closeRuleModal();
    reopeningModal = false;
    openRuleModal();
  }
  function openEdit(r) {
    st.editId = r._uuid;
    var ch = (r.channels || []).indexOf('email') !== -1;
    st.form = {
      name: r.name, domain: domainRule(r), scope: r.scope,
      asset_types: r.asset_types || [], exclude: r.exclude || [],
      metric: AM.canonMetric(r.metric),
      comparator: r.comparator != null ? r.comparator : '',
      threshold: r.threshold === '' || r.threshold == null ? '' : String(r.threshold),
      duration: r.duration == null ? '' : String(r.duration),
      severity: r.severity, ch_email: ch,
    };
    st.ruleErr = null;
    st.konfirmasiLuas = false;
    reopeningModal = true;
    closeRuleModal();
    reopeningModal = false;
    openRuleModal();
  }

  async function submitRule() {
    if (st.busy || !st.form) return;
    var form = st.form;
    var def = AM.metricDef(form.metric);
    var nama = String(form.name || '').trim();
    function gagal(m) { st.ruleErr = m; refreshModal(); return true; }
    if (!nama && gagal('Nama aturan wajib diisi.')) return;
    if (nama.length < 3 && gagal('Nama aturan minimal 3 karakter.')) return;
    if (def && def.type === 'num') {
      var t = Number(form.threshold);
      if (String(form.threshold).trim() === '' && gagal('Threshold wajib diisi.')) return;
      if (!Number.isFinite(t) && gagal('Threshold harus berupa angka.')) return;
      if (def.pct && (t < 0 || t > 100) && gagal('Untuk metrik persen, isi angka 0 sampai 100.')) return;
    }
    if (!def || def.type !== 'event') {
      var d = Number(form.duration);
      if ((!Number.isInteger(d) || d < 1 || d > 1440) && gagal('Durasi diisi angka 1 sampai 1440 menit.')) return;
    }
    var kandidat = Object.assign({}, form);
    var dup = (st.rules || []).filter(function (r) { return r._uuid !== st.editId; })
      .map(function (r) { return { r: r, x: irisanAturan(r, kandidat) }; })
      .filter(function (o) { return o.x; })[0];
    if (dup) {
      gagal('Severity ' + sevLabel(form.severity) + ' untuk ' + ((def && def.label) || form.metric) + ' sudah dipakai aturan "' + (dup.r.name || '(tanpa nama)') + '" (' + dup.r.id + ') yang juga menjangkau ' + irisanTeks(dup.x) + '. Pilih severity lain, persempit scope/tipe aset, atau edit aturan tersebut.');
      return;
    }
    st.ruleErr = null;
    st.busy = true;
    refreshModal();
    try {
      var channels = [];
      if (form.ch_email) channels.push('email');
      var tipe = (def && def.type) || 'num';
      var payload = {
        name: nama,
        domain: form.domain,
        scope: form.scope,
        asset_types: form.asset_types,
        exclude: form.exclude,
        metric: form.metric,
        comparator: tipe === 'event' ? null : form.comparator,
        threshold: tipe === 'num' ? Number(form.threshold) : null,
        threshold_value: tipe === 'status' ? form.threshold : null,
        duration_min: tipe === 'event' ? null : Number(form.duration),
        severity: form.severity,
        channels: channels,
      };
      if (st.editId) {
        await API.AlertRules.update(st.editId, payload);
      } else {
        var code = await API.nextCode(tenantId, 'alert_rules', 'AR');
        await API.AlertRules.create(tenantId, Object.assign({ code: code }, payload, { enabled: true }));
      }
      st.busy = false;
      st.form = null;
      st.editId = null;
      closeRuleModal();
      load();
    } catch (e) {
      st.busy = false;
      st.ruleErr = e && e.message ? e.message : String(e);
      if (modalHandle) refreshModal();
    }
  }

  function onModalInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var field = t.getAttribute('data-rule-field');
    if (!field || field === 'ch_email' || field === 'domain' || field === 'scope' || field === 'metric' || field === 'severity' || field === 'comparator') return;
    if (field === 'threshold' && AM.metricDef(st.form.metric) && AM.metricDef(st.form.metric).type === 'status') return;
    var patch = {};
    patch[field] = t.value;
    setRuleForm(patch);
  }
  function onModalChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var field = t.getAttribute('data-rule-field');
    if (field === 'ch_email') { setRuleForm({ ch_email: !!t.checked }); return; }
    if (field === 'domain') {
      var d = domainOf(t.value);
      var m = metricsOf(d.key)[0];
      var patch = { domain: d.key, scope: d.semua, metric: m.key };
      var df = defaultsFor(m);
      patch.comparator = df.comparator; patch.threshold = df.threshold; patch.duration = df.duration;
      setRuleForm(patch);
      return;
    }
    if (field === 'scope') { setRuleForm({ scope: t.value }); return; }
    if (field === 'metric') {
      var md = AM.metricDef(t.value);
      var p2 = { metric: t.value };
      var dflt = defaultsFor(md);
      p2.comparator = dflt.comparator; p2.threshold = dflt.threshold; p2.duration = dflt.duration;
      setRuleForm(p2);
      return;
    }
    if (field === 'severity') { setRuleForm({ severity: t.value }); return; }
    if (field === 'comparator') { setRuleForm({ comparator: t.value }); return; }
    if (field === 'threshold') {
      var def = AM.metricDef(st.form.metric);
      if (def && def.type === 'status') setRuleForm({ threshold: t.value });
      return;
    }
    if (t.getAttribute('data-rule-exclude') != null) {
      if (t.value) {
        setRuleForm({ exclude: (st.form.exclude || []).concat([t.value]) });
      }
      return;
    }
  }
  function onModalClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var at = t.closest('[data-rule-asset-type]');
    if (at) {
      var v = at.getAttribute('data-rule-asset-type');
      var cur = (st.form.asset_types || []).slice();
      var idx = cur.indexOf(v);
      if (idx === -1) cur.push(v); else cur.splice(idx, 1);
      setRuleForm({ asset_types: cur });
      return;
    }
    var rm = t.closest('[data-rule-exclude-remove]');
    if (rm) {
      var code = rm.getAttribute('data-rule-exclude-remove');
      setRuleForm({ exclude: (st.form.exclude || []).filter(function (x) { return x !== code; }) });
      return;
    }
    var act = t.closest('[data-rule-modal-action]');
    if (act) {
      var a = act.getAttribute('data-rule-modal-action');
      if (a === 'cancel') { closeRuleModal(); return; }
      if (a === 'confirm-wide') { st.konfirmasiLuas = true; refreshModal(); return; }
      if (a === 'save') { submitRule(); return; }
    }
  }

  // ---------- Delete confirm ----------
  function openDelete(r) {
    st.hapus = r;
    st.tutupAlert = false;
    st.alasanTutup = '';
    var terbuka = alertTerbukaDari(r);
    var body = h`<div>
      <div style="font-size:12.5px;color:var(--text-100);line-height:1.6;margin-bottom:7px">Apakah Anda yakin akan menghapus aturan alert <b>${r.name || '(tanpa nama)'}</b> ini?</div>
      <div style="font-size:11.5px;color:var(--text-300);line-height:1.6">
        ${r.id} · ${kondisiTeks(r.metric, r.comparator, r.threshold)} · ${r.scope}
        <br />Aturan ini berhenti memantau. Alert yang sudah terbit di Alert Center tidak ikut terhapus.
        ${terbuka.length > 0 ? h`<div style="margin-top:10px;padding:8px 10px;border-radius:6px;background:var(--bg-overlay);border:1px solid var(--border-base)">
          <label style="display:flex;gap:7px;align-items:flex-start;font-size:12px;color:var(--text-100);cursor:pointer">
            <input type="checkbox" data-rule-close-alerts ${st.tutupAlert ? h`checked` : ''} style="margin-top:2px" /> Tutup juga ${terbuka.length} alert yang masih terbuka dari aturan ini?
          </label>
          ${st.tutupAlert ? h`<input class="input" aria-label="Alasan penutupan" data-rule-close-reason value="${st.alasanTutup}" placeholder="Alasan, mis. &quot;Aturan ${r.id} dihapus&quot;" style="${FILTER_STYLE};cursor:text;width:100%;margin-top:7px;box-sizing:border-box" />` : ''}
        </div>` : ''}
        <br /><br />Tindakan ini tidak bisa dibatalkan.
      </div>
    </div>`;
    hapusHandle = App.ui.modal.open({
      title: 'Konfirmasi Hapus',
      width: 430,
      body: body,
      footer: h`<button type="button" class="btn-outline" data-rule-hapus-action="cancel" ${st.busy ? h`disabled` : ''}>Batal</button><button type="button" class="btn-destructive" data-rule-hapus-action="delete" ${st.busy ? h`disabled` : ''}>${icon('Trash2', 13)} ${st.busy ? 'Menghapus…' : 'Hapus'}</button>`,
      onClose: function () { hapusHandle = null; if (!st.disposed) { st.hapus = null; } },
    });
    if (hapusHandle.el) {
      hapusHandle.el.addEventListener('click', onHapusClick);
      hapusHandle.el.addEventListener('change', onHapusChange);
      hapusHandle.el.addEventListener('input', onHapusInput);
    }
  }
  function refreshHapus() {
    if (!hapusHandle || !st.hapus) return;
    var r = st.hapus;
    var terbuka = alertTerbukaDari(r);
    var active = document.activeElement;
    var reasoning = active && active.getAttribute && active.getAttribute('data-rule-close-reason') != null;
    hapusHandle.setBody(h`<div>
      <div style="font-size:12.5px;color:var(--text-100);line-height:1.6;margin-bottom:7px">Apakah Anda yakin akan menghapus aturan alert <b>${r.name || '(tanpa nama)'}</b> ini?</div>
      <div style="font-size:11.5px;color:var(--text-300);line-height:1.6">
        ${r.id} · ${kondisiTeks(r.metric, r.comparator, r.threshold)} · ${r.scope}
        <br />Aturan ini berhenti memantau. Alert yang sudah terbit di Alert Center tidak ikut terhapus.
        ${terbuka.length > 0 ? h`<div style="margin-top:10px;padding:8px 10px;border-radius:6px;background:var(--bg-overlay);border:1px solid var(--border-base)">
          <label style="display:flex;gap:7px;align-items:flex-start;font-size:12px;color:var(--text-100);cursor:pointer">
            <input type="checkbox" data-rule-close-alerts ${st.tutupAlert ? h`checked` : ''} style="margin-top:2px" /> Tutup juga ${terbuka.length} alert yang masih terbuka dari aturan ini?
          </label>
          ${st.tutupAlert ? h`<input class="input" aria-label="Alasan penutupan" data-rule-close-reason value="${st.alasanTutup}" placeholder="Alasan, mis. &quot;Aturan ${r.id} dihapus&quot;" style="${FILTER_STYLE};cursor:text;width:100%;margin-top:7px;box-sizing:border-box" />` : ''}
        </div>` : ''}
        <br /><br />Tindakan ini tidak bisa dibatalkan.
      </div>
    </div>`);
    hapusHandle.setFooter(h`<button type="button" class="btn-outline" data-rule-hapus-action="cancel" ${st.busy ? h`disabled` : ''}>Batal</button><button type="button" class="btn-destructive" data-rule-hapus-action="delete" ${st.busy ? h`disabled` : ''}>${icon('Trash2', 13)} ${st.busy ? 'Menghapus…' : 'Hapus'}</button>`);
    if (reasoning && hapusHandle.el) {
      var nx = hapusHandle.el.querySelector('[data-rule-close-reason]');
      if (nx) { try { nx.focus(); nx.setSelectionRange(nx.value.length, nx.value.length); } catch (e) {} }
    }
  }
  function onHapusClick(e) {
    var t = e.target;
    var act = t && t.closest ? t.closest('[data-rule-hapus-action]') : null;
    if (!act) return;
    var a = act.getAttribute('data-rule-hapus-action');
    if (a === 'cancel') { if (hapusHandle) { var hh = hapusHandle; hapusHandle = null; hh.close(); } return; }
    if (a === 'delete') { jalankanHapus(); return; }
  }
  function onHapusChange(e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-rule-close-alerts') != null) {
      st.tutupAlert = !!t.checked;
      refreshHapus();
    }
  }
  function onHapusInput(e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-rule-close-reason') != null) {
      st.alasanTutup = t.value;
    }
  }
  async function jalankanHapus() {
    if (st.busy || !st.hapus) return;
    var item = st.hapus;
    st.busy = true;
    refreshHapus();
    try {
      var n = 0;
      if (st.tutupAlert && alertTerbukaDari(item).length) {
        n = await tutupMassal(item, String(st.alasanTutup || '').trim() || ('Aturan ' + item.id + ' dihapus'));
      }
      await API.AlertRules.remove(item._uuid);
      st.busy = false;
      if (hapusHandle) { var hh = hapusHandle; hapusHandle = null; hh.close(); }
      load();
      tampilkanToast({ teks: 'Aturan ' + (item.name || item.id) + ' dihapus' + (n ? ' · ' + n + ' alert ditutup' : '') + '.' });
    } catch (e) {
      st.busy = false;
      if (!st.disposed) {
        st.err = e && e.message ? e.message : String(e);
        refreshHapus();
        render();
      }
    }
  }

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var toastAct = t.closest('[data-rule-toast-action]');
    if (toastAct && toastState && toastState.aksi) {
      var jalan = toastState.aksi.jalan;
      clearToast();
      jalan();
      return;
    }
    var toastClose = t.closest('[data-rule-toast-close]');
    if (toastClose) { clearToast(); return; }
    var card = t.closest('[data-action="sev-card"]');
    if (card) {
      var sev = card.getAttribute('data-sev');
      st.fSev = st.fSev === sev ? 'all' : sev;
      st.halaman = 1;
      render();
      return;
    }
    var actEl = t.closest('[data-action]');
    if (!actEl) return;
    var act = actEl.getAttribute('data-action');
    if (act === 'create-rule') { openCreate(); return; }
    if (act === 'edit-rule') { var r = findRule(actEl.getAttribute('data-uuid')); if (r) openEdit(r); return; }
    if (act === 'delete-rule') { var d = findRule(actEl.getAttribute('data-uuid')); if (d) openDelete(d); return; }
    if (act === 'reset-filter') { resetFilter(); return; }
    if (act === 'open-maint') { ctx.navigate('maint-schedule'); return; }
    if (act === 'page-prev') { if (st.halaman > 1) st.halaman -= 1; render(); return; }
    if (act === 'page-next') { st.halaman += 1; render(); return; }
    if (act === 'page-num') { st.halaman = Number(actEl.getAttribute('data-page')) || 1; render(); return; }
  }
  function onInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-rule-search') != null) {
      st.cari = t.value;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        if (st.disposed) return;
        st.cariAktif = st.cari;
        st.halaman = 1;
        render();
      }, 300);
    }
  }
  function onChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-rule-fdomain') != null) { st.fDomain = t.value; st.halaman = 1; render(); return; }
    if (t.getAttribute('data-rule-fstatus') != null) { st.fStatus = t.value; st.halaman = 1; render(); return; }
    if (t.getAttribute('data-rule-fsev') != null) { st.fSev = t.value; st.halaman = 1; render(); return; }
    var tog = t.getAttribute('data-rule-toggle');
    if (tog != null) { var r = findRule(tog); if (r) toggleRule(r); return; }
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-action') === 'sev-card') {
      e.preventDefault();
      var sev = t.getAttribute('data-sev');
      st.fSev = st.fSev === sev ? 'all' : sev;
      st.halaman = 1;
      render();
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  el.addEventListener('keydown', onKey);

  load();
  loadMasters();
  render();

  return function () {
    st.disposed = true;
    if (debounceTimer) clearTimeout(debounceTimer);
    if (toastTimer) clearTimeout(toastTimer);
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    el.removeEventListener('keydown', onKey);
    if (modalHandle) { var m = modalHandle; modalHandle = null; try { m.close(); } catch (e) {} }
    if (hapusHandle) { var hh = hapusHandle; hapusHandle = null; try { hh.close(); } catch (e) {} }
    clearToast();
  };
});
