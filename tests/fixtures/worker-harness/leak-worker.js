/* Harness-only wrapper around worker.js (served at /<mount>/leak-worker.js). Adds heap probes:
 *   result: timings.brk (sbrk top; DYNAMICTOP_PTR = 1759536 in THIS opencv.js build only),
 *           timings.instances (cv.getInheritedInstanceCount()), timings.info (build facts, first job)
 *   error:  message gets a " [brk=N]" suffix, so error paths can be leak-checked too
 * Query: ?leak=1   every job leaks one 512x512 RGBA Mat (1 MiB): positive control
 *        ?fault=kmeans   cv.kmeans throws a number (mid-pipeline, after samples/labels/centers exist)
 *        ?fault=lab2rgb  cv.cvtColor(COLOR_Lab2RGB) throws (after k-means, labRow/rgbRow exist) */
const Q = new URL(location.href).searchParams;
const LEAK = Q.has('leak');
const FAULT = Q.get('fault');
const DYNAMICTOP_PTR = 1759536;
const brk = () => self.cv.HEAP32[DYNAMICTOP_PTR >> 2];
const realPost = self.postMessage.bind(self);
self.postMessage = function (msg, transfer) {
  if (msg && self.cv && self.cv.HEAP32) {
    if (msg.type === 'result') {
      msg.timings.brk = brk();
      try { msg.timings.instances = self.cv.getInheritedInstanceCount(); } catch { /* not exposed */ }
      if (self.__info) { msg.timings.info = self.__info; self.__info = null; }
    } else if (msg.type === 'error') {
      msg.message += ` [brk=${brk()}]`;
    }
  }
  return transfer ? realPost(msg, transfer) : realPost(msg);
};
importScripts('worker.js');
if (typeof self.extractPalette === 'function') {
  const real = self.extractPalette;
  let first = true;
  self.extractPalette = (cv, img, o) => {
    if (first) {
      first = false;
      let tcDelete = 'n/a';
      try { tcDelete = typeof new cv.TermCriteria(1, 1, 1).delete; } catch (e) { tcDelete = 'threw ' + e; }
      self.__info = { setRNGSeed: typeof cv.setRNGSeed, termCriteriaDelete: tcDelete, sizeDelete: typeof new cv.Size(1, 1).delete };
      if (FAULT === 'kmeans') cv.kmeans = function () { throw 4242; };
      if (FAULT === 'lab2rgb') {
        const cvt = cv.cvtColor;
        const wrapped = function (s, d, code, ...rest) {
          if (code === cv.COLOR_Lab2RGB) throw new Error('fault: Lab2RGB');
          return cvt.call(this, s, d, code, ...rest);
        };
        // embind's overload dispatcher looks up cv.cvtColor.overloadTable at call time: carry it over
        wrapped.overloadTable = cvt.overloadTable;
        cv.cvtColor = wrapped;
      }
    }
    if (LEAK) new cv.Mat(512, 512, cv.CV_8UC4);
    return real(cv, img, o);
  };
}
