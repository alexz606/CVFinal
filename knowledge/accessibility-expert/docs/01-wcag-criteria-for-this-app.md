# WCAG 2.2 success criteria that matter for the palette app

**Sources** (Understanding WCAG 2.2, read from `w3c/wcag/understanding/**`, Dec 2026)
- 1.4.1 Use of Color: https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html
- 1.4.3 Contrast (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- 1.4.10 Reflow: https://www.w3.org/WAI/WCAG22/Understanding/reflow.html
- 1.4.11 Non-text Contrast: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
- 2.1.1 Keyboard: https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html
- 2.4.7 Focus Visible: https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html
- 2.5.8 Target Size (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- 4.1.3 Status Messages: https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
- MDN ARIA live regions: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions

| SC | Intent (quoted) | In this app |
|---|---|---|
| 1.4.1 Use of Color (A) | "ensure that all sighted users can access information that is conveyed by color differences" | a palette *is* color, so each swatch also carries HEX text, share % and (optionally) a color name in its accessible name |
| 1.4.3 Contrast (AA) | text ≥ 4.5:1 (large ≥ 3:1) | swatch labels black or white by contrast; text on glass checked over the photo's extremes (Sable ex. 01) |
| 1.4.10 Reflow (AA) | "reflow when narrowed to a width equivalent to 320 CSS pixels" | the swatch grid wraps; no horizontal scroll at 320 px / 400% zoom |
| 1.4.11 Non-text Contrast (AA) | "user interface components … and meaningful graphics are distinguishable by people with moderately low vision" | 3:1 for focus ring, button outlines, and a 1px border on swatches that match the tray color |
| 2.1.1 Keyboard (A) | "content can be operated through a keyboard or keyboard interface" | add/take photo, copy swatch, delete, sheets: all with keyboard; no hover-only actions |
| 2.4.7 Focus Visible (AA) | "help a person know which element has the keyboard focus" | `:focus-visible` ring 3px, never removed |
| 2.5.8 Target Size (AA, new in 2.2) | "targets to be at least 24 by 24 CSS pixels in size" (or spaced) | swatches 72px, buttons ≥ 44px (HIG), so they exceed it |
| 4.1.3 Status Messages (AA) | "make users aware of important changes in content that are not given focus … without unnecessarily interrupting" | "Finding colors…", "Saved", "Copied" via `role="status"` (polite); errors via `role="alert"` |

## Live regions (MDN)
- "Normally, only `aria-live="polite"` is used." `role="status"` has an implicit polite live value. MDN: "To maximize
  compatibility, add a redundant `aria-live="polite"` when using this role."
- `role="alert"` is assertive. MDN warns that "adding both `aria-live` and `role="alert"` causes double speaking", so
  use `role="alert"` alone for errors.
- "Establish the live region before updating its content. Start with an empty live region". Then change `textContent`
  to announce.
- Keep live regions small and messages short.

## Motion and transparency
`prefers-reduced-motion: reduce` → no non-essential animation. `prefers-reduced-transparency: reduce` → solid surfaces.
Both verified with Playwright emulation (examples/02 and Sable's example 01).
