---
name: error-and-recovery-ux
description: "User-facing states and recovery for every known failure: engine loading or failed, job timeout, out of memory, blocked database upgrade, storage full, camera denied, stale version. Use when designing or implementing error, loading and recovery behavior."
---

# Error and recovery UX

Owner: `ux-designer-apple-hig` (Wren) · Used by: `wasm-expert`, `indexeddb-expert`, `frontend-engineer`
Technical causes: `docs/05-troubleshooting-hangs-devtools.md`.

| Situation | Detected by | User sees | Recovery |
|---|---|---|---|
| Engine loading | worker not yet `ready` | "Preparing vision engine…" (first time only) | queue the photo |
| Engine failed / 30 s timeout | `fatal` / timer | "Couldn't start the color engine." | **Try again** (respawn worker); link to help |
| Job timeout / worker crash | watchdog | "That took too long." | **Try again**, suggest smaller photo |
| Memory pressure | error/abort from worker | "Not enough memory for this photo." | auto-retry once at lower resolution |
| DB upgrade blocked | `onblocked` | "Close other tabs of this app to finish updating." | auto-continue when unblocked |
| New version in another tab | `onversionchange` | "A new version is ready." | **Reload** |
| Storage full | `QuotaExceededError` | "Your library is full." | Delete / Export |
| Camera denied / missing / busy | getUserMedia error | specific message per error | **Choose a photo instead** |
| Unsupported browser (no Worker/IDB/Wasm) | feature detection | "This browser can't run the app." | list supported browsers |

Rules: plain language, no error codes in the main text (put details behind "Details" for
support), never lose the user's photo on failure, every error has a next step, and announce
errors to screen readers (`role="alert"`).

## Undo delete: no time limit (D-006; `docs/design/flow-and-states.md` §10.2)
Delete at once in IndexedDB, **keep the full `getEntry(id)` result (with Blobs) in memory**, and Undo calls `restoreEntry(entry)`
(same ids, one transaction). Show a **persistent "Undo delete" button** beside the "Your library" heading until the next delete or
the page is left; never a timed toast. After a delete, focus goes to **Undo delete** (D-008 V2). Do not depend on a `pagehide` write.
- Delete failure: persistent "Couldn't delete" message with Dismiss (no auto-dismiss).
- Banners (D-009 S8): U1 and U2 are `role="status"`, at most 2 banners visible, the rest collapse into "[n more]"; **E1 keeps
  `role="alert"`** and moves focus to its main button. Codes `E_BUSY` and unknown errors show E4; `E_NO_PIXELS` shows an F message or E4.
