---
name: storage-quota-and-persistence
description: "Browser storage limits and persistence for the library: navigator.storage.estimate and persist, QuotaExceededError, eviction rules per browser, origin scoping, and export/import so users never lose palettes. Use when handling storage size, full storage or data-loss risks."
---

# Storage quota and persistence

Owner: `indexeddb-expert` · Used by: `ux-designer-apple-hig`, `privacy-security-reviewer`
Source: MDN "Storage quotas and eviction criteria" (summary in `docs/03` §6).

## Facts
- Chromium: per-origin up to 60 % of disk. Firefox best-effort: min(10 % disk, 10 GiB).
  Safari (macOS 14/iOS 17+): ~60 % for browser apps. Incognito: different quotas, wiped at end.
- Default is **best-effort**: may be evicted under storage pressure (LRU, whole origin at once).
  Safari may delete script-written data after 7 days without interaction.
- Data is per **origin**: each Netlify deploy-preview URL has its own empty library.

## Do
- After the first successful save: `await navigator.storage.persist()` (silent in Chromium/Safari,
  prompt in Firefox). Store the result in `settings`.
- Show usage in Settings: `const {usage, quota} = await navigator.storage.estimate()`.
- Catch `QuotaExceededError` on saves → message "Your library is full. Delete some photos or
  export your library." Never fail silently.
- Provide **Export** (JSON with palettes + images, e.g. zip or JSON with data URLs) and
  **Import**, so clearing site data is recoverable.
- Explain in the UI that the library lives only in this browser on this device.
