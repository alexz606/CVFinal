# Color Palette Extractor — Research Docs

Context pack for the team of agents that will build the app.

**Product:** a 100 % in-browser Color Palette Extractor. The user uploads a photo (or takes one with
the webcam), OpenCV.js (OpenCV compiled to WebAssembly) finds the dominant colors with
**k-means**, the app shows the palette, and every photo + palette is saved in an **IndexedDB**
library that survives page refreshes. Deployed as a **static site on Netlify**.

## Index

| # | File | Covers |
|---|---|---|
| 01 | [OpenCV.js functions & loading](01-opencv-js-functions.md) | Getting/loading `opencv.js`, readiness (`cv.then` thenable pattern, D-002), exact JS signatures of `imread`, `imshow`, `cvtColor`, `GaussianBlur`, `kmeans`, `Canny`, `adaptiveThreshold`, `findContours`, `approxPolyDP`, `getPerspectiveTransform`, `warpPerspective`; worker gotchas; reference palette pipeline |
| 02 | [WebAssembly, memory & Web Workers](02-webassembly-memory-workers.md) | Why Wasm is fast, SIMD/threads support, why every `cv.Mat` must be `delete()`d, heap sizes, worker architecture with transfer + watchdog |
| 03 | [IndexedDB storage](03-indexeddb-storage.md) | Schema (photos Blobs, palettes, settings, history), versions/migrations, `blocked`/`versionchange`, transactions & auto-commit, quotas, eviction, `persist()`/`estimate()` |
| 04 | [Netlify deployment](04-netlify-deployment.md) | Layout, `netlify.toml`/`_headers`, opencv.js size, MIME (`application/wasm`), compression, caching strategy, HTTPS/webcam, checklist |
| 05 | [Hangs & DevTools fixes](05-troubleshooting-hangs-devtools.md) | Stuck worker, blocked DB upgrade, memory leaks, quota, stale deploys; Chrome DevTools Application/IndexedDB/Storage/Clear site data steps |
| — | [Agent brains](agent-brains.md) | Each agent's model (opus/sonnet/haiku) and why, first name, personality, knowledge folder |
| — | [Expert roster](expert-roster.md) | The 13 agents that design, build, test and deploy the app; their jobs, shared skills (matrix) and phase leads |

## Key decisions (TL;DR)

1. **Engine:** self-host the official OpenCV **4.13.0** `opencv.js` (single 10.96 MB file, Wasm
   embedded, single-threaded) at `public/vendor/opencv/4.13.0/opencv.js`.
2. **Readiness (corrected, D-002):** the tutorial says `cv` is promise-typed, but in the real 4.13.0 release file the global
   `cv` is an Emscripten **thenable Module, not a Promise**. `(cv instanceof Promise) ? await cv : cv` uses `cv` before init
   (`cv.Mat is not a constructor`); `await cv` never settles (the worker spins). The only allowed pattern: use `self.cv` if
   `self.cv.Mat` already exists, else `new Promise(r => self.cv.then(m => { delete m.then; r(m); }))`. Evidence: Remy
   (`tests/fixtures/opencv-harness`), Arlo (`tests/fixtures/worker-harness`), Vera (`tests/fixtures/csp-probe`).
3. **Core algorithm:** `cv.kmeans` on an N×3 `CV_32F` sample Mat (Lab color space, K≈6,
   `KMEANS_PP_CENTERS`, criteria EPS+MAX_ITER 20/1.0, 3 attempts), after `cv.resize`/downscale to
   ~256 px and a light `cv.GaussianBlur`. The palette = cluster centers sorted by pixel share.
4. **Scanner functions are optional:** Canny / adaptiveThreshold / findContours / approxPolyDP /
   getPerspectiveTransform / warpPerspective form a "crop to subject" pre-step (e.g. photo of a
   painting or swatch card), not the palette algorithm itself.
5. **Threads:** all OpenCV work (including loading opencv.js) in one **classic Web Worker**;
   pass an `ImageBitmap` as a transferable; use `cv.matFromImageData` in the worker
   (`cv.imread`/`cv.imshow` need DOM elements); watchdog → `terminate()` + respawn.
6. **Memory:** every `cv.Mat` / `MatVector` is freed in `finally`; never cluster full-resolution photos.
7. **Storage:** IndexedDB `palette-library` v1 with stores `photos`, `palettes`, `settings`,
   `history`; save photo + palette in **one** `readwrite` transaction; store a downscaled JPEG +
   thumbnail; request `navigator.storage.persist()`; handle `QuotaExceededError`, `blocked`,
   `versionchange`.
8. **Netlify:** no build step, publish `public/`; long-lived `immutable` caching only for the
   versioned vendor folder; default revalidation for app files; `application/wasm` header if a
   split build is used; no COOP/COEP unless a threaded build is adopted.

## Sources and how they were read

The research environment's network policy blocked direct access to docs.opencv.org,
developer.mozilla.org, developer.chrome.com, webassembly.org and docs.netlify.com, so the same
official content was read from its public source repositories:

| Requested page | Read from |
|---|---|
| OpenCV.js 4.13.0 tutorials (root, Using OpenCV.js, image display, basic ops, colorspaces, filtering, Canny, thresholding, geometric transforms, contours) | `opencv/opencv` tag **4.13.0**, `doc/js_tutorials/**` (Doxygen sources of the docs.opencv.org pages) + `core.hpp`, `platforms/js/*`, `modules/js/*` |
| opencv.js binary facts | official release asset `opencv-4.13.0-docs.zip` (`js/bin/opencv.js`) — inspected, size measured |
| MDN IndexedDB / Using IndexedDB / WebAssembly / Workers / Storage quotas / Cache-Control | `mdn/content` (main branch, Dec 2026) |
| Chrome DevTools "View and change IndexedDB data", Application panel | `GoogleChrome/developer.chrome.com` source (archived repo — UI labels may have changed, e.g. "Clear storage" → "Storage") |
| webassembly.org | `WebAssembly/website` (home page + `features.json`) |
| Netlify docs | web-search results quoting docs.netlify.com + Netlify forum threads (not read in full; forum-only claims are flagged in doc 04) |

Code snippets were first written from the documented APIs without being executed. The build then ran them against the real
opencv.js in Chromium and corrected what failed: the readiness pattern (decision 2, D-002), the true-Lab pipeline (D-004, doc 01
§5), the as-built IndexedDB schema (doc 03 §2), the CSP (D-003, `security.md`) and the heap limits (doc 02, doc 05 row 4).
Snippets that are still untested are marked `UNVERIFIED`.
