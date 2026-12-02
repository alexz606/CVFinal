# QA worked examples — Playwright + node:test, verified

`fixture-app/` is a miniature of the real architecture: a worker that `importScripts` an "engine" (stand-in for
opencv.js) and posts `ready`/`fatal`, a status line, a **Try again** button, and an IndexedDB-backed library list.

| # | Test | Proves | Result |
|---|---|---|---|
| 01 | `01-persistence-across-reload.test.mjs` | save 2 palettes → reload → still 2; a new browser context (fresh profile) starts empty | ✅ pass (3/3 runs) |
| 02 | `02-engine-failure-and-retry.test.mjs` | block `engine.js` with `context.route(...).abort()` → "Couldn't start the color engine." + Try again → unroute → Retry → Ready | ✅ pass (3/3 runs) |

```bash
cd knowledge/qa-test-engineer/examples && node --test *.test.mjs
```
Recorded (2026-12-02): `# pass 2 # fail 0` on three consecutive runs. Failure reason captured by test 02:
`NetworkError: Failed to execute 'importScripts' on 'WorkerGlobalScope': The script at 'http://localhost:…/engine.js' failed to load.`

## Lesson from verification
Test 01 failed on its first run (`1 !== 2`). The count was sampled immediately after an async save. The fix is to wait
for the expected state (`library.nth(1).waitFor()`) before asserting. Playwright Test's `expect(...).toHaveCount(2)`
does this automatically.
