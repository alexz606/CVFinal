# Color Palette Extractor

A browser-only color palette extractor. You pick a photo or take one with your webcam, OpenCV.js
(OpenCV compiled to WebAssembly) finds the dominant colors with k-means in a Web Worker, and every
photo and its palette is saved in a library in your browser (IndexedDB). The app is a static site on
Netlify, with no server, no accounts and no API keys. Photos and palettes never leave your device.

Status: the team is still building the pages. `public/` has the engine, worker, styles and samples,
but not yet `index.html`, so `/` returns 404 until the frontend lands.

## Run it locally

```bash
npm run serve                           # same as: node scripts/serve-local.mjs
node scripts/serve-local.mjs --port 9000  # another port
```

Then open **http://localhost:8080**.

Why a server and not a double-click on `index.html`: the app uses a Web Worker, ES modules and
`fetch`, and browsers block them on `file://`. The local server serves `public/` and applies the same
headers as `netlify.toml` (Content-Security-Policy, caching, MIME types), so a local test sees what
Netlify will send. It needs Node 22 and no dependencies.

## Tests

```bash
npm run test:unit       # pure JavaScript unit tests (node --test)
npm run test:harness    # browser harnesses: worker, database, OpenCV engine, CSP probe (Chromium)
npm run test:e2e        # browser end-to-end tests (Playwright with Chromium), one at a time
npm run test:a11y       # accessibility checks with axe-core (see AXE_JS below)
npm test                # unit + harness + e2e
```

`npm run test:harness` and `npm run test:e2e` need Playwright with Chromium installed; the test helpers
load it at run time, and `package.json` does not list it as a dependency.

**AXE_JS is optional.** The axe checks in `test:a11y` (and in e2e) read axe-core from the file named by
the `AXE_JS` environment variable. Without it, those checks are skipped and reported as skipped; the rest
of the tests still run. To run them:

```bash
AXE_JS=/path/to/axe.min.js npm run test:a11y
```

## Deploy to Netlify

There is no build step. Netlify publishes the `public` folder as-is. `netlify.toml` already sets
`publish = "public"` and `command = ""`, and holds every header rule.

**Option A: connected to Git (recommended).** In Netlify, choose **Add new site → Import an existing
project**, pick the GitHub repository `alexz606/CVFinal` and the branch `main`. Leave the build command
empty and the publish directory `public` (both come from `netlify.toml`). Every push to `main` deploys
production. Pull requests get a deploy preview.

**Option B: manual, with the Netlify CLI** (Node 22.13 or newer):

```bash
npm install -g netlify-cli
netlify login
netlify deploy --dir=public --no-build                  # draft deploy, gives a test URL
netlify deploy --dir=public --no-build --prod           # production
```

`--no-build` matters: without it the CLI tries to build the project locally.

Deploy previews and draft deploys run on their own origin. Your browser keeps a separate library for
each origin, so a preview starts with an empty library. That is expected, not data loss.

### Post-deploy checks

Run these against the deployed URL (replace `SITE` with your site, for example
`https://your-site.netlify.app`, or a preview URL). `curl -I` only needs headers, so nothing is downloaded.

```bash
# 1. Engine: 200, long cache, compressed when asked for
curl -sI -H 'Accept-Encoding: br, gzip' https://SITE/vendor/opencv/4.13.0/opencv.js
#    expect: content-encoding (br or gzip), cache-control: public, max-age=31536000, immutable

# 2. Worker: exactly one CSP header, and it allows 'unsafe-eval' (the engine needs it in the worker)
curl -sI https://SITE/worker.js | grep -ic '^content-security-policy:'     # expect 1
curl -sI https://SITE/worker.js | grep -i '^content-security-policy:'      # expect 'unsafe-eval' in it

# 3. Pages: exactly one CSP header, and no 'unsafe-eval' in it
curl -sI https://SITE/ | grep -ic '^content-security-policy:'              # expect 1
curl -sI https://SITE/ | grep -i '^content-security-policy:' | grep -c "unsafe-eval"   # expect 0

# 4. Shared headers on any page
curl -sI https://SITE/ | grep -iE '^(x-content-type-options|referrer-policy|permissions-policy):'
```

Vera's loop (docs/security.md section 6) checks every header on the pages, the worker, and an unknown path
that gets the 404 page. Expect exactly one CSP on every HTML response, and one on `/worker.js` too:

```bash
for p in / /index.html /how-it-works /resources /reset /worker.js /does-not-exist; do
  echo "== $p"; curl -sI "https://SITE$p" | grep -i -E 'content-security|x-content|referrer|permissions'
done
```

Then, in a browser on the deployed URL (docs/04 section 6):

- [ ] Network: `opencv.js` returns 200. On a second load it shows "(disk cache)".
- [ ] Console: the worker reports ready, with no CSP violations.
- [ ] The camera prompt appears (the site is HTTPS).
- [ ] A saved photo is still there after a reload. Application → IndexedDB shows `palette-library`.
- [ ] Network: no requests to other origins during extraction or saving.

Netlify's compression of the 10.96 MB `opencv.js` is not verified yet. Check it with the first command.

## Troubleshooting

- **A user's library is stuck, or the app will not start:** open `/reset.html` (Reset app data), once
  that page is built. It deletes every saved photo and palette in this browser. Export a backup first
  if you can. Until then, use Clear site data (see `docs/05-troubleshooting-hangs-devtools.md`).
- **Engine loading takes a long time or fails:** see `docs/05-troubleshooting-hangs-devtools.md`, which
  covers the DevTools steps (Application → IndexedDB, Storage → Clear site data, worker console).
- Clearing site data for this origin also deletes the library.

## Known limits

- **Netlify header merging is UNVERIFIED** until a real deploy confirms it. The config avoids the question:
  no two rules set the same header on the same path (`scripts/validate-netlify.py` checks this), so each
  page and `/worker.js` get exactly one CSP. The post-deploy loop above confirms it.
- **opencv.js compression on Netlify is UNVERIFIED** until the first deploy. The first curl command above
  checks it. The local server does not compress.
- **Deploy previews start with an empty library**, because each preview is its own origin. Production and
  the local server have their own libraries too.
- The local server serves `public/404.html` with status 404 for unknown paths, as Netlify does (the
  exact Netlify behavior is UNVERIFIED until deploy). Without that file it returns a plain 404.
- Firefox and Safari behavior of the worker CSP and the camera permission is not tested yet.

## Project layout

```
public/              the static site Netlify publishes
  worker.js          the classic Web Worker that runs OpenCV.js
  js/                app modules (vision client, database, color, UI)
  styles/            design tokens and CSS
  samples/           sample photos for trying the app
  vendor/opencv/4.13.0/opencv.js   OpenCV.js 4.13.0, self-hosted, never edited in place
scripts/
  serve-local.mjs    local server with the netlify.toml headers (also importable for tests)
  validate-netlify.py  checks netlify.toml against the hosting policy
tests/               unit/, e2e/, fixtures/
netlify.toml         publish folder, headers, Content-Security-Policy
docs/                research, decisions, security, design specs
knowledge/           per-agent reference notes and verified examples
```

### Read next

- `docs/README.md`: the research summary and key decisions.
- `docs/decisions.md`: the decision log (contracts C1 to C6, CSP D-003, and later decisions).
- `docs/security.md`: the Content-Security-Policy and the privacy promise.
- `docs/04-netlify-deployment.md`: hosting, caching, and the deploy checklist.
- `docs/05-troubleshooting-hangs-devtools.md`: hangs and recovery in Chrome DevTools.
- `docs/design/`: the visual spec, flows and states, and the page copy.
- `knowledge/`: reference notes that each team member reads first.

### The team

The app was built by a team of named agents, each with its own role. `CLAUDE.md` describes how they
work together and the phases (design, build, test, deploy, retrospective). `docs/agent-brains.md` and
`docs/expert-roster.md` list each agent's role and knowledge folder.
