---
name: web-security-and-privacy
description: "Security and privacy for a browser-only photo app: nothing leaves the device, Content-Security-Policy that still lets opencv.js Wasm run, same-origin worker, safe file handling, camera hygiene and honest privacy copy. Use when reviewing code, headers or user-facing privacy text."
---

# Web security and privacy

Owner: `privacy-security-reviewer` · Used by: `netlify-deploy-engineer`, `frontend-engineer`

## Promise to users
Photos and palettes **never leave the device**: no uploads, analytics, trackers, third-party
fonts/CDNs or remote logging. Verify by checking DevTools Network after load: zero requests to
other origins, and no requests at all during extraction/saving.

## Content-Security-Policy (starting point — must be tested)
```
default-src 'self';
script-src 'self' 'wasm-unsafe-eval';
worker-src 'self';
img-src 'self' blob: data:;
media-src 'self' blob: mediastream:;
style-src 'self';
connect-src 'self';
object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
```
- `'wasm-unsafe-eval'` lets the embedded Wasm compile.
- UNVERIFIED: the 4.13.0 `opencv.js` contains `new Function` (Emscripten Embind). If the worker
  throws an `EvalError`/CSP violation at startup, `'unsafe-eval'` may be needed for the
  worker's policy — test in Chrome, Firefox and Safari and document the result. A worker's CSP
  comes from the worker script's own response headers; scope looser rules to `/worker.js` only.
- Also send `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy: camera=(self), microphone=(), geolocation=()`.

## Code review checklist
- No `innerHTML` with user-controlled strings (file names!) — use `textContent`.
- Validate file type and size; decode images via `createImageBitmap` only.
- Camera: request only on user action, stop tracks when done, no audio.
- Export files contain only the user's own data; import validates schema before writing.
- Privacy text in the app says plainly: stored only in this browser; clearing site data deletes it.
