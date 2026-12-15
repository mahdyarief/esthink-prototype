// Sites import helper: master-import modal ported from HEAD:src/components/ImportMaster.jsx.
// Loaded by js/pages/esopt/settings/sites.js via App.load (window.__sitesImport).
window.__sitesImport = (function () {
  var h = App.h;
  function impStat(label, value, color, sub) {
    return h`<div style="background:var(--bg-overlay);border-radius:var(--radius);padding:8px 11px"><div style="font-size:10px;color:var(--text-300)">${label}</div><div style="font-size:18px;font-weight:700;font-family:var(--font-mono);color:${color || 'var(--text-100)'}">${value}</div>${sub ? h`<div style="font-size:10px;color:var(--text-300)">${sub}</div>` : ''}</div>`;
  }
  function impNotice(tone, body) {
    var c = tone === 'warn' ? 'var(--warn)' : 'var(--cyan)';
    return h`<div style="display:flex;gap:8px;align-items:flex-start;padding:8px 11px;margin-bottom:8px;background:var(--bg-overlay);border-left:3px solid ${c};border-radius:var(--radius)"><span style="color:${c};flex-shrink:0;margin-top:1px">${App.icon('AlertTriangle', 13)}</span><span style="font-size:11.5px;color:var(--text-200);line-height:1.6">${body}</span></div>`;
  }
  // opts: { MI, CSV, defId, existingKeys, onApply(list)->Promise, onClose }
  function mountImport(container, opts) {
    var def = opts.MI.defFor(opts.defId);
    if (!def) return function () {};
    var st = { text: '', busy: false, done: null };
    var _trapRelease = null;
    function _syncTrap() {
      if (_trapRelease) { try { _trapRelease(); } catch (e) {} _trapRelease = null; }
      var panel = container.querySelector('[role="dialog"][aria-modal="true"]');
      if (panel && App.ui && typeof App.ui.trapFocus === 'function') _trapRelease = App.ui.trapFocus(panel);
    }
    function result() {
      if (!st.text.trim()) return null;
      return opts.MI.validateRows(def, opts.MI.parseCSV(st.text), opts.existingKeys || []);
    }
    function render() {
      var r = result();
      var baru = r ? r.valid.filter(function (v) { return v.mode === 'baru'; }).length : 0;
      var update = r ? r.valid.filter(function (v) { return v.mode === 'update'; }).length : 0;
      container.innerHTML = String(h`<div style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:95;display:flex;align-items:center;justify-content:center" data-sites-imp-backdrop><div role="dialog" aria-modal="true" aria-label="Import ${def.entity}" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:12px;width:720px;max-width:95vw;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(0,0,0,.5)"><div style="padding:16px 20px 10px;display:flex;justify-content:space-between;align-items:flex-start;flex-shrink:0"><div><h2 style="font-size:17px;font-weight:700;color:var(--text-100);display:flex;align-items:center;gap:8px"><span style="color:var(--cyan)">${App.icon('FileSpreadsheet', 17)}</span> Import ${def.entity}</h2><div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${def.screen} · kunci identitas: <b style="font-family:var(--font-mono)">${def.key}</b></div></div><button type="button" class="btn-sm-ghost" aria-label="Tutup" data-sites-imp-close>${App.icon('X', 14)}</button></div><div style="padding:0 20px 16px;overflow-y:auto">${st.done ? h`<div style="padding:20px 0"><div style="display:flex;align-items:center;gap:9px;font-size:14px;color:var(--up);margin-bottom:8px">${App.icon('CheckCircle2', 18)} ${st.done.applied} baris diterapkan.</div>${st.done.rejected > 0 ? h`<div style="font-size:12px;color:var(--text-300);line-height:1.6">${st.done.rejected} baris ditolak dan tidak ikut masuk. Unduh berkas penolakan, perbaiki, lalu unggah ulang — baris yang sudah berhasil tidak akan terduplikasi karena dikunci oleh <b>${def.key}</b>.</div>` : ''}</div>` : h`<div><div style="background:var(--bg-overlay);border-radius:var(--radius);padding:10px 12px;margin-bottom:12px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span style="font-size:11px;font-weight:700;color:var(--text-200);letter-spacing:.05em">KOLOM BERKAS</span><button type="button" class="btn-sm-ghost" style="margin-left:auto;font-size:11px" data-sites-imp-tpl>${App.icon('Download', 12)} Unduh template</button></div><div class="table-container"><table class="table dtable" style="background:transparent"><thead><tr><th style="font-size:10px">Kolom</th><th style="font-size:10px;width:60px">Wajib</th><th style="font-size:10px">Keterangan</th></tr></thead><tbody>${def.columns.map(function (c) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-100)">${c.k}</td><td>${c.req ? h`<span class="badge badge-critical" style="font-size:9px">WAJIB</span>` : h`<span style="font-size:10.5px;color:var(--text-300)">opsional</span>`}</td><td style="font-size:11px;color:var(--text-300)">${c.hint}</td></tr>`; })}</tbody></table></div></div><div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><button type="button" class="btn-sm-outline" data-sites-imp-pick>${App.icon('Upload', 13)} Pilih berkas .csv</button><input type="file" accept=".csv,text/csv" data-sites-imp-file style="display:none"/><span style="font-size:11px;color:var(--text-300)">atau tempel isinya di bawah</span></div><textarea class="textarea" data-sites-imp-text placeholder="${def.columns.map(function (c) { return c.k; }).join(',')}" style="min-height:110px;font-family:var(--font-mono);font-size:11px;line-height:1.6">${st.text}</textarea>${r ? h`<div style="margin-top:12px"><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:10px">${impStat('Baris terbaca', r.valid.length + r.rejected.length)}${impStat('Valid', r.valid.length, 'var(--up)', r.valid.length ? baru + ' baru · ' + update + ' perbarui' : '')}${impStat('Ditolak', r.rejected.length || '—', r.rejected.length ? 'var(--down)' : '')}</div>${r.unknownCols && r.unknownCols.length ? impNotice('warn', h`Kolom tidak dikenal diabaikan: <b>${r.unknownCols.join(', ')}</b>.`) : ''}${update > 0 ? impNotice('info', h`${update} baris memakai <b>${def.key}</b> yang sudah terdaftar — data lamanya akan diperbarui, bukan ditambahkan sebagai entri baru.`) : ''}${r.rejected.length ? h`<div style="margin-top:8px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><span style="font-size:11px;font-weight:700;color:var(--down)">BARIS DITOLAK</span><button type="button" class="btn-sm-ghost" style="margin-left:auto;font-size:11px" data-sites-imp-rej>${App.icon('Download', 12)} Unduh baris tertolak</button></div><div style="max-height:150px;overflow-y:auto"><div class="table-container"><table class="table dtable" style="background:transparent"><thead><tr><th style="font-size:10px;width:55px">Baris</th><th style="font-size:10px">Alasan</th></tr></thead><tbody>${r.rejected.slice(0, 20).map(function (x) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px">${x.line}</td><td style="font-size:11px;color:var(--down)">${x.reason}</td></tr>`; })}</tbody></table></div></div></div>` : ''}</div>` : ''}</div>`}</div><div style="padding:12px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px;flex-shrink:0"><button type="button" class="btn-sm-outline" data-sites-imp-close>${st.done ? 'Tutup' : 'Batal'}</button>${!st.done ? h`<button type="button" class="btn-sm" data-sites-imp-apply${(st.busy || !r || !r.valid.length) ? ' disabled' : ''}>${App.icon('CheckCircle2', 13)} ${st.busy ? 'Menerapkan…' : 'Terapkan ' + (r ? r.valid.length : 0) + ' baris'}</button>` : ''}</div></div></div>`);
      _syncTrap();
    }
    function onClick(e) {
      var t = e.target, closest = function (s) { return t.closest ? t.closest(s) : null; };
      if (closest('[data-sites-imp-close]')) { opts.onClose(); return; }
      var bd = closest('[data-sites-imp-backdrop]');
      if (bd && t === bd) { opts.onClose(); return; }
      if (closest('[data-sites-imp-pick]')) { var fi = container.querySelector('[data-sites-imp-file]'); if (fi) fi.click(); return; }
      if (closest('[data-sites-imp-tpl]')) {
        opts.CSV.downloadCSV('template-' + opts.defId + '.csv', opts.MI.templateRows(def).slice(1).map(function (r) { var o = {}; def.columns.forEach(function (c, i) { o[c.k] = r[i]; }); return o; }), def.columns.map(function (c) { return [c.k, c.k]; }));
        return;
      }
      if (closest('[data-sites-imp-rej]')) {
        var r2 = result(); if (!r2) return;
        var rows = opts.MI.rejectedCSV(def, r2.rejected); var cols = rows[0].map(function (x) { return [x, x]; });
        opts.CSV.downloadCSV('ditolak-' + opts.defId + '.csv', rows.slice(1).map(function (r) { var o = {}; rows[0].forEach(function (x, i) { o[x] = r[i]; }); return o; }), cols);
        return;
      }
      if (closest('[data-sites-imp-apply]')) {
        var r3 = result(); if (!r3 || !r3.valid.length || st.busy) return;
        st.busy = true; render();
        Promise.resolve(opts.onApply(r3.valid.map(function (v) { return v.data; }))).then(function () { st.busy = false; st.done = { applied: r3.valid.length, rejected: r3.rejected.length }; render(); }).catch(function () { st.busy = false; render(); });
      }
    }
    function onChange(e) {
      var t = e.target;
      if (t.getAttribute && t.getAttribute('data-sites-imp-file')) {
        var f = t.files && t.files[0]; t.value = ''; if (!f) return;
        var reader = new FileReader();
        reader.onload = function () { st.text = String(reader.result || ''); st.done = null; render(); };
        reader.readAsText(f);
      }
    }
    function onInput(e) { var t = e.target; if (t.hasAttribute && t.hasAttribute('data-sites-imp-text')) { st.text = t.value; st.done = null; render(); } }
    container.addEventListener('click', onClick);
    container.addEventListener('change', onChange);
    container.addEventListener('input', onInput);
    render();
    return function cleanup() {
      if (_trapRelease) { try { _trapRelease(); } catch (e) {} _trapRelease = null; }
      container.removeEventListener('click', onClick);
      container.removeEventListener('change', onChange);
      container.removeEventListener('input', onInput);
      container.innerHTML = '';
    };
  }
  return { mountImport: mountImport };
})();
