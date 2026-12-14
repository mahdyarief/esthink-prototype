// Driver Behaviour — port of HEAD:src/screens/DriverBehaviour.jsx, with the
// embedded konfigurasi tab ported from HEAD:src/screens/FleetSafetySettings.jsx
// (embedded mode). Libs: lib/api.js (Drivers, getFinanceSettings), lib/finance.js (idr),
// lib/driverScoring.js.
App.page('driver', async function (el, ctx) {
  var h = App.h;
  var API = null, FIN = null, DS = null;
  try {
    API = await App.lib('lib/api.js'); FIN = await App.lib('lib/finance.js'); DS = await App.lib('lib/driverScoring.js');
  } catch (e) {
    el.innerHTML = String(h`<div style="padding:32px;color:var(--text-300);font-size:12px">${e.message}</div>`);
    return function () {};
  }
  var tenantId = ctx.tenantId;
  var idr = FIN.idr;

  var statusColor = { good: 'var(--up)', warn: 'var(--warn)', poor: 'var(--down)', na: 'var(--text-300)' };
  var statusLabel = { good: 'Baik', warn: 'Perlu Perhatian', poor: 'Kritis', na: 'N/A' };

  function fromDB(d) {
    var o = {}; Object.keys(d).forEach(function (k) { o[k] = d[k]; });
    o._uuid = d.id; o.id = d.code; o.fuel = d.fuel_consumption;
    return o;
  }
  function litersUsed(d) { return parseFloat(d.fuel) * d.distance / 100; }
  function kmPerLiter(d) { var l = litersUsed(d); return l > 0 ? d.distance / l : 0; }
  function localInt(n) { return Math.round(n).toLocaleString('id-ID'); }

  var initialTab = (ctx.params && ctx.params._tab) || 'analisis';
  var st = {
    disposed: false,
    sel: null, filter: 'all', rows: null, err: null, settings: null,
    cfg: null, tab: initialTab === 'konfigurasi' ? 'konfigurasi' : 'analisis',
    cfgForm: null, cfgSaved: null, cfgToast: '', cfgToastTimer: null,
    cfgErr: '',
  };
  function drivers() {
    return (st.rows || []).map(function (d) {
      var o = {}; Object.keys(d).forEach(function (k) { o[k] = d[k]; });
      o._score = DS.scoreOf(d, st.cfg);
      o._status = DS.statusOf(o._score, st.cfg);
      o._rSpeed = DS.rate(d.speeding != null ? d.speeding : 0, d);
      o._rBrake = DS.rate(d.braking != null ? d.braking : 0, d);
      o._rIdle = DS.rate(d.idle != null ? d.idle : 0, d);
      return o;
    });
  }

  function rateHtml(n, r) {
    return h`<span style="font-family:var(--font-mono);font-size:12px;color:var(--text-200)" title="${r === null || r === undefined ? 'jarak belum terukur' : DS.fmtRate(r) + ' per ' + DS.UNIT_PAPARAN_KM + ' km'}">${App.raw(String(n))}</span>`;
  }
  function defBlock(judul, bodyHtml) {
    return h`<div>
      <div style="font-size:11px;color:var(--text-300);letter-spacing:.03em;margin-bottom:5px">${judul}</div>
      <div style="font-size:12px;color:var(--text-200);line-height:1.75">${App.raw(bodyHtml)}</div>
    </div>`;
  }

  function renderAnalisis() {
    var node = el.querySelector('[data-driver-body]');
    if (!node) return;
    var drv = drivers();
    var filtered = st.filter === 'all' ? drv : drv.filter(function (d) { return d._status === st.filter; });
    var scored = drv.filter(function (d) { return d._score !== null; });
    var avgScore = scored.length ? Math.round(scored.reduce(function (s, d) { return s + d._score; }, 0) / scored.length) : null;
    var poor = drv.filter(function (d) { return d._status === 'poor'; }).length;
    var naCount = drv.filter(function (d) { return d._status === 'na'; }).length;
    var fuelPrice = st.settings && st.settings.fuel_price_idr != null ? st.settings.fuel_price_idr : 12500;
    var totalLiters = drv.reduce(function (s, d) { return s + litersUsed(d); }, 0);
    var totalFuelCost = totalLiters * fuelPrice;
    var cfg = st.cfg;
    var selId = st.sel ? st.sel._uuid : null;

    node.innerHTML = String(h`<div>
      <div class="card p-[15px] gap-0 mb-4" style="padding:11px 14px">
        <div style="display:flex;align-items:flex-start;gap:10px">
          ${App.icon('Activity', 15, { style: 'color:var(--cyan);flex-shrink:0;margin-top:1px' })}
          <div style="font-size:12px;color:var(--text-200);line-height:1.7">
            Skor = 100 − (Total Skor Pelanggaran Berbobot ÷ jarak per ${DS.UNIT_PAPARAN_KM} km), mengikuti FIN-L1-FL-07.
            Bobot standar (${DS.BOBOT_VERSI}): ngebut ${DS.BOBOT.speeding} · pengereman keras ${DS.BOBOT.braking} · idle ${DS.BOBOT.idle10}/10 menit.
            Band: Baik ≥ ${cfg.bandGood} · Perlu Perhatian ≥ ${cfg.bandWarn}.
            ${naCount > 0 ? h` ${naCount} pengemudi berstatus N/A karena jarak tempuhnya di bawah ${Number(cfg.minKm).toLocaleString('id-ID')} km.` : ''}
          </div>
        </div>
        <details style="margin-top:10px">
          <summary style="font-size:12px;color:var(--cyan);cursor:pointer;user-select:none">Cara membaca angka pada tabel</summary>
          <div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px">
            ${App.raw(String(defBlock('Apa yang dihitung sebagai satu kejadian',
              '<b>Ngebut</b> — kecepatan melebihi batas yang berlaku ditambah toleransi ' + cfg.speedTolKmh + ' km/jam dan bertahan minimal ' + cfg.speedMinSec + ' detik. Satu pelanggaran menerus dihitung satu kali, bukan per titik GPS.<br><b>Pengereman keras</b> — perlambatan ≥ ' + cfg.brakeG + ' g, setara turun ±12 km/jam dalam satu detik.<br><b>Idle</b> — mesin menyala dengan kecepatan di bawah ' + cfg.idleMaxKmh + ' km/jam selama ≥ ' + cfg.idleMinMin + ' menit berturut-turut. Satuannya menit, bukan kejadian.')))}
            ${App.raw(String(defBlock('Kenapa jumlah kejadian tidak langsung dibandingkan',
              'Jumlah mentah bergantung pada jarak tempuh. Ngebut 3× dalam 1.000 km berarti 0,3 per 100 km, sedangkan 3× dalam 300 km berarti 1,0 per 100 km — tiga kali lebih sering walau angkanya sama. Karena itu perbandingan antar pengemudi dilakukan lewat kolom Skor, bukan dengan membandingkan angka pada kolom kejadian. Arahkan kursor ke sebuah angka untuk melihat lajunya.')))}
            ${App.raw(String(defBlock('Bagaimana skor terbentuk',
              'Tiap kejadian dikalikan bobotnya, dijumlahkan, lalu dibagi jarak tempuh per ' + DS.UNIT_PAPARAN_KM + ' km. Contoh: 4 ngebut, 6 pengereman keras, dan 18 menit idle pada 1.240 km menghasilkan (4×' + DS.BOBOT.speeding + ') + (6×' + DS.BOBOT.braking + ') + (1,8×' + DS.BOBOT.idle10 + ') = 65,8 poin ÷ 12,4 = 5,3 → skor 94,7. Skor dibatasi 0–100.')))}
            ${App.raw(String(defBlock('Status dan N/A',
              'Baik ≥ ' + cfg.bandGood + ' · Perlu Perhatian ≥ ' + cfg.bandWarn + ' · di bawahnya Kritis. Pengemudi dengan jarak tempuh di bawah ' + Number(cfg.minKm).toLocaleString('id-ID') + ' km tidak dinilai dan tampil N/A — sampelnya terlalu kecil, satu kejadian saja sudah menjungkirkan angkanya. N/A tidak sama dengan skor 0 dan tidak ikut menghitung rata-rata armada.')))}
          </div>
        </details>
      </div>

      <div class="g4 mb-4">
        ${[
          ['Rata-rata Skor', avgScore === null ? 'N/A' : avgScore + '/100', 'c-up', 'var(--up)', 'all'],
          ['Pengemudi Baik', String(drv.filter(function (d) { return d._status === 'good'; }).length), 'c-up', 'var(--up)', 'good'],
          ['Perlu Perhatian', String(drv.filter(function (d) { return d._status === 'warn'; }).length), 'c-warn', 'var(--warn)', 'warn'],
          ['Kinerja Kritis', String(poor), 'c-down', 'var(--down)', 'poor'],
        ].map(function (k) {
          var on = st.filter === k[4];
          return h`<div class="kpi ${k[2]}" data-action="toggle-filter" data-filter="${k[4]}" role="button" tabindex="0" aria-label="Filter pengemudi: ${k[0]}" style="cursor:pointer;box-shadow:${on ? 'inset 0 0 0 2px ' + k[3] : 'none'}">
            <div class="kpi-label">${k[0]}</div>
            <div class="kpi-value" style="color:${k[3]}">${k[1]}</div>
            ${App.icon('Activity', 40, { class: 'kpi-icon' })}
          </div>`;
        })}
      </div>

      <div class="card p-[15px] gap-0 mb-4" style="display:flex;align-items:center;justify-content:space-between">
        <div>
          <div class="kpi-label">Total Konsumsi BBM</div>
          <div style="font-family:var(--font-display);font-size:26px;font-weight:800;color:var(--warn);line-height:1.1">${localInt(totalLiters)} L</div>
          <div style="font-size:11.5px;color:var(--text-300);margin-top:4px">Estimasi ${idr(totalFuelCost)} · @ ${idr(fuelPrice)}/liter${st.settings ? '' : ' (default)'}</div>
        </div>
        ${App.icon('Fuel', 44, { style: 'color:var(--warn);opacity:.3' })}
      </div>

      <div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:12px;font-size:12px;color:var(--text-300)">
        <span>Total BBM armada: <strong style="color:var(--warn)">${localInt(totalLiters)} L</strong></span>
        <span>·</span>
        <span>Estimasi biaya total: <strong style="color:var(--down)">${idr(totalFuelCost)}</strong></span>
      </div>

      <div style="display:flex;gap:8px;margin-bottom:12px;align-items:center;flex-wrap:wrap">
        ${[['all', 'Semua'], ['good', 'Baik'], ['warn', 'Perlu Perhatian'], ['poor', 'Kritis']].map(function (o) {
          return h`<button type="button" class="${st.filter === o[0] ? 'btn-sm-primary' : 'btn-sm-outline'}" data-action="set-filter" data-filter="${o[0]}" aria-pressed="${st.filter === o[0] ? 'true' : 'false'}">${o[1]}</button>`;
        })}
      </div>

      <div class="card p-[15px] gap-0" style="padding:0;overflow:hidden">
        <div style="overflow-x:auto">
          <div class="table-container"><table class="table dtable">
            <thead><tr><th>Pengemudi</th><th>Plat</th><th>Rute</th><th>Skor</th><th>Ngebut</th><th>Hard Brake</th><th>Idle (mnt)</th><th>Konsumsi BBM (L)</th><th>Jarak (km)</th><th>Total Konsumsi (km/L)</th><th>Status</th></tr></thead>
            <tbody>
              ${st.rows === null ? h`<tr><td colspan="11" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">${st.err ? 'Gagal memuat: ' + st.err : 'Memuat data…'}</td></tr>` : ''}
              ${st.rows !== null && filtered.length === 0 ? h`<tr><td colspan="11" style="text-align:center;padding:32px;color:var(--text-300);font-size:12px">Tidak ada driver</td></tr>` : ''}
              ${filtered.map(function (d) {
                var isSel = selId != null && String(selId) === String(d._uuid);
                return h`<tr data-action="select-driver" data-uuid="${d._uuid}" tabindex="0" aria-label="Pilih pengemudi ${d.name || ''}" class="${isSel ? 'selected' : ''}" style="cursor:pointer">
                  <td>
                    <div style="font-weight:500;color:var(--text-100)">${d.name}</div>
                    <div style="font-size:11px;color:var(--text-300);font-family:var(--font-mono)">${d.id}</div>
                  </td>
                  <td style="font-family:var(--font-mono);font-size:11.5px;color:var(--cyan)">${d.plate}</td>
                  <td style="font-size:12px;color:var(--text-200)">${d.route}</td>
                  <td>${d._score === null ? h`<span style="font-family:var(--font-mono);font-size:12px;color:var(--text-300)" title="Jarak di bawah ${cfg.minKm} km — sampel terlalu kecil untuk dinilai">N/A</span>`
                    : h`<div style="display:flex;align-items:center;gap:6px">
                        <div style="width:36px;height:4px;background:var(--bg-overlay);border-radius:2px;overflow:hidden">
                          <div style="width:${d._score}%;height:100%;background:${statusColor[d._status]};border-radius:2px"></div>
                        </div>
                        <span style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:${statusColor[d._status]}">${d._score}</span>
                      </div>`}</td>
                  <td>${rateHtml(d.speeding + '×', d._rSpeed)}</td>
                  <td>${rateHtml(d.braking + '×', d._rBrake)}</td>
                  <td>${rateHtml(d.idle, d._rIdle)}</td>
                  <td style="font-family:var(--font-mono);font-size:12px">${localInt(litersUsed(d))} L</td>
                  <td style="font-family:var(--font-mono);font-size:12px">${Number(d.distance).toLocaleString('id-ID')}</td>
                  <td style="font-family:var(--font-mono);font-size:12px;color:var(--cyan)">${kmPerLiter(d).toFixed(1)} km/L</td>
                  <td><span style="font-size:11.5px;font-weight:600;color:${statusColor[d._status]}">${statusLabel[d._status]}</span></td>
                </tr>`;
              })}
            </tbody>
          </table></div>
        </div>
      </div>
    </div>`);
  }

  function cfgErrors(c) {
    var e = {};
    if (c.bandWarn >= c.bandGood) e.band = 'Batas "Perlu Perhatian" harus lebih kecil dari batas "Baik".';
    if ([c.bandGood, c.bandWarn].some(function (v) { return v < 0 || v > 100; })) e.band = 'Band harus berada di rentang 0-100.';
    if (Object.keys(DS.DEFAULT_SCORING).some(function (k) { return c[k] === '' || c[k] == null || Number.isNaN(Number(c[k])); })) e.empty = 'Masih ada isian kosong.';
    return e;
  }
  function cfgField(label, key, hint, id) {
    var val = st.cfgForm && st.cfgForm[key] === '' ? '' : st.cfgForm[key];
    return h`<div>
      <label for="${id}" style="display:block;font-size:11px;color:var(--text-300);margin-bottom:5px;letter-spacing:.03em">${label}</label>
      <input id="${id}" class="input" type="number" data-cfg-field="${key}" value="${val}">
      ${hint ? h`<div style="font-size:10.5px;color:var(--text-300);margin-top:4px;line-height:1.5">${hint}</div>` : ''}
    </div>`;
  }
  function renderKonfigurasi() {
    var node = el.querySelector('[data-driver-body]');
    if (!node) return;
    if (!st.cfgForm) { st.cfgForm = st.cfg; st.cfgSaved = st.cfg; }
    var errors = cfgErrors(st.cfgForm);
    var invalid = Object.keys(errors).length > 0;
    var dirty = JSON.stringify(st.cfgForm) !== JSON.stringify(st.cfgSaved);
    node.innerHTML = String(h`<div>
      <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:14px">
        <div></div>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn-sm-outline" data-action="cfg-reset">${App.icon('RotateCcw', 13)} Kembalikan Default</button>
          <button type="button" class="btn-sm-primary" data-action="cfg-save" ${invalid || !dirty ? 'disabled' : ''}>${App.icon('Save', 13)} Simpan Pengaturan</button>
        </div>
      </div>
      ${st.cfgToast ? h`<div class="card p-[15px] gap-0 mb-4" style="background:var(--up-dim);border-color:rgba(13,204,133,.28);display:flex;align-items:center;gap:9px;padding:11px 14px">
        ${App.icon('ShieldCheck', 15, { style: 'color:var(--up)' })}
        <span style="font-size:12.5px;color:var(--up)">${st.cfgToast}</span>
      </div>` : ''}
      <div class="card p-[15px] gap-0 mb-4">
        <div style="margin-bottom:14px">
          <div style="font-family:var(--font-display);font-size:14px;font-weight:700;color:var(--text-100)">Konfigurasi Skor dan Status</div>
          <div style="font-size:11.5px;color:var(--text-300);margin-top:3px;line-height:1.6">Band menentukan label status pada tabel; jarak tempuh minimum menentukan siapa yang cukup datanya untuk dinilai.</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px">
          ${cfgField('Batas bawah status Baik', 'bandGood', '', 'cfg-bandGood')}
          ${cfgField('Batas bawah Perlu Perhatian', 'bandWarn', 'Di bawah nilai ini berstatus Kritis.', 'cfg-bandWarn')}
          ${cfgField('Jarak tempuh minimum (km)', 'minKm', 'Di bawah ini skor tampil N/A — bukan 0, bukan Kritis.', 'cfg-minKm')}
        </div>
      </div>
      ${errors.band ? h`<div style="margin-top:-8px;margin-bottom:16px;font-size:12px;color:var(--down)" role="alert">${errors.band}</div>` : ''}
      ${errors.empty ? h`<div style="margin-bottom:16px;font-size:12px;color:var(--down)" role="alert">${errors.empty}</div>` : ''}
      <div style="font-size:11.5px;color:var(--text-300);line-height:1.7;margin-bottom:20px">
        Acuan: FR-FL-042 (Driver safety) dan FIN-L1-FL-07 (Driver Safety Score), PRD ESOPT v2.3. Definisi event dan cara kalibrasi ada pada berkas ESOPT_Driver_Behaviour_Threshold_dan_Skor.xlsx. Pada prototipe nilai disimpan di peramban per tenant; pada implementasi nyata disimpan sebagai pengaturan tenant di basis data.
      </div>
    </div>`);
  }

  function renderTabBar() {
    var node = el.querySelector('[data-driver-tabs]');
    if (!node) return;
    var tabs = [['analisis', 'Analisis'], ['konfigurasi', 'Konfigurasi']];
    node.innerHTML = String(h`${tabs.map(function (t) {
      var on = st.tab === t[0];
      return h`<button type="button" role="tab" aria-selected="${on ? 'true' : 'false'}" data-action="set-tab" data-tab="${t[0]}"
        style="padding:9px 15px;background:transparent;border:none;white-space:nowrap;border-bottom:2px solid ${on ? 'var(--cyan)' : 'transparent'};color:${on ? 'var(--cyan)' : 'var(--text-300)'};cursor:pointer;font-size:12.5px;font-weight:${on ? 600 : 500};margin-bottom:-1px">${t[1]}</button>`;
    })}`);
  }
  function renderHeader() {
    var node = el.querySelector('[data-driver-alert]');
    if (!node) return;
    var drv = drivers();
    var poor = drv.filter(function (d) { return d._status === 'poor'; }).length;
    node.innerHTML = (st.tab === 'analisis' && poor > 0) ? String(h`<div style="display:flex;align-items:center;gap:8px;background:var(--down-dim);border:1px solid rgba(255,45,85,.2);border-radius:var(--radius);padding:8px 14px">
      ${App.icon('AlertTriangle', 14, { style: 'color:var(--down)' })}
      <span style="font-size:12.5px;color:var(--down);font-weight:500">${poor} pengemudi perlu tindakan segera</span>
    </div>`) : '';
  }
  function renderBody() {
    if (st.tab === 'konfigurasi') renderKonfigurasi(); else renderAnalisis();
    renderHeader();
  }
  function setTab(t) {
    st.tab = t;
    if (t === 'konfigurasi' && !st.cfgForm) { st.cfgForm = st.cfg; st.cfgSaved = st.cfg; }
    renderTabBar();
    renderBody();
  }
  function cfgToast(msg, ms) {
    st.cfgToast = msg;
    if (st.cfgToastTimer) clearTimeout(st.cfgToastTimer);
    st.cfgToastTimer = setTimeout(function () { st.cfgToast = ''; if (!st.disposed) renderKonfigurasi(); }, ms);
  }
  function cfgSave() {
    var errors = cfgErrors(st.cfgForm);
    if (Object.keys(errors).length) return;
    DS.saveScoring(tenantId, st.cfgForm);
    st.cfgSaved = st.cfgForm; st.cfg = st.cfgForm;
    cfgToast('Pengaturan tersimpan. Skor pada tab Analisis mengikuti nilai baru.', 3200);
    renderKonfigurasi(); renderHeader();
  }
  function cfgReset() {
    var c = DS.resetScoring(tenantId);
    st.cfgForm = c; st.cfgSaved = c; st.cfg = c;
    cfgToast('Dikembalikan ke nilai default.', 2600);
    renderKonfigurasi();
  }

  function onClick(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var a = t.getAttribute('data-action');
    if (a === 'set-tab') { setTab(t.getAttribute('data-tab')); return; }
    if (a === 'goto-config') { setTab('konfigurasi'); return; }
    if (a === 'set-filter') { st.filter = t.getAttribute('data-filter'); renderAnalisis(); return; }
    if (a === 'toggle-filter') {
      var f = t.getAttribute('data-filter');
      st.filter = st.filter === f ? 'all' : f;
      renderAnalisis();
      return;
    }
    if (a === 'select-driver') {
      var uuid = t.getAttribute('data-uuid');
      if (st.sel && String(st.sel._uuid) === String(uuid)) st.sel = null;
      else {
        var hit = null;
        (st.rows || []).forEach(function (d) { if (String(d._uuid) === String(uuid)) hit = d; });
        st.sel = hit;
      }
      renderAnalisis();
      return;
    }
    if (a === 'cfg-save') { cfgSave(); return; }
    if (a === 'cfg-reset') { cfgReset(); }
  }
  function onKeydown(e) {
    if (st.disposed) return;
    var t = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var a = t.getAttribute('data-action');
    if (a !== 'toggle-filter' && a !== 'select-driver') return;
    e.preventDefault();
    onClick(e);
  }
  function onChange(e) {
    if (st.disposed) return;
    var t = e.target;
    if (!st.cfgForm || !t.hasAttribute || !t.hasAttribute('data-cfg-field')) return;
    var k = t.getAttribute('data-cfg-field');
    st.cfgForm[k] = t.value === '' ? '' : Number(t.value);
    renderKonfigurasi();
    var back = el.querySelector('[data-cfg-field="' + k + '"]');
    if (back) { back.focus(); var v = back.value.length; try { back.setSelectionRange(v, v); } catch (err2) { /* number input */ } }
  }

  st.cfg = DS.loadScoring(tenantId);
  el.innerHTML = String(h`<div>
    <div style="display:flex;gap:2px;border-bottom:1px solid var(--border-dim);margin-bottom:14px;overflow-x:auto" role="tablist" aria-label="Bagian halaman" data-driver-tabs></div>
    <div class="page-hdr" style="display:flex;align-items:flex-end;justify-content:space-between">
      <div>
        <h1 class="page-title">Driver Behaviour</h1>
        <div class="page-sub">Analisis perilaku berkendara dan skor keselamatan pengemudi</div>
      </div>
      <div style="display:flex;align-items:center;gap:10px">
        <div data-driver-alert style="display:flex"></div>
        <button type="button" class="btn-sm-outline" data-action="goto-config">${App.icon('SlidersHorizontal', 13)} Pengaturan Skor</button>
      </div>
    </div>
    <div data-driver-body></div>
  </div>`);
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', onKeydown);
  el.addEventListener('change', onChange);
  renderTabBar();
  renderBody();

  if (tenantId) {
    API.Drivers.list(tenantId).then(function (d) {
      if (st.disposed) return;
      st.rows = (d || []).map(fromDB);
      renderBody();
    }).catch(function (e) {
      if (st.disposed) return;
      st.err = e.message;
      renderBody();
    });
    API.getFinanceSettings(tenantId).then(function (s) {
      if (st.disposed) return;
      st.settings = s;
      if (st.tab === 'analisis') renderAnalisis();
    }).catch(function () { /* settings optional */ });
  }

  return function () {
    st.disposed = true;
    el.removeEventListener('click', onClick);
    el.removeEventListener('keydown', onKeydown);
    el.removeEventListener('change', onChange);
    if (st.cfgToastTimer) clearTimeout(st.cfgToastTimer);
  };
});
