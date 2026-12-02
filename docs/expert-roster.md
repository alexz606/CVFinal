# Expert Roster — Color Palette Extractor

The team of agents that will design, build, test and deploy the app.

**Fixed decisions:** everything runs in the browser and ships to Netlify as a static site. There are
no servers and no API keys. OpenCV.js does the computer vision, WebAssembly makes it fast, all of it
runs in a Web Worker, and IndexedDB keeps the scan library (photos + palettes).
Research context for every agent: [`docs/README.md`](README.md) and files 01–05.

**Implemented as Claude Code project subagents** in `.claude/agents/` (13 files). The 26 skills are in
`.claude/skills/<skill>/SKILL.md`, and each agent preloads its skills through `skills:`. How the team runs is described in [`CLAUDE.md`](../CLAUDE.md).

---

## 1. The team

13 agents: 7 required (★) + 6 supporting roles that a browser-only app actually needs.

| # | Agent id | Persona | One-line job |
|---|---|---|---|
| 1 ★ | `orchestrator` | — | Runs the team: splits the work into tasks, assigns owners, settles conflicts, enforces the fixed decisions, and signs off each phase gate. |
| 2 ★ | `meta-agent` | — | Designs and maintains the agents themselves (prompts, skills, handoff contracts) and improves them after each phase based on what went wrong. |
| 3 ★ | `opencv-js-expert` | — | Owns the vision pipeline in the worker: pixels → `cv.Mat` → blur/resize/Lab → `cv.kmeans` → palette, plus the optional crop-to-subject step. |
| 4 ★ | `wasm-expert` | — | Owns loading opencv.js and knowing it is ready, the worker runtime, Wasm heap/memory discipline, performance budgets, and recovery from stuck workers. |
| 5 ★ | `indexeddb-expert` | — | Owns the library database: schema, versions and migrations, transactions, Blob storage, quota/persistence, export, and the "blocked upgrade" path. |
| 6 ★ | `ui-designer-apple-liquid-glass` | **Sable** | Owns the visual language: Apple-style Liquid Glass surfaces, typography, palette swatch cards, motion, light/dark themes, and the design tokens. |
| 7 ★ | `ux-designer-apple-hig` | **Wren** | Owns the flows and states following Apple's Human Interface Guidelines: upload/camera capture, processing, library, errors, empty and permission states. |
| 8 | `frontend-engineer` | — | Builds the static app shell (HTML/CSS/ES modules, no backend): camera and file input, canvas/thumbnails, the worker client, and wiring UI ↔ worker ↔ DB. |
| 9 | `color-science-expert` | — | Makes the palettes *good*: color space choice (Lab vs RGB), K and sampling, merging near-duplicate swatches, ordering, HEX/RGB/HSL output, and contrast for labels. |
| 10 | `accessibility-expert` | — | Makes the app usable by everyone: WCAG 2.2 AA, keyboard and VoiceOver/screen-reader support, swatch text contrast, reduced motion/transparency, color names for color-blind users. |
| 11 | `qa-test-engineer` | — | Proves it works: unit tests for pure logic, Playwright browser tests (upload → palette → refresh → still there), memory-leak and hang tests, and a cross-browser check. |
| 12 | `netlify-deploy-engineer` | — | Ships it: `netlify.toml`/`_headers`, opencv.js hosting, caching/MIME, deploy previews, the production deploy and the post-deploy checklist. |
| 13 | `privacy-security-reviewer` | — | Keeps "nothing leaves the device" true: camera permission handling, Content-Security-Policy, no third-party requests, safe handling of uploaded files, honest privacy copy. |

### Roles deliberately left out (not needed for a static, browser-only app)
Backend/API engineer, database administrator (server DB), DevOps/Kubernetes/cloud infra, auth/identity,
ML training/MLOps, and secrets management. There is no server, no account system, no model training
and no API keys. Netlify's static hosting covers infrastructure, and the `netlify-deploy-engineer` owns it.

---

## 2. Skills catalog — what each skill is and which agents share it

**Owner** = accountable for the skill's output. **Also uses** = needs working knowledge to review or integrate.

| # | Skill | What it covers | Owner | Also uses |
|---|---|---|---|---|
| S1 | `research-grounding` | Read `docs/01–05` and the official docs first; cite sources; flag anything unverified | `orchestrator` | **all agents** |
| S2 | `task-planning-and-handoffs` | Break work into tasks, define inputs/outputs, phase gates, resolve conflicts | `orchestrator` | `meta-agent` |
| S3 | `agent-design-and-prompting` | Write and tune agent prompts, skill files and handoff contracts; run retrospectives | `meta-agent` | `orchestrator` |
| S4 | `git-workflow` | Branches, small commits, PR descriptions, pushing to `main` only via the orchestrator | `orchestrator` | `meta-agent`, `netlify-deploy-engineer`, `qa-test-engineer`, `frontend-engineer` |
| S5 | `opencv-js-api` | `cv.Mat` types, `matFromImageData`, `cvtColor`, `GaussianBlur`, `resize`, `imshow` (main thread only) | `opencv-js-expert` | `wasm-expert`, `color-science-expert`, `qa-test-engineer` |
| S6 | `kmeans-palette-extraction` | N×3 `CV_32F` samples, `cv.kmeans` K/criteria/attempts/`KMEANS_PP_CENTERS`, counting each color's share | `opencv-js-expert` | `color-science-expert` |
| S7 | `subject-crop-pipeline` | Optional crop-to-subject: `Canny`/`adaptiveThreshold` → `findContours` → `approxPolyDP` (4 corners) → `getPerspectiveTransform` → `warpPerspective` | `opencv-js-expert` | `ux-designer-apple-hig` (crop-confirm UX) |
| S8 | `color-science` | Lab/RGB/HSL, OpenCV 8-bit Lab scaling, ΔE merging of near-duplicates, palette ordering, color naming | `color-science-expert` | `opencv-js-expert`, `ui-designer-apple-liquid-glass`, `accessibility-expert` |
| S9 | `mat-memory-discipline` | `delete()` every `Mat`/`MatVector` in `finally`, re-read heap views after allocating, check that heap usage returns to baseline | `wasm-expert` | `opencv-js-expert`, `qa-test-engineer` |
| S10 | `wasm-loading-and-readiness` | Self-hosted single-file opencv.js, `await cv` (Promise in 4.13.0), ready/fatal messages, load timeout + retry | `wasm-expert` | `opencv-js-expert`, `frontend-engineer`, `netlify-deploy-engineer` |
| S11 | `web-worker-architecture` | Classic worker + `importScripts`, message protocol with job ids, transferring `ImageBitmap`/`ArrayBuffer`, `OffscreenCanvas`, watchdog → `terminate()` + respawn | `wasm-expert` | `frontend-engineer`, `opencv-js-expert`, `qa-test-engineer` |
| S12 | `performance-profiling` | Budgets (time-to-ready, ms per extraction, heap MB), downscale strategy, DevTools Performance/Memory | `wasm-expert` | `opencv-js-expert`, `qa-test-engineer`, `frontend-engineer` |
| S13 | `indexeddb-schema-and-migrations` | Stores/indexes, `upgradeneeded` by `oldVersion`, `blocked`/`versionchange`/`VersionError` | `indexeddb-expert` | `qa-test-engineer` |
| S14 | `indexeddb-transactions-and-blobs` | One atomic `readwrite` transaction per save, auto-commit rule (no outside `await`), Blobs + thumbnails, object URLs | `indexeddb-expert` | `frontend-engineer` |
| S15 | `storage-quota-and-persistence` | `navigator.storage.estimate()`/`persist()`, `QuotaExceededError`, eviction, export/import of the library | `indexeddb-expert` | `ux-designer-apple-hig`, `privacy-security-reviewer` |
| S16 | `image-io-and-camera` | File input, `getUserMedia` (HTTPS only, permission errors), video frame → `canvas.toBlob`, `createImageBitmap` resize/orientation | `frontend-engineer` | `opencv-js-expert`, `ux-designer-apple-hig`, `privacy-security-reviewer` |
| S17 | `static-web-frontend` | Semantic HTML, modern CSS, ES modules, no framework/build step required, progressive enhancement | `frontend-engineer` | `ui-designer-apple-liquid-glass`, `accessibility-expert` |
| S18 | `liquid-glass-visual-design` | Translucent material layers, `backdrop-filter` with fallbacks, depth, typography, swatch cards, motion, design tokens | `ui-designer-apple-liquid-glass` | `frontend-engineer` |
| S19 | `apple-hig-interaction-design` | HIG patterns: clear primary action, sheets, feedback/progress, permission priming, empty/error states, gestures, touch targets | `ux-designer-apple-hig` | `ui-designer-apple-liquid-glass`, `accessibility-expert`, `frontend-engineer` |
| S20 | `error-and-recovery-ux` | User-facing states for engine loading/failed, job timeout, blocked upgrade, quota full, camera denied | `ux-designer-apple-hig` | `wasm-expert`, `indexeddb-expert`, `frontend-engineer` |
| S21 | `accessibility-wcag` | WCAG 2.2 AA, focus order, ARIA live regions for progress, contrast on any swatch color, `prefers-reduced-motion`/`prefers-reduced-transparency` | `accessibility-expert` | `ui-designer-apple-liquid-glass`, `ux-designer-apple-hig`, `frontend-engineer`, `qa-test-engineer` |
| S22 | `browser-test-automation` | Unit tests (pure JS), Playwright E2E incl. reload-persistence, fake camera, leak/hang tests, Chrome + Firefox + Safari/WebKit runs | `qa-test-engineer` | `frontend-engineer` |
| S23 | `chrome-devtools-debugging` | Application → IndexedDB/Storage/Clear site data, worker threads, Network, Memory; writing the user troubleshooting guide | `qa-test-engineer` | `wasm-expert`, `indexeddb-expert`, `netlify-deploy-engineer`, `frontend-engineer` |
| S24 | `netlify-static-hosting` | Publish dir, `netlify.toml`/`_headers`, deploy previews (different origin = empty library), production deploys, rollback | `netlify-deploy-engineer` | `orchestrator` |
| S25 | `http-caching-and-mime` | `immutable` only on versioned vendor paths, default revalidation for app files, `application/wasm`, compression checks | `netlify-deploy-engineer` | `wasm-expert` |
| S26 | `web-security-and-privacy` | CSP (`script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self'`), no third-party calls, same-origin worker, no data leaving the device | `privacy-security-reviewer` | `netlify-deploy-engineer`, `frontend-engineer` |

---

## 3. Skill matrix (● owner · ○ also uses)

Column key: **Orc** orchestrator · **Meta** meta-agent · **CV** opencv-js-expert · **Wasm** wasm-expert ·
**IDB** indexeddb-expert · **Sable** ui-designer-apple-liquid-glass · **Wren** ux-designer-apple-hig ·
**FE** frontend-engineer · **Color** color-science-expert · **A11y** accessibility-expert ·
**QA** qa-test-engineer · **Ntl** netlify-deploy-engineer · **Priv** privacy-security-reviewer

| Skill | Orc | Meta | CV | Wasm | IDB | Sable | Wren | FE | Color | A11y | QA | Ntl | Priv |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| S1 research-grounding | ● | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| S2 task-planning-and-handoffs | ● | ○ | | | | | | | | | | | |
| S3 agent-design-and-prompting | ○ | ● | | | | | | | | | | | |
| S4 git-workflow | ● | ○ | | | | | | ○ | | | ○ | ○ | |
| S5 opencv-js-api | | | ● | ○ | | | | | ○ | | ○ | | |
| S6 kmeans-palette-extraction | | | ● | | | | | | ○ | | | | |
| S7 subject-crop-pipeline | | | ● | | | | ○ | | | | | | |
| S8 color-science | | | ○ | | | ○ | | | ● | ○ | | | |
| S9 mat-memory-discipline | | | ○ | ● | | | | | | | ○ | | |
| S10 wasm-loading-and-readiness | | | ○ | ● | | | | ○ | | | | ○ | |
| S11 web-worker-architecture | | | ○ | ● | | | | ○ | | | ○ | | |
| S12 performance-profiling | | | ○ | ● | | | | ○ | | | ○ | | |
| S13 indexeddb-schema-and-migrations | | | | | ● | | | | | | ○ | | |
| S14 indexeddb-transactions-and-blobs | | | | | ● | | | ○ | | | | | |
| S15 storage-quota-and-persistence | | | | | ● | | ○ | | | | | | ○ |
| S16 image-io-and-camera | | | ○ | | | | ○ | ● | | | | | ○ |
| S17 static-web-frontend | | | | | | ○ | | ● | | ○ | | | |
| S18 liquid-glass-visual-design | | | | | | ● | | ○ | | | | | |
| S19 apple-hig-interaction-design | | | | | | ○ | ● | ○ | | ○ | | | |
| S20 error-and-recovery-ux | | | | ○ | ○ | | ● | ○ | | | | | |
| S21 accessibility-wcag | | | | | | ○ | ○ | ○ | | ● | ○ | | |
| S22 browser-test-automation | | | | | | | | ○ | | | ● | | |
| S23 chrome-devtools-debugging | | | | ○ | ○ | | | ○ | | | ● | ○ | |
| S24 netlify-static-hosting | ○ | | | | | | | | | | | ● | |
| S25 http-caching-and-mime | | | | ○ | | | | | | | | ● | |
| S26 web-security-and-privacy | | | | | | | | ○ | | | | ○ | ● |

**Shared skills, at a glance**
- **Most shared:** S1 research-grounding (all 13), S21 accessibility (5), S10/S11/S12 Wasm + worker skills (4–5 each), S23 DevTools debugging (5).
- **Pairs that must work closely:** CV ↔ Wasm (Mat memory, worker), CV ↔ Color (k-means quality),
  Sable ↔ Wren ↔ A11y (glass visuals vs. HIG vs. contrast/reduced transparency),
  IDB ↔ FE (transactions/Blobs), Ntl ↔ Wasm (hosting a 10.96 MB opencv.js, caching).

---

## 4. Who leads each phase

| Phase | Lead | Core contributors | Exit gate (signed off by `orchestrator`) |
|---|---|---|---|
| 0. Team setup | `meta-agent` | `orchestrator` | Agent prompts + skill files + handoff contracts written |
| 1. Design | `ux-designer-apple-hig` (Wren) | Sable, `accessibility-expert`, `color-science-expert` | Flows, all states (loading/error/empty/permission), tokens, swatch card spec approved |
| 2. Build | `orchestrator` | `frontend-engineer`, `wasm-expert`, `opencv-js-expert`, `indexeddb-expert`, `color-science-expert` | Upload/camera → palette → saved → visible after refresh, all in the browser |
| 3. Test | `qa-test-engineer` | `accessibility-expert`, `privacy-security-reviewer`, `wasm-expert` | E2E green, no Mat leak, hang/timeout paths tested, WCAG AA, CSP passes, no network calls after load |
| 4. Deploy | `netlify-deploy-engineer` | `wasm-expert`, `qa-test-engineer` | Production URL passes the doc-04 post-deploy checklist |
| 5. Retro | `meta-agent` | all | Agent prompts/skills updated from lessons learned |
