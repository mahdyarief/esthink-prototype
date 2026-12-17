// esthink-bi-model.js — ESTHINK Analytics Studio "Model Data" (navId esthink-bi-model).
// Replaces HEAD src/screens/esthink/BiModel.jsx (default export) + CalcModal from it.
// Uses lib/biStudio.js via App.lib; shared visuals/store helpers in bi-studio.js.
App.page('esthink-bi-model', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var SH = window.__biStudio;
  var icon = function (n, s) { return App.icon(n, s == null ? 16 : s); };

  var studio = SH.createStudio(B, function () { render(); });
  var dsId = (studio.get().datasets || [])[0] && studio.get().datasets[0].id;
  var disposed = false;

  function dsOf(st) { return (st.datasets || []).find(function (d) { return d.id === dsId; }) || st.datasets[0]; }

  function render() {
    if (disposed) return;
    var st = studio.get();
    var ds = dsOf(st);
    if (!ds) { el.innerHTML = String(ui.emptyState({ icon: 'Layers', title: 'Belum ada model data', hint: 'Hubungkan sumber data lebih dulu di Langkah 1.' })); return; }
    dsId = ds.id;
    var measureDefs = st.measures, calcDefs = st.calcs;
    var F = B.fieldsOf(ds, measureDefs, calcDefs);
    var rg = ds.range || { from: '2026-11-01', to: '2026-11-25' };
    var rgLabel = rg.from.slice(0, 7) === rg.to.slice(0, 7) ? '1–25 Nov' : 'Jun–Nov';
    var retail = ds.id === 'ds-kinerja';
    var siteDimDef = (B.BI_DIMS || []).find(function (d) { return d.id === ds.siteDim; });
    var siteLabel = siteDimDef ? siteDimDef.label : 'Site';
    function total(id) { var r = B.runQuery({ measures: [id], from: rg.from, to: rg.to, measureDefs: measureDefs, calcDefs: calcDefs }); return r.rows[0] ? r.rows[0][id] : undefined; }
    function srcName(id) { var s = (st.sources || []).find(function (x) { return x.id === id; }); return s ? s.name : id; }

    // ── tables in model ──
    var tableCards = ds.tables.map(function (t) {
      var tb = B.BI_TABLES[t];
      var colChips = tb.columns.map(function (c) { return h`<span style="font-size:10.5px;background:var(--bg-overlay);padding:2px 6px;border-radius:4px">${icon(SH.KIND_ICON[c.type] || 'Type', 10)} ${c.name}</span>`; });
      return h`<div class="card px-[10px] py-[10px]" style="border-top:3px solid ${tb.kind === 'dimensi' ? '#10B981' : '#6366F1'}"><div style="display:flex;flex-direction:row;justify-content:space-between;gap:6px"><b style="font-size:12.5px">${icon('Table2', 12)} ${tb.label}</b>${SH.pill(tb.kind, tb.kind === 'dimensi' ? 'ok' : 'info')}</div><div style="font-size:10.5px;color:var(--text-300);margin:3px 0 6px">${srcName(tb.source)} · ${tb.name} · ${tb.rows.length.toLocaleString('id-ID')} baris</div><div style="display:flex;flex-wrap:wrap;gap:4px">${colChips}</div></div>`;
    });
    var tablesCard = ui.sectionCard({
      title: 'Tabel dalam model',
      sub: ds.tables.length + ' tabel dari ' + new Set(ds.tables.map(function (t) { return B.BI_TABLES[t].source; })).size + ' sumber',
      style: 'margin-bottom:16px',
      body: h`<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">${tableCards}</div>`
    });

    // ── relations ──
    var relCard;
    if (!retail) {
      var relRows = ds.tables.map(function (t) {
        var shared = F.dims.filter(function (d) { return d.tables.indexOf(t) >= 0 && d.tables.filter(function (x) { return ds.tables.indexOf(x) >= 0; }).length > 1; });
        return h`<div style="display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px"><span class="card px-[10px] py-[6px]" style="flex:0 0 300px">${B.BI_TABLES[t].label}</span><span style="font-size:11px;color:var(--text-300)">${icon('Link2', 11)} ${shared.map(function (d) { return d.label; }).join(' · ') || 'berdiri sendiri'}</span></div>`;
      });
      relCard = ui.sectionCard({
        title: 'Relasi',
        sub: 'Tabel di model ini terhubung lewat dimensi bersama: ' + siteLabel + ' dan kalender.',
        style: 'margin-bottom:16px',
        body: h`<div style="display:grid;gap:6px">${relRows}</div><div style="margin-top:10px">${ui.inlineNotice({ tone: 'info', body: 'Ukuran dari dua tabel hanya bisa dipecah menurut dimensi yang dimiliki keduanya. Tabel bulanan hanya bisa dipecah per Bulan, bukan per Tanggal.' })}</div>`
      });
    } else {
      var relRows2 = (B.BI_RELATIONS || []).map(function (r) {
        return h`<div style="display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px"><span class="card px-[10px] py-[6px]" style="flex:1">${B.BI_TABLES[r.from].label}</span><span style="font-size:10.5px;color:var(--text-300);white-space:nowrap">${icon('Link2', 11)} ${r.key} · ${r.card}</span></div>`;
      });
      relCard = ui.sectionCard({
        title: 'Relasi',
        sub: 'Semua tabel fakta terhubung ke Master outlet lewat outlet_id, dan ke kalender lewat tanggal.',
        style: 'margin-bottom:16px',
        body: h`<div style="display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:center"><div style="display:grid;gap:6px">${relRows2}</div><div style="width:40px;border-top:2px dashed var(--border-base)"></div><div class="card px-[12px] py-[12px]" style="border-top:3px solid #10B981"><b style="font-size:12.5px">Master outlet</b><div style="font-size:11px;color:var(--text-300);margin-top:4px">Memberi dimensi Outlet, Region, dan Format ke semua tabel fakta. Tanggal diturunkan menjadi Bulan dan Hari otomatis.</div><div style="font-size:11px;color:var(--text-300);margin-top:6px">Target penjualan bersifat bulanan, jadi hanya bisa dipecah per Bulan, bukan per Tanggal.</div></div></div>`
      });
    }

    // ── dims table ──
    var dimRows = F.dims.map(function (d) {
      var I = SH.KIND_ICON[d.kind] || 'Type';
      var mine = d.tables.filter(function (t) { return ds.tables.indexOf(t) >= 0; });
      var facts = ds.tables.filter(function (t) { return B.BI_TABLES[t].kind !== 'dimensi'; });
      return h`<tr><td style="font-weight:600">${icon(I, 12, { style: 'color:' + (d.kind === 'date' ? '#F59E0B' : '#10B981') })} ${d.label}</td><td>${d.kind === 'date' ? 'Tanggal' : 'Teks'}</td><td style="font-size:11px;color:var(--text-300)">${mine.length >= facts.length ? 'Semua tabel fakta' : mine.map(function (t) { return B.BI_TABLES[t].label; }).join(', ')}</td></tr>`;
    });
    var dimsCard = ui.sectionCard({
      title: 'Dimensi', sub: 'Dipakai untuk mengelompokkan dan memfilter', pad: false,
      body: h`<table class="table dtable"><thead><tr><th>Nama tampilan</th><th>Jenis</th><th>Tersedia di</th></tr></thead><tbody>${dimRows}</tbody></table>`
    });

    // ── measures table ──
    var aggOpts = [['sum', 'Jumlah'], ['avg', 'Rata-rata'], ['max', 'Maks'], ['min', 'Min'], ['count', 'Hitung']];
    var measRows = F.measures.map(function (m) {
      var opts = aggOpts.map(function (pair) { return h`<option value="${pair[0]}"${m.agg === pair[0] ? h` selected` : ''}>${pair[1]}</option>`; });
      return h`<tr><td style="font-weight:600">${icon('Hash', 12, { style: 'color:#0EA5E9' })} ${m.label}</td><td style="font-size:11px;color:var(--text-300)">${B.BI_TABLES[m.table].label} · ${m.col}${m.filterZone ? ' (zona ' + m.filterZone + ')' : ''}</td><td><select data-bi-model-agg="${m.id}" class="select" style="padding:3px 6px;width:auto">${opts}</select></td><td style="text-align:right;font-family:var(--font-mono);font-size:12px">${B.fmtValue(total(m.id), m.fmt)}</td></tr>`;
    });
    var measCard = ui.sectionCard({
      title: 'Ukuran', sub: 'Angka yang dijumlahkan atau dirata-rata', pad: false,
      body: h`<table class="table dtable"><thead><tr><th>Nama tampilan</th><th>Tabel · kolom</th><th>Agregasi</th><th style="text-align:right">${rgLabel}</th></tr></thead><tbody>${measRows}</tbody></table>`
    });

    // ── calcs table ──
    var fmtMap = { pct: 'Persen', idr: 'Rupiah', int: 'Angka', dec: 'Desimal', min: 'Menit', hari: 'Hari', x: 'Kali (×)' };
    var calcRows = F.calcs.map(function (c) {
      var canDelete = !c.desc || !c.desc.length || c.custom || (['konversi', 'rpv', 'atv', 'energi_vs_pendapatan', 'kehadiran', 'capaian_target'].indexOf(c.id) < 0 && !/^(hc|mf|bd|fin)_/.test(c.id));
      return h`<tr><td style="font-weight:600">${icon('Sigma', 12, { style: 'color:#8B5CF6' })} ${c.label}</td><td style="font-family:var(--font-mono);font-size:11.5px">${c.desc || ''}</td><td>${fmtMap[c.fmt] || c.fmt}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px">${B.fmtValue(total(c.id), c.fmt)}</td><td>${canDelete ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-bi-model-del-calc="${c.id}" aria-label="Hapus ${c.label}">${icon('Trash2', 12)}</button>` : ''}</td></tr>`;
    });
    var calcsCard = ui.sectionCard({
      title: 'Ukuran hitung', sub: 'Rumus dihitung dari total setiap kelompok, bukan rata-rata dari rasio harian',
      actions: h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-model-new-calc>${icon('Plus', 12)} Ukuran hitung</button>`,
      pad: false, style: 'margin-bottom:16px',
      body: h`<table class="table dtable"><thead><tr><th>Nama</th><th>Rumus</th><th>Format</th><th style="text-align:right">${rgLabel}</th><th></th></tr></thead><tbody>${calcRows}</tbody></table>`
    });

    // ── row security ──
    var siteLower = siteLabel.toLowerCase();
    var lackingTables = ds.tables.filter(function (t) { var d = (B.BI_DIMS || []).find(function (x) { return x.id === ds.siteDim; }); return !d || d.tables.indexOf(t) < 0; })
      .map(function (t) { return B.BI_TABLES[t].label; }).join(', ');
    var securityBody = retail
      ? h`<div style="font-size:12.5px;line-height:1.6"><b>Outlet mengikuti penugasan user.</b> Outlet Manager hanya melihat baris outlet yang ditugaskan kepadanya; Organization Admin dan Executive Viewer melihat semua outlet. Aturan ini memakai Master outlet, jadi otomatis berlaku untuk tabel dari ESOPT, HRIS, maupun Excel yang terhubung lewat outlet_id.<div style="margin-top:10px">${ui.inlineNotice({ tone: 'warn', body: 'Tabel tanpa outlet_id tidak bisa dibatasi per outlet; tabel seperti itu hanya boleh dipakai di model yang dibagikan ke Organization Admin.' })}</div></div>`
      : h`<div style="font-size:12.5px;line-height:1.6"><b>${siteLabel} mengikuti penugasan user.</b> User hanya melihat baris ${siteLower} yang ditugaskan kepadanya; Organization Admin dan Executive Viewer melihat semuanya. Aturan yang sama berlaku di dashboard, ekspor, dan email terjadwal dari model ini.<div style="margin-top:10px">${ui.inlineNotice({ tone: 'warn', body: 'Tabel tanpa kolom ' + siteLower + ' (' + (lackingTables || 'tidak ada') + ') tidak bisa dibatasi per ' + siteLower + '; hanya untuk role yang boleh melihat semuanya.' })}</div></div>`;
    var securityCard = ui.sectionCard({
      title: 'Keamanan baris', sub: 'Berlaku di semua report, dashboard, ekspor, dan email terjadwal',
      body: h`<div style="display:flex;gap:12px;align-items:flex-start">${icon('ShieldCheck', 20, { style: 'color:var(--up);flex-shrink:0' })}<div>${securityBody}</div></div>`
    });

    var dsOpts = st.datasets.map(function (d) { return h`<option value="${d.id}"${ds.id === d.id ? h` selected` : ''}>${d.domain ? d.domain + ' · ' : ''}${d.name}</option>`; });
    var actions = h`<select aria-label="Model data" data-bi-model-ds class="select" style="width:auto;min-width:230px;padding:5px 8px">${dsOpts}</select>${SH.pill(ds.status + ' · v' + ds.version, 'ok')}<button type="button" class="btn-sm" data-bi-model-publish>${icon('Upload', 13)} Terbitkan versi baru</button>`;

    el.innerHTML = String(ui.esthinkPage({
      title: 'Model Data · ' + ds.name,
      domain: 'Analytics Studio · Langkah 2',
      subtitle: 'Satukan tabel dari berbagai sumber: tentukan peran field, relasi, ukuran hitung, dan siapa boleh melihat baris mana.',
      actions: actions,
      body: h`<div>${SH.stepBar(2)}${tablesCard}${relCard}<div class="g2" style="align-items:start;margin-bottom:16px">${dimsCard}${measCard}</div>${calcsCard}${securityCard}</div>`
    }));
  }

  function onClick(e) {
    var t = e.target;
    var stepBtn = t.closest && t.closest('[data-bi-step]');
    if (stepBtn) { ctx.navigate(stepBtn.getAttribute('data-bi-step'), stepBtn.getAttribute('data-bi-step-tab') ? { _tab: stepBtn.getAttribute('data-bi-step-tab') } : undefined); return; }
    if (t.closest && t.closest('[data-bi-model-publish]')) {
      var st = studio.get(); var ds = dsOf(st);
      studio.update(function (s) { return Object.assign({}, s, { datasets: s.datasets.map(function (d) { return d.id === ds.id ? Object.assign({}, d, { version: d.version + 1, status: 'Terbit', updated: '25 Nov 2026' }) : d; }) }); });
      ui.toast('success', 'Model "' + ds.name + '" v' + (ds.version + 1) + ' terbit · semua dashboard yang memakainya ikut diperbarui');
      return;
    }
    if (t.closest && t.closest('[data-bi-model-new-calc]')) {
      var st2 = studio.get(); var ds2 = dsOf(st2); var F = B.fieldsOf(ds2, st2.measures, st2.calcs);
      SH.openCalcModal({
        options: F.measures.concat(F.calcs),
        onSave: function (c) {
          studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.concat([Object.assign({ id: B.uid('calc') }, c, { desc: calcDesc(F, c) })]) }); });
          ui.toast('success', 'Ukuran "' + c.label + '" ditambahkan · langsung bisa dipakai di Report Builder');
        }
      });
      return;
    }
    var delBtn = t.closest && t.closest('[data-bi-model-del-calc]');
    if (delBtn) {
      var id = delBtn.getAttribute('data-bi-model-del-calc');
      studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.filter(function (c) { return c.id !== id; }) }); });
    }
  }
  function calcDesc(F, c) {
    var all = F.measures.concat(F.calcs);
    var L = function (id) { var f = all.find(function (x) { return x.id === id; }); return f ? f.label : id; };
    var sym = { '/': '÷', '-': '−', '+': '+', '*': '×' }[c.op] || c.op;
    return L(c.a) + ' ' + sym + ' ' + L(c.b) + (+c.scale !== 1 ? ' × ' + c.scale : '');
  }
  function onChange(e) {
    var t = e.target;
    if (t.matches && t.matches('[data-bi-model-ds]')) { dsId = t.value; render(); return; }
    var agg = t.closest && t.closest('[data-bi-model-agg]');
    if (agg) {
      var id = agg.getAttribute('data-bi-model-agg');
      studio.update(function (s) { return Object.assign({}, s, { measures: s.measures.map(function (x) { return x.id === id ? Object.assign({}, x, { agg: agg.value }) : x; }) }); });
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  render();

  return function () {
    disposed = true;
    studio.dispose();
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
  };
});
