// Runs the CSP probe (docs/security.md §1) headless and checks the documented outcome:
//   worker-wasm.js (no 'unsafe-eval')            -> must FAIL at importScripts (opencv.js needs eval)
//   worker-eval.js (+ 'unsafe-eval')             -> works (a CSP violation for data: may be reported; still works)
//   worker-eval-data.js (+ connect-src data:)    -> works, no violation
// Serves this folder with headers.json applied, plus /vendor/* from public/.   node tests/fixtures/csp-probe/run.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(HERE, '../../../public');
const headers = JSON.parse(fs.readFileSync(path.join(HERE, 'headers.json'), 'utf8'));
const { chromium } = createRequire(import.meta.url)('playwright');
const type = (f) => (f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x').pathname;
  const file = u.startsWith('/vendor/') ? path.join(PUBLIC, u) : path.join(HERE, u === '/' ? 'index.html' : u);
  try {
    res.writeHead(200, { 'Content-Type': type(file), ...(headers[u] || (u === '/' ? headers['/index.html'] : {})) }).end(fs.readFileSync(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
let failed = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${info}`); if (!ok) failed++; };
try {
  const page = await browser.newPage();
  const offOrigin = [];
  page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && new URL(r.url()).hostname !== '127.0.0.1') offOrigin.push(r.url()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
  const res = (await (await page.waitForFunction(() => window.__result, null, { timeout: 90000 })).jsonValue()).res;
  const failedLoad = (r) => !!r.error;
  check('worker-wasm.js (no unsafe-eval) fails', failedLoad(res['/worker-wasm.js']), String(res['/worker-wasm.js'].error || '').slice(0, 80));
  check('worker-eval.js works', !failedLoad(res['/worker-eval.js']), JSON.stringify(res['/worker-eval.js']).slice(0, 80));
  check('worker-eval-data.js works', !failedLoad(res['/worker-eval-data.js']), JSON.stringify(res['/worker-eval-data.js']).slice(0, 80));
  check('no off-origin requests', offOrigin.length === 0, offOrigin.join(','));
} finally { await browser.close(); server.close(); }
console.log(failed ? `FAIL csp-probe (${failed})` : 'PASS csp-probe');
process.exit(failed ? 1 : 0);
