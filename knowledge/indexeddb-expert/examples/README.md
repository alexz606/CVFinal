# IndexedDB worked examples — all verified in Chromium

Run each with the shared runner (serves the folder on http://localhost and opens it in Playwright Chromium):
```bash
node knowledge/_tools/run-in-chromium.mjs knowledge/indexeddb-expert/examples/<example-folder>
```

| # | Example | Shows | Result |
|---|---|---|---|
| 01 | `01-open-upgrade-blob-roundtrip/` | schema in `onupgradeneeded` (keyPath stores, `createdAt` index, unique `photoId` index); photo Blob + palette saved in ONE readwrite transaction; unique violation → `ConstraintError` and full rollback; newest-first cursor on an index; Blob round trip | ✅ PASS |
| 02 | `02-blocked-upgrade-and-versionchange/` | old connection without a handler → `blocked` until it closes; with an `onversionchange` → `close()` handler → no block; lower version → `VersionError` | ✅ PASS |
| 03 | `03-transaction-autocommit-trap/` | awaiting outside work inside a transaction loses the write (`InvalidStateError: The transaction has finished`); the prepare-then-write pattern commits | ✅ PASS |

## Recorded output (2026-12-02)
```
# 01
upgradeneeded: oldVersion=0 newVersion=1
saved 3 photo+palette pairs
duplicate rejected: ConstraintError
p9 after rolled-back tx: absent (atomic)
newest first: c3,c2,c1
blob round trip: Blob, 111 bytes, image/png
# 02
old tab open at v1
new tab: blocked (oldVersion=1, newVersion=2)
after 300 ms, upgrade still pending? true
new tab: upgradeneeded 1 -> 2
upgrade finished after old connection closed: v2, stores=photos,settings
v2 connection got versionchange 2 -> 3, closing
v3 opened, blocked fired: false
opening v2 after v3 exists -> VersionError
# 03
  message: Failed to execute 'objectStore' on 'IDBTransaction': The transaction has finished.
BAD pattern -> InvalidStateError
GOOD pattern -> committed, store has 3 records (a from the first tx, b, c)
```

## Lessons found while verifying (not obvious from the docs)
- First run of example 01 failed: inside `tx.onerror`, `tx.error` was `null`. Use `event.target.error`.
- Example 03 originally expected `TransactionInactiveError`. Chromium actually threw `InvalidStateError` because the
  transaction had already committed. Code should treat both as "the write was lost".

## After the build (Quinn's real `db.js`, Tess's tests)
These three examples are the minimal patterns; the app's module is `public/js/db.js` (schema: `photos` with
`original`/`result`/`thumb` Blobs and a `name` index, `palettes`, `settings`, `history {id, at, type, photoId}`; `DbError`
codes S1/U1/U2/VERSION/UNKNOWN; `restoreEntry`, `resetAppData`, `exportLibrary`/`importLibrary`). Both lessons above hold there
(`event.target.error`; `InvalidStateError`). Real quota failure: CDP `Storage.overrideQuotaForOrigin` with `quotaSize` in
**bytes** (50_000) plus a 20 MB write gives a real `QuotaExceededError` (Tess, `tests/e2e/db.test.mjs`).
