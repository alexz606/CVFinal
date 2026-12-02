# Team contracts, interfaces and phase gates (project sources)

**Sources (this repo):** `CLAUDE.md`, `docs/expert-roster.md` (§1 roles, §2–3 skills, §4 phases),
`.claude/skills/task-planning-and-handoffs/SKILL.md`, `docs/README.md`, and the verified examples in `knowledge/*/examples`.

## Interface contracts the orchestrator owns (change only with all affected owners)
| Contract | Producer | Consumers | Verified pattern |
|---|---|---|---|
| Worker message protocol (`extract`, `ready`, `fatal`, `progress`, `result`, `error`, job `id`) | wasm-expert | frontend-engineer, opencv-js-expert, qa | knowledge/wasm-expert/examples/03 |
| Palette shape `{hex, rgb:[r,g,b], share}` sorted by share | opencv-js-expert + color-science-expert | frontend, db, Sable | knowledge/opencv-js-expert/examples/02, color-science 02 |
| `db.js` API (`openDb`, `savePhotoWithPalette`, `listPalettes`, `deleteEntry`, settings, export/import) + typed errors | indexeddb-expert | frontend, qa | knowledge/indexeddb-expert/examples/01–03 |
| Error IDs and copy (E1–E3, S1–S3, U1–U2) | Wren | frontend, wasm, idb, a11y | knowledge/ux-designer-apple-hig/examples/03 |
| Tokens (`tokens.css`) | Sable | frontend | knowledge/ui-designer-apple-liquid-glass/examples/01 |
| Headers (`netlify.toml`) incl. CSP | netlify-deploy-engineer + privacy reviewer | everyone | knowledge/netlify-deploy-engineer/examples/01 |

## Phase gates (exit criteria)
0 Setup: agents, skills and knowledge are consistent (`knowledge/meta-agent/examples/02-team-consistency-check` passes).
1 Design: flows, all states, tokens and the swatch card spec are approved by Wren, Sable and accessibility.
2 Build: upload/camera → palette → saved → visible after reload, all in the browser.
3 Test: E2E green, no Mat leak, hang/timeout paths, WCAG AA, CSP, no off-origin requests.
4 Deploy: production URL passes `post-deploy-check.mjs`.
5 Retro: the meta-agent updates skills and knowledge from lessons.

## Open items to schedule first (found during knowledge verification)
1. **opencv-js-expert:** run the three OpenCV examples against the real opencv.js (they were not executable in the
   research session).
2. **privacy-security-reviewer + wasm-expert:** run the CSP probe with the real opencv.js worker (`'wasm-unsafe-eval'`
   alone, or `'unsafe-eval'` too?).
3. **netlify-deploy-engineer:** confirm a 10.96 MB `opencv.js` deploys and is served compressed.
