# Accessibility review of Wren's design spec

Reviewer: Noor (accessibility-expert). Date: 2026-12-02. Standard: WCAG 2.2 AA.
Reviewed: `docs/design/flow-and-states.md` (cited as FS §x) and `docs/design/pages-copy.md` (cited as PC).
Method: read both files against `knowledge/accessibility-expert/` (WCAG note, live-region rules from MDN, examples 01 and 02) and D-001.
Not done: no screen reader pass (there is no built UI yet). Items that depend on screen-reader behavior are marked UNVERIFIED with the test that settles them.
Wren fixes the spec. Severity: **High** = blocks a user group or breaks an A-level criterion; **Medium** = AA failure risk or a confusing experience; **Low** = polish.

## Verdict

The spec is strong. Focus targets, safe default focus in destructive dialogs, text on every state, camera-denied fallback, real buttons, a swatch name that carries color name, hex and share, and a keyboard-operable Delete button are all present. Six things need to change before Milo builds: A1 (live regions inside modal dialogs), A2 (focus move plus alert double speaking), A3 (the 5 s Undo), A4 (the sample "menu"), A5 (swatch "Copied" text swap) and A6 (boot-failure reset link). The rest are smaller.

## Pass list (checked, no action)

- Drag and drop (H2) has a non-drag alternative (Add photo, paste), so 2.5.7 Dragging Movements is met.
- Swatches are `<button>` in `<ul>/<li>`, HEX always visible (1.4.1), name pattern matches the accessibility-wcag skill.
- Reset R1 puts focus on Cancel and uses `alertdialog` (3.3.4 error prevention for a destructive action).
- Camera: never asked at launch, priming is honest, tracks stopped on every exit, denied path ends in a keyboard-reachable file picker (4 and 7 below).
- Delete is a real button (44x44), with no swipe-only path (2.1.1, 2.5.1).
- Engine loading never blocks upload; no state is a bare spinner.
- Reduced motion and transparency are named in FS §13.

---

## A. Announcements and focus

### A1 (High) Live regions outside a modal dialog are inert, so announcements made while a dialog is open are lost
- WCAG: 4.1.3 Status Messages (AA); 4.1.2.
- Where: FS §13 ("one persistent `status` region and one persistent `alert` region mounted at load") against every state inside a `<dialog>`: C1–C7, R1–R5, S1, M3a/M3c, D3/D4 inside Entry detail, X1–X3 and Settings.
- Problem: `showModal()` makes everything outside the dialog inert (checked: a button outside a modal dialog cannot take focus; example 02 and a scratch run of mine). Inert content is removed from the accessibility tree, so text injected into a page-level region while a dialog is open is not spoken. UNVERIFIED for specific screen readers; verify with NVDA+Firefox/Chrome and VoiceOver+Safari by injecting text into a page-level region with a modal open.
- Fix: put a persistent, empty `role="status"` (plus redundant `aria-live="polite"`) and a persistent `role="alert"` region **inside each dialog** (and keep the page-level pair for the page). The JS "announce(text, kind)" helper writes to the region that belongs to the topmost open dialog, else the page. Toasts shown while a dialog is open (Copied in Entry detail, Backup saved) must be inside that dialog too. Add to FS §13 and to the acceptance checks.

### A2 (High) Focus moves to a target and an alert repeats the same words (double speaking, or one cut off)
- WCAG: 4.1.3; 3.3.1 Error Identification; MDN live-region guidance (`role="alert"` alone, no duplicate).
- Where: E1 (focus banner title + alert), E2, E4, C4–C7, R4, R5, S1, U2, B1 (focus title + alert), D1 (focus heading + status "Palette ready"), W1 (focus tray heading + status), M3c, F1–F3 (focus Add photo + alert).
- Problem: when focus lands on an element whose text is the same message, the person hears it twice. Worse, a focus change and an assertive alert at the same moment often cancel each other; which one wins differs per screen reader. UNVERIFIED which; the pass criterion below settles it.
- Fix (one rule for the whole spec, add to FS §0):
  1. If focus **moves into a named container** (dialog with `aria-labelledby` + `aria-describedby`, or a heading), **do not also announce**. The dialog name and description are the announcement. This covers C1, C4–C7, R1, R3–R5, S1, M3c, B1.
  2. If focus **moves to a button** because the old focus target disappeared (E2, E4, E3b, D5, F1–F3), put the full message (title + body) in the alert region, and move focus **first**, then write the alert text about 150 ms later so the alert is not swallowed. Do not make the title and body focusable as well.
  3. If focus **stays** (E3 status, W3, U1, toasts), announce only.
  4. Banners (E1, U2): focus the **primary button**, not the title; alert carries title + body. Drop `tabindex="-1"` on the banner title.
  5. D1: make the heading itself say the count ("Your palette, 6 colors"), focus it, and drop the separate "Palette ready" status. W1: keep the status, do not move focus to the tray heading (focus stays on the control that was used, which becomes `aria-disabled`; see A9).
- Test: NVDA and VoiceOver, hear each state once, in full.

### A3 (High) The 5 s Undo toast is a time limit and is too short for keyboard and screen-reader users
- WCAG: 2.2.1 Timing Adjustable (A); 2.1.1; 4.1.3; 2.4.11 Focus Not Obscured (see A12).
- Where: FS §10.2 (M2), the "Couldn't delete" toast with Try again, and acceptance check 5.
- Problem: after Delete, focus moves to the next card, so reaching the Undo button needs many Tab presses (the toast is somewhere in the DOM) in under 5 s. A screen-reader user is still hearing "Palette deleted" at second 3. The spec has no way to turn off, adjust or extend the limit. Deletion is not "essential real-time"; no 2.2.1 exception applies. 5 s is a problem.
- Fix (any one; preferred first):
  1. **Remove the time limit on the ability to undo.** Hide the entry at once, keep it pending, and commit `deleteEntry(id)` only on: the next delete, another navigation action, `pagehide`/hidden, or the person dismissing the undo message. Show a persistent **"Undo delete"** button directly beside the "Your library" heading (always in the same place, reachable at the first Tab stop inside the library section) that stays until one of those events. The toast is then only an announcement, and may disappear, because the action does not.
  2. If a timer must stay: at least 10 s, paused while the toast or any of its children has focus or hover, and the toast is the **first focusable element after the deleted card's position** or focus goes to Undo (the deleted card's own focus is gone anyway, so moving focus to Undo is defensible). This is weaker than fix 1.
- Announcement: status "Palette deleted. Undo is the button next to Your library." (no timer words).
- Also: the "Couldn't delete ... Try again" toast carries an action, so it must not auto-dismiss; make it a persistent inline message with a Dismiss button.
- Entry detail (M3) Delete: after the sheet closes, the opener card is deleted, so focus is lost. Specify the same target as §10.2 (next card's open button, else previous, else the heading).

### A4 (Medium) "Try a sample" opens a "two-choice menu"
- WCAG: 2.1.1; 4.1.2 Name, Role, Value.
- Where: FS §3 H0.
- Problem: a menu (`role="menu"`) needs arrow-key, Home/End, Esc and focus-return behavior that is easy to get wrong; two items do not need it.
- Fix: no menu. Show two plain text buttons, "Try the Fruits sample" and "Try the Baboon sample" (visible text equals name), or a `<details>` disclosure holding the two buttons. Add the Esc/focus-return behavior only if you keep a disclosure.

### A5 (Medium) The swatch label swaps to "Copied" for 1.5 s
- WCAG: 1.4.1; 4.1.3; 2.2.1 (timed content); 2.5.3 Label in Name.
- Where: FS §5.2 D3 ("swatch button text changes to 'Copied' for 1.5 s") and D4.
- Problem: the hex, name and share vanish from the swatch for 1.5 s (low-vision and zoomed users lose the information), the button's accessible name changes while focused (some screen readers re-announce it on top of the status "Copied #…", which is double speaking), and the label is not readable in 1.5 s at 400% zoom.
- Fix: keep the swatch text and the accessible name constant. Show "Copied" as a small badge or check mark overlaid or beside the swatch (the badge is `aria-hidden`), and announce through the status region only: "Copied #1d3557". Keep the status text for at least 3 s of region lifetime (not relevant to speech) and clear the region afterwards so repeat copies of the same value re-announce (clear, then write on the next tick).

### A6 (Medium) Boot-failure fallback and `#reset` do not work when scripts fail
- WCAG: 2.1.1 (the link does nothing); 3.3.4; 4.1.3.
- Where: FS §8.1, last two rows ("`<noscript>` and a global `window.onerror` fallback ... with the same `#reset` link"), and PC Resources "If the app gets stuck".
- Problem: `#reset` is handled by `app.js`. The fallback exists for the case where `app.js` failed, so the link opens nothing. In the `<noscript>` case nothing can be reset at all. A link that silently does nothing is the worst outcome for a screen-reader user.
- Fix: (a) `<noscript>` text should say only "This app needs JavaScript. Turn it on and reload." with no reset link. (b) For the `window.onerror` fallback, the reset must run from a tiny **inline module in `index.html`** (no dependency on `app.js`) that shows its own `<dialog role="alertdialog">` with the R1 copy and calls `indexedDB.deleteDatabase('palette-library')`; or link to a separate static `reset.html` that does the same. Either way, the fallback line is injected with `role="alert"` and the Reset control is a real button. Needs from Milo and Quinn; Wren should name this in §8.1 and the acceptance checks.

### A7 (Medium) Dialogs: how focus lands and where it returns
- WCAG: 2.4.3 Focus Order; 2.4.7; 2.1.2 No Keyboard Trap.
- Where: FS §0, §7, §8, §10.3, §11.
- Issues and fixes:
  1. Settings and Entry detail say "Focus on open: the dialog title". Native `showModal()` focuses the first focusable element unless told otherwise. Specify `tabindex="-1"` + `autofocus` on the title, and the dialog `aria-labelledby` pointing at the same title (the name is then spoken once by the dialog, once by the heading; accept this, or use `autofocus` on the first control instead). Say which.
  2. R2 (Resetting): disabling the button that holds focus drops focus to the dialog or body. The spec already moves focus to the "Resetting…" line; add that it is also `aria-live`-free (no second announcement), and say what Esc does: **prevent** Esc during R2 only; allow Esc in R4, which otherwise has no Cancel (a pending delete cannot be withdrawn, and the person must still be able to leave the dialog).
  3. R1 "Export backup first": say focus returns to that same button when Export finishes, and the status "Backup saved" is announced inside the dialog (A1).
  4. C4/C7 "Choose a photo instead" closes the sheet and opens the picker. If the person cancels the picker, focus must return to the **Take photo** button on Home (the sheet opener). Add this.
  5. `#reset` opened by hash: on Cancel, focus the `<h1>` (give it `tabindex="-1"`), as the spec implies with "page heading". State it.
  6. Entry detail, Settings: the dialog body must scroll inside the dialog at 320 px width / 400% zoom with no horizontal scrolling (1.4.10 Reflow) and with the title and Done still reachable. Ask Sable for `max-height: 100dvh` with internal scroll.

### A8 (Medium) Progress announcements and the progress bar semantics
- WCAG: 4.1.3; 2.2.2 Pause, Stop, Hide (A) for the indeterminate animation.
- Where: FS §5.1 W1–W3, "Progress bar".
- Good: one status update per stage, never per tick. W1, W1b, W3 add lines at 10 s and 8 s: each is one extra utterance, acceptable.
- Issues and fixes:
  1. The bar's semantics are not specified. Make it decorative: `aria-hidden="true"`, with the status text line carrying all meaning. If Milo exposes it as `role="progressbar"`, it needs an accessible name and, for indeterminate, no `aria-valuenow`; and the "thirds" determinate version must not be a live announcement. Simplest: hide it.
  2. An animated indeterminate bar that runs longer than 5 s (W1 first visit can take 10 s+) is moving content with no pause control. Under `prefers-reduced-motion: reduce` it must be static (a full-width bar with a solid fill, or a text-only "Working…"). Cancel does not count as a pause. Add this to §13 (it lists shimmer and fly-in but not the bar).
  3. H1 (status line under the buttons) and W1 (status line in the tray) can both be on screen when a photo is chosen during H1; both would speak. Say: when W1 appears, H1's line is removed and **no new announcement** is made unless the text differs.
  4. E3 → "Trying again…" status is good; E3b alert is good.

### A9 (Low) Disabled add controls while working
- WCAG: 2.4.3; 4.1.2.
- Where: FS §5.1 last paragraph.
- Using `aria-disabled="true"` keeps buttons focusable, which is right (focus does not vanish), but pressing one should announce the reason once through the status region ("Cancel to choose a different photo.") instead of doing nothing. The sub-line "Cancel to choose a different photo." should be the `aria-describedby` of each disabled control. Do the same for U2 ("Add controls disabled"): explain why in text next to them (the banner is not enough for someone who tabs to a dead button).

### A10 (Low) Toasts
- WCAG: 2.2.1; 4.1.3.
- D2 "Saved" (3 s), "Cancelled", "Restored": informational and also visible elsewhere (the library item appears), so acceptable if they are announced only (not focusable). Merge D1 and D2 into **one** announcement when save finishes within about a second ("Palette ready, 6 colors. Saved to your library.") so two statuses do not queue back to back.
- Toasts that carry the **only copy** of information or an action must not time out: X1b "Backup saved" (the download may be missed), X2b "Added {n} photos ... {m} were already here", "Couldn't delete". Show those as a persistent inline line in the open Settings dialog or library section with a dismiss button.

---

## B. Names, labels, structure

### B1 (Medium) Library cards: duplicate name and nondistinct delete names
- WCAG: 2.4.6; 4.1.2; 2.5.3.
- Where: FS §10.1; names for samples and camera ("Camera photo", "Fruits sample").
- Problems: (a) the card button contains the thumbnail with alt "Photo {name}, {date}" **and** visible text name and date, so a screen reader says the name twice. (b) Several entries are named "Camera photo" or "Fruits sample", so the Delete buttons are all "Delete Camera photo".
- Fix: (a) thumbnail `alt=""` inside the card button; the button name is "{name}, {date}, {n} colors". (b) default camera name includes date and time ("Camera photo, 2 Dec 2026, 14:05"), and the Delete accessible name is "Delete {name}, {date}". (c) The color strip is `aria-hidden` (fine, since the names carry no color); add the visible text "{n} colors" so the count is not hidden.

### B2 (Medium) Swatch accessible name details
- WCAG: 2.5.3 Label in Name; 1.4.1; 4.1.2.
- Where: FS §5.2 swatch paragraph, D1, M3.
- Good: "{Name}, {#hex}, {p} percent. Copy {format}." matches the pattern in the accessibility-wcag skill.
- Fixes: (a) Visible text says "32%" while the name says "32 percent". Voice-control users say the visible words; either show "32%" (and accept: WCAG 2.5.3 allows symbol vs word as a note) or put the exact visible string first in the name. Keep the name starting with the visible text. (b) "Copy {format}" with RGB/HSL: spell the format ("Copy hex", "Copy RGB", "Copy HSL"), and when the format is RGB or HSL, still read the hex in the name so the identity of the swatch does not change with the setting. (c) the share bar and the placeholder swatches in W1/W2 are `aria-hidden`. (d) the original and result images in D1 need alt text; only W2 ("Your photo, {name}") and M3 have it. Add: original "Your photo, {name}"; result "Photo recolored with its {n} colors" (same as M3).

### B3 (Medium) Settings controls
- WCAG: 4.1.2; 1.4.1; 2.5.8.
- "Stepper 3–10": use `<input type="number" min="3" max="10">` (native spinbutton) with a visible label and the help text as `aria-describedby`, plus optional visible +/- buttons named "Fewer colors" and "More colors" (44x44).
- "Segmented control HEX / RGB / HSL": build as a `<fieldset><legend>Copy colors as</legend>` of three radio inputs (native arrow-key behavior), not `role="tablist"` or toggle buttons. The selected state must be visible by more than color (1.4.1): fill plus a check mark or outline.
- Changing the format re-renders swatch text; announce "Colors now shown as RGB" once (status, inside the dialog, A1).
- Export/Import: after choosing an import file, X2 "Adding photos…" is a status; give the file `<input>` a visible label ("Import backup"), not an icon.

### B4 (Low) Copy details
- "1 photos": the library count and X2b need plural handling ("1 photo", "Added 1 photo").
- H0 "small link 'Have a backup? Import backup'": the link text "Import backup" is fine; make sure it is a button (it opens a file picker), not a link. Same for any "text link" that performs an action (R-links in E1/U1 banners open a dialog: use `<button>`, styled as a link. Navigation uses `<a>`).
- C1 says Continue is "the only button" but also has "Not now": say "one primary button"; Esc closes it too.
- Banner and error text: add a non-color cue to error lines (icon with `aria-hidden` and the text already says what happened; the error color must be contrast-checked against its background; Sable).

### B5 (Low) Camera sheet semantics
- WCAG: 1.2.x not applicable (live, no audio, nothing recorded); 4.1.2.
- `<video>` has `aria-label="Camera preview"`, `muted`, `playsinline`, no `controls`. The shutter button's name is "Take photo", the same as the opener: acceptable because they are never visible together. Announce C2 "Camera is on." only if focus is not already on the shutter (A2 rule 3); otherwise it speaks "Take photo, button, Camera is on." once, which is fine, but do not add more.
- A blind user can still take a photo (aim is hard); say in the hint text that **Choose a photo** is an alternative: C2 gets a second text button "Choose a photo instead". It costs nothing and gives every person a way out without Esc.

## C. Camera denied path (explicit check)

- C4 flow: Take photo → (Permissions API `denied` or `NotAllowedError`) → sheet shows C4 → focus "Choose a photo instead" → Enter opens the file picker → on cancel focus returns to Take photo (A7 item 4) → Esc closes the sheet and returns focus to Take photo. Light is off in every exit (stated). Passes 2.1.1, 2.4.3, 3.3.1, 3.3.3.
- Copy is plain and gives a way out. Add: "You may need to reload the page after changing it." (an actual Chrome behavior, UNVERIFIED across browsers). "Try again" as a text secondary is fine but should not be the first tab stop; the primary stays first.
- Announcement rule per A2: the dialog name + description carry it; no extra alert.

## D. Other WCAG 2.2 items to add to FS §13

| # | Sev | WCAG | Add |
|---|---|---|---|
| D1 | Medium | 2.4.11 Focus Not Obscured (AA, new in 2.2) | Toasts, the banner area and any sticky header must not cover the focused element. Toasts sit in flow (below the library heading) or the page uses `scroll-padding-bottom` equal to the toast height. Add to Sable's brief. |
| D2 | Medium | 1.4.11, 1.4.1 in forced colors | In Windows High Contrast / `forced-colors: active`, swatch background colors are overridden and the palette disappears. Specify `forced-color-adjust: none` on the swatch chip plus a 1 px `CanvasText` border, with the HEX text still visible. Also give the focus ring a `outline` (not box-shadow only) so it survives forced colors. |
| D3 | Low | 1.4.4, 1.4.12 | Text still works at 200% zoom and with user text-spacing overrides; labels on swatches must not clip. |
| D4 | Low | 3.3.4 | R1 body is read by `aria-describedby`; say the destructive button is named "Reset app data" and is never the default focus (already true). |
| D5 | Low | 2.5.8 | Target size: all icon buttons at least 44x44 (spec) and the E1 text links "Reset app data" and "Details" at least 24x24 with spacing; text links in a sentence are exempt. |
| D6 | Low | 2.4.3 | Banner area: "only one visible at a time; newest wins". If the visible banner holds focus (E1's Try again) and is replaced or auto-dismissed (U1), move focus to the page heading instead of dropping it. |

## E. Pages copy

### E1 (Medium) Back link name does not contain its visible text
- WCAG: 2.5.3 Label in Name (A).
- Where: PC "Shared page frame" (link "‹ Color Palette Extractor", accessible name "Back to the app") and FS §12.
- Fix: accessible name "Color Palette Extractor, back to the app" (visible text first), or simply no `aria-label`: visible text "Color Palette Extractor" with the chevron in an `aria-hidden` span. Prefer the second.

### E2 (Medium) Resources link text
- WCAG: 2.4.4 Link Purpose (in Context, A); 2.4.9 aims higher (AAA).
- Official docs list: titles are descriptive and unique ("OpenCV.js tutorials (4.13.0)", "Using OpenCV.js (4.13.0)"), good. No "click here" anywhere.
- Fix 1: the two tables use file or folder paths as link text ("docs/README.md", "knowledge/accessibility-expert") and the description sits in the other cell. A path is not a purpose, and the description is not in the link's own cell. Make the link text the description plus the path in a visually normal suffix: "Overview and key decisions (docs/README.md)", "Accessibility checks (knowledge/accessibility-expert)". Or make both parts one cell and one link.
- Fix 2: the Sample photos section shows a raw URL as link text. Use "OpenCV sample data, tag 4.13.0".
- Fix 3: "Code on GitHub": say "CVFinal code on GitHub" (unique, and still short).
- Fix 4: the 13 team-folder rows and 11 document rows are about 24 near-identical external links; for a screen-reader link list this is noise. Consider a collapsed `<details>` per table ("Project documents (11)") so the page body stays short. Optional.
- Fix 5: for every external link, the hidden " (opens in a new tab)" text is right when `target="_blank"` is used; prefer not to use `target="_blank"` at all (3.2.5, user control) and then the hidden text is not needed.
- "reset app data" link in "If the app gets stuck" is a sentence link with clear text. It opens a destructive dialog only after confirmation, so keep it; add "(opens a confirmation)" as hidden text.

### E3 (Low) Structure
- Footer: "How it works" · "Resources" separated by "·": make it a `<nav aria-label="Footer">` with a `<ul>`; the dot is CSS. Keep `aria-current="page"`.
- The `<header>` holds only the back link; fine. Add `<nav aria-label="Back">` only if more links appear.
- `<table>` tables with visually hidden `<caption>` are correct; the optional "stack as definition lists on narrow screens" via CSS `display:block` can strip table semantics in some browsers; prefer plain lists for these two (each row is a link plus a description) so no semantics are lost at 320 px (1.4.10).
- Skip link, `lang`, one `<h1>`, ordered `<h2>`s with ids: good.

### E4 (Low) How it works readability
- 376 words (the file reports it) in short paragraphs, headings are descriptive, jargon is explained where it first appears. Not measured with a readability formula: UNVERIFIED; if Wren wants a number, run Flesch-Kincaid on the body text. 3.1.5 Reading Level is AAA and not required.
- The opening line is repeated: heading "Your photos stay on this device" and the first sentence "Your photos stay on this device." Delete the sentence so a screen-reader user hearing heading then paragraph does not hear it twice.
- Headings such as "OpenCV.js does the looking" are friendly but are the only way a skimming screen-reader user knows what the section is about; they are descriptive enough. Keep.
- "If something gets stuck" tells the reader to open "Settings" as plain text on a page that does not contain Settings. Add the sentence "On the app's home page, choose the Settings button in the top bar." so the instruction can be followed from this page.

## F. Acceptance checks to add to FS §14 (for Tess and me)

1. With a modal dialog open (Settings), copying a swatch inside Entry detail produces one spoken "Copied #hex" (NVDA and VoiceOver) from the region **inside** the dialog.
2. Each error state is heard once, in full, with focus in the listed place.
3. Delete a palette using the keyboard only: Undo is reachable with at most 2 Tab presses, still available after 30 s, and Undo restores the item in place.
4. Windows forced-colors emulation (Playwright `forcedColors: 'active'`): swatches visible with a border, HEX readable.
5. `prefers-reduced-motion: reduce`: indeterminate bar static.
6. axe-core on every state in §14 item 9 plus Settings, Entry detail, camera sheet C1 and C4, R1 and R4, S1, and both pages. Add a manual check for A1, A2 and A3 since axe cannot see them (knowledge/accessibility-expert docs/02: automation finds about half).

## Summary table

| ID | Sev | WCAG | Where | One-line fix |
|---|---|---|---|---|
| A1 | High | 4.1.3 | FS §13 | status and alert regions inside every dialog |
| A2 | High | 4.1.3, 3.3.1 | many | one rule: container focus = no alert; button focus = alert after focus; D1 count in heading |
| A3 | High | 2.2.1 | FS §10.2 | no time limit on Undo; persistent Undo button beside library heading |
| A4 | Medium | 2.1.1, 4.1.2 | FS H0 | replace menu with two buttons |
| A5 | Medium | 1.4.1, 4.1.3 | FS D3/D4 | keep swatch text and name; badge plus status |
| A6 | Medium | 2.1.1 | FS §8.1 | reset fallback must not depend on app.js; no reset link in noscript |
| A7 | Medium | 2.4.3, 2.1.2, 1.4.10 | FS §7, §8, §10.3, §11 | focus targets and Esc rules listed |
| A8 | Medium | 4.1.3, 2.2.2 | FS §5.1 | progress bar hidden from AT, static under reduced motion |
| A9, A10 | Low | 4.1.2, 2.2.1 | FS §5.1, toasts | explain disabled; persistent messages for action toasts |
| B1 | Medium | 2.4.6, 4.1.2 | FS §10.1 | empty thumb alt; distinct delete names |
| B2 | Medium | 2.5.3 | FS §5.2 | keep visible text first in name; alts on D1 images |
| B3 | Medium | 4.1.2, 1.4.1 | FS §11 | native number input and radio group |
| B4, B5 | Low | misc | FS | plurals, buttons vs links, second exit in camera |
| D1 | Medium | 2.4.11 | FS §13 | toasts must not cover focus |
| D2 | Medium | 1.4.11, 1.4.1 | FS §13 | forced-colors support for swatches |
| E1 | Medium | 2.5.3 | PC frame, FS §12 | back-link name starts with visible text |
| E2 | Medium | 2.4.4 | PC Resources | descriptive link text in tables and sample link |
| E3, E4 | Low | structure, copy | PC | footer nav, lists not tables, remove duplicate sentence |

## Sources
- `knowledge/accessibility-expert/docs/01-wcag-criteria-for-this-app.md` (WCAG 2.2 Understanding pages; MDN ARIA live regions).
- `knowledge/accessibility-expert/docs/02-automated-a11y-testing.md`, examples 01 and 02 (verified in Chromium: modal dialog makes the outside inert, focus returns to opener).
- Scratch check 2026-12-02 (Chromium via `knowledge/_tools/run-in-chromium.mjs`): outside button not focusable while a dialog is modal. This verifies the focus part only; the screen-reader consequence in A1 is UNVERIFIED.
- WCAG 2.2 criteria cited from memory beyond the knowledge note: 2.2.1, 2.2.2, 2.4.11, 2.5.3, 2.5.7, 3.2.5, 3.3.4. UNVERIFIED against the live Understanding pages in this session (no check of those pages was done); wording is from my knowledge of the spec.
