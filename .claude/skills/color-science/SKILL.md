---
name: color-science
description: "Color science for palettes: RGB/Lab/HSL, OpenCV 8-bit Lab scaling, Delta E merging of near-duplicates, palette ordering, HEX/RGB/HSL formatting, color names and text contrast on swatches. Use when deciding how colors are computed, merged, ordered, shown or labeled."
---

# Color science

Owner: `color-science-expert` · Used by: `opencv-js-expert`, `ui-designer-apple-liquid-glass`, `accessibility-expert`

## Spaces
- Input pixels are sRGB (canvas `ImageData`). Cluster in **CIELAB** for perceptual distance.
- **The app clusters in true CIELAB floats** (D-004 R3): `palette.js` feeds `cvtColor` a `CV_32FC3` image scaled to 0..1, so
  L is 0-100 and a/b about ±127. Lab values in the palette (`lab`) are CIE, so ΔE76 in `color.js` is plain Euclidean.
- OpenCV 8-bit Lab (`CV_8UC3`), for reference only: L ∈ [0,255] = L*·255/100; a, b stored +128. It stretches L by 2.55
  and rounds. Don't mix scalings; don't use it in the pipeline.

## Post-processing the k-means centers
1. **Merge near-duplicates:** `mergeDeltaE` = **8** (ΔE76 in true Lab, `color.js`): merge them (share-weighted mean,
   shares summed). On real photos k-means keeps centers ≥ 15 apart, so 8 is a safety net (Iris:
   `docs/design/palette-review-iris.md`). Report the final count (can be < K); the UI never shows K.
2. **Drop noise:** `minShare` = **0.01** in `color.js` (`finalizePalette`): the blur makes 0.2-0.8 % edge clusters of mixed
   colours at ΔE 20+ from the real ones, which merging cannot remove; they are dropped and their share goes to the nearest
   kept colour (sum stays 1; the largest entry is never dropped; `minShare: 0` disables).
3. **Order:** default by share (dominance). Optional orders: by hue (HSL), by lightness.
4. **Format:** `#rrggbb` (lowercase), `rgb(r g b)`, `hsl(h s% l%)`; round consistently.
5. **Name (optional):** nearest name from a small CSS-named-color list by ΔE, for accessibility.

## Text on a swatch
Choose black or white label text by **WCAG contrast ratio** against the swatch
(relative luminance; pick the higher ratio; require ≥ 4.5:1 for small text). Share the function
with `accessibility-expert` and `ui-designer-apple-liquid-glass`.
**Worst case (measured):** the best of black/white is **4.61:1 at grey 117** over the full grey sweep, and **4.58:1 at
rgb(75,125,135)** over all sRGB colours (Sable, step 5). That is the minimum over every possible swatch, so the margin over
4.5 is thin; `#808080` gives 5.32:1 and is *not* the worst case (an earlier note said "≈ 5.3 worst case mid-grey"). It holds
only for a label drawn directly on the opaque fill: no opacity, blend mode or gradient scrim.

## Quality checks
- Synthetic images with known colors → each known color matched within ΔE < 3.
- Grayscale photo → palette has near-zero chroma.
- Image with a large transparent area → transparent pixels excluded.
