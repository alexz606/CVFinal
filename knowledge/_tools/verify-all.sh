#!/usr/bin/env bash
# Re-run every runnable worked example in knowledge/ and print a one-line result per example.
# Usage (from the repo root):  bash knowledge/_tools/verify-all.sh
# OpenCV examples need public/vendor/opencv/4.13.0/opencv.js (counted as a failure if missing).
# Optional env: AXE_JS=/path/to/axe-core/axe.min.js (accessibility example 01; skipped if missing)
# Needs: node >= 20, python3 (+ PyYAML for the team check), the `playwright` package with Chromium.
set -u
cd "$(dirname "$0")/../.."
pass=0; fail=0; skip=0
run() { # name, command...
  local name="$1"; shift
  if out=$("$@" 2>&1); then echo "PASS  $name"; pass=$((pass+1)); else echo "FAIL  $name"; echo "$out" | tail -5 | sed 's/^/      /'; fail=$((fail+1)); fi
}
skipit() { echo "SKIP  $1 ($2)"; skip=$((skip+1)); }
C="node knowledge/_tools/run-in-chromium.mjs"
K=knowledge

# OpenCV.js examples run in Chromium (a classic worker via run.html), NOT under node: they need the real opencv.js,
# which `run-in-chromium.mjs .` serves from the repo root (the worker loads /public/vendor/opencv/4.13.0/opencv.js).
if [ -f public/vendor/opencv/4.13.0/opencv.js ]; then
  for f in 01-load-and-mat-lifecycle/load-and-mat.js 02-kmeans-palette/kmeans-palette.js 03-crop-to-subject/crop-to-subject.js; do
    run "opencv-js-expert/$f" $C . "$K/opencv-js-expert/examples/run.html?ex=$f"
  done
else
  fail=$((fail+1)); echo "FAIL  opencv-js-expert/* (3): public/vendor/opencv/4.13.0/opencv.js is missing"
fi

run "wasm-expert/01-module-instance-memory" node $K/wasm-expert/examples/01-module-instance-memory/wasm-basics.mjs
run "wasm-expert/02-streaming-and-mime" $C $K/wasm-expert/examples/02-streaming-and-mime
run "wasm-expert/03-worker-transfer-watchdog" $C $K/wasm-expert/examples/03-worker-transfer-watchdog
for e in 01-open-upgrade-blob-roundtrip 02-blocked-upgrade-and-versionchange 03-transaction-autocommit-trap; do
  run "indexeddb-expert/$e" $C $K/indexeddb-expert/examples/$e
done
run "frontend-engineer/01-image-input-and-resize" $C $K/frontend-engineer/examples/01-image-input-and-resize
run "frontend-engineer/02-camera-capture" $C $K/frontend-engineer/examples/02-camera-capture index.html --fake-camera
run "color-science-expert/01+02 (node --test)" node --test $K/color-science-expert/examples/01-lab-and-delta-e.test.mjs $K/color-science-expert/examples/02-contrast-merge-format.test.mjs
if [ -n "${AXE_JS:-}" ] && [ -f "$AXE_JS" ]; then
  run "accessibility-expert/01-accessible-swatches-axe" $C $K/accessibility-expert/examples/01-accessible-swatches-axe
else
  skipit "accessibility-expert/01-accessible-swatches-axe" "set AXE_JS to axe-core/axe.min.js"
fi
run "accessibility-expert/02-dialog (normal)" $C $K/accessibility-expert/examples/02-dialog-focus-and-reduced-motion
run "accessibility-expert/02-dialog (reduced motion)" $C $K/accessibility-expert/examples/02-dialog-focus-and-reduced-motion index.html --reduced-motion
run "ui-designer/01-glass (light)" $C $K/ui-designer-apple-liquid-glass/examples/01-glass-tokens-and-fallbacks
run "ui-designer/01-glass (dark)" $C $K/ui-designer-apple-liquid-glass/examples/01-glass-tokens-and-fallbacks index.html --dark
run "qa-test-engineer/01+02 (node --test)" node --test $K/qa-test-engineer/examples/01-persistence-across-reload.test.mjs $K/qa-test-engineer/examples/02-engine-failure-and-retry.test.mjs
run "privacy-security-reviewer/01-csp-wasm-vs-eval" $C $K/privacy-security-reviewer/examples/01-csp-wasm-vs-eval
run "privacy-security-reviewer/02-untrusted-names" $C $K/privacy-security-reviewer/examples/02-untrusted-names-and-no-third-party
run "netlify-deploy-engineer/01-validate-toml" python3 $K/netlify-deploy-engineer/examples/01-netlify-toml/validate_netlify_toml.py
run "netlify-deploy-engineer/02-post-deploy-check --self-test" node $K/netlify-deploy-engineer/examples/02-post-deploy-check/post-deploy-check.mjs --self-test
run "meta-agent/02-team-consistency-check" python3 $K/meta-agent/examples/02-team-consistency-check/check_team.py

echo "----"
echo "passed: $pass  failed: $fail  skipped: $skip"
[ "$fail" -eq 0 ]
