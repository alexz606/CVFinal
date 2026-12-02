# tests/a11y (Noor)
Accessibility audit scripts for the built app. They start `scripts/serve-local.mjs` (real netlify.toml headers) through `tests/e2e/helpers.mjs`
and drive Chromium with Playwright. axe-core is injected from `$AXE_JS` (default path in helpers.mjs).
- `node tests/a11y/axe-matrix.mjs out.json [light,dark,reduced,forced,w320,zoom200]`: axe (wcag2a/aa, 21a/aa, 22aa) on H0, D1, entry dialog, Settings, working, E1, How it works, Resources, reset R1/R3.
- `node tests/a11y/behavior.mjs out.json`: keyboard-only flow and 70+ behaviour checks (focus targets, live-region writes, Undo, dialogs, text spacing, sticky focus, target size, forced colors, reduced motion/transparency, reset page).
- `node tests/a11y/dialogs.mjs`: axe on the S1 and camera dialogs.
Output is PASS / FAIL / INFO lines; announcements are the live-region writes plus focus changes (no screen reader involved).
