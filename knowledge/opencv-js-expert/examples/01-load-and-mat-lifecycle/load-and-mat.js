// Example 01 — load opencv.js, wait until it is ready, create Mats, read pixels, delete them.
// Run (Node): OPENCV_JS=/path/to/opencv.js node load-and-mat.js
// Source patterns: https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
//                  https://docs.opencv.org/4.13.0/de/d06/tutorial_js_basic_ops.html
// Dual-mode: runs in a Chromium worker via ../run.html?ex=<this file> (verified), or under Node (see README).
const assert = (typeof self !== 'undefined' && self.miniAssert) || require('node:assert/strict');

async function main(cv) {
  console.log(`cv.Mat is ${typeof cv.Mat}`);

  const mats = [];
  const track = (m) => (mats.push(m), m);
  try {
    // 2x2 RGBA image built from a JS array (cv.matFromArray), like canvas ImageData would give
    const rgba = track(cv.matFromArray(2, 2, cv.CV_8UC4, [
      255, 0, 0, 255,    0, 255, 0, 255,
      0, 0, 255, 255,    255, 255, 255, 255,
    ]));
    assert.equal(rgba.type(), cv.CV_8UC4);
    assert.equal(rgba.channels(), 4);

    // Pixel access three ways (data / ucharPtr / ucharAt)
    const row = 1, col = 0, ch = rgba.channels();
    const viaData = rgba.data[row * rgba.cols * ch + col * ch + 2];   // B of pixel (1,0)
    const viaPtr = rgba.ucharPtr(row, col)[2];
    const viaAt = rgba.ucharAt(row, col * ch + 2);
    assert.deepEqual([viaData, viaPtr, viaAt], [255, 255, 255]);

    // cvtColor RGBA -> GRAY creates a new Mat in the Wasm heap
    const gray = track(new cv.Mat());
    cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
    assert.equal(gray.type(), cv.CV_8UC1);
    console.log('gray pixels:', Array.from(gray.data)); // white pixel must be 255

    // MatVector: the Mat returned by get(i) must be deleted too
    const vec = track(new cv.MatVector());
    vec.push_back(gray);
    const fromVec = track(vec.get(0));
    assert.equal(fromVec.rows, 2);
  } finally {
    // Every Mat lives in Emscripten's heap; the JS GC never frees it.
    for (const m of mats) m.delete();
  }
  // A deleted Mat must not be used again: Embind throws on a deleted handle
  let threw = false;
  try { mats[0].rows; mats[0].type(); } catch (e) { threw = true; }
  console.log('using a deleted Mat throws:', threw);
  assert.ok(threw);
  console.log('OK 01-load-and-mat-lifecycle');
}

// ---- entry points ----
// 4.13.0 release build: `cv` is an Emscripten THENABLE Module, not a Promise. `await cv` never settles and
// `(cv instanceof Promise) ? await cv : cv` returns it before the runtime is ready. Unwrap with cv.then + delete then.
function cvReady(c) {
  if (c instanceof Promise) return c;
  if (c && typeof c.Mat === 'function') return Promise.resolve(c);
  return new Promise((resolve) => c.then((m) => { delete m.then; resolve(m); }));
}
if (typeof self !== 'undefined' && self.miniAssert) {
  self.runExample = main;                                     // browser worker: run-worker.js calls it
} else {
  const path = require('node:path');
  const OPENCV_JS = process.env.OPENCV_JS || path.resolve(__dirname, '../../../../public/vendor/opencv/4.13.0/opencv.js');
  cvReady(require(OPENCV_JS)).then(main).catch((e) => { console.error(e); process.exit(1); });
}
