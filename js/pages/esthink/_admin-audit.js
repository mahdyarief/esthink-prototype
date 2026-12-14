// _admin-audit.js — ESTHINK Admin hub, tab "Audit Log".
// Ports HEAD:src/screens/esthink/AuditLog.jsx.
// useMockLoad('ok') is ported by the hub convention: the 650ms mock window is
// armed here (loading skeleton, then ready; the React error branch shares the
// hub's errorState-with-retry-action pattern). Dates (Dari/Sampai) are rendered
// as in React but intentionally NOT applied to filtering, exactly as React.
// Loaded by the hub with App.load on first entry.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui;

  var TODAY = '2026-08-13';
  function uniq(list, key) {
    var seen = {}, out = [];
    (list || []).forEach(function (x) { if (!seen[x[key]]) { seen[x[key]] = 1; out.push(x[key]); } });
    return out;
  }

  window.AdminAuditTab = { mount: mount };

  async function mount(el, env) {
    var D = env.libs.D;
    var AUDIT_LOG = D.AUDIT_LOG || [];
    var isAdmin = env.role === 'super_admin';

    var actionOptions = uniq(AUDIT_LOG, 'action');
    var actorOptions = uniq(AUDIT_LOG, 'actor');
    var todayCount = AUDIT_LOG.filter(function (a) { return String(a.ts || '').indexOf(TODAY) === 0; }).length;
    var configCount = AUDIT_LOG.filter(function (a) { return /mapping|rule|source|switched/i.test(a.action || ''); }).length;

    var q = '';
    var actionFilter = 'all';
    var actorFilter = 'all';
    var dateFrom = '';
    var dateTo = '';
    var selId = null;
    var mock = 'loading';
    var searching = false;

    var timers = [];
    var drawerHandle = null;
    function later(fn, ms) { var t = setTimeout(function () { if (!env.isDisposed()) fn(); }, ms); timers.push(t); return t; }
    later(function () { mock = 'ready'; render(); }, 650);

    function filtered() {
      var qq = String(q || '').trim().toLowerCase();
      return AUDIT_LOG.filter(function (a) {
        var matchQ = !qq
          || String(a.actor || '').toLowerCase().indexOf(qq) >= 0
          || String(a.object || '').toLowerCase().indexOf(qq) >= 0
          || String(a.detail || '').toLowerCase().indexOf(qq) >= 0;
        var matchAction = actionFilter === 'all' || a.action === actionFilter;
        var matchActor = actorFilter === 'all' || a.actor === actorFilter;
        return matchQ && matchAction && matchActor;
      });
    }
    function selEntry() {
      return AUDIT_LOG.filter(function (a) { return a.id === selId; })[0] || null;
    }

    function drawerBody(a) {
      return h`
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">
          ${ui.statCell({ label: 'Aktor', value: a.actor, mono: false })}
          ${ui.statCell({ label: 'Role', value: a.role, mono: false })}
          ${ui.statCell({ label: 'Objek', value: a.object })}
          ${ui.statCell({ label: 'Waktu', value: a.ts })}
        </div>
        <div class="sect-lbl" style="margin-bottom:8px">Detail Perubahan</div>
        <div style="background:var(--bg-overlay);border-radius:8px;padding:11px 13px;font-size:12px;color:var(--text-200);line-height:1.6;margin-bottom:16px">${a.detail}</div>
        ${ui.inlineNotice({ tone: 'info', body: 'Entri ini tercatat permanen (immutable) — tidak dapat diedit atau dihapus oleh role manapun.' })}`;
    }
    function openDrawer(a) {
      drawerHandle = env.track(ui.drawer.open({
        title: a.action,
        sub: a.id + ' · ' + a.ts + ' WIB',
        width: 460,
        body: drawerBody(a),
        footer: h`<button type="button" class="btn-sm-outline" data-admin-action="audit-close">Tutup</button>`,
        onClose: function () { drawerHandle = null; selId = null; if (!env.isDisposed()) render(); }
      }));
      drawerHandle.el.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
        if (b && b.getAttribute('data-admin-action') === 'audit-close') {
          var hd = drawerHandle; drawerHandle = null; selId = null; env.closeHandle(hd); render();
        }
      });
    }

    function render() {
      if (env.isDisposed()) return;
      var list = filtered();
      var tableBody;
      if (mock === 'loading') tableBody = ui.tableSkeleton(5, 6);
      else if (list.length === 0) tableBody = h`<tbody><tr><td colspan="5">${ui.emptyState({ icon: 'FileSearch', title: 'Tidak ada entri audit yang cocok', hint: 'Coba ubah kata kunci pencarian atau filter aksi/aktor.' })}</td></tr></tbody>`;
      else tableBody = h`<tbody>${list.map(function (a) {
        var on = selId === a.id;
        return h`<tr class="${on ? 'selected' : ''}"${on ? ' data-state="selected"' : ''} data-admin-action="audit-row" data-audit-id="${a.id}" style="cursor:pointer">
          <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-300)">${a.ts}</td>
          <td><div style="font-size:12.5px;color:var(--text-100);font-weight:500">${a.actor}</div><div style="font-size:10.5px;color:var(--text-300)">${a.role}</div></td>
          <td style="font-size:12px;color:var(--text-200)">${a.action}</td>
          <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${a.object}</td>
          <td style="font-size:12px;color:var(--text-200);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px">${a.detail}</td>
        </tr>`;
      })}</tbody>`;

      var body = h`
        <div class="g4 mb-4">
          ${ui.kpiCard({ label: 'Total Entri', value: String(AUDIT_LOG.length), tone: 'cyan', icon: 'History' })}
          ${ui.kpiCard({ label: 'Entri Hari Ini', value: String(todayCount), tone: 'up' })}
          ${ui.kpiCard({ label: 'Aktor Unik', value: String(actorOptions.length), tone: 'cyan', icon: 'Users' })}
          ${ui.kpiCard({ label: 'Perubahan Konfigurasi', value: String(configCount), tone: 'warn', icon: 'ShieldAlert', sub: 'source/rule/mapping' })}
        </div>
        <div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'info', body: 'Audit bersifat immutable/tamper-evident. Retensi dikonfigurasi per kontrak (minimum 12 bulan). Akses hanya untuk role berizin.' })}</div>
        ${!isAdmin ? h`<div style="margin-bottom:14px">${ui.inlineNotice({ tone: 'warn', body: 'Akses audit terbatas untuk role Anda.' })}</div>` : ''}
        <div class="fbar">
          ${ui.searchInput({ id: 'audit-search', value: q, placeholder: 'Cari aktor, objek, detail…', width: 240 })}
          <select aria-label="Filter aksi" data-admin-field="audit-action" style="width:auto;font-size:12.5px" class="select">
            <option value="all"${actionFilter === 'all' ? ' selected' : ''}>Semua aksi</option>
            ${actionOptions.map(function (a) { return h`<option value="${a}"${a === actionFilter ? ' selected' : ''}>${a}</option>`; })}
          </select>
          <select aria-label="Filter aktor" data-admin-field="audit-actor" style="width:auto;font-size:12.5px" class="select">
            <option value="all"${actorFilter === 'all' ? ' selected' : ''}>Semua aktor</option>
            ${actorOptions.map(function (a) { return h`<option value="${a}"${a === actorFilter ? ' selected' : ''}>${a}</option>`; })}
          </select>
          <div style="display:flex;align-items:center;gap:6px;margin-left:auto">
            <label for="audit-from" style="font-size:11px;color:var(--text-300)">Dari</label>
            <input id="audit-from" type="date" aria-label="Dari tanggal" value="${dateFrom}" data-admin-field="audit-from" style="width:auto;font-size:12px" class="input">
            <label for="audit-to" style="font-size:11px;color:var(--text-300)">Sampai</label>
            <input id="audit-to" type="date" aria-label="Sampai tanggal" value="${dateTo}" data-admin-field="audit-to" style="width:auto;font-size:12px" class="input">
          </div>
        </div>
        ${ui.sectionCard({
          title: 'Riwayat Aktivitas',
          sub: list.length + ' dari ' + AUDIT_LOG.length + ' entri · klik baris untuk detail',
          pad: false,
          body: h`<table class="table dtable"><thead><tr><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Objek</th><th>Detail</th></tr></thead>${tableBody}</table>`
        })}`;

      var actions = h`<button type="button" class="btn-sm-outline" data-admin-action="audit-export">Export CSV</button>`;
      el.innerHTML = String(env.pageShell('Audit Log', 'Jejak login, konfigurasi, source, rule, report, dan action', actions, body));
      if (searching) {
        var si = el.querySelector('#audit-search input');
        if (si) { si.focus(); try { si.setSelectionRange(si.value.length, si.value.length); } catch (e) {} }
        searching = false;
      }
    }

    function onClick(e) {
      var b = e.target.closest ? e.target.closest('[data-admin-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-admin-action');
      if (act === 'audit-export') env.toast('success', 'Audit log diekspor (CSV)');
      else if (act === 'audit-row') {
        var a = AUDIT_LOG.filter(function (x) { return x.id === b.getAttribute('data-audit-id'); })[0];
        if (!a) return;
        selId = a.id;
        render();
        openDrawer(a);
      }
    }
    function onChange(e) {
      var t = e.target.closest ? e.target.closest('[data-admin-field]') : null;
      if (!t) return;
      var k = t.getAttribute('data-admin-field');
      if (k === 'audit-action') { actionFilter = t.value; render(); }
      else if (k === 'audit-actor') { actorFilter = t.value; render(); }
      else if (k === 'audit-from') { dateFrom = t.value; render(); }
      else if (k === 'audit-to') { dateTo = t.value; render(); }
    }
    function onSearch(e) {
      if (!e.target.closest || !e.target.closest('[data-va3-search]')) return;
      q = e.detail && e.detail.value != null ? e.detail.value : e.target.value;
      searching = true;
      render();
    }
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    el.addEventListener('va3:search', onSearch);

    render();

    return function dispose() {
      timers.forEach(clearTimeout);
      el.removeEventListener('click', onClick);
      el.removeEventListener('change', onChange);
      el.removeEventListener('va3:search', onSearch);
      if (drawerHandle) env.closeHandle(drawerHandle);
      drawerHandle = null;
    };
  }
})();
