// target-connections.js — bagian "Tujuan" di Sumber Data (tab Analitik), dipakai
// esthink-sources.js dan esthink-admin.js. Dimuat dengan App.load.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;
  var STATUS = { diajukan: ['Menunggu persetujuan admin', 'badge-warn'], disetujui: ['Disetujui', 'badge-up'], dicabut: ['Izin tulis dicabut', 'badge-critical'] };
  var SCHEMA = { raw: 'Raw', ods: 'ODS', mart: 'Mart' };
  var DECIDED = { diajukan: 'Diajukan', disetujui: 'Disetujui oleh', dicabut: 'Dicabut oleh' };

  function statusBadge(t) {
    var s = STATUS[t.write.status] || STATUS.diajukan;
    return h`<span class="badge ${s[1]}">${s[0]}</span>`;
  }
  function schemaText(t) { return (t.schemas || []).map(function (s) { return SCHEMA[s] || s; }).join(', '); }
  function decisionText(t) { return [DECIDED[t.write.status], t.write.by].filter(Boolean).join(' '); }

  function html(W, B) {
    var list = W.targets();
    return ui.sectionCard({
      title: 'Tujuan', sub: list.length + ' database yang boleh ditulis pipeline setelah disetujui admin. Koneksi simulasi.', pad: false, style: 'margin-bottom:16px',
      actions: h`<div style="display:flex;gap:6px;flex-wrap:wrap">${B.can('studio.limits') ? h`<button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" data-target-manage>Kelola izin</button>` : ''}${B.can('source.edit') ? h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-target-add>${App.icon('Plus', 13)} Ajukan tujuan</button>` : ''}</div>`,
      body: h`<div data-target-section style="overflow-x:auto"><table class="table dtable"><thead><tr><th>Nama</th><th>Skema</th><th>Izin tulis</th><th>Pengaju</th><th>Keputusan</th></tr></thead><tbody>${list.map(function (t) {
        return h`<tr data-target-row="${t.id}" data-status="${t.write.status}">
          <td><div style="font-weight:600">${t.name}</div><div style="font-size:11px;color:var(--text-300)">${t.detail}</div></td>
          <td>${schemaText(t)}</td><td>${statusBadge(t)}</td><td>${t.requestedBy}</td>
          <td><div>${decisionText(t)}</div><div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${t.write.at}</div></td>
        </tr>`;
      })}</tbody></table></div>`
    });
  }

  /** opts: { openWizard(), navigate(id, params) }. Mengembalikan true bila klik ditangani. */
  function onClick(e, opts) {
    var hit = function (sel) { return e.target.closest && e.target.closest(sel); };
    if (hit('[data-target-add]')) { opts.openWizard(); return true; }
    if (hit('[data-target-manage]')) { opts.navigate('esthink-admin', { _tab: 'studio' }); return true; }
    return false;
  }

  /** Kolom tabel sumber dari P.sourceCatalog, tanpa nilai data. Kosong bila katalog tidak memuat sumber ini. */
  function sourceColumns(P, state, src) {
    var conn = P ? P.sourceCatalog(state).filter(function (c) { return c.connId === src.id; })[0] : null;
    return conn ? conn.tables.map(function (t) {
      return h`<div data-source-columns="${t.table}" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline;margin-bottom:6px"><b style="font-size:12.5px;overflow-wrap:anywhere">${t.label}</b><span style="font-size:11px;color:var(--text-300);white-space:nowrap">${Number(t.rowCount || 0).toLocaleString('id-ID')} baris</span></div>
        <div style="overflow-x:auto;border:1px solid var(--border-dim);border-radius:6px"><table class="table dtable"><thead><tr><th>Kolom</th><th>Tipe</th><th>Keterangan</th></tr></thead><tbody>${t.columns.map(function (c) {
          return h`<tr><td style="font-family:var(--font-mono);font-size:11.5px">${c.name}</td><td>${c.type}</td><td>${c.pii ? h`<span class="badge badge-warn">Data pribadi, dihapus saat dibaca</span>` : c.label}</td></tr>`;
        })}</tbody></table></div>
      </div>`;
    }) : [];
  }

  window.__targetConnections = { html: html, onClick: onClick, sourceColumns: sourceColumns, statusBadge: statusBadge, schemaText: schemaText, decisionText: decisionText };
})();
