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
   `ConstraintError`).
4. Use `readonly` for reads; scope transactions to the stores you need.
5. **Blobs:** store `Blob` objects directly (supported by structured clone). Store a downscaled
   JPEG (long side ~1600 px, quality ~0.85) and a ~256 px thumbnail — not the original file.
6. Display: `URL.createObjectURL(blob)`; `URL.revokeObjectURL` when the element is removed.
7. Listing: open a cursor on the `createdAt` index with direction `'prev'` (newest first);
   page it (e.g. 30 at a time) for large libraries.
8. Expose a small promise-based module (`db.js`): `openDb`, `savePhotoWithPalette`,
   `listPalettes`, `getPhoto`, `deleteEntry`, `getSetting`, `setSetting`, `exportLibrary`.
   UI code never calls `indexedDB` directly.
