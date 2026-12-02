---
name: static-web-frontend
description: "Conventions for the no-backend static frontend: semantic HTML, modern CSS with tokens, plain ES modules without a required build step, file layout under public/, progressive enhancement. Use when creating or editing app HTML, CSS or JS."
---

# Static web frontend

Owner: `frontend-engineer` · Used by: `ui-designer-apple-liquid-glass`, `accessibility-expert`

## Layout
```
public/
  index.html
  styles/tokens.css   (from Sable)   styles/app.css
  js/app.js  js/ui/*.js  js/db.js (from indexeddb-expert)  js/vision-client.js
  worker.js
  vendor/opencv/4.13.0/opencv.js
```
## Conventions
- No framework and no build step required; `<script type="module" src="js/app.js">`.
  (A dev-only tool like a local static server or test runner is fine.)
- Semantic HTML first (`<main>`, `<button>`, `<dialog>`, `<figure>`), then CSS, then JS.
- CSS: custom properties from `tokens.css`; `prefers-color-scheme`,
  `prefers-reduced-motion`, `prefers-reduced-transparency`; mobile-first; no horizontal scroll at
  320 px.
- JS: small modules with one job each; UI never calls `indexedDB` or `cv` directly — use
  `db.js` and `vision-client.js`.
- No third-party CDNs, analytics or fonts from other origins (privacy + CSP).
- All user-visible strings in one place to ease copy review.
- **CSP-safe code (D-003):** no inline `<script>`, `<style>`, `style=""` or `on*=` attributes; the only inline-style mechanism is
  `el.style.setProperty('--custom-property', value)` (colors of swatches, progress). Anything else goes in `styles/*.css`.
  Classic scripts (e.g. `boot-guard.js`) are external files. Evidence: `docs/security.md` §2, `docs/decisions.md` D-003.
