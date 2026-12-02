# Security and privacy headers (Vera)

Promise: photos and palettes never leave the device. Static site, no third-party requests, no uploads.

## 1. CSP probe result (Task 1g, Chromium, real opencv.js 4.13.0)

Probe: `tests/fixtures/csp-probe/` (worker serves `importScripts('/vendor/opencv/4.13.0/opencv.js')`, waits for `cv`,
runs `cv.kmeans` on 200 samples, K=2). The worker's CSP comes from the worker script's own response (headers.json).
Run with a small Node + Playwright server (the repo's `run-in-chromium.mjs` serves only one folder and opencv.js lives
in `public/`).

| Variant (worker response header `script-src`) | Result | Evidence |
|---|---|---|
| none (control) | works, 516 ms, centers `[252,12,12,12,12,252]` | no errors |
| `'self' 'wasm-unsafe-eval'` | **FAILS at `importScripts`** (stage stays `start`) | `EvalError: Evaluating a string as JavaScript violates the following Content Security Policy directive because 'unsafe-eval' is not an allowed source of script: script-src 'self' 'wasm-unsafe-eval'` |
| `'self' 'wasm-unsafe-eval' 'unsafe-eval'`, `connect-src 'self'` | works, 301 ms, same centers | console/worker event: `CSP violation: connect-src blocked data` (opencv.js fetches its embedded `data:` Wasm; it falls back and still works) |
| same + `connect-src 'self' data:` | works, 585 ms, same centers | no violations |

Answer: **`'wasm-unsafe-eval'` alone is not enough.** opencv.js 4.13.0 (Emscripten/Embind) evaluates strings as code
while loading, so the worker needs `'unsafe-eval'`. Firefox and Safari: UNVERIFIED (not available here; test before
sign-off, expect the same because it is spec behavior).

Mitigation: `'unsafe-eval'` is scoped to the worker response only. The page (`/*`) keeps the strict policy with no
eval. Worker code is first-party and self-hosted; `connect-src` has no network host; `data:` cannot send data out.

## 2. Final headers for netlify.toml (Kit)

Page and all other files (`/*`):
```
Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: camera=(self), microphone=(), geolocation=()
```
Worker only (`for = "/worker.js"`; this REPLACES the CSP for that response, so repeat nosniff etc. is not needed,
but keep it harmless):
```
Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; connect-src 'self' data:; object-src 'none'; base-uri 'none'
```
Netlify note: when several `[[headers]]` rules match one path, the same header name is combined or overridden;
UNVERIFIED which wins for `Content-Security-Policy`. Kit must check with `curl -I` that `/worker.js` returns exactly one
CSP with `'unsafe-eval'` and that `/index.html` returns one without it. If Netlify merges them, put `/*` rules only on
paths that exclude the worker (for example `/index.html`, `/how-it-works.html`, `/resources.html`, `/js/*`, `/styles/*`).
`frame-ancestors` is ignored in a `<meta>` CSP, so these must be real headers.

The page policy has no `unsafe-inline`: the app must use no inline `<script>` or `<style>` and no inline event
attributes (Milo). `style-src 'self'` also blocks `style="..."` attributes; JS-set `element.style.x = ...` is allowed.
UNVERIFIED: swatch colors set via `style.setProperty` work under this policy (expected yes; test in the app).

## 3. Important finding for Arlo: `await cv` hangs in 4.13.0

In the worker, `self.cv` after `importScripts` is a **thenable object, not a Promise**. Its `then` calls
`func(Module)`, and resolving a promise with `Module` calls `then` again, forever. `docs/01` section 2 pattern
`(cv instanceof Promise) ? await cv : cv` therefore skips the await (cv is not a Promise) and returns a not-ready `cv`;
a plain `await cv` freezes the worker (observed: no message, even a 20 s timer never fired).
Working pattern (verified, `tests/fixtures/csp-probe/worker-wasm.js`):
```js
importScripts('/vendor/opencv/4.13.0/opencv.js');
if (!self.cv.Mat) await new Promise((r) => self.cv.then(() => r()));   // resolve with undefined, never with cv
```
`docs/01-opencv-js-functions.md` section 2 and the `wasm-loading-and-readiness` skill need this correction.

## 4. Review checklist to run at the Deploy gate
- Network: zero off-origin requests; none during extract/save (`performance.getEntriesByType('resource')`).
- Console: no CSP violations on page or in the worker.
- Headers: `curl -I` on `/`, `/worker.js`, `/vendor/opencv/4.13.0/opencv.js`.
- Code: no `innerHTML` with file names, no analytics, no remote fonts.
- Camera: tracks stopped, `audio:false`.
