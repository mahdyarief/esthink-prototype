// Sales Configurator — replaces HEAD:src/screens/esthink/SalesConfigurator.jsx
// Libs: none (local sources config). Helper: _expansion-shared.js (useMockLoad port).
App.page('esthink-configurator', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared;

  var SOURCES = [
    { id: 'vision', label: 'Vision / CCTV', dep: 'Memerlukan kredensial VMS & channel mapping per outlet.' },
    { id: 'pos', label: 'POS', dep: 'Memerlukan integrasi API/OAuth sesuai vendor POS outlet.' },
    { id: 'csat', label: 'CSAT', dep: 'Native form aktif otomatis; tool eksternal (Google Forms dsb) opsional.' },
    { id: 'iot', label: 'IoT Sensor', dep: 'Memerlukan gateway MQTT terpasang on-site.' },
    { id: 'kds', label: 'KDS', dep: 'Memerlukan webhook dari vendor Kitchen Display System.' },
    { id: 'crm', label: 'CRM', dep: 'Memerlukan API key platform CRM/campaign pelanggan.' }
  ];
  var FREE_OUTLETS = 3;
  function scaleLabel(n) { return n <= FREE_OUTLETS ? 'Starter (dalam kuota gratis)' : n <= 10 ? 'Growth' : 'Enterprise'; }

  var st = { outlets: 5, sources: ['vision', 'pos'], retention: '12', support: 'Standard', mock: shared.mockLoad('ok', 650) };
  var disposed = false, poll = null;

  function summaryHtml() {
    var addon = Math.max(0, st.outlets - FREE_OUTLETS);
    var selected = SOURCES.filter(function (s) { return st.sources.indexOf(s.id) !== -1; });
    return h`<div style="display:flex;flex-direction:column;gap:9px;margin-bottom:16px">
      <div class="stat-row" style="padding:9px 12px;background:var(--bg-overlay);border-radius:8px">
        <span style="font-size:11.5px;color:var(--text-300)">Module License</span>
        <span style="font-size:12.5px;color:var(--text-100);font-weight:500">1 × Retail &amp; F&amp;B (Yearly)</span>
      </div>
      <div class="stat-row" style="padding:9px 12px;background:var(--bg-overlay);border-radius:8px">
        <span style="font-size:11.5px;color:var(--text-300)">Outlet Add-on</span>
        <span style="font-size:12.5px;color:${addon > 0 ? 'var(--cyan)' : 'var(--text-200)'};font-weight:600;font-family:var(--font-mono)">${addon} outlet ${addon > 0 ? '(3 dari ' + st.outlets + ' termasuk gratis)' : '(dalam kuota gratis)'}</span>
      </div>
      <div class="stat-row" style="padding:9px 12px;background:var(--bg-overlay);border-radius:8px">
        <span style="font-size:11.5px;color:var(--text-300)">Scale</span>
        <span class="badge badge-cyan">${scaleLabel(st.outlets)}</span>
      </div>
      <div class="stat-row" style="padding:9px 12px;background:var(--bg-overlay);border-radius:8px">
        <span style="font-size:11.5px;color:var(--text-300)">Retention</span>
        <span style="font-size:12.5px;color:var(--text-100)">${st.retention} bulan</span>
      </div>
      <div class="stat-row" style="padding:9px 12px;background:var(--bg-overlay);border-radius:8px">
        <span style="font-size:11.5px;color:var(--text-300)">Support tier</span>
        <span style="font-size:12.5px;color:var(--text-100)">${st.support}</span>
      </div>
    </div>
    <div class="sect-lbl" style="margin-bottom:8px">Dependency Implementasi</div>
    ${selected.length === 0 ? h`<div style="font-size:11.5px;color:var(--text-300)">Pilih minimal satu source untuk melihat dependency.</div>`
      : h`<div style="display:flex;flex-direction:column;gap:7px">${selected.map(function (s) {
          return h`<div style="display:flex;gap:8px;font-size:11.5px;color:var(--text-200);line-height:1.5"><span style="color:var(--cyan);font-weight:600;flex-shrink:0">${s.label}</span><span style="color:var(--text-300)">${s.dep}</span></div>`;
        })}</div>`}`;
  }

  function refreshSummary() {
    var n = el.querySelector('[data-config-summary]');
    if (n) n.innerHTML = String(summaryHtml());
  }

  function render() {
    if (disposed) return;
    var loading = st.mock.isLoading(), ready = st.mock.isReady();
    var body = h`<div style="margin-bottom:16px">${ui.inlineNotice({ tone: 'info', body: 'Alat INTERNAL (Estrada) — FR-L04/L05. Tidak memberi akses ke data customer (role terpisah). Ditampilkan untuk kelengkapan.' })}</div>`;
    if (loading) body = h`${body}<div style="height:380px"></div>`;
    if (ready) {
      body = h`${body}
      <div class="g12">
        ${ui.sectionCard({ title: 'Konfigurasi Paket', body: h`
          ${ui.field({ label: 'Domain Pack', span: 2, control: h`<label style="display:flex;align-items:center;gap:8px;cursor:not-allowed"><input type="checkbox" checked disabled class="input" style="width:15px;height:15px"><span style="font-size:12.5px;color:var(--text-200)">Retail &amp; F&amp;B</span></label>` })}
          <div style="font-size:10.5px;color:var(--text-300);margin-top:-8px;margin-bottom:14px">Domain Pack tunggal tersedia pada MVP — pemilihan lain akan aktif setelah pack tambahan dirilis.</div>
          ${ui.field({ label: 'Jumlah outlet', required: true, hint: FREE_OUTLETS + ' outlet pertama termasuk gratis pada Module License.', span: 1, control: h`<input type="number" min="1" value="${st.outlets}" class="input" data-config="outlets">` })}
          ${ui.field({ label: 'Retention data', span: 1, control: h`<select class="select" data-config="retention">${[['6', '6 bulan'], ['12', '12 bulan'], ['24', '24 bulan']].map(function (o) { return h`<option value="${o[0]}"${st.retention === o[0] ? ' selected' : ''}>${o[1]}</option>`; })}</select>` })}
          ${ui.field({ label: 'Sources', hint: 'Menentukan connector & dependency yang perlu disiapkan tim implementasi.', span: 2, control: h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 12px">${SOURCES.map(function (s) {
            return h`<label style="display:flex;align-items:center;gap:8px;cursor:pointer"><input type="checkbox" ${st.sources.indexOf(s.id) !== -1 ? 'checked' : ''} class="input" style="width:15px;height:15px;cursor:pointer" data-config-source="${s.id}"><span style="font-size:12.5px;color:var(--text-200)">${s.label}</span></label>`;
          })}</div>` })}
          ${ui.field({ label: 'Support tier', span: 2, control: h`<select class="select" data-config="support">${['Standard', 'Premium'].map(function (o) { return h`<option value="${o}"${st.support === o ? ' selected' : ''}>${o}</option>`; })}</select>` })}
          <button type="button" class="btn-sm" data-action="config-generate">Generate Proposal</button>
          <div style="display:flex;align-items:flex-start;gap:6px;margin-top:10px;font-size:10.5px;color:var(--text-300)">${App.icon('ShieldOff', 12, { style: 'flex-shrink:0;margin-top:1px' })}<span>Catatan (FR-L05): Configurator tidak menampilkan data tenant customer.</span></div>` })}
        ${ui.sectionCard({ title: 'Proposal Summary', sub: 'Recompute otomatis mengikuti konfigurasi di kiri (FR-L05)', body: h`<div data-config-summary>${summaryHtml()}</div>` })}
      </div>
      ${ui.sectionCard({ title: 'Implementation Checklist', sub: 'FR-L06 — tahapan onboarding setelah proposal disepakati', style: 'margin-top:16px', actions: h`<button type="button" class="btn-sm-outline" data-action="config-open-readiness">${App.icon('ClipboardList', 12)} Buka Readiness ${App.icon('ArrowRight', 12)}</button>`, body: h`<div style="font-size:12px;color:var(--text-300);line-height:1.6">Checklist readiness (assessment source/API, connector &amp; mapping, baseline, alert → action) dikelola pada layar Implementation Readiness dan diisi oleh tim implementasi setelah proposal ini disepakati.</div>` })}`;
    }
    el.innerHTML = String(ui.esthinkPage({
      title: 'Sales Configurator',
      subtitle: 'Alat internal — susun paket berdasarkan source, module, dan scale',
      body: body
    }));
  }

  function restartPoll() {
    if (poll) clearInterval(poll);
    poll = setInterval(function () { if (st.mock.isReady() || st.mock.isError()) { render(); clearInterval(poll); poll = null; } }, 100);
  }
  function onInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.getAttribute('data-config') === 'outlets') { st.outlets = Math.max(1, Number(t.value) || 1); refreshSummary(); }
  }
  function onChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var cfg = t.getAttribute('data-config');
    if (cfg === 'outlets') { st.outlets = Math.max(1, Number(t.value) || 1); refreshSummary(); return; }
    if (cfg === 'retention') { st.retention = t.value; refreshSummary(); return; }
    if (cfg === 'support') { st.support = t.value; refreshSummary(); return; }
    var src = t.getAttribute('data-config-source');
    if (src) {
      var i = st.sources.indexOf(src);
      if (t.checked && i === -1) st.sources.push(src);
      if (!t.checked && i !== -1) st.sources.splice(i, 1);
      refreshSummary();
    }
  }
  function onClick(e) {
    if (e.target.closest && e.target.closest('[data-action="config-generate"]')) { ui.toast('success', 'Proposal ringkasan dibuat.'); return; }
    if (e.target.closest && e.target.closest('[data-action="config-open-readiness"]')) { ctx.navigate('esthink-readiness'); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  render(); restartPoll();
  return function () {
    disposed = true;
    st.mock.destroy();
    if (poll) clearInterval(poll);
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
  };
});
