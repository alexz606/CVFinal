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

## D-002 — Readiness of `cv` in 4.13.0 (2026-12-02) — supersedes docs/README decision 2
Evidence: Remy's Chromium harness against the real opencv.js: `cv` is a **thenable Emscripten Module, not a Promise**.
`(cv instanceof Promise) ? await cv : cv` uses `cv` before init; `await cv` never settles (the resolved value is itself
thenable). Vera's probe saw the same.
Decision: the only allowed readiness pattern is
`const cvReady = new Promise(r => self.cv.then(m => { delete m.then; r(m); }))` (or skip waiting if `self.cv.Mat` already
exists). Arlo implements it in `worker.js`. Sage corrects docs/README §2, docs/01 §2, knowledge/opencv-js-expert/docs/01 and
the skills `opencv-js-api` and `wasm-loading-and-readiness`. Done by Sage in task 3d (verify-all 23/23, incl. the 3 OpenCV examples in Chromium).

## D-003 — CSP (2026-12-02)
Evidence: Vera, `tests/fixtures/csp-probe`, Chromium: `'wasm-unsafe-eval'` alone fails in the worker (EvalError at
`importScripts`, Embind `new Function`); the worker also needs `connect-src 'self' data:` (opencv.js fetches its
embedded `data:` Wasm). The page itself needs neither.
Decision: adopt Vera's two policies exactly as in `docs/security.md` (page: no `unsafe-eval`; `/worker.js` only:
`'wasm-unsafe-eval' 'unsafe-eval'` + `connect-src 'self' data:`). `/worker.js` must receive exactly one CSP header, so
Kit puts the page CSP on explicit HTML paths (`/`, `/index.html`, `/how-it-works`, `/how-it-works.html`, `/resources`,
`/resources.html`, `/reset`, `/reset.html`), not on `/*`. Shared non-CSP headers can stay on `/*`. Page CSP forbids inline
script, inline style and `style=""`: all UI code must respect it.
Accepted residual risk: `'unsafe-eval'` in the worker only (the worker has no DOM and only same-origin scripts).

## D-004 — Pipeline details (Remy R1–R3) (2026-12-02)
- R1: yes, a fixed default RNG seed (0x5eed) so the same photo gives the same palette (repeatable tests and UX).
- R2: yes, `timings` and `stats` are optional extra fields on the C2 result; consumers must ignore unknown fields.
- R3: yes, cluster in true CIELAB floats (L 0–100). Iris confirmed the Lab conversion and ΔE merging rely on it.
  docs/01 §5 (8-bit Lab) is to be corrected by Sage. K is capped at the number of distinct colours.

## D-005 — Flow decisions (Wren W1–W3, open items) (2026-12-02)
- W1: accept Wren's S3 wording (empty-state body adds "Photos you add show up here.", primary Add photo, secondary
  Import backup). The C5 deck is Wren's to evolve; S3 in the copy deck is updated to match.
- W2: Cancel while working **discards the job result** (job id ignored; nothing saved); it does not terminate the
  worker. Jobs take about 0.2 s; hangs are covered by the 20 s watchdog (E2), which terminates and respawns.
- W3: yes. R1 focuses Cancel; optional third text button "Export backup first" (focus returns to it after export,
  "Backup saved" announced inside the dialog).
- Progress stages: `prepare`, `cluster`, `finish` (Arlo emits them in `progress` messages).
- E3 retry is owned by `app.js` (Milo): on E3 retry once with `{maxSide:160, resultMaxSide:320}`; a second E3 shows E3b.
- K: default 6, user setting 3–10 stored in `settings` (`k`). The UI shows the finished palette length, never K.
- Import merges (Quinn's current behaviour). Export file name `palette-library-YYYY-MM-DD.json`.
- Sample photo licence: Resources states the source (OpenCV `samples/data`, tag 4.13.0) and that the repository is
  Apache-2.0 licensed; per-image licence UNVERIFIED and said plainly.
- Resources lists of `docs/` and `knowledge/` are static HTML (no build step); Milo writes them from Wren's list.

## D-006 — Undo delete without a time limit (Noor N1, A3) (2026-12-02)
Options: (a) Noor's fix 1: hide the entry, commit `deleteEntry` later (next delete / navigation / pagehide /
dismissal); (b) Noor's fix 2: a 10 s timer paused on focus; (c) delete at once in IndexedDB, keep the full entry (with
Blobs, from `getEntry`) in memory, and Undo re-inserts it.
Decision: (c) — it meets Noor's goal (no time limit on Undo; a persistent "Undo delete" button beside the "Your library"
heading until the next delete or leaving the page) while never relying on a `pagehide` write that may not complete.
Quinn adds `restoreEntry(entry)` (one readwrite transaction, same id). Copy: Wren. Wiring: Milo.

## D-007 — Accessibility review of the flow (Noor A1–A12, B, D, E) (2026-12-02)
Decision: accept all of Noor's High and Medium items. A6: no inline scripts are possible under D-003, so the
"stuck" path is a static `public/reset.html` + `public/js/reset-page.js` (imports only `db.js`, no `app.js`), linked from
the boot-failure fallback, Settings, Resources and the E1/U1 banners; `<noscript>` text has no reset link. A4: two
plain sample buttons, no menu. Sable items (forced-colors swatches, toast placement, error contrast, static progress bar
under reduced motion, dialog scroll at 320 px) go to Sable after her first pass.

## D-008 — Worker limits, extras, reset navigation, headers (2026-12-02)
- A1 (Arlo): accepted into C1. The worker clamps `maxSide ≤ 1024` and `resultMaxSide ≤ 2048`, decodes at no more than 2×
  the requested size with a hard 4096 px long side, and the client recycles the worker after any job that leaves the
  heap above 512 MiB. Evidence: a single allocation needing heap growth past 1 GiB killed the whole tab in Chromium
  (16500×16500), with no catchable error. `app.js` also caps the decoded bitmap at a 2048 px long side.
- A2 (Arlo): accepted. `ready.version`, `timings {wait, decode, extract, total, heapBytes}`, `quantized.data`, the
  `.id` on the `extract()` promise, `onStatus` firing at once and returning an unsubscribe function, and code
  `CANCELLED` are all part of C1.
- V1 (Wren): accepted. Every reset entry point navigates to `reset.html` in the same tab. To protect unsaved work,
  `app.js` adds a `beforeunload` guard only while a job is running or an unsaved result (D5) exists.
- V2 (Wren): accepted. After a delete, focus goes to "Undo delete"; Noor's A3 fix 2 called this defensible.
- V3 (Wren): accepted. Resources lists every file in `docs/` and `docs/design/` as of the build, including
  `decisions.md`, `security.md`, `visual-spec.md` and review files. Milo checks the list against `ls` before handing off.
- Boot guard: accepted. `public/js/boot-guard.js` is a classic external script (no inline code, per D-003). Milo owns it.
- K1 (Kit): keep the trailing-slash variants in the page-CSP path list. They are harmless and cover how Netlify serves
  pretty URLs. UNVERIFIED until the deploy.
- K2 (Kit): yes. Revalidation on `/*.html`, `/worker.js`, `/js/*`, `/styles/*` and `/samples/*` is docs/README decision 8.
  Immutable caching stays only on the versioned vendor path.
- Sable's token changes are accepted: dark glass alpha .84, dark `--ink-2` #d1d1d6, light `--ink-2` #34343a, focus
  #004aa8, swatch min 88 px. Evidence: 303 rendered-pixel checks, 0 failures.

## D-009 — Error codes, clamps, banners, build details (2026-12-02)
- C1a (Arlo): `E_BUSY` (queue cap of 8 jobs) is added to the C1 codes. The UI disables Add while working, so it should
  never appear. If it does, `app.js` shows E4.
- C1b (Arlo/Remy): `E_NO_PIXELS` stays a separate code. `app.js` maps it to Wren's input-validation message for an
  unreadable or empty image (F series), or E4 if none fits. Milo states the mapping in his report.
- C1c: the code is authoritative and supersedes the numbers in D-008 A1. Worker clamps: `maxSide ≤ 512` (default 256),
  `resultMaxSide ≤ 2048`, `k ≤ 16` (UI range still 3–10), decode ≤ 4096 px long side, k-means samples ≤ 65,536
  (fixed stride), recycle when the heap is above 512 MiB. Evidence: Remy and Arlo, 4096² worst case ≤ 1.49 s,
  heap top 86.8 MiB.
- S8 (Sable vs Wren, Noor recommends Sable): adopt Sable's mapping. U1 and U2 are `role="status"` banners, at most 2
  banners are visible, and the rest collapse into "[n more]". E1 keeps its alert, per Noor's A2 rule 4 (focus moves to
  the primary button). Wren's spec follows this.
- M1 (Milo): accepted. D1 shows "Take photo" beside "Add another photo" when a camera exists.
- M2 (Milo): accepted. While working, the Add panel stays visible in compact form, its buttons are `aria-disabled`
  with the reason in `aria-describedby` (meets Sable's spec and Noor's A9).
- M3 (Milo): accepted. The H1 engine line is hidden once ready, with no "ready" announcement. Tests read `data-state`.
- M4 (Milo): accepted. Details show only the code, a timestamp and the app name: no file names, paths or stacks.

## D-010 — Batch 4 findings: fix round (2026-12-02)
- F2 (Noor): accepted. When the save finishes within 1 s of the result, the focused heading "Your palette, N colors"
  is the only announcement, and the merged status is dropped. "Saved to your library" is shown as visible text, and
  announced only if the save finishes more than 1 s later. A failed save is announced (D5). Any status still queued
  from earlier stages ("Building your palette…") is cancelled once focus moves to the heading.
- F10 (Vera): add a static `public/404.html` (Milo: no scripts, links home, uses `tokens.css` and `app.css`). It carries
  the page policy as `<meta http-equiv="Content-Security-Policy">`, without `frame-ancestors`, which meta does not
  support. A 404 served for any missing path is then covered even though Netlify picks headers by request path. Kit
  adds `/404.html` to the page-CSP header paths and to `validate-netlify.py`. UNVERIFIED until the first deploy:
  whether Netlify's 404 response gets header rules from the request path.
- F6 (Noor) and V1–V4, V9, V6 (Sable): Milo applies Sable's exact recipes in `app.css`. V6 is done too: no plain
  outline on `[tabindex="-1"]` headings.
- F7 (Noor): the spec follows the build. Camera-denied focuses the dialog title (Wren updates the spec).
- Import (Vera F8/F9, Quinn): the stricter `importLibrary` is accepted. `TOO_LARGE` gets its own copy, "That file is too
  large to import." Wren adds it to the copy deck, and Milo shows "skipped" counts if above 0.
- Share percentages (Iris): the UI uses `sharePercents()` (largest remainder), so the numbers always total 100 %.

## D-011 — Last review items (2026-12-02)
- G1 (Noor, Low): accepted for the next iteration, not blocking. U2 should not take focus. Use the status channel,
  with Reload reachable as the banner's first Tab stop. Owners: Wren (spec §9), then Milo. It only appears when a newer
  version opens in another tab.
- Import skipped count (Tess): count per entry (a photo and its palette = 1 skipped item), because the copy says
  "photos". Follow-up for Quinn (`importLibrary` return value) and Tess (test expectation). Today a skipped pair shows
  as "2 skipped".
- Follow-ups, not blocking: G2 (`cancelAnnouncements()` at the start of `trayError`, Milo), a 3-banner "{n} more" E2E
  test (Tess), the stale "default path" line in `tests/a11y/README.md` (Noor), and the scratch-script paths cited in
  three review docs in `docs/design/`, which are not in the repo (Sable/Noor).

## Gate 1 — Design: PASSED (2026-12-02)
Flow spec revision 3 (Wren), tokens and visual spec (Sable), palette finishing (Iris). Accessibility reviews of both by
Noor (`a11y-review-wren.md`, `a11y-review-sable.md`); all High and Medium items fixed.

## Gate 2 — Build: PASSED (2026-12-02)
Upload, camera or sample → palette → saved → visible after reload, all in Chromium against the real opencv.js 4.13.0
(Milo `check.mjs` 17/17 + `check2.mjs` 18/18; Tess E2E). Peer reviews: Arlo → Remy (Mat cleanup, limits), Iris →
Remy (quality), Tess → Quinn (db), Vera → Arlo (worker/client), Noor → Wren and → Sable.

## Gate 3 — Test: PASSED (2026-12-02)
Orchestrator's own run, `AXE_JS=<axe-core 4.10.3> npm test`, exit 0: unit 13/13; harness all PASS (worker 23 checks,
db harness, opencv harness incl. heap flat over 20 runs plus leak control, csp-probe); E2E 45/45 (0 skipped, 0 todo);
a11y 124/124 (axe matrix 60, behaviour 56, dialogs 8). This matches Tess's two identical runs. Vera: 52/52, 0 CSP
violations, 0 off-origin requests. Noor: axe 0 violations in 60 page-state runs. Iris: shares total 100 %, labels
≥ 4.5:1.
Not covered: real screen readers, Firefox/Safari, live camera hardware, a real quota-full S1 in the UI.

## Gate 4 — Deploy readiness: PASSED LOCALLY, production UNVERIFIED (2026-12-02)
`scripts/validate-netlify.py` OK. `scripts/serve-local.mjs` applies `netlify.toml`: each page path has one page CSP
with no `unsafe-eval`; `/worker.js` has one worker CSP; opencv.js 200, 10,964,323 B, `immutable`; `/nope` 404 with
the page CSP. Kit's `post-deploy-check.mjs` against localhost: ALL CHECKS PASSED.
UNVERIFIED (there is no Netlify site or account here): the production URL check, Netlify header merging and 404 headers,
compression of opencv.js, pretty URLs and trailing slashes.

## Gate 5 — Retro: PASSED (2026-12-02)
Sage turned 9 lessons into skill rules across 17 skills and fixed the docs/knowledge items (D-002, D-003, D-004, Iris
contrast, Sable tokens, Arlo limits). `verify-all.sh` 23/23 including the 3 OpenCV examples in Chromium;
`check_team.py` TEAM OK.
