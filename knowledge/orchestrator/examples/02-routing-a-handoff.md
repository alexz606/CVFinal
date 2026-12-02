# Worked example 02 — routing a handoff report

Experts never call each other. The orchestrator reads the report and creates the follow-up task with the context the next
expert needs.

## Incoming report (from qa-test-engineer)
```
### Handoff report
- Status: blocked
- Summary: E2E "upload → palette → reload" fails on WebKit only: library empty after reload.
- Files changed: tests/e2e/persistence.spec.mjs
- Checks run: chromium 14/14 pass, firefox 14/14 pass, webkit 13/14 (persistence fails)
- Needs from: indexeddb-expert — explain/fix why the saved record is missing after reload on WebKit
- Decisions needed: none
- Risks / UNVERIFIED: could be the test's storage context, not the app
```

## Orchestrator's reasoning
1. Is it the app or the test? QA flagged the uncertainty, so ask QA for evidence first in parallel. Don't block on it.
2. The owner of persistence is indexeddb-expert (roster). The relevant verified knowledge is examples 01 (transaction
   completion) and 03 (auto-commit trap).
3. The two tasks are independent, so launch both in one turn.

## Outgoing tasks (same turn)
- **To indexeddb-expert:** "WebKit E2E: record saved via `savePhotoWithPalette` is missing after reload. Chromium and
  Firefox pass. Check that the save resolves on `tx.oncomplete` (not on request success), that nothing awaits non-IDB work
  inside the transaction (see knowledge/indexeddb-expert/examples/03), and that Blob storage works on WebKit. Inputs:
  <paste failing test + QA trace summary>. Outputs: fix in public/js/db.js only, plus a regression test. End with a Handoff report."
- **To qa-test-engineer:** "Re-run the WebKit persistence test with a trace and confirm the same browser context is
  reloaded (`page.reload()`, not a new context; see knowledge/qa-test-engineer/examples/01). Report the evidence."

## Closing the loop
When both reports arrive, the orchestrator merges them. If the fix landed and QA is green on all 3 engines, mark the
Build gate item done and add the lesson to the meta-agent's retro list ("resolve saves on transaction complete").
