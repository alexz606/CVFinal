# Palette review (Iris): palette.js (C2) through finalizePalette (C3)

Method: `node knowledge/_tools/run-in-chromium.mjs . tests/fixtures/palette-review/index.html` runs `extractPalette`
(real opencv.js 4.13.0, K=6 and K=10) on both samples and all 5 fixtures and prints raw palettes. Then
`node tests/fixtures/palette-review/review.mjs 8 < output` runs each through `finalizePalette` (mergeDeltaE 8).

## Verdicts
| Question | Answer |
|---|---|
| True-CIELAB clustering correct, compatible with color.js? | Yes. `lab` fields are true CIE (L 0-100) and `finalizePalette` takes them as-is. Fixture colours come back within ΔE < 0.5 (Remy's T1), grey has chroma 0 (solid-gray L53.58, a=b=0). Clustering in true Lab beats 8-bit Lab (no 2.55x stretch on L). No change needed. |
| Twin swatches left after merge at 8? | None. Photos: closest raw pair is ΔE 15.1 (fruits K=10), 15.8 (baboon K=10), 16.8 / 21.9 at K=6. Fixtures: near-duplicates 4 raw -> 1 (#c1392b, 100 %), solid-gray 1. |
| Distinct tones lost? | None. All photo swatches survive at K=6 and K=10 (6/6, 10/10). four-quadrants keeps all 4 (closest pair ΔE 20). |
| mergeDeltaE 8 holds? | Yes, with a caveat: on real photos k-means keeps centers >= 15 apart, so merging never fires there. 8 is a safety net (it only triggers on tiny/degenerate inputs and smooth gradients), and nothing measured sits between 8 and 15, so 8 neither merges real tones nor leaves twins. Keep 8. |
| Edge clusters (< 1 %) | **Real problem, fixed in color.js.** Blurred band edges produce 0.2-0.8 % clusters of mixed colours (#008f70, #708f00, #003ac5, #a26222, #564840...). They are ΔE 20+ from the real colours so merging cannot remove them: before the fix three-bands gave 6 swatches (3 junk), navy/orange gave 5, four-quadrants 6. Fix: `finalizePalette` now drops entries under `minShare` (default 0.01) and gives the share to the nearest kept colour (sum stays 1, largest entry never dropped, `minShare: 0` disables). After: 3 / 2 / 4 swatches, exactly the known colours, shares 33.6/33.2/33.2, 69.9/30.1, 25 each. Photos unaffected (smallest swatch 4.1 %). |

## Results after finishing (mergeDeltaE 8, minShare 0.01)
| Image | K=6 | K=10 |
|---|---|---|
| fruits | 6 | 10 |
| baboon | 6 | 10 |
| three-bands-rgb | 3 | 3 |
| navy-orange-70-30 | 2 | 2 |
| four-quadrants | 4 | 4 |
| near-duplicates | 1 | 1 |
| solid-gray | 1 | 1 |

## Notes for Remy (optional, palette.js not edited)
1. Edge clusters come from the 5x5 Gaussian blur (and downscale) mixing colours across hard edges. Not a bug and color.js now handles it. If you want fewer wasted clusters, skip the blur on images with few distinct colours, or accept it as is. No change required.
2. K is not reduced when the edge clusters exist (K=6 on a 3-colour image returns 3 real + 3 junk). `stats` could expose a raw count; UI should show the finished palette length, not K.
3. Name quirks seen on real swatches are harmless: #1f1619 (L8) is "dark grey", #565c4c "pale green".

## Not verified
- Only two photos plus synthetic fixtures. Photos with large smooth gradients (sky) could trigger merging at 8; none tested.
- Hue boundaries in `colorName` are heuristic.
