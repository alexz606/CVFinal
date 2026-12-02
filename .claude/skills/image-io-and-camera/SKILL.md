---
name: image-io-and-camera
description: "Getting images into the app: file input, drag and drop, getUserMedia webcam capture (HTTPS, permission errors), video frame to canvas.toBlob, createImageBitmap resizing and EXIF orientation. Use when building or reviewing upload or camera features."
---

# Image input and camera

Owner: `frontend-engineer` · Used by: `opencv-js-expert`, `ux-designer-apple-hig`, `privacy-security-reviewer`

## Upload
- `<input type="file" accept="image/*">` plus drag-and-drop and paste. Validate MIME
  (`image/jpeg|png|webp|gif|avif`) and size (reject > ~30 MB with a clear message).
- Decode with `createImageBitmap(file, { imageOrientation: 'from-image' })` so EXIF rotation is
  respected (browser support varies — test on iOS Safari).

## Camera
- `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })`.
- Only in secure contexts (HTTPS / localhost); otherwise `navigator.mediaDevices` is undefined →
  hide the camera button.
- Handle: `NotAllowedError` (denied), `NotFoundError` (no camera), `NotReadableError` (in use),
  `OverconstrainedError`. Always offer upload as fallback.
- Capture: draw the `<video>` frame to a canvas → `canvas.toBlob(cb, 'image/jpeg', 0.9)`.
- **Stop all tracks** (`stream.getTracks().forEach(t => t.stop())`) when the camera sheet
  closes or the page is hidden.

## To the worker
- `createImageBitmap(blob, { resizeWidth, resizeHeight, resizeQuality: 'high' })` to ~256 px on
  the long side (compute both from aspect ratio) → transfer to the worker.
- Separately make the stored JPEG (~1600 px) and thumbnail (~256 px) for IndexedDB.
