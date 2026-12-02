// Example 01 — sRGB <-> CIELAB, OpenCV's 8-bit Lab scaling, and ΔE76 — checked against reference values.
// Run: node --test 01-lab-and-delta-e.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { rgbToLab, labToRgb, labTo8bit, lab8bitToLab, deltaE76 } from './color.mjs';

const close = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

test('reference Lab values (D65)', () => {
  // Widely published CIELAB (D65) values for sRGB primaries / white / black
  assert.ok(close(rgbToLab([255, 255, 255]), [100, 0, 0], 0.05), 'white');
  assert.ok(close(rgbToLab([0, 0, 0]), [0, 0, 0], 0.01), 'black');
  assert.ok(close(rgbToLab([255, 0, 0]), [53.24, 80.09, 67.20], 0.1), 'red');
  assert.ok(close(rgbToLab([0, 0, 255]), [32.30, 79.19, -107.86], 0.1), 'blue');
});

test('Lab -> RGB round trip is lossless after rounding', () => {
  for (const rgb of [[230, 57, 70], [29, 53, 87], [241, 250, 238], [128, 128, 128], [0, 255, 0]]) {
    assert.deepEqual(labToRgb(rgbToLab(rgb)), rgb);
  }
});

test("OpenCV CV_8UC3 Lab scaling: L*255/100, a+128, b+128", () => {
  const lab = rgbToLab([255, 0, 0]);
  const lab8 = labTo8bit(lab);
  assert.deepEqual(lab8, [136, 208, 195]);           // 53.24*2.55≈136, 80.09+128≈208, 67.20+128≈195
  // Rounding to 8 bits costs < 0.5 L* unit and < 0.5 a/b unit
  assert.ok(deltaE76(lab, lab8bitToLab(lab8)) < 0.6);
});

test('ΔE76 separates near-duplicates from distinct colors', () => {
  const navy1 = rgbToLab([29, 53, 87]), navy2 = rgbToLab([31, 55, 90]), red = rgbToLab([230, 57, 70]);
  const near = deltaE76(navy1, navy2), far = deltaE76(navy1, red);
  console.log(`ΔE navy/navy'=${near.toFixed(2)}  navy/red=${far.toFixed(1)}`);
  assert.ok(near < 2.3, 'about one just-noticeable difference');
  assert.ok(far > 50);
});
