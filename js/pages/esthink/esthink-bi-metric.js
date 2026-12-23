// esthink-bi-metric.js — ESTHINK Analytics Studio "Metric Builder" (navId esthink-bi-metric).
// Replaces HEAD StudioPlus.jsx StudioMetricBuilder.
// Tahap metrik (simulasi lokal): Draft → Reviewed → Certified. Sertifikasi
// hanya oleh Organization Admin yang bukan pembuat metrik; Reviewed wajib ada
// catatan metode + validasi pembagi lolos.
// Hanya Certified yang boleh dipakai rule/alert, report resmi, dan Business Health
// (dinyatakan di kartu; penegakan di halaman lain di luar cakupan file ini).
App.page('esthink-bi-metric', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio;
  if (!SH.guardPage(el, 'metric.create', B)) return;
  var canCreate = function () { return !!SH.can('metric.create'); };
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };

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
  var noteDrafts = {};   // catatan metode per metrik — state lokal, reset saat unmount
  var auditLog = [];     // jejak sesi ini (create/review/certify/revert/delete) — reset saat unmount
  var edgeMsg = '';      // FR-S14: hasil simulasi Edge Box tanpa internet (state sesi)
  var searchQ = '';
  var statusFilter = 'all';
  var listMsg = '';

  var statusOf = function (c) { return c.status || 'Certified'; };
  var versionOf = function (c) { return c.version || 1; };
  var findDef = function (st, id) { return (st.measures || []).concat(st.calcs || []).find(function (x) { return x.id === id; }) || null; };
  var labelOf = function (st, id) { var d = findDef(st, id); return d ? d.label : id; };
  var nowStr = function () { try { return new Date().toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return 'sesi ini'; } };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  var logAudit = function (text) { auditLog.unshift({ at: nowStr(), text: text }); };
  var etOk = function (d) { try { window.dispatchEvent(new CustomEvent('et:success', { detail: d })); } catch (e) {} };
  var currentEmail = function () {
    try {
      var auth = (window.App && window.App.state && window.App.state.auth) || {};
      return String(auth.email || '').trim().toLowerCase();
    } catch (e) { return ''; }
  };
  var isCreator = function (c) {
    var me = currentEmail();
    if (!me || !c) return false;
    var cb = String(c.createdBy || '').trim().toLowerCase();
    var oe = String(c.ownerEmail || '').trim().toLowerCase();
    return (cb && cb === me) || (oe && oe === me);
  };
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
  var blockingUsers = function (st, id) {
    return B.usersOf(st, 'measure', id).filter(function (u) {
      return u.kind === 'dashboard' || u.kind === 'question' || u.kind === 'metric';
    });
  };
  var usageMessage = function (label, users) {
    var groups = { dashboard: [], question: [], metric: [] };
    users.forEach(function (u) { if (groups[u.kind]) groups[u.kind].push(u.name); });
    var parts = [];
    if (groups.dashboard.length) parts.push('Dashboard: ' + groups.dashboard.join(', '));
    if (groups.question.length) parts.push('Question: ' + groups.question.join(', '));
    if (groups.metric.length) parts.push('Metrik turunan: ' + groups.metric.join(', '));
    return 'Metrik "' + label + '" tidak dapat dihapus karena masih dipakai oleh ' + parts.join('; ') + '.';
  };

  var UNIT_LABEL = { idr: 'Rupiah', pct: 'Persen', int: 'Angka bulat', dec: 'Desimal/rasio', x: 'Rasio (×)', min: 'Menit', hari: 'Hari' };
  var unitOf = function (st, id) { var d = findDef(st, id); return (d && d.fmt) || 'int'; };
  var opSym = function (op) { return { '/': '÷', '*': '×', '+': '+', '-': '−' }[op] || op; };

  function baseValue(st, id) {
    try {
      var r = B.runQuery({ measures: [id], from: SH.DEFAULT_RANGE.from, to: SH.DEFAULT_RANGE.to, measureDefs: st.measures, calcDefs: st.calcs });
      return r.rows[0] ? r.rows[0][id] : null;
    } catch (e) { return null; }
  }

  // Catatan metode dibangkitkan otomatis dari definisi. Ini contoh simulasi
  // (data contoh lokal 1–25 Nov, semua outlet), bukan nilai produksi.
  function autoNote(def, st) {
    if (def && !def.op && (def.table || def.col || def.agg)) {
      return 'Metode: ukuran Model ' + (def.label || def.id || '') + ' — agregasi ' + (def.agg || 'sum') +
        ' pada kolom ' + (def.col || '—') + '. Periode contoh 1–25 Nov 2026, ' + scopeText() + ' (data contoh lokal, simulasi).' +
        ' Status awal Draft; Reviewed setelah catatan metode; Certified hanya dari Reviewed.' +
        ' Hanya Certified yang dapat dipakai untuk rule/alert, report resmi, dan Business Health.';
    }
    var sym = opSym(def.op);
    var scaleTxt = (+def.scale !== 1 && def.scale !== '' && def.scale != null) ? ' × ' + def.scale : '';
    var denomTxt = def.op === '/' ? ' Pembagi nol atau kosong menghasilkan N/A.' : '';
    return 'Metode: ' + labelOf(st, def.a) + ' ' + sym + ' ' + labelOf(st, def.b) + scaleTxt +
      '. Periode contoh 1–25 Nov 2026, ' + scopeText() + ' (data contoh lokal, simulasi).' + denomTxt +
      ' Satuan hasil: ' + (UNIT_LABEL[def.fmt] || def.fmt || 'Angka bulat') + '.' +
      ' Status awal Draft; Reviewed setelah catatan metode dan validasi pembagi lolos;' +
      ' Certified hanya dari Reviewed. Hanya Certified yang dapat dipakai rule/alert, report resmi, dan Business Health.';
  }

  // Validasi sintaks, satuan, skala, dan pembagi (nol/kosong → N/A).
  // opts.checkLabel=false untuk metrik tersimpan (hindari flag nama sendiri).
  function validateDef(def, st, opts) {
    opts = opts || {};
    var problems = [];
    var aVal = baseValue(st, def.a), bVal = baseValue(st, def.b);
    var unitA = unitOf(st, def.a), unitB = unitOf(st, def.b);
    var denomOk = def.op !== '/' || (bVal != null && bVal !== 0);
    var scale = Number(def.scale);
    var me = currentEmail();
    if (opts.checkLabel !== false) {
      if (!String(def.label || '').trim()) problems.push('Nama metrik wajib diisi');
      else if ((st.calcs || []).some(function (c) {
        if (String(c.label || '').toLowerCase() !== String(def.label).trim().toLowerCase()) return false;
        var cb = String(c.createdBy || '').trim().toLowerCase();
        return !(cb && me && cb !== me);
      })) problems.push('Nama sudah dipakai');
    }
    if (def.a === def.b) problems.push('Ukuran A dan B sama');
    if (!isFinite(scale) || scale <= 0) problems.push('Skala harus angka lebih dari 0');
    if (def.op === '/' && !denomOk) problems.push('Pembagi nol atau kosong: hasil ditampilkan N/A');
    if ((def.op === '+' || def.op === '-') && unitA !== unitB) problems.push('Satuan A dan B tidak sama untuk tambah/kurang (' + (UNIT_LABEL[unitA] || unitA) + ' vs ' + (UNIT_LABEL[unitB] || unitB) + ')');
    if (def.op === '/' && unitA === unitB && def.fmt === 'idr') problems.push('Membagi dua nilai Rupiah menghasilkan rasio — pilih format Persen atau Desimal');
    if (def.op === '*' && unitA === 'idr' && unitB === 'idr') problems.push('Perkalian dua Rupiah tidak valid satuannya');
    if (def.op === '/' && def.fmt === 'pct' && scale !== 100) problems.push('Format Persen untuk rasio butuh skala 100');
    return { problems: problems, denomOk: denomOk, bVal: bVal, aVal: aVal };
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
  // Update kecil tanpa mengganti seluruh DOM: dipakai saat pengguna mengetik.
  // Hanya teks validasi, tombol Simpan, dan tombol transisi yang diubah.
  // Input aktif tidak disentuh sama sekali — fokus dan kursor aman.
  function syncValidation() {
    if (disposed) return;
    var st = studio.get();
    var v = validateDef(draft, st);
    var problems = v.problems.slice();
    var preview = null;
    try {
      var r = B.runQuery({ measures: ['__preview'], from: SH.DEFAULT_RANGE.from, to: SH.DEFAULT_RANGE.to, measureDefs: st.measures, calcDefs: st.calcs.concat([Object.assign({ id: '__preview' }, draft)]) });
      preview = r.rows[0] ? r.rows[0]['__preview'] : undefined;
    } catch (e) { preview = undefined; }
    if (preview == null && v.denomOk) problems.push('Hasil tidak bisa dihitung (dimensi tidak cocok)');
    var statusBox = el.querySelector('[data-bi-metric-form-status]');
    if (statusBox) {
      statusBox.innerHTML = '<span style="font-size:12px;color:var(--text-300)">Hasil validasi (1–25 Nov, ' + esc(scopeText()) + '):</span>' +
        '<span style="font-family:var(--font-mono);font-size:13px;font-weight:700">' + esc(preview == null ? 'N/A' : B.fmtValue(preview, draft.fmt)) + '</span>' +
        (draft.op === '/' ? '<span data-bi-metric-denom-preview data-valid="' + (v.denomOk ? 'true' : 'false') + '" style="font-size:11.5px;color:' + (v.denomOk ? 'var(--up)' : 'var(--down)') + '">Pembagi (' + esc(labelOf(st, draft.b)) + '): ' + esc(v.bVal == null ? 'N/A' : B.fmtValue(v.bVal, unitOf(st, draft.b))) + '</span>' : '') +
        (problems.length ? '<span style="font-size:11.5px;color:var(--warn)">' + esc(problems.join(' \u00b7 ')) + '</span>' : '') +
        '<button type="button" class="btn-sm" data-bi-metric-save data-bi-save-btn style="margin-left:auto"' + (problems.length ? ' disabled' : '') + '>Simpan sebagai Draft</button>';
    }
    var noteBox = el.querySelector('[data-bi-metric-method-note]');
    if (noteBox) noteBox.textContent = autoNote(draft, st);
  }
  function syncCardButtons(id) {
    var st = studio.get();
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
    var st = studio.get();
    var L = function (id) { return labelOf(st, id); };
    var preview = null;
    try {
      var r = B.runQuery({ measures: ['__preview'], from: SH.DEFAULT_RANGE.from, to: SH.DEFAULT_RANGE.to, measureDefs: st.measures, calcDefs: st.calcs.concat([Object.assign({ id: '__preview' }, draft)]) });
      preview = r.rows[0] ? r.rows[0]['__preview'] : undefined;
    } catch (e) { preview = undefined; }
    var v = validateDef(draft, st);
    var problems = v.problems.slice();
    if (preview == null && v.denomOk) problems.push('Hasil tidak bisa dihitung (dimensi tidak cocok)');
    var previewTxt = preview == null ? 'N/A' : B.fmtValue(preview, draft.fmt);

    var selOpts = function (cur) { return (st.measures || []).concat(st.calcs || []).map(function (m) { return h`<option value="${m.id}"${cur === m.id ? h` selected` : ''}>${m.label}</option>`; }); };
    var opOpts = ['/', '*', '+', '-'].map(function (op) { return h`<option value="${op}"${draft.op === op ? h` selected` : ''}>${op}</option>`; });
    var fmtOpts = [['idr', 'Rupiah'], ['pct', 'Persen'], ['int', 'Angka'], ['dec', 'Desimal']].map(function (pair) { return h`<option value="${pair[0]}"${draft.fmt === pair[0] ? h` selected` : ''}>${pair[1]}</option>`; });

    var formCard = ui.sectionCard({
      title: 'Metrik baru',
      body: h`<div class="bi-metric-form-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0 10px;align-items:start">
        ${ui.field({ label: 'Nama metrik', span: 1, id: 'bi-metric-label', control: h`<input id="bi-metric-label" aria-label="Nama metrik baru" data-bi-metric-field="label" value="${draft.label}" placeholder="cth. Pendapatan per staf" class="input">` })}
        ${ui.field({ label: 'Ukuran A', span: 1, id: 'bi-metric-a', control: h`<select id="bi-metric-a" aria-label="Ukuran A metrik baru" data-bi-metric-field="a" class="select">${selOpts(draft.a)}</select>` })}
        ${ui.field({ label: 'Operasi', span: 1, id: 'bi-metric-op', control: h`<select id="bi-metric-op" aria-label="Operasi metrik baru" data-bi-metric-field="op" class="select">${opOpts}</select>` })}
        ${ui.field({ label: 'Ukuran B', span: 1, id: 'bi-metric-b', control: h`<select id="bi-metric-b" aria-label="Ukuran B metrik baru" data-bi-metric-field="b" class="select">${selOpts(draft.b)}</select>` })}
        ${ui.field({ label: 'Skala', span: 1, id: 'bi-metric-scale', control: h`<input id="bi-metric-scale" aria-label="Skala metrik baru" data-bi-metric-field="scale" type="number" value="${draft.scale}" class="input">` })}
        ${ui.field({ label: 'Format', span: 1, id: 'bi-metric-fmt', control: h`<select id="bi-metric-fmt" aria-label="Format metrik baru" data-bi-metric-field="fmt" class="select">${fmtOpts}</select>` })}
      </div>
      <div style="font-size:12px;margin-bottom:10px"><div style="font-weight:600;margin-bottom:4px">Catatan metode (dibangkitkan otomatis, contoh simulasi)</div><div data-bi-metric-method-note style="background:var(--bg-overlay);border-radius:6px;padding:8px 10px;color:var(--text-200);white-space:pre-wrap">${autoNote(draft, st)}</div></div>
      <div data-bi-metric-form-status style="display:flex;align-items:center;gap:10px;flex-wrap:wrap" role="status" aria-live="polite">
        <span style="font-size:12px;color:var(--text-300)">Hasil validasi (1–25 Nov, ${scopeText()}):</span>
        <span style="font-family:var(--font-mono);font-size:13px;font-weight:700">${previewTxt}</span>
        ${draft.op === '/' ? h`<span data-bi-metric-denom-preview data-valid="${v.denomOk ? 'true' : 'false'}" style="font-size:11.5px;color:${v.denomOk ? 'var(--up)' : 'var(--down)'}">Pembagi (${L(draft.b)}): ${v.bVal == null ? 'N/A' : B.fmtValue(v.bVal, unitOf(st, draft.b))}</span>` : ''}
        ${problems.length ? h`<span style="font-size:11.5px;color:var(--warn)">${icon('AlertTriangle', 12)} ${problems.join(' · ')}</span>` : ''}
        <button type="button" class="btn-sm" data-bi-metric-save data-bi-save-btn style="margin-left:auto"${problems.length ? h` disabled` : ''}>${icon('Plus', 12)} Simpan sebagai Draft</button>
      </div>`
    });

    var scope = SH.scopeOf();
    var modelMeasures = (st.measures || []).filter(isModelMeasure);
    var measureIdMap = {};
    modelMeasures.forEach(function (m) { if (m && m.id) measureIdMap[m.id] = true; });
    var calcList = (st.calcs || []).filter(function (c) { return c && c.id && !measureIdMap[c.id]; });
    var allMetrics = modelMeasures.concat(calcList);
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

    var cards = shownMetrics.map(function (c) {
      var isMeasureCard = !!(c && c.id && measureIdMap[c.id]);
      var status = statusOf(c);
      var cert = status === 'Certified';
      var reviewed = status === 'Reviewed';
      var vc = isMeasureCard ? { problems: [], denomOk: true, bVal: null } : validateDef(c, st, { checkLabel: false });
      var noteVal = currentNoteOf(c);
      noteDrafts[c.id] = noteVal;
      var noteOk = String(noteVal || '').trim().length > 0;
      var gateOk = vc.denomOk && noteOk && vc.problems.length === 0;
      var changeOk = canChangeStatus(st, c);
      var cc = B.canCertify(st, c);
      var badge = cert ? h`<span class="badge badge-up" data-bi-metric-status="${c.id}" data-status="Certified">${icon('BadgeCheck', 11)} Certified v${versionOf(c)}</span>`
        : reviewed ? h`<span class="badge badge-info" data-bi-metric-status="${c.id}" data-status="Reviewed">${icon('ClipboardCheck', 11)} Reviewed v${versionOf(c)}</span>`
        : h`<span class="badge badge-warn" data-bi-metric-status="${c.id}" data-status="Draft">Draft v${versionOf(c)}</span>`;
      var eligibility = cert
        ? 'Dapat dipakai di rule/alert, report resmi, dan Business Health.'
        : reviewed ? 'Sudah Reviewed — belum dapat dipakai di rule/alert, report resmi, atau Business Health sebelum Certified.'
        : 'Belum dapat dipakai di rule/alert, report resmi, atau Business Health.';
      var actions = '';
      if (status === 'Draft') {
        actions = changeOk
          ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-metric-review="${c.id}"${gateOk ? '' : h` disabled title="Butuh catatan metode dan validasi pembagi lolos"`}>${icon('ClipboardCheck', 12)} Tandai Reviewed</button>`
          : h`<span data-bi-metric-owner-note style="font-size:11px;color:var(--text-300)">Hanya pemilik atau peninjau yang dapat menandai Reviewed.</span>`;
      } else if (reviewed) {
        var certAction = cc.ok
          ? h`<button type="button" class="btn-sm" data-bi-metric-certify="${c.id}"${gateOk ? '' : h` disabled title="Butuh catatan metode dan validasi pembagi lolos"`}>${icon('BadgeCheck', 12)} Sertifikasi</button>`
          : h`<span data-bi-metric-owner-note style="font-size:11px;color:var(--text-300)">${cc.reason || 'Sertifikasi hanya oleh Organization Admin atau Metric Owner yang bukan pembuat metrik.'}</span>`;
        actions = changeOk
          ? [certAction, h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-todraft="${c.id}">Kembalikan ke Draft</button>`]
          : certAction;
      } else {
        actions = changeOk
          ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-todraft="${c.id}">Ubah ke Draft</button>`
          : '';
      }
      if (!isMeasureCard && isCreator(c) && canCreate()) actions = [actions, h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-del="${c.id}" aria-label="Hapus ${c.label}" style="color:var(--down)">${icon('Trash2', 12)}</button>`];
      var hist = historyOf(c).slice().reverse().slice(0, 3).map(function (e) { return h`<div>· ${e.at} — ${e.from} → ${e.to} oleh ${e.by}${e.note ? ' · ' + e.note : ''}</div>`; });
      var noteArea = cert
        ? (c.methodNote ? h`<div data-bi-metric-method="${c.id}" style="font-size:11px;color:var(--text-200);white-space:pre-wrap;margin-bottom:8px">${c.methodNote}</div>` : '')
        : h`<label style="display:block;font-size:11px;color:var(--text-300);margin-bottom:8px">Catatan metode<textarea data-bi-metric-note="${c.id}" rows="3" class="input" style="width:100%;margin-top:4px" aria-label="Catatan metode ${c.label}" data-bi-note-field="${c.id}">${noteVal}</textarea></label>`;
      var denomLine = (!isMeasureCard && c.op === '/')
        ? h`<div data-bi-metric-denom="${c.id}" data-valid="${vc.denomOk ? 'true' : 'false'}" style="font-size:10.5px;margin-bottom:8px;color:${vc.denomOk ? 'var(--text-300)' : 'var(--down)'}">Validasi pembagi: ${L(c.b)} = ${vc.bVal == null ? 'N/A' : B.fmtValue(vc.bVal, unitOf(st, c.b))} — ${vc.denomOk ? 'lolos' : 'gagal, hasil N/A; tidak dapat Reviewed/Certified'}.</div>`
        : '';
      var probLine = (!isMeasureCard && vc.problems.length) ? h`<div style="font-size:10.5px;color:var(--warn);margin-bottom:8px">${icon('AlertTriangle', 11)} ${vc.problems.join(' · ')}</div>` : '';
      var modelNote = '';
      if (!isMeasureCard) {
        if (missingOperands(st, c)) {
          modelNote = h`<div data-bi-metric-model-note="missing" style="font-size:11.5px;line-height:1.5;color:var(--text-200);background:var(--bg-overlay);border-radius:6px;padding:8px 10px;margin-bottom:8px">Ukuran dasar dan model untuk metrik ini belum dibagikan ke akun Anda. Minta pemilik membagikan modelnya lewat dashboard agar metrik dapat diperiksa dan disertifikasi.</div>`;
        } else if (isCreator(c) && usesModelMeasure(st, c)) {
          modelNote = h`<div data-bi-metric-model-note="private-model" style="font-size:11.5px;line-height:1.5;color:var(--text-200);background:var(--bg-overlay);border-radius:6px;padding:8px 10px;margin-bottom:8px">Metrik ini memakai ukuran dari Model Data buatan sendiri. Data model tidak disalin otomatis; bagikan modelnya dulu lewat dashboard agar akun lain dapat memeriksa dan mensertifikasi metrik ini.</div>`;
        }
      }
      var originLine = isMeasureCard
        ? h`<div data-bi-metric-origin="${c.id}" style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">Ukuran dari Model Data — memakai alur Draft → Reviewed → Certified.</div>`
        : '';
      var ownerTxt = c.owner || c.ownerEmail || (isMeasureCard ? 'Model Data' : 'Analyst');
      return h`<div class="card px-[13px] py-[13px]" data-bi-metric-kind="${isMeasureCard ? 'measure' : 'metric'}" data-bi-metric-id="${c.id}" style="border-top:3px solid ${cert ? 'var(--up)' : reviewed ? 'var(--cyan)' : 'var(--warn)'}"><div style="display:flex;flex-direction:row;align-items:center;gap:6px"><b style="font-size:13px;flex:1">${c.label}</b>${badge}</div><div style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-200);margin:4px 0 8px">${c.desc || ''}</div>${originLine}<div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">Pemilik: ${ownerTxt}${reviewed && c.reviewedBy ? ' · Reviewed oleh ' + c.reviewedBy : ''}${cert && c.certifiedBy ? ' · disertifikasi ' + c.certifiedBy : ''}</div><div style="font-size:10.5px;color:var(--text-200);margin-bottom:8px">${eligibility}</div>${denomLine}${probLine}${modelNote}${noteArea}<div data-bi-metric-history="${c.id}" style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">${hist.length ? hist : 'Jejak: belum ada perubahan tercatat pada sesi lokal ini.'}</div><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${actions}</div></div>`;
    });
    var listCard = ui.sectionCard({
      title: 'Metrik turunan',
      sub: (shownMetrics.length !== allMetrics.length ? shownMetrics.length + ' dari ' : '') + allMetrics.length + ' metrik · ' + (counts.Certified || 0) + ' Certified · ' + (counts.Reviewed || 0) + ' Reviewed · ' + (counts.Draft || 0) + ' Draft',
      style: 'margin-top:14px',
      body: h`<div class="bi-metric-toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
        ${icon('Search', 14)}
        <input type="search" class="input" data-bi-metric-search aria-label="Cari metrik" placeholder="Cari nama atau rumus metrik" value="${searchQ}" style="flex:1 1 200px;min-width:0;max-width:340px">
        <select class="select" data-bi-metric-statusfilter aria-label="Filter status metrik" style="width:auto;min-width:150px">${statusOptions}</select>
        ${(searchQ || statusFilter !== 'all') ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-clear-filter>Reset</button>` : ''}
        <span role="status" aria-live="polite" data-bi-metric-count style="font-size:11.5px;color:var(--text-300)">${shownMetrics.length} dari ${allMetrics.length} metrik</span>
      </div>
      ${listMsg ? h`<div role="alert" data-bi-metric-msg style="margin-bottom:10px;font-size:12px;color:var(--down);display:flex;align-items:flex-start;gap:6px">${icon('AlertTriangle', 12)} <span>${listMsg}</span></div>` : ''}
      ${shownMetrics.length
        ? h`<div class="bi-metric-card-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">${cards}</div>`
        : h`<div role="status" data-bi-metric-empty style="font-size:12px;color:var(--text-300);padding:8px 0">Tidak ada metrik yang cocok dengan pencarian atau filter.</div>`}`
    });

    var edgeCard = ui.sectionCard({
      title: 'Paritas Edge (FR-S14 · simulasi)',
      sub: 'Metric builder berjalan di Edge Box tanpa internet — 0 byte egress pada langkah ini (simulasi).',
      style: 'margin-top:14px',
      body: h`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-gapb-edge-metric>${icon('WifiOff', 12)} Jalankan di Edge Box (simulasi)</button><span role="status" aria-live="polite" data-gapb-edge-out style="font-size:12px">${edgeMsg}</span></div>`
    });
    var auditCard = ui.sectionCard({
      title: 'Jejak aktivitas sesi ini',
      sub: 'Simulasi lokal — daftar ini reset saat halaman ditutup. Riwayat status per metrik tersimpan di kartu metrik (versi + jejak).',
      style: 'margin-top:14px',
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
      subtitle: 'Buat metrik turunan, validasi pembagi dan satuannya, lengkapi catatan metode, lalu Reviewed sebelum Certified',
      actions: SH.can('dashboard.create')
        ? h`<a href="#/esthink-bi-builder" class="btn-sm" data-bi-next-step="esthink-bi-builder" aria-label="Langkah berikutnya: Report Builder">${icon('ArrowRight', 12)} Langkah berikutnya: Report Builder</a>`
        : '',
      body: h`<div><style>@media (max-width:600px){.bi-metric-form-grid{grid-template-columns:1fr!important}.bi-metric-form-grid .field{min-width:0}.bi-metric-form-grid .input,.bi-metric-form-grid .select{width:100%;min-width:0;max-width:100%}.bi-metric-toolbar .input,.bi-metric-toolbar .select{width:100%!important;max-width:100%!important;flex:1 1 100%}.bi-metric-card-grid{grid-template-columns:1fr!important}[data-bi-metric-method-note]{overflow-wrap:anywhere}</style>${SH.stepBar(3)}${ui.inlineNotice({ tone: 'info', body: h`Metrik baru berstatus <b>Draft</b>. Alur: Draft → <b>Reviewed</b> (butuh catatan metode + validasi pembagi lolos) → <b>Certified</b>. Sertifikasi hanya oleh <b>Organization Admin</b> atau <b>Metric Owner</b> yang bukan pembuat metrik. Hanya <b>Certified</b> yang dapat dipakai untuk rule/alert, report resmi, dan Business Health.${(!scope || scope.all === false) ? h` Akun ini dibatasi pada ${((scope && (scope.names && scope.names.length ? scope.names : scope.outlets)) || []).join(', ') || 'tidak ada outlet'}.` : ''}` })}<div style="height:14px"></div>${formCard}${listCard}${edgeCard}${auditCard}</div>`
    }));
    var restore = null, restoreVal = null;
    if (activeSearch) { restore = '[data-bi-metric-search]'; }
    else if (activeStatusSel) { restore = '[data-bi-metric-statusfilter]'; }
    else if (activeField) { restore = '[data-bi-metric-field="' + activeField + '"]'; }
    else if (activeNote) { restore = '[data-bi-metric-note="' + activeNote + '"]'; }
    if (restore) {
      var nf = el.querySelector(restore);
      if (nf) { nf.focus(); if (activeStart != null && typeof nf.setSelectionRange === 'function') { try { nf.setSelectionRange(activeStart, activeStart); } catch (e) {} } }
    }
    void restoreVal;
  }

  function onClick(e) {
    var t = e.target;
    var stepBtn = t.closest && t.closest('[data-bi-step]');
    if (stepBtn) {
      var stepId = stepBtn.getAttribute('data-bi-step');
      var stepTab = stepBtn.getAttribute('data-bi-step-tab');
      if (ctx.navigate) ctx.navigate(stepId, stepTab ? { _tab: stepTab } : undefined);
      else App.navigate(stepId, stepTab ? { _tab: stepTab } : undefined);
      return;
    }
    if (t.closest && t.closest('[data-bi-metric-clear-filter]')) {
      searchQ = ''; statusFilter = 'all'; render(); return;
    }
    if (t.closest && t.closest('[data-gapb-edge-metric]')) {
      edgeMsg = 'Metric builder di Edge Box: validasi selesai (simulasi), 0 byte egress. Definisi metrik tidak dikirim ke mana pun.';
      logAudit('Menjalankan metric builder di Edge Box (simulasi, 0 byte egress)');
      render(); etOk('gap-b-edge-metric'); return;
    }
    if (t.closest && t.closest('[data-bi-metric-save]')) {
      if (!canCreate()) { ui.toast('error', 'Akun ini tidak berhak membuat metrik.'); return; }
      var st = studio.get();
      var v = validateDef(draft, st);
      if (v.problems.length) { ui.toast('error', 'Metrik belum valid: ' + v.problems[0]); return; }
      var rec = Object.assign({}, draft, {
        id: B.uid('m'), scale: +draft.scale,
        desc: labelOf(st, draft.a) + ' ' + draft.op + ' ' + labelOf(st, draft.b) + (+draft.scale !== 1 ? ' × ' + draft.scale : ''),
        status: 'Draft', version: 1, owner: 'Analyst', custom: true,
        methodNote: autoNote(draft, st),
        history: [{ at: nowStr(), from: '—', to: 'Draft', by: 'Analyst', note: 'Metrik dibuat' }]
      });
      var me = currentEmail();
      if (me) rec.createdBy = me;
      var savedNew = studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.concat([rec]) }); });
      if (!savedNew) return;
      noteDrafts[rec.id] = rec.methodNote;
      delete noteTouched[rec.id];
      listMsg = '';
      draft = Object.assign({}, draft, { label: '' });
      logAudit('Membuat metrik "' + rec.label + '" (Draft v1)');
      render();
      etOk('studio-metric-draft-saved');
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
      etOk('studio-metric-reviewed');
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
      etOk('studio-metric-certified');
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
      var users = blockingUsers(stDel, xid);
      if (users.length) {
        listMsg = usageMessage(cur4.label || cur4.id, users);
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
        var usersNow = blockingUsers(stNow, xid);
        if (usersNow.length) {
          listMsg = usageMessage(hit4.label || hit4.id, usersNow);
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
    var statusSel = t.closest && t.closest('[data-bi-metric-statusfilter]');
    if (statusSel) { statusFilter = statusSel.value || 'all'; render(); return; }
    var noteEl = t.closest && t.closest('[data-bi-metric-note]');
    if (noteEl) { var nid = noteEl.getAttribute('data-bi-metric-note'); noteDrafts[nid] = t.value; noteTouched[nid] = true; syncCardButtons(nid); return; }
    var f = t.closest && t.closest('[data-bi-metric-field]');
    if (!f) return;
    draft[f.getAttribute('data-bi-metric-field')] = f.value;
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

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  render();

  return function () {
    disposed = true;
    studio.dispose();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('input', onInput);
  };
});
