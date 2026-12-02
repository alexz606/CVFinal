# CIELAB as OpenCV computes it

**Source:** OpenCV Color conversions, RGB ↔ CIE L\*a\*b\*:
https://docs.opencv.org/4.13.0/de/d25/imgproc_color_conversions.html#color_convert_rgb_lab
(source: `opencv/opencv@4.13.0/modules/imgproc/doc/colors.markdown`)

## Formula (quoted)
"In case of 8-bit and 16-bit images, R, G, and B are converted to the floating-point format and scaled to fit the 0 to 1 range."
```
[X Y Z] = [[0.412453 0.357580 0.180423]
           [0.212671 0.715160 0.072169]
           [0.019334 0.119193 0.950227]] · [R G B]
X ← X/Xn, Xn = 0.950456          Z ← Z/Zn, Zn = 1.088754          (D65 white)
L ← 116·Y^(1/3) − 16   if Y > 0.008856,   else 903.3·Y
a ← 500·(f(X) − f(Y)) + delta
b ← 200·(f(Y) − f(Z)) + delta
f(t) = t^(1/3) if t > 0.008856, else 7.787·t + 16/116
delta = 128 for 8-bit images, 0 for floating-point images
```
"This outputs 0 ≤ L ≤ 100, −127 ≤ a ≤ 127, −127 ≤ b ≤ 127."
Storage: **8-bit: L ← L·255/100, a ← a + 128, b ← b + 128**. 32-bit float: as is.

## Gamma
The doc formula starts from linear 0..1 values. OpenCV's `COLOR_RGB2Lab` treats input as **sRGB** (gamma-encoded), and
the separate `COLOR_LRGB2Lab` / `COLOR_Lab2LRGB` codes exist for linear RGB (see `ColorConversionCodes` in
`imgproc.hpp`). Our JS reference (`examples/color.mjs`) linearizes sRGB first. It matches published D65 values for
red (53.24, 80.09, 67.20) and blue (32.30, 79.19, −107.86) within 0.1.

## Consequences for the palette
> **Decision D-004 R3: the app clusters in true CIELAB floats, not 8-bit Lab** (`public/js/vision/palette.js`: convert a
> `CV_32FC3` image scaled to 0..1, so L is 0-100; fixture colours return within ΔE < 0.5, grey has chroma 0). The 8-bit
> notes below stay for reference (and for `color.mjs`'s scaling test). `finalizePalette` merges at ΔE76 < 8 and drops entries
> under `minShare` 0.01 (Iris's review, `docs/design/palette-review-iris.md`).

- k-means on an 8-bit Lab image clusters on **scaled** L (0–255) and offset a/b. Distances in L are stretched by 2.55,
  so L differences weigh slightly more than in true Lab. That is acceptable for palettes. Convert centers back with
  `COLOR_Lab2RGB` on a CV_8UC3 Mat, or convert to true Lab (`L·100/255`, `a−128`, `b−128`) before computing ΔE.
- For true-Lab clustering, convert the image to CV_32F (0..1) first. `cvtColor` then yields unscaled L 0..100, a/b ±127.
- 8-bit rounding costs less than 0.6 ΔE (verified in example 01).
