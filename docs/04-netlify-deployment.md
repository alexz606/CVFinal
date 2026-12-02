# 04 · Deploying on Netlify (static site): opencv.js, Wasm, MIME types, caching

Requirement: the app **must** be a static site on Netlify — no server code. Everything (HTML, JS,
worker, opencv.js) is plain files in the publish directory.

> Source caveat: docs.netlify.com could not be opened directly from the research environment.
> Netlify facts below come from search results quoting the official pages
> (Custom headers, Caching overview, File-based configuration) and Netlify support-forum threads.
> Items from forums are marked **(forum)** — re-check them on the live docs before relying on them.

---

## 1. Suggested repository layout

```
/ (repo root)
├─ netlify.toml
├─ public/                      ← publish directory
│  ├─ index.html
│  ├─ app.js                    (UI, IndexedDB, camera)
│  ├─ worker.js                 (OpenCV work)
│  ├─ styles.css
│  ├─ _headers                  (optional; or use netlify.toml only)
│  └─ vendor/opencv/4.13.0/opencv.js   ← versioned path (important for caching)
└─ docs/
```

## 2. `netlify.toml`

```toml
[build]
  publish = "public"
  command = ""            # no build step; plain static files

# Versioned third-party engine: safe to cache "forever" because a new
# OpenCV version gets a new URL (vendor/opencv/<version>/opencv.js)
[[headers]]
  for = "/vendor/opencv/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"
    X-Content-Type-Options = "nosniff"

# Only needed if you ship a split build (opencv.js + opencv_js.wasm)
[[headers]]
  for = "/*.wasm"
  [headers.values]
    Content-Type = "application/wasm"
    Cache-Control = "public, max-age=31536000, immutable"

# Only needed for a *threaded* OpenCV build (SharedArrayBuffer):
# [[headers]]
#   for = "/*"
#   [headers.values]
#     Cross-Origin-Opener-Policy = "same-origin"
#     Cross-Origin-Embedder-Policy = "require-corp"
```

Equivalent `_headers` file (plain text in the publish dir; path then indented headers; `#` comments):

```
/vendor/opencv/*
  Cache-Control: public, max-age=31536000, immutable
/*.wasm
  Content-Type: application/wasm
```

Netlify notes (official docs via search): header rules from these files are global (not per
branch/deploy context) and apply only to files Netlify serves from its own storage.

## 3. File size

| Item | Value |
|---|---|
| Official `opencv.js` 4.13.0 | **10,964,323 B (~10.5 MiB)**, Wasm embedded as base64 |
| gzip -9 (measured) | ~3.54 MB on the wire if compressed |
| Netlify per-file guidance | "no more than 10 MB per individual file" is a **recommendation (forum)**, not a documented hard limit |

Netlify compresses responses automatically (gzip/Brotli) **(forum)**; uploading pre-compressed
`.br`/`.gz` files is not supported **(forum)**. Verify after deploy:

```bash
curl -sI -H 'Accept-Encoding: br, gzip' https://YOUR-SITE.netlify.app/vendor/opencv/4.13.0/opencv.js
```

Look for `content-encoding`, `content-type: application/javascript`, and the `cache-control` above.
In Chrome DevTools → Network, the **Size** column shows transferred vs. resource size.

Options if the file size becomes a problem (deploy warning, slow first load):
1. **Custom trimmed build** — edit `platforms/js/opencv_js.config.py` to whitelist only what the app
   uses (core: `kmeans`; imgproc: `cvtColor`, `GaussianBlur`, `resize`, `Canny`,
   `adaptiveThreshold`, `findContours`, `contourArea`, `arcLength`, `approxPolyDP`,
   `getPerspectiveTransform`, `warpPerspective`) and drop dnn/objdetect/video/etc. Expect a much
   smaller file.
2. **Split build** (`build_js.py --disable_single_file`): smaller total (no base64 overhead ≈ 33 %),
   Wasm streamed/compiled with `WebAssembly.instantiateStreaming`, which **requires the response
   MIME type `application/wasm`** or it rejects with `TypeError` (MDN) → keep the explicit
   `Content-Type` header above.
3. Keep the main page usable while it loads: the worker loads opencv.js in the background; show
   progress text; enable the upload button immediately and queue the job until `ready`.

## 4. Caching strategy

- Netlify defaults for static assets (Caching overview): browser
  `Cache-Control: public, max-age=0, must-revalidate` (always revalidated with ETag) and a long CDN
  lifetime (`Netlify-CDN-Cache-Control: public, s-maxage=31536000, must-revalidate`).
  **Atomic deploys** invalidate the CDN cache for that deploy context automatically.
- Netlify staff warn that overriding Cache-Control can break that fine-grained invalidation
  **(forum)** — so only override for **versioned, never-changing URLs** (the OpenCV vendor folder).
- Leave `index.html`, `app.js`, `worker.js` on the default (revalidate every load) so a new deploy
  is picked up immediately. If you later fingerprint them (`app.3f9a1c.js`), they can be immutable too.
- MDN: `immutable` "indicates that the response will not be updated while it's fresh" and is meant
  for cache-busting patterns with a long `max-age`. `no-cache` means "store but revalidate", not
  "don't store".

## 5. Other hosting requirements

- **HTTPS**: Netlify sites are HTTPS, which `getUserMedia` (webcam) requires — in insecure contexts
  `navigator.mediaDevices` is `undefined` (MDN). Local testing: `http://localhost` is also a secure
  context; opening `index.html` via `file://` breaks workers and should not be used.
- **Same-origin worker**: `new Worker('worker.js')` must be served from the same site.
- **No COOP/COEP** needed for the official single-threaded build. Adding them unnecessarily can
  break cross-origin images/fonts.
- Deploy options: connect the GitHub repo (publish dir `public`, empty build command), or drag
  the `public` folder onto Netlify's manual deploy page, or the Netlify CLI:

```bash
netlify deploy --dir=public --prod
```

## 6. Post-deploy checklist

- [ ] `opencv.js` returns 200, `content-type` JS, long `cache-control`, compressed encoding.
- [ ] Worker posts `ready` (Console shows no `importScripts` / `NetworkError`).
- [ ] Second page load: opencv.js served "(disk cache)" in DevTools Network.
- [ ] Webcam prompt appears (HTTPS).
- [ ] Library persists across reload; Application → IndexedDB shows `palette-library` v1.
- [ ] Deploy previews (`deploy-preview-N--site.netlify.app`) are different origins → empty library (expected).

## Sources
- Netlify: Custom headers — https://docs.netlify.com/manage/routing/headers/ ; Caching overview —
  https://docs.netlify.com/build/caching/caching-overview/ ; File-based configuration —
  https://docs.netlify.com/build/configure-builds/file-based-configuration/ (via search results)
- Netlify forum: file size (https://answers.netlify.com/t/what-is-the-maximum-allowed-object-size/145182),
  Brotli/pre-compressed files (https://answers.netlify.com/t/serving-pre-compressed-brotli-files/53515),
  default Cache-Control (https://answers.netlify.com/t/is-cache-control-public-max-age-0-must-revalidate-supposed-to-be-the-default/55403)
- MDN: `Cache-Control`; `WebAssembly.instantiateStreaming()`; `getUserMedia()`; SharedArrayBuffer
- OpenCV: Using OpenCV.js; Build OpenCV.js (`js_setup`), `build_js.py`, `opencv_js.config.py` @4.13.0;
  release asset `opencv-4.13.0-docs.zip` (measured size)
