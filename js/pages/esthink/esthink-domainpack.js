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

  var FORMAT_RULES = {
    retail_store: { metric: 'Conversion Rate', threshold: 'Target ≥ 15% · antrean > 8 orang selama 5 mnt' },
    supermarket: { metric: 'Conversion Rate', threshold: 'Target ≥ 11% · okupansi ≥ 85%' },
    flagship: { metric: 'Conversion Rate', threshold: 'Target ≥ 18% · antrean > 8 orang selama 5 mnt' },
    cafe: { metric: 'Bill-to-Visitor Ratio', threshold: 'Target ≥ 0,75 · tunggu rata-rata > 10 mnt' },
    qsr: { metric: 'Bill-to-Visitor Ratio', threshold: 'Target ≥ 0,80 · tunggu rata-rata > 5 mnt' },
    restaurant: { metric: 'Bill-to-Visitor Ratio', threshold: 'Target ≥ 0,70 · tunggu rata-rata > 10 mnt' },
    drive_thru: { metric: 'Bill-to-Visitor Ratio', threshold: 'Target ≥ 0,85 · tunggu kendaraan > 4 selama 5 mnt' }
  };
  function previewFormats() {
    if (D.OUTLET_FORMATS && D.OUTLET_FORMATS.length) return D.OUTLET_FORMATS;
    return [
      { id: 'retail_store', label: 'Retail Store' }, { id: 'supermarket', label: 'Supermarket' },
      { id: 'flagship', label: 'Flagship' }, { id: 'cafe', label: 'Café' },
      { id: 'qsr', label: 'QSR' }, { id: 'restaurant', label: 'Restaurant' }, { id: 'drive_thru', label: 'Drive-Thru' }
    ];
  }
  function cohortLabel(formatId) {
    if (typeof D.cohortOf === 'function') return D.cohortOf(formatId);
    var f = previewFormats().filter(function (x) { return x.id === formatId; })[0];
    return f ? f.label : formatId;
  }
  function siteAlias() {
    var row = st.terminology.filter(function (r) { return r.canonical === 'Site'; })[0];
    return row && row.alias ? row.alias : 'Site';
  }
  function previewModules() {
    var retailSite = siteAlias();
    return [
      { id: 'retail', name: 'Retail & F&B', navSite: retailSite, reportSite: retailSite,
        nav: 'Intelligence › Retail & F&B — ' + retailSite, report: 'Laporan Retail & F&B per ' + retailSite,
        formats: previewFormats().map(function (x) { var r = FORMAT_RULES[x.id] || FORMAT_RULES.retail_store; return { id: x.id, label: x.label, cohort: cohortLabel(x.id), metric: r.metric, threshold: r.threshold }; }) },
      { id: 'healthcare', name: 'Healthcare', navSite: 'RS/Klinik', reportSite: 'Fasilitas Kesehatan',
        nav: 'Intelligence › Healthcare — RS/Klinik', report: 'Laporan Healthcare per Fasilitas Kesehatan',
        formats: [
          { id: 'rs_a', label: 'RS Tipe A', cohort: 'RS A — rumah sakit besar', metric: 'Bed Occupancy Rate', threshold: 'Ilustrasi: okupansi 70–85% · tunggu IGD > 30 mnt' },
          { id: 'rs_b', label: 'RS Tipe B', cohort: 'RS B — rumah sakit menengah', metric: 'Bed Occupancy Rate', threshold: 'Ilustrasi: okupansi 65–80% · tunggu poliklinik > 20 mnt' },
          { id: 'klinik', label: 'Klinik', cohort: 'Klinik — fasilitas rawat jalan', metric: 'Kunjungan per Jam Layanan', threshold: 'Ilustrasi: antrean > 6 pasien selama 10 mnt' }
        ] },
      { id: 'manufacturing', name: 'Manufacturing', navSite: 'Plant', reportSite: 'Pabrik',
        nav: 'Intelligence › Manufacturing — Plant', report: 'Laporan Manufacturing per Pabrik',
        formats: [
          { id: 'discrete_plant', label: 'Plant Diskret', cohort: 'Discrete — produksi per unit/barang', metric: 'Throughput per Shift', threshold: 'Ilustrasi: berhenti lini > 10 mnt · antrean barang > 20 unit' },
          { id: 'process_plant', label: 'Plant Proses', cohort: 'Process — produksi berkelanjutan', metric: 'Utilisasi Kapasitas Proses', threshold: 'Ilustrasi: utilisasi < 60% selama 1 jam · deviasi suhu/tekanan di luar rentang' }
        ] },
      { id: 'building', name: 'Building', navSite: 'Gedung', reportSite: 'Gedung',
        nav: 'Intelligence › Building — Gedung', report: 'Laporan Building per Gedung',
        formats: [
          { id: 'mall', label: 'Mal', cohort: 'Mal — gedung komersial ritel', metric: 'Occupancy Rate', threshold: 'Ilustrasi: okupansi ≥ 85% · antrean lobi > 10 orang selama 5 mnt' },
          { id: 'office', label: 'Kantor', cohort: 'Office — gedung perkantoran', metric: 'Occupancy Rate', threshold: 'Ilustrasi: okupansi ≥ 80% · antrean lift > 8 orang selama 5 mnt' }
        ] }
    ];
  }
  function curPreviewModule() {
    var mods = previewModules();
    return mods.filter(function (m) { return m.id === st.preview.moduleId; })[0] || mods[0];
  }
  function curFormat(mod) {
    var fid = st.preview.formatByModule[mod.id];
    return mod.formats.filter(function (f) { return f.id === fid; })[0] || mod.formats[0];
  }
  function initialPreview() {
    return {
      moduleId: 'retail',
      formatByModule: { retail: previewFormats()[0].id, healthcare: 'rs_a', manufacturing: 'discrete_plant', building: 'mall' },
      siteName: '',
      addon: false,
      sites: { retail: 3, healthcare: 3, manufacturing: 3, building: 3 },
      msg: '',
      msgTone: 'info'
    };
  }

  var st = {
    tab: (ctx.params && ctx.params._tab) || 'term',
    terminology: copyRows(TERMINOLOGY_SEED),
    metrics: copyRows(METRICS_SEED),
    rules: copyRows(RULES_SEED),
    version: D.DOMAIN_PACK.version,
    mock: shared.mockLoad('ok', 650),
    preview: initialPreview()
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

  function previewContent() {
    var pv = st.preview, mods = previewModules(), cur = curPreviewModule(), f = curFormat(cur);
    var used = pv.sites[cur.id] || 0;
    var capped = used >= 3;
    var pct = Math.min(100, Math.round(used / 3 * 100));
    var opts = cur.formats.map(function (x) {
      return h`<option value="${x.id}"${x.id === f.id ? ' selected' : ''}>${x.label}</option>`;
    });
    var modRadios = mods.map(function (m) {
      return h`<div style="display:flex;align-items:center;gap:8px;padding:6px 0">
        <input type="radio" id="dp-mod-${m.id}" name="dp-preview-module" value="${m.id}" class="radio" data-dp-preview-module="${m.id}"${m.id === pv.moduleId ? ' checked' : ''}>
        <label for="dp-mod-${m.id}" class="label" style="margin:0">${m.name} — ${m.navSite}<span style="color:var(--text-300)"> (${pv.sites[m.id]} dari 3 ${m.navSite.toLowerCase()} termasuk)</span></label>
      </div>`;
    });
    var nameRows = mods.map(function (m) {
      var active = m.id === pv.moduleId;
      return h`<tr${active ? ' style="background:var(--bg-overlay)"' : ''}><td style="font-weight:500;color:var(--text-100)">${m.name}${active ? h` <span class="badge badge-up">Aktif di pratinjau</span>` : ''}</td><td>${m.nav}</td><td>${m.report}</td><td>${pv.sites[m.id]} / 3</td></tr>`;
    });
    var bars = mods.map(function (m) {
      var u = pv.sites[m.id] || 0, p = Math.min(100, Math.round(u / 3 * 100));
      return h`<div style="margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><span>${m.name}</span><span>${u} dari 3 ${m.navSite.toLowerCase()} termasuk${pv.addon ? ' · add-on aktif (simulasi)' : ''}</span></div>
        <div class="progress" role="progressbar" aria-valuenow="${Math.min(100,p)}" aria-valuemin="0" aria-valuemax="100" aria-label="Kuota ${m.name}: ${u} dari 3 ${m.navSite.toLowerCase()}" style="height:8px;border-radius:99px;background:var(--bg-overlay);overflow:hidden"><div style="height:100%;width:${p}%;background:${u >= 3 ? 'var(--warn)' : 'var(--cyan,#22d3ee)'};transition:width .2s"></div></div>
      </div>`;
    });
    var msg = pv.msg ? ui.inlineNotice({ tone: pv.msgTone, body: pv.msg }) : '';
    return h`<div style="padding:16px;display:flex;flex-direction:column;gap:16px">
      <div role="note" style="font-size:12px;color:var(--text-300)">Simulasi pratinjau. Perubahan di halaman ini tidak mengubah hak lisensi nyata Anda dan tidak mengubah menu global.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px">
        <fieldset style="border:1px solid var(--border);border-radius:10px;padding:12px;margin:0">
          <legend style="font-size:12.5px;font-weight:600;color:var(--text-100);padding:0 4px">Pilih modul</legend>
          ${modRadios}
        </fieldset>
        <div style="display:flex;flex-direction:column;gap:12px">
          <p style="font-size:12.5px;line-height:1.6;color:var(--text-300);margin-bottom:6px">Empat lisensi modul terpisah. Setiap modul termasuk 3 lokasi sendiri. Satu add-on hanya menutup 1 lokasi tambahan pada satu modul, lalu habis.</p>
          ${ui.field({ label: 'Format ' + cur.navSite.toLowerCase(), required: true, control: h`<select class="select" data-dp-preview-format aria-label="Format ${cur.name}">${opts}</select>` })}
          ${ui.field({ label: 'Nama ' + cur.navSite.toLowerCase() + ' baru (simulasi)', control: h`<input class="input" data-dp-preview-sitename value="${pv.siteName}" placeholder="cth. ${cur.navSite} simulasi" autocomplete="off">` })}
          <div role="radiogroup" aria-label="Add-on" style="display:flex;gap:16px;align-items:center">
            <label style="display:flex;gap:6px;align-items:center;font-size:12.5px"><input type="radio" name="dp-preview-addon" value="no" class="radio" data-dp-preview-addon="no"${!pv.addon ? ' checked' : ''}> Tanpa add-on</label>
            <label style="display:flex;gap:6px;align-items:center;font-size:12.5px"><input type="radio" name="dp-preview-addon" value="yes" class="radio" data-dp-preview-addon="yes"${pv.addon ? ' checked' : ''}> Dengan add-on (simulasi)</label>
          </div>
          <div><button type="button" class="btn-sm" data-dp-preview-addsite>Tambah ${cur.navSite.toLowerCase()} ke pratinjau</button></div>
        </div>
      </div>
      <div aria-live="polite" data-dp-preview-live>${msg}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px">
        <div style="border:1px solid var(--border);border-radius:10px;padding:14px">
          <div style="font-size:13px;font-weight:600;margin-bottom:8px">Pratinjau navigasi &amp; laporan — ${cur.name}</div>
          <div style="font-size:12.5px;line-height:1.7">
            <div>Label menu: <b>${cur.nav}</b></div>
            <div>Judul laporan: <b>${cur.report}</b></div>
            <div>Format: <b>${f.label}</b></div>
            <div>Cohort benchmark: <b>${f.cohort}</b></div>
            <div>Metrik utama: <b>${f.metric}</b></div>
            <div>Ambang ilustratif: <b>${f.threshold}</b></div>
          </div>
          <div style="font-size:11.5px;color:var(--text-300);margin-top:8px">Alias navigasi memakai istilah ${cur.navSite} dan judul laporan memakai istilah ${cur.reportSite}. Khusus Retail &amp; F&amp;B, bentuk ${cur.navSite} mengikuti edit istilah di tab Terminology. Format menjadi dasar cohort benchmark dan ambang ilustratif.</div>
        </div>
        <div style="border:1px solid var(--border);border-radius:10px;padding:14px">
          <div style="font-size:13px;font-weight:600;margin-bottom:8px">Kuota per modul (simulasi)</div>
          ${bars}
          <div style="font-size:11.5px;color:var(--text-300)">Kuota termasuk dihitung terpisah per modul: 3 ${cur.navSite.toLowerCase()} per modul. ${cur.navSite} ke-4 pada modul yang penuh ditolak tanpa add-on; satu add-on hanya menutup satu ${cur.navSite.toLowerCase()} tambahan dan habis setelah dipakai.</div>
        </div>
      </div>
      <div style="overflow-x:auto"><table class="table" data-dp-preview-table><thead><tr><th>Modul</th><th>Label navigasi</th><th>Judul laporan</th><th>${siteAlias()} gratis terpakai</th></tr></thead><tbody>${nameRows}</tbody></table></div>
    </div>`;
  }

  function tabContent() {
    if (st.tab === 'preview') return previewContent();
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
          { id: 'validation', label: 'Validation Pack', count: VALIDATION_PACK.length },
          { id: 'preview', label: 'Pratinjau Modul (Simulasi)', count: 4 }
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
    if (e.detail.id === 'preview') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xplat-dp-tab' }));
  }
  function restartPoll() {
    if (poll) clearInterval(poll);
    poll = setInterval(function () { if (st.mock.isReady() || st.mock.isError()) { render(); clearInterval(poll); poll = null; } }, 100);
  }
  function onPreviewChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.hasAttribute('data-dp-preview-module')) {
      st.preview.moduleId = t.value;
      st.preview.msg = '';
      render();
      if (st.preview.moduleId === 'healthcare') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xplat-dp-module' }));
      var r = el.querySelector('[data-dp-preview-module="' + st.preview.moduleId + '"]');
      if (r) r.focus();
      return;
    }
    if (t.hasAttribute('data-dp-preview-format')) {
      st.preview.formatByModule[st.preview.moduleId] = t.value;
      st.preview.msg = '';
      render();
      var s = el.querySelector('[data-dp-preview-format]');
      if (s) s.focus();
      return;
    }
    if (t.hasAttribute('data-dp-preview-addon')) {
      st.preview.addon = t.value === 'yes';
      st.preview.msg = '';
      render();
      if (t.value === 'yes' && st.preview.moduleId === 'healthcare') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xplat-dp-addon' }));
      var a = el.querySelector('[data-dp-preview-addon="' + t.value + '"]');
      if (a) a.focus();
      return;
    }
    if (t.hasAttribute('data-dp-preview-sitename')) st.preview.siteName = t.value;
  }
  function onClick(e) {
    var addSite = e.target.closest ? e.target.closest('[data-dp-preview-addsite]') : null;
    if (addSite) {
      var pv = st.preview, mod = curPreviewModule(), used = pv.sites[pv.moduleId] || 0;
      var nm = pv.siteName && String(pv.siteName).trim() ? String(pv.siteName).trim() : mod.navSite + ' simulasi ' + (used + 1);
      if (used >= 3 && !pv.addon) {
        pv.msg = 'Ditolak: kuota 3 ' + mod.navSite.toLowerCase() + ' untuk ' + mod.name + ' sudah penuh. Tambahkan satu add-on untuk menerima satu ' + mod.navSite.toLowerCase() + ' tambahan. Ini hanya simulasi — hak nyata tidak berubah.';
        pv.msgTone = 'warn';
        pv._quotaFull = true;
      } else if (used >= 4) {
        pv.msg = 'Ditolak: add-on hanya menutup satu ' + mod.navSite.toLowerCase() + ' tambahan. Add-on sudah habis untuk modul ini. Ini hanya simulasi — hak nyata tidak berubah.';
        pv.msgTone = 'warn';
      } else {
        pv.sites[pv.moduleId] = used + 1;
        pv.addon = false;
        pv.msg = 'Diterima (simulasi): ' + nm + ' ditambahkan ke ' + mod.name + '. Terpakai ' + pv.sites[pv.moduleId] + ' dari 3 ' + mod.navSite.toLowerCase() + ' termasuk' + (used >= 3 ? ' (memakai satu add-on; add-on kini habis)' : '') + '.';
        pv.msgTone = 'success';
        pv.siteName = '';
      }
      render();
      if (pv.moduleId === 'healthcare') window.dispatchEvent(new CustomEvent('et:success', { detail: pv._quotaFull ? 'xplat-dp-quota-full' : 'xplat-dp-addsite-ok' }));
      pv._quotaFull = false;
      var b = el.querySelector('[data-dp-preview-addsite]');
      if (b) b.focus();
      return;
    }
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
  el.addEventListener('change', onPreviewChange);
  el.addEventListener('va3:tab-change', onTab);
  render(); restartPoll();
  return function () {
    disposed = true;
    st.mock.destroy();
    if (poll) clearInterval(poll);
    if (modalHandle) { try { modalHandle.close(); } catch (e) { /* gone */ } modalHandle = null; }
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onPreviewChange);
    el.removeEventListener('va3:tab-change', onTab);
    st.preview = initialPreview();
  };
});
