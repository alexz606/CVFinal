// Example 03 — the optional "crop to subject" step on a synthetic photo of a tilted card:
//   GaussianBlur -> Canny -> findContours -> largest contour -> arcLength -> approxPolyDP (4 corners)
//   -> order corners -> getPerspectiveTransform -> warpPerspective (flattened card)
// plus adaptiveThreshold vs. global threshold under uneven lighting.
// Run (Node): OPENCV_JS=/path/to/opencv.js node crop-to-subject.js
// Sources: https://docs.opencv.org/4.13.0/d7/de1/tutorial_js_canny.html
//          https://docs.opencv.org/4.13.0/d5/daa/tutorial_js_contours_begin.html
//          https://docs.opencv.org/4.13.0/dc/dcf/tutorial_js_contour_features.html
//          https://docs.opencv.org/4.13.0/dd/d52/tutorial_js_geometric_transformations.html
//          https://docs.opencv.org/4.13.0/d7/dd0/tutorial_js_thresholding.html
// Dual-mode: runs in a Chromium worker via ../run.html?ex=<this file> (verified), or under Node (see README).
const assert = (typeof self !== 'undefined' && self.miniAssert) || require('node:assert/strict');

// Order 4 points as top-left, top-right, bottom-right, bottom-left (sum / difference trick)
function orderCorners(pts) {
  const bySum = [...pts].sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  const byDiff = [...pts].sort((a, b) => (a[1] - a[0]) - (b[1] - b[0]));
  return [bySum[0], byDiff[0], bySum[3], byDiff[3]];
}

async function main(cv) {
  const mats = []; const track = (m) => (mats.push(m), m);
  try {
    // ---- synthetic photo: dark table (60) with a light tilted card (220) ----
    const truth = [[40, 30], [170, 50], [160, 170], [30, 150]];
    const img = track(new cv.Mat(200, 200, cv.CV_8UC1, new cv.Scalar(60)));
    const poly = track(cv.matFromArray(4, 1, cv.CV_32SC2, truth.flat()));
    const polys = track(new cv.MatVector()); polys.push_back(poly);
    cv.fillPoly(img, polys, new cv.Scalar(220));

    // ---- edges -> contours ----
    const blurred = track(new cv.Mat()); cv.GaussianBlur(img, blurred, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
    const edges = track(new cv.Mat()); cv.Canny(blurred, edges, 50, 150, 3, false);
    const contours = track(new cv.MatVector()), hierarchy = track(new cv.Mat());
    cv.findContours(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    assert.ok(contours.size() >= 1, 'found contours');

    let best = null, bestArea = 0;
    for (let i = 0; i < contours.size(); i++) {
      const c = track(contours.get(i));                 // Mats from MatVector.get must be deleted too
      const a = cv.contourArea(c, false);
      if (a > bestArea) { bestArea = a; best = c; }
    }
    const approx = track(new cv.Mat());
    cv.approxPolyDP(best, approx, 0.02 * cv.arcLength(best, true), true);
    console.log(`contours=${contours.size()} largest area=${bestArea.toFixed(0)} approx vertices=${approx.rows}`);
    assert.equal(approx.rows, 4, 'card simplifies to 4 corners');

    const found = [];
    for (let i = 0; i < 4; i++) found.push([approx.data32S[i * 2], approx.data32S[i * 2 + 1]]);
    const [tl, tr, br, bl] = orderCorners(found);
    console.log('corners (tl,tr,br,bl):', JSON.stringify([tl, tr, br, bl]));
    [tl, tr, br, bl].forEach((p, i) => assert.ok(Math.hypot(p[0] - truth[i][0], p[1] - truth[i][1]) <= 4, `corner ${i}`));

    // ---- perspective warp to a 120x120 flat card ----
    const S = 120;
    const srcQuad = track(cv.matFromArray(4, 1, cv.CV_32FC2, [tl, tr, br, bl].flat()));
    const dstQuad = track(cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, S - 1, 0, S - 1, S - 1, 0, S - 1]));
    const M = track(cv.getPerspectiveTransform(srcQuad, dstQuad));
    assert.equal(M.rows, 3); assert.equal(M.cols, 3);
    const flat = track(new cv.Mat());
    cv.warpPerspective(img, flat, M, new cv.Size(S, S), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar());
    const inner = [flat.ucharAt(10, 10), flat.ucharAt(60, 60), flat.ucharAt(S - 11, S - 11)];
    console.log('flattened card pixels (should be ~220):', inner);
    assert.ok(inner.every((v) => v > 200), 'warped output is the card, not the table');

    // ---- adaptiveThreshold vs global threshold under uneven light ----
    const lit = track(new cv.Mat(100, 200, cv.CV_8UC1));
    for (let y = 0; y < 100; y++) for (let x = 0; x < 200; x++) lit.data[y * 200 + x] = 50 + Math.round(x * 150 / 199); // left dark -> right bright
    cv.rectangle(lit, new cv.Point(98, 0), new cv.Point(100, 99), new cv.Scalar(0), -1);  // a 3px dark stroke
    const globalBin = track(new cv.Mat()), adaptiveBin = track(new cv.Mat());
    cv.threshold(lit, globalBin, 127, 255, cv.THRESH_BINARY);
    cv.adaptiveThreshold(lit, adaptiveBin, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, 11, 2);
    const blackGlobal = lit.rows * lit.cols - cv.countNonZero(globalBin);
    const blackAdaptive = lit.rows * lit.cols - cv.countNonZero(adaptiveBin);
    console.log(`black pixels: global=${blackGlobal} (dark half of the page), adaptive=${blackAdaptive} (≈ only the 300-px stroke)`);
    assert.ok(blackGlobal > 5000);
    assert.ok(blackAdaptive >= 300 && blackAdaptive < 1200);
    console.log('OK 03-crop-to-subject');
  } finally {
    for (const m of mats) m.delete();
  }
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
