# 03 · IndexedDB: photos (Blobs), palettes, settings and history

Scope: how the palette library survives page refreshes — schema, versions/migrations,
transactions, Blob storage and storage limits.

---

## 1. Why IndexedDB

- MDN: "a low-level API for client-side storage of significant amounts of structured data,
  **including files/blobs**." Available in windows **and workers**.
- `localStorage` is string-only and capped (5 MiB local + 5 MiB session per origin; 10 MiB max) —
  unusable for photos. IndexedDB is limited only by the browser's origin quota (see §6).
- Same-origin: the data belongs to `https://<your-site>.netlify.app`; a different Netlify URL
  (deploy preview, custom domain) is a **different, empty library**.

## 2. Schema (as built, version 1: `public/js/db.js`, Quinn; contract C4 in `docs/decisions.md`)

Database `palette-library`, `DB_VERSION` 1. The first draft of this section proposed a different record shape
(`blob`/`thumb`, `source`, `mime`); the built schema is:

| Object store | keyPath | Indexes | Record |
|---|---|---|---|
| `photos` | `id` (`crypto.randomUUID()`) | `createdAt`, `name` | `{ id, name, createdAt (ms), width, height, original: Blob, result: Blob, thumb: Blob }` |
| `palettes` | `id` (UUID) | `photoId` (**unique**), `createdAt` | `{ id, photoId, createdAt, colors: finished palette (C3), k }` |
| `settings` | `key` | — | `{ key:'k', value:6 }`, … |
| `history` | `id` (autoIncrement) | `at` | `{ id, at, type: 'save'|'delete'|'restore'|'import', photoId }` (capped at `HISTORY_CAP` = 500) |

Design choices:
- `original` = the uploaded photo **re-encoded as JPEG, long side ≤ 2048** (not the 5-15 MB file); `result` = the quantized
  image as PNG; `thumb` = JPEG, long side ≤ 320 (C6). Keeps the library far from quota and fast to list.
- Palettes are in their own store so `listEntries()` can return `{id, name, createdAt, thumb, colors}` **without** the big
  `original`/`result` Blobs; `getEntry(id)` loads everything.
- Stored values are structured-cloned; `Blob` is supported ("Blobs and files can be stored" — Basic Terminology).

API (all promise-based; UI code never calls `indexedDB`): `openDb({onBlocked, onVersionChange})`, `closeDb()`,
`savePhotoWithPalette(...)` → id, `listEntries({limit, offset})`, `getEntry(id)`, `deleteEntry(id)` (photo + palette +
`delete` history row, one transaction), **`restoreEntry(entry)`** (Undo: puts back an entry exactly as `getEntry` returned it,
same ids and Blobs, plus a `restore` history row, one transaction; D-006), `getSetting`/`setSetting`, `estimateStorage()`,
`requestPersist()`, **`exportLibrary()`** → one JSON Blob (images base64, `format:'palette-library-export'`, `version:1`),
**`importLibrary(blob)`** (merges; same ids overwritten; a palette with another id for the same photo is replaced because
`photoId` is unique), **`resetAppData({onBlocked})`** (closes this tab's connection, `deleteDatabase`; reports `U1` if other
tabs still hold connections; caller reloads; D-007 A6 `reset.html`).

Errors: `DbError` with `code` **`S1`** (`QuotaExceededError`) | **`U1`** (open or delete blocked by another tab) | **`U2`**
(`versionchange`: a newer version opened elsewhere) | **`VERSION`** (`VersionError`: stored DB is newer than this code) |
**`UNKNOWN`** (anything else, incl. bad arguments and unreadable import files). `toDbError(err)` maps DOM errors; the
original is kept in `error.cause`. The UI maps codes to copy by ID (C5), never printing `message`.

## 3. Opening and versioning

- `indexedDB.open(name, version)` returns an `IDBOpenDBRequest`. If the DB is new or `version` is
  higher than the stored one, `upgradeneeded` fires — "the only place where you can alter the
  structure of the database" (create/delete stores and indexes). Then `success`.
- Versions are integers ("2.1 and 2.4 are both rounded to 2").
- Another tab holding an older connection → the open request fires **`blocked`** until that
  connection closes. Every connection must handle **`versionchange`** by calling `db.close()`.
  Also handle `VersionError` (an old tab trying to open with a lower version).

```js
const DB_NAME = 'palette-library', DB_VERSION = 1;

export function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result, old = e.oldVersion;
      if (old < 1) {
        const ph = db.createObjectStore('photos', { keyPath: 'id' });
        ph.createIndex('createdAt', 'createdAt'); ph.createIndex('name', 'name');
        const p = db.createObjectStore('palettes', { keyPath: 'id' });
        p.createIndex('photoId', 'photoId', { unique: true });
        p.createIndex('createdAt', 'createdAt');
        db.createObjectStore('settings', { keyPath: 'key' });
        db.createObjectStore('history', { keyPath: 'id', autoIncrement: true }).createIndex('at', 'at');
      }
      // if (old < 2) { ...future migration, using e.target.transaction for existing stores... }
    };
    req.onblocked = () => showBanner('Close other tabs of this app to finish updating.');
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); showBanner('A new version is ready — reload.'); };
      db.onclose = () => showBanner('Storage was closed unexpectedly — reload.');
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}
```

Migration rules: never edit the v1 branch after release; add `if (old < N)` blocks in order;
bump `DB_VERSION`; test upgrading from every prior version (DevTools shows the current version
when you click the database).

## 4. Transactions

- Modes: `readonly` (default; many can run in parallel) and `readwrite` (only one per store at a
  time). Scope transactions to the stores you need.
- **Auto-commit / lifetime:** a transaction is active only in the task that created it and inside
  its requests' `success`/`error` handlers; "If no new requests are placed when the transaction is
  active, and there are no other outstanding requests, the transaction will automatically commit."
  → **Do not `await` non-IndexedDB work (fetch, `canvas.toBlob`, the worker) inside a
  transaction.** Measured in Chromium (knowledge/indexeddb-expert example 03): touching the transaction after it
  auto-committed throws **`InvalidStateError`** ("The transaction has finished"), not `TransactionInactiveError`
  (handle both names). Prepare blobs and palette first, then open the transaction.
- An unhandled request error aborts and rolls back the whole transaction.
- **In `tx.onerror`, `tx.error` is still `null`.** The error is on the event: use `event.target.error` (what `db.js` `run()`
  does), then fall back to `tx.error` in `onabort`.
- Consistency (MDN "browser shutdown" warning): transactions can be aborted any time; never
  split one logical change across transactions, and never rely on `unload` to save.
  → Save the photo **and** its palette in **one** transaction.

```js
export function savePhotoWithPalette(db, photo, palette) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['photos', 'palettes', 'history'], 'readwrite');
    tx.objectStore('photos').add(photo);
    tx.objectStore('palettes').add(palette);
    tx.objectStore('history').add({ at: Date.now(), type: 'save', photoId: photo.id });
    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error);    // NOT tx.error (null here). e.g. QuotaExceededError, ConstraintError
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });
}

export function listPalettesNewestFirst(db) {
  return new Promise((resolve, reject) => {
    const out = [];
    const req = db.transaction('palettes').objectStore('palettes')
      .index('createdAt').openCursor(null, 'prev');
    req.onsuccess = () => { const c = req.result; if (c) { out.push(c.value); c.continue(); } else resolve(out); };
    req.onerror = () => reject(req.error);
  });
}

export function deleteEntry(db, photoId, paletteId) {      // delete both together
  const tx = db.transaction(['photos', 'palettes'], 'readwrite');
  tx.objectStore('photos').delete(photoId);
  tx.objectStore('palettes').delete(paletteId);
  return new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
}
```

Displaying a stored Blob: `img.src = URL.createObjectURL(record.thumb)` and call
`URL.revokeObjectURL` when the card is removed (otherwise the Blob stays in memory).

Durability: the `complete` event may fire before data is flushed to disk (relaxed durability, all
major browsers). Acceptable for this app.

## 5. Settings and history

- Settings: tiny records in `settings` (`get('k')`, `put({key:'k', value:8})`). Read once at
  start-up, write on change.
- History: append-only; `db.js` caps it at the newest 500 (`HISTORY_CAP`, trimmed inside the same transaction).

## 6. Storage limits (MDN, "Storage quotas and eviction criteria")

| Browser | Per-origin quota |
|---|---|
| Chrome / Edge (Chromium) | up to **60 % of total disk** (best-effort and persistent) |
| Firefox | best-effort: min(10 % of disk, 10 GiB group limit); persistent: up to 50 % of disk (≤ 8 TiB) |
| Safari ≥ macOS 14 / iOS 17 | browser apps ≈ 60 % of disk; embedded WebViews ≈ 15 % |
| Private/Incognito | different quotas; data usually deleted when the session ends |

- Default mode is **best-effort**: may be evicted (LRU across origins) under storage pressure;
  Chrome uses at most 80 % of the disk across all origins; Safari proactively deletes script-
  written data after 7 days without user interaction when tracking prevention is on. Eviction
  deletes **all** of an origin's data at once.
- `navigator.storage.persist()` → `true` if granted (Chromium/Safari decide silently based on
  engagement; Firefox prompts). Call it after the user saves their first palette.
- `navigator.storage.estimate()` → `{usage, quota}` (estimates). Show "Library uses X MB".
- Exceeding quota → `QuotaExceededError` on the write (`db.js` maps it to `DbError` **S1**); wrap writes, show the S1
  "library full" copy.
- **Reproducing a real quota failure (Tess, `tests/e2e/db.test.mjs`).** Chromium CDP `Storage.overrideQuotaForOrigin` with
  **`quotaSize` in BYTES** (not MB), e.g. `{ origin, quotaSize: 50_000 }`, then a 20 MB write fails with a real
  `QuotaExceededError` (surfacing as `DbError` S1). Quinn's first CDP attempts did not stop 3-8 MB writes: the quota has to be
  far below the write size. The test is written to *skip* (stay UNVERIFIED) if a Chromium build does not enforce the
  override, rather than pass falsely. Simulating a fake error with a stub is not a substitute: use this for the S1 gate.
- Offer **Export library** (JSON + images, e.g. a zip) because clearing site data or eviction
  destroys it permanently.

## Sources
- MDN: IndexedDB API; Using IndexedDB; Basic terminology; IDBTransaction; IDBOpenDBRequest `blocked`
  event; IDBDatabase `versionchange` event; Storage quotas and eviction criteria;
  `StorageManager.persist()` / `estimate()` (read from `github.com/mdn/content`, Dec 2026)
