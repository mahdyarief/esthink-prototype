// Probe agent board — shared logic for the Agent Management (Telegraf) screen.
// Port of HEAD:src/screens/TelegrafManagement.jsx to native HTML + Basecoat + plain JS.
// Libs: lib/api.js (Assets, Sites), lib/telegraf.js, lib/groups.js (loadAssignments).
// Exposes window.TelegrafAgents.mount(el, ctx).
(function () {
  'use strict';
  var h = App.h;
  var icon = App.icon;
  function escAttr(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }

  function mount(el, ctx) {
    var tenantId = ctx.tenantId || null;
    var API = null, TEL = null, GRP = null;
    var st = {
      agents: [], assets: [], probeAssign: {},
      detailId: null, showAdd: false,
      addForm: { name: '', site: '', host: '', version: '1.30.2', interval: '30s' },
      siteOpts: [],
      copied: null, verifying: false,
      disposed: false,
      copyTimer: null, verifyTimer: null,
    };
    var detailHandle = null;
    var addHandle = null;

    function refresh() {
      if (!TEL || !GRP) return;
      st.agents = TEL.loadAgents(tenantId) || [];
      st.probeAssign = GRP.loadAssignments(tenantId, 'probe') || {};
      if (detailHandle) detailHandle.setBody(detailBody());
    }
    function assetsByAgent() {
      var m = {};
      st.assets.forEach(function (a) {
        var ag = TEL.agentForAsset(a, st.agents, st.probeAssign);
        if (!ag) return;
        (m[ag.id] = m[ag.id] || []).push(a);
      });
      return m;
    }
    function detailAgent() {
      return st.agents.find(function (a) { return a.id === st.detailId; }) || null;
    }

    function render() {
      if (st.disposed) return;
      var byAgent = assetsByAgent();
      var totalPolled = Object.keys(byAgent).reduce(function (n, k) { return n + byAgent[k].length; }, 0);
      var onlineCount = st.agents.filter(function (a) { return a.status === 'online'; }).length;
      var siteCount = new Set(st.agents.map(function (a) { return a.site; })).size;
      var driftCount = st.agents.filter(function (a) { return a.status !== 'online'; }).length;
      var kpis = [
        { label: 'Probe Agent', val: onlineCount + '/' + st.agents.length, sub: 'online', color: 'var(--up)' },
        { label: 'Total Aset Dipoll', val: totalPolled, sub: 'via SNMP', color: 'var(--cyan)' },
        { label: 'Site Tercakup', val: siteCount, sub: 'lokasi', color: 'var(--text-100)' },
        { label: 'Config Drift', val: driftCount, sub: 'perlu reload', color: 'var(--warn)' },
      ];
      el.innerHTML = String(h`<div>
        <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
          <div>
            <h1 class="page-title">Agent Management</h1>
            <div class="page-sub">Kelola probe agent (berbasis Telegraf) &amp; lihat config SNMP yang ter-generate dari Asset Registry</div>
          </div>
          <div style="display:flex;gap:8px">
            <button class="btn-sm-outline" data-action="agent-refresh" style="display:inline-flex;align-items:center;gap:6px">${icon('RefreshCw', 13)} Refresh</button>
            <button class="btn-sm-primary" data-action="agent-open-add" style="display:inline-flex;align-items:center;gap:6px">${icon('Plus', 13)} Tambah Probe Agent</button>
          </div>
        </div>

        <div class="g4 mb-4">
          ${kpis.map(function (k) { return h`<div class="kpi"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${k.val}</div><div class="kpi-sub">${k.sub}</div>${icon('Radio', 40, { class: 'kpi-icon' })}</div>`; })}
        </div>

        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Probe Agent</span></div>
          <div style="overflow-x:auto">
            <div class="table-container"><table class="table dtable">
              <thead><tr><th>Nama</th><th>Site</th><th>Host</th><th>Status</th><th>Versi</th><th>Interval</th><th>Aset</th><th></th></tr></thead>
              <tbody>
                ${st.agents.length === 0 ? h`<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Belum ada probe agent.</td></tr>` : ''}
                ${st.agents.map(function (ag) {
                  var s = TEL.AGENT_STATUS[ag.status] || TEL.AGENT_STATUS.online;
                  var count = (byAgent[ag.id] || []).length;
                  return h`<tr data-action="agent-open-detail" data-agent-id="${escAttr(ag.id)}" tabindex="0" aria-label="Detail ${escAttr(ag.name)}" style="cursor:pointer">
                    <td><span class="mono" style="font-size:12px;color:var(--cyan);font-weight:600">${ag.name}</span></td>
                    <td style="font-size:12px;color:var(--text-200)">${ag.site}</td>
                    <td><span class="mono" style="font-size:11px;color:var(--text-300)">${ag.host}</span></td>
                    <td><span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:${s.color}"><span style="width:7px;height:7px;border-radius:50%;background:${s.color}"></span>${s.label}</span></td>
                    <td><span class="mono" style="font-size:11px;color:var(--text-300)">${ag.version}</span></td>
                    <td><span class="mono" style="font-size:11px;color:var(--text-300)">${ag.interval}</span></td>
                    <td><span style="font-weight:600;color:${count ? 'var(--text-100)' : 'var(--text-300)'}">${count}</span></td>
                    <td>${icon('ChevronRight', 15, { style: 'color:var(--text-300)' })}</td>
                  </tr>`;
                })}
              </tbody>
            </table></div>
          </div>
        </div>
      </div>`);
    }

    function detailAssets() {
      var byAgent = assetsByAgent();
      var ag = detailAgent();
      return ag ? (byAgent[ag.id] || []) : [];
    }
    function copyText(text, which) {
      var done = function () {
        st.copied = which;
        if (detailHandle) detailHandle.setBody(detailBody());
        if (st.copyTimer) clearTimeout(st.copyTimer);
        st.copyTimer = setTimeout(function () { st.copied = null; if (!st.disposed && detailHandle) detailHandle.setBody(detailBody()); }, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () {});
      } else { done(); }
    }
    function verify() {
      if (st.verifying) return;
      var ag = detailAgent();
      if (!ag) return;
      st.verifying = true;
      if (detailHandle) detailHandle.setBody(detailBody());
      st.verifyTimer = setTimeout(function () {
        TEL.updateAgent(tenantId, ag.id, { status: 'online', version: ag.version || '1.30.2', last_seen: 'baru saja' });
        st.verifying = false;
        refresh();
        if (!st.disposed) render();
        if (detailHandle) detailHandle.setBody(detailBody());
      }, 1300);
    }
    function fld(label, control) {
      return h`<label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">${label}</span>${control}</label>`;
    }
    function detailBody() {
      var ag = detailAgent();
      if (!ag) st.detailId = null;
      if (!ag) return h`<div style="padding:16px;color:var(--text-300);font-size:12px">Belum ada probe agent dipilih.</div>`;
      var s = TEL.AGENT_STATUS[ag.status] || TEL.AGENT_STATUS.online;
      var script = TEL.installScript(ag);
      var assets = detailAssets();
      return h`<div style="display:flex;flex-direction:column;gap:14px;padding:16px 20px">
        <div style="display:flex;align-items:flex-start;justify-content:space-between">
          <div><h2 style="font-size:15px;font-weight:700;color:var(--text-100);margin:0">${ag.name}</h2>
            <div style="font-size:11.5px;color:var(--text-300);margin-top:2px;display:inline-flex;align-items:center;gap:6px"><span style="width:7px;height:7px;border-radius:50%;background:${s.color}"></span>${s.label} · ${ag.site} · ${ag.host}</div></div>
          <button class="btn-icon-ghost" data-va3-action="agent-close-detail" aria-label="Tutup">${icon('X', 15)}</button>
        </div>
        ${ag.status === 'pending' ? h`<div style="border:1px solid var(--warn);border-radius:var(--radius);background:var(--warn-dim);padding:14px;display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;align-items:center;gap:8px">${icon('ShieldCheck', 15, { style: 'color:var(--warn)' })}<span style="font-size:13px;font-weight:600;color:var(--text-100)">Agent belum terpasang</span><span class="badge badge-warn" style="margin-left:auto;font-size:9px">Pending</span></div>
          <div style="font-size:11.5px;color:var(--text-300);line-height:1.5">Jalankan script di host agent untuk mendaftar otomatis. Verifikasi setelah agent check-in ke controller.</div>
          <div>
            <div style="font-size:10.5px;color:var(--text-300);margin-bottom:5px">Token Pendaftaran</div>
            <div style="display:flex;gap:6px;align-items:center">
              <code style="flex:1;font-family:var(--font-mono);font-size:11.5px;background:var(--bg-base);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;color:var(--cyan);overflow-x:auto;white-space:nowrap">${ag.token || ''}</code>
              <button class="btn-sm-ghost" data-va3-action="agent-copy-token" style="display:inline-flex;align-items:center;gap:5px">${st.copied === 'token' ? icon('Check', 12) + ' Tersalin' : icon('Copy', 12) + ' Salin'}</button>
            </div>
          </div>
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px">
              <span style="font-size:10.5px;color:var(--text-300);display:inline-flex;align-items:center;gap:5px">${icon('Terminal', 12)} Script Install Manual</span>
              <button class="btn-sm-ghost" data-va3-action="agent-copy-script" style="display:inline-flex;align-items:center;gap:5px">${st.copied === 'script' ? icon('Check', 12) + ' Tersalin' : icon('Copy', 12) + ' Salin'}</button>
            </div>
            <pre data-agent-script style="margin:0;background:var(--bg-base);border:1px solid var(--border-base);border-radius:var(--radius);padding:12px 14px;font-size:10.5px;line-height:1.6;font-family:var(--font-mono);color:var(--text-200);overflow-x:auto">${script}</pre>
          </div>
          <button class="btn-sm-primary" data-va3-action="agent-verify" ${st.verifying ? 'disabled' : ''} style="align-self:flex-start;display:inline-flex;align-items:center;gap:6px">${st.verifying ? icon('Loader2', 13, { style: 'animation:spin .9s linear infinite' }) + ' Memverifikasi…' : icon('ShieldCheck', 13) + ' Verifikasi Pemasangan'}</button>
        </div>` : ''}
        <div>
          <div class="sect-lbl mb-1">Aset yang Dipoll (${assets.length})</div>
          ${assets.length === 0 ? h`<div style="font-size:12px;color:var(--text-300);padding:8px 0">Belum ada aset ter-assign ke agent ini.</div>` : h`<div style="display:flex;flex-direction:column;gap:4px;max-height:150px;overflow-y:auto">${assets.map(function (a) { return h`<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:var(--radius)">${icon('Server', 13, { style: 'color:var(--cyan);flex-shrink:0' })}<span style="font-size:12px;color:var(--text-100);font-weight:500">${a.name}</span><span class="mono" style="font-size:10.5px;color:var(--text-300)">${a.ip}</span><span class="tag" style="margin-left:auto;font-size:9.5px">${a.type}</span><span style="font-size:10px;color:var(--text-300);font-family:var(--font-mono)">${a.snmp_version || 'v2c'}</span></div>`; })}</div>`}
        </div>
        <button class="btn-sm-ghost" data-va3-action="agent-remove" style="color:var(--down);align-self:flex-start;display:inline-flex;align-items:center;gap:6px">${icon('Trash2', 12)} Hapus Agent</button>
      </div>`;
    }
    function openDetail(id) {
      st.detailId = id;
      st.copied = null;
      if (detailHandle) { detailHandle.setBody(detailBody()); return; }
      detailHandle = App.ui.drawer.open({
        title: 'Detail probe agent',
        width: 560,
        body: detailBody(),
        onAction: function (act) {
          var ag = detailAgent();
          if (act === 'agent-close-detail') { if (detailHandle) detailHandle.close(); return; }
          if (act === 'agent-copy-token') { if (ag) copyText(ag.token || '', 'token'); return; }
          if (act === 'agent-copy-script') { if (ag) copyText(TEL.installScript(ag), 'script'); return; }
          if (act === 'agent-verify') { verify(); return; }
          if (act === 'agent-remove') {
            if (!ag || !TEL) return;
            App.ui.confirm({ title: 'Hapus Agent', body: 'Hapus agent "' + ag.name + '"?', confirmLabel: 'Hapus Agent', danger: true }).then(function (ok) {
              if (!ok || st.disposed) return;
              TEL.removeAgent(tenantId, ag.id);
              if (detailHandle) detailHandle.close();
              refresh();
              render();
            });
          }
        },
        onClose: function () {
          detailHandle = null;
          if (st.detailId) { st.detailId = null; if (!st.disposed) render(); }
        },
      });
    }
    function addBody() {
      var f = st.addForm;
      return h`<div style="display:flex;flex-direction:column;gap:12px;padding:16px 20px">
        <div style="display:flex;align-items:flex-start;justify-content:space-between">
          <div><h2 style="font-size:15px;font-weight:700;color:var(--text-100);margin:0">Tambah Probe Agent</h2>
            <div style="font-size:11.5px;color:var(--text-300);margin-top:2px">Agent dibuat dengan status <b>Pending</b>; verifikasi setelah script install dijalankan.</div></div>
          <button class="btn-icon-ghost" data-va3-action="agent-close-add" aria-label="Tutup">${icon('X', 15)}</button>
        </div>
        ${fld('Nama Agent', h`<input class="input" data-agent-add-field="name" value="${escAttr(f.name)}" placeholder="mis. telegraf-jkt-02">`)}
        ${fld('Site / Lokasi (dari Site Master)', h`<select class="select w-full" data-agent-add-field="site" style="cursor:pointer"><option value="">— Pilih site —</option>${st.siteOpts.map(function (s) { return h`<option value="${escAttr(s)}"${f.site === s ? ' selected' : ''}>${s}</option>`; })}</select>`)}
        ${fld('Host / IP Collector', h`<input class="input" data-agent-add-field="host" value="${escAttr(f.host)}" placeholder="mis. 10.0.100.6">`)}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          ${fld('Versi Telegraf', h`<input class="input" data-agent-add-field="version" value="${escAttr(f.version)}">`)}
          ${fld('Interval Polling', h`<input class="input" data-agent-add-field="interval" value="${escAttr(f.interval)}" placeholder="30s">`)}
        </div>
        <button class="btn-primary" data-va3-action="agent-save-add" style="display:inline-flex;align-items:center;justify-content:center;gap:6px">${icon('Plus', 14)} Simpan Agent</button>
      </div>`;
    }
    function openAdd() {
      st.showAdd = true;
      if (addHandle) { addHandle.setBody(addBody()); return; }
      addHandle = App.ui.drawer.open({
        title: 'Tambah probe agent',
        body: addBody(),
        onAction: function (act) {
          if (act === 'agent-close-add') { if (addHandle) addHandle.close(); return; }
          if (act === 'agent-save-add') {
            if (!st.addForm.name.trim() || !TEL) return;
            TEL.addAgent(tenantId, Object.assign({}, st.addForm, { status: 'pending', token: TEL.newAgentToken(), last_seen: '—' }));
            if (addHandle) addHandle.close();
            refresh();
            render();
          }
        },
        onClose: function () {
          addHandle = null;
          st.showAdd = false;
          if (!st.disposed) render();
        },
      });
    }

    function onClick(e) {
      if (st.disposed) return;
      var btn = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-action');
      if (act === 'agent-refresh') { refresh(); render(); return; }
      if (act === 'agent-open-add') { openAdd(); return; }
      if (act === 'agent-open-detail') { openDetail(btn.getAttribute('data-agent-id')); }
    }
    function onKeyDown(e) {
      var row = e.target.closest ? e.target.closest('[data-action="agent-open-detail"]') : null;
      if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetail(row.getAttribute('data-agent-id')); }
    }
    function onDocInput(e) {
      var f = e.target.getAttribute ? e.target.getAttribute('data-agent-add-field') : null;
      if (!f) return;
      st.addForm[f] = e.target.value;
    }

    return App.lib('lib/api.js').then(function (api) { API = api; return App.lib('lib/telegraf.js'); })
      .then(function (tel) { TEL = tel; return App.lib('lib/groups.js'); })
      .then(function (grp) {
        GRP = grp;
        el.addEventListener('click', onClick);
        el.addEventListener('keydown', onKeyDown);
        document.addEventListener('input', onDocInput);
        refresh();
        render();
        if (tenantId && API && API.Assets) {
          API.Assets.list(tenantId).then(function (d) {
            if (st.disposed) return;
            st.assets = d || [];
            render();
            if (detailHandle) detailHandle.setBody(detailBody());
          }).catch(function () {});
          API.Sites.list(tenantId).then(function (rows) {
            if (st.disposed) return;
            st.siteOpts = (rows || []).filter(function (s) { return s.active !== false; }).map(function (s) { return s.name; });
            if (addHandle) addHandle.setBody(addBody());
          }).catch(function () {});
        }
        return function cleanup() {
          st.disposed = true;
          if (st.copyTimer) clearTimeout(st.copyTimer);
          if (st.verifyTimer) clearTimeout(st.verifyTimer);
          el.removeEventListener('click', onClick);
          el.removeEventListener('keydown', onKeyDown);
          document.removeEventListener('input', onDocInput);
          if (detailHandle) { try { detailHandle.close(); } catch (e) {} detailHandle = null; }
          if (addHandle) { try { addHandle.close(); } catch (e) {} addHandle = null; }
        };
      })
      .catch(function (e) {
        el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e && e.message ? e.message : e}</div>`);
        return function () {};
      });
  }

  window.TelegrafAgents = { mount: mount };
})();
