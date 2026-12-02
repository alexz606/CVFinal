# Content-Security-Policy for an OpenCV.js (Wasm) worker app

**Sources**
- CSP Level 3 spec (`'wasm-unsafe-eval'`, `'unsafe-eval'`): https://w3c.github.io/webappsec-csp/ (source: `w3c/webappsec-csp/index.bs`)
- MDN Content-Security-Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy
- MDN script-src: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src
- MDN worker-src: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/worker-src
- Emscripten Embind (uses runtime code generation): https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html

## Keywords that matter
MDN script-src: "If a page has a CSP header and 'wasm-unsafe-eval' isn't specified in the script-src directive,
WebAssembly is blocked from loading and executing on the page." "'wasm-unsafe-eval' … is more specific than
'unsafe-eval' which permits both compilation (and instantiation) of WebAssembly and, for example, the use of the eval
operation". "If the 'unsafe-eval' source keyword is used, then this overrides any occurrence of 'wasm-unsafe-eval'".
- `'wasm-unsafe-eval'`: allows WebAssembly compilation (`WebAssembly.compile/instantiate`) without allowing JS `eval`.
- `'unsafe-eval'`: allows `eval()`, `new Function()`, string `setTimeout`, and also Wasm compilation.
- `worker-src`: which URLs may be loaded as Worker/SharedWorker/ServiceWorker scripts. It falls back to `child-src`,
  then `script-src`, then `default-src`.
- A dedicated worker loaded from an HTTP(S) URL is governed by the **CSP delivered with the worker script's own
  response**, not the page's policy. **Verified** (example 01): three worker URLs with three different headers behaved
  differently under the same page.

## Verified matrix (Chromium, example 01)
| Worker policy | `WebAssembly.instantiate` | `new Function` |
|---|---|---|
| `script-src 'self'` | `CompileError` (blocked) | `EvalError` (blocked) |
| `script-src 'self' 'wasm-unsafe-eval'` | ✅ | `EvalError` (blocked) |
| `script-src 'self' 'unsafe-eval'` | ✅ | ✅ |

## What this means for opencv.js 4.13.0 (answered: measured with the real file)
Vera, `tests/fixtures/csp-probe`, Chromium, real opencv.js 4.13.0, policy on the **worker's own response** (`docs/security.md` §1):

| Worker response `script-src` | Result |
|---|---|
| none (control) | works |
| `'self' 'wasm-unsafe-eval'` | **fails at `importScripts`**: `EvalError: Evaluating a string as JavaScript violates … 'unsafe-eval' is not an allowed source` |
| `'self' 'wasm-unsafe-eval' 'unsafe-eval'`, `connect-src 'self'` | works, but a CSP violation `connect-src blocked data` is reported (opencv.js fetches its embedded `data:` Wasm and falls back) |
| same + `connect-src 'self' data:` | works, no violations |

So the opencv.js worker needs **`'wasm-unsafe-eval'` and `'unsafe-eval'`** (Embind's `new Function` runs while loading) **and
`connect-src 'self' data:`**. The page needs neither: **the page CSP has no `'unsafe-eval'`** and `connect-src 'self'`.
Firefox and Safari: UNVERIFIED (expect the same, it is spec behaviour).

**D-003 deployment rule:** the page CSP goes on explicit HTML paths only (`/`, `/index.html`, `/how-it-works(.html|/)`,
`/resources(.html|/)`, `/reset(.html|/)`), the worker CSP only on `/worker.js`, and no CSP on `/*`; otherwise `/worker.js`
receives two policies, and all delivered policies are enforced. Accepted residual risk: `'unsafe-eval'` in the worker only
(no DOM, first-party same-origin scripts, `connect-src` has no network host, `data:` cannot send anything out).
Page CSP also forbids inline script, inline `<style>` and `style=""` attributes (JS-set `element.style.x` is allowed).

## Baseline page policy
```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:;
media-src 'self' blob: mediastream:; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none';
frame-ancestors 'none'; form-action 'none'
```
