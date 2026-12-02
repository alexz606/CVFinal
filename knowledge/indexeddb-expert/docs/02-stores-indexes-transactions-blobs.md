# Object stores, indexes, transactions, cursors and Blobs

**Sources**
- Using IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- Basic terminology: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology
- `IDBDatabase.createObjectStore()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/createObjectStore
- `IDBObjectStore.createIndex()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/createIndex
- `IDBObjectStore.put()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/put
- `IDBIndex.openCursor()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBIndex/openCursor
- `IDBTransaction`: https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction

## Object stores and keys
`db.createObjectStore(name, { keyPath, autoIncrement })` can be called "only within a versionchange transaction".
- `keyPath: 'id'` gives in-line keys, taken from the value. `autoIncrement: true` gives a key generator ("set to 1 when the
  object store … is first created"). Both can be combined.
- `ConstraintError` if a store with that name exists.

## Indexes
`store.createIndex(indexName, keyPath, { unique, multiEntry })` must also run in the versionchange transaction.
- `unique: true` makes a duplicate value fail the request with **`ConstraintError`**. Verified in example 01: the whole
  transaction rolls back.
- `multiEntry: true` adds "an entry in the index for each array element when the keyPath resolves to an array"
  (e.g. tags).
- Query by index: `store.index('createdAt').openCursor(range, 'prev')` iterates newest first. `openCursor` yields an
  `IDBCursorWithValue`, or `null` at the end; call `cursor.continue()`.

## Transactions
- Modes: `readonly` (default) and `readwrite`. "You can concurrently run multiple readonly transactions with overlapping
  scopes, but you can have only one readwrite transaction for an object store." Scope each transaction to the stores you need.
- Lifetime: "A transaction alternates between active and inactive states between event loop tasks. It's active in the
  task when it was created, and in each task of the requests' success or error event handlers … If no new requests are
  placed when the transaction is active, and there are no other outstanding requests, the transaction will
  **automatically commit**." (IDBTransaction)
- Errors: "the default behavior of an error is to abort the transaction in which it occurred … the entire transaction
  is rolled back." Events: `error`, `abort`, `complete`.
- Durability: "the complete event is fired after the OS has been told to write the data but potentially before that
  data has actually been flushed to disk". `IDBTransaction.durability` exposes the hint.

**Verified gotchas (Chromium, examples 01 and 03):**
1. Inside `tx.onerror`, **`tx.error` is still `null`**. Read `event.target.error` (the failing request's error).
   `tx.error` is set when the abort happens.
2. Awaiting non-IDB work (timer, `toBlob`, a worker reply) inside a transaction: by the time the code resumes, the
   transaction has **already committed**. `tx.objectStore()` then throws **`InvalidStateError`** ("The transaction has
   finished"). `TransactionInactiveError` only happens while the transaction is inactive but not finished. Either way,
   prepare data first and write in one go.

## Blobs and files
"IndexedDB is a low-level API for client-side storage of significant amounts of structured data, including
files/blobs." Values are stored with the structured clone algorithm, which supports `Blob` and `File`. Verified: a PNG
`Blob` round-trips as a `Blob` with the same size and type. Display it with `URL.createObjectURL(blob)` and call
`URL.revokeObjectURL` when done.

## Same-origin
"IndexedDB uses the same-origin principle". Each Netlify deploy-preview URL is a different origin with its own empty library.

## As built in this app (`public/js/db.js`, Quinn; contract C4)
- Stores: `photos` {id, name, createdAt, width, height, **original, result, thumb: Blobs**} with indexes `createdAt`, `name`;
  `palettes` {id, photoId (unique index), createdAt, colors, k}; `settings` {key, value}; `history` {id autoIncrement, at,
  type 'save'|'delete'|'restore'|'import', photoId} capped at 500.
- API: `openDb`, `closeDb`, `savePhotoWithPalette`, `listEntries` (no big Blobs), `getEntry`, `deleteEntry`, **`restoreEntry`**
  (Undo: same ids and Blobs back in one transaction), `getSetting`/`setSetting`, `estimateStorage`, `requestPersist`,
  `exportLibrary`/`importLibrary` (one JSON file, images base64; import merges), **`resetAppData`** (close + `deleteDatabase`).
- Errors: `DbError.code` **S1** quota | **U1** blocked | **U2** versionchange | **VERSION** | **UNKNOWN**; `toDbError` keeps the
  DOM error in `cause`. The two facts above (`event.target.error` in `onerror`; `InvalidStateError` after auto-commit) are
  both applied in its `run()` helper.
