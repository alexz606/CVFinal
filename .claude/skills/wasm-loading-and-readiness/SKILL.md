---
name: wasm-loading-and-readiness
description: "How this app loads the self-hosted single-file opencv.js 4.13.0 (≈10.96 MB, Wasm embedded) inside the worker and knows when it is ready: await the cv Promise, ready/fatal messages, timeout and retry. Use when touching opencv.js loading, startup UI or hosting."
---

# Wasm loading and readiness

Owner: `wasm-expert` · Used by: `opencv-js-expert`, `frontend-engineer`, `netlify-deploy-engineer`

## Facts (measured from the official 4.13.0 release)
- `opencv.js` = **10,964,323 bytes**, single file, Wasm embedded as base64 (`SINGLE_FILE=1`),
  single-threaded, UMD wrapper with a Web Worker (`importScripts`) branch, gzip ≈ 3.5 MB.
- Host it ourselves at `public/vendor/opencv/4.13.0/opencv.js`. Never load from docs.opencv.org
  at runtime.

## Worker load
```js
importScripts('vendor/opencv/4.13.0/opencv.js');
const ready = (async () => (self.cv = (cv instanceof Promise) ? await cv : cv))();
ready.then(() => postMessage({ type: 'ready' }),
           err => postMessage({ type: 'fatal', error: String(err) }));
```
- Classic worker (`new Worker('worker.js')`) — `importScripts` is not available in module workers.
- Worker URL must be same-origin. Path is relative to the worker script.

## Main thread contract
- State machine: `loading` → `ready` | `failed`.
- 30 s timeout on `ready` → `failed` with **Retry** (terminate + new worker).
- The UI stays usable while loading: the user can pick a photo; the job is queued until ready.
- Show progress text ("Loading vision engine… this happens once, then it's cached").

## Don't
- Don't put `<script src="opencv.js">` on the page as well — that loads 11 MB twice and runs
  OpenCV on the main thread.
- Don't rely on `onload` meaning ready; always await `cv`.
