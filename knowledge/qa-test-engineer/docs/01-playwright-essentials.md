# Playwright essentials for this app

**Sources** (read from `microsoft/playwright/docs/src/*`, Dec 2026)
- Library: https://playwright.dev/docs/library
- Installation / intro: https://playwright.dev/docs/intro
- Assertions: https://playwright.dev/docs/test-assertions
- Emulation: https://playwright.dev/docs/emulation
- Network: https://playwright.dev/docs/network
- Evaluating JavaScript: https://playwright.dev/docs/evaluating
- Browsers: https://playwright.dev/docs/browsers
- Accessibility testing: https://playwright.dev/docs/accessibility-testing

## Two ways to run
- **Playwright Test** (`@playwright/test`, `npx playwright test`) is the full runner with fixtures, projects
  (chromium/firefox/webkit), retries and traces. Use it for the real app suite.
- **Library** (`playwright` package): `const { chromium } = require('playwright')`, then launch, `newContext`,
  `newPage`. The examples here use it with Node's built-in `node:test`, so there are no extra dependencies.

## Patterns we rely on
- **Auto-waiting / web-first assertions.** Playwright Test's `await expect(locator).toHaveCount(2)` retries until it
  passes or times out. With the plain library, wait explicitly (`locator.waitFor()`) before asserting. **Verified
  lesson:** QA example 01 failed on its first run because `count()` was called right after a click that triggered an
  async IndexedDB save.
- **Locators by role/name** first (`getByRole('button', { name: 'Try again' })`), `getByTestId` as a fallback.
- **Contexts = isolated profiles.** Each `browser.newContext()` has its own storage, so a new context starts with an
  empty IndexedDB (verified). `page.reload()` keeps the context's storage.
- **Network control:** `context.route('**/engine.js', r => r.abort('failed'))` and `context.unroute(...)`.
  **Verified:** context routes also intercept the dedicated worker's `importScripts` request in Chromium, which
  produced `NetworkError: Failed to execute 'importScripts'…`.
- **Emulation:** `newContext({ colorScheme: 'dark', reducedMotion: 'reduce', viewport, locale, permissions })`.
  `forcedColors` and `contrast` exist too.
- **Fake camera (Chromium):** launch args `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`
  (verified: 640×480 frames).
- **Evaluate in page:** `page.evaluate(() => …)` for IndexedDB seeding (e.g. creating an old-version DB to test migrations).
- **Browsers:** Chromium, Firefox and WebKit projects. `npx playwright install` downloads matching builds. In this
  cloud environment Chromium is preinstalled; don't reinstall it.
- Traces: run with `--trace off` normally and `--trace on` to debug a failure.

## What to cover (from docs/05 and the error matrix)
reload persistence · fresh profile empty · engine 404 + retry · worker watchdog · DB `blocked`/`versionchange` ·
migration from every version · quota error · camera allow/deny · axe on every state · 50-run memory trend · budgets.
