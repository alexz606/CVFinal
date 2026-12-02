/* Chromium harness for public/js/vision/palette.js (contract C2) against the real opencv.js 4.13.0.
 * Classic worker, loads the same two files as public/worker.js (C1). Posts { ok, log } to the page. */
importScripts('/public/vendor/opencv/4.13.0/opencv.js', '/public/js/vision/palette.js');

// 4.13.0 release build: global `cv` is an Emscripten thenable Module (NOT a Promise). `await cv` never settles.
function cvReady(c) {
  if (c instanceof Promise) return c;
  if (c && typeof c.Mat === 'function') return Promise.resolve(c);
  return new Promise((resolve) => c.then((m) => { delete m.then; resolve(m); }));
}

// ---- reference colour math (independent of OpenCV): sRGB D65 -> CIELAB, ΔE76 ----
function srgbToLab([r, g, b]) {
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const Y = (0.2126729 * R + 0.7151522 * G + 0.0721750 * B);
  const Z = (0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function bandsImage(W, H, bands) {   // bands: [[r,g,b, fraction], ...] vertical stripes
  const d = new Uint8ClampedArray(W * H * 4);
  const edges = []; let acc = 0; for (const b of bands) { acc += b[3]; edges.push(Math.round(acc * W)); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = edges.findIndex((e) => x < e); const [r, g, b] = bands[i];
    d.set([r, g, b, 255], (y * W + x) * 4);
  }
  return new ImageData(d, W, H);
}
async function loadSample(url) {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob);
  const oc = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = oc.getContext('2d');
  ctx.drawImage(bmp, 0, 0); bmp.close();
  return ctx.getImageData(0, 0, oc.width, oc.height);
}
const fmt = (p) => p.palette.map((s) => `${s.hex} ${(s.share * 100).toFixed(1)}%`).join(', ');
const ms = (v) => v.toFixed(1);

(async () => {
  const log = []; let ok = true;
  const check = (cond, msg) => { log.push((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) ok = false; };
  const tReady = performance.now();
  const cv = await cvReady(self.cv);
  log.push(`opencv ready in ${ms(performance.now() - tReady)} ms; HEAP8 ${cv.HEAP8.length} bytes`);

  // ---- T1 synthetic, 3 known colours, shares 50 / 33.3 / 16.7 % -------------------------------------
  const truth = [[230, 57, 70, 0.5], [29, 53, 87, 1 / 3], [241, 250, 238, 1 / 6]];
  for (const k of [3, 6]) {
    const r = extractPalette(cv, bandsImage(600, 400, truth), { k });
    log.push(`T1 k=${k}: ${fmt(r)}  (${ms(r.timings.total)} ms)`);
    truth.forEach(([R, G, B, share], i) => {
      const s = r.palette[i];
      const d = dE(srgbToLab([R, G, B]), srgbToLab(s.rgb));
      const dLab = dE(srgbToLab([R, G, B]), s.lab);
      check(d < 3 && dLab < 3 && Math.abs(s.share - share) <= 0.02,
        `T1 k=${k} colour ${i}: ${s.hex} ΔE(rgb)=${d.toFixed(2)} ΔE(lab field)=${dLab.toFixed(2)} share ${(s.share * 100).toFixed(2)}% vs ${(share * 100).toFixed(2)}%`);
    });
    check(r.palette.length <= k && r.palette.every((s) => /^#[0-9a-f]{6}$/.test(s.hex)), `T1 k=${k} ${r.palette.length} swatches, hex format`);
    check(r.quantized.width === 512 && r.quantized.height === 341 && r.quantized.data.length === 512 * 341 * 4,
      `T1 k=${k} quantized ${r.quantized.width}x${r.quantized.height} (long side ≤ 512)`);
    const allowed = new Set(r.palette.map((s) => s.rgb.join()));
    let foreign = 0; const q = r.quantized.data;
    for (let p = 0; p < q.length; p += 4) if (!allowed.has(`${q[p]},${q[p + 1]},${q[p + 2]}`)) foreign++;
    check(foreign === 0, `T1 k=${k} every quantized pixel is a palette colour (foreign=${foreign})`);
  }

  // ---- T2 transparent area: hidden green under alpha 0 must not appear ------------------------------
  {
    const W = 200, H = 100, d = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      d.set(x < 100 ? [0, 200, 0, 0] : (y < 50 ? [200, 30, 30, 255] : [30, 30, 200, 255]), (y * W + x) * 4);
    const r = extractPalette(cv, new ImageData(d, W, H), { k: 3 });
    log.push(`T2 transparent: ${fmt(r)} samples=${r.stats.samples}`);
    const green = r.palette.some((s) => s.rgb[1] > 150 && s.rgb[0] < 100);
    check(!green && r.stats.samples === 10000, 'T2 transparent pixels excluded (no green, 10000 opaque samples)');
    check(r.quantized.data[3] === 0 && r.quantized.data[(W * H - 1) * 4 + 3] === 255, 'T2 quantized keeps alpha');
  }

  // ---- T3 grayscale gradient → near-zero chroma ------------------------------------------------------
  {
    const W = 256, H = 64, d = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d.set([x, x, x, 255], (y * W + x) * 4);
    const r = extractPalette(cv, new ImageData(d, W, H), { k: 6 });
    const maxC = Math.max(...r.palette.map((s) => Math.hypot(s.lab[1], s.lab[2])));
    log.push(`T3 grayscale: ${fmt(r)}`);
    check(r.palette.length === 6 && maxC < 1, `T3 grayscale chroma max ${maxC.toFixed(3)} < 1`);
  }

  // ---- T4 tiny image (3×2, 2 colours, K=6 → K clipped/empty clusters dropped) -----------------------
  {
    const d = new Uint8ClampedArray([255,0,0,255, 255,0,0,255, 255,0,0,255, 0,0,255,255, 0,0,255,255, 0,0,255,255]);
    const r = extractPalette(cv, new ImageData(d, 3, 2), { k: 6 });
    log.push(`T4 tiny 3x2: ${fmt(r)} k=${r.stats.k} blurred=${r.stats.blurred}`);
    const s = r.palette.reduce((a, p) => a + p.share, 0);
    check(Math.abs(s - 1) < 1e-9 && r.palette.length === 2 && r.palette.every((p) => Math.abs(p.share - 0.5) < 1e-9) && r.quantized.width === 3,
      `T4 tiny image: K capped at 2 distinct colours, shares 50/50`);
  }

  // ---- T5 all transparent → clean error, no leak -----------------------------------------------------
  {
    let code = null;
    try { extractPalette(cv, new ImageData(new Uint8ClampedArray(16 * 16 * 4), 16, 16), {}); } catch (e) { code = e.code; }
    check(code === 'E_NO_PIXELS', `T5 fully transparent image throws E_NO_PIXELS (${code})`);
  }

  // ---- T6 large input (3000×2000) → result 512×341, cluster 256×171 ---------------------------------
  {
    const r = extractPalette(cv, bandsImage(3000, 2000, truth), { k: 6 });
    log.push(`T6 3000x2000: result ${r.quantized.width}x${r.quantized.height}, cluster ${r.stats.clusterSize.width}x${r.stats.clusterSize.height}, ${ms(r.timings.total)} ms (prepare ${ms(r.timings.prepare)}, kmeans ${ms(r.timings.kmeans)}, quantize ${ms(r.timings.quantize)})`);
    check(r.quantized.width === 512 && r.stats.clusterSize.width === 256, 'T6 large input downscaled');
  }

  // ---- T7 sample photos: 6 swatches, timings (5 runs each, first + median) --------------------------
  const samples = {};
  for (const name of ['fruits', 'baboon']) {
    let img;
    try { img = await loadSample(`/public/samples/${name}.jpg`); } catch (e) { check(false, `T7 ${name}.jpg load: ${e}`); continue; }
    samples[name] = img;
    const runs = [];
    let r;
    for (let i = 0; i < 5; i++) { r = extractPalette(cv, img, { k: 6 }); runs.push(r.timings); }
    const med = (key) => runs.map((t) => t[key]).sort((a, b) => a - b)[2];
    log.push(`T7 ${name} ${img.width}x${img.height}: ${fmt(r)}`);
    log.push(`T7 ${name} timings ms: first total ${ms(runs[0].total)}; median total ${ms(med('total'))} (prepare ${ms(med('prepare'))}, kmeans ${ms(med('kmeans'))}, quantize ${ms(med('quantize'))}); result ${r.quantized.width}x${r.quantized.height}`);
    log.push(`T7 ${name} lab: ${JSON.stringify(r.palette.map((s) => s.lab))}`);
    check(r.palette.length === 6, `T7 ${name} gives 6 swatches`);
    // determinism with the default seed
    const r2 = extractPalette(cv, img, { k: 6 });
    check(fmt(r2) === fmt(r), `T7 ${name} same palette on re-run (default seed)`);
  }

  // ---- T8 heap: 20 runs, then compare heap size and allocator position ------------------------------
  const probe = () => { const p = new cv.Mat(512, 512, cv.CV_8UC4); const off = p.data.byteOffset; p.delete(); return off; };
  const heapCheck = (label, fn, runs = 20) => {
    fn();                                             // warm-up (first-call allocations inside OpenCV)
    const before = { heap: cv.HEAP8.length, probe: probe() };
    for (let i = 0; i < runs; i++) fn();
    const after = { heap: cv.HEAP8.length, probe: probe() };
    return { before, after, same: before.heap === after.heap && before.probe === after.probe };
  };
  const img = samples.fruits || bandsImage(512, 480, truth);
  const h = heapCheck('fruits', () => extractPalette(cv, img, { k: 6 }));
  log.push(`T8 heap before ${JSON.stringify(h.before)} after 20 runs ${JSON.stringify(h.after)}`);
  check(h.same, 'T8 heap size and allocator position identical after 20 extractions');
  // negative control: the same check must catch a deliberate 1 MB leak per run
  const leaked = [];
  const bad = heapCheck('leaky', () => { extractPalette(cv, img, { k: 6 }); leaked.push(new cv.Mat(512, 512, cv.CV_8UC4)); });
  log.push(`T8 control (leaks 1 MB/run): before ${JSON.stringify(bad.before)} after ${JSON.stringify(bad.after)}`);
  check(!bad.same, 'T8 negative control: the heap check detects a deliberate leak');
  leaked.forEach((m) => m.delete());

  // ---- T9 not-ready cv is rejected clearly ------------------------------------------------------------
  { let msg = ''; try { extractPalette({}, bandsImage(4, 4, truth), {}); } catch (e) { msg = e.message; } check(/not ready/.test(msg), 'T9 unresolved cv rejected'); }

  postMessage({ ok, log });
})().catch((e) => postMessage({ ok: false, log: ['harness threw: ' + (e && e.stack || e)] }));
