# Orchestrator worked examples (planning documents)

| # | Example | Shows |
|---|---|---|
| 01 | `01-parallel-build-plan.md` | Build phase split into parallel batches with one owner, disjoint files, pasted inputs; plus the exact delegation template |
| 02 | `02-routing-a-handoff.md` | turning a `Needs from:` handoff into two parallel follow-up tasks with full context |
| 03 | `03-decision-record.md` | resolving a Sable vs. accessibility conflict with measured evidence and a HIG quote |

These are documents, so there is nothing to execute. Every number they cite comes from a verified example in another
agent's knowledge folder (e.g. 5.76:1 → 8.25:1 from Sable's example 01 run with `--dark`).

Process note from the build: when the orchestrator has no `Agent` tool (D-000, `docs/decisions.md`), examples 01 and 02 still
apply unchanged; the delegations are simply handed to the main session, which spawns the experts and returns the reports.
See `docs/01-claude-code-subagents-orchestration.md` (last section).
