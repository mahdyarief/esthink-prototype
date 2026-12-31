// esthink-bi-question.js — ESTHINK Analytics Studio "Question" (navId esthink-bi-question).
// Query builder + SQL read-only preview, saved as Model from a Question.
App.page('esthink-bi-question', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio;

  var studio = SH.createStudio(B, function () { if (!suppress && !disposed) render(); });
  var suppress = false;
  var disposed = false;
  var view = 'list';
  var draft = null;
  var listMsg = '', listMsgTone = 'info';
  var saveMsg = '', saveMsgTone = 'info';
  var preview = emptyPreview();
  var previewTimer = null;
  var previewSeq = 0;
  var modelModal = null;
  var filterEdit = null; // dimensi yang nilainya sedang dipilih
  var showSql = false;

  function emptyPreview() {
    return { state: 'idle', rows: [], notes: [], truncated: false, error: null, dims: [], measures: [], total: 0, freshnessText: '', outdated: false, sourceSim: 'ok' };
  }
  function dateLabel(d) {
    var parts = String(d || B.BI_TODAY || '2026-11-25').split('-');
    return (+parts[2]) + ' ' + (B.BULAN[+parts[1] - 1] || parts[1]) + ' ' + parts[0];
  }
  function ownerLabel() {
    var st = (App.state && App.state.auth) || {};
    return st.name || 'Org Admin';
  }
  function canCreate() {
    try { return !!(B && typeof B.can === 'function' && B.can('question.create')); } catch (e) { return false; }
  }
  function canSql() {
    try { return !!(B && typeof B.can === 'function' && B.can('question.sql')); } catch (e) { return false; }
  }
  var SQL_DENIED = 'SQL hanya tersedia untuk peran Data Analyst dengan akses seluruh outlet.';
  function updateStudio(fn) {
    suppress = true;
    var ok = false;
    try { ok = studio.update(fn) !== false; } finally { suppress = false; }
    return ok;
  }
  function syncOpenHash(id) {
    if (!id) return;
    try {
      var hash = '#/esthink-bi-question?open=' + encodeURIComponent(id);
      if (window.location.hash !== hash && window.history && history.replaceState) history.replaceState(null, '', hash);
    } catch (e) { /* ignore */ }
  }
  function cancelPreviewTimer() {
    if (previewTimer) { clearTimeout(previewTimer); previewTimer = null; }
    previewSeq++;
  }
  function toggleInArray(arr, value, on) {
    var i = arr.indexOf(value);
    if (on && i < 0) arr.push(value);
    else if (!on && i >= 0) arr.splice(i, 1);
  }

  // ── table / source helpers ────────────────────────────────────────────────
  function tableInfo(src, entry) {
    var raw = String(entry == null ? '' : entry);
    var base = B.questionTable(src, raw);
    var baseT = base && B.BI_TABLES ? B.BI_TABLES[base] : null;
    if (!baseT) return { entry: raw, resolvable: false, base: null, table: raw, label: raw, baseT: null };
    var rawIsKey = B.BI_TABLES && Object.prototype.hasOwnProperty.call(B.BI_TABLES, raw) && B.BI_TABLES[raw] === baseT;
    var tableName = rawIsKey ? baseT.name : raw;
    return { sourceId: src.id, entry: raw, resolvable: true, base: base, table: tableName, label: baseT.label || raw, baseT: baseT };
  }
  function sourceEntries(st) {
    return B.questionSources(st).map(function (src) {
      var tables = (src.tables || []).map(function (entry) { return tableInfo(src, entry); });
      var resolvable = tables.filter(function (t) { return t.resolvable; });
      return { src: src, tables: tables, resolvable: resolvable };
    }).filter(function (x) { return x.resolvable.length > 0; });
  }
  function findSourceState(st, sourceId) {
    return sourceEntries(st).find(function (x) { return x.src.id === sourceId; }) || null;
  }
  function matchTableInSource(se, table, base) {
    if (!se) return null;
    var hit = null;
    (se.tables || []).some(function (t) {
      if (!t.resolvable) return false;
      if (base && t.base === base && (t.table === table || t.entry === table || !table)) { hit = t; return true; }
      if (table && (t.table === table || t.entry === table)) { hit = t; return true; }
      return false;
    });
    if (!hit && base) hit = (se.tables || []).find(function (t) { return t.resolvable && t.base === base; }) || null;
    return hit;
  }
  function findAnyTable(st, table, base) {
    var list = sourceEntries(st);
    for (var i = 0; i < list.length; i++) {
      var hit = matchTableInSource(list[i], table, base);
      if (hit) return { se: list[i], table: hit };
    }
    return null;
  }
  function pickDefaultTable(se) {
    if (!se || !se.resolvable.length) return null;
    return se.resolvable.find(function (t) { return t.baseT && t.baseT.kind !== 'dimensi'; }) || se.resolvable[0];
  }
  function pickDefaultSource(st) {
    var list = sourceEntries(st);
    if (!list.length) return null;
    for (var i = 0; i < list.length; i++) {
      var tbl = pickDefaultTable(list[i]);
      if (tbl && tbl.baseT && tbl.baseT.kind !== 'dimensi') return { src: list[i].src, table: tbl };
    }
    return { src: list[0].src, table: list[0].resolvable[0] };
  }
  function currentTableInfo(st) {
    var se = findSourceState(st, draft && draft.sourceId);
    if (!se) return null;
    return matchTableInSource(se, draft.table, draft.base);
  }
  function availableDims(baseId, baseT) {
    var cols = (baseT.columns || []).map(function (c) { return String(c.name).toLowerCase(); });
    return (B.BI_DIMS || []).filter(function (d) {
      if ((d.tables || []).indexOf(baseId) >= 0) return true;
      if (d.id === 'outlet' && cols.indexOf('outlet_id') >= 0) return true;
      if (d.from && cols.indexOf(String(d.from).toLowerCase()) >= 0) return true;
      return false;
    });
  }
  var catalog = new Map();
  function measureInfo(st, id) {
    return catalog.get(id) || { id: id, label: 'Metrik tidak tersedia (' + id + ')', fmt: 'int', sql: 'NULL' };
  }
  function dimValueFor(dimId, row) {
    var d = (B.BI_DIMS || []).find(function (x) { return x.id === dimId; });
    var o = null;
    if (row && row.outlet_id != null) o = (B.BI_OUTLETS || []).find(function (x) { return x.outlet_id === row.outlet_id; }) || null;
    if (dimId === 'tanggal') return row.date;
    if (dimId === 'bulan') return row.month || (row.date ? row.date.slice(0, 7) : undefined);
    if (dimId === 'hari') return row.date ? String(new Date(row.date + 'T00:00:00').getDay()) : undefined;
    if (dimId === 'outlet') return (o && o.outlet != null) ? o.outlet : (row.outlet != null ? row.outlet : (d && d.from ? row[d.from] : undefined));
    if (dimId === 'region') return (o && o.region != null) ? o.region : (row.region != null ? row.region : (d && d.from ? row[d.from] : undefined));
    if (dimId === 'format') return (o && o.format != null) ? o.format : (row.format != null ? row.format : (d && d.from ? row[d.from] : undefined));
    if (row[dimId] != null) return row[dimId];
    if (d && d.from && row[d.from] != null) return row[d.from];
    return undefined;
  }
  function dimValuesForTable(baseT, dimId) {
    var out = [], seen = {};
    (baseT.rows || []).forEach(function (r) {
      var v = dimValueFor(dimId, r);
      if (v == null) return;
      var k = typeof v + ':' + String(v);
      if (seen[k]) return;
      seen[k] = true;
      out.push(v);
    });
    try {
      var scope = B && typeof B.scopeOf === 'function' ? B.scopeOf() : null;
      if (scope && scope.all === false) {
        var allowed = typeof B.distinctValues === 'function' ? (B.distinctValues(dimId) || []) : [];
        var allowedKeys = allowed.map(optNormKey);
        out = out.filter(function (v) {
          var key = B.normOutletKey(v);
          return key && allowedKeys.indexOf(key) >= 0;
        });
      }
    } catch (e) { /* pertahankan daftar tabel tanpa penyaring */ }
    if (B.dimSort) out.sort(B.dimSort(dimId));
    return out;
  }
  function exampleFor(tbl, st, params) {
    return B.questionExample(tbl.baseT, availableDims(tbl.base, tbl.baseT), B.questionMetrics(st, tbl.base, tbl), params);
  }
  /** full: semua metrik dan syarat WHERE dari draf, untuk "Lihat SQL". */
  function sampleSql(tableObj, st, example, full) {
    if (!tableObj || !tableObj.baseT) return '';
    var cols = (tableObj.baseT.columns || []).map(function (c) { return c.name; });
    var has = function (name) { return cols.some(function (c) { return String(c).toLowerCase() === String(name).toLowerCase(); }); };
    var colForDim = function (dimId) {
      var lower = function (name) { return cols.find(function (c) { return String(c).toLowerCase() === String(name).toLowerCase(); }) || null; };
      if (dimId === 'tanggal' && has('date')) return lower('date');
      if (dimId === 'bulan' && has('month')) return lower('month');
      if (dimId === 'outlet' && has('outlet_id')) return lower('outlet_id');
      var d = (B.BI_DIMS || []).find(function (x) { return x.id === dimId; });
      if (d && d.from && has(d.from)) return lower(d.from);
      if (has(dimId)) return lower(dimId);
      return null;
    };
    example = example || exampleFor(tableObj, st);
    var pickedDims = example.dims.map(function (id) { return { col: colForDim(id) }; }).filter(function (d) { return d.col; });
    var selectParts = pickedDims.map(function (d) { return d.col; });
    example.measures.slice(0, full ? undefined : 1).forEach(function (id) {
      var measure = full ? measureInfo(st, id) : B.questionMetrics(st, tableObj.base, tableObj).find(m => m.id === id);
      if (measure) selectParts.push(measure.sql);
    });
    if (!selectParts.length) {
      if (!cols.length) return '';
      selectParts.push(cols[0]);
    }
    var sqlTable = /^[A-Za-z_][A-Za-z0-9_.$]*$/.test(String(tableObj.table)) ? tableObj.table : '"' + String(tableObj.table).replace(/"/g, '""') + '"';
    var sql = 'SELECT ' + selectParts.join(', ') + ' FROM ' + sqlTable;
    if (full) {
      var quote = function (v) { return "'" + String(v).replace(/'/g, "''") + "'"; };
      var where = [], dateCol = colForDim('tanggal'), range = draft.range || B.DEFAULT_RANGE;
      if (dateCol && B.timeMode([draft.base]) !== 'fixed') where.push(dateCol + ' BETWEEN ' + quote(range.from) + ' AND ' + quote(range.to));
      // Bagian yang tidak punya kolom langsung di tabel disebut terang-terangan, bukan dibuang diam-diam.
      var later = [], dimLabel = function (id) { var d = (B.BI_DIMS || []).find(function (x) { return x.id === id; }); return d ? d.label : id; };
      example.dims.forEach(function (id) { if (!colForDim(id)) later.push('kelompok ' + dimLabel(id)); });
      Object.keys(draft.filters || {}).forEach(function (id) {
        // Nilai filter outlet berupa nama, sedangkan kolomnya berisi ID.
        if (colForDim(id) && id !== 'outlet') where.push(colForDim(id) + ((draft.exclude || []).indexOf(id) >= 0 ? ' NOT IN (' : ' IN (') + draft.filters[id].map(quote).join(', ') + ')');
        else later.push('filter ' + dimLabel(id) + ((draft.exclude || []).indexOf(id) >= 0 ? ' (bukan)' : ''));
      });
      example.measures.forEach(function (id) { var m = measureInfo(st, id); if (m.filterZone) later.push(m.label + ' hanya zona ' + m.filterZone); });
      if (where.length) sql += ' WHERE ' + where.join(' AND ');
    }
    if (pickedDims.length) sql += ' GROUP BY ' + pickedDims.map(function (d) { return d.col; }).join(', ');
    if (!full) sql += ' LIMIT 100';
    if (full && draft.order) {
      var om = example.measures.indexOf(draft.order.id) >= 0 && measureInfo(st, draft.order.id);
      var oc = om ? om.sql : colForDim(draft.order.id);
      if (oc) sql += ' ORDER BY ' + oc + (draft.order.desc ? ' DESC' : ' ASC'); else later.push('urutan ' + dimLabel(draft.order.id));
    }
    if (full && draft.limit) sql += ' LIMIT ' + draft.limit;
    if (full && later.length) sql += '\n-- Diterapkan saat dijalankan, belum tertulis di atas: ' + later.join('; ');
    return sql;
  }

  // ── messages ──────────────────────────────────────────────────────────────
  function messageHtml(msg, tone) {
    if (!msg) return '';
    if (tone === 'down') {
      return h`<div role="alert" style="display:flex;align-items:flex-start;gap:8px;padding:9px 12px;margin-bottom:12px;border:1px solid rgba(220,38,38,.3);background:var(--down-dim,rgba(220,38,38,.1));border-radius:var(--radius);font-size:12.5px;color:var(--text-100)">${App.icon('AlertTriangle', 14)}<div>${msg}</div></div>`;
    }
    return h`<div role="status" style="display:flex;align-items:flex-start;gap:8px;padding:9px 12px;margin-bottom:12px;border:1px solid rgba(20,184,166,.3);background:var(--up-dim,rgba(20,184,166,.1));border-radius:var(--radius);font-size:12.5px;color:var(--text-100)">${App.icon('CheckCircle2', 14)}<div>${msg}</div></div>`;
  }

  // ── preview ───────────────────────────────────────────────────────────────
  function savedQuestion(st, id) {
    if (!id) return null;
    return ((st && st.questions) || []).find(function (q) { return q && q.id === id; }) || null;
  }
  function usedModelsForId(st, id) {
    if (!id) return [];
    return (st.datasets || []).filter(function (d) { return d && d.origin === 'question' && d.questionId === id; });
  }
  function canonicalDefinition(q) {
    q = q || {};
    var kind = q.kind === 'sql' ? 'sql' : 'builder';
    var out = {
      range: q.range || B.DEFAULT_RANGE,
      sourceId: String(q.sourceId || ''),
      table: String(q.table || ''),
      base: String(q.base || ''),
      kind: kind
    };
    if (kind === 'sql') {
      out.sql = String(q.sql || '').trim();
    } else {
      out.dims = Array.isArray(q.dims) ? q.dims.map(String).sort() : [];
      out.measures = Array.isArray(q.measures) ? q.measures.map(String).sort() : [];
      out.filters = {};
      var f = q.filters && typeof q.filters === 'object' ? q.filters : {};
      Object.keys(f).sort().forEach(function (k) {
        var vals = Array.isArray(f[k]) ? f[k].map(String).sort() : [];
        if (vals.length) out.filters[k] = vals;
      });
      out.exclude = (q.exclude || []).filter(function (k) { return out.filters[k]; }).sort();
    }
    return out;
  }
  function definitionKey(q) {
    return JSON.stringify(canonicalDefinition(q));
  }
  function definitionChanged(stored, candidate) {
    return definitionKey(stored) !== definitionKey(candidate);
  }
  function markDefinitionChanged() {
    if (previewTimer) { clearTimeout(previewTimer); previewTimer = null; previewSeq++; }
    if (preview.state === 'loading') preview = emptyPreview();
    else if (preview.state !== 'idle') preview.outdated = true;
  }
  function replacePreview() {
    if (disposed) return;
    var host = el.querySelector('[data-q-preview]');
    if (!host || !host.parentNode) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = String(previewHtml());
    var next = tmp.firstElementChild;
    if (next) host.parentNode.replaceChild(next, host);
  }
  function previewHtml() {
    var s = preview.state;
    var st = studio.get();
    var dims = preview.dims || [];
    var measures = preview.measures || [];
    var parts = [];
    if (preview.outdated && s !== 'idle' && s !== 'loading') {
      parts.push(h`<div role="status" data-q-preview-outdated style="font-size:11.5px;padding:6px 9px;margin-bottom:8px;border-radius:var(--radius);background:var(--warn-dim,rgba(245,158,11,.14));color:var(--warn);font-weight:600">Pilihan berubah. Jalankan pratinjau kembali untuk melihat hasil terbaru.</div>`);
    }
    if (s === 'idle') {
      parts.push(h`<div role="status" style="font-size:12.5px;color:var(--text-300)">Klik “Jalankan pratinjau” untuk memeriksa hingga 50 baris hasil sebelum menyimpan.</div>`);
    } else if (s === 'loading') {
      parts.push(h`<div role="status" style="font-size:12.5px;color:var(--text-200);display:flex;align-items:center;gap:8px">${App.icon('Loader2', 14)} Menjalankan pratinjau…</div>`);
    } else if (s === 'error' || s === 'tunnel' || s === 'timeout') {
      var src = B.questionSources(st).find(function (x) { return x.id === (draft && draft.sourceId); }) || null;
      var srcName = src && src.name ? src.name : 'data';
      var fallbackMsg = s === 'tunnel'
        ? 'Tunnel SSH putus pada sumber ' + srcName + '. Data tidak dapat diambil.'
        : s === 'timeout'
          ? 'Query pada sumber ' + srcName + ' dihentikan setelah 30 detik.'
          : 'Gagal menjalankan query pada sumber ' + srcName + '.';
      parts.push(h`<div role="alert" style="font-size:12.5px;color:var(--down);line-height:1.55">${preview.error || fallbackMsg}</div>`);
      if (s === 'timeout') {
        parts.push(h`<div style="font-size:11.5px;color:var(--text-300);line-height:1.55;margin-top:6px">Saran: persempit rentang waktu atau tambahkan filter, lalu coba lagi.</div>`);
      }
      parts.push(h`<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-retry>${App.icon('RefreshCw', 12)} Coba lagi</button><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-open-source>${App.icon('Database', 12)} Buka Data Source</button></div>`);
    } else {
      if (s === 'stale') {
        parts.push(h`<div role="alert" style="font-size:12px;color:var(--warn);margin-bottom:8px">${preview.freshnessText || 'Data lama.'}</div>`);
      }
      if (!preview.rows.length) {
        parts.push(h`<div role="status" style="font-size:12.5px;color:var(--text-300)">Tidak ada hasil. ${B.coverageLabel(preview.coverage)}. Hapus beberapa filter atau pilih tabel lain, lalu jalankan kembali.</div>`);
      } else {
        var shown = preview.rows.slice(0, 50);
        var ord = draft.kind === 'builder' && !preview.outdated ? draft.order : null;
        var sortHead = function (id, label, right) {
          var on = ord && ord.id === id, style = right ? h` style="text-align:right"` : '';
          // Tanpa tombol bila bukan penyusun (urutan SQL ditulis di ORDER BY), tabel sudah usang, atau kolomnya sudah dilepas dari kueri.
          if (draft.kind !== 'builder' || preview.outdated || draft.dims.concat(draft.measures).indexOf(id) < 0) return h`<th${style}>${label}</th>`;
          return h`<th aria-sort="${on ? (ord.desc ? 'descending' : 'ascending') : 'none'}"${style}><button type="button" data-q-sort="${id}" title="Urutkan" style="all:unset;cursor:pointer;display:inline-flex;gap:4px;align-items:center">${label}${on ? App.icon(ord.desc ? 'ArrowDown' : 'ArrowUp', 11) : ''}</button></th>`;
        };
        var head = dims.map(function (id) {
          var d = (B.BI_DIMS || []).find(function (x) { return x.id === id; });
          return sortHead(id, d ? d.label : id);
        }).concat(measures.map(function (id) {
          return sortHead(id, measureInfo(st, id).label, true);
        }));
        var bodyRows = shown.map(function (row) {
          return h`<tr>${dims.map(function (id) {
            return h`<td>${B.dimLabel(id, row[id])}</td>`;
          }).concat(measures.map(function (id) {
            var m = measureInfo(st, id);
            return h`<td style="text-align:right;font-family:var(--font-mono);font-size:12px">${B.fmtValue(row[id], m.fmt)}</td>`;
          }))}</tr>`;
        });
        parts.push(h`<div style="max-height:360px;overflow:auto;border:1px solid var(--border-dim);border-radius:var(--radius)"><table class="table dtable"><thead><tr>${head}</tr></thead><tbody>${bodyRows}</tbody></table></div>`);
        var summary = (shown.length < preview.total ? shown.length + ' baris pertama dari ' : '') + preview.total + ' baris hasil' + (shown.length > 8 ? ' (gulir tabel untuk melihat lainnya)' : '') + ' · ' + B.coverageLabel(preview.coverage);
        if (preview.truncated) summary += ' · dipotong pada batas ' + (B.MAX_QUESTION_ROWS || 10000).toLocaleString('id-ID') + ' baris';
        if (preview.freshnessText && s !== 'stale') summary += ' · ' + preview.freshnessText;
        parts.push(h`<div role="status" style="font-size:11.5px;color:var(--text-300);margin-top:7px">${summary}</div>`);
      }
      if (preview.notes && preview.notes.length) {
        parts.push(h`<div style="font-size:11px;color:var(--warn);margin-top:5px">${preview.notes.join('; ')}</div>`);
      }
    }
    return h`<section data-q-preview data-state="${s}"${preview.outdated ? h` data-outdated="true"` : ''} aria-live="polite" style="margin-top:8px;padding:12px 14px;background:var(--bg-elevated);border:1px solid var(--border-dim);border-radius:var(--radius)"><div style="font-weight:700;font-size:12.5px;margin-bottom:8px">3. Pratinjau <span style="font-weight:400;color:var(--text-300)">· simulasi atas data contoh</span></div>${parts}</section>`;
  }
  function draftSnapshot() {
    return {
      id: draft.id, name: draft.name, desc: draft.desc, kind: draft.kind,
      range: draft.range || B.DEFAULT_RANGE,
      sourceId: draft.sourceId, table: draft.table, base: draft.base,
      dims: (draft.dims || []).slice(), measures: (draft.measures || []).slice(),
      filters: App.clone(draft.filters || {}), exclude: (draft.exclude || []).slice(), order: draft.order || null, limit: draft.limit || null, sql: draft.sql || ''
    };
  }
  /** focusAfter: pemilih yang difokuskan lagi setelah hasil tampil (dipakai saat mengurutkan lewat kepala kolom). */
  function runPreview(focusAfter, scrollLeft) {
    if (!draft || !draft.base || !draft.table) {
      preview = Object.assign(emptyPreview(), { state: 'error', error: 'Pilih sumber dan tabel terlebih dahulu.' });
      replacePreview();
      return;
    }
    if (draft.kind === 'sql' && !canSql()) {
      preview = Object.assign(emptyPreview(), { state: 'error', error: SQL_DENIED });
      replacePreview();
      return;
    }
    if (draft.kind !== 'sql' && (!draft.measures || !draft.measures.length)) {
      preview = Object.assign(emptyPreview(), { state: 'error', error: 'Pilih minimal satu metrik sebelum menjalankan pratinjau.' });
      replacePreview();
      return;
    }
    var st = studio.get();
    var src = B.questionSources(st).find(function (s) { return s.id === draft.sourceId; }) || null;
    var sim = (src && src.sim) || 'ok';
    cancelPreviewTimer();
    var seq = previewSeq;
    preview = Object.assign(emptyPreview(), { state: 'loading' });
    replacePreview();
    var panel = el.querySelector('[data-q-preview]');
    if (panel) panel.scrollIntoView({ block: window.matchMedia('(max-width:900px)').matches && !focusAfter ? 'center' : 'nearest' });
    previewTimer = setTimeout(function () {
      previewTimer = null;
      if (disposed || seq !== previewSeq) return;
      var parsedFields = null;
      if (draft.kind === 'sql') {
        parsedFields = B.parseSelect(draft.sql, draft.table, draft.base);
        if (!parsedFields.ok) {
          preview = Object.assign(emptyPreview(), { state: 'error', error: 'Query SQL tidak valid: ' + parsedFields.reason, sourceSim: sim });
          replacePreview();
          if (/^\s*(?!select\b)[a-z]/i.test(draft.sql)) App.success('gap-i-s13-sql-rejected');
          return;
        }
        if (!parsedFields.measures || !parsedFields.measures.length) {
          preview = Object.assign(emptyPreview(), { state: 'error', error: 'Query SQL wajib memuat minimal satu metrik (SUM/AVG/COUNT/COUNT DISTINCT/MIN/MAX).', sourceSim: sim });
          replacePreview();
          return;
        }
      }
      if (sim === 'down' || sim === 'tunnel' || sim === 'timeout') {
        var stateName = sim === 'down' ? 'error' : sim === 'tunnel' ? 'tunnel' : 'timeout';
        var srcName = (src && src.name) ? src.name : 'data';
        var errMsg = sim === 'down' ? 'Gagal terhubung ke sumber ' + srcName + ': sumber tidak terjangkau.'
          : sim === 'tunnel' ? 'Tunnel SSH putus pada sumber ' + srcName + '. Data tidak dapat diambil.'
          : 'Query pada sumber ' + srcName + ' dihentikan setelah 30 detik.';
        preview = Object.assign(emptyPreview(), { state: stateName, error: errMsg, sourceSim: sim });
        replacePreview();
        return;
      }
      var res = B.runQuestion(draftSnapshot(), st, draft.range || B.DEFAULT_RANGE);
      if (res.error) {
        preview = Object.assign(emptyPreview(), { state: 'error', error: res.error, sourceSim: sim });
        replacePreview();
        return;
      }
      var freshnessText = '';
      try {
        var fr = B.freshness(src || {}, st);
        freshnessText = fr && fr.text ? fr.text : '';
      } catch (e) { freshnessText = ''; }
      var dims = parsedFields ? parsedFields.dims : (draft.dims || []).slice();
      var measures = parsedFields ? parsedFields.measures : (draft.measures || []).slice();
      var rows = res.rows || [];
      var stateName2 = rows.length ? (sim === 'stale' ? 'stale' : 'ready') : (sim === 'stale' ? 'stale' : 'empty');
      preview = {
        state: stateName2, coverage: res.coverage, rows: rows, notes: res.notes || [], truncated: !!res.truncated, error: null,
        dims: dims, measures: measures, total: rows.length, freshnessText: freshnessText,
        outdated: false, sourceSim: sim
      };
      replacePreview();
      // Fokus hanya dikembalikan bila pemakai belum pindah ke kolom lain selama menunggu.
      var back = focusAfter && document.activeElement === document.body && el.querySelector(focusAfter);
      if (back) { back.closest('div').scrollLeft = scrollLeft || 0; back.focus({ preventScroll: true }); }
      if (parsedFields && rows.length) App.success('gap-i-s13-sql-ran');
    }, 600);
  }

  function stepBar() {
    return SH.stepBar();
  }

  // ── list view ─────────────────────────────────────────────────────────────
  function usedBy(st, q) {
    return (st.datasets || []).filter(function (d) { return d && d.origin === 'question' && d.questionId === q.id; });
  }
  function renderList(st) {
    var questions = st.questions || [];
    var sourceName = function (id) {
      var s = B.questionSources(st).find(function (x) { return x.id === id; });
      return s ? s.name : (id || '—');
    };
    var rows = questions.map(function (q) {
      var models = usedBy(st, q);
      var modelNames = models.map(function (m) { return m.name; }).join(', ') || '—';
      var blockedTitle = models.length ? 'Dipakai Model: ' + modelNames : '';
      return h`<tr>
        <td data-label="Nama" style="font-weight:600">${q.name}</td>
        <td data-label="Sumber · tabel" style="font-size:11.5px;color:var(--text-200)">${sourceName(q.sourceId)} · <span style="font-family:var(--font-mono);font-size:11px">${q.table || '—'}</span></td>
        <td data-label="Jenis">${SH.pill(q.kind === 'sql' ? 'SQL' : 'Builder', q.kind === 'sql' ? 'info' : 'neutral')}</td>
        <td data-label="Dipakai Model" style="font-size:11.5px">${modelNames}</td>
        <td data-label="Diperbarui" style="font-size:11.5px;color:var(--text-300)">${q.updated || '—'}</td>
        <td data-label="Aksi" style="white-space:nowrap"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-open="${q.id}">${App.icon('Pencil', 12)} Buka</button> <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-q-del="${q.id}" title="${blockedTitle}" style="color:${models.length ? 'var(--text-300)' : 'var(--down)'}">${App.icon('Trash2', 12)} Hapus</button></td>
      </tr>`;
    });
    var body = h`<div>
      <style>@media (max-width:600px){.bi-q-list-scroll{overflow-x:visible!important}.bi-q-table,.bi-q-table tbody,.bi-q-table tr,.bi-q-table td{display:block;width:100%}.bi-q-table thead{display:none}.bi-q-table tr{padding:10px 12px;border-bottom:1px solid var(--border-dim)}.bi-q-table td{border:none;padding:4px 0;white-space:normal!important;overflow-wrap:anywhere}.bi-q-table td::before{content:attr(data-label);display:block;font-size:10.5px;font-weight:600;color:var(--text-300);margin-bottom:2px}.bi-q-table td[data-label="Aksi"]{display:flex;gap:8px;flex-wrap:wrap;padding-top:8px}.bi-q-table td[data-label="Aksi"]::before{display:none}}</style>
      ${stepBar()}
      ${messageHtml(listMsg, listMsgTone)}
      ${questions.length
        ? ui.sectionCard({ title: 'Daftar Question', sub: questions.length + ' Question tersimpan', pad: false, body: h`<div class="bi-q-list-scroll" style="overflow-x:auto"><table class="table dtable bi-q-table"><thead><tr><th>Nama</th><th>Sumber · tabel</th><th>Jenis</th><th>Dipakai Model</th><th>Diperbarui</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table></div>` })
        : ui.emptyState({ icon: 'FileSearch', title: 'Belum ada Question', hint: 'Buat pertanyaan dari sumber data dengan query builder atau SQL, lalu simpan sebagai Model.', action: h`<button type="button" class="btn-sm" data-q-new>${App.icon('Plus', 13)} Question baru</button>` })}
    </div>`;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Question',
      domain: 'Analytics Studio',
      subtitle: 'Susun pertanyaan, periksa hasilnya, lalu tambahkan ke Dashboard.',
      actions: questions.length ? h`<button type="button" class="btn-sm" data-q-new>${App.icon('Plus', 13)} Question baru</button>` : '',
      body: body
    }));
  }

  // ── editor view ───────────────────────────────────────────────────────────
  function tabsHtml() {
    if (!canSql()) return h`<div style="margin-bottom:12px"><b style="font-size:13px">${draft.kind === 'sql' ? 'SQL' : 'Query builder'}</b>${draft.kind !== 'sql' ? h`<div data-q-sql-denied style="display:flex;align-items:center;gap:6px;margin-top:4px;font-size:11.5px;color:var(--text-300)">${App.icon('Lock', 12)} ${SQL_DENIED}</div>` : ''}</div>`;
    var pairs = [['builder', 'Query builder'], ['sql', 'SQL']];
    return h`<div role="tablist" aria-label="Mode definisi" style="display:flex;gap:2px;border-bottom:1px solid var(--border-dim);margin-bottom:12px">
      ${pairs.map(function (pair) {
        var on = draft.kind === pair[0];
        return h`<button type="button" role="tab" aria-selected="${on ? 'true' : 'false'}" data-state="${on ? 'active' : 'inactive'}" data-q-tab="${pair[0]}" style="padding:8px 14px;background:transparent;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-weight:${on ? 600 : 500};margin-bottom:-1px">${pair[1]}</button>`;
      })}
    </div>`;
  }
  function periodHtml() {
    return h`<div class="q-period" style="font-size:12.5px">${B.timeMode([draft.base]) === 'fixed' ? 'Seluruh data tanpa tanggal' : SH.periodInputs(B, draft.range || B.DEFAULT_RANGE, false)}</div>`;
  }
  function sqlText(st) {
    return sampleSql(currentTableInfo(st), st, { dims: draft.dims, measures: draft.measures }, true);
  }
  function fieldLabel(st, id) {
    var dim = B.BI_DIMS.find(function (d) { return d.id === id; });
    return dim ? dim.label : measureInfo(st, id).label;
  }
  function selectionText(st) {
    if (!draft.measures.length) return 'Pilih minimal satu metrik untuk menjalankan dan menyimpan Question.';
    var labels = draft.measures.map(function (id) { return measureInfo(st, id).label; });
    var groups = draft.dims.map(function (id) {
      var dim = B.BI_DIMS.find(function (d) { return d.id === id; });
      return dim ? dim.label : id;
    });
    var count = Object.keys(draft.filters).length;
    var fixed = B.timeMode([draft.base]) === 'fixed';
    return labels.join(', ') + (groups.length ? ' per ' + groups.join(' dan ') : ' · satu baris ringkasan') +
      (count ? ' · ' + count + ' filter aktif' : '') + ' · ' +
      (fixed ? 'Seluruh data tanpa tanggal' : 'Periode ' + B.periodLabel(draft.range || B.DEFAULT_RANGE)) +
      (draft.order ? ' · urut ' + fieldLabel(st, draft.order.id) + (draft.order.desc ? ' terbesar dulu' : ' terkecil dulu') : '') +
      (draft.limit ? ' · ' + draft.limit + ' baris teratas' : '');
  }
  // Disusun seperti notebook: dibaca dari atas ke bawah (saring, hitung, kelompokkan), tiap pilihan jadi satu pil.
  function builderHtml(st, baseId, baseT, measures) {
    if (!measures.length) return ui.emptyState({
      icon: 'Database', title: baseId ? 'Tabel ini tidak memiliki metrik' : 'Belum ada tabel contoh',
      hint: baseId ? 'Pilih tabel lain yang memiliki angka untuk dihitung, misalnya transaksi atau kunjungan.' : 'Hubungkan sumber dengan tabel yang sesuai katalog contoh.',
      action: h`<button type="button" class="btn-sm-outline" data-q-open-source>Buka Data Source</button>`
    });
    var dims = availableDims(baseId, baseT);
    var dimName = function (id) { var d = dims.find(function (x) { return x.id === id; }); return d ? d.label : id; };
    var pill = function (tone, text, kind, id) {
      var body = kind === 'filter' && dims.some(function (d) { return d.id === id; })
        ? h`<button type="button" class="q-pill-text" data-q-filter-edit="${id}" aria-expanded="${filterEdit === id ? 'true' : 'false'}" title="Ubah nilai filter">${text}</button>`
        : h`<span class="q-pill-text">${text}</span>`;
      return h`<span class="q-pill" data-tone="${tone}">${body}<button type="button" class="q-pill-x" data-q-rm="${kind}" data-id="${id}" aria-label="Hapus ${text}">${App.icon('X', 12)}</button></span>`;
    };
    var adder = function (kind, label, opts) {
      return opts.length ? h`<details class="q-add" data-q-add-menu="${kind}"><summary class="btn-sm-ghost" data-variant="ghost" data-size="sm">${App.icon('Plus', 12)} ${label}</summary><div class="q-add-list">${opts.map(function (o) { return h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-q-add="${kind}" data-id="${o.id}">${o.label}</button>`; })}</div></details>` : '';
    };
    var remaining = measures.filter(m => !draft.measures.includes(m.id));
    var saved = remaining.filter(m => !m.generated);
    var selectedAggregates = new Set(measures.filter(m => m.generated && draft.measures.includes(m.id)).map(m => m.id));
    var metricMenu = h`<details class="q-add" data-q-add-menu="measure">
      <summary class="btn-sm-ghost">${App.icon('Plus', 12)} Tambah metrik</summary>
      <div class="q-add-list">
        <details><summary><b>Metrik dasar</b> · Hitung dari kolom</summary>
        <span>COUNT menghitung baris yang memiliki nilai. SUM menjumlahkan nilai kolom angka.</span>
        ${baseT.columns.map(c => {
          var choices = remaining.filter(m => m.generated && m.col === c.name);
          return choices.length ? h`<details><summary>${c.label || c.name} · ${c.type}</summary>
            ${choices.map(m => h`<button type="button" class="btn-sm-ghost" data-q-add="measure" data-id="${m.id}">${m.label}</button>`)}
          </details>` : '';
        })}
        ${remaining.some(m => m.generated) ? '' : 'Semua agregasi sudah dipilih.'}
        </details>
        <details><summary><b>Metrik tersimpan</b> · ${saved.length} tersedia</summary>
        ${saved.length ? saved.map(m => h`<button type="button" class="btn-sm-ghost" data-q-add="measure" data-id="${m.id}">${m.label} · ${m.status || 'Certified'}${selectedAggregates.has(m.aggregationId) ? ' · Setara dengan ' + m.sql + ' yang dipilih' : ''}</button>`) : h`<span>Tak ada metrik lain yang sesuai.</span>`}
        </details>
        ${B.can('metric.create') && measures.length >= 2 ? h`<button type="button" class="btn-sm-outline" data-q-create-metric>${App.icon('Plus', 12)} Buat metrik baru</button>` : ''}
      </div></details>`;
    var filters = draft.filters || {};
    var isNot = function (id) { return (draft.exclude || []).indexOf(id) >= 0; };
    var filterPills = Object.keys(filters).map(function (id) {
      var vals = filters[id];
      return pill('filter', dimName(id) + (isNot(id) ? ' bukan ' : ' adalah ') + (vals.length <= 2 ? vals.map(function (v) { return B.dimLabel(id, v); }).join(', ') : vals.length + ' nilai'), 'filter', id);
    });
    // Tanggal dan bulan sudah diatur lewat periode, jadi tidak ditawarkan lagi sebagai filter.
    var canFilter = dims.filter(function (d) { return d.id !== 'tanggal' && d.id !== 'bulan' && !filters[d.id] && d.id !== filterEdit && dimValuesForTable(baseT, d.id).length; });
    var editor = '';
    if (filterEdit && dims.some(function (d) { return d.id === filterEdit; })) {
      var picked = (filters[filterEdit] || []).map(String);
      editor = h`<div class="q-editor" data-q-filter-editor role="group" aria-label="Nilai filter ${dimName(filterEdit)}">
        <div style="font-weight:600;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${dimName(filterEdit)} <select class="select" style="width:auto" data-q-filter-op aria-label="Cara menyaring ${dimName(filterEdit)}"><option value="in">adalah salah satu dari</option><option value="not"${isNot(filterEdit) ? h` selected` : ''}>bukan salah satu dari</option></select></div>
        <div class="q-options" style="max-height:176px;overflow:auto">${dimValuesForTable(baseT, filterEdit).map(function (v) {
          var sv = String(v);
          return h`<label class="q-choice"><input type="checkbox" class="input" style="width:15px;height:15px;flex:none;margin:0" data-q-filter-val="${sv}"${picked.indexOf(sv) >= 0 ? h` checked` : ''}> <span>${B.dimLabel(filterEdit, v)}</span></label>`;
        })}</div>
        <div style="margin-top:9px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-filter-done>Selesai</button><span class="q-help" style="margin:0">${picked.length ? picked.length + ' nilai dipilih' : 'Belum ada nilai dipilih, jadi filter ini belum dipakai.'}</span></div>
      </div>`;
    }
    var step = function (title, help, body) {
      return h`<div class="q-step"><div><b>${title}</b><div class="q-help">${help}</div></div><div>${body}</div></div>`;
    };
    return h`<div data-q-panel="builder">
      <style>
        [data-q-panel] .q-step{display:grid;grid-template-columns:minmax(0,170px) minmax(0,1fr);gap:8px 16px;padding:9px 0;border-top:1px solid var(--border-dim);font-size:13px}
        [data-q-panel] .q-step>div:first-child{min-width:0;overflow-wrap:anywhere}
        [data-q-panel] .q-step:first-of-type{border-top:0;padding-top:2px}
        @container (max-width:640px){[data-q-panel] .q-step{grid-template-columns:minmax(0,1fr)}}
        [data-q-panel] .q-pills{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
        [data-q-panel] .q-pill{--tone:var(--cyan);display:inline-flex;align-items:center;border-radius:999px;font-size:12.5px;font-weight:600;background:color-mix(in srgb,var(--tone) 11%,transparent);border:1px solid color-mix(in srgb,var(--tone) 38%,transparent)}
        [data-q-panel] .q-pill[data-tone=metric]{--tone:var(--up)}
        [data-q-panel] .q-pill[data-tone=group]{--tone:#2563eb}
        [data-q-panel] .q-pill-text{all:unset;padding:5px 2px 5px 11px}
        [data-q-panel] button.q-pill-text{cursor:pointer}
        [data-q-panel] .q-pill-x{all:unset;cursor:pointer;display:grid;place-items:center;width:24px;height:24px;margin:0 3px;border-radius:50%}
        [data-q-panel] .q-pill-x:hover{background:color-mix(in srgb,var(--tone) 22%,transparent)}
        [data-q-panel] .q-pill :focus-visible{outline:2px solid var(--cyan);outline-offset:1px;border-radius:999px}
        [data-q-panel] .q-add{position:relative}
        [data-q-panel] .q-add>summary{list-style:none;cursor:pointer;border:1px dashed var(--border-dim)}
        [data-q-panel] .q-add>summary::-webkit-details-marker{display:none}
        [data-q-panel] .q-add-list{position:absolute;z-index:20;left:0;top:calc(100% + 4px);min-width:210px;max-height:260px;overflow:auto;display:grid;padding:4px;background:var(--bg-surface,var(--bg-elevated));border:1px solid var(--border-dim);border-radius:var(--radius);box-shadow:0 8px 24px rgba(0,0,0,.14)}
        [data-q-panel] .q-add-list button{justify-content:flex-start;text-align:left;white-space:normal;height:auto;overflow-wrap:anywhere}
        [data-q-panel] .q-add[data-q-add-menu=measure][open]{width:100%}
        [data-q-panel] [data-q-add-menu=measure] .q-add-list{position:static;min-width:0;margin-top:6px;padding:10px;gap:5px;font-size:12px;max-height:none}
        [data-q-panel] .q-add-list summary{cursor:pointer;padding:6px;background:var(--bg-overlay)}
        [data-q-panel] .q-editor{margin-top:10px;padding:12px;border:1px solid var(--border-dim);border-radius:var(--radius);background:var(--bg-elevated);font-size:12.5px}
        [data-q-panel] .q-options{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}
        [data-q-panel] .q-choice{display:flex;align-items:center;gap:7px;padding:6px 9px;font-size:12.5px;cursor:pointer;border:1px solid var(--border-dim);border-radius:var(--radius)}
        [data-q-panel] .q-choice:has(:checked){border-color:var(--cyan);background:var(--bg-overlay);font-weight:600}
        [data-q-panel] .q-help{font-size:12px;color:var(--text-300);margin-top:3px}
      </style>
      ${step('Saring', 'Data mana yang ikut dihitung.', h`<div class="q-pills">${periodHtml()}${filterPills}${adder('filter', 'Tambah filter', canFilter)}</div>${editor}`)}
      ${step('Hitung', 'Angka yang ingin dilihat, minimal satu.', h`<div class="q-pills">${draft.measures.map(function (id) { return pill('metric', measureInfo(st, id).label, 'measure', id); })}${metricMenu}</div>`)}
      ${step('Kelompokkan menurut', 'Satu baris per kombinasi. Kosongkan untuk satu angka total.', h`<div class="q-pills">${draft.dims.map(function (id) { return pill('group', dimName(id), 'dim', id); })}${adder('dim', 'Tambah kelompok', dims.filter(function (d) { return draft.dims.indexOf(d.id) < 0; }))}</div>`)}
      ${step('Urutkan dan batasi', 'Opsional. Misalnya 10 outlet teratas.', h`<div class="q-pills">
        <select class="select" style="width:auto" data-q-order aria-label="Urutkan menurut"><option value="">Urutan bawaan</option>${draft.dims.concat(draft.measures).map(function (id) { return h`<option value="${id}"${draft.order && draft.order.id === id ? h` selected` : ''}>${fieldLabel(st, id)}</option>`; })}</select>
        <select class="select" style="width:auto" data-q-order-dir aria-label="Arah urutan"${draft.order ? '' : h` disabled`}><option value="asc">Terkecil dulu</option><option value="desc"${draft.order && draft.order.desc ? h` selected` : ''}>Terbesar dulu</option></select>
        <label style="display:inline-flex;gap:6px;align-items:center;font-size:12.5px">Batas baris <input type="number" class="input" style="width:96px" min="1" max="${B.MAX_QUESTION_ROWS}" step="1" data-q-limit value="${draft.limit || ''}" placeholder="Semua"></label>
      </div>`)}
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;border-top:1px solid var(--border-dim);padding-top:14px">
        <div role="status" data-q-summary style="font-size:13px;font-weight:600">${selectionText(st)}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-q-sql-view aria-expanded="${showSql ? 'true' : 'false'}">${App.icon('Terminal', 13)} ${showSql ? 'Sembunyikan SQL' : 'Lihat SQL'}</button></div>
      </div>
      ${showSql ? h`<pre data-q-sql-text style="margin:10px 0 0;padding:10px 12px;border:1px solid var(--border-dim);border-radius:var(--radius);background:var(--bg-elevated);font-family:var(--font-mono);font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere">${sqlText(st)}</pre>` : ''}
    </div>`;
  }
  function sqlHtml() {
    var blocked = !canSql();
    return h`<div data-q-panel="sql">
      ${blocked ? h`<div role="alert" data-q-sql-denied style="display:flex;align-items:flex-start;gap:8px;padding:9px 12px;margin-bottom:12px;border:1px solid rgba(220,38,38,.3);background:var(--down-dim,rgba(220,38,38,.1));border-radius:var(--radius);font-size:12.5px;color:var(--text-100)">${App.icon('Lock', 14)}<div>${SQL_DENIED} Akun aktif tidak dapat menjalankan atau menyimpan definisi SQL.</div></div>` : ''}
      <div style="margin-bottom:12px">${periodHtml()}</div>
      ${ui.field({ label: 'Query SQL', id: 'q-sql', hint: 'Satu pernyataan SELECT. SQL dibaca di browser dan dihitung dari data contoh, tidak dikirim ke database.', span: 1, control: h`<textarea id="q-sql" data-q-sql rows="7" aria-label="Query SQL"${blocked ? h` readonly aria-readonly="true"` : ''} class="textarea" style="width:100%;font-family:var(--font-mono);font-size:12px;line-height:1.55">${draft.sql || ''}</textarea>` })}
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px">
        <span style="font-size:11px;color:var(--text-300)">Contoh query terisi otomatis dari tabel terpilih.</span>
      </div>
    </div>`;
  }
  function usedModelNotice(st) {
    if (!draft || !draft.id) return '';
    var stored = savedQuestion(st, draft.id);
    if (!stored) return '';
    var models = usedModelsForId(st, draft.id);
    if (!models.length) return '';
    var names = models.map(function (m) { return m.name; }).join(', ');
    return h`<div role="status" data-q-used-notice style="display:flex;align-items:flex-start;gap:8px;padding:9px 12px;margin-bottom:12px;border:1px solid var(--border-base);background:var(--bg-overlay);border-radius:var(--radius);font-size:12px;color:var(--text-200);line-height:1.55">${App.icon('Info', 14)}<div>Question ini dipakai oleh Model: <b>${names}</b>. Nama dan deskripsi masih dapat diubah, tetapi definisi (sumber, tabel, jenis, dimensi, metrik, filter, SQL) tidak dapat diubah selama dipakai Model. Gunakan <b>Simpan sebagai Question baru</b> untuk menyimpan definisi baru sebagai salinan.</div></div>`;
  }
  function renderEditor(st) {
    var sources = sourceEntries(st);
    var se = sources.find(function (x) { return x.src.id === draft.sourceId; });
    if (!se || !matchTableInSource(se, draft.table, draft.base)) {
      var def = se ? { src: se.src, table: pickDefaultTable(se) } : pickDefaultSource(st);
      if (def && !draft.id) {
        applyTable(st, def.src.id, def.table);
        se = findSourceState(st, draft.sourceId);
      }
    }
    var baseId = draft.base;
    var baseT = baseId && B.BI_TABLES ? B.BI_TABLES[baseId] : null;
    var measures = B.questionMetrics(st, baseId, draft);
    catalog = new Map(measures.map(m => [m.id, m]));
    var sourceOpts = sources.map(function (x) {
      return h`<option value="${x.src.id}"${draft.sourceId === x.src.id ? h` selected` : ''}>${x.src.name}</option>`;
    });
    var tableOpts = se ? se.tables.map(function (t) {
      if (!t.resolvable) return h`<option value="${t.entry}" disabled>${t.entry} — belum ada data contoh</option>`;
      var isSel = baseId === t.base && (draft.table === t.table || draft.table === t.entry);
      return h`<option value="${t.entry}"${isSel ? h` selected` : ''}>${t.label} · ${t.table}</option>`;
    }) : [];
    var actions = h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-back>${App.icon('ArrowLeft', 13)} Daftar</button>`;
    var saveBody = h`<div>
      ${messageHtml(saveMsg, saveMsgTone)}
      ${draft.id && B.can('dashboard.create') && B.can('model.edit') ? h`<div style="margin-bottom:12px">
        <button type="button" class="btn-sm" data-q-dashboard>Tambahkan ke Dashboard</button>
        <div style="font-size:12px;margin-top:5px">Buat model dan draf dashboard baru dari Question tersimpan.</div>
      </div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:10px 14px;margin-bottom:12px">
            ${ui.field({ label: 'Nama Question', required: true, id: 'q-name', span: 1, control: h`<input id="q-name" data-q-name class="input" value="${draft.name || ''}" placeholder="mis. Penjualan harian per outlet" aria-label="Nama Question">` })}
            ${ui.field({ label: 'Deskripsi (opsional)', id: 'q-desc', span: 1, control: h`<textarea id="q-desc" data-q-desc class="textarea" rows="2" style="width:100%;min-height:0;resize:vertical" placeholder="Opsional" aria-label="Deskripsi Question">${draft.desc || ''}</textarea>` })}
      </div>
      <div style="font-size:12.5px;color:var(--text-200);line-height:1.6;margin-bottom:10px"><div>Simpan Question untuk menambahkannya ke Dashboard.</div><div>Pilih <b>Simpan sebagai Model</b> untuk menyimpan kueri sekaligus membuat sumber laporan.</div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">${draft.id ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-q-save-copy>${App.icon('Copy', 13)} Simpan sebagai Question baru</button>` : ''}<button type="button" class="btn-sm" data-q-save>${App.icon('Save', 13)} Simpan Question</button><button type="button" class="btn-sm-outline" data-q-to-model>${App.icon('Layers', 13)} Simpan sebagai Model</button></div>
    </div>`;
    var tableHint = baseT ? (baseT.rows || []).length.toLocaleString('id-ID') + ' baris' : '';
    var body = h`<div>
      <style>
        .q-step-nav{position:sticky;top:0;z-index:20;margin-bottom:10px}
        .q-step-nav a.btn-sm-outline{white-space:nowrap}
        @media(max-width:600px){.q-step-nav [data-bi-next]{min-height:44px}}
        .q-editor-layout{display:grid;grid-template-columns:minmax(min(702px,calc(100% - 312px)),3fr) minmax(300px,2fr);gap:12px;align-items:start}
        .q-editor-layout>*{min-width:0;container-type:inline-size}
        .q-editor-layout .card{gap:0}
        .q-editor-layout .field{gap:2px;margin-bottom:0}
        @media (max-width:900px){.q-editor-layout{grid-template-columns:minmax(0,1fr)!important}}
        @container (max-width:640px){
          .q-editor-layout .q-period{width:100%}
          .q-period>span{display:grid!important;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)}
          .q-period>span>*{grid-row:2}
          .q-period input{width:100%!important;min-width:0}
        }
        @container (max-width:400px){
          .q-editor-layout [data-q-save],.q-editor-layout [data-q-to-model],.q-editor-layout [data-q-save-copy]{width:100%}
        }
        .q-pilih-body{padding:8px 12px}
        .q-pilih-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:6px 10px}
      </style>
      <div class="q-step-nav">${stepBar()}</div>
      ${usedModelNotice(st)}
      <div class="q-editor-layout">
        <div>
          ${ui.sectionCard({
            title: '',
            style: 'margin:0',
            pad: false,
            body: h`<div class="q-pilih-body">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
                <div>
                  <div class="sect-lbl">1. Pilih data</div>
                  <div style="font-size:10.5px;color:var(--text-300);margin-top:2px">${!baseT ? 'Pilih sumber data untuk mulai.' : !measures.length ? 'Pilih tabel dengan metrik untuk memulai.' : draft.id ? 'Mengganti akan mengatur ulang kueri.' : 'Contoh sudah terisi. Ubah sesukanya.'}</div>
                </div>
                ${draft.id ? '' : h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-new data-q-reset>${App.icon('RefreshCw', 13)} Reset contoh</button>`}
              </div>
              <div class="q-pilih-grid">
                ${ui.field({ label: 'Sumber data', id: 'q-source', span: 1, hint: sources.length ? 'Mengganti sumber/tabel mengatur ulang kueri.' : 'Belum ada sumber dengan tabel contoh.', control: h`<select id="q-source" data-q-source class="select" style="width:100%;max-width:100%" aria-label="Sumber data"${sources.length ? '' : h` disabled`}>${sourceOpts.length ? sourceOpts : h`<option value="">Tidak ada sumber</option>`}</select>` })}
                ${ui.field({ label: 'Tabel', id: 'q-table', span: 1, hint: tableHint, control: h`<select id="q-table" data-q-table class="select" style="width:100%;max-width:100%" aria-label="Tabel"${se ? '' : ' disabled'}>${tableOpts.length ? tableOpts : h`<option value="">Tidak ada tabel</option>`}</select>` })}
              </div>
            </div>`
          })}
          ${ui.sectionCard({
            title: '2. Susun kueri',
            sub: 'Baca dari atas ke bawah: saring datanya, pilih angkanya, lalu kelompokkan.',
            style: 'margin-top:12px',
            body: h`<div>${tabsHtml()}${draft.kind === 'sql' ? sqlHtml() : builderHtml(st, baseId, baseT, measures)}</div>`
          })}
        </div>
        <div>
          ${draft.kind === 'sql' || measures.length ? h`
            <button type="button" class="btn-sm" data-q-run${(draft.kind === 'sql' ? !canSql() : !draft.measures.length) ? h` disabled` : ''}>${App.icon('Play', 13)} Jalankan pratinjau</button>
            ${previewHtml()}` : ''}
          ${ui.sectionCard({ title: '4. Beri nama dan simpan', style: 'margin-top:12px', body: saveBody })}
        </div>
      </div>
    </div>`;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Question',
      domain: 'Analytics Studio',
      subtitle: 'Pilih sumber data, susun kueri, periksa pratinjau, lalu simpan.',
      actions: actions,
      body: body
    }));
  }
  function render() {
    if (disposed) return;
    if (!SH.guardPage(el, 'question.create', B)) return;
    var st = studio.get();
    if (view === 'editor' && draft) renderEditor(st);
    else renderList(st);
  }

  // ── editor actions ────────────────────────────────────────────────────────
  function openNew(params) {
    if (!canCreate()) { render(); return; }
    var st = studio.get();
    var selection = params?.source ? params : SH.questionSelection();
    var src = findSourceState(st, selection.source);
    var def = src ? { src: src.src, table: src.resolvable.find(t => t.entry === selection.table) || pickDefaultTable(src) } : pickDefaultSource(st);
    draft = { id: null, name: '', desc: '', kind: 'builder', sourceId: '', table: '', base: '', dims: [], measures: [], filters: {}, sql: '', updated: '', owner: '' };
    if (def) applyTable(st, def.src.id, def.table, params);
    else { cancelPreviewTimer(); preview = emptyPreview(); }
    saveMsg = ''; listMsg = '';
    view = 'editor';
    render();
  }
  function openQuestion(id) {
    if (!canCreate()) { render(); return; }
    var st = studio.get();
    var q = (st.questions || []).find(function (x) { return x.id === id; });
    if (!q) return;
    cancelPreviewTimer();
    var d = App.clone(q);
    d.dims = Array.isArray(d.dims) ? d.dims.slice() : [];
    d.measures = Array.isArray(d.measures) ? d.measures.slice() : [];
    d.filters = d.filters && typeof d.filters === 'object' ? App.clone(d.filters) : {};
    d.exclude = Array.isArray(d.exclude) ? d.exclude.slice() : [];
    d.sql = d.sql || '';
    d.kind = d.kind === 'sql' ? 'sql' : 'builder';
    var se = findSourceState(st, d.sourceId);
    var tbl = se ? matchTableInSource(se, d.table, d.base) : null;
    if (!tbl) {
      var alt = findAnyTable(st, d.table, d.base);
      if (alt) { se = alt.se; tbl = alt.table; }
    }
    if (se && tbl) {
      d.sourceId = se.src.id; d.table = tbl.table; d.base = tbl.base;
    } else {
      var def = pickDefaultSource(st);
      if (def) { d.sourceId = def.src.id; d.table = def.table.table; d.base = def.table.base; }
    }
    draft = d;
    SH.questionSelection(B.draftTable(st, d) || {});
    filterEdit = null;
    if (d.kind === 'sql' && !String(d.sql || '').trim()) {
      var info = currentTableInfo(st);
      if (info) d.sql = sampleSql(info, st);
    }
    preview = emptyPreview();
    saveMsg = ''; listMsg = '';
    view = 'editor';
    render();
  }
  function applyTable(st, sourceId, tbl, params) {
    var old = draft.sourceId && currentTableInfo(st);
    var previous = old && exampleFor(old, st, { metric: draft.exampleMetric });
    var example = exampleFor(tbl, st, params);
    // Preserve custom text and saved metadata when switching datasets.
    ['name', 'desc'].forEach(function (key) {
      if (!draft.id && (!previous || draft[key] === previous[key])) draft[key] = example[key];
    });
    draft.exampleMetric = example.measures[0];
    SH.questionSelection({ source: sourceId, table: tbl.entry });
    if (draft.id) syncOpenHash(draft.id);
    else {
      var selection = { source: sourceId, table: tbl.entry };
      if (params?.basic) selection.basic = 1;
      if (params?.metric && example.measures.includes(params.metric)) selection.metric = params.metric;
      history.replaceState(history.state, '', '#/esthink-bi-question?' + new URLSearchParams(selection));
    }
    draft.sourceId = sourceId;
    draft.table = tbl.table;
    draft.base = tbl.base;
    draft.dims = example.dims;
    draft.measures = example.measures;
    draft.range = B.initialPeriod(B.dataRange(tbl.baseT.rows, tbl.baseT.columns));
    draft.filters = {};
    draft.exclude = [];
    draft.order = null;
    draft.limit = null;
    filterEdit = null;
    draft.sql = sampleSql(tbl, st, example);
    cancelPreviewTimer();
    preview = emptyPreview();
    saveMsg = '';
  }
  function changeDataset(sourceId, entry) {
    var st = studio.get();
    var se = findSourceState(st, sourceId);
    if (!se) return;
    var tbl = entry == null ? pickDefaultTable(se) : se.resolvable.find(function (t) { return t.entry === entry; });
    if (!tbl) return;
    applyTable(st, sourceId, tbl);
    render();
  }
  function buildQuestion(id, opts) {
    opts = opts || {};
    var kind = draft.kind === 'sql' ? 'sql' : 'builder';
    var dims = (draft.dims || []).slice();
    var measures = (draft.measures || []).slice();
    var filters = App.clone(draft.filters || {});
    var sql = draft.sql || '';
    if (kind === 'sql') {
      var parsed = B.parseSelect(sql, draft.table, draft.base);
      if (parsed.ok) { dims = parsed.dims.slice(); measures = parsed.measures.slice(); filters = parsed.filters; }
    }
    var name = opts.name != null ? String(opts.name).trim() : String(draft.name || '').trim();
    return {
      id: id || draft.id || B.uid('q'),
      name: name,
      desc: String(draft.desc || '').trim(),
      kind: kind,
      range: draft.range || B.DEFAULT_RANGE,
      sourceId: draft.sourceId,
      table: draft.table,
      base: draft.base,
      dims: dims,
      measures: measures,
      filters: filters,
      exclude: kind === 'sql' ? [] : (draft.exclude || []).filter(function (id) { return filters[id]; }),
      order: kind === 'sql' ? null : draft.order || null,
      limit: kind === 'sql' ? null : draft.limit || null,
      sql: sql,
      updated: dateLabel(B.BI_TODAY),
      owner: ownerLabel()
    };
  }
  function validateQuestionForSave(st, opts) {
    opts = opts || {};
    var action = opts.action || 'save';
    if (!canCreate()) return { ok: false, message: 'Peran akun aktif tidak memiliki akses membuat atau mengubah Question.' };
    var effectiveName = opts.name != null ? String(opts.name).trim() : String(draft.name || '').trim();
    if (!effectiveName) return { ok: false, message: 'Nama Question wajib diisi.' };
    if (!draft.sourceId || !draft.table || !draft.base) return { ok: false, message: 'Pilih sumber dan tabel terlebih dahulu.' };
    var parsed = null;
    if (draft.kind === 'sql') {
      parsed = B.parseSelect(draft.sql, draft.table, draft.base);
      if (!parsed.ok) return { ok: false, message: 'Query SQL tidak valid: ' + parsed.reason };
    }
    var measureCount = draft.kind === 'sql' ? ((parsed && parsed.measures) ? parsed.measures.length : 0) : (draft.measures || []).length;
    if (measureCount < 1) {
      return {
        ok: false,
        message: draft.kind === 'sql'
          ? 'Query SQL wajib memuat minimal satu metrik (SUM/AVG/COUNT/COUNT DISTINCT/MIN/MAX).'
          : 'Pilih minimal satu metrik sebelum ' + (action === 'model' ? 'menyimpan Model.' : 'menyimpan Question.')
      };
    }
    var stored = draft.id ? savedQuestion(st, draft.id) : null;
    var qId = action === 'copy' ? B.uid('q') : (draft.id || B.uid('q'));
    var q = buildQuestion(qId, { name: effectiveName });
    var reasons = [];
    var available = B.questionMetrics(st, q.base, q);
    if (q.measures.some(id => !available.some(m => m.id === id))) reasons.push('Metrik tidak tersedia untuk tabel atau akun ini. Pilih ulang metrik.');
    if (action !== 'copy' && stored) {
      var models = usedModelsForId(st, stored.id);
      if (models.length && definitionChanged(stored, q)) {
        reasons.push('Question ini dipakai oleh Model: ' + models.map(function (m) { return m.name; }).join(', ') + ', sehingga definisinya tidak dapat diubah. Gunakan "Simpan sebagai Question baru" untuk menyimpan definisi baru.');
      }
    }
    if (q.kind === 'sql' && !canSql()) {
      var isNewOrChanged = action === 'copy' ? true : (!stored || definitionChanged(stored, q));
      if (isNewOrChanged) reasons.push(SQL_DENIED + ' Akun aktif tidak dapat menyimpan definisi SQL baru atau yang diubah.');
    }
    if (reasons.length) return { ok: false, message: reasons.join(' ') };
    return { ok: true, question: q, parsed: parsed };
  }
  function saveQuestion(opts) {
    opts = opts || {};
    var st = studio.get();
    var v = validateQuestionForSave(st, { action: opts.copy ? 'copy' : 'save', name: opts.copy ? opts.copyName : null });
    if (!v.ok) {
      saveMsg = v.message;
      saveMsgTone = 'down';
      return null;
    }
    var q = v.question;
    var id = q.id;
    var saved = updateStudio(function (s) {
      if (opts.copy) return Object.assign({}, s, { questions: (s.questions || []).concat([q]) });
      var exists = (s.questions || []).some(function (x) { return x.id === id; });
      var nextQuestions = exists ? (s.questions || []).map(function (x) { return x.id === id ? q : x; }) : (s.questions || []).concat([q]);
      return Object.assign({}, s, { questions: nextQuestions });
    });
    if (!saved) {
      saveMsg = 'Question tidak tersimpan — penyimpanan penuh atau tidak tersedia.';
      saveMsgTone = 'down';
      return null;
    }
    draft.id = id; draft.name = q.name; draft.updated = q.updated; draft.owner = q.owner;
    syncOpenHash(id);
    if (opts.silent) return q;
    saveMsg = opts.copy ? ('Question "' + q.name + '" disimpan sebagai Question baru.') : ('Question "' + q.name + '" tersimpan.');
    saveMsgTone = 'info';
    ui.toast('success', opts.copy ? ('Question baru "' + q.name + '" dibuat') : ('Question "' + q.name + '" tersimpan'));
    return q;
  }
  function addDashboard() {
    if (!draft.id || !B.can('dashboard.create') || !B.can('model.edit')) return;
    var st = studio.get(), q = savedQuestion(st, draft.id);
    var current = validateQuestionForSave(st);
    if (!current.ok || !q || definitionChanged(q, current.question) || current.question.name !== q.name ||
        JSON.stringify(current.question.order) !== JSON.stringify(q.order || null) || current.question.limit !== (q.limit || null)) {
      ui.toast('error', current.message || 'Simpan perubahan Question terlebih dahulu.');
      return;
    }
    var model = B.questionToModel(q, st);
    if (!model) { ui.toast('error', 'Periksa kembali metrik Question.'); return; }
    var next = { ...st, datasets: st.datasets.concat(model.dataset), measures: st.measures.concat(model.measures) };
    var dash = SH.blankReport(B, next, model.dataset.id);
    dash.name = q.name;
    var result = B.addWidget(dash, B.questionWidget(q, model), dash.dataset);
    if (result.error) { ui.toast('error', result.error); return; }
    if (updateStudio({ ...next, dashboards: st.dashboards.concat(result.dash) })) {
      App.navigate('esthink-bi-dash', { open: result.dash.id });
    }
  }

  function saveQuestionCopy() {
    var st = studio.get();
    var stored = draft.id ? savedQuestion(st, draft.id) : null;
    var currentName = String(draft.name || '').trim();
    var nameChanged = !stored || currentName !== String(stored.name || '').trim();
    var copyName = nameChanged ? currentName : (String(stored.name || '').trim() + ' (salinan)');
    return saveQuestion({ copy: true, copyName: copyName });
  }
  function openModelModal() {
    var st = studio.get();
    var v = validateQuestionForSave(st, { action: 'model' });
    if (!v.ok) {
      saveMsg = v.message;
      saveMsgTone = 'down';
      render();
      return;
    }
    var parsedSql = v.parsed || null;
    var hasLimit = draft.kind === 'sql' ? !!(parsedSql && parsedSql.ok && parsedSql.limit != null) : !!draft.limit;
    var src = B.questionSources(st).find(function (s) { return s.id === draft.sourceId; }) || {};
    var scheduleOnly = B.isScheduleOnlyConnector ? B.isScheduleOnlyConnector(src.connector) : B.isFileLikeConnector(src.connector);
    var effectiveDims = draft.kind === 'sql' && parsedSql && parsedSql.ok ? parsedSql.dims : (draft.dims || []);
    var outletSelected = effectiveDims.indexOf('outlet') >= 0;
    var form = { name: String(draft.name || '').trim(), desc: String(draft.desc || '').trim(), mode: scheduleOnly ? 'Terjadwal' : 'Live', orgData: false };
    var err = '';
    function modalBody() {
      var modeOpts = [['Live', 'Live'], ['Terjadwal', 'Terjadwal']].map(function (pair) {
        var disabled = scheduleOnly && pair[0] === 'Live';
        return h`<option value="${pair[0]}"${form.mode === pair[0] ? ' selected' : ''}${disabled ? ' disabled' : ''}>${pair[1]}</option>`;
      });
      return h`<div>
        ${err ? h`<div role="alert" style="margin-bottom:10px;font-size:12px;color:var(--down)">${err}</div>` : ''}
        ${ui.field({ label: 'Nama Model', required: true, id: 'q-model-name', control: h`<input id="q-model-name" data-q-model-name class="input" value="${form.name}" aria-label="Nama Model">` })}
        ${ui.field({ label: 'Deskripsi', id: 'q-model-desc', control: h`<textarea id="q-model-desc" data-q-model-desc class="textarea" aria-label="Deskripsi Model">${form.desc}</textarea>` })}
        ${ui.field({ label: 'Mode data', id: 'q-model-mode', hint: scheduleOnly ? 'Sumber berkas, Google Sheets, dan REST API hanya mendukung mode Terjadwal.' : 'Live memakai cache ' + (Number(src.cacheSec) || 60) + ' detik.', control: h`<select id="q-model-mode" data-q-model-mode class="select" aria-label="Mode data Model">${modeOpts}</select>` })}
        ${hasLimit ? ui.inlineNotice({ tone: 'info', body: 'Batas baris hanya berlaku untuk Question. Model memuat semua baris.' }) : ''}
        ${!outletSelected ? h`<div data-q-model-no-outlet>
          ${ui.inlineNotice({ tone: 'warn', body: h`<b>Tanpa kolom Outlet.</b> Model dari Question ini tidak memuat dimensi Outlet. Petakan dengan memilih dimensi Outlet di definisi Question, atau tandai Model sebagai <b>Data organisasi</b> sebelum menyimpan.` })}
          <label for="q-model-orgdata" style="display:flex;gap:8px;align-items:flex-start;margin-top:8px;font-size:12.5px;line-height:1.5;color:var(--text-100)"><input type="checkbox" id="q-model-orgdata" class="input" style="width:auto;flex:none;margin-top:2px" data-q-model-orgdata${form.orgData ? h` checked` : ''}><span>Tandai Model ini sebagai <b>Data organisasi</b> — tidak memuat data per outlet.</span></label>
        </div>` : ''}
      </div>`;
    }
    var handle = ui.modal.open({
      title: 'Simpan sebagai Model',
      sub: 'Question: ' + String(draft.name || ''),
      width: 520,
      body: modalBody(),
      footer: h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-model-cancel>Batal</button><button type="button" class="btn-sm" data-q-model-save>${App.icon('Save', 13)} Simpan Model</button>`,
      onClose: function () { if (modelModal === handle) modelModal = null; }
    });
    modelModal = handle;
    function syncModal() { handle.setBody(modalBody()); }
    handle.el.addEventListener('input', function (e) {
      var t = e.target;
      if (t.matches && t.matches('[data-q-model-name]')) form.name = t.value;
      else if (t.matches && t.matches('[data-q-model-desc]')) form.desc = t.value;
    });
    handle.el.addEventListener('change', function (e) {
      var t = e.target;
      if (t.matches && t.matches('[data-q-model-mode]')) {
        form.mode = scheduleOnly && t.value !== 'Terjadwal' ? 'Terjadwal' : t.value;
        syncModal();
      } else if (t.matches && t.matches('[data-q-model-orgdata]')) {
        form.orgData = !!t.checked;
        err = '';
        syncModal();
      }
    });
    handle.el.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-q-model-cancel]')) { handle.close(); return; }
      if (e.target.closest && e.target.closest('[data-q-model-save]')) {
        if (!String(form.name || '').trim()) {
          err = 'Nama Model wajib diisi.';
          syncModal();
          var ni = handle.el.querySelector('[data-q-model-name]');
          if (ni) ni.focus();
          return;
        }
        var stNow = studio.get();
        var vNow = validateQuestionForSave(stNow, { action: 'model' });
        if (!vNow.ok) {
          err = vNow.message;
          syncModal();
          return;
        }
        if (!outletSelected && !form.orgData) {
          err = 'Dimensi Outlet tidak dipilih. Petakan dengan memilih dimensi Outlet di definisi Question, atau centang "Data organisasi" sebelum menyimpan Model.';
          syncModal();
          return;
        }
        var q = vNow.question;
        var model = B.questionToModel(q, stNow, {
          name: String(form.name).trim(),
          desc: String(form.desc || '').trim(),
          mode: scheduleOnly ? 'Terjadwal' : form.mode,
          owner: ownerLabel()
        });
        if (!model || !model.dataset) {
          err = 'Gagal membuat Model dari Question.';
          syncModal();
          return;
        }
        if (!outletSelected && form.orgData) model.dataset.orgData = true;
        var savedModel = updateStudio(function (s) {
          var qExists = (s.questions || []).some(function (x) { return x.id === q.id; });
          var nextQuestions = qExists ? (s.questions || []).map(function (x) { return x.id === q.id ? q : x; }) : (s.questions || []).concat([q]);
          return Object.assign({}, s, {
            questions: nextQuestions,
            datasets: (s.datasets || []).concat([model.dataset]),
            measures: (s.measures || []).concat(model.measures || [])
          });
        });
        if (!savedModel) {
          err = 'Model tidak tersimpan — penyimpanan penuh atau tidak tersedia.';
          syncModal();
          return;
        }
        draft.id = q.id;
        var modelId = model.dataset.id;
        handle.close();
        ui.toast('success', 'Model "' + model.dataset.name + '" dibuat dari Question');
        App.navigate('esthink-bi-model', { open: modelId });
      }
    });
  }
  function tryDelete(id) {
    if (!canCreate()) { render(); return; }
    var st = studio.get();
    var q = (st.questions || []).find(function (x) { return x.id === id; });
    if (!q) return;
    var models = usedBy(st, q);
    if (models.length) {
      listMsg = 'Question "' + q.name + '" tidak bisa dihapus karena dipakai oleh Model: ' + models.map(function (m) { return m.name; }).join(', ') + '.';
      listMsgTone = 'down';
      render();
      return;
    }
    ui.confirm({
      title: 'Hapus Question?',
      danger: true,
      confirmLabel: 'Hapus',
      body: h`<span>Question <b>${q.name}</b> akan dihapus. Tindakan ini tidak dapat dibatalkan.</span>`
    }).then(function (ok) {
      if (!ok || disposed) return;
      var stNow = studio.get();
      var qNow = (stNow.questions || []).find(function (x) { return x.id === id; });
      if (!qNow) return;
      var modelsNow = usedBy(stNow, qNow);
      if (modelsNow.length) {
        listMsg = 'Question "' + qNow.name + '" tidak bisa dihapus karena dipakai oleh Model: ' + modelsNow.map(function (m) { return m.name; }).join(', ') + '.';
        listMsgTone = 'down';
        render();
        return;
      }
      var savedDel = updateStudio(function (s) {
        return Object.assign({}, s, { questions: (s.questions || []).filter(function (x) { return x.id !== id; }) });
      });
      if (!savedDel) {
        listMsg = 'Question "' + qNow.name + '" tidak terhapus — penyimpanan penuh atau tidak tersedia.';
        listMsgTone = 'down';
        render();
        return;
      }
      listMsg = 'Question "' + qNow.name + '" dihapus.';
      listMsgTone = 'info';
      ui.toast('success', 'Question dihapus');
      render();
    });
  }

  // ── events ────────────────────────────────────────────────────────────────
  function onClick(e) {
    var t = e.target;
    if (draft && t.closest && onBuilderClick(t)) return;
    if (t.closest && t.closest('[data-q-new]')) {
      if (view === 'editor') openNew();
      else App.navigate('esthink-bi-question', { new: 1 });
      return;
    }
    var open = t.closest && t.closest('[data-q-open]');
    if (open) { App.navigate('esthink-bi-question', { open: open.getAttribute('data-q-open') }); return; }
    var del = t.closest && t.closest('[data-q-del]');
    if (del) { tryDelete(del.getAttribute('data-q-del')); return; }
    var back = t.closest && t.closest('[data-q-back]');
    if (back) { App.navigate('esthink-bi-question', { list: 1 }); return; }
    var tab = t.closest && t.closest('[data-q-tab]');
    if (tab) {
      var k = tab.getAttribute('data-q-tab') === 'sql' ? 'sql' : 'builder';
      if (k === 'sql' && !canSql()) return;
      if (draft && draft.kind !== k) {
        draft.kind = k;
        if (k === 'sql' && !String(draft.sql || '').trim()) {
          var st = studio.get();
          var info = currentTableInfo(st);
          if (info) draft.sql = sampleSql(info, st);
        }
        markDefinitionChanged();
        render();
      }
      return;
    }
    var runBtn = t.closest && t.closest('[data-q-run]');
    if (runBtn) { if (!runBtn.disabled) runPreview(); return; }
    if (t.closest && t.closest('[data-q-retry]')) { runPreview(); return; }
    if (t.closest && t.closest('[data-q-open-source]')) { App.navigate('esthink-sources'); return; }
    if (t.closest && t.closest('[data-q-save-copy]')) { saveQuestionCopy(); render(); return; }
    if (t.closest('[data-q-dashboard]')) { addDashboard(); return; }
    if (t.closest && t.closest('[data-q-save]')) { saveQuestion(); render(); return; }
    if (t.closest && t.closest('[data-q-to-model]')) { openModelModal(); return; }
    var stepBtn = t.closest && t.closest('[data-bi-step]');
    if (stepBtn) {
      var step = stepBtn.dataset.biStep;
      App.navigate(step, draft && ['esthink-bi-explore', 'esthink-bi-prep'].includes(step) ? B.draftTable(studio.get(), draft) : {});
      return;
    }
  }
  function onChange(e) {
    var t = e.target;
    if (!draft) return;
    if (t.matches('[data-bi-from],[data-bi-to]')) {
      draft.range = SH.changedPeriod(t, draft.range || B.DEFAULT_RANGE);
      markDefinitionChanged();
      render();
      return;
    }
    if (t.matches && t.matches('[data-q-source]')) { changeDataset(t.value); return; }
    if (t.matches && t.matches('[data-q-table]')) { changeDataset(draft.sourceId, t.value); return; }
    if (t.matches && t.matches('[data-q-filter-op]')) {
      toggleInArray(draft.exclude, filterEdit, t.value === 'not');
      if (draft.filters[filterEdit]) markDefinitionChanged();
      rerender('[data-q-filter-op]');
      return;
    }
    if (t.matches && t.matches('[data-q-order],[data-q-order-dir]')) {
      var oid = el.querySelector('[data-q-order]').value;
      draft.order = oid ? { id: oid, desc: el.querySelector('[data-q-order-dir]').value === 'desc' } : null;
      markDefinitionChanged();
      rerender(t.matches('[data-q-order]') ? '[data-q-order]' : '[data-q-order-dir]');
      return;
    }
    if (t.matches && t.matches('[data-q-limit]')) {
      var lim = Math.floor(Number(t.value));
      draft.limit = lim >= 1 ? Math.min(lim, B.MAX_QUESTION_ROWS) : null;
      t.value = draft.limit || '';
      markDefinitionChanged();
      // Tanpa gambar ulang: change di kolom angka juga terpicu saat fokus pindah, dan mengganti halaman di tengah itu memicu galat.
      el.querySelector('[data-q-summary]').textContent = selectionText(studio.get());
      var pre = el.querySelector('[data-q-sql-text]');
      if (pre) pre.textContent = sqlText(studio.get());
      replacePreview();
      return;
    }
    if (t.matches && t.matches('[data-q-filter-val]')) {
      var nf = App.clone(draft.filters || {}), vals = (nf[filterEdit] || []).slice(), val = t.getAttribute('data-q-filter-val');
      toggleInArray(vals, val, t.checked);
      if (vals.length) nf[filterEdit] = vals; else delete nf[filterEdit];
      draft.filters = nf;
      markDefinitionChanged();
      rerender('[data-q-filter-val="' + CSS.escape(val) + '"]');
    }
  }
  /** Render ulang editor lalu kembalikan fokus, supaya pemakai keyboard tidak terlempar ke awal halaman. */
  function rerender(focusSel) {
    var top = (el.querySelector('[data-q-filter-editor] .q-options') || {}).scrollTop;
    render();
    var list = el.querySelector('[data-q-filter-editor] .q-options');
    if (list && top) list.scrollTop = top;
    // Seluruh editor digambar ulang, jadi wilayah status baru diisi belakangan supaya pembaca layar membacakannya.
    var sum = el.querySelector('[data-q-summary]');
    if (sum) { var text = sum.textContent; sum.textContent = ''; setTimeout(function () { if (sum.isConnected) sum.textContent = text; }, 60); }
    var n = el.querySelector(focusSel) || el.querySelector('[data-q-add-menu] summary');
    if (n) n.focus({ preventScroll: true });
  }
  function onKeydown(e) {
    var menu = e.key === 'Escape' && e.target.closest && e.target.closest('[data-q-add-menu][open]');
    if (menu) { menu.open = false; menu.querySelector('summary').focus(); }
  }
  function onBuilderClick(t) {
    if (draft && (t.closest('[data-q-create-metric]') || t.closest('[data-bi-step="esthink-bi-metric"]')) && B.can('metric.create')) {
      var token = B.uid('ctx');
      if (SH.metricContext(token, draft)) {
        SH.questionSelection(B.draftTable(studio.get(), draft) || {});
        history.replaceState(history.state, '', '#/esthink-bi-question?resume=' + encodeURIComponent(token));
        App.navigate('esthink-bi-metric', { question: token });
      } else ui.toast('error', 'Draf Question gagal disimpan di tab ini.');
      return true;
    }
    var add = t.closest('[data-q-add]');
    if (add) {
      var akind = add.getAttribute('data-q-add'), aid = add.getAttribute('data-id');
      if (akind === 'filter') filterEdit = aid; // belum mengubah kueri sampai ada nilai yang dicentang
      else { (akind === 'measure' ? draft.measures : draft.dims).push(aid); markDefinitionChanged(); }
      rerender(akind === 'filter' ? '[data-q-filter-val]' : '[data-q-add-menu="' + akind + '"] summary');
      return true;
    }
    var rm = t.closest('[data-q-rm]');
    if (rm) {
      var kind = rm.getAttribute('data-q-rm'), id = rm.getAttribute('data-id');
      if (kind === 'filter') {
        var nf = App.clone(draft.filters || {});
        delete nf[id];
        draft.filters = nf;
        toggleInArray(draft.exclude, id, false);
        if (filterEdit === id) filterEdit = null;
      } else {
        toggleInArray(kind === 'measure' ? draft.measures : draft.dims, id, false);
        if (draft.order && draft.order.id === id) draft.order = null;
      }
      markDefinitionChanged();
      rerender('[data-q-add-menu="' + kind + '"] summary');
      return true;
    }
    var edit = t.closest('[data-q-filter-edit]');
    if (edit) {
      var dim = edit.getAttribute('data-q-filter-edit');
      filterEdit = filterEdit === dim ? null : dim;
      rerender('[data-q-filter-edit="' + dim + '"]');
      return true;
    }
    if (t.closest('[data-q-filter-done]')) {
      var was = filterEdit;
      filterEdit = null;
      if (!draft.filters[was]) toggleInArray(draft.exclude, was, false);
      rerender('[data-q-filter-edit="' + was + '"]');
      return true;
    }
    if (t.closest('[data-q-sql-view]')) { showSql = !showSql; rerender('[data-q-sql-view]'); return true; }
    var sort = t.closest('[data-q-sort]');
    if (sort) {
      var sid = sort.getAttribute('data-q-sort');
      draft.order = { id: sid, desc: !!draft.order && draft.order.id === sid && !draft.order.desc };
      markDefinitionChanged();
      var left = sort.closest('div').scrollLeft;
      render();
      runPreview('[data-q-sort="' + sid + '"]', left);
      return true;
    }
    return false;
  }
  function onInput(e) {
    var t = e.target;
    if (!draft) return;
    if (t.matches && t.matches('[data-q-name]')) { draft.name = t.value; return; }
    if (t.matches && t.matches('[data-q-desc]')) { draft.desc = t.value; return; }
    if (t.matches && t.matches('[data-q-sql]')) {
      draft.sql = t.value;
      markDefinitionChanged();
      replacePreview();
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  el.addEventListener('keydown', onKeydown);
  var openId = ctx.params && ctx.params.open ? ctx.params.open : null;
  var resumed = SH.resumeQuestion(studio.get(), ctx.params?.resume, ctx.params);
  if (resumed && canCreate()) {
    draft = resumed;
    var dims = availableDims(draft.base, B.BI_TABLES[draft.base]).map(d => d.id);
    draft.dims = draft.dims.filter(id => dims.includes(id));
    draft.filters = Object.fromEntries(Object.entries(draft.filters || {}).filter(([id]) => dims.includes(id)));
    draft.exclude = (draft.exclude || []).filter(id => draft.filters[id]);
    if (draft.order && !draft.dims.includes(draft.order.id) && !draft.measures.includes(draft.order.id)) draft.order = null;
    view = 'editor';
    var metric = ctx.params.metric;
    if (metric && B.questionMetrics(studio.get(), draft.base, draft).some(m => m.id === metric)) {
      if (!draft.measures.includes(metric)) draft.measures.push(metric);
    } else if (metric) history.replaceState(history.state, '', '#/esthink-bi-question?resume=' + encodeURIComponent(ctx.params.resume));
    render();
    if (draft.measures.length) runPreview();
  } else if (openId && !ctx.params?.source) {
    var st0 = studio.get();
    if ((st0.questions || []).some(function (q) { return q.id === openId; })) openQuestion(openId);
    else render();
  } else if (ctx.params?.list) render();
  else if (ctx.params?.new || ctx.params?.source || SH.questionSelection().source || !(studio.get().questions || []).length) openNew(ctx.params);
  else render();

  return function () {
    disposed = true;
    cancelPreviewTimer();
    if (modelModal) { try { modelModal.close(); } catch (e) { /* ignore */ } modelModal = null; }
    studio.dispose();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('input', onInput);
    el.removeEventListener('keydown', onKeydown);
  };
});
