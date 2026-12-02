# Accessibility audit of the built app

Auditor: Noor (accessibility-expert). Date: 2026-12-02. Standard: WCAG 2.2 AA.
Build under test: working tree of `claude/happy-tesla-kszhf7` served with `scripts/serve-local.mjs` (real `netlify.toml` headers), Chromium via Playwright. Tests: `tests/a11y/` (README there). No screen reader was available: "announced" below means text written to a live region (recorded with timestamps) plus focus changes, which is what a screen reader receives. Screen-reader behavior stays UNVERIFIED (NVDA + Firefox/Chrome, VoiceOver + Safari still to do).
Owners: Milo = `public/*.html`, `js/app.js`, `js/ui/*`, `styles/app.css`; Sable = `tokens.css`; Wren = copy.

## Verdict

The build is in good shape: **axe-core reports 0 violations (wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa) in 60 page-state runs** (10 states x 6 modes) plus the S1 and camera dialogs, and all of my earlier High and Medium asks that I could test are fixed on the real pages. I found **no High** issues and **seven** real defects (4 Medium, 3 Low), plus several things I could not exercise. The most important fixes: the Delete icon on library thumbnails disappears on some photos (1.00:1), two double-speak patterns (D1 and the F1-F3 inline errors), and the clipboard-blocked popover and reset result states that never tell a screen-reader user what to do.

## What was run

| Run | Scope | Result |
|---|---|---|
| `axe-matrix.mjs` | H0 empty, D1 result, entry dialog open, Settings open, working (engine slowed, W1), E1 banner (engine blocked), How it works, Resources, reset R1, reset R3 | 0 violations in every mode |
| modes | light, dark, reduced motion, forced colors (`forcedColors: 'active'`), 320 px wide, 200 % zoom (640x400 CSS px) | as above; no horizontal page scroll at 320 px or 640 px on any state |
| `dialogs.mjs` | S1 library full and camera dialog, light, dark, forced, 320 px | 0 violations; name, description and in-dialog live regions present; focus on title |
| `behavior.mjs` | keyboard-only main flow, delete/Undo, Settings, reset, camera denied, clipboard blocked, text spacing, sticky focus, target size, forced colors, reduced motion and transparency, static pages | 75 checks, results below |

axe "incomplete" items are only `color-contrast` on glass surfaces (axe cannot resolve a translucent backdrop). These are covered by Sable's measured table, which I signed off (`a11y-review-sable.md`). I re-measured one case the table does not cover: see F1.

## Earlier findings re-checked on the real pages

| Earlier item | Result on the built app |
|---|---|
| A1 live regions inside every dialog | **Fixed.** Copy inside the entry dialog wrote exactly one status, in `#entry-dialog`; Settings format change wrote "Colors now shown as RGB" inside `#settings-dialog`; all four dialogs contain a status and an alert region. |
| A2 single announcement rule | **Partly.** E1 is right (focus on Try again at 57 ms, one alert at 237 ms). **D1 and F1-F3 still double-speak, see F2 and F3.** |
| A3 Undo without a time limit | **Fixed.** Delete moves focus to the persistent "Undo delete" button, one status "Palette deleted. Undo is the button next to Your library.", button still visible 9 s later, Enter restores and focus returns to the card. |
| A5 Copied badge | **Fixed.** Badge appears, swatch accessible name and text unchanged, one status "Copied #hex". |
| A7 dialog focus (title on open, Tab stays in, Esc returns focus) | **Fixed.** Entry, Settings and camera all verified; focus returns to the opener. |
| A9 aria-disabled add controls | Present in code (`aria-disabled` + `aria-describedby`); working-state behavior not driven past W1. |
| B1 card names | **Fixed.** Card button name "name, date, n colors"; thumbnail `alt=""`; Delete name "Delete name, date". |
| B2 swatch name | **Fixed.** "Brown, #a57932, 29%. Copy as HEX." matches the visible text; hex included for RGB and HSL formats. |
| B3 / S3 settings controls | **Fixed.** Number input with Fewer/More buttons, radio group with arrow keys, selected segment has a 2 px ink border (not fill only), field and track borders are 1 px rgb(122,122,128) (about 4.3:1). |
| D1 / S1 focus not obscured in dialogs | **Fixed for AA.** `scroll-padding` 88/84 px is now on the dialogs. 0 of 61 Settings stops and 0 of 48 entry-dialog stops were entirely hidden at 320x256, 320x568 and 1280x800. See F6 for the remaining usability problem at 400 % zoom. |
| D2 forced colors | **Fixed.** Swatch keeps its exact fill with a system border, focus indicator is an `outline`, axe clean. |
| A8 / S6 reduced motion | **Fixed.** In the slowed working tray, no running animation longer than 100 ms or with more than one iteration. |
| Reduced transparency | **Fixed.** Glass surfaces compute to solid `rgb(255,255,255)` and `blur(0px)`; exception F1 below. |
| S2 badge under text spacing | **Fixed.** No overlap or clipping with the WCAG text-spacing values at 320 px and 1280 px (88 px swatches). |
| E1 back link name | **Fixed.** Visible text "Color Palette Extractor", chevron `aria-hidden`, no `aria-label`. |
| E2 Resources link text | **Fixed.** Descriptive link text with the path as a suffix, no bare URLs, no "click here"; footer is a `nav` with a list; `aria-current` set. |
| A6 reset without app.js | **Fixed.** `reset.html` imports only `db.js`; the noscript text has no reset link. |
| Region fix for the E1 banner at 320 px | **Verified.** Banner is inside `<main>`; axe clean at 320 px. |

---

## Findings

### F1 (Medium) Delete icon on a library thumbnail is invisible on some photos
- WCAG: 1.4.11 Non-text Contrast (AA).
- Where: Home, library grid, `.card__delete` (`btn--icon glass`, positioned absolutely over the thumbnail); `js/ui/library.js`, `styles/app.css`.
- Evidence: the button's background computes to `rgba(120,120,128,.14)` light and `.32` dark (the translucent `--fill`, not the glass material), and sits directly on the photo. I uploaded solid-color photos and sampled the pixels behind the icon with the icon hidden: icon `#111114` over a black photo **1.00:1** (light mode); icon `#f5f5f7` over a white photo **1.36:1**, over yellow **1.59:1**, over mid-gray **3.72:1** (dark mode). Light mode over mid-gray is 4.71:1. Anyone with low vision, or anyone on a dark/bright photo, cannot see where Delete is. (Keyboard and screen-reader users are fine: the button has a good name. The same action is also in the entry dialog.)
- Fix (Milo + Sable): give the button an opaque disc: `background: var(--surface); border: 1px solid var(--hairline); box-shadow: var(--shadow-1)`, with `--ink` glyph (about 15:1 on `--surface`), in every mode; or move it out of the thumbnail into the text row beside the card name. Under forced colors use `Canvas`/`CanvasText`. Re-run `behavior.mjs` K6 and add a pixel check with black and white fixture photos.

### F2 (Medium) D1: the result heading gets focus and a status speaks within about 110 ms
- WCAG: 4.1.3 Status Messages; this is my A2 rule 5.
- Where: result state after a fast save; `js/app.js` `onResult` (`resultTitle.focus()`) followed by `saveResult` (`announce(S.merged(...))`).
- Evidence (recorded sequence, ms after the click): `364 Preparing the photo...`, `381 Finding colors...`, **`777 FOCUS h2#result-title` ("Your palette, 6 colors")**, `778 STATUS Building your palette...`, **`887 STATUS Palette ready, 6 colors. Saved to your library.`** The person hears the heading, then "Building your palette", then the merged status repeating the count. Milo flagged this risk; it reproduces on every fast save (the save finishes under 1 s).
- Fix (Milo): keep the focus move (the Cancel button that had focus disappears) and the count-in-heading, and **do not** write the merged status when the save completes within the first second; the in-flow toast already shows "Saved to your library", and the library gains an item. If you want the saved fact spoken, put it in the heading ("Your palette, 6 colors. Saved." is not worth it): do it by `announce(S.savedPlain)` only when the save finishes more than about 2 s after the heading was focused. Also ignore a late `progress` stage ("Building your palette...") after the result is shown: `updateTray` already exits when not working, but the stage text is written on the same tick as the result, so check `job` before announcing in the progress callback.

### F3 (Medium) F1-F3 inline errors are announced twice
- WCAG: 4.1.3.
- Where: Home add area, `#add-error` (`role="alert"`) and `showAddError` in `js/app.js` (`alertAfterFocus` writes the same text to the page alert region). Same pattern in the library note: `#library-note` has `role="alert"` and `showNote` in `js/ui/library.js` also calls `alertAfterFocus` (read from code; not driven because it needs a failing delete).
- Evidence: uploading a `.txt` file wrote "That file isn't a photo we can read..." to `#add-error` at 119 ms (twice, icon and text node) and again to the page alert region at 299 ms.
- Fix (Milo): choose one channel. Remove `role="alert"` from `#add-error` and `#library-note` (plain `<p>`; keep the text visible), and keep `alertAfterFocus` (focus on the button, alert 150 ms later, per rule 2). Alternative: keep the inline `role="alert"` and delete `alertAfterFocus`, but then the text is spoken before or instead of the focus announcement, which is what rule 2 avoids.

### F4 (Medium) Clipboard-blocked popover (D6): the instruction is never announced and Esc drops focus to the page
- WCAG: 4.1.3; 2.4.3 Focus Order; 3.3.1.
- Where: `js/ui/swatches.js` `showPopover`.
- Evidence (clipboard forced to reject): focus moves to a bare `<span tabindex="-1">` containing only the hex, so a screen reader says "number sign a 5 7 9 3 2" and nothing else. "Press Ctrl+C or Cmd+C to copy." sits in a sibling span, not associated and not in a live region; no live write occurred. Pressing Esc removed the popover but focus ended on `<body>` instead of the swatch (the code intends `returnFocus.focus()`; it did not take effect).
- Fix (Milo): (1) `announce(S.clipboardBlocked, 'status')` when the popover opens, or give the value span `aria-describedby` pointing at the hint span (preferred: the hint is read with the focus). (2) Fix the Esc path: call `returnFocus.focus()` after the popover is removed (and make sure the `blur` handler that also calls `close()` does not run first and leave focus nowhere), and verify with Tab: the swatch must hold focus after Esc. (3) Give the popover `role="group"` and `aria-label="Copy manually"` so the value and hint read as one unit.

### F5 (Medium) Reset page R3, R4, R5: only the heading is read, so the instructions are lost
- WCAG: 4.1.3; 3.3.3 Error Suggestion.
- Where: `reset.html` / `js/reset-page.js` `show()` (focuses the `h1` after replacing the content).
- Evidence: after "Reset app data", the sequence recorded no live-region write at all; only the focus move to `h1#reset-title` ("App data reset"). The body text "Everything saved in this browser was removed. You're starting fresh." is never spoken, and in R4 ("Close other tabs to finish") and R5 ("Your browser didn't allow it. Clear this site's data in your browser settings, then reload.") the body is the instruction. R2 ("Resetting...") is fine: focus goes to a labelled line.
- Fix (Milo): in `show()`, after focusing the heading, write the body text into the existing `#reset-status` (R3) or the existing but unused `#reset-alert` (R4, R5, role alert), about 150 ms later (rule 2). Alternatively make the focus target a `tabindex="-1"` wrapper whose accessible name is the title and whose description is the body.

### F6 (Low) Sticky header and footer leave a very small scroll window at 400 % zoom
- WCAG: 1.4.10 Reflow (usability); 2.4.11 passes at AA.
- Where: entry detail and Settings dialogs at 320x256 (400 % of 1280x1024).
- Evidence: at 320x256 the entry dialog's sticky title is 80 px and the sticky footer 120 px of a 238 px dialog, leaving a 38 px window for content (Settings: 80 + 76, an 82 px window). No focused element was entirely hidden (0/48, 0/61), but all 48 swatch stops were partly covered. This is the 400 % zoom case the criterion exists for; people with low vision will find the dialog hard to read.
- Fix (Sable/Milo): below `max-height: 480px` release the stickiness: `@media (max-height: 480px) { .sheet-sticky-top, .sheet-sticky-bottom { position: static; } }`, so the whole dialog scrolls as one document. Keep the sticky behavior on taller viewports.

### F7 (Low) Camera sheet: focus and priming not fully exercised
- WCAG: 2.4.3; 3.3.1.
- Where: camera dialog (`js/ui/camera.js`).
- Evidence (headless Chromium with camera permission denied): Take photo goes straight to the denied state (the Permissions API reports `denied`, so priming is correctly skipped). Focus is on the dialog title; the primary "Choose a photo instead" is the next Tab stop. Wren's spec puts focus on the primary button; under my rule 1 (focus a named container, no alert) the title focus is acceptable and the dialog is named and described (`aria-labelledby` + `aria-describedby`), so I do not count this as a defect, but the spec and build disagree: update Wren's C4-C7 focus column to "title". Verified: Esc returns focus to Take photo; no active stream afterwards; recovery buttons exist.
- Not verified: C1 priming Continue, the real browser prompt, live preview (C2) with the fake camera, shutter by keyboard, "Choose a photo instead" opening the file picker and returning focus when the picker is cancelled.

---

## Passes worth recording

- **Keyboard order and focus:** the first Tab stop is the skip link, then Settings, Add photo, Take photo, samples, import, empty-state buttons, footer links. Every checked stop has a 3 px outline. Dialogs open with focus on the title, keep Tab inside, and Esc returns focus to the opener (entry, Settings, camera). The settings number input responds to ArrowUp, the format radios to arrow keys.
- **Targets (2.5.8):** no interactive element below 24x24 in H0, D1 or Settings; none below 44x44 either (the HIG target).
- **Reflow (1.4.10):** no horizontal scroll at 320x640 or 640x400 on Home, D1, E1, both text pages and both dialogs, and none inside the dialogs at 320x256.
- **Text spacing (1.4.12):** swatch labels and the Copied badge fine at 320 px and 1280 px.
- **Static pages:** one `h1`, skip link, `header/main/footer/nav`, `aria-current`, no vague or bare-URL link text, no `target=_blank`. How it works is 375 words (pages-copy said 376: fine).
- **Privacy side effect:** no console or page errors in any run.

## Not tested (open)

E2 and E3/E3b tray errors (need a forced worker failure); U1 and U2 banners (need a second tab upgrading the database); S1 reached through a real quota error and D5 "Save again"; import and export flows (file download, X1-X3 announcements inside Settings); drag-and-drop and paste intake (H2, H3); reduced-motion rendering of the swatch pop-in; Safari and Firefox; real Windows contrast themes; screen readers; the `?test` hooks were used only to open the app, not to alter behavior. A natural next step is to inject a failing worker through `window.__app.vision` (`?test`) for the E2/E3 states.

## Findings table

| ID | Sev | WCAG | Page / state | Owner | One-line fix |
|---|---|---|---|---|---|
| F1 | Medium | 1.4.11 | Home, library card Delete icon over photo | Milo + Sable | opaque `--surface` disc with hairline, or move out of the thumbnail |
| F2 | Medium | 4.1.3 | D1 after fast save | Milo | no merged status within 1 s of the heading focus; skip late stage text |
| F3 | Medium | 4.1.3 | F1-F3 inline error, library note | Milo | one channel: drop `role="alert"` on the inline elements |
| F4 | Medium | 4.1.3, 2.4.3 | D6 clipboard blocked | Milo | announce the hint or `aria-describedby`; fix Esc focus return |
| F5 | Medium | 4.1.3, 3.3.3 | reset R3, R4, R5 | Milo | write body text to `#reset-status` / `#reset-alert` after focusing the heading |
| F6 | Low | 1.4.10 | dialogs at 400 % zoom | Sable / Milo | unstick header and footer when `max-height <= 480px` |
| F7 | Low | 2.4.3 | camera sheet | Wren | align C4-C7 focus column with the build (title focus); test C1, C2 with the fake camera |

## Reproduce
```bash
node tests/a11y/axe-matrix.mjs /tmp/axe.json                 # 10 states x 6 modes
node tests/a11y/behavior.mjs /tmp/behavior.json              # keyboard flow and behaviour checks
node tests/a11y/dialogs.mjs                                  # S1 and camera dialogs
# needs Playwright (preinstalled) and axe-core at $AXE_JS (default path in tests/e2e/helpers.mjs)
```


---

## Re-check after fixes (2026-12-02, second pass)

Re-run after Milo's and Sable's fix pass: `AXE_JS=... node tests/a11y/axe-matrix.mjs`, `behavior.mjs`, `dialogs.mjs`, and the new `recheck.mjs` (speech order through the live regions vs focus changes, banners, 404, delete chip, F6). The axe path comes only from `AXE_JS`; without it the axe scripts print a visible "SKIPPED" line and exit. No machine path is hard-coded in `tests/a11y`.

**Result: axe 0 violations in 60 of 60 page-state runs (6 modes), 8/8 dialog runs, `/404.html` and a missing path clean, behavior 75/75 PASS after I corrected two of my own checks (the D6 check now accepts the hint as `aria-describedby`; the transparency check treats `blur(0px)` as no blur), recheck 29/29 PASS.** F1 to F6 are all confirmed fixed. Two small new items below.

| Finding | Status | Evidence (speech order = live-region writes and focus changes, ms from click) |
|---|---|---|
| F1 delete icon | **Fixed** | Icon vs backdrop worst case over white, black, yellow and mid-gray photos: light 9.50 to 18.85:1, dark 9.50 to 16.44:1 (was 1.00:1 and 1.36:1). |
| F2 D1 double speak | **Fixed** | Fast save: `Preparing the color engine`, `Preparing the photo`, `Finding colors` (all before the result), then `FOCUS h2#result-title`, then nothing for 2.5 s; the visible toast says "Saved to your library". Slow save (canvas encode delayed 1.6 s): focus on the heading, then exactly one status "Saved to your library." |
| F3 inline errors | **Fixed** | Invalid file: `FOCUS button#add-btn`, one alert at +181 ms; no `role` on `#add-error` or `#library-note`. |
| F4 popover | **Fixed** | Focus on `.popover__value` with `aria-describedby` pointing at "Press Ctrl+C or Cmd+C to copy."; Esc returns focus to the swatch (checked at four timings). |
| F5 reset | **Fixed** | R3: `FOCUS h1#reset-title` at 533 ms, then "Everything saved in this browser was removed. You're starting fresh." once, in `#reset-status` at 714 ms. R4 (blocked by another connection): title "Close other tabs to finish", body written once to `#reset-alert`. |
| F6 sticky at 400 % zoom | **Fixed** | At 320x256 both dialogs have `position: static` header and footer. |
| E1 | **Unchanged and correct** | `FOCUS button#e1-retry` at 70 ms, one alert at 251 ms; `data-testid="e1-retry"` present. |
| E2 (`?test&jobTimeoutMs=1`) | **Works** | Tray shows "That took too long / Try again, or use a smaller photo." with Try again focused (537 ms) and one alert (718 ms); axe clean. |
| 404 | **Clean** | `/no-such-page` returns 404 with title "Page not found - Color Palette Extractor", one `h1`, `main`, skip link, return links; axe 0 violations. |

### New items

**G1 (Low, Milo) U2 banner: role and speech disagree, and it takes focus.** After a version upgrade from another connection, the U2 banner has `role="status"` (Sable's S8 mapping), but `showBanner` is called with `focusIndex: 0`, so focus jumps to "Reload" and the text is written to the **alert** region ("A new version is ready. Reload to keep using the app."), 3.6 s after the person had focus on a swatch. U1 uses the polite status channel correctly. Decide and align: (a) treat U2 as non-urgent: no focus move, announce through the status region (consistent with `role=status`); or (b) keep the focus move and the alert, and give the banner `role="alert"` as Wren's spec says. I recommend (a) because the app already disables adding and the Reload button stays reachable in the banner area; stealing focus mid-task is the larger cost. The "{n} more messages" button could not be exercised (only two banners were reachable: E1 + U2, both rendered, axe clean); please add a Tess test for three banners and for the button's `aria-expanded` and name.

**G2 (Info) Stale polite statuses before an error alert.** In the E2 run (a 1 ms timeout, so artificial) the statuses "Preparing the photo..." and "Preparing the color engine..." were written 24 ms after the focus moved to Try again and 150 ms before the E2 alert. With the real 20 s timeout the progress callbacks are long finished, so this is not expected in practice; if it is cheap, call `cancelAnnouncements()` at the start of `trayError` (as `onResult` does) so nothing queued can speak between the focus and the alert.

### Still not covered
Screen readers; E3/E3b via a forced out-of-memory; U1 with a real blocked upgrade; S1 through a real quota error and D5; import and export announcements inside Settings; drag/drop and paste; the live camera with the fake device; Safari and Firefox; real Windows contrast themes. `tests/a11y/recheck.mjs` is the place to add the E3 and U1 cases.
