// Example 02 — dominant-color palette with cv.kmeans on a synthetic image with KNOWN colors.
// Pipeline (docs/01 §5): RGBA -> RGB -> Lab -> N x 3 CV_32F samples -> kmeans(K, PP centers)
//                        -> shares -> Lab centers back to RGB -> sort by share.
// Run (Node): OPENCV_JS=/path/to/opencv.js node kmeans-palette.js
// Sources: https://docs.opencv.org/4.13.0/d5/d38/group__core__cluster.html (kmeans, KmeansFlags)
//          https://docs.opencv.org/4.13.0/db/d64/tutorial_js_colorspaces.html (cvtColor)
//          OpenCV k-means color quantization tutorial (py_kmeans_opencv), basic ops (data32F)
// Dual-mode: runs in a Chromium worker via ../run.html?ex=<this file> (verified), or under Node (see README).
const assert = (typeof self !== 'undefined' && self.miniAssert) || require('node:assert/strict');

function extractPalette(cv, rgbaBytes, width, height, K) {
  const mats = []; const track = (m) => (mats.push(m), m);
  try {
    const src = track(cv.matFromArray(height, width, cv.CV_8UC4, Array.from(rgbaBytes)));
    const rgb = track(new cv.Mat()); cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
    const lab = track(new cv.Mat()); cv.cvtColor(rgb, lab, cv.COLOR_RGB2Lab);   // 8-bit Lab (scaled)

    const n = width * height;
    const samples = track(new cv.Mat(n, 3, cv.CV_32F));        // one row per pixel, 3 float columns
    const f = samples.data32F, d = lab.data;                    // views taken AFTER allocation
    for (let i = 0; i < n * 3; i++) f[i] = d[i];

    const labels = track(new cv.Mat()), centers = track(new cv.Mat());
    const criteria = new cv.TermCriteria(cv.TERM_CRITERIA_EPS + cv.TERM_CRITERIA_MAX_ITER, 20, 1.0);
    cv.setRNGSeed(42);                                          // repeatable result for this example
    const compactness = cv.kmeans(samples, K, labels, criteria, 3, cv.KMEANS_PP_CENTERS, centers);
    assert.equal(labels.rows, n); assert.equal(centers.rows, K); assert.equal(centers.type(), cv.CV_32F);

    const counts = new Array(K).fill(0);
    for (const l of labels.data32S) counts[l]++;

    const labRow = track(new cv.Mat(1, K, cv.CV_8UC3));         // centers -> 1xK 8-bit Lab image
    const c = centers.data32F;
    for (let k = 0; k < K * 3; k++) labRow.data[k] = Math.max(0, Math.min(255, Math.round(c[k])));
    const rgbRow = track(new cv.Mat()); cv.cvtColor(labRow, rgbRow, cv.COLOR_Lab2RGB);

    const palette = [];
    for (let k = 0; k < K; k++) {
      const [r, g, b] = rgbRow.data.slice(k * 3, k * 3 + 3);
      palette.push({ rgb: [r, g, b], hex: '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''), share: counts[k] / n });
    }
    return { palette: palette.sort((a, b) => b.share - a.share), compactness };
  } finally {
    for (const m of mats) m.delete();
  }
}

async function main(cv) {

  // 60x60 image: 3 vertical bands -> expected shares 50% / 33.3% / 16.7%
  const W = 60, H = 60, bands = [[230, 57, 70, 30], [29, 53, 87, 20], [241, 250, 238, 10]];
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [r, g, b] = x < 30 ? bands[0] : x < 50 ? bands[1] : bands[2];
    px.set([r, g, b, 255], (y * W + x) * 4);
  }

  const { palette, compactness } = extractPalette(cv, px, W, H, 3);
  console.log('compactness:', compactness.toFixed(1));
  console.table(palette.map((p) => ({ hex: p.hex, share: p.share.toFixed(3) })));

  bands.forEach(([r, g, b, w], i) => {
    const got = palette[i];
    // tolerance: 8-bit Lab round trip can move a channel by a few units
    assert.ok(got.rgb.every((v, j) => Math.abs(v - [r, g, b][j]) <= 4), `color ${i}: ${got.rgb} vs ${[r, g, b]}`);
    assert.ok(Math.abs(got.share - w / W) < 0.01, `share ${i}`);
  });
  console.log('OK 02-kmeans-palette');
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
