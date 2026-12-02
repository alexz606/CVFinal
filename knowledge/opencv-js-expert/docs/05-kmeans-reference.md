# cv.kmeans — the palette algorithm

**Sources**
- Clustering (core): https://docs.opencv.org/4.13.0/d5/d38/group__core__cluster.html
  (source: `modules/core/include/opencv2/core.hpp` @4.13.0)
- K-Means in OpenCV, color quantization (Python tutorial, same function):
  https://docs.opencv.org/4.13.0/d1/d5c/tutorial_py_kmeans_opencv.html
  (source: `doc/py_tutorials/py_ml/py_kmeans/py_kmeans_opencv/py_kmeans_opencv.markdown`)
- JS export list: `platforms/js/opencv_js.config.py` @4.13.0 (`'kmeans'` and `'setRNGSeed'` in core)

## Signature
```cpp
double kmeans(InputArray data, int K, InputOutputArray bestLabels,
              TermCriteria criteria, int attempts, int flags, OutputArray centers = noArray());
```
JS: `cv.kmeans(samples, K, labels, criteria, attempts, flags, centers)` → compactness (number).

- **data**: "An array of N-Dimensional points with float coordinates is needed", e.g. `Mat points(count, 2, CV_32F)`.
  For colors: **N rows × 3 columns, CV_32F**, one row per pixel.
- **K**: "Number of clusters to split the set by."
- **bestLabels**: "integer array that stores the cluster indices for every sample" (CV_32S, read `data32S`).
- **criteria**: "the maximum number of iterations and/or the desired accuracy … As soon as each of the cluster centers
  moves by less than criteria.epsilon on some iteration, the algorithm stops." In JS:
  `new cv.TermCriteria(cv.TERM_CRITERIA_EPS + cv.TERM_CRITERIA_MAX_ITER, maxCount, epsilon)`.
- **attempts**: "the number of times the algorithm is executed using different initial labellings. The algorithm
  returns the labels that yield the best compactness".
- **flags** (`KmeansFlags`): `KMEANS_RANDOM_CENTERS = 0` "Select random initial centers in each attempt";
  `KMEANS_PP_CENTERS = 2` "Use kmeans++ center initialization by Arthur and Vassilvitskii";
  `KMEANS_USE_INITIAL_LABELS = 1` (use the given labels on the first attempt).
- **centers**: "Output matrix of the cluster centers, one row per each cluster center" (K×3 CV_32F).
- **returns** compactness `Σ ‖samples_i − centers_labels_i‖²`.

## OpenCV's own color-quantization recipe
> "There are 3 features, say, R,G,B. So we need to reshape the image to an array of Mx3 size (M is number of pixels
> in image). And after the clustering, we apply centroid values (it is also R,G,B) to all pixels"
```python
Z = np.float32(img.reshape((-1,3)))
criteria = (cv.TERM_CRITERIA_EPS + cv.TERM_CRITERIA_MAX_ITER, 10, 1.0)
K = 8
ret,label,center=cv.kmeans(Z,K,None,criteria,10,cv.KMEANS_RANDOM_CENTERS)
```
JS equivalent: fill `new cv.Mat(N, 3, cv.CV_32F)` through `data32F` (example 02). This avoids relying on `reshape`.

## Determinism
k-means is randomized. For tests and reproducible palettes, call `cv.setRNGSeed(seed)` (exported) before `cv.kmeans`.
In the product, use `KMEANS_PP_CENTERS` with 3 attempts for stable results.

## This app's defaults
Downscale to ~256 px on the long side → **true CIELAB floats** (`CV_32FC3` scaled 0..1 into `cvtColor`, L 0-100; D-004 R3, not 8-bit
Lab) → K = 6 (user range 3–10), **capped at the number of distinct colours** → criteria (EPS+MAX_ITER, 20, 1.0) → attempts 3 →
`KMEANS_PP_CENTERS` with **`cv.setRNGSeed(0x5eed)`** first (same photo, same palette) → shares from label counts → centers Lab→RGB
(`1×K CV_32FC3`) → sort by share. `color.js` `finalizePalette` then merges near-duplicates at **ΔE76 < 8** and drops clusters under
**1 %** (`minShare` 0.01; blur edge clusters, Iris's review `docs/design/palette-review-iris.md`).
