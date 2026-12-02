// App E2E (Milo's build). Skipped until public/index.html exists. Selectors follow Milo's hooks:
// data-testid add-upload (file input), sample-fruits, sample-baboon, tray, palette, swatch, library, library-item,
// entry-dialog, undo-delete, settings, engine-status, banner-error; window.__app={vision,db} only with ?test;
// window.__appReady = true once wired. Role names follow Wren's copy (docs/design/flow-and-states.md).
// UNVERIFIED until first run against the real build: exact button names (Delete, Try again, Start fresh) and
// the Settings/Entry-detail open gestures.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { openApp, HAS_APP, pageExists, FIXTURES, SAMPLES, swatchHex, rgbDistance, axeSeriousViolations } from './helpers.mjs';

const skip = HAS_APP ? false : 'public/index.html does not exist yet';
const T = (name, fn) => test(name, { skip, timeout: 45000 }, fn);
const tid = (page, id) => page.getByTestId(id);
const PALETTE_WAIT = { timeout: 15000 };

async function withApp(opts, fn) {
  const app = await openApp(opts);
  try { await fn(app); } finally { await app.close(); }
}

T('sample photo -> palette -> saved -> still in the library after reload', async () => withApp({}, async ({ page, diagnostics }) => {
  await tid(page, 'sample-fruits').click();
  await tid(page, 'palette').waitFor(PALETTE_WAIT);
  assert.ok(await tid(page, 'swatch').count() >= 3, 'at least 3 swatches');
  await tid(page, 'library-item').first().waitFor(PALETTE_WAIT);
  assert.equal(await tid(page, 'library-item').count(), 1);
  await page.reload();
  await page.waitForFunction(() => window.__appReady === true);
  await tid(page, 'library-item').first().waitFor(PALETTE_WAIT);
  assert.equal(await tid(page, 'library-item').count(), 1, 'persisted across reload');
  assert.deepEqual(diagnostics.pageErrors, []);
}));

T('both samples saved: two library items, newest first', async () => withApp({}, async ({ page }) => {
  await tid(page, 'sample-fruits').click();
  await tid(page, 'library-item').first().waitFor(PALETTE_WAIT);
  await tid(page, 'add-upload').setInputFiles(path.join(SAMPLES, 'baboon.jpg'));   // the sample buttons are hidden once a result is shown
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=library-item]').length === 2, null, PALETTE_WAIT);
  assert.equal(await tid(page, 'library-item').count(), 2);
}));

T('upload three-bands-rgb.png -> 3 swatches close to red, green, blue', async () => withApp({}, async ({ page }) => {
  await tid(page, 'add-upload').setInputFiles(path.join(FIXTURES, 'three-bands-rgb.png'));
  await tid(page, 'palette').waitFor(PALETTE_WAIT);
  const sw = tid(page, 'swatch');
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=swatch]').length >= 3, null, PALETTE_WAIT);
  assert.equal(await sw.count(), 3);
  const hexes = [];
  for (let i = 0; i < 3; i++) hexes.push(await swatchHex(sw.nth(i)));
  for (const want of ['#ff0000', '#00ff00', '#0000ff']) {
    assert.ok(Math.min(...hexes.map((h) => rgbDistance(h, want))) < 30, `${want} among ${hexes}`);
  }
}));

T('delete -> Undo restores in place -> reload keeps it; a deleted entry stays deleted after reload', async () => withApp({}, async ({ page }) => {
  await tid(page, 'sample-fruits').click();
  await tid(page, 'library-item').first().waitFor(PALETTE_WAIT);
  await tid(page, 'library-item').first().click();
  const dlg = tid(page, 'entry-dialog'); await dlg.waitFor();
  await dlg.getByRole('button', { name: /delete/i }).click();
  await tid(page, 'undo-delete').waitFor();
  assert.equal(await tid(page, 'library-item').count(), 0);
  await tid(page, 'undo-delete').click();
  await tid(page, 'library-item').first().waitFor();
  await page.reload(); await page.waitForFunction(() => window.__appReady === true);
  await tid(page, 'library-item').first().waitFor();
  // delete for real, reload: gone, and the Undo is not offered any more (A3)
  await tid(page, 'library-item').first().click();
  await tid(page, 'entry-dialog').getByRole('button', { name: /delete/i }).click();
  await tid(page, 'undo-delete').waitFor();
  await page.reload(); await page.waitForFunction(() => window.__appReady === true);
  assert.equal(await tid(page, 'library-item').count(), 0);
  assert.equal(await tid(page, 'undo-delete').isVisible(), false);
}));

T('reset.html: reset deletes the library; first-run copy returns', async () => withApp({}, async ({ page, server }) => {
  assert.ok(pageExists('reset.html'), 'reset.html exists');
  await tid(page, 'sample-fruits').click();
  await tid(page, 'library-item').first().waitFor(PALETTE_WAIT);
  await page.goto(server.url + 'reset.html');
  assert.equal(await page.evaluate(() => document.querySelectorAll('script[src*="app.js"]').length), 0, 'reset.html imports no app.js');
  await page.keyboard.press('Tab');
  assert.match(await page.evaluate(() => document.activeElement?.textContent || ''), /cancel/i, 'Cancel is the first Tab stop');
  await page.locator('#reset-go').click();
  await page.getByRole('link', { name: /start fresh/i }).waitFor({ timeout: 15000 });   // R3
  await page.goto(server.url + '?test'); await page.waitForFunction(() => window.__appReady === true);
  assert.equal(await tid(page, 'library-item').count(), 0);
}));

T('reset.html with another tab holding the database open: R4 (U1) shows, completes when the tab closes', async () => withApp({}, async ({ page, context, server }) => {
  await tid(page, 'sample-fruits').click();
  await tid(page, 'library-item').first().waitFor(PALETTE_WAIT);
  // second tab: a stubborn raw connection with no versionchange handler
  const other = await context.newPage();
  await other.goto(server.url + 'how-it-works.html');
  await other.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('palette-library'); r.onsuccess = () => { window.__held = r.result; res(); }; r.onerror = () => rej(r.error); }));
  await page.goto(server.url + 'reset.html');
  await page.locator('#reset-go').click();
  await page.getByText(/close other tabs to finish/i).first().waitFor({ timeout: 15000 });   // R4
  await other.evaluate(() => window.__held.close());
  await page.getByRole('link', { name: /start fresh/i }).waitFor({ timeout: 15000 });          // R3 once the tab is closed
}));

T('E1: opencv.js 404 -> engine error banner with Try again; unblock + Try again -> ready', async () => {
  const { launchChromium, startServer, collectDiagnostics } = await import('./helpers.mjs');
  const server = await startServer(); const browser = await launchChromium();
  try {
    const context = await browser.newContext();
    await context.route('**/vendor/opencv/**', (r) => r.fulfill({ status: 404, body: 'nope' }));
    const page = await context.newPage();
    await page.goto(server.url + '?test');
    await page.waitForFunction(() => window.__appReady === true, null, { timeout: 30000 });
    const banner = tid(page, 'banner-error'); await banner.waitFor({ timeout: 40000 });
    assert.match(await banner.innerText(), /couldn.t start the color engine/i);
    await context.unroute('**/vendor/opencv/**');
    await banner.getByRole('button', { name: /try again/i }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid=engine-status]')?.dataset.state === 'ready', null, { timeout: 30000 });
    await page.waitForFunction(() => !document.querySelector('[data-testid=banner-error]:not([hidden])'), null, { timeout: 5000 }).catch(() => {});
    assert.equal(await tid(page, 'banner-error').count(), 0, 'E1 banner cleared after retry');
  } finally { await browser.close(); await server.close(); }
});

T('E2 through the app: ?test&jobTimeoutMs=1 -> "That took too long" + Try again -> engine ready again', async () => withApp({ path: '?jobTimeoutMs=1' }, async ({ page }) => {
  await tid(page, 'sample-fruits').click();
  const title = page.getByText('That took too long').first();
  await title.waitFor({ timeout: 30000 });
  assert.match(await tid(page, 'tray').innerText(), /Try again, or use a smaller photo/);
  const retry = tid(page, 'tray').getByRole('button', { name: /^try again$/i });
  await retry.click();
  // the watchdog (1 ms) fires again for the retried job, but the engine must come back each time: wait for the state, not a timeout
  await page.waitForFunction(() => document.querySelector('[data-testid=engine-status]')?.dataset.state === 'ready', null, { timeout: 30000 });
  assert.equal(await page.evaluate(() => window.__app.vision.state), 'ready');
}));

T('swatch percentages add up to exactly 100 for both samples', async () => withApp({}, async ({ page }) => {
  const sum = () => page.evaluate(() => [...document.querySelectorAll('#result-swatches .swatch__share')].map((e) => parseInt(e.textContent, 10)).reduce((a, b) => a + b, 0));
  await tid(page, 'sample-fruits').click();
  await tid(page, 'palette').waitFor(PALETTE_WAIT);
  assert.equal(await sum(), 100, 'fruits');
  await tid(page, 'add-upload').setInputFiles(path.join(SAMPLES, 'baboon.jpg'));
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=library-item]').length === 2, null, PALETTE_WAIT);
  assert.equal(await sum(), 100, 'baboon');
}));

T('hostile import file: valid photo is added, broken ones are reported as skipped in the UI', async () => withApp({}, async ({ page }) => {
  await tid(page, 'sample-fruits').click();
  await tid(page, 'library-item').first().waitFor(PALETTE_WAIT);
  const json = await page.evaluate(async () => {
    const doc = JSON.parse(await (await window.__app.db.exportLibrary()).text());
    const good = structuredClone(doc.photos[0]); const goodPal = structuredClone(doc.palettes[0]);
    good.id = crypto.randomUUID(); goodPal.id = crypto.randomUUID(); goodPal.photoId = good.id; good.name = 'copy';
    const bad = { ...structuredClone(doc.photos[0]), id: crypto.randomUUID(), original: 12345, name: '<img src=x onerror=alert(1)>' };
    const badPal = { ...structuredClone(doc.palettes[0]), id: crypto.randomUUID(), photoId: bad.id, colors: 'nope' };
    doc.photos.push(good, bad); doc.palettes.push(goodPal, badPal);
    return JSON.stringify(doc);
  });
  await tid(page, 'settings-open').click();
  await tid(page, 'settings').waitFor();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#import-btn').click()]);
  await chooser.setFiles({ name: 'hostile.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  const note = page.locator('#io-note-text');
  await page.waitForFunction(() => /skipped/i.test(document.querySelector('#io-note-text')?.textContent || ''), null, { timeout: 15000 });
  assert.match(await note.innerText(), /Added 1 photo\..*[1-9]\d* skipped/i);   // photo + its palette both count as skipped (2)
  assert.equal(await tid(page, 'library-item').count(), 2, 'only the valid copy was added');
  assert.equal(await page.evaluate(() => window.__xss === true), false);
}));

T('leak: 20 jobs through window.__app.vision keep per-job time flat', async () => withApp({}, async ({ page }) => {
  const out = await page.evaluate(async () => {
    const { vision } = window.__app;
    await vision.ready;
    const ms = [];
    for (let i = 0; i < 20; i++) {
      const c = new OffscreenCanvas(256, 192); const g = c.getContext('2d');
      ['#e63946', '#f1faee', '#a8dadc', '#457b9d'].forEach((col, j) => { g.fillStyle = col; g.fillRect(j * 64, 0, 64, 192); });
      const t = performance.now(); await vision.extract(await createImageBitmap(c), { k: 4 }); ms.push(performance.now() - t);
    }
    return ms;
  });
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(avg(out.slice(-5)) < avg(out.slice(1, 6)) * 2 + 50, `ms ${out.map((x) => x.toFixed(0))}`);
}));

T('404: unknown paths answer 404 and every error page carries the page CSP; /404.html itself has it too', async () => withApp({}, async ({ server }) => {
  for (const [p, status] of [['404.html', 200], ['definitely-missing', 404], ['js/missing.js', 404]]) {
    const r = await fetch(server.url + p);
    assert.equal(r.status, status, p);
    assert.match(r.headers.get('content-security-policy') || '', /default-src 'self'/, `${p} has a CSP`);
  }
}));

T('privacy and CSP: a full sample flow makes zero off-origin requests, zero CSP violations, no console errors', async () => withApp({}, async ({ page, diagnostics }) => {
  await tid(page, 'sample-baboon').click();
  await tid(page, 'library-item').first().waitFor(PALETTE_WAIT);
  assert.deepEqual(diagnostics.offOrigin, []);
  assert.deepEqual(diagnostics.csp, []);
  assert.deepEqual(await page.evaluate(() => window.__csp || []), []);
  assert.deepEqual(diagnostics.consoleErrors, []);
}));

T('no inline script anywhere (CSP report empty on all pages)', async () => withApp({}, async ({ page, server, diagnostics }) => {
  for (const p of ['index.html', 'how-it-works.html', 'resources.html', 'reset.html'].filter(pageExists)) {
    await page.goto(server.url + p);
    assert.equal(await page.evaluate(() => [...document.scripts].filter((s) => !s.src && s.type !== 'application/json').length), 0, p);
  }
  assert.deepEqual(diagnostics.csp, []);
}));

T('fake camera: Take photo -> capture -> palette', async () => withApp({ fakeCamera: true }, async ({ page }) => {
  await page.locator('#camera-btn').click();
  const cont = page.getByRole('button', { name: /^continue$/i });   // permission priming (first use only)
  const shutter = tid(page, 'camera-shutter');
  await cont.or(shutter).first().waitFor({ timeout: 15000 });
  if (await cont.isVisible()) await cont.click();
  await shutter.waitFor({ timeout: 15000 });
  await shutter.click();
  await tid(page, 'palette').waitFor(PALETTE_WAIT);
  assert.ok(await tid(page, 'swatch').count() >= 2);
}));

T('boot failure: app.js blocked -> boot-failure line links to reset.html (A6)', async () => {
  const { launchChromium, startServer } = await import('./helpers.mjs');
  const server = await startServer(); const browser = await launchChromium();
  try {
    const context = await browser.newContext();
    await context.route('**/js/app.js', (r) => r.abort('failed'));
    const page = await context.newPage();
    await page.goto(server.url);
    const link = page.getByRole('link', { name: /reset/i }).first();
    await link.waitFor({ timeout: 15000 });
    assert.match(await link.getAttribute('href'), /reset\.html/);
  } finally { await browser.close(); await server.close(); }
});

T('axe on Home states: empty, result (D1), entry detail, settings', async () => withApp({}, async ({ page }) => {
  assert.deepEqual(await axeSeriousViolations(page), [], 'H0 empty');
  await tid(page, 'sample-fruits').click();
  await tid(page, 'palette').waitFor(PALETTE_WAIT);
  await tid(page, 'library-item').first().waitFor(PALETTE_WAIT);
  assert.deepEqual(await axeSeriousViolations(page), [], 'D1 result + library');
  await tid(page, 'library-item').first().click();
  await tid(page, 'entry-dialog').waitFor();
  assert.deepEqual(await axeSeriousViolations(page), [], 'entry detail');
  await tid(page, 'entry-dialog').getByRole('button', { name: /^done$/i }).click();
  await tid(page, 'settings-open').click();
  await tid(page, 'settings').waitFor();
  assert.deepEqual(await axeSeriousViolations(page), [], 'settings');
}));

for (const [label, ctxOpts] of [['reduced motion', { reducedMotion: 'reduce' }], ['dark scheme', { colorScheme: 'dark' }], ['forced colors', { forcedColors: 'active' }]]) {
  T(`${label}: sample flow works and has no serious axe issues`, async () => withApp({ contextOptions: ctxOpts }, async ({ page }) => {
    await tid(page, 'sample-fruits').click();
    await tid(page, 'palette').waitFor(PALETTE_WAIT);
    if (label === 'reduced motion') {
      const anim = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return parseFloat(s.animationDuration) > 0.05 && s.animationIterationCount === 'infinite'; }).length);
      assert.equal(anim, 0, 'no infinite animations under reduced motion');
    }
    if (label === 'dark scheme') assert.equal(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), true);
    assert.deepEqual(await axeSeriousViolations(page), []);
  }));
}
