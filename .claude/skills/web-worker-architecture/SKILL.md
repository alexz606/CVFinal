---
name: web-worker-architecture
description: "The app's single long-lived classic Web Worker: message protocol with job ids, transferring ImageBitmap/ArrayBuffer, OffscreenCanvas in the worker, error reporting, watchdog terminate and respawn. Use when building or changing worker.js or its client."
---

# Web Worker architecture

Owner: `wasm-expert` · Used by: `frontend-engineer`, `opencv-js-expert`, `qa-test-engineer`
Reference code: `docs/02-webassembly-memory-workers.md` §3.

## Message protocol (versioned — change only via the orchestrator)
Main → worker:
- `{ type: 'extract', id, bitmap: ImageBitmap, k, options }` with `[bitmap]` as transfer list
- `{ type: 'detectSubject', id, bitmap }` (optional crop step)
Worker → main:
- `{ type: 'ready' }` · `{ type: 'fatal', error }`
- `{ type: 'progress', id, stage }` (`'decode' | 'cluster' | 'done'`)
- `{ type: 'result', id, palette: [{hex, rgb, share}], ms }`
- `{ type: 'error', id, error }`

## Rules
- One worker for the app's lifetime; it owns the OpenCV runtime.
- Every job has a unique `id` (`crypto.randomUUID()`); the client matches responses by id.
- Transfer, don't copy: `ImageBitmap`, `ArrayBuffer`, `OffscreenCanvas` are transferable
  (zero-copy; sender's object becomes unusable). Call `bitmap.close()` after drawing.
- Worker never touches the DOM or IndexedDB writes for the library (main thread owns saving).
- Wrap each job in try/catch → post `error`; also set `worker.onerror` on the main side
  (`message`, `filename`, `lineno`).
- **Watchdog:** per-job timeout (e.g. 20 s). On timeout: `worker.terminate()`, create a new
  worker, mark the job failed, show "Took too long — try again" (engine reload takes seconds).
- Queue jobs; process one at a time (OpenCV build is single-threaded).
