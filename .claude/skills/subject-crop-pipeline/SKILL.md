---
name: subject-crop-pipeline
description: "Optional pre-step that finds a photographed flat subject (painting, poster, swatch card) and flattens it with Canny/adaptiveThreshold, findContours, approxPolyDP, getPerspectiveTransform and warpPerspective. Use when implementing or designing crop-to-subject."
---

# Subject crop pipeline (optional)

Owner: `opencv-js-expert` · Used by: `ux-designer-apple-hig` (crop confirmation UX)

Purpose: stop the background (wall, table) from polluting the palette when the user
photographs a flat object. It is **optional** — the palette works without it.

## Steps (signatures from OpenCV.js 4.13.0 docs)
```js
cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
cv.Canny(gray, edges, 75, 200);                         // 8-bit input
// or, under uneven light:
// cv.adaptiveThreshold(gray, bin, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, 11, 2);
cv.findContours(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
// largest contour by cv.contourArea(c); then
const peri = cv.arcLength(c, true);
cv.approxPolyDP(c, approx, 0.02 * peri, true);         // keep only if approx.rows === 4
const M = cv.getPerspectiveTransform(srcQuad, dstQuad); // 4 points each, CV_32FC2 (matFromArray)
cv.warpPerspective(src, warped, M, new cv.Size(w, h), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar());
```
- findContours treats non-zero as white: object white on black.
- Order the 4 corners (top-left, top-right, bottom-right, bottom-left) before building `srcQuad`.
- Output size: use the longer opposite edges for `w` and `h`.
- Reject a quad smaller than ~20 % of the image area → fall back to the full image.

## Cleanup
`contours` (MatVector), each `contours.get(i)`, `hierarchy`, `approx`, `M`, quads and
intermediate images must all be deleted.

## UX contract (with Wren)
Return the 4 detected corners to the main thread so the UI can show them and let the user
accept, adjust or skip the crop before extraction.
