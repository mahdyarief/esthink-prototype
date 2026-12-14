// Device Profile Type — port of HEAD:src/screens/DeviceProfiles.jsx.
// Libs: lib/deviceProfiles.js (loadProfiles, addProfile, updateProfile, removeProfile,
// mappedCount, mappingStatus, channelMapped, DOMAINS, domainLabel, ASSET_TYPES,
// protocolsFor, DATATYPES, STATUSES, channelsFor, channelFrom, contractMetricsFor,
// rawLabelFor, genCode).
App.page('device-profiles', async function (el, ctx) {
  var h = App.h;
  var DP;
  try {
    DP = await App.lib('lib/deviceProfiles.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var STC = { Aktif: 'badge-up', Draft: 'badge-warn', Nonaktif: 'badge-unknown' };
  function emptyDraft(domain) {
    var assetType = DP.ASSET_TYPES[domain][0];
    var protocol = DP.protocolsFor(domain)[0];
    return { code: '', name: '', domain: domain, assetType: assetType, protocol: protocol, status: 'Aktif', channels: DP.channelsFor(assetType) };
  }
  var st = {
    disposed: false,
    profiles: DP.loadProfiles(ctx.tenantId) || [],
    filter: 'all',
    editId: null,
    draft: emptyDraft('mfg'),
    err: '',
    pick: null,
    pickQ: '',
  };
  function closePick() { st.pick = null; st.pickQ = ''; }
  function setD(k, v) { st.draft[k] = v; }
  function setCh(i, k, v) { st.draft.channels[i][k] = v; }
  function delCh(i) { st.draft.channels.splice(i, 1); }
  function addChannels(names) {
    var pool = DP.contractMetricsFor(st.draft.assetType);
    var add = names.map(function (n) {
      var hit = null;
      pool.forEach(function (x) { if (x.m === n) hit = x; });
      return hit;
    }).filter(Boolean).map(DP.channelFrom);
    if (add.length) st.draft.channels = (st.draft.channels || []).concat(add);
  }
  function setDomain(dv) {
    var at = DP.ASSET_TYPES[dv][0], pr = DP.protocolsFor(dv)[0];
    st.draft.domain = dv; st.draft.protocol = pr; st.draft.assetType = at;
    st.draft.channels = DP.channelsFor(at);
  }
  function setAsset(at) {
    closePick();
    st.draft.assetType = at;
    st.draft.channels = DP.channelsFor(at, st.draft.channels);
  }
  function openAdd() {
    st.draft = emptyDraft(st.filter === 'all' ? 'mfg' : st.filter);
    st.err = ''; closePick(); st.editId = 'new'; render();
  }
  function openEdit(p) {
    st.draft = {
      code: p.code, name: p.name, domain: p.domain, assetType: p.assetType,
      protocol: p.protocol, status: p.status || 'Aktif', version: p.version,
      channels: (p.channels || []).length ? p.channels.slice() : DP.channelsFor(p.assetType),
    };
    st.err = ''; closePick(); st.editId = p.id; render();
  }
  function close() { st.err = ''; st.editId = null; render(); }
  function save() {
    if (!st.draft.name.trim()) { st.err = 'Brand/Model wajib diisi.'; render(); return; }
    var map = DP.mappingStatus(st.draft);
    if (!map.total) { st.err = 'Profil harus memuat minimal satu metric — tambahkan dari daftar di bawah tabel.'; render(); return; }
    if (!map.complete) {
      st.err = 'Metric yang dipakai wajib punya sumber. Belum terisi (' + map.missing.length + '): ' + map.missing.join(', ') + '. Metric yang memang tidak dimiliki perangkat sebaiknya dihapus, bukan dibiarkan kosong.';
      render();
      return;
    }
    var code = st.draft.code.trim() || DP.genCode(st.draft.assetType, st.draft.name);
    function taken(c) {
      var hit = false;
      st.profiles.forEach(function (p) { if (p.code === c && p.id !== st.editId) hit = true; });
      return hit;
    }
    if (st.draft.code.trim() && taken(code)) { st.err = 'Device Profile ID "' + code + '" sudah dipakai — harus unik.'; render(); return; }
    if (!st.draft.code.trim()) { var base = code, n = 2; while (taken(code)) code = base + '-' + (n++); }
    if (st.editId === 'new') st.profiles = DP.addProfile(ctx.tenantId, Object.assign({}, st.draft, { code: code }));
    else st.profiles = DP.updateProfile(ctx.tenantId, st.editId, Object.assign({}, st.draft, { code: code, version: (st.draft.version || 1) + 1 }));
    close();
  }
  function del(p) { st.profiles = DP.removeProfile(ctx.tenantId, p.id); render(); }

  function fieldHtml(label, control) {
    return h`<label style="display:flex;flex-direction:column;gap:6px"><span style="font-size:12px;color:var(--text-300)">${label}</span>${control}</label>`;
  }
  var cellInp = 'padding:5px 7px;font-size:11.5px;width:100%;background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);color:var(--text-100);outline:none;box-sizing:border-box';

  function render() {
    if (st.disposed) return;
    var shown = st.profiles.filter(function (p) { return st.filter === 'all' || p.domain === st.filter; });
    var groups = {};
    shown.forEach(function (p) { (groups[p.assetType] || (groups[p.assetType] = [])).push(p); });
    var groupKeys = Object.keys(groups).sort();
    var raw = DP.rawLabelFor(st.draft.protocol);
    var mapDraft = DP.mappingStatus(st.draft);

    var listHtml = groupKeys.length === 0
      ? h`<div class="card p-[15px] gap-0" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada device profile type</div>`
      : groupKeys.map(function (at) {
        return h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:14px">
          <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:8px;background:var(--bg-overlay)">
            ${App.icon('Layers', 13, { style: 'color:var(--cyan)' })}
            <span class="sect-lbl" style="margin:0">${at}</span>
            <span style="font-size:10.5px;color:var(--text-300)">· ${groups[at].length} brand/model · ${DP.domainLabel(groups[at][0].domain)}</span>
          </div>
          <div style="overflow-x:auto"><div class="table-container"><table class="table dtable" style="min-width:720px">
            <thead><tr><th>Device Profile ID</th><th>Brand / Model</th><th>Protokol / Adapter</th><th>Metric terpetakan</th><th>Status</th><th></th></tr></thead>
            <tbody>
              ${groups[at].map(function (p) {
                var mapped = DP.mappedCount(p);
                var map = DP.mappingStatus(p);
                return h`<tr>
                  <td class="mono" style="color:var(--cyan);font-size:11px">${p.code}</td>
                  <td style="font-size:12px;color:var(--text-100);font-weight:500"><span style="display:flex;align-items:center;gap:7px">${App.icon('Cpu', 13, { style: 'color:var(--text-300)' })}${p.name}</span></td>
                  <td><span class="tag" style="font-size:9.5px">${p.protocol}</span></td>
                  <td style="font-size:11px;font-family:var(--font-mono);color:${map.complete ? 'var(--up)' : 'var(--warn)'}">${mapped} metric${!map.complete ? h`<div style="font-size:9.5px;color:var(--warn);font-family:inherit;margin-top:2px;max-width:190px;line-height:1.4" title="Belum dipetakan: ${map.missing.join(', ')}">${map.missing.length} belum dipetakan</div>` : ''}</td>
                  <td><span class="badge ${STC[p.status] || 'badge-info'}" style="font-size:9px">${p.status || 'Aktif'}</span></td>
                  <td><div style="display:flex;gap:6px">
                    <button type="button" class="btn-sm-ghost" data-action="edit" data-id="${p.id}" title="Edit" aria-label="Edit ${p.name}" style="padding:3px 8px">${App.icon('Edit2', 12)}</button>
                    <button type="button" class="btn-sm-ghost" data-action="delete" data-id="${p.id}" title="Hapus" aria-label="Hapus ${p.name}" style="padding:3px 8px;color:var(--down)">${App.icon('Trash2', 12)}</button>
                  </div></td>
                </tr>`;
              })}
            </tbody>
          </table></div></div>
        </div>`;
      });

    var used = {};
    (st.draft.channels || []).forEach(function (c) { used[c.metric] = true; });
    var rest = DP.contractMetricsFor(st.draft.assetType).filter(function (mt) { return !used[mt.m]; });
    var q = st.pickQ.trim().toLowerCase();
    var hits = rest.filter(function (mt) { return !q || (mt.m + ' ' + mt.tbl + ' ' + mt.u).toLowerCase().indexOf(q) !== -1; });
    var sel = st.pick || [];
    var allHit = hits.length > 0 && hits.every(function (mt) { return sel.indexOf(mt.m) !== -1; });
    var blocked = !st.draft.name.trim() || !mapDraft.complete;
    var why = !st.draft.name.trim() ? 'Brand/Model wajib diisi'
      : (!mapDraft.complete ? (mapDraft.total - mapDraft.mapped) + ' metric belum dipetakan: ' + mapDraft.missing.join(', ') : undefined);

    var modal = '';
    if (st.editId) {
      modal = h`<div style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:90;display:flex;align-items:center;justify-content:center;padding:20px" data-action="modal-overlay">
        <div role="dialog" aria-modal="true" aria-label="${st.editId === 'new' ? 'Buat Device Profile Type' : 'Edit Device Profile Type'}" data-modal-dialog style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:820px;max-width:96vw;max-height:92vh;overflow:auto;box-shadow:0 24px 64px rgba(0,0,0,.5)">
          <div style="padding:16px 20px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center;position:sticky;top:0;background:var(--bg-elevated);z-index:1">
            <h2 style="font-size:15px;font-weight:700;color:var(--text-100)">${st.editId === 'new' ? 'Buat Device Profile Type' : 'Edit Device Profile Type'}</h2>
            <button type="button" class="btn-sm-ghost" data-action="close" aria-label="Tutup">${App.icon('X', 14)}</button>
          </div>
          <div style="padding:20px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px">
            ${fieldHtml('Brand / Model', h`<input class="input" data-draft-field="name" placeholder="cth. Schneider PM5560" value="${st.draft.name}">`)}
            ${fieldHtml('Device Profile ID · kunci unik', h`<input class="input" data-draft-field="code" style="font-family:var(--font-mono)" placeholder="${DP.genCode(st.draft.assetType, st.draft.name)}" value="${st.draft.code}">`)}
            ${fieldHtml('Status', h`<select class="select w-full" data-draft-field="status" style="cursor:pointer">${DP.STATUSES.map(function (s) { return h`<option value="${s}" ${s === st.draft.status ? 'selected' : ''}>${s}</option>`; })}</select>`)}
            ${fieldHtml('Modul', h`<select class="select w-full" data-draft-field="domain" style="cursor:pointer">${DP.DOMAINS.map(function (d) { return h`<option value="${d.key}" ${d.key === st.draft.domain ? 'selected' : ''}>${d.label}</option>`; })}</select>`)}
            ${fieldHtml('Protokol / Adapter · MVP ' + DP.domainLabel(st.draft.domain), h`<select class="select w-full" data-draft-field="protocol" style="cursor:${DP.protocolsFor(st.draft.domain).length > 1 ? 'pointer' : 'default'}" ${DP.protocolsFor(st.draft.domain).length === 1 ? App.raw('disabled') : ''}>${DP.protocolsFor(st.draft.domain).map(function (p) { return h`<option value="${p}" ${p === st.draft.protocol ? 'selected' : ''}>${p}</option>`; })}</select>`)}
            ${fieldHtml('Asset Type (kanonik)', h`<select class="select w-full" data-draft-field="assetType" style="cursor:pointer">${(DP.ASSET_TYPES[st.draft.domain] || []).map(function (a) { return h`<option value="${a}" ${a === st.draft.assetType ? 'selected' : ''}>${a}</option>`; })}</select>`)}
          </div>

          <div style="padding:0 20px 8px">
            <div class="sect-lbl mb-2" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              ${App.icon('Link2', 13, { style: 'color:var(--cyan)' })} Mapping metric (${st.draft.assetType}) — sumber via <b style="color:var(--cyan)">${st.draft.protocol}</b>
              <span style="margin-left:auto;font-size:10.5px;font-family:var(--font-mono);color:${mapDraft.complete ? 'var(--up)' : 'var(--warn)'}">${(st.draft.channels || []).filter(DP.channelMapped).length} metric terpetakan${!mapDraft.complete ? ' · ' + mapDraft.missing.length + ' belum punya sumber' : ''}</span>
            </div>
            <div style="overflow-x:auto;border:1px solid var(--border-dim);border-radius:8px"><div class="table-container"><table class="table dtable" style="min-width:900px">
              <thead><tr><th>Metric (backend)</th><th title="Kosong = scalar; selain itu nama tabel SNMP yang di-walk bersama">Tabel</th><th>envelopeKey (→ REST)</th><th>${raw.label} (Telegraf)</th><th>Datatype</th><th>Scale</th><th>Offset</th><th>Unit</th><th></th></tr></thead>
              <tbody>
                ${(st.draft.channels || []).length === 0 ? h`<tr><td colspan="9" style="text-align:center;padding:18px;color:var(--text-300);font-size:11.5px">Belum ada metric — tambahkan dari daftar di bawah tabel.</td></tr>` : ''}
                ${(st.draft.channels || []).map(function (c, i) {
                  var mapped = DP.channelMapped(c);
                  var scaleDis = !!c.is_tag;
                  return h`<tr>
                    <td style="font-family:var(--font-mono);font-size:11.5px;color:${mapped ? 'var(--up)' : 'var(--text-200)'}">${mapped ? '● ' : '○ '}${c.metric}${c.is_tag ? h`<span title="Dipakai sebagai label (tag), bukan angka yang diukur" style="margin-left:6px;font-size:9px;color:var(--text-300);border:1px solid var(--border-dim);border-radius:3px;padding:0 4px">tag</span>` : ''}</td>
                    <td style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${c.table || 'scalar'}${c.index_as_tag ? h`<span title="Nilainya dari index baris, bukan dari OID"> · idx</span>` : ''}</td>
                    <td><input class="input" data-ch-field="envelopeKey" data-ch-index="${i}" style="${cellInp};font-family:var(--font-mono);min-width:120px" placeholder="activePower" value="${c.envelopeKey || ''}"></td>
                    <td>${c.index_as_tag ? h`<span style="font-size:11px;color:var(--text-300);font-style:italic" title="Nilainya diambil dari index baris tabel, bukan dari OID">dari index baris</span>` : h`<input class="input" data-ch-field="raw" data-ch-index="${i}" style="${cellInp};font-family:var(--font-mono);min-width:150px" placeholder="${raw.ph}" value="${c.raw || ''}">`}</td>
                    <td><select class="select w-full" data-ch-field="datatype" data-ch-index="${i}" style="${cellInp};cursor:pointer;width:auto">${DP.DATATYPES.map(function (d) { return h`<option value="${d}" ${d === c.datatype ? 'selected' : ''}>${d}</option>`; })}</select></td>
                    <td><input class="input" data-ch-field="scale" data-ch-index="${i}" style="${cellInp};width:64px;font-family:var(--font-mono);opacity:${scaleDis ? 0.4 : 1}" ${scaleDis ? App.raw('disabled') : ''} value="${c.scale}"></td>
                    <td><input class="input" data-ch-field="offset" data-ch-index="${i}" style="${cellInp};width:64px;font-family:var(--font-mono);opacity:${scaleDis ? 0.4 : 1}" ${scaleDis ? App.raw('disabled') : ''} value="${c.offset}"></td>
                    <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${c.unit}</td>
                    <td><button type="button" class="btn-sm-ghost" data-action="del-channel" data-index="${i}" title="Hapus metric ${c.metric}" aria-label="Hapus metric ${c.metric}" style="padding:2px 6px;color:var(--down)">${App.icon('Trash2', 12)}</button></td>
                  </tr>`;
                })}
              </tbody>
            </table></div></div>

            <div style="margin-top:10px">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn-sm-outline" data-action="toggle-picker" ${rest.length ? '' : App.raw('disabled')}>${App.icon('Plus', 12)} Tambah metric${rest.length ? ' (' + rest.length + ' tersedia)' : ' — semua sudah dipakai'}</button>
                <span style="font-size:10.5px;color:var(--text-300);line-height:1.5">Metric yang tidak dimiliki perangkat boleh dihapus lewat ikon tong sampah, dan bisa ditambahkan lagi dari sini.</span>
              </div>
              ${st.pick ? h`<div style="margin-top:8px;border:1px solid var(--border-base);border-radius:8px;background:var(--bg-overlay)">
                <div style="display:flex;align-items:center;gap:8px;padding:9px 11px;border-bottom:1px solid var(--border-dim)">
                  ${App.icon('Search', 13, { style: 'color:var(--text-300);flex-shrink:0' })}
                  <input class="input" data-picker-search value="${st.pickQ}" aria-label="Cari metric" placeholder="Cari metric, tabel, atau satuan — mis. interface, bgp, percent" style="${cellInp};flex:1;border:none;background:transparent">
                  <span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${hits.length} hasil</span>
                  <button type="button" class="btn-sm-ghost" data-action="pick-all" style="font-size:10.5px;padding:2px 7px" ${hits.length ? '' : App.raw('disabled')}>${allHit ? 'Batal pilih semua' : 'Pilih semua hasil'}</button>
                </div>
                <div style="max-height:220px;overflow-y:auto;padding:4px 0">
                  ${hits.length === 0 ? h`<div style="padding:14px 12px;font-size:11.5px;color:var(--text-300);text-align:center">Tidak ada metric kontrak yang cocok.</div>` : ''}
                  ${hits.map(function (mt) {
                    return h`<label style="display:flex;align-items:center;gap:9px;padding:5px 12px;cursor:pointer;font-size:12px">
                      <input class="input" type="checkbox" data-action="pick-toggle" data-metric="${mt.m}" style="width:auto" ${sel.indexOf(mt.m) !== -1 ? App.raw('checked') : ''}>
                      <span style="font-family:var(--font-mono);color:var(--text-100)">${mt.m}</span>
                      <span style="font-size:10.5px;color:var(--text-300)">${mt.tbl || 'scalar'}${mt.u ? ' · ' + mt.u : ''}</span>
                      ${mt.tag ? h`<span style="font-size:9px;color:var(--text-300);border:1px solid var(--border-dim);border-radius:3px;padding:0 4px">tag</span>` : ''}
                    </label>`;
                  })}
                </div>
                <div style="display:flex;align-items:center;gap:8px;padding:9px 11px;border-top:1px solid var(--border-dim)">
                  <span style="font-size:11px;color:var(--text-300)">${sel.length} dipilih</span>
                  <button type="button" class="btn-sm-ghost" data-action="close-picker" style="margin-left:auto">Tutup</button>
                  <button type="button" class="btn-sm-primary" data-action="apply-picker" ${sel.length ? '' : App.raw('disabled')}>${App.icon('Plus', 12)} Tambah${sel.length ? ' ' + sel.length + ' metric' : ''}</button>
                </div>
              </div>` : ''}
            </div>
            <span style="font-size:10.5px;color:var(--text-300);margin-top:8px;display:inline-flex;align-items:center;gap:5px;line-height:1.5">${App.icon('Check', 11, { style: 'color:var(--up)' })} 3 lapis: <b style="color:var(--text-200)">metric</b> = nama seragam backend · <b style="color:var(--text-200)">envelopeKey</b> = JSON key ke REST API · <b style="color:var(--text-200)">raw</b> = OID/register/NodeId disimpan di Telegraf untuk polling.</span>
          </div>

          <div style="padding:14px 20px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px;align-items:center;position:sticky;bottom:0;background:var(--bg-elevated)">
            ${st.err ? h`<span style="margin-right:auto;font-size:11.5px;color:var(--down)">${st.err}</span>` : ''}
            ${blocked ? h`<span style="flex:1;font-size:11px;color:var(--warn);line-height:1.45;text-align:left">${why}</span>` : ''}
            <button type="button" class="btn-sm-outline" data-action="close">Batal</button>
            <button type="button" class="btn-sm-primary" data-action="save" ${blocked ? App.raw('disabled') : ''} title="${why || ''}">${st.editId === 'new' ? 'Buat' : 'Simpan'}</button>
          </div>
        </div>
      </div>`;
    }

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Device Profile Type</h1>
          <div class="page-sub">Katalog per <b>brand/model</b> → asset type kanonik. Pilih protokol &amp; asset type → petakan sumber raw ke <b>metric baku</b> (ATMD).</div>
        </div>
        <button type="button" class="btn-sm-primary" data-action="open-add">${App.icon('Plus', 13)} Buat Device Profile Type</button>
      </div>

      <div class="card p-[15px] gap-0" style="margin-bottom:16px;display:flex;align-items:center;gap:10px;padding:12px 16px">
        ${App.icon('Info', 15, { style: 'color:var(--cyan);flex-shrink:0' })}
        <span style="font-size:11.5px;color:var(--text-200);line-height:1.5">Alur: (1) pilih <b>protokol</b> (dibatasi per modul) → (2) pilih <b>asset type</b> → metric IoT baku muncul otomatis → (3) petakan sumber raw tiap metric. Metric turunan/manual dihitung backend (tidak dipetakan). Registry asset pilih profile → warisi mapping.</span>
      </div>

      <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;flex-wrap:wrap">
        ${['all'].concat(DP.DOMAINS.map(function (d) { return d.key; })).map(function (k) {
          return h`<button type="button" class="${st.filter === k ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="filter" data-filter="${k}">${k === 'all' ? 'Semua' : DP.domainLabel(k)}<span style="margin-left:6px;opacity:.7">${k === 'all' ? st.profiles.length : st.profiles.filter(function (p) { return p.domain === k; }).length}</span></button>`;
        })}
        <span style="margin-left:auto;font-size:11px;color:var(--text-300)">${shown.length} profile · ${groupKeys.length} asset type</span>
      </div>

      ${listHtml}
      ${modal}
    </div>`);
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    var id = t.getAttribute('data-id');
    if (a === 'modal-overlay') { if (e.target === t) close(); return; }
    if (a === 'filter') { st.filter = t.getAttribute('data-filter'); render(); return; }
    if (a === 'open-add') { openAdd(); return; }
    if (a === 'edit') {
      var p = null;
      st.profiles.forEach(function (x) { if (String(x.id) === id) p = x; });
      if (p) openEdit(p);
      return;
    }
    if (a === 'delete') {
      var d = null;
      st.profiles.forEach(function (x) { if (String(x.id) === id) d = x; });
      if (d) del(d);
      return;
    }
    if (a === 'close' || a === 'cancel') { close(); return; }
    if (a === 'save') { save(); return; }
    if (a === 'del-channel') { delCh(Number(t.getAttribute('data-index'))); render(); return; }
    if (a === 'toggle-picker') { if (st.pick) closePick(); else st.pick = []; render(); return; }
    if (a === 'close-picker') { closePick(); render(); return; }
    if (a === 'pick-all') {
      var sel = st.pick || [];
      var used = {};
      (st.draft.channels || []).forEach(function (c) { used[c.metric] = true; });
      var rest = DP.contractMetricsFor(st.draft.assetType).filter(function (mt) { return !used[mt.m]; });
      var q2 = st.pickQ.trim().toLowerCase();
      var hits = rest.filter(function (mt) { return !q2 || (mt.m + ' ' + mt.tbl + ' ' + mt.u).toLowerCase().indexOf(q2) !== -1; });
      var allHit = hits.length > 0 && hits.every(function (mt) { return sel.indexOf(mt.m) !== -1; });
      if (allHit) st.pick = sel.filter(function (m) { return !hits.some(function (x) { return x.m === m; }); });
      else {
        var merged = sel.slice();
        hits.forEach(function (mt) { if (merged.indexOf(mt.m) === -1) merged.push(mt.m); });
        st.pick = merged;
      }
      render();
      return;
    }
    if (a === 'apply-picker') { addChannels(st.pick || []); closePick(); render(); return; }
  }
  function onChange(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (t && t.getAttribute('data-action') === 'pick-toggle') {
      var m = t.getAttribute('data-metric');
      var cur = st.pick || [];
      st.pick = t.checked ? (cur.indexOf(m) !== -1 ? cur : cur.concat([m])) : cur.filter(function (x) { return x !== m; });
      render();
      return;
    }
    var df = e.target.closest ? e.target.closest('[data-draft-field]') : null;
    if (df) {
      var k = df.getAttribute('data-draft-field');
      if (k === 'domain') setDomain(df.value);
      else if (k === 'assetType') setAsset(df.value);
      else if (k === 'protocol') st.draft.protocol = df.value;
      else st.draft[k] = df.value;
      render();
      return;
    }
    var cf = e.target.closest ? e.target.closest('[data-ch-field]') : null;
    if (cf) {
      var idx = Number(cf.getAttribute('data-ch-index'));
      var ck = cf.getAttribute('data-ch-field');
      if (st.draft.channels[idx]) st.draft.channels[idx][ck] = cf.value;
    }
  }
  function onInput(e) {
    if (st.disposed) return;
    var df = e.target.closest ? e.target.closest('[data-draft-field]') : null;
    if (df) {
      var k = df.getAttribute('data-draft-field');
      if (k === 'name' || k === 'code') st.draft[k] = df.value;
      return;
    }
    var cf = e.target.closest ? e.target.closest('[data-ch-field]') : null;
    if (cf) {
      var idx = Number(cf.getAttribute('data-ch-index'));
      var ck = cf.getAttribute('data-ch-field');
      if (st.draft.channels[idx]) st.draft.channels[idx][ck] = cf.value;
      var cell = cf.closest('td');
      if (cell) {
        var first = cell.parentNode ? cell.parentNode.querySelector('td') : null;
        if (first) first.style.color = DP.channelMapped(st.draft.channels[idx]) ? 'var(--up)' : 'var(--text-200)';
      }
      return;
    }
    var ps = e.target.closest ? e.target.closest('[data-picker-search]') : null;
    if (ps) { st.pickQ = ps.value; render(); }
  }
  function onKeydown(e) {
    if (st.disposed) return;
    if (e.key === 'Escape' && st.editId) close();
  }

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('input', onInput);
  el.addEventListener('keydown', onKeydown);
  render();
  return function () {
    st.disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('change', onChange);
    el.removeEventListener('input', onInput);
    el.removeEventListener('keydown', onKeydown);
  };
});
