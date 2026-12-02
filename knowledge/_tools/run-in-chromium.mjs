// Tiny verifier for browser examples.
// Serves a folder over http://localhost (a secure context) with correct MIME types,
// opens the example page in Playwright's Chromium, and waits for the page to set
// window.__result = { ok: boolean, log: string[] }.
//
// Usage: node knowledge/_tools/run-in-chromium.mjs <example-dir> [page.html] [--fake-camera] [--reduced-motion] [--dark]
// Requires: the `playwright` package with its Chromium (preinstalled in this repo's cloud env;
//           elsewhere: npm i -D playwright && npx playwright install chromium).
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [dirArg, pageArg = 'index.html', ...flags] = process.argv.slice(2);
if (!dirArg) { console.error('usage: run-in-chromium.mjs <dir> [page] [--fake-camera]'); process.exit(2); }
const root = path.resolve(dirArg);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  // Test hook: /wrong-mime/<file> serves the file as text/plain (for MIME-type examples)
  const wrong = url.pathname.startsWith('/wrong-mime/');
  const rel = decodeURIComponent(wrong ? url.pathname.slice('/wrong-mime'.length) : url.pathname);
  // Test hook: /__axe.min.js serves axe-core from $AXE_JS (npm i -D axe-core; path to axe.min.js)
  if (url.pathname === '/__axe.min.js' && process.env.AXE_JS) {
    res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(await fs.readFile(process.env.AXE_JS));
    return;
  }
  const file = path.join(root, rel === '/' ? pageArg : rel);
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  try {
    const body = await fs.readFile(file);
    const headers = { 'Content-Type': wrong ? 'text/plain' : (MIME[path.extname(file)] || 'application/octet-stream') };
    // Optional per-example headers (e.g. a CSP) from headers.json: { "/path": { "Header": "value" } }
    try {
      const extra = JSON.parse(await fs.readFile(path.join(root, 'headers.json'), 'utf8'));
      Object.assign(headers, extra[url.pathname] || {}, extra['*'] || {});
    } catch {}
    res.writeHead(200, headers).end(body);
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}`;

const args = flags.includes('--fake-camera')
  ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] : [];
const browser = await chromium.launch({ args });
let ok = false;
try {
  const context = await browser.newContext({
    ...(flags.includes('--reduced-motion') ? { reducedMotion: 'reduce' } : {}),
    ...(flags.includes('--dark') ? { colorScheme: 'dark' } : {}),
  });
  const page = await context.newPage();
  page.on('console', (m) => console.log(`[console.${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
  await page.goto(`${base}/${pageArg}`);
  const result = await page.waitForFunction(() => window.__result, null, { timeout: 60000 })
    .then((h) => h.jsonValue());
  for (const line of result.log || []) console.log(line);
  ok = !!result.ok;
} finally {
  await browser.close();
  server.close();
}
console.log(ok ? `PASS ${path.basename(root)}/${pageArg}` : `FAIL ${path.basename(root)}/${pageArg}`);
process.exit(ok ? 0 : 1);
