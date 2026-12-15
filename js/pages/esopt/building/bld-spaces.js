// Building · Gedung & Ruang — port of HEAD:src/screens/BldSpaces.jsx.
// Libs: lib/bldOps.js, lib/bldCompleteness.js; helper building-ui.js; modals via App.ui.modal.open.
App.page('bld-spaces', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var OPS, BC;
  try {
    await App.load('js/pages/esopt/building/shared/building-ui.js');
    OPS = await App.lib('lib/bldOps.js'); BC = await App.lib('lib/bldCompleteness.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var B = window.BldUi, tenantId = ctx.tenantId || null;
  var critC = { Tinggi: 'var(--down)', Sedang: 'var(--warn)', Rendah: 'var(--text-300)' };
  var TH = ['Kode', 'Zona / Ruang', 'Tingkat', 'Klasifikasi', 'Usable m²', 'Criticality', 'Sumber utilisasi', 'Aset', 'Aksi'];
  var KIND_C = { kapasitas: 'var(--cyan)', waktu: '#a855f7' };
  var st = { rows: OPS.Spaces.all(tenantId), empty: OPS.buildingsWithoutSpaces(tenantId), search: '', closed: {}, openZ: {}, hours: OPS.loadOpHours(tenantId), comp: BC.zoneCompleteness(tenantId), tpls: OPS.loadSpaceTemplates(tenantId) };
  var modals = [];
  function tpl(cls) { return OPS.spaceTemplate(st.tpls, cls); }
  function floorKeyLocal(f) { var m = /^B(\d+)/i.exec(f || ''); if (m) return -Number(m[1]); var m2 = String(f || '').match(/\d+/); return m2 ? Number(m2[0]) : 0; }
  function setRows(r) { st.rows = r; st.comp = BC.zoneCompleteness(tenantId); }
  function closeModals() { modals.forEach(function (m) { try { m.close(); } catch (e) {} }); modals = []; }
  function zoneUsageHtml(r) {
    var boxSt = 'background:var(--bg-card);border:1px solid var(--border-dim);border-radius:8px;padding:10px 14px';
    var lblSt = 'font-size:10.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:0.4px;font-weight:600';
    var bigSt = 'font-family:var(--font-mono);font-size:20px;font-weight:700;color:var(--text-100)';
    if (!r.utilKind) return h`<div style="font-size:11.5px;color:var(--text-300)">Zona ini tidak dipantau, jadi tidak ada data okupansi maupun utilisasi. Pilih sumber utilisasi (sensor people counting, sensor okupansi, atau catatan badge) lewat Edit bila ruang ini perlu dipantau.</div>`;
    var sst = OPS.spaceStatus(r, tenantId);
    var statusBadge = h`<span class="badge ${OPS.SPACE_STATUS_META[sst].c}" style="font-size:9px">${OPS.SPACE_STATUS_META[sst].l}</span>`;
    if (r.utilKind === 'kapasitas') {
      var c = OPS.capacityUtil(r);
      return h`<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:stretch">
        <div style="${boxSt};min-width:260px;border-left:3px solid ${c && c.over ? 'var(--down)' : KIND_C.kapasitas}">
          <div style="${lblSt}">${icon('Users', 11, { style: 'vertical-align:-1px' })} Utilisasi kapasitas</div>
          ${c ? h`<div style="display:flex;align-items:baseline;gap:8px;margin-top:4px"><span style="${bigSt};color:${c.over ? 'var(--down)' : 'var(--text-100)'}">${c.pct}%</span>${c.over ? h`<span class="badge badge-critical" style="font-size:9px">Melebihi kapasitas</span>` : ''}</div>
          <div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;margin:6px 0"><div style="width:${Math.min(100, c.pct)}%;height:100%;background:${c.over ? 'var(--down)' : KIND_C.kapasitas}"></div></div>
          <div style="font-size:11.5px;color:var(--text-200)"><b>${c.people}</b> orang terbaca ÷ kapasitas <b>${c.capacity}</b> orang${c.over ? ' · lebih ' + (c.people - c.capacity) + ' orang' : ''}</div>
          ${!c.over ? h`<div style="margin-top:6px;display:flex;gap:6px;align-items:center;font-size:11px;color:var(--text-300)">Status ${statusBadge}${r.lowDays > 0 ? ' · ' + r.lowDays + ' hari di bawah ambang' : ''}</div>` : ''}`
          : h`<div style="font-size:11.5px;color:var(--text-300);margin-top:4px">${Number(r.capacity) > 0 ? 'Menunggu data jumlah orang dari sumber.' : 'Kapasitas ruang belum diisi; lengkapi lewat Edit.'}</div>`}
        </div>
        <div style="${boxSt};flex:1;min-width:220px;font-size:11.5px;color:var(--text-200);line-height:1.7">
          <div>Sumber: <b>${r.occSource}</b>${r.sensor ? h`<span style="font-family:var(--font-mono)"> · ${r.sensor}</span>` : ''}</div>
          <div style="color:var(--text-300)">${r.occSource === 'Access log badge' ? 'Jumlah orang dihitung dari catatan badge access control' : 'Sensor people counting menghitung jumlah orang di ruang'}, jadi hasilnya persentase terhadap kapasitas dan bisa lebih dari 100%. Lama pemakaian ruang (utilisasi waktu) butuh sensor okupansi.</div>
        </div></div>`;
    }
    var t = OPS.timeUsage(r, tenantId, st.hours);
    if (!t) return h`<div style="font-size:11.5px;color:var(--text-300)">Sumber: sensor okupansi <span style="font-family:var(--font-mono)">${r.sensor}</span>. Menunggu data dari sensor.</div>`;
    var maxH = Math.max.apply(null, t.hourly);
    return h`<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:stretch">
      <div style="${boxSt};min-width:220px;border-left:3px solid ${KIND_C.waktu}">
        <div style="${lblSt}">${icon('Timer', 11, { style: 'vertical-align:-1px' })} Utilisasi waktu</div>
        <div style="display:flex;align-items:baseline;gap:8px;margin-top:4px"><span style="${bigSt}">${String(t.hoursDay).replace('.', ',')} jam</span><span style="font-size:11px;color:var(--text-300)">/ hari</span></div>
        <div style="font-size:11.5px;color:var(--text-200)">÷ 24 jam = <b>${String(t.pct).replace('.', ',')}%</b> · rata-rata 30 hari</div>
        <div style="margin-top:6px;display:flex;gap:6px;align-items:center;font-size:11px;color:var(--text-300)">Status ${statusBadge}${r.lowDays > 0 ? ' · ' + r.lowDays + ' hari di bawah ambang' : ''}</div>
      </div>
      <div style="${boxSt};flex:1;min-width:300px">
        <div style="display:flex;align-items:center;margin-bottom:6px"><span style="${lblSt}">Paling sering dipakai: <span style="color:var(--text-100);text-transform:none">pukul ${OPS.hourLabel(t.peakHour)}</span></span><span style="margin-left:auto;font-size:10.5px;color:var(--text-300)">Sensor <span style="font-family:var(--font-mono)">${r.sensor}</span></span></div>
        <div style="display:flex;align-items:flex-end;gap:2px;height:44px" aria-label="Profil pemakaian per jam">${t.hourly.map(function (v, hh) { return h`<div title="${OPS.hourLabel(hh)} · ${Math.round(v * 60)} menit/hari" style="flex:1;height:${Math.max(4, 100 * v / maxH)}%;background:${hh === t.peakHour ? KIND_C.waktu : 'var(--border-base)'};border-radius:2px"></div>`; })}</div>
        <div style="display:flex;justify-content:space-between;font-size:9.5px;color:var(--text-300);font-family:var(--font-mono);margin-top:2px"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
        <button type="button" class="btn-sm-ghost" style="margin-top:6px;padding:2px 8px;font-size:11px" data-action="sp33-nav-reports">${icon('BarChart3', 12)} Analisis 30 hari di Reports</button>
      </div></div>`;
  }
  function render() {
    var filtered = st.rows.filter(function (r) { return !st.search || (r.code + ' ' + r.zone + ' ' + r.parentZone + ' ' + r.building + ' ' + r.floor + ' ' + r.cls + ' ' + r.site).toLowerCase().indexOf(st.search.toLowerCase()) !== -1; });
    var done = st.rows.filter(function (r) { return r.complete; });
    var todo = st.rows.filter(function (r) { return !r.complete; });
    var totalM2 = done.reduce(function (a, r) { return a + Number(r.usableM2 || 0); }, 0);
    var vacant = done.filter(function (r) { return OPS.spaceStatus(r, tenantId) === 'vacant'; });
    var critical = done.filter(function (r) { return r.critical; });
    var monitored = done.filter(function (r) { return r.utilKind; });
    var overCap = done.filter(function (r) { var c = OPS.capacityUtil(r); return c && c.over; });
    var vp = OPS.bldThreshold(tenantId, 'vacantPct'), vd = OPS.bldThreshold(tenantId, 'vacantDays');
    var tree = {};
    filtered.slice().sort(function (a, b) { return a.site.localeCompare(b.site) || a.building.localeCompare(b.building) || floorKeyLocal(a.floor) - floorKeyLocal(b.floor); }).forEach(function (r) {
      if (!tree[r.buildingId]) tree[r.buildingId] = { name: r.building, site: r.site, floors: {} };
      if (!tree[r.buildingId].floors[r.floor]) tree[r.buildingId].floors[r.floor] = [];
      tree[r.buildingId].floors[r.floor].push(r);
    });
    var kpis = [
      { l: 'Luas Usable', v: totalM2.toLocaleString('id-ID') + ' m²', c: 'var(--cyan)', s: new Set(done.map(function (r) { return r.buildingId; })).size + ' gedung · ' + done.length + ' zona/ruang lengkap' },
      { l: 'Belum Dilengkapi', v: String(todo.length), c: todo.length ? 'var(--warn)' : 'var(--up)', s: todo.length ? 'Belum ikut dihitung di energi, biaya, dan kapasitas' : 'Semua lokasi sudah punya data ruang' },
      { l: 'Zona Kritikal', v: String(critical.length), c: 'var(--down)', s: critical.map(function (r) { return r.zone; }).join(', ') || '—' },
      { l: 'Zona Vacant', v: String(vacant.length), c: vacant.length ? 'var(--warn)' : 'var(--up)', s: vacant.reduce(function (a, r) { return a + Number(r.usableM2); }, 0) + ' m² · < ' + vp + '% selama ≥ ' + vd + ' hari · ' + monitored.length + ' dari ' + done.length + ' zona dipantau' + (overCap.length ? ' · ' + overCap.length + ' melebihi kapasitas' : '') }
    ];
    var bodyRows = '';
    var bids = Object.keys(tree);
    if (bids.length === 0) bodyRows = h`<tr><td colspan="${TH.length}" style="text-align:center;padding:28px;color:var(--text-300);font-size:12px">Belum ada zona atau ruang. Susun gedung, lantai, dan zonanya di Hierarki Lokasi.</td></tr>`;
    bids.forEach(function (bid) {
      var bld = tree[bid];
      var all = []; Object.keys(bld.floors).forEach(function (f) { all = all.concat(bld.floors[f]); });
      var bm2 = all.reduce(function (a, r) { return a + Number(r.usableM2 || 0); }, 0);
      var oh = OPS.opHoursOf(tenantId, bid, st.hours);
      var closedB = !!st.closed[bid];
      bodyRows += String(h`<tr style="background:var(--bg-overlay);cursor:pointer" data-action="sp33-toggle-building" data-id="${bid}"><td colspan="${TH.length}" style="font-size:12px;font-weight:700;color:var(--text-100)">${icon(closedB ? 'ChevronRight' : 'ChevronDown', 12)} ${bld.name}<span style="font-weight:400;color:var(--text-300);margin-left:10px;font-size:11px">${bld.site ? bld.site + ' · ' : ''}${Object.keys(bld.floors).length} lantai · ${bm2.toLocaleString('id-ID')} m² usable</span><span style="font-weight:400;color:var(--text-200);margin-left:16px;font-size:11px">${icon('Clock', 11, { style: 'vertical-align:-1px' })} Jam operasional: ${OPS.opHoursLabel(oh)}</span><button type="button" class="btn-sm-ghost" style="padding:1px 8px;font-size:11px;margin-left:6px" data-action="sp33-oh" data-id="${bid}">Ubah</button></td></tr>`);
      if (!closedB) {
        Object.keys(bld.floors).sort(function (x, y) { return floorKeyLocal(x) - floorKeyLocal(y); }).forEach(function (fl) {
          var zs = bld.floors[fl];
          bodyRows += String(h`<tr><td colspan="${TH.length}" style="font-size:11px;color:var(--cyan);padding-left:28px;font-weight:600">${icon('Layers', 11, { style: 'vertical-align:-1px' })} ${fl === '—' ? 'Tanpa lantai' : fl} <span style="color:var(--text-300);font-weight:400">· ${zs.reduce(function (a, r) { return a + Number(r.usableM2 || 0); }, 0).toLocaleString('id-ID')} m²</span></td></tr>`);
          zs.forEach(function (r) {
            var sst = OPS.spaceStatus(r, tenantId);
            var dash = h`<span style="color:var(--text-300)">—</span>`;
            var cells;
            if (r.complete) {
              var c = st.comp.byNode[r.nodeId];
              var asetCell = (!c || !c.total) ? h`<span style="color:var(--text-300)">—</span>` : h`<button type="button" class="btn-sm-ghost" title="Lihat kelengkapan aset" aria-label="Kelengkapan aset ${r.zone}" data-action="sp33-detail" data-id="${r.nodeId}" style="padding:2px 8px;font-family:var(--font-mono);font-size:11.5px;font-weight:600;color:${c.have === c.total ? 'var(--up)' : c.have ? 'var(--warn)' : 'var(--down)'}">${c.have}/${c.total}</button>`;
              cells = h`<td><span class="tag" style="font-size:9.5px">${r.cls}</span></td><td style="text-align:right;font-family:var(--font-mono);font-size:12px">${Number(r.usableM2).toLocaleString('id-ID')}</td><td><span style="font-size:11px;color:${critC[r.crit]};font-weight:600">${r.crit}</span></td><td style="font-size:11px;color:var(--text-300);white-space:nowrap">${r.utilKind ? h`<span style="font-size:10px;font-weight:600;color:${KIND_C[r.utilKind]}">${r.utilKind === 'kapasitas' ? 'Kapasitas' : 'Waktu'}</span><span style="font-family:var(--font-mono);color:var(--text-200);margin-left:6px">${r.sensor || 'Catatan badge'}</span>` : h`<span style="font-style:italic">Tidak dipantau</span>`}</td><td>${asetCell}</td><td><div style="display:flex;gap:6px"><button type="button" class="btn-sm-ghost" title="Edit data ruang" aria-label="Edit ${r.zone}" data-action="sp33-edit" data-id="${r.nodeId}" style="padding:3px 8px">${icon('Edit2', 12)}</button><button type="button" class="btn-sm-ghost" title="Kosongkan data ruang (lokasi tetap ada)" aria-label="Kosongkan data ${r.zone}" data-action="sp33-clear" data-id="${r.nodeId}" style="padding:3px 8px;color:var(--down)">${icon('Eraser', 12)}</button></div></td>`;
            } else {
              cells = h`<td>${dash}</td><td style="text-align:right">${dash}</td><td>${dash}</td><td><span class="badge badge-warn" style="font-size:9px">Belum dilengkapi</span></td><td>${dash}</td><td><button type="button" class="btn-sm-outline" data-action="sp33-edit" data-id="${r.nodeId}" style="padding:3px 8px;font-size:11px">Lengkapi</button></td>`;
            }
            bodyRows += String(h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300);padding-left:44px;white-space:nowrap">${r.code || '—'}</td><td data-action="sp33-zone" data-id="${r.id}" style="font-size:12px;color:var(--text-100);font-weight:500;cursor:pointer" title="Klik untuk melihat okupansi & utilisasi">${st.openZ[r.id] ? '▾ ' : '▸ '}${r.parentZone ? h`<span style="color:var(--text-300);font-weight:400">${r.parentZone} › </span>` : ''}${r.zone}${(r.complete && r.critical) ? h` ${icon('ShieldAlert', 11, { style: 'color:var(--down);vertical-align:-1px' })}` : ''}</td><td style="font-size:11px;color:var(--text-300);white-space:nowrap">${OPS.SPACE_LEVEL_LABEL[r.level]}${r.ownerIt ? h`<span class="badge badge-cyan" style="font-size:8.5px;margin-left:5px">IT</span>` : ''}</td>${cells}</tr>`);
            if (st.openZ[r.id]) {
              bodyRows += String(h`<tr style="background:var(--bg-overlay)"><td colspan="${TH.length}" style="padding:10px 16px 12px 44px">${r.complete ? zoneUsageHtml(r) : h`<span style="font-size:11.5px;color:var(--text-300)">Lengkapi data ruang dulu untuk melihat okupansi dan utilisasi.</span>`}</td></tr>`);
            }
          });
        });
      }
    });
    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Building · Gedung &amp; Ruang</h1><div class="page-sub">Data ruang untuk lokasi di Hierarki Lokasi: luas usable, klasifikasi, criticality, dan sumber utilisasi. Klik nama zona untuk melihat okupansi &amp; utilisasinya.</div></div>
      <div style="display:flex;gap:8px"><button type="button" class="btn-sm-outline" data-action="sp33-import">${icon('Upload', 13)} Import data ruang</button><button type="button" class="btn-sm-outline" data-action="sp33-hierarchy">${icon('MapPin', 13)} Kelola susunan di Hierarki Lokasi</button></div></div>
      <div class="g4 mb-4">${kpis.map(function (k) { return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c};${k.v.length > 8 ? 'font-size:17px;' : ''}">${k.v}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${k.s}">${k.s}</div>${icon('Building2', 40, { class: 'kpi-icon' })}</div>`; })}</div>
      ${st.empty.length ? h`<div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;padding:10px 14px;border:1px solid var(--border-base);border-radius:8px;font-size:12px;color:var(--text-200)">${icon('AlertTriangle', 14, { style: 'color:var(--warn);flex-shrink:0' })}<span>Gedung tanpa zona atau ruang: <b>${st.empty.join(', ')}</b>. Tambahkan lantai dan zonanya di Hierarki Lokasi supaya muncul di sini.</span></div>` : ''}
      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;gap:10px;align-items:center"><span class="sect-lbl">Building &amp; Space Registry</span>${icon('Search', 13, { style: 'color:var(--text-300);margin-left:12px' })}<input class="input" data-sp33-search aria-label="Cari zona" placeholder="Cari zona / gedung / lantai / klasifikasi..." value="${st.search}" style="width:280px;padding:5px 10px;font-size:12px"/><span style="margin-left:auto;font-size:11px;color:var(--text-300)">${filtered.length} zona/ruang</span></div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable"><thead><tr>${TH.map(function (t, i) { return h`<th${i === 4 ? ' style="text-align:right"' : ''}>${t}</th>`; })}</tr></thead><tbody>${bodyRows}</tbody></table></div></div>
        <div style="padding:0 16px 10px">${B.sourceNote('susunan gedung, lantai, zona, dan ruang dari Settings → Hierarki Lokasi; menambah, mengganti nama, atau menghapus lokasi dilakukan di sana. Ruang Server milik IT ikut tampil sebagai zona kritikal. Zona yang punya ruang di bawahnya diwakili ruang-ruangnya. Kolom Aset = jumlah aset diharapkan (dari template klasifikasi) yang sudah ada di zona itu; hanya aset yang lokasinya ditautkan ke Hierarki Lokasi yang dihitung' + (st.comp.unlinked.length ? ', ' + st.comp.unlinked.length + ' aset belum ditautkan (' + st.comp.unlinked.slice(0, 4).join(', ') + (st.comp.unlinked.length > 4 ? ', …' : '') + ')' : '') + '.')}</div>
      </div>
      <div class="card p-[15px] gap-0">
        <div style="display:flex;align-items:center;margin-bottom:12px"><span class="sect-lbl">Template Ruang &amp; Aset per Klasifikasi</span><button type="button" class="btn-sm-outline" style="margin-left:auto" data-action="sp33-templates">${icon('Edit2', 13)} Atur template</button></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px">${st.tpls.map(function (t) { return t.name; }).map(function (c) { return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:8px;padding:10px 12px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><span style="font-size:12.5px;font-weight:600;color:var(--text-100)">${c}</span><span style="font-size:10.5px;color:${critC[tpl(c).crit]};font-weight:600">${tpl(c).crit}${tpl(c).critical ? ' · Zona kritikal' : ''}</span></div><div style="font-size:10.5px;color:var(--text-300);line-height:1.5">Aset diharapkan: ${tpl(c).assets.join(', ') || '—'}</div></div>`; })}</div>
        ${B.sourceNote('luas = usable area dari as-built/denah (bukan luas kotor gedung). Ada dua jenis utilisasi dengan nama berbeda. Utilisasi kapasitas = jumlah orang ÷ kapasitas ruang, dari sensor people counting atau catatan badge; di atas 100% ditandai melebihi kapasitas. Utilisasi waktu = jam ruang terpakai per hari ÷ 24 jam, dari sensor okupansi yang hanya tahu ada/tidak ada orang; analisis 30 harinya di Building → Reports. Satu ruang memakai satu sensor. Klasifikasi diambil dari master Template Ruang & Aset.')}
      </div>
    </div>`);
  }
  function openEdit(r) {
    var f = Object.assign({}, r, { usableM2: r.usableM2 || '', capacity: r.capacity || '', sensor: r.sensor || '' });
    var err = '';
    var m;
    function foot() {
      var bySensor = OPS.SENSOR_SOURCES.indexOf(f.occSource) !== -1;
      var byCap = OPS.utilKind(f.occSource) === 'kapasitas';
      var can = Number(f.usableM2) > 0 && (!bySensor || String(f.sensor).trim()) && (!byCap || Number(f.capacity) > 0);
      m.setFooter(h`<button type="button" class="btn-sm-ghost" data-va3-action="close">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="save" ${can ? '' : 'disabled'}>Simpan</button>`);
      var c = m.el.querySelector('[data-va3-action="save"]'); if (c) c.disabled = !can;
    }
    function bodyHtml() {
      var bySensor = OPS.SENSOR_SOURCES.indexOf(f.occSource) !== -1;
      var byCap = OPS.utilKind(f.occSource) === 'kapasitas';
      var path = [f.site, f.building, f.floor !== '—' && f.floor, f.parentZone, f.zone].filter(Boolean).join(' › ');
      var hint = byCap ? 'Utilisasi kapasitas = jumlah orang terbaca ÷ kapasitas ruang; di atas 100% ditandai melebihi kapasitas.' : f.occSource === 'Sensor okupansi' ? 'Utilisasi waktu = jam ruang terpakai per hari ÷ 24 jam; sensor okupansi hanya tahu ada/tidak ada orang.' : 'Tanpa sumber, zona ini tidak punya data okupansi dan utilisasi.';
      return h`<div style="display:grid;gap:12px">
        <div style="grid-column:1 / -1;font-size:12px;color:var(--text-200);background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:8px;padding:8px 12px;line-height:1.5">${icon('MapPin', 12, { style: 'vertical-align:-1px;color:var(--cyan)' })} ${path}<div style="font-size:10.5px;color:var(--text-300)">Lokasi dan namanya diatur di Hierarki Lokasi.${f.ownerIt ? ' Ruang Server milik IT: selalu zona kritikal.' : ''}</div></div>
        ${B.field('Kode (otomatis bila kosong)', h`<input id="sp33-code" class="input" data-sp33f="code" value="${f.code || ''}"/>`, { id: 'sp33-code' })}
        ${B.field('Klasifikasi (mengisi template)', h`<select id="sp33-cls" class="select" data-sp33sel="cls">${[...new Set(st.tpls.map(function (t) { return t.name; }).concat([f.cls]))].map(function (c) { return h`<option value="${c}"${f.cls === c ? ' selected' : ''}>${c}</option>`; })}</select>`, { id: 'sp33-cls' })}
        ${B.field('Luas usable (m²) — bukan luas kotor', h`<input id="sp33-usable" class="input" type="number" min="1" data-sp33f="usableM2" value="${f.usableM2 || ''}"/>`, { id: 'sp33-usable' })}
        ${B.field('Criticality', h`<select id="sp33-crit" class="select" data-sp33sel="crit">${['Tinggi', 'Sedang', 'Rendah'].map(function (c) { return h`<option value="${c}"${f.crit === c ? ' selected' : ''}>${c}</option>`; })}</select>`, { id: 'sp33-crit' })}
        ${B.field('Sumber utilisasi ruang', h`<select id="sp33-occ" class="select" data-sp33sel="occSource">${OPS.OCC_SOURCES.map(function (c) { return h`<option value="${c}"${f.occSource === c ? ' selected' : ''}>${c === '—' ? 'Tidak dipantau' : c}</option>`; })}</select>`, { id: 'sp33-occ' })}
        ${B.field('Kapasitas ruang (orang)' + (byCap ? ' — wajib' : ''), h`<input id="sp33-cap" class="input" type="number" min="0" data-sp33f="capacity" value="${f.capacity || ''}"/>`, { id: 'sp33-cap' })}
        ${B.field('ID sensor — satu sensor per ruang', h`<input id="sp33-sensor" class="input" data-sp33f="sensor" ${bySensor ? '' : 'disabled'} placeholder="${!bySensor ? 'Tidak dipakai' : f.occSource === 'Sensor okupansi' ? 'cth. OCC-A7-01' : 'cth. PPL-A7-01'}" value="${bySensor ? f.sensor : ''}"/>`, { id: 'sp33-sensor' })}
        <label style="grid-column:1 / -1;display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-200)"><input class="input" type="checkbox" style="width:auto;flex:none" data-sp33f="critical" ${f.critical ? 'checked' : ''} ${f.ownerIt ? 'disabled' : ''}/> Zona kritikal (server room, ruang panel listrik, dsb.)</label>
        <div data-sp33-err style="grid-column:1 / -1;font-size:11.5px;color:var(--down)">${err}</div>
        <div style="grid-column:1 / -1;font-size:10.5px;color:var(--text-300);line-height:1.5">Template ${f.cls}: aset diharapkan ${tpl(f.cls).assets.join(', ') || '—'}. ${hint} Angka utilisasi tidak diisi di sini; semuanya dari pembacaan sensor atau catatan badge.</div>
      </div>`;
    }
    function save() {
      var bySensor = OPS.SENSOR_SOURCES.indexOf(f.occSource) !== -1;
      var clash = bySensor && st.rows.find(function (x) { return x.nodeId !== f.nodeId && x.sensor && x.sensor.toLowerCase() === String(f.sensor).trim().toLowerCase(); });
      if (clash) { err = 'Sensor ' + String(f.sensor).trim() + ' sudah dipakai ' + clash.zone + '. Satu sensor hanya untuk satu ruang.'; m.setBody(bodyHtml()); foot(); return; }
      var patch = { code: f.code, cls: f.cls, crit: f.crit, critical: !!f.critical, occSource: f.occSource, sensor: bySensor ? String(f.sensor).trim() : '', usableM2: Number(f.usableM2), capacity: Number(f.capacity || 0) };
      if (f.occSource === '—') { patch.util30 = null; patch.lowDays = 0; }
      setRows(OPS.Spaces.setAttrs(tenantId, f.nodeId, patch));
      m.close(); render();
    }
    m = App.ui.modal.open({ title: (f.complete ? 'Edit data ruang — ' : 'Lengkapi data ruang — ') + f.zone, width: 620, body: bodyHtml(), footer: h`<button type="button" class="btn-sm-ghost" data-va3-action="close">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="save">Simpan</button>`, onAction: function (act) { if (act === 'save') save(); }, onClose: function () { modals = modals.filter(function (x) { return x !== m; }); } });
    modals.push(m); foot();
    m.el.addEventListener('input', function (e) {
      var c = e.target; if (!c || !c.getAttribute) return;
      var k = c.getAttribute('data-sp33f'); if (k) { if (k === 'critical') f.critical = c.checked; else f[k] = c.value; err = ''; } foot();
    });
    m.el.addEventListener('change', function (e) {
      var c = e.target; if (!c || !c.getAttribute) return;
      var s = c.getAttribute('data-sp33sel');
      if (s === 'cls') { var t = tpl(c.value); f.cls = c.value; f.crit = t.crit; f.critical = f.ownerIt ? true : !!t.critical; }
      else if (s === 'crit') f.crit = c.value;
      else if (s === 'occSource' || s === 'occ') f.occSource = c.value;
      if (s) { err = ''; m.setBody(bodyHtml()); foot(); }
    });
  }
  function openOh(bid, buildingName) {
    var oh0 = OPS.opHoursOf(tenantId, bid, st.hours);
    var hf = { days: oh0.days.slice(), open: oh0.open, close: oh0.close };
    var m;
    function bodyHtml() {
      var can = hf.days.length > 0 && hf.open && hf.close;
      var note = (hf.days.length ? OPS.availableHours30(hf) + ' jam operasional dalam 30 hari.' : '') + ' Jam operasional tidak menjadi pembagi utilisasi waktu (pembaginya tetap 24 jam per hari); jam ini dipakai untuk menandai pemakaian ruang di luar jam operasional di Reports.';
      return h`<div style="display:grid;gap:12px">
        <div style="grid-column:1 / -1"><div style="font-size:12px;color:var(--text-300);margin-bottom:6px">Hari buka</div><div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--text-200)">${OPS.OP_DAYS.map(function (d, i) { return h`<label style="display:flex;align-items:center;gap:4px"><input class="input" type="checkbox" data-sp33day="${i}" ${hf.days.indexOf(i) !== -1 ? 'checked' : ''}/>${d}</label>`; })}</div></div>
        ${B.field('Jam buka', h`<input id="sp33-open" class="input" type="time" data-sp33h="open" value="${hf.open || ''}"/>`, { id: 'sp33-open' })}
        ${B.field('Jam tutup', h`<input id="sp33-close" class="input" type="time" data-sp33h="close" value="${hf.close || ''}"/>`, { id: 'sp33-close' })}
        <div style="grid-column:1 / -1;font-size:10.5px;color:var(--text-300);line-height:1.5">${note}</div>
      </div>`;
    }
    function foot() { var ok = hf.days.length > 0 && hf.open && hf.close; var sb = m.el.querySelector('[data-va3-action="save"]'); if (sb) sb.disabled = !ok; }
    m = App.ui.modal.open({ title: 'Jam Operasional — ' + buildingName, width: 620, body: bodyHtml(), footer: h`<button type="button" class="btn-sm-ghost" data-va3-action="close">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="save">Simpan</button>`, onAction: function (act) { if (act === 'save') { st.hours = OPS.saveOpHours(tenantId, bid, { days: hf.days, open: hf.open, close: hf.close }); m.close(); render(); } }, onClose: function () { modals = modals.filter(function (x) { return x !== m; }); } });
    modals.push(m); foot();
    m.el.addEventListener('input', function (e) { var c = e.target; var kk = c && c.getAttribute ? c.getAttribute('data-sp33h') : null; if (kk) { hf[kk] = c.value; foot(); } });
    m.el.addEventListener('change', function (e) { var c = e.target; if (!c || !c.getAttribute) return; var d = c.getAttribute('data-sp33day'); if (d != null) { var i = Number(d); hf.days = c.checked ? hf.days.concat([i]) : hf.days.filter(function (x) { return x !== i; }); m.setBody(bodyHtml()); foot(); } });
  }
  function openDetail(r) {
    var c = st.comp.byNode[r.nodeId]; if (!c) return;
    var m = App.ui.modal.open({ title: 'Kelengkapan aset — ' + r.zone, width: 520, body: h`<div style="display:grid;gap:12px"><div style="grid-column:1 / -1;font-size:12px;color:var(--text-200)">Klasifikasi <b>${r.cls}</b> · ${c.have} dari ${c.total} aset diharapkan sudah ada</div>
      <div style="grid-column:1 / -1">${c.items.map(function (i) { return h`<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--border-dim);font-size:12px"><span class="badge ${i.by.length ? 'badge-up' : 'badge-critical'}" style="font-size:9px;min-width:64px;text-align:center">${i.by.length ? 'Ada' : 'Belum ada'}</span><span style="flex:1;color:var(--text-100)">${i.name}</span><span style="font-family:var(--font-mono);font-size:11px;color:var(--cyan)">${i.by.join(', ')}</span></div>`; })}</div>
      <div style="grid-column:1 / -1;font-size:10.5px;color:var(--text-300);line-height:1.5">Aset di zona ini: ${c.assets.length ? c.assets.join(', ') : 'belum ada aset yang ditautkan ke lokasi ini'}. Butir terpenuhi bila ada aset di zona ini yang kode, nama, atau tipenya memuat nama butir tersebut. Tempatkan aset lewat BMS Monitoring atau Asset Registry; ubah daftar butir di Template Ruang &amp; Aset.</div></div>`,
      footer: h`<button type="button" class="btn-sm-primary" data-va3-action="save">Tutup</button>`, onAction: function (act) { if (act === 'save' || act === 'close') m.close(); }, onClose: function () { modals = modals.filter(function (x) { return x !== m; }); } });
    modals.push(m);
  }
  function openClear(r) {
    var m = App.ui.modal.open({ title: 'Kosongkan data ruang — ' + r.zone + '?', width: 440, body: h`<div style="grid-column:1 / -1;font-size:12px;color:var(--text-200);line-height:1.6">Luas usable, klasifikasi, dan data okupansi ruang ini dihapus. Lokasinya tetap ada di Hierarki Lokasi dan kembali berstatus "Belum dilengkapi", sehingga tidak ikut dihitung lagi.</div>`,
      footer: h`<button type="button" class="btn-sm-ghost" data-va3-action="close">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="save" style="color:var(--down)">Kosongkan</button>`, onAction: function (act) { if (act === 'save') { setRows(OPS.Spaces.clear(tenantId, r.nodeId)); m.close(); render(); } }, onClose: function () { modals = modals.filter(function (x) { return x !== m; }); } });
    modals.push(m);
  }
  function openImport() {
    var imp = { text: '', plan: null, file: '' };
    var m;
    function bodyHtml() {
      var plan = imp.plan || [];
      var okRows = plan.filter(function (p) { return !p.errors.length; }), bad = plan.filter(function (p) { return p.errors.length; });
      var planHtml = imp.plan ? h`<div style="grid-column:1 / -1"><div style="font-size:12px;margin-bottom:6px"><b style="color:var(--up)">${okRows.length} siap diterapkan</b>${bad.length ? h` · <b style="color:var(--down)">${bad.length} ditolak</b> (tidak diterapkan)` : ''}</div>
        <div style="max-height:240px;overflow-y:auto;border:1px solid var(--border-dim);border-radius:8px"><div class="table-container"><table class="table dtable"><thead><tr><th>Baris</th><th>Zona / Ruang tujuan</th><th>Klasifikasi</th><th style="text-align:right">m²</th><th>Sumber utilisasi</th><th>Hasil</th></tr></thead><tbody>
        ${plan.map(function (p) { return h`<tr><td style="font-family:var(--font-mono);font-size:11px">${p.line}</td><td style="font-size:11.5px">${p.row ? h`${p.row.zone}<div style="font-size:10px;color:var(--text-300)">${p.row.building} · ${p.row.floor}</div>` : '—'}</td><td style="font-size:11px">${p.patch.cls || '—'}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px">${p.patch.usableM2 || '—'}</td><td style="font-size:11px">${p.patch.occSource === '—' ? 'Tidak dipantau' : (p.patch.occSource || '—')}${p.patch.sensor ? h`<span style="font-family:var(--font-mono);color:var(--text-300)"> · ${p.patch.sensor}</span>` : ''}</td><td style="font-size:11px">${p.errors.length ? h`<span style="color:var(--down)">${p.errors.join('; ')}</span>` : h`<span class="badge badge-up" style="font-size:9px">${p.row.complete ? 'Perbarui' : 'Lengkapi'}</span>`}</td></tr>`; })}
        </tbody></table></div></div></div>` : '';
      return h`<div style="display:grid;gap:12px">
        <div style="grid-column:1 / -1;font-size:12px;color:var(--text-200);line-height:1.6">Import hanya mengisi data Building untuk zona/ruang yang <b>sudah ada</b> di Hierarki Lokasi; lokasi baru tetap dibuat di sana. Baris dicocokkan lewat <b>kode</b>, atau <b>gedung + lantai + nama zona/ruang</b>. Klasifikasi harus ada di Template Ruang &amp; Aset.</div>
        <div style="grid-column:1 / -1;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button type="button" class="btn-sm-ghost" data-action="sp33-dl-tpl">${icon('Download', 13)} Template CSV</button>
          <label class="btn-sm-outline" style="cursor:pointer">${icon('Upload', 13)} Pilih berkas CSV<input type="file" accept=".csv,.txt,text/csv" data-sp33file style="display:none"/></label>
          ${imp.file ? h`<span style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${imp.file}</span>` : ''}
          <span style="font-size:10.5px;color:var(--text-300);margin-left:auto">Kolom: kode; gedung; lantai; zona_ruang; klasifikasi; luas_usable_m2; kritikalitas; zona_kritikal; kapasitas_orang; sumber_utilisasi; id_sensor</span>
        </div>
        <textarea class="textarea" data-sp33imp aria-label="Isi CSV" placeholder="…atau tempel isi CSV di sini" style="grid-column:1 / -1;min-height:90px;font-family:var(--font-mono);font-size:11px">${imp.text}</textarea>
        ${planHtml}
      </div>`;
    }
    function foot() { var okN = imp.plan ? imp.plan.filter(function (p) { return !p.errors.length; }).length : 0; var sb = m.el.querySelector('[data-va3-action="save"]'); if (sb) { sb.disabled = okN === 0; sb.textContent = okN ? 'Terapkan ' + okN + ' baris' : 'Terapkan'; } }
    m = App.ui.modal.open({ title: 'Import data zona / ruang', width: 760, body: bodyHtml(), footer: h`<button type="button" class="btn-sm-ghost" data-va3-action="close">Batal</button><button type="button" class="btn-sm-primary" data-va3-action="save" disabled>Terapkan</button>`, onAction: function (act) { if (act === 'save') { setRows(OPS.applySpaceImport(tenantId, imp.plan)); m.close(); render(); } }, onClose: function () { modals = modals.filter(function (x) { return x !== m; }); } });
    modals.push(m); foot();
    m.el.addEventListener('input', function (e) { var c = e.target; if (c && c.hasAttribute && c.hasAttribute('data-sp33imp')) { imp.text = c.value; imp.plan = c.value.trim() ? OPS.planSpaceImport(tenantId, c.value, st.tpls) : null; m.setBody(bodyHtml()); foot(); } });
    m.el.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
      if (t.getAttribute('data-action') === 'sp33-dl-tpl') {
        var blob = new Blob(['\uFEFF' + OPS.SPACE_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' });
        var url = URL.createObjectURL(blob); var aa = document.createElement('a'); aa.href = url; aa.download = 'template_data_ruang.csv'; document.body.appendChild(aa); aa.click(); aa.remove(); URL.revokeObjectURL(url);
      }
    });
    m.el.addEventListener('change', function (e) {
      var c = e.target;
      if (c && c.hasAttribute && c.hasAttribute('data-sp33file')) {
        var file = c.files && c.files[0]; c.value = '';
        if (!file) return;
        var fr = new FileReader();
        fr.onload = function () { imp.text = String(fr.result); imp.file = file.name; imp.plan = OPS.planSpaceImport(tenantId, imp.text, st.tpls); m.setBody(bodyHtml()); foot(); };
        fr.readAsText(file);
      }
    });
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('[data-action]') : null; if (!t) return;
    var act = t.getAttribute('data-action'); if (act.indexOf('sp33-') !== 0) return;
    var bid = t.getAttribute('data-id');
    if (act === 'sp33-toggle-building') { st.closed[bid] = !st.closed[bid]; render(); }
    else if (act === 'sp33-oh') { e.stopPropagation(); var r0 = st.rows.find(function (x) { return x.buildingId === bid; }); openOh(bid, r0 ? r0.building : bid); }
    else if (act === 'sp33-zone') { st.openZ[bid] = !st.openZ[bid]; render(); }
    else if (act === 'sp33-edit') { var r = st.rows.find(function (x) { return x.nodeId === bid; }); if (r) openEdit(r); }
    else if (act === 'sp33-clear') { var r2 = st.rows.find(function (x) { return x.nodeId === bid; }); if (r2) openClear(r2); }
    else if (act === 'sp33-detail') { var r3 = st.rows.find(function (x) { return x.nodeId === bid; }); if (r3) openDetail(r3); }
    else if (act === 'sp33-nav-reports') { ctx.navigate('bld-reports'); }
    else if (act === 'sp33-hierarchy') { ctx.navigate('location-hierarchy'); }
    else if (act === 'sp33-templates') { ctx.navigate('bld-templates'); }
    else if (act === 'sp33-import') { openImport(); }
  }
  function onInput(e) {
    var c = e.target;
    if (c && c.hasAttribute && c.hasAttribute('data-sp33-search')) {
      st.search = c.value;
      var pos = c.selectionStart; render();
      var n = el.querySelector('[data-sp33-search]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) {} }
    }
  }
  el.addEventListener('click', onClick); el.addEventListener('input', onInput);
  render();
  return function cleanup() { el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); closeModals(); };
});
