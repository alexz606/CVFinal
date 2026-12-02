# Worked example 03 — copy deck for errors, storage and updates

Voice: calm, plain, specific, and always followed by a next step. Sentence case. No error codes in the main text
(they go behind "Details" for support). HIG Writing: "Be clear", "Be action oriented". HIG Feedback: "Show people when a
command can't be carried out and help them understand why."

| ID | Trigger (technical) | Title | Body | Primary | Secondary | Pattern |
|---|---|---|---|---|---|---|
| E1 | worker `fatal` / 30 s no `ready` | Couldn't start the color engine | Check your connection and try again. Your library is safe. | Try again | Details | banner |
| E2 | job watchdog (20 s) | That took too long | Try again, or use a smaller photo. | Try again | — | inline in tray |
| E3 | Wasm out of memory | This photo is too big to analyze | We'll try again at a lower resolution. | (auto-retry) | — | inline |
| S1 | `QuotaExceededError` | Your library is full | Delete some palettes or export your library to free space. | Manage library | Export | sheet |
| S2 | `persist()` denied (Settings) | Library may be cleared by the browser | Browsers can remove site data when space runs low. Export a backup to be safe. | Export | — | settings row |
| S3 | library empty after load (eviction suspected) | Your library is empty | If you cleared site data or use private browsing, palettes aren't kept. | Import backup | Add photo | empty state |
| U1 | IndexedDB `blocked` | Finish updating | Close other tabs with this app open to continue. | — | — | banner (auto-dismiss when unblocked) |
| U2 | `versionchange` in an old tab | A new version is ready | Reload to keep using the app. | Reload | — | banner |
| P1 | privacy (Settings › About) | Your photos stay on this device | Colors are found right in your browser. Nothing is uploaded, and there are no accounts or trackers. Your library is stored only in this browser. | — | — | text |

Checks before hand-off:
- Each message has exactly one primary action.
- Messages are announced to screen readers (`role="alert"` for E/S/U, `role="status"` for toasts). Agreed with accessibility-expert.
- The privacy claims in P1 are verified by privacy-security-reviewer (example 02: zero off-origin requests).
