# Netlify: file-based configuration, custom headers, caching

**Sources**
- File-based configuration: https://docs.netlify.com/build/configure-builds/file-based-configuration/
- Custom headers: https://docs.netlify.com/manage/routing/headers/
- Caching overview: https://docs.netlify.com/build/caching/caching-overview/
- MDN Cache-Control: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control
- MDN HTTP caching: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching

> Access note: docs.netlify.com was blocked from the research environment. The Netlify facts below come from search
> results quoting those pages (Dec 2026), not a full read. Re-check the live pages for details.
> MDN was read in full from `mdn/content`.

## netlify.toml
- Build settings under `[build]`: `base`, `publish` (publish directory), `command` (build command, runs in Bash).
  For this app: `publish = "public"`, `command = ""`.
- Header rules are TOML array-of-tables:
  ```toml
  [[headers]]
    for = "/*"
    [headers.values]
      X-Frame-Options = "DENY"
  ```
  `for` is "the path or URL where the headers will be added" (wildcards and placeholders allowed). `values` is "a map of
  values to add to the response headers". Header names are case-insensitive. Multi-value headers use multi-line strings.
- **Scope:** "headers set in the netlify.toml are global for all builds and cannot be scoped for specific branches or
  deploy contexts." The documented workaround is to copy a context-specific `_headers` file during the build.
- **Limitation:** header rules apply only to files Netlify serves from its own storage, not to functions or proxied content.

## `_headers` file (alternative)
Plain text in the publish directory: a path line, then indented `Name: value` lines. `#` starts a comment. Repeating a
header name on separate lines builds a multi-value header.

## Caching defaults (Caching overview)
- Static assets by default: `Cache-Control: public, max-age=0, must-revalidate` for browsers, plus a long CDN lifetime
  (`Netlify-CDN-Cache-Control: public, s-maxage=31536000, must-revalidate`).
- New deploys (atomic) invalidate the CDN cache for that deploy context, so Netlify never serves stale content even when
  a header says it is fresh.
- Netlify staff (forum) recommend cache-busted URLs over overriding Cache-Control broadly.

## MDN: the directives we use
- `max-age=N`: fresh for N seconds. `must-revalidate`: once stale, revalidate before reuse.
- `no-cache` "indicates that the response can be stored in caches, but the response must be validated with the origin
  server before each reuse". It does **not** mean "don't cache" (`no-store` does).
- `immutable` "indicates that the response will not be updated while it's fresh … When you use a cache-busting pattern
  for resources and apply them to a long max-age, you can also add immutable to avoid revalidation."

## Policy for this app (implemented in examples/01)
| Path | Header |
|---|---|
| `/vendor/opencv/*` (version in path) | `Cache-Control: public, max-age=31536000, immutable` |
| `/*.wasm` (only for a split build) | `Content-Type: application/wasm` + immutable |
| everything else | Netlify default (revalidate every load) |
| `/*` | `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (**no CSP here**, D-003) |
| `/`, `/index.html`, and `/how-it-works`, `/resources`, `/reset` each as `x`, `x.html`, `x/` | page CSP (`script-src 'self' 'wasm-unsafe-eval'`, no `'unsafe-eval'`) |
| `/worker.js` only | worker CSP: `script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'; connect-src 'self' data:` |

**Why the CSP is not on `/*` (D-003, `docs/security.md`, root `netlify.toml`):** a worker's policy comes from its own
response. `/*` also matches `/worker.js`, so a page CSP there would stack with the worker CSP, and when several policies are
delivered all are enforced (the strictest wins), which would block opencv.js. Measured with the real opencv.js 4.13.0
(Vera, `tests/fixtures/csp-probe`): `'wasm-unsafe-eval'` alone fails (EvalError, Embind uses `new Function`) and the worker
also needs `connect-src 'self' data:` (opencv.js fetches its embedded `data:` Wasm). Rule design: every CSP rule matches a path no
other CSP rule matches; check with `curl -I` that `/worker.js` has exactly one CSP and that every public HTML page is listed
(`scripts/validate-netlify.py`). Whether Netlify merges, overrides or duplicates two matching rules is UNVERIFIED (no deploy
yet), which is why the rules never overlap.
