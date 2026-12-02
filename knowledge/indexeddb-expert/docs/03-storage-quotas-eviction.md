# Storage quotas, eviction, persist() and estimate()

**Sources**
- Storage quotas and eviction criteria: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- `StorageManager.estimate()`: https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate
- `StorageManager.persist()`: https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist

## Best-effort vs persistent
- "The data stored in the browser by an origin is best-effort by default … when the browser needs to evict best-effort
  data, it does so without interrupting the user."
- `navigator.storage.persist()` "requests permission to use persistent storage, and returns a Promise that resolves to
  true if permission is granted". Firefox shows a prompt. "Safari and most Chromium-based browsers … automatically
  approve or deny the request based on the user's history of interaction with the site and do not show any prompts".
- Private browsing: different quotas, and "stored data is usually deleted when the private browsing mode ends."

## Quotas (per origin)
| Browser | Limit |
|---|---|
| Chromium (Chrome, Edge) | "up to 60% of the total disk size in both persistent and best-effort modes" |
| Firefox best-effort | smaller of 10% of total disk or 10 GiB (group limit per site) |
| Firefox persistent | up to 50% of total disk, capped at 8 TiB |
| Safari (macOS 14 / iOS 17+) browser apps | ~60% of total disk; other apps embedding web content ~15% |
The quotas are computed from **total** disk size, not free space, "to avoid fingerprinting", so an origin may not reach its quota in practice.

## Checking and failing
- `navigator.storage.estimate()` → `{ quota, usage }` in bytes ("a conservative approximation"). In Firefox `quota` is
  the group limit. Values are estimates; cross-origin data may be padded.
- "Attempting to store more than an origin's quota using IndexedDB, Cache, or OPFS … fails with a QuotaExceededError
  exception." Wrap writes and free space first.
- **Reproduce it for real (Tess, `tests/e2e/db.test.mjs`):** in Chromium, CDP `Storage.overrideQuotaForOrigin` with
  `quotaSize` in **bytes** (e.g. `50_000`), then write about 20 MB: a real `QuotaExceededError` comes back (mapped to
  `DbError` S1). A quota near the write size did not stop 3-8 MB writes in Quinn's first attempts; make it far smaller than
  the write. Verified by Tess; the test skips itself (UNVERIFIED) if a Chromium build ignores the override.

## Eviction
- Storage pressure: LRU by origin; persistent origins are skipped. Chrome uses at most 80% of the disk across all origins.
- Safari: when tracking prevention is on, origins with no user interaction in the last 7 days of browser use lose
  script-written data.
- "When an origin's data is evicted by the browser, all of its data, not parts of it, is deleted at the same time."

## Applies to this app
Store downscaled JPEGs plus thumbnails. Call `persist()` after the first save. Show usage in Settings. Handle
`QuotaExceededError` (`DbError` S1) with a "library full" state. Offer Export/Import because eviction or Clear site data wipes everything.
