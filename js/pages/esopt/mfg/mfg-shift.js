// Manufacturing · Shift Report — port of HEAD:src/screens/MfgShiftReport.jsx.
// No libs (seed data in page, as in React).
App.page('mfg-shift', function (el, ctx) {
  var h = App.h, icon = App.icon;
  var SHIFTS = ['Shift 1 (07–15)', 'Shift 2 (15–23)', 'Shift 3 (23–07)'];
  var LINES = ['Extrusion A', 'Injection B', 'Machining C', 'Packaging D', 'Welding E'];
  var REASONS = ['—', 'Ganti material', 'Setup/changeover', 'Jam material', 'Menunggu QC', 'Breakdown'];
  var SEED = [
    { id: 1, date: '2026-07-28', shift: 'Shift 1 (07–15)', line: 'Injection B', operator: 'Rudi H.', good: 38900, reject: 214, rework: 96, scrap: 42, reason: 'Jam material' },
    { id: 2, date: '2026-07-28', shift: 'Shift 1 (07–15)', line: 'Extrusion A', operator: 'Siti R.', good: 16240, reject: 180, rework: 60, scrap: 22, reason: 'Setup/changeover' }
  ];
  function emptyForm() { return { date: '2026-07-29', shift: SHIFTS[0], line: LINES[0], operator: '', good: '', reject: '', rework: '', scrap: '', reason: REASONS[0] }; }
  var st = { rows: SEED.slice(), form: emptyForm(), saved: false, confirm: false };
  var timer = null, disposed = false;
  function num(v) { return Number(v) || 0; }
  function fpy(r) { var tot = r.good + r.reject + r.rework + r.scrap; return tot ? (r.good / tot * 100).toFixed(1) : '—'; }
  function field(label, control) {
    return h`<label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control}</label>`;
  }
  function inp(key, attrs, val, ph) { return h`<input class="input" data-sf="${key}" ${App.raw(attrs || '')} placeholder="${ph || ''}" value="${val == null ? '' : val}"/>`; }
  function sel(key, val, opts) { return h`<select class="select w-full" data-sf="${key}" style="cursor:pointer">${opts.map(function (o) { return h`<option value="${o}"${o === val ? ' selected' : ''}>${o}</option>`; })}</select>`; }
  function render() {
    var f = st.form;
    var valid = f.operator.trim() && f.good !== '';
    var formFpy = fpy({ good: num(f.good), reject: num(f.reject), rework: num(f.rework), scrap: num(f.scrap) });
    var confirmHtml = '';
    if (st.confirm) {
      confirmHtml = h`<div data-action="shift-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center;padding:20px">
        <div role="dialog" aria-modal="true" aria-label="Konfirmasi kirim laporan shift" style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:480px;max-width:94vw;box-shadow:0 24px 64px rgba(0,0,0,.5)">
          <div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:15px;font-weight:700;color:var(--text-100);display:flex;align-items:center;gap:8px">${icon('Send', 15, { style: 'color:var(--cyan)' })} Konfirmasi Laporan Shift</h2><button type="button" class="btn-sm-ghost" aria-label="Tutup" data-action="shift-close">${icon('X', 14)}</button></div>
          <div style="padding:18px 20px">
            <div style="font-size:11.5px;color:var(--text-300);margin-bottom:12px">Periksa ringkasan sebelum dikirim:</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 18px">
              ${[['Tanggal', f.date], ['Shift', f.shift], ['Line', f.line], ['Operator', f.operator], ['Alasan berhenti', f.reason]].map(function (kv) { return h`<div style="display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid var(--border-dim);padding-bottom:6px"><span style="font-size:11.5px;color:var(--text-300)">${kv[0]}</span><span style="font-size:12px;color:var(--text-100);text-align:right">${kv[1] || '—'}</span></div>`; })}
            </div>
            <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:14px">
              ${[['Good', num(f.good), 'var(--up)'], ['Reject', num(f.reject), 'var(--down)'], ['Rework', num(f.rework), 'var(--warn)'], ['Scrap', num(f.scrap), 'var(--down)'], ['FPY', formFpy + '%', 'var(--cyan)']].map(function (kv) { return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:7px;padding:8px 6px;text-align:center"><div style="font-size:9.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.04em">${kv[0]}</div><div style="font-family:var(--font-mono);font-size:14px;font-weight:700;color:${kv[2]}">${typeof kv[1] === 'number' ? kv[1].toLocaleString('id-ID') : kv[1]}</div></div>`; })}
            </div>
          </div>
          <div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn-sm-outline" data-action="shift-close">Batal</button><button type="button" class="btn-sm-primary" data-action="shift-submit">${icon('Send', 13)} Kirim</button></div>
        </div></div>`;
    }
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Manufacturing · Shift Report</h1><div class="page-sub">Input manual operator — output produksi &amp; jumlah cacat per shift</div></div></div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:6px">${icon('ClipboardList', 13, { style: 'color:var(--cyan)' })} Lapor Hasil Shift</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:14px">
          ${field('Tanggal', inp('date', 'type="date"', f.date))}
          ${field('Shift', sel('shift', f.shift, SHIFTS))}
          ${field('Line', sel('line', f.line, LINES))}
          ${field('Operator', inp('operator', '', f.operator, 'Nama operator'))}
          ${field('Output Good (pcs)', inp('good', 'type="number"', f.good, '0'))}
          ${field('Reject (pcs)', inp('reject', 'type="number"', f.reject, '0'))}
          ${field('Rework (pcs)', inp('rework', 'type="number"', f.rework, '0'))}
          ${field('Scrap (pcs)', inp('scrap', 'type="number"', f.scrap, '0'))}
          <div style="grid-column:span 2">${field('Alasan berhenti utama', sel('reason', f.reason, REASONS))}</div>
        </div>
        <div style="display:flex;align-items:center;gap:12px"><button type="button" class="btn-sm-primary" data-action="shift-open-confirm"${valid ? '' : ' disabled'}>${icon('Send', 13)} Kirim Laporan Shift</button>${st.saved ? h`<span style="font-size:11.5px;color:var(--up);display:flex;align-items:center;gap:5px">${icon('Check', 13)} Laporan terkirim</span>` : ''}<span style="margin-left:auto;font-size:10.5px;color:var(--text-300);font-style:italic">Quality counts = input manual (MVP); auto-detection = fase lanjut.</span></div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Laporan Shift Masuk</span></div>
        <div class="table-container"><table class="table dtable"><thead><tr><th>Tanggal</th><th>Shift</th><th>Line</th><th>Operator</th><th>Good</th><th>Reject</th><th>Rework</th><th>Scrap</th><th>FPY</th><th>Alasan</th></tr></thead><tbody>
        ${st.rows.map(function (r) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${r.date}</td><td style="font-size:11.5px;color:var(--text-200)">${r.shift}</td><td style="font-size:12px;color:var(--text-100)">${r.line}</td><td style="font-size:12px;color:var(--text-200)">${r.operator}</td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--up)">${r.good.toLocaleString('id-ID')}</td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--down)">${r.reject}</td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--warn)">${r.rework}</td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--down)">${r.scrap}</td><td style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${fpy(r)}%</td><td style="font-size:11px;color:var(--text-300)">${r.reason}</td></tr>`; })}
        </tbody></table></div>
      </div>
      ${confirmHtml}</div>`);
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'shift-backdrop') { if (e.target === t) { st.confirm = false; render(); } }
    else if (act === 'shift-open-confirm') { st.confirm = true; render(); }
    else if (act === 'shift-close') { st.confirm = false; render(); }
    else if (act === 'shift-submit') {
      var f = st.form;
      if (!(f.operator.trim() && f.good !== '')) return;
      st.rows = [{ id: Date.now(), date: f.date, shift: f.shift, line: f.line, operator: f.operator, good: num(f.good), reject: num(f.reject), rework: num(f.rework), scrap: num(f.scrap), reason: f.reason }].concat(st.rows);
      st.form = emptyForm(); st.confirm = false; st.saved = true;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { if (!disposed) { st.saved = false; render(); } }, 2500);
      render();
    }
  }
  function onInput(e) {
    var c = e.target, k = c && c.getAttribute ? c.getAttribute('data-sf') : null; if (!k) return;
    st.form[k] = c.value;
    if (k === 'operator' || k === 'good') { var b = el.querySelector('[data-action="shift-open-confirm"]'); if (b) b.disabled = !(st.form.operator.trim() && st.form.good !== ''); }
  }
  function onChange(e) {
    var c = e.target, k = c && c.getAttribute ? c.getAttribute('data-sf') : null; if (!k) return;
    st.form[k] = c.value; render();
  }
  el.addEventListener('click', onClick); el.addEventListener('input', onInput); el.addEventListener('change', onChange);
  render();
  return function cleanup() {
    disposed = true;
    if (timer) clearTimeout(timer);
    el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); el.removeEventListener('change', onChange);
  };
});
