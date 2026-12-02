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
