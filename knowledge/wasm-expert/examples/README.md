# WebAssembly / worker worked examples — all verified

| # | Example | Run | Result |
|---|---|---|---|
| 01 | `01-module-instance-memory/wasm-basics.mjs`: hand-assembled 55-byte module (`add` + 1-page memory); validate/compile/instantiate; `Memory.grow` detaches old views. Also writes `../02-streaming-and-mime/add.wasm` | `node knowledge/wasm-expert/examples/01-module-instance-memory/wasm-basics.mjs` | ✅ PASS |
| 02 | `02-streaming-and-mime/`: `instantiateStreaming` works with `application/wasm` and rejects with `TypeError` for `text/plain`; the `arrayBuffer()` + `instantiate` fallback | `node knowledge/_tools/run-in-chromium.mjs knowledge/wasm-expert/examples/02-streaming-and-mime` | ✅ PASS |
| 03 | `03-worker-transfer-watchdog/`: job ids, zero-copy transfer (sender buffer → 0 bytes), worker error → rejected job, stuck job → `terminate()` + respawn, new worker answers | `node knowledge/_tools/run-in-chromium.mjs knowledge/wasm-expert/examples/03-worker-transfer-watchdog` | ✅ PASS |

## Recorded output (Chromium via Playwright, 2026-12-02)
```
# 01
exports: [ { name: 'add', kind: 'function' }, { name: 'memory', kind: 'memory' } ]
add(2, 40) = 42
grew from 1 to 2 pages
old view length after grow: 0
OK 01-module-instance-memory
# 02
add.wasm served as "application/wasm" -> streaming, add(20, 22) = 42
  streaming failed for /wrong-mime/add.wasm: TypeError: Failed to execute 'compile' on 'WebAssembly': Incorrect response MIME type. Expected 'application/wasm'.
wrong-mime served as "text/plain" -> fallback (TypeError), add(1, 1) = 2
# 03
mean red computed in worker: 200 (1.3 ms), main-thread ticks meanwhile: 2
sender buffer after transfer: byteLength=0 (detached)
error job -> rejected: "boom: simulated OpenCV failure"
stuck job -> job spinForever timed out after 500 ms; respawns=1
new worker answers: mean red = 10
```
