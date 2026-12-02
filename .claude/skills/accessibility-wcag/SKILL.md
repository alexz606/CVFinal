---
name: accessibility-wcag
description: "WCAG 2.2 AA for this app: keyboard and focus, screen-reader semantics and live regions, contrast on arbitrary swatch colors and on glass, reduced motion and transparency, non-color cues and color names. Use when designing, building or testing any UI."
---

# Accessibility (WCAG 2.2 AA)

Owner: `accessibility-expert` · Used by: `ui-designer-apple-liquid-glass`, `ux-designer-apple-hig`, `frontend-engineer`, `qa-test-engineer`

## Must-haves
- **Keyboard:** every action reachable; visible `:focus-visible` ring; logical order; dialogs
  (`<dialog>`) trap focus and return it on close; Esc closes sheets.
- **Semantics:** real `<button>`s; swatches are buttons labeled e.g.
  "Deep navy, #1d3557, 32 percent. Copy hex." ; palette is a list (`<ul>`).
- **Live regions:** processing progress and results announced (`aria-live="polite"`); errors
  `role="alert"`.
- **Contrast:** text ≥ 4.5:1 (large ≥ 3:1), UI components and focus ≥ 3:1 — including text on
  arbitrary swatch colors (pick black/white by contrast, see `color-science`) and on glass over
  any photo (add a scrim or solid fallback when needed).
- **Not color alone:** show HEX text and (optional) color names, share as a number too.
- **Motion/transparency:** honor `prefers-reduced-motion` and `prefers-reduced-transparency`.
- **Zoom/reflow:** usable at 200 % zoom and 320 px width; respects user font size.
- **Targets:** ≥ 24×24 CSS px minimum (WCAG 2.2), 44×44 preferred (HIG).
- **Images:** user photos get alt text like "Uploaded photo, March 3" (no AI captioning needed).

## Testing
Automated: axe-core in Playwright for every screen and state. Manual: keyboard-only pass,
VoiceOver (Safari) and NVDA/ChromeVox pass, high-contrast and reduced-transparency modes.
