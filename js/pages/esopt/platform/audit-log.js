// Audit Log — port of HEAD:src/screens/AuditLog.jsx to native HTML + Basecoat + plain JS.
// Libs: lib/api.js (AuditLogs), lib/format.js (fmtDateTime).
App.page('audit-log', async function (el, ctx) {
  var h = App.h;
  var API = null, FMT = null;
  try {
    API = await App.lib('lib/api.js');
    FMT = await App.lib('lib/format.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var fmtDateTime = FMT.fmtDateTime;
  var icon = App.icon;

  var actionColor = {
    UPDATE: 'var(--warn)', CREATE: 'var(--up)', DELETE: 'var(--down)',
    ACK: 'var(--info)', RESOLVE: 'var(--up)', EXPORT: 'var(--cyan)',
    LOGIN: 'var(--text-200)', BACKUP: 'var(--up)', VIEW: 'var(--text-300)',
    INGEST: 'var(--info)',
  };
  var ACTIONS = ['Semua', 'UPDATE', 'CREATE', 'DELETE', 'ACK', 'RESOLVE', 'EXPORT', 'LOGIN', 'BACKUP', 'INGEST'];

  function fromDB(r) {
    return {
      id: r.id,
      ts: fmtDateTime(r.ts),
      user: r.actor_user || '—',
      role: r.actor_role || '—',
      action: r.action || '—',
      object: r.object_type ? r.object_type + ':' + r.object_id : (r.object_id || '—'),
      detail: r.detail || '',
      ip: r.ip || '—',
      result: r.result,
    };
  }

  var st = { search: '', actionF: 'Semua', LOGS: [], disposed: false, notice: null };

  var tenantId = ctx.tenantId || null;
  if (tenantId) {
    API.AuditLogs.list(tenantId)
      .then(function (d) {
        if (st.disposed) return;
        st.LOGS = [].concat(d).sort(function (a, b) { return String(b.ts).localeCompare(String(a.ts)); }).map(fromDB);
        render();
      })
      .catch(function () {});
  }

  function filtered() {
    var q = st.search.toLowerCase();
    return st.LOGS.filter(function (l) {
      var matchQ = !q || l.user.toLowerCase().indexOf(q) !== -1 || l.object.toLowerCase().indexOf(q) !== -1 || l.detail.toLowerCase().indexOf(q) !== -1;
      var matchA = st.actionF === 'Semua' || l.action === st.actionF;
      return matchQ && matchA;
    });
  }

  function render() {
    if (st.disposed) return;
    var rows = filtered();
    var activeEl = document.activeElement;
    var caret = null;
    if (activeEl && el.contains(activeEl) && activeEl.hasAttribute && activeEl.hasAttribute('data-audit-search')) {
      caret = activeEl.selectionStart;
    }
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Audit Log</h1>
          <div class="page-sub">Catatan lengkap seluruh aktivitas platform — real-time</div>
        </div>
        <button class="btn-sm-outline" disabled title="Belum aktif — fase implementasi" style="opacity:.5;cursor:not-allowed">${icon('Download', 13)} Export CSV</button>
      </div>

      ${st.notice ? h`<div class="alert" role="note" style="display:flex;align-items:flex-start;gap:9px;padding:9px 13px;background:var(--down-dim);border:1px solid rgba(220,38,38,.22);border-radius:var(--radius);font-size:12px;color:var(--text-200);line-height:1.5;margin-bottom:14px">${icon('AlertTriangle', 14, { style: 'color:var(--down);flex-shrink:0;margin-top:1px' })}<section><div>${st.notice}</div></section></div>` : ''}

      <div style="display:flex;gap:10px;margin-bottom:14px;align-items:center;flex-wrap:wrap">
        <div style="position:relative;flex:1;max-width:320px">
          <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-300);display:inline-flex">${icon('Search', 13)}</span>
          <input class="input" data-audit-search aria-label="Cari log" style="padding-left:30px" placeholder="Cari user, object, detail..." value="${st.search}">
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${ACTIONS.map(function (a) {
            return h`<button data-action="audit-action-filter" data-value="${a}" class="${st.actionF === a ? 'btn-sm-primary' : 'btn-sm-outline'}">${a}</button>`;
          })}
        </div>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:8px;align-items:center">
          <span class="sect-lbl">Menampilkan ${rows.length} dari ${st.LOGS.length} entri</span>
        </div>
        <div style="overflow-x:auto">
          <div class="table-container"><table class="table dtable">
            <thead>
              <tr>
                <th>Timestamp</th><th>User</th><th>Role</th>
                <th>Action</th><th>Object</th><th>Detail</th><th>IP</th><th>Hasil</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(function (l) {
                return h`<tr>
                  <td><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${l.ts}</span></td>
                  <td><div style="font-size:12.5px;color:var(--text-100);font-weight:500">${l.user}</div></td>
                  <td><span style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${l.role}</span></td>
                  <td><span style="font-family:var(--font-mono);font-size:10.5px;font-weight:700;color:${actionColor[l.action] || 'var(--text-200)'};background:var(--bg-overlay);padding:2px 6px;border-radius:4px">${l.action}</span></td>
                  <td><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${l.object}</span></td>
                  <td style="font-size:12px;color:var(--text-200);max-width:260px">${l.detail}</td>
                  <td><span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${l.ip}</span></td>
                  <td><span class="badge ${l.result === 'success' ? 'badge-up' : 'badge-critical'}">${l.result === 'success' ? 'OK' : 'GAGAL'}</span></td>
                </tr>`;
              })}
            </tbody>
          </table></div>
        </div>
      </div>
    </div>`);
    var inp = el.querySelector('[data-audit-search]');
    if (inp && caret != null) {
      inp.focus();
      try { inp.setSelectionRange(caret, caret); } catch (e) {}
    }
  }

  function onInput(e) {
    if (e.target.hasAttribute && e.target.hasAttribute('data-audit-search')) {
      st.search = e.target.value;
      render();
    }
  }
  function onClick(e) {
    var t = e.target.closest && e.target.closest('[data-action="audit-action-filter"]');
    if (!t) return;
    st.actionF = t.getAttribute('data-value');
    render();
  }
  el.addEventListener('input', onInput);
  el.addEventListener('click', onClick);
  render();

  return function () {
    st.disposed = true;
    el.removeEventListener('input', onInput);
    el.removeEventListener('click', onClick);
  };
});
