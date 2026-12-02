# Review: `public/js/vision/palette.js` (C2) — Arlo (wasm-expert), Delegation 1R-a

Scope: Wasm memory and runtime behaviour of Remy's pipeline as called by `public/worker.js` (C1). Read-only on
palette.js; Remy applies the fixes. Line numbers refer to the file as reviewed (191 lines, 2026-12-02).

**Verdict: no Critical or High findings.** Every Mat is freed on every path tested, including mid-pipeline throws.
No typed view is cached across an allocation. The contract matches C1/C2. One Medium: k-means cost is not bounded inside
palette.js, and under the worker's current clamps a large K times out (E2). One Medium: peak heap is about twice what it needs to be.

## Evidence (Chromium, real opencv.js 4.13.0, real worker.js + palette.js)

`node tests/fixtures/worker-harness/run.mjs review-palette.html`. The leak probe is `tests/fixtures/worker-harness/leak-worker.js`. It reads
the Wasm heap top (sbrk). Its sanity test, a deliberate 1 MiB leak per job, shows +17.94 MiB over 19 jobs, so a flat line means no leak.

| Check | Result |
|---|---|
| E_NO_PIXELS path (fully transparent 400×300), 20 failing jobs | heap top 21.43 MiB at fail #1, #2 and #20: **0 B growth** |
| Throw inside `cv.kmeans` (samples/labels/centers already allocated), 20 jobs | 15.10 MiB flat: **0 B** |
| Throw at `cvtColor(Lab2RGB)` (after k-means; labRow/rgbRow allocated), 20 jobs | 16.51 MiB flat: **0 B** |
| Sanity test on the same error path, leaking 1 MiB per job | +17.94 MiB (the probe detects leaks) |
| Success path, 20 jobs (fruits.jpg, K=6; task 1d harness) | 21.43 MiB flat, Wasm heap 128 MiB |
| Determinism (seed 0x5eed): same worker twice and a fresh worker | identical palettes: `#a57932 .2932, #897e52 .2188, #1f1619 .1532, #3f491e .1314, #7e4215 .1207, #39172c .0826` |
| Build facts | `cv.setRNGSeed` is a function; `cv.TermCriteria` / `cv.Size` instances have no `delete` (value objects) |

Timing and heap for a 4096² input (the worker's decode cap) with `resultMaxSide` 2048, in a CI Chromium. A phone is slower, UNVERIFIED by how much:

| maxSide | K | worker total | k-means | heap top / Wasm heap |
|---|---|---|---|---|
| 1024 | 6 | 4,200 ms | 3,597 ms | 246.6 / 256 MiB |
| 1024 | 10 | 6,864 ms | 6,141 ms | 246.6 / 256 MiB |
| 1024 | 32 | **E2: killed by the 20 s watchdog** | — | — |
| 512 | 10 | 2,215 ms | 1,625 ms | 211.4 / 256 MiB |
| 512 | 32 | 9,894 ms | 8,916 ms | 211.4 / 256 MiB |
| 256 | 32 | 2,617 ms | 1,757 ms | 202.3 / 256 MiB |
| 256 (default), resultMaxSide 512 | 6 | 316 ms | — | 26.1 / 128 MiB |

## Mat accounting (static, line by line)

| Line | Allocation | Freed by | Notes |
|---|---|---|---|
| 58 | `cv.matFromImageData` (src) | `finally` via `track` | see P3 for the one gap |
| 62, 68 | `new cv.Mat()` result / small (only when resized) | `finally` | `result`/`small` may alias `src`, tracked once, so no double delete |
| 73, 77, 79 | smallRgb, smallRgbF, smallLab | `finally` | |
| 100–102 | samples, labels, centers | `finally` | allocated after E_NO_PIXELS check, so that path frees 6 Mats (measured flat) |
| 126–127 | labRow, rgbRow | `finally` | |
| 148, 150, 152 | resRgb, resRgbF, resLab | `finally` | |
| 63, 69, 76, 115 | `cv.Size`, `cv.TermCriteria` | not needed | measured: plain value objects in this build (`delete` is `undefined`) |

14 allocation sites and 14 `track()` calls, all freed by the single `finally` loop (line 186). Pre-checks that throw (lines 44–50)
run before any allocation.

## Typed views (heap growth detaches them)

All views are taken after the last allocation in their block and used before the next one: line 87 (`small.data`,
`smallRgb.data`), 105 (`samples.data32F`, `smallLab.data32F`, `small.data`), 123 (`labels.data32S`), 128–131
(`centers.data32F`, `labRow.data32F`, then `rgbRow.data32F` after the `cvtColor`), 157 (`resLab.data32F`,
`result.data`). Measured: the worst-case run grows the heap 128 → 256 MiB mid-job and still returns a valid palette
(hex well-formed, shares sum to 1, quantized 2048×2048). No finding.

## Contract

- Call shape `self.extractPalette(cv, imageData, options)` and the return `{palette, quantized:{width,height,data}, timings, stats}`
  match C1/C2 and D-004 R2. `quantized.data` is a JS-heap `Uint8ClampedArray` that owns its whole buffer, so the worker
  transfers it without a copy.
- The worker merges `timings`: palette's `prepare/kmeans/quantize` keep their names. Palette's `total` is overwritten by
  the worker's `total` (decode + extract). Palette's own total is the worker's `extract`. This is the worker's naming, not a palette.js issue.
- `setRNGSeed` exists in this build (`typeof` gives `'function'`). Same photo gives the same palette, in the same worker and in a fresh worker
  (D-004 R1 holds).

## Findings

| # | Severity | Line | Finding | Concrete fix |
|---|---|---|---|---|
| P1 | Medium | 100, 117 | k-means cost is unbounded inside palette.js: samples = up to `maxSide²` (1,048,576 at maxSide 1024) × 3 attempts × ≤ 20 iterations × K. Measured times are in Results: at maxSide 1024, K = 32 runs past the 20 s watchdog (E2) and the worker is killed. The app default (256, K ≤ 10) is fine. | Cap the sample count inside palette.js, independent of `maxSide`: if `count > 65536`, take every `ceil(count/65536)`-th opaque pixel when filling `samples` (deterministic stride, so the seed stays meaningful), and compute shares from the labels of the sampled pixels. Also clamp `k` to 1..16 (the app uses 3–10, D-005). Worker side (Arlo): lower the `maxSide` clamp from 1024 to 512. |
| P2 | Medium | 58–186 | All Mats live until `finally`, so peak heap = sum of every intermediate. The worst case under the worker clamps (4096² decode, resultMaxSide 2048) puts the heap top at about 247 MiB. That grows the worker's Wasm memory 128 → 256 MiB for good (Wasm memory never shrinks). The biggest items are `src` 64 MiB, `resRgbF` + `resLab` 2 × 48 MiB, and `resRgb` 12 MiB, all at once. | Free large intermediates as soon as they are consumed, with a `release(m)` helper that deletes and removes the Mat from `mats` (keeps the single `finally` as the safety net): `src` once `result` exists (when `result !== src`); `smallRgbF` after line 80; `resRgb` after line 151; `resRgbF` after line 153. That cuts the peak by about 120 MiB in the worst case. Optional: convert `result` to Lab in row bands of about 256 rows. |
| P3 | Low | 47, 58 | `cv.matFromImageData` allocates a Mat and then `mat.data.set(imageData.data)` (helper in opencv.js). If `data.length` does not match `width*height*4` (a plain object, not a real ImageData), `set` throws after the Mat exists, and `track` never sees it, so it leaks. Not reachable from the worker, which always passes a real `ImageData`. | In the line-47 check add `imageData.data.length === imageData.width * imageData.height * 4`. |
| P4 | Low | 186 | If one `delete()` throws (after an Emscripten abort, or a future double delete), the loop stops: the remaining Mats leak and the exception replaces the original error, so the worker would misclassify E3 as E_PIPELINE. | `for (const m of mats) { try { m.delete(); } catch { /* keep the original error */ } }` |
| P5 | Low | 39–40 | `maxSide` / `resultMaxSide` are not validated: `NaN` → `fitSize` gives NaN size → OpenCV throws a bare number (no message). The worker clamps both, so this is unreachable today. | Validate them like `k` (finite, ≥ 1), and throw a `RangeError` with a message. |
| P6 | Info | 94–97 | `err.code = 'E_NO_PIXELS'` does not survive the worker boundary: C1 error codes are only `E3` / `E_PIPELINE`, so the app cannot show specific copy for a fully transparent image. | Orchestrator decision: add `E_NO_PIXELS` to C1 (the worker would forward `err.code` when it is in an allow-list), or accept the generic E_PIPELINE. |
| P7 | Info | 41, 116 | Comment says `seed: null` → random. Measured: `seed:null` twice in a fresh worker gives identical palettes, because OpenCV's RNG starts from a fixed state. "Random" is not guaranteed. | Reword the comment ("no reseed: continues the worker's RNG state"). |

Not issues: in-place `GaussianBlur` (line 76) is supported. The quantize loop (lines 164–174) runs in JS memory and stays
under about 0.3 s at 2048² with K ≤ 10. The `distinct` Set is capped at k + 1 entries.

## For Arlo (my side, from this review): applied
- `public/worker.js` clamps are now `maxSide` ≤ 512 and `k` ≤ 16 (were 1024 and 32), so the worst measured worker case is
  about 10 s on CI, below the 20 s watchdog. Remy's sample cap (P1) is still the real fix for slower devices.
