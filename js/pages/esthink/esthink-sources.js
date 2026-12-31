// esthink-sources.js — Analytics Studio › Sumber Data: sumber analitik, tujuan
// pipeline, dan katalog konektor. Perangkat ada di Data & Administration.
App.page('esthink-sources', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  var B = null, SH = null, W = null, P = null;
  try {
    await App.load('js/pages/esthink/shared/bi-studio.js');
    B = await App.lib('lib/biStudio.js');
    SH = window.__biStudio; SH.setB(B);
    if (!SH.guardPage(el, 'source.edit', B)) return function () {};
    W = await App.lib('lib/biWarehouse.js'); P = await App.lib('lib/biPipeline.js');
    await App.lib('lib/csv.js');
    await App.load('js/pages/esthink/components/source-file.js');
    await App.load('js/pages/esthink/components/source-gsheet.js');
    await App.load('js/pages/esthink/components/source-rest.js');
    await App.load('js/pages/esthink/components/source-wizard.js');
    await App.load('js/pages/esthink/components/target-connections.js');
  } catch (e) {
    if (ui && typeof ui.errorState === 'function') el.innerHTML = String(ui.errorState({ message: (e && e.message) || 'Modul Sumber Data belum siap.' }));
    return function () {};
  }
  var WIZ = window.__sourceWizard, TC = window.__targetConnections, SF = window.__sourceFile, SG = window.__sourceGsheet, SR = window.__sourceRest;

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

  var addedSource = null;
  var questionParams = SH.questionSelection();
  function activeLabel() {
    var src = studio.get().sources.find(s => s.id === questionParams.source);
    return src && (src.tables || []).includes(questionParams.table) && B.questionTable(src, questionParams.table)
      ? src.name + ' · ' + questionParams.table : '';
  }
  if (!activeLabel()) questionParams = {};
  var query = '';
  function applyQuery() {
    var n = 0, q = query.trim().toLowerCase();
    el.querySelectorAll('[data-source-row]').forEach(function (tr) {
      var on = tr.dataset.sourceRow.indexOf(q) >= 0;
      tr.hidden = !on;
      if (on) n++;
    });
    var empty = el.querySelector('[data-source-empty]'), wrap = el.querySelector('[data-source-list]');
    if (empty) empty.hidden = n > 0;
    if (wrap) wrap.hidden = n === 0;
  }
  function tablePreview(id) {
    var t = tableFor(id);
    if (!t) return h`<div style="font-size:12px;margin-bottom:10px">${id} · menunggu sinkron pertama</div>`;
    return h`<div style="margin-bottom:16px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:6px;margin-bottom:6px"><b style="font-size:12.5px">${t.name}</b>
        ${SH.can('question.create') ? h`<button class="btn-sm-ghost" data-source-question="${id}">Lanjut ke Question</button>` : ''}<span style="font-size:11px;color:var(--text-300)">${(t.rows || []).length.toLocaleString('id-ID')} baris · ${t.kind}</span></div>
      <div style="overflow-x:auto;border:1px solid var(--border-dim);border-radius:6px"><table class="table dtable"><thead><tr>${(t.columns || []).map(function (c) { return h`<th>${c.name}<div style="font-size:9.5px;font-weight:400;opacity:.7">${c.type}</div></th>`; })}</tr></thead>
      <tbody>${(t.rows || []).slice(0, 5).map(function (r) { return h`<tr>${(t.columns || []).map(function (c) { return h`<td style="font-size:11.5px;font-family:${c.type === 'number' ? 'var(--font-mono)' : 'inherit'}">${c.type === 'date' && B.dimLabel ? B.dimLabel('tanggal', r[c.name]) : String(r[c.name])}</td>`; })}</tr>`; })}</tbody></table></div>
    </div>`;
  }

  function actorName() {
    try {
      var i = B.currentAccountInfo ? B.currentAccountInfo() : null;
      if (i && i.email) return i.email;
      var email = App.state && App.state.auth && App.state.auth.email;
      if (email) return email;
    } catch (e) {}
    return 'Org Admin';
  }
  function getSource(id) {
    return (studio.get().sources || []).filter(function (x) { return x.id === id; })[0] || null;
  }
  function sourceLocked(src) {
    return !src || src.builtin === true || src.connector === 'esthink' || src.owner === 'Sistem';
  }
  function versionById(src, id) {
    return (src.versions || []).filter(function (v) { return v.id === id; })[0] || null;
  }
  function failedRowsHtml(v) {
    var rows = v.failedRows || [];
    var rej = (v.validation && v.validation.rejected) || rows.length;
    var headers = v.headers || [];
    return h`<div style="margin-top:8px;border-top:1px solid var(--border-dim);padding-top:8px">
      <div style="font-size:11.5px;color:var(--text-300);margin-bottom:6px">${rej > rows.length ? 'Menampilkan ' + rows.length + ' dari ' + rej.toLocaleString('id-ID') + ' baris ditolak.' : rej.toLocaleString('id-ID') + ' baris ditolak.'}</div>
      <div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Baris</th><th>Alasan</th>${headers.map(function (c) { return h`<th>${c}</th>`; })}</tr></thead><tbody>${rows.map(function (e) {
        return h`<tr><td style="font-family:var(--font-mono)">${e.line}</td><td>${e.reason}</td>${headers.map(function (_c, ci) { return h`<td style="font-family:var(--font-mono);font-size:11.5px">${String((e.vals || [])[ci] == null ? '' : (e.vals || [])[ci])}</td>`; })}</tr>`;
      })}</tbody></table></div>
      <div style="margin-top:6px"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-version-download-failed="${v.id}">${App.icon('Download', 12)} Unduh baris ditolak</button></div>
    </div>`;
  }
  function versionsHtml(src, ds) {
    if (src.connector !== 'file' || !SF) return '';
    var versions = SF.versionsSorted(src);
    var active = SF.activeVersion(src);
    var list = versions.map(function (v) {
      var isActive = v.status === 'active' || (active && v.id === active.id);
      var rej = (v.validation && v.validation.rejected) || 0;
      var total = (v.validation && v.validation.total) || 0;
      var failedOpen = ds && ds.failedOpen === v.id;
      return h`<div data-version-row="${v.id}" style="border:1px solid ${isActive ? 'var(--cyan)' : 'var(--border-dim)'};border-radius:8px;padding:10px 12px;margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap">
          <div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><b style="font-family:var(--font-mono);font-size:12px">${v.versionId || v.id}</b>${SH.pill(isActive ? 'Aktif' : 'Arsip', isActive ? 'ok' : 'neutral')}<span style="font-size:11.5px;color:var(--text-200);overflow-wrap:anywhere">${v.fileName}</span></div>
            <div style="font-size:11px;color:var(--text-300);margin-top:3px">${v.uploadedAt} · ${v.uploadedBy || 'Org Admin'} · ${SF.fmtSize(v.size)} · ${Number(v.rowCount || 0).toLocaleString('id-ID')} baris valid${rej ? ' · ' + rej.toLocaleString('id-ID') + ' ditolak' : ''}${total ? ' dari ' + total.toLocaleString('id-ID') + ' baris data' : ''}</div>
            <div style="font-size:10.5px;color:var(--text-300);margin-top:2px;font-family:var(--font-mono);overflow-wrap:anywhere">sha256 ${String(v.sha256 || '').slice(0, 12)}… · skema ${v.schemaFingerprint || '-'}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${!isActive ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-version-activate="${v.id}">Jadikan aktif</button>` : ''}
            ${rej ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-version-failed="${v.id}">${failedOpen ? 'Sembunyikan' : 'Lihat'} baris gagal</button>` : ''}
            <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-version-download="${v.id}">Unduh contoh CSV</button>
          </div>
        </div>
        ${failedOpen ? failedRowsHtml(v) : ''}
      </div>`;
    });
    return h`<div data-version-history style="margin:14px 0">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;margin-bottom:8px">
        <div><b style="font-size:12.5px">Riwayat versi</b><div style="font-size:11px;color:var(--text-300);line-height:1.45;margin-top:2px">Setiap unggahan menjadi versi immutable. Versi aktif dipakai pipeline; berkas dengan isi sama tidak menambah versi.</div></div>
        <label class="btn-sm-outline" data-variant="outline" data-size="sm" style="cursor:pointer;position:relative">${App.icon('Upload', 12)} ${ds && ds.busy ? 'Mengunggah…' : 'Unggah versi baru'}<input type="file" accept=".csv,.xlsx" data-version-file style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer" aria-label="Unggah versi baru CSV atau XLSX"${ds && ds.busy ? ' disabled' : ''}></label>
      </div>
      ${ds && ds.err ? h`<div style="margin-bottom:8px">${ui.inlineNotice({ tone: 'down', body: ds.err })}</div>` : ''}
      ${versions.length ? h`${list}` : h`<div style="font-size:12px;color:var(--text-300)">Belum ada versi. Unggah berkas untuk membuat versi pertama.</div>`}
    </div>`;
  }

  function gsheetTabsHtml(src) {
    var tabs = src.gsheetTabs || [];
    if (!tabs.length) return '';
    var total = tabs.reduce(function (acc, t) { return acc + (Number(t.rows) || 0); }, 0);
    return h`<div data-source-gsheet-tabs style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px"><b style="font-size:12.5px">Tab terpilih</b><span style="font-size:11px;color:var(--text-300)">${tabs.length} tab · ${total.toLocaleString('id-ID')} baris</span></div>
      ${tabs.map(function (t) {
        return h`<div style="border:1px solid var(--border-dim);border-radius:6px;padding:8px 10px;margin-bottom:6px">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b style="font-family:var(--font-mono);font-size:12px">${t.name}</b><span style="font-size:11px;color:var(--text-300)">${Number(t.rows || 0).toLocaleString('id-ID')} baris · ${Number(t.cols || 0)} kolom</span></div>
          ${(t.headers || []).length ? h`<div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono);overflow-wrap:anywhere;margin-top:3px">${(t.headers || []).join(', ')}</div>` : ''}
        </div>`;
      })}
      <div style="font-size:11px;color:var(--text-300)">Kolom dan tipe data terbaca otomatis saat sinkron pertama selesai.</div>
    </div>`;
  }

  function connectionSummary(src) {
    var meta = simMeta(src);
    var c = (B.BI_CONNECTORS || []).filter(function (x) { return x.key === src.connector; })[0] || null;
    var isGsheet = src.connector === 'gsheet', isApi = src.connector === 'api';
    var cell = function (label, value, valueStyle) { return SH.labelValue(label, value, valueStyle || 'font-size:12.5px;color:var(--text-100);line-height:1.45;overflow-wrap:anywhere'); };
    var sshTxt = src.ssh ? (src.ssh.host + ':' + src.ssh.port + ' · ' + src.ssh.user + ' · ' + (src.ssh.auth === 'password' ? 'Kata sandi' : 'Kunci privat')) : 'Tidak memakai SSH';
    var modeTxt = src.mode === 'Live' ? ('Live · cache ' + cacheLabel(src.cacheSec)) : (src.mode + (src.schedule ? ' · ' + src.schedule : ''));
    var restAuth = (SR ? SR.authLabel(src.restAuthMode) : src.restAuthMode) + (src.restAuthMode === 'bearer' ? ' · header Authorization' : ' · header ' + (src.restAuthHeader || 'X-API-Key')) + ' · kredensial tidak disimpan';
    var restParams = (src.restParams || []).map(function (x) { return x.key + '=' + x.value; }).join(', ') || '—';
    var restHeaders = (src.restHeaders || []).map(function (x) { return x.key + ': ' + x.value; }).join(', ') || '—';
    var p = src.restPagination || {};
    var restPagination = (SR ? SR.paginationLabel(p.mode || 'none') : (p.mode || 'none')) + (p.mode && p.mode !== 'none' ? ' · ' + p.pageParam + ' / ' + (p.sizeParam || '-') + ' · ukuran ' + (p.pageSize || 100) : '');
    return h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:14px">
      ${cell('Konektor', h`<span>${c ? c.name : src.connector}${isApi ? h` ${SH.pill('Simulasi', 'info')}` : ''}</span>`)}
      ${cell('Koneksi', src.detail)}
      ${isGsheet ? cell('Spreadsheet', src.spreadsheetUrl ? h`<a href="${src.spreadsheetUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--cyan);overflow-wrap:anywhere">${src.spreadsheetTitle || src.spreadsheetId || src.spreadsheetUrl}</a>` : (src.spreadsheetTitle || src.spreadsheetId || '-')) : ''}
      ${src.schemaScope ? cell('Cakupan skema', (src.schemaScope === 'all' ? 'Semua skema' : 'Tabel terpilih') + ((src.schemaList || []).length ? ' · ' + src.schemaList.join(', ') : '')) : ''}
      ${cell('Mode & jadwal', modeTxt)}
      ${isApi
        ? h`${cell('Autentikasi', restAuth)}${cell('Parameter kueri', restParams)}${cell('Header permintaan', restHeaders)}${cell('Paginasi', restPagination)}`
        : isGsheet
          ? cell('Metode akses', (SG && src.accessMode === 'oauth' ? 'Akun Google (OAuth)' : 'Akun layanan (service account)') + (src.accessMode === 'oauth' ? ' · read-only' : ''))
          : cell('SSH', sshTxt)}
      ${isGsheet && src.accessMode !== 'oauth' && (src.serviceAccount || (SG && SG.serviceAccount())) ? cell('Akun layanan', h`<span style="font-family:var(--font-mono);font-size:11px;overflow-wrap:anywhere">${src.serviceAccount || SG.serviceAccount()}</span>`) : ''}
      ${cell('Status', SH.pill(meta.label, meta.tone))}
    </div>`;
  }
  function detailBody(src, ds) {
    var columns = TC.sourceColumns(P, studio.get(), src);
    var isBranch = columns.length > 0 && !(src.tables || []).some(function (t) { return tableFor(t); });
    var hasKnown = isBranch || (src.tables || []).some(function (t) { return tableFor(t); });
    var isGsheet = src.connector === 'gsheet', isApi = src.connector === 'api';
    var gTabs = isGsheet ? gsheetTabsHtml(src) : '';
    var opts = WIZ.SIM_OPTIONS;
    var curKey = simMeta(src).key;
    return h`<div>
      ${isApi ? h`<div style="margin-bottom:10px">${ui.inlineNotice({ tone: 'info', body: 'Simulasi read-only: tidak ada request HTTP nyata, kredensial tidak disimpan, dan data contoh tidak masuk DB ESTHINK. Sinkron manual/terjadwal menjalankan pipeline ke ODS DB Analitik eksternal.' })}</div>` : ''}
      ${isGsheet ? (gTabs || (src.tables || []).map(function (t) { return tablePreview(t); })) : (isBranch ? columns : (src.tables || []).map(function (t) { return tablePreview(t); }))}
      ${hasKnown || (isGsheet && gTabs) ? '' : h`<div style="font-size:12px;color:var(--text-300);margin-bottom:10px">Tabel baru akan tampil setelah sinkron pertama selesai.</div>`}
      ${connectionSummary(src)}
      ${versionsHtml(src, ds)}
      ${ui.field({ label: 'Simulasikan kondisi', span: 1, hint: 'Menulis kondisi simulasi sumber ini di tabel.', control: h`<select class="select" data-source-sim>${opts.map(function (x) { return h`<option value="${x[0]}"${curKey === x[0] ? ' selected' : ''}>${x[1]}</option>`; })}</select>` })}
      <div style="font-size:11px;color:var(--text-300);line-height:1.5">Ringkasan koneksi tidak memuat kata sandi atau kunci rahasia.</div>
    </div>`;
  }
  function uploadVersion(sourceId, file, ds, rerender) {
    if (!SH.requireSourceEdit()) return;
    ds.busy = true; ds.err = '';
    rerender();
    SF.inspectFile(file).then(function (parsed) {
      ds.busy = false;
      if (!detailHandle) return;
      if (parsed.fileError) { ds.err = parsed.fileError; rerender(); return; }
      if (!parsed.valid.length) { ds.err = 'Tidak ada baris valid di berkas ini. Perbaiki baris yang ditolak lalu unggah ulang.'; rerender(); return; }
      var cur = getSource(sourceId);
      if (!cur) return;
      var active = SF.activeVersion(cur);
      if (active && active.sha256 && active.sha256 === parsed.sha256) {
        ui.toast('info', 'Tidak berubah — berkas sama dengan versi aktif (' + (active.versionId || active.id) + ').');
        rerender(); return;
      }
      var version = SF.makeVersion(parsed, actorName(), { id: SF.nextVersionId(cur.versions) });
      var updated = SF.addVersion(cur, version);
      var saved = studio.update(function (s) {
        return Object.assign({}, s, { sources: (s.sources || []).map(function (x) { return x.id === sourceId ? updated : x; }) });
      }) !== false;
      if (!saved) { ds.err = 'Versi baru gagal disimpan — penyimpanan penuh atau tidak tersedia.'; rerender(); return; }
      var msg = 'Versi ' + version.id + ' aktif · ' + version.rowCount.toLocaleString('id-ID') + ' baris valid';
      if (version.validation.rejected) msg += ', ' + version.validation.rejected.toLocaleString('id-ID') + ' ditolak';
      ui.toast('success', msg);
      rerender();
    }).catch(function (e) {
      ds.busy = false;
      ds.err = (e && e.message) || 'Berkas gagal dibaca.';
      rerender();
    });
  }
  function openDetail(src, trigger) {
    var ds = { failedOpen: null, busy: false, err: '' };
    function rerender() {
      if (!detailHandle) return;
      var cur = getSource(src.id);
      if (cur) { src = cur; detailHandle.setBody(detailBody(cur, ds)); }
    }
    detailHandle = ui.drawer.open({ title: src.name, sub: src.detail, width: 640, body: detailBody(src, ds), onClose: function () {
      detailHandle = null;
      SH.restoreFocus(el, trigger, '[data-source-detail="' + src.id + '"]');
    } });
    detailHandle.el.addEventListener('change', function (e) {
      var fi = e.target.closest ? e.target.closest('[data-version-file]') : null;
      if (fi && detailHandle) {
        var f = fi.files && fi.files[0];
        fi.value = '';
        if (f) uploadVersion(src.id, f, ds, rerender);
        return;
      }
      var sel = e.target.closest ? e.target.closest('[data-source-sim]') : null;
      if (!sel || !detailHandle) return;
      if (!SH.requireSourceEdit()) return;
      var sid = src.id, val = sel.value;
      var saved = studio.update(function (s) {
        return Object.assign({}, s, { sources: (s.sources || []).map(function (x) { return x.id === sid ? Object.assign({}, x, { sim: val }) : x; }) });
      }) !== false;
      if (!saved) return;
      rerender();
    });
    detailHandle.el.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest || !detailHandle) return;
      var pick = t.closest('[data-source-question]');
      if (pick) {
        detailHandle.close();
        ctx.navigate('esthink-bi-question', { source: src.id, table: pick.dataset.sourceQuestion });
        return;
      }
      var ft = t.closest('[data-version-failed]');
      if (ft) {
        var fid = ft.getAttribute('data-version-failed');
        ds.failedOpen = ds.failedOpen === fid ? null : fid;
        rerender(); return;
      }
      var act = t.closest('[data-version-activate]');
      if (act) {
        if (!SH.requireSourceEdit()) return;
        var vid = act.getAttribute('data-version-activate');
        var cur = getSource(src.id);
        var target = cur && versionById(cur, vid);
        var updated = cur && SF.activateVersion(cur, vid);
        if (!updated) return;
        var okAct = studio.update(function (s) {
          return Object.assign({}, s, { sources: (s.sources || []).map(function (x) { return x.id === cur.id ? updated : x; }) });
        }) !== false;
        if (okAct) ui.toast('success', 'Versi ' + ((target && target.versionId) || vid) + ' aktif · pipeline memakai versi ini');
        rerender(); return;
      }
      var dl = t.closest('[data-version-download]');
      if (dl) {
        var v = versionById(src, dl.getAttribute('data-version-download'));
        if (!v) return;
        var base = String(v.fileName || 'versi').replace(/\.[^.]+$/, '');
        ui.download(base + '-' + v.id + '-contoh.csv', '\ufeff' + SF.previewCsv(v));
        ui.toast('info', 'Contoh ' + (v.previewRows || []).length + ' baris versi ' + v.id + ' diunduh.');
        return;
      }
      var dlf = t.closest('[data-version-download-failed]');
      if (dlf) {
        var vf = versionById(src, dlf.getAttribute('data-version-download-failed'));
        if (!vf) return;
        var b2 = String(vf.fileName || 'versi').replace(/\.[^.]+$/, '');
        ui.download(b2 + '-' + vf.id + '-baris-ditolak.csv', '\ufeff' + SF.failedCsv(vf));
        return;
      }
    });
  }

  function openWizard(connector, step, role, source) {
    if (!SH.requireSourceEdit(role)) return;
    var editingId = source && source.id ? source.id : null;
    var saveOk = true;
    wizHandle = WIZ.open({
      connector: connector || null,
      source: source || null,
      step: step || 1,
      role: role,
      libs: { B: B, W: W },
      toast: function (kind, msg) { if (kind === 'success' && !saveOk) return; ui.toast(kind, msg); },
      onSave: function (src) {
        saveOk = false;
        if (!SH.requireSourceEdit(role)) return false;
        if (editingId) {
          var cur = getSource(editingId);
          if (!cur || cur.connector !== src.connector) return false;
          var merged = B.mergeEditedSource ? B.mergeEditedSource(cur, src) : Object.assign({}, cur, src, { id: cur.id });
          saveOk = studio.update(function (s) { return Object.assign({}, s, { sources: (s.sources || []).map(function (x) { return x.id === editingId ? merged : x; }) }); }) !== false;
          if (saveOk) render();
          return saveOk;
        }
        saveOk = studio.update(function (s) { return Object.assign({}, s, { sources: (s.sources || []).concat([src]) }); }) !== false;
        if (saveOk) {
          addedSource = src;
          questionParams = { source: src.id, table: src.tables.find(t => B.questionTable(src, t)) || src.tables[0] };
          SH.questionSelection(questionParams);
          render();
        }
        return saveOk;
      },
      onClose: function () {
        wizHandle = null;
        if (editingId && !disposed) {
          setTimeout(function () {
            if (disposed) return;
            var btn = el.querySelector('[data-source-edit="' + String(editingId).replace(/["\\]/g, '\\$&') + '"]');
            if (btn && btn.isConnected) btn.focus();
          }, 0);
        }
      }
    });
  }

  function openEdit(src, trigger) {
    if (sourceLocked(src)) return;
    if (!SH.requireSourceEdit()) return;
    openWizard(src.connector, 1, undefined, src);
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
      var editable = editOk && !sourceLocked(s);
      var nameHtml = editable
        ? h`<button type="button" data-source-edit="${s.id}" class="bi-source-edit-name" aria-label="Ubah sumber ${s.name}" title="Klik untuk mengubah konfigurasi sumber">${s.name}${App.icon('Pencil', 12, { style: 'opacity:.75;flex:none' })}</button>`
        : h`<span>${s.name}</span>`;
      return h`<tr data-source-row="${(s.name + ' ' + (c ? c.name : '')).toLowerCase()}"${editable ? h` data-source-row-edit="${s.id}" class="bi-src-editable" title="Klik untuk mengubah sumber ${s.name}"` : ''}>
        <td style="min-width:200px;overflow-wrap:anywhere"><div style="display:flex;gap:8px;align-items:center">${App.icon(Icon, 15)}<div><div style="font-weight:600;display:flex;gap:6px;align-items:center;flex-wrap:wrap">${nameHtml}${s.connector === 'api' ? h`<span class="badge badge-info" style="font-size:9.5px">Simulasi</span>` : ''}${s.ssh ? h`<span class="badge" data-variant="secondary" style="font-size:9.5px">SSH</span>` : ''}</div><div style="font-size:11px;color:var(--text-300)">${s.detail}</div></div></div></td>
        <td>${c ? c.name : ''}</td><td>${(s.tables || []).length}</td>
        <td><div>${s.mode}</div><div style="font-size:11px;color:var(--text-300)">${s.mode === 'Live' ? 'Cache ' + cacheLabel(s.cacheSec) : s.schedule}</div></td>
        <td style="font-family:var(--font-mono);font-size:12px">${(String(s.lastSync).match(/^(.*?)(?: (\d{2}:\d{2}))?$/) || []).slice(1).filter(Boolean).map(function (part) { return h`<div style="white-space:nowrap">${part}</div>`; })}</td>
        <td data-source-status="${meta.key}">${SH.pill(meta.label, meta.tone)}</td>
        <td>${s.owner}</td>
        <td style="${SH.STICKY_TD}"><div style="display:flex;gap:4px;white-space:nowrap"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-detail="${s.id}">${App.icon('Eye', 12)} Tabel</button>${editOk && s.connector !== 'esthink' && s.mode !== 'Live' ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-source-sync="${s.id}">${App.icon('RefreshCw', 12)} Sinkron</button>` : ''}</div></td>
      </tr>`;
    });
    var body = h`${SH.stepBar(null, SH.can('explore.use') && !addedSource ? { id: 'esthink-bi-explore', label: 'Data Explorer', params: questionParams } : null)}
      ${addedSource && SH.can('explore.use') ? h`<div role="status" class="card" style="padding:12px;margin-bottom:12px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">${addedSource.name} terhubung<button class="btn-sm" data-bi-next>Jelajahi data</button></div>` : ''}
      ${canQ ? h`<div style="margin-bottom:12px;overflow-wrap:anywhere">Tabel aktif · <strong data-source-active>${activeLabel() || 'Pilih tabel dari sumber'}</strong></div>` : ''}
      ${SH.can('prep.view') ? h`<div data-source-prep-hint style="margin-bottom:12px;font-size:12.5px">${B.PREP_WIDTH_HINT}</div>` : ''}
      <style>
        @media(min-width:${B.PREP_MIN_WIDTH}px){[data-source-prep-hint]{display:none}}
        .bi-src-editable{cursor:pointer}
        .bi-src-editable:hover{background:var(--bg-overlay)}
        .bi-source-edit-name{display:inline-flex;align-items:center;gap:5px;background:none;border:0;padding:0;margin:0;font:inherit;font-weight:600;color:inherit;cursor:pointer;text-align:left;border-radius:4px}
        .bi-source-edit-name:hover{color:var(--cyan)}
        .bi-source-edit-name:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}
        @media(max-width:600px){
          .bi-source-list,.bi-source-list tbody,.bi-source-list tr{display:block;width:100%;min-width:0}
          .bi-source-list thead{display:none}
          .bi-source-list tr[hidden]{display:none}
          .bi-source-list tr{padding:12px;border-bottom:1px solid var(--border-dim)}
          .bi-source-list td{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:5px 0;white-space:normal!important;position:static!important;box-shadow:none!important;overflow-wrap:anywhere}
          .bi-source-list td>*{min-width:0;max-width:100%}
          .bi-source-list td:before{content:attr(data-label);flex:0 0 110px;font-size:12px;font-weight:600}
          .bi-source-list td:first-child:before,.bi-source-list td:last-child:before{display:none}
          .bi-source-list td:nth-child(4)>div:last-child{flex-basis:100%}
          .bi-source-edit-name{min-height:44px}
        }
      </style>
      ${ui.sectionCard({ title: 'Sumber untuk Analytics Studio', sub: sources.length + ' sumber · database, berkas, dan modul ESOPT yang dipakai di model data dan dashboard. Sumber hanya dibaca.', pad: false, style: 'gap:0;margin-bottom:12px',
        actions: editOk ? h`<button type="button" class="btn-sm" data-source-add>${App.icon('Plus', 13)} Tambah sumber analitik</button>` : '',
        body: h`<div><style>@media(max-width:600px){header:has([data-source-add]){flex-wrap:wrap}}.bi-src-table th,.bi-src-table td{white-space:normal;padding-left:8px;padding-right:8px}</style><div style="padding:8px 12px">${ui.searchInput({ placeholder: 'Cari nama atau jenis sumber…', value: query, width: 'min(320px,100%)' })}</div><div data-source-empty hidden>${ui.emptyState({ icon: 'FileSearch', title: 'Tidak ada sumber yang cocok', hint: 'Ubah kata kunci nama atau jenis sumber.' })}</div><div data-source-list style="overflow-x:auto"><table class="table dtable bi-src-table bi-source-list"><thead><tr><th>Sumber</th><th>Jenis</th><th>Tabel dipakai</th><th>Mode &amp; jadwal</th><th>Sinkron terakhir</th><th>Status</th><th>Pemilik</th>${SH.ACTION_TH}</tr></thead><tbody>${rows}</tbody></table></div></div>` })}
      ${TC.html(W, B)}
      ${WIZ.catalogHtml(B, editOk)}`;
    el.innerHTML = String(SH.touchScope(ui.esthinkPage({
      title: 'Data Source', domain: 'Analytics Studio',
      subtitle: 'Sumber analitik untuk Analytics Studio: database, berkas, dan modul ESOPT. Sumber hanya dibaca; tujuan ditulis setelah disetujui admin.',
      body: body
    })));
    var list = el.querySelector('.bi-source-list');
    for (var row of list.tBodies[0].rows) {
      for (var cell of row.cells) cell.dataset.label = list.tHead.rows[0].cells[cell.cellIndex].textContent;
    }
    applyQuery();
  }

  function onClick(e) {
    var t = e.target;
    // Params dibaca saat klik: sumber terakhir yang dibuka ikut terbawa tanpa render ulang.
    if (t.closest && t.closest('[data-bi-next]')) { e.preventDefault(); ctx.navigate('esthink-bi-explore', questionParams); return; }
    var stepBtn = t.closest && t.closest('[data-bi-step]');
    if (stepBtn) { ctx.navigate(stepBtn.dataset.biStep, ['esthink-bi-question','esthink-bi-explore'].includes(stepBtn.dataset.biStep) ? questionParams : {}); return; }
    if (TC.onClick(e, { openWizard: function () { openWizard(null, 1, 'target'); } })) return;
    var add = t.closest && t.closest('[data-source-add]');
    if (add) { if (SH.requireSourceEdit()) openWizard(null, 1); return; }
    var editTrigger = t.closest && t.closest('[data-source-edit]');
    if (editTrigger) {
      e.preventDefault();
      var editTarget = getSource(editTrigger.getAttribute('data-source-edit'));
      if (editTarget) openEdit(editTarget, editTrigger);
      return;
    }
    var conn = t.closest && t.closest('[data-admin-action="analytics-connect"]');
    if (conn) { if (SH.requireSourceEdit()) openWizard(conn.getAttribute('data-connector'), 2); return; }
    var det = t.closest && t.closest('[data-source-detail]');
    if (det) {
      var src = (studio.get().sources || []).filter(function (s) { return s.id === det.getAttribute('data-source-detail'); })[0];
      if (src) {
        if (questionParams.source !== src.id) {
          var table = (src.tables || []).find(t => B.questionTable(src, t));
          if (table) {
            addedSource = null;
            questionParams = { source: src.id, table: table };
            render();
            SH.questionSelection(questionParams);
          }
        }
        openDetail(src, det);
      }
      return;
    }
    var syn = t.closest && t.closest('[data-source-sync]');
    if (syn) {
      if (!SH.requireSourceEdit()) return;
      var sid = syn.getAttribute('data-source-sync');
      var curSrc = (studio.get().sources || []).filter(function (x) { return x.id === sid; })[0];
      if (curSrc && simOf(curSrc) !== 'ok') { ui.toast('error', syncFailMessage(curSrc)); return; }
      var savedSync = studio.update(function (s) { return Object.assign({}, s, { sources: (s.sources || []).map(function (x) { return x.id === sid ? Object.assign({}, x, { lastSync: '25 Nov 2026 14:35', status: 'ok' }) : x; }) }); }) !== false;
      if (savedSync) ui.toast('success', curSrc && curSrc.connector === 'api' ? 'Sinkron simulasi selesai · data contoh siap dipakai pipeline ke ODS' : 'Sinkronisasi selesai · data terbaru sudah bisa dipakai di model dan dashboard');
      return;
    }
    var rowEdit = t.closest && t.closest('[data-source-row-edit]');
    if (rowEdit) {
      if (rowEdit.lastElementChild && rowEdit.lastElementChild.contains(t)) return;
      if (t.closest('button, a, input, select, textarea, label, summary, details')) return;
      var rowSrc = getSource(rowEdit.getAttribute('data-source-row-edit'));
      if (rowSrc) openEdit(rowSrc, rowEdit.querySelector('[data-source-edit]'));
    }
  }

  function onSearch(e) { query = e.detail.value; applyQuery(); }

  el.addEventListener('click', onClick);
  el.addEventListener('va3:search', onSearch);
  render();

  return function () {
    disposed = true;
    studio.dispose();
    if (wizHandle) { try { wizHandle.close(); } catch (e) {} wizHandle = null; }
    if (detailHandle) { try { detailHandle.close(); } catch (e) {} detailHandle = null; }
    el.removeEventListener('click', onClick);
    el.removeEventListener('va3:search', onSearch);
  };
});
