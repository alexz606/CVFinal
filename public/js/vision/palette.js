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
 *   → N×3 CV_32F samples (alpha ≤ 127 skipped; at most 65,536, fixed stride) → cv.kmeans(K, EPS+MAX_ITER 20/1.0, attempts 3, KMEANS_PP_CENTERS)
 *   → shares from label counts → centers Lab→RGB (CV_32FC3) → sorted by share.
 * The quantized image maps every pixel of the result image (unblurred) to its nearest center in Lab; the result
 * image is converted to Lab in bands of 256 rows so no full-size float Mat is ever allocated.
 * Limits: k 1..16 (larger values are clamped), maxSide 1..1024, resultMaxSide 1..4096 (outside → RangeError).
 * Sources: https://docs.opencv.org/4.13.0/d5/d38/group__core__cluster.html (kmeans),
 *          https://docs.opencv.org/4.13.0/de/d25/imgproc_color_conversions.html (Lab, float input in [0,1]),
 *          https://docs.opencv.org/4.13.0/dd/d52/tutorial_js_geometric_transformations.html (resize).
 * Every Mat is deleted in `finally` (big intermediates earlier, via release()); nothing returned references the heap.
 */
(function (root) {
  'use strict';

  const ALPHA_MIN = 128;        // pixels with alpha ≤ 127 are treated as transparent and skipped
  const DEFAULT_SEED = 0x5eed;  // D-004 R1: same photo → same palette
  const MAX_SAMPLES = 65536;    // k-means cost bound (review P1): 256² pixels, the default maxSide
  const K_MAX = 16;             // review P1; the app uses 3–10 (D-005)
  const MAX_SIDE_CAP = 1024;
  const RESULT_MAX_SIDE_CAP = 4096;
  const BAND_ROWS = 256;        // rows per Lab band in the quantize step (review P2)

  function fitSize(w, h, maxSide) {
    const s = Math.min(1, maxSide / Math.max(w, h));
    return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
  }

  function sideOption(value, fallback, cap, name) {
    const v = value ?? fallback;
    if (typeof v !== 'number' || !Number.isFinite(v) || Math.round(v) < 1 || Math.round(v) > cap) {
      throw new RangeError(`extractPalette: ${name} must be a number from 1 to ${cap} (got ${String(value)})`);
    }
    return Math.round(v);
  }

  const toHex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
  const round2 = (v) => Math.round(v * 100) / 100;

  function extractPalette(cv, imageData, options) {
    const opts = options || {};
    const kIn = opts.k ?? 6;
    if (typeof kIn !== 'number' || !Number.isFinite(kIn) || Math.round(kIn) < 1) {
      throw new RangeError(`extractPalette: k must be a number ≥ 1 (got ${String(opts.k)})`);
    }
    const k = Math.min(K_MAX, Math.round(kIn));                         // clamp, not throw (P1)
    const maxSide = sideOption(opts.maxSide, 256, MAX_SIDE_CAP, 'maxSide');
    const resultMaxSide = sideOption(opts.resultMaxSide, 512, RESULT_MAX_SIDE_CAP, 'resultMaxSide');
    // seed: number → cv.setRNGSeed(seed) before k-means (default 0x5eed). null → no reseed: k-means continues the
    // worker's RNG state. That is NOT "random": a fresh worker starts from OpenCV's fixed initial state (review P7).
    const seed = opts.seed === undefined ? DEFAULT_SEED : opts.seed;
    const blurOpt = opts.blur ?? 'auto';

    if (!cv || typeof cv.Mat !== 'function') {
      throw new TypeError('extractPalette: cv is not ready (resolve the opencv.js thenable first)');
    }
    // P3: validate fully before the first allocation (matFromImageData would leak its Mat if data.set threw)
    if (!imageData || !imageData.data || !Number.isInteger(imageData.width) || !Number.isInteger(imageData.height) ||
        imageData.width < 1 || imageData.height < 1 ||
        imageData.data.length !== imageData.width * imageData.height * 4) {
      throw new TypeError('extractPalette: imageData needs integer width, height and RGBA data of width*height*4 bytes');
    }

    const t0 = performance.now();
    const timings = {};
    const mats = [];
    const track = (m) => (mats.push(m), m);
    // P2: free a big intermediate as soon as it is consumed; removing it from `mats` keeps exactly one delete.
    const release = (m) => { const i = mats.indexOf(m); if (i >= 0) { mats.splice(i, 1); m.delete(); } };
    try {
      // --- 1. sizes: result image (≤ resultMaxSide) and clustering image (≤ maxSide) -------------------
      const src = track(cv.matFromImageData(imageData));                        // CV_8UC4 RGBA, full input
      const rs = fitSize(src.cols, src.rows, resultMaxSide);
      let result = src;                                                         // CV_8UC4 RGBA, long side ≤ resultMaxSide
      if (rs.width !== src.cols || rs.height !== src.rows) {
        result = track(new cv.Mat());
        cv.resize(src, result, new cv.Size(rs.width, rs.height), 0, 0, cv.INTER_AREA);
        release(src);                                                           // input no longer needed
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
      release(smallRgbF);

      // --- 3. samples ≤ MAX_SAMPLES × 3 CV_32F: opaque pixels, every `stride`-th (deterministic) ---------
      const n = small.rows * small.cols;
      let opaque = 0;
      {
        const a = small.data;
        for (let i = 0; i < n; i++) if (a[i * 4 + 3] >= ALPHA_MIN) opaque++;
      }
      if (opaque === 0) {
        const err = new Error('extractPalette: the image has no opaque pixels');
        err.code = 'E_NO_PIXELS';
        throw err;
      }
      const stride = Math.ceil(opaque / MAX_SAMPLES);
      const count = Math.ceil(opaque / stride);                                 // opaque indices j with j % stride === 0
      const distinct = new Set();   // distinct sampled colours, counted only up to k (caps K: no duplicate centers)
      {
        const a = small.data, c = smallRgb.data;
        for (let i = 0, j = 0; i < n; i++) {
          if (a[i * 4 + 3] < ALPHA_MIN) continue;
          if (j++ % stride !== 0) continue;
          if (distinct.size > k) break;
          distinct.add((c[i * 3] << 16) | (c[i * 3 + 1] << 8) | c[i * 3 + 2]);
        }
      }
      const K = Math.min(k, distinct.size);
      const samples = track(new cv.Mat(count, 3, cv.CV_32F));                   // CV_32F, count×3
      const labels = track(new cv.Mat());                                       // → CV_32S, count×1
      const centers = track(new cv.Mat());                                      // → CV_32F, K×3
      {
        // views taken after every allocation above (heap growth detaches old views)
        const f = samples.data32F, lab = smallLab.data32F, a = small.data;
        let w = 0;
        for (let i = 0, j = 0; i < n; i++) {
          if (a[i * 4 + 3] < ALPHA_MIN) continue;
          if (j++ % stride !== 0) continue;
          f[w++] = lab[i * 3]; f[w++] = lab[i * 3 + 1]; f[w++] = lab[i * 3 + 2];
        }
        if (w !== count * 3) throw new Error(`extractPalette: internal sample count mismatch ${w / 3} ≠ ${count}`);
      }
      release(smallLab); release(smallRgb);
      if (small !== result) release(small);
      timings.prepare = performance.now() - t0;

      // --- 4. k-means ------------------------------------------------------------------------------------
      const t1 = performance.now();
      const criteria = new cv.TermCriteria(cv.TERM_CRITERIA_EPS + cv.TERM_CRITERIA_MAX_ITER, 20, 1.0);
      if (seed !== null && typeof cv.setRNGSeed === 'function') cv.setRNGSeed(seed | 0);
      const compactness = cv.kmeans(samples, K, labels, criteria, 3, cv.KMEANS_PP_CENTERS, centers);
      release(samples);
      timings.kmeans = performance.now() - t1;

      // --- 5. shares (from the sampled pixels' labels) and center colors ---------------------------------
      const counts = new Array(K).fill(0);
      {
        const l = labels.data32S;
        for (let i = 0; i < count; i++) counts[l[i]]++;
      }
      release(labels);
      const labRow = track(new cv.Mat(1, K, cv.CV_32FC3));                     // CV_32FC3 true Lab
      const rgbRow = track(new cv.Mat());                                       // → CV_32FC3 0..1
      const cLab = Array.from(centers.data32F.subarray(0, K * 3));
      labRow.data32F.set(cLab);
      cv.cvtColor(labRow, rgbRow, cv.COLOR_Lab2RGB);
      const rgbF = rgbRow.data32F;
      const entries = [];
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
      release(labRow); release(rgbRow); release(centers);

      // --- 6. quantized result image: each result pixel → nearest center (Lab), alpha kept -----------
      // Lab in bands of BAND_ROWS rows: peak extra heap ≈ W·256·(3 + 12 + 12) bytes instead of W·H·27.
      const t2 = performance.now();
      const W = result.cols, H = result.rows;
      const out = new Uint8ClampedArray(W * H * 4);                             // plain JS memory, not the heap
      const E = entries.length;
      const cl = new Float32Array(E * 3), cr = new Uint8Array(E * 3);
      entries.forEach((e, i) => {
        cl.set(cLab.slice(e.center * 3, e.center * 3 + 3), i * 3);
        cr.set(e.rgb, i * 3);
      });
      const bandRgb = track(new cv.Mat());                                      // CV_8UC3, ≤ W×BAND_ROWS
      const bandRgbF = track(new cv.Mat());                                     // CV_32FC3 0..1
      const bandLab = track(new cv.Mat());                                      // CV_32FC3 Lab
      for (let y0 = 0; y0 < H; y0 += BAND_ROWS) {
        const h = Math.min(BAND_ROWS, H - y0);
        const roi = track(result.roi(new cv.Rect(0, y0, W, h)));                // view into result (CV_8UC4)
        cv.cvtColor(roi, bandRgb, cv.COLOR_RGBA2RGB);
        release(roi);
        bandRgb.convertTo(bandRgbF, cv.CV_32F, 1 / 255, 0);
        cv.cvtColor(bandRgbF, bandLab, cv.COLOR_RGB2Lab);
        const lab = bandLab.data32F, alpha = result.data;                       // views after this band's allocations
        const base = y0 * W, m = h * W;
        for (let q = 0; q < m; q++) {
          const L = lab[q * 3], A = lab[q * 3 + 1], B = lab[q * 3 + 2];
          let best = 0, bestD = Infinity;
          for (let i = 0; i < E; i++) {
            const dL = L - cl[i * 3], dA = A - cl[i * 3 + 1], dB = B - cl[i * 3 + 2];
            const d = dL * dL + dA * dA + dB * dB;
            if (d < bestD) { bestD = d; best = i; }
          }
          const p = (base + q) * 4;
          out[p] = cr[best * 3]; out[p + 1] = cr[best * 3 + 1]; out[p + 2] = cr[best * 3 + 2];
          out[p + 3] = alpha[p + 3];
        }
      }
      timings.quantize = performance.now() - t2;
      timings.total = performance.now() - t0;

      return {
        palette: entries.map(({ hex, rgb, lab, share }) => ({ hex, rgb, lab, share })),
        quantized: { width: W, height: H, data: out },
        timings,
        stats: {
          k: K, kRequested: Math.round(kIn), samples: count, opaquePixels: opaque, sampleStride: stride, compactness,
          clusterSize: { width: ss.width, height: ss.height }, blurred: doBlur,
        },
      };
    } finally {
      // P4: one failing delete must not leak the rest or hide the original error
      for (const mat of mats) { try { mat.delete(); } catch (_) { /* keep going; original error wins */ } }
    }
  }

  root.extractPalette = extractPalette;
})(typeof self !== 'undefined' ? self : globalThis);
