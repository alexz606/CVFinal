---
name: git-workflow
description: "Git conventions for this repo: small focused commits, clear messages, no secrets, and pushes to main only when the orchestrator approves. Use when committing, branching or preparing changes for review."
---

# Git workflow

Owner: `orchestrator` · Used by: `meta-agent`, `frontend-engineer`, `qa-test-engineer`, `netlify-deploy-engineer`

- **Small commits**, one concern each; message = imperative summary line + why.
- **Only the orchestrator pushes to `main`**, after the phase checks pass. Experts commit
  locally (or on a feature branch) and list their commits in the handoff report.
- Never commit: `node_modules/`, build caches, `.env` files, large test fixtures (> 1 MB) or
  personal data/photos. The app has **no secrets** — if something looks like a key, stop.
- `public/vendor/opencv/4.13.0/opencv.js` (≈10.96 MB) is the one large file allowed; commit it
  once, never modify it in place (a new OpenCV version = a new folder).
- Before committing run the checks that exist (`npm test`, Playwright smoke) and say in the
  report whether they passed.
- Never rewrite published history on `main`.
