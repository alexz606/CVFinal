# Netlify deploys: CLI, deploy previews, permalinks, rollback

**Sources**
- Netlify CLI `deploy` command reference: https://cli.netlify.com/commands/deploy
  (source: `netlify/cli/docs/commands/deploy.md`, main branch, read in full Dec 2026)
- Netlify CLI README: https://github.com/netlify/cli
- Deploy Previews: https://docs.netlify.com/deploy/deploy-types/deploy-previews/
- Manage deploys: https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/
  (the two docs.netlify.com pages via search results only)

## CLI (read in full)
- Install: "Netlify CLI requires Node.js version 22.13.0 or above". `npm install netlify-cli -g`, or as a dev
  dependency in CI with a lock file, because a global install "means you're always installing the latest version of
  the CLI, including breaking changes".
- `netlify deploy` "Builds your project locally, or on Netlify with --remote, and deploys it to Netlify. **Creates a draft
  deploy by default.** Use --prod to deploy directly to your live site."
- It will "Build your project locally (**unless --no-build or --remote is specified**)", upload static files, and
  "Process redirects and headers from netlify.toml or _redirects/_headers files".
- Flags we use: `--dir` ("Specify a folder to deploy"), `--no-build` ("Do not run build command before deploying. Only
  use this if you have no need for a build"), `--prod`, `--alias` (predictable draft subdomain), `--message`, `--json`,
  `--site`.
- So for this static app:
  ```bash
  netlify deploy --dir=public --no-build --message "preview: <change>"          # draft URL to test
  netlify deploy --dir=public --no-build --prod --message "release: <version>"  # production
  ```

## Deploy previews and permalinks (search results)
- Pull/merge requests get a preview at `deploy-preview-<number>--<site>.netlify.app`.
- Each successful deploy has a unique **permalink** whose content never changes.
- **Different origin**, so the IndexedDB library on a preview is separate and starts empty.

## Rollback (search results)
Publish a previous deploy from its detail page (**Publish deploy**). It doesn't rebuild and is instant. Deleted deploys
lose their artifacts and their permalink returns 404.

## Release checklist
1. QA signs off on the deploy preview (examples/02 header check against the preview URL).
2. `netlify deploy … --prod` or merge to `main` (Git-connected sites deploy production on push).
3. Run `post-deploy-check.mjs https://<site>.netlify.app` and record the header values in the handoff report.
4. If anything fails, roll back by publishing the previous deploy, then investigate.
