# CLAUDE.md — Color Palette Extractor (CV final project)

## The product
A browser-only **Color Palette Extractor**. The user uploads a photo or takes one with the webcam.
OpenCV.js finds the dominant colors with **k-means** and the app shows the palette. Every photo and
its palette is saved in a library that survives page refreshes.

**Fixed decisions (do not reopen):**
- Everything runs in the browser and is deployed on **Netlify as a static site**: no servers,
  no backend functions, no API keys, no accounts.
- **OpenCV.js 4.13.0** (OpenCV compiled to WebAssembly), self-hosted at
  `public/vendor/opencv/4.13.0/opencv.js`, does the computer vision.
- All OpenCV work runs in **one Web Worker**, so the page never freezes.
- **IndexedDB** (`palette-library`) stores the photo Blobs, palettes, settings and history.

Research lives in `docs/` (start with `docs/README.md`). The team design is `docs/expert-roster.md`.

## The team
13 project subagents in `.claude/agents/`. Each one preloads its skills from `.claude/skills/`
through the `skills:` field.

| Agent | Name | Model | Role |
|---|---|---|---|
| `orchestrator` | **Juno** | opus | Runs the team: plans, delegates, routes handoffs, decides, signs off phase gates, pushes to `main` |
| `meta-agent` | **Sage** | sonnet | Builds and maintains the agents, skills and knowledge; runs retrospectives |
| `opencv-js-expert` | **Remy** | opus | Vision pipeline in the worker: `cv.kmeans` palette, optional crop to subject |
| `wasm-expert` | **Arlo** | opus | opencv.js loading and readiness, worker runtime, Wasm memory, performance |
| `indexeddb-expert` | **Quinn** | sonnet | `db.js`: schema and migrations, transactions, Blobs, quota, export and import |
| `ui-designer-apple-liquid-glass` | **Sable** | sonnet | Liquid Glass visual design, tokens, component specs |
| `ux-designer-apple-hig` | **Wren** | sonnet | HIG flows, every screen state, error and recovery UX, copy |
| `frontend-engineer` | **Milo** | sonnet | Static HTML/CSS/ES-module app, upload and camera, wiring UI ↔ worker ↔ DB |
| `color-science-expert` | **Iris** | sonnet | Palette quality: Lab, ΔE merging, ordering, formats, label contrast |
| `accessibility-expert` | **Noor** | sonnet | WCAG 2.2 AA reviews, fixes and audits |
| `qa-test-engineer` | **Tess** | sonnet | Unit, Playwright E2E, migration, leak and hang tests; cross-browser checks |
| `netlify-deploy-engineer` | **Kit** | haiku | `netlify.toml`, headers, caching, deploys |
| `privacy-security-reviewer` | **Vera** | sonnet | CSP and security headers; keeps the promise that nothing leaves the device |

Models, names and personalities (and why each model was chosen) are in `docs/agent-brains.md`. The orchestrator
never passes a `model` parameter when spawning an expert, so each agent's own `model:` field applies.

Skills (26) are listed with their owners and the agents that share them in
`docs/expert-roster.md` §2–3.

### Knowledge folders
Every agent has its own folder, `knowledge/<agent-name>/`:
- `docs/`: reference notes taken from the official documentation (docs.opencv.org, webassembly.org, MDN,
  developer.chrome.com, Apple HIG, W3C WCAG, Playwright, Netlify, Claude Code docs). Each note links its source.
- `examples/`: two or three small worked examples showing what good looks like. Each folder has a README with how to
  run the examples and the recorded results. Runnable examples were executed (Node or Playwright Chromium, via
  `knowledge/_tools/run-in-chromium.mjs`). Anything not run is marked so.

Each agent file starts with a **Before you answer** section: read every file in your knowledge folder first and
prefer it over memory. Results and open items are in `knowledge/README.md`.

## How the team works

### The orchestrator runs experts in parallel
- For any multi-step task on this app, **use the `orchestrator` agent**. The best way is to start the
  session as the orchestrator:

  ```bash
  claude --agent orchestrator
  ```

  Running it as the main thread also enforces its `Agent(...)` allowlist of the 12 experts.
  You can also delegate to it as a subagent; it can still spawn the experts as nested subagents.
- The orchestrator splits work into tasks with one owner each and **launches all independent
  tasks at the same time** as parallel subagents. Parallel tasks get files that don't overlap.
  It runs tasks one after another only when one needs another's output.
- Phases: 0 team setup → 1 design → 2 build → 3 test → 4 deploy → 5 retro. Exit criteria are in
  `docs/expert-roster.md` §4.

### Agents hand work to each other through the orchestrator
- Experts **cannot spawn or message each other**: every expert has `disallowedTools: Agent, SendMessage`.
  Only the orchestrator has the `Agent` tool (to start experts) and `SendMessage` (to resume one with its context).
- Every expert ends its task with a **Handoff report**:

  ```
  ### Handoff report
  - Status: done | blocked | needs-decision
  - Summary: <2-4 lines>
  - Files changed: <paths>
  - Checks run: <tests/commands and results, or "none">
  - Needs from: <agent-id> — <what exactly> (or "nothing")
  - Decisions needed: <question for the orchestrator> (or "none")
  - Risks / UNVERIFIED: <items>
  ```

- The orchestrator reads each report. It turns a `Needs from:` line into a new task for that
  agent, with the context that agent needs. Subagents start with a fresh context, so the
  orchestrator pastes the relevant inputs into each delegation.
- The orchestrator settles conflicts between experts (for example, glass translucency against
  contrast) and records the decision in `docs/decisions.md`.

## Rules for every agent
1. Read your `knowledge/<agent>/` folder first, then the relevant `docs/` files. Cite sources and mark guesses `UNVERIFIED:`.
2. Every `cv.Mat` and `cv.MatVector`, and every `vec.get(i)` result, is `.delete()`d in `finally`.
   Images are downscaled before k-means.
3. No DOM in the worker. Use `cv.matFromImageData` there, never `cv.imread` or `cv.imshow`.
4. Prepare data first, then save it in one IndexedDB transaction. Never `await` other work inside
   a transaction.
5. Nothing leaves the device: no uploads, analytics, CDNs, remote fonts or logging.
6. Accessibility (WCAG 2.2 AA) and the error and recovery states are part of "done", not extras.
7. Only the orchestrator pushes to `main`, and only after the relevant checks pass. Never commit
   secrets or personal photos.

## Layout (target)
```
public/            static site published by Netlify (index.html, js/, styles/, worker.js, vendor/opencv/4.13.0/)
tests/             unit/, e2e/, fixtures/
docs/              research, roster, design specs, decisions
knowledge/         per-agent reference notes (docs/) and verified worked examples (examples/)
.claude/agents/    13 subagents
.claude/skills/    26 skills
netlify.toml
```
