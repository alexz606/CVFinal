importScripts('/public/vendor/opencv/4.13.0/opencv.js', '/public/js/vision/palette.js');
function cvReady(c) {
  if (c instanceof Promise) return c;
  if (c && typeof c.Mat === 'function') return Promise.resolve(c);
  return new Promise((resolve) => c.then((m) => { delete m.then; resolve(m); }));
}
async function load(url) {
  const bmp = await createImageBitmap(await (await fetch(url)).blob());
  const oc = new OffscreenCanvas(bmp.width, bmp.height), ctx = oc.getContext('2d');
  ctx.drawImage(bmp, 0, 0); bmp.close();
  return ctx.getImageData(0, 0, oc.width, oc.height);
}
const files = ['public/samples/fruits.jpg', 'public/samples/baboon.jpg', 'tests/fixtures/images/three-bands-rgb.png',
  'tests/fixtures/images/navy-orange-70-30.png', 'tests/fixtures/images/four-quadrants.png',
  'tests/fixtures/images/near-duplicates.png', 'tests/fixtures/images/solid-gray.png'];
(async () => {
  const cv = await cvReady(self.cv), log = [];
  for (const f of files) for (const k of [6, 10]) {
    const r = extractPalette(cv, await load('/' + f), { k });
    log.push(`RAW ${f.split('/').pop()} k=${k} ` + JSON.stringify(r.palette));
  }
  postMessage({ ok: true, log });
})().catch((e) => postMessage({ ok: false, log: ['threw: ' + (e && e.stack || e)] }));
