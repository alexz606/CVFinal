# 02 · WebAssembly speed, `cv.Mat` memory, and Web Workers

Scope: why OpenCV.js is fast, why every `cv.Mat` must be deleted, and how to keep the page
responsive by running all vision work in a dedicated Web Worker.

---

## 1. How WebAssembly makes OpenCV.js fast

- OpenCV is C++. **Emscripten** compiles it "into asm.js or WebAssembly that can execute directly
  inside the web browsers" and provides a JavaScript API over it. *(OpenCV.js intro)*
- WebAssembly is "a binary instruction format for a stack-based virtual machine… designed to be
  encoded in a size- and load-time-efficient binary format" and "aims to execute at native speed by
  taking advantage of common hardware capabilities". *(webassembly.org)*
- MDN: Wasm "provides a way to run code written in multiple languages on the web at near-native
  speed"; JS was hitting "performance problems… for more intensive use cases like… **computer
  vision, image/video editing**". Wasm "is not intended as a replacement" for JS — they call each
  other synchronously. *(MDN WebAssembly Concepts)*
- Why it is faster than equivalent hand-written JS: statically typed, ahead-of-time-compiled
  instructions; tight loops over pixel buffers in **linear memory** (no per-pixel JS objects, no GC);
  OpenCV's mature, optimized C++ algorithms (k-means, blur, color conversion) reused as-is.
- Key Wasm concepts (MDN): **Module** (compiled code, stateless, can be shared with workers via
  `postMessage`), **Memory** (growable linear byte array), **Table**, **Instance**.
- Sandboxed: "a memory-safe, sandboxed execution environment" that enforces same-origin and
  permissions policies. *(webassembly.org / MDN)*

### Faster builds (optional)
Browser support from webassembly.org feature table:

| Feature | Chrome | Firefox | Safari |
|---|---|---|---|
| Fixed-width SIMD | 91 | 89 | 16.4 |
| Threads | 74 | 79 | 14.1 (iOS 14.5) |
| Bulk memory | 75 | 79 | 15 |

OpenCV's `build_js.py` supports `--simd` and `--threads` (`USE_PTHREADS=1`, `PTHREAD_POOL_SIZE=4`).
The **official prebuilt 4.13.0 file is single-threaded** (`USE_PTHREADS=0`). A threaded build needs
`SharedArrayBuffer`, which requires a secure, **cross-origin isolated** page
(`Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`; check
`self.crossOriginIsolated`). *(MDN SharedArrayBuffer)* Recommendation: ship the default build;
a downscaled image makes k-means fast enough without threads.

## 2. Why every `cv.Mat` must be deleted

> "You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap."
> *(Using OpenCV.js, 4.13.0)*
>
> "Don't forget to delete cv.Mat, cv.MatVector and cnt (the Mat you get from MatVector) when you
> don't want to use them any more." *(Basic Operations)*

Why: a `cv.Mat` in JS is a small handle; its pixels live in the WebAssembly **linear memory**
(the Emscripten heap). The JS garbage collector cannot see or free that C++ allocation, so a
forgotten Mat is a permanent leak for the life of the worker.

**Measured (Arlo, D-008 A1):** a single allocation that needs the heap to grow *past* 1 GiB kills the whole tab with no catchable
error (one 16500×16500 RGBA Mat), so the worker clamps sizes before OpenCV sees them and the client recycles the worker above
512 MiB; Wasm memory never shrinks; an OOM below the cap throws a bare number from C++ (see doc 05 row 4).

How big the heap is (4.13.0 build flags): starts at **128 MB**, `ALLOW_MEMORY_GROWTH=1`, maximum
**1 GB**. MDN: `Memory.grow()` grows in 64 KiB pages and "**Detaches the previous `buffer`**" —
which is why typed views such as `mat.data` must be re-read after new allocations.

Size intuition for this app:

| Data | Bytes |
|---|---|
| 12 MP phone photo, RGBA `CV_8UC4` | 4000×3000×4 ≈ **48 MB** |
| same as k-means samples (N×3 `CV_32F`) | 12 M×3×4 ≈ **144 MB** |
| 256×256 downscaled samples | 65,536×3×4 ≈ **0.8 MB** |

→ **Always downscale before k-means** (palette quality barely changes; speed and memory improve by
100×+). Leaking a few full-resolution Mats per photo exhausts the 1 GB cap within a dozen uploads.

Rules for the team:
1. Every `new cv.Mat()`, `cv.imread`, `cv.matFromImageData`, `cv.matFromArray`, `mat.clone()`,
   `new cv.MatVector()`, `vec.get(i)` result → `delete()` in a `finally` block.
2. Prefer a small tracking helper (`track(m)` + loop in `finally`, as in doc 01).
3. Reuse long-lived Mats only if the size is fixed; otherwise allocate per job and free.
4. In dev builds, log heap size after each job; it should return to a flat baseline.

## 3. Running the heavy work in a Web Worker

MDN: workers "run scripts in background threads… without interfering with the user interface";
you "can't directly manipulate the DOM from inside a worker"; data is exchanged with
`postMessage()` / `onmessage`, and is "copied or 'transferred' (moved), not shared". IndexedDB,
`OffscreenCanvas` and `createImageBitmap` are all available in workers.

Why it matters here: loading/compiling a 10.9 MB library and running k-means on the main thread
freezes scrolling, buttons and the webcam preview. Put **both** the opencv.js load and the
processing in one long-lived worker.

### Architecture

```
main thread (UI)                                   worker.js (vision)
─────────────────                                  ────────────────────────────
<input type=file> / getUserMedia()                 importScripts('vendor/opencv/4.13.0/opencv.js')
  → Blob (file or canvas.toBlob from video frame)  cv.then(…) (D-002) → postMessage({type:'ready'})
  → createImageBitmap(blob, {resizeWidth: 256,
      resizeQuality: 'high'})
  → worker.postMessage({type:'extract', id,  ───►  draw bitmap on OffscreenCanvas → getImageData
      bitmap, k}, [bitmap])   // transfer           → cv.matFromImageData → extractPalette()
                                              ◄───  postMessage({type:'result', id, palette})
render swatches; save Blob + palette
to IndexedDB (doc 03)
```

### Worker skeleton

```js
// worker.js (classic worker; importScripts is not available in module workers)
importScripts('vendor/opencv/4.13.0/opencv.js');
// D-002: self.cv is a thenable Module, not a Promise. Never `await cv` (never settles) or `cv instanceof Promise`
// (false, so cv is used before init). Use cv if cv.Mat exists, else wait with cv.then and drop `then` first.
const ready = (typeof self.cv.Mat === 'function') ? Promise.resolve(self.cv)
  : new Promise((r) => self.cv.then((m) => { delete m.then; self.cv = m; r(m); }));
ready.then(() => postMessage({ type: 'ready' }),
           err => postMessage({ type: 'fatal', message: String(err) }));

self.onmessage = async ({ data }) => {
  if (data.type !== 'extract') return;
  try {
    const cv = await ready;
    const { bitmap, k, id } = data;
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0); bitmap.close();
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const palette = extractPalette(cv, imageData, k);       // doc 01 §5
    postMessage({ type: 'result', id, palette });
  } catch (err) {
    postMessage({ type: 'error', id: data.id, error: String(err?.message ?? err) });
  }
};
```

### Main-thread client with a watchdog

```js
function createVisionWorker() {
  const w = new Worker('worker.js');                    // must be same-origin
  w.onerror = e => console.error('worker error', e.message, e.filename, e.lineno);
  return w;
}
let worker = createVisionWorker();

function extract(blob, k = 6, timeoutMs = 20000) {
  return new Promise(async (resolve, reject) => {
    const id = crypto.randomUUID();
    const bitmap = await createImageBitmap(blob, { resizeWidth: 256, resizeQuality: 'high' });
    const timer = setTimeout(() => {                    // stuck worker → kill & respawn
      worker.terminate(); worker = createVisionWorker();
      reject(new Error('Processing timed out'));
    }, timeoutMs);
    const onMsg = ({ data }) => {
      if (data.id !== id) return;
      clearTimeout(timer); worker.removeEventListener('message', onMsg);
      data.type === 'result' ? resolve(data.palette) : reject(new Error(data.error));
    };
    worker.addEventListener('message', onMsg);
    worker.postMessage({ type: 'extract', id, bitmap, k }, [bitmap]);   // zero-copy transfer
  });
}
```

Notes:
- **Transferables** (MDN): `ArrayBuffer`, `ImageBitmap`, `OffscreenCanvas` and others are moved
  "in a fast and efficient zero-copy operation"; the sender's object becomes detached/unusable.
- `resizeWidth` alone keeps aspect ratio; for portrait photos compute width from the long side.
  `createImageBitmap` also accepts `imageOrientation` (EXIF handling).
- `worker.terminate()` "immediately terminate[s] a running worker"; the replacement must reload
  opencv.js (seconds), so show the loading state again.
- `onerror` receives an `ErrorEvent` with `message`, `filename`, `lineno`.

## Sources
- https://webassembly.org/ and feature table (`WebAssembly/website` `features.json`)
- MDN WebAssembly, Concepts, `WebAssembly.instantiateStreaming()`, `WebAssembly.Memory`
- MDN Using Web Workers, Transferable objects, OffscreenCanvas, `createImageBitmap()`, SharedArrayBuffer
- OpenCV.js Intro / Using OpenCV.js / Basic Operations @4.13.0; `modules/js/CMakeLists.txt`, `platforms/js/build_js.py`
(MDN read from `github.com/mdn/content`, Dec 2026.)
