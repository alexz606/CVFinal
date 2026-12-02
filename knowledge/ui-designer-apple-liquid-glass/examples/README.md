# Sable's worked examples

| # | Example | Kind | Result |
|---|---|---|---|
| 01 | `01-glass-tokens-and-fallbacks/index.html`: tokens (light/dark), Liquid Glass recipe with `@supports` and reduced-transparency fallbacks; computes worst-case text contrast of the glass composited over the photo's darkest and lightest colors | runnable | ✅ PASS light (worst 9.50:1) and dark (worst 8.25:1) |
| 02 | `02-palette-card-spec.md`: complete component spec (anatomy, tokens, every state, HIG rule check) | design spec | n/a (document) |

Run 01 in both schemes:
```bash
node knowledge/_tools/run-in-chromium.mjs knowledge/ui-designer-apple-liquid-glass/examples/01-glass-tokens-and-fallbacks
node knowledge/_tools/run-in-chromium.mjs knowledge/ui-designer-apple-liquid-glass/examples/01-glass-tokens-and-fallbacks index.html --dark
```
Design finding from verification: dark glass at alpha .70 gave only 5.76:1 over white photo areas (passes AA, below
the 7:1 margin target), so the token was raised to .80 (8.25:1).
