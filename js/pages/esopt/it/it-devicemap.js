// IT Device Map — port of HEAD:src/screens/ITDeviceMap.jsx.
// Leaflet loads locally via App.load (assets/vendor/leaflet/leaflet.js); tiles use
// lib/offlineTiles.js (canvas grid layer, no network) instead of the OSM tile URL.
// Libs: lib/offlineTiles.js (offlineTileLayer). Keyboard activation mirrors
// lib/a11y.js onActivateKey (Enter/Space) for table rows.
App.page('it-devicemap', async function (el, ctx) {
  var h = App.h;
  var L = window.L || null;
  if (!L) {
    try { await App.load('assets/vendor/leaflet/leaflet.js'); L = window.L || null; } catch (e) { L = null; }
  }
  var OT = null;
  try { OT = await App.lib('lib/offlineTiles.js'); } catch (e) { OT = null; }

  var statusColor = { up: '#0DCC85', warn: '#FFB800', down: '#FF2D55' };
  var panelColor = { up: 'var(--up)', warn: 'var(--warn)', down: 'var(--down)' };
  var statusBadge = { up: 'badge-up', warn: 'badge-warn', down: 'badge-down' };
  var statusLabel = { up: 'Up', warn: 'Warning', down: 'Down' };
  var statusSym = { up: '▲', warn: '!', down: '✕' };

  var SITES = [
    { site:'Jakarta HQ', region:'Jawa', ll:[-6.2088,106.8456], devices:[
      { id:'JKT-CORE-01', name:'Core Router', type:'Router', ip:'10.1.0.1', status:'up', uptime:'182h', last:'baru saja' },
      { id:'JKT-FW-01', name:'Perimeter Firewall', type:'Firewall', ip:'10.1.0.2', status:'up', uptime:'182h', last:'baru saja' },
      { id:'JKT-SRV-01', name:'App Server Node-1', type:'Server', ip:'10.1.10.11', status:'up', uptime:'96h', last:'1m lalu' } ] },
    { site:'Bandung', region:'Jawa', ll:[-6.9175,107.6191], devices:[
      { id:'BDG-DSW-01', name:'Distribution Switch', type:'Switch', ip:'10.2.0.4', status:'up', uptime:'120h', last:'2m lalu' },
      { id:'BDG-UPS-01', name:'UPS Monitor', type:'UPS', ip:'10.2.0.9', status:'warn', uptime:'—', last:'3m lalu', reason:'telemetry_warning', since:'12 menit', reason_detail:'baterai 78% (ambang 80%)' } ] },
    { site:'Cirebon', region:'Jawa', ll:[-6.7320,108.5523], devices:[
      { id:'CRB-WAN-01', name:'WAN Router', type:'Router', ip:'10.3.0.1', status:'up', uptime:'77h', last:'1m lalu' } ] },
    { site:'Semarang', region:'Jawa', ll:[-6.9667,110.4167], devices:[
      { id:'SMG-CORE-01', name:'Core Router', type:'Router', ip:'10.4.0.1', status:'up', uptime:'201h', last:'baru saja' },
      { id:'SMG-NVR-01', name:'CCTV NVR', type:'NVR', ip:'10.4.5.20', status:'up', uptime:'55h', last:'2m lalu' } ] },
    { site:'Yogyakarta', region:'Jawa', ll:[-7.7956,110.3695], devices:[
      { id:'YOG-AP-03', name:'Access Point Gerbang', type:'AP', ip:'10.5.7.13', status:'up', uptime:'44h', last:'4m lalu' } ] },
    { site:'Solo', region:'Jawa', ll:[-7.5755,110.8243], devices:[
      { id:'SOL-DSW-01', name:'Distribution Switch', type:'Switch', ip:'10.6.0.4', status:'up', uptime:'133h', last:'1m lalu' } ] },
    { site:'Surabaya', region:'Jawa', ll:[-7.2575,112.7521], devices:[
      { id:'SBY-CORE-01', name:'Core Router', type:'Router', ip:'10.7.0.1', status:'up', uptime:'190h', last:'baru saja' },
      { id:'SBY-NVR-01', name:'CCTV NVR', type:'NVR', ip:'10.7.5.20', status:'warn', uptime:'—', last:'2m lalu', reason:'telemetry_critical', since:'6 menit', reason_detail:'disk 94% (ambang 90%)' } ] },
    { site:'Malang', region:'Jawa', ll:[-7.9666,112.6326], devices:[
      { id:'MLG-WAN-01', name:'WAN Router', type:'Router', ip:'10.8.0.1', status:'up', uptime:'88h', last:'3m lalu' } ] },
    { site:'Denpasar', region:'Bali & Nusa', ll:[-8.6705,115.2126], devices:[
      { id:'DPS-DSW-01', name:'Distribution Switch', type:'Switch', ip:'10.9.0.4', status:'up', uptime:'150h', last:'1m lalu' } ] },
    { site:'Mataram', region:'Bali & Nusa', ll:[-8.5833,116.1167], devices:[
      { id:'MTR-AP-01', name:'Access Point', type:'AP', ip:'10.10.7.8', status:'up', uptime:'40h', last:'5m lalu' } ] },
    { site:'Kupang', region:'Bali & Nusa', ll:[-10.1772,123.6070], devices:[
      { id:'KUP-VSAT-01', name:'VSAT Router', type:'Router', ip:'10.11.0.1', status:'warn', uptime:'—', last:'12m lalu', reason:'telemetry_warning', since:'21 menit', reason_detail:'latency 180 ms (ambang 150 ms)' } ] },
    { site:'Banda Aceh', region:'Sumatera', ll:[5.5483,95.3238], devices:[
      { id:'ACE-WAN-01', name:'WAN Router', type:'Router', ip:'10.20.0.1', status:'up', uptime:'62h', last:'2m lalu' } ] },
    { site:'Medan', region:'Sumatera', ll:[3.5952,98.6722], devices:[
      { id:'MDN-CORE-01', name:'Core Router', type:'Router', ip:'10.21.0.1', status:'up', uptime:'175h', last:'baru saja' },
      { id:'MDN-WAN-02', name:'WAN Router Backup', type:'Router', ip:'10.21.0.2', status:'down', uptime:'—', last:'18m lalu', reason:'asset_down', since:'18 menit' } ] },
    { site:'Padang', region:'Sumatera', ll:[-0.9471,100.4172], devices:[
      { id:'PDG-DSW-01', name:'Distribution Switch', type:'Switch', ip:'10.22.0.4', status:'up', uptime:'99h', last:'3m lalu' } ] },
    { site:'Pekanbaru', region:'Sumatera', ll:[0.5071,101.4478], devices:[
      { id:'PKU-FW-01', name:'Branch Firewall', type:'Firewall', ip:'10.23.0.2', status:'up', uptime:'140h', last:'1m lalu' } ] },
    { site:'Jambi', region:'Sumatera', ll:[-1.6101,103.6131], devices:[
      { id:'JMB-AP-02', name:'Access Point', type:'AP', ip:'10.24.7.9', status:'up', uptime:'33h', last:'6m lalu' } ] },
    { site:'Palembang', region:'Sumatera', ll:[-2.9761,104.7754], devices:[
      { id:'PLM-WAN-01', name:'WAN Router', type:'Router', ip:'10.25.0.1', status:'warn', uptime:'—', last:'8m lalu', reason:'heartbeat_stale', since:'8 menit' } ] },
    { site:'Bandar Lampung', region:'Sumatera', ll:[-5.3971,105.2668], devices:[
      { id:'LPG-DSW-01', name:'Distribution Switch', type:'Switch', ip:'10.26.0.4', status:'up', uptime:'110h', last:'2m lalu' } ] },
    { site:'Pontianak', region:'Kalimantan', ll:[-0.0263,109.3425], devices:[
      { id:'PNK-WAN-01', name:'WAN Router', type:'Router', ip:'10.30.0.1', status:'up', uptime:'70h', last:'3m lalu' } ] },
    { site:'Banjarmasin', region:'Kalimantan', ll:[-3.3194,114.5906], devices:[
      { id:'BJM-DSW-01', name:'Distribution Switch', type:'Switch', ip:'10.31.0.4', status:'up', uptime:'125h', last:'1m lalu' } ] },
    { site:'Balikpapan', region:'Kalimantan', ll:[-1.2379,116.8529], devices:[
      { id:'BPN-SRV-01', name:'Edge Server', type:'Server', ip:'10.32.10.5', status:'warn', uptime:'201h', last:'2m lalu', reason:'telemetry_critical', since:'4 menit', reason_detail:'CPU 94% (ambang 90%)' } ] },
    { site:'Makassar', region:'Sulawesi', ll:[-5.1477,119.4327], devices:[
      { id:'MKS-CORE-01', name:'Core Router', type:'Router', ip:'10.40.0.1', status:'up', uptime:'160h', last:'baru saja' },
      { id:'MKS-DSW-02', name:'Distribution Switch', type:'Switch', ip:'10.40.0.4', status:'down', uptime:'—', last:'25m lalu', reason:'asset_down', since:'25 menit' } ] },
    { site:'Manado', region:'Sulawesi', ll:[1.4748,124.8421], devices:[
      { id:'MDO-AP-01', name:'Access Point', type:'AP', ip:'10.41.7.6', status:'warn', uptime:'—', last:'9m lalu', reason:'agent_offline', since:'9 menit' } ] },
    { site:'Ternate', region:'Maluku & Papua', ll:[0.7900,127.3800], devices:[
      { id:'TTE-WAN-01', name:'VSAT Router', type:'Router', ip:'10.50.0.1', status:'up', uptime:'52h', last:'5m lalu' } ] },
    { site:'Ambon', region:'Maluku & Papua', ll:[-3.6954,128.1814], devices:[
      { id:'AMB-AP-01', name:'Access Point', type:'AP', ip:'10.51.7.4', status:'down', uptime:'—', last:'31m lalu', reason:'asset_down', since:'31 menit' } ] },
    { site:'Sorong', region:'Maluku & Papua', ll:[-0.8762,131.2558], devices:[
      { id:'SRG-WAN-01', name:'WAN Router', type:'Router', ip:'10.52.0.1', status:'up', uptime:'48h', last:'4m lalu' } ] },
    { site:'Manokwari', region:'Maluku & Papua', ll:[-0.8615,134.0620], devices:[
      { id:'MKW-DSW-01', name:'Distribution Switch', type:'Switch', ip:'10.53.0.4', status:'up', uptime:'60h', last:'6m lalu' } ] },
    { site:'Jayapura', region:'Maluku & Papua', ll:[-2.5337,140.7181], devices:[
      { id:'JAP-VSAT-01', name:'VSAT Router', type:'Router', ip:'10.54.0.1', status:'down', uptime:'—', last:'40m lalu', reason:'asset_down', since:'40 menit' } ] },
  ];

  function siteStatus(s) {
    return s.devices.some(function (d) { return d.status === 'down'; }) ? 'down'
      : s.devices.some(function (d) { return d.status === 'warn'; }) ? 'warn' : 'up';
  }
  var REASON = {
    asset_down: { id: 'Perangkat tidak merespons', en: 'Device not responding', sev: 'critical' },
    agent_offline: { id: 'Probe agent terputus', en: 'Probe agent offline', sev: 'critical' },
    agent_error: { id: 'Probe agent bermasalah', en: 'Probe agent error', sev: 'critical' },
    telegraf_not_running: { id: 'Layanan Telegraf berhenti', en: 'Telegraf service stopped', sev: 'critical' },
    telemetry_critical: { id: 'Metrik melewati ambang kritis', en: 'Metric above critical threshold', sev: 'critical' },
    heartbeat_missing: { id: 'Tidak ada sinyal hidup', en: 'No heartbeat received', sev: 'warning' },
    heartbeat_stale: { id: 'Sinyal hidup tertunda', en: 'Heartbeat delayed', sev: 'warning' },
    telemetry_missing: { id: 'Data metrik tidak terkirim', en: 'Metric data not received', sev: 'warning' },
    telemetry_warning: { id: 'Metrik mendekati ambang', en: 'Metric approaching threshold', sev: 'warning' },
  };
  function reasonLabel(d, lang) {
    if (!d || !d.reason) return null;
    var base = (REASON[d.reason] && REASON[d.reason][lang || 'id']) || d.reason;
    return d.reason_detail ? base + ' — ' + d.reason_detail : base;
  }
  function reasonSev(d) { return (d && REASON[d.reason] && REASON[d.reason].sev) || 'warning'; }
  function isLiveAlert(d) { return reasonSev(d) === 'critical'; }
  var severityRank = { down: 0, warn: 1, up: 2 };

  var allDevices = [];
  SITES.forEach(function (s) {
    s.devices.forEach(function (d) {
      var copy = {};
      Object.keys(d).forEach(function (k) { copy[k] = d[k]; });
      copy.site = s.site; copy.region = s.region;
      allDevices.push(copy);
    });
  });
  var counts = {};
  allDevices.forEach(function (d) { counts[d.status] = (counts[d.status] || 0) + 1; });
  var totalDevices = allDevices.length;
  var online = counts.up || 0;
  var downCount = counts.down || 0;

  var liveAlerts = (function () {
    var out = [];
    var agentSites = {};
    allDevices.forEach(function (d) {
      if (!isLiveAlert(d)) return;
      var isAgent = d.reason === 'agent_offline' || d.reason === 'agent_error' || d.reason === 'telegraf_not_running';
      if (isAgent) {
        if (agentSites[d.site]) return;
        agentSites[d.site] = true;
        var n = allDevices.filter(function (x) { return x.site === d.site && isLiveAlert(x) && x.reason === d.reason; }).length;
        var a = {};
        Object.keys(d).forEach(function (k) { a[k] = d[k]; });
        a.grouped = n;
        out.push(a);
      } else {
        var b = {};
        Object.keys(d).forEach(function (k) { b[k] = d[k]; });
        b.grouped = 1;
        out.push(b);
      }
    });
    return out;
  })();

  var troubled = allDevices.filter(function (d) { return d.status !== 'up'; }).sort(function (a, b) {
    return (severityRank[a.status] - severityRank[b.status]) || a.id.localeCompare(b.id);
  });

  var st = {
    disposed: false,
    selected: null,
    filter: 'all',
    search: '',
    showAllTroubled: false,
    ts: new Date('2026-05-31T09:14:00+07:00'),
  };
  var map = null;
  var layer = null;
  var markers = {};
  var sizeTimer = null;

  function visibleSites() {
    var q = st.search.trim().toLowerCase();
    return SITES.filter(function (s) {
      var passStatus = st.filter === 'all' ? true : s.devices.some(function (d) { return d.status === st.filter; });
      var passSearch = !q || s.site.toLowerCase().indexOf(q) !== -1 || s.region.toLowerCase().indexOf(q) !== -1
        || s.devices.some(function (d) { return d.id.toLowerCase().indexOf(q) !== -1 || d.name.toLowerCase().indexOf(q) !== -1 || d.ip.indexOf(q) !== -1; });
      return passStatus && passSearch;
    });
  }
  function selectedSite() {
    if (!st.selected) return null;
    var hit = null;
    SITES.forEach(function (s) { if (s.site === st.selected) hit = s; });
    return hit;
  }

  function renderDetail() {
    var node = el.querySelector('[data-site-detail]');
    if (!node) return;
    var sel = selectedSite();
    if (!sel) { node.innerHTML = ''; return; }
    var sst = siteStatus(sel);
    node.innerHTML = String(h`<div class="card p-[15px] gap-0" style="flex-shrink:0;padding:14px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
        <div>
          <div style="display:flex;align-items:center;gap:6px">
            ${App.icon('MapPin', 13, { style: 'color:var(--cyan)' })}
            <span style="font-size:13.5px;font-weight:700;color:var(--text-100)">${sel.site}</span>
          </div>
          <div style="font-size:11px;color:var(--text-300);margin-top:2px;padding-left:19px">${sel.region} · ${sel.devices.length} perangkat</div>
        </div>
        <span class="badge ${statusBadge[sst]}">${statusLabel[sst]}</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${sel.devices.map(function (d) {
          return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:6px;padding:8px 10px">
            <div style="display:flex;align-items:center;gap:7px">
              <span style="width:8px;height:8px;border-radius:50%;background:${panelColor[d.status]};flex-shrink:0"></span>
              <span class="mono" style="font-size:11.5px;color:var(--cyan);font-weight:600">${d.id}</span>
              <span class="badge ${statusBadge[d.status]}" style="margin-left:auto;font-size:9px">${statusLabel[d.status]}</span>
            </div>
            <div style="font-size:12px;color:var(--text-100);margin-top:4px;padding-left:15px">${d.name} <span style="color:var(--text-300)">· ${d.type}</span></div>
            <div style="display:flex;gap:12px;margin-top:3px;padding-left:15px;font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">
              <span>${d.ip}</span>
              <span>${d.status === 'down' ? '⋯ tak terjangkau' : 'uptime ' + d.uptime}</span>
              <span style="margin-left:auto">${d.last}</span>
            </div>
            ${d.reason ? h`<div style="margin-top:4px;padding-left:15px;font-size:10.5px;line-height:1.45;color:${d.status === 'down' ? 'var(--down)' : 'var(--warn)'}">${reasonLabel(d)}<span style="color:var(--text-300)"> · ${d.since}</span></div>` : ''}
          </div>`;
        })}
      </div>
    </div>`);
  }

  function renderList() {
    var node = el.querySelector('[data-site-list]');
    if (!node) return;
    var vis = visibleSites();
    var countNode = el.querySelector('[data-site-count]');
    if (countNode) countNode.textContent = vis.length + ' site';
    var filterBtns = el.querySelectorAll('[data-action="filter"]');
    filterBtns.forEach(function (b) {
      var active = b.getAttribute('data-filter') === st.filter;
      b.style.background = active ? 'var(--cyan-dim)' : '';
      b.style.borderColor = active ? 'var(--cyan)' : '';
      b.style.color = active ? 'var(--cyan)' : '';
    });
    if (vis.length === 0) {
      node.innerHTML = String(h`<div style="padding:20px 14px;text-align:center;font-size:12px;color:var(--text-300)">Tidak ada site sesuai filter.</div>`);
      return;
    }
    node.innerHTML = String(h`${vis.map(function (s) {
      var sst = siteStatus(s);
      var down = s.devices.filter(function (d) { return d.status === 'down'; }).length;
      var isSel = st.selected === s.site;
      return h`<div data-action="select-site" data-site="${s.site}" role="button" tabindex="0" aria-label="${s.site}" style="padding:9px 12px;border-bottom:1px solid var(--border-dim);border-left:${sst === 'down' ? '3px solid var(--down)' : sst === 'warn' ? '3px solid var(--warn)' : '3px solid transparent'};cursor:pointer;transition:background var(--t-fast);background:${isSel ? 'var(--cyan-dim)' : 'transparent'}">
        <div style="display:flex;align-items:center;gap:8px">
          <span style="width:8px;height:8px;border-radius:50%;background:${panelColor[sst]};flex-shrink:0"></span>
          <span style="font-size:12.5px;color:${isSel ? 'var(--cyan)' : 'var(--text-100)'};font-weight:600">${s.site}</span>
          <span style="margin-left:auto;font-size:10px;color:var(--text-300);font-family:var(--font-mono)">${s.devices.length} dev</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-top:3px;padding-left:16px;font-size:10.5px;color:var(--text-300)">
          <span>${s.region}</span>
          ${down > 0 ? h`<span class="badge badge-down" style="font-size:8.5px;margin-left:auto">${down} down</span>` : ''}
        </div>
      </div>`;
    })}`);
  }

  function renderTroubled() {
    var node = el.querySelector('[data-troubled-body]');
    var btn = el.querySelector('[data-action="toggle-troubled"]');
    if (btn) btn.textContent = st.showAllTroubled ? 'Tampilkan 10 teratas' : 'Lihat semua (' + troubled.length + ')';
    if (!node) return;
    if (troubled.length === 0) {
      node.innerHTML = String(h`<div style="padding:18px 14px;font-size:12px;color:var(--text-300);text-align:center">Semua perangkat normal.</div>`);
      return;
    }
    var shown = troubled.slice(0, st.showAllTroubled ? troubled.length : 10);
    node.innerHTML = String(h`<div class="table-container"><table class="table dtable">
      <thead><tr><th style="width:34px">#</th><th>ID</th><th>Lokasi</th><th>Penyebab</th><th style="width:92px">Last seen</th><th style="width:92px">Status</th></tr></thead>
      <tbody>
        ${shown.map(function (d, i) {
          return h`<tr data-action="open-alert" data-device="${d.id}" tabindex="0" aria-label="Buka alert ${d.id} di Alert Center" style="cursor:pointer;${d.status === 'down' ? 'background:rgba(220,38,38,.045)' : ''}">
            <td style="color:var(--text-300)">${i + 1}</td>
            <td class="mono" style="color:var(--cyan);font-weight:600">${d.id}</td>
            <td>${d.site}</td>
            <td style="color:var(--text-200)">${reasonLabel(d)}</td>
            <td class="mono" style="color:var(--text-300);font-size:11px">${d.last}</td>
            <td><span class="badge ${statusBadge[d.status]}" style="font-size:9px">${statusLabel[d.status]}</span></td>
          </tr>`;
        })}
      </tbody>
    </table></div>`);
  }

  function renderShell() {
    el.innerHTML = String(h`<div style="display:flex;flex-direction:column;height:calc(100vh - var(--topbar-h) - 44px);gap:0">
      <div class="page-hdr" style="margin-bottom:12px;display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">IT Device Map</h1>
          <div class="page-sub">Lokasi &amp; status perangkat IT lintas site · ${online}/${totalDevices} up · ${SITES.length} site${downCount > 0 ? h`<span style="color:var(--down);font-weight:600"> · ✕ ${downCount} down</span>` : ''}</div>
        </div>
        <button type="button" class="btn-sm-outline" data-action="center" style="font-size:11px">${App.icon('RotateCcw', 12)} Center Map</button>
      </div>

      <div class="card p-[15px] gap-0" style="padding:7px 12px;margin-bottom:10px;display:flex;align-items:center;gap:10px;overflow-x:auto">
        <span class="sect-lbl" style="flex-shrink:0;display:inline-flex;align-items:center;gap:5px;color:var(--down)"><span style="width:7px;height:7px;border-radius:50%;background:var(--down)"></span> Live Alert</span>
        ${liveAlerts.length === 0 ? h`<span style="font-size:11.5px;color:var(--text-300)">Tidak ada alert aktif</span>` : liveAlerts.map(function (a) {
          return h`<div title="${a.id} · ${a.site} · sejak ${a.since} lalu" style="display:flex;align-items:center;gap:6px;flex-shrink:0;font-size:11px;background:var(--down-dim);border:1px solid rgba(220,38,38,.25);border-radius:5px;padding:3px 9px">
            <span class="mono" style="color:#B91C1C;font-weight:700">${a.id}</span>
            <span style="color:var(--text-300)">${a.site}</span>
            <span style="color:#7F1D1D">· ${reasonLabel(a)}</span>
            ${a.grouped > 1 ? h`<span class="badge badge-down" style="font-size:8.5px">${a.grouped} perangkat</span>` : ''}
            <span class="mono" style="color:var(--text-300);font-size:10px">${a.since}</span>
          </div>`;
        })}
      </div>

      <div style="display:flex;gap:12px;flex:1;overflow:hidden;min-height:0">
        <div style="flex:1;position:relative;overflow:hidden">
          <div class="card p-[15px] gap-0" style="height:100%;padding:0;overflow:hidden;position:relative">
            <div data-devicemap style="position:absolute;inset:0;z-index:0"></div>
            <div style="position:absolute;top:12px;left:12px;z-index:1000;pointer-events:none;background:rgba(255,255,255,0.92);border:1px solid var(--border-base);border-radius:var(--radius);padding:10px 14px;box-shadow:var(--shadow-md);display:flex;gap:16px">
              ${['up', 'warn', 'down'].map(function (k) {
                return h`<div style="display:flex;align-items:center;gap:6px;font-size:11.5px"><div style="width:13px;height:13px;border-radius:50%;background:${statusColor[k]};display:flex;align-items:center;justify-content:center;font-size:8px;font-weight:800;color:#fff">${statusSym[k]}</div><span style="color:#334155">${statusLabel[k]}</span></div>`;
              })}
            </div>
            <div style="position:absolute;bottom:10px;left:10px;z-index:1000;pointer-events:none;font-family:var(--font-mono);font-size:11px;color:var(--text-200);background:rgba(255,255,255,0.9);border:1px solid var(--border-base);border-radius:6px;padding:3px 8px">${st.ts.toLocaleTimeString('id-ID')} WIB</div>
          </div>
        </div>

        <div style="width:290px;display:flex;flex-direction:column;gap:10px;overflow:hidden">
          <div data-site-detail style="display:flex;flex-direction:column;gap:10px"></div>
          <div class="card p-[15px] gap-0" style="flex:1;padding:0;overflow:hidden;display:flex;flex-direction:column">
            <div style="padding:10px 12px 8px;border-bottom:1px solid var(--border-dim);flex-shrink:0">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
                <span class="sect-lbl">Site &amp; Perangkat</span>
                <span data-site-count style="font-size:10.5px;color:var(--text-300)"></span>
              </div>
              <div style="display:flex;gap:5px;margin-bottom:8px;flex-wrap:wrap">
                ${[['all', 'Semua'], ['down', 'Down'], ['warn', 'Warning'], ['up', 'Up']].map(function (pair) {
                  var active = st.filter === pair[0];
                  return h`<button type="button" class="btn-sm-outline" data-action="filter" data-filter="${pair[0]}" style="font-size:10.5px;padding:2px 8px;${active ? 'background:var(--cyan-dim);border-color:var(--cyan);color:var(--cyan)' : ''}">${pair[0] !== 'all' ? h`<span style="width:7px;height:7px;border-radius:50%;background:${statusColor[pair[0]]};display:inline-block;margin-right:4px"></span>` : ''}${pair[1]}</button>`;
                })}
              </div>
              <div style="position:relative">
                <span style="position:absolute;left:8px;top:50%;transform:translateY(-50%);color:var(--text-300);display:inline-flex">${App.icon('Search', 13)}</span>
                <input class="input" data-search value="${st.search}" placeholder="Cari site / perangkat / IP…" aria-label="Cari site / perangkat / IP" style="width:100%;padding:6px 8px 6px 28px;font-size:11.5px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:6px;color:var(--text-100)">
              </div>
            </div>
            <div data-site-list style="overflow-y:auto;flex:1"></div>
          </div>
        </div>
      </div>

      <div style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap">
        <div class="card p-[15px] gap-0" style="flex:1 1 300px;padding:10px 14px">
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
            <span class="sect-lbl" style="flex-shrink:0;display:inline-flex;align-items:center;gap:5px">${App.icon('Activity', 12)} Ringkasan Perangkat</span>
            ${['up', 'warn', 'down'].map(function (k) {
              return h`<div style="display:flex;align-items:center;gap:6px;font-size:11.5px"><span style="width:9px;height:9px;border-radius:50%;background:${panelColor[k]}"></span><span style="color:var(--text-300)">${statusLabel[k]}</span><span class="mono" style="color:var(--text-100);font-weight:700">${counts[k] || 0}</span></div>`;
            })}
            <span style="margin-left:auto;font-size:11px;color:var(--text-300)">Total ${totalDevices} perangkat · ${SITES.length} site</span>
          </div>
        </div>
        <div class="card p-[15px] gap-0" style="flex:1 1 560px;padding:0;overflow:hidden">
          <div style="padding:10px 14px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;gap:10px">
            <span class="sect-lbl" style="display:inline-flex;align-items:center;gap:5px">${App.icon('Wifi', 12)} Perangkat Bermasalah</span>
            <span style="font-size:10.5px;color:var(--text-300)">${troubled.length} perangkat</span>
            ${troubled.length > 10 ? h`<button type="button" class="btn-sm-ghost" data-action="toggle-troubled" style="font-size:10.5px;color:var(--cyan);margin-left:auto"></button>` : ''}
          </div>
          <div data-troubled-body></div>
        </div>
      </div>
    </div>`);
  }

  function syncMarkers() {
    if (!map || !layer || !L) return;
    var lolos = {};
    visibleSites().forEach(function (s) { lolos[s.site] = true; });
    layer.clearLayers();
    markers = {};
    SITES.forEach(function (s) {
      var redup = !lolos[s.site];
      var sst = siteStatus(s);
      var color = statusColor[sst];
      var n = s.devices.length;
      var down = s.devices.filter(function (d) { return d.status === 'down'; }).length;
      var html =
        '<div style="position:relative;width:18px;height:18px;">' +
        '<div style="position:absolute;inset:0;border-radius:50%;background:' + color + ';box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,.5);' + (sst === 'down' ? 'animation:none;' : '') + '"></div>' +
        '<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#fff;font-size:9px;font-weight:800;line-height:1;">' + statusSym[sst] + '</div>' +
        (n > 1 ? '<div style="position:absolute;left:12px;top:-8px;min-width:14px;height:14px;padding:0 3px;border-radius:7px;background:#1E293B;color:#fff;font-size:8px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 1.5px #fff;">' + n + '</div>' : '') +
        '</div>';
      var m = L.marker(s.ll, {
        icon: L.divIcon({ html: html, className: 'dev-div', iconSize: [18, 18], iconAnchor: [9, 9] }),
        riseOnHover: true, opacity: redup ? 0.28 : 1, zIndexOffset: redup ? 0 : 500,
      }).addTo(layer);
      m.on('click', function () { selectSite(s.site); });
      m.bindTooltip(s.site + ' · ' + n + ' perangkat' + (down ? ' · ' + down + ' down' : ''), { direction: 'top', offset: [0, -10] });
      markers[s.site] = m;
    });
  }

  function applyView() {
    if (!map) return;
    if (st.selected) {
      var s = selectedSite();
      if (s) {
        map.flyTo(s.ll, Math.max(map.getZoom(), 7), { duration: 0.6 });
        if (markers[st.selected]) markers[st.selected].openTooltip();
      }
      return;
    }
    var q = st.search.trim().toLowerCase();
    var aktif = st.filter !== 'all' || q.length > 0;
    if (!aktif) { map.flyTo([-2.4, 118], 5, { duration: 0.5 }); return; }
    var vis = visibleSites();
    if (!vis.length || !L) return;
    map.flyToBounds(L.latLngBounds(vis.map(function (x) { return x.ll; })), { padding: [60, 60], maxZoom: 8, duration: 0.6 });
  }

  function selectSite(name) {
    st.selected = name;
    renderDetail();
    renderList();
    applyView();
  }

  function centerMap() {
    if (map) map.flyTo([-2.4, 118], 5, { duration: 0.6 });
    st.selected = null;
    renderDetail();
    renderList();
  }

  function initMap() {
    var node = el.querySelector('[data-devicemap]');
    if (!node || !L) return;
    map = L.map(node, { center: [-2.4, 118], zoom: 5, zoomControl: false, preferCanvas: true });
    L.control.zoom({ position: 'topright' }).addTo(map);
    if (OT && OT.offlineTileLayer) OT.offlineTileLayer(L, { maxZoom: 18 }).addTo(map);
    layer = L.layerGroup().addTo(map);
    sizeTimer = setTimeout(function () { if (map && !st.disposed) map.invalidateSize(); }, 150);
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    if (a === 'center') { centerMap(); return; }
    if (a === 'filter') {
      st.filter = t.getAttribute('data-filter');
      renderList();
      syncMarkers();
      applyView();
      return;
    }
    if (a === 'select-site') {
      var site = t.getAttribute('data-site');
      selectSite(st.selected === site ? null : site);
      return;
    }
    if (a === 'toggle-troubled') { st.showAllTroubled = !st.showAllTroubled; renderTroubled(); return; }
    if (a === 'open-alert') { ctx.navigate('alert-center', { device: t.getAttribute('data-device') }); return; }
  }
  function onKeydown(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    if (a !== 'open-alert' && a !== 'select-site') return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (a === 'open-alert') { ctx.navigate('alert-center', { device: t.getAttribute('data-device') }); return; }
    var site = t.getAttribute('data-site');
    selectSite(st.selected === site ? null : site);
  }
  function onInput(e) {
    if (st.disposed) return;
    var inp = e.target.closest ? e.target.closest('[data-search]') : null;
    if (!inp) return;
    st.search = inp.value;
    renderList();
    syncMarkers();
    applyView();
  }
  function onMouseover(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action="select-site"]') : null;
    if (t && st.selected !== t.getAttribute('data-site')) t.style.background = 'var(--bg-elevated)';
  }
  function onMouseout(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action="select-site"]') : null;
    if (t && st.selected !== t.getAttribute('data-site')) t.style.background = 'transparent';
  }

  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeydown);
  el.addEventListener('input', onInput);
  el.addEventListener('mouseover', onMouseover);
  el.addEventListener('mouseout', onMouseout);
  renderShell();
  renderDetail();
  renderList();
  renderTroubled();
  initMap();
  syncMarkers();
  return function () {
    st.disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKeydown);
    el.removeEventListener('input', onInput);
    el.removeEventListener('mouseover', onMouseover);
    el.removeEventListener('mouseout', onMouseout);
    if (sizeTimer) clearTimeout(sizeTimer);
    if (map) { try { map.remove(); } catch (e) {} map = null; layer = null; markers = {}; }
  };
});
