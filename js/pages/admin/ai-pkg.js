// Package AI Analytics — replaces HEAD:src/screens/admin/AiPackages.jsx
// Libs: lib/licensing.js, lib/aiPackages.js, lib/aiSettings.js, lib/adminAudit.js, lib/api.js (listTenants)
App.page('admin/ai-pkg', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var LIC, PKG, SET, AUD, API;
  try {
    LIC = await App.lib('lib/licensing.js');
    PKG = await App.lib('lib/aiPackages.js');
    SET = await App.lib('lib/aiSettings.js');
    AUD = await App.lib('lib/adminAudit.js');
    API = await App.lib('lib/api.js');
  } catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var companies = LIC.loadCompanies();
  var tenants = [];
  try { tenants = await API.listTenants() || []; } catch (e) { tenants = []; }
  var bump = 0;
  var dlgHandle = null, dlgState = null;
  function closeHandle(hd) { if (hd) { try { hd.close(); } catch (e) {} } }
  function nNum(v) { return Number(v || 0).toLocaleString('id-ID'); }
  function tenantIdOf(c) {
    if (!c) return null;
    for (var i = 0; i < tenants.length; i++) if (tenants[i].name === c.name) return tenants[i].id;
    return c.id != null ? c.id : null;
  }
  function aiModulesOf(c) {
    var menus = LIC.companyMenus(c);
    return PKG.AI_MODULES.filter(function (m) { return menus.has(m.key); });
  }
  function buildRows() {
    return companies.map(function (c) {
      var tid = tenantIdOf(c);
      var tier = PKG.loadTier(tid);
      var ceiling = PKG.ceilingOf(tier);
      var cfg = SET.loadAiConfig(tid) || {};
      var limit = Object.assign({}, SET.DEFAULT_LIMITS || {}, cfg.company || {});
      return { c: c, tid: tid, tier: tier, ceiling: ceiling, limit: limit, modules: aiModulesOf(c), over: tier !== PKG.NO_TIER.key && PKG.overCeiling(limit, ceiling) };
    });
  }
  function render() {
    var rows = buildRows();
    var overCount = rows.filter(function (r) { return r.over; }).length;
    el.innerHTML = String(h`<div>
      <div class="page-hdr">
        <h1 class="page-title">Package AI Analytics</h1>
        <div class="page-sub">Paket menentukan jenis analisa yang aktif <b>dan</b> plafon kuota AI Chat harian. Batas per company hanya boleh disetel di bawah plafonnya.</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;margin-bottom:18px">
        ${PKG.TIERS.map(function (t) {
          var cnt = rows.filter(function (r) { return r.tier === t.key; }).length;
          return h`<div class="card" style="padding:15px 17px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
              ${App.icon('Brain', 15, { style: 'color:var(--cyan)' })}
              <span style="font-size:14px;font-weight:700;color:var(--text-100)">${t.name}</span>
              <span style="margin-left:auto;font-size:11px;color:var(--text-300)">${cnt} company</span>
            </div>
            <div style="font-size:11.5px;color:var(--text-300);margin-bottom:11px;line-height:1.5">${t.desc}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:11px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:9px 11px">
              <div>
                <div style="font-size:9.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--text-300)">Plafon tanya/hari</div>
                <div class="mono" style="font-size:14px;font-weight:700;color:var(--text-100);margin-top:2px">${t.ceiling.maxHits}</div>
              </div>
              <div>
                <div style="font-size:9.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--text-300)">Plafon token/hari</div>
                <div class="mono" style="font-size:14px;font-weight:700;color:var(--text-100);margin-top:2px">${nNum(t.ceiling.maxTokens)}</div>
              </div>
            </div>
            ${PKG.AI_MODULES.map(function (m) {
              var keys = (t.analyses || []).filter(function (k) { var an = PKG.ANALYSIS_BY_KEY[k]; return an && an.module === m.key; });
              return h`<div style="margin-bottom:9px">
                <div style="font-size:9.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--text-300);margin-bottom:6px">${m.name} (${keys.length})</div>
                <div style="display:flex;flex-direction:column;gap:5px">
                  ${keys.map(function (k) { var an = PKG.ANALYSIS_BY_KEY[k] || {}; return h`<div style="display:flex;justify-content:space-between;gap:8px"><span style="font-size:12px;color:var(--text-200)">${an.name || k}</span><span class="mono" style="font-size:9.5px;color:var(--text-300)">tiap ${an.window}</span></div>`; })}
                </div>
              </div>`;
            })}
          </div>`;
        })}
      </div>
      <div class="card p-0" style="overflow:hidden">
        <div style="padding:13px 17px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:9px;flex-wrap:wrap">
          <span class="sect-lbl">Paket per company</span>
          ${overCount > 0 ? h`<span class="badge badge-critical" style="display:inline-flex;align-items:center;gap:5px">${App.icon('AlertTriangle', 11)} ${overCount} melebihi plafon</span>` : ''}
          <button type="button" class="btn-sm-ghost" style="margin-left:auto;gap:5px" data-action="goto-limit">Setel kuota ${App.icon('ArrowRight', 12)}</button>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Company</th><th>Modul</th><th>Paket aktif</th><th>Plafon tanya/hari</th><th>Plafon token/hari</th><th>Kuota disetel</th><th>Ganti paket</th></tr></thead>
          <tbody>
            ${rows.map(function (r) {
              var none = r.tier === PKG.NO_TIER.key;
              var tierMeta = PKG.TIER_BY_KEY[r.tier] || {};
              return h`<tr>
                <td style="font-weight:600;color:var(--text-100)">${r.c.name}</td>
                <td><div style="display:flex;gap:4px;flex-wrap:wrap">
                  ${r.modules.length ? r.modules.map(function (m) { return h`<span class="badge badge-cyan" style="font-size:9.5px">${m.key === 'it' ? 'IT' : 'Fleet'}</span>`; }) : h`<span style="font-size:11px;color:var(--text-300)">—</span>`}
                </div></td>
                <td>${none ? h`<span class="badge" style="color:var(--text-300)">${PKG.NO_TIER.name}</span>` : h`<span class="badge badge-up" style="display:inline-flex;align-items:center;gap:4px">${App.icon('Check', 10)} ${tierMeta.name || r.tier}</span>`}</td>
                <td class="mono" style="font-size:12px">${none ? '—' : r.ceiling.maxHits}</td>
                <td class="mono" style="font-size:12px">${none ? '—' : nNum(r.ceiling.maxTokens)}</td>
                <td class="mono" style="font-size:12px;color:${r.over ? 'var(--down)' : 'var(--text-200)'}">
                  ${none ? '—' : h`${r.limit.maxHits} · ${nNum(r.limit.maxTokens)}`}
                  ${r.over ? h`<div style="font-size:10.5px;color:var(--down);font-family:var(--font-sans);margin-top:2px">melebihi plafon — akan dipangkas</div>` : ''}
                </td>
                <td><div style="display:flex;gap:5px">
                  ${PKG.TIER_OPTIONS.map(function (t) {
                    return h`<button type="button" class="${r.tier === t.key ? 'btn-sm' : 'btn-sm-ghost'}" data-action="pick-tier" data-id="${r.c.id}" data-to="${t.key}" aria-pressed="${r.tier === t.key ? 'true' : 'false'}" aria-label="Ganti paket ${r.c.name} ke ${t.name}">${t.key === PKG.NO_TIER.key ? 'Nonaktif' : t.name}</button>`;
                  })}
                </div></td>
              </tr>`;
            })}
          </tbody>
        </table></div></div>
      </div>
      <div style="display:flex;gap:8px;align-items:flex-start;margin-top:14px;font-size:11.5px;color:var(--text-300);line-height:1.55">
        <span style="color:var(--cyan);flex:none;margin-top:2px;display:inline-flex">${App.icon('Brain', 13)}</span>
        <span>Menurunkan paket ikut menurunkan plafon. Bila batas yang sudah disetel melebihi plafon baru, nilainya dipotong otomatis ke plafon. Company berstatus Tidak aktif tidak melihat menu AI &amp; Analytics. Setiap penggantian paket tercatat di Audit Platform.</span>
      </div>
    </div>`);
  }
  function dlgDerived() {
    var row = dlgState.row, to = dlgState.to, from = row.tier;
    var tTo = PKG.TIER_BY_KEY[to] || {}, tFrom = PKG.TIER_BY_KEY[from] || {};
    var down = (tTo.rank || 0) < (tFrom.rank || 0);
    var ownMods = {};
    row.modules.forEach(function (m) { ownMods[m.key] = true; });
    var diff = PKG.tierDiff(from, to);
    var added = (diff.added || []).filter(function (k) { var an = PKG.ANALYSIS_BY_KEY[k]; return an && ownMods[an.module]; });
    var removed = (diff.removed || []).filter(function (k) { var an = PKG.ANALYSIS_BY_KEY[k]; return an && ownMods[an.module]; });
    var willClip = down && to !== PKG.NO_TIER.key ? PKG.countOverCeiling(row.tid, PKG.ceilingOf(to)) : 0;
    return { down: down, added: added, removed: removed, willClip: willClip, cFrom: PKG.ceilingOf(from), cTo: PKG.ceilingOf(to) };
  }
  function dlgItem(k, plus) {
    var an = PKG.ANALYSIS_BY_KEY[k] || {};
    var mod = null;
    PKG.AI_MODULES.forEach(function (m) { if (m.key === an.module) mod = m; });
    return h`<div style="display:flex;align-items:center;gap:6px;font-size:12px;color:${plus ? 'var(--up)' : 'var(--down)'}">${App.icon(plus ? 'Plus' : 'Minus', 12)}<span>${an.name || k}</span><span style="font-size:10.5px;color:var(--text-300)">· ${mod ? mod.name : ''}</span></div>`;
  }
  function dlgBody() {
    var row = dlgState.row, to = dlgState.to, from = row.tier;
    var d = dlgDerived();
    var fromMeta = PKG.TIER_BY_KEY[from] || {};
    return h`<div style="display:grid;gap:16px">
      <div>
        <span style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px;letter-spacing:.02em">Paket tujuan</span>
        <div style="display:flex;gap:6px">
          ${PKG.TIER_OPTIONS.map(function (t) { return h`<button type="button" data-m-action="set-to" data-to="${t.key}" class="${to === t.key ? 'btn-sm' : 'btn-sm-ghost'}" style="flex:1" aria-pressed="${to === t.key ? 'true' : 'false'}">${t.name}</button>`; })}
        </div>
      </div>
      <div>
        <span style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px;letter-spacing:.02em">Jenis analisa</span>
        ${row.modules.length === 0 ? h`<div style="font-size:12px;color:var(--text-300)">Company ini belum melisensi modul yang punya AI &amp; Analytics.</div>`
          : (d.added.length + d.removed.length === 0) ? h`<div style="font-size:12px;color:var(--text-300)">Tidak ada perubahan analisa untuk modul company ini.</div>`
          : h`<div style="display:grid;gap:5px">${d.added.map(function (k) { return dlgItem(k, true); })}${d.removed.map(function (k) { return dlgItem(k, false); })}</div>`}
        ${d.removed.length > 0 ? h`<div style="font-size:11px;color:var(--text-300);margin-top:6px;line-height:1.45">Analisa yang dihentikan berhenti dijalankan. Riwayat anomalinya disimpan dan tampil lagi bila paket dinaikkan kembali.</div>` : ''}
      </div>
      <div>
        <span style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px;letter-spacing:.02em">Plafon AI Chat per orang / hari</span>
        <div class="mono" style="font-size:12.5px;color:var(--text-100)">${d.cFrom.maxHits} → <b>${d.cTo.maxHits}</b> pertanyaan · ${nNum(d.cFrom.maxTokens)} → <b>${nNum(d.cTo.maxTokens)}</b> token</div>
        ${to === PKG.NO_TIER.key ? h`<div style="font-size:11.5px;color:var(--warn);margin-top:6px">Menu AI &amp; Analytics disembunyikan dari semua modul company ini.</div>` : ''}
        ${d.willClip > 0 ? h`<div style="display:flex;gap:6px;align-items:flex-start;font-size:11.5px;color:var(--down);margin-top:6px"><span style="flex:none;margin-top:1px;display:inline-flex">${App.icon('AlertTriangle', 13)}</span><span>${d.willClip} lapis kuota (company/grup/user) melebihi plafon baru dan akan dipotong ke plafon.</span></div>` : ''}
      </div>
      <div>
        <label style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px;letter-spacing:.02em" for="pkg-reason">Alasan / nomor referensi ${d.down ? h`<span style="color:var(--down)">*</span>` : ''}</label>
        <input id="pkg-reason" class="input" data-mfield="reason" value="${dlgState.reason}" placeholder="mis. PO-2026-118 atau tiket CS #1234">
        <div style="font-size:11px;color:var(--text-300);margin-top:5px">Tercatat di Audit Platform. ${d.down ? 'Wajib untuk turun paket.' : 'Opsional untuk naik paket.'}</div>
        ${dlgState.err ? h`<div style="font-size:11.5px;color:var(--down);margin-top:5px">${dlgState.err}</div>` : ''}
      </div>
      <div style="font-size:11px;color:var(--text-300)">${row.c.name} · saat ini <b>${fromMeta.name || from}</b></div>
    </div>`;
  }
  function dlgFooter() {
    return h`<button type="button" class="btn-ghost" data-m-action="cancel">Batal</button><button type="button" class="btn" data-m-action="save"${dlgState.to === dlgState.row.tier ? ' disabled' : ''}>Simpan perubahan</button>`;
  }
  function openDialog(row, to) {
    dlgState = { row: row, to: to, reason: '', err: '' };
    dlgHandle = ui.modal.open({ title: 'Ganti paket AI Analytics', body: dlgBody(), footer: dlgFooter(), width: 540, onClose: function () { dlgHandle = null; } });
    dlgHandle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-m-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-m-action');
      if (act === 'cancel') closeHandle(dlgHandle);
      else if (act === 'set-to') {
        dlgState.to = b.getAttribute('data-to'); dlgState.err = '';
        dlgHandle.setBody(dlgBody()); dlgHandle.setFooter(dlgFooter());
      } else if (act === 'save') {
        var from = dlgState.row.tier, to2 = dlgState.to;
        var d = dlgDerived();
        if (to2 === from) { closeHandle(dlgHandle); return; }
        if (d.down && String(dlgState.reason).trim().length < 5) {
          dlgState.err = 'Turun paket wajib diberi alasan / nomor referensi — minimal 5 karakter.';
          dlgHandle.setBody(dlgBody());
          return;
        }
        var row2 = dlgState.row;
        var reason = String(dlgState.reason).trim();
        PKG.saveTier(row2.tid, to2);
        var before = (PKG.TIER_BY_KEY[row2.tier] || {}).name || row2.tier;
        var after = (PKG.TIER_BY_KEY[to2] || {}).name || to2;
        var cl = PKG.ceilingOf(to2);
        var clipped = ((PKG.TIER_BY_KEY[to2] || {}).rank < (PKG.TIER_BY_KEY[row2.tier] || {}).rank) && to2 !== PKG.NO_TIER.key ? PKG.clampToCeiling(row2.tid, cl) : [];
        try { AUD.logAdmin({ action: 'Ubah Package AI', company: row2.c.name, target: after, detail: before + ' → ' + after + ' · plafon ' + cl.maxHits + ' pertanyaan/hari · ' + nNum(cl.maxTokens) + ' token/hari' + (clipped && clipped.length ? ' · kuota dipotong: ' + clipped.join(', ') : '') + (reason ? ' · alasan: ' + reason : '') }); } catch (e2) {}
        bump++;
        closeHandle(dlgHandle);
        render();
      }
    });
    dlgHandle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield="reason"]') : null;
      if (!t) return;
      dlgState.reason = t.value;
      if (dlgState.err) { dlgState.err = ''; dlgHandle.setBody(dlgBody()); dlgHandle.setFooter(dlgFooter()); }
      var back = dlgHandle.el.querySelector('[data-mfield="reason"]');
      if (back && back !== t) { back.focus(); try { back.setSelectionRange(back.value.length, back.value.length); } catch (e2) {} }
    });
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    var act = b.getAttribute('data-action');
    if (act === 'goto-limit') { App.navigate('admin/ai-limit'); return; }
    if (act === 'pick-tier') {
      var id = b.getAttribute('data-id'), to = b.getAttribute('data-to');
      var rows = buildRows();
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].c.id === id) {
          if (rows[i].tier !== to) openDialog(rows[i], to);
          return;
        }
      }
    }
  }
  el.addEventListener('click', onClick);
  render();
  return function () { el.removeEventListener('click', onClick); closeHandle(dlgHandle); };
});
