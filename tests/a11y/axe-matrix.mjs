// axe-core (wcag2a/aa, 21a/aa, 22aa) over every page and key state, in 6 modes.
// Usage: node tests/a11y/axe-matrix.mjs [out.json] [mode,mode,...]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HAS_AXE, AXE_SKIP_NOTE } from '../e2e/helpers.mjs';
if (!HAS_AXE) { console.log(AXE_SKIP_NOTE); process.exit(0); }
import { startServer, launchChromium, MODES, newPage, axe, waitD1 } from './lib.mjs';

const out = process.argv[2] || path.join(os.tmpdir(), 'axe-matrix.json');
const modes = (process.argv[3] || Object.keys(MODES).join(',')).split(',');
const server = await startServer();
const browser = await launchChromium();
const results = {};
const rec = (mode, state, r, extra = {}) => { results[`${mode} / ${state}`] = { ...r, ...extra }; console.log(mode.padEnd(8), state.padEnd(22), r.violations.length ? 'VIOLATIONS ' + r.violations.map((v) => v.id).join(',') : 'ok', `(incomplete: ${r.incomplete.length})`); };

for (const mode of modes) {
  try {
    // H0, then D1 -> entry -> settings on one page (the library persists inside the context)
    const { context, page } = await newPage(browser, server, mode);
    await page.getByTestId('add-panel').waitFor();
    await page.waitForSelector('#library-empty:not([hidden])');
    rec(mode, 'H0 empty', await axe(page), { overflowX: await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth) });
    await page.getByTestId('sample-fruits').click();
    await waitD1(page);
    rec(mode, 'D1 result', await axe(page), { overflowX: await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth) });
    await page.getByTestId('library-item').first().locator('.card__open').click();
    await page.waitForSelector('#entry-swatches .swatch');
    rec(mode, 'entry dialog', await axe(page));
    await page.keyboard.press('Escape');
    await page.getByTestId('settings-open').click();
    await page.waitForSelector('#settings-dialog[open]');
    await page.waitForTimeout(300);
    rec(mode, 'settings dialog', await axe(page));
    await page.keyboard.press('Escape');
    // working (engine slowed) and E1 (engine blocked) on separate pages of the same context
    const slow = (pg) => pg.route('**/opencv.js', async (route) => { await new Promise((r) => setTimeout(r, 15000)); route.continue().catch(() => {}); });
    const { context: c2, page: w } = await newPage(browser, server, mode, { beforeGoto: slow });
    await w.getByTestId('sample-baboon').click(); await w.getByTestId('tray').waitFor({ state: 'visible' });
    await w.waitForTimeout(500);
    rec(mode, 'working (W1 loading)', await axe(w));
    await c2.close();
    const { context: c3, page: e } = await newPage(browser, server, mode, { beforeGoto: (pg) => pg.route('**/opencv.js', (route) => route.abort()) });
    await e.getByTestId('banner-error').waitFor({ timeout: 40000 });
    await e.waitForTimeout(400);
    rec(mode, 'E1 banner', await axe(e), { overflowX: await e.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth) });
    await c3.close();
    for (const p of ['how-it-works.html', 'resources.html']) {
      const q = await context.newPage(); await q.goto(server.url + p); rec(mode, p, await axe(q), { overflowX: await q.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth) }); await q.close();
    }
    const r = await context.newPage(); await r.goto(server.url + 'reset.html'); await r.waitForTimeout(500);
    rec(mode, 'reset R1', await axe(r));
    await r.locator('#reset-go').click(); await r.locator('#reset-title:has-text("App data reset")').waitFor({ timeout: 10000 });
    rec(mode, 'reset R3', await axe(r));
    await context.close();
  } catch (err) { console.log(mode, 'ERROR', String(err).slice(0, 300)); results[`${mode} / ERROR`] = { error: String(err) }; }
}
fs.writeFileSync(out, JSON.stringify(results, null, 1));
await browser.close(); await server.close();
