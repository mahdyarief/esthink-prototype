// Setting AI Limit — port of HEAD:src/screens/AILimitSettings.jsx to native HTML + Basecoat + plain JS.
// Lib: lib/aiQuota.js, lib/groups.js, lib/api.js (Users, AuditLogs), lib/permissions.js (canEditAiLimit).
// SearchSelect dropdown replaced with a native <select> that keeps the same options;
// the live-search popover is noted in the S3-DONE report.
App.page('ai-limit', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var Q, G, Perm, Api;
  try {
    Q = await App.lib('lib/aiQuota.js');
    G = await App.lib('lib/groups.js');
    Perm = await App.lib('lib/permissions.js');
    Api = await App.lib('lib/api.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId || null;
  var tenantName = ctx.tenantName || null;
  var st0 = ctx.state || {};
  var role = st0.role || null;
  var user = st0.auth || st0.user || null;
  var fmt = function (v) { return Number(v).toLocaleString('id-ID'); };
  var UNIT = { q: 'pertanyaan', d: 'dokumen' };
  var STATUS_TONE = { 'Normal': ['var(--up)', 'var(--up-dim)'], 'Mendekati batas': ['var(--warn)', 'var(--warn-dim)'], 'Habis': ['var(--down)', 'var(--down-dim)'], 'Belum diatur': ['var(--text-300)', 'var(--bg-overlay)'] };
  function toNum(v) { return (v === '' || v == null) ? null : Math.max(0, parseInt(v, 10) || 0); }

  var quota = Q.loadQuota(tenantId);
  var usage = Q.monthUsage(tenantName || String(tenantId), Q.ymOf());
  var cap = { q: quota.maxQuestions != null ? quota.maxQuestions : null, d: quota.maxDocs != null ? quota.maxDocs : null };
  var belumDiatur = cap.q == null || cap.d == null;
  var canEdit = Perm.canEditAiLimit(tenantId, role);
  var st = { limits: Q.loadTenantLimits(tenantId), groups: [], users: [], modal: null, del: null, toast: '', timer: null };
  var destroyed = false;

  function audit(action, object_id, detail, actor) {
    try {
      var p = Api.AuditLogs.create(tenantId, { action: action, object_id: object_id, detail: detail, ts: new Date().toISOString(), actor_user: actor || (user && user.name) || 'Company Admin' });
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* audit is best-effort, as in React */ }
  }
  function flash(t) {
    st.toast = t;
    if (st.timer) clearTimeout(st.timer);
    st.timer = setTimeout(function () { st.toast = ''; if (!destroyed) render(); }, 2600);
  }
  function groupName(id) { var g = st.groups.find(function (x) { return x.id === id; }); return g ? g.name : id; }
  function groupFull(id) {
    var all = G.loadGroups(tenantId);
    var path = G.pathOf(all, id) || [];
    return path.map(function (g) { return (g && g.name) || g; }).join(' › ') || groupName(id);
  }
  function capErr(u, v) { return (cap[u] != null && v != null && v > cap[u]) ? 'Melebihi plafon company (' + fmt(cap[u]) + ')' : null; }
  function persist(next) { st.limits = next; Q.saveTenantLimits(tenantId, next); }
  function defLabel() {
    return belumDiatur ? 'plafon company (belum diatur)' : 'plafon company (' + fmt(cap.q) + ' pertanyaan · ' + fmt(cap.d) + ' dokumen per bulan)';
  }

  // Clamp over-plafon layers once, as in the React effect.
  (function init() {
    var fixed = Q.loadTenantLimits(tenantId);
    try {
      var res = Q.clampToPlafon(fixed, quota);
      fixed = res.limits;
      (res.cut || []).forEach(function (c) {
        audit('AI limit dipotong ke plafon', c.scope + ':' + c.id, UNIT[c.unit] + '/bulan ' + fmt(c.from) + ' → ' + fmt(c.to) + ' (plafon company)', 'Sistem');
      });
      if ((res.cut || []).length) Q.saveTenantLimits(tenantId, fixed);
    } catch (e) { /* keep loaded limits */ }
    st.limits = fixed;
    st.groups = G.flattenTree(G.loadGroups(tenantId));
    try {
      var p = Api.Users.list(tenantId);
      if (p && p.then) p.then(function (d) {
        if (destroyed) return;
        st.users = (d || []).filter(function (u) { return u.status !== 'inactive'; });
        render();
      }).catch(function () { st.users = []; if (!destroyed) render(); });
    } catch (e) { st.users = []; }
  })();

  function overrideTable(o) {
    var cell = function (v) {
      return v == null ? h`<i style="color:var(--text-300)">Ikut plafon</i>` : h`<span style="font-family:var(--font-mono)">${fmt(v)}</span>`;
    };
    var rows = o.rows.map(function (entry, i) {
      var id = entry[0], v = entry[1];
      return h`<tr data-row-id="${id}"><td style="color:var(--text-300)">${i + 1}</td><td style="font-size:12.5px">${o.renderName(id, v)}</td><td>${cell(v.q)}</td><td>${cell(v.d)}</td>${canEdit ? h`<td><div style="display:flex;gap:6px"><button type="button" class="btn-sm-outline" data-action="ai-limit-edit" data-scope="${o.scope}" data-id="${id}">${icon('Pencil', 12)} Edit</button><button type="button" class="btn-sm-ghost" aria-label="Hapus override" data-action="ai-limit-delete" data-scope="${o.scope}" data-id="${id}">${icon('Trash2', 13, { style: 'color:var(--down)' })}</button></div></td>` : ''}</tr>`;
    });
    var body = o.rows.length === 0
      ? h`<tr><td colspan="${canEdit ? 5 : 4}" style="text-align:center;padding:22px 12px;color:var(--text-300);font-size:12px"><div style="font-weight:600;color:var(--text-200);margin-bottom:2px">Belum ada data</div>${o.empty}<div style="font-size:11px;margin-top:2px">Tanpa override berlaku ${defLabel()}.</div></td></tr>`
      : rows;
    return h`<div class="card p-[15px] gap-0"><div style="display:flex;align-items:flex-start;gap:8px;margin-bottom:12px"><div><div style="display:flex;align-items:center;gap:8px">${o.iconHtml}<span class="sect-lbl">${o.title}</span></div><div style="font-size:11.5px;color:var(--text-300);margin-top:4px">${o.hint}</div></div>${canEdit ? h`<button type="button" class="btn-sm-primary" style="margin-left:auto;flex-shrink:0" data-action="ai-limit-create" data-scope="${o.scope}">${icon('Plus', 13)} ${o.addLabel}</button>` : ''}</div><div style="overflow-x:auto"><div class="table-container"><table class="table dtable"><thead><tr><th style="width:40px">#</th><th>${o.nameHeader}</th><th>Maksimal pertanyaan/bulan</th><th>Maksimal dokumen/bulan</th>${canEdit ? h`<th style="width:120px">Aksi</th>` : ''}</tr></thead><tbody>${body}</tbody></table></div></div></div>`;
  }

  function modalHtml() {
    if (!st.modal) return '';
    var m = st.modal;
    var isGrup = m.scope === 'grup';
    var opts = (isGrup ? groupOpts() : userOpts()).map(function (o) {
      return h`<option value="${o.value}"${m.id === o.value ? ' selected' : ''}>${o.label}${o.sub && o.sub !== o.label ? ' · ' + o.sub : ''}</option>`;
    });
    var capHint = function (u) {
      if (m.err[u]) return h`<span style="font-size:10.5px;color:var(--down)">${m.err[u]}</span>`;
      return cap[u] != null ? h`<span style="font-size:10.5px;color:var(--text-300)">Kosong = ikut ${m.scope === 'user' ? 'grup / ' : ''}plafon company · maks. ${fmt(cap[u])}</span>` : '';
    };
    var numField = function (u) {
      return h`<label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">Maksimal ${UNIT[u]} / bulan</span><input class="input" type="number" min="0" data-field="ai-limit-${u}" value="${m[u]}" placeholder="${cap[u] != null ? 'Ikut plafon (' + fmt(cap[u]) + ')' : 'Ikut plafon company'}" style="border-color:${m.err[u] ? 'var(--down)' : 'var(--border-base)'}"/>${capHint(u)}</label>`;
    };
    return h`<div data-action="ai-limit-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:60;display:flex;align-items:center;justify-content:center"><div role="dialog" aria-modal="true" aria-label="${m.mode === 'create' ? 'Buat Override ' + m.scope : 'Ubah Override ' + m.scope}" style="background:var(--bg-elevated);border-radius:var(--radius);padding:20px;width:480px;max-width:92vw"><div style="display:flex;align-items:center;margin-bottom:14px"><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${m.mode === 'create' ? 'Buat' : 'Ubah'} Override ${isGrup ? 'Grup' : 'User'}</h2><button type="button" class="btn-sm-ghost" aria-label="Tutup" style="margin-left:auto" data-action="ai-limit-close-modal">${icon('X', 14)}</button></div><div style="display:flex;flex-direction:column;gap:12px"><div><div style="font-size:11px;color:var(--text-300);margin-bottom:5px">${isGrup ? 'Grup' : 'User'} <span style="color:var(--down)">*</span></div><select class="select w-full" data-field="ai-limit-target" ${m.mode === 'edit' ? 'disabled' : ''}><option value="">${isGrup ? 'Pilih grup…' : 'Pilih user…'}</option>${opts}</select>${m.err.id ? h`<div style="font-size:10.5px;color:var(--down);margin-top:3px">${m.err.id}</div>` : ''}${!m.mode || m.mode === 'create' ? '' : ''}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">${numField('q')}${numField('d')}</div>${m.err.both ? h`<div style="font-size:11px;color:var(--down)">${m.err.both}</div>` : ''}</div><div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px"><button type="button" class="btn-sm-outline" data-action="ai-limit-close-modal">Batal</button><button type="button" class="btn-sm-primary" data-action="ai-limit-save">Simpan</button></div></div></div>`;
  }
  function delHtml() {
    if (!st.del) return '';
    var d = st.del;
    return h`<div data-action="ai-limit-del-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:60;display:flex;align-items:center;justify-content:center"><div role="dialog" aria-modal="true" style="background:var(--bg-elevated);border-radius:var(--radius);padding:20px;width:420px;max-width:92vw"><h2 style="font-size:15px;font-weight:700;color:var(--text-100)">Hapus override ${d.scope}?</h2><div style="font-size:12px;color:var(--text-300);margin:8px 0 16px;line-height:1.55">${d.scope === 'grup' ? 'Anggota grup' : 'User'} <b>${d.label}</b> akan kembali memakai ${d.scope === 'user' ? 'batas grupnya, atau ' : ''}${defLabel()}.</div><div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn-sm-outline" data-action="ai-limit-close-del">Batal</button><button type="button" class="btn-sm-primary" style="background:var(--down);border-color:var(--down)" data-action="ai-limit-confirm-delete">Hapus</button></div></div></div>`;
  }
  function groupOpts() {
    var m = st.modal;
    return st.groups.filter(function (g) { return !st.limits.groups[g.id] || (m && m.mode === 'edit' && m.id === g.id); })
      .map(function (g) { return { value: g.id, label: g.name, depth: g.depth, sub: groupFull(g.id) }; });
  }
  function userOpts() {
    var m = st.modal;
    return st.users.filter(function (u) { var v = u.code || u.email; return !st.limits.users[v] || (m && m.mode === 'edit' && m.id === v); })
      .map(function (u) { return { value: u.code || u.email, label: u.name || u.email, sub: u.email }; });
  }

  function render() {
    var reset = Q.nextReset();
    var status = belumDiatur ? 'Belum diatur' : Q.quotaStatus(usage, quota);
    var tone = STATUS_TONE[status] || STATUS_TONE['Normal'];
    var usageBox = '';
    if (belumDiatur) {
      usageBox = h`<div style="font-size:12.5px;color:var(--text-200);background:var(--bg-overlay);border-radius:var(--radius);padding:12px 14px">Plafon AI Chat company belum diatur oleh Estrada. AI Chat terkunci sampai plafon diisi. Hubungi tim Estrada.</div>`;
    } else {
      var cells = [['q', 'Pertanyaan', usage.q], ['d', 'Dokumen di-generate', usage.d]].map(function (row) {
        var u = row[0], label = row[1], used = row[2];
        var p = Q.pct(used, cap[u]);
        var color = p >= 100 ? 'var(--down)' : p >= 80 ? 'var(--warn)' : 'var(--cyan)';
        return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:12px 14px"><div style="display:flex;align-items:baseline;gap:8px"><span style="font-size:11.5px;color:var(--text-300)">${label}</span><span style="margin-left:auto;font-size:12px;font-weight:700;color:${color}">${cap[u] === 0 ? 'Plafon 0' : p + '%'}</span></div><div style="font-size:20px;font-weight:700;color:var(--text-100);font-family:var(--font-mono);margin:4px 0 8px">${fmt(used)} <span style="font-size:12px;color:var(--text-300);font-weight:500">/ ${fmt(cap[u])}</span></div><div style="height:8px;background:var(--border-dim);border-radius:4px;overflow:hidden" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100" aria-label="${label} terpakai"><div style="width:${Math.min(100, p)}%;height:100%;background:${color};border-radius:4px"></div></div><div style="font-size:10.5px;color:var(--text-300);margin-top:6px">Sisa ${fmt(Math.max(0, cap[u] - used))} ${UNIT[u]} bulan ini</div></div>`;
      });
      usageBox = h`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px">${cells}</div>`;
    }
    var lockNote = canEdit ? '' : h`<div style="display:flex;gap:8px;align-items:center;font-size:12px;color:var(--text-200);background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius);padding:8px 12px;margin-bottom:14px;max-width:960px">${icon('Lock', 13, { style: 'color:var(--text-300)' })} Anda hanya bisa melihat pengaturan ini.</div>`;
    var groupTable = overrideTable({
      scope: 'grup', iconHtml: icon('Users', 15, { style: 'color:var(--cyan)' }), title: 'Override per Grup',
      hint: 'Batas per user untuk anggota grup dari master Grouping, termasuk sub-grupnya.',
      addLabel: 'Buat Override Grup', nameHeader: 'Nama Grup', rows: Object.entries(st.limits.groups || {}),
      empty: 'Belum ada override grup. Anggota grup hanya dibatasi plafon company.',
      renderName: function (id) {
        var full = groupFull(id), nm = groupName(id);
        return h`<div style="font-weight:600;color:var(--text-100)">${nm}</div>${full !== nm ? h`<div style="font-size:10.5px;color:var(--text-300)">${full}</div>` : ''}`;
      }
    });
    var userTable = overrideTable({
      scope: 'user', iconHtml: icon('User', 15, { style: 'color:var(--cyan)' }), title: 'Override per User',
      hint: 'Batas khusus untuk user tertentu — mengalahkan override grup dan default.',
      addLabel: 'Buat Override User', nameHeader: 'Nama User', rows: Object.entries(st.limits.users || {}),
      empty: 'Belum ada override user. User memakai batas grupnya, atau plafon company bila grupnya tidak punya override.',
      renderName: function (id, v) {
        return h`<div style="font-weight:600;color:var(--text-100)">${v.name || id}</div>${v.email ? h`<div style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${v.email}</div>` : ''}`;
      }
    });
    var toastHtml = st.toast ? h`<div role="status" style="position:fixed;right:20px;bottom:20px;z-index:70;background:var(--text-100);color:var(--bg-surface);border-radius:8px;padding:10px 14px;font-size:12.5px;box-shadow:var(--shadow-md)">${st.toast}</div>` : '';
    el.innerHTML = String(h`<div><div class="page-hdr"><h1 class="page-title">Setting AI Limit</h1><div class="page-sub">Bagi plafon AI Chat bulanan company ke grup dan user · pertanyaan dan dokumen per bulan</div></div>${lockNote}<div style="display:flex;flex-direction:column;gap:16px;max-width:960px"><div class="card p-[15px] gap-0"><div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">${icon('Building2', 15, { style: 'color:var(--cyan)' })}<span class="sect-lbl">Pemakaian Company · ${new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</span><span style="margin-left:auto;font-size:11px;font-weight:700;color:${tone[0]};background:${tone[1]};border-radius:999px;padding:3px 10px">${status}</span></div>${usageBox}<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:12px;color:var(--text-200);margin-top:12px"><span>Reset kuota: <b>${reset.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}, 00.00 WIB</b></span><span>Mode AI: <b>${quota.aiMode === 'static' ? 'Statis' : 'Cloud'}</b></span>${quota.aiMode !== 'static' ? h`<span>Saat kuota habis: <b>${quota.staticOnExhaust ? 'dialihkan ke menu statis' : 'AI Chat dikunci'}</b></span>` : ''}</div><div style="display:flex;gap:6px;align-items:flex-start;font-size:11px;color:var(--text-300);margin-top:8px">${icon('Info', 12, { style: 'flex-shrink:0;margin-top:1px' })} Plafon, Mode AI, dan perilaku saat kuota habis diatur oleh Estrada. Hubungi tim Estrada untuk menaikkan plafon.</div></div>${groupTable}${userTable}<div style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-300)">${icon('Brain', 13, { style: 'color:var(--cyan)' })} Urutan batas: override User → override Grup → plafon company. User biasa hanya melihat sisa kuotanya di AI Chat. Perubahan tercatat di Audit Log.</div></div>${modalHtml()}${delHtml()}${toastHtml}</div>`);
  }

  function openCreate(scope) { st.modal = { scope: scope, mode: 'create', id: '', q: '', d: '', err: {} }; render(); }
  function openEdit(scope, id) {
    var v = (scope === 'grup' ? st.limits.groups : st.limits.users)[id] || {};
    st.modal = { scope: scope, mode: 'edit', id: id, q: v.q == null ? '' : String(v.q), d: v.d == null ? '' : String(v.d), err: {} };
    render();
  }
  function saveOverride() {
    var m = st.modal; if (!m) return;
    var q = toNum(m.q), d = toNum(m.d), err = {};
    if (!m.id) err.id = m.scope === 'grup' ? 'Pilih grup' : 'Pilih user';
    if (q == null && d == null) err.both = 'Isi minimal satu batas. Kosongkan yang ingin mengikuti plafon company.';
    if (capErr('q', q)) err.q = capErr('q', q);
    if (capErr('d', d)) err.d = capErr('d', d);
    if (Object.keys(err).length) { st.modal = Object.assign({}, m, { err: err }); render(); return; }
    var key = m.scope === 'grup' ? 'groups' : 'users';
    var extra = {};
    if (m.scope === 'user') {
      var u = st.users.find(function (x) { return (x.code || x.email) === m.id; });
      extra = u ? { name: u.name, email: u.email } : {};
    }
    var next = Object.assign({}, st.limits);
    next[key] = Object.assign({}, st.limits[key]); next[key][m.id] = Object.assign({ q: q, d: d }, extra);
    persist(next);
    var label = m.scope === 'grup' ? groupName(m.id) : (extra.name || m.id);
    audit( m.mode === 'create' ? 'Override AI limit ' + m.scope + ' dibuat' : 'Override AI limit ' + m.scope + ' diubah', label,
      'pertanyaan/bulan ' + (q == null ? 'ikut plafon' : fmt(q)) + ' · dokumen/bulan ' + (d == null ? 'ikut plafon' : fmt(d)));
    flash(m.mode === 'create' ? 'Override ' + m.scope + ' dibuat' : 'Override ' + m.scope + ' diperbarui');
    st.modal = null; render();
  }
  function doDelete() {
    var d = st.del; if (!d) return;
    var key = d.scope === 'grup' ? 'groups' : 'users';
    var next = Object.assign({}, st.limits);
    var copy = Object.assign({}, st.limits[key]); delete copy[d.id]; next[key] = copy;
    persist(next);
    audit('Override AI limit ' + d.scope + ' dihapus', d.label, 'Kembali memakai batas grup / plafon company');
    flash('Override ' + d.scope + ' dihapus');
    st.del = null; render();
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var act = t.getAttribute('data-action');
    if (act === 'ai-limit-backdrop') { if (e.target === t) { st.modal = null; render(); } return; }
    if (act === 'ai-limit-del-backdrop') { if (e.target === t) { st.del = null; render(); } return; }
    if (act === 'ai-limit-create') openCreate(t.getAttribute('data-scope'));
    else if (act === 'ai-limit-edit') openEdit(t.getAttribute('data-scope'), t.getAttribute('data-id'));
    else if (act === 'ai-limit-delete') {
      var scope = t.getAttribute('data-scope'), id = t.getAttribute('data-id');
      st.del = { scope: scope, id: id, label: scope === 'grup' ? groupName(id) : ((st.limits.users[id] && st.limits.users[id].name) || id) };
      render();
    }
    else if (act === 'ai-limit-close-modal') { st.modal = null; render(); }
    else if (act === 'ai-limit-close-del') { st.del = null; render(); }
    else if (act === 'ai-limit-save') saveOverride();
    else if (act === 'ai-limit-confirm-delete') doDelete();
  }
  function onInput(e) {
    var c = e.target, f = c && c.getAttribute ? c.getAttribute('data-field') : null;
    if (!f || !st.modal) return;
    if (f === 'ai-limit-target') { st.modal.id = c.value; st.modal.err.id = null; }
    else if (f === 'ai-limit-q' || f === 'ai-limit-d') {
      var u = f.slice(-1);
      st.modal[u] = c.value; st.modal.err[u] = null; st.modal.err.both = null;
    }
  }
  function onKey(e) {
    if (e.key === 'Escape' && (st.modal || st.del)) { st.modal = null; st.del = null; render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onInput);
  document.addEventListener('keydown', onKey);
  render();
  return function () {
    destroyed = true;
    el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); el.removeEventListener('change', onInput);
    document.removeEventListener('keydown', onKey);
    if (st.timer) clearTimeout(st.timer);
  };
});
