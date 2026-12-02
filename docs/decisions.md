# Decisions log (orchestrator)

## D-000 — Phase 0 gate: team setup (2026-12-02)
Evidence: `bash knowledge/_tools/verify-all.sh` with AXE_JS set and OpenCV examples deferred → passed 20, failed 0,
skipped 1 (the 3 OpenCV examples; Remy runs them in Chromium in Batch 1, because running opencv.js with `node` was
blocked twice by the session's permission system). opencv.js 4.13.0 copied to `public/vendor/opencv/4.13.0/opencv.js`
(10,964,323 bytes, sha256 63366510248adf3a7eddf3e793dd825404efb7df3749f4d6f8557c7fa4ca8aa0, from the official
release asset `opencv-4.13.0-docs.zip`, `js/bin/opencv.js`).
Process note: the orchestrator session has no Agent tool, so the main session spawns experts exactly from the
orchestrator's delegations and returns their Handoff reports. Routing and decisions stay with the orchestrator.
Decision: gate 0 passed.

## D-001 — Interface contracts for Build (2026-12-02)
Binding for every expert. Change only through the orchestrator.

### C1 Worker protocol (owner Arlo, wasm-expert)
- Files: `public/worker.js` (classic worker; `importScripts('vendor/opencv/4.13.0/opencv.js', 'js/vision/palette.js')`),
  `public/js/vision-client.js` (ES module, main thread).
- main → worker: `{type:'extract', id, bitmap /* ImageBitmap, transferred */, options:{k:6, maxSide:256, resultMaxSide:512}}`
- worker → main: `{type:'ready', version}` · `{type:'fatal', message}` · `{type:'progress', id, stage}` ·
  `{type:'result', id, palette, quantized:{width, height, buffer /* RGBA ArrayBuffer, transferred */}, timings}` ·
  `{type:'error', id, code /* 'E3' | 'E_PIPELINE' */, message}`.
- Worker turns the bitmap into ImageData with `OffscreenCanvas` and calls `self.extractPalette(cv, imageData, options)`.
- Client API: `createVisionClient({workerUrl:'worker.js', readyTimeoutMs:30000, jobTimeoutMs:20000})` →
  `{ ready /* Promise */, extract(bitmap, options) /* Promise<{palette, quantized, timings}> */, onStatus(cb), restart(), terminate() }`.
  Rejections are `VisionError` with `code` 'E1' (engine failed or not ready in 30 s) | 'E2' (job watchdog, worker
  terminated and respawned) | 'E3' (out of memory) | 'E_PIPELINE'.

### C2 Pipeline (owner Remy, opencv-js-expert)
- File: `public/js/vision/palette.js`, a classic script that defines
  `self.extractPalette(cv, imageData, {k=6, maxSide=256, resultMaxSide=512})` →
  `{ palette: [{hex:'#rrggbb', rgb:[r,g,b], lab:[L,a,b] /* CIE: L 0-100 */, share /* 0-1 */}] sorted by share desc,
     quantized: {width, height, data /* Uint8ClampedArray RGBA, each pixel = its cluster's color, long side ≤ resultMaxSide */} }`.
- No DOM, no imread/imshow, every Mat/MatVector deleted in `finally`.

### C3 Palette finishing (owner Iris, color-science-expert)
- File: `public/js/color/color.js` (ES module, main thread). Raw palette from C2 goes through
  `finalizePalette(raw, {mergeDeltaE})` → `[{hex, rgb, lab, share, hsl:[h,s,l], name, textColor:'#000000'|'#ffffff', contrast}]`
  (near-duplicates merged with shares summed, sorted by share desc). Also `formatColor(rgb, 'hex'|'rgb'|'hsl')`,
  `contrastRatio(rgbA, rgbB)`. This finished palette is what is shown and saved.

### C4 Database (owner Quinn, indexeddb-expert)
- File: `public/js/db.js` (ES module). DB `palette-library`, version 1, stores:
  `photos` {id: string (crypto.randomUUID), name, createdAt: number ms, width, height, original: Blob, result: Blob, thumb: Blob}
  indexes `createdAt`, `name`; `palettes` {id, photoId (unique index), createdAt, colors: finished palette (C3), k};
  `settings` {key, value}; `history` {id autoIncrement, at, type, photoId}.
- API: `openDb({onBlocked, onVersionChange})`, `savePhotoWithPalette({name, createdAt, width, height, original, result,
  thumb, colors, k})` → id (one readwrite transaction over photos+palettes+history, resolves on `complete`),
  `listEntries()` (newest first, without the big Blobs: `{id, name, createdAt, thumb, colors}`), `getEntry(id)`
  (with Blobs), `deleteEntry(id)`, `getSetting(key)`, `setSetting(key, value)`, `estimateStorage()`, `requestPersist()`,
  `exportLibrary()` → Blob, `importLibrary(blob)`, `resetAppData({onBlocked})` (closes the connection and
  `deleteDatabase`; reports blocked), `closeDb()`.
- Errors: `DbError` with `code` 'S1' (quota) | 'U1' (blocked) | 'U2' (versionchange) | 'VERSION' | 'UNKNOWN'.

### C5 Error and state copy (owner Wren): IDs E1–E3, S1–S3, U1–U2, P1 from
`knowledge/ux-designer-apple-hig/examples/03-error-and-storage-copy-deck.md`, plus new IDs for the "Reset app data" confirm
and done states (Wren assigns them).

### C6 Site layout
`public/index.html` (app), `public/how-it-works.html`, `public/resources.html`, `public/styles/tokens.css` (Sable),
`public/styles/app.css` (Milo), `public/js/app.js` + `public/js/ui/*` (Milo), `public/samples/` (two real photos,
OpenCV sample data `fruits.jpg` and `baboon.jpg` from tag 4.13.0; Tess), `netlify.toml` (Kit; CSP from Vera),
`scripts/serve-local.mjs` (Kit), `tests/**` and `package.json` (Tess), `README.md` deploy section (Kit).
Result Blob = the quantized image (C2 `quantized`) encoded as PNG on the main thread. Original Blob = the uploaded
photo re-encoded as JPEG with long side ≤ 2048 (docs/03); thumb = JPEG with long side ≤ 320.
