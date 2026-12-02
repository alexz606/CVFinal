# Netlify worked examples — verified locally

| # | Example | Shows | Result |
|---|---|---|---|
| 01 | `01-netlify-toml/netlify.toml` + `validate_netlify_toml.py` | the project's config per **D-003** (publish `public`, no build, versioned immutable vendor cache, `.wasm` MIME, shared headers on `/*` without CSP, page CSP on explicit HTML paths, worker CSP with `'unsafe-eval'` + `connect-src 'self' data:` on `/worker.js` only) and a linter for it | ✅ good file: OK (also OK on the repo's real `netlify.toml`) · CSP on `/*` added: 4 problems, exit 1 |
| 02 | `02-post-deploy-check/post-deploy-check.mjs` | header checks to run against a deploy preview or production URL; `--self-test` serves the real netlify.toml rules locally to prove the checker | ✅ ALL CHECKS PASSED (self-test; the worker check now expects `'unsafe-eval'`, `connect-src 'self' data:` and exactly one CSP) |

```bash
python3 knowledge/netlify-deploy-engineer/examples/01-netlify-toml/validate_netlify_toml.py
node knowledge/netlify-deploy-engineer/examples/02-post-deploy-check/post-deploy-check.mjs --self-test
node knowledge/netlify-deploy-engineer/examples/02-post-deploy-check/post-deploy-check.mjs https://<your-site>.netlify.app
```

## Recorded output (re-run after D-003)
```
.../01-netlify-toml/netlify.toml: 6 header rules, publish='public'
OK
bad.toml (CSP added to /*): ERROR no CSP on /*: it would reach /worker.js (D-003) · "/", "/index.html", "/worker.js" each
matched by 2 CSP rules (must be exactly 1) → FAILED (4 problems), exit 1
netlify.toml (the repo's real file): 20 header rules, publish='public' → OK
---
self-test against local server applying 6 netlify.toml rules
PASS /vendor/opencv/4.13.0/opencv.js cache-control: public, max-age=31536000, immutable
PASS /index.html cache-control: (missing)
PASS /index.html content-security-policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; …  (no 'unsafe-eval')
PASS /index.html x-content-type-options: nosniff
PASS /worker.js content-security-policy: … 'wasm-unsafe-eval' 'unsafe-eval'; connect-src 'self' data:; …   (one policy)
ALL CHECKS PASSED
```
The first version of these examples put the page CSP on `/*` and expected `worker-src 'self'` in the `/worker.js` response.
That was wrong: `/*` also matches `/worker.js`, which then gets two policies, and the worker needs its own, looser policy
(measured with the real opencv.js, Vera, `tests/fixtures/csp-probe`). Fixed by D-003.
Not verified here: a real Netlify deploy (no account or network access to Netlify from the research environment). The
self-test server copies Netlify's path matching only for the patterns used here (exact, trailing `*`, `/*.ext`).
