/* Palette extraction pipeline (contract C2, docs/decisions.md D-001). Owner: opencv-js-expert.
 *
 * Classic script for the vision worker: importScripts('vendor/opencv/4.13.0/opencv.js', 'js/vision/palette.js').
 * Defines self.extractPalette(cv, imageData, { k = 6, maxSide = 256, resultMaxSide = 512, seed, blur }).
 *
 * `cv` must be the READY OpenCV module. In the official 4.13.0 opencv.js the global `cv` is an Emscripten
 * thenable Module, not a Promise: resolve it with
 *   new Promise(r => cv.then(m => { delete m.then; r(m); }))
 * (verified in Chromium, tests/fixtures/opencv-harness; `await cv` never settles).
 *
 * Pipeline (docs/01 §5, kmeans-palette-extraction skill):
 *   ImageData RGBA → (cv.resize INTER_AREA to ≤ resultMaxSide: "result" image) → cv.resize INTER_AREA to ≤ maxSide
 *   → RGBA2RGB → GaussianBlur 5×5 → CV_32F /255 → RGB2Lab (true CIELAB: L 0–100, a/b ≈ −127…127)
 *   → N×3 CV_32F samples (alpha ≤ 127 skipped) → cv.kmeans(K, EPS+MAX_ITER 20/1.0, attempts 3, KMEANS_PP_CENTERS)
 *   → shares from label counts → centers Lab→RGB (CV_32FC3) → sorted by share.
 * The quantized image maps every pixel of the result image (unblurred) to its nearest center in Lab.
 * Sources: https://docs.opencv.org/4.13.0/d5/d38/group__core__cluster.html (kmeans),
 *          https://docs.opencv.org/4.13.0/de/d25/imgproc_color_conversions.html (Lab, float input in [0,1]),
 *          https://docs.opencv.org/4.13.0/dd/d52/tutorial_js_geometric_transformations.html (resize).
 * Every Mat is deleted in `finally`; nothing returned references the Wasm heap.
 */
(function (root) {
  'use strict';

  const ALPHA_MIN = 128;   // pixels with alpha ≤ 127 are treated as transparent and skipped
  const DEFAULT_SEED = 0x5eed;

  function fitSize(w, h, maxSide) {
    const s = Math.min(1, maxSide / Math.max(w, h));
    return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
  }

  const toHex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
  const round2 = (v) => Math.round(v * 100) / 100;

  function extractPalette(cv, imageData, options) {
    const opts = options || {};
    const k = Math.round(opts.k ?? 6);
    const maxSide = Math.round(opts.maxSide ?? 256);
    const resultMaxSide = Math.round(opts.resultMaxSide ?? 512);
    const seed = opts.seed === undefined ? DEFAULT_SEED : opts.seed;   // null → no reseed (random)
    const blurOpt = opts.blur ?? 'auto';

    if (!cv || typeof cv.Mat !== 'function') {
      throw new TypeError('extractPalette: cv is not ready (await the opencv.js thenable first)');
    }
    if (!imageData || !imageData.data || !(imageData.width > 0) || !(imageData.height > 0)) {
      throw new TypeError('extractPalette: imageData with width, height and data is required');
    }
    if (!(k >= 1 && k <= 32)) throw new RangeError('extractPalette: k must be 1..32');

    const t0 = performance.now();
    const timings = {};
    const mats = [];
    const track = (m) => (mats.push(m), m);
    try {
      // --- 1. sizes: result image (≤ resultMaxSide) and clustering image (≤ maxSide) -------------------
      const src = track(cv.matFromImageData(imageData));                        // CV_8UC4 RGBA, full input
      const rs = fitSize(src.cols, src.rows, resultMaxSide);
      let result = src;                                                         // CV_8UC4 RGBA, long side ≤ resultMaxSide
      if (rs.width !== src.cols || rs.height !== src.rows) {
        result = track(new cv.Mat());
        cv.resize(src, result, new cv.Size(rs.width, rs.height), 0, 0, cv.INTER_AREA);
      }
      const ss = fitSize(result.cols, result.rows, maxSide);
      let small = result;                                                       // CV_8UC4 RGBA, long side ≤ maxSide
      if (ss.width !== result.cols || ss.height !== result.rows) {
        small = track(new cv.Mat());
        cv.resize(result, small, new cv.Size(ss.width, ss.height), 0, 0, cv.INTER_AREA);
      }

      // --- 2. clustering image: RGB → blur → float → true CIELAB ---------------------------------------
      const smallRgb = track(new cv.Mat());                                     // CV_8UC3
      cv.cvtColor(small, smallRgb, cv.COLOR_RGBA2RGB);
      const doBlur = blurOpt === 'auto' ? Math.min(smallRgb.rows, smallRgb.cols) >= 16 : !!blurOpt;
      if (doBlur) cv.GaussianBlur(smallRgb, smallRgb, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
      const smallRgbF = track(new cv.Mat());                                    // CV_32FC3, 0..1
      smallRgb.convertTo(smallRgbF, cv.CV_32F, 1 / 255, 0);
      const smallLab = track(new cv.Mat());                                     // CV_32FC3, L 0..100, a/b
      cv.cvtColor(smallRgbF, smallLab, cv.COLOR_RGB2Lab);

      // --- 3. samples N×3 CV_32F, transparent pixels skipped --------------------------------------------
      const n = small.rows * small.cols;
      let count = 0;
      const distinct = new Set();   // distinct opaque colours, counted only up to k (caps K: no duplicate centers)
      {
        const a = small.data, c = smallRgb.data;
        for (let i = 0; i < n; i++) {
          if (a[i * 4 + 3] < ALPHA_MIN) continue;
          count++;
          if (distinct.size <= k) distinct.add((c[i * 3] << 16) | (c[i * 3 + 1] << 8) | c[i * 3 + 2]);
        }
      }
      if (count === 0) {
        const err = new Error('extractPalette: the image has no opaque pixels');
        err.code = 'E_NO_PIXELS';
        throw err;
      }
      const K = Math.min(k, distinct.size);
      const samples = track(new cv.Mat(count, 3, cv.CV_32F));                   // CV_32F, count×3
      const labels = track(new cv.Mat());                                       // → CV_32S, count×1
      const centers = track(new cv.Mat());                                      // → CV_32F, K×3
      {
        // views taken after every allocation above (heap growth detaches old views)
        const f = samples.data32F, lab = smallLab.data32F, a = small.data;
        for (let i = 0, j = 0; i < n; i++) {
          if (a[i * 4 + 3] < ALPHA_MIN) continue;
          f[j++] = lab[i * 3]; f[j++] = lab[i * 3 + 1]; f[j++] = lab[i * 3 + 2];
        }
      }
      timings.prepare = performance.now() - t0;

      // --- 4. k-means ------------------------------------------------------------------------------------
      const t1 = performance.now();
      const criteria = new cv.TermCriteria(cv.TERM_CRITERIA_EPS + cv.TERM_CRITERIA_MAX_ITER, 20, 1.0);
      if (seed !== null && typeof cv.setRNGSeed === 'function') cv.setRNGSeed(seed | 0);
      const compactness = cv.kmeans(samples, K, labels, criteria, 3, cv.KMEANS_PP_CENTERS, centers);
      timings.kmeans = performance.now() - t1;

      // --- 5. shares and center colors -------------------------------------------------------------------
      const counts = new Array(K).fill(0);
      {
        const l = labels.data32S;
        for (let i = 0; i < count; i++) counts[l[i]]++;
      }
      const labRow = track(new cv.Mat(1, K, cv.CV_32FC3));                     // CV_32FC3 true Lab
      const rgbRow = track(new cv.Mat());                                       // → CV_32FC3 0..1
      const cLab = Array.from(centers.data32F.subarray(0, K * 3));
      labRow.data32F.set(cLab);
      cv.cvtColor(labRow, rgbRow, cv.COLOR_Lab2RGB);
      const rgbF = rgbRow.data32F;
      let entries = [];
      for (let c = 0; c < K; c++) {
        if (counts[c] === 0) continue;                                          // empty cluster
        const rgb = [0, 1, 2].map((j) => Math.max(0, Math.min(255, Math.round(rgbF[c * 3 + j] * 255))));
        entries.push({
          center: c,
          hex: toHex(rgb),
          rgb,
          lab: [round2(cLab[c * 3]), round2(cLab[c * 3 + 1]), round2(cLab[c * 3 + 2])],
          share: counts[c] / count,
        });
      }
      entries.sort((x, y) => y.share - x.share);

      // --- 6. quantized result image: each result pixel → nearest center (Lab), alpha kept -----------
      const t2 = performance.now();
      const resRgb = track(new cv.Mat());                                       // CV_8UC3
      cv.cvtColor(result, resRgb, cv.COLOR_RGBA2RGB);
      const resRgbF = track(new cv.Mat());                                      // CV_32FC3 0..1
      resRgb.convertTo(resRgbF, cv.CV_32F, 1 / 255, 0);
      const resLab = track(new cv.Mat());                                       // CV_32FC3 Lab
      cv.cvtColor(resRgbF, resLab, cv.COLOR_RGB2Lab);
      const W = result.cols, H = result.rows, m = W * H;
      const out = new Uint8ClampedArray(m * 4);                                 // plain JS memory, not the heap
      {
        const lab = resLab.data32F, alpha = result.data;
        const E = entries.length;
        const cl = new Float32Array(E * 3), cr = new Uint8Array(E * 3);
        entries.forEach((e, i) => {
          cl.set(cLab.slice(e.center * 3, e.center * 3 + 3), i * 3);
          cr.set(e.rgb, i * 3);
        });
        for (let p = 0; p < m; p++) {
          const L = lab[p * 3], A = lab[p * 3 + 1], B = lab[p * 3 + 2];
          let best = 0, bestD = Infinity;
          for (let i = 0; i < E; i++) {
            const dL = L - cl[i * 3], dA = A - cl[i * 3 + 1], dB = B - cl[i * 3 + 2];
            const d = dL * dL + dA * dA + dB * dB;
            if (d < bestD) { bestD = d; best = i; }
          }
          out[p * 4] = cr[best * 3]; out[p * 4 + 1] = cr[best * 3 + 1]; out[p * 4 + 2] = cr[best * 3 + 2];
          out[p * 4 + 3] = alpha[p * 4 + 3];
        }
      }
      timings.quantize = performance.now() - t2;
      timings.total = performance.now() - t0;

      return {
        palette: entries.map(({ hex, rgb, lab, share }) => ({ hex, rgb, lab, share })),
        quantized: { width: W, height: H, data: out },
        timings,
        stats: { k: K, samples: count, compactness, clusterSize: { width: small.cols, height: small.rows }, blurred: doBlur },
      };
    } finally {
      for (const mat of mats) mat.delete();
    }
  }

  root.extractPalette = extractPalette;
})(typeof self !== 'undefined' ? self : globalThis);
