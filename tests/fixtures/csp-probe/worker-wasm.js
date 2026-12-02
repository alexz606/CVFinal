// CSP probe: loads the real opencv.js, awaits cv, runs a small cv.kmeans.
// Served as /worker-wasm.js and /worker-eval.js (same code, different CSP headers; see headers.json). Keep the two files identical.
const log = [];
self.addEventListener('securitypolicyviolation', (e) => log.push(`CSP violation: ${e.violatedDirective} blocked ${e.blockedURI || 'eval'}`));
self.onmessage = async () => {
  const out = { stage: 'start', log };
  try {
    importScripts('/vendor/opencv/4.13.0/opencv.js');
    out.stage = 'imported';
    // 4.13.0: self.cv is a THENABLE Module object (not a Promise). Never `await cv` or resolve a Promise
    // with it: Module.then(f) calls f(Module), and resolving with Module calls .then again -> endless loop.
    // Resolve with undefined instead.
    if (!self.cv.Mat) await new Promise((r) => self.cv.then(() => r()));
    const cv = self.cv;
    out.stage = 'ready';
    const n = 200, data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const c = i < 100 ? [250, 10, 10] : [10, 10, 250]; for (let j = 0; j < 3; j++) data[i * 3 + j] = c[j] + (i % 5); }
    const samples = cv.matFromArray(n, 3, cv.CV_32F, Array.from(data));
    const labels = new cv.Mat(), centers = new cv.Mat();
    const crit = new cv.TermCriteria(cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER, 20, 1.0);
    cv.kmeans(samples, 2, labels, crit, 2, cv.KMEANS_PP_CENTERS, centers);
    out.centers = Array.from(centers.data32F).map((v) => Math.round(v));
    samples.delete(); labels.delete(); centers.delete();
    out.stage = 'kmeans-done';
  } catch (e) { out.error = `${e && e.name}: ${e && e.message}`; }
  postMessage(out);
};
