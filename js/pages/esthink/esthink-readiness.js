// Implementation Readiness — replaces HEAD:src/screens/esthink/Readiness.jsx
// Libs: lib/esthinkData.js (READINESS, OUTLETS, activeOutlets). Helper: intelligence-filters.js (mockLoad port).
App.page('esthink-readiness', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/shared/intelligence-filters.js');
  var shared = window.EsthinkIntel;
  var D;
  try { D = await App.lib('lib/esthinkData.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }

  var GATES = [
    { id: 'G1', label: 'MVP scope', status: 'done' },
    { id: 'G2', label: 'Data end-to-end', status: 'in_progress' },
    { id: 'G3', label: 'Methodology', status: 'pending' },
    { id: 'G4', label: 'Intelligence', status: 'pending' },
    { id: 'G5', label: 'Actionability', status: 'pending' },
    { id: 'G6', label: 'Security/privacy', status: 'done' },
    { id: 'G7', label: 'Reliability', status: 'pending' },
    { id: 'G8', label: 'Reporting', status: 'pending' },
    { id: 'G9', label: 'Operability', status: 'pending' },
    { id: 'G10', label: 'Pilot', status: 'pending' }
  ];
  function statusBadge(status, style) {
    var pair = status === 'done' ? ['badge-up', 'Selesai']
      : status === 'in_progress' ? ['badge-info', 'Berjalan']
      : ['badge-unknown', 'Pending'];
    return h`<span class="badge ${pair[0]}" style="${style || ''}">${pair[1]}</span>`;
  }
  function copyStages(src) {
    return (src || []).map(function (s) {
      var o = {}; Object.keys(s).forEach(function (k) { o[k] = s[k]; });
      o.items = (s.items || []).map(function (it) { var c = {}; Object.keys(it).forEach(function (k) { c[k] = it[k]; }); return c; });
      return o;
    });
  }

  var st = {
    outlet: 'OUT-01',
    stages: copyStages(D.READINESS),
    mock: shared.mockLoad('ok', 650)
  };
  var disposed = false, poll = null;

  function render() {
    if (disposed) return;
    var loading = st.mock.isLoading(), error = st.mock.isError(), ready = st.mock.isReady();
    var hasData = st.outlet === 'OUT-01';
    var outletObj = (D.OUTLETS || []).find(function (o) { return o.id === st.outlet; });
    var outletName = outletObj ? outletObj.name : st.outlet;
    var allItems = [];
    st.stages.forEach(function (s) { (s.items || []).forEach(function (it) { allItems.push(it); }); });
    var doneCount = allItems.filter(function (it) { return it.status === 'done'; }).length;
    var pct = allItems.length ? Math.round((doneCount / allItems.length) * 100) : 0;
    var activeStageIdx = st.stages.findIndex(function (s) { return (s.items || []).some(function (it) { return it.status !== 'done'; }); });
    if (activeStageIdx === -1) activeStageIdx = st.stages.length - 1;

    var body = '';
    if (loading) body = h`<div style="height:220px"></div>`;
    if (error) body = ui.errorState({ message: 'Gagal memuat data', retryAction: 'readiness-retry' });
    if (ready && !hasData) {
      body = ui.sectionCard({ body: ui.emptyState({ title: 'Belum ada readiness checklist untuk outlet ini', hint: outletName + ' belum memiliki data assessment/checklist tercatat. Pilih Kelapa Gading Flagship untuk melihat contoh checklist yang sudah berjalan.' }) });
    }
    if (ready && hasData) {
      var strip = st.stages.map(function (s, i) {
        return h`<span style="display:flex;align-items:center;gap:8px">${i > 0 ? App.icon('ChevronRight', 12, { style: 'color:var(--border-bright)' }) : ''}<span style="color:${i === activeStageIdx ? '#5821B6' : 'var(--text-200)'};font-weight:${i === activeStageIdx ? 700 : 500}">${s.stage}</span></span>`;
      });
      var circ = 2 * Math.PI * 60;
      var dash = circ * pct / 100;
      var radial = h`<svg width="150" height="150" viewBox="0 0 150 150" role="img" aria-label="Kesiapan ${pct} persen"><circle cx="75" cy="75" r="60" fill="none" stroke="var(--bg-overlay)" stroke-width="13"/><circle cx="75" cy="75" r="60" fill="none" stroke="#5821B6" stroke-width="13" stroke-linecap="round" stroke-dasharray="${dash} ${circ}" transform="rotate(-90 75 75)"/></svg><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none"><div style="font-size:24px;font-family:var(--font-display),inherit;font-weight:700;color:#5821B6">${pct}%</div><div style="font-size:9.5px;color:var(--text-300)">Kesiapan</div></div>`;
      var summaryBody = h`<div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap"><div style="position:relative;width:150px;height:150px;flex-shrink:0">${radial}</div><div style="flex:1;min-width:180px"><div style="font-size:13px;color:var(--text-100);font-weight:600;margin-bottom:6px">Kesiapan ${pct}%</div><div style="font-size:12px;color:var(--text-300);line-height:1.6;margin-bottom:10px">${doneCount} dari ${allItems.length} item checklist selesai lintas ${st.stages.length} tahap implementasi.</div><div style="display:flex;gap:8px;flex-wrap:wrap">${st.stages.map(function (s) { var d = (s.items || []).filter(function (it) { return it.status === 'done'; }).length; return h`<span class="badge badge-unknown" style="font-size:10px">${s.stage}: ${d}/${(s.items || []).length}</span>`; })}</div></div></div>`;
      var gatesTable = h`<table class="table dtable"><thead><tr><th>Gate</th><th>Status</th></tr></thead><tbody>${GATES.map(function (g) { return h`<tr><td style="font-size:12px;color:var(--text-200)"><b style="color:var(--text-100)">${g.id}</b> · ${g.label}</td><td>${statusBadge(g.status)}</td></tr>`; })}</tbody></table>`;
      var stageCards = st.stages.map(function (s, si) {
        var rows = (s.items || []).map(function (it, ii) {
          return h`<div style="display:flex;align-items:center;gap:12px;padding:10px 2px;border-bottom:1px solid var(--border-dim)">${statusBadge(it.status, 'flex-shrink:0')}<div style="flex:1;min-width:0"><div style="font-size:12.5px;color:var(--text-100);font-weight:500">${it.label}</div><div style="font-size:11px;color:var(--text-300)">Owner: ${it.owner}</div></div><div style="font-family:var(--font-mono);font-size:11px;color:var(--text-300);flex-shrink:0;max-width:170px;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${it.evidence || ''}">${it.evidence || ''}</div><button type="button" class="btn-sm-ghost" data-action="readiness-mark-done" data-si="${si}" data-ii="${ii}" ${it.status === 'done' ? 'disabled' : ''} style="flex-shrink:0">Tandai selesai</button></div>`;
        });
        var extra = '';
        if ((s.stage || '').indexOf('2.') === 0) extra = h`<div style="margin-top:12px">${ui.inlineNotice({ tone: 'info', icon: 'Info', body: 'Baseline 2\u20134 minggu diperlukan sebelum threshold & target numerik ditetapkan.' })}</div>`;
        return ui.sectionCard({ title: s.stage, style: 'margin-bottom:16px', body: h`${rows}${extra}` });
      });
      body = h`<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px;font-size:11px;color:var(--text-300)"><span style="font-family:var(--font-mono);letter-spacing:.06em">TAHAP IMPLEMENTASI</span>${strip}</div><div class="g21 mb-4">${ui.sectionCard({ title: 'Ringkasan Kesiapan', sub: outletName, body: summaryBody })}${ui.sectionCard({ title: 'Release Gates', sub: 'G1\u2013G10 acceptance checklist', pad: false, body: gatesTable })}</div>${stageCards}`;
    }

    el.innerHTML = String(ui.esthinkPage({
      title: 'Implementation Readiness',
      subtitle: 'Checklist kesiapan & acceptance per outlet \u2014 evidence dan owner',
      actions: ui.outletFilter({ outlets: D.activeOutlets ? D.activeOutlets() : (D.OUTLETS || []), value: st.outlet, allowAll: false, width: 240 }),
      body: body
    }));
  }

  function restartPoll() {
    if (poll) clearInterval(poll);
    poll = setInterval(function () { if (st.mock.isReady() || st.mock.isError()) { render(); clearInterval(poll); poll = null; } }, 100);
  }
  function onOutlet(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-va3-outlet-value]') : null;
    if (t && e.detail && e.detail.value != null) { st.outlet = e.detail.value; render(); }
  }
  function onClick(e) {
    var dom = e.target.closest ? e.target.closest('[data-action="readiness-mark-done"]') : null;
    if (dom && !dom.disabled) {
      var si = Number(dom.getAttribute('data-si')), ii = Number(dom.getAttribute('data-ii'));
      st.stages = st.stages.map(function (s, sIdx) {
        if (sIdx !== si) return s;
        var o = {}; Object.keys(s).forEach(function (k) { o[k] = s[k]; });
        o.items = (s.items || []).map(function (it, iIdx) {
          if (iIdx !== ii) return it;
          var c = {}; Object.keys(it).forEach(function (k) { c[k] = it[k]; }); c.status = 'done'; return c;
        });
        return o;
      });
      render();
      ui.toast('success', 'Item ditandai selesai');
      return;
    }
    if (e.target.closest && e.target.closest('[data-action="readiness-retry"]')) { st.mock.reload(); render(); restartPoll(); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('va3:outlet-change', onOutlet);
  render(); restartPoll();
  return function () {
    disposed = true;
    st.mock.destroy();
    if (poll) clearInterval(poll);
    el.removeEventListener('click', onClick);
    el.removeEventListener('va3:outlet-change', onOutlet);
  };
});
