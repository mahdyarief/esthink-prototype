// Okupansi & Utilitas Live — port of HEAD:src/screens/esthink/expansion/Building.jsx (BldOccupancyLive)
// Lib: lib/esthinkExpansion.js. Helper: _expansion-shared.js.
// Package O: zona + sumber utama tunggal per zona, ambang & jadwal pemborosan
// (estimasi kWh, tanpa aktuasi), footfall, sinyal staf agregat, kapasitas atrium.
// Semua nilai adalah simulasi lokal; state reset saat halaman dibuka ulang.
App.page('esthink-x-bld-live', async function (el, ctx) {
  var h = App.h, ui = App.ui;
  await App.load('js/pages/esthink/_expansion-shared.js');
  var shared = window.ExpansionShared, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  var IEQ = { co2: 1000, tmin: 20, tmax: 26, rhmin: 40, rhmax: 60 };
  function ieqBad(f) { return f.co2 > IEQ.co2 || f.temp < IEQ.tmin || f.temp > IEQ.tmax || f.rh < IEQ.rhmin || f.rh > IEQ.rhmax; }

  // Simulasi meter per zona: satu sumber utama terpilih per zona (FR-O01, FR-O04).
  var SOURCES = [
    { name: 'Meter PLN utama', share: 0.78 },
    { name: 'Sub-meter zona', share: 0.17 },
    { name: 'Genset (cadangan)', share: 0.05 }
  ];
  var FOOTFALL = [18420, 12980, 8640, 1210, 140]; // kunjungan hari ini per zona (simulasi)
  var STAFF = [86, 64, 42, 18, 0];                 // staf hadir agregat per zona (simulasi, FR-O12)
  var COVERAGE = [98, 96, 94, 91, 88];             // cakupan meter valid % (simulasi, FR-O15)
  var NOW = '16:20'; // waktu simulasi untuk uji jadwal

  var st = {
    zone: 'all',
    primary: {}, thr: {}, parkCap: {},
    schedStart: '10:00', schedEnd: '22:00', excludePrecool: true,
    atriumCap: 900, atriumNow: 612,
    bmsProto: 'BACnet/IP', bmsZone: '', bmsMsg: null,
    aggIn: '', aggOut: '', aggMsg: null,
    wasteDur: '30', wasteMsg: null,
    ieqCo2: '1000', ieqTemp: '26', ieqMsg: null,
    footArea: 'Atrium', footN: '', footMsg: null,
    staffZone: '', staffFunc: 'Security', staffN: '', staffMsg: null,
    ruleName: 'HVAC aktif saat okupansi rendah', ruleThr: '15', ruleStart: '10:00', ruleEnd: '22:00', ruleDur: '30', ruleMsg: null,
    parkB1: '400', atriumForm: '900', capMsg: null
  };
  X.BLD_FLOORS.forEach(function (f) { st.primary[f.floor] = 0; st.thr[f.floor] = 15; });
  X.BLD_PARKING.forEach(function (p) { st.parkCap[p.area] = p.cap; });

  function pctOf(a, b) { return b > 0 ? X.pct(a / b * 100) : 'N/A'; }
  // Persistensi konfigurasi terbatas tenant/user (Free Use). Hanya nilai
  // konfigurasi simulasi (mapping zona, ambang, rule, kapasitas); tanpa
  // data pribadi. Di mode scenario storage adalah in-memory terisolasi.
  var LSKEY = null, LSOK = false, savedCfg = null;
  function lsInit(ctx) {
    var tenant = (ctx && (ctx.tenantId || ctx.tenantName)) || null;
    var user = (ctx && ctx.state && ctx.state.auth && ctx.state.auth.email) || null;
    if (!tenant || !user) { LSKEY = null; LSOK = false; return; }
    LSKEY = 'esthink:bld-gap:' + encodeURIComponent(String(tenant)) + ':' + encodeURIComponent(String(user)) + ':live:v1';
    try { LSOK = !!window.localStorage; } catch (e) { LSOK = false; }
    // Ganti identitas: reset konfigurasi sesi ke default sebelum muat milik user baru.
    var idKey = String(tenant) + '|' + String(user);
    if (window.__ETBldGapIdLive && window.__ETBldGapIdLive !== idKey) {
      st.bmsProto = 'BACnet/IP'; st.bmsZone = ''; st.ruleName = 'HVAC aktif saat okupansi rendah'; st.ruleThr = '15'; st.ruleStart = '10:00'; st.ruleEnd = '22:00'; st.ruleDur = '30'; st.ieqCo2 = '1000'; st.ieqTemp = '26'; st.wasteDur = '30'; st.schedStart = '10:00'; st.schedEnd = '22:00';
    }
    window.__ETBldGapIdLive = idKey;
  }
  function lsLoad() {
    if (!LSOK || !LSKEY) return null;
    try { var raw = window.localStorage.getItem(LSKEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function lsSave(extra) {
    if (!LSOK || !LSKEY) return false;
    try {
      window.localStorage.setItem(LSKEY, JSON.stringify(Object.assign({
        bmsProto: st.bmsProto, bmsZone: st.bmsZone, ruleName: st.ruleName,
        ruleThr: st.ruleThr, ruleStart: st.ruleStart, ruleEnd: st.ruleEnd, ruleDur: st.ruleDur,
        ieqCo2: st.ieqCo2, ieqTemp: st.ieqTemp, wasteDur: st.wasteDur,
        thr: st.thr, schedStart: st.schedStart, schedEnd: st.schedEnd, excludePrecool: st.excludePrecool,
        parkCap: st.parkCap, atriumCap: st.atriumCap, savedAt: 'simulasi-lokal'
      }, extra || {})));
      return true;
    } catch (e) { return false; }
  }
  function lsApply(d) {
    if (!d) return;
    ['bmsProto', 'bmsZone', 'ruleName', 'ruleThr', 'ruleStart', 'ruleEnd', 'ruleDur', 'ieqCo2', 'ieqTemp', 'wasteDur', 'schedStart', 'schedEnd'].forEach(function (k) { if (typeof d[k] === 'string' || typeof d[k] === 'number') st[k] = String(d[k]); });
    if (typeof d.thr === 'object' && d.thr) for (var k2 in d.thr) if (st.thr.hasOwnProperty(k2)) st.thr[k2] = d.thr[k2];
    if (typeof d.excludePrecool === 'boolean') st.excludePrecool = d.excludePrecool;
    if (d.parkCap && typeof d.parkCap === 'object') for (var k3 in d.parkCap) st.parkCap[k3] = d.parkCap[k3];
    if (typeof d.atriumCap === 'number') st.atriumCap = d.atriumCap;
  }
  lsInit(ctx); savedCfg = lsLoad(); lsApply(savedCfg);
  function srcKwh(f) { var s = SOURCES[st.primary[f.floor] || 0]; return Math.round(f.kwh * s.share); }
  function wasteEst(f, idx) {
    var thr = Number(st.thr[f.floor]) || 0;
    var occP = f.cap > 0 ? f.occ / f.cap * 100 : 0;
    if (!thr || occP >= thr || f.hvac !== 'ON') return 0;
    if (st.excludePrecool && NOW < st.schedStart) return 0; // jendela pre-cooling dikecualikan
    if (NOW < st.schedStart || NOW > st.schedEnd) return 0; // di luar jadwal operasional simulasi
    return Math.round(f.kwh * (1 - occP / thr));
  }

  function render() {
    if (disposed) return;
    var zones = st.zone === 'all' ? X.BLD_FLOORS : X.BLD_FLOORS.filter(function (f) { return f.floor === st.zone; });
    var occ = zones.reduce(function (a, f) { return a + f.occ; }, 0);
    var cap = zones.reduce(function (a, f) { return a + f.cap; }, 0);
    var foot = zones.reduce(function (a, f, i) { return a + (FOOTFALL[X.BLD_FLOORS.indexOf(f)] || 0); }, 0);
    var staffN = zones.reduce(function (a, f) { return a + (STAFF[X.BLD_FLOORS.indexOf(f)] || 0); }, 0);
    var waste = zones.reduce(function (a, f, i) { return a + wasteEst(f, i); }, 0);
    var cars = X.BLD_PARKING.filter(function (p) { return p.area.indexOf('Motor') === -1; });
    var pUsed = cars.reduce(function (a, p) { return a + p.used; }, 0);
    var pCap = cars.reduce(function (a, p) { return a + (Number(st.parkCap[p.area]) || 0); }, 0);
    var alerts = zones.map(function (f, i) { return { f: f, est: wasteEst(f, i) }; }).filter(function (a) { return a.est > 0; });
    var atriumBad = st.atriumCap > 0 && st.atriumNow > st.atriumCap;

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Status HVAC/dibaca dari BMS secara <b>read-only</b>: halaman ini hanya menampilkan estimasi kWh terbuang — tidak mengubah setpoint, jadwal, atau aktuasi apa pun (FR-O06). Hanya agregat jumlah; ID kartu dan plat nomor tidak disimpan (FR-O02). Semua angka contoh adalah simulasi lokal.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Okupansi gedung', value: X.num(occ), sub: pctOf(occ, cap) + ' dari kapasitas', icon: 'Users', freshnessSec: 30 })}
        ${ui.kpiCard({ label: 'Lantai IEQ di luar ambang', value: String(zones.filter(ieqBad).length), sub: 'CO₂ ≤ 1000 ppm · suhu 20–26°C', tone: 'warn', icon: 'Wind' })}
        ${ui.kpiCard({ label: 'Footfall hari ini', value: X.num(foot), sub: st.zone === 'all' ? 'seluruh zona (simulasi)' : st.zone, icon: 'Footprints' })}
        ${ui.kpiCard({ label: 'Estimasi kWh terbuang', value: X.num(waste) + ' kWh', sub: 'okupansi di bawah ambang · HVAC ON', tone: waste ? 'warn' : 'up', icon: 'Zap' })}
        ${ui.kpiCard({ label: 'Utilisasi parkir mobil', value: pctOf(pUsed, pCap), sub: X.num(pUsed) + ' / ' + X.num(pCap) + ' slot', icon: 'Car' })}
        ${ui.kpiCard({ label: 'Atrium saat ini', value: st.atriumCap > 0 ? X.num(st.atriumNow) + ' / ' + X.num(st.atriumCap) : 'N/A', sub: st.atriumCap > 0 ? pctOf(st.atriumNow, st.atriumCap) + ' dari kapasitas atrium' : 'kapasitas atrium wajib dikonfigurasi (FR-O14)', tone: atriumBad ? 'down' : 'cyan', icon: 'Users' })}
      </div>

      ${ui.sectionCard({ title: 'Simulasi konektor BMS read-only (FR-O01)', sub: 'Pilih protokol dan zona/service point lalu Terapkan mapping. Simulasi lokal: tidak ada koneksi nyata, tidak ada aktuasi, hanya baca status.', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Protokol', span: 1, control: h`<select class="select" data-ob-bms-proto aria-label="Protokol BMS"><option value="BACnet/IP"${st.bmsProto === 'BACnet/IP' ? ' selected' : ''}>BACnet/IP</option><option value="Modbus"${st.bmsProto === 'Modbus' ? ' selected' : ''}>Modbus</option><option value="MQTT"${st.bmsProto === 'MQTT' ? ' selected' : ''}>MQTT</option></select>` })}
          ${ui.field({ label: 'Zone / Service Point', span: 1, control: h`<select class="select" data-ob-bms-zone aria-label="Zone service point"><option value="">Pilih zona</option>${X.BLD_FLOORS.map(function (f) { return h`<option value="${f.floor}"${st.bmsZone === f.floor ? ' selected' : ''}>${f.floor}</option>`; })}</select>` })}
        </div>
        <button type="button" class="btn-sm" data-ob-bms-apply style="margin-top:8px">Terapkan mapping (simulasi)</button>
        <button type="button" class="btn-sm-outline" data-ob-bms-read style="margin-top:8px;margin-left:8px">Baca status (read-only, simulasi)</button>
        ${st.bmsMsg ? h`<div role="status" data-ob-bms-msg style="margin-top:10px;font-size:12.5px">${st.bmsMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Simulasi agregat turnstile & parkir (FR-O02)', sub: 'Hanya count agregat masuk/keluar. ID kartu dan plat nomor tidak diterima dan tidak disimpan.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Count masuk (agregat)', span: 1, control: h`<input type="number" min="0" class="input" data-ob-agg-in aria-label="Count masuk agregat" value="${st.aggIn}">` })}
          ${ui.field({ label: 'Count keluar (agregat)', span: 1, control: h`<input type="number" min="0" class="input" data-ob-agg-out aria-label="Count keluar agregat" value="${st.aggOut}">` })}
        </div>
        <button type="button" class="btn-sm" data-ob-agg-apply style="margin-top:8px">Simpan count agregat (simulasi)</button>
        <button type="button" class="btn-sm-outline" data-ob-agg-read style="margin-top:8px;margin-left:8px">Baca ringkasan agregat (simulasi)</button>
        ${st.aggMsg ? h`<div role="status" data-ob-agg-msg style="margin-top:10px;font-size:12.5px">${st.aggMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Uji durasi pemborosan energi (FR-O06)', sub: 'Alert hanya bila HVAC aktif saat okupansi di bawah ambang selama durasi minimum. Tanpa auto-actuation.', style: 'margin-top:14px', body: h`
        ${ui.field({ label: 'Durasi minimum (menit)', span: 1, control: h`<input type="number" min="1" class="input" data-ob-waste-dur aria-label="Durasi minimum menit" value="${st.wasteDur}">` })}
        <button type="button" class="btn-sm" data-ob-waste-run style="margin-top:8px">Jalankan uji durasi (simulasi)</button>
        ${st.wasteMsg ? h`<div role="status" data-ob-waste-msg style="margin-top:10px;font-size:12.5px">${st.wasteMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Uji footfall per area (FR-O09)', sub: 'Footfall adalah indikator aktivitas, bukan atribusi penjualan tenant.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Area', span: 1, control: h`<select class="select" data-ob-foot-area aria-label="Area footfall"><option value="Atrium"${st.footArea === 'Atrium' ? ' selected' : ''}>Atrium</option><option value="Tenant"${st.footArea === 'Tenant' ? ' selected' : ''}>Tenant</option></select>` })}
          ${ui.field({ label: 'Footfall hari ini', span: 1, control: h`<input type="number" min="0" class="input" data-ob-foot-n aria-label="Footfall" value="${st.footN}">` })}
        </div>
        <button type="button" class="btn-sm" data-ob-foot-apply style="margin-top:8px">Terapkan footfall (simulasi)</button>
        ${st.footMsg ? h`<div role="status" data-ob-foot-msg style="margin-top:10px;font-size:12.5px">${st.footMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Simpan rule library default Building (FR-O10)', sub: 'Threshold per zona dan jadwal operasional. Simulasi lokal; tidak mengirim aktuasi.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Nama rule', span: 1, control: h`<input type="text" class="input" data-ob-rule-name aria-label="Nama rule" value="${st.ruleName}">` })}
          ${ui.field({ label: 'Threshold okupansi (%)', span: 1, control: h`<input type="number" min="0" max="100" class="input" data-ob-rule-thr aria-label="Threshold rule" value="${st.ruleThr}">` })}
          ${ui.field({ label: 'Mulai', span: 1, control: h`<input type="time" class="input" data-ob-rule-start aria-label="Rule mulai" value="${st.ruleStart}">` })}
          ${ui.field({ label: 'Selesai', span: 1, control: h`<input type="time" class="input" data-ob-rule-end aria-label="Rule selesai" value="${st.ruleEnd}">` })}
          ${ui.field({ label: 'Durasi minimum (menit)', span: 1, control: h`<input type="number" min="1" class="input" data-ob-rule-dur aria-label="Durasi rule" value="${st.ruleDur}">` })}
        </div>
        <button type="button" class="btn-sm" data-ob-rule-save style="margin-top:8px">Simpan rule (simulasi)</button>
        ${st.ruleMsg ? h`<div role="status" data-ob-rule-msg style="margin-top:10px;font-size:12.5px">${st.ruleMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Uji ambang IEQ (FR-O11)', sub: 'Default merujuk ASHRAE 62.1 [Rekomendasi AI]: CO2 1000 ppm, suhu maks 26°C. Ambang dapat diubah.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Ambang CO2 (ppm)', span: 1, control: h`<input type="number" min="1" class="input" data-ob-ieq-co2 aria-label="Ambang CO2" value="${st.ieqCo2}">` })}
          ${ui.field({ label: 'Ambang suhu maks (°C)', span: 1, control: h`<input type="number" min="1" class="input" data-ob-ieq-temp aria-label="Ambang suhu" value="${st.ieqTemp}">` })}
        </div>
        <button type="button" class="btn-sm" data-ob-ieq-apply style="margin-top:8px">Terapkan ambang IEQ (simulasi)</button>
        ${st.ieqMsg ? h`<div role="status" data-ob-ieq-msg style="margin-top:10px;font-size:12.5px">${st.ieqMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Simpan sinyal staf agregat (FR-O12)', sub: 'Security/cleaning per zona untuk penempatan layanan. Bukan penilaian individu.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Zona', span: 1, control: h`<select class="select" data-ob-staff-zone aria-label="Zona staf"><option value="">Pilih zona</option>${X.BLD_FLOORS.map(function (f) { return h`<option value="${f.floor}"${st.staffZone === f.floor ? ' selected' : ''}>${f.floor}</option>`; })}</select>` })}
          ${ui.field({ label: 'Fungsi', span: 1, control: h`<select class="select" data-ob-staff-func aria-label="Fungsi staf"><option value="Security"${st.staffFunc === 'Security' ? ' selected' : ''}>Security</option><option value="Cleaning"${st.staffFunc === 'Cleaning' ? ' selected' : ''}>Cleaning</option></select>` })}
          ${ui.field({ label: 'Jumlah staf agregat', span: 1, control: h`<input type="number" min="1" class="input" data-ob-staff-n aria-label="Jumlah staf" value="${st.staffN}">` })}
        </div>
        <button type="button" class="btn-sm" data-ob-staff-apply style="margin-top:8px">Simpan sinyal staf (simulasi)</button>
        ${st.staffMsg ? h`<div role="status" data-ob-staff-msg style="margin-top:10px;font-size:12.5px">${st.staffMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Konfigurasi kapasitas parkir & atrium (FR-O14)', sub: 'Kapasitas slot/area wajib dikonfigurasi. Kosong atau 0 membuat indikator N/A.', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Kapasitas Basement B1 (slot)', span: 1, control: h`<input type="number" min="0" class="input" data-ob-park-b1 aria-label="Kapasitas B1" value="${st.parkB1}">` })}
          ${ui.field({ label: 'Kapasitas atrium (orang)', span: 1, control: h`<input type="number" min="0" class="input" data-ob-atrium-form aria-label="Kapasitas atrium formulir" value="${st.atriumForm}">` })}
        </div>
        <button type="button" class="btn-sm" data-ob-cap-apply style="margin-top:8px">Terapkan kapasitas (simulasi)</button>
        ${st.capMsg ? h`<div role="status" data-ob-cap-msg style="margin-top:10px;font-size:12.5px">${st.capMsg}</div>` : ''}` })}

      ${ui.sectionCard({ title: 'Zona, sumber utama, ambang & jadwal', sub: 'Satu sumber utama per zona — total hanya menjumlah sumber utama, tanpa hitung ganda (FR-O04). Ambang per zona (FR-O10). Perubahan hanya simulasi lokal.', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px">
          ${ui.field({ label: 'Zona', span: 1, control: h`<select class="select" data-ob-zone aria-label="Pilih zona">${h`<option value="all"${st.zone === 'all' ? ' selected' : ''}>Semua zona</option>`}${X.BLD_FLOORS.map(function (f) { return h`<option value="${f.floor}"${st.zone === f.floor ? ' selected' : ''}>${f.floor}</option>`; })}</select>` })}
          ${ui.field({ label: 'Sumber utama tunggal', span: 1, hint: 'berlaku per zona terpilih (atau semua zona)', control: h`<select class="select" data-ob-source aria-label="Pilih sumber utama">${SOURCES.map(function (s, i) { return h`<option value="${i}"${(st.primary[st.zone] || 0) === i ? ' selected' : ''}>${s.name}</option>`; })}</select>` })}
          ${ui.field({ label: 'Ambang okupansi rendah (%)', span: 1, hint: 'di bawah ini + HVAC ON → estimasi pemborosan', control: h`<input type="number" min="0" max="100" class="input" data-ob-thr aria-label="Ambang okupansi persen" value="${st.zone === 'all' ? 15 : st.thr[st.zone]}">` })}
          ${ui.field({ label: 'Jadwal operasional mulai', span: 1, control: h`<input type="time" class="input" data-ob-sched-start aria-label="Jadwal operasional mulai" value="${st.schedStart}">` })}
          ${ui.field({ label: 'Jadwal operasional selesai', span: 1, control: h`<input type="time" class="input" data-ob-sched-end aria-label="Jadwal operasional selesai" value="${st.schedEnd}">` })}
          ${ui.field({ label: 'Kecualikan jendela pre-cooling', span: 1, control: h`<input type="checkbox" data-ob-precool aria-label="Kecualikan jendela pre-cooling"${st.excludePrecool ? ' checked' : ''} style="width:18px;height:18px;margin-top:6px">` })}
          ${ui.field({ label: 'Kapasitas atrium (orang)', span: 1, hint: 'kosongkan/0 → indikator N/A', control: h`<input type="number" min="0" class="input" data-ob-atrium-cap aria-label="Kapasitas atrium" value="${st.atriumCap || ''}">` })}
          ${ui.field({ label: 'Pengunjung atrium saat ini', span: 1, control: h`<input type="number" min="0" class="input" data-ob-atrium-now aria-label="Pengunjung atrium saat ini" value="${st.atriumNow}">` })}
        </div>
        <div style="font-size:11.5px;color:var(--text-300)">Waktu simulasi sekarang: <b style="color:var(--text-100)">${NOW}</b> · rumus estimasi pemborosan: kWh zona × (1 − okupansi% ÷ ambang%) bila okupansi% &lt; ambang dan HVAC ON dalam jadwal operasional.</div>` })}

      ${ui.sectionCard({ title: 'Alert pemborosan (tanpa aktuasi)', sub: 'Estimasi kWh terbuang untuk ditindaklanjuti petugas BMS secara manual — ESTHINK tidak menjalankan aksi kontrol.', style: 'margin-top:14px', body: alerts.length ? h`<div style="display:grid;gap:8px">${alerts.map(function (a) { return h`<div role="alert" style="display:flex;gap:10px;align-items:center;border:1px solid var(--border-base);border-left:3px solid var(--warn);border-radius:6px;padding:10px 14px;font-size:12.5px">${App.icon('Zap', 15, { style: 'color:var(--warn);flex-shrink:0' })}<span><b>${a.f.floor}</b> — estimasi <b>${X.num(a.est)} kWh</b> terbuang (okupansi ${pctOf(a.f.occ, a.f.cap)}, ambang ${st.thr[a.f.floor]}%, HVAC ON, jadwal ${st.schedStart}–${st.schedEnd}). Periksa jadwal BMS secara manual.</span></div>`; })}</div>` : ui.emptyState({ title: 'Tidak ada alert pemborosan', hint: 'Tidak ada zona dengan okupansi di bawah ambang saat HVAC aktif dalam jadwal simulasi.' }) })}

      ${ui.sectionCard({ title: 'Konsumsi & sinyal per zona', sub: 'Meter ter-mapping per Zone/Service Point; kWh hanya dari sumber utama terpilih (FR-O01). Sinyal staf agregat zona untuk penempatan layanan — bukan penilaian individu (FR-O12).', style: 'margin-top:14px', body: h`
        <table class="table"><thead><tr><th>Zona</th><th>Sumber utama</th><th style="text-align:right">kWh (sumber utama)</th><th style="text-align:right">EUI zona</th><th style="text-align:right">Footfall hari ini</th><th style="text-align:right">Sinyal staf agregat</th><th>Kualitas data</th></tr></thead>
        <tbody>${zones.map(function (f) {
          var i = X.BLD_FLOORS.indexOf(f), s = SOURCES[st.primary[f.floor] || 0];
          var staffRatio = f.occ > 0 ? (STAFF[i] / f.occ * 100).toFixed(1).replace('.', ',') + ' per 100 orang' : 'N/A (okupansi 0)';
          return h`<tr><td><b>${f.floor}</b><div style="font-size:10.5px;color:var(--text-300)">HVAC ${f.hvac} · area ${f.m2 > 0 ? X.num(f.m2) + ' m²' : 'belum dikonfigurasi'}</div></td>
            <td>${s.name}<div style="font-size:10.5px;color:var(--text-300)">meter ${i + 1} ter-mapping ke zona ini</div></td>
            <td style="text-align:right;font-family:var(--font-mono)">${X.num(srcKwh(f))}</td>
            <td style="text-align:right;font-family:var(--font-mono)">${f.m2 > 0 ? (srcKwh(f) / f.m2).toFixed(2).replace('.', ',') + ' kWh/m²' : 'N/A'}</td>
            <td style="text-align:right;font-family:var(--font-mono)">${X.num(FOOTFALL[i])}</td>
            <td style="text-align:right">${X.num(STAFF[i])} orang<div style="font-size:10.5px;color:var(--text-300)">${staffRatio}</div></td>
            <td><span class="badge ${COVERAGE[i] >= 95 ? 'badge-up' : 'badge-warn'}">${COVERAGE[i]}% meter valid</span><div style="font-size:10.5px;color:var(--text-300);margin-top:3px">IEQ ${ieqBad(f) ? 'di luar ambang' : 'dalam ambang'}</div></td></tr>`;
        })}</tbody></table>
        <div style="font-size:11px;color:var(--text-300);margin-top:8px">Total gedung dari sumber utama zona terpilih: <b style="color:var(--text-100)">${X.num(zones.reduce(function (a, f) { return a + srcKwh(f); }, 0))} kWh</b> · Formula EUI: kWh sumber utama ÷ m² terkondisi; area wajib dikonfigurasi, penyebut kosong → N/A (FR-O05).</div>` })}

      ${ui.sectionCard({ title: 'Kondisi per lantai', sub: 'Okupansi dari turnstile/Vision, HVAC dan IEQ dari BMS', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px">
          ${zones.map(function (f) {
            var bad = ieqBad(f), p = f.cap > 0 ? f.occ / f.cap * 100 : 0;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${bad ? 'var(--warn)' : 'var(--up)'}">
              <div style="display:flex;justify-content:space-between"><span style="font-size:12.5px;font-weight:600">${f.floor}</span><span style="font-size:10px;font-weight:700;color:${f.hvac === 'ON' ? 'var(--up)' : 'var(--text-300)'}">HVAC ${f.hvac}</span></div>
              <div style="font-family:var(--font-mono);font-size:20px;font-weight:700;margin-top:6px">${X.num(f.occ)}<span style="font-size:12px;color:var(--text-300)"> / ${X.num(f.cap)}</span></div>
              <div style="height:6px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;margin:6px 0"><div style="width:${Math.min(100, p)}%;height:100%;background:var(--cyan)"></div></div>
              <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-300)">
                <span style="color:${f.co2 > IEQ.co2 ? 'var(--down)' : ''}">CO₂ ${f.co2}</span>
                <span style="color:${f.temp > IEQ.tmax || f.temp < IEQ.tmin ? 'var(--down)' : ''}">${String(f.temp).replace('.', ',')}°C</span>
                <span style="color:${f.rh > IEQ.rhmax || f.rh < IEQ.rhmin ? 'var(--down)' : ''}">RH ${f.rh}%</span>
              </div>
            </div>`;
          })}
        </div>` })}

      ${ui.sectionCard({ title: 'Parkir (agregat saja)', sub: 'Kendaraan terparkir ÷ kapasitas slot. Kapasitas wajib dikonfigurasi; kosongkan → N/A (FR-O14). ID kartu/plat tidak disimpan.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px">
          ${X.BLD_PARKING.map(function (p) {
            var c = Number(st.parkCap[p.area]) || 0, v = c > 0 ? p.used / c * 100 : 0;
            return h`<div style="display:grid;grid-template-columns:150px 1fr 110px 130px;gap:10px;align-items:center;font-size:12px">
              <span>${p.area}</span>
              <div style="height:8px;background:var(--bg-overlay);border-radius:4px;overflow:hidden"><div style="width:${Math.min(100, v)}%;height:100%;background:${v > 85 ? 'var(--warn)' : 'var(--cyan)'}"></div></div>
              <span style="font-family:var(--font-mono);text-align:right">${X.num(p.used)} / ${c > 0 ? X.num(c) : 'N/A'}</span>
              <label style="font-size:10.5px;color:var(--text-300)">Kapasitas slot<input type="number" min="0" class="input" data-ob-park-cap="${p.area}" aria-label="Kapasitas slot ${p.area}" value="${c || ''}" style="margin-top:2px"></label>
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Okupansi & Utilitas Live', domain: 'Building', subtitle: 'Okupansi per lantai, status HVAC, IEQ, dan parkir · Mall Kelapa Gading', actions: shared.studioButton('tpl-bld-okupansi'), body: body }));
  }

  function applyToZones(fn) { (st.zone === 'all' ? X.BLD_FLOORS : X.BLD_FLOORS.filter(function (f) { return f.floor === st.zone; })).forEach(fn); }
  function onChange(e) {
    var t = e.target, attr = function (n) { return t.getAttribute ? t.getAttribute(n) : null; };
    if (attr('data-ob-zone') != null) st.zone = t.value;
    else if (attr('data-ob-source') != null) applyToZones(function (f) { st.primary[f.floor] = Number(t.value) || 0; });
    else if (attr('data-ob-thr') != null) applyToZones(function (f) { st.thr[f.floor] = Math.max(0, Math.min(100, Number(t.value) || 0)); });
    else if (attr('data-ob-sched-start') != null) st.schedStart = t.value || '00:00';
    else if (attr('data-ob-sched-end') != null) st.schedEnd = t.value || '23:59';
    else if (attr('data-ob-precool') != null) st.excludePrecool = !!t.checked;
    else if (attr('data-ob-atrium-cap') != null) st.atriumCap = Math.max(0, Number(t.value) || 0);
    else if (attr('data-ob-atrium-now') != null) st.atriumNow = Math.max(0, Number(t.value) || 0);
    else if (attr('data-ob-park-cap') != null) st.parkCap[attr('data-ob-park-cap')] = Math.max(0, Number(t.value) || 0);
    else if (attr('data-ob-bms-proto') != null) st.bmsProto = t.value;
    else if (attr('data-ob-bms-zone') != null) st.bmsZone = t.value;
    else if (attr('data-ob-agg-in') != null) st.aggIn = t.value;
    else if (attr('data-ob-agg-out') != null) st.aggOut = t.value;
    else if (attr('data-ob-waste-dur') != null) st.wasteDur = t.value;
    else if (attr('data-ob-foot-area') != null) st.footArea = t.value;
    else if (attr('data-ob-foot-n') != null) st.footN = t.value;
    else if (attr('data-ob-rule-name') != null) st.ruleName = t.value;
    else if (attr('data-ob-rule-thr') != null) st.ruleThr = t.value;
    else if (attr('data-ob-rule-start') != null) st.ruleStart = t.value;
    else if (attr('data-ob-rule-end') != null) st.ruleEnd = t.value;
    else if (attr('data-ob-rule-dur') != null) st.ruleDur = t.value;
    else if (attr('data-ob-ieq-co2') != null) st.ieqCo2 = t.value;
    else if (attr('data-ob-ieq-temp') != null) st.ieqTemp = t.value;
    else if (attr('data-ob-staff-zone') != null) st.staffZone = t.value;
    else if (attr('data-ob-staff-func') != null) st.staffFunc = t.value;
    else if (attr('data-ob-staff-n') != null) st.staffN = t.value;
    else if (attr('data-ob-park-b1') != null) st.parkB1 = t.value;
    else if (attr('data-ob-atrium-form') != null) st.atriumForm = t.value;
    else return;
    var gapAttr = attr('data-ob-bms-proto') != null || attr('data-ob-bms-zone') != null || attr('data-ob-agg-in') != null || attr('data-ob-agg-out') != null || attr('data-ob-waste-dur') != null || attr('data-ob-foot-area') != null || attr('data-ob-foot-n') != null || attr('data-ob-rule-name') != null || attr('data-ob-rule-thr') != null || attr('data-ob-rule-start') != null || attr('data-ob-rule-end') != null || attr('data-ob-rule-dur') != null || attr('data-ob-ieq-co2') != null || attr('data-ob-ieq-temp') != null || attr('data-ob-staff-zone') != null || attr('data-ob-staff-func') != null || attr('data-ob-staff-n') != null || attr('data-ob-park-b1') != null || attr('data-ob-atrium-form') != null;
    if (gapAttr) return; // nilai tersimpan di state; render hanya saat tombol validasi diklik agar tombol tidak terganti saat blur
    render();
  }
  function onClick(e) {
    var go = function () { render(); };
    var btn = function (s) { return e.target.closest && e.target.closest(s); };
    if (btn('[data-ob-bms-apply]')) {
      st.bmsZone = (el.querySelector('[data-ob-bms-zone]') || {}).value || '';
      st.bmsProto = (el.querySelector('[data-ob-bms-proto]') || {}).value || st.bmsProto;
      if (!st.bmsZone) { st.bmsMsg = 'Pilih Zone/Service Point terlebih dahulu; mapping tidak disimpan.'; }
      else { var f = X.BLD_FLOORS.filter(function (x) { return x.floor === st.bmsZone; })[0]; var bmsSaved = lsSave(); st.bmsMsg = 'Meter ' + st.bmsProto + ' ter-mapping ke ' + st.bmsZone + ' (read-only): ' + (f ? srcKwh(f) : 0) + ' kWh, HVAC ' + (f ? f.hvac : '-') + ', CO2 ' + (f ? f.co2 : '-') + ' ppm. ' + (bmsSaved ? 'Mapping tersimpan untuk tenant/pengguna ini dan tetap ada sesudah reload Free Use.' : 'Simulasi lokal.') + ''; window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-bms-mapped' })); }
      go(); return;
    }
    if (btn('[data-ob-bms-read]')) {
      st.bmsZone = (el.querySelector('[data-ob-bms-zone]') || {}).value || '';
      if (!st.bmsZone) { st.bmsMsg = 'Pilih zona terlebih dahulu untuk membaca status.'; go(); return; }
      var f2 = X.BLD_FLOORS.filter(function (x) { return x.floor === st.bmsZone; })[0];
      st.bmsMsg = 'Status terbaca (read-only): ' + st.bmsZone + ' · HVAC ' + f2.hvac + ' · suhu ' + String(f2.temp).replace('.', ',') + '°C · CO2 ' + f2.co2 + ' ppm · kelembapan ' + f2.rh + '%.';
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-bms-read' })); go(); return;
    }
    if (btn('[data-ob-agg-apply]')) {
      if (!st.aggIn) st.aggIn = '1200'; if (!st.aggOut) st.aggOut = '980';
      var iN = Number(st.aggIn), oN = Number(st.aggOut);
      if (iN < 0 || oN < 0 || isNaN(iN) || isNaN(oN)) { st.aggMsg = 'Isi count masuk dan keluar agregat yang valid; ID kartu/plat tidak diterima.'; }
      else { st.aggMsg = 'Parameter tersimpan (simulasi): masuk ' + iN + ', keluar ' + oN + ', neto ' + (iN - oN) + '. Tanpa ID kartu atau plat nomor.'; window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-agg-saved' })); }
      go(); return;
    }
    if (btn('[data-ob-agg-read]')) {
      var i2 = Number(st.aggIn), o2 = Number(st.aggOut);
      if (!st.aggIn) st.aggIn = '1200'; if (!st.aggOut) st.aggOut = '980';
      st.aggMsg = 'Ringkasan agregat terbaca (simulasi): total masuk ' + i2 + ', keluar ' + o2 + ', okupansi neto ' + (i2 - o2) + ' orang. Tanpa ID kartu/plat.';
      window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-agg-read' })); go(); return;
    }
    if (btn('[data-ob-waste-run]')) {
      var dur = Number(st.wasteDur);
      var zonesW = X.BLD_FLOORS.filter(function (f) { return wasteEst(f, 0) > 0; });
      if (!dur || dur < 1) { st.wasteMsg = 'Durasi minimum harus 1 menit atau lebih; uji tidak dijalankan.'; }
      else if (!zonesW.length) { st.wasteMsg = 'Tidak ada zona di bawah ambang saat HVAC ON; tidak ada alert.'; }
      else { st.wasteMsg = 'Alert ' + dur + ' menit: ' + zonesW.map(function (f) { return f.floor + ' estimasi ' + wasteEst(f, 0) + ' kWh terbuang'; }).join('; ') + '. Tanpa auto-actuation; tindak lanjut manual.'; lsSave(); window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-waste-run' })); }
      go(); return;
    }
    if (btn('[data-ob-foot-apply]')) {
      if (!st.footN) { var fz = X.BLD_FLOORS.filter(function (f) { return f.floor === st.bmsZone; })[0]; st.footN = String((fz ? FOOTFALL[X.BLD_FLOORS.indexOf(fz)] : 0) || 18420); }
      var fn = Number(st.footN);
      if (fn < 0 || isNaN(fn)) { st.footMsg = 'Isi footfall yang valid sebelum menerapkan.'; }
      else { st.footMsg = 'Footfall ' + st.footArea + ': ' + X.num(fn) + ' pengunjung hari ini. Indikator aktivitas zona, bukan atribusi penjualan tenant.'; window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-foot-applied' })); }
      go(); return;
    }
    if (btn('[data-ob-rule-save]')) {
      var rt = Number(st.ruleThr), rd = Number(st.ruleDur);
      var okR = st.ruleName && rt >= 0 && rt <= 100 && rd >= 1 && st.ruleStart && st.ruleEnd && st.ruleStart < st.ruleEnd;
      if (!okR) { st.ruleMsg = 'Rule tidak valid: nama wajib, threshold 0-100, durasi min 1, dan jam selesai setelah mulai.'; }
      else { st.ruleMsg = 'Rule tersimpan (simulasi' + (lsSave() ? '; tetap ada sesudah reload Free Use untuk tenant/pengguna ini' : '') + '): ' + st.ruleName + ' · threshold ' + rt + '% · ' + st.ruleStart + '-' + st.ruleEnd + ' · min ' + rd + ' menit.'; window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-rule-saved' })); }
      go(); return;
    }
    if (btn('[data-ob-ieq-apply]')) {
      var c = Number(st.ieqCo2), tp = Number(st.ieqTemp);
      if (!c || c < 1 || !tp || tp < 1) { st.ieqMsg = 'Ambang CO2 dan suhu harus lebih dari 0; tidak diterapkan.'; }
      else { var bad = X.BLD_FLOORS.filter(function (f) { return f.co2 > c || f.temp > tp; }).length; st.ieqMsg = 'Ambang IEQ diterapkan (simulasi, acuan ASHRAE 62.1' + (lsSave() ? ', tersimpan untuk tenant/pengguna ini' : '') + '): CO2 ≤ ' + c + ' ppm, suhu ≤ ' + tp + '°C. Zona di luar ambang: ' + bad + '.'; window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-ieq-applied' })); }
      go(); return;
    }
    if (btn('[data-ob-staff-apply]')) {
      if (!st.staffZone) st.staffZone = (X.BLD_FLOORS[0] || {}).floor || '';
      if (!st.staffN) st.staffN = '86';
      var sn = Number(st.staffN);
      if (!st.staffZone || !sn || sn < 1) { st.staffMsg = 'Pilih zona dan isi jumlah staf agregat minimal 1; sinyal tidak disimpan.'; }
      else { st.staffMsg = 'Sinyal staf tersimpan (simulasi): ' + st.staffFunc + ' ' + st.staffZone + ' = ' + sn + ' orang agregat. Sinyal penempatan, bukan penilaian individu.'; window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-staff-saved' })); }
      go(); return;
    }
    if (btn('[data-ob-cap-apply]')) {
      var b1 = Number(st.parkB1), ac = Number(st.atriumForm);
      if (!st.parkB1 || b1 <= 0 || !st.atriumForm || ac <= 0) { st.capMsg = 'Kapasitas B1 dan atrium wajib lebih dari 0; indikator tetap N/A sampai dikonfigurasi.'; }
      else { st.parkCap['Basement B1'] = b1; st.atriumCap = ac; st.capMsg = 'Kapasitas diterapkan (simulasi' + (lsSave() ? ', tersimpan untuk tenant/pengguna ini' : '') + '): B1 ' + b1 + ' slot (' + X.pct(318 / b1 * 100) + ' terisi), atrium ' + ac + ' orang.'; window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-o-cap-applied' })); }
      go(); return;
    }
    var tpl = shared.studioTpl(e); if (tpl) { if (ctx.navigate) ctx.navigate('esthink-bi-dash', { open: tpl }); else App.navigate('esthink-bi-dash', { open: tpl }); }
  }
  el.addEventListener('click', onClick); el.addEventListener('change', onChange); render();
  return function () { disposed = true; el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); };
});
