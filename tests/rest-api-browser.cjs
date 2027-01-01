// Jalankan dengan Playwright dan server statis: node tests/rest-api-browser.cjs http://localhost:8000
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function login(page, base) {
  await page.goto(base);
  await page.getByText('Retail Intelligence', { exact: true }).first().click();
  await page.getByText('analyst@kri.test').first().click();
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.locator('[data-login-email]').waitFor({ state: 'hidden' });
}

async function check(browser, base, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, isMobile: width < 600, hasTouch: width < 600, serviceWorkers: 'block' });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await login(page, base);
  await page.evaluate(() => App.navigate('esthink-sources'));
  await page.locator('[data-source-add]').waitFor();

  assert.equal(await page.locator('[data-connector-card="mongo"]').count(), 0);
  assert.equal(await page.locator('[data-connector-card="elastic"]').count(), 1);
  const dbCard = page.locator('[data-connector-card="database"]');
  assert.equal(await dbCard.count(), 1);
  assert.match(await dbCard.innerText(), /Database/);
  const gsheetRow = page.locator('[data-source-row]').filter({ hasText: 'Google Sheets · Target 2027' }).first();
  assert.equal(await gsheetRow.count(), 1);

  const apiCard = page.locator('[data-connector-card="api"]');
  assert.equal(await apiCard.count(), 1);
  assert.match(await apiCard.innerText(), /REST API/);
  assert.doesNotMatch(await apiCard.innerText(), /Menyusul/);
  await apiCard.locator('[data-admin-action="analytics-connect"]').click();
  await page.locator('[data-source-field="wiz-restUrl"]').waitFor();

  assert.match(await page.inputValue('[data-source-field="wiz-name"]'), /REST API/);
  assert.match(await page.inputValue('[data-source-field="wiz-restUrl"]'), /^https:\/\//);
  const nextBtn = page.locator('[data-source-act="wiz-next"]');

  await page.fill('[data-source-field="wiz-restUrl"]', '');
  await page.locator('[data-source-act="wiz-test"]').click();
  await page.locator('[data-wiz-test-out]').filter({ hasText: 'Endpoint HTTPS wajib diisi.' }).waitFor();
  assert.equal(await nextBtn.isDisabled(), true);

  await page.fill('[data-source-field="wiz-restUrl"]', 'http://api.contoh.co.id/v1/orders');
  await page.locator('[data-source-act="wiz-test"]').click();
  await page.locator('[data-wiz-test-out]').filter({ hasText: 'wajib memakai HTTPS' }).waitFor();
  assert.equal(await nextBtn.isDisabled(), true);

  await page.fill('[data-source-field="wiz-restUrl"]', 'https://api.perusahaan.co.id/v1/orders?updated_since=2026-11-25');
  await page.selectOption('[data-source-field="wiz-sim"]', 'cors');
  await page.locator('[data-source-act="wiz-test"]').click();
  await page.locator('[data-wiz-test-out]').filter({ hasText: 'Diblokir CORS' }).waitFor();
  assert.equal(await nextBtn.isDisabled(), true);

  await page.selectOption('[data-source-field="wiz-sim"]', 'ok');
  await page.locator('[data-source-act="wiz-test"]').click();
  await page.locator('[data-wiz-test-out]').filter({ hasText: 'Terhubung' }).waitFor();
  assert.equal(await nextBtn.isDisabled(), false);
  await nextBtn.click();

  await page.locator('[data-wiz-rest-loading]').waitFor();
  await page.locator('[data-wiz-rest-ready]').waitFor();
  assert.match(await page.locator('[data-wiz-rest-preview] pre').innerText(), /ORD-20261124-01/);
  assert.equal(await page.locator('[data-wiz-rest-mapping] tbody tr').count(), 8);
  assert.equal(await page.locator('[data-wiz-rest-table] thead th').count(), 8);
  assert.equal(await page.locator('[data-wiz-rest-table] tbody tr').count(), 6);
  assert.equal(await nextBtn.isDisabled(), false);

  await page.selectOption('[data-source-field="wiz-restPreviewSim"]', 'empty');
  await page.locator('[data-wiz-rest-loading]').waitFor();
  await page.locator('[data-wiz-rest-empty]').waitFor();
  assert.match(await page.locator('[data-wiz-rest-empty]').innerText(), /kosong/);
  assert.equal(await nextBtn.isDisabled(), true);

  await page.selectOption('[data-source-field="wiz-restPreviewSim"]', 'cors');
  await page.locator('[data-wiz-rest-loading]').waitFor();
  const cors = page.locator('[data-wiz-rest-error][data-rest-error="cors"]');
  await cors.waitFor();
  assert.match(await cors.innerText(), /CORS/);
  assert.equal(await nextBtn.isDisabled(), true);

  await page.selectOption('[data-source-field="wiz-restPreviewSim"]', 'error');
  await page.locator('[data-wiz-rest-loading]').waitFor();
  await page.locator('[data-wiz-rest-error][data-rest-error="other"]').waitFor();
  assert.match(await page.locator('[data-wiz-rest-error]').innerText(), /500/);
  assert.equal(await nextBtn.isDisabled(), true);

  await page.selectOption('[data-source-field="wiz-restPreviewSim"]', 'ok');
  await page.locator('[data-wiz-rest-loading]').waitFor();
  await page.locator('[data-wiz-rest-ready]').waitFor();

  await page.fill('[data-rest-map-name="0"]', '');
  await page.waitForFunction(() => document.querySelector('[data-source-act="wiz-next"]').disabled);
  assert.match(await page.locator('[data-wiz-rest-map-error]').innerText(), /tidak boleh kosong/);
  await page.fill('[data-rest-map-name="0"]', 'id');
  await page.waitForFunction(() => !document.querySelector('[data-source-act="wiz-next"]').disabled);
  await nextBtn.click();

  await page.locator('[data-source-field="wiz-mode"]').waitFor();
  assert.deepEqual(await page.locator('[data-source-field="wiz-mode"] option').allTextContents(), ['Terjadwal', 'Manual']);
  await page.locator('[data-source-act="wiz-back"]').click();
  await page.locator('[data-wiz-rest-ready]').waitFor();
  assert.match(await page.locator('[data-wiz-rest-preview] pre').innerText(), /ORD-20261124-01/);
  assert.equal(await nextBtn.isDisabled(), false);
  await nextBtn.click();
  await page.locator('[data-source-field="wiz-mode"]').waitFor();
  await page.locator('[data-source-act="wiz-back"]').click();
  await page.locator('[data-wiz-rest-ready]').waitFor();
  await page.locator('[data-source-act="wiz-back"]').click();
  await page.locator('[data-source-field="wiz-restUrl"]').waitFor();
  await page.fill('[data-source-field="wiz-restUrl"]', 'https://api.perusahaan.co.id/v1/orders?versi=2');
  await page.locator('[data-source-act="wiz-test"]').click();
  await page.locator('[data-wiz-test-out]').filter({ hasText: 'Terhubung' }).waitFor();
  await nextBtn.click();
  await page.locator('[data-wiz-rest-loading]').waitFor();
  await page.locator('[data-wiz-rest-ready]').waitFor();
  assert.equal(await nextBtn.isDisabled(), false);
  await nextBtn.click();
  await page.locator('[data-source-field="wiz-mode"]').waitFor();
  await nextBtn.click();
  await page.locator('[data-source-field="wiz-restUrl"]').waitFor({ state: 'hidden' });

  const row = page.locator('[data-source-row]').filter({ hasText: 'REST API · Order Eksternal' }).first();
  await row.waitFor();
  assert.match(await row.innerText(), /Simulasi/);
  const saved = await page.evaluate(async () => {
    const B = await App.lib('lib/biStudio.js');
    const st = B.loadStudio();
    const s = (st.sources || []).find(x => x.connector === 'api');
    return s ? {
      id: s.id, endpoint: s.restEndpoint, tableId: s.restTableId, tableName: s.restTableName,
      mapping: (s.restMapping || []).length, auth: s.restAuthMode, authHeader: s.restAuthHeader,
      params: s.restParams, headers: s.restHeaders, pagination: s.restPagination, tables: s.tables,
      restSimulated: s.restSimulated, mode: s.mode
    } : null;
  });
  assert.ok(saved);
  assert.equal(saved.endpoint, 'https://api.perusahaan.co.id/v1/orders');
  assert.equal(saved.tableId, 'rest_orders');
  assert.equal(saved.tableName, 'orders');
  assert.equal(saved.mapping, 8);
  assert.equal(saved.auth, 'api-key');
  assert.equal(saved.authHeader, 'X-API-Key');
  assert.deepEqual(saved.tables, ['rest_orders']);
  assert.equal(saved.restSimulated, true);
  assert.equal(saved.mode, 'Terjadwal');
  assert.ok(!JSON.stringify(saved).includes('kunci-contoh-simulasi'));
  const storageText = await page.evaluate(() => {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      out.push(k + '=' + localStorage.getItem(k));
    }
    return out.join('\n');
  });
  assert.ok(!storageText.includes('kunci-contoh-simulasi'));
  assert.ok(!storageText.includes('sandi-contoh'));

  await row.locator('[data-source-detail]').click();
  await page.locator('[data-va3-body]').waitFor();
  assert.match(await page.locator('[data-va3-body]').innerText(), /Simulasi read-only/);
  assert.match(await page.locator('[data-va3-body]').innerText(), /kredensial tidak disimpan/);
  assert.ok(await page.locator('[data-va3-body] table tbody tr').count() >= 5);
  await page.locator('[data-va3-close]').click();
  await page.locator('[data-va3-body]').waitFor({ state: 'hidden' });

  await page.reload();
  await page.locator('[data-source-add]').waitFor();
  const rowReopen = page.locator('[data-source-row]').filter({ hasText: 'REST API · Order Eksternal' }).first();
  await rowReopen.waitFor();
  await rowReopen.locator('[data-source-detail]').click();
  await page.locator('[data-va3-body]').waitFor();
  assert.match(await page.locator('[data-va3-body]').innerText(), /orders/);
  assert.ok(await page.locator('[data-va3-body] table tbody tr').count() >= 5);
  await page.locator('[data-source-question]').click();
  await page.locator('[data-q-source]').waitFor();
  assert.equal(await page.inputValue('[data-q-source]'), saved.id);
  assert.match(await page.locator('[data-q-source] option:checked').innerText(), /REST API · Order Eksternal/);
  assert.equal(await page.inputValue('[data-q-table]'), 'rest_orders');
  assert.match(await page.locator('[data-q-panel]').innerText(), /Total jumlah/);
  await page.locator('[data-q-run]').click();
  await page.locator('[data-q-preview][data-state="ready"]').waitFor();
  assert.equal(await page.locator('[data-q-preview] tbody tr').count(), 6);
  await page.fill('[data-q-name]', 'Total order REST');
  await page.locator('[data-q-save]').click();
  await page.getByText('Question "Total order REST" tersimpan.', { exact: true }).waitFor();
  const qSaved = await page.evaluate(async () => {
    const B = await App.lib('lib/biStudio.js');
    const st = B.loadStudio();
    const q = (st.questions || []).find(x => x.name === 'Total order REST');
    return q ? { sourceId: q.sourceId, table: q.table, base: q.base, dims: q.dims, measures: q.measures } : null;
  });
  assert.ok(qSaved);
  assert.equal(qSaved.sourceId, saved.id);
  assert.equal(qSaved.table, 'orders');
  assert.equal(qSaved.base, 'rest_orders');
  assert.ok(qSaved.measures.length >= 1);
  await page.locator('[data-q-to-model]').click();
  await page.locator('[data-q-model-mode]').waitFor();
  assert.equal(await page.inputValue('[data-q-model-mode]'), 'Terjadwal');
  assert.equal(await page.locator('[data-q-model-mode] option[value="Live"]').isDisabled(), true);
  await page.locator('[data-q-model-cancel]').click();
  await page.locator('[data-q-model-mode]').waitFor({ state: 'hidden' });

  await page.evaluate(() => App.navigate('esthink-sources'));
  await page.locator('[data-source-add]').waitFor();
  assert.equal(await page.locator('[data-connector-card="mongo"]').count(), 0);
  const gsheetAgain = page.locator('[data-source-row]').filter({ hasText: 'Google Sheets · Target 2027' }).first();
  await gsheetAgain.locator('[data-source-detail]').click();
  await page.locator('[data-va3-body]').waitFor();
  assert.match(await page.locator('[data-va3-body]').innerText(), /Tab terpilih/);
  await page.locator('[data-va3-close]').click();
  await page.locator('[data-va3-body]').waitFor({ state: 'hidden' });
  await page.locator('[data-connector-card="database"] [data-admin-action="analytics-connect"]').click();
  await page.locator('[data-source-field="wiz-dbType"]').waitFor();
  assert.deepEqual(await page.locator('[data-source-field="wiz-dbType"] option').allTextContents(), ['PostgreSQL', 'MySQL', 'SQL Server']);
  await page.locator('[data-va3-close]').click();
  await page.locator('[data-source-field="wiz-dbType"]').waitFor({ state: 'hidden' });

  assert.deepEqual(errors, []);
  console.log(width, 'OK: REST API sukses, validasi, loading/kosong/CORS/error, simpan, buka ulang, Question, Model, regresi Database/Google Sheets; without MongoDB card');
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try { await Promise.all([1440, 390].map(width => check(browser, process.argv[2], width))); }
  finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
