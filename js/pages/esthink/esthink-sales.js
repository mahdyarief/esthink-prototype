// Esthink Sales & Conversion — replaces HEAD:src/screens/esthink/SalesConversion.jsx
// Libs: lib/esthinkData.js, lib/intelFilter.js
App.page('esthink-sales', async function (el, ctx) {
  var h = App.h, ui = App.ui, D, IF;
  await App.load('js/pages/esthink/shared/intelligence-filters.js');
  var E1 = window.EsthinkIntel;
  try { D = await App.lib('lib/esthinkData.js'); IF = await App.lib('lib/intelFilter.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var st = { domain: 'retail' };
  // Scope outlet manager: hanya outlet yang terdaftar di auth.outlets.
  // Jika daftar kosong/hilang, pengguna ini tidak melihat outlet mana pun.
  var _auth = (ctx && ctx.state && ctx.state.auth) || {};
  var _role = String(_auth.esthinkRole || _auth.role || (ctx.state && ctx.state.role) || '').trim().toLowerCase();
  var _mgrOutlets = _role === 'outlet_mgr' ? (_auth.outlets || []).map(function (v) { return String(v); }) : null;
  function mgrAllows(o) {
    if (!_mgrOutlets) return true;
    return _mgrOutlets.indexOf(String(o && o.id)) >= 0 || _mgrOutlets.indexOf(String(o && o.name)) >= 0;
  }
  // Contoh simulasi keuangan per outlet (fiktif, hanya untuk UI):
  // hppRate = HPP sebagai proporsi pendapatan neto; null = HPP tidak tersedia.
  // staffPerHour = biaya SDM agregat per jam operasi outlet (semua shift),
  // bukan gaji individu mana pun.
  var FIN_SAMPLE = {
    'OUT-01': { hppRate: 0.58, staffPerHour: 485000 },
    'OUT-02': { hppRate: 0.61, staffPerHour: 320000 },
    'OUT-03': { hppRate: null, staffPerHour: 410000 },
    'OUT-04': { hppRate: 0.34, staffPerHour: 185000 },
    'OUT-05': { hppRate: 0.37, staffPerHour: 210000 },
    'OUT-06': { hppRate: null, staffPerHour: 240000 }
  };
  function fmtRp(n) {
    if (n == null || !isFinite(n)) return 'N/A';
    var a = Math.abs(n), sign = n < 0 ? '-' : '';
    if (a >= 1e9) return sign + 'Rp ' + (a / 1e9).toFixed(1).replace('.', ',') + ' M';
    if (a >= 1e6) return sign + 'Rp ' + (a / 1e6).toFixed(1).replace('.', ',') + ' jt';
    if (a >= 1e3) return sign + 'Rp ' + (a / 1e3).toFixed(0) + ' rb';
    return sign + 'Rp ' + Math.round(a);
  }
  function openHoursOf(o) {
    var m = String((o && o.hours) || '').match(/(\d{1,2}):\d{2}\s*[–-]\s*(\d{1,2}):\d{2}/);
    if (!m) return 0;
    var dh = parseInt(m[2], 10) - parseInt(m[1], 10);
    if (dh <= 0) dh += 24;
    return dh;
  }
  var f = E1.createIntelFilter(IF, { interval: true, comparison: 'full', seed: 3 });
  var mock = E1.mockLoad('ok', 650);
  var chartDestroy = null, poll = null, disposed = false;
  function render() {
    if (disposed) return;
    var kini = IF.ringkas(f.from, f.to, 3);
    var lalu = f.cmpRange ? IF.ringkas(f.cmpRange.from, f.cmpRange.to, 3) : null;
    var dConv = (lalu && kini.conv != null && lalu.conv != null) ? kini.conv - lalu.conv : null;
    var labelCmp = f.compare === 'week' ? 'minggu sebelumnya' : 'periode sebelumnya';
    var seri = IF.buildSeries(f.from, f.to, f.interval, 3);
    var onsiteOrders = (D.ORDER_MODES || []).filter(function (m) { return m.onsite; }).reduce(function (s, m) { return s + m.orders; }, 0);
    var error = mock.isError(), ready = mock.isReady();
    var cmpOverride = st.domain === 'retail' ? 'full' : false;
    // keep f.cmpRange honest: recompute with effective mode for display
    var effCmpRange = cmpOverride ? f.cmpRange : null;
    var fView = { outer: f };
    var kpis = st.domain === 'retail'
      ? h`<div class="g4 mb-4">${ui.kpiCard({ label: 'Conversion Rate', value: String(kini.conv.toFixed(1)).replace('.', ',') + '%', tone: 'up', icon: 'TrendingUp', sub: h`${E1.deltaText(effCmpRange ? dConv : null, { pp: true })}${effCmpRange && dConv != null ? ' vs ' + labelCmp : ''}`, methodology: D.METHODOLOGY.conversion, quality: 'partial' })}${ui.kpiCard({ label: 'Revenue / Visitor', value: 'Rp 47rb', tone: 'cyan', icon: 'ShoppingBag', sub: 'net completed tx', methodology: D.METHODOLOGY.rpv, quality: 'good' })}${ui.kpiCard({ label: 'Avg Transaction Value', value: 'Rp 302rb', tone: 'cyan', sub: 'net · tax/discount konsisten' })}${ui.kpiCard({ label: 'Transaction / Visitor', value: '0,16', tone: 'text', sub: 'dapat > conversion bila repeat tx' })}</div>`
      : h`<div class="g4 mb-4">${ui.kpiCard({ label: 'Bill-to-Visitor Ratio', value: '0,71', tone: 'up', icon: 'TrendingUp', sub: 'dine-in · BUKAN conversion', methodology: D.METHODOLOGY.billRatio, quality: 'good' })}${ui.kpiCard({ label: 'Revenue / Onsite Visitor', value: 'Rp 38rb', tone: 'cyan', icon: 'ShoppingBag', sub: 'delivery dikecualikan' })}${ui.kpiCard({ label: 'Onsite Orders', value: String(onsiteOrders), tone: 'text', sub: 'dine-in + takeaway + drive-thru' })}${ui.kpiCard({ label: 'Party Size (est.)', value: '2,3 org/bill', tone: 'warn', sub: 'pelengkap — hingga tervalidasi' })}</div>`;
    var banner = st.domain === 'retail'
      ? ui.inlineNotice({ tone: 'warn', body: h`<b>Conversion Rate = Transaksi ÷ Visitor.</b> Denominator visitor masih dapat mencakup staff hingga staff filtering aktif untuk outlet terkait ${ui.qualityBadge('partial', true)}. Zero traffic → N/A.` })
      : ui.inlineNotice({ tone: 'warn', body: h`<b>F&B memakai Bill-to-Visitor Ratio, bukan Conversion Rate.</b> Satu bill dapat mewakili beberapa orang (party counting). Delivery dikeluarkan dari metrik onsite. Order mode wajib dipisah.` });
    var chartBody = error ? ui.errorState({ retryAction: 'intel-retry' }) : h`<div data-e1-chart style="min-height:230px"></div>`;
    // ── Margin kotor per outlet & biaya SDM agregat per jam (FR-F12/F13) ──
    // Margin kotor = pendapatan neto − HPP (tanpa mengurangi biaya SDM).
    // HPP hilang → N/A (bukan estimasi diam-diam); pembagi nol → N/A.
    // Persentase biaya SDM selalu terlihat: biaya SDM / pendapatan neto.
    var LT = D.LIVE_TODAY || {};
    var hoursTotal = f.days * 24;
    var finRows = (D.OUTLETS || []).filter(function (o) {
      if (!mgrAllows(o)) return false;
      if (o.status !== 'active') return false;
      if (f.outlet && f.outlet !== 'all' && f.outlet !== o.id) return false;
      var dom = D.formatDomain ? D.formatDomain(o.format) : 'retail';
      return st.domain === 'retail' ? dom === 'retail' : dom === 'fnb';
    }).map(function (o) {
      var fin = FIN_SAMPLE[o.id] || {};
      var lt = LT[o.id] || {};
      var revDay = typeof lt.revenue === 'number' ? lt.revenue * 1e6 : null;
      var rev = revDay == null ? null : revDay * f.days;
      var openH = openHoursOf(o);
      var staff = openH > 0 ? fin.staffPerHour * openH * f.days : null;
      var hpp = (rev == null || fin.hppRate == null) ? null : rev * fin.hppRate;
      var margin = (hpp == null || rev == null) ? null : rev - hpp;
      var marginPct = (margin == null || !rev) ? null : margin / rev * 100;
      var staffHourly = fin.staffPerHour != null ? fin.staffPerHour : null;
      var staffShare = (!rev || staff == null) ? null : staff / rev * 100;
      return { o: o, rev: rev, hpp: hpp, staff: staff, margin: margin, marginPct: marginPct, staffHourly: staffHourly, staffShare: staffShare, openH: openH };
    });
    var tot = finRows.reduce(function (a, r) {
      a.rev += r.rev || 0; a.hpp += r.hpp || 0; a.staff += r.staff || 0;
      if (r.hpp != null) a.hppN += 1;
      return a;
    }, { rev: 0, hpp: 0, staff: 0, hppN: 0 });
    var totMargin = (tot.rev > 0 && finRows.length && tot.hppN === finRows.length) ? tot.rev - tot.hpp : null;
    var totMarginPct = (totMargin == null || !tot.rev) ? null : totMargin / tot.rev * 100;
    var totStaffHourly = finRows.reduce(function (s2, r) { return s2 + (r.staffHourly || 0); }, 0);
    var totStaffPct = tot.rev ? tot.staff / tot.rev * 100 : null;
    var finTable = ui.sectionCard({ title: 'Margin Kotor per Outlet & Biaya SDM Agregat per Jam', sub: 'basis neto · ' + f.days + ' hari sesuai filter outlet ' + (f.outlet === 'all' ? '(semua outlet yang ditugaskan)' : '') + ' · contoh simulasi fiktif, bukan data keuangan nyata', pad: false, style: 'margin-bottom:16px', body: h`<div style="overflow-x:auto"><table class="table"><thead><tr><th>Outlet</th><th style="text-align:right">Pendapatan neto</th><th style="text-align:right">HPP</th><th style="text-align:right">Biaya SDM (rentang)</th><th style="text-align:right">Biaya SDM % pendapatan</th><th style="text-align:right">SDM agregat / jam</th><th style="text-align:right">Margin kotor</th><th style="text-align:right">Margin %</th></tr></thead><tbody>${finRows.length ? finRows.map(function (r) { return h`<tr><td style="font-weight:500;color:var(--text-100)">${r.o.name}<div style="font-size:11px;color:var(--text-300);font-weight:400">${r.hpp == null ? 'HPP tidak tersedia' : 'HPP ' + String(Math.round((FIN_SAMPLE[r.o.id] || {}).hppRate * 100)) + '% dari pendapatan'} · ${r.openH} jam/hari</div></td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;white-space:nowrap">${fmtRp(r.rev)}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;white-space:nowrap">${r.hpp == null ? 'N/A' : fmtRp(r.hpp)}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;white-space:nowrap">${fmtRp(r.staff)}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;white-space:nowrap">${r.staffShare == null ? 'N/A' : String(r.staffShare.toFixed(1)).replace('.', ',') + '%'}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;white-space:nowrap">${fmtRp(r.staffHourly)}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;white-space:nowrap;color:${r.margin == null ? 'var(--text-300)' : r.margin < 0 ? 'var(--down)' : 'var(--up)'}">${fmtRp(r.margin)}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;white-space:nowrap">${r.marginPct == null ? 'N/A' : String(r.marginPct.toFixed(1)).replace('.', ',') + '%'}</td></tr>`; }) : h`<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--text-300)">Tidak ada outlet aktif pada filter ini.</td></tr>`}</tbody>${finRows.length ? h`<tfoot><tr><td style="font-weight:600;color:var(--text-100)">Total outlet pada filter<div style="font-size:11px;color:var(--text-300);font-weight:400">margin kotor total hanya bila HPP semua outlet tersedia</div></td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;font-weight:600;white-space:nowrap">${fmtRp(tot.rev)}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;font-weight:600;white-space:nowrap">${tot.hppN === finRows.length ? fmtRp(tot.hpp) : 'N/A'}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;font-weight:600;white-space:nowrap">${fmtRp(tot.staff)}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;font-weight:600;white-space:nowrap">${totStaffPct == null ? 'N/A' : String(totStaffPct.toFixed(1)).replace('.', ',') + '%'}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;font-weight:600;white-space:nowrap">${fmtRp(totStaffHourly)}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;font-weight:600;white-space:nowrap">${fmtRp(totMargin)}</td><td style="text-align:right;font-family:var(--font-mono);font-size:12px;font-weight:600;white-space:nowrap">${totMarginPct == null ? 'N/A' : String(totMarginPct.toFixed(1)).replace('.', ',') + '%'}</td></tr></tfoot>` : ''}</table></div><div style="padding:12px 16px">${ui.inlineNotice({ tone: 'info', body: h`<b>Cara baca:</b> Margin kotor = pendapatan neto − HPP (tanpa mengurangi biaya SDM) pada rentang filter (${f.days} hari). Baris dengan <b>N/A</b> berarti HPP tidak tersedia atau pembagi nol — tidak diestimasi diam-diam. Biaya SDM adalah agregat outlet/shift (Rp ${'per jam operasi'}), <b>bukan gaji individu</b>. Angka contoh ini simulasi fiktif untuk prototipe.` })}</div>` });
    var fnbTable = '';
    if (st.domain === 'fnb') {
      fnbTable = ui.sectionCard({ title: 'Order Mode — Pemisahan Wajib (FR-F04)', sub: 'delivery bukan onsite; unknown dilaporkan terpisah', pad: false, style: 'margin-bottom:16px', body: h`<table class="table"><thead><tr><th>Order Mode</th><th>Orders</th><th>Revenue</th><th>Share</th><th>Onsite?</th></tr></thead><tbody>${(D.ORDER_MODES || []).map(function (m) { return h`<tr><td style="font-weight:500;color:var(--text-100)">${m.mode}</td><td style="font-family:var(--font-mono);font-size:12px">${m.orders}</td><td style="font-family:var(--font-mono);font-size:12px;color:var(--cyan)">${m.revenue}</td><td><div style="display:flex;align-items:center;gap:8px"><div style="width:60px;height:5px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${m.share}%;height:100%;background:${m.onsite ? '#5821B6' : 'var(--text-300)'};border-radius:3px"></div></div><span style="font-family:var(--font-mono);font-size:11px">${m.share}%</span></div></td><td>${m.onsite ? h`<span class="badge badge-up">Onsite</span>` : h`<span class="badge badge-unknown">Excluded</span>`}</td></tr>`; })}</tbody></table>` });
    }
    el.innerHTML = String(ui.esthinkPage({
      title: 'Sales & Conversion', subtitle: 'Traffic ke transaksi & revenue — metrik metodologi-aware Retail vs F&B',
      actions: h`<div style="display:flex;background:var(--bg-overlay);border-radius:var(--radius);padding:2px">${[['retail', 'Retail'], ['fnb', 'F&B']].map(function (p) { return h`<button type="button" data-action="intel-domain" data-id="${p[0]}" class="btn-sm" style="background:${st.domain === p[0] ? 'var(--cyan)' : 'transparent'};color:${st.domain === p[0] ? '#fff' : 'var(--text-300)'}">${p[1]}</button>`; })}</div>`,
      body: h`${E1.intelBar({ f: f, outlets: D.OUTLETS, IF: IF, comparisonOverride: cmpOverride })}<div style="margin-bottom:16px">${banner}</div>${kpis}${ui.sectionCard({ title: 'Overlay Traffic · Transaksi · Revenue', sub: IF.intervalById(f.interval).label.toLowerCase() + ' · ' + f.days + ' hari · ' + seri.length + ' titik · semua series pada outlet & time window yang sama', actions: ui.methodologyTip(D.METHODOLOGY.conversion), style: 'margin-bottom:16px', body: h`${chartBody}<div style="margin-top:12px">${ui.aiNarrative({ cites: 'Traffic +12% · Transaksi +2% · ALT-1036', body: h`Traffic naik ~12% pukul 16:00–18:00 namun transaksi hanya +2% — indikasi <b>traffic–sales gap</b> (respons konversi lemah). Kemungkinan penyebab: antrean checkout & friction pada peak sore.` })}</div>` })}${fnbTable}${finTable}<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">${ui.sectionCard({ title: 'Revenue Opportunity — Estimasi', sub: '(Target conversion − aktual) × visitor × ATV', body: h`<div style="display:flex;align-items:baseline;gap:10px;margin-bottom:6px"><span style="font-size:30px;font-family:var(--font-display);font-weight:700;color:var(--warn)">Rp 18,4jt</span><span style="font-size:12px;color:var(--text-300)">/ minggu (estimasi)</span></div><div style="font-size:12px;color:var(--text-200);line-height:1.6;margin-bottom:12px">Target conversion <b>18%</b> vs aktual <b>15,6%</b> pada 6.842 visitor · ATV Rp 302rb.</div>${ui.inlineNotice({ tone: 'info', body: h`Nilai adalah <b>estimasi berbasis target/baseline</b>, hanya ditampilkan bila target &gt; aktual dan data quality pass — bukan jaminan revenue.` })}` })}${ui.sectionCard({ title: 'Revenue per Zona (Retail)', sub: 'hanya bila zone-transaction link tersedia', pad: false, body: h`<table class="table"><thead><tr><th>Zona</th><th>Revenue (jt)</th><th>Conversion</th></tr></thead><tbody>${(D.ZONE_REVENUE || []).map(function (z) { return h`<tr><td style="font-weight:500;color:var(--text-100);font-size:12.5px">${z.zone}</td><td><div style="display:flex;align-items:center;gap:8px"><div style="width:70px;height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden"><div style="width:${z.revenue / 24.1 * 100}%;height:100%;background:#5821B6;border-radius:3px"></div></div><span style="font-family:var(--font-mono);font-size:12px;color:var(--cyan)">${z.revenue}</span></div></td><td style="font-family:var(--font-mono);font-size:12px;color:${z.conv == null ? 'var(--text-300)' : parseFloat(z.conv) > 25 ? 'var(--up)' : 'var(--text-100)'}">${z.conv != null ? String(z.conv) + '%' : 'N/A'}</td></tr>`; })}</tbody></table>` })}</div>${ui.sectionCard({ title: 'Campaign Intelligence — Baseline/Control (FR-F10)', sub: 'uplift sebagai estimasi dengan metodologi, bukan atribusi kausal', actions: App.icon('Megaphone', 14, { style: 'color:#5821B6' }), style: 'margin-top:16px', body: h`<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">${[['Kampanye', 'Promo Beauty 8.8', 'text'], ['Uplift conversion (est.)', '+2,1pp', 'up'], ['Metodologi', 'vs control cohort', 'text']].map(function (c) { return h`<div style="background:var(--bg-overlay);border-radius:8px;padding:10px 12px"><div style="font-size:10px;color:var(--text-300);margin-bottom:3px">${c[0]}</div><div style="font-size:14px;font-weight:600;color:${c[2] === 'up' ? 'var(--up)' : 'var(--text-100)'}">${c[1]}</div></div>`; })}</div><div style="margin-top:12px">${ui.inlineNotice({ tone: 'info', body: h`Uplift dihitung terhadap <b>control group</b> dengan minimum sample terlihat. Tanpa control/attribution data, sistem tidak mengklaim atribusi kausal.` })}</div>` })}`
    }));
    if (chartDestroy) { try { chartDestroy(); } catch (e) {} chartDestroy = null; }
    if (!error) {
      var cEl = el.querySelector('[data-e1-chart]');
      // Combo: area Pengunjung (left axis) + bar Transaksi (right axis), K1 dual-axis (React ComposedChart).
      if (cEl) ui.chart(cEl, { type: 'combo', height: 230, legend: true, categories: seri.map(function (s) { return s.t; }), series: [{ name: 'Pengunjung', type: 'area', yAxis: 0, data: seri.map(function (s) { return s.v; }) }, { name: 'Transaksi', type: 'bar', yAxis: 1, data: seri.map(function (s) { return s.tx; }) }], colors: ['#5821B6', '#2DD4BF'], yaxis: [{ title: { text: 'Pengunjung' } }, { title: { text: 'Transaksi' }, opposite: true }] }).then(function (d) { if (!disposed) chartDestroy = d; }).catch(function () {});
    }
    void fView; void ready;
    E1.wireIntelBar(el, f, render);
  }
  function restartPoll() { if (poll) clearInterval(poll); poll = setInterval(function () { if (mock.isReady()) { render(); clearInterval(poll); } }, 100); }
  function onClick(e) {
    var dom = e.target.closest && e.target.closest('[data-action="intel-domain"]');
    if (dom) { st.domain = dom.getAttribute('data-id'); render(); window.dispatchEvent(new CustomEvent('et:success', { detail: st.domain === 'fnb' ? 'xplat-fnb-domain' : 'xplat-retail-domain' })); return; }
    if (e.target.closest && e.target.closest('[data-action="intel-retry"]')) { mock.reload(); render(); restartPoll(); }
  }
  el.addEventListener('click', onClick);
  render(); restartPoll();
  return function () { disposed = true; mock.destroy(); if (poll) clearInterval(poll); if (chartDestroy) try { chartDestroy(); } catch (e) {} el.removeEventListener('click', onClick); };
});
