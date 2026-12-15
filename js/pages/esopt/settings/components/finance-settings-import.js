// Import Biaya Insiden helper: dialog ported from HEAD:src/components/ImportBiayaInsiden.jsx.
// Loaded by js/pages/esopt/settings/finance-settings.js via App.load (window.__financeImport).
window.__financeImport = (function () {
  var h = App.h;
  var icon = App.icon;
  var MAX_MB = 2;
  var COLS = [
    { key: 'code', label: 'No. Tiket', width: 14 },
    { key: 'amount', label: 'Biaya Pemulihan', width: 18 },
    { key: 'category', label: 'Kategori', width: 16 },
    { key: 'note', label: 'Catatan', width: 28 },
    { key: 'closed', label: 'Selesai', width: 13 },
    { key: 'asset', label: 'Aset', width: 22 },
    { key: 'title', label: 'Judul', width: 44 }
  ];
  function fmtSize(n) {
    return n < 1024 ? n + ' B' : n < 1024 * 1024 ? Math.round(n / 1024) + ' kB' : (n / 1048576).toFixed(1) + ' MB';
  }
  function idr(n) { return 'Rp ' + Number(n || 0).toLocaleString('id-ID'); }
  // Pecah satu baris CSV/TSV, menghormati tanda kutip.
  function splitLine(line) {
    var out = []; var cur = ''; var q = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ';' || c === ',' || c === '\t') { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out.map(function (s) { return s.trim(); });
  }
  var BOX = 'border:1px solid var(--border-base);border-radius:var(--radius);background:var(--bg-surface)';
  var TH = 'padding:9px 12px;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#fff;text-align:left;white-space:nowrap';
  var TD = 'padding:9px 12px;font-size:12px;border-bottom:1px solid var(--border-dim);white-space:nowrap';

  // opts: { XLSX, XLSXREAD, periodeLabel, rows, categories, onImport(list), onClose }
  function mount(container, opts) {
    var st = { file: null, fileName: '', fileSize: 0, busy: false, err: null, preview: null, drag: false };
    var isian = opts.rows.filter(function (r) { return r.status !== 'noasset'; });

    function unduhTemplate() {
      var bytes = opts.XLSX.buildWorkbook([
        {
          sheetName: 'Biaya Insiden',
          columns: COLS,
          rows: isian.map(function (r) {
            return {
              code: r.code, amount: '', category: '', note: '',
              closed: String(r.closedAt).slice(0, 10),
              asset: r.targetName || '', title: r.title || ''
            };
          })
        },
        {
          sheetName: 'Petunjuk',
          filter: false,
          columns: [{ key: 'k', label: 'Kolom', width: 20 }, { key: 'v', label: 'Cara mengisi', width: 76 }],
          rows: [
            { k: 'No. Tiket', v: 'Sudah terisi. Jangan diubah — nomor inilah yang dicocokkan saat import.' },
            { k: 'Biaya Pemulihan', v: 'Angka rupiah, mis. 3200000. Boleh pakai titik. Isi 0 bila insiden tidak berbiaya.' },
            { k: 'Kategori', v: opts.categories.join(' / ') + '. Kategori di luar daftar ini akan dibaca sebagai Lainnya.' },
            { k: 'Catatan', v: 'Opsional. Mis. nomor invoice atau nama vendor.' },
            { k: 'Selesai / Aset / Judul', v: 'Hanya keterangan agar mudah dikenali. Tidak ikut diimpor, boleh dibiarkan.' },
            { k: '', v: '' },
            { k: 'Catatan', v: 'Baris yang asetnya belum diisi di tiket tidak dapat dibebankan, jadi tidak ikut di lembar ini.' }
          ]
        }
      ]);
      var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'template-biaya-insiden-' + String(opts.periodeLabel).toLowerCase().replace(/\s+/g, '-') + '.xlsx';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    // Larik baris mentah -> baris pratinjau beserta alasan bila ditolak.
    function nilai(grid) {
      var byCode = {};
      opts.rows.forEach(function (r) { byCode[r.code] = r; });
      var out = [];
      grid.forEach(function (cells) {
        var code = String(cells[0] || '').trim();
        if (!code || /^no\.?\s*tiket$/i.test(code) || code.charAt(0) === '#') return;
        var r = byCode[code];
        var biaya = String(cells[1] == null ? '' : cells[1]).trim();
        var kat = String(cells[2] || '').trim();
        var note = String(cells[3] || '').trim();
        var n = Number(biaya.replace(/[^\d]/g, ''));
        var error = null;
        if (!r) error = 'nomor tiket tidak ada di periode ini';
        else if (r.status === 'noasset') error = 'aset belum diisi di tiket';
        else if (biaya === '') error = 'biaya pemulihan kosong';
        else if (!(n >= 0)) error = 'biaya bukan angka';
        var category = '—';
        if (!error) {
          category = 'Lainnya';
          for (var i = 0; i < opts.categories.length; i++) {
            if (opts.categories[i].toLowerCase() === kat.toLowerCase()) { category = opts.categories[i]; break; }
          }
        }
        out.push({
          no: out.length + 1, code: code,
          asset: (r && r.targetName) || '—', title: (r && r.title) || '—',
          amount: error ? null : n,
          category: category,
          note: note, err: error
        });
      });
      return out;
    }

    function ambil(f) {
      st.err = null; st.preview = null; st.file = null; st.fileName = ''; st.fileSize = 0;
      if (!f) { render(); return; }
      if (!/\.(xlsx|csv|txt)$/i.test(f.name)) { st.err = 'Format tidak didukung. Gunakan .xlsx atau .csv.'; render(); return; }
      if (f.size > MAX_MB * 1024 * 1024) { st.err = 'Ukuran berkas melebihi ' + MAX_MB + ' MB.'; render(); return; }
      st.file = f; st.fileName = f.name; st.fileSize = f.size; st.busy = true;
      render();
      var parsed;
      if (opts.XLSXREAD.isXlsx(f)) parsed = opts.XLSXREAD.readXLSX(f);
      else parsed = f.text().then(function (text) {
        return text.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(splitLine);
      });
      Promise.resolve(parsed).then(function (grid) {
        var hasil = nilai(grid);
        if (!hasil.length) { st.err = 'Tidak ada baris data yang terbaca di berkas ini.'; st.file = null; st.fileName = ''; }
        else st.preview = hasil;
      }).catch(function (e) {
        st.err = (e && e.message) || 'Berkas gagal dibaca.'; st.file = null; st.fileName = '';
      }).then(function () { st.busy = false; render(); });
    }

    function render() {
      var valid = (st.preview || []).filter(function (r) { return !r.err; });
      var invalid = (st.preview || []).filter(function (r) { return r.err; });
      var fileChip = st.file ? h`<div style="${BOX};padding:10px 14px;display:flex;align-items:center;gap:10px">${st.busy ? icon('Loader2', 16, { style: 'color:var(--cyan)' }) : icon('CheckCircle2', 16, { style: 'color:var(--up)' })}<span style="flex:1;font-size:13px">${st.fileName}</span><span style="font-size:11.5px;color:var(--text-300)">${fmtSize(st.fileSize)}</span><button type="button" class="btn-icon-ghost" aria-label="Hapus berkas" data-fimp-clear>${icon('Trash2', 15)}</button></div>` : '';
      var errBox = st.err ? h`<div style="padding:10px 12px;border-radius:var(--radius);background:var(--down-dim);border:1px solid rgba(220,38,38,.25);font-size:12.5px;color:var(--down)">${st.err}</div>` : '';
      var previewBox = '';
      if (st.preview) {
        previewBox = h`<div style="padding:10px 12px;border-radius:var(--radius);font-size:12.5px;background:${invalid.length ? 'var(--warn-dim)' : 'var(--up-dim)'};border:1px solid ${invalid.length ? 'rgba(245,158,11,.3)' : 'rgba(20,184,166,.3)'};color:var(--text-100)"><b>${valid.length} baris valid</b> · ${invalid.length} baris tidak valid${invalid.length > 0 ? ' — baris tidak valid dilewati, sisanya tetap bisa diimpor.' : ''}</div><div style="border:1px solid var(--border-dim);border-radius:var(--radius);overflow:hidden"><div style="max-height:250px;overflow:auto"><div class="table-container"><table class="table" style="width:100%;border-collapse:collapse"><thead><tr style="background:var(--cyan);position:sticky;top:0">${['#', 'No. Tiket', 'Aset', 'Biaya Pemulihan', 'Kategori', 'Status'].map(function (hh) { return h`<th style="${TH}">${hh}</th>`; })}</tr></thead><tbody>${st.preview.map(function (r) { return h`<tr style="${r.err ? 'background:rgba(220,38,38,.06)' : ''}"><td style="${TD};color:var(--text-300)">${r.no}</td><td style="${TD};font-family:var(--font-mono);font-size:11.5px">${r.code}</td><td style="${TD}">${r.asset}</td><td style="${TD};font-family:var(--font-mono);font-size:11.5px">${r.amount == null ? '—' : idr(r.amount)}</td><td style="${TD}">${r.category}</td><td style="${TD}">${r.err ? h`<span style="color:var(--down);font-size:11.5px">⚠ ${r.err}</span>` : h`<span style="color:var(--up);font-size:11.5px">✓ valid</span>`}</td></tr>`; })}</tbody></table></div></div></div>`;
      }
      container.innerHTML = String(h`<div data-fimp-backdrop style="position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:120;display:flex;align-items:center;justify-content:center;padding:20px"><div role="dialog" aria-modal="true" aria-label="Import Biaya Insiden dari Excel" tabindex="-1" style="background:var(--bg-elevated);border-radius:12px;width:660px;max-width:96vw;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(15,23,42,.28)"><div style="padding:20px 24px 0;display:flex;justify-content:space-between;align-items:flex-start;gap:12px"><div><h2 style="margin:0;font-size:19px;font-weight:700">Import Biaya Insiden dari Excel</h2><div style="font-size:12.5px;color:var(--text-300);margin-top:4px">Unggah file .xlsx untuk meninjau hasil validasi sebelum mengimpor biaya · ${opts.periodeLabel}</div></div><button type="button" class="btn-icon-ghost" aria-label="Tutup" data-fimp-close>${icon('X', 16)}</button></div><div style="padding:16px 24px;overflow-y:auto;display:flex;flex-direction:column;gap:14px"><div style="display:flex;gap:8px;align-items:flex-start;padding:10px 12px;border-radius:var(--radius);background:var(--cyan-dim);font-size:12px;color:var(--text-200);line-height:1.55"><span aria-hidden="true" style="color:var(--cyan);font-weight:700">i</span><span>Pilih template, lalu file akan terunduh otomatis. Template sudah berisi tiket periode ini — cukup isi kolom Biaya Pemulihan dan Kategori.</span></div><button type="button" data-fimp-template style="${BOX};padding:12px 14px;display:flex;align-items:center;gap:10px;cursor:pointer;text-align:left;width:100%">${icon('FileSpreadsheet', 17, { style: 'color:var(--up);flex-shrink:0' })}<span style="flex:1;font-size:13px">Template Excel (.xlsx)</span>${icon('Download', 15, { style: 'color:var(--cyan)' })}</button><div><div style="font-size:11px;color:var(--text-300);margin-bottom:6px">Unggah File/Template Excel (.xlsx)</div><div data-fimp-drop style="border:1.5px dashed ${st.drag ? 'var(--cyan)' : 'var(--border-bright)'};border-radius:var(--radius);background:${st.drag ? 'var(--cyan-dim)' : 'var(--bg-overlay)'};padding:26px 16px;text-align:center;cursor:pointer">${icon('UploadCloud', 24, { style: 'color:var(--cyan)' })}<div style="font-size:13px;color:var(--text-200);margin-top:8px">Tambahkan File</div><div style="font-size:12.5px;color:var(--text-300);margin-top:2px">Atau <span style="color:var(--cyan);font-weight:600">Pilih File</span></div><div style="font-size:12px;font-weight:600;margin-top:8px">Maksimal ${MAX_MB} MB</div><input type="file" accept=".xlsx,.csv,.txt" data-fimp-file style="display:none"/></div></div>${fileChip}${errBox}${previewBox}</div><div style="padding:14px 24px 20px;display:flex;gap:12px;border-top:1px solid var(--border-dim)"><button type="button" class="btn-outline" style="flex:1" data-fimp-close${st.busy ? ' disabled' : ''}>Batal</button><button type="button" class="btn" style="flex:2" data-fimp-apply${(!valid.length || st.busy) ? ' disabled' : ''}>${valid.length ? 'Import ' + valid.length + ' Baris' : 'Import'}</button></div></div></div>`);
    }

    function close() { opts.onClose(); }
    function onClick(e) {
      var t = e.target.closest ? e.target.closest('[data-fimp-close],[data-fimp-template],[data-fimp-clear],[data-fimp-apply],[data-fimp-drop]') : null;
      if (!t) return;
      if (t.hasAttribute('data-fimp-close')) { if (!st.busy) close(); return; }
      if (t.hasAttribute('data-fimp-template')) { unduhTemplate(); return; }
      if (t.hasAttribute('data-fimp-clear')) { st.file = null; st.fileName = ''; st.fileSize = 0; st.preview = null; st.err = null; render(); return; }
      if (t.hasAttribute('data-fimp-apply')) {
        var valid = (st.preview || []).filter(function (r) { return !r.err; });
        if (!valid.length || st.busy) return;
        opts.onImport(valid.map(function (r) { return { code: r.code, amount: r.amount, category: r.category, note: r.note }; }));
        close();
        return;
      }
      if (t.hasAttribute('data-fimp-drop')) {
        var inp = container.querySelector('[data-fimp-file]');
        if (inp) inp.click();
      }
    }
    function onChange(e) {
      var t = e.target;
      if (t.hasAttribute && t.hasAttribute('data-fimp-file')) {
        var f = t.files && t.files[0];
        t.value = '';
        ambil(f);
      }
    }
    function onDragOver(e) { if (e.target.closest && e.target.closest('[data-fimp-drop]')) { e.preventDefault(); if (!st.drag) { st.drag = true; render(); } } }
    function onDragLeave(e) { if (e.target.closest && e.target.closest('[data-fimp-drop]')) { st.drag = false; render(); } }
    function onDrop(e) {
      if (!(e.target.closest && e.target.closest('[data-fimp-drop]'))) return;
      e.preventDefault();
      st.drag = false;
      ambil(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
    }
    container.addEventListener('click', onClick);
    container.addEventListener('change', onChange);
    container.addEventListener('dragover', onDragOver);
    container.addEventListener('dragleave', onDragLeave);
    container.addEventListener('drop', onDrop);
    render();
    return function cleanup() {
      container.removeEventListener('click', onClick);
      container.removeEventListener('change', onChange);
      container.removeEventListener('dragover', onDragOver);
      container.removeEventListener('dragleave', onDragLeave);
      container.removeEventListener('drop', onDrop);
      container.innerHTML = '';
    };
  }
  return { mount: mount };
})();
