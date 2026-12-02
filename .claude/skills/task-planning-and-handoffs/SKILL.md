---
name: task-planning-and-handoffs
description: "Plan work as small owned tasks, run independent experts in parallel, route every handoff through the orchestrator, and enforce phase gates. Use when splitting work, assigning agents, merging results or deciding what runs next."
---

# Task planning and handoffs

Owner: `orchestrator` · Used by: `meta-agent`

## Task format
Every task you hand to an expert contains:
- **Goal**: one sentence, testable.
- **Owner**: one agent id (see `docs/expert-roster.md`).
- **Inputs**: files, doc sections, outputs of earlier tasks (paste the relevant parts —
  subagents start with a fresh context and do not see this conversation).
- **Outputs**: exact files/sections to create or change.
- **Done when**: acceptance checks.
- **Out of scope**: what not to touch (avoids two experts editing the same file).

## Parallel by default
- Launch independent tasks **in the same turn** as parallel subagents.
  Examples: during Design, `ux-designer-apple-hig`, `ui-designer-apple-liquid-glass`,
  `color-science-expert` and `accessibility-expert` can work at once; during Build,
  `indexeddb-expert` (db module), `wasm-expert` (worker runtime) and `opencv-js-expert`
  (pipeline) work in parallel on separate files.
- Run tasks one after another only when one needs another's output (e.g. the worker message
  protocol from `wasm-expert` before `frontend-engineer` wires the client).
- Give parallel agents **disjoint files**. If two must touch one file, sequence them.

## Handoffs go through the orchestrator
- Experts do not spawn or message each other (`Agent` and `SendMessage` are disabled for them). Each ends with a **Handoff report**
  (format in `CLAUDE.md`); the orchestrator reads it, decides, and passes the needed context to
  the next agent.
- When reports conflict (e.g. Liquid Glass translucency vs. contrast), the orchestrator asks the
  owners named in the roster, decides, and records the decision in `docs/decisions.md`.

## If you have no `Agent` tool (happened in the build, D-000)
Nested orchestrator runs may lack `Agent`. Then: write the delegations in the task format above and end the turn; the **main
session spawns the experts** from them (no `model` parameter) and **returns each Handoff report unchanged**. Routing,
decisions and the decision log stay with the orchestrator; the main session only relays. Say in the plan that you are working
this way.

## Cross-expert review is mandatory (evidence: every review round in this build)
Peer review found real defects every round: k-means cost unbounded (`docs/design/review-arlo-palette.md`), edge clusters
(`palette-review-iris.md`), a timing race in a test (`docs/security.md` §5 F1), focus obscured in dialogs (Noor's reviews). Rule: **no
work is accepted until a second owner reviewed it** (pipeline: wasm + color; worker: security + a11y; UI: a11y + UX; db: QA), with
measured evidence, and findings go back to the owner as a short table (severity, line, fix).

## Phase gates (from the roster)
0 Team setup (meta) → 1 Design (Wren leads) → 2 Build → 3 Test (QA leads) → 4 Deploy
(Netlify engineer leads) → 5 Retro (meta). Do not start a phase until the previous gate's exit
criteria in `docs/expert-roster.md` §4 are met and written down.

## Resume instead of restarting
To continue an expert's earlier work with its full context, resume it with `SendMessage` (its agent id or name).
A new `Agent` call starts from scratch.

## Keep context small
Ask experts for short summaries (what changed, where, risks), not full file dumps.
