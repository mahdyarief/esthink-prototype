// bi-dash-viewer.js — ported gallery + viewer from BiDashboards.jsx (incl.
// PinnedDashboard). Loaded by esthink-bi-dash.js and esthink-pinned.js via App.load.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };
  var VIS_ICON = { kpi: 'Hash', bar: 'BarChart3', hbar: 'BarChartHorizontal', stacked: 'BarChartBig', line: 'LineChart', area: 'AreaChart', combo: 'Combine', donut: 'PieChart', scatter: 'ScatterChart', table: 'Table2', matrix: 'Grid3x3', heatmap: 'Grid2x2', gauge: 'Gauge', funnel: 'Filter', denah: 'Map', text: 'Type' };
  var ROLES = ['Organization Admin', 'Outlet Manager', 'Operations', 'Commercial', 'CX Manager', 'Executive Viewer'];
  var INTERVALS = [[30, '30 detik'], [60, '1 menit'], [300, '5 menit']];

  function mount(el, ctx, intel) {
    var B = ctx._B, SH = ctx._SH;
    var clone = SH.clone;
    var destroyed = false, destroys = [], pendingMounts = [], tvTimer = null;
    var studio = SH.createStudio(B, function () { if (!suppress) render(); });
    var suppress = false;
    var openId = ctx.params && ctx.params.open ? ctx.params.open : null;
    var domain = 'Semua';
    var range = null, site = 'all', slicerVals = {}, cross = null;
    var tv = false, every = 60, tick = new Date();
    var modal = null, shareRoles = null, sched = null, schedEmail = '';
    var shareDashRoles = null;

    function update(fn) {
      suppress = true;
      studio.update(fn);
      suppress = false;
    }
    function dashById(id) { return studio.get().dashboards.find(function (d) { return d.id === id; }); }
    function dup(d) {
      var c = clone(d); c.id = B.uid('dash'); c.name = d.name + ' (salinan)'; c.kind = 'custom'; c.owner = 'Citra Lestari'; c.updated = '25 Nov 2026';
      if (c.status === 'Draf') c.pinned = false;
      update(function (s) { return Object.assign({}, s, { dashboards: s.dashboards.concat([c]) }); });
      ui.toast('success', 'Salinan dibuat · bisa diubah bebas tanpa mengganggu template');
      return c;
    }
    function thumbHtml(d) {
      var cells = (d.visuals || []).slice(0, 8).map(function (v) {
        var bg = v.type === 'kpi' ? 'rgba(99,102,241,.25)' : v.type === 'text' ? 'rgba(100,116,139,.18)' : 'rgba(14,165,233,.2)';
        return h`<div style="grid-column:span ${v.w};background:${bg};border-radius:3px;height:${v.h === 1 ? 14 : 26}px"></div>`;
      });
      return h`<div style="display:grid;grid-template-columns:repeat(12,1fr);gap:3px;background:var(--bg-overlay);border-radius:6px;padding:6px;height:74px;overflow:hidden">${cells}</div>`;
    }

    function renderGallery() {
      var st = studio.get();
      var count = function (x) { return st.dashboards.filter(function (d) { return x === 'Semua' || B.dashDomain(d) === x; }).length; };
      var list = st.dashboards.filter(function (d) { return domain === 'Semua' || B.dashDomain(d) === domain; });
      var chips = [[h`Semua`], ].length; // placeholder removed below
      var chipBtns = ['Semua'].concat(B.BI_DOMAINS).map(function (x) {
        var on = domain === x;
        return h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-domain="${x}" aria-pressed="${on ? 'true' : 'false'}" style="border:1px solid var(--border-base);background:${on ? 'rgba(99,102,241,.12)' : 'transparent'};color:${on ? '#4F46E5' : 'var(--text-200)'};font-weight:${on ? 700 : 500}">${x} <span style="color:var(--text-300);font-weight:400">${count(x)}</span></button>`;
      });
      var cards = list.map(function (d) {
        var pinnedPill = d.pinned && d.status !== 'Draf' ? h`<div>${SH.pill('Tampil di Intelligence › ' + B.dashDomain(d), 'ok')}</div>` : '';
        var kindPill = d.kind === 'template' ? SH.pill('Template', 'info') : d.status === 'Draf' ? SH.pill('Draf', 'neutral') : SH.pill('Buatan sendiri', 'neutral');
        var secondBtn = d.kind === 'template'
          ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-dup-open="${d.id}">${icon('Copy', 12)} Salin &amp; ubah</button>`
          : h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-edit="${d.id}">${icon('Pencil', 12)} Edit</button>`;
        return h`<div class="card px-[14px] py-[14px]" style="display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;justify-content:space-between;gap:8px">
            <div style="display:flex;gap:8px;align-items:center;min-width:0">${icon('LayoutDashboard', 16, { style: 'color:var(--cyan);flex-shrink:0' })}<b style="font-size:13px">${d.name}</b></div>
            ${kindPill}
          </div>
          ${pinnedPill}
          ${thumbHtml(d)}
          <div style="font-size:11px;color:var(--text-300)">${d.domain} · ${(d.visuals || []).length} visual · ${d.owner} · ${d.updated}</div>
          <div style="font-size:11px;color:var(--text-300)">${icon('Users', 11)} ${(d.share && d.share.roles || []).join(', ')}${d.schedule ? ' · Terjadwal ' + String(d.schedule.freq).toLowerCase() : ''}</div>
          <div style="display:flex;gap:6px;margin-top:auto">
            <button type="button" class="btn-sm" data-bi-open-dash="${d.id}">Buka</button>
            ${secondBtn}
          </div>
        </div>`;
      });
      var empty = list.length ? '' : h`<div style="font-size:12px;color:var(--text-300);padding:16px">Belum ada dashboard untuk domain ini.</div>`;
      el.innerHTML = String(ui.esthinkPage({
        title: 'Dashboard', domain: 'Analytics Studio · Langkah 4',
        subtitle: 'Template domain dari Estrada dan dashboard buatan tim. Template bisa disalin lalu diubah sendiri; isinya tetap dibatasi site yang ditugaskan ke tiap user.',
        actions: h`<button type="button" class="btn-sm" data-bi-new-report>${icon('Plus', 13)} Report baru</button>`,
        body: h`<div>${SH.stepBar(4)}
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px" role="group" aria-label="Filter domain">${chipBtns}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;margin-bottom:16px">${cards}${empty}</div>
        </div>`
      }));
    }

    function q(st, filters, dims, measures) {
      return B.runQuery({ dims: dims, measures: measures, filters: filters, from: range.from, to: range.to, measureDefs: st.measures, calcDefs: st.calcs });
    }
    function flat(v) { return ['kpi', 'gauge'].indexOf(v.type) >= 0; }

    function renderViewer(dash) {
      var st = studio.get();
      var ds = st.datasets.find(function (d) { return d.id === dash.dataset; }) || st.datasets[0];
      if (!ds) { el.innerHTML = String(ui.emptyState({ icon: 'Layers', title: 'Belum ada model data' })); return; }
      if (!range) range = clone(dash.range || ds.range || SH.DEFAULT_RANGE);
      var F = B.fieldsOf(ds, st.measures, st.calcs);
      var filters = clone(slicerVals);
      Object.keys(filters).forEach(function (k) { if (!filters[k] || !filters[k].length) delete filters[k]; });
      if (site !== 'all') filters[ds.siteDim] = [site];
      if (cross) filters[cross.dim] = [cross.value];
      var vctx = { measureDefs: st.measures, calcDefs: st.calcs, filters: filters, from: range.from, to: range.to };
      var dom = B.dashDomain(dash);

      var summary = [];
      try {
        summary = (dash.visuals || []).filter(function (v) { return ['table', 'text'].indexOf(v.type) < 0 && v.values && v.values.length; }).slice(0, 4).map(function (v) {
          var r = q(st, filters, flat(v) ? [] : (v.axis || []).slice(), v.values);
          return B.insightFor(Object.assign({}, v, { legend: [] }), r.rows, st.measures, st.calcs);
        }).filter(Boolean);
      } catch (e) { summary = []; }
      var breached = [];
      (dash.visuals || []).filter(function (v) { return v.alert && v.values && v.values.length; }).forEach(function (v) {
        var r = q(st, filters, flat(v) ? [] : (v.axis || []).slice(0, 1), [v.values[0]]);
        var hit = r.rows.filter(function (row) { return SH.cmp(row[v.values[0]], v.alert); });
        if (hit.length) breached.push({ v: v, hit: hit });
      });

      function exportCsv() {
        var lines = [];
        (dash.visuals || []).filter(function (v) { return v.type !== 'text'; }).forEach(function (v) {
          var dims2 = flat(v) ? [] : (v.axis || []).concat(v.legend || []);
          var r = q(st, filters, dims2, v.values || []);
          lines.push('"' + (v.title || SH.autoTitle(v, st.measures, st.calcs, B)) + '"');
          lines.push(dims2.map(function (d) { return SH.dimName(B, d); }).concat((v.values || []).map(function (id) { return SH.measureOf(id, st.measures, st.calcs).label; })).join(';'));
          r.rows.forEach(function (row) {
            lines.push(dims2.map(function (d) { return B.dimLabel(d, row[d]); }).concat((v.values || []).map(function (id) { return row[id] == null ? '' : String(Math.round(row[id] * 100) / 100).replace('.', ','); })).join(';'));
          });
          lines.push('');
        });
        var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a');
        var url = URL.createObjectURL(blob);
        a.href = url;
        a.download = String(dash.name).replace(/[^\w]+/g, '-').toLowerCase() + '-' + range.from + '_' + range.to + '.csv';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        ui.toast('success', 'Data semua visual diekspor (CSV, bisa dibuka di Excel)');
      }
      window.__biExportCsv = exportCsv;

      var cardSpecs = [];
      var cards = (dash.visuals || []).map(function (v) {
        var built = SH.visualCardHtml(B, v, vctx, {
          readOnly: true, cross: cross,
          iconFor: function (t) { return VIS_ICON[t] || 'Hash'; },
          onPick: function (dim, value) {
            cross = cross && String(cross.value) === String(value) && cross.dim === dim ? null : { dim: dim, value: value };
            render();
          }
        });
        if (built.chartSpec) cardSpecs.push({ vid: v.id, spec: built.chartSpec, onPick: function (dim, value) {
          cross = cross && String(cross.value) === String(value) && cross.dim === dim ? null : { dim: dim, value: value };
          render();
        } });
        return built.html;
      });
      var grid = h`<div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10px">${cards}</div>`;
      var crossTag = cross ? h`<div style="margin-bottom:10px"><span class="tag" style="display:inline-flex;gap:6px;align-items:center">${icon('MousePointerClick', 12)} ${SH.dimName(B, cross.dim)} = ${B.dimLabel(cross.dim, cross.value)} <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:2px" aria-label="Hapus filter" data-bi-clear-cross>${icon('X', 11)}</button></span></div>` : '';
      var breachCard = breached.length ? h`<div class="card px-[12px] py-[12px]" style="border-left:3px solid var(--down)">
          <div style="font-weight:700;font-size:12.5px;margin-bottom:4px">Alert aktif dari visual</div>
          ${breached.map(function (x) {
            var v = x.v, hit = x.hit;
            var detail = (!flat(v) && v.axis && v.axis[0]) ? ' (' + hit.slice(0, 3).map(function (r) { return B.dimLabel(v.axis[0], r[v.axis[0]]); }).join(', ') + (hit.length > 3 ? '…' : '') + ')' : '';
            var what = (!flat(v) && v.axis && v.axis[0]) ? hit.length + ' ' + String(SH.dimName(B, v.axis[0])).toLowerCase() : 'nilai';
            return h`<div style="font-size:11.5px;margin-bottom:6px"><b>${v.title || SH.autoTitle(v, st.measures, st.calcs, B)}</b>: ${what} melewati ${v.alert.op} ${v.alert.value}${detail}</div>`;
          })}
          <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-go-alerts>Buka Alert &amp; Actions</button>
        </div>` : '';
      var breachTv = breached.length ? h`<div class="card px-[12px] py-[8px]" style="margin-bottom:10px;border-left:3px solid var(--down);font-size:12.5px"><b>Alert aktif:</b> ${breached.map(function (x) { return (x.v.title || SH.autoTitle(x.v, st.measures, st.calcs, B)) + ' (' + x.hit.length + ')'; }).join(' · ')}</div>` : '';

      if (tv) {
        var siteText = site === 'all' ? 'Semua ' + String(SH.dimName(B, ds.siteDim)).toLowerCase() : site;
        el.innerHTML = String(h`<div role="dialog" aria-label="Mode layar ${dash.name}" style="position:fixed;inset:0;zIndex:2000;background:var(--bg-base,#f4f6fa);overflow:auto;padding:14px 20px">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;flex-wrap:wrap">
            ${icon('MonitorPlay', 18, { style: 'color:var(--cyan)' })}
            <div style="font-size:18px;font-weight:700;color:var(--text-100)">${dash.name}</div>
            <span style="font-size:12px;color:var(--text-300)">${siteText} · ${range.from} – ${range.to}</span>
            <span style="margin-left:auto;font-size:12px;color:var(--text-200);display:inline-flex;align-items:center;gap:6px">${icon('RefreshCw', 12)} Diperbarui ${tick.toLocaleTimeString('id-ID')} · tiap
              <select aria-label="Interval pembaruan" data-bi-tv-every class="select" style="width:auto;padding:3px 6px">${INTERVALS.map(function (p) { return h`<option value="${p[0]}"${every === p[0] ? h` selected` : ''}>${p[1]}</option>`; })}</select>
            </span>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-tv-exit>${icon('X', 12)} Keluar (Esc)</button>
          </div>
          ${crossTag}${breachTv}
          <div data-bi-tv-grid>${grid}</div>
        </div>`);
        mountCards(cardSpecs);
        return;
      }

      var pinBtn = dash.status === 'Draf'
        ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" disabled title="Publikasikan dulu supaya bisa ditampilkan di Intelligence">${dash.pinned ? h`${icon('PinOff', 12)} Lepas dari Intelligence` : h`${icon('Pin', 12)} Tampilkan di Intelligence`}</button>`
        : h`<button type="button" class="${dash.pinned ? 'btn-sm' : 'btn-sm-outline'}" data-variant="${dash.pinned ? '' : 'outline'}" data-size="sm" aria-pressed="${dash.pinned ? 'true' : 'false'}" data-bi-toggle-pin title="${dash.pinned ? 'Sedang tampil di menu Intelligence › ' + dom + '. Klik untuk melepas.' : 'Tampilkan sebagai menu di Intelligence › ' + dom}">${dash.pinned ? h`${icon('PinOff', 12)} Lepas dari Intelligence` : h`${icon('Pin', 12)} Tampilkan di Intelligence`}</button>`;
      var actions = intel
        ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-tv-enter title="Tampilkan memenuhi layar dengan pembaruan otomatis">${icon('MonitorPlay', 12)} Mode layar</button>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-export>${icon('FileDown', 12)} Excel</button>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-print>${icon('Printer', 12)} PDF</button>
            <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-back-studio title="Edit, bagikan, atau jadwalkan di Analytics Studio">${icon('Pencil', 12)} Kelola di Studio</button>
            <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-unpin-open style="color:var(--down)" title="Hilangkan dari menu Intelligence. Dashboard tetap ada di Analytics Studio.">${icon('PinOff', 12)} Lepas dari Intelligence</button>`
        : h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-back>${icon('ArrowLeft', 13)} Semua dashboard</button>
            ${dash.kind === 'template'
              ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-dup-open2="${dash.id}">${icon('Copy', 12)} Salin &amp; ubah</button>`
              : h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-edit="${dash.id}">${icon('Pencil', 12)} Edit</button>`}
            ${pinBtn}
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-tv-enter title="Tampilkan memenuhi layar dengan pembaruan otomatis">${icon('MonitorPlay', 12)} Mode layar</button>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-share-open>${icon('Share2', 12)} Bagikan</button>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-sched-open>${icon('CalendarClock', 12)} Jadwalkan</button>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-export>${icon('FileDown', 12)} Excel</button>
            <button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-print>${icon('Printer', 12)} PDF</button>`;

      var summaryLis = summary.map(function (s) { return h`<li>${s}</li>`; });
      var summaryCard = h`<div class="card px-[12px] py-[12px]" style="background:rgba(139,92,246,.06)">
        <div style="font-weight:700;font-size:12.5px;margin-bottom:4px">${icon('Sparkles', 13, { style: 'color:#8B5CF6' })} AI Insight · ringkasan halaman</div>
        <ul style="margin:0;padding-left:18px;font-size:12px;line-height:1.7;color:var(--text-200)">${summaryLis.length ? summaryLis : h`<li>Belum cukup data untuk ringkasan.</li>`}</ul>
      </div>`;

      el.innerHTML = String(ui.esthinkPage({
        title: dash.name,
        domain: intel ? 'Intelligence · ' + dom : 'Dashboard · ' + dash.domain,
        subtitle: dash.owner + ' · diperbarui ' + dash.updated + ' · dibagikan ke ' + ((dash.share && dash.share.roles) || []).join(', '),
        actions: actions,
        body: h`<div>
          <div class="card px-[10px] py-[10px]" style="margin-bottom:10px;display:flex;flex-direction:row;flex-wrap:wrap;gap:10px;align-items:center">${SH.slicersHtml(B, dash, { range: range, site: site, slicerVals: slicerVals }, {}, { siteDim: ds.siteDim, dims: F.dims, readOnly: true })}</div>
          ${crossTag}
          <div style="display:grid;grid-template-columns:${breached.length ? '2fr 1fr' : '1fr'};gap:10px;margin-bottom:10px">${summaryCard}${breachCard}</div>
          ${grid}
        </div>`
      }));
      mountCards(cardSpecs);
      if (modal === 'share') openShare(dash);
      else if (modal === 'schedule') openSchedule(dash);
      else if (modal === 'unpin') openUnpin(dash);
    }

    function mountCards(cardSpecs) {
      cardSpecs.forEach(function (entry) {
        var host = el.querySelector('[data-bi-card="' + entry.vid + '"] [data-bi-chart-host]');
        if (host) { SH.setB(B); var _pm2 = SH.mountChart(host, entry.spec, entry.onPick); pendingMounts.push(_pm2); _pm2.then(function (d) { if (destroyed) { try { if (d) d(); } catch (e) {} } else if (d) destroys.push(d); }); }
      });
    }
    function saveDash(id, p) {
      update(function (s) { return Object.assign({}, s, { dashboards: s.dashboards.map(function (d) { return d.id === id ? Object.assign({}, d, p) : d; }) }); });
    }
    function togglePin(dash) {
      var next = !dash.pinned;
      var dom2 = B.dashDomain(dash);
      saveDash(dash.id, { pinned: next });
      ui.toast('success', next ? 'Dashboard tampil di menu Intelligence › ' + dom2 : 'Dashboard dilepas dari menu Intelligence');
      if (!next && intel) ctx.navigate('esthink-bi-dash', { open: dash.id });
    }

    function openShare(dash) {
      if (!shareRoles) shareRoles = clone((dash.share && dash.share.roles) || []);
      var rows = ROLES.map(function (r) {
        var dis = r === 'Organization Admin';
        return h`<label style="display:flex;gap:8px;align-items:center;padding:6px 2px;border-bottom:1px solid var(--border-dim);font-size:12.5px"><input type="checkbox" data-bi-share-role="${r}"${shareRoles.indexOf(r) >= 0 ? h` checked` : ''}${dis ? h` disabled` : ''} class="input" style="width:auto;flex:none">${r}</label>`;
      });
      var handle = ui.modal.open({ title: 'Bagikan dashboard', sub: dash.name, width: 500, onClose: function(){ modal=null; },
        body: h`<div style="font-size:12px;color:var(--text-300);margin-bottom:8px">Pilih role yang boleh melihat. Isi tetap dibatasi site yang ditugaskan ke tiap user.</div>${rows}`,
        footer: h`<button type="button" class="btn-sm" data-bi-share-save ${!shareRoles.length ? h`disabled` : ''}>Simpan</button>` });
      handle.el.addEventListener('change', function (e) {
        var cb = e.target.closest && e.target.closest('[data-bi-share-role]');
        if (!cb) return;
        var r = cb.getAttribute('data-bi-share-role');
        shareRoles = cb.checked ? shareRoles.concat([r]) : shareRoles.filter(function (x) { return x !== r; });
        shareDashRoles = shareRoles.slice();
        var btn = handle.el.querySelector('[data-bi-share-save]');
        if (btn) btn.disabled = !shareRoles.length;
      });
      handle.el.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('[data-bi-share-save]')) {
          saveDash(dash.id, { share: { roles: shareRoles.slice() } });
          modal = null; shareRoles = null; handle.close();
          ui.toast('success', 'Akses dashboard diperbarui');
          render();
        }
      });
    }
    function openSchedule(dash) {
      if (!sched) sched = clone(dash.schedule || { freq: 'Mingguan', day: 'Senin', time: '07:00', to: [] });
      function bodyHtml() {
        var freqOpts = ['Harian', 'Mingguan', 'Bulanan'].map(function (x) { return h`<option value="${x}"${sched.freq === x ? h` selected` : ''}>${x}</option>`; });
        var dayOpts = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Tanggal 1'].map(function (x) { return h`<option value="${x}"${sched.day === x ? h` selected` : ''}>${x}</option>`; });
        var tags = (sched.to || []).map(function (t2) { return h`<span class="tag">${t2} <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:1px" aria-label="Hapus ${t2}" data-bi-sched-rm="${t2}">${icon('X', 10)}</button></span>`; });
        return h`<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:0 10px">
          ${ui.field({ label: 'Frekuensi', span: 1, control: h`<select data-bi-sched-field="freq" class="select">${freqOpts}</select>` })}
          ${ui.field({ label: 'Hari', span: 1, control: h`<select data-bi-sched-field="day" class="select"${sched.freq === 'Harian' ? h` disabled` : ''}>${dayOpts}</select>` })}
          ${ui.field({ label: 'Jam', span: 1, control: h`<input type="time" data-bi-sched-field="time" value="${sched.time}" class="input">` })}
          ${ui.field({ label: 'Penerima', span: 3, hint: 'Hanya user tenant. Isi email mengikuti akses site tiap penerima.', control: h`<div style="display:flex;gap:6px"><input data-bi-sched-email value="${schedEmail}" placeholder="nama@perusahaan.co.id" class="input"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-sched-add ${schedEmail.indexOf('@') < 0 ? h`disabled` : ''}>Tambah</button></div>` })}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">${tags}</div>
        <div style="margin-top:10px">${ui.inlineNotice({ tone: 'info', body: 'Email berisi PDF dashboard dan ringkasan AI Insight, dengan filter bawaan dashboard (rentang bawaan, semua site sesuai akses).' })}</div>`;
      }
      function footerHtml() {
        return h`${dash.schedule ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-sched-del>Hapus jadwal</button>` : ''}<button type="button" class="btn-sm" data-bi-sched-save ${!(sched.to || []).length ? h`disabled` : ''}>Simpan jadwal</button>`;
      }
      var handle = ui.modal.open({ title: 'Jadwalkan kiriman email', sub: dash.name, width: 520, onClose: function(){ modal=null; }, body: bodyHtml(), footer: footerHtml() });
      function refresh(keepFocus) {
        handle.setBody(bodyHtml()); handle.setFooter(footerHtml());
        if (keepFocus) {
          var inp = handle.el.querySelector('[data-bi-sched-email]');
          if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
        }
      }
      function addEmail() {
        if (schedEmail.indexOf('@') < 0) return;
        sched = Object.assign({}, sched, { to: (sched.to || []).concat([schedEmail]) });
        schedEmail = ''; refresh(true);
      }
      handle.el.addEventListener('input', function (e) {
        var t = e.target;
        if (t.matches && t.matches('[data-bi-sched-email]')) { schedEmail = t.value; refresh(true); return; }
        var f = t.closest && t.closest('[data-bi-sched-field]');
        if (f) { var k = f.getAttribute('data-bi-sched-field'); var o2 = Object.assign({}, sched); o2[k] = t.value; sched = o2; refresh(k === 'time'); }
      });
      handle.el.addEventListener('change', function (e) {
        var t = e.target;
        if (t.matches && t.matches('[data-bi-sched-email]')) { schedEmail = t.value; refresh(true); return; }
        var f = t.closest && t.closest('[data-bi-sched-field]');
        if (f) { var k = f.getAttribute('data-bi-sched-field'); var o2 = Object.assign({}, sched); o2[k] = t.value; sched = o2; refresh(false); }
      });
      handle.el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-bi-sched-email]')) { e.preventDefault(); addEmail(); }
      });
      handle.el.addEventListener('click', function (e) {
        var rm = e.target.closest && e.target.closest('[data-bi-sched-rm]');
        if (rm) { sched = Object.assign({}, sched, { to: sched.to.filter(function (x) { return x !== rm.getAttribute('data-bi-sched-rm'); }) }); refresh(false); return; }
        if (e.target.closest && e.target.closest('[data-bi-sched-add]')) { addEmail(); return; }
        if (e.target.closest && e.target.closest('[data-bi-sched-del]')) {
          saveDash(dash.id, { schedule: null }); modal = null; sched = null; handle.close();
          ui.toast('success', 'Jadwal dihapus'); render(); return;
        }
        if (e.target.closest && e.target.closest('[data-bi-sched-save]')) {
          var sc = clone(sched);
          saveDash(dash.id, { schedule: sc }); modal = null; sched = null; handle.close();
          ui.toast('success', 'Dijadwalkan ' + String(sc.freq).toLowerCase() + ' ' + sc.time + ' ke ' + sc.to.length + ' penerima');
          render();
        }
      });
    }
    function openUnpin(dash) {
      var handle = ui.modal.open({ title: 'Lepas dari menu Intelligence?', sub: dash.name, width: 460, onClose: function(){ modal=null; },
        body: h`<div style="font-size:12.5px;color:var(--text-200);line-height:1.6">Menu <b>${dash.name}</b> hilang dari Intelligence › ${B.dashDomain(dash)} untuk semua pengguna. Dashboard-nya tidak dihapus: tetap ada di Analytics Studio › Dashboard dan bisa ditampilkan lagi kapan saja.</div>`,
        footer: h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-unpin-cancel>Batal</button><button type="button" class="btn-sm" data-bi-unpin-ok>${icon('PinOff', 12)} Lepas</button>` });
      handle.el.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('[data-bi-unpin-cancel]')) { modal = null; handle.close(); }
        else if (e.target.closest && e.target.closest('[data-bi-unpin-ok]')) { modal = null; handle.close(); togglePin(dash); }
      });
    }

    function render() {
      if (destroyed) return;
      pendingMounts.forEach(function (m) { try { if (m && m.destroy) m.destroy(); } catch (e) {} }); pendingMounts = []; destroys.forEach(function (d) { try { d(); } catch (e) {} }); destroys = [];
      var st = studio.get();
      if (intel) {
        var dash = st.dashboards.find(function (d) { return d.id === openId && d.pinned && d.status !== 'Draf'; });
        if (!dash) {
          if (tvTimer) { clearInterval(tvTimer); tvTimer = null; }
          el.innerHTML = String(ui.esthinkPage({
            title: 'Dashboard', domain: 'Intelligence', subtitle: 'Dashboard ini sudah tidak ditampilkan di Intelligence.',
            body: ui.emptyState({ icon: 'LayoutDashboard', title: 'Dashboard tidak ditemukan', hint: 'Mungkin sudah dilepas dari Intelligence atau dikembalikan menjadi draf.', action: h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-go-studio>Buka daftar dashboard di Studio</button>` })
          }));
          return;
        }
        renderViewer(dash); return;
      }
      var dash2 = openId ? dashById(openId) : null;
      if (dash2) { renderViewer(dash2); return; }
      if (tvTimer) { clearInterval(tvTimer); tvTimer = null; }
      renderGallery();
    }

    function startTv() {
      stopTvTimer();
      tvTimer = setInterval(function () { tick = new Date(); render(); }, every * 1000);
    }
    function stopTvTimer() { if (tvTimer) { clearInterval(tvTimer); tvTimer = null; } }

    function onClick(e) {
      var t = e.target;
      var step = t.closest && t.closest('[data-bi-step]');
      if (step) { ctx.navigate(step.getAttribute('data-bi-step'), step.getAttribute('data-bi-step-tab') ? { _tab: step.getAttribute('data-bi-step-tab') } : undefined); return; }
      if (t.closest && t.closest('[data-bi-domain]')) { domain = t.closest('[data-bi-domain]').getAttribute('data-bi-domain'); render(); return; }
      if (t.closest && t.closest('[data-bi-new-report]')) { ctx.navigate('esthink-bi-builder', { newReport: true }); return; }
      var od = t.closest && t.closest('[data-bi-open-dash]');
      if (od) { openId = od.getAttribute('data-bi-open-dash'); range = null; slicerVals = {}; cross = null; site = 'all'; render(); return; }
      var dup2 = t.closest && t.closest('[data-bi-dup-open]');
      if (dup2) { var dd = dashById(dup2.getAttribute('data-bi-dup-open')); if (dd) ctx.navigate('esthink-bi-builder', { open: dup(dd).id }); return; }
      var dup3 = t.closest && t.closest('[data-bi-dup-open2]');
      if (dup3) { var dd2 = dashById(dup3.getAttribute('data-bi-dup-open2')); if (dd2) ctx.navigate('esthink-bi-builder', { open: dup(dd2).id }); return; }
      var ed = t.closest && t.closest('[data-bi-edit]');
      if (ed) { ctx.navigate('esthink-bi-builder', { open: ed.getAttribute('data-bi-edit') }); return; }
      if (t.closest && t.closest('[data-bi-back]')) { openId = null; tv = false; stopTvTimer(); range = null; render(); return; }
      if (t.closest && t.closest('[data-bi-back-studio]')) { ctx.navigate('esthink-bi-dash', { open: openId }); return; }
      if (t.closest && t.closest('[data-bi-go-studio]')) { ctx.navigate('esthink-bi-dash'); return; }
      if (t.closest && t.closest('[data-bi-go-alerts]')) { ctx.navigate('esthink-alerts'); return; }
      if (t.closest && t.closest('[data-bi-clear-cross]')) { cross = null; render(); return; }
      if (t.closest && t.closest('[data-bi-toggle-pin]')) { var c1 = dashById(openId); if (c1) togglePin(c1); return; }
      if (t.closest && t.closest('[data-bi-unpin-open]')) { modal = 'unpin'; render(); return; }
      if (t.closest && t.closest('[data-bi-share-open]')) { modal = 'share'; shareRoles = null; render(); return; }
      if (t.closest && t.closest('[data-bi-sched-open]')) { modal = 'schedule'; sched = null; schedEmail = ''; render(); return; }
      if (t.closest && t.closest('[data-bi-export]') && window.__biExportCsv) { window.__biExportCsv(); return; }
      if (t.closest && t.closest('[data-bi-print]')) { window.print(); return; }
      if (t.closest && t.closest('[data-bi-tv-enter]')) { tv = true; tick = new Date(); render(); startTv(); return; }
      if (t.closest && t.closest('[data-bi-tv-exit]')) { tv = false; stopTvTimer(); render(); return; }
      var pickEl = t.closest && t.closest('[data-bi-pick-dim]');
      if (pickEl) {
        var dim = pickEl.getAttribute('data-bi-pick-dim');
        var val = pickEl.getAttribute('data-bi-pick-value');
        var rv = val;
        try { rv = JSON.parse(val); } catch (err) {}
        cross = cross && String(cross.value) === String(rv) && cross.dim === dim ? null : { dim: dim, value: rv };
        render();
      }
    }
    function onChange(e) {
      var t = e.target;
      if (t.matches && t.matches('[data-bi-site]')) { site = t.value; render(); return; }
      if (t.matches && t.matches('[data-bi-from]')) { range = { from: t.value || range.from, to: range.to }; render(); return; }
      if (t.matches && t.matches('[data-bi-to]')) { range = { from: range.from, to: t.value || range.to }; render(); return; }
      if (t.matches && t.matches('[data-bi-tv-every]')) { every = +t.value; if (tv) startTv(); render(); return; }
      var extra = t.closest && t.closest('[data-bi-extra]');
      if (extra) {
        var dim = extra.getAttribute('data-bi-extra');
        var nv = clone(slicerVals); nv[dim] = t.value ? [t.value] : []; slicerVals = nv; render();
      }
    }
    function onKeyDown(e) {
      if (tv && e.key === 'Escape') { tv = false; stopTvTimer(); render(); }
    }
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    window.addEventListener('keydown', onKeyDown);
    render();
    return function () {
      destroyed = true;
      stopTvTimer();
      pendingMounts.forEach(function (m) { try { if (m && m.destroy) m.destroy(); } catch (e) {} }); pendingMounts = []; destroys.forEach(function (d) { try { d(); } catch (e) {} }); destroys = [];
      studio.dispose();
      window.removeEventListener('keydown', onKeyDown);
      el.removeEventListener('click', onClick);
      el.removeEventListener('change', onChange);
      delete window.__biExportCsv;
    };
  }

  window.__biDashViewer = { mount: mount };
})();
