// Kuota & Pemakaian AI — replaces HEAD:src/screens/admin/AiLimits.jsx
// Libs: lib/licensing.js, lib/aiPackages.js, lib/aiQuota.js, lib/adminAudit.js, lib/api.js (listTenants)
App.page('admin/ai-limit', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  var LIC, PKG, QUO, AUD, API;
  try {
    LIC = await App.lib('lib/licensing.js');
    PKG = await App.lib('lib/aiPackages.js');
    QUO = await App.lib('lib/aiQuota.js');
    AUD = await App.lib('lib/adminAudit.js');
    API = await App.lib('lib/api.js');
  } catch (e) { el.innerHTML = String(ui.errorState({ message: e && e.message })); return function () {}; }
  var companies = LIC.loadCompanies();
  var tenants = [];
  try { tenants = await API.listTenants() || []; } catch (e) { tenants = []; }
  var period = QUO.ymOf();
  var f = { q: '', status: '', mode: '', tier: '' };
  var ver = 0;
  var editHandle = null, detailHandle = null;
  var editForm = null, editRow = null, editErr = {};
  var STATUS_BADGE = { 'Normal': 'badge-up', 'Mendekati batas': 'badge-warn', 'Habis': 'badge-down' };
  function closeHandle(hd) { if (hd) { try { hd.close(); } catch (e) {} } }
  function nNum(v) { return Number(v).toLocaleString('id-ID'); }
  function toneOf(p) { return p >= 100 ? 'var(--down)' : p >= 80 ? 'var(--warn)' : 'var(--up)'; }
  function modeName(m) { return m === 'static' ? 'Statis' : 'Cloud'; }
  function resetLabel() {
    return QUO.nextReset().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) + ' 00.00 (zona waktu tenant)';
  }
  function tenantIdOf(c) {
    if (!c) return null;
    for (var i = 0; i < tenants.length; i++) if (tenants[i].name === c.name) return tenants[i].id;
    return c.id != null ? c.id : null;
  }
  function buildRows() {
    return companies.map(function (c) {
      var tid = tenantIdOf(c);
      var quota = QUO.quotaFor(tid, period);
      var usage = QUO.monthUsage(c.name, period);
      return { c: c, tid: tid, quota: quota, usage: usage, tier: PKG.loadTier(tid), status: QUO.quotaStatus(usage, quota) };
    });
  }
  function usageHtml(used, cap, min) {
    var p = QUO.pct(used, cap);
    return h`<div style="min-width:${min || 170}px">
      <div style="display:flex;justify-content:space-between;gap:10px;font-size:12px" class="mono">
        <span>${nNum(used)}<span style="color:var(--text-300)"> / ${nNum(cap)}</span></span>
        <span style="color:${toneOf(p)}">${p}%</span>
      </div>
      <div style="height:6px;border-radius:4px;background:var(--bg-overlay);overflow:hidden;margin-top:4px">
        <div style="width:${Math.min(100, p)}%;height:100%;background:${toneOf(p)}"></div>
      </div>
    </div>`;
  }
  function kpiCard(cls, label, value, sub) {
    return h`<div class="kpi ${cls}"><div class="kpi-label">${label}</div><div class="kpi-value" style="font-size:24px">${value}</div><div class="kpi-sub">${sub}</div></div>`;
  }
  function summ(rows) {
    var s = { q: 0, d: 0, tokens: 0, active: 0, near: 0, out: 0 };
    rows.forEach(function (r) {
      s.q += r.usage.q; s.d += r.usage.d; s.tokens += r.usage.tokens;
      if (r.usage.q + r.usage.d > 0) s.active++;
      if (r.status === 'Mendekati batas') s.near++;
      if (r.status === 'Habis') s.out++;
    });
    return s;
  }
  function shownRows(rows) {
    var kw = f.q.trim().toLowerCase();
    return rows.filter(function (r) {
      return (!kw || r.c.name.toLowerCase().indexOf(kw) >= 0 || String(r.c.id).toLowerCase().indexOf(kw) >= 0) &&
        (!f.status || r.status === f.status) && (!f.mode || r.quota.aiMode === f.mode) && (!f.tier || r.tier === f.tier);
    });
  }
  function render() {
    var rows = buildRows();
    var s = summ(rows);
    var shown = shownRows(rows);
    var isCurrent = period === QUO.ymOf();
    el.innerHTML = String(h`<div>
      <div class="page-hdr">
        <h1 class="page-title">Kuota &amp; Pemakaian AI</h1>
        <div class="page-sub">Plafon bulanan AI Chat per company — pertanyaan dan dokumen yang di-generate — plus pemakaian nyatanya.${isCurrent ? h` Reset berikutnya ${resetLabel()}.` : h` Menampilkan riwayat ${QUO.monthLabel(period)} (baca saja).`}</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px">
        ${kpiCard('c-cyan', 'Pertanyaan terpakai', nNum(s.q), s.active + ' company aktif memakai AI')}
        ${kpiCard('c-cyan', 'Dokumen generated', nNum(s.d), 'seluruh company')}
        ${kpiCard('c-warn', 'Mendekati batas', s.near, '≥ 80% salah satu satuan')}
        ${kpiCard('c-down', 'Kuota habis', s.out, '100% salah satu satuan')}
        ${kpiCard('c-up', 'Estimasi token', nNum(s.tokens), 'info biaya internal, bukan batas')}
      </div>
      <div class="fbar">
        <div style="position:relative;flex:1;min-width:200px">
          <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--text-300);display:inline-flex">${App.icon('Search', 13)}</span>
          <input class="input" aria-label="Cari company" placeholder="Cari nama / kode company" data-field="q" value="${f.q}" style="width:100%;padding-left:30px">
        </div>
        <select class="select" aria-label="Periode" data-field="period">
          ${QUO.lastMonths(6).map(function (ym) { return h`<option value="${ym}"${ym === period ? ' selected' : ''}>${QUO.monthLabel(ym)}${ym === QUO.ymOf() ? ' (berjalan)' : ''}</option>`; })}
        </select>
        <select class="select" aria-label="Status kuota" data-field="status">
          <option value="">Semua status</option><option${f.status === 'Normal' ? ' selected' : ''}>Normal</option><option${f.status === 'Mendekati batas' ? ' selected' : ''}>Mendekati batas</option><option${f.status === 'Habis' ? ' selected' : ''}>Habis</option>
        </select>
        <select class="select" aria-label="Mode AI" data-field="mode">
          <option value="">Semua mode</option><option value="cloud"${f.mode === 'cloud' ? ' selected' : ''}>Cloud</option><option value="static"${f.mode === 'static' ? ' selected' : ''}>Statis</option>
        </select>
        <select class="select" aria-label="Paket AI" data-field="tier">
          <option value="">Semua paket AI</option>
          ${PKG.TIER_OPTIONS.map(function (t) { return h`<option value="${t.key}"${t.key === f.tier ? ' selected' : ''}>${t.name}</option>`; })}
        </select>
        <button type="button" class="btn-sm-outline" data-action="reset-filter">Reset</button>
      </div>
      <div class="card p-0" style="overflow:hidden;margin-bottom:16px">
        <div style="padding:13px 17px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:9px">
          ${App.icon('Brain', 14, { style: 'color:var(--text-300)' })}
          <span class="sect-lbl">Pemakaian ${QUO.monthLabel(period)} — seluruh company</span>
          ${s.near + s.out > 0 ? h`<span class="badge badge-warn" style="margin-left:auto;display:inline-flex;align-items:center;gap:5px">${App.icon('AlertTriangle', 11)} ${s.near} mendekati batas · ${s.out} habis</span>` : ''}
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Company</th><th>Paket AI</th><th>Pertanyaan (terpakai / plafon)</th><th>Dokumen (terpakai / plafon)</th><th>Status kuota</th><th>Mode AI</th><th>Statis saat habis</th><th>Aksi</th></tr></thead>
          <tbody>
            ${shown.length === 0 ? h`<tr><td colSpan="8" style="text-align:center;color:var(--text-300);padding:24px">Tidak ada company yang cocok dengan filter.</td></tr>` : ''}
            ${shown.map(function (r) {
              var tierMeta = PKG.TIER_BY_KEY[r.tier] || {};
              return h`<tr style="cursor:default">
                <td><div style="font-weight:600;color:var(--text-100);white-space:nowrap">${r.c.name}</div><div class="mono" style="font-size:10.5px;color:var(--text-300)">${r.c.id}</div></td>
                <td><span class="badge badge-up" style="white-space:nowrap">${tierMeta.name || ''}</span></td>
                <td>${usageHtml(r.usage.q, r.quota.maxQuestions)}</td>
                <td>${usageHtml(r.usage.d, r.quota.maxDocs)}</td>
                <td><span class="badge ${STATUS_BADGE[r.status] || 'badge-unknown'}" style="white-space:nowrap">${r.status}</span></td>
                <td><span class="${r.quota.aiMode === 'static' ? 'badge badge-unknown' : 'badge badge-info'}">${modeName(r.quota.aiMode)}</span></td>
                <td style="font-size:12px">${r.quota.staticOnExhaust ? 'Ya' : 'Tidak'}</td>
                <td style="white-space:nowrap">
                  <button type="button" class="btn-sm-ghost" data-action="detail" data-id="${r.c.id}">${App.icon('Eye', 12)} Detail</button>
                  <button type="button" class="btn-sm-outline" data-action="edit" data-id="${r.c.id}" style="margin-left:6px"${!isCurrent ? h` disabled title="Plafon hanya bisa diubah pada bulan berjalan"` : ''}>${App.icon('Pencil', 12)} Ubah plafon</button>
                </td>
              </tr>`;
            })}
          </tbody>
        </table></div></div>
      </div>
      <div style="display:flex;gap:8px;align-items:flex-start;font-size:11.5px;line-height:1.5;border-radius:var(--radius);padding:9px 11px;background:var(--bg-overlay);border:1px solid var(--border-dim);color:var(--text-300)">
        <span style="flex:none;margin-top:1px;display:inline-flex">${App.icon('Info', 13)}</span>
        <span>Plafon adalah batas atas total pemakaian semua user company dalam satu bulan. Default per user serta override grup dan user diatur Company Admin di ESOPT ▸ Settings ▸ Setting AI Limit. Setiap perubahan plafon dan mode tercatat di Audit Platform.</span>
      </div>
    </div>`);
  }
  function liveRow(id) {
    var rows = buildRows();
    for (var i = 0; i < rows.length; i++) if (rows[i].c.id === id) return rows[i];
    return null;
  }
  function errDiv(kind) {
    return editErr[kind] ? h`<div style="font-size:11.5px;color:var(--down);margin-top:5px">${editErr[kind]}</div>` : '';
  }
  function impactList() {
    var qv = /^\d+$/.test(String(editForm.maxQ).trim()) ? parseInt(editForm.maxQ, 10) : null;
    var dv = /^\d+$/.test(String(editForm.maxD).trim()) ? parseInt(editForm.maxD, 10) : null;
    var impact = [];
    if (qv !== null && qv < editRow.usage.q) impact.push('Pertanyaan sudah terpakai ' + nNum(editRow.usage.q) + ' (plafon baru ' + nNum(qv) + '): pertanyaan berikutnya ' + (editForm.stat ? 'dialihkan ke Mode Statis' : 'ditolak') + ' sampai reset.');
    if (dv !== null && dv < editRow.usage.d) impact.push('Dokumen sudah terpakai ' + nNum(editRow.usage.d) + ' (plafon baru ' + nNum(dv) + '): pembuatan dokumen berikutnya ditolak sampai reset.');
    if (impact.length === 1) impact.push(qv !== null && qv < editRow.usage.q ? 'Kuota dokumen tidak terpengaruh.' : 'Kuota pertanyaan tidak terpengaruh.');
    return impact;
  }
  function editBody() {
    var row = editRow, ef = editForm;
    var impact = impactList();
    var stat = ef.aiMode === 'static';
    return h`<div style="display:grid;gap:16px">
      <div style="display:flex;gap:8px;align-items:flex-start;font-size:11.5px;line-height:1.5;border-radius:var(--radius);padding:9px 11px;background:var(--info-dim);color:var(--text-200)">
        <span style="flex:none;margin-top:1px;display:inline-flex">${App.icon('Info', 13)}</span>
        <span>Pemakaian bulan ini: <b>${nNum(row.usage.q)} / ${nNum(row.quota.maxQuestions)}</b> pertanyaan (${QUO.pct(row.usage.q, row.quota.maxQuestions)}%) · <b>${nNum(row.usage.d)} / ${nNum(row.quota.maxDocs)}</b> dokumen (${QUO.pct(row.usage.d, row.quota.maxDocs)}%). Reset ${resetLabel()}.</span>
      </div>
      <div class="form-row">
        <div>
          <label style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px;letter-spacing:.02em" for="ai-q-max">Plafon pertanyaan / bulan <span style="color:var(--down)">*</span></label>
          <input id="ai-q-max" type="number" min="0" class="input" data-mfield="maxQ" value="${ef.maxQ}">
          ${errDiv('q')}
        </div>
        <div>
          <label style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px;letter-spacing:.02em" for="ai-d-max">Plafon generate dokumen / bulan <span style="color:var(--down)">*</span></label>
          <input id="ai-d-max" type="number" min="0" class="input" data-mfield="maxD" value="${ef.maxD}">
          ${errDiv('d')}
        </div>
      </div>
      <div>
        <span style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px;letter-spacing:.02em">Mode AI</span>
        <div style="display:flex;gap:6px">
          ${['cloud', 'static'].map(function (m) { return h`<button type="button" data-m-action="mode" data-mode="${m}" aria-pressed="${ef.aiMode === m ? 'true' : 'false'}" class="${ef.aiMode === m ? 'btn-sm' : 'btn-sm-ghost'}" style="flex:1">${modeName(m)}</button>`; })}
        </div>
        <label style="display:flex;align-items:center;gap:10px;margin-top:12px;cursor:${stat ? 'not-allowed' : 'pointer'};opacity:${stat ? '0.55' : '1'}">
          <input type="checkbox" data-mfield="stat"${ef.stat ? ' checked' : ''}${stat ? ' disabled' : ''} style="width:15px;height:15px">
          <span style="font-size:12.5px;color:var(--text-100)">Aktifkan Mode Statis saat kuota habis</span>
        </label>
        <div style="font-size:11px;color:var(--text-300);margin-top:5px;line-height:1.45">${stat ? 'Tidak berlaku: company ini sepenuhnya Mode Statis, tidak ada panggilan ke model cloud.' : 'Bila tidak aktif, input AI Chat dikunci dengan pesan kuota habis sampai reset.'}</div>
      </div>
      <div>
        <label style="display:block;font-size:11px;color:var(--text-300);margin-bottom:6px;letter-spacing:.02em" for="ai-q-reason">Alasan perubahan <span style="color:var(--down)">*</span></label>
        <textarea class="textarea" id="ai-q-reason" rows="2" maxlength="300" data-mfield="reason" placeholder="mis. Adendum kontrak ADD-2026-014, naik plafon untuk tim operasional">${ef.reason}</textarea>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-300);margin-top:5px">
          <span>10–300 karakter. Tercatat di Audit Platform.</span><span class="mono">${String(ef.reason).trim().length}/300</span>
        </div>
        ${errDiv('reason')}
      </div>
      ${impact.length > 0 ? h`<div style="display:flex;gap:8px;align-items:flex-start;font-size:11.5px;line-height:1.5;border-radius:var(--radius);padding:9px 11px;background:var(--warn-dim);color:#B45309"><span style="flex:none;margin-top:1px;display:inline-flex">${App.icon('AlertTriangle', 13)}</span><span>${impact.join(' ')}</span></div>` : ''}
      <div style="font-size:11px;color:var(--text-300)">Berlaku langsung untuk permintaan berikutnya. Tidak perlu cetak ulang lisensi.</div>
    </div>`;
  }
  function editFooter() {
    return h`<button type="button" class="btn-ghost" data-m-action="cancel">Batal</button><button type="button" class="btn" data-m-action="save">Simpan</button>`;
  }
  function openEdit(r) {
    editRow = r;
    editForm = { maxQ: String(r.quota.maxQuestions), maxD: String(r.quota.maxDocs), aiMode: r.quota.aiMode, stat: !!r.quota.staticOnExhaust, reason: '' };
    editErr = {};
    editHandle = ui.modal.open({ title: 'Ubah Plafon Company', sub: h`${r.c.name}`, body: editBody(), footer: editFooter(), onClose: function () { editHandle = null; } });
    editHandle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-m-action]') : null;
      if (!b) return;
      var act = b.getAttribute('data-m-action');
      if (act === 'cancel') closeHandle(editHandle);
      else if (act === 'mode') { editForm.aiMode = b.getAttribute('data-mode'); editHandle.setBody(editBody()); }
      else if (act === 'save') {
        var intOf = function (v) { return /^\d+$/.test(String(v).trim()) ? parseInt(v, 10) : null; };
        var qq = intOf(editForm.maxQ), dd = intOf(editForm.maxD);
        var why = String(editForm.reason).trim();
        var er = {};
        if (qq === null) er.q = 'Isi bilangan bulat ≥ 0';
        if (dd === null) er.d = 'Isi bilangan bulat ≥ 0';
        if (why.length < 10 || why.length > 300) er.reason = 'Alasan wajib 10–300 karakter';
        editErr = er;
        if (Object.keys(er).length) { editHandle.setBody(editBody()); return; }
        var changes = QUO.saveQuota(editRow.tid, { maxQuestions: qq, maxDocs: dd, aiMode: editForm.aiMode, staticOnExhaust: editForm.stat }, { reason: why });
        if (changes && changes.length) {
          try { AUD.logAdmin({ action: 'Ubah plafon AI', company: editRow.c.name, target: 'AI Chat', detail: changes.map(function (x) { return x.label + ': ' + x.from + ' → ' + x.to; }).join(' · ') + ' · alasan: ' + why }); } catch (e2) {}
        }
        ver++;
        closeHandle(editHandle);
        render();
      }
    });
    editHandle.el.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-mfield]') : null;
      if (!t) return;
      var k = t.getAttribute('data-mfield');
      if (k === 'stat') editForm.stat = t.checked;
      else editForm[k] = t.value;
      editHandle.setBody(editBody());
      var back = editHandle.el.querySelector(k === 'reason' ? '[data-mfield="reason"]' : (k === 'stat' ? null : '[data-mfield="' + k + '"]'));
      if (back && back !== t) { back.focus(); try { back.setSelectionRange(back.value.length, back.value.length); } catch (e2) {} }
    });
  }
  function chartCard(title, used, cap, usage, field, color) {
    var W = 400, H = 150, L = 40, Rr = 8, T = 10, B = 20;
    var run = 0;
    var pts = usage.daily.map(function (x) { run += x[field]; return run; });
    var max = Math.max(cap, run, 1) * 1.12;
    function X(day) { return L + ((day - 1) / Math.max(1, usage.daysInMonth - 1)) * (W - L - Rr); }
    function Y(v) { return T + (1 - v / max) * (H - T - B); }
    var path = pts.map(function (v, i) { return (i ? 'L' : 'M') + X(i + 1).toFixed(1) + ',' + Y(v).toFixed(1); }).join('');
    var ticks = [1, 10, 20, usage.daysInMonth];
    return h`<div style="border:1px solid var(--border-dim);border-radius:var(--radius);padding:14px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px">
        <span class="sect-lbl">${title}</span>
        <span class="mono" style="font-size:12px;color:${toneOf(QUO.pct(used, cap))}">${nNum(used)} / ${nNum(cap)} · ${QUO.pct(used, cap)}%</span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${title} kumulatif harian dibanding plafon ${nNum(cap)}">
        ${App.raw('<line x1="' + L + '" y1="' + (H - B) + '" x2="' + (W - Rr) + '" y2="' + (H - B) + '" stroke="var(--border-base)"/><line x1="' + L + '" y1="' + Y(cap).toFixed(1) + '" x2="' + (W - Rr) + '" y2="' + Y(cap).toFixed(1) + '" stroke="var(--down)" stroke-dasharray="4 3"/><text x="' + (L - 5) + '" y="' + (Y(cap) + 3) + '" font-size="9" text-anchor="end" fill="var(--down)">' + nNum(cap) + '</text><text x="' + (L - 5) + '" y="' + (H - B + 3) + '" font-size="9" text-anchor="end" fill="var(--text-300)">0</text>' +
          ticks.map(function (tk) { return '<text x="' + X(tk).toFixed(1) + '" y="' + (H - 6) + '" font-size="9" text-anchor="middle" fill="var(--text-300)">' + tk + '</text>'; }).join('') +
          (pts.length > 0 ? '<path d="' + path + '" fill="none" stroke="' + color + '" stroke-width="2"/><circle cx="' + X(pts.length).toFixed(1) + '" cy="' + Y(run).toFixed(1) + '" r="3" fill="' + color + '"/>' : ''))}
      </svg>
      <div style="font-size:10.5px;color:var(--text-300);display:flex;gap:14px">
        <span><span style="color:${color}">━</span> kumulatif s.d. tgl ${pts.length}</span>
        <span><span style="color:var(--down)">┄</span> plafon bulanan</span>
      </div>
    </div>`;
  }
  function h3(text) { return h`<div class="sect-lbl" style="margin-bottom:8px">${text}</div>`; }
  function detailBody(r) {
    var top = QUO.topUsage(r.c.name, r.usage);
    var months = QUO.lastMonths(6).map(function (ym) { return { ym: ym, u: QUO.monthUsage(r.c.name, ym), qt: QUO.quotaFor(r.tid, ym) }; });
    var history = QUO.loadQuotaHistory(r.tid);
    var empty = r.usage.q + r.usage.d === 0;
    var tierMeta = PKG.TIER_BY_KEY[r.tier] || {};
    return h`<div style="display:grid;gap:20px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <span class="badge ${STATUS_BADGE[r.status] || 'badge-unknown'}">${r.status}</span>
        <span style="font-size:12px;color:var(--text-300)">Paket AI ${tierMeta.name || ''} · Mode AI ${modeName(r.quota.aiMode)} · Statis saat habis: ${r.quota.staticOnExhaust ? 'Ya' : 'Tidak'}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">
        ${chartCard('Pertanyaan', r.usage.q, r.quota.maxQuestions, r.usage, 'q', 'var(--cyan)')}
        ${chartCard('Dokumen generated', r.usage.d, r.quota.maxDocs, r.usage, 'd', 'var(--orange)')}
      </div>
      <div style="font-size:11.5px;color:var(--text-300);margin-top:-8px">${QUO.monthLabel(period)} · estimasi token ${nNum(r.usage.tokens)} (info internal)${r.usage.current ? h` · reset berikutnya ${resetLabel()}` : ''}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">
        <div style="min-width:0;overflow-x:auto">
          ${h3('Top 10 user')}
          <div class="table-container"><table class="table dtable">
            <thead><tr><th>User</th><th>Grup</th><th>Pertanyaan</th><th>Dokumen</th></tr></thead>
            <tbody>
              ${empty ? h`<tr><td colSpan="4" style="color:var(--text-300)">Belum ada pemakaian pada bulan ini.</td></tr>` : (top.users || []).map(function (u) { return h`<tr style="cursor:default"><td>${u.name}</td><td style="font-size:12px">${u.group}</td><td class="mono">${nNum(u.q)}</td><td class="mono">${nNum(u.d)}</td></tr>`; })}
            </tbody>
          </table></div>
        </div>
        <div style="display:grid;gap:20px;align-content:start;min-width:0">
          <div>
            ${h3('Top grup')}
            <div class="table-container"><table class="table dtable">
              <thead><tr><th>Grup</th><th>Pertanyaan</th><th>Dokumen</th></tr></thead>
              <tbody>${(top.groups || []).map(function (g) { return h`<tr style="cursor:default"><td>${g.name}</td><td class="mono">${nNum(g.q)}</td><td class="mono">${nNum(g.d)}</td></tr>`; })}</tbody>
            </table></div>
          </div>
          <div>
            ${h3('Riwayat 6 bulan — terpakai vs plafon')}
            <div class="table-container"><table class="table dtable">
              <thead><tr><th>Bulan</th><th>Pertanyaan</th><th>Dokumen</th></tr></thead>
              <tbody>${months.map(function (m) { return h`<tr style="cursor:default"><td style="font-size:12px;white-space:nowrap">${QUO.monthLabel(m.ym)}</td><td>${usageHtml(m.u.q, m.qt.maxQuestions, 110)}</td><td>${usageHtml(m.u.d, m.qt.maxDocs, 90)}</td></tr>`; })}</tbody>
            </table></div>
          </div>
        </div>
      </div>
      <div>
        ${h3('Riwayat perubahan plafon & mode')}
        ${(!history || history.length === 0) ? h`<div style="font-size:12px;color:var(--text-300)">Belum ada perubahan. Plafon masih nilai awal.</div>` : h`<div class="table-container"><table class="table dtable">
          <thead><tr><th>Waktu</th><th>Pelaku</th><th>Perubahan (lama → baru)</th><th>Alasan</th></tr></thead>
          <tbody>${history.map(function (hh) { return h`<tr style="cursor:default"><td class="mono" style="font-size:11.5px;white-space:nowrap">${new Date(hh.at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</td><td style="font-size:12px">${hh.actor}</td><td style="font-size:12px">${(hh.changes || []).map(function (x) { return h`<div>${x.label}: ${x.from} → <b>${x.to}</b></div>`; })}</td><td style="font-size:12px">${hh.reason}</td></tr>`; })}</tbody>
        </table></div>`}
      </div>
    </div>`;
  }
  function detailFooter(canEdit) {
    return h`${canEdit ? h`<button type="button" class="btn-sm-outline" data-d-action="edit">${App.icon('Pencil', 12)} Ubah plafon</button>` : ''}<button type="button" class="btn-sm-outline" data-d-action="close">Tutup</button>`;
  }
  function openDetail(r) {
    var isCurrent = period === QUO.ymOf();
    detailHandle = ui.modal.open({ title: String(r.c.name), body: detailBody(r), footer: detailFooter(isCurrent), width: 900, onClose: function () { detailHandle = null; } });
    detailHandle.el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-d-action]') : null;
      if (!b) return;
      if (b.getAttribute('data-d-action') === 'close') closeHandle(detailHandle);
      else if (b.getAttribute('data-d-action') === 'edit') {
        var id = r.c.id, live = liveRow(id);
        closeHandle(detailHandle);
        if (live) openEdit(live);
      }
    });
  }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!b) return;
    var act = b.getAttribute('data-action');
    if (act === 'reset-filter') {
      f = { q: '', status: '', mode: '', tier: '' };
      period = QUO.ymOf();
      render();
    } else if (act === 'detail' || act === 'edit') {
      var r = liveRow(b.getAttribute('data-id'));
      if (!r) return;
      if (act === 'detail') openDetail(r);
      else openEdit(r);
    }
  }
  function onInput(e) {
    var t = e.target.closest ? e.target.closest('[data-field]') : null;
    if (!t) return;
    var k = t.getAttribute('data-field');
    if (k === 'q') {
      f.q = t.value;
      var active = document.activeElement === t;
      var sel = null;
      try { sel = t.selectionStart; } catch (e2) {}
      render();
      if (active) {
        var inp = el.querySelector('[data-field="q"]');
        if (inp) { inp.focus(); try { inp.setSelectionRange(sel, sel); } catch (e2) {} }
      }
    }
  }
  function onChange(e) {
    var t = e.target.closest ? e.target.closest('[data-field]') : null;
    if (!t) return;
    var k = t.getAttribute('data-field');
    if (k === 'q') return;
    if (k === 'period') period = t.value;
    else f[k] = t.value;
    render();
  }
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  render();
  return function () {
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    closeHandle(editHandle); closeHandle(detailHandle);
  };
});
