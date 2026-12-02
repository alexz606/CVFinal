// Engine tests through the real vision client + worker.js + opencv.js, served with the production headers
// (netlify.toml via scripts/serve-local.mjs). They need no app UI, so they run before Milo's build exists.
// E2 mechanism: a SECOND client created in the page with a tiny jobTimeoutMs (no app hook needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, launchChromium, collectDiagnostics, rgbDistance } from './helpers.mjs';

let server, browser;
test.before(async () => { server = await startServer(); browser = await launchChromium(); });
test.after(async () => { await browser?.close(); await server?.close(); });

const BLANK = '__blank.html';
async function newPage(context) {
  const page = await context.newPage();
  await page.route(`**/${BLANK}`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>t</title>' }));
  await page.goto(server.url + BLANK);
  // helper in the page: ImageBitmap of vertical colour bands
  await page.evaluate(() => {
    window.bands = (colors, w = 240, h = 160) => {
      const c = new OffscreenCanvas(w, h); const g = c.getContext('2d');
      colors.forEach((col, i) => { g.fillStyle = col; g.fillRect(Math.floor(i * w / colors.length), 0, Math.ceil(w / colors.length), h); });
      return createImageBitmap(c);
    };
  });
  return page;
}

test('engine ready, three bands -> 3 colours near R/G/B, no CSP violations, no off-origin requests', async () => {
  const context = await browser.newContext();
  try {
    const d = collectDiagnostics(context, server.origin);
    const page = await newPage(context);
    const out = await page.evaluate(async () => {
      const { createVisionClient } = await import('/js/vision-client.js');
      const v = createVisionClient({ workerUrl: 'worker.js' });
      const t0 = performance.now(); await v.ready; const readyMs = performance.now() - t0;
      const r = await v.extract(await window.bands(['#ff0000', '#00ff00', '#0000ff']), { k: 3 });
      v.terminate();
      return { readyMs, palette: r.palette.map((p) => ({ hex: p.hex, share: p.share })), csp: window.__csp || [] };
    });
    assert.equal(out.palette.length, 3);
    for (const want of ['#ff0000', '#00ff00', '#0000ff']) {
      const best = Math.min(...out.palette.map((p) => rgbDistance(p.hex, want)));
      assert.ok(best < 20, `${want} within RGB distance 20, got ${best}`);
    }
    for (const p of out.palette) assert.ok(Math.abs(p.share - 1 / 3) < 0.03, `share ${p.share}`);
    assert.deepEqual(d.offOrigin, []);
    assert.deepEqual(d.csp, []);
    assert.deepEqual(d.pageErrors, []);
    console.log(`# engine ready in ${out.readyMs.toFixed(0)} ms`);
  } finally { await context.close(); }
});

test('E1: opencv.js answers 404 -> client fails with E1; after unroute, restart() gives a ready engine', async () => {
  const context = await browser.newContext();
  try {
    await context.route('**/vendor/opencv/**', (r) => r.fulfill({ status: 404, body: 'nope' }));
    const page = await newPage(context);
    const code = await page.evaluate(async () => {
      const { createVisionClient } = await import('/js/vision-client.js');
      window.v = createVisionClient({ workerUrl: 'worker.js', readyTimeoutMs: 15000 });
      try { await window.v.ready; return 'ready'; } catch (e) { return e.code; }
    });
    assert.equal(code, 'E1');
    await context.unroute('**/vendor/opencv/**');
    const state = await page.evaluate(async () => {
      window.v.restart();
      await window.v.ready; const s = window.v.state; window.v.terminate(); return s;
    });
    assert.equal(state, 'ready');
  } finally { await context.close(); }
});

test('E2: a job slower than jobTimeoutMs rejects with E2, the worker respawns and the next job succeeds', async () => {
  const context = await browser.newContext();
  try {
    const page = await newPage(context);
    const out = await page.evaluate(async () => {
      const { createVisionClient } = await import('/js/vision-client.js');
      const v = createVisionClient({ workerUrl: 'worker.js', jobTimeoutMs: 1 });   // lowered watchdog
      await v.ready;
      let code = 'none';
      try { await v.extract(await window.bands(['#ff0000', '#0000ff']), { k: 2 }); } catch (e) { code = e.code; }
      v.terminate();
      // fresh client with the normal watchdog proves a respawned/new engine works
      const v2 = createVisionClient({ workerUrl: 'worker.js' });
      const r = await v2.extract(await window.bands(['#ff0000', '#0000ff']), { k: 2 });
      v2.terminate();
      return { code, n: r.palette.length };
    });
    assert.equal(out.code, 'E2');
    assert.equal(out.n, 2);
  } finally { await context.close(); }
});

test('E2 recovery on the SAME client: after the watchdog fires the engine respawns and reports ready again', async () => {
  const context = await browser.newContext();
  try {
    const page = await newPage(context);
    const out = await page.evaluate(async () => {
      const { createVisionClient } = await import('/js/vision-client.js');
      const v = createVisionClient({ workerUrl: 'worker.js', jobTimeoutMs: 1 });
      await v.ready;
      const seen = [];
      v.onStatus(({ state }) => seen.push(state));
      let code = 'none';
      try { await v.extract(await window.bands(['#ff0000', '#0000ff']), { k: 2 }); } catch (e) { code = e.code; }
      await new Promise((res) => { const off = v.onStatus(({ state }) => { if (state === 'ready' && seen.includes('loading')) { off(); res(); } }); });
      const final = v.state; v.terminate();
      return { code, final, seen };
    });
    assert.equal(out.code, 'E2');
    assert.equal(out.final, 'ready');
    assert.ok(out.seen.includes('loading'), 'went through loading: ' + out.seen);
  } finally { await context.close(); }
});

test('leak: 20 extractions in a row, per-job time does not grow, JS heap stays bounded', async () => {
  const context = await browser.newContext();
  try {
    const page = await newPage(context);
    const out = await page.evaluate(async () => {
      const { createVisionClient } = await import('/js/vision-client.js');
      const v = createVisionClient({ workerUrl: 'worker.js' });
      await v.ready;
      const ms = []; const heap = [];
      for (let i = 0; i < 20; i++) {
        const t = performance.now();
        const r = await v.extract(await window.bands(['#ff0000', '#00ff00', '#0000ff', '#ffff00'], 256, 192), { k: 4 });
        if (r.palette.length < 3) throw new Error('bad palette on run ' + i);
        ms.push(performance.now() - t);
        heap.push(performance.memory ? performance.memory.usedJSHeapSize : 0);
      }
      v.terminate();
      return { ms, heap };
    });
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const early = avg(out.ms.slice(1, 6)); const late = avg(out.ms.slice(-5));
    console.log(`# 20 jobs: first ${out.ms[0].toFixed(0)} ms, early avg ${early.toFixed(0)} ms, late avg ${late.toFixed(0)} ms, heap ${(out.heap[0] / 1e6).toFixed(1)} -> ${(out.heap.at(-1) / 1e6).toFixed(1)} MB`);
    assert.ok(late < early * 2 + 50, `late ${late} vs early ${early}`);
    if (out.heap[0]) assert.ok(out.heap.at(-1) < out.heap[0] + 30e6, 'main-thread JS heap grew by more than 30 MB');
  } finally { await context.close(); }
});
