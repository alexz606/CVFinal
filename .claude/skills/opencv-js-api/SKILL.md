---
name: opencv-js-api
description: "OpenCV.js 4.13.0 API essentials for this app: cv.Mat types and constructors, matFromImageData, imread/imshow limits, cvtColor, GaussianBlur, resize, typed data views. Use when writing or reviewing any code that calls cv.*."
---

# OpenCV.js API (4.13.0)

Owner: `opencv-js-expert` · Used by: `wasm-expert`, `color-science-expert`, `qa-test-engineer`
Full reference: `docs/01-opencv-js-functions.md`.

## Mats
- Constructors: `new cv.Mat()`, `new cv.Mat(rows, cols, type)`, `new cv.Mat(rows, cols, type, new cv.Scalar(...))`,
  `cv.Mat.zeros/ones/eye(rows, cols, type)`, `cv.matFromArray(rows, cols, type, array)`,
  `cv.matFromImageData(imageData)` → `CV_8UC4` **RGBA** (not BGR).
- Properties: `rows`, `cols`, `type()`, `channels()`, `depth()`, `isContinuous()`.
- Typed views: `data` (8U), `data32S`, `data32F`, `data64F`; `ucharPtr(r, c)`.
  Views point into the Wasm heap — re-read them after any new allocation.
- "A large number of errors in OpenCV.js code are caused by invalid data type" → log `type()`.

## Calls used in this app
```js
cv.cvtColor(src, dst, code, dstCn = 0)                 // COLOR_RGBA2RGB, COLOR_RGB2Lab, COLOR_Lab2RGB
cv.GaussianBlur(src, dst, ksize, sigmaX, sigmaY = 0, borderType = cv.BORDER_DEFAULT)
cv.resize(src, dst, dsize, fx = 0, fy = 0, interpolation = cv.INTER_LINEAR) // INTER_AREA to shrink
cv.kmeans(data, K, bestLabels, criteria, attempts, flags, centers)  // see kmeans-palette-extraction
```
`cv.Size`, `cv.Point`, `cv.Scalar`, `cv.TermCriteria` are value objects (no delete).

## Worker limits (verified in `modules/js/src/helpers.js` @4.13.0)
- `cv.imread` uses `document`/`HTMLImageElement` → **don't use in the worker**; use
  `cv.matFromImageData(ctx.getImageData(...))` from an `OffscreenCanvas`.
- `cv.imshow` throws unless given an `HTMLCanvasElement` → **main thread only**.

## Readiness
`cv` in the 4.13.0 release file is an Emscripten **thenable Module, not a Promise** (D-002). `(cv instanceof Promise) ? await cv : cv`
uses `cv` before init and `await cv` never settles. Before any call: if `self.cv.Mat` exists use it, else
`new Promise(r => self.cv.then(m => { delete m.then; r(m); }))` (see `wasm-loading-and-readiness`).
