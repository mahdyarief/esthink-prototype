// Healthcare · Kalibrasi, PM & Biaya — port of HEAD:src/screens/HcMaintenance.jsx.
// Libs: lib/hcOps.js (Maintenance, Costs, COST_CATS, nextDueOf, daysUntil, calibrationCompliance, loadReadiness, hcThreshold, today), lib/hcAssets.js.
App.page('hc-maintenance', async function (el, ctx) {
  var h = App.h, icon = App.icon, ui = App.ui;
  var HO, HA;
  try {
    var loaded = await Promise.all([App.lib('lib/hcOps.js'), App.lib('lib/hcAssets.js')]);
    HO = loaded[0]; HA = loaded[1];
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var TYPES = ['Kalibrasi', 'PM', 'Uji Keselamatan Listrik', 'Korektif'];
  var RESULTS = ['Lulus', 'Gagal', 'Dalam Proses'];
  var EMPTY = { assetCode: '', type: 'Kalibrasi', date: HO.today(), intervalMo: '12', provider: '', result: 'Lulus', certNo: '', cost: '', source: 'Input manual' };
  var EMPTY_COST = { assetCode: '', cat: 'Sewa', amount: '', date: HO.today(), note: '', source: 'Input manual' };
  var st = { rows: HO.Maintenance.load(tenantId), costs: HO.Costs.load(tenantId), form: null, costForm: null };
  var modalHandle = null;
  var uidInput = 0;
  function medical() { return HA.loadHcAssets(tenantId).filter(function (a) { return !HA.isFacility(a); }); }
  function nameOf(c) { var a = null; HA.loadHcAssets(tenantId).forEach(function (x) { if (x.code === c) a = x; }); return a ? a.name : c; }
  function rp(n) { return 'Rp ' + (Number(n) || 0).toLocaleString('id-ID'); }
  function field(label, control, wide) {
    var id = 'hcmaint-field-' + (++uidInput);
    return h`<label for="${id}" style="display:flex;flex-direction:column;gap:6px;${wide ? 'grid-column:1 / -1;' : ''}"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control(id)}</label>`;
  }
  function resiBody() {
    var f = st.form;
    var med = medical();
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${field('Alat', function (id) { return h`<select id="${id}" class="select w-full" data-hcmaint-form="assetCode">${med.map(function (a) { return h`<option value="${a.code}"${a.code === f.assetCode ? ' selected' : ''}>${a.code} · ${a.name}</option>`; })}</select>`; })}
      ${field('Jenis', function (id) { return h`<select id="${id}" class="select w-full" data-hcmaint-form="type">${TYPES.map(function (t) { return h`<option${t === f.type ? ' selected' : ''}>${t}</option>`; })}</select>`; })}
      ${field('Tanggal Pelaksanaan', function (id) { return h`<input id="${id}" class="input" data-hcmaint-form="date" type="date" value="${f.date}"/>`; })}
      ${field('Interval (bulan)', function (id) { return h`<input id="${id}" class="input" data-hcmaint-form="intervalMo" type="number" min="0" value="${f.intervalMo}"/>`; })}
      ${field('Penyedia', function (id) { return h`<input id="${id}" class="input" data-hcmaint-form="provider" placeholder="cth. BPAFK / vendor / internal" value="${f.provider}"/>`; })}
      ${field('Hasil', function (id) { return h`<select id="${id}" class="select w-full" data-hcmaint-form="result">${RESULTS.map(function (t) { return h`<option${t === f.result ? ' selected' : ''}>${t}</option>`; })}</select>`; })}
      ${field('No. Sertifikat', function (id) { return h`<input id="${id}" class="input" data-hcmaint-form="certNo" value="${f.certNo}"/>`; })}
      ${field('Biaya (Rp)', function (id) { return h`<input id="${id}" class="input" data-hcmaint-form="cost" type="number" min="0" value="${f.cost}"/>`; })}
      ${field('Sumber', function (id) { return h`<select id="${id}" class="select w-full" data-hcmaint-form="source"><option${f.source === 'Input manual' ? ' selected' : ''}>Input manual</option><option${f.source === 'Impor file' ? ' selected' : ''}>Impor file</option></select>`; }, true)}
    </div>`;
  }
  function costBody() {
    var f = st.costForm;
    var med = medical();
    return h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${field('Alat', function (id) { return h`<select id="${id}" class="select w-full" data-hcmaint-cost="assetCode">${med.map(function (a) { return h`<option value="${a.code}"${a.code === f.assetCode ? ' selected' : ''}>${a.code} · ${a.name}</option>`; })}</select>`; })}
      ${field('Kategori', function (id) { return h`<select id="${id}" class="select w-full" data-hcmaint-cost="cat">${HO.COST_CATS.map(function (t) { return h`<option${t === f.cat ? ' selected' : ''}>${t}</option>`; })}</select>`; })}
      ${field('Nilai (Rp)', function (id) { return h`<input id="${id}" class="input" data-hcmaint-cost="amount" type="number" min="0" value="${f.amount}"/>`; })}
      ${field('Tanggal', function (id) { return h`<input id="${id}" class="input" data-hcmaint-cost="date" type="date" value="${f.date}"/>`; })}
      ${field('Catatan', function (id) { return h`<input id="${id}" class="input" data-hcmaint-cost="note" value="${f.note}"/>`; })}
      ${field('Sumber', function (id) { return h`<select id="${id}" class="select w-full" data-hcmaint-cost="source"><option${f.source === 'Input manual' ? ' selected' : ''}>Input manual</option><option${f.source === 'Impor file' ? ' selected' : ''}>Impor file</option></select>`; })}
    </div>`;
  }
  function modalFooter(can) {
    return h`<button type="button" class="btn-sm-outline" data-hcmaint-cancel>Batal</button><button type="button" class="btn-sm"${can ? '' : ' disabled'} data-hcmaint-save>Simpan</button>`;
  }
  function closeModal() { if (modalHandle) { var hd = modalHandle; modalHandle = null; hd.close(true); } }
  function openResult() {
    var m = medical();
    st.form = Object.assign({}, EMPTY, { assetCode: m[0] ? m[0].code : '', intervalMo: String(HO.hcThreshold(tenantId, 'calIntervalMo')) });
    modalHandle = ui.modal.open({ title: 'Catat Hasil Kalibrasi / PM', body: resiBody(), footer: modalFooter(!!(st.form.assetCode && st.form.date)), width: 560, onClose: function () { modalHandle = null; st.form = null; } });
    wireModal('res');
  }
  function openCost() {
    var m = medical();
    st.costForm = Object.assign({}, EMPTY_COST, { assetCode: m[0] ? m[0].code : '' });
    modalHandle = ui.modal.open({ title: 'Tambah Biaya Alat', body: costBody(), footer: modalFooter(!!(st.costForm.assetCode && Number(st.costForm.amount) > 0)), width: 560, onClose: function () { modalHandle = null; st.costForm = null; } });
    wireModal('cost');
  }
  function wireModal(kind) {
    var hd = modalHandle; if (!hd) return;
    hd.el.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-hcmaint-cancel]')) { closeModal(); return; }
      if (e.target.closest && e.target.closest('[data-hcmaint-save]')) {
        if (kind === 'res') save();
        else saveCost();
      }
    });
    hd.el.addEventListener('input', function (e) {
      var t = e.target;
      var ff = t.getAttribute && t.getAttribute('data-hcmaint-form');
      if (ff && st.form) { st.form[ff] = t.value; if (modalHandle) modalHandle.setFooter(modalFooter(!!(st.form.assetCode && st.form.date))); return; }
      var cf = t.getAttribute && t.getAttribute('data-hcmaint-cost');
      if (cf && st.costForm) { st.costForm[cf] = t.value; if (modalHandle) modalHandle.setFooter(modalFooter(!!(st.costForm.assetCode && Number(st.costForm.amount) > 0))); }
    });
  }
  function save() {
    if (!st.form.assetCode || !st.form.date) return;
    st.rows = HO.Maintenance.add(tenantId, Object.assign({}, st.form, { cost: Number(st.form.cost) || 0, by: 'Biomedis' }));
    st.form = null;
    closeModal();
    render();
  }
  function saveCost() {
    if (!st.costForm.assetCode || !Number(st.costForm.amount)) return;
    st.costs = HO.Costs.add(tenantId, Object.assign({}, st.costForm, { amount: Number(st.costForm.amount), by: 'Keuangan RS' }));
    st.costForm = null;
    closeModal();
    render();
  }
  function stateOf(r, calDue) {
    if (r.result === 'Gagal') return ['Gagal, karantina', 'badge-critical'];
    if (r.result === 'Dalam Proses') return ['Dalam proses', 'badge-info'];
    var d = HO.daysUntil(HO.nextDueOf(r));
    if (d == null) return ['Selesai', 'badge-up'];
    if (d < 0) return ['Terlambat ' + (-d) + ' hari', 'badge-critical'];
    if (d <= calDue) return [d + ' hari lagi', 'badge-warn'];
    return [d + ' hari lagi', 'badge-up'];
  }
  function render() {
    var list = HO.loadReadiness(tenantId);
    var calDue = HO.hcThreshold(tenantId, 'calDueDays');
    var compliance = HO.calibrationCompliance(tenantId, list);
    var reduce = {};
    st.rows.forEach(function (r) {
      var k = r.assetCode + '|' + r.type;
      if (!reduce[k] || String(r.date) > String(reduce[k].date)) reduce[k] = r;
    });
    var latest = Object.keys(reduce).map(function (k) { return reduce[k]; }).sort(function (a, b) {
      var da = HO.daysUntil(HO.nextDueOf(a)), db = HO.daysUntil(HO.nextDueOf(b));
      return (da == null ? 9999 : da) - (db == null ? 9999 : db);
    });
    function dueVal(r) { var d = HO.daysUntil(HO.nextDueOf(r)); return d == null ? null : d; }
    var late = latest.filter(function (r) { return r.intervalMo && dueVal(r) != null && dueVal(r) < 0; }).length;
    var soon = latest.filter(function (r) { var d = dueVal(r); return r.intervalMo && d != null && d >= 0 && d <= calDue; }).length;
    var failed = latest.filter(function (r) { return r.result === 'Gagal'; }).length;
    var kpis = [
      { l: 'Calibration Compliance', v: compliance == null ? 'N/A' : compliance + '%', c: compliance >= 100 ? 'var(--up)' : 'var(--warn)', ic: 'ShieldCheck' },
      { l: 'Terlambat', v: String(late), c: late ? 'var(--down)' : 'var(--up)', ic: 'AlertTriangle' },
      { l: 'Jatuh tempo ≤ ' + calDue + ' hari', v: String(soon), c: soon ? 'var(--warn)' : 'var(--up)', ic: 'CalendarClock' },
      { l: 'Gagal / Karantina', v: String(failed), c: failed ? 'var(--down)' : 'var(--up)', ic: 'AlertTriangle' }
    ];
    var calcByCode = {};
    list.forEach(function (a) { calcByCode[a.code] = a.calc; });
    var sortedCosts = st.costs.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div><h1 class="page-title">Healthcare · Kalibrasi, PM &amp; Biaya</h1><div class="page-sub">Hasil pekerjaan yang menentukan readiness alat dan biaya operasional</div></div>
        <button type="button" class="btn-sm-primary" data-action="open-result">${icon('Plus', 13)} Catat Hasil</button>
      </div>
      <div class="g4 mb-4">${kpis.map(function (k) { return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c}">${k.v}</div>${icon(k.ic, 40, { class: 'kpi-icon' })}</div>`; })}</div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Status Kalibrasi &amp; PM per Alat</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Alat</th><th>Jenis</th><th>Terakhir</th><th>Berikutnya</th><th>Penyedia</th><th>Hasil</th><th>Sertifikat</th><th>Status</th><th>Readiness Alat</th><th>Sumber</th></tr></thead>
          <tbody>${latest.length === 0 ? h`<tr><td colspan="10" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada catatan</td></tr>` : latest.map(function (r) {
            var so = stateOf(r, calDue);
            var calc = calcByCode[r.assetCode];
            return h`<tr>
              <td><div style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${r.assetCode}</div><div style="font-size:11px;color:var(--text-300)">${nameOf(r.assetCode)}</div></td>
              <td style="font-size:12px">${r.type}</td>
              <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${r.date}</td>
              <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${HO.nextDueOf(r) || '—'}</td>
              <td style="font-size:11.5px;color:var(--text-200)">${r.provider || '—'}</td>
              <td style="font-size:11.5px;color:${r.result === 'Gagal' ? 'var(--down)' : 'var(--text-200)'}">${r.result}</td>
              <td style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-300)">${r.certNo || '—'}</td>
              <td><span class="badge ${so[1]}" style="font-size:9px">${so[0]}</span></td>
              <td>${calc ? h`<span class="badge ${HA.readinessBadge(calc.state)}" style="font-size:9px" title="${calc.reasons.join('; ')}">${HA.readinessLabel(calc.state)}</span>` : '—'}</td>
              <td style="font-size:10.5px;color:var(--text-300)">${r.source}</td>
            </tr>`;
          })}</tbody>
        </table></div></div>
        <div style="padding:0 16px 12px">${ui.sourceNote(h`input Biomedis atau vendor kalibrasi. Hasil Gagal otomatis mengarantina alat sampai ada hasil Lulus yang baru.`)}</div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:8px">
          ${icon('Wallet', 13, { style: 'color:var(--cyan)' })}<span class="sect-lbl">Catatan Biaya Alat</span>
          <button type="button" class="btn-sm-primary" style="margin-left:auto" data-action="open-cost">${icon('Plus', 13)} Tambah Biaya</button>
        </div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>Tanggal</th><th>Alat</th><th>Kategori</th><th>Nilai</th><th>Catatan</th><th>Sumber</th><th>Aksi</th></tr></thead>
          <tbody>${sortedCosts.length === 0 ? h`<tr><td colspan="7" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada biaya</td></tr>` : sortedCosts.map(function (c) {
            return h`<tr>
              <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${c.date}</td>
              <td style="font-size:12px">${c.assetCode} · ${nameOf(c.assetCode)}</td>
              <td style="font-size:12px">${c.cat}</td>
              <td style="font-family:var(--font-mono);font-size:11.5px">${rp(c.amount)}</td>
              <td style="font-size:11.5px;color:var(--text-300)">${c.note || '—'}</td>
              <td style="font-size:10.5px;color:var(--text-300)">${c.source}</td>
              <td><button type="button" class="btn-sm-ghost" aria-label="Hapus biaya ${c.assetCode}" data-action="delete-cost" data-id="${c.id}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button></td>
            </tr>`;
          })}</tbody>
        </table></div>
        <div style="padding:0 16px 12px">${ui.sourceNote(h`input Keuangan RS atau impor ERP. Dipakai Dashboard Finansial Healthcare. Biaya kalibrasi dan PM di tabel atas ikut dihitung.`)}</div>
      </div>
    </div>`);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'open-result') openResult();
    else if (act === 'open-cost') openCost();
    else if (act === 'delete-cost') { st.costs = HO.Costs.remove(tenantId, t.getAttribute('data-id')); render(); }
  }
  el.addEventListener('click', onClick);
  render();
  return function () {
    el.removeEventListener('click', onClick);
    closeModal();
  };
});
