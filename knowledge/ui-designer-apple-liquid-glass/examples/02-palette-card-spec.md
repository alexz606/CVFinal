# Worked example 02 — component spec: Palette result card

What a good Sable spec looks like: every state, every token, every measurement, nothing left for the engineer to guess.
It is grounded in `../docs/` (HIG Materials, Color, Accessibility).

## Anatomy
```
┌───────────────────────────── glass tray (functional layer, regular glass) ─────────────────────┐
│  Palette · 6 colors                                     [ Copy all ]  [ ⋯ ]                     │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                                          │
│  │      │ │      │ │      │ │      │ │      │ │      │   ← swatches = content (solid color, no glass)
│  │#e639…│ │#1d35…│ │ ...  │                                                                    │
│  └──────┘ └──────┘ └──────┘                                                                    │
│  ▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇ share bar (segments sized by share)                       │
└────────────────────────────────────────────────────────────────────────────────────────────────┘
```

## Tokens
| Part | Token / value |
|---|---|
| tray surface | `--glass-tint`/`--glass-alpha` (.72 light, .84 dark; D-008), `blur(24px) saturate(1.6)`, `--radius-lg` 24px, `--shadow` |
| swatch | **min 88 px** (was 72; `--swatch-min`; ≥ 44 pt hit target), `--radius-md` 16px, 1px inner border `rgb(0 0 0 / .12)` (light swatches on light glass stay visible) |
| swatch label | 13px/600 monospace-digits, color = black or white by WCAG contrast (color-science `bestLabelColor`) |
| title | 17px/600 `--ink` |
| share bar | 8px tall, `--radius-sm` 4px, 2px gaps between segments |
| motion | swatches fade/scale in, 260ms `--ease`, staggered 30ms; 0.01ms under reduced motion (not 0: `transitionend` must still fire) |

## States
| State | Visual |
|---|---|
| default | as above |
| hover (pointer) | swatch lifts 2px, shadow +1 step |
| pressed | scale .96 |
| focus-visible | 3px ring, offset 2px: `#004aa8` light / `#7db6ff` dark (≥ 3.5:1 on worst-case glass, 8.3:1 on white; first draft `#0a84ff` was too light on glass) |
| copied | label briefly shows "Copied" plus a check icon, 1.2s, also announced via `role=status` |
| loading | 6 placeholder swatches with a shimmer (static gray under reduced motion), title "Finding colors…" |
| error | tray shows Wren's error copy and a "Try again" button; no empty swatches |
| reduced transparency | tray solid (`--glass-alpha: 1`, no blur) |

## Rules checked against the HIG
- Glass only on the tray (functional layer). Swatches are content, so they are solid: "Don't use Liquid Glass in the content layer."
- Tray tint stays neutral: "Apply color sparingly to the Liquid Glass material". Don't tint it with the palette's
  dominant color if any label drops below 4.5:1.
- Information is not conveyed by color alone: HEX text, share %, accessible name per swatch.
- Verified numbers: worst-case text contrast on the tray is 9.50:1 (light) and 8.25:1 (dark). See example 01.
