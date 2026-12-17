// esthink-bi-metric.js — ESTHINK Analytics Studio "Metric Builder" (navId esthink-bi-metric).
// Replaces HEAD StudioPlus.jsx StudioMetricBuilder.
// Tahap metrik (simulasi lokal): Draft → Reviewed → Certified. Editor tidak bisa
// langsung mensertifikasi: Reviewed wajib ada catatan metode + validasi pembagi lolos.
// Hanya Certified yang boleh dipakai rule/alert, report resmi, dan Business Health
// (dinyatakan di kartu; penegakan di halaman lain di luar cakupan file ini).
App.page('esthink-bi-metric', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio;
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

  var statusOf = function (c) { return c.status || 'Certified'; };
  var versionOf = function (c) { return c.version || 1; };
  var findDef = function (st, id) { return (st.measures || []).concat(st.calcs || []).find(function (x) { return x.id === id; }) || null; };
  var labelOf = function (st, id) { var d = findDef(st, id); return d ? d.label : id; };
  var nowStr = function () { try { return new Date().toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return 'sesi ini'; } };
  var logAudit = function (text) { auditLog.unshift({ at: nowStr(), text: text }); };
  var etOk = function (d) { try { window.dispatchEvent(new CustomEvent('et:success', { detail: d })); } catch (e) {} };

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
    var sym = opSym(def.op);
    var scaleTxt = (+def.scale !== 1 && def.scale !== '' && def.scale != null) ? ' × ' + def.scale : '';
    var denomTxt = def.op === '/' ? ' Pembagi nol atau kosong menghasilkan N/A.' : '';
    return 'Metode: ' + labelOf(st, def.a) + ' ' + sym + ' ' + labelOf(st, def.b) + scaleTxt +
      '. Periode contoh 1–25 Nov 2026, semua outlet (data contoh lokal, simulasi).' + denomTxt +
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
    if (opts.checkLabel !== false) {
      if (!String(def.label || '').trim()) problems.push('Nama metrik wajib diisi');
      else if ((st.calcs || []).some(function (c) { return c.label.toLowerCase() === String(def.label).trim().toLowerCase(); })) problems.push('Nama sudah dipakai');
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

  // Transisi status berversi + teraudit di record metrik itu saja.
  // Definisi global (a/op/b/scale/fmt) tidak diubah. Label peran mengikuti
  // konvensi lama ('Analyst' / 'Metric Owner') sebagai simulasi lokal —
  // kebijakan Metric Owner final belum diasumsikan/diterapkan di sini.
  function transition(c, to, by, note) {
    var from = statusOf(c);
    var entry = { at: nowStr(), from: from, to: to, by: by, note: note || '' };
    var next = Object.assign({}, c, {
      status: to,
      version: versionOf(c) + 1,
      history: historyOf(c).concat([entry])
    });
    if (to === 'Reviewed') next.reviewedBy = by;
    if (to === 'Draft') { next.reviewedBy = undefined; next.certifiedBy = undefined; }
    if (to === 'Certified') next.certifiedBy = by;
    return next;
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
      statusBox.innerHTML = '<span style="font-size:12px;color:var(--text-300)">Hasil validasi (1–25 Nov, semua outlet):</span>' +
        '<span style="font-family:var(--font-mono);font-size:13px;font-weight:700">' + (preview == null ? 'N/A' : B.fmtValue(preview, draft.fmt)) + '</span>' +
        (draft.op === '/' ? '<span data-bi-metric-denom-preview data-valid="' + (v.denomOk ? 'true' : 'false') + '" style="font-size:11.5px;color:' + (v.denomOk ? 'var(--up)' : 'var(--down)') + '">Pembagi (' + labelOf(st, draft.b) + '): ' + (v.bVal == null ? 'N/A' : B.fmtValue(v.bVal, unitOf(st, draft.b))) + '</span>' : '') +
        (problems.length ? '<span style="font-size:11.5px;color:var(--warn)">' + String(problems.join(' \u00b7 ')).replace(/</g, '&lt;') + '</span>' : '') +
        '<button type="button" class="btn-sm" data-bi-metric-save data-bi-save-btn style="margin-left:auto"' + (problems.length ? ' disabled' : '') + '>Simpan sebagai Draft</button>';
    }
    var noteBox = el.querySelector('[data-bi-metric-method-note]');
    if (noteBox) noteBox.textContent = autoNote(draft, st);
  }
  function syncCardButtons(id) {
    var st = studio.get();
    var c = (st.calcs || []).find(function (x) { return x.id === id; });
    if (!c) return;
    var vc = validateDef(c, st, { checkLabel: false });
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
      body: h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0 10px;align-items:start">
        ${ui.field({ label: 'Nama metrik', span: 1, id: 'bi-metric-label', control: h`<input id="bi-metric-label" aria-label="Nama metrik baru" data-bi-metric-field="label" value="${draft.label}" placeholder="cth. Pendapatan per staf" class="input">` })}
        ${ui.field({ label: 'Ukuran A', span: 1, id: 'bi-metric-a', control: h`<select id="bi-metric-a" aria-label="Ukuran A metrik baru" data-bi-metric-field="a" class="select">${selOpts(draft.a)}</select>` })}
        ${ui.field({ label: 'Operasi', span: 1, id: 'bi-metric-op', control: h`<select id="bi-metric-op" aria-label="Operasi metrik baru" data-bi-metric-field="op" class="select">${opOpts}</select>` })}
        ${ui.field({ label: 'Ukuran B', span: 1, id: 'bi-metric-b', control: h`<select id="bi-metric-b" aria-label="Ukuran B metrik baru" data-bi-metric-field="b" class="select">${selOpts(draft.b)}</select>` })}
        ${ui.field({ label: 'Skala', span: 1, id: 'bi-metric-scale', control: h`<input id="bi-metric-scale" aria-label="Skala metrik baru" data-bi-metric-field="scale" type="number" value="${draft.scale}" class="input">` })}
        ${ui.field({ label: 'Format', span: 1, id: 'bi-metric-fmt', control: h`<select id="bi-metric-fmt" aria-label="Format metrik baru" data-bi-metric-field="fmt" class="select">${fmtOpts}</select>` })}
      </div>
      <div style="font-size:12px;margin-bottom:10px"><div style="font-weight:600;margin-bottom:4px">Catatan metode (dibangkitkan otomatis, contoh simulasi)</div><div data-bi-metric-method-note style="background:var(--bg-overlay);border-radius:6px;padding:8px 10px;color:var(--text-200);white-space:pre-wrap">${autoNote(draft, st)}</div></div>
      <div data-bi-metric-form-status style="display:flex;align-items:center;gap:10px;flex-wrap:wrap" role="status" aria-live="polite">
        <span style="font-size:12px;color:var(--text-300)">Hasil validasi (1–25 Nov, semua outlet):</span>
        <span style="font-family:var(--font-mono);font-size:13px;font-weight:700">${previewTxt}</span>
        ${draft.op === '/' ? h`<span data-bi-metric-denom-preview data-valid="${v.denomOk ? 'true' : 'false'}" style="font-size:11.5px;color:${v.denomOk ? 'var(--up)' : 'var(--down)'}">Pembagi (${L(draft.b)}): ${v.bVal == null ? 'N/A' : B.fmtValue(v.bVal, unitOf(st, draft.b))}</span>` : ''}
        ${problems.length ? h`<span style="font-size:11.5px;color:var(--warn)">${icon('AlertTriangle', 12)} ${problems.join(' · ')}</span>` : ''}
        <button type="button" class="btn-sm" data-bi-metric-save data-bi-save-btn style="margin-left:auto"${problems.length ? h` disabled` : ''}>${icon('Plus', 12)} Simpan sebagai Draft</button>
      </div>`
    });

    var counts = { Certified: 0, Reviewed: 0, Draft: 0 };
    st.calcs.forEach(function (c) { var s = statusOf(c); counts[s] = (counts[s] || 0) + 1; });

    var cards = st.calcs.map(function (c) {
      var status = statusOf(c);
      var cert = status === 'Certified';
      var reviewed = status === 'Reviewed';
      var vc = validateDef(c, st, { checkLabel: false });
      var noteVal = currentNoteOf(c);
      noteDrafts[c.id] = noteVal;
      var noteOk = String(noteVal || '').trim().length > 0;
      var gateOk = vc.denomOk && noteOk && vc.problems.length === 0;
      var badge = cert ? h`<span class="badge badge-up" data-bi-metric-status="${c.id}" data-status="Certified">${icon('BadgeCheck', 11)} Certified v${versionOf(c)}</span>`
        : reviewed ? h`<span class="badge badge-info" data-bi-metric-status="${c.id}" data-status="Reviewed">${icon('ClipboardCheck', 11)} Reviewed v${versionOf(c)}</span>`
        : h`<span class="badge badge-warn" data-bi-metric-status="${c.id}" data-status="Draft">Draft v${versionOf(c)}</span>`;
      var eligibility = cert
        ? 'Dapat dipakai di rule/alert, report resmi, dan Business Health.'
        : reviewed ? 'Sudah Reviewed — belum dapat dipakai di rule/alert, report resmi, atau Business Health sebelum Certified.'
        : 'Belum dapat dipakai di rule/alert, report resmi, atau Business Health.';
      var actions = '';
      if (status === 'Draft') {
        actions = h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-metric-review="${c.id}"${gateOk ? '' : h` disabled title="Butuh catatan metode dan validasi pembagi lolos"`}>${icon('ClipboardCheck', 12)} Tandai Reviewed</button>`;
      } else if (reviewed) {
        actions = h`<button type="button" class="btn-sm" data-bi-metric-certify="${c.id}"${gateOk ? '' : h` disabled title="Butuh catatan metode dan validasi pembagi lolos"`}>${icon('BadgeCheck', 12)} Sertifikasi</button><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-todraft="${c.id}">Kembalikan ke Draft</button>`;
      } else {
        actions = h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-todraft="${c.id}">Ubah ke Draft</button>`;
      }
      if (c.owner === 'Analyst') actions = [actions, h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-del="${c.id}" aria-label="Hapus ${c.label}" style="color:var(--down)">${icon('Trash2', 12)}</button>`];
      var hist = historyOf(c).slice().reverse().slice(0, 3).map(function (e) { return h`<div>· ${e.at} — ${e.from} → ${e.to} oleh ${e.by}${e.note ? ' · ' + e.note : ''}</div>`; });
      var noteArea = cert
        ? (c.methodNote ? h`<div data-bi-metric-method="${c.id}" style="font-size:11px;color:var(--text-200);white-space:pre-wrap;margin-bottom:8px">${c.methodNote}</div>` : '')
        : h`<label style="display:block;font-size:11px;color:var(--text-300);margin-bottom:8px">Catatan metode<textarea data-bi-metric-note="${c.id}" rows="3" class="input" style="width:100%;margin-top:4px" aria-label="Catatan metode ${c.label}" data-bi-note-field="${c.id}">${noteVal}</textarea></label>`;
      var denomLine = c.op === '/'
        ? h`<div data-bi-metric-denom="${c.id}" data-valid="${vc.denomOk ? 'true' : 'false'}" style="font-size:10.5px;margin-bottom:8px;color:${vc.denomOk ? 'var(--text-300)' : 'var(--down)'}">Validasi pembagi: ${L(c.b)} = ${vc.bVal == null ? 'N/A' : B.fmtValue(vc.bVal, unitOf(st, c.b))} — ${vc.denomOk ? 'lolos' : 'gagal, hasil N/A; tidak dapat Reviewed/Certified'}.</div>`
        : '';
      var probLine = vc.problems.length ? h`<div style="font-size:10.5px;color:var(--warn);margin-bottom:8px">${icon('AlertTriangle', 11)} ${vc.problems.join(' · ')}</div>` : '';
      return h`<div class="card px-[13px] py-[13px]" style="border-top:3px solid ${cert ? 'var(--up)' : reviewed ? 'var(--cyan)' : 'var(--warn)'}"><div style="display:flex;flex-direction:row;align-items:center;gap:6px"><b style="font-size:13px;flex:1">${c.label}</b>${badge}</div><div style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-200);margin:4px 0 8px">${c.desc || ''}</div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">Pemilik: ${c.owner || 'Analyst'}${reviewed && c.reviewedBy ? ' · Reviewed oleh ' + c.reviewedBy : ''}${cert && c.certifiedBy ? ' · disertifikasi ' + c.certifiedBy : ''}</div><div style="font-size:10.5px;color:var(--text-200);margin-bottom:8px">${eligibility}</div>${denomLine}${probLine}${noteArea}<div data-bi-metric-history="${c.id}" style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">${hist.length ? hist : 'Jejak: belum ada perubahan tercatat pada sesi lokal ini.'}</div><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${actions}</div></div>`;
    });
    var listCard = ui.sectionCard({
      title: 'Metrik turunan',
      sub: st.calcs.length + ' metrik · ' + (counts.Certified || 0) + ' Certified · ' + (counts.Reviewed || 0) + ' Reviewed · ' + (counts.Draft || 0) + ' Draft',
      style: 'margin-top:14px',
      body: h`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">${cards}</div>`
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
    var activeStart = ae && ae.selectionStart != null ? ae.selectionStart : null;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Metric Builder',
      domain: 'Analytics Studio',
      subtitle: 'Buat metrik turunan, validasi pembagi dan satuannya, lengkapi catatan metode, lalu Reviewed sebelum Certified',
      body: h`<div>${ui.inlineNotice({ tone: 'info', body: 'Metrik baru berstatus <b>Draft</b>. Alur lokal: Draft → <b>Reviewed</b> (butuh catatan metode + validasi pembagi lolos) → <b>Certified</b>. Editor tidak dapat langsung mensertifikasi. Hanya <b>Certified</b> yang dapat dipakai untuk rule/alert, report resmi, dan Business Health. Label peran pada jejak adalah simulasi lokal; kebijakan Metric Owner final belum diterapkan dan definisi metrik global tidak diubah di sini.' })}<div style="height:14px"></div>${formCard}${listCard}${edgeCard}${auditCard}</div>`
    }));
    var restore = null, restoreVal = null;
    if (activeField) { restore = '[data-bi-metric-field="' + activeField + '"]'; }
    else if (activeNote) { restore = '[data-bi-metric-note="' + activeNote + '"]'; }
    if (restore) {
      var nf = el.querySelector(restore);
      if (nf) { nf.focus(); if (activeStart != null && typeof nf.setSelectionRange === 'function') { try { nf.setSelectionRange(activeStart, activeStart); } catch (e) {} } }
    }
    void restoreVal;
  }

  function onClick(e) {
    var t = e.target;
    if (t.closest && t.closest('[data-gapb-edge-metric]')) {
      edgeMsg = 'Metric builder di Edge Box: validasi selesai (simulasi), 0 byte egress. Definisi metrik tidak dikirim ke mana pun.';
      logAudit('Menjalankan metric builder di Edge Box (simulasi, 0 byte egress)');
      render(); etOk('gap-b-edge-metric'); return;
    }
    if (t.closest && t.closest('[data-bi-metric-save]')) {
      var st = studio.get();
      var v = validateDef(draft, st);
      if (v.problems.length) { ui.toast('error', 'Metrik belum valid: ' + v.problems[0]); return; }
      var slug = draft.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'metrik';
      var rec = Object.assign({}, draft, {
        id: 'm_' + slug, scale: +draft.scale,
        desc: labelOf(st, draft.a) + ' ' + draft.op + ' ' + labelOf(st, draft.b) + (+draft.scale !== 1 ? ' × ' + draft.scale : ''),
        status: 'Draft', version: 1, owner: 'Analyst', custom: true,
        methodNote: autoNote(draft, st),
        history: [{ at: nowStr(), from: '—', to: 'Draft', by: 'Analyst', note: 'Metrik dibuat' }]
      });
      noteDrafts[rec.id] = rec.methodNote;
      delete noteTouched[rec.id];
      studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.concat([rec]) }); });
      draft = Object.assign({}, draft, { label: '' });
      logAudit('Membuat metrik "' + rec.label + '" (Draft v1)');
      render();
      if (rec.id === 'm_pendapatan-per-pengunjung-uji') etOk('studio-metric-draft-saved');
      ui.toast('success', 'Metrik "' + rec.label + '" tersimpan sebagai Draft');
      return;
    }
    var reviewBtn = t.closest && t.closest('[data-bi-metric-review]');
    if (reviewBtn) {
      var rid = reviewBtn.getAttribute('data-bi-metric-review');
      var cur = studio.get().calcs.find(function (c) { return c.id === rid; });
      if (!cur || statusOf(cur) !== 'Draft') return;
      var note = String(currentNoteOf(cur) || '').trim();
      var vc = validateDef(cur, studio.get(), { checkLabel: false });
      if (!note) { ui.toast('error', 'Catatan metode wajib diisi sebelum Reviewed'); render(); return; }
      if (vc.problems.length) { ui.toast('error', 'Validasi belum lolos: ' + vc.problems[0]); render(); return; }
      studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.map(function (c) { return c.id === rid ? Object.assign({}, transition(c, 'Reviewed', 'Analyst', 'Catatan metode dilengkapi'), { methodNote: note }) : c; }) }); });
      noteTouched[rid] = false;
      logAudit('Menandai Reviewed metrik "' + cur.label + '" (v' + (versionOf(cur) + 1) + ')');
      render();
      if (rid === 'm_pendapatan-per-pengunjung-uji') etOk('studio-metric-reviewed');
      ui.toast('success', 'Metrik "' + cur.label + '" berstatus Reviewed — belum dapat dipakai resmi sebelum Certified');
      return;
    }
    var certBtn = t.closest && t.closest('[data-bi-metric-certify]');
    if (certBtn) {
      var cid = certBtn.getAttribute('data-bi-metric-certify');
      var cur2 = studio.get().calcs.find(function (c) { return c.id === cid; });
      if (!cur2) return;
      if (statusOf(cur2) !== 'Reviewed') { ui.toast('error', 'Sertifikasi hanya dari status Reviewed — metrik ini masih ' + statusOf(cur2)); render(); return; }
      var note2 = String(currentNoteOf(cur2) || '').trim();
      var vc2 = validateDef(cur2, studio.get(), { checkLabel: false });
      if (!note2) { ui.toast('error', 'Catatan metode wajib diisi sebelum Certified'); render(); return; }
      if (vc2.problems.length) { ui.toast('error', 'Validasi belum lolos: ' + vc2.problems[0]); render(); return; }
      studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.map(function (c) { return c.id === cid ? Object.assign({}, transition(c, 'Certified', 'Metric Owner', 'Disertifikasi dari Reviewed'), { methodNote: note2 }) : c; }) }); });
      noteTouched[cid] = false;
      logAudit('Mensertifikasi metrik "' + cur2.label + '" (Certified v' + (versionOf(cur2) + 1) + ')');
      render();
      if (cid === 'm_pendapatan-per-pengunjung-uji') etOk('studio-metric-certified');
      ui.toast('success', 'Metrik "' + cur2.label + '" disertifikasi dan dapat dipakai resmi');
      return;
    }
    var draftBtn = t.closest && t.closest('[data-bi-metric-todraft]');
    if (draftBtn) {
      var did = draftBtn.getAttribute('data-bi-metric-todraft');
      var cur3 = studio.get().calcs.find(function (c) { return c.id === did; });
      if (!cur3) return;
      studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.map(function (c) { return c.id === did ? transition(c, 'Draft', c.owner || 'Analyst', 'Dikembalikan ke Draft') : c; }) }); });
      logAudit('Mengembalikan metrik "' + cur3.label + '" ke Draft (v' + (versionOf(cur3) + 1) + ')');
      render();
      ui.toast('success', 'Metrik "' + cur3.label + '" kembali ke Draft');
      return;
    }
    var delBtn = t.closest && t.closest('[data-bi-metric-del]');
    if (delBtn) {
      var xid = delBtn.getAttribute('data-bi-metric-del');
      var cur4 = studio.get().calcs.find(function (c) { return c.id === xid; });
      studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.filter(function (c) { return c.id !== xid; }) }); });
      delete noteDrafts[xid]; delete noteTouched[xid];
      logAudit('Menghapus metrik "' + (cur4 ? cur4.label : xid) + '"');
      render();
    }
  }
  // Karena render() tidak mengganti elemen aktif saat blur/change dari
  // browser fill, nilai masih ada di state; tidak perlu render ulang di sini.
  function onChange(e) {
    var t = e.target;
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
