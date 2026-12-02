# Worked example 01 — Phase 2 (Build) plan with parallel batches

Shows: tasks with one owner, disjoint files, explicit inputs (experts start with a fresh context), and batches that run in
parallel. Only true dependencies are sequenced.

## Batch A — launch all four in ONE turn (no dependencies between them)
| Task | Owner | Inputs pasted into the delegation | Outputs (files) | Done when |
|---|---|---|---|---|
| A1 worker runtime + client | wasm-expert | worker protocol table; docs/02 §3; knowledge/wasm-expert/examples/03 | `public/worker.js` (runtime part), `public/js/vision-client.js` | fixture job round-trips; watchdog respawn test passes |
| A2 palette pipeline | opencv-js-expert | kmeans skill; palette shape; knowledge/opencv-js-expert/examples/02 | `public/js/vision/palette.js` | runs the 3 OpenCV examples against real opencv.js; palette fixture passes |
| A3 database module | indexeddb-expert | schema v1; db.js API list; error IDs S1/U1/U2 | `public/js/db.js` | examples 01–03 patterns pass as module tests |
| A4 color utilities | color-science-expert | color skill; knowledge/color-science-expert/examples | `public/js/color/*.js`, `tests/unit/color.test.mjs` | `node --test` green |

Out of scope for every A task: `index.html`, `app.js`, styles (frontend owns them).

## Batch B — after A1 + A3 report `done` (needs their interfaces)
| Task | Owner | Inputs | Outputs |
|---|---|---|---|
| B1 app shell + wiring | frontend-engineer | A1 and A3 handoff reports (exported functions), Wren flow spec, Sable tokens | `public/index.html`, `public/js/app.js`, `public/js/ui/*`, `public/styles/app.css` |
| B2 test suite skeleton | qa-test-engineer | same reports + fixture app pattern | `tests/e2e/*.spec.*`, `playwright.config.*` |

## Batch C — after B1
C1 accessibility audit (accessibility-expert) **in parallel with** C2 privacy/CSP review (privacy-security-reviewer)
**and** C3 integration test run (qa-test-engineer).

## Delegation message template (what the orchestrator actually sends)
```
Task A3 — db.js for the palette library
Goal: implement the promise-based db module described below. Done when the checks pass.
Inputs: <paste schema v1 table> <paste API list> <paste error IDs S1,U1,U2 with copy>
Reference patterns (verified): knowledge/indexeddb-expert/examples/01–03
Outputs: public/js/db.js only. Do not edit any other file.
Checks: write tests/unit/db.*.test that mirror examples 01–03; run them in Chromium.
End with the Handoff report.
```
