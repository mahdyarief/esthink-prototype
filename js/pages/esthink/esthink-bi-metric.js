// esthink-bi-metric.js — ESTHINK Analytics Studio "Metric Builder" (navId esthink-bi-metric).
// Replaces HEAD StudioPlus.jsx StudioMetricBuilder.
App.page('esthink-bi-metric', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_bi-studio-shared.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio;
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };

  var studio = SH.createStudio(B, function () { render(); });
  var draft = { label: '', a: 'pendapatan', op: '/', b: 'pengunjung', scale: 1, fmt: 'idr' };
  var disposed = false;
  var statusOf = function (c) { return c.status || 'Certified'; };
  var versionOf = function (c) { return c.version || 1; };

  function render() {
    if (disposed) return;
    var st = studio.get();
    var all = (st.measures || []).concat(st.calcs || []);
    var L = function (id) { var f = all.find(function (x) { return x.id === id; }); return f ? f.label : id; };
    var preview = null;
    try {
      var r = B.runQuery({ measures: ['__preview'], from: SH.DEFAULT_RANGE.from, to: SH.DEFAULT_RANGE.to, measureDefs: st.measures, calcDefs: st.calcs.concat([Object.assign({ id: '__preview' }, draft)]) });
      preview = r.rows[0] ? r.rows[0]['__preview'] : undefined;
    } catch (e) { preview = undefined; }
    var problems = [];
    if (!draft.label.trim()) problems.push('Nama metrik wajib diisi');
    if (draft.a === draft.b) problems.push('Ukuran A dan B sama');
    if (st.calcs.some(function (c) { return c.label.toLowerCase() === draft.label.trim().toLowerCase(); })) problems.push('Nama sudah dipakai');
    if (preview == null) problems.push('Hasil tidak bisa dihitung (pembagi nol atau dimensi tidak cocok)');

    var options = all.map(function (m) { return h`<option value="${m.id}">${m.label}</option>`; });
    var selOpts = function (cur) { return all.map(function (m) { return h`<option value="${m.id}"${cur === m.id ? h` selected` : ''}>${m.label}</option>`; }); };
    var opOpts = ['/', '*', '+', '-'].map(function (op) { return h`<option value="${op}"${draft.op === op ? h` selected` : ''}>${op}</option>`; });
    var fmtOpts = [['idr', 'Rupiah'], ['pct', 'Persen'], ['int', 'Angka'], ['dec', 'Desimal']].map(function (pair) { return h`<option value="${pair[0]}"${draft.fmt === pair[0] ? h` selected` : ''}>${pair[1]}</option>`; });

    var formCard = ui.sectionCard({
      title: 'Metrik baru',
      body: h`<div style="display:grid;grid-template-columns:2fr 1.4fr 70px 1.4fr 90px 110px;gap:0 10px;align-items:start">
        ${ui.field({ label: 'Nama metrik', span: 1, control: h`<input data-bi-metric-field="label" value="${draft.label}" placeholder="cth. Pendapatan per staf" class="input">` })}
        ${ui.field({ label: 'Ukuran A', span: 1, control: h`<select data-bi-metric-field="a" class="select">${selOpts(draft.a)}</select>` })}
        ${ui.field({ label: 'Operasi', span: 1, control: h`<select data-bi-metric-field="op" class="select">${opOpts}</select>` })}
        ${ui.field({ label: 'Ukuran B', span: 1, control: h`<select data-bi-metric-field="b" class="select">${selOpts(draft.b)}</select>` })}
        ${ui.field({ label: 'Skala', span: 1, control: h`<input data-bi-metric-field="scale" type="number" value="${draft.scale}" class="input">` })}
        ${ui.field({ label: 'Format', span: 1, control: h`<select data-bi-metric-field="fmt" class="select">${fmtOpts}</select>` })}
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <span style="font-size:12px;color:var(--text-300)">Hasil validasi (1–25 Nov, semua outlet):</span>
        <span style="font-family:var(--font-mono);font-size:13px;font-weight:700">${B.fmtValue(preview, draft.fmt)}</span>
        ${problems.length ? h`<span style="font-size:11.5px;color:var(--warn)">${icon('AlertTriangle', 12)} ${problems[0]}</span>` : ''}
        <button type="button" class="btn-sm" data-bi-metric-save style="margin-left:auto"${problems.length ? h` disabled` : ''}>${icon('Plus', 12)} Simpan sebagai Draft</button>
      </div>`
    });

    var certified = st.calcs.filter(function (c) { return statusOf(c) === 'Certified'; }).length;
    var cards = st.calcs.map(function (c) {
      var cert = statusOf(c) === 'Certified';
      return h`<div class="card px-[13px] py-[13px]" style="border-top:3px solid ${cert ? 'var(--up)' : 'var(--warn)'}"><div style="display:flex;align-items:center;gap:6px"><b style="font-size:13px;flex:1">${c.label}</b>${cert ? h`<span class="badge badge-up">${icon('BadgeCheck', 11)} Certified v${versionOf(c)}</span>` : h`<span class="badge badge-warn">Draft</span>`}</div><div style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-200);margin:4px 0 8px">${c.desc || ''}</div><div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">Pemilik: ${c.owner || 'Analyst'}${cert && c.certifiedBy ? ' · disertifikasi ' + c.certifiedBy : ''}</div><div style="display:flex;gap:6px;align-items:center">${cert ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-todraft="${c.id}">Ubah ke Draft</button>` : h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-metric-certify="${c.id}">${icon('BadgeCheck', 12)} Sertifikasi</button>`}${c.owner === 'Analyst' ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-metric-del="${c.id}" aria-label="Hapus ${c.label}" style="color:var(--down)">${icon('Trash2', 12)}</button>` : ''}</div></div>`;
    });
    var listCard = ui.sectionCard({
      title: 'Metrik turunan',
      sub: st.calcs.length + ' metrik · ' + certified + ' tersertifikasi',
      style: 'margin-top:14px',
      body: h`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">${cards}</div>`
    });

    var activeField = document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('data-bi-metric-field') : null;
    var activeStart = document.activeElement && document.activeElement.selectionStart != null ? document.activeElement.selectionStart : null;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Metric Builder',
      domain: 'Analytics Studio',
      subtitle: 'Buat metrik turunan dari ukuran yang ter-govern, validasi hasilnya, lalu ajukan sertifikasi',
      body: h`<div>${ui.inlineNotice({ tone: 'info', body: 'Metrik baru berstatus <b>Draft</b> dan hanya bisa dipakai di dashboard pribadi. Setelah disertifikasi Metric Owner, metrik boleh dipakai untuk alert dan report resmi.' })}<div style="height:14px"></div>${formCard}${listCard}</div>`
    }));
    if (activeField) {
      var nf = el.querySelector('[data-bi-metric-field="' + activeField + '"]');
      if (nf) { nf.focus(); if (activeStart != null && typeof nf.setSelectionRange === 'function') { try { nf.setSelectionRange(activeStart, activeStart); } catch (e) {} } }
    }
  }

  function onClick(e) {
    var t = e.target;
    if (t.closest && t.closest('[data-bi-metric-save]')) {
      var st = studio.get();
      var all = (st.measures || []).concat(st.calcs || []);
      var L = function (id) { var f = all.find(function (x) { return x.id === id; }); return f ? f.label : id; };
      var slug = draft.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      var rec = Object.assign({ id: 'm_' + slug }, draft, {
        desc: L(draft.a) + ' ' + draft.op + ' ' + L(draft.b) + (+draft.scale !== 1 ? ' × ' + draft.scale : ''),
        status: 'Draft', version: 1, owner: 'Analyst', custom: true
      });
      studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.concat([rec]) }); });
      draft = Object.assign({}, draft, { label: '' });
      ui.toast('success', 'Metrik "' + rec.label + '" tersimpan sebagai Draft');
      return;
    }
    var certBtn = t.closest && t.closest('[data-bi-metric-certify]');
    if (certBtn) {
      var cid = certBtn.getAttribute('data-bi-metric-certify');
      studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.map(function (c) { return c.id === cid ? Object.assign({}, c, { status: 'Certified', version: statusOf(c) === 'Certified' ? versionOf(c) + 1 : versionOf(c), certifiedBy: 'Metric Owner' }) : c; }) }); });
      ui.toast('success', 'Metrik disertifikasi');
      return;
    }
    var draftBtn = t.closest && t.closest('[data-bi-metric-todraft]');
    if (draftBtn) {
      var did = draftBtn.getAttribute('data-bi-metric-todraft');
      studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.map(function (c) { return c.id === did ? Object.assign({}, c, { status: 'Draft', certifiedBy: undefined }) : c; }) }); });
      return;
    }
    var delBtn = t.closest && t.closest('[data-bi-metric-del]');
    if (delBtn) {
      var xid = delBtn.getAttribute('data-bi-metric-del');
      studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.filter(function (c) { return c.id !== xid; }) }); });
    }
  }
  function onChange(e) {
    var t = e.target;
    var f = t.closest && t.closest('[data-bi-metric-field]');
    if (!f) return;
    draft[f.getAttribute('data-bi-metric-field')] = f.value;
    render();
  }
  function onInput(e) { onChange(e); }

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
