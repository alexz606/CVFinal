# Frontend worked examples — verified in Chromium

| # | Example | Shows | Result |
|---|---|---|---|
| 01 | `01-image-input-and-resize/` | validate type/size; `createImageBitmap(file, {imageOrientation})`; aspect-correct sizes for analysis (256 px, transferable) and storage (1600 px JPEG + 256 px thumbnail); object URL display + revoke | ✅ PASS |
| 02 | `02-camera-capture/` | secure-context feature detection; `getUserMedia({video})`; frame → canvas → JPEG Blob; stop all tracks in `finally`; error-name → message mapping | ✅ PASS (fake camera) |

```bash
node knowledge/_tools/run-in-chromium.mjs knowledge/frontend-engineer/examples/01-image-input-and-resize
node knowledge/_tools/run-in-chromium.mjs knowledge/frontend-engineer/examples/02-camera-capture index.html --fake-camera
```

## Recorded output (2026-12-02)
```
input: photo.png image/png 119 KB
pdf rejected: true (Unsupported file type (application/pdf))
analysis bitmap: 256x171 (transferable ImageBitmap)
stored JPEG: 1600x1067, 11 KB image/jpeg
thumbnail: 1.1 KB; prepared in 59 ms
thumbnail decodes as <img>: 256x171
analysis pixels: left rgb(230,57,70) right rgb(29,53,87)
---
secure context: true, camera available: true
tracks stopped: true
captured image/jpeg 9.0 KB, 640x480
NotAllowedError -> "Camera access was denied. You can choose a photo instead."
```
