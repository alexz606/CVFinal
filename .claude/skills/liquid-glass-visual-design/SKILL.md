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

## Rules from the build
- **No inline styles (D-003):** dynamic values (swatch color, progress, share width) are CSS custom properties set from JS with
  `setProperty` and consumed in `tokens.css`/`app.css` (`background: var(--swatch)`); never `style="..."`.
- **Verify contrast on rendered pixels, not composite maths** (blur bleed and fills): dark glass alpha .84, `--ink-2` #d1d1d6
  (`docs/design/visual-spec.md`, `knowledge/ui-designer-apple-liquid-glass/examples/README.md`).
- **Dialogs with sticky headers/footers need `scroll-padding`** (block-start/end = sticky height) so a focused control is not hidden
  behind them (WCAG 2.4.11 focus not obscured); test dialog scroll at 320 px and 200 % zoom (D-007, `docs/design/a11y-review-sable.md`).
- Reduced motion uses `0.01ms`, not 0, so `transitionend` still fires.
- **Live regions in dialogs** belong inside the `<dialog>` (page is inert); one announcement per message (focus or alert).
