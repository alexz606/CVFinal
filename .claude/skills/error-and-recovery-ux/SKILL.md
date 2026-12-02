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
