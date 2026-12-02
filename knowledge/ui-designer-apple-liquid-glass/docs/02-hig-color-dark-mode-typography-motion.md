# Apple HIG — Color, Dark Mode, Typography, Motion, Accessibility (visual)

**Sources** (read Dec 2026 via developer.apple.com HIG JSON)
- Color: https://developer.apple.com/design/human-interface-guidelines/color
- Dark Mode: https://developer.apple.com/design/human-interface-guidelines/dark-mode
- Typography: https://developer.apple.com/design/human-interface-guidelines/typography
- Motion: https://developer.apple.com/design/human-interface-guidelines/motion
- Accessibility: https://developer.apple.com/design/human-interface-guidelines/accessibility
- MDN `prefers-reduced-transparency`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency
- MDN `prefers-reduced-motion`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- MDN `prefers-color-scheme`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme

## Color (HIG)
- "Avoid using the same color to mean different things."
- "Make sure all your app's colors work well in light, dark, and increased contrast contexts."
- "Consider how artwork and translucency affect nearby colors." The photo shows through the glass.
- "Avoid relying solely on color to differentiate between objects, indicate interactivity, or communicate essential
  information." Swatches also show HEX text and share.

## Dark Mode (HIG)
- People "generally expect all apps and games to respect their preference." "Avoid offering an app-specific
  appearance setting." Follow `prefers-color-scheme`.
- "Ensure that your app looks good in both appearance modes." "Aim for sufficient color contrast in all appearances."
- "The color palette in Dark Mode includes dimmer background colors and brighter foreground colors." Dark Mode uses
  **base** and **elevated** backgrounds to show depth.
- "Soften the color of white backgrounds."

## Typography (HIG)
- "Use font sizes that most people can read easily." "In general, avoid light font weights."
- "Minimize the number of typefaces you use". Use built-in text styles and support text-size changes (Dynamic Type).
  On the web, that means rem-based sizes that follow the user's font size.
- Use the web stack `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` (SF on Apple devices).

## Motion (HIG)
- "Add motion purposefully, supporting the experience without overshadowing it."
- "**Make motion optional.**" "Aim for brevity and precision in feedback animations." "In apps, generally avoid adding
  motion to UI interactions that occur frequently." "Let people cancel motion."
- CSS: `@media (prefers-reduced-motion: reduce)` collapses durations to 0 (verified, a11y example 02); the app uses **0.01ms**, not 0, so `transitionend`/`animationend` still fire (`tokens.css`).

## Accessibility (visual parts, HIG)
- "Strive to meet color contrast minimum standards". If not by default, provide a higher-contrast scheme when
  Increase Contrast is on. CSS: `prefers-contrast: more`.
- "Convey information with more than color alone."
- Minimum hit target: "a button needs a hit region of at least 44x44 pt".
- Reduce Transparency: MDN `prefers-reduced-transparency: reduce` "Indicates that a user has enabled the setting on their
  device to minimize the amount of transparent or translucent layer effects" (macOS: System Settings › Accessibility ›
  Display › Reduce transparency; Windows: Personalization › Colors › Transparency effects). It is **experimental**: check
  browser support and keep the `@supports` fallback.
