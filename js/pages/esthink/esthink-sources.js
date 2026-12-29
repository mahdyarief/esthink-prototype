// esthink-sources.js — Analytics Studio › Sumber Data: sumber analitik, tujuan
// pipeline, dan katalog konektor. Perangkat ada di Data & Administration.
App.page('esthink-sources', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio; SH.setB(B);
  if (!SH.guardPage(el, 'source.edit', B)) return function () {};
  var W = await App.lib('lib/biWarehouse.js'), P = await App.lib('lib/biPipeline.js');
  await App.load('js/pages/esthink/components/source-wizard.js');
  await App.load('js/pages/esthink/components/target-connections.js');
  var WIZ = window.__sourceWizard, TC = window.__targetConnections;

  var disposed = false;
  var studio = SH.createStudio(B, function () { render(); });
  var wizHandle = null, detailHandle = null;
  var simOf = WIZ.simOf, simMeta = WIZ.simMeta, cacheLabel = WIZ.cacheLabel;

  function syncFailMessage(s) {
    var meta = simMeta(s);
    if (meta.key === 'down') return 'Sinkron gagal · sumber tidak terjangkau.';
    if (meta.key === 'tunnel') return 'Sinkron gagal · tunnel SSH putus.';
    if (meta.key === 'timeout') return 'Sinkron gagal · query dihentikan setelah 30 detik.';
    if (meta.key === 'stale') return 'Sinkron gagal · data lama belum bisa disegarkan.';
    return 'Sinkron gagal · ' + meta.label + '.';
  }

  function tableFor(id) {
    if (B.resolveTable) {
      var rid = B.resolveTable(id);
      return rid && B.BI_TABLES ? B.BI_TABLES[rid] : null;
    }
    return B.BI_TABLES ? B.BI_TABLES[id] : null;
  }

  function tablePreview(id) {
    var t = tableFor(id);
    if (!t) return h`<div style="font-size:12px;margin-bottom:10px">${id} · menunggu sinkron pertama</div>`;
    return h`<div style="margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px"><b style="font-size:12.5px">${t.name}</b><span style="font-size:11px;color:var(--text-300)">${(t.rows || []).length.toLocaleString('id-ID')} baris · ${t.kind}</span></div>
      <div style="overflow-x:auto;border:1px solid var(--border-dim);border-radius:6px"><table class="table dtable"><thead><tr>${(t.columns || []).map(function (c) { return h`<th>${c.name}<div style="font-size:9.5px;font-weight:400;opacity:.7">${c.type}</div></th>`; })}</tr></thead>
      <tbody>${(t.rows || []).slice(0, 5).map(function (r) { return h`<tr>${(t.columns || []).map(function (c) { return h`<td style="font-size:11.5px;font-family:${c.type === 'number' ? 'var(--font-mono)' : 'inherit'}">${c.type === 'date' && B.dimLabel ? B.dimLabel('tanggal', r[c.name]) : String(r[c.name])}</td>`; })}</tr>`; })}</tbody></table></div>
    </div>`;
  }

  function connectionSummary(src) {
    var meta = simMeta(src);
    var c = (B.BI_CONNECTORS || []).filter(function (x) { return x.key === src.connector; })[0] || null;
    var cell = SH.labelValue;
    var sshTxt = src.ssh ? (src.ssh.host + ':' + src.ssh.port + ' · ' + src.ssh.user + ' · ' + (src.ssh.auth === 'password' ? 'Kata sandi' : 'Kunci privat')) : 'Tidak memakai SSH';
    var modeTxt = src.mode === 'Live' ? ('Live · cache ' + cacheLabel(src.cacheSec)) : (src.mode + (src.schedule ? ' · ' + src.schedule : ''));
    return h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:14px">
      ${cell('Konektor', c ? c.name : src.connector)}
      ${cell('Koneksi', src.detail)}
      ${src.schemaScope ? cell('Cakupan skema', (src.schemaScope === 'all' ? 'Semua skema' : 'Tabel terpilih') + ((src.schemaList || []).length ? ' · ' + src.schemaList.join(', ') : '')) : ''}
      ${cell('Mode & jadwal', modeTxt)}
      ${cell('SSH', sshTxt)}
      ${cell('Status', SH.pill(meta.label, meta.tone))}
    </div>`;
  }
  function detailBody(src) {
    var columns = TC.sourceColumns(P, studio.get(), src);
    var isBranch = columns.length > 0 && !(src.tables || []).some(function (t) { return tableFor(t); });
    var hasKnown = isBranch || (src.tables || []).some(function (t) { return tableFor(t); });
    var opts = WIZ.SIM_OPTIONS;
    var curKey = simMeta(src).key;
    return h`<div>
      ${isBranch ? columns : (src.tables || []).map(function (t) { return tablePreview(t); })}
      ${hasKnown ? '' : h`<div style="font-size:12px;color:var(--text-300);margin-bottom:10px">Tabel baru akan tampil setelah sinkron pertama selesai.</div>`}
      ${connectionSummary(src)}
      ${ui.field({ label: 'Simulasikan kondisi', span: 1, hint: 'Menulis kondisi simulasi sumber ini di tabel.', control: h`<select class="select" data-source-sim>${opts.map(function (x) { return h`<option value="${x[0]}"${curKey === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
      <div style="font-size:11px;color:var(--text-300);line-height:1.5">Ringkasan koneksi tidak memuat kata sandi atau kunci rahasia.</div>
    </div>`;
  }
  function openDetail(src, trigger) {
    detailHandle = ui.drawer.open({ title: src.name, sub: src.detail, width: 640, body: detailBody(src), onClose: function () {
      detailHandle = null;
      SH.restoreFocus(el, trigger, '[data-source-detail="' + src.id + '"]');
    } });
    detailHandle.el.addEventListener('change', function (e) {
      var sel = e.target.closest ? e.target.closest('[data-source-sim]') : null;
      if (!sel || !detailHandle) return;
      if (!SH.requireSourceEdit()) return;
      var sid = src.id, val = sel.value;
      var saved = studio.update(function (s) {
        return Object.assign({}, s, { sources: (s.sources || []).map(function (x) { return x.id === sid ? Object.assign({}, x, { sim: val }) : x; }) });
      }) !== false;
      if (!saved) return;
      var cur = (studio.get().sources || []).filter(function (x) { return x.id === sid; })[0];
      if (cur) detailHandle.setBody(detailBody(cur));
    });
  }

  function openWizard(connector, step, role) {
    if (!SH.requireSourceEdit(role)) return;
    var saveOk = true;
    wizHandle = WIZ.open({
      connector: connector || null,
      step: step || 1,
      role: role,
      libs: { B: B, W: W },
      toast: function (kind, msg) { if (kind === 'success' && !saveOk) return; ui.toast(kind, msg); },
      onSave: function (src) {
        saveOk = false;
        if (!SH.requireSourceEdit(role)) return false;
        saveOk = studio.update(function (s) { return Object.assign({}, s, { sources: (s.sources || []).concat([src]) }); }) !== false;
        return saveOk;
      },
      onClose: function () { wizHandle = null; }
    });
  }

  function render() {
    if (disposed) return;
    if (!SH.guardPage(el, 'source.edit', B)) return;
    var editOk = SH.can('source.edit');
    var canQ = SH.can('question.create');
    var st = studio.get();
    var sources = st.sources || [];
    var rows = sources.map(function (s) {
      var c = (B.BI_CONNECTORS || []).filter(function (x) { return x.key === s.connector; })[0] || null;
      var Icon = WIZ.ICON[s.connector] || 'Database';
      var meta = simMeta(s);
      return h`<tr>
        <td><div style="display:flex;gap:8px;align-items:center">${App.icon(Icon, 15)}<div><div style="font-weight:600;display:flex;gap:6px;align-items:center">${s.name}${s.ssh ? h`<span class="badge" data-variant="secondary" style="font-size:9.5px">SSH</span>` : ''}</div><div style="font-size:11px;color:var(--text-300)">${s.detail}</div></div></div></td>
        <td>${c ? c.name : ''}</td><td>${(s.tables || []).length}</td>
        <td><div>${s.mode}</div><div style="font-size:11px;color:var(--text-300)">${s.mode === 'Live' ? 'Cache ' + cacheLabel(s.cacheSec) : s.schedule}</div></td>
        <td style="font-family:var(--font-mono);font-size:12px">${s.lastSync}</td>
        <td data-source-status="${meta.key}">${SH.pill(meta.label, meta.tone)}</td>
        <td>${s.owner}</td>
        <td style="${SH.STICKY_TD};white-space:nowrap"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-detail="${s.id}">${App.icon('Eye', 12)} Tabel</button>${editOk && s.connector !== 'esthink' && s.mode !== 'Live' ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-sync="${s.id}">${App.icon('RefreshCw', 12)} Sinkron</button>` : ''}</td>
      </tr>`;
    });
    var body = h`${SH.stepBar(1)}
      ${ui.sectionCard({ title: 'Sumber untuk Analytics Studio', sub: sources.length + ' sumber · database, berkas, dan modul ESOPT yang dipakai di model data dan dashboard. Sumber hanya dibaca.', pad: false, style: 'margin-bottom:16px',
        actions: h`<div style="display:flex;gap:6px;flex-wrap:wrap">${canQ ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-model>Lanjut ke Question</button>` : ''}${editOk ? h`<button type="button" class="btn-sm" data-source-add>${App.icon('Plus', 13)} Tambah sumber analitik</button>` : ''}</div>`,
        body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Sumber</th><th>Jenis</th><th>Tabel dipakai</th><th>Mode &amp; jadwal</th><th>Sinkron terakhir</th><th>Status</th><th>Pemilik</th>${SH.ACTION_TH}</tr></thead><tbody>${rows}</tbody></table></div>` })}
      ${TC.html(W, B)}
      ${WIZ.catalogHtml(B, editOk)}`;
    el.innerHTML = String(SH.touchScope(ui.esthinkPage({
      title: 'Sumber Data', domain: 'Analytics Studio · Langkah 1',
      subtitle: 'Sumber analitik untuk Analytics Studio: database, berkas, dan modul ESOPT. Sumber hanya dibaca; tujuan ditulis setelah disetujui admin.',
      body: body
    })));
  }

  function onClick(e) {
    var t = e.target;
    var stepBtn = t.closest && t.closest('[data-bi-step]');
    if (stepBtn) { ctx.navigate(stepBtn.getAttribute('data-bi-step')); return; }
    if (TC.onClick(e, { openWizard: function () { openWizard(null, 1, 'target'); } })) return;
    var add = t.closest && t.closest('[data-source-add]');
    if (add) { if (SH.requireSourceEdit()) openWizard(null, 1); return; }
    var conn = t.closest && t.closest('[data-admin-action="analytics-connect"]');
    if (conn) { if (SH.requireSourceEdit()) openWizard(conn.getAttribute('data-connector'), 2); return; }
    var det = t.closest && t.closest('[data-source-detail]');
    if (det) {
      var src = (studio.get().sources || []).filter(function (s) { return s.id === det.getAttribute('data-source-detail'); })[0];
      if (src) openDetail(src, det);
      return;
    }
    var syn = t.closest && t.closest('[data-source-sync]');
    if (syn) {
      if (!SH.requireSourceEdit()) return;
      var sid = syn.getAttribute('data-source-sync');
      var curSrc = (studio.get().sources || []).filter(function (x) { return x.id === sid; })[0];
      if (curSrc && simOf(curSrc) !== 'ok') { ui.toast('error', syncFailMessage(curSrc)); return; }
      var savedSync = studio.update(function (s) { return Object.assign({}, s, { sources: (s.sources || []).map(function (x) { return x.id === sid ? Object.assign({}, x, { lastSync: '25 Nov 2026 14:35', status: 'ok' }) : x; }) }); }) !== false;
      if (savedSync) ui.toast('success', 'Sinkronisasi selesai · data terbaru sudah bisa dipakai di model dan dashboard');
      return;
    }
    if (t.closest && t.closest('[data-source-model]')) {
      if (!SH.can('question.create')) { ui.toast('error', 'Peran akun aktif tidak berhak membuka Question.'); return; }
      ctx.navigate('esthink-bi-question');
    }
  }

  el.addEventListener('click', onClick);
  render();

  return function () {
    disposed = true;
    studio.dispose();
    if (wizHandle) { try { wizHandle.close(); } catch (e) {} wizHandle = null; }
    if (detailHandle) { try { detailHandle.close(); } catch (e) {} detailHandle = null; }
    el.removeEventListener('click', onClick);
  };
});
