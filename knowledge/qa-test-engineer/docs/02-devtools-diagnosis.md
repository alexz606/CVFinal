# Diagnosing failures with Chrome DevTools (for bug reports and user help)

**Sources**
- View and change IndexedDB data: https://developer.chrome.com/docs/devtools/storage/indexeddb
- Debug Progressive Web Apps (Application panel: Clear storage, Cache Storage, quota): https://developer.chrome.com/docs/devtools/progressive-web-apps
  (both read from the archived `GoogleChrome/developer.chrome.com` source. The pane called "Clear storage" there is
  labeled **Storage** in current Chrome.)
- Project guide: `docs/05-troubleshooting-hangs-devtools.md`

## IndexedDB (Application panel)
Expand **IndexedDB** → database (shows origin). Click the DB to see its **version**. Click a store to see entries,
**Total entries** and **Key generator value**. Data "does not update in real-time", so click **Refresh** or
**Refresh database**. Values are read-only in the panel; use the Console or Snippets. Delete with **Delete Selected**,
**Clear object store** or **Delete database**.

## Storage / Clear site data
The **Clear storage** pane "lets you unregister service workers and clear all caches and storage with a single button
click". It shows usage, and **Clear site data** applies to the checked types (IndexedDB, Cache storage, …). This
**deletes the user's library**, so recommend Export first.

## Quota
"Some responses within the Cache Storage pane may be flagged as being 'opaque'", and opaque responses are padded in
quota calculations (navigator.storage API). This app should have none, because it makes no cross-origin requests.

## Bug report template (QA → owner via orchestrator)
```
Title: <symptom> on <browser/version>, <OS>
Steps: 1… 2… 3…
Expected / Actual:
Console (page + worker context): <errors>
Network: opencv.js status/size/time
Application › IndexedDB: palette-library version __, photos __ entries, palettes __ entries
Storage: usage __ MB / quota __ MB
Reproduces after: [ ] closing other tabs  [ ] Delete database  [ ] Clear site data
Evidence: screenshot / trace / test name
```
