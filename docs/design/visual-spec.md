# Visual spec: Color Palette Extractor (Liquid Glass)

Owner: Sable (`ui-designer-apple-liquid-glass`). Implements D-001 C6 screens. Tokens live in `public/styles/tokens.css`
(this document explains them; if the two disagree, `tokens.css` wins and this file gets fixed). Components are built by
Milo in `public/styles/app.css` using only these tokens. Copy is Wren's (C5); strings below in [brackets] are placeholders.

**No inline styles (D-003).** The page CSP forbids `style=""` and inline `<style>`. Nothing in this spec needs them: every look is a class from
`tokens.css`/`app.css`, and per-item values (swatch color, label color, share, stagger index, palette tint) are CSS custom properties that JS sets with
`element.style.setProperty('--swatch', '#1d3557')`. Verified in Chromium under `style-src 'self'` (no `unsafe-inline`): `style.setProperty`, `style.color = ...` and
`style.cssText = ...` are applied; `setAttribute('style', ...)` and markup `style=""` are blocked. For Milo: use `setProperty` only, never `setAttribute('style')`, `innerHTML` with `style=`, or `<style>` injection.
Custom properties in use: `--swatch`, `--swatch-ink` (`.color-chip`), `--share` (flex-grow of strip/bar segments), `--i` (stagger index), `--palette-tint`, `--palette-tint-alpha` (tray).

Sources: Apple HIG Materials, Color, Dark Mode, Typography, Motion, Accessibility (notes in
`knowledge/ui-designer-apple-liquid-glass/docs/`); MDN `backdrop-filter`, `prefers-reduced-transparency`,
`prefers-reduced-motion`, `prefers-contrast`; WCAG 2.2 SC 1.4.3, 1.4.11, 2.4.11, 2.5.8. We evoke Liquid Glass only: no Apple
fonts, icons or assets. Fonts are the system stack; icons are our own 20 px line glyphs (stroke 1.75, round caps).

## 1. Layer model (the one rule that matters)

| Layer | Material | Used for | Class |
|---|---|---|---|
| Content | solid / standard material, never blur | photo, swatches, library cards, add-photo panel, plain pages | `.surface`, `--bg` |
| Functional | Liquid Glass regular | top bar, progress tray, palette tray, camera controls, small chips on photos | `.glass` |
| Functional, text-heavy | Liquid Glass thick | sheets, confirm dialog, banners, toasts | `.glass-thick` |

HIG: "Don't use Liquid Glass in the content layer" and "Use Liquid Glass effects sparingly". Consequences:
1. **Never nest glass in glass.** Inside a sheet, the palette area and fields are `.surface` or `--fill`, not another blur.
2. **Text on glass is `--ink` or `--ink-2` only.** No accent, danger or success coloured text on glass (measured: it falls
   under 4.5:1 over a dark photo). Coloured text (`--accent-text`, `--danger-text`) is allowed on solid surfaces only.
   Status on glass = glyph (`--*-icon`, >= 3:1) + ink text + a 4 px start border.
3. **`--ink-2` never sits on `--ink`-less decoration**; on a `--fill` control over glass use `--ink` (ink-2 still passes, see section 4, but ink keeps margin).
4. Palette tint (optional): set `--palette-tint: r g b` and `--palette-tint-alpha` on the tray only. It is clamped to `--palette-tint-max` (.08) and forced
   to 0 under reduced transparency / more contrast. Default is no tint (HIG: "Apply color sparingly to the Liquid Glass material").
5. Glass over a photo with bright content and `clear` variants are not used; our glass is always the regular/thick recipe. If a control must sit
   directly on a photo (library card delete chip, camera bar), it is `.glass` (alpha .72/.84), which is measured.

## 2. Tokens (summary; full list in tokens.css)

| Group | Light | Dark |
|---|---|---|
| `--bg` page | `#f2f2f7` | `#0b0b0d` (soft base, not pure black) |
| `--surface` / `--surface-2` | `#fff` / `#f7f7fa` | `#1c1c1e` / `#2c2c2e` |
| `--ink` / `--ink-2` | `#111114` / `#34343a` | `#f5f5f7` / `#d1d1d6` |
| `--accent-fill` (button, white text) / `--accent-text` | `#0058c7` / `#0058c7` | `#1f6fe0` / `#64a8ff` |
| `--danger-fill` / `--danger-text` | `#b3261e` / `#b3261e` | `#d92d20` / `#ff8a80` |
| `--focus` / `--focus-gap` | `#004aa8` / `#fff` | `#7db6ff` / `#000` |
| glass tint, alpha regular / thick | `255 255 255`, .72 / .86 | `28 28 30`, .84 / .90 |
| glass blur, saturate | 24 px / 32 px thick, 1.6 | same |
| no-blur alpha (regular / thick) | .94 / .97 | .96 / .98 |
| `--fill` (secondary button, track, skeleton) | `rgb(120 120 128 / .14)` | `rgb(120 120 128 / .32)` |
| `--hairline` (decorative dividers, card borders) | `rgb(60 60 67 / .22)` | `rgb(255 255 255 / .16)` |
| `--control-edge` (boundary of inputs, segmented track; >= 3:1 on `--bg`, `--surface`, `--surface-2`: 3.82 / 4.27 / 3.99 light, 6.03 / 5.22 / 4.27 dark) | `#7a7a80` | `#8e8e93` |
| `--control-edge-w`, `--fill-edge` (border of `--fill` controls) | 1 px, transparent | 1 px, transparent (both modes; 2 px and `--ink` under more contrast) |
| `--sheet-top-h`, `--sheet-bottom-h` (real heights of the sticky dialog parts) | 64 px, 72 px | same |
| `--scrim` (under dialogs) | black .35 (HIG) | black .55 |

Type (rem, follows the user's text size; HIG "support text-size changes"): caption 13 (500/600), small 15 (400/600), body 17 (400),
headline 17/600, title-3 22/600, title-2 28/700, title-1 34/700. Hex labels use `--type-code` (13 mono, 500) with `tabular-nums`.
Shorthand tokens: `font: var(--type-small-strong)` etc. Avoid light weights (HIG).
Shape: radius xs 4 (share-bar segments), sm 8, md 16 (swatches, cards, photos), lg 24 (tray, banner), xl 28 (sheets, top bar), pill.
Space: 4 pt grid `--space-1..8` = 4, 8, 12, 16, 24, 32, 48, 64. Gutter `clamp(16px, 4vw, 32px)`. Content max 1080, sheet max 640.
Hit target `--hit` 44 px (HIG); never below 24 px (WCAG 2.5.8). Breakpoints (literal px in app.css; custom properties cannot be used in media queries): 480, 720, 1024.
`<meta name="color-scheme" content="light dark">` and two `<meta name="theme-color">` (media light `#f2f2f7`, dark `#0b0b0d`) go in the HTML heads (Milo).

## 3. Materials, fallbacks and system preferences

Cascade order in tokens.css (later wins): light, dark, no `backdrop-filter`, reduced transparency, increased contrast, reduced motion, forced colors.

| Condition | What changes | Result |
|---|---|---|
| default | `.glass`: tint at `--glass-alpha`, `blur(24px) saturate(1.6)`, 1 px `--glass-border`, specular top edge, `--shadow-2` | translucent |
| `@supports not (backdrop-filter)` | alpha to .94/.97 (light), .96/.98 (dark), blur 0 | near-solid, legible |
| `prefers-reduced-transparency: reduce` | alpha 1, blur 0, saturate 1, border = hairline, no highlight, palette tint max 0 | fully solid |
| `prefers-contrast: more` | alpha 1, blur 0, border `currentColor`, `--ink-2` = `--ink`, swatch edge 2 px, `--control-edge` = `--ink` at 2 px, `--fill-edge` = `--ink` (secondary buttons, tracks and inputs get a 2 px ink border) | solid, strong edges |
| `prefers-reduced-motion: reduce` | durations 0.01 ms (not 0, so `transitionend`/`animationend` still fire), lift 0, press scale 1, stagger 0, CSS animations run once | no motion |
| `forced-colors: active` | glass/surface = `Canvas`/`CanvasText` 1 px border, no shadow or blur, focus ring `CanvasText` (color chips: `Highlight`), disabled controls `GrayText`, control edges `CanvasText`, selected segment border `Highlight` | system colors |

Engineer notes (Milo):
- Looping animations are provided by `tokens.css` recipes that each carry their own reduced-motion stop: `.progress` / `.progress--indeterminate`, `.skeleton`, `.spinner`. Use them as is; any new looping animation in `app.css` needs its own `@media (prefers-reduced-motion: reduce) { .x { animation: none } }` because the global rule only makes loops run once and stop on the last keyframe.
- Dialogs: `dialog.glass-thick` / `dialog.surface` already get `max-height: 100dvh - 16px`, `max-width: 100vw - 16px`, `overflow: auto`. Put the title in a `.sheet-sticky-top` wrapper and the Done / primary actions in a `.sheet-sticky-bottom` wrapper so both stay reachable while the body scrolls. Buttons use `min-height`, never `height`, and may wrap their label.
- Dialogs: style `dialog.glass-thick`; `dialog::backdrop` already uses `--scrim`. `::backdrop` must not blur (it is dimming, not glass).
- The `.case`-style isolation matters in tests: a parent with `filter` or `opacity < 1` becomes a "backdrop root" and stops glass seeing content outside it. Do not put `filter`/`opacity` on `<body>`, `<main>` or the photo wrapper (animate children instead), or the top bar will lose its blur.

## 4. Contrast: method and measured results

Method (extends example 01): `knowledge/.../examples/01` computed alpha-composited tint over extreme photo colors. That is a bound but ignores
blur mixing, `saturate()`, the palette tint and `--fill` controls. This task renders the real CSS in Chromium (Playwright) over eight backdrops
(black, white, red, green, blue, yellow, hard black|white split, 4 px black/white checker), screenshots the glass with text hidden, and takes
the darkest and lightest pixel inside each panel (inset 14 px to skip the corner radius and border). Each text token is compared with both extremes
with the WCAG 2.2 relative-luminance formula; the worst result is kept. Tested in light, dark, reduced-transparency (CDP-emulated),
prefers-contrast more (CDP-emulated) and a simulated no-`backdrop-filter` build (CSS rewritten to apply the fallback branch and drop the blur).
Harness (scratch, not shipped): `/tmp/claude-0/-home-user-CVFinal/1e956042-6aaf-5d5f-823d-fdd8b3a630c9/scratchpad/sable/run.mjs` with `harness.html`; output `out.txt`. Overall: PASS, 0 failures, 303 checks.

Worst case on **regular glass** (including the segmented/secondary `--fill` track and the palette tint at its .08 clamp):

| Pair | Light | Dark | Needs |
|---|---|---|---|
| `--ink` | 8.11:1 | 7.15:1 | 4.5 |
| `--ink-2` | 5.32:1 | 5.12:1 | 4.5 |
| `--focus` ring vs glass | 3.55:1 | 3.71:1 | 3 |

**Thick glass** (sheets, banners, toasts), worst case: ink 11.87 / 8.36 (light / dark), ink-2 7.78 / 5.98, focus 5.19 / 4.34,
status glyphs `--info-icon` 4.10 / 3.72, `--danger-icon` 4.11 / 3.99, `--warning-icon` 3.73 / 5.92, `--success-icon` 3.97 / 4.86 (needs 3:1).
Fallback modes (all above the normal-mode numbers): no backdrop-filter ink >= 9.49 and ink-2 >= 6.79; reduced transparency ink >= 10.41, ink-2 >= 7.45;
more contrast ink-2 = ink >= 10.41.

Solid pairs (computed from the rendered tokens): white on `--accent-fill` 6.52 light / 4.76 dark; white on `--danger-fill` 6.54 / 4.83;
`--accent-text` on `--surface` 6.52 / 6.96, on `--bg` 5.84 / 8.04; `--danger-text` on `--surface` 6.54 / 7.45; `--ink` on `--surface` 18.85 / 15.63;
`--ink-2` on `--surface` 10.94 / 10.10, on `--bg` 9.80 / 11.68; focus ring vs focus gap 6.52 / 8.59; ring on `--surface` 8.25 / 8.11.

**Swatch labels:** the label color is Iris's `textColor` (`#000000` or `#ffffff`, the higher WCAG ratio). Sweep of sRGB (step 5, 132 651 colors): the
worst best-of(black, white) ratio is **4.58:1** at rgb(75,125,135), so a black/white label passes 4.5:1 for every possible swatch. This holds only if
the label is drawn directly on the swatch fill with no opacity, no blend mode and no gradient scrim. If `textColor` is missing, fall back to computing
it with `contrastRatio` (C3); never default to `--ink`.

**Follow-up checks (Noor's items, harness `extra.mjs` beside the first one, all PASS):**
- Error/status contrast on solid surfaces (the add-area error line, inline messages): `--danger-text` on `--surface` 6.54 / 7.45, on `--bg` 5.86 / 8.61, on `--surface-2` 6.11 / 6.10 (light / dark); `--accent-text` on `--surface-2` 6.10 / 5.70. Icons and 4 px status borders against `--surface` and `--bg` (needs 3:1): danger 6.54 / 5.86 light, 7.45 / 8.61 dark; warning 5.93 / 5.31, 11.06 / 12.78; info 6.52 / 5.84, 6.96 / 8.04; success 6.31 / 5.66, 9.08 / 10.50. On glass banners the text is `--ink` (11.87 light, 8.36 dark worst case) and the glyph and border are at least 3.72:1 (section above). Increase-contrast mode: banners solid, `--ink-2` = `--ink` (15.97 light, 10.41 dark worst case). "Copied" badge text on its fill: 16.89 / 18.06.
- Forced colors (`forcedColors: 'active'` in Playwright): a `.color-chip` keeps its exact color (centre pixel rgb(230,57,70) = the swatch) because `forced-color-adjust: none`, and gets a 2 px `CanvasText` border; the focus ring is an `outline` (3 px) so it survives.
- Dialog reflow: at 320 x 256 CSS px (= 400 % zoom of 1280 x 1024) and 320 x 568, a dialog with 40 long paragraphs stays inside the viewport, scrolls inside itself, has no horizontal scroll, and its sticky title and Done button are fully visible at scroll top and bottom.
- Reduced motion: with `prefers-reduced-motion: reduce` the stepped bar, indeterminate bar, skeleton and spinner all compute `animation-name: none`; the indeterminate bar becomes a static full-width solid bar. Without the preference all four animate.
- Focus Not Obscured: with a 56 px sticky bar, tabbing upward through 25 buttons never leaves a focused element under the bar (lowest focused top 80 px) thanks to `scroll-padding-top` from `--bar-stack-h`.
- Totals (first follow-up): main harness 410 checks (glass contrast across 8 modes plus solid pairs and status icons), extra harness 25 checks; 0 failures.

**Review fixes S1 to S9 (Noor, `a11y-review-sable.md`), all verified by `extra.mjs` and `run.mjs`:**
- S1 dialog scroll-padding (above, 0 obscured). S2 check-only badge (24 x 24, no overlap under text spacing). S3 `--control-edge` (light 3.82 / 4.27 / 3.99, dark 6.03 / 5.22 / 4.27 against `--bg` / `--surface` / `--surface-2`), selected segment ring + check + weight, and `.field` recipe with `.field-error` (`--danger-text` on `--surface` 6.54 / 7.45).
- S4: `.color-chip:focus-visible` composes edge + focus gap (computed `box-shadow` = inset edge, 3 px white gap). S5: forced colors: ring `CanvasText` (chips `Highlight`), `:disabled` and `[aria-disabled="true"]` use `GrayText` (computed equal to `GrayText`).
- S6: skeleton shimmer runs 4 iterations (5.6 s) and stops (animations list empty after 6.2 s); reduced-motion rule also forces `transition-duration: .01ms`. S7: `prefers-contrast: more` gives 2 px `--ink` edges to segmented, fields and `--fill-edge` controls (computed 2px rgb(17,17,20)). S9: `--swatch-min` 80 px under 360 px width gives 3 columns at 320 px with no horizontal scroll (`minmax(min(var(--swatch-min), 100%), 1fr)`).
- Totals now: `run.mjs` 458 PASS, 0 FAIL; `extra.mjs` all PASS (0 FAIL).
- S8 (banner role mapping and "max 2 visible" vs Wren's "one at a time") is left as written until Juno decides.

Findings that changed the tokens (recorded for the knowledge folder, see Handoff):
- Dark regular alpha .80 (example 01: 8.25:1 for `--ink`) is not enough once `--ink-2` sits on a `--fill` control or a white-tinted palette: 4.21:1 / 3.78:1. Raised to **.84** and `--ink-2` to `#d1d1d6` (worst 5.12:1).
- Light `--ink-2` `#3c3c43` and `--focus` `#0058c7` failed with the .12 palette tint (4.29:1, 2.55:1). Tint clamp is now **.08**, `--ink-2` `#34343a`, `--focus` `#004aa8`.
- An inline `--palette-tint-alpha` could override the reduced-transparency reset; the clamp now uses `--palette-tint-max`, which inline styles are not expected to set.

## 5. Shared controls

**Focus (all components):** `:focus-visible` = 3 px `--focus` outline, 2 px offset, plus a 3 px `--focus-gap` shadow inside the offset (two-tone ring,
visible on glass, photos and any swatch color; ring vs gap 6.5:1+). Never `outline: none` without a replacement. Mouse clicks show no ring.

**Buttons** (`<button>`/`<a>`; min height 44 px, pill radius, label `--type-small-strong`, `--btn-lg` 52 px with `--type-headline` for hero actions)

| State | Primary (accent) | Secondary | Tertiary | Destructive |
|---|---|---|---|---|
| default | fill `--accent-fill`, text `--ink-on-accent` | fill `--fill`, text `--ink` | no fill, text `--ink` | fill `--danger-fill`, text white |
| hover (`@media (hover:hover)`) | `--accent-fill-hover` | `--fill-strong` | `--fill` | `--danger-fill-hover` |
| pressed | `--accent-fill-pressed`, scale `--press-scale` | `--fill-strong`, scale | `--fill-strong`, scale | `--danger-fill-pressed`, scale |
| focus-visible | two-tone ring | same | same | same |
| disabled | fill `--fill`, text `--ink-disabled`, `aria-disabled`, not focus-skipped for `aria-disabled` | same | text `--ink-disabled` | same as primary disabled |
| loading | label stays, spinner (20 px, replaces leading icon), `aria-busy="true"`, clicks ignored, width does not change | same | same | same |
| error | no error look on the button; the cause is shown in an inline message next to it (role alert) | | | |

Transition: `background-color`, `transform` at `--dur-fast` `--ease`. Spinner: 2 px ring, 25 % track, 0.8 s linear; static arc under reduced motion, label text always present.
Icon button: 44 x 44 circle, tertiary styling, `aria-label` required. Destructive buttons are used only in the confirm sheet and the detail sheet's delete
action (on glass the delete action is tertiary: ink label + `--danger-icon` trash glyph, no red text).

**Segmented control** (Photo | Color map, HEX | RGB | HSL; `.segmented` recipe in `tokens.css`, markup in its comment): `<fieldset>` + visually hidden `<legend>` + native radio inputs (arrow keys, Home/End and grouping come from the browser). Track `--fill` with a 1 px `--control-edge` border (>= 3:1), pill radius, labels 44 px high. Selected segment (S3): `--surface` fill **and** a 2 px `--ink` border **and** a CSS-drawn check mark before the label **and** weight 600 (measured: selected ring `--ink` vs `--surface` 18.85 / 15.63:1); unselected: transparent border, weight 400, `--ink` text. Focus: two-tone ring on the label of the focused radio. Hover (pointer): `--fill-strong` on unselected. Disabled: `--ink-disabled`. Forced colors: selected border `Highlight`, fill `Canvas`. Increase contrast: 2 px `--ink` track border. No motion on selection (the 2 px ring and check appear instantly).

**Fields** (`.field`, `.field-label`, `.field-help`, `.field-error` in `tokens.css`): number input (Settings "Number of colors", native `type=number min=3 max=10`), text inputs, and the label of the import file control (which is a secondary button, visible text [Import backup]). Rules: 44 px min height, `--type-body`, `--surface` fill, 1 px `--control-edge` border, radius `--radius-sm`; label above in `--type-small-strong` `--ink`; help below in `--type-caption` `--ink-2` (`aria-describedby`). Fields sit on `--surface` or `--bg` (inside dialogs, in a `.surface` panel), never directly on glass, because error text uses `--danger-text`.
| Field state | Visual |
|---|---|
| default | as above |
| hover (pointer) | border `--ink-2` |
| focus-visible | two-tone ring; border unchanged |
| disabled | `--fill` background, `--ink-disabled` text, `--hairline` border (exempt from contrast); forced colors `GrayText` |
| loading | not used (instant) |
| invalid (`aria-invalid="true"`) | 2 px `--danger-icon` border (6.54 / 7.45:1 on `--surface`) **plus** a `.field-error` line below: 20 px error glyph + text in `--danger-text` (6.54 / 7.45:1), so the state is never color alone; forced colors: 4 px double border |
Secondary buttons and other `--fill` controls use `border: var(--control-edge-w) solid var(--fill-edge)`: invisible normally (the visible label identifies them), a 2 px `--ink` border under Increase Contrast and `CanvasText` under forced colors.

**Status glyphs:** info (circle-i, `--info-icon`), warning (triangle, `--warning-icon`), error (circle-!, `--danger-icon`), success (check circle, `--success-icon`). 20 px,
always paired with text; never the only signal.

## 6. Components

### 6.1 Top bar (all pages)
Anatomy: `<header class="glass bar">` sticky `top: calc(var(--space-2) + var(--safe-top))`, `z-index: var(--z-bar)`, margin-inline `var(--gutter)`,
max width `--content-max`, min height `--bar-h` (56), radius `--radius-xl`, padding-inline `--space-4`. Contents, start to end: brand (28 px own mark, four rounded
squares in `--accent-fill`/`--ink`/`--ink-2`/`--fill`, plus wordmark `--type-headline`), `<nav>` with Library, How it works, Resources (`--type-small-strong`, 44 px high pill links), primary **Add photo** button.
Responsive: >= 720 one row. < 720: row 1 brand + Add photo (icon + label; label hides at < 360 and becomes `aria-label`), row 2 nav as three equal links (`flex: 1`, centered, no wrap issues at 320). No horizontal scroll at 320 px or 200 % zoom (rows wrap).
Page content starts `--space-4` below the bar.

| State | Visual |
|---|---|
| nav link default | text `--ink`, no fill |
| hover | `--fill` pill |
| pressed | `--fill-strong`, scale `--press-scale` |
| current (`aria-current="page"`) | `--fill-strong` pill, weight 600 (not color alone) |
| focus-visible | two-tone ring |
| disabled | n/a (all links stay live). Add photo disabled only while the file picker is opening |
| loading | Add photo shows spinner while a photo is being read; nav unchanged |
| error | none in the bar; errors go to banners |
| scrolled | `--shadow-2` stays; no size change (no motion) |
| reduced transparency / more contrast | solid `--surface`, hairline border |

### 6.2 Add-photo panel (Home, `.surface` content layer)
Anatomy: `<section class="surface drop">` radius `--radius-lg`, padding `--space-6` (`--space-5` < 480), border 2 px dashed `--hairline`, centered column max 560:
1. 48 px photo glyph (`--accent-text`), 2. headline `--type-title-2` (22 px `--type-title-3` < 480) [Wren H0], 3. sub text `--type-small` `--ink-2`,
4. action row: **Choose photo** (primary, `--btn-lg`) and **Take photo** (secondary, `--btn-lg`; the element is removed, not disabled, when no camera exists, and Choose photo centers),
5. divider text [or try a sample], 6. sample row: two plain text buttons **Try the Fruits sample** and **Try the Baboon sample** (outline style: transparent fill, 1 px `--hairline` border, `--ink` label `--type-small-strong`, pill radius, min height 44, visible text = accessible name, no thumbnails, no menu); side by side >= 480, stacked full width < 480, gap `--space-2`,
7. inline message slot (see error). Row wraps to a column < 480 with full-width buttons. File input is `type=file accept="image/*"`, visually hidden but focusable; the Choose photo button forwards focus ring via `:focus-within` if a `<label>` is used.

| State | Visual |
|---|---|
| default | as above |
| hover (pointer over a button) | per button table; outline sample buttons get a `--fill` background |
| drag-over | border 2 px solid `--accent-text`, background `--accent-soft`, headline swaps to [Wren drop copy]; no scale (motion-safe: optional 1.01 scale at `--dur`) |
| pressed | button scale `--press-scale`; outline sample buttons `--fill-strong` |
| focus-visible | two-tone ring on the focused control; the panel itself has no ring |
| disabled (working) | Add photo, Take photo and both sample buttons are `aria-disabled="true"` (still focusable, so focus never vanishes): label `--ink-disabled`, fill `--fill`, border `--hairline`, no hover or press effect, cursor default; `aria-describedby` points at the tray sub-line, so keyboard users hear why; the panel stays visible |
| loading | after a file is chosen: the panel collapses into the progress tray (6.3) within 100 ms; preview first |
| error (unsupported / too large) | message row above the buttons: `--danger-icon` glyph + `--ink` text (`--type-small`), `role="alert"`; panel border becomes 2 px solid `--danger-icon` (6.54:1 light / 7.45:1 dark on `--surface`); buttons stay enabled; the line is solid-surface text, so it may use `--danger-text` (6.54 / 7.45) or `--ink`; the glyph and wording carry the meaning, not the color |
| camera denied | same message pattern with a one-line explanation; Choose photo remains primary |
| reduced transparency / contrast | no change (already solid); contrast mode border 2 px solid |

Camera panel (opens in place of the panel or in a sheet, Wren decides): permission priming is a `.surface` card with primary [Allow camera] and tertiary [Not now]. Live view: `<video>` in a `--radius-lg` frame, aspect 4/3,
max height `60dvh`, background `--surface-2`; bottom overlay is `.glass` (radius pill, padding `--space-2`) holding Cancel (secondary), **Shutter** (72 px circle: 4 px `--ink` ring, 56 px solid `--ink` disc,
`aria-label`; pressed shrinks to 48 px), Switch camera (icon button). Captured: preview with primary [Use photo] and secondary [Retake]. States: starting (skeleton frame + text, spinner), live, denied (inline message, panel falls back to Choose photo), no device, error (message + [Try again]).

### 6.3 Progress tray (processing)
Anatomy: `<section class="glass tray" role="region" aria-label>` shown in flow under the preview photo at every width (not sticky or fixed, so it can never cover a focused control: WCAG 2.4.11), same width as the photo. Radius `--radius-lg`, padding `--space-4`.
Row 1: stage text `--type-headline` (`aria-live="polite"`), Cancel (secondary, right). Row 2: the `.progress` recipe from `tokens.css` (`aria-hidden="true"`, decorative; the text line carries all meaning): stepped = 3 or 4 `.progress__seg` children with `.is-done` / `.is-current` (done and current = `--accent-fill`, current pulses opacity .55 to 1 over 1.2 s, upcoming = `--fill-strong`), or `.progress--indeterminate` while the engine loads. Optional text "Step n of N" in `--type-caption` `--ink-2`. Milo toggles the classes; no inline widths.
Row 3: K `.skeleton` swatch placeholders (`--swatch-min`, shimmer between `--skeleton-a` and `--skeleton-b`, 1.4 s).
First visit adds a line [Wren: preparing the engine, first time only] in `--ink-2`.

| State | Visual |
|---|---|
| default / running | as above, stage text updates from worker `progress` messages |
| slow (> 8 s) | extra line [Still working] in `--ink-2`; no color change |
| engine loading (first visit) | segment 1 current, extra line shown |
| hover/pressed/focus | on Cancel only (button table) |
| disabled | Cancel `aria-disabled` while canceling (loading spinner on it) |
| error (E1/E2/E3) | segments freeze, current segment gets the `--danger-icon` color plus an error glyph (not color alone), title [E2 title] `--type-headline`, body `--ink-2`, one primary [Try again]; skeletons removed (no empty swatches) |
| done | tray cross-fades into the palette tray (6.4), 260 ms; instant under reduced motion |
| reduced motion (A8) | static bar: the pulse stops (current segment solid `--accent-fill`), the indeterminate bar becomes one full-width solid bar (no sweep), skeletons are flat `--skeleton-a`, spinners are a static arc next to text; verified computed `animation-name: none` for all four recipes |
| reduced transparency | solid `--surface` |

### 6.4 Palette swatch cards (the result)
Anatomy (builds example 02):
```
glass tray (.glass, radius lg, padding 16)
  header: title "Palette . 6 colors" (--type-headline) | [Copy all] secondary | format segmented HEX RGB HSL (or in Settings)
  <ul class="swatches"> grid: repeat(auto-fill, minmax(min(var(--swatch-min), 100%), 1fr)), gap 12 (--swatch-min is 80 px under 360 px width)
    <li><button class="swatch color-chip"> (content layer, solid; JS: el.style.setProperty('--swatch', hex), ('--swatch-ink', textColor), ('--i', index))
        [name], hex or formatted value (--type-code, weight 600), share "32%" (--type-caption-strong)
        <span class="badge-copied" aria-hidden="true">Copied</span>  (only while shown, top-end corner)
  share bar (aria-hidden, 8 px, `.color-chip` segments, flex-grow = var(--share) set by JS, 2 px gaps, radius xs, min 4 px)
```
Swatch: min 88 x 88 (`--swatch-min`; example 02 said 72, but 7 mono characters at 13 px plus padding need about 72 px with no margin for text zoom),
`aspect-ratio: 1`, radius `--radius-md`, the `.color-chip` recipe (`background: var(--swatch)`, `color: var(--swatch-ink)`, `box-shadow: var(--swatch-edge)` keeps pale swatches visible on light and dark ones on dark; under forced colors it keeps its real color and gets a 2 px `CanvasText` border),
padding 8 x 10, labels bottom-start. **Label color: `--swatch-ink`, set from Iris's `textColor`**, no opacity, no mix-blend, same color for the share line. Optional color name (Iris `name`, `--type-caption`, 1 line, ellipsis) shows only when the swatch is >= 120 px wide; always present in the accessible name.
Accessible name (Noor): "[name], [hex], [share] percent. Copy [format]." Palette is a `<ul>`; the tray has `role="region"` and `aria-labelledby` the title.

| State | Visual |
|---|---|
| default | as above |
| enter | `opacity 0, scale .92` to `1` at `--dur` `--ease-spring`, delay `calc(var(--i) * var(--stagger))`, index capped at 7; none under reduced motion |
| hover (`hover:hover`) | `translateY(calc(var(--lift) * -1))`, `--shadow-2`; `--dur-fast` |
| pressed | `scale(var(--press-scale))` |
| focus-visible | two-tone ring (gap `--focus-gap`, ring `--focus`), offset 2 px; ring remains visible on any swatch color |
| copied (A5, S2) | the swatch text and its accessible name never change. A `.badge-copied` appears for 3 s: a 24 x 24 check-mark circle (`aria-hidden`, glyph only, drawn in CSS; any word inside is hidden with `font-size: 0`; solid `--ink` fill with `--bg` check, 16.9:1 light / 18.1:1 dark, 2 px `--bg` ring so it separates from any swatch color). On a `.color-chip` it is absolutely placed at 4 px from the top-end corner, so it cannot touch the bottom-start label. Verified under the WCAG 1.4.12 text-spacing values (line-height 1.5, letter-spacing .12 em, word-spacing .16 em): still 24 x 24, no overlap. The word "Copied" is spoken by the status region and, for sighted users, the check mark in the badge is the cue. Label rows must stay in normal flow with `min-height`, never fixed heights, so growing text enlarges the swatch (`aspect-ratio` grows with content). Fade 120 ms, none under reduced motion. Announcement is the status region only. Copy all: the same badge sits beside the button. In forced colors it is `CanvasText` on `Canvas` with a 2 px outline |
| disabled | not applicable; swatches are never disabled |
| loading | 6 skeleton swatches (6.3) with title [Finding colors] |
| error | no empty swatches; tray shows error title, body and one [Try again] (6.3 error) |
| copy failed (D6) | the value appears as selected text in a small `.surface` popover under the swatch ([Press Ctrl+C or Cmd+C to copy]); no badge |
| forced colors (D2) | the swatch keeps its real color (`forced-color-adjust: none`), 2 px `CanvasText` border, label still `--swatch-ink`; focus ring is a 3 px `Highlight` outline at 3 px offset, so it survives |
| reduced transparency | tray `--surface`, hairline border; swatches unchanged |

HIG basis: swatches are content so they stay solid; the tray is the only glass. Palette tint (optional) is capped at .08, so the result stays at least 5.32:1 (light) / 5.12:1 (dark) for `--ink-2`.

### 6.5 Library grid and card
**Library heading row** (`.library-head`): flex row, wrap, `align-items: center`, gap `--space-3`: `<h2>` [Your library] (`--type-title-2`), count `--type-small` `--ink-2`, and, only after a delete, the persistent **Undo delete** button (D-006: no time limit) as a secondary button (44 px high, `--fill`, ink label, undo glyph) pushed to the row end (`margin-inline-start: auto`). It always sits in the same place, is the first Tab stop inside the section and takes focus after Delete. At 320 px or 400 % zoom it wraps under the heading, full width. It disappears on the next delete (replaced), after Undo, or when the page is left; there is no fade timer. It is content-layer UI (solid), never inside a toast.
**Inline message line** (`.inline-note`, directly under the heading row, in flow, never overlaying cards): `.surface`-style row, radius `--radius-md`, padding `--space-3 --space-4`, 4 px start border in `--danger-icon`, 20 px error glyph, text `--ink` (`--type-small`) such as [Couldn't delete that palette. Try again.], buttons **Try again** (secondary) and **Dismiss** (tertiary), `role="alert"`. States: default; hover/pressed/focus per button table; loading (Try again shows spinner, row stays); dismissed (row removed, focus to the heading); contrast: glyph and border 6.54:1 light / 7.45:1 dark on `--surface`, text `--ink` 18.9 / 15.6; forced colors: border becomes `CanvasText`, glyph and words carry the meaning. The same pattern serves [Couldn't restore that palette] and the persistent Settings lines (Backup saved, Added n photos) with a Dismiss button. Never auto-dismisses.

Grid: `display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--grid-min), 1fr)); gap: var(--space-4)`; two columns at 360 px, one never below 160 px. Newest first. Page title `--type-title-1` with a count in `--ink-2`.
Card = `<article class="surface">` radius `--radius-md`, overflow hidden, no blur:
1. thumbnail (aspect-ratio 4/3, `object-fit: cover`, `alt=""` because the card button name already says it), 2. palette strip below the image: up to 6 segments, 14 px high, flex-grow = share, no gaps (content, solid), 3. text block padding `--space-3`: name `--type-small-strong` (1 line, ellipsis), date `--type-caption` `--ink-2`, visible [n colors] `--type-caption` `--ink-2`. Strip segments are `.color-chip` with `--swatch` and `--share` set by JS, `aria-hidden`.
The open action is one `<button>` (stretched over the card via `::after`, the name is its label); the delete chip (44 x 44, `.glass`, pill, trash glyph `--ink`, accessible name "Delete [name], [date]") sits top-end over the photo as a separate focusable button with a higher stacking context.

| State | Visual |
|---|---|
| default | as above |
| hover (`hover:hover`) | lift `--lift`, `--shadow-2`; delete chip fades in (always visible on touch and on focus) |
| pressed | scale `--press-scale` |
| focus-visible | ring on the open button drawn around the whole card (`outline` on card via `:has(:focus-visible)` fallback to the button's ring); delete chip has its own ring |
| disabled / deleting | card `opacity .5`, `inert`, spinner on the chip until removed; then the persistent Undo delete button appears beside the heading (no toast carries the action) |
| loading | thumbnail skeleton and two skeleton text lines (static under reduced motion) |
| error | thumbnail failed: tile filled with a hard-stop gradient of the saved colors plus a broken-image glyph and name; still openable |
| empty library | `.surface` panel with three overlapping 56 px swatch circles (`--accent-soft` and `--fill` tones, decorative), headline [Wren empty], one primary [Add photo]; the S3 variant adds a secondary [Import backup] |
| reduced transparency | chip becomes solid `--surface`, hairline border |

### 6.6 Entry detail sheet
`<dialog class="glass-thick sheet" aria-labelledby>` opened with `showModal()` (focus trap, Esc, focus returns to the card). Layout:
- < 720: bottom sheet, full width, `max-height: calc(100dvh - var(--space-4) - var(--safe-top))`, radius `--radius-xl --radius-xl 0 0`, `padding-bottom: var(--safe-bottom)`, decorative grab handle (36 x 5 px, `--fill-strong`).
- >= 720: centered, width `min(var(--sheet-max), 100% - 2 * var(--gutter))`, max height 88dvh, radius `--radius-xl`.
Sticky header (inside the sheet, no second blur): name `--type-title-3` (1 line, ellipsis, full name in `title` and in the body), date `--type-caption` `--ink-2`, Close icon button (44). Scrolling body, gap `--space-4`:
1. segmented control Photo | Color map; 2. `<figure>` on `--surface-2` radius `--radius-md`, image `object-fit: contain`, `max-height: 50dvh`, `alt="Uploaded photo, [date]"` (color map: "Color map of [name]");
3. palette area: a `.surface` panel (not glass) holding the swatch list and share bar from 6.4 plus a format segmented control; 4. footer actions: **Copy all** (primary, the single primary action), Delete (tertiary, ink label + `--danger-icon` trash).

| State | Visual |
|---|---|
| open | sheet slides up 24 px + fades, `--dur-slow` `--ease-spring`; scrim fades in at `--dur`; close 200 ms ease; none under reduced motion |
| default / hover / pressed / focus | per component tables |
| loading | image area skeleton while the Blobs load (`getEntry`), header already shows the name; swatches shown from the list data |
| error | load failure: inline message in the body (`--danger-icon` + `--ink`, role alert) with [Try again] and [Close]; delete failure same pattern |
| deleting | Delete button loading, all body controls `aria-disabled` |
| long content, 320 px / 400 % zoom (A7.6) | the dialog itself is the scroll container (`dialog.glass-thick`: `max-height: 100dvh - 16px`, `max-width: 100vw - 16px`, `overflow: auto`, `overscroll-behavior: contain`, `overflow-wrap: anywhere`; all in `tokens.css`); title wrapper `.sheet-sticky-top` (`min-height: var(--sheet-top-h)` = 64 px), Done/actions wrapper `.sheet-sticky-bottom` (`min-height: var(--sheet-bottom-h)` = 72 px), both opaque `rgb(var(--glass-tint))` so scrolled text never shows through. **S1 (2.4.11):** `html`'s scroll-padding does not reach a dialog, so `dialog.glass-thick` and `dialog.surface` carry `scroll-padding-top: calc(var(--sheet-top-h) + 8px)` and `scroll-padding-bottom: calc(var(--sheet-bottom-h) + 8px)`; if Milo's real sticky parts are taller, he overrides the two custom properties on the dialog (a larger real height with smaller tokens leaves an overlap). Verified by tabbing forward and backward through 30 buttons at 400 x 500, 320 x 256 and 320 x 568: 0 of 30 under the header or footer in every case. Verified at 320 x 256 and 320 x 568: fits the viewport, scrolls inside, no horizontal scroll, title and Done fully visible at scroll top and bottom. Buttons use `min-height` and wrap; the grab handle is hidden when height < 400 px |
| reduced transparency / contrast | `--surface`, hairline, scrim unchanged |

### 6.7 Banners
`<div class="glass-thick banner" role="alert|status">` placed in flow under the top bar, margin-inline `--gutter`, max width `--content-max`, radius `--radius-lg`, padding `--space-3 --space-4`, border-inline-start 4 px in the status `--*-icon` color.
Grid: glyph (20) | text (title `--type-small-strong`, body `--type-small` `--ink-2`) | actions. Actions: at most one primary button (`.btn` primary) plus one tertiary; < 560 they wrap below the text, full width. Optional dismiss icon button (44) except for errors that block work.
Types and mapping to C5 IDs: error (E1 engine failed: [Try again], role alert), warning (U1 blocked update, auto-dismisses when unblocked, role status; S2 persist denied), info (U2 new version: [Reload], role status), success is a toast, not a banner. Max 2 visible; extra ones collapse to "[n more]".

| State | Visual |
|---|---|
| default | as above |
| enter / exit | height and opacity at `--dur` (grid-template-rows 0fr to 1fr); none under reduced motion |
| action hover / pressed / focus | button table |
| action loading | button spinner and `aria-busy`; banner stays |
| action disabled | while the retry runs |
| resolved | replaced by an inline [Done] status for 3 s, then removed (auto-dismiss only for U1) |
| error inside banner | if retry fails, text updates in place and the live region re-announces |
| reduced transparency | solid `--surface`; border-start stays |

### 6.8 Confirm sheet (delete one, reset app data)
`<dialog class="glass-thick confirm">`, width `min(400px, 100% - 2 * var(--space-4))`, radius `--radius-xl`, padding `--space-5`. >= 560 centered; < 560 anchored to the bottom with `margin-bottom: calc(var(--space-2) + var(--safe-bottom))`.
Content: title `--type-headline`, body `--type-small` `--ink-2`, button stack gap `--space-2`: **Cancel** (secondary, initial focus: safest default; `autofocus`), destructive confirm (`.btn` destructive, full width < 560, side by side right-aligned >= 560 with Cancel first).
No icon-only decorations. HIG: avoid alerts for undoable actions; single delete uses the persistent Undo delete button (6.5), so this sheet is only for non-undoable actions. Reset app data is now its own page (6.11), not a dialog. It also gets the dialog scroll rules from 6.6 (title and buttons stay reachable at 320 px / 400 % zoom).

| State | Visual |
|---|---|
| default / hover / pressed / focus | button table; Esc = Cancel, focus returns to the trigger |
| loading | destructive button spinner; Cancel gets `aria-disabled="true"` (never the `disabled` attribute, so focus is not dropped); body unchanged |
| blocked (U1 while resetting) | inline warning row (glyph + ink text) above the buttons, role status; action stays busy |
| error | inline error row, buttons re-enabled, label becomes [Try again] |
| done | sheet closes, success toast |
| reduced transparency | `--surface`, hairline |

### 6.9 Toast (shared, in flow: WCAG 2.4.11 Focus Not Obscured)
Toasts never float over content. They are rendered into a **reserved toast region** (`.toast-region`, an in-flow block, collapsed to 0 height when empty, expanding with `grid-template-rows 0fr -> 1fr` at `--dur`, instant under reduced motion):
- Home: directly under the "Your library" heading row and its inline note (so it is above the grid and below the focus target the person just used), full content width, left aligned.
- Inside a dialog (A1): the region is the last child above the sticky footer, so it is spoken from the dialog's own status region and cannot sit outside the modal.
The toast itself is `.glass-thick` (radius `--radius-lg`, padding `--space-3 --space-4`, max width `min(100%, 420px)`), text `--type-small` `--ink`, optional small tertiary action only for items that are not essential (essential actions use the persistent patterns in 6.5). It is not focusable. It stays at least 5 s and pauses while hovered (it is not focusable, so there is no focus pause); the status text is announced separately and is not tied to the visual. Because nothing is fixed or sticky at the bottom, no focused element can be covered by a toast. The only sticky layers are the top bar and the sheet footer; `html` has `scroll-padding-top: calc(var(--bar-stack-h) + 8px + safe-top + 16px)` and `scroll-padding-bottom: 32px`, and dialogs get their own `scroll-padding-top/bottom` (S1, section 6.6). Verified: tabbing upward through 25 controls under a 56 px sticky bar keeps every focused control at least 80 px from the top.

### 6.10 Plain text pages (How it works, Resources)
Same top bar, then `<main class="prose">` on `--bg`: column `max-width: var(--measure)` (68ch), margin-inline auto, padding-inline `--gutter`, margin-block `--space-6`.
- h1 `--type-title-1`; lead paragraph `--type-body` `--ink-2`; h2 `--type-title-3` with `margin-top: 2em`; paragraphs `--type-body`, `line-height: 1.6`, `margin-block: 1em`.
- Links: `--accent-text` (>= 5.84:1), underlined (`text-underline-offset: 3px`, 1.5 px; 2.5 px on hover), same color when visited (underline is the non-color cue), ring on focus. Links wider than text get 44 px high hit areas via padding where they stand alone (lists).
- Steps (How it works): `<ol>` with counter badges 32 px circle `--fill`, number `--ink` 600; step title `--type-headline`, text `--type-body`; optional figure with caption `--type-caption` `--ink-2`, image radius `--radius-md`.
- Callout (privacy note): `.surface` with 4 px start border `--accent-fill`, padding `--space-4`, title in `--ink`.
- Resources: list of link rows, each a `.surface` (padding `--space-4`, min height 44): title link (`--accent-text`, 600), one-line description `--ink-2`, trailing external glyph with visually hidden [opens in a new tab]; hover lifts `--lift`; focus ring on the link; `rel="noopener"` and `target` only if Wren wants new tabs.
- `code` `--type-code` on `--fill`, radius `--radius-xs`, padding 2 x 6; `kbd` same plus 1 px `--hairline` bottom border 2 px.
- Footer: `--type-caption` `--ink-2`, privacy line.

| State | Visual |
|---|---|
| default | as above |
| link hover / pressed / focus | thicker underline / `--accent-fill-pressed` text on pressed / two-tone ring |
| loading, error | static pages; none |
| dark | `--bg` `#0b0b0d`, ink `#f5f5f7`, links `#64a8ff`; no color inversion of figures |
| reduced transparency / motion | only the top bar changes (solid); no motion on these pages |
| 200 % zoom / 320 px | single column, no horizontal scroll, `overflow-wrap: anywhere` on long URLs |

### 6.11 Reset page (`reset.html`, R1 to R5)
A static page that works without `app.js` (it loads `tokens.css`, `app.css` and `reset-page.js`; the visual layer is only classes). Same top bar markup reduced to the brand link (no nav, no Add photo) so a broken app cannot leak into it. Below it `<main class="prose reset">` on `--bg`, then one `.surface` panel (`max-width: 520px`, centered, padding `--space-5`, radius `--radius-lg`): glyph (32 px) + `<h1>` (`--type-title-2`, `tabindex="-1"`, focused on load), body `--type-body`, a persistent line area (`role="status"`), and a button stack (gap `--space-3`; full width < 480, a row >= 480).
Buttons in DOM and visual order: **Cancel** (`<a class="btn secondary" href="index.html">`, first Tab stop, safe default), *Export backup first* (tertiary, only when the library opens and has entries), **Reset app data** (destructive, `--danger-fill` with white text 6.54:1 / 4.83:1, never first).

| ID | Visual |
|---|---|
| R1 confirm | warning glyph (`--warning-icon`), h1 [Reset app data?], body in `--ink` / `--ink-2`, three buttons as above |
| R1b backup saved | persistent line under the buttons: success glyph (`--success-icon`) + [Backup saved.] in `--ink`; focus returns to *Export backup first* |
| R2 resetting | buttons `aria-disabled` (dimmed, focusable not required), line [Resetting...] with the static indeterminate bar (`.progress--indeterminate`, full-width solid under reduced motion; it may animate otherwise, aria-hidden) and a `.spinner` next to the text; focus on the line (`tabindex="-1"`) |
| R3 done | success glyph, h1 [App data reset], body, one primary **Start fresh** (link styled as primary button) |
| R4 waiting for other tabs | warning glyph, h1, body, primary **Try again**, tertiary link [Back to the app]; the static bar stays (no loop under reduced motion) |
| R5 failed | error glyph (`--danger-icon`), h1 in `--ink` (text may use `--danger-text` on `--surface`: 6.54:1 / 7.45:1), body, primary **Reload page** |
| hover / pressed / focus | button table; forced colors: glyphs are shapes, borders `CanvasText` |
| light / dark / contrast | solid panel in all modes (no glass on this page); more contrast: 2 px solid border |
| 320 px / 400 % zoom | single column, buttons full width, panel and page scroll normally, no horizontal scroll |

## 7. Motion summary

| Motion | Duration / easing | Reduced motion |
|---|---|---|
| hover lift, press scale, color changes | `--dur-fast` 120 ms `--ease` | none |
| swatch pop-in (stagger 30 ms, max 7) | `--dur` 260 ms `--ease-spring` | none |
| sheet, dialog enter | `--dur-slow` 340 ms `--ease-spring`; exit 200 ms | none |
| banner, in-flow toast region | 260 ms expand, 200 ms collapse | none |
| progress pulse, indeterminate sweep, skeleton shimmer, spinner | 1.2 s, 1.4 s, 1.4 s, 0.8 s loops | `animation: none` in the `tokens.css` recipes (verified); the indeterminate bar is a static full-width bar |
HIG Motion: purposeful, brief, optional; frequent interactions (hover/press) are subtle.

## 8. Checklist before hand-off to Milo
- Light, dark, reduced transparency, no `backdrop-filter`, more contrast, reduced motion, forced colors: tokens defined; glass contrast measured (section 4); forced colors checked for swatch color, border and outline (system colors are not contrast-measured).
- No `style=""`, no inline `<style>`, no `setAttribute('style')`: only classes and `style.setProperty('--x', v)`.
- Every component above lists default, hover, pressed, focus-visible, disabled, loading and error behavior.
- Add `<meta name="color-scheme" content="light dark">`; keep `tokens.css` loaded before `app.css`.
- Ask `accessibility-expert` (via the orchestrator) for sign-off; visual QA of built screens is mine to do after Milo builds them.

## 9. Open items / UNVERIFIED
- UNVERIFIED: real Safari/Firefox rendering of the glass (measured in Chromium only). Verify with the browser matrix test; `-webkit-backdrop-filter` is included.
- UNVERIFIED: the true `@supports not (backdrop-filter)` branch (Chromium supports it); simulated by rewriting the CSS.
- UNVERIFIED: real Windows High Contrast themes (Aquatic, Desert, Night sky, black/white; Playwright emulation only). Ring is now `CanvasText` for buttons and links, `Highlight` for chips; the `:has(:focus-visible)` card ring is not tested.
- UNVERIFIED: `.toast-region` height transition and the `scroll-padding` values are measured only with a generic sticky bar, not the built page; Tess should repeat the Tab-through test on the real Home.
- UNVERIFIED: whether the `Copied` badge at 3 s plus text-spacing overrides (D3) clips on a 88 px swatch; check with the WCAG text-spacing bookmarklet once built.
- UNVERIFIED: `min()` inside `rgb(... / alpha)` for the tint clamp works in Chromium (measured). Older Safari/Firefox are expected to support it but this is untested; `.glass` therefore declares a plain `background` first, so an engine that rejects the layered form keeps the untinted glass.
- Needs Wren's flow for exact layout of the camera panel and copy; copy placeholders above are not final.
