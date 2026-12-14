// White Label Setting — replaces HEAD:src/screens/esthink/WhiteLabel.jsx
// Libs: lib/esthinkData.js (ORG). Helper: _expansion-shared.js (useMockLoad port).
App.page('esthink-whitelabel', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared;
  var D;
  try { D = await App.lib('lib/esthinkData.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

  var COLORS = ['#0ea5e9', '#6366f1', '#10b981', '#f59e0b', '#ef4444'];
  var DEFAULTS = { brandColor: '#0ea5e9', header: '', footer: '', logoName: '', watermark: false };
  var st = { cfg: { brandColor: '#0ea5e9', header: '', footer: '', logoName: '', watermark: false }, errors: {}, mock: shared.mockLoad('ok', 650) };
  var disposed = false, poll = null;

  function previewHtml() {
    var c = st.cfg;
    return h`<div style="border:1px solid var(--border-base);border-radius:10px;overflow:hidden">
      <div style="padding:13px 16px;background:${c.brandColor};color:#fff;display:flex;align-items:center;gap:9px">
        <span style="width:28px;height:28px;border-radius:7px;background:rgba(255,255,255,.22);display:flex;align-items:center;justify-content:center;font-size:9.5px;font-weight:700;flex-shrink:0">${c.logoName ? 'LOGO' : '◆'}</span>
        <div>
          <div style="font-size:13px;font-weight:600;line-height:1.2">${c.header || (D.ORG.name + ' Analytics')}</div>
          <div style="font-size:10.5px;opacity:.8">${D.ORG.name}</div>
        </div>
        <span style="margin-left:auto;font-size:10.5px;opacity:.85">Dashboard</span>
      </div>
      <div style="padding:13px 16px;position:relative;background:var(--bg-card)">
        <div style="font-size:12.5px;color:var(--text-200);font-weight:500">Ringkasan performa</div>
        <div style="font-size:11px;color:var(--text-300);margin-top:3px;line-height:1.6">Pratinjau live — header, warna brand, dan watermark tampil di sini saat Anda mengubah pengaturan.</div>
        ${c.watermark ? h`<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;overflow:hidden"><span style="font-size:26px;font-weight:700;color:${c.brandColor};opacity:.13;transform:rotate(-24deg);white-space:nowrap;letter-spacing:.06em">${c.logoName || 'CONFIDENTIAL'}</span></div>` : ''}
      </div>
      <div style="padding:8px 16px;border-top:1px solid var(--border-dim);font-size:10px;color:var(--text-300)">${c.footer || '© Estrada — didukung oleh'}</div>
    </div>`;
  }
  function refreshPreview() { var n = el.querySelector('[data-wl-preview]'); if (n) n.innerHTML = String(previewHtml()); var l = el.querySelector('[data-wl-logoname]'); if (l) l.textContent = st.cfg.logoName || ''; }

  function render() {
    if (disposed) return;
    var loading = st.mock.isLoading();
    var c = st.cfg;
    var body = h`<div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'info', body: 'Fitur lanjutan (FR-WL01–WL04) — direkomendasikan di LUAR MVP. Ditampilkan untuk kelengkapan.' })}</div>`;
    if (loading) body = h`${body}<div style="height:460px"></div>`;
    else {
      body = h`${body}
      <div style="display:grid;grid-template-columns:1.15fr .85fr;gap:16px;align-items:start">
        ${ui.sectionCard({ title: 'Pengaturan Brand', body: h`
          ${ui.field({ label: 'Organisasi', span: 2, control: h`<input value="${D.ORG.name}" disabled class="input">` })}
          ${ui.field({ label: 'Nama header', required: true, error: st.errors.header, span: 2, control: h`<input value="${c.header}" class="input" data-wl-field="header" placeholder="${D.ORG.name} Analytics">` })}
          ${ui.field({ label: 'Footer', span: 2, control: h`<input value="${c.footer}" class="input" data-wl-field="footer" placeholder="© Estrada — didukung oleh">` })}
          <div style="margin-bottom:14px;grid-column:span 2" class="field">
            <span class="label" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px;letter-spacing:.03em">Warna brand</span>
            <span style="display:flex;gap:8px;align-items:center">
              ${COLORS.map(function (col) {
                return h`<button type="button" data-action="whitelabel-color" data-color="${col}" aria-label="${col}" style="width:30px;height:30px;border-radius:8px;background:${col};border:2px solid ${c.brandColor === col ? '#fff' : 'transparent'};box-shadow:${c.brandColor === col ? '0 0 0 2px ' + col : 'none'};cursor:pointer;display:inline-flex;align-items:center;justify-content:center">${c.brandColor === col ? App.icon('Check', 14, { style: 'color:#fff' }) : ''}</button>`;
              })}
              <span style="font-size:11px;color:var(--text-300);margin-left:4px">${c.brandColor}</span>
            </span>
          </div>
          <div style="margin-bottom:14px;grid-column:span 2">
            <span style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">Logo</span>
            <span style="display:flex;align-items:center;gap:10px">
              <label class="btn-sm-outline" style="cursor:pointer" for="wl-logo-input">${App.icon('Upload', 13)} Unggah logo</label>
              <input id="wl-logo-input" type="file" accept="image/*" style="display:none" data-wl-field="logo">
              <span style="font-size:11.5px;color:var(--text-300)" data-wl-logoname>${c.logoName || ''}</span>
            </span>
          </div>
          <div style="margin-bottom:16px;display:flex;align-items:center;gap:8px">${ui.toggle({ id: 'wl-watermark', checked: c.watermark, dataAction: 'whitelabel-watermark' })}<span style="font-size:12.5px;color:var(--text-200)">Watermark di laporan</span></div>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn-sm" data-action="whitelabel-save">${App.icon('Check', 13)} Terapkan</button>
            <button type="button" class="btn-sm-ghost" data-action="whitelabel-reset">Reset ke default</button>
          </div>` })}
        ${ui.sectionCard({ title: 'Pratinjau Live', body: h`<div data-wl-preview>${previewHtml()}</div>` })}
      </div>`;
    }
    el.innerHTML = String(ui.esthinkPage({ title: 'White Label Setting', subtitle: 'Kustomisasi brand tampil di seluruh aplikasi tenant ini', body: body }));
  }

  function restartPoll() {
    if (poll) clearInterval(poll);
    poll = setInterval(function () { if (st.mock.isReady() || st.mock.isError()) { render(); clearInterval(poll); poll = null; } }, 100);
  }
  function onInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var f = t.getAttribute('data-wl-field');
    if (f === 'header' || f === 'footer') { st.cfg[f] = t.value; if (st.errors[f]) { st.errors[f] = null; render(); return; } refreshPreview(); }
  }
  function onChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-wl-field') === 'logo') {
      var file = t.files && t.files[0];
      st.cfg.logoName = file ? file.name : '';
      refreshPreview();
      ui.toast('success', 'Logo diterapkan.');
    }
    if (t.getAttribute('data-action') === 'whitelabel-watermark') { st.cfg.watermark = t.checked; refreshPreview(); }
    // va3 toggle event carries checkbox too
  }
  function onToggle(e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-action') === 'whitelabel-watermark') { st.cfg.watermark = t.checked; refreshPreview(); }
  }
  function onClick(e) {
    if (!e.target.closest) return;
    var col = e.target.closest('[data-action="whitelabel-color"]');
    if (col) { st.cfg.brandColor = col.getAttribute('data-color'); render(); return; }
    if (e.target.closest('[data-action="whitelabel-save"]')) {
      var inp = el.querySelector('[data-wl-field="header"]');
      st.cfg.header = inp ? inp.value : st.cfg.header;
      if (!st.cfg.header.trim()) { st.errors.header = 'Nama header wajib diisi.'; render(); var n2 = el.querySelector('[data-wl-field="header"]'); if (n2) n2.focus(); return; }
      st.errors.header = null;
      ui.toast('success', 'White label diterapkan.');
      return;
    }
    if (e.target.closest('[data-action="whitelabel-reset"]')) {
      ui.confirm({ title: 'Reset ke default?', body: 'Pengaturan white label dikembalikan ke default Estrada.', confirmLabel: 'Reset' }).then(function (ok) {
        if (!ok || disposed) return;
        st.cfg = { brandColor: DEFAULTS.brandColor, header: '', footer: '', logoName: '', watermark: false };
        st.errors = {}; render();
        ui.toast('success', 'White label direset.');
      });
    }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  el.addEventListener('va3:toggle', onToggle);
  render(); restartPoll();
  return function () {
    disposed = true; st.mock.destroy();
    if (poll) clearInterval(poll);
    el.removeEventListener('click', onClick); el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange); el.removeEventListener('va3:toggle', onToggle);
  };
});
