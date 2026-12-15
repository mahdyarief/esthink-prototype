// Building · Template Ruang & Aset — port of HEAD:src/screens/BldTemplates.jsx.
// Libs: lib/bldAssetTypes.js (loadAssetTypes, BLD_CATEGORIES), lib/bldOps.js
// (Spaces, loadSpaceTemplates, saveSpaceTemplates, resetSpaceTemplates,
// templateOrigin, builtinTemplate). Helpers: building-ui.js (field, sourceNote).
// SearchSelect (criticality) -> native select; asset picker stays a checkbox
// listbox exactly like the React original.
App.page('bld-templates', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var OPS, TYPES;
  try {
    OPS = await App.lib('lib/bldOps.js');
    TYPES = await App.lib('lib/bldAssetTypes.js');
    await App.load(['js/pages/esopt/building/shared/building-ui.js']);
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var BldUi = window.BldUi;
  var tenantId = ctx.tenantId || null;
  var critC = { Tinggi: 'var(--down)', Sedang: 'var(--warn)', Rendah: 'var(--text-300)' };
  var ORIGIN = { builtin: ['Bawaan', 'badge-unknown'], changed: ['Bawaan, diubah', 'badge-warn'], custom: ['Buatan sendiri', 'badge-info'] };

  var st = { list: OPS.loadSpaceTemplates(tenantId), types: TYPES.loadAssetTypes(tenantId), used: {}, form: null, confirm: null, err: '' };
  (function () {
    var n = {};
    OPS.Spaces.all(tenantId).filter(function (r) { return r.complete; }).forEach(function (r) { n[r.cls] = (n[r.cls] || 0) + 1; });
    st.used = n;
  })();
  var disposed = false;
  var handles = [];

  function commit(next) { st.list = OPS.saveSpaceTemplates(tenantId, next); }

  function render() {
    if (disposed) return;
    var list = st.list, used = st.used;
    var changed = list.filter(function (t) { return OPS.templateOrigin(t) !== 'builtin'; }).length;
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div><h1 class="page-title">Building · Template Ruang & Aset</h1><div class="page-sub">Nilai awal per klasifikasi ruang: criticality, zona kritikal, dan aset yang diharapkan ada</div></div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-sm-outline" data-action="tpl-resetall" ${changed ? '' : 'disabled'}>${icon('RotateCcw', 13)} Kembalikan semua ke bawaan</button>
          <button type="button" class="btn-sm-primary" data-action="tpl-add">${icon('Plus', 13)} Tambah Klasifikasi</button>
        </div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:8px">
          ${icon('LayoutTemplate', 13, { style: 'color:var(--cyan)' })}
          <span class="sect-lbl">Template per Klasifikasi Ruang · ${list.length} klasifikasi</span>
          <button type="button" class="btn-sm-outline" data-action="tpl-goto-spaces" style="margin-left:auto">Buka Gedung & Ruang</button>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Klasifikasi ruang</th><th>Criticality bawaan</th><th>Zona kritikal</th><th>Aset yang diharapkan ada</th><th style="text-align:right">Dipakai</th><th>Asal</th><th>Aksi</th></tr></thead>
          <tbody>
            ${list.map(function (t) {
              var o = OPS.templateOrigin(t), n = used[t.name] || 0;
              var assets = t.assets || [];
              return h`<tr><td style="font-size:12.5px;font-weight:600;color:var(--text-100);white-space:nowrap">${t.name}</td><td><span style="font-size:11.5px;color:${critC[t.crit] || 'var(--text-300)'};font-weight:600">${t.crit}</span></td><td style="font-size:11.5px;white-space:nowrap">${t.critical ? h`<span style="color:var(--down)">${icon('ShieldAlert', 11, { style: 'vertical-align:-1px' })} Ya</span>` : h`<span style="color:var(--text-300)">Tidak</span>`}</td><td>${assets.length ? h`<div style="display:flex;gap:5px;flex-wrap:wrap">${assets.map(function (a) { return h`<span class="tag" style="font-size:10px">${a}</span>`; })}</div>` : h`<span style="font-size:11.5px;color:var(--warn)">Belum ditetapkan</span>`}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11.5px;color:${n ? 'var(--text-100)' : 'var(--text-300)'};white-space:nowrap">${n ? n + ' ruang' : '—'}</td><td><span class="badge ${ORIGIN[o] ? ORIGIN[o][1] : 'badge-unknown'}" style="font-size:9px">${ORIGIN[o] ? ORIGIN[o][0] : o}</span></td><td><div style="display:flex;gap:6px">
              <button type="button" class="btn-sm-ghost" title="Edit template" aria-label="Edit template ${t.name}" data-action="tpl-edit" data-name="${t.name}" style="padding:3px 8px">${icon('Edit2', 12)}</button>
              ${o === 'changed' ? h`<button type="button" class="btn-sm-ghost" title="Kembalikan ke bawaan" aria-label="Kembalikan ${t.name} ke bawaan" data-action="tpl-restore" data-name="${t.name}" style="padding:3px 8px">${icon('RotateCcw', 12)}</button>` : ''}
              <button type="button" class="btn-sm-ghost" title="${n ? 'Masih dipakai ' + n + ' ruang' : 'Hapus klasifikasi'}" aria-label="Hapus klasifikasi ${t.name}" data-action="tpl-del" data-name="${t.name}" ${n > 0 ? 'disabled' : ''} style="padding:3px 8px;color:${n ? 'var(--text-300)' : 'var(--down)'};opacity:${n ? 0.45 : 1}">${icon('Trash2', 12)}</button>
            </div></td></tr>`;
            })}
          </tbody></table></div></div>
        <div style="padding:0 16px 10px">${BldUi.sourceNote('bawaan produk, bisa disesuaikan per pelanggan. Saat klasifikasi dipilih di Gedung & Ruang, criticality dan penanda zona kritikal terisi dari sini dan masih bisa diubah per ruang. Aset diharapkan dipilih dari daftar jenis aset, sehingga kelengkapan aset per zona (lihat BMS Monitoring dan Gedung & Ruang) dicocokkan persis menurut jenisnya. Mengubah template tidak mengubah ruang yang sudah punya data. Klasifikasi yang masih dipakai tidak bisa dihapus.')}</div>
      </div>
    </div>`);
  }

  function openForm(initial) {
    st.err = '';
    st.form = Object.assign({ mode: 'add', name: '', crit: 'Sedang', critical: false, assets: [], draft: '' }, initial || {});
    var form = st.form;
    function bodyHtml() {
      var qv = (form.draft || '').trim().toLowerCase();
      var shownTypes = st.types.filter(function (t) { return !qv || (t.name + ' ' + t.cat).toLowerCase().indexOf(qv) !== -1; });
      var cats = TYPES.BLD_CATEGORIES.filter(function (c) { return shownTypes.some(function (t) { return t.cat === c; }); });
      var orphanFree = form.assets.filter(function (a) { return !st.types.some(function (t) { return t.name === a; }); });
      return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px" id="tpl-form">
        ${form.mode === 'add' ? BldUi.field('Nama klasifikasi', h`<input class="input" id="tf-name" data-tf="name" placeholder="cth. Laboratorium" value="${form.name}" style="width:100%">`, { wide: true, id: 'tf-name' }) : ''}
        ${BldUi.field('Criticality bawaan', h`<select class="select" id="tf-crit" data-tf="crit" aria-label="Criticality bawaan" style="width:100%">${['Tinggi', 'Sedang', 'Rendah'].map(function (c) { return h`<option value="${c}"${form.crit === c ? ' selected' : ''}>${c}</option>`; })}</select>`, { id: 'tf-crit' })}
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200);padding-top:22px"><input class="input" id="tf-critical" data-tf="critical" type="checkbox" ${form.critical ? 'checked' : ''}> Ditandai zona kritikal</label>
        <div style="grid-column:1 / -1">
          <div style="font-size:12px;color:var(--text-300);margin-bottom:6px">Aset yang diharapkan ada · ${form.assets.length} dipilih</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;min-height:26px;margin-bottom:8px">
            ${form.assets.length === 0 ? h`<span style="font-size:11.5px;color:var(--text-300)">Belum ada yang dipilih.</span>` : ''}
            ${form.assets.map(function (a) { return h`<span class="tag" style="font-size:11px;display:inline-flex;align-items:center;gap:4px">${a}<button type="button" aria-label="Hapus ${a}" data-tf-remove="${a}" style="background:none;border:none;color:var(--text-300);cursor:pointer;padding:0;display:flex">${icon('X', 11)}</button></span>`; })}
          </div>
          <div style="position:relative;margin-bottom:6px">
            <span style="position:absolute;left:10px;top:10px;color:var(--text-300);display:flex">${icon('Search', 13)}</span>
            <input class="input" id="tf-draft" data-tf="draft" aria-label="Cari jenis aset" style="padding-left:30px;width:100%" placeholder="Cari jenis aset atau kategori..." value="${form.draft || ''}">
          </div>
          <div role="listbox" aria-multiselectable="true" aria-label="Pilih jenis aset" data-tf-list style="border:1px solid var(--border-base);border-radius:var(--radius);background:var(--bg-overlay);max-height:200px;overflow-y:auto;padding:4px 0">
            ${shownTypes.length === 0 ? h`<div style="padding:10px 12px;font-size:12px;color:var(--text-300)">Tidak ada jenis aset yang cocok.</div>` : ''}
            ${cats.map(function (c) {
              return h`<div><div style="padding:5px 12px 2px;font-size:10px;color:var(--text-300);text-transform:uppercase;letter-spacing:.05em">${c}</div>${shownTypes.filter(function (t) { return t.cat === c; }).map(function (t) {
                return h`<label role="option" aria-selected="${form.assets.indexOf(t.name) !== -1 ? 'true' : 'false'}" style="display:flex;align-items:center;gap:8px;padding:4px 12px 4px 22px;font-size:12px;color:var(--text-100);cursor:pointer"><input class="input" type="checkbox" data-tf-asset="${t.name}" ${form.assets.indexOf(t.name) !== -1 ? 'checked' : ''}>${t.name}</label>`;
              })}</div>`;
            })}
          </div>
          ${orphanFree.length ? h`<div style="font-size:10.5px;color:var(--warn);margin-top:6px">Ada butir lama berupa teks bebas (${orphanFree.join(', ')}). Ganti dengan jenis aset dari daftar supaya kelengkapan dihitung tepat.</div>` : ''}
        </div>
        ${st.err ? h`<div style="grid-column:1 / -1;font-size:11.5px;color:var(--down)" data-tf-err>${st.err}</div>` : ''}
      </div>`;
    }
    var handle = App.ui.modal.open({
      title: form.mode === 'add' ? 'Tambah Klasifikasi' : 'Edit template — ' + form.name, width: 540,
      body: bodyHtml(),
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="tpl-cancel">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="tpl-save">${form.mode === 'add' ? 'Tambah' : 'Simpan'}</button>`,
      onClose: function () { st.form = null; },
    });
    handles.push(handle);
    function root() { return handle.el; }
    function syncFromDom() {
      var r = root();
      var nameEl = r.querySelector('[data-tf="name"]');
      var critEl = r.querySelector('[data-tf="crit"]');
      var crit2El = r.querySelector('[data-tf="critical"]');
      var draftEl = r.querySelector('[data-tf="draft"]');
      if (nameEl) form.name = nameEl.value;
      if (critEl) form.crit = critEl.value;
      if (crit2El) form.critical = crit2El.checked;
      if (draftEl) form.draft = draftEl.value;
    }
    function rerenderBody(focusDraft) {
      syncFromDom();
      var wrap = root().querySelector('#tpl-form');
      var fresh = bodyHtml();
      // Replace the whole grid node.
      if (wrap) { var tmp = document.createElement('div'); tmp.innerHTML = String(fresh); var newNode = tmp.firstChild; wrap.replaceWith(newNode); }
      if (focusDraft) { var d = root().querySelector('[data-tf="draft"]'); if (d) { d.focus(); d.setSelectionRange(d.value.length, d.value.length); } }
    }
    function toggleAsset(name) {
      form.assets = form.assets.indexOf(name) !== -1 ? form.assets.filter(function (a) { return a !== name; }) : form.assets.concat([name]);
      rerenderBody(false);
    }
    handle.el.addEventListener('input', function (e) {
      if (e.target.hasAttribute && e.target.hasAttribute('data-tf') && e.target.getAttribute('data-tf') === 'draft') rerenderBody(true);
      else if (e.target.hasAttribute && (e.target.hasAttribute('data-tf') || e.target.hasAttribute('data-tf-asset'))) syncFromDom();
    });
    handle.el.addEventListener('change', function (e) {
      if (e.target.hasAttribute && e.target.hasAttribute('data-tf-asset')) { toggleAsset(e.target.getAttribute('data-tf-asset')); return; }
      syncFromDom();
    });
    handle.el.addEventListener('click', function (e) {
      var rem = e.target.closest ? e.target.closest('[data-tf-remove]') : null;
      if (rem) { toggleAsset(rem.getAttribute('data-tf-remove')); return; }
      var va = e.target.closest ? e.target.closest('[data-va3-action]') : null;
      if (!va) return;
      var act = va.getAttribute('data-va3-action');
      if (act === 'tpl-cancel') { try { handle.close(); } catch (err2) {} return; }
      if (act !== 'tpl-save') return;
      syncFromDom();
      var name = (form.name || '').trim();
      var rec = { name: name, crit: form.crit, critical: !!form.critical, assets: form.assets };
      if (form.mode === 'add') {
        if (!name) { st.err = 'Nama klasifikasi wajib diisi'; rerenderBody(false); return; }
        if (st.list.some(function (t) { return t.name.toLowerCase() === name.toLowerCase(); })) { st.err = 'Klasifikasi "' + name + '" sudah ada'; rerenderBody(false); return; }
        commit(st.list.concat([rec]));
      } else {
        commit(st.list.map(function (t) { return t.name === form.name ? rec : t; }));
      }
      st.form = null; st.err = '';
      try { handle.close(); } catch (err2) {}
      render();
    });
  }

  function openConfirm(conf) {
    var title = conf.kind === 'reset-all' ? 'Kembalikan semua template ke bawaan?' : 'Hapus klasifikasi ' + conf.name + '?';
    var text = conf.kind === 'reset-all'
      ? 'Semua perubahan pada template bawaan dibatalkan dan klasifikasi buatan sendiri dihapus. Ruang yang sudah punya data tidak berubah.'
      : 'Klasifikasi ini tidak lagi muncul sebagai pilihan di Gedung & Ruang.';
    var handle = App.ui.modal.open({
      title: title, width: 440,
      body: h`<div style="font-size:12px;color:var(--text-200);line-height:1.6">${text}</div>`,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="cf-cancel">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="cf-confirm">${conf.kind === 'reset-all' ? 'Kembalikan' : 'Hapus'}</button>`,
    });
    handles.push(handle);
    handle.el.addEventListener('click', function (e) {
      var va = e.target.closest ? e.target.closest('[data-va3-action]') : null;
      if (!va) return;
      if (va.getAttribute('data-va3-action') === 'cf-confirm') {
        if (conf.kind === 'reset-all') st.list = OPS.resetSpaceTemplates(tenantId);
        else commit(st.list.filter(function (t) { return t.name !== conf.name; }));
        try { handle.close(); } catch (err) {}
        render();
      } else { try { handle.close(); } catch (err) {} }
    });
  }

  function onClick(e) {
    var t = e.target;
    function closest(sel) { return t.closest ? t.closest(sel) : null; }
    if (closest('[data-action="tpl-goto-spaces"]')) { App.navigate('bld-spaces'); return; }
    if (closest('[data-action="tpl-resetall"]')) { openConfirm({ kind: 'reset-all' }); return; }
    if (closest('[data-action="tpl-add"]')) { openForm({ mode: 'add', name: '', crit: 'Sedang', critical: false, assets: [], draft: '' }); return; }
    var ed = closest('[data-action="tpl-edit"]');
    if (ed) {
      var row = st.list.filter(function (x) { return x.name === ed.getAttribute('data-name'); })[0];
      if (row) openForm({ mode: 'edit', name: row.name, crit: row.crit, critical: !!row.critical, assets: (row.assets || []).slice(), draft: '' });
      return;
    }
    var rs = closest('[data-action="tpl-restore"]');
    if (rs) {
      var b = OPS.builtinTemplate(rs.getAttribute('data-name'));
      if (b) commit(st.list.map(function (x) { return x.name === rs.getAttribute('data-name') ? b : x; }));
      render();
      return;
    }
    var del = closest('[data-action="tpl-del"]');
    if (del) openConfirm({ kind: 'delete', name: del.getAttribute('data-name') });
  }
  el.addEventListener('click', onClick);
  render();
  return function cleanup() {
    disposed = true;
    handles.forEach(function (hd) { try { hd.close(); } catch (e) {} }); handles = [];
    el.removeEventListener('click', onClick);
  };
});
