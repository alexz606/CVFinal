# Static app building blocks: ES modules, dialog, workers, color-scheme

**Sources**
- JavaScript modules: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules
- `HTMLDialogElement`: https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement
- `Worker()`: https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker
- `prefers-color-scheme`: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme
- `color-mix()`: https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/color-mix

## ES modules without a build step
- `<script type="module" src="js/app.js"></script>`. Modules are deferred automatically and run in strict mode, and they
  have their own scope.
- Modules must be served over HTTP(S) with a JavaScript MIME type. **`file://` does not work** because of CORS, so
  always use a local server (the `knowledge/_tools` runner is one).
- Import with relative paths and the file extension: `import { openDb } from './db.js'`.

## Sheets = `<dialog>`
- `dialog.showModal()` opens a modal dialog. Content behind it becomes inert, Esc fires `cancel`, and `close()` closes
  it. Focus returns to the previously focused element.
- Verified (accessibility-expert example 02): focus moves into the dialog, the background button can't receive focus,
  Esc/close returns focus to the opener.

## Worker from the page
- `new Worker('worker.js')` for a classic worker (needed for `importScripts` of opencv.js). The URL must be same-origin.
- Treat `vision-client.js` (owned by wasm-expert) as the only module that talks to the worker.

## Theming
- `@media (prefers-color-scheme: dark)` plus `color-scheme: light dark` on `:root`, so form controls and scrollbars adapt.
- `color-mix(in oklab, …)` for tints derived from tokens.

## House rules (team)
- The UI never calls `indexedDB` or `cv.*` directly. Use `db.js` (indexeddb-expert) and `vision-client.js` (wasm-expert).
- Render user data with `textContent` only (privacy-security-reviewer example 02 shows why).
- Add `data-testid` attributes where QA asks for them. Prefer role/name locators first.
