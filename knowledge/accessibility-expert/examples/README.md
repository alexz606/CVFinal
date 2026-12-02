# Accessibility worked examples — verified in Chromium

| # | Example | Shows | Result |
|---|---|---|---|
| 01 | `01-accessible-swatches-axe/` | good swatch pattern (list of `<button>`s, descriptive `aria-label`, contrast-chosen label color, `role=status` announcement) = **0 axe violations**; bad pattern flagged `color-contrast` + `aria-command-name`; clickable div without a role NOT flagged (automation blind spot) | ✅ PASS (axe-core 4.10.3) |
| 02 | `02-dialog-focus-and-reduced-motion/` | sheet as `<dialog>.showModal()`: focus moves in, background inert, Esc/close returns focus to opener; motion token collapses to 0ms under `prefers-reduced-motion` | ✅ PASS (normal and `--reduced-motion`) |

```bash
npm i --no-save axe-core   # test-only dependency; the runner serves it to the page at /__axe.min.js
AXE_JS=node_modules/axe-core/axe.min.js node knowledge/_tools/run-in-chromium.mjs knowledge/accessibility-expert/examples/01-accessible-swatches-axe
node knowledge/_tools/run-in-chromium.mjs knowledge/accessibility-expert/examples/02-dialog-focus-and-reduced-motion
node knowledge/_tools/run-in-chromium.mjs knowledge/accessibility-expert/examples/02-dialog-focus-and-reduced-motion index.html --reduced-motion
```

## Recorded output (2026-12-02)
```
axe version 4.10.3
GOOD section violations: 0
BAD section violations: aria-command-name (1), color-contrast (1)
status region text after click: "Copied #e63946"
---
open: dialog.open=true, focus inside dialog=true (k)
background button focusable while modal: false
after Esc/close: dialog.open=false, focus returned to opener=true
prefers-reduced-motion=false -> --dur=280ms      (with --reduced-motion: true -> --dur=0ms)
```
Lesson from verification: the first version expected `button-name` for the bad `div role="button"`. axe actually reports
`aria-command-name`.
