---
name: mat-memory-discipline
description: "Rules to prevent WebAssembly heap leaks in OpenCV.js: delete every cv.Mat/MatVector in finally, track allocations, re-read typed views after allocation, downscale before processing, and verify heap returns to baseline. Use when writing or reviewing any cv.* code."
---

# Mat memory discipline

Owner: `wasm-expert` · Used by: `opencv-js-expert`, `qa-test-engineer`

> "You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap."
> — Using OpenCV.js 4.13.0

Why: a `cv.Mat` is a JS handle to C++ memory in Wasm linear memory. JS GC never frees it.
Build facts (4.13.0): heap starts **128 MB**, grows, max **1 GB**; growing detaches old views; **Wasm memory never shrinks**.

## Rules
1. Every `new cv.Mat`, `cv.matFromImageData`, `cv.matFromArray`, `cv.imread`, `mat.clone()`,
   `new cv.MatVector()`, and **every `vec.get(i)` result** is deleted.
2. Use a tracker and free in `finally`:
   ```js
   const mats = []; const track = m => (mats.push(m), m);
   try { /* ... */ } finally { for (const m of mats) m.delete(); }
   ```
3. Don't return Mats across the worker boundary — return plain arrays/objects.
4. Take typed views (`mat.data32F`) **after** all allocations in that block; never cache them.
5. Never process full-resolution photos: 12 MP RGBA ≈ 48 MB; as float samples ≈ 144 MB.
   Downscale to ~256 px first.
6. Code review: count allocations vs. deletes in each function; reject PRs that don't match.
7. **One allocation that needs the heap to grow past 1 GiB crashes the whole tab, with no catchable error**
   (Arlo, measured: one 16500×16500 RGBA Mat on a fresh heap; this runtime's heap-resize hook reports success after
   capping growth at 1 GiB). So clamp sizes *before* OpenCV sees them (D-008 A1, numbers per D-009 C1c; the worker code
   is authoritative): `maxSide` ≤ 512 (default 256), `resultMaxSide` ≤ 2048, `k` ≤ 16, decode at ≤ 2× the requested size with
   a hard 4096 px long side, and **≤ 65,536 k-means samples** (fixed stride; Remy's P1 fix). Do not rely on try/catch.
   Evidence: `public/worker.js` header comment, `docs/design/review-arlo-palette.md`.
8. Failures below the cap are catchable but odd: a C++ allocation failure throws a **bare number** (exception pointer;
   this build has no `cv.exceptionFromPtr`), a JS-side one a `RangeError`. Map both to E3. Since memory never shrinks,
   **respawn the worker after E3**, and recycle it after any job that leaves the heap above **512 MiB**.

## Verify
- After each job the worker posts `timings.heapBytes` = `cv.HEAP8.length` (exposed in this build: 134,217,728 bytes =
  128 MB at start). Check it stays flat over 50 runs; the client recycles the worker above 512 MiB.
- QA leak test: run extraction 50× in a row; memory must not climb steadily (Chrome Task Manager
  / DevTools Memory).
