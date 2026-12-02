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

## 5. Review of worker.js / vision-client.js (Vera, Delegation 1R-e)

Verdict: no Critical or High findings. Privacy promise holds for these two files.

Evidence (Chromium, real opencv.js 4.13.0 and real `public/worker.js`; scratch probe, page CSP from section 2 on the
page, D-003 worker CSP on `/worker.js`): ready, extract and result all work; **0 CSP violations** (page and worker
console); **0 off-origin requests**; a message `{type:'load', url:'https://evil.example/x.js'}` is ignored (no request);
an extract with a fake bitmap `{width:5,height:5}` and `k:'x'` returns `E_PIPELINE` without crashing the worker.
Arlo's harness (`node tests/fixtures/worker-harness/run.mjs`): 22 of 23 checks pass, see F1.

What I checked and found fine: `importScripts` uses two constant relative paths (lines 33-34, 80) and no message field
reaches it; no `eval`, `new Function`, string timers, `fetch` or `XMLHttpRequest` in worker.js, vision-client.js or
palette.js; `type` is dispatched only for `'extract'` (line 199); no file names or image data are logged or posted
(only codes, stages, timings); `k`, `maxSide`, `resultMaxSide` are clamped (lines 123, 152-156) and decode is capped at
4096 px per side (about 64 MiB RGBA), so one job is bounded; worker-side jobs run to completion without an `await`
after `ready`, so they cannot interleave.

| # | Severity | Where | Finding | Fix |
|---|---|---|---|---|
| F1 | Medium (test) | `tests/fixtures/worker-harness/index.html` line 165 | T10 "cancel running + queued" fails: `await gray()` between `extract()` calls lets j1 finish before `cancel(j1)`, so `cancel` correctly returns false (j1 resolved, j2 is the running job). Test race, not a product bug. | Create the three bitmaps first (`const b = [await gray(), await gray(), await gray()]`), then call `extract` three times and `cancel` with no `await` between. |
| F2 | Medium | vision-client.js `extract()` / `queue` (lines 57, 227) | Queue is unbounded and each entry holds a decoded `ImageBitmap` (up to full photo size). Dropping 50 photos queues 50 bitmaps in main-thread memory. | Reject with a clear error (or `E_PIPELINE`) when `queue.length >= 8`; app.js should also process the library batch one at a time. |
| F3 | Low | worker.js line 191, client line 175, `onerror` line 96-97 | `message` carries raw browser/OpenCV text (for example "Failed to execute 'drawImage' ...") and the `onerror` text adds `filename:lineno` (same-origin URL). Harmless today, but it is a leak path if the UI ever prints it, and it must never go through `innerHTML`. | App must show copy by `code` only (C5); `error.message` goes to `console` or a collapsed "details" via `textContent`. Add this to the frontend review checklist. |
| F4 | Low | client line 166 | `new Uint8ClampedArray(q.buffer)` throws if the worker sends a malformed result; the exception is inside `onmessage`, the job then waits for the E2 watchdog (20 s). Only reachable by a bug, since the worker is first-party. | Wrap in try/catch and finish the job with `E_PIPELINE`; check `q.buffer instanceof ArrayBuffer`. |
| F5 | Low | worker.js lines 59-66 | Monkey-patches `WebAssembly.Memory.prototype.grow` in the worker global. Safe (worker has no third-party code) but it is global state change. | Keep; document in the file that it is worker-only (it already is). No change required. |
| F6 | Low | client line 218 | `crypto.randomUUID()` exists only in secure contexts. On plain-http LAN testing (`http://192.168...`) `extract()` throws. Production (https) and localhost are fine. | Optional fallback `Math.random().toString(36)` or a counter; ids are not security tokens. |
| F7 | Info | worker.js line 152 | `Object.assign({}, o, ...)` forwards unknown option keys to `extractPalette`; palette.js reads only `k, maxSide, resultMaxSide, seed, blur`. No injection path. | Optional: whitelist those keys. |

Not an issue: `seed`/`blur` are not clamped in the worker; palette.js owns validating them (Remy). Worker CSP
`connect-src 'self' data:` stays as in section 2.
