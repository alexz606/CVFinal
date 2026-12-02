---
name: color-science
description: "Color science for palettes: RGB/Lab/HSL, OpenCV 8-bit Lab scaling, Delta E merging of near-duplicates, palette ordering, HEX/RGB/HSL formatting, color names and text contrast on swatches. Use when deciding how colors are computed, merged, ordered, shown or labeled."
---

# Color science

Owner: `color-science-expert` · Used by: `opencv-js-expert`, `ui-designer-apple-liquid-glass`, `accessibility-expert`

## Spaces
- Input pixels are sRGB (canvas `ImageData`). Cluster in **CIELAB** for perceptual distance.
- OpenCV 8-bit Lab (`CV_8UC3`): L ∈ [0,255] = L*·255/100; a, b stored +128. Convert back with
  `cv.COLOR_Lab2RGB` or do the math in JS consistently — don't mix scalings.

## Post-processing the k-means centers
1. **Merge near-duplicates:** if ΔE76 (Euclidean in true Lab) < ~6 between two centers, merge
   them (share-weighted mean). Report the final count (can be < K).
2. **Drop noise:** hide colors with share < 1 % unless the user asks for "all".
3. **Order:** default by share (dominance). Optional orders: by hue (HSL), by lightness.
4. **Format:** `#rrggbb` (lowercase), `rgb(r g b)`, `hsl(h s% l%)`; round consistently.
5. **Name (optional):** nearest name from a small CSS-named-color list by ΔE, for accessibility.

## Text on a swatch
Choose black or white label text by **WCAG contrast ratio** against the swatch
(relative luminance; pick the higher ratio; require ≥ 4.5:1 for small text). Share the function
with `accessibility-expert` and `ui-designer-apple-liquid-glass`.

## Quality checks
- Synthetic images with known colors → each known color matched within ΔE < 3.
- Grayscale photo → palette has near-zero chroma.
- Image with a large transparent area → transparent pixels excluded.
