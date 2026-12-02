# Page copy — How it works and Resources

Owner: Wren. Revision 2 (after Noor's review E1–E4 and decisions D-005, D-007). Final copy and structure for
`public/how-it-works.html` and `public/resources.html` (D-001 C6). Milo builds the HTML from this; Sable styles it.
Sentence case. Plain words. Where the pages are linked from the app: `docs/design/flow-and-states.md` §12.

Changes after build review (revision 3): the static 404 page (D-010 F10) shares this frame; its copy is in `flow-and-states.md` §16. Nothing else changed here.

Changes after review: E1 back link (frame), E2 link text and lists (Resources), E3 footer nav and lists instead of
tables (frame, Resources structure), E4 duplicate sentence removed and Settings sentence added (How it works),
D-005 license wording (Samples), D-005 static lists (structure notes), D-007 reset link goes to `reset.html`
(stuck section). Declined: nothing.

## Shared page frame

- Skip link (first focusable): "Skip to content".
- Top bar: one link whose visible text is "Color Palette Extractor", preceded by a chevron in an `aria-hidden` span.
  No `aria-label` (its name is its visible text). Goes to `index.html`.
- One `<h1>` per page, then `<h2>` sections in the order below. Landmarks: `<header>`, `<main>`, `<footer>`.
- Footer: `<nav aria-label="Footer">` containing a `<ul>` with "How it works" and "Resources"; the separator dot is
  CSS only. The current page's link has `aria-current="page"`.
- `<title>`: "How it works — Color Palette Extractor" / "Resources — Color Palette Extractor". `<html lang="en">`.
- Plain static HTML. Page script is not required; no inline scripts or styles (CSP, D-003); no third-party requests,
  fonts or images. External links use `rel="noopener noreferrer"` and open in the **same tab** (no `target="_blank"`,
  so no "opens in a new tab" text is needed).
- One column; text reflows at 320 px and 200% zoom.

---

## Page 1 — How it works (`how-it-works.html`)

Word count of the copy below, headings included: 383 (`wc -w`), inside the 250–400 target.

### Copy

# How it works

Pick a photo and the app shows its main colors. Here is what happens, in plain words.

## Your photos stay on this device

Colors are found right in your browser. Nothing is uploaded, and there are no accounts or trackers. Your library is
stored only in this browser.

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

Use the button in the message that appears, such as Try again. As a last step, go to the app's home page and choose
the Settings button in the top bar, then choose Reset app data. That deletes the library saved in this browser, so
export a backup first if you want to keep it.

Want to go deeper? See [Resources](resources.html).

### Structure notes for Milo

- Each `<h2>` has an `id`: `privacy`, `opencv`, `webassembly`, `worker`, `kmeans`, `indexeddb`, `stuck`.
- In "If something gets stuck", "Settings" and "Reset app data" are plain text (the Settings dialog lives on Home).
  The reset link is on the Resources page.
- "Resources" in the last line is a link to `resources.html`.
- Terms are not abbreviated or linked in the body; the docs are on the Resources page.

---

## Page 2 — Resources (`resources.html`)

All lists below are **static HTML written by hand** (D-005, no build step). They are `<ul>` lists, not tables (E3).
Link text is descriptive (E2): for the project lists it is the description followed by the path in parentheses, all
inside the link.

### Copy

# Resources

The official documentation behind this app, the project's code, and our own notes. Links go to other websites. This
app itself never contacts them.

## Official documentation

- **[OpenCV.js tutorials (4.13.0)](https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html)** — The official guides for the version this app uses.
- **[Using OpenCV.js (4.13.0)](https://docs.opencv.org/4.13.0/df/d0a/tutorial_js_intro.html)** — How OpenCV.js is loaded and used in a page.
- **[k-means clustering in OpenCV (4.13.0)](https://docs.opencv.org/4.13.0/d1/d5c/tutorial_py_kmeans_opencv.html)** — The idea behind the palette, with a worked example.
- **[IndexedDB API (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)** — The browser database that stores your library.
- **[Using IndexedDB (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)** — A step-by-step guide.
- **[Web Workers API (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API)** — How background threads work in the browser.
- **[WebAssembly (MDN)](https://developer.mozilla.org/en-US/docs/WebAssembly)** — What WebAssembly is and how to use it.
- **[WebAssembly.org](https://webassembly.org/)** — The home of the WebAssembly standard.
- **[Netlify docs](https://docs.netlify.com/)** — How this site is hosted.
- **[Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)** — The design guidance behind this app's screens.

## The project

- **[CVFinal code on GitHub](https://github.com/alexz606/CVFinal)** — The whole project: the app, the research and the tests.

## Project documents

Our research and design notes, in the repository.

- [Overview and key decisions (docs/README.md)](https://github.com/alexz606/CVFinal/blob/main/docs/README.md)
- [OpenCV.js loading and the functions we use (docs/01-opencv-js-functions.md)](https://github.com/alexz606/CVFinal/blob/main/docs/01-opencv-js-functions.md)
- [WebAssembly, memory and Web Workers (docs/02-webassembly-memory-workers.md)](https://github.com/alexz606/CVFinal/blob/main/docs/02-webassembly-memory-workers.md)
- [The IndexedDB library and storage limits (docs/03-indexeddb-storage.md)](https://github.com/alexz606/CVFinal/blob/main/docs/03-indexeddb-storage.md)
- [Hosting on Netlify (docs/04-netlify-deployment.md)](https://github.com/alexz606/CVFinal/blob/main/docs/04-netlify-deployment.md)
- [What to do when the app hangs (docs/05-troubleshooting-hangs-devtools.md)](https://github.com/alexz606/CVFinal/blob/main/docs/05-troubleshooting-hangs-devtools.md)
- [The team's roles and how each one works (docs/agent-brains.md)](https://github.com/alexz606/CVFinal/blob/main/docs/agent-brains.md)
- [Decisions we made, with dates (docs/decisions.md)](https://github.com/alexz606/CVFinal/blob/main/docs/decisions.md)
- [Who owns what (docs/expert-roster.md)](https://github.com/alexz606/CVFinal/blob/main/docs/expert-roster.md)
- [Privacy and security rules (docs/security.md)](https://github.com/alexz606/CVFinal/blob/main/docs/security.md)
- [Flows, screens and every state (docs/design/flow-and-states.md)](https://github.com/alexz606/CVFinal/blob/main/docs/design/flow-and-states.md)
- [The words on these two pages (docs/design/pages-copy.md)](https://github.com/alexz606/CVFinal/blob/main/docs/design/pages-copy.md)
- [Accessibility review of the design (docs/design/a11y-review-wren.md)](https://github.com/alexz606/CVFinal/blob/main/docs/design/a11y-review-wren.md)
- [Palette quality review (docs/design/palette-review-iris.md)](https://github.com/alexz606/CVFinal/blob/main/docs/design/palette-review-iris.md)

## Team knowledge folders

Each of our 13 specialists keeps reference notes taken from official documentation, plus worked examples.

- [Plans and coordinates the team (knowledge/orchestrator)](https://github.com/alexz606/CVFinal/tree/main/knowledge/orchestrator)
- [Builds and maintains the team's skills (knowledge/meta-agent)](https://github.com/alexz606/CVFinal/tree/main/knowledge/meta-agent)
- [The vision pipeline and k-means (knowledge/opencv-js-expert)](https://github.com/alexz606/CVFinal/tree/main/knowledge/opencv-js-expert)
- [Loading OpenCV.js, memory and the worker (knowledge/wasm-expert)](https://github.com/alexz606/CVFinal/tree/main/knowledge/wasm-expert)
- [The library database (knowledge/indexeddb-expert)](https://github.com/alexz606/CVFinal/tree/main/knowledge/indexeddb-expert)
- [Visual design (knowledge/ui-designer-apple-liquid-glass)](https://github.com/alexz606/CVFinal/tree/main/knowledge/ui-designer-apple-liquid-glass)
- [Flows, states and copy (knowledge/ux-designer-apple-hig)](https://github.com/alexz606/CVFinal/tree/main/knowledge/ux-designer-apple-hig)
- [The pages, upload and camera (knowledge/frontend-engineer)](https://github.com/alexz606/CVFinal/tree/main/knowledge/frontend-engineer)
- [Palette quality and color formats (knowledge/color-science-expert)](https://github.com/alexz606/CVFinal/tree/main/knowledge/color-science-expert)
- [Accessibility checks (knowledge/accessibility-expert)](https://github.com/alexz606/CVFinal/tree/main/knowledge/accessibility-expert)
- [Tests (knowledge/qa-test-engineer)](https://github.com/alexz606/CVFinal/tree/main/knowledge/qa-test-engineer)
- [Deploys and headers (knowledge/netlify-deploy-engineer)](https://github.com/alexz606/CVFinal/tree/main/knowledge/netlify-deploy-engineer)
- [Privacy and security (knowledge/privacy-security-reviewer)](https://github.com/alexz606/CVFinal/tree/main/knowledge/privacy-security-reviewer)

## Sample photos

The Fruits and Baboon sample photos come from the OpenCV project's sample data:
[OpenCV sample data, tag 4.13.0](https://github.com/opencv/opencv/tree/4.13.0/samples/data). OpenCV is released
under the Apache 2.0 license. We haven't confirmed the license of each individual image, so we use them only as
example photos.

## If the app gets stuck

If the app doesn't respond, first try reloading the page. If that doesn't help, you can
[reset app data](reset.html) (opens the reset page, which asks you to confirm). This deletes the library saved in
this browser, so export a backup first if you can. To look at or clear the saved data yourself in Chrome, see
[What to do when the app hangs (docs/05-troubleshooting-hangs-devtools.md)](https://github.com/alexz606/CVFinal/blob/main/docs/05-troubleshooting-hangs-devtools.md).

### Structure notes for Milo

- Section ids: `official`, `project`, `documents`, `knowledge`, `samples`, `stuck`.
- Lists are `<ul>`; in the official-docs list the bold title is the link and the description follows after an em
  dash in the same `<li>`. Show URLs as text only in a print stylesheet (Sable).
- "reset app data" in the stuck section is a normal `<a href="reset.html">`; the words "(opens the reset page, which
  asks you to confirm)" are visible text, not hidden.
- Keep the docs list in step with `ls docs docs/design`: when `docs/design/ux-spec.md` exists add
  "Screens, interactions and the full copy deck (docs/design/ux-spec.md)". Knowledge list = every agent folder in
  `knowledge/` (13 today; `_tools` is not one). Optional: wrap the two long lists in `<details>` with summary
  "Project documents (14)" and "Team knowledge folders (13)" (Noor E2 fix 4; Milo's call).
- UNVERIFIED: the docs.opencv.org URLs are copied from the project's research notes and were not opened in a browser
  (network blocked). Tess clicks every external link before release.
- UNVERIFIED: the license of `fruits.jpg` and `baboon.jpg` individually (the wording above says so plainly; Vera may
  tighten it).
