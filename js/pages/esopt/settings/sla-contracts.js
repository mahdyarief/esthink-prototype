// Kontrak SLA (navId: sla-contracts) — port of HEAD SlaContracts.jsx to native HTML.
// Libs: lib/api.js (SlaContracts, Assets), lib/downtime.js (loadSlaInputs),
// lib/finance.js (sla engine), lib/periode.js (getPeriode, asOfPeriod).
// Form/confirm use App.ui.modal / App.ui.confirm.
App.page('sla-contracts', async function (el, ctx) {
  'use strict';
  var h = App.h;
  var icon = App.icon;
  var API = null, DOWN = null, FIN = null, PER = null;
  try {
    API = await App.lib('lib/api.js');
    DOWN = await App.lib('lib/downtime.js');
    FIN = await App.lib('lib/finance.js');
    PER = await App.lib('lib/periode.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var tenantName = ctx.tenantName || '';
  var AS_OF = PER.asOfPeriod(PER.getPeriode());

  var slaPenalty = FIN.slaPenalty, slaRisk = FIN.slaRisk, slaAvailability = FIN.slaAvailability,
      slaProjected = FIN.slaProjected, slaSufficient = FIN.slaSufficient, withSlaFacts = FIN.withSlaFacts,
      slaFacts = FIN.slaFacts, SLA_PROJECTION_METHOD = FIN.SLA_PROJECTION_METHOD,
      SLA_COMPLETENESS_MIN = FIN.SLA_COMPLETENESS_MIN, idr = FIN.idr, idrShort = FIN.idrShort;

  var SCOPE = { device: 'Perangkat', link: 'Tautan', location: 'Lokasi', service: 'Service' };
  var EMPTY = {
    service: '', scope_type: 'device', scope_ref: '',
    period_start: '2026-05-01', period_end: '2026-05-31',
    target_pct: '', penalty_factor_idr: '',
  };
  var INPUT = App.css({ width: '100%', background: 'var(--bg-overlay)', border: '1px solid var(--border-base)', borderRadius: 'var(--radius)', padding: '8px 10px', fontSize: 12.5, color: 'var(--text-100)', outline: 'none', boxSizing: 'border-box' });

  function dt(iso) { var d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  function jamTxt(x) { return Number(Number(x).toFixed(2)).toLocaleString('id-ID') + ' jam'; }
  function num(v) { return (v === '' || v == null ? null : Number(v)); }
  function pct(v) { return (v == null ? '—' : Number(v).toFixed(2) + '%'); }
  function shortDate(d) { return (d ? String(d).slice(0, 10) : '—'); }

  var st = { rows: null, err: null, busy: false, riskOnly: false, assets: [], events: [], windows: null, disposed: false };
  var formSt = { handle: null, form: null, isNew: false, editingId: null, formErr: '' };

  function allContracts() {
    return (st.rows || []).map(function (raw) {
      var c = withSlaFacts(raw, st.events, AS_OF, st.windows);
      c.availability = slaAvailability(c);
      c.projected = slaProjected(c, AS_OF);
      c.penalty = slaPenalty(c, AS_OF);
      c.risk = slaRisk(c, AS_OF);
      c.sufficient = slaSufficient(c);
      return c;
    });
  }
  function ready(c) { return !!(c.scope_ref && c.period_start && c.period_end); }
  function assetByCode() {
    var m = {};
    (st.assets || []).forEach(function (a) { m[a.code] = a; });
    return m;
  }

  function load() {
    if (!tenantId || st.disposed) return;
    st.rows = null; st.err = null;
    render();
    API.SlaContracts.list(tenantId)
      .then(function (d) { if (!st.disposed) { st.rows = d || []; render(); } })
      .catch(function (e) { if (!st.disposed) { st.err = e.message; st.rows = []; render(); } });
  }
  function loadInputs() {
    if (!tenantId || st.disposed) return;
    API.Assets.list(tenantId)
      .then(function (d) { if (!st.disposed) { st.assets = d || []; render(); } })
      .catch(function () { if (!st.disposed) { st.assets = []; render(); } });
    DOWN.loadSlaInputs(tenantId, AS_OF)
      .then(function (d) { if (!st.disposed) { st.events = d.events || []; st.windows = d.windows; render(); } })
      .catch(function () { if (!st.disposed) { st.events = []; st.windows = null; render(); } });
  }

  async function saveForm() {
    if (!formSt.form || st.busy) return;
    var f = formSt.form;
    if (!String(f.service || '').trim()) { formSt.formErr = 'Nama layanan wajib diisi'; refreshForm(); return; }
    if (num(f.target_pct) == null) { formSt.formErr = 'Target SLA wajib diisi'; refreshForm(); return; }
    if (!String(f.scope_ref || '').trim()) { formSt.formErr = 'Aset yang diukur wajib dipilih dari Asset Registry'; refreshForm(); return; }
    st.busy = true; formSt.formErr = '';
    refreshForm();
    var patch = {
      service: String(f.service).trim(), module: 'it',
      scope_type: f.scope_type, scope_ref: String(f.scope_ref).trim(),
      period_start: f.period_start || null, period_end: f.period_end || null,
      target_pct: num(f.target_pct),
      penalty_factor_idr: num(f.penalty_factor_idr) || 0,
    };
    try {
      if (formSt.isNew) await API.SlaContracts.create(tenantId, patch);
      else await API.SlaContracts.update(formSt.editingId, patch);
      closeForm();
      load();
    } catch (e) {
      formSt.formErr = e.message;
      st.err = e.message;
    } finally {
      st.busy = false;
      if (formSt.handle) refreshForm();
      else if (!st.disposed) render();
    }
  }
  async function askDelete(id) {
    var c = null;
    (st.rows || []).forEach(function (r) { if (String(r.id) === String(id)) c = r; });
    if (!c) return;
    var ok = await App.ui.confirm({
      title: 'Hapus kontrak ini?', width: 400,
      body: c.service + ' akan dihapus, dan eksposurnya hilang dari Dashboard Finansial IT. Riwayat periode sebelumnya tidak ikut terhapus.',
      confirmLabel: 'Hapus', danger: true,
    });
    if (!ok || st.disposed) return;
    st.busy = true;
    try {
      await API.SlaContracts.remove(c.id);
      load();
    } catch (e) {
      if (!st.disposed) { st.err = e.message; render(); }
    } finally {
      st.busy = false;
      if (!st.disposed) render();
    }
  }

  // ---------- Form modal ----------
  function fld(label, hint, inner) {
    return h`<label style="display:flex;flex-direction:column;gap:5px">
      <span style="font-size:11px;color:var(--text-300)">${label}</span>
      ${inner}
      ${hint ? h`<span style="font-size:10px;color:var(--text-300);line-height:1.5">${hint}</span>` : ''}
    </label>`;
  }
  function sectHint(label, short, tip, actionLabel) {
    return h`<div style="display:flex;align-items:baseline;gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <span class="sect-lbl">${label}</span>
      <span style="font-size:10.5px;color:var(--text-300)">${short}</span>
      <span title="${tip}" aria-label="${tip}" role="img" style="color:var(--text-300);cursor:help;display:inline-flex">${icon('Info', 12)}</span>
      ${actionLabel ? h`<button type="button" class="btn-sm-ghost" style="font-size:10.5px;padding:1px 6px;margin-left:auto" data-form-action="manage-windows">${actionLabel}</button>` : ''}
    </div>`;
  }
  function draftFacts(f) {
    return slaFacts({
      period_start: f.period_start, period_end: f.period_end,
      maintenance_hours: num(f.maintenance_hours) || 0,
      scope_ref: f.scope_ref,
    }, st.events, AS_OF, st.windows);
  }
  function formBody() {
    var f = formSt.form;
    var facts = draftFacts(f);
    var draft = Object.assign({
      target_pct: num(f.target_pct),
      penalty_factor_idr: num(f.penalty_factor_idr) || 0,
      period_start: f.period_start, period_end: f.period_end,
    }, facts || {});
    var avail = slaAvailability(draft);
    var proj = slaProjected(draft, AS_OF);
    var pen = slaPenalty(draft, AS_OF);
    var assetOptions;
    if (st.assets.length) {
      assetOptions = st.assets.map(function (a) {
        return h`<option value="${a.code}" ${String(f.scope_ref || '') === String(a.code) ? h`selected` : ''}>${a.code} · ${a.name}${a.type ? ' (' + a.type + ')' : ''}</option>`;
      });
    } else {
      assetOptions = h`<option value="">— belum ada aset di registry —</option>`;
    }
    var extraAsset = (f.scope_ref && !st.assets.some(function (a) { return a.code === f.scope_ref; }))
      ? h`<option value="${f.scope_ref}" selected>${f.scope_ref} · tidak ada di registry</option>` : '';
    var excludedBlock;
    if (!facts) {
      excludedBlock = h`<div style="font-size:11.5px;color:var(--text-300);font-style:italic">Isi periode terlebih dahulu.</div>`;
    } else if (facts.excluded_source === 'window') {
      excludedBlock = h`<div class="table-container"><table class="table dtable" style="font-size:11.5px">
        <thead><tr><th>Window</th><th>Mulai</th><th>Selesai</th><th>Berlaku untuk</th><th>Jam</th></tr></thead>
        <tbody>${facts.excluded_periods.map(function (p) {
          return h`<tr>
            <td><span class="mono" style="font-size:10.5px">${p.code}</span> ${p.name}</td>
            <td class="mono" style="font-size:10.5px">${dt(p.from)}</td>
            <td class="mono" style="font-size:10.5px">${dt(p.to)}</td>
            <td style="color:var(--text-300)">${p.scope}</td>
            <td class="mono">${jamTxt(p.hours)}</td>
          </tr>`;
        })}</tbody>
      </table></div>`;
    } else if (facts.excluded_source === 'legacy') {
      excludedBlock = h`<div style="font-size:11.5px;color:var(--warn);line-height:1.55">Kontrak ini masih memakai angka lama ${jamTxt(facts.excluded_hours)} tanpa rincian periode. Buat Maintenance Window untuk aset ini agar periode yang dikecualikan tercatat (FR-IT-014).</div>`;
    } else {
      excludedBlock = h`<div style="font-size:11.5px;color:var(--text-300)">Tidak ada maintenance window untuk aset ini dalam periode — seluruh periode dihitung.</div>`;
    }
    var calcBoxes = [
      ['Jam Terjadwal', facts ? facts.scheduled_hours.toLocaleString('id-ID') + ' jam' : '—',
        facts ? jamTxt(facts.excluded_hours) + ' dikecualikan dikurangkan' : 'Periode belum ditentukan'],
      ['Qualified Downtime', facts ? Number(facts.downtime_hours.toFixed(2)).toLocaleString('id-ID') + ' jam' : '—',
        facts
          ? (facts.event_count - facts.planned_count) + ' kejadian tak terencana · ' + facts.alert_event_count + ' dari alert' + (facts.ongoing_count ? ' · ' + facts.ongoing_count + ' masih berlangsung' : '')
          : 'Belum ada data'],
      ['Kelengkapan Data', (facts && facts.data_completeness_pct != null) ? facts.data_completeness_pct.toFixed(0) + '%' : '—',
        (facts && facts.planned_count) ? facts.planned_count + ' kejadian terencana dikecualikan' : 'Cakupan data pada periode'],
    ];
    return h`<div>
      ${formSt.formErr ? h`<div style="border:1px solid var(--down);color:var(--down);border-radius:var(--radius);padding:9px 11px;font-size:11.5px;margin-bottom:12px">${formSt.formErr}</div>` : ''}
      <div class="sect-lbl" style="margin-bottom:10px">Klausa Kontrak</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div style="grid-column:1 / -1">${fld('Nama Layanan', null, h`<input class="input" style="${INPUT}" data-field="service" value="${f.service || ''}" placeholder="mis. Konektivitas Tol Trans-Jawa" aria-label="Nama Layanan" />`)}</div>
        <div style="grid-column:1 / -1">${fld('Aset yang Diukur', 'Dipilih dari Asset Registry. Tahap ini cakupannya ' + String(SCOPE.device).toLowerCase() + '; tautan, lokasi, dan service menyusul.', h`<select class="select w-full" style="${INPUT}" data-field="scope_ref" aria-label="Aset yang Diukur"><option value="">${st.assets.length ? '— pilih aset —' : '— belum ada aset di registry —'}</option>${assetOptions}${extraAsset}</select>`)}</div>
        ${fld('Periode Mulai', null, h`<input class="input" style="${INPUT}" type="date" data-field="period_start" value="${f.period_start || ''}" aria-label="Periode Mulai" />`)}
        ${fld('Periode Selesai', null, h`<input class="input" style="${INPUT}" type="date" data-field="period_end" value="${f.period_end || ''}" ${f.period_start ? h`min="${f.period_start}"` : ''} aria-label="Periode Selesai" />`)}
        ${fld('Target SLA (%)', null, h`<input class="input" style="${INPUT}" type="number" step="0.01" data-field="target_pct" value="${f.target_pct == null ? '' : f.target_pct}" aria-label="Target SLA (%)" />`)}
        ${fld('Faktor Penalti Kontrak (Rp per 1%)', 'Denda yang kita tanggung tiap 1% di bawah target', h`<input class="input" style="${INPUT}" type="number" data-field="penalty_factor_idr" value="${f.penalty_factor_idr == null ? '' : f.penalty_factor_idr}" aria-label="Faktor Penalti Kontrak (Rp per 1%)" />`)}
      </div>
      <div style="margin-top:18px">
        ${sectHint('Periode Dikecualikan', 'Dari Maintenance Window aset ini.', 'Window yang menargetkan aset ini atau semua aset IT, dipotong pada batas periode kontrak. Jamnya dikurangkan dari jam terjadwal, dan downtime di dalamnya tidak dihitung.', ctx.navigate ? 'Kelola di Alert Rules →' : null)}
        ${excludedBlock}
      </div>
      <div style="margin-top:18px">
        ${sectHint('Dihitung dari Data Monitoring', 'Otomatis, tidak dapat diketik.', 'Jam terjadwal = panjang periode (tanggal selesai ikut dihitung) dikurangi periode dikecualikan. Qualified downtime = alert \u201Cperangkat tidak merespons\u201D di Alert Center untuk aset ini + kejadian downtime yang dicatat manual. Kelengkapan data = cakupan data monitoring pada periode.', null)}
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">
          ${calcBoxes.map(function (b) {
            return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:9px 11px">
              <div style="font-size:10.5px;color:var(--text-300)">${b[0]}</div>
              <div style="font-family:var(--font-mono);font-size:13.5px;font-weight:700;color:var(--text-100);margin-top:2px">${b[1]}</div>
              <div style="font-size:9.5px;color:var(--text-300);margin-top:3px;line-height:1.45">${b[2]}</div>
            </div>`;
          })}
        </div>
      </div>
      <div style="margin-top:18px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:12px 14px">
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">
          ${[
            ['Availability berjalan', pct(avail), 'var(--text-100)'],
            ['Proyeksi akhir periode', pct(proj), 'var(--text-100)'],
            ['Eksposur penalti', idr(pen), pen === 0 ? 'var(--up)' : 'var(--down)'],
          ].map(function (b) {
            return h`<div>
              <div style="font-size:10.5px;color:var(--text-300)">${b[0]}</div>
              <div style="font-family:var(--font-mono);font-size:14px;font-weight:700;color:${b[2]};margin-top:2px">${b[1]}</div>
            </div>`;
          })}
        </div>
        <div style="font-size:10px;color:var(--text-300);margin-top:9px;line-height:1.5">Metode proyeksi: ${SLA_PROJECTION_METHOD}. Periode ${shortDate(f.period_start)} sampai ${shortDate(f.period_end)}.</div>
      </div>
    </div>`;
  }
  function formFooter() {
    var dis = (st.busy || !String(formSt.form && formSt.form.service || '').trim()) ? h`disabled` : '';
    return h`<button type="button" class="btn-sm-outline" data-form-action="cancel" ${st.busy ? h`disabled` : ''}>Batal</button><button type="button" class="btn-sm-primary" data-form-action="save" ${dis}>${st.busy ? 'Menyimpan…' : formSt.isNew ? 'Simpan Kontrak' : 'Simpan Perubahan'}</button>`;
  }
  function refreshForm() {
    if (!formSt.handle || !formSt.form) return;
    var active = document.activeElement;
    var key = active && active.getAttribute ? active.getAttribute('data-field') || '' : '';
    formSt.handle.setBody(formBody());
    formSt.handle.setFooter(formFooter());
    if (formSt.handle.el && key) {
      var next = formSt.handle.el.querySelector('[data-field="' + key + '"]');
      if (next && next.focus) {
        try { next.focus(); if (next.setSelectionRange && typeof next.value === 'string') next.setSelectionRange(next.value.length, next.value.length); } catch (e) {}
      }
    }
  }
  function closeForm() {
    if (formSt.handle) { var m = formSt.handle; formSt.handle = null; try { m.close(); } catch (e) {} }
    formSt.form = null;
    formSt.editingId = null;
    formSt.formErr = '';
  }
  function openForm(isNew, contract) {
    closeForm();
    formSt.isNew = isNew;
    formSt.editingId = isNew ? null : contract.id;
    formSt.form = isNew ? Object.assign({}, EMPTY) : Object.assign({}, EMPTY, contract);
    formSt.formErr = '';
    formSt.handle = App.ui.modal.open({
      title: isNew ? 'Tambah Kontrak SLA' : 'Ubah Kontrak SLA',
      sub: 'IT Infrastructure',
      width: 600,
      body: formBody(),
      footer: formFooter(),
      onClose: function () {
        formSt.handle = null;
        if (!st.disposed) { formSt.form = null; formSt.editingId = null; formSt.formErr = ''; st.err = null; render(); }
      },
    });
    if (formSt.handle.el) {
      formSt.handle.el.addEventListener('click', onFormClick);
      formSt.handle.el.addEventListener('input', onFormInput);
    }
  }
  function onFormClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var act = t.closest('[data-form-action]');
    if (!act) return;
    var a = act.getAttribute('data-form-action');
    if (a === 'cancel') { if (!st.busy) closeForm(); }
    else if (a === 'save') saveForm();
    else if (a === 'manage-windows') {
      closeForm();
      if (ctx.navigate) ctx.navigate('alerts');
    }
  }
  function onFormInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var f = t.getAttribute('data-field');
    if (!f) return;
    var nf = Object.assign({}, formSt.form);
    nf[f] = t.value;
    formSt.form = nf;
    if (f === 'service') {
      if (formSt.handle) formSt.handle.setFooter(formFooter());
      return;
    }
    refreshForm();
  }

  // ---------- Render ----------
  function render() {
    if (st.disposed) return;
    var all = allContracts();
    var shown = st.riskOnly ? all.filter(function (c) { return !ready(c); }) : all;
    var incomplete = all.filter(function (c) { return !c.sufficient; }).length;
    var idx = assetByCode();
    var kpis = [
      { key: 'siap', label: 'Siap Dihitung', val: st.rows === null ? '—' : all.filter(ready).length, sub: 'Aset dan periode sudah diisi', color: 'var(--up)', c: 'c-up' },
      { key: 'belum', label: 'Belum Siap', val: st.rows === null ? '—' : all.filter(function (c) { return !ready(c); }).length, sub: 'Aset atau periode masih kosong', color: 'var(--warn)', c: 'c-warn' },
      { key: 'data', label: 'Data Belum Lengkap', val: st.rows === null ? '—' : incomplete, sub: 'Kelengkapan di bawah ' + SLA_COMPLETENESS_MIN + '%', color: 'var(--cyan)', c: 'c-cyan' },
      { key: 'tot', label: 'Total Kontrak', val: st.rows === null ? '—' : all.length, sub: 'Kontrak IT terdaftar', color: 'var(--text-100)', c: '' },
    ];
    var bodyRows;
    if (st.rows === null) {
      bodyRows = h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Memuat data…</td></tr>`;
    } else if (shown.length === 0) {
      bodyRows = h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">${all.length === 0 ? 'Belum ada kontrak — klik "Tambah Kontrak"' : 'Semua kontrak sudah siap dihitung.'}</td></tr>`;
    } else {
      bodyRows = shown.map(function (c) {
        var factor = c.penalty_factor_idr != null ? Number(c.penalty_factor_idr) : Number(c.penalty_per_tenth_idr || 0) * 10;
        var reg = c.scope_ref ? idx[c.scope_ref] : null;
        var kurang = [];
        if (!c.scope_ref) kurang.push('aset');
        if (!c.period_start || !c.period_end) kurang.push('periode');
        var exclSoft;
        if (c.excluded_source === 'window') exclSoft = (c.excluded_periods ? c.excluded_periods.length : 0) + ' maintenance window';
        else if (c.excluded_source === 'legacy') exclSoft = 'angka lama · tanpa rincian';
        else if (c.excluded_source === 'none') exclSoft = 'tidak ada';
        else exclSoft = '';
        return h`<tr>
          <td><span style="font-weight:500;color:var(--text-100)">${c.service}</span></td>
          <td style="font-size:11.5px;color:var(--text-300)">
            ${c.scope_ref ? h`<div style="color:var(--text-200)">${reg ? reg.name : c.scope_ref}</div><div style="font-family:var(--font-mono);font-size:10px;color:${reg ? 'var(--text-300)' : 'var(--warn)'}">${c.scope_ref}${reg ? '' : ' · tidak ada di registry'}</div>` : h`<span style="font-style:italic;color:var(--warn)">belum ditentukan</span>`}
          </td>
          <td style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">
            ${c.period_start ? h`${shortDate(c.period_start)}<div>s.d. ${shortDate(c.period_end)}</div>` : '—'}
          </td>
          <td style="font-family:var(--font-mono);font-size:11.5px">${pct(c.target_pct)}</td>
          <td style="font-family:var(--font-mono);font-size:11px">${idrShort(factor)}<div style="font-size:9.5px;color:var(--text-300)">per 1%</div></td>
          <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">
            ${c.excluded_hours == null ? '—' : jamTxt(c.excluded_hours)}
            <div style="font-size:9.5px;color:${c.excluded_source === 'legacy' ? 'var(--warn)' : 'var(--text-300)'}">${exclSoft}</div>
          </td>
          <td style="font-size:11px">
            ${c.data_completeness_pct == null ? h`<span style="color:var(--text-300);font-style:italic">belum diukur</span>` : h`<span class="badge ${c.sufficient ? 'badge-up' : 'badge-warn'}">${Number(c.data_completeness_pct).toFixed(0)}%</span>`}
          </td>
          <td style="font-size:11px">
            ${kurang.length ? h`<span class="badge badge-warn" title="Lengkapi ${kurang.join(' & ')}">belum siap · ${kurang.join(' & ')}</span>` : h`<span class="badge badge-up">siap dihitung</span>`}
          </td>
          <td><div style="display:flex;gap:4px">
            <button type="button" class="btn-sm-outline" data-action="edit" data-id="${c.id}">${icon('Pencil', 11)} Edit</button>
            <button type="button" class="btn-sm-ghost" aria-label="Hapus ${c.service}" data-action="delete" data-id="${c.id}" style="padding:3px 7px;color:var(--down)">${icon('Trash2', 12)}</button>
          </div></td>
        </tr>`;
      });
    }
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Kontrak SLA — IT Infrastructure</h1>
          <div class="page-sub">Janji availability yang kita berikan per aset IT — sumber Eksposur Penalti SLA di Dashboard Finansial IT · ${tenantName || ''}</div>
        </div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-sm-outline" data-action="refresh">${icon('RefreshCw', 13)} Refresh</button>
          <button type="button" class="btn-sm-primary" data-action="new">${icon('Plus', 13)} Tambah Kontrak</button>
        </div>
      </div>
      ${st.err ? h`<div class="card" style="border-color:var(--down);color:var(--down);font-size:12px;margin-bottom:14px;padding:15px">${st.err}</div>` : ''}
      <div class="g4 mb-4">
        ${kpis.map(function (k) {
          var pick = k.key === 'belum';
          return h`<div class="kpi ${k.c}" ${pick ? h`role="button" tabindex="0" aria-label="Saring kontrak yang belum siap dihitung" data-action="toggle-risk"` : ''} style="cursor:${pick ? 'pointer' : 'default'};box-shadow:${pick && st.riskOnly ? 'inset 0 0 0 2px var(--warn)' : 'none'}">
            <div class="kpi-label">${k.label}</div>
            <div class="kpi-value" style="color:${k.color}">${k.val}</div>
            <div class="kpi-sub">${k.sub}</div>
            ${icon('FileText', 40, { class: 'kpi-icon' })}
          </div>`;
        })}
      </div>
      <div class="card" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <div>
            <span class="sect-lbl">Daftar Kontrak</span>
            <div style="font-size:10.5px;color:var(--text-300);margin-top:2px;line-height:1.55">
              Availability = (jam terjadwal − qualified downtime) ÷ jam terjadwal. Jam terjadwal sudah dikurangi periode dikecualikan (Maintenance Window). Metode proyeksi: ${String(SLA_PROJECTION_METHOD).toLowerCase()}.
            </div>
          </div>
          ${st.riskOnly ? h`<button type="button" class="btn-sm-ghost" style="font-size:11px" data-action="toggle-risk">Filter: belum siap · Reset ✕</button>` : ''}
        </div>
        <div style="overflow-x:auto">
          <div class="table-container"><table class="table dtable">
            <thead><tr>
              <th>Layanan</th><th>Aset</th><th>Periode</th><th>Target</th>
              <th>Faktor Penalti</th><th>Dikecualikan</th><th>Kelengkapan Data</th>
              <th>Kesiapan Hitung</th><th></th>
            </tr></thead>
            <tbody>${bodyRows}</tbody>
          </table></div>
        </div>
      </div>
      <div style="display:flex;gap:8px;align-items:flex-start;margin-top:12px;font-size:10.5px;color:var(--text-300);line-height:1.6">
        ${icon('Info', 13, { style: 'color:var(--cyan);flex-shrink:0;margin-top:1px' })}
        <span>Halaman ini hanya untuk mendaftarkan kontrak. Availability, proyeksi, eksposur penalti, dan tingkat risiko dihitung dari data monitoring dan ditampilkan di Dashboard Finansial IT — tidak ada satu pun yang boleh diketik di sini. Kontrak baru bisa dihitung setelah Aset dan Periode diisi; selama kelengkapan datanya di bawah ${SLA_COMPLETENESS_MIN}%, angkanya bersifat indikatif dan belum layak dipakai menagih atau membayar denda.</span>
      </div>
    </div>`);
  }

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var node = t.closest('[data-action="refresh"]');
    if (node) { load(); return; }
    node = t.closest('[data-action="new"]');
    if (node) { st.err = null; openForm(true, null); return; }
    node = t.closest('[data-action="toggle-risk"]');
    if (node) { st.riskOnly = !st.riskOnly; render(); return; }
    node = t.closest('[data-action="edit"]');
    if (node) {
      st.err = null;
      var id = node.getAttribute('data-id');
      var hit = null;
      (st.rows || []).forEach(function (r) { if (String(r.id) === String(id)) hit = r; });
      if (hit) openForm(false, hit);
      return;
    }
    node = t.closest('[data-action="delete"]');
    if (node) { askDelete(node.getAttribute('data-id')); return; }
  }
  function onKeydown(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var node = t.closest('[data-action="toggle-risk"]');
    if (node) { e.preventDefault(); st.riskOnly = !st.riskOnly; render(); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeydown);
  load();
  loadInputs();
  render();

  return function cleanup() {
    st.disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKeydown);
    closeForm();
  };
});
