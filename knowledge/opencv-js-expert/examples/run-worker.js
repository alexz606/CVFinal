/* Runs one dual-mode example (?ex=<relative path>) in a classic worker against the real opencv.js 4.13.0. */
const log = [];
const fmt = (a) => a.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ');
console.log = (...a) => log.push(fmt(a));
console.table = (rows) => rows.forEach((r) => log.push(JSON.stringify(r)));
const fail = (m) => { throw new Error('Assertion failed: ' + m); };
self.miniAssert = {   // the subset of node:assert/strict the examples use
  ok: (v, m) => { if (!v) fail(m || String(v)); },
  equal: (a, b, m) => { if (a !== b) fail(m || `${a} !== ${b}`); },
  deepEqual: (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) fail(m || `${JSON.stringify(a)} !== ${JSON.stringify(b)}`); },
};
const ex = new URL(location.href).searchParams.get('ex');
if (!/^0[1-9]-[a-z0-9-]+\/[a-z0-9-]+\.js$/.test(ex || '')) throw new Error('bad ?ex= ' + ex);
importScripts('/public/vendor/opencv/4.13.0/opencv.js', ex);
(async () => {
  const t0 = performance.now();
  const c = self.cv;
  const cv = (c && typeof c.Mat === 'function') ? c : await new Promise((r) => c.then((m) => { delete m.then; r(m); }));
  log.push(`opencv ready in ${(performance.now() - t0).toFixed(0)} ms`);
  const t1 = performance.now();
  await self.runExample(cv);
  log.push(`example ran in ${(performance.now() - t1).toFixed(0)} ms`);
  postMessage({ ok: log.some((l) => l.startsWith('OK ')), log });
})().catch((e) => postMessage({ ok: false, log: [...log, 'FAILED: ' + (e && e.stack || e)] }));
