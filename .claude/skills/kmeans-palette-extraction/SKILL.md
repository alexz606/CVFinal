---
name: kmeans-palette-extraction
description: "How to turn an image into a dominant-color palette with cv.kmeans: sampling, N x 3 CV_32F samples, K, TermCriteria, attempts, KMEANS_PP_CENTERS, shares and sorting. Use when implementing, tuning or testing palette extraction."
---

# K-means palette extraction

Owner: `opencv-js-expert` · Used by: `color-science-expert`
Reference implementation: `public/js/vision/palette.js` (run in Chromium against the real opencv.js 4.13.0); outline in
`docs/01-opencv-js-functions.md` §5. Decisions: D-004, Iris's review `docs/design/palette-review-iris.md`.

## Algorithm
1. **Downscale** to ~256 px on the long side (`createImageBitmap` resize or `cv.resize` with
   `cv.INTER_AREA`). Palette quality barely changes; memory/time drop 100×.
2. `cv.matFromImageData` → RGBA → `cv.cvtColor(..., cv.COLOR_RGBA2RGB)`.
3. Light `cv.GaussianBlur(rgb, rgb, new cv.Size(5,5), 0)` to reduce noise/JPEG artifacts.
4. Convert to **true CIELAB floats**: `rgb.convertTo(rgbF, cv.CV_32F, 1/255)` then `cv.cvtColor(rgbF, lab, cv.COLOR_RGB2Lab)`
   gives L 0-100, a/b about ±127 (D-004 R3). Do **not** cluster 8-bit Lab (`CV_8UC3`: L·255/100, a+128, b+128): it
   stretches L by 2.55 and rounds the centers.
5. Build samples: `new cv.Mat(count, 3, cv.CV_32F)`, fill `samples.data32F`, **skip pixels with
   alpha ≤ 127** (transparent PNG areas).
6. Run:
   ```js
   const criteria = new cv.TermCriteria(cv.TERM_CRITERIA_EPS + cv.TERM_CRITERIA_MAX_ITER, 20, 1.0);
   const compactness = cv.kmeans(samples, K, labels, criteria, 3, cv.KMEANS_PP_CENTERS, centers);
   ```
   `labels`: `CV_32S` cluster index per sample · `centers`: K×3 `CV_32F` · returns compactness.
7. Count each label → `share = count / total`; convert centers Lab → RGB with `cv.COLOR_Lab2RGB`; sort by share descending; output
   `{ hex, rgb:[r,g,b], lab, share }`. Convert the centers through a **`1×K CV_32FC3`** Mat (floats, no rounding of Lab);
   skip empty clusters.

## Parameters
- Default **K = 6** (user setting 3–10). OpenCV's own color-quantization tutorial uses K=8,
  criteria (EPS+MAX_ITER, 10, 1.0), attempts 10, `KMEANS_RANDOM_CENTERS`.
- **Fixed seed `0x5eed`**: `palette.js` calls `cv.setRNGSeed(0x5eed)` before `kmeans` (D-004 R1), so the same photo gives the
  same palette (repeatable tests and UX). `seed: null` only skips the reseed; it is not guaranteed random.
- **K is capped at the number of distinct colours** in the clustering image (D-004): more centers than distinct points gives
  duplicate centers. The UI shows the finished palette length, never K.
- Post-processing is in `color.js` `finalizePalette` (owner `color-science`): `mergeDeltaE` 8 (ΔE76), `minShare` 0.01 drops the
  0.2-0.8 % edge clusters made by the blur (merging cannot remove them: ΔE 20+ from any real colour). Iris measured: 3 / 2 / 4 / 1 / 1
  swatches on the five fixtures, all swatches kept on both photos at K=6 and K=10.

## Cost caps (D-009 C1c; Remy P1, `docs/design/review-arlo-palette.md`)
- k-means cost is samples × attempts × iterations × K. **Cap the samples at 65,536** (fixed stride over opaque pixels, so the
  seed stays meaningful); `maxSide` ≤ 512 (default 256), `k` ≤ 16 (UI offers 3-10). Without the cap, `maxSide` 1024 with K=32
  ran past the 20 s watchdog.
- Rule: never let one allocation or one job size depend on user input unclamped; a single allocation that grows the Wasm heap past
  1 GiB crashes the tab with no catchable error (see `mat-memory-discipline`).

## Always
Free every Mat in `finally` (see `mat-memory-discipline`).
