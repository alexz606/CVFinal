// Example 02 — post-processing a raw k-means palette for display:
//   merge near-duplicate centers (ΔE < 6), keep shares summing to 1, format HEX/HSL,
//   and choose black/white label text by WCAG contrast ratio (>= 4.5:1 for normal text).
// Run: node --test 02-contrast-merge-format.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, bestLabelColor, mergeNearDuplicates, toHex, toHsl } from './color.mjs';

test('WCAG contrast ratio reference values', () => {
  assert.equal(contrastRatio([0, 0, 0], [255, 255, 255]).toFixed(1), '21.0');      // maximum
  assert.equal(contrastRatio([255, 255, 255], [255, 255, 255]).toFixed(1), '1.0');  // minimum
  // #777777 on white is the classic "just fails AA" gray: 4.48:1 < 4.5:1
  assert.equal(contrastRatio([0x77, 0x77, 0x77], [255, 255, 255]).toFixed(2), '4.48');
});

test('label text on arbitrary swatches always reaches >= 4.5:1', () => {
  const swatches = [[230, 57, 70], [29, 53, 87], [241, 250, 238], [255, 214, 10], [0, 128, 128], [128, 128, 128]];
  for (const s of swatches) {
    const { text, ratio } = bestLabelColor(s);
    console.log(`${toHex(s)} -> ${text} text, ${ratio.toFixed(2)}:1`);
    assert.ok(ratio >= 4.5, `${toHex(s)} ${ratio}`);
  }
  // Black-or-white always clears 4.5:1, with a thin margin: worst over all greys is 4.61:1 at grey 117; worst over all sRGB
  // colours is 4.58:1 at rgb(75,125,135) (Sable's sweep, step 5). #808080 gives 5.32:1, which is NOT the worst case.
});

test('merge near-duplicate k-means centers and format output', () => {
  const raw = [
    { rgb: [230, 57, 70], share: 0.40 },
    { rgb: [233, 60, 72], share: 0.12 },   // near-duplicate of the red (ΔE ≈ 1.6)
    { rgb: [29, 53, 87], share: 0.33 },
    { rgb: [241, 250, 238], share: 0.15 },
  ];
  const merged = mergeNearDuplicates(raw, 6);
  console.table(merged.map((p) => ({ hex: p.hex, hsl: toHsl(p.rgb), share: p.share.toFixed(2) })));
  assert.equal(merged.length, 3);
  assert.ok(Math.abs(merged.reduce((s, p) => s + p.share, 0) - 1) < 1e-9, 'shares still sum to 1');
  assert.equal(merged[0].share.toFixed(2), '0.52');
  assert.match(merged[0].hex, /^#e[0-9a-f]3[0-9a-f]4[0-9a-f]$/);    // stays the same red family
  assert.equal(toHsl([255, 0, 0]), 'hsl(0 100% 50%)');
  assert.equal(toHex([29, 53, 87]), '#1d3557');
});
