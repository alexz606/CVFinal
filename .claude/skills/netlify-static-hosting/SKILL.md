---
name: netlify-static-hosting
description: "Deploying the app as a static site on Netlify: publish directory public, empty build command, netlify.toml and _headers, deploy previews as separate origins, production deploys, rollback and the post-deploy checklist. Use when configuring or performing deploys."
---

# Netlify static hosting

Owner: `netlify-deploy-engineer` · Used by: `orchestrator`
Reference: `docs/04-netlify-deployment.md`.

## Config
```toml
[build]
  publish = "public"
  command = ""
```
- Headers in `netlify.toml` `[[headers]]` (or `public/_headers`); they apply globally (not per
  deploy context) and only to files Netlify serves.
- No functions, no edge functions, no environment variables, no API keys.

## Deploys
- Git-connected: every push to `main` deploys production; PRs get **deploy previews**
  (`deploy-preview-N--<site>.netlify.app`) — a different origin, so the IndexedDB library is
  empty there (expected).
- Manual: `netlify deploy --dir=public` (draft) then `--prod`.
- Atomic deploys: new deploy invalidates CDN cache; rollback = publish an earlier deploy in the
  Netlify UI.

## Post-deploy checklist (doc 04 §6)
opencv.js 200 + compressed + long cache · worker `ready` · second load from disk cache ·
camera prompt works (HTTPS) · library persists across reload · CSP header present and no
violations in Console.

## Size watch
opencv.js is 10.96 MB, just above the forum-recommended 10 MB per file. If a deploy warns or
fails, escalate to the orchestrator: options are a trimmed custom build or split `.wasm`
(`docs/04` §3).

## Rules from the build (D-003; evidence `docs/security.md`, `tests/fixtures/csp-probe`, root `netlify.toml`)
- The opencv.js worker needs `'wasm-unsafe-eval'` **and** `'unsafe-eval'` and `connect-src 'self' data:`; the page needs neither.
- Page CSP only on explicit HTML paths; worker CSP only on `/worker.js`; never a CSP on `/*`.
- No inline `<script>`, `<style>` or `style=""`: **JS may set only CSS custom properties** with `el.style.setProperty('--x', v)`
  (verified allowed under `style-src 'self'`); all other styling lives in `styles/*.css`.
- **The project linter is authoritative:** run `python3 scripts/validate-netlify.py`. The example linter in
  `knowledge/netlify-deploy-engineer/examples/01-netlify-toml/` was written first and lagged the decisions (it allowed the CSP on
  `/*`); it was fixed after the build, but when they disagree, the project linter and the decisions win.
- Every new public HTML page must be added to the page-CSP path list in `netlify.toml` (the linter fails otherwise).
