// bi-drill-menu.js — menu Telusuri pada kartu visual dashboard: filter dashboard,
// rinci per dimensi, baris data di balik angka, dan buka di Explore.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;
  var MAX_DIMS = 4;
  var closeMenu = function () {}, rowsDialog = null;

  /** items: [{ icon, label, hint, disabled, more, run }]. `more`: daftar butir pengganti saat butir itu dipilih. */
  function showMenu(o) {
    closeMenu();
    var node = document.createElement('div'), items = o.items;
    node.className = 'esthink-theme';
    node.setAttribute('role', 'menu');
    node.setAttribute('aria-label', 'Telusuri ' + o.title);
    node.setAttribute('data-bi-drill-menu', '');
    node.style.cssText = 'position:fixed;z-index:2100;box-sizing:border-box;width:max-content;min-width:200px;max-width:min(320px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;padding:4px;background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:8px;box-shadow:var(--shadow-lg)';
    var minHeight = innerWidth <= 600 ? 44 : 32;
    function draw(focusAt) {
      node.innerHTML = String(h`<div role="presentation" style="padding:4px 8px 6px;font-size:11px;color:var(--text-300);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${o.title}</div>${items.map(function (it, i) {
        return h`<button type="button" role="menuitem" tabindex="-1" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-drill-item="${i}"${it.disabled ? h` aria-disabled="true"` : ''} style="display:flex;width:100%;height:auto;min-height:${minHeight}px;padding:5px 8px;gap:8px;justify-content:flex-start;text-align:left;white-space:normal;font-weight:500;opacity:${it.disabled ? 0.65 : 1}">${App.icon(it.icon, 13)}<span style="min-width:0;overflow-wrap:anywhere">${it.label}${it.hint ? h`<span style="display:block;font-size:10.5px;font-weight:400;color:var(--text-300)">${it.hint}</span>` : ''}</span></button>`;
      })}`);
      var w = node.offsetWidth, t = node.offsetHeight;
      node.style.left = Math.max(8, Math.min(o.at.x, innerWidth - w - 8)) + 'px';
      node.style.top = Math.max(8, Math.min(o.at.y, innerHeight - t - 8)) + 'px';
      buttons()[focusAt].focus();
    }
    function buttons() { return Array.from(node.querySelectorAll('[role="menuitem"]')); }
    function listen(method) {
      document[method]('keydown', onKey, true);
      ['pointerdown', 'wheel', 'touchmove'].forEach(function (t) { document[method](t, onOutside, true); });
      window[method]('resize', close);
    }
    function close() {
      listen('removeEventListener');
      node.remove();
      closeMenu = function () {};
    }
    function onOutside(e) { if (!node.contains(e.target)) close(); }
    // Di fase tangkap supaya Esc hanya menutup menu, tidak ikut keluar dari mode layar.
    function onKey(e) {
      var step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) {
        var list = buttons(), i = list.indexOf(document.activeElement);
        list[(i + step + list.length) % list.length].focus();
      } else if (e.key === 'Escape' || e.key === 'Tab') {
        close();
        o.restoreFocus();
      }
      if (step || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); }
    }
    node.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-bi-drill-item]');
      var i = btn ? +btn.getAttribute('data-bi-drill-item') : -1, it = items[i];
      if (!it || it.disabled) return;
      if (it.more) { items = it.more; draw(i); return; }
      close();
      o.restoreFocus();
      it.run();
    });
    document.body.appendChild(node);
    draw(0);
    listen('addEventListener');
    closeMenu = close;
  }

  function rowsTable(B, SH, list, filters) {
    var m = list.measure;
    var lewat = Object.keys(filters).filter(function (d) { return !B.BI_DIMS.some(function (x) { return x.id === d && x.tables.indexOf(m.table) >= 0; }); });
    var jumlah = list.count.toLocaleString('id-ID');
    return h`<div data-bi-rows="${m.id}" style="margin-bottom:18px">
      <div style="font-weight:700;font-size:13px">${m.label}</div>
      <div style="font-size:11.5px;color:var(--text-300);margin-bottom:6px">${list.table} · ${list.rows.length < list.count ? list.rows.length + ' baris pertama dari ' + jumlah + ' baris' : jumlah + ' baris'}${lewat.length ? ' · Tabel ini tidak punya ' + lewat.map(function (d) { return SH.dimName(B, d); }).join(', ') + ', jadi filternya tidak berlaku' : ''}</div>
      ${list.rows.length ? h`<div tabindex="0" role="group" aria-label="Baris ${m.label}" style="max-height:300px;overflow:auto"><table class="table dtable"><thead><tr>${list.dims.map(function (d) { return h`<th>${d.label}</th>`; })}<th style="text-align:right">${m.label}</th></tr></thead><tbody>${list.rows.map(function (r) {
        return h`<tr>${list.dims.map(function (d) { return h`<td>${B.dimLabel(d.id, r[d.id])}</td>`; })}<td style="text-align:right;font-family:var(--font-mono);font-size:12px">${B.fmtValue(r[m.id], m.fmt)}</td></tr>`;
      })}</tbody></table></div>` : ''}
    </div>`;
  }
  function showRows(o, query, clash) {
    var B = o.B, SH = o.SH;
    var res = clash ? { lists: [] } : B.sourceRows(query);
    var syarat = Object.keys(query.filters).map(function (d) { return SH.dimName(B, d) + ' = ' + (query.filters[d].map(function (v) { return B.dimLabel(d, v); }).join(', ') || 'tidak ada yang cocok'); });
    rowsDialog = ui.modal.open({
      title: 'Baris data', sub: [o.title, SH.rangeText(query)].concat(syarat).join(' · '), width: 860,
      onClose: function () { rowsDialog = null; },
      body: res.denied
        ? ui.emptyState({ icon: 'ShieldOff', title: 'Tidak ada akses', hint: 'Anda tidak memiliki akses ke baris data widget ini.' })
        : res.lists.length ? h`<div>${res.lists.map(function (l) { return rowsTable(B, SH, l, query.filters); })}</div>`
        : ui.emptyState({ icon: 'Table2', title: 'Tidak ada baris', hint: 'Tidak ada baris data untuk filter ini.' })
    });
  }

  /** o: { B, SH, ctx, visual, title, dataset, dims, pick, filtered, at, onFilter, onDrill, restoreFocus, navigate }.
   *  visual: hasil rincian yang sedang tampil. dims: id dimensi model. pick: { dim, value, also } yang diklik, atau null.
   *  onFilter kosong bila nilai itu tidak boleh dijadikan filter. */
  function open(o) {
    var B = o.B, SH = o.SH, pick = o.pick;
    var data = SH.visualData(B, o.visual, o.ctx), query = data.query;
    if (!query) { ui.toast('info', 'Belum ada data untuk ditelusuri di visual ini.'); return; }
    query = Object.assign({}, query, { filters: Object.assign({}, query.filters) });
    var picks = SH.picksOf(pick);
    picks.forEach(function (x) { query.filters[x.dim] = [x.value]; });
    var label = picks.map(function (x) { return B.dimLabel(x.dim, x.value); });
    var used = query.dims.concat(Object.keys(query.filters));
    var awal = pick && o.onFilter ? [{ icon: o.filtered ? 'X' : 'Filter', label: (o.filtered ? 'Hapus filter ' : 'Filter dashboard: ') + label[0], run: o.onFilter }] : [];
    var rinci = B.breakoutDims(Object.assign({ used: used }, query)).filter(function (d) { return o.dims.indexOf(d.id) >= 0; })
      .map(function (d) { return { icon: 'ArrowDownToLine', label: 'Rinci per ' + d.label, run: function () { o.onDrill(d.id); } }; });
    var akhir = [];
    if (SH.can('explore.use')) {
      var takMuat = Object.keys(query.filters).filter(function (d) { return query.filters[d].length !== 1; });
      // Yang berbeda dari kartunya disebutkan, supaya angka yang tidak sama tidak dikira salah.
      var semuaNilai = data.cut && !pick ? 'Semua ' + SH.dimName(B, query.dims[0]) + ', bukan hanya ' + data.rows.length + ' yang tampil' : '';
      var beda = [semuaNilai, query.measures.length > B.MAX_EXPLORE_MEASURES ? B.MAX_EXPLORE_MEASURES + ' metrik pertama dari ' + query.measures.length : '',
        query.dims.length > 2 ? '2 dimensi pertama dari ' + query.dims.length : ''].filter(Boolean).join(' · ');
      akhir = [
        { icon: 'Table2', label: 'Lihat baris data', hint: semuaNilai, run: function () { showRows(o, query, data.clash); } },
        { icon: 'ExternalLink', label: 'Buka di Explore', disabled: takMuat.length > 0,
          hint: takMuat.length ? 'Alamat Explore hanya memuat satu nilai per filter, sedangkan filter ' + takMuat.map(function (d) { return SH.dimName(B, d); }).join(', ') + ' di visual ini tidak.'
            : beda,
          run: function () { o.navigate('esthink-bi-explore', B.exploreParams({ dataset: o.dataset, row: query.dims[0], col: query.dims[1], measures: query.measures, range: query, filters: query.filters })); } }
      ];
    }
    var semua = awal.concat(rinci, akhir);
    if (!semua.length) { ui.toast('info', 'Tidak ada rincian lain untuk visual ini.'); return; }
    showMenu({
      title: [o.title].concat(label).join(' · '), at: o.at, restoreFocus: o.restoreFocus,
      items: rinci.length > MAX_DIMS ? awal.concat(rinci.slice(0, MAX_DIMS), { icon: 'ChevronDown', label: 'Dimensi lain…', more: semua }, akhir) : semua
    });
  }

  window.__biDrillMenu = {
    open: open,
    isOpen: function () { return !!rowsDialog || !!document.querySelector('[data-bi-drill-menu]'); },
    closeMenu: function () { closeMenu(); },
    closeAll: function () { closeMenu(); if (rowsDialog) rowsDialog.close(); }
  };
})();
