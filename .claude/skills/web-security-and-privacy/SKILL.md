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

## Content-Security-Policy (final: D-003, `docs/security.md`, root `netlify.toml`)
**Page** (explicit HTML paths only: `/`, `/index.html`, `/how-it-works(.html|/)`, `/resources(.html|/)`, `/reset(.html|/)`):
```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:;
media-src 'self' blob: mediastream:; style-src 'self'; connect-src 'self';
object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
```
**Worker** (`/worker.js` only; a worker's CSP comes from its own response headers):
```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; connect-src 'self' data:; object-src 'none'; base-uri 'none'
```
- **Measured with the real opencv.js 4.13.0** (Vera, `tests/fixtures/csp-probe`): `'wasm-unsafe-eval'` alone **fails** in the
  worker (`EvalError` at `importScripts`: Embind uses `new Function`), so the worker needs `'unsafe-eval'` too; and it needs
  `connect-src 'self' data:` because opencv.js fetches its embedded `data:` Wasm. The page needs neither.
- **Never put the CSP on `/*`:** it also matches `/worker.js`, which would then get two policies, and all delivered policies
  are enforced. Page CSP on explicit HTML paths, worker CSP on `/worker.js`, shared non-CSP headers on `/*`; every CSP rule
  matches a path no other CSP rule matches. Every new HTML page must be added to the page list (`scripts/validate-netlify.py`).
- The page policy forbids inline `<script>`, inline `<style>` and `style=""` attributes: UI code must use external files
  (JS-set `element.style.x` is fine). Accepted residual risk: `'unsafe-eval'` in the worker only (no DOM, first-party scripts).
- Firefox and Safari behaviour: UNVERIFIED (expect the same). Netlify's behaviour for overlapping rules: UNVERIFIED until deploy.
- Also send `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy: camera=(self), microphone=(), geolocation=()` (on `/*`).

- **No inline styles:** JS sets only custom properties via `setProperty('--swatch', hex)`; everything else is in CSS files.
  Review rule: grep for `style=`, `<style`, `innerHTML` with styles, `cssText` (D-003, `tests/fixtures/csp-probe`).

## Code review checklist
- No `innerHTML` with user-controlled strings (file names!) — use `textContent`.
- Validate file type and size; decode images via `createImageBitmap` only.
- Camera: request only on user action, stop tracks when done, no audio.
- Export files contain only the user's own data; import validates schema before writing.
- Privacy text in the app says plainly: stored only in this browser; clearing site data deletes it.
