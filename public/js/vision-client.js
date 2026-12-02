/* Main-thread client for the vision worker (contract C1, docs/decisions.md D-001). Owner: wasm-expert.
 *
 *   const vision = createVisionClient({ workerUrl: 'worker.js', readyTimeoutMs: 30000, jobTimeoutMs: 20000 });
 *   const off = vision.onStatus(({ state }) => ...);        // 'loading' | 'ready' | 'failed'; called at once too
 *   await vision.ready;                                      // optional: extract() queues until ready
 *   const job = vision.extract(bitmap, { k: 6, onProgress: (stage) => ... }); // stage 'prepare'|'cluster'|'finish'
 *   vision.cancel(job.id);                                   // optional (D-005): rejects with code 'CANCELLED'
 *   const { palette, quantized, timings } = await job;
 *
 * - One classic worker at a time; jobs are queued and sent one by one (the OpenCV build is single-threaded),
 *   so the per-job watchdog measures processing time only, never queue time.
 * - The ImageBitmap is TRANSFERRED when the job is sent: it becomes unusable (width 0) for the caller.
 *   Keep the original Blob/File to retry; never rely on the bitmap after extract().
 * - Rejections are VisionError with code:
 *     E1          engine failed to load, aborted at load, or not ready within readyTimeoutMs (state 'failed';
 *                 call restart() for "Try again")
 *     E2          job exceeded jobTimeoutMs: worker terminated and respawned automatically
 *     E3          out of memory: worker respawned automatically (Wasm memory never shrinks); caller may retry
 *                 once with a smaller bitmap
 *     E_PIPELINE  the pipeline threw (bad input, OpenCV error)
 *     E_BUSY      more than maxQueue (default 8) jobs are already waiting; nothing was queued (the bitmap is
 *                 left to the caller). Send photos one at a time (F2, docs/security.md §5).
 *     CANCELLED   cancel(id) was called. The worker is NOT terminated: a running job finishes in the worker
 *                 and its late result is dropped; the next job is sent after it, so the E2 watchdog still
 *                 covers a cancelled job that hangs (D-005).
 * - E3 is only reported (app.js retries once with smaller sizes, D-005); the worker is respawned because the
 *   Wasm heap cannot shrink, and the retry simply queues until the new engine is ready (~0.45 s measured).
 * - quantized = { width, height, buffer: ArrayBuffer (RGBA), data: Uint8ClampedArray view of buffer }.
 */

export class VisionError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'VisionError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

const HEAP_RECYCLE_BYTES = 512 * 1024 * 1024;   // normal jobs stay at the 128 MiB start size (measured)

// Job ids only match replies; they are not secrets. crypto.randomUUID needs a secure context (F6).
let idCounter = 0;
const newId = () => (globalThis.crypto && typeof crypto.randomUUID === 'function')
  ? crypto.randomUUID() : `job-${Date.now().toString(36)}-${(++idCounter).toString(36)}`;

export function createVisionClient({
  workerUrl = 'worker.js',
  readyTimeoutMs = 30000,
  jobTimeoutMs = 20000,
  heapRecycleBytes = HEAP_RECYCLE_BYTES,
  maxQueue = 8,
} = {}) {
  let worker = null;
  let state = 'loading';
  let lastError = null;
  let version = null;
  let readyMs = null;
  let spawnedAt = 0;
  let respawns = 0;
  let disposed = false;
  let readyTimer = 0;
  let readyDeferred = null;
  const listeners = new Set();
  const queue = [];          // jobs waiting to be sent
  let running = null;        // the job the worker is processing

  function deferred() {
    const d = {};
    d.promise = new Promise((res, rej) => { d.resolve = res; d.reject = rej; });
    d.promise.catch(() => {});          // callers that never read `ready` must not see unhandled rejections
    return d;
  }

  function status() {
    return { state, version, readyMs, respawns, error: lastError };
  }
  function setState(next, error = null) {
    state = next;
    lastError = error;
    const s = status();
    for (const cb of listeners) { try { cb(s); } catch (e) { console.error('vision onStatus listener', e); } }
  }

  function spawn() {
    clearTimeout(readyTimer);
    if (!readyDeferred || readyDeferred.settled) readyDeferred = Object.assign(deferred(), { settled: false });
    version = null;
    readyMs = null;
    setState('loading');
    spawnedAt = performance.now();
    let w;
    try {
      w = new Worker(workerUrl);                      // classic worker, same origin
    } catch (e) {
      failEngine(`Could not create the worker: ${e && e.message}`);
      return;
    }
    worker = w;
    w.onmessage = (ev) => { if (worker === w) onMessage(ev.data); };
    w.onerror = (ev) => {
      if (worker !== w) return;
      ev.preventDefault?.();
      const where = ev.filename ? ` (${ev.filename}:${ev.lineno})` : '';
      onWorkerError(`${ev.message || 'Worker script failed to load'}${where}`);
    };
    w.onmessageerror = () => {
      if (worker === w && running) finishJob(running, new VisionError('E_PIPELINE', 'Worker reply could not be deserialized'));
    };
    readyTimer = setTimeout(() => {
      if (worker === w && state === 'loading') failEngine(`Engine not ready after ${readyTimeoutMs} ms`);
    }, readyTimeoutMs);
  }

  function kill() {
    clearTimeout(readyTimer);
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
      worker = null;
    }
  }

  function respawn() {
    kill();
    respawns++;
    if (!disposed) spawn();
  }

  function failEngine(message) {
    kill();
    const err = new VisionError('E1', message);
    readyDeferred.settled = true;
    readyDeferred.reject(err);
    if (running) finishJob(running, err, false);
    for (const job of queue.splice(0)) settle(job, err);
    setState('failed', { code: 'E1', message });
  }

  function onWorkerError(message) {
    if (state === 'loading') { failEngine(message); return; }
    // Uncaught error after ready: worker state is unknown, fail the job and start clean.
    if (running) finishJob(running, new VisionError('E_PIPELINE', message), false);
    respawn();
  }

  function onMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.type) {
      case 'ready':
        clearTimeout(readyTimer);
        version = msg.version || null;
        readyMs = performance.now() - spawnedAt;
        setState('ready');
        readyDeferred.settled = true;
        readyDeferred.resolve(status());
        pump();
        break;
      case 'fatal':
        if (state === 'loading') failEngine(msg.message || 'Engine failed to start');
        else {                                        // runtime died after it was ready (Emscripten abort)
          if (running) finishJob(running, new VisionError('E_PIPELINE', msg.message || 'Engine aborted'), false);
          respawn();
        }
        break;
      case 'progress':
        if (running && msg.id === running.id && running.onProgress) {
          try { running.onProgress(msg.stage); } catch (e) { console.error('vision onProgress', e); }
        }
        break;
      case 'result': {
        if (!running || msg.id !== running.id) return;
        const job = running;
        let quantized;
        try {
          const q = msg.quantized;
          if (!(q.buffer instanceof ArrayBuffer) || q.buffer.byteLength !== q.width * q.height * 4) throw new Error('bad quantized image');
          quantized = { width: q.width, height: q.height, buffer: q.buffer, data: new Uint8ClampedArray(q.buffer) };
        } catch (e) {                                   // F4: malformed reply must not wait for the watchdog
          finishJob(job, new VisionError('E_PIPELINE', `Malformed result from worker: ${e && e.message}`));
          break;
        }
        finishJob(job, null, true, { palette: msg.palette, quantized, timings: msg.timings });
        if (heapRecycleBytes && msg.timings && msg.timings.heapBytes > heapRecycleBytes) respawn();   // safety net
        break;
      }
      case 'error': {
        if (!running || msg.id !== running.id) return;
        const code = msg.code === 'E3' ? 'E3' : 'E_PIPELINE';
        finishJob(running, new VisionError(code, msg.message || 'Extraction failed'));
        if (code === 'E3') respawn();                 // heap is at/near its maximum and cannot shrink
        break;
      }
      default:
        break;                                        // unknown types ignored (forward compatible)
    }
  }

  function settle(job, err, value) {
    clearTimeout(job.timer);
    if (job.cancelled) return;                        // already rejected with CANCELLED; drop the late outcome
    if (err) job.reject(err); else job.resolve(value);
  }

  function finishJob(job, err, pumpNext = true, value) {
    if (running === job) running = null;
    settle(job, err, value);
    if (pumpNext) queueMicrotask(pump);
  }

  function pump() {
    if (disposed || state !== 'ready' || running || !queue.length || !worker) return;
    const job = queue.shift();
    running = job;
    const w = worker;
    try {
      w.postMessage({ type: 'extract', id: job.id, bitmap: job.bitmap, options: job.options }, [job.bitmap]);
    } catch (e) {                                     // e.g. DataCloneError: bitmap already closed/transferred
      finishJob(job, new VisionError('E_PIPELINE', `Could not send the image: ${e && e.message}`));
      return;
    }
    job.bitmap = null;
    job.sentAt = performance.now();
    job.timer = setTimeout(() => {
      if (running !== job) return;
      running = null;
      settle(job, new VisionError('E2', `Job exceeded ${jobTimeoutMs} ms; engine restarted`));   // no-op if cancelled
      respawn();                                      // terminate() is the only way to stop a stuck worker
    }, jobTimeoutMs);
  }

  function extract(bitmap, options = {}) {
    const id = newId();
    const promise = new Promise((resolve, reject) => {
      if (disposed) { reject(new VisionError('E1', 'Vision client was terminated')); return; }
      if (state === 'failed') { reject(new VisionError('E1', (lastError && lastError.message) || 'Engine failed')); return; }
      if (typeof ImageBitmap === 'undefined' || !(bitmap instanceof ImageBitmap) || !(bitmap.width > 0)) {
        reject(new VisionError('E_PIPELINE', 'extract() needs an open ImageBitmap'));
        return;
      }
      if (queue.length >= maxQueue) {
        reject(new VisionError('E_BUSY', `Too many photos waiting (${queue.length}); try again when one finishes`));
        return;
      }
      const { onProgress, ...wire } = options || {};
      queue.push({
        id, bitmap, options: wire, cancelled: false,
        onProgress: typeof onProgress === 'function' ? onProgress : null,
        resolve, reject, timer: 0, queuedAt: performance.now(),
      });
      pump();
    });
    promise.id = id;
    return promise;
  }

  /** Cancel a queued or running job by id (D-005). Returns true if a pending job was cancelled. */
  function cancel(id) {
    const qi = queue.findIndex((j) => j.id === id);
    if (qi >= 0) {
      const [job] = queue.splice(qi, 1);
      try { job.bitmap && job.bitmap.close(); } catch { /* ignore */ }   // never sent; free it now
      job.reject(new VisionError('CANCELLED', 'Job cancelled'));
      job.cancelled = true;
      return true;
    }
    if (running && running.id === id && !running.cancelled) {
      running.reject(new VisionError('CANCELLED', 'Job cancelled'));
      running.cancelled = true;                        // stays `running` until the worker answers or E2 fires
      running.onProgress = null;
      return true;
    }
    return false;
  }

  function onStatus(cb) {
    listeners.add(cb);
    try { cb(status()); } catch (e) { console.error('vision onStatus listener', e); }
    return () => listeners.delete(cb);
  }

  function restart() {
    if (disposed) return;
    if (running) { const job = running; running = null; settle(job, new VisionError('E1', 'Engine restarted')); }
    kill();
    respawns++;
    spawn();
  }

  function terminate() {
    if (disposed) return;
    disposed = true;
    kill();
    const err = new VisionError('E1', 'Vision client was terminated');
    if (running) { const job = running; running = null; settle(job, err); }
    for (const job of queue.splice(0)) settle(job, err);
    if (!readyDeferred.settled) { readyDeferred.settled = true; readyDeferred.reject(err); }
    setState('failed', { code: 'E1', message: err.message });
  }

  spawn();

  return {
    get ready() { return readyDeferred.promise; },
    get state() { return state; },
    extract,
    cancel,
    onStatus,
    restart,
    terminate,
  };
}
