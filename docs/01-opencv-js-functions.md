# 01 · OpenCV.js: loading, readiness and the functions this app needs

Scope: which OpenCV.js calls the Color Palette Extractor uses, their exact JS signatures, how to load
`opencv.js`, and how to know when it is ready. Signatures are quoted from the OpenCV **4.13.0**
tutorial sources (`opencv/opencv@4.13.0/doc/js_tutorials`) and `core.hpp`.

---

## 1. Getting `opencv.js`

- Official prebuilt file: `https://docs.opencv.org/{VERSION}/opencv.js`, or inside
  `opencv-{VERSION}-docs.zip` on each GitHub release (path `js/bin/opencv.js`). *(Using OpenCV.js)*
- **Measured for 4.13.0** (from the official release zip):

  | Property | Value |
  |---|---|
  | File | `js/bin/opencv.js` (single file, no separate `.wasm`) |
  | Size | **10,964,323 bytes (≈10.5 MiB)** |
  | gzip -9 | ≈3.54 MB |
  | WebAssembly | embedded as a base64 `data:application/octet-stream;base64,…` string (`-s SINGLE_FILE=1`) |
  | Wrapper | UMD: AMD / CommonJS / `window.cv` / **Web Worker (`importScripts`) branch** |
  | Emscripten flags (from `modules/js/CMakeLists.txt`) | `TOTAL_MEMORY=128MB`, `WASM_MEM_MAX=1GB`, `ALLOW_MEMORY_GROWTH=1`, `MODULARIZE=1`, `EXPORT_NAME='cv'` |
  | Threads | **off** in the default build (`-s USE_PTHREADS=0`) → no COOP/COEP headers needed |

- **Self-host it** (put it in the Netlify publish folder). Do not hot-link docs.opencv.org: a
  `new Worker()` script must be same-origin, and the app should not depend on a third-party host.
- Custom builds (`platforms/js/build_js.py`): `--disable_single_file` writes a separate `.wasm`;
  `--threads` / `--simd` produce faster but more demanding builds; the function whitelist lives in
  `platforms/js/opencv_js.config.py` (trim it to shrink the file — see `04-netlify-deployment.md`).

## 2. Loading and readiness

The 4.13.0 tutorial gives two signals; use both defensively.

```html
<p id="status">OpenCV.js is loading...</p>
<script>
  // Emscripten hook, called when the wasm runtime is initialized
  var Module = {
    onRuntimeInitialized() { document.getElementById('status').textContent = 'OpenCV.js is ready.'; }
  };
</script>
<script async src="vendor/opencv/4.13.0/opencv.js"></script>
```

> "The promise-typed `cv` object should be unwrap with `await` operator." *(Using OpenCV.js, 4.13.0)*

> **Correction (D-002, measured; the quote above is wrong for the release file).** The 4.13.0 `opencv.js` wrapper
> returns `cv(Module)` from an old-style Emscripten MODULARIZE factory, so `cv` is a **thenable Module, not a
> Promise** (`Module.then(f)` calls `f(Module)` once the runtime is initialized; `then` stays on the Module).
> Measured in a Chromium worker with the real file:
>
> | Pattern | Result |
> |---|---|
> | `cv = (cv instanceof Promise) ? await cv : cv` (the documented one) | `instanceof Promise` is `false`, so `cv` is used before init: `cv.Mat is not a constructor`, `kmeans`/`resize`/`setRNGSeed` undefined |
> | `cv = await cv` | **never settles**: the resolved value is itself thenable, so promise resolution calls `then` again forever and the worker spins (not even a 20 s timer fired) |
> | `new Promise(r => cv.then(m => { delete m.then; r(m); }))` | ready in about 200-310 ms, all functions present |
>
> Evidence: Remy `tests/fixtures/opencv-harness`, Arlo `tests/fixtures/worker-harness`, Vera `tests/fixtures/csp-probe`
> (`docs/security.md` §3).

```js
// The only allowed readiness pattern (D-002)
function cvReady() {
  if (typeof self.cv.Mat === 'function') return Promise.resolve(self.cv);   // already initialized
  return new Promise((resolve) => self.cv.then((m) => { delete m.then; self.cv = m; resolve(m); }));
}
```
`delete m.then` matters: it makes the Module a plain object, so `resolve(m)` does not call `then` again.

`<script async src="opencv.js" onload="...">`: `onload` only means the *script* ran; the wasm runtime may still be
initializing, so wait with `cv.then(...)` (or `Module.onRuntimeInitialized`) before the first call.

**In this app OpenCV runs in a Web Worker** (see `02-…`). In a classic worker:

```js
// worker.js
importScripts('vendor/opencv/4.13.0/opencv.js');  // UMD worker branch sets self.cv (a thenable Module, D-002)
const cvReady = (typeof self.cv.Mat === 'function') ? Promise.resolve(self.cv)
  : new Promise((r) => self.cv.then((m) => { delete m.then; self.cv = m; r(m); }));
cvReady.then(() => postMessage({ type: 'ready' }), e => postMessage({ type: 'fatal', message: String(e) }));
```

The UI should show "Loading vision engine…" until it receives `{type:'ready'}` and must have a
timeout (e.g. 30 s) with a retry button — see `05-troubleshooting.md`.

## 3. Worker gotchas found in the 4.13.0 source (`modules/js/src/helpers.js`)

- `cv.imread(src)` accepts an element **id string**, an `HTMLImageElement`, an `HTMLCanvasElement`
  or an **`OffscreenCanvas`**. Its code references `document` and `HTMLImageElement`, which do not
  exist in workers, so **in a worker do not call `cv.imread`** — call
  `cv.matFromImageData(imageData)` with `ImageData` from an `OffscreenCanvas`.
- `cv.imshow(canvas, mat)` **throws unless the target is an `HTMLCanvasElement`** → main thread only.
  In this app, the worker returns colors (and optionally an RGBA buffer); the main thread draws.
- `imread` returns **RGBA** (`CV_8UC4`), not BGR like native OpenCV.

## 4. Function reference (exact JS signatures)

### Core pipeline (required)

| Function | Signature (4.13.0 JS docs) | Role in Palette Extractor |
|---|---|---|
| `cv.imread` | `cv.imread(imageSource)` → Mat RGBA | Main-thread only path (previews/debug) |
| `cv.matFromImageData` | `cv.matFromImageData(imgData)` → `CV_8UC4` | **Worker input** |
| `cv.imshow` | `cv.imshow(canvasSource, mat)` — scales 16/32-bit ÷256, float ×255 | Main thread: show quantized preview |
| `cv.resize` | `cv.resize(src, dst, dsize, fx=0, fy=0, interpolation=cv.INTER_LINEAR)` — docs: prefer `cv.INTER_AREA` for shrinking | Downscale to ~256 px long side before k-means |
| `cv.cvtColor` | `cv.cvtColor(src, dst, code, dstCn=0)` | `COLOR_RGBA2RGB`, `COLOR_RGB2Lab`, `COLOR_Lab2RGB` |
| `cv.GaussianBlur` | `cv.GaussianBlur(src, dst, ksize, sigmaX, sigmaY=0, borderType=cv.BORDER_DEFAULT)` | Suppress noise / JPEG artifacts so clusters are cleaner |
| **`cv.kmeans`** | C++: `double kmeans(InputArray data, int K, InputOutputArray bestLabels, TermCriteria criteria, int attempts, int flags, OutputArray centers)` — exported in JS (`'kmeans'` is in `opencv_js.config.py` core list) | **The algorithm that finds the palette** |
| `cv.TermCriteria` | `new cv.TermCriteria(type, maxCount, epsilon)` (JS helper) | Stop rule for k-means |

> **Note for the team:** the function list in the project brief (Canny, findContours,
> approxPolyDP, getPerspectiveTransform, warpPerspective, adaptiveThreshold) is the classic
> *document-scanner* pipeline. For a palette extractor the essential call is **`cv.kmeans`**,
> which is not in that list. The scanner functions are still useful as an **optional "crop to
> subject" step**: photographing a painting, poster, book cover or paint-swatch card, finding
> its 4 corners and flattening it so the wall/table behind it does not pollute the palette.

### `cv.kmeans` details (from `core.hpp` @ 4.13.0)

- `data`: "An array of N-Dimensional points with **float** coordinates" → a `CV_32F` Mat with
  **one row per pixel, 3 columns** (one per channel).
- `K`: number of clusters (palette size, 5–8 is typical).
- `bestLabels`: output `CV_32S`, 0-based cluster index per sample.
- `criteria`: "As soon as each of the cluster centers moves by less than criteria.epsilon on some
  iteration, the algorithm stops." Use `cv.TERM_CRITERIA_EPS + cv.TERM_CRITERIA_MAX_ITER`.
- `attempts`: runs with different initial labellings; best compactness wins.
- `flags`: `cv.KMEANS_RANDOM_CENTERS` (0), `cv.KMEANS_PP_CENTERS` (2, k-means++ — recommended),
  `cv.KMEANS_USE_INITIAL_LABELS` (1).
- `centers`: output, one row per cluster center (`CV_32F`).
- Returns compactness `Σ‖samplesᵢ − centers_labelsᵢ‖²`.
- OpenCV's own color-quantization tutorial (Python) uses
  `criteria=(EPS+MAX_ITER, 10, 1.0)`, `K=8`, `attempts=10`, `KMEANS_RANDOM_CENTERS`.

### Optional "crop to subject" step

| Function | Signature | Use |
|---|---|---|
| `cv.Canny` | `cv.Canny(image, edges, threshold1, threshold2, apertureSize=3, L2gradient=false)` — 8-bit input | Edge map of the photographed object |
| `cv.adaptiveThreshold` | `cv.adaptiveThreshold(src, dst, maxValue, adaptiveMethod, thresholdType, blockSize, C)` — 8-bit single-channel; `ADAPTIVE_THRESH_MEAN_C` / `ADAPTIVE_THRESH_GAUSSIAN_C`; `blockSize` odd (3,5,7…) | Alternative to Canny under uneven lighting |
| `cv.findContours` | `cv.findContours(image, contours, hierarchy, mode, method, offset=new cv.Point(0,0))` — binary 8-bit input, white object on black | Find candidate outlines (`cv.RETR_EXTERNAL`, `cv.CHAIN_APPROX_SIMPLE`) |
| `cv.contourArea` | `cv.contourArea(contour, oriented=false)` | Pick the largest outline |
| `cv.arcLength` | `cv.arcLength(curve, closed)` | Perimeter → epsilon for approxPolyDP |
| `cv.approxPolyDP` | `cv.approxPolyDP(curve, approxCurve, epsilon, closed)` (Douglas-Peucker) | Keep it if it simplifies to **4** points |
| `cv.getPerspectiveTransform` | `cv.getPerspectiveTransform(src, dst)` — 4 points each (`CV_32FC2`) | 3×3 homography |
| `cv.warpPerspective` | `cv.warpPerspective(src, dst, M, dsize, flags=cv.INTER_LINEAR, borderMode=cv.BORDER_CONSTANT, borderValue=new cv.Scalar())` | Flattened, cropped subject → feed to k-means |

## 5. Reference pipeline (worker side)

> **Updated after the build (D-004, Iris's review `docs/design/palette-review-iris.md`).** This is the shape of
> `public/js/vision/palette.js`, which was run against the real opencv.js 4.13.0 in Chromium (Remy T1; Iris's palette
> review on two photos plus five fixtures). Read the file for the full version (it also builds the quantized result image).

```js
// imageData: ImageData already decoded at <= 2x the clustering size (worker.js clamps; D-008)
function extractPalette(cv, imageData, { k = 6, maxSide = 256, seed = 0x5eed } = {}) {
  const mats = [];
  const track = m => (mats.push(m), m);
  try {
    const src = track(cv.matFromImageData(imageData));              // CV_8UC4 RGBA
    // (palette.js first resizes with INTER_AREA to maxSide; omitted here)
    const rgb = track(new cv.Mat()); cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
    cv.GaussianBlur(rgb, rgb, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
    // TRUE CIELAB floats (L 0-100): convert a CV_32FC3 image scaled to 0..1, NOT the 8-bit CV_8UC3 path
    const rgbF = track(new cv.Mat()); rgb.convertTo(rgbF, cv.CV_32F, 1 / 255, 0);
    const lab = track(new cv.Mat()); cv.cvtColor(rgbF, lab, cv.COLOR_RGB2Lab);

    // N x 3 CV_32F samples, skipping transparent pixels; count distinct colours (only up to k) to cap K
    const n = lab.rows * lab.cols, a = src.data, c8 = rgb.data, distinct = new Set();
    let count = 0;
    for (let i = 0; i < n; i++) if (a[i * 4 + 3] >= 128) {
      count++; if (distinct.size <= k) distinct.add((c8[i * 3] << 16) | (c8[i * 3 + 1] << 8) | c8[i * 3 + 2]);
    }
    const K = Math.min(k, distinct.size);                           // K never exceeds the distinct colours
    const samples = track(new cv.Mat(count, 3, cv.CV_32F));
    const labels = track(new cv.Mat()), centers = track(new cv.Mat());
    const f = samples.data32F, L = lab.data32F;                     // views AFTER all allocations
    for (let i = 0, j = 0; i < n; i++) if (a[i * 4 + 3] >= 128) {
      f[j++] = L[i * 3]; f[j++] = L[i * 3 + 1]; f[j++] = L[i * 3 + 2];
    }

    const criteria = new cv.TermCriteria(cv.TERM_CRITERIA_EPS + cv.TERM_CRITERIA_MAX_ITER, 20, 1.0);
    cv.setRNGSeed(seed);                                            // fixed default seed 0x5eed: same photo, same palette
    cv.kmeans(samples, K, labels, criteria, 3, cv.KMEANS_PP_CENTERS, centers);

    const counts = new Array(K).fill(0);
    for (let i = 0; i < count; i++) counts[labels.data32S[i]]++;

    // Lab centers -> RGB through a 1xK CV_32FC3 (floats, no 8-bit rounding of Lab)
    const labRow = track(new cv.Mat(1, K, cv.CV_32FC3)), rgbRow = track(new cv.Mat());
    labRow.data32F.set(centers.data32F.subarray(0, K * 3));
    cv.cvtColor(labRow, rgbRow, cv.COLOR_Lab2RGB);
    const out = [];
    for (let c = 0; c < K; c++) if (counts[c] > 0) {                // skip empty clusters
      const [r, g, b] = [0, 1, 2].map(j => Math.max(0, Math.min(255, Math.round(rgbRow.data32F[c * 3 + j] * 255))));
      out.push({ hex: '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join(''), rgb: [r, g, b],
                 lab: Array.from(centers.data32F.subarray(c * 3, c * 3 + 3)), share: counts[c] / count });
    }
    return out.sort((x, y) => y.share - x.share);
  } finally {
    mats.forEach(m => m.delete());                 // ALWAYS free wasm memory
  }
}
```

Finishing (main thread, `public/js/color/color.js`, `finalizePalette`): near-duplicates are merged at
**ΔE76 < `mergeDeltaE` = 8** (share-weighted Lab mean, shares summed) and entries under **`minShare` = 0.01** are dropped
into the nearest kept colour (sum stays 1; the largest entry is never dropped). Why: the 5x5 blur mixes colours across hard
edges and makes 0.2-0.8 % junk clusters, about ΔE 20+ from any real colour, so merging alone cannot remove them. On real photos
k-means keeps centers >= 15 apart, so the merge at 8 is only a safety net (Iris: fruits, baboon, five fixtures: 3 / 2 / 4 /
1 / 1 swatches on the fixtures, exactly the known colours). The UI shows the finished palette length, never K.

Notes:
- **Cluster in true CIELAB floats, not 8-bit Lab** (D-004 R3). The first draft of this doc clustered 8-bit Lab
  (L·255/100, a+128, b+128) and rounded centers to `CV_8UC3`; that stretches L by 2.55x relative to a/b and rounds the
  centers. Feed `cvtColor` a `CV_32FC3` image in 0..1 and you get L 0-100, a/b about -127..127; ΔE then means the same
  thing in the pipeline and in `color.js`. Iris confirmed fixture colours come back within ΔE < 0.5 and grey has chroma 0.
- **Fixed seed `0x5eed`** (`cv.setRNGSeed`, D-004 R1): the same photo gives the same palette (repeatable tests and UX).
  Pass `seed: null` to skip reseeding.
- **K is capped at the number of distinct colours** (D-004): k-means with more centers than distinct points returns
  duplicate centers.
- `cv.Size`, `cv.Point`, `cv.Scalar`, `cv.TermCriteria` are plain value objects; **`cv.Mat` and
  `cv.MatVector` (and every Mat obtained from `MatVector.get(i)`) must be `.delete()`d.**
- Typed views like `mat.data`, `mat.data32F` point into the wasm heap; if the heap grows (a new
  allocation), old views can become detached — re-read the view after allocating.
- Debug tip from the docs: "a large number of errors in OpenCV.js code are caused by invalid data
  type" → log `mat.type()`, `mat.rows`, `mat.cols`.

## Sources
- OpenCV.js tutorials index, Using OpenCV.js, Getting Started with Images, Basic Operations,
  Changing Colorspaces, Smoothing Images, Canny, Thresholding, Geometric Transformations,
  Contours: Getting Started, Contour Features — https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html
  (read from `github.com/opencv/opencv/tree/4.13.0/doc/js_tutorials`)
- `kmeans` / `KmeansFlags`: https://docs.opencv.org/4.13.0/d5/d38/group__core__cluster.html (read from `modules/core/include/opencv2/core.hpp` @4.13.0)
- K-means color quantization tutorial: `doc/py_tutorials/py_ml/py_kmeans/py_kmeans_opencv` @4.13.0
- Build flags: `platforms/js/build_js.py`, `platforms/js/opencv_js.config.py`, `modules/js/CMakeLists.txt`, `modules/js/src/helpers.js` @4.13.0
- Binary facts: `opencv-4.13.0-docs.zip` from https://github.com/opencv/opencv/releases/tag/4.13.0
