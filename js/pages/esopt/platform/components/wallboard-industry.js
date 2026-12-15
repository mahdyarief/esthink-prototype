// Wallboard industry shared — port of HEAD:src/screens/NOCWallboard.jsx LegacyWallboard
// (modules mfg / healthcare / building). Libs: lib/api.js, lib/telegraf.js, lib/coldchain.js,
// lib/machines.js, lib/hcAssets.js, lib/hcOps.js, lib/bldSystems.js, lib/bldMonitor.js,
// lib/locationHierarchy.js, lib/mfgOee.js.
// Exposes window.WallboardIndustry.mount(el, ctx).
(function () {
  'use strict';
  var h = App.h;
  var icon = App.icon;
  function escAttr(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); }

  var statusColor = { ok: '#14B8A6', warn: '#F59E0B', down: '#DC2626' };
  var DRAFT_CFG = {
    mfg: { labels: ['RUNNING', 'MINOR', 'BREAKDOWN'], downL: 'BREAKDOWN', warnL: 'MINOR STOP', gaugeL: 'OEE' },
    healthcare: { labels: ['READY', 'PERHATIAN', 'NOT READY'], downL: 'NOT READY', warnL: 'PERLU PERHATIAN', gaugeL: 'READINESS' },
    building: { labels: ['NORMAL', 'DEVIASI', 'FAULT'], downL: 'FAULT', warnL: 'DEVIASI', gaugeL: 'HEALTH' },
  };
  function durationToMinutes(txt) {
    var t = String(txt || '');
    var j = t.match(/(\d+)\s*j/);
    var m = t.match(/(\d+)\s*m(?!s)/);
    var d = t.match(/(\d+)\s*h(?:ari)?\b/);
    var sec = t.match(/(\d+)\s*s\b/);
    if (!j && !m && !d && !sec) return null;
    return (d ? Number(d[1]) * 1440 : 0) + (j ? Number(j[1]) * 60 : 0) + (m ? Number(m[1]) : 0) + (sec ? Number(sec[1]) / 60 : 0);
  }
  function humanAge(min) {
    if (min == null) return '—';
    if (min < 60) return Math.round(min) + 'm';
    var hh = Math.floor(min / 60), r = Math.round(min % 60);
    return hh >= 24 ? Math.floor(hh / 24) + 'h ' + (hh % 24) + 'j' : hh + 'j ' + String(r).padStart(2, '0') + 'm';
  }
  function lastSeenToMinutes(txt) {
    var t = String(txt || '');
    var mn = t.match(/(\d+)\s*mnt/);
    var jm = t.match(/(\d+)\s*j(?:am)?\b/);
    var sc = t.match(/(\d+)\s*s\b/);
    if (jm) return Number(jm[1]) * 60 + (mn ? Number(mn[1]) : 0);
    if (mn) return Number(mn[1]);
    if (sc) return Number(sc[1]) / 60;
    return null;
  }
  function buildSiteGrid(items, bucketFn) {
    var bySite = new Map();
    items.forEach(function (it) {
      var site = it.site || 'Tanpa Site';
      if (!bySite.has(site)) bySite.set(site, { name: site, up: 0, warn: 0, down: 0 });
      bySite.get(site)[bucketFn(it)]++;
    });
    return Array.from(bySite.values()).map(function (s) {
      return { name: s.name, up: s.up, warn: s.warn, down: s.down, status: s.down > 0 ? 'down' : s.warn > 0 ? 'warn' : 'ok' };
    }).sort(function (a, b) { return (b.up + b.warn + b.down) - (a.up + a.warn + a.down); });
  }
  var bldBucket = function (s) { return s === 'ok' ? 'up' : s === 'crit' ? 'down' : 'warn'; };

  function mount(el, ctx) {
    var tenantId = ctx.tenantId || null;
    var module = (ctx.route && ctx.route.module) || 'mfg';
    var moduleName = (ctx.route && ctx.route.moduleName) || '';
    var API = null, TEL = null, CC = null, MACH = null, HCA = null, HCO = null, BLD = null, BMON = null, LOC = null, OEE = null;
    var st = { disposed: false, ts: new Date(), clockTimer: null, assets: [], vehicles: [], deviceAlerts: [], agents: [], compartments: [], excursions: [], draftItems: [], mfgOee: null };

    function loadLibs() {
      return App.lib('lib/api.js').then(function (m) { API = m; return App.lib('lib/telegraf.js'); })
        .then(function (m) { TEL = m; return App.lib('lib/coldchain.js'); })
        .then(function (m) { CC = m; return App.lib('lib/machines.js'); })
        .then(function (m) { MACH = m; return App.lib('lib/hcAssets.js'); })
        .then(function (m) { HCA = m; return App.lib('lib/hcOps.js'); })
        .then(function (m) { HCO = m; return App.lib('lib/bldSystems.js'); })
        .then(function (m) { BLD = m; return App.lib('lib/bldMonitor.js'); })
        .then(function (m) { BMON = m; return App.lib('lib/locationHierarchy.js'); })
        .then(function (m) { LOC = m; return App.lib('lib/mfgOee.js'); })
        .then(function (m) { OEE = m; });
    }
    function industryEntities() {
      if (module === 'mfg') return MACH.loadMachines(tenantId).map(function (mch) { return { code: mch.code, site: mch.site || mch.name, st: MACH.machineStateBucket(mch.state) }; });
      if (module === 'healthcare') return HCO.loadReadiness(tenantId).map(function (a) { return { code: a.code, site: a.ward || '—', st: HCA.readinessBucket(a.calc.state) }; });
      if (module === 'building') return BLD.loadBldSystems(tenantId).map(function (s) { return { code: s.code, site: s.loc || '—', st: bldBucket(s.st) }; });
      return [];
    }

    function render() {
      if (st.disposed || !API) return;
      var draftCfg = DRAFT_CFG[module] || null;
      var isDraft = !!draftCfg;
      var bldStats = module === 'building' ? BMON.wallboardStats(tenantId) : null;
      var draftGrid = draftCfg ? buildSiteGrid(st.draftItems, function (e) { return e.st; }) : [];
      var draftDown = st.draftItems.filter(function (e) { return e.st === 'down'; });
      var draftWarn = st.draftItems.filter(function (e) { return e.st === 'warn'; });
      var draftUp = st.draftItems.filter(function (e) { return e.st === 'up'; });
      var draftGauge = draftCfg
        ? (module === 'mfg' && st.mfgOee != null ? st.mfgOee
          : (bldStats && bldStats.health != null ? bldStats.health
            : (draftCfg.gauge != null ? draftCfg.gauge
              : (st.draftItems.length ? Math.round(draftUp.length / st.draftItems.length * 100) : 100))))
        : 100;
      var incident = isDraft ? draftDown.length > 0 : false;
      var incidentText = isDraft ? draftDown.length + ' ' + draftCfg.downL : '';
      var metrics = [
        { label: draftCfg.labels[0], val: String(draftUp.length), color: 'var(--up)' },
        { label: draftCfg.labels[1], val: String(draftWarn.length), color: 'var(--warn)' },
        { label: draftCfg.labels[2], val: String(draftDown.length), color: draftDown.length > 0 ? 'var(--down)' : 'var(--up)' },
      ];
      var tickerItems = []
        .concat(draftDown.map(function (e) { return { sev: 'down', msg: [e.code, draftCfg.downL, e.site].join(' — ') }; }))
        .concat(draftWarn.map(function (e) { return { sev: 'warn', msg: [e.code, draftCfg.warnL, e.site].join(' — ') }; }));
      var TICKER = tickerItems.length ? tickerItems : [{ sev: 'ok', msg: 'Tidak ada alert aktif' }];
      var sevRank = { critical: 0, warning: 1, info: 2 };
      var firingAlerts = st.deviceAlerts.filter(function (a) { return a.status === 'firing'; }).sort(function (a, b) { return (sevRank[a.severity] == null ? 9 : sevRank[a.severity]) - (sevRank[b.severity] == null ? 9 : sevRank[b.severity]); });
      var unacked = firingAlerts.filter(function (a) { return !a.acked_by; });
      var agedAlerts = unacked.map(function (a) { return Object.assign({}, a, { ageMin: durationToMinutes(a.duration) }); }).filter(function (a) { return a.ageMin != null; }).sort(function (x, y) { return y.ageMin - x.ageMin; });
      var oldestAlert = agedAlerts[0] || null;
      var oldestTone = !oldestAlert ? 'var(--up)' : oldestAlert.ageMin >= 120 ? 'var(--down)' : oldestAlert.ageMin >= 60 ? 'var(--warn)' : 'var(--up)';
      var agentsDown = st.agents.filter(function (a) { return a.status !== 'online'; });
      var agentsStale = st.agents.filter(function (a) { var m2 = lastSeenToMinutes(a.last_seen); return a.status === 'online' && m2 != null && m2 > 5; });
      var sensorsStale = st.compartments.filter(function (c) { return c.active && (c.last_seen == null ? 0 : c.last_seen) > CC.STALE_MIN; });
      var sourceIssues = agentsDown.length + agentsStale.length + sensorsStale.length;
      var sourceTotal = st.agents.length + st.compartments.filter(function (c) { return c.active; }).length;
      var sourceTone = sourceIssues === 0 ? 'var(--up)' : agentsDown.length > 0 ? 'var(--down)' : 'var(--warn)';
      var sourceNote = sourceIssues === 0 ? 'semua mengirim' : [agentsDown.length && agentsDown.length + ' agen mati', agentsStale.length && agentsStale.length + ' agen telat', sensorsStale.length && sensorsStale.length + ' sensor diam'].filter(Boolean).join(' · ');
      var title = 'NOC Wallboard' + (moduleName ? ' — ' + moduleName : '');
      var gridLabels = draftCfg.labels;
      var severityTiles = [
        { label: draftCfg.labels[2], val: draftDown.length, color: 'var(--down)' },
        { label: draftCfg.labels[1], val: draftWarn.length, color: 'var(--warn)' },
        { label: draftCfg.labels[0], val: draftUp.length, color: 'var(--up)' },
      ].concat(bldStats ? [
        { label: 'RUANG TERPAKAI', val: bldStats.occPct == null ? 'N/A' : bldStats.occPct + '%', color: 'var(--text-100)' },
        { label: 'ALERT LIFE-SAFETY', val: bldStats.lifeSafety, color: bldStats.lifeSafety ? 'var(--down)' : 'var(--up)' },
        { label: 'SERTIFIKAT EXPIRED', val: bldStats.certBad, color: bldStats.certBad ? 'var(--down)' : 'var(--up)' },
        { label: 'EXPIRING SOON', val: bldStats.certSoon, color: bldStats.certSoon ? 'var(--warn)' : 'var(--up)' },
      ] : []).concat([
        { label: draftCfg.gaugeL, val: bldStats ? String(draftGauge) : draftGauge + '%', color: 'var(--up)', gauge: draftGauge },
      ]);
      var commonTiles = [
        { label: 'ALERT TERTUA', val: oldestAlert ? humanAge(oldestAlert.ageMin) : '—', color: oldestTone, note: oldestAlert ? (oldestAlert.device || oldestAlert.code) + ' belum ditangani' : 'semua sudah ditangani' },
        { label: 'SUMBER DATA', val: sourceTotal ? (sourceTotal - sourceIssues) + '/' + sourceTotal : '—', color: sourceTone, note: sourceNote },
      ];
      var allTiles = severityTiles.concat(commonTiles);
      var ts = st.ts;
      var attention = draftDown.map(function (e) { return { code: e.code, site: e.site, sev: 'down', L: draftCfg.downL }; })
        .concat(draftWarn.map(function (e) { return { code: e.code, site: e.site, sev: 'warn', L: draftCfg.warnL }; }));
      var mapCities = [
        { name: 'Jakarta', x: 342, y: 235, status: 'warn' },
        { name: 'Surabaya', x: 490, y: 230, status: 'warn' },
        { name: 'Bandung', x: 378, y: 255, status: 'ok' },
        { name: 'Makassar', x: 636, y: 245, status: 'warn' },
        { name: 'Medan', x: 132, y: 88, status: 'warn' },
        { name: 'Pontianak', x: 428, y: 160, status: 'ok' },
      ];
      var mapSvg = '<svg style="position:absolute;inset:0;width:100%;height:100%" viewBox="0 0 800 340" preserveAspectRatio="xMidYMid meet">'
        + '<rect width="800" height="340" fill="#EAF1F8"/>'
        + Array.from({ length: 9 }, function (_, i) { return '<line x1="0" y1="' + i * 40 + '" x2="800" y2="' + i * 40 + '" stroke="rgba(100,116,139,0.08)"/>'; }).join('')
        + Array.from({ length: 21 }, function (_, i) { return '<line x1="' + i * 40 + '" y1="0" x2="' + i * 40 + '" y2="340" stroke="rgba(100,116,139,0.08)"/>'; }).join('')
        + '<path d="M 75,65 L 190,55 L 225,90 L 250,130 L 230,162 L 190,175 L 150,165 L 115,138 L 82,108 Z" fill="#D2DCEA" stroke="rgba(100,116,139,0.30)" stroke-width="1"/>'
        + '<path d="M 290,215 L 400,210 L 500,220 L 545,235 L 550,255 L 530,268 L 450,272 L 360,262 L 288,248 Z" fill="#D2DCEA" stroke="rgba(100,116,139,0.30)" stroke-width="1"/>'
        + '<path d="M 365,100 L 510,90 L 548,112 L 565,148 L 556,198 L 515,215 L 448,220 L 390,206 L 362,166 Z" fill="#D2DCEA" stroke="rgba(100,116,139,0.30)" stroke-width="1"/>'
        + '<path d="M 598,138 L 640,128 L 672,142 L 688,168 L 678,198 L 658,218 L 642,208 L 618,182 L 600,158 Z" fill="#D2DCEA" stroke="rgba(100,116,139,0.30)" stroke-width="1"/>'
        + '<path d="M 700,148 L 800,140 L 800,215 L 790,235 L 750,228 L 724,198 L 716,170 Z" fill="#D2DCEA" stroke="rgba(100,116,139,0.30)" stroke-width="1"/>'
        + mapCities.map(function (c) {
          return '<g><circle cx="' + c.x + '" cy="' + c.y + '" r="12" fill="' + statusColor[c.status] + '22" stroke="' + statusColor[c.status] + '" stroke-width="1.5"/>'
            + '<circle cx="' + c.x + '" cy="' + c.y + '" r="4.5" fill="' + statusColor[c.status] + '"' + (c.status !== 'ok' ? ' style="filter:drop-shadow(0 0 6px ' + statusColor[c.status] + ')"' : '') + '/>'
            + '<text x="' + c.x + '" y="' + (c.y + 22) + '" text-anchor="middle" style="font-size:9px;fill:#475569;font-family:\'IBM Plex Mono\'">' + escAttr(c.name) + '</text></g>';
        }).join('')
        + '</svg>';

      el.innerHTML = String(h`<div class="noc-layout">
        <div style="display:flex;align-items:center;padding:0 28px;height:60px;border-bottom:1px solid var(--border-base);background:var(--bg-surface);flex-shrink:0;gap:24px">
          <div style="display:flex;align-items:center;gap:10px">
            <div style="width:26px;height:26px;background:var(--cyan);border-radius:5px;display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-size:11px;font-weight:700;color:#fff">E</div>
            <h1 style="font-family:var(--font-display);font-size:14px;font-weight:700;color:var(--text-100)">${title}</h1>
          </div>
          <div style="display:flex;align-items:center;gap:10px;padding:5px 14px;border-radius:20px;background:${incident ? 'var(--down-dim)' : 'var(--up-dim)'};border:1px solid ${incident ? 'rgba(220,38,38,.3)' : 'rgba(20,184,166,.3)'};animation:${incident ? 'blink 2s infinite' : 'none'}">
            ${icon(incident ? 'AlertTriangle' : 'CheckCircle', 13, { style: 'color:' + (incident ? 'var(--down)' : 'var(--up)') })}
            <span style="font-family:var(--font-mono);font-size:11px;font-weight:600;color:${incident ? 'var(--down)' : 'var(--up)'};letter-spacing:.08em">${incident ? 'INSIDEN AKTIF · ' + incidentText : 'NORMAL'}</span>
          </div>
          <div style="display:flex;gap:24px;margin-left:auto">
            ${metrics.map(function (m) {
              return h`<div style="text-align:center">
                <div style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.1em;margin-bottom:2px">${m.label}</div>
                <div style="font-family:var(--font-display);font-size:17px;font-weight:700;color:${m.color}">${m.val}</div>
              </div>`;
            })}
          </div>
          <div style="text-align:right;min-width:90px">
            <div style="font-family:var(--font-mono);font-size:20px;font-weight:600;color:var(--text-100);line-height:1">${ts.toLocaleTimeString('id-ID')}</div>
            <div style="font-family:var(--font-mono);font-size:9px;color:var(--text-300);margin-top:2px">WIB · ${ts.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
          </div>
          <button type="button" data-action="wallboard-industry-exit" style="background:var(--bg-overlay);border:1px solid var(--border-base);border-radius:5px;padding:5px 10px;color:var(--text-300);cursor:pointer;font-size:12px;display:flex;align-items:center;gap:5px;transition:all var(--t-fast)">${icon('X', 12)} Exit</button>
        </div>

        <div style="height:32px;background:var(--down-dim);border-bottom:1px solid rgba(220,38,38,0.18);display:flex;align-items:center;overflow:hidden;flex-shrink:0">
          <div style="padding:0 16px;font-family:var(--font-mono);font-size:9.5px;color:var(--down);text-transform:uppercase;letter-spacing:.1em;display:flex;align-items:center;gap:6px;white-space:nowrap;border-right:1px solid rgba(220,38,38,0.2);height:100%;animation:blink 1.5s infinite">
            <span class="dot down" style="width:6px;height:6px"></span>LIVE ALERTS
          </div>
          <div style="overflow:hidden;flex:1">
            <div style="display:flex;gap:48px;animation:ticker 22s linear infinite;white-space:nowrap">
              ${TICKER.concat(TICKER).map(function (t) {
                return h`<span style="display:inline-flex;align-items:center;gap:7px;font-family:var(--font-mono);font-size:11px;color:${t.sev === 'ok' ? 'var(--text-300)' : 'var(--text-200)'}"><span class="dot ${escAttr(t.sev)}" style="width:5px;height:5px;flex-shrink:0"></span>${t.msg}<span style="color:var(--border-bright)">·</span></span>`;
              })}
            </div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(${allTiles.length},1fr);gap:12px;padding:12px 20px;background:var(--bg-surface);border-bottom:1px solid var(--border-base);flex-shrink:0">
          ${allTiles.map(function (t) {
            return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-base);border-left:3px solid ${t.color};border-radius:8px;padding:10px 16px;display:flex;flex-direction:column;gap:4px;min-width:0">
              <div style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300);letter-spacing:.1em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t.label}</div>
              <div style="font-family:var(--font-display);font-size:28px;font-weight:800;color:${t.color};line-height:1">${t.val}</div>
              ${t.note ? h`<div style="font-size:9.5px;color:var(--text-300);line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escAttr(t.note)}">${t.note}</div>` : ''}
              ${t.gauge != null ? h`<div style="height:4px;background:var(--bg-elevated);border-radius:2px;overflow:hidden;margin-top:2px"><div style="width:${t.gauge}%;height:100%;background:${t.color};border-radius:2px"></div></div>` : ''}
            </div>`;
          })}
        </div>

        <div style="flex:1;display:grid;grid-template-columns:1fr 320px;gap:0;overflow:hidden;min-height:0">
          <div style="padding:20px;display:flex;flex-direction:column;gap:16px;overflow:hidden">
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">
              ${draftGrid.map(function (s) {
                return h`<div style="background:var(--bg-surface);border:1px solid ${statusColor[s.status]}55;border-radius:8px;padding:14px 16px;position:relative;overflow:hidden;box-shadow:var(--shadow-md)">
                  <div style="position:absolute;top:0;left:0;right:0;height:2px;background:${statusColor[s.status]}"></div>
                  <div style="font-family:var(--font-display);font-size:14px;font-weight:700;margin-bottom:10px;color:var(--text-100)">${s.name}</div>
                  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
                    ${[{ v: s.up, c: 'var(--up)', l: gridLabels[0] }, { v: s.warn, c: 'var(--warn)', l: gridLabels[1] }, { v: s.down, c: 'var(--down)', l: gridLabels[2] }].map(function (m) {
                      return h`<div style="text-align:center;padding:6px 4px;background:var(--bg-overlay);border-radius:5px"><div style="font-family:var(--font-display);font-size:20px;font-weight:800;color:${m.c}">${m.v}</div><div style="font-family:var(--font-mono);font-size:8.5px;color:var(--text-300);letter-spacing:.08em">${m.l}</div></div>`;
                    })}
                  </div>
                </div>`;
              })}
            </div>
            <div style="flex:1;background:#EAF1F8;border-radius:8px;border:1px solid var(--border-base);position:relative;overflow:hidden;min-height:200px">${App.raw(mapSvg)}</div>
          </div>

          <div style="border-left:1px solid var(--border-base);padding:20px;display:flex;flex-direction:column;gap:16px;overflow:auto">
            <div>
              <div style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.12em;margin-bottom:12px">Perlu Perhatian</div>
              ${attention.length === 0 ? h`<div style="font-size:11px;color:var(--text-300);padding:10px 0">Semua sistem normal</div>` : ''}
              ${attention.map(function (e) {
                return h`<div style="padding:9px 12px;margin-bottom:8px;background:${e.sev === 'down' ? 'var(--down-dim)' : 'var(--warn-dim)'};border:1px solid ${e.sev === 'down' ? 'rgba(220,38,38,0.2)' : 'rgba(245,158,11,0.25)'};border-radius:6px">
                  <div style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:${e.sev === 'down' ? 'var(--down)' : 'var(--warn)'};margin-bottom:3px">${e.code} · ${e.L}</div>
                  <div style="font-size:11px;color:var(--text-300)">${e.site}</div>
                </div>`;
              })}
            </div>
            <div style="height:1px;background:var(--border-dim)"></div>
            <div>
              <div style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-300);text-transform:uppercase;letter-spacing:.12em;margin-bottom:12px">Ringkasan</div>
              ${[
                { label: draftCfg.labels[0], val: String(draftUp.length), color: 'var(--up)' },
                { label: draftCfg.labels[1], val: String(draftWarn.length), color: 'var(--warn)' },
                { label: draftCfg.labels[2], val: String(draftDown.length), color: 'var(--down)' },
                { label: draftCfg.gaugeL, val: draftGauge + '%', color: 'var(--cyan)' },
              ].map(function (m) {
                return h`<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-dim)"><span style="font-size:12px;color:var(--text-300)">${m.label}</span><span style="font-family:var(--font-mono);font-size:13px;font-weight:700;color:${m.color}">${m.val}</span></div>`;
              })}
              <div style="font-size:10px;color:var(--text-300);font-style:italic;margin-top:10px;line-height:1.4">Wallboard mengecualikan data financial.</div>
            </div>
          </div>
        </div>
      </div>`);
    }

    function onClick(e) {
      if (st.disposed) return;
      var t = e.target.closest ? e.target.closest('[data-action="wallboard-industry-exit"]') : null;
      if (t && ctx.navigate) ctx.navigate('dashboard');
    }
    function cleanup() {
      st.disposed = true;
      if (st.clockTimer) clearInterval(st.clockTimer);
      el.removeEventListener('click', onClick);
    }

    return loadLibs().then(function () {
      if (tenantId) {
        st.agents = TEL.loadAgents(tenantId);
        st.compartments = CC.loadCompartments(tenantId);
        st.excursions = CC.loadExcursions(tenantId);
        st.draftItems = industryEntities();
        if (module === 'mfg') st.mfgOee = OEE.plantOee(LOC.loadDomainNodes(tenantId, 'MFG'));
        Promise.all([
          API.Assets.list(tenantId).catch(function () { return []; }),
          API.Vehicles.list(tenantId).catch(function () { return []; }),
          API.DeviceAlerts.list(tenantId).catch(function () { return []; }),
        ]).then(function (r) {
          if (st.disposed) return;
          st.assets = r[0] || []; st.vehicles = r[1] || []; st.deviceAlerts = r[2] || [];
          render();
        });
      }
      el.style.minHeight = '100vh';
      el.addEventListener('click', onClick);
      render();
      st.clockTimer = setInterval(function () {
        if (st.disposed) return;
        st.ts = new Date();
        render();
      }, 1000);
      return cleanup;
    }).catch(function (err) {
      el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${err && err.message ? err.message : err}</div>`);
      return function () {};
    });
  }

  window.WallboardIndustry = { mount: mount };
})();
