# Worked example 03 — copy deck for errors, storage and updates

Voice: calm, plain, specific, and always followed by a next step. Sentence case. No error codes in the main text
(they go behind "Details" for support). HIG Writing: "Be clear", "Be action oriented". HIG Feedback: "Show people when a
command can't be carried out and help them understand why."

| ID | Trigger (technical) | Title | Body | Primary | Secondary | Pattern |
|---|---|---|---|---|---|---|
| E1 | worker `fatal` / 30 s no `ready` | Couldn't start the color engine | Check your connection and try again. Your library is safe. | Try again | Details | banner |
| E2 | job watchdog (20 s) | That took too long | Try again, or use a smaller photo. | Try again | — | inline in tray |
| E3 | Wasm out of memory | This photo is too big to analyze | We'll try again at a lower resolution. | (auto-retry once, `app.js` with `{maxSide:160, resultMaxSide:320}`; D-005) | — | inline, status |
| **E3b** | second E3 on the retry | Still too big for this browser | Try a smaller photo. | Choose another photo | — | inline, alert |
| **E4** | `E_PIPELINE` or unknown error | Something went wrong | Try again, or use a different photo. | Try again | Details | inline, photo kept, alert |
| S1 | `QuotaExceededError` | Your library is full | Delete some palettes or export your library to free space. | Manage library | Export | sheet |
| S2 | `persist()` denied (Settings) | Library may be cleared by the browser | Browsers can remove site data when space runs low. Export a backup to be safe. | Export | — | settings row |
| S3 | library empty after load (eviction suspected) | Your library is empty | **Photos you add show up here.** If you cleared site data or use private browsing, palettes aren't kept. | **Add photo** | **Import backup** | empty state (wording accepted by the orchestrator, D-005 W1) |
| U1 | IndexedDB `blocked` | Finish updating | Close other tabs with this app open to continue. | — | link "Reset app data" | banner (auto-dismiss when unblocked) |
| U2 | `versionchange` in an old tab | A new version is ready | Reload to keep using the app. | Reload | — | banner |
| **B1** | no Worker, IndexedDB or WebAssembly | This browser can't run the app | Color Palette Extractor needs a recent version of Chrome, Edge, Firefox or Safari. | Open How it works (link) | — | full-page message (wording of "recent version" UNVERIFIED until cross-browser tests) |
| **R1** | `reset.html` loads | Reset app data? | (library has entries) This deletes every photo and palette saved in this browser, and your settings. This can't be undone. You may want to export a backup first. · (empty or unreadable) This clears everything this app saved in this browser, and your settings. This can't be undone. | Reset app data (destructive, the one primary) | Cancel (first Tab stop) · Export backup first | page |
| R1b | export finished | — | Backup saved. | — | — | persistent line |
| **R2** | Reset tapped | — | Resetting… | — | — | static progress line |
| **R3** | `deleteDatabase` success | App data reset | Everything saved in this browser was removed. You're starting fresh. | Start fresh | — | page |
| **R4** | `deleteDatabase` blocked | Close other tabs to finish | Another tab has this app open. Close it and the reset will finish by itself. | Try again | Back to the app | page |
| **R5** | reset request error | Couldn't reset app data | Your browser didn't allow it. Clear this site's data in your browser settings, then reload. | Reload page | — | page |
| P1 | privacy (Settings › About) | Your photos stay on this device | Colors are found right in your browser. Nothing is uploaded, and there are no accounts or trackers. Your library is stored only in this browser. | — | — | text |

Checks before hand-off:
- Each message has exactly one primary action.
- Messages are announced to screen readers (`role="alert"` for E/S/U, `role="status"` for toasts). Agreed with accessibility-expert.
- The privacy claims in P1 are verified by privacy-security-reviewer (example 02: zero off-origin requests).

## Changes after the build (flow doc `docs/design/flow-and-states.md`, decisions D-005, D-006, D-007)
- **New IDs:** R1-R5 (+ R1b "Backup saved", six rows) for the reset page `reset.html`; **B1** unsupported browser; **E3b** (second
  out-of-memory, after the one automatic retry); **E4** (`E_PIPELINE` or unknown error). The original deck had no reset, no B1, no E4.
- **S3** wording accepted by the orchestrator (D-005 W1): body starts with "Photos you add show up here.", primary **Add photo**,
  secondary **Import backup** (the first draft had the two buttons the other way round).
- **Undo has no time limit (D-006):** deleting removes the entry from IndexedDB at once, the app keeps the full entry in memory, and a
  persistent **Undo delete** button beside the "Your library" heading restores it (`restoreEntry`, same id) until the next delete or
  until the page is left. Status line: "Palette deleted. Undo is the button next to Your library." A timed Undo was rejected
  (Noor's review N1: no time limit on Undo). After a delete, focus goes to **Undo delete** (D-008 V2).
- U1 also links to "Reset app data" (D-007 A6). Errors are shown by ID/code only; the technical message goes behind **Details**.
- Copy source of truth is now `public/js/ui/strings.js` (Milo) and the flow doc; this deck is the pattern reference.
