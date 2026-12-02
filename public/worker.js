/* Vision worker (contract C1, docs/decisions.md D-001). Owner: wasm-expert.
 *
 * Classic worker: `new Worker('worker.js')`. importScripts is not available in module workers
 * (MDN WorkerGlobalScope.importScripts). Loads opencv.js exactly once per worker and the C2 pipeline.
 *
 * main -> worker  {type:'extract', id, bitmap /* ImageBitmap, transferred *\/, options:{k, maxSide, resultMaxSide}}
 * worker -> main  {type:'ready', version}
 *                 {type:'fatal', message}                    engine cannot run (load failed / runtime aborted)
 *                 {type:'progress', id, stage}               'decode' | 'cluster' | 'done'
 *                 {type:'result', id, palette, quantized:{width, height, buffer /* RGBA, transferred *\/}, timings}
 *                 {type:'error', id, code /* 'E3' | 'E_PIPELINE' *\/, message}
 *
 * Readiness (measured in Chromium against the shipped 4.13.0 file, see tests/fixtures/worker-harness):
 *   the global `cv` is an Emscripten *thenable* Module, NOT a Promise (`cv instanceof Promise === false`,
 *   cv.Mat undefined right after importScripts). `await cv` never settles: resolving a Promise with a
 *   thenable whose then() calls back synchronously loops forever in microtasks and starves the worker's
 *   event loop. So: wait with cv.then(callback), never resolve/await/return the Module itself, and drop
 *   its `then` once ready so nobody can fall into that trap later. A real Promise (future builds) also works.
 *
 * Out of memory (measured): a failed C++ allocation throws a bare number (exception pointer; this build has
 * no cv.exceptionFromPtr), with the Wasm heap at its 1 GiB maximum; a failed JS-side allocation throws a
 * RangeError ("Out of memory at ImageData creation."). Both map to E3. Wasm memory never shrinks, so the
 * client respawns this worker after E3.
 * DANGER (measured): an allocation that needs the heap to grow PAST 1 GiB (e.g. one 16500x16500 RGBA Mat on a
 * fresh heap) crashes the whole renderer process (tab), with no catchable error: this runtime's
 * emscripten_resize_heap reports success after capping growth at 1 GiB. So sizes are clamped below before
 * OpenCV sees them, and the client recycles the worker when the heap passes 512 MiB.
 */
'use strict';

const OPENCV_URL = 'vendor/opencv/4.13.0/opencv.js';
const PALETTE_URL = 'js/vision/palette.js';
const HEAP_MAX_BYTES = 1073741824;        // opencv.js 4.13.0: 128 MiB initial, grows to 1 GiB max
const DECODE_FACTOR = 2;                  // decode at most 2x the result size; palette.js does the final INTER_AREA
const DECODE_MAX_SIDE = 4096;             // hard cap: bounds every allocation in a job (peak heap ~200 MB measured worst case)
const MAX_SIDE_LIMIT = 1024;              // options.maxSide clamp (k-means sample image)
const RESULT_MAX_SIDE_LIMIT = 2048;       // options.resultMaxSide clamp (quantized image)

const T0 = performance.now();
let runtimeAborted = null;                // abort reason once Emscripten has aborted (runtime is dead)
let growFailures = 0;                     // WebAssembly.Memory.grow() refusals (browser could not grow the heap)
let fatalSent = false;
let isReady = false;

function fatal(message) {
  if (fatalSent) return;
  fatalSent = true;
  postMessage({ type: 'fatal', message: String(message) });
}

function errText(e) {
  if (typeof e === 'number') return `OpenCV C++ exception (ptr ${e})`;
  return String((e && e.message) || e);
}

// Count heap-growth refusals so a C++ allocation failure below the 1 GiB cap is still recognised as E3.
(function watchGrow() {
  const proto = self.WebAssembly && WebAssembly.Memory && WebAssembly.Memory.prototype;
  if (!proto || typeof proto.grow !== 'function') return;
  const grow = proto.grow;
  proto.grow = function (delta) {
    try { return grow.call(this, delta); } catch (e) { growFailures++; throw e; }
  };
})();

// The UMD wrapper calls cv(Module) with this global object, so these hooks reach the Emscripten runtime.
let rejectLoad = null;
self.Module = {
  onAbort(what) {
    runtimeAborted = String(what);
    if (rejectLoad) rejectLoad(new Error('OpenCV runtime aborted: ' + runtimeAborted));
  },
};

let loadError = null;
try {
  if (typeof OffscreenCanvas !== 'function') throw new Error('OffscreenCanvas is not supported in this browser');
  importScripts(OPENCV_URL, PALETTE_URL);
  if (typeof self.extractPalette !== 'function') throw new Error(PALETTE_URL + ' did not define self.extractPalette');
  if (!self.cv) throw new Error(OPENCV_URL + ' did not define cv');
} catch (e) {
  loadError = e;
}

const ready = loadError ? Promise.reject(loadError) : new Promise((resolve, reject) => {
  rejectLoad = reject;
  if (runtimeAborted) { reject(new Error('OpenCV runtime aborted: ' + runtimeAborted)); return; }
  const c = self.cv;
  const done = (mod) => {
    // Never pass the Module to resolve(): it is a thenable (see header).
    if (mod && typeof mod === 'object') self.cv = mod;
    if (self.cv && typeof self.cv.then === 'function' && !(self.cv instanceof Promise)) delete self.cv.then;
    if (typeof self.cv.Mat !== 'function') { reject(new Error('OpenCV runtime initialised without cv.Mat')); return; }
    resolve();
  };
  try {
    if (c instanceof Promise) c.then(done, reject);          // Promise-style build
    else if (typeof c.then === 'function') c.then(done);     // Emscripten thenable (the shipped 4.13.0 file)
    else done(c);                                            // already initialised
  } catch (e) { reject(e); }
});

ready.then(() => {
  isReady = true;
  let version = '4.13.0';
  try { version = (/OpenCV ([0-9][0-9.]*)/.exec(self.cv.getBuildInformation()) || [])[1] || version; } catch { /* keep default */ }
  postMessage({ type: 'ready', version });
}, (e) => fatal(errText(e)));

function heapBytes() {
  try { return self.cv.HEAP8.length; } catch { return 0; }
}

function classify(err, growFailuresBefore) {
  const msg = errText(err);
  if (err instanceof RangeError && /memory|allocat/i.test(msg)) return 'E3';
  if (typeof err === 'number') {
    // C++ exception: we cannot read its text in this build. It is OOM when the heap could not grow further.
    if (heapBytes() >= HEAP_MAX_BYTES || growFailures > growFailuresBefore) return 'E3';
    return 'E_PIPELINE';
  }
  if (/out of memory|cannot enlarge memory|\bOOM\b|allocation failed/i.test(msg)) return 'E3';
  return 'E_PIPELINE';
}

const num = (v, lo, hi, dflt) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : dflt);

function decode(bitmap, cap) {
  if (!bitmap || !(bitmap.width > 0) || !(bitmap.height > 0)) {
    throw new TypeError('extract: bitmap must be a non-empty, unclosed ImageBitmap');
  }
  const s = Math.min(1, cap / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * s));
  const h = Math.max(1, Math.round(bitmap.height * s));
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('OffscreenCanvas 2d context unavailable');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  canvas.width = canvas.height = 0;                          // drop the backing store now
  return imageData;
}

async function runExtract(msg) {
  const id = msg.id;
  const bitmap = msg.bitmap;
  const tQueued = performance.now();
  let growBefore = growFailures;
  try {
    await ready;
    if (runtimeAborted) throw new Error('OpenCV runtime aborted: ' + runtimeAborted);
    growBefore = growFailures;
    const o = msg.options || {};
    const options = Object.assign({}, o, {
      k: num(o.k, 1, 32, 6),
      maxSide: num(o.maxSide, 8, MAX_SIDE_LIMIT, 256),
      resultMaxSide: num(o.resultMaxSide, 8, RESULT_MAX_SIDE_LIMIT, 512),
    });

    const t0 = performance.now();
    postMessage({ type: 'progress', id, stage: 'decode' });
    let imageData;
    try {
      imageData = decode(bitmap, Math.min(DECODE_MAX_SIDE, Math.max(options.maxSide, options.resultMaxSide) * DECODE_FACTOR));
    } finally {
      if (bitmap && typeof bitmap.close === 'function') bitmap.close();
    }
    const t1 = performance.now();

    postMessage({ type: 'progress', id, stage: 'cluster' });
    const out = self.extractPalette(self.cv, imageData, options);
    const t2 = performance.now();

    const q = out && out.quantized;
    if (!q || !(q.data instanceof Uint8ClampedArray) || q.data.length !== q.width * q.height * 4) {
      throw new Error('extractPalette returned no valid quantized image');
    }
    // Transfer exactly the pixels: copy only if the view does not own its whole buffer.
    const buffer = (q.data.byteOffset === 0 && q.data.byteLength === q.data.buffer.byteLength)
      ? q.data.buffer : q.data.slice().buffer;
    const timings = Object.assign({}, out.timings, {
      wait: t0 - tQueued,
      decode: t1 - t0,
      extract: t2 - t1,
      total: performance.now() - t0,
      heapBytes: heapBytes(),
    });
    postMessage({ type: 'progress', id, stage: 'done' });
    postMessage({ type: 'result', id, palette: out.palette, quantized: { width: q.width, height: q.height, buffer }, timings },
      [buffer]);
  } catch (err) {
    if (bitmap && typeof bitmap.close === 'function') { try { bitmap.close(); } catch { /* already closed */ } }
    postMessage({ type: 'error', id, code: classify(err, growBefore), message: errText(err) });
    if (runtimeAborted && isReady) fatal('OpenCV runtime aborted: ' + runtimeAborted);   // client respawns
  }
}

self.onmessage = (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'extract') runExtract(msg);
  // Unknown types are ignored on purpose (forward compatible); the client's watchdog covers mistakes.
};

// Exposed for diagnostics in DevTools (worker context): load time of this worker in ms.
self.__visionWorkerStartedAt = T0;
