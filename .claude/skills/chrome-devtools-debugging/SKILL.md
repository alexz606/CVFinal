---
name: chrome-devtools-debugging
description: "Debugging this app with Chrome DevTools: Application panel IndexedDB (view, refresh, delete entries, clear store, delete database), Storage and Clear site data, worker threads and console contexts, Network and Memory. Use when diagnosing hangs or storage issues or writing user help."
---

# Chrome DevTools debugging

Owner: `qa-test-engineer` · Used by: `wasm-expert`, `indexeddb-expert`, `netlify-deploy-engineer`, `frontend-engineer`
Full guide: `docs/05-troubleshooting-hangs-devtools.md`.

## IndexedDB (Application panel)
- Expand **IndexedDB** → `palette-library` (origin shown). Click DB → version. Click a store →
  entries, **Total entries**, **Key generator value**. Click an index to sort.
- Not live: press **Refresh** / **Refresh database**.
- Delete: select row → **Delete Selected**; **Clear object store**; **Delete database**.
- Values aren't editable in the panel — use Console/Snippets.

## Storage
- Application → **Storage** (older docs: "Clear storage"): usage/quota, **Clear site data**
  (with IndexedDB checked), "Simulate custom storage quota" for quota tests (verify label in
  current Chrome).

## Worker & engine
- Console context dropdown → select `worker.js` to inspect the worker.
- Sources → Threads pane: pause the worker to find loops.
- Network: `opencv.js` status, size, timing, `cache-control`, `content-encoding`;
  **Disable cache** to test cold loads.
- Performance/Memory panels and Chrome Task Manager (Shift+Esc) for jank and leaks.

## Writing user help
Steps must name exact panel/button labels, warn that clearing data deletes the library, and
suggest Export first.
