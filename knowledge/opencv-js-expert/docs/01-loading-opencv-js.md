# Loading OpenCV.js and knowing when it is ready

**Sources**
- Using OpenCV.js (4.13.0): https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
  (source: `opencv/opencv@4.13.0/doc/js_tutorials/js_setup/js_usage/js_usage.markdown`)
- Build OpenCV.js (4.13.0): https://docs.opencv.org/4.13.0/d4/da1/tutorial_js_setup.html
  (source: `doc/js_tutorials/js_setup/js_setup/js_setup.markdown`)
- Build script and link flags: `platforms/js/build_js.py`, `modules/js/CMakeLists.txt` @4.13.0
- Release asset: https://github.com/opencv/opencv/releases/tag/4.13.0 → `opencv-4.13.0-docs.zip`

## Where to get the file
> "You can get a copy of `opencv.js` from `opencv-{VERSION_NUMBER}-docs.zip` in each release, or simply
> download the prebuilt script from the online documentations at
> `https://docs.opencv.org/{VERSION_NUMBER}/opencv.js`."

Measured for 4.13.0 (from the release zip, path `js/bin/opencv.js`): **10,964,323 bytes**, a single file.
The Wasm binary is embedded as base64 (`-s SINGLE_FILE=1`, the build default unless `--disable_single_file`).
The build is single-threaded (`-s USE_PTHREADS=0` unless `--threads`). Link flags in `modules/js/CMakeLists.txt`:
`TOTAL_MEMORY=128MB`, `WASM_MEM_MAX=1GB`, `ALLOW_MEMORY_GROWTH=1`, `MODULARIZE=1`, `EXPORT_NAME='cv'`.

## Loading
Synchronous: `<script src="opencv.js" type="text/javascript"></script>`.
Asynchronous:
```html
<script async src="opencv.js" onload="onOpenCvReady();" type="text/javascript"></script>
```

## Readiness: the tutorial says Promise, the release file is a thenable (D-002)
Tutorial text (kept for reference, **do not copy the code**):
> "Once `opencv.js` is ready, you can access OpenCV objects and functions through `cv` object.
> The promise-typed `cv` object should be unwrap with `await` operator."
```js
cv = (cv instanceof Promise) ? await cv : cv;
let mat = cv.imread(imgElement);
```
The tutorial also shows the Emscripten hook:
```js
var Module = {
  // https://emscripten.org/docs/api_reference/module.html#Module.onRuntimeInitialized
  onRuntimeInitialized() { document.getElementById('status').innerHTML = 'OpenCV.js is ready.'; }
};
```
`onload` only means the script ran; the Wasm runtime may still be initializing.

**Correction, measured with the real 4.13.0 release file (Remy `tests/fixtures/opencv-harness`; Arlo
`tests/fixtures/worker-harness`; Vera `tests/fixtures/csp-probe`; decision D-002):** `cv` is an Emscripten **thenable
Module, not a Promise** (`Module.then(f)` calls `f(Module)` on init). So:

| Pattern | Result |
|---|---|
| `cv = (cv instanceof Promise) ? await cv : cv` | `instanceof Promise` is false, `cv` used before init: `cv.Mat is not a constructor` |
| `cv = await cv` | never settles (resolved value is thenable, `then` is called again forever); the worker spins |
| `new Promise(r => cv.then(m => { delete m.then; r(m); }))` | ready in about 200-310 ms |

The only allowed pattern: if `self.cv.Mat` exists use it, else
`new Promise(r => self.cv.then(m => { delete m.then; r(m); }))`. Never `await cv`.

## In a Web Worker (this app)
The file's UMD wrapper has a worker branch (`else if (typeof importScripts === 'function') { root.cv = factory(); }`),
so a **classic** worker can do:
```js
importScripts('vendor/opencv/4.13.0/opencv.js');
self.cv = (typeof self.cv.Mat === 'function') ? self.cv      // already initialized
  : await new Promise(r => self.cv.then(m => { delete m.then; r(m); }));   // D-002; NOT `await cv`
```

## Build options worth knowing (js_setup)
- `--build_wasm` is the default target; `--disable_single_file` writes a separate `.wasm` next to the JS
  (it must then be served as `application/wasm` — see wasm-expert notes).
- `--threads` (needs SharedArrayBuffer/cross-origin isolation), `--simd` (Wasm SIMD).
- The exported function list is `platforms/js/opencv_js.config.py`; trimming it shrinks the file.
- `--build_loader` builds `loader.js`, which picks a wasm/threads/simd build by feature detection.

## Applies to this app
Self-host at `public/vendor/opencv/4.13.0/opencv.js`. Load it only in the worker. Post `ready` or `fatal`
to the main thread, and have the main thread give up after 30 s with a Retry button.
