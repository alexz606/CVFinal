---
name: http-caching-and-mime
description: "HTTP caching and content types for this static app on Netlify: immutable long-lived caching only for versioned vendor paths, default revalidation for app files, application/wasm for split builds, verifying compression. Use when setting headers or debugging stale or slow loads."
---

# HTTP caching and MIME

Owner: `netlify-deploy-engineer` · Used by: `wasm-expert`

## Policy
| Path | Cache-Control | Why |
|---|---|---|
| `/vendor/opencv/<version>/*` | `public, max-age=31536000, immutable` | URL changes when version changes |
| `/*.wasm` (only if split build) | same + `Content-Type: application/wasm` | `instantiateStreaming` rejects other MIME types |
| `index.html`, `js/*`, `worker.js`, `styles/*` | Netlify default `public, max-age=0, must-revalidate` | deploys show up immediately |
| fingerprinted files (`app.3f9a1c.js`, if introduced) | immutable | hash changes on content change |

- Netlify's default + atomic deploys handle invalidation; Netlify staff advise not overriding
  Cache-Control except for cache-busted URLs.
- `no-cache` = store but revalidate; `no-store` = don't store.
- Compression is automatic on Netlify (forum); don't upload `.br`/`.gz` files.

## Verify
```bash
curl -sI -H 'Accept-Encoding: br, gzip' https://SITE.netlify.app/vendor/opencv/4.13.0/opencv.js
```
Expect `content-type: application/javascript`, a `content-encoding`, and the cache header.
DevTools Network: second load shows "(disk cache)" for opencv.js.

## Rules from the build (D-003; evidence `docs/security.md`, `tests/fixtures/csp-probe`, root `netlify.toml`)
- The opencv.js worker needs `'wasm-unsafe-eval'` **and** `'unsafe-eval'` and `connect-src 'self' data:`; the page needs neither.
- Page CSP only on explicit HTML paths; worker CSP only on `/worker.js`; never a CSP on `/*`.
- No inline `<script>`, `<style>` or `style=""`: **JS may set only CSS custom properties** with `el.style.setProperty('--x', v)`
  (verified allowed under `style-src 'self'`); all other styling lives in `styles/*.css`.
- Cache-Control and CSP rules must not overlap on one path: one rule per header per file; check with `curl -I` after deploy and with `scripts/validate-netlify.py` (authoritative).
