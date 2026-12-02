---
name: indexeddb-schema-and-migrations
description: "The palette-library IndexedDB schema (photos, palettes, settings, history), opening with versions, upgradeneeded migrations by oldVersion, and handling blocked, versionchange and VersionError. Use when changing the database structure or open logic."
---

# IndexedDB schema and migrations

Owner: `indexeddb-expert` · Used by: `qa-test-engineer`
Reference: `docs/03-indexeddb-storage.md` §2–3 and the built module `public/js/db.js` (source of truth).

## Schema v1 — database `palette-library` (as built)
| Store | keyPath | Indexes | Record |
|---|---|---|---|
| `photos` | `id` (UUID) | `createdAt`, `name` | `{id, name, createdAt, width, height, original: Blob (JPEG ≤ 2048), result: Blob (PNG), thumb: Blob (JPEG ≤ 320)}` |
| `palettes` | `id` (UUID) | `photoId` (unique), `createdAt` | `{id, photoId, createdAt, colors, k}` |
| `settings` | `key` | — | `{key, value}` |
| `history` | `id` (autoIncrement) | `at` | `{id, at, type: 'save'\|'delete'\|'restore'\|'import', photoId}` (capped at 500) |

`DbError.code`: **S1** quota · **U1** blocked (open or delete) · **U2** versionchange (newer version in another tab) ·
**VERSION** (`VersionError`) · **UNKNOWN**. `resetAppData({onBlocked})` closes the connection and `deleteDatabase`s (reports U1).

## Open
- `indexedDB.open('palette-library', DB_VERSION)`; versions are integers.
- `upgradeneeded` is the **only** place to create/delete stores and indexes. Branch by
  `event.oldVersion`: `if (old < 1) {...} if (old < 2) {...}`. Never edit a released branch.
- `onblocked` → banner "Close other tabs of this app to finish updating."
- On success set `db.onversionchange = () => { db.close(); banner('New version — reload'); }`
  and `db.onclose` (unexpected close).
- Handle `VersionError` (old tab opening with a lower version) → ask to reload.

## Migration checklist
1. Bump `DB_VERSION`; add one `if (old < N)` block.
2. Use `event.target.transaction` to read/transform existing data inside the upgrade.
3. Test upgrade from **every** previous version with fixtures (QA).
4. Document the change in `docs/03-indexeddb-storage.md`.

## openDb handlers come from the first caller only (Quinn, `public/js/db.js`)
`openDb({onBlocked, onVersionChange})` shares one connection; the handlers of the **first** call win and later calls reuse the
connection and ignore theirs. So: **register the handlers once, at app start** (`app.js` boot, and separately on `reset.html`), before
any other module calls the db API; never pass handlers from feature code. Test it: open a second tab at a higher version and check U2
fires in the first tab (example 02 in `knowledge/indexeddb-expert/examples`).
