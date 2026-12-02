# Relative luminance and contrast ratio (WCAG 2.2)

**Sources**
- WCAG 2.2 definition of relative luminance: https://www.w3.org/TR/WCAG22/#dfn-relative-luminance
  (source: `w3c/wcag/guidelines/relative-luminance.html`)
- Understanding SC 1.4.3 Contrast (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
  (source: `w3c/wcag/understanding/20/contrast-minimum.html`)
- Understanding SC 1.4.11 Non-text Contrast: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html

## Relative luminance (sRGB)
`L = 0.2126·R + 0.7152·G + 0.0722·B`, where each channel `c = C/255` is linearized:
`c ≤ 0.04045 ? c/12.92 : ((c + 0.055)/1.055)^2.4`.
(WCAG 2.2 uses 0.04045; the relative-luminance page notes the value in the definition "was different (0.03928)" in earlier versions. The difference is negligible for 8-bit values.)

## Contrast ratio
`(L1 + 0.05) / (L2 + 0.05)` with L1 the lighter. Range 1:1 to 21:1.
- **1.4.3 (AA):** text and images of text need **at least 4.5:1**; large text (≥ 18 pt, or 14 pt bold) needs **3:1**.
- **1.4.11 (AA):** UI component boundaries, states and focus indicators, plus meaningful graphics, need **3:1** against adjacent colors.
- Treat the thresholds as strict minimums: compute the exact ratio and don't round up (4.48:1 is a fail).

## Verified values (examples/02)
| Pair | Ratio |
|---|---|
| black / white | 21.0:1 |
| #777777 / white | 4.48:1 (fails AA) |
| best of black/white text on #808080 | 5.32:1 (not the worst case) |
| **worst case over all greys** (full sweep of 0..255) | **4.61:1 at grey 117** (`#757575`) |
| **worst case over all sRGB colours** (Sable, step 5, 132,651 colours) | **4.58:1 at rgb(75,125,135)** |
Black-or-white label text always reaches ≥ 4.5:1 on any opaque swatch, but with a thin margin: the worst case is **4.58:1
at rgb(75,125,135)** (Sable, `docs/design/visual-spec.md`; re-checked here: grey sweep minimum 4.61:1 at grey 117, so the
greys are not the worst colours). An earlier draft of this note said "≈ 5.3 worst case mid-grey": that was only the value at
`#808080`. The guarantee holds only if the label is drawn directly on the fill: no opacity, blend mode or gradient scrim.
Verified on six representative swatches in example 02; the sweeps are above (re-run with the formula in `color.mjs`).

## Applies to this app
- Swatch labels: `bestLabelColor(rgb)` picks black or white.
- Text on glass: compute against the glass tint composited over the photo (Sable's example 01).
- Swatch outline against the tray (non-text contrast): add a 1px border when the swatch-to-tray ratio is < 3:1.
