---
name: web-worker-architecture
description: "The app's single long-lived classic Web Worker: message protocol with job ids, transferring ImageBitmap/ArrayBuffer, OffscreenCanvas in the worker, error reporting, watchdog terminate and respawn. Use when building or changing worker.js or its client."
---

# Web Worker architecture

Owner: `wasm-expert` · Used by: `frontend-engineer`, `opencv-js-expert`, `qa-test-engineer`
Reference code: `docs/02-webassembly-memory-workers.md` §3.

## Message protocol (versioned — change only via the orchestrator)
Binding contract: `docs/decisions.md` C1 + D-008 (A1, A2). Main → worker:
- `{ type: 'extract', id, bitmap: ImageBitmap, options: {k, maxSide, resultMaxSide} }` with `[bitmap]` as transfer list
Worker → main:
- `{ type: 'ready', version }` · `{ type: 'fatal', message }`
- `{ type: 'progress', id, stage }` (`'prepare' | 'cluster' | 'finish'`)
- `{ type: 'result', id, palette, quantized: {width, height, buffer}, timings: {wait, decode, extract, total, heapBytes} }`
- `{ type: 'error', id, code: 'E3' | 'E_PIPELINE', message }`
Client rejects with `VisionError` code `E1` (engine failed / not ready in 30 s), `E2` (20 s watchdog), `E3` (out of memory),
`E_PIPELINE`, `CANCELLED`. The worker clamps `maxSide` and `resultMaxSide` (≤ 2048) and caps decode at 4096 px (one allocation past 1 GiB of heap
kills the tab with no catchable error); the client **recycles the worker above 512 MiB heap** and **respawns it after E3**
(Wasm memory never shrinks). `maxSide` cap: D-008 A1 says 1024; after Arlo's palette review (`docs/design/review-arlo-palette.md`)
`public/worker.js` clamps `maxSide` ≤ 512 and `k` ≤ 16 (1024 with K=32 ran past the 20 s watchdog). The code is the source of truth.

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
