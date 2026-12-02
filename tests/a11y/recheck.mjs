// Re-verification after the fix pass: speech order (live-region writes vs focus) for the key flows, banners, 404, delete chip, F6.
// Usage: AXE_JS=path/to/axe.min.js node tests/a11y/recheck.mjs [out.json]
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { HAS_AXE, AXE_SKIP_NOTE } from '../e2e/helpers.mjs';
import { startServer, launchChromium, newPage, axe, waitD1 } from './lib.mjs';
if (!HAS_AXE) console.log(AXE_SKIP_NOTE);

const out = process.argv[2] || path.join(os.tmpdir(), 'recheck.json');
const R = [];
const log = (id, status, msg, data) => { R.push({ id, status, msg, data }); console.log(`${status.padEnd(5)} ${id}: ${msg}`); if (data !== undefined) console.log('      ', JSON.stringify(data).slice(0, 1100)); };
const server = await startServer(); const browser = await launchChromium();
const ev = (p, f, a) => p.evaluate(f, a);
const seqOf = async (page, t0 = 0) => (await ev(page, () => window.__log)).filter((x) => x.t >= t0).map((x) => ({ t: x.t, s: x.kind === 'focus' ? `FOCUS ${x.target}` : `${(x.role || '').toUpperCase()}@${x.where}${x.id ? '#' + x.id : ''}: ${x.text}` }));
const live = (seq) => seq.filter((x) => !x.s.startsWith('FOCUS'));

// 1. fast save
{
  const { context, page } = await newPage(browser, server, 'light');
  await page.waitForSelector('#library-empty:not([hidden])');
  await ev(page, () => document.getElementById('sample-fruits').focus());
  const t0 = await ev(page, () => Math.round(performance.now()));
  await page.keyboard.press('Enter'); await waitD1(page); await page.waitForTimeout(2500);
  const seq = await seqOf(page, t0);
  const fi = seq.findIndex((x) => x.s === 'FOCUS h2#result-title');
  const after = live(seq.slice(fi + 1));
  log('R1.fast-save', fi >= 0 && after.length === 0 ? 'PASS' : 'FAIL', 'heading focused; nothing spoken after it (2.5 s window)', seq);
  const toastTxt = await page.locator('#page-toasts-inner').innerText();
  log('R1.fast-save.toast', 'INFO', 'visible toast: ' + JSON.stringify(toastTxt));
  await context.close();
}
// 2. slow save: delay every canvas encode by 1.6 s
{
  const { context, page } = await newPage(browser, server, 'light', { beforeGoto: (p) => p.addInitScript(() => {
    const d = (orig) => function (...a) { return new Promise((res, rej) => setTimeout(() => { try { res(orig.apply(this, a)); } catch (e) { rej(e); } }, 1600)); };
    const tb = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (cb, ...r) { setTimeout(() => tb.call(this, cb, ...r), 1600); };
    if (window.OffscreenCanvas) { const c = OffscreenCanvas.prototype.convertToBlob; OffscreenCanvas.prototype.convertToBlob = d(c); }
  }) });
  await page.waitForSelector('#library-empty:not([hidden])');
  const t0 = await ev(page, () => Math.round(performance.now()));
  await page.getByTestId('sample-fruits').click();
  await page.getByTestId('library-item').first().waitFor({ timeout: 30000 }); await page.waitForTimeout(1500);
  const seq = await seqOf(page, t0);
  const fi = seq.findIndex((x) => x.s === 'FOCUS h2#result-title');
  const after = live(seq.slice(fi + 1));
  log('R2.slow-save', 'INFO', `focus at index ${fi}; spoken after focus: ${JSON.stringify(after.map((a) => a.s))}`, seq);
  log('R2.slow-save.single', after.length <= 1 && after.every((a) => /Saved to your library/.test(a.s)) ? 'PASS' : 'FAIL', 'slow save: at most one status "Saved to your library" after the heading');
  await context.close();
}
// 3. E1
{
  const { context, page } = await newPage(browser, server, 'light', { beforeGoto: (p) => p.route('**/opencv.js', (r) => r.abort()) });
  await page.getByTestId('banner-error').waitFor({ timeout: 40000 }); await page.waitForTimeout(900);
  const seq = await seqOf(page, 1);
  const alerts = live(seq).filter((x) => x.s.startsWith('ALERT'));
  log('R3.E1', alerts.length === 1 && seq.some((x) => x.s === 'FOCUS button#e1-retry') ? 'PASS' : 'FAIL', 'focus on Try again, exactly one alert (after the focus)', seq);
  log('R3.E1.testid', (await page.getByTestId('e1-retry').count()) === 1 ? 'PASS' : 'FAIL', 'data-testid e1-retry present');
  await context.close();
}
// 4. E2 via ?test&jobTimeoutMs=1
{
  const { context, page } = await newPage(browser, server, 'light', { path: '?jobTimeoutMs=1' });
  await page.waitForFunction(() => window.__appReady === true);
  await page.waitForSelector('#library-empty:not([hidden])');
  const t0 = await ev(page, () => Math.round(performance.now()));
  await page.getByTestId('sample-fruits').click();
  await page.waitForSelector('#tray-error:not([hidden])', { timeout: 40000 }); await page.waitForTimeout(900);
  const seq = await seqOf(page, t0);
  const t = await page.locator('#tray-error').innerText();
  const errAlerts = live(seq).filter((x) => x.s.startsWith('ALERT'));
  log('R4.E2', errAlerts.length === 1 && (await ev(page, () => document.activeElement.id)) === 'tray-retry' ? 'PASS' : 'FAIL', 'E2 tray: focus Try again and one alert; text: ' + t.replace(/\s+/g, ' '), seq.filter((x) => x.t > 0));
  log('R4.E2.axe', 'INFO', 'axe on E2 tray', HAS_AXE ? (await axe(page)) : 'skipped (no AXE_JS)');
  await context.close();
}
// 5. F3 invalid file
{
  const { context, page } = await newPage(browser, server, 'light');
  await page.waitForSelector('#library-empty:not([hidden])');
  const f = path.join(os.tmpdir(), 'not-a-photo.txt'); fs.writeFileSync(f, 'hello');
  const t0 = await ev(page, () => Math.round(performance.now()));
  await page.getByTestId('add-upload').setInputFiles(f); await page.waitForTimeout(1000);
  const seq = await seqOf(page, t0);
  const roleOnInline = await ev(page, () => ({ add: document.getElementById('add-error').getAttribute('role'), note: document.getElementById('library-note').getAttribute('role') }));
  log('R5.F3', live(seq).length === 1 && roleOnInline.add === null && roleOnInline.note === null ? 'PASS' : 'FAIL', 'invalid file: one alert write, no role on #add-error/#library-note', { seq, roleOnInline });
  await context.close();
}
// 6. reset R3 / R4
{
  const { context, page } = await newPage(browser, server, 'light', { path: 'reset.html' });
  await page.waitForTimeout(500);
  const t0 = await ev(page, () => Math.round(performance.now()));
  await ev(page, () => document.getElementById('reset-go').focus()); await page.keyboard.press('Enter');
  await page.locator('#reset-title:has-text("App data reset")').waitFor({ timeout: 10000 }); await page.waitForTimeout(700);
  const seq = await seqOf(page, t0);
  const i = seq.findIndex((x) => x.s === 'FOCUS h1#reset-title');
  const after = live(seq.slice(i + 1)).filter((x) => /starting fresh/.test(x.s));
  log('R6.R3', i >= 0 && after.length === 1 ? 'PASS' : 'FAIL', 'R3: heading focus then body written once to the status region', seq);
  await context.close();
  // R4: another page holds the database open without a versionchange handler
  const { context: c2, page: p2 } = await newPage(browser, server, 'light', { path: 'how-it-works.html' });
  await p2.evaluate(() => new Promise((res) => { const r = indexedDB.open('palette-library'); r.onsuccess = () => { window.__hold = r.result; res(); }; r.onupgradeneeded = () => {}; }));
  const rp = await c2.newPage(); await rp.goto(server.url + 'reset.html'); await rp.waitForTimeout(500);
  const t1 = await rp.evaluate(() => Math.round(performance.now()));
  await rp.evaluate(() => document.getElementById('reset-go').click());
  await rp.locator('#reset-title:has-text("Close other tabs")').waitFor({ timeout: 10000 }).catch(() => {}); await rp.waitForTimeout(700);
  const t4 = await rp.locator('#reset-title').innerText();
  const seq4 = await seqOf(rp, t1);
  log('R6.R4', /Close other tabs/.test(t4) ? (live(seq4).some((x) => /Close it and the reset/.test(x.s)) ? 'PASS' : 'FAIL') : 'INFO', 'R4 (blocked): title "' + t4 + '"; body spoken via alert/status?', seq4);
  await c2.close();
}
// 7. popover (clipboard blocked)
{
  const { context } = await newPage(browser, server, 'light');
  await context.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('blocked')) }, configurable: true }); });
  const pg = await context.newPage(); await pg.goto(server.url + '?test'); await pg.waitForFunction(() => window.__appReady);
  await pg.waitForSelector('#library-empty:not([hidden])'); await pg.getByTestId('sample-fruits').click(); await waitD1(pg); await pg.waitForTimeout(1500);
  await ev(pg, () => document.querySelector('.swatch').focus());
  const t0 = await ev(pg, () => Math.round(performance.now())); await pg.keyboard.press('Enter'); await pg.waitForTimeout(600);
  const info = await ev(pg, () => { const a = document.activeElement; const d = a.getAttribute('aria-describedby'); return { cls: a.className, describedby: d, hint: d && document.getElementById(d) ? document.getElementById(d).textContent : null }; });
  log('R7.popover', /popover__value/.test(info.cls) && /Ctrl\+C/.test(info.hint || '') ? 'PASS' : 'FAIL', 'focus on the value with the hint as its description', { info, seq: await seqOf(pg, t0) });
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  log('R7.popover.esc', (await ev(pg, () => document.activeElement.classList.contains('swatch'))) ? 'PASS' : 'FAIL', 'Esc returns focus to the swatch');
  await context.close();
}
// 8. banners: E1 + U2 (version upgrade from another connection)
{
  const { context, page } = await newPage(browser, server, 'light', { beforeGoto: (p) => p.route('**/opencv.js', (r) => r.abort()) });
  await page.getByTestId('banner-error').waitFor({ timeout: 40000 });
  const other = await context.newPage(); await other.goto(server.url + 'how-it-works.html');
  const t0 = await ev(page, () => Math.round(performance.now()));
  await other.evaluate(() => new Promise((res) => { const r = indexedDB.open('palette-library', 99); r.onblocked = () => res('blocked'); r.onsuccess = () => { r.result.close(); res('ok'); }; r.onerror = () => res('err'); }));
  await page.waitForTimeout(1500);
  const b = await ev(page, () => [...document.querySelectorAll('#banners > *')].map((n) => ({ id: n.dataset.id, role: n.getAttribute('role'), label: n.getAttribute('aria-label'), hidden: n.hidden, more: n.matches('.banner-more') || null })));
  const more = await ev(page, () => { const m = document.querySelector('#banners button[aria-expanded]:not(#e1-details)'); return m ? { name: m.getAttribute('aria-label') || m.textContent, expanded: m.getAttribute('aria-expanded') } : null; });
  log('R8.banners', 'INFO', 'banners after E1 + U2', { b, more, seq: (await seqOf(page, t0)).slice(-8), roles: await ev(page, () => [...document.querySelectorAll('#banners [role=status],#banners [role=alert]')].map((n) => n.dataset.id + ':' + n.getAttribute('role'))) });
  if (HAS_AXE) { const r = await axe(page); log('R8.axe', r.violations.length ? 'FAIL' : 'PASS', 'axe with banners', r.violations); }
  await context.close();
}
// 9. 404 and missing path
{
  const { context, page } = await newPage(browser, server, 'light', { path: '404.html' });
  const resp = await page.goto(server.url + 'no-such-page');
  log('R9.404.status', 'INFO', 'GET /no-such-page -> ' + resp.status() + ' ; title: ' + await page.title());
  if (HAS_AXE) {
    for (const mode of ['light']) { const r = await axe(page); log('R9.404.axe', r.violations.length ? 'FAIL' : 'PASS', 'axe on the missing-path page', r.violations); }
    await page.goto(server.url + '404.html'); const r2 = await axe(page); log('R9.404.axe-direct', r2.violations.length ? 'FAIL' : 'PASS', 'axe on /404.html', r2.violations);
  }
  const s = await ev(page, () => ({ h1: [...document.querySelectorAll('h1')].map((h) => h.textContent), main: !!document.querySelector('main'), skip: !!document.querySelector('.skip-link'), links: [...document.querySelectorAll('a')].map((a) => a.textContent.trim()), lang: document.documentElement.lang }));
  log('R9.404.structure', s.h1.length === 1 && s.main ? 'PASS' : 'FAIL', 'structure', s);
  await context.close();
}
// 10. delete chip over photos (F1) and 11. F6
for (const scheme of ['light', 'dark']) for (const [name, rgb] of [['white', [255, 255, 255]], ['black', [0, 0, 0]], ['yellow', [255, 230, 0]], ['mid', [128, 128, 128]]]) {
  const { context, page } = await newPage(browser, server, scheme);
  const buf = await page.evaluate(([r, g, b]) => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(0, 0, 200, 200); return new Promise((res) => c.toBlob(async (bl) => res([...new Uint8Array(await bl.arrayBuffer())]), 'image/png')); }, rgb);
  await page.getByTestId('add-upload').setInputFiles({ name: `${name}.png`, mimeType: 'image/png', buffer: Buffer.from(buf) });
  await waitD1(page).catch(() => {}); await page.waitForTimeout(500);
  const btn = page.locator('.card__delete').first(); await btn.scrollIntoViewIfNeeded();
  const col = (await btn.evaluate((b) => getComputedStyle(b).color)).match(/\d+/g).map(Number);
  await btn.evaluate((b) => { b.querySelector('svg').style.visibility = 'hidden'; });
  const shot = [...await btn.screenshot()];
  const px = await page.evaluate(async (arr) => { const bm = await createImageBitmap(new Blob([new Uint8Array(arr)])); const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const x = c.getContext('2d'); x.drawImage(bm, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; const o = []; for (let y = 12; y < c.height - 12; y += 3) for (let xx = 12; xx < c.width - 12; xx += 3) { const i = (y * c.width + xx) * 4; o.push([d[i], d[i + 1], d[i + 2]]); } return o; }, shot);
  const lin = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; const L = (c) => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
  let worst = 99; for (const p of px) { const a = L(col), b = L(p); const v = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); if (v < worst) worst = v; }
  log(`R10.chip.${scheme}.${name}`, worst >= 3 ? 'PASS' : 'FAIL', `delete icon vs backdrop worst ${worst.toFixed(2)}:1 (needs 3:1)`);
  await context.close();
}
{
  const { context, page } = await newPage(browser, server, 'light', { extra: { viewport: { width: 320, height: 256 } } });
  await page.getByTestId('sample-fruits').click(); await waitD1(page);
  for (const [open, sel] of [[() => page.getByTestId('settings-open').click(), '#settings-dialog'], [() => page.getByTestId('library-item').first().locator('.card__open').click(), '#entry-dialog']]) {
    await open(); await page.waitForTimeout(400);
    const g = await ev(page, (s) => { const d = document.querySelector(s); const t = d.querySelector('.sheet-sticky-top'); const b = d.querySelector('.sheet-sticky-bottom'); return { top: getComputedStyle(t).position, bottom: getComputedStyle(b).position, clientH: d.clientHeight }; }, sel);
    log(`R11.F6.${sel}`, g.top === 'static' && g.bottom === 'static' ? 'PASS' : 'FAIL', 'header/footer released at 320x256', g);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  }
  await context.close();
}
fs.writeFileSync(out, JSON.stringify(R, null, 1));
const f = R.filter((r) => r.status === 'FAIL'); console.log(`\n${R.length} checks, ${f.length} FAIL: ${f.map((x) => x.id).join(', ')}`);
await browser.close(); await server.close();
