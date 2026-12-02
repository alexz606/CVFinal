/* Harness-only wrapper around worker.js (served at /<mount>/leak-worker.js). Adds heap probes to each result:
 *   timings.brk        sbrk top of the Wasm heap (DYNAMICTOP_PTR = 1759536 in THIS opencv.js build only)
 *   timings.instances  cv.getInheritedInstanceCount() (embind registered instances)
 * ?leak=1 makes every job leak one 512x512 RGBA Mat (1 MiB): the positive control for the leak check. */
const LEAK = new URL(location.href).searchParams.has('leak');
const DYNAMICTOP_PTR = 1759536;
const realPost = self.postMessage.bind(self);
self.postMessage = function (msg, transfer) {
  if (msg && msg.type === 'result' && self.cv && self.cv.HEAP32) {
    msg.timings.brk = self.cv.HEAP32[DYNAMICTOP_PTR >> 2];
    try { msg.timings.instances = self.cv.getInheritedInstanceCount(); } catch { /* not exposed */ }
  }
  return transfer ? realPost(msg, transfer) : realPost(msg);
};
importScripts('worker.js');
if (LEAK && typeof self.extractPalette === 'function') {
  const real = self.extractPalette;
  self.extractPalette = (cv, img, o) => { new cv.Mat(512, 512, cv.CV_8UC4); return real(cv, img, o); };
}
