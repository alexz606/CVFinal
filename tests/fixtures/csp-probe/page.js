async function run(url) {
  return new Promise((resolve) => {
    const w = new Worker(url);
    const t = setTimeout(() => resolve({ error: 'timeout 60s' }), 60000);
    w.onmessage = (e) => { clearTimeout(t); resolve(e.data); w.terminate(); };
    w.onerror = (e) => { clearTimeout(t); resolve({ error: 'worker onerror: ' + e.message }); };
    w.postMessage(1);
  });
}
(async () => {
  const res = {};
  for (const u of ['/worker-wasm.js', '/worker-eval.js', '/worker-eval-data.js']) res[u] = await run(u);
  window.__result = { ok: true, log: [JSON.stringify(res, null, 1)], res };
})();
