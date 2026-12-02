/* Harness-only stand-in for js/vision/palette.js (served at /stub/js/vision/palette.js).
 * Uses the real cv runtime so faults come from real OpenCV/Wasm behaviour. options.test selects a fault:
 *   'spin'   never returns (watchdog -> E2)
 *   'oom'    C++ allocation beyond the 1 GiB Wasm heap (-> E3)
 *   'oom-js' JS-side allocation failure (OffscreenCanvas getImageData RangeError -> E3)
 *   'throw'  ordinary pipeline error (-> E_PIPELINE)
 * Without options.test: mean colour via cv.mean, 1-colour palette, every Mat deleted. */
self.extractPalette = function (cv, imageData, options) {
  const t = options && options.test;
  if (t === 'spin') { for (;;) { /* stuck */ } }
  if (t === 'throw') throw new Error('stub: simulated pipeline failure');
  if (t === 'oom') {
    // Heap filled to its 1 GiB cap first (16000^2 RGBA = 1.024e9 B fits), then one more allocation fails with a
    // catchable C++ exception. NOTE: a single allocation that needs growth PAST the cap crashes the tab instead.
    const a = new cv.Mat(16000, 16000, cv.CV_8UC4); a.delete();
    const b = new cv.Mat(17000, 17000, cv.CV_8UC4); b.delete();
  }
  if (t === 'oom-js') { new OffscreenCanvas(40000, 40000).getContext('2d').getImageData(0, 0, 40000, 40000); }
  const src = cv.matFromImageData(imageData);
  try {
    const s = cv.mean(src);
    const rgb = [0, 1, 2].map((i) => Math.round(s[i]));
    const data = new Uint8ClampedArray(imageData.width * imageData.height * 4);
    for (let i = 0; i < data.length; i += 4) { data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255; }
    return {
      palette: [{ hex: '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join(''), rgb, lab: [0, 0, 0], share: 1 }],
      quantized: { width: imageData.width, height: imageData.height, data },
      timings: {},
    };
  } finally { src.delete(); }
};
