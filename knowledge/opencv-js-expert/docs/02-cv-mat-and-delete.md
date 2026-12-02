# cv.Mat, pixel access and delete()

**Sources**
- Basic Operations on Images: https://docs.opencv.org/4.13.0/de/d06/tutorial_js_basic_ops.html
- Getting Started with Images: https://docs.opencv.org/4.13.0/df/d24/tutorial_js_image_display.html
- Using OpenCV.js (delete note): https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
- Emscripten Embind memory management: https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html#memory-management
- Implementation: `modules/js/src/helpers.js` @4.13.0 (imread/imshow/TermCriteria/matFromArray)

## Constructors and factories
```js
let mat = new cv.Mat();                                  // empty
let mat = new cv.Mat(size, type);
let mat = new cv.Mat(rows, cols, type);
let mat = new cv.Mat(rows, cols, type, new cv.Scalar());
let mat = cv.Mat.zeros(rows, cols, type);  // also ones / eye
let mat = cv.matFromArray(rows, cols, type, array);     // e.g. cv.matFromArray(2, 2, cv.CV_8UC1, [1, 2, 3, 4])
let mat = cv.matFromImageData(imgData);                 // canvas ImageData -> CV_8UC4
```
Properties: `rows`, `cols`, `size()`, `depth()`, `channels()`, `type()`.
> "src.type() is very important while debugging because a large number of errors in OpenCV.js code are
> caused by invalid data type."

Copy: `src.clone()`, `src.copyTo(dst, mask)`. Convert: `src.convertTo(dst, rtype, alpha = 1, beta = 0)`.

## Images are RGBA
> "Because canvas only support 8-bit RGBA image with continuous storage, the cv.Mat type is cv.CV_8UC4.
> It is different from native OpenCV because images returned and shown by the native imread and imshow have
> the channels stored in BGR order."

- `cv.imread(imageSource)`: canvas or img element (or id) → RGBA Mat. In 4.13.0 it also accepts `OffscreenCanvas`.
  It references `document` and `HTMLImageElement`, so it is **not usable in a worker**.
- `cv.imshow(canvasSource, mat)`: throws unless given an `HTMLCanvasElement`, so **main thread only**. Scaling:
  8U shown as is; 16U/32S divided by 256; 32F multiplied by 255.

## Pixel access
| Data property | C++ type | JS typed array | Mat type |
|---|---|---|---|
| `data` | uchar | Uint8Array | CV_8U |
| `data8S` | char | Int8Array | CV_8S |
| `data16U` / `data16S` | ushort / short | Uint16Array / Int16Array | CV_16U / CV_16S |
| `data32S` | int | Int32Array | CV_32S |
| `data32F` | float | Float32Array | CV_32F |
| `data64F` | double | Float64Array | CV_64F |

```js
// index = row * cols * channels + col * channels + c   (only for continuous Mats: check isContinuous())
let R = src.data[row * src.cols * src.channels() + col * src.channels()];
let pixel = src.ucharPtr(row, col);          // typed array view of one pixel
let G = src.ucharAt(row, col * src.channels() + 1);   // read-only single value
```
These typed arrays are **views into the Wasm heap**. When the heap grows they can detach, so take them after allocating.

## MatVector
```js
let matVec = new cv.MatVector();
matVec.push_back(mat);
let cnt = matVec.get(0);
mat.delete(); matVec.delete(); cnt.delete();
```
> "Don't forget to delete cv.Mat, cv.MatVector and cnt (the Mat you get from MatVector) when you don't want
> to use them any more."

## Why delete() is mandatory
> "You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap." (Using OpenCV.js)

Embind: "Both C++ objects constructed from the JavaScript side as well as those returned from C++ methods
must be explicitly deleted." It also gives the pattern: "The `try` … `finally` JavaScript construct can be used
to guarantee C++ object handles are deleted for all code paths, regardless of early returns or errors thrown."
Embind adds that finalizers "are not guaranteed to be called … which makes them unsuitable for general RAII-style
resource management". So don't rely on GC. `using x = new Module.MyClass` (Explicit Resource Management) works
in Chromium only, so don't depend on it either.

Value objects that need **no** delete: `cv.Point`, `cv.Size`, `cv.Scalar`, `cv.Rect`, `cv.TermCriteria`
(plain JS objects in helpers.js / Embind value objects).

## Applies to this app
Use a `track()` helper and a `finally` block that deletes everything (example 01). Never return a Mat from the worker.
