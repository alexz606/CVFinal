# Image processing: cvtColor, GaussianBlur, Canny, adaptiveThreshold, resize, perspective warp

All signatures are quoted from the OpenCV.js 4.13.0 tutorials (`doc/js_tutorials/js_imgproc/**`).

## cvtColor — https://docs.opencv.org/4.13.0/db/d64/tutorial_js_colorspaces.html
**`cv.cvtColor (src, dst, code, dstCn = 0)`**: code from `cv.ColorConversionCodes`. "There are more than 150
color-space conversion methods." For RGB→Gray use `cv.COLOR_RGBA2GRAY`. This app also uses `COLOR_RGBA2RGB`,
`COLOR_RGB2Lab` and `COLOR_Lab2RGB`.
Lab details (https://docs.opencv.org/4.13.0/de/d25/imgproc_color_conversions.html): 8-bit output stores
`L ← L*255/100, a ← a + 128, b ← b + 128`. White point `Xn = 0.950456`, `Zn = 1.088754` (D65).
**`cv.inRange (src, lowerb, upperb, dst)`** gives a mask of pixels inside bounds (useful for masking).

## GaussianBlur — https://docs.opencv.org/4.13.0/dd/d6a/tutorial_js_filtering.html
**`cv.GaussianBlur (src, dst, ksize, sigmaX, sigmaY = 0, borderType = cv.BORDER_DEFAULT)`**
"if sigmaY is zero, it is set to be equal to sigmaX, if both sigmas are zeros, they are computed from
ksize.width and ksize.height". Depth must be CV_8U, CV_16U, CV_16S, CV_32F or CV_64F; any number of channels.
Related: `cv.blur`, `cv.medianBlur(src, dst, ksize)` (odd ksize, good for salt-and-pepper noise),
`cv.bilateralFilter(src, dst, d, sigmaColor, sigmaSpace)`, which keeps edges but is slow ("Large filters (d > 5) are very slow").

## Canny — https://docs.opencv.org/4.13.0/d7/de1/tutorial_js_canny.html
**`cv.Canny(image, edges, threshold1, threshold2, apertureSize = 3, L2gradient = false)`**, 8-bit input.
Stages: 5×5 Gaussian noise reduction → Sobel gradients → non-maximum suppression → hysteresis.
"Any edges with intensity gradient more than maxVal are sure to be edges and those below minVal are sure to be
non-edges … Those who lie between these two thresholds are classified edges or non-edges based on their
connectivity." Pick minVal/maxVal accordingly; a 1:2 or 1:3 ratio is common (75/200 or 50/150).

## Thresholding — https://docs.opencv.org/4.13.0/d7/dd0/tutorial_js_thresholding.html
**`cv.threshold (src, dst, thresh, maxval, type)`**: types `THRESH_BINARY`, `_INV`, `TRUNC`, `TOZERO`,
`OTSU`, `TRIANGLE`. OTSU and TRIANGLE need single-channel input.
**`cv.adaptiveThreshold (src, dst, maxValue, adaptiveMethod, thresholdType, blockSize, C)`**:
- `src` "source 8-bit single-channel image"
- `adaptiveMethod`: `cv.ADAPTIVE_THRESH_MEAN_C` or `cv.ADAPTIVE_THRESH_GAUSSIAN_C`
- `thresholdType` "must be either cv.THRESH_BINARY or cv.THRESH_BINARY_INV"
- `blockSize` "3, 5, 7, and so on"; `C` is subtracted from the (weighted) mean.
- Why: "it gives us better results for images with varying illumination" (see example 03).

## resize — https://docs.opencv.org/4.13.0/dd/d52/tutorial_js_geometric_transformations.html
**`cv.resize (src, dst, dsize, fx = 0, fy = 0, interpolation = cv.INTER_LINEAR)`**: "Preferable interpolation
methods are cv.INTER_AREA for shrinking and cv.INTER_CUBIC (slow) & cv.INTER_LINEAR for zooming."
Either dsize or both fx and fy must be non-zero.

## Perspective transformation (same page)
"you need 4 points on the input image and corresponding points on the output image. Among these 4 points, 3 of
them should not be collinear."
**`cv.getPerspectiveTransform (src, dst)`**: quadrangle vertices. In JS build them with
`cv.matFromArray(4, 1, cv.CV_32FC2, [x0,y0, x1,y1, x2,y2, x3,y3])`. Returns a 3×3 CV_64F Mat (delete it).
**`cv.warpPerspective (src, dst, M, dsize, flags = cv.INTER_LINEAR, borderMode = cv.BORDER_CONSTANT, borderValue = new cv.Scalar())`**:
flags `INTER_LINEAR`/`INTER_NEAREST` (+ `WARP_INVERSE_MAP`); borderMode `BORDER_CONSTANT` or `BORDER_REPLICATE`.
Affine relatives: `cv.getAffineTransform(src, dst)` (3 points, CV_32FC2), `cv.warpAffine(...)`, `cv.getRotationMatrix2D(center, angle, scale)`.

## Exported in 4.13.0?
All functions above are in the `opencv_js.config.py` whitelist (checked: Canny, findContours, approxPolyDP,
getPerspectiveTransform, warpPerspective, adaptiveThreshold, GaussianBlur, cvtColor, kmeans, setRNGSeed,
rectangle, fillPoly, contourArea, arcLength).
