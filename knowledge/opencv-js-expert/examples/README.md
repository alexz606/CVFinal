# OpenCV.js worked examples

All three run in Node.js against the **official** `opencv.js` 4.13.0 (Node is supported by its UMD wrapper)
and use only synthetic images, so they need no DOM and no files.

| # | Example | Shows |
|---|---|---|
| 01 | `01-load-and-mat-lifecycle/load-and-mat.js` | await the `cv` Promise; `matFromArray`; pixel access via `data` / `ucharPtr` / `ucharAt`; `cvtColor`; `MatVector.get` → delete; deleting everything in `finally`; using a deleted Mat throws |
| 02 | `02-kmeans-palette/kmeans-palette.js` | the app's palette pipeline: RGBA→RGB→Lab, N×3 CV_32F samples, `cv.setRNGSeed`, `cv.kmeans` (KMEANS_PP_CENTERS), shares, Lab centers→RGB, sorted; asserts the 3 known colors and shares 50/33/17 % |
| 03 | `03-crop-to-subject/crop-to-subject.js` | `fillPoly` synthetic tilted card → `GaussianBlur` → `Canny` → `findContours(RETR_EXTERNAL)` → largest by `contourArea` → `approxPolyDP(0.02·arcLength)` = 4 corners → order → `getPerspectiveTransform` → `warpPerspective`; plus `adaptiveThreshold` vs global `threshold` under uneven light |

## Run
```bash
# get the official file once (≈10.96 MB): from opencv-4.13.0-docs.zip (js/bin/opencv.js) or
curl -L -o public/vendor/opencv/4.13.0/opencv.js https://docs.opencv.org/4.13.0/opencv.js
node knowledge/opencv-js-expert/examples/01-load-and-mat-lifecycle/load-and-mat.js
node knowledge/opencv-js-expert/examples/02-kmeans-palette/kmeans-palette.js
node knowledge/opencv-js-expert/examples/03-crop-to-subject/crop-to-subject.js
# or point at another copy: OPENCV_JS=/path/to/opencv.js node ...
```
Each script prints `OK <name>` and exits 0 on success. It exits 1 with the failing assertion otherwise.

## Verification status: NOT RUN YET
- ✅ `node --check` passes for all three (syntax).
- ✅ Every `cv.*` function used is in the 4.13.0 export whitelist (`platforms/js/opencv_js.config.py`), and the
  signatures match the 4.13.0 tutorials (see `../docs/`).
- ❌ **Not executed.** In the research session, running the downloaded `opencv.js` was blocked by the session's
  permission policy. **The first task for this agent is to run all three and fix anything that fails.**
  Likely spots if something breaks:
  - `new cv.Mat(rows, cols, type, new cv.Scalar(v))` on a 1-channel Mat
  - `cv.fillPoly(img, MatVector, Scalar)` argument order
  - reading `approx.data32S`
  - the 4-px corner tolerance and the 1,200-px adaptive-threshold bound (thresholds are reasoned, not measured)
