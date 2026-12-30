// esthink-bi-explore.js — ESTHINK Analytics Studio “Explore” (navId esthink-bi-explore).
// Jelajah ad-hoc di atas ukuran model data. Tampilannya hanya ada di alamat, kecuali disimpan ke dashboard.
App.page('esthink-bi-explore', async function (el, ctx) {
  'use strict';
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var csvText = App.libSync('lib/csv.js').csvText;
  var SH = window.__biStudio, h = App.h, ui = App.ui;
  SH.setB(B);

  var destroys = [], mounts = [], disposed = false, dialog = null;
  var studio = SH.createStudio(B, function () { render(); });
  var notes = [];     // pemberitahuan sampai perubahan berikutnya
  var trail = [];     // rincian yang sudah dilalui: { row, col, picks: { dim: nilai }, had: [dim yang sudah tersaring sebelumnya] }
  var emptySlicers = []; // filter yang baru ditambah dan belum punya nilai
  var shown = null;   // yang sedang tampil: { ds, visuals, rows, cols, at }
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
    return h`${SH.stepBar()}<section class="card" style="padding:16px;display:grid;gap:12px;margin-bottom:16px">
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
    return { dataset: ds.id, row: null, col: null, measures: first ? [first] : [], range: App.clone(ds.range || B.DEFAULT_RANGE), filters: {} };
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
    return { dataset: ds.id, row: link.row, col: link.col, measures: link.measures, range: link.range || App.clone(ds.range || B.DEFAULT_RANGE), filters: link.filters };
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
    // Jejak hanya berlaku selama semua nilai yang dipilih di dalamnya masih menyaring.
    if (!trail.every(function (s) { return Object.keys(s.picks).every(function (d) { return view.filters[d] && view.filters[d][0] === s.picks[d]; }); })) trail = [];
    return { ds: ds, dims: dims, measures: F.measures };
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
    });
  }
  function up() {
    change(function () {
      var last = trail[trail.length - 1];
      trail = trail.slice(0, -1);
      view.row = last.row; view.col = last.col;
      Object.keys(last.picks).forEach(function (d) { if (last.had.indexOf(d) < 0) delete view.filters[d]; });
    });
  }

  // ── hasil ─────────────────────────────────────────────────────────────────
  /** Bentuknya sama dengan widget dashboard, jadi yang tampil di sini persis yang disimpan. */
  function visualsOf(st) {
    var row = view.row, col = view.col, out = [];
    function add(type, axis, legend, values, w) {
      out.push({ id: 'x' + out.length, type: type, title: '', axis: axis, legend: legend, values: values, w: w, h: type === 'kpi' ? 1 : 2, filters: view.filters, sort: 'none', topN: 0, labels: false });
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
  function exportCsv() {
    var st = studio.get(), siteDim = shown.ds.siteDim, rows = shown.rows.slice(0, B.MAX_QUESTION_ROWS);
    var label = function (m) { return SH.measureOf(m, st.measures, st.calcs).label; };
    var cells = [].concat.apply([], view.measures.map(function (m) { return shown.cols.map(function (cv) { return { m: m, cv: cv }; }); }));
    var head = [view.row ? SH.dimName(B, view.row) : ''].concat(cells.map(function (c) { return label(c.m) + (view.col ? ' · ' + B.dimLabel(view.col, c.cv) : ''); }));
    var lines = rows.map(function (rv) { return [view.row ? B.dimLabel(view.row, rv) : 'Total'].concat(cells.map(function (c) { return shown.at(rv, c.cv, c.m); })); });
    ui.download('explore.csv', '\ufeff' + csvText([head].concat(lines)));
    if (rows.length < shown.rows.length) ui.toast('info', 'Ekspor dipotong: ' + rows.length.toLocaleString('id-ID') + ' dari ' + shown.rows.length.toLocaleString('id-ID') + ' baris.');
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

  // ── gambar ────────────────────────────────────────────────────────────────
  function optionsHtml(list, value) {
    return list.map(function (o) { return h`<option value="${o.id}"${o.id === value ? h` selected` : ''}>${o.label}</option>`; });
  }
  function selectHtml(label, attrs, options) {
    return h`<label style="font-size:11px;color:var(--text-300);min-width:0">${label}<select aria-label="${label}"${attrs} class="select" style="display:block;width:100%;margin-top:4px">${options}</select></label>`;
  }
  function measuresHtml(all) {
    var rest = all.filter(function (m) { return view.measures.indexOf(m.id) < 0; }), full = view.measures.length >= B.MAX_EXPLORE_MEASURES;
    var picks = view.measures.map(function (id, i) {
      var label = i ? 'Metrik ' + (i + 1) : 'Metrik';
      return h`<div style="display:flex;align-items:flex-end;gap:2px;min-width:0"><div style="flex:1;min-width:0">${selectHtml(label, i ? h` data-bi-explore-measure-at="${i}"` : h` data-bi-explore-measure`, optionsHtml(all.filter(function (m) { return m.id === id || rest.indexOf(m) >= 0; }), id))}</div>${view.measures.length > 1
        ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:6px" title="Hapus" aria-label="Hapus ${label}" data-bi-explore-measure-del="${i}">${App.icon('X', 12)}</button>` : ''}</div>`;
    });
    var add = full ? h`<div data-bi-explore-measure-full style="font-size:11.5px;color:var(--text-300);padding-bottom:8px">Maksimal ${B.MAX_EXPLORE_MEASURES} metrik, supaya hasilnya masih terbaca.</div>`
      : rest.length ? selectHtml('Tambah metrik', h` data-bi-explore-measure-add`, optionsHtml([{ id: '', label: '+ Tambah metrik' }].concat(rest), '')) : '';
    return h`${picks}${add}`;
  }
  function pickersHtml(st, f) {
    var cols = f.dims.filter(function (d) { return d.id !== view.row; });
    var site = has(f.dims, f.ds.siteDim) ? f.ds.siteDim : null;
    var extra = Object.keys(view.filters).filter(function (d) { return d !== site; }).concat(emptySlicers);
    var grid = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,190px),1fr));gap:10px;align-items:end';
    return h`<div class="card px-[15px] py-[15px]" style="display:grid;gap:12px;margin-bottom:12px">
      <div style="${grid}">
        ${selectHtml('Model data', h` data-bi-explore-ds`, SH.datasetOptions(modelsOf(st).map(d => examples.has(d.id) ? { ...d, name: 'Contoh · ' + d.name } : d), f.ds.id))}
        ${view.row ? selectHtml('Baris', h` data-bi-explore-row`, optionsHtml(f.dims, view.row)) : ''}
        ${cols.length ? selectHtml('Kolom', h` data-bi-explore-col`, optionsHtml([{ id: '', label: 'Tanpa kolom' }].concat(cols), view.col || '')) : ''}
      </div>
      <div style="${grid}" role="group" aria-label="Metrik">${measuresHtml(f.measures)}</div>
      ${SH.slicersHtml(B, { slicers: extra }, { range: view.range, site: site && view.filters[site] ? String(view.filters[site][0]) : 'all', slicerVals: view.filters }, {}, { siteDim: site, siteAttrs: h` data-bi-explore-site`, extra: extra, dims: f.dims })}
    </div>`;
  }
  function resultsHtml(st, specs) {
    var res = query(st, [view.row, view.col].filter(Boolean), view.filters);
    var noSite = !SH.scopeOf().all && shown.ds.siteDim && !B.distinctValues(shown.ds.siteDim).length;
    if (res.denied || noSite) return h`<div data-bi-explore-denied>${ui.inlineNotice({ tone: 'warn', body: 'Akun ini tidak memiliki akses ke data model ini. Pilih model data lain.' })}</div>`;
    Object.assign(shown, pivotOf(res.rows));
    var status = h`<div role="status" aria-live="polite" data-testid="bi-explore-count" style="font-size:12px;color:var(--text-300);margin-bottom:10px">${shown.rows.length} baris${view.col ? ' × ' + shown.cols.length + ' kolom' : ''} · ${SH.rangeText(view.range)}</div>`;
    if (!shown.rows.length) return h`${status}<div class="card" data-bi-explore-empty>${ui.emptyState({ icon: 'Search', title: 'Tidak ada data untuk pilihan ini', hint: 'Perluas rentang tanggal atau lepas salah satu filter.' })}</div>`;
    var vctx = { measureDefs: st.measures, calcDefs: st.calcs, filters: {}, from: view.range.from, to: view.range.to };
    var drillable = lowerDims(st, view.filters).length > 0, canSave = B.can('dashboard.create');
    var onPick = drillable ? function (dim, value, e, also) { pick({ dim: dim, value: value, also: also }); } : null;
    shown.visuals = visualsOf(st);
    var cards = shown.visuals.map(function (v) {
      var name = B.BI_VISUALS.find(function (t) { return t.id === v.type; }).label + ', ' + SH.autoTitle(v, st.measures, st.calcs, B);
      var built = SH.visualCardHtml(B, v, vctx, {
        readOnly: true, iconFor: SH.iconFor, onPick: onPick,
        actions: canSave ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" style="margin-left:auto" aria-label="Simpan ke dashboard: ${name}" data-bi-explore-save="${v.id}">${App.icon('LayoutDashboard', 12)} Simpan ke dashboard</button>` : ''
      });
      if (built.chartSpec) specs.push({ vid: v.id, spec: built.chartSpec, onPick: onPick });
      return built.html;
    });
    return h`${status}<div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10px">${cards}</div>`;
  }
  /** Pemilih untuk elemen yang sedang fokus, supaya fokusnya kembali sesudah digambar ulang. */
  function focusKey() {
    var a = document.activeElement;
    return !el.contains(a) ? '' : Array.from(a.attributes).filter(function (x) { return x.name.indexOf('data-bi-') === 0; }).map(function (x) { return '[' + x.name + '="' + CSS.escape(x.value) + '"]'; }).join('');
  }
  function draw(page) {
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
    var results = view.measures.length ? resultsHtml(st, specs)
      : h`<div class="card" data-bi-explore-no-measure>${ui.emptyState({ icon: 'Sigma', title: 'Model ini belum punya metrik', hint: 'Tambahkan metrik di Model Data, atau pilih model lain.', action: B.can('model.edit') ? h`<a class="btn-sm-outline" href="#/esthink-bi-model?open=${encodeURIComponent(f.ds.id)}">Buka Model Data</a>` : '' })}</div>`;
    page.actions = h`<button type="button" class="btn-sm-outline" data-explore-back>Kembali ke pilihan</button>
      ${B.can('question.sql') ? h`<a class="btn-sm-ghost" data-variant="ghost" data-size="sm" href="#/esthink-bi-question?new=1" data-bi-explore-sql>${App.icon('FileSearch', 12)} Tulis SQL di Question</a>` : ''}
      <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-explore-export${shown.rows.length ? '' : h` disabled`}>${App.icon('Download', 12)} Ekspor CSV</button>`;
    var last = trail[trail.length - 1];
    var path = [].concat.apply([], trail.map(function (s) { return Object.keys(s.picks).map(function (d) { return { dim: d, value: s.picks[d] }; }); }));
    page.body = SH.touchScope(h`
      ${scope.all ? '' : h`<div style="margin-bottom:10px">${ui.inlineNotice({ tone: 'info', icon: 'Info', body: h`Akun ini hanya melihat data ${scope.names.join(', ') || 'outlet yang ditugaskan'}.` })}</div>`}
      ${notes.length ? h`<div role="status" data-bi-explore-notes style="margin-bottom:10px">${ui.inlineNotice({ tone: 'warn', body: h`${notes.map(function (n) { return h`<div>${n}</div>`; })}` })}</div>` : ''}
      ${pickersHtml(st, f)}
      <div role="status" aria-live="polite" data-bi-explore-summary style="font-size:11.5px;color:var(--text-300);margin:0 0 10px;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center">
        <span><b style="color:var(--text-200)">Model:</b> ${f.ds.name}</span>
        <span><b style="color:var(--text-200)">Baris:</b> ${view.row ? SH.dimName(B, view.row) : '—'}</span>
        <span><b style="color:var(--text-200)">Kolom:</b> ${view.col ? SH.dimName(B, view.col) : 'tanpa kolom'}</span>
        <span><b style="color:var(--text-200)">Metrik:</b> ${view.measures.length}</span>
        <span><b style="color:var(--text-200)">Filter:</b> ${Object.keys(view.filters).length + emptySlicers.length}</span>
      </div>
      <div data-bi-explore-trail>${SH.drillTrail(B, path, last && !(last.row in last.picks) && view.col || view.row)}</div>
      ${results}`);
    draw(page);
    SH.mountCards(el, B, specs, mounts, function () { return disposed; }, function (d) { destroys.push(d); });
    var again = key && (el.querySelector(key) || el.querySelector('[data-bi-card-action="drill-up"]') || el.querySelector('[data-bi-explore-row]'));
    if (again) again.focus({ preventScroll: true });
    // Halaman bisa selesai dimuat sesudah pengguna pindah; alamat halaman lain tidak boleh ditimpa.
    replaceUrl(B.exploreParams(view));
  }
  function replaceUrl(params) {
    if (/^#\/esthink-bi-explore(\?|$)/.test(location.hash)) history.replaceState({ exploreTrail: trail }, '', '#/esthink-bi-explore?' + new URLSearchParams(params));
  }

  // ── kejadian ──────────────────────────────────────────────────────────────
  function onClick(e) {
    var hit = function (sel) { return e.target.closest(sel); }, b;
    if (hit('[data-explore-back]')) { resetView(); render(); return; }
    if ((b = hit('[data-bi-step]'))) {
      var id = b.dataset.biStep;
      App.navigate(id, ['esthink-bi-question', 'esthink-bi-metric', 'esthink-bi-prep'].includes(id) && B.studioTable(studio.get(), selection) ? selection : {});
      return;
    }
    if (hit('[data-bi-explore-export]')) { exportCsv(); return; }
    if ((b = hit('[data-bi-explore-save]'))) { openSave(b.getAttribute('data-bi-explore-save')); return; }
    if (hit('[data-bi-card-action="drill-up"]')) { up(); return; }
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
      } else if (is('[data-bi-explore-row]')) view.row = value;
      else if (is('[data-bi-explore-col]')) view.col = value || null;
      else if (is('[data-bi-explore-measure]')) view.measures[0] = value;
      else if (is('[data-bi-explore-measure-at]')) view.measures[+t.getAttribute('data-bi-explore-measure-at')] = value;
      else if (is('[data-bi-explore-measure-add]')) view.measures.push(value);
      else if (is('[data-bi-explore-site]')) setFilter(shown.ds.siteDim, value);
      else if (is('[data-bi-extra]')) setFilter(t.getAttribute('data-bi-extra'), value);
      else if (is('[data-bi-add-slicer]')) emptySlicers.push(value);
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
