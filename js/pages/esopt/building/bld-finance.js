// Building · Finansial — port of HEAD:src/screens/BldFinance.jsx.
// Libs: lib/bldOps.js (computeBldFinance, replacementPriority, recommendations,
// capacityRows, Costs, COST_CATS, COST_SOURCES, nextCode, Spaces,
// baselineVersions, HEALTH_WEIGHTS, PRIORITY_WEIGHTS, PRIORITY_WEIGHTS_VERSION,
// HEALTH_BAND_MIN, BAND_C, BAND_BADGE, QUALITY_C), lib/api.js (getFinanceSettings).
// Helpers: building-ui.js (rp, sourceNote, field). Stacked bar via App.ui.chart.
App.page('bld-finance', async function (el, ctx) {
  var h = App.h, icon = App.icon;
  var OPS, API;
  try {
    OPS = await App.lib('lib/bldOps.js');
    API = await App.lib('lib/api.js');
    await App.load(['js/pages/esopt/building/shared/building-ui.js']);
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var BldUi = window.BldUi;
  var rp = BldUi.rp;
  var tenantId = ctx.tenantId || null;
  var TABS = [['fin', 'Dashboard Finansial', 'Wallet'], ['health', 'Health & Replacement Priority', 'HeartPulse'], ['cap', 'Capacity Planning', 'TrendingUp']];
  var ACTION_C = { 'Ganti': 'badge-critical', 'Perbaiki': 'badge-warn', 'Inspeksi': 'badge-warn', 'Retrofit hemat energi': 'badge-info', 'Optimalkan ruang': 'badge-info', 'Expand kapasitas': 'badge-warn', 'Pertahankan': 'badge-up' };
  var PRIORITY_LABEL = { health: 'Health', failure: 'Failure', cost: 'Cost', downtime: 'Downtime', criticality: 'Critic.', compliance: 'Compl.' };
  var CHART_COLORS = ['#64748b', '#f59e0b', '#1e3aba', '#0ea5e9', '#10b981', '#8b5cf6', '#ef4444'];
  function jt(n) { return n == null ? 'N/A' : n >= 1e6 ? 'Rp ' + (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt' : rp(n); }
  function tgl(iso) { return new Date(iso + 'T00:00:00+07:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function thRight() { return 'style="text-align:right"'; }

  var st = { fin: null, tab: 'fin', costs: [], form: null, sel: null, chartDestroy: null, chartSeq: 0, buildings: [] };
  if (ctx.params && ctx.params._tab && TABS.some(function (x) { return x[0] === ctx.params._tab; })) st.tab = ctx.params._tab;
  var disposed = false;
  var handles = [];

  function render() {
    if (disposed) return;
    st.chartSeq++;
    if (st.chartDestroy) { try { st.chartDestroy(); } catch (e) {} st.chartDestroy = null; }
    if (!st.fin) {
      el.innerHTML = String(h`<div><div class="page-hdr"><h1 class="page-title">Building · Finansial</h1><div class="page-sub">Biaya operasional gedung, health aset & prioritas penggantian, dan capacity planning — periode berjalan</div></div><div style="padding:28px;text-align:center;color:var(--text-300);font-size:12px">Memuat…</div></div>`);
      return;
    }
    var fin = st.fin;
    var f = OPS.computeBldFinance(tenantId, fin);
    var t = f.total;
    var bVers = OPS.baselineVersions(tenantId, f.intensity);
    var bVer = bVers[bVers.length - 1] || { v: 1, intensity: f.intensity, since: '1970-01-01' };
    var tab = st.tab;

    var head = h`<div>
      <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between"><div><h1 class="page-title">Building · Finansial</h1><div class="page-sub">Biaya operasional gedung, health aset & prioritas penggantian, dan capacity planning — periode berjalan</div></div><span style="font-size:11px;color:var(--text-300)">Tarif ${rp(f.tariff)}/kWh · baseline v${bVer.v} ${f.intensity} kWh/m²/thn · vacant ${rp(f.vacantRate)}/m²/bln</span></div>
      <div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap" role="tablist">${TABS.map(function (x) {
        var on = tab === x[0];
        return h`<button type="button" role="tab" aria-selected="${on ? 'true' : 'false'}" data-action="fin-tab" data-tab="${x[0]}" class="${on ? 'btn-sm-primary' : 'btn-sm-outline'}">${icon(x[2], 13)} ${x[1]}</button>`;
      })}</div>
    </div>`;

    var body = '';

    if (tab === 'fin') {
      var kpis = [
        { l: 'Energy Cost', v: jt(t.energyCost), c: 'var(--warn)', s: Math.round(t.kwh).toLocaleString('id-ID') + ' kWh × tarif', id: 'FIN-L1-BLD-01' },
        { l: 'Energy Waste vs Baseline', v: jt(t.waste), c: t.waste > 0 ? 'var(--down)' : 'var(--up)', s: 'baseline ' + jt(t.baseline) + ' · tidak pernah negatif', id: 'FIN-L2-BLD-02' },
        { l: 'Vacant Space Cost', v: jt(t.vacantCost), c: t.vacantCost ? 'var(--warn)' : 'var(--up)', s: t.vacantM2 + ' m² vacant × tarif/m²', id: 'FIN-L2-BLD-01' },
        { l: 'Compliance & Certification', v: jt(t.compliance), c: 'var(--cyan)', s: 'inspeksi, sertifikasi ulang, pengujian', id: 'FIN-L1-BLD-04' },
      ];
      body = h`<div>
        <div class="card p-[15px] gap-0 mb-4" style="display:flex;gap:24px;align-items:center;flex-wrap:wrap">
          <div style="flex:1 1 260px"><div style="font-size:10.5px;letter-spacing:.06em;color:var(--text-300);font-weight:600">BUILDING OPERATING COST (BULAN BERJALAN)</div><div style="font-size:28px;font-weight:700;color:var(--text-100);font-family:var(--font-mono)">${jt(t.opCost)}</div><div style="font-size:11px;color:var(--text-300)">Depresiasi + energi + compliance + maintenance + cleaning + keamanan + downtime · ${t.m2.toLocaleString('id-ID')} m² usable</div></div>
          <div style="min-width:150px"><div style="font-size:11px;color:var(--text-300)">Cost per m²</div><div style="font-size:18px;font-weight:700;font-family:var(--font-mono);color:var(--cyan)">${t.perM2 == null ? 'N/A' : rp(t.perM2)}</div><div style="font-size:9.5px;color:var(--text-300);font-family:var(--font-mono)">FIN-L4-BLD-01</div></div>
          <div style="min-width:150px"><div style="font-size:11px;color:var(--text-300)">Cost per Occupant</div><div style="font-size:18px;font-weight:700;font-family:var(--font-mono);color:var(--cyan)">${t.perOcc == null ? 'N/A' : rp(t.perOcc)}</div><div style="font-size:9.5px;color:var(--text-300);font-family:var(--font-mono)">FIN-L4-BLD-02</div></div>
        </div>
        <div class="g4 mb-4">${kpis.map(function (k) {
          return h`<div class="kpi"><div class="kpi-label">${k.l}</div><div class="kpi-value" style="color:${k.c};font-size:17px">${k.v}</div><div style="font-size:10.5px;color:var(--text-300);margin-top:4px">${k.s}</div><div style="font-size:9.5px;color:var(--text-300);font-family:var(--font-mono);margin-top:2px">${k.id}</div></div>`;
        })}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          <div class="card p-[15px] gap-0"><div class="sect-lbl mb-3">Komponen Operating Cost per Gedung (Rp jt)</div><div data-chart-slot style="min-height:220px"></div></div>
          <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
            <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Energi per Lantai vs Baseline</span></div>
            <div class="table-container"><table class="table dtable">
              <thead><tr><th>Gedung · Lantai</th><th ${thRight()}>m²</th><th ${thRight()}>kWh</th><th ${thRight()}>kWh/m²</th><th>Metode</th><th>Kualitas</th></tr></thead>
              <tbody>${f.floors.map(function (r) {
                var over = r.m2 && r.kwh / r.m2 > f.intensity / 12;
                return h`<tr><td style="font-size:12px">${r.building} · ${r.floor}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px">${r.m2.toLocaleString('id-ID')}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px">${Math.round(r.kwh).toLocaleString('id-ID')}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px;color:${over ? 'var(--down)' : 'var(--text-200)'}">${r.m2 ? (r.kwh / r.m2).toFixed(1) : '—'}</td><td style="font-size:10.5px;color:var(--text-300)">${r.method}</td><td><span class="badge ${OPS.QUALITY_C[r.quality]}" style="font-size:9px">${r.quality}</span></td></tr>`;
              })}</tbody></table></div>
            <div style="padding:0 16px 10px">${BldUi.sourceNote(h`meter energi (Energy & Environment). Baseline bulanan per lantai = ${f.intensity}/12 = ${(f.intensity / 12).toFixed(1)} kWh/m²; merah = di atas baseline. Baseline berversi: ${bVers.map(function (b) { return 'v' + b.v + ' ' + b.intensity + ' kWh/m²/thn sejak ' + tgl(b.since); }).join(' · ')}; versi baru terbentuk saat target di Pengaturan Keuangan diubah.`)}</div>
          </div>
        </div>
        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
          <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Ringkasan per Gedung</span></div>
          <div class="table-container"><table class="table dtable">
            <thead><tr><th>Gedung</th><th ${thRight()}>Usable m²</th><th ${thRight()}>Energy Cost</th><th ${thRight()}>Energy Waste</th><th ${thRight()}>Vacant Cost</th><th ${thRight()}>Compliance</th><th ${thRight()}>Operating Cost</th><th ${thRight()}>Cost/m²</th><th ${thRight()}>Cost/Occupant</th></tr></thead>
            <tbody>${f.per.map(function (p) {
              var cells = [p.m2.toLocaleString('id-ID'), jt(p.energyCost), jt(p.waste), jt(p.vacantCost), jt(p.compliance), jt(p.opCost), p.perM2 == null ? 'N/A' : rp(p.perM2), p.perOcc == null ? 'N/A' : rp(p.perOcc)];
              return h`<tr><td style="font-weight:600;color:var(--text-100)">${p.building}</td>${cells.map(function (v, i) { return h`<td style="text-align:right;font-family:var(--font-mono);font-size:11.5px;${i === 2 && p.waste > 0 ? 'color:var(--down);' : ''}">${v}</td>`; })}</tr>`;
            })}</tbody></table></div>
          <div style="padding:0 16px 10px">${BldUi.sourceNote('Gedung & Ruang (luas usable, okupansi), meter energi, Work Order (biaya maintenance bulan berjalan), dan cost record (compliance, cleaning, keamanan, depresiasi, downtime). Tarif dari Pengaturan Keuangan → Building.')}</div>
        </div>
        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-top:16px">
          <div style="padding:10px 16px;border-bottom:1px solid var(--border-dim);display:flex;align-items:center"><span class="sect-lbl">Cost Record Periode Berjalan</span>
          <button type="button" class="btn-sm-primary" data-action="fin-add" style="margin-left:auto">${icon('Plus', 13)} Tambah Cost Record</button></div>
          <div class="table-container"><table class="table dtable">
            <thead><tr><th>Kode</th><th>Kategori</th><th>Uraian</th><th>Gedung</th><th ${thRight()}>Jumlah</th><th>Sumber</th><th></th></tr></thead>
            <tbody>
              ${st.costs.length === 0 ? h`<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-300);font-size:12px">Belum ada cost record</td></tr>` : ''}
              ${st.costs.map(function (c) {
                return h`<tr><td style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${c.code}</td><td><span class="tag" style="font-size:9.5px">${c.category}</span></td><td style="font-size:12px;color:var(--text-100)">${c.item}</td><td style="font-size:11.5px">${c.building}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11.5px">${rp(c.amount)}</td><td style="font-size:10.5px;color:var(--text-300)">${c.source}</td><td><button type="button" class="btn-sm-ghost" aria-label="Hapus ${c.code}" data-action="fin-del" data-id="${c.id}" style="padding:3px 8px;color:var(--down)">${icon('Trash2', 12)}</button></td></tr>`;
              })}
            </tbody></table></div>
          <div style="padding:0 16px 10px">${BldUi.sourceNote('vendor inspeksi, kontrak vendor, ERP, atau input manual Facility Manager. Kategori Compliance dijumlahkan menjadi Compliance & Certification Cost; cleaning, keamanan, depresiasi, dan downtime masuk ke Building Operating Cost.')}</div>
        </div>
      </div>`;
    }

    if (tab === 'health') {
      var prio = OPS.replacementPriority(tenantId);
      var recs = OPS.recommendations(tenantId, fin);
      var weightKeys = Object.keys(OPS.PRIORITY_WEIGHTS);
      var selRow = null;
      prio.forEach(function (r) { if (!selRow || r.system.id === st.sel) selRow = r; });
      if (!prio.length) selRow = null;
      var factorCards = '';
      if (selRow) {
        var hh = selRow.health;
        var factorCards = h`<div>
          <div class="sect-lbl mb-3">Faktor Health Score — ${selRow.system.code} (${selRow.system.type})</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px;margin-bottom:10px">${Object.keys(hh.factors).map(function (k) {
            var v = hh.factors[k];
            var bc = v.score == null ? 'transparent' : v.score >= 70 ? 'var(--up)' : v.score >= 45 ? 'var(--warn)' : 'var(--down)';
            return h`<div style="background:var(--bg-overlay);border:1px solid var(--border-dim);border-radius:8px;padding:10px 12px"><div style="font-size:11px;color:var(--text-300)">${v.label} <span style="font-family:var(--font-mono)">· bobot ${OPS.HEALTH_WEIGHTS[k]}%</span></div><div style="font-size:12px;color:var(--text-100);margin:4px 0">${v.raw}</div><div style="height:5px;background:var(--bg-base, rgba(0,0,0,.133));border-radius:3px;overflow:hidden"><div style="width:${v.score == null ? 0 : v.score}%;height:100%;background:${bc}"></div></div><div style="font-size:11px;font-family:var(--font-mono);margin-top:4px;color:${v.score == null ? 'var(--text-300)' : 'var(--text-200)'}">${v.score == null ? 'Not Available — bobot dibagi ke faktor lain' : 'skor ' + Math.round(v.score)}</div></div>`;
          })}</div>
          <div style="font-size:12px;color:var(--text-200)">Health Score <b style="color:${OPS.BAND_C[hh.band]};font-family:var(--font-mono)">${hh.score == null ? 'N/A' : hh.score}</b> → <b style="color:${OPS.BAND_C[hh.band]}">${hh.band}</b>. Ambang "Baik" untuk criticality ${selRow.system.crit}: ≥ ${(OPS.HEALTH_BAND_MIN[selRow.system.crit] != null ? OPS.HEALTH_BAND_MIN[selRow.system.crit] : 70)}; "Buruk" bila di bawah ambang − 25. Dokumentasi: ${['manual', 'garansi', 'asbuilt'].map(function (d) { return (d === 'asbuilt' ? 'as-built' : d) + ' ' + (hh.profile && hh.profile.docs && hh.profile.docs[d] ? '✓' : '✗'); }).join(' · ')}</div>
          <div style="font-size:12px;color:var(--text-200);margin-top:6px">${(function () {
            var mine = recs.filter(function (x) { return String(x.target).split(', ').indexOf(selRow.system.code) !== -1; });
            if (!mine.length) return h`<span style="color:var(--text-300)">Rekomendasi: belum ada rekomendasi untuk sistem ini</span>`;
            return h`${mine.map(function (x) { return h`<span><span class="badge ${ACTION_C[x.action] || 'badge-info'}" style="font-size:9px;margin-right:5px">${x.action}</span>${x.why}</span>`; })}`;
          })()}</div>
          ${BldUi.sourceNote('System Registry (tanggal pasang, jam operasi dari BMS, kondisi inspeksi terakhir, kegagalan dari Work Order 12 bulan). Criticality tidak mengubah skor kondisi, tetapi menaikkan ambang aman — usulan menjawab catatan GAP "kurang clear cara menghitung health score" (B-07).')}
        </div>`;
      }
      body = h`<div>
        <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden;margin-bottom:16px">
          <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Building System Replacement Priority (FIN-L6-BLD-01)</span><span style="font-size:11px;color:var(--text-300);margin-left:10px">klik baris untuk melihat faktor health</span></div>
          <div style="overflow-x:auto"><div class="table-container"><table class="table dtable">
            <thead><tr><th>Rank</th><th>Sistem</th><th>Criticality</th><th>Health</th><th>Faktor terlemah</th>${weightKeys.map(function (k) { return h`<th style="text-align:right">${PRIORITY_LABEL[k]} <span style="color:var(--text-300);font-weight:400">×${OPS.PRIORITY_WEIGHTS[k]}%</span></th>`; })}<th style="text-align:right">Skor</th></tr></thead>
            <tbody>${prio.map(function (r) {
              var on = selRow && selRow.system.id === r.system.id;
              return h`<tr data-action="fin-row" data-id="${r.system.id}" style="cursor:pointer;${on ? 'background:var(--bg-overlay);' : ''}"><td style="font-family:var(--font-mono);font-weight:700;color:${r.rank === 1 ? 'var(--down)' : 'var(--text-200)'}">#${r.rank}</td><td><span style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${r.system.code}</span> <span style="font-size:11px;color:var(--text-300)">${r.system.type}</span></td><td style="font-size:11px">${r.system.crit}</td><td><span style="font-family:var(--font-mono);font-weight:700;color:${OPS.BAND_C[r.health.band]}">${r.health.score == null ? 'N/A' : r.health.score}</span> <span style="font-size:10px;color:${OPS.BAND_C[r.health.band]}">${r.health.band}</span></td><td style="font-size:11px;color:var(--text-300)">${r.health.worst || '—'}</td>${weightKeys.map(function (k) { return h`<td style="text-align:right;font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${r.scores[k]}</td>`; })}<td style="text-align:right;font-family:var(--font-mono);font-weight:700;color:var(--text-100)">${r.total}</td></tr>`;
            })}</tbody></table></div></div>
          <div style="padding:0 16px 10px">${BldUi.sourceNote('setiap skor dinormalisasi 0–100 sebelum dikali bobot. Health = 100 − health score; Failure = kegagalan 12 bln × 25; Cost & Downtime = relatif terhadap sistem termahal/terlama; sistem life-safety (fire, lift, escalator) selalu Criticality 100; Compliance = 100 bila sertifikat terkait Expired/Revoked, 60 bila Expiring Soon. Bobot usulan (B-08) versi ' + OPS.PRIORITY_WEIGHTS_VERSION.v + ', berlaku sejak ' + tgl(OPS.PRIORITY_WEIGHTS_VERSION.since) + '.')}</div>
        </div>
        ${selRow ? h`<div class="card p-[15px] gap-0">${factorCards}</div>` : h`<div class="card p-[15px] gap-0"><div style="font-size:12px;color:var(--text-300)">Belum ada sistem di registry.</div></div>`}
      </div>`;
    }

    if (tab === 'cap') {
      var caps = OPS.capacityRows(tenantId);
      body = h`<div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px 10px;border-bottom:1px solid var(--border-dim)"><span class="sect-lbl">Capacity Planning — Ruang, Listrik & Utilitas</span></div>
        <div class="table-container"><table class="table dtable">
          <thead><tr><th>Gedung</th><th>Resource</th><th ${thRight()}>Terpakai</th><th ${thRight()}>Kapasitas</th><th>Utilisasi</th><th ${thRight()}>Tren/bln</th><th ${thRight()}>Time-to-Fill</th><th>Risk Band</th><th>Rekomendasi</th></tr></thead>
          <tbody>${caps.map(function (c) {
            return h`<tr><td style="font-size:12px">${c.building}</td><td style="font-size:12px;color:var(--text-100)">${c.resource}${c.derived ? h`<span style="font-size:9.5px;color:var(--text-300)"> · dari Gedung & Ruang</span>` : ''}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px">${c.used.toLocaleString('id-ID')} ${c.unit}</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px">${c.capacity.toLocaleString('id-ID')} ${c.unit}</td><td><div style="display:flex;align-items:center;gap:6px"><div style="width:70px;height:5px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${Math.min(100, c.util)}%;height:100%;background:${c.band === 'High' ? 'var(--down)' : c.band === 'Medium' ? 'var(--warn)' : 'var(--up)'}"></div></div><span style="font-family:var(--font-mono);font-size:11px">${c.util.toFixed(0)}%</span></div></td><td style="text-align:right;font-family:var(--font-mono);font-size:11px;color:var(--text-300)">+${c.growthPerMo} poin</td><td style="text-align:right;font-family:var(--font-mono);font-size:11px">${c.ttf == null ? '—' : c.ttf.toFixed(0) + ' bln'}</td><td><span class="badge ${OPS.BAND_BADGE[c.band]}" style="font-size:9px">${c.band}</span></td><td style="font-size:11px;color:var(--text-200)">${c.rec}</td></tr>`;
          })}</tbody></table></div>
        <div style="padding:0 16px 10px">${BldUi.sourceNote('Time-to-Fill = (100% − utilisasi) / tren poin per bulan (6 bulan terakhir), selaras Capacity Planning IT. Risk Band High bila Time-to-Fill < 6 bln atau utilisasi ≥ 90%; Medium < 12 bln atau ≥ 75%. Rekomendasi Expand/Retrofit tampil di AI & Analytics.')}</div>
      </div>`;
    }

    el.innerHTML = String(h`${head}${body}`);

    if (tab === 'fin') mountChart(f);
  }

  function mountChart(f) {
    var slot = el.querySelector('[data-chart-slot]');
    if (!slot) return;
    var seq = ++st.chartSeq;
    var partKeys = f.per.length ? Object.keys(f.per[0].parts || {}) : [];
    if (!partKeys.length) {
      slot.innerHTML = String(h`<div style="padding:28px;text-align:center;color:var(--text-300);font-size:12px">Belum ada data biaya per gedung.</div>`);
      return;
    }
    App.ui.chart(slot, {
      type: 'bar', stacked: true, height: 220,
      categories: f.per.map(function (p) { return p.building; }),
      series: partKeys.map(function (k, i) {
        return { name: k, color: CHART_COLORS[i % 7], data: f.per.map(function (p) { return +(((p.parts[k] || 0)) / 1e6).toFixed(1); }) };
      }),
      yTitle: 'Rp jt',
    }).then(function (destroy) {
      if (disposed || seq !== st.chartSeq) { try { destroy(); } catch (e) {} return; }
      st.chartDestroy = destroy;
    }).catch(function () {});
  }

  function openCostForm() {
    if (!st.buildings.length) {
      try { st.buildings = [].concat(new Set(OPS.Spaces.load(tenantId).map(function (z) { return z.building; }))); } catch (e) { st.buildings = []; }
    }
    st.form = { category: 'Compliance', item: '', amount: '', building: st.buildings[0] || '', source: 'Input manual' };
    var bodyEl = h`<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px" id="cost-form">
      ${BldUi.field('Kategori', h`<select class="select" data-cf="category" style="width:100%">${OPS.COST_CATS.map(function (c) { return h`<option value="${c}"${c === 'Compliance' ? ' selected' : ''}>${c}</option>`; })}</select>`)}
      ${BldUi.field('Gedung', h`<select class="select" data-cf="building" style="width:100%">${st.buildings.map(function (b) { return h`<option value="${b}">${b}</option>`; })}</select>`)}
      ${BldUi.field('Uraian', h`<input class="input" data-cf="item" value="" placeholder="cth. Riksa uji genset 500 kVA" style="width:100%">`, { wide: true })}
      ${BldUi.field('Jumlah periode berjalan (Rp)', h`<input class="input" data-cf="amount" type="number" min="0" value="" style="width:100%">`)}
      ${BldUi.field('Sumber', h`<select class="select" data-cf="source" style="width:100%">${OPS.COST_SOURCES.map(function (c) { return h`<option value="${c}"${c === 'Input manual' ? ' selected' : ''}>${c}</option>`; })}</select>`)}
    </div>`;
    var handle = App.ui.modal.open({
      title: 'Tambah Cost Record', width: 560,
      body: bodyEl,
      footer: h`<button type="button" class="btn-sm-outline" data-va3-action="cost-cancel">Batal</button><button type="button" class="btn-sm" data-va3-action="cost-save" id="cost-save-btn">Tambah</button>`,
      onClose: function () { st.form = null; },
    });
    handles.push(handle);
    handle.el.addEventListener('input', syncSaveBtn);
    handle.el.addEventListener('change', syncSaveBtn);
    syncSaveBtn();
  }
  function readForm() {
    var root = document.querySelector('#cost-form') || el;
    var g = function (k) { var n = root.querySelector('[data-cf="' + k + '"]'); return n ? n.value : ''; };
    return { category: g('category'), building: g('building'), item: g('item'), amount: g('amount'), source: g('source') };
  }
  function canSaveForm(f) { return !!(f && f.item.trim() && Number(f.amount) > 0 && f.building); }
  function syncSaveBtn() {
    var btn = document.querySelector('#cost-save-btn');
    if (btn) btn.disabled = !canSaveForm(readForm());
  }
  function saveCost() {
    var f = readForm();
    if (!canSaveForm(f)) return;
    st.costs = OPS.Costs.add(tenantId, Object.assign({}, f, { amount: Number(f.amount) || 0, code: OPS.nextCode(st.costs, 'CR-B') }));
    st.form = null;
    handles.forEach(function (hd) { try { hd.close(); } catch (e) {} }); handles = [];
    render();
  }

  function onClick(e) {
    var tabBtn = e.target.closest ? e.target.closest('[data-action="fin-tab"]') : null;
    if (tabBtn) { st.tab = tabBtn.getAttribute('data-tab'); render(); return; }
    if (e.target.closest && e.target.closest('[data-action="fin-add"]')) { openCostForm(); return; }
    var del = e.target.closest ? e.target.closest('[data-action="fin-del"]') : null;
    if (del) {
      var id = Number(del.getAttribute('data-id'));
      st.costs = OPS.Costs.remove(tenantId, id);
      render();
      return;
    }
    var row = e.target.closest ? e.target.closest('[data-action="fin-row"]') : null;
    if (row) {
      var rid = Number(row.getAttribute('data-id'));
      st.sel = st.sel === rid ? null : rid;
      render();
      return;
    }
    var va = e.target.closest ? e.target.closest('[data-va3-action]') : null;
    if (va) {
      var act = va.getAttribute('data-va3-action');
      if (act === 'cost-save') saveCost();
      else if (act === 'cost-cancel') { st.form = null; handles.forEach(function (hd) { try { hd.close(); } catch (e2) {} }); handles = []; }
    }
  }

  el.addEventListener('click', onClick);
  render();
  API.getFinanceSettings(tenantId).then(function (d) {
    if (disposed) return;
    st.fin = d || {};
    st.costs = OPS.Costs.load(tenantId);
    render();
  }).catch(function () {
    if (disposed) return;
    st.fin = {};
    st.costs = OPS.Costs.load(tenantId);
    render();
  });
  return function cleanup() {
    disposed = true;
    st.chartSeq++;
    if (st.chartDestroy) { try { st.chartDestroy(); } catch (e) {} st.chartDestroy = null; }
    handles.forEach(function (hd) { try { hd.close(); } catch (e) {} }); handles = [];
    el.removeEventListener('click', onClick);
  };
});
