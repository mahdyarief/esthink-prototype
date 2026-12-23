// esthink-bi-question.js — ESTHINK Analytics Studio "Question" (navId esthink-bi-question).
// Query builder + SQL read-only preview, saved as Model from a Question.
App.page('esthink-bi-question', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio;
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };
  var clone = SH.clone;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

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

  function emptyPreview() {
    return { state: 'idle', rows: [], notes: [], truncated: false, error: null, dims: [], measures: [], total: 0, freshnessText: '', outdated: false, sourceSim: 'ok' };
  }
  function dateLabel(d) {
    var parts = String(d || B.BI_TODAY || '2026-11-25').split('-');
    return (+parts[2]) + ' ' + (MONTHS[+parts[1] - 1] || parts[1]) + ' ' + parts[0];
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
  function updateStudio(fn) {
    suppress = true;
    var ok = false;
    try { ok = studio.update(fn) !== false; } finally { suppress = false; }
    return ok;
  }
  function navigateTo(navId, params) { if (ctx.navigate) ctx.navigate(navId, params); else App.navigate(navId, params); }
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
  function tableInfo(entry) {
    var raw = String(entry == null ? '' : entry);
    var base = B.resolveTable ? B.resolveTable(raw) : (B.BI_TABLES && B.BI_TABLES[raw] ? raw : null);
    var baseT = base && B.BI_TABLES ? B.BI_TABLES[base] : null;
    if (!baseT) return { entry: raw, resolvable: false, base: null, table: raw, label: raw, baseT: null };
    var rawIsKey = B.BI_TABLES && Object.prototype.hasOwnProperty.call(B.BI_TABLES, raw) && B.BI_TABLES[raw] === baseT;
    var tableName = rawIsKey ? baseT.name : raw;
    return { entry: raw, resolvable: true, base: base, table: tableName, label: baseT.label || raw, baseT: baseT };
  }
  function sourceEntries(st) {
    return ((st && st.sources) || []).map(function (src) {
      var tables = (src.tables || []).map(tableInfo);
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
    return matchTableInSource(se, draft.table, draft.base) || se.tables.find(function (t) { return t.resolvable && t.base === draft.base; }) || null;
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
  function baseMeasuresOf(st, baseId) {
    var out = [], seen = {};
    ((st && st.measures) || []).concat(B.BI_MEASURES_SEED || []).forEach(function (m) {
      if (!m || m.table !== baseId) return;
      if (String(m.id || '').indexOf('__') >= 0) return;
      if (seen[m.id]) return;
      seen[m.id] = true;
      out.push(m);
    });
    return out;
  }
  function measureInfo(st, id) {
    var m = ((st && st.measures) || []).find(function (x) { return x && x.id === id; }) || (B.BI_MEASURES_SEED || []).find(function (x) { return x && x.id === id; });
    return m || { id: id, label: id, fmt: 'int' };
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
  function optNormKey(v) {
    return String(v == null ? '' : v).trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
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
          var key = optNormKey(v);
          return key && allowedKeys.indexOf(key) >= 0;
        });
      }
    } catch (e) { /* pertahankan daftar tabel tanpa penyaring */ }
    if (B.dimSort) out.sort(B.dimSort(dimId));
    return out;
  }
  function sampleSql(tableObj, st) {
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
    var dimCandidates = availableDims(tableObj.base, tableObj.baseT).map(function (d) {
      return { id: d.id, col: colForDim(d.id) };
    }).filter(function (x) { return x.col; });
    var preferred = ['outlet', 'tanggal', 'bulan'];
    dimCandidates.sort(function (a, b) {
      var ia = preferred.indexOf(a.id); if (ia < 0) ia = 99;
      var ib = preferred.indexOf(b.id); if (ib < 0) ib = 99;
      return ia - ib;
    });
    var pickedDims = dimCandidates.slice(0, 2);
    var measures = baseMeasuresOf(st, tableObj.base).filter(function (m) { return m.col && has(m.col); });
    var measure = measures.find(function (m) { return m.id === 'pendapatan'; }) || measures.find(function (m) { return m.id === 'staf_hadir'; }) || measures[0] || null;
    var selectParts = pickedDims.map(function (d) { return d.col; });
    if (measure) selectParts.push(String(measure.agg || 'sum').toUpperCase() + '(' + measure.col + ')');
    if (!selectParts.length) {
      if (!cols.length) return '';
      selectParts.push(cols[0]);
    }
    var sqlTable = /^[A-Za-z_][A-Za-z0-9_.$]*$/.test(String(tableObj.table)) ? tableObj.table : '"' + String(tableObj.table).replace(/"/g, '""') + '"';
    var sql = 'SELECT ' + selectParts.join(', ') + ' FROM ' + sqlTable;
    if (pickedDims.length) sql += ' GROUP BY ' + pickedDims.map(function (d) { return d.col; }).join(', ');
    sql += ' LIMIT 100';
    return sql;
  }

  // ── messages ──────────────────────────────────────────────────────────────
  function messageHtml(msg, tone) {
    if (!msg) return '';
    if (tone === 'down') {
      return h`<div role="alert" style="display:flex;align-items:flex-start;gap:8px;padding:9px 12px;margin-bottom:12px;border:1px solid rgba(220,38,38,.3);background:var(--down-dim,rgba(220,38,38,.1));border-radius:var(--radius);font-size:12.5px;color:var(--text-100)">${icon('AlertTriangle', 14, { style: 'color:var(--down);flex-shrink:0;margin-top:1px' })}<div>${msg}</div></div>`;
    }
    return h`<div role="status" style="display:flex;align-items:flex-start;gap:8px;padding:9px 12px;margin-bottom:12px;border:1px solid rgba(20,184,166,.3);background:var(--up-dim,rgba(20,184,166,.1));border-radius:var(--radius);font-size:12.5px;color:var(--text-100)">${icon('CheckCircle2', 14, { style: 'color:var(--up);flex-shrink:0;margin-top:1px' })}<div>${msg}</div></div>`;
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
      parts.push(h`<div role="status" data-q-preview-outdated style="font-size:11.5px;padding:6px 9px;margin-bottom:8px;border-radius:var(--radius);background:var(--warn-dim,rgba(245,158,11,.14));color:var(--warn);font-weight:600">Pratinjau belum diperbarui</div>`);
    }
    if (s === 'idle') {
      parts.push(h`<div role="status" style="font-size:12.5px;color:var(--text-300)">Belum dijalankan. Susun definisi lalu tekan Jalankan pratinjau.</div>`);
    } else if (s === 'loading') {
      parts.push(h`<div role="status" style="font-size:12.5px;color:var(--text-200);display:flex;align-items:center;gap:8px">${icon('Loader2', 14, { style: 'animation:spin 1s linear infinite' })} Menjalankan pratinjau…</div>`);
    } else if (s === 'error' || s === 'tunnel' || s === 'timeout') {
      var src = (st.sources || []).find(function (x) { return x.id === (draft && draft.sourceId); }) || null;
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
      parts.push(h`<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-retry>${icon('RefreshCw', 12)} Coba lagi</button><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-open-source>${icon('Database', 12)} Buka Sumber Data</button></div>`);
    } else {
      if (s === 'stale') {
        parts.push(h`<div role="alert" style="font-size:12px;color:var(--warn);margin-bottom:8px">${preview.freshnessText || 'Data lama.'}</div>`);
      }
      if (!preview.rows.length) {
        parts.push(h`<div role="status" style="font-size:12.5px;color:var(--text-300)">Tidak ada baris untuk definisi ini.</div>`);
      } else {
        var shown = preview.rows.slice(0, 50);
        var head = dims.map(function (id) {
          var d = (B.BI_DIMS || []).find(function (x) { return x.id === id; });
          return h`<th>${d ? d.label : id}</th>`;
        }).concat(measures.map(function (id) {
          return h`<th style="text-align:right">${measureInfo(st, id).label}</th>`;
        }));
        var bodyRows = shown.map(function (row) {
          return h`<tr>${dims.map(function (id) {
            return h`<td>${B.dimLabel(id, row[id])}</td>`;
          }).concat(measures.map(function (id) {
            var m = measureInfo(st, id);
            return h`<td style="text-align:right;font-family:var(--font-mono);font-size:12px">${B.fmtValue(row[id], m.fmt)}</td>`;
          }))}</tr>`;
        });
        parts.push(h`<div style="overflow-x:auto"><table class="table dtable"><thead><tr>${head}</tr></thead><tbody>${bodyRows}</tbody></table></div>`);
        var summary = preview.total + ' baris';
        if (preview.truncated) summary += ' · dipotong pada batas ' + (B.MAX_QUESTION_ROWS || 10000).toLocaleString('id-ID') + ' baris';
        if (preview.freshnessText && s !== 'stale') summary += ' · ' + preview.freshnessText;
        parts.push(h`<div role="status" style="font-size:11.5px;color:var(--text-300);margin-top:7px">${summary}</div>`);
      }
      if (preview.notes && preview.notes.length) {
        parts.push(h`<div style="font-size:11px;color:var(--warn);margin-top:5px">${preview.notes.join('; ')}</div>`);
      }
    }
    return h`<section data-q-preview data-state="${s}"${preview.outdated ? h` data-outdated="true"` : ''} aria-live="polite" style="margin-top:14px;padding:12px 14px;background:var(--bg-elevated);border:1px solid var(--border-dim);border-radius:var(--radius)"><div style="font-weight:700;font-size:12.5px;margin-bottom:8px">Pratinjau</div>${parts}</section>`;
  }
  function draftSnapshot() {
    return {
      id: draft.id, name: draft.name, desc: draft.desc, kind: draft.kind,
      sourceId: draft.sourceId, table: draft.table, base: draft.base,
      dims: (draft.dims || []).slice(), measures: (draft.measures || []).slice(),
      filters: clone(draft.filters || {}), sql: draft.sql || ''
    };
  }
  function runPreview() {
    if (!draft || !draft.base || !draft.table) {
      preview = Object.assign(emptyPreview(), { state: 'error', error: 'Pilih sumber dan tabel terlebih dahulu.' });
      replacePreview();
      return;
    }
    if (draft.kind === 'sql' && !canSql()) {
      preview = Object.assign(emptyPreview(), { state: 'error', error: 'SQL hanya tersedia untuk peran Data Analyst dengan akses seluruh outlet.' });
      replacePreview();
      return;
    }
    if (draft.kind !== 'sql' && (!draft.measures || !draft.measures.length)) {
      preview = Object.assign(emptyPreview(), { state: 'error', error: 'Pilih minimal satu ukuran sebelum menjalankan pratinjau.' });
      replacePreview();
      return;
    }
    var st = studio.get();
    var src = (st.sources || []).find(function (s) { return s.id === draft.sourceId; }) || null;
    var sim = (src && src.sim) || 'ok';
    cancelPreviewTimer();
    var seq = previewSeq;
    preview = Object.assign(emptyPreview(), { state: 'loading' });
    replacePreview();
    previewTimer = setTimeout(function () {
      previewTimer = null;
      if (disposed || seq !== previewSeq) return;
      var parsedFields = null;
      if (draft.kind === 'sql') {
        parsedFields = B.parseSelect(draft.sql, draft.table);
        if (!parsedFields.ok) {
          preview = Object.assign(emptyPreview(), { state: 'error', error: 'Query SQL tidak valid: ' + parsedFields.reason, sourceSim: sim });
          replacePreview();
          return;
        }
        if (!parsedFields.measures || !parsedFields.measures.length) {
          preview = Object.assign(emptyPreview(), { state: 'error', error: 'Query SQL wajib memuat minimal satu ukuran (SUM/AVG/COUNT/MIN/MAX).', sourceSim: sim });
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
      var res = B.runQuestion(draftSnapshot(), st, { from: '2026-11-01', to: B.BI_TODAY });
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
        state: stateName2, rows: rows, notes: res.notes || [], truncated: !!res.truncated, error: null,
        dims: dims, measures: measures, total: rows.length, freshnessText: freshnessText,
        outdated: false, sourceSim: sim
      };
      replacePreview();
    }, 600);
  }

  // ── list view ─────────────────────────────────────────────────────────────
  function usedBy(st, q) {
    return (st.datasets || []).filter(function (d) { return d && d.origin === 'question' && d.questionId === q.id; });
  }
  function renderList(st) {
    var questions = st.questions || [];
    var sourceName = function (id) {
      var s = (st.sources || []).find(function (x) { return x.id === id; });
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
        <td data-label="Aksi" style="white-space:nowrap"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-open="${q.id}">${icon('Pencil', 12)} Buka</button> <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-q-del="${q.id}" title="${blockedTitle}" style="color:${models.length ? 'var(--text-300)' : 'var(--down)'}">${icon('Trash2', 12)} Hapus</button></td>
      </tr>`;
    });
    var body = h`<div>
      <style>@media (max-width:600px){.bi-q-list-scroll{overflow-x:visible!important}.bi-q-table,.bi-q-table tbody,.bi-q-table tr,.bi-q-table td{display:block;width:100%}.bi-q-table thead{display:none}.bi-q-table tr{padding:10px 12px;border-bottom:1px solid var(--border-dim)}.bi-q-table td{border:none;padding:4px 0;white-space:normal!important;overflow-wrap:anywhere}.bi-q-table td::before{content:attr(data-label);display:block;font-size:10.5px;font-weight:600;color:var(--text-300);margin-bottom:2px}.bi-q-table td[data-label="Aksi"]{display:flex;gap:8px;flex-wrap:wrap;padding-top:8px}.bi-q-table td[data-label="Aksi"]::before{display:none}}</style>
      ${SH.stepBar(2)}
      ${messageHtml(listMsg, listMsgTone)}
      ${questions.length
        ? ui.sectionCard({ title: 'Daftar Question', sub: questions.length + ' Question tersimpan', pad: false, body: h`<div class="bi-q-list-scroll" style="overflow-x:auto"><table class="table dtable bi-q-table"><thead><tr><th>Nama</th><th>Sumber · tabel</th><th>Jenis</th><th>Dipakai Model</th><th>Diperbarui</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table></div>` })
        : ui.emptyState({ icon: 'FileSearch', title: 'Belum ada Question', hint: 'Buat pertanyaan dari sumber data dengan query builder atau SQL, lalu simpan sebagai Model.', action: h`<button type="button" class="btn-sm" data-q-new>${icon('Plus', 13)} Question baru</button>` })}
    </div>`;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Question',
      domain: 'Analytics Studio · Langkah 2',
      subtitle: 'Susun pertanyaan dari sumber data memakai query builder atau SQL read-only, lalu simpan sebagai Model.',
      actions: h`<button type="button" class="btn-sm" data-q-new>${icon('Plus', 13)} Question baru</button>`,
      body: body
    }));
  }

  // ── editor view ───────────────────────────────────────────────────────────
  function tabsHtml() {
    var pairs = canSql() ? [['builder', 'Query builder'], ['sql', 'SQL']] : (draft && draft.kind === 'sql' ? [['sql', 'SQL']] : [['builder', 'Query builder']]);
    return h`<div role="tablist" aria-label="Mode definisi" style="display:flex;gap:2px;border-bottom:1px solid var(--border-dim);margin-bottom:12px">
      ${pairs.map(function (pair) {
        var on = draft.kind === pair[0];
        return h`<button type="button" role="tab" aria-selected="${on ? 'true' : 'false'}" data-state="${on ? 'active' : 'inactive'}" data-q-tab="${pair[0]}" style="padding:8px 14px;background:transparent;border:none;border-bottom:${on ? '2px solid var(--cyan)' : '2px solid transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-weight:${on ? 600 : 500};margin-bottom:-1px">${pair[1]}</button>`;
      })}
    </div>`;
  }
  function builderHtml(st, baseId, baseT) {
    var dims = availableDims(baseId, baseT);
    var measures = baseMeasuresOf(st, baseId);
    var dimChecks = dims.map(function (d) {
      var on = (draft.dims || []).indexOf(d.id) >= 0;
      return h`<label for="q-dim-${d.id}" style="display:flex;gap:8px;align-items:center;padding:4px 2px;font-size:12.5px"><input type="checkbox" id="q-dim-${d.id}" class="input" style="width:auto;flex:none" data-q-dim="${d.id}"${on ? h` checked` : ''}> <span>${d.label}</span></label>`;
    });
    var measureChecks = measures.map(function (m) {
      var on = (draft.measures || []).indexOf(m.id) >= 0;
      return h`<label for="q-measure-${m.id}" style="display:flex;gap:8px;align-items:center;padding:4px 2px;font-size:12.5px"><input type="checkbox" id="q-measure-${m.id}" class="input" style="width:auto;flex:none" data-q-measure="${m.id}"${on ? h` checked` : ''}> <span>${m.label} <span style="color:var(--text-300);font-size:10.5px">(${String(m.agg || 'sum').toUpperCase()} · ${m.col})</span></span></label>`;
    });
    var filterControls = dims.map(function (d) {
      var vals = dimValuesForTable(baseT, d.id);
      if (!vals.length) return '';
      var cur = (draft.filters && draft.filters[d.id]) || [];
      var curStr = cur.map(function (v) { return String(v); });
      return h`<div><label for="q-filter-${d.id}" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:4px">Filter ${d.label}</label><select id="q-filter-${d.id}" multiple size="3" data-q-filter="${d.id}" class="select" style="width:100%;min-height:72px">${vals.map(function (v) { var sv = String(v); return h`<option value="${sv}"${curStr.indexOf(sv) >= 0 ? h` selected` : ''}>${B.dimLabel(d.id, v)}</option>`; })}</select></div>`;
    }).filter(Boolean);
    return h`<div data-q-panel="builder">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">
        <div><div style="font-weight:700;font-size:12px;margin-bottom:6px">Kelompokkan menurut dimensi</div>${dimChecks.length ? dimChecks : h`<div style="font-size:12px;color:var(--text-300)">Tabel ini tidak memiliki dimensi.</div>`}</div>
        <div><div style="font-weight:700;font-size:12px;margin-bottom:6px">Ukuran</div>${measureChecks.length ? measureChecks : h`<div style="font-size:12px;color:var(--text-300)">Tabel ini tidak memiliki ukuran.</div>`}</div>
      </div>
      <div style="margin-top:14px">
        <div style="font-weight:700;font-size:12px;margin-bottom:6px">Filter (satu atau beberapa dimensi)</div>
        ${filterControls.length ? h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;max-height:260px;overflow:auto;padding-right:2px">${filterControls}</div>` : h`<div style="font-size:12px;color:var(--text-300)">Tidak ada nilai filter untuk tabel ini.</div>`}
      </div>
      <div style="margin-top:14px"><button type="button" class="btn-sm" data-q-run>${icon('Play', 13)} Jalankan pratinjau</button></div>
    </div>`;
  }
  function sqlHtml() {
    var blocked = !canSql();
    return h`<div data-q-panel="sql">
      ${blocked ? h`<div role="alert" data-q-sql-denied style="display:flex;align-items:flex-start;gap:8px;padding:9px 12px;margin-bottom:12px;border:1px solid rgba(220,38,38,.3);background:var(--down-dim,rgba(220,38,38,.1));border-radius:var(--radius);font-size:12.5px;color:var(--text-100)">${icon('Lock', 14, { style: 'color:var(--down);flex-shrink:0;margin-top:1px' })}<div>SQL editor hanya tersedia untuk peran Data Analyst dengan akses seluruh outlet. Akun aktif tidak dapat menjalankan atau menyimpan definisi SQL.</div></div>` : ''}
      ${ui.field({ label: 'Query SQL', id: 'q-sql', hint: 'Satu pernyataan SELECT read-only. Kata tulis di dalam string literal tidak ditolak.', span: 1, control: h`<textarea id="q-sql" data-q-sql rows="7" aria-label="Query SQL"${blocked ? h` readonly aria-readonly="true"` : ''} class="textarea" style="width:100%;font-family:var(--font-mono);font-size:12px;line-height:1.55">${draft.sql || ''}</textarea>` })}
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px">
        <button type="button" class="btn-sm" data-q-run${blocked ? h` disabled` : ''}>${icon('Play', 13)} Jalankan pratinjau</button>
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
    return h`<div role="status" data-q-used-notice style="display:flex;align-items:flex-start;gap:8px;padding:9px 12px;margin-bottom:12px;border:1px solid var(--border-base);background:var(--bg-overlay);border-radius:var(--radius);font-size:12px;color:var(--text-200);line-height:1.55">${icon('Info', 14, { style: 'color:var(--cyan);flex-shrink:0;margin-top:1px' })}<div>Question ini dipakai oleh Model: <b>${names}</b>. Nama dan deskripsi masih dapat diubah, tetapi definisi (sumber, tabel, jenis, dimensi, ukuran, filter, SQL) tidak dapat diubah selama dipakai Model. Gunakan <b>Simpan sebagai Question baru</b> untuk menyimpan definisi baru sebagai salinan.</div></div>`;
  }
  function renderEditor(st) {
    var sources = sourceEntries(st);
    var se = findSourceState(st, draft.sourceId);
    if (!se) {
      var def = pickDefaultSource(st);
      if (def) {
        draft.sourceId = def.src.id; draft.table = def.table.table; draft.base = def.table.base;
        draft.dims = []; draft.measures = []; draft.filters = {};
        draft.sql = sampleSql(def.table, st);
      }
      se = findSourceState(st, draft.sourceId);
    }
    var tableObj = currentTableInfo(st);
    if (!tableObj && se && se.resolvable.length) {
      var dt = pickDefaultTable(se);
      if (dt) {
        draft.table = dt.table; draft.base = dt.base;
        draft.dims = []; draft.measures = []; draft.filters = {};
        draft.sql = sampleSql(dt, st);
        tableObj = dt;
      }
    }
    var baseId = draft.base;
    var baseT = baseId && B.BI_TABLES ? B.BI_TABLES[baseId] : null;
    var sourceOpts = sources.map(function (x) {
      return h`<option value="${x.src.id}"${draft.sourceId === x.src.id ? h` selected` : ''}>${x.src.name}</option>`;
    });
    var tableOpts = se ? se.tables.map(function (t) {
      if (!t.resolvable) return h`<option value="${t.entry}" disabled>${t.entry} — belum ada data contoh</option>`;
      var isSel = baseId === t.base && (draft.table === t.table || draft.table === t.entry);
      return h`<option value="${t.entry}"${isSel ? h` selected` : ''}>${t.label} · ${t.table}</option>`;
    }) : [];
    var actions = h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-back>${icon('ArrowLeft', 13)} Daftar</button>${draft.id ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-save-copy>${icon('Copy', 13)} Simpan sebagai Question baru</button>` : ''}<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-save>${icon('Save', 13)} Simpan Question</button><button type="button" class="btn-sm" data-q-to-model>${icon('Layers', 13)} Simpan sebagai Model</button>`;
    var tableHint = baseT ? (baseT.label + ' · ' + baseT.name + ' · ' + (baseT.rows || []).length.toLocaleString('id-ID') + ' baris') : '';
    var body = h`<div>
      ${SH.stepBar(2)}
      ${messageHtml(saveMsg, saveMsgTone)}
      ${usedModelNotice(st)}
      ${ui.sectionCard({
        title: draft.id ? 'Ubah Question' : 'Question baru',
        body: h`<div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:0 12px">
            ${ui.field({ label: 'Nama', required: true, id: 'q-name', span: 1, control: h`<input id="q-name" data-q-name class="input" value="${draft.name || ''}" placeholder="mis. Penjualan harian per outlet" aria-label="Nama Question">` })}
            ${ui.field({ label: 'Deskripsi', id: 'q-desc', span: 1, control: h`<input id="q-desc" data-q-desc class="input" value="${draft.desc || ''}" placeholder="Opsional" aria-label="Deskripsi Question">` })}
            ${ui.field({ label: 'Sumber data', id: 'q-source', span: 1, hint: sources.length ? '' : 'Belum ada sumber dengan tabel yang memiliki contoh data.', control: h`<select id="q-source" data-q-source class="select" aria-label="Sumber data"${sources.length ? '' : h` disabled`}>${sourceOpts.length ? sourceOpts : h`<option value="">Tidak ada sumber</option>`}</select>` })}
            ${ui.field({ label: 'Tabel', id: 'q-table', span: 1, hint: tableHint, control: h`<select id="q-table" data-q-table class="select" aria-label="Tabel"${se ? '' : ' disabled'}>${tableOpts.length ? tableOpts : h`<option value="">Tidak ada tabel</option>`}</select>` })}
          </div>
        </div>`
      })}
      ${ui.sectionCard({
        title: 'Definisi query',
        style: 'margin-top:14px',
        body: h`<div>${tabsHtml()}${draft.kind === 'sql' ? sqlHtml() : builderHtml(st, baseId, baseT || { columns: [], rows: [] })}</div>`
      })}
      ${previewHtml()}
    </div>`;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Question',
      domain: 'Analytics Studio · Langkah 2',
      subtitle: 'Susun definisi Question, jalankan pratinjau, lalu simpan sebagai Question atau Model.',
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
  function openNew() {
    if (!canCreate()) { render(); return; }
    cancelPreviewTimer();
    var st = studio.get();
    var def = pickDefaultSource(st);
    draft = { id: null, name: '', desc: '', kind: 'builder', sourceId: '', table: '', base: '', dims: [], measures: [], filters: {}, sql: '', updated: '', owner: '' };
    if (def) {
      draft.sourceId = def.src.id; draft.table = def.table.table; draft.base = def.table.base;
      draft.sql = sampleSql(def.table, st);
    }
    preview = emptyPreview();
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
    var d = clone(q);
    d.dims = Array.isArray(d.dims) ? d.dims.slice() : [];
    d.measures = Array.isArray(d.measures) ? d.measures.slice() : [];
    d.filters = d.filters && typeof d.filters === 'object' ? clone(d.filters) : {};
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
    if (d.kind === 'sql' && !String(d.sql || '').trim()) {
      var info = currentTableInfoFor(st, d);
      if (info) d.sql = sampleSql(info, st);
    }
    draft = d;
    preview = emptyPreview();
    saveMsg = ''; listMsg = '';
    view = 'editor';
    render();
  }
  function currentTableInfoFor(st, d) {
    var se = findSourceState(st, d.sourceId);
    if (!se) return null;
    return matchTableInSource(se, d.table, d.base) || se.tables.find(function (t) { return t.resolvable && t.base === d.base; }) || null;
  }
  function changeSource(sourceId) {
    var st = studio.get();
    var se = findSourceState(st, sourceId);
    if (!se) return;
    var tbl = pickDefaultTable(se);
    draft.sourceId = sourceId;
    if (tbl) {
      draft.table = tbl.table; draft.base = tbl.base;
      draft.sql = sampleSql(tbl, st);
    } else {
      draft.table = ''; draft.base = ''; draft.sql = '';
    }
    draft.dims = []; draft.measures = []; draft.filters = {};
    markDefinitionChanged();
    render();
  }
  function changeTable(entry) {
    var st = studio.get();
    var se = findSourceState(st, draft.sourceId);
    if (!se) return;
    var tbl = se.tables.find(function (t) { return t.entry === entry && t.resolvable; });
    if (!tbl) return;
    draft.table = tbl.table; draft.base = tbl.base;
    draft.dims = []; draft.measures = []; draft.filters = {};
    draft.sql = sampleSql(tbl, st);
    markDefinitionChanged();
    render();
  }
  function buildQuestion(id, opts) {
    opts = opts || {};
    var kind = draft.kind === 'sql' ? 'sql' : 'builder';
    var dims = (draft.dims || []).slice();
    var measures = (draft.measures || []).slice();
    var filters = clone(draft.filters || {});
    var sql = draft.sql || '';
    if (kind === 'sql') {
      var parsed = B.parseSelect(sql, draft.table);
      if (parsed.ok) { dims = parsed.dims.slice(); measures = parsed.measures.slice(); filters = parsed.filters; }
    }
    var name = opts.name != null ? String(opts.name).trim() : String(draft.name || '').trim();
    return {
      id: id || draft.id || B.uid('q'),
      name: name,
      desc: String(draft.desc || '').trim(),
      kind: kind,
      sourceId: draft.sourceId,
      table: draft.table,
      base: draft.base,
      dims: dims,
      measures: measures,
      filters: filters,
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
      parsed = B.parseSelect(draft.sql, draft.table);
      if (!parsed.ok) return { ok: false, message: 'Query SQL tidak valid: ' + parsed.reason };
    }
    var measureCount = draft.kind === 'sql' ? ((parsed && parsed.measures) ? parsed.measures.length : 0) : (draft.measures || []).length;
    if (measureCount < 1) {
      return {
        ok: false,
        message: draft.kind === 'sql'
          ? 'Query SQL wajib memuat minimal satu ukuran (SUM/AVG/COUNT/MIN/MAX).'
          : 'Pilih minimal satu ukuran sebelum ' + (action === 'model' ? 'menyimpan Model.' : 'menyimpan Question.')
      };
    }
    var stored = draft.id ? savedQuestion(st, draft.id) : null;
    var qId = action === 'copy' ? B.uid('q') : (draft.id || B.uid('q'));
    var q = buildQuestion(qId, { name: effectiveName });
    var reasons = [];
    if (action !== 'copy' && stored) {
      var models = usedModelsForId(st, stored.id);
      if (models.length && definitionChanged(stored, q)) {
        reasons.push('Question ini dipakai oleh Model: ' + models.map(function (m) { return m.name; }).join(', ') + ', sehingga definisinya tidak dapat diubah. Gunakan "Simpan sebagai Question baru" untuk menyimpan definisi baru.');
      }
    }
    if (q.kind === 'sql' && !canSql()) {
      var isNewOrChanged = action === 'copy' ? true : (!stored || definitionChanged(stored, q));
      if (isNewOrChanged) reasons.push('SQL editor hanya tersedia untuk peran Data Analyst dengan akses seluruh outlet. Akun aktif tidak dapat menyimpan definisi SQL baru atau yang diubah.');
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
    var hasLimit = !!(draft.kind === 'sql' && parsedSql && parsedSql.ok && parsedSql.limit != null);
    var src = (st.sources || []).find(function (s) { return s.id === draft.sourceId; }) || {};
    var isFile = String(src.connector || '').toLowerCase() === 'file';
    var effectiveDims = draft.kind === 'sql' && parsedSql && parsedSql.ok ? parsedSql.dims : (draft.dims || []);
    var outletSelected = effectiveDims.indexOf('outlet') >= 0;
    var form = { name: String(draft.name || '').trim(), desc: String(draft.desc || '').trim(), mode: isFile ? 'Terjadwal' : 'Live', orgData: false };
    var err = '';
    function modalBody() {
      var modeOpts = [['Live', 'Live'], ['Terjadwal', 'Terjadwal']].map(function (pair) {
        var disabled = isFile && pair[0] === 'Live';
        return h`<option value="${pair[0]}"${form.mode === pair[0] ? h` selected` : ''}${disabled ? h` disabled` : ''}>${pair[1]}</option>`;
      });
      return h`<div>
        ${err ? h`<div role="alert" style="margin-bottom:10px;font-size:12px;color:var(--down)">${err}</div>` : ''}
        ${ui.field({ label: 'Nama Model', required: true, id: 'q-model-name', control: h`<input id="q-model-name" data-q-model-name class="input" value="${form.name}" aria-label="Nama Model">` })}
        ${ui.field({ label: 'Deskripsi', id: 'q-model-desc', control: h`<textarea id="q-model-desc" data-q-model-desc class="textarea" aria-label="Deskripsi Model">${form.desc}</textarea>` })}
        ${ui.field({ label: 'Mode data', id: 'q-model-mode', hint: isFile ? 'Sumber berkas hanya mendukung mode Terjadwal.' : 'Live memakai cache ' + (Number(src.cacheSec) || 60) + ' detik.', control: h`<select id="q-model-mode" data-q-model-mode class="select" aria-label="Mode data Model">${modeOpts}</select>` })}
        ${hasLimit ? ui.inlineNotice({ tone: 'info', body: 'LIMIT hanya berlaku untuk pratinjau Question.' }) : ''}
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
      footer: h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-q-model-cancel>Batal</button><button type="button" class="btn-sm" data-q-model-save>${icon('Save', 13)} Simpan Model</button>`,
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
        form.mode = isFile && t.value !== 'Terjadwal' ? 'Terjadwal' : t.value;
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
          mode: isFile ? 'Terjadwal' : form.mode,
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
        if (ctx.navigate) ctx.navigate('esthink-bi-model', { open: modelId });
        else App.navigate('esthink-bi-model', { open: modelId });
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
    if (t.closest && t.closest('[data-q-new]')) { navigateTo('esthink-bi-question', { new: 1 }); return; }
    var open = t.closest && t.closest('[data-q-open]');
    if (open) { navigateTo('esthink-bi-question', { open: open.getAttribute('data-q-open') }); return; }
    var del = t.closest && t.closest('[data-q-del]');
    if (del) { tryDelete(del.getAttribute('data-q-del')); return; }
    var back = t.closest && t.closest('[data-q-back]');
    if (back) { navigateTo('esthink-bi-question'); return; }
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
    if (t.closest && t.closest('[data-q-open-source]')) { navigateTo('esthink-admin', { _tab: 'sources' }); return; }
    if (t.closest && t.closest('[data-q-save-copy]')) { saveQuestionCopy(); render(); return; }
    if (t.closest && t.closest('[data-q-save]')) { saveQuestion(); render(); return; }
    if (t.closest && t.closest('[data-q-to-model]')) { openModelModal(); return; }
    var stepBtn = t.closest && t.closest('[data-bi-step]');
    if (stepBtn) {
      if (ctx.navigate) ctx.navigate(stepBtn.getAttribute('data-bi-step'), stepBtn.getAttribute('data-bi-step-tab') ? { _tab: stepBtn.getAttribute('data-bi-step-tab') } : undefined);
      return;
    }
  }
  function onChange(e) {
    var t = e.target;
    if (!draft) return;
    if (t.matches && t.matches('[data-q-source]')) { changeSource(t.value); return; }
    if (t.matches && t.matches('[data-q-table]')) { changeTable(t.value); return; }
    if (t.matches && t.matches('[data-q-dim]')) {
      toggleInArray(draft.dims, t.getAttribute('data-q-dim'), t.checked);
      markDefinitionChanged();
      replacePreview();
      return;
    }
    if (t.matches && t.matches('[data-q-measure]')) {
      toggleInArray(draft.measures, t.getAttribute('data-q-measure'), t.checked);
      markDefinitionChanged();
      replacePreview();
      return;
    }
    var fsel = t.closest && t.closest('[data-q-filter]');
    if (fsel) {
      var dim = fsel.getAttribute('data-q-filter');
      var vals = Array.prototype.slice.call(fsel.options).filter(function (o) { return o.selected; }).map(function (o) { return o.value; });
      var nf = clone(draft.filters || {});
      if (vals.length) nf[dim] = vals; else delete nf[dim];
      draft.filters = nf;
      markDefinitionChanged();
      replacePreview();
    }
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
  var openId = ctx.params && ctx.params.open ? ctx.params.open : null;
  var isNew = !!(ctx.params && (ctx.params.new === '1' || ctx.params.new === 1 || ctx.params.new === true));
  if (openId) {
    var st0 = studio.get();
    if ((st0.questions || []).some(function (q) { return q.id === openId; })) openQuestion(openId);
    else render();
  } else if (isNew) {
    openNew();
  } else render();

  return function () {
    disposed = true;
    cancelPreviewTimer();
    if (modelModal) { try { modelModal.close(); } catch (e) { /* ignore */ } modelModal = null; }
    studio.dispose();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('input', onInput);
  };
});
