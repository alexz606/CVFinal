# Wren's worked examples (design documents, no code)

| # | Example | Shows |
|---|---|---|
| 01 | `01-add-photo-flow-spec.md` | a complete flow spec: steps, triggers, states, copy, HIG basis for each decision, acceptance criteria |
| 02 | `02-camera-permission-priming.md` | when and how to ask for the camera, single-button priming sheet, every denial outcome mapped to a recovery |
| 03 | `03-error-and-storage-copy-deck.md` | copy deck for every failure the research found (docs/05), each with title, body and one primary action; updated after the build with S3 (W1), E3b, E4, B1, R1-R5 and Undo without a time limit (D-006) |

These are documents, so there is nothing to execute. The technical facts they depend on are verified in other agents'
examples: camera errors (frontend-engineer 02), blocked/versionchange (indexeddb-expert 02), engine failure + retry
(qa-test-engineer 02), no off-origin requests (privacy-security-reviewer 02).
