import test from 'node:test';
import assert from 'node:assert/strict';
import {
  finalizePalette, mergeNearDuplicates, orderPalette, formatColor, contrastRatio, bestLabelColor,
  rgbToLab, labToRgb, labTo8bit, lab8bitToLab, deltaE76, colorName, DEFAULT_MERGE_DELTA_E,
} from '../../public/js/color/color.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b} (tol ${tol})`);

test('Lab reference values and round trip', () => {
  const red = rgbToLab([255, 0, 0]);
  near(red[0], 53.24, 0.1); near(red[1], 80.09, 0.1); near(red[2], 67.2, 0.1);
  near(rgbToLab([255, 255, 255])[0], 100, 0.01);
  for (const c of [[12, 200, 90], [250, 250, 5], [0, 0, 0], [128, 128, 128]]) {
    assert.deepEqual(labToRgb(rgbToLab(c)), c);
  }
});

test('OpenCV 8-bit Lab scaling costs < 0.6 dE', () => {
  const lab = rgbToLab([255, 0, 0]);
  assert.deepEqual(labTo8bit(lab), [136, 208, 195]);
  assert.ok(deltaE76(lab, lab8bitToLab(labTo8bit(lab))) < 0.6);
});

test('hex / rgb / hsl formatting', () => {
  assert.equal(formatColor([255, 0, 10], 'hex'), '#ff000a');
  assert.equal(formatColor([0, 0, 0], 'hex'), '#000000');
  assert.equal(formatColor([255, 128, 0], 'rgb'), 'rgb(255 128 0)');
  assert.equal(formatColor([255, 0, 0], 'hsl'), 'hsl(0 100% 50%)');
  assert.equal(formatColor([0, 0, 255], 'hsl'), 'hsl(240 100% 50%)');
  assert.equal(formatColor([128, 128, 128], 'hsl'), 'hsl(0 0% 50%)');
  assert.throws(() => formatColor([0, 0, 0], 'cmyk'), RangeError);
});

test('contrast ratio reference values', () => {
  near(contrastRatio([0, 0, 0], [255, 255, 255]), 21, 1e-9);
  near(contrastRatio([9, 9, 9], [9, 9, 9]), 1, 1e-9);
  near(contrastRatio([0x77, 0x77, 0x77], [255, 255, 255]), 4.48, 0.01);
});

test('textColor reaches >= 4.5:1 on every 8-bit grey and the primaries', () => {
  const swatches = [];
  for (let v = 0; v < 256; v++) swatches.push([v, v, v]);
  swatches.push([255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0], [0, 255, 255], [255, 0, 255]);
  let worst = Infinity;
  for (const rgb of swatches) {
    const [p] = finalizePalette([{ rgb, share: 1 }]);
    const text = p.textColor === '#000000' ? [0, 0, 0] : [255, 255, 255];
    const ratio = contrastRatio(rgb, text);
    assert.ok(ratio >= 4.5, `${rgb} -> ${p.textColor} ${ratio}`);
    near(p.contrast, ratio, 1e-12);
    worst = Math.min(worst, ratio);
  }
  assert.ok(worst > 4.6 && worst < 4.62, `worst ${worst}`); // grey 117 is the minimum, 4.61:1
  assert.equal(bestLabelColor([255, 255, 255]).textColor, '#000000');
  assert.equal(bestLabelColor([0, 0, 0]).textColor, '#ffffff');
});

test('merge: near-duplicates join, shares sum, weighted toward the larger', () => {
  const raw = [
    { rgb: [200, 30, 30], share: 0.3 },
    { rgb: [203, 32, 30], share: 0.1 },
    { rgb: [20, 60, 200], share: 0.4 },
    { rgb: [200, 200, 40], share: 0.2 },
  ];
  const out = finalizePalette(raw);
  assert.equal(out.length, 3);
  near(out.reduce((s, p) => s + p.share, 0), 1, 1e-12);
  assert.deepEqual(out.map((p) => p.hex), [out[0].hex, out[1].hex, out[2].hex]);
  assert.equal(out[0].share, 0.4);
  const red = out.find((p) => Math.abs(p.share - 0.4) < 1e-12 && p !== out[0]);
  assert.ok(red);
  assert.ok(Math.abs(red.rgb[0] - 200) <= 2);
  assert.equal(raw.length, 4); // input untouched
});

test('merge: unmerged colors keep their exact rgb; threshold is respected', () => {
  const raw = [{ rgb: [10, 20, 30], share: 0.5 }, { rgb: [200, 100, 50], share: 0.5 }];
  assert.deepEqual(finalizePalette(raw).map((p) => p.rgb), [[10, 20, 30], [200, 100, 50]]);
  const pair = [{ rgb: [128, 128, 128], share: 0.5 }, { rgb: [140, 140, 140], share: 0.5 }]; // dE about 4.8
  assert.equal(finalizePalette(pair, { mergeDeltaE: 3 }).length, 2);
  assert.equal(finalizePalette(pair, { mergeDeltaE: 6 }).length, 1);
  assert.equal(finalizePalette(pair).length, 1); // default 8
  assert.equal(DEFAULT_MERGE_DELTA_E, 8);
});

test('merge: accepts C2 lab and handles empty / zero-share input', () => {
  assert.deepEqual(finalizePalette([]), []);
  const lab = rgbToLab([50, 150, 250]);
  const [p] = finalizePalette([{ rgb: [50, 150, 250], lab, share: 1 }]);
  assert.deepEqual(p.lab, lab);
  assert.equal(mergeNearDuplicates([{ rgb: [1, 1, 1], share: 0 }, { rgb: [2, 2, 2], share: 0 }]).length, 1);
});

test('finalizePalette output shape and sort by share desc', () => {
  const out = finalizePalette([
    { rgb: [0, 0, 255], share: 0.2 }, { rgb: [255, 0, 0], share: 0.5 }, { rgb: [0, 255, 0], share: 0.3 },
  ]);
  assert.deepEqual(out.map((p) => p.hex), ['#ff0000', '#00ff00', '#0000ff']);
  const p = out[0];
  assert.deepEqual(Object.keys(p).sort(), ['contrast', 'hex', 'hsl', 'lab', 'name', 'rgb', 'share', 'textColor']);
  assert.deepEqual(p.hsl, [0, 100, 50]);
  assert.equal(p.name, 'red');
});

test('ordering: share, hue, lightness', () => {
  const pal = finalizePalette([
    { rgb: [0, 0, 255], share: 0.1 }, { rgb: [255, 0, 0], share: 0.3 }, { rgb: [0, 200, 0], share: 0.2 },
    { rgb: [128, 128, 128], share: 0.25 }, { rgb: [255, 255, 255], share: 0.15 },
  ]);
  assert.deepEqual(orderPalette(pal, 'share').map((p) => p.share), [0.3, 0.25, 0.2, 0.15, 0.1]);
  assert.deepEqual(orderPalette(pal, 'hue').map((p) => p.hex), ['#ff0000', '#00c800', '#0000ff', '#ffffff', '#808080']);
  assert.equal(orderPalette(pal, 'lightness')[0].hex, '#ffffff');
  assert.equal(orderPalette(pal, 'lightness').at(-1).hex, '#0000ff');
  const before = pal.map((p) => p.hex);
  orderPalette(pal, 'hue');
  assert.deepEqual(pal.map((p) => p.hex), before); // no mutation
  assert.throws(() => orderPalette(pal, 'x'), RangeError);
});

test('color names', () => {
  const cases = {
    '#ffffff': 'white', '#000000': 'black', '#808080': 'grey', '#d0d0d0': 'light grey', '#303030': 'dark grey',
    '#ff0000': 'red', '#00ff00': 'light green', '#0000ff': 'blue', '#ffff00': 'light yellow',
    '#8b4513': 'brown', '#ffb6c1': 'pink', '#800080': 'dark purple', '#4b0082': 'dark purple', '#ff00ff': 'magenta', '#ff8c00': 'orange',
  };
  for (const [hex, name] of Object.entries(cases)) {
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    assert.equal(colorName(rgb), name, hex);
  }
});

test('drop tiny edge clusters (< 1 %): share goes to the nearest kept color, sum preserved', () => {
  // shape taken from the measured navy/orange fixture (0.4 % blur-edge clusters)
  const raw = [
    { rgb: [29, 53, 87], share: 0.695 }, { rgb: [246, 127, 0], share: 0.293 },
    { rgb: [162, 98, 34], share: 0.004 }, { rgb: [86, 72, 64], share: 0.004 }, { rgb: [222, 119, 10], share: 0.004 },
  ];
  const out = finalizePalette(raw);
  assert.equal(out.length, 2);
  near(out.reduce((s, p) => s + p.share, 0), 1, 1e-12);
  assert.deepEqual(out.map((p) => p.hex), ['#1d3557', '#f67f00']);
  assert.ok(out[1].share > 0.297 && out[0].share > 0.695); // 222,119,10 -> orange, brownish -> nearest
  assert.equal(finalizePalette(raw, { minShare: 0 }).length, 5);
  assert.equal(finalizePalette([{ rgb: [1, 2, 3], share: 0.005 }]).length, 1); // never empties the palette
});

test('sharePercents always sums to 100 (fruits shares round to 99 naively)', async () => {
  const { sharePercents } = await import('../../public/js/color/color.js');
  const fruits = [0.293, 0.219, 0.153, 0.131, 0.121, 0.083].map((share) => ({ share }));
  assert.equal(fruits.reduce((a, p) => a + Math.round(p.share * 100), 0), 99);
  const pct = sharePercents(fruits);
  assert.equal(pct.reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(pct, [29, 22, 15, 13, 12, 9]);
  assert.deepEqual(sharePercents([{ share: 1 }]), [100]);
  assert.deepEqual(sharePercents([]), []);
  for (let n = 1; n <= 10; n++) {
    const p = sharePercents(Array.from({ length: n }, () => ({ share: 1 / n })));
    assert.equal(p.reduce((a, b) => a + b, 0), 100);
  }
});
