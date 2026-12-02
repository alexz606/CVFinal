// axe + focus checks for dialogs that are hard to trigger naturally (S1 library full, camera C1/C4, U2 banner look).
// They are opened directly with showModal(); content and styles are the real ones. Usage: node tests/a11y/dialogs.mjs
import os from 'node:os';
import path from 'node:path';
import { HAS_AXE, AXE_SKIP_NOTE } from '../e2e/helpers.mjs';
if (!HAS_AXE) { console.log(AXE_SKIP_NOTE); process.exit(0); }
import { startServer, launchChromium, newPage, axe } from './lib.mjs';
const server = await startServer(); const browser = await launchChromium();
for (const mode of ['light', 'dark', 'forced', 'w320']) {
  const { context, page } = await newPage(browser, server, mode);
  await page.waitForSelector('#library-empty:not([hidden])');
  for (const id of ['s1-dialog', 'camera-dialog']) {
    if (id === 'camera-dialog') await page.evaluate(() => { document.getElementById('camera-title').textContent = 'Use your camera to capture colors'; document.getElementById('camera-body').textContent = "Your photo stays on this device. It's never uploaded."; document.getElementById('camera-actions').innerHTML = '<button class="btn btn--primary" type="button">Continue</button><button class="btn btn--tertiary" type="button">Not now</button>'; });
    await page.evaluate((i) => document.getElementById(i).showModal(), id);
    await page.waitForTimeout(300);
    const r = await axe(page);
    const info = await page.evaluate((i) => { const d = document.getElementById(i); return { name: d.getAttribute('aria-labelledby'), desc: d.getAttribute('aria-describedby'), live: !!d.querySelector('[role=status]') && !!d.querySelector('[role=alert]'), focus: document.activeElement.id || document.activeElement.tagName }; }, id);
    console.log(mode.padEnd(7), id.padEnd(14), r.violations.length ? 'VIOLATIONS ' + JSON.stringify(r.violations) : 'ok', JSON.stringify(info));
    await page.evaluate((i) => document.getElementById(i).close(), id);
  }
  await context.close();
}
await browser.close(); await server.close();
