# Getting images in: file input, createImageBitmap, canvas blobs, getUserMedia

**Sources**
- `<input type="file">`: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/file
- `createImageBitmap()`: https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap
- `HTMLCanvasElement.toBlob()`: https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
- `OffscreenCanvas` (incl. `convertToBlob`): https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
- `URL.createObjectURL()`: https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static
- `MediaDevices.getUserMedia()`: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- `MediaStreamTrack.stop()`: https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop
- Secure contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts

## File input
- `accept` is "a comma-separated list of unique file type specifiers" (e.g. `image/*` or `image/png, image/jpeg`). It
  is only a hint, so **validate `file.type` and `file.size` in JS**.
- `capture` "specifies which camera to use for capture" on mobile (`user` / `environment`). It can replace the camera
  sheet on phones.
- Files also arrive via drag-and-drop (`DataTransfer.files`) and paste (`ClipboardEvent.clipboardData.files`).

## createImageBitmap
`createImageBitmap(image, options)` / `(image, sx, sy, sw, sh, options)` accepts Blob/File, img, canvas, ImageData,
video and more. Options:
- `imageOrientation`: `from-image` (respect EXIF) or `flipY`.
- `resizeWidth`, `resizeHeight`, `resizeQuality`: "One of `pixelated`, `low` (default), `medium`, or `high`."
- The result is an `ImageBitmap`, which is **transferable** to a worker with zero copy.
Verified (example 01): 3000×2000 → 256×171 analysis bitmap with exact colors preserved. Compute **both** resize
dimensions from the aspect ratio.

## Encoding blobs
- `canvas.toBlob(callback, type, quality)`: "If the file format is not specified, or if the given format is not supported,
  then the data will be exported as image/png. Browsers are required to support image/png; many will support
  additional formats including image/jpeg and image/webp."
- `OffscreenCanvas.convertToBlob({ type, quality })` returns a Promise and also works in workers.
- Displaying a Blob: `URL.createObjectURL(blob)`. "To release an object URL, call revokeObjectURL()". Each URL holds
  memory until revoked or the page unloads.

## Camera
- `getUserMedia` "can only be used in secure contexts; in insecure contexts, navigator.mediaDevices is undefined".
  Localhost and HTTPS (Netlify) are secure.
- Rejections: `NotAllowedError` (user or browser denied), `NotFoundError` (no matching device), `NotReadableError`
  (hardware/OS error, often "in use"), `OverconstrainedError`, `SecurityError`, `AbortError`.
- Capture a still: draw the playing `<video>` to a canvas → `toBlob('image/jpeg', 0.9)`.
- `track.stop()` ends the track (`readyState` becomes `"ended"`). Stop every track as soon as the photo is taken.
Verified (example 02, Chromium fake camera): 640×480 JPEG captured, all tracks ended.

## Performance note
`getContext('2d', { willReadFrequently: true })` for canvases you read with `getImageData` repeatedly. Chromium warns
otherwise (seen while verifying example 01).
