# Contours: findContours, contourArea, arcLength, approxPolyDP

**Sources**
- Contours, Getting Started: https://docs.opencv.org/4.13.0/d5/daa/tutorial_js_contours_begin.html
- Contour Features: https://docs.opencv.org/4.13.0/dc/dcf/tutorial_js_contour_features.html
  (sources: `doc/js_tutorials/js_imgproc/js_contours/**` @4.13.0)

## What contours are
"a curve joining all the continuous points (along the boundary), having same color or intensity."
- "For better accuracy, use binary images. So before finding contours, apply threshold or canny edge detection."
- "Since opencv 3.2 source image is not modified by this function."
- "finding contours is like finding white object from black background. So remember, object to be found should be
  white and background should be black."

## findContours / drawContours
**`cv.findContours (image, contours, hierarchy, mode, method, offset = new cv.Point(0, 0))`**
- `image`: "an 8-bit single-channel image. Non-zero pixels are treated as 1's."
- `contours`: a `cv.MatVector` (output), `hierarchy`: a `cv.Mat` (output)
- `mode`: `cv.RETR_EXTERNAL` (outer only, which is what the crop step wants), `RETR_LIST`, `RETR_CCOMP`, `RETR_TREE`
- `method`: `cv.CHAIN_APPROX_NONE` stores all points; `cv.CHAIN_APPROX_SIMPLE` "removes all redundant points and
  compresses the contour, thereby saving memory."

**`cv.drawContours (image, contours, contourIdx, color, thickness = 1, lineType = cv.LINE_8, hierarchy = new cv.Mat(), maxLevel = INT_MAX, offset = new cv.Point(0, 0))`**
`contourIdx < 0` draws all; negative thickness fills.

Each `contours.get(i)` returns a new Mat handle (CV_32SC2 points: read `data32S` as x,y pairs). **Delete it.**

## Features
- **`cv.moments (array, binaryImage = false)`**: centroid `cx = M.m10/M.m00`, `cy = M.m01/M.m00`.
- **`cv.contourArea (contour, oriented = false)`**: absolute area by default; `oriented=true` gives a signed area (orientation).
- **`cv.arcLength (curve, closed)`**: perimeter.
- **`cv.approxPolyDP (curve, approxCurve, epsilon, closed)`**: "an implementation of Douglas-Peucker algorithm";
  `epsilon` is "the maximum distance between the original curve and its approximation". The output type matches the input.
  Typical: `epsilon = 0.02 * cv.arcLength(c, true)`. A flat card or painting gives 4 vertices.
- Also available: `cv.boundingRect`, `cv.minAreaRect`, `cv.convexHull`, `cv.isContourConvex`, `cv.fitLine`.

## Recipe used by this app (verified pattern, example 03)
largest external contour → `approxPolyDP(0.02·perimeter)` → keep it if it has 4 points and covers at least 20% of the
image → order the corners TL,TR,BR,BL (by x+y and y−x) → `getPerspectiveTransform` → `warpPerspective`.
