// Manufacturing gap console (FR-N01..N17 sisa) — halaman baru, simulasi lokal.
// Semua aksi hanya membaca/memproses contoh simulasi di browser. Tidak ada
// perintah yang dikirim ke PLC/SCADA/MES/ERP. Hasil hilang saat halaman ditutup.
(function () {
  'use strict';
  var App = window.App, h = App.h, ui = App.ui, X = null, Xp = null, host = null;
  function defaultSTfn() {
    return {
      sp: '', mesMsg: '', mes: null,
      recon: false,
      secBlocked: '', secDone: false,
      evType: 'planned', evMsg: '', evAlert: false,
      relMachine: '', relMsg: '', rel: null,
      lostUnits: '', marginRp: '', costMsg: '', cost: null,
      fpyBase: '97', fpyThr: '2', fpyMin: '15', fpyNow: '94.8', fpyDur: '22', fpyMsg: '',
      ppeZone: '', ppeMsg: '', ppe: null,
      intrZone: '', intrMsg: '', intr: null, intrCount: 0,
      staffShift: 'Pagi', staffMsg: '', staff: null,
      cpuLine: '', cpuShift: 'Pagi', cpuMsg: '', cpu: null,
      stockThresh: '30', stockMsg: '', stockDone: false,
      bnLine: '', bnShift: 'Pagi', bnMsg: '', bn: null,
      ruleLine: 'Lini 3 — Labeling', ruleThr: '', ruleMsg: '', rules: [],
      benchCohort: '', benchMsg: '', bench: null
    };
  }
  var ST = defaultSTfn();
  var MES = {
    'Lini 1 — Filling': { state: 'RUN (berjalan)', counter: 4180, reject: 130, alarm: 'Tidak ada alarm aktif', latency: '4,2 dtk' },
    'Lini 2 — Capping': { state: 'IDLE (siaga)', counter: 2950, reject: 110, alarm: 'ALM-204 tunggu operator', latency: '5,1 dtk' },
    'Lini 3 — Labeling': { state: 'DOWN (berhenti)', counter: 1720, reject: 130, alarm: 'ALM-311 motor konveyor overheat', latency: '6,3 dtk' },
    'Lini 4 — Packing': { state: 'RUN (berjalan)', counter: 3610, reject: 70, alarm: 'Tidak ada alarm aktif', latency: '3,8 dtk' }
  };
  var UNITCOST = {
    'Lini 1 — Filling': { mat: [8200, 8000], lab: [2100, 2000], oh: [2150, 2000] },
    'Lini 2 — Capping': { mat: [7900, 8100], lab: [1950, 2100], oh: [1950, 2000] },
    'Lini 3 — Labeling': { mat: [9100, 8000], lab: [2400, 2100], oh: [2400, 2000] },
    'Lini 4 — Packing': { mat: [7800, 8000], lab: [1850, 1850], oh: [1950, 2000] }
  };
  var INVENTORY = [
    { cat: 'Bahan baku — resin', days: 42, dio: 21, turnover: '8,7x' },
    { cat: 'Bahan baku — tutup botol 600 ml', days: 35, dio: 14, turnover: '12,1x' },
    { cat: 'WIP — botol belum berlabel', days: 6, dio: 3, turnover: '61,0x' },
    { cat: 'Barang jadi — kemasan karton 24', days: 18, dio: 12, turnover: '15,2x' },
    { cat: 'Barang jadi — stok lambat SKU lama', days: 58, dio: 30, turnover: '3,1x' }
  ];
  var BENCH = [
    { plant: 'Cikarang (lini ini)', cohort: 'Minuman botol — Filling', oee: 71.2, fpy: 97.1 },
    { plant: 'Bekasi — Filling', cohort: 'Minuman botol — Filling', oee: 74.8, fpy: 97.6 },
    { plant: 'Karawang — Filling', cohort: 'Minuman botol — Filling', oee: 68.4, fpy: 96.8 },
    { plant: 'Surabaya — Filling', cohort: 'Minuman botol — Filling', oee: 72.9, fpy: 97.3 },
    { plant: 'Cikarang — Labeling', cohort: 'Minuman botol — Labeling', oee: 61.5, fpy: 93.0 }
  ];
  // App.h escapes interpolations (js/core/app.js escapeHtml); no local esc wrapper.
  function rp(n) { return 'Rp ' + Math.round(n).toLocaleString('id-ID'); }
  function num(v) { var n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : NaN; }
  function ok(ev) { window.dispatchEvent(new CustomEvent('et:success', { detail: ev })); }
  function optList(cur, list, ph) {
    return h`<option value=\"\">${ph}</option>${list.map(function (v) { return h`<option${cur === v ? ' selected' : ''}>${v}</option>`; })}`;
  }

  function render() {
    if (!host) return;
    var lines = X.MFG_LINES.map(function (l) { return l.line; });
    var mesRows = ST.mes ? h`
      <div style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;font-size:12.5px\" data-gap-mes-result>
        <div>Service Point: <strong>${ST.sp}</strong></div>
        <div>State terpetakan: <strong>${ST.mes.state}</strong></div>
        <div>Counter output: <strong>${X.num(ST.mes.counter)} unit</strong></div>
        <div>Reject: <strong>${ST.mes.reject} unit</strong></div>
        <div>Alarm aktif: <strong>${ST.mes.alarm}</strong></div>
        <div>Latensi ingestion P95: <strong>${ST.mes.latency}</strong> (target < 10 detik [Rekomendasi AI])</div>
      </div>` : '';
    var reconRows = ST.recon ? h`<div style=\"display:grid;gap:6px;font-size:12.5px;min-width:0\" data-gap-recon-result>
      ${X.MFG_LINES.map(function (l, i) {
        var delta = [0.2, -0.6, 1.8, -0.3][i];
        var erp = Math.round(l.output * (1 + delta / 100));
        var cocok = Math.abs(delta) <= 0.5;
        return h`<div style=\"display:flex;gap:10px;flex-wrap:wrap;align-items:center\" data-gap-recon-row=\"${l.line}\">
          <strong style=\"min-width:0;flex:1 1 140px\">${l.line}</strong><span>WO target ${X.num(l.target)} unit</span>
          <span>Counter MES ${X.num(l.output)}</span><span>Output ERP ${X.num(erp)}</span>
          <span>Selisih ${delta > 0 ? '+' : ''}${String(delta).replace('.', ',')}%</span>
          <span class=\"badge ${cocok ? 'badge-up' : 'badge-warn'}\">${cocok ? 'Cocok ≥ 99,5%' : 'Di bawah 99,5% — telusuri'}</span></div>`;
      })}
      <div style=\"color:var(--text-300)\">Ideal cycle time per lini dari work order ERP ditampilkan pada kartu lini contoh di halaman Status Lini. Rekonsiliasi ini contoh simulasi per shift.</div></div>` : '';
    var relBody = ST.rel ? (ST.rel.failures >= 3
      ? h`<div data-gap-rel-result style=\"font-size:12.5px\">${ST.relMachine}: <strong>MTBF ${(ST.rel.runH / ST.rel.failures).toFixed(1).replace('.', ',')} jam</strong> · <strong>MTTR ${(ST.rel.repairH / ST.rel.failures).toFixed(1).replace('.', ',')} jam</strong> dari ${ST.rel.failures} event kegagalan (≥ 3, sampel cukup).</div>`
      : h`<div data-gap-rel-result style=\"font-size:12.5px\">${ST.relMachine}: MTBF <strong>N/A</strong> · MTTR <strong>N/A</strong> · ${ST.rel.failures} event kegagalan — sampel tidak cukup (minimum 3 event).</div>`) : '';
    var ppeBody = ST.ppe ? h`<div data-gap-ppe-result style=\"font-size:12.5px\">Zona <strong>${ST.ppe.zone}</strong>: kepatuhan APD <strong>${X.pct(ST.ppe.ok / ST.ppe.valid * 100)}</strong> (${ST.ppe.ok} patuh dari ${ST.ppe.valid} observasi valid). Agregat zona dari metadata Vision — tanpa snapshot wajah, tanpa identitas pekerja.</div>` : '';
    var intrBody = ST.intr ? h`<div data-gap-intr-result style=\"display:grid;gap:6px;font-size:12.5px;min-width:0\">
      <div>Event intrusi zona bahaya: <strong>${ST.intrCount}</strong> kali pada filter ini · alert &lt; 1 menit sejak deteksi (contoh simulasi).</div>
      ${ST.intr.map(function (e) { return h`<div data-gap-intr-row><span class=\"badge badge-warn\">Intrusi</span> ${e}</div>`; })}
      <div style=\"color:var(--text-300)\">Bukti hanya zona, waktu, durasi, dan jumlah orang. Tidak ada snapshot wajah atau identitas tersimpan.</div></div>` : '';
    var staffBody = ST.staff ? h`<div data-gap-staff-result style=\"display:grid;gap:6px;font-size:12.5px;min-width:0\">
      ${ST.staff.map(function (r) { return h`<div data-gap-staff-row=\"${r.line}\" style=\"display:flex;gap:10px;flex-wrap:wrap\"><strong style=\"min-width:0;flex:1 1 140px\">${r.line}</strong><span>Output vs target ${r.pct}%</span><span>${r.ops}</span><span class=\"badge ${r.sig === 'Staf cukup' ? 'badge-up' : 'badge-warn'}\">${r.sig}</span></div>`; })}
      <div style=\"color:var(--text-300)\">Sinyal per lini terhadap output vs target shift ${ST.staffShift}. Bukan penilaian individu (NG-05).</div></div>` : '';
    var cpuBody = ST.cpu ? h`<div data-gap-cpu-result style=\"display:grid;gap:6px;font-size:12.5px;min-width:0\" data-gap-cpu-line=\"${ST.cpuLine}\">
      <div>Biaya per unit ${ST.cpuLine} · shift ${ST.cpuShift} · sumber ERP (contoh simulasi) · tersedia sebelum closing</div>
      ${[['Material', ST.cpu.mat], ['Labor', ST.cpu.lab], ['Overhead', ST.cpu.oh]].map(function (kv) {
        var v = kv[1][0] - kv[1][1], fav = v <= 0;
        return h`<div style=\"display:flex;gap:10px;flex-wrap:wrap\"><strong style=\"min-width:0;flex:0 1 90px\">${kv[0]}</strong><span>Aktual ${rp(kv[1][0])}</span><span>Standar ${rp(kv[1][1])}</span><span style=\"color:${fav ? 'var(--up)' : 'var(--down)'}\">${v > 0 ? '+' : v < 0 ? '−' : ''}${rp(Math.abs(v))}</span><span class=\"badge ${fav ? 'badge-up' : 'badge-warn'}\">${fav ? 'Favorable' : 'Unfavorable'}</span></div>`;
      })}
      <div>Total aktual <strong>${rp(ST.cpu.mat[0] + ST.cpu.lab[0] + ST.cpu.oh[0])}</strong> vs standar <strong>${rp(ST.cpu.mat[1] + ST.cpu.lab[1] + ST.cpu.oh[1])}</strong></div></div>` : '';
    var bnBody = ST.bn ? h`<div data-gap-bn-result style=\"font-size:12.5px\">Bottleneck shift ${ST.bnShift} pada <strong>${ST.bnLine}</strong>: stasiun <strong>${ST.bn.station}</strong> ditandai. Evidence: siklus aktual ${ST.bn.cycle} dari ideal (melewati takt), antrean WIP ${ST.bn.wip} unit, utilisasi ${ST.bn.util}%.</div>` : '';
    var benchBody = ST.bench ? h`<div data-gap-bench-result style=\"display:grid;gap:6px;font-size:12.5px;min-width:0\">
      <div>Cohort setara: <strong>${ST.benchCohort}</strong> (tipe proses &amp; produk sama)</div>
      ${ST.bench.map(function (r) { return h`<div data-gap-bench-row style=\"display:flex;gap:10px;flex-wrap:wrap\"><strong style=\"min-width:0;flex:1 1 140px\">${r.plant}</strong><span>OEE ${r.oee}%</span><span>FPY ${r.fpy}%</span>${r.plant.indexOf('lini ini') > -1 ? h`<span class=\"badge badge-warn\">Lini ini</span>` : ''}</div>`; })}</div>` : '';

    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Konsol simulasi Manufacturing (FR-N). Semua tombol hanya membaca dan menghitung contoh simulasi di browser ini. Tidak ada endpoint atau tombol yang mengirim perintah ke PLC/SCADA/MES/ERP. Hasil hilang saat halaman ditutup.' })}
      <style>
      .mfg-console{margin:0;min-width:0}
      .mfg-console-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:10px}
      .mfg-console .card{min-width:0;overflow:visible;gap:0 !important}
      .mfg-console .card section{padding:10px 12px !important;overflow-x:hidden !important;overflow-wrap:anywhere;word-break:break-word}
      .mfg-console .sect-lbl{font-family:var(--font-sans,system-ui,sans-serif);text-transform:none;font-size:14px;font-weight:700;line-height:1.35;letter-spacing:0;color:var(--text-100);white-space:normal;overflow-wrap:anywhere}
      .mfg-console .card header{padding:10px 12px;gap:8px}
      .mfg-console .card header>div{min-width:0}
      .mfg-console label{display:grid;gap:4px;font-size:12px;color:var(--text-200);min-width:0}
      .mfg-console .mfg-form{display:flex;flex-wrap:wrap;gap:8px;align-items:end}
      .mfg-console input,.mfg-console select,.mfg-console textarea{width:100% !important;max-width:100% !important;min-width:0;box-sizing:border-box}
      .mfg-console select{height:auto;padding-right:28px;text-overflow:ellipsis;max-width:100% !important}
      .mfg-console option{white-space:normal;word-break:break-word}
      .mfg-console button{width:100%;min-width:0;min-height:38px;height:auto;line-height:1.4;padding:9px 12px;font-size:13px;font-weight:600;white-space:normal;overflow-wrap:anywhere;justify-content:center}
      .mfg-console .mfg-form>button{grid-column:1/-1}
      .mfg-console [role="status"]:empty{display:none}
      .mfg-console .card>header{padding:14px 16px!important}
      .mfg-console .card>section{padding:16px!important}
      .mfg-console [role="status"],.mfg-console [data-gap-mes-result],.mfg-console [data-gap-recon-result],.mfg-console [data-gap-rel-result],.mfg-console [data-gap-ppe-result],.mfg-console [data-gap-intr-result],.mfg-console [data-gap-staff-result],.mfg-console [data-gap-cpu-result],.mfg-console [data-gap-bn-result],.mfg-console [data-gap-bench-result],.mfg-console [data-gap-stock-result],.mfg-console [data-gap-rule-saved]{min-width:0;overflow-wrap:anywhere;word-break:break-word}
      .mfg-console [data-gap-recon-row],.mfg-console [data-gap-staff-row],.mfg-console [data-gap-stock-row],.mfg-console [data-gap-bench-row]{min-width:0;gap:6px 10px}
      .mfg-console strong{overflow-wrap:anywhere;word-break:break-word}
      .mfg-console .mfg-state-full{display:block;font-size:11.5px;color:var(--text-300);margin-top:4px;overflow-wrap:anywhere;word-break:break-word}
      @media (max-width: 900px){.mfg-console-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media (max-width: 560px){.mfg-console-grid{grid-template-columns:1fr;gap:8px}}
      </style>
      <div class="mfg-console" style="margin-top:10px">
        <div class="mfg-console-grid">
      ${ui.sectionCard({ title: 'Konektor MES/SCADA/PLC read-only (FR-N01)', sub: 'Pilih Service Point untuk melihat status mesin, jumlah produksi, produk ditolak, dan alarm dari MES.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <label>Service Point<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-sp aria-label=\"Service Point\">${optList(ST.sp, lines, 'Pilih Service Point…')}</select></label>
          <div><button type=\"button\" class=\"btn-sm\" data-gap-poll>Segarkan data</button></div>
          <div role=\"status\" data-gap-mes-msg>${ST.mesMsg}</div>${mesRows}
        </div>` })}
      ${ui.sectionCard({ title: 'Konektor ERP Produksi & rekonsiliasi (FR-N02)', sub: 'Cocokkan perintah kerja, target produksi, dan waktu siklus ideal dari ERP dengan MES. Target kecocokan ≥ 99,5% per shift.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <button type=\"button\" class=\"btn-sm\" data-gap-recon-btn>Cocokkan data</button>
          ${reconRows}
        </div>` })}
      ${ui.sectionCard({ title: 'Read-only enforcement (FR-N11)', sub: 'Simulasikan perintah ke PLC untuk memastikan akses hanya baca. Perintah harus ditolak.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <button type=\"button\" class=\"btn-sm-outline\" data-gap-sec-try>Uji perintah PLC</button>
          <div role=\"status\" data-gap-sec-msg>${ST.secBlocked}</div>
          <button type=\"button\" class=\"btn-sm\" data-gap-sec-btn>Periksa keamanan</button>
          ${ST.secDone ? h`<div data-gap-sec-result>Uji selesai: 0 endpoint tulis ke PLC/SCADA · tombol perintah ditolak · mode gateway tetap <strong>read-only</strong> (ADR-31). Tidak ada perintah terkirim.</div>` : ''}
        </div>` })}
      ${ui.sectionCard({ title: 'Downtime tak terencana (FR-N03)', sub: 'Uji perubahan status mesin. Peringatan muncul dalam satu menit hanya untuk penghentian tak terencana.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <label>Jenis perubahan state<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-evtype aria-label=\"Jenis perubahan state\">
            <option value=\"planned\"${ST.evType === 'planned' ? ' selected' : ''}>Berhenti terencana — Lini 2 changeover 12.00–12.30</option>
            <option value=\"unplanned\"${ST.evType === 'unplanned' ? ' selected' : ''}>Unplanned DOWN — Lini 3 motor overheat</option>
          </select></label>
          <div class=\"mfg-state-full\" data-gap-evtype-full>${ST.evType === 'unplanned' ? 'Unplanned DOWN — Lini 3 motor overheat' : 'Berhenti terencana — Lini 2 changeover 12.00–12.30'}</div>
          <div><button type=\"button\" class=\"btn-sm\" data-gap-ev-btn>Uji perubahan</button></div>
          <div role=\"status\" data-gap-ev-result>${ST.evMsg}</div>
        </div>` })}
      ${ui.sectionCard({ title: 'MTBF & MTTR per mesin (FR-N06)', sub: 'Hitung rata-rata waktu antarkerusakan dan waktu perbaikan. Diperlukan minimal tiga kejadian.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <label>Mesin / lini<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-rel-line aria-label=\"Mesin lini keandalan\">${optList(ST.relMachine, lines, 'Pilih mesin…')}</select></label>
          <div><button type=\"button\" class=\"btn-sm\" data-gap-rel-btn>Hitung MTBF dan MTTR</button></div>
          <div role=\"status\" data-gap-rel-msg>${ST.relMsg}</div>${relBody}
        </div>` })}
      ${ui.sectionCard({ title: 'Estimasi biaya downtime (FR-N09)', sub: 'Kalikan jumlah unit yang hilang dengan margin per unit untuk memperkirakan kerugian.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <div class=\"mfg-form\" style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end\">
            <label>Unit hilang (unit)<input type=\"number\" min=\"1\" step=\"1\" class=\"input\" style=\"display:block;width:100%;min-width:0;margin-top:0\" value=\"${ST.lostUnits}\" data-gap-lost aria-label=\"Unit hilang\"></label>
            <label>Kontribusi margin (Rp/unit)<input type=\"number\" min=\"1\" step=\"1\" class=\"input\" style=\"display:block;width:100%;min-width:0;margin-top:0\" value=\"${ST.marginRp}\" data-gap-margin aria-label=\"Kontribusi margin per unit\"></label>
            <button type=\"button\" class=\"btn-sm\" data-gap-cost-btn>Hitung estimasi</button>
          </div>
          <div><strong>Estimasi</strong> = unit hilang × kontribusi margin per unit. Asumsi margin terlihat dan dapat diubah di atas.</div>
          <div role=\"status\" data-gap-cost-msg>${ST.costMsg}</div>
          ${ST.cost ? h`<div data-gap-cost-result>Estimasi biaya downtime: <strong>${rp(ST.cost.lost * ST.cost.margin)}</strong> = ${X.num(ST.cost.lost)} unit × ${rp(ST.cost.margin)} (label: estimasi, contoh simulasi).</div>` : ''}
        </div>` })}
      ${ui.sectionCard({ title: 'Drift FPY / scrap rate (FR-N14)', sub: 'Uji apakah FPY berada di bawah nilai acuan dikurangi ambang selama durasi minimum.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <div class=\"mfg-form\" style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end\">
            <label>Baseline FPY (%)<input type=\"number\" min=\"0\" max=\"100\" step=\"0.1\" class=\"input\" style=\"display:block;width:100%;min-width:0;margin-top:0\" value=\"${ST.fpyBase}\" data-gap-fpy-base aria-label=\"Baseline FPY\"></label>
            <label>Threshold (%)<input type=\"number\" min=\"0\" step=\"0.1\" class=\"input\" style=\"display:block;width:100%;min-width:0;margin-top:0\" value=\"${ST.fpyThr}\" data-gap-fpy-thr aria-label=\"Threshold FPY\"></label>
            <label>Durasi minimum (menit)<input type=\"number\" min=\"0\" step=\"1\" class=\"input\" style=\"display:block;width:100%;min-width:0;margin-top:0\" value=\"${ST.fpyMin}\" data-gap-fpy-mindur aria-label=\"Durasi minimum FPY\"></label>
            <label>FPY saat ini (%)<input type=\"number\" min=\"0\" max=\"100\" step=\"0.1\" class=\"input\" style=\"display:block;width:100%;min-width:0;margin-top:0\" value=\"${ST.fpyNow}\" data-gap-fpy-now aria-label=\"FPY saat ini\"></label>
            <label>Sudah di bawah ambang (menit)<input type=\"number\" min=\"0\" step=\"1\" class=\"input\" style=\"display:block;width:100%;min-width:0;margin-top:0\" value=\"${ST.fpyDur}\" data-gap-fpy-cur aria-label=\"Durasi di bawah ambang FPY\"></label>
          </div>
          <div><button type=\"button\" class=\"btn-sm\" data-gap-fpy-btn>Terapkan aturan</button></div>
          <div role=\"status\" data-gap-fpy-result>${ST.fpyMsg}</div>
        </div>` })}
      ${ui.sectionCard({ title: 'Kepatuhan APD per zona (FR-N07)', sub: 'Lihat ringkasan kepatuhan APD per zona dari Vision tanpa foto atau identitas pekerja.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <label>Zona<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-ppe-zone aria-label=\"Zona APD\">${optList(ST.ppeZone, X.MFG_PPE_ZONES.map(function (z) { return z.zone; }), 'Pilih zona…')}</select></label>
          <div><button type=\"button\" class=\"btn-sm\" data-gap-ppe-btn>Muat data APD</button></div>
          <div role=\"status\" data-gap-ppe-msg>${ST.ppeMsg}</div>${ppeBody}
        </div>` })}
      ${ui.sectionCard({ title: 'Intrusi zona bahaya (FR-N08)', sub: 'Catat zona, waktu, durasi, dan jumlah orang. Peringatan muncul dalam waktu kurang dari satu menit.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <label>Zona bahaya<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-intr-zone aria-label=\"Zona bahaya\">${optList(ST.intrZone, ['Zona Filling', 'Zona Capping', 'Zona Labeling', 'Zona Packing'], 'Pilih zona…')}</select></label>
          <div><button type=\"button\" class=\"btn-sm\" data-gap-intr-btn>Catat intrusi</button></div>
          <div role=\"status\" data-gap-intr-msg>${ST.intrMsg}</div>${intrBody}
        </div>` })}
      ${ui.sectionCard({ title: 'Kehadiran staf per lini (FR-N15)', sub: 'Bandingkan kehadiran tim per lini dengan capaian produksi terhadap target shift.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <label>Shift<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-staff-shift aria-label=\"Shift staffing\">
            ${['Pagi', 'Siang', 'Malam'].map(function (s) { return h`<option${ST.staffShift === s ? ' selected' : ''}>${s}</option>`; })}
          </select></label>
          <div><button type=\"button\" class=\"btn-sm\" data-gap-staff-btn>Analisis staf</button></div>
          <div role=\"status\" data-gap-staff-msg>${ST.staffMsg}</div>${staffBody}
        </div>` })}
      ${ui.sectionCard({ title: 'Biaya per unit vs standar (FR-N16)', sub: 'Bandingkan biaya bahan, tenaga kerja, dan overhead dari ERP dengan biaya standar sebelum tutup buku.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <div class=\"mfg-form\" style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end\">
            <label>Lini / produk<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-cpu-line aria-label=\"Lini biaya per unit\">${optList(ST.cpuLine, lines, 'Pilih lini…')}</select></label>
            <label>Shift<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-cpu-shift aria-label=\"Shift biaya per unit\">${['Pagi', 'Siang', 'Malam'].map(function (s) { return h`<option${ST.cpuShift === s ? ' selected' : ''}>${s}</option>`; })}</select></label>
            <button type=\"button\" class=\"btn-sm\" data-gap-cpu-btn>Muat biaya</button>
          </div>
          <div role=\"status\" data-gap-cpu-msg>${ST.cpuMsg}</div>${cpuBody}
        </div>` })}
      ${ui.sectionCard({ title: 'Persediaan, DIO & aging (FR-N17)', sub: 'Tandai stok yang umurnya melebihi ambang hari berdasarkan kategori persediaan ERP.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <div class=\"mfg-form\" style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end\">
            <label>Ambang hari stok<input type=\"number\" min=\"1\" step=\"1\" class=\"input\" style=\"display:block;width:100%;min-width:0;margin-top:0\" value=\"${ST.stockThresh}\" data-gap-stock-thr aria-label=\"Ambang hari stok\"></label>
            <button type=\"button\" class=\"btn-sm\" data-gap-stock-btn>Tandai stok</button>
          </div>
          <div role=\"status\" data-gap-stock-msg>${ST.stockMsg}</div>
          ${ST.stockDone ? h`<div data-gap-stock-result style=\"display:grid;gap:6px;min-width:0\">${INVENTORY.map(function (v) {
            var over = v.days > num(ST.stockThresh);
            return h`<div data-gap-stock-row=\"${v.cat}\" style=\"display:flex;gap:10px;flex-wrap:wrap\"><strong style=\"min-width:0;flex:1 1 160px\">${v.cat}</strong><span>Stok ${v.days} hari</span><span>DIO ${v.dio} hari</span><span>Perputaran ${v.turnover}</span><span class=\"badge ${over ? 'badge-warn' : 'badge-up'}\">${over ? 'Di atas ambang — stok lambat' : 'Dalam ambang'}</span></div>`;
          })}</div>` : ''}
        </div>` })}
      ${ui.sectionCard({ title: 'Deteksi bottleneck per shift (FR-N05)', sub: 'Cari stasiun dengan waktu siklus melebihi target atau pekerjaan yang menumpuk selama shift.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <div class=\"mfg-form\" style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end\">
            <label>Lini<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-bn-line aria-label=\"Lini bottleneck\">${optList(ST.bnLine, lines, 'Pilih lini…')}</select></label>
            <label>Shift<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-bn-shift aria-label=\"Shift bottleneck\">${['Pagi', 'Siang', 'Malam'].map(function (s) { return h`<option${ST.bnShift === s ? ' selected' : ''}>${s}</option>`; })}</select></label>
            <button type=\"button\" class=\"btn-sm\" data-gap-bn-btn>Cari hambatan</button>
          </div>
          <div role=\"status\" data-gap-bn-msg>${ST.bnMsg}</div>${bnBody}
        </div>` })}
      ${ui.sectionCard({ title: 'Rule library Manufacturing (FR-N10)', sub: 'Atur ambang per lini atau mesin berdasarkan contoh di §18.4. Perubahan hanya berlaku di simulasi.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <div class=\"mfg-form\" style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end\">
            <label>Lini / mesin<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-rule-line aria-label=\"Lini rule\">${lines.map(function (v) { return h`<option${ST.ruleLine === v ? ' selected' : ''}>${v}</option>`; })}</select></label>
            <label>Threshold alert downtime (menit)<input type=\"number\" min=\"1\" step=\"1\" class=\"input\" style=\"display:block;width:100%;min-width:0;margin-top:0\" value=\"${ST.ruleThr}\" data-gap-rule-thr aria-label=\"Threshold rule downtime\"></label>
            <button type=\"button\" class=\"btn-sm\" data-gap-rule-btn>Simpan ambang</button>
          </div>
          <div>Default library: alert downtime tak terencana &lt; 1 menit, drift FPY, dan intrusi zona bahaya &lt; 1 menit.</div>
          <div role=\"status\" data-gap-rule-msg>${ST.ruleMsg}</div>
          ${ST.rules.length ? h`<div data-gap-rule-saved style=\"display:grid;gap:6px;min-width:0\">${ST.rules.map(function (r) { return h`<div data-gap-rule-row>${r}</div>`; })}</div>` : ''}
        </div>` })}
      ${ui.sectionCard({ title: 'Benchmark antar-lini setara (FR-N12)', sub: 'Pilih kelompok lini dengan jenis proses dan produk yang sama agar perbandingannya setara.', body: h`
        <div style=\"display:grid;gap:8px;font-size:12.5px;min-width:0\">
          <label>Cohort<select class=\"select\" style=\"display:block;width:100%;min-width:0;margin-top:0\" data-gap-bench-cohort aria-label=\"Cohort benchmark\">${optList(ST.benchCohort, ['Minuman botol — Filling', 'Minuman botol — Labeling'], 'Pilih cohort…')}</select></label>
          <div><button type=\"button\" class=\"btn-sm\" data-gap-bench-btn>Bandingkan lini</button></div>
          <div role=\"status\" data-gap-bench-msg>${ST.benchMsg}</div>${benchBody}
        </div>` })}
        </div>
      </div>`;
    host.innerHTML = String(body);
  }
  function val(sel) { var n = host.querySelector(sel); return n ? n.value : ''; }
  function onInput(e) {
    var t = e.target;
    if (!t.getAttribute) return;
    if (t.hasAttribute('data-gap-lost')) ST.lostUnits = t.value;
    if (t.hasAttribute('data-gap-margin')) ST.marginRp = t.value;
    if (t.hasAttribute('data-gap-fpy-base')) ST.fpyBase = t.value;
    if (t.hasAttribute('data-gap-fpy-thr')) ST.fpyThr = t.value;
    if (t.hasAttribute('data-gap-fpy-mindur')) ST.fpyMin = t.value;
    if (t.hasAttribute('data-gap-fpy-now')) ST.fpyNow = t.value;
    if (t.hasAttribute('data-gap-fpy-cur')) ST.fpyDur = t.value;
    if (t.hasAttribute('data-gap-stock-thr')) ST.stockThresh = t.value;
    if (t.hasAttribute('data-gap-rule-thr')) ST.ruleThr = t.value;
  }
  function onChange(e) {
    var t = e.target;
    if (!t.getAttribute) return;
    if (t.hasAttribute('data-gap-sp')) ST.sp = t.value;
    if (t.hasAttribute('data-gap-evtype')) ST.evType = t.value;
    if (t.hasAttribute('data-gap-rel-line')) ST.relMachine = t.value;
    if (t.hasAttribute('data-gap-ppe-zone')) ST.ppeZone = t.value;
    if (t.hasAttribute('data-gap-intr-zone')) ST.intrZone = t.value;
    if (t.hasAttribute('data-gap-staff-shift')) ST.staffShift = t.value;
    if (t.hasAttribute('data-gap-cpu-line')) ST.cpuLine = t.value;
    if (t.hasAttribute('data-gap-cpu-shift')) ST.cpuShift = t.value;
    if (t.hasAttribute('data-gap-bn-line')) ST.bnLine = t.value;
    if (t.hasAttribute('data-gap-bn-shift')) ST.bnShift = t.value;
    if (t.hasAttribute('data-gap-rule-line')) ST.ruleLine = t.value;
    if (t.hasAttribute('data-gap-bench-cohort')) ST.benchCohort = t.value;
  }
  function onClick(e) {
    var t = e.target.closest ? e.target.closest('button') : null;
    if (!t) return;
    if (t.hasAttribute('data-gap-sec-try')) {
      ST.secBlocked = 'Ditolak: UI ini tidak memiliki endpoint perintah ke PLC/SCADA. Tidak ada perintah terkirim (simulasi).'; render(); return;
    }
    if (t.hasAttribute('data-gap-poll')) {
      ST.sp = val('[data-gap-sp]');
      if (!ST.sp || !MES[ST.sp]) { ST.mesMsg = 'Belum tersimpan: pilih Service Point dahulu.'; ST.mes = null; render(); return; }
      ST.mes = MES[ST.sp]; ST.mesMsg = 'Data contoh dimuat dari gateway read-only (simulasi).'; render(); ok('gap-n01-poll'); return;
    }
    if (t.hasAttribute('data-gap-recon-btn')) {
      ST.recon = true; render(); ok('gap-n02-recon'); return;
    }
    if (t.hasAttribute('data-gap-sec-btn')) {
      ST.secDone = true; ST.secBlocked = ST.secBlocked || 'Uji keamanan lokal selesai.'; render(); ok('gap-n11-sectest'); return;
    }
    if (t.hasAttribute('data-gap-ev-btn')) {
      ST.evType = val('[data-gap-evtype]') || ST.evType;
      if (ST.evType === 'planned') {
        ST.evMsg = 'Berhenti terencana Lini 2 12.00–12.30 tercatat — tidak memicu alert (sesuai FR-N03).'; ST.evAlert = false; render(); return;
      }
      ST.evMsg = 'Alert terbit < 1 menit sejak perubahan state DOWN Lini 3 (contoh simulasi).'; ST.evAlert = true; render(); ok('gap-n03-alert'); return;
    }
    if (t.hasAttribute('data-gap-rel-btn')) {
      ST.relMachine = val('[data-gap-rel-line]');
      var rel = X.MFG_RELIABILITY.filter(function (r) { return r.line === ST.relMachine; })[0];
      if (!rel) { ST.relMsg = 'Belum tersimpan: pilih mesin/lini dahulu.'; ST.rel = null; render(); return; }
      ST.rel = rel; ST.relMsg = 'Keandalan dihitung dari event contoh 30 hari (simulasi).'; render();
      if (rel.failures >= 3) ok('gap-n06-reliability'); else ok('gap-n06-sampel');
      return;
    }
    if (t.hasAttribute('data-gap-cost-btn')) {
      var lost = num(val('[data-gap-lost]')), margin = num(val('[data-gap-margin]'));
      if (!isFinite(lost) || lost < 1 || !isFinite(margin) || margin < 1) {
        ST.costMsg = 'Belum tersimpan: isi unit hilang dan kontribusi margin (≥ 1).'; ST.cost = null; render(); return;
      }
      ST.lostUnits = String(Math.round(lost)); ST.marginRp = String(Math.round(margin));
      ST.cost = { lost: Math.round(lost), margin: Math.round(margin) };
      ST.costMsg = 'Estimasi dihitung lokal (simulasi).'; render(); ok('gap-n09-cost'); return;
    }
    if (t.hasAttribute('data-gap-fpy-btn')) {
      var base = num(val('[data-gap-fpy-base]')), thr = num(val('[data-gap-fpy-thr]')),
        mind = num(val('[data-gap-fpy-mindur]')), now = num(val('[data-gap-fpy-now]')), cur = num(val('[data-gap-fpy-cur]'));
      if (![base, thr, mind, now, cur].every(isFinite)) { ST.fpyMsg = 'Belum tersimpan: lengkapi semua nilai FPY.'; render(); return; }
      ST.fpyBase = String(base); ST.fpyThr = String(thr); ST.fpyMin = String(Math.round(mind));
      var savedFpy = lsSave();
      if (now < base - thr && cur >= mind) {
        ST.fpyMsg = 'Alert drift FPY: FPY ' + X.pct(now) + ' di bawah ambang ' + X.pct(base - thr) + ' selama ' + cur + ' menit ≥ ' + mind + ' menit (simulasi lokal' + (savedFpy ? '; aturan baseline/threshold/durasi tersimpan untuk tenant/pengguna ini' : '; penyimpanan lokal tidak tersedia') + ').';
        render(); ok('gap-n14-fpy'); return;
      }
      ST.fpyMsg = now < base - thr
        ? 'Belum alert: FPY di bawah ambang tetapi baru ' + cur + ' menit, belum mencapai durasi minimum ' + mind + ' menit (simulasi).'
        : 'Tidak ada alert: FPY masih di atau di atas ambang (simulasi).';
      render(); return;
    }
    if (t.hasAttribute('data-gap-ppe-btn')) {
      ST.ppeZone = val('[data-gap-ppe-zone]');
      var zo = X.MFG_PPE_ZONES.filter(function (z) { return z.zone === ST.ppeZone; })[0];
      if (!zo) { ST.ppeMsg = 'Belum tersimpan: pilih zona dahulu.'; ST.ppe = null; render(); return; }
      ST.ppe = zo; ST.ppeMsg = 'Agregat zona dimuat dari metadata Vision contoh (simulasi).'; render(); ok('gap-n07-ppe'); return;
    }
    if (t.hasAttribute('data-gap-intr-btn')) {
      ST.intrZone = val('[data-gap-intr-zone]');
      if (!ST.intrZone) { ST.intrMsg = 'Belum tersimpan: pilih zona bahaya dahulu.'; ST.intr = null; render(); return; }
      ST.intrCount += 1;
      ST.intr = [ST.intrZone + ' · pukul 09.12 · durasi 3 mnt · 2 orang di zona · alert < 1 menit'];
      ST.intrMsg = 'Event intrusi tercatat lokal (simulasi).'; render(); ok('gap-n08-intrusion'); return;
    }
    if (t.hasAttribute('data-gap-staff-btn')) {
      ST.staffShift = val('[data-gap-staff-shift]') || ST.staffShift;
      var factor = ST.staffShift === 'Siang' ? 0.58 : ST.staffShift === 'Malam' ? 0.31 : 1;
      ST.staff = X.MFG_LINES.map(function (l) {
        var p = l.operators.split('/'), a = parseInt(p[0], 10), nd = parseInt(p[1], 10);
        return {
          line: l.line,
          pct: Math.round(l.output * factor / Math.max(1, Math.round(l.target * factor)) * 100),
          ops: 'Operator ' + l.operators,
          sig: a < nd ? 'Kurang staf (understaffing)' : a > nd ? 'Lebih staf (overstaffing)' : 'Staf cukup'
        };
      });
      ST.staffMsg = 'Sinyal per lini dihitung dari agregat contoh (simulasi).'; render(); ok(ST.staffShift === 'Siang' ? 'gap-n15-staff-siang' : 'gap-n15-staff'); return;
    }
    if (t.hasAttribute('data-gap-cpu-btn')) {
      ST.cpuLine = val('[data-gap-cpu-line]'); ST.cpuShift = val('[data-gap-cpu-shift]') || ST.cpuShift;
      if (!UNITCOST[ST.cpuLine]) { ST.cpuMsg = 'Belum tersimpan: pilih lini/produk dahulu.'; ST.cpu = null; render(); return; }
      ST.cpu = UNITCOST[ST.cpuLine]; ST.cpuMsg = 'Biaya per unit ERP dimuat (simulasi), tersedia sebelum closing.'; render(); ok('gap-n16-unitcost'); return;
    }
    if (t.hasAttribute('data-gap-stock-btn')) {
      var thrD = num(val('[data-gap-stock-thr]'));
      if (!isFinite(thrD) || thrD < 1) { ST.stockMsg = 'Belum tersimpan: isi ambang hari stok (≥ 1).'; ST.stockDone = false; render(); return; }
      ST.stockThresh = String(Math.round(thrD)); ST.stockDone = true;
      var savedStock = lsSave();
      ST.stockMsg = 'Kategori persediaan ERP ditandai terhadap ambang ' + ST.stockThresh + ' hari (simulasi lokal' + (savedStock ? '; ambang tersimpan untuk tenant/pengguna ini' : '; penyimpanan lokal tidak tersedia') + ').';
      render(); ok('gap-n17-stock'); return;
    }
    if (t.hasAttribute('data-gap-bn-btn')) {
      ST.bnLine = val('[data-gap-bn-line]'); ST.bnShift = val('[data-gap-bn-shift]') || ST.bnShift;
      if (!ST.bnLine) { ST.bnMsg = 'Belum tersimpan: pilih lini dahulu.'; ST.bn = null; render(); return; }
      var sts = STATIONS[ST.bnLine] || [];
      var bi = X.MFG_LINES.map(function (l) { return l.line; }).indexOf(ST.bnLine);
      ST.bn = { station: sts[(bi + (ST.bnShift === 'Siang' ? 1 : ST.bnShift === 'Malam' ? 2 : 0)) % Math.max(1, sts.length)] || '—',
        cycle: '+18%', wip: 14 + bi * 7, util: [97, 92, 99, 88][bi] };
      ST.bnMsg = 'Bottleneck ditandai dengan evidence (simulasi).'; render(); ok('gap-n05-bottleneck'); return;
    }
    if (t.hasAttribute('data-gap-rule-btn')) {
      ST.ruleLine = val('[data-gap-rule-line]') || ST.ruleLine;
      var thrV = num(val('[data-gap-rule-thr]'));
      if (!isFinite(thrV) || thrV < 1) { ST.ruleMsg = 'Belum tersimpan: isi threshold menit (≥ 1) untuk ' + ST.ruleLine + '.'; render(); return; }
      var saved = ST.ruleLine + ': threshold alert downtime ' + Math.round(thrV) + ' menit (tersimpan lokal, simulasi).';
      ST.rules = ST.rules.concat([saved]).slice(-10); ST.ruleThr = String(Math.round(thrV));
      var savedRule = lsSave();
      ST.ruleMsg = 'Threshold ' + ST.ruleLine + ' ' + Math.round(thrV) + ' menit tersimpan' + (savedRule ? ' untuk tenant/pengguna ini dan tetap ada sesudah reload Free Use' : ' lokal sesi ini saja (penyimpanan tidak tersedia)') + ' (simulasi).'; render(); ok('gap-n10-rule'); return;
    }
    if (t.hasAttribute('data-gap-bench-btn')) {
      ST.benchCohort = val('[data-gap-bench-cohort]');
      var rows = BENCH.filter(function (r) { return r.cohort === ST.benchCohort; });
      if (!rows.length) { ST.benchMsg = 'Belum tersimpan: pilih cohort dahulu.'; ST.bench = null; render(); return; }
      ST.bench = rows; ST.benchMsg = 'Benchmark cohort setara dimuat (simulasi).'; render(); ok('gap-n12-benchmark'); return;
    }
  }
  var STATIONS = {
    'Lini 1 — Filling': ['Pengisian', 'Penutupan awal', 'Pemeriksaan visual'],
    'Lini 2 — Capping': ['Pemasangan tutup', 'Pengencangan', 'Pemeriksaan torsi'],
    'Lini 3 — Labeling': ['Pemberian label', 'Pemeriksaan sensor label', 'QC akhir'],
    'Lini 4 — Packing': ['Pengemasan karton', 'Penyegelan', 'Paletisasi']
  };
  var LSKEY = null, LSOK = false;
  function identityOf(ctx) {
    var email = ctx && ctx.state && ctx.state.auth && ctx.state.auth.email;
    var tenant = ctx && (ctx.tenantId || ctx.tenantName);
    if (!email || !tenant) return null;
    return { tenant: String(tenant), user: String(email) };
  }
  function lsInit(ctx) {
    var id = identityOf(ctx);
    if (!id) { LSKEY = null; LSOK = false; return false; }
    LSKEY = 'esthink:mfg-gap:' + encodeURIComponent(id.tenant) + ':' + encodeURIComponent(id.user) + ':v1';
    try { LSOK = !!window.localStorage; } catch (e) { LSOK = false; }
    return true;
  }
  function lsLoad() {
    if (!LSOK || !LSKEY) return null;
    try { var raw = window.localStorage.getItem(LSKEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function lsSave() {
    if (!LSOK || !LSKEY) return false;
    try {
      window.localStorage.setItem(LSKEY, JSON.stringify({
        ruleLine: ST.ruleLine, ruleThr: ST.ruleThr, rules: ST.rules,
        fpyBase: ST.fpyBase, fpyThr: ST.fpyThr, fpyMin: ST.fpyMin,
        stockThresh: ST.stockThresh, savedAt: 'simulasi-lokal'
      }));
      return true;
    } catch (e) { return false; }
  }
  function lsApply(d) {
    if (!d) return;
    if (typeof d.ruleLine === 'string') ST.ruleLine = d.ruleLine;
    if (typeof d.ruleThr === 'string') ST.ruleThr = d.ruleThr;
    if (d.rules instanceof Array) ST.rules = d.rules.filter(function (r) { return typeof r === 'string'; }).slice(0, 10);
    if (typeof d.fpyBase === 'string') ST.fpyBase = d.fpyBase.replace(',', '.');
    if (typeof d.fpyThr === 'string') ST.fpyThr = d.fpyThr.replace(',', '.');
    if (typeof d.fpyMin === 'string') ST.fpyMin = d.fpyMin;
    if (typeof d.stockThresh === 'string') ST.stockThresh = d.stockThresh;
  }
  var lastIdentityKey = null;
  function mount(box, ctx) {
    host = box;
    // While the guided-journey guide is active it floats at the bottom
    // (collapsed toggle on mobile); extra bottom padding on this host lets
    // the user scroll the last control clear of it instead of it staying
    // blocked behind the toggle at maximum scroll.
    try { if (window.ETDemo && window.ETDemo.active) box.style.paddingBottom = '160px'; } catch (e) {}
    var idNow = identityOf(ctx);
    var idKey = idNow ? idNow.tenant + '|' + idNow.user : null;
    if (idKey !== lastIdentityKey) {
      ST = defaultSTfn();
      lastIdentityKey = idKey;
    }
    var hasId = lsInit(ctx);
    if (hasId) lsApply(lsLoad());
    box.addEventListener('input', onInput);
    box.addEventListener('change', onChange);
    box.addEventListener('click', onClick);
    if (X) { render(); return; }
    Xp = Xp || App.lib('lib/esthinkExpansion.js');
    Xp.then(function (lib) { X = lib; if (host === box) render(); })
      .catch(function (e) { if (host === box) box.innerHTML = String(ui.errorState({ message: e.message })); });
  }
  window.MfgGap = { mount: mount };
})();
