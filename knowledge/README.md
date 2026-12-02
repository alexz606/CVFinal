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

## Verification results (`bash knowledge/_tools/verify-all.sh`, 2026-12-02, Node 22, Playwright Chromium)
```
SKIP  opencv-js-expert/* (3) (no opencv.js at public/vendor/opencv/4.13.0/opencv.js)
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
passed: 20  failed: 0  skipped: 1
```
Design and planning examples (Sable 02, Wren 01–03, orchestrator 01–03) are documents, so there is nothing to execute.

## Things verification taught us (now written into the notes)
1. IndexedDB: inside `tx.onerror`, `tx.error` is still `null`. Use `event.target.error`.
2. IndexedDB: awaiting outside work in a transaction gave **`InvalidStateError`** ("transaction has finished"), not
   `TransactionInactiveError`.
3. Wasm: Chromium's exact error for a wrong MIME type is `TypeError: … Incorrect response MIME type. Expected 'application/wasm'.`
4. CSP: `'wasm-unsafe-eval'` allows Wasm but still blocks `new Function` (which opencv.js's Embind glue contains), and a
   worker's CSP comes from the worker script's own response headers.
5. axe-core: a nameless `div role="button"` is `aria-command-name` (not `button-name`), and a clickable `<div>` without a
   role isn't detected at all.
6. QA: sampling a count right after an async action is flaky. Wait for the expected state.
7. Design: dark glass at alpha .70 gave only 5.76:1 over white photos; .80 gives 8.25:1.
8. Team wiring: experts also needed `SendMessage` disabled (otherwise they could message each other), and the
   orchestrator needed `SendMessage` to resume experts.
9. Tooling: `claude plugin validate` 2.1.334 passed an agent file whose YAML doesn't parse. Use `check_team.py` too.

## Open items
1. **Run the three OpenCV.js examples** against the real `opencv.js` 4.13.0 (owner: opencv-js-expert). They pass
   `node --check` and use only functions in the 4.13.0 export list, but executing the downloaded library was blocked by
   the research session's permission policy.
2. **CSP with the real opencv.js worker:** is `'wasm-unsafe-eval'` enough, or is `'unsafe-eval'` needed? (owners:
   privacy-security-reviewer + wasm-expert; reuse privacy example 01).
3. **Netlify:** confirm the 10.96 MB `opencv.js` deploys and is served compressed (netlify-deploy-engineer, post-deploy check).
