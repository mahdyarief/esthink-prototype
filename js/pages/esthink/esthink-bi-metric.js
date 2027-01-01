// esthink-bi-metric.js — ESTHINK Analytics Studio "Metric Builder" (navId esthink-bi-metric).
// Satu-satunya tempat membuat metrik turunan: pilih model data, gabungkan dua metriknya, simpan sebagai Draft.
// Draft → diajukan pembuat → Reviewed → Certified. Meninjau dan mensertifikasi hanya oleh
// Organization Admin atau Metric Owner yang bukan pembuatnya (B.canCertify).
App.page('esthink-bi-metric', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio;
  if (!SH.guardPage(el, 'metric.create', B)) return;
  var isCreator = SH.isCreator;
  var studio = SH.createStudio(B, function () { render(); });
  var disposed = false, rendering = false;

  // ── sumber: tabel dari Question/Data Prep, satu model data, atau semua model (daftar saja) ──
  var resumed = B.can('question.create') && SH.resumeQuestion(studio.get(), ctx.params?.question, ctx.params);
  var requested = ctx.params?.source || ctx.params?.table ? ctx.params : SH.questionSelection();
  var selection = !resumed && (!ctx.params?.dataset || ctx.params?.source) && B.can('question.create') && B.studioTable(studio.get(), requested);
  if (!selection && !resumed && B.can('question.create') && (ctx.params?.source || ctx.params?.table || ctx.params?.question)) {
    el.innerHTML = String(ui.esthinkPage({ title: 'Metric Builder', body: h`<p>Tabel tidak tersedia. Pilih kembali sumber dan tabel.</p><a class="btn-sm" href="#/esthink-bi-explore">Buka Data Explorer</a>` }));
    studio.dispose();
    return;
  }
  if (selection) SH.questionSelection({ source: selection.source, table: selection.table });
  var question = resumed || (selection && {
    sourceId: selection.source, base: selection.base,
    table: selection.table === selection.base ? B.BI_TABLES[selection.base].name : selection.table
  });
  var modelId = question ? '' : modelsOf(studio.get()).find(d => d.id === ctx.params?.dataset)?.id || '';
  // Laporan yang membuka halaman ini, supaya bisa kembali ke sana.
  var reportId = studio.get().dashboards.find(d => d.id === ctx.params?.report)?.id;
  var period = question?.range || B.readViewParams(ctx.params, []).range || modelOf(studio.get())?.range || B.DEFAULT_RANGE;

  var EMPTY = { label: '', a: '', op: '/', b: '', scale: 1, fmt: 'dec' };
  var draft = { ...EMPTY };
  var editId = null;     // metrik Draft yang sedang diubah
  var fmtChosen = false; // format berhenti mengikuti rumus setelah dipilih sendiri
  var savedMetric = findDef(studio.get(), ctx.params?.metric)?.id;
  var formOpen = !!((question || modelId) && !savedMetric);
  var touched = {}, triedSave = false; // galat baru tampil setelah kolom disentuh atau Simpan ditekan
  var noteDrafts = {};   // catatan metode yang sedang diketik; yang sengaja dikosongkan tetap kosong
  var searchQ = '', statusFilter = 'all', listMsg = '', openId = null;

  var OPS = [['/', 'dibagi'], ['*', 'dikali'], ['+', 'ditambah'], ['-', 'dikurangi']];
  var FORMATS = [['idr', 'Rupiah'], ['pct', 'Persen'], ['int', 'Angka bulat'], ['dec', 'Desimal']];
  var UNIT_LABEL = { ...Object.fromEntries(FORMATS), x: 'Rasio (×)', min: 'Menit', hari: 'Hari' };

  function modelsOf(st) { return st.datasets.filter(d => B.modelAccess(st, d.id) === 'ok'); }
  function modelOf(st) { return modelsOf(st).find(d => d.id === modelId); }
  function isFixed(st) { var m = modelOf(st); return !!m && B.reportTime({ dataset: m.id }, st) === 'fixed'; }
  function findDef(st, id) { return st.measures.concat(st.calcs).find(x => x.id === id) || null; }
  function labelOf(st, id) { return findDef(st, id)?.label || id; }
  function statusOf(c) { return c.status || 'Certified'; }
  function isBase(c) { return c.a == null; }
  /** Metrik yang bisa dipakai di rumus. Nama asli, tanpa akhiran status dari fieldsOf. */
  function optionsOf(st) {
    if (question) return B.questionMetrics(st, question.base, question);
    var m = modelOf(st);
    if (!m) return [];
    var F = B.fieldsOf(m, st.measures, st.calcs);
    return F.measures.concat(F.calcs).map(x => ({ ...x, label: labelOf(st, x.id) }));
  }
  // Hanya operand agregasi yang benar-benar dipakai ikut disimpan bersama rumus.
  function formState() {
    var st = studio.get();
    if (!question) return st;
    return { ...st, measures: st.measures.concat(optionsOf(st).filter(m => m.generated && !st.measures.some(x => x.id === m.id))) };
  }
  function modelsUsing(st, c) {
    var tables = B.tablesOfMeasure(c.id, st.measures, st.calcs);
    return tables.length ? modelsOf(st).filter(d => tables.every(t => d.tables.includes(t))) : [];
  }
  function dependents(st, id) { return B.usersOf(st, 'measure', id).filter(u => u.kind === 'metric').map(u => u.id); }

  function syncUrl() {
    var params = { ...(resumed && { question: ctx.params.question }), ...(selection && { source: selection.source, table: selection.table }),
      ...(modelId && { dataset: modelId }), ...(reportId && { report: reportId }), ...(savedMetric && { metric: savedMetric }),
      ...((question || modelId) && !isFixed(studio.get()) && B.viewParams({ range: period })) };
    var text = new URLSearchParams(params).toString();
    history.replaceState(null, '', '#/esthink-bi-metric' + (text ? '?' + text : ''));
  }
  if (selection || resumed) syncUrl();
  /** Bekal bila pengguna melompat ke Report Builder lewat bar alur. */
  function reportParams(st) {
    if (question) return {};
    var c = savedMetric && findDef(st, savedMetric), id = modelId || (c && modelsUsing(st, c)[0]?.id);
    return id ? { dataset: id, ...(c && { metric: c.id }), ...(!isFixed(st) && B.viewParams({ range: period })) } : {};
  }
  function resetForm() { draft = { ...EMPTY }; editId = null; fmtChosen = false; touched = {}; triedSave = false; }

  function scopeText() {
    var sc = SH.scopeOf();
    if (sc.all !== false) return 'semua outlet';
    var names = sc.names.length ? sc.names : sc.outlets;
    return names.length ? 'outlet akun: ' + names.join(', ') : 'tidak ada outlet dalam cakupan';
  }
  function query(st, id, calc) {
    try { return B.runQuery({ measures: [id], from: period.from, to: period.to, measureDefs: st.measures, calcDefs: calc ? st.calcs.concat({ ...calc, id: id }) : st.calcs }); }
    catch (e) { return null; }
  }
  function valueOf(st, id) { return id ? query(st, id)?.rows[0]?.[id] ?? null : null; }

  function autoNote(def, st) {
    if (isBase(def)) return 'Metode: kolom ' + (def.col || '—') + ' ' + aggText(def) + '. Cakupan mengikuti filter laporan, ' + scopeText() + '.';
    return 'Metode: ' + SH.calcText(def, id => labelOf(st, id)) + '. Cakupan mengikuti filter laporan, ' + scopeText() + '.' +
      (def.op === '/' ? ' Pembagi nol atau kosong menghasilkan N/A.' : '') + ' Satuan hasil: ' + (UNIT_LABEL[def.fmt] || def.fmt || 'Angka bulat') + '.';
  }
  function aggText(m) { return (B.MEASURE_AGGS.find(a => a[0] === (m.agg || 'sum')) || [0, m.agg])[1].toLowerCase(); }
  function noteOf(c, st) { return noteDrafts[c.id] ?? (c.methodNote || autoNote(c, st)); }

  // ── validasi ──
  /** own: metrik tersimpan yang diperiksa ulang, namanya tidak dibandingkan. */
  function validate(def, st, own) {
    var problems = [], add = (field, text) => problems.push({ field: field, text: text });
    var bVal = valueOf(st, def.b), scale = Number(def.scale), name = String(def.label || '').trim().toLowerCase(), me = SH.currentEmail();
    if (!own) {
      if (!name) add('label', 'Nama metrik wajib diisi');
      // Metrik milik akun lain tidak menghalangi; yang tanpa pembuat adalah bawaan.
      else if (st.calcs.some(c => c.id !== editId && String(c.label || '').toLowerCase() === name && (!c.createdBy || c.createdBy.toLowerCase() === me))) add('label', 'Nama sudah dipakai');
    }
    if (!def.a) add('a', 'Pilih metrik pertama');
    if (!def.b) add('b', 'Pilih metrik kedua');
    if (!isFinite(scale) || scale <= 0) add('scale', 'Pengali harus angka lebih dari 0');
    if (def.a && def.b) {
      if (def.a === def.b) add('b', 'Pilih metrik yang berbeda dari metrik pertama');
      if (def.op === '/' && !bVal) add('b', 'Pembagi nol atau kosong pada periode ini');
      B.metricUnitErrors(def, findDef(st, def.a), findDef(st, def.b), st, add);
    }
    return problems;
  }
  function formCheck(st) {
    var problems = validate(draft, st), r = draft.a && draft.b ? query(st, '__preview', draft) : null;
    var value = r?.rows[0]?.__preview ?? null;
    if (value == null && !problems.some(p => p.field !== 'label')) problems.push({ field: 'b', text: 'Hasil tidak bisa dihitung dari kedua metrik ini' });
    return { problems: problems, value: value, coverage: r?.mixed ? 'Periode kedua metrik berbeda' : B.coverageLabel((r?.coverage || []).map(x => ({ ...x, aggregations: [] }))) };
  }
  function errorOf(v, field) {
    return triedSave || touched[field] ? v.problems.filter(p => p.field === field).map(p => p.text).join(' · ') : '';
  }
  function gateOk(st, c) { return !!String(noteOf(c, st)).trim() && (isBase(c) || !validate(c, st, true).length); }
  /** Format mengikuti satuan rumus sampai pengguna memilih sendiri. */
  function followFormat(st) {
    if (fmtChosen || !draft.a || !draft.b) return;
    var a = B.additionUnit(st, draft.a) === 'idr', b = B.additionUnit(st, draft.b) === 'idr';
    draft.fmt = draft.op === '/' ? (a && !b ? 'idr' : 'dec') : draft.op === '*' ? (a !== b ? 'idr' : 'dec') : a ? 'idr' : findDef(st, draft.a)?.fmt === 'int' ? 'int' : 'dec';
  }

  // ── tampilan ──
  function options(list, selected) { return list.map(o => h`<option value="${o[0]}"${selected === o[0] ? h` selected` : ''}>${o[1]}</option>`); }
  function resultHtml(st, v) {
    var part = id => { var m = findDef(st, id), n = valueOf(st, id); return m ? m.label + ' ' + (n == null ? 'N/A' : B.fmtValue(n, m.fmt)) : '…'; };
    return h`<div style="font-size:26px;font-weight:700;font-family:var(--font-mono);line-height:1.25;overflow-wrap:anywhere" data-bi-metric-value>${v.value == null ? (draft.a && draft.b ? 'N/A' : '—') : B.fmtValue(v.value, draft.fmt)}</div>
      <div style="font-size:12.5px;color:var(--text-200);overflow-wrap:anywhere">${draft.a || draft.b ? part(draft.a) + ' ' + SH.OP_SYMBOL[draft.op] + ' ' + part(draft.b) + (+draft.scale !== 1 ? ' × ' + draft.scale : '') : 'Pilih dua metrik untuk melihat hasilnya.'}</div>
      ${v.coverage ? h`<div style="font-size:11.5px;color:var(--text-300)">${v.coverage} · ${scopeText()}</div>` : ''}`;
  }
  function sourceCard(st) {
    var m = modelOf(st);
    if (question) return ui.sectionCard({
      title: 'Sumber data', style: 'gap:0;margin-bottom:10px',
      actions: selection ? h`<button type="button" class="btn-sm-outline" data-bi-metric-other-source>Pilih dari model data</button>` : '',
      body: h`<div data-bi-metric-source style="font-size:13px">Tabel <b>${B.BI_TABLES[question.base]?.label || question.table}</b>${resumed ? h`<span style="color:var(--text-300)"> · mengikuti Question. Ganti tabelnya di Question.</span>` : ''}</div>`
    });
    var opts = m ? optionsOf(st) : [], base = opts.filter(isBase).length;
    return ui.sectionCard({
      title: 'Sumber data', style: 'gap:0;margin-bottom:10px',
      body: h`<div data-bi-metric-source style="display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap;font-size:12.5px">
        <label for="bi-metric-model" style="font-weight:600">Model data</label>
        <select id="bi-metric-model" class="select" data-bi-metric-model style="flex:0 1 360px;min-width:0;max-width:100%"><option value="">Semua model</option>${SH.datasetOptions(modelsOf(st), modelId)}</select>
        <span style="color:var(--text-300)">${m ? base + ' metrik dasar · ' + (opts.length - base) + ' metrik turunan' : 'Pilih satu model untuk membuat metrik baru.'}</span>
        ${m && SH.can('model.edit') ? h`<a href="#/esthink-bi-model?open=${encodeURIComponent(m.id)}" style="color:var(--cyan);display:inline-flex;align-items:center;gap:4px;white-space:nowrap" data-bi-metric-open-model>Lihat di Model Data ${App.icon('ArrowRight', 12)}</a>` : ''}</div>`
    });
  }
  function formCard(st) {
    if (!formOpen) return '';
    var actions = h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-close>${resumed || editId ? 'Batal' : 'Tutup'}</button>`;
    var card = body => ui.sectionCard({ title: editId ? 'Ubah metrik · ' + labelOf(st, editId) : 'Metrik baru', style: 'gap:0;margin-bottom:10px', actions: actions, body: body });
    if (!question && !modelId) return card(h`<div data-bi-metric-need-model>${ui.inlineNotice({ tone: 'info', icon: 'Info', body: 'Pilih model data di atas dulu. Metrik baru menggabungkan dua metrik dari model yang sama.' })}</div>`);
    // Metrik yang memakai metrik ini tidak ditawarkan, supaya rumus tidak berputar.
    var skip = editId ? [editId].concat(dependents(st, editId)) : [];
    var opts = optionsOf(st).filter(m => !skip.includes(m.id));
    if (opts.length < 2) return card(h`<div data-bi-metric-too-few>${ui.inlineNotice({ body: h`${opts.length ? h`Sumber ini baru punya satu metrik, yaitu <b>${opts[0].label}</b>.` : 'Sumber ini belum punya metrik.'} Metrik turunan butuh dua metrik. Tambah kolom angka di Data Prep, atau pilih model lain di atas.` })}
      ${SH.can('model.edit') && modelId ? h`<a class="btn-sm-outline" style="margin-top:10px" href="#/esthink-bi-model?open=${encodeURIComponent(modelId)}">Periksa kolom di Model Data ${App.icon('ArrowRight', 12)}</a>` : ''}</div>`);
    var v = formCheck(st);
    var field = (key, label, tag) => ui.field({ label: label, span: 1, id: 'bi-metric-' + key, control: h`${tag}<div id="bi-metric-${key}-error" data-bi-metric-error="${key}" role="alert" style="font-size:11.5px;line-height:1.4;color:var(--down);margin-top:3px">${errorOf(v, key)}</div>` });
    var attrs = key => h`id="bi-metric-${key}" aria-describedby="bi-metric-${key}-error" aria-invalid="${errorOf(v, key) ? 'true' : 'false'}" data-bi-metric-field="${key}"`;
    var group = (label, list, cur) => list.length ? h`<optgroup label="${label}">${options(list.map(m => [m.id, m.label]), cur)}</optgroup>` : '';
    var pick = (key, hint) => h`<select ${attrs(key)} class="select"><option value="">${hint}</option>${group('Metrik dasar', opts.filter(isBase), draft[key])}${group('Metrik turunan', opts.filter(m => !isBase(m)), draft[key])}</select>`;
    var users = editId ? SH.blockingUsers(B, st, editId) : [];
    return card(h`<div class="bi-metric-form">
      <div>
        <div class="bi-metric-formula">
          ${field('a', 'Metrik pertama', pick('a', 'Pilih metrik…'))}
          ${field('op', 'Dihitung', h`<select ${attrs('op')} class="select">${options(OPS.map(o => [o[0], SH.OP_SYMBOL[o[0]] + ' ' + o[1]]), draft.op)}</select>`)}
          ${field('b', 'Metrik kedua', pick('b', 'Pilih metrik…'))}
        </div>
        <div class="bi-metric-formula">
          ${field('label', 'Nama metrik', h`<input ${attrs('label')} value="${draft.label}" placeholder="cth. Pendapatan per pengunjung" class="input">`)}
          ${field('scale', 'Dikali', h`<input ${attrs('scale')} type="number" min="0" step="any" value="${draft.scale}" class="input">`)}
          ${field('fmt', 'Tampil sebagai', h`<select ${attrs('fmt')} class="select">${options(FORMATS, draft.fmt)}</select>`)}
        </div>
        <details style="font-size:12px;margin-top:4px"><summary style="cursor:pointer;color:var(--text-300);display:list-item;list-style:disclosure-closed inside">Catatan metode, dibuat otomatis</summary><div data-bi-metric-method-note style="margin-top:6px;color:var(--text-200);overflow-wrap:anywhere">${autoNote(draft, st)}</div></details>
      </div>
      <div class="bi-metric-result">
        <div style="font-size:11.5px;font-weight:600;color:var(--text-300)">Contoh hasil</div>
        <div data-bi-metric-result role="status" aria-live="polite" style="display:grid;gap:4px">${resultHtml(st, v)}</div>
        <div style="font-size:12px;color:var(--text-300);margin-top:auto">${isFixed(st) ? 'Memakai seluruh data karena model ini tanpa tanggal.' : SH.periodInputs(B, period, false)}</div>
      </div></div>
      ${users.length ? h`<div style="margin-top:10px">${ui.inlineNotice({ body: 'Perubahan rumus langsung berlaku di: ' + users.map(u => u.name).join(', ') + '.' })}</div>` : ''}
      <div style="display:flex;justify-content:flex-end;margin-top:12px"><button type="button" class="btn-sm" data-bi-metric-save>${App.icon(editId ? 'Save' : 'Plus', 12)} ${editId ? 'Simpan perubahan' : 'Simpan sebagai Draft'}</button></div>`);
  }
  // Perubahan kecil saat mengetik, tanpa menggambar ulang supaya kursor tidak lepas.
  function syncValidation() {
    var box = el.querySelector('[data-bi-metric-result]');
    if (disposed || !box) return;
    var st = formState(), v = formCheck(st);
    box.innerHTML = String(resultHtml(st, v));
    el.querySelectorAll('[data-bi-metric-error]').forEach(function (slot) {
      var key = slot.getAttribute('data-bi-metric-error');
      slot.textContent = errorOf(v, key);
      el.querySelector('[data-bi-metric-field="' + key + '"]').setAttribute('aria-invalid', slot.textContent ? 'true' : 'false');
    });
    el.querySelector('[data-bi-metric-method-note]').textContent = autoNote(draft, st);
  }

  function missingOperands(st, c, depth) {
    var d = findDef(st, c);
    return !d || (!isBase(d) && (depth || 0) < 6 && [d.a, d.b].some(id => missingOperands(st, id, (depth || 0) + 1)));
  }
  function usesPrivateModel(st, c) { return B.tablesOfMeasure(c.id, st.measures, st.calcs).some(t => String(t).startsWith('mdl_')); }
  var USER_PAGE = { dashboard: ['Dashboard', 'esthink-bi-dash'], question: ['Question', 'esthink-bi-question'], metric: ['Metrik turunan', ''] };
  function usageHtml(st, c) {
    var users = SH.blockingUsers(B, st, c.id);
    return h`<div data-bi-metric-usage="${c.id}" style="margin-bottom:8px"><b>Dipakai di:</b> ${users.length ? users.map((u, i) => h`${i ? ', ' : ''}${USER_PAGE[u.kind][0]} ${USER_PAGE[u.kind][1]
      ? h`<a href="#/${USER_PAGE[u.kind][1]}?open=${encodeURIComponent(u.id)}" style="color:var(--cyan)">${u.name}</a>` : h`<b>${u.name}</b>`}`) : 'belum dipakai di dashboard, Question, atau metrik lain.'}</div>`;
  }
  function detailHtml(st, c) {
    var status = statusOf(c), mine = isCreator(c), cc = B.canCertify(st, c), waiting = status === 'Draft' && c.submitted;
    var problems = isBase(c) ? [] : validate(c, st, true), ok = gateOk(st, c);
    var act = (attr, icon, label, main) => h`<button type="button" class="${main ? 'btn-sm' : 'btn-sm-outline'}" ${h`data-bi-metric-${attr}="${c.id}"`}${main && !ok ? h` disabled title="Lengkapi catatan metode dan perbaiki rumusnya dulu"` : ''}>${icon ? App.icon(icon, 12) : ''} ${label}</button>`;
    var note = text => h`<span data-bi-metric-owner-note style="color:var(--text-300)">${text}</span>`;
    var info = { Certified: 'Dapat dipakai di rule/alert, report resmi, dan Business Health.', Reviewed: 'Sudah ditinjau. Belum dapat dipakai di rule/alert, report resmi, atau Business Health sebelum Certified.' }[status]
      || (waiting ? 'Sudah diajukan dan menunggu tinjauan.' : 'Belum dapat dipakai di rule/alert, report resmi, atau Business Health. Di Data Explorer baru muncul setelah Certified.');
    var actions = [];
    if (status === 'Draft') {
      if (cc.ok) actions.push(act('review', 'ClipboardCheck', 'Tandai Reviewed', true));
      if (cc.ok && waiting) actions.push(act('todraft', '', 'Kembalikan ke pembuat'));
      if (mine && waiting) actions.push(note('Ditinjau oleh Organization Admin atau Metric Owner lain.'), act('withdraw', '', 'Tarik pengajuan'));
      if (mine && !waiting) {
        actions.push(act('submit', 'Send', 'Ajukan untuk ditinjau', true));
        if (!isBase(c)) actions.push(act('edit', 'Pencil', 'Ubah'));
      }
      if (!mine && !cc.ok) actions.push(note(cc.reason));
    } else {
      if (status === 'Reviewed') actions.push(cc.ok ? act('certify', 'BadgeCheck', 'Sertifikasi', true) : note(cc.reason));
      if (mine || cc.ok) actions.push(act('todraft', '', 'Ubah ke Draft'));
    }
    if (!isBase(c) && mine) actions.push(h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-del="${c.id}" aria-label="Hapus ${c.label}" style="color:var(--down)">${App.icon('Trash2', 12)}</button>`);
    var canNote = status !== 'Certified' && (cc.ok || (mine && status === 'Draft' && !waiting));
    var history = (c.history || []).slice(-3).reverse();
    var modelNote = isBase(c) ? '' : missingOperands(st, c.id) ? ['missing', 'Metrik dasar dan model untuk metrik ini belum dibagikan ke akun Anda. Minta pemilik membagikan modelnya lewat dashboard agar metrik dapat diperiksa dan disertifikasi.']
      : mine && usesPrivateModel(st, c) ? ['private-model', 'Metrik ini memakai model buatan sendiri. Bagikan modelnya dulu lewat dashboard agar akun lain dapat meninjaunya.'] : '';
    return h`<div data-bi-metric-detail="${c.id}" style="max-width:760px;padding:4px 0 6px;font-size:12px;line-height:1.5;color:var(--text-200);white-space:normal">
      <div style="margin-bottom:8px">${info} Tampil sebagai ${UNIT_LABEL[c.fmt || 'int'] || c.fmt}.</div>
      ${usageHtml(st, c)}
      ${problems.length ? h`<div style="color:var(--warn);margin-bottom:8px">${App.icon('AlertTriangle', 12)} ${problems.map(p => p.text).join(' · ')}</div>` : ''}
      ${modelNote ? h`<div data-bi-metric-model-note="${modelNote[0]}" style="background:var(--bg-overlay);border-radius:6px;padding:8px 10px;margin-bottom:8px">${modelNote[1]}</div>` : ''}
      ${canNote ? h`<label style="display:block;margin-bottom:8px">Catatan metode<textarea data-bi-metric-note="${c.id}" rows="3" class="textarea" style="display:block;width:100%;min-height:76px;margin-top:4px">${noteOf(c, st)}</textarea></label>`
        : h`<div data-bi-metric-method="${c.id}" style="margin-bottom:8px;white-space:pre-wrap"><b>Catatan metode:</b> ${noteOf(c, st)}</div>`}
      ${history.length ? h`<div data-bi-metric-history="${c.id}" style="color:var(--text-300);margin-bottom:8px">${history.map(e => h`<div>${e.at} · ${e.note || e.to} · ${e.by}</div>`)}</div>` : ''}
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${actions}</div></div>`;
  }
  function badgeHtml(c) {
    var s = statusOf(c), look = s === 'Certified' ? ['up', 'BadgeCheck'] : s === 'Reviewed' ? ['info', 'ClipboardCheck'] : ['warn', ''];
    return h`<span class="badge badge-${look[0]}" data-bi-metric-status="${c.id}" data-status="${s}"${c.submitted ? h` data-submitted` : ''}>${look[1] ? App.icon(look[1], 11) : ''} ${s}${s === 'Draft' && c.submitted ? ' · menunggu tinjauan' : ''}</span>`;
  }
  /** Metrik turunan, dan metrik dasar dari model buatan sendiri karena statusnya juga perlu ditinjau. */
  function listed(st) {
    var all = st.measures.filter(m => !m.generated && String(m.table || '').startsWith('mdl_')).concat(st.calcs), ids = question || modelId ? optionsOf(st).map(o => o.id) : null;
    return ids ? all.filter(c => ids.includes(c.id)) : all;
  }
  function listCard(st) {
    var all = listed(st), showModel = !question && !modelId, q = searchQ.trim().toLowerCase();
    var count = s => all.filter(c => statusOf(c) === s).length;
    var formula = c => isBase(c) ? c.col + ' ' + aggText(c) : missingOperands(st, c.id) ? c.desc || '—' : SH.calcText(c, id => labelOf(st, id));
    var shown = all.filter(c => (statusFilter === 'all' || statusOf(c) === statusFilter) && (!q || [c.label, formula(c), c.owner, c.ownerEmail].join(' ').toLowerCase().includes(q)));
    var cols = showModel ? 6 : 5;
    var rows = shown.map(function (c) {
      var open = openId === c.id, models = showModel ? modelsUsing(st, c) : [];
      return h`<tbody data-bi-metric-kind="${isBase(c) ? 'measure' : 'metric'}" data-bi-metric-id="${c.id}"><tr>
        <td><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-open="${c.id}" aria-expanded="${open ? 'true' : 'false'}" style="gap:6px;text-align:left;white-space:normal;height:auto;padding:4px 2px">${App.icon(open ? 'ChevronDown' : 'ChevronRight', 12)} <b>${c.label}</b></button></td>
        <td>${formula(c)}</td>${showModel ? h`<td>${models.length ? models[0].name + (models.length > 1 ? ' +' + (models.length - 1) : '') : '—'}</td>` : ''}
        <td>${isBase(c) ? 'Dasar' : 'Turunan'}</td><td>${badgeHtml(c)}</td><td>${c.createdBy || c.ownerEmail ? c.owner || c.ownerEmail || c.createdBy : 'Bawaan'}</td></tr>
        ${open ? h`<tr><td colspan="${cols}">${detailHtml(st, c)}</td></tr>` : ''}</tbody>`;
    });
    return ui.sectionCard({
      style: 'gap:0', title: 'Daftar metrik',
      sub: showModel ? 'Metrik dari semua model.' : 'Metrik pada sumber data terpilih.',
      body: h`<div class="bi-metric-toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
        <input type="search" class="input" data-bi-metric-search aria-label="Cari metrik" placeholder="Cari nama atau rumus metrik" value="${searchQ}" style="flex:1 1 200px;min-width:0;max-width:340px">
        <select class="select" data-bi-metric-statusfilter aria-label="Filter status metrik" style="width:auto;min-width:150px">${options([['all', 'Semua status (' + all.length + ')']].concat(['Certified', 'Reviewed', 'Draft'].map(s => [s, s + ' (' + count(s) + ')'])), statusFilter)}</select>
        ${searchQ || statusFilter !== 'all' ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-clear-filter>Reset</button>` : ''}
        <span role="status" aria-live="polite" data-bi-metric-count style="font-size:12px;color:var(--text-300)">${shown.length} dari ${all.length} metrik</span></div>
      ${listMsg ? h`<div role="alert" data-bi-metric-msg style="margin-bottom:10px;font-size:12px;color:var(--down)">${App.icon('AlertTriangle', 12)} ${listMsg}</div>` : ''}
      ${shown.length ? h`<table class="table bi-metric-table" style="width:100%"><thead><tr><th>Nama</th><th>Rumus</th>${showModel ? h`<th>Model data</th>` : ''}<th>Jenis</th><th>Status</th><th>Pemilik</th></tr></thead>${rows}</table>`
        : h`<div role="status" data-bi-metric-empty style="font-size:12.5px;color:var(--text-300);padding:8px 0">${all.length ? 'Tidak ada metrik yang cocok dengan pencarian atau filter.' : 'Belum ada metrik di sumber ini.'}</div>`}`
    });
  }
  var STYLE = h`<style>
    .bi-metric-form{display:grid;grid-template-columns:minmax(0,2fr) minmax(260px,1fr);gap:16px}
    .bi-metric-formula{display:grid;grid-template-columns:minmax(0,1fr) 140px minmax(0,1fr);gap:0 12px;align-items:start}
    .bi-metric-formula .field{min-width:0;gap:2px;margin-bottom:12px}.bi-metric-formula :is(.input,.select){width:100%;min-width:0;max-width:100%}
    .bi-metric-formula [data-bi-metric-error]:empty{display:none}
    .bi-metric-result{display:flex;flex-direction:column;gap:8px;padding:14px;border-radius:var(--radius);background:var(--bg-overlay);min-width:0}
    .bi-metric-result .bi-period>input{flex:1 1 112px;width:auto!important;min-width:0}
    .bi-metric-table td{vertical-align:middle;white-space:normal;overflow-wrap:anywhere}.bi-metric-table .badge{height:auto;white-space:normal}
    @media(max-width:1100px){.bi-metric-form{grid-template-columns:minmax(0,1fr)}}
    @media(max-width:600px){.bi-metric-formula{grid-template-columns:minmax(0,1fr)}.bi-metric-toolbar :is(.input,.select){width:100%!important;max-width:100%!important;flex:1 1 100%!important}
      .bi-metric-table,.bi-metric-table tbody{display:block;width:100%}.bi-metric-table thead{display:none}.bi-metric-table tr{display:flex;flex-wrap:wrap;align-items:center;gap:0 10px}
      .bi-metric-table tbody{border-bottom:1px solid var(--border-dim);padding:6px 0}.bi-metric-table td{display:block;min-width:0;border:0!important;padding:2px 0!important}.bi-metric-table td:nth-child(-n+2),.bi-metric-table td[colspan]{width:100%}}</style>`;

  function render() {
    if (disposed || rendering) return;
    rendering = true;
    try { renderBody(); } finally { rendering = false; }
  }
  function renderBody() {
    var st = formState();
    if (modelId && !modelOf(st)) { modelId = ''; resetForm(); }
    if (savedMetric && !findDef(st, savedMetric)) savedMetric = null;
    if (editId && !findDef(st, editId)) { resetForm(); formOpen = false; }
    // Fokus dikembalikan ke kontrol yang sama setelah gambar ulang.
    var ae = el.contains(document.activeElement) ? document.activeElement : null, caret = ae?.selectionStart;
    var focus = ae && ['data-bi-metric-model', 'data-bi-metric-search', 'data-bi-metric-statusfilter', 'data-bi-metric-field', 'data-bi-metric-note'].filter(a => ae.hasAttribute(a)).map(a => '[' + a + (ae.getAttribute(a) ? '="' + ae.getAttribute(a) + '"' : '') + ']')[0];
    var back = resumed ? h`<button type="button" class="btn-sm-outline" data-return-question>Kembali ke Question</button>`
      : reportId ? h`<button type="button" class="btn-sm-outline" data-return-report>Kembali ke laporan</button>` : '';
    var next = !question && SH.can('explore.use') ? { id: 'esthink-bi-explore', label: 'Data Explorer', params: modelId ? { model: modelId } : null } : null;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Metric Builder', domain: 'Analytics Studio',
      subtitle: 'Gabungkan dua metrik menjadi metrik baru, misalnya pendapatan dibagi pengunjung, supaya semua laporan menghitungnya dengan cara yang sama.',
      actions: h`${back}${formOpen ? '' : h`<button type="button" class="btn-sm" data-bi-metric-new>${App.icon('Plus', 12)} Metrik baru</button>`}`,
      body: h`<div>${STYLE}${SH.stepBar(reportParams(st), next)}${savedMetric && (question || reportId) ? h`<div class="card" style="padding:12px;margin-bottom:12px;display:flex;flex-direction:row;gap:12px;align-items:center;flex-wrap:wrap"><span><b>${labelOf(st, savedMetric)}</b> tersimpan.</span>
        ${question ? h`<button type="button" data-use-question class="btn-sm">Gunakan di Question</button>` : h`<button type="button" data-return-report class="btn-sm">Lanjutkan laporan</button>`}</div>` : ''}${sourceCard(st)}${formCard(st)}${listCard(st)}</div>`
    }));
    var target = focus && el.querySelector(focus);
    if (target) { target.focus(); if (caret != null) { try { target.setSelectionRange(caret, caret); } catch (e) {} } }
  }

  // ── aksi ──
  function setModel(id) {
    modelId = id; savedMetric = null; openId = null; resetForm();
    period = modelOf(studio.get())?.range || B.DEFAULT_RANGE;
    syncUrl(); render();
  }
  function save() {
    var st = formState(), v = formCheck(st);
    if (v.problems.length) {
      triedSave = true; syncValidation();
      el.querySelector('[data-bi-metric-field="' + v.problems[0].field + '"]')?.focus();
      ui.toast('error', 'Metrik belum valid: ' + v.problems[0].text);
      return;
    }
    var old = editId && findDef(st, editId), me = SH.currentEmail(), at = SH.nowText();
    var rec = { ...(old || { id: B.uid('m'), status: 'Draft', owner: SH.currentAuthName(), custom: true, createdBy: me }), ...draft, ...(question && { sourceId: question.sourceId, sourceTable: question.table }), label: draft.label.trim(), scale: +draft.scale, version: old ? (old.version || 1) + 1 : 1 };
    rec.desc = SH.calcText(rec, id => labelOf(st, id));
    rec.methodNote = autoNote(rec, st);
    rec.history = (old?.history || []).concat({ at: at, from: old ? 'Draft' : '—', to: 'Draft', by: me, note: old ? 'Rumus diubah' : 'Metrik dibuat' });
    if (question && !B.questionMetrics({ ...st, calcs: st.calcs.filter(c => c.id !== rec.id).concat(rec) }, question.base, question).some(m => m.id === rec.id)) {
      ui.toast('error', 'Rumus tidak tersedia untuk tabel ini. Periksa metrik dan tingkat rumusnya.');
      return;
    }
    var ok = studio.update(function (s) {
      var extra = st.measures.filter(m => m.generated && [rec.a, rec.b].includes(m.id) && !s.measures.some(x => x.id === m.id));
      return { ...s, measures: s.measures.concat(extra), calcs: old ? s.calcs.map(c => c.id === rec.id ? rec : c) : s.calcs.concat(rec) };
    });
    if (!ok) return;
    savedMetric = openId = rec.id;
    delete noteDrafts[rec.id];
    resetForm(); formOpen = false; listMsg = ''; searchQ = ''; statusFilter = 'all';
    syncUrl(); render();
    ui.toast('success', 'Metrik "' + rec.label + '" tersimpan sebagai Draft');
    App.success('studio-metric-draft-saved');
    if (question) { el.querySelector('[data-use-question]')?.focus(); return; }
    el.querySelector('[data-bi-metric-id="' + rec.id + '"]')?.scrollIntoView({ block: 'center' });
    el.querySelector('[data-bi-metric-open="' + rec.id + '"]')?.focus({ preventScroll: true });
  }
  /** Ubah status lewat B.setMetricStatus, yang memeriksa hak akses. Catatan metode ikut disimpan. */
  function changeStatus(id, to, entry, done, event) {
    var st = studio.get(), c = findDef(st, id);
    if (!c) return;
    if ((to !== 'Draft' || entry.submitted) && !gateOk(st, c)) { ui.toast('error', 'Lengkapi catatan metode dan perbaiki rumusnya dulu.'); return; }
    if (to === 'Certified' && statusOf(c) !== 'Reviewed') { ui.toast('error', 'Sertifikasi hanya dari status Reviewed.'); return; }
    var note = String(noteOf(c, st)).trim();
    var ok = studio.update(function (s) {
      var next = B.setMetricStatus(s, id, to, { at: SH.nowText(), from: statusOf(c), to: to, ...entry });
      if (next.ok === false) return next;
      ['measures', 'calcs'].forEach(function (cat) { next[cat] = next[cat].map(x => x.id === id ? { ...x, methodNote: note } : x); });
      return next;
    });
    if (!ok) return;
    delete noteDrafts[id];
    render();
    ui.toast('success', 'Metrik "' + c.label + '" ' + done);
    if (event) App.success(event);
  }
  function remove(id) {
    var c = findDef(studio.get(), id);
    if (!c || !isCreator(c)) return;
    var blocked = function () {
      var users = SH.blockingUsers(B, studio.get(), id);
      if (!users.length) return false;
      listMsg = SH.usageMessage('Metrik', c.label, users); render(); ui.toast('error', listMsg);
      return true;
    };
    if (blocked()) return;
    ui.confirm({ title: 'Hapus metrik?', body: h`<span>Metrik <b>${c.label}</b> akan dihapus. Tindakan ini tidak dapat dibatalkan.</span>`, confirmLabel: 'Hapus', danger: true }).then(function (ok) {
      if (!ok || disposed || blocked()) return;
      if (!studio.update(s => ({ ...s, calcs: s.calcs.filter(x => x.id !== id) }))) return;
      listMsg = ''; render(); syncUrl();
      ui.toast('success', 'Metrik "' + c.label + '" dihapus');
    });
  }
  function edit(id) {
    var st = studio.get(), c = findDef(st, id);
    if (!c || !isCreator(c) || statusOf(c) !== 'Draft' || c.submitted) return;
    if (!question && !modelId) { modelId = modelsUsing(st, c)[0]?.id || ''; period = modelOf(st)?.range || period; }
    resetForm();
    draft = { label: c.label, a: c.a, op: c.op, b: c.b, scale: c.scale ?? 1, fmt: c.fmt || 'dec' };
    editId = id; fmtChosen = true; formOpen = true;
    syncUrl(); render();
    el.querySelector('.bi-metric-form')?.scrollIntoView({ block: 'center' });
    el.querySelector('[data-bi-metric-field="a"]')?.focus({ preventScroll: true });
  }

  function onClick(e) {
    var hit = sel => e.target.closest(sel), idOf = name => hit('[data-bi-metric-' + name + ']')?.getAttribute('data-bi-metric-' + name), id;
    if (question && (hit('[data-use-question],[data-bi-step="esthink-bi-question"]') || (resumed && hit('[data-bi-metric-close],[data-return-question]')))) {
      var params = resumed ? { resume: ctx.params.question } : { source: selection.source, table: selection.table };
      if (savedMetric && !hit('[data-return-question],[data-bi-metric-close]')) params.metric = savedMetric;
      App.navigate('esthink-bi-question', params);
      return;
    }
    if (hit('[data-return-report]')) { App.navigate('esthink-bi-builder', { open: reportId }); return; }
    if (hit('[data-bi-metric-other-source]')) { App.navigate('esthink-bi-metric'); return; }
    var step = hit('[data-bi-step]')?.getAttribute('data-bi-step');
    if (step) {
      var active = resumed ? B.draftTable(studio.get(), resumed) : selection;
      if (active && ['esthink-bi-explore', 'esthink-bi-prep'].includes(step)) {
        App.navigate(step, { source: active.source, table: active.table });
      } else App.navigate(step, !modelId ? {} : step === 'esthink-bi-model' ? { open: modelId } : step === 'esthink-bi-explore' ? { model: modelId } : {});
      return;
    }
    if (hit('[data-bi-metric-clear-filter]')) { searchQ = ''; statusFilter = 'all'; render(); return; }
    if ((id = idOf('open'))) { openId = openId === id ? null : id; render(); el.querySelector('[data-bi-metric-open="' + id + '"]')?.focus(); return; }
    if (hit('[data-bi-metric-new],[data-bi-metric-close]')) {
      formOpen = !!hit('[data-bi-metric-new]');
      resetForm(); render();
      el.querySelector(!formOpen ? '[data-bi-metric-new]' : question || modelId ? '[data-bi-metric-field="a"]' : '[data-bi-metric-model]')?.focus();
      return;
    }
    if (hit('[data-bi-metric-save]')) { save(); return; }
    if ((id = idOf('edit'))) { edit(id); return; }
    if ((id = idOf('del'))) { remove(id); return; }
    if ((id = idOf('submit'))) { changeStatus(id, 'Draft', { submitted: true, note: 'Diajukan untuk ditinjau' }, 'diajukan untuk ditinjau', 'studio-metric-submitted'); return; }
    if ((id = idOf('withdraw'))) { changeStatus(id, 'Draft', { note: 'Pengajuan ditarik' }, 'ditarik dari tinjauan'); return; }
    if ((id = idOf('review'))) { changeStatus(id, 'Reviewed', { note: 'Ditinjau' }, 'berstatus Reviewed. Belum dapat dipakai resmi sebelum Certified', 'studio-metric-reviewed'); return; }
    if ((id = idOf('certify'))) { changeStatus(id, 'Certified', { note: 'Disertifikasi' }, 'disertifikasi dan dapat dipakai resmi', 'studio-metric-certified'); return; }
    if ((id = idOf('todraft'))) {
      var c = findDef(studio.get(), id);
      ui.confirm({ title: 'Kembalikan ke Draft?', body: h`<span>Metrik <b>${c.label}</b> tidak dapat dipakai resmi sampai ditinjau dan disertifikasi lagi.</span>`, confirmLabel: 'Kembalikan ke Draft', danger: true })
        .then(function (ok) { if (ok && !disposed) changeStatus(id, 'Draft', { note: 'Dikembalikan ke Draft' }, 'kembali ke Draft'); });
    }
  }
  function onNote(t) {
    var id = t.getAttribute('data-bi-metric-note'), st = studio.get();
    noteDrafts[id] = t.value;
    var ok = gateOk(st, findDef(st, id));
    el.querySelectorAll(['submit', 'review', 'certify'].map(k => '[data-bi-metric-' + k + '="' + id + '"]').join(',')).forEach(function (b) { b.disabled = !ok; });
  }
  function onChange(e) {
    var t = e.target, key = t.getAttribute('data-bi-metric-field');
    if (t.matches('[data-bi-from],[data-bi-to]')) { period = SH.changedPeriod(t, period); syncUrl(); render(); return; }
    if (t.matches('[data-bi-metric-model]')) { setModel(t.value); return; }
    if (t.matches('[data-bi-metric-statusfilter]')) { statusFilter = t.value; render(); return; }
    if (!key || t.tagName !== 'SELECT') return; // kolom ketik ditangani onInput
    draft[key] = t.value; touched[key] = true;
    if (key === 'fmt') fmtChosen = true;
    followFormat(formState());
    // Persen dari pembagian selalu dikali 100; format lain tidak mewarisinya.
    if (draft.op === '/' && draft.fmt === 'pct' && +draft.scale === 1) draft.scale = 100;
    else if (key === 'fmt' && draft.fmt !== 'pct' && +draft.scale === 100) draft.scale = 1;
    render();
  }
  function onInput(e) {
    var t = e.target, key = t.getAttribute('data-bi-metric-field');
    if (t.matches('[data-bi-metric-search]')) { searchQ = t.value; render(); return; }
    if (t.matches('[data-bi-metric-note]')) { onNote(t); return; }
    if (key && t.tagName !== 'SELECT') { draft[key] = t.value; syncValidation(); }
  }
  function onFocusOut(e) {
    var key = e.target.getAttribute('data-bi-metric-field');
    // Kolom kosong yang hanya dilewati belum dianggap salah.
    if (!key || rendering || !String(e.target.value).trim()) return;
    touched[key] = true;
    syncValidation();
  }

  var events = { click: onClick, change: onChange, input: onInput, focusout: onFocusOut };
  Object.keys(events).forEach(function (k) { el.addEventListener(k, events[k]); });
  render();
  return function () {
    disposed = true;
    studio.dispose();
    Object.keys(events).forEach(function (k) { el.removeEventListener(k, events[k]); });
  };
});
