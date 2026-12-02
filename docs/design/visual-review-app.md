# Visual review of the built app (Sable)

Reviewer: Sable (ui-designer-apple-liquid-glass). Date: 2026-12-02. Against: `docs/design/visual-spec.md` and `public/styles/tokens.css`.
Built app served with `node scripts/serve-local.mjs --port 8093` (real Netlify headers, so the CSP is active: no inline styles).
Method: Playwright Chromium, deviceScaleFactor 1. Matrix: light, dark, reduced transparency (CDP `prefers-reduced-transparency: reduce`),
forced colors (`forcedColors: 'active'`), each at 1280 px and 320 px. Scenes: Home H0, engine loading (opencv.js delayed 6 s), working tray,
result (Fruits sample, Baboon through the file input), copied badge, library with 2 items, entry dialog, Settings, E1 banner (opencv.js
route fulfilled with 404), `reset.html` R1 and R3, How it works, Resources. Scripts and all 100+ screenshots stay in the scratchpad
(`/tmp/claude-0/-home-user-CVFinal/1e956042-6aaf-5d5f-823d-fdd8b3a630c9/scratchpad/sable/`: `review.mjs`, `review2.mjs`, `review3.mjs`, `shots/`).
Ten key screenshots (about 350 KB in total, quantized and cropped) are in `docs/design/screenshots/`; the rest of the 100+ stay in the scratchpad. File names below that are not in the folder are scratchpad files.

Severity: High = fails an accessibility or core visual rule; Medium = visibly off-spec, user can notice; Low = polish.

## Verdict

The built app follows the spec closely: glass only on the top bar, trays, dialogs and banner; solid content cards; swatch labels always readable;
no console errors in any of the 8 runs; no horizontal scroll in any scene at 320 px. **One High finding** (the library delete chip is invisible on dark photos)
and five Medium/Low spacing and polish items for Milo. I fixed three token-level items myself in `tokens.css` (listed at the end).

## What passed (measured)

| Check | Result |
|---|---|
| Glass only on the functional layer | Elements with `backdrop-filter` on Home: `header.bar`, `#tray`, `.palette-tray` (+ dialogs when open, the E1 banner, the card delete chip). Content cards, swatches, photos, library cards, add panel: none. |
| Top-bar blur not broken | `html`, `body`, `main`, `#home`: `filter none`, `opacity 1`, `transform none`, `will-change auto`, `contain none`. Bar over the result photo showed blurred content behind it (`light-1280/07-library-grid.png`). |
| Swatches solid, label color | Fruits: 6 swatches at 94 x 94, labels black or white, ratios 5.17 to 17.69; Baboon 5.89 to 9.23. All swatches `backdrop-filter none`, `filter none`, `opacity 1`. |
| Type scale | Add headline 28/33.6 700, library title 28 700, body 17, small 15, caption 13, hero button 17/22 600, brand 17 600, plain page h1 34 and paragraphs 17: all match the spec. |
| Sizes | Top bar 1080 x 56, buttons 44, hero buttons 52, icon buttons 44 x 44, delete chip 44 x 44. |
| Focus rings | `3px solid #004aa8` offset 2 px with a white 3 px gap (light), `#7db6ff` with black gap (dark); on swatches the gap is present once the 120 ms transition ends; card ring drawn around the whole card; segmented radio ring visible (`10b-settings-focus.png`). |
| Horizontal scroll at 320 px | None in any scene or theme (Home, result, library, dialogs, E1, reset R1/R3, both plain pages). |
| Contrast on real rendered glass (pixel method, text hidden) | Top bar 18.4 / 12.07 (ink / ink-2), bar over the result photo 13.98 / 9.17 (light), 14.13 / 10.12 (dark); palette tray 17.16 / 11.26; entry dialog 14.63 / 9.60; settings dialog 14.9 / 9.78; E1 banner 17.31 / 11.36. Dark: bar 16.27, tray 16.27, dialogs ≥ 14.92, banner 15.96. All far above the 4.5 needed and above the worst-case bound in the spec (8.11 / 5.32 light, 7.15 / 5.12 dark). The real pages sit over `--bg` and ordinary photos, so they do not reach the harness's black/white worst case. |
| Reduced transparency | Glass computed `--glass-alpha: 1`, no blur: top bar, tray and dialogs are solid (`rt-*` runs: min pixel 247 to 255 under the light glass, ink 17.6 to 18.9). |
| Forced colors | Swatches keep their exact colors with a 2 px system border; share-bar and strip segments outlined; buttons get 1 px `ButtonText` borders; ring visible; all glass becomes Canvas (`screenshots/forced-1280-result.png`). |
| Copied badge (A5, S2) | 24 x 24 check circle, absolute at the swatch top-end corner, no overlap with the value line, solid ink fill (scratchpad `extra/badge-light.png`). Under the WCAG text-spacing overrides the 6 swatches stayed 94 x 94 with no clipping. |
| Segmented control + K field (S3) | Track border `1px #7a7a80` (3.82 to 4.27:1), selected segment has the 2 px ink ring + check + weight 600, field border `#7a7a80`, 44 px high (`10-settings.png`). |
| Disabled while working | All four add buttons `aria-disabled="true"`, `aria-describedby="tray-hint"`, `--fill` background, `--ink-disabled` text; none was removed. |
| Dialog geometry | Entry dialog 640 x 784 at 1280 and bottom sheet at 320; sticky heights 80 / 76 equal `--sheet-top-h` / `--sheet-bottom-h` set on `dialog.sheet` (no overlap, spec rule S1 met). |
| E1 banner | Glass thick, 4 px danger start border, error glyph, one primary button focused. |

## Findings

### V1 (High) Library delete chip is invisible on dark photos
- Where: `.card__delete` in `app.css` (class `btn btn--icon`). Screens: scratchpad `extra/library-light.png` (the Fruits card; fixed view: `screenshots/recheck-library-chip-light.png`).
- Measured: the chip background is `--fill` (rgba(120,120,128,.14) light, .32 dark) plus blur, not glass. Trash glyph `--ink` over the Fruits photo: **1.01:1 light, 1.00:1 dark**; over the Baboon photo 5.65 light, 3.23 dark. WCAG 1.4.11 needs 3:1; spec 6.5 says the chip is `.glass` (alpha .72 / .84).
- Owner: Milo. Fix (app.css): `.card__delete { background: rgb(var(--glass-tint) / var(--glass-alpha)); border: 1px solid var(--glass-border); box-shadow: var(--glass-highlight), var(--shadow-2); }` (keeps the existing `backdrop-filter`). Verified by injecting exactly this rule: glyph contrast **14.29 / 10.80 light, 12.37 / 15.31 dark** over the two photos. Do the same for any other control that sits directly on a photo.

### V2 (Medium) Banner geometry: double gutter and no gap below
- Where: `#banners` (`.banner-area`) sits inside `main`, and both have `width: min(var(--content-max), 100% - 2 * var(--gutter))`. Measured at 1280: main 100 to 1180, banner 132 to 1148 (32 px narrower each side than every other block); the banner bottom (204) touches the add panel top (204).  Screens: scratchpad `light-1280/09-e1-banner.png`, `screenshots/light-320-e1-banner.png` (banner left edge at 32, panel at 16).
- Owner: Milo. Fix: `.banner-area { width: auto; margin-inline: 0; }` and `.banner-area:not(:empty) { margin-bottom: var(--space-4); }`.

### V3 (Medium) In-flow toast shows a hard-edged shadow band
- Where: `.toast-region__inner { overflow: hidden }` clips the toast's `--shadow-3` (0 16px 48px). Visible as a grey rectangle behind "Saved to your library" (scratchpad `light-1280/04-result-fruits.png`, `light-320` too); the toast is also 420 px wide with a 63 px region.
- Owner: Milo. Fix: `.toast { box-shadow: var(--glass-highlight), var(--shadow-1); }` (or `padding: 0 0 var(--space-4)` on the inner box with `overflow: clip` and `overflow-clip-margin`). Spec 6.9 asks for glass thick but not an outer drop shadow in a clipped region.

### V4 (Low) Copy-fallback popover is 80 px wide
- Where: `.popover` (D6, clipboard blocked) wraps "Press Ctrl+C or Cmd+C to copy." onto four lines because it shrinks to the 94 px swatch item (`05-swatch-copied.png`).
- Owner: Milo. Fix: `.popover { width: max-content; min-width: 180px; max-width: min(260px, 90vw); }`.

### V5 (Low) Entry/Settings dialog header and footer look whiter than the body (light mode)
- Where: `.sheet-sticky-top` / `.sheet-sticky-bottom` are opaque `rgb(var(--glass-tint))` (255) while the glass body over the dimmed page measures 229 to 241 (Δ about 20 levels); dark mode differs by only 2 to 5 levels (`screenshots/light-1280-entry-dialog.png`, scratchpad `dark-1280/08-entry-dialog.png`).
- Owner: Sable (token) and Milo. Accepted for now: it reads as header and footer bars and keeps scrolled text from showing through. If it bothers the team, set `--sheet-bar-bg: rgb(var(--glass-tint) / .94)` plus a 12 px blur on the sticky parts. Not changed.

### V6 (Low) Programmatic heading focus draws a heavy ring
- Where: `reset.html` focuses the `<h1 tabindex="-1">` on load; in dark mode the focus-gap shadow made a black halo band around the title (scratchpad `dark-320/11-reset-r1.png`). `tokens.css` applied the two-tone ring to every `[tabindex]`, including `-1`.
- Fixed in tokens (see below): `[tabindex="-1"]` no longer gets the gap shadow. `app.css` still gives these headings a plain 3 px outline on `:focus-visible`; Milo may drop that too, since the element is not an interactive control (WCAG 2.4.7 concerns operable controls). Owner: Milo (optional).

### V7 (Low) Settings: the segmented control stretched to full width
- Where: `.segmented` is a flex/grid child, so the track ran the whole row with the three options left-aligned and an empty right half (`screenshots/dark-320-settings.png`).
- Fixed in tokens: `.segmented { width: fit-content; max-width: 100%; justify-self: start; }` (now 221 px wide at both sizes).

### V8 (Low) Library showed a single column at 320 px
- Where: `--grid-min: 160px` needs 336 px for two columns; at 320 px the cards are one 288 px column (`light-320/04-result-fruits.png`), contrary to the spec note "two columns at 360".
- Fixed in tokens: `--grid-min: 132px` under 360 px. Measured: two 136 px columns, no horizontal scroll (`library-320-after-token-fix.png` in the scratchpad).

### V9 (Low) Working tray: the add controls all turn into flat grey pills
- Where: while a photo is processed the outline sample buttons lose their border (`border-color: transparent` in `.btn[aria-disabled]`) and look like the secondary buttons (`working-disabled.png`, scratchpad). Readable and consistent, but the "Try the Baboon sample" outline disappears, so the three button styles collapse into one.
- Owner: Milo (optional). Fix: keep `border-color: var(--hairline)` for `.btn--outline[aria-disabled="true"]`.

### V10 (Info) Dialog sticky bar heights are set per dialog
- `dialog.sheet { --sheet-top-h: 80px; --sheet-bottom-h: 76px }` matches the measured 80 / 76 for entry and Settings; the camera and S1 dialogs have no sticky parts (they use `.sheet__body` only). If those dialogs ever get sticky parts, override the tokens there too.

## Changes made in `tokens.css` (token-level, additive)
1. `.segmented` fits its content (V7).
2. `--grid-min: 132px` under 360 px width (V8).
3. The base focus rule no longer matches `[tabindex="-1"]` (V6): no gap shadow on programmatically focused headings, interactive elements unchanged.
Re-run after the change: Settings segmented width 221 px, 2 columns at 320 px, swatch focus gap `0 0 0 3px #fff` / `#000` present, no horizontal scroll. The tokens harness (`run.mjs`, 458 checks) is unaffected by these three edits.

## Not covered / UNVERIFIED
- Safari and Firefox rendering; real Windows High Contrast themes (Playwright emulation only).
- Camera sheet and S1 dialog were not captured (need a camera / quota error); their markup matches the confirm pattern.
- Real worst-case glass contrast over arbitrary photos is bounded by the harness numbers in the spec; the screens above are ordinary cases.
- Disabled-state screenshots right after a click can show mid-transition colors (120 ms); measure after 300 ms.

## Re-check after fixes (Step 3)

Re-run on the rebuilt app (same server, Chromium, `recheck.mjs` in the scratchpad). Screenshots kept under `docs/design/screenshots/recheck-*.png`
(each under 100 KB). Milo applied everything asked; all items verified.

| Item | Result |
|---|---|
| V1 delete chip | Fixed. Glass chip (`--glass-tint` at `--glass-alpha`, glass border and shadow). Glyph contrast over the real photos: **14.29 / 10.80 light** (Baboon / Fruits), **12.37 / 15.31 dark** (was 5.65 / 1.01 light, 3.23 / 1.00 dark). `recheck-library-chip-light.png`. |
| V2 banner area | Fixed. Banner spans exactly the main column (inset 0 at 1280; was 32 px) and the gap to the add panel is 16 px (was 0). With E1 + U2 (second page bumping the DB version) the two banners stack at 12 px gaps. |
| `{n} more` control | I could only trigger two real banners (E1 + U2; U1 needs a blocked upgrade I cannot provoke). I injected a third banner and a `.banner-more` button into the live DOM: the button renders 44 px high, tertiary, below the third banner with 16 px to the add panel (`recheck-three-banners.png`). Low: the control sits directly under the last banner with 0 px gap (banner bottom 476 = control top 476); add `margin-top: var(--space-2)` to `.banner-more` (Milo). Note the app shows at most 2 banners and hides the rest behind this control, so in production the third banner is not rendered; the screenshot is only for the control's look. |
| V3 toast shadow | Fixed. `.toast` uses `--glass-highlight` + `--shadow-1`; no clipped grey band in light or dark (checked crops of both). |
| V4 popover | Fixed. Width 225 px (was about 80), 56 px high, two lines (`popover-light.png` in the scratchpad). |
| V9 disabled outline buttons | Fixed. While working, both sample buttons keep a 1 px `rgba(60,60,67,.22)` border and a transparent fill, so they stay distinguishable from the grey secondary buttons. |
| V6 heading focus | Fixed. `h1#reset-title` is focused on load with `outline: none` and no box-shadow in dark at 320 px (no black halo). |
| F6 (Noor) sticky header/footer at 400 % zoom | Fixed. At 320 x 256 the entry dialog's header and footer are `position: static` (rule `max-height: 480px`), the dialog scrolls as one document (scrollHeight 933, clientHeight 238, no horizontal overflow), scroll-padding is 0, and tabbing through the dialog gave **0 of 28** stops hidden or obscured (checked with `elementFromPoint`). Screenshot: `recheck-entry-320x256-bottom.png`. |
| New `public/404.html` | Served with status 404. Light and dark at 320 and 1280: h1 34 px, primary button 255 x 44, top bar is the only glass element, no horizontal scroll, footer links present. `recheck-404-dark-320.png` (the light and 1280 variants are in the scratchpad). |

Screenshot folder trim: `docs/design/screenshots/` went from 2.3 MB to about 350 KB (10 PNGs, cropped and quantized). Kept: Home, result, entry dialog, forced-colors result, the two 320 px views (E1 banner, dark Settings) and the four re-check shots.
