// Building · Compliance & Sertifikasi — port of HEAD:src/screens/BldCompliance.jsx.
// Libs: lib/bldCompliance.js, lib/bldSystems.js (loadBldSystems, assetName),
// lib/bldMonitor.js (ELEVATORS, re-exported by BldBms in React).
// Helpers: building-ui.js (field). SearchSelect -> native select; DocUpload ->
// native file input keeping metadata only ({name,size,type,uploadedAt,version}).
App.page('bld-compliance', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var COMP, SYS, MON;
  try {
    COMP = await App.lib('lib/bldCompliance.js');
    SYS = await App.lib('lib/bldSystems.js');
    MON = await App.lib('lib/bldMonitor.js');
    await App.load(['js/pages/esopt/building/shared/building-ui.js']);
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var BldUi = window.BldUi;
  var tenantId = ctx.tenantId || null;
  var EMPTY = { item: '', category: 'Elevator/Escalator', system: '', issuer: '', number: '', issued: '', expiry: '', revoked: false, files: [] };
  var sevColor = { Kritis: 'var(--down)', Tinggi: 'var(--warn)', Sedang: 'var(--text-200)' };
  var FILTERS = [['all', 'Semua'], ['expired', 'Expired'], ['expiring', 'Expiring Soon'], ['revoked', 'Revoked'], ['valid', 'Valid']];
  var RANK = { expired: 0, revoked: 0, expiring: 1, valid: 2, unknown: 3 };
  function fmtSize(b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }

  var st = { rows: COMP.loadCompliance(tenantId), search: '', filter: 'all', form: null, editing: null, confirmDel: null };
  var disposed = false;
  var handles = [];

  function systemOptions() {
    var map = new Map();
    SYS.loadBldSystems(tenantId).forEach(function (a) { map.set(a.code, a.code + ' · ' + SYS.assetName(a)); });
    (MON.ELEVATORS || []).forEach(function (e) { if (!map.has(e.code)) map.set(e.code, e.code + ' · ' + (e.kind === 'lift' ? 'Lift' : 'Escalator')); });
    return Array.from(map.entries()).map(function (kv) { return { value: kv[0], label: kv[1] }; });
  }

  function docListHtml(files) {
    var list = (files || []).slice().sort(function (a, b) { return b.version - a.version; });
    if (!list.length) return h`<div style="font-size:11.5px;color:var(--text-300)">Belum ada dokumen.</div>`;
    return list.map(function (d, i) {
      return h`<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--border-dim);border-radius:8px;background:${i === 0 ? 'var(--bg-overlay)' : 'transparent'};font-size:11.5px">${icon('FileText', 13, { style: 'color:var(--cyan);flex-shrink:0' })}<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text-100)">${d.name}</span><span style="color:var(--text-300);white-space:nowrap">${fmtSize(d.size)} · ${new Date(d.uploadedAt).toLocaleDateString('id-ID')}</span><span class="badge ${i === 0 ? 'badge-info' : 'badge-unknown'}" style="font-size:9px">${i === 0 ? 'v' + d.version + ' · terbaru' : 'v' + d.version}</span><button type="button" class="btn-sm-ghost" aria-label="Hapus versi ${d.version}" data-doc-remove="${d.version}" style="padding:2px 6px;color:var(--down)">${icon('Trash2', 11)}</button></div>`;
    });
  }

  function render() {
    if (disposed) return;
    var withSt = st.rows.map(function (c) { return Object.assign({}, c, { st: COMP.complianceStatus(c), sev: COMP.complianceSeverity(c), left: COMP.daysLeft(c.expiry) }); });
    function count(k) { return withSt.filter(function (c) { return c.st === k; }).length; }
    var q = st.search.toLowerCase();
    var shown = withSt.filter(function (c) { return st.filter === 'all' || c.st === st.filter; })
      .filter(function (c) { return !st.search || (c.code + ' ' + c.item + ' ' + c.category + ' ' + c.system + ' ' + c.issuer).toLowerCase().indexOf(q) !== -1; })
      .sort(function (a, b) { return RANK[a.st] - RANK[b.st] || (a.left == null ? 0 : a.left) - (b.left == null ? 0 : b.left); });
    var lsIssues = withSt.filter(function (c) { return (c.st === 'expired' || c.st === 'revoked') && COMP.isLifeSafety(c.category); });

    el.innerHTML = String(h`<div>
      <div class="page-hdr"><h1 class="page-title">Building · Compliance & Sertifikasi</h1><div class="page-sub">Sertifikat & inspeksi wajib gedung — status dihitung dari tanggal (Expiring Soon ≤ ${COMP.EXPIRING_DAYS} hari)</div></div>
      <div class="g4 mb-4">${[['valid', 'var(--up)'], ['expiring', 'var(--warn)'], ['expired', 'var(--down)'], ['revoked', 'var(--down)']].map(function (kc) {
        return h`<div class="kpi" role="button" tabindex="0" data-action="comp-filter" data-filter="${kc[0]}" style="cursor:pointer"><div class="kpi-label">${COMP.STATUS_META[kc[0]].l}</div><div class="kpi-value" style="color:${kc[1]}">${count(kc[0])}</div>${icon('ShieldCheck', 40, { class: 'kpi-icon' })}</div>`;
      })}</div>
      ${lsIssues.length ? h`<div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;padding:10px 14px;background:var(--down-dim);border-radius:8px">${icon('AlertTriangle', 14, { style: 'color:var(--down)' })}<span style="font-size:12px;color:var(--text-100)"><b>${lsIssues.length} sertifikat life-safety tidak berlaku</b> (${lsIssues.map(function (c) { return c.system || c.code; }).join(', ')}) — severity Kritis, tidak dapat di-suppress (FR-BLD-007).</span></div>` : ''}
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <span class="sect-lbl">Register Sertifikat & Inspeksi</span>
          <div style="display:flex;gap:4px">${FILTERS.map(function (f) {
            return h`<button type="button" class="${st.filter === f[0] ? 'btn-sm-primary' : 'btn-sm-ghost'}" data-action="comp-filter" data-filter="${f[0]}" style="padding:3px 9px;font-size:11px">${f[1]}</button>`;
          })}</div>
          ${icon('Search', 13, { style: 'color:var(--text-300)' })}
          <input class="input" aria-label="Cari sertifikat" placeholder="Cari item / sistem / penerbit..." value="${st.search}" data-search style="width:200px;padding:5px 10px;font-size:12px">
          <button type="button" class="btn-sm-primary" data-action="comp-add" style="margin-left:auto">${icon('Plus', 13)} Tambah Sertifikat</button>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Kode</th><th>Item</th><th>Kategori</th><th>Sistem</th><th>Penerbit / No.</th><th>Berlaku s.d.</th><th>Sisa Hari</th><th>Status</th><th>Severity</th><th>Aksi</th></tr></thead>
          <tbody>
            ${shown.length === 0 ? h`<tr><td colspan="10" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Tidak ada sertifikat</td></tr>` : ''}
            ${shown.map(function (c) {
              var ls = COMP.isLifeSafety(c.category);
              var meta = COMP.STATUS_META[c.st] || { c: 'badge-unknown', l: c.st };
              var lc = c.left == null ? 'var(--text-300)' : c.left < 0 ? 'var(--down)' : c.left <= COMP.EXPIRING_DAYS ? 'var(--warn)' : 'var(--up)';
              return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${c.code}</td><td style="font-size:12px;color:var(--text-100)">${c.item}${ls ? h`<span class="badge badge-critical" style="font-size:8.5px;margin-left:6px">life-safety</span>` : ''}</td><td style="font-size:11.5px;color:var(--text-300)">${c.category}</td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-200)">${c.system || '—'}</td><td style="font-size:11px"><div style="color:var(--text-200)">${c.issuer || '—'}</div><div style="font-family:var(--font-mono);font-size:10px;color:var(--text-300)">${c.number || ''}</div></td><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${c.expiry}</td><td style="font-family:var(--font-mono);font-size:11.5px;font-weight:600;color:${lc}">${c.left == null ? '—' : c.left + ' hari'}</td><td><span class="badge ${meta.c}" style="font-size:9px">${meta.l}</span></td><td style="font-size:11px;font-weight:600;color:${sevColor[c.sev] || 'var(--text-300)'}">${c.sev}</td><td><div style="display:flex;gap:4px"><button type="button" class="btn-sm-ghost" title="Edit / perpanjang" aria-label="Edit ${c.code}" data-action="comp-edit" data-id="${c.id}" style="padding:3px 7px">${icon('Edit2', 12)}</button><button type="button" class="btn-sm-ghost" title="Hapus" aria-label="Hapus ${c.code}" data-action="comp-del" data-id="${c.id}" style="padding:3px 7px;color:var(--down)">${icon('Trash2', 12)}</button></div></td></tr>`;
            })}
          </tbody></table></div></div>
        <div style="padding:8px 16px;font-size:10.5px;color:var(--text-300);font-style:italic;border-top:1px solid var(--border-dim)">Perpanjangan dicatat dengan mengedit tanggal berlaku. Dokumen sertifikat dilampirkan lewat Document repository (FR-SPF-007) — belum ada di prototype.</div>
      </div>
    </div>`);
  }

  function openForm(editingRow) {
    st.editing = editingRow || null;
    st.form = Object.assign({}, EMPTY, editingRow || {}, { files: (editingRow && editingRow.files) || [] });
    var f = st.form;
    var bodyEl = h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px" id="comp-form">
      ${BldUi.field('Item Sertifikat / Inspeksi', h`<input class="input" id="cf-item" data-cf="item" value="${f.item || ''}" placeholder="cth. Sertifikat Laik Operasi Lift 2" style="width:100%">`, { wide: true, id: 'cf-item' })}
      ${BldUi.field('Kategori', h`<select class="select" id="cf-category" data-cf="category" aria-label="Kategori sertifikasi" style="width:100%">${COMP.COMPLIANCE_CATEGORIES.map(function (opt) { var c = opt[0], ls = opt[1]; return h`<option value="${c}"${f.category === c ? ' selected' : ''}>${c + (ls ? ' (life-safety)' : '')}</option>`; })}</select>`, { id: 'cf-category' })}
      ${BldUi.field('Sistem Terkait', h`<select class="select" id="cf-system" data-cf="system" aria-label="Aset terkait" style="width:100%"><option value="">— pilih aset —</option>${systemOptions().map(function (o) { return h`<option value="${o.value}"${f.system === o.value ? ' selected' : ''}>${o.label}</option>`; })}${f.system && !systemOptions().some(function (o) { return o.value === f.system; }) ? h`<option value="${f.system}" selected>${f.system}</option>` : ''}</select>`, { id: 'cf-system' })}
      ${BldUi.field('Penerbit', h`<input class="input" id="cf-issuer" data-cf="issuer" value="${f.issuer || ''}" placeholder="cth. Disnaker" style="width:100%">`, { id: 'cf-issuer' })}
      ${BldUi.field('Nomor Sertifikat', h`<input class="input" id="cf-number" data-cf="number" value="${f.number || ''}" style="width:100%">`, { id: 'cf-number' })}
      ${BldUi.field('Tanggal Terbit', h`<input class="input" id="cf-issued" data-cf="issued" type="date" value="${f.issued || ''}" style="width:100%">`, { id: 'cf-issued' })}
      ${BldUi.field('Berlaku s.d.', h`<input class="input" id="cf-expiry" data-cf="expiry" type="date" value="${f.expiry || ''}" style="width:100%">`, { id: 'cf-expiry' })}
      <div style="grid-column:1 / -1"><span style="font-size:12px;color:var(--text-300)">Dokumen sertifikat (riwayat versi)</span>
        <div style="display:grid;gap:8px;margin-top:6px">
          <div><input type="file" id="cf-file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" aria-label="Unggah sertifikat" style="display:none">
          <button type="button" class="btn-sm-outline" data-doc-upload>${icon('Upload', 12)} ${f.files && f.files.length ? 'Unggah versi baru' : 'Unggah dokumen'}</button>
          <span style="font-size:10.5px;color:var(--text-300);margin-left:8px">PDF, gambar, atau Word</span></div>
          <div data-doc-list style="display:grid;gap:8px">${docListHtml(f.files || [])}</div>
        </div></div>
      ${editingRow ? h`<label style="grid-column:1 / -1;display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);cursor:pointer"><input class="input" id="cf-revoked" data-cf="revoked" type="checkbox" ${f.revoked ? 'checked' : ''}> Dicabut (Revoked) oleh penerbit</label>` : ''}
    </div>`;
    var handle = App.ui.modal.open({
      title: editingRow ? 'Edit ' + editingRow.code : 'Tambah Sertifikat', width: 560,
      body: bodyEl,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="comp-cancel">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="comp-save" id="comp-save-btn">${editingRow ? 'Simpan' : 'Tambah'}</button>`,
      onClose: function () { st.form = null; st.editing = null; },
    });
    handles.push(handle);
    function root() { return handle.el; }
    function read() {
      var r = root();
      function g(k) { var n = r.querySelector('[data-cf="' + k + '"]'); return n ? n.value : ''; }
      var rev = r.querySelector('[data-cf="revoked"]');
      return { item: g('item'), category: g('category'), system: g('system'), issuer: g('issuer'), number: g('number'), issued: g('issued'), expiry: g('expiry'), revoked: rev ? rev.checked : false, files: st.form.files || [] };
    }
    function canSave(ff) { return !!(ff.item.trim() && ff.expiry); }
    function sync() { var b = root().querySelector('#comp-save-btn'); if (b) b.disabled = !canSave(read()); }
    handle.el.addEventListener('input', function () { sync(); });
    handle.el.addEventListener('change', function (e) {
      sync();
      if (e.target && e.target.id === 'cf-file' && e.target.files && e.target.files[0]) {
        var file = e.target.files[0];
        e.target.value = '';
        var version = (st.form.files || []).reduce(function (m, d) { return Math.max(m, d.version || 0); }, 0) + 1;
        st.form.files = (st.form.files || []).concat([{ name: file.name, size: file.size, type: file.type, uploadedAt: new Date().toISOString(), version: version }]);
        var listEl = root().querySelector('[data-doc-list]');
        if (listEl) listEl.innerHTML = String(docListHtml(st.form.files));
      }
    });
    handle.el.addEventListener('click', function (e) {
      var up = e.target.closest ? e.target.closest('[data-doc-upload]') : null;
      if (up) { var fi = root().querySelector('#cf-file'); if (fi) fi.click(); return; }
      var rem = e.target.closest ? e.target.closest('[data-doc-remove]') : null;
      if (rem) {
        var ver = Number(rem.getAttribute('data-doc-remove'));
        st.form.files = (st.form.files || []).filter(function (d) { return d.version !== ver; });
        var listEl2 = root().querySelector('[data-doc-list]');
        if (listEl2) listEl2.innerHTML = String(docListHtml(st.form.files));
        return;
      }
      var va = e.target.closest ? e.target.closest('[data-va3-action]') : null;
      if (!va) return;
      var act = va.getAttribute('data-va3-action');
      if (act === 'comp-cancel') { try { handle.close(); } catch (err) {} }
      else if (act === 'comp-save') {
        var ff = read();
        if (!canSave(ff)) return;
        var fields = Object.assign({}, ff);
        if (st.editing) { delete fields.id; delete fields.code; st.rows = COMP.updateCompliance(tenantId, st.editing.id, fields); }
        else st.rows = COMP.addCompliance(tenantId, Object.assign({}, fields, { code: COMP.nextComplianceCode(tenantId) }));
        try { handle.close(); } catch (err) {}
        render();
      }
    });
    sync();
  }

  function openDelete(row) {
    var handle = App.ui.modal.open({
      title: 'Hapus sertifikat', width: 400,
      body: h`<div><div style="font-size:14px;font-weight:700;color:var(--text-100);margin-bottom:8px">Hapus ${row.code}?</div><div style="font-size:12px;color:var(--text-300);margin-bottom:16px">Riwayat kepatuhan sertifikat ini ikut hilang. Untuk sertifikat yang dicabut, tandai Revoked saja.</div></div>`,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="del-cancel">Batal</button><button type="button" class="btn-sm-destructive" data-va3-action="del-confirm">Hapus</button>`,
    });
    handles.push(handle);
    handle.el.addEventListener('click', function (e) {
      var va = e.target.closest ? e.target.closest('[data-va3-action]') : null;
      if (!va) return;
      if (va.getAttribute('data-va3-action') === 'del-confirm') {
        st.rows = COMP.removeCompliance(tenantId, row.id);
        try { handle.close(); } catch (err) {}
        render();
      } else { try { handle.close(); } catch (err) {} }
    });
  }

  function onClick(e) {
    var filt = e.target.closest ? e.target.closest('[data-action="comp-filter"]') : null;
    if (filt) { st.filter = filt.getAttribute('data-filter'); render(); return; }
    if (e.target.closest && e.target.closest('[data-action="comp-add"]')) { openForm(null); return; }
    var ed = e.target.closest ? e.target.closest('[data-action="comp-edit"]') : null;
    if (ed) { var row = st.rows.filter(function (c) { return String(c.id) === ed.getAttribute('data-id'); })[0]; if (row) openForm(row); return; }
    var del = e.target.closest ? e.target.closest('[data-action="comp-del"]') : null;
    if (del) { var row2 = st.rows.filter(function (c) { return String(c.id) === del.getAttribute('data-id'); })[0]; if (row2) openDelete(row2); }
  }
  function onInput(e) {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-search')) { st.search = e.target.value; render(); var inp = el.querySelector('[data-search]'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
  }
  function onKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var t = e.target.closest ? e.target.closest('[data-action="comp-filter"]') : null;
    if (t && t.tagName !== 'BUTTON') { e.preventDefault(); st.filter = t.getAttribute('data-filter'); render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('keydown', onKey);
  render();
  return function cleanup() {
    disposed = true;
    handles.forEach(function (hd) { try { hd.close(); } catch (e) {} }); handles = [];
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('keydown', onKey);
  };
});
