// Capacity Planning — port of HEAD:src/screens/Capacity.jsx (Recharts -> App.ui.chart).
// Libs: lib/api.js (CapacityRes, getSeries, Assets, Sites), lib/locationHierarchy.js, lib/capacityScope.js.
App.page('capacity', async function (el, ctx) {
  var h = App.h;
  var API, LH, CS;
  try {
    API = await App.lib('lib/api.js');
    LH = await App.lib('lib/locationHierarchy.js');
    CS = await App.lib('lib/capacityScope.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var RISK_UI = { ok: 'low', warn: 'medium', crit: 'high' };
  function capFromDB(r) {
    return {
      resource: r.resource, asset_code: r.asset_code != null ? r.asset_code : null, sites: r.sites != null ? r.sites : null,
      used: Number(r.used), total: Number(r.total), unit: r.unit, trend: r.trend, fill: r.time_to_fill, risk: RISK_UI[r.risk] || 'low',
    };
  }
  function resType(name) {
    var n = String(name).toLowerCase();
    if (n.includes('cpu')) return 'CPU';
    if (n.includes('ram') || n.includes('mem')) return 'RAM';
    if (n.includes('disk') || n.includes('storage')) return 'Disk';
    if (n.includes('wan') || n.includes('bandwidth') || n.includes('link') || n.includes('uplink')) return 'WAN';
    return null;
  }
  function utilPct(r) { return r.total ? Math.round(r.used / r.total * 100) : 0; }
  function wanUtil(w) { return w.capacity ? Math.round(Math.max(w.in_mbps, w.out_mbps) / w.capacity * 100) : 0; }
  function mbps(n) { return n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' Gbps' : n + ' Mbps'; }
  function parseDays(fill) {
    var s = String(fill).toLowerCase();
    var m = /(\d+)/.exec(s);
    if (!m) return null;
    var d = parseInt(m[1], 10);
    if (s.includes('bulan') || s.includes('bln')) d *= 30;
    if (s.includes('tahun') || s.includes('thn')) d *= 365;
    return d;
  }
  var SERIES_KEYS = [['cpu', 'CPU', '#F59E0B'], ['mem', 'RAM', '#1E3ABA'], ['disk', 'Disk', '#DC2626']];
  var PIE_COLORS = ['#1E3ABA', '#0DCC85', '#F59E0B', '#DC2626', '#7C3AED', '#0EA5E9', '#14B8A6', '#EC4899'];
  var METRIC_LABEL = { cpu: 'CPU', mem: 'RAM', disk: 'Disk' };

  function capBar(val) {
    var color = val > 90 ? 'var(--down)' : val >= 75 ? 'var(--warn)' : 'var(--up)';
    return h`<div style="display:flex;align-items:center;gap:8">
      <div style="flex:1;height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${Math.min(val, 100)}%;height:100%;background:${color};border-radius:4px;transition:width .4s ease"></div></div>
      <span style="font-family:var(--font-mono);font-size:11px;color:${color};min-width:36px;text-align:right">${val}%</span>
    </div>`;
  }
  function tenantTag() {
    return h`<span title="Sumber datanya belum punya dimensi lokasi" style="margin-left:8px;padding:1px 6px;border-radius:4px;font-size:9.5px;font-weight:600;letter-spacing:.04em;color:var(--warn);background:var(--bg-overlay);border:1px solid var(--border-dim)">SELURUH TENANT</span>`;
  }
  function locCell(v) {
    return v
      ? h`<span style="font-size:12px;color:var(--text-300)">${v}</span>`
      : h`<span style="font-size:11.5px;color:var(--text-300);font-style:italic">Lintas lokasi</span>`;
  }
  function riskBadge(r) {
    if (r === 'medium') return h`<span class="badge badge-warn">Medium</span>`;
    if (r === 'high') return h`<span class="badge badge-critical">High</span>`;
    return h`<span class="badge badge-up">Low</span>`;
  }
  function chartToggle(group, value, options) {
    return h`<div style="display:inline-flex;gap:2px;background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:6px;padding:2px">
      ${options.map(function (o) {
        var active = value === o.key;
        return h`<button type="button" data-action="${group}" data-key="${o.key}" aria-pressed="${active}" title="${o.label}" style="display:flex;align-items:center;gap:4px;padding:3px 8px;font-size:11px;cursor:pointer;border:none;border-radius:4px;font-family:var(--font-mono);background:${active ? 'var(--cyan-dim)' : 'transparent'};color:${active ? 'var(--cyan)' : 'var(--text-300)'}">${o.label}</button>`;
      })}
    </div>`;
  }
  function legendRow() {
    return h`<div style="display:flex;gap:16px;margin-top:8px;justify-content:center">${SERIES_KEYS.map(function (s) {
      return h`<div style="display:flex;align-items:center;gap:5px;font-size:11px"><div style="width:16px;height:2px;background:${s[2]};border-radius:1px"></div><span style="color:var(--text-300)">${s[1]}</span></div>`;
    })}</div>`;
  }

  var st = {
    disposed: false, charts: new Set(), chartPromises: [],
    RESOURCES: [], topConsumers: [], trendData: [], wanRows: [], assets: [], sites: [], nodes: [],
    cardFilter: null, locF: 'all', projType: 'line', topType: 'bar', pieMetric: 'cpu',
  };
  function destroyCharts() {
    st.chartPromises.forEach(function (p) { try { if (p.destroy) p.destroy(); } catch (e) {} });
    st.charts.forEach(function (d) { try { d(); } catch (e) {} });
    st.chartPromises = []; st.charts.clear();
  }
  function num(v) { var n = Number(v); return v == null || isNaN(n) ? null : n; }

  function render() {
    if (st.disposed) return;
    destroyCharts();
    var RESOURCES = st.RESOURCES, topConsumers = st.topConsumers, trendData = st.trendData;
    var assetByCode = {};
    st.assets.forEach(function (a) { assetByCode[a.code] = a; });
    var assetByName = {};
    st.assets.forEach(function (a) { assetByName[a.name] = a; });
    var resNodeIds = RESOURCES.map(function (r) { return CS.resourceNodeIds(r, assetByCode, st.nodes, st.sites); });
    var scopeOpts = CS.scopeOptions(st.nodes, resNodeIds);
    var scopeSet = st.locF === 'all' ? null : CS.subtreeIds(st.nodes, st.locF);
    var scopeTrail = CS.scopePath(st.nodes, st.locF);
    var scoped = RESOURCES.filter(function (r, i) { return CS.inScope(resNodeIds[i], scopeSet); });
    var consumers = !scopeSet ? topConsumers : topConsumers.filter(function (c) {
      var a = assetByName[c.name];
      return CS.inScope(CS.resourceNodeIds({ asset_code: a ? a.code : undefined }, assetByCode, st.nodes, st.sites), scopeSet);
    });
    var highRisk = scoped.filter(function (r) { return r.risk === 'high'; }).length;
    function needScale(key) { return scoped.filter(function (r) { return resType(r.resource) === key && utilPct(r) > 80; }).length; }
    var shownResources = st.cardFilter
      ? scoped.filter(function (r) { return resType(r.resource) === st.cardFilter && utilPct(r) > 80; })
      : scoped;
    var fillSoon = scoped
      .map(function (r) { return Object.assign({}, r, { days: parseDays(r.fill) }); })
      .filter(function (r) { return r.days != null && r.days <= 60; })
      .sort(function (a, b) { return a.days - b.days; });
    var wanScopes = st.wanRows.filter(function (w) { return st.locF === 'all' || w.site === st.locF; });
    var seenAsset = {}, assetOrder = [];
    wanScopes.forEach(function (w) { if (!seenAsset[w.asset]) { seenAsset[w.asset] = true; assetOrder.push(w.asset); } });
    var byAsset = assetOrder.map(function (code) {
      var list = wanScopes.filter(function (w) { return w.asset === code; });
      var cap = list.reduce(function (t, w) { return t + Number(w.capacity || 0); }, 0);
      var worst = list.reduce(function (m, w) { return Math.max(m, wanUtil(w)); }, 0);
      return { code: code, device: list[0].device, site: list[0].site, list: list, cap: cap, worst: worst };
    }).sort(function (a, b) { return b.worst - a.worst; });

    var kpiDefs = [
      { key: 'CPU', label: 'CPU Perlu Scale', c: 'c-warn', color: 'var(--warn)' },
      { key: 'RAM', label: 'RAM Perlu Scale', c: 'c-warn', color: 'var(--warn)' },
      { key: 'Disk', label: 'Disk Perlu Scale', c: 'c-down', color: 'var(--down)' },
      { key: 'WAN', label: 'WAN Perlu Scale', c: 'c-down', color: 'var(--down)' },
    ];
    var trendCats = trendData.map(function (r) { return r.m; });
    var trendSeries = SERIES_KEYS.map(function (s) {
      return { name: s[1], color: s[2], data: trendData.map(function (r) { return num(r[s[0]]); }) };
    });
    var topCats = consumers.map(function (c) { return c.name; });
    var specs = [];
    specs.push({ key: 'cap-proj', type: st.projType === 'area' || st.projType === 'stacked' ? 'area' : st.projType === 'bar' ? 'bar' : 'line', stacked: st.projType === 'stacked', categories: trendCats, series: trendSeries, height: 200, legend: false });
    if (consumers.length) {
      if (st.topType === 'pie') {
        specs.push({ key: 'cap-top', type: 'donut', categories: topCats, series: [consumers.map(function (c) { return num(c[st.pieMetric]); })], colors: consumers.map(function (c, i) { return PIE_COLORS[i % PIE_COLORS.length]; }), height: 200, legend: true });
      } else if (st.topType === 'line') {
        specs.push({ key: 'cap-top', type: 'line', categories: topCats, series: SERIES_KEYS.map(function (s) { return { name: s[1], color: s[2], data: consumers.map(function (c) { return num(c[s[0]]); }) }; }), height: 200, legend: false });
      } else {
        specs.push({ key: 'cap-top', type: 'bar', horizontal: st.topType === 'bar', categories: topCats, series: SERIES_KEYS.map(function (s) { return { name: s[1], color: s[2], data: consumers.map(function (c) { return num(c[s[0]]); }) }; }), height: 200, legend: false });
      }
    }

    el.innerHTML = String(h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
        <div>
          <h1 class="page-title">Capacity Planning</h1>
          <div class="page-sub">Pantau sisa kapasitas jaringan, IP, &amp; lisensi · ${highRisk} sumber daya hampir penuh</div>
        </div>
        ${highRisk > 0 ? h`<div style="display:flex;align-items:center;gap:8px;background:var(--down-dim);border:1px solid rgba(255,45,85,.2);border-radius:var(--radius);padding:8px 14px">${App.icon('AlertTriangle', 14, { style: 'color:var(--down)' })}<span style="font-size:12.5px;color:var(--down);font-weight:500">${highRisk} kapasitas kritis</span></div>` : ''}
      </div>

      <div style="display:flex;gap:10px;margin-bottom:14px;align-items:center;flex-wrap:wrap">
        <span style="font-size:11.5px;color:var(--text-300)">Lokasi</span>
        <select class="select w-full" aria-label="Filter lokasi" data-action="loc-filter" style="width:auto;min-width:240px">
          <option value="all">Semua lokasi (${RESOURCES.length})</option>
          ${scopeOpts.map(function (o) {
            return h`<option value="${o.id}" ${o.id === st.locF ? 'selected' : ''}>${'  '.repeat(o.depth)}${o.depth ? '└ ' : ''}${o.name} · ${LH.levelLabel(o.levelCode)} (${o.count})</option>`;
          })}
        </select>
        ${st.locF !== 'all' ? h`<button type="button" class="btn-sm-ghost" data-action="loc-reset" style="font-size:11px">Reset ✕</button><span style="font-size:10.5px;color:var(--text-300);font-family:var(--font-mono)">${scopeTrail}</span>` : ''}
        ${st.locF !== 'all' ? h`<span style="font-size:10.5px;color:var(--text-300)">Termasuk sub-lokasi · resource lintas lokasi tetap ditampilkan</span>` : ''}
        ${!scopeOpts.length && RESOURCES.length > 0 ? h`<span style="font-size:10.5px;color:var(--warn)">Belum ada resource yang terpetakan ke Hierarki Lokasi.</span>` : ''}
      </div>

      <div class="g4 mb-4">
        ${kpiDefs.map(function (k) {
          var n = needScale(k.key);
          var active = st.cardFilter === k.key;
          return h`<div class="kpi ${k.c}" data-action="card-filter" data-key="${k.key}" role="button" tabindex="0" aria-label="Filter resource: ${k.label}" style="cursor:pointer;box-shadow:${active ? 'inset 0 0 0 2px ' + k.color : 'none'}">
            <div class="kpi-label">${k.label}</div>
            <div class="kpi-value" style="color:${n > 0 ? k.color : 'var(--up)'}">${n}</div>
            <div class="kpi-sub">resource &gt; 80% utilisasi</div>
            ${App.icon('TrendingUp', 40, { class: 'kpi-icon' })}
          </div>`;
        })}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card p-[15px] gap-0">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px">
            <div class="sect-lbl">Proyeksi 60 Hari — CPU / RAM / Disk${st.locF !== 'all' ? tenantTag() : ''}</div>
            ${chartToggle('proj-type', st.projType, [
              { key: 'line', label: 'Garis' }, { key: 'area', label: 'Area' }, { key: 'bar', label: 'Batang' }, { key: 'stacked', label: 'Area Tumpuk' },
            ])}
          </div>
          <div data-chart="cap-proj"></div>
          ${legendRow()}
        </div>

        <div class="card p-[15px] gap-0">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px;flex-wrap:wrap">
            <div class="sect-lbl">Top Consumer — CPU/RAM/Disk${st.locF !== 'all' && consumers.length < topConsumers.length ? h`<span title="Perangkat di luar lingkup disembunyikan" style="margin-left:8px;font-size:9.5px;color:var(--text-300);font-family:var(--font-mono)">${consumers.length} dari ${topConsumers.length} perangkat</span>` : ''}</div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              ${st.topType === 'pie' ? chartToggle('pie-metric', st.pieMetric, [
                { key: 'cpu', label: 'CPU' }, { key: 'mem', label: 'RAM' }, { key: 'disk', label: 'Disk' },
              ]) : ''}
              ${chartToggle('top-type', st.topType, [
                { key: 'bar', label: 'Batang' }, { key: 'line', label: 'Garis' }, { key: 'pie', label: 'Donut' }, { key: 'radar', label: 'Radar' },
              ])}
            </div>
          </div>
          ${!consumers.length ? h`<div style="height:200px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11.5px;color:var(--text-300);padding:0 24px;line-height:1.6">Tidak ada perangkat ber-CPU/RAM/Disk di ${scopeTrail || 'lingkup ini'}. Resource jaringan dan lisensi di lokasi ini tetap tampil di tabel bawah.</div>` : h`<div data-chart="cap-top"></div>`}
          ${st.topType === 'pie' ? h`<div style="text-align:center;margin-top:6px;font-size:11px;color:var(--text-300)">Porsi <b style="color:var(--text-200)">${METRIC_LABEL[st.pieMetric]}</b> antar consumer</div>` : st.topType === 'radar' ? '' : legendRow()}
        </div>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between">
          <span class="sect-lbl">Aset Penuh dalam 60 Hari</span>
          <span style="font-size:11px;color:${fillSoon.length ? 'var(--down)' : 'var(--text-300)'}">${fillSoon.length} resource</span>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Resource</th><th>Lokasi</th><th>Utilisasi</th><th>Time-to-Fill</th><th>Risiko</th></tr></thead>
          <tbody>
            ${fillSoon.length === 0 ? h`<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">${st.locF === 'all' ? 'Tidak ada resource yang akan penuh dalam 60 hari.' : 'Tidak ada resource di ' + scopeTrail + ' yang akan penuh dalam 60 hari.'}</td></tr>` : fillSoon.map(function (r) {
              return h`<tr><td><span style="font-weight:500;color:var(--text-100)">${r.resource}</span></td><td>${locCell(CS.scopeLabel(r, assetByCode))}</td><td style="min-width:160px">${capBar(utilPct(r))}</td><td style="font-family:var(--font-mono);font-size:11px;color:${r.days <= 30 ? 'var(--down)' : 'var(--warn)'}">${r.fill}</td><td>${riskBadge(r.risk)}</td></tr>`;
            })}
          </tbody>
        </table></div></div>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between">
          <span class="sect-lbl">Kapasitas Semua Resource</span>
          ${st.cardFilter ? h`<button type="button" class="btn-sm-ghost" data-action="card-reset" style="font-size:11px">Filter: ${st.cardFilter} &gt; 80% · Reset ✕</button>` : ''}
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Resource</th><th>Lokasi</th><th>Penggunaan</th><th style="min-width:180px">Utilisasi</th><th>Tren</th><th>Time-to-Fill</th><th>Risiko</th></tr></thead>
          <tbody>
            ${shownResources.length === 0 ? h`<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">${st.cardFilter ? 'Tidak ada resource ' + st.cardFilter + ' di atas 80%' + (st.locF === 'all' ? '' : ' di ' + scopeTrail) + '.' : st.locF === 'all' ? 'Belum ada data resource.' : 'Tidak ada resource di ' + scopeTrail + '.'}</td></tr>` : ''}
            ${shownResources.map(function (r) {
              var pct = r.total ? Math.round(r.used / r.total * 100) : 0;
              var trendColor = r.risk === 'high' ? 'var(--down)' : r.risk === 'medium' ? 'var(--warn)' : 'var(--up)';
              return h`<tr><td><span style="font-weight:500;color:var(--text-100)">${r.resource}</span></td><td>${locCell(CS.scopeLabel(r, assetByCode))}</td><td style="font-family:var(--font-mono);font-size:12px">${r.used}/${r.total} ${r.unit}</td><td>${capBar(pct)}</td><td style="font-family:var(--font-mono);font-size:11px;color:${trendColor}">${r.trend}</td><td style="font-family:var(--font-mono);font-size:11px;color:${r.risk === 'high' ? 'var(--down)' : 'var(--text-200)'}">${r.fill}</td><td>${riskBadge(r.risk)}</td></tr>`;
            })}
          </tbody>
        </table></div></div>
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-top:16px">
        <div style="padding:12px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <div>
            <div class="sect-lbl">WAN — Bandwidth per Aset</div>
            <div style="font-size:10.5px;color:var(--text-300);margin-top:2px">Utilisasi = arah tersibuk (in atau out) ÷ kapasitas link · rata-rata 5 menit · peak = tertinggi 7 hari</div>
          </div>
          <span style="font-size:11px;color:var(--text-300)">${byAsset.length} aset · ${wanScopes.length} link</span>
        </div>
        <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
          <thead><tr><th>Aset</th><th>Interface · Link</th><th>Provider</th><th>Kapasitas</th><th>Inbound</th><th>Outbound</th><th>Peak 7 hari</th><th style="min-width:150px">Utilisasi</th><th>Tren</th></tr></thead>
          <tbody>
            ${byAsset.length === 0 ? h`<tr><td colspan="9" style="text-align:center;padding:22px;color:var(--text-300);font-size:12px">${st.locF === 'all' ? 'Belum ada data WAN.' : 'Tidak ada link WAN di ' + st.locF + '.'}</td></tr>` : ''}
            ${byAsset.map(function (a) {
              return a.list.map(function (w, i) {
                var peakColor = w.capacity && Number(w.peak_mbps) / Number(w.capacity) > 0.9 ? 'var(--down)' : 'var(--text-200)';
                return h`<tr>
                  ${i === 0 ? h`<td rowspan="${a.list.length}" style="vertical-align:top"><div style="font-weight:600;color:var(--text-100)">${a.device}</div><div class="mono" style="font-size:10.5px;color:var(--text-300)">${a.code} · ${a.site}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:3px">Total ${mbps(a.cap)}</div></td>` : ''}
                  <td><span class="mono" style="font-size:11px;color:var(--cyan)">${w.iface}</span><div style="font-size:11.5px;color:var(--text-200)">${w.link}</div></td>
                  <td style="font-size:12px;color:var(--text-300)">${w.provider}</td>
                  <td class="mono" style="font-size:12px">${mbps(Number(w.capacity))}</td>
                  <td class="mono" style="font-size:12px">${mbps(Number(w.in_mbps))}</td>
                  <td class="mono" style="font-size:12px">${mbps(Number(w.out_mbps))}</td>
                  <td class="mono" style="font-size:12px;color:${peakColor}">${mbps(Number(w.peak_mbps))}</td>
                  <td>${capBar(wanUtil(w))}</td>
                  <td class="mono" style="font-size:11px;color:${String(w.trend).startsWith('+') ? 'var(--warn)' : 'var(--up)'}">${w.trend}</td>
                </tr>`;
              });
            })}
          </tbody>
        </table></div></div>
      </div>
    </div>`);
    specs.forEach(function (sp) {
      var host = el.querySelector('[data-chart="' + sp.key + '"]');
      if (!host) return;
      var opts = { type: sp.type, categories: sp.categories, height: sp.height, legend: sp.legend, stacked: !!sp.stacked, horizontal: !!sp.horizontal, yFormatter: function (v) { return v + '%'; } };
      if (sp.colors) opts.colors = sp.colors;
      if (sp.type === 'donut') {
        opts.series = sp.series[0];
      } else {
        opts.series = sp.series.map(function (s) { return { name: s.name, color: s.color, data: s.data }; });
      }
      var p = App.ui.chart(host, opts);
      st.chartPromises.push(p);
      if (p && p.then) p.then(function (d) { st.charts.add(d); }).catch(function () {});
    });
  }

  function load() {
    if (!ctx.tenantId) return;
    Promise.all([
      API.CapacityRes.list(ctx.tenantId),
      API.getSeries(ctx.tenantId, 'cap.consumers'),
      API.getSeries(ctx.tenantId, 'cap.series'),
      API.getSeries(ctx.tenantId, 'cap.wan'),
      API.Assets.list(ctx.tenantId),
      API.Sites.list(ctx.tenantId),
    ]).then(function (r) {
      if (st.disposed) return;
      st.wanRows = r[3] || [];
      st.assets = r[4] || [];
      st.sites = r[5] || [];
      st.nodes = LH.loadNodes(ctx.tenantId);
      st.RESOURCES = (r[0] || []).map(capFromDB);
      st.topConsumers = r[1] || [];
      st.trendData = r[2] || [];
      render();
    }).catch(function () {});
  }
  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    var kpi = e.target.closest ? e.target.closest('[data-action="card-filter"]') : null;
    if (kpi && (!t || t === kpi || t.contains(kpi) || kpi.contains(t))) {
      var key = kpi.getAttribute('data-key');
      st.cardFilter = st.cardFilter === key ? null : key;
      render();
      return;
    }
    if (!t) return;
    var a = t.getAttribute('data-action');
    if (a === 'loc-reset') { st.locF = 'all'; render(); }
    else if (a === 'card-reset') { st.cardFilter = null; render(); }
    else if (a === 'proj-type') { st.projType = t.getAttribute('data-key'); render(); }
    else if (a === 'top-type') { st.topType = t.getAttribute('data-key'); render(); }
    else if (a === 'pie-metric') { st.pieMetric = t.getAttribute('data-key'); render(); }
  }
  function onKeydown(e) {
    if (st.disposed) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var kpi = e.target.closest ? e.target.closest('[data-action="card-filter"]') : null;
    if (kpi) { e.preventDefault(); var key = kpi.getAttribute('data-key'); st.cardFilter = st.cardFilter === key ? null : key; render(); }
  }
  function onChange(e) {
    if (st.disposed) return;
    var sel = e.target.closest ? e.target.closest('[data-action="loc-filter"]') : null;
    if (sel) { st.locF = sel.value; render(); }
  }
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeydown);
  el.addEventListener('change', onChange);
  render();
  load();
  return function () {
    st.disposed = true;
    destroyCharts();
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKeydown);
    el.removeEventListener('change', onChange);
  };
});
