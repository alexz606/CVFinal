# 05 · Why the app can hang, and how a user fixes it in Chrome DevTools

Scope: failure modes specific to a browser app built on OpenCV.js + Web Worker + IndexedDB, how the
app should detect them, and step-by-step recovery for users with Chrome DevTools.

---

## 1. Failure modes

| # | Symptom | Likely cause | App-side prevention |
|---|---|---|---|
| 1 | "Loading vision engine…" forever | opencv.js 404 / wrong path, slow 10.9 MB download, worker script error, `cv` thenable never waited on with `cv.then` (D-002; `await cv` itself hangs) | Worker posts `ready`/`fatal`; 30 s timeout with **Retry**; self-host at versioned path |
| 2 | Whole page freezes on upload | k-means or opencv.js load running on the **main thread**; full-res image | All CV in worker; downscale to ~256 px (doc 02) |
| 3 | Spinner never stops after upload | **Stuck worker**: uncaught exception not reported, infinite loop, message `id` mismatch | `try/catch` → post `error`; per-job watchdog → `worker.terminate()` + respawn |
| 4 | Gets slower each photo, then tab crashes ("Aw, Snap!" / "Out of memory") or abort "Cannot enlarge memory" | **Leaked `cv.Mat`s** filling the Wasm heap (128 MB → max 1 GB); or **one huge allocation**: a single allocation that needs the heap to grow past 1 GiB (measured: one 16500×16500 RGBA Mat) kills the whole tab with **no catchable error** (D-008 A1). Wasm memory never shrinks. A C++ OOM below the cap throws a bare number, a JS-side one a `RangeError` | `delete()` every Mat in `finally`; clamp sizes before OpenCV sees them (`maxSide` ≤ 1024 in D-008, now 512 with `k` ≤ 16 in `worker.js`; `resultMaxSide` ≤ 2048; decode ≤ 4096 px long side); recycle the worker when the heap is above 512 MiB after a job; respawn after E3 |
| 5 | Library never loads after an app update | **Blocked DB upgrade**: another tab holds an older connection | Handle `onblocked` (tell user to close other tabs) and `onversionchange` (`db.close()`) |
| 6 | Save fails with `TransactionInactiveError` | Awaiting non-IDB work inside a transaction (auto-commit) | Prepare data first, then one transaction |
| 7 | Save fails with `QuotaExceededError` | Origin quota reached / disk nearly full | Store downscaled images; show usage via `navigator.storage.estimate()`; offer delete/export |
| 8 | Library suddenly empty | Eviction (best-effort storage), Incognito, Clear site data, different origin (deploy preview) | `navigator.storage.persist()`; export feature; explain origins |
| 9 | Webcam button does nothing | `NotAllowedError` (denied), `NotFoundError` (no camera), `NotReadableError` (camera in use), insecure context | Catch and show the error name; fall back to upload |
| 10 | Old version still running after deploy | Cached `app.js`/`worker.js` | Keep default Netlify caching for app files (doc 04); hard reload |

## 2. Detecting a hang in code (summary)

```js
// readiness
const readyTimeout = setTimeout(() => showError('Vision engine did not start. Retry?'), 30000);
worker.addEventListener('message', e => { if (e.data.type === 'ready') clearTimeout(readyTimeout); });
worker.onerror = e => showError(`Worker error: ${e.message} (${e.filename}:${e.lineno})`);

// per job: see extract() with watchdog in doc 02
// storage
req.onblocked = () => showBanner('Close other tabs of this app to finish updating.');
db.onversionchange = () => { db.close(); showBanner('New version available — reload.'); };
```

## 3. User fixes in Chrome DevTools

Open DevTools: <kbd>F12</kbd> or <kbd>Ctrl/Cmd</kbd>+<kbd>Shift</kbd>+<kbd>I</kbd>.

### A. Inspect the palette library (IndexedDB)
1. Open the **Application** panel.
2. Expand **IndexedDB** → `palette-library – https://your-site.netlify.app`.
3. Click the database to see its **origin and version number** (useful for upgrade bugs).
4. Click an object store (`photos`, `palettes`, …) to see key-value pairs, **Total entries** and,
   for auto-increment stores, **Key generator value**. Click a Value cell to expand it.
5. Click an index (e.g. `createdAt`) to sort by it.
6. Data does **not** update live — click **Refresh** (or **Refresh database** on the DB view).
- Values are not editable in the panel; use the Console or a **Snippet** to run IndexedDB code.

### B. Delete data, from smallest to largest hammer
1. **One entry**: select the row → <kbd>Delete</kbd> or **Delete Selected**.
   (Delete the matching `photos` and `palettes` rows together to avoid orphans.)
2. **One store**: view the object store → **Clear object store**.
3. **The whole database** (fixes a corrupted schema / failed migration): view the database →
   **Delete database**. The app recreates it on next load (`upgradeneeded`, oldVersion 0).
4. **Everything for the site**: Application → **Storage** pane (older Chrome docs call it
   **Clear storage**) → make sure **IndexedDB** (and Cache storage / unregister service workers if
   used) is checked → **Clear site data**.

⚠️ Steps 2–4 permanently delete the user's library. Export first if the app offers it.

### C. Blocked upgrade (failure 5)
1. Close every other tab/window of the site (or reload them).
2. Reload the app. If still stuck: **Delete database** (B.3) then reload.

### D. Stuck or crashed worker (failures 1–4)
1. **Console**: look for `importScripts` / `NetworkError` / `Wasm` / `abort` messages. Use the
   Console's **JavaScript context** dropdown to select the worker (`worker.js`) and inspect it.
2. **Network** panel: confirm `opencv.js` loaded (status 200, size ≈10.9 MB uncompressed) and did
   not stall; tick **Disable cache** and reload to rule out stale files.
3. **Sources** panel → **Threads** pane: the worker appears as its own thread; pause it to see
   where it is looping.
4. **Memory**: Chrome **Task Manager** (<kbd>Shift</kbd>+<kbd>Esc</kbd>, or ⋮ → More tools → Task manager)
   shows the tab's memory climbing if Mats leak; DevTools **Memory** panel / Performance monitor
   give more detail.
5. Recover: reload the page (kills the worker and its Wasm heap). Data in IndexedDB is unaffected.

### E. Quota problems (failure 7)
- Application → **Storage** shows usage vs. quota per storage type.
- Developers can tick **Simulate custom storage quota** there to reproduce `QuotaExceededError`
  with a small quota.

### F. Stale code after deploy (failure 10)
- Hard reload: <kbd>Ctrl/Cmd</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd>, or with DevTools open right-click
  the reload button → **Empty Cache and Hard Reload**.

## 4. Support checklist for the team

1. Which browser/version? Incognito? (different quotas, data wiped at session end)
2. Console errors (main + worker context)?
3. Network: did opencv.js load, how long?
4. Application → IndexedDB: database version, entry counts.
5. Application → Storage: usage vs. quota.
6. Does it work after closing other tabs? after **Delete database**? after **Clear site data**?

## Sources
- Chrome DevTools: "View and change IndexedDB data" — https://developer.chrome.com/docs/devtools/storage/indexeddb
  (read from the `GoogleChrome/developer.chrome.com` source repo; that repo is archived, so some
  labels may have been renamed since — e.g. the **Clear storage** pane is labelled **Storage** in
  current Chrome). Application panel / Clear storage section of the PWA debugging guide (same repo).
- MDN: Using IndexedDB (version changes in other tabs, browser shutdown), IDBTransaction,
  Storage quotas and eviction criteria, Using Web Workers (`terminate`, `onerror`),
  `getUserMedia()` exceptions, `WebAssembly.Memory`.
- OpenCV.js Using OpenCV.js (`delete()` requirement); `modules/js/CMakeLists.txt` @4.13.0 (heap 128 MB → 1 GB).
- Items in §3 D.3–D.4, E and F (Threads pane, Task Manager, Simulate custom storage quota, Empty
  Cache and Hard Reload) are standard Chrome UI not covered by the fetched pages; verify labels in
  the current Chrome version.
