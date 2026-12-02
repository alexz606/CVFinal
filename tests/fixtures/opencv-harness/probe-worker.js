importScripts('/public/vendor/opencv/4.13.0/opencv.js');
(async () => {
  const t0 = performance.now();
  self.cv = (cv instanceof Promise) ? await cv : cv;
  const keys = Object.keys(cv);
  const want = ['HEAP8','HEAPU8','_malloc','_free','setRNGSeed','kmeans','matFromImageData','resize','INTER_AREA','KMEANS_PP_CENTERS','COLOR_RGB2Lab','COLOR_Lab2RGB','COLOR_RGBA2RGB','fillPoly','countNonZero','getPerspectiveTransform','wasmMemory','mallinfo','flushPendingDeletes','getLiveInheritedInstances'];
  const log = ['ready ms ' + (performance.now()-t0).toFixed(0), 'keys ' + keys.length];
  for (const k of want) log.push(k + ': ' + typeof cv[k] + (cv[k] && cv[k].length !== undefined && typeof cv[k] !== 'function' ? ' len=' + cv[k].length : ''));
  const m = new cv.Mat(2,2,cv.CV_32FC3); log.push('32FC3 type '+m.type()+' ch '+m.channels()+' data32F len '+m.data32F.length+' bufLen '+m.data32F.buffer.byteLength); m.delete();
  postMessage({ ok: true, log });
})().catch(e => postMessage({ ok:false, log:[String(e && e.stack || e)] }));
