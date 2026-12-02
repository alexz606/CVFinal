---
name: research-grounding
description: "Ground every decision in the project research in docs/ (01-05 + expert-roster) and official docs; cite sources and flag anything unverified. Use before designing, coding, reviewing or answering any question about this app."
---

# Research grounding

Owner: `orchestrator` · Used by: all agents

## Rules
1. **Read before acting.** The research lives in `docs/`:
   - `docs/README.md` — decisions TL;DR
   - `docs/01-opencv-js-functions.md` — loading `opencv.js`, readiness, function signatures, palette pipeline
   - `docs/02-webassembly-memory-workers.md` — Wasm, `cv.Mat` memory, worker architecture
   - `docs/03-indexeddb-storage.md` — schema, transactions, quota
   - `docs/04-netlify-deployment.md` — hosting, headers, caching
   - `docs/05-troubleshooting-hangs-devtools.md` — hangs and DevTools recovery
   - `docs/expert-roster.md` — who owns what
   Read only the files relevant to your task, but always the README.
2. **Fixed decisions are not up for debate:** browser-only, static site on Netlify, no servers,
   no API keys, OpenCV.js 4.13.0 in a Web Worker, IndexedDB for the library.
   If a task seems to need a server or key, stop and report it to the orchestrator.
3. **Cite.** When you rely on an API detail, name the doc section or official page
   (docs.opencv.org 4.13.0, MDN, developer.chrome.com, docs.netlify.com, webassembly.org).
4. **Separate fact from assumption.** Mark anything you did not verify with `UNVERIFIED:` and
   say how to verify it (a browser test, a DevTools check, a doc page).
5. **Never invent APIs.** If a function or flag is not in the docs, check the official source
   before using it (OpenCV source tag `4.13.0`, `mdn/content`).
6. **Update the research.** If you find a doc in `docs/` is wrong or outdated, include the
   correction in your handoff report so the orchestrator can update it.
