// Shared E2E helpers. Playwright is NOT a committed dependency: it is loaded with createRequire
// (preinstalled in the cloud image; locally `npm i -g playwright` or NODE_PATH). Never run `playwright install` here.
// Temporary static server for public/ until scripts/serve-local.mjs (Kit) exists; if it exists later, swap startServer().
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const PUBLIC = path.join(ROOT, 'public');
export const FIXTURES = path.join(ROOT, 'tests/fixtures/images');
export const SAMPLES = path.join(PUBLIC, 'samples');

export function loadPlaywright() { return require('playwright'); }

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
};

/** Serve `root` (default public/) on http://localhost:<random>. Returns { url, close }. */
export async function startServer(root = PUBLIC) {
  const server = http.createServer(async (req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.normalize(path.join(root, rel));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    try {
      if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }).end(await fs.readFile(file));
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://localhost:${server.address().port}/`;
  return { url, origin: new URL(url).origin, close: () => new Promise((r) => server.close(r)) };
}

/** Launch Chromium. opts.fakeCamera adds the fake media-stream flags (verified 640x480 frames). */
export async function launchChromium({ fakeCamera = false } = {}) {
  const { chromium } = loadPlaywright();
  const args = fakeCamera ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] : [];
  return chromium.launch({ args });
}

/** Record console errors, page errors, failed requests and off-origin requests (privacy promise: must be empty). */
export function collectDiagnostics(context, origin) {
  const d = { consoleErrors: [], pageErrors: [], offOrigin: [], failed: [] };
  const watch = (page) => {
    page.on('console', (m) => { if (m.type() === 'error') d.consoleErrors.push(m.text()); });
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

/** Open the app in a fresh isolated context (own IndexedDB) and return everything a test needs. */
export async function openApp({ fakeCamera = false, contextOptions = {} } = {}) {
  const server = await startServer();
  const browser = await launchChromium({ fakeCamera });
  const context = await browser.newContext({ permissions: fakeCamera ? ['camera'] : [], ...contextOptions });
  const diagnostics = collectDiagnostics(context, server.origin);
  const page = await context.newPage();
  await page.goto(server.url);
  return { server, browser, context, page, diagnostics, close: async () => { await browser.close(); await server.close(); } };
}

/** Wait for a state, never a timeout: engine status text from the copy deck (C5). */
export const READY_TEXT = /ready/i;
export const E1_TITLE = "Couldn't start the color engine";
export const E2_TITLE = 'That took too long';
export const S1_TITLE = 'Your library is full';
