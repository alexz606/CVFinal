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
- Catch `QuotaExceededError` on saves (`db.js` maps it to `DbError` **S1**) → the S1 copy: library full, delete some photos
  or export. Never fail silently.
- **Test it for real, not with a stub:** Chromium CDP `Storage.overrideQuotaForOrigin` with `quotaSize` in **bytes** (e.g.
  `50_000`), then write about 20 MB → real `QuotaExceededError` (Tess, `tests/e2e/db.test.mjs`). A quota close to the write
  size did not stop 3-8 MB writes; make it far smaller. Skip (UNVERIFIED) where a browser ignores the override.
- Provide **Export** and **Import** (`exportLibrary()` → `palette-library-YYYY-MM-DD.json`, images base64; `importLibrary`
  merges, D-005), so clearing site data is recoverable. `resetAppData` wipes the database (reset page, D-007).
- Explain in the UI that the library lives only in this browser on this device.
