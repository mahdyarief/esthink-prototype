// pipeline-canvas.js — kanvas Data Prep: susun langkah, lihat pengaruhnya,
// uji, terbitkan, dan jalankan pipeline. Hitungan dan aturan ada di lib/biPipeline.js (P)
// dan lib/biWarehouse.js (W); berkas ini hanya menggambar dan meneruskan perubahan.
import '../../../../src/lib/format.js';
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;
  // Simbol yang sama dengan shared/bi-studio.js, supaya dua layar tidak terpasang di wadah yang sama.
  var CLEANUP = Symbol.for('esthink.studio.cleanup');
  var NODE_W = 138, NODE_H = 60, GAP_X = 28, GAP_Y = 14, PAD = 12;
  var PREVIEW_ROWS = 8;
  var SCHEDULES = ['Manual', 'Setiap jam', 'Setiap hari 03:00', 'Saat data baru masuk'];
  var MODES = [['ganti', 'Ganti seluruh isi'], ['tambah', 'Tambah baris baru'], ['upsert', 'Tambah atau perbarui']];
  var OPS = [['=', 'sama dengan'], ['!=', 'tidak sama dengan'], ['>', 'lebih dari'], ['<', 'kurang dari'], ['antara', 'antara'], ['berisi', 'berisi teks'], ['kosong', 'kosong'], ['terisi', 'terisi']];
  var FNS = [['sum', 'Jumlahkan'], ['avg', 'Rata-rata'], ['min', 'Terkecil'], ['max', 'Terbesar'], ['count', 'Hitung baris'], ['distinct', 'Hitung nilai unik']];
  var FMTS = [['', 'Tanpa format'], ['int', 'Angka'], ['idr', 'Rupiah'], ['pct', 'Persen']];
  var RULES = [['tidakKosong', 'Kolom tidak kosong'], ['unik', 'Kunci unik'], ['master', 'Ada di master outlet'], ['rentang', 'Rentang nilai'], ['jumlahBaris', 'Jumlah baris'], ['semuaSumber', 'Semua sumber masuk']];
  var ACTS = [['hentikan', 'Hentikan'], ['peringatkan', 'Peringatkan']];
  var RULE_INIT = { tidakKosong: { col: '' }, unik: { cols: [] }, master: { col: '' }, rentang: { col: '', min: '', max: '' }, jumlahBaris: { min: 1, max: '' }, semuaSumber: {} };
  var ITEM_INIT = {
    conds: { col: '', op: '=', val: '' }, cols: { col: '', type: 'number' }, pairs: ['', ''], on: { left: '', right: '' },
    by: { col: '', as: '' }, aggs: { fn: 'sum', col: '', as: '', label: '', fmt: 'int' }, rules: { rule: 'tidakKosong', col: '', act: 'hentikan' }
  };
  var DEAD = ['down', 'tunnel', 'timeout'];

  (function injectCss() {
    if (document.getElementById('bi-flow-css')) return;
    var s = document.createElement('style');
    s.id = 'bi-flow-css';
    s.textContent =
      '      .bi-flow-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}' +
      '.bi-flow-cols{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(320px,1fr);gap:10px;align-items:start;margin-top:10px}' +
      '.bi-flow-box{position:relative;overflow-x:auto;background:radial-gradient(var(--border-base) 1px,transparent 1px) 0 0/16px 16px}' +
      '.bi-node{display:flex;flex-direction:column;justify-content:center;gap:3px;text-align:left;padding:6px 8px;border:1px solid var(--border-base);border-radius:8px;background:var(--bg-elevated);color:var(--text-100);cursor:pointer;min-width:0}' +
      '.bi-flow-box .bi-node{position:absolute;width:' + NODE_W + 'px;height:' + NODE_H + 'px}' +
      '.bi-flow-add{position:absolute;display:grid;place-items:center;width:24px;height:24px;padding:0;border:1px solid var(--cyan);border-radius:50%;background:var(--bg-elevated);color:var(--cyan);cursor:pointer}' +
      '.bi-node[data-state=galat]{border-color:var(--down)}.bi-node[data-state=peringatan]{border-color:var(--warn)}' +
      '.bi-node[aria-pressed=true]{border-color:var(--cyan);box-shadow:0 0 0 1px var(--cyan)}' +
      '.bi-node:focus-visible,.bi-flow-add:focus-visible,.bi-upload-btn:focus-within{outline:2px solid var(--cyan);outline-offset:2px}' +
      '.bi-node b{display:flex;gap:6px;align-items:center;font-size:11.5px;font-weight:600;min-width:0}.bi-node b span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.bi-node small{display:flex;gap:4px;align-items:center;font-size:11.5px;color:var(--text-300)}' +
      '.bi-flow-f{display:block;min-width:0;font-size:11px;color:var(--text-300)}.bi-flow-f>.input,.bi-flow-f>.select{display:block;width:100%;margin-top:4px}' +
      '.bi-flow-c{display:flex;gap:8px;align-items:flex-start;font-size:12px;color:var(--text-200);padding:3px 0}.bi-flow-c input{width:16px;height:16px;flex:none;margin-top:1px}' +
      '.bi-flow-g{display:grid;gap:10px}.bi-flow-g fieldset{border:0;padding:0;margin:0;min-width:0}.bi-flow-g legend{font-size:11px;color:var(--text-300);padding:0;margin-bottom:4px}' +
      '.bi-flow-item{display:flex;gap:6px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--border-dim)}.bi-flow-item>div{flex:1;min-width:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;align-items:end}' +
      '.bi-flow-item>[data-bi-node-del-item]{margin-top:20px}' +
      '.bi-flow-checks{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:0 10px;overflow-wrap:anywhere}' +
      '.bi-flow-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:minmax(0,1fr);gap:8px}.bi-flow-list .bi-node{width:100%;min-height:56px}' +
      '@media(max-width:1023px){.bi-flow-cols{grid-template-columns:minmax(0,1fr)}}' +
      '@media(max-width:600px){.bi-flow .select,.bi-flow .input,.bi-flow-row>*,.bi-flow button,.bi-flow a[class*=btn]{min-height:44px}.bi-flow-row>.select{width:100%}}';
    document.head.appendChild(s);
  })();

  var num = App.libSync('lib/format.js').num;
  var contentOf = function (p) { return JSON.stringify([p.name, p.schedule, p.nodes, p.target]); };
  var firstLayer = function (schemas) { return schemas.filter(function (s) { return s !== 'raw'; })[0] || ''; };
  var tableName = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '') || 'tabel_baru'; };

  function mount(el, ctx) {
    if (el[CLEANUP]) el[CLEANUP]();
    var B = ctx.B, W = ctx.W, P = ctx.P, SH = ctx.SH;
    var KIND = Object.fromEntries(P.KINDS.map(function (k) { return [k.kind, k]; }));
    var media = window.matchMedia('(max-width:' + (B.PREP_MIN_WIDTH - 1) + 'px)');
    var suppress = false, destroyed = false, timer = 0, pointerDown = false, waiting = false, focusNext = '', newSource = { connId: '', table: '' };
    var newName = '', newNameError = false, oldName = null; // oldName terisi selama nama sedang diganti
    var scope = scopeKey();
    var work = null, savedText = '', nodeId = null, calc = null, notice = null, tested = false;
    var studio = SH.createStudio(B, function () { if (!suppress) { calc = null; if (work && !dirty()) reload(); schedule(); } });
    var upload = window.__datasetUpload.create({ B: B, P: P, update: update, render: render, allowed: allowed });
    var params = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1]));
    var wanted = params.pipe;

    // ── Pembantu ──────────────────────────────────────────────────────────────
    function scopeKey() { return JSON.stringify(B.currentAccountInfo()); }
    function allowed(action) { return !!B.can(action); }
    function editable() { return allowed('prep.edit') && !media.matches; }
    function quiet(fn) { suppress = true; try { return fn(); } finally { suppress = false; } }
    function update(fn) { return quiet(function () { return studio.update(fn) !== false; }); }
    function say(tone, text, link) { notice = { tone: tone, text: text, link: link }; }
    function nodeOf(id) { return work.nodes.find(function (n) { return n.id === id; }); }
    function targetNode() { return work.nodes.find(function (n) { return n.kind === 'target'; }); }
    function dirty() { return !!work && contentOf(work) !== savedText; }

    // ── Salinan kerja ─────────────────────────────────────────────────────────
    function load(id) {
      var list = P.pipelinesOf(studio.get());
      work = App.clone(list.find(function (p) { return p.id === id; }) || list[0]);
      savedText = contentOf(work); calc = null; nodeId = null; tested = false; oldName = null;
    }
    function reload() { var keep = nodeId, was = oldName; load(work.id); nodeId = keep; oldName = was; }
    function change(fn) { var next = App.clone(work); fn(next); setWork(next); }
    function setWork(next) { work = next; calc = null; notice = null; tested = false; }
    /** Simpan ke akun, lalu catat jumlah pipeline untuk kuota organisasi. */
    function persist(fn) {
      if (!update(fn)) return false;
      var q = quiet(function () { return W.setPipelineCount(P.pipelinesOf(studio.get()).length); });
      if (!q.ok) ui.toast('error', 'Pemakaian kuota pipeline belum tercatat. ' + q.reason);
      return true;
    }
    function saveWork() {
      if (!persist(function (s) { return P.savePipeline(s, work); })) {
        say('down', 'Draf gagal disimpan. Penyimpanan penuh atau tidak tersedia. Perubahan masih ada di layar ini.');
        return false;
      }
      reload();
      return true;
    }
    /** Simpan otomatis saat berpindah. Hanya untuk akun yang membuat perubahannya. */
    function autosave() {
      if (!dirty() || scope !== scopeKey() || !allowed('prep.edit')) return true;
      if (!work.name.trim()) work.name = JSON.parse(savedText)[0];
      return saveWork();
    }
    function nameMissing() {
      if (work.name.trim()) return false;
      say('down', 'Nama pipeline wajib diisi.'); if (oldName == null) oldName = JSON.parse(savedText)[0]; focusNext = '[data-bi-prep-name]';
      return true;
    }

    // ── Hitungan ──────────────────────────────────────────────────────────────
    function calcNow() {
      if (calc) return calc;
      var st = studio.get(), res = P.runPipelineGraph(st, work), nodes = Object.assign({}, res.nodes);
      // Langkah yang belum terhubung ke tujuan tetap dihitung supaya pratinjaunya ada.
      work.nodes.forEach(function (n) { if (!nodes[n.id]) nodes = Object.assign({}, P.runPipelineGraph(st, work, { untilNode: n.id }).nodes, nodes); });
      calc = { res: res, nodes: nodes, issues: P.validate(st, work), info: {}, at: {} };
      work.nodes.forEach(infoOf);
      layout();
      return calc;
    }
    function infoOf(n) {
      if (calc.info[n.id]) return calc.info[n.id];
      var r = calc.nodes[n.id], ups = n.inputs.map(nodeOf).filter(Boolean).map(infoOf);
      var own = calc.issues.filter(function (i) { return i.nodeId === n.id; }), isSource = n.kind === 'source';
      var waits = ups.some(function (u) { return u.stops; });
      var bad = own.some(function (i) { return i.level === 'galat'; }) || (r.error && !(isSource && calc.res.status !== 'Gagal'));
      return (calc.info[n.id] = {
        r: r, own: own, waits: waits, stops: waits || (!isSource && !!r.error),
        depth: ups.length ? 1 + Math.max.apply(null, ups.map(function (u) { return u.depth; })) : 0,
        state: bad ? 'galat' : own.length || r.error || r.warnings.length ? 'peringatan' : 'ok',
        text: waits ? 'Belum dihitung' : r.error ? (isSource ? (!n.config.table ? 'Belum diatur' : DEAD.indexOf((sourceInfo(n.config.connId) || {}).sim) >= 0 ? 'Tidak terbaca' : 'Belum terisi') : n.kind === 'check' && r.in ? 'Dihentikan' : 'Perlu diperbaiki')
          : r.rejected ? num(r.rejected) + ' ditolak' : r.removed ? num(r.removed) + ' dibuang' : num(r.out) + ' baris'
      });
    }
    function layout() {
      var cols = [];
      work.nodes.forEach(function (n) { var d = calc.info[n.id].depth; (cols[d] = cols[d] || []).push(n); });
      var tall = Math.max.apply(null, cols.map(function (c) { return c.length; }));
      cols.forEach(function (c, x) {
        c.forEach(function (n, y) { calc.at[n.id] = { x: PAD + x * (NODE_W + GAP_X), y: PAD + (y + (tall - c.length) / 2) * (NODE_H + GAP_Y) }; });
      });
      calc.order = [].concat.apply([], cols);
      calc.w = 2 * PAD + cols.length * (NODE_W + GAP_X); // GAP_X terakhir: tempat tombol +
      calc.h = 2 * PAD + tall * (NODE_H + GAP_Y) - GAP_Y;
    }
    /** Langkah bermasalah pertama; bila tidak ada, langkah yang masuk ke Tujuan. */
    function startNode() {
      var bad = calcNow().order.find(function (n) { return calc.info[n.id].state === 'galat'; });
      return bad ? bad.id : nodeOf(targetNode().inputs[0]) ? targetNode().inputs[0] : targetNode().id;
    }

    // ── Nama langkah dan sumber ───────────────────────────────────────────────
    function sourceInfo(connId) { return (studio.get().sources || []).concat(W.targets()).find(function (s) { return s.id === connId; }); }
    function baseTitle(n) {
      if (n.kind === 'target') return (work.target.connId !== 'esthink' && work.target.table) || 'Tujuan';
      if (n.kind !== 'source' || !n.config.table) return KIND[n.kind].label;
      return P.sourceName(studio.get(), n.config);
    }
    function titleOf(n) {
      var base = baseTitle(n), same = work.nodes.filter(function (x) { return baseTitle(x) === base; });
      return same.length > 1 ? base + ' ' + (same.indexOf(n) + 1) : base;
    }
    /** Katalog sumber, ditambah tabel yang akan ditulis pipeline lain milik akun ini. */
    function catalog(cfg) {
      var out = P.sourceCatalog(studio.get());
      var add = function (connId, table) {
        var conn = out.find(function (c) { return c.connId === connId; });
        if (!conn) { var s = sourceInfo(connId); conn = { connId: connId, name: s ? s.name : connId, sim: (s && s.sim) || 'ok', tables: [] }; out.push(conn); }
        if (table && !conn.tables.some(function (t) { return t.table === table; })) conn.tables.push({ table: table, label: table + ' (belum terisi)', columns: [] });
      };
      P.pipelinesOf(studio.get()).forEach(function (p) { if (p.id !== work.id && p.target.connId !== 'esthink' && p.target.layer) add(p.target.connId, p.target.layer + '.' + p.target.table); });
      if (cfg.connId) add(cfg.connId, cfg.table);
      return out;
    }

    // ── Kontrol ───────────────────────────────────────────────────────────────
    function options(list, value) { return list.map(function (o) { return h`<option value="${o[0]}"${String(o[0]) === String(value == null ? '' : value) ? ' selected' : ''}${o[2] ? ' disabled' : ''}>${o[1]}</option>`; }); }
    /** attr = nama atribut bila bukan jalur config. */
    function select(label, path, value, list, attr) {
      return h`<label class="bi-flow-f">${label}<select class="select" ${App.raw(attr || 'data-bi-node-field')}="${path}">${options(list, value)}</select></label>`;
    }
    function text(label, path, value, opt) {
      var o = opt || {};
      return h`<label class="bi-flow-f">${label}<input class="input" type="${o.type || 'text'}"${o.type === 'number' ? ' min=1' : ''} ${App.raw(o.attr || 'data-bi-node-field')}="${path}" value="${value == null ? '' : value}" placeholder="${o.hint || ''}" autocomplete="off"></label>`;
    }
    function check(label, path, on, opt) {
      var o = opt || {};
      return h`<label class="bi-flow-c"><input type="checkbox" class="input" ${App.raw(o.attr || 'data-bi-node-field')}="${path}"${o.value != null ? h` value="${o.value}"` : ''}${on ? ' checked' : ''}${o.off ? ' disabled' : ''}><span>${label}${o.note ? h`<span style="display:block;font-size:11px;color:var(--text-300)">${o.note}</span>` : ''}</span></label>`;
    }
    function colText(c) { return c.label && c.label !== c.name ? c.label + ' (' + c.name + ')' : c.name; }
    function colList(cols, value, empty) {
      var out = [['', empty || 'Pilih kolom']].concat(cols.map(function (c) { return [c.name, colText(c)]; }));
      return value && !cols.some(function (c) { return c.name === value; }) ? out.concat([[value, value + ' (tidak ada di data)']]) : out;
    }
    /** Centang beberapa kolom. Kolom terpilih yang sudah hilang tetap tampil supaya bisa dilepas. */
    function colChecks(legend, path, chosen, cols, attr) {
      var gone = chosen.filter(function (k) { return !cols.some(function (c) { return c.name === k; }); }).map(function (k) { return { name: k, label: k, gone: true }; });
      return h`<fieldset><legend>${legend}</legend><div class="bi-flow-checks">${cols.concat(gone).map(function (c) {
        return check(c.gone ? c.name + ' (tidak ada di data)' : colText(c), path, chosen.indexOf(c.name) >= 0, { value: c.name, attr: attr });
      })}</div></fieldset>`;
    }
    function items(legend, path, list, addLabel, row) {
      return h`<fieldset><legend>${legend}</legend>${list.map(function (x, i) {
        return h`<div class="bi-flow-item"><div>${row(x, path + '.' + i)}</div><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-node-del-item="${path}.${i}" aria-label="Hapus ${addLabel} ${i + 1}">${App.icon('Trash2', 12)}</button></div>`;
      })}<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-node-add-item="${path}">${App.icon('Plus', 12)} Tambah ${addLabel}</button></fieldset>`;
    }
    var note = function (t) { return h`<div style="font-size:11.5px;color:var(--text-300)">${t}</div>`; };

    /** Pilihan koneksi dan tabel, untuk sumber di alur dan sumber yang akan ditambah. */
    function sourceSelects(c, cat, connAttr, tableAttr) {
      var conn = cat.find(function (x) { return x.connId === c.connId; });
      return [
        select('Koneksi', 'connId', c.connId, [['', 'Pilih koneksi']].concat(cat.map(function (x) { return [x.connId, x.name + (DEAD.indexOf(x.sim) >= 0 ? ' (tidak terbaca)' : '')]; })), connAttr),
        select('Tabel', 'table', c.table, [['', 'Pilih tabel']].concat(conn ? conn.tables.map(function (t) { return [t.table, t.label]; }) : []), tableAttr)];
    }
    /** Tabel terpilih otomatis bila koneksinya hanya punya satu. */
    function onlyTable(c) {
      var conn = catalog(c).find(function (x) { return x.connId === c.connId; });
      return conn && conn.tables.length === 1 ? conn.tables[0].table : '';
    }

    // ── Pengaturan per langkah ────────────────────────────────────────────────
    var FORM = {
      source: function (c) {
        var cat = catalog(c), conn = cat.find(function (x) { return x.connId === c.connId; });
        var table = conn && conn.tables.find(function (t) { return t.table === c.table; }), pii = table ? table.columns.filter(function (x) { return x.pii; }) : [];
        var why = rawBlocked(c);
        return [
          sourceSelects(c, cat),
          pii.length ? h`<div data-bi-node-pii style="font-size:12px">${pii.map(function (x) { return h`<div style="display:flex;gap:6px;align-items:center">${App.icon('ShieldCheck', 13, { style: 'color:var(--up);flex:none' })}<span><b>${x.name}</b>: data pribadi, dihapus sebelum disimpan</span></div>`; })}</div>` : '',
          check('Simpan salinan asli ke Raw', 'saveRaw', c.saveRaw && !why, { off: !!why, note: why || 'Kolom data pribadi tetap dihapus lebih dulu.' }),
          c.saveRaw && !why ? text('Masa simpan Raw (hari)', 'rawDays', c.rawDays, { type: 'number' }) : ''
        ];
      },
      filter: function (c, cols) {
        return [
          c.conds.length > 1 ? select('Baris disimpan bila', 'logic', c.logic, [['dan', 'Semua kondisi terpenuhi'], ['atau', 'Salah satu kondisi terpenuhi']]) : '',
          items('Kondisi', 'conds', c.conds, 'kondisi', function (x, p) {
            return [select('Kolom', p + '.col', x.col, colList(cols, x.col)), select('Operator', p + '.op', x.op, OPS),
              x.op === 'kosong' || x.op === 'terisi' ? '' : text(x.op === 'antara' ? 'Dari' : 'Nilai', p + '.val', x.val),
              x.op === 'antara' ? text('Sampai', p + '.val2', x.val2) : ''];
          })];
      },
      columns: function (c, cols) {
        return [colChecks('Kolom yang disimpan', 'keep', c.keep.map(function (k) { return k.col; }), cols),
          c.keep.length ? h`<fieldset><legend>Nama baru</legend><div class="bi-flow-g">${c.keep.map(function (k, i) { return text(k.col, 'keep.' + i + '.as', k.as, { hint: k.col }); })}</div></fieldset>` : ''];
      },
      cast: function (c, cols) {
        return [items('Kolom', 'cols', c.cols, 'kolom', function (x, p) { return [select('Kolom', p + '.col', x.col, colList(cols, x.col)), select('Tipe baru', p + '.type', x.type, B.COLUMN_TYPES)]; }),
          select('Bila nilai tidak sesuai', 'onError', c.onError, [['tolak', 'Tolak baris'], ['kosong', 'Kosongkan nilai']])];
      },
      clean: function (c, cols) {
        return [colChecks('Kolom teks', 'cols', c.cols, cols.filter(function (x) { return x.type === 'text'; })), check('Buang spasi di awal dan akhir', 'trim', c.trim),
          select('Huruf', 'letter', c.letter, [['', 'Biarkan'], ['atas', 'Huruf besar'], ['bawah', 'Huruf kecil']]), note('Karakter yang tidak terlihat selalu dibuang.')];
      },
      dedup: function (c, cols) {
        return [colChecks('Baris dianggap sama bila kolom ini sama', 'keys', c.keys, cols),
          select('Urutkan menurut', 'order', c.order, colList(cols, c.order, 'Urutan masuk')),
          select('Baris yang disimpan', 'keep', c.keep, [['terakhir', 'Yang terbaru'], ['pertama', 'Yang pertama']])];
      },
      fill: function (c, cols) {
        return [select('Kolom', 'col', c.col, colList(cols, c.col)), select('Isi dengan', 'how', c.how, [['nilai', 'Nilai tertentu'], ['nol', 'Nol'], ['sebelumnya', 'Nilai baris sebelumnya']]),
          c.how === 'nilai' ? text('Nilai pengganti', 'value', c.value) : ''];
      },
      map: function (c, cols) {
        return [select('Kolom kode', 'col', c.col, colList(cols, c.col)), text('Simpan ke kolom', 'as', c.as, { hint: c.col || 'kolom yang sama' }),
          items('Pasangan kode', 'pairs', c.pairs, 'pasangan', function (x, p) { return [text('Dari', p + '.0', x[0]), text('Menjadi', p + '.1', x[1])]; }),
          select('Kode di luar daftar', 'onMiss', c.onMiss, [['tolak', 'Tolak baris'], ['default', 'Isi nilai bawaan']]), c.onMiss === 'default' ? text('Nilai bawaan', 'value', c.value) : ''];
      },
      join: function (c, cols, n) {
        var side = function (i) { return cols.filter(function (x) { return x.input === i; }); }, names = n.inputs.map(function (i) { return titleOf(nodeOf(i)); });
        return [note('Kiri: ' + (names[0] || 'belum dipilih') + '. Kanan: ' + (names[1] || 'belum dipilih') + '.'),
          select('Jenis', 'type', c.type, [['left', 'Left: semua baris kiri'], ['inner', 'Inner: hanya yang cocok']]),
          items('Kolom kunci', 'on', c.on, 'kunci', function (x, p) { return [select('Kiri', p + '.left', x.left, colList(side(0), x.left)), select('Kanan', p + '.right', x.right, colList(side(1), x.right))]; })];
      },
      union: function (c) { return [text('Nama kolom asal baris', 'tag', c.tag, { hint: 'kosongkan bila tidak perlu' }), note('Kolom dipasangkan menurut nama.')]; },
      aggregate: function (c, cols) {
        return [items('Kelompokkan menurut', 'by', c.by, 'kelompok', function (x, p) { return [select('Kolom', p + '.col', x.col, colList(cols, x.col)), text('Nama kolom hasil', p + '.as', x.as, { hint: x.col })]; }),
          items('Perhitungan', 'aggs', c.aggs, 'perhitungan', function (x, p) {
            return [select('Hitungan', p + '.fn', x.fn, FNS), x.fn === 'count' ? h`<span></span>` : select('Kolom', p + '.col', x.col, colList(cols, x.col)),
              text('Nama kolom hasil', p + '.as', x.as), text('Label', p + '.label', x.label, { hint: x.as }), select('Format', p + '.fmt', x.fmt, FMTS)];
          })];
      },
      derive: function (c, cols) {
        return [text('Nama kolom baru', 'as', c.as), select('Kolom pertama', 'a', c.a, colList(cols, c.a)), select('Operasi', 'op', c.op, [['+', 'ditambah'], ['-', 'dikurangi'], ['*', 'dikali'], ['/', 'dibagi']]),
          check('Pakai angka tetap', 'bIsNumber', c.bIsNumber), c.bIsNumber ? text('Angka', 'b', c.b) : select('Kolom kedua', 'b', c.b, colList(cols, c.b))];
      },
      site: function (c, cols) {
        var org = c.mode === 'organisasi';
        return [org ? '' : select('Kolom outlet', 'col', c.col, colList(cols, c.col)),
          check('Data ini berisi data tingkat organisasi, bukan per outlet.', 'mode', org), org ? '' : note('Kode atau nama outlet dicocokkan ke master outlet. Baris yang tidak dikenal ditolak.')];
      },
      check: function (c, cols) {
        return [items('Aturan', 'rules', c.rules, 'aturan', function (x, p) {
          return [select('Aturan', p + '.rule', x.rule, RULES), select('Bila tidak lolos', p + '.act', x.act, ACTS),
            'col' in x ? select('Kolom', p + '.col', x.col, colList(cols, x.col)) : '',
            x.cols ? h`<div style="grid-column:1/-1">${colChecks('Kolom kunci', p + '.cols', x.cols, cols)}</div>` : '',
            'min' in x || 'max' in x ? [text('Minimal', p + '.min', x.min), text('Maksimal', p + '.max', x.max, { hint: 'tanpa batas' })] : ''];
        }), note('Hentikan: run berhenti dan tabel tujuan tidak berubah. Peringatkan: run lanjut dengan catatan.')];
      },
      target: function (_c, cols) {
        var T = work.target, opts = W.targetOptions(), cur = opts.find(function (o) { return o.connId === T.connId; }), off = opts.filter(function (o) { return o.disabled; });
        return [
          select('Simpan ke', '', T.connId, opts.map(function (o) { return [o.connId, o.name + (o.disabled ? ' (' + o.reason + ')' : ''), o.disabled]; }), 'data-bi-target-conn'),
          off.length ? h`<div data-bi-target-blocked style="font-size:12px;color:var(--text-200)">${off.map(function (o) { return h`<div>${o.name}: ${o.reason}.</div>`; })}<a href="#/esthink-sources" style="color:var(--cyan)">Buka Data Source</a></div>` : '',
          T.connId === 'esthink' ? text('Nama dataset', '', T.table, { attr: 'data-bi-target-table' }) : [
            select('Lapisan', '', T.layer, ((cur && cur.schemas) || [T.layer]).filter(function (s) { return s !== 'raw'; }).map(function (s) { return [s, W.LAYER_LABEL[s] || s]; }), 'data-bi-target-layer'),
            text('Nama tabel', '', T.table, { attr: 'data-bi-target-table' }),
            select('Cara tulis', '', T.mode, MODES, 'data-bi-target-mode'),
            colChecks('Kolom kunci' + (T.mode === 'ganti' ? ' (opsional)' : ''), '', T.keys || [], cols, 'data-bi-target-keys')],
          text('Satu baris mewakili', '', T.grain, { attr: 'data-bi-target-grain', hint: 'contoh: per outlet per hari' })];
      }
    };
    function rawBlocked(c) {
      if (work.target.connId === 'esthink') return 'Hanya tersedia bila tujuan pipeline adalah DB Analitik.';
      var t = W.targets().find(function (x) { return x.id === work.target.connId; });
      if (W.targets().some(function (x) { return x.id === c.connId; })) return 'Tabel ini sudah berada di DB Analitik.';
      return t && t.schemas.indexOf('raw') < 0 ? t.name + ' tidak mengizinkan skema Raw.' : '';
    }
    function inputsHtml(n) {
      if (n.kind === 'source') return '';
      var k = KIND[n.kind], others = calc.order.filter(function (x) { return x !== n && x.kind !== 'target'; });
      return h`<fieldset><legend>Masukan dari${k.max > 1 ? ' (' + k.min + (k.max > k.min ? ' sampai ' + k.max : '') + ')' : ''}</legend>${others.length ? others.map(function (x) {
        var on = n.inputs.indexOf(x.id) >= 0, r = on ? { ok: true } : P.setInputs(work, n.id, k.max === 1 ? [x.id] : n.inputs.concat([x.id]));
        return check(titleOf(x), x.id, on, { attr: 'data-bi-node-input', off: !r.ok, note: r.ok ? '' : r.reason });
      }) : note('Belum ada langkah lain. Tambah sumber lebih dulu.')}</fieldset>`;
    }
    function panelHtml(n) {
      return ui.sectionCard({
        title: n.kind === 'target' ? 'Tujuan' : KIND[n.kind].label, sub: titleOf(n) !== KIND[n.kind].label ? titleOf(n) : '',
        actions: n.kind === 'target' ? '' : h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-prep-delstep="${n.id}" style="color:var(--down)">${App.icon('Trash2', 12)} Hapus langkah</button>`,
        body: h`<div data-bi-node-panel="${n.id}" class="bi-flow-g">${FORM[n.kind](n.config, P.columnsAt(studio.get(), work, n.id), n)}${inputsHtml(n)}</div>`
      });
    }

    // ── Gambar ────────────────────────────────────────────────────────────────
    function stateIcon(state) { return state === 'galat' ? App.icon('XCircle', 12, { style: 'color:var(--down);flex:none' }) : state === 'peringatan' ? App.icon('AlertTriangle', 12, { style: 'color:var(--warn);flex:none' }) : ''; }
    function nodeButton(n, at) {
      var i = calc.info[n.id], from = n.inputs.map(nodeOf).filter(Boolean).map(titleOf).join(', '), r = i.r;
      var label = titleOf(n) + ', ' + KIND[n.kind].label + ', ' + i.text + (i.state === 'ok' ? '' : ', ' + i.state) + (from ? ', masukan dari ' + from : '');
      return h`<button type="button" class="bi-node" data-bi-node="${n.id}" data-kind="${n.kind}" data-state="${i.state}" aria-pressed="${n.id === nodeId ? 'true' : 'false'}" aria-label="${label}" title="${titleOf(n)}"${at ? h` style="left:${at.x}px;top:${at.y}px"` : ''}>
        <b>${App.icon(KIND[n.kind].icon, 13, { style: 'color:var(--cyan);flex:none' })}<span>${titleOf(n)}</span></b>
        <small data-bi-node-in="${r.in}" data-bi-node-out="${r.out}" data-bi-node-rejected="${r.rejected}">${stateIcon(i.state)}${i.text}</small></button>`;
    }
    function canAddAfter(n) { return editable() && n.kind !== 'target'; }
    /** Tombol + menempati celah antarkolom, jadi tidak menutup kotak mana pun. */
    function addButton(n, at) {
      return canAddAfter(n) ? h`<button type="button" class="bi-flow-add" popovertarget="bi-prep-add" data-bi-prep-menu="add" aria-label="Tambah langkah setelah ${titleOf(n)}" title="Tambah langkah" style="left:${at.x + NODE_W + (GAP_X - 24) / 2}px;top:${at.y + (NODE_H - 24) / 2}px">${App.icon('Plus', 14)}</button>` : '';
    }
    function canvasHtml() {
      var at = calc.at, lines = [];
      work.nodes.forEach(function (n) {
        n.inputs.forEach(function (id) {
          if (!at[id]) return;
          var x1 = at[id].x + NODE_W, y1 = at[id].y + NODE_H / 2, x2 = at[n.id].x - 5, y2 = at[n.id].y + NODE_H / 2, m = (x1 + x2) / 2;
          lines.push(h`<path d="M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}" marker-end="url(#bi-flow-arrow)"/>`);
        });
      });
      return h`<div class="card" style="padding:0;overflow:hidden"><div class="bi-flow-box" data-bi-canvas-flow role="group" aria-label="Alur pipeline ${work.name}"><div style="position:relative;width:${calc.w}px;height:${calc.h}px">
        <svg width="${calc.w}" height="${calc.h}" aria-hidden="true" style="position:absolute;inset:0;fill:none;stroke:var(--text-300);stroke-width:1.5"><defs><marker id="bi-flow-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8Z" style="fill:var(--text-300);stroke:none"/></marker></defs>${lines}</svg>
        ${calc.order.map(function (n) { return [nodeButton(n, at[n.id]), n.id === nodeId ? addButton(n, at[n.id]) : '']; })}</div></div>${emptyHtml()}</div>`;
    }
    function emptyHtml() {
      return work.nodes.length > 1 ? '' : h`<div data-bi-flow-empty>${ui.emptyState({ icon: 'Database', title: 'Belum ada sumber', hint: media.matches ? 'Susun alur di layar yang lebih lebar.' : editable() ? 'Klik Tambah sumber untuk memulai.' : '' })}</div>`;
    }
    function checksHtml(list) {
      return h`<ul data-bi-prep-checks style="list-style:none;margin:8px 0 0;padding:0;font-size:12px;display:grid;gap:4px">${list.map(function (c) {
        return h`<li style="display:flex;gap:6px;align-items:flex-start">${c.ok ? App.icon('CheckCircle2', 13, { style: 'color:var(--up);flex:none;margin-top:2px' }) : stateIcon(c.act === 'hentikan' ? 'galat' : 'peringatan')}<span>${c.ok ? 'Lolos' : c.act === 'hentikan' ? 'Hentikan' : 'Peringatan'} · ${c.text.replace(/: lolos$/, '')}</span></li>`;
      })}</ul>`;
    }
    function cell(v) { return v == null || v === '' ? '—' : typeof v === 'number' ? v.toLocaleString('id-ID') : String(v); }
    function previewHtml(n) {
      var i = calc.info[n.id], r = i.r, reasons = Object.keys(r.reasons), checks = calc.res.checks.filter(function (c) { return c.nodeId === n.id; });
      // Masalah yang sudah tertulis di kotak masalah tidak diulang di sini.
      var listed = function (t) { return calc.issues.some(function (x) { return x.text === t; }); };
      var error = r.error && !listed(r.error) && n.inputs.length >= KIND[n.kind].min ? r.error : '';
      var count = function (label, v) { return h`<span>${label} <b style="color:var(--text-100)">${v}</b></span>`; };
      return ui.sectionCard({
        title: 'Pratinjau setelah ' + titleOf(n),
        body: h`<div data-bi-node-preview="${n.id}">
          <div style="display:flex;gap:4px 16px;flex-wrap:wrap;font-size:12px;color:var(--text-300)">${n.kind === 'source' ? '' : count('Masuk', num(r.in))}${count('Keluar', num(r.out))}${count('Dibuang', num(r.removed))}${count('Ditolak', num(r.rejected))}</div>
          ${reasons.length ? h`<ul data-bi-node-reasons style="margin:8px 0 0;padding-left:18px;font-size:12px">${reasons.map(function (k) { return h`<li>${k}: ${num(r.reasons[k])} baris</li>`; })}</ul>` : ''}
          ${r.dropped.length ? h`<div style="font-size:12px;margin-top:8px">Kolom data pribadi dihapus sebelum disimpan: ${r.dropped.join(', ')}</div>` : ''}
          ${error ? h`<div role="alert" style="font-size:12px;color:var(--down);margin-top:8px">${error}</div>` : ''}
          ${i.waits ? h`<div style="font-size:12px;margin-top:8px">Belum dihitung karena langkah sebelumnya berhenti.</div>` : ''}
          ${r.warnings.filter(function (w) { return !listed(w); }).map(function (w) { return h`<div style="font-size:12px;margin-top:8px;display:flex;gap:6px">${stateIcon('peringatan')}<span>${w}</span></div>`; })}
          ${checks.length ? checksHtml(checks) : ''}
          ${r.sample.length ? h`<div style="overflow-x:auto;margin-top:10px"><table class="table dtable"><thead><tr>${r.columns.map(function (c) { return h`<th>${c.label}</th>`; })}</tr></thead><tbody>${r.sample.slice(0, PREVIEW_ROWS).map(function (row) {
            return h`<tr>${r.columns.map(function (c) { return h`<td style="font-family:var(--font-mono);font-size:11.5px;white-space:nowrap">${cell(row[c.name])}</td>`; })}</tr>`;
          })}</tbody></table></div>${r.out > PREVIEW_ROWS ? note(PREVIEW_ROWS + ' dari ' + num(r.out) + ' baris') : ''}` : r.error || i.waits ? '' : h`<div style="font-size:12px;margin-top:10px;color:var(--text-300)">Tidak ada baris yang keluar dari langkah ini.</div>`}
        </div>`
      });
    }
    function issueLine(i) { return h`<div style="display:flex;gap:6px;font-size:12px;align-items:flex-start">${stateIcon(i.level)}<span><b>${i.level === 'galat' ? 'Galat' : 'Peringatan'}:</b> ${i.text}</span></div>`; }
    function issuesHtml() {
      var list = calc.issues;
      if (!list.length) return '';
      var bad = list.filter(function (i) { return i.level === 'galat'; }).length;
      return h`<div data-bi-prep-issues style="margin-bottom:12px;padding:10px 12px;border:1px solid var(--border-base);border-left:3px solid ${bad ? 'var(--down)' : 'var(--warn)'};border-radius:var(--radius);background:var(--bg-elevated)">
        <div style="font-size:12px;font-weight:600;margin-bottom:4px">${bad ? bad + ' galat harus diperbaiki sebelum terbit' : list.length + ' peringatan'}</div>
        <ul style="list-style:none;margin:0;padding:0;display:grid;gap:4px">${list.map(function (i, at) {
          var n = i.nodeId && nodeOf(i.nodeId);
          return h`<li style="display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap">${issueLine(i)}${i.fix && editable() ? button('data-bi-issue-fix="' + at + '"' + (i.fix.type === 'source' ? ' popovertarget="bi-prep-source"' : ''), i.fix.type === 'connect' ? 'Link2' : 'Plus', i.fix.label) : ''}${n ? h`<button type="button" data-bi-issue-node="${n.id}" style="font-size:12px;color:var(--cyan);background:none;border:0;padding:0;cursor:pointer;text-decoration:underline">Buka ${titleOf(n)}</button>` : ''}</li>`;
        })}</ul></div>`;
    }
    function statusText(withOutput) {
      var v = work.version, draft = dirty() || work.status !== 'Terbit', res = calcNow().res;
      return [draft ? 'Draf' : 'Terbit', v ? (draft ? 'versi terbit ' : 'versi ') + v : 'belum pernah terbit', work.schedule]
        .concat(withOutput ? [num(res.rows.length) + ' baris keluaran', res.span ? B.periodLabel(res.inputRange) : 'tanpa tanggal'] : [])
        .concat(dirty() ? ['perubahan belum disimpan'] : []).join(' · ');
    }
    function damageHtml() {
      var text = W.damageNotice();
      return text ? h`<div data-bi-prep-damage style="margin-bottom:12px">${ui.inlineNotice({ tone: 'warn', body: text })}</div>` : '';
    }
    function monitorUrl() {
      var latest = (studio.get().pipelineRuns || []).findLast(r => r.pipeId === work.id);
      return '#/esthink-bi-pipeline?' + new URLSearchParams({ pipe: work.id, ...(latest && { run: latest.id }) });
    }
    function noticeHtml() {
      if (!notice) return '';
      var tone = { up: ['CheckCircle2', 'var(--up)'], down: ['XCircle', 'var(--down)'], warn: ['AlertTriangle', 'var(--warn)'] }[notice.tone];
      return h`<div role="${notice.tone === 'down' ? 'alert' : 'status'}" data-bi-prep-notice="${notice.tone}"${notice.link ? h` data-bi-prep-run-notice` : ''} style="font-size:12px;margin-bottom:12px;padding:9px 12px;border:1px solid var(--border-base);border-left:3px solid ${tone[1]};border-radius:var(--radius);background:var(--bg-elevated)">
        <div style="display:flex;gap:8px;align-items:flex-start">${App.icon(tone[0], 14, { style: 'color:' + tone[1] + ';flex:none;margin-top:2px' })}<div>${[].concat(notice.text).map(function (t) { return h`<div>${t}</div>`; })}${notice.link ? h`<a href="${notice.link.href}" style="color:var(--cyan)">${notice.link.text}</a>` : ''}</div></div>
        ${tested && calc.res.checks.length ? checksHtml(calc.res.checks) : ''}</div>`;
    }
    function button(attr, ic, label, variant) { var v = variant || 'outline'; return h`<button type="button" class="btn-sm-${v}" data-variant="${v}" data-size="sm" ${App.raw(attr)}>${App.icon(ic, 12)} ${label}</button>`; }
    /** Menu memakai popover bawaan browser: Esc dan klik di luar menutupnya. */
    function menuButton(id, ic, label) { return button('popovertarget="bi-prep-' + id + '" data-bi-prep-menu="' + id + '"', ic, label); }
    function menu(id, title, body) {
      return h`<div popover id="bi-prep-${id}" role="dialog" aria-label="${title}" style="margin:auto;padding:14px;width:min(420px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:var(--bg-elevated);color:var(--text-100);border:1px solid var(--border-base);border-radius:10px;box-shadow:var(--shadow-lg)"><div style="font-size:13px;font-weight:700;margin-bottom:10px">${title}</div>${body}</div>`;
    }
    function menuList(list) { return h`<div style="display:grid;gap:4px;justify-items:start">${list}</div>`; }
    function closeMenu(t) { var pop = t.closest('[popover]'); if (pop && pop.matches(':popover-open')) pop.hidePopover(); }
    function addMenu(n) {
      var opt = P.stepOptions(studio.get(), work, n.id), muted = 'font-size:11px;color:var(--text-300)';
      var item = function (x) {
        return h`<div>${button('data-bi-prep-addstep="' + x.kind + '"' + (x.withId ? ' data-bi-with="' + x.withId + '"' : '') + (x.disabled ? ' disabled' : ''), KIND[x.kind].icon, x.label, 'ghost')}${x.reason ? h`<div style="${muted};padding-left:10px">${x.reason}</div>` : ''}</div>`;
      };
      var group = function (name, list, attr) { return h`<div role="group" aria-label="${name}" ${App.raw(attr || '')}><div style="${muted};margin-bottom:4px">${name}</div>${menuList(list.map(item))}</div>`; };
      return menu('add', 'Tambah langkah setelah ' + titleOf(n), h`${opt.suggested.length ? group('Disarankan', opt.suggested, 'data-bi-prep-suggested style="margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid var(--border-dim)"') : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px">${opt.groups.map(function (g) { return group(g.group, g.items); })}</div>`);
    }
    function sourceMenu() {
      return menu('source', 'Tambah sumber', h`<div class="bi-flow-g">${sourceSelects(newSource, catalog(newSource), 'data-bi-prep-source-conn', 'data-bi-prep-source-table')}
        <div>${button('data-bi-prep-addsource' + (newSource.table ? '' : ' disabled'), 'Plus', 'Tambahkan')}</div></div>`);
    }
    function outputSelection() {
      var ds = studio.get().datasets.find(d => d.pipelineId === work.id);
      if (!ds || dirty() || work.status !== 'Terbit' || ds.pipelineVersion !== work.version) return null;
      return B.studioTable(studio.get(), { source: ds.sourceId, table: ds.tables[0] });
    }
    function view() {
      var output = outputSelection();
      var can = allowed('prep.edit'), edit = editable(), small = media.matches, pipes = P.pipelinesOf(studio.get()), n = nodeOf(nodeId);
      return ui.esthinkPage({
        title: 'Data Prep', domain: 'Analytics Studio',
        subtitle: 'Gabungkan, bersihkan, dan ringkas data tanpa kode. Koneksi dan run di prototipe ini adalah simulasi.',
        body: h`<div class="bi-flow">${SH.stepBar()}
          ${output ? h`<div class="bi-flow-row" style="margin-bottom:12px">Hasil terakhir · ${work.name} ${SH.tableActions(output, true)}</div>` : ''}
          <div class="bi-flow-row">${edit && oldName != null ? h`<input class="input" type="text" aria-label="Nama pipeline" data-bi-prep-name value="${work.name}" placeholder="Nama pipeline" autocomplete="off" style="width:280px;max-width:100%">${button('data-bi-prep-rename-done', 'Check', 'Selesai')}`
              : h`<select aria-label="Pilih pipeline" data-bi-prep-pipe class="select">${options(pipes.map(function (p) { return [p.id, p.id === work.id ? work.name : p.name]; }), work.id)}</select>${edit ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-prep-rename aria-label="Ganti nama pipeline" title="Ganti nama pipeline">${App.icon('Pencil', 14)}</button>` : ''}`}
            ${edit ? menuButton('settings', 'Calendar', 'Jadwal') : ''}
            <div class="bi-flow-row" style="margin:0 0 0 auto">${edit ? button('data-bi-prep-save', 'Save', 'Simpan draf') : ''}${can ? button('data-bi-prep-test', 'ListChecks', 'Uji coba') : ''}${can ? button('data-bi-prep-publish style="color:var(--cyan);border-color:var(--cyan)"', 'Send', 'Terbitkan') : ''}
            ${can ? h`<button type="button" class="btn-sm" data-bi-prep-run${work.published ? '' : ' disabled aria-describedby=bi-run-why'}>${App.icon('Play', 12)} Jalankan</button>` : ''}</div></div>
          ${can && !work.published ? h`<div id="bi-run-why" style="font-size:12px;color:var(--text-300);text-align:right;margin:-4px 0 8px">Terbitkan dulu sebelum menjalankan.</div>` : ''}
          <div class="bi-flow-row"><div data-bi-prep-version style="font-size:12px;color:var(--text-300);margin-right:auto">${statusText(can)}</div>
            ${edit ? menuButton('new', 'Plus', 'Pipeline baru') : ''}${menuButton('data', 'Upload', 'Unggah data')}
            <a href="${monitorUrl()}" data-bi-prep-to-monitor style="font-size:12px;color:var(--cyan);display:inline-flex;align-items:center;gap:4px">Pipeline Monitor ${App.icon('ArrowRight', 12)}</a></div>
          ${edit ? [menu('settings', 'Jadwal pipeline', h`<div class="bi-prep-settings bi-flow-g">${select('Jadwal', '', work.schedule, SCHEDULES.map(function (s) { return [s, s]; }), 'data-bi-prep-schedule')}</div>`),
            menu('new', 'Pipeline baru', h`<div style="margin-bottom:10px">${text('Nama pipeline', '', newName, { attr: 'data-bi-prep-newname', hint: 'contoh: Penjualan harian cabang' })}${newNameError ? h`<div role="alert" data-bi-prep-newname-error style="font-size:12px;color:var(--down);margin-top:4px">Isi nama dulu.</div>` : note('Templat memakai nama bawaannya bila dikosongkan.')}</div>${menuList([button('data-bi-prep-new', 'Plus', 'Mulai kosong', 'ghost')].concat(P.TEMPLATES.filter(function (t) { return t.id !== 'kosong'; }).map(function (t) { return button('data-bi-prep-from="' + t.id + '"', 'Copy', 'Templat: ' + t.name, 'ghost'); })).concat(canSample() ? [button('data-bi-prep-sample', 'LayoutDashboard', 'Contoh jadi: 3 cabang sampai dashboard', 'ghost')] : []))}`)] : ''}
          ${menu('data', 'Unggah data', menuList(upload.controlsHtml()))}
          ${small ? h`<div data-bi-flow-narrow style="font-size:12px;color:var(--text-300);margin-bottom:12px">${B.PREP_WIDTH_HINT}</div>` : ''}
          ${damageHtml()}${noticeHtml()}${upload.resultHtml()}${issuesHtml()}
          ${edit ? [h`<div class="bi-flow-row">${menuButton('source', 'Database', 'Tambah sumber')}${n.kind === 'target' && work.nodes.length > 1 ? h`<span style="font-size:12px;color:var(--text-300)">Pilih langkah untuk menambah langkah setelahnya.</span>` : ''}</div>`, sourceMenu(), canAddAfter(n) ? addMenu(n) : ''] : ''}
          ${small ? h`<ol class="bi-flow-list" data-bi-flow-list aria-label="Langkah pipeline">${calc.order.map(function (x) { return h`<li>${nodeButton(x)}${x === n ? h`<div style="margin-top:8px">${previewHtml(x)}</div>` : ''}</li>`; })}</ol>${emptyHtml()}`
            : h`${canvasHtml()}${edit ? h`<div class="bi-flow-cols"><div>${previewHtml(n)}</div><div>${panelHtml(n)}</div></div>` : h`<div style="margin-top:10px">${previewHtml(n)}</div>`}`}
        </div>`
      });
    }

    /** Pemilih untuk kontrol yang sama setelah digambar ulang. */
    function keyOf(a) {
      if (!a || !el.contains(a)) return '';
      return Array.from(a.attributes).filter(function (x) { return x.name.indexOf('data-bi-') === 0 || (x.name === 'value' && a.type === 'checkbox'); })
        .map(function (x) { return '[' + x.name + '="' + CSS.escape(x.value) + '"]'; }).join('');
    }
    function render() {
      if (destroyed) return;
      clearTimeout(timer); timer = 0; waiting = false;
      if (scope !== scopeKey()) { scope = scopeKey(); work = null; notice = null; newSource = { connId: '', table: '' }; }
      if (!SH.guardPage(el, 'prep.view', B)) return;
      if (!work && params.source && allowed('prep.edit') && !wanted) {
        var initial = P.fromSelection(studio.get(), params);
        if (!initial || !persist(s => P.savePipeline(s, initial))) {
          el.innerHTML = String(ui.emptyState({ title: 'Tabel tidak tersedia atau draf gagal disimpan.', action: h`<a class="btn-sm" href="#/esthink-sources">Data Source</a>` }));
          return;
        }
        wanted = initial.id;
        history.replaceState(history.state, '', '#/esthink-bi-prep?pipe=' + encodeURIComponent(wanted));
        say('up', 'Tabel ' + params.table + ' siap. Periksa pratinjau, terbitkan alur, lalu jalankan untuk memakai hasilnya.');
      }
      if (!work) load(wanted);
      if (params.cast && editable() && work.id === wanted) {
        // Router bisa memasang halaman dua kali untuk satu tautan, jadi pesan ini juga berlaku bila langkahnya sudah ada.
        var names = params.cast.split(','), fixed = P.castToNumber(studio.get(), work, names);
        delete params.cast;
        if (fixed.nodeId) { setWork(fixed.pipeline); nodeId = fixed.nodeId; }
        else nodeId = (work.nodes.find(function (n) { return n.kind === 'cast' && n.config.cols.some(function (c) { return names.indexOf(c.col) >= 0; }); }) || {}).id;
        say('up', dirty() || work.status !== 'Terbit' ? 'Kolom ' + names.join(', ') + ' diubah menjadi angka. Periksa pratinjau, lalu Terbitkan dan Jalankan.'
          : 'Kolom ' + names.join(', ') + ' sudah angka di alur ini. Jalankan supaya model ikut berubah.');
      }
      calcNow();
      if (!nodeOf(nodeId)) nodeId = startNode();
      var a = document.activeElement, had = el.contains(a), key = keyOf(a), caret = null;
      try { caret = [a.selectionStart, a.selectionEnd]; } catch (e) { /* bukan kolom teks */ }
      var box = el.querySelector('[data-bi-canvas-flow]'), left = box ? box.scrollLeft : 0;
      var opened = el.querySelector('[popover]:popover-open');
      el.innerHTML = String(view());
      var focusEl = focusNext && el.querySelector(focusNext);
      var pop = (focusEl && focusEl.closest('[popover]')) || (opened && el.querySelector('#' + opened.id));
      if (pop) {
        pop.showPopover();
        // Dibuka lewat kode, popover tidak tahu pemicunya: kembalikan fokus sendiri saat ditutup.
        pop.addEventListener('toggle', function (e) {
          var b = e.newState === 'closed' && (document.activeElement === document.body || pop.contains(document.activeElement)) && el.querySelector('[popovertarget="' + pop.id + '"]');
          if (b) b.focus();
        });
      }
      box = el.querySelector('[data-bi-canvas-flow]');
      if (box) {
        var x = calc.at[nodeId].x;
        box.scrollLeft = x < left ? x - PAD : x + NODE_W + GAP_X > left + box.clientWidth ? x + NODE_W + GAP_X + PAD - box.clientWidth : left;
      }
      if (had) {
        var same = !focusNext && key ? el.querySelector(key) : null;
        var to = (focusNext && el.querySelector(focusNext)) || same || el.querySelector('[data-bi-node="' + CSS.escape(nodeId) + '"]');
        if (to) to.focus({ preventScroll: true });
        if (same && caret && caret[0] != null) { try { same.setSelectionRange(caret[0], caret[1]); } catch (e) { /* tipe tanpa kursor */ } }
      }
      focusNext = '';
    }
    /** Gambar ulang setelah fokus selesai berpindah. */
    function schedule() { clearTimeout(timer); timer = setTimeout(render, 0); }

    // ── Tindakan ──────────────────────────────────────────────────────────────
    function create(template) {
      var name = newName.trim();
      newNameError = template === 'kosong' && !name;
      if (newNameError) { focusNext = '[data-bi-prep-newname]'; return; }
      if (!autosave()) return;
      var p = P.fromTemplate(template);
      if (name) rename(p, name);
      if (!persist(function (s) { return P.savePipeline(s, p); })) { say('down', 'Pipeline gagal dibuat. Penyimpanan penuh atau tidak tersedia.'); return; }
      load(p.id); newName = '';
      say('up', 'Pipeline "' + p.name + '" dibuat sebagai draf.');
      if (template !== 'kosong') App.success('studio-flow-created');
    }
    function canSample() { return editable() && B.can('metric.create') && B.can('dashboard.create'); }
    /** Contoh jadi: pipeline tiga cabang dijalankan sampai model, metrik turunan dan dashboard terbit. Yang sudah ada tidak ditimpa. */
    function createSample() {
      if (!canSample() || !autosave()) return;
      var p = P.fromTemplate('contoh-cabang'), key = p.id.slice(3), dashId = 'dash-' + key, calcId = 'm-' + key;
      var fail = function (why) { say('down', 'Contoh belum selesai dibuat. ' + why); };
      var has = function (list, id) { return (studio.get()[list] || []).some(function (x) { return x.id === id; }); };
      var model = function () { return (studio.get().datasets || []).find(function (d) { return d.pipelineId === p.id; }); };
      if (!P.pipelinesOf(studio.get()).some(function (x) { return x.id === p.id; })) {
        var pub = P.publish(P.savePipeline(studio.get(), p), p.id);
        if (!pub.ok) return fail(pub.reason);
        if (!persist(function () { return pub.state; })) return fail('Penyimpanan penuh atau tidak tersedia.');
      }
      load(p.id);
      if (!model()) {
        var ran = quiet(function () { return P.runPublished(studio, p.id, { trigger: 'Manual' }); });
        if (!ran.ok) return fail(ran.reason);
      }
      if (!has('dashboards', dashId)) {
        var st = studio.get(), ds = model(), col = function (n) { return ds.modelColumns.find(function (c) { return c.name === n; }) || {}; };
        var rev = col('pendapatan').measureId, trx = col('transaksi').measureId, item = col('item').measureId, branch = col('cabang').dimId, cat = col('kategori').dimId;
        if (!rev || !trx || !item || !branch || !cat) return fail('Kolom model "' + ds.name + '" sudah berubah dari contoh.');
        var at = SH.nowText(), me = SH.currentEmail(), calcs = [];
        if (!has('calcs', calcId)) {
          var m = { id: calcId, label: 'Nilai per transaksi cabang', a: rev, op: '/', b: trx, scale: 1, fmt: 'idr', status: 'Draft', owner: SH.currentAuthName(), createdBy: me, custom: true, version: 1, history: [{ at: at, from: '—', to: 'Draft', by: me, note: 'Metrik dibuat' }] };
          m.desc = SH.calcText(m, function (id) { return (st.measures.find(function (x) { return x.id === id; }) || { label: id }).label; });
          calcs = [m];
        }
        var V = B.visual, desc = { sort: 'desc' };
        var dash = B.publishDraft(Object.assign(SH.blankReport(B, st, ds.id), { id: dashId, ownerEmail: me }), {
          name: 'Penjualan 3 Cabang (contoh)', slicers: ['outlet', 'tanggal', branch],
          visuals: [V('kpi', 'Pendapatan', [], [rev], [], 3, 1), V('kpi', 'Transaksi', [], [trx], [], 3, 1), V('kpi', 'Nilai per transaksi', [], [calcId], [], 3, 1), V('kpi', 'Item terjual', [], [item], [], 3, 1),
            V('line', 'Pendapatan harian per cabang', ['tanggal'], [rev], [branch], 8, 2), V('donut', 'Pendapatan per cabang', [branch], [rev], [], 4, 2),
            V('hbar', 'Pendapatan per outlet', ['outlet'], [rev], [], 6, 2, desc), V('bar', 'Pendapatan per kategori', [cat], [rev], [], 6, 2, desc),
            V('table', 'Ringkasan per cabang', [branch], [rev, trx, calcId, item], [], 12, 2, desc)]
        }, { at: at, by: SH.currentAuthName(), note: 'Contoh dibuat dari Data Prep' });
        if (!persist(function (s) { return Object.assign({}, s, { calcs: s.calcs.concat(calcs), dashboards: s.dashboards.concat([dash]) }); })) return fail('Penyimpanan penuh atau tidak tersedia.');
      }
      say('up', 'Contoh siap: pipeline "' + work.name + '", modelnya, metrik "Nilai per transaksi cabang", dan dashboard.', { href: '#/esthink-bi-dash?open=' + encodeURIComponent(dashId), text: 'Buka dashboard' });
    }
    function saveDraft() {
      if (!dirty()) { say('up', 'Tidak ada perubahan yang perlu disimpan.'); return; }
      if (!nameMissing() && saveWork()) say('up', 'Draf disimpan.' + (work.published ? ' Jadwal dan Jalankan tetap memakai versi terbit ' + work.version + '.' : ''));
    }
    function publish() {
      if (nameMissing()) return;
      if (!dirty() && work.status === 'Terbit') { say('up', 'Tidak ada perubahan. Versi ' + work.version + ' sudah terbit.'); return; }
      var r = P.publish(P.savePipeline(studio.get(), work), work.id);
      if (!r.ok) {
        var first = r.issues.find(function (i) { return i.level === 'galat' && i.nodeId; });
        calc = null; if (first) nodeId = first.nodeId;
        say('down', 'Belum bisa diterbitkan. ' + r.reason);
        return;
      }
      if (!persist(function () { return r.state; })) { say('down', 'Gagal diterbitkan. Penyimpanan penuh atau tidak tersedia. Versi sebelumnya tidak berubah.'); return; }
      reload();
      say('up', 'Versi ' + work.version + ' terbit. Jadwal dan Jalankan memakai versi ini.');
      App.success('studio-flow-published');
    }
    function test() {
      calc = null;
      var r = calcNow().res, kept = ' Tabel tujuan tidak diubah.';
      tested = true;
      if (r.status === 'Gagal') { nodeId = startNode(); say('down', 'Uji coba berhenti: ' + r.error + kept); return; }
      say(r.status === 'Sebagian' ? 'warn' : 'up', ['Uji coba selesai.' + kept, num(r.sources.reduce(function (a, s) { return a + s.rows; }, 0)) + ' baris dibaca, ' + num(r.rows.length) + ' baris keluar, ' + num(r.nodes && Object.values(r.nodes).reduce(function (a, x) { return a + x.rejected; }, 0)) + ' ditolak.']);
      App.success('studio-flow-tested');
    }
    function run() {
      if (!work.published) return;
      var old = dirty() || work.status !== 'Terbit';
      var r = quiet(function () { return P.runPublished(studio, work.id, { trigger: 'Manual' }); });
      calc = null; tested = false;
      if (!dirty()) reload();
      var modelName = function (x) { return ((studio.get().datasets || []).find(function (d) { return d.id === x.datasetId; }) || { name: x.pipe }).name; };
      var lines = r.runs.map(function (x) {
        if (x.status === 'Gagal') return 'Run "' + x.pipe + '" gagal: ' + x.error + ' Data lama dipertahankan.';
        return 'Pipeline "' + x.pipe + '" dijalankan · ' + num(x.output) + ' baris keluaran ' + (x.datasetId ? 'menjadi model "' + modelName(x) + '"' : 'ditulis ke ' + x.target.connName + ', ' + x.target.layer + '.' + x.target.table)
          + (x.rej ? ' · ' + num(x.rej) + ' ditolak' : '') + ' · ' + x.status + ' (simulasi).';
      });
      if (!r.runs.length) lines.push('Tidak dijalankan. ' + r.reason);
      else if (old) lines.push('Memakai versi terbit ' + work.version + '; draf belum ikut.');
      r.skipped.forEach(function (x) { lines.push('Pipeline "' + x.name + '" tidak ikut berjalan: ' + x.reason); });
      var worst = r.ok ? (r.skipped.length || r.runs.some(function (x) { return x.status !== 'Sukses'; }) ? 'warn' : 'up') : 'down';
      say(worst, lines, r.runs.length ? { href: monitorUrl(), text: 'Lihat di Pipeline Monitor' } : null);
      if (r.ok) { ui.toast('success', 'Pipeline "' + r.runs[0].pipe + '" dijalankan · ' + r.runs.length + ' baris eksekusi ditambahkan ke Pipeline Monitor'); App.success('studio-prep-run'); }
      else ui.toast('error', 'Run tidak berhasil.');
      if (r.runs.some(function (x) { return x.status !== 'Gagal'; })) App.success('studio-flow-ran');
    }
    function addSource() {
      if (!newSource.table) return;
      var r = P.addSource(work, newSource);
      setWork(r.pipeline); nodeId = r.nodeId;
      newSource = { connId: '', table: '' }; focusNode();
    }
    function focusNode() { focusNext = '[data-bi-node="' + CSS.escape(nodeId) + '"]'; }
    function fixIssue(i) {
      var issue = calcNow().issues[i];
      if (!issue || !issue.fix) return;
      var r = P.applyFix(studio.get(), work, issue.fix);
      if (!r.nodeId) { say('down', 'Perbaikan ini tidak bisa diterapkan. Atur lewat "Masukan dari".'); return; }
      setWork(r.pipeline); nodeId = r.nodeId; focusNode();
    }
    function addStep(kind, withId) {
      var r = P.addNode(work, kind, nodeId, withId);
      if (!r.nodeId) { say('down', 'Langkah ini tidak bisa ditambahkan di sini.'); return; }
      setWork(P.pairOutletKeys(studio.get(), r.pipeline, r.nodeId)); nodeId = r.nodeId;
      if (kind === 'filter') App.success('studio-prep-step-added');
    }
    function delStep(id) {
      var gone = nodeOf(id);
      if (!gone || gone.kind === 'target') return;
      var next = gone.inputs[0] || targetNode().id;
      setWork(P.removeNode(work, id)); nodeId = next; focusNode();
    }
    function setInput(id, on) {
      var n = nodeOf(nodeId), max = KIND[n.kind].max;
      var r = P.setInputs(work, nodeId, on ? (max === 1 ? [id] : n.inputs.concat([id])) : n.inputs.filter(function (x) { return x !== id; }));
      if (r.ok) setWork(on ? P.pairOutletKeys(studio.get(), r.pipeline, nodeId) : r.pipeline); else say('down', r.reason);
    }

    // ── Isian ─────────────────────────────────────────────────────────────────
    /** Angka tetap angka, supaya isi yang dikembalikan sama tidak dianggap berubah. */
    function typed(old, v) { return typeof old === 'number' && v.trim() !== '' && isFinite(Number(v)) ? Number(v) : v; }
    function toggle(list, value, on, cols, get) {
      var rest = list.filter(function (x) { return get(x) !== value; }), pos = function (x) { var i = cols.findIndex(function (c) { return c.name === get(x); }); return i < 0 ? 999 : i; };
      return on === null ? rest : rest.concat([on]).sort(function (a, b) { return pos(a) - pos(b); });
    }
    function setField(t) {
      var path = t.getAttribute('data-bi-node-field').split('.'), last = path.pop(), n = nodeOf(nodeId), kind = n.kind;
      var cols = P.columnsAt(studio.get(), work, nodeId);
      change(function (p) {
        var c = p.nodes.find(function (x) { return x.id === nodeId; }).config;
        var at = path.reduce(function (o, k) { return o[k]; }, c), old = at[last];
        if (t.type === 'checkbox') {
          if (Array.isArray(old)) {
            var obj = kind === 'columns';
            at[last] = toggle(old, t.value, t.checked ? (obj ? { col: t.value, as: '' } : t.value) : null, cols, function (x) { return obj ? x.col : x; });
          } else if (kind === 'site') c.mode = t.checked ? 'organisasi' : 'outlet';
          else { at[last] = t.checked; if (last === 'bIsNumber') c.b = ''; }
          return;
        }
        at[last] = typed(old, t.value);
        if (kind === 'source' && last === 'connId') { c.table = ''; c.table = onlyTable(c); }
        if (last === 'rule') path.reduce(function (o, k, i) { if (i === path.length - 1) o[k] = Object.assign({ rule: t.value }, App.clone(RULE_INIT[t.value]), { act: at.act }); return o[k]; }, c);
        // Nama hasil mengikuti kolomnya selama belum diisi sendiri.
        if (kind === 'aggregate' && last === 'col' && (!at.as || at.as === old)) at.as = t.value;
        if (kind === 'aggregate' && last === 'fn' && t.value === 'count') { at.col = ''; at.as = at.as || 'jumlah_baris'; }
      });
    }
    function setTarget(t) {
      var cols = P.columnsAt(studio.get(), work, nodeId);
      change(function (p) {
        var T = p.target;
        if (t.matches('[data-bi-target-conn]')) {
          var opt = W.targetOptions().find(function (o) { return o.connId === t.value; });
          if (!opt || opt.disabled) return;
          var toDb = opt.connId !== 'esthink', fromDb = T.connId !== 'esthink';
          Object.assign(T, { connId: opt.connId, layer: toDb ? (fromDb && opt.schemas.indexOf(T.layer) >= 0 ? T.layer : firstLayer(opt.schemas)) : '' });
          if (toDb !== fromDb) Object.assign(T, { table: toDb ? tableName(p.name) : p.name, mode: 'ganti', keys: [] });
          // Raw aktif bawaan untuk DB Analitik dan tidak ada untuk Dataset ESTHINK.
          if (!toDb || !fromDb) p.nodes.forEach(function (n) { if (n.kind === 'source') n.config.saveRaw = toDb && opt.schemas.indexOf('raw') >= 0 && !W.targets().some(function (x) { return x.id === n.config.connId; }); });
        } else if (t.matches('[data-bi-target-keys]')) T.keys = toggle(T.keys || [], t.value, t.checked ? t.value : null, cols, function (x) { return x; });
        else if (t.matches('[data-bi-target-layer]')) T.layer = t.value;
        else if (t.matches('[data-bi-target-mode]')) T.mode = t.value;
        else if (t.matches('[data-bi-target-table]')) T.table = t.value;
        else T.grain = t.value;
      });
    }
    /** Nama hasil mengikuti nama pipeline selama belum diisi sendiri. Tabel di database berhenti mengikuti setelah pernah terbit. */
    function rename(p, v) {
      var T = p.target, isDb = T.connId !== 'esthink', from = isDb ? tableName : String;
      if (T.table === from(p.name) && !(isDb && p.published)) T.table = from(v);
      p.name = v;
    }
    function endRename(keep) {
      if (keep && nameMissing()) return;
      if (!keep) { var back = oldName; change(function (p) { rename(p, back); }); }
      oldName = null; focusNext = '[data-bi-prep-rename]';
    }
    /** Mengubah salinan kerja; true bila elemen ini sebuah isian pipeline. */
    function edit(t) {
      var hit = t.matches('[data-bi-prep-name]') ? function () { change(function (p) { rename(p, t.value); }); }
        : t.matches('[data-bi-prep-newname]') ? function () { newName = t.value; newNameError = false; }
        : t.matches('[data-bi-prep-schedule]') ? function () { change(function (p) { p.schedule = t.value; }); }
        : t.matches('[data-bi-prep-source-conn]') ? function () { newSource = { connId: t.value, table: '' }; newSource.table = onlyTable(newSource); }
        : t.matches('[data-bi-prep-source-table]') ? function () { newSource.table = t.value; }
        : t.matches('[data-bi-node-input]') ? function () { setInput(t.getAttribute('data-bi-node-input'), t.checked); }
        : t.matches('[data-bi-node-field]') ? function () { setField(t); }
        : t.matches('[data-bi-target-conn],[data-bi-target-layer],[data-bi-target-table],[data-bi-target-mode],[data-bi-target-keys],[data-bi-target-grain]') ? function () { setTarget(t); } : null;
      if (hit && editable()) hit();
      return !!hit;
    }
    var isText = function (t) { return t.tagName === 'INPUT' && (t.type === 'text' || t.type === 'number'); };

    // ── Kejadian ──────────────────────────────────────────────────────────────
    function onClick(e) {
      var t = e.target, hit = function (sel) { return t.closest(sel); }, b;
      if ((b = hit('[data-bi-step]'))) {
        var id = b.dataset.biStep;
        var context = id === 'esthink-bi-model' ? P.modelParams(studio.get(), work)
          : ['esthink-bi-metric', 'esthink-bi-question'].includes(id) && outputSelection();
        App.navigate(id, context || {}); return; }
      if (upload.onClick(e)) { closeMenu(t); return; }
      if ((b = hit('[data-bi-node],[data-bi-issue-node]'))) {
        nodeId = b.getAttribute('data-bi-node') || b.getAttribute('data-bi-issue-node');
        render(); App.success('studio-node-selected'); return;
      }
      var acts = [
        ['[data-bi-prep-test]', test], ['[data-bi-prep-run]', run],
        ['[data-bi-prep-save]', saveDraft, 1], ['[data-bi-prep-publish]', publish], ['[data-bi-prep-new]', function () { create('kosong'); }, 1],
        ['[data-bi-prep-sample]', createSample, 1],
        ['[data-bi-prep-from]', function (x) { create(x.getAttribute('data-bi-prep-from')); }, 1],
        ['[data-bi-prep-addstep]', function (x) { addStep(x.getAttribute('data-bi-prep-addstep'), x.getAttribute('data-bi-with') || undefined); }, 1],
        ['[data-bi-prep-addsource]', addSource, 1],
        ['[data-bi-prep-rename]', function () { oldName = work.name; focusNext = '[data-bi-prep-name]'; }, 1],
        ['[data-bi-prep-rename-done]', function () { endRename(true); }, 1],
        // Perbaikan "tambah sumber" membuka popover lewat popovertarget, tanpa gambar ulang.
        ['[data-bi-issue-fix]:not([popovertarget])', function (x) { fixIssue(+x.getAttribute('data-bi-issue-fix')); }, 1],
        ['[data-bi-prep-delstep]', function (x) { delStep(x.getAttribute('data-bi-prep-delstep')); }, 1],
        ['[data-bi-node-add-item]', function (x) {
          var path = x.getAttribute('data-bi-node-add-item'), at = nodeOf(nodeId).config[path].length;
          change(function (p) { p.nodes.find(function (n) { return n.id === nodeId; }).config[path].push(App.clone(ITEM_INIT[path])); });
          focusNext = '[data-bi-node-field^="' + path + '.' + at + '."]';
        }, 1],
        ['[data-bi-node-del-item]', function (x) {
          var path = x.getAttribute('data-bi-node-del-item').split('.');
          change(function (p) { p.nodes.find(function (n) { return n.id === nodeId; }).config[path[0]].splice(+path[1], 1); });
          focusNext = '[data-bi-node-add-item="' + path[0] + '"]';
        }, 1]
      ];
      for (var i = 0; i < acts.length; i++) {
        b = hit(acts[i][0]);
        if (!b) continue;
        closeMenu(b);
        if (acts[i][2] ? editable() : allowed('prep.edit')) { acts[i][1](b); render(); }
        return;
      }
    }
    function onChange(e) {
      var t = e.target;
      if (t.matches('[data-bi-prep-upload]')) closeMenu(t);
      if (upload.onChange(e)) return;
      if (t.matches('[data-bi-prep-pipe]')) {
        var id = t.value, name = work.name, changed = dirty();
        if (autosave()) { load(id); notice = null; if (changed) say('up', 'Perubahan pada "' + name + '" disimpan sebagai draf.'); }
        render(); return;
      }
      // Isi kolom teks sudah tercatat di onInput. Menggambar ulang di tengah klik akan membatalkan klik itu.
      if (isText(t)) { if (pointerDown) waiting = true; else schedule(); return; }
      if (edit(t)) schedule();
    }
    function onInput(e) { if (isText(e.target)) edit(e.target); }
    function onKey(e) {
      if (!e.target.matches('[data-bi-prep-name]') || e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
      e.preventDefault(); endRename(e.key === 'Enter'); render();
    }
    function onPointer(e) {
      pointerDown = e.type === 'pointerdown';
      if (!pointerDown && waiting) schedule();
    }
    /** Klik di luar halaman, misalnya menu Keluar: simpan selagi akunnya masih aktif. */
    function onOutside(e) { if (!el.contains(e.target) && dirty()) { autosave(); schedule(); } }
    var LISTEN = [[el, 'click', onClick], [el, 'change', onChange], [el, 'input', onInput], [el, 'keydown', onKey], [document, 'pointerdown', onPointer, true], [document, 'pointerup', onPointer, true],
      [document, 'pointercancel', onPointer, true], [document, 'click', onOutside, true], [window, 'pagehide', autosave], [media, 'change', render]];
    LISTEN.forEach(function (x) { x[0].addEventListener(x[1], x[2], x[3]); });
    el[CLEANUP] = dispose;
    render();
    return dispose;

    function dispose() {
      if (destroyed) return;
      autosave();
      destroyed = true;
      delete el[CLEANUP];
      clearTimeout(timer);
      upload.dispose(); studio.dispose();
      LISTEN.forEach(function (x) { x[0].removeEventListener(x[1], x[2], x[3]); });
    }
  }

  window.__pipelineCanvas = { mount: mount };
})();
