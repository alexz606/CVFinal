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
`docs/01-opencv-js-functions.md` section 2 and the `wasm-loading-and-readiness` skill were corrected by Sage (task 3d, decision D-002).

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

## 6. Review of the running app (Vera, Batch 4)

Verdict: privacy promise holds in the running app. No Critical or High findings. Two Medium/Low hardening items
for import (F8, F9) and some UNVERIFIED items that only a real Netlify deploy can settle.

Method: `node scripts/serve-local.mjs --port 8092` (applies netlify.toml), then
`node tests/fixtures/csp-probe/review-app.mjs http://127.0.0.1:8092` (Playwright Chromium with the fake camera, raw
HTTP header reads, `securitypolicyviolation` listeners plus context-wide console capture including the worker).
Result: **38 of 38 checks pass**. Re-run it after any change to headers, HTML or UI code.

| Area | Result | Evidence |
|---|---|---|
| Headers, all 29 served files + 3 extensionless paths | pass | Every page (`/`, `/index.html`, `/how-it-works(.html)`, `/resources(.html)`, `/reset(.html)`) has exactly one CSP, with no `'unsafe-eval'` and `frame-ancestors 'none'`. `/worker.js` has exactly one CSP with `'wasm-unsafe-eval' 'unsafe-eval'` and `connect-src 'self' data:`. No other file carries a CSP. Every file has exactly one each of `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. Duplicates were looked for in the raw headers, not in Playwright's merged view. |
| CSP violations | pass | 0 in `securitypolicyviolation` events and 0 CSP lines in the console (page and worker) across: load, upload, camera, settings, export, import, delete/undo, entry dialog, How it works, Resources, reset.html, boot failure. Console errors in the whole run: 0. |
| Network | pass | 0 requests to another origin during the whole run. During extraction and saving (upload and camera capture) there were **zero requests of any kind** (worker and opencv.js were already loaded). The Resources page does not prefetch its external links. |
| Static HTML | pass | No inline `<script>`, `<style>`, `style=""` or `on*=` attributes in any page; no `eval`, `new Function`, `document.write`, `innerHTML`, `insertAdjacentHTML`, `srcdoc` in `public/js` (app code; opencv.js is vendor). |
| XSS | pass | A photo named `<img src=x onerror=alert(1)>.jpg` shows as literal text in the card and the entry dialog; no element, no alert. An import file with `<img onerror>`, `<script>` and `<b onmouseover>` in photo name, color names and hex shows as text; entry dialog and swatches inert; 0 dialogs. |
| F3 (errors by code only) | pass | The tray and E1 "Details" text is built only from `Code: Ex. Time: ... App: ...`; app code never reads `error.message`/`.stack` into the UI or console. Vision client rejects bad input with code `E_PIPELINE` and the UI maps codes to copy. |
| Camera hygiene | pass | `getUserMedia` called with `audio:false`; after Cancel, Escape, capture, tab hidden and "Choose a photo instead" every track is `ended`. Leaving the page while live is handled by `pagehide` (not separately measured: the old document's streams die with it). |
| Export content | pass | Keys only: `format, version, exportedAt, photos[id,name,createdAt,width,height,original,result,thumb], palettes[id,photoId,createdAt,k,colors], settings[engineSeen, persistGranted]`; no URLs, no device or user identifiers. |
| Import validation | partial | Rejected with a friendly error: not JSON, wrong `format`, `photos` not an array, photo without blobs, photo as a string. See F8, F9 for what is accepted. |
| Resources links | pass | 42 external links, all `https://`, all `rel="noopener noreferrer"`, none use `target`. With `Referrer-Policy: no-referrer` no URL leaks. |
| reset.html | pass | Works under the page CSP (no `app.js`): shows export button when data exists, reset completes ("App data reset"). |
| boot-guard | pass | With `app.js` replaced by a script that throws, the static boot-failure line appears and links to `reset.html`, with no inline code. |

Findings

| # | Severity | Owner | Finding | Fix |
|---|---|---|---|---|
| F8 | Medium | Quinn (`db.js` `importLibrary`, line 313-341) | Import checks only `format`, `version` and that `photos`/`palettes` are arrays. Everything else is spread straight into the store (`...p`), so extra or wrongly typed fields persist (for example `name` as an object, `id` as a number, 500 MB of base64). A malicious or corrupt backup cannot run code (all rendering uses `textContent`, verified) but can bloat storage or break rendering of that entry. There is no file size cap. | Reject files over a cap (for example 512 MB) before `blob.text()`. Per photo: copy only known fields, require `id` string (max 100 chars), `name` string (truncate to 200), `createdAt/width/height` finite numbers, blobs with an `image/*` MIME. Per palette: `id`, `photoId` strings; `colors` array of at most 32 items with `hex` matching `^#[0-9a-f]{6}$`. Check each `photoId` refers to an imported or existing photo. Cap photo count (for example 5000). |
| F9 | Low | Quinn | Import writes `settings` rows of any key and any value (accepted `{key:'k', value:'<x>'}` and `{key:'colorFormat', value:{a:1}}`). The app stayed healthy (k clamps to 6, no banner), so it is not exploitable today. | Whitelist keys (`k`, `colorFormat`, `cameraPrimed`, `persistGranted`, `engineSeen`) and validate types before `put`; skip the rest. |
| F10 | Info | Kit | Local server serves `/how-it-works`, `/resources`, `/reset` and trailing-slash forms; on Netlify these are "pretty URLs" and the explicit rules in netlify.toml cover them, but the real behavior is UNVERIFIED. A path with no CSP rule that still serves an HTML page would be unprotected (for example Netlify's default 404 page, and `/index` style aliases). | After the first deploy run: `for p in / /index.html /how-it-works /resources /reset /worker.js /does-not-exist; do curl -sI https://SITE$p \| grep -i -E 'content-security|x-content|referrer|permissions'; done`. Expect exactly one CSP on every HTML response and exactly one worker CSP on `/worker.js`. Consider adding a `public/404.html` covered by a page CSP rule (add it to netlify.toml and `validate-netlify.py`). |
| F11 | Info | Milo | Resources page links to the project's GitHub repository (about 40 links). They are plain, referrer-free links, so no user data leaks. Keep copy honest: "opens another site". | None required. |

UNVERIFIED (needs a real browser or a real deploy): Firefox and Safari worker CSP and camera behavior; how Netlify
merges the `/*` header rule with the explicit-path CSP rules (F10 command settles it); iOS Safari `getUserMedia`
under `Permissions-Policy: camera=(self)`.

### Re-check after the fix round (Vera)

Driver `tests/fixtures/csp-probe/review-app.mjs` against `node scripts/serve-local.mjs --port 8093`:
**52 of 52 checks pass** (38 earlier plus 14 new/updated). F8, F9 and F10 are closed.

- F8/F9 import: a mixed file (1 valid photo; photo with numeric id and object name; photo with a non-blob; a string; an
  orphan palette; a palette with `<img onerror>` as hex; settings `k:'<x>'`, `__proto__`, `evil`) through the real UI:
  only the valid entry was stored, the note reads "Added 1 photo. 5 skipped because they couldn't be read." as plain
  text (no markup in the note, 0 alerts), bad/unknown settings were not stored, a 201 MB blob is rejected with
  `TOO_LARGE`. Previous "reject" cases for a photo without blobs or a string photo now skip the entry instead of
  throwing (the intended new behavior); not-JSON, wrong format and non-array `photos` still reject.
- F10 404: `/404.html` (200), `/nope` and `/nope/deeper.js` (404) each carry exactly one page CSP (no `unsafe-eval`,
  `frame-ancestors 'none'`), nosniff, Referrer-Policy and Permissions-Policy. The 404 page has no `<script>`, no inline
  style or handlers, 0 violations, its meta CSP equals the header CSP minus `frame-ancestors` (a meta CSP cannot carry
  that directive), no off-origin requests, and a hostile path (`/<img onerror>`) is not reflected.
- `?test` hook: `window.__app` exists only with `?test` (not with `?jobTimeoutMs=1&debug=1&__app=1` or `?testing`);
  `?test&jobTimeoutMs=1` only shortens the job watchdog (the job ended with E2, as designed); junk values are ignored.
  Exposure is same-origin only and needs no secret; there is no way to reach it from another site because there is no
  XSS sink (section 6).
- UNVERIFIED on Netlify: Netlify applies header rules by the requested path, so a missing path such as `/nope` will
  probably not match the `/404.html` rule and gets only the `/*` headers; the meta CSP in `404.html` then carries the
  policy (this is why Milo's meta tag matters, keep it). Check after deploy:
  `curl -sI https://SITE/nope | grep -i -E 'HTTP|x-content|referrer|permissions|content-security'`.
