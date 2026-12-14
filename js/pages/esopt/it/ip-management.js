// IP Management — port of HEAD:src/screens/IPManagement.jsx.
// Libs: lib/api.js (getSeries), lib/telegraf.js (loadAgents).
App.page('ip-management', async function (el, ctx) {
  var h = App.h;
  var API, TEL;
  try {
    API = await App.lib('lib/api.js');
    TEL = await App.lib('lib/telegraf.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var USED = {};
  ['used', 'active', 'allocated', 'terpakai'].forEach(function (s) { USED[s] = true; });
  function usableFromCidr(cidr) {
    var m = /\/(\d{1,2})$/.exec(String(cidr || ''));
    if (!m) return null;
    var prefix = parseInt(m[1], 10);
    if (isNaN(prefix) || prefix < 0 || prefix > 32) return null;
    var total = Math.pow(2, 32 - prefix);
    return prefix >= 31 ? total : Math.max(0, total - 2);
  }
  function normStatus(s) {
    var k = String(s == null ? '' : s).toLowerCase();
    if (USED[k]) return 'used';
    if (k === 'reserved' || k === 'reserve') return 'reserved';
    return 'available';
  }
  var STATUS_META = {
    used: { label: 'Terpakai', cls: 'badge-up' },
    available: { label: 'Tersedia', cls: 'badge-cyan' },
    reserved: { label: 'Reserve', cls: 'badge-warn' },
  };
  function statusBadge(s) { var m = STATUS_META[normStatus(s)]; return h`<span class="badge ${m.cls}">${m.label}</span>`; }
  function nmsBadge(reg) {
    return reg
      ? h`<span class="badge badge-up">Terdaftar NMS</span>`
      : h`<span class="badge badge-down">Tidak terdaftar</span>`;
  }
  function valPick(o) { return o == null ? '—' : o; }
  function fromPool(p) {
    return {
      ip: p.ip != null ? p.ip : (p.ip_address != null ? p.ip_address : '—'),
      subnet: p.subnet != null ? p.subnet : '—',
      hostname: p.hostname != null ? p.hostname : '—', device: p.device != null ? p.device : '—',
      type: p.type != null ? p.type : '—', site: p.site != null ? p.site : '—',
      group: p.group != null ? p.group : (p.grup != null ? p.grup : '—'),
      status: normStatus(p.status), seen: p.last_seen != null ? p.last_seen : (p.seen != null ? p.seen : '—'),
      registered: true, mac: '—', vendor: '—',
    };
  }
  function fromUnreg(p) {
    return {
      ip: p.ip != null ? p.ip : (p.ip_address != null ? p.ip_address : '—'),
      subnet: p.subnet != null ? p.subnet : '—',
      hostname: '—', device: '—', type: '—',
      site: p.site != null ? p.site : '—', group: p.group != null ? p.group : '—',
      status: 'used', seen: p.last_seen != null ? p.last_seen : (p.seen != null ? p.seen : '—'),
      registered: false, mac: p.mac != null ? p.mac : '—', vendor: p.vendor != null ? p.vendor : '—',
    };
  }
  function scanSubnet(cidr, site, group) {
    var base = String(cidr).split('/')[0].split('.').slice(0, 3).join('.');
    function rnd(n) { return Math.floor(Math.random() * n); }
    var rows = [];
    rows.push({ ip: base + '.1', subnet: cidr, hostname: 'gw-' + base.replace(/\./g, '-'), device: 'Gateway', type: 'Router', site: site, group: group, status: 'used', seen: 'baru saja', registered: true, mac: '—', vendor: '—' });
    var usedN = 2 + rnd(3), availN = 2 + rnd(3), i;
    for (i = 0; i < usedN; i++) rows.push({ ip: base + '.' + (10 + i), subnet: cidr, hostname: 'host-' + (10 + i), device: 'Endpoint', type: 'Server', site: site, group: group, status: 'used', seen: (1 + rnd(30)) + 'm ago', registered: true, mac: '—', vendor: '—' });
    for (i = 0; i < availN; i++) rows.push({ ip: base + '.' + (100 + i), subnet: cidr, hostname: '—', device: '—', type: '—', site: site, group: group, status: 'available', seen: '—', registered: true, mac: '—', vendor: '—' });
    rows.push({ ip: base + '.' + (200 + rnd(50)), subnet: cidr, hostname: '—', device: '—', type: '—', site: site, group: group, status: 'reserved', seen: '—', registered: true, mac: '—', vendor: '—' });
    if (rnd(2)) rows.push({ ip: base + '.' + (150 + rnd(40)), subnet: cidr, hostname: '—', device: '—', type: '—', site: site, group: group, status: 'used', seen: 'baru saja', registered: false, mac: 'AA:BB:CC:' + (rnd(90) + 10) + ':' + (rnd(90) + 10) + ':' + (rnd(90) + 10), vendor: 'Unknown' });
    return rows;
  }
  var PREFIX_SITE = {
    '10.0': 'Jakarta Pusat', '10.1': 'Jakarta Pusat', '10.2': 'Jakarta Pusat', '10.3': 'Jakarta Pusat', '10.4': 'Jakarta Pusat', '10.20': 'Jakarta Pusat',
    '10.10': 'Surabaya', '172.16': 'Surabaya', '10.30': 'Bandung', '10.40': 'Medan', '10.50': 'Denpasar',
  };
  function rangeToSite(cidr, agents) {
    var parts = String(cidr).split('/')[0].split('.');
    var o1 = Number(parts[0]), o2 = Number(parts[1]);
    var hit = PREFIX_SITE[o1 + '.' + o2];
    if (hit) return hit;
    var sites = [];
    (agents || []).forEach(function (a) { if (a.site && sites.indexOf(a.site) === -1) sites.push(a.site); });
    return sites.length ? sites[(o2 || 0) % sites.length] : 'Tidak diketahui';
  }
  function inSubnet(ip, cidr) {
    var sp = String(cidr).split('/');
    var base = sp[0], bits = sp[1];
    function toN(x) { return x.split('.').reduce(function (a, o) { return ((a << 8) + (Number(o) & 255)) >>> 0; }, 0); }
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return false;
    var mask = bits ? ((~0 << (32 - Number(bits))) >>> 0) : 0;
    return (toN(ip) & mask) === (toN(base) & mask);
  }
  var MAX_RESERVE = 256;
  function toNum(ip) { return ip.split('.').reduce(function (a, o) { return ((a << 8) + (Number(o) & 255)) >>> 0; }, 0); }
  function toIp(n) { return [24, 16, 8, 0].map(function (sh) { return (n >>> sh) & 255; }).join('.'); }
  function expandRange(from, to) {
    var a = toNum(from), b = toNum(to);
    if (b < a) return null;
    if (b - a + 1 > MAX_RESERVE) return 'too-many';
    var out = [];
    for (var n = a; n <= b; n++) out.push(toIp(n));
    return out;
  }

  var st = {
    disposed: false,
    rows: null, err: null, openSubnet: null, detailFilter: 'all', registered: [],
    showAdd: false, addForm: { cidr: '', agent: '' },
    reserveFor: null, resForm: { from: '', to: '', site: '', note: '' }, resErr: '',
    scanning: false,
    agents: [],
    pending: [
      { cidr: '10.7.0.0/24', agent: 'telegraf-jkt-01', progress: 62, status: 'scanning' },
      { cidr: '172.16.9.0/24', agent: 'telegraf-sby-01', progress: 28, status: 'scanning' },
    ],
    timers: [],
  };
  function later(fn, ms) { var id = setTimeout(fn, ms); st.timers.push(id); return id; }

  function load() {
    if (!ctx.tenantId) return;
    st.rows = null; st.err = null;
    Promise.all([
      API.getSeries(ctx.tenantId, 'ip.pool').then(function (d) { return (d || []).map(fromPool); }).catch(function () { return []; }),
      API.getSeries(ctx.tenantId, 'ip.unregistered').then(function (d) { return (d || []).map(fromUnreg); }).catch(function () { return []; }),
    ]).then(function (r) {
      if (st.disposed) return;
      st.rows = r[0].concat(r[1]);
      render();
    }).catch(function (e) {
      if (st.disposed) return;
      st.err = e.message; st.rows = [];
      render();
    });
  }
  function finishScan(cidr, outcome, open) {
    if (st.disposed) return;
    var item = null;
    st.pending.forEach(function (x) { if (x.cidr === cidr && x.status === 'scanning') item = x; });
    if (!item) return;
    var fail = outcome === 'fail' || (outcome === undefined && Math.random() < 0.4);
    if (fail) {
      st.pending = st.pending.map(function (x) { return x.cidr === cidr ? Object.assign({}, x, { status: 'failed' }) : x; });
      render();
      return;
    }
    var site = null;
    st.agents.forEach(function (a) { if (a.name === item.agent) site = a.site; });
    if (!site) site = rangeToSite(cidr, st.agents);
    var found = scanSubnet(cidr, site, '—');
    st.rows = (st.rows || []).concat(found);
    st.pending = st.pending.filter(function (x) { return x.cidr !== cidr; });
    if (open) st.openSubnet = cidr;
    render();
  }
  function rescan(cidr) {
    st.pending = st.pending.map(function (x) { return x.cidr === cidr ? Object.assign({}, x, { status: 'scanning', progress: 8 }) : x; });
    render();
    later(function () { finishScan(cidr, 'success', true); }, 3500);
  }
  function dropPending(cidr) {
    st.pending = st.pending.filter(function (x) { return x.cidr !== cidr; });
    render();
  }
  function openReserve(s) {
    var free = null;
    (st.rows || []).forEach(function (r) { if (!free && r.subnet === s.subnet && r.registered && r.status === 'available') free = r; });
    st.reserveFor = s; st.resErr = '';
    st.resForm = { from: free ? free.ip : '', to: free ? free.ip : '', site: s.site && s.site !== '—' ? s.site : '', note: '' };
    render();
  }
  function reservePreview() {
    if (!st.reserveFor) return null;
    var from = st.resForm.from.trim(), to = st.resForm.to.trim() || from;
    var ipRe = /^\d{1,3}(\.\d{1,3}){3}$/;
    if (!ipRe.test(from) || !ipRe.test(to)) return null;
    var list = expandRange(from, to);
    if (!Array.isArray(list)) return null;
    var all = allRows();
    function rowFor(ip) { var hit = null; all.forEach(function (x) { if (!hit && x.ip === ip) hit = x; }); return hit; }
    var blocked = list.filter(function (ip) { var r = rowFor(ip); return r && (r.status === 'used' || !r.registered); });
    var already = list.filter(function (ip) { var r = rowFor(ip); return r && r.status === 'reserved'; });
    return { list: list, blocked: blocked, already: already, fresh: list.length - blocked.length - already.length };
  }
  function saveReserve() {
    var cidr = st.reserveFor.subnet;
    var from = st.resForm.from.trim(), to = st.resForm.to.trim() || from;
    var ipRe = /^\d{1,3}(\.\d{1,3}){3}$/;
    if (!ipRe.test(from) || !ipRe.test(to)) { st.resErr = 'Format IP belum benar. Contoh: 10.2.0.1'; render(); return; }
    if (!inSubnet(from, cidr) || !inSubnet(to, cidr)) { st.resErr = 'Seluruh rentang harus berada di dalam ' + cidr + '.'; render(); return; }
    var list = expandRange(from, to);
    if (list === null) { st.resErr = 'IP akhir harus sama atau lebih besar dari IP awal.'; render(); return; }
    if (list === 'too-many') { st.resErr = 'Maksimal ' + MAX_RESERVE + ' alamat sekali simpan.'; render(); return; }
    if (!st.resForm.site.trim()) { st.resErr = 'Site wajib diisi.'; render(); return; }
    var all = allRows();
    function rowFor(ip) { var hit = null; all.forEach(function (x) { if (!hit && x.ip === ip) hit = x; }); return hit; }
    var blocked = list.filter(function (ip) { var r = rowFor(ip); return r && (r.status === 'used' || !r.registered); });
    if (blocked.length) {
      st.resErr = blocked.length + ' IP dalam rentang ini sedang dipakai perangkat (' + blocked.slice(0, 3).join(', ') + (blocked.length > 3 ? '…' : '') + ') — persempit rentangnya.';
      render();
      return;
    }
    var base = { subnet: cidr, hostname: '—', device: st.resForm.note.trim() || 'Reserve', type: '—', site: st.resForm.site.trim(), group: '—', status: 'reserved', seen: '—', registered: true, mac: '—', vendor: '—' };
    var cur = st.rows || [];
    var known = {};
    cur.forEach(function (r) { known[r.ip] = true; });
    var updated = cur.map(function (r) { return list.indexOf(r.ip) !== -1 ? Object.assign({}, r, base, { ip: r.ip }) : r; });
    var added = list.filter(function (ip) { return !known[ip]; }).map(function (ip) { return Object.assign({}, base, { ip: ip }); });
    st.rows = updated.concat(added);
    st.reserveFor = null;
    render();
  }
  function doScan() {
    var cidr = st.addForm.cidr.trim();
    if (!/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(cidr)) { st.err = 'Format subnet tidak valid. Contoh: 10.5.0.0/24'; render(); return; }
    st.err = null;
    if (!st.addForm.agent) { st.err = 'Pilih agent yang akan menjalankan scan.'; render(); return; }
    st.pending = [{ cidr: cidr, agent: st.addForm.agent, progress: 5, status: 'scanning' }].concat(st.pending);
    st.showAdd = false; st.addForm = { cidr: '', agent: '' };
    render();
    later(function () { finishScan(cidr, undefined, true); }, 4500);
  }
  function allRows() {
    var reg = st.registered;
    return (st.rows || []).map(function (r) {
      return (!r.registered && reg.indexOf(r.ip) !== -1) ? Object.assign({}, r, { registered: true }) : r;
    });
  }

  function render() {
    if (st.disposed) return;
    var all = allRows();
    var subnets = (function () {
      var m = new Map();
      all.forEach(function (r) {
        var key = r.subnet || '—';
        if (!m.has(key)) m.set(key, { subnet: key, site: r.site, group: r.group, used: 0, available: 0, reserved: 0, unregistered: 0, total: 0 });
        var s = m.get(key);
        s.total++;
        if (!r.registered) s.unregistered++;
        else if (r.status === 'used') s.used++;
        else if (r.status === 'reserved') s.reserved++;
        else s.available++;
        if (s.site === '—' && r.site !== '—') s.site = r.site;
        if (s.group === '—' && r.group !== '—') s.group = r.group;
      });
      var out = Array.from(m.values()).map(function (s) {
        var kuota = usableFromCidr(s.subnet);
        var occupied = s.used + s.reserved + s.unregistered;
        var tersedia = kuota != null ? Math.max(0, kuota - occupied) : s.available;
        var pct = kuota ? Math.round(occupied / kuota * 100) : 0;
        return Object.assign({}, s, { kuota: kuota, tersedia: tersedia, occupied: occupied, pct: pct });
      });
      out.sort(function (a, b) { return a.subnet.localeCompare(b.subnet); });
      return out;
    })();
    var tot = subnets.reduce(function (a, s) {
      return { used: a.used + s.used, tersedia: a.tersedia + s.tersedia, reserved: a.reserved + s.reserved, unregistered: a.unregistered + s.unregistered };
    }, { used: 0, tersedia: 0, reserved: 0, unregistered: 0 });
    var KPI = [
      { key: 'available', label: 'Tersedia', val: tot.tersedia, color: 'var(--cyan)', c: 'c-cyan' },
      { key: 'used', label: 'Terpakai', val: tot.used, color: 'var(--up)', c: 'c-up' },
      { key: 'reserved', label: 'Reserve', val: tot.reserved, color: 'var(--warn)', c: 'c-warn' },
      { key: 'unregistered', label: 'Tidak Terdaftar', val: tot.unregistered, color: 'var(--down)', c: 'c-down' },
    ];
    var detail = st.openSubnet ? all.filter(function (r) { return r.subnet === st.openSubnet; }) : [];
    var detailShown = detail.filter(function (r) {
      if (st.detailFilter === 'all') return true;
      if (st.detailFilter === 'unregistered') return !r.registered;
      return r.registered && r.status === st.detailFilter;
    }).slice().sort(function (a, b) { return String(a.ip).localeCompare(String(b.ip), undefined, { numeric: true }); });
    var preview = reservePreview();

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">IP Management</h1>
          <div class="page-sub">Kelola alamat IP per subnet/prefix — klik subnet untuk melihat detail pool</div>
        </div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-sm-primary" data-action="open-add">${App.icon('Radar', 13)} Buat &amp; Scan Subnet</button>
          <button type="button" class="btn-sm-outline" data-action="refresh">${App.icon('RefreshCw', 13)} Refresh</button>
        </div>
      </div>

      <div class="g4 mb-4">
        ${KPI.map(function (k) {
          return h`<div class="kpi ${k.c}"><div class="kpi-label">${k.label}</div><div class="kpi-value" style="color:${k.color}">${st.rows === null ? '—' : k.val}</div>${App.icon('Network', 40, { class: 'kpi-icon' })}</div>`;
        })}
      </div>

      ${st.showAdd ? h`<div class="card p-[15px] gap-0 mb-4" style="border-color:var(--cyan)">
        <div class="sect-lbl mb-3">Buat &amp; Scan Subnet — agent memindai range · Site mengikuti agent</div>
        <div style="display:grid;grid-template-columns:1.3fr 1.6fr auto auto;gap:10px;align-items:end">
          <label style="display:flex;flex-direction:column;gap:5px">
            <span style="font-size:11px;color:var(--text-300)">Agent *</span>
            <select class="select w-full" data-add-field="agent" ${st.scanning ? 'disabled' : ''} style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100)">
              <option value="">— pilih agent —</option>
              ${st.agents.map(function (a) { return h`<option value="${a.name}" ${a.name === st.addForm.agent ? 'selected' : ''}>${a.site} - ${a.name}${a.status === 'offline' ? ' (offline)' : ''}</option>`; })}
            </select>
          </label>
          <label style="display:flex;flex-direction:column;gap:5px">
            <span style="font-size:11px;color:var(--text-300)">IP Range (CIDR) *</span>
            <input class="input" data-add-field="cidr" value="${st.addForm.cidr}" placeholder="mis. 10.5.0.0/24" ${st.scanning ? 'disabled' : ''} style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100)">
          </label>
          <button type="button" class="btn-sm-primary" data-action="do-scan" ${st.scanning ? 'disabled' : ''} style="height:34px">${st.scanning ? h`${App.icon('Loader2', 13, { style: 'animation:spin .9s linear infinite' })} Memindai…` : h`${App.icon('Radar', 13)} Scan`}</button>
          <button type="button" class="btn-sm-ghost" data-action="cancel-add" ${st.scanning ? 'disabled' : ''} style="height:34px">Batal</button>
        </div>
        ${st.err ? h`<div style="font-size:12px;color:var(--down);margin-top:10px">${st.err}</div>` : ''}
        ${st.scanning ? h`<div style="font-size:11.5px;color:var(--cyan);margin-top:10px;font-family:var(--font-mono)">› Mengirim ICMP/ARP sweep ke ${st.addForm.cidr} …</div>` : ''}
      </div>` : ''}

      ${!st.openSubnet ? h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between">
          <span class="sect-lbl">Subnet / Prefix</span>
          <span style="font-size:11px;color:var(--text-300)">${subnets.length + st.pending.length} subnet${st.pending.length ? ' · ' + st.pending.length + ' diproses' : ''}</span>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Subnet</th><th>Site</th><th>Kuota</th><th>Tersedia</th><th>Terpakai</th><th>Reserve</th><th>Tak Terdaftar</th><th style="min-width:130px" title="(Terpakai + Reserve + Tak Terdaftar) ÷ Kuota">Utilisasi</th><th>Aksi</th></tr></thead>
          <tbody>
            ${st.rows === null ? h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat…'}</td></tr>` : ''}
            ${st.rows !== null && subnets.length === 0 && st.pending.length === 0 ? h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Belum ada subnet. Klik "Buat &amp; Scan Subnet".</td></tr>` : ''}
            ${st.pending.map(function (p) {
              if (p.status === 'failed') {
                return h`<tr style="background:var(--down-dim)" title="Scan gagal — bisa dijalankan ulang">
                  <td><span class="mono" style="font-size:12px;color:var(--down);font-weight:600">${p.cidr}</span></td>
                  <td style="font-size:11.5px;color:var(--text-300)">${p.agent || '—'}</td>
                  <td colspan="6"><span style="display:inline-flex;align-items:center;gap:7px;font-size:11.5px;color:var(--down)">${App.icon('AlertTriangle', 13)} Scan gagal — timeout / host tidak merespons. Hasil tidak tersimpan.</span></td>
                  <td><div style="display:flex;gap:6px">
                    <button type="button" class="btn-sm-primary" data-action="rescan" data-cidr="${p.cidr}" style="padding:3px 8px">${App.icon('RotateCcw', 12)} Scan Ulang</button>
                    <button type="button" class="btn-sm-ghost" data-action="drop-pending" data-cidr="${p.cidr}" title="Hapus dari antrean" style="padding:3px 8px;color:var(--text-300)">Batal</button>
                  </div></td>
                </tr>`;
              }
              return h`<tr style="background:var(--warn-dim)" title="Discovery sedang berjalan — IP akan muncul setelah selesai">
                <td><span class="mono" style="font-size:12px;color:var(--warn);font-weight:600">${p.cidr}</span></td>
                <td style="font-size:11.5px;color:var(--text-300)">${p.agent || '—'}</td>
                <td colspan="5"><span style="display:inline-flex;align-items:center;gap:7px;font-size:11.5px;color:var(--warn)">${App.icon('Loader2', 13, { style: 'animation:spin .9s linear infinite' })} Memindai jaringan… discovery berjalan di belakang</span></td>
                <td><div style="display:flex;align-items:center;gap:7px">
                  <div style="flex:1;height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;min-width:60px"><div style="width:${p.progress}%;height:100%;background:var(--warn);border-radius:3px;transition:width .4s"></div></div>
                  <span class="mono" style="font-size:11px;color:var(--warn);min-width:32px;text-align:right">${p.progress}%</span>
                </div></td>
                <td><span class="badge badge-warn">Processing</span></td>
              </tr>`;
            })}
            ${subnets.map(function (s) {
              var pct = s.pct;
              return h`<tr>
                <td><span class="mono" style="font-size:12px;color:var(--cyan);font-weight:600">${s.subnet}</span></td>
                <td style="font-size:12px;color:var(--text-200)">${s.site}</td>
                <td><span class="mono" style="font-size:12px;color:var(--text-200)">${s.kuota != null ? s.kuota : '—'}</span></td>
                <td><span style="color:var(--cyan);font-weight:600">${s.tersedia}</span></td>
                <td><span style="color:var(--up);font-weight:600">${s.used}</span></td>
                <td><span style="color:var(--warn)">${s.reserved}</span></td>
                <td>${s.unregistered ? h`<span style="color:var(--down);font-weight:600">${s.unregistered}</span>` : h`<span style="color:var(--text-300)">0</span>`}</td>
                <td title="(${s.used} + ${s.reserved} + ${s.unregistered}) ÷ ${s.kuota != null ? s.kuota : '—'}">
                  <div style="display:flex;align-items:center;gap:7px">
                    <div style="flex:1;height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;min-width:60px"><div style="width:${Math.min(100, pct)}%;height:100%;background:${pct >= 90 ? 'var(--down)' : pct >= 70 ? 'var(--warn)' : 'var(--up)'};border-radius:3px"></div></div>
                    <span class="mono" style="font-size:11px;color:var(--text-300);min-width:32px;text-align:right">${pct}%</span>
                  </div>
                </td>
                <td><div style="display:flex;gap:6px;white-space:nowrap">
                  <button type="button" class="btn-sm-outline" data-action="open-subnet" data-subnet="${s.subnet}" style="padding:3px 8px" aria-label="List IP subnet ${s.subnet}">${App.icon('List', 12)} List IP</button>
                  <button type="button" class="btn-sm-outline" data-action="open-reserve" data-subnet="${s.subnet}" ${s.tersedia ? '' : App.raw('disabled')} title="${s.tersedia ? 'Reserve satu IP di subnet ini' : 'Tidak ada IP tersedia'}" style="padding:3px 8px" aria-label="Reserve IP di ${s.subnet}">${App.icon('Bookmark', 12)} Reserve</button>
                </div></td>
              </tr>`;
            })}
          </tbody>
        </table></div></div>
      </div>` : h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <button type="button" class="btn-sm-ghost" data-action="back-subnets">${App.icon('ChevronLeft', 14)} Semua Subnet</button>
          <span class="mono" style="font-size:14px;color:var(--cyan);font-weight:700">${st.openSubnet}</span>
          <span style="font-size:11.5px;color:var(--text-300)">${detail.length} IP · ${detail.filter(function (r) { return !r.registered; }).length} tak terdaftar</span>
          <div style="margin-left:auto;display:flex;gap:4px;flex-wrap:wrap">
            ${[['all', 'Semua'], ['used', 'Terpakai'], ['available', 'Tersedia'], ['reserved', 'Reserve'], ['unregistered', 'Tak Terdaftar']].map(function (f) {
              var active = st.detailFilter === f[0];
              return h`<button type="button" data-action="detail-filter" data-filter="${f[0]}" style="padding:4px 10px;font-size:11px;border-radius:5px;cursor:pointer;font-family:var(--font-mono);border:1px solid ${active ? 'var(--cyan)' : 'var(--border-base)'};background:${active ? 'var(--cyan-dim)' : 'transparent'};color:${active ? 'var(--cyan)' : 'var(--text-300)'}">${f[1]}</button>`;
            })}
          </div>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>IP Address</th><th>Hostname</th><th>Device</th><th>Tipe</th><th>Status</th><th>Registrasi NMS</th><th>MAC / Vendor</th><th>Last Seen</th><th>Aksi</th></tr></thead>
          <tbody>
            ${detailShown.length === 0 ? h`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Tidak ada IP untuk filter ini.</td></tr>` : ''}
            ${detailShown.map(function (r) {
              return h`<tr>
                <td><span class="mono" style="font-size:11.5px;color:${r.registered ? 'var(--cyan)' : 'var(--warn)'}">${r.ip}</span></td>
                <td style="font-size:12px;color:var(--text-100)">${r.hostname}</td>
                <td style="font-size:12px;color:var(--text-200)">${r.device}</td>
                <td>${r.type === '—' ? h`<span style="color:var(--text-300)">—</span>` : h`<span class="tag">${r.type}</span>`}</td>
                <td>${statusBadge(r.status)}</td>
                <td>${nmsBadge(r.registered)}</td>
                <td><span class="mono" style="font-size:10.5px;color:var(--text-300)">${r.registered ? '—' : r.mac + ' · ' + r.vendor}</span></td>
                <td><span style="font-size:11.5px;color:var(--text-300)">${r.seen}</span></td>
                <td>${!r.registered ? h`<button type="button" class="btn-sm-outline" data-action="register-ip" data-ip="${r.ip}">${App.icon('PlusCircle', 11)} Daftarkan</button>` : h`<span style="font-size:11px;color:var(--text-300)">—</span>`}</td>
              </tr>`;
            })}
          </tbody>
        </table></div></div>
      </div>`}

      ${st.reserveFor ? h`<div style="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:90;display:flex;align-items:center;justify-content:center;padding:20px" data-action="reserve-overlay">
        <div role="dialog" aria-modal="true" aria-label="Reserve IP di ${st.reserveFor.subnet}" data-reserve-dialog style="background:var(--bg-elevated);border:1px solid var(--border-base);border-radius:10px;width:440px;max-width:94vw;box-shadow:0 24px 64px rgba(0,0,0,.5)">
          <div style="padding:14px 18px;border-bottom:1px solid var(--border-dim);display:flex;justify-content:space-between;align-items:center">
            <div>
              <h2 style="font-size:15px;font-weight:700;color:var(--text-100)">Reserve IP</h2>
              <div style="font-size:11px;color:var(--text-300);margin-top:2px">${st.reserveFor.subnet} · ${st.reserveFor.tersedia} IP tersedia</div>
            </div>
            <button type="button" class="btn-sm-ghost" data-action="close-reserve" aria-label="Tutup">${App.icon('X', 14)}</button>
          </div>
          <div style="padding:16px 18px;display:flex;flex-direction:column;gap:12px">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              ${[['from', 'IP Awal *', 'mis. 10.2.0.1'], ['to', 'IP Akhir *', 'mis. 10.2.0.15']].map(function (f) {
                return h`<label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">${f[1]}</span><input data-res-field="${f[0]}" value="${st.resForm[f[0]]}" placeholder="${f[2]}" class="input mono" style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100)"></label>`;
              })}
            </div>
            ${[['site', 'Site *', 'mis. Jakarta Pusat'], ['note', 'Keperluan', 'mis. Blok perangkat jaringan']].map(function (f) {
              return h`<label style="display:flex;flex-direction:column;gap:5px"><span style="font-size:11px;color:var(--text-300)">${f[1]}</span><input data-res-field="${f[0]}" value="${st.resForm[f[0]]}" placeholder="${f[2]}" class="input" style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:var(--radius);padding:8px 10px;font-size:12.5px;color:var(--text-100)"></label>`;
            })}
            ${preview ? h`<div data-reserve-preview style="font-size:11.5px;color:${preview.blocked.length ? 'var(--down)' : 'var(--up)'};line-height:1.5">${preview.list.length} alamat dalam rentang · ${preview.fresh} akan di-reserve${preview.already.length ? ' · ' + preview.already.length + ' sudah reserve' : ''}${preview.blocked.length ? ' · ' + preview.blocked.length + ' sedang dipakai perangkat' : ''}</div>` : ''}
            <div style="font-size:11px;color:var(--text-300);line-height:1.5">Isi satu rentang, mis. 10.2.0.1 sampai 10.2.0.15. Untuk satu alamat saja, isi IP Awal dan IP Akhir dengan nilai sama. IP yang sedang dipakai perangkat tidak bisa di-reserve.</div>
            ${st.resErr ? h`<div style="font-size:12px;color:var(--down)">${st.resErr}</div>` : ''}
          </div>
          <div style="padding:12px 18px;border-top:1px solid var(--border-dim);display:flex;justify-content:flex-end;gap:8px">
            <button type="button" class="btn-sm-ghost" data-action="close-reserve">Batal</button>
            <button type="button" class="btn-sm-primary" data-action="save-reserve">${App.icon('Bookmark', 12)} Simpan Reserve${preview && preview.fresh > 0 ? ' (' + preview.fresh + ' IP)' : ''}</button>
          </div>
        </div>
      </div>` : ''}
    </div>`);
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    if (a === 'reserve-overlay') {
      if (e.target === t) { st.reserveFor = null; render(); }
      return;
    }
    if (a === 'open-add') { st.showAdd = true; st.err = null; render(); return; }
    if (a === 'refresh') { load(); return; }
    if (a === 'do-scan') { doScan(); return; }
    if (a === 'cancel-add') { if (!st.scanning) { st.showAdd = false; st.err = null; render(); } return; }
    if (a === 'rescan') { rescan(t.getAttribute('data-cidr')); return; }
    if (a === 'drop-pending') { dropPending(t.getAttribute('data-cidr')); return; }
    if (a === 'open-subnet') { st.openSubnet = t.getAttribute('data-subnet'); st.detailFilter = 'all'; render(); return; }
    if (a === 'back-subnets') { st.openSubnet = null; render(); return; }
    if (a === 'detail-filter') { st.detailFilter = t.getAttribute('data-filter'); render(); return; }
    if (a === 'register-ip') { st.registered.push(t.getAttribute('data-ip')); render(); return; }
    if (a === 'open-reserve') {
      var sn = t.getAttribute('data-subnet');
      var all = allRows();
      var m = new Map();
      all.forEach(function (r) {
        var key = r.subnet || '—';
        if (!m.has(key)) m.set(key, r);
      });
      var sub = null;
      all.forEach(function (r) {
        if (r.subnet === sn && !sub) {
          var kuota = usableFromCidr(sn);
          var occupied = 0;
          all.forEach(function (x) {
            if (x.subnet !== sn) return;
            if (!x.registered || x.status === 'used' || x.status === 'reserved') occupied++;
          });
          sub = { subnet: sn, site: r.site, group: r.group, tersedia: kuota != null ? Math.max(0, kuota - occupied) : 0 };
        }
      });
      if (sub) openReserve(sub);
      return;
    }
    if (a === 'close-reserve') { st.reserveFor = null; render(); return; }
    if (a === 'save-reserve') { saveReserve(); return; }
  }
  function onInput(e) {
    if (st.disposed) return;
    var add = e.target.closest ? e.target.closest('[data-add-field]') : null;
    if (add) {
      st.addForm[add.getAttribute('data-add-field')] = add.value;
      return;
    }
    var res = e.target.closest ? e.target.closest('[data-res-field]') : null;
    if (res) {
      st.resForm[res.getAttribute('data-res-field')] = res.value;
      st.resErr = '';
      var previewHost = res.closest('[data-reserve-dialog]');
      if (previewHost) {
        var preview = reservePreview();
        var box = previewHost.querySelector('[data-reserve-preview]');
        if (preview && box) {
          box.innerHTML = String(h`<div style="font-size:11.5px;color:${preview.blocked.length ? 'var(--down)' : 'var(--up)'};line-height:1.5">${preview.list.length} alamat dalam rentang · ${preview.fresh} akan di-reserve${preview.already.length ? ' · ' + preview.already.length + ' sudah reserve' : ''}${preview.blocked.length ? ' · ' + preview.blocked.length + ' sedang dipakai perangkat' : ''}</div>`);
        }
      }
    }
  }
  function onChange(e) {
    if (st.disposed) return;
    var add = e.target.closest ? e.target.closest('[data-add-field]') : null;
    if (add) { st.addForm[add.getAttribute('data-add-field')] = add.value; }
  }
  function onKeydown(e) {
    if (st.disposed) return;
    if (e.key === 'Escape' && st.reserveFor) { st.reserveFor = null; render(); }
  }

  el.addEventListener('click', onClick);
  el.addEventListener('input', onInput);
  el.addEventListener('change', onChange);
  el.addEventListener('keydown', onKeydown);
  var progressTimer = setInterval(function () {
    if (st.disposed) return;
    var changed = false;
    st.pending = st.pending.map(function (x) {
      if (x.status !== 'scanning') return x;
      changed = true;
      return Object.assign({}, x, { progress: Math.min(96, x.progress + 3) });
    });
    if (changed) render();
  }, 2000);
  later(function () { finishScan('10.7.0.0/24', 'fail'); }, 6000);
  later(function () { finishScan('172.16.9.0/24', 'success'); }, 8500);
  if (ctx.tenantId) {
    load();
    try { st.agents = TEL.loadAgents(ctx.tenantId) || []; } catch (e) { st.agents = []; }
  }
  render();
  return function () {
    st.disposed = true;
    clearInterval(progressTimer);
    st.timers.forEach(function (id) { clearTimeout(id); });
    st.timers = [];
    el.removeEventListener('click', onClick);
    el.removeEventListener('input', onInput);
    el.removeEventListener('change', onChange);
    el.removeEventListener('keydown', onKeydown);
  };
});
