# Sable's worked examples

| # | Example | Kind | Result |
|---|---|---|---|
| 01 | `01-glass-tokens-and-fallbacks/index.html`: tokens (light/dark), Liquid Glass recipe with `@supports` and reduced-transparency fallbacks; computes worst-case text contrast of the glass composited over the photo's darkest and lightest colors | runnable | ✅ PASS light (worst 6.23:1, `--ink-2` over black) and dark (worst 6.80:1, `--ink-2` over white); `--ink` alone: 9.50:1 / 9.50:1 |
| 02 | `02-palette-card-spec.md`: complete component spec (anatomy, tokens, every state, HIG rule check) | design spec | n/a (document) |

Run 01 in both schemes:
```bash
node knowledge/_tools/run-in-chromium.mjs knowledge/ui-designer-apple-liquid-glass/examples/01-glass-tokens-and-fallbacks
node knowledge/_tools/run-in-chromium.mjs knowledge/ui-designer-apple-liquid-glass/examples/01-glass-tokens-and-fallbacks index.html --dark
```
Design finding from verification: dark glass at alpha .70 gave only 5.76:1 over white photo areas (passes AA, below
the 7:1 margin target), so the token was raised to .80 (8.25:1).

## Corrections after the build (tokens, `public/styles/tokens.css`, `docs/design/visual-spec.md`, D-008)
- Dark glass alpha is **.84** (not .80): at .80 `--ink` was 8.25:1 but secondary text (`--ink-2`) on a `--fill` track or a
  palette tint was only 4.21:1 / 3.78:1. Dark `--ink-2` is **#d1d1d6** (worst 5.12:1); light `--ink-2` is **#34343a** (worst 5.32:1).
- Focus ring: **#004aa8** light (dark mode `#7db6ff`), 3px, offset 2px.
- Swatch minimum size **88 px** (the spec's 72 px was too small; the 44 pt target stays the floor).
- Reduced motion collapses durations to **0.01ms**, not 0, so `transitionend`/`animationend` still fire.
- **Example 01's composite maths is a first gate, not proof.** It composites the tint over a few photo colours but misses
  blur bleed and fills/tints on the glass; Sable's rendered-pixel method (303 checks, 0 failures on the final tokens) is
  stricter and is what found the `--ink-2` problem. Example 01 now also checks `--ink-2`.
