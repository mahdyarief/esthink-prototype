// Edge Administration — port of HEAD:EdgeCompliance.jsx (EdgeAdmin)
// Lib: lib/esthinkExpansion.js.
// Simulasi UI lokal saja: aksi di halaman ini tidak membuktikan kriptografi atau egress nyata.
App.page('esthink-x-edge-admin', async function (el, ctx) {
  var h = App.h, ui = App.ui, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false, applied = false;
  // State lokal simulasi (reset saat unmount). Semua hasil hanya tercatat di riwayat lokal halaman ini.
  var licenseState = 'valid'; // valid | mismatch | expired | invalid
  var updateState = 'idle';   // idle | rejected | applied | rolledback
  var backupState = 'idle';   // idle | restored
  var healthSim = false;
  var retentionRun = null;    // string label waktu simulasi terakhir
  // --- Gap-P simulation state (FR-P01..P07, P11..P16). All local, in-page only.
  var gp = { org: '', mode: 'Edge', modeResult: '', modeError: '', parity: 'lulus-semua', parityNote: '', parityResult: '', parityError: '', egressSeg: '', egressResult: '', egressError: '', weak: false, cryptoResult: '', cryptoError: '', auditRole: 'Auditor', auditResult: '', auditError: '', rpo: '', rto: '', rpoResult: '', rpoError: '', healthThr: '85', healthResult: '', healthError: '', retDomain: 'Kunjungan pasien', retDays: '', retResult: '', retError: '', chatScope: 'milik', chatTopic: 'pendapatan', chatQ: '', chatAnswer: '', chatError: '', llmResult: '', narrative: '', narrRole: 'berwenang', narrSavedText: '', narrSavedRole: '', narrStatus: '', narrError: '', diagResult: '', diagReviewed: false, diagError: '' };
  function gpHash(s) { var x = 5381; for (var i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0; return ('0000000' + x.toString(16)).slice(-8); }
  var auditLog = [];
  function auditPush(text) { var prev = auditLog.length ? auditLog[auditLog.length - 1].hash : 'GENESIS'; var e = { text: text, prev: prev }; e.hash = gpHash(prev + '|' + text); auditLog.push(e); return e; }
  ['Akses data contoh oleh store@kri.test', 'Konfigurasi mode deployment Edge (simulasi)', 'Query AI Chat contoh (simulasi)', 'Lisensi valid dimuat (simulasi)', 'Update bundle 3.0.2 terverifikasi (simulasi)'].forEach(auditPush);
  function auditVerify() { for (var i = 0; i < auditLog.length; i++) { var prev = i ? auditLog[i - 1].hash : 'GENESIS'; if (auditLog[i].prev !== prev || auditLog[i].hash !== gpHash(prev + '|' + auditLog[i].text)) return false; } return auditLog.length > 0; }
  function gpDownload(name, text) { var b = new Blob([text], { type: 'text/csv;charset=utf-8' }); var u = URL.createObjectURL(b); var a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); URL.revokeObjectURL(u); }, 300); }
  function gpFire(detail) { window.dispatchEvent(new CustomEvent('et:success', { detail: detail })); }
  // Shared local metric fixture (simulasi): chat answer is derived from this,
  // never hard-coded per question. Unit = authorized sample unit only.
  var GP_METRICS = {
    pendapatan: { name: 'Pendapatan', value: 'Rp 4,2 M', unit: 'RS Arunika Pusat', timestamp: '2026-12-14 09:00 WIB (contoh)', citation: 'Laporan Metric Engine contoh RS Arunika Pusat, metrik pendapatan' },
    kunjungan: { name: 'Kunjungan', value: '1.284 kunjungan', unit: 'RS Arunika Pusat', timestamp: '2026-12-14 09:00 WIB (contoh)', citation: 'Laporan Metric Engine contoh RS Arunika Pusat, metrik kunjungan' }
  };
  function gpVal(sel) { var n = el.querySelector(sel); return n ? String(n.value || '').trim() : ''; }
  // Rerender rebuilds the whole card, so a typed value in an input that is
  // not yet saved to gp would be lost on the next click. Snapshot every
  // gp-bound field from the live DOM before any gp click handler stores
  // its own field, so clicks on other controls never clear other fields.
  var GP_FIELD_SEL = {
    org: '[data-gp-org]', parity: '[data-gp-parity]', parityNote: '[data-gp-parity-note]',
    egressSeg: '[data-gp-egress-seg]', auditRole: '[data-gp-audit-role]', rpo: '[data-gp-rpo]',
    rto: '[data-gp-rto]', healthThr: '[data-gp-health-thr]', retDomain: '[data-gp-ret-domain]',
    retDays: '[data-gp-ret-days]', chatScope: '[data-gp-chat-scope]', chatTopic: '[data-gp-chat-topic]',
    chatQ: '[data-gp-chat-q]', narrative: '[data-gp-narrative]', narrRole: '[data-gp-narr-role]'
  };
  function gpPreserveFields() {
    Object.keys(GP_FIELD_SEL).forEach(function (f) {
      var n = el.querySelector(GP_FIELD_SEL[f]);
      if (n && n.value !== undefined) gp[f] = String(n.value);
    });
    var wk = el.querySelector('[data-gp-weak]'); if (wk) gp.weak = !!wk.checked;
    var rv = el.querySelector('[data-gp-diag-review]'); if (rv) gp.diagReviewed = !!rv.checked;
  }
  // --- Persistence (user msg): saved config per tenant/user, Free Use only.
  // Key scoped like biStudio: esthink_gap_p_v1:<tenant>:<email>:<role>:<outlets>
  // Fails closed in scenario mode (ETDemo.active) or without scope -> in-memory.
  // Only config fields persist; ephemeral results/answers/audit log do not.
  function gpScopeKey() {
    try {
      if (window.ETDemo && window.ETDemo.active) return null;
      var st = window.App && window.App.state; if (!st) return null;
      var auth = st.auth || {};
      var email = String(auth.email || '').trim().toLowerCase();
      var role = String(auth.esthinkRole || auth.role || st.role || '').trim().toLowerCase();
      var support = st.support || null, tenant = st.tenant || null;
      var tenantPart = String((support && (support.tenantId != null ? support.tenantId : support.tenantName)) || (tenant && (tenant.id != null ? tenant.id : tenant.name)) || st.tenantName || auth.tenant || '').trim();
      var outlets = Array.isArray(auth.outlets) ? auth.outlets.map(function (v) { return String(v).trim(); }).filter(Boolean).sort() : [];
      if (!email || !role || !tenantPart) return null;
      var enc = function (v) { return encodeURIComponent(String(v)).replace(/%/g, '-'); };
      return 'esthink_gap_p_v1:' + enc(tenantPart) + ':' + enc(email) + ':' + enc(role) + ':' + enc(outlets.join(','));
    } catch (e) { return null; }
  }
  var GP_CFG_KEYS = ['org', 'mode', 'parity', 'parityNote', 'egressSeg', 'weak', 'auditRole', 'rpo', 'rto', 'healthThr', 'retDomain', 'retDays', 'chatScope', 'chatTopic', 'narrRole', 'diagReviewed'];
  function gpSaveCfg() {
    var k = gpScopeKey(); if (!k) return false;
    try { var clean = {}; GP_CFG_KEYS.forEach(function (f) { clean[f] = gp[f]; }); clean._v = 1; localStorage.setItem(k, JSON.stringify(clean)); return true; } catch (e) { return false; }
  }
  function gpLoadCfg() {
    var k = gpScopeKey(); if (!k) return false;
    try { var s = JSON.parse(localStorage.getItem(k) || 'null'); if (!s || s._v !== 1) return false; GP_CFG_KEYS.forEach(function (f) { if (Object.prototype.hasOwnProperty.call(s, f)) gp[f] = s[f]; }); return true; } catch (e) { return false; }
  }
  var gpRestored = gpLoadCfg();
  if (gpRestored) { gp.modeResult = 'Mode terpulihkan dari simpanan lokal (Free Use): ' + gp.org + ' = ' + gp.mode + '.'; gp.parityResult = 'Catatan paritas terpulihkan dari simpanan lokal.'; gp.rpoResult = (gp.rpo && gp.rto) ? 'RPO/RTO terpulihkan: RPO=' + gp.rpo + ' jam, RTO=' + gp.rto + ' jam (simulasi).' : ''; }
  var history = [{ at: 'Seed contoh', text: 'Backup terakhir terverifikasi (data contoh dari pustaka halaman).', ok: true }];
  function badge(ok, children) { return h`<span class="badge ${ok ? 'badge-up' : 'badge-warn'}" style="font-size:9px">${children}</span>`; }
  function nowLabel() {
    try { return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' · simulasi lokal'; }
    catch (e) { return 'Simulasi lokal'; }
  }
  function log(text, ok) { history.unshift({ at: nowLabel(), text: text, ok: ok !== false }); }
  function licenseLabel() {
    if (licenseState === 'mismatch') return 'Ditolak: fingerprint perangkat tidak cocok (simulasi)';
    if (licenseState === 'expired') return 'Ditolak: lisensi kedaluwarsa (simulasi)';
    if (licenseState === 'invalid') return 'Ditolak: signature tidak valid (simulasi)';
    return X.EDGE_BOX.license.status;
  }

  function render() {
    if (disposed) return;
    var E = X.EDGE_BOX;
    // Peringatan kesehatan simulasi menimpa nilai contoh hanya di tampilan.
    var health = healthSim
      ? [['CPU', 88, 'Cpu'], ['GPU', E.health.gpu, 'Cpu'], ['RAM', E.health.ram, 'Server'], ['Disk', 92, 'HardDrive'], ['Suhu (°C)', 87, 'Thermometer']]
      : [['CPU', E.health.cpu, 'Cpu'], ['GPU', E.health.gpu, 'Cpu'], ['RAM', E.health.ram, 'Server'], ['Disk', E.health.disk, 'HardDrive'], ['Suhu (°C)', E.health.temp, 'Thermometer']];
    var H = health;
    var healthWarn = health.filter(function (it) { return String(it[0]).indexOf('Suhu') !== 0 && it[1] > 85; }).length > 0 || (healthSim && H[4][1] >= 80);
    function row(k, v) { return h`<div style="display:flex;justify-content:space-between;gap:8px;font-size:11.5px;margin-bottom:4px"><span style="color:var(--text-300)">${k}</span><span style="text-align:right">${v}</span></div>`; }
    var versionNow = (applied && updateState === 'applied') ? E.bundle.available.split(' ')[0] : E.bundle.current;
    var gpOrg = gp.org || 'KRI (contoh)';
    var gpHidden = gp.mode === 'Edge' ? 'Video VMS penuh, Cloud LLM eksternal, SSO cloud' : '— (semua fitur Cloud tersedia)';
    var gpHiddenMsg = gp.mode === 'Edge' ? 'Fitur tidak tersedia di Edge disembunyikan (simulasi): ' + gpHidden : 'Mode Cloud: tidak ada fitur yang disembunyikan.';
    var gpAuditHead = auditLog.slice(-3).map(function (e) { return h`<div style="font-size:11px"><span style="font-family:var(--font-mono)">#${e.hash}</span> ← prev ${e.prev} · ${e.text}</div>`; });
    var gpPanel = h`
      ${ui.sectionCard({ title: 'Mode deployment per organisasi · FR-P01 (simulasi lokal)', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Pilihan dicatat untuk organisasi ini saja. Ini simulasi UI — bukan perubahan tenant nyata. Fitur yang hilang di Edge otomatis disembunyikan dari daftar tampil di halaman ini.</div>
        <label style="display:block;font-size:11.5px;margin-bottom:6px">Organisasi<input class="input" data-gp-org aria-label="Nama organisasi" value="${gp.org}" placeholder="cth. KRI" style="margin-top:4px"></label>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn-sm-outline" data-action="gp-mode-edge" aria-pressed="${gp.mode === 'Edge' ? 'true' : 'false'}">Edge</button>
          <button type="button" class="btn-sm-outline" data-action="gp-mode-cloud" aria-pressed="${gp.mode === 'Cloud' ? 'true' : 'false'}">Cloud</button>
          <button type="button" class="btn-sm" data-action="gp-mode-save">Catat mode (simulasi)</button>
        </div>
        ${gp.modeError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.modeError}</div>` : ''}
        ${gp.modeResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-mode-result">${gp.modeResult}</div><div style="font-size:11.5px;color:var(--text-300)" data-testid="gp-hidden-result">${gpHiddenMsg}</div>` : ''}` })}
      ${ui.sectionCard({ title: 'Paritas Edge vs Cloud · FR-P02 (simulasi lokal)', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Bandingkan fixture contoh Cloud vs Edge berikut. Ini contoh simulasi lokal — suite nyata adalah pekerjaan QA terpisah, bukan bukti di halaman ini, dan hasil contoh bukan klaim semua Must lulus.</div>
        <label style="display:block;font-size:11.5px;margin-bottom:6px">Hasil suite<select class="select" data-gp-parity aria-label="Hasil suite paritas" style="margin-top:4px;width:auto"><option value="lulus-semua"${gp.parity === 'lulus-semua' ? ' selected' : ''}>Lulus pada contoh ini</option><option value="ada-pengecualian"${gp.parity === 'ada-pengecualian' ? ' selected' : ''}>Gagal dengan pengecualian terdokumentasi</option><option value="gagal"${gp.parity === 'gagal' ? ' selected' : ''}>Gagal tanpa pengecualian</option></select></label>
        <label style="display:block;font-size:11.5px;margin-bottom:6px">Catatan pengecualian (wajib bila ada pengecualian)<input class="input" data-gp-parity-note aria-label="Catatan pengecualian" value="${gp.parityNote}" placeholder="cth. kunci contoh belum di Edge" style="margin-top:4px"></label>
        <button type="button" class="btn-sm" data-action="gp-parity-save">Simpan catatan paritas (simulasi)</button>
        ${gp.parityError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.parityError}</div>` : ''}
        ${gp.parityResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-parity-result">${gp.parityResult}</div>` : ''}` })}
      ${ui.sectionCard({ title: 'Egress-deny default · FR-P03 (simulasi lokal)', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Uji capture simulasi 72 jam beban pilot di segmen yang diizinkan. Halaman ini tidak menangkap jaringan nyata dan tidak membuktikan 0 byte.</div>
        <label style="display:block;font-size:11.5px;margin-bottom:6px">Segmen yang diizinkan<select class="select" data-gp-egress-seg aria-label="Segmen yang diizinkan" style="margin-top:4px;width:auto"><option value=""${gp.egressSeg === '' ? ' selected' : ''}>— pilih segmen —</option><option${gp.egressSeg === 'segmen-lokal' ? ' selected' : ''}>segmen-lokal</option><option${gp.egressSeg === 'internet' ? ' selected' : ''}>internet</option></select></label>
        <button type="button" class="btn-sm" data-action="gp-egress-run">Jalankan capture simulasi 72 jam</button>
        ${gp.egressError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.egressError}</div>` : ''}
        ${gp.egressResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-egress-result">${gp.egressResult}</div>` : ''}` })}
      ${ui.sectionCard({ title: 'AES-256 at rest & TLS 1.3 · FR-P11 (simulasi lokal)', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Verifikasi konfigurasi simulasi, termasuk komunikasi internal box. Bukan scan kriptografi nyata.</div>
        <label style="display:flex;gap:8px;align-items:center;font-size:12px;margin-bottom:8px"><input type="checkbox" class="checkbox input" data-gp-weak ${gp.weak ? 'checked' : ''}> Sertakan cipher lemah pada simulasi (harus ditolak)</label>
        <button type="button" class="btn-sm" data-action="gp-crypto-scan">Verifikasi konfigurasi (simulasi)</button>
        ${gp.cryptoError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.cryptoError}</div>` : ''}
        ${gp.cryptoResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-crypto-result">${gp.cryptoResult}</div>` : ''}` })}
      ${ui.sectionCard({ title: 'Audit log tamper-evident · FR-P12 (simulasi lokal)', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Rantai hash atas akses data, query AI Chat, konfigurasi, update, dan lisensi — data contoh simulasi. Ekspor hanya untuk Auditor/DPO terkonfirmasi.</div>
        <div style="display:grid;gap:4px;margin-bottom:8px" data-testid="gp-audit-head">${gpAuditHead || h`<div style="font-size:11px">Belum ada entri.</div>`}</div>
        <label style="display:block;font-size:11.5px;margin-bottom:6px">Peran pengekspor<select class="select" data-gp-audit-role aria-label="Peran pengekspor audit" style="margin-top:4px;width:auto"><option${gp.auditRole === 'Auditor' ? ' selected' : ''}>Auditor</option><option${gp.auditRole === 'DPO' ? ' selected' : ''}>DPO</option><option${gp.auditRole === 'Store Manager' ? ' selected' : ''}>Store Manager</option></select></label>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn-sm" data-action="gp-audit-verify">Verifikasi rantai hash</button>
          <button type="button" class="btn-sm-outline" data-action="gp-audit-export">Ekspor CSV (simulasi)</button>
        </div>
        ${gp.auditError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.auditError}</div>` : ''}
        ${gp.auditResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-audit-result">${gp.auditResult}</div>` : ''}` })}
      ${ui.sectionCard({ title: 'Backup & restore lokal · FR-P13 (simulasi lokal)', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">RPO/RTO harus ditetapkan sebelum Gate G9. Nilai di bawah contoh simulasi.</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">
          <label style="font-size:11.5px">RPO (jam, contoh)<input class="input" data-gp-rpo aria-label="RPO jam" value="${gp.rpo}" placeholder="cth. 4" style="margin-top:4px"></label>
          <label style="font-size:11.5px">RTO (jam, contoh)<input class="input" data-gp-rto aria-label="RTO jam" value="${gp.rto}" placeholder="cth. 2" style="margin-top:4px"></label>
        </div>
        <button type="button" class="btn-sm" data-action="gp-rpo-save" style="margin-top:8px">Tetapkan RPO/RTO (simulasi)</button>
        ${gp.rpoError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.rpoError}</div>` : ''}
        ${gp.rpoResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-rpo-result">${gp.rpoResult}</div>` : ''}` })}
      ${ui.sectionCard({ title: 'Health monitoring lokal · FR-P14 (simulasi lokal)', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Ambang peringatan disk/GPU/connector/ingestion. Alert contoh dikirim ke Customer Admin lewat notifikasi in-app simulasi — bukan SMTP nyata.</div>
        <label style="display:block;font-size:11.5px;margin-bottom:6px">Ambang peringatan (%)<input class="input" data-gp-health-thr aria-label="Ambang peringatan kesehatan" value="${gp.healthThr}" style="margin-top:4px;width:120px"></label>
        <button type="button" class="btn-sm" data-action="gp-health-check">Periksa (simulasi)</button>
        ${gp.healthError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.healthError}</div>` : ''}
        ${gp.healthResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-health-result">${gp.healthResult}</div>` : ''}` })}
      ${ui.sectionCard({ title: 'Retensi & penghapusan per domain · FR-P15 (simulasi lokal)', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Jalankan deletion job simulasi per domain. Hasil hanya tercatat di riwayat lokal halaman ini.</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">
          <label style="font-size:11.5px">Domain<select class="select" data-gp-ret-domain aria-label="Domain retensi" style="margin-top:4px;width:auto"><option${gp.retDomain === 'Kunjungan pasien' ? ' selected' : ''}>Kunjungan pasien</option><option${gp.retDomain === 'Audit log' ? ' selected' : ''}>Audit log</option><option${gp.retDomain === 'Transaksi penjualan' ? ' selected' : ''}>Transaksi penjualan</option></select></label>
          <label style="font-size:11.5px">Retensi (hari)<input class="input" data-gp-ret-days aria-label="Retensi hari" value="${gp.retDays}" placeholder="cth. 365" style="margin-top:4px"></label>
        </div>
        <button type="button" class="btn-sm" data-action="gp-ret-run" style="margin-top:8px">Jalankan deletion job (simulasi)</button>
        ${gp.retError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.retError}</div>` : ''}
        ${gp.retResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-ret-result">${gp.retResult}</div>` : ''}` })}
      ${ui.sectionCard({ title: 'Local LLM & AI Chat RBAC · FR-P04–P07 (simulasi lokal, ADR-32 [PROPOSED])', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Simulasi lokal: jawaban hanya dari data contoh Metric Engine di halaman ini. Model, ukuran GPU, dan latensi nyata belum diputuskan (T-DEC-05).</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">
          <label style="font-size:11.5px">Cakupan akses<select class="select" data-gp-chat-scope aria-label="Cakupan akses AI Chat" style="margin-top:4px;width:auto"><option value="milik"${gp.chatScope === 'milik' ? ' selected' : ''}>Unit milik saya</option><option value="semua"${gp.chatScope === 'semua' ? ' selected' : ''}>Semua unit</option></select></label>
          <label style="font-size:11.5px">Topik<select class="select" data-gp-chat-topic aria-label="Topik AI Chat" style="margin-top:4px;width:auto"><option value="pendapatan"${gp.chatTopic === 'pendapatan' ? ' selected' : ''}>Pendapatan</option><option value="kunjungan"${gp.chatTopic === 'kunjungan' ? ' selected' : ''}>Kunjungan</option></select></label>
        </div>
        <label style="display:block;font-size:11.5px;margin:8px 0 6px">Pertanyaan<input class="input" data-gp-chat-q aria-label="Pertanyaan AI Chat" value="${gp.chatQ}" placeholder="cth. Berapa pendapatan unit saya?" style="margin-top:4px"></label>
        <button type="button" class="btn-sm" data-action="gp-chat-ask">Tanya (simulasi)</button>
        ${gp.chatError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.chatError}</div>` : ''}
        ${gp.chatAnswer ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-chat-answer">${gp.chatAnswer}</div>` : ''}
        ${gp.llmResult ? h`<div style="font-size:11.5px;color:var(--text-300);margin-top:4px" data-testid="gp-llm-result">${gp.llmResult}</div>` : ''}
        <div style="border-top:1px solid var(--border-dim);margin-top:12px;padding-top:10px">
          <label style="display:block;font-size:11.5px;margin-bottom:6px">Draf narasi AI<input class="input" data-gp-narrative aria-label="Draf narasi AI" value="${gp.narrative}" placeholder="cth. Pendapatan contoh naik." style="margin-top:4px"></label>
          <label style="display:block;font-size:11.5px;margin-bottom:6px">Peran peninjau<select class="select" data-gp-narr-role aria-label="Peran peninjau narasi" style="margin-top:4px;width:auto"><option value="berwenang"${gp.narrRole === 'berwenang' ? ' selected' : ''}>Role berwenang</option><option value="lain"${gp.narrRole === 'lain' ? ' selected' : ''}>Role lain</option></select></label>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn-sm-outline" data-action="gp-narr-draft">Simpan sebagai draf</button>
            <button type="button" class="btn-sm" data-action="gp-narr-approve">Setujui untuk laporan resmi (simulasi)</button>
          </div>
          ${gp.narrError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.narrError}</div>` : ''}
          ${gp.narrStatus ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-narr-result">${gp.narrStatus}</div>` : ''}
        </div>` })}
      ${ui.sectionCard({ title: 'Diagnostic bundle · FR-P16 Should (simulasi lokal)', style: 'margin-top:14px', body: h`
        <div style="font-size:11.5px;color:var(--text-300);margin-bottom:8px">Bundle berisi log sehat, versi, dan metrik kesehatan — di-scrub dari data operasional. Customer Admin meninjau sebelum diserahkan.</div>
        <label style="display:flex;gap:8px;align-items:center;font-size:12px;margin-bottom:8px"><input type="checkbox" class="checkbox input" data-gp-diag-review ${gp.diagReviewed ? 'checked' : ''}> Customer Admin sudah meninjau isi bundle</label>
        <button type="button" class="btn-sm" data-action="gp-diag-export">Ekspor bundle (simulasi)</button>
        ${gp.diagError ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin-top:6px">${gp.diagError}</div>` : ''}
        ${gp.diagResult ? h`<div style="font-size:12px;margin-top:6px" data-testid="gp-diag-result">${gp.diagResult}</div>` : ''}` })}`;
    var hiddenList = gp.mode === 'Edge' ? h`<div style="font-size:11px;color:var(--text-300);margin-top:2px">Disembunyikan di Edge (simulasi): Video VMS penuh · Cloud LLM eksternal · SSO cloud</div>` : h`<div style="font-size:11px;color:var(--text-300);margin-top:2px">Tidak ada fitur disembunyikan.</div>`;
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Edge Box berjalan 100% lokal dan siap air-gapped. Tidak ada remote access dari luar; update hanya lewat bundle bertanda tangan yang diunggah admin lokal. Semua tombol uji di halaman ini adalah simulasi UI lokal — bukan bukti kriptografi atau egress teruji.' })}
      ${gpPanel}
      ${healthSim ? h`<div role="alert" style="margin-top:12px">${ui.inlineNotice({ tone: 'warn', body: 'Peringatan kesehatan (simulasi): Disk 92% dan suhu 87°C. Peringatan ini ditujukan ke Customer Admin lewat notifikasi in-app simulasi, bukan pesan nyata.' })}</div>` : ''}
      <div aria-live="polite" aria-atomic="true" class="sr-only" data-testid="edge-sim-status">${licenseState !== 'valid' ? 'Lisensi ditolak dalam simulasi. Modul contoh tidak aktif.' : ''}${updateState === 'rejected' ? 'Bundle ditolak dalam simulasi karena signature tidak valid.' : ''}${updateState === 'rolledback' ? 'Update dikembalikan ke versi sebelumnya dalam simulasi.' : ''}${backupState === 'restored' ? 'Pemulihan backup selesai dalam simulasi lokal.' : ''}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px;margin-top:14px">
        ${ui.sectionCard({ title: 'Mode deployment', body: h`
          <div style="font-size:16px;font-weight:700">${E.mode}</div>
          <div style="font-size:11.5px;color:var(--text-300);margin-top:4px">Computer vision tetap di VMS eksternal; Edge Box hanya menerima metadata. Fitur yang tidak tersedia di Edge disembunyikan dalam simulasi ini.</div>${hiddenList}` })}
        ${ui.sectionCard({ title: 'Lisensi (signed license file)', body: h`
          ${row('Status', badge(licenseState === 'valid', licenseLabel()))}
          ${row('Ditandatangani', E.license.signedBy)}
          ${row('Modul', E.license.modules)}
          ${row('Kuota site', String(E.license.sites))}
          ${row('Berlaku s.d.', E.license.until)}
          ${row('Hardware fingerprint', h`<span style="font-family:var(--font-mono)">${E.license.fingerprint}</span>`)}
          ${licenseState !== 'valid' ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin:6px 0">Modul contoh tidak aktif dalam simulasi sampai lisensi valid dimuat lagi.</div>` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
            <button type="button" class="btn-sm-outline" data-action="edge-lic-mismatch" aria-label="Simulasikan fingerprint perangkat tidak cocok">Simulasikan fingerprint mismatch</button>
            <button type="button" class="btn-sm-outline" data-action="edge-lic-expired" aria-label="Simulasikan lisensi kedaluwarsa">Simulasikan lisensi kedaluwarsa</button>
            <button type="button" class="btn-sm-outline" data-action="edge-lic-invalid" aria-label="Simulasikan signature lisensi tidak valid">Simulasikan signature tidak valid</button>
            ${licenseState !== 'valid' ? h`<button type="button" class="btn-sm" data-action="edge-lic-valid">Muat lisensi valid (simulasi)</button>` : ''}
          </div>` })}
        ${ui.sectionCard({ title: 'Update bundle (offline)', body: h`
          <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><span style="color:var(--text-300)">Versi terpasang</span><span style="font-family:var(--font-mono)">${versionNow}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><span style="color:var(--text-300)">Bundle tersedia</span><span style="font-family:var(--font-mono)">${(applied && updateState === 'applied') ? '—' : E.bundle.available}</span></div>
          <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px"><span style="color:var(--text-300)">Terakhir diterapkan</span><span style="font-family:var(--font-mono)">${updateState === 'applied' ? '2026-11-30' : E.bundle.lastApplied}</span></div>
          ${updateState === 'rejected' ? h`<div role="alert" style="font-size:11.5px;color:var(--warn);margin:4px 0">Bundle ditolak dalam simulasi: signature tidak valid. Versi terpasang tidak berubah.</div>` : ''}
          ${updateState === 'rolledback' ? h`<div style="font-size:11.5px;color:var(--text-200);margin:4px 0">Rollback selesai (simulasi): kembali ke versi sebelumnya.</div>` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
            <button type="button" class="btn-sm" data-action="edge-apply" ${applied && updateState === 'applied' ? 'disabled' : ''}>${updateState === 'applied' ? 'Sudah diterapkan' : 'Verifikasi tanda tangan & terapkan'}</button>
            <button type="button" class="btn-sm-outline" data-action="edge-update-invalid" aria-label="Simulasikan bundle dengan signature tidak valid">Simulasikan signature bundle tidak valid</button>
            ${updateState === 'applied' ? h`<button type="button" class="btn-sm-outline" data-action="edge-rollback">Rollback ke versi sebelumnya</button>` : ''}
          </div>` })}
        ${ui.sectionCard({ title: 'Backup & retensi', body: h`
          ${row('Terakhir', E.backup.last)}${row('Tujuan', E.backup.target)}${row('Status', badge(true, E.backup.status))}
          ${backupState === 'restored' ? h`<div style="font-size:11.5px;color:var(--text-200);margin:4px 0">Pemulihan selesai dalam simulasi lokal. Uji restore, RPO, dan RTO nyata belum dilakukan.</div>` : ''}
          ${retentionRun ? h`<div style="font-size:11.5px;color:var(--text-200);margin:4px 0">Penghapusan retensi terakhir (simulasi): ${retentionRun} · tercatat.</div>` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
            <button type="button" class="btn-sm-outline" data-action="edge-backup-restore" aria-label="Simulasikan pemulihan backup">Uji pemulihan backup (simulasi)</button>
            <button type="button" class="btn-sm-outline" data-action="edge-retention" aria-label="Simulasikan penghapusan retensi tercatat">Jalankan penghapusan retensi (simulasi)</button>
          </div>` })}
        ${ui.sectionCard({ title: 'Egress check', body: h`
          <div style="display:flex;align-items:center;gap:8px">${App.icon('Network', 16, { style: 'color:var(--up)' })}<span style="font-size:13px;font-weight:600">${E.egress.status}</span></div>
          <div style="font-size:11px;color:var(--text-300);margin-top:4px">Pemeriksaan terakhir ${E.egress.lastCheck}. Catatan: status ini data contoh tampilan. Halaman ini tidak melakukan network capture dan tidak membuktikan egress.</div>` })}
      </div>
      ${ui.sectionCard({ title: 'Kesehatan box', style: 'margin-top:14px', body: h`
        ${healthWarn ? h`<div role="alert" style="font-size:12px;color:var(--warn);margin-bottom:8px">Ada metrik di atas ambang contoh. Pisahkan peringatan ini dari bukti operasional nyata.</div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">
          ${H.map(function (item) {
            var k = item[0], v = item[1], isTemp = k.indexOf('Suhu') === 0;
            return h`<div class="card" style="padding:12px 14px">
              <div style="display:flex;justify-content:space-between"><span style="font-size:11px;color:var(--text-300)">${k}</span>${App.icon(item[2], 13, { style: 'color:var(--cyan)' })}</div>
              <div style="font-family:var(--font-mono);font-size:20px;font-weight:700">${v}${isTemp ? '' : '%'}</div>
              ${isTemp ? '' : h`<div style="height:5px;background:var(--bg-overlay);border-radius:3px;overflow:hidden;margin-top:4px"><div style="width:${v}%;height:100%;background:${v > 85 ? 'var(--down)' : v > 70 ? 'var(--warn)' : 'var(--up)'}"></div></div>`}
            </div>`;
          })}
        </div>
        <button type="button" class="btn-sm-outline" data-action="edge-health-sim" aria-pressed="${healthSim}" style="margin-top:10px">${healthSim ? 'Hentikan simulasi peringatan kesehatan' : 'Simulasikan peringatan kesehatan'}</button>` })}
      ${ui.sectionCard({ title: 'Riwayat lokal (simulasi)', sub: 'Catatan hanya tersimpan selama halaman terbuka dan hilang saat halaman ditutup', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px" data-testid="edge-history">
          ${history.map(function (it) {
            return h`<div class="card" style="padding:10px 14px;display:flex;flex-direction:row;gap:14px;align-items:center;flex-wrap:wrap;border-left:3px solid ${it.ok ? 'var(--up)' : 'var(--warn)'}">
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${it.at}</span>
              <span style="font-size:12px;flex:1">${it.text}</span>${badge(it.ok, it.ok ? 'Tercatat' : 'Ditolak')}
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'Edge Administration', domain: 'Edge & Compliance', subtitle: 'Mode deployment, lisensi offline, update bundle, backup, dan kesehatan Edge Box · ' + E.site, body: body }));
  }
  function gpOnClick(a) {
    gpPreserveFields();
    var fire = null;
    function resetErr() { gp.modeError = ''; gp.parityError = ''; gp.egressError = ''; gp.cryptoError = ''; gp.auditError = ''; gp.rpoError = ''; gp.healthError = ''; gp.retError = ''; gp.chatError = ''; gp.narrError = ''; gp.diagError = ''; }
    if (a === 'gp-mode-edge') { gp.mode = 'Edge'; resetErr(); }
    else if (a === 'gp-mode-cloud') { gp.mode = 'Cloud'; resetErr(); }
    else if (a === 'gp-mode-save') {
      gp.org = gpVal('[data-gp-org]'); gp.modeError = '';
      if (!gp.org) { gp.modeError = 'Nama organisasi wajib diisi untuk mencatat mode.'; gp.modeResult = ''; }
      else { var sv = gpSaveCfg(); gp.modeResult = 'Mode tercatat (simulasi): ' + gp.org + ' = ' + gp.mode + (sv ? '. Tersimpan lokal per tenant/user.' : ' (di sesi ini saja).'); auditPush('Konfigurasi mode ' + gp.mode + ' untuk ' + gp.org + ' (simulasi)'); log('Mode deployment tercatat (simulasi): ' + gp.org + ' = ' + gp.mode + '.'); fire = 'gap-p-mode-saved'; }
    }
    else if (a === 'gp-parity-save') {
      gp.parity = gpVal('[data-gp-parity]') || gp.parity; gp.parityNote = gpVal('[data-gp-parity-note]'); gp.parityError = '';
      if (gp.parity === 'gagal') { gp.parityError = 'Hasil gagal tanpa pengecualian tidak dapat disimpan sebagai paritas.'; gp.parityResult = ''; }
      else if (gp.parity === 'ada-pengecualian' && !gp.parityNote) { gp.parityError = 'Catatan pengecualian wajib diisi bila ada pengecualian.'; gp.parityResult = ''; }
      else { var sv0 = gpSaveCfg(); var cloud=[{k:'mode deployment',v:'Edge'},{k:'lisensi offline',v:'valid'},{k:'update bundle',v:'3.0.2'}]; var edge=[{k:'mode deployment',v:'Edge'},{k:'lisensi offline',v:'valid'},{k:'update bundle',v:(gp.parity==='ada-pengecualian'?'belum tersedia':'3.0.2')}]; var diffs=[]; cloud.forEach(function(c,i){ if(edge[i].v!==c.v) diffs.push(c.k+': Cloud '+c.v+' vs Edge '+edge[i].v+(gp.parityNote?' — catatan: '+gp.parityNote:'')); }); gp.parityResult = 'Perbandingan contoh (simulasi): 3 kunci dibandingkan · '+diffs.length+' perbedaan. '+(diffs.length?('Pengecualian pada contoh: '+diffs.join('; ')):'Tanpa selisih pada contoh ini — bukan bukti semua Must lulus.'); gp.parityResult += sv0 ? ' Tersimpan lokal per tenant/user.' : ''; auditPush('Perbandingan paritas contoh: '+diffs.length+' perbedaan (simulasi)'); fire = 'gap-p-parity-saved'; }
    }
    else if (a === 'gp-egress-run') {
      gp.egressSeg = gpVal('[data-gp-egress-seg]'); gp.egressError = '';
      if (!gp.egressSeg) { gp.egressError = 'Pilih segmen yang diizinkan terlebih dahulu.'; gp.egressResult = ''; }
      else if (gp.egressSeg === 'internet') { gp.egressError = 'Segmen internet tidak diizinkan pada uji egress-deny (simulasi).'; gp.egressResult = ''; }
      else { gpSaveCfg(); gp.egressResult = 'Capture simulasi 72 jam: 0 byte operasional keluar segmen ' + gp.egressSeg + ' (simulasi — bukan bukti jaringan nyata).'; auditPush('Egress capture simulasi 72 jam: 0 byte keluar (simulasi)'); fire = 'gap-p-egress-run'; }
    }
    else if (a === 'gp-crypto-scan') {
      var wk = el.querySelector('[data-gp-weak]'); gp.weak = !!(wk && wk.checked); gp.cryptoError = '';
      if (gp.weak) { gp.cryptoError = 'Cipher lemah terdeteksi dalam simulasi: gagal. Nonaktifkan cipher lemah lalu verifikasi lagi.'; gp.cryptoResult = ''; }
      else { gpSaveCfg(); gp.cryptoResult = 'Konfigurasi simulasi lulus: AES-256 at rest, TLS 1.3 in transit termasuk internal box; cipher lemah nonaktif.'; auditPush('Verifikasi kripto simulasi lulus: AES-256/TLS 1.3 (simulasi)'); fire = 'gap-p-crypto-ok'; }
    }
    else if (a === 'gp-audit-verify') {
      gp.auditError = '';
      if (auditVerify()) { gp.auditResult = 'Rantai hash valid (simulasi): ' + auditLog.length + ' entri terverifikasi.'; fire = 'gap-p-audit-verified'; }
      else { gp.auditError = 'Rantai hash rusak dalam simulasi.'; gp.auditResult = ''; }
    }
    else if (a === 'gp-audit-export') {
      gp.auditRole = gpVal('[data-gp-audit-role]') || gp.auditRole; gp.auditError = '';
      if (gp.auditRole !== 'Auditor' && gp.auditRole !== 'DPO') { gp.auditError = 'Ekspor hanya untuk Auditor/DPO. Peran terpilih: ' + gp.auditRole + '.'; gp.auditResult = ''; }
      else { gpSaveCfg(); var csv = 'hash,prev,teks\n' + auditLog.map(function (e) { return e.hash + ',' + e.prev + ',"' + String(e.text).replace(/"/g, '') + '"'; }).join('\n'); gpDownload('audit-gapp-simulasi.csv', csv); gp.auditResult = 'Audit diekspor (simulasi) oleh ' + gp.auditRole + ': ' + auditLog.length + ' entri hash-chained.'; auditPush('Ekspor audit oleh ' + gp.auditRole + ' (simulasi)'); fire = 'gap-p-audit-exported'; }
    }
    else if (a === 'gp-rpo-save') {
      gp.rpo = gpVal('[data-gp-rpo]'); gp.rto = gpVal('[data-gp-rto]'); gp.rpoError = '';
      var rn = Number(gp.rpo), ro = Number(gp.rto);
      if (!gp.rpo || !gp.rto || !(rn > 0) || !(ro > 0)) { gp.rpoError = 'Isi RPO dan RTO dengan angka jam > 0 terlebih dahulu.'; gp.rpoResult = ''; }
      else { var sv1 = gpSaveCfg(); gp.rpoResult = 'RPO/RTO ditetapkan (simulasi): RPO=' + gp.rpo + ' jam, RTO=' + gp.rto + ' jam — sebelum Gate G9.' + (sv1 ? ' Tersimpan lokal per tenant/user.' : ''); auditPush('RPO/RTO ditetapkan (simulasi)'); fire = 'gap-p-rpo-saved'; }
    }
    else if (a === 'gp-health-check') {
      gp.healthThr = gpVal('[data-gp-health-thr]'); gp.healthError = '';
      var th = Number(gp.healthThr);
      if (!gp.healthThr || !(th >= 50 && th <= 100)) { gp.healthError = 'Ambang harus angka 50–100 (%).' ; gp.healthResult = ''; }
      else { gpSaveCfg(); var warn = [38, 22, 61, (healthSim ? 92 : 44)].filter(function (v) { return v > th; }).length; gp.healthResult = 'Pemeriksaan simulasi ambang ' + gp.healthThr + '%: ' + (warn ? warn + ' metrik di atas ambang. Alert in-app simulasi ke Customer Admin.' : '0 metrik di atas ambang (disk/GPU/connector/ingestion contoh).'); auditPush('Health check simulasi ambang ' + gp.healthThr + '%: ' + warn + ' peringatan'); fire = 'gap-p-health-checked'; }
    }
    else if (a === 'gp-ret-run') {
      gp.retDomain = gpVal('[data-gp-ret-domain]') || gp.retDomain; gp.retDays = gpVal('[data-gp-ret-days]'); gp.retError = '';
      var rd = Number(gp.retDays);
      if (!gp.retDays || !(rd > 0)) { gp.retError = 'Isi retensi (hari) > 0 terlebih dahulu.'; gp.retResult = ''; }
      else { gpSaveCfg(); var ages={'Kunjungan pasien':[30,90,400,430,800],'Audit log':[10,100,200,400],'Transaksi penjualan':[60,370,500,900,950]}; var arr=ages[gp.retDomain]||[]; var del=arr.filter(function(x){return x>rd;}).length; gp.retResult = 'Deletion job simulasi selesai: domain ' + gp.retDomain + ', retensi ' + gp.retDays + ' hari, '+del+' dari '+arr.length+' record contoh berumur >'+gp.retDays+' hari dihapus dan tercatat.'; retentionRun = gp.retDomain + ' · ' + gp.retDays + ' hari · '+del+' dihapus'; auditPush('Deletion job ' + gp.retDomain + ' (simulasi): '+del+' record terverifikasi dan tercatat'); log('Penghapusan retensi (simulasi) terverifikasi dan tercatat: domain ' + gp.retDomain + ', '+del+' record.'); fire = 'gap-p-retention-run'; }
    }
    else if (a === 'gp-chat-ask') {
      gp.chatScope = gpVal('[data-gp-chat-scope]') || gp.chatScope; gp.chatTopic = gpVal('[data-gp-chat-topic]') || gp.chatTopic; gp.chatQ = gpVal('[data-gp-chat-q]'); gp.chatError = '';
      gp.chatAnswer = ''; gp.llmResult = '';
      if (!gp.chatQ) { gp.chatError = 'Tulis pertanyaan terlebih dahulu.'; }
      else if (gp.chatScope === 'semua') { gp.chatError = 'Cakupan semua unit ditolak: AI Chat hanya boleh membaca unit milik pengguna (simulasi RBAC).'; }
      else {
        gpSaveCfg();
        var metric = GP_METRICS[gp.chatTopic] || GP_METRICS.pendapatan;
        gp.chatAnswer = 'Jawaban (simulasi): ' + metric.name + ' unit milik saya = ' + metric.value + ' untuk ' + metric.unit + ' pada ' + metric.timestamp + '. Sumber: ' + metric.citation + '.';
        gp.llmResult = 'Local LLM simulasi: inferensi lokal contoh < 15 detik, tanpa panggilan API LLM eksternal. Angka identik dengan Metric Engine contoh.';
        auditPush('Query AI Chat RBAC unit milik (simulasi): ' + gp.chatTopic);
        fire = 'gap-p-chat-answered';
      }
    }
    else if (a === 'gp-narr-draft') {
      gp.narrative = gpVal('[data-gp-narrative]'); gp.narrRole = gpVal('[data-gp-narr-role]') || gp.narrRole; gp.narrError = '';
      if (!gp.narrative) { gp.narrError = 'Tulis draf narasi terlebih dahulu.'; gp.narrStatus = ''; }
      else { gpSaveCfg(); gp.narrSavedText = gp.narrative; gp.narrSavedRole = gp.narrRole; gp.narrStatus = 'Status: Draf — menunggu tinjauan manusia. Belum masuk laporan resmi.'; fire = 'gap-p-narrative-draft'; }
    }
    else if (a === 'gp-narr-approve') {
      var curNarr = gpVal('[data-gp-narrative]'); gp.narrRole = gpVal('[data-gp-narr-role]') || gp.narrRole; gp.narrError = '';
      if (!gp.narrSavedText || gp.narrStatus.indexOf('Draf') < 0) { gp.narrError = 'Simpan draf terlebih dahulu. Narasi tidak dapat disetujui sebelum berstatus draf.'; }
      else if (curNarr !== gp.narrSavedText) { gp.narrError = 'Persetujuan ditolak: draf berubah sejak disimpan. Simpan ulang draf yang ditinjau terlebih dahulu.'; }
      else if (gp.narrRole !== 'berwenang' || gp.narrSavedRole !== 'berwenang') { gp.narrError = 'Persetujuan ditolak: peran peninjau bukan role berwenang.'; }
      else { gp.narrative = gp.narrSavedText; gpSaveCfg(); gp.narrStatus = 'Status: Disetujui role berwenang (simulasi) — boleh masuk laporan resmi. Proposals remain open: ADR-32 [PROPOSED].'; fire = 'gap-p-narrative-approved'; }
    }
    else if (a === 'gp-diag-export') {
      var rv = el.querySelector('[data-gp-diag-review]'); gp.diagReviewed = !!(rv && rv.checked); gp.diagError = '';
      if (!gp.diagReviewed) { gp.diagError = 'Customer Admin harus meninjau isi bundle sebelum ekspor. Centang tinjauan terlebih dahulu.'; gp.diagResult = ''; }
      else { gpSaveCfg(); gpDownload('diagnostic-bundle-simulasi.txt', 'ESTHINK diagnostic bundle (SIMULASI)\nversi=3.0.2\nmode=' + gp.mode + '\nstatus=sehat (contoh)\nDATA OPERASIONAL: TIDAK ADA (di-scrub)\n'); gp.diagResult = 'Bundle ter-scrub diekspor (simulasi, tanpa data operasional) sesudah ditinjau Customer Admin.'; auditPush('Diagnostic bundle scrubbed diekspor sesudah review Customer Admin (simulasi)'); fire = 'gap-p-diag-exported'; }
    }
    render();
    if (fire) gpFire(fire);
  }
  function onClick(e) {
    var t = e.target.closest && e.target.closest('[data-action]'); if (!t) return;
    var a = t.getAttribute('data-action');
    if (a === 'edge-apply' && updateState !== 'applied') { applied = true; updateState = 'applied'; log('Update bundle diterapkan dalam simulasi setelah verifikasi tanda tangan contoh.'); }
    else if (a === 'edge-update-invalid') { updateState = 'rejected'; log('Update bundle ditolak dalam simulasi: signature tidak valid. Versi terpasang tidak berubah.', false); }
    else if (a === 'edge-rollback') { applied = false; updateState = 'rolledback'; log('Rollback update selesai dalam simulasi: kembali ke versi sebelumnya.'); }
    else if (a === 'edge-lic-mismatch') { licenseState = 'mismatch'; log('Lisensi ditolak dalam simulasi: fingerprint perangkat tidak cocok. Modul contoh tidak aktif.', false); }
    else if (a === 'edge-lic-expired') { licenseState = 'expired'; log('Lisensi ditolak dalam simulasi: lisensi kedaluwarsa. Modul contoh tidak aktif.', false); }
    else if (a === 'edge-lic-invalid') { licenseState = 'invalid'; log('Lisensi ditolak dalam simulasi: signature tidak valid. Modul contoh tidak aktif.', false); }
    else if (a === 'edge-lic-valid') { licenseState = 'valid'; log('Lisensi valid dimuat lagi dalam simulasi. Modul contoh aktif kembali.'); }
    else if (a === 'edge-backup-restore') { backupState = 'restored'; log('Pemulihan backup selesai dalam simulasi lokal. Uji restore nyata belum dilakukan.'); if (gp.rpo && gp.rto) { auditPush('Uji pemulihan backup simulasi lulus dengan RPO/RTO terpasang'); window.__gpBackupFire = true; } }
    else if (a === 'edge-retention') { retentionRun = nowLabel(); log('Penghapusan retensi (simulasi) terverifikasi dan tercatat.'); }
    else if (a === 'edge-health-sim') { healthSim = !healthSim; log(healthSim ? 'Peringatan kesehatan disimulasikan: Disk 92% dan suhu 87°C. Notifikasi in-app simulasi ke Customer Admin.' : 'Simulasi peringatan kesehatan dihentikan.', healthSim ? false : true); }
    else if (a.indexOf('gp-') === 0) { gpOnClick(a); render(); return; }
    else return;
    render();
    if (a === 'edge-update-invalid') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xedge-bad-bundle' }));
    else if (a === 'edge-lic-mismatch') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xedge-lic-reject' }));
    else if (a === 'edge-lic-valid') window.dispatchEvent(new CustomEvent('et:success', { detail: 'xedge-lic-valid' }));
    if (window.__gpBackupFire) { window.__gpBackupFire = false; window.dispatchEvent(new CustomEvent('et:success', { detail: 'gap-p-backup-restored' })); }
  }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; el.removeEventListener('click', onClick); };
});
