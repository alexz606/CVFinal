// Shared E2E helpers. Playwright is NOT a committed dependency: it is loaded with createRequire
// (preinstalled in the cloud image; locally `npm i -g playwright` or NODE_PATH). Never run `playwright install` here.
// Temporary static server for public/ until scripts/serve-local.mjs (Kit) exists; if it exists later, swap startServer().
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const PUBLIC = path.join(ROOT, 'public');
export const FIXTURES = path.join(ROOT, 'tests/fixtures/images');
export const SAMPLES = path.join(PUBLIC, 'samples');

export function loadPlaywright() { return require('playwright'); }

/** Serve public/ with the production headers from netlify.toml (Kit's scripts/serve-local.mjs).
 *  Returns { url (trailing slash), origin, close }. `root` only for ad-hoc folders. */
export async function startServer(root) {
  const { startServer: serve } = await import(pathToFileURL(path.join(ROOT, 'scripts/serve-local.mjs')).href);
  const s = await serve({ port: 0, quiet: true, ...(root && root !== PUBLIC ? { root } : {}) });
  return { url: s.url + '/', origin: s.url, close: s.close };
}

export const HAS_APP = existsSync(path.join(PUBLIC, 'index.html'));
export const pageExists = (name) => existsSync(path.join(PUBLIC, name));
/** axe-core path comes ONLY from the AXE_JS environment variable (e.g. node_modules/axe-core/axe.min.js). */
export const AXE_PATH = process.env.AXE_JS || null;
export const HAS_AXE = !!AXE_PATH && existsSync(AXE_PATH);
export const AXE_SKIP_NOTE = 'SKIPPED: set AXE_JS to the path of axe-core/axe.min.js to run axe checks';
let axeNoted = false;

/** Launch Chromium. opts.fakeCamera adds the fake media-stream flags (verified 640x480 frames). */
export async function launchChromium({ fakeCamera = false } = {}) {
  const { chromium } = loadPlaywright();
  const args = fakeCamera ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] : [];
  return chromium.launch({ args });
}

/** Record console errors, page errors, failed requests and off-origin requests (privacy promise: must be empty). */
export function collectDiagnostics(context, origin) {
  const d = { consoleErrors: [], pageErrors: [], offOrigin: [], failed: [], csp: [] };
  context.addInitScript(() => { addEventListener('securitypolicyviolation', (e) => { (window.__csp ||= []).push(`${e.violatedDirective} ${e.blockedURI}`); }); });
  const watch = (page) => {
    page.on('console', (m) => { if (m.type() === 'error') d.consoleErrors.push(m.text()); if (/Content Security Policy|violates the following/i.test(m.text())) d.csp.push(m.text()); });
    page.on('pageerror', (e) => d.pageErrors.push(String(e)));
    page.on('requestfailed', (r) => d.failed.push(`${r.url()} ${r.failure()?.errorText}`));
  };
  context.on('page', watch);
  context.on('request', (r) => {
    const u = r.url();
    if (/^(data|blob|about):/.test(u)) return;
    if (new URL(u).origin !== origin) d.offOrigin.push(u);
  });
  context.pages().forEach(watch);
  return d;
}

/** Open the app (with ?test hooks) in a fresh isolated context and wait until it is wired. */
export async function openApp({ fakeCamera = false, contextOptions = {}, path: p = '' } = {}) {
  const server = await startServer();
  const browser = await launchChromium({ fakeCamera });
  const context = await browser.newContext({ permissions: fakeCamera ? ['camera'] : [], ...contextOptions });
  const diagnostics = collectDiagnostics(context, server.origin);
  await withAxe(context);
  const page = await context.newPage();
  await page.goto(server.url + p + (p.includes('?') ? '&test' : '?test'));
  await page.waitForFunction(() => window.__appReady === true, null, { timeout: 30000 });
  return { server, browser, context, page, diagnostics, close: async () => { await browser.close(); await server.close(); } };
}

/** Make axe-core available on every page of the context (init scripts are not subject to the page CSP). */
export async function withAxe(context) { if (HAS_AXE) await context.addInitScript({ path: AXE_PATH }); }

/** axe-core scan of the current page state. Returns serious/critical violations (id + first targets). */
export async function axeSeriousViolations(page) {
  if (!HAS_AXE) { if (!axeNoted) { axeNoted = true; console.log(`# ${AXE_SKIP_NOTE}`); } return []; }
  // axe is injected with context.addInitScript (see withAxe): addScriptTag would be blocked by the page CSP.
  if (!(await page.evaluate(() => !!window.axe))) throw new Error('axe not loaded: call withAxe(context) before navigating');
  const res = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  return res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({ id: v.id, impact: v.impact, targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
}

/** Read a hex colour out of a swatch's accessible name or text. */
export async function swatchHex(locator) {
  const s = (await locator.getAttribute('aria-label')) || (await locator.innerText());
  return /#[0-9a-f]{6}/i.exec(s)?.[0].toLowerCase() ?? null;
}
export const rgbDistance = (hexA, hexB) => {
  const v = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [a, b] = [v(hexA), v(hexB)];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};

/** Wait for a state, never a timeout: engine status text from the copy deck (C5). */
export const READY_TEXT = /ready/i;
export const E1_TITLE = "Couldn't start the color engine";
export const E2_TITLE = 'That took too long';
export const S1_TITLE = 'Your library is full';
