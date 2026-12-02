importScripts('/public/vendor/opencv/4.13.0/opencv.js');
const mode = new URL(location.href).searchParams.get('mode');
function cvReady(c) {
  if (c instanceof Promise) return c;
  if (c && typeof c.Mat === 'function') return Promise.resolve(c);
  return new Promise(resolve => c.then(m => { delete m.then; resolve(m); }));
}
(async () => {
  const t0 = performance.now();
  const info = 'typeof cv=' + typeof cv + ' instanceofPromise=' + (cv instanceof Promise) + ' hasThen=' + (typeof cv.then);
  let c;
  if (mode === 'doc') c = (cv instanceof Promise) ? await cv : cv;
  else if (mode === 'await') c = await cv;
  else c = await cvReady(cv);
  let extra = '';
  try { const m = new c.Mat(2, 2, c.CV_32FC3); extra = ' Mat ok type=' + m.type(); m.delete(); } catch (e) { extra = ' Mat FAILED: ' + e.message; }
  const want = ['HEAP8','_malloc','setRNGSeed','kmeans','matFromImageData','resize','fillPoly','countNonZero'];
  extra += ' | ' + want.map(k => k + ':' + typeof c[k]).join(' ') + ' HEAP8.length=' + (c.HEAP8 && c.HEAP8.length);
  postMessage(info + ' ready ms=' + (performance.now() - t0).toFixed(0) + extra);
})().catch(e => postMessage('threw ' + e));
