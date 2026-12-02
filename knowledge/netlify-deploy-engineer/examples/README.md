# Netlify worked examples — verified locally

| # | Example | Shows | Result |
|---|---|---|---|
| 01 | `01-netlify-toml/netlify.toml` + `validate_netlify_toml.py` | the project's config (publish `public`, no build, versioned immutable vendor cache, `.wasm` MIME, security headers) and a linter for the hosting policy | ✅ good file: OK · deliberately bad file: 4 problems found, exit 1 |
| 02 | `02-post-deploy-check/post-deploy-check.mjs` | header checks to run against a deploy preview or production URL; `--self-test` serves the real netlify.toml rules locally to prove the checker | ✅ ALL CHECKS PASSED (self-test) |

```bash
python3 knowledge/netlify-deploy-engineer/examples/01-netlify-toml/validate_netlify_toml.py
node knowledge/netlify-deploy-engineer/examples/02-post-deploy-check/post-deploy-check.mjs --self-test
node knowledge/netlify-deploy-engineer/examples/02-post-deploy-check/post-deploy-check.mjs https://<your-site>.netlify.app
```

## Recorded output (2026-12-02)
```
.../netlify.toml: 3 header rules, publish='public'
OK
bad.toml: ERROR build.publish must be "public" · build.command must be empty · /*: immutable caching only for
versioned vendor paths · missing Content-Security-Policy → FAILED (4 problems)
---
self-test against local server applying 3 netlify.toml rules
PASS /vendor/opencv/4.13.0/opencv.js cache-control: public, max-age=31536000, immutable
PASS /index.html cache-control: (missing)
PASS /index.html content-security-policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; …
PASS /index.html x-content-type-options: nosniff
PASS /worker.js content-security-policy: …
ALL CHECKS PASSED
```
Not verified here: a real Netlify deploy (no account or network access to Netlify from the research environment). The
self-test server copies Netlify's path matching only for the patterns used here (exact, trailing `*`, `/*.ext`).
