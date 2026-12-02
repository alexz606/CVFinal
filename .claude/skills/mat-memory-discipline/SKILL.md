---
name: mat-memory-discipline
description: "Rules to prevent WebAssembly heap leaks in OpenCV.js: delete every cv.Mat/MatVector in finally, track allocations, re-read typed views after allocation, downscale before processing, and verify heap returns to baseline. Use when writing or reviewing any cv.* code."
---

# Mat memory discipline

Owner: `wasm-expert` · Used by: `opencv-js-expert`, `qa-test-engineer`

> "You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap."
> — Using OpenCV.js 4.13.0

Why: a `cv.Mat` is a JS handle to C++ memory in Wasm linear memory. JS GC never frees it.
Build facts (4.13.0): heap starts **128 MB**, grows, max **1 GB**; growing detaches old views.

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

## Verify
- Dev-only: after each job post the worker heap size (e.g. `cv.HEAP8?.length`, if exposed —
  UNVERIFIED on this build; fall back to `performance.memory` in Chrome) and check it is flat
  over 50 runs.
- QA leak test: run extraction 50× in a row; memory must not climb steadily (Chrome Task Manager
  / DevTools Memory).
