// dataset-upload.js — unggah dataset CSV/XLSX di Data Preparation: baca lokal,
// validasi, catat ke registri. Dipindah dari shared/bi-studio.js; dipakai pipeline-canvas.js.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;
  var icon = function (n, s) { return App.icon(n, s || 12); };
  var MAX_FILE_BYTES = 50 * 1024 * 1024; // contoh pilot: 50 MB per berkas
  var MAX_ROWS_SAMPLE = 10000; // contoh kuota simulasi: baris diproses per unggahan

  /** o: { B, P, update(fn), render(), allowed(aksi), etOk(nama) } */
  function create(o) {
    var B = o.B, P = o.P, update = o.update, render = o.render, allowed = o.allowed, etOk = o.etOk;
    var uploadRes = null, uploadErr = '', rawGrid = null, siteColIdx = -1, committedKeys = {}, registered = [], regNotice = '', destroyed = false;
    var scope = scopeKey();
    function scopeKey() { return JSON.stringify(B.currentAccountInfo()); }
    /** Hasil unggahan satu akun tidak boleh terlihat oleh akun berikutnya. */
    function syncScope() {
      if (scope === scopeKey()) return;
      scope = scopeKey(); uploadRes = null; uploadErr = ''; rawGrid = null; siteColIdx = -1; committedKeys = {}; registered = []; regNotice = '';
    }
    function fmtSize(n) { return n < 1024 ? n + ' B' : n < 1024 * 1024 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
    function csvCell(v) { var s = v == null ? '' : String(v); return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
    function csvText(rows) { return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\n'); }
    function downloadText(name, text, type) {
      var blob = new Blob([text], { type: type || 'text/csv;charset=utf-8' });
      var a = document.createElement('a'); var url = URL.createObjectURL(blob);
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }
    function hashStr(s) { var x = 5381; for (var i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0; return x.toString(36); }
    function parseCsvText(text) {
      var rows = [], row = [], cur = '', q = false, i, c;
      text = String(text || '').replace(/^\uFEFF/, '');
      for (i = 0; i < text.length; i++) {
        c = text[i];
        if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
        else if (c === '"') q = true;
        else if (c === ',' || c === ';' || c === '\t') { row.push(cur.trim()); cur = ''; }
        else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur.trim()); cur = ''; rows.push(row); row = []; }
        else cur += c;
      }
      row.push(cur.trim()); rows.push(row);
      return rows;
    }
    function isPiiHeader(name) { return /nik|ktp|no[_ ]?ktp|email|telepon|no[_ ]?hp|nomor[_ ]?hp|password|kata[_ ]?sandi|token|gaji/i.test(String(name || '')); }
    function knownSites() {
      var out = [];
      (B.BI_OUTLETS || []).forEach(function (o) { if (o.outlet_id) out.push(String(o.outlet_id)); if (o.outlet) out.push(String(o.outlet)); });
      return out;
    }
    function autoSiteCol(headers) {
      for (var i = 0; i < headers.length; i++) if (/outlet|site|cabang|toko/i.test(headers[i]) && !isPiiHeader(headers[i])) return i;
      return -1;
    }
    function validateGrid(grid, sIdx) {
      var res = { headers: [], piiCols: [], valid: [], errors: [], total: 0, fileError: '' };
      var rows = (grid || []).filter(function (r) { return r && r.some(function (c) { return String(c || '').trim() !== ''; }); });
      if (!rows.length) { res.fileError = 'Tidak ada baris terbaca di berkas ini.'; return res; }
      res.headers = rows[0].map(function (c) { return String(c || '').trim(); });
      if (res.headers.some(function (x) { return !x; })) res.fileError = 'Ada judul kolom yang kosong. Perbaiki baris judul lalu unggah lagi.';
      var seenH = {}, dupH = '';
      res.headers.forEach(function (x) { var k = x.toLowerCase(); if (seenH[k]) dupH = x; seenH[k] = 1; });
      if (dupH && !res.fileError) res.fileError = 'Judul kolom ganda: ' + dupH + '. Setiap judul harus unik.';
      res.piiCols = res.headers.map(function (x) { return isPiiHeader(x); });
      if (rows.length - 1 > MAX_ROWS_SAMPLE) { res.fileError = 'Jumlah baris melebihi kuota contoh simulasi (' + MAX_ROWS_SAMPLE.toLocaleString('id-ID') + ' baris diproses per unggahan). Pecah berkas menjadi beberapa bagian.'; return res; }
      var known = knownSites().map(function (x) { return x.toLowerCase(); });
      var dataRows = rows.slice(1);
      var numericCols = res.headers.map(function (_x, ci) {
        if (res.piiCols[ci]) return false;
        var vals = dataRows.map(function (cells) { return String(cells[ci] == null ? '' : cells[ci]).trim(); }).filter(function (v) { return v !== ''; });
        if (!vals.length) return false;
        var numCount = vals.filter(function (v) { return P.parseNumericText(v) !== null; }).length;
        return numCount > vals.length / 2;
      });
      var seenKey = {};
      dataRows.forEach(function (cells, ri) {
        var lineNo = ri + 2;
        res.total++;
        var vals = res.headers.map(function (_x, ci) { return String(cells[ci] == null ? '' : cells[ci]).trim(); });
        var fail = '';
        if (cells.length !== res.headers.length) fail = 'Jumlah kolom tidak sama dengan judul (' + cells.length + ' vs ' + res.headers.length + ')';
        else if (sIdx >= 0 && !vals[sIdx]) fail = 'Kolom site kosong';
        else if (sIdx >= 0 && known.length && known.indexOf(vals[sIdx].toLowerCase()) < 0) fail = 'Site tidak dikenal: ' + vals[sIdx];
        if (!fail) {
          for (var nc = 0; nc < numericCols.length; nc++) {
            if (numericCols[nc] && vals[nc] !== '' && P.parseNumericText(vals[nc]) === null) {
              fail = 'Nilai bukan angka pada kolom ' + res.headers[nc] + ': ' + vals[nc];
              break;
            }
          }
        }
        var key = vals.filter(function (_v, ci) { return !res.piiCols[ci]; }).join('|').toLowerCase();
        if (!fail && (seenKey[key] || committedKeys[key])) fail = 'Duplikat — baris ini sudah pernah diimpor (idempoten), tidak dicatat dua kali';
        if (fail) res.errors.push({ line: lineNo, reason: fail, vals: vals });
        else { seenKey[key] = 1; res.valid.push({ line: lineNo, vals: vals, key: key }); }
      });
      return res;
    }
    function revalidate() {
      if (!rawGrid || !uploadRes) return;
      var v = validateGrid(rawGrid, siteColIdx);
      uploadRes.headers = v.headers; uploadRes.piiCols = v.piiCols; uploadRes.valid = v.valid; uploadRes.errors = v.errors; uploadRes.total = v.total; uploadRes.fileError = v.fileError;
    }
    function handleUpload(file) {
      var scopeAtStart = scopeKey();
      uploadErr = ''; regNotice = '';
      if (!/\.(csv|xlsx)$/i.test(file.name || '')) { uploadErr = 'Format tidak didukung. Gunakan berkas .csv atau .xlsx.'; uploadRes = null; rawGrid = null; render(); return; }
      if (file.size > MAX_FILE_BYTES) { uploadErr = 'Ukuran berkas ' + fmtSize(file.size) + ' melebihi batas contoh pilot ' + fmtSize(MAX_FILE_BYTES) + ' per berkas. Berkas tidak dibaca.'; uploadRes = null; rawGrid = null; render(); return; }
      uploadRes = { name: file.name, size: file.size, fmt: /\.xlsx$/i.test(file.name) ? 'XLSX (sheet pertama)' : 'CSV', headers: [], piiCols: [], valid: [], errors: [], total: 0, fileError: '' };
      render();
      var parsed;
      if (/\.xlsx$/i.test(file.name)) {
        parsed = Promise.resolve().then(function () { return App.lib('lib/xlsxRead.js'); }).then(function (lib) { return lib.readXLSX(file); });
      } else {
        parsed = Promise.resolve().then(function () { return file.text(); }).then(parseCsvText);
      }
      parsed.then(function (grid) {
        if (destroyed) return;
        if (scopeKey() !== scopeAtStart) { uploadRes = null; rawGrid = null; render(); return; }
        rawGrid = grid; siteColIdx = autoSiteCol(grid && grid[0] ? grid[0] : []);
        revalidate(); render();
        if (uploadRes && uploadRes.valid.length) etOk('studio-prep-upload-validated');
      }).catch(function (e) {
        if (destroyed) return;
        if (scopeKey() !== scopeAtStart) { render(); return; }
        uploadErr = 'Berkas gagal dibaca: ' + ((e && e.message) || 'format tidak terbaca'); uploadRes = null; rawGrid = null; render();
      });
    }
    function controlsHtml() {
      return h`${allowed('prep.edit') ? h`<label class="btn-sm-outline bi-upload-btn" data-variant="outline" data-size="sm" style="cursor:pointer;position:relative">${icon('Upload')} Unggah dataset (CSV/XLSX)<input type="file" accept=".csv,.xlsx" data-bi-prep-upload style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer" aria-label="Unggah dataset CSV atau XLSX, dibaca lokal"></label>` : ''}
        <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-prep-template>${icon('Download')} Unduh template</button>`;
    }
    function resultHtml() {
      syncScope();
      return h`${uploadErr ? h`<div role="alert" data-bi-prep-upload-error style="font-size:12px;color:var(--down);margin-bottom:12px">${uploadErr}</div>` : ''}${uploadRes ? resultCard() : ''}${registered.length ? ui.sectionCard({ title: 'Dataset tercatat (registri lokal)', sub: 'Contoh simulasi — hanya tersimpan selama halaman ini terbuka', style: 'margin-top:14px', body: h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Nama dataset</th><th>Pemilik</th><th>Versi</th><th>Segar sampai</th><th>Baris tercatat</th></tr></thead><tbody>${registered.map(function (r) { return h`<tr><td style="font-weight:500">${r.name}</td><td>${r.owner}</td><td>${r.version}</td><td>${r.fresh}</td><td style="font-family:var(--font-mono)">${r.rows}</td></tr>`; })}</tbody></table></div>` }) : ''}`;
    }
    function resultCard() {
      var u = uploadRes, scrubbed = u.headers.filter(function (_x, i) { return u.piiCols[i]; });
      var siteOptsU = [h`<option value="-1"${siteColIdx < 0 ? h` selected` : ''}>— tanpa kolom site —</option>`].concat(u.headers.map(function (hh, ci) { return u.piiCols[ci] ? '' : h`<option value="${ci}"${siteColIdx === ci ? h` selected` : ''}>${hh}</option>`; }));
      var shownValid = u.valid.slice(0, 5).map(function (r) { return h`<tr>${u.headers.map(function (_c, ci) { return u.piiCols[ci] ? '' : h`<td style="font-family:var(--font-mono);font-size:11.5px">${r.vals[ci]}</td>`; })}</tr>`; });
      var shown = u.fileError ? h`<div role="alert" style="font-size:12px;color:var(--down)">${u.fileError}</div>`
        : h`<div style="font-size:12px"><b>${u.valid.length} baris valid</b> · ${u.errors.length} baris ditolak · ${u.total} baris data terbaca. ${u.errors.length ? 'Baris yang ditolak tidak dicatat; unduh alasannya untuk diperbaiki.' : ''}</div>
          ${u.piiCols.some(Boolean) ? h`<div style="font-size:11.5px;color:var(--warn);margin-top:4px">Kolom yang tampak seperti data pribadi (${scrubbed.join(', ')}) dihilangkan dari hasil dan tidak ikut tercatat.</div>` : ''}
          <div style="overflow-x:auto;margin-top:8px"><table class="table dtable"><thead><tr>${u.headers.map(function (c, ci) { return u.piiCols[ci] ? '' : h`<th>${c}</th>`; })}</tr></thead><tbody>${shownValid}</tbody></table></div>
          ${u.valid.length < 1 ? '' : h`<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn-sm" data-bi-prep-commit>${icon('Check', 12)} Catat ke registri dataset</button>${u.errors.length ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-prep-errors>${icon('Download', 12)} Unduh alasan penolakan (${u.errors.length})</button>` : ''}</div>`}`;
      return ui.sectionCard({ title: 'Hasil validasi lokal', sub: u.name + ' · ' + fmtSize(u.size) + ' · ' + u.fmt + ' · batas contoh pilot 50 MB/berkas, ' + MAX_ROWS_SAMPLE.toLocaleString('id-ID') + ' baris per unggahan · dibaca hanya di browser ini', body: h`<div><label style="font-size:11px;color:var(--text-300)">Kolom site untuk pemetaan<select aria-label="Kolom site" data-bi-prep-sitecol class="select" style="display:block;margin-top:4px">${siteOptsU}</select></label><div style="margin-top:8px">${shown}</div>${regNotice ? h`<div role="status" style="font-size:12px;color:var(--up);margin-top:6px">${regNotice}</div>` : ''}</div>` });
    }
    /** Mengembalikan true bila klik ditangani. */
    function onClick(e) {
      var t = e.target;
      if (t.closest('[data-bi-prep-template]')) { downloadText('template-dataset.csv', csvText([['outlet_id', 'tanggal', 'kategori', 'jumlah'], ['O-KGF', '2026-11-01', 'Elektronik', '12'], ['O-KMG', '2026-11-01', 'F&B', '30']]), 'text/csv;charset=utf-8'); return true; }
      var eC = t.closest('[data-bi-prep-commit]');
      if (eC) {
        if (!allowed('prep.edit')) return true;
        syncScope();
        if (!uploadRes || !uploadRes.valid.length) { regNotice = 'Tidak ada baris valid untuk dicatat.'; render(); return true; }
        var validRows = uploadRes.valid.slice();
        var model = P.modelTableFromUpload(uploadRes.headers, uploadRes.piiCols, validRows, siteColIdx);
        var regName = uploadRes.name.replace(/\.(csv|xlsx)$/i, '').replace(/[_-]+/g, ' ');
        var uploadOwnerSlug = 'anon';
        try {
          var uploadOwnerEmail = ((window.App && window.App.state && window.App.state.auth) || {}).email;
          uploadOwnerSlug = String(uploadOwnerEmail || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'anon';
        } catch (e) {}
        var slug = 'imp-' + hashStr(uploadRes.name + '|' + validRows.map(function (r) { return r.key; }).join('|')) + '-' + uploadOwnerSlug;
        var kept = validRows.length;
        var saved = false;
        try {
          saved = update(function (s) {
            var dsList = JSON.parse(JSON.stringify(s.datasets || []));
            var exIdx = dsList.findIndex(function (d) { return d && d.id === slug; });
            var exDs = exIdx >= 0 ? dsList[exIdx] : null;
            var tableId = 'mdl_' + slug;
            var sourceId = 'src-up-' + slug;
            var sources = JSON.parse(JSON.stringify(s.sources || []));
            var srcRec = sources.find(function (x) { return x && x.id === sourceId; });
            if (!srcRec) {
              srcRec = { id: sourceId, connector: 'file', name: 'Unggahan ' + (regName || 'dataset'), detail: uploadRes.name + ' · dibaca lokal', tables: [tableId], mode: 'Manual', schedule: 'Unggah ulang bila berubah', lastSync: 'baru saja (simulasi)', status: 'ok', owner: 'Pengunggah (simulasi)' };
              sources.push(srcRec);
            } else if ((srcRec.tables || []).indexOf(tableId) < 0) srcRec.tables = (srcRec.tables || []).concat([tableId]);
            var rec = {
              id: slug, name: regName || 'Dataset unggahan', desc: '', domain: 'Unggahan lokal',
              siteDim: 'outlet', siteColumn: model.siteColumn || null, siteMapped: !!model.siteColumn,
              range: model.range, version: exDs ? (exDs.version || 1) : 1, status: 'Terbit',
              owner: 'Pengunggah (simulasi)', updated: 'baru saja (simulasi)',
              tables: [tableId], sourceId: sourceId, origin: 'upload', rls: !!model.siteColumn, certified: false,
              rows: model.rows.length, modelRows: model.rows, modelColumns: model.cols, fileName: uploadRes.name
            };
            if (exIdx >= 0) dsList[exIdx] = Object.assign({}, exDs, rec); else dsList.push(rec);
            return Object.assign({}, s, { datasets: dsList, sources: sources });
          });
        } catch (e) { saved = false; }
        if (!saved) {
          uploadErr = 'Penyimpanan penuh atau tidak tersedia — unggahan dibatalkan dan tidak dicatat. Kosongkan ruang penyimpanan lalu coba lagi.';
          regNotice = '';
          render();
          try { if (ui && typeof ui.toast === 'function') ui.toast('error', 'Penyimpanan penuh — unggahan dibatalkan dan tidak dicatat.'); } catch (e) {}
          return true;
        }
        uploadRes.valid.forEach(function (r) { committedKeys[r.key] = 1; });
        var same = registered.filter(function (r) { return r.slug === slug; })[0];
        if (same) same.rows += 0;
        else registered.push({ slug: slug, name: regName || 'Dataset unggahan', owner: 'Pengunggah (simulasi)', version: 'v1', fresh: 'Segar — baru saja (simulasi)', rows: validRows.length });
        regNotice = kept + ' baris dicatat ke registri dataset lokal (simulasi). Unggah berkas yang sama lagi tidak menambah baris.';
        revalidate();
        render(); etOk('studio-dataset-registered'); return true;
      }
      var eE = t.closest('[data-bi-prep-errors]');
      if (eE) {
        var rowsE = [['baris', 'alasan']].concat((uploadRes ? uploadRes.errors : []).map(function (x) { return [x.line, x.reason]; }));
        downloadText('alasan-penolakan.csv', csvText(rowsE)); return true;
      }
      return false;
    }
    function onChange(e) {
      var t = e.target;
      if (t.matches('[data-bi-prep-upload]')) { var f = t.files && t.files[0]; if (allowed('prep.edit') && f) handleUpload(f); t.value = ''; return true; }
      if (t.matches('[data-bi-prep-sitecol]')) { syncScope(); if (allowed('prep.edit')) { siteColIdx = +t.value; revalidate(); render(); } return true; }
      return false;
    }
    return { controlsHtml: controlsHtml, resultHtml: resultHtml, onClick: onClick, onChange: onChange, dispose: function () { destroyed = true; } };
  }

  window.__datasetUpload = { create: create };
})();
