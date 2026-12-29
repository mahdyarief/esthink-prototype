// esthink-bi-builder.js — ESTHINK Analytics Studio "Report Builder" (navId esthink-bi-builder).
// Replaces HEAD src/screens/esthink/BiBuilder.jsx (BiBuilder + VisualCard usage).
// Canvas: left data panel (field groups/search), centre grid canvas with
// drag-drop/resize/drill/cross-filter, right VisualPanel. Visuals are rendered
// by bi-studio.js (`__biStudio.visualCardHtml`).
App.page('esthink-bi-builder', async function (el, ctx) {
  'use strict';
  var h = App.h, ui = App.ui;
  el.innerHTML = String(h`<div role="status">Memuat model dan data dashboard…</div>`);
  var Report = await App.lib('lib/biReportBuilder.js');
  await App.load('js/pages/esthink/shared/bi-studio.js');
  var B = await App.lib('lib/biStudio.js');
  var AL = null;
  try { AL = await App.lib('lib/esthinkAlerts.js'); } catch (e) { AL = null; }
  var SH = window.__biStudio;
  function canCreateDashboard() {
    try { return typeof SH.can === 'function' ? !!SH.can('dashboard.create') : false; } catch (e) { return false; }
  }
  function canEditDash(d) {
    if (!d) return false;
    if (typeof B.canEditDashboard === 'function') { try { return !!B.canEditDashboard(d); } catch (e) {} }
    if (d.kind === 'template' || d.owner === 'Estrada (template)') return false;
    var ow = String(d.ownerEmail || '').trim().toLowerCase();
    if (ow) { var em = SH.currentEmail(); return !!em && ow === em; }
    return d.status === 'Draf' || d.kind === 'custom' || !d.kind;
  }

  var WELL_LABEL = { axis: 'Sumbu / Baris', legend: 'Legenda / Kolom', values: 'Nilai' };
  var SMALL = ['kpi', 'text'];
  var disposed = false;
  var destroys = [], pendingMounts = [];
  var studio = SH.createStudio(B, function () { if (!suppress) render(); });
  var suppress = false;
  var rendering = false;
  var renderQueued = false;
  var st0 = studio.get();
  var initial = null;
  var blockedDash = null;
  if (ctx.params && ctx.params.open) {
    var found = (st0.dashboards || []).find(function (d) { return d.id === ctx.params.open; });
    if (found) {
      if (canEditDash(found)) { initial = B.editable(found); if (!initial.id) initial.id = found.id; }
      else blockedDash = found;
    }
  }
  if (!initial && !blockedDash && ctx.params && ctx.params.dataset) initial = SH.blankReport(B, st0, ctx.params.dataset);
  if (!initial && !blockedDash && ctx.params && ctx.params.newReport) initial = SH.blankReport(B, st0);
  if (!initial && !blockedDash) {
    var custom = (st0.dashboards || []).find(function (d) { return d.kind === 'custom' && canEditDash(d); });
    initial = custom ? B.editable(custom) : SH.blankReport(B, st0);
    if (custom && !initial.id) initial.id = custom.id;
  }
  if (!initial) initial = SH.blankReport(B, st0);
  var starting = !!(ctx.params && ctx.params.newReport && !ctx.params.open);
  var choice = { metric: ctx.params?.metric };
  if (starting) initial.range = B.readViewParams(ctx.params, []).range || initial.range;
  var exampleModel = initial.dataset;
  var draft = initial;
  var reportStyle = h`<style>
    .bi-report-start,.bi-report-fields{display:grid;gap:16px;align-items:start;grid-template-columns:repeat(2,minmax(0,1fr))}
    .bi-report-start{grid-template-columns:minmax(0,3fr) minmax(0,2fr);font-size:13px;line-height:1.55}
    .bi-report-start h3{font-size:14px;margin:0 0 12px}
    .bi-report-start h3:not(:first-child){margin-top:18px;padding-top:16px;border-top:1px solid var(--border-dim)}
    .bi-report-fields>.field{margin-bottom:0!important}
    .bi-report-start>*, .bi-report-fields>*{min-width:0;overflow-wrap:anywhere}
    .bi-report-fields :is(input,textarea,select){width:100%;max-width:100%}
    .bi-report-start small,.bi-report-start p{display:block;color:var(--text-200);margin:8px 0 14px;font-size:12px}
    .bi-report-start :is(th,td){padding:7px 0;border-bottom:1px solid var(--border-dim)}
    .bi-builder-layout>*,.bi-canvas-grid>*{min-width:0}
    .bi-builder-head .bi-report-fields{grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:8px}
    .bi-builder-head .bi-report-fields label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
    .bi-builder-head [data-bi-name]{font-weight:700}
    .bi-builder-head [data-bi-desc]{height:36px;min-height:36px;padding-block:7px;line-height:20px;field-sizing:fixed;resize:vertical}
    .bi-builder-head #bi-name-error:empty{display:none}
    [data-bi-demo-toggle]{display:list-item;list-style:disclosure-closed inside}
    [data-bi-demo-sim][open]>[data-bi-demo-toggle]{list-style-type:disclosure-open}
    .bi-builder-layout .select{text-overflow:ellipsis}
    .bi-canvas-grid [data-bi-widget-meta] .badge{height:auto;white-space:normal;max-width:100%}
    .bi-canvas-grid>[data-bi-vis="kpi"] [data-bi-drag-handle]>span{flex-wrap:wrap;max-width:100%}
    .bi-canvas-grid>[data-bi-vis="kpi"] [data-bi-drag-handle]>span>div{flex-basis:40px!important}
    .bi-type-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:4px}
    .bi-type-grid button{flex-direction:column;justify-content:flex-start;height:auto;min-width:0;padding:6px 2px;gap:4px;font-size:10.5px;font-weight:500;line-height:1.25;white-space:normal;text-align:center}
    .bi-canvas-grid>[data-bi-vis="kpi"]{padding-inline:10px}
    .bi-canvas-grid [data-bi-vis="kpi"] [data-bi-card-body]{container-type:inline-size}
    .bi-canvas-grid [data-bi-card][data-bi-vis="kpi"] [data-bi-card-body] div:has(>[style*="font-size:26px"]){height:auto!important;min-height:96px}
    .bi-canvas-grid [data-bi-card][data-bi-vis="kpi"] [data-bi-card-body] [style*="font-size:26px"]{font-size:clamp(11px,16cqw,26px)!important;white-space:nowrap}
    @media(max-width:1050px){.bi-report-start{grid-template-columns:minmax(0,1fr)}}
    @media(max-width:640px){.bi-report-fields,.bi-builder-head .bi-report-fields{grid-template-columns:minmax(0,1fr)}.bi-report-start button{width:100%}
      .bi-builder-layout main{grid-row:1}.bi-builder-layout>aside:first-child{max-height:280px!important}
      .bi-canvas-grid>[data-bi-card]{overflow:auto}.bi-builder-layout :is(select,input),.bi-builder-head :is(select,input){max-width:100%}}
  </style>`;
  var sel = draft.visuals && draft.visuals[0] ? draft.visuals[0].id : null;
  var q = '';
  var stInit = studio.get();
  var dsInit = stInit.datasets.find(function (d) { return d.id === draft.dataset; }) || null;
  var range = App.clone(draft.range || (dsInit ? dsInit.range : null) || B.DEFAULT_RANGE);
  var site = 'all';
  var slicerVals = {};
  var cross = null;
  var dirty = false;
  var autosaveTimer = null;
  var autosaveMsg = '';
  var calcOpen = false;
  var alertFor = null;
  var pub = null;
  var ins = {};
  var drillOnMap = {};
  var drillPath = {};
  var focusKey = null;
  var pendingTriggerFocus = null;
  function restoreTriggerFocus(selAttr) {
    pendingTriggerFocus = selAttr;
    var target = el.querySelector(selAttr);
    if (target) target.focus();
    var pending = selAttr;
    setTimeout(function () { if (pendingTriggerFocus === pending) pendingTriggerFocus = null; }, 0);
  }
  var cloneInfo = null;
  var SHARE_ROLES = ['Organization Admin', 'Outlet Manager', 'Viewer', 'Data Analyst'];
  var shareRolesLocal = (draft.share && draft.share.roles && draft.share.roles.length) ? draft.share.roles.slice() : ['Organization Admin'];
  var shareEdited = false;
  var shareMsg = '';
  var recipientRole = 'Organization Admin';
  function refreshShareRoles(roles) {
    if (Array.isArray(roles)) shareRolesLocal = roles.slice();
    if (shareRolesLocal.indexOf(recipientRole) < 0) recipientRole = shareRolesLocal[0] || 'Organization Admin';
  }
  function isPartialRange() { return !!(range && range.to && String(range.to) >= '2026-11-25'); }
  function fmtDateLong(iso) {
    if (!iso) return '—';
    var d = new Date(String(iso) + 'T00:00:00');
    if (isNaN(d.getTime())) return String(iso);
    try { return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return String(iso); }
  }
  function widgetMetaHtml(v, vdata) {
    var st = studio.get();
    var ds = dsOf();
    if (!ds) return '';
    var fresh = ds && ds.origin === 'question' && typeof B.freshness === 'function' ? B.freshness(ds, st) : null;
    if (v.type === 'text') return h`<div data-bi-widget-meta="${v.id}" style="font-size:11px;color:var(--text-300);line-height:1.5;border-top:1px solid var(--border-dim);padding-top:6px;margin-top:6px"><span><b>Terakhir diperbarui:</b> ${fresh ? fresh.text : '—'}</span> · <span><b>Cakupan:</b> — (catatan teks)</span> · <span><b>Metode:</b> teks manual</span></div>`;
    if (vdata.denied) {
      return h`<div data-bi-widget-meta="${v.id}" data-bi-widget-meta-denied="1" style="font-size:11px;color:var(--text-300);line-height:1.5;border-top:1px solid var(--border-dim);padding-top:6px;margin-top:6px"><span><b>Terakhir diperbarui:</b> —</span> · <span><b>Cakupan:</b> visual tidak dapat diakses</span> · <span><b>Metode:</b> —</span></div>`;
    }
    var labels = (v.values || []).map(function (id) { return SH.measureOf(id, st.measures, st.calcs).label; });
    var descs = (v.values || []).map(function (id) { return SH.measureOf(id, st.measures, st.calcs).desc; }).filter(Boolean);
    var rows = vdata.rows ? vdata.rows.length : 0;
    var fixed = vdata.coverage?.some(x => x.fixed);
    var freshPill = fresh && fresh.kind !== 'ok' ? SH.pill(fresh.kind === 'failed' ? 'Gagal memuat' : 'Data lama', fresh.kind === 'failed' ? 'bad' : 'warn') : '';
    return h`<div data-bi-widget-meta="${v.id}" style="font-size:11px;color:var(--text-300);line-height:1.5;border-top:1px solid var(--border-dim);padding-top:6px;margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span><b>Terakhir diperbarui:</b> ${fresh ? fresh.text : fmtDateLong(range.to) + ' (simulasi)'}</span><span>·</span><span><b>Cakupan:</b> ${labels.length ? rows + ' baris hasil (simulasi)' : 'belum ada metrik'}</span><span>·</span><span><b>Metode:</b> ${labels.length ? 'Metric Engine — ' + labels.join(', ') : '—'}${descs.length ? h` · ${descs[0]}` : ''}</span>${freshPill}${fixed ? SH.pill('Tanpa tanggal', 'neutral') : isPartialRange() ? SH.pill('Periode parsial', 'warn') : SH.pill('Periode lengkap', 'ok')}</div>`;
  }
  var demoOpen = false;
  function demoSimHtml() {
    return h`<details class="card px-[14px] py-[12px]" data-bi-demo-sim style="display:block;margin-top:14px"${demoOpen ? h` open` : ''}>
      <summary data-bi-demo-toggle style="cursor:pointer;font-size:13px;font-weight:700">Simulasi untuk demo</summary>
      <div style="font-size:12px;color:var(--text-300);line-height:1.6;margin-top:6px">Bagian ini hanya untuk panduan demo dan bukan bagian dari desain editor.</div>
      ${gapBPanelHtml()}${shareScheduleInner()}
    </details>`;
  }
  var GAPB_TYPES = [['kpi', 'Kartu KPI'], ['line', 'Garis'], ['bar', 'Batang'], ['stacked', 'Batang bertumpuk'], ['table', 'Tabel & pivot'], ['heatmap', 'Heatmap'], ['gauge', 'Gauge'], ['funnel', 'Funnel'], ['denah', 'Denah zona'], ['text', 'Teks/catatan']];
  var gapBState = { msg: '', edgeMsg: '', edgeRuns: 0, edgeKinds: {}, count: 0, added: 0 };
  function gapBCount() { return (draft.visuals || []).length; }
  function gapBPanelHtml() {
    var typeBtns = GAPB_TYPES.map(function (t) { return h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-gapb-add="${t[0]}">${t[1]}</button>`; });
    var edgeBtns = [['builder', 'Dashboard builder'], ['metric', 'Metric builder'], ['prep', 'Data preparation']].map(function (t) { return h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-gapb-edge="${t[0]}">${t[1]} di Edge</button>`; });
    var activeDs = dsOf();
    var liveModel = !!(activeDs && String(activeDs.mode || '').toLowerCase() === 'live');
    var semanticLead = liveModel ? 'Tambahkan visual dari semantic layer (Metric Engine).' : 'Tambahkan visual dari semantic layer (Metric Engine saja — bukan query langsung ke sumber).';
    return h`<div style="margin-top:14px;border-top:1px solid var(--border-dim);padding-top:14px" data-gapb-panel>
      <div style="font-weight:700;font-size:13px;margin-bottom:4px">Penyusun dashboard</div>
      <div style="font-size:11.5px;color:var(--text-300);line-height:1.6;margin-bottom:10px">${semanticLead} Setiap visual menampilkan kesegaran, cakupan, dan metode; periode parsial diberi label. Ubah lebar visual pada panel visual, lalu simpan draf. Builder, metric builder, dan data preparation berjalan di Edge Box tanpa internet (simulasi 0 byte egress).</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center" role="group" aria-label="Tambah visual">${typeBtns}</div>
      <div style="font-size:12px;margin-top:8px">Visual pada kanvas: <b data-gapb-count>${gapBCount()}</b></div>
      <div role="status" aria-live="polite" data-gapb-out style="font-size:12px;margin-top:6px;min-height:18px">${gapBState.msg}</div>
      <div style="margin-top:12px;border-top:1px solid var(--border-dim);padding-top:10px">
        <div style="font-weight:700;font-size:12px;margin-bottom:6px">Tanpa internet (simulasi)</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${edgeBtns}</div>
        <div role="status" aria-live="polite" data-gapb-edge-out style="font-size:12px;margin-top:6px;min-height:18px">${gapBState.edgeMsg}</div>
      </div>
    </div>`;
  }
  function activeGapFields() {
    var st = studio.get();
    var ds = dsOf();
    if (!ds) return { dims: [], measures: [] };
    var F = B.fieldsOf(ds, st.measures, st.calcs);
    return {
      dims: (F.dims || []).map(function (d) { return d.id; }),
      measures: (F.measures || []).map(function (m) { return m.id; })
    };
  }
  function pickGapField(list, prefer) {
    for (var i = 0; i < prefer.length; i++) if (list.indexOf(prefer[i]) >= 0) return prefer[i];
    return list.length ? list[0] : null;
  }
  function gapTypeDims(type) {
    return { w: type === 'kpi' ? 3 : type === 'text' ? 12 : type === 'gauge' ? 4 : 6, h: SMALL.indexOf(type) >= 0 ? 1 : 2 };
  }
  function forceGapType(v, type) {
    if (!v || v.type === type) return;
    var d = gapTypeDims(type);
    patchVisual(v.id, { type: type, w: d.w, h: d.h });
  }
  function gapBAdd(type) {
    if (isFull()) return;
    var activeDs = dsOf();
    if (activeDs) {
      var gf = activeGapFields();
      var m = type === 'text' ? null : pickGapField(gf.measures, type === 'funnel' ? ['pengunjung'] : ['pendapatan']);
      addVisual(type, m || undefined);
      var qv = selVOf();
      forceGapType(qv, type);
      if (qv && type === 'line') {
        var lineDim = pickGapField(gf.dims, ['tanggal']);
        if (lineDim) patchVisual(qv.id, { axis: [lineDim] });
      }
      if (qv && (type === 'bar' || type === 'stacked' || type === 'heatmap' || type === 'table' || type === 'denah')) {
        var catDim = pickGapField(gf.dims, ['outlet']);
        if (catDim) patchVisual(qv.id, { axis: [catDim] });
      }
    }
    gapBState.count = gapBCount();
    gapBState.added += 1;
    gapBState.msg = 'Visual ' + type + ' ditambahkan (simulasi) · total ' + gapBState.count + ' visual pada kanvas · ditambahkan sesi ini: ' + gapBState.added + '. Visual hanya membaca Metric Engine.';
    render();
    App.success('gap-b-widget-added');
    if (gapBState.added >= 6) App.success('gap-b-six-widgets');
  }
  function gapBEdge(kind) {
    gapBState.edgeRuns += 1;
    gapBState.edgeKinds[kind] = true;
    var label = kind === 'builder' ? 'Dashboard builder' : kind === 'metric' ? 'Metric builder' : 'Data preparation';
    // Sample lokal kecil: hitung terfilter, total, dan rasio secara nyata.
    var rows = [
      { id: 'A', nilai: 1200, status: 'lulus' },
      { id: 'B', nilai: 800, status: 'perlu-review' },
      { id: 'C', nilai: 2000, status: 'lulus' },
      { id: 'D', nilai: 400, status: 'perlu-review' }
    ];
    var picked;
    if (kind === 'builder') picked = rows.filter(function (r) { return r.status === 'lulus'; });
    else if (kind === 'metric') picked = rows.filter(function (r) { return r.nilai >= 800; });
    else picked = rows.filter(function (r) { return r.nilai <= 800; });
    var total = rows.reduce(function (sum, r) { return sum + r.nilai; }, 0);
    var pickedSum = picked.reduce(function (sum, r) { return sum + r.nilai; }, 0);
    var ratio = total ? pickedSum / total * 100 : 0;
    gapBState.edgeMsg = label + ' di Edge (simulasi): ' + picked.length + ' dari ' + rows.length + ' baris terfilter (' + picked.map(function (r) { return r.id + '=' + r.nilai; }).join(', ') + ') · total terfilter ' + pickedSum + ' dari total ' + total + ' · rasio ' + ratio.toFixed(1).replace('.', ',') + '% · 0 byte egress · langkah Edge sesi ini: ' + gapBState.edgeRuns + '.';
    render();
    App.success('gap-b-edge-' + kind);
    if (gapBState.edgeKinds.builder && gapBState.edgeKinds.metric && gapBState.edgeKinds.prep) App.success('gap-b-edge-parity');
  }
  function shareScheduleInner() {
    var canSee = shareRolesLocal.indexOf(recipientRole) >= 0;
    var rows = (draft.visuals || []).map(function (v) {
      var t = v.title || SH.autoTitle(v, studio.get().measures, studio.get().calcs, B);
      return h`<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;font-size:12px"><span>${t}</span>${canSee ? SH.pill('Terlihat oleh penerima', 'ok') : SH.pill('Tidak terlihat', 'warn')}</div>`;
    });
    var roleChecks = SHARE_ROLES.map(function (r) {
      return h`<label style="display:flex;gap:6px;align-items:center;font-size:12.5px"><input type="checkbox" class="input" style="width:16px;flex:none" data-bi-share-role="${r}"${shareRolesLocal.indexOf(r) >= 0 ? ' checked' : ''}> ${r}</label>`;
    });
    var recipOpts = SHARE_ROLES.map(function (r) { return h`<option value="${r}"${recipientRole === r ? ' selected' : ''}>${r}</option>`; });
    return h`<div style="margin-top:14px;border-top:1px solid var(--border-dim);padding-top:14px" data-bi-share-panel>
      <div style="font-weight:700;font-size:13px;margin-bottom:4px">Berbagi dan salinan (pratinjau)</div>
      <div style="font-size:11.5px;color:var(--text-300);line-height:1.6;margin-bottom:12px">Simulasi. Pratinjau ini tidak mengubah menu global dan tidak membuat tautan publik. Penerima hanya melihat isi ini setelah masuk (login) sesuai perannya sendiri; mode tampil berjalan di Cloud &amp; Edge (simulasi).</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px">
        <div>
          <div style="font-weight:700;font-size:12px;margin-bottom:6px">Salinan dashboard</div>
          <div style="font-size:12px;color:var(--text-300);line-height:1.6;margin-bottom:8px">${cloneInfo ? h`<span>Anda sedang mengedit salinan dari “${cloneInfo.from}”. Perubahan pada salinan ini tidak mengubah dashboard asal.</span>` : h`<span>Buat salinan yang dapat diedit. Mengedit salinan tidak mengubah dashboard asal, dan pembaruan paket domain tidak menimpa salinan khusus ini.</span>`}</div>
          <button type="button" class="btn-sm-outline" data-bi-clone-dash>${App.icon('Copy', 13)} Duplikat sebagai salinan yang dapat diedit</button>
          <div style="font-size:12px;margin-top:6px">Versi terbit terakhir: <b>${(versions().slice(-1)[0] || { no: 'belum ada' }).no}</b></div>
        </div>
        <div>
          <div style="font-weight:700;font-size:12px;margin-bottom:6px">Bagikan per peran (pratinjau penerima)</div>
          <div style="display:flex;flex-direction:column;gap:4px;margin-bottom:8px" role="group" aria-label="Peran penerima yang diizinkan">${roleChecks}</div>
          ${ui.field({ label: 'Lihat sebagai peran', control: h`<select class="select" data-bi-recipient-role aria-label="Lihat sebagai peran">${recipOpts}</select>` })}
          <div data-bi-recipient-preview aria-live="polite" style="margin-top:8px">
            ${!draft.visuals.length ? h`<div style="font-size:12px;color:var(--text-300)">Belum ada visual untuk dilihat penerima.</div>` : (!canSee ? h`<div style="font-size:12px">Peran <b>${recipientRole}</b> belum dipilih pada daftar berbagi. Tidak ada data visual yang terlihat untuk peran ini.</div>` : h`<div>${rows}</div><div style="font-size:11.5px;color:var(--text-300);margin-top:4px">${recipientRole === 'Organization Admin' ? 'Peran ini dapat melihat semua visual dan dapat mengedit salinannya sendiri.' : 'Peran ini hanya membaca. Ia tidak dapat mengedit dashboard ini.'}</div>`)}
          </div>
          <button type="button" class="btn-sm-outline" data-bi-share-apply style="margin-top:8px">Terapkan pengaturan berbagi ke draf</button>
          ${shareMsg ? h`<div role="status" aria-live="polite" data-bi-share-msg style="font-size:12px;margin-top:6px">${shareMsg}</div>` : ''}
        </div>
      </div>
    </div>`;
  }

  function newVisual(type) {
    type = type || 'bar';
    return Object.assign({ id: B.uid('v'), type: type, title: '', axis: [], legend: [], values: [], filters: {}, sort: 'none', topN: 0, labels: false }, gapTypeDims(type));
  }
  function dsOf() {
    var st = studio.get();
    if (!draft || draft.dataset == null) return null;
    return (st.datasets || []).find(function (d) { return d.id === draft.dataset; }) || null;
  }
  function modelAccessOf(st, dsId) {
    if (B && typeof B.modelAccess === 'function') { try { return B.modelAccess(st, dsId); } catch (e) {} }
    if (dsId == null || dsId === '') return 'missing';
    var id = String(dsId);
    var ds = ((st && st.datasets) || []).find(function (d) { return d && String(d.id) === id; });
    if (ds) return (ds.revoked === true || String(ds.revoked).toLowerCase() === 'true' || ds.access === 'revoked') ? 'revoked' : 'ok';
    if (st && Array.isArray(st.revokedModels) && st.revokedModels.map(String).indexOf(id) >= 0) return 'revoked';
    if (st && Array.isArray(st.dashboards) && st.dashboards.some(function (d) { return d && (String(d.dataset) === id || (d.draft && String(d.draft.dataset) === id)); })) return 'revoked';
    return 'missing';
  }
  function uncertifiedNamesFor(st, visual) {
    try {
      if (typeof B.uncertifiedOf === 'function') {
        return (B.uncertifiedOf(st || studio.get(), { visuals: [visual] }) || []).map(function (x) {
          var nm = x && x.name ? String(x.name) : String(x && x.id || '');
          return x && x.status ? nm + ' (' + x.status + ')' : nm;
        });
      }
    } catch (e) {}
    return [];
  }
  function syncDashboardAlertRules(dash, st) {
    if (!dash || !dash.id) return { error: '', skipped: [] };
    var dashId = String(dash.id);
    var desired = [];
    (dash.visuals || []).forEach(function (v) {
      if (!v || v.type === 'text' || !v.alert) return;
      var raw = v.alert.value;
      if (raw === '' || raw == null || isNaN(Number(raw))) return;
      desired.push(v);
    });
    if (!AL || typeof AL.saveDashboardRule !== 'function' || typeof AL.removeDashboardRule !== 'function') {
      return { error: desired.length ? 'Pustaka aturan alert tidak tersedia.' : '', skipped: [] };
    }
    var skipped = [];
    try {
      var keep = {};
      desired.forEach(function (v) {
        var unc = uncertifiedNamesFor(st, v);
        if (unc.length) {
          skipped.push({ widgetId: v.id, names: unc });
          try { AL.removeDashboardRule(dash.id, v.id); } catch (e) {}
          keep[String(v.id)] = true;
          return;
        }
        var metricId = v.values && v.values[0] ? v.values[0] : '';
        var metric = metricId ? SH.measureOf(metricId, st.measures, st.calcs) : null;
        var metricName = metric && metric.label ? metric.label : String(metricId || '');
        var widgetName = v.title || SH.autoTitle(v, st.measures, st.calcs, B);
        AL.saveDashboardRule({
          dashboardId: dash.id,
          dashboardName: dash.name || dash.id,
          dashboardOwner: dash.ownerEmail || '',
          dataset: dash.dataset || '',
          widgetId: v.id,
          widgetName: widgetName,
          metricId: metricId,
          metricName: metricName,
          op: (v.alert && v.alert.op) || '>',
          threshold: Number(v.alert.value),
          severity: (v.alert && v.alert.sev) || 'Warning',
          outlets: 'all'
        });
        keep[String(v.id)] = true;
      });
      var existing = typeof AL.dashboardRulesUnfiltered === 'function' ? AL.dashboardRulesUnfiltered(dashId) : [];
      existing.forEach(function (r) {
        if (!r || String(r.dashboardId) !== dashId) return;
        if (!keep[String(r.widgetId)]) AL.removeDashboardRule(dash.id, r.widgetId);
      });
      return { error: '', skipped: skipped };
    } catch (e) { return { error: (e && e.message) ? e.message : String(e), skipped: skipped }; }
  }
  function selVOf() { return (draft.visuals || []).find(function (v) { return v.id === sel; }) || null; }
  function typeDef(t) { return (B.BI_VISUALS || []).find(function (x) { return x.id === t; }); }
  function isDim(id) { return (B.BI_DIMS || []).some(function (d) { return d.id === id; }); }
  function setDraftX(fn, key) { draft = fn(draft); markDirty(key); }

  // ── urungkan dan ulangi ───────────────────────────────────────────────────
  var MAX_UNDO = 50;
  var past = [], future = [], nowText = snapText(), sameTask = false, lastKey = null, lastAt = 0;
  function snapText() { return JSON.stringify(B.dashSnapshot(Object.assign({}, draft, { range: range }))); }
  function resetUndo() { past = []; future = []; nowText = snapText(); updateUndoButtons(); }
  /** Satu aksi menjadi satu langkah: perubahan dalam satu kejadian, dan ketikan atau tarikan beruntun dengan key yang sama, digabung. */
  function recordStep(key) {
    var next = snapText();
    if (next === nowText) return;
    var merge = past.length && (sameTask || (key && key === lastKey && Date.now() - lastAt < 1500));
    if (!merge) past = past.concat([nowText]).slice(-MAX_UNDO);
    else if (past[past.length - 1] === next) past = past.slice(0, -1); // diketik lalu dihapus lagi: tidak ada yang berubah
    future = []; nowText = next; lastKey = key || null; lastAt = Date.now();
    sameTask = true;
    setTimeout(function () { sameTask = false; }, 0);
    updateUndoButtons();
  }
  function adopt(isi) {
    var before = draft.dataset;
    draft = B.applySnapshot(draft, isi);
    range = App.clone(draft.range);
    if (draft.dataset !== before) { site = 'all'; slicerVals = {}; cross = null; }
    // Nilai slicer yang slicernya ikut hilang tidak boleh diam-diam tetap menyaring.
    Object.keys(slicerVals).forEach(function (d) { if ((draft.slicers || []).indexOf(d) < 0) delete slicerVals[d]; });
    if (!selVOf()) sel = null;
  }
  function stepBack(isUndo) {
    SH.settleDates(el);
    var from = isUndo ? past : future, to = isUndo ? future : past;
    if (!from.length) return;
    var at = document.activeElement, keep = ['data-bi-undo', 'data-bi-redo', 'data-bi-name', 'data-bi-from', 'data-bi-to', 'data-bi-panel'].find(function (a) { return at && at.hasAttribute(a); });
    to.push(nowText); nowText = from.pop(); lastKey = null;
    adopt(JSON.parse(nowText));
    touchDraft();
    if (keep) pendingTriggerFocus = '[' + keep + (keep === 'data-bi-panel' ? '="' + at.getAttribute(keep) + '"' : '') + ']';
    render();
  }
  function undo() { stepBack(true); }
  function redo() { stepBack(false); }
  // aria-disabled, bukan disabled, supaya fokus keyboard tidak hilang saat langkahnya habis.
  function undoButton(attr, icon, label, keys, list) {
    return h`<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" ${attr} aria-disabled="${list.length ? 'false' : 'true'}" style="opacity:${list.length ? 1 : 0.5}" title="${label} (${keys})" aria-label="${label}">${App.icon(icon, 13)}</button>`;
  }
  function updateUndoButtons() {
    [['[data-bi-undo]', past], ['[data-bi-redo]', future]].forEach(function (x) {
      var b = el.querySelector(x[0]);
      if (b) { b.setAttribute('aria-disabled', x[1].length ? 'false' : 'true'); b.style.opacity = x[1].length ? 1 : 0.5; }
    });
  }
  function onUndoKey(e) {
    if (starting) return;
    var k = String(e.key).toLowerCase();
    if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y') || document.querySelector('dialog[open]')) return;
    // Kolom lain (misalnya pencarian field) memakai urungkan bawaan browser.
    if (e.target.matches && e.target.matches('input:not([data-bi-name],[data-bi-panel],[type=date],[type=checkbox]),textarea:not([data-bi-panel])')) return;
    e.preventDefault();
    if (k === 'y' || e.shiftKey) redo(); else undo();
  }

  // ── riwayat versi ─────────────────────────────────────────────────────────
  var versionDrawer = null, versionPreview = null;
  function versions() {
    return B.versionsOf(studio.get().dashboards.find(function (d) { return d.id === draft.id; }));
  }
  function openVersions() {
    var list = versions().slice().reverse(), st = studio.get();
    var saved = st.dashboards.find(function (d) { return d.id === draft.id; });
    var live = B.dashboardIsPublished(saved);
    versionDrawer = ui.drawer.open({
      title: 'Riwayat versi', sub: draft.name + ' · ' + B.MAX_VERSIONS + ' versi terbit terakhir disimpan', width: 460,
      onClose: function () { versionDrawer = null; restoreTriggerFocus('[data-bi-versions]'); },
      body: !list.length ? ui.emptyState({ icon: 'History', title: 'Belum ada versi terbit', hint: 'Versi dibuat setiap kali dashboard diterbitkan.' })
        : h`<div role="alert" data-bi-version-msg style="font-size:12.5px;color:var(--down);margin-bottom:10px"></div><div style="display:flex;flex-direction:column;gap:10px">${list.map(function (v, i) {
          return h`<div class="card px-[13px] py-[13px]" data-bi-version="${v.no}"><div style="display:flex;gap:8px;align-items:center;font-size:13px"><b>Versi ${v.no}</b>${!i && live ? SH.pill('Sedang terbit', 'ok') : ''}</div>
            <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">${v.at} · ${v.by} · ${v.isi.visuals.length} visual</div>
            ${v.note ? h`<div style="font-size:12.5px;margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere">${v.note}</div>` : ''}
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-version-view="${v.no}" aria-label="Pratinjau versi ${v.no}">${App.icon('Eye', 12)} Pratinjau</button><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-version-restore="${v.no}" aria-label="Pulihkan versi ${v.no} sebagai draf">${App.icon('History', 12)} Pulihkan sebagai draf</button></div></div>`;
        })}</div>`
    });
    versionDrawer.el.addEventListener('click', function (e) {
      var view = e.target.closest('[data-bi-version-view]'), restore = e.target.closest('[data-bi-version-restore]');
      var find = function (no) { return list.find(function (v) { return String(v.no) === no; }); };
      if (view) previewVersion(find(view.getAttribute('data-bi-version-view')));
      else if (restore) restoreVersion(find(restore.getAttribute('data-bi-version-restore')));
    });
  }
  function previewVersion(v) {
    var st = studio.get(), isi = v.isi, specs = [], mounts = [], drops = [], closed = false;
    var span = isi.range || B.DEFAULT_RANGE;
    var vctx = { measureDefs: st.measures, calcDefs: st.calcs, filters: {}, from: span.from, to: span.to, compare: B.dashCompare(isi) };
    var body = modelAccessOf(st, isi.dataset) !== 'ok'
      ? ui.inlineNotice({ tone: 'warn', body: 'Model data versi ini sudah tidak tersedia untuk akun Anda, jadi isinya tidak dapat ditampilkan.' })
      : h`<div class="bi-canvas-grid" style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10px">${isi.visuals.map(function (x) {
        var card = SH.visualCardHtml(B, x, vctx, { readOnly: true, iconFor: SH.iconFor, actions: '' });
        if (card.chartSpec) specs.push({ vid: x.id, spec: card.chartSpec });
        return card.html;
      })}</div>`;
    versionPreview = ui.modal.open({
      title: 'Pratinjau versi ' + v.no, sub: isi.name + ' · ' + v.at + ' · data terkini, ' + SH.rangeText(span), width: 1080, body: body,
      onClose: function () { closed = true; versionPreview = null; SH.releaseCards(mounts, drops); }
    });
    SH.mountCards(versionPreview.el, B, specs, mounts, function () { return closed; }, function (d) { drops.push(d); });
  }
  function restoreVersion(v) {
    // Toast tertutup oleh panel yang sedang terbuka, jadi alasannya ditulis di dalam panel.
    var say = function (text) { versionDrawer.el.querySelector('[data-bi-version-msg]').textContent = text; };
    if (modelAccessOf(studio.get(), v.isi.dataset) !== 'ok') { say('Versi ' + v.no + ' tidak bisa dipulihkan karena model datanya sudah tidak tersedia untuk akun Anda.'); return; }
    if (JSON.stringify(v.isi) === nowText) { say('Isi draf sudah sama dengan versi ' + v.no + '.'); return; }
    adopt(v.isi);
    markDirty();
    versionDrawer.close();
    render();
    ui.toast('success', 'Versi ' + v.no + ' dipulihkan sebagai draf. Versi terbit tidak berubah sampai Anda menerbitkan. Urungkan untuk membatalkan.');
  }
  function contentForSave(found, opts) {
    opts = opts || {};
    var isi = Object.assign({}, draft, { range: App.clone(range), updated: '25 Nov 2026' });
    delete isi.draft;
    delete isi.status;
    if (found) {
      if (opts.shareEdited || !Object.prototype.hasOwnProperty.call(found, 'share')) isi.share = { roles: shareRolesLocal.slice() };
      else isi.share = B.clonePlain(found.share);
      ['schedule', 'pinned', 'archived'].forEach(function (k) {
        if (Object.prototype.hasOwnProperty.call(found, k)) isi[k] = B.clonePlain(found[k]);
        else delete isi[k];
      });
    } else {
      isi.share = { roles: shareRolesLocal.slice() };
    }
    if (opts.publish && (opts.pinTouched || !found || !Object.prototype.hasOwnProperty.call(found, 'pinned'))) isi.pinned = !!opts.pin;
    return isi;
  }
  function validateReport(publish) {
    if (!draft.name.trim()) {
      var name = el.querySelector('[data-bi-name]');
      if (name) name.focus();
      ui.toast('error', 'Isi nama dashboard sebelum menyimpan.');
      return false;
    }
    if (publish) {
      var st = studio.get();
      var error = Report.publishError(B, draft, B.fieldsOf(dsOf(), st.measures, st.calcs));
      if (error) { ui.toast('error', error); return false; }
    }
    return true;
  }
  function persistDraft() {
    if (starting || !draft.name.trim()) return null;
    if (!canCreateDashboard()) return null;
    var st = studio.get();
    var found = (st.dashboards || []).find(function (d) { return d.id === draft.id; });
    var isi = contentForSave(found, { shareEdited: shareEdited });
    var foundPublished = B.dashboardIsPublished(found);
    var nextDash = B.saveDraft(found || draft, isi);
    var ok = false;
    suppress = true;
    try {
      ok = studio.update(function (s) {
        var exists = s.dashboards.some(function (d) { return d.id === nextDash.id; });
        return Object.assign({}, s, { dashboards: exists ? s.dashboards.map(function (d) { return d.id === nextDash.id ? nextDash : d; }) : s.dashboards.concat([nextDash]) });
      });
    } finally { suppress = false; }
    if (!ok) return null;
    draft = B.editable(nextDash);
    refreshShareRoles(draft.share && draft.share.roles);
    if (!foundPublished) shareEdited = false;
    return nextDash;
  }
  function syncUrl() {
    try {
      var want = '#/esthink-bi-builder?open=' + encodeURIComponent(draft.id);
      if (location.hash !== want) history.replaceState(null, '', want);
    } catch (e) {}
  }
  function setAutosaveStatus(msg) {
    autosaveMsg = msg || '';
    var s = el.querySelector('[data-bi-autosave-status]');
    if (s) { s.textContent = autosaveMsg; s.style.display = autosaveMsg ? '' : 'none'; }
  }
  function updateDirtyPill() {
    var pillEl = el.querySelector('[data-bi-dirty-pill]');
    if (dirty && !pillEl) {
      var host = el.querySelector('.page-hdr > div:last-child');
      if (host) {
        var span = document.createElement('span');
        span.className = 'badge badge-warn';
        span.setAttribute('data-bi-dirty-pill', '');
        span.textContent = 'Belum disimpan';
        var firstBtn = host.querySelector('button');
        if (firstBtn) host.insertBefore(span, firstBtn); else host.appendChild(span);
      } else render();
    } else if (!dirty && pillEl) {
      pillEl.remove();
    }
  }
  function updateDraftPill() {
    var st = studio.get();
    var curDash = (st.dashboards || []).find(function (d) { return d.id === draft.id; });
    var isPublished = B.dashboardIsPublished(curDash);
    var hasDraft = !!(curDash && curDash.draft);
    var pillEl = el.querySelector('[data-bi-draft-pill]');
    if (isPublished && hasDraft && !pillEl) {
      var host = el.querySelector('.page-hdr > div:last-child');
      if (host) {
        var span = document.createElement('span');
        span.className = 'badge badge-info';
        span.setAttribute('data-bi-draft-pill', '');
        span.textContent = 'Draf belum diterbitkan';
        var firstBtn = host.querySelector('button');
        if (firstBtn) host.insertBefore(span, firstBtn); else host.appendChild(span);
      }
    } else if ((!isPublished || !hasDraft) && pillEl) {
      pillEl.remove();
    }
  }
  function scheduleAutosave() {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(function () {
      autosaveTimer = null;
      if (!disposed && dirty) autosave();
    }, 500);
  }
  function markDirty(key) {
    recordStep(key);
    touchDraft();
  }
  function touchDraft() {
    dirty = true;
    setAutosaveStatus('');
    scheduleAutosave();
    updateDirtyPill();
  }
  function autosave() {
    if (disposed || !dirty) return true;
    if (!canCreateDashboard()) {
      setAutosaveStatus('Tidak ada akses untuk menyimpan dashboard.');
      ui.toast('error', 'Peran akun aktif tidak dapat membuat atau menyimpan dashboard.');
      return false;
    }
    if (!draft.name.trim()) { setAutosaveStatus('Draf belum disimpan. Isi nama dashboard.'); return false; }
    var nextDash = persistDraft();
    if (!nextDash) {
      setAutosaveStatus('Gagal menyimpan draf — periksa ruang penyimpanan lalu coba lagi.');
      updateDirtyPill();
      return false;
    }
    dirty = false;
    updateDirtyPill();
    updateDraftPill();
    setAutosaveStatus('Draf tersimpan otomatis');
    syncUrl();
    return true;
  }
  function flushAutosave() {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = null;
    if (!dirty) return false;
    if (!canCreateDashboard()) return false;
    try {
      var nextDash = persistDraft();
      if (nextDash) { dirty = false; syncUrl(); return true; }
    } catch (e) {}
    return false;
  }
  function patchVisual(id, p, key) {
    setDraftX(function (d) {
      return Object.assign({}, d, { visuals: d.visuals.map(function (v) {
        if (v.id !== id) return v;
        var patch = typeof p === 'function' ? p(v) : p;
        return Object.assign({}, v, patch);
      }) });
    }, key);
  }
  /** Rincian satu visual: nilai yang sudah dipilih, visual sesudah dirinci, dan tingkat berikutnya. */
  function drillOf(v) {
    var st = studio.get(), path = drillPath[v.id] || [];
    var now = SH.drilled(B, v, path);
    return { path: path, visual: now.visual, dim: now.dim, next: SH.isFlatType(v.type) ? null : SH.drillTargetOf(B, now.dim, v, st.measures, st.calcs) };
  }
  /** Klik satu nilai: turun satu tingkat bila mode drill aktif, selain itu menyaring semua visual. */
  function pickValue(v, dim, value) {
    var d = drillOf(v);
    if (drillOnMap[v.id] && d.next && dim === d.dim) drillPath[v.id] = d.path.concat([{ dim: dim, value: value, to: d.next }]);
    else cross = cross && String(cross.value) === String(value) && cross.dim === dim ? null : { dim: dim, value: value };
    render();
  }
  function changeDataset(id) {
    var st = studio.get();
    var next = st.datasets.find(function (d) { return d.id === id; });
    if (!next) return;
    range = App.clone(next.range || B.DEFAULT_RANGE); site = 'all'; slicerVals = {}; cross = null;
    setDraftX(function (d) { return Object.assign({}, d, { dataset: next.id, domain: next.domain || d.domain, slicers: [next.siteDim, 'tanggal'], range: next.range }); });
  }
  function addField(vid, field, roleHint) {
    var v = (draft.visuals || []).find(function (x) { return x.id === vid; });
    if (!v) return;
    var role = roleHint || (isDim(field) ? 'dim' : 'measure');
    var td = typeDef(v.type);
    if (v.type === 'text') { ui.toast('info', 'Visual teks tidak memakai field. Pilih atau buat visual lain.'); return; }
    if (role === 'measure') {
      if (v.values.indexOf(field) >= 0) { ui.toast('info', 'Metrik ini sudah ada di Nilai.'); return; }
      patchVisual(vid, { values: v.values.concat([field]).slice(-Math.max(1, td.wells.values)) });
    } else {
      if (!td.wells.axis && !td.wells.legend) { ui.toast('info', 'Visual ini tidak memakai dimensi. Pilih grafik batang untuk mengelompokkan nilai.'); return; }
      if (v.axis.includes(field) || v.legend.includes(field)) { ui.toast('info', 'Dimensi ini sudah dipakai di visual.'); return; }
      if (td.wells.axis && v.axis.length < td.wells.axis && v.axis.indexOf(field) < 0) patchVisual(vid, { axis: v.axis.concat([field]) });
      else if (td.wells.legend && !v.legend.length && v.axis.indexOf(field) < 0) patchVisual(vid, { legend: [field] });
      else if (td.wells.axis) patchVisual(vid, { axis: v.axis.slice(0, td.wells.axis - 1).concat([field]) });
    }
  }
  function dropToWell(vid, well, field) {
    var v = (draft.visuals || []).find(function (x) { return x.id === vid; });
    if (!v) return;
    var max = typeDef(v.type).wells[well];
    if (!max) return;
    if ((well === 'values') === isDim(field)) { ui.toast('info', well === 'values' ? 'Nilai hanya menerima metrik' : 'Sumbu dan Legenda hanya menerima dimensi'); return; }
    patchVisual(vid, function (x) { var o = {}; o[well] = x[well].filter(function (f) { return f !== field; }).concat([field]).slice(-max); return o; });
  }
  function isFull() {
    var alasan = B.widgetLimit(draft);
    if (alasan) ui.toast('error', alasan);
    return !!alasan;
  }
  function addVisual(type, field) {
    if (isFull()) return;
    var v = newVisual(type);
    if (field) {
      if (isDim(field)) v.axis = [field];
      else { v.values = [field]; if (type !== 'kpi') { v.type = 'kpi'; v.w = 3; v.h = 1; } }
    }
    setDraftX(function (d) { return Object.assign({}, d, { visuals: d.visuals.concat([v]) }); });
    sel = v.id;
  }
  function changeType(t) {
    patchVisual(sel, function (v) {
      var w = typeDef(t).wells;
      return { type: t, axis: v.axis.slice(0, w.axis), legend: v.legend.slice(0, w.legend), values: w.values ? v.values.slice(0, w.values) : [],
        w: t === 'kpi' ? 3 : SMALL.indexOf(v.type) >= 0 ? 6 : v.w, h: SMALL.indexOf(t) >= 0 ? 1 : SMALL.indexOf(v.type) >= 0 ? 2 : v.h };
    });
  }
  function moveVisual(dragId, targetId) {
    if (dragId === targetId) return;
    setDraftX(function (d) {
      var moving = d.visuals.find(function (v) { return v.id === dragId; });
      if (!moving) return d;
      var rest = d.visuals.filter(function (v) { return v.id !== dragId; });
      var at = targetId ? rest.findIndex(function (v) { return v.id === targetId; }) : -1;
      return Object.assign({}, d, { visuals: at < 0 ? rest.concat([moving]) : rest.slice(0, at).concat([moving]).concat(rest.slice(at)) });
    });
  }
  function save(publish, pin, pinTouched, note) {
    if (!validateReport(publish)) return false;
    if (!canCreateDashboard()) {
      ui.toast('error', 'Peran akun aktif tidak dapat membuat atau menerbitkan dashboard.');
      return false;
    }
    if (autosaveTimer) { clearTimeout(autosaveTimer); autosaveTimer = null; }
    var st = studio.get();
    var found = (st.dashboards || []).find(function (d) { return d.id === draft.id; });
    var foundPublished = B.dashboardIsPublished(found);
    var isi = contentForSave(found, { publish: !!publish, pin: pin, pinTouched: !!pinTouched, shareEdited: shareEdited });
    var nextDash = publish ? B.publishDraft(found || draft, isi, { at: SH.nowText(), by: SH.currentAuthName(), note: note }) : B.saveDraft(found || draft, isi);
    var ok = false;
    suppress = true;
    try {
      ok = studio.update(function (s) {
        var exists = s.dashboards.some(function (d) { return d.id === nextDash.id; });
        return Object.assign({}, s, { dashboards: exists ? s.dashboards.map(function (d) { return d.id === nextDash.id ? nextDash : d; }) : s.dashboards.concat([nextDash]) });
      });
    } finally { suppress = false; }
    if (!ok) {
      setAutosaveStatus((publish ? 'Terbitan gagal disimpan' : 'Draf gagal disimpan') + ' — periksa ruang penyimpanan lalu coba lagi.');
      updateDirtyPill();
      return false;
    }
    var skipMsg = '';
    if (publish) {
      var syncRes = syncDashboardAlertRules(nextDash, st);
      if (syncRes.error) {
        draft = B.editable(nextDash);
        refreshShareRoles(draft.share && draft.share.roles);
        shareEdited = false;
        dirty = false; pub = null;
        setAutosaveStatus('Dashboard terbit, tetapi aturan alert gagal disimpan.');
        updateDirtyPill();
        updateDraftPill();
        ui.toast('error', 'Dashboard terbit, tetapi aturan alert gagal disimpan: ' + syncRes.error);
        render();
        return false;
      }
      if (syncRes.skipped && syncRes.skipped.length) {
        var skippedNames = [];
        syncRes.skipped.forEach(function (x) {
          (x.names || []).forEach(function (n) { if (skippedNames.indexOf(n) < 0) skippedNames.push(n); });
        });
        skipMsg = 'Alert tidak aktif: metrik belum Certified — ' + skippedNames.join(', ') + '.';
      }
    }
    draft = B.editable(nextDash);
    refreshShareRoles(draft.share && draft.share.roles);
    if (publish || !foundPublished) shareEdited = false;
    dirty = false; pub = null;
    setAutosaveStatus('');
    if (!publish) {
      if (starting) {
        starting = false;
        resetUndo();
        setAutosaveStatus('Draf dibuat · perubahan berikutnya disimpan otomatis');
        window.scrollTo(0, 0);
      }
      updateDirtyPill();
      updateDraftPill();
      syncUrl();
      App.success('studio-dashboard-draft-saved');
      var wasPublished = B.dashboardIsPublished(found);
      ui.toast('success', wasPublished ? 'Draf tersimpan · versi terbit tetap tampil' : 'Draf tersimpan');
      render();
      return true;
    }
    var isPinned = nextDash.pinned === true;
    ui.toast('success', isPinned ? '"' + nextDash.name + '" terbit · tampil di menu Intelligence › ' + B.dashDomain(nextDash) : '"' + nextDash.name + '" terbit · bisa dibuka di Analytics Studio › Dashboard');
    if (skipMsg) ui.toast('info', skipMsg);
    ctx.navigate(isPinned ? 'esthink-pinned' : 'esthink-bi-dash', { open: nextDash.id });
    return true;
  }

  function wellHtml(st, v, w, nameOf) {
    var td = typeDef(v.type);
    var max = td.wells[w];
    if (!max) return '';
    var label = v.type === 'scatter' && w === 'values' ? 'Nilai (X lalu Y)' : v.type === 'funnel' && w === 'values' ? 'Nilai (beberapa metrik = tahap, bila tanpa Sumbu)' : WELL_LABEL[w];
    var items = (v[w] || []).map(function (fid) {
      return h`<div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;background:var(--bg-overlay);border-radius:4px;padding:4px 6px"><span>${nameOf(fid)}</span><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:2px" aria-label="Lepas ${nameOf(fid)}" data-bi-well-remove="${w}" data-bi-well-field="${fid}">${App.icon('X', 11)}</button></div>`;
    });
    return h`<div style="margin-bottom:10px"><div style="font-size:10.5px;color:var(--text-300);font-weight:700;margin-bottom:4px">${label} <span style="font-weight:400">· maks ${max}</span></div><div data-bi-well="${w}" style="min-height:34px;border:1px dashed var(--border-base);border-radius:6px;padding:4px;display:flex;flex-direction:column;gap:3px">${items.length ? items : h`<div style="font-size:11px;color:var(--text-300);padding:5px 4px">Seret field ke sini</div>`}</div></div>`;
  }

  /** Pilihan jenis visual bernama. Dengan `current` mengganti jenis visual terpilih, tanpa itu menambah visual baru. */
  function typeGridHtml(current) {
    return h`<div class="bi-type-grid">${(B.BI_VISUALS || []).map(function (t) {
      var on = t.id === current, name = current ? t.label : 'Tambah ' + t.label;
      return h`<button type="button" title="${name}" aria-label="${name}" class="btn-sm-ghost" data-variant="ghost" data-size="sm" ${current ? h`data-bi-type="${t.id}" aria-pressed="${on ? 'true' : 'false'}"` : h`data-bi-add-type="${t.id}"`} style="${on ? 'background:rgba(99,102,241,.14);color:#4F46E5' : ''}">${App.icon(SH.iconFor(t.id), 16)}<span>${t.label.split(' (')[0]}</span></button>`;
    })}</div>`;
  }

  function visualPanelHtml(st, v, F) {
    var nameOf = function (id) { var d = (B.BI_DIMS || []).find(function (x) { return x.id === id; }); return d ? d.label : SH.measureOf(id, st.measures, st.calcs).label; };
    var isText = v.type === 'text';
    var wells = ['axis', 'legend', 'values'].map(function (w) { return wellHtml(st, v, w, nameOf); });
    var fdim = panelFdim[v.id] || Object.keys(v.filters || {})[0] || '';
    var cur = v.filters && v.filters[fdim] ? v.filters[fdim] : [];
    var vals = fdim ? B.distinctValues(fdim) : [];
    var filterHtml = '';
    if (!isText) {
      var fOpts = [h`<option value="">Pilih dimensi…</option>`].concat((F.dims || B.BI_DIMS).filter(function (d) { return d.id !== 'tanggal'; }).map(function (d) { return h`<option value="${d.id}"${fdim === d.id ? h` selected` : ''}>${d.label}</option>`; }));
      var checks = vals.map(function (x) {
        return h`<label style="display:flex;gap:6px;align-items:center;padding:2px 4px"><input type="checkbox" data-bi-filter-val="${x}"${cur.indexOf(x) >= 0 ? h` checked` : ''} class="input" style="width:16px;flex:none"> ${B.dimLabel(fdim, x)}</label>`;
      });
      var activeLines = Object.keys(v.filters || {}).filter(function (k) { return v.filters[k] && v.filters[k].length; }).map(function (k) {
        return h`<div style="font-size:11px;color:var(--text-300);margin-top:4px">${SH.dimName(B, k)}: ${v.filters[k].map(function (x) { return B.dimLabel(k, x); }).join(', ')}</div>`;
      });
      filterHtml = h`<div style="font-weight:700;margin:14px 0 6px">Filter visual ini</div><select aria-label="Dimensi filter" data-bi-filter-dim class="select" style="padding:5px 8px;margin-bottom:6px">${fOpts}</select>${fdim ? h`<div style="max-height:130px;overflow:auto;border:1px solid var(--border-dim);border-radius:6px;padding:4px">${checks}</div>` : ''}${activeLines}`;
    }
    var wOpts = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (n) { return h`<option value="${n}"${v.w === n ? h` selected` : ''}>${n === 12 ? 'Penuh' : n + ' dari 12'}</option>`; });
    var hOpts = [[1, 'Pendek'], [2, 'Sedang'], [3, 'Tinggi'], [4, 'Sangat tinggi']].map(function (pair) { return h`<option value="${pair[0]}"${v.h === pair[0] ? h` selected` : ''}>${pair[1]}</option>`; });
    var sortHtml = (!isText && v.type !== 'gauge')
      ? h`<div class="et-stack" style="display:grid;grid-template-columns:1fr 1fr;gap:0 8px">${ui.field({ label: 'Urutan', span: 1, id: 'bi-panel-sort', control: h`<select id="bi-panel-sort" aria-label="Urutan visual" data-bi-panel="sort" class="select">${[['none', 'Bawaan'], ['desc', 'Terbesar dulu'], ['asc', 'Terkecil dulu']].map(function (pair) { return h`<option value="${pair[0]}"${v.sort === pair[0] ? h` selected` : ''}>${pair[1]}</option>`; })}</select>` })}${ui.field({ label: 'Top N', span: 1, id: 'bi-panel-topn', control: h`<select id="bi-panel-topn" aria-label="Top N visual" data-bi-panel="topN" class="select">${[0, 3, 5, 10].map(function (n) { return h`<option value="${n}"${String(v.topN || 0) === String(n) ? h` selected` : ''}>${n ? 'Top ' + n : 'Semua'}</option>`; })}</select>` })}</div>`
      : '';
    var gaugeHtml = v.type === 'gauge'
      ? ui.field({ label: 'Batas maksimum gauge', span: 2, id: 'bi-panel-gauge-max', hint: 'Kosong = 100 untuk persen, atau otomatis dari nilainya.', control: h`<input id="bi-panel-gauge-max" aria-label="Batas maksimum gauge visual" type="number" data-bi-panel="gaugeMax" value="${v.gaugeMax == null ? '' : v.gaugeMax}" class="input">` })
      : '';
    var alertHtml = '';
    if (!isText) {
      var m0 = v.values && v.values[0] ? SH.measureOf(v.values[0], st.measures, st.calcs) : null;
      alertHtml = h`<div style="font-weight:700;margin:6px 0 6px">Alert</div>${v.alert && m0 ? h`<div style="font-size:11.5px">Aktif: ${m0.label} ${v.alert.op} ${v.alert.value} · ${v.alert.sev}</div>` : h`<div style="font-size:11.5px;color:var(--text-300)">Belum ada alert untuk visual ini.</div>`}<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-alert-open style="margin-top:6px" ${!v.values.length ? h`disabled` : ''}>${App.icon('BellPlus', 12)} ${v.alert ? 'Ubah alert' : 'Buat alert'}</button>`;
    }
    return h`<div style="font-size:12px">
      <div style="display:flex;align-items:center;margin-bottom:6px"><span style="font-weight:700;flex:1">Jenis visual</span><button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="padding:2px 6px;font-size:11px" data-bi-panel-done title="Lepas pilihan untuk menambah visual baru">Selesai</button></div>
      <div style="margin-bottom:12px">${typeGridHtml(v.type)}</div>
      ${isText ? ui.field({ label: 'Isi catatan', id: 'bi-panel-text', control: h`<textarea id="bi-panel-text" aria-label="Isi catatan teks visual" data-bi-panel="text" placeholder="Konteks, definisi, atau cara membaca dashboard ini." class="textarea" style="min-height:120px;line-height:1.5">${v.text || ''}</textarea>` }) : ''}
      ${wells}${filterHtml}
      <div style="font-weight:700;margin:14px 0 6px">Format</div>
      ${ui.field({ label: 'Judul', id: 'bi-panel-title', control: h`<input id="bi-panel-title" aria-label="Judul visual" data-bi-panel="title" value="${v.title || ''}" placeholder="${SH.autoTitle(v, st.measures, st.calcs, B)}" class="input">` })}
      <div class="et-stack" style="display:grid;grid-template-columns:1fr 1fr;gap:0 8px">
        ${ui.field({ label: 'Lebar', span: 1, id: 'bi-panel-w', control: h`<select id="bi-panel-w" aria-label="Lebar visual" data-bi-panel="w" class="select">${wOpts}</select>` })}
        ${ui.field({ label: 'Tinggi', span: 1, id: 'bi-panel-h', control: h`<select id="bi-panel-h" aria-label="Tinggi visual" data-bi-panel="h" class="select">${hOpts}</select>` })}
      </div>
      ${sortHtml}${gaugeHtml}
      ${!isText && v.type !== 'gauge' ? h`<label style="display:flex;gap:6px;align-items:center;margin-bottom:12px"><input type="checkbox" data-bi-panel="labels"${v.labels ? h` checked` : ''} class="input" style="width:16px;flex:none" aria-label="Tampilkan label data pada visual"> Tampilkan label data</label>` : ''}
      ${alertHtml}
    </div>`;
  }
  var panelFdim = {};

  function fieldChipHtml(f, kind, active) {
    var I = SH.KIND_ICON[kind] || 'Type';
    var color = kind === 'calc' ? '#8B5CF6' : kind === 'number' ? '#0EA5E9' : kind === 'date' ? '#F59E0B' : '#10B981';
    var role = kind === 'number' || kind === 'calc' ? 'measure' : 'dim';
    var titleText = f.label + (f.desc ? ' · ' + f.desc : '') + ' — seret ke visual, atau ketuk untuk menambah ke visual terpilih';
    return h`<div draggable="true" role="button" tabindex="0" data-bi-field="${f.id}" data-bi-field-role="${role}" data-bi-field-kind="${kind}" title="${titleText}" style="display:flex;align-items:center;gap:6px;padding:5px 8px;border-radius:6px;cursor:grab;font-size:12px;background:${active ? 'rgba(99,102,241,.12)' : 'transparent'};border:1px solid transparent;color:var(--text-100)"><span style="color:${color};flex-shrink:0;display:inline-flex">${App.icon(I, 12)}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${f.label}</span></div>`;
  }
  function groupHtml(title, list, selV) {
    if (!list.length) return '';
    var chips = list.map(function (f) {
      var active = selV && (selV.axis.concat(selV.legend, selV.values)).indexOf(f.id) >= 0;
      return fieldChipHtml(f, f.kind, active);
    });
    return h`<div style="margin-bottom:10px"><div style="font-size:10px;letter-spacing:.05em;color:var(--text-300);font-weight:700;margin:6px 4px">${title} · ${list.length}</div>${chips}</div>`;
  }

  function reportIdentity() {
    return h`<div class="bi-report-fields">
      ${ui.field({ span: 1, label: 'Nama dashboard', required: true, id: 'bi-name', control: h`<input id="bi-name" required data-bi-name class="input" value="${draft.name}" aria-describedby="bi-name-error"><span id="bi-name-error" role="alert" style="color:var(--down)">${draft.name.trim() ? '' : 'Isi nama dashboard sebelum menyimpan.'}</span>` })}
      ${ui.field({ span: 1, label: 'Deskripsi (opsional)', id: 'bi-desc', control: h`<textarea id="bi-desc" data-bi-desc class="textarea" rows="2" placeholder="Tambahkan deskripsi (opsional)">${draft.desc || ''}</textarea>` })}
    </div>`;
  }

  function setupPage(st, ds) {
    var first = Report.firstVisual(B, st, ds, choice);
    var dim = first.dim, metric = first.metric;
    if (!choice.editedName) draft.name = first.name;
    if (!choice.editedDesc) draft.desc = first.desc;
    var visual = draft.visuals[0] || newVisual();
    visual.type = dim ? 'bar' : 'kpi';
    visual.h = gapTypeDims(visual.type).h;
    visual.axis = dim ? [dim.id] : [];
    visual.values = metric ? [metric.id] : [];
    visual.w = 12;
    draft.visuals = metric ? [visual] : [];
    sel = metric ? visual.id : null;
    var sources = st.sources.filter(s => (s.tables || []).includes(first.table));
    function select(key, label, items, value, hint) {
      var id = 'bi-first-' + key;
      return ui.field({ span: 1, label: label, id: id, hint: hint, control: h`<select class="select" id="${id}" data-bi-first="${key}"${items.length ? '' : h` disabled`}>
        ${items.length ? items.map(item => h`<option value="${item.id}"${item.id === value ? h` selected` : ''}>${item.label}</option>`) : h`<option>Tidak tersedia</option>`}
      </select>` });
    }
    var fresh = ds.origin === 'question' && B.freshness(ds, st);
    var error = fresh && fresh.kind === 'failed' ? fresh.text : '';
    var result;
    if (!error && metric) {
      try {
        result = SH.visualData(B, visual, { measureDefs: st.measures, calcDefs: st.calcs, filters: {}, from: range.from, to: range.to });
        if (result.denied) error = 'Akses data terbatas. Pilih model lain atau periksa izin akun.';
      } catch (e) { error = 'Perhitungan gagal. Periksa model dan metrik yang dipilih.'; }
    }
    var rows = result && result.rows || [];
    var preview = error ? SH.failedCard(visual, error) :
      !metric ? ui.emptyState({ icon: 'Database', title: 'Belum ada metrik', hint: 'Pilih model lain atau tambahkan metrik ke model ini di Model Data.' }) :
      !rows.length ? ui.emptyState({ icon: 'Calendar', title: 'Tidak ada data pada periode model', hint: 'Coba tabel lain atau ubah periode di editor setelah membuat draf.' }) :
      h`<table style="width:100%;font-size:13px;text-align:left"><thead><tr><th>${dim ? dim.label : 'Ringkasan'}</th><th style="text-align:right">${metric.label}</th></tr></thead>
        <tbody>${rows.slice(0, 5).map(row => h`<tr><td>${dim ? B.dimLabel(dim.id, row[dim.id]) : 'Total'}</td><td style="text-align:right;font-variant-numeric:tabular-nums">${B.fmtValue(row[metric.id], metric.fmt)}</td></tr>`)}</tbody></table>
        <small>Menampilkan ${Math.min(5, rows.length)} dari ${rows.length} baris · ${dim ? 'Grafik batang' : 'Kartu KPI'} di editor</small>`;
    return ui.esthinkPage({
      title: 'Report Builder', domain: 'Analytics Studio · Langkah 4',
      subtitle: 'Buat dashboard baru dari model data. Contoh bisa diubah dan belum disimpan.',
      actions: h`<button type="button" class="btn-sm-outline" data-bi-reset>${App.icon('RefreshCw', 13)} Reset contoh</button>`,
      body: h`${SH.stepBar(4)}<div class="bi-report-start">
        <div class="card px-[14px] py-[12px]">
          <h3>1. Identitas dashboard</h3>${reportIdentity()}
          <h3>2. Data untuk visual pertama</h3>
          <div class="bi-report-fields">
            ${ui.field({ span: 1, label: 'Sumber data (model)', id: 'bi-first-model', hint: 'Saat model berubah, tabel, dimensi, dan metrik dipilih ulang.', control: h`<select id="bi-first-model" data-bi-first="model" data-bi-dataset class="select">${SH.datasetOptions(st.datasets.filter(d => modelAccessOf(st, d.id) === 'ok'), ds.id)}</select>` })}
            ${select('table', 'Tabel', first.tables.map(id => ({ id, label: B.BI_TABLES[id].label })), first.table, sources.length ? 'Asal tabel · ' + sources.map(s => s.name).join(', ') : 'Tabel dengan metrik di model ini.')}
            ${select('dim', 'Dimensi', first.dims, dim && dim.id, dim ? 'Kelompok data pada sumbu grafik.' : 'Tanpa dimensi, nilai ditampilkan sebagai total.')}
            ${select('metric', 'Metrik', first.metrics, metric && metric.id, 'Angka yang dihitung untuk setiap kelompok.')}
          </div>
        </div>
        <section class="card px-[14px] py-[12px]" aria-live="polite" data-bi-preview>
          <h3>3. Pratinjau data contoh</h3>
          <small>${B.coverageLabel(result?.coverage)}</small>
          ${preview}
          <p>Draf akan disimpan di browser ini. Di editor, atur visual dan filter lalu pilih <b>Terbitkan</b> untuk menampilkannya di halaman Dashboard.</p>
          <button class="btn-sm" type="button" data-bi-create${error || !metric ? h` disabled` : ''}>${App.icon('Save', 14)} Buat draf & buka editor</button>
          <span role="alert" data-bi-autosave-status></span>
        </section>
      </div>`
    });
  }

  function render() {
    if (disposed) return;
    if (rendering) { renderQueued = true; return; }
    rendering = true;
    SH.releaseCards(pendingMounts, destroys); pendingMounts = [];
    destroys = [];
    if (typeof SH.guardPage === 'function') {
      if (!SH.guardPage(el, 'dashboard.create', B)) { rendering = false; return; }
    } else if (!canCreateDashboard()) {
      rendering = false;
      el.innerHTML = String(ui.esthinkPage({ title: 'Tidak ada akses', domain: 'Analytics Studio', body: ui.emptyState({ icon: 'ShieldOff', title: 'Tidak ada akses', hint: 'Peran akun aktif tidak memiliki akses ke halaman ini.' }) }));
      return;
    }
    if (blockedDash) {
      el.innerHTML = String(ui.esthinkPage({
        title: 'Report Builder', domain: 'Analytics Studio · Langkah 4',
        body: h`<div>${SH.stepBar(4)}${ui.emptyState({ icon: 'ShieldOff', title: 'Dashboard tidak dapat diubah', hint: 'Dashboard "' + blockedDash.name + '" milik ' + (blockedDash.owner || 'akun lain') + ' atau merupakan template, jadi tidak dapat diubah di sini. Kembali ke daftar dashboard lalu pilih Salin & ubah untuk membuat salinan Anda sendiri.', action: h`<button type="button" class="btn-sm" data-bi-back-dash>Semua dashboard</button>` })}</div>`
      }));
      rendering = false;
      return;
    }
    var st = studio.get();
    var ds = dsOf();
    if (!ds || modelAccessOf(st, draft.dataset) !== 'ok') {
      rendering = false;
      var access = modelAccessOf(st, draft.dataset);
      var revoked = access === 'revoked';
      el.innerHTML = String(ui.esthinkPage({
        title: 'Report Builder', domain: 'Analytics Studio · Langkah 4',
        subtitle: revoked ? 'Model data dashboard ini tidak dapat diakses akun aktif' : 'Model data belum tersedia',
        body: h`<div data-bi-model-blocked="${access}">${SH.stepBar(4)}${ui.emptyState({
          icon: revoked ? 'ShieldOff' : 'Layers',
          title: revoked ? 'Akses ke model dicabut' : 'Belum ada model data',
          hint: revoked
            ? 'Model data yang dipakai dashboard ini sudah dicabut aksesnya untuk akun Anda. Minta pemilik model membagikan dashboard asalnya lagi ke peran Anda; dashboard ini tidak dialihkan ke model lain.'
            : 'Hubungkan sumber data di Langkah 1, buat Question di Langkah 2, lalu simpan sebagai Model di Langkah 3.'
        })}</div>`
      }));
      return;
    }
    if (starting) {
      el.innerHTML = String(reportStyle) + String(setupPage(st, ds));
      rendering = false;
      return;
    }
    var isQuestionModel = ds.origin === 'question';
    var fresh = isQuestionModel && typeof B.freshness === 'function' ? B.freshness(ds, st) : null;
    var freshFailed = !!(fresh && fresh.kind === 'failed');
    var freshFailText = freshFailed ? ((fresh && fresh.text) || 'Query gagal.') : '';
    var F = B.fieldsOf(ds, st.measures, st.calcs);
    var filters = {};
    Object.keys(slicerVals).forEach(function (k) { if (slicerVals[k] && slicerVals[k].length) filters[k] = slicerVals[k]; });
    if (site !== 'all') filters[ds.siteDim] = [site];
    if (cross) filters[cross.dim] = [cross.value];
    var compare = B.dashCompare(draft);
    var vctx = { measureDefs: st.measures, calcDefs: st.calcs, filters: filters, from: range.from, to: range.to, compare: compare };
    var selV = selVOf();
    var allFields = F.dims.map(function (d) { return Object.assign({}, d, { kind: d.kind }); })
      .concat(F.measures.map(function (m) { return Object.assign({}, m, { kind: 'number' }); }))
      .concat(F.calcs.map(function (c) { return Object.assign({}, c, { kind: 'calc' }); }));
    var shown = allFields.filter(function (f) { return f.label.toLowerCase().indexOf(q.toLowerCase()) >= 0; });
    var dsOpts = SH.datasetOptions(st.datasets.filter(d => modelAccessOf(st, d.id) === 'ok'), ds.id);
    var leftPanel = h`<aside class="card px-[10px] py-[10px]" style="position:sticky;top:8px;max-height:calc(100vh - 120px);overflow:auto">
      <div style="font-weight:700;font-size:12.5px;margin-bottom:4px">Data</div>
      <select aria-label="Model data" data-bi-dataset value="${ds.id}" ${draft.visuals.length ? h`disabled` : ''} title="${draft.visuals.length ? 'Kosongkan kanvas dulu untuk mengganti model data' : 'Model data yang dipakai dashboard ini'}" class="select" style="padding:5px 8px;margin-bottom:4px">${dsOpts}</select>
      <div style="font-size:10.5px;color:var(--text-300);margin-bottom:8px">v${ds.version} · ${ds.tables.length} tabel${draft.visuals.length ? ' · model terkunci selama kanvas terisi' : ''}</div>
      <div style="display:flex;align-items:center;gap:6px;background:var(--bg-overlay);border-radius:6px;padding:0 8px;margin-bottom:6px">${App.icon('Search', 12)}<input aria-label="Cari field" data-bi-q value="${q}" placeholder="Cari field…" style="border:none;background:transparent;padding:6px 0;font-size:12px;width:100%;box-shadow:none" class="input"></div>
      <p style="font-size:12px">Ketuk field untuk menambahkannya ke visual terpilih.</p>
      ${!shown.length ? h`<p role="status">Field tidak ditemukan. Hapus pencarian atau coba nama lain.</p>` : ''}
      ${groupHtml('DIMENSI', shown.filter(function (f) { return f.kind === 'text' || f.kind === 'date'; }), selV)}
      ${groupHtml('METRIK', shown.filter(function (f) { return f.kind === 'number'; }), selV)}
      ${groupHtml('METRIK TURUNAN', shown.filter(function (f) { return f.kind === 'calc'; }), selV)}
      <button type="button" class="btn-sm-ghost" data-variant="ghost" data-size="sm" style="width:100%;justify-content:center" data-bi-new-calc>${App.icon('Sigma', 12)} Metrik turunan baru</button>
    </aside>`;

    var cardSpecs = [];
    var widgetMetas = [];
    var cards = draft.visuals.map(function (v) {
      if (freshFailed) {
        return SH.failedCard(v, freshFailText, h` data-bi-card="${v.id}"`);
      }
      var drill = drillOf(v);
      var pick = function (dim, value) { pickValue(v, dim, value); };
      var insightText = '';
      if (ins[v.id]) {
        var rd = SH.visualData(B, drill.visual, vctx).rows;
        insightText = B.insightFor(drill.visual, rd, st.measures, st.calcs) || 'Belum cukup data untuk insight.';
      }
      var built = SH.visualCardHtml(B, v, vctx, {
        selected: v.id === sel,
        readOnly: false,
        cross: cross,
        iconFor: SH.iconFor,
        effectiveVisual: drill.visual,
        path: drill.path, curDim: drill.dim, next: drill.next,
        drillOn: !!drillOnMap[v.id],
        ins: !!ins[v.id], insightText: insightText,
        onAlert: true, onResizeStart: true,
        onPick: pick
      });
      if (built.chartSpec) cardSpecs.push({ vid: v.id, spec: built.chartSpec, onPick: pick });
      var meta = widgetMetaHtml(v, built.data);
      // App.h returns Trusted, not a string: never call string methods on built.html.
      // built.html is already a Trusted h template from visualCardHtml; interpolate it as-is.
      // Metadata is inserted into the card root via DOM after render (see below), so the
      // grid span, drag handle and resize handle on the card root stay intact.
      if (built.html) { widgetMetas.push({ vid: v.id, meta: meta }); return built.html; }
      return meta;
    });
    var addCard = h`<button type="button" data-bi-add-visual class="card px-[14px] py-[12px] bi-add-card" style="grid-column:span 3;min-height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center;font-size:12px;cursor:pointer;color:var(--text-300);border:1px dashed var(--border-base)">${App.icon('Plus', 18)}<span>Visual baru</span><span style="font-size:10.5px">atau seret field ke area kosong</span></button>`;
    var head = h`<div class="card px-[10px] py-[10px] bi-builder-head" style="margin-bottom:12px;display:flex;flex-direction:column;gap:8px">
      ${reportIdentity()}
      ${SH.slicersHtml(B, draft, { range: range, site: site, slicerVals: slicerVals, compare: compare }, {}, { time: B.reportTime(draft, st), siteDim: ds.siteDim, dims: F.dims })}
    </div>`;
    var canvas = h`<main style="min-width:0">
      ${cross ? SH.crossTag(B, cross, 'Difilter dari visual: ') : ''}
      ${!cards.length ? ui.inlineNotice({ tone: 'info', body: 'Kanvas masih kosong. Tambah visual, lalu pilih dimensi dan metrik di panel Data sebelum menerbitkan.' }) : ''}
      <div data-bi-canvas class="bi-canvas-grid" style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10px;min-height:300px;padding:6px;border-radius:10px;border:1px dashed var(--border-base)">${cards}${addCard}</div>
    </main>`;

    var rightPanel;
    if (!selV) {
      rightPanel = h`<aside class="card px-[12px] py-[12px]" style="position:sticky;top:8px;max-height:calc(100vh - 120px);overflow:auto"><div style="font-size:12px;color:var(--text-300);line-height:1.6"><div style="font-weight:700;color:var(--text-100);margin-bottom:6px">Visualisasi</div>Pilih visual di kanvas untuk mengatur jenis, field, filter, format, dan alert-nya. Atau tambah visual baru:<div style="margin-top:12px">${typeGridHtml()}</div></div></aside>`;
    } else {
      rightPanel = h`<aside class="card px-[12px] py-[12px]" style="position:sticky;top:8px;max-height:calc(100vh - 120px);overflow:auto">${visualPanelHtml(st, selV, F)}</aside>`;
    }

    var curDash = (st.dashboards || []).find(function (d) { return d.id === draft.id; });
    var isPublished = B.dashboardIsPublished(curDash);
    var hasDraft = !!(curDash && curDash.draft);
    var scope = SH.scopeOf();
    var scopeBadge = !scope.all ? h`<span class="badge badge-warn" data-bi-scope-limited title="Data dibatasi ke outlet akun aktif">${App.icon('Filter', 11)} Data terbatas: ${(scope.names && scope.names.length ? scope.names : (scope.outlets || [])).join(', ') || 'outlet akun'}</span>` : '';
    var actions = h`${scopeBadge}${isQuestionModel ? SH.pill('Belum tersertifikasi', 'warn') : ''}${dirty ? h`<span class="badge badge-warn" data-bi-dirty-pill>Belum disimpan</span>` : ''}${isPublished && hasDraft ? h`<span class="badge badge-info" data-bi-draft-pill>Draf belum diterbitkan</span>` : ''}${undoButton(h`data-bi-undo`, 'Undo2', 'Urungkan', 'Ctrl+Z', past)}${undoButton(h`data-bi-redo`, 'Redo2', 'Ulangi', 'Ctrl+Shift+Z', future)}<button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-versions>${App.icon('History', 13)} Riwayat versi</button><button type="button" class="btn-sm-outline" data-variant="outline" data-size="sm" data-bi-save-draft>${App.icon('Save', 13)} Simpan draf</button><button type="button" class="btn-sm" data-bi-publish ${!draft.visuals.length ? h`disabled` : ''}>${App.icon('Eye', 13)} Terbitkan</button><span data-bi-autosave-status aria-live="polite" style="font-size:11px;color:var(--text-300);${autosaveMsg ? '' : 'display:none'}">${autosaveMsg}</span>`;
    el.innerHTML = String(ui.esthinkPage({
      title: 'Report Builder', domain: 'Analytics Studio · Langkah 4',
      subtitle: 'Pilih visual, lalu ketuk dimensi dan metrik di panel Data. Draf tersimpan otomatis.',
      actions: actions,
      body: h`<div style="container-type:inline-size"><style>.bi-builder-layout{width:100%;display:grid;grid-template-columns:230px minmax(0,1fr) 290px;gap:12px;align-items:start}.bi-builder-layout>aside .select{width:100%;min-width:0}@container (max-width:1100px){.bi-builder-layout{grid-template-columns:200px minmax(0,1fr) 230px}}@container (max-width:1000px){.bi-canvas-grid>[data-bi-vis="kpi"][style*="span 2;"]{grid-column:span 3!important}}@media (max-width:900px){.bi-builder-layout{grid-template-columns:minmax(0,1fr)!important}.bi-builder-layout>aside{position:static!important;max-height:none!important}.bi-canvas-grid{grid-template-columns:repeat(6,minmax(0,1fr))!important}.bi-add-card{grid-column:span 6!important}.bi-canvas-grid>[data-bi-card]{grid-column:span 6!important}}.page-hdr>div:first-child{flex:1 1 320px}</style>${reportStyle}${SH.stepBar(4)}${head}<div class="bi-builder-layout">${leftPanel}${canvas}${rightPanel}</div>${demoSimHtml()}</div>`
    }));
    widgetMetas.forEach(function (wm) {
      var cardEl = el.querySelector('[data-bi-card="' + wm.vid + '"]');
      if (!cardEl) return;
      var tmp = document.createElement('div');
      tmp.innerHTML = String(wm.meta);
      var node = tmp.firstElementChild;
      if (node) cardEl.appendChild(node);
    });
    if (focusKey) {
      var nf = el.querySelector('[data-bi-focus="' + focusKey.replace(/"/g, '') + '"]');
      if (nf) { nf.focus(); try { nf.setSelectionRange(nf.value.length, nf.value.length); } catch (e) {} }
      focusKey = null;
    }
    if (pendingTriggerFocus) {
      var tf = el.querySelector(pendingTriggerFocus);
      pendingTriggerFocus = null;
      if (tf) tf.focus();
    }
    SH.mountCards(el, B, cardSpecs, pendingMounts, function () { return disposed; }, function (d) { destroys.push(d); });
    if (calcOpen) openCalc();
    if (alertFor) openAlert(alertFor);
    if (pub) openPublish();
    rendering = false;
    if (renderQueued) { renderQueued = false; render(); }
  }

  function openCalc() {
    var st = studio.get();
    var ds = dsOf();
    if (!ds) return;
    var F = B.fieldsOf(ds, st.measures, st.calcs);
    SH.openCalcModal({
      onClose: function () { calcOpen = false; restoreTriggerFocus('[data-bi-new-calc]'); },
      options: F.measures.concat(F.calcs),
      onSave: function (c) {
        if (!canCreateDashboard()) {
          ui.toast('error', 'Peran akun aktif tidak dapat menambah metrik turunan.');
          return;
        }
        var ok = false;
        suppress = true;
        try {
          ok = studio.update(function (s) { return Object.assign({}, s, { calcs: s.calcs.concat([Object.assign({ id: B.uid('calc') }, c)]) }); });
        } finally { suppress = false; }
        if (ok) ui.toast('success', 'Metrik turunan "' + c.label + '" ditambahkan ke model');
        render();
      }
    });
  }
  function openAlert(vid) {
    var v = (draft.visuals || []).find(function (x) { return x.id === vid; });
    if (!v) { alertFor = null; return; }
    var st = studio.get();
    var ds = dsOf();
    var m = SH.measureOf(v.values[0], st.measures, st.calcs);
    var siteLabel = SH.dimName(B, ds ? ds.siteDim : 'outlet');
    var a = v.alert ? App.clone(v.alert) : { op: '>', value: '', sev: 'Warning', per: v.axis[0] ? SH.dimName(B, v.axis[0]) : 'Total' };
    var alertErr = '';
    var uncNames = uncertifiedNamesFor(st, v);
    var uncBlocked = uncNames.length > 0;
    function perOpts() {
      var seen = {};
      var list = [siteLabel, v.axis[0] ? SH.dimName(B, v.axis[0]) : null, 'Total', a.per].filter(function (x) { return !!x && !seen[x] && (seen[x] = true); });
      return list.map(function (o2) { return h`<option value="${o2}"${a.per === o2 ? h` selected` : ''}>${o2}</option>`; });
    }
    function unit() { return m.fmt === 'pct' ? '%' : m.fmt === 'idr' ? 'Rp' : m.fmt === 'min' ? 'menit' : m.fmt === 'hari' ? 'hari' : 'angka'; }
    function footerHtml() {
      var disabled = a.value === '' || uncBlocked;
      return h`${v.alert ? h`<button type="button" class="btn-sm-ghost" data-bi-alert-remove>Hapus alert</button>` : ''}<button type="button" class="btn-sm-outline" data-bi-alert-cancel>Batal</button><button type="button" class="btn-sm" data-bi-alert-save ${disabled ? h`disabled` : ''}>Simpan alert</button>`;
    }
    function body() {
      return h`<div class="et-stack" style="display:grid;grid-template-columns:1fr 80px 1fr;gap:0 10px">
        ${ui.field({ label: 'Metrik', span: 1, id: 'bi-alert-measure', control: h`<input id="bi-alert-measure" aria-label="Metrik alert" value="${m.label}" readonly class="input">` })}
        ${ui.field({ label: 'Operator', span: 1, id: 'bi-alert-op', control: h`<select id="bi-alert-op" aria-label="Operator alert" data-bi-alert-op class="select">${['>', '>=', '<', '<='].map(function (op) { return h`<option value="${op}"${a.op === op ? h` selected` : ''}>${op}</option>`; })}</select>` })}
        ${ui.field({ label: 'Threshold (' + unit() + ')', span: 1, id: 'bi-alert-value', control: h`<input id="bi-alert-value" aria-label="Nilai ambang alert dalam ${unit()}" type="number" data-bi-alert-value value="${a.value}" class="input">` })}
        ${ui.field({ label: 'Dicek per', span: 1, id: 'bi-alert-per', control: h`<select id="bi-alert-per" aria-label="Alert dicek per dimensi" data-bi-alert-per class="select">${perOpts()}</select>` })}
        ${ui.field({ label: 'Severity', span: 2, id: 'bi-alert-sev', control: h`<select id="bi-alert-sev" aria-label="Tingkat keparahan alert" data-bi-alert-sev class="select">${['Critical', 'Warning', 'Info'].map(function (s2) { return h`<option value="${s2}"${a.sev === s2 ? h` selected` : ''}>${s2}</option>`; })}</select>` })}
      </div>${uncBlocked ? h`<div data-bi-alert-uncertified style="margin-top:10px">${ui.inlineNotice({ tone: 'warn', body: 'Alert tidak dapat disimpan karena metrik belum Certified: ' + uncNames.join(', ') + '. Sertifikasi metrik di Metric Builder terlebih dahulu.' })}</div>` : ''}${alertErr ? h`<div role="alert" data-bi-alert-error style="margin-top:8px;font-size:12px;color:var(--down)">${alertErr}</div>` : ''}${ui.inlineNotice({ tone: 'info', body: 'Alert disimpan ke draf dashboard ini. Aturan baru aktif di Alert Rules setelah dashboard diterbitkan; evaluasi berkala tetap simulasi.' })}`;
    }
    function revertAlert(prevAlert, wasDirty, steps) {
      draft = Object.assign({}, draft, { visuals: (draft.visuals || []).map(function (x) { return x.id === vid ? Object.assign({}, x, { alert: prevAlert }) : x; }) });
      dirty = wasDirty;
      past = steps[0]; future = steps[1]; nowText = snapText(); updateUndoButtons();
      if (autosaveTimer) { clearTimeout(autosaveTimer); autosaveTimer = null; }
      updateDirtyPill();
    }
    function saveAlert() {
      if (!canCreateDashboard()) {
        alertErr = 'Peran akun aktif tidak dapat menyimpan alert.';
        ui.toast('error', alertErr);
        try { handle.setBody(body()); } catch (e) {}
        return false;
      }
      var val = a.value === '' || a.value == null ? null : +a.value;
      if (val == null || isNaN(val)) {
        alertErr = 'Isi ambang alert dengan angka.';
        try { handle.setBody(body()); } catch (e) {}
        return false;
      }
      var blocked = uncertifiedNamesFor(studio.get(), v);
      if (blocked.length) {
        alertErr = 'Metrik belum Certified: ' + blocked.join(', ') + '. Alert ditolak.';
        ui.toast('error', 'Alert ditolak: metrik belum Certified (' + blocked.join(', ') + ').');
        try { handle.setBody(body()); handle.setFooter(footerHtml()); } catch (e) {}
        return false;
      }
      var prevAlert = v.alert ? App.clone(v.alert) : null;
      var wasDirty = dirty, steps = [past, future];
      patchVisual(vid, { alert: Object.assign({}, a, { value: val, sev: a.sev || 'Warning' }) });
      var saved = autosave();
      if (!saved) {
        revertAlert(prevAlert, wasDirty, steps);
        alertErr = 'Alert belum tersimpan — periksa ruang penyimpanan lalu coba lagi.';
        ui.toast('error', alertErr);
        try { handle.setBody(body()); handle.setFooter(footerHtml()); } catch (e) {}
        return false;
      }
      alertFor = null;
      ui.toast('success', 'Alert disimpan ke draf. Terbitkan dashboard agar aturan aktif di Alert Rules.');
      render();
      return true;
    }
    var handle = ui.modal.open({ title: 'Alert dari visual', sub: SH.autoTitle(v, st.measures, st.calcs, B), width: 520, onClose: function(){ alertFor=null; restoreTriggerFocus('[data-bi-alert-open]'); }, body: body(), footer: footerHtml() });
    handle.el.addEventListener('input', onAlertInput);
    handle.el.addEventListener('change', onAlertInput);
    handle.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-bi-alert-cancel]')) { alertFor = null; handle.close(); }
      else if (e.target.closest('[data-bi-alert-remove]')) {
        if (!canCreateDashboard()) { ui.toast('error', 'Peran akun aktif tidak dapat menghapus alert.'); return; }
        patchVisual(vid, { alert: null });
        var removed = autosave();
        alertFor = null; handle.close();
        if (removed) ui.toast('success', 'Alert dihapus dari draf. Terbitkan dashboard agar aturan di Alert Rules ikut terhapus.');
        render();
      }
      else if (e.target.closest('[data-bi-alert-save]')) { if (saveAlert()) handle.close(); }
    });
    function onAlertInput(e) {
      var t = e.target;
      if (t.matches('[data-bi-alert-op]')) a.op = t.value;
      else if (t.matches('[data-bi-alert-value]')) {
        a.value = t.value;
        alertErr = '';
        var saveBtn = handle.el.querySelector('[data-bi-alert-save]');
        var shouldDisable = a.value === '' || uncBlocked;
        if (saveBtn && saveBtn.disabled !== shouldDisable) handle.setFooter(footerHtml());
        return;
      }
      else if (t.matches('[data-bi-alert-per]')) a.per = t.value;
      else if (t.matches('[data-bi-alert-sev]')) a.sev = t.value;
      else return;
      alertErr = '';
      handle.setBody(body());
    }
  }
  function openPublish() {
    var ds = dsOf();
    var st = studio.get();
    var draftMeasures = typeof B.draftMeasuresOf === 'function' ? B.draftMeasuresOf(st, draft) : [];
    var draftWarn = draftMeasures.length ? ui.inlineNotice({ tone: 'warn', body: h`Dashboard ini memakai metrik berstatus Draft: ${draftMeasures.map(function (m) { return m.name; }).join(', ')}. Tetap boleh diterbitkan, tetapi angka belum resmi sampai metrik disertifikasi.` }) : '';
    var handle = ui.modal.open({ title: 'Terbitkan dashboard', sub: draft.name, width: 520, onClose: function(){ pub=null; restoreTriggerFocus('[data-bi-publish]'); },
      body: h`<div style="font-size:12.5px;color:var(--text-200);line-height:1.6;margin-bottom:12px">Dashboard yang terbit selalu tersimpan di <b>Analytics Studio › Dashboard</b>. Pilih apakah dashboard ini juga tampil sebagai menu di Intelligence.</div>
        <label style="display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid var(--border-base);border-radius:8px;cursor:pointer"><input type="checkbox" data-bi-pub-pin${pub.pin ? h` checked` : ''} class="input" style="width:16px;flex:none;margin-top:3px"><span style="font-size:12.5px"><b>Tampilkan di menu Intelligence › ${B.dashDomain(draft)}</b><div style="font-size:11.5px;color:var(--text-300);margin-top:2px">Domain mengikuti model data yang dipakai (${ds.name}). Bisa dilepas kapan saja dari halaman dashboard di Studio.</div></span></label>
        ${draftWarn ? h`<div style="margin-top:12px" data-bi-pub-draft-warn>${draftWarn}</div>` : ''}
        <div style="margin-top:12px">${ui.field({ label: 'Catatan perubahan', hint: 'opsional, maks. 200 karakter', id: 'bi-pub-note', control: h`<textarea id="bi-pub-note" rows="2" maxlength="200" class="textarea" style="resize:vertical" data-bi-pub-note>${pub.note || ''}</textarea>` })}</div>
        <div style="margin-top:12px">${ui.inlineNotice({ tone: 'info', body: 'Yang melihatnya tetap mengikuti pengaturan Bagikan (per role) dan akses site tiap user.' })}</div>`,
      footer: h`<button type="button" class="btn-sm-outline" data-bi-pub-cancel>Batal</button><button type="button" class="btn-sm" data-bi-pub-ok>${App.icon('Eye', 13)} Terbitkan</button>` });
    handle.el.addEventListener('input', function (e) { if (e.target.matches('[data-bi-pub-note]')) pub.note = e.target.value; });
    handle.el.addEventListener('change', function (e) {
      var t = e.target.closest && e.target.closest('[data-bi-pub-pin]');
      if (t) { pub.pin = t.checked; pub.pinTouched = true; }
    });
    handle.el.addEventListener('click', function (e) {
      if (e.target.closest('[data-bi-pub-cancel]')) { pub = null; handle.close(); }
      else if (e.target.closest('[data-bi-pub-ok]')) { var pin = pub.pin; var pinTouched = !!pub.pinTouched, note = (pub.note || '').trim(); pub = null; handle.close(); save(true, pin, pinTouched, note); }
    });
  }

  function onStep(e) {
    var b = e.target.closest && e.target.closest('[data-bi-step]');
    if (b) { ctx.navigate(b.getAttribute('data-bi-step')); return; }
  }
  function onClick(e) {
    onStep(e); if (disposed) return;
    var t = e.target;
    if (t.closest && t.closest('[data-bi-step]')) return;
    if (t.closest && t.closest('[data-bi-back-dash]')) { ctx.navigate('esthink-bi-dash'); return; }
    if (t.closest && t.closest('[data-bi-retry]')) { render(); return; }
    if (!canCreateDashboard()) {
      if (t.closest && !t.closest('a[href]') && !t.closest('[data-bi-go-dashboard]')) ui.toast('error', 'Peran akun aktif tidak dapat mengubah dashboard.');
      return;
    }
    if (starting) {
      if (t.closest('[data-bi-reset]')) {
        choice = {};
        draft = SH.blankReport(B, studio.get(), exampleModel);
        range = App.clone(draft.range || B.DEFAULT_RANGE);
        render();
      } else if (t.closest('[data-bi-create]')) save(false);
      return;
    }
    // Dicatat saat klik, bukan lewat event toggle yang datang terlambat bila render menyusul.
    var demoToggle = t.closest('[data-bi-demo-toggle]');
    if (demoToggle) { demoOpen = !demoToggle.parentElement.open; return; }
    var gapAdd = t.closest && t.closest('[data-gapb-add]');
    if (gapAdd) { gapBAdd(gapAdd.getAttribute('data-gapb-add')); return; }
    var gapEdge = t.closest && t.closest('[data-gapb-edge]');
    if (gapEdge) { gapBEdge(gapEdge.getAttribute('data-gapb-edge')); return; }
    if (t.closest && t.closest('[data-bi-clone-dash]')) {
      if (!canCreateDashboard()) { ui.toast('error', 'Peran akun aktif tidak dapat membuat salinan dashboard.'); return; }
      var srcName = draft.name;
      var cp = App.clone(draft);
      cp.id = B.uid('dash');
      cp.kind = 'custom';
      cp.name = srcName + ' (salinan)';
      delete cp.pinned;
      delete cp.status; // salinan dari dashboard terbit harus mulai sebagai draf
      cloneInfo = { from: srcName };
      draft = cp;
      shareEdited = false;
      touchDraft();
      resetUndo();
      sel = draft.visuals && draft.visuals[0] ? draft.visuals[0].id : null;
      shareRolesLocal = (cp.share && cp.share.roles && cp.share.roles.length) ? cp.share.roles.slice() : ['Organization Admin'];
      if (shareRolesLocal.indexOf(recipientRole) < 0) recipientRole = shareRolesLocal[0];
      shareMsg = 'Salinan dibuat dan kini menjadi draf yang sedang diedit. Dashboard asal tetap utuh; perubahan pada salinan tersimpan sendiri.';
      render();
      App.success('studio-dashboard-cloned');
      var cb = el.querySelector('[data-bi-clone-dash]');
      if (cb) cb.focus();
      return;
    }
    if (t.closest && t.closest('[data-bi-share-apply]')) {
      if (!canCreateDashboard()) { ui.toast('error', 'Peran akun aktif tidak dapat mengubah pengaturan berbagi.'); return; }
      draft = Object.assign({}, draft, { share: { roles: shareRolesLocal.slice() } });
      shareEdited = true;
      markDirty();
      shareMsg = 'Pengaturan berbagi diterapkan ke draf lokal ini. Pratinjau penerima di atas memakai daftar yang sama.';
      render();
      App.success('studio-dashboard-share-applied');
      var sb = el.querySelector('[data-bi-share-apply]');
      if (sb) sb.focus();
      return;
    }
    if (t.closest && t.closest('[data-bi-undo]')) { undo(); return; }
    if (t.closest && t.closest('[data-bi-redo]')) { redo(); return; }
    if (t.closest && t.closest('[data-bi-versions]')) { openVersions(); return; }
    if (t.closest && t.closest('[data-bi-save-draft]')) {
      if (!canCreateDashboard()) { ui.toast('error', 'Peran akun aktif tidak dapat menyimpan draf dashboard.'); return; }
      save(false); return;
    }
    if (t.closest && t.closest('[data-bi-publish]')) {
      if (!canCreateDashboard()) { ui.toast('error', 'Peran akun aktif tidak dapat menerbitkan dashboard.'); return; }
      if (!validateReport(true)) return;
      pub = { pin: draft.pinned == null ? true : !!draft.pinned, pinTouched: false }; render(); return;
    }
    if (t.closest && t.closest('[data-bi-clear-cross]')) { cross = null; render(); return; }
    if (t.closest && t.closest('[data-bi-add-visual]')) { var sv = sel; sel = null; addVisual('bar'); render(); return; }
    var addType = t.closest && t.closest('[data-bi-add-type]');
    if (addType) { addVisual(addType.getAttribute('data-bi-add-type')); render(); return; }
    if (t.closest && t.closest('[data-bi-new-calc]')) { calcOpen = true; render(); return; }
    var panelDone = t.closest && t.closest('[data-bi-panel-done]');
    if (panelDone) { sel = null; render(); return; }
    var typeBtn = t.closest && t.closest('[data-bi-type]');
    if (typeBtn) { changeType(typeBtn.getAttribute('data-bi-type')); render(); return; }
    if (t.closest && t.closest('[data-bi-alert-open]')) { alertFor = sel; render(); return; }
    var wellRemove = t.closest && t.closest('[data-bi-well-remove]');
    if (wellRemove && sel) {
      var w = wellRemove.getAttribute('data-bi-well-remove');
      var fid = wellRemove.getAttribute('data-bi-well-field');
      patchVisual(sel, function (v) { var o = {}; o[w] = (v[w] || []).filter(function (y) { return y !== fid; }); return o; });
      render(); return;
    }
    if (t.closest && t.closest('[data-bi-card-action="drill-up"]')) {
      var vidUp = SH.closestCardId(t);
      if (vidUp) { drillPath[vidUp] = (drillPath[vidUp] || []).slice(0, -1); render(); }
      return;
    }
    var cardAction = t.closest && t.closest('[data-bi-card-action]');
    if (cardAction) {
      var act = cardAction.getAttribute('data-bi-card-action');
      var vid = SH.closestCardId(t);
      if (vid) {
        if (act === 'drill') { drillOnMap[vid] = !drillOnMap[vid]; render(); return; }
        if (act === 'insight') { ins[vid] = !ins[vid]; render(); return; }
        if (act === 'alert') { alertFor = vid; render(); return; }
        if (act === 'dup') {
          var src = (draft.visuals || []).find(function (x) { return x.id === vid; });
          if (src && !isFull()) { var c = App.clone(src); c.id = B.uid('v'); setDraftX(function (d) { return Object.assign({}, d, { visuals: d.visuals.concat([c]) }); }); sel = c.id; render(); }
          return;
        }
        if (act === 'del') {
          setDraftX(function (d) { return Object.assign({}, d, { visuals: d.visuals.filter(function (x) { return x.id !== vid; }) }); });
          if (sel === vid) sel = null;
          render(); return;
        }
      }
      return;
    }
    var pick = SH.readPick(B, t);
    if (pick) {
      var pvid = SH.closestCardId(t);
      var pv = (draft.visuals || []).find(function (x) { return x.id === pvid; });
      if (pv) pickValue(pv, pick.dim, pick.value);
      return;
    }
    var fieldEl = t.closest && t.closest('[data-bi-field]');
    if (fieldEl) {
      var selected = selVOf();
      if (selected && selected.type !== 'text') addField(sel, fieldEl.dataset.biField);
      else addVisual('bar', fieldEl.dataset.biField);
      render();
      return;
    }
    var card = SH.closestCardId(t);
    if (card && !t.closest('[data-bi-resize]')) { sel = card; render(); }
  }
  function onKeyDown(e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-bi-field]')) {
      e.preventDefault();
      e.target.click();
    }
  }
  function onInput(e) {
    var t = e.target;
    if (t.matches && t.matches('[data-bi-q]')) {
      q = t.value; focusKey = null;
      var inp = el.querySelector('[data-bi-q]');
      render();
      var ni = el.querySelector('[data-bi-q]');
      if (ni) { ni.focus(); try { ni.setSelectionRange(ni.value.length, ni.value.length); } catch (err) {} }
      return;
    }
    if (t.matches('[data-bi-name],[data-bi-desc]')) {
      var key = t.matches('[data-bi-name]') ? 'name' : 'desc';
      draft[key] = t.value;
      if (key === 'name') el.querySelector('#bi-name-error').textContent = t.value.trim() ? '' : 'Isi nama dashboard sebelum menyimpan.';
      if (starting) choice[key === 'name' ? 'editedName' : 'editedDesc'] = true;
      else markDirty(key);
      return;
    }
    if (t.matches && t.matches('[data-bi-panel]')) {
      var key = t.getAttribute('data-bi-panel');
      var sv = selVOf();
      if (!sv) return;
      var val = t.type === 'checkbox' ? t.checked : t.value;
      if (key === 'w' || key === 'h' || key === 'topN') val = +val;
      if (key === 'gaugeMax') val = t.value === '' ? null : +t.value;
      var patch = {}; patch[key] = val;
      patchVisual(sv.id, patch, t.tagName === 'SELECT' ? null : sv.id + ':' + key);
      renderPanelOnly();
      return;
    }
  }
  function renderPanelOnly() {
    // Re-render whole page but keep focus on the same panel control.
    var sv = selVOf();
    var active = document.activeElement;
    var key = active && active.getAttribute ? active.getAttribute('data-bi-panel') : null;
    render();
    if (key) {
      var na = el.querySelector('[data-bi-panel="' + key + '"]');
      if (na) { na.focus(); if (na.setSelectionRange) { try { na.setSelectionRange(na.value.length, na.value.length); } catch (e) {} } }
    }
  }
  function onChange(e) {
    var t = e.target;
    if (starting && t.matches('[data-bi-first]')) {
      var field = t.dataset.biFirst;
      if (field === 'model') {
        var next = SH.blankReport(B, studio.get(), t.value);
        draft = Object.assign(next, { name: draft.name, desc: draft.desc });
        range = App.clone(draft.range || B.DEFAULT_RANGE);
        choice.table = null;
      } else choice[field] = t.value;
      if (field === 'model' || field === 'table') choice.dim = choice.metric = null;
      render();
      var control = el.querySelector('#bi-first-' + field);
      if (control) control.focus({ preventScroll: true });
      return;
    }
    if (t.matches && t.matches('[data-bi-recipient-role]')) { recipientRole = t.value; render(); var rr = el.querySelector('[data-bi-recipient-role]'); if (rr) rr.focus(); return; }
    if (t.matches && t.matches('[data-bi-share-role]')) {
      var role = t.getAttribute('data-bi-share-role');
      shareRolesLocal = t.checked ? (shareRolesLocal.indexOf(role) >= 0 ? shareRolesLocal : shareRolesLocal.concat([role])) : shareRolesLocal.filter(function (r) { return r !== role; });
      if (!shareRolesLocal.length) { shareMsg = 'Minimal satu peran harus dipilih agar pratinjau penerima dapat melihat isi.'; }
      render();
      var sr = el.querySelector('[data-bi-share-role="' + role + '"]');
      if (sr) sr.focus();
      return;
    }
    if (t.matches && t.matches('[data-bi-dataset]')) { changeDataset(t.value); render(); return; }
    if (t.matches && t.matches('[data-bi-site]')) { site = t.value; render(); return; }
    if (t.matches && t.matches('[data-bi-from]')) { SH.whenDateSettles(el, t, function (v) { range = { from: v || range.from, to: range.to }; markDirty(); render(); }); return; }
    if (t.matches && t.matches('[data-bi-to]')) { SH.whenDateSettles(el, t, function (v) { range = { from: range.from, to: v || range.to }; markDirty(); render(); }); return; }
    if (t.matches && t.matches('[data-bi-compare]')) { setDraftX(function (d) { return Object.assign({}, d, { compare: t.value }); }); render(); return; }
    var extra = t.closest && t.closest('[data-bi-extra]');
    if (extra) {
      var dim = extra.getAttribute('data-bi-extra');
      slicerVals = Object.assign({}, slicerVals, slicerVals);
      var nv = Object.assign({}, slicerVals);
      nv[dim] = t.value ? [t.value] : [];
      slicerVals = nv;
      render(); return;
    }
    var addS = t.closest && t.closest('[data-bi-add-slicer]');
    if (addS && t.value) {
      var val = t.value;
      setDraftX(function (d) { return Object.assign({}, d, { slicers: (d.slicers || []).concat([val]) }); });
      render(); return;
    }
    if (t.matches && t.matches('[data-bi-filter-dim]') && sel) { panelFdim[sel] = t.value; render(); return; }
    if (t.matches && t.matches('[data-bi-filter-val]') && sel) {
      var sv = selVOf();
      if (sv) {
        var fdim = panelFdim[sel] || Object.keys(sv.filters || {})[0] || '';
        var cur = sv.filters && sv.filters[fdim] ? sv.filters[fdim] : [];
        var x = t.getAttribute('data-bi-filter-val');
        var nv2 = t.checked ? cur.concat([x]) : cur.filter(function (y) { return y !== x; });
        var nf = Object.assign({}, sv.filters || {});
        nf[fdim] = nv2;
        patchVisual(sel, { filters: nf });
        render();
      }
      return;
    }
    if (t.matches && t.matches('[data-bi-panel]')) {
      var key = t.getAttribute('data-bi-panel');
      var sv3 = selVOf();
      if (sv3) {
        var val2 = t.type === 'checkbox' ? t.checked : t.value;
        if (key === 'w' || key === 'h' || key === 'topN') val2 = +val2;
        if (key === 'gaugeMax') val2 = t.value === '' ? null : +t.value;
        var p2 = {}; p2[key] = val2;
        patchVisual(sv3.id, p2);
        render();
      }
    }
  }
  function onDragStart(e) {
    var handle = e.target.closest && e.target.closest('[data-bi-drag-handle]');
    if (handle && e.dataTransfer) {
      var vid = SH.closestCardId(handle);
      if (vid) { e.dataTransfer.setData('text/bi-visual', vid); e.dataTransfer.effectAllowed = 'move'; }
      return;
    }
    var f = e.target.closest && e.target.closest('[data-bi-field]');
    if (f && e.dataTransfer) {
      e.dataTransfer.setData('text/bi-field', JSON.stringify({ id: f.getAttribute('data-bi-field'), role: f.getAttribute('data-bi-field-role') }));
      e.dataTransfer.effectAllowed = 'copy';
    }
  }
  function onDragOver(e) { e.preventDefault(); }
  function onDrop(e) {
    var well = e.target.closest && e.target.closest('[data-bi-well]');
    var cardEl = e.target.closest && e.target.closest('[data-bi-card]');
    var canvasEl = e.target.closest && e.target.closest('[data-bi-canvas]');
    var mv = e.dataTransfer && e.dataTransfer.getData('text/bi-visual');
    var fld = e.dataTransfer && e.dataTransfer.getData('text/bi-field');
    if (well && sel && fld) {
      var parsedW = null;
      try { parsedW = JSON.parse(fld); } catch (err) {}
      if (parsedW) {
        var wv = selVOf();
        if (wv) { dropToWell(sel, well.getAttribute('data-bi-well'), parsedW.id); render(); }
      }
      return;
    }
    if (mv && cardEl) { moveVisual(mv, cardEl.getAttribute('data-bi-card')); render(); return; }
    if (mv && canvasEl && e.target === canvasEl) { moveVisual(mv, null); render(); return; }
    if (fld && cardEl) {
      var vid = cardEl.getAttribute('data-bi-card');
      var pf = null;
      try { pf = JSON.parse(fld); } catch (err) {}
      if (pf) { sel = vid; addField(vid, pf.id, pf.role); render(); }
      return;
    }
    if (fld && canvasEl && e.target === canvasEl) {
      var pf2 = null;
      try { pf2 = JSON.parse(fld); } catch (err) {}
      if (pf2) { addVisual(pf2.role === 'dim' ? 'bar' : 'kpi', pf2.id); render(); }
    }
  }
  function onPointerDown(e) {
    var rz = e.target.closest && e.target.closest('[data-bi-resize]');
    if (!rz) return;
    var cardEl = rz.closest('[data-bi-card]');
    if (!cardEl) return;
    var vid = cardEl.getAttribute('data-bi-card');
    var v = (draft.visuals || []).find(function (x) { return x.id === vid; });
    if (!v) return;
    e.preventDefault(); e.stopPropagation();
    var grid = cardEl.parentElement;
    var colW = grid ? (grid.clientWidth + 10) / 12 : 100;
    var sx = e.clientX, sy = e.clientY, sw = v.w, sh = SH.H[v.h] || 250;
    function move(m) {
      var w = Math.max(2, Math.min(12, Math.round(sw + (m.clientX - sx) / colW)));
      var px = sh + (m.clientY - sy);
      var nh = [1, 2, 3, 4].reduce(function (bk, k) { return Math.abs(SH.H[k] - px) < Math.abs(SH.H[bk] - px) ? k : bk; }, 1);
      patchVisual(vid, { w: w, h: nh }, vid + ':size:' + sx + ',' + sy);
      // Lightweight live update: patch grid span directly to avoid full re-render storm.
      cardEl.style.gridColumn = 'span ' + w;
    }
    function up() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.userSelect = '';
      render();
    }
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeyDown);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  el.addEventListener('dragstart', onDragStart);
  el.addEventListener('dragover', onDragOver);
  el.addEventListener('drop', onDrop);
  el.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', onUndoKey);
  window.addEventListener('beforeunload', flushAutosave);
  window.addEventListener('pagehide', flushAutosave);
  render();

  return function () {
    flushAutosave();
    disposed = true;
    SH.releaseCards(pendingMounts, destroys); pendingMounts = [];
    destroys = [];
    studio.dispose();
    cloneInfo = null;
    shareMsg = '';
    if (versionPreview) versionPreview.close();
    if (versionDrawer) versionDrawer.close();
    window.removeEventListener('keydown', onUndoKey);
    window.removeEventListener('beforeunload', flushAutosave);
    window.removeEventListener('pagehide', flushAutosave);
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKeyDown);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    el.removeEventListener('dragstart', onDragStart);
    el.removeEventListener('dragover', onDragOver);
    el.removeEventListener('drop', onDrop);
    el.removeEventListener('pointerdown', onPointerDown);
  };
});
