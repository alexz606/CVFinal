---
name: performance-profiling
description: "Performance budgets and how to measure them for this app: engine ready time, ms per extraction, heap size, main-thread responsiveness, with Chrome DevTools Performance/Memory. Use when optimizing, setting budgets or investigating slowness."
---

# Performance profiling

Owner: `wasm-expert` · Used by: `opencv-js-expert`, `qa-test-engineer`, `frontend-engineer`

## Budgets (targets on a mid-range laptop; QA measures on CI and on a phone)
| Metric | Budget |
|---|---|
| First load: opencv.js download + compile → `ready` | ≤ 8 s on fast 4G, ≤ 2 s cached |
| Extraction, 256 px image, K=6 | ≤ 300 ms in worker |
| Main thread long tasks during extraction | none > 50 ms |
| Worker heap after 50 extractions | flat (no steady growth) |
| Library grid with 200 entries | first paint ≤ 1 s (thumbnails only) |

## Measure
- In the worker: `performance.now()` around each stage; include `ms` in the result message.
- Chrome DevTools **Performance** panel: record an upload; check the main thread has no long
  tasks; worker activity shows on its own track.
- **Memory**: Chrome Task Manager (Shift+Esc) / DevTools Memory for leaks.
- **Network**: opencv.js transfer size (compressed) and caching on second load.

## Levers (in order)
1. Smaller input (downscale) — biggest win.
2. Fewer attempts / iterations in k-means; K within 3–10.
3. Skip GaussianBlur on tiny images.
4. Only then consider a custom trimmed or SIMD OpenCV build (see `docs/04`, `docs/02`).
