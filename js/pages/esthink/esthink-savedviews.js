// Saved Views — replaces HEAD:src/screens/esthink/SavedViews.jsx
// Data: local state seeded like MVP localStorage view. Helper: _expansion-shared.js.
App.page('esthink-savedviews', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared;

  var SCHEDULES = ['Tidak terjadwal', 'Harian 07:00', 'Senin 08:00'];
  function cloneViews(vs) { return vs.map(function (v) { var o = {}; Object.keys(v).forEach(function (k) { o[k] = v[k]; }); return o; }); }
  var st = {
    views: [
      { id: 'incident-review', name: 'Incident Review', screen: 'Business Studio', screenId: 'esthink-bi-dash', subscribed: true, schedule: 'Harian 07:00' },
      { id: 'outlet-resume', name: 'Outlet Resume', screen: 'Exec Summary', screenId: 'esthink-flow', subscribed: false, schedule: 'Tidak terjadwal' }
    ],
    mock: shared.mockLoad('ok', 650)
  };
  var disposed = false, poll = null, modalHandle = null;

  function head() {
    return h`<div class="page-h-row" style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:16px">
      <div><h1 class="page-h" style="font-size:20px;font-weight:600;margin:0">Saved Views</h1><p style="font-size:12.5px;color:var(--text-300);margin-top:3px">FR-AN06 — disimpan per-user; subscribe = digest terjadwal ke email.</p></div>
      <button type="button" class="btn-sm" data-action="savedviews-create">${App.icon('Bookmark', 13)} Simpan view baru</button>
    </div>`;
  }

  function createBody(draft, error) {
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
      ${ui.field({ label: 'Nama view', required: true, span: 2, error: error, control: h`<input value="${draft.name}" class="input" data-sv-field="name" placeholder="mis. Incident Review Mingguan">` })}
      ${ui.field({ label: 'Layar sumber', span: 1, control: h`<select class="select" data-sv-field="screen">${['Business Studio', 'Exec Summary'].map(function (o) { return h`<option${draft.screen === o ? ' selected' : ''}>${o}</option>`; })}</select>` })}
      <div style="margin-bottom:14px;display:flex;align-items:center;gap:8px">${ui.toggle({ id: 'sv-sub', checked: draft.subscribed, dataAction: 'savedviews-subscribe-toggle' })}<span style="font-size:12.5px;color:var(--text-200)">Subscribe (digest email terjadwal)</span></div>
      ${draft.subscribed ? ui.field({ label: 'Jadwal digest', span: 2, control: h`<select class="select" data-sv-field="schedule">${SCHEDULES.map(function (o) { return h`<option${draft.schedule === o ? ' selected' : ''}>${o}</option>`; })}</select>` }) : ''}
    </div>`;
  }

  function openCreate() {
    var draft = { name: '', screen: 'Business Studio', subscribed: false, schedule: 'Harian 07:00' };
    modalHandle = ui.modal.open({
      title: 'Simpan view baru',
      sub: 'FR-AN06 — view tersimpan per-user.',
      width: 520,
      body: createBody(draft, null),
      footer: h`<button type="button" class="btn-sm-outline" data-sv-action="cancel">Batal</button><button type="button" class="btn-sm" data-sv-action="save">Simpan view</button>`,
      onClose: function () { modalHandle = null; }
    });
    var dlg = modalHandle.el;
    function readDraft() {
      var d = { name: (dlg.querySelector('[data-sv-field="name"]') || {}).value || '', screen: (dlg.querySelector('[data-sv-field="screen"]') || {}).value || draft.screen, subscribed: !!((dlg.querySelector('#sv-sub') || {}).checked), schedule: (dlg.querySelector('[data-sv-field="schedule"]') || {}).value || 'Harian 07:00' };
      if (!d.subscribed) d.schedule = 'Tidak terjadwal';
      return d;
    }
    dlg.addEventListener('change', function (e) {
      if (e.target.closest && e.target.closest('[data-action="savedviews-subscribe-toggle"]')) {
        draft = readDraft(); modalHandle.setBody(createBody(draft, null)); dlg = modalHandle.el;
        // re-bind via delegation on root dialog persists; subsequent reads use new dlg var
      }
    });
    dlg.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-sv-action]') : null;
      if (!b) return;
      if (b.getAttribute('data-sv-action') === 'cancel') { modalHandle.close(); return; }
      draft = readDraft();
      if (!draft.name.trim()) { modalHandle.setBody(createBody(draft, 'Nama view wajib diisi.')); return; }
      st.views.push({ id: 'view-' + Date.now(), name: draft.name.trim(), screen: draft.screen, screenId: draft.screen === 'Business Studio' ? 'esthink-bi-dash' : 'esthink-flow', subscribed: draft.subscribed, schedule: draft.schedule });
      modalHandle.close(); render();
      ui.toast('success', 'View tersimpan.');
    });
  }

  function render() {
    if (disposed) return;
    var loading = st.mock.isLoading();
    var inner = '';
    if (loading) inner = h`<div style="height:220px"></div>`;
    else if (st.views.length === 0) inner = ui.emptyState({ icon: 'Bookmark', title: 'Belum ada saved view', hint: 'Simpan view pertama Anda untuk akses cepat dan digest terjadwal.', action: h`<button type="button" class="btn-sm" data-action="savedviews-create">${App.icon('Bookmark', 13)} Simpan view baru</button>` });
    else inner = h`<table class="table dtable"><thead><tr><th>View</th><th>Layar sumber</th><th>Digest</th><th>Jadwal</th><th></th></tr></thead><tbody>${st.views.map(function (v) {
      return h`<tr>
        <td><div style="display:flex;align-items:center;gap:7px"><span style="color:var(--cyan);display:inline-flex">${App.icon('Bookmark', 14)}</span><span style="font-weight:500;color:var(--text-100)">${v.name}</span></div></td>
        <td style="font-size:12px;color:var(--text-300)">${v.screen}</td>
        <td><label style="display:inline-flex;align-items:center;gap:7px;cursor:pointer"><input type="checkbox" class="input" style="width:15px;height:15px;cursor:pointer" ${v.subscribed ? 'checked' : ''} data-action="savedviews-toggle" data-id="${v.id}"><span style="font-size:11.5px;color:${v.subscribed ? 'var(--cyan)' : 'var(--text-300)'}">${v.subscribed ? 'Subscribed' : 'Tidak'}</span></label></td>
        <td style="font-size:11.5px;color:var(--text-300)">${v.subscribed ? v.schedule : 'Tidak terjadwal'}</td>
        <td><div style="display:flex;gap:6px;justify-content:flex-end">
          <button type="button" class="btn-sm-outline" data-action="savedviews-open" data-id="${v.id}">Buka</button>
          <button type="button" class="btn-sm-ghost" style="color:var(--down)" data-action="savedviews-delete" data-id="${v.id}" aria-label="Hapus">${App.icon('Trash2', 13)}</button>
        </div></td></tr>`;
    })}</tbody></table>`;
    el.innerHTML = String(h`<div style="max-width:1180px;margin:0 auto">${head()}${ui.sectionCard({ pad: false, body: inner })}</div>`);
  }

  function restartPoll() {
    if (poll) clearInterval(poll);
    poll = setInterval(function () { if (st.mock.isReady() || st.mock.isError()) { render(); clearInterval(poll); poll = null; } }, 100);
  }
  function onClick(e) {
    if (!e.target.closest) return;
    if (e.target.closest('[data-action="savedviews-create"]')) { openCreate(); return; }
    var open = e.target.closest('[data-action="savedviews-open"]');
    if (open) { var v = st.views.filter(function (x) { return x.id === open.getAttribute('data-id'); })[0]; if (v) ctx.navigate(v.screenId); return; }
    var del = e.target.closest('[data-action="savedviews-delete"]');
    if (del) {
      var vv = st.views.filter(function (x) { return x.id === del.getAttribute('data-id'); })[0];
      if (!vv) return;
      ui.confirm({ title: 'Hapus saved view?', body: 'View "' + vv.name + '" akan dihapus permanen. Subscribe digest-nya juga berhenti.', confirmLabel: 'Hapus view', danger: true }).then(function (ok) {
        if (!ok || disposed) return;
        st.views = st.views.filter(function (x) { return x.id !== vv.id; }); render();
        ui.toast('success', 'View dihapus.');
      });
    }
  }
  function onChange(e) {
    if (!e.target.closest) return;
    var t = e.target.closest('[data-action="savedviews-toggle"]');
    if (!t) return;
    var v = st.views.filter(function (x) { return x.id === t.getAttribute('data-id'); })[0];
    if (!v) return;
    v.subscribed = t.checked;
    v.schedule = t.checked ? 'Harian 07:00' : 'Tidak terjadwal';
    render();
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  render(); restartPoll();
  return function () {
    disposed = true; st.mock.destroy();
    if (poll) clearInterval(poll);
    if (modalHandle) { try { modalHandle.close(); } catch (e) { /* gone */ } modalHandle = null; }
    el.removeEventListener('click', onClick); el.removeEventListener('change', onChange);
  };
});
