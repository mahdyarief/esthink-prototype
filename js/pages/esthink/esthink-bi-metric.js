// esthink-bi-metric.js — ESTHINK Analytics Studio "Metric Builder" (navId esthink-bi-metric).
// Replaces HEAD StudioPlus.jsx StudioMetricBuilder.
// Tahap metrik: Draft → Reviewed → Certified. Sertifikasi
// hanya oleh Organization Admin yang bukan pembuat metrik; Reviewed wajib ada
// catatan metode + validasi pembagi lolos.
// Hanya Certified yang boleh dipakai rule/alert, report resmi, dan Business Health
// (dinyatakan di detail metrik; penegakan di halaman lain di luar cakupan file ini).
App.page('esthink-bi-metric', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio;
  if (!SH.guardPage(el, 'metric.create', B)) return;
  var canCreate = function () { return !!SH.can('metric.create'); };
  var currentEmail = SH.currentEmail, isCreator = SH.isCreator;

  var studio = SH.createStudio(B, function () { render(); });
  var disposed = false;
  var rendering = false;
  // Pernahkah pengguna mengedit catatan metrik ini? Kunci: catatan yang
  // sengaja dikosongkan harus TETAP kosong (tidak kembali ke catatan lama)
  // dan harus memblokir transisi Reviewed/Certified.
  var noteTouched = {};
  var currentNoteOf = function (c) {
    if (noteTouched[c.id]) return String(noteDrafts[c.id] == null ? '' : noteDrafts[c.id]);
    return noteDrafts[c.id] != null ? noteDrafts[c.id] : (c.methodNote || autoNote(c, studio.get()));
  };
  var draft = { label: '', a: 'pendapatan', op: '/', b: 'pengunjung', scale: 1, fmt: 'idr' };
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
  var model = !question && studio.get().datasets.find(d => d.id === ctx.params?.dataset);
  var period = question?.range || B.readViewParams(ctx.params, []).range || model?.range || B.DEFAULT_RANGE;
  var fixed = model && B.reportTime({ dataset: model.id }, studio.get()) === 'fixed';
  function modelOptions(st) {
    if (question) return B.questionMetrics(st, question.base, question);
    if (!model) return null;
    var fields = B.fieldsOf(model, st.measures, st.calcs);
    return fields.measures.concat(fields.calcs);
  }
  // Hanya operand agregasi yang benar-benar dipakai ikut disimpan bersama rumus.
  function formState() {
    var st = studio.get();
    if (!question) return st;
    var extra = modelOptions(st).filter(m => m.generated && !st.measures.some(x => x.id === m.id));
    return { ...st, measures: st.measures.concat(extra) };
  }
  var options = modelOptions(studio.get());
  var savedMetric = options?.find(m => m.id === ctx.params?.metric)?.id;
  if (options?.length) Object.assign(draft, { a: options[0].id, b: (options[1] || options[0]).id, fmt: 'dec' });
  function syncMetricUrl() {
    var params = { ...(resumed && { question: ctx.params.question }), ...(selection && { source: selection.source, table: selection.table }), ...(model && { dataset: model.id }), ...(savedMetric && { metric: savedMetric }),
      ...(!fixed && B.viewParams({ range: period })) };
    history.replaceState(null, '', '#/esthink-bi-metric?' + new URLSearchParams(params));
  }
  if (selection || resumed) syncMetricUrl();
  function reportParams() {
    if (question) return {};
    var st = studio.get(), metric = savedMetric || draft.a;
    var tables = B.tablesOfMeasure(metric, st.measures, st.calcs);
    var ds = model || st.datasets.find(d => tables.length && tables.every(t => d.tables.includes(t)));
    return { newReport: 1, ...(ds && { dataset: ds.id, metric }), ...(!fixed && B.viewParams({ range: period })) };
  }
  var noteDrafts = {};   // catatan metode per metrik — state lokal, reset saat unmount
  var auditLog = [];     // jejak sesi ini (create/review/certify/revert/delete) — reset saat unmount
  var edgeMsg = '';      // FR-S14: hasil simulasi Edge Box tanpa internet (state sesi)
  var searchQ = '';
  var statusFilter = 'all';
  var listMsg = '';
  var openId = null;     // baris yang detailnya sedang terbuka
  // Datang dari Model Data (dataset tanpa metrik terpilih) berarti hendak membuat metrik.
  var formOpen = !!((question || model) && !savedMetric);
  var touched = {};      // galat formulir baru tampil setelah kolom disentuh atau Simpan ditekan
  var triedSave = false;

  var statusOf = function (c) { return c.status || 'Certified'; };
  var versionOf = function (c) { return c.version || 1; };
  var findDef = function (st, id) { return (st.measures || []).concat(st.calcs || []).find(function (x) { return x.id === id; }) || null; };
  var labelOf = function (st, id) { var d = findDef(st, id); return d ? d.label : id; };
  var nowStr = SH.nowText;
  var logAudit = function (text) { auditLog.unshift({ at: nowStr(), text: text }); };
  var canChangeStatus = function (st, c) {
    if (!c) return false;
    if (isCreator(c)) return true;
    try { return !!(B.canCertify(st, c) && B.canCertify(st, c).ok); } catch (e) { return false; }
  };
  var isModelMeasure = function (m) {
    return !!(m && m.id && String(m.table || '').indexOf('mdl_') === 0);
  };
  var metricIsMeasure = function (st, c) {
    return !!(c && isModelMeasure(c) && !(st.calcs || []).some(function (x) { return x && x.id === c.id; }));
  };
  var findMetric = function (st, id) {
    return (st.calcs || []).find(function (x) { return x && x.id === id; })
      || (st.measures || []).find(function (x) { return x && x.id === id; }) || null;
  };
  var scopeText = function () {
    try {
      var sc = SH.scopeOf();
      if (sc && sc.all === false) {
        var names = (sc.names && sc.names.length ? sc.names : sc.outlets) || [];
        return names.length ? 'outlet akun: ' + names.join(', ') : 'tidak ada outlet dalam cakupan';
      }
    } catch (e) {}
    return 'semua outlet';
  };

  var UNIT_LABEL = { idr: 'Rupiah', pct: 'Persen', int: 'Angka bulat', dec: 'Desimal/rasio', x: 'Rasio (×)', min: 'Menit', hari: 'Hari' };
  var unitOf = function (st, id) { var d = findDef(st, id); return (d && d.fmt) || 'int'; };

  function baseValue(st, id) {
    try {
      var r = B.runQuery({ measures: [id], from: period.from, to: period.to, measureDefs: st.measures, calcDefs: st.calcs });
      return r.rows[0] ? r.rows[0][id] : null;
    } catch (e) { return null; }
  }

  // Periode validasi dapat berubah tanpa mengubah definisi metrik.
  function autoNote(def, st) {
    if (def && !def.op && (def.table || def.col || def.agg)) {
      return 'Metode: metrik Model ' + (def.label || def.id || '') + ' — agregasi ' + (def.agg || 'sum') +
        ' pada kolom ' + (def.col || '—') + '. Cakupan mengikuti filter laporan, ' + scopeText() + '.' +
        ' Status awal Draft; Reviewed setelah catatan metode; Certified hanya dari Reviewed.' +
        ' Hanya Certified yang dapat dipakai untuk rule/alert, report resmi, dan Business Health.';
    }
    var sym = SH.OP_SYMBOL[def.op] || def.op;
    var scaleTxt = (+def.scale !== 1 && def.scale !== '' && def.scale != null) ? ' × ' + def.scale : '';
    var denomTxt = def.op === '/' ? ' Pembagi nol atau kosong menghasilkan N/A.' : '';
    return 'Metode: ' + labelOf(st, def.a) + ' ' + sym + ' ' + labelOf(st, def.b) + scaleTxt +
      '. Cakupan mengikuti filter laporan, ' + scopeText() + '.' + denomTxt +
      ' Satuan hasil: ' + (UNIT_LABEL[def.fmt] || def.fmt || 'Angka bulat') + '.' +
      ' Status awal Draft; Reviewed setelah catatan metode dan validasi pembagi lolos;' +
      ' Certified hanya dari Reviewed. Hanya Certified yang dapat dipakai rule/alert, report resmi, dan Business Health.';
  }

  // Validasi sintaks, satuan, skala, dan pembagi (nol/kosong → N/A).
  // opts.checkLabel=false untuk metrik tersimpan (hindari flag nama sendiri).
  function validateDef(def, st, opts) {
    opts = opts || {};
    var problems = [], at = {};
    var add = function (field, msg) { problems.push(msg); at[msg] = field; };
    var aVal = baseValue(st, def.a), bVal = baseValue(st, def.b);
    var denomOk = def.op !== '/' || (bVal != null && bVal !== 0);
    var scale = Number(def.scale);
    var me = currentEmail();
    if (opts.checkLabel !== false) {
      if (!String(def.label || '').trim()) add('label', 'Nama metrik wajib diisi');
      else if ((st.calcs || []).some(function (c) {
        if (String(c.label || '').toLowerCase() !== String(def.label).trim().toLowerCase()) return false;
        var cb = String(c.createdBy || '').trim().toLowerCase();
        return !(cb && me && cb !== me);
      })) add('label', 'Nama sudah dipakai');
    }
    if (def.a === def.b) add('b', 'Metrik A dan B sama');
    if (!isFinite(scale) || scale <= 0) add('scale', 'Skala harus angka lebih dari 0');
    if (def.op === '/' && !denomOk) add('b', 'Pembagi nol atau kosong: hasil ditampilkan N/A');
    B.metricUnitErrors(def, findDef(st, def.a), findDef(st, def.b), st, add);
    return { problems: problems, at: at, denomOk: denomOk, bVal: bVal, aVal: aVal };
  }

  function historyOf(c) { return Array.isArray(c.history) ? c.history : []; }

  function missingOperands(st, c) {
    var seen = {};
    var visit = function (id) {
      if (id == null || seen[id]) return false;
      seen[id] = true;
      var d = findDef(st, id);
      if (!d) return true;
      if (d.a != null || d.b != null) return visit(d.a) || visit(d.b);
      return false;
    };
    return !!(c && (visit(c.a) || visit(c.b)));
  }
  function usesModelMeasure(st, c) {
    var seen = {};
    var visit = function (id) {
      if (id == null || seen[id]) return false;
      seen[id] = true;
      var d = findDef(st, id);
      if (!d) return false;
      if (isModelMeasure(d)) return true;
      if (d.a != null || d.b != null) return visit(d.a) || visit(d.b);
      return false;
    };
    return isModelMeasure(c) || visit(c.a) || visit(c.b);
  }

  // Transisi status berversi + teraudit lewat kontrak bersama. setMetricStatus
  // menulis status/versi/riwayat ke simpanan bersama tanpa menimpa definisi
  // milik akun lain; penanda reviewed/certified dan catatan metode dilengkapi
  // pada salinan state sesi ini.
  function applyStatusChange(s, id, to, by, note, methodNote) {
    var cat = (s.calcs || []).some(function (x) { return x && x.id === id; }) ? 'calcs' : 'measures';
    var cur = (s[cat] || []).find(function (x) { return x && x.id === id; });
    if (!cur) return s;
    var entry = { at: nowStr(), from: statusOf(cur), to: to, by: by, note: note || '' };
    var next = B.setMetricStatus(s, id, to, entry);
    if (!next || next.ok === false) return next;
    var out = next;
    out[cat] = (next[cat] || []).map(function (x) {
      if (!x || x.id !== id) return x;
      var copy = Object.assign({}, x);
      if (to === 'Reviewed') copy.reviewedBy = by;
      if (to === 'Certified') copy.certifiedBy = by;
      if (to === 'Draft') { delete copy.reviewedBy; delete copy.certifiedBy; }
      if (methodNote !== undefined) copy.methodNote = methodNote;
      return copy;
    });
    return out;
  }

  function render() {
    if (disposed) return;
    if (rendering) return;
    rendering = true;
    try { renderBody(); } finally { rendering = false; }
  }
  // Hasil validasi: dipakai saat menggambar halaman dan saat pengguna mengetik.
  function formCheck(st) {
    var v = validateDef(draft, st);
    var preview = null, r;
    try {
      r = B.runQuery({ measures: ['__preview'], from: period.from, to: period.to, measureDefs: st.measures, calcDefs: st.calcs.concat([Object.assign({ id: '__preview' }, draft)]) });
      preview = r.rows[0] ? r.rows[0]['__preview'] : undefined;
    } catch (e) { preview = undefined; }
    if (preview == null && v.denomOk) { v.problems.push('Hasil tidak bisa dihitung (dimensi tidak cocok)'); v.at[v.problems[v.problems.length - 1]] = 'b'; }
    v.preview = preview;
    v.coverage = r?.mixed ? 'Periode metrik berbeda' : B.coverageLabel(r?.coverage);
    return v;
  }
  function errorOf(v, field) {
    var shown = triedSave || (field === 'label' ? touched.label : Object.keys(touched).some(function (k) { return k !== 'label'; }));
    return shown ? v.problems.filter(function (p) { return v.at[p] === field; }).join(' · ') : '';
  }
  function formStatus(st, v) {
    return h`<span style="font-size:12px;color:var(--text-300)">Contoh hasil (${scopeText()}) · ${v.coverage}</span>
      <span style="font-family:var(--font-mono);font-size:13px;font-weight:700">${v.preview == null ? 'N/A' : B.fmtValue(v.preview, draft.fmt)}</span>
      ${draft.op === '/' ? h`<span data-bi-metric-denom-preview data-valid="${v.denomOk ? 'true' : 'false'}" style="font-size:11.5px;color:${v.denomOk ? 'var(--up)' : 'var(--down)'}">Pembagi (${labelOf(st, draft.b)}): ${v.bVal == null ? 'N/A' : B.fmtValue(v.bVal, unitOf(st, draft.b))}</span>` : ''}`;
  }
  // Update kecil tanpa mengganti seluruh DOM: dipakai saat pengguna mengetik.
  // Hanya teks validasi dan tombol transisi yang diubah.
  // Input aktif tidak disentuh sama sekali — fokus dan kursor aman.
  function syncValidation() {
    if (disposed) return;
    var st = formState();
    var statusBox = el.querySelector('[data-bi-metric-form-status]');
    if (statusBox) {
      var v = formCheck(st);
      statusBox.innerHTML = String(formStatus(st, v));
      el.querySelectorAll('[data-bi-metric-error]').forEach(function (slot) {
        var key = slot.getAttribute('data-bi-metric-error');
        var msg = errorOf(v, key);
        slot.textContent = msg;
        el.querySelector('[data-bi-metric-field="' + key + '"]').setAttribute('aria-invalid', msg ? 'true' : 'false');
      });
    }
    var noteBox = el.querySelector('[data-bi-metric-method-note]');
    if (noteBox) noteBox.textContent = autoNote(draft, st);
  }
  function syncCardButtons(id) {
    var st = formState();
    var c = findMetric(st, id);
    if (!c) return;
    var isMeasureCard = isModelMeasure(c) && !(st.calcs || []).some(function (x) { return x && x.id === id; });
    var vc = isMeasureCard ? { problems: [], denomOk: true } : validateDef(c, st, { checkLabel: false });
    var noteOk = String(currentNoteOf(c) || '').trim().length > 0;
    var gateOk = vc.denomOk && noteOk && vc.problems.length === 0;
    var act = el.querySelector('[data-bi-metric-review="' + id + '"]') || el.querySelector('[data-bi-metric-certify="' + id + '"]');
    if (act) act.disabled = !gateOk;
  }
  function renderBody() {
    var st = formState();
    options = modelOptions(st);
    if (savedMetric && !findDef(st, savedMetric)) savedMetric = null;
    var L = function (id) { return labelOf(st, id); };
    var selOpts = function (cur) { return (options || (st.measures || []).concat(st.calcs || [])).map(function (m) { return h`<option value="${m.id}"${cur === m.id ? h` selected` : ''}>${m.label}</option>`; }); };
    var opOpts = ['/', '*', '+', '-'].map(function (op) { return h`<option value="${op}"${draft.op === op ? h` selected` : ''}>${op}</option>`; });
    var fmtOpts = [['idr', 'Rupiah'], ['pct', 'Persen'], ['int', 'Angka'], ['dec', 'Desimal']].map(function (pair) { return h`<option value="${pair[0]}"${draft.fmt === pair[0] ? h` selected` : ''}>${pair[1]}</option>`; });

    var fv = formOpen ? formCheck(st) : null;
    var slot = function (key) {
      var msg = errorOf(fv, key);
      return h`<div id="bi-metric-${key}-error" data-bi-metric-error="${key}" role="alert" style="font-size:10.5px;line-height:1.4;color:var(--down);min-height:15px;margin-top:3px">${msg}</div>`;
    };
    var fld = function (key, label, tag) {
      return ui.field({ label: label, span: 1, id: 'bi-metric-' + key, control: h`${tag}${slot(key)}` });
    };
    var attrs = function (key, label) {
      return h`id="bi-metric-${key}" aria-label="${label} metrik baru" aria-describedby="bi-metric-${key}-error" aria-invalid="${errorOf(fv, key) ? 'true' : 'false'}" data-bi-metric-field="${key}"`;
    };
    var formCard = !formOpen ? '' : ui.sectionCard({
      title: question ? 'Metrik baru · ' + (B.BI_TABLES[question.base]?.label || question.table) : model ? 'Metrik baru · ' + model.name : 'Metrik baru',
      style: 'gap:0;margin-bottom:10px',
      actions: h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-close>${resumed ? 'Batal' : 'Tutup'}</button>`,
      body: h`<div class="bi-metric-form-grid" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 12px;align-items:start">
        ${fld('label', 'Nama metrik', h`<input ${attrs('label', 'Nama')} value="${draft.label}" placeholder="cth. Rasio harian" class="input">`)}
        ${fld('a', 'Metrik A', h`<select ${attrs('a', 'Metrik A')} class="select">${selOpts(draft.a)}</select>`)}
        ${fld('op', 'Operasi', h`<select ${attrs('op', 'Operasi')} class="select">${opOpts}</select>`)}
        ${fld('b', 'Metrik B', h`<select ${attrs('b', 'Metrik B')} class="select">${selOpts(draft.b)}</select>`)}
        ${fld('scale', 'Skala', h`<input ${attrs('scale', 'Skala')} type="number" value="${draft.scale}" class="input">`)}
        ${fld('fmt', 'Format', h`<select ${attrs('fmt', 'Format')} class="select">${fmtOpts}</select>`)}
      </div>
      <div style="font-size:12px;margin-bottom:12px"><div style="font-weight:600;margin-bottom:4px">Catatan metode (dibuat otomatis)</div><div data-bi-metric-method-note style="background:var(--bg-overlay);border-radius:6px;padding:8px 10px;color:var(--text-200);white-space:pre-wrap;overflow-wrap:anywhere">${autoNote(draft, st)}</div></div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px;color:var(--text-300);margin-bottom:6px">${fixed ? 'Contoh hasil memakai seluruh data karena model tanpa tanggal.' : h`${SH.periodInputs(B, period, false)}<span>dipakai untuk menghitung contoh hasil di bawah.</span>`}</div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="font-size:11px;color:var(--text-300);font-weight:600">Pratinjau</span><span data-bi-metric-form-status role="status" aria-live="polite" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">${formStatus(st, fv)}</span></div><button type="button" class="btn-sm" data-bi-metric-save data-bi-save-btn>${App.icon('Plus', 12)} Simpan sebagai Draft</button></div>`
    });

    var scope = SH.scopeOf();
    var modelMeasures = (st.measures || []).filter(m => !m.generated && isModelMeasure(m));
    var measureIdMap = {};
    modelMeasures.forEach(function (m) { if (m && m.id) measureIdMap[m.id] = true; });
    var calcList = (st.calcs || []).filter(function (c) { return c && c.id && !measureIdMap[c.id]; });
    var allMetrics = modelMeasures.concat(calcList).filter(m => !options || options.some(o => o.id === m.id));
    var counts = { Certified: 0, Reviewed: 0, Draft: 0 };
    allMetrics.forEach(function (c) { var s = statusOf(c); counts[s] = (counts[s] || 0) + 1; });
    var q = String(searchQ || '').trim().toLowerCase();
    var shownMetrics = allMetrics.filter(function (c) {
      if (statusFilter !== 'all' && statusOf(c) !== statusFilter) return false;
      if (!q) return true;
      var hay = [c.label, c.desc, c.id, c.owner, c.ownerEmail, c.methodNote].filter(Boolean).join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    var statusOptions = [['all', 'Semua status'], ['Certified', 'Certified'], ['Reviewed', 'Reviewed'], ['Draft', 'Draft']].map(function (pair) {
      var n = pair[0] === 'all' ? allMetrics.length : (counts[pair[0]] || 0);
      return h`<option value="${pair[0]}"${statusFilter === pair[0] ? ' selected' : ''}>${pair[1]} (${n})</option>`;
    });

    var rows = shownMetrics.map(function (c) {
      var isMeasureCard = !!(c && c.id && measureIdMap[c.id]);
      var status = statusOf(c);
      var cert = status === 'Certified';
      var reviewed = status === 'Reviewed';
      var open = openId === c.id;
      var badge = cert ? h`<span class="badge badge-up" data-bi-metric-status="${c.id}" data-status="Certified">${App.icon('BadgeCheck', 11)} Certified v${versionOf(c)}</span>`
        : reviewed ? h`<span class="badge badge-info" data-bi-metric-status="${c.id}" data-status="Reviewed">${App.icon('ClipboardCheck', 11)} Reviewed v${versionOf(c)}</span>`
        : h`<span class="badge badge-warn" data-bi-metric-status="${c.id}" data-status="Draft">Draft v${versionOf(c)}</span>`;
      var ownerTxt = c.owner || c.ownerEmail || (isMeasureCard ? 'Model Data' : 'Analyst');
      var row = h`<tr><td><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-open="${c.id}" aria-expanded="${open ? 'true' : 'false'}" style="gap:6px;text-align:left;white-space:normal;height:auto;padding:4px 2px">${App.icon(open ? 'ChevronDown' : 'ChevronRight', 12)} <b>${c.label}</b></button></td><td style="font-family:var(--font-mono);font-size:11.5px">${c.desc || '—'}</td><td>${UNIT_LABEL[c.fmt || 'int'] || c.fmt}</td><td>${badge}</td><td>${ownerTxt}</td></tr>`;
      if (!open) return h`<tbody data-bi-metric-kind="${isMeasureCard ? 'measure' : 'metric'}" data-bi-metric-id="${c.id}">${row}</tbody>`;
      var vc = isMeasureCard ? { problems: [], denomOk: true, bVal: null } : validateDef(c, st, { checkLabel: false });
      var noteVal = currentNoteOf(c);
      noteDrafts[c.id] = noteVal;
      var noteOk = String(noteVal || '').trim().length > 0;
      var gateOk = vc.denomOk && noteOk && vc.problems.length === 0;
      var changeOk = canChangeStatus(st, c);
      var cc = B.canCertify(st, c);
      var eligibility = cert
        ? 'Dapat dipakai di rule/alert, report resmi, dan Business Health.'
        : reviewed ? 'Sudah Reviewed — belum dapat dipakai di rule/alert, report resmi, atau Business Health sebelum Certified.'
        : 'Belum dapat dipakai di rule/alert, report resmi, atau Business Health.';
      var actions = '';
      if (status === 'Draft') {
        actions = changeOk
          ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-metric-review="${c.id}"${gateOk ? '' : h` disabled title="Butuh catatan metode dan validasi pembagi lolos"`}>${App.icon('ClipboardCheck', 12)} Tandai Reviewed</button>`
          : h`<span data-bi-metric-owner-note style="font-size:11px;color:var(--text-300)">Hanya pemilik atau peninjau yang dapat menandai Reviewed.</span>`;
      } else if (reviewed) {
        var certAction = cc.ok
          ? h`<button type="button" class="btn-sm" data-bi-metric-certify="${c.id}"${gateOk ? '' : h` disabled title="Butuh catatan metode dan validasi pembagi lolos"`}>${App.icon('BadgeCheck', 12)} Sertifikasi</button>`
          : h`<span data-bi-metric-owner-note style="font-size:11px;color:var(--text-300)">${cc.reason || 'Sertifikasi hanya oleh Organization Admin atau Metric Owner yang bukan pembuat metrik.'}</span>`;
        actions = changeOk
          ? [certAction, h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-todraft="${c.id}">Kembalikan ke Draft</button>`]
          : certAction;
      } else {
        actions = changeOk
          ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-todraft="${c.id}">Ubah ke Draft</button>`
          : '';
      }
      if (!isMeasureCard && isCreator(c) && canCreate()) actions = [actions, h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-del="${c.id}" aria-label="Hapus ${c.label}" style="color:var(--down)">${App.icon('Trash2', 12)}</button>`];
      var hist = historyOf(c).slice().reverse().slice(0, 3).map(function (e) { return h`<div>· ${e.at} — ${e.from} → ${e.to} oleh ${e.by}${e.note ? ' · ' + e.note : ''}</div>`; });
      var noteArea = cert
        ? (c.methodNote ? h`<div data-bi-metric-method="${c.id}" style="font-size:11px;color:var(--text-200);white-space:pre-wrap;margin-bottom:8px">${c.methodNote}</div>` : '')
        : h`<label style="display:block;font-size:11px;color:var(--text-300);margin-bottom:8px">Catatan metode<textarea data-bi-metric-note="${c.id}" rows="3" class="textarea" style="display:block;width:100%;min-height:96px;margin-top:4px" aria-label="Catatan metode ${c.label}" data-bi-note-field="${c.id}">${noteVal}</textarea></label>`;
      var denomLine = (!isMeasureCard && c.op === '/')
        ? h`<div data-bi-metric-denom="${c.id}" data-valid="${vc.denomOk ? 'true' : 'false'}" style="font-size:10.5px;margin-bottom:8px;color:${vc.denomOk ? 'var(--text-300)' : 'var(--down)'}">Validasi pembagi: ${L(c.b)} = ${vc.bVal == null ? 'N/A' : B.fmtValue(vc.bVal, unitOf(st, c.b))} — ${vc.denomOk ? 'lolos' : 'gagal, hasil N/A; tidak dapat Reviewed/Certified'}.</div>`
        : '';
      var probLine = (!isMeasureCard && vc.problems.length) ? h`<div style="font-size:10.5px;color:var(--warn);margin-bottom:8px">${App.icon('AlertTriangle', 11)} ${vc.problems.join(' · ')}</div>` : '';
      var modelNote = '';
      if (!isMeasureCard) {
        if (missingOperands(st, c)) {
          modelNote = h`<div data-bi-metric-model-note="missing" style="font-size:11.5px;line-height:1.5;color:var(--text-200);background:var(--bg-overlay);border-radius:6px;padding:8px 10px;margin-bottom:8px">Metrik dasar dan model untuk metrik ini belum dibagikan ke akun Anda. Minta pemilik membagikan modelnya lewat dashboard agar metrik dapat diperiksa dan disertifikasi.</div>`;
        } else if (isCreator(c) && usesModelMeasure(st, c)) {
          modelNote = h`<div data-bi-metric-model-note="private-model" style="font-size:11.5px;line-height:1.5;color:var(--text-200);background:var(--bg-overlay);border-radius:6px;padding:8px 10px;margin-bottom:8px">Metrik ini memakai metrik dari Model Data buatan sendiri. Data model tidak disalin otomatis; bagikan modelnya dulu lewat dashboard agar akun lain dapat memeriksa dan mensertifikasi metrik ini.</div>`;
        }
      }
      var originLine = isMeasureCard
        ? h`<div data-bi-metric-origin="${c.id}" style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">Metrik dasar dari Model Data — memakai alur Draft → Reviewed → Certified.</div>`
        : '';
      var signers = [reviewed && c.reviewedBy ? 'Reviewed oleh ' + c.reviewedBy : '', cert && c.certifiedBy ? 'Disertifikasi ' + c.certifiedBy : ''].filter(Boolean).join(' · ');
      var signLine = signers ? h`<div style="font-size:11px;color:var(--text-300);margin-bottom:8px">${signers}</div>` : '';
      return h`<tbody data-bi-metric-kind="${isMeasureCard ? 'measure' : 'metric'}" data-bi-metric-id="${c.id}">${row}<tr><td colspan="5"><div data-bi-metric-detail="${c.id}" style="max-width:760px;padding:4px 0 6px">${originLine}<div style="font-size:11px;color:var(--text-200);margin-bottom:8px">${eligibility}</div>${signLine}${denomLine}${probLine}${modelNote}${noteArea}<div data-bi-metric-history="${c.id}" style="font-size:11px;color:var(--text-300);margin-bottom:8px">${hist.length ? hist : 'Jejak: belum ada perubahan.'}</div><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${actions}</div></div></td></tr></tbody>`;
    });
    var listCard = ui.sectionCard({
      style: 'gap:0',
      title: 'Metrik turunan',
      sub: (shownMetrics.length !== allMetrics.length ? shownMetrics.length + ' dari ' : '') + allMetrics.length + ' metrik · ' + (counts.Certified || 0) + ' Certified · ' + (counts.Reviewed || 0) + ' Reviewed · ' + (counts.Draft || 0) + ' Draft',
      body: h`<div class="bi-metric-toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
        ${App.icon('Search', 14)}
        <input type="search" class="input" data-bi-metric-search aria-label="Cari metrik" placeholder="Cari nama atau rumus metrik" value="${searchQ}" style="flex:1 1 200px;min-width:0;max-width:340px">
        <select class="select" data-bi-metric-statusfilter aria-label="Filter status metrik" style="width:auto;min-width:150px">${statusOptions}</select>
        ${(searchQ || statusFilter !== 'all') ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-clear-filter>Reset</button>` : ''}
        <span role="status" aria-live="polite" data-bi-metric-count style="font-size:11.5px;color:var(--text-300)">${shownMetrics.length} dari ${allMetrics.length} metrik</span>
      </div>
      ${listMsg ? h`<div role="alert" data-bi-metric-msg style="margin-bottom:10px;font-size:12px;color:var(--down);display:flex;align-items:flex-start;gap:6px">${App.icon('AlertTriangle', 12)} <span>${listMsg}</span></div>` : ''}
      ${shownMetrics.length
        ? h`<table class="table bi-metric-table" style="width:100%"><thead><tr><th>Nama</th><th>Rumus</th><th>Format</th><th>Status</th><th>Pemilik</th></tr></thead>${rows}</table>`
        : h`<div role="status" data-bi-metric-empty style="font-size:12px;color:var(--text-300);padding:8px 0">Tidak ada metrik yang cocok dengan pencarian atau filter.</div>`}`
    });

    var edgeCard = ui.sectionCard({
      title: 'Paritas Edge (simulasi)',
      sub: 'Metric builder berjalan di Edge Box tanpa internet — 0 byte egress pada langkah ini (simulasi).',
      style: 'gap:0;margin-top:10px',
      body: h`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-gapb-edge-metric>${App.icon('WifiOff', 12)} Jalankan di Edge Box (simulasi)</button><span role="status" aria-live="polite" data-gapb-edge-out style="font-size:12px">${edgeMsg}</span></div>`
    });
    var auditCard = ui.sectionCard({
      title: 'Jejak aktivitas sesi ini',
      sub: 'Daftar ini reset saat halaman ditutup. Riwayat status tiap metrik ada di detail baris metrik.',
      style: 'gap:0;margin-top:10px',
      body: h`<div data-bi-metric-audit style="font-size:12px;color:var(--text-200);display:grid;gap:4px">${auditLog.length ? auditLog.map(function (a) { return h`<div>· ${a.at} — ${a.text}</div>`; }) : h`<div>Belum ada aktivitas pada sesi ini. Buat, tinjau, sertifikasi, kembalikan, atau hapus metrik akan tercatat di sini.</div>`}</div>`
    });

    var ae = document.activeElement;
    var activeField = ae && ae.getAttribute ? ae.getAttribute('data-bi-metric-field') : null;
    var activeNote = ae && ae.getAttribute ? ae.getAttribute('data-bi-metric-note') : null;
    var activeSearch = !!(ae && ae.hasAttribute && ae.hasAttribute('data-bi-metric-search'));
    var activeStatusSel = !!(ae && ae.hasAttribute && ae.hasAttribute('data-bi-metric-statusfilter'));
    var activeStart = ae && ae.selectionStart != null ? ae.selectionStart : null;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Metric Builder',
      domain: 'Analytics Studio',
      subtitle: question ? 'Gabungkan dua metrik dari tabel ini, lalu gunakan hasilnya di Question.' : 'Buat metrik turunan, validasi pembagi dan satuannya, lengkapi catatan metode, lalu Reviewed sebelum Certified',
      actions: h`${resumed ? h`<button type="button" class="btn-sm-outline" data-return-question>Kembali ke Question</button>` : !question && SH.can('dashboard.create') && options?.length ? h`<label style="font-size:12px">Metrik laporan baru <select data-bi-report-metric class="select" style="max-width:210px">${selOpts(savedMetric || draft.a)}</select></label>` : ''}
        ${canCreate() ? h`<button type="button" class="btn-sm" data-bi-metric-new aria-expanded="${formOpen ? 'true' : 'false'}">${App.icon(formOpen ? 'X' : 'Plus', 12)} ${formOpen ? 'Tutup formulir' : 'Metrik turunan baru'}</button>` : ''}`,
      body: h`<div><style>.bi-metric-form-grid .field{min-width:0;gap:2px}.bi-metric-form-grid [data-bi-metric-error]:empty{display:none}.bi-metric-form-grid .input,.bi-metric-form-grid .select{width:100%;min-width:0;max-width:100%}.bi-metric-table tbody tr td{vertical-align:middle}@media (max-width:600px){.bi-metric-form-grid{grid-template-columns:minmax(0,1fr)!important}.bi-metric-toolbar .input,.bi-metric-toolbar .select{width:100%!important;max-width:100%!important;flex:1 1 100%}.bi-metric-table,.bi-metric-table tbody{display:block;width:100%}.bi-metric-table tr{display:flex;flex-wrap:wrap;align-items:center;gap:0 10px}.bi-metric-table td{display:block;min-width:0}.bi-metric-table td:nth-child(-n+2),.bi-metric-table td[colspan]{width:100%}.bi-metric-table thead{display:none}.bi-metric-table tbody{border-bottom:1px solid var(--border-dim);padding:6px 0}.bi-metric-table td{border:0!important;padding:2px 0!important;white-space:normal!important;overflow-wrap:anywhere}}</style>${SH.stepBar(reportParams(), !question && SH.can('dashboard.create') ? { id: 'esthink-bi-builder', label: 'Report Builder', params: reportParams() } : null)}${(!scope || scope.all === false) ? h`<div style="font-size:11.5px;color:var(--text-300);margin:0 0 10px">Akun ini dibatasi pada ${((scope && (scope.names && scope.names.length ? scope.names : scope.outlets)) || []).join(', ') || 'tidak ada outlet'}.</div>` : ''}${question && savedMetric ? h`<div class="card" style="padding:12px;margin-bottom:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
        ${labelOf(st, savedMetric)} tersimpan
        <button type="button" data-use-question class="btn-sm">Gunakan di Question</button>
      </div>` : ''}${formCard}${listCard}${edgeCard}${auditCard}</div>`
    }));
    var restore = null;
    if (activeSearch) { restore = '[data-bi-metric-search]'; }
    else if (activeStatusSel) { restore = '[data-bi-metric-statusfilter]'; }
    else if (activeField) { restore = '[data-bi-metric-field="' + activeField + '"]'; }
    else if (activeNote) { restore = '[data-bi-metric-note="' + activeNote + '"]'; }
    if (restore) {
      var nf = el.querySelector(restore);
      if (nf) { nf.focus(); if (activeStart != null && typeof nf.setSelectionRange === 'function') { try { nf.setSelectionRange(activeStart, activeStart); } catch (e) {} } }
    }
  }

  function onClick(e) {
    var t = e.target;
    if (question && (t.closest('[data-use-question],[data-bi-step="esthink-bi-question"]') ||
        (resumed && t.closest('[data-bi-metric-close],[data-return-question]')))) {
      var params = resumed ? { resume: ctx.params.question } : { source: selection.source, table: selection.table };
      if (savedMetric && !t.closest('[data-return-question],[data-bi-metric-close]')) params.metric = savedMetric;
      App.navigate('esthink-bi-question', params);
      return;
    }
    var stepBtn = t.closest && t.closest('[data-bi-step]');
    if (stepBtn) {
      var stepId = stepBtn.getAttribute('data-bi-step');
      var active = resumed ? B.draftTable(studio.get(), resumed) : selection;
      if (active && ['esthink-bi-explore', 'esthink-bi-prep'].includes(stepId)) {
        App.navigate(stepId, { source: active.source, table: active.table });
      } else App.navigate(stepId, model && stepId === 'esthink-bi-model' ? { open: model.id } : {});
      return;
    }
    if (t.closest && t.closest('[data-bi-metric-clear-filter]')) {
      searchQ = ''; statusFilter = 'all'; render(); return;
    }
    var openBtn = t.closest && t.closest('[data-bi-metric-open]');
    if (openBtn) {
      var oid = openBtn.getAttribute('data-bi-metric-open');
      openId = openId === oid ? null : oid;
      render();
      el.querySelector('[data-bi-metric-open="' + oid + '"]')?.focus();
      return;
    }
    var newBtn = t.closest && t.closest('[data-bi-metric-new],[data-bi-metric-close]');
    if (newBtn) {
      formOpen = newBtn.hasAttribute('data-bi-metric-new') && !formOpen;
      touched = {}; triedSave = false;
      render();
      el.querySelector(formOpen ? '[data-bi-metric-field="label"]' : '[data-bi-metric-new]')?.focus();
      return;
    }
    if (t.closest && t.closest('[data-gapb-edge-metric]')) {
      edgeMsg = 'Metric builder di Edge Box: validasi selesai (simulasi), 0 byte egress. Definisi metrik tidak dikirim ke mana pun.';
      logAudit('Menjalankan metric builder di Edge Box (simulasi, 0 byte egress)');
      render(); App.success('gap-b-edge-metric'); return;
    }
    if (t.closest && t.closest('[data-bi-metric-save]')) {
      if (!canCreate()) { ui.toast('error', 'Akun ini tidak berhak membuat metrik.'); return; }
      var st = formState();
      var v = formCheck(st);
      if (v.problems.length) { triedSave = true; syncValidation(); el.querySelector('[data-bi-metric-field="' + v.at[v.problems[0]] + '"]')?.focus(); ui.toast('error', 'Metrik belum valid: ' + v.problems[0]); return; }
      var rec = Object.assign({}, draft, {
        id: B.uid('m'), scale: +draft.scale,
        ...(question && { sourceId: question.sourceId, sourceTable: question.table }),
        desc: labelOf(st, draft.a) + ' ' + draft.op + ' ' + labelOf(st, draft.b) + (+draft.scale !== 1 ? ' × ' + draft.scale : ''),
        status: 'Draft', version: 1, owner: 'Analyst', custom: true,
        methodNote: autoNote(draft, st),
        history: [{ at: nowStr(), from: '—', to: 'Draft', by: 'Analyst', note: 'Metrik dibuat' }]
      });
      var me = currentEmail();
      if (me) rec.createdBy = me;
      if (question && !B.questionMetrics({ ...st, calcs: st.calcs.concat(rec) }, question.base, question).some(m => m.id === rec.id)) {
        ui.toast('error', 'Rumus tidak tersedia untuk tabel ini. Periksa operand dan tingkat rumus.');
        return;
      }
      var savedNew = studio.update(function (s) {
        var extra = st.measures.filter(m => m.generated && [rec.a, rec.b].includes(m.id) && !s.measures.some(x => x.id === m.id));
        return { ...s, measures: s.measures.concat(extra), calcs: s.calcs.concat(rec) };
      });
      if (!savedNew) return;
      savedMetric = rec.id;
      syncMetricUrl();
      noteDrafts[rec.id] = rec.methodNote;
      delete noteTouched[rec.id];
      listMsg = '';
      draft = Object.assign({}, draft, { label: '' });
      // Tutup formulir dan buka baris baru supaya langkah Reviewed langsung terlihat.
      formOpen = false; touched = {}; triedSave = false;
      openId = rec.id; searchQ = ''; statusFilter = 'all';
      logAudit('Membuat metrik "' + rec.label + '" (Draft v1)');
      render();
      if (question) { el.querySelector('[data-use-question]')?.focus(); return; }
      el.querySelector('[data-bi-metric-id="' + rec.id + '"]')?.scrollIntoView({ block: 'center' });
      el.querySelector('[data-bi-metric-open="' + rec.id + '"]')?.focus({ preventScroll: true });
      App.success('studio-metric-draft-saved');
      ui.toast('success', 'Metrik "' + rec.label + '" tersimpan sebagai Draft');
      return;
    }
    var reviewBtn = t.closest && t.closest('[data-bi-metric-review]');
    if (reviewBtn) {
      if (!canCreate()) { ui.toast('error', 'Akun ini tidak berhak mengajukan metrik.'); return; }
      var rid = reviewBtn.getAttribute('data-bi-metric-review');
      var stR = studio.get();
      var cur = findMetric(stR, rid);
      if (!cur || statusOf(cur) !== 'Draft') return;
      if (!canChangeStatus(stR, cur)) { ui.toast('error', 'Hanya pemilik metrik atau peninjau berhak menandai Reviewed.'); return; }
      var note = String(currentNoteOf(cur) || '').trim();
      var isMeasureR = metricIsMeasure(stR, cur);
      var vc = isMeasureR ? { problems: [], denomOk: true } : validateDef(cur, stR, { checkLabel: false });
      if (!note) { ui.toast('error', 'Catatan metode wajib diisi sebelum Reviewed'); render(); return; }
      if (vc.problems.length) { ui.toast('error', 'Validasi belum lolos: ' + vc.problems[0]); render(); return; }
      var savedReview = studio.update(function (s) { return applyStatusChange(s, rid, 'Reviewed', 'Analyst', 'Catatan metode dilengkapi', note); });
      if (!savedReview) return;
      noteTouched[rid] = false;
      logAudit('Menandai Reviewed metrik "' + cur.label + '" (v' + (versionOf(cur) + 1) + ')');
      render();
      App.success('studio-metric-reviewed');
      ui.toast('success', 'Metrik "' + cur.label + '" berstatus Reviewed — belum dapat dipakai resmi sebelum Certified');
      return;
    }
    var certBtn = t.closest && t.closest('[data-bi-metric-certify]');
    if (certBtn) {
      if (!canCreate()) { ui.toast('error', 'Akun ini tidak berhak mensertifikasi metrik.'); return; }
      var cid = certBtn.getAttribute('data-bi-metric-certify');
      var stC = studio.get();
      var cur2 = findMetric(stC, cid);
      if (!cur2) return;
      if (statusOf(cur2) !== 'Reviewed') { ui.toast('error', 'Sertifikasi hanya dari status Reviewed — metrik ini masih ' + statusOf(cur2)); render(); return; }
      var cc2 = B.canCertify(stC, cur2);
      if (!cc2.ok) {
        listMsg = cc2.reason || ('Akun ini tidak berhak mensertifikasi metrik "' + cur2.label + '".');
        logAudit('Menolak sertifikasi metrik "' + cur2.label + '" — ' + (cc2.reason || 'akun tidak berhak'));
        render();
        ui.toast('error', cc2.reason || 'Akun ini tidak berhak mensertifikasi metrik ini');
        return;
      }
      var note2 = String(currentNoteOf(cur2) || '').trim();
      var isMeasureC = metricIsMeasure(stC, cur2);
      var vc2 = isMeasureC ? { problems: [], denomOk: true } : validateDef(cur2, stC, { checkLabel: false });
      if (!note2) { ui.toast('error', 'Catatan metode wajib diisi sebelum Certified'); render(); return; }
      if (vc2.problems.length) { ui.toast('error', 'Validasi belum lolos: ' + vc2.problems[0]); render(); return; }
      var savedCert = studio.update(function (s) { return applyStatusChange(s, cid, 'Certified', 'Organization Admin', 'Disertifikasi dari Reviewed', note2); });
      if (!savedCert) return;
      noteTouched[cid] = false;
      logAudit('Mensertifikasi metrik "' + cur2.label + '" (Certified v' + (versionOf(cur2) + 1) + ')');
      render();
      App.success('studio-metric-certified');
      ui.toast('success', 'Metrik "' + cur2.label + '" disertifikasi dan dapat dipakai resmi');
      return;
    }
    var draftBtn = t.closest && t.closest('[data-bi-metric-todraft]');
    if (draftBtn) {
      if (!canCreate()) { ui.toast('error', 'Akun ini tidak berhak mengubah status metrik.'); return; }
      var did = draftBtn.getAttribute('data-bi-metric-todraft');
      var stD = studio.get();
      var cur3 = findMetric(stD, did);
      if (!cur3) return;
      if (!canChangeStatus(stD, cur3)) { ui.toast('error', 'Hanya pemilik metrik atau peninjau berhak mengubah status metrik ini.'); return; }
      ui.confirm({
        title: 'Ubah ke Draft?',
        body: h`<span>Metrik <b>${cur3.label}</b> (${statusOf(cur3)}) akan dikembalikan ke Draft dan tidak dapat dipakai resmi sampai disertifikasi ulang.</span>`,
        confirmLabel: 'Ubah ke Draft',
        danger: true
      }).then(function (ok) {
        if (!ok || disposed) return;
        var stNowD = studio.get();
        var hit = findMetric(stNowD, did);
        if (!hit) return;
        if (!canChangeStatus(stNowD, hit)) { ui.toast('error', 'Hanya pemilik metrik atau peninjau berhak mengubah status metrik ini.'); return; }
        var savedDraft = studio.update(function (s) { return applyStatusChange(s, did, 'Draft', hit.owner || 'Analyst', 'Dikembalikan ke Draft'); });
        if (!savedDraft) return;
        logAudit('Mengembalikan metrik "' + hit.label + '" ke Draft (v' + (versionOf(hit) + 1) + ')');
        render();
        ui.toast('success', 'Metrik "' + hit.label + '" kembali ke Draft');
      });
      return;
    }
    var delBtn = t.closest && t.closest('[data-bi-metric-del]');
    if (delBtn) {
      if (!canCreate()) { ui.toast('error', 'Akun ini tidak berhak menghapus metrik.'); return; }
      var xid = delBtn.getAttribute('data-bi-metric-del');
      var stDel = studio.get();
      var cur4 = stDel.calcs.find(function (c) { return c.id === xid; });
      if (!cur4) return;
      if (!isCreator(cur4)) {
        listMsg = 'Metrik "' + (cur4.label || cur4.id) + '" hanya dapat dihapus oleh pembuatnya.';
        logAudit('Menolak hapus metrik "' + (cur4.label || xid) + '" — bukan pembuat');
        render();
        ui.toast('error', listMsg);
        return;
      }
      var users = SH.blockingUsers(B, stDel, xid);
      if (users.length) {
        listMsg = SH.usageMessage('Metrik', cur4.label || cur4.id, users);
        logAudit('Menolak hapus metrik "' + (cur4.label || xid) + '" — masih dipakai');
        render();
        ui.toast('error', listMsg);
        return;
      }
      ui.confirm({
        title: 'Hapus metrik?',
        body: h`<span>Metrik <b>${cur4.label}</b> akan dihapus. Tindakan ini tidak dapat dibatalkan.</span>`,
        confirmLabel: 'Hapus',
        danger: true
      }).then(function (ok) {
        if (!ok || disposed) return;
        var stNow = studio.get();
        var hit4 = stNow.calcs.find(function (c) { return c.id === xid; });
        if (!hit4) return;
        if (!isCreator(hit4)) {
          listMsg = 'Metrik "' + (hit4.label || hit4.id) + '" hanya dapat dihapus oleh pembuatnya.';
          render();
          ui.toast('error', listMsg);
          return;
        }
        var usersNow = SH.blockingUsers(B, stNow, xid);
        if (usersNow.length) {
          listMsg = SH.usageMessage('Metrik', hit4.label || hit4.id, usersNow);
          render();
          ui.toast('error', listMsg);
          return;
        }
        var savedDel = studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.filter(function (c) { return c.id !== xid; }) }); });
        if (!savedDel) return;
        delete noteDrafts[xid]; delete noteTouched[xid];
        listMsg = '';
        logAudit('Menghapus metrik "' + (hit4.label || xid) + '"');
        render();
        ui.toast('success', 'Metrik "' + (hit4.label || xid) + '" dihapus');
      });
      return;
    }
  }
  // Karena render() tidak mengganti elemen aktif saat blur/change dari
  // browser fill, nilai masih ada di state; tidak perlu render ulang di sini.
  function onChange(e) {
    var t = e.target;
    if (t.matches('[data-bi-from],[data-bi-to]')) {
      period = SH.changedPeriod(t, period);
      syncMetricUrl();
      render();
      return;
    }
    if (t.matches('[data-bi-report-metric]')) {
      savedMetric = t.value;
      syncMetricUrl();
      render();
      return;
    }
    var statusSel = t.closest && t.closest('[data-bi-metric-statusfilter]');
    if (statusSel) { statusFilter = statusSel.value || 'all'; render(); return; }
    var noteEl = t.closest && t.closest('[data-bi-metric-note]');
    if (noteEl) { var nid = noteEl.getAttribute('data-bi-metric-note'); noteDrafts[nid] = t.value; noteTouched[nid] = true; syncCardButtons(nid); return; }
    var f = t.closest && t.closest('[data-bi-metric-field]');
    if (!f) return;
    if (f.dataset.biMetricField === 'a' || f.dataset.biMetricField === 'b') { savedMetric = null; syncMetricUrl(); }
    draft[f.getAttribute('data-bi-metric-field')] = f.value;
    touched[f.getAttribute('data-bi-metric-field')] = true;
    // Selects (a/op/b/fmt) mengubah hitungan dan opsi; render penuh aman
    // untuk select karena tidak ada kursor teks yang hilang.
    if (t.tagName === 'SELECT') { render(); }
    return;
  }
  function onInput(e) {
    var t = e.target;
    var searchEl = t.closest && t.closest('[data-bi-metric-search]');
    if (searchEl) { searchQ = t.value; render(); return; }
    var noteEl = t.closest && t.closest('[data-bi-metric-note]');
    if (noteEl) { var nid = noteEl.getAttribute('data-bi-metric-note'); noteDrafts[nid] = t.value; noteTouched[nid] = true; syncCardButtons(nid); return; }
    var f = t.closest && t.closest('[data-bi-metric-field]');
    if (!f) return;
    if (t.tagName === 'SELECT') return; // ditangani onChange
    draft[f.getAttribute('data-bi-metric-field')] = f.value;
    syncValidation();
  }
  function onFocusOut(e) {
    var key = e.target.getAttribute && e.target.getAttribute('data-bi-metric-field');
    if (!key || rendering) return;
    touched[key] = true;
    syncValidation();
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  el.addEventListener('focusout', onFocusOut);
  render();

  return function () {
    disposed = true;
    studio.dispose();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('input', onInput);
    el.removeEventListener('focusout', onFocusOut);
  };
});
