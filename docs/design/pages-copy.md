# Page copy — How it works and Resources

Owner: Wren. Task 1a. Final copy and structure for `public/how-it-works.html` and `public/resources.html` (D-001 C6).
Milo builds the HTML from this; Sable styles it. Sentence case. Plain words, no jargon without a one-line meaning.
Where the pages are linked from the app: see `docs/design/flow-and-states.md` §12.

## Shared page frame

- Skip link (first focusable): "Skip to content".
- Top bar: link "‹ Color Palette Extractor" (accessible name "Back to the app", goes to `index.html`).
- One `<h1>` per page, then `<h2>` sections in the order below. Landmarks: `<header>`, `<main>`, `<footer>`.
- Footer on both pages: "How it works" · "Resources" (the current page's link has `aria-current="page"`).
- `<title>`: "How it works — Color Palette Extractor" / "Resources — Color Palette Extractor".
- Both pages are plain static HTML with no scripts required, no third-party requests, no fonts or images from
  other sites. External links use `rel="noopener noreferrer"`. If opened in a new tab (`target="_blank"`), append a
  visually hidden " (opens in a new tab)" to the link text.
- Reading width: one column, comfortable line length (Sable decides). Text must reflow at 320 px and 200% zoom.

---

## Page 1 — How it works (`how-it-works.html`)

Word count of the body below (headings included): about 360. UNVERIFIED until counted by Tess with `wc -w` on the
final HTML text; this spec file was checked with `wc` (see handoff).

### Copy

# How it works

Pick a photo and the app shows its main colors. Here is what happens, in plain words.

## Your photos stay on this device

Your photos stay on this device. Colors are found right in your browser. Nothing is uploaded, and there are no
accounts or trackers. Your library is stored only in this browser.

## OpenCV.js does the looking

OpenCV is a well-known open-source toolkit for working with images. OpenCV.js is the same toolkit prepared to run
inside a web page. This app uses version 4.13.0, and the file is served from this site, not from anywhere else.

## WebAssembly makes it fast

WebAssembly is a way for browsers to run code that was built for speed. OpenCV was written in C++, and WebAssembly
lets that code run in your browser. That is why your first visit downloads about 11 MB. After that, your browser
keeps it.

## A Web Worker keeps the page smooth

Finding colors is hard work. A Web Worker is a helper that runs in the background, so buttons and scrolling keep
responding while it thinks.

## k-means finds the colors

k-means is a way to sort thousands of pixels into a few groups of similar color. The app shrinks your photo first,
then asks k-means for 6 groups by default. The middle color of each group becomes a swatch, and bigger groups come
first. Shades that are almost identical are merged, so you don't get two swatches that look the same. You can change
the number of colors in Settings.

## IndexedDB is your library

IndexedDB is a small database built into your browser. Each photo and its palette are saved there, which is why they
are still here after you refresh the page. Because the library lives only in this browser on this device, clearing
site data or using a private window removes it. Use Export in Settings to keep a backup.

## If something gets stuck

Use the button in the message that appears, such as Try again. As a last step, open Settings and choose Reset app
data. That deletes the library saved in this browser, so export a backup first if you want to keep it.

Want to go deeper? See [Resources](resources.html).

### Structure notes for Milo

- Each `<h2>` has an `id` for deep links: `privacy`, `opencv`, `webassembly`, `worker`, `kmeans`, `indexeddb`, `stuck`.
- In "If something gets stuck", "Settings" is plain text (the settings dialog lives on Home), and "Reset app data" is
  plain text. Do not link to `#reset` here; the Resources page carries that link.
- "Resources" in the last line is a link to `resources.html`.
- Terms (OpenCV.js, WebAssembly, Web Worker, k-means, IndexedDB) are not abbreviated or linked in the body; the docs
  are on the Resources page.

---

## Page 2 — Resources (`resources.html`)

### Copy

# Resources

The official documentation behind this app, the project's code, and our own notes. Links open other websites. This
app itself never contacts them.

## Official documentation

- **OpenCV.js tutorials (4.13.0)** — The official guides for the version this app uses.
  https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html
- **Using OpenCV.js (4.13.0)** — How OpenCV.js is loaded and used in a page.
  https://docs.opencv.org/4.13.0/df/d0a/tutorial_js_intro.html
- **k-means clustering in OpenCV (4.13.0)** — The idea behind the palette, with a worked example.
  https://docs.opencv.org/4.13.0/d1/d5c/tutorial_py_kmeans_opencv.html
- **IndexedDB API (MDN)** — The browser database that stores your library.
  https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- **Using IndexedDB (MDN)** — A step-by-step guide.
  https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- **Web Workers API (MDN)** — How background threads work in the browser.
  https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API
- **WebAssembly (MDN)** — What WebAssembly is and how to use it.
  https://developer.mozilla.org/en-US/docs/WebAssembly
- **WebAssembly.org** — The home of the WebAssembly standard.
  https://webassembly.org/
- **Netlify docs** — How this site is hosted.
  https://docs.netlify.com/
- **Apple Human Interface Guidelines** — The design guidance behind this app's screens.
  https://developer.apple.com/design/human-interface-guidelines/

## The project

- **Code on GitHub** — The whole project: the app, the research and the tests.
  https://github.com/alexz606/CVFinal

## Project documents

Our research and design notes, in the repository. Base address: `https://github.com/alexz606/CVFinal/blob/main/`.

| Document | What it covers |
|---|---|
| docs/README.md | Overview and key decisions |
| docs/01-opencv-js-functions.md | OpenCV.js loading and the functions we use |
| docs/02-webassembly-memory-workers.md | WebAssembly, memory and Web Workers |
| docs/03-indexeddb-storage.md | The IndexedDB library and storage limits |
| docs/04-netlify-deployment.md | Hosting on Netlify |
| docs/05-troubleshooting-hangs-devtools.md | What to do when the app hangs |
| docs/agent-brains.md | The team's roles and how each one works |
| docs/decisions.md | Decisions we made, with dates |
| docs/expert-roster.md | Who owns what |
| docs/design/flow-and-states.md | Flows, screens and every state |
| docs/design/pages-copy.md | The words on these two pages |

Each row links to `https://github.com/alexz606/CVFinal/blob/main/<path>` where `<path>` is the name in the first
column. Link text is the path (for example "docs/05-troubleshooting-hangs-devtools.md").

## Team knowledge folders

Each of our 13 specialists keeps reference notes taken from official documentation, plus worked examples. Base
address: `https://github.com/alexz606/CVFinal/tree/main/`.

| Folder | Role |
|---|---|
| knowledge/orchestrator | Plans and coordinates the team |
| knowledge/meta-agent | Builds and maintains the team's skills |
| knowledge/opencv-js-expert | The vision pipeline and k-means |
| knowledge/wasm-expert | Loading OpenCV.js, memory and the worker |
| knowledge/indexeddb-expert | The library database |
| knowledge/ui-designer-apple-liquid-glass | Visual design |
| knowledge/ux-designer-apple-hig | Flows, states and copy |
| knowledge/frontend-engineer | The pages, upload and camera |
| knowledge/color-science-expert | Palette quality and color formats |
| knowledge/accessibility-expert | Accessibility checks |
| knowledge/qa-test-engineer | Tests |
| knowledge/netlify-deploy-engineer | Deploys and headers |
| knowledge/privacy-security-reviewer | Privacy and security |

Link text is the folder path; the link goes to `https://github.com/alexz606/CVFinal/tree/main/<folder>`.

## Sample photos

The "Fruits" and "Baboon" samples are from the sample data of the OpenCV project (`samples/data`, tag 4.13.0):
https://github.com/opencv/opencv/tree/4.13.0/samples/data
They are used here only as example photos.

## If the app gets stuck

If the app doesn't respond, first try reloading the page. If that doesn't help, you can
[reset app data](index.html#reset). This deletes the library saved in this browser, so export a backup first if you
can. To look at or clear the saved data yourself in Chrome, see
[docs/05-troubleshooting-hangs-devtools.md](https://github.com/alexz606/CVFinal/blob/main/docs/05-troubleshooting-hangs-devtools.md).

### Structure notes for Milo

- Section ids: `official`, `project`, `documents`, `knowledge`, `samples`, `stuck`.
- Official docs and the project are `<ul>` lists: link text is the bold title, the description follows in the same
  `<li>` after an em dash. Show the URL as plain text only in the print stylesheet (Sable); on screen the title is the link.
- The two tables are real `<table>`s with a `<caption>` (visually hidden: "Project documents", "Team knowledge
  folders"), `<th scope="col">` headers; the first column holds the link. On narrow screens they may stack as
  definition lists (Sable).
- The documents table must list every `.md` under `docs/` (including `docs/design/`) at build time. Milo: regenerate
  from `ls docs docs/design` before release; `docs/design/ux-spec.md` will be added later by Wren and belongs in the
  list as "docs/design/ux-spec.md — Screens, interactions and the full copy deck". The knowledge table must list
  every folder in `knowledge/` that belongs to an agent (13 today; `_tools` is not one).
- "Fruits" and "Baboon" credit is plain text with one link. Do not state a license. UNVERIFIED: check the license of
  `fruits.jpg` and `baboon.jpg` in OpenCV `samples/data` before launch and add it here if required (Vera).
- URLs on docs.opencv.org are copied from the project's own research notes and were **not** opened in a browser in this
  session (network blocked). UNVERIFIED: Tess clicks all external links before release.
