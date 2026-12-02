# Web Workers for the vision engine

**Sources**
- Using Web Workers: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- Transferable objects: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
- `Worker()` constructor: https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker
- `Worker.postMessage()`: https://developer.mozilla.org/en-US/docs/Web/API/Worker/postMessage
- `Worker.terminate()`: https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate
- `Worker` error event: https://developer.mozilla.org/en-US/docs/Web/API/Worker/error_event
- `importScripts()`: https://developer.mozilla.org/en-US/docs/Web/API/WorkerGlobalScope/importScripts
- `OffscreenCanvas`: https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas

## Essentials (MDN)
- "Web Workers are a simple means for web content to run scripts in background threads. The worker thread can perform
  tasks without interfering with the user interface."
- "you can't directly manipulate the DOM from inside a worker, or use some default methods and properties of the
  window object."
- Messages: `postMessage()` / `onmessage`. Data "is copied or 'transferred' (moved), not shared."
- `importScripts('a.js', 'b.js')` loads and runs scripts synchronously in a **classic** worker. "If the script can't be
  loaded, NETWORK_ERROR is thrown". Verified message (QA example 02):
  `NetworkError: Failed to execute 'importScripts' on 'WorkerGlobalScope': The script at '…/engine.js' failed to load.`
  Module workers (`new Worker(url, { type: 'module' })`) use `import` instead, and `importScripts` is not available there.
- `myWorker.terminate()` "immediately terminate[s] a running worker". This is the only way to stop a stuck loop.
- Errors: the worker's `onerror` receives an `ErrorEvent` with `message`, `filename`, `lineno`.
- Available in workers: `fetch`, `IndexedDB`, `OffscreenCanvas` ("Rendering operations can also be run inside a
  worker"), `createImageBitmap`, `performance`, `crypto`.

## Transferables
"an ArrayBuffer is a transferable object that owns a block of memory. When such a buffer is transferred between
threads, the associated memory resource is detached from the original buffer". The move is "a fast and efficient
zero-copy operation". Transferable types include `ArrayBuffer`, `ImageBitmap`, `OffscreenCanvas`, `MessagePort`,
`ReadableStream`. Pass them in the transfer list: `worker.postMessage(msg, [buffer])`.
Verified (example 03): after transferring a 262,144-byte buffer, the sender's `byteLength` is 0.

## The app's pattern (verified in example 03)
1. One long-lived classic worker. It owns the OpenCV runtime (opencv.js loads once, which takes seconds).
2. Each job gets an `id` (`crypto.randomUUID()`) and the client matches replies by id.
3. Pixels go in as a transferred `ImageBitmap` or `ArrayBuffer`. Results come back as plain JSON (palette).
4. The worker catches every error and posts `{type:'error', id}`, so it never leaves a job hanging.
5. A watchdog timer per job: on timeout, `terminate()`, create a new worker and reject the job.
6. The main thread stays responsive. In the example, timers kept firing while the worker computed.
