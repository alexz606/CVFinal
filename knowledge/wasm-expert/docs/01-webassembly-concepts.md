# WebAssembly: what it is and why OpenCV.js is fast

**Sources**
- webassembly.org home: https://webassembly.org/ (source: `WebAssembly/website/index.md`)
- Feature support table: https://webassembly.org/features/ (source: `WebAssembly/website/features.json`)
- MDN WebAssembly concepts: https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Concepts
- MDN WebAssembly overview: https://developer.mozilla.org/en-US/docs/WebAssembly
- OpenCV.js intro: https://docs.opencv.org/4.13.0/df/d0a/tutorial_js_intro.html

## Definitions
- webassembly.org: "WebAssembly (abbreviated Wasm) is a binary instruction format for a stack-based virtual machine.
  Wasm is designed as a portable compilation target for programming languages".
- "Efficient and fast: The Wasm stack machine is designed to be encoded in a size- and load-time-efficient binary
  format. WebAssembly aims to execute at native speed by taking advantage of common hardware capabilities".
- "Safe: WebAssembly describes a memory-safe, sandboxed execution environment … When embedded in the web,
  WebAssembly will enforce the same-origin and permissions security policies of the browser."
- MDN: "it provides a way to run code written in multiple languages on the web at near-native speed". JS ran into
  "performance problems … for more intensive use cases like 3D games, Virtual and Augmented Reality, computer vision,
  image/video editing". Wasm "is not intended as a replacement" for JavaScript; the two call each other synchronously.

## Key concepts (MDN, 1:1 with the JS API)
- **Module**: "a WebAssembly binary that has been compiled by the browser into executable machine code. A Module is
  stateless and thus, like a Blob, can be explicitly shared between windows and workers (via postMessage())."
- **Memory**: "A growable buffer that contains the linear array of bytes read and written by WebAssembly's low-level
  memory access instructions."
- **Table**: "A growable array of references (e.g., to functions)".
- **Instance**: "A Module paired with all the state it uses at runtime including Memories, Tables, and imported values."

## How OpenCV.js uses it
OpenCV.js intro: "Emscripten is an LLVM-to-JavaScript compiler … compiles that into asm.js or WebAssembly that can
execute directly inside the web browsers." OpenCV's C++ algorithms (k-means, blur, color conversion) run as
compiled Wasm over pixel data in linear memory, with no per-pixel JS objects and no garbage collection.

## Browser support (features.json)
| Feature | Chrome | Firefox | Safari |
|---|---|---|---|
| Fixed-width SIMD | 91 | 89 | 16.4 |
| Threads (needs SharedArrayBuffer) | 74 | 79 | 14.1 (iOS 14.5) |
| Bulk memory | 75 | 79 | 15 |
| Memory64 | 133 | 134 | flag (TP 251) |
The official opencv.js 4.13.0 uses neither threads nor SIMD, so it runs in every evergreen browser.
