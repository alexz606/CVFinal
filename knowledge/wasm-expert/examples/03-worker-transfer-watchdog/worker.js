// Classic worker for example 03. In the app this file would also do:
//   importScripts('vendor/opencv/4.13.0/opencv.js'); wait with self.cv.then(m => { delete m.then; ... }) (D-002: `cv` is a
//   thenable, `await cv` never settles); then postMessage({type:'ready'})
self.onmessage = ({ data }) => {
  const { type, id } = data;
  try {
    if (type === 'meanRed') {
      const t0 = performance.now();
      const px = new Uint8ClampedArray(data.buffer);       // the transferred buffer, now owned here
      let sum = 0; for (let i = 0; i < px.length; i += 4) sum += px[i];
      postMessage({ type: 'result', id, value: sum / (data.width * data.height), ms: performance.now() - t0 });
    } else if (type === 'explode') {
      throw new Error('boom: simulated OpenCV failure');
    } else if (type === 'spinForever') {
      for (;;) {}                                          // a stuck job: only terminate() can stop it
    }
  } catch (e) {
    postMessage({ type: 'error', id, error: String(e?.message ?? e) });   // report, never hang
  }
};
