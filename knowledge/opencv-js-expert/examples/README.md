# OpenCV.js worked examples

All three run against the **official** `opencv.js` 4.13.0 (`public/vendor/opencv/4.13.0/opencv.js`, 10,964,323 bytes)
and use only synthetic images. Each file is **dual-mode**: it defines `main(cv)` and runs either in a classic Chromium
Web Worker (through `run.html` + `run-worker.js`, the way the app's worker loads OpenCV) or under Node.

| # | Example | Shows |
|---|---|---|
| 01 | `01-load-and-mat-lifecycle/load-and-mat.js` | wait for the runtime; `matFromArray`; pixel access via `data` / `ucharPtr` / `ucharAt`; `cvtColor`; `MatVector.get` → delete; deleting everything in `finally`; using a deleted Mat throws |
| 02 | `02-kmeans-palette/kmeans-palette.js` | palette pipeline: RGBA→RGB→Lab, N×3 CV_32F samples, `cv.setRNGSeed`, `cv.kmeans` (KMEANS_PP_CENTERS), shares, Lab centers→RGB, sorted; asserts the 3 known colors and shares 50/33/17 % |
| 03 | `03-crop-to-subject/crop-to-subject.js` | `fillPoly` synthetic tilted card → `GaussianBlur` → `Canny` → `findContours(RETR_EXTERNAL)` → largest by `contourArea` → `approxPolyDP(0.02·arcLength)` = 4 corners → order → `getPerspectiveTransform` → `warpPerspective`; plus `adaptiveThreshold` vs global `threshold` under uneven light |

## Run (Chromium, verified)
`run-in-chromium.mjs` serves only the folder it is given, so serve the **repo root** and pass the page path
(the worker loads `/public/vendor/opencv/4.13.0/opencv.js` and the example by relative path):
```bash
node knowledge/_tools/run-in-chromium.mjs . "knowledge/opencv-js-expert/examples/run.html?ex=01-load-and-mat-lifecycle/load-and-mat.js"
node knowledge/_tools/run-in-chromium.mjs . "knowledge/opencv-js-expert/examples/run.html?ex=02-kmeans-palette/kmeans-palette.js"
node knowledge/_tools/run-in-chromium.mjs . "knowledge/opencv-js-expert/examples/run.html?ex=03-crop-to-subject/crop-to-subject.js"
```
Each prints the example's log, then `PASS …` (exit 0) or `FAIL …` (exit 1).
Node mode: `OPENCV_JS=/path/to/opencv.js node <example>.js` (NOT RUN: running opencv.js under `node` was blocked by the
session permission policy; `node --check` passes for all files).

## Results — 2026-12-02, Playwright Chromium, classic worker

| # | Result | Recorded output |
|---|---|---|
| 01 | **PASS** | ready 193 ms; gray of R,G,B,white = `[76,150,29,255]`; using a deleted Mat throws: `true`; ran in 2 ms |
| 02 | **PASS** | `#e73946` 0.500, `#1b3557` 0.333, `#f1faed` 0.167 (truth `#e63946`, `#1d3557`, `#f1faee`, every channel within ±4); compactness 0.0; 125 ms |
| 03 | **PASS** | 1 contour, area 16042, 4 vertices; corners `[[40,30],[170,50],[160,170],[30,150]]` = truth exactly; flattened pixels `[220,220,220]`; black pixels global 10300 vs adaptive 300 (exactly the stroke); 31 ms |

None of the "likely spots" from the first draft broke: `new cv.Mat(r, c, CV_8UC1, new cv.Scalar(v))`,
`cv.fillPoly(img, MatVector, Scalar)`, `approx.data32S`, the 4-px corner tolerance and the 1,200-px bound all hold.

## Correction found while running: `cv` is NOT a Promise in the release opencv.js
The 4.13.0 tutorial says `cv` is promise-typed, but the release file's wrapper returns `cv(Module)` from an
old-style Emscripten MODULARIZE factory: a **thenable Module** (`Module.then(func)` calls `func(Module)` on
`onRuntimeInitialized`). Measured in a Chromium worker (harness in `tests/fixtures/opencv-harness/`, first version):

| Pattern | Result |
|---|---|
| `cv = (cv instanceof Promise) ? await cv : cv` (the documented one) | `instanceof Promise` is `false` → uses `cv` before init → `cv.Mat is not a constructor`; `kmeans`, `resize`, `setRNGSeed` undefined |
| `cv = await cv` | **never settles** (the resolved value is itself thenable → endless re-resolution; the worker spins) |
| `new Promise(r => cv.then(m => { delete m.then; r(m); }))` | ready in ≈200–310 ms, all functions present |

All three examples (and `public/js/vision/palette.js`'s harness) use that last pattern (`cvReady()`).
`cv.HEAP8` is exposed (134,217,728 bytes = 128 MB at start); `cv._malloc` is exported.
