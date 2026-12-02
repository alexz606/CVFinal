# Privacy & security worked examples — verified in Chromium

| # | Example | Shows | Result |
|---|---|---|---|
| 01 | `01-csp-wasm-vs-eval/` | same worker code served with 3 different CSP **response headers** (`headers.json`): what blocks Wasm compilation vs `new Function` | ✅ PASS |
| 02 | `02-untrusted-names-and-no-third-party/` | `innerHTML` with a malicious file name runs script, `textContent` doesn't; Resource Timing shows 0 off-origin requests | ✅ PASS |

```bash
node knowledge/_tools/run-in-chromium.mjs knowledge/privacy-security-reviewer/examples/01-csp-wasm-vs-eval
node knowledge/_tools/run-in-chromium.mjs knowledge/privacy-security-reviewer/examples/02-untrusted-names-and-no-third-party
```

## Recorded output (2026-12-02)
```
script-src 'self'                      -> wasm: CompileError     new Function: EvalError
script-src 'self' 'wasm-unsafe-eval'   -> wasm: ok add(2,3)=5    new Function: EvalError
script-src 'self' 'unsafe-eval'        -> wasm: ok add(2,3)=5    new Function: ok 5
---
innerHTML: injected <img> created=true, script ran=true
textContent: injected <img> created=false, script ran=false, shown="cat.jpg<img src=x on…"
resources loaded: 1, off-origin: 0
```
(The `404` in example 02's console is the injected `<img src=x>`, which is expected.)

**Open item for this agent:** repeat example 01 with the real `opencv.js` worker to settle whether `'unsafe-eval'` is needed.
