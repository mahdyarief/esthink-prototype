// COA Mapping — port of HEAD:BusinessHealth.jsx (BhCoaMapping)
// Lib: lib/esthinkExpansion.js.
App.page('esthink-x-bh-coa', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  var CATS = ['Pendapatan', 'HPP', 'Beban SDM', 'Beban Utilitas', 'Beban Operasional Lain', 'Pendapatan Lain-lain', 'Aset Lancar', 'Liabilitas Jangka Pendek'];
  var rows = X.COA_MAP.map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; }); return o; });

  function statusMeta(s) {
    if (s === 'mapped') return ['var(--up)', 'Terpetakan'];
    if (s === 'exception') return ['var(--warn)', 'Exception'];
    return ['var(--down)', 'Belum'];
  }
  function render() {
    if (disposed) return;
    var issues = rows.filter(function (r) { return r.status !== 'mapped'; }).length;
    var body = h`
      ${ui.inlineNotice({ tone: issues ? 'warn' : 'info', body: issues ? (issues + ' akun belum dipetakan atau berstatus exception. Angka Business Health ditandai "sebagian" sampai semua akun terpetakan.') : 'Semua akun sudah dipetakan.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px;margin-top:14px">
        ${rows.map(function (r, i) {
          var meta = statusMeta(r.status);
          return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${meta[0]}">
            <div style="display:flex;justify-content:space-between">
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${r.code}</span>
              <span style="font-size:10px;font-weight:700;text-transform:uppercase;color:${meta[0]}">${meta[1]}</span>
            </div>
            <div style="font-size:12.5px;font-weight:600;margin:4px 0 8px">${r.name}</div>
            <select aria-label="Kategori ${r.name}" data-coa-index="${i}" class="select" style="width:100%">
              <option value="">— pilih kategori laporan —</option>
              ${CATS.map(function (c) { return h`<option${r.category === c ? ' selected' : ''}>${c}</option>`; })}
            </select>
            <div style="font-size:10.5px;color:var(--text-300);margin-top:6px">Versi ${r.version}</div>
          </div>`;
        })}
      </div>`;
    el.innerHTML = String(ui.esthinkPage({ title: 'COA Mapping', domain: 'Business Health', subtitle: 'Memetakan akun sumber ke kategori laporan Business Health · versi pemetaan v3', body: body }));
  }
  function onChange(e) {
    if (!e.target.closest) return;
    var sel = e.target.closest('[data-coa-index]');
    if (!sel) return;
    var i = Number(sel.getAttribute('data-coa-index'));
    rows[i].category = sel.value;
    rows[i].status = sel.value ? 'mapped' : 'unmapped';
    render();
  }
  el.addEventListener('change', onChange); render();
  return function () { disposed = true; el.removeEventListener('change', onChange); };
});
