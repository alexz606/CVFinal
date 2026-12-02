# Agent knowledge base

One folder per agent in `.claude/agents/`. Each agent's **Before you answer** section tells it to read every file in its
folder first and to prefer this knowledge over memory.

```
knowledge/<agent-name>/
  docs/       reference notes taken from the official documentation, each with its source link(s)
  examples/   2–3 small worked examples of what good looks like + README (how to run, recorded results)
knowledge/_tools/
  run-in-chromium.mjs   serves an example on http://localhost and runs it in Playwright Chromium
                        (flags: --fake-camera, --reduced-motion, --dark; per-example headers.json; /__axe.min.js hook)
  verify-all.sh         re-runs every runnable example
```

## Index
| Agent | docs/ (official sources) | examples/ |
|---|---|---|
| `orchestrator` | Claude Code subagents (parallel, chaining, resume, limits); team contracts and gates | parallel build plan · routing a handoff · decision record |
| `meta-agent` | Claude Code subagent file format; skill file format | valid vs. invalid agent/skill files · team consistency checker |
| `opencv-js-expert` | docs.opencv.org 4.13.0: loading/readiness, cv.Mat + delete(), cvtColor/GaussianBlur/Canny/adaptiveThreshold/resize/perspective warp, contours, kmeans | load + Mat lifecycle · k-means palette · crop to subject (Canny → contours → approxPolyDP → warp) + adaptiveThreshold |
| `wasm-expert` | webassembly.org + MDN: concepts, JS API (instantiateStreaming, `application/wasm`, Memory), Web Workers | module/instance/memory · streaming + MIME · worker transfer + watchdog |
| `indexeddb-expert` | MDN: open/versions/upgradeneeded/blocked/versionchange; stores, indexes, transactions, Blobs; quotas; Chrome DevTools IndexedDB page | schema + Blob round trip · blocked upgrade · auto-commit trap |
| `ui-designer-apple-liquid-glass` (Sable) | Apple HIG: Materials (Liquid Glass), Color, Dark Mode, Typography, Motion, Accessibility; MDN backdrop-filter / reduced transparency | glass tokens + fallbacks with contrast check · palette card spec |
| `ux-designer-apple-hig` (Wren) | Apple HIG: Feedback, Loading, Progress, Launching, Privacy, Onboarding, Alerts, Sheets, Buttons, Writing, Layout | add-photo flow spec · camera permission priming · error/storage copy deck |
| `frontend-engineer` | MDN: file input, createImageBitmap, toBlob/convertToBlob, object URLs, getUserMedia; ES modules, dialog, workers | image input + resize · camera capture |
| `color-science-expert` | OpenCV Lab conversion (8-bit scaling); WCAG relative luminance + contrast | Lab/ΔE tests · contrast/merge/format tests |
| `accessibility-expert` | WCAG 2.2 Understanding (1.4.1, 1.4.3, 1.4.10, 1.4.11, 2.1.1, 2.4.7, 2.5.8, 4.1.3); MDN live regions; axe-core + Playwright a11y | accessible swatches checked with axe · dialog focus + reduced motion |
| `qa-test-engineer` | Playwright (library, assertions, emulation, network, browsers); Chrome DevTools diagnosis | persistence across reload · engine failure + retry |
| `netlify-deploy-engineer` | Netlify file-based config, headers, caching; Netlify CLI deploy; MDN Cache-Control | netlify.toml + policy linter · post-deploy header check |
| `privacy-security-reviewer` | CSP Level 3 + MDN CSP (wasm-unsafe-eval, worker-src); secure context, Permissions-Policy, nosniff | CSP: Wasm vs eval in a worker · untrusted names + no third-party requests |

## How the sources were read (Dec 2026)
- **Read in full from the official source repositories:** docs.opencv.org pages (opencv/opencv tag 4.13.0), MDN
  (mdn/content), developer.chrome.com DevTools pages (GoogleChrome/developer.chrome.com, an archived repo, so UI labels
  may have changed), webassembly.org (WebAssembly/website), W3C WCAG (w3c/wcag), CSP spec (w3c/webappsec-csp),
  Playwright docs (microsoft/playwright), Emscripten docs, axe-core README, Netlify CLI docs (netlify/cli).
- **Read in full from the live site:** Apple HIG (developer.apple.com JSON data), Claude Code docs (code.claude.com markdown).
- **Search results only:** docs.netlify.com (blocked from the research environment). Those notes say so.

## Verification results (`AXE_JS=<axe-core/axe.min.js> bash knowledge/_tools/verify-all.sh`, 2026-12-02, Node 22, Playwright Chromium)
```
PASS  opencv-js-expert/01-load-and-mat-lifecycle/load-and-mat.js      (Chromium classic worker, run.html)
PASS  opencv-js-expert/02-kmeans-palette/kmeans-palette.js
PASS  opencv-js-expert/03-crop-to-subject/crop-to-subject.js
PASS  wasm-expert/01-module-instance-memory
PASS  wasm-expert/02-streaming-and-mime
PASS  wasm-expert/03-worker-transfer-watchdog
PASS  indexeddb-expert/01-open-upgrade-blob-roundtrip
PASS  indexeddb-expert/02-blocked-upgrade-and-versionchange
PASS  indexeddb-expert/03-transaction-autocommit-trap
PASS  frontend-engineer/01-image-input-and-resize
PASS  frontend-engineer/02-camera-capture
PASS  color-science-expert/01+02 (node --test)
PASS  accessibility-expert/01-accessible-swatches-axe
PASS  accessibility-expert/02-dialog (normal)
PASS  accessibility-expert/02-dialog (reduced motion)
PASS  ui-designer/01-glass (light)
PASS  ui-designer/01-glass (dark)
PASS  qa-test-engineer/01+02 (node --test)
PASS  privacy-security-reviewer/01-csp-wasm-vs-eval
PASS  privacy-security-reviewer/02-untrusted-names
PASS  netlify-deploy-engineer/01-validate-toml
PASS  netlify-deploy-engineer/02-post-deploy-check --self-test
PASS  meta-agent/02-team-consistency-check
----
passed: 23  failed: 0  skipped: 0
```
The three OpenCV examples now run in Chromium through `run-in-chromium.mjs . "knowledge/opencv-js-expert/examples/run.html?ex=<file>"`
(not with `node`: running opencv.js under `node` was blocked by the session policy, and the app runs it in a worker anyway). If
`public/vendor/opencv/4.13.0/opencv.js` is missing, `verify-all.sh` now **fails** instead of skipping.
Design and planning examples (Sable 02, Wren 01–03, orchestrator 01–03) are documents, so there is nothing to execute.

## Things verification taught us (now written into the notes)
1. IndexedDB: inside `tx.onerror`, `tx.error` is still `null`. Use `event.target.error`.
2. IndexedDB: awaiting outside work in a transaction gave **`InvalidStateError`** ("transaction has finished"), not
   `TransactionInactiveError`.
3. Wasm: Chromium's exact error for a wrong MIME type is `TypeError: … Incorrect response MIME type. Expected 'application/wasm'.`
4. CSP: `'wasm-unsafe-eval'` allows Wasm but still blocks `new Function` (which opencv.js's Embind glue contains), and a
   worker's CSP comes from the worker script's own response headers. **Measured with the real opencv.js (D-003):** the worker needs
   `'unsafe-eval'` and `connect-src 'self' data:`; the page needs neither; the page CSP goes on explicit HTML paths and the worker
   CSP only on `/worker.js`, never on `/*`.
5. axe-core: a nameless `div role="button"` is `aria-command-name` (not `button-name`), and a clickable `<div>` without a
   role isn't detected at all.
6. QA: sampling a count right after an async action is flaky. Wait for the expected state.
7. Design: dark glass at alpha .70 gave only 5.76:1 over white photos; .80 gives 8.25:1 for `--ink` but `--ink-2` on a fill was only 4.2:1, so the final token is **.84** (rendered-pixel checks are stricter than composite maths).
8. Team wiring: experts also needed `SendMessage` disabled (otherwise they could message each other), and the
   orchestrator needed `SendMessage` to resume experts.
9. Tooling: `claude plugin validate` 2.1.334 passed an agent file whose YAML doesn't parse. Use `check_team.py` too.
10. **opencv.js `cv` is a thenable Module, not a Promise** (D-002): `(cv instanceof Promise) ? await cv : cv` uses `cv` before init
    and `await cv` never settles. Use `cv.Mat` if present, else `new Promise(r => cv.then(m => { delete m.then; r(m); }))`.
11. K-means in true CIELAB floats (not 8-bit Lab), fixed seed `0x5eed`, K capped at the distinct colours, `minShare` 0.01 and
    `mergeDeltaE` 8 in `color.js` (D-004, Iris's review).
12. One allocation that needs the Wasm heap past 1 GiB kills the tab with no catchable error; clamp sizes first and recycle the
    worker above 512 MiB (D-008 A1). A C++ OOM throws a bare number.
13. Label contrast: black/white worst case is 4.61:1 at grey 117 and 4.58:1 at rgb(75,125,135) over all colours, not "5.3 mid-grey".
14. Design maths vs pixels: composite contrast maths misses blur bleed and fills; rendered-pixel checks are stricter (dark glass
    alpha .84, `--ink-2` #d1d1d6).
15. Real quota test: CDP `Storage.overrideQuotaForOrigin` with `quotaSize` in bytes (50_000) + a 20 MB write gives a real
    `QuotaExceededError` (Tess).
16. Process: the orchestrator may run without the `Agent` tool; the main session then spawns experts from its delegations and
    returns the reports (D-000).

## Open items
1. ~~Run the three OpenCV.js examples~~ **Done**: all PASS in Chromium (see `opencv-js-expert/examples/README.md`).
2. ~~CSP with the real opencv.js worker~~ **Answered**: `'wasm-unsafe-eval'` is not enough; the worker needs `'unsafe-eval'` and
   `connect-src 'self' data:` (Vera, D-003). Firefox and Safari: UNVERIFIED.
3. **Netlify:** confirm the 10.96 MB `opencv.js` deploys and is served compressed, and how Netlify treats overlapping header rules
   (netlify-deploy-engineer, post-deploy check). UNVERIFIED until a real deploy.
4. **Real quota test** (`tests/e2e/db.test.mjs`) skips itself if a Chromium build ignores the CDP override; Firefox and Safari quota
   behaviour UNVERIFIED.
5. `maxSide` clamp: D-008 A1 says 1024, `public/worker.js` clamps 512 (and `k` ≤ 16) after the palette review; notes cite both.
