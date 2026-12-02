# WebAssembly JS API: compile, instantiate, instantiateStreaming, Memory

**Sources**
- `WebAssembly.instantiateStreaming()`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
- `WebAssembly.instantiate()`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiate_static
- `WebAssembly.Module`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Module
- `WebAssembly.Memory`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory
- `Memory.prototype.grow()`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory/grow
- Loading and running Wasm: https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Loading_and_running

## Streaming instantiation and the application/wasm MIME type
`WebAssembly.instantiateStreaming(source, importObject)` compiles and instantiates straight from a streamed
`Response` (`fetch(url)`). It is the most efficient path. MDN exceptions:
> "If the response has an incorrect MIME type (instead of `application/wasm`), the promise rejects with a TypeError."
> "the `.wasm` file must be served with an `application/wasm` MIME type by the server."

**Verified (example 02, Chromium):**
`TypeError: Failed to execute 'compile' on 'WebAssembly': Incorrect response MIME type. Expected 'application/wasm'.`
Fallback that works with any MIME type:
```js
const bytes = await (await fetch(url)).arrayBuffer();
const { instance, module } = await WebAssembly.instantiate(bytes, imports);
```
The official single-file opencv.js embeds its Wasm as base64, so no `.wasm` request happens and no MIME rule applies.
A **split** build (`--disable_single_file`) fetches `opencv_js.wasm`, and the host must send `application/wasm`.

## Module / Instance
- `WebAssembly.validate(bytes)` → boolean. `WebAssembly.compile(bytes)` → `Module`.
  `WebAssembly.Module.exports(module)` lists exports.
- `WebAssembly.instantiate(bytes)` → `{ module, instance }`; `WebAssembly.instantiate(module)` → `instance`.
- Exports are plain JS functions: `instance.exports.add(2, 40)`.

## Memory
- Size is in **pages of 64 KiB**. `new WebAssembly.Memory({ initial: 10, maximum: 100 })` = 640 KiB, growable to 6.4 MiB.
- `memory.buffer` is an `ArrayBuffer`; `memory.grow(n)` "Increases the size of the memory instance by a specified
  number of WebAssembly pages (each one is 64KiB in size). **Detaches the previous buffer.**" It returns the previous
  size in pages.
- Verified (example 01): after `grow(1)`, an old `Uint8Array` view has `length === 0`. The data is still there and
  can be read through a new view.
- Emscripten builds with `ALLOW_MEMORY_GROWTH=1` (opencv.js: 128 MB initial, 1 GB max) grow memory when C++ allocates.
  That is why OpenCV.js typed views (`mat.data`, `mat.data32F`) must be taken **after** allocations and never cached.

## SharedArrayBuffer / threads (only for a threaded build)
"To use shared memory your document must be in a secure context and cross-origin isolated", meaning
`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`. Check with
`self.crossOriginIsolated`. (MDN SharedArrayBuffer.) Not needed for the official single-threaded opencv.js.

## Measured on opencv.js 4.13.0 (Arlo; D-008)
Heap 134,217,728 bytes (128 MiB) at start, `ALLOW_MEMORY_GROWTH`, 1 GiB maximum, never shrinks. A single allocation that
needs growth **past** 1 GiB crashes the tab (no catchable error); allocations that fail below the cap throw a bare number
(C++) or `RangeError` (JS). See `03-web-workers.md` for the size clamps and the 512 MiB recycle rule.
