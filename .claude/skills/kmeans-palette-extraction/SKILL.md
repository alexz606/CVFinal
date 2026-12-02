---
name: kmeans-palette-extraction
description: "How to turn an image into a dominant-color palette with cv.kmeans: sampling, N x 3 CV_32F samples, K, TermCriteria, attempts, KMEANS_PP_CENTERS, shares and sorting. Use when implementing, tuning or testing palette extraction."
---

# K-means palette extraction

Owner: `opencv-js-expert` · Used by: `color-science-expert`
Reference implementation: `docs/01-opencv-js-functions.md` §5 (not yet run in a browser — verify first).

## Algorithm
1. **Downscale** to ~256 px on the long side (`createImageBitmap` resize or `cv.resize` with
   `cv.INTER_AREA`). Palette quality barely changes; memory/time drop 100×.
2. `cv.matFromImageData` → RGBA → `cv.cvtColor(..., cv.COLOR_RGBA2RGB)`.
3. Light `cv.GaussianBlur(rgb, rgb, new cv.Size(5,5), 0)` to reduce noise/JPEG artifacts.
4. Convert to **Lab** (`cv.COLOR_RGB2Lab`) for perceptual clustering (8-bit Lab is scaled:
   L·255/100, a+128, b+128).
5. Build samples: `new cv.Mat(count, 3, cv.CV_32F)`, fill `samples.data32F`, **skip pixels with
   alpha ≤ 127** (transparent PNG areas).
6. Run:
   ```js
   const criteria = new cv.TermCriteria(cv.TERM_CRITERIA_EPS + cv.TERM_CRITERIA_MAX_ITER, 20, 1.0);
   const compactness = cv.kmeans(samples, K, labels, criteria, 3, cv.KMEANS_PP_CENTERS, centers);
   ```
   `labels`: `CV_32S` cluster index per sample · `centers`: K×3 `CV_32F` · returns compactness.
7. Count each label → `share = count / total`; convert centers Lab → RGB through a `1×K CV_8UC3`
   Mat and `cv.COLOR_Lab2RGB`; sort by share descending; output
   `{ hex, rgb:[r,g,b], share }`.

## Parameters
- Default **K = 6** (user setting 3–10). OpenCV's own color-quantization tutorial uses K=8,
  criteria (EPS+MAX_ITER, 10, 1.0), attempts 10, `KMEANS_RANDOM_CENTERS`.
- k-means is randomized: identical input can give slightly different palettes. For tests, use
  synthetic images with well-separated colors and compare with a tolerance (ΔE), or call
  `cv.setRNGSeed(n)` (exported in 4.13.0 core) before `kmeans` for repeatability.
- Hand post-processing (merging near-duplicates, ordering for display) to `color-science`.

## Always
Free every Mat in `finally` (see `mat-memory-discipline`).
