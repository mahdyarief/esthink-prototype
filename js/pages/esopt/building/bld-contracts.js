// Building · Kontrak & Vendor — port of HEAD:src/screens/BldContracts.jsx.
// Libs: lib/bldOps.js (Contracts, contractStatus, vendorSla, WorkOrders,
// daysUntil, today, nextCode, bldThreshold), lib/bldSystems.js (loadBldSystems,
// assetName). Helpers: building-ui.js (field, sourceNote, rp).
// SearchSelect -> native select; multi asset picker -> native multiple select
// (same options/values). DocUpload -> native file input, metadata only.
App.page('bld-contracts', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var OPS, SYS;
  try {
    OPS = await App.lib('lib/bldOps.js');
    SYS = await App.lib('lib/bldSystems.js');
    await App.load(['js/pages/esopt/building/shared/building-ui.js']);
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var BldUi = window.BldUi, rp = BldUi.rp;
  var tenantId = ctx.tenantId || null;
  var SCOPES = ['HVAC', 'Elevator/Escalator', 'Fire & Life Safety', 'Security & CCTV', 'Plumbing', 'Kelistrikan/Genset'];
  var EMPTY = { vendor: '', scope: 'HVAC', systems: '', slaRespHrs: '4', start: '', end: '', warranty: '', valueYr: '', source: 'Input manual', files: [] };
  function fmtSize(b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }

  var st = { cons: OPS.Contracts.load(tenantId), wos: OPS.WorkOrders.load(tenantId), assets: SYS.loadBldSystems(tenantId), form: null, confirm: null };
  var disposed = false;
  var handles = [];

  function docListHtml(files) {
    var list = (files || []).slice().sort(function (a, b) { return b.version - a.version; });
    if (!list.length) return h`<div style="font-size:11.5px;color:var(--text-300)">Belum ada dokumen.</div>`;
    return list.map(function (d, i) {
      return h`<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--border-dim);border-radius:8px;background:${i === 0 ? 'var(--bg-overlay)' : 'transparent'};font-size:11.5px">${icon('FileText', 13, { style: 'color:var(--cyan);flex-shrink:0' })}<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text-100)">${d.name}</span><span style="color:var(--text-300);white-space:nowrap">${fmtSize(d.size)} · ${new Date(d.uploadedAt).toLocaleDateString('id-ID')}</span><span class="badge ${i === 0 ? 'badge-info' : 'badge-unknown'}" style="font-size:9px">${i === 0 ? 'v' + d.version + ' · terbaru' : 'v' + d.version}</span><button type="button" class="btn-sm-ghost" aria-label="Hapus versi ${d.version}" data-doc-remove="${d.version}" style="padding:2px 6px;color:var(--down)">${icon('Trash2', 11)}</button></div>`;
    });
  }

  function render() {
    if (disposed) return;
    var cons = st.cons, wos = st.wos;
    function statusOf(c) { return OPS.contractStatus(c, tenantId)[0]; }
    var slas = cons.map(function (c) { return OPS.vendorSla(c, wos); }).filter(function (v) { return v != null; });
    var avgSla = slas.length ? Math.round(slas.reduce(function (a, v) { return a + v; }, 0) / slas.length) : null;
    var kpis = [
      { l: 'Kontrak Aktif', v: cons.filter(function (c) { return statusOf(c) === 'Aktif'; }).length, c: 'var(--up)' },
      { l: 'Segera Berakhir', v: cons.filter(function (c) { return statusOf(c) === 'Segera berakhir'; }).length, c: 'var(--warn)' },
      { l: 'Berakhir', v: cons.filter(function (c) { return statusOf(c) === 'Berakhir'; }).length, c: 'var(--down)' },
      { l: 'Capaian SLA Rata-rata', v: avgSla == null ? 'N/A' : avgSla + '%', c: 'var(--cyan)' },
    ];
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div><h1 class="page-title">Building · Kontrak & Vendor</h1><div class="page-sub">Kontrak servis, SLA respons, garansi, dan capaian SLA tiap vendor</div></div>
        <button type="button" class="btn-sm-primary" data-action="ctr-add">${icon('Plus', 13)} Tambah Kontrak</button>
      </div>
      <div class="g4 mb-4">${kpis.map(function (k) {
        return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c}">${k.v}</div>${icon('FileSignature', 40, { class: 'kpi-icon' })}</div>`;
      })}</div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center">
          <span class="sect-lbl">Kontrak Servis, SLA & Garansi</span>
          <button type="button" class="btn-sm-outline" data-action="ctr-ticket" style="margin-left:auto">Buka Ticketing</button>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Kode</th><th>Vendor</th><th>Lingkup</th><th>Aset tercakup</th><th style="text-align:right">SLA respons</th><th>Capaian SLA</th><th>Periode</th><th>Status</th><th>Garansi s/d</th><th style="text-align:right">Nilai/thn</th><th>Sumber</th><th></th></tr></thead>
          <tbody>
            ${cons.length === 0 ? h`<tr><td colspan="12" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada kontrak</td></tr>` : ''}
            ${cons.map(function (c) {
              var pair = OPS.contractStatus(c, tenantId), sl = pair[0], sc = pair[1];
              var ach = OPS.vendorSla(c, wos), wd = OPS.daysUntil(c.warranty);
              var achColor = ach == null ? 'var(--text-300)' : ach >= 90 ? 'var(--up)' : 'var(--down)';
              return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${c.code}</td><td style="font-size:12px;color:var(--text-100);font-weight:500">${c.vendor}</td><td><span class="tag" style="font-size:9.5px">${c.scope}</span></td><td style="font-size:10.5px;font-family:var(--font-mono);color:var(--text-300);max-width:180px">${c.systems || '—'}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px">${c.slaRespHrs} jam</td><td style="font-family:var(--font-mono);font-size:11px;color:${achColor}">${ach == null ? 'Belum ada WO' : ach + '%'}</td><td style="font-size:10.5px;font-family:var(--font-mono);color:var(--text-300);white-space:nowrap">${c.start} → ${c.end}</td><td><span class="badge ${sc}" style="font-size:9px">${sl}</span></td><td style="font-size:10.5px;font-family:var(--font-mono);color:${wd != null && wd < 0 ? 'var(--down)' : 'var(--text-300)'}">${c.warranty || '—'}${wd != null && wd < 0 ? ' (lewat)' : ''}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px">${rp(c.valueYr)}</td><td style="font-size:10.5px;color:var(--text-300)">${c.source}</td><td><button type="button" class="btn-sm-ghost" aria-label="Hapus ${c.code}" data-action="ctr-del" data-id="${c.id}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button></td></tr>`;
            })}
          </tbody></table></div></div>
        <div style="padding:0 16px 12px">${BldUi.sourceNote('kontrak diisi admin gedung; ERP atau sistem kontrak tetap sumber resmi bila nanti tersambung. Capaian SLA = bagian Work Order vendor itu yang direspons dalam batas SLA. Kontrak ditandai segera berakhir bila sisa ≤ ' + OPS.bldThreshold(tenantId, 'contractWarn') + ' hari.')}</div>
      </div>
    </div>`);
  }

  function openForm() {
    st.form = Object.assign({}, EMPTY, { start: OPS.today() });
    var form = st.form;
    var bodyEl = h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px" id="ctr-form">
      ${BldUi.field('Vendor', h`<input class="input" id="kf-vendor" data-cf="vendor" value="" style="width:100%">`, { id: 'kf-vendor' })}
      ${BldUi.field('Lingkup', h`<select class="select" id="kf-scope" data-cf="scope" aria-label="Lingkup" style="width:100%">${SCOPES.map(function (s) { return h`<option value="${s}"${s === 'HVAC' ? ' selected' : ''}>${s}</option>`; })}</select>`, { id: 'kf-scope' })}
      <div style="grid-column:1 / -1">
        <div style="font-size:12px;color:var(--text-300);margin-bottom:6px">Aset tercakup (dari Asset Registry)</div>
        <select class="select" id="kf-systems" data-cf="systems" aria-label="Aset tercakup" multiple size="5" style="width:100%">${st.assets.map(function (a) { return h`<option value="${a.code}">${a.code} · ${SYS.assetName(a)}</option>`; })}</select>
        <div style="font-size:10.5px;color:var(--text-300);margin-top:4px">Tidak ada aset yang cocok bila daftar kosong. Tahan Ctrl/Cmd untuk pilih lebih dari satu.</div>
      </div>
      ${BldUi.field('SLA respons (jam)', h`<input class="input" id="kf-sla" data-cf="slaRespHrs" type="number" value="4" style="width:100%">`, { id: 'kf-sla' })}
      ${BldUi.field('Nilai kontrak/tahun (Rp)', h`<input class="input" id="kf-value" data-cf="valueYr" type="number" value="" style="width:100%">`, { id: 'kf-value' })}
      ${BldUi.field('Mulai', h`<input class="input" id="kf-start" data-cf="start" type="date" value="${form.start}" style="width:100%">`, { id: 'kf-start' })}
      ${BldUi.field('Berakhir', h`<input class="input" id="kf-end" data-cf="end" type="date" value="" style="width:100%">`, { id: 'kf-end' })}
      <div style="grid-column:1 / -1"><span style="font-size:12px;color:var(--text-300)">Dokumen kontrak servis (riwayat versi)</span>
        <div style="display:grid;gap:8px;margin-top:6px">
          <div><input type="file" id="kf-file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" aria-label="Unggah kontrak" style="display:none">
          <button type="button" class="btn-sm-outline" data-doc-upload>${icon('Upload', 12)} Unggah dokumen</button>
          <span style="font-size:10.5px;color:var(--text-300);margin-left:8px">PDF, gambar, atau Word</span></div>
          <div data-doc-list style="display:grid;gap:8px">${docListHtml(form.files || [])}</div>
        </div></div>
      ${BldUi.field('Garansi s/d (opsional)', h`<input class="input" id="kf-warranty" data-cf="warranty" type="date" value="" style="width:100%">`, { id: 'kf-warranty' })}
      ${BldUi.field('Sumber', h`<select class="select" id="kf-source" data-cf="source" aria-label="Sumber kontrak" style="width:100%">${['Input manual', 'ERP'].map(function (s) { return h`<option value="${s}"${s === 'Input manual' ? ' selected' : ''}>${s}</option>`; })}</select>`, { id: 'kf-source' })}
    </div>`;
    var handle = App.ui.modal.open({
      title: 'Tambah Kontrak Vendor', width: 600,
      body: bodyEl,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="ctr-cancel">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="ctr-save" id="ctr-save-btn">Simpan</button>`,
      onClose: function () { st.form = null; },
    });
    handles.push(handle);
    function root() { return handle.el; }
    function read() {
      var r = root();
      function g(k) { var n = r.querySelector('[data-cf="' + k + '"]'); return n ? n.value : ''; }
      var sysSel = r.querySelector('[data-cf="systems"]');
      var chosen = sysSel ? Array.prototype.map.call(sysSel.selectedOptions || [], function (o) { return o.value; }) : [];
      return { vendor: g('vendor'), scope: g('scope'), systems: chosen.join(', '), slaRespHrs: g('slaRespHrs'), valueYr: g('valueYr'), start: g('start'), end: g('end'), warranty: g('warranty'), source: g('source'), files: st.form.files || [] };
    }
    function canSave(ff) { return !!(ff.vendor.trim() && ff.end); }
    function sync() { var b = root().querySelector('#ctr-save-btn'); if (b) b.disabled = !canSave(read()); }
    handle.el.addEventListener('input', sync);
    handle.el.addEventListener('change', function (e) {
      sync();
      if (e.target && e.target.id === 'kf-file' && e.target.files && e.target.files[0]) {
        var file = e.target.files[0];
        e.target.value = '';
        var version = (st.form.files || []).reduce(function (m, d) { return Math.max(m, d.version || 0); }, 0) + 1;
        st.form.files = (st.form.files || []).concat([{ name: file.name, size: file.size, type: file.type, uploadedAt: new Date().toISOString(), version: version }]);
        var listEl = root().querySelector('[data-doc-list]');
        if (listEl) listEl.innerHTML = String(docListHtml(st.form.files));
        var upBtn = root().querySelector('[data-doc-upload]');
        if (upBtn) upBtn.innerHTML = String(h`${icon('Upload', 12)} Unggah versi baru`);
      }
    });
    handle.el.addEventListener('click', function (e) {
      var up = e.target.closest ? e.target.closest('[data-doc-upload]') : null;
      if (up) { var fi = root().querySelector('#kf-file'); if (fi) fi.click(); return; }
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
      if (act === 'ctr-cancel') { try { handle.close(); } catch (err) {} return; }
      if (act !== 'ctr-save') return;
      var ff = read();
      if (!canSave(ff)) return;
      st.cons = OPS.Contracts.add(tenantId, Object.assign({}, ff, { code: OPS.nextCode(st.cons, 'KTR-B'), slaRespHrs: Number(ff.slaRespHrs) || 0, valueYr: Number(ff.valueYr) || 0 }));
      try { handle.close(); } catch (err) {}
      render();
    });
    sync();
  }

  function openDelete(row) {
    var handle = App.ui.modal.open({
      title: 'Hapus kontrak ' + row.code + '?', width: 420,
      body: h`<div style="font-size:12px;color:var(--text-200);line-height:1.6">Kontrak ${row.vendor} dihapus. Work Order yang sudah ada tidak berubah, tetapi capaian SLA vendor ini tidak lagi dihitung.</div>`,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="del-cancel">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="del-confirm">Hapus</button>`,
    });
    handles.push(handle);
    handle.el.addEventListener('click', function (e) {
      var va = e.target.closest ? e.target.closest('[data-va3-action]') : null;
      if (!va) return;
      if (va.getAttribute('data-va3-action') === 'del-confirm') {
        st.cons = OPS.Contracts.remove(tenantId, row.id);
        try { handle.close(); } catch (err) {}
        render();
      } else { try { handle.close(); } catch (err) {} }
    });
  }

  function onClick(e) {
    if (e.target.closest && e.target.closest('[data-action="ctr-ticket"]')) { App.navigate('ticket-all', { module: 'Building' }); return; }
    if (e.target.closest && e.target.closest('[data-action="ctr-add"]')) { openForm(); return; }
    var del = e.target.closest ? e.target.closest('[data-action="ctr-del"]') : null;
    if (del) {
      var row = st.cons.filter(function (c) { return String(c.id) === del.getAttribute('data-id'); })[0];
      if (row) openDelete(row);
    }
  }
  el.addEventListener('click', onClick);
  render();
  return function cleanup() {
    disposed = true;
    handles.forEach(function (hd) { try { hd.close(); } catch (e) {} }); handles = [];
    el.removeEventListener('click', onClick);
  };
});
