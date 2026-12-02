# Team contracts, interfaces and phase gates (project sources)

**Sources (this repo):** `CLAUDE.md`, `docs/expert-roster.md` (§1 roles, §2–3 skills, §4 phases),
`.claude/skills/task-planning-and-handoffs/SKILL.md`, `docs/README.md`, and the verified examples in `knowledge/*/examples`.

## Interface contracts the orchestrator owns (change only with all affected owners)
| Contract | Producer | Consumers | Verified pattern |
|---|---|---|---|
| Worker message protocol C1 (`extract`, `ready {version}`, `fatal {message}`, `progress` stages prepare/cluster/finish, `result` with `quantized` + `timings`, `error {code}`, job `id`; limits and recycle rule in D-008) | wasm-expert | frontend-engineer, opencv-js-expert, qa | knowledge/wasm-expert/examples/03 |
| Palette shape C2/C3 `{hex, rgb, lab, share}` sorted by share, finished with hsl/name/textColor/contrast | opencv-js-expert + color-science-expert | frontend, db, Sable | knowledge/opencv-js-expert/examples/02, color-science 02 |
| `db.js` API C4 (`openDb`, `savePhotoWithPalette`, `listEntries`, `getEntry`, `deleteEntry`, `restoreEntry`, settings, export/import, `resetAppData`) + `DbError` S1/U1/U2/VERSION/UNKNOWN | indexeddb-expert | frontend, qa | knowledge/indexeddb-expert/examples/01–03 |
| Error IDs and copy C5 (E1–E4 incl. E3b, S1–S3, U1–U2, B1, R1–R5, P1) | Wren | frontend, wasm, idb, a11y | knowledge/ux-designer-apple-hig/examples/03 |
| Tokens (`tokens.css`) | Sable | frontend | knowledge/ui-designer-apple-liquid-glass/examples/01 |
| Headers (`netlify.toml`) incl. CSP | netlify-deploy-engineer + privacy reviewer | everyone | knowledge/netlify-deploy-engineer/examples/01 |

## Phase gates (exit criteria)
0 Setup: agents, skills and knowledge are consistent (`knowledge/meta-agent/examples/02-team-consistency-check` passes).
1 Design: flows, all states, tokens and the swatch card spec are approved by Wren, Sable and accessibility.
2 Build: upload/camera → palette → saved → visible after reload, all in the browser.
3 Test: E2E green, no Mat leak, hang/timeout paths, WCAG AA, CSP, no off-origin requests.
4 Deploy: production URL passes `post-deploy-check.mjs`.
5 Retro: the meta-agent updates skills and knowledge from lessons.

## Open items found during knowledge verification: status after the build
1. ~~opencv-js-expert: run the three OpenCV examples~~ **Done** (Remy, Chromium, all PASS). It also found that `cv` is a thenable,
   not a Promise (D-002).
2. ~~privacy-security-reviewer + wasm-expert: CSP with the real opencv.js worker~~ **Answered** (Vera): the worker needs
   `'unsafe-eval'` and `connect-src 'self' data:`; the page needs neither (D-003).
3. **netlify-deploy-engineer:** confirm a 10.96 MB `opencv.js` deploys and is served compressed (still open until the deploy).
