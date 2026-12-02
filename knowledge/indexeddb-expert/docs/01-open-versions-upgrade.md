# Opening a database, versions, onupgradeneeded, onblocked, versionchange

**Sources**
- Using IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- `IDBFactory.open()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/open
- `IDBOpenDBRequest: blocked event`: https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event
- `IDBDatabase: versionchange event`: https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event
- IndexedDB API overview: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
(read from `mdn/content`, Dec 2026)

## open()
`indexedDB.open(name, version)` returns an `IDBOpenDBRequest`. It "May trigger upgradeneeded, blocked or
versionchange events."
- If `version` is omitted and the DB exists: open without changing the version. If it doesn't exist: create version `1`.
- `TypeError` "if the value of version is not a number greater than zero".
- "Version numbers are integers, so the values passed are subject to rounding — for example, values of 2.1 and 2.4 are
  both rounded to 2. Attempting to upgrade between numbers that round to the same integer will not fire an
  onupgradeneeded event."
- IndexedDB is available in windows **and workers** (`WorkerGlobalScope.indexedDB`).

## onupgradeneeded: the only place to change the schema
"When you create a new database or increase the version number of an existing database … the onupgradeneeded event
will be triggered". "onupgradeneeded is the only place where you can alter the structure of the database. In it, you
can create and delete object stores and build and remove indices." Branch on `event.oldVersion`. After it exits
successfully, `onsuccess` fires.

## Another tab has the old version open: blocked / versionchange
MDN: "When you call open() with a greater version than the actual version of the database, all other open databases
must explicitly acknowledge the request before you can start making changes to the database (an onblocked event is
fired until they are closed or reloaded)."
```js
openReq.onblocked = () => { /* "Please close all other tabs with this site open!" */ };
db.onversionchange = () => { db.close(); /* "A new version of this page is ready. Please reload or close this tab!" */ };
```
"If you don't do this then the upgrade won't happen until the user closes the tab." Also listen for **`VersionError`**:
it fires when an already-open old app tries to open with an outdated (lower) version.

**Verified (example 02, Chromium):** an old v1 connection without a handler → `blocked (oldVersion=1, newVersion=2)`. The
upgrade stays pending until that connection closes, then `upgradeneeded 1 -> 2` runs. A connection that handles
`versionchange` by closing → no `blocked` event. Opening v2 after v3 exists → `VersionError`.

## Browser shutdown
Transactions in progress are aborted (`AbortError`) and the connection gets a `close` event (`db.onclose`). "You
should never tie database transactions to unload events". Keep each transaction leaving the DB consistent.
