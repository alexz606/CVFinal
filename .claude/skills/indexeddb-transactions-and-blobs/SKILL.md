---
name: indexeddb-transactions-and-blobs
description: "How to read and write the palette library correctly: one atomic readwrite transaction per save, the auto-commit rule (no outside await), storing image Blobs and thumbnails, cursors for listing, object URLs. Use when writing any data-access code."
---

# IndexedDB transactions and Blobs

Owner: `indexeddb-expert` · Used by: `frontend-engineer`
Reference code: `docs/03-indexeddb-storage.md` §4.

## Rules
1. **Prepare first, then transact.** Make the JPEG blob, thumbnail and palette *before*
   `db.transaction(...)`. A transaction auto-commits when it has no pending requests at the end
   of a task — awaiting `canvas.toBlob`, `fetch` or the worker inside it causes
   `TransactionInactiveError`.
2. **One logical change = one transaction.** Save `photos` + `palettes` (+ `history`) together
   in one `readwrite` transaction; delete photo + palette together. Never split.
3. Resolve on `tx.oncomplete`; reject on `tx.onerror` / `tx.onabort` (`QuotaExceededError`,
   `ConstraintError`). **In `tx.onerror`, `tx.error` is `null`: read `event.target.error`** (`tx.error` is set in `onabort`).
   Map every failure with `toDbError` to a `DbError` code (S1 quota, U1, U2, VERSION, UNKNOWN); the UI shows copy by code.
   Touching a transaction after it auto-committed throws **`InvalidStateError`** in Chromium (not
   `TransactionInactiveError`); treat both as "the write was lost".
4. Use `readonly` for reads; scope transactions to the stores you need.
5. **Blobs:** store `Blob` objects directly (supported by structured clone). The built record has three: `original`
   (JPEG re-encoded, long side ≤ 2048), `result` (quantized PNG) and `thumb` (JPEG, long side ≤ 320) — never the raw upload.
   `listEntries()` returns `{id, name, createdAt, thumb, colors}` without the big Blobs; `getEntry(id)` has all.
6. Display: `URL.createObjectURL(blob)`; `URL.revokeObjectURL` when the element is removed.
7. Listing: open a cursor on the `createdAt` index with direction `'prev'` (newest first);
   page it (e.g. 30 at a time) for large libraries.
8. The promise-based module is `public/js/db.js`: `openDb`, `closeDb`, `savePhotoWithPalette`, `listEntries`, `getEntry`,
   `deleteEntry`, **`restoreEntry(entry)`** (Undo: re-insert exactly what `getEntry` returned, same ids, one transaction;
   D-006), `getSetting`, `setSetting`, `estimateStorage`, `requestPersist`, `exportLibrary` / `importLibrary` (JSON, images
   base64, import merges), **`resetAppData({onBlocked})`**. UI code never calls `indexedDB` directly.

## Undo delete: no time limit (D-006; `docs/design/flow-and-states.md` §10.2)
Delete at once in IndexedDB, **keep the full `getEntry(id)` result (with Blobs) in memory**, and Undo calls `restoreEntry(entry)`
(same ids, one transaction). Show a **persistent "Undo delete" button** beside the "Your library" heading until the next delete or
the page is left; never a timed toast. After a delete, focus goes to **Undo delete** (D-008 V2). Do not depend on a `pagehide` write.
