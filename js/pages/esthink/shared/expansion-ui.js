// expansion-ui.js — shared plain-JS helpers for the expansion and Phase 2 pages.
// Ports bi/_ui.jsx OpenInStudio; chart tracking for App.ui.chart.
import './mock-load.js';
(function () {
  'use strict';
  var App = window.App, h = App.h;

  function studioButton(tpl) {
    return h`<button type="button" class="btn-sm-outline" data-action="expansion-open-studio" data-tpl="${tpl}" title="Buka versi yang bisa disalin dan diubah sendiri di Analytics Studio">${App.icon('LayoutDashboard', 13)} Buka di Studio</button>`;
  }

  // Returns the tpl when the click targets an OpenInStudio button, else null.
  function studioTpl(e) {
    if (!e.target.closest) return null;
    var b = e.target.closest('[data-action="expansion-open-studio"]');
    return b ? b.getAttribute('data-tpl') : null;
  }

  // Buka templat di Studio. True bila klik ini memang tombol "Buka di Studio".
  function openStudio(e) {
    var tpl = studioTpl(e);
    if (tpl) App.navigate('esthink-bi-dash', { open: tpl });
    return !!tpl;
  }

  // Badge kecil lulus/peringatan di kartu simulasi; ui.badge memakai ukuran biasa.
  function simBadge(ok, children) { return h`<span class="badge ${ok ? 'badge-up' : 'badge-warn'}" style="font-size:9px">${children}</span>`; }
  function nowLabel() {
    try { return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' · simulasi lokal'; }
    catch (e) { return 'Simulasi lokal'; }
  }

  // Pilihan lini produksi; lines = MFG_LINES, selected = nama lini atau ''.
  function lineSelect(lines, selected) {
    return h`<label style="font-size:12px">Lini <select aria-label="Pilih lini" class="select" style="width:auto;min-width:180px" data-mfg-line>
        <option value="">Semua lini</option>
        ${lines.map(function (l) { return h`<option${selected === l.line ? ' selected' : ''}>${l.line}</option>`; })}
      </select></label>`;
  }

  // Add-on Business Health Advanced (simulasi), dipakai bersama Growth dan Profitability.
  var ADDON_KEY = 'atlasone_esthink_bh_advanced';
  var bhAddon = {
    isOn: function () { try { return localStorage.getItem(ADDON_KEY) === '1'; } catch (e) { return false; } },
    save: function (on) { try { localStorage.setItem(ADDON_KEY, on ? '1' : '0'); } catch (e) { /* penyimpanan tidak tersedia */ } }
  };
  // text: string (di-escape) atau hasil h``.
  function lockCard(text) {
    return h`<div style="display:flex;align-items:center;gap:10px;padding:14px 16px;border:1px dashed var(--border-base);border-radius:8px;background:var(--bg-overlay)">
      ${App.icon('Lock', 16, { style: 'color:var(--text-300)' })}
      <div style="flex:1;font-size:12px;color:var(--text-200)">${text}</div>
      <button type="button" class="btn-sm-outline" data-action="bh-addon-enable">Simulasikan add-on aktif</button>
    </div>`;
  }

  function mountChart(trackers, el, opts, isDisposed) {
    if (!el) return;
    App.ui.chart(el, opts).then(function (d) {
      if (isDisposed()) { try { d(); } catch (e) { /* gone */ } return; }
      trackers.push(d);
    }).catch(function () { /* chart failed; page text still readable */ });
  }

  function destroyCharts(trackers) {
    trackers.forEach(function (d) { try { d(); } catch (e) { /* gone */ } });
    trackers.length = 0;
  }

  window.ExpansionShared = {
    studioButton: studioButton,
    openStudio: openStudio,
    simBadge: simBadge,
    nowLabel: nowLabel,
    lineSelect: lineSelect,
    bhAddon: bhAddon,
    lockCard: lockCard,
    mountChart: mountChart,
    destroyCharts: destroyCharts
  };
})();
