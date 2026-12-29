// source-file.js — unggah, validasi, dan metadata versi berkas CSV/XLSX untuk sumber analitik.
// Dipakai oleh source-wizard.js dan esthink-sources.js; exposes window.__sourceFile.
(function () {
  'use strict';
  var App = window.App;
  var MAX_FILE_BYTES = 50 * 1024 * 1024;
  var MAX_VERSION_KEEP = 10;
  var MAX_PREVIEW_ROWS = 20;
  var MAX_FAILED_ROWS = 100;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  function libCsv() { return App.libSync('lib/csv.js'); }
  function fmtSize(n) {
    n = Number(n) || 0;
    return n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function fmtWhen(d) {
    d = d instanceof Date ? d : new Date(d || Date.now());
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function hashText(s) {
    var x = 5381;
    s = String(s || '');
    for (var i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0;
    return x.toString(36);
  }
  function isPiiHeader(name) { return /nik|ktp|no[_ ]?ktp|email|telepon|no[_ ]?hp|nomor[_ ]?hp|password|kata[_ ]?sandi|token|gaji/i.test(String(name || '')); }
  function isNumericText(v) { return /^-?(?:Rp\s*)?\d[\d.,]*%?$/i.test(String(v || '').trim()); }

  function sha256Hex(file) {
    try {
      return file.arrayBuffer().then(function (buf) {
        return crypto.subtle.digest('SHA-256', buf);
      }).then(function (digest) {
        return Array.prototype.map.call(new Uint8Array(digest), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      }).catch(function () { return hashText(file.name + '|' + file.size); });
    } catch (e) {
      return Promise.resolve(hashText(file.name + '|' + file.size));
    }
  }

  function readGrid(file) {
    if (!/\.(csv|xlsx)$/i.test(file.name || '')) return Promise.reject(new Error('Format tidak didukung. Gunakan berkas .csv atau .xlsx.'));
    if (file.size > MAX_FILE_BYTES) return Promise.reject(new Error('Ukuran berkas ' + fmtSize(file.size) + ' melebihi batas 50 MB. Berkas tidak dibaca.'));
    if (/\.xlsx$/i.test(file.name)) {
      return Promise.resolve().then(function () { return App.lib('lib/xlsxRead.js'); }).then(function (lib) { return lib.readXLSX(file); });
    }
    return Promise.resolve().then(function () { return file.text(); }).then(function (text) { return libCsv().parseCSV(text); });
  }

  function validateGrid(grid) {
    var res = { headers: [], piiCols: [], valid: [], errors: [], total: 0, fileError: '' };
    var rows = (grid || []).filter(function (r) { return r && r.some(function (c) { return String(c == null ? '' : c).trim() !== ''; }); });
    if (!rows.length) { res.fileError = 'Tidak ada baris terbaca di berkas ini.'; return res; }
    res.headers = rows[0].map(function (c) { return String(c == null ? '' : c).trim(); });
    if (res.headers.some(function (x) { return !x; })) res.fileError = 'Ada judul kolom yang kosong. Perbaiki baris judul lalu unggah lagi.';
    var seenH = {}, dupH = '';
    res.headers.forEach(function (x) { var k = x.toLowerCase(); if (seenH[k]) dupH = x; seenH[k] = 1; });
    if (dupH && !res.fileError) res.fileError = 'Judul kolom ganda: ' + dupH + '. Setiap judul harus unik.';
    res.piiCols = res.headers.map(isPiiHeader);
    if (res.fileError) return res;
    var dataRows = rows.slice(1);
    var numericCols = res.headers.map(function (_x, ci) {
      if (res.piiCols[ci]) return false;
      var vals = dataRows.map(function (cells) { return String(cells[ci] == null ? '' : cells[ci]).trim(); }).filter(function (v) { return v !== ''; });
      if (!vals.length) return false;
      return vals.filter(isNumericText).length > vals.length / 2;
    });
    dataRows.forEach(function (cells, ri) {
      var lineNo = ri + 2;
      res.total++;
      var vals = res.headers.map(function (_x, ci) { return String(cells[ci] == null ? '' : cells[ci]).trim(); });
      var fail = '';
      if (cells.length !== res.headers.length) fail = 'Jumlah kolom tidak sama dengan judul (' + cells.length + ' vs ' + res.headers.length + ')';
      if (!fail) {
        for (var nc = 0; nc < numericCols.length; nc++) {
          if (numericCols[nc] && vals[nc] !== '' && !isNumericText(vals[nc])) {
            fail = 'Nilai bukan angka pada kolom ' + res.headers[nc] + ': ' + vals[nc];
            break;
          }
        }
      }
      if (fail) res.errors.push({ line: lineNo, reason: fail, vals: vals });
      else res.valid.push({ line: lineNo, vals: vals });
    });
    return res;
  }

  function inspectFile(file) {
    return readGrid(file).then(function (grid) {
      return sha256Hex(file).then(function (sha) {
        var v = validateGrid(grid);
        return {
          name: file.name,
          size: file.size,
          fmt: /\.xlsx$/i.test(file.name) ? 'XLSX' : 'CSV',
          sha256: sha,
          headers: v.headers,
          piiCols: v.piiCols,
          valid: v.valid,
          errors: v.errors,
          total: v.total,
          fileError: v.fileError
        };
      });
    });
  }

  function tableNameFor(parsed) {
    return /\.xlsx$/i.test((parsed && parsed.name) || '') ? 'Sheet1' : 'Data';
  }

  function nextVersionId(versions) {
    var max = 0;
    (versions || []).forEach(function (v) {
      var m = /^v(\d+)$/i.exec(String((v && v.id) || ''));
      if (m) max = Math.max(max, Number(m[1]));
    });
    return 'v' + (max + 1);
  }

  function makeVersion(parsed, uploadedBy, opts) {
    opts = opts || {};
    var now = opts.at instanceof Date ? opts.at : new Date();
    var id = opts.id || 'v1';
    return {
      id: id,
      versionId: /^v\d+$/i.test(id) ? 'ver-' + id.slice(1) : ('ver-' + hashText(id)),
      uploadedAt: opts.uploadedAt || fmtWhen(now),
      uploadedAtIso: opts.uploadedAtIso || now.toISOString(),
      uploadedBy: uploadedBy || 'Org Admin',
      fileName: parsed.name,
      size: Number(parsed.size) || 0,
      sha256: parsed.sha256 || '',
      rowCount: (parsed.valid || []).length,
      schemaFingerprint: opts.schemaFingerprint || hashText((parsed.headers || []).join('|')),
      validation: {
        total: Number(parsed.total) || 0,
        valid: (parsed.valid || []).length,
        rejected: (parsed.errors || []).length
      },
      status: opts.status || 'active',
      headers: (parsed.headers || []).slice(),
      previewRows: (parsed.valid || []).slice(0, MAX_PREVIEW_ROWS).map(function (r) { return r.vals || r; }),
      failedRows: (parsed.errors || []).slice(0, MAX_FAILED_ROWS).map(function (e) { return { line: e.line, reason: e.reason, vals: e.vals || [] }; })
    };
  }

  function sourceDetailOf(v) {
    return (v.fileName || '') + ' · ' + fmtSize(v.size) + ' · ' + Number(v.rowCount || 0).toLocaleString('id-ID') + ' baris';
  }

  function applyActive(src, versions, active) {
    return Object.assign({}, src, {
      versions: versions,
      activeVersionId: active.id,
      fileName: active.fileName,
      rowCount: active.rowCount,
      sha256: active.sha256,
      schemaFingerprint: active.schemaFingerprint,
      detail: sourceDetailOf(active),
      lastSync: active.uploadedAt
    });
  }

  function addVersion(src, version) {
    var versions = (src.versions || []).map(function (v) { return Object.assign({}, v, { status: 'archived' }); });
    version = Object.assign({}, version, { status: 'active' });
    versions.push(version);
    if (versions.length > MAX_VERSION_KEEP) versions = versions.slice(versions.length - MAX_VERSION_KEEP);
    return applyActive(src, versions, version);
  }

  function activateVersion(src, versionId) {
    var target = null;
    var versions = (src.versions || []).map(function (v) {
      var on = v.id === versionId;
      if (on) target = Object.assign({}, v, { status: 'active' });
      return Object.assign({}, v, { status: on ? 'active' : 'archived' });
    });
    return target ? applyActive(src, versions, target) : null;
  }

  function versionsSorted(src) {
    return (src.versions || []).slice().reverse();
  }
  function activeVersion(src) {
    var list = src.versions || [];
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].status === 'active' || list[i].id === src.activeVersionId) return list[i];
    }
    return list.length ? list[list.length - 1] : null;
  }
  function failedCsv(version, headers) {
    var hdr = headers || version.headers || [];
    var rows = [['baris', 'alasan'].concat(hdr)].concat((version.failedRows || []).map(function (e) {
      return [e.line, e.reason].concat(e.vals || []);
    }));
    return libCsv().csvText(rows);
  }
  function previewCsv(version) {
    var rows = [version.headers || []].concat(version.previewRows || []);
    return libCsv().csvText(rows);
  }

  window.__sourceFile = {
    MAX_FILE_BYTES: MAX_FILE_BYTES,
    MAX_VERSION_KEEP: MAX_VERSION_KEEP,
    MAX_PREVIEW_ROWS: MAX_PREVIEW_ROWS,
    MAX_FAILED_ROWS: MAX_FAILED_ROWS,
    fmtSize: fmtSize,
    fmtWhen: fmtWhen,
    hashText: hashText,
    isPiiHeader: isPiiHeader,
    inspectFile: inspectFile,
    validateGrid: validateGrid,
    tableNameFor: tableNameFor,
    nextVersionId: nextVersionId,
    makeVersion: makeVersion,
    sourceDetailOf: sourceDetailOf,
    addVersion: addVersion,
    activateVersion: activateVersion,
    versionsSorted: versionsSorted,
    activeVersion: activeVersion,
    failedCsv: failedCsv,
    previewCsv: previewCsv
  };
})();
