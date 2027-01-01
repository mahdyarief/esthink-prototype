// Jalankan dengan Playwright dan server statis: node tests/studio-paths.cjs http://localhost:8000
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function check(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, isMobile: width < 600, hasTouch: width < 600 });
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const click = selector => page.locator(selector).click();
  const value = selector => page.inputValue(selector);
  const metric = '[data-bi-metric-field=label]';
  const menu = '[data-q-add-menu=measure]';
  /** Pilih dua metrik dasar pertama yang satuannya boleh digabung dengan operasi itu. */
  const formula = async () => { await page.selectOption('[data-bi-metric-field=a]', { index: 1 }); await page.selectOption('[data-bi-metric-field=b]', { index: 2 }); };
  page.setDefaultTimeout(8000);
  await page.goto(process.argv[2]);
  await page.getByText('Retail Intelligence', { exact: true }).first().click();
  await page.getByText('analyst@kri.test').first().click();
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.locator("[data-login-email]").waitFor({ state: "hidden" });
  await page.evaluate(() => App.navigate('esthink-sources'));
  await page.locator('[data-source-add]').waitFor();
  if (width >= 1024) {
    const group = name => page.locator('[data-studio-group="' + name + '"]').first().evaluate(el => {
      const ids = [];
      for (let item = el.nextElementSibling; item?.hasAttribute('data-nav'); item = item.nextElementSibling) ids.push(item.dataset.nav);
      return ids;
    });
    assert.deepEqual(await group('Siapkan data'), ['esthink-sources', 'esthink-bi-prep', 'esthink-bi-model', 'esthink-bi-metric']);
    assert.deepEqual(await group('Analisis'), ['esthink-bi-explore', 'esthink-bi-question']);
    assert.deepEqual((await group('Sajikan')).slice(0, 2), ['esthink-bi-builder', 'esthink-bi-dash']);
    assert.ok((await group('Monitoring')).includes('esthink-bi-pipeline'));
  }
  await click('[data-source-add]');
  await click('[data-connector=database][data-source-act]');
  const next = () => click('[data-source-act=wiz-next]');
  await next();
  await click('[data-source-act=wiz-test]');
  await next();
  await next();
  await next();
  const start = new URLSearchParams((await page.getAttribute('[data-source-next] [data-start-question]', 'href')).split('?')[1]);
  const source = start.get('source');
  assert.match(source, /^src-/);
  assert.equal(start.get('table'), 'public.penjualan_harian');
  assert.deepEqual(await page.locator('[data-bi-step]').allTextContents(),
    ['Data Source', 'Data Prep', 'Model Data', 'Metric Builder', 'Data Explorer', 'Question', 'Report Builder', 'Dashboard']);
  // Tabel lain dipilih dari daftar tabel sumbernya.
  const startFrom = async (action, table) => {
    await click('[data-source-detail=src-esthink]');
    await click('dialog [data-start-' + action + '][href*="table=' + table + '"], [role=dialog] [data-start-' + action + '][href*="table=' + table + '"]');
  };

  async function dashboard(name, expectedTable, expectedSource) {
    assert.equal(await value('[data-q-source]'), expectedSource);
    assert.equal(await value('[data-q-table]'), expectedTable);
    await page.fill('[data-q-name]', name);
    await click('[data-q-run]');
    await click('[data-q-save]');
    await click('[data-q-dashboard]');
    await page.waitForURL(/esthink-bi-dash\?open=/);
    await page.getByText(name, { exact: true }).first().waitFor();
    const result = await page.evaluate(() => {
      const B = App.libSync('lib/biStudio.js'), st = B.loadStudio();
      B.syncModelTables(st);
      const d = st.dashboards.find(x => x.id === new URLSearchParams(location.hash.split('?')[1]).get('open'));
      const ds = st.datasets.find(x => x.id === d.dataset);
      const q = st.questions.find(x => x.id === ds.questionId);
      const v = d.visuals[0], opts = { ...d.range, measureDefs: st.measures, calcDefs: st.calcs };
      const actual = window.__biStudio.visualData(B, v, opts);
      const preview = B.runQuestion(q, st);
      return { error:preview.error, name:q.name, source:q.sourceId, status:d.status, base:q.base,
        actual:actual.rows.map(r => v.values.map(id => r[id])),
        preview:preview.rows.map(r => q.measures.map(id => r[id])) };
    });
    assert.equal(result.name, name);
    assert.equal(result.source, expectedSource);
    assert.equal(result.status, 'Draf');
    assert.ok(result.preview.length, result.error || result.name);
    assert.deepEqual(result.actual, result.preview);
    console.log(width, name, result.base, result.actual.length, 'baris', result.actual[0]);
    await page.evaluate(() => App.navigate('esthink-sources'));
  }

  await click('[data-source-next] [data-start-question]');
  await page.locator('[data-q-rm][data-id="agg:transactions:trx:sum"]').waitFor();
  await dashboard('Jumlah transaksi', 'public.penjualan_harian', source);

  await startFrom('prep', 'transactions');
  await click('[data-bi-prep-test]');
  await click('[data-bi-prep-publish]');
  await click('[data-bi-prep-run]');
  const output = new URLSearchParams((await page.getAttribute('[data-start-metric]', 'href')).split('?')[1]).get('table');
  assert.match(output, /^mdl_ds-pipe-/);
  await click('[data-start-question]');
  assert.equal(await value('[data-q-table]'), output);
  await page.goBack();
  await click('[data-start-metric]');
  await formula();
  await page.fill(metric, 'Rasio hasil Prep');
  await page.selectOption('[data-bi-metric-field=op]', '+');
  await click('[data-bi-metric-save]');
  await click('[data-use-question]');
  await page.getByText('Rasio hasil Prep', { exact:true }).first().waitFor();
  await dashboard('Hasil Prep', output, 'src-esthink');

  await startFrom('metric', 'transactions');
  await formula();
  await page.fill(metric, 'Nilai per transaksi');
  await click('[data-bi-metric-save]');
  await click('[data-use-question]');
  await page.fill('[data-q-name]', 'Nama draf');
  await page.fill('[data-q-desc]', 'Deskripsi draf');
  await page.selectOption('[data-q-order]', 'outlet');
  await page.selectOption('[data-q-order-dir]', 'desc');
  await page.fill('[data-q-limit]', '8');
  await page.locator('[data-q-limit]').blur();
  for (const cancel of [true, false]) {
    await click(menu + ' > summary');
    const text = await page.locator(menu).innerText();
    for (const label of ['Metrik dasar', 'Metrik tersimpan', 'Buat metrik baru']) assert.ok(text.includes(label));
    await click('[data-q-create-metric]');
    await formula();
    await page.fill(metric, cancel ? 'Dibatalkan' : 'Metrik kedua');
    if (cancel) await click('[data-bi-metric-close]');
    else { await click('[data-bi-metric-save]'); await click('[data-use-question]'); }
    assert.equal(await value('[data-q-name]'), 'Nama draf');
    assert.equal(await value('[data-q-desc]'), 'Deskripsi draf');
    assert.equal(await value('[data-q-order]'), 'outlet');
    assert.equal(await value('[data-q-order-dir]'), 'desc');
    assert.equal(await value('[data-q-limit]'), '8');
    assert.equal(await page.locator('[data-tone=metric]').count(), cancel ? 1 : 2);
  }
  await click(menu + ' > summary');
  await click(menu + ' summary:has-text("Metrik tersimpan")');
  await click('[data-q-add=measure][data-id=transaksi]');
  await click(menu + ' > summary');
  await click(menu + ' summary:has-text("Metrik dasar")');
  await click(menu + ' details details:has([data-id="agg:transactions:trx:avg"]) summary');
  await click('[data-q-add=measure][data-id="agg:transactions:trx:avg"]');
  assert.equal(await page.locator('[data-tone=metric]').count(), 4);
  await dashboard('Tanpa Prep', 'transactions', 'src-esthink');
  await page.locator('[data-explore-source]').waitFor();
  await page.evaluate(() => App.navigate('esthink-bi-explore', {
    source:'src-pg-hris', table:'attendance', model:'ds-kinerja', ukuran:'pendapatan'
  }));
  await page.locator('[data-explore-preview]:has-text("staff_present")').waitFor();
  assert.equal(await page.locator('[data-explore-preview] tbody tr').count(), 5);
  assert.equal(await value('[data-bi-explore-ds]'), '');
  assert.equal(await page.locator('[data-bi-explore-summary]').count(), 0);
  assert.doesNotMatch(page.url(), /model=|pendapatan/);
  assert.match(await page.textContent('[data-bi-explore-ds]'), /Contoh · Kinerja Outlet/);
  await page.selectOption('[data-bi-explore-ds]', 'ds-kinerja');
  await page.locator('[data-bi-explore-summary]').waitFor();
  await click('[data-explore-back]');
  await click('[data-start-question]');
  const hrSum = '[data-q-rm][data-id="agg:attendance:staff_planned:sum"]';
  await page.locator(hrSum).waitFor();
  assert.doesNotMatch(await page.textContent(menu), /pendapatan|revenue|Nilai per transaksi/i);
  await click('[data-q-run]');
  await page.locator('[data-q-preview] tbody tr').first().waitFor();
  await page.selectOption('[data-q-source]', 'src-esthink');
  await page.selectOption('[data-q-table]', 'transactions');
  assert.match(await page.textContent(menu), /Nilai per transaksi/);
  assert.doesNotMatch(await page.textContent(menu), /staff_present/);
  await page.selectOption('[data-q-source]', source);
  assert.equal(await value('[data-q-table]'), 'public.penjualan_harian');
  assert.doesNotMatch(await page.textContent(menu), /Nilai per transaksi/);
  await page.selectOption('[data-q-order]', 'agg:transactions:trx:sum');
  await page.selectOption('[data-q-source]', 'src-pg-hris');
  await page.locator(hrSum).waitFor();
  assert.equal(await value('[data-q-order]'), '');
  assert.doesNotMatch(await value('[data-q-name]'), /transaksi/i);
  await click(menu + ' > summary');
  await click('[data-q-create-metric]');
  await page.fill(metric, 'Proporsi staf');
  assert.doesNotMatch(await page.textContent('[data-bi-metric-field=a]'), /pendapatan|revenue/i);
  assert.equal(await page.locator('[data-bi-metric-id]:has-text("Nilai per transaksi")').count(), 0);
  await click('[data-bi-metric-save]');
  await click('[data-use-question]');
  await page.locator(hrSum).waitFor();
  assert.equal(await page.locator('[data-tone=metric]').count(), 2);
  await page.selectOption('[data-q-source]', 'src-esthink');
  await page.selectOption('[data-q-table]', 'transactions');
  assert.doesNotMatch(await page.textContent(menu), /Proporsi staf/);
  await page.selectOption('[data-q-source]', 'src-pg-hris');
  assert.match(await page.textContent(menu), /Proporsi staf/);
  await page.evaluate(() => App.navigate('esthink-bi-question', {
    source:'src-pg-hris', table:'attendance', metric:'pendapatan', open:'q-kehadiran-staf'
  }));
  await page.waitForURL(url => !url.hash.includes('pendapatan') && !url.hash.includes('open='));
  await page.locator(hrSum).waitFor();
  await page.evaluate(() => App.navigate('esthink-bi-metric'));
  await page.locator('[data-bi-metric-field=a]').waitFor();
  assert.doesNotMatch(await page.textContent('[data-bi-metric-field=a]'), /pendapatan|revenue/i);
  if (width >= 1024) await click('[data-bi-step="esthink-bi-explore"]');
  else await page.evaluate(() => App.navigate('esthink-bi-explore'));
  assert.equal(await value('[data-explore-table]'), 'attendance');
  console.log(width, 'HRIS, transaksi, model eksplisit, agregasi dan rumus OK');
  assert.deepEqual(errors, []);
  await page.close();
}
(async () => {
  const browser = await chromium.launch();
  try { await Promise.all([1440, 390].map(width => check(browser, width))); }
  finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
