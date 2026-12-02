---
name: liquid-glass-visual-design
description: "Apple-style Liquid Glass visual language for the web app: translucent layered materials with backdrop-filter and solid fallbacks, depth, typography, palette swatch cards, motion, light and dark themes, and design tokens. Use when designing or implementing visuals."
---

# Liquid Glass visual design

Owner: `ui-designer-apple-liquid-glass` (Sable) · Used by: `frontend-engineer`

Inspired by Apple's Liquid Glass material (iOS/macOS 26 design language) — evoke it, don't copy
Apple assets, icons or the SF fonts' licensing-restricted files.

## Principles
- **Content first:** the photo and its colors are the hero; glass is for controls and chrome
  (toolbar, sheets, palette tray) floating above content.
- **Material:** translucent surfaces that pick up the colors behind them:
  `background: color-mix(in oklab, var(--surface) 55%, transparent); backdrop-filter: blur(24px) saturate(160%);`
  thin light inner border, soft shadow, large continuous corner radii (16–28 px).
- **Fallbacks:** `@supports not (backdrop-filter: blur(1px))` and
  `@media (prefers-reduced-transparency: reduce)` → solid surface with sufficient contrast.
- **Palette-aware tint:** after extraction, subtly tint glass with the dominant color (keep text
  contrast ≥ 4.5:1 — check with `accessibility-expert`).
- **Type:** `font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; clear size
  scale (e.g. 13/15/17/22/28/34).
- **Motion:** springy but short (200–350 ms); disable non-essential motion under
  `prefers-reduced-motion`.

## Deliverables to frontend
- `tokens.css` (colors for light/dark, radii, blur, shadows, spacing, type scale, durations).
- Specs for: app bar, capture sheet, processing state, palette card (swatches with share bar,
  HEX/RGB labels, copy button), library grid card, settings sheet, toasts.
- States for every component: default, hover, pressed, focus-visible, disabled, loading, error.
