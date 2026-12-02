# Palette spot-check on the built app (Iris)

Script: `tests/fixtures/palette-review/app-check.mjs` (Playwright Chromium, `node scripts/serve-local.mjs --port 8094`, `?test`).
Images: fruits.jpg, baboon.jpg (sample button / upload), the 5 fixtures; fruits again at K=3 and K=10.
Per image it reads the swatch DOM, the saved entry (`db.getEntry`), the three Settings formats, a screenshot pixel of
each swatch, and every pixel of the result image. Expected palettes come from my own harness (`index.html` + `review.mjs`).

## Result: 1 finding (2 cases), everything else passes
| # | Check | Result |
|---|---|---|
| 1 | Shown count is the finished count, not K | Pass. Heading and swatch count agree: three-bands 3, navy/orange 2, four-quadrants 4, near-duplicates 1, solid-gray 1, fruits K=3/6/10 = 3/6/10. |
| 2 | Shares sum to 100 % | **FAIL (fruits K=6 and K=10).** Labels `29 22 15 13 12 8` and `19 13 11 11 11 9 8 7 6 4` sum to 99 %. Cause: `Math.round(c.share * 100)` per swatch in `public/js/ui/swatches.js` line 15. |
| 3 | Order by share desc | Pass (shown and saved). |
| 4 | Formats hex / rgb / hsl in Settings | Pass: every swatch value equals `formatColor(rgb, f)` in all three, all images. |
| 5 | Names sensible | Pass overall (brown, olive, dark green, red, blue, light teal, very light grey, grey). Minor, no fix: fruits K=10 has two "Brown"/"Olive" swatches, so a name alone does not tell neighbours apart (the hex value does). |
| 6 | Label colour = textColor, contrast >= 4.5 on the rendered swatch | Pass: computed label colour equals saved `textColor` for every swatch, and the screenshot pixel contrast is >= 4.5:1 for all 42 swatches. The rendered background matches the hex within dE 3. |
| 7 | Saved colors identical to shown | Pass: same hex and order, shares sum to 1 (1e-9), saved entry has `name`, `hsl`, `textColor`; `k` equals the setting. |
| 8 | App palette = my harness `finalizePalette(raw, {8, 0.01})` | Pass: MATCH on all 14 K=6 comparisons (fruits, baboon, fixtures). |
| 9 | Result image uses palette colours only | Pass: 0.0 % of pixels more than dE 2 from a shown swatch. near-duplicates has 2 distinct colours, max dE 0.5 from the one shown swatch. |
| 10 | K=3 and K=10 on fruits | Pass: 3 and 10 swatches, shares sorted, results saved. |

## Finding 1: displayed shares can add up to 99 %
- Owner: Milo (`public/js/ui/swatches.js`).
- Fix: `renderPalette` should use the new `sharePercents(colors)` from `public/js/color/color.js` (largest remainder, always sums to 100, tested in `tests/unit/color.test.mjs`):
  ```js
  import { formatColor, sharePercents } from '../color/color.js';
  const pcts = sharePercents(colors);
  // inside forEach: const pct = pcts[i];
  ```
  The same for the entry dialog if it computes its own percentages (it uses `renderPalette`, so it follows). The aria-label uses the same `pct`.
- Severity: low (cosmetic and screen-reader text), but a visible arithmetic error.

## Not covered
Light/dark theme, forced colors, other browsers, camera input, images with large smooth gradients. Swatch hover/press transforms were disabled in screenshots.
