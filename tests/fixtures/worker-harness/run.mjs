// Worker runtime harness (contract C1). Serves public/ under several mounts and runs index.html in Chromium.
//   node tests/fixtures/worker-harness/run.mjs [page.html]   (default index.html)
// Mounts (worker.js resolves vendor/ and js/ relative to itself, so each mount is a different world):
//   /real/*     public/ as deployed (real opencv.js + real js/vision/palette.js)
//   /stub/*     public/, but js/vision/palette.js = stub-palette.js (fault injection with the real cv)
//   /missing/*  public/, but opencv.js -> 404                       (E1 load failure)
//   /hang/*     public/, but the opencv.js request never answers   (E1 ready timeout)
//   /<mount>/leak-worker.js -> leak-worker.js (heap probes);  /fixtures/* -> tests/fixtures/images/*
// Playwright is preinstalled in the cloud image (never run `playwright install` here).
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const PAGE = process.argv[2] || 'index.html';   // e.g. review-palette.html
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const PUBLIC = path.join(ROOT, 'public');
const IMAGES = path.join(ROOT, 'tests/fixtures/images');
const OPENCV = '/vendor/opencv/4.13.0/opencv.js';
// Worker CSP exactly as decided in D-003 (docs/security.md §2); every *worker.js response gets it.
const WORKER_CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; connect-src 'self' data:; object-src 'none'; base-uri 'none'";
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };

function resolveFile(p) {
  const m = /^\/(real|stub|missing|hang)(\/.*)$/.exec(p);
  if (m) {
    const [, mount, rel] = m;
    if (rel === '/leak-worker.js') return path.join(HERE, 'leak-worker.js');
    if (mount === 'stub' && rel === '/js/vision/palette.js') return path.join(HERE, 'stub-palette.js');
    if (rel === OPENCV && mount === 'missing') return null;
    if (rel === OPENCV && mount === 'hang') return 'HANG';
    return path.join(PUBLIC, rel);
  }
  if (p.startsWith('/fixtures/')) return path.join(IMAGES, p.slice('/fixtures/'.length));
  return path.join(HERE, p === '/' ? 'index.html' : p);
}

const server = http.createServer(async (req, res) => {
  const p = path.posix.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const file = resolveFile(p);
  if (file === 'HANG') return;                                   // never answer; closed at shutdown
  if (!file || !(file.startsWith(ROOT))) return res.writeHead(404).end('not found');
  try {
    const body = await fs.readFile(file);
    const headers = { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' };
    if (/worker\.js$/.test(p)) headers['Content-Security-Policy'] = WORKER_CSP;     // D-003, docs/security.md
    res.writeHead(200, headers).end(body);
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://localhost:${server.address().port}`;

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
let ok = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
  page.on('console', (m) => console.log(`[console.${m.type()}] ${m.text()}`));
  await page.goto(`${base}/${PAGE}`);
  const result = await page.waitForFunction(() => window.__result, null, { timeout: 300000 }).then((h) => h.jsonValue());
  for (const line of result.log) console.log(line);
  ok = result.ok;
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
console.log(ok ? `PASS worker-harness/${PAGE}` : `FAIL worker-harness/${PAGE}`);
process.exit(ok ? 0 : 1);
