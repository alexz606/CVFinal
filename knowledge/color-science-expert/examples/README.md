# Color science worked examples — verified with Node's test runner

`color.mjs` is a small, pure, dependency-free module (sRGB↔Lab per OpenCV's formula with sRGB linearization, OpenCV
8-bit Lab scaling, ΔE76, WCAG luminance/contrast, best label color, HEX/HSL, near-duplicate merge).

| # | Test file | Checks | Result |
|---|---|---|---|
| 01 | `01-lab-and-delta-e.test.mjs` | D65 reference Lab for white/black/red/blue; Lab→RGB round trip; OpenCV 8-bit scaling (red → [136, 208, 195]) costs < 0.6 ΔE; ΔE separates near-duplicates (< 2.3) from distinct colors (> 50) | ✅ 4/4 |
| 02 | `02-contrast-merge-format.test.mjs` | WCAG ratios (21:1, 1:1, #777 = 4.48:1); black/white labels ≥ 4.5:1 on 6 swatches; merging 4 k-means centers → 3 with shares summing to 1; HEX/HSL formatting | ✅ 3/3 |

```bash
cd knowledge/color-science-expert/examples && node --test *.test.mjs
```
Result on 2026-12-02 (Node 22): `# tests 7 # pass 7 # fail 0`.

## Correction after the build (label contrast worst case)
Example 02's comment and an earlier version of `docs/02` said the worst case for black/white labels is "mid-grey, about
5.3:1". That is wrong: `#808080` gives 5.32:1. Measured with the formula in `color.mjs`: worst over **all greys** is
**4.61:1 at grey 117**; Sable's sweep of **all sRGB colours** (step 5, 132,651 colours, `docs/design/visual-spec.md`) found
**4.58:1 at rgb(75,125,135)**. Black or white still clears 4.5:1 for every swatch, with a thin margin, only when the label is
drawn directly on the opaque fill (no opacity, blend mode or scrim).

Also (D-004): the app clusters in **true CIELAB floats** (not the 8-bit scaling tested in example 01), merges at
`mergeDeltaE` 8 and drops clusters under `minShare` 0.01 in `color.js`.
