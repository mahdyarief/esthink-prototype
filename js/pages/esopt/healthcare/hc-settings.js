// Healthcare · Konfigurasi — port of HEAD:src/screens/HcSettings.jsx.
// Lib: lib/hcOps.js (HC_THRESHOLDS, PRODUCT_DEFAULT_VERSION, READINESS_TEMPLATES, ROOM_TEMPLATES, CRITERIA, load/save overrides).
App.page('hc-settings', async function (el, ctx) {
  var h = App.h, icon = App.icon, ui = App.ui;
  var HO;
  try {
    HO = await App.lib('lib/hcOps.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var st = { ov: HO.loadHcOverrides(tenantId), tplOv: HO.loadTemplateOverrides(tenantId) };
  function tplOf(t) { return st.tplOv[t.type] || t.crit; }
  function sumOf(t) { return tplOf(t).reduce(function (s, c) { return s + Number(c[1]); }, 0); }
  function setThreshold(k, v) {
    var next = Object.assign({}, st.ov);
    if (v === '') { delete next[k]; } else { next[k] = v; }
    st.ov = next;
    HO.saveHcOverrides(tenantId, next);
    render();
  }
  function setTpl(t, i, patch) {
    var crit = tplOf(t).map(function (c, j) { return j === i ? [c[0], patch.w != null ? patch.w : c[1], patch.c != null ? patch.c : c[2]] : c; });
    var next = Object.assign({}, st.tplOv);
    next[t.type] = crit;
    st.tplOv = next;
    HO.saveTemplateOverrides(tenantId, next);
    render();
  }
  function resetTpl(t) {
    var next = Object.assign({}, st.tplOv);
    delete next[t.type];
    st.tplOv = next;
    HO.saveTemplateOverrides(tenantId, next);
    render();
  }
  function render() {
    var ov = st.ov;
    el.innerHTML = String(h`<div>
      <div class="page-hdr">
        <h1 class="page-title">Healthcare · Konfigurasi</h1>
        <div class="page-sub">${HO.PRODUCT_DEFAULT_VERSION}. Kosongkan nilai RS untuk kembali memakai default produk.</div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:8px">
          ${icon('Sliders', 13, { style: 'color:var(--cyan)' })}<span class="sect-lbl">Threshold Operasional</span>
        </div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>Ref</th><th>Threshold</th><th>Default Produk</th><th>Nilai RS Ini</th><th>Berlaku</th></tr></thead>
          <tbody>${HO.HC_THRESHOLDS.map(function (t) {
            var custom = ov[t.k] !== undefined;
            return h`<tr>
              <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${t.ref}</td>
              <td style="font-size:12px">${t.label}</td>
              <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-200)">${t.def} ${t.unit}</td>
              <td style="width:130px"><input class="input" aria-label="Nilai RS: ${t.label}" style="padding:5px 8px;font-size:12px" type="number" min="0" placeholder="${String(t.def)}" data-hcset-threshold="${t.k}" value="${ov[t.k] != null ? ov[t.k] : ''}"/></td>
              <td><span class="badge ${custom ? 'badge-warn' : 'badge-info'}" style="font-size:9px">${custom ? 'Nilai RS' : 'Default produk'}</span></td>
            </tr>`;
          })}</tbody>
        </table></div>
      </div>
      <div class="card p-[15px] gap-0" style="margin-bottom:16px">
        <div class="sect-lbl mb-3" style="display:flex;align-items:center;gap:8px">${icon('ClipboardCheck', 13, { style: 'color:var(--cyan)' })} Template Readiness per Tipe Alat (bobot total harus 100)</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(320px, 1fr));gap:12px">
          ${HO.READINESS_TEMPLATES.map(function (t) {
            var sum = sumOf(t), custom = !!st.tplOv[t.type];
            return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:8px;padding:10px 12px">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
                <span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${t.type}</span>
                <span class="badge ${custom ? 'badge-warn' : 'badge-info'}" style="font-size:9px">${custom ? 'Nilai RS' : 'Default produk'}</span>
                <span style="margin-left:auto;font-family:var(--font-mono);font-size:11px;color:${sum === 100 ? 'var(--up)' : 'var(--down)'}">Σ ${sum}</span>
                ${custom ? h`<button type="button" class="btn-sm-ghost" title="Kembali ke default produk" aria-label="Reset ${t.type}" data-action="reset-template" data-type="${t.type}" style="padding:2px 6px">${icon('RotateCcw', 11)}</button>` : ''}
              </div>
              ${tplOf(t).map(function (c, i) {
                var k = c[0], w = c[1], cr = c[2];
                var crit = HO.CRITERIA[k];
                return h`<div style="display:flex;align-items:center;gap:8px;padding:3px 0;font-size:11.5px">
                  <span style="flex:1;color:var(--text-200)">${crit ? crit.l : k}${crit && crit.auto ? h`<span style="color:var(--text-300);font-size:10px"> (otomatis)</span>` : ''}</span>
                  <input class="input" aria-label="Bobot ${crit ? crit.l : k} ${t.type}" style="width:54px;padding:3px 6px;font-size:11px" type="number" min="0" max="100" data-hcset-weight="${t.type}|${i}" value="${w}"/>
                  <label style="display:flex;align-items:center;gap:4px;font-size:10.5px;color:var(--text-300);cursor:pointer">
                    <input class="input" type="checkbox" data-hcset-crit="${t.type}|${i}"${cr ? ' checked' : ''}/> kritis
                  </label>
                </div>`;
              })}
            </div>`;
          })}
        </div>
      </div>
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Template Syarat Ruang (Default Produk)</span></div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>Jenis Ruang</th><th>Alat Wajib</th><th>Sistem Wajib</th></tr></thead>
          <tbody>${Object.keys(HO.ROOM_TEMPLATES).map(function (kk) {
            var v = HO.ROOM_TEMPLATES[kk];
            return h`<tr><td style="font-size:12px;font-weight:500">${kk}</td><td style="font-size:11.5px;color:var(--text-200)">${v.req.join(', ')}</td><td style="font-size:11.5px;color:var(--text-200)">${v.facility.join(', ')}</td></tr>`;
          })}</tbody>
        </table></div>
      </div>
    </div>`);
  }
  function tplByType(type) {
    var t = null;
    HO.READINESS_TEMPLATES.forEach(function (x) { if (x.type === type) t = x; });
    return t;
  }
  function onChange(e) {
    var t = e.target;
    var th = t.getAttribute && t.getAttribute('data-hcset-threshold');
    if (th) { setThreshold(th, t.value); return; }
    var wt = t.getAttribute && t.getAttribute('data-hcset-weight');
    if (wt) {
      var parts = wt.split('|');
      var tpl = tplByType(parts[0]);
      if (tpl) setTpl(tpl, Number(parts[1]), { w: Number(t.value) });
      return;
    }
    var cr = t.getAttribute && t.getAttribute('data-hcset-crit');
    if (cr) {
      var parts2 = cr.split('|');
      var tpl2 = tplByType(parts2[0]);
      if (tpl2) setTpl(tpl2, Number(parts2[1]), { c: t.checked ? 1 : 0 });
    }
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    if (b.getAttribute('data-action') === 'reset-template') {
      var tpl = tplByType(b.getAttribute('data-type'));
      if (tpl) resetTpl(tpl);
    }
  }
  el.addEventListener('change', onChange);
  el.addEventListener('click', onClick);
  render();
  return function () {
    el.removeEventListener('change', onChange);
    el.removeEventListener('click', onClick);
  };
});
