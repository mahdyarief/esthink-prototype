// node tests/metric-units.cjs http://localhost:8000 (Playwright)
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function check(browser) {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.argv[2]);
  await page.getByText('Retail Intelligence', { exact: true }).first().click();
  await page.getByText('analyst@kri.test').first().click();
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await page.locator('[data-login-email]').waitFor({ state: 'hidden' });
  await page.evaluate(async () => {
    const B = await App.lib('lib/biStudio.js');
    const state = B.loadStudio() || B.seedStudio();
    // Dua agregasi identik dengan ID berbeda menghasilkan pembagi nol.
    state.measures.push({ ...state.measures.find(m => m.id === 'pendapatan'), id: 'copy', label: 'Salinan' });
    state.calcs.push({ id: 'zero', label: 'Nol', a: 'pendapatan', op: '-', b: 'copy', scale: 1, fmt: 'idr' });
    B.saveStudio(state);
    App.navigate('esthink-bi-metric');
  });
  const field = name => page.locator('[data-bi-metric-field="' + name + '"]');
  const cases = [
    ['pendapatan', '+', 'rpv', 'idr', '1', /menjumlahkan.*pengunjung/],
    ['rpv', '-', 'atv', 'idr', '1', /tidak sama.*transaksi/],
    ['pendapatan', '+', 'biaya_energi', 'idr', '1'],
    ['pendapatan', '/', 'pengunjung', 'idr', '1'],
    ['rpv', '+', 'previous', 'idr', '1'],
    ['transaksi', '/', 'pengunjung', 'pct', '100'],
    ['transaksi', '/', 'pengunjung', 'pct', '1', /skala 100/],
    ['pendapatan', '*', 'biaya_energi', 'idr', '1', /dua Rupiah/],
    ['pendapatan', '/', 'zero', 'dec', '1', /Pembagi nol/],
    ['pendapatan', '/', 'pengunjung', 'idr', '', /Skala harus/],
  ];
  let previous, passed = 0;
  for (const [i, [a, op, b, fmt, scale, error]] of cases.entries()) {
    const label = 'Uji ' + i + ' ' + [a, op, b, fmt, scale].join(' ');
    if (!await field('label').isVisible()) await page.click('[data-bi-metric-new]');
    await field('label').fill(label);
    for (const [key, value] of Object.entries({ a, op, b: b === 'previous' ? previous : b, fmt }))
      await field(key).selectOption(value);
    await field('scale').fill(scale);
    const preview = await page.innerText('[data-bi-metric-form-status]');
    await page.click('[data-bi-metric-save]');
    const saved = await page.evaluate(async label =>
      (await App.lib('lib/biStudio.js')).loadStudio().calcs.find(m => m.label === label.trim()), label);
    const message = (await page.locator('[data-bi-metric-error]').allInnerTexts()).join(' ').trim();
    console.log(label, saved?.status || message, b === 'zero' ? preview : '');
    if (saved) previous = saved.id;
    if (error ? !saved && error.test(message) && (b !== 'zero' || /N\/A.*Nol.*0/s.test(preview)) : saved?.status === 'Draft') passed++;
  }
  console.log(passed + '/' + cases.length);
  // Operator rusak tidak bisa dipilih melalui kontrol biasa.
  await field('label').fill('Operator rusak');
  await field('scale').fill('1');
  await field('op').evaluate(select => select.add(new Option('?', '?')));
  await field('op').selectOption('?');
  await page.click('[data-bi-metric-save]');
  assert.match(await page.innerText('[data-bi-metric-error=b]'), /tidak bisa dihitung/);
  assert.equal(await page.evaluate(async () => (await App.lib('lib/biStudio.js')).loadStudio()
    .calcs.some(m => m.label === 'Operator rusak')), false);
  console.log('Operator rusak ditolak');
  assert.deepEqual(errors, []);
  assert.equal(passed, cases.length);
}

chromium.launch().then(async browser => {
  try { await check(browser); } finally { await browser.close(); }
});
