# Accessibility review of Sable's tokens and visual spec

Reviewer: Noor (accessibility-expert). Date: 2026-12-02. Standard: WCAG 2.2 AA.
Reviewed: `public/styles/tokens.css` (cited TK, by section number) and `docs/design/visual-spec.md` (cited VS §x).
Cross-checked against my earlier review of Wren's spec (`docs/design/a11y-review-wren.md`: D1, D2, A5, A7.6, A8, B3).
Severity: High = blocks a user group or breaks an A-level criterion; Medium = AA failure; Low = polish or hardening.

## Verdict

The visual layer is in very good shape and my earlier asks are met (table below). I found **no High issues**. Two Medium issues are real and reproduced in Chromium (dialog sticky header/footer obscuring focus; "Copied" badge under text spacing), and one Medium is a gap in the control styling (selected state and field boundaries at about 1.3:1). The contrast table in VS §4 holds (sign-off at the end).

| My earlier item | Status in Sable's files |
|---|---|
| D1 Focus Not Obscured (toasts, sticky bar) | Met for the page: in-flow `.toast-region`, `scroll-padding-top` from `--bar-stack-h`. **Not met inside dialogs, see S1.** |
| D2 Forced colors for swatches | Met: `.color-chip` keeps its fill with `forced-color-adjust: none`, 2 px `CanvasText` border, outline focus. Verified (S5). |
| A7.6 Dialog reflow at 320 px / 400% | Met for scrolling and width; sticky header/footer need scroll padding (S1). |
| A8 Static progress bar under reduced motion | Met (all four recipes drop to `animation: none`; indeterminate bar becomes a static full bar). |
| A5 Copied badge instead of label swap | Met in concept; **breaks under text spacing, see S2.** |
| A1 Toast inside dialog | Met (VS §6.9). |
| B3 Selected state not by color alone | **Not met, see S3.** |

---

## Findings

### S1 (Medium) Sticky dialog header and footer cover the focused element
- WCAG: 2.4.11 Focus Not Obscured (Minimum), AA, new in 2.2.
- Where: TK "Dialogs scroll inside themselves" (`.sheet-sticky-top`, `.sheet-sticky-bottom`); VS §6.6, §6.8, §6.9. Sable's Tab-through test (VS §4, "Focus Not Obscured") covered the page's sticky top bar only. `html { scroll-padding-* }` does not apply to a dialog, because the dialog is its own scroll container.
- Reproduced (my scratch run, Chromium, 400x500 viewport, dialog with a 56 px sticky title, 64 px sticky footer, 30 buttons): tabbing forward left **11 of 30** focused buttons partly or fully under the footer, and tabbing backward left **10 of 30** under the footer or header. With `scroll-padding` on the dialog equal to the sticky heights: **0 of 30**, both directions.
- Fix: add to TK, next to the sticky helpers:
  ```css
  dialog.glass-thick, dialog.surface {
    scroll-padding-top: calc(var(--sheet-top-h, 64px) + var(--space-2));
    scroll-padding-bottom: calc(var(--sheet-bottom-h, 72px) + var(--space-2));
  }
  ```
  Define `--sheet-top-h` and `--sheet-bottom-h` as the real heights of the sticky parts (include padding and borders; my first attempt with a padding smaller than the real footer still left a 6 px overlap) and keep them in sync with Milo's markup. Repeat the Tab-through test inside Settings and Entry detail at 320x256 and at 320x568.

### S2 (Medium) "Copied" badge wraps and overlaps the swatch label under text-spacing overrides
- WCAG: 1.4.12 Text Spacing (AA); 1.4.10.
- Where: TK `.badge-copied`; VS §6.4 (copied row). This was Sable's UNVERIFIED item; I tested it.
- Reproduced (Chromium, 88x88 swatch with hex and share lines, badge top-end at 4 px, tokens.css as shipped, WCAG text-spacing values line-height 1.5, letter-spacing .12em, word-spacing .16em): normal case: badge 76x28, ends at y=32, hex starts at y=46 (14 px clear). Text spacing: the badge wraps to two lines (84x43), its left edge reaches the swatch's left edge and its bottom (y=47) **overlaps the hex line (starts y=41) by 6 px**. The overlap covers the value for 3 s. (Screenshot: `/tmp/claude-0/-home-user-CVFinal/1e956042-6aaf-5d5f-823d-fdd8b3a630c9/scratchpad/noor/s/ts-true.png`.)
- Fix, either:
  1. Make the badge a **check-mark-only circle** (24x24 min, `aria-hidden`, no text). The word "Copied" is already announced through the status region, and a glyph has no text-spacing problem. Best option on 88 px swatches.
  2. Or keep the word, set `white-space: nowrap` and let the badge sit **half outside the swatch corner** (`top: -8px; inset-inline-end: -8px`) so it never covers the label. Check it still clears the neighbouring swatch at the 12 px gap, and that the grid container does not clip it (`overflow: visible`).
  Whichever you choose, also keep the label rows in normal flow with `min-height` rather than fixed heights so growing text pushes the swatch taller (aspect-ratio 1 grows with content; confirm in app.css).

### S3 (Medium) Selected state and field boundaries are about 1.3:1
- WCAG: 1.4.11 Non-text Contrast (AA); 1.4.1 Use of Color.
- Where: VS §5 "Segmented control" and "Buttons"; TK `--fill`, `--surface`, `--hairline`.
- Measured from the tokens: selected segment `--surface` against the `--fill` track is **1.30:1 light, 1.26:1 dark**. The selected state is then carried only by weight 600 versus the unselected text (VS says both use `--ink`, the unselected weight is not stated). Secondary button fill against `--bg` is 1.17:1 light, 1.45:1 dark. `--hairline` over white is 1.48:1. For buttons, the visible label identifies them, so a faint fill is acceptable. For the segmented control and for any **text or number input and the import file control** (Settings stepper, VS has no input recipe), the state or boundary must reach 3:1.
- Fix:
  1. Add a token `--control-edge` with at least 3:1 against both `--bg` and `--surface` in each mode (for example `rgb(60 60 67 / .6)` light, `rgb(235 235 245 / .55)` dark; verify), and use it as a 1 px border on inputs and the segmented track.
  2. Mark the selected segment with more than a fill: a 2 px `--ink` border or inner ring, or a check glyph before the label. The checked radio input already carries the state for assistive tech; this is the visual cue.
  3. Add an input recipe (number input, file label) to TK or VS §5, including `:focus-visible`, `:invalid` (icon plus text, not color alone) and `:disabled`.

### S4 (Low) The swatch focus ring loses its gap on `.color-chip`
- WCAG: 2.4.7 Focus Visible; 1.4.11.
- Where: TK focus rule (`box-shadow: 0 0 0 ... var(--focus-gap)`, selector wrapped in `:where()`, zero specificity) against `.color-chip { box-shadow: var(--swatch-edge) }`, which has higher specificity. Verified: computed `box-shadow` of a focused `.color-chip` is only the 1 px inset edge, no gap, in light and dark.
- Impact: low. The ring is drawn outside the swatch with a 2 px offset, so it sits on the tray or page; Sable measured the ring against glass at 3.55:1 (light) and 3.71:1 (dark), which passes. But VS §5/§6.4 claim "two-tone ring on any swatch color", and the same override will hit any component that sets its own `box-shadow` (hover `--shadow-2` on swatches and cards, `--glass-highlight` on `.glass`).
- Fix: give chips and cards an explicit focus rule that composes both: `.color-chip:focus-visible { box-shadow: var(--swatch-edge), 0 0 0 calc(var(--focus-offset) + 1px) var(--focus-gap); }`, and state in the TK header that app.css must not set `box-shadow` on focusable elements without re-adding the gap in `:focus-visible`.

### S5 (Low) Forced-colors focus ring: the "dark translucent Highlight" is acceptable in emulation; verify in real Windows
- WCAG: 2.4.7; 1.4.11.
- Where: TK §7 (`--focus: Highlight`, `--focus-gap: Canvas`) and `.color-chip:focus-visible`.
- Verified in Chromium with Playwright `forcedColors: 'active'`: the focused swatch gets `outline: rgba(5, 0, 73, 0.8) solid 3px`, `box-shadow: none` (box-shadow is dropped in forced colors, so the gap is gone by design) and a 2 px `CanvasText` border, swatch fill unchanged (rgb(230,57,70)). The outline is a dark navy at 0.8 alpha; over the white Canvas it composites to about rgb(55,51,109), roughly 11:1 against white, so it is clearly visible (screenshot: `.../noor/s/forced-active.png`). The red flag does not reproduce as a visibility problem. Two residual risks: the alpha is Chromium's emulation and Highlight is paired by the OS theme with HighlightText, not guaranteed against Canvas in every Windows theme.
- Fix (hardening, cheap): keep `Highlight` for the ring, but in forced colors also draw the ring with `CanvasText` on the focus rule if Highlight and Canvas are close: an easy pattern is `outline-color: CanvasText` for buttons and links and `Highlight` for the swatch only. Add a pixel-based test in Tess's suite (focus ring pixel differs from Canvas by a large margin under `forcedColors: 'active'`) and a manual pass in Windows Contrast themes "Aquatic", "Desert", "Night sky" and "High contrast black/white". Mark the item UNVERIFIED until then.
- Also in forced colors: set disabled controls to `GrayText` (TK sets no forced-colors rule for `--ink-disabled`), and keep the selected segment mark from S3 as a border or glyph, since fills are dropped.

### S6 (Low) Reduced motion and looping motion
- WCAG: 2.3.3 (AAA, informative), 2.2.2 Pause, Stop, Hide (A).
- Where: TK §6 and the four recipes.
- Good: every loop has its own `animation: none` under `prefers-reduced-motion` and the global rule forces a single 0.01 ms run. Verified claims plausible from the CSS: indeterminate bar becomes a static full-width solid bar; the spinner becomes a static arc.
- Without the preference: the indeterminate bar, the stepped pulse, the skeleton shimmer and the spinner loop indefinitely. A loading indicator tied to a real activity is generally treated as essential, but the shimmer on the skeleton is decoration. Fix: stop the shimmer after 5 s (animation-iteration-count of 4 at 1.4 s is about 5.6 s) or make it non-looping, so 2.2.2 is not an issue; keep the bar and spinner looping (UNVERIFIED reading of the "essential" exception; confirm in the Understanding page for 2.2.2).
- Safety net: the global rule sets `animation-*` only. Add `transition-duration: 0.01ms !important; transition-delay: 0ms !important;` for `*, *::before, *::after` so hard-coded transition times in app.css (Milo) also collapse. The tokens are already 0.01 ms, so this only protects against hard-coded values.

### S7 (Low) Increase Contrast mode does not strengthen controls
- WCAG: 1.4.11; 1.4.3.
- Where: TK §5. It makes glass solid, sets `--ink-2` = `--ink` and swatch edges 2 px, but `--fill` controls, segmented tracks and inputs stay faint. Fix: under `prefers-contrast: more` set a `--control-edge: currentColor` 2 px border on buttons with `--fill`, inputs and the segmented control (reuse the token from S3). The Reset page already gets a 2 px border (VS §6.11); do the same for the other surfaces.

### S8 (Low) Banners: roles differ from Wren's spec, and "max 2 visible" conflicts with "one at a time"
- WCAG: 4.1.3.
- Where: VS §6.7 versus `flow-and-states.md` §1 and §6/§9.
- VS: error banners use `role="alert"`, warnings and info (U1, U2) use `role="status"`. Wren's spec: U1 and U2 are `alert`, and "only one banner at a time; newest wins". My A2 rule said: announce once, banner focus on the primary button. A polite status for U1 (self-resolving, non-urgent) and U2 is the better choice under 4.1.3 (do not interrupt without need), so I accept Sable's mapping, but the two documents must agree. Decision for Juno: adopt Sable's role mapping and "max 2 visible, extras collapse to [n more]", and update Wren's §1/§9 accordingly. The "[n more]" control needs an accessible name that says what it reveals ("2 more messages").

### S9 (Low) Small items
- VS §6.9 toast: "pauses on hover and when it contains focus" but the toast is not focusable, so the second clause never applies; it should say "pauses on hover and while the text is being selected" or drop it. Keep the text on screen at least 5 s (informational only; essential actions already use persistent controls). 1.4.13 Content on Hover or Focus is not triggered (no hover-revealed content).
- VS §6.8 confirm sheet "Cancel disabled" while loading: use `aria-disabled` (not the `disabled` attribute), so focus is not dropped, as in the reset page's R2.
- VS §6.4 `Optional color name ... ellipsis, 1 line`: truncated text must remain complete in the accessible name (already stated) and not be the only place the name appears; fine. Under text spacing keep the ellipsis on a single line rather than clipping.
- White and very pale swatches: the 1 px `--swatch-edge` over a white swatch on `--bg` is 1.53:1. This is acceptable because the swatch always carries its HEX and share as text (the boundary is not needed to understand the content), but do not remove the HEX line to save space at small sizes.
- Targets (2.5.8): buttons 44 px, icon buttons 44 px, badge 24 px (not interactive). Pass.
- Reflow (1.4.10): confirmed by the spec's own run (320x256, 320x568) for dialog scroll; the page-level swatch grid is `auto-fill` with `--swatch-min` 88 px: at 320 px width, 3 columns fit with 16 px gutters (3x88 + 2x12 = 288 <= 288): zero slack, and horizontal scroll appears if the gutter or a border adds a pixel. Suggest `--swatch-min: 80px` at max-width 359px or `minmax(min(88px, 100%), 1fr)`.

---

## Sign-off on the contrast table (VS §4)

Spot-checked with my own computation from the token values (WCAG relative-luminance formula), not re-running Sable's glass harness:

| Pair | Mine | VS §4 |
|---|---|---|
| white on `--accent-fill` light / dark | 6.52 / 4.76 | 6.52 / 4.76 |
| white on `--danger-fill` dark | 4.83 | 4.83 |
| `--accent-text` on `--bg` light / dark | 5.84 / 8.04 | 5.84 / 8.04 |
| `--danger-text` on `--bg` light; on `--surface` dark | 5.86; 7.45 | 5.86; 7.45 |
| `--ink-2` on `--surface` light / dark | 12.37 / 11.18 | 10.94 / 10.10 (lower, so conservative; the pair or the surface differs, ask Sable to confirm which) |
| `--focus` on `--bg` | 7.39 / 9.37 | ring on `--surface` 8.25 / 8.11 (different background, consistent) |
| Badge `--ink` on `--bg` (light) | 16.89 | 16.9 |
| Best-of black/white over every sRGB color (step 5, 132 651 colors) | worst 4.583 at rgb(75,125,135) | 4.58 at rgb(75,125,135) |

Result: the numbers in VS §4 that I could recompute hold, and the swatch-label guarantee (every color reaches 4.5:1 with black or white, drawn directly on the fill with no opacity) is confirmed. The glass worst cases (ink 8.11/7.15, ink-2 5.32/5.12, thick glass, fallbacks) rely on Sable's rendered-pixel method, which is sound (real CSS over eight extreme backdrops, darkest and lightest pixel, both modes, reduced transparency, more contrast); I did not re-render it. **Signed off for 1.4.3** on text, subject to S2 (badge text spacing) and S3 for the non-text cases. `--ink-disabled` is 2.39:1 and is exempt as inactive text.

Not covered by the table and still open: non-text contrast of fields and the selected segment (S3), real Windows contrast themes, Safari and Firefox rendering of the glass (Sable's own UNVERIFIED).

## Acceptance checks to add (for Tess)

1. Tab through Settings and Entry detail at 320x256 and 320x568: no focused element inside the sticky header or footer (S1).
2. Apply the WCAG text-spacing values on the Result tray with the Copied badge visible: no overlap or clipping on 88 px swatches (S2).
3. Playwright `forcedColors: 'active'`: focus ring pixel distinct from Canvas on buttons, swatches and links; swatch fill intact (S5).
4. The selected segment and a text input are distinguishable in grayscale and at 3:1 (S3).
5. `prefers-reduced-motion: reduce`: no running animations or transitions on the page (S6).

## Sources
- WCAG 2.2 Understanding pages for 1.4.3, 1.4.11, 1.4.12, 2.4.7, 2.4.11, 2.5.8 and `knowledge/accessibility-expert/docs/01` (1.4.12, 2.4.11 and 2.2.2 wording from my knowledge of the spec, UNVERIFIED in this session).
- Scratch Chromium runs (Playwright via `knowledge/_tools`): `/tmp/claude-0/-home-user-CVFinal/1e956042-6aaf-5d5f-823d-fdd8b3a630c9/scratchpad/noor/s/run.mjs` (forced colors, focus box-shadow, text spacing), `ts.mjs` (badge overlap), `d.mjs` (dialog sticky focus), `c.mjs` (contrast math).
