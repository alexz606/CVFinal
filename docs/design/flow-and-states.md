# Flow and states — Color Palette Extractor

Owner: Wren (ux-designer-apple-hig). Audience: Milo (builds it), Sable (visuals), Noor (accessibility), Tess (tests).
Status: revision 3 (after Noor's review `docs/design/a11y-review-wren.md`, the build audit `docs/design/a11y-audit-app.md`, and decisions D-003, D-005, D-006, D-007, D-009, D-010).
Visuals and tokens are out of scope here (Sable). Page copy for How it works and Resources is in
`docs/design/pages-copy.md`.
Grounding: `knowledge/ux-designer-apple-hig/` (HIG Loading, Progress, Privacy, Alerts, Sheets, Buttons, Writing),
worked examples 01–03, D-001 C1/C4/C5, skills error-and-recovery-ux, image-io-and-camera,
storage-quota-and-persistence. Anything not verified is marked `UNVERIFIED:`.

## Changes after review

| Item | Resolution | Where |
|---|---|---|
| A1 live regions inside dialogs | accepted: status + alert regions inside every dialog; `announce()` writes to the topmost open dialog | §0.3, §13 |
| A2 focus vs alert | accepted: one rule (container = no alert; button = focus first, alert ~150 ms later; banners focus the primary button; D1 heading carries the count; the D1+D2 merge was replaced in revision 3 by the ≤ 1 s rule) | §0.2, §5.2, §6, §7, §9 |
| A3 / D-006 Undo | accepted: delete at once, no time limit, persistent "Undo delete" beside "Your library" until the next delete or leaving the page, `restoreEntry`; persistent "Couldn't delete" message with Dismiss | §10.2 |
| A4 samples | accepted: two plain buttons, no menu | §3 H0 |
| A5 copied feedback | accepted: swatch text and name constant; "Copied" badge (`aria-hidden`) + status | §5.2 D3/D4 |
| A6 / D-007 stuck path | accepted: static `public/reset.html` + `public/js/reset-page.js` (imports only `db.js`); `<noscript>` has no reset link; no inline scripts | §8 |
| A7 dialog focus/Esc/return | accepted, all six sub-items (R2/R4 Esc rules no longer apply: reset is a page, see §8) | §0.2, §7, §8, §10.3, §11 |
| A8 progress bar | accepted: `aria-hidden`; static under reduced motion; H1 removed when W1 appears | §5.1, §13 |
| A9 disabled controls | accepted | §5.1 |
| A10 toasts | accepted: D1/D2 announcements (see revision 3, §5.2); action/info toasts that matter are persistent inline messages | §5.2, §10.4 |
| B1 cards | accepted | §10.1 |
| B2 swatch name | accepted (visible text first; hex kept in name; alt on D1 images) | §5.2 |
| B3 settings controls | accepted: native number input, radio group | §11 |
| B4 plurals, buttons vs links, C1 wording | accepted | §3, §7, §10.1 |
| B5 camera sheet | accepted: second button "Choose a photo instead" in C2 | §7 |
| C camera denied | accepted: reload hint added | §7 C4 |
| D1–D6 | accepted | §13 |
| E1–E4 pages | accepted | `pages-copy.md` |
| D-005 W1–W3 | S3 wording in the copy deck matches; W2 Cancel discards the result; R1 focuses Cancel + "Export backup first" | §5.1, §9, §8 |
| D-005 stages / E3 / K / import / export name | applied | §5.1, §6, §11, §10.4 |
| Sample license | stated UNVERIFIED on Resources | `pages-copy.md` |

## Changes after build review (revision 3)

| Item | Resolution | Where |
|---|---|---|
| D-009 S8 banners | U1 and U2 are `role="status"`; E1 stays an alert; at most 2 banners visible, the rest collapse into a "{n} more" button | §1, §0.2.4, §9 |
| D-010 F2 / audit F2 | heading focus is the only announcement when the save finishes ≤ 1 s; "Saved to your library" is visible text, announced only if the save finishes later; failed save (D5) always announced; queued earlier-stage status is cancelled when focus moves to the heading | §5.2, §2 |
| D-010 F7 | camera dialogs (C4–C7, and C1) focus the dialog title; the primary button is the next Tab stop | §7 |
| D-010 import | `TOO_LARGE` copy "That file is too large to import."; import line with skipped items | §10.4 |
| D-009 C1a/C1b | `E_BUSY` → E4; `E_NO_PIXELS` → new F5 "No colors found" | §4, §6 |
| D-010 F10 | static 404 page copy | §16 |
| Audit F3, F4, F5 (same pattern as F2) | clarified: one announcement channel per message; D6 hint is read with the value; reset R3–R5 body is written to the status/alert region after the heading is focused | §0.2.6, §5.2 D6, §8.2 |
| Audit F7 | C4–C7 focus column says title | §7 |

Declined: nothing. Adapted: Noor's A6 option "inline module in `index.html`" is impossible under D-003 (no inline
script); `reset.html` is used instead (D-007).

## 0. How to read this spec

1. **Columns.** **Trigger** = the technical event or tap (names match D-001 C1/C4). **Focus** = where keyboard
   focus lands. "Keep" = do not move focus. Closing any dialog returns focus to the control that opened it.
   **Announce** = how screen readers hear it: `alert` = text written into the alert region, `status` = text written
   into the status region (polite), `none`.
2. **Focus and announce rule (A2), applies to every state.**
   1. Focus moves into a **named container** (dialog with `aria-labelledby` + `aria-describedby`, or a heading):
      **do not also announce.** The name and description are the announcement.
   2. Focus moves to a **button** because the old target disappeared (E2, E3b, E4, D5, F1–F3, M3c): move focus
      **first**, then write the full message (title + body) into the alert region about **150 ms later**. Do not make
      the title or body focusable as well.
   3. Focus **stays** where it is (E3 status, W2/W3, U1, toasts, copy feedback): announce only.
   4. **Banners:** E1 (an `alert`) and U2 (a polite `status`) focus the banner's **primary button**; the message
      (title + body) is written 150 ms later into the alert region (E1) or the status region (U2). U1 does not move
      focus (rule 3) and is a polite `status`. No `tabindex="-1"` on banner titles.
   5. **One channel per message (audit F3):** a message is either an element with its own live role or text written
      to the shared region, never both. Inline error lines (F1–F3, F5, library notes) are plain visible text; the
      shared alert region speaks them 150 ms after focus moves.
   6. If the focused banner is replaced or removed (U1 auto-dismiss, E1 fixed by restart), move focus to the page
      `<h1>` (`tabindex="-1"`), never let it drop to `<body>`.
3. **Live regions (A1).** There is one persistent, initially empty `role="status"` (with `aria-live="polite"`) and
   one persistent `role="alert"` region **inside every `<dialog>`** and one pair at page level. A helper
   `announce(text, kind /* 'status' | 'alert' */)` writes into the pair of the **topmost open dialog**, else the page
   pair. To make a repeated message speak again, clear the region first and write on the next tick. Any toast or
   "Copied"/"Backup saved" message shown while a dialog is open lives inside that dialog.
4. Copy is final, sentence case, no error codes in main text. `{curly}` = filled in by code. Plurals are handled
   ("1 photo", "2 photos", "1 color").
5. Every error has exactly one primary recovery button; secondary actions are text buttons or links. The photo is
   never lost on a failure (keep the `File`/`Blob` in memory until the person leaves the result).
6. Buttons vs links: anything that performs an action or opens a dialog or picker is a `<button>` (styled as a link if
   needed); navigation is an `<a>`.
7. One dialog at a time (HIG Sheets). Banners and toasts are not dialogs. No inline scripts and no inline styles
   anywhere (CSP, D-003).

## 1. Screen inventory

| Screen | Kind | Opens from | Notes |
|---|---|---|---|
| Home | page (`index.html`) | launch | Header, banner area, Add area / Result tray, Library, footer |
| Camera sheet | `<dialog>` | Take photo | Priming (C1), live view (C2), errors (C4–C7) |
| Entry detail | `<dialog>` | tap a library card | Original image, result image, palette |
| Settings | `<dialog>` | gear button in header | Colors, Library, About, Data |
| Storage full | `<dialog>` | `QuotaExceededError` | S1 |
| Reset app data | page (`reset.html`) | Settings, E1/U1 banners, boot-failure line, Resources | R1–R5; works without `app.js` |
| How it works | page (`how-it-works.html`) | footer, Settings › About | copy in pages-copy.md |
| Resources | page (`resources.html`) | footer, Settings › About, How it works | copy in pages-copy.md |

Crop to subject (optional, skill subject-crop-pipeline) is **not in this version's flow**. When Remy adds it, it
becomes a sheet between "photo chosen" and "working" with Use / Adjust / Skip. Build nothing now.

### Home layout (top to bottom, one column on a phone)
1. **Header:** app name "Color Palette Extractor" (left), Settings button (right, accessible name "Settings").
2. **Banner area:** E1, U1, U2 (E3b is shown in the tray, not here). **At most 2 banners are visible** (newest first); any further ones collapse into one button "{n} more" (accessible name "{n} more messages", `aria-expanded`), which reveals them in place. Rule §0.2.6 applies when a focused banner is replaced.
3. **Add area / Result tray** (same slot, one visible at a time): empty hero, working, or result.
4. **Library section** with heading "Your library" (the "Undo delete" button and the delete-message line sit beside
   and under this heading, §10.2).
5. **Footer** `<nav aria-label="Footer">` with a list: "How it works", "Resources". "Reset app data" is deliberately
   not in the footer (too easy to hit by accident; see §8).

Reload behavior (HIG Launching): if the library has entries, the Result slot shows the newest entry's palette (D1
without any announcement and without moving focus), with *Add another photo* as primary. If empty, show H0.

## 2. Main flow

```
                 ┌────────── Add photo (file picker / drop / paste)
 Home (H0 / D1) ─┼────────── Take photo ──► [C1 priming, first time] ► browser prompt ► C2 live ► shutter
                 ├────────── Try the Fruits sample
                 └────────── Try the Baboon sample
                                  │  all produce one image + a name
                                  ▼
              validate (F1–F3) ──► photo preview at once (≤ 100 ms) ──► engine ready?
                                                        no ► W1 queued (engine loading) ──► ready
                                                        yes ► W2 working (stage text, Cancel)
                                                                 │ result / error (E1–E4)
                                                                 ▼
                                  D1 result shown at once (palette finished by C3)
                                                                 │ save (C4 savePhotoWithPalette)
                                          ok ► "Saved to your library" visible text, item first in library (announced only if the save took > 1 s)
                                     S1/other ► palette stays; D5 "Not saved yet" + Save again
```

| # | Step | Trigger | Screen / state | Copy | Basis |
|---|---|---|---|---|---|
| 0 | Open app | page load | H0 (empty) or D1 (latest entry) | H0: "Find the colors in any photo." | HIG Onboarding, Launching |
| 1 | Choose input | tap *Add photo*, drop, paste, *Take photo*, a sample button | OS picker / camera sheet / sample | — | image-io-and-camera |
| 2 | Validate | file chosen | F1–F3 inline if invalid, else go on | §4 | Feedback: say why a command can't run |
| 3 | Preview | valid image decoded | tray shows the photo + placeholder swatches (K of them: the setting) | "Finding colors…" | Loading: show something at once |
| 3a | Engine still loading | worker not `ready` | W1, photo queued | "Preparing the color engine (first time only)…" | Loading |
| 4 | Working | worker `progress` | W2 | stage text, *Cancel* | Progress: description of the task |
| 5 | Result | worker `result` | D1 | heading "Your palette, {n} colors" | Feedback |
| 6 | Saved | `savePhotoWithPalette` resolves | visible "Saved to your library" + library item | "Saved to your library" | Feedback |
| 7 | Library | scroll or tap card | M1 / M3 | — | — |

Samples: `public/samples/fruits.jpg` ("Fruits sample") and `public/samples/baboon.jpg` ("Baboon sample"), fetched from
the same origin as a `Blob`, entering the flow at step 2. They are saved to the library like any photo.

## 3. State catalog — Home and engine

| ID | State | Trigger | Shows | Copy | Actions | Focus | Announce |
|---|---|---|---|---|---|---|---|
| H0 | Empty first run | launch, library empty | Hero, buttons | Heading "Find the colors in any photo." · Sub "Add a photo and we'll show its main colors. It stays on this device." · **Add photo** (primary) · **Take photo** (only if `navigator.mediaDevices?.getUserMedia` exists) · two plain text buttons **Try the Fruits sample** and **Try the Baboon sample** (no menu; visible text = accessible name) · text button "Have a backup? Import backup" (opens the file picker) | tap | Keep | none |
| H1 | Engine warming up, nobody waiting | worker not `ready` and 1.5 s passed, no photo queued | status line under the buttons; all buttons work | First visit (setting `engineSeen` unset): "Preparing the color engine (first time only)…" · later: "Preparing the color engine…" | none | Keep | status, once |
| H1a | Engine ready | worker `ready` | line disappears; write setting `engineSeen = true` | — | — | Keep | none |
| H2 | Drag over page | `dragenter` with files | Add area highlights, label "Drop a photo to add it" | as left | drop (non-drag alternatives: Add photo, paste) | Keep | none |
| H3 | Paste | `paste` with an image, no dialog open | enters the flow at step 2 | — | — | Keep | — |

Upload is never blocked by engine loading. Picking a photo during H1 goes to W1; at that moment **H1's line is
removed** and W1 makes **no new announcement** if its text equals H1's (it does).

## 4. Input validation (inline under the Add area)

Pattern (F1–F4): a text line (plain text, not a live role; §0.2.5) in the Add area with a non-color cue (an `aria-hidden` icon), shown until the next successful
pick. No dialog (HIG Alerts). Focus moves to *Add photo* (a button, so rule §0.2.2: focus first, alert 150 ms later).

| ID | Trigger | Copy |
|---|---|---|
| F1 | MIME not in jpeg/png/webp/gif/avif | "That file isn't a photo we can read. Try a JPG, PNG or WebP." |
| F2 | size > 30 MB | "That photo is too large (over 30 MB)." |
| F3 | `createImageBitmap` rejects | "We couldn't open that photo. Try a different one." |
| F5 | worker error `E_NO_PIXELS` (fully transparent or empty image) | shown in the **tray** (the photo is already previewed), not the Add area. Title "No colors found" · Body "That photo has no visible colors. Try a different one." · primary **Choose another photo**; focus on that button, alert 150 ms later |
| F4 | more than one file dropped or picked | status toast: "One photo at a time. Using “{name}”." (focus keeps) |

## 5. Working, result, save

### 5.1 Working (tray)

Layout: the photo (alt "Your photo, {name}"), K placeholder swatches (`aria-hidden`), a text line, a progress bar,
and **Cancel** (text button). Never a bare spinner.

**Progress bar (A8):** `aria-hidden="true"`; the text line carries all meaning. Indeterminate while the engine loads
(`importScripts` gives no percentage); in thirds once stages arrive (`prepare` → `cluster` → `finish`), never a live
announcement. Under `prefers-reduced-motion: reduce` it is **static** (full-width solid bar, no animation). Cancel is
not a pause control.

| ID | State | Trigger | Copy | Actions | Focus | Announce |
|---|---|---|---|---|---|---|
| W1 | Queued, engine loading | photo valid, worker not `ready` | Line "Preparing the color engine (first time only)…" (later visits without "(first time only)"). Sub "Your photo is ready and waiting." | Cancel | **Keep** on the control used (it becomes `aria-disabled`, see below) | status, once |
| W1b | Slow first download | W1 > 10 s, first visit only | adds "This is a one-time download of about 11 MB." | Cancel | Keep | status |
| W2 | Working | `progress`, or `ready` while queued | Line from `stage` (table) | Cancel | Keep | status, one update per stage (never per tick) |
| W3 | Taking a while | W2 > 8 s | adds "Still working. Large photos can take a little longer." | Cancel | Keep | status |
| W4 | Cancelled | Cancel tapped | tray returns to H0 (or D1 of the newest entry); **the job's result is discarded when it arrives** (job id ignored; worker not terminated; nothing saved); toast "Cancelled" | — | *Add photo* | status |

Stage names (D-005): `prepare` → "Preparing the photo…", `cluster` → "Finding colors…", `finish` → "Building your
palette…". Any unknown value falls back to "Finding colors…".

Disabled add controls while working (A9): Add photo, Take photo, both sample buttons, drop and paste are
`aria-disabled="true"` (still focusable), each with `aria-describedby` pointing at the tray sub-line "Cancel to
choose a different photo." Pressing one writes that line to the status region once and does nothing else. U2
(Add controls disabled) does the same with the banner text "Reload to keep using the app.".

### 5.2 Done

| ID | State | Trigger | Shows | Copy | Actions | Focus | Announce |
|---|---|---|---|---|---|---|---|
| D1 | Result | `result` + C3 `finalizePalette` | the photo and its recolored version, palette list ordered by share, share bar (`aria-hidden`) | Heading (h2) **"Your palette, {n} colors"** (n = finished palette length, never K; "1 color") · caption "From {name}" · **Add another photo** (primary) · **Copy all** (secondary) | swatches, Copy all, Add another photo | the heading (`tabindex="-1"`) | the heading focus (below); no separate "Palette ready" |
| D2 | Saved | `savePhotoWithPalette` resolves | new first card in the library (no fly-in under reduced motion); visible text "Saved to your library" in flow (not a timed toast, never covering focus) | — | — | Keep | status only if the save finished more than 1 s after the result (below) |
| D3 | Swatch copied | tap swatch | a small "Copied" badge (`aria-hidden`) next to the swatch for 3 s; **swatch text and accessible name do not change** | — | — | Keep on the swatch | status "Copied {value}" (cleared, then written, so repeats speak) |
| D4 | Copy all | tap | "Copied" badge beside the button for 3 s; button text unchanged | — | — | Keep | status "Copied {n} colors" (one value per line, chosen format) |
| D5 | Not saved yet | save rejected (S1 or other) | palette stays; strip under the caption | "Not saved yet. Your palette is still here." · **Save again** (primary in the strip) | Save again; for S1 the S1 dialog also opens once | after the S1 dialog closes: *Save again*; otherwise: focus the button and alert 150 ms later (§0.2.2) | alert |
| D6 | Clipboard blocked | `writeText` rejects | a small popover (`role="group"`, `aria-label="Copy manually"`) with the value as selected text and the hint | "Press Ctrl+C or Cmd+C to copy." (the value has `aria-describedby` = the hint, so it is read with the focus) | Esc closes it | the selected value; after Esc back on the swatch | none (focus carries it) |

**Result announcement (A2/A10, D-010 F2):**
- Save finished **≤ 1 s** after the result: focusing the heading "Your palette, {n} colors" is the **only**
  announcement. "Saved to your library" is shown as visible text and **not** announced. No merged status.
- Save finished **> 1 s** later: write one status "Saved to your library." at that time.
- **A failed save (D5) is always announced** (alert, 150 ms after focus on *Save again*).
- Any status still queued from earlier stages (for example "Building your palette…") is **cancelled** the moment focus
  moves to the heading, and a late `progress` message after the result is ignored.
- On reload (D1 for the newest entry) nothing is announced.

**Swatch** (a `<button>` in an `<li>` in a `<ul>`): visible text = color name, value in the chosen format, and
"{p}%". Accessible name starts with the visible text: "{Name}, {value}, {p}%. Copy as {Hex|RGB|HSL}." When the
format is RGB or HSL the name also contains the hex ("…, hex #1d3557") so the swatch's identity does not change with
the setting. Text color on the swatch comes from C3 `textColor`. Value text is always visible (not color alone).

**Image alt text in D1 (B2):** original "Your photo, {name}"; result "Photo recolored with its {n} colors".

## 6. Errors during extraction (copy from C5)

Focus and announce per §0.2. "Dialog name" means the container-focus case (no alert).

| ID | Trigger | Pattern | Title | Body | Primary | Secondary | Focus | Announce |
|---|---|---|---|---|---|---|---|---|
| E1 | `VisionError` `E1`: `fatal` or no `ready` in 30 s | banner at top of Home; a queued photo stays in the tray with "Waiting for the color engine." | Couldn't start the color engine | Check your connection and try again. Your library is safe. | **Try again** (`client.restart()`) | **Details** (disclosure `<button>` with the technical message and *Copy details*) · **Reset app data** (link to `reset.html`) | the **Try again** button | alert: title + body, 150 ms after focus |
| E2 | `E2`: 20 s watchdog (worker was respawned) | inline in the tray, photo kept | That took too long | Try again, or use a smaller photo. | **Try again** (re-run the same photo) | — | the *Try again* button | alert: title + body, 150 ms after focus |
| E3 | `E3`: out of memory | inline in the tray; **app.js retries once** with `{maxSide:160, resultMaxSide:320}` | This photo is too big to analyze | We'll try again at a lower resolution. | (automatic; bar and "Trying again…") | — | Keep | status |
| E3b | second `E3` on the retry | inline in the tray | Still too big for this browser | Try a smaller photo. | **Choose another photo** | — | the button | alert, 150 ms after focus |
| E4 | `E_PIPELINE`, `E_BUSY` (queue cap; the UI disables Add while working, so it should never show) or any unknown code | inline in the tray, photo kept | Something went wrong | Try again, or use a different photo. | **Try again** | **Details** | the *Try again* button | alert, 150 ms after focus |

Mapping of worker codes (D-009): `E1`→E1, `E2`→E2, `E3`→E3 then E3b, `E_NO_PIXELS`→F5, `E_BUSY`→E4, `E_PIPELINE`→E4.

E1 with no photo queued: the banner stays until `ready`; then it is removed with no toast and focus goes to the
`<h1>` only if the banner held focus (§0.2.5). After a second failed *Try again* the banner adds the line "Still not
working? Reset app data may help." above the buttons (the Reset link then looks like a secondary button).

## 7. Camera

Show *Take photo* only when `navigator.mediaDevices?.getUserMedia` exists (secure context); otherwise it is absent,
not disabled. Never ask at launch.

On tap:
1. `navigator.permissions.query({name:'camera'})` (UNVERIFIED: not supported everywhere; if it throws, treat as `prompt`).
2. `granted` → open the sheet directly (C2a → C2).
3. `denied` → open the sheet showing C4.
4. `prompt` and setting `cameraPrimed` unset → C1; *Continue* sets `cameraPrimed` and calls `getUserMedia`.
5. `prompt` and `cameraPrimed` set → call `getUserMedia` directly.

In every camera dialog state C1 and C4–C7 focus goes to the **dialog title** (matches the build, audit F7); the title and description are the announcement. `getUserMedia({ video: { facingMode: 'environment' }, audio: false })`. The `<video>` has `aria-label="Camera
preview"`, `muted`, `playsinline`, no controls.

| ID | State | Trigger | Copy | Actions | Focus | Announce |
|---|---|---|---|---|---|---|
| C1 | Priming (first time) | tap *Take photo*, nothing remembered | Title "Use your camera to capture colors" · Body "Your photo stays on this device. It's never uploaded." · **Continue** (the one primary button; it opens the browser's own prompt) · "Not now" (close; Esc also closes) | Continue / Not now | the dialog title (`tabindex="-1"`); Continue is the next Tab stop | none |
| C2a | Starting | `getUserMedia` pending | "Starting camera…" in the sheet | Cancel | Cancel | status |
| C2 | Live preview | stream active | Hint "Point at something colorful, then tap the shutter." · big shutter button (name "Take photo", ≥ 44 pt) · **Cancel** · text button **Choose a photo instead** | shutter, Cancel, Choose a photo instead | the shutter button | status "Camera is on." only if focus was not already on the shutter |
| C3 | Captured | shutter | draw frame to canvas, `toBlob('image/jpeg', 0.9)`, **stop all tracks**, close sheet, enter flow at step 2 with default name "Camera photo, {d Mon yyyy}, {HH:mm}" | — | Keep (the former opener) | none |
| C4 | Denied (`NotAllowedError` or Permissions `denied`) | — | Title "Camera access is turned off for this site" · Body "To use it, allow the camera in your browser's site settings. You may need to reload the page after changing it." | **Choose a photo instead** (primary; first tab stop) · *Try again* (text, after it) | the dialog title (`tabindex="-1"`); the primary is the next Tab stop | none |
| C5 | No camera (`NotFoundError`) | — | Title "No camera found" · Body "Connect a camera, or choose a photo instead." | **Choose a photo instead** | the dialog title (`tabindex="-1"`); the primary is the next Tab stop | none |
| C6 | In use (`NotReadableError`) | — | Title "Your camera is being used by another app" · Body "Close that app, then try again." | **Try again** (primary) · *Choose a photo instead* (text) | the dialog title (`tabindex="-1"`); the primary is the next Tab stop | none |
| C7 | Other (`OverconstrainedError`, `AbortError`, anything else) | — | Title "The camera couldn't start" · Body "Choose a photo instead, or try again." | **Choose a photo instead** · *Try again* (text). For `OverconstrainedError`, Milo first retries once without `facingMode`. | the dialog title (`tabindex="-1"`); the primary is the next Tab stop | none |

*Choose a photo instead* closes the sheet and opens the file picker. If the picker is cancelled, focus returns to
the **Take photo** button on Home (the sheet's opener). The camera light goes off on C3, Cancel, Esc and
`visibilitychange` to hidden (stop every track, `srcObject = null`). The sheet never mimics the browser's prompt.

## 8. Reset app data (R1–R5): the `reset.html` page

Purpose: a last-resort way out when the app is stuck, without DevTools. One implementation: a static page
`public/reset.html` with its own module `public/js/reset-page.js` that imports **only `db.js`** (not `app.js`), so it
works when `app.js` fails or the library is blocked. No inline scripts or styles (D-003). It calls
`resetAppData({onBlocked})` (C4) and touches nothing outside this app's origin. `resetAppData` must not depend on a
successful `openDb()`. Quinn to confirm. UNVERIFIED: browsers queue `deleteDatabase` behind connections in other tabs
and fire `blocked` on the request; it completes once they close (MDN IDBFactory.deleteDatabase).

### 8.1 Where it can be reached

| Entry point | Visible when | Presentation |
|---|---|---|
| Settings › Data › **Reset app data** | always | `<a>` to `reset.html`, destructive style, last row |
| E1 banner | E1 shown | link "Reset app data" to `reset.html` |
| U1 banner | U1 shown | link "Reset app data" to `reset.html` (it will wait for the other tabs too, R4) |
| Boot-failure line | `app.js` did not start | see below |
| Resources › "If the app gets stuck" | always | link to `reset.html` |

All entry points navigate in the same tab. Leaving the page loses an unsaved palette (D5); Settings' help line under
the link says: "Deletes everything this app saved in this browser."

**Boot failure (A6).** `index.html` contains a static, initially `hidden` element: "Something went wrong while
starting the app. Try reloading the page. If that doesn't help, reset app data." (the last two words as `<a
href="reset.html">`), `role="alert"` content. A tiny external classic script `public/js/boot-guard.js` (no
dependencies, no inline code) un-hides it if `app.js` has not signalled readiness (`window.__appReady`) after 8 s or
an `error` event fires on the page. UNVERIFIED: exact mechanism is Milo's to confirm. `<noscript>`: "This app needs
JavaScript. Turn it on and reload." (no reset link).

### 8.2 States (on `reset.html`; page-level status/alert regions)

Page structure: `<h1>` "Reset app data" (focused on load, `tabindex="-1"`, so the page title and body are heard
once), body, then buttons in DOM order: **Cancel** (link to `index.html`, first Tab stop = the safe default),
*Export backup first* (text button, only if the library opens and has entries), **Reset app data** (destructive).

| ID | State | Trigger | Copy | Actions | Focus | Announce |
|---|---|---|---|---|---|---|
| R1 | Confirm | page load | Title "Reset app data?" · Body (library has entries) "This deletes every photo and palette saved in this browser, and your settings. This can't be undone. You may want to export a backup first." · Body (empty or can't be read) "This clears everything this app saved in this browser, and your settings. This can't be undone." | **Reset app data** (the one primary action, destructive style) · **Cancel** · *Export backup first* | the `<h1>`; first Tab stop is Cancel | none |
| R1b | Backup saved | Export finished (file `palette-library-YYYY-MM-DD.json`) | persistent line "Backup saved." under the buttons | — | back to *Export backup first* | status "Backup saved." |
| R2 | Resetting | Reset tapped | buttons disabled; line "Resetting…" (static bar) | none | the "Resetting…" line (`tabindex="-1"`) | none (focus carries it) |
| R3 | Done | `deleteDatabase` success | Title "App data reset" · Body "Everything saved in this browser was removed. You're starting fresh." | **Start fresh** (link to `index.html`) | the `<h1>` (now "App data reset") | none |
| R4 | Waiting for other tabs | `onBlocked` | Title "Close other tabs to finish" · Body "Another tab has this app open. Close it and the reset will finish by itself." | **Try again** (re-issues the request; harmless if the first is pending) · link "Back to the app" | the `<h1>` | none |
| R5 | Failed | request error | Title "Couldn't reset app data" · Body "Your browser didn't allow it. Clear this site's data in your browser settings, then reload." | **Reload page** | the `<h1>` | none |

R3, R4 and R5: after focusing the `<h1>`, write the body text into `#reset-status` (R3) or `#reset-alert` (R4, R5) about 150 ms later, so the instruction is spoken (audit F5). Esc has no special meaning (a page, not a dialog). After R3 the other tabs receive `versionchange` (U2). After reset,
first-run copy returns (the flags `engineSeen` and `cameraPrimed` are gone with the database).

## 9. Storage, updates, unsupported browser

| ID | State | Trigger | Pattern | Title | Body | Primary | Secondary | Focus | Announce |
|---|---|---|---|---|---|---|---|---|---|
| S1 | Library full | `DbError` `S1` on save, restore or import | dialog | Your library is full | Delete some palettes or export your library to free space. | **Manage library** (closes dialog, focuses the "Your library" heading, `tabindex="-1"`) | **Export** | the dialog title (`tabindex="-1"`); the primary is the next Tab stop | none |
| S2 | Persistence denied | `requestPersist()` false (after first save) | row in Settings › Library | Library may be cleared by the browser | Browsers can remove site data when space runs low. Export a backup to be safe. | **Export** | — | Keep | none |
| S3 | Library empty | 0 entries | empty state in "Your library" | Your library is empty | Photos you add show up here. If you cleared site data or use private browsing, palettes aren't kept. | **Add photo** | **Import backup** | Keep | none |
| U1 | DB upgrade blocked | `onBlocked` on open | banner | Finish updating | Close other tabs with this app open to continue. | — (auto-dismisses when unblocked) | link *Reset app data* | Keep | **status** (polite; focus not moved) |
| U2 | Old tab after `versionchange` | `onVersionChange` | banner; tab closes its DB connection; Add controls `aria-disabled` (§5.1) | A new version is ready | Reload to keep using the app. | **Reload** | — | the **Reload** button | **status**: title + body, 150 ms after focus |
| B1 | Unsupported browser | no Worker, IndexedDB or WebAssembly | full-page message replaces Home | This browser can't run the app | Color Palette Extractor needs a recent version of Chrome, Edge, Firefox or Safari. | **Open How it works** (link) | — | the `<h1>` | none |

Roles (D-009 S8): U1 and U2 are polite `status` banners; E1 (§6) stays an `alert` with focus on *Try again*. At most 2 banners are visible; the rest are behind the "{n} more" button (§1).

S3 (accepted, D-005) is the copy-deck row. B1 wording of "recent version" is UNVERIFIED until Tess's cross-browser
run. While U1 is shown, saving is not possible; the person can still add a photo and see D1, then D5.

## 10. Library

### 10.1 Library grid (M1)

- Heading "Your library" with "{n} photo(s)" (hidden at 0), the "Undo delete" button beside it (§10.2).
- Cards newest first (`listEntries()`): thumbnail with `alt=""` inside the card button, name, date, and visible
  text "{n} colors"; a decorative color strip (`aria-hidden`). The card button's name is "{name}, {date}, {n} colors".
  A separate **Delete** icon button (≥ 44×44 pt), name "Delete {name}, {date}". No swipe-to-delete.
- Loading: skeleton cards + line "Loading your library…" (status); after 3 s add "Still loading."
- 0 entries: S3.

### 10.2 Delete and Undo (M2, D-006)

| Step | Behavior | Copy | Focus | Announce |
|---|---|---|---|---|
| Delete tapped | Milo first reads the full entry with `getEntry(id)` (Blobs) and keeps it in memory, then calls `deleteEntry(id)` **at once**; the card leaves the grid | — | the **Undo delete** button | status "Palette deleted. Undo is the button next to Your library." |
| Undo available | A persistent button **Undo delete** beside the "Your library" heading, always in the same place. **No time limit.** It stays until the **next delete** (which replaces it; the earlier delete is then final) or until the page is left or reloaded | "Undo delete" | — | — |
| Undo tapped | `restoreEntry(entry)` (new db function, one readwrite transaction, same id); card returns in createdAt order; the button disappears | — | the restored card's open button | status "Restored" |
| Delete fails | persistent inline message under the heading (not a toast): "Couldn't delete that palette. Try again." with **Try again** and **Dismiss** | as left | the *Try again* button | alert, 150 ms after focus |
| Restore fails | persistent inline message: "Couldn't restore that palette." with **Try again** and **Dismiss**; if the cause is `S1` open S1 | as left | the *Try again* button | alert, 150 ms after focus |

No alert dialog for delete (HIG Alerts: common, undoable action). From Entry detail, Delete closes the dialog first
and then follows the same steps (focus lands on **Undo delete**).

### 10.3 Entry detail (M3), `<dialog>`

Trigger: tap a card; `getEntry(id)` → object URLs, revoked on close. The dialog has `aria-labelledby` = its title
(the name). On open, focus goes to the title (`tabindex="-1"`): the dialog name and the heading are both spoken once;
that is accepted. Content: title = name; date; **Original** (alt "Your photo, {name}") and **Result** (alt "Photo
recolored with its {n} colors"), each with a visible caption; the palette as in D1 (same swatches, D3 inside the
dialog's own status region); **Copy all** (secondary), **Delete** (destructive text button), **Done** (primary).
Esc closes. The body scrolls inside the dialog at 320 px with the title and Done reachable (Sable).

| ID | State | Copy | Focus | Announce |
|---|---|---|---|---|
| M3a | Loading entry | "Opening…" | dialog title | none (container focus) |
| M3b | Loaded | as above | dialog title | none |
| M3c | Entry missing | Title "That photo isn't here anymore" · Body "It may have been deleted in another tab." · **Done** | **Done** button | alert, 150 ms after focus |

Copying hex values: tap a swatch (D3) or *Copy all* (D4); the text follows Settings › Copy colors as.

### 10.4 Export and import

Reachable from Settings › Library and from S1, S2, S3 and the reset page. Export file name
`palette-library-YYYY-MM-DD.json`. **Import merges** (existing ids are kept). The "already here" count is not reported (the API returns only `photos`, `palettes`, `skipped`).

| ID | State | Trigger | Copy | Focus |
|---|---|---|---|---|
| X1 | Exporting | Export | line "Preparing your backup…" with static/indeterminate bar | Keep |
| X1b | Exported | file handed to the browser | **persistent** inline line in Settings: "Backup saved." with **Dismiss** (status also written inside the dialog) | Keep |
| X2 | Importing | file chosen | line "Adding photos from your backup…" | Keep |
| X2b | Imported | `importLibrary` resolves `{photos, palettes, skipped}` | **persistent** inline line with **Dismiss**: "Added {n} photo(s) to your library." · if `skipped` > 0: "Added {n} photo(s). {m} skipped because they couldn't be read." (singular "1 skipped"; if `n` is 0: "Nothing was added. {m} skipped because they couldn't be read.") | Keep |
| X3 | Bad file | not a backup | inline: "That file isn't a library backup." · **Choose another file** | that button (alert, 150 ms after focus) |
| X4 | Import hits quota | `DbError` `S1` | open S1 | S1 dialog |
| X5 | File too large | `DbError` `TOO_LARGE` (over 200 MB) | inline: "That file is too large to import." · **Choose another file** | that button (alert, 150 ms after focus) |

The import `<input type="file">` has a visible label "Import backup" (not an icon).

## 11. Settings (`<dialog>`)

Title "Settings" (focus on open: the title, `tabindex="-1"`; dialog `aria-labelledby` = title); close button **Done**
(primary). Contains its own status and alert regions (§0.3).

| Section | Row | Control | Copy |
|---|---|---|---|
| Colors | Number of colors | native `<input type="number" min="3" max="10">`, default 6 (setting `k`), visible label, help via `aria-describedby`, plus optional 44×44 buttons "Fewer colors" / "More colors" | Label "Number of colors" · help "Applies to the next photo you add. We may show fewer if a photo has few distinct colors." The UI shows the finished palette length, never K. |
| Colors | Color format | `<fieldset><legend>Copy colors as</legend>` with three radio inputs HEX / RGB / HSL; selected state shown by more than color (fill plus check or outline) | on change, status "Colors now shown as {RGB}" (once) |
| Library | Storage used | text from `estimateStorage()` | "{used} of {quota} used" · fallback "Storage details aren't available in this browser." |
| Library | Persistence | text; S2 when denied | granted: "Your browser will keep this library." |
| Library | Export / Import | two buttons | "Export backup" · "Import backup" |
| About | How it works / Resources | links | "How it works" · "Resources" |
| About | Privacy | text (P1) | Title "Your photos stay on this device" · Body "Colors are found right in your browser. Nothing is uploaded, and there are no accounts or trackers. Your library is stored only in this browser." |
| Data | Reset app data | `<a>` to `reset.html`, destructive style, last row | "Reset app data" · help "Deletes everything this app saved in this browser." |

K and format are saved with `setSetting`; a failure falls back to defaults silently.

## 12. Where the two pages are linked

| Page | Linked from | Link text |
|---|---|---|
| How it works (`how-it-works.html`) | Home footer nav; Settings › About; Resources intro; B1 | "How it works" |
| Resources (`resources.html`) | Home footer nav; Settings › About; end of How it works | "Resources" |
| Home | first link of both pages, visible text "Color Palette Extractor" (chevron in an `aria-hidden` span; no `aria-label`) | — |
| Reset page | Settings, E1, U1, boot-failure line, Resources | "Reset app data" |

Both pages share the footer nav: "How it works", "Resources" (`aria-current="page"` on the current one).

## 13. Keyboard, touch, system settings

- Tab order follows reading order. Esc closes any dialog and returns focus to its opener. `Ctrl/Cmd+V` pastes a
  photo on Home. No other shortcuts.
- Targets ≥ 44×44 pt (Sable); minimum 24×24 CSS px (WCAG 2.2). Text links inside a sentence are exempt; stand-alone
  links ("Details", "Reset app data") have at least 24×24 with spacing (D5).
- Reduced motion: no shimmer, no card fly-in, static progress bar. Reduced transparency: solid dialogs. Dark mode,
  200% text, text-spacing overrides (swatch labels do not clip, D3), 320 px width without horizontal scroll.
- **D1 Focus Not Obscured:** toasts, the banner area and any sticky header must not cover the focused element.
  Toasts sit in the page flow (below the library heading) or the page uses `scroll-padding-bottom` for them (Sable).
- **D2 Forced colors:** swatch chips use `forced-color-adjust: none` and a 1 px `CanvasText` border, with the value text
  still visible; focus rings are `outline`, not box-shadow only (Sable).
- **D6** see §0.2.6. **D4:** the destructive button on the reset page is named "Reset app data" and is never the
  first Tab stop.
- Live regions: §0.3.

## 14. Acceptance checks (for Tess and Noor, via Juno)

1. The photo preview appears within 100 ms of choosing a file, even while the engine loads (W1).
2. No state shows only a spinner: each has a line of text. The progress bar is `aria-hidden` and static under
   reduced motion.
3. Every error in §4, §6, §7, §8, §9 has exactly one primary button and the focus target listed.
4. With the camera denied, *Choose a photo instead* opens the file picker; cancelling the picker returns focus to
   **Take photo**; the camera light is off on every exit.
5. **A1:** with Settings open, copying a swatch (and "Backup saved") is spoken once from the region **inside** the
   dialog (NVDA and VoiceOver). Entry detail does the same.
6. **A2/F2:** each error state is heard once, in full, with focus where listed. After a fast save (≤ 1 s) the only
   live-region write after the result is none: the heading focus is the announcement; no "Building your palette…" or
   merged status follows. After a slow save one status "Saved to your library." is written.
7. **A3:** delete a palette with the keyboard only: focus lands on **Undo delete** (0 extra Tab presses); Undo still
   works after 30 s; Undo restores the card in place (same id); a second delete replaces the Undo; a reload removes it.
8. **A5:** after copying a swatch, its text and accessible name are unchanged; the "Copied" badge is `aria-hidden`; one
   status "Copied #hex" is spoken, and copying the same swatch twice speaks twice.
9. **A6:** with `app.js` blocked (request blocked in test), the boot-failure line appears and its link opens
   `reset.html`, where reset works; `<noscript>` text has no link; `reset.html` imports no `app.js`; no inline script
   anywhere (CSP report empty).
10. Reset: Cancel is the first Tab stop; R3 shows after success; after *Start fresh* the library is empty and first-run
    copy returns; R4 appears with a second tab open and completes when it closes.
11. Reload shows the newest palette with no announcement.
12. Forced colors (`forcedColors: 'active'`): swatches visible with a border, text readable.
13. axe-core passes on Home in H0, W1, D1, E1, on Settings, Entry detail, C1, C4, S1, `reset.html` (R1, R4) and both
    pages; plus manual checks for A1, A2, A3 (axe cannot see them).
14. **S8:** with U1 and U2 and E1 all raised, at most 2 banners are visible, a "{n} more" button (name "{n} more
    messages", `aria-expanded`) reveals the rest; U1 and U2 write to the status region, E1 to the alert region with
    focus on *Try again*.
15. **F5/E_BUSY:** a fully transparent image shows "No colors found" in the tray with *Choose another photo*; an
    `E_BUSY` result shows E4.
16. **Import:** a file over 200 MB shows "That file is too large to import."; a partly bad backup shows the "skipped"
    line.
17. The 404 page (§16) has one `<h1>`, one link home, no script.

## 15. Open items for Juno

Closed by D-005…D-010: stage names, E3 retry, K range, import merge, export name, S3, Cancel, R1 focus, banner roles
and count, result announcement rule, camera focus, TOO_LARGE and skipped copy, `E_BUSY`/`E_NO_PIXELS` mapping.

Re-stated:
1. Quinn: `resetAppData` works without a prior `openDb()`; `exportLibrary()` reachable from `reset.html` only when the
   library opens. Done in the build per the audit (UNVERIFIED by me).
2. Milo: audit F3 (one channel for inline errors), F4 (D6 hint read with the value, Esc returns to the swatch), F5
   (reset R3–R5 body into the live region) are copy-and-behavior rules now written in §0.2.5, §5.2 D6, §8.2.
3. Sable/Milo: audit F1 (Delete icon over a photo needs an opaque disc) and F6 (unstick sticky header/footer below
   480 px height) are visual and not specified here.
4. Tess: B1 "recent version" wording after the cross-browser run; click all external links.
5. UNVERIFIED: screen-reader behavior of A1/A2/F2; `permissions.query` camera support; `deleteDatabase` blocked
   behavior; the 404 page getting header rules on Netlify (D-010 F10).

## 16. Static 404 page (`public/404.html`)

No scripts. Uses `tokens.css` and `app.css`; same top bar link and footer nav as the other text pages (frame in
`pages-copy.md`). `<title>`: "Page not found — Color Palette Extractor". Copy:

- `<h1>`: "Page not found"
- Line: "That page doesn't exist. The app is still here."
- Link (an `<a>`, the one primary action): "Go to Color Palette Extractor" (to `index.html`).

Focus: normal page load (nothing moved). No live regions needed.
