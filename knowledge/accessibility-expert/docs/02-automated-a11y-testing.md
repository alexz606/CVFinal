# Automated accessibility testing: axe-core and Playwright

**Sources**
- axe-core README: https://github.com/dequelabs/axe-core (source: `dequelabs/axe-core/README.md`, develop branch)
- Playwright, Accessibility testing: https://playwright.dev/docs/accessibility-testing (source: `microsoft/playwright/docs/src/accessibility-testing-js.md`)

## What automation can and can't do
- axe-core: "With axe-core, you can find on average 57% of WCAG issues automatically. Additionally, axe-core will
  return elements as 'incomplete' where axe-core could not be certain, and manual review is needed."
- **Verified blind spot (example 01):** a clickable `<div>` with no role or name was **not** reported, because axe can't see
  click handlers. Keyboard and screen-reader passes stay mandatory.
- Verified rule ids: a nameless `<div role="button">` → **`aria-command-name`** (`button-name` is for `<button>`);
  light text on a light swatch → **`color-contrast`**.

## Running axe
In a page: `await axe.run(context, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21aa','wcag22aa'] } })`
→ `{ violations, passes, incomplete, inapplicable }`.

With Playwright (`@axe-core/playwright`):
```js
import AxeBuilder from '@axe-core/playwright';
const results = await new AxeBuilder({ page })
  .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
  .analyze();
expect(results.violations).toEqual([]);
```
- `.include(selector)` / `.exclude(selector)`: "exclude() will exclude the specified elements and all of their
  descendants. Avoid using it with components that contain many children."
- Scan every **state** (empty library, loading, result, error, open sheet), not just the first screen.

## Manual checklist (each release)
1. Keyboard only: Tab order, Enter/Space on swatches, Esc closes sheets, focus returns.
2. VoiceOver (Safari) and NVDA or ChromeVox: swatch names, progress announcements, errors.
3. 200% zoom and 320 px width: no horizontal scroll.
4. OS settings: Increase Contrast, Reduce Transparency, Reduce Motion, Dark Mode.
5. Color-blind simulation (Chrome DevTools › Rendering › Emulate vision deficiencies): HEX labels make swatches distinguishable.
