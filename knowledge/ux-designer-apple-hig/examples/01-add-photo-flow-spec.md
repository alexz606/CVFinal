# Worked example 01 — flow spec: "Add a photo → see its colors → saved"

What a good Wren spec looks like: every step, every state, the trigger for each transition, the copy, and the HIG
rule behind each decision (see `../docs/`).

## Happy path
| Step | Screen / state | Trigger to next | Copy | HIG basis |
|---|---|---|---|---|
| 0 | **Home (empty library)**: hero area, primary button *Add photo*, secondary *Take photo* (only if a camera exists) | tap | "Find the colors in any photo." · "Add photo" · "Take photo" | Onboarding: teach through interactivity; Buttons: prominent style for the likely action |
| 1 | System file picker (or drag/drop, paste) | file chosen | — | — |
| 2 | **Preview + analyzing**: photo shown immediately; tray shows 6 placeholder swatches and "Finding colors…" | worker result | "Finding colors…" | Loading: "Show something as soon as possible" |
| 2a | engine still loading (first visit) | engine `ready` | "Preparing the color engine (first time only)…" | Loading: communicate that content is loading |
| 3 | **Result**: swatches by share, share bar, *Copy all* | auto-save completes | toast: "Saved to your library" | Feedback: confirm a significant action |
| 4 | Tap swatch → copied | — | label "Copied", announced | Feedback: match significance (inline, not an alert) |

## Alternate paths
| Situation | Behavior | Copy |
|---|---|---|
| unsupported file | stay on Home, inline message under the button | "That file isn't a photo we can read. Try a JPG, PNG or WebP." |
| photo > 30 MB | inline message | "That photo is too large (over 30 MB)." |
| processing > 20 s (watchdog) | tray shows error state | "That took too long." · button "Try again" |
| engine failed | banner on Home; *Add photo* still works when it recovers | "Couldn't start the color engine." · "Try again" |
| delete from library | removed immediately, toast with Undo (5 s) | "Palette deleted" · "Undo" (no alert: HIG Alerts) |

## States checklist for every screen
default · loading · empty · error · offline (n/a, app works offline after first load) · reduced motion · reduced
transparency · dark · large text (200%) · keyboard focus order.

## Acceptance (hand to QA via the orchestrator)
- The photo preview appears within 100 ms of choosing a file.
- No screen ever shows only a spinner with no text.
- Every error has exactly one primary recovery action.
- After a reload, the last palette is shown (HIG Launching: restore previous state).
