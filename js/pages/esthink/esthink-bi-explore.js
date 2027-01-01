// esthink-bi-explore.js — ESTHINK Analytics Studio “Explore” (navId esthink-bi-explore).
// Jelajah ad-hoc di atas ukuran model data. Tampilannya hanya ada di alamat, kecuali disimpan ke dashboard.
App.page('esthink-bi-explore', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var IF = App.libSync('lib/intelFilter.js');
  var csvText = App.libSync('lib/csv.js').csvText;
  var SH = window.__biStudio, h = App.h, ui = App.ui;
  SH.setB(B);

  var destroys = [], mounts = [], disposed = false, dialog = null;
  var studio = SH.createStudio(B, function () { render(); });
  var notes = [];     // pemberitahuan sampai perubahan berikutnya
  var trail = [];     // rincian yang sudah dilalui: { row, col, picks: { dim: nilai }, had: [dim yang sudah tersaring sebelumnya] }
  var emptySlicers = []; // filter yang baru ditambah dan belum punya nilai
  var shown = null;   // yang sedang tampil: { ds, visuals, rows, cols, at, tableData, res }
  var pendingFocus = null; // pemilih fokus setelah render (mis. metrik baru)
  var examples = new Set(B.seedStudio().datasets.map(d => d.id));
  var view = ctx.params?.source || ctx.params?.table ? null : fromLink();
  var selection = ctx.params?.source ? { source: ctx.params.source, table: ctx.params.table } : SH.questionSelection();

  function tablesHtml(st) {
    if (!B.can('question.create')) return modelPicker(st);
    var sources = B.questionSources(st).filter(s => s.tables?.length);
    var src = sources.find(s => s.id === selection.source) || sources[0];
    if (!src) {
      selection = {};
      SH.questionSelection(selection);
      return h`<a class="btn-sm" href="#/esthink-sources">Tambah sumber</a>${modelPicker(st)}`;
    }
    var tables = src.tables.map(id => {
      var base = B.questionTable(src, id);
      return { id, label: base ? B.BI_TABLES[base].label + ' · ' + id : id, base };
    });
    var entry = tables.find(t => t.id === selection.table) || tables.find(t => B.BI_TABLES[t.base]?.kind === 'fakta') || tables.find(t => t.base) || tables[0];
    selection = { source: src.id, table: entry.id };
    var table = B.BI_TABLES[entry.base];
    SH.questionSelection(table ? selection : {});
    var sample = table?.rows.slice(0, 5) || [];
    return h`<section class="card" style="padding:16px;display:grid;gap:12px;margin-bottom:16px">
      <strong>Analisis satu tabel</strong>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px">
        ${selectHtml('Sumber', h` data-explore-source`, optionsHtml(sources.map(s => ({ id:s.id, label:s.name })), src.id))}
        ${selectHtml('Tabel', h` data-explore-table`, optionsHtml(tables, entry.id))}
      </div>
      ${table ? h`<div style="overflow:auto;min-width:0" data-explore-preview>
        <table class="table" style="white-space:nowrap;width:100%">
          <caption style="text-align:left">Pratinjau contoh · ${table.label} · ${sample.length} baris</caption>
          <thead><tr>${table.columns.map(c => h`<th scope="col">${c.name} · ${c.type}</th>`)}</tr></thead>
          <tbody>${sample.map(row => h`<tr>${table.columns.map(c => h`<td>${row[c.name] ?? '—'}</td>`)}</tr>`)}</tbody>
        </table></div>
        <div>Mulai dengan agregasi dasar di Question. Data Prep dan rumus tambahan bersifat opsional.</div>
        ${SH.tableActions(selection)}` : 'Metadata tabel belum tersedia. Pilih tabel lain untuk memulai analisis.'}
      ${table ? modelPicker(st, entry.base) : ''}
    </section>`;
  }
  function modelPicker(st, base) {
    var models = modelsOf(st).filter(d => {
      if (!base || d.tables.includes(base)) return true;
      if (!d.questionId) return false;
      var origin = B.draftTable(st, st.questions.find(q => q.id === d.questionId));
      return origin?.source === selection.source && origin.table === selection.table;
    });
    if (!models.length) return base ? '' : ui.emptyState({ title: 'Belum ada model data' });
    return selectHtml(base ? 'Model terkait (opsional)' : 'Model data', h` data-bi-explore-ds`,
      optionsHtml([{ id: '', label: 'Pilih model untuk dijelajahi' }, ...models.map(d => ({
        id: d.id, label: (examples.has(d.id) ? 'Contoh · ' : '') + d.name
      }))], ''));
  }

  // ── tampilan ──────────────────────────────────────────────────────────────
  /** Dimensi dan ukuran yang ditawarkan: ukuran dasar dan ukuran hitung Certified. */
  function fieldsOf(st, ds) {
    var F = B.fieldsOf(ds, st.measures, st.calcs);
    return { dims: F.dims, measures: F.measures.concat(F.calcs.filter(function (c) { return (c.status || 'Certified') === 'Certified'; })) };
  }
  function modelsOf(st) { return st.datasets.filter(function (d) { return B.modelAccess(st, d.id) === 'ok'; }); }
  function has(list, id) { return list.some(function (x) { return x.id === id; }); }
  function defaultsOf(st, ds) {
    var ms = fieldsOf(st, ds).measures;
    var first = ms[0]?.id;
    return {
      dataset: ds.id, row: null, col: null, measures: first ? [first] : [],
      range: App.clone(ds.range || B.DEFAULT_RANGE), filters: {},
      interval: '1d', compare: 'prev', sort: 'none', topN: 0
    };
  }
  function fromLink() {
    var st = studio.get(), params = ctx.params || {}, link = B.readExploreParams(params, st);
    if (!link) {
      if (params.model) notes.push('Model data di tautan tidak tersedia untuk akun ini. Yang tampil adalah tampilan bawaan.');
      return null;
    }
    var ds = st.datasets.find(function (d) { return d.id === link.dataset; }), ms = fieldsOf(st, ds).measures;
    if (link.dropped.length) notes.push('Filter ' + link.dropped.join(', ') + ' di tautan tidak tersedia untuk akun ini, jadi tidak dipakai.');
    if (String(params.ukuran || '').split(',').some(function (id) { return id && !has(ms, id); })) notes.push('Sebagian metrik di tautan tidak tersedia di Explore, jadi tidak dipakai.');
    trail = (history.state && history.state.exploreTrail) || [];
    return {
      dataset: ds.id, row: link.row, col: link.col, measures: link.measures,
      range: link.range || App.clone(ds.range || B.DEFAULT_RANGE), filters: link.filters,
      interval: link.interval || '1d', compare: link.compare || 'prev',
      sort: link.sort || 'none', topN: link.topN || 0
    };
  }
  /** Cocokkan tampilan dengan model dan ukurannya: yang tidak bisa merinci semua ukuran dilepas dan disebutkan. */
  function fit(st) {
    var ds = modelsOf(st).find(d => d.id === view.dataset);
    var F = fieldsOf(st, ds);
    view.measures = view.measures.filter(function (id) { return has(F.measures, id); });
    if (!view.measures.length) view.measures = defaultsOf(st, ds).measures;
    var usable = B.breakoutDims({ measures: view.measures, measureDefs: st.measures, calcDefs: st.calcs });
    var dims = F.dims.filter(function (d) { return has(usable, d.id); });
    var lost = [view.row, view.col].concat(Object.keys(view.filters)).filter(function (id, i, a) { return id && !has(dims, id) && a.indexOf(id) === i; });
    if (lost.length) {
      notes.push(lost.map(function (id) { return SH.dimName(B, id); }).join(', ') + ' tidak bisa merinci semua metrik yang dipilih, jadi dilepas.');
      lost.forEach(function (id) { delete view.filters[id]; });
      if (!has(dims, view.col)) view.col = null;
    }
    if (!has(dims, view.row)) view.row = has(dims, ds.siteDim) ? ds.siteDim : dims[0] ? dims[0].id : null;
    if (view.col === view.row) view.col = null;
    emptySlicers = emptySlicers.filter(function (id) { return has(dims, id) && !view.filters[id]; });
    normalizeTime(dims);
    // Jejak hanya berlaku selama semua nilai yang dipilih di dalamnya masih menyaring.
    if (!trail.every(function (s) { return Object.keys(s.picks).every(function (d) { return view.filters[d] && view.filters[d][0] === s.picks[d]; }); })) trail = [];
    return { ds: ds, dims: dims, measures: F.measures };
  }
  /** Satu keluarga waktu (Tanggal/Minggu/Bulan) dikendalikan lewat Interval, bukan dua dropdown. */
  function normalizeTime(dims) {
    var buckets = B.TIME_BUCKET_DIMS.filter(function (id) { return has(dims, id); });
    var rowTime = B.isTimeBucketDim(view.row), colTime = B.isTimeBucketDim(view.col);
    if (rowTime && colTime) { view.col = null; colTime = false; }
    var slotDim = rowTime ? view.row : (colTime ? view.col : null);
    if (slotDim) {
      var want = B.TIME_DIM_BY_INTERVAL[view.interval];
      var iv = want && buckets.indexOf(want) >= 0 ? view.interval : (B.INTERVAL_BY_TIME_DIM[slotDim] || '1d');
      view.interval = iv;
      var target = B.TIME_DIM_BY_INTERVAL[iv];
      if (target && buckets.indexOf(target) >= 0 && target !== slotDim) {
        if (rowTime) view.row = target; else view.col = target;
      }
    } else if (!B.TIME_DIM_BY_INTERVAL[view.interval]) {
      view.interval = '1d';
    }
  }
  function query(st, dims, filters) {
    return B.runQuery({ dims: dims, measures: view.measures, filters: filters, from: view.range.from, to: view.range.to, measureDefs: st.measures, calcDefs: st.calcs });
  }
  function change(fn) { notes = []; fn(); render(); }

  // ── rincian ───────────────────────────────────────────────────────────────
  /** Dimensi yang masih bisa merinci, tanpa induk dari yang sudah dipakai (Region sesudah Outlet hanya mengulang). */
  function lowerDims(st, filters) {
    var used = [view.row, view.col].concat(Object.keys(filters)).filter(Boolean), dims = fieldsOf(st, shown.ds).dims;
    return B.breakoutDims({ measures: view.measures, measureDefs: st.measures, calcDefs: st.calcs, used: used }).filter(function (d) { return has(dims, d.id) && used.indexOf(B.BI_DRILL[d.id]) < 0; });
  }
  /** Saring ke nilai yang dipilih lalu ganti dimensinya dengan tingkat di bawahnya. */
  function pick(chosen) {
    var picks = Object.fromEntries(SH.picksOf(chosen).map(function (x) { return [x.dim, x.value]; }));
    var st = studio.get(), filters = Object.assign({}, view.filters), dim = view.row in picks ? view.row : view.col;
    Object.assign(filters, Object.fromEntries(Object.keys(picks).map(function (d) { return [d, [picks[d]]]; })));
    var list = lowerDims(st, filters);
    // Tanpa tingkat resmi, lewati dimensi yang hanya mengulang nilai terpilih (misalnya Bulan sesudah satu Tanggal).
    var to = list.find(function (d) { return d.id === B.BI_DRILL[dim]; })
      || list.find(function (d) { return query(st, [d.id], filters).rows.length > 1; }) || list[0];
    if (!to) return;
    change(function () {
      trail = trail.concat([{ row: view.row, col: view.col, picks: picks, had: Object.keys(picks).filter(function (d) { return view.filters[d]; }) }]);
      view.filters = filters;
      if (dim !== view.row) view.col = to.id;
      else { view.row = to.id; if (view.col in picks) view.col = null; }
      if (B.isTimeBucketDim(to.id)) view.interval = B.INTERVAL_BY_TIME_DIM[to.id] || view.interval;
    });
  }
  function up() {
    change(function () {
      var last = trail[trail.length - 1];
      trail = trail.slice(0, -1);
      view.row = last.row; view.col = last.col;
      Object.keys(last.picks).forEach(function (d) { if (last.had.indexOf(d) < 0) delete view.filters[d]; });
      var timeDim = [view.row, view.col].find(function (d) { return B.isTimeBucketDim(d); });
      if (timeDim) view.interval = B.INTERVAL_BY_TIME_DIM[timeDim] || view.interval;
    });
  }

  // ── hasil ─────────────────────────────────────────────────────────────────
  function rankable() { return !!view.row && !view.col && !B.isTimeBucketDim(view.row); }
  function effectiveSort() { return rankable() ? view.sort : 'none'; }
  function effectiveTopN() { return rankable() ? view.topN : 0; }
  /** Bentuknya sama dengan widget dashboard, jadi yang tampil di sini persis yang disimpan. */
  function visualsOf(st) {
    var row = view.row, col = view.col, out = [];
    var sort = effectiveSort(), topN = effectiveTopN();
    function add(type, axis, legend, values, w) {
      out.push({ id: 'x' + out.length, type: type, title: '', axis: axis, legend: legend, values: values, w: w, h: type === 'kpi' ? 1 : 2, filters: view.filters, sort: sort, topN: topN, labels: false });
    }
    if (!row) { view.measures.forEach(function (m) { add('kpi', [], [], [m], 3); }); return out; }
    if (col) {
      // Waktu yang paling rinci menjadi sumbu datar; sisanya menjadi seri.
      var time = [row, col].filter(function (d) { return B.autoVisual([d]) === 'line'; }).sort(function (a, b) { return B.distinctValues(b).length - B.distinctValues(a).length; })[0];
      var axis = time || row;
      view.measures.forEach(function (m) {
        add(B.autoVisual([axis]), [axis], [axis === row ? col : row], [m], 6);
        add('matrix', [row], [col], [m], 6);
      });
      return out;
    }
    // Satuan berbeda tidak berbagi grafik, supaya skalanya tidak menipu.
    var units = [];
    view.measures.forEach(function (m) {
      var fmt = SH.measureOf(m, st.measures, st.calcs).fmt, unit = units.find(function (u) { return u.fmt === fmt; });
      if (unit) unit.ids.push(m); else units.push({ fmt: fmt, ids: [m] });
    });
    units.forEach(function (u, i) { add(B.autoVisual([row]), [row], [], u.ids, units.length % 2 && i === units.length - 1 ? 12 : 6); });
    add('table', [row], [], view.measures.slice(), 12);
    return out;
  }
  /** Tabel pivot untuk ekspor: nilai baris, nilai kolom, dan pencari angkanya. */
  function pivotOf(rows) {
    var uniq = function (d) { return Array.from(new Set(rows.map(function (r) { return r[d]; }))); };
    var byCell = new Map(rows.map(function (r) { return [JSON.stringify([r[view.row], r[view.col]]), r]; }));
    return {
      rows: view.row ? uniq(view.row) : rows.length ? [null] : [],
      cols: view.col ? uniq(view.col).sort(B.dimSort(view.col)) : [null],
      at: function (rv, cv, m) { var r = byCell.get(JSON.stringify([rv, cv])); return r ? r[m] : null; }
    };
  }
  /** Penanda kelompok waktu parsial (minggu/bulan terpotong rentang atau hari ini). */
  function partialSuffix(dim, value) {
    if (!dim || value == null || !B.isTimeBucketDim(dim)) return '';
    return B.isPartialBucket(dim, value, view.range.from, view.range.to) ? ' *' : '';
  }
  function timeLabel(dim, value) { return (dim ? B.dimLabel(dim, value) : 'Total') + partialSuffix(dim, value); }
  function exportCsv() {
    var st = studio.get(), siteDim = shown.ds.siteDim;
    var label = function (m) { return SH.measureOf(m, st.measures, st.calcs).label; };
    var head, lines, truncated = false;
    // Tanpa kolom: pakai baris tabel yang sudah diurutkan/dipotong Top N, supaya CSV == tabel di layar.
    if (!view.col && shown.tableData && shown.tableData.rows) {
      var all = shown.tableData.rows;
      var rows = all.slice(0, B.MAX_QUESTION_ROWS);
      truncated = rows.length < all.length;
      head = [view.row ? SH.dimName(B, view.row) : ''].concat(view.measures.map(label));
      lines = rows.map(function (r) {
        return [timeLabel(view.row, r[view.row])].concat(view.measures.map(function (m) { return r[m]; }));
      });
    } else {
      var rows0 = shown.rows.slice(0, B.MAX_QUESTION_ROWS);
      truncated = rows0.length < shown.rows.length;
      var cells = [].concat.apply([], view.measures.map(function (m) { return shown.cols.map(function (cv) { return { m: m, cv: cv }; }); }));
      head = [view.row ? SH.dimName(B, view.row) : ''].concat(cells.map(function (c) {
        return label(c.m) + (view.col ? ' · ' + B.dimLabel(view.col, c.cv) + partialSuffix(view.col, c.cv) : '');
      }));
      lines = rows0.map(function (rv) {
        return [timeLabel(view.row, rv)].concat(cells.map(function (c) { return shown.at(rv, c.cv, c.m); }));
      });
    }
    ui.download('explore.csv', String.fromCharCode(0xFEFF) + csvText([head].concat(lines)));
    if (truncated) ui.toast('info', 'Ekspor dipotong: ' + lines.length.toLocaleString('id-ID') + ' baris dari ' + shown.rows.length.toLocaleString('id-ID') + ' baris.');
    if (view.row === 'region' && view.measures[0] === 'pendapatan' && (view.filters[siteDim] || []).length === 1) App.success('gap-i-s12-exported');
  }

  // ── simpan ke dashboard ───────────────────────────────────────────────────
  function filterText() {
    return Object.keys(view.filters).map(function (d) { return SH.dimName(B, d) + ': ' + B.dimLabel(d, view.filters[d][0]); }).join(', ');
  }
  function openSave(id) {
    if (!B.can('dashboard.create')) return;
    var st = studio.get(), ds = shown.ds, from = shown.visuals.find(function (v) { return v.id === id; });
    var visual = Object.assign(App.clone(from), { id: B.uid('v') }), range = App.clone(view.range), filters = filterText();
    var list = st.dashboards.filter(function (d) { return !d.archived && B.canEditDashboard(d) && B.editable(d).dataset === ds.id; });
    var opts = list.map(function (d) { return h`<option value="${d.id}">${B.editable(d).name}${d.status === 'Draf' ? ' (draf)' : ''}</option>`; });
    dialog = ui.modal.open({
      title: 'Simpan ke dashboard', sub: SH.autoTitle(visual, st.measures, st.calcs, B), width: 480,
      onClose: function () { dialog = null; SH.restoreFocus(el, null, '[data-bi-explore-save="' + id + '"]'); },
      body: h`<div style="display:grid;gap:12px">
        ${list.length ? '' : h`<div data-bi-save-none style="font-size:12.5px;color:var(--text-200);line-height:1.6">Belum ada dashboard yang bisa Anda edit dan memakai model ${ds.name}. Visual ini akan menjadi isi pertama dashboard baru.</div>`}
        <div${list.length ? '' : h` hidden`}>${ui.field({ label: 'Dashboard', id: 'explore-dash', control: h`<select id="explore-dash" data-bi-save-dash class="select">${opts}<option value="">+ Dashboard baru</option></select>` })}</div>
        <div data-bi-save-new${list.length ? h` hidden` : ''}>${ui.field({ label: 'Nama dashboard baru', id: 'explore-name', control: h`<input id="explore-name" data-bi-save-name class="input" maxlength="80" value="Hasil Explore">` })}</div>
        <div style="font-size:12px;color:var(--text-300);line-height:1.6">Rentang tanggal mengikuti dashboard tujuan; dashboard baru memakai rentang yang sedang tampil. ${filters ? 'Filter ikut tersimpan di visual: ' + filters + '.' : 'Tidak ada filter yang ikut tersimpan.'}</div>
        <div role="alert" data-bi-save-error style="font-size:12.5px;color:var(--down)"></div>
      </div>`,
      footer: h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-va3-close>Batal</button><button type="button" class="btn-sm" data-bi-save-ok>${App.icon('Save', 12)} Simpan</button>`
    });
    var dlg = dialog.el;
    dlg.addEventListener('change', function (e) {
      if (e.target.matches('[data-bi-save-dash]')) dlg.querySelector('[data-bi-save-new]').hidden = !!e.target.value;
    });
    dlg.addEventListener('click', function (e) {
      if (!e.target.closest('[data-bi-save-ok]')) return;
      var fail = function (text) { dlg.querySelector('[data-bi-save-error]').textContent = text; };
      var target = dlg.querySelector('[data-bi-save-dash]').value, name = dlg.querySelector('[data-bi-save-name]').value.trim(), now = studio.get();
      if (!target && !name) { fail('Isi nama dashboard baru.'); return; }
      var dash = target ? now.dashboards.find(function (d) { return d.id === target; }) : Object.assign(SH.blankReport(B, now, ds.id), { name: name, range: range });
      var res = B.addWidget(dash, visual, ds.id);
      if (res.error) { fail(res.error); return; }
      var ok = studio.update(function (s) {
        return Object.assign({}, s, { dashboards: target ? s.dashboards.map(function (d) { return d.id === target ? res.dash : d; }) : s.dashboards.concat([res.dash]) });
      });
      if (!ok) { fail('Visual belum tersimpan. Coba lagi.'); return; }
      dialog.setBody(h`<div role="status" data-bi-save-done style="font-size:13px;color:var(--text-200);line-height:1.6">Visual ditambahkan ke draf <b>${B.editable(res.dash).name}</b>. Terbitkan dashboard itu supaya pembaca melihatnya.</div>`);
      dialog.setFooter(h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-va3-close>Tetap di Explore</button><a class="btn-sm" data-bi-save-open href="#/esthink-bi-builder?open=${encodeURIComponent(res.dash.id)}">${App.icon('LayoutDashboard', 12)} Buka di Report Builder</a>`);
      dlg.querySelector('[data-bi-save-open]').focus();
    });
  }

  // ── pemilih ────────────────────────────────────────────────────────────────
  function optionsHtml(list, value) {
    return list.map(function (o) { return h`<option value="${o.id}"${o.id === value ? h` selected` : ''}>${o.label}</option>`; });
  }
  function selectHtml(label, attrs, options) {
    return h`<label style="font-size:11px;color:var(--text-300);min-width:0">${label}<select aria-label="${label}"${attrs} class="select" style="display:block;width:100%;margin-top:4px">${options}</select></label>`;
  }
  /** Nilai entri waktu tunggal: dimensi bucket aktif, atau bucket pilihan interval. */
  function waktuValue(dims, currentId) {
    var buckets = B.TIME_BUCKET_DIMS.filter(function (id) { return has(dims, id); });
    if (B.isTimeBucketDim(currentId) && buckets.indexOf(currentId) >= 0) return currentId;
    var pref = B.TIME_DIM_BY_INTERVAL[view.interval];
    return buckets.indexOf(pref) >= 0 ? pref : buckets[0];
  }
  /** Dimensi untuk dropdown Baris/Kolom: keluarga waktu dirangkum jadi satu entri "Waktu". */
  function dimensionOptions(dims, currentId, allowTime) {
    var out = dims.filter(function (d) { return !B.isTimeBucketDim(d.id); }).map(function (d) { return { id: d.id, label: d.label }; });
    if (allowTime) {
      var w = waktuValue(dims, currentId);
      if (w) out.unshift({ id: w, label: 'Waktu' });
    }
    return out;
  }
  function metricOptions(all, currentId) {
    return all.filter(function (m) { return m.id === currentId || view.measures.indexOf(m.id) < 0; })
      .map(function (m) { return { id: m.id, label: m.label }; });
  }
  function intervalControlHtml(f) {
    var onTime = (view.row && B.isTimeBucketDim(view.row)) || (view.col && B.isTimeBucketDim(view.col));
    if (!onTime) return '';
    var avail = B.TIME_BUCKET_DIMS.filter(function (id) { return has(f.dims, id); });
    var opts = IF.INTERVALS.filter(function (i) { return ['1d', '1w', '1mo'].indexOf(i.id) >= 0; }).map(function (i) {
      var dim = B.TIME_DIM_BY_INTERVAL[i.id], enabled = avail.indexOf(dim) >= 0;
      return h`<option value="${i.id}"${view.interval === i.id ? h` selected` : ''}${enabled ? '' : h` disabled`}>${i.label}${enabled ? '' : ' — tidak tersedia'}</option>`;
    });
    return h`<select aria-label="Interval waktu" data-bi-explore-interval class="select" style="width:150px;padding:5px 8px">${opts}</select>`;
  }
  function metricFieldsHtml(all) {
    return view.measures.map(function (id, i) {
      var label = i ? 'Metrik ' + (i + 1) : 'Metrik';
      return h`<div class="bi-ex-item bi-ex-metric" style="flex:1 1 178px;min-width:0">
        <span style="display:block;font-size:11px;color:var(--text-300);margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${label}</span>
        <div style="display:flex;align-items:center;gap:4px">
          <select aria-label="${label}"${i ? h` data-bi-explore-measure-at="${i}"` : h` data-bi-explore-measure`} class="select" style="flex:1 1 auto;min-width:0;width:100%;padding:6px 8px">${optionsHtml(metricOptions(all, id), id)}</select>
          ${view.measures.length > 1
            ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="flex:none;padding:7px" title="Hapus ${label}" aria-label="Hapus ${label}" data-bi-explore-measure-del="${i}">${App.icon('X', 13)}</button>` : ''}
        </div>
      </div>`;
    });
  }
  function pickersHtml(st, f) {
    var cols = f.dims.filter(function (d) { return d.id !== view.row; });
    var site = has(f.dims, f.ds.siteDim) ? f.ds.siteDim : null;
    var extra = Object.keys(view.filters).filter(function (d) { return d !== site; }).concat(emptySlicers);
    var full = view.measures.length >= B.MAX_EXPLORE_MEASURES;
    var rowOpts = dimensionOptions(f.dims, view.row, !B.isTimeBucketDim(view.col));
    var colOpts = [{ id: '', label: 'Tanpa kolom' }].concat(dimensionOptions(cols, view.col, !B.isTimeBucketDim(view.row)));
    var addMetric = full
      ? h`<div class="bi-ex-item" style="flex:1 1 210px;min-width:0;display:flex;align-items:flex-end"><div data-bi-explore-measure-full style="font-size:11.5px;color:var(--text-300);padding-bottom:8px">Maksimal ${B.MAX_EXPLORE_MEASURES} metrik, supaya hasilnya masih terbaca.</div></div>`
      : h`<div class="bi-ex-item bi-ex-add" style="flex:0 0 auto;display:flex;align-items:flex-end">
          <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-explore-measure-add aria-label="Tambah metrik" style="white-space:nowrap">${App.icon('Plus', 13)} Tambah metrik</button>
        </div>`;
    return h`<div class="card px-[15px] py-[15px]" style="display:grid;gap:12px;margin-bottom:12px">
      <div class="bi-ex-row1" style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">
        <div class="bi-ex-item" style="flex:2 1 250px;min-width:0">${selectHtml('Model data', h` data-bi-explore-ds`, SH.datasetOptions(modelsOf(st).map(function (d) { return examples.has(d.id) ? Object.assign({}, d, { name: 'Contoh · ' + d.name }) : d; }), f.ds.id))}</div>
        ${view.row ? h`<div class="bi-ex-item" style="flex:1 1 145px;min-width:0">${selectHtml('Baris', h` data-bi-explore-row`, optionsHtml(rowOpts, view.row))}</div>` : ''}
        <div class="bi-ex-item" style="flex:1 1 145px;min-width:0">${selectHtml('Kolom', h` data-bi-explore-col`, optionsHtml(colOpts, view.col || ''))}</div>
        ${metricFieldsHtml(f.measures)}
        ${addMetric}
      </div>
      <div class="bi-ex-row2" style="min-width:0">
        ${SH.slicersHtml(B, { slicers: extra }, { range: view.range, site: site && view.filters[site] ? String(view.filters[site][0]) : 'all', slicerVals: view.filters, compare: view.compare }, {}, { siteDim: site, siteAttrs: h` data-bi-explore-site`, extra: extra, dims: f.dims, fluid: true, afterPeriod: intervalControlHtml(f) })}
      </div>
    </div>`;
  }

  // ── ringkasan KPI, urutan, dan hasil ───────────────────────────────────────
  function computeBase(st) {
    var res = query(st, [view.row, view.col].filter(Boolean), view.filters);
    var noSite = !SH.scopeOf().all && shown.ds.siteDim && !B.distinctValues(shown.ds.siteDim).length;
    if (res.denied || noSite) return { denied: true, res: res };
    Object.assign(shown, pivotOf(res.rows));
    shown.res = res;
    return { denied: false, res: res };
  }
  function countNode() {
    var detail = view.col ? ' × ' + shown.cols.length + ' kolom' : '';
    return h`${shown.rows.length} baris${detail} · ${SH.rangeText(view.range)}`;
  }
  function sectionHeader(node) {
    return h`<div class="bi-ex-head" data-bi-explore-head data-bi-explore-summary style="display:flex;align-items:center;justify-content:space-between;gap:8px 18px;flex-wrap:wrap;margin:2px 0 12px">
      <h3 style="margin:0;font-size:15px;font-weight:700;color:var(--text-100);letter-spacing:-.01em;min-width:0">Jelajahi model data</h3>
      <div role="status" aria-live="polite" data-testid="bi-explore-count" class="bi-ex-count" style="font-size:12px;color:var(--text-300);text-align:right;min-width:0">${node}</div>
    </div>`;
  }
  /** Satu kartu ringkas per metrik: total seluruh data (bukan Top N) + perubahan terhadap pembanding. */
  function kpiStrip(st, base) {
    var totals = base.res.total(base.res.rows);
    var totalQuery = { dims: [], measures: view.measures, filters: view.filters, from: view.range.from, to: view.range.to, measureDefs: st.measures, calcDefs: st.calcs };
    var past = view.compare && view.compare !== 'none' ? B.comparePeriod(totalQuery, view.compare) : null;
    var cards = view.measures.map(function (id) {
      var m = SH.measureOf(id, st.measures, st.calcs), now = totals[id];
      var line = past
        ? SH.compareLine(B, m, now, past)
        : h`<div data-bi-kpi-nocompare style="font-size:10.5px;color:var(--text-300);margin-top:4px">Tanpa pembanding</div>`;
      return h`<div class="card bi-ex-kpi" data-bi-explore-kpi="${id}" style="padding:10px 12px;min-width:0;flex:1 1 150px;display:flex;${view.measures.length > 1 ? 'flex-direction:column' : 'flex-flow:row wrap;align-items:baseline;gap:2px 14px'}">
        <div class="bi-ex-kpi-label" style="font-size:10.5px;color:var(--text-300);white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${m.label}">${m.label}</div>
        <div class="bi-ex-kpi-value" style="font-size:20px;font-weight:700;font-family:var(--font-mono);color:var(--text-100);line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${B.fmtValue(now, m.fmt)}">${B.fmtValue(now, m.fmt)}</div>
        ${line}
      </div>`;
    });
    return h`<div class="bi-ex-kpis" data-bi-explore-kpis style="display:flex;flex-wrap:wrap;gap:8px;flex:1 1 ${view.measures.length * 158}px;min-width:0">${cards}</div>`;
  }
  function rankToolbarHtml() {
    if (!rankable()) return '';
    var total = shown.rows.length, cut = view.topN > 0 && total > view.topN;
    var unit = SH.dimName(B, view.row).toLowerCase();
    var sortOpts = [['none', 'Bawaan'], ['desc', 'Tertinggi'], ['asc', 'Terendah']].map(function (p) {
      return h`<option value="${p[0]}"${view.sort === p[0] ? h` selected` : ''}>${p[1]}</option>`;
    });
    var topOpts = [[0, 'Semua'], [5, 'Top 5'], [10, 'Top 10']].map(function (p) {
      return h`<option value="${p[0]}"${String(view.topN) === String(p[0]) ? h` selected` : ''}>${p[1]}</option>`;
    });
    return h`<div class="bi-ex-rankbar" data-bi-explore-rank style="display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap">
      ${cut ? h`<span data-bi-explore-cut role="status" style="font-size:11.5px;color:var(--warn);font-weight:600;white-space:nowrap">${view.topN} dari ${total} ${unit}</span>` : ''}
      <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-300)">Urutan
        <select aria-label="Urutan hasil menurut metrik pertama" data-bi-explore-sort class="select" style="width:auto;padding:5px 26px 5px 8px">${sortOpts}</select>
      </label>
      <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-300)">Top
        <select aria-label="Jumlah baris teratas" data-bi-explore-top class="select" style="width:auto;padding:5px 26px 5px 8px">${topOpts}</select>
      </label>
    </div>`;
  }
  function resultsHtml(st, specs, base) {
    if (base && base.denied) return h`<div data-bi-explore-denied>${ui.inlineNotice({ tone: 'warn', body: 'Akun ini tidak memiliki akses ke data model ini. Pilih model data lain.' })}</div>`;
    if (!shown.rows.length) return h`<div class="card" data-bi-explore-empty>${ui.emptyState({ icon: 'Search', title: 'Tidak ada data untuk pilihan ini', hint: 'Perluas rentang tanggal atau lepas salah satu filter.' })}</div>`;
    var vctx = { measureDefs: st.measures, calcDefs: st.calcs, filters: {}, from: view.range.from, to: view.range.to };
    var drillable = lowerDims(st, view.filters).length > 0, canSave = B.can('dashboard.create');
    var onPick = drillable ? function (dim, value, e, also) { pick({ dim: dim, value: value, also: also }); } : null;
    shown.visuals = visualsOf(st);
    var cards = shown.visuals.map(function (v) {
      var name = B.BI_VISUALS.find(function (t) { return t.id === v.type; }).label + ', ' + SH.autoTitle(v, st.measures, st.calcs, B);
      var built = SH.visualCardHtml(B, v, vctx, {
        readOnly: true, iconFor: SH.iconFor, onPick: onPick, labelMark: partialSuffix,
        actions: canSave ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" style="margin-left:auto" aria-label="Simpan ke dashboard: ${name}" data-bi-explore-save="${v.id}">${App.icon('LayoutDashboard', 12)} Simpan ke dashboard</button>` : ''
      });
      if (v.type === 'table' && built.data) shown.tableData = built.data;
      if (built.chartSpec) specs.push({ vid: v.id, spec: built.chartSpec, onPick: onPick });
      return built.html;
    });
    var bucketDim = [view.row, view.col].find(function (d) { return d && (d === 'minggu' || d === 'bulan'); });
    var footnote = bucketDim
      ? h`<div data-bi-explore-partial-note style="font-size:11px;color:var(--text-300);margin-top:8px">* Kelompok ${SH.dimName(B, bucketDim).toLowerCase()} parsial: terpotong rentang tanggal atau hari ini (${B.BI_TODAY}), jadi belum satu kelompok penuh.</div>`
      : '';
    return h`<div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10px">${cards}</div>${footnote}`;
  }

  /** Pemilih untuk elemen yang sedang fokus, supaya fokusnya kembali sesudah digambar ulang. */
  function focusKey() {
    var a = document.activeElement;
    return !el.contains(a) ? '' : Array.from(a.attributes).filter(function (x) { return x.name.indexOf('data-bi-') === 0; }).map(function (x) { return '[' + x.name + '="' + CSS.escape(x.value) + '"]'; }).join('');
  }
  function draw(page) {
    page.body = h`${B.can('question.create') ? SH.stepBar(view ? { dataset: view.dataset } : {}) : ''}${page.body}`;
    el.innerHTML = String(ui.esthinkPage(page));
    // Dilepas sesudah isi baru terpasang; bila sebelumnya, tinggi halaman menyusut dan gulirannya melompat.
    SH.releaseCards(mounts, destroys);
    mounts = []; destroys = [];
  }
  function render() {
    if (disposed || !SH.guardPage(el, 'explore.use', B)) return;
    var st = studio.get(), key = focusKey(), specs = [];
    var page = { title: 'Data Explorer', domain: 'Analytics Studio', subtitle: 'Pilih tabel untuk membuat Question atau jelajahi model yang sudah ada.' };
    if (!view || !has(modelsOf(st), view.dataset)) {
      view = shown = null;
      page.body = h`${notes.join(' ')}${tablesHtml(st)}`;
      draw(page);
      replaceUrl(B.can('question.create') ? selection : {});
      return;
    }
    page.subtitle = 'Mode model data · Metrik dapat berasal dari beberapa tabel.';
    var f = fit(st), scope = SH.scopeOf();
    shown = { ds: f.ds, visuals: [], rows: [] };
    var base = view.measures.length ? computeBase(st) : null;
    var results = view.measures.length ? resultsHtml(st, specs, base)
      : h`<div class="card" data-bi-explore-no-measure>${ui.emptyState({ icon: 'Sigma', title: 'Model ini belum punya metrik', hint: 'Tambahkan metrik di Model Data, atau pilih model lain.', action: B.can('model.edit') ? h`<a class="btn-sm-outline" href="#/esthink-bi-model?open=${encodeURIComponent(f.ds.id)}">Buka Model Data</a>` : '' })}</div>`;
    page.actions = h`<button type="button" class="btn-sm-outline" data-explore-back>Kembali ke pilihan</button>
      ${B.can('question.sql') ? h`<a class="btn-sm-ghost" data-variant="ghost" data-size="sm" href="#/esthink-bi-question?new=1" data-bi-explore-sql>${App.icon('FileSearch', 12)} Tulis SQL di Question</a>` : ''}
      <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-explore-export${shown.rows.length ? '' : h` disabled`}>${App.icon('Download', 12)} Ekspor CSV</button>`;
    var last = trail[trail.length - 1];
    var path = [].concat.apply([], trail.map(function (s) { return Object.keys(s.picks).map(function (d) { return { dim: d, value: s.picks[d] }; }); }));
    page.body = SH.touchScope(h`
      ${sectionHeader(countNode())}
      ${scope.all ? '' : h`<div style="margin-bottom:10px">${ui.inlineNotice({ tone: 'info', icon: 'Info', body: h`Akun ini hanya melihat data ${scope.names.join(', ') || 'outlet yang ditugaskan'}.` })}</div>`}
      ${notes.length ? h`<div role="status" data-bi-explore-notes style="margin-bottom:10px">${ui.inlineNotice({ tone: 'warn', body: h`${notes.map(function (n) { return h`<div>${n}</div>`; })}` })}</div>` : ''}
      ${pickersHtml(st, f)}
      <div data-bi-explore-trail>${SH.drillTrail(B, path, last && !(last.row in last.picks) && view.col || view.row)}</div>
      ${base && !base.denied && shown.rows.length ? h`<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin:0 0 12px">${kpiStrip(st, base)}${rankToolbarHtml()}</div>` : ''}
      ${results}`);
    draw(page);
    SH.mountCards(el, B, specs, mounts, function () { return disposed; }, function (d) { destroys.push(d); });
    var focusSel = pendingFocus; pendingFocus = null;
    var again = (focusSel && el.querySelector(focusSel))
      || (key && (el.querySelector(key) || el.querySelector('[data-bi-card-action="drill-up"]') || el.querySelector('[data-bi-explore-row]')));
    if (again) again.focus({ preventScroll: true });
    // Halaman bisa selesai dimuat sesudah pengguna pindah; alamat halaman lain tidak boleh ditimpa.
    replaceUrl(B.exploreParams(view));
  }
  function replaceUrl(params) {
    if (/^#\/esthink-bi-explore(\?|$)/.test(location.hash)) history.replaceState({ exploreTrail: trail }, '', '#/esthink-bi-explore?' + new URLSearchParams(params));
  }

  // ── kejadian ──────────────────────────────────────────────────────────────
  function addMeasure() {
    if (view.measures.length >= B.MAX_EXPLORE_MEASURES) return;
    var all = fieldsOf(studio.get(), shown.ds).measures;
    var next = all.find(function (m) { return view.measures.indexOf(m.id) < 0; });
    if (!next) return;
    change(function () {
      view.measures.push(next.id);
      pendingFocus = '[data-bi-explore-measure-at="' + (view.measures.length - 1) + '"]';
    });
  }
  function onClick(e) {
    var hit = function (sel) { return e.target.closest(sel); }, b;
    if (hit('[data-explore-back]')) { resetView(); render(); return; }
    if ((b = hit('[data-bi-step]'))) {
      var id = b.dataset.biStep;
      var sel = !view && ['esthink-bi-question', 'esthink-bi-metric', 'esthink-bi-prep'].includes(id) && B.studioTable(studio.get(), selection) ? selection : {};
      App.navigate(id, id === 'esthink-bi-metric' && view ? { dataset: view.dataset } : sel);
      return;
    }
    if (hit('[data-bi-explore-export]')) { exportCsv(); return; }
    if ((b = hit('[data-bi-explore-save]'))) { openSave(b.getAttribute('data-bi-explore-save')); return; }
    if (hit('[data-bi-card-action="drill-up"]')) { up(); return; }
    if ((b = hit('[data-bi-explore-measure-add]'))) { addMeasure(); return; }
    if ((b = hit('[data-bi-explore-measure-del]'))) { change(function () { view.measures.splice(+b.getAttribute('data-bi-explore-measure-del'), 1); }); return; }
    if ((b = SH.readPick(B, e.target))) pick(b);
  }
  function setFilter(dim, text) {
    var value = B.valueFromText(dim, text);
    if (text === '' || value === undefined) delete view.filters[dim]; else view.filters[dim] = [value];
    emptySlicers = emptySlicers.filter(function (d) { return d !== dim; });
  }
  function resetView() {
    view = shown = null;
    notes = []; trail = []; emptySlicers = [];
  }
  function onChange(e) {
    var t = e.target, value = t.value, is = function (sel) { return t.matches(sel); };
    if (is('[data-explore-source],[data-explore-table]')) {
      resetView();
      selection = is('[data-explore-source]') ? { source: value } : { ...selection, table: value };
      render();
      return;
    }
    if (is('[data-bi-from]') || is('[data-bi-to]')) {
      SH.whenDateSettles(el, t, function (date) {
        var range = Object.assign({}, view.range, is('[data-bi-from]') ? { from: date } : { to: date });
        if (!date || range.from > range.to || range.to > B.BI_TODAY) { ui.toast('error', 'Rentang tanggal tidak valid. Tanggal awal tidak boleh melewati tanggal akhir atau hari ini.'); render(); return; }
        change(function () { view.range = range; });
      });
      return;
    }
    change(function () {
      if (is('[data-bi-explore-ds]')) {
        var st = studio.get();
        view = value ? defaultsOf(st, st.datasets.find(function (d) { return d.id === value; })) : null;
        trail = []; emptySlicers = [];
      } else if (is('[data-bi-explore-row]')) {
        view.row = value || null;
        if (B.isTimeBucketDim(view.row)) view.interval = B.INTERVAL_BY_TIME_DIM[view.row] || view.interval;
        if (view.col === view.row) view.col = null;
      } else if (is('[data-bi-explore-col]')) {
        view.col = value || null;
        if (B.isTimeBucketDim(view.col)) view.interval = B.INTERVAL_BY_TIME_DIM[view.col] || view.interval;
        if (view.col === view.row) view.col = null;
      } else if (is('[data-bi-explore-measure]')) view.measures[0] = value;
      else if (is('[data-bi-explore-measure-at]')) view.measures[+t.getAttribute('data-bi-explore-measure-at')] = value;
      else if (is('[data-bi-explore-site]')) setFilter(shown.ds.siteDim, value);
      else if (is('[data-bi-extra]')) setFilter(t.getAttribute('data-bi-extra'), value);
      else if (is('[data-bi-add-slicer]')) emptySlicers.push(value);
      else if (is('[data-bi-explore-interval]')) {
        view.interval = value;
        var dim = B.TIME_DIM_BY_INTERVAL[value];
        if (B.isTimeBucketDim(view.row)) view.row = dim;
        else if (B.isTimeBucketDim(view.col)) view.col = dim;
      } else if (is('[data-bi-compare]')) view.compare = value;
      else if (is('[data-bi-explore-sort]')) view.sort = value;
      else if (is('[data-bi-explore-top]')) view.topN = +value;
    });
  }
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  render();
  return function () {
    disposed = true;
    if (dialog) dialog.close();
    SH.releaseCards(mounts, destroys);
    studio.dispose();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
});
