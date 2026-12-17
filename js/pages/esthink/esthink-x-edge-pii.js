// PII Policy — port of HEAD:src/screens/esthink/expansion/EdgeCompliance.jsx (PiiPolicy)
// Lib: lib/esthinkExpansion.js.
// Simulasi UI lokal saja: payload contoh di halaman ini fiktif dan tidak memakai PII nyata.
App.page('esthink-x-edge-pii', async function (el, ctx) {
  var h = App.h, ui = App.ui, X;
  try { X = await App.lib('lib/esthinkExpansion.js'); }
  catch (e) { el.innerHTML = String(ui.errorState({ message: e.message })); return function () {}; }
  var disposed = false;
  // State lokal simulasi (reset saat unmount). Tidak pernah menyimpan nilai PII mentah.
  var localQuarantine = []; // {at, reason, names:[field names only], records}
  var simResult = null;    // {allowed:[names], dropped:[names]}
  var ALLOWED = (X.PII_FIELDS || []).map(function (f) { return f.field; });
  // Payload contoh fiktif. Hanya NAMA field yang dipakai; nilai sengaja tidak ada.
  // Nama yang cocok dengan PII_FIELDS lolos; nama lain (nama_ibu_kandung, telepon_rumah) di luar allowlist.
  var SIM_FIELDS = ['No. rekam medis', 'Tanggal lahir', 'Diagnosa (ICD-10)', 'nama_ibu_kandung', 'telepon_rumah'];
  function badge(ok, children) { return h`<span class="badge ${ok ? 'badge-up' : 'badge-warn'}" style="font-size:9px">${children}</span>`; }
  function nowLabel() {
    try { return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' · simulasi lokal'; }
    catch (e) { return 'Simulasi lokal'; }
  }

  function runAllowlistSim() {
    // Klasifikasi hanya berdasarkan nama field terhadap allowlist. Nilai payload tidak dibaca/ditampilkan.
    var allowed = [], dropped = [];
    SIM_FIELDS.forEach(function (name) {
      if (ALLOWED.indexOf(name) >= 0) allowed.push(name); else dropped.push(name);
    });
    simResult = { allowed: allowed, dropped: dropped };
    if (dropped.length) {
      localQuarantine.unshift({
        at: nowLabel(),
        reason: 'Field di luar allowlist di-drop dan dilaporkan (simulasi): ' + dropped.join(', ') + '. Record ditahan di karantina lokal simulasi, bukan diteruskan.',
        names: dropped.slice(), records: 1
      });
    }
  }

  function render() {
    if (disposed) return;
    var failed = X.PII_FIELDS.filter(function (f) { return f.test.indexOf('Lulus') !== 0; }).length;
    var quarantined = X.PII_QUARANTINE.reduce(function (a, q) { return a + q.records; }, 0)
      + localQuarantine.reduce(function (a, q) { return a + q.records; }, 0);
    var body = h`
      ${ui.inlineNotice({ tone: 'info', body: 'Baseline regulasi: UU 27/2022 PDP dan PMK 24/2022 RME. Record yang gagal di-scrub tidak masuk analitik dan dikarantina (ADR-30). Halaman ini hanya simulasi UI lokal: tidak ada PII nyata, tidak ada klaim kriptografi teruji, dan nilai payload tidak pernah ditampilkan.' })}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:14px 0">
        ${ui.kpiCard({ label: 'Field diatur', value: String(X.PII_FIELDS.length), icon: 'ShieldCheck' })}
        ${ui.kpiCard({ label: 'Uji gagal', value: String(failed), tone: failed ? 'warn' : 'up', sub: 'perlu perbaikan aturan' })}
        ${ui.kpiCard({ label: 'Record dikarantina', value: String(quarantined), tone: quarantined ? 'warn' : 'up', sub: 'termasuk karantina simulasi halaman ini' })}
      </div>
      ${ui.sectionCard({ title: 'Simulasi allowlist & karantina', sub: 'Payload contoh fiktif. Nilai field sengaja tidak ada di UI — hanya nama field yang diuji terhadap allowlist.', body: h`
        <p style="font-size:12px;color:var(--text-300);margin:0 0 8px">Field contoh yang diuji (nama saja, tanpa nilai): <span style="font-family:var(--font-mono)">${SIM_FIELDS.join(', ')}</span></p>
        <button type="button" class="btn-sm" data-action="pii-run-allowlist" aria-label="Jalankan simulasi allowlist">Jalankan simulasi allowlist</button>
        <div aria-live="polite" aria-atomic="true">
        ${simResult ? h`<div style="margin-top:10px;display:grid;gap:6px" data-testid="pii-sim-result">
          <div style="font-size:12px"><strong>Lolos allowlist (${simResult.allowed.length}):</strong> <span style="color:var(--text-300)">${simResult.allowed.length ? simResult.allowed.join(', ') : '—'}</span></div>
          <div style="font-size:12px" role="${simResult.dropped.length ? 'alert' : ''}"><strong>Di luar allowlist — di-drop & dilaporkan (${simResult.dropped.length}):</strong> <span style="color:var(--warn)">${simResult.dropped.length ? simResult.dropped.join(', ') : '—'}</span></div>
          ${simResult.dropped.length ? h`<div style="font-size:12px;color:var(--text-200)">Record gagal scrub masuk karantina simulasi di bawah. Nilai PII tidak ditampilkan di mana pun pada halaman ini.</div>` : ''}
        </div>` : ''}
        </div>` })}
      ${ui.sectionCard({ title: 'Aturan per field', sub: 'Metode scrub dan hasil uji terakhir', style: 'margin-top:14px', body: h`
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px">
          ${X.PII_FIELDS.map(function (f) {
            var ok = f.test.indexOf('Lulus') === 0;
            return h`<div class="card" style="padding:12px 14px;border-top:3px solid ${ok ? 'var(--up)' : 'var(--warn)'}">
              <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:12.5px;font-weight:600">${f.field}</span>${badge(ok, f.test)}</div>
              <div style="font-size:11.5px;color:var(--text-200);margin-top:6px">${f.method}</div>
              <div style="font-size:11px;color:var(--text-300);margin-top:4px">Contoh hasil: <span style="font-family:var(--font-mono)">${f.sample}</span></div>
            </div>`;
          })}
        </div>` })}
      ${ui.sectionCard({ title: 'Karantina', sub: 'Record yang ditahan karena gagal de-identifikasi. Isi hanya alasan dan nama field — tanpa nilai PII.', style: 'margin-top:14px', body: h`
        <div style="display:grid;gap:8px" data-testid="pii-quarantine">
          ${localQuarantine.length ? localQuarantine.map(function (q) {
            return h`<div class="card" style="padding:10px 14px;display:flex;flex-direction:row;gap:14px;align-items:center;flex-wrap:wrap;border-left:3px solid var(--warn)">
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${q.at}</span>
              <span style="font-size:12px;flex:1">${q.reason}</span>
              <span style="font-size:11.5px;color:var(--text-300)">field: ${q.names.join(', ')} · ${q.records} record</span>
            </div>`;
          }) : ''}
          ${X.PII_QUARANTINE.map(function (q) {
            return h`<div class="card" style="padding:10px 14px;display:flex;flex-direction:row;gap:14px;align-items:center;flex-wrap:wrap;border-left:3px solid var(--warn)">
              <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-300)">${q.at}</span>
              <span style="font-size:12px;flex:1">${q.reason}</span>
              <span style="font-size:11.5px;color:var(--text-300)">${q.source} · ${q.records} record</span>
            </div>`;
          })}
        </div>` })}`;
    el.innerHTML = String(ui.esthinkPage({ title: 'PII Policy', domain: 'Edge & Compliance', subtitle: 'Aturan de-identifikasi field di connector SIMRS, hasil uji, dan record yang dikarantina', body: body }));
  }
  function onClick(e) {
    var t = e.target.closest && e.target.closest('[data-action="pii-run-allowlist"]'); if (!t) return;
    runAllowlistSim(); render();
    if (simResult && simResult.dropped.indexOf('nama_ibu_kandung') >= 0 && simResult.dropped.indexOf('telepon_rumah') >= 0) window.dispatchEvent(new CustomEvent('et:success', { detail: 'xedge-pii-run' }));
  }
  el.addEventListener('click', onClick); render();
  return function () { disposed = true; el.removeEventListener('click', onClick); };
});
