// Domain Pack Builder — replaces HEAD:src/screens/esthink/DomainPackBuilder.jsx
// Libs: lib/esthinkData.js (DOMAIN_PACK). Helper: _expansion-shared.js (useMockLoad port).
App.page('esthink-domainpack', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared;
  var D;
  try { D = await App.lib('lib/esthinkData.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

  var TERMINOLOGY_SEED = [
    { canonical: 'Site', alias: 'Outlet', note: 'Unit lokasi fisik (retail store / F&B outlet).' },
    { canonical: 'Zone', alias: 'Zone/Area', note: 'Sub-area dalam Site untuk analitik spasial.' },
    { canonical: 'ServicePoint', alias: 'Service Point', note: 'Titik layanan (kasir, order counter, dsb).' },
    { canonical: 'Visitor', alias: 'Pengunjung', note: 'Entitas yang terdeteksi memasuki Site/Zone.' },
    { canonical: 'Bill', alias: 'Bill (dine-in)', note: 'Transaksi F&B dine-in — bukan 1:1 dengan visitor.' }
  ];
  var METRICS_SEED = [
    { kpi: 'Conversion Rate', formula: 'Transaksi ÷ Visitor × 100%', version: 'v3', caveat: 'Denominator dapat mencakup staff hingga staff filtering aktif.' },
    { kpi: 'Bill-to-Visitor Ratio', formula: 'Bill dine-in ÷ Visitor dine-in terdeteksi', version: 'v2', caveat: 'Bukan conversion — satu bill dapat mewakili beberapa orang.' },
    { kpi: 'Occupancy Rate', formula: 'Occupancy ÷ Capacity × 100%', version: 'v1', caveat: 'N/A bila capacity belum diisi pada Site.' },
    { kpi: 'Staff Count', formula: 'Σ staff terdeteksi standby / zone', version: 'v2', caveat: 'Estimated, aggregate & non-identifying (bukan face recognition).' }
  ];
  var RULES_SEED = [
    { name: 'Queue Overload', trigger: 'Queue length > 8 orang selama 5 mnt', recommendation: 'Buka/tambah kapasitas layanan; redistribusi staff dari zona overstaffed.', version: 'v3' },
    { name: 'Waiting Breach', trigger: 'Avg waiting time > target selama 10 mnt', recommendation: 'Sesuaikan staffing/proses pada service point terkait.', version: 'v2' },
    { name: 'CSAT Drop', trigger: 'CSAT < target selama ≥ 10 respons valid', recommendation: 'Review kategori komplain dominan & staffing pada zona/SP terkait.', version: 'v2' },
    { name: 'Source Stale', trigger: 'Tidak ada event masuk > 10 menit', recommendation: 'Periksa status connector, jaringan, dan kredensial sebelum interpretasi metric.', version: 'v1' }
  ];
  var VALIDATION_PACK = [
    { name: 'Vision count validation', desc: 'Sampling manual vs event count kamera', status: 'pass' },
    { name: 'POS reconciliation', desc: 'Transaksi tercatat vs settlement POS harian', status: 'pass' },
    { name: 'Mapping 100%', desc: 'Channel kamera termapping ke zona/service point', status: 'warn', detail: '98,6% — belum 100%' },
    { name: 'Metric formula regression', desc: 'Output formula vs golden dataset referensi', status: 'pass' },
    { name: 'F&B segmentation check', desc: 'Pemisahan order mode onsite vs delivery', status: 'pass' }
  ];
  function nextVersion(v) {
    var m = /v(\d+)\.(\d+)\.(\d+)/.exec(v || '');
    if (!m) return v;
    return 'v' + m[1] + '.' + (Number(m[2]) + 1) + '.0';
  }
  function copyRows(rows) { return rows.map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; }); return o; }); }

  var st = {
    tab: (ctx.params && ctx.params._tab) || 'term',
    terminology: copyRows(TERMINOLOGY_SEED),
    metrics: copyRows(METRICS_SEED),
    rules: copyRows(RULES_SEED),
    version: D.DOMAIN_PACK.version,
    mock: shared.mockLoad('ok', 650)
  };
  var disposed = false, poll = null, editing = null, modalHandle = null;

  function editTitle(kind) { return kind === 'term' ? 'Edit Terminology' : kind === 'metric' ? 'Edit Metric Definition' : 'Edit Rule Template'; }

  function editBody(kind, draft, error) {
    if (kind === 'term') {
      return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
        ${ui.field({ label: 'Canonical', span: 1, control: h`<input value="${draft.canonical}" disabled class="input" data-dp-field="canonical">` })}
        ${ui.field({ label: 'Alias tampilan', required: true, span: 1, error: error, control: h`<input value="${draft.alias}" class="input" data-dp-field="alias">` })}
        ${ui.field({ label: 'Catatan', span: 2, control: h`<input value="${draft.note}" class="input" data-dp-field="note">` })}
      </div>`;
    }
    if (kind === 'metric') {
      return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
        ${ui.field({ label: 'KPI', span: 2, control: h`<input value="${draft.kpi}" disabled class="input" data-dp-field="kpi">` })}
        ${ui.field({ label: 'Formula', required: true, span: 2, error: error, control: h`<input value="${draft.formula}" class="input" data-dp-field="formula">` })}
        ${ui.field({ label: 'Versi', span: 1, control: h`<input value="${draft.version}" class="input" data-dp-field="version">` })}
        ${ui.field({ label: 'Caveat', span: 2, control: h`<textarea rows="2" class="textarea" style="resize:vertical" data-dp-field="caveat">${draft.caveat}</textarea>` })}
      </div>`;
    }
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
      ${ui.field({ label: 'Nama Rule', span: 2, control: h`<input value="${draft.name}" disabled class="input" data-dp-field="name">` })}
      ${ui.field({ label: 'Trigger', required: true, span: 2, error: error, control: h`<input value="${draft.trigger}" class="input" data-dp-field="trigger">` })}
      ${ui.field({ label: 'Rekomendasi', span: 2, control: h`<textarea rows="2" class="textarea" style="resize:vertical" data-dp-field="recommendation">${draft.recommendation}</textarea>` })}
      ${ui.field({ label: 'Versi', span: 1, control: h`<input value="${draft.version}" class="input" data-dp-field="version">` })}
    </div>`;
  }

  function openEdit(kind, index) {
    var row = kind === 'term' ? st.terminology[index] : kind === 'metric' ? st.metrics[index] : st.rules[index];
    if (!row) return;
    var draft = {}; Object.keys(row).forEach(function (k) { draft[k] = row[k]; });
    editing = { kind: kind, index: index, draft: draft, error: null };
    modalHandle = ui.modal.open({
      title: editTitle(kind),
      sub: 'Perubahan disimpan sebagai draft; wajib lulus validation pack saat publish.',
      width: 560,
      body: editBody(kind, draft, null),
      footer: h`<button type="button" class="btn-sm-outline" data-dp-action="cancel">Batal</button><button type="button" class="btn-sm" data-dp-action="save">Simpan</button>`,
      onClose: function () { modalHandle = null; editing = null; }
    });
    modalHandle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-dp-action]') : null;
      if (!b || !editing) return;
      if (b.getAttribute('data-dp-action') === 'cancel') { modalHandle.close(); return; }
      // save: read current values from the dialog
      var dlg = modalHandle.el;
      function val(f) { var n = dlg.querySelector('[data-dp-field="' + f + '"]'); return n ? n.value : editing.draft[f]; }
      var k = editing.kind, draft2 = {};
      Object.keys(editing.draft).forEach(function (key) { draft2[key] = val(key); });
      var requiredField = k === 'term' ? draft2.alias : k === 'metric' ? draft2.formula : draft2.trigger;
      if (!requiredField || !String(requiredField).trim()) {
        editing.draft = draft2; editing.error = 'Kolom ini wajib diisi.';
        modalHandle.setBody(editBody(k, draft2, editing.error));
        return;
      }
      if (k === 'term') st.terminology[editing.index] = draft2;
      else if (k === 'metric') st.metrics[editing.index] = draft2;
      else st.rules[editing.index] = draft2;
      modalHandle.close();
      render();
      ui.toast('success', 'Perubahan tersimpan sebagai draft — akan divalidasi saat publish.');
    });
  }

  function tabContent() {
    var loading = st.mock.isLoading(), ready = st.mock.isReady();
    if (st.tab === 'term') {
      return h`<table class="table dtable"><thead><tr><th>Canonical</th><th>Alias tampilan</th><th>Catatan</th><th></th></tr></thead>${loading ? ui.tableSkeleton(4, 5) : h`<tbody>${st.terminology.map(function (r, i) {
        return h`<tr><td style="font-family:var(--font-mono);font-size:12px;color:var(--text-300)">${r.canonical}</td><td style="font-weight:500;color:var(--text-100)">${r.alias}</td><td style="font-size:11.5px;color:var(--text-300)">${r.note}</td><td><button type="button" class="btn-sm-outline" data-action="domainpack-edit" data-kind="term" data-index="${i}">${App.icon('PencilLine', 12)} Edit</button></td></tr>`;
      })}</tbody>`}</table>`;
    }
    if (st.tab === 'metric') {
      return h`<table class="table dtable"><thead><tr><th>KPI</th><th>Formula</th><th>Versi</th><th>Caveat</th><th></th></tr></thead>${loading ? ui.tableSkeleton(5, 4) : h`<tbody>${st.metrics.map(function (r, i) {
        return h`<tr><td style="font-weight:500;color:var(--text-100)">${r.kpi}</td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-200)">${r.formula}</td><td><span class="badge badge-unknown">${r.version}</span></td><td style="font-size:11px;color:var(--text-300);max-width:260px">${r.caveat}</td><td><button type="button" class="btn-sm-outline" data-action="domainpack-edit" data-kind="metric" data-index="${i}">${App.icon('PencilLine', 12)} Edit</button></td></tr>`;
      })}</tbody>`}</table>`;
    }
    if (st.tab === 'rule') {
      return h`<table class="table dtable"><thead><tr><th>Rule Template</th><th>Trigger</th><th>Rekomendasi</th><th>Versi</th><th></th></tr></thead>${loading ? ui.tableSkeleton(5, 4) : h`<tbody>${st.rules.map(function (r, i) {
        return h`<tr><td style="font-weight:500;color:var(--text-100)">${r.name}</td><td style="font-size:11.5px;color:var(--text-200)">${r.trigger}</td><td style="font-size:11px;color:var(--text-300);max-width:260px">${r.recommendation}</td><td><span class="badge badge-unknown">${r.version}</span></td><td><button type="button" class="btn-sm-outline" data-action="domainpack-edit" data-kind="rule" data-index="${i}">${App.icon('PencilLine', 12)} Edit</button></td></tr>`;
      })}</tbody>`}</table>`;
    }
    // validation
    var inner = '';
    if (loading) inner = h`<div style="display:flex;flex-direction:column;gap:8px">${[0, 1, 2, 3, 4].map(function () { return h`<div style="height:44px;border-radius:8px;background:var(--bg-overlay)"></div>`; })}</div>`;
    if (ready) inner = h`<div style="display:flex;flex-direction:column;gap:8px">${VALIDATION_PACK.map(function (v) {
      return h`<div style="display:flex;align-items:center;gap:10px;padding:10px 13px;background:var(--bg-overlay);border-radius:8px">${v.status === 'pass' ? App.icon('CheckCircle2', 16, { style: 'color:var(--up);flex-shrink:0' }) : App.icon('XCircle', 16, { style: 'color:var(--warn);flex-shrink:0' })}<div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:500;color:var(--text-100)">${v.name}</div><div style="font-size:11px;color:var(--text-300)">${v.desc}${v.detail ? h` · ${v.detail}` : ''}</div></div><span class="badge ${v.status === 'pass' ? 'badge-up' : 'badge-warn'}">${v.status === 'pass' ? 'PASS' : 'WARN'}</span></div>`;
    })}</div>`;
    return h`<div style="padding:16px">${inner}</div>`;
  }

  function render() {
    if (disposed) return;
    var dp = D.DOMAIN_PACK;
    var body = h`
      <div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'info', body: 'Fitur lanjutan (FR-A13/A14) — direkomendasikan di LUAR MVP. Ditampilkan untuk kelengkapan platform-extensibility.' })}</div>
      ${ui.sectionCard({ style: 'margin-bottom:16px', body: h`
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
          <div style="width:38px;height:38px;border-radius:9px;background:linear-gradient(135deg,#5821B6,#818CF8);display:flex;align-items:center;justify-content:center;flex-shrink:0">${App.icon('Package', 18, { style: 'color:#fff' })}</div>
          <div>
            <div style="font-size:14.5px;font-weight:600;color:var(--text-100)">${dp.name} Domain Pack</div>
            <div style="font-size:11.5px;color:var(--text-300)">${dp.id} · terakhir diperbarui ${dp.updatedAt}</div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">
          ${ui.statCell({ label: 'Versi Aktif', value: st.version, color: 'var(--cyan)' })}
          ${ui.statCell({ label: 'Contract Version', value: dp.contractVersion })}
          ${ui.statCell({ label: 'Status', value: h`<span class="badge ${dp.status === 'active' ? 'badge-up' : 'badge-warn'}">${dp.status === 'active' ? 'Active' : 'Locked'}</span>`, mono: false })}
          ${ui.statCell({ label: 'Domain', value: dp.name })}
        </div>` })}
      ${ui.sectionCard({ pad: false, body: h`
        ${ui.tabs({ value: st.tab, tabs: [
          { id: 'term', label: 'Terminology & Aliases', count: st.terminology.length },
          { id: 'metric', label: 'Metric Definitions', count: st.metrics.length },
          { id: 'rule', label: 'Rule Templates', count: st.rules.length },
          { id: 'validation', label: 'Validation Pack', count: VALIDATION_PACK.length }
        ] })}
        ${tabContent()}` })}`;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Domain Pack Builder',
      subtitle: 'Kelola terminology, metric definitions, rule templates, dan validation pack per Domain Pack',
      actions: h`<button type="button" class="btn-sm" data-action="domainpack-publish">${App.icon('GitBranch', 13)} Publish versi baru</button>`,
      body: body
    }));
  }

  function onTab(e) {
    if (!e.detail || !e.detail.id) return;
    var t = e.target.closest ? e.target.closest('[data-va3-tab]') : null;
    if (!t) return;
    st.tab = e.detail.id;
    render();
  }
  function restartPoll() {
    if (poll) clearInterval(poll);
    poll = setInterval(function () { if (st.mock.isReady() || st.mock.isError()) { render(); clearInterval(poll); poll = null; } }, 100);
  }
  function onClick(e) {
    var edit = e.target.closest ? e.target.closest('[data-action="domainpack-edit"]') : null;
    if (edit && !edit.disabled) { openEdit(edit.getAttribute('data-kind'), Number(edit.getAttribute('data-index'))); return; }
    if (e.target.closest && e.target.closest('[data-action="domainpack-publish"]')) {
      var nv = nextVersion(st.version);
      ui.confirm({
        title: 'Publish versi baru Domain Pack?',
        body: 'Perubahan divalidasi terhadap Domain Pack contract & harus lulus validation pack sebelum aktif. Versi lama tetap tertelusur (audit trail). Perubahan tidak dapat mem-bypass core-domain boundary.',
        confirmLabel: 'Publish'
      }).then(function (ok) {
        if (!ok || disposed) return;
        st.version = nv;
        render();
        ui.toast('success', 'Domain Pack ' + nv + ' berhasil dipublish & lulus validation pack.');
      });
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('va3:tab-change', onTab);
  render(); restartPoll();
  return function () {
    disposed = true;
    st.mock.destroy();
    if (poll) clearInterval(poll);
    if (modalHandle) { try { modalHandle.close(); } catch (e) { /* gone */ } modalHandle = null; }
    el.removeEventListener('click', onClick);
    el.removeEventListener('va3:tab-change', onTab);
  };
});
