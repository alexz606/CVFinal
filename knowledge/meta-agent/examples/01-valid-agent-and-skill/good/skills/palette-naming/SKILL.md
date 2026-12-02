---
name: palette-naming
description: "How to give palette colors human-readable names: nearest CSS named color by ΔE76 in Lab, ties broken by lightness. Use when writing labels or alt text for swatches."
---

# Palette naming
1. Convert HEX -> Lab (see knowledge/color-science-expert/examples/color.mjs).
2. Compare against the CSS named colors; pick the smallest ΔE76.
3. If ΔE > 10, prefix with "near" (e.g. "near teal").
