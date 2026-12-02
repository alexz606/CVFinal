# Flow and states — Color Palette Extractor

Owner: Wren (ux-designer-apple-hig). Audience: Milo (builds it), Sable (visuals), Noor (accessibility), Tess (tests).
Status: Task 1a. Visuals and tokens are out of scope here (Sable). Page copy for How it works and Resources is in
`docs/design/pages-copy.md`.
Grounding: `knowledge/ux-designer-apple-hig/` (HIG Loading, Progress, Privacy, Alerts, Sheets, Buttons, Writing),
worked examples 01–03, decisions D-001 C1/C4/C5, skills error-and-recovery-ux, image-io-and-camera,
storage-quota-and-persistence. Anything not verified is marked `UNVERIFIED:`.

## 0. How to read this spec

- **Trigger** = the technical event or tap that puts the screen in that state (names match D-001 C1/C4).
- **Focus** = where keyboard focus lands when the state appears. "Keep" means do not move focus (never steal it from
  something the person is using). Closing any sheet returns focus to the control that opened it.
- **Announce** = how screen readers hear it: `alert` = `role="alert"`, `status` = `role="status"` (polite).
- Copy is final, sentence case, no error codes in main text. `{curly}` = filled in by code.
- Rule for every error: exactly one primary recovery button; secondary actions are text buttons or links. The
  person's photo is never lost on a failure (keep the `File`/`Blob` in memory until they leave the result).
- One sheet or dialog at a time (HIG Sheets). Banners and toasts do not count as sheets.
- Messages inside the page flow (inline, banner, tray) do not use `<dialog>`. Sheets and confirmations do.

## 1. Screen inventory

| Screen | Kind | Opens from | Notes |
|---|---|---|---|
| Home | page (`index.html`) | launch | Header, Add area, Result tray, Library grid, footer |
| Camera sheet | `<dialog>` | Take photo | Priming (C1), live view (C2), errors (C4–C7) |
| Entry detail | `<dialog>` | tap a library item | Original image, result image, palette |
| Settings | `<dialog>` | gear button in header | Colors, Library, About, Reset |
| Reset confirm | `<dialog role="alertdialog">` | Settings, E1/U1 banners, `#reset` | R1–R6 |
| Storage full | `<dialog>` | `QuotaExceededError` | S1 |
| How it works | page (`how-it-works.html`) | footer, Settings › About | copy in pages-copy.md |
| Resources | page (`resources.html`) | footer, Settings › About, How it works | copy in pages-copy.md |

Crop to subject (optional, skill subject-crop-pipeline) is **not in this version's flow**. When Remy adds it, it
becomes one more sheet between "photo chosen" and "working" with Use / Adjust / Skip. Leave room, build nothing.

### Home layout (top to bottom, one column on a phone)
1. **Header:** app name "Color Palette Extractor" (left), Settings button (right, icon + accessible name "Settings").
2. **Banner area:** E1, E3b, U1, U2 banners (only one visible at a time; newest wins).
3. **Add area / Result tray** (same slot, one visible at a time): empty hero, working, or result.
4. **Library section** with its own heading "Your library".
5. **Footer:** "How it works" · "Resources". "Reset app data" is deliberately not in the footer (too easy to hit by accident; see §8).

Reload behavior (HIG Launching: restore previous state): on launch, if the library has entries, the Result slot shows
the newest entry's palette (same view as D1, without the Saved toast), with *Add photo* as primary. If empty, show H0.

## 2. Main flow

```
                 ┌────────── Add photo (file picker / drop / paste)
 Home (H0 / D1) ─┼────────── Take photo ──► [C1 priming, first time] ► browser prompt ► C2 live ► shutter
                 └────────── Try a sample (fruits / baboon)
                                  │  all three produce one image + a name
                                  ▼
              validate (F1–F3) ──► photo preview at once (≤ 100 ms) ──► engine ready?
                                                        no ► W1 queued (engine loading) ──► ready
                                                        yes ► W2 working (stage text, Cancel)
                                                                 │ result / error (E1–E3)
                                                                 ▼
                                  D1 result shown at once (palette finished by C3)
                                                                 │ save (C4 savePhotoWithPalette)
                                          ok ► D2 toast "Saved to your library" ► item appears first in library
                                     S1/other ► palette stays; D5 "Not saved yet" + Save again
```

### Step table

| # | Step | Trigger | Screen / state | Copy | Basis |
|---|---|---|---|---|---|
| 0 | Open app | page load | H0 (empty) or D1 (latest entry) | H0: "Find the colors in any photo." | HIG Onboarding: teach by doing; Launching |
| 1 | Choose input | tap *Add photo*, drop, paste, tap *Take photo*, tap a sample | OS picker / camera sheet / sample | — | image-io-and-camera |
| 2 | Validate | file chosen | F1–F3 inline if invalid, else go on | see §4 | Feedback: say why a command can't run |
| 3 | Preview | valid image decoded | tray shows the photo + placeholder swatches (K of them) | "Finding colors…" | Loading: show something at once |
| 3a | Engine still loading | worker not `ready` | W1, photo queued | "Preparing the color engine (first time only)…" | Loading: tell people what is loading |
| 4 | Working | worker `progress` | W2 | stage text, *Cancel* | Progress: description of the task |
| 5 | Result | worker `result` | D1 | "{n} colors from {name}" | Feedback |
| 6 | Saved | `savePhotoWithPalette` resolves | D2 toast + library item | "Saved to your library" | Feedback: confirm a significant action |
| 7 | Library | scroll or tap item | M1 / M3 | — | — |

Sample photos: `public/samples/fruits.jpg` ("Fruits") and `public/samples/baboon.jpg` ("Baboon"). Tapping one fetches
it from the same origin as a `Blob` and enters the flow at step 2 with the name "Fruits sample" / "Baboon sample".
It is saved to the library like any other photo (so the person can try delete, open and copy right away).

## 3. State catalog — Home and engine

| ID | State | Trigger | Shows | Copy | Actions | Focus | Announce |
|---|---|---|---|---|---|---|---|
| H0 | Empty first run | launch, library empty | Hero, three buttons | Heading "Find the colors in any photo." · Sub "Add a photo and we'll show its main colors. It stays on this device." · **Add photo** (primary) · **Take photo** (only if `navigator.mediaDevices?.getUserMedia` exists) · **Try a sample** (text button; opens a two-choice menu "Fruits", "Baboon") · small link "Have a backup? Import backup" | tap | Keep (page load: first heading) | — |
| H1 | Engine warming up, nobody waiting | worker created, not `ready`, and 1.5 s passed | one status line under the buttons; all buttons still work | First visit (setting `engineSeen` unset): "Preparing the color engine (first time only)…" · later visits: "Preparing the color engine…" | none | Keep | status |
| H1a | Engine ready | worker `ready` | status line disappears (no toast). Write setting `engineSeen = true` | — | — | Keep | none |
| H2 | Drag over page | `dragenter` with files | whole Add area highlights, label "Drop a photo to add it" | as left | drop | Keep | none (visual only; drop works without it) |
| H3 | Paste | `paste` with an image, no dialog open | enters flow at step 2 | — | — | Keep | — |

Upload is never blocked by engine loading. Picking a photo during H1 goes straight to W1.

## 4. Input validation (inline messages under the Add area)

Pattern: a text line in the Add area, `role="alert"`, in the error color, shown until the next successful pick.
No dialog (HIG Alerts: not for common, recoverable actions). Primary recovery is the *Add photo* button staying in
place; focus moves to it.

| ID | Trigger | Copy | Focus |
|---|---|---|---|
| F1 | MIME not in jpeg/png/webp/gif/avif | "That file isn't a photo we can read. Try a JPG, PNG or WebP." | *Add photo* |
| F2 | size > 30 MB | "That photo is too large (over 30 MB)." | *Add photo* |
| F3 | `createImageBitmap` rejects | "We couldn't open that photo. Try a different one." | *Add photo* |
| F4 | more than one file dropped or picked | toast (status): "One photo at a time. Using “{name}”." | Keep |

## 5. Working, result, save

### 5.1 Working (tray)

Layout: the photo (alt "Your photo, {name}"), K placeholder swatches (neutral, not animated if reduced motion), a
text line, an indeterminate progress bar, and **Cancel** (text button). Never a bare spinner.

| ID | State | Trigger | Copy | Actions | Focus | Announce |
|---|---|---|---|---|---|---|
| W1 | Queued, engine loading | photo valid, worker not `ready` | Line: "Preparing the color engine (first time only)…" (later visits: without "(first time only)"). Sub: "Your photo is ready and waiting." | Cancel | tray heading (`tabindex="-1"`) | status (once) |
| W1b | Slow first download | W1 for more than 10 s, first visit only | adds: "This is a one-time download of about 11 MB." | Cancel | Keep | status |
| W2 | Working | worker `progress`, or `ready` while queued | Line from `stage` (below) | Cancel | tray heading on first entry, then Keep | status, one update per stage (not per tick) |
| W3 | Taking a while | W2 for more than 8 s | adds: "Still working. Large photos can take a little longer." | Cancel | Keep | status |
| W4 | Cancelled | Cancel tapped | tray returns to H0 (or D1 for the newest entry); nothing saved; toast "Cancelled" | — | *Add photo* | status |

Stage text. `stage` is a string in C1. The names below are a proposal. UNVERIFIED: confirm with Arlo/Remy; **any
unknown value falls back to "Finding colors…"**.

| `stage` | Line |
|---|---|
| `prepare` | "Preparing the photo…" |
| `cluster` | "Finding colors…" |
| `finish` | "Building your palette…" |

Progress bar: indeterminate while engine loading (opencv.js load gives no percentage from `importScripts`); once stages
arrive it may become determinate in thirds (HIG Progress: switch to determinate when possible). If Remy/Arlo cannot
supply stages, keep it indeterminate and show only "Finding colors…".

Cancel: ignore the job id's result when it arrives (do not terminate the worker; restarting costs a re-init). While
working, the Add controls (Add photo, Take photo, Try a sample, drop, paste) are disabled with `aria-disabled="true"`
and the sub-line "Cancel to choose a different photo." This keeps one job at a time and the queue trivial.

### 5.2 Done

| ID | State | Trigger | Shows | Copy | Actions | Focus | Announce |
|---|---|---|---|---|---|---|---|
| D1 | Result | `result` + C3 `finalizePalette` | photo (left/top) and its recolored version (the `quantized` image), palette list below ordered by share, share bar | Heading "Your palette" · caption "{n} colors from {name}" · Swatch label (visible): name + `#hex` + "{p}%" · **Add another photo** (primary) · **Copy all** (secondary) | tap swatch, Copy all, Add another photo | result heading (`tabindex="-1"`) | status: "Palette ready. {n} colors." |
| D2 | Saved | `savePhotoWithPalette` resolves | new first item in library grid (animates in unless reduced motion) | toast "Saved to your library" (3 s, `role="status"`) | — | Keep | status |
| D3 | Swatch copied | tap swatch | swatch button text changes to "Copied" for 1.5 s | status: "Copied {value}" (value in the chosen format) | — | Keep on the swatch | status |
| D4 | Copy all | tap | button text "Copied" 1.5 s | status: "Copied {n} colors" (one value per line, chosen format) | — | Keep | status |
| D5 | Not saved yet | save rejected with S1 or any other error | palette stays; line under caption: "Not saved yet." with button | "Not saved yet. Your palette is still here." · **Save again** (primary in this strip) | Save again; for S1 the S1 sheet also opens once | Save again button (after S1 sheet closes) | alert |
| D6 | Clipboard blocked | `navigator.clipboard.writeText` rejects | swatch shows the value as selected text in a small popover | "Press Ctrl+C or Cmd+C to copy." | — | the selected text | status |

Swatch (a real `<button>` inside `<li>` in a `<ul>`): accessible name "{Name}, {#hex}, {p} percent. Copy {format}."
(example: "Deep navy, #1d3557, 32 percent. Copy hex."). Text on the swatch is black or white from C3 `textColor`. HEX is
always visible as text, not color alone.

Reload with a non-empty library shows D1 for the newest entry without D2.

## 6. Errors during extraction (copy from C5, unchanged)

| ID | Trigger | Pattern | Title | Body | Primary | Secondary | Focus | Announce |
|---|---|---|---|---|---|---|---|---|
| E1 | `VisionError` code `E1`: worker `fatal` or no `ready` in 30 s | banner at top of Home; if a photo is queued, the tray shows the photo with "Waiting for the color engine." | Couldn't start the color engine | Check your connection and try again. Your library is safe. | **Try again** (`client.restart()`) | **Details** (disclosure with the technical message and a *Copy details* button) · **Reset app data** (text link, see §8) | banner title (`tabindex="-1"`) | alert |
| E2 | code `E2`: 20 s job watchdog (worker was respawned) | inline in the tray, photo kept | That took too long | Try again, or use a smaller photo. | **Try again** (re-run the same photo) | — | the *Try again* button | alert |
| E3 | code `E3`: out of memory | inline in the tray; **automatic** retry once at a lower resolution | This photo is too big to analyze | We'll try again at a lower resolution. | (none: automatic; show the bar and "Trying again…") | — | Keep | status |
| E3b | E3 happens again on the retry | inline in the tray | Still too big for this browser | Try a smaller photo. | **Choose another photo** | — | the button | alert |
| E4 (new) | code `E_PIPELINE` or any unknown error | inline in the tray, photo kept | Something went wrong | Try again, or use a different photo. | **Try again** | **Details** | the *Try again* button | alert |

E3 retry resolution: Arlo/Remy decide the lower `maxSide`. UNVERIFIED: the client or Milo does the retry. Spec only
requires: one automatic retry, then E3b.

E1 while the person has no photo queued: the banner stays until `restart()` succeeds (`ready`), then disappears with
no toast. After a second failed *Try again*, the banner adds a line above the buttons: "Still not working? Reset app
data may help." (the Reset link is then styled as a button, secondary).

## 7. Camera

Show *Take photo* only when `navigator.mediaDevices?.getUserMedia` exists (secure context). Otherwise it is absent,
not disabled (C8, no copy). Never ask for permission at launch.

Decision tree on tap:
1. `navigator.permissions.query({name:'camera'})` (UNVERIFIED: not supported everywhere, e.g. older Safari; if it
   throws, treat as `prompt`).
2. `granted` → open the camera sheet directly (C2).
3. `denied` → show C4 inside the sheet at once.
4. `prompt` and setting `cameraPrimed` not set → C1 priming; *Continue* sets `cameraPrimed` and calls `getUserMedia`.
5. `prompt` and `cameraPrimed` set → call `getUserMedia` directly.

| ID | State | Trigger | Copy | Actions | Focus | Announce |
|---|---|---|---|---|---|---|
| C1 | Priming (first time only) | tap *Take photo*, nothing remembered | Title "Use your camera to capture colors" · Body "Your photo stays on this device. It's never uploaded." · **Continue** (the only button; it opens the browser's own prompt) · close button "Not now" | Continue / Not now | Continue | dialog name |
| C2a | Starting | `getUserMedia` pending | Line "Starting camera…" in the sheet (no bare spinner) | Cancel | Cancel | status |
| C2 | Live preview | stream active | Video with label "Camera preview" · hint "Point at something colorful, then tap the shutter." · big shutter button, accessible name "Take photo" (≥ 44 pt) · **Cancel** | shutter, Cancel | shutter button | status: "Camera is on." |
| C3 | Captured | shutter tapped | draw frame to canvas, `toBlob('image/jpeg', 0.9)`, **stop all tracks**, close sheet, enter flow at step 2 with name "Camera photo" | — | tray heading | — |
| C4 | Denied (`NotAllowedError`, or Permissions `denied`) | — | Title "Camera access is turned off for this site" · Body "To use it, allow the camera in your browser's site settings." | **Choose a photo instead** (primary: closes sheet, opens file picker) · *Try again* (text) | primary | alert |
| C5 | No camera (`NotFoundError`) | — | Title "No camera found" · Body "Connect a camera, or choose a photo instead." | **Choose a photo instead** | primary | alert |
| C6 | In use (`NotReadableError`) | — | Title "Your camera is being used by another app" · Body "Close that app, then try again." | **Try again** (primary) · *Choose a photo instead* (text) | primary | alert |
| C7 | Other (`OverconstrainedError`, `AbortError`, anything else) | — | Title "The camera couldn't start" · Body "Choose a photo instead, or try again." | **Choose a photo instead** · *Try again* (text). For `OverconstrainedError`, Milo first retries once without `facingMode`. | primary | alert |

Rules: the camera light goes off as soon as C3, Cancel, Esc, or `visibilitychange` to hidden happens (stop every track,
set `video.srcObject = null`). The sheet never mimics the browser prompt. C1 has one button only (HIG Privacy).
`getUserMedia({ video: { facingMode: 'environment' }, audio: false })`.

## 8. Reset app data (R1–R6)

Purpose: a last-resort way out when the app is stuck (blocked database, corrupt schema, failed engine) without opening
DevTools. It calls `resetAppData({onBlocked})` (C4): closes the connection, `deleteDatabase('palette-library')`,
reports blocked. It does not touch anything outside this app's origin.

### 8.1 Where it can be reached (never only one way)

| Entry point | Visible when | Presentation |
|---|---|---|
| Settings › Data › **Reset app data** | always | destructive-style row at the very bottom of Settings |
| E1 banner (engine failed) | E1 shown | text link "Reset app data" under *Details* |
| U1 banner (database blocked) | U1 shown | text link "Reset app data" (see R4: it will wait for the other tabs too) |
| URL hash `index.html#reset` | on load, if hash is `#reset` | opens R1 directly, before anything else loads. Linked from the Resources page "If the app gets stuck" |
| Boot failure (script error before UI renders) | `<noscript>` and a global `window.onerror` fallback in `index.html` | static line "Something went wrong. Reload, or reset app data." with the same `#reset` link |

`resetAppData` must **not depend on a successful `openDb()`**: it must work when the open itself is blocked or
failing. Quinn to confirm. UNVERIFIED: browsers queue a `deleteDatabase` behind open connections in other tabs and
fire `blocked` on the request; it completes by itself once they close (MDN IDBFactory.deleteDatabase).

### 8.2 States

| ID | State | Trigger | Copy | Actions | Focus | Announce |
|---|---|---|---|---|---|---|
| R1 | Confirm | any entry point | Title "Reset app data?" · Body (library has entries) "This deletes every photo and palette saved in this browser, and your settings. This can't be undone. You may want to export a backup first." · Body (library empty or unknown) "This clears everything this app saved in this browser, and your settings. This can't be undone." | **Reset app data** (destructive style; the one primary) · **Cancel** · *Export backup first* (text button; only if the library has entries; runs Export, then returns to R1) | **Cancel** (safe default; HIG Alerts) | alertdialog name + body |
| R2 | Resetting | Reset tapped | Same dialog, buttons disabled, line "Resetting…" with progress bar | none | the line (`tabindex="-1"`) | status |
| R3 | Done | `deleteDatabase` success | Title "App data reset" · Body "Everything saved in this browser was removed. You're starting fresh." | **Start fresh** (reloads page without `#reset`) | Start fresh | status |
| R4 | Waiting for other tabs | `onBlocked` | Title "Close other tabs to finish" · Body "Another tab has this app open. Close it and the reset will finish by itself." | **Try again** (re-issues the request; harmless if the first is still pending) · *Cancel* is not offered (a pending delete cannot be withdrawn) | Try again | alert |
| R5 | Failed | request error | Title "Couldn't reset app data" · Body "Your browser didn't allow it. Clear this site's data in your browser settings, then reload." | **Reload page** | Reload page | alert |
| R6 | Settings state after reset | after R3 reload | H0; Settings › Library shows "0 photos"; engine setting flags (`engineSeen`, `cameraPrimed`) are gone so first-run copy returns | — | — | — |

Cancel closes R1 and returns focus to the control that opened it (the E1/U1 link, the Settings row, or the page
heading when opened by hash). If R1 was opened by hash and cancelled, remove `#reset` with `history.replaceState`.

## 9. Storage, updates, unsupported browser

| ID | State | Trigger | Pattern | Title | Body | Primary | Secondary | Focus | Announce |
|---|---|---|---|---|---|---|---|---|---|
| S1 | Library full | `DbError` `S1` on save or import | sheet | Your library is full | Delete some palettes or export your library to free space. | **Manage library** (closes sheet, focuses "Your library" heading) | **Export** | Manage library | alert |
| S2 | Persistence denied | `requestPersist()` false (shown after first successful save, stored in `settings`) | row in Settings › Library | Library may be cleared by the browser | Browsers can remove site data when space runs low. Export a backup to be safe. | **Export** | — | Keep (not announced; not an alert) | none |
| S3 | Library empty | library has 0 entries | empty state in "Your library" section | Your library is empty | Photos you add show up here. If you cleared site data or use private browsing, palettes aren't kept. | **Add photo** | **Import backup** | Keep | none |
| U1 | DB upgrade blocked | `onBlocked` on open | banner | Finish updating | Close other tabs with this app open to continue. | — (auto-dismisses when unblocked) | *Reset app data* (text link) | Keep | alert |
| U2 | Old tab after `versionchange` | `onVersionChange` | banner; the tab closes its DB connection and disables Add controls | A new version is ready | Reload to keep using the app. | **Reload** | — | banner title | alert |
| B1 | Unsupported browser | feature detection finds no Worker, IndexedDB or WebAssembly | full-page message replaces Home | This browser can't run the app | Color Palette Extractor needs a recent version of Chrome, Edge, Firefox or Safari. | **Open How it works** (link to `how-it-works.html`) | — | title | alert |

Deviations from C5, for Juno: S3 body gains the first sentence "Photos you add show up here." and its primary is *Add
photo* (HIG Buttons: most likely action), *Import backup* is secondary. Reason: after eviction the whole origin is
wiped, so a returning person and a first-time person see the same empty library, and the first sentence must make sense
to both. B1 is new (error-and-recovery-ux row "Unsupported browser"). "Supported" browser list wording is
UNVERIFIED until Tess's cross-browser run.

U1 and the rest of the DB are tied: while U1 is on screen, saving is not possible; the person can still add a photo and
see its palette (D1) and will see D5 on save failure.

## 10. Library

### 10.1 Library grid (M1)

- Heading "Your library" with count "{n} photos" (hidden when 0).
- Grid of cards, newest first (`listEntries()`): thumbnail (alt "Photo {name}, {date}"), a strip of its colors (decorative,
  `aria-hidden`), name, date. Each card is one button that opens M3, plus a separate **Delete** icon button (accessible
  name "Delete {name}") at least 44×44 pt. Swipe-to-delete is not provided; the button is the way.
- Loading: skeleton cards with the line "Loading your library…" (status). If it takes more than 3 s the line adds
  "Still loading." (rare).
- 0 entries: S3.

### 10.2 Delete with undo (M2)

| Step | Behavior | Copy |
|---|---|---|
| tap Delete | item disappears from the grid at once (no alert: HIG Alerts: common, undoable action); toast with Undo, 5 s | "Palette deleted" · **Undo** |
| Undo | item returns in its old position, toast closes | "Restored" (status) |
| 5 s pass | Milo commits `deleteEntry(id)` | — |
| tab hidden or `pagehide` within 5 s | commit at once (best effort) | — |

Focus: after delete, focus moves to the next card's open button (or the previous, or the "Your library" heading if none).
Toast is reachable by keyboard (Undo is a button; the toast stays while it has focus). If the commit fails: toast
"Couldn't delete that palette. Try again." with **Try again**.

### 10.3 Entry detail (M3), `<dialog>` sheet

Trigger: tap a card. Loads with `getEntry(id)` (Blobs) → object URLs, revoked on close.

Content in order: title = name; date; two images in a row (stacked on narrow screens): **Original**
(alt "Original photo, {date}") and **Result** (alt "Photo recolored with its {n} colors, {date}"), each with a visible
caption; the palette as in D1 (same swatch buttons, same copy behavior D3); buttons **Copy all** (secondary),
**Delete** (destructive text button, same undo behavior; closes the sheet first), **Done** (primary, closes).

| ID | State | Copy | Focus | Announce |
|---|---|---|---|---|
| M3a | Loading entry | "Opening…" | dialog title | status |
| M3b | Loaded | as above | dialog title | — |
| M3c | Entry missing (deleted in another tab) | Title "That photo isn't here anymore" · Body "It may have been deleted in another tab." · **Done** | Done | alert |

Copying hex values: tap a swatch (D3), or *Copy all* (D4). The copied text follows Settings › Color format
(HEX default; RGB; HSL via `formatColor`). Visible text on each swatch shows the same format.

### 10.4 Export and import (library menu in Settings › Library; also reachable from S1, S2, S3, R1)

| ID | State | Trigger | Copy | Focus |
|---|---|---|---|---|
| X1 | Exporting | Export | Line "Preparing your backup…" with progress bar; then the browser saves `palette-library-{YYYY-MM-DD}.json` (Quinn confirms format) | Keep |
| X1b | Exported | blob saved | toast "Backup saved" | Keep |
| X2 | Importing | file chosen | line "Adding photos from your backup…" | Keep |
| X2b | Imported | `importLibrary` resolves | toast "Added {n} photos to your library" (+ " {m} were already here." if any; UNVERIFIED: Quinn decides merge vs replace; spec assumes merge) | Keep |
| X3 | Bad file | not a backup | inline in Settings: "That file isn't a library backup." · **Choose another file** | the button |
| X4 | Import hits quota | `DbError` `S1` | open S1 | S1 |

## 11. Settings (dialog)

Sections and rows, in order. Title "Settings"; close button **Done** (primary). Focus on open: the dialog title.

| Section | Row | Control | Copy |
|---|---|---|---|
| Colors | Number of colors | stepper 3–10, default 6 (C1 `k`) | Label "Number of colors" · help "Applies to the next photo you add." UNVERIFIED: Remy confirms the allowed range |
| Colors | Color format | segmented control HEX / RGB / HSL | Label "Copy colors as" |
| Library | Storage used | text from `estimateStorage()` | "{used} of {quota} used" · fallback "Storage details aren't available in this browser." |
| Library | Persistence | text + S2 when denied | granted: "Your browser will keep this library." · denied: S2 |
| Library | Export / Import | two buttons | "Export backup" · "Import backup" |
| About | How it works | link | "How it works" |
| About | Resources | link | "Resources" |
| About | Privacy | text (P1) | Title "Your photos stay on this device" · Body "Colors are found right in your browser. Nothing is uploaded, and there are no accounts or trackers. Your library is stored only in this browser." |
| Data | Reset app data | destructive button, last row | "Reset app data" · help "Deletes everything this app saved in this browser." |

Settings values are saved with `setSetting`. A settings failure is silent for K and format (fall back to defaults,
no alert).

## 12. Where the two pages are linked

| Page | Linked from | Link text |
|---|---|---|
| How it works (`how-it-works.html`) | Home footer; Settings › About; Resources intro; B1 | "How it works" |
| Resources (`resources.html`) | Home footer; Settings › About; How it works (end) | "Resources" |
| Home | header of both pages ("‹ Color Palette Extractor", first link in the page); `#reset` link on Resources | "Back to the app" accessible name |

Both pages repeat the same footer: "How it works · Resources". On both pages the document title is "How it works" and
"Resources" respectively plus " — Color Palette Extractor".

## 13. Keyboard, touch and system settings

- Everything reachable by Tab in reading order. `Esc` closes any dialog and returns focus. `Ctrl/Cmd+V` pastes a
  photo on Home. No other shortcuts.
- Targets at least 44×44 pt (Sable); minimum 24×24 CSS px (WCAG 2.2).
- Honor reduced motion (no animated placeholder shimmer, no card fly-in), reduced transparency (solid sheet
  backgrounds), dark mode, 200% text, 320 px width.
- Live regions: one persistent `status` region and one persistent `alert` region mounted at load (inject text into
  them; do not create new regions per message, so screen readers announce reliably).

## 14. Acceptance checks (for Tess and Noor, via Juno)

1. The photo preview appears within 100 ms of choosing a file, even while the engine is loading (W1).
2. No state shows only a spinner: each has a line of text.
3. Every error in §4, §6, §7, §8, §9 has exactly one primary button and a focus target as listed.
4. With the camera denied, *Choose a photo instead* opens the file picker and the camera light is off.
5. Delete shows the Undo toast and no alert; Undo restores; after 5 s the entry is gone after reload.
6. S1 keeps the palette on screen with D5, and *Save again* works after a delete.
7. Reset: R1 default focus is Cancel; R3 shows after success; after *Start fresh* the library is empty and first-run
   copy returns; reachable from E1, U1, Settings and `#reset`.
8. Reload shows the newest palette (no D2 toast).
9. axe-core passes on Home in H0, W1, D1, E1 and on both pages; keyboard-only pass through §2.

## 15. Open items for the orchestrator

- UNVERIFIED stage names (§5.1) and the lower resolution for the E3 retry (§6): Arlo/Remy.
- `resetAppData` must work without a prior successful open (§8.1): Quinn.
- Import is merge, not replace (§10.4): Quinn.
- K range 3–10 (§11): Remy/Iris.
- Supported-browser list wording (B1): Tess's cross-browser run.
